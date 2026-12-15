# Supervisor de seguridad del robot quirúrgico (CET-QUIR)

Ejemplo de la plataforma `eda-quir-supervisor` (módulo de electrónica,
`src/eda/examples/eda-quir-supervisor.ts`). Circuito de control propio del
robot quirúrgico CET-QUIR (`docs/robot-quirurgico/`): el supervisor
independiente que decide si los tres brazos pueden tener los 24 V de potencia
y que aplica los frenos ante cualquier fallo. Plataforma de investigación, no
de uso clínico: la arquitectura (dos canales, lógica a prueba de fallo,
diagnóstico de los interruptores) sigue el espíritu de las paradas de
categoría 3 de ISO 13849, pero no se ha certificado nada. Todavía no tiene
videotutorial.

Todos los números de este documento salen de la simulación sin interfaz
(build del ejemplo con esbuild, ERC, DRC, simulación y lectura de las sondas),
no de estimaciones.

---

## Qué hace

- **Entrada**: 24 V del carro por XT30 (50 mΩ), 100 µF/50 V y divisor
  100 k / 10 k de medida (24 V → 2,18 V en PA0; ventana del programa 1,6 – 2,7 V
  = 17,6 – 29,7 V). Módulo LM2596 a 5 V (comparador y CAN) y AMS1117-3.3.
- **Dos interruptores de alto lado en serie**: Q1 y Q2 IRF9540 (TO-220,
  117 mΩ) con 10 kΩ puerta-fuente, zener de 12 V y un MMBT2222A que lleva la
  puerta a masa por 4,7 kΩ (≈ 2,5 mA). Dos divisores 100 k / 10 k devuelven
  VMID (tras Q1) y VBRAZOS (tras Q2) al supervisor: diagnóstico de que cada
  canal cierra y abre.
- **Canal 1 — STM32G431KB** (LQFP-32, nuevo componente
  `mcu-stm32g431-supervisor` con el programa `supervisor`): captura del pulso
  de la consola (PA3, 100 Hz; máximo 15 ms entre flancos), cadena de la seta
  (PA4), presencia del cirujano (PA5), 24 V (PA0), realimentaciones (PA1,
  PA2), rearme (PA6); salidas EN1 (PA8), frenos BRK1–3 (PA9, PA10, PA7),
  lámpara verde/roja (PB0, PF0); FDCAN y SWD. Arranca 4 ms después de tener
  alimentación si todo está bien; cualquier fallo quita la habilitación en el
  mismo paso y queda enclavado.
- **Canal 2 — lógica discreta sin programa**: el pulso de la consola pasa
  por el **primer contacto NC de la seta** y carga 100 nF por 1 kΩ y un 1N5819
  (τ = 0,1 ms); 150 kΩ lo descargan (τ = 15 ms). Un **LM358** (alimentado a
  5 V) compara el condensador con 1,03 V (divisor 22 k / 10 k de 3,3 V) y,
  mientras lo supera, mantiene encendido el MMBT2222A de Q2.
- **Seta de dos contactos**: contacto 1 en el camino del pulso (afecta a los
  dos canales); contacto 2 en la cadena de 3,3 V hacia PA4 (el supervisor
  distingue seta de consola perdida). Ambos con descarga a masa.
- **Tres frenos electromagnéticos** de 24 V (bobina de 48 Ω y 100 mH,
  0,5 A, fuera de la placa) por **IRLZ44N** de nivel lógico (100 Ω de puerta,
  10 kΩ a masa) con **1N4007** de rueda libre, alimentados desde **VBRAZOS**:
  sin potencia el freno se aplica por resorte aunque el transistor siga
  encendido.
- **Presencia** (sensor IR del visor, 3,3 V = presente, 100 kΩ de descarga),
  **lámpara** (LED verde = habilitado, rojo = parada), **rearme** (pulsador a
  masa), **TCAN1042HGV** y conectores.
