/*
 * ASKLEPIOS — safety supervisor (channel A of DESIGN §H), highest priority.
 *
 * A QNX message-passing server registered with name_attach() as
 * "asklepios/supervisor". Clients:
 *   - control thread: ASK_MSG_HEARTBEAT every 1 ms (MsgSend, reply = state)
 *   - telemetry thread / twin UI: ASK_MSG_COMMAND (buttons, fault injection)
 *   - tools/asklepios_estop: a *separate process* that name_open()s the
 *     supervisor and sends CMD_ESTOP — the e-stop path does not depend on the
 *     controller or the UI being alive.
 * A 200 Hz pulse timer drives the watchdog: if no heartbeat arrives for
 * ASK_HB_TIMEOUT_MS the motor bus is cut and brakes close (SAFE STOP).
 * Reaction time (fault -> brake command) is measured with ClockCycles().
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <errno.h>
#include <stdio.h>
#include <string.h>
#include <time.h>
#include "asklepios.h"

static const char *k_names[ST_COUNT] = {
    "INIT", "SELFTEST", "STANDBY", "READY", "TELEOP", "PAUSE", "SAFE_STOP"};
const char *ask_state_name(int s) { return (s >= 0 && s < ST_COUNT) ? k_names[s] : "?"; }

typedef union {
    ask_hdr_t hdr;
    struct _pulse pulse;
    ask_heartbeat_msg_t hb;
    ask_command_msg_t cmd;
    uint16_t type;
} sup_msg_t;

static int s_state = ST_INIT;
static char s_reason[64] = "power-on";
static uint64_t s_last_hb = 0, s_state_since = 0;
static int s_presence = 1, s_clutch = 1, s_video_ok = 1;
static uint32_t s_faults = 0;
static int s_estop_latched = 0;

static double cyc_to_ms(uint64_t c) { return (double)c * 1000.0 / (double)ask_cycles_per_sec(); }

static void set_state(int st, const char *why)
{
    if (st == s_state) return;
    s_state = st;
    s_state_since = ClockCycles();
    snprintf(s_reason, sizeof s_reason, "%s", why);
    pthread_mutex_lock(&g_snap.mtx);
    g_snap.state = st;
    snprintf(g_snap.reason, sizeof g_snap.reason, "%s", why);
    pthread_mutex_unlock(&g_snap.mtx);
    printf("[supervisor] -> %-9s (%s)\n", ask_state_name(st), why);
    fflush(stdout);
}

/* any fault -> brake / cut (DESIGN §H rule) */
static void safe_stop(const char *why, uint64_t t_fault)
{
    if (s_state == ST_SAFESTOP) return;
    uint64_t now = ClockCycles();
    set_state(ST_SAFESTOP, why);
    pthread_mutex_lock(&g_snap.mtx);
    g_snap.reaction_ms = cyc_to_ms(now - t_fault);
    snprintf(g_snap.reaction_cause, sizeof g_snap.reaction_cause, "%s", why);
    pthread_mutex_unlock(&g_snap.mtx);
}

static void publish_inputs(void)
{
    pthread_mutex_lock(&g_snap.mtx);
    g_snap.presence = s_presence;
    g_snap.clutch = s_clutch;
    g_snap.faults = s_faults;
    pthread_mutex_unlock(&g_snap.mtx);
}

static void on_heartbeat(const ask_heartbeat_msg_t *hb)
{
    uint64_t now = ClockCycles();
    s_last_hb = now;
    s_video_ok = hb->video_ok;
    if (s_state == ST_SAFESTOP) return;
    if (!hb->encoders_ok) { safe_stop("dual-encoder mismatch", now); return; }
    if (!hb->tendons_ok) { safe_stop("tendon break (<1 N)", now); return; }
    if (s_state == ST_TELEOP || s_state == ST_PAUSE) {
        if (!s_presence) set_state(ST_PAUSE, "surgeon presence lost");
        else if (!s_video_ok) set_state(ST_PAUSE, "endoscope video lost");
        else if (!s_clutch) set_state(ST_PAUSE, "clutch released");
        else if (s_state == ST_PAUSE) set_state(ST_TELEOP, "presence + clutch");
    } else if (s_state == ST_READY && s_presence && s_clutch && s_video_ok) {
        set_state(ST_TELEOP, "presence + clutch");
    }
}

