# ASKLEPIOS

**English** · [Español](README.es.md)

**An open-source surgical robot with a QNX Neutrino 8.0 real-time controller and a live Three.js digital twin.**

*Author: **Arbey Aragon Bohorquez**. QNX Global Hackathon 2026, Robotics & Medical category.*

> [!WARNING]
> **Disclaimer: this is a proposed design only.** ASKLEPIOS and the CET-QUIR robot it controls are a research design concept and a software simulation. They are **not a medical device**, have **not** been clinically validated, certified or approved by any regulator, and have **never been used in real surgery or on any person or animal**. Nothing in this repository should be read as evidence that the design is safe or suitable for clinical use. All "surgeries" shown are kinematic simulations on a virtual phantom.

![ASKLEPIOS digital twin](media/screenshots/01-overview.png)

ASKLEPIOS is the real-time "brain" of **CET-QUIR**, a three-arm research robot for minimally invasive surgery. The robot has:

- two instrument arms and one stereo-camera arm;
- a mechanical **remote centre of motion** on each arm (a double parallelogram), so every instrument always pivots about its trocar;
- Ø8 mm instruments with a 2-DOF wrist and a gripper, driven by superelastic **nitinol tendons**;
- a surgeon console with **3:1 motion scaling**;
- an independent **two-channel safety supervisor**.

The mechanics and electronics were designed earlier in CET-QUIR and are in [`original/`](original/). This repository adds the control software that QNX is made for:

| What it does on QNX | QNX technology used |
|---|---|
| Runs a **1 kHz teleoperation loop**: 6 Hz Butterworth tremor filter, 3:1 scaling, 50 mm/s tip speed limit and inverse kinematics about each trocar | Periodic `timer_create(SIGEV_PULSE)` pulse on a channel, `SCHED_FIFO` priority 50 |
| Sends each tick's setpoints to the joint-drive server and gets back measured joints, dual-encoder readings and tendon tensions | `ChannelCreate`, `ConnectAttach`, `MsgSend` / `MsgReceive` / `MsgReply` |
| Runs the **safety supervisor**: a state machine with a 20 ms heartbeat watchdog, dual-encoder plausibility checks, tendon-break detection, presence, clutch and video-OK inputs | Highest-priority server (`SCHED_FIFO` 60), registered with `name_attach("asklepios/supervisor")` |
| Provides an **independent e-stop process** that can stop the robot even if the controller or UI is hung | Separate process using `name_open()` + `MsgSend()` |
| Measures timing honestly: loop period histogram, RMS jitter, worst case, both IPC round trips, and fault-to-brake reaction time | `ClockCycles()` and `SYSPAGE_ENTRY(qtime)->cycles_per_sec` |
| Shows that real-time priorities work: three busy threads at priority 8 can be switched on from the UI | Priority-preemptive scheduler |
| Serves the digital twin and streams telemetry from the target | HTTP and WebSocket from one low-priority thread (priority 12), no external dependencies |

The **digital twin** ([`web/`](web/)) is a Three.js model of the CET-QUIR operating room: patient-side cart, the three RCM arms, wrists, needle, endoscope view, surgeon console and transparent abdominal phantom. It draws exactly what the controller reports. Its buttons do not touch the robot directly: they are turned into `MsgSend()` commands to the supervisor, through the same interface the e-stop tool uses.

### Try it now

**One command (Linux, macOS or WSL):**

```bash
git clone https://github.com/ArbeyAragon/ASKLEPIOS.git
cd ASKLEPIOS
./run.sh
```

`./run.sh` installs the C toolchain if it is missing, builds the controller, starts it and opens the digital twin at <http://localhost:8080/>. Press Ctrl-C to stop it. Other commands:

| Command | What it does |
|---|---|
| `./run.sh --program 2` | Start with the lunar-hospital surgery (`1` = OR suture, `0` = hold) |
| `./run.sh --port 9000` | Use another port |
| `./run.sh test` | Build, arm collision check and smoke test (what CI runs) |
| `./run.sh qnx [aarch64le\|x86_64]` | Cross-build for QNX 8.0 with `qcc` |
| `./run.sh deploy <target-ip>` | Build for QNX, copy to the target over SSH and start it there |
| `./run.sh estop` / `./run.sh reset` | E-stop or re-arm a running controller |
| `./run.sh stop` | Stop the controller |

**Other ways:**

- **Online, no install:** <https://arbeyaragon.github.io/ASKLEPIOS/>. With no QNX target connected, the page runs a JavaScript port of the same control law (it says "BROWSER SIMULATION").
- **On a QNX 8.0 target:** `./run.sh deploy <target-ip>`, or build it by hand (see below), then open `http://<target-ip>:8080/`. The badge then turns to **LIVE** and every number comes from the target.

### Demo video

▶ **YouTube:** <https://youtu.be/7tyLlTHDxmY>

[`media/video/ASKLEPIOS_demo.mp4`](media/video/ASKLEPIOS_demo.mp4) (2 min 55 s): the heritage CAD of CET-QUIR, how the surgeon uses the console, the wound closure step by step, the IPC timing, fault injection, the lunar hospital and the e-stop.