- **Fuera de la placa**: la consola (V1, pulsos de 3,3 V y 1 ms cada 10 ms
  desde 1 ms, que se abre a los 60 ms), el sensor de presencia (V2, 3,3 V),
  los brazos (R39, 8 Ω = 3 A) y las tres bobinas (L1–L3 + R36–R38).

## Árbol de potencia

| Riel | Origen | Consumidores |
|---|---|---|
| VIN24 | V0 (XT30) | C1, divisor R1/R2, fuente de Q1 (y su red de puerta), módulo de 5 V |
| VMID | tras Q1 | fuente de Q2 (y su red de puerta), divisor R16/R17 |
| VBRAZOS | tras Q2 | bornera J3 (brazos), tres bobinas de freno, divisor R18/R19 |
| +5V | U4 LM2596 | LM358, TCAN1042 VCC, AMS1117 |
| +3V3 | U5 AMS1117-3.3 | STM32G431KB, cadena de la seta, referencia 1,03 V, sensor de presencia, cargas, VIO del CAN |

## Señales

| Señal | Pines | Notas |
|---|---|---|
| WD_IN → WD_S → WD_OK | J2 → R3 (1 k) → SW1 (seta 1) → PA3 y R5/D1 | 100 k de descarga en WD_OK |
| CWD | D1 → C7 (100 n) ∥ R6 (150 k) → U2 IN+ | memoria del último pulso |
| VREF1 | R7/R8 → U2 IN− | 1,03 V |
| CMP_OUT | U2 OUT → R9 → Q3 | 4,0 V en alto (V+ − 1 V), 0,1 V en bajo |
| ESTOP_OK | +3V3 → SW2 (seta 2) → PA4, 10 k a masa | |
| PRES | J7 / V2 → PA5, 100 k a masa | |
| V24_SENSE, FB1, FB2 | R1/R2, R16/R17, R18/R19 → PA0, PA1, PA2 | 2,18 V / 2,15 V / 2,13 V con todo cerrado |
| EN1 | PA8 → R14 → Q4 → R13 → G1 | G1 = 11,2 V (−12,8 V respecto a la fuente) con EN1 alto; 24 V con EN1 bajo |
| G2 | Q3 → R10 → G2 | 11,1 V / 0 V (sigue a VMID) |
| BRK1–3 | PA9, PA10, PA7 → 100 Ω → puertas de Q5–Q7 | alto = bobina alimentada = freno liberado |
| LAMP_G, LAMP_R | PB0, PF0 → 1 k → LED | 1,3 mA |
| CAN | PA11/PA12 → U3 → J8 (120 Ω) | |

## Sustitutos y desviaciones

| Diseño real | En el ejemplo | Por qué |
|---|---|---|
| Firmware del supervisor | Programa `supervisor` (nuevo en `src/eda/sim.ts`): flanco de subida de WD con `twd` = 15 ms, ESTOP/PRES por encima de VDD/2, V24 en [1,6; 2,7] V, armado tras `tstart` = 4 ms, enclavamiento, estado en la sonda S(U1) (0 espera, 1 habilitado, 2 watchdog, 3 seta, 4 presencia, 5 tensión) | Comportamiento; sin tiempos de ejecución ni CAN |
| Consola | V1 `fuente-pulso` con `fault: open` a los 60 ms | Así «se cae» la consola a mitad de simulación |
| Comparador LM358 | Modelo OPAMP con saturación (salida alta = V+ − 1 V = 4 V) | Sin histéresis ni retardo (2 µs reales) |
| IRF9540 | MOSFET de nivel 1 sin diodo de cuerpo (117 mΩ, Vth 3,5 V, k 1,5) | En la placa real los dos diodos de cuerpo quedan en el mismo sentido (fuente → drenador, hacia la carga): el corte sigue siendo válido porque la carga está aguas abajo |
| Frenos | L (100 mH) + R (48 Ω) en serie por canal, fuera de la placa | Bobina típica de freno de 24 V / 12 W |
| Brazos | R39 = 8 Ω fuera de la placa | 3 A en reposo; con los cuatro tendones y los brazos trabajando serían 10 A y los IRF9540 (117 mΩ) caerían 1,2 V cada uno: en una placa real irían P-MOSFET de pocos miliohmios en paralelo o un relé de seguridad |
| Módulo LM2596 | `REG` ideal al 88 % | |
| TCAN1042 | Sin modelo | |
| Hojas de datos | STM32G431KB marcada **NV** (misma numeración que `mcu-stm32g431`) | |

