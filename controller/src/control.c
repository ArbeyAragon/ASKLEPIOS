/*
 * ASKLEPIOS — 1 kHz teleoperation loop (SCHED_FIFO).
 *
 * Every tick is a QNX pulse from a periodic timer. One tick:
 *   1. sample the surgeon's master handles (simulated surgical program)
 *   2. 6 Hz 2nd-order Butterworth filter (tremor suppression), 3:1 scaling
 *   3. 50 mm/s tip speed limiter
 *   4. inverse kinematics about each trocar's remote centre of motion
 *   5. MsgSend(setpoints) to the joint server  -> measured joints
 *   6. MsgSend(heartbeat) to the supervisor    -> state / motion enable
 * Period, jitter and both IPC round trips are measured with ClockCycles().
 *
 * Surgical programs ported from CET-QUIR (original/cad-source):
 *   1 = "OR suture": the console suture gesture of quir-quirofano
 *       (8 s period, clutch at 1.5 s, needle arc with the right hand,
 *       grasper holding tissue with the left, camera tracking the field).
 *   2 = "Lunar hospital": same procedure from luna-hospital, tele-operated
 *       from Earth through a 2.6 s one-way link in supervised mode
 *       (delay line + 20 mm/s tip limit).
 *   0 = hold.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <errno.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "asklepios.h"

#define DEG (M_PI / 180.0)
#define T_GESTURE 8.0
#define T_CLUTCH 1.5
#define LUNAR_DELAY_TICKS 2600   /* 2.6 s Earth -> Moon one-way, at 1 kHz */

typedef struct { double dx, dy, dz, roll, pitch, yaw, open; } gesture_t;

static double smooth(double u) { u = fmin(1, fmax(0, u)); return u * u * (3 - 2 * u); }
static double ramp(double t, double t0, double t1, double a, double b) { return a + (b - a) * smooth((t - t0) / (t1 - t0)); }

/* gestoSutura() from original/cad-source/_quir-consola.ts, unchanged */
static gesture_t suture_gesture(int right, double t)
{
    double tt = fmod(fmod(t, T_GESTURE) + T_GESTURE, T_GESTURE);
    double t0 = T_CLUTCH, t1 = T_GESTURE - 1.5;
    double p = (tt <= t0 || tt >= t1) ? 0 : 2 * M_PI * (tt - t0) / (t1 - t0);
    double s = sin(p), c1 = (1 - cos(p)) / 2;
    gesture_t g;
    if (right) {
        g.dx = 18 * s; g.dy = -16 * c1; g.dz = -24 * c1;
        g.roll = 50 * s; g.pitch = -12 * c1; g.yaw = 8 * s;
        g.open = tt < 2.2 ? ramp(tt, 1.5, 2.2, 18, 4) : ramp(tt, 6.3, 7, 4, 18);
    } else {
        g.dx = -8 * s; g.dy = 8 * c1; g.dz = 12 * s;
        g.roll = -25 * s; g.pitch = 6 * s; g.yaw = -6 * c1;
        g.open = tt < 2 ? ramp(tt, 1.5, 2, 18, 5) : ramp(tt, 7, 7.6, 5, 18);
    }
    return g;
}

static gesture_t s_delay[LUNAR_DELAY_TICKS][2];

static void stats_tick(double period_us, double work_us)
{
    static double ema_var = 0;
    double e = period_us - ASK_LOOP_NS / 1000.0;
    ema_var = 0.999 * ema_var + 0.001 * e * e;
    int bin = (int)((period_us - 500.0) / 25.0);
    if (bin < 0) bin = 0;
    if (bin >= ASK_HIST_BINS) bin = ASK_HIST_BINS - 1;
    g_snap.hist[bin]++;
    g_snap.period_last_us = period_us;
    if (period_us < g_snap.period_min_us || g_snap.period_min_us == 0) g_snap.period_min_us = period_us;
    if (period_us > g_snap.period_max_us) g_snap.period_max_us = period_us;
    if (period_us > 1500.0) g_snap.overruns++;
    g_snap.jitter_rms_us = sqrt(ema_var);
    g_snap.compute_us = work_us;
}

