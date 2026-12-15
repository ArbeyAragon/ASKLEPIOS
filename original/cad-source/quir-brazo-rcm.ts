// Robot quirúrgico CET-QUIR: brazo instrumental con centro remoto de movimiento (RCM) por doble paralelogramo
// (mecanismo de Taylor, Johns Hopkins 1995, US5397323, vencido en 2015; libertad de operación no garantizada).
// Columna con viga en voladizo, hombro de guiñada (eje vertical que pasa por el trocar), doble paralelogramo
// accionado por motores gimbal con reductor cicloidal impreso, guía de inserción MGN12 con correa GT2 y NEMA17,
// roll por GM4108H, adaptador estéril con cuatro GM2804 e instrumento Ø8 × 350. El eje del instrumento pasa siempre
// por el RCM, 250 mm por delante del extremo del paralelogramo, donde está el trocar del fantoma.
// Frente hacia −Y, arriba +Z, z = 0 en el suelo; RCM en (0, 0, 800). Todo el brazo se construye con los
// constructores de _quir-comun.ts (los otros ejemplos del proyecto reutilizan construirBrazo).
import * as THREE from 'three';
import type { ExampleScript } from '../../exampleScripts';
import { L } from '../../../i18n';
import { componentWorldMatrices } from '../../assembly';
import {
  type Ctx, type EstadoBrazo, type V3, EN_COMUN, nuevoBrazo, faseBrazo, construirPaciente, pasoSinGeometria, soloCatalogo,
  ALFA, L_RCM, L_PAR, E_PAR1, E_PAR2, Z_RCM, Z_HOMBRO, AMPL, FREC, P_RCM, errorRcm, juntasEn, Z_RAIZ_INSTR,
} from './_quir-comun';

// ---------- traducciones (clave = texto español exacto) ----------
const EN: Record<string, string> = { ...EN_COMUN };
const T = (es: string, en: string): string => { EN[es] = en; return L(es, en); };

const G_PACIENTE = T('Paciente', 'Patient');
const est = (ctx: Ctx): EstadoBrazo => (ctx.brazo as EstadoBrazo) ?? (ctx.brazo = nuevoBrazo({ nombre: T('Brazo instrumental CET-QUIR', 'CET-QUIR instrument arm'), at: { x: 0, y: 0, z: 0 }, grupo: '', conInstrumento: true, faseAnim: 0, tipo: 'pinza' }));

// ---------- comprobación numérica del RCM con la cinemática del ejemplo (instantes de la animación) ----------
const INSTANTES = [0, 0.7, 1.3, 2.1, 3.4, 4.6, 5.9];
const MUESTRAS = INSTANTES.map((t) => { const q = juntasEn(t); return { t, q, ...errorRcm(q) }; });
const ERR_MAX = Math.max(...MUESTRAS.map((m) => m.dist));
const f1 = (v: number) => v.toFixed(1).replace('.', ',');
const puntaMax = MUESTRAS.reduce((a, m) => Math.max(a, Math.hypot(m.punta[0] - P_RCM[0], m.punta[1] - P_RCM[1], m.punta[2] - P_RCM[2])), 0);
const puntaMin = MUESTRAS.reduce((a, m) => Math.min(a, Math.hypot(m.punta[0] - P_RCM[0], m.punta[1] - P_RCM[1], m.punta[2] - P_RCM[2])), 1e9);
const listaEs = MUESTRAS.slice(1, 5).map((m) => `t = ${f1(m.t)} s (guiñada ${f1(m.q.yaw)}°, cabeceo ${f1(m.q.pitch)}°, inserción ${f1(m.q.ins)} mm)`).join('; ');
const listaEn = MUESTRAS.slice(1, 5).map((m) => `t = ${m.t.toFixed(1)} s (yaw ${m.q.yaw.toFixed(1)}°, pitch ${m.q.pitch.toFixed(1)}°, insertion ${m.q.ins.toFixed(1)} mm)`).join('; ');