## Resultados de la simulación

Transitorio de 100 ms con paso de 1 µs (100 000 pasos, salida submuestreada
a 16 668 puntos; ≈ 8 s de cálculo sin interfaz). ERC sin errores ni avisos,
DRC sin errores ni avisos, 0 conexiones sin rutar.

Secuencia:

| Instante | Qué pasa | VMID | VBRAZOS | EN1 | CMP_OUT | I(L1) | I(R39) |
|---|---|---|---|---|---|---|---|
| 0 ms | 24 V presentes; reguladores (5,00 V y 3,30 V) arriba; lámpara roja encendida | 0 | 0 | 0 | 0,1 V | 0 | 0 |
| 1,0 – 2,0 ms | Primer pulso de la consola: C7 se carga a 3,1 V; CMP_OUT sube a 4 V a los **1,09 ms** → Q3 enciende, G2 = VMID − 12 V (= 0: VMID aún a cero) | 0 | 0 | 0 | 4,0 V | 0 | 0 |
| **4,00 ms** | El supervisor se arma: EN1 = 3,29 V → Q4 → G1 baja de 24 a 11,2 V → Q1 conduce; Q2 ya conducía | 23,8 V | **23,7 V** | 3,29 V | 4,0 V | sube | 2,96 A pico |
| 4 – 6 ms | Pico de carga de los condensadores y las bobinas | | | | | 0 → 0,46 A (τ = 2 ms) | 4,4 A de pico por Q1/Q2 |
| 10 – 60 ms | Régimen: lámpara verde | **23,62 V** | **23,45 V** | 3,29 V | 4,0 V | **0,487 A** | **2,93 A** |
| 51 – 52 ms | Último pulso de la consola (CWD 1,58 → 3,13 V en cada pulso) | | | | | | |
| 60 ms | La consola se abre: no llega el pulso de 61 ms | | | | | | |
| **66,01 ms** | 15 ms desde el flanco de 51 ms: el supervisor quita EN1 (S(U1) = 2, parada por watchdog) → G1 vuelve a 24 V → **VMID y VBRAZOS caen a 0** en < 0,1 ms; BRK1–3 a 0 | 0 | 0 | 0 | | se extingue por D6–D8 | 0 |
| **66,19 ms** | CWD baja de 1,03 V (14 ms tras el último pulso): CMP_OUT a 0,1 V → Q3 apagado → G2 = 0 → Q2 abierto | 0 | 0 | 0 | 0,1 V | | |
| 67,4 ms | Corriente de los frenos por debajo de la mitad (decae por los 1N4007 y los 48 Ω) | | | | | 0,24 A | |
| 70 – 100 ms | Estado seguro enclavado: lámpara roja | 0 | 0 | 0 | 0,1 V | 0 | 0 |

Régimen (20 – 50 ms) y corte:

| Medida | Valor |
|---|---|
| VBRAZOS | **23,45 V** (24,0 − 0,05 Ω × 3,4 A − dos IRF9540 de 117 mΩ con 4,4 A ≈ 0,35 V) |
| VMID | 23,62 V |
| Corriente de los brazos I(R39) | 2,93 A |
| Corriente de cada freno I(L1) | 0,487 A (24 V / 48 Ω ≈ 0,49) |
| Corriente total I(V0) | 4,40 A (brazos + 3 frenos + electrónica) |
| Puertas G1 / G2 | 11,24 V / 11,08 V (≈ −12,5 V respecto a la fuente, fijados por los zener) |
| Comparador | 4,00 V en alto, 0,10 V en bajo; umbral 1,03 V; CWD entre 1,58 y 3,13 V con los pulsos |
| Realimentaciones V24_SENSE / FB2 | 2,16 V / 2,13 V habilitado; 2,18 V / 0 V cortado |
| LED | 1,3 mA (1 kΩ desde 3,3 V, 1,9 V en el LED) |
| Instante de corte del canal 1 | **66,01 ms** (6,0 ms después del pulso que faltó a los 60 ms; 15,0 ms tras el último flanco) |
| Instante de corte del canal 2 | **66,19 ms** (14,2 ms tras el final del último pulso) |
| Caída de VBRAZOS | < 0,1 ms (carga resistiva, sin condensador aguas abajo) |
| Extinción de los frenos | mitad de la corriente a 1,4 ms del corte |

