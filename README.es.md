# ASKLEPIOS

[English](README.md) · **Español**

**Un robot quirúrgico de código abierto con un controlador de tiempo real en QNX Neutrino 8.0 y un gemelo digital en vivo en Three.js.**

*Autor: **Arbey Aragon Bohorquez**. QNX Global Hackathon 2026, categoría Robótica y Medicina.*

> [!WARNING]
> **Aviso: esto es solo un diseño propuesto.** ASKLEPIOS y el robot CET-QUIR que controla son un concepto de diseño para investigación y una simulación por software. **No son un dispositivo médico**, **no** han sido validados clínicamente, certificados ni aprobados por ningún regulador, y **nunca se han usado en cirugías reales ni en personas o animales**. Nada en este repositorio debe interpretarse como evidencia de que el diseño sea seguro o apto para uso clínico. Todas las "cirugías" mostradas son simulaciones cinemáticas sobre un fantoma virtual.

![Gemelo digital de ASKLEPIOS](media/screenshots/01-overview.png)

ASKLEPIOS es el "cerebro" de tiempo real de **CET-QUIR**, un robot de investigación de tres brazos para cirugía mínimamente invasiva. El robot tiene:

- dos brazos de instrumento y un brazo de cámara estereoscópica;
- un **centro remoto de movimiento (RCM)** mecánico en cada brazo (doble paralelogramo), de modo que cada instrumento pivota siempre sobre su trocar;
- instrumentos de Ø8 mm con muñeca de 2 GDL y pinza, accionados por **tendones de nitinol** superelástico;
- una consola del cirujano con **escalado de movimiento 3:1**;
- un **supervisor de seguridad independiente de dos canales**.

La mecánica y la electrónica se diseñaron antes en CET-QUIR y están en [`original/`](original/). Este repositorio añade el software de control para el que QNX está hecho:

| Qué hace en QNX | Tecnología QNX usada |
|---|---|
| Ejecuta un **lazo de teleoperación a 1 kHz**: filtro de temblor Butterworth de 6 Hz, escalado 3:1, límite de velocidad de punta de 50 mm/s y cinemática inversa alrededor de cada trocar | Pulso periódico `timer_create(SIGEV_PULSE)` sobre un canal, prioridad `SCHED_FIFO` 50 |
| Envía las consignas de cada ciclo al servidor de articulaciones y recibe las articulaciones medidas, las lecturas de doble encoder y las tensiones de los tendones | `ChannelCreate`, `ConnectAttach`, `MsgSend` / `MsgReceive` / `MsgReply` |
| Ejecuta el **supervisor de seguridad**: máquina de estados con watchdog de latido de 20 ms, plausibilidad de doble encoder, detección de rotura de tendón, entradas de presencia, embrague y vídeo OK | Servidor de mayor prioridad (`SCHED_FIFO` 60), registrado con `name_attach("asklepios/supervisor")` |
| Ofrece un **proceso de parada de emergencia independiente** que puede detener el robot aunque el controlador o la interfaz estén colgados | Proceso separado con `name_open()` + `MsgSend()` |
| Mide los tiempos con honestidad: histograma del periodo del lazo, jitter RMS, peor caso, ambos viajes de IPC y tiempo de reacción de fallo a freno | `ClockCycles()` y `SYSPAGE_ENTRY(qtime)->cycles_per_sec` |
| Demuestra que las prioridades de tiempo real funcionan: tres hilos ocupados a prioridad 8 se pueden activar desde la interfaz | Planificador expropiativo por prioridades |
| Sirve el gemelo digital y transmite la telemetría desde el target | HTTP y WebSocket desde un único hilo de baja prioridad (12), sin dependencias externas |

El **gemelo digital** ([`web/`](web/)) es un modelo Three.js del quirófano de CET-QUIR: carro junto al paciente, los tres brazos RCM, muñecas, aguja, vista del endoscopio, consola del cirujano y fantoma abdominal transparente. Dibuja exactamente lo que reporta el controlador. Sus botones no tocan el robot directamente: se convierten en comandos `MsgSend()` al supervisor, por la misma interfaz que usa la herramienta de parada de emergencia.

### Pruébalo ya

**Un solo comando (Linux, macOS o WSL):**

```bash
git clone https://github.com/ArbeyAragon/ASKLEPIOS.git
cd ASKLEPIOS
./run.sh
```

`./run.sh` instala el compilador de C si falta, compila el controlador, lo arranca y abre el gemelo digital en <http://localhost:8080/>. Ctrl-C lo detiene. Otros comandos:

