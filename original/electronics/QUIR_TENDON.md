# Controlador de cuatro tendones del instrumento quirúrgico (CET-QUIR)

Ejemplo de la plataforma `eda-quir-tendon` (módulo de electrónica,
`src/eda/examples/eda-quir-tendon.ts`). Circuito de control propio del robot
quirúrgico CET-QUIR (`docs/robot-quirurgico/`): la placa que mueve los cuatro
tendones de nitinol de un instrumento (muñeca de 2 GDL + pinza) con cuatro
motores gimbal GM2804, lee su posición con cuatro AS5048A y la tensión de cada
tendón con una célula de carga bajo el tambor. Todavía no tiene videotutorial.

Todos los números de este documento salen de la simulación sin interfaz
(build del ejemplo con esbuild, ERC, DRC, simulación y lectura de las sondas),
no de estimaciones.

---

## Qué hace

- **Alimentación**: 24 V del carro por XT30 (siempre a través del supervisor
  de seguridad, `eda-quir-supervisor`), 100 µF/50 V, divisor 100 k / 10 k de
  medida (24 V → 2,18 V en PA3; corte del programa por encima de 3,05 V =
  33,5 V), módulo reductor LM2596 a 5 V y AMS1117-3.3.
- **STM32G474RE** (LQFP-64): tres PWM por canal (TIM1 CH1–3 para el canal 1,
  TIM8 CH1–3 para el 2, TIM3 CH1–3 (PA6/PA7/PB0) para el 3 y PB3/PB4/PB5 para
  el 4; funciones alternativas por comprobar), habilitación común de los
  cuatro excitadores por PC13, cuatro corrientes por ADC (PA0, PC0, PC1, PC2),
  SPI3 (PC10/PC11/PC12) con cuatro selecciones (PA4, PB12, PB15, PB10) para
  los codificadores, reloj común de los HX711 (PB13) y cuatro datos (PB14,
  PC3, PC4, PA5), nFAULT (PD2), nSLEEP (PA15), FDCAN (PA11/PA12), SWD.
- **Cuatro DRV8313** (HTSSOP-28 PowerPAD, nuevo en la biblioteca con su
  huella `htssop-28`): tres medios puentes integrados de 2,5 A con 0,24 Ω por
  transistor, 8–60 V, entradas IN/EN por canal, bomba de carga (10 nF CPH–CPL,
  100 nF VCP–VM), 2 × 100 nF + 10 µF en VM, regulador V3P3 con 470 nF, nFAULT
  en drenador abierto. Patillaje comprobado en la hoja de datos SLVSBA5D.
- **Medida de corriente por canal**: las tres fuentes de abajo (PGND1–3)
  unidas en una resistencia de **50 mΩ** (2512) e **INA240A1** (ganancia 20,
  REF a 3,3 V): 1,65 V ± 1 V/A hacia el ADC. Límite de 1 A por programa.
- **Cuatro codificadores AS5048A** (nuevo en la biblioteca, modelo del AS5047P
  TSSOP-14; numeración NV) sobre los motores, fuera de la placa, por tiras de
  6 pines (3,3 V, masa, SCK, MISO, MOSI, CS).
- **Cuatro HX711** (SOP-16, nuevo en la biblioteca con la huella `sop-16`;
  patillaje comprobado en la hoja de datos de Avia): AVDD externo de 5 V con
  VFB a masa, canal A, oscilador interno, 10 Sps; célula de carga de 1 kg
  (2 mV/V) fuera de la placa por tira de 4 pines.
- **TCAN1042HGV** (VIO 3,3 V, VCC 5 V) y conector CAN.
- **Fuera de la placa**: cuatro GM2804 (M1–M4), cuatro AS5048A, cuatro células
  de carga y la consigna V1 (en la placa real llega por CAN).

## Árbol de potencia

| Riel | Origen | Consumidores |
|---|---|---|
| VIN24 | V0 (XT30, 50 mΩ) | C1, divisor R1/R2, VM de los cuatro DRV8313 (VCP, 2 × 100 nF, 10 µF cada uno), módulo de 5 V |
| +5V | U14 LM2596 | HX711 (VSUP, AVDD), excitación de las células, TCAN1042 VCC, AMS1117 |
| +3V3 | U15 AMS1117-3.3 | STM32G474RE, INA240 (VS y REF1), codificadores, DVDD de los HX711, VIO del CAN, cargas de nFAULT/nSLEEP/nRESET |
| V3P3_k | regulador interno de cada DRV8313 | solo su condensador de 470 nF |

## Señales

