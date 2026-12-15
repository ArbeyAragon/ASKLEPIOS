// Microhospital lunar ASAC 2026 (Macizo Malapert): interior del domo hospital de 12 m con el quirófano del robot
// CET-QUIR. Media cúpula (corte didáctico y < 0) con membrana inflable, casco de dos capas de dodecaedros de regolito
// y losa sinterizada; esclusa de vehículos con descontaminación (compuertas deslizantes, anillo de CO2 y UV-C), bahía
// exterior del rover ambulancia; dentro: triage y reanimación (camilla, ecógrafo POCUS, monitor), quirófano (mesa,
// maniquí con fantoma y tres trocares, carro de brazos, consola, torre de vídeo), laboratorio, cuarentena, UCI de dos
// camas, almacén, rehabilitación con exoesqueleto e iluminación circadiana. Secuencia de 90 s: la araña lunar entra
// en convoy con el carro de transporte que lleva los tres brazos plegados, descontaminación, la araña descarga cada
// brazo y lo cuelga de su soporte en el carro del quirófano (eventos agarrar/soltar), la consola se conecta y empieza
// la primera teleoperación de prueba (gesto de sutura 3:1 sobre el RCM). Frente −Y, arriba +Z, z = 0 en el suelo del
// domo, mm. Gravedad lunar en el modo físico (1,62 m/s²). Datos del sitio: NASA LRO LOLA (Barker et al. 2021, PGDA)
// y LROC (NASA/GSFC/Arizona State University).
import * as THREE from 'three';
import type { ExampleScript } from '../../exampleScripts';
import { L } from '../../../i18n';
import { componentWorldMatrices } from '../../assembly';
import {
  type Ctx, type V3, type BrazoIds, type DefBrazo, type CargaIds, type QuirofanoIds, type Descarga, EN_HOSP, BRAZOS, ORDEN_DESCARGA, QT, Z_T, INCL,
  R_DOMO, E_MEMBRANA, E_CUBIERTA, ESCLUSA, BAHIA, Z_LUZ, X_CONSOLA, CARRO_T, X_CUNAS, DY_CARGA, Y_ARANA, Z_SOPORTE_TOP, C_DESCARGA as C, DZ_IZADO,
  construirDomoProvisional, construirEsclusa, construirBahiaAmbulancia, construirZonas, construirQuirofanoLunar, construirConsolaLunar,
  construirBrazosEnCarro, pistasTeleoperacion, comprobacionRcm, atMontaje, matDe, filasDescargaLunar, P_VIGA,
} from './_luna-hospital';
import { soloCatalogo, pasoSinGeometria, r4 } from '../quirurgico/_quir-comun';
import { T_GESTO, T_EMBRAGUE } from '../quirurgico/_quir-consola';
import {
  type AranaLunarIds, type Tramo, type ClavePose, type FilaBrazoL, construirAranaLunar, clavesPataL, pistasBrazoLunar, puntoAgarreLunar, PATAS_L, ZA_L, CARRO, V_MARCHA_L,
} from './_luna-comun';

// ---------- traducciones (clave = texto español exacto) ----------
const EN: Record<string, string> = { ...EN_HOSP };
const T = (es: string, en: string): string => { EN[es] = en; return L(es, en); };
const f0 = (v: number) => Math.round(v).toString();
const f1 = (v: number) => v.toFixed(1).replace('.', ',');
const D = Math.PI / 180;

// ---------- grupos y actores ----------
const G_ENT = 'Entorno', G_QUIR = 'Quirófano', G_PAC = 'Paciente', G_ESC = 'Esclusa', G_CARRO = 'Carro', G_ARANA = 'Araña', G_ROBOT = 'CET-QUIR';
EN[G_ENT] = 'Environment'; EN[G_QUIR] = 'Operating room'; EN[G_PAC] = 'Patient'; EN[G_ESC] = 'Airlock'; EN[G_CARRO] = 'Cart'; EN[G_ARANA] = 'Spider'; EN[G_ROBOT] = 'CET-QUIR';

// ---------- línea de tiempo (s) ----------
const T_FIN = 90;
const V_CONVOY = 750; // mm/s (la araña lunar trota a 1 Hz con zancada de 0,75 m; el carro la sigue)
const X_ARANA0 = 15500, DX_CARRO = 2600; // la araña arranca fuera, el carro autónomo la sigue a 2,6 m (barra de remolque hacia ella)
const X_DESCON = 6400; // la araña se detiene aquí (el carro queda en el anillo de descontaminación, x = 9000)
const X_DENTRO = 3300; // salida del túnel hacia el interior
const T_PUERTA = 1.0; // apertura/cierre de una compuerta
const T_DESCON = r4(1.5 + (X_ARANA0 - X_DESCON) / V_CONVOY);
const T_CONV1 = r4(T_DESCON + 4.4);
const T_DENTRO = r4(T_CONV1 + (X_DESCON - X_DENTRO) / V_CONVOY);
const t = {
  ext0: 0.5, // abre la compuerta exterior
  conv0: 1.5, // arranca el convoy
  descon: T_DESCON, // parada en la esclusa
  ext1: r4(T_DESCON + 0.4), // cierra la exterior
  limpieza: r4(T_DESCON + 1.4), // chorros de CO2 y UV-C
  int0: r4(T_DESCON + 3.4), // abre la interior
  conv1: T_CONV1, // el convoy entra en el domo
  dentro: T_DENTRO,
  aranaLista: r4(T_DENTRO + 3.4), // la araña, mirando a +Y, espera en la posición de recogida
  carroListo: r4(T_DENTRO + 6), // el carro aparcado junto al quirófano
  int1: r4(T_DENTRO + 6), // cierra la interior
  ciclo: 14, // descarga de un brazo
  conexion: r4(T_DENTRO + 6 + 3 * 14), // los tres brazos montados: conexión de la consola
  tele: r4(T_DENTRO + 6 + 3 * 14 + 4), // primera teleoperación
};
const T0_CICLO = (i: number) => r4(t.carroListo + t.ciclo * i);
// dentro de un ciclo (C_DESCARGA): alcanzar (0,5–2,5) → agarrar (2,5) → izar (2,5–4) → trasladar (4–8) → bajar (8–9,5) → soltar (9,5) → abrir (9,5–10,5) → volver (10,5–14)
const P_FINAL: V3 = [2600, -300, 0]; // la araña se aparta aquí al terminar

