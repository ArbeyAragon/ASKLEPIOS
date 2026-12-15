// Robot quirúrgico CET-QUIR: quirófano simulado completo y teleoperación. Sala de 7 × 6 m con mesa quirúrgica,
// lámpara cialítica y torre de vídeo (grupo 'Quirófano'); maniquí con fantoma abdominal transparente y tres trocares
// (grupo 'Paciente'); carro del paciente de 800 × 800 cuya columna y pluma sostienen los tres brazos con RCM
// (dos instrumentales, portaagujas y pinza, y uno de cámara) colocados de modo que el centro remoto de cada brazo
// coincide exactamente con su trocar; consola del cirujano a 2,5 m de la mesa. Los brazos exteriores van inclinados
// 25° hacia fuera para que sus hombros (300 mm sobre el trocar) no choquen con los del brazo central, y así los
// instrumentos triangulan hacia el campo. Teleoperación: el mismo gesto de sutura de los mandos (gestoSutura) se
// repite en las puntas de los instrumentos escalado 1:3 (cinemática inversa sobre el RCM: guiñada, cabeceo,
// inserción, roll, muñeca y pinza) en fase con la consola (mismo T_GESTO y T_EMBRAGUE); la cámara apunta entre los
// dos instrumentos con un pequeño paneo. Frente hacia −Y, arriba +Z, z = 0 en el suelo; la mesa en el origen; mm.
// Mecanismos de dominio público (RCM de Taylor, US5397323, vencida en 2015) o diseño propio; libertad de operación
// no garantizada. Plataforma de investigación: no es un dispositivo clínico.
import * as THREE from 'three';
import type { CetcadAPI } from '../../api';
import type { ExampleScript } from '../../exampleScripts';
import { L } from '../../../i18n';
import { componentWorldMatrices } from '../../assembly';
import {
  type Ctx, type V3, type At, type BrazoIds, type TipoInstrumento, EN_COMUN, construirBrazo, pasoSinGeometria, soloCatalogo,
  cilindroEntre, rectCotado, circuloCotado, fijo, r4, ALFA, Z_RCM, P_RCM, L_PAR, ejeInstrumento, insertar,
} from './_quir-comun';
import { EN_CONSOLA, construirConsola, construirTorreVideo, gestoSutura, type Gesto, ESCALA, T_GESTO, T_EMBRAGUE } from './_quir-consola';
import { rectRedondeado } from '../terrestres/_t1-comun';

// ---------- traducciones (clave = texto español exacto) ----------
const EN: Record<string, string> = { ...EN_COMUN, ...EN_CONSOLA };
const T = (es: string, en: string): string => { EN[es] = en; return L(es, en); };
const D = Math.PI / 180;
const r3 = (v: number) => Math.round(v * 1e3) / 1e3;
const f1 = (v: number) => v.toFixed(1).replace('.', ',');
const f0 = (v: number) => Math.round(v).toString();

// ---------- grupos ----------
const G_QUIR = T('Quirófano', 'Operating room');
const G_PAC = T('Paciente', 'Patient');
const G_CARRO = T('Carro del paciente', 'Arm cart');
const G_CONSOLA = T('Consola', 'Console');

// ---------- cotas de la sala (mm) ----------
const SALA_X = 7000, SALA_Y = 6000;
const Z_MESA = 800; // cara superior de la colchoneta
const MESA_W = 600, MESA_D = 2000;
const Y_T = -150, Z_T = 1000; // plano de los trocares: abdomen del maniquí, 200 mm sobre la mesa
const INCL = 25; // inclinación hacia fuera de los brazos instrumentales (°)
const SEP_PUNTAS = 30; // semiseparación de las puntas de los instrumentos en el campo
const S: V3 = [0, Y_T - 70, Z_T - 90]; // punto de sutura (tejido del fantoma)
const D_PUNTA = 452 - 330; // 122: distancia punta ↔ RCM en la pose nominal (cara de cambio rápido a 330 del RCM)
const D_PUNTA_CAM = 390 - 330; // 60: ídem para el endoscopio
const D_CAM = 45; // la punta del endoscopio se mantiene a 45 mm del centro del campo
const X_CONSOLA = -2800; // la mesa mide 600 de ancho: 2,5 m del borde
const Y_CARRO = 1400; // centro del carro (a la cabecera de la mesa)
const Z_PLUMA = 1800, H_PLUMA = 100, W_PLUMA = 120; // pluma y travesaño sobre los brazos
const Z_SOPORTE_TOP = 1860; // los soportes de los brazos entran en el travesaño hasta esta altura
const INSTANTES = [0, 1.9, 2.8, 3.7, 4.6, 5.5, 6.4];

// ---------- los tres brazos ----------
interface DefBrazo { k: 'der' | 'izq' | 'cam'; es: string; en: string; tipo?: TipoInstrumento; trocar: V3; phi: number; off: V3 }
const BRAZOS: DefBrazo[] = [
  // la cámara mira hacia −Y: la derecha de la imagen es −X, así que el portaagujas de la mano derecha entra por x = −100
  { k: 'der', es: 'Brazo 1 (portaagujas, mano derecha)', en: 'Arm 1 (needle driver, right hand)', tipo: 'portaagujas', trocar: [-100, Y_T, Z_T], phi: -INCL, off: [-SEP_PUNTAS, 0, 0] },
  { k: 'izq', es: 'Brazo 2 (pinza, mano izquierda)', en: 'Arm 2 (grasper, left hand)', tipo: 'pinza', trocar: [100, Y_T, Z_T], phi: INCL, off: [SEP_PUNTAS, 0, 0] },
  { k: 'cam', es: 'Brazo 3 (cámara)', en: 'Arm 3 (camera)', trocar: [0, Y_T, Z_T], phi: 0, off: [0, 0, 0] },
];
const nombreBrazo = (b: DefBrazo) => T(b.es, b.en);
// raíz del brazo: el RCM está en (0, 0, 800) de su marco, luego at = trocar − Ry(φ)·(0, 0, 800); el eje de guiñada
// (vertical del marco) pasa por el RCM, por lo que cualquier giro del marco alrededor del trocar lo conserva
const atBrazo = (b: DefBrazo): At => ({ x: r4(b.trocar[0] - Z_RCM * Math.sin(b.phi * D)), y: b.trocar[1], z: r4(b.trocar[2] - Z_RCM * Math.cos(b.phi * D)), ry: b.phi || undefined });
const matBrazo = (b: DefBrazo): THREE.Matrix4 => {
  const a = atBrazo(b);
  return new THREE.Matrix4().makeTranslation(a.x!, a.y!, a.z!).multiply(new THREE.Matrix4().makeRotationY(b.phi * D));
};
// dirección «hacia fuera del paciente» del eje nominal de cada brazo (+U1 del marco del brazo, en el mundo)
const arriba = (b: DefBrazo): V3 => new THREE.Vector3(0, Math.sin(ALFA * D), Math.cos(ALFA * D)).applyMatrix4(new THREE.Matrix4().makeRotationY(b.phi * D)).toArray() as V3;