Lo que enseñan estos números:

- Los dos canales cortan casi a la vez (66,0 y 66,2 ms) y los dos dentro del
  requisito de 20 ms desde el pulso perdido (60 ms): el canal del
  microcontrolador por su temporización de 15 ms y el discreto por la
  descarga de 15 ms × ln(3,1/1,03) ≈ 16 ms desde el fin del último pulso.
  Si el supervisor se colgara, el canal 2 cortaría igual; si fallara el
  detector, el supervisor lo vería por FB2 (VBRAZOS sigue alto con EN1 bajo).
- El condensador del detector oscila entre 1,58 y 3,13 V con los pulsos: hay
  0,55 V de margen sobre el umbral en el peor momento del ciclo, suficiente
  frente a la tolerancia de las resistencias y del comparador; un periodo
  perdido ya lo baja a 1,6 V y dos lo cruzan.
- Dos IRF9540 en serie caen 0,35 V a 3,4 A (0,8 W cada uno de media,
  2,3 W con 4,4 A de pico): válidos para los brazos en reposo; con los diez
  amperios de trabajo irían P-MOSFET de pocos miliohmios en paralelo o un
  relé de seguridad con contactos guiados.
- Los frenos se alimentan desde VBRAZOS: al cortar, su corriente se extingue
  en unos 2 ms por los 1N4007 aunque el supervisor no apagara los IRLZ44N.
- La lámpara roja está encendida desde el arranque hasta la habilitación y
  vuelve al cortar: el estado por defecto es la parada.

## Piezas

| Ref. | Pieza | Hoja de datos / compra |
|---|---|---|
| V0 | Entrada de 24 V (XT30 en la placa) | DigiKey XT30PW-M |
| C1 | 100 µF 50 V Ø10 | LCSC |
| R1, R2, R16–R19 | 100 k / 10 k 0805 (medidas de 24 V, VMID y VBRAZOS) | DigiKey |
| Q1, Q2 | IRF9540 (TO-220) | biblioteca `mosfet-p-irf9540` |
| R11, R12, D2, D3, R10, R13, Q3, Q4, R9, R14 | 10 k, zener 12 V, 4k7, MMBT2222A, 10 k | DigiKey |
| J3 | Bornera 2 polos 5,08 (salida a los brazos) | DigiKey |
| U1 | STM32G431KBT6 (NV) | <https://www.st.com/resource/en/datasheet/stm32g431kb.pdf> |
| C4–C6, C8, R20, J1, SW3, R21 | desacoplos, NRST, BOOT0, SWD 1×4, pulsador de rearme, 10 k | DigiKey |
| J2, R3, R4 | Tira 1×2 (consola), 1 k, 100 k | DigiKey |
| SW1, SW2 | Seta de emergencia con 2 contactos NC (en la placa, bornes) | AliExpress (sin verificar) |
| R5, D1, C7, R6 | 1 k, 1N5819 SOD-123, 100 nF, 150 k | DigiKey |
| U2, R7, R8, C9 | LM358 (DIP-8), 22 k, 10 k, 100 nF | <https://www.ti.com/lit/ds/symlink/lm358.pdf> |
| J7, R22 | Tira 1×3 (presencia), 100 k | DigiKey |
| R23, D4, R24, D5 | 1 k, LED verde 5 mm, 1 k, LED rojo 5 mm | MercadoLibre |
| Q5–Q7 | IRLZ44N (TO-220) | <https://www.infineon.com/dgdl/irlz44npbf.pdf> |
| R25–R27, R28–R30 | 100 Ω (puerta), 10 k (descarga) | DigiKey |
| D6–D8 | 1N4007 | DigiKey |
| J4–J6 | Borneras 2 polos 5,08 (frenos) | DigiKey |
| L1–L3, R36–R38 | Bobinas de freno 24 V (fuera de la placa) | AliExpress (sin verificar) |
| U4, C2, U5, C3 | Módulo LM2596 5 V, 10 µF, AMS1117-3.3, 10 µF | MercadoLibre / DigiKey |
| U3, R35, C10, J8 | TCAN1042HGVDR, 120 Ω, 100 nF, tira 1×3 | <https://www.ti.com/product/TCAN1042H> |

