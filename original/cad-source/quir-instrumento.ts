// Robot quirúrgico CET-QUIR: instrumento Ø8 × 350 en detalle. Carcasa Ø80 con cuatro tambores Ø10, interfaz de
// cambio rápido propia (cuatro discos de arrastre con engrane cuadrado y bayoneta de tres lengüetas), tubo de acero
// inoxidable Ø8 × 0,5, muñeca de rodillo de dos grados de libertad (cabeceo y guiñada) con pasadores Ø1, dos
// mordazas y cuatro tendones de nitinol superelástico Ø0,3 en vainas PTFE. Diseño propio: no replica la interfaz
// ni la muñeca EndoWrist (US5792135, 1998→2018, sin verificar); libertad de operación no garantizada.
// Eje del instrumento en +Z, z = 0 en la base del documento (la cara de cambio rápido queda en z = 6).
import type { ExampleScript } from '../../exampleScripts';
import { L } from '../../../i18n';
import {
  type Ctx, type EstadoInstrumento, EN_COMUN, nuevoInstrumento, faseInstrumento, pasoSinGeometria, soloCatalogo,
  D_TUBO, E_TUBO, L_TUBO, D_CARCASA, H_CARCASA, D_TAMBOR, D_TENDON, D_VAINA, R_TENDON, Z_PITCH, Z_YAW, Z_MORDAZA, AMPL_INSTR,
} from './_quir-comun';

// ---------- traducciones (clave = texto español exacto) ----------
const EN: Record<string, string> = { ...EN_COMUN };
const T = (es: string, en: string): string => { EN[es] = en; return L(es, en); };

const Z0 = 6; // la cara de cambio rápido (con los discos debajo) queda sobre z = 0
const est = (ctx: Ctx): EstadoInstrumento => (ctx.instr as EstadoInstrumento) ?? (ctx.instr = nuevoInstrumento({ nombre: T('Pinza de agarre CET-QUIR', 'CET-QUIR grasper'), grupo: '', tipo: 'pinza', at: { z: Z0 }, anim: true, subgrupos: true }));

// ---------- números de la narración ----------
const F_TENDON = 20; // N, tensión de trabajo del tendón
const BRAZO_TENDON = R_TENDON; // mm: el tendón actúa a 2,5 mm del eje de la mordaza
const L_AGARRE = 9.5; // mm: punto de agarre a media hoja (19 mm)
const F_PUNTA = (F_TENDON * BRAZO_TENDON) / L_AGARRE; // ≈ 5,3 N
const DEF_MAX = 0.04; // deformación superelástica admisible en servicio continuo (plateau a ≈ 6–8 %)
const R_MIN = D_TENDON / (2 * DEF_MAX); // 3,75 mm
const f1 = (v: number) => v.toFixed(1).replace('.', ',');

