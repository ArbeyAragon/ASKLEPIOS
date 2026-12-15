# CET-QUIR — matriz preliminar de libertad de operación (FTO)

Fecha de consulta: 2026-10-19. **Esto es vigilancia tecnológica hecha por ingenieros, no un dictamen jurídico.** Las fechas de expiración son las «anticipadas» que publica Google Patents, que las califica de suposición y no de conclusión legal; no se han comprobado pagos de anualidades, extensiones (PTA/PTE), continuaciones, divisionales ni familias equivalentes fuera de EE. UU. **La libertad de operación no se garantiza.** Antes de cualquier uso distinto de la investigación de banco hace falta un análisis FTO por país hecho por un agente de patentes, que examine reivindicaciones vigentes de Intuitive Surgical, Auris/Verb (J&J), Medtronic (Hugo), CMR Surgical (Versius), Asensus, Distalmotion y otros, y no solo las patentes fundacionales aquí listadas.

Cómo se construyó: cada patente se intentó abrir el 2026-10-19 en `https://patents.google.com/patent/<número>/en` con WebFetch y se anotaron título, titular, prioridad, expiración y estado tal como aparecen en esa página. Lo que no se pudo abrir se marca **(sin verificar)**. Nota sobre el brief del proyecto: el brief indicaba «US5397323 → vencida 2015»; la página de Google Patents da expiración anticipada **2012-10-30** (20 años desde la prioridad). En ambos casos está expirada, pero este documento usa la fecha de la fuente.

Postura general: CET-QUIR usa **mecanismos de dominio público (patente expirada) o de diseño propio**. Que un mecanismo base esté en dominio público no impide que mejoras posteriores sigan protegidas: la columna «Riesgo residual» lo recoge.

---

## 1. Matriz por tecnología

### 1.1 Centro remoto de movimiento (RCM)

| Patente | Título | Titular (original → actual) | Prioridad | Expiración | Estado (Google Patents, 2026-10-19) | Qué reivindica (resumen) | Relación con CET-QUIR |
|---|---|---|---|---|---|---|---|
| US5397323 | Remote center-of-motion robot for surgery | IBM | 1992-10-30 | 2012-10-30 | Expirada (verificada) | Manipulador con junta rotacional y enlace pivotante (paralelogramo) que giran alrededor de un eje perpendicular; actuador lineal que lleva el instrumento de modo que su eje corta el eje de rotación en un punto remoto fijo | **Es exactamente la base de nuestro brazo.** Dominio público. |
| US5808665 | Endoscopic surgical instrument and method for use | SRI International | 1992-01-21 | 2012-01-21 | Expirada (verificada) | Instrumento con antebrazo rígido, muñeca pivotante y efector; motores que dan ≥ 5 GDL incluyendo el pivote del antebrazo en la incisión | Antecedente de telemanipulación con pivote en la incisión. Dominio público. |
| US12629223B2 | Remote center of motion control for a surgical robot | Verb Surgical → Auris Health (J&J) | 2020-04-24 | 2040-04-24 | **Activa** (verificada; concedida 2026-05-19) | Método que **mide la fuerza en el RCM** y ajusta posiciones articulares para reducirla, resolviéndolo junto con otro criterio (p. ej. solapamiento del espacio de trabajo) | **A evitar.** CET-QUIR no reubica el RCM por software a partir de una fuerza medida; el RCM es mecánico y fijo. La célula de carga del trocar en el banco 1 es solo instrumento de medida, no entra en el control. |
| CN120076901A | Software remote center of motion for controlling a motion-constrained computer-aided system | Intuitive Surgical Operations | 2022-10-17 | (si se concede) ≈ 2043-10-16 | Pendiente (verificada; publicada 2025-05-30) | RCM por software que, al recibir una orden que violaría una restricción, calcula movimientos alternativos que trasladan el RCM a una segunda posición | **A evitar.** Mismo motivo: nuestro RCM no es por software ni se desplaza. Vigilar la familia equivalente en US/EP. |

Riesgo residual: bajo para el paralelogramo doble en sí; medio si en el futuro se añade cualquier RCM «por software», compensación de fuerza en el trocar o reubicación automática del pivote (familias activas de J&J e Intuitive).

### 1.2 Muñeca del instrumento y transmisión por tendones

