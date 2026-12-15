# CET-QUIR — documento de diseño (fuente única)

Fecha: 2026-10-19. Plataforma de investigación de cirugía mínimamente invasiva **de banco y fantoma; NO para uso clínico**. Este documento revisa punto por punto los problemas que plantea el informe técnico sobre el sistema da Vinci (`scratchpad/quir/informe.docx`, en adelante «el informe») y fija la decisión de diseño de CET-QUIR para cada uno, con números. Todo lo que no tiene fuente se marca **(E)** = estimado por nosotros; las propiedades de materiales llevan el rango habitual de hoja de datos y deben confirmarse con el lote comprado. Ejes: frente −Y, arriba +Z, z = 0 en el suelo (escena) o en la base del subensamble. Unidades en mm, N, N·m.

Sobre el da Vinci solo se afirma lo que el informe documenta con fuente; no se inventan especificaciones de Intuitive. La única cifra de referencia que usamos es el error absoluto medio **< 1 mm** del Xi tras calibración medido por Ferguson et al. (Int. J. Med. Robot. Comput. Assist. Surg., 2020, DOI 10.1002/rcs.2149), que adoptamos como meta propia, no como «especificación de da Vinci».

---

## A. Resumen de metas

| Meta de laboratorio | Valor | Cómo se mide (sección L) |
|---|---|---|
| Repetibilidad de la punta | ≤ 0,5 mm | Banco 2, 30 repeticiones a 5 posturas |
| Error absoluto de la punta | ≤ 1,0 mm | Banco 2 con cámara calibrada + reloj comparador |
| Error del centro remoto (RCM) | ≤ 0,5 mm | Banco 1, reloj comparador en trocar fijo |
| Periodo del lazo de articulación | 1 ms (1 kHz) | Telemetría CAN con marcas de tiempo |
| Latencia consola → punta (sin vídeo) | ≤ 30 ms **(E)** | Banco 4, LED + cámara 120 fps |
| Latencia de vídeo cámara → visor | ≤ 60 ms **(E)** | Banco 4 |
| Fuerza máxima en el tendón | 15 N (límite por software), 20 N (mecánico) | Célula de carga del eda-quir-tendon |
| Fuerza de agarre en la punta de la pinza | 2–3 N | Banco 3 |
| Tiempo de parada segura (corte de potencia) | ≤ 50 ms | Banco 5 |

---

## B. Los 15 problemas del informe y la decisión de CET-QUIR

El informe no numera sus problemas; los agrupamos en quince, con la sección del informe de la que salen.

### 1. No hay hoja de especificaciones pública del da Vinci (resumen ejecutivo; «datos que permanecen no públicos»)
**Problema.** No se conocen carga útil, alcance, reducciones, motores, resolución de encoders, frecuencia del servo ni latencia de Xi/5. No se puede «reproducir» nada.
**Decisión.** Diseño limpio con prestaciones propias y verificables (tabla A). No se usa ninguna cifra de Intuitive como requisito; se fijan metas de laboratorio y se demuestran con metrología propia. Cada decisión de este documento tiene su número y su método de ensayo.

### 2. Cinemática alrededor de un punto fijo en el trocar (RCM) (sección «Brazos, grados de libertad»)
**Problema.** Los movimientos laparoscópicos deben pivotar en la pared abdominal; un RCM por software exige mucha exactitud en toda la cadena y está protegido por patentes recientes (ver `FTO.md`).
**Decisión.** **RCM mecánico por doble paralelogramo** (Taylor et al., IBM, US5397323, prioridad 1992, expirada; ver `FTO.md`). El pivote virtual existe por geometría, no por software: aunque falle el control, el eje del instrumento sigue pasando por el trocar.
Geometría (en el plano del paralelogramo, x hacia el paciente, z arriba; origen en el eje de cabeceo del hombro):
- Eje de cabeceo (pitch) **P** en (0, 0), motor gimbal GM5208 + reductor cicloidal 1:20.
- Paralelogramo 1: barras de **250 mm** entre centros, separación entre barras **60 mm**, pivotes en P y en Q = (250, 0) (posición de reposo con la barra horizontal).
- Paralelogramo 2: comparte la barra vertical en Q (altura 60 mm) y lleva el carro de inserción inclinado **30°** respecto de la vertical en reposo; sus barras también miden **250 mm**.
- El carro de inserción prolonga la barra distal del paralelogramo 2; el **RCM queda a 250 mm del extremo del paralelogramo**, sobre la recta que une P con el extremo distal: por construcción del doble paralelogramo esa recta pasa siempre por un punto fijo, el RCM, situado en **R = (500·cos 30°, −500·sin 30°) ≈ (433, −250)** respecto de P en reposo.
- Alcance angular: cabeceo ±45° alrededor del trocar; guiñada (yaw) del RCM ±60° por el segundo motor gimbal, cuyo eje pasa por R y es perpendicular al plano del paralelogramo.
- Error de RCM esperado: holgura de los 8 pivotes (rodamientos 686ZZ con pretensión axial, juego radial ≤ 0,01 mm cada uno) + error de longitud de barras (corte láser ±0,1 mm, pero las cuatro barras se cortan en la misma pasada y se taladran en un útil común) → desplazamiento del punto fijo **≤ 0,3 mm (E)** en todo el recorrido; se ajusta con dos pivotes excéntricos de calibración y se mide en el banco 1.

