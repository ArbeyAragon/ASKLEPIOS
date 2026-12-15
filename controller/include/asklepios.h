/*
 * ASKLEPIOS — real-time controller for the CET-QUIR open-source surgical robot.
 * Message definitions (QNX native message passing) and shared types.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#ifndef ASKLEPIOS_H
#define ASKLEPIOS_H

#include <stdint.h>
#include <pthread.h>
#include "qnx_compat.h"

#define ASK_VERSION "1.0.0"
#define ASK_NAME_SUPERVISOR "asklepios/supervisor"   /* name_attach() path */

#define ASK_NARMS 3          /* 0 = right instrument, 1 = camera, 2 = left instrument */
#define ASK_NJ 8             /* q1..q8 per arm (DH table, DESIGN §E) */
#define ASK_NTENDON 4        /* per instrument */
#define ASK_LOOP_NS 1000000L /* 1 kHz teleoperation loop */
#define ASK_HB_TIMEOUT_MS 20 /* supervisor watchdog on console heartbeat */
#define ASK_TIP_VMAX 50.0    /* mm/s tip speed limit */
#define ASK_SCALE 3.0        /* master:tip motion scaling */
#define ASK_TENDON_MAX 15.0  /* N software limit */
#define ASK_HIST_BINS 40     /* loop period histogram, 25 us bins centred on 1 ms */

/* joint index inside an arm (DESIGN §E) */
enum { J_SHOULDER = 0, J_PITCH, J_YAW, J_INSERT, J_ROLL, J_WPITCH, J_WYAW, J_GRIP };

/* ---------------- message types (all > _IO_MAX) ---------------- */
enum {
    ASK_MSG_SETPOINT = 0x0601,  /* control  -> joints      */
    ASK_MSG_HEARTBEAT,          /* control  -> supervisor  */
    ASK_MSG_COMMAND,            /* telemetry/estop tool -> supervisor */
};

/* pulse codes */
enum {
    ASK_PULSE_TICK = 1,         /* 1 kHz control tick */
    ASK_PULSE_SUP_TICK,         /* 200 Hz supervisor watchdog tick */
    ASK_PULSE_QUIT,
};

typedef struct { uint16_t type; uint16_t subtype; } ask_hdr_t;

/* safety state machine (DESIGN §H) */
typedef enum {
    ST_INIT = 0, ST_SELFTEST, ST_STANDBY, ST_READY, ST_TELEOP, ST_PAUSE, ST_SAFESTOP,
    ST_COUNT
} ask_state_t;

/* faults that can be injected from the twin UI or the estop tool */
enum {
    F_NONE = 0,
    F_HEARTBEAT = 1u << 0,  /* console process stops sending heartbeats   */
    F_ENCODER   = 1u << 1,  /* motor/output dual encoder disagreement     */
    F_TENDON    = 1u << 2,  /* tendon breaks (tension < 1 N while moving) */
    F_VIDEO     = 1u << 3,  /* endoscope frames stop                      */
    F_STRESS    = 1u << 4,  /* low-priority CPU hogs (show SCHED_FIFO)     */
};

/* commands */
enum {
    CMD_POWER = 1,      /* STANDBY -> READY */
    CMD_PRESENCE,       /* arg 0/1 */
    CMD_CLUTCH,         /* arg 0/1 */
    CMD_ESTOP,          /* mushroom button */
    CMD_RESET,          /* manual re-arm after SAFE STOP */
    CMD_FAULT,          /* arg = fault bit to toggle */
    CMD_CLEAR_FAULTS,
    CMD_PROGRAM,        /* arg = program: 0 hold, 1 OR suture, 2 lunar, 3 wound closure */
};

typedef struct {
    ask_hdr_t hdr;
    int32_t enable;                  /* motion enabled by supervisor */
    double q_cmd[ASK_NARMS][ASK_NJ];
} ask_setpoint_msg_t;

typedef struct {
    double q[ASK_NARMS][ASK_NJ];         /* measured output-side joints */
    double q_motor_div[ASK_NARMS][3];    /* motor encoder / 20 for the cycloidal axes */
    double tension[2][ASK_NTENDON];      /* N, per instrument */
    uint32_t brake_engaged;
} ask_setpoint_reply_t;

typedef struct {
    ask_hdr_t hdr;
    uint32_t seq;
    uint64_t t_cycles;
    int32_t presence, clutch, video_ok, encoders_ok, tendons_ok;
    double tip_speed;                    /* mm/s, max over instruments */
} ask_heartbeat_msg_t;

typedef struct {
    int32_t state;
    int32_t motion_enabled;
    char reason[64];
} ask_heartbeat_reply_t;

typedef struct {
    ask_hdr_t hdr;
    int32_t cmd;
    int32_t arg;
} ask_command_msg_t;

typedef struct {
    int32_t state;
    char reason[64];
} ask_command_reply_t;

/* ---------------- geometry (world frame, mm, z up) ---------------- */
typedef struct { double x, y, z; } vec3;

typedef struct {
    vec3 R;            /* remote centre of motion (trocar) */
    vec3 xl, yl, zl;   /* trocar frame, zl points out of the patient */
} ask_trocar_t;

extern ask_trocar_t g_trocar[ASK_NARMS];
extern vec3 g_site;    /* surgical site (suture pad centre) */

/* ---------------- shared telemetry snapshot ---------------- */
typedef struct {
    pthread_mutex_t mtx;
    uint64_t t_us;
    int state;
    char reason[64];
    uint32_t faults;
    int presence, clutch, program;
    int program_seq;              /* bumped by every CMD_PROGRAM: restarts the program */
    double t_prog;                /* program time (s), advances only in TELEOP */
    double q[ASK_NARMS][ASK_NJ];
    double tip[ASK_NARMS][3];
    double master[2][4];          /* console hand x,y,z,grip (unscaled) */
    double tension[2][ASK_NTENDON];
    double tip_speed;
    /* timing, measured with ClockCycles() */
    double period_last_us, period_min_us, period_max_us, jitter_rms_us;
    uint32_t hist[ASK_HIST_BINS];
    uint64_t ticks, overruns;
    double ipc_joint_us, ipc_sup_us;     /* MsgSend round trips */
    double compute_us;                   /* tick work time */
    double reaction_ms;                  /* last fault -> brake latency */
    char reaction_cause[64];
    uint32_t hb_seq;
} ask_snapshot_t;

extern ask_snapshot_t g_snap;
extern volatile int g_quit;
extern int g_sup_chid, g_joint_chid, g_ctrl_chid;

/* modules */
void *supervisor_thread(void *);
void *joints_thread(void *);
void *control_thread(void *);
void *telemetry_thread(void *);
void stress_set(int on);

const char *ask_state_name(int s);

/* kinematics.c */
void ask_geometry_init(void);
void ask_ik(int arm, vec3 p, double q_out[ASK_NJ]);
vec3 ask_fk(int arm, const double q[ASK_NJ]);
vec3 v3(double x, double y, double z);
vec3 vadd(vec3 a, vec3 b);
vec3 vsub(vec3 a, vec3 b);
vec3 vscale(vec3 a, double s);
double vdot(vec3 a, vec3 b);
double vnorm(vec3 a);
vec3 vunit(vec3 a);
vec3 vcross(vec3 a, vec3 b);

/* filter.c */
typedef struct { double b0, b1, b2, a1, a2, x1, x2, y1, y2; int primed; } ask_biquad_t;
void ask_butter2_init(ask_biquad_t *f, double fc, double fs);
double ask_biquad(ask_biquad_t *f, double x);

extern int g_ws_port;
extern const char *g_web_root;
extern int g_auto;

#endif
