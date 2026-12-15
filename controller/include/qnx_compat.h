/*
 * ASKLEPIOS — QNX Neutrino kernel API layer.
 *
 * On QNX 8.0 (__QNX__ defined) this header simply includes the real
 * Neutrino headers: every ChannelCreate / MsgSend / MsgReceive / MsgReply /
 * MsgSendPulse / ClockCycles / name_attach call goes straight to the
 * microkernel.
 *
 * On a non-QNX development host (Linux/macOS) it declares a small,
 * in-process emulation with the same signatures and the same synchronous
 * Send/Receive/Reply semantics, so the exact same controller source can be
 * unit-tested and demoed without the SDP. The emulation is NOT real-time and
 * is only meant for CI and for people without a QNX target.
 *
 * SPDX-License-Identifier: Apache-2.0
 */
#ifndef ASK_QNX_COMPAT_H
#define ASK_QNX_COMPAT_H

#include <stdint.h>
#include <stddef.h>
#include <signal.h>

#ifdef __QNX__

#include <sys/neutrino.h>
#include <sys/netmgr.h>
#include <sys/dispatch.h>
#include <sys/syspage.h>
#include <sys/iomsg.h>
#include <time.h>

#define ASK_PLATFORM "QNX Neutrino"
static inline uint64_t ask_cycles_per_sec(void) { return SYSPAGE_ENTRY(qtime)->cycles_per_sec; }

#else /* ---------------- host emulation ---------------- */

#define ASK_PLATFORM "host-emulation"
#define ND_LOCAL_NODE 0
#define _NTO_SIDE_CHANNEL 0x40000000
#define _NTO_CHF_DISCONNECT 0
#define _IO_CONNECT 0x100
#define _IO_BASE 0x100
#define _IO_MAX 0x1FF
#define EOK 0
#define _PULSE_CODE_MINAVAIL 0
#define _PULSE_CODE_DISCONNECT (-33)
#define _PULSE_CODE_UNBLOCK (-32)

struct _pulse {
    uint16_t type;
    uint16_t subtype;
    int8_t code;
    uint8_t zero[3];
    union sigval value;
    int32_t scoid;
};

struct _msg_info { int pid; int tid; int chid; int scoid; int coid; };

typedef struct _name_attach { void *dpp; int chid; int mntid; } name_attach_t;

int ChannelCreate(unsigned flags);
int ConnectAttach(uint32_t nd, int pid, int chid, unsigned index, int flags);
int MsgSend(int coid, const void *smsg, size_t sbytes, void *rmsg, size_t rbytes);
int MsgReceive(int chid, void *msg, size_t bytes, struct _msg_info *info);
int MsgReply(int rcvid, long status, const void *msg, size_t bytes);
int MsgError(int rcvid, int err);
int MsgSendPulse(int coid, int priority, int code, int value);
uint64_t ClockCycles(void);
name_attach_t *name_attach(void *dpp, const char *path, unsigned flags);
int name_open(const char *name, int flags);

static inline uint64_t ask_cycles_per_sec(void) { return 1000000000ull; }

#endif /* __QNX__ */

/* Periodic pulse timer: on QNX a real timer_create(SIGEV_PULSE) delivering a
 * pulse to `coid` every period_ns; on the host a helper thread. */
int ask_pulse_timer(int coid, int code, int prio, long period_ns);

/* Create a thread with an explicit scheduling policy/priority
 * (SCHED_FIFO on QNX). Falls back to default scheduling when the host
 * refuses (e.g. not root on Linux). Returns 0 on success. */
int ask_thread(void *(*fn)(void *), void *arg, int policy, int prio, const char *name);

#endif
