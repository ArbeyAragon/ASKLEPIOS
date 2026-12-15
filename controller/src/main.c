/*
 * ASKLEPIOS — real-time controller for the CET-QUIR open-source surgical robot
 * on QNX Neutrino 8.0.
 *
 * Thread / priority map (SCHED_FIFO on QNX):
 *   supervisor  prio 60  name_attach("asklepios/supervisor"), 200 Hz watchdog
 *   joints      prio 55  joint drive server (CAN-FD boards stand-in)
 *   control     prio 50  1 kHz teleoperation loop driven by a timer pulse
 *   telemetry   prio 12  HTTP + WebSocket digital twin server
 *   stress x3   prio  8  optional CPU hogs to prove the loop is unaffected
 *
 * usage: asklepios_rt [--port 8080] [--web ../web] [--auto] [--program N]
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#include <errno.h>
#include <pthread.h>
#include <sched.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include "asklepios.h"

ask_snapshot_t g_snap = {.mtx = PTHREAD_MUTEX_INITIALIZER};
volatile int g_quit = 0;
int g_sup_chid = -1, g_joint_chid = -1, g_ctrl_chid = -1;
int g_ws_port = 8080;
const char *g_web_root = "web";
int g_auto = 0;

/* ---------------- pulse timer ---------------- */
#ifdef __QNX__
int ask_pulse_timer(int coid, int code, int prio, long period_ns)
{
    struct sigevent ev;
    timer_t tid;
    SIGEV_PULSE_INIT(&ev, coid, prio, code, 0);
    if (timer_create(CLOCK_MONOTONIC, &ev, &tid) == -1) { perror("timer_create"); return -1; }
    struct itimerspec it;
    it.it_value.tv_sec = 0; it.it_value.tv_nsec = period_ns;
    it.it_interval = it.it_value;
    return timer_settime(tid, 0, &it, NULL);
}
#endif

int ask_thread(void *(*fn)(void *), void *arg, int policy, int prio, const char *name)
{
    pthread_attr_t at;
    pthread_t th;
    pthread_attr_init(&at);
    pthread_attr_setdetachstate(&at, PTHREAD_CREATE_DETACHED);
    pthread_attr_setinheritsched(&at, PTHREAD_EXPLICIT_SCHED);
    pthread_attr_setschedpolicy(&at, policy);
    struct sched_param sp = {.sched_priority = prio};
    pthread_attr_setschedparam(&at, &sp);
    int rc = pthread_create(&th, &at, fn, arg);
    if (rc == EPERM || rc == EINVAL) { /* host without RT privileges */
        pthread_attr_setinheritsched(&at, PTHREAD_INHERIT_SCHED);
        rc = pthread_create(&th, &at, fn, arg);
        if (!rc) fprintf(stderr, "[main] %s: no RT privileges, running with default scheduling\n", name);
    }
    pthread_attr_destroy(&at);
#ifdef __QNX__
    if (!rc) pthread_setname_np(th, name);
#endif
    return rc;
}

/* ---------------- CPU stress (low priority) ---------------- */
static volatile int s_stress = 0;
static void *hog(void *a)
{
    (void)a;
    volatile double x = 1.0;
    for (;;) {
        while (!s_stress && !g_quit) usleep(20000);
        if (g_quit) break;
        for (int i = 0; i < 2000000 && s_stress; i++) x = x * 1.0000001 + 1e-9;
    }
    return NULL;
}
void stress_set(int on)
{
    static int started = 0;
    s_stress = on;
    if (on && !started) {
        started = 1;
        for (int i = 0; i < 3; i++) ask_thread(hog, NULL, SCHED_FIFO, 8, "stress");
    }
    printf("[main] CPU stress %s\n", on ? "ON (3 busy threads @ prio 8)" : "off");
}

static void on_sig(int s) { (void)s; g_quit = 1; }

int main(int argc, char **argv)
{
    int program = 3;
    for (int i = 1; i < argc; i++) {
        if (!strcmp(argv[i], "--port") && i + 1 < argc) g_ws_port = atoi(argv[++i]);
        else if (!strcmp(argv[i], "--web") && i + 1 < argc) g_web_root = argv[++i];
        else if (!strcmp(argv[i], "--auto")) g_auto = 1;
        else if (!strcmp(argv[i], "--program") && i + 1 < argc) { program = atoi(argv[++i]); if (program < 0 || program > 3) { fprintf(stderr, "--program must be 0, 1, 2 or 3\n"); return 2; } }
        else { fprintf(stderr, "usage: %s [--port N] [--web DIR] [--auto] [--program 0|1|2|3]\n", argv[0]); return 2; }
    }
    signal(SIGINT, on_sig);
    signal(SIGTERM, on_sig);
    signal(SIGPIPE, SIG_IGN);

    printf("ASKLEPIOS %s — CET-QUIR surgical robot controller (%s)\n", ASK_VERSION, ASK_PLATFORM);
    ask_geometry_init();
    g_snap.program = program;

    /* the main thread itself runs at a high FIFO priority while it sets up */
    struct sched_param mp = {.sched_priority = 40};
    pthread_setschedparam(pthread_self(), SCHED_FIFO, &mp);

    g_joint_chid = ChannelCreate(0);
    g_ctrl_chid = ChannelCreate(0);
    if (g_joint_chid == -1 || g_ctrl_chid == -1) { perror("ChannelCreate"); return 1; }

    ask_thread(supervisor_thread, NULL, SCHED_FIFO, 60, "supervisor");
    for (int i = 0; i < 200 && g_sup_chid < 0; i++) usleep(5000);
    if (g_sup_chid < 0) { fprintf(stderr, "supervisor did not start\n"); return 1; }
    ask_thread(joints_thread, NULL, SCHED_FIFO, 55, "joints");
    ask_thread(control_thread, NULL, SCHED_FIFO, 50, "control");
    ask_thread(telemetry_thread, NULL, SCHED_FIFO, 12, "telemetry");

    while (!g_quit) {
        sleep(1);
        pthread_mutex_lock(&g_snap.mtx);
        printf("[%7.1fs] %-9s loop %.1f us (min %.1f max %.1f, rms jitter %.2f us) ipc j=%.1f s=%.1f us  overruns=%llu\n",
               g_snap.ticks / 1000.0, ask_state_name(g_snap.state), g_snap.period_last_us, g_snap.period_min_us,
               g_snap.period_max_us, g_snap.jitter_rms_us, g_snap.ipc_joint_us, g_snap.ipc_sup_us,
               (unsigned long long)g_snap.overruns);
        pthread_mutex_unlock(&g_snap.mtx);
        fflush(stdout);
    }
    printf("ASKLEPIOS: shutdown\n");
    return 0;
}
