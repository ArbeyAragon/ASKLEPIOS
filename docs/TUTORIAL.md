# Tutorial: a 1 kHz surgical-robot controller on QNX 8.0, step by step

This tutorial follows ASKLEPIOS from an empty QNX target to a surgical robot twin running live in your browser. Along the way it explains every QNX mechanism the controller relies on. It assumes basic C and Linux.

> ASKLEPIOS is a research and education platform, **not a medical device**.

## 0. What you need

| Item | Notes |
|---|---|
| QNX SDP 8.0 + licence | Free non-commercial licence through *QNX Everywhere* (myQNX account → QNX Software Center). The SDP host must be Linux x86-64 or Windows x86-64. |
| A target | **QEMU** (x86_64 or aarch64) on the Linux host, or a **Raspberry Pi 4/5** with the QNX 8.0 image. |
| A browser | Any modern browser that can reach the target. |

Without any of these you can still follow steps 3–7 with the host build (`make host`), which emulates the Neutrino calls in one process.

## 1. Prepare the SDP and a target

```bash
source ~/qnx800/qnxsdp-env.sh          # sets QNX_HOST / QNX_TARGET and puts qcc on PATH
qcc -V                                  # lists gcc_ntoaarch64le, gcc_ntox86_64, ...
```

**QEMU target:** the SDP's `mkqnximage` tool builds and boots a ready-made QEMU image (see the QNX docs for *QNX SDP 8.0 → QEMU target*). Once it is booted, note the target IP and check `ssh root@<ip>` works.

**Raspberry Pi:** flash the QNX 8.0 Raspberry Pi image from QNX Everywhere, boot it, and note its IP.

## 2. Get and build ASKLEPIOS

```bash
git clone https://github.com/ArbeyAragon/ASKLEPIOS.git
cd ASKLEPIOS/controller
make qnx                 # Raspberry Pi / QEMU aarch64 -> build/qnx-aarch64le/
make qnx ARCH=x86_64     # QEMU x86_64              -> build/qnx-x86_64/
```

The Makefile calls `qcc -Vgcc_nto<arch>` and links `-lsocket` (on QNX, sockets live in libsocket). There is no other dependency: the WebSocket server, SHA-1 and base64 are in `telemetry.c`.

## 3. Copy and run

```bash
T=root@<target-ip>
scp build/qnx-aarch64le/asklepios_rt build/qnx-aarch64le/asklepios_estop $T:/tmp/
scp -r ../web $T:/tmp/web
ssh $T '/tmp/asklepios_rt --web /tmp/web --port 8080 --auto'
```

Expected console output:

```
ASKLEPIOS 1.0.0 — CET-QUIR surgical robot controller (QNX Neutrino)
[supervisor] -> SELFTEST  (cross-check of cut channels, encoders, brakes)
[telemetry] digital twin on http://<target-ip>:8080/  (WebSocket on the same port)
[supervisor] -> STANDBY   (self-test passed)
[supervisor] -> READY     (power on (auto))
[supervisor] -> TELEOP    (presence + clutch)
[    2.0s] TELEOP    loop 1000.0 us (min … max …, rms jitter … us) ipc j=… s=… us  overruns=0
```

Open `http://<target-ip>:8080/`. The badge reads **LIVE · QNX CONTROLLER** and the top bar shows `QNX Neutrino · QNX 8.0.x · aarch64le`.

## 4. The architecture in one picture

```
             +------------------------- asklepios_rt (one process) -------------------------+
 timer pulse |  control  (FIFO 50)  --MsgSend(setpoint)-->  joints     (FIFO 55)             |
 every 1 ms  |      |                 <--MsgReply(measured)--                                |
  ---------> |      +--MsgSend(heartbeat)-->  supervisor (FIFO 60) <--MsgSend(cmd)-- telemetry (FIFO 12) <-- WebSocket <-- browser twin
             |                     <--MsgReply(state)--    ^  name_attach("asklepios/supervisor")
             +-----------------------------------------------|-------------------------------+
                                                             |  name_open + MsgSend (separate process)
                                                     asklepios_estop
```

## 5. QNX mechanisms, one at a time

### 5.1 A periodic loop driven by a pulse (`src/main.c`, `src/control.c`)

```c
struct sigevent ev;
SIGEV_PULSE_INIT(&ev, coid, prio, ASK_PULSE_TICK, 0);
timer_create(CLOCK_MONOTONIC, &ev, &tid);           // kernel delivers a pulse...
it.it_value.tv_nsec = it.it_interval.tv_nsec = 1000000;
timer_settime(tid, 0, &it, NULL);                   // ...every 1 ms
for (;;) {
    rcvid = MsgReceive(chid, &pulse, sizeof pulse, NULL);   // rcvid == 0 -> pulse
    ...one control tick...
}
```

