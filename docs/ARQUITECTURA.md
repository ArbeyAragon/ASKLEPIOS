[English](ARCHITECTURE.md) · **Español**

# Arquitectura de ASKLEPIOS

> Diseño propuesto solo para investigación. No es un dispositivo médico. Nunca se ha usado en cirugía real.

ASKLEPIOS es el controlador de tiempo real de **CET-QUIR**, un robot quirúrgico de investigación de código abierto con tres brazos: instrumento derecho, endoscopio e instrumento izquierdo. El controlador está escrito en C para **QNX Neutrino 8.0** (`controller/`). Un gemelo digital en Three.js (`web/`) muestra el robot en vivo y devuelve al controlador los botones del cirujano.

Todos los diagramas se dibujaron a partir del código fuente. Se indican los archivos para poder comprobar cada afirmación.

> **Estado de las pruebas.** La grabación de la demo, la prueba de humo y la CI ejecutaron el controlador con **emulación en el host**: `controller/src/compat_host.c` implementa las llamadas de Neutrino en Linux/macOS. La compilación para QNX (`make qnx` con `qcc`) está escrita, pero **todavía no se ha probado en un target QNX**. Los tiempos medidos en el host no son tiempos de tiempo real.

## Contenido

1. [Contexto del sistema y despliegue](#1-contexto-del-sistema-y-despliegue)
2. [Procesos, hilos y canales](#2-procesos-hilos-y-canales)
3. [Un ciclo de control a 1 kHz](#3-un-ciclo-de-control-a-1-khz)
4. [Máquina de estados del supervisor de seguridad](#4-máquina-de-estados-del-supervisor-de-seguridad)
5. [Rutas de fallo a freno y de parada de emergencia](#5-rutas-de-fallo-a-freno-y-de-parada-de-emergencia)
6. [Programa 3: cierre de herida](#6-programa-3-cierre-de-herida)
7. [Flujo de datos entre el gemelo digital y el controlador](#7-flujo-de-datos-entre-el-gemelo-digital-y-el-controlador)
8. [Compilación, ejecución y CI](#8-compilación-ejecución-y-ci)
9. [Dónde se usa cada tecnología QNX](#9-dónde-se-usa-cada-tecnología-qnx)

---

## 1. Contexto del sistema y despliegue

`asklepios_rt` es un único proceso QNX. El target puede ser una Raspberry Pi 4/5 (`aarch64le`) o una máquina x86_64 en QEMU/VMware (ver `controller/Makefile`). El cirujano usa un navegador que carga el gemelo desde el propio controlador. Las placas reales del robot aún no están construidas. Dentro del controlador las sustituyen simulaciones en software: el servidor de articulaciones modela las placas de articulación CAN-FD y las placas de tendones, y el hilo supervisor hace de canal A de la placa supervisora. Sin target, el gemelo publicado en GitHub Pages ejecuta una versión en JavaScript de la misma ley de control (`web/sim.js`).

```mermaid
flowchart LR
    subgraph OR["Quirófano / banco de pruebas"]
        Surgeon["Consola del cirujano<br/>(brazos maestros, pedales, sensor de presencia)"]
        Browser["Navegador<br/>gemelo digital Three.js"]
        Estop["asklepios_estop<br/>(proceso QNX aparte)"]
    end

    subgraph Target["Target QNX Neutrino 8.0<br/>Raspberry Pi 5 / QEMU aarch64 o x86_64"]
        RT["asklepios_rt<br/>hilos supervisor, joints, control, telemetry"]
    end

    subgraph HW["Hardware del robot (previsto, hoy simulado en software)"]
        JB["Placas de articulación CAN-FD<br/>STM32G474 FOC"]
        TB["Placas de tendones<br/>4 x DRV8313 + 4 x HX711"]
        SB["Placa supervisora<br/>STM32G0 + relé (canal A/B)"]
    end

    subgraph Cloud["GitHub"]
        CI["GitHub Actions<br/>./run.sh test"]
        Pages["GitHub Pages<br/>web/ (simulación en el navegador)"]
    end

    Surgeon -. "entrada prevista" .-> RT
    Browser <-->|"HTTP + WebSocket :8080<br/>JSON 30 Hz / 'cmd id arg'"| RT
    Estop -->|"name_open + MsgSend"| RT
    RT -. "simulado: hilo joints" .-> JB
    RT -. "simulado: hilo joints" .-> TB
    RT -. "simulado: hilo supervisor" .-> SB
    CI -->|"publica web/"| Pages
    Pages -->|"carga el gemelo, ?ws= opcional a un target"| Browser
```

**Tecnología QNX usada:** un proceso con varios hilos y un proceso de parada de emergencia aparte, unidos por el paso de mensajes de Neutrino y el servicio de nombres (`name_attach`/`name_open`). El mismo proceso sirve el gemelo con la biblioteca de sockets de QNX (`-lsocket`).

---

## 2. Procesos, hilos y canales

`main.c` crea dos canales (articulaciones y control). Después arranca cada hilo con `pthread_attr_setschedpolicy(SCHED_FIFO)` y una prioridad explícita. El supervisor crea su propio canal con `name_attach("asklepios/supervisor")`. Cada cliente llega a un servidor mediante `ConnectAttach(..., _NTO_SIDE_CHANNEL, ...)`. El proceso de parada de emergencia encuentra al supervisor por el servicio de nombres. Dos temporizadores periódicos entregan **pulsos**: 1 kHz al canal de control y 200 Hz al canal del supervisor. La única memoria compartida es la instantánea de telemetría `g_snap`, protegida por un `pthread_mutex_t`.

```mermaid
flowchart TB
    subgraph P1["Proceso asklepios_rt"]
        MAIN["hilo principal<br/>SCHED_FIFO 40 durante el arranque<br/>imprime estado a 1 Hz"]

        subgraph SUP["hilo supervisor - SCHED_FIFO 60"]
            SUPCH(["canal de name_attach<br/>'asklepios/supervisor'"])
            SUPT["máquina de estados + watchdog de 20 ms"]
        end
        subgraph JNT["hilo joints - SCHED_FIFO 55"]
            JCH(["g_joint_chid<br/>ChannelCreate"])
            JT["modelo de la planta, encoders,<br/>tensión de tendones, inyección de fallos"]
        end
        subgraph CTL["hilo control - SCHED_FIFO 50"]
            CCH(["g_ctrl_chid<br/>ChannelCreate"])
            CT["bucle 1 kHz: filtro, escalado,<br/>límite de velocidad, IK"]
        end
        subgraph TEL["hilo telemetry - SCHED_FIFO 12"]
            TT["servidor HTTP + WebSocket<br/>select() cada 5 ms, JSON a 30 Hz"]
        end
        STRESS["3 hilos de estrés<br/>SCHED_FIFO 8 (solo con el fallo 16)"]
        SNAP[("g_snap<br/>instantánea de telemetría<br/>mutex pthread")]

        T1K["temporizador 1 kHz<br/>timer_create + SIGEV_PULSE_INIT"]
        T200["temporizador 200 Hz<br/>timer_create + SIGEV_PULSE_INIT"]
    end

    subgraph P2["Proceso asklepios_estop"]
        ES["name_open('asklepios/supervisor')<br/>MsgSend CMD_ESTOP / reset / power / fault / program"]
    end

    T1K -->|"pulso ASK_PULSE_TICK, prio 50"| CCH
    T200 -->|"pulso ASK_PULSE_SUP_TICK, prio 60"| SUPCH
    CCH --> CT
    CT -->|"MsgSend ASK_MSG_SETPOINT"| JCH
    JCH --> JT
    JT -->|"MsgReply estado medido"| CT
    CT -->|"MsgSend ASK_MSG_HEARTBEAT"| SUPCH
    SUPCH --> SUPT
    SUPT -->|"MsgReply estado + habilitación de movimiento"| CT
    TT -->|"MsgSend ASK_MSG_COMMAND"| SUPCH
    ES -->|"MsgSend ASK_MSG_COMMAND"| SUPCH
    SUPT -->|"CMD_FAULT 16 los arranca"| STRESS

    CT -- "publica en cada ciclo" --> SNAP
    SUPT -- "estado, motivo, tiempo de reacción" --> SNAP
    JT -- "lee bits de fallo" --> SNAP
    TT -- "copia para el JSON" --> SNAP
    MAIN -- "lee para el log de consola" --> SNAP
```

| Hilo | Prioridad (`main.c`) | Se bloquea en | Función |
|---|---|---|---|
| supervisor | `SCHED_FIFO` 60 | `MsgReceive` en el canal de `name_attach` | Máquina de estados de seguridad, watchdog del latido, comandos |
| joints | `SCHED_FIFO` 55 | `MsgReceive` en `g_joint_chid` | Servidor de accionamientos (sustituye a las placas CAN-FD) |
| control | `SCHED_FIFO` 50 | `MsgReceive` (pulsos) en `g_ctrl_chid` | Bucle de teleoperación a 1 kHz |
| telemetry | `SCHED_FIFO` 12 | `select()` con espera de 5 ms | Sirve `web/` y el WebSocket, reenvía comandos |
| estrés x3 | `SCHED_FIFO` 8 | ninguno (bucle activo) | Carga de CPU opcional para mostrar que el bucle no se ve afectado |
| principal | `SCHED_FIFO` 40 | `sleep(1)` | Arranque y luego una línea de estado por segundo |

**Tecnología QNX usada:** `ChannelCreate`, `ConnectAttach` con `_NTO_SIDE_CHANNEL`, `name_attach`, `name_open`, temporizadores de pulsos, atributos de hilo `SCHED_FIFO` y `pthread_setname_np`. El paso de mensajes de Neutrino es síncrono, y un hilo servidor atiende cada mensaje con la prioridad del emisor. Así, el trabajo del servidor de articulaciones se planifica como parte del ciclo de control. Si el host rechaza las prioridades de tiempo real, `ask_thread()` vuelve a la planificación por defecto y muestra un aviso (solo en la compilación para host).

---

## 3. Un ciclo de control a 1 kHz

Cada ciclo empieza con un pulso del temporizador. El tiempo del programa `t_prog` solo avanza en `TELEOP`. Los dos viajes de ida y vuelta con `MsgSend` (a articulaciones y al supervisor) se miden con `ClockCycles()`, igual que el periodo del ciclo y el tiempo de cálculo. Los resultados van a la instantánea. El hilo de telemetría trabaja a su propio ritmo con prioridad baja. Copia la instantánea bajo el mutex y envía JSON por el WebSocket cada unos 33 ms.

```mermaid
sequenceDiagram
    autonumber
    participant TMR as Temporizador 1 kHz
    participant CTL as hilo control (50)
    participant JNT as hilo joints (55)
    participant SUP as hilo supervisor (60)
    participant SNP as g_snap (mutex)
    participant TEL as hilo telemetry (12)
    participant UI as Gemelo en el navegador

    TMR->>CTL: pulso ASK_PULSE_TICK (MsgReceive devuelve 0)
    CTL->>CTL: t0 = ClockCycles(), periodo = t0 - prev
    CTL->>SNP: bloquea, lee program, program_seq, faults, desbloquea
    CTL->>CTL: 1. mandos maestros (programa 0, 1, 2 o 3)
    CTL->>CTL: 2. filtro Butterworth 6 Hz, escalado 3:1
    CTL->>CTL: 3. límite de velocidad de punta 50 mm/s (20 mm/s en el programa lunar)
    CTL->>CTL: 4. cinemática inversa RCM por brazo (ask_ik)
    CTL->>JNT: MsgSend ASK_MSG_SETPOINT (q_cmd, enable)
    JNT->>SNP: lee bits de fallo
    JNT->>JNT: avanza la planta 1 ms, encoders, tensiones de tendones
    JNT-->>CTL: MsgReply q medida, encoders de motor, tensiones, freno
    CTL->>CTL: comprueba encoders dobles (0,05 rad) y tendones (mínimo 1 N)
    alt sin fallo de latido inyectado
        CTL->>SUP: MsgSend ASK_MSG_HEARTBEAT (seq, vídeo, encoders, tendones, velocidad de punta)
        SUP->>SUP: on_heartbeat() puede cambiar el estado
        SUP-->>CTL: MsgReply estado, motion_enabled, motivo
    else F_HEARTBEAT inyectado
        CTL->>SNP: solo lee el estado (no envía latido, saltará el watchdog)
    end
    CTL->>SNP: bloquea, escribe histograma, tiempos IPC, q, puntas (FK), maestros, desbloquea

    loop cada 33 ms (30 Hz)
        TEL->>SNP: bloquea, memcpy de la instantánea, desbloquea
        TEL->>UI: trama de texto WebSocket, JSON de tipo state
    end
```

**Tecnología QNX usada:** `timer_create` con `SIGEV_PULSE_INIT` (el ciclo), `MsgReceive` de un `struct _pulse`, viajes de ida y vuelta `MsgSend`/`MsgReply`, y `ClockCycles()` dividido por `SYSPAGE_ENTRY(qtime)->cycles_per_sec`. El periodo de cada ciclo va a un histograma de 40 intervalos (de 500 a 1500 us, intervalos de 25 us). El gemelo muestra además el jitter RMS, el peor caso, los desbordes (periodos de más de 1,5 ms) y los dos tiempos de ida y vuelta IPC.

---

## 4. Máquina de estados del supervisor de seguridad

El supervisor (`supervisor.c`) es el único lugar donde cambia el estado. Reacciona a tres entradas: el pulso de 200 Hz (`on_tick`), el latido del control (`on_heartbeat`) y los comandos (`on_command`). El movimiento solo está habilitado en `TELEOP`: la respuesta al latido pone `motion_enabled = (state == TELEOP)`. En cualquier otro estado el servidor de articulaciones mantiene la última posición (frenos de resorte).

```mermaid
stateDiagram-v2
    [*] --> INIT
    INIT --> SELFTEST : primer pulso de 200 Hz
    SELFTEST --> STANDBY : tras 800 ms (autoprueba superada)
    STANDBY --> READY : CMD_POWER, o --auto tras 600 ms (sin parada de emergencia enclavada)
    READY --> TELEOP : latido con presencia, embrague y vídeo correctos
    TELEOP --> PAUSE : se pierde la presencia o el vídeo, o se suelta el embrague
    PAUSE --> TELEOP : presencia, embrague y vídeo correctos de nuevo
    READY --> SAFE_STOP : parada de emergencia, latido ausente más de 20 ms, encoders discrepantes o tendón roto
    TELEOP --> SAFE_STOP : parada de emergencia, latido ausente, discrepancia de encoders o rotura de tendón
    PAUSE --> SAFE_STOP : parada de emergencia, latido ausente, discrepancia de encoders o rotura de tendón
    STANDBY --> SAFE_STOP : parada de emergencia, discrepancia de encoders o rotura de tendón
    SAFE_STOP --> STANDBY : CMD_RESET (rearme manual, borra el enclavamiento y los fallos)

    note right of SAFE_STOP
        Enclavado. CMD_ESTOP y las comprobaciones de
        encoders y tendones actúan desde cualquier
        estado salvo SAFE_STOP.
        El tiempo de reacción se guarda en g_snap.
    end note
    note right of PAUSE
        Movimiento deshabilitado, frenos puestos.
        Sin corte de potencia.
    end note
```

Detalles del código:

- `CMD_ESTOP` activa `s_estop_latched`. Mientras siga activo, se rechaza `STANDBY -> READY`.
- La discrepancia de encoders y la rotura de tendón llegan con el latido (`encoders_ok`, `tendons_ok`), así que se comprueban en cada ciclo y en cualquier estado.
- El watchdog solo actúa en `READY`, `TELEOP` y `PAUSE`, y solo después de recibir el primer latido.
- `CMD_RESET` conserva solo el bit de estrés (`F_STRESS`). El botón Reset del gemelo envía `CMD_CLEAR_FAULTS` y después `CMD_RESET`.

**Tecnología QNX usada:** un servidor de mensajes de un solo hilo. Recibe pulsos y mensajes en un único canal. Responde `EOK` al `_IO_CONNECT` que envía `name_open()` y `MsgError(ENOSYS)` a cualquier otro mensaje que no maneja.

---

## 5. Rutas de fallo a freno y de parada de emergencia

Todas las causas de parada terminan en la misma función `safe_stop()` del supervisor. Esa función registra el tiempo de reacción con `ClockCycles()`: el tiempo que pasa desde el fallo (o desde el último latido válido) hasta la decisión de `SAFE_STOP`. En el siguiente ciclo de control (como mucho 1 ms después), la respuesta al latido lleva `motion_enabled = 0`. La consigna sale entonces con `enable = 0` y el servidor de articulaciones informa `brake_engaged`. La pérdida de vídeo y la de presencia ponen el robot en pausa. No cortan la potencia.

```mermaid
flowchart LR
    subgraph Sources["Causas de parada"]
        BTN["Botón E-STOP del gemelo"]
        SPC["Barra espaciadora en el gemelo"]
        CLI["Proceso asklepios_estop<br/>(solo QNX)"]
        HB["Consola bloqueada<br/>fallo 1: sin latido"]
        ENC["Discrepancia de encoders<br/>fallo 2: +0,12 rad en el pitch del brazo 1"]
        TEN["Rotura de tendón<br/>fallo 4: 0,3 N en el brazo 1"]
        VID["Pérdida de vídeo<br/>fallo 8"]
    end

    WS["WebSocket 'cmd 4 0'<br/>hilo telemetry"]
    BTN --> WS
    SPC --> WS
    WS -->|"MsgSend CMD_ESTOP"| ONCMD
    CLI -->|"name_open + MsgSend CMD_ESTOP"| ONCMD

    HB -->|"sin MsgSend durante más de 20 ms"| WD["watchdog on_tick<br/>pulso de 200 Hz"]
    ENC -->|"latido con encoders_ok = 0"| ONHB["on_heartbeat"]
    TEN -->|"latido con tendons_ok = 0"| ONHB
    VID -->|"latido con video_ok = 0"| ONHB

    ONCMD["on_command<br/>enclava la parada"] --> SS
    WD --> SS
    ONHB -->|"encoder o tendón"| SS
    ONHB -->|"vídeo"| PAUSE["PAUSE<br/>movimiento deshabilitado, sin corte de potencia"]

    SS["safe_stop()<br/>estado = SAFE_STOP<br/>reaction_ms = delta de ClockCycles"] --> REPLY["siguiente respuesta al latido<br/>motion_enabled = 0"]
    REPLY --> SP["siguiente consigna enable = 0<br/>(1 ms o menos)"]
    SP --> BRK["joints: mantiene la posición<br/>brake_engaged = 1"]
```

**Tiempo de reacción medido (emulación en host, macOS, este repositorio).** Estos valores se leyeron del campo `reaction` del gemelo. No son cifras de QNX.

| Causa | Reacción (fallo a SAFE_STOP) | Motivo |
|---|---|---|
| Botón E-STOP / barra espaciadora | 0,0 ms | Se decide dentro del manejador de comandos |
| Discrepancia de encoders | 0,0 ms | Se decide dentro del manejador del latido, como mucho 1 ciclo después del fallo |
| Rotura de tendón | 0,001 ms | Igual que el anterior |
| Latido de consola ausente | 23,0 ms | 20 ms de espera más hasta un ciclo de 5 ms del watchdog |

El objetivo de diseño para la cadena completa hasta el corte de potencia es de 50 ms o menos (`docs/DESIGN_SUMMARY.md`). En el hardware real, la placa supervisora independiente (canales A/B) cortaría la potencia de los motores hiciera lo que hiciera el software.

**Tecnología QNX usada:** la parada de emergencia es un proceso aparte. Llega al supervisor con `name_open` y `MsgSend`, de modo que no depende de la interfaz ni del hilo de telemetría. El pulso de 200 Hz del watchdog lo genera un temporizador del kernel con prioridad 60. En la emulación en host `name_open()` devuelve `ENOSYS`, por eso `./run.sh estop` envía el comando por el WebSocket.

---

## 6. Programa 3: cierre de herida

El programa 3 es el predeterminado (`--program 3`). Cierra una herida con tres puntos simples en x = -4, 0 y +4 mm. Cada punto dura 16 s y tiene 7 pasos, y tras el último hay una pausa de 6 s (un ciclo completo dura 54 s). `wound_task(t)` en `control.c` da los objetivos de las **mordazas** del portaagujas (brazo 1, derecho) y de la pinza (brazo 3, izquierdo), además de sus ángulos de apertura. `web/wound.js` contiene la misma función en JavaScript, que el gemelo usa para dibujar la aguja, el hilo y los nudos. Los objetivos de las mordazas se convierten en movimiento de consola (maestro). Así pasan por **el mismo** filtro, escalado 3:1, límite de velocidad e IK que las manos de un cirujano. El endoscopio (brazo 2) queda fijo a 50 mm de la herida.

```mermaid
flowchart TB
    START(["t_prog (solo avanza en TELEOP)"]) --> SEL["punto k = floor(t / 16 s), k = 0, 1, 2<br/>tau = tiempo dentro del punto"]

    subgraph Stitch["Un punto (16 s), repetido 3 veces"]
        S1["1. Cargar y posicionar la aguja<br/>tau 0 a 2 s"]
        S2["2. Atravesar ambos bordes<br/>tau 2 a 5 s"]
        S3["3. Tomar la punta de la aguja<br/>tau 5 a 6,5 s"]
        S4["4. Sacar aguja e hilo<br/>tau 6,5 a 9 s"]
        S5["5. Nudo instrumental: lazada<br/>tau 9 a 12 s"]
        S6["6. Apretar el nudo<br/>tau 12 a 14 s"]
        S7["7. Cortar y recargar<br/>tau 14 a 16 s"]
        S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7
    end

    SEL --> S1
    S7 -->|"k menor que 2: siguiente punto"| S1
    S7 -->|"tras el punto 3"| DONE["pausa de 6 s y el ciclo vuelve a empezar (54 s)"]

    Stitch --> JAW["salida de wound_task(t)<br/>mordaza y apertura del portaagujas, mordaza y apertura de la pinza"]

    subgraph Path["Mismo camino que la teleoperación (control.c)"]
        M["mordaza a movimiento de consola<br/>d = J - desplazamiento del sitio, maestro = 3 x d"]
        F["filtro Butterworth 6 Hz"]
        SC["escalado 3:1 (dividir entre 3)"]
        TJ["tip_from_jaw: punta del eje 26 mm detrás de las mordazas"]
        VL["límite de velocidad 50 mm/s"]
        IK["cinemática inversa RCM (ask_ik)"]
        M --> F --> SC --> TJ --> VL --> IK
    end

    JAW --> M
    IK --> SPM["MsgSend de consignas al hilo joints<br/>brazo 1 portaagujas, brazo 3 pinza, brazo 2 cámara fija a 50 mm"]
```

**Tecnología QNX usada:** ninguna en particular. Es la carga útil que se calcula dentro del ciclo `SCHED_FIFO` de 1 kHz. Como `t_prog` se detiene fuera de `TELEOP`, una `PAUSE` o un `SAFE_STOP` congela el procedimiento justo donde está. `CMD_PROGRAM` incrementa `program_seq`, lo que lo reinicia desde t = 0.

---

## 7. Flujo de datos entre el gemelo digital y el controlador

El gemelo (`web/app.js`) intenta conectarse a un WebSocket: el parámetro `?ws=` de la URL, o el propio host de la página cuando la sirvió el controlador por `http:`. Cuando el controlador responde con un mensaje `config`, el gemelo pasa a **LIVE**. A partir de ahí, cada botón se convierte en una trama de texto `cmd <id> <arg>`. Si no, el gemelo sigue en **BROWSER SIMULATION** y llama a `BrowserController.command()` de `web/sim.js` (que usa `web/wound.js`). La telemetría va en sentido contrario como un mensaje JSON `state` cada 33 ms.

```mermaid
flowchart LR
    subgraph Twin["Navegador: web/app.js"]
        UIB["Botones: Power, E-STOP, Reset,<br/>Presencia, Embrague, fallos, programas<br/>Barra espaciadora = E-STOP"]
        SEND{"¿WebSocket en vivo?"}
        SIM["BrowserController<br/>web/sim.js + web/wound.js<br/>(no es tiempo real)"]
        VIEW["Escena Three.js, panel de estado,<br/>histograma del bucle, tiempo de reacción"]
        UIB --> SEND
        SEND -->|"no"| SIM
        SIM --> VIEW
    end

    subgraph Telemetry["hilo telemetry (prio 12): telemetry.c"]
        HTTP["HTTP GET<br/>archivos estáticos de --web, se rechaza '..'"]
        HS{"Comprobaciones del handshake WebSocket"}
        K["Sec-WebSocket-Key<br/>debe tener 24 caracteres, si no 400"]
        O["Comprobación de Origin, si no 403<br/>sin Origin: se acepta (herramientas CLI)<br/>https://arbeyaragon.github.io: se acepta<br/>si no, host:puerto de Origin debe ser igual a Host<br/>y el host debe ser loopback o la IP de este socket"]
        FR["Analizador de tramas<br/>tramas de texto de menos de 200 bytes,<br/>longitudes de 64 bits descartadas, máx. 8 clientes"]
        CMD["do_command<br/>sscanf 'cmd %d %d'<br/>cmd 1..8, arg 0..64"]
        JSON["build_state<br/>copia g_snap bajo el mutex<br/>JSON de tipo state"]
        HS --> K --> O
    end

    SUPV["hilo supervisor (prio 60)<br/>on_command, MsgReply con el estado"]

    SEND -->|"sí: 'cmd id arg'"| FR
    Twin -->|"GET /"| HTTP
    Twin -->|"Upgrade: websocket"| HS
    O -->|"101 + JSON config"| VIEW
    FR --> CMD
    CMD -->|"MsgSend ASK_MSG_COMMAND"| SUPV
    JSON -->|"tramas de texto a 30 Hz"| VIEW
```

| Id de comando (`asklepios.h`) | Nombre | Argumento |
|---|---|---|
| 1 | `CMD_POWER` | - |
| 2 | `CMD_PRESENCE` | 0 o 1 |
| 3 | `CMD_CLUTCH` | 0 o 1 |
| 4 | `CMD_ESTOP` | - |
| 5 | `CMD_RESET` | - |
| 6 | `CMD_FAULT` | bit que se conmuta: 1 latido, 2 encoder, 4 tendón, 8 vídeo, 16 estrés |
| 7 | `CMD_CLEAR_FAULTS` | - |
| 8 | `CMD_PROGRAM` | 0 reposo, 1 sutura en quirófano, 2 hospital lunar, 3 cierre de herida |

**Tecnología QNX usada:** sockets BSD de `libsocket` y un `MsgSend` por comando. El navegador no tiene ningún camino hacia el robot salvo la misma interfaz de mensajes que usa el proceso de parada de emergencia. El hilo de telemetría tiene prioridad 12, por debajo de toda la cadena de control, así que servir archivos y JSON nunca se adelanta al bucle de 1 kHz.

---

## 8. Compilación, ejecución y CI

`run.sh` es el único punto de entrada. El comando por defecto y `test` compilan el binario para el **host** con el compilador de C del sistema y `compat_host.c`. Los comandos `qnx` y `deploy` compilan de forma cruzada con `qcc` tras cargar `qnxsdp-env.sh`. La CI ejecuta `./run.sh test` (compilación, comprobación de colisiones de los brazos y prueba de humo). Si pasa, publica `web/` en GitHub Pages.

```mermaid
flowchart TB
    DEV["Desarrollador"] --> RUN{"./run.sh comando"}

    RUN -->|"run (por defecto)"| BH["make host<br/>cc -O2 -std=gnu11 + compat_host.c -lm -lpthread"]
    BH --> START["arranca build/host/asklepios_rt --auto --web web --port 8080<br/>abre http://localhost:8080/"]

    RUN -->|"test"| BH2["make host"]
    BH2 --> COL["node tools/check-collisions.mjs<br/>programas 1 y 2 (22 s cada uno), 3 (56 s) + barrido articular"]
    COL --> SMOKE["prueba de humo: el controlador debe registrar TELEOP en 5 s"]

    RUN -->|"qnx [aarch64le o x86_64]"| ENV["source qnxsdp-env.sh (QNX SDP 8.0)"]
    ENV --> BQ["make qnx ARCH=...<br/>qcc -Vgcc_ntoaarch64le o -Vgcc_ntox86_64<br/>-lm -lsocket"]
    BQ --> BINS["build/qnx-ARCH/asklepios_rt<br/>build/qnx-ARCH/asklepios_estop"]

    RUN -->|"deploy ip-del-target [arch]"| BQ
    BINS -->|"solo en deploy"| SCP["scp de binarios + web/ a root@target:/tmp"]
    SCP --> SSH["ssh: /tmp/asklepios_rt --web /tmp/web --port 8080 --auto"]

    RUN -->|"estop o reset"| WSC["node: WebSocket 'cmd 4 0' o 'cmd 5 0'"]

    subgraph GH["GitHub Actions: .github/workflows/ci.yml (push a main)"]
        J1["job host-build<br/>ubuntu-latest, Node 20<br/>./run.sh test"]
        J2["job pages<br/>sube web/ y deploy-pages"]
        J1 -->|"needs"| J2
    end
    J2 --> LIVE["https://arbeyaragon.github.io/ASKLEPIOS/<br/>simulación en el navegador"]
```

Notas:

- `make host` solo compila `asklepios_rt`. `asklepios_estop` solo lo compila `make qnx`, porque `name_open` necesita el servicio de nombres real de QNX.
- `tools/check-collisions.mjs` importa `web/sim.js` y `web/armgeom.js`. Comprueba las holguras entre brazos (15 mm), dentro de un brazo (8 mm), con el travesaño (15 mm) y con los paños (20 mm), y termina con código 1 si hay interferencia.

**Tecnología QNX usada:** el driver `qcc` con `-Vgcc_ntoaarch64le` (Raspberry Pi 4/5, QEMU aarch64) o `-Vgcc_ntox86_64` (QEMU/VMware), enlazado con `libsocket`. Este camino todavía no se ha ejecutado en un target.

---

## 9. Dónde se usa cada tecnología QNX

Solo se listan las API que el código llama de verdad. En la compilación para host, las mismas llamadas van a la emulación de `controller/src/compat_host.c` (declarada en `controller/include/qnx_compat.h`). Allí `name_open` devuelve `ENOSYS` y un hilo auxiliar sustituye al temporizador del kernel.

| API / función de QNX | Archivo(s) | Propósito |
|---|---|---|
| `ChannelCreate` | `src/main.c` | Canal del servidor de articulaciones y canal del bucle de control |
| `ConnectAttach` (`ND_LOCAL_NODE`, `_NTO_SIDE_CHANNEL`) | `src/control.c`, `src/supervisor.c`, `src/telemetry.c` | El control se conecta a sí mismo (temporizador), a joints y al supervisor. El supervisor se conecta a sí mismo (temporizador). La telemetría se conecta al supervisor. |
| `MsgSend` | `src/control.c`, `src/telemetry.c`, `tools/asklepios_estop.c` | Consignas a joints, latido al supervisor, comandos del gemelo y del proceso de parada |
| `MsgReceive` | `src/supervisor.c`, `src/joints.c`, `src/control.c` | Bucles de servidor. Un retorno 0 indica un pulso. |
| `MsgReply` | `src/supervisor.c`, `src/joints.c` | Estado articular medido, estado del supervisor, habilitación de movimiento, `EOK` para `_IO_CONNECT` |
| `MsgError` | `src/supervisor.c`, `src/joints.c`, `src/control.c` | `ENOSYS` para mensajes inesperados o del rango de E/S |
| Pulsos (`struct _pulse`, códigos de pulso) | `include/asklepios.h`, `src/control.c`, `src/supervisor.c` | `ASK_PULSE_TICK` (1 kHz), `ASK_PULSE_SUP_TICK` (200 Hz). `MsgSendPulse` solo lo llama el temporizador de la emulación en `src/compat_host.c`. En QNX los pulsos los envía el temporizador del kernel. |
| `timer_create(CLOCK_MONOTONIC)` + `SIGEV_PULSE_INIT` + `timer_settime` | `src/main.c` (`ask_pulse_timer`, solo QNX) | Temporizadores periódicos de pulsos: 1 ms con prioridad 50, 5 ms con prioridad 60 |
| `name_attach` | `src/supervisor.c` | Registra `asklepios/supervisor` |
| `name_open` | `tools/asklepios_estop.c` | Un proceso aparte localiza al supervisor |
| `ClockCycles` | `src/control.c`, `src/supervisor.c`, `tools/asklepios_estop.c` | Periodo del bucle, jitter, viajes IPC, tiempo de reacción fallo-parada, viaje de la parada de emergencia |
| `SYSPAGE_ENTRY(qtime)->cycles_per_sec` | `include/qnx_compat.h` (`ask_cycles_per_sec`) | Convierte ciclos a tiempo |
| `SCHED_FIFO` con `pthread_attr_setschedpolicy`, `PTHREAD_EXPLICIT_SCHED`, `pthread_setschedparam` | `src/main.c` (`ask_thread`, `main`) | Prioridades fijas 60/55/50/12/8, hilo principal a 40 |
| `pthread_setname_np` | `src/main.c` (solo QNX) | Da nombre a los hilos para verlos en las herramientas del sistema |
| `pthread_mutex_t` | `include/asklepios.h`, todos los archivos de hilos | Protege la instantánea compartida `g_snap` |
| `libsocket` (sockets BSD, `select`) | `src/telemetry.c`, `-lsocket` en `controller/Makefile` | Servidor HTTP + WebSocket del gemelo |
| `qcc -Vgcc_ntoaarch64le` / `-Vgcc_ntox86_64` | `controller/Makefile`, `run.sh` | Compilación cruzada para QNX 8.0 |

## Qué se ha verificado y qué no

- Verificado con emulación en host (macOS, este repositorio): los hilos arrancan, la máquina de estados llega a `TELEOP`, las cuatro causas de parada de la sección 5 llegan a `SAFE_STOP` y el gemelo se conecta en vivo. `./run.sh test` es lo que ejecuta la CI en Ubuntu.
- Sin verificar: compilar con `qcc` y ejecutar en un target QNX 8.0 (Raspberry Pi 5 o QEMU), los tiempos reales con `SCHED_FIFO`, el proceso `asklepios_estop` y `name_open`, y cualquier hardware real del robot.