const ex: ExampleScript = {
  id: 'quir-instrumento',
  name: T('CET-QUIR: instrumento con tendones de nitinol', 'CET-QUIR: instrument with nitinol tendons'),
  kind: 'assembly',
  category: 'quirurgico',
  family: T('Robot quirúrgico', 'Surgical robot'),
  summary: T(
    'Instrumento laparoscópico Ø8 × 350 del robot quirúrgico open source CET-QUIR: carcasa con cuatro tambores Ø10, interfaz de cambio rápido propia con discos de arrastre de engrane cuadrado y bayoneta, tubo de acero inoxidable, muñeca de rodillo de dos grados de libertad con pasadores Ø1, mordazas de pinza y cuatro tendones de nitinol superelástico Ø0,3 en vainas PTFE. Animación de cabeceo ±70°, guiñada ±70° y apertura 0–60°.',
    'Ø8 × 350 laparoscopic instrument of the open-source CET-QUIR surgical robot: housing with four Ø10 capstans, own quick-change interface with square-drive discs and bayonet, stainless steel tube, two-degree-of-freedom rolling wrist with Ø1 pins, grasper jaws and four Ø0.3 superelastic nitinol tendons in PTFE sheaths. Animation of pitch ±70°, yaw ±70° and 0–60° opening.',
  ),
  howItWorks: T(
    'Cuatro motores gimbal del adaptador estéril giran los discos de arrastre; cada disco mueve un tambor que tira de un tendón de nitinol por el interior del tubo. Dos tendones antagonistas cabecean la muñeca y los otros dos, actuando sobre las mordazas, dan la guiñada (los dos en el mismo sentido) y la apertura (en sentidos opuestos). Con 20 N en el tendón la mordaza aprieta unos 5 N.',
    'Four gimbal motors in the sterile adapter turn the drive discs; each disc moves a capstan that pulls a nitinol tendon through the tube. Two antagonistic tendons pitch the wrist and the other two, acting on the jaws, give yaw (both in the same direction) and opening (in opposite directions). With 20 N in the tendon the jaw grips about 5 N.',
  ),
  get parts() { return soloCatalogo(['nitinol-hilo-0-3', 'tubo-inox-8x0-5', 'gimbal-gm2804', 'encoder-as5048a']); },
  view: [1, -0.8, 0.5],
  steps: [
    {
      title: T('Carcasa con cuatro tambores Ø10', 'Housing with four Ø10 capstans'),
      narration: T(
        `La carcasa es una copa de ${D_CARCASA} milímetros de diámetro y ${H_CARCASA} de alto, impresa, que se muestra con una ventana lateral para ver el interior. En el Sketch «Planta de la carcasa» dibujamos el círculo de ${D_CARCASA} y, como construcción, los cuatro tambores de ${D_TAMBOR} milímetros en un cuadrado de treinta y seis de lado; extruimos la base cuatro milímetros, añadimos la pared y la tapa con el paso del tubo. Cada tambor de latón, de veinte de alto, enrolla un tendón: una vuelta y media de hilo basta para el recorrido de ±70 grados de la muñeca.`,
        `The housing is a printed cup ${D_CARCASA} mm in diameter and ${H_CARCASA} tall, shown with a side window to see inside. In the "Housing plan" sketch we draw the ${D_CARCASA} circle and, as construction, the four ${D_TAMBOR} mm capstans on a 36 mm square; we extrude the base 4 mm, add the wall and the lid with the tube passage. Each 20 mm tall brass capstan winds one tendon: one and a half turns of wire are enough for the wrist's ±70 degree travel.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'carcasa'),
    },
    {
      title: T('Interfaz de cambio rápido: discos de arrastre y bayoneta', 'Quick-change interface: drive discs and bayonet'),
      narration: T(
        'Bajo la base van los cuatro discos de arrastre: en el Sketch «Discos de arrastre» dibujamos cuatro círculos de catorce milímetros en el mismo cuadrado de treinta y seis y los extruimos tres; cada uno lleva un engrane cuadrado de seis por seis que entra en el eje del motor del adaptador. Tres lengüetas de la carcasa, a ciento veinte grados, entran en las ranuras del anillo de bayoneta del adaptador estéril y un cuarto de vuelta las bloquea. Es una interfaz propia: discos con engrane cuadrado y bayoneta, no la interfaz de cuatro discos de Intuitive.',
        'Under the base sit the four drive discs: in the "Drive discs" sketch we draw four 14 mm circles on the same 36 mm square and extrude them 3 mm; each carries a 6 by 6 square drive that enters the adapter motor shaft. Three lugs on the housing, 120 degrees apart, enter the slots of the sterile adapter\'s bayonet ring and a quarter turn locks them. It is our own interface: square-drive discs and bayonet, not Intuitive\'s four-disc interface.',
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'interfaz'),
    },
    {
      title: T('Tubo de acero inoxidable Ø8 × 0,5', 'Ø8 × 0.5 stainless steel tube'),
      narration: T(
        `En el Sketch «Sección del tubo» dibujamos el círculo de ${D_TUBO} milímetros y, como construcción, el interior de ${D_TUBO - 2 * E_TUBO}: pared de ${E_TUBO.toString().replace('.', ',')}. Lo extruimos ${L_TUBO + 15} milímetros, quince de ellos dentro de la carcasa y ${L_TUBO} a la vista, y lo rematamos con el rodillo de cabeceo, un medio cilindro de seis milímetros de eje transversal, y dos orejas de un milímetro con agujeros de dos para los pasadores. El tubo es el catálogo «tubo inox Ø8 × 0,5» cortado a medida; su rigidez a flexión, con ciento veinte milímetros fuera del trocar y cinco newton en la punta, da una flecha de unas tres décimas.`,
        `In the "Tube section" sketch we draw the ${D_TUBO} mm circle and, as construction, the ${D_TUBO - 2 * E_TUBO} mm bore: ${E_TUBO} mm wall. We extrude it ${L_TUBO + 15} mm, 15 of them inside the housing and ${L_TUBO} in view, and finish it with the pitch roller, a 6 mm half cylinder with a transverse axis, and two 1 mm ears with 2 mm holes for the pins. The tube is the catalogue "Ø8 × 0.5 stainless tube" cut to length; its bending stiffness, with 120 mm outside the trocar and 5 N at the tip, gives a deflection of about three tenths.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'tubo'),
    },
    {
      title: T('Muñeca de rodillo: eslabón de cabeceo', 'Rolling wrist: pitch link'),
      narration: T(
        `La muñeca es de rodillo: dos superficies cilíndricas de tres milímetros de radio ruedan una sobre otra en vez de girar sobre un eje, lo que duplica el ángulo útil y aleja los tendones del centro. El eslabón de cabeceo lleva su rodillo inferior de eje X, el cuerpo de cinco por seis y el rodillo superior de eje Y para la guiñada; un pasador Ø1 atraviesa las orejas del tubo y guía la rodadura. La Junta de revolución de eje X se sitúa en la línea de contacto, a ${Z_PITCH.toString().replace('.', ',')} milímetros, y oscila ±${AMPL_INSTR.pitch} grados.`,
        `The wrist is a rolling one: two cylindrical surfaces of 3 mm radius roll on each other instead of turning on an axle, which doubles the useful angle and keeps the tendons away from the centre. The pitch link carries its lower X-axis roller, the 5 by 6 body and the upper Y-axis roller for yaw; a Ø1 pin passes through the tube ears and guides the rolling. The X-axis revolute joint sits on the contact line, at ${Z_PITCH} mm, and oscillates ±${AMPL_INSTR.pitch} degrees.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'muneca'),
    },
    {
      title: T('Horquilla de guiñada con pasador Ø1', 'Yaw clevis with Ø1 pin'),
      narration: T(
        `La horquilla de guiñada rueda sobre el rodillo superior del eslabón de cabeceo con su propio rodillo de eje Y y su pasador Ø1 en las orejas; arriba, dos carrillos de un milímetro sujetan el eje de uno coma cinco de las mordazas. Su Junta de revolución de eje Y, en el contacto a ${Z_YAW.toString().replace('.', ',')} milímetros, oscila ±${AMPL_INSTR.yaw} grados. Los dos ejes de la muñeca están separados once milímetros: cuanto más cerca, menor es el radio de barrido de la punta dentro del paciente.`,
        `The yaw clevis rolls on the upper roller of the pitch link with its own Y-axis roller and Ø1 pin in the ears; above, two 1 mm cheeks hold the 1.5 mm jaw axle. Its Y-axis revolute joint, at the contact at ${Z_YAW} mm, oscillates ±${AMPL_INSTR.yaw} degrees. The two wrist axes are 11 mm apart: the closer they are, the smaller the sweep radius of the tip inside the patient.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'horquilla'),
    },
    {
      title: T('Mordazas de la pinza', 'Grasper jaws'),
      narration: T(
        `Las dos mordazas giran sobre el eje Ø1,5 a ${Z_MORDAZA} milímetros, como una tijera: cada una es un cubo de cinco milímetros con agujero de dos coma cinco y una hoja de cuatro de ancho y diecinueve de largo con cuatro dientes. Abren en sentidos opuestos hasta ${AMPL_INSTR.apertura} grados en total; cerradas, las hojas quedan una junto a otra con medio milímetro de holgura. Con ${F_TENDON} newton en el tendón, que actúa a ${f1(BRAZO_TENDON)} milímetros del eje, la fuerza en el punto de agarre, a ${f1(L_AGARRE)} milímetros, es de unos ${f1(F_PUNTA)} newton, suficiente para tejido y aguja. Los tipos portaagujas y tijera cambian solo las hojas.`,
        `The two jaws turn on the Ø1.5 axle at ${Z_MORDAZA} mm, like scissors: each is a 5 mm hub with a 2.5 mm hole and a blade 4 wide and 19 long with four teeth. They open in opposite directions up to ${AMPL_INSTR.apertura} degrees in total; closed, the blades sit side by side with half a millimetre of clearance. With ${F_TENDON} newtons in the tendon, acting ${BRAZO_TENDON} mm from the axle, the force at the grip point, ${L_AGARRE} mm out, is about ${F_PUNTA.toFixed(1)} newtons, enough for tissue and needle. The needle driver and scissors types only change the blades.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'mordazas'),
    },
    {
      title: T('Cuatro tendones de nitinol Ø0,3 con vaina PTFE', 'Four Ø0.3 nitinol tendons with PTFE sheath'),
      narration: T(
        `Cada tendón es un hilo de nitinol superelástico de ${D_TENDON.toString().replace('.', ',')} milímetros: sale tangente de su tambor, baja inclinado hasta el interior del tubo y recorre trescientos sesenta milímetros a ${f1(R_TENDON)} del eje dentro de una vaina de PTFE de ${D_VAINA.toString().replace('.', ',')} de diámetro exterior que reduce el rozamiento y mantiene el recorrido. El nitinol admite en servicio continuo un ${DEF_MAX * 100} por ciento de deformación: el radio mínimo de curvatura es el diámetro entre dos veces esa deformación, ${f1(R_MIN)} milímetros, y el tambor de ${D_TAMBOR} trabaja con cinco. Se precargan a dos o tres newton para que el tendón antagonista nunca quede flojo; una célula de carga de un kilo en cada motor del adaptador mide la tensión. Con cuatro tendones para tres grados de libertad (n más uno), un tendón por sentido de cabeceo y los otros dos en las mordazas.`,
        `Each tendon is a ${D_TENDON} mm superelastic nitinol wire: it leaves its capstan tangentially, drops at an angle into the tube and runs 360 mm at ${R_TENDON} mm from the axis inside a PTFE sheath ${D_VAINA} mm in outer diameter that reduces friction and keeps the path. Nitinol withstands ${DEF_MAX * 100} percent strain in continuous service: the minimum bend radius is the diameter over twice that strain, ${R_MIN.toFixed(2)} mm, and the ${D_TAMBOR} mm capstan works at five. They are preloaded to 2 or 3 newtons so the antagonist tendon never goes slack; a 1 kg load cell at each adapter motor measures the tension. Four tendons for three degrees of freedom (n plus one): one tendon per pitch direction and the other two on the jaws.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseInstrumento(cad, ctx, est(ctx), 'tendones'),
    },
    pasoSinGeometria(
      T('Ensamble general', 'General assembly'),
      T(
        'Ensamble general. La carcasa es la raíz: discos, tubo y los cuatro tendones van fijos a ella; el eslabón de cabeceo cuelga del tubo con la Junta de revolución de eje X, la horquilla del eslabón con la de eje Y y cada mordaza de la horquilla con su propia junta. Once componentes y tres grados de libertad en la punta, más el roll y la inserción que aporta el brazo. Longitud total desde la cara de cambio rápido hasta la punta: cuatrocientos cincuenta y dos milímetros.',
        'General assembly. The housing is the root: discs, tube and the four tendons are fixed to it; the pitch link hangs from the tube with the X-axis revolute joint, the clevis from the link with the Y-axis one and each jaw from the clevis with its own joint. Eleven components and three degrees of freedom at the tip, plus the roll and insertion provided by the arm. Total length from the quick-change face to the tip: 452 mm.',
      ),
    ),
    pasoSinGeometria(
      T('Simulación: cabeceo, guiñada y apertura', 'Simulation: pitch, yaw and opening'),
      T(
        `Simulación. El cabeceo oscila ±${AMPL_INSTR.pitch} grados a cero coma tres hercios, la guiñada ±${AMPL_INSTR.yaw} grados a cero coma dos con un cuarto de ciclo de desfase y las mordazas abren de cero a ${AMPL_INSTR.apertura} grados a medio hercio. Los tendones se dibujan en su posición de reposo: en el instrumento real se enrollan y desenrollan en los tambores mientras la muñeca se mueve. Es una animación cinemática, sin cálculo de tensiones ni de rozamiento.`,
        `Simulation. Pitch oscillates ±${AMPL_INSTR.pitch} degrees at 0.3 hertz, yaw ±${AMPL_INSTR.yaw} degrees at 0.2 with a quarter-cycle phase shift and the jaws open from 0 to ${AMPL_INSTR.apertura} degrees at half a hertz. The tendons are drawn in their rest position: on the real instrument they wind and unwind on the capstans as the wrist moves. It is a kinematic animation, without tension or friction calculation.`,
      ),
      'sim',
    ),
  ],
  en: EN,
};

export default ex;