| Comando | Qué hace |
|---|---|
| `./run.sh --program 2` | Arranca con la cirugía del hospital lunar (`1` = sutura en quirófano, `0` = mantener) |
| `./run.sh --port 9000` | Usa otro puerto |
| `./run.sh test` | Compilación, chequeo de colisiones de los brazos y prueba de humo (lo mismo que la CI) |
| `./run.sh qnx [aarch64le\|x86_64]` | Compilación cruzada para QNX 8.0 con `qcc` |
| `./run.sh deploy <ip-del-target>` | Compila para QNX, copia al target por SSH y lo arranca allí |
| `./run.sh estop` / `./run.sh reset` | Parada de emergencia o rearme de un controlador en marcha |
| `./run.sh stop` | Detiene el controlador |

**Otras formas:**

- **En línea, sin instalar nada:** <https://arbeyaragon.github.io/ASKLEPIOS/>. Sin un target QNX conectado, la página ejecuta un port en JavaScript de la misma ley de control (indica "BROWSER SIMULATION").
- **En un target QNX 8.0:** `./run.sh deploy <ip-del-target>`, o compílalo a mano (ver abajo), y abre `http://<ip-del-target>:8080/`. El indicador pasa a **LIVE** y cada número viene del target.

### Vídeo de demostración

▶ **YouTube:** <https://youtu.be/7tyLlTHDxmY>

[`media/video/ASKLEPIOS_demo.mp4`](media/video/ASKLEPIOS_demo.mp4) (2 min 55 s, narración en inglés): el CAD original de CET-QUIR, cómo usa el cirujano la consola, el cierre de herida paso a paso, los tiempos de IPC, la inyección de fallos, el hospital lunar y la parada de emergencia.

| | |
|---|---|
| ![Cirujano en la consola](media/screenshots/03-console.png) | ![Paso 2: atravesar ambos bordes](media/screenshots/04-wound-bite.png) |
| ![Paso 5: nudo instrumental](media/screenshots/05-wound-tie.png) | ![Herida cerrada](media/screenshots/06-wound-closed.png) |
| ![Parada segura](media/screenshots/07-safe-stop.png) | ![Hospital lunar](media/screenshots/08-lunar-hospital.png) |

## Diagramas de arquitectura

Diagramas de flujo, secuencia y estados del controlador, la tecnología QNX que usa y cómo se conecta el gemelo: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) ([English](docs/ARCHITECTURE.md)).

## Cirugías simuladas (de CET-QUIR)

| Programa | Origen | Qué ocurre |
|---|---|---|
| **3 · Cierre de herida** (predeterminado) | `web/wound.js` y `wound_task()` en `controller/src/control.c` | Una tarea simple y completa, paso a paso: tres puntos simples sobre un pad de sutura de piel. El brazo 1 (portaagujas) atraviesa ambos bordes de la herida con una aguja curva semicircular de 7 mm de radio, el brazo 3 (pinza) toma la punta y tira del hilo, luego nudo instrumental; la herida se cierra punto a punto. Los objetivos de las mordazas pasan por el mismo filtro, escalado 3:1, límite de velocidad e IK que las manos del cirujano. |
| **1 · Sutura en quirófano** | `original/cad-source/quir-quirofano.ts` y `_quir-consola.ts` (`gestoSutura`) | El gesto de sutura del cirujano, sin cambios: periodo de 8 s, embrague pulsado a 1,5 s, arco de la aguja con la mano derecha, pinza sujetando tejido con la izquierda, cámara siguiendo el campo con un barrido de 8 mm. Puntas a escala 3:1 alrededor de trocares en z = 1000 mm. Punto de sutura S = (0, −220, 910) mm. |
| **2 · Hospital lunar** | `original/cad-source` (hospital lunar ASAC, brazos CET-QUIR) | El mismo procedimiento, teleoperado desde la Tierra con un **enlace de 2,6 s en un sentido** en modo supervisado. El controlador añade una línea de retardo de 2.600 muestras y baja el límite de punta a 20 mm/s. |
| **0 · Mantener** | — | Los instrumentos mantienen la posición mientras el lazo, el watchdog y el supervisor siguen funcionando. |

## Máquina de estados de seguridad (diseño CET-QUIR §H)

```
INIT → SELFTEST → STANDBY →(power)→ READY →(presence+clutch)→ TELEOP ⇄ PAUSE
                                     any fault ─────────────────────────→ SAFE_STOP →(manual re-arm)→ STANDBY
```