### 3. Actuadores y reducción (sección «Actuadores y transmisiones»)
**Problema.** Se necesita par con baja inercia y bajo juego; las reductoras armónicas o cicloidales comerciales son caras; los pasos a paso en lazo abierto pierden pasos.
**Decisión.**
| Eje | Motor | Reducción | Par en la articulación | Encoder | Por qué |
|---|---|---|---|---|---|
| Hombro (giro vertical) | GM5208-24 gimbal | cicloidal impreso 1:20 | 0,5 N·m × 20 × 0,85 ≈ **8,5 N·m** pico | AS5048A en el motor y AS5048A en la salida | El brazo pesa ≈ 4 kg; no soporta momento de vuelco en reposo gracias al freno de muelle |
| Cabeceo RCM | GM5208-24 | cicloidal 1:20 | 8,5 N·m pico | doble (motor + salida) | Demanda estática ≈ 4,5 N·m (2,5 kg distales a 180 mm) reducida a ≈ 2 N·m con el resorte de compensación de 60 N a 35 mm |
| Guiñada RCM | GM5208-24 | cicloidal 1:20 | 8,5 N·m pico | doble | Demanda ≈ 3 N·m |
| Inserción | NEMA17 1,7 A, 0,4 N·m, en lazo cerrado | polea GT2 20T (r = 6,37 mm) sobre guía MGN12H de 300 mm, carrera **250 mm** | fuerza 0,4/0,00637 ≈ **60 N** | AS5048A en la polea (lazo cerrado: detecta pérdida de paso) | 1/16 de micropaso = 0,0125 mm |
| Roll del instrumento | GM4108 directo | 1:1 | 0,1 N·m | AS5048A | sin juego |
| Tendones (×4) | GM2804 directo | tambor Ø10 (r = 5) | 0,1 N·m / 0,005 = **20 N** pico, 12 N continuos | AS5048A | 14 bits → 0,38 mrad → 0,002 mm de tendón |

Reductor cicloidal impreso en PA-CF: disco cicloidal con 19 lóbulos contra 20 pasadores de acero Ø4 (relación 1:20), excéntrica sobre rodamiento 6701, salida por 6 pasadores Ø5 con casquillos de bronce. Juego medido en reductores similares ≈ 0,1–0,2° **(E)**; por eso el encoder va también en la salida y el control cierra el lazo sobre la articulación.

### 4. Transmisión remota por tendones: histéresis, elasticidad, fluencia (sección «Actuadores y transmisiones»)
**Problema.** Los tendones sitúan los motores lejos de la punta pero introducen elasticidad, fricción y dependencia de la pretensión.
**Decisión.** 4 tendones de **alambre de nitinol superelástico Ø0,3 mm** en vainas PTFE Ø0,5/Ø0,9, tambores Ø10 en la carcasa del instrumento, en pares antagonistas con medida de tensión.
Números del tendón (propiedades típicas de hoja de datos de NiTi superelástico, Af < 20 °C; confirmar con el lote):
- Sección A = π·0,15² = **0,0707 mm²**.
- Tensión de meseta de carga 400–550 MPa → fuerza de entrada en meseta ≈ **28–39 N**; rotura (≈ 1 200 MPa) ≈ **85 N**.
- **Fuerza máxima de trabajo 15 N** (212 MPa, 40 % de la meseta: el alambre trabaja en el tramo elástico austenítico, lineal y sin histéresis de transformación). Límite mecánico del motor 20 N.
- **Pretensión 4 N** por tendón (57 MPa); los pares antagonistas se mantienen con suma de tensiones ≈ 8 N en reposo.
- Módulo austenítico E ≈ 60–75 GPa → rigidez del tendón de 450 mm: k = EA/L = 70 000 × 0,0707 / 450 ≈ **11 N/mm**. Elongación a 15 N: **1,36 mm**; a 3 N de carga típica: 0,27 mm. Es tres veces más elástico que un cable de acero del mismo diámetro: por eso cada canal lleva célula de carga y la tensión medida entra en la compensación cinemática (ver problema 6).
- Radio mínimo de curvatura: deformación por flexión ε = d/(2R). Tambor Ø10 (R = 5) → 3 %; rodillos de la muñeca R = 3,5 → 4,3 %; ambos dentro del rango superelástico recuperable (6–8 %). Prohibido R < 2,5 mm (6 %). Meta de vida: **≥ 100 000 ciclos** de flexión a 4,3 % verificados en el banco 3; se sustituye el instrumento al 50 % de la vida demostrada.
- Fluencia: el NiTi superelástico presenta deriva de la meseta en los primeros ciclos; se hace un **rodaje de 200 ciclos a 10 N** antes de calibrar.
- Fijación: lazo con casquillo de cobre engastado (crimp Ø1,0) y tornillo prisionero en el tambor; prohibido soldar el nitinol.

