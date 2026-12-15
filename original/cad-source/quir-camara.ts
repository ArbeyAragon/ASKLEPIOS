// Robot quirúrgico CET-QUIR: endoscopio estéreo propio Ø10 × 350 en detalle. Tubo de acero inoxidable con dos sensores
// OV9281 global shutter (CSP de 3 × 3) con base estéreo de 4 mm, objetivos de f = 2 mm, dos LED y ventana de zafiro en la
// punta; carcasa Ø40 con la interfaz de cambio rápido de bayoneta. Banco de calibración estéreo con tablero de ajedrez
// de 8 × 6 casillas de 15 mm sobre un carro que recorre la profundidad, y un paso que explica la triangulación
// (Z = f·b/d) con los números del diseño. El endoscopio en una sola pieza (para el brazo de cámara) está en
// _quir-consola.ts (construirCamaraEstereo). Sistema: eje del endoscopio a lo largo de −Y a 150 mm sobre el banco,
// origen en la cara trasera de la interfaz; z = 0 en la base del banco.
import type { CetcadAPI } from '../../api';
import type { ExampleScript } from '../../exampleScripts';
import { L } from '../../../i18n';
import { type Doc, pasoSinGeometria, rectCotado, rectRedondeado, pt } from '../terrestres/_t1-comun';
import { insertar } from './_quir-comun';
import {
  EN_CONSOLA, type Ctx, tuboEndoscopio, portasensores, ventanaEndoscopio, carcasaEndoscopio, interfazCambioRapido,
  BASELINE, F_PX, Y_PUNTA, Y_CARCASA, L_CARCASA, disparidad, resolucionZ,
} from './_quir-consola';

const EN: Record<string, string> = {};
const T = (es: string, en: string): string => { EN[es] = en; return L(es, en); };

const G_ENDO = T('Endoscopio estéreo', 'Stereo endoscope');
const G_BANCO = T('Banco de calibración', 'Calibration bench');
const Z_EJE = 150; // eje del endoscopio sobre la base del banco
const Y_TABLERO = Y_PUNTA - 80; // tablero a 80 mm de la punta en la posición de diseño
const CASILLA = 15, NX = 8, NZ = 6;
const ids = (ctx: Ctx) => ctx.ids as Record<string, string>;
const fijo = (cad: CetcadAPI, padre: string, hijo: string) =>
  cad.joint({ type: 'rigid', parent: padre, child: hijo, origin: [0, 0, 0], axis: 'z', name: T('Fijo', 'Fixed') });
const r1 = (v: number) => Math.round(v * 10) / 10;