| Patente | Título | Titular | Prioridad | Expiración | Estado | Resumen | Relación |
|---|---|---|---|---|---|---|---|
| US5792135 | Articulated surgical instrument for performing minimally invasive surgery with enhanced dexterity and sensitivity | Intuitive Surgical → Intuitive Surgical Operations | 1996-05-20 | 2017-05-16 | Expirada (verificada) | Instrumento con soporte, miembro alargado, muñeca, efector, **cuatro actuadores y cuatro cables** que mueven el efector en dos ejes de la muñeca y además extienden, retraen y giran el soporte | Base de la muñeca cableada de 2 GDL + pinza. Dominio público. Nuestra muñeca de rodillo con pasadores es además de diseño propio. |
| US9259274B2 | Passive preload and capstan drive for surgical instruments | Intuitive Surgical Operations | 2008-09-30 (sin verificar) | ≈ 2029–2031 (sin verificar) | Activa presumiblemente (sin verificar) | Pretensión pasiva (resorte) y accionamiento por tambor del instrumento | **Vigilar.** CET-QUIR pretensa por **tope de tornillo fijo** y controla la tensión activamente con la célula de carga, no con un resorte de pretensión pasiva en el tambor. Revisar reivindicaciones antes de cambiar esto. |
| US20120221011A1 | Minimally Invasive Surgical System | Intuitive Surgical Operations | (sin verificar) | (sin verificar) | Publicación de solicitud (sin verificar) | Sistema con hipotubos de inox y mecanismos cableados (según el informe) | Solo referencia técnica; un tubo de inox con cables es técnica anterior general. |
| EP4247285A1 | Surgical instrument with electropolished tungsten cable | Intuitive Surgical Operations | (sin verificar) | (sin verificar) | Solicitud (sin verificar) | Cable de tungsteno electropulido para la transmisión | No aplica: usamos **nitinol superelástico**, no tungsteno. |

Riesgo residual: medio. Las muñecas de rodillo («rolling joint») sin eje central tienen abundante literatura académica (p. ej. muñecas de rodadura de la Univ. de Vanderbilt y de la KU Leuven), pero también patentes activas de varios fabricantes; nuestra geometría (R 3,5 mm, pasadores en ranura, paso 9 mm) debe documentarse como propia con fecha, y conviene una búsqueda específica de «rolling joint surgical wrist» antes de pasar de prototipo.

### 1.3 Interfaz de instrumento (acoplamiento estéril)

| Patente | Título | Titular | Prioridad | Expiración | Estado | Resumen | Relación |
|---|---|---|---|---|---|---|---|
| US6132368 | Multi-component telepresence system and method | Intuitive Surgical → Intuitive Surgical Operations | 1996-12-12 | 2017-11-21 | Expirada (verificada) | Sistema con herramienta, brazo cubierto por funda estéril y **adaptador que atraviesa la funda** transmitiendo ≥ 2 grados de movimiento y señales eléctricas | Base del adaptador estéril entre carro e instrumento. Dominio público. |
| Familias posteriores de Intuitive sobre adaptador estéril de discos (varias, p. ej. US 7,963,913 y continuaciones) | — | Intuitive Surgical Operations | 2000s | varias hasta ≈ 2030 (sin verificar) | (sin verificar) | Adaptadores de 4 discos con pestañas y detección | **A evitar replicar.** Por eso CET-QUIR usa discos propios con **engrane cuadrado 6 × 6** y **bayoneta con pestillo**, y la identificación por 1-Wire, en vez de la interfaz de 4 discos de Intuitive. |

Riesgo residual: medio-bajo si la interfaz se mantiene distinta en forma y en función de enganche.

### 1.4 Teleoperación, escalado y alineación maestro–esclavo

| Patente | Título | Titular | Prioridad | Expiración | Estado | Resumen | Relación |
|---|---|---|---|---|---|---|---|
| US6364888B1 | Alignment of master and slave in a minimally invasive surgical apparatus | Intuitive Surgical → Intuitive Surgical Operations | 1996-09-09 | 2016-09-09 | Expirada (verificada) | Restablecer la relación de orientación entre mando y efector tras una interrupción: mantener el efector fijo, calcular su orientación respecto del endoscopio y mover el mando a la orientación correspondiente | Nuestro embrague re-enlaza orientación cuando el error es < 5° **sin mover el mando** (el mando es pasivo, no motorizado), procedimiento distinto y, además, patente expirada. |
| Escalado de movimiento y filtrado de temblor | — | — | — | — | — | Escalado de posición y filtros paso bajo son técnica anterior general (literatura de telerrobótica de los años 80–90) | Dominio público como principio; evitar reivindicaciones específicas sobre escalado adaptativo o dependiente del zoom. |

Riesgo residual: bajo para escalado fijo 3:1 y filtro Butterworth; medio si se añaden funciones «inteligentes» (escalado por profundidad, asistencia).

### 1.5 Visión estéreo

| Tecnología | Situación | Relación |
|---|---|---|
| Endoscopio estéreo con dos sensores en la punta | Técnica anterior abundante desde los años 90; muchas patentes específicas (óptica, iluminación, calentamiento antiempañamiento, fluorescencia) activas de Intuitive, Olympus, Karl Storz | Dos OV9281 comerciales + lentes M7 + LED es una construcción genérica. **No** se implementa fluorescencia (Firefly ≈ 785 nm) ni calentamiento de punta. Riesgo bajo. |
| Visor con dos pantallas y lentes | Técnica anterior general (HMD) | Riesgo bajo. |

### 1.6 Sensores de fuerza y háptica