### 5. Materiales y fabricación sin taller industrial (sección «Materiales, EndoWrist y fabricación»)
**Problema.** No se conocen aleaciones ni tolerancias de los instrumentos comerciales; mecanizar todo externamente es caro.
**Decisión.** Materiales propios según función:
| Pieza | Material y proceso | Tolerancia objetivo |
|---|---|---|
| Barras del paralelogramo, placas de la columna, bancada del carro | aluminio 5083/6061 **5 mm, corte láser** (o CNC si el proveedor láser no corta aluminio); taladros de pivote escariados a H7 en útil común | ±0,1 mm corte; ±0,02 mm en escariado |
| Carcasas de motores, cubiertas, soportes de electrónica | **PETG impreso** (0,2 mm de capa, 4 perímetros) | ±0,2 mm |
| Discos cicloidales, carro de inserción, bastidor del instrumento, piezas de la consola con carga | **PA-CF impreso** (nailon con fibra de carbono, secado a 80 °C antes de imprimir) | ±0,15 mm; taladros repasados con escariador |
| Tubo del instrumento | acero inox 304/316L Ø8 × 0,5 × 350 mm, tubo comercial | Ø ±0,05 |
| Tambores, pasadores de la muñeca, ejes | **torneado** en inox 303/316L y latón; tambor Ø10 h7 | ±0,02 |
| Mordazas y eslabones de la muñeca | inox 316L corte por hilo/láser 1,5 mm o impresión metálica (SLM) si hay acceso; alternativa de laboratorio: PA-CF para prototipo de cinemática | ±0,05 |
| Fantoma | silicona Shore 10 y PETG | — |
No se afirma biocompatibilidad: la plataforma no toca pacientes. 316L y PEEK se eligen por compatibilidad con autoclave (134 °C) para el **futuro**, pero la esterilización no se valida en esta fase.

### 6. La «precisión» no es un número: resolución, repetibilidad, error absoluto, error de RCM (sección «Precisión, repetibilidad…»)
**Problema.** Hay que separar la cadena resolución → repetibilidad → error absoluto → dinámica → latencia → RCM y medir cada eslabón.
**Decisión. Presupuesto de error de la punta** con instrumento de 350 mm, inserción de 150 mm desde el RCM (brazo de palanca angular L = 150 mm hasta la punta) y muñeca con mordazas de 12 mm:

| Fuente | Valor angular / lineal | Error en la punta (mm) |
|---|---|---|
| Resolución encoder de salida AS5048A (14 bits, 0,38 mrad) en cabeceo y guiñada | 0,38 mrad × 150 | 0,06 cada eje |
| Juego residual del cicloidal no compensado (lazo cerrado en la salida) | 0,3 mrad | 0,05 |
| Flexión del paralelogramo bajo 5 N en la punta (barras Al 5 × 25, EI alto; carro PA-CF) | **(E)** | 0,15 |
| Hombro: holgura del rodamiento 6806 + resolución | 0,5 mrad × 300 | 0,15 |
| Deriva del RCM (problema 2) | — | 0,30 |
| Inserción: micropaso + correa GT2 (pretensada, lazo cerrado) | — | 0,10 |
| Roll: 0,38 mrad × excentricidad 1 mm de la punta | — | ≈ 0 |
| Muñeca por elasticidad del tendón a 3 N: 0,27 mm / r_rodillo 2,5 mm = 0,108 rad × 12 mm = 1,3 mm **sin** compensar; con la tensión medida y compensación (residuo 15 %) | 0,016 rad × 12 | 0,20 |
| Residuo de calibración cinemática (identificación de 12 parámetros con la cámara) | — | 0,20 |
| **Suma cuadrática (RSS)** | | **≈ 0,53 mm** |
| **Suma lineal (caso peor)** | | 1,27 mm |

Conclusión: la meta de ≤ 1 mm se cumple en RSS con margen de casi 2×; el caso peor exige que la deriva del RCM y la muñeca se compensen. **Sin la medida de tensión del tendón la muñeca sola consume todo el presupuesto**: la célula de carga del eda-quir-tendon no es opcional. Repetibilidad esperada (solo términos aleatorios: resolución, juego, ruido) ≈ 0,2 mm **(E)**, meta ≤ 0,5 mm.

