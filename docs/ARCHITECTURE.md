**English** · [Español](ARQUITECTURA.md)

# ASKLEPIOS architecture

> Proposed design for research only. Not a medical device. Never used in real surgery.

ASKLEPIOS is the real-time controller of **CET-QUIR**, an open-source surgical research robot (three arms: right instrument, endoscope, left instrument). The controller is written in C for **QNX Neutrino 8.0** (`controller/`). A Three.js digital twin (`web/`) shows the robot live and sends the surgeon's buttons back to the controller.

Every diagram below was drawn from the source code. File names are given so each claim can be checked.

> **Test status.** The demo recording, the smoke test and CI all ran the controller under **host emulation**: `controller/src/compat_host.c` provides the Neutrino calls on Linux/macOS. The QNX build (`make qnx` with `qcc`) is written but has **not yet been tested on a QNX target**. Timing numbers from the host build are not real-time numbers.

## Contents

1. [System context and deployment](#1-system-context-and-deployment)
2. [Processes, threads and channels](#2-processes-threads-and-channels)
3. [One 1 kHz control tick](#3-one-1-khz-control-tick)
4. [Safety supervisor state machine](#4-safety-supervisor-state-machine)
5. [Fault-to-brake and e-stop paths](#5-fault-to-brake-and-e-stop-paths)
6. [Program 3: wound closure](#6-program-3-wound-closure)
7. [Digital twin and controller data flow](#7-digital-twin-and-controller-data-flow)
8. [Build, run and CI pipeline](#8-build-run-and-ci-pipeline)
9. [Where each QNX technology is used](#9-where-each-qnx-technology-is-used)

---

## 1. System context and deployment

`asklepios_rt` is one QNX process. The target can be a Raspberry Pi 4/5 (`aarch64le`) or a QEMU/VMware x86_64 machine (see `controller/Makefile`). The surgeon uses a browser that loads the twin from the controller itself. The real robot boards are not built yet. Inside the controller they are replaced by software stand-ins: the joint server models the CAN-FD joint boards and the tendon boards, and the supervisor thread plays channel A of the supervisor board. With no target, the twin on GitHub Pages runs a JavaScript port of the same control law (`web/sim.js`).

```mermaid
flowchart LR
    subgraph OR["Operating room / bench"]
        Surgeon["Surgeon console<br/>(master arms, pedals, presence sensor)"]
        Browser["Browser<br/>Three.js digital twin"]
        Estop["asklepios_estop<br/>(separate QNX process)"]
    end

    subgraph Target["QNX Neutrino 8.0 target<br/>Raspberry Pi 5 / QEMU aarch64 or x86_64"]
        RT["asklepios_rt<br/>supervisor, joints, control, telemetry threads"]
    end

    subgraph HW["Robot hardware (planned, simulated in software today)"]
        JB["CAN-FD joint boards<br/>STM32G474 FOC"]
        TB["Tendon boards<br/>4 x DRV8313 + 4 x HX711"]
        SB["Supervisor board<br/>STM32G0 + relay (channel A/B)"]
    end

    subgraph Cloud["GitHub"]
        CI["GitHub Actions<br/>./run.sh test"]
        Pages["GitHub Pages<br/>web/ (browser simulation)"]
    end

    Surgeon -. "planned input path" .-> RT
    Browser <-->|"HTTP + WebSocket :8080<br/>JSON 30 Hz / 'cmd id arg'"| RT
    Estop -->|"name_open + MsgSend"| RT
    RT -. "stand-in: joints thread" .-> JB
    RT -. "stand-in: joints thread" .-> TB
    RT -. "stand-in: supervisor thread" .-> SB
    CI -->|"deploys web/"| Pages
    Pages -->|"loads twin, optional ?ws= to a target"| Browser
```

**QNX technology used:** one multi-threaded process plus a separate e-stop process, linked by Neutrino message passing and the name service (`name_attach`/`name_open`). The twin is served by the same process using the QNX socket library (`-lsocket`).

---

## 2. Processes, threads and channels

`main.c` creates two channels (joints, control). It then starts each thread with `pthread_attr_setschedpolicy(SCHED_FIFO)` and an explicit priority. The supervisor creates its own channel with `name_attach("asklepios/supervisor")`. Every client reaches a server through `ConnectAttach(..., _NTO_SIDE_CHANNEL, ...)`. The separate e-stop process finds the supervisor through the name service. Two periodic timers deliver **pulses**: 1 kHz to the control channel and 200 Hz to the supervisor channel. The only shared memory is the telemetry snapshot `g_snap`, guarded by one `pthread_mutex_t`.

```mermaid
flowchart TB
    subgraph P1["Process asklepios_rt"]
        MAIN["main thread<br/>SCHED_FIFO 40 during setup<br/>prints status 1 Hz"]

        subgraph SUP["supervisor thread - SCHED_FIFO 60"]
            SUPCH(["channel from name_attach<br/>'asklepios/supervisor'"])
            SUPT["state machine + 20 ms watchdog"]
        end
        subgraph JNT["joints thread - SCHED_FIFO 55"]
            JCH(["g_joint_chid<br/>ChannelCreate"])
            JT["plant model, encoders,<br/>tendon tension, fault injection"]
        end
        subgraph CTL["control thread - SCHED_FIFO 50"]
            CCH(["g_ctrl_chid<br/>ChannelCreate"])
            CT["1 kHz loop: filter, scale,<br/>speed limit, IK"]
        end
        subgraph TEL["telemetry thread - SCHED_FIFO 12"]
            TT["HTTP + WebSocket server<br/>select() every 5 ms, JSON at 30 Hz"]
        end
        STRESS["3 x stress threads<br/>SCHED_FIFO 8 (only when fault 16 is on)"]
        SNAP[("g_snap<br/>telemetry snapshot<br/>pthread mutex")]

        T1K["timer 1 kHz<br/>timer_create + SIGEV_PULSE_INIT"]
        T200["timer 200 Hz<br/>timer_create + SIGEV_PULSE_INIT"]
    end

    subgraph P2["Process asklepios_estop"]
        ES["name_open('asklepios/supervisor')<br/>MsgSend CMD_ESTOP / reset / power / fault / program"]
    end

    T1K -->|"pulse ASK_PULSE_TICK, prio 50"| CCH
    T200 -->|"pulse ASK_PULSE_SUP_TICK, prio 60"| SUPCH
    CCH --> CT
    CT -->|"MsgSend ASK_MSG_SETPOINT"| JCH
    JCH --> JT
    JT -->|"MsgReply measured state"| CT
    CT -->|"MsgSend ASK_MSG_HEARTBEAT"| SUPCH
    SUPCH --> SUPT
    SUPT -->|"MsgReply state + motion enable"| CT
    TT -->|"MsgSend ASK_MSG_COMMAND"| SUPCH
    ES -->|"MsgSend ASK_MSG_COMMAND"| SUPCH
    SUPT -->|"CMD_FAULT 16 starts"| STRESS

    CT -- "publish every tick" --> SNAP
    SUPT -- "state, reason, reaction time" --> SNAP
    JT -- "read fault bits" --> SNAP
    TT -- "copy for JSON" --> SNAP
    MAIN -- "read for console log" --> SNAP
```

| Thread | Priority (`main.c`) | Blocks on | Role |
|---|---|---|---|
| supervisor | `SCHED_FIFO` 60 | `MsgReceive` on the `name_attach` channel | Safety state machine, heartbeat watchdog, commands |
| joints | `SCHED_FIFO` 55 | `MsgReceive` on `g_joint_chid` | Joint drive server (stand-in for CAN-FD boards) |
| control | `SCHED_FIFO` 50 | `MsgReceive` (pulses) on `g_ctrl_chid` | 1 kHz teleoperation loop |
| telemetry | `SCHED_FIFO` 12 | `select()` with a 5 ms timeout | Serves `web/`, WebSocket, forwards commands |
| stress x3 | `SCHED_FIFO` 8 | none (busy loop) | Optional CPU load to show the loop is unaffected |
| main | `SCHED_FIFO` 40 | `sleep(1)` | Setup, then a 1 Hz status line |

**QNX technology used:** `ChannelCreate`, `ConnectAttach` with `_NTO_SIDE_CHANNEL`, `name_attach`, `name_open`, pulse timers, `SCHED_FIFO` thread attributes and `pthread_setname_np`. Neutrino message passing is synchronous, and a server thread runs a message at the sender's priority. So the joint server's work is scheduled as part of the control tick. If the host refuses real-time priorities, `ask_thread()` falls back to default scheduling and prints a warning (host build only).

---

## 3. One 1 kHz control tick

Each tick starts with a timer pulse. Program time `t_prog` only advances in `TELEOP`. The two `MsgSend` round trips (to joints and to the supervisor) are timed with `ClockCycles()`, along with the tick period and the work time. The results go into the snapshot. The telemetry thread runs on its own schedule at low priority. It copies the snapshot under the mutex and pushes JSON over the WebSocket about every 33 ms.

```mermaid
sequenceDiagram
    autonumber
    participant TMR as Timer 1 kHz
    participant CTL as control thread (50)
    participant JNT as joints thread (55)
    participant SUP as supervisor thread (60)
    participant SNP as g_snap (mutex)
    participant TEL as telemetry thread (12)
    participant UI as Browser twin

    TMR->>CTL: pulse ASK_PULSE_TICK (MsgReceive returns 0)
    CTL->>CTL: t0 = ClockCycles(), period = t0 - prev
    CTL->>SNP: lock, read program, program_seq, faults, unlock
    CTL->>CTL: 1. master handles (program 0, 1, 2 or 3)
    CTL->>CTL: 2. 6 Hz Butterworth filter, 3:1 scaling
    CTL->>CTL: 3. tip speed limit 50 mm/s (20 mm/s for lunar program)
    CTL->>CTL: 4. RCM inverse kinematics per arm (ask_ik)
    CTL->>JNT: MsgSend ASK_MSG_SETPOINT (q_cmd, enable)
    JNT->>SNP: read fault bits
    JNT->>JNT: advance plant 1 ms, encoders, tendon tensions
    JNT-->>CTL: MsgReply measured q, motor encoders, tensions, brake
    CTL->>CTL: check dual encoders (0.05 rad) and tendons (min 1 N)
    alt heartbeat fault not injected
        CTL->>SUP: MsgSend ASK_MSG_HEARTBEAT (seq, video, encoders, tendons, tip speed)
        SUP->>SUP: on_heartbeat() may change state
        SUP-->>CTL: MsgReply state, motion_enabled, reason
    else F_HEARTBEAT injected
        CTL->>SNP: read state only (no heartbeat sent, watchdog will fire)
    end
    CTL->>SNP: lock, write timing histogram, IPC times, q, tips (FK), master, unlock

    loop every 33 ms (30 Hz)
        TEL->>SNP: lock, memcpy snapshot, unlock
        TEL->>UI: WebSocket text frame, JSON type state
    end
```

**QNX technology used:** `timer_create` with `SIGEV_PULSE_INIT` (the tick), `MsgReceive` of a `struct _pulse`, `MsgSend`/`MsgReply` round trips, and `ClockCycles()` divided by `SYSPAGE_ENTRY(qtime)->cycles_per_sec`. The tick period goes into a 40-bin histogram (500 to 1500 us, 25 us bins). The twin also shows RMS jitter, worst case, overruns (periods over 1.5 ms) and both IPC round-trip times.

---

## 4. Safety supervisor state machine

The supervisor (`supervisor.c`) is the only place where the state changes. It reacts to three inputs: the 200 Hz tick pulse (`on_tick`), the control heartbeat (`on_heartbeat`) and commands (`on_command`). Motion is enabled only in `TELEOP`: the heartbeat reply sets `motion_enabled = (state == TELEOP)`. In every other state the joint server holds the last position (spring brakes).

```mermaid
stateDiagram-v2
    [*] --> INIT
    INIT --> SELFTEST : first 200 Hz tick
    SELFTEST --> STANDBY : after 800 ms (self-test passed)
    STANDBY --> READY : CMD_POWER, or --auto after 600 ms (e-stop not latched)
    READY --> TELEOP : heartbeat with presence, clutch and video OK
    TELEOP --> PAUSE : presence lost, video lost or clutch released
    PAUSE --> TELEOP : presence, clutch and video OK again
    READY --> SAFE_STOP : e-stop, heartbeat timeout over 20 ms, encoder mismatch or tendon break
    TELEOP --> SAFE_STOP : e-stop, heartbeat timeout, encoder mismatch or tendon break
    PAUSE --> SAFE_STOP : e-stop, heartbeat timeout, encoder mismatch or tendon break
    STANDBY --> SAFE_STOP : e-stop, encoder mismatch or tendon break
    SAFE_STOP --> STANDBY : CMD_RESET (manual re-arm, clears latch and faults)

    note right of SAFE_STOP
        Latched. CMD_ESTOP and the encoder or tendon
        checks act from any state except SAFE_STOP.
        Reaction time is stored in g_snap.
    end note
    note right of PAUSE
        Motion disabled, brakes hold.
        No power cut.
    end note
```

Details from the code:

- `CMD_ESTOP` sets `s_estop_latched`. `STANDBY -> READY` is refused while it is set.
- Encoder mismatch and tendon break come in through the heartbeat (`encoders_ok`, `tendons_ok`), so they are checked on every tick in any state.
- The watchdog runs only in `READY`, `TELEOP` and `PAUSE`, and only after the first heartbeat has arrived.
- `CMD_RESET` keeps only the stress bit (`F_STRESS`). The twin's Reset button sends `CMD_CLEAR_FAULTS` and then `CMD_RESET`.

**QNX technology used:** a single-threaded message server. It receives pulses and messages on one channel. It replies `EOK` to the `_IO_CONNECT` that `name_open()` sends, and `MsgError(ENOSYS)` to anything else it does not handle.

---

## 5. Fault-to-brake and e-stop paths

Every stop source ends in the same `safe_stop()` function in the supervisor. That function records the reaction time with `ClockCycles()`: the time from the fault (or from the last good heartbeat) to the `SAFE_STOP` decision. On the next control tick (at most 1 ms later) the heartbeat reply has `motion_enabled = 0`. The setpoint then goes out with `enable = 0`, and the joint server reports `brake_engaged`. Video loss and presence loss pause the robot. They do not cut power.

```mermaid
flowchart LR
    subgraph Sources["Stop sources"]
        BTN["Twin E-STOP button"]
        SPC["Space bar in the twin"]
        CLI["asklepios_estop process<br/>(QNX only)"]
        HB["Console hang<br/>fault 1: no heartbeat"]
        ENC["Encoder mismatch<br/>fault 2: +0.12 rad on arm 1 pitch"]
        TEN["Tendon break<br/>fault 4: 0.3 N on arm 1"]
        VID["Video loss<br/>fault 8"]
    end

    WS["WebSocket 'cmd 4 0'<br/>telemetry thread"]
    BTN --> WS
    SPC --> WS
    WS -->|"MsgSend CMD_ESTOP"| ONCMD
    CLI -->|"name_open + MsgSend CMD_ESTOP"| ONCMD

    HB -->|"no MsgSend for over 20 ms"| WD["on_tick watchdog<br/>200 Hz pulse"]
    ENC -->|"heartbeat encoders_ok = 0"| ONHB["on_heartbeat"]
    TEN -->|"heartbeat tendons_ok = 0"| ONHB
    VID -->|"heartbeat video_ok = 0"| ONHB

    ONCMD["on_command<br/>latch e-stop"] --> SS
    WD --> SS
    ONHB -->|"encoder or tendon"| SS
    ONHB -->|"video"| PAUSE["PAUSE<br/>motion disabled, no power cut"]

    SS["safe_stop()<br/>state = SAFE_STOP<br/>reaction_ms = ClockCycles delta"] --> REPLY["next heartbeat reply<br/>motion_enabled = 0"]
    REPLY --> SP["next setpoint enable = 0<br/>(1 ms or less)"]
    SP --> BRK["joints: hold position<br/>brake_engaged = 1"]
```

**Measured reaction time (host emulation, macOS, this repository).** These values were read from the twin's `reaction` field. They are not QNX numbers.

| Cause | Reaction (fault to SAFE_STOP) | Why |
|---|---|---|
| E-STOP button / space bar | 0.0 ms | Decided inside the command handler |
| Encoder mismatch | 0.0 ms | Decided inside the heartbeat handler, at most 1 tick after the fault |
| Tendon break | 0.001 ms | Same as above |
| Console heartbeat timeout | 23.0 ms | 20 ms timeout plus up to one 5 ms watchdog tick |

The design target for the full chain down to the power cut is 50 ms or less (`docs/DESIGN_SUMMARY.md`). On real hardware, the independent supervisor board (channel A/B) would cut motor power whatever the software does.

**QNX technology used:** the e-stop is a separate process. It reaches the supervisor through `name_open` and `MsgSend`, so it does not depend on the UI or the telemetry thread. The 200 Hz watchdog pulse comes from a kernel timer at priority 60. Under host emulation `name_open()` returns `ENOSYS`, so `./run.sh estop` sends the command over the WebSocket instead.

---

## 6. Program 3: wound closure

Program 3 is the default (`--program 3`). It closes a wound with three interrupted stitches at x = -4, 0 and +4 mm. Each stitch takes 16 s and has 7 steps, and a 6 s pause follows the last stitch (one cycle is 54 s). `wound_task(t)` in `control.c` gives the **jaw** targets of the needle driver (arm 1, right) and the grasper (arm 3, left), plus their grip angles. `web/wound.js` holds the same function in JavaScript, which the twin uses to draw the needle, thread and knots. The jaw targets are turned into console (master) motion. This way they go through **the same** filter, 3:1 scaling, speed limit and IK path as a surgeon's hands would. The endoscope (arm 2) stays fixed 50 mm from the wound.

```mermaid
flowchart TB
    START(["t_prog (advances only in TELEOP)"]) --> SEL["stitch k = floor(t / 16 s), k = 0, 1, 2<br/>tau = time inside the stitch"]

    subgraph Stitch["One stitch (16 s), repeated 3 times"]
        S1["1. Load and position<br/>tau 0 to 2 s"]
        S2["2. Bite through both edges<br/>tau 2 to 5 s"]
        S3["3. Grasp the needle tip<br/>tau 5 to 6.5 s"]
        S4["4. Pull needle and thread through<br/>tau 6.5 to 9 s"]
        S5["5. Instrument tie: wrap<br/>tau 9 to 12 s"]
        S6["6. Cinch the knot<br/>tau 12 to 14 s"]
        S7["7. Cut and reload<br/>tau 14 to 16 s"]
        S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7
    end

    SEL --> S1
    S7 -->|"k under 2: next stitch"| S1
    S7 -->|"after stitch 3"| DONE["6 s pause, then the cycle restarts (54 s)"]

    Stitch --> JAW["wound_task(t) output<br/>driver jaw point + grip, grasper jaw point + grip"]

    subgraph Path["Same path as teleoperation (control.c)"]
        M["jaw to console motion<br/>d = J - site offset, master = 3 x d"]
        F["6 Hz Butterworth filter"]
        SC["3:1 scaling (divide by 3)"]
        TJ["tip_from_jaw: shaft tip 26 mm behind the jaws"]
        VL["speed limit 50 mm/s"]
        IK["RCM inverse kinematics (ask_ik)"]
        M --> F --> SC --> TJ --> VL --> IK
    end

    JAW --> M
    IK --> SPM["MsgSend setpoints to joints thread<br/>arm 1 driver, arm 3 grasper, arm 2 camera fixed at 50 mm"]
```

**QNX technology used:** none specific. This is the payload computed inside the 1 kHz `SCHED_FIFO` tick. Since `t_prog` stops outside `TELEOP`, a `PAUSE` or `SAFE_STOP` freezes the procedure exactly where it is. `CMD_PROGRAM` bumps `program_seq`, which restarts it from t = 0.

---

## 7. Digital twin and controller data flow

The twin (`web/app.js`) tries to connect to a WebSocket: the `?ws=` URL parameter, or the page's own host when it was served over `http:` by the controller. When the controller answers with a `config` message, the twin switches to **LIVE**. From then on, every button becomes a text frame `cmd <id> <arg>`. Otherwise the twin stays in **BROWSER SIMULATION** and calls `BrowserController.command()` in `web/sim.js` (which uses `web/wound.js`). Telemetry flows the other way as one JSON `state` message every 33 ms.

```mermaid
flowchart LR
    subgraph Twin["Browser: web/app.js"]
        UIB["Buttons: Power, E-STOP, Reset,<br/>Presence, Clutch, faults, programs<br/>Space bar = E-STOP"]
        SEND{"live WebSocket?"}
        SIM["BrowserController<br/>web/sim.js + web/wound.js<br/>(not real-time)"]
        VIEW["Three.js scene, state panel,<br/>loop histogram, reaction time"]
        UIB --> SEND
        SEND -->|"no"| SIM
        SIM --> VIEW
    end

    subgraph Telemetry["telemetry thread (prio 12): telemetry.c"]
        HTTP["HTTP GET<br/>static files from --web, '..' refused"]
        HS{"WebSocket handshake checks"}
        K["Sec-WebSocket-Key<br/>must be 24 chars, else 400"]
        O["Origin check, else 403<br/>none: allowed (CLI tools)<br/>https://arbeyaragon.github.io: allowed<br/>otherwise Origin host:port must equal Host<br/>and host must be loopback or this socket's IP"]
        FR["Frame parser<br/>text frames under 200 bytes,<br/>64-bit lengths dropped, max 8 clients"]
        CMD["do_command<br/>sscanf 'cmd %d %d'<br/>cmd 1..8, arg 0..64"]
        JSON["build_state<br/>copy g_snap under mutex<br/>JSON type state"]
        HS --> K --> O
    end

    SUPV["supervisor thread (prio 60)<br/>on_command, MsgReply state"]

    SEND -->|"yes: 'cmd id arg'"| FR
    Twin -->|"GET /"| HTTP
    Twin -->|"Upgrade: websocket"| HS
    O -->|"101 + config JSON"| VIEW
    FR --> CMD
    CMD -->|"MsgSend ASK_MSG_COMMAND"| SUPV
    JSON -->|"30 Hz text frames"| VIEW
```

| Command id (`asklepios.h`) | Name | Argument |
|---|---|---|
| 1 | `CMD_POWER` | - |
| 2 | `CMD_PRESENCE` | 0 or 1 |
| 3 | `CMD_CLUTCH` | 0 or 1 |
| 4 | `CMD_ESTOP` | - |
| 5 | `CMD_RESET` | - |
| 6 | `CMD_FAULT` | bit to toggle: 1 heartbeat, 2 encoder, 4 tendon, 8 video, 16 stress |
| 7 | `CMD_CLEAR_FAULTS` | - |
| 8 | `CMD_PROGRAM` | 0 hold, 1 OR suture, 2 lunar hospital, 3 wound closure |

**QNX technology used:** BSD sockets from `libsocket` and one `MsgSend` per command. The browser has no path to the robot except the same message interface that the e-stop process uses. The telemetry thread runs at priority 12, below the whole control chain, so serving files and JSON never preempts the 1 kHz loop.

---

## 8. Build, run and CI pipeline

`run.sh` is the single entry point. The default and `test` commands build the **host** binary with the system C compiler and `compat_host.c`. The `qnx` and `deploy` commands cross-compile with `qcc` after sourcing `qnxsdp-env.sh`. CI runs `./run.sh test` (build, arm collision check, smoke test). If that passes, it publishes `web/` to GitHub Pages.

```mermaid
flowchart TB
    DEV["Developer"] --> RUN{"./run.sh command"}

    RUN -->|"run (default)"| BH["make host<br/>cc -O2 -std=gnu11 + compat_host.c -lm -lpthread"]
    BH --> START["start build/host/asklepios_rt --auto --web web --port 8080<br/>open http://localhost:8080/"]

    RUN -->|"test"| BH2["make host"]
    BH2 --> COL["node tools/check-collisions.mjs<br/>programs 1 and 2 (22 s each), 3 (56 s) + joint sweep"]
    COL --> SMOKE["smoke test: controller must log TELEOP within 5 s"]

    RUN -->|"qnx [aarch64le or x86_64]"| ENV["source qnxsdp-env.sh (QNX SDP 8.0)"]
    ENV --> BQ["make qnx ARCH=...<br/>qcc -Vgcc_ntoaarch64le or -Vgcc_ntox86_64<br/>-lm -lsocket"]
    BQ --> BINS["build/qnx-ARCH/asklepios_rt<br/>build/qnx-ARCH/asklepios_estop"]

    RUN -->|"deploy target-ip [arch]"| BQ
    BINS -->|"deploy only"| SCP["scp binaries + web/ to root@target:/tmp"]
    SCP --> SSH["ssh: /tmp/asklepios_rt --web /tmp/web --port 8080 --auto"]

    RUN -->|"estop or reset"| WSC["node: WebSocket 'cmd 4 0' or 'cmd 5 0'"]

    subgraph GH["GitHub Actions: .github/workflows/ci.yml (push to main)"]
        J1["job host-build<br/>ubuntu-latest, Node 20<br/>./run.sh test"]
        J2["job pages<br/>upload web/ and deploy-pages"]
        J1 -->|"needs"| J2
    end
    J2 --> LIVE["https://arbeyaragon.github.io/ASKLEPIOS/<br/>browser simulation"]
```

Notes:

- `make host` builds only `asklepios_rt`. `asklepios_estop` is built only by `make qnx`, because `name_open` needs the real QNX name service.
- `tools/check-collisions.mjs` imports `web/sim.js` and `web/armgeom.js`. It checks clearances between arms (15 mm), within an arm (8 mm), to the crossbeam (15 mm) and to the drapes (20 mm), and exits with code 1 on interference.

**QNX technology used:** the `qcc` driver with `-Vgcc_ntoaarch64le` (Raspberry Pi 4/5, QEMU aarch64) or `-Vgcc_ntox86_64` (QEMU/VMware), linked with `libsocket`. This path has not been run on a target yet.

---

## 9. Where each QNX technology is used

Only APIs that the code really calls are listed. On the host build, the same calls go to the emulation in `controller/src/compat_host.c` (declared in `controller/include/qnx_compat.h`). There, `name_open` returns `ENOSYS` and a helper thread replaces the kernel timer.

| QNX API / feature | File(s) | Purpose |
|---|---|---|
| `ChannelCreate` | `src/main.c` | Joint server channel and control-loop channel |
| `ConnectAttach` (`ND_LOCAL_NODE`, `_NTO_SIDE_CHANNEL`) | `src/control.c`, `src/supervisor.c`, `src/telemetry.c` | Control connects to itself (timer), joints and supervisor. The supervisor connects to itself (timer). Telemetry connects to the supervisor. |
| `MsgSend` | `src/control.c`, `src/telemetry.c`, `tools/asklepios_estop.c` | Setpoints to joints, heartbeat to supervisor, commands from the twin and from the e-stop process |
| `MsgReceive` | `src/supervisor.c`, `src/joints.c`, `src/control.c` | Server loops. A return of 0 means a pulse. |
| `MsgReply` | `src/supervisor.c`, `src/joints.c` | Measured joint state, supervisor state, motion enable, `EOK` for `_IO_CONNECT` |
| `MsgError` | `src/supervisor.c`, `src/joints.c`, `src/control.c` | `ENOSYS` for unexpected or I/O-range messages |
| Pulses (`struct _pulse`, pulse codes) | `include/asklepios.h`, `src/control.c`, `src/supervisor.c` | `ASK_PULSE_TICK` (1 kHz), `ASK_PULSE_SUP_TICK` (200 Hz). `MsgSendPulse` is called only by the host-emulation timer in `src/compat_host.c`. On QNX the kernel timer sends the pulses. |
| `timer_create(CLOCK_MONOTONIC)` + `SIGEV_PULSE_INIT` + `timer_settime` | `src/main.c` (`ask_pulse_timer`, QNX only) | Periodic pulse timers: 1 ms at priority 50, 5 ms at priority 60 |
| `name_attach` | `src/supervisor.c` | Registers `asklepios/supervisor` |
| `name_open` | `tools/asklepios_estop.c` | Separate process locates the supervisor |
| `ClockCycles` | `src/control.c`, `src/supervisor.c`, `tools/asklepios_estop.c` | Loop period, jitter, IPC round trips, fault-to-stop reaction time, e-stop round trip |
| `SYSPAGE_ENTRY(qtime)->cycles_per_sec` | `include/qnx_compat.h` (`ask_cycles_per_sec`) | Converts cycles to time |
| `SCHED_FIFO` via `pthread_attr_setschedpolicy`, `PTHREAD_EXPLICIT_SCHED`, `pthread_setschedparam` | `src/main.c` (`ask_thread`, `main`) | Fixed priorities 60/55/50/12/8, main thread at 40 |
| `pthread_setname_np` | `src/main.c` (QNX only) | Names threads so they are visible in system tools |
| `pthread_mutex_t` | `include/asklepios.h`, all thread files | Guards the shared snapshot `g_snap` |
| `libsocket` (BSD sockets, `select`) | `src/telemetry.c`, `-lsocket` in `controller/Makefile` | HTTP + WebSocket server for the twin |
| `qcc -Vgcc_ntoaarch64le` / `-Vgcc_ntox86_64` | `controller/Makefile`, `run.sh` | Cross-compilation for QNX 8.0 |

## What has and has not been verified

- Verified under host emulation (macOS, this repository): the threads start, the state machine reaches `TELEOP`, all four stop causes in section 5 reach `SAFE_STOP`, and the twin connects live. `./run.sh test` is what CI runs on Ubuntu.
- Not verified: building with `qcc` and running on a QNX 8.0 target (Raspberry Pi 5 or QEMU), real `SCHED_FIFO` timing, the `asklepios_estop` process and `name_open`, and any real robot hardware.
