/*
 * ASKLEPIOS — host emulation of the QNX Neutrino message-passing primitives.
 * Compiled ONLY when __QNX__ is not defined (Linux/macOS CI and demos).
 * On QNX the real kernel calls are used and this file is empty.
 *
 * Semantics kept from Neutrino: MsgSend blocks the client until the server
 * MsgReply()s; MsgReceive returns 0 for pulses and a receive id for messages;
 * pulses are queued and never block the sender.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#ifndef __QNX__
#include <errno.h>
#include <pthread.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>
#include "asklepios.h"

#define MAXCH 16
#define MAXPEND 64
#define MAXPULSE 256
#define COID_BASE 1000

typedef struct {
    const void *smsg; size_t sbytes;
    void *rmsg; size_t rbytes;
    int done; long status;
    pthread_cond_t cv;
} sender_t;

typedef struct {
    int used;
    pthread_mutex_t mtx;
    pthread_cond_t cv;
    sender_t *pend[MAXPEND]; int np;
    struct _pulse pulses[MAXPULSE]; int ph, pt;
} chan_t;

static chan_t ch[MAXCH];
static pthread_mutex_t g_tbl = PTHREAD_MUTEX_INITIALIZER;
/* receive ids: channel * 1000 + slot */
static sender_t *inflight[MAXCH][MAXPEND];

int ChannelCreate(unsigned flags)
{
    (void)flags;
    pthread_mutex_lock(&g_tbl);
    for (int i = 0; i < MAXCH; i++)
        if (!ch[i].used) {
            memset(&ch[i], 0, sizeof ch[i]);
            ch[i].used = 1;
            pthread_mutex_init(&ch[i].mtx, NULL);
            pthread_cond_init(&ch[i].cv, NULL);
            pthread_mutex_unlock(&g_tbl);
            return i + 1;
        }
    pthread_mutex_unlock(&g_tbl);
    errno = EAGAIN;
    return -1;
}

int ConnectAttach(uint32_t nd, int pid, int chid, unsigned index, int flags)
{
    (void)nd; (void)pid; (void)index; (void)flags;
    if (chid < 1 || chid > MAXCH || !ch[chid - 1].used) { errno = ESRCH; return -1; }
    return COID_BASE + chid;
}

static chan_t *by_coid(int coid)
{
    int c = coid - COID_BASE;
    if (c < 1 || c > MAXCH || !ch[c - 1].used) return NULL;
    return &ch[c - 1];
}

int MsgSend(int coid, const void *smsg, size_t sbytes, void *rmsg, size_t rbytes)
{
    chan_t *c = by_coid(coid);
    if (!c) { errno = EBADF; return -1; }
    sender_t s = {smsg, sbytes, rmsg, rbytes, 0, 0, PTHREAD_COND_INITIALIZER};
    pthread_mutex_lock(&c->mtx);
    while (c->np >= MAXPEND) { pthread_mutex_unlock(&c->mtx); usleep(100); pthread_mutex_lock(&c->mtx); }
    c->pend[c->np++] = &s;
    pthread_cond_broadcast(&c->cv);
    while (!s.done) pthread_cond_wait(&s.cv, &c->mtx);
    pthread_mutex_unlock(&c->mtx);
    pthread_cond_destroy(&s.cv);
    if (s.status < 0) { errno = (int)-s.status; return -1; }
    return (int)s.status;
}

int MsgSendPulse(int coid, int priority, int code, int value)
{
    (void)priority;
    chan_t *c = by_coid(coid);
    if (!c) { errno = EBADF; return -1; }
    pthread_mutex_lock(&c->mtx);
    int nt = (c->pt + 1) % MAXPULSE;
    if (nt != c->ph) {
        struct _pulse *p = &c->pulses[c->pt];
        memset(p, 0, sizeof *p);
        p->code = (int8_t)code;
        p->value.sival_int = value;
        c->pt = nt;
        pthread_cond_broadcast(&c->cv);
    }
    pthread_mutex_unlock(&c->mtx);
    return 0;
}