// banco: base de 300 × 700 × 20 con el soporte en V de la carcasa (ranura semicircular Ø40,6) y el carril del tablero
function banco(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Banco de calibración', 'Calibration bench'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, T('Planta del banco', 'Bench plan'));
    rectRedondeado(s, -150, Y_TABLERO - 150, 150, 40, 10);
    const b = p.extrude({ sketch: s.finish(), distance: 20, color: '#4f5560', name: T('Base del banco', 'Bench base') });
    p.setMaterial(b.bodyId, 'al-6061');
    // soporte de la carcasa: bloque de 60 × 50 con ranura semicircular de radio 20,3 en el eje
    p.box({ x: 0, y: Y_CARCASA - L_CARCASA / 2, z: 20, w: 60, d: 50, h: Z_EJE - 20, op: 'add', body: b.bodyId });
    p.cylinder({ x: 0, y: Y_CARCASA - L_CARCASA / 2, z: Z_EJE, r: 20.3, h: 52, axis: 'y', op: 'remove', body: b.bodyId });
    // carril del carro del tablero (dos guías de 10 × 10) de y = punta − 40 a punta − 140
    for (const sx of [1, -1]) p.box({ x: sx * 60, y: Y_PUNTA - 90, z: 20, w: 10, d: 110, h: 10, op: 'add', body: b.bodyId });
  });
}
// tablero de ajedrez de calibración: placa de 150 × 120 × 3 sobre un carro con dos patines, casillas de 15 mm (8 × 6)
function tablero(cad: CetcadAPI): Doc {
  const w = NX * CASILLA, h = NZ * CASILLA; // 120 × 90
  return cad.buildPart(T('Tablero de ajedrez de calibración', 'Calibration chessboard'), (p) => {
    const s = p.sketch('XZ', -3, undefined, undefined, T('Frontal del tablero', 'Chessboard front'));
    rectCotado(s, -75, Z_EJE - 60, 75, Z_EJE + 60);
    rectCotado(s, -w / 2, Z_EJE - h / 2, w / 2, Z_EJE + h / 2, false);
    s.dimension({ type: 'horizontal', refs: [pt(s, -w / 2, Z_EJE - h / 2), pt(s, -w / 2 + CASILLA, Z_EJE - h / 2)], value: CASILLA, labelX: -w / 2 + CASILLA / 2, labelY: Z_EJE - h / 2 - 10 });
    const b = p.extrude({ sketch: s.finish(), distance: 3, color: '#f4f4f0', name: T('Placa blanca', 'White plate') });
    p.setMaterial(b.bodyId, 'pc');
    // casillas negras: relieve de 0,4 en la cara que mira al endoscopio (+Y)
    let negro: string | undefined;
    for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
      if ((i + j) % 2) continue;
      const r = p.box({ x: -w / 2 + (i + 0.5) * CASILLA, y: 3.2, z: Z_EJE - h / 2 + j * CASILLA, w: CASILLA, d: 0.4, h: CASILLA, op: negro ? 'add' : 'new', body: negro, color: '#111111', name: T('Casillas negras', 'Black squares') });
      negro ??= r.bodyId;
    }
    if (negro) p.setMaterial(negro, 'pc');
    // carro: travesaño y dos patines sobre las guías del banco
    p.box({ x: 0, y: -8, z: 32, w: 150, d: 16, h: Z_EJE - 60 - 32, op: 'add', body: b.bodyId });
    for (const sx of [1, -1]) p.box({ x: sx * 60, y: -8, z: 30.5, w: 24, d: 30, h: 10, op: 'add', body: b.bodyId });
  });
}

