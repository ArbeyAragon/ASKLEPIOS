/*
 * ASKLEPIOS — joint drive server (stands in for the CAN-FD joint boards).
 *
 * MsgReceive()s an ASK_MSG_SETPOINT every control tick, advances a physical
 * model of every axis by 1 ms and MsgReply()s the measured state:
 *  - GM5208 + 1:20 cycloidal axes: 10 Hz position bandwidth, motor and
 *    output encoders (AS5048A) whose ratio the supervisor cross-checks;
 *  - NEMA17 insertion on GT2/MGN12 with 50 mm/s tip limit already applied
 *    upstream; roll and the 4 nitinol tendons (pretension 4 N,
 *    k = 11 N/mm, 15 N software limit) from DESIGN §B.4.
 * When motion is disabled the spring brakes hold the last position.
 * On real hardware this server becomes the CAN-FD resource manager.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <errno.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "asklepios.h"

static double s_q[ASK_NARMS][ASK_NJ];
static double s_motor[ASK_NARMS][3];

void *joints_thread(void *arg)
{
    (void)arg;
    const double dt = 0.001, wn = 2 * M_PI * 10.0; /* 10 Hz axis bandwidth */
    const double alpha = 1.0 - exp(-wn * dt);
    union { ask_hdr_t hdr; struct _pulse p; ask_setpoint_msg_t sp; } m;
    int initialised = 0;

    while (!g_quit) {
        int rcvid = MsgReceive(g_joint_chid, &m, sizeof m, NULL);
        if (rcvid == -1) { if (errno == EINTR) continue; break; }
        if (rcvid == 0) { if (m.p.code == ASK_PULSE_QUIT) break; continue; }
        if (m.hdr.type != ASK_MSG_SETPOINT) { MsgError(rcvid, ENOSYS); continue; }

        if (!initialised) { memcpy(s_q, m.sp.q_cmd, sizeof s_q); initialised = 1; }

        pthread_mutex_lock(&g_snap.mtx);
        uint32_t faults = g_snap.faults;
        pthread_mutex_unlock(&g_snap.mtx);

        ask_setpoint_reply_t r;
        memset(&r, 0, sizeof r);
        r.brake_engaged = !m.sp.enable;
        for (int a = 0; a < ASK_NARMS; a++) {
            for (int j = 0; j < ASK_NJ; j++) {
                if (m.sp.enable) s_q[a][j] += alpha * (m.sp.q_cmd[a][j] - s_q[a][j]);
                r.q[a][j] = s_q[a][j];
            }
            for (int k = 0; k < 3; k++) {
                /* motor-side encoder divided by the 1:20 ratio; backlash 0.15 deg */
                s_motor[a][k] = s_q[a][J_PITCH + (k == 0 ? -1 : k - 1)] + 0.0026 * sin(1e-3 * (double)rand());
                r.q_motor_div[a][k] = s_motor[a][k];
            }
        }
        if (faults & F_ENCODER) r.q_motor_div[0][1] += 0.12; /* 7 deg incoherence on arm 1 pitch */

        /* tendon tensions of the two instruments (arms 0 and 2) */
        for (int i = 0; i < 2; i++) {
            int a = i == 0 ? 0 : 2;
            double wp = s_q[a][J_WPITCH], wy = s_q[a][J_WYAW], g = s_q[a][J_GRIP];
            const double k = 11.0, r_roll = 2.5;          /* N/mm, mm */
            double grip_load = 2.5 * (1.0 - fmin(1.0, g / 0.35)); /* jaws closed on the needle */
            double t[ASK_NTENDON] = {
                4.0 + k * r_roll * fmax(0.0, wp) * 0.35 + grip_load,
                4.0 + k * r_roll * fmax(0.0, -wp) * 0.35 + grip_load,
                4.0 + k * r_roll * fmax(0.0, wy) * 0.35,
                4.0 + k * r_roll * fmax(0.0, -wy) * 0.35,
            };
            for (int n = 0; n < ASK_NTENDON; n++) r.tension[i][n] = fmin(ASK_TENDON_MAX, t[n]);
        }
        if (faults & F_TENDON) r.tension[0][1] = 0.3; /* broken nitinol wire on arm 1 */

        MsgReply(rcvid, EOK, &r, sizeof r);
    }
    return NULL;
}