### 7. Latencia y lazo de control: «1 kHz no es 1 ms de latencia» (sección «Precisión…» y «Control en tiempo real»)
**Problema.** La latencia extremo a extremo suma muestreo del mando, cinemática, bus, drive, motor, filtro, vídeo y pantalla; hay que medirla, no inferirla.
**Decisión.** Arquitectura distribuida: cada articulación cierra corriente (20 kHz) y posición (1 kHz) en su propia placa STM32G474 (`eda-ctrl-inversor-foc` para los GM5208/GM4108; `eda-quir-tendon` para los 4 GM2804). El computador de la consola (PC x86 Linux PREEMPT_RT) muestrea los mandos a 1 kHz, aplica escalado y filtro, resuelve la cinemática inversa y envía consignas de posición por **CAN-FD a 2 Mbit/s** cada 1 ms (trama de 8 ejes = 64 bytes).
Presupuesto de latencia **(E)**: mando 1 ms + filtro 6 Hz (retardo de grupo ≈ 25 ms a baja frecuencia, aceptado) + cinemática 0,2 ms + CAN 0,1 ms + lazo de articulación 1 ms + respuesta mecánica (ancho de banda 10 Hz → 16 ms) ≈ 45 ms de orden a movimiento, de los que ≈ 30 ms son de control (meta tabla A) y el resto es dinámica. Vídeo: OV9281 60 fps (16,7 ms) + USB + composición estéreo + pantalla 60 Hz ≈ 50–60 ms. Todo se mide en el banco 4 y se publica con jitter (desviación típica del periodo del lazo, meta ≤ 50 µs).

### 8. Sensores: encoders, potenciómetros de verificación y fuerza (sección «Sensores y realimentación»)
**Problema.** Hace falta redundancia para detectar pérdida de encoder y una medida de fuerza fiable; los sensores de fuerza de da Vinci 5 no son públicos.
**Decisión.** Encoder magnético AS5048A (14 bits, SPI) en todos los ejes; en los tres ejes del brazo, **doble encoder** (motor + salida) cuya coherencia (ratio 20:1 ± juego) vigila el supervisor. Fin de carrera óptico en la inserción. Tensión de cada tendón por **célula de carga de 1 kg + HX711 a 80 SPS** montada bajo la polea loca de reenvío de cada canal; es medida de tensión del tendón, no de fuerza en la punta: no se afirma realimentación háptica de fuerza. En esta fase la consola no devuelve fuerza; solo se muestra la tensión en pantalla y se limita a 15 N.

### 9. Visión estéreo (sección «Sensores y realimentación», visión)
**Problema.** Visión estéreo sincronizada, de baja latencia y con poco diámetro.
**Decisión.** Endoscopio estéreo propio Ø10 mm: dos módulos **OV9281 (1 MP, global shutter, monocromo)** de 1280 × 800 a 60 fps con lentes M7 de distancia focal 3,5 mm (campo ≈ 70°), **separación entre ejes ópticos 4,5 mm**, dos LED blancos de 1 W en el extremo con guía de luz; tubo inox Ø10 × 0,5 × 350 mm. Disparo síncrono por la señal FSIN compartida (error de sincronía < 100 µs). Alternativa cromática: OV5647 con shutter rodante, descartada por la latencia y el desgarro de imagen. Sin muñeca en la cámara: 4 GDL del brazo (hombro, cabeceo, guiñada, inserción; el roll se hace por software girando la imagen).

### 10. Control en tiempo real separado del software de alto nivel (sección «Control en tiempo real e interfaces software»)
**Problema.** ROS 2 no debe ser el único mecanismo de parada segura ni de límites críticos.
**Decisión.** Tres capas: (a) firmware de articulación (STM32, lazo 1 kHz, límites de posición/velocidad/corriente grabados en flash, watchdog de 20 ms sobre las consignas CAN → hold); (b) PC de consola PREEMPT_RT con el proceso de teleoperación en C++ aislado en un núcleo (SCHED_FIFO), ROS 2 solo para registro, visión y visualización; (c) **supervisor de seguridad independiente** (`eda-quir-supervisor`, sección H), que no depende de (a) ni de (b).

### 11. Energía: bus de motores, lógica separada, estado seguro (sección «Energía y gestión térmica»)
**Problema.** No hay datos públicos; hay que diseñar la energía de forma trazable.
**Decisión.** Fuente AC/DC aislada 48 V 10 A (480 W) para el bus de motores del carro; 24 V 5 A para lógica, sensores y frenos; 12 V para cámara y LED. Consumo estimado **(E)**: 3 brazos × (3 gimbal × 15 W + NEMA17 10 W + roll 3 W) + 2 instrumentos × 4 × 3 W ≈ 200 W en movimiento, 60 W en reposo. El supervisor corta el bus de 48 V por **dos canales en serie** (relé 30 A + MOSFET con driver aislado); los frenos de muelle (normalmente cerrados, 24 V para abrir) caen al cortar la lógica, así que **sin energía el brazo no cae**. Sensores NTC en cada motor gimbal y en la fuente; límite 70 °C en bobinado.