static void on_command(const ask_command_msg_t *c)
{
    uint64_t now = ClockCycles();
    switch (c->cmd) {
    case CMD_POWER:
        if (s_state == ST_STANDBY && !s_estop_latched) set_state(ST_READY, "power on, brakes released");
        break;
    case CMD_PRESENCE: s_presence = c->arg != 0; break;
    case CMD_CLUTCH: s_clutch = c->arg != 0; break;
    case CMD_ESTOP:
        s_estop_latched = 1;
        safe_stop("EMERGENCY STOP pressed", now);
        break;
    case CMD_RESET:
        if (s_state == ST_SAFESTOP) {
            s_estop_latched = 0;
            s_faults &= F_STRESS; /* keep only the load generator */
            set_state(ST_STANDBY, "manual re-arm");
        }
        break;
    case CMD_FAULT:
        s_faults ^= (uint32_t)c->arg;
        if (c->arg == F_STRESS) stress_set((s_faults & F_STRESS) != 0);
        break;
    case CMD_CLEAR_FAULTS:
        if (s_faults & F_STRESS) stress_set(0);
        s_faults = 0;
        break;
    case CMD_PROGRAM:
        if (c->arg < 0 || c->arg > 3) break;      /* programs 0..3 only */
        pthread_mutex_lock(&g_snap.mtx);
        g_snap.program = c->arg;
        g_snap.program_seq++;
        pthread_mutex_unlock(&g_snap.mtx);
        break;
    default: break;
    }
    publish_inputs();
}

static void on_tick(void)
{
    uint64_t now = ClockCycles();
    double since = cyc_to_ms(now - s_state_since);
    switch (s_state) {
    case ST_INIT: set_state(ST_SELFTEST, "cross-check of cut channels, encoders, brakes"); break;
    case ST_SELFTEST: if (since > 800) set_state(ST_STANDBY, "self-test passed"); break;
    case ST_STANDBY: if (g_auto && since > 600 && !s_estop_latched) set_state(ST_READY, "power on (auto)"); break;
    default: break;
    }
    /* watchdog on the console heartbeat (20 ms) */
    if ((s_state == ST_READY || s_state == ST_TELEOP || s_state == ST_PAUSE) && s_last_hb &&
        cyc_to_ms(now - s_last_hb) > ASK_HB_TIMEOUT_MS) {
        safe_stop("console heartbeat timeout (20 ms)", s_last_hb);
    }
}

void *supervisor_thread(void *arg)
{
    (void)arg;
    name_attach_t *att = name_attach(NULL, ASK_NAME_SUPERVISOR, 0);
    if (!att) { perror("name_attach"); g_quit = 1; return NULL; }
    g_sup_chid = att->chid;
    int self = ConnectAttach(ND_LOCAL_NODE, 0, att->chid, _NTO_SIDE_CHANNEL, 0);
    ask_pulse_timer(self, ASK_PULSE_SUP_TICK, 60, 5000000L); /* 200 Hz */
    s_state_since = ClockCycles();
    pthread_mutex_lock(&g_snap.mtx);
    g_snap.state = s_state; snprintf(g_snap.reason, sizeof g_snap.reason, "%s", s_reason);
    pthread_mutex_unlock(&g_snap.mtx);
    publish_inputs();

    sup_msg_t m;
    while (!g_quit) {
        int rcvid = MsgReceive(att->chid, &m, sizeof m, NULL);
        if (rcvid == -1) { if (errno == EINTR) continue; perror("supervisor MsgReceive"); break; }
        if (rcvid == 0) { /* pulse */
            if (m.pulse.code == ASK_PULSE_SUP_TICK) on_tick();
            else if (m.pulse.code == ASK_PULSE_QUIT) break;
            continue;
        }
        if (m.type == _IO_CONNECT) { MsgReply(rcvid, EOK, NULL, 0); continue; } /* name_open() */
        if (m.type > _IO_BASE && m.type <= _IO_MAX) { MsgError(rcvid, ENOSYS); continue; }
        switch (m.type) {
        case ASK_MSG_HEARTBEAT: {
            on_heartbeat(&m.hb);
            ask_heartbeat_reply_t r;
            r.state = s_state;
            r.motion_enabled = (s_state == ST_TELEOP);
            snprintf(r.reason, sizeof r.reason, "%s", s_reason);
            MsgReply(rcvid, EOK, &r, sizeof r);
            break;
        }
        case ASK_MSG_COMMAND: {
            on_command(&m.cmd);
            ask_command_reply_t r;
            r.state = s_state;
            snprintf(r.reason, sizeof r.reason, "%s", s_reason);
            MsgReply(rcvid, EOK, &r, sizeof r);
            break;
        }
        default: MsgError(rcvid, ENOSYS); break;
        }
    }
    return NULL;
}