const ex: ExampleScript = {
  id: 'quir-camara',
  name: T('Robot quirúrgico CET-QUIR: endoscopio estéreo y calibración', 'CET-QUIR surgical robot: stereo endoscope and calibration'),
  kind: 'assembly',
  category: 'quirurgico',
  family: T('Robot quirúrgico / visión', 'Surgical robot / vision'),
  summary: T(
    'Endoscopio estéreo propio del robot quirúrgico CET-QUIR: tubo de acero inoxidable de diez milímetros y trescientos cincuenta de largo con dos sensores OV9281 global shutter de tres por tres milímetros separados cuatro milímetros, objetivos de dos milímetros de focal, dos LED y ventana de zafiro en la punta; carcasa de cuarenta con interfaz de cambio rápido de bayoneta. Banco de calibración con tablero de ajedrez de ocho por seis casillas de quince milímetros que recorre la profundidad, y la triangulación explicada con números: profundidad igual a focal por base entre disparidad.',
    'In-house stereo endoscope of the CET-QUIR surgical robot: 10 mm, 350 mm long stainless steel tube with two 3 by 3 mm OV9281 global-shutter sensors 4 millimetres apart, 2 mm focal length lenses, two LEDs and a sapphire window at the tip; 40 mm housing with a bayonet quick-change interface. Calibration bench with an 8 by 6 chessboard of 15 mm squares travelling along the depth, and triangulation explained with numbers: depth equals focal length times baseline over disparity.',
  ),
  howItWorks: T(
    'Las dos cámaras de la punta ven la misma escena desde dos puntos separados cuatro milímetros, la base estéreo. Un punto cercano aparece en posiciones distintas en las dos imágenes; esa diferencia en píxeles es la disparidad, y la profundidad se calcula como focal por base entre disparidad: con la focal de dos milímetros y píxeles de tres micras, la focal vale seiscientos sesenta y siete píxeles, y un punto a ochenta milímetros tiene treinta y tres píxeles de disparidad. El cirujano no ve números: cada ojo recibe la imagen de una cámara en el visor y su cerebro hace la triangulación. El ordenador de visión sí la hace, para medir distancias y para que los instrumentos no se acerquen a zonas prohibidas. Para que funcione hay que calibrar: el tablero de ajedrez, con esquinas en posiciones conocidas, se fotografía a varias profundidades y el software ajusta la focal, la distorsión de cada objetivo y la posición relativa de las dos cámaras. Los sensores global shutter captan toda la imagen en el mismo instante, sin deformar el instrumento en movimiento, y el tubo de diez milímetros entra por un trocar de doce.',
    'The two cameras at the tip see the same scene from two points 4 millimetres apart, the stereo baseline. A nearby point appears at different positions in the two images; that difference in pixels is the disparity, and depth is computed as focal length times baseline over disparity: with the 2 mm focal length and 3 micron pixels, the focal length is 667 pixels, and a point 80 millimetres away has 33 pixels of disparity. The surgeon sees no numbers: each eye receives one camera\'s image in the viewer and the brain does the triangulation. The vision computer does compute it, to measure distances and to keep the instruments away from forbidden zones. For it to work it must be calibrated: the chessboard, with corners at known positions, is photographed at several depths and the software fits the focal length, the distortion of each lens and the relative position of the two cameras. The global-shutter sensors capture the whole image at the same instant, without deforming the moving instrument, and the 10 mm tube enters through a 12 mm trocar.',
  ),
  parts: ['camara-ov9281-dual'], // de este módulo se toman los dos sensores OV9281 (la placa USB no cabe en el tubo Ø10)
  view: [1, -1.1, 0.5],
  steps: [
    {
      title: T('Banco de calibración', 'Calibration bench'),
      narration: T(
        'Empezamos por el banco, la raíz del ensamble y la pieza anclada al suelo. En el Sketch «Planta del banco» dibujamos una base de aluminio de trescientos por seiscientos ochenta y seis milímetros y la extruimos veinte. Sobre ella levantamos el soporte de la carcasa, un bloque con una ranura semicircular de cuarenta coma seis que deja el eje del endoscopio a ciento cincuenta milímetros, y las dos guías del carro del tablero, cien milímetros de recorrido delante de la punta. El endoscopio se calibra en este banco antes de montarlo en el brazo de cámara.',
        'We start with the bench, the root of the assembly and the part anchored to the ground. In the "Bench plan" sketch we draw a 300 by 686 millimetre aluminium base and extrude it 20. On it we raise the housing support, a block with a 40.6 semicircular groove that leaves the endoscope axis 150 millimetres up, and the two guides of the chessboard carriage, 100 millimetres of travel in front of the tip. The endoscope is calibrated on this bench before mounting it on the camera arm.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ctx.ids = {};
        ids(ctx).banco = insertar(cad, { name: T('Banco de calibración', 'Calibration bench'), part: banco(cad), grounded: true, group: G_BANCO });
      },
    },
    {
      title: T('Interfaz de cambio rápido', 'Quick-change interface'),
      narration: T(
        'Empieza el subensamble del endoscopio, modelado con su eje a lo largo del banco. La primera pieza es la interfaz de cambio rápido, propia: en el Sketch «Planta de la placa de bayoneta» dibujamos un disco de cincuenta milímetros y seis de espesor en acero inoxidable al que añadimos tres pestañas redondas de doce a ciento veinte grados, la bayoneta que entra en el portainstrumentos del brazo girando un sexto de vuelta, y un pestillo que la bloquea. Detrás va el conector eléctrico de vídeo y LED. El mismo patrón de bayoneta lo usan los instrumentos, así cualquier brazo acepta cualquier herramienta.',
        'The endoscope sub-assembly begins, modelled with its axis along the bench. The first part is the in-house quick-change interface: in the "Bayonet plate plan" sketch we draw a 50 millimetre disc, 6 thick, in stainless steel, to which we add three round 12 mm lugs at 120 degrees, the bayonet that enters the arm\'s instrument holder with a sixth of a turn, and a latch that locks it. Behind it goes the video and LED electrical connector. The instruments use the same bayonet pattern, so any arm accepts any tool.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ids(ctx).interfaz = insertar(cad, { name: T('Interfaz de cambio rápido', 'Quick-change interface'), part: interfazCambioRapido(cad), at: { z: Z_EJE }, group: G_ENDO });
        cad.joint({ type: 'revolute', parent: ids(ctx).banco, child: ids(ctx).interfaz, origin: [0, 0, Z_EJE], axis: 'y', value: 0, amplitude: 30, freq: 0.1, phase: 0, name: T('Giro del endoscopio en el soporte', 'Endoscope roll in the support') });
      },
    },
    {
      title: T('Carcasa Ø40', 'Ø40 housing'),
      narration: T(
        'La carcasa aloja la electrónica del endoscopio: el serializador que convierte las dos señales MIPI de los sensores en un enlace por cable coaxial de tres metros hasta la torre de vídeo. En el Sketch «Sección de la carcasa» dibujamos un anillo de cuarenta milímetros exterior y diez coma cinco interior, el asiento del tubo, y lo extruimos sesenta en aluminio. Va fija a la placa de bayoneta y apoya en la ranura del banco con tres décimas de holgura; en el robot la sujeta el portainstrumentos del brazo de cámara, que la hace girar sobre su eje.',
        'The housing holds the endoscope electronics: the serializer that converts the two MIPI signals of the sensors into a three-metre coaxial link to the video tower. In the "Housing section" sketch we draw a ring 40 millimetres outside and 10.5 inside, the tube seat, and extrude it 60 in aluminium. It is fixed to the bayonet plate and rests in the bench groove with 0.3 mm of clearance; on the robot it is held by the camera arm\'s instrument holder, which rotates it about its axis.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ids(ctx).carcasa = insertar(cad, { name: T('Carcasa del endoscopio', 'Endoscope housing'), part: carcasaEndoscopio(cad), group: G_ENDO });
        fijo(cad, ids(ctx).interfaz, ids(ctx).carcasa);
      },
    },
    {
      title: T('Tubo Ø10 × 350', 'Ø10 × 350 tube'),
      narration: T(
        'El tubo es el único elemento que entra en el paciente. En el Sketch «Sección del tubo» dibujamos dos círculos concéntricos acotados, diez milímetros exterior y ocho interior, y los extruimos trescientos cincuenta: acero inoxidable 304 de un milímetro de pared, un tubo comercial de precisión. Por dentro pasan el cable flexible de los sensores y los hilos de los LED. Trescientos cincuenta milímetros bastan para llegar a cualquier punto del abdomen desde el trocar con el centro de movimiento remoto del brazo a doscientos cincuenta de la salida del paralelogramo.',
        'The tube is the only element that enters the patient. In the "Tube section" sketch we draw two dimensioned concentric circles, 10 millimetres outside and 8 inside, and extrude them 350: 304 stainless steel with a 1 millimetre wall, a commercial precision tube. Inside run the sensors\' flex cable and the LED wires. 350 millimetres are enough to reach any point of the abdomen from the trocar with the arm\'s remote centre of motion 250 from the parallelogram output.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ids(ctx).tubo = insertar(cad, { name: T('Tubo del endoscopio', 'Endoscope tube'), part: tuboEndoscopio(cad), group: G_ENDO });
        fijo(cad, ids(ctx).carcasa, ids(ctx).tubo);
      },
    },
    {
      title: T('Portasensores estéreo: dos OV9281, objetivos y LED', 'Stereo sensor carrier: two OV9281, lenses and LEDs'),
      narration: T(
        'La punta es lo difícil. En el Sketch «Frontal de los sensores» dibujamos dos cuadrados de tres milímetros con sus centros separados cuatro, la base estéreo: son dos sensores OV9281 en encapsulado de chip, de mil doscientos ochenta por ochocientos píxeles de tres micras y obturador global, soldados a una misma tira flexible de cuatro milímetros de ancho que recorre el tubo. Delante de cada sensor va un objetivo de dos milímetros de focal, que da un campo de unos ochenta y ocho grados; arriba y abajo, dos LED blancos de mil seiscientas micras iluminan la cavidad. Todo cabe en el diámetro interior de ocho con dos décimas de holgura en las esquinas.',
        'The tip is the hard part. In the "Sensor front" sketch we draw two 3 millimetre squares with their centres 4 apart, the stereo baseline: they are two OV9281 chip-scale sensors, 1280 by 800 pixels of 3 microns with global shutter, soldered to a single 4 mm wide flex strip running down the tube. In front of each sensor goes a 2 mm focal length lens, giving a field of view of about 88 degrees; above and below, two 1.6 mm white LEDs light the cavity. Everything fits inside the 8 mm bore with 0.2 mm of clearance at the corners.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ids(ctx).sensores = insertar(cad, { name: T('Portasensores estéreo', 'Stereo sensor carrier'), part: portasensores(cad), group: G_ENDO });
        fijo(cad, ids(ctx).tubo, ids(ctx).sensores);
      },
    },
    {
      title: T('Ventana de zafiro', 'Sapphire window'),
      narration: T(
        'La punta se cierra con una ventana de zafiro de siete coma seis milímetros y uno coma seis de espesor, pegada dentro del tubo a tres décimas de los objetivos: el zafiro resiste los arañazos y el autoclave, y sella el interior frente a los fluidos. Un cilindro acotado la define. Con la ventana, el tubo y la carcasa, el endoscopio es un conjunto estanco de cuatrocientos dieciséis milímetros de largo y unos ciento veinte gramos que se esteriliza entero.',
        'The tip is closed with a 7.6 millimetre sapphire window, 1.6 thick, glued inside the tube 0.3 from the lenses: sapphire resists scratches and the autoclave, and seals the interior against fluids. A dimensioned cylinder defines it. With the window, the tube and the housing, the endoscope is a sealed assembly 416 millimetres long and about 120 grams that is sterilised whole.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ids(ctx).ventana = insertar(cad, { name: T('Ventana de la punta', 'Tip window'), part: ventanaEndoscopio(cad), group: G_ENDO });
        fijo(cad, ids(ctx).tubo, ids(ctx).ventana);
      },
    },
    {
      title: T('Tablero de ajedrez sobre el carro', 'Chessboard on the carriage'),
      narration: T(
        'El patrón de calibración es un tablero de ajedrez: en el Sketch «Frontal del tablero» dibujamos una placa de ciento cincuenta por ciento veinte y, dentro, el campo de ocho por seis casillas de quince milímetros, acotadas; las casillas negras son un relieve de cuatro décimas. Sus cuarenta y siete esquinas interiores tienen posiciones conocidas con precisión de centésimas, y eso es lo que el software compara con lo que ven las dos cámaras. El tablero va sobre un carro que se desliza por las guías del banco con una Junta libre: lo colocamos a ochenta milímetros de la punta.',
        'The calibration pattern is a chessboard: in the "Chessboard front" sketch we draw a 150 by 120 plate and, inside, the 8 by 6 field of 15 millimetre squares, dimensioned; the black squares are a 0.4 mm relief. Its 47 inner corners have positions known to hundredths of a millimetre, and that is what the software compares with what the two cameras see. The board sits on a carriage sliding along the bench guides with a free joint: we place it 80 millimetres from the tip.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ids(ctx).tablero = insertar(cad, { name: T('Tablero de ajedrez', 'Chessboard'), part: tablero(cad), at: { y: Y_TABLERO }, group: G_BANCO });
        // barrido de profundidad: 50 → 130 mm de la punta y vuelta, en 10 s (relativo a la posición de diseño, 80 mm)
        cad.joint({
          type: 'free', parent: ids(ctx).banco, child: ids(ctx).tablero, origin: [0, Y_TABLERO, 0], axis: 'y', name: T('Carro del tablero', 'Chessboard carriage'),
          path: { keys: [{ t: 0, x: 0, y: 0, z: 0 }, { t: 2.5, x: 0, y: 30, z: 0 }, { t: 7.5, x: 0, y: -50, z: 0 }, { t: 10, x: 0, y: 0, z: 0 }], loop: true },
        });
      },
    },
    pasoSinGeometria(
      T('Triangulación: profundidad = f · b / d', 'Triangulation: depth = f · b / d'),
      T(
        `Triangulación estéreo. Un punto a distancia Z aparece desplazado entre las dos imágenes una disparidad d igual a focal por base entre Z, con la focal en píxeles: dos milímetros entre tres micras son ${F_PX} píxeles. Con la base de ${BASELINE} milímetros, a ${80} milímetros la disparidad es de ${r1(disparidad(80))} píxeles y a ${50} de ${r1(disparidad(50))}. Despejando, Z igual a f por b entre d. La resolución es Z al cuadrado entre f por b: a ochenta milímetros cada píxel de disparidad vale ${r1(resolucionZ(80))} milímetros, y a cincuenta, ${r1(resolucionZ(50))}; con ajuste subpíxel de una quinta parte se llega a medio milímetro, suficiente para las zonas prohibidas del supervisor. Una base mayor daría más precisión, pero no cabe en diez milímetros.`,
        `Stereo triangulation. A point at distance Z appears shifted between the two images by a disparity d equal to focal length times baseline over Z, with the focal length in pixels: 2 millimetres over 3 microns is ${F_PX} pixels. With the ${BASELINE} millimetre baseline, at 80 millimetres the disparity is ${r1(disparidad(80))} pixels and at 50 it is ${r1(disparidad(50))}. Solving, Z equals f times b over d. The resolution is Z squared over f times b: at 80 millimetres each pixel of disparity is worth ${r1(resolucionZ(80))} millimetres, and at 50, ${r1(resolucionZ(50))}; with one-fifth sub-pixel fitting it reaches half a millimetre, enough for the supervisor's forbidden zones. A larger baseline would give more precision, but it does not fit in 10 millimetres.`,
      ),
    ),
    pasoSinGeometria(
      T('Ensamble general', 'General assembly'),
      T(
        'Ensamble general. El banco es la raíz; el endoscopio es una cadena de uniones fijas, interfaz, carcasa, tubo, portasensores y ventana, que gira entera en el soporte con una Junta de revolución, y el tablero se desliza con una Junta libre. El endoscopio mide cuatrocientos dieciséis milímetros de largo: seis de placa, sesenta de carcasa y trescientos cincuenta de tubo, con la base estéreo de cuatro, la focal de dos milímetros y un campo de ochenta y ocho grados. Es la misma pieza que el brazo de cámara del carro del paciente sujeta por la interfaz de bayoneta.',
        'General assembly. The bench is the root; the endoscope is a chain of fixed joints, interface, housing, tube, sensor carrier and window, which rotates as a whole in the support with a revolute joint, and the board slides with a free joint. The endoscope is 416 millimetres long: 6 of plate, 60 of housing and 350 of tube, with the 4 mm stereo baseline, the 2 mm focal length and an 88 degree field of view. It is the same part that the camera arm of the patient cart holds by the bayonet interface.',
      ),
    ),
    pasoSinGeometria(
      T('Vista explosionada', 'Exploded view'),
      T(
        'Vista explosionada. Separamos las piezas a lo largo del eje para ver el orden de montaje: la placa de bayoneta con su pestillo y el conector; la carcasa con la electrónica; el tubo de acero; el portasensores con la tira flexible, los dos OV9281, los objetivos y los LED, que entra por el tubo desde la carcasa; y la ventana de zafiro que cierra la punta. Al lado, el banco y el tablero sobre su carro.',
        'Exploded view. We spread the parts along the axis to see the assembly order: the bayonet plate with its latch and connector; the housing with the electronics; the steel tube; the sensor carrier with the flex strip, the two OV9281, the lenses and the LEDs, which enters the tube from the housing; and the sapphire window closing the tip. Beside them, the bench and the chessboard on its carriage.',
      ),
    ),
    pasoSinGeometria(
      T('Simulación: barrido de calibración', 'Simulation: calibration sweep'),
      T(
        `Simulación de la calibración. El tablero recorre la profundidad de cincuenta a ciento treinta milímetros de la punta en un ciclo de diez segundos mientras el endoscopio gira treinta grados a cada lado sobre su eje, como lo hará en el brazo de cámara: así las esquinas del tablero cubren todo el campo de las dos cámaras a varias distancias y ángulos. A cincuenta milímetros la disparidad es de ${r1(disparidad(50))} píxeles y a ciento treinta de ${r1(disparidad(130))}. Con unas treinta capturas el software ajusta focal, centro óptico, distorsión y la posición relativa de las dos cámaras con error de reproyección menor de medio píxel.`,
        `Calibration simulation. The board travels the depth from 50 to 130 millimetres from the tip in a ten-second cycle while the endoscope rolls 30 degrees each way about its axis, as it will on the camera arm: thus the board corners cover the whole field of both cameras at several distances and angles. At 50 millimetres the disparity is ${r1(disparidad(50))} pixels and at 130 it is ${r1(disparidad(130))}. With about thirty captures the software fits focal length, optical centre, distortion and the relative pose of the two cameras with a reprojection error below half a pixel.`,
      ),
      'sim',
    ),
  ],
  en: { ...EN_CONSOLA, ...EN, Fijo: 'Fixed' },
};

export default ex;