// ---------- cinemática inversa sobre el RCM ----------
// Punto objetivo en el mundo → valores de las juntas del brazo (guiñada y cabeceo que orientan el eje del RCM al
// objetivo e inserción que lleva la punta hasta él). Inversa exacta de ejeInstrumento (_quir-comun).
interface Q { yaw: number; pitch: number; ins: number }
function ikBrazo(b: DefBrazo, objetivoMundo: V3): Q {
  const p = new THREE.Vector3(...objetivoMundo).applyMatrix4(matBrazo(b).clone().invert());
  const v = p.sub(new THREE.Vector3(...P_RCM));
  const prof = v.length();
  const d = v.clone().divideScalar(prof);
  const yaw = Math.atan2(d.x, -d.y) / D;
  const pitch = ALFA - Math.acos(Math.max(-1, Math.min(1, -d.z))) / D; // rotX(pitch)·(−U1) = (0, −sin(α − pitch), −cos(α − pitch))
  return { yaw, pitch, ins: prof - (b.k === 'cam' ? D_PUNTA_CAM : D_PUNTA) };
}
// desplazamiento de la punta (mundo) a partir del gesto del mando: la cámara mira hacia −Y, así que la derecha del
// cirujano (+X del mando) es −X del mundo y «hacia el cirujano» (−Y del mando) es acercarse a la cámara (+Y)
const desplazamiento = (g: Gesto): V3 => [-g.dx / ESCALA, -g.dy / ESCALA, g.dz / ESCALA];
const suma = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
function objetivoPunta(b: DefBrazo, t: number): V3 {
  if (b.k === 'cam') {
    const m = suma(objetivoPunta(BRAZOS[0], t), objetivoPunta(BRAZOS[1], t));
    return [m[0] / 2 + 8 * Math.sin((2 * Math.PI * t) / T_GESTO), m[1] / 2, m[2] / 2]; // centro del campo + paneo ±8 mm
  }
  return suma(suma(S, b.off), desplazamiento(gestoSutura(b.k, t)));
}
// objetivo de la cámara: el punto al que apunta queda D_CAM por delante de la punta, sobre el eje del RCM
function qCamara(t: number): Q {
  const b = BRAZOS[2];
  const q = ikBrazo(b, objetivoPunta(b, t));
  return { ...q, ins: q.ins - D_CAM };
}
const qBrazo = (b: DefBrazo, t: number): Q => (b.k === 'cam' ? qCamara(t) : ikBrazo(b, objetivoPunta(b, t)));

// ---------- comprobación analítica (en la carga): el eje del instrumento pasa por el trocar en toda la teleoperación ----------
function comprobacionAnalitica() {
  const out = BRAZOS.map((b) => {
    const M = matBrazo(b);
    let distMax = 0, errPunta = 0, yawMax = 0, pitchMax = 0, insMin = 1e9, insMax = -1e9;
    for (const t of INSTANTES) {
      const q = qBrazo(b, t);
      const { p, d } = ejeInstrumento(q);
      const P = new THREE.Vector3(...p).applyMatrix4(M);
      const Dd = new THREE.Vector3(...d).transformDirection(M);
      const v = new THREE.Vector3(...b.trocar).sub(P);
      distMax = Math.max(distMax, v.clone().sub(Dd.clone().multiplyScalar(v.dot(Dd))).length());
      if (b.k !== 'cam') errPunta = Math.max(errPunta, P.clone().addScaledVector(Dd, 452).distanceTo(new THREE.Vector3(...objetivoPunta(b, t))));
      yawMax = Math.max(yawMax, Math.abs(q.yaw)); pitchMax = Math.max(pitchMax, Math.abs(q.pitch)); insMin = Math.min(insMin, q.ins); insMax = Math.max(insMax, q.ins);
    }
    return { k: b.k, distMax, errPunta, yawMax, pitchMax, insMin, insMax, at: atBrazo(b) };
  });
  return out;
}
const ANALITICA = comprobacionAnalitica();
const DIST_MAX = Math.max(...ANALITICA.map((a) => a.distMax));
const ERR_PUNTA = Math.max(...ANALITICA.map((a) => a.errPunta));
// separación de los hombros (pivote O, 300 mm sobre el trocar) entre el brazo 1 y el de cámara
const O_MUNDO = (b: DefBrazo) => new THREE.Vector3(0, 0, Z_RCM + L_PAR).applyMatrix4(matBrazo(b));
const SEP_HOMBROS = O_MUNDO(BRAZOS[0]).distanceTo(O_MUNDO(BRAZOS[2]));

// ---------- muestreo de las trayectorias (dt = 0,2 s, como la consola) y sustitución de las juntas ----------
const N_MUESTRAS = Math.round(T_GESTO / 0.2);
const tiempos = Array.from({ length: N_MUESTRAS + 1 }, (_, i) => Math.round(i * 0.2 * 100) / 100);
type Pose = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };
// cambia la junta (revoluta o deslizante) que mueve a `hijo` por una junta libre con la trayectoria `pose(t)`
function conTrayectoria(cad: CetcadAPI, hijo: string, pose: (t: number) => Pose): void {
  const j = (cad.doc().joints ?? []).find((x) => x.childId === hijo && x.type !== 'rigid');
  if (!j) throw new Error(`sin junta móvil para ${hijo}`);
  const keys = tiempos.map((t) => { const p = pose(t); return { t, x: r3(p.x ?? 0), y: r3(p.y ?? 0), z: r3(p.z ?? 0), rx: r3(p.rx ?? 0), ry: r3(p.ry ?? 0), rz: r3(p.rz ?? 0) }; });
  cad.removeJoint(j.id);
  cad.joint({ type: 'free', parent: j.parentId, child: hijo, origin: j.origin, axis: j.axis, name: j.name, path: { keys, loop: true } });
}
const hijosMoviles = (cad: CetcadAPI, padre: string) => (cad.doc().joints ?? []).filter((x) => x.parentId === padre && x.type !== 'rigid');
const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
// aplica la teleoperación a un brazo: cadena del RCM, roll, muñeca y mordazas
function teleoperar(cad: CetcadAPI, b: DefBrazo, ids: BrazoIds): void {
  const q = (t: number) => qBrazo(b, t);
  conTrayectoria(cad, ids.hombro, (t) => ({ rz: q(t).yaw }));
  conTrayectoria(cad, ids.brazoSup, (t) => ({ rx: q(t).pitch }));
  conTrayectoria(cad, ids.tiranteSup, (t) => ({ rx: q(t).pitch }));
  conTrayectoria(cad, ids.brazoInf, (t) => ({ rx: -q(t).pitch }));
  conTrayectoria(cad, ids.tiranteInf, (t) => ({ rx: -q(t).pitch }));
  conTrayectoria(cad, ids.guia, (t) => ({ rx: q(t).pitch }));
  conTrayectoria(cad, ids.carro, (t) => ({ z: q(t).ins }));
  if (b.k === 'cam') { conTrayectoria(cad, ids.adaptador, () => ({ rz: 0 })); return; }
  const g = (t: number) => gestoSutura(b.k as 'der' | 'izq', t);
  conTrayectoria(cad, ids.adaptador, (t) => ({ rz: -g(t).roll })); // el roll del cardán gira el instrumento entero
  const [muneca] = hijosMoviles(cad, ids.instrumento);
  conTrayectoria(cad, muneca.childId, (t) => ({ rx: lim(g(t).pitch, 70) }));
  const [horquilla] = hijosMoviles(cad, muneca.childId);
  conTrayectoria(cad, horquilla.childId, (t) => ({ ry: lim(-g(t).yaw, 70) }));
  for (const m of hijosMoviles(cad, horquilla.childId)) { // mordazas: la derecha (valor +30) abre hacia +Y local
    const lado = m.value >= 0 ? 1 : -1;
    conTrayectoria(cad, m.childId, (t) => ({ ry: lado * Math.min(60, 2 * g(t).apertura) }));
  }
}