### 12. Peligros: movimiento no comandado, pérdida de comunicaciones, exceso de fuerza (tabla de peligros del informe)
**Decisión.** Límites redundantes: cada firmware limita velocidad de la punta (calculada localmente) a **50 mm/s** y par al 60 % del pico; el supervisor comprueba plausibilidad doble-encoder y timeout CAN de 20 ms; la consola exige **presencia** (IR en el visor) y **embrague** (pedal) para mover. Exceso de fuerza en el trocar: el RCM es mecánico y el fantoma lleva trocares sobre células de carga de 5 kg (banco 1) para medir la fuerza lateral residual (meta < 2 N). Colisiones entre brazos: envoltura de trabajo por software + distancia mínima de 40 mm entre carcasas a lo largo de la trayectoria simulada en CETCAD (`quir-quirofano`).

### 13. Tendón o herramienta rotos; vida a fatiga (tabla de peligros; MAUDE)
**Decisión.** Contador de ciclos por instrumento en la EEPROM de la placa de instrumento (ID por 1-Wire en la interfaz de cambio rápido); retirada al 50 % de la vida demostrada; vainas PTFE retienen el alambre roto dentro del tubo; detección de rotura por caída de tensión < 1 N con el motor en movimiento → parada segura. Ensayo de fatiga en banco 3 antes de usar cualquier lote nuevo de nitinol.

### 14. Pérdida o latencia excesiva de visión (tabla de peligros)
**Decisión.** Cada cuadro de vídeo lleva número de secuencia y marca de tiempo; si el visor no recibe cuadro nuevo en 100 ms, o la latencia medida supera 150 ms, el PC congela la teleoperación (estado PAUSA) y el supervisor recibe la señal «vídeo OK» por una línea discreta que, al caer, impide salir de PAUSA.

### 15. Patentes, marcas y diseño limpio; regulación y coste (secciones «Patentes y diseño limpio», «Regulación», «Presupuesto»)
**Decisión.** Diseño limpio documentado: cada mecanismo cita su procedencia (dominio público por patente expirada, literatura o diseño propio) en `FTO.md`; no se usa el nombre «da Vinci» ni «EndoWrist» para describir piezas propias; la interfaz de instrumento es propia (engrane cuadrado + bayoneta), no la de 4 discos de Intuitive. Regulación: no aplica a una plataforma de banco; se adopta de todas formas la trazabilidad requisito → riesgo → control → ensayo (este documento + `README.md`) para que una futura fase pueda apoyarse en ISO 14971 e IEC 80601-2-77. Coste: el informe estima 0,41–0,99 M€ para un prototipo serio con mecanizado externo; CET-QUIR es deliberadamente una plataforma de laboratorio con piezas de AliExpress e impresión 3D cuyo coste de materiales está en `LISTA_DE_MATERIALES.md` (≈ 6 000 US$ con reserva, precios sin verificar), lo que la sitúa en la categoría «demostración universitaria» del informe, no en la de prototipo preclínico.

---

## C. Arquitectura

```
                 CONSOLA (a 2,5 m)                                CARRO DEL PACIENTE
 ┌──────────────────────────────────────┐          ┌──────────────────────────────────────────┐
 │ Mando izq ─┐                          │          │  Brazo 1 (instr.)  Brazo 2 (cámara)  Brazo 3 (instr.)
 │ Mando der ─┤ encoders ──┐             │  CAN-FD  │   ┌─────────┐      ┌─────────┐      ┌─────────┐
 │ Pedales ───┤            ├─ PC x86     │◄────────►│   │ 3× FOC  │      │ 3× FOC  │      │ 3× FOC  │
 │ Presencia ─┘            │ PREEMPT_RT  │  2 Mb/s  │   │ 1× NEMA │      │ 1× NEMA │      │ 1× NEMA │
 │                         │ teleop 1kHz │          │   │ 1× roll │      │ cámara  │      │ 1× roll │
 │ Visor estéreo 2×5,5" ◄──┤ visión/ROS2 │◄─USB3────│   │ tendón  │      └─────────┘      │ tendón  │
 │                         │             │  vídeo   │   └─────────┘                       └─────────┘
 │ Latido 20 ms ───────────┼─────────────┼──────────►  SUPERVISOR (eda-quir-supervisor)
 │ Seta de emergencia ─────┼─────────────┼──────────►   canal A (STM32G0) ─┐ en serie: corte 48 V
 └──────────────────────────────────────┘          │   canal B (lógica discreta + WDT) ─┘ + frenos
                                                   │   Fuente 48 V 10 A │ 24 V 5 A │ 12 V 3 A
                                                   └──────────────────────────────────────────┘
```

