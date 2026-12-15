# Devpost submission text: ASKLEPIOS

**Project name:** ASKLEPIOS

**Tagline (≤ 60 chars):** Open-source surgical robot on a QNX 8.0 real-time brain

**Category:** Robotics & Medical
**Also eligible:** Best use of QNX technology · Best tutorial (`docs/TUTORIAL.md`)

**Repository:** https://github.com/ArbeyAragon/ASKLEPIOS
**Live twin (browser simulation):** https://arbeyaragon.github.io/ASKLEPIOS/
**Video:** https://youtu.be/7tyLlTHDxmY
**Run it in one command:** `git clone https://github.com/ArbeyAragon/ASKLEPIOS.git && cd ASKLEPIOS && ./run.sh` (Linux/macOS/WSL; `./run.sh deploy <target-ip>` for a QNX 8.0 target)
**Bill of materials:** `docs/BOM.md`: every part with AliExpress and alternative sources, cost and manufacturing process (≈ US$5.1k, ≈ US$5.8k with contingency)
**README:** English (`README.md`) and Spanish (`README.es.md`)

**Built with:** qnx-neutrino-8.0, qnx-sdp-8.0, c, posix-threads, qnx-message-passing, websocket, three.js, javascript, html5, css3, puppeteer, ffmpeg

---

## Disclaimer

**ASKLEPIOS is a proposed design.** It is a research design concept and a software simulation. It is not a medical device, has not been clinically validated or approved, and has never been used in real surgery or on any living being. All procedures shown are kinematic simulations on a virtual phantom.

## Inspiration

Surgical robots are some of the most impressive real-time machines ever built, and also some of the most closed: no public spec sheet, no public controller, and costs that keep them out of most hospitals and nearly all universities. Over the past months I designed **CET-QUIR**, an open-source three-arm research robot for minimally invasive surgery. It has double-parallelogram remote-centre-of-motion arms, nitinol tendon instruments, a teleoperation console and a two-channel safety supervisor, all built from 3D-printed parts and off-the-shelf components. The design was finished, but it still lacked a brain that respects time. A surgical robot that computes the right answer 30 ms too late is the wrong answer. That is exactly what QNX is for.

## What it does

ASKLEPIOS is the real-time controller for CET-QUIR on **QNX Neutrino 8.0**, plus a live **Three.js digital twin**.

- **1 kHz teleoperation loop**, woken by a QNX timer pulse at `SCHED_FIFO` priority 50. It runs CET-QUIR's control chain: a 6 Hz Butterworth tremor filter, 3:1 motion scaling, a 50 mm/s tip limit and inverse kinematics about each trocar's remote centre of motion.
- **Native QNX message passing everywhere.** Each tick, the control thread `MsgSend()`s setpoints to the joint server and a heartbeat to the safety supervisor, and gets the measured state back in the reply.
- **A safety supervisor at the highest priority**, registered with `name_attach()`. It runs CET-QUIR's state machine (INIT → SELFTEST → STANDBY → READY → TELEOP ⇄ PAUSE → SAFE STOP) with a 20 ms heartbeat watchdog, dual-encoder plausibility, tendon-break detection, presence, clutch and video-OK inputs.
- **An independent e-stop process** that finds the supervisor with `name_open()`. The stop path does not depend on the controller or the UI.
- **Honest timing** measured with `ClockCycles()`: a loop-period histogram, RMS jitter, worst case, overruns, both IPC round trips and the fault-to-brake reaction time.
- **A complete wound closure, step by step (default program).** Three interrupted stitches on a skin suture pad: arm 1 (needle driver) bites through both wound edges with a half-circle needle of 7 mm radius, arm 3 (grasper) takes the tip and pulls the thread, then an instrument tie, cinch, cut and reload. A step panel follows the controller's own program clock, and the wound visibly closes stitch by stitch. The program only creates jaw targets; they go through the same filter, 3:1 scaling, speed limit and IK as the surgeon's hands, and the twin draws the needle in the jaws that the joint telemetry really reports.
- **Two more simulated surgeries from the original project:**
  - the OR suture gesture (needle arc with the right hand, grasper with the left, camera tracking the field);
  - the lunar hospital tele-suture operated from Earth through a 2.6 s delay line in supervised mode.