// ---------- piezas del quirófano (coordenadas del mundo, ancladas) ----------
function docSuelo(cad: CetcadAPI) {
  return cad.buildPart(T('Suelo del quirófano', 'Operating room floor'), (p) => {
    const s = p.sketch('XY', -50, undefined, undefined, T('Planta de la sala', 'Room plan'));
    rectCotado(s, -SALA_X / 2, -SALA_Y / 2, SALA_X / 2, SALA_Y / 2);
    const f = p.extrude({ sketch: s.finish(), distance: 50, color: '#d9dfe3', name: T('Losa del suelo', 'Floor slab') });
    p.setMaterial(f.bodyId, 'pom');
    // zócalo bajo (150 mm) en el perímetro: marca la sala sin tapar la vista
    let z: string | undefined;
    for (const [x, y, w, d] of [[0, -SALA_Y / 2 + 25, SALA_X, 50], [0, SALA_Y / 2 - 25, SALA_X, 50], [-SALA_X / 2 + 25, 0, 50, SALA_Y - 100], [SALA_X / 2 - 25, 0, 50, SALA_Y - 100]]) {
      const b = p.box({ x, y, z: 0, w, d, h: 150, op: z ? 'add' : 'new', body: z, color: '#9fb3c2', name: T('Zócalo', 'Skirting') });
      z = z ?? b.bodyId;
    }
    p.setMaterial(z!, 'abs');
  });
}
function docMesa(cad: CetcadAPI) {
  return cad.buildPart(T('Mesa quirúrgica', 'Operating table'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, T('Planta de la base de la mesa', 'Table base plan'));
    rectRedondeado(s, -250, -450, 250, 450, 60);
    const b = p.extrude({ sketch: s.finish(), distance: 100, color: '#6b7280', name: T('Base', 'Base') });
    p.setMaterial(b.bodyId, 'steel');
    p.box({ x: 0, y: 0, z: 100, w: 300, d: 500, h: Z_MESA - 30 - 100 - 30, op: 'add', body: b.bodyId }); // columna hasta el tablero
    const t = p.sketch('XY', Z_MESA - 60, undefined, undefined, T('Planta del tablero', 'Table top plan'));
    rectCotado(t, -MESA_W / 2, -MESA_D / 2, MESA_W / 2, MESA_D / 2);
    const tab = p.extrude({ sketch: t.finish(), distance: 30, color: '#aeb5bf', name: T('Tablero', 'Table top') });
    p.setMaterial(tab.bodyId, 'ss-304');
    const col = p.box({ x: 0, y: 0, z: Z_MESA - 30, w: MESA_W - 20, d: MESA_D - 20, h: 30, color: '#2f5d8a', name: T('Colchoneta', 'Mattress') });
    p.setMaterial(col.bodyId, 'tpu');
    for (const sx of [-1, 1]) p.box({ x: sx * (MESA_W / 2 + 8), y: 0, z: Z_MESA - 45, w: 10, d: 1800, h: 25, op: 'add', body: tab.bodyId }); // carriles laterales
  });
}
function docLampara(cad: CetcadAPI) {
  const A: V3 = [-700, Y_T - 400, 2500], B: V3 = [-300, Y_T - 200, 2500], C: V3 = [-300, Y_T - 150, 2150];
  return cad.buildPart(T('Lámpara cialítica', 'Surgical light'), (p) => {
    const an = p.cylinder({ x: A[0], y: A[1], z: 2970, r: 150, h: 30, color: '#9aa0a8', name: T('Anclaje al techo', 'Ceiling anchor') });
    p.setMaterial(an.bodyId, 'steel');
    p.cylinder({ x: A[0], y: A[1], z: A[2], r: 30, h: 2970 - A[2], op: 'add', body: an.bodyId });
    const br = cilindroEntre(p, A, B, 25, { color: '#c9ced6', name: T('Brazo horizontal', 'Horizontal arm') });
    p.setMaterial(br.bodyId, 'aluminum');
    p.sphere({ x: B[0], y: B[1], z: B[2], r: 45, op: 'add', body: br.bodyId });
    cilindroEntre(p, B, C, 25, { op: 'add', body: br.bodyId });
    p.sphere({ x: C[0], y: C[1], z: C[2], r: 40, op: 'add', body: br.bodyId });
    const cab = p.cylinder({ x: C[0], y: C[1], z: 2080, r: 300, h: 70, color: '#eef0f3', name: T('Cabezal Ø600', 'Ø600 light head') });
    p.setMaterial(cab.bodyId, 'abs');
    const v = p.cylinder({ x: C[0], y: C[1], z: 2075, r: 280, h: 5, color: '#fff7d6', name: T('Difusor', 'Diffuser') });
    p.setMaterial(v.bodyId, 'glass');
    const m = p.cylinder({ x: C[0], y: C[1], z: 2015, r: 15, h: 60, color: '#4a6fa5', name: T('Mango estéril', 'Sterile handle') });
    p.setMaterial(m.bodyId, 'pp');
  });
}
// ---------- paciente: maniquí, fantoma transparente, trocares y tejido ----------
function docManiqui(cad: CetcadAPI) {
  return cad.buildPart(T('Maniquí', 'Mannequin'), (p) => {
    const s = p.sketch('XY', Z_MESA, undefined, undefined, T('Planta del tórax', 'Chest plan'));
    rectRedondeado(s, -175, Y_T + 200, 175, Y_T + 600, 60);
    const t = p.extrude({ sketch: s.finish(), distance: Z_T - Z_MESA, color: '#e8c9a8', name: T('Tórax', 'Chest') });
    p.setMaterial(t.bodyId, 'silicone');
    p.cylinder({ x: 0, y: Y_T + 640, z: 890, r: 45, h: 100, axis: 'y', op: 'add', body: t.bodyId }); // cuello
    p.sphere({ x: 0, y: Y_T + 740, z: 895, r: 95, op: 'add', body: t.bodyId }); // cabeza
    for (const sx of [-1, 1]) {
      p.box({ x: sx * 90, y: Y_T - 650, z: Z_MESA, w: 150, d: 900, h: 130, op: 'add', body: t.bodyId }); // piernas
      p.box({ x: sx * 245, y: Y_T + 250, z: Z_MESA, w: 70, d: 650, h: 80, op: 'add', body: t.bodyId }); // brazos a los lados
    }
  });
}
function docFantoma(cad: CetcadAPI) {
  return cad.buildPart(T('Fantoma abdominal transparente', 'Transparent abdominal phantom'), (p) => {
    const s = p.sketch('XY', Z_MESA, undefined, undefined, T('Planta del fantoma', 'Phantom plan'));
    rectCotado(s, -200, Y_T - 200, 200, Y_T + 200);
    for (const b of BRAZOS) { s.point(b.trocar[0], b.trocar[1]); s.circle(b.trocar[0], b.trocar[1], 7, { construction: true }); }
    s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: 14, labelX: 60, labelY: Y_T + 60 });
    s.dimension({ type: 'horizontal', refs: [s.points().find((q) => Math.abs(q.x + 100) < 1e-3 && Math.abs(q.y - Y_T) < 1e-3)!.id, s.points().find((q) => Math.abs(q.x - 100) < 1e-3 && Math.abs(q.y - Y_T) < 1e-3)!.id], value: 200, labelX: 0, labelY: Y_T - 60 });
    const f = p.extrude({ sketch: s.finish(), distance: Z_T - Z_MESA, color: '#cfe0e6', name: T('Fantoma abdominal transparente', 'Transparent abdominal phantom') });
    p.setMaterial(f.bodyId, 'pc');
    p.box({ x: 0, y: Y_T, z: Z_MESA + 8, w: 384, d: 384, h: Z_T - Z_MESA - 16, op: 'remove', body: f.bodyId }); // cavidad (pared 8)
    for (const b of BRAZOS) { // paso de cada trocar, a lo largo del eje nominal de su brazo
      const u = arriba(b);
      cilindroEntre(p, suma(b.trocar, [-25 * u[0], -25 * u[1], -25 * u[2]]), suma(b.trocar, [25 * u[0], 25 * u[1], 25 * u[2]]), 7, { op: 'remove', body: f.bodyId });
    }
    const post = p.box({ x: S[0], y: S[1], z: Z_MESA + 8, w: 20, d: 20, h: S[2] - 4 - (Z_MESA + 8), color: '#cfe0e6', name: T('Soporte del tejido', 'Tissue post') });
    p.setMaterial(post.bodyId, 'pc');
    const tej = p.box({ x: S[0], y: S[1], z: S[2] - 4, w: 60, d: 40, h: 8, color: '#d98c9a', name: T('Tejido de sutura (silicona)', 'Suture tissue (silicone)') });
    p.setMaterial(tej.bodyId, 'silicone');
    p.box({ x: S[0], y: S[1], z: S[2] - 1, w: 30, d: 1.5, h: 6, op: 'remove', body: tej.bodyId }); // incisión
  });
}
// trocar: paso interior con 1 mm radial de holgura al instrumento (Ø8 → paso Ø10, trocar Ø13) y 2 mm al endoscopio
// (Ø10 → paso Ø14, trocar Ø17): el trocar queda fijo en el fantoma y el instrumento se inclina unos grados alrededor
// del RCM (en el abdomen real el trocar bascula con él)
function docTrocar(cad: CetcadAPI, rIn = 5, rOut = 6.5) {
  const d = rOut * 2;
  const nombre = T(`Trocar Ø${d}`, `Ø${d} trocar`);
  return cad.buildPart(nombre, (p) => {
    const s = p.sketch('XY', -40, undefined, undefined, T('Sección del trocar', 'Trocar section'));
    circuloCotado(s, 0, 0, rOut, 12, 12);
    s.circle(0, 0, rIn, { construction: true });
    s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: rIn * 2, labelX: -12, labelY: -12 });
    const t = p.extrude({ sketch: s.finish(), distance: 80, color: '#4a6fa5', name: nombre });
    p.setMaterial(t.bodyId, 'plastic');
    p.cylinder({ z: 33, r: rOut + 4, h: 7, op: 'add', body: t.bodyId }); // collarín exterior
    p.cylinder({ z: -41, r: rIn, h: 82, op: 'remove', body: t.bodyId });
  });
}
// ---------- carro del paciente: plataforma con ruedas, armario, columna, pluma, travesaño y soportes ----------
function docCarro(cad: CetcadAPI) {
  return cad.buildPart(T('Carro del paciente', 'Arm cart'), (p) => {
    const s = p.sketch('XY', 150, undefined, undefined, T('Planta del carro 800 × 800', '800 × 800 cart plan'));
    rectRedondeado(s, -400, Y_CARRO - 400, 400, Y_CARRO + 400, 40);
    const c = p.extrude({ sketch: s.finish(), distance: 50, color: '#5b6069', name: T('Plataforma', 'Deck') });
    p.setMaterial(c.bodyId, 'steel');
    let r: string | undefined;
    for (const [x, y] of [[-340, Y_CARRO - 340], [340, Y_CARRO - 340], [-340, Y_CARRO + 340], [340, Y_CARRO + 340]]) {
      const w = p.cylinder({ x, y, z: 60, r: 60, h: 40, axis: 'x', op: r ? 'add' : 'new', body: r, color: '#1c1c1c', name: T('Ruedas Ø120 con freno', 'Ø120 braked casters') });
      r = r ?? w.bodyId;
      p.box({ x, y, z: 118, w: 30, d: 30, h: 32, op: 'add', body: c.bodyId }); // vástago
    }
    p.setMaterial(r!, 'rubber');
    const arm = p.box({ x: 0, y: Y_CARRO + 50, z: 200, w: 700, d: 400, h: 600, color: '#eef0f3', name: T('Armario de potencia y control', 'Power and control cabinet') });
    p.setMaterial(arm.bodyId, 'steel');
    p.box({ x: 0, y: Y_CARRO + 50, z: 200, w: 160, d: 160, h: Z_PLUMA + H_PLUMA - 200, op: 'add', body: c.bodyId }); // columna 160 × 160
    p.box({ x: 0, y: (Y_T - W_PLUMA / 2 + Y_CARRO + 130) / 2, z: Z_PLUMA, w: W_PLUMA, d: Y_CARRO + 130 - (Y_T - W_PLUMA / 2), h: H_PLUMA, op: 'add', body: c.bodyId }); // pluma
    p.box({ x: 0, y: Y_T, z: Z_PLUMA, w: 1240, d: W_PLUMA, h: H_PLUMA, op: 'add', body: c.bodyId }); // travesaño
    for (const b of BRAZOS) { // soporte de cada brazo: bloque en el marco del brazo sobre la viga (z local 1480,5 → travesaño)
      const a = atBrazo(b);
      const h = (Z_SOPORTE_TOP - a.z!) / Math.cos(b.phi * D) - 1480.5;
      const centro = new THREE.Vector3(0, -20, 1480.5 + h / 2).applyMatrix4(matBrazo(b));
      p.box({ x: r4(centro.x), y: r4(centro.y), z: r4(centro.z - h / 2), w: 100, d: 60, h: r4(h), ry: b.phi || undefined, op: 'add', body: c.bodyId });
    }
  });
}
function docSupervisor(cad: CetcadAPI) {
  return cad.buildPart(T('Supervisor de seguridad', 'Safety supervisor'), (p) => {
    const z0 = 800;
    const caja = p.box({ x: 200, y: Y_CARRO + 50, z: z0, w: 200, d: 150, h: 80, color: '#f2cd37', name: T('Caja del supervisor (eda-quir-supervisor)', 'Supervisor box (eda-quir-supervisor)') });
    p.setMaterial(caja.bodyId, 'abs');
    const seta = p.cylinder({ x: 0, y: Y_CARRO - 120, z: z0, r: 22, h: 20, color: '#f2cd37', name: T('Seta de emergencia del carro', 'Cart emergency stop') });
    p.setMaterial(seta.bodyId, 'abs');
    const bot = p.cylinder({ x: 0, y: Y_CARRO - 120, z: z0 + 20, r: 20, h: 22, color: '#b3232d', name: T('Pulsador', 'Mushroom button') });
    p.setMaterial(bot.bodyId, 'abs');
    const col = p.cylinder({ x: -200, y: Y_CARRO + 50, z: z0, r: 10, h: 60, color: '#2e3338', name: T('Columna de señalización', 'Signal tower') });
    p.setMaterial(col.bodyId, 'plastic');
    const luces: [string, string, string][] = [['Luz verde: seguimiento', 'Green: following', '#3bb54a'], ['Luz ámbar: habilitado', 'Amber: enabled', '#f0a030'], ['Luz roja: parada segura', 'Red: safe stop', '#d63031']];
    luces.forEach(([es, en, color], i) => {
      const l = p.cylinder({ x: -200, y: Y_CARRO + 50, z: z0 + 60 + 30 * i, r: 25, h: 30, color, name: T(es, en) });
      p.setMaterial(l.bodyId, 'pc');
    });
  });
}