| Fallo (botón de la interfaz o `asklepios_estop fault N`) | Detectado por | Resultado |
|---|---|---|
| Consola colgada (se pierde el latido) | Watchdog del supervisor a 200 Hz, tiempo límite 20 ms | SAFE_STOP, frenos cerrados. Se mide el tiempo de reacción. |
| Discrepancia de doble encoder | El lazo compara encoder del motor ÷ 20 con el encoder de salida | SAFE_STOP |
| Rotura de tendón (< 1 N) | Comprobación de tensión por célula de carga | SAFE_STOP |
| Pérdida del vídeo del endoscopio | Bandera `video_ok` del latido | PAUSE, no se reanuda hasta que vuelva el vídeo |
| Pérdida de presencia / embrague suelto | Entradas de la consola | PAUSE |
| Parada de emergencia (interfaz, barra espaciadora o proceso separado) | Supervisor | SAFE_STOP, enclavado |
| Estrés de CPU | — | 3 hilos ocupados a prioridad 8. El lazo de 1 kHz no debe notarlo. |

## Compilar y ejecutar

### En QNX 8.0 (target)

```bash
./run.sh deploy <ip-del-target>            # todo en uno: qcc + scp + arranque
```

o a mano:

```bash
source ~/qnx800/qnxsdp-env.sh             # QNX SDP 8.0 (licencia no comercial gratuita)
cd controller
make qnx                                   # aarch64le: Raspberry Pi 4/5, QEMU aarch64
make qnx ARCH=x86_64                       # target QEMU / VM x86_64
scp build/qnx-aarch64le/asklepios_* root@<target>:/tmp/
scp -r ../web root@<target>:/tmp/web
ssh root@<target> '/tmp/asklepios_rt --web /tmp/web --port 8080 --auto'
# abre http://<target>:8080/ en un navegador
ssh root@<target> '/tmp/asklepios_estop'          # proceso de parada de emergencia independiente
ssh root@<target> '/tmp/asklepios_estop reset'    # rearme manual
pidin -p asklepios_rt threads                     # ver las prioridades SCHED_FIFO
```

Consulta [`docs/TUTORIAL.md`](docs/TUTORIAL.md) (en inglés) para una guía paso a paso, incluido QEMU.

### En Linux o macOS (emulación en el host, sin QNX)

```bash
./run.sh
```

o a mano:

```bash
cd controller && make host
./build/host/asklepios_rt --web ../web --port 8080 --auto
# abre http://localhost:8080/
```

En un host, `controller/src/compat_host.c` emula las llamadas de Neutrino dentro de un proceso: Send/Receive/Reply bloqueantes, pulsos y temporizadores de pulso. Así las mismas fuentes compilan y se ejecutan, para la CI y para quien no tenga un target. La compilación en host **no es de tiempo real**, y el gemelo muestra la plataforma a la que está conectado.

## Estructura del repositorio

```
run.sh                 instalación, compilación, ejecución, pruebas, build QNX y despliegue en un comando
controller/            controlador C11 para QNX 8.0 (Apache-2.0)
  include/asklepios.h    tipos de mensaje, estados, instantánea compartida
  include/qnx_compat.h   cabeceras Neutrino reales en QNX / declaraciones de emulación en host
  src/main.c             hilos, prioridades, temporizador de pulsos, estrés de CPU
  src/supervisor.c       servidor de la máquina de estados de seguridad (name_attach)
  src/control.c          lazo de teleoperación a 1 kHz + programas quirúrgicos de CET-QUIR
  src/joints.c           servidor de articulaciones (sustituto de las placas CAN-FD, modelo de planta)
  src/kinematics.c       cinemática inversa/directa RCM, filtro Butterworth
  src/telemetry.c        servidor HTTP + WebSocket del gemelo (SHA-1/base64 integrados)
  src/compat_host.c      emulación en host de MsgSend/MsgReceive/...
 tools/asklepios_estop.c  proceso separado de parada/comandos (name_open)
tools/check-collisions.mjs  chequeo de holguras de los tres brazos durante las cirugías
tools/gen-bom.py       genera docs/BOM.md y docs/bom.csv
web/                   gemelo digital Three.js (sin paso de build; three.js r180 incluido, MIT)
docs/                  BOM.md + bom.csv, TUTORIAL.md, DESIGN_SUMMARY.md, DEVPOST.md
original/              el robot CET-QUIR: documentos de diseño (ES), FTO, lista de materiales,
                       electrónica, scripts CAD, circuitos EDA, piezas de catálogo, GIFs y vídeos
media/                 capturas, el vídeo de demostración y sus scripts de grabación
```

## Lista de materiales y fabricación

[`docs/BOM.md`](docs/BOM.md) (y [`docs/bom.csv`](docs/bom.csv) para hojas de cálculo; en inglés) lista todas las piezas del sistema completo: 3 brazos, 4 instrumentos, el endoscopio estéreo, la consola del cirujano, la electrónica de control, el carro y un banco de pruebas con fantoma y metrología. Para cada pieza indica:

