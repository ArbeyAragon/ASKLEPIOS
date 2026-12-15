// Robot quirúrgico CET-QUIR: consola del cirujano. Estructura de perfil de aluminio 40 × 40 con reposabrazos, dos
// mandos maestros (paralelogramo contrapesado de tres ejes de posición con motores gimbal GM4108H para la
// realimentación de fuerza ligera, cardán de tres ejes de orientación con encoders AS5600 y pinza de dedos con
// resorte y encoder), visor estéreo con dos pantallas de 5,5" y sensor IR de presencia, tres pedales (embrague,
// cámara y energía simulada), ordenador Raspberry Pi 5 y seta de emergencia. Escalado de movimiento 3:1.
// Animación: los dos mandos recorren un gesto de sutura calculado por cinemática inversa (juntas libres con
// trayectoria), las pinzas abren y cierran y el pedal de embrague baja al inicio para habilitar el seguimiento.
// Frente −Y (el cirujano se sienta en −Y), arriba +Z, z = 0 en el suelo. Toda la geometría en _quir-consola.ts.
import type { ExampleScript } from '../../exampleScripts';
import { L } from '../../../i18n';
import { pasoSinGeometria } from '../terrestres/_t1-comun';
import { insertar } from './_quir-comun';
import {
  EN_CONSOLA, type Ctx, type Mando, estructuraConsola, insertarReposabrazos, insertarVisor, insertarPedales, insertarOrdenador,
  construirMando, nuevoMando, faseMando, X_MANDO, Y_MANDO, Z_PLATAFORMA,
} from './_quir-consola';

const EN: Record<string, string> = {};
const T = (es: string, en: string): string => { EN[es] = en; return L(es, en); };

const G = T('Consola', 'Console');
const G_EST = `${G}/${T('Estructura', 'Frame')}`;
const G_DER = `${G}/${T('Mando derecho', 'Right master')}`;
const G_IZQ = `${G}/${T('Mando izquierdo', 'Left master')}`;
const G_VISOR = `${G}/${T('Visor estéreo', 'Stereo viewer')}`;
const G_PED = `${G}/${T('Pedales', 'Pedals')}`;
const G_ELEC = `${G}/${T('Electrónica', 'Electronics')}`;

const ids = (ctx: Ctx) => ctx.ids as Record<string, string>;
const mandoDer = (ctx: Ctx) => ctx.mandoDer as Mando;