void *control_thread(void *arg)
{
    (void)arg;
    const double cps = (double)ask_cycles_per_sec();
    const double dt = ASK_LOOP_NS * 1e-9;
    int self = ConnectAttach(ND_LOCAL_NODE, 0, g_ctrl_chid, _NTO_SIDE_CHANNEL, 0);
    int joint_coid = ConnectAttach(ND_LOCAL_NODE, 0, g_joint_chid, _NTO_SIDE_CHANNEL, 0);
    int sup_coid = ConnectAttach(ND_LOCAL_NODE, 0, g_sup_chid, _NTO_SIDE_CHANNEL, 0);
    if (self == -1 || joint_coid == -1 || sup_coid == -1) { perror("ConnectAttach"); g_quit = 1; return NULL; }

    ask_biquad_t filt[2][7];
    for (int h = 0; h < 2; h++)
        for (int k = 0; k < 7; k++) ask_butter2_init(&filt[h][k], 6.0, 1.0 / dt);

    /* start pose: tips at the suture site, wrist neutral, jaws open 18 deg */
    const double off[ASK_NARMS] = {-30, 0, 30};
    vec3 tgt[ASK_NARMS];
    ask_setpoint_msg_t sp;
    memset(&sp, 0, sizeof sp);
    sp.hdr.type = ASK_MSG_SETPOINT;
    for (int a = 0; a < ASK_NARMS; a++) {
        tgt[a] = vadd(g_site, v3(off[a], 0, 0));
        if (a == 1) tgt[a] = vadd(g_site, v3(0, 0, 45));
        ask_ik(a, tgt[a], sp.q_cmd[a]);
        sp.q_cmd[a][J_GRIP] = 18 * DEG;
    }
    ask_setpoint_reply_t meas;
    memcpy(meas.q, sp.q_cmd, sizeof meas.q);

    ask_heartbeat_msg_t hb;
    memset(&hb, 0, sizeof hb);
    hb.hdr.type = ASK_MSG_HEARTBEAT;
    ask_heartbeat_reply_t hbr;
    memset(&hbr, 0, sizeof hbr);

    ask_pulse_timer(self, ASK_PULSE_TICK, 50, ASK_LOOP_NS);

    struct _pulse pulse;
    uint64_t prev = 0, t_teleop = 0;
    uint64_t tick = 0;
    double t_prog = 0;
    int last_prog = -1;

    while (!g_quit) {
        int rcvid = MsgReceive(g_ctrl_chid, &pulse, sizeof pulse, NULL);
        if (rcvid == -1) { if (errno == EINTR) continue; perror("control MsgReceive"); break; }
        if (rcvid > 0) { MsgError(rcvid, ENOSYS); continue; }
        if (pulse.code == ASK_PULSE_QUIT) break;
        if (pulse.code != ASK_PULSE_TICK) continue;

        uint64_t t0 = ClockCycles();
        double period_us = prev ? (double)(t0 - prev) * 1e6 / cps : ASK_LOOP_NS / 1000.0;
        prev = t0;
        tick++;

        pthread_mutex_lock(&g_snap.mtx);
        int program = g_snap.program;
        uint32_t faults = g_snap.faults;
        pthread_mutex_unlock(&g_snap.mtx);

        int teleop = (hbr.state == ST_TELEOP);
        if (program != last_prog) { t_prog = 0; last_prog = program; memset(s_delay, 0, sizeof s_delay); }
        if (teleop) { t_prog += dt; t_teleop++; }

        /* 1. master handles (surgeon), unscaled console coordinates */
        gesture_t g[2];
        for (int h = 0; h < 2; h++) {
            if (program == 0) memset(&g[h], 0, sizeof g[h]), g[h].open = 18;
            else g[h] = suture_gesture(h == 0, t_prog);
        }
        /* lunar link: what the robot executes now was commanded 2.6 s ago */
        if (program == 2) {
            int slot = (int)(tick % LUNAR_DELAY_TICKS);
            gesture_t now[2] = {g[0], g[1]};
            if (t_prog * 1000.0 < LUNAR_DELAY_TICKS) { memset(g, 0, sizeof g); g[0].open = g[1].open = 18; }
            else { g[0] = s_delay[slot][0]; g[1] = s_delay[slot][1]; }
            s_delay[slot][0] = now[0]; s_delay[slot][1] = now[1];
        }

        /* 2. filter + 3:1 scaling (orientation 1:1) ; 3. speed limit ; 4. IK */
        double vmax = (program == 2 ? 20.0 : ASK_TIP_VMAX) * dt;
        double vtip = 0;
        for (int h = 0; h < 2; h++) {
            int a = h == 0 ? 0 : 2;
            double *gv = &g[h].dx;
            for (int k = 0; k < 7; k++) gv[k] = ask_biquad(&filt[h][k], gv[k]);
            vec3 want = vadd(vadd(g_site, v3(off[a], 0, 0)), v3(-g[h].dx / ASK_SCALE, -g[h].dy / ASK_SCALE, g[h].dz / ASK_SCALE));
            if (teleop) {
                vec3 d = vsub(want, tgt[a]);
                double n = vnorm(d);
                if (n > vmax) d = vscale(d, vmax / n);
                tgt[a] = vadd(tgt[a], d);
                vtip = fmax(vtip, fmin(n, vmax) / dt);
            }
            ask_ik(a, tgt[a], sp.q_cmd[a]);
            if (teleop) {
                sp.q_cmd[a][J_ROLL] = g[h].roll * DEG;
                sp.q_cmd[a][J_WPITCH] = fmax(-80, fmin(80, g[h].pitch)) * DEG;
                sp.q_cmd[a][J_WYAW] = fmax(-80, fmin(80, g[h].yaw)) * DEG;
                sp.q_cmd[a][J_GRIP] = fmax(0, fmin(60, g[h].open)) * DEG;
            }
        }
        /* camera: aims between the two tips with an 8 mm pan, tip 45 mm short of the field */
        {
            vec3 mid = vscale(vadd(tgt[0], tgt[2]), 0.5);
            mid.x += 8 * sin(2 * M_PI * t_prog / T_GESTURE) * (program ? 1 : 0);
            vec3 cam_aim = mid;
            ask_ik(1, cam_aim, sp.q_cmd[1]);
            sp.q_cmd[1][J_INSERT] = fmax(0, sp.q_cmd[1][J_INSERT] - 45.0);
        }
        sp.enable = teleop;

        /* 5. joints (IPC round trip #1) */
        uint64_t c0 = ClockCycles();
        if (MsgSend(joint_coid, &sp, sizeof sp, &meas, sizeof meas) == -1) perror("MsgSend joints");
        uint64_t c1 = ClockCycles();

        int enc_ok = 1, ten_ok = 1;
        for (int a = 0; a < ASK_NARMS; a++)
            for (int k = 0; k < 3; k++) {
                int j = k == 0 ? J_SHOULDER : (k == 1 ? J_PITCH : J_YAW);
                if (fabs(meas.q_motor_div[a][k] - meas.q[a][j]) > 0.05) enc_ok = 0;
            }
        for (int i = 0; i < 2; i++)
            for (int n = 0; n < ASK_NTENDON; n++)
                if (meas.tension[i][n] < 1.0) ten_ok = 0;

        /* 6. heartbeat to the supervisor (IPC round trip #2) — unless the
         * "console hang" fault is injected: then the watchdog must fire. */
        uint64_t c2 = c1, c3 = c1;
        if (!(faults & F_HEARTBEAT)) {
            hb.seq++;
            hb.t_cycles = t0;
            hb.video_ok = !(faults & F_VIDEO);
            hb.encoders_ok = enc_ok;
            hb.tendons_ok = ten_ok;
            hb.tip_speed = vtip;
            c2 = ClockCycles();
            if (MsgSend(sup_coid, &hb, sizeof hb, &hbr, sizeof hbr) == -1) perror("MsgSend supervisor");
            c3 = ClockCycles();
        } else {
            pthread_mutex_lock(&g_snap.mtx);
            hbr.state = g_snap.state;
            pthread_mutex_unlock(&g_snap.mtx);
        }
        uint64_t t_end = ClockCycles();

        /* publish */
        pthread_mutex_lock(&g_snap.mtx);
        stats_tick(period_us, (double)(t_end - t0) * 1e6 / cps);
        g_snap.ticks = tick;
        g_snap.t_us = (uint64_t)((double)t0 * 1e6 / cps);
        g_snap.ipc_joint_us = (double)(c1 - c0) * 1e6 / cps;
        if (c3 > c2) g_snap.ipc_sup_us = (double)(c3 - c2) * 1e6 / cps;
        g_snap.hb_seq = hb.seq;
        g_snap.tip_speed = vtip;
        memcpy(g_snap.q, meas.q, sizeof g_snap.q);
        memcpy(g_snap.tension, meas.tension, sizeof g_snap.tension);
        for (int a = 0; a < ASK_NARMS; a++) {
            vec3 p = ask_fk(a, meas.q[a]);
            g_snap.tip[a][0] = p.x; g_snap.tip[a][1] = p.y; g_snap.tip[a][2] = p.z;
        }
        for (int h = 0; h < 2; h++) {
            g_snap.master[h][0] = g[h].dx; g_snap.master[h][1] = g[h].dy;
            g_snap.master[h][2] = g[h].dz; g_snap.master[h][3] = g[h].open;
        }
        pthread_mutex_unlock(&g_snap.mtx);
        (void)t_teleop;
    }
    return NULL;
}