## Placa

120 × 90 mm, dos capas, cobre de 1 oz, plano de masa en la cara inferior.
82 símbolos (73 en la placa: V1, V2, R39, L1–L3 y R36–R38 fuera), 59 redes,
228 tramos de pista (escalera del LQFP-32 + 196 automáticos) y 97 vías.
Reglas: separación 0,15 mm, pista 0,2 mm, vías 0,6/0,3; anchos por red:
VIN24, VMID y VBRAZOS 1,0 mm, GND y drenadores de los frenos 0,5 mm, +5V
0,4 mm, +3V3 0,3 mm.

Colocación: arriba el XT30, el electrolítico, el divisor y los dos TO-220 del
corte tumbados (x = 40 y 62) con su red de puerta debajo y la bornera de
salida (x = 90); columna izquierda con el conector de la consola, los dos
contactos de la seta, el detector y el LM358, y debajo la presencia y los dos
LED; el STM32G431KB en el centro (x = 44, y = 42) con los desacoplos encima y
SWD y rearme debajo; los tres frenos en la columna derecha (y = 30, 46, 62:
resistencias de puerta, IRLZ44N, 1N4007 y bornera); abajo el módulo de 5 V
tumbado (x = 60, y = 74), el AMS1117 y el CAN. El AMS1117 tuvo que apartarse
dos veces del módulo de 5 V (courtyards y pads fuera del contorno): el SOT-223
mide 7 mm con sus pads.

Rutado: escalera del LQFP-32 (`fanout`, vías de masa en los pines 14, 16 y
32) y autorutado por pasadas (`routeStaged`): 0) señales largas (watchdog,
seta, presencia, habilitación, frenos, realimentaciones, comparador, CAN,
SWD) protegidas; 1) potencia (VIN24, VMID, VBRAZOS, drenadores de los
frenos, rieles); 2) el resto. 0 conexiones sin rutar (≈ 12 s). Las pistas se
guardan en `_quir-supervisor-rutas.json` (build de 0,1 s).

## Comprobaciones

- `node scripts/run-eda-tests.mjs examples` (eda-quir-supervisor: ERC,
  simulación, placa rutada y DRC, fabricación, 3D cerrada).
- `npx tsx scripts/i18n-gaps.ts eda-quir-supervisor` → `@@done`.
- Arnés sin interfaz: build + ERC + simulación por ventanas + instantes de
  cruce + ratsnest + DRC (scratchpad `quir/harness.ts`).

## Limitaciones

- No es un diseño certificado: dos canales y diagnóstico, pero sin análisis
  de modos de fallo, sin prueba de los MOSFET en cada arranque ni relé de
  contactos guiados; el microcontrolador no tiene redundancia interna.
- Comparador ideal sin histéresis; el LM358 real conmuta en 2 µs y su
  salida no llega a 4 V exactos.
- IRF9540 de 117 mΩ: solo para los brazos en reposo (ver arriba).
- El rearme (PA6) y el CAN no se simulan; el estado enclavado se mantiene
  hasta el final.
- Numeración del STM32G431KB (NV): comprobar con la hoja de datos antes de
  pedir la placa.