const ex: ExampleScript = {
  id: 'quir-brazo-rcm',
  name: T('CET-QUIR: brazo instrumental con RCM', 'CET-QUIR: instrument arm with RCM'),
  kind: 'assembly',
  category: 'quirurgico',
  family: T('Robot quirúrgico', 'Surgical robot'),
  summary: T(
    'Brazo instrumental del robot quirúrgico open source CET-QUIR: columna, hombro de guiñada y doble paralelogramo de Taylor que crean un centro remoto de movimiento a 250 mm, accionados por motores gimbal con reductor cicloidal impreso; carro de inserción sobre guía MGN12 con correa GT2, roll por motor gimbal y adaptador estéril con cuatro motores de tendón para el instrumento Ø8 × 350. El eje del instrumento pivota siempre por el trocar del fantoma.',
    'Instrument arm of the open-source CET-QUIR surgical robot: column, yaw shoulder and Taylor double parallelogram creating a remote centre of motion 250 mm away, driven by gimbal motors with printed cycloidal reducers; insertion carriage on an MGN12 rail with a GT2 belt, roll by a gimbal motor and a sterile adapter with four tendon motors for the Ø8 × 350 instrument. The instrument axis always pivots through the phantom trocar.',
  ),
  howItWorks: T(
    'Plataforma de investigación de cirugía mínimamente invasiva (no clínica). Cuatro grados de libertad en el trocar: guiñada alrededor del eje vertical que pasa por el RCM, cabeceo por el doble paralelogramo, inserción por el carro y roll del instrumento; los mecanismos son de dominio público (patente US5397323 vencida en 2015) o propios, sin garantía de libertad de operación.',
    'Research platform for minimally invasive surgery (non-clinical). Four degrees of freedom at the trocar: yaw about the vertical axis through the RCM, pitch by the double parallelogram, insertion by the carriage and instrument roll; the mechanisms are public domain (patent US5397323 expired in 2015) or our own, with no guarantee of freedom to operate.',
  ),
  get parts() { return soloCatalogo(['gimbal-gm5208', 'reductor-cicloidal-20', 'gimbal-gm4108h', 'gimbal-gm2804', 'encoder-as5048a', 'guia-mgn12h-300', 'nema17-planetario-19', 'correa-gt2-6', 'nitinol-hilo-0-3', 'tubo-inox-8x0-5']); },
  view: [1, -1, 0.45],
  steps: [
    {
      title: T('Base: placa, columna y viga en voladizo', 'Base: plate, column and cantilever beam'),
      narration: T(
        `La base es una pieza anclada: en el Sketch «Planta de la placa de suelo» dibujamos una placa de quinientos por quinientos milímetros, centrada seiscientos milímetros detrás del trocar, y la extruimos veinte. En el Sketch «Alzado de la columna y la viga» levantamos una columna de cien por cien hasta mil cuatrocientos ochenta y una viga en voladizo de ochenta de alto que avanza seiscientos cincuenta milímetros hasta quedar sobre el trocar. Bajo su extremo colgamos el actuador de guiñada: motor gimbal GM5208 y reductor cicloidal veinte a uno impreso, con el eje vertical justo encima del centro remoto de movimiento, a ${Z_RCM} milímetros del suelo.`,
        `The base is a grounded part: in the "Floor plate plan" sketch we draw a 500 by 500 mm plate, centred 600 mm behind the trocar, and extrude it 20 mm. In the "Column and beam elevation" sketch we raise a 100 by 100 column up to 1480 and an 80 mm tall cantilever beam that reaches 650 mm forward until it sits above the trocar. Under its end we hang the yaw actuator: a GM5208 gimbal motor and a printed 20:1 cycloidal reducer, with its vertical axis right above the remote centre of motion, ${Z_RCM} mm above the floor.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'base'),
    },
    {
      title: T('Hombro de guiñada y actuador de cabeceo', 'Yaw shoulder and pitch actuator'),
      narration: T(
        `El hombro cuelga del rotor del reductor de guiñada y gira alrededor del eje vertical que pasa por el pivote O, a ${Z_HOMBRO} milímetros, y por el RCM: por eso la guiñada no mueve el punto de pivote. En el Sketch «Perfil del hombro» dibujamos una placa de veinte de espesor que baja doscientos noventa y cuatro milímetros hasta los dos pasadores del primer paralelogramo, O y O prima, separados sesenta milímetros. En el lado exterior montamos el actuador de cabeceo: otro GM5208 con reductor cicloidal veinte a uno. Un motor gimbal de cuarenta y cinco polos da unos dos newton metro continuos; con la reducción llegamos a cuarenta, de sobra para el brazo y el instrumento, y el encoder AS5048A del motor mide el ángulo con catorce bits.`,
        `The shoulder hangs from the yaw reducer rotor and turns about the vertical axis through pivot O, at ${Z_HOMBRO} mm, and through the RCM: that is why yaw does not move the pivot point. In the "Shoulder profile" sketch we draw a 20 mm thick plate that drops 294 mm to the two pins of the first parallelogram, O and O prime, 60 mm apart. On the outer side we mount the pitch actuator: another GM5208 with a 20:1 cycloidal reducer. A 45-pole gimbal motor gives about 2 N·m continuous; with the reduction we reach 40, plenty for the arm and the instrument, and the motor's AS5048A encoder measures the angle with 14 bits.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'hombro'),
    },
    {
      title: T('Primer paralelogramo: brazo superior y tirante', 'First parallelogram: upper arm and tie rod'),
      narration: T(
        `El brazo superior gira en O y mide ${L_RCM} milímetros entre ejes, inclinado ${ALFA} grados respecto de la vertical en la pose de diseño: en el Sketch «Perfil del brazo superior» dibujamos la barra de treinta de ancho y la extruimos veinte milímetros en aluminio, con cubos de treinta y cuatro en sus tres pivotes. El tirante superior, de la misma longitud, gira en O prima, ${E_PAR1} milímetros más abajo. Los cuatro puntos O, O prima, A y A prima forman el primer paralelogramo: cuando el motor gira el brazo superior un ángulo, el eslabón que une A con A prima no puede girar, solo trasladarse, y se mantiene siempre vertical. Las dos Juntas de revolución de eje X llevan la misma oscilación de ±${AMPL.pitch} grados.`,
        `The upper arm turns at O and measures ${L_RCM} mm between axes, tilted ${ALFA} degrees from the vertical in the design pose: in the "Upper arm profile" sketch we draw the 30 mm wide bar and extrude it 20 mm in aluminium, with 34 mm hubs at its three pivots. The upper tie rod, of the same length, turns at O prime, ${E_PAR1} mm lower. The four points O, O prime, A and A prime form the first parallelogram: when the motor turns the upper arm by an angle, the link joining A to A prime cannot rotate, only translate, and stays vertical at all times. Both X-axis revolute joints carry the same ±${AMPL.pitch} degree oscillation.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'paralelogramo1'),
    },
    {
      title: T('Segundo paralelogramo y el centro remoto de movimiento', 'Second parallelogram and the remote centre of motion'),
      narration: T(
        `El brazo inferior cuelga de A, mide ${L_PAR} milímetros y lleva el codo de ${E_PAR1} hasta A prima; se dibuja en el Sketch «Perfil del brazo inferior». El tirante inferior, también de ${L_PAR}, cuelga de A segunda, ${E_PAR2} milímetros antes de A sobre el brazo superior, y baja hasta B segunda. Así el segundo paralelogramo obliga a la guía de inserción, articulada en B, a mantenerse paralela al brazo superior. Aquí está la clave del centro remoto: el punto B describe una circunferencia alrededor de O desplazada ${L_PAR} milímetros hacia abajo, es decir, una circunferencia alrededor del punto R situado ${L_PAR} bajo O; y la guía, paralela al brazo superior, apunta siempre de B hacia R porque B dista exactamente ${L_RCM} de R, lo mismo que mide el brazo superior. El eje del instrumento gira, por tanto, alrededor de R sin que ninguna pieza esté allí. Las juntas del brazo inferior y del tirante inferior oscilan con fase opuesta. Un encoder AS5048A en el codo mide el ángulo real del paralelogramo para el error del RCM.`,
        `The lower arm hangs from A, measures ${L_PAR} mm and carries the ${E_PAR1} mm elbow to A prime; it is drawn in the "Lower arm profile" sketch. The lower tie rod, also ${L_PAR}, hangs from A double prime, ${E_PAR2} mm before A on the upper arm, and drops to B double prime. The second parallelogram thus forces the insertion guide, hinged at B, to stay parallel to the upper arm. Here is the key to the remote centre: point B describes a circle around O shifted ${L_PAR} mm downwards, that is, a circle around point R located ${L_PAR} below O; and the guide, parallel to the upper arm, always points from B towards R because B is exactly ${L_RCM} from R, the same as the upper arm length. The instrument axis therefore rotates about R with no part there at all. The lower arm and lower tie rod joints oscillate in opposite phase. An AS5048A encoder at the elbow measures the real parallelogram angle for the RCM error.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'paralelogramo2'),
    },
    {
      title: T('Guía de inserción MGN12 con correa GT2', 'MGN12 insertion guide with GT2 belt'),
      narration: T(
        `La guía de inserción es una placa de trescientos setenta milímetros articulada en B y en B segunda, dibujada en el Sketch «Perfil de la guía de inserción» en un marco propio cuyo eje Z local es el eje del instrumento. Sobre su cara exterior va el carril MGN12 de trescientos milímetros; en la cara interior, un motor NEMA17 con reductor planetario diecinueve a uno mueve una correa GT2 de seis milímetros entre dos poleas de treinta dientes: por vuelta del motor el carro avanza un milímetro, con pasos de cinco micras. El encoder AS5048A de B segunda mide el ángulo del paralelogramo en su extremo libre.`,
        `The insertion guide is a 370 mm plate hinged at B and B double prime, drawn in the "Insertion guide profile" sketch in its own frame whose local Z axis is the instrument axis. On its outer face sits the 300 mm MGN12 rail; on the inner face a NEMA17 motor with a 19:1 planetary gearbox drives a 6 mm GT2 belt between two 30-tooth pulleys: per motor turn the carriage advances one millimetre, in 5 micron steps. The AS5048A encoder at B double prime measures the parallelogram angle at its free end.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'guia'),
    },
    {
      title: T('Carro de inserción y motor de roll', 'Insertion carriage and roll motor'),
      narration: T(
        `El carro de inserción es un patín MGN12H con un soporte en C impreso, dibujado en el Sketch «Planta del soporte del carro»: rodea la guía, sujeta la correa con una mordaza y termina en la brida del motor de roll, un gimbal GM4108H cuyo eje coincide con el del instrumento. Una Junta deslizante de eje Z local lo mueve ±${AMPL.insercion} milímetros; la punta del instrumento, de trescientos cincuenta, llega entre ochenta y ciento sesenta milímetros más allá del trocar.`,
        `The insertion carriage is an MGN12H block with a printed C-shaped bracket, drawn in the "Carriage bracket plan" sketch: it wraps around the guide, grips the belt with a clamp and ends at the flange of the roll motor, a GM4108H gimbal whose axis coincides with the instrument axis. A local Z-axis slider joint moves it ±${AMPL.insercion} mm; the tip of the 350 mm instrument reaches between 80 and 160 mm beyond the trocar.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'carro'),
    },
    {
      title: T('Adaptador estéril con cuatro motores de tendón', 'Sterile adapter with four tendon motors'),
      narration: T(
        'El adaptador estéril gira con el roll: en el Sketch «Planta del adaptador estéril» dibujamos un disco de noventa y seis milímetros sobre el rotor del GM4108H y le añadimos un anillo de bayoneta con tres ranuras. Dentro van los cuatro motores gimbal GM2804 con encoder AS5048A, uno por tendón, en un cuadrado de treinta y seis milímetros de lado; sus ejes reciben el engrane cuadrado de los discos de arrastre del instrumento. Un paño estéril se interpone en este plano. La Junta de revolución del roll oscila ±' + AMPL.roll + ' grados.',
        'The sterile adapter turns with the roll: in the "Sterile adapter plan" sketch we draw a 96 mm disc on the GM4108H rotor and add a bayonet ring with three slots. Inside sit the four GM2804 gimbal motors with AS5048A encoders, one per tendon, on a 36 mm square; their shafts receive the square drive of the instrument\'s drive discs. A sterile drape sits in this plane. The roll revolute joint oscillates ±' + AMPL.roll + ' degrees.',
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'adaptador'),
    },
    {
      title: T('Instrumento Ø8 × 350 montado', 'Ø8 × 350 instrument mounted'),
      narration: T(
        `Montamos la pinza de agarre con el constructor compartido del instrumento: carcasa de ochenta con los cuatro tambores, discos de arrastre, lengüetas que entran en las ranuras de la bayoneta, tubo de acero inoxidable de ocho milímetros, muñeca de rodillo de dos grados de libertad y mordazas. La cara de cambio rápido queda a ${-Z_RAIZ_INSTR} milímetros detrás del pivote B sobre el eje; la punta, a unos ${452 + Z_RAIZ_INSTR - L_RCM} milímetros más allá del RCM en la pose de diseño. El ejemplo «CET-QUIR: instrumento con tendones de nitinol» lo detalla pieza a pieza.`,
        `We mount the grasper with the shared instrument builder: 80 mm housing with the four capstans, drive discs, lugs that enter the bayonet slots, 8 mm stainless steel tube, two-degree-of-freedom rolling wrist and jaws. The quick-change face sits ${-Z_RAIZ_INSTR} mm behind pivot B on the axis; the tip, about ${452 + Z_RAIZ_INSTR - L_RCM} mm beyond the RCM in the design pose. The example "CET-QUIR: instrument with nitinol tendons" details it part by part.`,
      ),
      show: 'part',
      run: (cad, ctx) => faseBrazo(cad, ctx, est(ctx), 'instrumento'),
    },
    {
      title: T('Paciente: fantoma y trocar virtual', 'Patient: phantom and virtual trocar'),
      narration: T(
        `El entorno del paciente se agrupa aparte. En el Sketch «Planta del fantoma» dibujamos una placa de cuatrocientos por trescientos milímetros con un paso de cuarenta y la colocamos con la cara superior a ${Z_RCM} milímetros. El trocar es una cánula de doce milímetros con paso de nueve, de ochenta de largo, centrada en el RCM y alineada con el eje nominal del instrumento: el tubo de ocho pasa por ella con medio milímetro de holgura. En el robot real el trocar lo sujeta la pared abdominal; aquí es la referencia visual del pivote virtual.`,
        `The patient environment is grouped separately. In the "Phantom plan" sketch we draw a 400 by 300 mm plate with a 40 mm passage and place its top face at ${Z_RCM} mm. The trocar is a 12 mm cannula with a 9 mm bore, 80 mm long, centred on the RCM and aligned with the nominal instrument axis: the 8 mm tube passes through it with half a millimetre of clearance. On the real robot the abdominal wall holds the trocar; here it is the visual reference of the virtual pivot.`,
      ),
      show: 'part',
      run: (cad) => { construirPaciente(cad, { grupo: G_PACIENTE }); },
    },
    pasoSinGeometria(
      T('Ensamble general', 'General assembly'),
      T(
        'Ensamble general. La base es la raíz; el hombro cuelga de ella con la Junta de revolución de guiñada; del hombro salen el brazo superior y el tirante superior con el cabeceo; del brazo superior, el brazo inferior y el tirante inferior; del brazo inferior, la guía de inserción; de la guía, el carro deslizante; del carro, el adaptador estéril con el roll y, fijo a él, el instrumento. Cuatro grados de libertad en el trocar, dos encoders redundantes en el paralelogramo y seis motores gimbal. Jerarquía: Base, Hombro, Paralelogramo con brazo superior e inferior, Carro e Instrumento.',
        'General assembly. The base is the root; the shoulder hangs from it with the yaw revolute joint; from the shoulder come the upper arm and upper tie rod with the pitch; from the upper arm, the lower arm and lower tie rod; from the lower arm, the insertion guide; from the guide, the sliding carriage; from the carriage, the sterile adapter with the roll and, fixed to it, the instrument. Four degrees of freedom at the trocar, two redundant encoders on the parallelogram and six gimbal motors. Hierarchy: Base, Shoulder, Parallelogram with upper and lower arm, Carriage and Instrument.',
      ),
    ),
    {
      title: T('Comprobación numérica del centro remoto', 'Numerical check of the remote centre'),
      narration: T(
        `Comprobamos el RCM con la cinemática del ejemplo: en varios instantes de la animación evaluamos las juntas y calculamos la distancia del eje del instrumento al punto R. En ${listaEs} la distancia es menor que una milésima de milímetro: el máximo en los siete instantes muestreados es ${ERR_MAX.toExponential(1).replace('.', ',')} milímetros, el redondeo de la máquina. La punta se mueve entre ${f1(puntaMin)} y ${f1(puntaMax)} milímetros del trocar mientras el eje no deja de pasar por él. En el robot real el error del RCM lo ponen las holguras y la flexión: la meta de laboratorio es medio milímetro, medido con los encoders del codo y de B segunda.`,
        `We check the RCM with the example kinematics: at several instants of the animation we evaluate the joints and compute the distance from the instrument axis to point R. At ${listaEn} the distance is below a thousandth of a millimetre: the maximum over the seven sampled instants is ${ERR_MAX.toExponential(1)} mm, machine rounding. The tip moves between ${puntaMin.toFixed(1)} and ${puntaMax.toFixed(1)} mm from the trocar while the axis never stops passing through it. On the real robot the RCM error comes from backlash and bending: the laboratory target is half a millimetre, measured with the elbow and B double prime encoders.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        // la misma comprobación sobre el árbol de juntas real del documento (matrices mundo del instrumento)
        const doc = cad.doc();
        const raiz = (ctx.brazo as EstadoBrazo).ids.instrumento!;
        const res = INSTANTES.map((t) => {
          const M = componentWorldMatrices(doc, t).get(raiz) ?? new THREE.Matrix4();
          const p = new THREE.Vector3().setFromMatrixPosition(M);
          const d = new THREE.Vector3(0, 0, 1).transformDirection(M);
          const v = new THREE.Vector3(...P_RCM).sub(p);
          const dist = v.clone().sub(d.clone().multiplyScalar(v.dot(d))).length();
          return { t, dist: Math.round(dist * 1e6) / 1e6, punta: p.clone().addScaledVector(d, 452).toArray() as V3 };
        });
        ctx.comprobacionRcm = { analitica: MUESTRAS, arbol: res, errorMax: Math.max(...res.map((r) => r.dist)) };
      },
    },
    pasoSinGeometria(
      T('Simulación: pivote virtual en el trocar', 'Simulation: virtual pivot at the trocar'),
      T(
        `Simulación. La guiñada oscila ±${AMPL.yaw} grados a ${FREC.yaw.toString().replace('.', ',')} hercios, el cabeceo ±${AMPL.pitch} grados a ${FREC.pitch.toString().replace('.', ',')}, la inserción ±${AMPL.insercion} milímetros a ${FREC.insercion.toString().replace('.', ',')} y el roll ±${AMPL.roll} grados a ${FREC.roll.toString().replace('.', ',')}. Los dos tirantes copian el cabeceo con la fase adecuada y el brazo inferior se mantiene vertical; la punta dibuja una trayectoria dentro del fantoma mientras el tubo gira dentro del trocar sin tocarlo. Es una animación cinemática: CETCAD no calcula fuerzas ni el contacto con el tejido.`,
        `Simulation. Yaw oscillates ±${AMPL.yaw} degrees at ${FREC.yaw} hertz, pitch ±${AMPL.pitch} degrees at ${FREC.pitch}, insertion ±${AMPL.insercion} mm at ${FREC.insercion} and roll ±${AMPL.roll} degrees at ${FREC.roll}. The two tie rods copy the pitch with the right phase and the lower arm stays vertical; the tip traces a path inside the phantom while the tube turns inside the trocar without touching it. It is a kinematic animation: CETCAD does not compute forces or tissue contact.`,
      ),
      'sim',
    ),
  ],
  en: EN,
};

export default ex;