- **Fault injection from the twin:**
  - console hang, encoder mismatch and tendon break, each leading to SAFE STOP;
  - video loss, leading to PAUSE;
  - a CPU-stress button that starts busy threads at priority 8, to show the 1 kHz loop at priority 50 doesn't care.
- **A collision-checked mechanism.** A clearance checker sweeps all three procedures using exactly the geometry the twin renders. The arms keep ≈ 65 mm apart, and the controller enforces the verified ±15° envelope.

The twin is served **by the target itself** (`http://<qnx-target>:8080/`), from one low-priority thread with a dependency-free HTTP + WebSocket server. Its buttons become `MsgSend()` commands to the supervisor, so the UI has no back door to the robot.

Architecture flow, sequence and state diagrams: `docs/ARCHITECTURE.md` (English) and `docs/ARQUITECTURA.md` (Spanish).

## How I built it

- **C11 on QNX SDP 8.0** (`qcc -Vgcc_ntoaarch64le` / `gcc_ntox86_64`). The process has five threads with explicit `SCHED_FIFO` priorities: supervisor 60, joints 55, control 50, telemetry 12 and stress 8.
- **The supervisor** is a channel server. It handles `_IO_CONNECT` from `name_open()`, pulses from its own 200 Hz watchdog timer, and typed messages.
- **The joint server** stands in for CET-QUIR's CAN-FD STM32G474 joint boards. It models 10 Hz axis bandwidth, motor and output encoders through the 1:20 cycloidal reducers, and nitinol tendon tension (4 N pretension, k ≈ 11 N/mm, 15 N limit).
- **The surgeon's gestures** are CET-QUIR's original `gestoSutura()` function, ported line by line, with the same trocar geometry as the CAD operating room.
- **A host-emulation layer** (`compat_host.c`) implements Send/Receive/Reply, pulses and pulse timers inside one process, so the same sources also build on Linux/macOS for CI and demos. The twin always shows which platform it is talking to.
- **The Three.js twin** has no build step, with three.js r180 vendored so it works offline on the target. When no target is connected, it runs a JavaScript port of the same control law (labelled BROWSER SIMULATION) so anyone can explore it on GitHub Pages.
- **The demo video** was recorded automatically with Puppeteer driving the live twin, then edited with ffmpeg.

## Challenges

- **Getting the remote centre of motion right in the visualisation.** Drawing the double parallelogram so the instrument always passes exactly through the trocar meant using the crank-parallel-to-instrument, coupler-parallel-to-P→R construction directly in the renderer.
- **Collisions.** The first layout put the shoulder on the instrument's axis, so the carriage drove into the shoulder. I moved the arm geometry into one shared module, wrote a clearance checker, redesigned the shoulder placement (P→R perpendicular to the instrument, arms splayed sideways), and limited the commanded envelope to the verified range.
- **Being honest about timing.** Every number in the UI is labelled with the platform that produced it.

## Accomplishments I'm proud of

- A complete, readable safety chain, from fault to brake, that can be triggered from a browser, a keyboard or a separate QNX process, with the reaction time measured.
- Two "surgeries" that come straight from the original robot design, not invented for the demo.
- A tutorial that teaches pulses, Send/Receive/Reply, `name_attach`, priorities and `ClockCycles` on a real, non-trivial robot.

## What I learned

QNX's message-passing model fits safety-critical robotics remarkably well. When every interaction is a synchronous message with a priority, the architecture diagram *is* the code. The supervisor naturally becomes a small server that everyone, including a separate e-stop process, must talk to.

## What's next for ASKLEPIOS

- Replace the joint server with a **CAN-FD resource manager** for the STM32G474 boards.
- Move the supervisor into its own process protected by **QNX security policies**, and give the control loop a guaranteed budget with **adaptive partitioning**.
- Build one physical CET-QUIR arm and run the design's bench tests (RCM error, tip repeatability, latency, safe-stop time).
- Remains a research platform: any clinical path would need ISO 14971 / IEC 62304 / IEC 80601-2-77 work far beyond this prototype.

## Licences

Apache-2.0 (software), CERN-OHL-P-2.0 (hardware), CC BY 4.0 (documentation). © 2026 Arbey Aragon Bohorquez.