| Señal | Pines | Notas |
|---|---|---|
| IN1A/B/C | PA8, PA9, PA10 → U2 IN1–3 | TIM1 CH1–3; en la simulación, senos escalonados a 20 kHz |
| IN2A/B/C, IN3A/B/C, IN4A/B/C | PC6–PC8 → U3; PA6, PA7, PB0 → U4; PB3, PB4, PB5 → U5 | canales 2–4 (réplicas; en la simulación en reposo) |
| EN_DRV | PC13 → EN1–3 de los cuatro | alto desde los 3 ms (salida PRE del programa) |
| IS1–IS4 | INA240 OUT → PA0, PC0, PC1, PC2 | 1,65 V ± 1 V/A |
| SNS1–SNS4 | PGND1–3 de cada excitador → RS1–RS4 → masa | 50 mV/A |
| V24_SENSE | R1/R2 → PA3 | 2,18 V con 24 V |
| ENC_SCK/MISO/MOSI, ENC_CS1–4 | PC10/PC11/PC12; PA4, PB12, PB15, PB10 | SPI3 a los cuatro AS5048A |
| HX_SCK, HX_DO1–4 | PB13; PB14, PC3, PC4, PA5 | bus de dos hilos de los HX711 |
| nFAULT / nSLEEP / nRESET_DRV | PD2 (10 k a 3,3 V) / PA15 (10 k a 3,3 V) / 10 k a 3,3 V | comunes a los cuatro excitadores |
| HALL_A/B/C | M1 (modelo) → PB6/PB7/PB9 | solo en el modelo del motor 1 |
| THR | V1 → PC5 | consigna de la simulación: 1,98 V (60 %) desde 10 ms |
| CAN | PA11/PA12 → U16 → J2 (120 Ω) | |

## Sustitutos y desviaciones

| Diseño real | En el ejemplo | Por qué |
|---|---|---|
| FOC por tendón con el ángulo del AS5048A y lazo de fuerza con el HX711 | Programa `sixstep2` del STM32G474RE en **modo senoidal escalonado** (`sine: 1`, nuevo): tres PWM 0,5 + 0,5·d·sen(φ − 120°·i) con φ en el centro del sector Hall (φ = 60°·(s + 1)), rampa de 3 ms, límite de 1 A muestreado en la mitad de cada periodo (como el ADC disparado por el temporizador) que baja la amplitud dos escalones por periodo | El simulador no tiene FOC ni lectura de posición; con los seis pasos clásicos la fase flotante exigiría un EN por fase (24 pines) |
| EN1–3 de cada excitador en un GPIO común | Igual (PC13) | Con PWM senoidal las tres fases siempre se excitan: el EN por fase no hace falta |
| DRV8313 | Programa `drv8313` (nuevo): cada salida a VM o a su PGND por 0,24 Ω según IN, con tiempo muerto en la mitad del flanco y diodos de cuerpo (OUT → VM y PGND → OUT); V3P3 ideal; nFAULT nunca baja | Modelo de comportamiento; sin protecciones ni retardos |
| INA240 | Amplificador lineal de ganancia 20 centrado en VREF/2 | Sin rechazo de modo común ni retardo |
| Consigna por CAN | V1 (`fuente-pulso`): escalón de 0 a 1,98 V a los 10 ms | |
| Módulo LM2596 | `REG` ideal al 88 % | |
| Canales 2–4 | Conectados y habilitados, con las entradas IN sin excitar (los pines de TIM8/TIM3 no los mueve el programa; PA7/PB0 los deja a 0 V): salidas a masa, motores parados | Réplica declarada del canal 1 |
| AS5048A, HX711, TCAN1042 | Sin modelo eléctrico (X) | Las células de carga sí se simulan (puente de 350 Ω, 2 mV/V, al 30 %) |
| Hojas de datos | DRV8313 (SLVSBA5D) y HX711 comprobadas; AS5048A y STM32G474RE marcadas **NV** | No se pudo descargar la del AS5048A durante el trabajo |

Parámetros del motor (`motor-bldc` M1, iPower GM2804): `r 5`, `l 1.5e-3`,
`ke 0.048` (Kv 100 rpm/V), `pp 7`, `j 3e-6` (rotor + tambor), `b 2e-6`,
`load 0.03` N·m (20 N de tendón en un tambor de Ø10 mm; pico 0,1 N·m).
Modelo de los pines sin conexión: el simulador ahora omite los terminales
opcionales de un controlador cuyo pin está marcado «sin conexión» (red
anónima de un solo pin); antes los leía como 0 V y el límite de corriente
disparaba en falso.

## Resultados de la simulación

Transitorio de 60 ms con paso de 1 µs (60 000 pasos, salida submuestreada a
15 001 puntos; ≈ 25 s de cálculo sin interfaz). ERC sin errores ni avisos,
DRC sin errores ni avisos, 0 conexiones sin rutar.