| | |
|---|---|
| ![Surgeon at the console](media/screenshots/03-console.png) | ![Step 2: bite through both wound edges](media/screenshots/04-wound-bite.png) |
| ![Step 5: instrument tie](media/screenshots/05-wound-tie.png) | ![Wound closed](media/screenshots/06-wound-closed.png) |
| ![Safe stop](media/screenshots/07-safe-stop.png) | ![Lunar hospital](media/screenshots/08-lunar-hospital.png) |

## Architecture diagrams

Flow, sequence and state diagrams of the controller, the QNX technology it uses and how the twin connects: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) ([Español](docs/ARQUITECTURA.md)).

## Simulated surgeries (from CET-QUIR)

| Program | Origin | What happens |
|---|---|---|
| **3 · Wound closure** (default) | `web/wound.js` and `wound_task()` in `controller/src/control.c` | A simple, complete task, step by step: three interrupted stitches on a skin suture pad. Arm 1 (needle driver) bites through both wound edges with a half-circle needle of 7 mm radius, arm 3 (grasper) takes the tip and pulls the thread, then an instrument tie and knot; the wound closes stitch by stitch. Jaw targets go through the same filter, 3:1 scaling, speed limit and IK as the surgeon's hands. |
| **1 · OR suture** | `original/cad-source/quir-quirofano.ts` and `_quir-consola.ts` (`gestoSutura`) | The surgeon's suture gesture, unchanged: 8 s period, clutch pressed at 1.5 s, needle arc with the right hand, grasper holding tissue with the left, camera tracking the field with an 8 mm pan. Tips at 3:1 scale about trocars at z = 1000 mm. The suture point is S = (0, −220, 910) mm. |
| **2 · Lunar hospital** | `original/cad-source` (ASAC lunar hospital, CET-QUIR arms) | The same procedure, tele-operated from Earth over a **2.6 s one-way link** in supervised mode. The controller adds a 2,600-sample delay line and drops the tip limit to 20 mm/s. |
| **0 · Hold** | — | The instruments hold position while the loop, watchdog and supervisor keep running. |

## Safety state machine (CET-QUIR design §H)

```
INIT → SELFTEST → STANDBY →(power)→ READY →(presence+clutch)→ TELEOP ⇄ PAUSE
                                     any fault ─────────────────────────→ SAFE_STOP →(manual re-arm)→ STANDBY
```

| Fault (UI button or `asklepios_estop fault N`) | Detected by | Result |
|---|---|---|
| Console hang (heartbeat lost) | Supervisor 200 Hz watchdog, 20 ms timeout | SAFE_STOP, brakes closed. Reaction time is measured. |
| Dual-encoder mismatch | Control loop compares motor encoder ÷ 20 with the output encoder | SAFE_STOP |
| Tendon break (< 1 N) | Load-cell tension check | SAFE_STOP |
| Endoscope video lost | Heartbeat `video_ok` flag | PAUSE, cannot resume until video returns |
| Presence lost / clutch released | Console inputs | PAUSE |
| Emergency stop (UI, space bar or the separate process) | Supervisor | SAFE_STOP, latched |
| CPU stress | — | 3 busy threads at priority 8. The 1 kHz loop must not notice. |

## Build and run

### On QNX 8.0 (target)

```bash
source ~/qnx800/qnxsdp-env.sh             # QNX SDP 8.0 (free non-commercial licence)
cd controller
make qnx                                   # aarch64le: Raspberry Pi 4/5, QEMU aarch64
make qnx ARCH=x86_64                       # x86_64 QEMU / VM target
scp build/qnx-aarch64le/asklepios_* root@<target>:/tmp/
scp -r ../web root@<target>:/tmp/web
ssh root@<target> '/tmp/asklepios_rt --web /tmp/web --port 8080 --auto'
# open http://<target>:8080/  in a browser
ssh root@<target> '/tmp/asklepios_estop'          # independent e-stop process
ssh root@<target> '/tmp/asklepios_estop reset'    # manual re-arm
pidin -p asklepios_rt threads                     # see the SCHED_FIFO priorities
```

See [`docs/TUTORIAL.md`](docs/TUTORIAL.md) for a step-by-step guide, including QEMU.

### On Linux or macOS (host emulation, no QNX needed)

```bash
./run.sh
```

or by hand:

```bash
cd controller && make host
./build/host/asklepios_rt --web ../web --port 8080 --auto
# open http://localhost:8080/
```

On a host, `controller/src/compat_host.c` emulates the Neutrino calls inside one process: blocking Send/Receive/Reply, pulses and pulse timers. The same sources then build and run, for CI and for people without a target. The host build is **not real-time**, and the twin shows the platform it is connected to.

## Repository layout