// ---------- araña: poses (marco base en X_ARANA0 mirando a −X) ----------
const rumbo = (abs: number) => { let r = abs + 90; while (r > 180) r -= 360; while (r <= -180) r += 360; return r; }; // rz relativo a la base (−90)
const poseEn = (p: V3, abs: number) => ({ x: r4(p[0] - X_ARANA0), y: r4(p[1]), z: 0, rz: rumbo(abs) });

interface Estado {
  domo?: ReturnType<typeof construirDomoProvisional>; esclusa?: ReturnType<typeof construirEsclusa>; zonas?: Record<string, string>;
  quir?: QuirofanoIds; carga?: CargaIds; consola?: string; torre?: string; arana?: AranaLunarIds; jArana?: string; actores: Record<string, string>;
}
const est = (ctx: Ctx): Estado => (ctx.luna as Estado) ?? (ctx.luna = { actores: {} });
const brazoPor = (k: DefBrazo['k']) => BRAZOS.find((b) => b.k === k)!;

const ex: ExampleScript = {
  id: 'luna-hospital',
  name: T('ASAC-LUNA: microhospital en el domo de 12 m con el quirófano CET-QUIR', 'ASAC-LUNA: microhospital in the 12 m dome with the CET-QUIR operating room'),
  kind: 'assembly',
  category: 'lunar',
  family: T('Base lunar / hospital y quirófano robótico', 'Lunar base / hospital and robotic operating room'),
  summary: T(
    'Interior del domo hospital de doce metros del microhospital lunar permanente del Macizo Malapert (hackathon ASAC 2026): media cúpula didáctica con la membrana inflable y el casco de dos capas de dodecaedros de regolito, esclusa de vehículos con descontaminación, bahía del rover ambulancia, triage y reanimación con ecógrafo POCUS, quirófano con los tres brazos del robot CET-QUIR, su consola y la torre de vídeo, laboratorio, cuarentena, UCI de dos camas, almacén y zona de rehabilitación con exoesqueleto e iluminación circadiana. En noventa segundos la araña lunar entra en convoy con el carro que trae los brazos plegados, pasa la descontaminación, descarga cada brazo y lo cuelga de su soporte sobre la mesa, la consola se conecta y empieza la primera teleoperación de prueba.',
    'Interior of the 12 m hospital dome of the permanent lunar microhospital at the Malapert massif (ASAC 2026 hackathon): a didactic half dome with the inflatable membrane and the two-layer regolith dodecahedron shell, a vehicle airlock with decontamination, the ambulance rover bay, triage and resuscitation with POCUS ultrasound, the operating room with the three arms of the CET-QUIR robot, its console and the video tower, laboratory, quarantine, two-bed ICU, store and a rehabilitation area with an exoskeleton and circadian lighting. In ninety seconds the lunar spider enters in convoy with the cart that brings the folded arms, goes through decontamination, unloads each arm and hangs it from its support over the table, the console connects and the first teleoperation test begins.',
  ),
  howItWorks: T(
    `El hospital es un domo inflable de doce metros y seis de altura cubierto con dos capas de bloques dodecaédricos de regolito compactado, un metro y veinte de blindaje, unas dos coma dos toneladas por metro cuadrado, que detienen la radiación galáctica, los micrometeoritos y amortiguan los ciclos térmicos; la membrana se tensa sobre una red de cables que también sostiene el anillo de iluminación circadiana. Se entra por una esclusa de vehículos de seis coma ocho metros con dos compuertas deslizantes: entre ellas, chorros de CO2 sólido y lámparas UV-C arrancan el polvo electrostático del regolito de patas y ruedas antes de abrir al interior. Dentro, ASAC 2026 pide atención quirúrgica, rehabilitación y apoyo psicológico: triage con ecografía a la cabecera, un quirófano con el robot CET-QUIR teleoperado desde la consola a dos metros y medio o desde la Tierra con latencia de dos coma seis segundos en modo supervisado, laboratorio, cuarentena con presión negativa, UCI de dos camas, almacén y un gimnasio con exoesqueleto de marcha para la pérdida ósea y muscular. Los brazos llegan plegados en el carro de bloques; la araña lunar, con el doble de alcance que su hermana de la playa, cuelga cada uno de su soporte: el centro remoto de cada brazo coincide con su trocar y la cinemática inversa reproduce el gesto de sutura de la consola a escala ${f0(3)} a 1 con gravedad de un sexto.`,
    `The hospital is a 12 m inflatable dome, 6 m high, covered with two layers of compacted-regolith dodecahedral blocks, 1.2 m of shielding, about 2.2 t/m², which stop galactic radiation and micrometeoroids and damp the thermal cycles; the membrane is tensioned over a cable net that also carries the circadian lighting ring. Entry is through a 6.8 m vehicle airlock with two sliding hatches: between them, solid-CO2 jets and UV-C lamps strip the electrostatic regolith dust from legs and wheels before opening to the interior. Inside, ASAC 2026 asks for surgical care, rehabilitation and psychological support: triage with bedside ultrasound, an operating room with the CET-QUIR robot teleoperated from the console 2.5 m away or from Earth with a 2.6 s latency in supervised mode, laboratory, negative-pressure quarantine, a two-bed ICU, a store and a gym with a gait exoskeleton for bone and muscle loss. The arms arrive folded on the block cart; the lunar spider, with twice the reach of its beach sister, hangs each one from its support: the remote centre of each arm coincides with its trocar and the inverse kinematics reproduces the console suturing gesture at 3:1 scale under one-sixth gravity.`,
  ),
  get parts() { return soloCatalogo(['gimbal-gm5208', 'reductor-cicloidal-20', 'gimbal-gm4108h', 'gimbal-gm2804', 'encoder-as5048a', 'guia-mgn12h-300', 'nema17-planetario-19', 'correa-gt2-6', 'nitinol-hilo-0-3', 'tubo-inox-8x0-5', 'camara-ov9281-dual', 'pantalla-5-5-2k', 'seta-emergencia-22', 'rpi-5']); },
  view: [0.9, -1.3, 0.6],
  steps: [
    {
      title: T('El domo hospital: membrana, casco de bloques, losa y luz circadiana', 'The hospital dome: membrane, block shell, slab and circadian light'),
      narration: T(
        `El escenario va en el grupo «Entorno», estático en el modo físico. Sobre la losa de regolito sinterizado de quince metros levantamos la membrana inflable de ${f0(2 * R_DOMO / 1000)} metros de diámetro y ${f0(R_DOMO / 1000)} de altura, pared equivalente de ${f0(E_MEMBRANA)} milímetros, y encima el casco de ${f1(E_CUBIERTA / 1000)} metros que representa las dos capas de dodecaedros de regolito, unos mil quinientos bloques de trescientos kilos, dos coma dos toneladas por metro cuadrado; las ranuras radiales marcan las juntas rellenas de regolito fino. Cortamos la mitad y menor que cero para ver el interior, un corte didáctico: el domo real es completo. A ${f1(Z_LUZ / 1000)} metros cuelga el anillo LED sintonizable de dos mil setecientos a seis mil quinientos kelvin que simula el día terrestre, porque en Malapert el Sol nunca sube de cinco grados y medio. El sitio es real: DEM LOLA de la NASA (Barker et al. 2021, PGDA) e imágenes LROC (NASA/GSFC/Arizona State University).`,
        `The scenery goes in the "Environment" group, static in physics mode. On the 15 m sintered-regolith slab we raise the inflatable membrane, ${(2 * R_DOMO) / 1000} m in diameter and ${R_DOMO / 1000} m high, ${E_MEMBRANA} mm equivalent wall, and over it the ${E_CUBIERTA / 1000} m shell that stands for the two layers of regolith dodecahedra, about 1 500 blocks of 300 kg, 2.2 t/m²; the radial grooves mark the joints filled with fine regolith. We cut the half y < 0 to see the interior, a didactic cut: the real dome is complete. At ${Z_LUZ / 1000} m hangs the tunable LED ring, 2 700 to 6 500 K, which simulates the Earth day, because at Malapert the Sun never rises above 5.5°. The site is real: NASA LOLA DEM (Barker et al. 2021, PGDA) and LROC images (NASA/GSFC/Arizona State University).`,
      ),
      show: 'part',
      run: (cad, ctx) => { est(ctx).domo = construirDomoProvisional(cad, { grupo: G_ENT, mitad: true }); },
    },
    {
      title: T('Esclusa de vehículos con descontaminación y bahía del rover ambulancia', 'Vehicle airlock with decontamination and ambulance rover bay'),
      narration: T(
        `La esclusa sale por +X: un túnel de ${f1((ESCLUSA.x1 - ESCLUSA.x0) / 1000)} metros y ${f1(2 * ESCLUSA.rIn / 1000)} de diámetro interior con suelo plano, dos compuertas deslizantes que suben ${f1(ESCLUSA.carrera / 1000)} metros con juntas prismáticas, actor «Esclusa», y entre ellas el anillo azul de descontaminación: ocho toberas de CO2 sólido y barras UV-C que arrancan el polvo electrostático del regolito, el gran enemigo de las juntas y de los pulmones. Fuera, en la bahía a ${f1(-BAHIA[1] / 1000)} metros del eje, espera el rover ambulancia presurizado de seis ruedas con dos camillas: una emergencia en el campo llega aquí, pasa la esclusa y sigue al triage.`,
        `The airlock exits along +X: a ${((ESCLUSA.x1 - ESCLUSA.x0) / 1000).toFixed(1)} m tunnel, ${((2 * ESCLUSA.rIn) / 1000).toFixed(1)} m inner diameter with a flat floor, two sliding hatches that rise ${(ESCLUSA.carrera / 1000).toFixed(1)} m on prismatic joints, "Airlock" actor, and between them the blue decontamination ring: eight solid-CO2 nozzles and UV-C bars that strip the electrostatic regolith dust, the great enemy of joints and lungs. Outside, in the bay ${(-BAHIA[1] / 1000).toFixed(1)} m off the axis, waits the pressurised six-wheel ambulance rover with two stretchers: a field emergency arrives here, goes through the airlock and on to triage.`,
      ),
      show: 'part',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.actores.esclusa = cad.sequence.actor(T('Esclusa', 'Airlock'), G_ESC, '#3b6ea8');
        e.esclusa = construirEsclusa(cad, { grupo: G_ESC });
        construirBahiaAmbulancia(cad, { grupo: `${G_ENT}/${T('Bahía de la ambulancia', 'Ambulance bay')}` });
      },
    },
    {
      title: T('Triage y reanimación, cuarentena, UCI, laboratorio, almacén y rehabilitación', 'Triage and resuscitation, quarantine, ICU, laboratory, store and rehabilitation'),
      narration: T(
        'Junto a la salida de la esclusa va el triage: camilla de reanimación con ruedas, ecógrafo POCUS en carro, la ecografía a la cabecera que sustituye a la radiología pesada, y monitor multiparamétrico. Al lado, la cabina de cuarentena con paneles transparentes, filtro HEPA y presión negativa. En el lado opuesto la UCI de dos camas con sus monitores, el banco de laboratorio con cabina de guantes, centrífuga, analizador de sangre y microscopio, y el almacén médico con contenedores de material estéril y fármacos. Al fondo, la zona de rehabilitación: cinta de marcha con arnés de descarga y exoesqueleto de cadera y rodilla, una caja conceptual, porque ASAC 2026 pide atención quirúrgica, rehabilitación de la pérdida ósea y muscular y apoyo psicológico, que da la luz circadiana y la vista del paisaje. Todo anclado en subgrupos de «Entorno».',
        'Next to the airlock exit goes triage: a wheeled resuscitation stretcher, a POCUS ultrasound cart, the bedside ultrasound that replaces heavy radiology, and a multiparameter monitor. Beside it, the quarantine cabin with transparent panels, HEPA filter and negative pressure. On the opposite side the two-bed ICU with its monitors, the laboratory bench with glove box, centrifuge, blood analyser and microscope, and the medical store with sterile supplies and drug containers. At the back, the rehabilitation area: a treadmill with body-weight support harness and a hip and knee exoskeleton, a conceptual box, because ASAC 2026 asks for surgical care, rehabilitation of bone and muscle loss and psychological support, provided by the circadian light and the view of the landscape. All grounded in "Environment" subgroups.',
      ),
      show: 'part',
      run: (cad, ctx) => { est(ctx).zonas = construirZonas(cad, { grupo: G_ENT }); },
    },
    {
      title: T('Quirófano: mesa, maniquí con fantoma, tres trocares y el carro de brazos', 'Operating room: table, mannequin with phantom, three trocars and the arm cart'),
      narration: T(
        `La mesa quirúrgica va en (${f1(QT[0] / 1000)}, ${f1(QT[1] / 1000)}) metros con el eje largo según Y y la cabecera hacia +Y, grupo «Quirófano»; sobre ella, en «Paciente», el maniquí de silicona con el fantoma del helper quirúrgico a ${f0(Z_T)} milímetros, el plano de los trocares. Los tres trocares están en x igual a menos cien, cien y cero: el central viene con el fantoma, los laterales son cilindros de trece milímetros inclinados ${f0(INCL)} grados hacia fuera, como sus brazos. El carro de brazos, actor «CET-QUIR», va a la cabecera: plataforma de ochocientos por ochocientos, armario, columna, pluma y el travesaño a ${f1(Z_SOPORTE_TOP / 1000)} metros del que cuelgan los tres soportes, cada uno en el marco inclinado de su brazo con la cara inferior a una décima sobre la viga: aquí se colgarán los brazos.`,
        `The operating table goes at (${(QT[0] / 1000).toFixed(1)}, ${(QT[1] / 1000).toFixed(1)}) m with its long axis along Y and the head towards +Y, "Operating room" group; on it, in "Patient", the silicone mannequin with the phantom from the surgical helper at ${Z_T} mm, the trocar plane. The three trocars are at x equal to −100, 100 and 0: the central one comes with the phantom, the lateral ones are Ø13 cylinders leaning ${INCL}° outward, like their arms. The arm cart, "CET-QUIR" actor, goes at the head: an 800 by 800 deck, cabinet, column, boom and the crossbeam at ${(Z_SOPORTE_TOP / 1000).toFixed(2)} m from which the three supports hang, each in the leaning frame of its arm with its lower face 0.1 mm above the beam: the arms will hang here.`,
      ),
      show: 'part',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.actores.robot = cad.sequence.actor(T('Robot quirúrgico CET-QUIR', 'CET-QUIR surgical robot'), G_ROBOT, '#8e5bd1');
        e.quir = construirQuirofanoLunar(cad, ctx, { grupo: G_QUIR, grupoPaciente: G_PAC, grupoRobot: G_ROBOT });
      },
    },
    {
      title: T('Los tres brazos CET-QUIR llegan plegados en el carro de transporte', 'The three CET-QUIR arms arrive folded on the transport cart'),
      narration: T(
        `El carro de bloques del helper común, actor «Carro», es el vehículo de dos por tres coma dos metros con seis ruedas de malla de seiscientos que en la obra lleva cuatro bloques por viaje; aquí, con el eje largo según X y la barra de remolque hacia la araña, trae los tres brazos del robot quirúrgico en sus cunas, fijadas al chasis: pinzas en C sobre el extremo trasero de cada viga y un poste inclinado que entra treinta milímetros en la plataforma, a ${f0(CARRO.zPlataforma)} de altura. Cada brazo es el constructor completo del ejemplo quirúrgico, sin columna, con las juntas quietas, plegado y frenado para el viaje, y su raíz sin anclar con una junta libre, porque la secuencia lo trasladará. La pose en la cuna es la pose de montaje trasladada en X: mismo ángulo de ${f0(INCL)} grados, misma altura, de modo que el gesto de la araña al recoger y al colgar es idéntico. El carro empieza fuera, a ${f1((X_ARANA0 + DX_CARRO) / 1000)} metros del centro del domo.`,
        `The block cart from the common helper, "Cart" actor, is the 2 by 3.2 m vehicle with six Ø600 mesh wheels that on site carries four blocks per trip; here, with its long axis along X and the tow bar towards the spider, it brings the three arms of the surgical robot in their cradles, fixed to the chassis: C-clamps over the rear end of each beam and a leaning post that enters 30 mm into the ${CARRO.zPlataforma} mm high deck. Each arm is the complete constructor of the surgical example, without column, with its joints still, folded and braked for the trip, and its root unanchored with a free joint, because the sequence will move it. The cradle pose is the mounting pose translated along X: same ${INCL}° lean, same height, so the spider gesture when picking and when hanging is identical. The cart starts outside, ${((X_ARANA0 + DX_CARRO) / 1000).toFixed(1)} m from the dome centre.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.actores.carro = cad.sequence.actor(T('Carro de transporte', 'Transport cart'), G_CARRO, '#e0a030');
        e.carga = construirBrazosEnCarro(cad, ctx, { grupoCarro: G_CARRO, grupoRobot: G_ROBOT });
      },
    },
    {
      title: T('Consola del cirujano y torre de vídeo', 'Surgeon console and video tower'),
      narration: T(
        `La consola del cirujano se coloca a ${f1(-X_CONSOLA / 1000)} metros de la mesa, girada para que el cirujano mire hacia ella: estructura de perfil de aluminio, reposabrazos con la seta, visor estéreo con sus dos pantallas, pedales, Raspberry Pi 5, todo del helper de la consola; los dos mandos maestros van como envolventes, porque los mandos completos suman trescientos cincuenta kilobytes y ciento cuarenta mil triángulos y con los tres brazos y la araña el documento pasaría del límite; el ejemplo del quirófano terrestre los tiene completos. En la Luna el cirujano puede estar aquí o en la Tierra: con dos coma seis segundos de ida y vuelta la cirugía se teleopera en modo supervisado, con el robot ejecutando primitivas locales. La torre de vídeo con el ordenador de visión estéreo y el monitor va junto al carro de brazos, en el grupo «Quirófano».`,
        `The surgeon console is placed ${(-X_CONSOLA / 1000).toFixed(1)} m from the table, turned so the surgeon faces it: aluminium-profile frame, armrest with the emergency stop, stereo viewer with its two displays, pedals, Raspberry Pi 5, all from the console helper; the two master controllers go as envelopes, because the complete masters add 350 KB and 140 000 triangles and with the three arms and the spider the document would exceed the limit; the terrestrial operating-room example has them complete. On the Moon the surgeon may be here or on Earth: with a 2.6 s round trip the surgery is teleoperated in supervised mode, the robot executing local primitives. The video tower with the stereo-vision computer and the monitor goes next to the arm cart, in the "Operating room" group.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        const e = est(ctx);
        const c = construirConsolaLunar(cad, ctx, { grupoRobot: G_ROBOT, grupoSala: G_QUIR });
        e.consola = c.consola; e.torre = c.torre;
      },
    },
    {
      title: T('La araña lunar, fuera de la esclusa', 'The lunar spider, outside the airlock'),
      narration: T(
        `La araña lunar del helper común es la CET-ARAÑA de la playa escalada por dos: patas de un metro y veinte, cadera a ${f1(ZA_L / 1000)} metros, torso de mil doscientos por ochocientos entre uno coma uno y uno coma seis metros, recubrimiento MLI gris dorado, dos brazos de un metro trescientos de alcance con pinzas de dedos deslizantes que abren trescientos milímetros, módulo dorsal libre. Va en el actor «Araña», empieza fuera, a ${f1(X_ARANA0 / 1000)} metros del centro mirando al túnel, con una junta libre para su recorrido; las doce juntas de las patas no llevan accionamientos: seguirán pistas de marcha generadas con los tramos en que camina, trote a un hercio.`,
        `The lunar spider from the common helper is the beach CET-ARAÑA scaled by two: 1.2 m legs, hip at ${(ZA_L / 1000).toFixed(2)} m, a 1 200 by 800 torso between 1.1 and 1.6 m, gold-grey MLI cladding, two arms with 1.3 m reach and sliding-finger grippers that open 300 mm, free dorsal module. It goes in the "Spider" actor, starts outside, ${(X_ARANA0 / 1000).toFixed(1)} m from the centre facing the tunnel, with a free joint for its route; the twelve leg joints carry no drivers: they will follow gait tracks generated from the intervals in which it walks, a 1 Hz trot.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.actores.arana = cad.sequence.actor(T('Araña lunar', 'Lunar spider'), G_ARANA, '#f28c28');
        e.arana = construirAranaLunar(cad, ctx, { at: { x: X_ARANA0, y: 0, z: 0, rz: -90 }, grupo: G_ARANA, modulo: 'libre', animPatas: false });
        e.jArana = cad.joint({ type: 'free', parent: '', child: e.arana.raiz, origin: [X_ARANA0, 0, 0], axis: 'z', name: T('Recorrido de la araña', 'Spider path') });
      },
    },
    {
      title: T('Secuencia 1: el convoy por la esclusa y la descontaminación', 'Sequence 1: the convoy through the airlock and decontamination'),
      narration: T(
        `Abrimos la secuencia de ${f0(T_FIN)} segundos con gravedad lunar, uno coma seis dos metros por segundo al cuadrado, y polvo balístico. La compuerta exterior sube en un segundo y el convoy arranca a ${f1(V_CONVOY / 1000)} metros por segundo: la araña delante y el carro autónomo siguiéndola a ${f1(DX_CARRO / 1000)} metros, con las ruedas girando lo que recorren; a los ${f1(t.descon)} segundos se detienen dentro del túnel, el carro bajo el anillo. Se cierra la exterior, tres segundos de CO2 y UV-C, se abre la interior y el convoy entra en el domo. La araña gira para mirar a +Y y se coloca en la posición de recogida; el carro sigue solo hasta aparcar junto al quirófano a los ${f0(t.carroListo)} segundos, y la compuerta interior se cierra. Las patas caminan solo en los tramos en que el cuerpo se mueve.`,
        `We open the ${T_FIN} s sequence with lunar gravity, 1.62 m/s², and ballistic dust. The outer hatch rises in one second and the convoy sets off at ${(V_CONVOY / 1000).toFixed(2)} m/s: the spider ahead and the autonomous cart following ${(DX_CARRO / 1000).toFixed(1)} m behind, its wheels turning with the distance covered; at ${t.descon} s they stop inside the tunnel, the cart under the ring. The outer hatch closes, three seconds of CO2 and UV-C, the inner one opens and the convoy enters the dome. The spider turns to face +Y and takes the pick-up position; the cart continues alone to park beside the operating room at ${t.carroListo} s, and the inner hatch closes. The legs walk only in the intervals in which the body moves.`,
      ),
      show: 'sim',
      run: (cad, ctx) => {
        const e = est(ctx), a = e.arana!, cg = e.carga!, es = e.esclusa!;
        cad.sequence.set({ duration: T_FIN, loop: true });
        cad.sequence.physics({ enabled: false, gravity: 1.62, friction: 0.6, stiffness: 200, damping: 20, dust: 150 });
        cad.sequence.phase(T('Esclusa y descontaminación', 'Airlock and decontamination'), 0, t.carroListo, '#3b6ea8');
        cad.sequence.phase(T('Descarga y montaje', 'Unloading and mounting'), t.carroListo, t.conexion, '#e0a030');
        cad.sequence.phase(T('Conexión', 'Connection'), t.conexion, t.tele, '#8e5bd1');
        cad.sequence.phase(T('Primera teleoperación', 'First teleoperation'), t.tele, T_FIN, '#e05a4e');
        // compuertas
        cad.sequence.track(es.jExt, [{ t: 0, v: 0 }, { t: t.ext0, v: 0 }, { t: t.ext0 + T_PUERTA, v: ESCLUSA.carrera }, { t: t.ext1, v: ESCLUSA.carrera }, { t: t.ext1 + T_PUERTA, v: 0 }, { t: T_FIN, v: 0 }], T('Compuerta exterior', 'Outer hatch'));
        cad.sequence.track(es.jInt, [{ t: 0, v: 0 }, { t: t.int0, v: 0 }, { t: t.int0 + T_PUERTA, v: ESCLUSA.carrera }, { t: t.int1, v: ESCLUSA.carrera }, { t: t.int1 + T_PUERTA, v: 0 }, { t: T_FIN, v: 0 }], T('Compuerta interior', 'Inner hatch'));
        // araña: recorrido de entrada (las claves de la descarga se añaden en el paso siguiente)
        const pos = cg.pos;
        const k0 = ORDEN_DESCARGA[0];
        const posesA: ClavePose[] = [
          { t: 0, pose: poseEn([X_ARANA0, 0, 0], -90) }, { t: t.conv0, pose: poseEn([X_ARANA0, 0, 0], -90), ease: 'linear' },
          { t: t.descon, pose: poseEn([X_DESCON, 0, 0], -90) }, { t: t.conv1, pose: poseEn([X_DESCON, 0, 0], -90), ease: 'linear' },
          { t: t.dentro, pose: poseEn([X_DENTRO, 0, 0], -90) }, { t: t.aranaLista, pose: poseEn(pos[k0].S1, 180) },
        ];
        ctx.posesArana = posesA;
        ctx.tramosArana = [{ t0: t.conv0, t1: t.descon }, { t0: t.conv1, t1: t.dentro }, { t0: t.dentro, t1: t.aranaLista }] as Tramo[];
        // carro: sigue a la araña y aparca junto al quirófano
        const pc = (x: number, y: number, rz = 0) => ({ x: r4(x - CARRO_T[0]), y: r4(y - CARRO_T[1]), z: 0, rz });
        const clavesC: ClavePose[] = [
          { t: 0, pose: pc(X_ARANA0 + DX_CARRO, 0) }, { t: t.conv0, pose: pc(X_ARANA0 + DX_CARRO, 0), ease: 'linear' },
          { t: t.descon, pose: pc(X_DESCON + DX_CARRO, 0) }, { t: t.conv1, pose: pc(X_DESCON + DX_CARRO, 0), ease: 'linear' },
          { t: t.dentro, pose: pc(X_DENTRO + DX_CARRO, 0) }, { t: r4(t.dentro + 1.5), pose: pc(4600, 0, 0) }, { t: r4(t.dentro + 3.7), pose: pc(3300, 1600, -35) },
          { t: t.carroListo, pose: pc(CARRO_T[0], CARRO_T[1], 0) }, { t: T_FIN, pose: pc(CARRO_T[0], CARRO_T[1], 0) },
        ];
        cad.sequence.pose(cg.jCarro, clavesC, T('Recorrido del carro', 'Cart path'));
        // ruedas: giro acumulado según la distancia recorrida (Ø600)
        let s = 0;
        const giros = clavesC.map((k, i) => { if (i) { const a = clavesC[i - 1].pose, b = k.pose; s += Math.hypot(b.x - a.x, b.y - a.y); } return r4(s / CARRO.rRueda / D); });
        cg.jRuedas.forEach((j, i) => cad.sequence.track(j, clavesC.map((k, n) => ({ t: k.t, v: giros[n], ease: k.ease })), T(`Rueda ${i + 1}`, `Wheel ${i + 1}`)));
        cad.sequence.event({ t: t.ext0, label: T('Compuerta exterior: abre', 'Outer hatch: opens'), kind: 'note', actorId: e.actores.esclusa });
        cad.sequence.event({ t: t.descon, label: T('Convoy detenido en la esclusa', 'Convoy stopped in the airlock'), kind: 'dock', actorId: e.actores.arana });
        cad.sequence.event({ t: t.limpieza, label: T('Descontaminación: CO2 sólido y UV-C contra el polvo', 'Decontamination: solid CO2 and UV-C against the dust'), kind: 'note', actorId: e.actores.esclusa });
        cad.sequence.event({ t: t.int0, label: T('Compuerta interior: abre', 'Inner hatch: opens'), kind: 'note', actorId: e.actores.esclusa });
        cad.sequence.event({ t: t.carroListo, label: T('Carro aparcado junto al quirófano', 'Cart parked beside the operating room'), kind: 'dock', actorId: e.actores.carro });
        void a;
      },
    },
    {
      title: T('Secuencia 2: la araña descarga los tres brazos y los cuelga de sus soportes', 'Sequence 2: the spider unloads the three arms and hangs them from their supports'),
      narration: T(
        `Cada brazo tarda ${f0(t.ciclo)} segundos. La araña, mirando a +Y con la cuna a ${f1(DY_CARGA / 1000)} metros delante, baja la pinza derecha sobre la viga del brazo, con los dedos a lo largo de ella, luz de doscientos, y la izquierda acompaña abierta junto a la guía; cierra, evento «agarrar», iza el brazo ${f0(DZ_IZADO)} milímetros y camina de lado hasta colocarse bajo el soporte, con el brazo siguiendo su misma trayectoria; baja hasta que la viga toca el soporte, evento «soltar», abre y vuelve a la cuna siguiente. Las pistas de pose del brazo y de la araña comparten los instantes de las claves, así que se interpolan igual y el brazo llega exactamente a su pose de montaje: raíz en el punto que lleva el centro remoto al trocar. Orden: pinza, cámara, portaagujas, de la cuna más cercana a la más lejana. Al terminar la araña se aparta.`,
        `Each arm takes ${t.ciclo} s. The spider, facing +Y with the cradle ${(DY_CARGA / 1000).toFixed(1)} m ahead, lowers its right gripper onto the arm beam, fingers along it, 200 mm opening, while the left one accompanies open next to the guide; it closes, "pick" event, lifts the arm ${DZ_IZADO} mm and walks sideways until it stands under the support, the arm following the same trajectory; it lowers until the beam touches the support, "drop" event, opens and returns to the next cradle. The arm and spider pose tracks share the key instants, so they interpolate alike and the arm arrives exactly at its mounting pose: root at the point that takes the remote centre to the trocar. Order: grasper, camera, needle driver, from the nearest cradle to the farthest. When finished the spider steps aside.`,
      ),
      show: 'sim',
      run: (cad, ctx) => {
        const e = est(ctx), a = e.arana!, cg = e.carga!;
        const posesA = ctx.posesArana as ClavePose[];
        const tramos = ctx.tramosArana as Tramo[];
        const filas: Record<'der' | 'izq', FilaBrazoL[]> = { der: [], izq: [] };
        ORDEN_DESCARGA.forEach((k, i) => {
          const t0 = T0_CICLO(i);
          const p: Descarga = cg.pos[k];
          const d: V3 = [r4(p.S2[0] - p.S1[0]), r4(p.S2[1] - p.S1[1]), 0];
          const sig = i + 1 < ORDEN_DESCARGA.length ? cg.pos[ORDEN_DESCARGA[i + 1]].S1 : P_FINAL;
          // araña: en S1 hasta izar, traslado a S2, bajada, vuelta a la cuna siguiente
          posesA.push({ t: t0 + C.izado, pose: poseEn(p.S1, 180), ease: 'smooth' }, { t: t0 + C.llega, pose: poseEn(p.S2, 180) }, { t: t0 + C.abre, pose: poseEn(p.S2, 180) }, { t: t0 + C.vuelve, pose: poseEn(sig, 180) });
          tramos.push({ t0: t0 + C.izado, t1: t0 + C.llega }, { t0: t0 + C.abre, t1: t0 + C.vuelve });
          // brazo: misma trayectoria (claves en los mismos instantes), con el izado
          cad.sequence.pose(cg.jBrazos[k], [
            { t: 0, pose: { x: 0, y: 0, z: 0 } }, { t: t0 + C.agarra, pose: { x: 0, y: 0, z: 0 } }, { t: t0 + C.izado, pose: { x: 0, y: 0, z: DZ_IZADO } },
            { t: t0 + C.llega, pose: { x: d[0], y: d[1], z: DZ_IZADO } }, { t: t0 + C.baja, pose: { x: d[0], y: d[1], z: 0 } }, { t: T_FIN, pose: { x: d[0], y: d[1], z: 0 } },
          ], T(`Traslado · ${brazoPor(k).es}`, `Transfer · ${brazoPor(k).en}`));
          const g = filasDescargaLunar(t0, p.S1, new THREE.Vector3(...P_VIGA).applyMatrix4(matDe(p.cuna)).toArray() as V3);
          filas.der.push(...g.der); filas.izq.push(...g.izq);
          cad.sequence.event({ t: t0 + C.agarra, label: T(`Agarra la viga: ${brazoPor(k).es}`, `Grabs the beam: ${brazoPor(k).en}`), kind: 'pick', actorId: e.actores.arana });
          cad.sequence.event({ t: t0 + C.baja, label: T(`Colgado del soporte: ${brazoPor(k).es}`, `Hung from its support: ${brazoPor(k).en}`), kind: 'drop', actorId: e.actores.arana });
        });
        posesA.push({ t: T_FIN, pose: poseEn(P_FINAL, 180) });
        cad.sequence.pose(e.jArana!, posesA, T('Recorrido de la araña', 'Spider path'));
        pistasBrazoLunar(cad, a.brazos.der, filas.der, T('Brazo derecho', 'Right arm'));
        pistasBrazoLunar(cad, a.brazos.izq, filas.izq, T('Brazo izquierdo', 'Left arm'));
        for (const q of PATAS_L) {
          const ids = a.patas[q.k];
          const k = clavesPataL(ids, tramos, [{ t: 0, v: ZA_L }], T_FIN);
          cad.sequence.track(ids.jAbd, k.abd, `${q.k} ${T('abducción', 'abduction')}`);
          cad.sequence.track(ids.jCadera, k.cadera, `${q.k} ${T('cadera', 'hip')}`);
          cad.sequence.track(ids.jRodilla, k.rodilla, `${q.k} ${T('rodilla', 'knee')}`);
        }
      },
    },
    {
      title: T('Secuencia 3: conexión de la consola y primera teleoperación; comprobación numérica', 'Sequence 3: console connection and first teleoperation; numerical check'),
      narration: T(
        `Con los tres brazos colgados, a los ${f0(t.conexion)} segundos se conectan la fibra y la alimentación de la consola, evento «acoplar», la torre de vídeo recibe el estéreo y el supervisor pasa a habilitado. A los ${f0(t.tele)} segundos empieza la prueba: las juntas de cada brazo, quietas hasta entonces, siguen pistas calculadas cada cuatro décimas de segundo con la cinemática inversa sobre el centro remoto a partir del gesto de sutura de la consola a escala tres a uno, con el mismo embrague a ${f1(T_EMBRAGUE)} segundos y periodo de ${f0(T_GESTO)}; la cámara apunta entre las puntas. Comprobamos con el árbol de juntas que cada raíz llega a su pose de montaje, que la viga queda a una décima bajo su soporte y que el eje de cada instrumento pasa por su trocar en todo el gesto; los resultados quedan en el contexto del ejemplo.`,
        `With the three arms hung, at ${t.conexion} s the console fibre and power are connected, "dock" event, the video tower receives the stereo feed and the supervisor goes to enabled. At ${t.tele} s the test begins: the joints of each arm, still until then, follow tracks computed every 0.4 s with the inverse kinematics about the remote centre from the console suturing gesture at 3:1 scale, with the same clutch at ${T_EMBRAGUE} s and ${T_GESTO} s period; the camera aims between the tips. We check with the joint tree that each root reaches its mounting pose, that the beam ends 0.1 mm under its support and that each instrument axis passes through its trocar throughout the gesture; the results are stored in the example context.`,
      ),
      show: 'sim',
      run: (cad, ctx) => {
        const e = est(ctx), cg = e.carga!;
        cad.sequence.event({ t: t.conexion + 1, label: T('Consola conectada: fibra y alimentación', 'Console connected: fibre and power'), kind: 'dock', actorId: e.actores.robot });
        cad.sequence.event({ t: t.conexion + 2.5, label: T('Torre de vídeo: imagen estéreo del endoscopio', 'Video tower: stereo endoscope image'), kind: 'detect', actorId: e.actores.robot });
        cad.sequence.event({ t: t.tele, label: T('Supervisor habilitado: primera teleoperación', 'Supervisor enabled: first teleoperation'), kind: 'charge', actorId: e.actores.robot });
        pistasTeleoperacion(cad, cg.brazos, t.tele, T_FIN);
        // burbujas numeradas (una por hito, en los instantes de las pistas y eventos; nunca más de dos a la vez)
        const burbujas: { t: number; dur: number; text: string; textEn: string; actorId?: string; componentId?: string }[] = [
          { t: t.ext0, dur: 3, actorId: e.actores.esclusa, text: `La compuerta exterior de la esclusa sube ${f1(ESCLUSA.carrera / 1000)} m`, textEn: `The outer airlock hatch rises ${(ESCLUSA.carrera / 1000).toFixed(1)} m` },
          { t: r4(t.conv0 + 0.5), dur: 4, actorId: e.actores.arana, text: `El convoy arranca: la araña lunar trota a ${(V_CONVOY / 1000).toFixed(2).replace('.', ',')} m/s y el carro con los tres brazos plegados la sigue a ${f1(DX_CARRO / 1000)} m`, textEn: `The convoy sets off: the lunar spider trots at ${(V_CONVOY / 1000).toFixed(2)} m/s and the cart with the three folded arms follows ${(DX_CARRO / 1000).toFixed(1)} m behind` },
          { t: t.descon, dur: 3, actorId: e.actores.arana, text: 'Convoy detenido en la esclusa; la compuerta exterior se cierra', textEn: 'Convoy stopped in the airlock; the outer hatch closes' },
          { t: t.limpieza, dur: 3, actorId: e.actores.esclusa, text: 'Descontaminación: chorros de CO2 sólido y lámparas UV-C arrancan el polvo de patas y ruedas', textEn: 'Decontamination: solid-CO2 jets and UV-C lamps strip the dust from legs and wheels' },
          { t: t.int0, dur: 4, actorId: e.actores.esclusa, text: `La compuerta interior se abre y el convoy entra en el domo (${f1((X_DESCON - X_DENTRO) / 1000)} m más)`, textEn: `The inner hatch opens and the convoy enters the dome (${((X_DESCON - X_DENTRO) / 1000).toFixed(1)} m more)` },
          { t: t.aranaLista, dur: 2.5, actorId: e.actores.arana, text: 'La araña gira hacia +Y y espera en la posición de recogida', textEn: 'The spider turns to +Y and waits at the pick-up position' },
          { t: t.carroListo, dur: 3, actorId: e.actores.carro, text: 'Carro aparcado junto al quirófano; la compuerta interior se cierra', textEn: 'Cart parked beside the operating room; the inner hatch closes' },
          ...ORDEN_DESCARGA.map((k, i) => ({
            t: r4(T0_CICLO(i) + C.agarra), dur: 6, componentId: cg.brazos[k].raiz,
            text: `Montaje ${i + 1}/3 · ${brazoPor(k).es}: agarra la viga, iza ${f0(DZ_IZADO)} mm, camina de lado y lo cuelga de su soporte sobre la mesa`,
            textEn: `Mounting ${i + 1}/3 · ${brazoPor(k).en}: grabs the beam, lifts ${DZ_IZADO} mm, walks sideways and hangs it from its support over the table`,
          })),
          { t: r4(t.conexion + 1), dur: 3, actorId: e.actores.robot, text: 'Consola conectada: fibra óptica y alimentación del CET-QUIR', textEn: 'Console connected: optical fibre and power for CET-QUIR' },
          { t: r4(t.conexion + 2.5), dur: 3, actorId: e.actores.robot, text: 'La torre de vídeo recibe la imagen estéreo del endoscopio', textEn: 'The video tower receives the stereo endoscope image' },
          { t: t.tele, dur: 4, actorId: e.actores.robot, text: `Supervisor habilitado: primera teleoperación de prueba desde la consola (latencia Tierra ${f1(2.6)} s en modo supervisado)`, textEn: 'Supervisor enabled: first teleoperation test from the console (Earth latency 2.6 s in supervised mode)' },
          { t: r4(t.tele + T_EMBRAGUE + 1), dur: 5, componentId: cg.brazos.der.raiz, text: `Gesto de sutura a escala 3:1 sobre el centro remoto de cada trocar, periodo ${f0(T_GESTO)} s`, textEn: `Suturing gesture at 3:1 scale about the remote centre of each trocar, ${T_GESTO} s period` },
        ];
        burbujas.forEach((b, i) => cad.sequence.bubble({ ...b, n: i + 1 }));
        // comprobación numérica con el árbol de juntas
        const doc = cad.doc();
        const Wfin = componentWorldMatrices(doc, T_FIN - 0.5);
        const brazos = BRAZOS.map((b) => {
          const ids: BrazoIds = cg.brazos[b.k];
          const M = Wfin.get(ids.raiz) ?? new THREE.Matrix4();
          const raiz = new THREE.Vector3().setFromMatrixPosition(M);
          const at = atMontaje(b);
          const vigaTop = new THREE.Vector3(0, -20, 1480).applyMatrix4(M);
          const vigaTopEsperada = new THREE.Vector3(0, -20, 1480).applyMatrix4(matDe(at));
          return { k: b.k, errorRaiz: r4(raiz.distanceTo(new THREE.Vector3(at.x, at.y, at.z))), errorViga: r4(vigaTop.distanceTo(vigaTopEsperada)), holguraSoporte: 0.1, cunaX: X_CUNAS[b.k], vigaMontaje: cg.pos[b.k].vigaMontaje.map(r4) };
        });
        const t0 = T0_CICLO(0) + C.agarra;
        const vigaCuna = new THREE.Vector3(...P_VIGA).applyMatrix4(matDe(cg.pos[ORDEN_DESCARGA[0]].cuna));
        const pinzaDer = puntoAgarreLunar(doc, e.arana!.brazos.der.palma, t0);
        ctx.comprobacion = {
          brazos, rcm: comprobacionRcm([0, 1.9, 2.8, 3.7, 4.6, 5.5, 6.4]), distanciaPinzaViga: r4(pinzaDer.distanceTo(vigaCuna)), dyCarga: DY_CARGA, yArana: Y_ARANA,
          tiempos: { ...t, finTeleoperacion: T_FIN }, problemas: cad.sequence.check(),
        };
      },
    },
    pasoSinGeometria(
      T('Ensamble general: seis actores y el escenario', 'General assembly: six actors and the scenery'),
      T(
        'Ensamble general. El escenario, losa, membrana, casco, anillo de luz, zonas clínicas y la bahía del rover, queda en «Entorno»; la mesa y la torre en «Quirófano» y el maniquí con el fantoma y los trocares en «Paciente», grupos que las comprobaciones de interferencias ignoran. Los actores: «Esclusa» con sus dos compuertas, «Carro» con las cunas, «Araña» con sus doce juntas de pata y dos brazos, y «CET-QUIR» con el carro de brazos, los tres brazos y la consola: las piezas de un mismo actor no chocan entre sí en el modo físico, así que los brazos colgados y el carro conviven. A tiempo cero los brazos están en sus cunas y el convoy fuera: cero interferencias.',
        'General assembly. The scenery, slab, membrane, shell, light ring, clinical areas and the rover bay, stays in "Environment"; the table and the tower in "Operating room" and the mannequin with the phantom and the trocars in "Patient", groups the interference checks ignore. The actors: "Airlock" with its two hatches, "Cart" with the cradles, "Spider" with its twelve leg joints and two arms, and "CET-QUIR" with the arm cart, the three arms and the console: parts of one actor do not collide with each other in physics mode, so the hung arms and the cart coexist. At time zero the arms are in their cradles and the convoy outside: zero interferences.',
      ),
    ),
    pasoSinGeometria(
      T('Simulación: 90 segundos, de la esclusa a la primera sutura', 'Simulation: 90 seconds, from the airlock to the first suture'),
      T(
        `Simulación. Fases: esclusa y descontaminación hasta los ${f0(t.carroListo)} segundos, descarga y montaje hasta los ${f0(t.conexion)}, conexión y teleoperación hasta los ${f0(T_FIN)}. En el modo físico la gravedad es la lunar, los grupos del entorno son estáticos, los cuerpos de los actores con junta libre son cinemáticos y arrastran lo que tocan, las juntas siguen sus pistas como motores de posición, y el polvo salta en trayectorias balísticas largas, sin nube, donde las patas y las ruedas rozan la losa: en la Luna no hay aire que lo sostenga. Las claves de la teleoperación, una cada cuatro décimas, y las de la marcha caben en el documento gracias a la inserción compacta de las piezas.`,
        `Simulation. Phases: airlock and decontamination until ${t.carroListo} s, unloading and mounting until ${t.conexion} s, connection and teleoperation until ${T_FIN} s. In physics mode gravity is lunar, the environment groups are static, the actor bodies with free joints are kinematic and drag what they touch, the joints follow their tracks as position motors, and dust jumps in long ballistic arcs, with no cloud, where legs and wheels scrape the slab: on the Moon there is no air to hold it. The teleoperation keys, one every 0.4 s, and the gait keys fit in the document thanks to the compact insertion of the parts.`,
      ),
      'sim',
    ),
  ],
  en: EN,
};
void V_MARCHA_L;

export default ex;