- cantidad, precio unitario y subtotal;
- dónde comprarla: un enlace de búsqueda en AliExpress y una alternativa (Amazon, Digi-Key, LCSC, JLCPCB, SendCutSend, Xometry, Arducam);
- cómo fabricarla o prepararla.

También incluye una tabla de las piezas a medida con material, proceso (corte láser/chorro de agua, FDM en PA-CF/PETG, torneado, electroerosión por hilo, fabricación de PCB + SMT, colada de silicona), tolerancia y equipo, y el taller necesario.

| | US$ |
|---|---:|
| Materiales + servicios de fabricación | ≈ 5.086 |
| Presupuesto recomendado (+15 % de contingencia) | ≈ 5.848 |

Los precios son aproximados (revisados el 2026-10-19, sin envío ni aranceles). El target QNX de la lista es una Raspberry Pi 5. La lista original en español está en [`original/docs/LISTA_DE_MATERIALES.md`](original/docs/LISTA_DE_MATERIALES.md). Se regenera con `python3 tools/gen-bom.py`.

## Cifras de diseño que impone el controlador

Vienen del `DISENO.md` de CET-QUIR ([`original/docs/DISENO.md`](original/docs/DISENO.md)), resumido en inglés en [`docs/DESIGN_SUMMARY.md`](docs/DESIGN_SUMMARY.md):

- Periodo del lazo de articulaciones 1 ms. Watchdog del latido de la consola 20 ms. Objetivo de fallo a corte ≤ 50 ms.
- Escalado de movimiento 3:1 en posición y 1:1 en orientación. Butterworth de 2.º orden a 6 Hz. Velocidad de punta ≤ 50 mm/s.
- RCM: cabeceo ±45°, guiñada ±60°, inserción 0–250 mm. Muñeca ±80°. Pinza 0–60°.
- Tendones de nitinol Ø0,3 mm: pretensión 4 N, k ≈ 11 N/mm, límite software 15 N. Se declara rotura por debajo de 1 N.

## Estado y notas de honestidad

- Es un **diseño propuesto para una plataforma de investigación en banco y fantoma**. No es un dispositivo médico, nunca se ha usado en cirugías reales y no es para uso clínico (ver el aviso al principio).
- **Brazos verificados contra colisiones:** `./run.sh test` (o `node tools/check-collisions.mjs`) recorre los tres programas (1 y 2 durante 22 s, el cierre de herida de 3 puntos durante 56 s, cada 25 ms) y un barrido de ±15° del campo, con la misma geometría que dibuja el gemelo (`web/armgeom.js`). Reporta la holgura mínima entre brazos (≈ 65 mm), dentro de cada brazo (≈ 26 mm), con la viga y con los paños (≥ 20 mm), y falla ante cualquier interferencia. El controlador limita el cabeceo y la guiñada del RCM a esta envolvente verificada de ±15°; el rango mecánico es ±45° / ±60°.
- **Red:** el WebSocket del gemelo comprueba las cabeceras `Origin` y `Host` con coincidencia exacta (solo localhost, la IP del propio target o el gemelo de GitHub Pages, así que abre el gemelo por IP, no por nombre; esto también bloquea el DNS rebinding), valida el handshake y comprueba el rango de cada comando. No tiene inicio de sesión: ejecuta el target en una red de laboratorio de confianza, porque la interfaz puede rearmar el robot simulado.
- El servidor de articulaciones es un modelo físico que sustituye a las placas CAN-FD del diseño CET-QUIR. En hardware se convierte en un gestor de recursos CAN-FD, y la interfaz de mensajes no cambia.
- El controlador usa solo APIs documentadas de QNX 8.0 (IPC de Neutrino, pulsos, `timer_create`, `name_attach`/`name_open`, `ClockCycles`, hilos POSIX, `libsocket`). Los tiempos que muestra el gemelo vienen de la plataforma conectada; el gemelo siempre la nombra.
- CET-QUIR se basa en mecanismos de dominio público de patentes caducadas (por ejemplo la patente RCM de IBM US5397323) más diseños propios. La libertad de operación **no** está garantizada; ver `original/docs/FTO.md`.

## Licencias

- Software (controlador, gemelo web): **Apache-2.0** ([`LICENSE`](LICENSE)).
- Archivos de diseño de hardware en `original/`: **CERN-OHL-P-2.0**.
- Documentación y medios: **CC BY 4.0**.
- three.js (incluido en `web/vendor/`): MIT, © autores de three.js.

© 2026 Arbey Aragon Bohorquez.