int MsgReceive(int chid, void *msg, size_t bytes, struct _msg_info *info)
{
    (void)info;
    if (chid < 1 || chid > MAXCH || !ch[chid - 1].used) { errno = ESRCH; return -1; }
    chan_t *c = &ch[chid - 1];
    pthread_mutex_lock(&c->mtx);
    for (;;) {
        if (c->ph != c->pt) {
            size_t n = bytes < sizeof(struct _pulse) ? bytes : sizeof(struct _pulse);
            memcpy(msg, &c->pulses[c->ph], n);
            c->ph = (c->ph + 1) % MAXPULSE;
            pthread_mutex_unlock(&c->mtx);
            return 0;
        }
        if (c->np > 0) {
            sender_t *s = c->pend[0];
            memmove(c->pend, c->pend + 1, (size_t)(c->np - 1) * sizeof c->pend[0]);
            c->np--;
            int slot = -1;
            for (int i = 0; i < MAXPEND; i++) if (!inflight[chid - 1][i]) { slot = i; break; }
            inflight[chid - 1][slot] = s;
            memcpy(msg, s->smsg, bytes < s->sbytes ? bytes : s->sbytes);
            pthread_mutex_unlock(&c->mtx);
            return chid * 1000 + slot + 1;
        }
        pthread_cond_wait(&c->cv, &c->mtx);
    }
}

int MsgReply(int rcvid, long status, const void *msg, size_t bytes)
{
    int chid = rcvid / 1000, slot = rcvid % 1000 - 1;
    if (chid < 1 || chid > MAXCH || slot < 0 || slot >= MAXPEND) { errno = ESRCH; return -1; }
    chan_t *c = &ch[chid - 1];
    pthread_mutex_lock(&c->mtx);
    sender_t *s = inflight[chid - 1][slot];
    inflight[chid - 1][slot] = NULL;
    if (!s) { pthread_mutex_unlock(&c->mtx); errno = ESRCH; return -1; }
    if (msg && bytes) memcpy(s->rmsg, msg, bytes < s->rbytes ? bytes : s->rbytes);
    s->status = status;
    s->done = 1;
    pthread_cond_signal(&s->cv);
    pthread_mutex_unlock(&c->mtx);
    return 0;
}

int MsgError(int rcvid, int err) { return MsgReply(rcvid, -err, NULL, 0); }

uint64_t ClockCycles(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000000000ull + (uint64_t)ts.tv_nsec;
}

name_attach_t *name_attach(void *dpp, const char *path, unsigned flags)
{
    (void)dpp; (void)path; (void)flags;
    name_attach_t *a = calloc(1, sizeof *a);
    a->chid = ChannelCreate(0);
    return a;
}

int name_open(const char *name, int flags)
{
    (void)name; (void)flags;
    errno = ENOSYS; /* cross-process name service only exists on QNX */
    return -1;
}

/* periodic pulse thread with absolute deadlines */
typedef struct { int coid, code; long period_ns; } tmr_t;
static void *tmr_thread(void *a)
{
    tmr_t t = *(tmr_t *)a;
    free(a);
    uint64_t next = ClockCycles();
    while (!g_quit) {
        next += (uint64_t)t.period_ns;
        uint64_t now = ClockCycles();
        if (next > now) {
            struct timespec d = {(time_t)((next - now) / 1000000000ull), (long)((next - now) % 1000000000ull)};
            nanosleep(&d, NULL);
        } else if (now - next > 50ull * (uint64_t)t.period_ns) {
            next = now; /* host was suspended: resync */
        }
        MsgSendPulse(t.coid, 0, t.code, 0);
    }
    return NULL;
}

int ask_pulse_timer(int coid, int code, int prio, long period_ns)
{
    tmr_t *t = malloc(sizeof *t);
    t->coid = coid; t->code = code; t->period_ns = period_ns;
    return ask_thread(tmr_thread, t, SCHED_FIFO, prio + 1, "timer");
}
#endif /* !__QNX__ */