| Tecnología | Situación | Relación |
|---|---|---|
| Medición de fuerza en el instrumento y realimentación háptica al cirujano (da Vinci 5 «Force Feedback») | Familias activas de Intuitive y otros; el informe señala que Intuitive no publica tecnología del transductor | **CET-QUIR no mide fuerza en la punta ni devuelve fuerza al mando.** Mide tensión de tendón con célula de carga + HX711 para control y límite; es un sensor de proceso interno. Si en el futuro se quisiera háptica, FTO específico obligatorio. Riesgo bajo mientras se mantenga así. |

### 1.7 Software y seguridad

| Tecnología | Situación | Relación |
|---|---|---|
| Lazo de control 1 kHz, CAN, supervisor independiente con dos canales de corte | Prácticas estándar de automatización (IEC 61508/62061, STO) | Riesgo bajo. |
| Sutura asistida, autonomía, seguimiento de instrumentos por visión | Muy patentado y activo | **Fuera de alcance** de CET-QUIR. |
| Software del dVRK (cisst/SAW, dvrk-ros) | Licencias abiertas (ver §2) | Puede estudiarse e incluso reutilizarse en parte si se respeta la licencia; nuestro código es propio (Apache-2.0). |

---

## 2. Proyectos aprovechables

| Proyecto | Qué es | Licencia (según sus repositorios; verificar antes de incorporar código) | Qué tomamos |
|---|---|---|---|
| **dVRK — da Vinci Research Kit** (Johns Hopkins / WPI y colaboradores; `github.com/jhu-dvrk`) | Controladores (FPGA + QLA), software cisst/SAW y ROS para hardware da Vinci Classic donado por Intuitive | Software cisst/SAW y dvrk: licencia tipo BSD/MIT (sin verificar la versión exacta de cada repo); el **hardware de los manipuladores es propiedad de Intuitive** y no es libre | Arquitectura de control (lazo 1 kHz, PREEMPT_RT, separación de capas), convenciones cinemáticas publicadas, metodología de calibración. **No** copiamos geometría de manipuladores da Vinci. |
| **Raven II** (Univ. de Washington / UC Santa Cruz; Applied Dexterity) | Robot quirúrgico de investigación de dos brazos con software abierto | Software: LGPL (sin verificar); hardware: diseño publicado con fines de investigación, con condiciones del fabricante | Esquema de supervisor/seguridad, estructura de pruebas, ideas de cinemática esférica (Raven usa un mecanismo esférico, no doble paralelogramo). |
| **cisst / SAW** (JHU) | Bibliotecas de robótica y tiempo real | BSD (sin verificar) | Referencia para la capa de tiempo real; posible dependencia. |
| **ROS 2** | Middleware | Apache-2.0 | Registro, visión, visualización (no seguridad). |
| **SimpleFOC** | Control FOC para gimbal en STM32 | MIT | Referencia/base del firmware de articulación (la placa `eda-ctrl-inversor-foc` ya existe). |
| **OpenCV** | Calibración estéreo, bancos de metrología | Apache-2.0 | Bancos 2 y 4. |

---

## 3. Estrategia de licencias de CET-QUIR

- **Hardware (CAD, planos, BOM, PCB): CERN-OHL-P-2.0** (permisiva). Permite a cualquiera fabricar, modificar y vender, con atribución y aviso de la licencia.
- **Software y firmware: Apache-2.0.** Incluye concesión expresa de las patentes **de los contribuyentes** sobre su propia contribución.
- **Documentación: CC BY 4.0.**

Aviso que debe acompañar a todos los archivos: *«Las licencias CERN-OHL-P-2.0 y Apache-2.0 solo conceden derechos sobre lo que aportan los autores de CET-QUIR. **No cubren ni licencian patentes de terceros**; fabricar o usar este diseño puede infringir patentes vigentes en su jurisdicción. Los autores no garantizan la libertad de operación. Plataforma de investigación de banco: no es un producto sanitario, no está autorizado para uso en personas ni animales.»*

Marcas: no se usan «da Vinci», «EndoWrist», «Xi», «SP», «Firefly» ni ninguna denominación de Intuitive para nombrar piezas o funciones propias; solo se citan como referencia bibliográfica en los documentos.

---

## 4. Acciones de vigilancia pendientes

1. Abrir y leer las reivindicaciones completas de US9259274B2 (pretensión pasiva/capstan) y de las familias de adaptador estéril de Intuitive (US 7,963,913 y continuaciones): hoy **(sin verificar)**.
2. Buscar la familia US/EP equivalente a CN120076901A (RCM por software) y seguir su concesión.
3. Búsqueda específica: «rolling joint» / «rolling contact wrist» surgical instrument, titulares Vanderbilt, KU Leuven, Intuitive, Medtronic, 2010–2026.
4. Búsqueda de reductores cicloidales en articulaciones quirúrgicas y de frenos de muelle con corte de potencia (probable técnica anterior industrial, bajo riesgo).
5. Fechar y archivar (hash + fecha) los archivos CAD de la muñeca de rodillo y de la interfaz de bayoneta como prueba de diseño propio y publicación defensiva.
6. Repetir esta matriz cada 6 meses mientras el proyecto esté activo.