// ---------- estado del ejemplo ----------
interface Estado { brazos: Partial<Record<DefBrazo['k'], BrazoIds>>; ids: Record<string, string> }
const est = (ctx: Ctx): Estado => (ctx.quir as Estado) ?? (ctx.quir = { brazos: {}, ids: {} });

function pasoBrazo(b: DefBrazo, titulo: [string, string], narracion: [string, string]) {
  return {
    title: T(...titulo),
    narration: T(...narracion),
    show: 'part' as const,
    run: (cad: CetcadAPI, ctx: Ctx) => {
      est(ctx).brazos[b.k] = construirBrazo(cad, ctx, { nombre: nombreBrazo(b), at: atBrazo(b), grupo: nombreBrazo(b), conInstrumento: b.k !== 'cam', faseAnim: 0, columna: false, tipo: b.tipo });
    },
  };
}
const A1 = ANALITICA[0], A2 = ANALITICA[1], AC = ANALITICA[2];
const posEs = (a: At) => `(${f0(a.x!)}, ${f0(a.y!)}, ${f0(a.z!)})`;

const ex: ExampleScript = {
  id: 'quir-quirofano',
  name: T('Robot quirúrgico CET-QUIR: quirófano simulado y teleoperación', 'CET-QUIR surgical robot: simulated operating room and teleoperation'),
  kind: 'assembly',
  category: 'quirurgico',
  family: T('Robot quirúrgico / teleoperación', 'Surgical robot / teleoperation'),
  summary: T(
    'Quirófano simulado completo del robot quirúrgico open source CET-QUIR: sala de siete por seis metros con mesa quirúrgica, lámpara cialítica y torre de vídeo; maniquí con fantoma abdominal transparente y tres trocares; carro del paciente de ochocientos por ochocientos cuya pluma sostiene los tres brazos con centro remoto de movimiento (portaagujas, pinza y cámara estéreo) colocados de modo que cada centro remoto coincide exactamente con su trocar; consola del cirujano a dos metros y medio. Teleoperación simulada: el gesto de sutura de los mandos se repite en las puntas de los instrumentos escalado tres a uno, en fase con la consola, y la cámara apunta entre ambos.',
    'Complete simulated operating room of the CET-QUIR open-source surgical robot: a 7 by 6 m room with operating table, surgical light and video tower; a mannequin with a transparent abdominal phantom and three trocars; an 800 by 800 patient-side cart whose boom carries the three remote-centre-of-motion arms (needle driver, grasper and stereo camera) placed so that each remote centre coincides exactly with its trocar; the surgeon console 2.5 m away. Simulated teleoperation: the suturing gesture of the masters is repeated at the instrument tips scaled 3:1, in phase with the console, and the camera aims between them.',
  ),
  howItWorks: T(
    'Plataforma de investigación de cirugía mínimamente invasiva, no clínica. El cirujano se sienta en la consola, a dos metros y medio de la mesa, mete la cabeza en el visor estéreo y mueve los dos mandos maestros; un ordenador lee sus seis ejes y la pinza, divide los desplazamientos por tres y calcula, para cada brazo, la guiñada, el cabeceo y la inserción que llevan la punta del instrumento al punto pedido girando siempre alrededor del trocar: el doble paralelogramo de Taylor hace que el eje del instrumento pase por el centro remoto sea cual sea la pose, de modo que la pared abdominal del fantoma no sufre fuerzas laterales. Los tres brazos cuelgan de la pluma de un carro; los dos instrumentales van inclinados veinticinco grados hacia fuera para que sus hombros no choquen y para que los instrumentos triangulen hacia el campo, y el de cámara, vertical, apunta entre los dos. El supervisor de seguridad, independiente del ordenador de control, solo deja moverse a los brazos cuando el cirujano tiene la cabeza en el visor y el embrague pisado, y corta la potencia ante una seta, una pérdida de presencia o una latencia excesiva. Mecanismos de dominio público (patente US5397323 vencida en 2015) o propios; libertad de operación no garantizada.',
    'Research platform for minimally invasive surgery, non-clinical. The surgeon sits at the console, 2.5 m from the table, puts the head into the stereo viewer and moves the two master controllers; a computer reads their six axes and the grip, divides the displacements by three and computes, for each arm, the yaw, pitch and insertion that bring the instrument tip to the requested point while always pivoting about the trocar: the Taylor double parallelogram makes the instrument axis pass through the remote centre whatever the pose, so the abdominal wall of the phantom sees no lateral forces. The three arms hang from the boom of a cart; the two instrument arms lean 25 degrees outwards so their shoulders do not collide and the instruments triangulate towards the field, and the camera arm, vertical, aims between them. The safety supervisor, independent from the control computer, only lets the arms move when the surgeon has the head in the viewer and the clutch pressed, and cuts the power on an emergency stop, loss of presence or excessive latency. Public-domain mechanisms (patent US5397323 expired in 2015) or our own; freedom to operate not guaranteed.',
  ),
  get parts() { return soloCatalogo(['gimbal-gm5208', 'reductor-cicloidal-20', 'gimbal-gm4108h', 'gimbal-gm2804', 'encoder-as5048a', 'guia-mgn12h-300', 'nema17-planetario-19', 'correa-gt2-6', 'nitinol-hilo-0-3', 'tubo-inox-8x0-5', 'camara-ov9281-dual', 'pantalla-5-5-2k', 'pedal-industrial', 'seta-emergencia-22', 'rele-seguridad-24v', 'fuente-24v-10a', 'rpi-5']); },
  view: [-1, -1.1, 0.5],
  steps: [
    {
      title: T('El quirófano: suelo y lámpara cialítica', 'The operating room: floor and surgical light'),
      narration: T(
        `Empezamos por la sala, en el grupo «Quirófano», que las comprobaciones de interferencias y la jerarquía del robot ignoran. En el Sketch «Planta de la sala» dibujamos la losa de ${f0(SALA_X / 1000)} por ${f0(SALA_Y / 1000)} metros, la extruimos cincuenta milímetros bajo el cero del suelo y añadimos un zócalo de ciento cincuenta para marcar el perímetro sin tapar la vista. La lámpara cialítica cuelga de un anclaje al techo a tres metros: un brazo horizontal, un brazo articulado y un cabezal de seiscientos milímetros de diámetro con mango estéril, a poco más de dos metros sobre el abdomen, por encima de la pluma del carro que veremos después.`,
        `We start with the room, in the "Operating room" group, which the interference checks and the robot hierarchy ignore. In the "Room plan" sketch we draw the ${SALA_X / 1000} by ${SALA_Y / 1000} m slab, extrude it 50 mm below the floor zero and add a 150 mm skirting to mark the perimeter without blocking the view. The surgical light hangs from a ceiling anchor at 3 m: a horizontal arm, an articulated arm and a 600 mm diameter head with a sterile handle, just over 2 m above the abdomen, above the cart boom we will see later.`,
      ),
      show: 'part',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.ids.suelo = insertar(cad, { name: T('Suelo del quirófano', 'Operating room floor'), part: docSuelo(cad), grounded: true, group: G_QUIR });
        e.ids.lampara = insertar(cad, { name: T('Lámpara cialítica', 'Surgical light'), part: docLampara(cad), grounded: true, group: G_QUIR });
      },
    },
    {
      title: T('Mesa quirúrgica, maniquí y fantoma con tres trocares', 'Operating table, mannequin and phantom with three trocars'),
      narration: T(
        `La mesa va en el origen: base de quinientos por novecientos, columna, tablero de acero inoxidable de ${f0(MESA_W)} por ${f0(MESA_D)} con carriles laterales y colchoneta hasta ${f0(Z_MESA)} milímetros de altura. Sobre ella, en el grupo «Paciente», el maniquí de silicona con la cabeza hacia +Y, y en lugar del abdomen un fantoma de policarbonato transparente de cuatrocientos por cuatrocientos por doscientos, con pared de ocho, para ver los instrumentos dentro. En su tapa, a ${f0(Z_T)} milímetros del suelo, el Sketch «Planta del fantoma» marca los tres trocares: el de cámara en el centro y los dos instrumentales a cien milímetros a cada lado, con el paso de catorce taladrado a lo largo del eje nominal de cada brazo. Dentro, a ${f0(Z_T - S[2])} milímetros bajo la tapa, un tejido de silicona con una incisión es el punto de sutura.`,
        `The table sits at the origin: a 500 by 900 base, column, ${MESA_W} by ${MESA_D} stainless-steel top with side rails and a mattress up to ${Z_MESA} mm high. On it, in the "Patient" group, the silicone mannequin with the head towards +Y and, instead of the abdomen, a transparent polycarbonate phantom of 400 by 400 by 200 with an 8 mm wall, to see the instruments inside. On its lid, ${Z_T} mm above the floor, the "Phantom plan" sketch marks the three trocars: the camera one at the centre and the two instrument ones 100 mm to each side, with the Ø14 passage drilled along the nominal axis of each arm. Inside, ${Z_T - S[2]} mm below the lid, a silicone tissue with an incision is the suturing point.`,
      ),
      show: 'part',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.ids.mesa = insertar(cad, { name: T('Mesa quirúrgica', 'Operating table'), part: docMesa(cad), grounded: true, group: G_QUIR });
        e.ids.maniqui = insertar(cad, { name: T('Maniquí', 'Mannequin'), part: docManiqui(cad), grounded: true, group: G_PAC });
        e.ids.fantoma = insertar(cad, { name: T('Fantoma abdominal transparente', 'Transparent abdominal phantom'), part: docFantoma(cad), grounded: true, group: G_PAC });
        const dt = docTrocar(cad);
        const dtCam = docTrocar(cad, 7, 8.5);
        for (const b of BRAZOS) {
          // el +Z del trocar sigue el eje nominal del brazo hacia fuera del paciente: Rx(−35°) y después Ry(φ)
          e.ids[`trocar-${b.k}`] = insertar(cad, { name: b.k === 'cam' ? T(`Trocar Ø17 · ${b.es}`, `Ø17 trocar · ${b.en}`) : T(`Trocar Ø13 · ${b.es}`, `Ø13 trocar · ${b.en}`), part: b.k === 'cam' ? dtCam : dt, at: { x: b.trocar[0], y: b.trocar[1], z: b.trocar[2], rx: -ALFA, ry: b.phi || undefined }, grounded: true, group: G_PAC });
        }
      },
    },
    {
      title: T('Carro del paciente: plataforma, columna, pluma y travesaño', 'Patient-side cart: deck, column, boom and crossbeam'),
      narration: T(
        `El carro del paciente va a la cabecera de la mesa: plataforma de ochocientos por ochocientos sobre cuatro ruedas de ciento veinte con freno, armario de potencia y control de setecientos por cuatrocientos por seiscientos, y una columna de ciento sesenta por ciento sesenta que sube hasta ${((Z_PLUMA + H_PLUMA) / 1000).toFixed(1).replace(".", ",")} metros. De la columna sale una pluma de ${f0(Y_CARRO + 130 - (Y_T - W_PLUMA / 2))} milímetros sobre el paciente y, en el plano de los trocares, un travesaño de ${f0(1240)} milímetros del que cuelgan tres soportes, uno por brazo. Los soportes de los brazos instrumentales están inclinados ${INCL} grados, como los brazos, y los tres bajan hasta medio milímetro de la viga de cada brazo; sus posiciones salen del mismo marco que colocará los brazos en los pasos siguientes.`,
        `The patient-side cart goes at the head of the table: an 800 by 800 deck on four Ø120 braked casters, a 700 by 400 by 600 power and control cabinet and a 160 by 160 column rising to ${(Z_PLUMA + H_PLUMA) / 1000} m. From the column a ${Y_CARRO + 130 - (Y_T - W_PLUMA / 2)} mm boom reaches over the patient and, in the trocar plane, a 1240 mm crossbeam from which three brackets hang, one per arm. The brackets of the instrument arms lean ${INCL} degrees like the arms, and all three come down to half a millimetre from each arm's beam; their positions come from the same frame that will place the arms in the next steps.`,
      ),
      show: 'part',
      run: (cad, ctx) => {
        est(ctx).ids.carro = insertar(cad, { name: T('Carro del paciente', 'Arm cart'), part: docCarro(cad), grounded: true, group: G_CARRO });
      },
    },
    pasoBrazo(BRAZOS[0], ['Brazo 1: portaagujas de la mano derecha', 'Arm 1: right-hand needle driver'], [
      `El primer brazo es el constructor completo del ejemplo del brazo con RCM, sin columna: viga corta, hombro de guiñada, doble paralelogramo, guía de inserción, carro, adaptador estéril y un portaagujas. Su marco tiene el centro remoto en (0, 0, 800), justo encima de la raíz, así que para que coincida con el trocar lo colocamos en ${posEs(A1.at)} e inclinamos el marco ${INCL} grados alrededor de Y, hacia −X: la raíz es trocar menos Ry(φ) por (0, 0, 800). La cámara mira hacia −Y, de modo que la derecha de la imagen es −X: el portaagujas de la mano derecha entra por el trocar de x igual a menos cien.`,
      `The first arm is the complete constructor of the RCM arm example, without column: short beam, yaw shoulder, double parallelogram, insertion guide, carriage, sterile adapter and a needle driver. Its frame has the remote centre at (0, 0, 800), right above the root, so to make it coincide with the trocar we place it at ${posEs(A1.at)} and lean the frame ${INCL} degrees about Y, towards −X: the root is the trocar minus Ry(φ) times (0, 0, 800). The camera looks towards −Y, so the right of the image is −X: the right-hand needle driver enters through the trocar at x equal to minus one hundred.`,
    ]),
    pasoBrazo(BRAZOS[1], ['Brazo 2: pinza de la mano izquierda', 'Arm 2: left-hand grasper'], [
      `El segundo brazo lleva la pinza de agarre y entra por el trocar de x igual a cien, con la raíz en ${posEs(A2.at)} e inclinado ${INCL} grados hacia +X. La inclinación es necesaria: el pivote de cabeceo del hombro queda trescientos milímetros encima de cada trocar y el hombro con sus motores ocupa unos ochenta milímetros de radio, de modo que con los trocares a cien milímetros los hombros verticales chocarían; inclinados, los pivotes de los brazos exteriores quedan a ${f0(SEP_HOMBROS)} milímetros del central. Además, al inclinar el marco los instrumentos entran convergiendo hacia el centro del campo: la triangulación que el cirujano espera ver en la imagen.`,
      `The second arm carries the grasper and enters through the trocar at x equal to one hundred, with its root at ${posEs(A2.at)} and leaning ${INCL} degrees towards +X. The lean is necessary: the shoulder pitch pivot sits 300 mm above each trocar and the shoulder with its motors spans about 80 mm of radius, so with the trocars 100 mm apart vertical shoulders would collide; leaning, the pivots of the outer arms end up ${Math.round(SEP_HOMBROS)} mm from the central one. Moreover, leaning the frame makes the instruments enter converging towards the centre of the field: the triangulation the surgeon expects to see in the image.`,
    ]),
    pasoBrazo(BRAZOS[2], ['Brazo 3: cámara estéreo', 'Arm 3: stereo camera'], [
      `El brazo de cámara es el mismo constructor sin instrumento: en el adaptador estéril monta el endoscopio estéreo de diez milímetros, sin los cuatro motores de tendón. Va vertical, con la raíz en ${posEs(AC.at)}, y su trocar es el central. La punta del endoscopio queda a ${D_PUNTA_CAM} milímetros del trocar en la pose nominal, ${D_PUNTA - D_PUNTA_CAM} menos que la de los instrumentos, porque el tubo mide lo mismo pero la carcasa de bayoneta es más corta; en la teleoperación la mantendremos a ${D_CAM} milímetros del centro del campo.`,
      `The camera arm is the same constructor without instrument: the sterile adapter carries the Ø10 stereo endoscope, without the four tendon motors. It stands vertical, with its root at ${posEs(AC.at)}, and its trocar is the central one. The endoscope tip is ${D_PUNTA_CAM} mm from the trocar in the nominal pose, ${D_PUNTA - D_PUNTA_CAM} less than the instruments', because the tube is the same length but the bayonet housing is shorter; in teleoperation we will keep it ${D_CAM} mm from the centre of the field.`,
    ]),
    {
      title: T('Consola del cirujano y torre de vídeo', 'Surgeon console and video tower'),
      narration: T(
        `La consola del cirujano es el constructor del ejemplo de la consola, colocada en x igual a ${f0(X_CONSOLA)}, a dos metros y medio del borde de la mesa, y girada noventa grados para que el cirujano, sentado detrás, mire hacia la mesa: mandos maestros, visor estéreo, pedales, seta y ordenador. La torre de vídeo, con el ordenador de visión y el monitor de veintisiete pulgadas, se coloca al otro lado, a los pies del paciente, con la pantalla hacia la mesa para el ayudante. Los mandos de la consola ya recorren el gesto de sutura con periodo de ${T_GESTO} segundos; el embrague se pisa a ${f1(T_EMBRAGUE)} segundos.`,
        `The surgeon console is the constructor of the console example, placed at x equal to ${X_CONSOLA}, 2.5 m from the table edge, and turned 90 degrees so that the surgeon, seated behind it, faces the table: master controllers, stereo viewer, pedals, emergency stop and computer. The video tower, with the vision computer and the 27-inch monitor, goes on the other side, at the patient's feet, with the screen towards the table for the assistant. The console masters already trace the suturing gesture with a ${T_GESTO} s period; the clutch is pressed at ${T_EMBRAGUE} s.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        const e = est(ctx);
        const c = construirConsola(cad, ctx, { at: { x: X_CONSOLA, y: 0, z: 0, rz: -90 }, grupo: G_CONSOLA, faseAnim: 0 });
        e.ids.consola = c.estructura;
        e.ids.torre = construirTorreVideo(cad, ctx, { at: { x: 1600, y: -900, z: 0, rz: -90 }, grupo: G_QUIR });
      },
    },
    {
      title: T('El campo de trabajo: cada centro remoto coincide con su trocar', 'The working field: each remote centre coincides with its trocar'),
      narration: T(
        `Comprobamos la colocación: el eje del instrumento, en el marco del brazo, pasa por (0, 0, 800) para cualquier guiñada, cabeceo e inserción, y la matriz de cada raíz lleva ese punto exactamente al trocar. Con la cinemática inversa que usaremos en la teleoperación, en siete instantes del gesto la distancia del eje de cada instrumento a su trocar es como máximo ${DIST_MAX.toExponential(1).replace('.', ',')} milímetros, el redondeo de la máquina, y la punta cae sobre el punto pedido con ${ERR_PUNTA.toExponential(1).replace('.', ',')} milímetros de error. Las juntas trabajan en un rango pequeño: guiñada hasta ${f1(Math.max(A1.yawMax, A2.yawMax))} grados, cabeceo hasta ${f1(Math.max(A1.pitchMax, A2.pitchMax))} e inserción entre ${f1(Math.min(A1.insMin, A2.insMin))} y ${f1(Math.max(A1.insMax, A2.insMax))} milímetros. Este paso repite la medida sobre el árbol real de juntas del documento y la guarda en el contexto.`,
        `We check the placement: the instrument axis, in the arm frame, passes through (0, 0, 800) for any yaw, pitch and insertion, and the matrix of each root takes that point exactly to the trocar. With the inverse kinematics we will use in teleoperation, at seven instants of the gesture the distance from each instrument axis to its trocar is at most ${DIST_MAX.toExponential(1)} mm, machine rounding, and the tip lands on the requested point with ${ERR_PUNTA.toExponential(1)} mm of error. The joints work in a small range: yaw up to ${Math.max(A1.yawMax, A2.yawMax).toFixed(1)} degrees, pitch up to ${Math.max(A1.pitchMax, A2.pitchMax).toFixed(1)} and insertion between ${Math.min(A1.insMin, A2.insMin).toFixed(1)} and ${Math.max(A1.insMax, A2.insMax).toFixed(1)} mm. This step repeats the measurement on the document's real joint tree and stores it in the context.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        // la misma comprobación sobre las matrices mundo del árbol de juntas (con los accionamientos actuales del brazo)
        const doc = cad.doc();
        const e = est(ctx);
        const res = BRAZOS.map((b) => {
          const raiz = e.brazos[b.k]!.instrumento;
          const dist = INSTANTES.map((t) => {
            const M = componentWorldMatrices(doc, t).get(raiz) ?? new THREE.Matrix4();
            const p = new THREE.Vector3().setFromMatrixPosition(M);
            const d = new THREE.Vector3(0, 0, 1).transformDirection(M);
            const v = new THREE.Vector3(...b.trocar).sub(p);
            return Math.round(v.clone().sub(d.clone().multiplyScalar(v.dot(d))).length() * 1e6) / 1e6;
          });
          return { brazo: b.k, trocar: b.trocar, distMax: Math.max(...dist), dist };
        });
        ctx.comprobacionRcm = { analitica: ANALITICA, arbol: res, errorMax: Math.max(...res.map((r) => r.distMax)) };
      },
    },
    {
      title: T('Seguridad: el supervisor y sus estados', 'Safety: the supervisor and its states'),
      narration: T(
        'Sobre el armario del carro montamos la caja amarilla del supervisor de seguridad, el circuito eda-quir-supervisor, independiente del ordenador de control, con una seta de emergencia y una columna de tres luces. Sus estados: en Reposo, rojo, los relés de seguridad tienen cortada la potencia de los brazos y los frenos actúan; pasa a Habilitado, ámbar, cuando el sensor infrarrojo del visor ve la cabeza del cirujano, el latido de la consola llega cada milisegundo y ninguna seta está pulsada; pasa a Seguimiento, verde, al pisar el embrague, y solo entonces las consignas de los mandos llegan a los brazos. Cualquier fallo, soltar la cabeza, una latencia mayor de veinte milisegundos, una seta, una tensión de tendón fuera de rango o la pérdida del latido, lleva a Parada segura: los dos canales cortan la potencia y los frenos sujetan el paralelogramo; el Rearme exige un pulsador físico en el carro. La lógica es a prueba de fallo: ningún estado mueve los brazos sin el permiso explícito de los dos canales.',
        'On the cart cabinet we mount the yellow box of the safety supervisor, the eda-quir-supervisor circuit, independent from the control computer, with an emergency stop and a three-light tower. Its states: in Idle, red, the safety relays keep the arm power cut and the brakes engaged; it moves to Enabled, amber, when the infrared sensor of the viewer sees the surgeon\'s head, the console heartbeat arrives every millisecond and no emergency stop is pressed; it moves to Following, green, when the clutch is pressed, and only then do the master setpoints reach the arms. Any fault, removing the head, a latency above 20 ms, an emergency stop, a tendon tension out of range or loss of the heartbeat, leads to Safe stop: both channels cut the power and the brakes hold the parallelogram; Reset requires a physical push button on the cart. The logic is fail-safe: no state moves the arms without the explicit permission of both channels.',
      ),
      show: 'part',
      run: (cad, ctx) => {
        const e = est(ctx);
        e.ids.supervisor = insertar(cad, { name: T('Supervisor de seguridad', 'Safety supervisor'), part: docSupervisor(cad), group: G_CARRO });
        fijo(cad, e.ids.carro, e.ids.supervisor);
      },
    },
    {
      title: T('Teleoperación: cinemática inversa sobre el RCM y escalado 3:1', 'Teleoperation: inverse kinematics about the RCM and 3:1 scaling'),
      narration: T(
        `Ahora sustituimos los accionamientos senoidales de los brazos por trayectorias calculadas del gesto de la consola, muestreado cada dos décimas de segundo como en los mandos. Para cada instante tomamos el desplazamiento del cardán del mando, lo dividimos por ${ESCALA} y lo sumamos al punto de sutura, con la derecha del cirujano hacia −X y «hacia el cirujano» hacia la cámara; el objetivo pasa al marco del brazo y la cinemática inversa sobre el centro remoto da la guiñada, atan2 de x y de menos y de la dirección trocar-punta, el cabeceo, su ángulo con la vertical menos los ${ALFA} grados nominales, y la inserción, la distancia menos los ${D_PUNTA} milímetros de la punta en la pose nominal. Los cuatro eslabones del paralelogramo copian el cabeceo con sus signos, el roll del cardán gira el adaptador estéril, el cabeceo y la guiñada del cardán mueven la muñeca y la apertura de los dedos cierra las mordazas sobre la aguja. La cámara apunta al punto medio de las dos puntas con un paneo de ocho milímetros.`,
        `Now we replace the sinusoidal drives of the arms with trajectories computed from the console gesture, sampled every 0.2 s as in the masters. For each instant we take the displacement of the master gimbal, divide it by ${ESCALA} and add it to the suturing point, with the surgeon's right towards −X and "towards the surgeon" towards the camera; the target goes into the arm frame and the inverse kinematics about the remote centre gives the yaw, atan2 of x and minus y of the trocar-to-tip direction, the pitch, its angle to the vertical minus the nominal ${ALFA} degrees, and the insertion, the distance minus the ${D_PUNTA} mm of the tip in the nominal pose. The four parallelogram links copy the pitch with their signs, the gimbal roll turns the sterile adapter, the gimbal pitch and yaw move the wrist and the finger opening closes the jaws on the needle. The camera aims at the midpoint of the two tips with an 8 mm pan.`,
      ),
      show: 'model',
      run: (cad, ctx) => {
        const e = est(ctx);
        for (const b of BRAZOS) teleoperar(cad, b, e.brazos[b.k]!);
      },
    },
    pasoSinGeometria(
      T('Ensamble general', 'General assembly'),
      T(
        'Ensamble general. El entorno queda en «Quirófano» (suelo, lámpara, mesa y torre de vídeo) y «Paciente» (maniquí, fantoma, trocares); todo lo demás es el robot: el carro del paciente con el supervisor, los tres brazos con sus subgrupos de base, hombro, paralelogramo, carro e instrumento, y la consola con sus mandos, visor, pedales y electrónica. Cada brazo cuelga anclado de su soporte; sus juntas se encadenan desde la viga hasta las mordazas, y las de la consola desde la estructura hasta los dedos. Dos piezas de electrónica propias gobiernan el conjunto: el controlador de tendones en cada adaptador y el supervisor en el carro.',
        'General assembly. The environment stays in "Operating room" (floor, light, table and video tower) and "Patient" (mannequin, phantom, trocars); everything else is the robot: the patient-side cart with the supervisor, the three arms with their base, shoulder, parallelogram, carriage and instrument subgroups, and the console with its masters, viewer, pedals and electronics. Each arm hangs anchored from its bracket; its joints chain from the beam to the jaws, and those of the console from the frame to the fingers. Two in-house electronics boards govern the whole: the tendon controller in each adapter and the supervisor on the cart.',
      ),
    ),
    pasoSinGeometria(
      T('Simulación: la sutura teleoperada', 'Simulation: the teleoperated suture'),
      T(
        `Simulación. Hasta ${f1(T_EMBRAGUE)} segundos los mandos están quietos y los instrumentos también: el embrague no está pisado. Después, el mando derecho describe el arco de la aguja y el portaagujas lo repite en el fantoma a un tercio de escala, girando alrededor de su trocar; la pinza de la izquierda sujeta el tejido y acompaña, y la cámara sigue el centro del campo con su paneo. Las dos puntas se mantienen a ${2 * SEP_PUNTAS} milímetros una de otra alrededor de la incisión y las mordazas se cierran al coger la aguja. Es una animación cinemática: no hay fuerzas ni contacto con el tejido, y el periodo de ${T_GESTO} segundos es el mismo de la consola, de modo que mandos e instrumentos se mueven en fase.`,
        `Simulation. Until ${T_EMBRAGUE} s the masters are still and so are the instruments: the clutch is not pressed. Then the right master traces the needle arc and the needle driver repeats it in the phantom at one third scale, pivoting about its trocar; the left grasper holds the tissue and follows, and the camera tracks the centre of the field with its pan. The two tips stay ${2 * SEP_PUNTAS} mm apart around the incision and the jaws close when grabbing the needle. It is a kinematic animation: no forces or tissue contact, and the ${T_GESTO} s period is the same as the console's, so masters and instruments move in phase.`,
      ),
      'sim',
    ),
  ],
  en: EN,
};

export default ex;