Secuencia (ventanas de 5 ms):

| Instante | Qué pasa | I(M1) | N(M1) | T(M1) | IS1 | I(V0) |
|---|---|---|---|---|---|---|
| 0 – 3 ms | Reguladores arriba (+5V 5,00 V, +3V3 3,30 V); excitadores en reposo, salidas al aire (12 V) | 0 | 0 | 0 | 1,650 V | 34 mA (consumo propio) |
| 3 ms | PC13 habilita los cuatro DRV8313: las doce salidas conmutan al 50 % (d = 0) | 0 | 0 | 0 | 1,650 V | 34 mA |
| 10 – 15 ms | Consigna del 60 %: rampa de 3 ms, arranque al **límite de 1 A** (pico 1,076 A; IS1 2,726 V > 2,65 V) | 0,74 A ef., 1,08 A pico | 0 → 565 rpm | **0,097 N·m** pico | 1,45 – 2,73 V | 1,01 A pico |
| 15 – 20 ms | Fin de la rampa (d = 0,57) | 0,40 A ef. | 565 → 733 rpm | 0,041 N·m | | 0,25 A media |
| 20 – 60 ms | Régimen | **0,31 – 0,34 A ef.**, 0,63 A pico | **773 rpm** (762 – 784) | **0,030 N·m** (0,012 – 0,044) | 1,82 V media (1,30 – 2,27) | **0,20 A** media (−0,55 – +0,15) |

Régimen (40 – 60 ms):

| Medida | Valor |
|---|---|
| Velocidad | **773 rpm** (consigna del 60 %, d = 0,57); frecuencia eléctrica 90 Hz |
| Corriente de fase I(M1) | 0,31 A eficaces, 0,63 A de pico (seno escalonado: 60° por sector) |
| Par T(M1) | 0,030 N·m medio (0,012 – 0,044) = carga del tendón |
| Potencia en el motor P(M1) | 1,9 W medios (±13 W de ida y vuelta en la PWM) |
| Corriente del bus I(V0) | 0,20 A media a 24 V ≈ 4,8 W de entrada para el canal 1 y la placa |
| Salida IS1 (INA240) | 1,82 V media; 2,726 V de pico en el arranque (= 1,08 A), umbral 2,65 V |
| Caída en RS1 | 50 mV/A: 54 mV de pico |
| VIN24 | 23,99 V (23,95 – 24,01) |
| Célula de carga 1 | S+ − S− = 2,501 − 2,498 = **3,0 mV** con 5 V y el 30 % de 1 kg (2 mV/V) |

Lo que enseñan estos números:

- El límite de 1 A funciona por muestreo en la mitad del periodo: el pico
  queda en 1,08 A (8 % por encima) y la amplitud baja dos escalones por
  periodo mientras dura el exceso.
- Con 0,03 N·m de carga (≈ 20 N de tendón) el GM2804 se asienta en 773 rpm
  al 57 % del bus: el seno escalonado por Hall (60° de resolución) deja un
  rizado de par de ±50 %, que el FOC real con el AS5048A (14 bits) elimina.
- Dos décimas de amperio del bus por canal activo: con los cuatro tendones
  trabajando y picos de 1 A, los 24 V del instrumento no pasan de 4–5 A, lo
  que fija el dimensionado del supervisor (`eda-quir-supervisor`).
- La célula de 1 kg da 3 mV al 30 %: el HX711 con ganancia 128 (±20 mV de
  fondo de escala) la resuelve con unos 50 nV eficaces de ruido, es decir,
  milésimas de newton.

## Piezas