Pulses are tiny, non-blocking messages queued at the timer's priority. The control thread sleeps in `MsgReceive()` and wakes exactly when the kernel delivers the tick.

### 5.2 Synchronous IPC: Send / Receive / Reply (`src/joints.c`)

The control loop sends setpoints and gets the measured state back in **one** call:

```c
MsgSend(joint_coid, &setpoint, sizeof setpoint, &measured, sizeof measured);
```

The joint server does `MsgReceive()` → advance the model by 1 ms → `MsgReply()`. Neutrino copies the data directly between address spaces, and the sender inherits the server's attention through priority inheritance. The twin shows this round trip in µs, measured with `ClockCycles()`.

### 5.3 A named server that other processes can find (`src/supervisor.c`, `tools/asklepios_estop.c`)

```c
name_attach_t *att = name_attach(NULL, "asklepios/supervisor", 0);   // server
int coid = name_open("asklepios/supervisor", 0);                     // another process
MsgSend(coid, &estop, sizeof estop, &reply, sizeof reply);
```

A server registered with `name_attach()` also receives `_IO_CONNECT` messages from `name_open()`. Reply `EOK` to them (the supervisor does).

Try it while the robot is suturing:

```bash
ssh $T /tmp/asklepios_estop            # SAFE_STOP, from a different process
ssh $T /tmp/asklepios_estop reset      # back to STANDBY
ssh $T /tmp/asklepios_estop power      # READY -> TELEOP
ssh $T '/tmp/asklepios_estop fault 1'  # console hang: watch the watchdog fire in ~20 ms
```

### 5.4 Priorities (`src/main.c`)

```c
pthread_attr_setinheritsched(&at, PTHREAD_EXPLICIT_SCHED);
pthread_attr_setschedpolicy(&at, SCHED_FIFO);
sp.sched_priority = 60;   // supervisor > joints 55 > control 50 > telemetry 12 > stress 8
```

Check them on the target:

```bash
pidin -p asklepios_rt threads
```

Then press **CPU stress** in the twin: three busy threads start at priority 8. On QNX, the 1 kHz loop's histogram and jitter should not change, because the scheduler always runs the highest-priority ready thread.

### 5.5 Measuring time (`ClockCycles`)

```c
uint64_t t0 = ClockCycles();
...
double us = (ClockCycles() - t0) * 1e6 / SYSPAGE_ENTRY(qtime)->cycles_per_sec;
```

Every tick records its period in a 40-bin histogram (500–1500 µs, 25 µs bins), the RMS jitter, the worst case and the number of overruns. The supervisor records the fault-to-brake reaction time.

## 6. The surgery

The control law in `src/control.c` is CET-QUIR's teleoperation chain:

1. **Master sample.** `suture_gesture()` is CET-QUIR's `gestoSutura()`: the right hand draws a needle arc and the left holds tissue, over an 8 s period with the clutch at 1.5 s.
2. **Filter.** A 2nd-order Butterworth at 6 Hz on every master axis suppresses 8–12 Hz tremor.
3. **Scale.** Position is scaled 3:1 and orientation 1:1. The console's right becomes −X in the world, because the camera looks along −Y.
4. **Limit.** The tip target moves at most 50 mm/s (20 mm/s in the lunar program).
5. **Inverse kinematics about the RCM.** In each trocar frame, pitch = asin(d·y), yaw = atan2(−d·x, −d·z), insertion = |p − R|.
6. **Wrist.** Roll, pitch, yaw and grip are taken 1:1 from the master gimbal, with the wrist clamped to ±80°.

Switch to **Lunar hospital**. The same commands now pass through a 2.6 s delay line, the Earth-to-Moon one-way latency used in CET-QUIR's lunar hospital scene. The tips start moving 2.6 s after the surgeon.

## 7. Break it on purpose

| Press | Expect |
|---|---|
| Console hang | SAFE_STOP with "console heartbeat timeout (20 ms)". *fault → brakes* ≈ 20–25 ms (design target ≤ 50 ms). |
| Encoder | SAFE_STOP, "dual-encoder mismatch". |
| Tendon break | One tendon bar turns red (0.3 N), then SAFE_STOP. |
| Video loss | The endoscope shows NO SIGNAL and the state goes to PAUSE. Clear the fault to resume. |
| Presence / clutch | PAUSE, then TELEOP when the input returns. |
| EMERGENCY STOP / space bar | SAFE_STOP, latched until **Re-arm**. |

Re-arm takes the robot to STANDBY. Then press **Power on** (or run with `--auto`) to go back to READY and TELEOP.

## 8. Going further

- Replace `joints.c` with a CAN-FD resource manager (`iofunc`/`resmgr_attach`) for the STM32G474 joint boards of CET-QUIR (`original/electronics`).
- Run the supervisor as its own process with QNX security policies restricting who may `name_open` it.
- Use adaptive partitioning to guarantee CPU budget to the control partition.