```
run.sh                 one-command install, build, run, test, QNX build and deploy
controller/            QNX 8.0 C11 controller (Apache-2.0)
  include/asklepios.h    message types, states, shared snapshot
  include/qnx_compat.h   real Neutrino headers on QNX / emulation decls on host
  src/main.c             threads, priorities, pulse timer, CPU stress
  src/supervisor.c       safety state machine server (name_attach)
  src/control.c          1 kHz teleoperation loop + CET-QUIR surgical programs
  src/joints.c           joint drive server (CAN-FD boards stand-in, plant model)
  src/kinematics.c       RCM inverse/forward kinematics, Butterworth filter
  src/telemetry.c        HTTP + WebSocket twin server (SHA-1/base64 inline)
  src/compat_host.c      host-only emulation of MsgSend/MsgReceive/...
 tools/asklepios_estop.c  separate e-stop/command process (name_open)
tools/check-collisions.mjs  clearance check of the three arms over the surgical programs
tools/gen-bom.py       generates docs/BOM.md and docs/bom.csv
web/                   Three.js digital twin (no build step; three.js r180 vendored, MIT)
docs/                  BOM.md + bom.csv, TUTORIAL.md, DESIGN_SUMMARY.md, DEVPOST.md
original/              the CET-QUIR robot: design docs (ES), FTO, BOM, electronics,
                       CAD scripts, EDA circuits, catalogue parts, GIFs and videos
media/                 screenshots, the demo video and its recording scripts
```

## Bill of materials and manufacturing

[`docs/BOM.md`](docs/BOM.md) (and [`docs/bom.csv`](docs/bom.csv) for spreadsheets) lists every part of the full system: 3 arms, 4 instruments, the stereo endoscope, the surgeon console, the control electronics, the cart and a test bench with phantom and metrology. For each part it gives:

- quantity, unit price and subtotal;
- where to buy it: an AliExpress search link and an alternative (Amazon, Digi-Key, LCSC, JLCPCB, SendCutSend, Xometry, Arducam);
- how to make or prepare it.

It also has a table of the custom-made parts with material, process (laser/waterjet cutting, FDM in PA-CF/PETG, turning, wire EDM, PCB fab + SMT, silicone casting), tolerance and equipment, and the workshop you need.

| | US$ |
|---|---:|
| Materials + manufacturing services | ≈ 5,086 |
| Recommended budget (+15 % contingency) | ≈ 5,848 |

Prices are approximate (checked 2026-10-19, without shipping or duties). The QNX target in the BOM is a Raspberry Pi 5. Regenerate with `python3 tools/gen-bom.py`.

## Design numbers that the controller enforces

These come from CET-QUIR's `DISENO.md`, summarised in English in [`docs/DESIGN_SUMMARY.md`](docs/DESIGN_SUMMARY.md):

- Joint loop period 1 ms. Console heartbeat watchdog 20 ms. Fault-to-cut target ≤ 50 ms.
- Motion scaling 3:1 for position and 1:1 for orientation. 2nd-order Butterworth at 6 Hz. Tip speed ≤ 50 mm/s.
- RCM pitch ±45°, yaw ±60°, insertion 0–250 mm. Wrist ±80°. Grip 0–60°.
- Nitinol tendons Ø0.3 mm: 4 N pretension, k ≈ 11 N/mm, 15 N software limit. A break is declared below 1 N.

## Status and honesty notes

- This is a **proposed design for a bench and phantom research platform**. It is not a medical device, has never been used in real surgery, and is not for clinical use (see the disclaimer at the top).
- **Collision-checked arms:** `node tools/check-collisions.mjs` sweeps all three programs (1 and 2 for 22 s, the 3-stitch wound closure for 56 s, every 25 ms) and a ±15° field sweep using the same part geometry the twin draws (`web/armgeom.js`). It reports the minimum clearance between arms (≈ 65 mm), within each arm (≈ 26 mm), to the crossbeam and to the drapes (≥ 20 mm), and fails on any interference. The controller clamps RCM pitch and yaw to this verified ±15° envelope; the mechanical range is ±45° / ±60°.
- **Network:** the twin's WebSocket checks the `Origin` and `Host` headers by exact match (localhost, the target's own IP address or the GitHub Pages twin only, so open the twin by IP, not by host name; this also blocks DNS rebinding), validates the handshake and range-checks every command. It has no login: run the target on a trusted lab network, because the UI can re-arm the simulated robot.
- The joint server is a physical model standing in for the CAN-FD joint boards of the CET-QUIR design. On hardware it becomes a CAN-FD resource manager, and the message interface stays the same.
- The controller uses only documented QNX 8.0 APIs (Neutrino IPC, pulses, `timer_create`, `name_attach`/`name_open`, `ClockCycles`, POSIX threads, `libsocket`). Timing figures shown in the twin come from whichever platform is connected; the twin always names it.
- CET-QUIR builds on public-domain mechanisms from expired patents (for example the IBM RCM patent US5397323) plus its own designs. Freedom to operate is **not** guaranteed; see `original/docs/FTO.md`.

## Licences

- Software (controller, web twin): **Apache-2.0** ([`LICENSE`](LICENSE)).
- Hardware design files in `original/`: **CERN-OHL-P-2.0**.
- Documentation and media: **CC BY 4.0**.
- three.js (vendored in `web/vendor/`): MIT, © three.js authors.

© 2026 Arbey Aragon Bohorquez.
