# CET-QUIR design summary (English)

This is an English summary of `original/docs/DISENO.md`, the full design document (in Spanish) by Arbey Aragon Bohorquez. CET-QUIR is a **bench and phantom research platform, not for clinical use**.

## Targets

| Lab target | Value |
|---|---|
| Tip repeatability | ≤ 0.5 mm |
| Tip absolute error | ≤ 1.0 mm (the RSS budget gives ≈ 0.53 mm) |
| Remote-centre (RCM) error | ≤ 0.5 mm |
| Joint loop period | 1 ms (1 kHz) |
| Console → tip latency (excluding video) | ≤ 30 ms (estimate) |
| Max tendon force | 15 N software, 20 N mechanical |
| Grip force at the jaws | 2–3 N |
| Safe-stop time (power cut) | ≤ 50 ms |

## Architecture

- **Cart:** three arms (two instrument arms and a stereo camera arm), each with a mechanical **double-parallelogram RCM**. The base mechanism comes from IBM's expired patent US5397323.
- **Axes:**
  - Shoulder, RCM pitch and RCM yaw: GM5208 gimbal motor + 3D-printed 1:20 cycloidal reducer, with AS5048A encoders on both motor and output.
  - Insertion: closed-loop NEMA17 on a GT2 belt and MGN12H rail, 250 mm stroke.
  - Roll: GM4108, direct drive.
  - Four tendons per instrument, each on a GM2804 with a Ø10 mm drum.
- **Instrument:** Ø8 × 350 mm stainless tube with a custom rolling-contact 2-DOF wrist (9 mm pitch) and 12 mm jaws. Four **superelastic nitinol Ø0.3 mm** tendons run in PTFE sheaths, with 4 N pretension, k ≈ 11 N/mm and a 1 kg load cell plus HX711 on each channel. Quick-change interface: square-dog discs and a bayonet with latch.
- **Camera:** stereo endoscope Ø10 mm with 2 × OV9281 global-shutter sensors (60 fps, synchronised by FSIN) and 4.5 mm baseline.
- **Console:** two counterbalanced master arms with 3-axis gimbals and a grip encoder, a stereo viewer, three pedals (clutch, camera, energy) and an IR presence sensor. Motion scaling 3:1, a 6 Hz Butterworth filter, a 0.2 mm deadband and a 50 mm/s tip limit.
- **Electronics:** STM32G474 FOC joint boards (20 kHz current loop, 1 kHz position loop) on CAN-FD at 2 Mbit/s, and a tendon board with 4 × DRV8313, 4 × AS5048A and 4 × HX711.
- **Safety:** an independent two-channel supervisor:
  - channel A is an STM32G0 that watches the 20 ms heartbeat, presence, the e-stop, video OK, temperature and dual-encoder coherence, and drives the relay;
  - channel B is discrete logic with a hardware watchdog and an isolated MOSFET;
  - spring brakes hold the arms when power is lost.

## Kinematics (DH, design §E)

| i | Joint | Range |
|---|---|---|
| 1 | Shoulder (vertical axis) | ±90° (set-up, braked) |
| 2 | RCM pitch | ±45° |
| 3 | RCM yaw | ±60° |
| 4 | Insertion | 0–250 mm (0–150 inside the patient) |
| 5 | Instrument roll | ±180° |
| 6 | Wrist pitch | ±80° |
| 7 | Wrist yaw | ±80° |
| 8 | Grip | 0–60° |

Joints 2 and 3 act as a virtual spherical wrist centred on the trocar. The inverse kinematics takes the target point relative to R and gives pitch and yaw as the spherical angles of the shaft and insertion as the distance. This is exactly what `controller/src/kinematics.c` implements.

## Safety states (design §H)

`INIT → SELFTEST → STANDBY → READY → TELEOP ⇄ PAUSE → SAFE_STOP → (manual re-arm)`. The rule is: **any fault or doubt means brake and cut power.**

## Where ASKLEPIOS fits

The original design placed teleoperation on a PREEMPT_RT Linux PC. ASKLEPIOS moves that layer to **QNX Neutrino 8.0**, which brings three benefits:

1. The control loop and the supervisor are message-passing servers with explicit priorities. The supervisor can be reached by name from an independent process.
2. Every number in the design's latency budget (loop period, jitter, IPC and reaction time) is measured on the target with `ClockCycles()`.
3. Isolating processes from each other opens a path towards IEC 62304 / IEC 80601-2-77 style separation in a future clinical phase.

A recognised clinical safety argument was never a goal of this prototype.