| Ref. | Pieza | Hoja de datos / compra |
|---|---|---|
| V0 | Entrada de 24 V (XT30 en la placa) | DigiKey XT30PW-M |
| C1 | 100 µF 50 V Ø10 | LCSC |
| R1, R2 | 100 k, 10 k 0805 (medida de 24 V) | DigiKey |
| U14 | Módulo LM2596 a 5 V | MercadoLibre |
| U15 | AMS1117-3.3 | DigiKey |
| U1 | STM32G474RET6 (NV) | <https://www.st.com/resource/en/datasheet/stm32g474re.pdf> |
| U2–U5 | DRV8313PWPR (HTSSOP-28) | <https://www.ti.com/lit/ds/symlink/drv8313.pdf> |
| C11–C34 | 10 n, 100 n, 100 n, 10 µ/50 V 1210, 470 n, 100 n por canal | DigiKey |
| RS1–RS4 | 50 mΩ 1 W 2512 | DigiKey |
| U6–U9 | INA240A1DR | <https://www.ti.com/lit/ds/symlink/ina240.pdf> |
| U10–U13 | AS5048A-HTSP-500 (fuera de la placa; NV) | <https://ams-osram.com/products/sensor-solutions/position-sensors/ams-as5048a-high-resolution-position-sensor> |
| U17–U20 | HX711 (SOP-16) | <https://cdn.sparkfun.com/datasheets/Sensors/ForceFlex/hx711_english.pdf> |
| LC1–LC4 | Célula de carga de barra 1 kg (fuera de la placa) | AliExpress (sin verificar) |
| M1–M4 | iPower GM2804 (fuera de la placa) | AliExpress (sin verificar) |
| J3–J6 | Tiras 1×3 (fases) | DigiKey |
| J7–J10 | Tiras 1×6 (codificadores) | DigiKey |
| J11–J14 | Tiras 1×4 (células) | DigiKey |
| U16, R7, C10, J2 | TCAN1042HGVDR, 120 Ω, 100 nF, tira 1×3 | <https://www.ti.com/product/TCAN1042H> |
| J1, R3–R6, C4–C9 | SWD 1×4, 10 k (BOOT0, nFAULT, nSLEEP, nRESET), desacoplos | DigiKey |

## Placa

150 × 100 mm, dos capas, cobre de 1 oz, plano de masa en la cara inferior.
97 símbolos (84 en la placa: M1–M4, U10–U13, LC1–LC4 y V1 fuera), 164 redes,
774 tramos de pista (escaleras + autorutado, 598 automáticos) y 385 vías.
Reglas: separación 0,1 mm, pista 0,15 mm, vías 0,6/0,3 (para salir del
LQFP-64 y de los HTSSOP-28 de paso 0,65 mm); anchos por red: VIN24 0,8 mm,
GND, fases y SNS 0,5 mm, +5V 0,4 mm, +3V3 0,3 mm.

Colocación: columna izquierda con el XT30 y el electrolítico arriba, el
módulo de 5 V en vertical (x = 12), el AMS1117, el STM32G474RE (x = 36,
y = 36) con los desacoplos encima y SWD/cargas debajo, y el CAN abajo. Cuatro
franjas iguales de 22 mm (y = 13, 35, 57, 79): el DRV8313 girado 180° en
x = 60 (lógica hacia el microcontrolador, salidas hacia el conector), sus
condensadores en columna en x = 73 (**5 mm más allá del extremo de las
escaleras de salida**: pegados al encapsulado los pads tocaban las pistas de
salida), la resistencia de medida y el INA240, los conectores del motor y del
codificador, el HX711 girado 90° con sus desacoplos y el conector de la célula
en el borde derecho.

Rutado: salida en escalera (`fanout`) del LQFP-64 y de los cuatro HTSSOP-28
con vías de masa en sus esquinas; autorutado por pasadas (`routeStaged`): 0)
señales largas multipunto (EN, nSLEEP, nRESET, nFAULT, SPI, HX711, corrientes,
medida de 24 V, Hall, consigna, CAN, SWD) sobre la placa vacía y protegidas;
1) redes locales de los excitadores (IN, bomba de carga, V3P3, células);
2) potencia y fases; 3) el resto. 0 conexiones sin rutar a la primera pasada
completa (≈ 12 s). Las pistas se guardan en `_quir-tendon-rutas.json` con la
clave de la colocación (build de 0,3 s).

## Comprobaciones

- `node scripts/run-eda-tests.mjs examples` (eda-quir-tendon: ERC,
  simulación, placa rutada y DRC, fabricación, 3D cerrada).
- `npx tsx scripts/i18n-gaps.ts eda-quir-tendon` → `@@done`.
- Arnés sin interfaz: build + ERC + simulación por ventanas + ratsnest + DRC
  (scratchpad `quir/harness.ts`).

## Limitaciones

- Senos escalonados por sensores Hall (60°) en lugar de FOC con el AS5048A:
  par con rizado y sin lazo de fuerza; el HX711 y los codificadores no tienen
  modelo eléctrico.
- DRV8313 como resistencias conmutadas con diodos de cuerpo: sin pérdidas de
  conmutación, sin protecciones ni retardos.
- Los canales 2–4 están habilitados pero sus entradas no las mueve el
  programa (y PA7/PB0 quedan a 0 V): motores parados.
- Numeraciones del AS5048A y del STM32G474RE (NV) y funciones alternativas de
  los temporizadores de los canales 3 y 4: comprobar antes de pedir la placa.
- Freno de los motores al perder la potencia: lo da el supervisor
  (`eda-quir-supervisor`), no esta placa.