const ex: ExampleScript = {
  id: 'quir-consola',
  name: T('Robot quirúrgico CET-QUIR: consola del cirujano', 'CET-QUIR surgical robot: surgeon console'),
  kind: 'assembly',
  category: 'quirurgico',
  family: T('Robot quirúrgico / teleoperación', 'Surgical robot / teleoperation'),
  summary: T(
    'Consola de teleoperación del robot quirúrgico open source CET-QUIR: estructura de perfil de aluminio de cuarenta por cuarenta con reposabrazos, dos mandos maestros con paralelogramo contrapesado de tres ejes de posición accionado por motores gimbal GM4108H con encoder, cardán de tres ejes de orientación con encoders AS5600 y pinza de dedos con resorte, visor estéreo con dos pantallas de cinco coma cinco pulgadas y sensor de presencia, pedales de embrague, cámara y energía, Raspberry Pi 5 y seta de emergencia. Escalado de movimiento tres a uno; los mandos recorren un gesto de sutura.',
    'Teleoperation console of the CET-QUIR open-source surgical robot: 40 by 40 aluminium profile frame with armrest, two master controllers with a counterweighted three-axis positioning parallelogram driven by GM4108H gimbal motors with encoders, a three-axis orientation gimbal with AS5600 encoders and a spring-loaded finger grip, a stereo viewer with two 5.5-inch displays and a presence sensor, clutch, camera and energy pedals, a Raspberry Pi 5 and an emergency stop. 3:1 motion scaling; the masters trace a suturing gesture.',
  ),
  howItWorks: T(
    'El cirujano se sienta frente a la consola, apoya los antebrazos en el reposabrazos y mete la cabeza en el visor: cada ojo ve la imagen de una de las dos cámaras del endoscopio y el cerebro reconstruye la profundidad. Con el pulgar y el índice en los anillos de cada mango sujeta los mandos maestros: tres ejes de posición en el paralelogramo y tres de orientación en el cardán miden con encoders dónde está y hacia dónde apunta la mano, y la pinza de dedos mide cuánto cierra. El ordenador lee los seis ejes mil veces por segundo, divide los desplazamientos por tres, el escalado tres a uno que convierte un movimiento de treinta milímetros de la mano en diez de la punta del instrumento, y envía la consigna a los brazos del carro del paciente; los motores gimbal del paralelogramo compensan el peso y devuelven una fuerza ligera cuando el instrumento toca algo. El pedal de embrague acopla los mandos a los instrumentos: al soltarlo las manos pueden recolocarse sin que el instrumento se mueva, el pedal de cámara pasa el control al endoscopio y el de energía activa el electrobisturí, aquí simulado. Un sensor infrarrojo en el visor comprueba que la cabeza del cirujano está dentro: si la retira, el supervisor de seguridad congela los brazos, y la seta de emergencia corta la potencia.',
    'The surgeon sits at the console, rests the forearms on the armrest and puts the head into the viewer: each eye sees the image from one of the two endoscope cameras and the brain reconstructs depth. With thumb and index finger in the rings of each handle the surgeon holds the master controllers: three positioning axes in the parallelogram and three orientation axes in the gimbal measure with encoders where the hand is and where it points, and the finger grip measures how much it closes. The computer reads the six axes a thousand times per second, divides the displacements by three, the 3:1 scaling that turns a 30 mm hand motion into 10 mm at the instrument tip, and sends the setpoint to the arms of the patient cart; the gimbal motors in the parallelogram compensate the weight and return a light force when the instrument touches something. The clutch pedal couples the masters to the instruments: when released the hands can be repositioned without moving the instrument, the camera pedal hands control to the endoscope and the energy pedal activates the electrosurgical unit, simulated here. An infrared sensor in the viewer checks that the surgeon\'s head is inside: if it is withdrawn, the safety supervisor freezes the arms, and the emergency stop cuts the power.',
  ),
  // piezas de catálogo del diseño (el pedal se modela articulado, ver _quir-consola.ts)
  parts: ['gimbal-gm4108h', 'encoder-as5600', 'pantalla-5-5-2k', 'seta-emergencia-22', 'pedal-industrial', 'rpi-5'],
  view: [-1, -1.2, 0.6],
  steps: [
    {
      title: T('Estructura de perfil 40 × 40', '40 × 40 profile frame'),
      narration: T(
        'Empezamos por la estructura, la raíz del ensamble, hecha de perfil de aluminio de cuarenta por cuarenta como el de las impresoras 3D grandes. En el Sketch «Planta del bastidor» dibujamos un marco de ochocientos por seiscientos cuarenta y lo extruimos cuarenta; sobre él levantamos cuatro postes: los delanteros llegan a setecientos, la altura del reposabrazos, y los traseros a mil trescientos diez, donde una viga en voladizo sostiene el visor. Un marco intermedio a seiscientos sesenta lleva la plataforma de chapa de diez con los taladros de los dos mandos, separados trescientos cuarenta milímetros, el ancho de los hombros de una persona sentada.',
        'We start with the frame, the root of the assembly, made of 40 by 40 aluminium profile like that of large 3D printers. In the "Frame base plan" sketch we draw an 800 by 640 frame and extrude it 40; on it we raise four posts: the front ones reach 700, the armrest height, and the rear ones 1310, where a cantilevered beam holds the viewer. An intermediate frame at 660 carries the 10 mm sheet platform with the holes for the two masters, 340 millimetres apart, the shoulder width of a seated person.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ctx.ids = {};
        ids(ctx).estructura = insertar(cad, { name: T('Estructura de la consola', 'Console frame'), part: estructuraConsola(cad), grounded: true, group: G_EST });
      },
    },
    {
      title: T('Reposabrazos y seta de emergencia', 'Armrest and emergency stop'),
      narration: T(
        'El reposabrazos es una tabla de aluminio de setecientos veinte por doscientos cuarenta y veinte de espesor que apoya en los postes delanteros, con una almohadilla de goma de veinticinco milímetros: en el Sketch «Planta del reposabrazos» dibujamos el rectángulo con esquinas de veinte. Los antebrazos descansan aquí mientras las manos trabajan en los mandos: sin este apoyo el cirujano se fatiga en minutos. En el extremo derecho taladramos veintidós milímetros para la seta de emergencia, el pulsador rojo de cuarenta que corta la alimentación de potencia de los brazos a través del supervisor de seguridad, con dos canales redundantes.',
        'The armrest is a 720 by 240 aluminium board, 20 thick, resting on the front posts, with a 25 mm rubber pad: in the "Armrest plan" sketch we draw the rectangle with 20 mm corners. The forearms rest here while the hands work the masters: without this support the surgeon tires within minutes. At the right end we drill a 22 mm hole for the emergency stop, the red 40 mm button that cuts the power supply of the arms through the safety supervisor, with two redundant channels.',
      ),
      show: 'part',
      run: (cad, ctx) => insertarReposabrazos(cad, ids(ctx), ids(ctx).estructura, G_EST),
    },
    {
      title: T('Mando derecho: base y motor del eje 1', 'Right master: base and axis 1 motor'),
      narration: T(
        'Empieza el subensamble del mando maestro derecho. La base es un plato de aluminio de cien milímetros atornillado a la plataforma con cuatro tornillos M5; sobre él va el primer motor gimbal GM4108H, de cuarenta y seis milímetros y veinticinco de alto, con su encoder magnético AS5048A de catorce bits en la cara inferior. Este motor mide la guiñada del mando, el giro alrededor del eje vertical, y además puede aplicar un par pequeño: así se compensa la fricción y se devuelve a la mano una fuerza ligera cuando el instrumento toca el tejido. Es el eje uno de los tres de posición.',
        'The right master sub-assembly begins. The base is a 100 mm aluminium plate bolted to the platform with four M5 screws; on it sits the first GM4108H gimbal motor, 46 mm in diameter and 25 tall, with its 14-bit AS5048A magnetic encoder on the lower face. This motor measures the yaw of the master, the rotation about the vertical axis, and can also apply a small torque: this compensates friction and returns a light force to the hand when the instrument touches tissue. It is axis one of the three positioning axes.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        ctx.mandoDer = nuevoMando({ lado: 'der', grupo: G_DER, parent: ids(ctx).estructura, at: { x: X_MANDO, y: Y_MANDO, z: Z_PLATAFORMA } });
        faseMando(cad, ctx, mandoDer(ctx), 'base');
      },
    },
    {
      title: T('Hombro con los motores de los ejes 2 y 3', 'Shoulder with the axis 2 and 3 motors'),
      narration: T(
        'El hombro gira sobre el rotor del eje uno con una Junta de revolución vertical. En el Sketch «Disco del hombro» dibujamos un disco de sesenta con el taladro de ocho coma cinco para el eje del motor, y en el Sketch «Perfil de la columna del hombro» una columna de cuarenta por treinta y seis que sube hasta ciento veinte, con un cajeado en cada cara lateral para la placa del encoder del motor. En esas caras, coaxiales a noventa milímetros de la base, van los otros dos motores gimbal GM4108H del catálogo: el del eje dos mueve el brazo superior y el del eje tres la manivela del paralelogramo. Los tres motores miden con sus encoders y compensan el peso del mando con un par constante.',
        'The shoulder turns on the axis 1 rotor with a vertical revolute joint. In the "Shoulder disc" sketch we draw a 60 mm disc with the 8.5 hole for the motor shaft, and in the "Shoulder column profile" sketch a 40 by 36 column rising to 120, with a pocket on each side face for the motor\'s encoder board. On those faces, coaxial 90 mm above the base, go the other two GM4108H gimbal motors from the catalogue: the axis 2 one moves the upper arm and the axis 3 one the parallelogram crank. The three motors measure with their encoders and compensate the weight of the master with a constant torque.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'hombro'),
    },
    {
      title: T('Brazo superior', 'Upper arm'),
      narration: T(
        'El brazo superior va del hombro al codo: en el Sketch «Perfil del brazo superior» dibujamos una ranura de ciento cincuenta milímetros entre ejes y veinticuatro de ancho, acotada, y la extruimos doce en aluminio, con cubos de cuarenta en ambos extremos y el muñón del codo. Se une al hombro con una Junta de revolución transversal sobre el eje del motor dos. En la posición de diseño está vertical; durante la sutura se inclina hacia delante y hacia atrás unos pocos grados, porque la mano del cirujano se mueve poco: el escalado tres a uno hace que treinta milímetros en el mando sean diez en el instrumento.',
        'The upper arm runs from the shoulder to the elbow: in the "Upper arm profile" sketch we draw a dimensioned slot 150 millimetres between centres and 24 wide, and extrude it 12 in aluminium, with 40 mm hubs at both ends and the elbow pin. It joins the shoulder with a transverse revolute joint on the axis 2 motor shaft. In the design position it is vertical; during suturing it tilts forward and backward a few degrees, because the surgeon\'s hand moves little: the 3:1 scaling makes 30 millimetres at the master 10 at the instrument.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'brazo'),
    },
    {
      title: T('Antebrazo', 'Forearm'),
      narration: T(
        'El antebrazo cuelga del codo y lleva la mano ciento ochenta milímetros hacia delante. En el Sketch «Planta del antebrazo» dibujamos el travesaño del codo, que cruza de un lado al otro del hombro, y en el Sketch «Barra del antebrazo» la barra de veinte por veinticuatro hasta el cardán; a la derecha sale la pestaña con el muñón de la biela. En la punta, un tubo de treinta aloja el eje de balanceo del cardán con su encoder AS5600. La Junta de revolución del codo no lleva motor: su ángulo lo impone el paralelogramo del paso siguiente, así los tres motores quedan en el hombro y el brazo pesa poco.',
        'The forearm hangs from the elbow and carries the hand 180 millimetres forward. In the "Forearm plan" sketch we draw the elbow crossbar, which spans from one side of the shoulder to the other, and in the "Forearm bar" sketch the 20 by 24 bar up to the gimbal; on the right comes out the tab with the connecting-rod pin. At the tip, a 30 mm tube houses the gimbal roll shaft with its AS5600 encoder. The elbow revolute joint has no motor: its angle is set by the parallelogram of the next step, so the three motors stay at the shoulder and the arm is light.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'antebrazo'),
    },
    {
      title: T('Paralelogramo: manivela con contrapeso y biela', 'Parallelogram: counterweighted crank and connecting rod'),
      narration: T(
        'Aquí está el truco del mando. La manivela gira sobre el eje del motor tres, coaxial con el hombro: en el Sketch «Perfil de la manivela» dibujamos una ranura de sesenta milímetros hacia delante, paralela al antebrazo, y de setenta hacia atrás, donde va un contrapeso de acero de cincuenta por treinta. La biela, de ciento cincuenta entre ejes como el brazo superior, une el muñón de la manivela con la pestaña del antebrazo. Brazo, antebrazo, manivela y biela forman un paralelogramo: el ángulo del antebrazo es el de la manivela, el motor tres lo mueve desde el hombro y el contrapeso equilibra la mano en cualquier posición; el motor solo tiene que vencer la fricción.',
        'Here is the trick of the master. The crank turns on the axis 3 motor shaft, coaxial with the shoulder: in the "Crank profile" sketch we draw a slot 60 millimetres forward, parallel to the forearm, and 70 backward, where a 50 by 30 steel counterweight goes. The connecting rod, 150 between centres like the upper arm, joins the crank pin with the forearm tab. Upper arm, forearm, crank and rod form a parallelogram: the forearm angle equals the crank angle, motor 3 drives it from the shoulder and the counterweight balances the hand in any position; the motor only has to overcome friction.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'paralelogramo'),
    },
    {
      title: T('Cardán: horquilla de balanceo', 'Gimbal: roll yoke'),
      narration: T(
        'Empieza el cardán de orientación, tres ejes que se cortan en un punto bajo la mano, como los de la muñeca. La horquilla de balanceo gira alrededor del eje del antebrazo: su eje de ocho con el imán diametral entra en el tubo del antebrazo y el encoder AS5600, de doce bits, lee el ángulo sin contacto. En el Sketch «Planta de la horquilla de balanceo» dibujamos el travesaño de ochenta y en el Sketch «Brazos de la horquilla» los dos brazos de cuarenta y dos que llevan los muñones del cabeceo. Estos tres ejes no tienen motor: solo miden, y el instrumento repite la orientación de la mano sin escalar.',
        'The orientation gimbal begins, three axes meeting at a point under the hand, like those of the wrist. The roll yoke turns about the forearm axis: its 8 mm shaft with the diametral magnet enters the forearm tube and the 12-bit AS5600 encoder reads the angle without contact. In the "Roll yoke plan" sketch we draw the 80 mm crossbar and in the "Yoke arms" sketch the two 42 mm arms carrying the pitch pins. These three axes have no motor: they only measure, and the instrument repeats the hand orientation unscaled.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'balanceo'),
    },
    {
      title: T('Cardán: cabeceo, guiñada y mango', 'Gimbal: pitch, yaw and handle'),
      narration: T(
        'La horquilla de cabeceo es un cilindro de veinticuatro entre los brazos, con una Junta de revolución transversal sobre los muñones, y un vástago de cuarenta que termina en el cubo del tercer eje. En el Sketch «Planta de la horquilla de cabeceo» acotamos el vástago. El mango cuelga de ese cubo con una Junta de revolución vertical, la guiñada: en el Sketch «Sección del mango» dibujamos el cuerpo de veintidós milímetros y ochenta y cinco de largo, y debajo del cubo añadimos el puente con las dos mejillas donde pivotan los dedos, con sus resortes de torsión y la placa de los dos encoders. Cada eje lleva su imán y su AS5600.',
        'The pitch yoke is a 24 mm cylinder between the arms, with a transverse revolute joint on the pins, and a 40 mm stem ending in the hub of the third axis. In the "Pitch yoke plan" sketch we dimension the stem. The handle hangs from that hub with a vertical revolute joint, the yaw: in the "Handle section" sketch we draw the 22 millimetre body, 85 long, and under the hub we add the bridge with the two cheeks where the fingers pivot, with their torsion springs and the board with the two encoders. Each axis carries its magnet and its AS5600.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'cabeceo'),
    },
    {
      title: T('Pinza de dedos con resorte y encoder', 'Spring-loaded finger grip with encoder'),
      narration: T(
        'Los dos dedos de la pinza pivotan en las mejillas del mango con ejes de seis milímetros: en el Sketch «Planta de la pala del dedo» dibujamos la pala de seis por veinte que baja cincuenta y cinco hasta el anillo donde entran el pulgar y el índice. Los resortes de torsión los abren en reposo y el cirujano los cierra apretando; el imán del extremo de cada eje gira frente a su AS5600 y el ordenador convierte el ángulo, de dieciocho grados abierto a cuatro cerrado, en la apertura de las mordazas del instrumento. Como las dos palas tienen su propio encoder se detecta un dedo suelto y se bloquea la pinza.',
        'The two grip fingers pivot in the handle cheeks on 6 millimetre pins: in the "Finger paddle plan" sketch we draw the 6 by 20 paddle that drops 55 to the ring where thumb and index finger go. The torsion springs open them at rest and the surgeon closes them by squeezing; the magnet at the end of each pin turns in front of its AS5600 and the computer converts the angle, from 18 degrees open to 4 closed, into the opening of the instrument jaws. Since each paddle has its own encoder a loose finger is detected and the grip locks.',
      ),
      show: 'part',
      run: (cad, ctx) => faseMando(cad, ctx, mandoDer(ctx), 'pinza'),
    },
    {
      title: T('Montaje: mando izquierdo', 'Assembly: left master'),
      narration: T(
        'Montaje del segundo mando. El mando izquierdo es el mismo subensamble, con las mismas catorce piezas y las mismas Juntas, insertado a trescientos cuarenta milímetros del derecho sobre la plataforma; no hace falta reflejarlo porque el mando es simétrico respecto de su plano medio y el contrapeso queda a la derecha en ambos. Entre los dos cardanes quedan unos ciento sesenta milímetros libres, el espacio que separan las manos de un cirujano sentado; el software asigna cada mando a un brazo instrumental y el pedal de cámara los reasigna al endoscopio.',
        'Assembly of the second master. The left master is the same sub-assembly, with the same fourteen parts and the same joints, inserted 340 millimetres from the right one on the platform; no mirroring is needed because the master is symmetric about its mid-plane and the counterweight sits on the right on both. Between the two gimbals about 160 millimetres remain free, the space between the hands of a seated surgeon; the software assigns each master to an instrument arm and the camera pedal reassigns them to the endoscope.',
      ),
      show: 'model',
      run: (cad, ctx) => {
        ctx.mandoIzq = construirMando(cad, ctx, { lado: 'izq', grupo: G_IZQ, parent: ids(ctx).estructura, at: { x: -X_MANDO, y: Y_MANDO, z: Z_PLATAFORMA } });
      },
    },
    {
      title: T('Visor estéreo con sensor de presencia', 'Stereo viewer with presence sensor'),
      narration: T(
        'El visor cuelga de la viga superior a mil doscientos milímetros del suelo, la altura de los ojos de una persona sentada e inclinada hacia delante. En el Sketch «Planta de la capucha» dibujamos la capucha de trescientos cuarenta por trescientos y la extruimos doscientos, vaciada con pared de ocho; en el Sketch «Frontal del visor» abrimos los dos oculares de cuarenta separados sesenta y cuatro milímetros, la distancia interpupilar media. Al fondo, a doscientos ochenta de las lentes, van dos pantallas de cinco coma cinco pulgadas y dos mil quinientos sesenta por mil cuatrocientos cuarenta, una por ojo: cada una muestra la imagen de una cámara del endoscopio. El sensor infrarrojo de la frente detecta la cabeza: sin cirujano, los brazos no se mueven.',
        'The viewer hangs from the top beam 1200 millimetres above the floor, the eye height of a seated person leaning forward. In the "Hood plan" sketch we draw the 340 by 300 hood and extrude it 200, hollowed with an 8 mm wall; in the "Viewer front" sketch we open the two 40 mm eyepieces 64 millimetres apart, the average interpupillary distance. At the back, 280 from the lenses, go two 5.5-inch 2560 by 1440 displays, one per eye: each shows the image of one endoscope camera. The infrared sensor on the forehead detects the head: without a surgeon, the arms do not move.',
      ),
      show: 'part',
      run: (cad, ctx) => insertarVisor(cad, ids(ctx), ids(ctx).estructura, G_VISOR),
    },
    {
      title: T('Pedales: embrague, cámara y energía', 'Pedals: clutch, camera and energy'),
      narration: T(
        'Los pedales van en una base de chapa de cuatrocientos por trescientos delante de la consola, bajo los pies del cirujano. En el Sketch «Planta de la base de pedales» dibujamos la chapa y sobre ella tres bisagras con orejas; cada pedal industrial, de cien por ciento sesenta con goma antideslizante, gira en su bisagra con una Junta de revolución entre cuatro grados arriba y siete abajo. El de la izquierda es el embrague: mientras está pisado los mandos mueven los instrumentos, y al soltarlo las manos pueden recolocarse sin que la punta se mueva. El central pasa el control al endoscopio y el derecho activa la energía del electrobisturí, aquí solo simulada.',
        'The pedals sit on a 400 by 300 sheet base in front of the console, under the surgeon\'s feet. In the "Pedal base plan" sketch we draw the plate and on it three hinges with ears; each industrial pedal, 100 by 160 with anti-slip rubber, turns on its hinge with a revolute joint between 4 degrees up and 7 down. The left one is the clutch: while it is pressed the masters move the instruments, and when released the hands can be repositioned without moving the tip. The centre one hands control to the endoscope and the right one activates the electrosurgical energy, only simulated here.',
      ),
      show: 'part',
      run: (cad, ctx) => insertarPedales(cad, ids(ctx), ids(ctx).estructura, G_PED),
    },
    {
      title: T('Ordenador de la consola', 'Console computer'),
      narration: T(
        'El ordenador de la consola es una Raspberry Pi 5 del catálogo, atornillada a la plataforma sobre separadores de tres milímetros, detrás del mando izquierdo. Lee los doce encoders y las tres pinzas por SPI e I2C a mil hercios, aplica el escalado tres a uno y los filtros de temblor, y envía las consignas al carro del paciente por CAN; también recibe los dos flujos de vídeo del endoscopio para las pantallas del visor. El supervisor de seguridad es una placa independiente: vigila el sensor de presencia, la seta, el embrague y la latencia, y si algo falla congela los brazos.',
        'The console computer is a Raspberry Pi 5 from the catalogue, bolted to the platform on 3 mm standoffs behind the left master. It reads the twelve encoders and the three grips over SPI and I2C at 1000 hertz, applies the 3:1 scaling and tremor filters, and sends the setpoints to the patient cart over CAN; it also receives the two endoscope video streams for the viewer displays. The safety supervisor is an independent board: it watches the presence sensor, the emergency stop, the clutch and the latency, and freezes the arms if anything fails.',
      ),
      show: 'part',
      run: (cad, ctx) => insertarOrdenador(cad, ids(ctx), ids(ctx).estructura, G_ELEC),
    },
    pasoSinGeometria(
      T('Ensamble general', 'General assembly'),
      T(
        'Ensamble general. La estructura es la raíz; de ella cuelgan con uniones fijas el reposabrazos con la seta, la plataforma con los dos mandos y el ordenador, el visor con sus dos pantallas y el sensor, y la base de pedales. Cada mando es una cadena de tres Juntas de posición, guiñada, hombro y codo, cerrada por el paralelogramo de la manivela y la biela, seguida de tres Juntas de orientación y las dos de la pinza: catorce piezas y nueve grados de libertad medidos por mando. La consola mide ochocientos de ancho, mil de fondo con los pedales y mil trescientos cincuenta de alto, y pesa unos cuarenta kilos.',
        'General assembly. The frame is the root; from it hang with fixed joints the armrest with the emergency stop, the platform with the two masters and the computer, the viewer with its two displays and the sensor, and the pedal base. Each master is a chain of three positioning joints, yaw, shoulder and elbow, closed by the crank and connecting-rod parallelogram, followed by three orientation joints and the two of the grip: fourteen parts and nine measured degrees of freedom per master. The console is 800 wide, 1000 deep with the pedals and 1350 tall, and weighs about 40 kilograms.',
      ),
    ),
    pasoSinGeometria(
      T('Vista explosionada', 'Exploded view'),
      T(
        'Vista explosionada. Separamos las piezas desde el centro de la consola para ver el orden de montaje: la capucha del visor con las dos pantallas y el sensor arriba; el reposabrazos y la seta delante; los dos mandos sobre la plataforma, cada uno con su base y su motor, el hombro con los otros dos motores, el brazo, el antebrazo, la manivela con el contrapeso, la biela, las dos horquillas del cardán, el mango y los dos dedos; la Raspberry Pi al fondo y la base de pedales con sus tres pedales en el suelo.',
        'Exploded view. We spread the parts out from the centre of the console to see the assembly order: the viewer hood with the two displays and the sensor on top; the armrest and the emergency stop at the front; the two masters on the platform, each with its base and motor, the shoulder with the other two motors, the upper arm, the forearm, the counterweighted crank, the connecting rod, the two gimbal yokes, the handle and the two fingers; the Raspberry Pi at the back and the pedal base with its three pedals on the floor.',
      ),
    ),
    pasoSinGeometria(
      T('Simulación: gesto de sutura con embrague', 'Simulation: suturing gesture with clutch'),
      T(
        'Simulación de un punto de sutura, en un ciclo de ocho segundos. Al principio los mandos están quietos; a un segundo y medio el pedal de embrague baja once grados y empieza el seguimiento. La mano derecha, el portaagujas, cierra la pinza sobre la aguja y describe el arco: baja veinticuatro milímetros, avanza dieciséis y gira la muñeca cincuenta grados de balanceo para clavar la aguja siguiendo su curvatura, mientras la izquierda sujeta el tejido y acompaña. Las trayectorias de los seis ejes de cada mando salen de la cinemática inversa del paralelogramo, de modo que biela y manivela siguen paralelas al brazo y al antebrazo. En el instrumento, esos veinticuatro milímetros serán ocho: escalado tres a uno. Al final la pinza se abre, el embrague se suelta y el ciclo se repite.',
        'Simulation of one suture stitch, in an eight-second cycle. At first the masters are still; at one and a half seconds the clutch pedal drops eleven degrees and tracking begins. The right hand, the needle driver, closes the grip on the needle and traces the arc: it drops 24 millimetres, advances 16 and rolls the wrist 50 degrees to drive the needle along its curvature, while the left one holds the tissue and follows. The trajectories of the six axes of each master come from the inverse kinematics of the parallelogram, so that rod and crank stay parallel to the upper arm and forearm. At the instrument those 24 millimetres become 8: 3:1 scaling. At the end the grip opens, the clutch is released and the cycle repeats.',
      ),
      'sim',
    ),
  ],
  en: { ...EN_CONSOLA, ...EN, Fijo: 'Fixed' },
};

export default ex;