Flujo de control: mandos (1 kHz) → escalado 3:1 y filtro → cinemática inversa del brazo (DH, sección E) → consignas de 8 ejes por brazo por CAN → lazo de posición/corriente en cada placa → telemetría de vuelta (posición, corriente, tensión de tendón, temperatura) → registro y visualización. El supervisor observa el latido de la consola, la presencia, la seta, la coherencia doble-encoder y el «vídeo OK» y gobierna la potencia (sección H).

---

## D. Subensambles y ejemplos de la plataforma que los cubren

| Subensamble | Contenido | Ejemplo CETCAD |
|---|---|---|
| Brazo con RCM | Columna 1 100 mm, hombro, doble paralelogramo 250/250, carro de inserción MGN12 300 mm, roll GM4108, resorte de compensación, frenos, cubiertas PETG | `quir-brazo-rcm` (CAD, pasos y simulación del pivote fijo) |
| Instrumento Ø8 × 350 | Tubo inox, muñeca de rodillo 2 GDL, pinza de 2 mordazas, 4 tendones de nitinol en vainas PTFE, carcasa con 4 tambores Ø10, interfaz de cambio rápido (placa con 4 discos de engrane cuadrado + bayoneta y pestillo) | `quir-instrumento` |
| Consola | 2 mandos maestros (3 ejes de posición con paralelogramo contrapesado + cardán de 3 ejes + pinza con resorte y encoder), visor estéreo (2 × 5,5" + lentes), 3 pedales, sensor IR de presencia, reposabrazos | `quir-consola` |
| Cámara estéreo | Tubo Ø10 × 350, 2 × OV9281, 2 LED 1 W, carcasa con conector, brazo de 4 GDL (sin muñeca) | `quir-camara` |
| Quirófano simulado | Mesa, fantoma con abdomen y 3 trocares, carro con los 3 brazos, consola a 2,5 m, torre de vídeo, lámpara; animación de teleoperación con sutura simulada | `quir-quirofano` |
| Placa de articulación FOC (×15: 3 gimbal + roll por brazo instrumental, 3 por el de cámara; el NEMA17 se mueve desde la misma familia con firmware paso a paso) | STM32G474 + DRV8353RS, AS5048A, CAN | `eda-ctrl-inversor-foc` (ya existente; `docs/electronica/CTRL_INVERSOR_FOC.md`) |
| Placa de tendones (×2, una por instrumento) | STM32G474, 4 × DRV8313, 4 × AS5048A por SPI, 4 × HX711 + célula de carga 1 kg, CAN, 1-Wire del instrumento | `eda-quir-tendon` |
| Supervisor de seguridad | STM32G0 + lógica discreta, dos canales de corte (relé + MOSFET), watchdog de consola, presencia, seta, salida de frenos, registro de eventos | `eda-quir-supervisor` |

---

## E. Cinemática del brazo instrumental (Denavit–Hartenberg)

Base del brazo en la columna del carro (z = 0 en la base del subensamble). Convención DH estándar (a, α, d, θ). Longitudes en mm.

| i | Articulación | θᵢ | dᵢ | aᵢ | αᵢ | Rango |
|---|---|---|---|---|---|---|
| 1 | Hombro, giro vertical | q₁ | 1 100 | 350 | 0 | ±90° |
| 2 | Cabeceo del RCM (eje horizontal en P) | q₂ − 30° | 0 | 0 | −90° | ±45° |
| 3 | Guiñada del RCM (eje por R, ⊥ plano del paralelogramo) | q₃ | 500 (P→R a lo largo del eje de inserción en reposo) | 0 | +90° | ±60° |
| 4 | Inserción (prismática, a lo largo del eje del instrumento) | 0 | q₄ | 0 | 0 | 0–250 |
| 5 | Roll del instrumento | q₅ | 0 | 0 | 0 | ±180° |
| 6 | Muñeca, cabeceo | q₆ | 0 | 9 (paso del rodillo) | −90° | ±80° |
| 7 | Muñeca, guiñada | q₇ | 0 | 9 | +90° | ±80° |
| 8 | Pinza (apertura, no es GDL de pose) | q₈ | — | mordaza 12 | — | 0–60° |

Notas: las articulaciones 2 y 3 son las del doble paralelogramo; su efecto sobre el instrumento es exactamente el de dos rotaciones concurrentes en R, por lo que la tabla trata el mecanismo como una muñeca esférica virtual en el RCM (la cinemática interna del paralelogramo solo importa para colisiones, y la calcula el CAD). Convención de la inserción: **q₄ = 0 ⇔ punta en el RCM; q₄ ∈ [0, 150] dentro del paciente**; los 100 mm restantes de carrera son de extracción para el cambio de instrumento.

Cinemática inversa: dada la pose deseada de la punta (p, R_d) en el marco de la cámara, la posición p respecto de R fija q₂, q₃ (dirección del eje del instrumento, por coordenadas esféricas) y q₄ (distancia); la orientación R_d fija q₅, q₆, q₇ como ángulos de Euler Z-Y-Z truncados (roll–cabeceo–guiñada de la muñeca), con q₆, q₇ saturados a ±80°. El hombro q₁ no interviene en la teleoperación (se posiciona al colocar el brazo y se bloquea con freno).

---

## F. Instrumento: muñeca de rodillo y pinza

- Tubo inox Ø8 × 0,5, longitud útil 350 mm; dentro, 4 vainas PTFE Ø0,9 pegadas en un separador impreso cada 50 mm.
- Muñeca de rodillo propia: dos eslabones con superficies cilíndricas R = 3,5 mm que ruedan una sobre otra guiadas por pasadores Ø1 en ranuras (sin eje central: deja paso a los tendones), uno para cabeceo y otro, girado 90°, para guiñada; paso entre centros 9 mm. Los tendones de cabeceo pasan por los puntos de rodadura de la guiñada, lo que reduce el acoplamiento (residuo compensado por software).
- Pinza: dos mordazas de 12 mm pivotadas en un pasador Ø1,5, cada una movida por un tendón (apertura por el tendón antagonista). Brazo de palanca 2 mm → con 15 N en el tendón, **fuerza en la punta ≈ 15 × 2/12 = 2,5 N**; fuerza máxima de agarre en el banco 3 (meta 2–3 N).
- Carcasa del instrumento (PA-CF, 60 × 50 × 40 mm): 4 tambores Ø10 torneados sobre ejes Ø4 con rodamientos 684ZZ; tope de pretensión por tornillo M3; placa de interfaz con 4 discos de **engrane cuadrado 6 × 6 mm** que encajan en los ejes de los GM2804 del carro, **bayoneta Ø40** con tres pestañas y **pestillo** de resorte; EEPROM 1-Wire para identificación y contador de ciclos.
- Masa del instrumento ≈ 180 g **(E)**.

---

## G. Consola: escalado y filtro

- Cada mando maestro: 3 ejes de posición (giro de base, paralelogramo contrapesado con dos barras de 180 mm y contrapeso de 250 g) con encoders AS5048A, cardán de 3 ejes de orientación con AS5048A, pinza de dedos con resorte de retorno (0,5 N·cm) y encoder. Espacio de trabajo del mando ≈ 200 × 200 × 150 mm; con escalado **3:1**, el espacio útil de la punta ≈ 67 × 67 × 50 mm, suficiente para el fantoma.
- Escalado de posición 3:1; la orientación no se escala (1:1).
- Filtro: Butterworth de 2.º orden a **6 Hz** sobre la posición del mando (suprime temblor de 8–12 Hz; retardo de grupo ≈ 25 ms a baja frecuencia), seguido de una zona muerta de 0,2 mm en el mando (0,07 mm en la punta) y limitador de velocidad a 50 mm/s en la punta.
- Embrague (pedal 1): desacopla el mando para recolocarlo sin mover el instrumento; al soltar, se restablece solo la relación de posición (la orientación se vuelve a enlazar cuando el error angular es < 5°; procedimiento propio, ver `FTO.md` sobre US6364888, expirada).
- Pedal 2: mueve la cámara con ambos mandos; pedal 3: «electro» simulado (solo LED y sonido).
- Presencia: sensor IR reflexivo en el visor; sin presencia → PAUSA en 100 ms.
- Visor: dos pantallas 5,5" 1920 × 1080 (se usa 1280 × 800 escalado) con lentes de 50 mm a 65 mm de distancia interpupilar ajustable ±5 mm.

---

## H. Seguridad: dos canales y máquina de estados

Dos canales de corte en serie sobre el bus de 48 V y sobre la alimentación de 24 V de los frenos:
- **Canal A**: STM32G0 del supervisor; lee latido CAN de la consola (20 ms), presencia, seta (dos contactos NC), «vídeo OK», temperatura y coherencia doble-encoder (recibida de las placas por CAN); gobierna el relé de 30 A.
- **Canal B**: lógica discreta sin microcontrolador: temporizador watchdog (TPL5010 o 555) rearmado por el latido físico del PC (pulso GPIO), seta en serie, y driver aislado del MOSFET de potencia. Si el canal A se cuelga, el canal B corta igual.
- Prueba cruzada al arrancar: cada canal abre y el otro comprueba que la tensión del bus cae (< 2 s).

Estados: `INICIO` → `AUTOCOMPROBACIÓN` (prueba de canales, encoders, frenos) → `ESPERA` (potencia cortada, frenos cerrados) → `LISTO` (potencia, frenos abiertos, sin movimiento; requiere seta liberada y vídeo OK) → `TELEOPERACIÓN` (requiere presencia + embrague) → `PAUSA` (pierde presencia/embrague/vídeo: hold activo, sigue con potencia) → `PARADA SEGURA` (cualquier fallo: corte de 48 V, frenos cerrados; rearme manual) → `MANTENIMIENTO` (brazos a mano con frenos abiertos, consola bloqueada). Tiempo de reacción fallo → corte ≤ 50 ms (banco 5). Regla: **cualquier fallo o duda → freno/corte**.

---

## I. Esterilidad (solo diseño preparatorio)

Plataforma de banco: no se esteriliza. Pero la arquitectura separa ya el campo: el instrumento es **desmontable** sin herramientas (bayoneta + pestillo), de inox y PEEK/PA (previsto para autoclave en el futuro); la **carcasa de motores de tendón queda fuera del campo estéril** y se cubre con una funda de polietileno con una placa adaptadora estéril que transmite el giro a los 4 discos; el supervisor y el cableado van bajo el carro. No se valida ni se afirma esterilización ni limpieza.

---

## J. Fabricación: resumen de procesos

| Proceso | Piezas | Cantidad total (3 brazos + 4 instrumentos + consola) |
|---|---|---|
| Impresión PETG | carcasas, cubiertas, soportes, fantoma rígido | ≈ 6 kg |
| Impresión PA-CF | discos cicloidales (9), carros, bastidores de instrumento, mandos | ≈ 2,5 kg |
| Corte láser aluminio 5 mm | 12 barras de paralelogramo, 6 placas de columna, 3 bancadas, placas de consola | ≈ 1,2 m² |
| Torneado | 16 tambores Ø10, 8 pasadores de muñeca, 3 ejes de hombro, 6 excéntricas | — |
| Corte por hilo/láser inox 1,5 mm | 8 mordazas, 16 eslabones de muñeca | — |

---

## K. Orden de desarrollo (del informe: primero cinemática y RCM, después lazo bilateral y visión, al final instrumentos)

1. Un brazo sin instrumento → banco 1 (RCM) y banco 2 (punta con varilla rígida).
2. Placa `eda-quir-tendon` + instrumento → banco 3 (tendones, fuerza, fatiga).
3. Supervisor → banco 5; sin supervisor no hay teleoperación.
4. Consola con un mando → lazo cerrado con un brazo → banco 4 (latencia).
5. Cámara estéreo y visor.
6. Tres brazos en el carro, fantoma, sutura simulada.

---

## L. Validación de laboratorio: bancos de ensayo

| Banco | Qué mide | Montaje | Instrumento | Criterio |
|---|---|---|---|---|
| 1 RCM | Desplazamiento del punto fijo | Trocar rígido en soporte con 2 relojes comparadores ortogonales (0,01 mm) tocando una varilla Ø8 que sustituye al instrumento; barrido ±45° cabeceo, ±60° guiñada, 5 inserciones | 2 relojes comparadores + célula 5 kg bajo el trocar | ≤ 0,5 mm; fuerza lateral < 2 N |
| 2 Punta | Error absoluto y repetibilidad | Varilla con esfera Ø3 en la punta; 2 cámaras OV9281 calibradas (tablero 5 mm, campo 80 mm → ≈ 0,06 mm/px, subpíxel ≈ 0,02 mm) + reloj comparador en 3 ejes para 5 posturas de referencia; 30 repeticiones | cámaras + reloj | ≤ 1,0 mm abs, ≤ 0,5 mm rep |
| 3 Tendón | Fuerza, elongación, fatiga, agarre | Instrumento en mordaza, célula de carga 5 kg en la punta; ciclos de flexión de ±80° a 1 Hz | célula + contador | 15 N sin deriva; ≥ 10⁵ ciclos; agarre 2–3 N |
| 4 Latencia | Consola → punta y vídeo | LED se enciende al cruzar umbral del mando; cámara 120 fps ve LED y punta; segundo LED en el visor | cámara 120 fps | ≤ 30 ms control (E), ≤ 60 ms vídeo (E) |
| 5 Seguridad | Tiempo de corte, canales | Inyección de fallos: cortar latido, soltar presencia, pulsar seta, desconectar encoder, forzar incoherencia | osciloscopio en bus 48 V | ≤ 50 ms; ambos canales cortan de forma independiente |
| 6 Rigidez | Flexión bajo carga | Pesas de 1–5 N en la punta en 3 direcciones | reloj comparador | ≤ 0,15 mm/5 N en el brazo |

---

## M. Documentos relacionados

`FTO.md` (patentes y licencias), `LISTA_DE_MATERIALES.md` (BOM y precios), `README.md` (índice y regeneración), `docs/electronica/CTRL_INVERSOR_FOC.md` (placa de articulación), y los documentos de `eda-quir-tendon` y `eda-quir-supervisor` cuando el coordinador los integre.
