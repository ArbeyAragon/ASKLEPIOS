// Consola del cirujano, torre de vídeo y endoscopio estéreo del robot quirúrgico open source CET-QUIR.
// Utilidades compartidas por los ejemplos «quir-consola», «quir-camara» y el quirófano simulado.
// Los archivos que empiezan por «_» no entran en los índices (gen-indexes).
//
// Ejes: frente −Y (el cirujano se sienta en −Y mirando hacia +Y), arriba +Z, z = 0 en el suelo. mm.
// Cada mando maestro se modela entero en su propio sistema (origen en el centro de su base, sobre la
// plataforma; frente −Y) y todas sus piezas se insertan con `at` identidad respecto de su padre, de modo
// que los orígenes de las juntas (en el sistema del padre) coinciden con las coordenadas del mando.
// Las juntas son libres con trayectoria (`path`): el gesto de sutura se calcula aquí con cinemática inversa
// del paralelogramo (3 ejes de posición) y se reparte entre los eslabones; así la biela y la manivela se
// mantienen paralelas al brazo y al antebrazo (el simulador no resuelve lazos cerrados).
// Partes de catálogo (cad.catalog.insert, origen y eje según la ficha de cada parte): motores gimbal GM4108H de los
// mandos, módulos de encoder AS5600 (con su imán) del cardán y de la pinza, pantallas de 5,5", seta de emergencia y
// Raspberry Pi 5. El pedal y el portasensores del endoscopio siguen siendo piezas propias (ver los comentarios).
import type { CetcadAPI } from '../../api';
import { L } from '../../../i18n';
import { type Doc, type V3, rectCotado, rectRedondeado, circuloCotado, pt } from '../terrestres/_t1-comun';
import { insertar, piezaCatalogo } from './_quir-comun';

// ---------- traducciones del helper (clave = texto español exacto); los ejemplos las fusionan en su `en` ----------
export const EN_CONSOLA: Record<string, string> = {};
const T = (es: string, en: string): string => { EN_CONSOLA[es] = en; return L(es, en); };
export type Ctx = Record<string, unknown>;
type At = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };
export type Clave = { t: number; x: number; y: number; z: number; rx?: number; ry?: number; rz?: number };

// ---------- cotas de la consola (mm) ----------
export const PERFIL = 40; // perfil de aluminio 40 × 40
export const Z_PLATAFORMA = 710; // cara superior de la plataforma de los mandos
export const Z_REPOSABRAZOS = 745; // cara superior de la almohadilla
export const X_MANDO = 170; // |x| del centro de cada mando
export const Y_MANDO = 0;
export const Z_VISOR = 1200; // eje óptico del visor
export const Y_LENTES = -380; // cara frontal del visor (hacia el cirujano)
export const ESCALA = 3; // escalado de movimiento maestro:esclavo 3:1
export const T_GESTO = 8; // periodo del gesto de sutura (s)
export const T_EMBRAGUE = 1.5; // instante en que el embrague queda pisado y empieza el seguimiento

// ---------- mando maestro: geometría (sistema del mando) ----------
const L1 = 150; // brazo superior, del hombro al codo
const L2 = 180; // antebrazo, del codo al centro del cardán
const Z_S = 90; // eje del hombro (y de la manivela)
const Z_E = Z_S + L1; // eje del codo (240)
const Y_W = -L2; // centro del cardán (−180)
// GM4108H de catálogo: base Ø47 (z 0…3), campana hasta z 24 y resalte Ø14 hasta 25,5; PCB del encoder, chip y cables
// bajo la base hasta z −4,6 (van en un cajeado Ø32 de la pieza que sostiene el motor; los cables salen por el +X local)
const BAJO_GM4108 = 4.6, R_CAJEADO = 16;
// módulo AS5600 de catálogo: PCB 22 × 20 × 1,6 con el chip y el imán Ø6 (z 3,6…6,1) en +Z; los pines de la cabecera
// (borde −Y) sobresalen de z −3 a 8,5, así que el extremo del eje queda a 0,5 del imán y los pines lo rebasan 2,4
const Z_IMAN = 6.1, Z_PINES = 8.5, Z_PINES_ATRAS = 3;
const Y_PITCH = -235, Y_YAW = -275, Z_DEDOS = 190, X_DEDO = 20;
// posiciones de los módulos AS5600 (origen = cara inferior del PCB; el imán del módulo mira al extremo del eje)
const Y_EJE_ROLL = -166.5; // extremo del eje de balanceo (el tubo del antebrazo acaba en −170)
const Y_ENC_ROLL = Y_EJE_ROLL + 0.5 + Z_IMAN; // −159,9: PCB del encoder de balanceo (rx 90: +Z local → −Y)
const X_EJE_PITCH = 42.4; // extremo del eje de cabeceo, fuera del brazo derecho de la horquilla (x 40)
const X_ENC_PITCH = X_EJE_PITCH + 0.5 + Z_IMAN; // 49: PCB del encoder de cabeceo (ry −90: +Z local → −X)
const Z_EJE_YAW = 235.5; // extremo del eje de guiñada del mango
const Z_ENC_YAW = Z_EJE_YAW + 0.5 + Z_IMAN; // 242,1: PCB del encoder de guiñada (rx 180: +Z local → −Z)
const Y_EJE_DEDO = -298; // extremo trasero de los ejes de los dedos
const Y_ENC_DEDO = Y_EJE_DEDO - 0.5 - Z_IMAN; // −304,6: PCB de los encoders de la pinza (rx −90: +Z local → +Y)

// ---------- fijación ----------
const fijo = (cad: CetcadAPI, padre: string, hijo: string) => {
  cad.joint({ type: 'rigid', parent: padre, child: hijo, origin: [0, 0, 0], axis: 'z', name: L('Fijo', 'Fixed') });
  return hijo;
};
// junta libre con trayectoria (clave = ángulo en grados alrededor de `eje` por el punto `origen` del sistema del padre)
function libre(cad: CetcadAPI, padre: string, hijo: string, origen: V3, eje: 'x' | 'y' | 'z', name: string, angulos: { t: number; a: number }[]): string {
  const keys: Clave[] = angulos.map(({ t, a }) => {
    const k: Clave = { t, x: 0, y: 0, z: 0 };
    const v = Math.round(a * 100) / 100;
    if (eje === 'x') k.rx = v; else if (eje === 'y') k.ry = v; else k.rz = v;
    return k;
  });
  return cad.joint({ type: 'free', parent: padre, child: hijo, origin: origen, axis: eje, name, path: { keys, loop: true } });
}

// ---------- gesto de sutura ----------
export interface Gesto { dx: number; dy: number; dz: number; roll: number; pitch: number; yaw: number; apertura: number }
const suave = (u: number) => { const v = Math.min(1, Math.max(0, u)); return v * v * (3 - 2 * v); };
// rampa de a → b entre t0 y t1
const rampa = (t: number, t0: number, t1: number, a: number, b: number) => a + (b - a) * suave((t - t0) / (t1 - t0));
// desplazamiento del centro del cardán (mm, sistema del mando), giros del cardán (°) y apertura de la pinza (°) en el
// instante t (periodo T_GESTO). Mano derecha: portaagujas que describe el arco de la aguja; mano izquierda: pinza
// que sujeta el tejido y acompaña. El seguimiento empieza al pisar el embrague (T_EMBRAGUE).
export function gestoSutura(lado: 'der' | 'izq', t: number): Gesto {
  const tt = ((t % T_GESTO) + T_GESTO) % T_GESTO;
  const t0 = T_EMBRAGUE, t1 = T_GESTO - 1.5; // 1,5 → 6,5 s: el lazo de la sutura
  const p = tt <= t0 || tt >= t1 ? 0 : (2 * Math.PI * (tt - t0)) / (t1 - t0);
  const s = Math.sin(p), c1 = (1 - Math.cos(p)) / 2; // c1: 0 → 1 → 0
  if (lado === 'der') {
    return {
      dx: 18 * s, dy: -16 * c1, dz: -24 * c1,
      roll: 50 * s, pitch: -12 * c1, yaw: 8 * s,
      apertura: tt < 2.2 ? rampa(tt, 1.5, 2.2, 18, 4) : rampa(tt, 6.3, 7, 4, 18),
    };
  }
  return {
    dx: -8 * s, dy: 8 * c1, dz: 12 * s,
    roll: -25 * s, pitch: 6 * s, yaw: -6 * c1,
    apertura: tt < 2 ? rampa(tt, 1.5, 2, 18, 5) : rampa(tt, 7, 7.6, 5, 18),
  };
}
// ángulos de los tres ejes de posición (°) para que el centro del cardán esté en (dx, Y_W + dy, Z_E + dz):
// θ1 guiñada de la base (Z), θ2 brazo superior respecto de la vertical hacia el frente (X), θ3 antebrazo respecto
// de la horizontal, positivo hacia abajo (X). Cinemática inversa plana de dos eslabones con el codo arriba.
export function ikMando(g: Gesto): { th1: number; th2: number; th3: number } {
  const D = 180 / Math.PI;
  const y = Y_W + g.dy, x = g.dx;
  const th1 = Math.atan2(x, -y) * D;
  const u = Math.hypot(x, y), v = Z_E + g.dz - Z_S;
  const d2 = u * u + v * v;
  const cg = Math.max(-1, Math.min(1, (d2 - L1 * L1 - L2 * L2) / (2 * L1 * L2)));
  const gam = -Math.acos(cg);
  const alfa = Math.atan2(v, u) - Math.atan2(L2 * Math.sin(gam), L1 + L2 * Math.cos(gam));
  const beta = alfa + gam;
  return { th1, th2: 90 - alfa * D, th3: -beta * D };
}
// muestreo de una magnitud del gesto a lo largo del periodo (dt = 0,2 s), con la fase `fase` (s)
function muestrear(lado: 'der' | 'izq', fase: number, f: (g: Gesto, ik: { th1: number; th2: number; th3: number }) => number): { t: number; a: number }[] {
  const out: { t: number; a: number }[] = [];
  const n = Math.round(T_GESTO / 0.2);
  for (let i = 0; i <= n; i++) {
    const t = Math.round(i * 0.2 * 100) / 100;
    const g = gestoSutura(lado, t + fase);
    out.push({ t, a: f(g, ikMando(g)) });
  }
  return out;
}

// ---------- piezas del mando ----------
// base del mando: plato Ø100 × 15 atornillado a la plataforma; el motor del eje 1 va encima
function baseMando(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Base del mando', 'Master base'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, T('Planta de la base', 'Base plan'));
    circuloCotado(s, 0, 0, 50, 62, 62);
    for (const a of [45, 135, 225, 315]) s.circle(42 * Math.cos((a * Math.PI) / 180), 42 * Math.sin((a * Math.PI) / 180), 2.75);
    const b = p.extrude({ sketch: s.finish(), distance: 15, color: '#4f5560', name: T('Plato de la base', 'Base plate') });
    p.setMaterial(b.bodyId, 'al-6061');
    p.cylinder({ x: 0, y: 0, z: 15 - BAJO_GM4108 - 0.5, r: 31, h: BAJO_GM4108 + 1, op: 'remove', body: b.bodyId }); // cajeado del PCB y los cables del motor 1
  });
}
// hombro: disco sobre el rotor del eje 1 y columna 40 × 30 que lleva los motores de los ejes 2 y 3 en sus caras ±X
function hombroMando(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Hombro del mando', 'Master shoulder'), (p) => {
    const s = p.sketch('XY', 42.5, undefined, undefined, T('Disco del hombro', 'Shoulder disc'));
    circuloCotado(s, 0, 0, 30, 40, 40);
    circuloCotado(s, 0, 0, 4.25, -40, -12);
    const b = p.extrude({ sketch: s.finish(), distance: 8, color: '#f2c037', name: T('Hombro', 'Shoulder') });
    p.setMaterial(b.bodyId, 'al-6061');
    const c = p.sketch('XZ', -18, undefined, undefined, T('Perfil de la columna del hombro', 'Shoulder column profile'));
    rectRedondeado(c, -20, 50.5, 20, 120, 8);
    p.extrude({ sketch: c.finish(), distance: 36, op: 'add', body: b.bodyId }); // columna 40 × 36
    // paso de cables entre los dos motores y cajeados Ø32 × 5,1 en las caras ±X para el PCB del encoder de cada motor
    p.cylinder({ x: 0, y: 0, z: Z_S, r: 4.25, h: 44, axis: 'x', op: 'remove', body: b.bodyId });
    for (const sx of [1, -1]) p.cylinder({ x: sx * (20 - (BAJO_GM4108 + 0.5) / 2 + 0.5), y: 0, z: Z_S, r: R_CAJEADO, h: BAJO_GM4108 + 1.5, axis: 'x', op: 'remove', body: b.bodyId });
  });
}
// brazo superior: placa de 12 en x = −59,5…−47,5 del hombro al codo, con cubos Ø40 y muñón del codo hacia +X
function brazoSuperior(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Brazo superior del mando', 'Master upper arm'), (p) => {
    const s = p.sketch('YZ', 47.5, undefined, undefined, T('Perfil del brazo superior', 'Upper arm profile'));
    // (en los sketches YZ la primera coordenada es z y la segunda y)
    // barra rectangular (no ranura): los cilindros Ø40 de los extremos son coaxiales con los arcos de una ranura y el
    // booleano fragmentaba la malla en millones de triángulos
    s.rect(Z_S, -6, Z_E, 6);
    s.line(Z_S, 0, Z_E, 0, { construction: true });
    s.dimension({ type: 'horizontal', refs: [pt(s, Z_S, 0), pt(s, Z_E, 0)], value: L1, labelX: (Z_S + Z_E) / 2, labelY: 30 });
    const b = p.extrude({ sketch: s.finish(), distance: 12, color: '#f2c037', name: T('Brazo superior', 'Upper arm') });
    p.setMaterial(b.bodyId, 'al-6061');
    // cubos 0,2 más gruesos que la barra: con las caras coplanarias el booleano fragmentaba la malla en cientos de miles de triángulos
    p.cylinder({ x: -53.5, y: 0, z: Z_S, r: 20, h: 12.2, axis: 'x', op: 'add', body: b.bodyId });
    p.cylinder({ x: -53.5, y: 0, z: Z_E, r: 20, h: 12.2, axis: 'x', op: 'add', body: b.bodyId });
    p.cylinder({ x: -50.5, y: 0, z: Z_S, r: 4.25, h: 6.2, axis: 'x', op: 'remove', body: b.bodyId }); // asiento del eje del motor 2
    const m = p.cylinder({ x: -41.25, y: 0, z: Z_E, r: 4, h: 12.5, axis: 'x', color: '#c8cdd4', name: T('Muñón del codo', 'Elbow pin') });
    p.setMaterial(m.bodyId, 'steel');
  });
}
// antebrazo: cubo del codo, travesaño hasta la pestaña de la biela (+X), barra de 20 × 24 hasta el cardán y
// tubo Ø30 del eje de balanceo con su encoder
function antebrazo(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Antebrazo del mando', 'Master forearm'), (p) => {
    const s = p.sketch('XY', Z_E - 12, undefined, undefined, T('Planta del antebrazo', 'Forearm plan'));
    rectCotado(s, -47, -12, 90.5, 12);
    const b = p.extrude({ sketch: s.finish(), distance: 24, color: '#f2c037', name: T('Antebrazo', 'Forearm') });
    p.setMaterial(b.bodyId, 'al-6061');
    const s2 = p.sketch('XY', Z_E - 12, undefined, undefined, T('Barra del antebrazo', 'Forearm bar'));
    rectCotado(s2, -10, Y_W + 10, 10, -12.5);
    p.extrude({ sketch: s2.finish(), distance: 24, op: 'add', body: b.bodyId });
    p.box({ x: 84.5, y: -42, z: Z_E - 12, w: 12, d: 60, h: 24, op: 'add', body: b.bodyId }); // pestaña de la biela (y −72…−12)
    p.cylinder({ x: -41, y: 0, z: Z_E, r: 20, h: 12, axis: 'x', op: 'add', body: b.bodyId });
    p.cylinder({ x: -41, y: 0, z: Z_E, r: 4.25, h: 13, axis: 'x', op: 'remove', body: b.bodyId });
    const m = p.cylinder({ x: 72.25, y: -60, z: Z_E, r: 4, h: 12.5, axis: 'x', color: '#c8cdd4', name: T('Muñón de la biela', 'Connecting-rod pin') });
    p.setMaterial(m.bodyId, 'steel');
    p.cylinder({ x: 0, y: Y_W + 5, z: Z_E, r: 15, h: 10, axis: 'y', op: 'add', body: b.bodyId });
    // caja del encoder de balanceo (34 × 18 × 34) detrás del tubo, con el hueco 23 × 21 donde va el módulo AS5600 del
    // catálogo (en el eje, chip hacia el imán del eje de balanceo); el taladro Ø8,5 llega hasta el hueco
    const yHueco1 = Y_ENC_ROLL + Z_PINES_ATRAS + 0.5; // fondo del hueco (0,5 tras los pines)
    p.box({ x: 0, y: (Y_W + 10 + yHueco1 + 4) / 2, z: Z_E - 17, w: 34, d: yHueco1 + 4 - (Y_W + 10), h: 34, op: 'add', body: b.bodyId });
    p.box({ x: 0, y: (Y_W + 10 + yHueco1) / 2, z: Z_E - 10.5, w: 23, d: yHueco1 - (Y_W + 10), h: 21, op: 'remove', body: b.bodyId });
    p.cylinder({ x: 0, y: Y_W + 5, z: Z_E, r: 4.25, h: 10, axis: 'y', op: 'remove', body: b.bodyId });
  });
}
// manivela con contrapeso: cubo sobre el eje 3, brazo de 60 hacia el frente (paralelo al antebrazo) con el muñón
// de la biela, brazo de 70 hacia atrás con el contrapeso Ø50 × 30 que equilibra el antebrazo
function manivela(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Manivela con contrapeso', 'Counterweighted crank'), (p) => {
    const s = p.sketch('YZ', -64, undefined, undefined, T('Perfil de la manivela', 'Crank profile'));
    s.rect(Z_S - 6, -60, Z_S + 6, 70); // barra rectangular (ver brazoSuperior)
    s.line(Z_S, -60, Z_S, 0, { construction: true });
    s.dimension({ type: 'vertical', refs: [pt(s, Z_S, -60), pt(s, Z_S, 0)], value: 60, labelX: Z_S + 24, labelY: -30 });
    s.dimension({ type: 'vertical', refs: [pt(s, Z_S, 0), pt(s, Z_S, 70)], value: 70, labelX: Z_S + 24, labelY: 35 });
    const b = p.extrude({ sketch: s.finish(), distance: 16.5, color: '#2b2e33', name: T('Manivela', 'Crank') });
    p.setMaterial(b.bodyId, 'al-6061');
    p.cylinder({ x: 55.75, y: 0, z: Z_S, r: 20, h: 16.7, axis: 'x', op: 'add', body: b.bodyId }); // 0,2 más grueso: caras no coplanarias
    p.cylinder({ x: 50.5, y: 0, z: Z_S, r: 4.25, h: 6.2, axis: 'x', op: 'remove', body: b.bodyId });
    const m = p.cylinder({ x: 71, y: -60, z: Z_S, r: 4, h: 14, axis: 'x', color: '#c8cdd4', name: T('Muñón de la manivela', 'Crank pin') });
    p.setMaterial(m.bodyId, 'steel');
    const w = p.cylinder({ x: 74, y: 80, z: Z_S, r: 25, h: 30, axis: 'x', color: '#5b6068', name: T('Contrapeso', 'Counterweight') });
    p.setMaterial(w.bodyId, 'steel');
  });
}
// biela: barra de 12 × 12 entre los muñones de la manivela y del antebrazo, siempre paralela al brazo superior
function biela(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Biela del paralelogramo', 'Parallelogram connecting rod'), (p) => {
    const s = p.sketch('YZ', -77, undefined, undefined, T('Perfil de la biela', 'Connecting rod profile'));
    s.rect(Z_S - 6, -66, Z_E + 6, -54); // barra rectangular (ver brazoSuperior)
    s.line(Z_S, -60, Z_E, -60, { construction: true });
    s.dimension({ type: 'horizontal', refs: [pt(s, Z_S, -60), pt(s, Z_E, -60)], value: L1, labelX: (Z_S + Z_E) / 2, labelY: -90 });
    const b = p.extrude({ sketch: s.finish(), distance: 12, color: '#2b2e33', name: T('Biela', 'Connecting rod') });
    p.setMaterial(b.bodyId, 'al-6061');
    for (const z of [Z_S, Z_E]) p.cylinder({ x: 71, y: -60, z, r: 4.25, h: 13, axis: 'x', op: 'remove', body: b.bodyId });
  });
}
// cardán, eje 1 (balanceo, Y): cubo con eje Ø8 en el tubo del antebrazo, travesaño y dos brazos con los muñones del cabeceo
function horquillaBalanceo(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Horquilla de balanceo', 'Roll yoke'), (p) => {
    const s = p.sketch('XY', Z_E - 12, undefined, undefined, T('Planta de la horquilla de balanceo', 'Roll yoke plan'));
    rectCotado(s, -40, -208, 40, -196);
    const b = p.extrude({ sketch: s.finish(), distance: 24, color: '#4f5560', name: T('Horquilla de balanceo', 'Roll yoke') });
    p.setMaterial(b.bodyId, 'al-6061');
    const s2 = p.sketch('XY', Z_E - 12, undefined, undefined, T('Brazos de la horquilla', 'Yoke arms'));
    rectCotado(s2, 28, -250, 40, -208.5);
    p.extrude({ sketch: s2.finish(), distance: 24, op: 'add', body: b.bodyId });
    p.box({ x: -34, y: -229.25, z: Z_E - 12, w: 12, d: 41.5, h: 24, op: 'add', body: b.bodyId });
    p.cylinder({ x: 0, y: -188.25, z: Z_E, r: 15, h: 15.5, axis: 'y', op: 'add', body: b.bodyId });
    // eje de balanceo Ø8: atraviesa el tubo del antebrazo y acaba en el hueco del encoder (el imán va en el módulo AS5600)
    const e = p.cylinder({ x: 0, y: (Y_W - 0.5 + Y_EJE_ROLL) / 2, z: Z_E, r: 4, h: Y_EJE_ROLL - (Y_W - 0.5), axis: 'y', color: '#c8cdd4', name: T('Eje de balanceo', 'Roll shaft') });
    p.setMaterial(e.bodyId, 'steel');
    // muñón izquierdo del cabeceo; en el brazo derecho va un taladro Ø8,5 por el que sale el eje de la horquilla de cabeceo
    // hacia el módulo AS5600 montado en la cara exterior del brazo
    const m = p.cylinder({ x: -20, y: Y_PITCH, z: Z_E, r: 4, h: 16, axis: 'x', color: '#c8cdd4', name: T('Muñón del cabeceo', 'Pitch pin') });
    p.setMaterial(m.bodyId, 'steel');
    p.cylinder({ x: 34, y: Y_PITCH, z: Z_E, r: 4.25, h: 13, axis: 'x', op: 'remove', body: b.bodyId });
  });
}
// cardán, eje 2 (cabeceo, X): cilindro Ø24 entre los brazos, vástago hacia el frente y cubo del eje de guiñada
function horquillaCabeceo(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Horquilla de cabeceo', 'Pitch yoke'), (p) => {
    const s = p.sketch('XY', Z_E - 10, undefined, undefined, T('Planta de la horquilla de cabeceo', 'Pitch yoke plan'));
    rectCotado(s, -10, Y_YAW, 10, Y_PITCH);
    const b = p.extrude({ sketch: s.finish(), distance: 20, color: '#4f5560', name: T('Horquilla de cabeceo', 'Pitch yoke') });
    p.setMaterial(b.bodyId, 'al-6061');
    p.cylinder({ x: 0, y: Y_PITCH, z: Z_E, r: 12, h: 39, axis: 'x', op: 'add', body: b.bodyId });
    for (const x of [15.5, -15.5]) p.cylinder({ x, y: Y_PITCH, z: Z_E, r: 4.25, h: 8.2, axis: 'x', op: 'remove', body: b.bodyId });
    // cubo del eje de guiñada: caja 32 × 30 × 24 con el taladro Ø8,5 del eje del mango y, encima, el hueco 23 × 21 del
    // módulo AS5600 (boca abajo: su imán queda 0,5 sobre el extremo del eje, z 235,5)
    p.box({ x: 0, y: Y_YAW, z: Z_E - 12, w: 32, d: 30, h: 24, op: 'add', body: b.bodyId });
    p.cylinder({ x: 0, y: Y_YAW, z: Z_E - 12.1, r: 4.25, h: 8.1, op: 'remove', body: b.bodyId });
    p.box({ x: 0, y: Y_YAW, z: Z_ENC_YAW - Z_PINES - 0.5, w: 23, d: 21, h: Z_E + 12.1 - (Z_ENC_YAW - Z_PINES - 0.5), op: 'remove', body: b.bodyId });
    // eje de cabeceo Ø8 hacia +X: sale por el taladro del brazo derecho de la horquilla de balanceo hasta el módulo AS5600
    const ej = p.cylinder({ x: (11.4 + X_EJE_PITCH) / 2, y: Y_PITCH, z: Z_E, r: 4, h: X_EJE_PITCH - 11.4, axis: 'x', color: '#c8cdd4', name: T('Eje de cabeceo', 'Pitch shaft') });
    p.setMaterial(ej.bodyId, 'steel');
  });
}
// mango (eje 3 del cardán, guiñada Z): eje Ø8 con imán, cubo, cuerpo Ø22 × 85, puente con las dos mejillas de los
// dedos, resortes de torsión y placa de los dos encoders AS5600 de la pinza
function mango(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Mango del mando', 'Master handle'), (p) => {
    const s = p.sketch('XY', 130, undefined, undefined, T('Sección del mango', 'Handle section'));
    circuloCotado(s, 0, Y_YAW, 11, 24, Y_YAW + 24);
    const b = p.extrude({ sketch: s.finish(), distance: 85, color: '#1b1d21', name: T('Cuerpo del mango', 'Handle body') });
    p.setMaterial(b.bodyId, 'abs');
    p.cylinder({ x: 0, y: Y_YAW, z: 215, r: 15, h: 12.5, op: 'add', body: b.bodyId });
    const e = p.cylinder({ x: 0, y: Y_YAW, z: 227.5, r: 4, h: Z_EJE_YAW - 227.5, color: '#c8cdd4', name: T('Eje de guiñada', 'Yaw shaft') });
    p.setMaterial(e.bodyId, 'steel');
    // puente y mejillas de los dedos (z 180…200), con taladros Ø6,5 para los ejes de los dedos
    p.box({ x: 0, y: Y_YAW, z: 180, w: 16, d: 32, h: 20, op: 'add', body: b.bodyId });
    for (const y of [Y_YAW - 13.5, Y_YAW + 13.5]) {
      p.box({ x: 0, y, z: 180, w: y < Y_YAW ? 72 : 60, d: 5, h: 20, op: 'add', body: b.bodyId }); // la mejilla trasera lleva los postes de los encoders
      for (const x of [X_DEDO, -X_DEDO]) p.cylinder({ x, y, z: Z_DEDOS, r: 3.25, h: 5.4, axis: 'y', op: 'remove', body: b.bodyId });
    }
    // soporte de los dos módulos AS5600 de la pinza (uno por dedo, en el eje de cada dedo): placa trasera a 3,5 de los
    // PCB (los pines sobresalen 3 por detrás) unida a la mejilla trasera por dos postes exteriores a los módulos
    const yPlaca = Y_ENC_DEDO - Z_PINES_ATRAS - 0.5; // cara delantera de la placa trasera
    p.box({ x: 0, y: yPlaca - 1, z: 178, w: 72, d: 2, h: 24, op: 'add', body: b.bodyId });
    for (const sx of [1, -1]) p.box({ x: sx * 34, y: (yPlaca + Y_YAW - 16) / 2, z: 178, w: 4, d: Y_YAW - 16 - yPlaca, h: 24, op: 'add', body: b.bodyId });
    // resortes de torsión alrededor de los ejes de los dedos (representados): abren la pinza en reposo
    const r = p.torus({ x: X_DEDO, y: Y_YAW - 8, z: Z_DEDOS, R: 5, r: 0.6, axis: 'y', color: '#c9a84c', name: T('Resortes de torsión', 'Torsion springs') });
    p.torus({ x: -X_DEDO, y: Y_YAW - 8, z: Z_DEDOS, R: 5, r: 0.6, axis: 'y', op: 'add', body: r.bodyId });
    p.torus({ x: X_DEDO, y: Y_YAW + 8, z: Z_DEDOS, R: 5, r: 0.6, axis: 'y', op: 'add', body: r.bodyId });
    p.torus({ x: -X_DEDO, y: Y_YAW + 8, z: Z_DEDOS, R: 5, r: 0.6, axis: 'y', op: 'add', body: r.bodyId });
    p.setMaterial(r.bodyId, 'spring-steel');
  });
}
// dedo de la pinza: cubo Ø14 sobre su eje Ø6 (con el imán del encoder en el extremo trasero), pala de 6 × 20 hasta
// el anillo del dedo; `lado` +1 derecho (x = +20), −1 izquierdo
function dedo(cad: CetcadAPI, lado: 1 | -1): Doc {
  const x = lado * X_DEDO;
  const nombre = lado > 0 ? T('Dedo derecho de la pinza', 'Right grip finger') : T('Dedo izquierdo de la pinza', 'Left grip finger');
  return cad.buildPart(nombre, (p) => {
    const s = p.sketch('XY', 135, undefined, undefined, T('Planta de la pala del dedo', 'Finger paddle plan'));
    rectCotado(s, x - 3, Y_YAW - 6, x + 3, Y_YAW + 6);
    const b = p.extrude({ sketch: s.finish(), distance: 55, color: '#1b1d21', name: T('Pala del dedo', 'Finger paddle') });
    p.setMaterial(b.bodyId, 'abs');
    p.cylinder({ x, y: Y_YAW, z: Z_DEDOS, r: 7, h: 10, axis: 'y', op: 'add', body: b.bodyId });
    const an = p.torus({ x, y: Y_YAW, z: 125, R: 10, r: 2.5, axis: 'x', color: '#1b1d21', name: T('Anillo del dedo', 'Finger ring') });
    p.setMaterial(an.bodyId, 'abs');
    const e = p.cylinder({ x, y: (Y_EJE_DEDO + Y_YAW + 15.5) / 2, z: Z_DEDOS, r: 3, h: Y_YAW + 15.5 - Y_EJE_DEDO, axis: 'y', color: '#c8cdd4', name: T('Eje del dedo', 'Finger pin') });
    p.setMaterial(e.bodyId, 'steel'); // el imán diametral va en el módulo AS5600 del mango
  });
}

// ---------- inserción del mando por fases ----------
export type FaseMando = 'base' | 'hombro' | 'brazo' | 'antebrazo' | 'paralelogramo' | 'balanceo' | 'cabeceo' | 'pinza';
export const FASES_MANDO: FaseMando[] = ['base', 'hombro', 'brazo', 'antebrazo', 'paralelogramo', 'balanceo', 'cabeceo', 'pinza'];
export interface Mando {
  lado: 'der' | 'izq';
  grupo: string;
  fase: number; // desfase del gesto (s)
  parent: string; // componente del que cuelga la base (estructura)
  at: At; // posición de la base en el sistema del padre
  ids: Partial<Record<'base' | 'motor1' | 'hombro' | 'motor2' | 'motor3' | 'brazo' | 'antebrazo' | 'encBalanceo' | 'manivela' | 'biela' | 'balanceo' | 'encCabeceo' | 'cabeceo' | 'encGuinada' | 'mango' | 'encDedoDer' | 'encDedoIzq' | 'dedoDer' | 'dedoIzq', string>>;
  hechas: FaseMando[];
}
const nombreMando = (m: Mando, es: string, en: string) =>
  m.lado === 'der' ? T(`${es} (mando derecho)`, `${en} (right master)`) : T(`${es} (mando izquierdo)`, `${en} (left master)`);
export function nuevoMando(o: { lado: 'der' | 'izq'; grupo: string; fase?: number; parent: string; at: At }): Mando {
  return { lado: o.lado, grupo: o.grupo, fase: o.fase ?? 0, parent: o.parent, at: o.at, ids: {}, hechas: [] };
}
// ejecuta la fase `f` del mando `m` (las piezas de catálogo se comparten por `ctx`)
export function faseMando(cad: CetcadAPI, ctx: Ctx, m: Mando, f: FaseMando): void {
  if (m.hechas.includes(f)) return;
  m.hechas.push(f);
  void ctx;
  const g = m.grupo, ids = m.ids;
  const ins = (name: string, part: Doc) => insertar(cad, { name, part, group: g });
  // pieza de catálogo unida con junta fija al padre (coordenadas del mando)
  const cat = (id: string, name: string, at: At, padre: string) => {
    const c = piezaCatalogo(cad, id, { ...at, name, group: g });
    if (c) fijo(cad, padre, c);
    return c;
  };
  const motor = (es: string, en: string, at: At, padre: string) => cat('gimbal-gm4108h', nombreMando(m, es, en), at, padre);
  const encoder = (es: string, en: string, at: At, padre: string) => cat('encoder-as5600', nombreMando(m, es, en), at, padre);
  const mu = (fn: (gg: Gesto, ik: { th1: number; th2: number; th3: number }) => number) => muestrear(m.lado, m.fase, fn);
  switch (f) {
    case 'base': {
      ids.base = insertar(cad, { name: nombreMando(m, 'Base', 'Base'), part: baseMando(cad), at: m.at, group: g });
      fijo(cad, m.parent, ids.base);
      ids.motor1 = motor('Motor del eje 1 (guiñada)', 'Axis 1 motor (yaw)', { z: 15 }, ids.base); // base sobre el plato; PCB y cables en el cajeado
      break;
    }
    case 'hombro': {
      ids.hombro = ins(nombreMando(m, 'Hombro', 'Shoulder'), hombroMando(cad));
      libre(cad, ids.base!, ids.hombro, [0, 0, 41], 'z', nombreMando(m, 'Eje 1: guiñada', 'Axis 1: yaw'), mu((_, ik) => ik.th1));
      // bases en las caras ±X de la columna (rx 90 + rz ∓90: eje del motor hacia ∓X y cables hacia ∓Y, fuera de la columna)
      ids.motor2 = motor('Motor del eje 2 (hombro)', 'Axis 2 motor (shoulder)', { x: -20, z: Z_S, rx: 90, rz: -90 }, ids.hombro);
      ids.motor3 = motor('Motor del eje 3 (manivela)', 'Axis 3 motor (crank)', { x: 20, z: Z_S, rx: 90, rz: 90 }, ids.hombro);
      break;
    }
    case 'brazo':
      ids.brazo = ins(nombreMando(m, 'Brazo superior', 'Upper arm'), brazoSuperior(cad));
      libre(cad, ids.hombro!, ids.brazo, [0, 0, Z_S], 'x', nombreMando(m, 'Eje 2: hombro', 'Axis 2: shoulder'), mu((_, ik) => ik.th2));
      break;
    case 'antebrazo':
      ids.antebrazo = ins(nombreMando(m, 'Antebrazo', 'Forearm'), antebrazo(cad));
      libre(cad, ids.brazo!, ids.antebrazo, [0, 0, Z_E], 'x', nombreMando(m, 'Codo', 'Elbow'), mu((_, ik) => ik.th3 - ik.th2));
      ids.encBalanceo = encoder('Encoder AS5600 de balanceo', 'Roll AS5600 encoder', { x: 0, y: Y_ENC_ROLL, z: Z_E, rx: 90 }, ids.antebrazo);
      break;
    case 'paralelogramo':
      ids.manivela = ins(nombreMando(m, 'Manivela con contrapeso', 'Counterweighted crank'), manivela(cad));
      libre(cad, ids.hombro!, ids.manivela, [0, 0, Z_S], 'x', nombreMando(m, 'Eje 3: manivela', 'Axis 3: crank'), mu((_, ik) => ik.th3));
      ids.biela = ins(nombreMando(m, 'Biela', 'Connecting rod'), biela(cad));
      libre(cad, ids.manivela, ids.biela, [0, -60, Z_S], 'x', nombreMando(m, 'Biela', 'Connecting rod'), mu((_, ik) => ik.th2 - ik.th3));
      break;
    case 'balanceo':
      ids.balanceo = ins(nombreMando(m, 'Horquilla de balanceo', 'Roll yoke'), horquillaBalanceo(cad));
      libre(cad, ids.antebrazo!, ids.balanceo, [0, Y_W, Z_E], 'y', nombreMando(m, 'Cardán 1: balanceo', 'Gimbal 1: roll'), mu((gg) => gg.roll));
      ids.encCabeceo = encoder('Encoder AS5600 de cabeceo', 'Pitch AS5600 encoder', { x: X_ENC_PITCH, y: Y_PITCH, z: Z_E, ry: -90 }, ids.balanceo);
      break;
    case 'cabeceo':
      ids.cabeceo = ins(nombreMando(m, 'Horquilla de cabeceo', 'Pitch yoke'), horquillaCabeceo(cad));
      libre(cad, ids.balanceo!, ids.cabeceo, [0, Y_PITCH, Z_E], 'x', nombreMando(m, 'Cardán 2: cabeceo', 'Gimbal 2: pitch'), mu((gg) => gg.pitch));
      ids.encGuinada = encoder('Encoder AS5600 de guiñada', 'Yaw AS5600 encoder', { x: 0, y: Y_YAW, z: Z_ENC_YAW, rx: 180 }, ids.cabeceo);
      ids.mango = ins(nombreMando(m, 'Mango', 'Handle'), mango(cad));
      libre(cad, ids.cabeceo, ids.mango, [0, Y_YAW, Z_E], 'z', nombreMando(m, 'Cardán 3: guiñada', 'Gimbal 3: yaw'), mu((gg) => gg.yaw));
      ids.encDedoDer = encoder('Encoder AS5600 del dedo derecho', 'Right finger AS5600 encoder', { x: X_DEDO, y: Y_ENC_DEDO, z: Z_DEDOS, rx: -90 }, ids.mango);
      ids.encDedoIzq = encoder('Encoder AS5600 del dedo izquierdo', 'Left finger AS5600 encoder', { x: -X_DEDO, y: Y_ENC_DEDO, z: Z_DEDOS, rx: -90 }, ids.mango);
      break;
    case 'pinza':
      ids.dedoDer = ins(nombreMando(m, 'Dedo derecho', 'Right finger'), dedo(cad, 1));
      libre(cad, ids.mango!, ids.dedoDer, [X_DEDO, Y_YAW, Z_DEDOS], 'y', nombreMando(m, 'Pinza: dedo derecho', 'Grip: right finger'), mu((gg) => -gg.apertura));
      ids.dedoIzq = ins(nombreMando(m, 'Dedo izquierdo', 'Left finger'), dedo(cad, -1));
      libre(cad, ids.mango!, ids.dedoIzq, [-X_DEDO, Y_YAW, Z_DEDOS], 'y', nombreMando(m, 'Pinza: dedo izquierdo', 'Grip: left finger'), mu((gg) => gg.apertura));
      break;
  }
}
// mando completo
export function construirMando(cad: CetcadAPI, ctx: Ctx, o: { lado: 'der' | 'izq'; grupo: string; fase?: number; parent: string; at: At }): Mando {
  const m = nuevoMando(o);
  for (const f of FASES_MANDO) faseMando(cad, ctx, m, f);
  return m;
}

// ---------- estructura, reposabrazos, visor, pedales, ordenador, seta ----------
// estructura de perfil 40 × 40: bastidor de 800 × 640 en el suelo, postes delanteros hasta el reposabrazos (700),
// postes traseros hasta la viga superior (1350) que sostiene el visor, marco intermedio y plataforma de los mandos
export function estructuraConsola(cad: CetcadAPI): Doc {
  const P = PERFIL;
  return cad.buildPart(T('Estructura de perfil de aluminio 40 × 40', 'Aluminium 40 × 40 profile frame'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, T('Planta del bastidor', 'Frame base plan'));
    rectCotado(s, -400, -320, 400, 320);
    rectCotado(s, -360, -280, 360, 280, false);
    s.dimension({ type: 'horizontal', refs: [pt(s, -400, -320), pt(s, -360, -280)], value: P, labelX: -380, labelY: -340 });
    const b = p.extrude({ sketch: s.finish(), distance: P, color: '#8d8f93', name: T('Bastidor del suelo', 'Floor frame') });
    p.setMaterial(b.bodyId, 'al-6061');
    // postes: delanteros (y = −300) hasta 700, traseros (y = +300) hasta 1310
    for (const sx of [1, -1]) {
      p.box({ x: sx * 380, y: -300, z: P, w: P, d: P, h: 700 - P, op: 'add', body: b.bodyId });
      p.box({ x: sx * 380, y: 300, z: P, w: P, d: P, h: 1310 - P, op: 'add', body: b.bodyId });
      p.box({ x: sx * 340, y: 0, z: 660, w: P, d: 560, h: P, op: 'add', body: b.bodyId }); // largueros del marco intermedio
      p.box({ x: sx * 380, y: -35, z: 1310, w: P, d: 630, h: P, op: 'add', body: b.bodyId }); // largueros superiores (y −350…280)
    }
    for (const y of [300, -300]) p.box({ x: 0, y, z: 660, w: 720, d: P, h: P, op: 'add', body: b.bodyId }); // travesaños intermedios
    p.box({ x: 0, y: -330, z: 1310, w: 720, d: P, h: P, op: 'add', body: b.bodyId }); // travesaño superior del visor
    // plataforma de los mandos y del ordenador (chapa de 10) sobre los largueros intermedios
    const pl = p.sketch('XY', 700, undefined, undefined, T('Planta de la plataforma', 'Platform plan'));
    rectCotado(pl, -360, -180, 360, 180);
    const q = p.extrude({ sketch: pl.finish(), distance: 10, color: '#c8cdd4', name: T('Plataforma de los mandos', 'Master platform') });
    p.setMaterial(q.bodyId, 'al-6061');
    for (const sx of [1, -1]) for (const a of [45, 135, 225, 315]) p.cylinder({ x: sx * X_MANDO + 42 * Math.cos((a * Math.PI) / 180), y: Y_MANDO + 42 * Math.sin((a * Math.PI) / 180), z: 699, r: 2.75, h: 12, op: 'remove', body: q.bodyId });
  });
}
// reposabrazos: tabla de 720 × 240 × 20 sobre los postes delanteros con almohadilla de 25
export function reposabrazos(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Reposabrazos', 'Armrest'), (p) => {
    const s = p.sketch('XY', 700, undefined, undefined, T('Planta del reposabrazos', 'Armrest plan'));
    rectRedondeado(s, -360, -440, 360, -200, 20);
    const b = p.extrude({ sketch: s.finish(), distance: 20, color: '#4f5560', name: T('Tabla del reposabrazos', 'Armrest board') });
    p.setMaterial(b.bodyId, 'al-6061');
    p.cylinder({ x: 300, y: -260, z: 699, r: 11.5, h: 22, op: 'remove', body: b.bodyId }); // taladro Ø23 de la seta (rosca M22)
    p.cylinder({ x: 300, y: -260, z: 699, r: 15.5, h: 19, op: 'remove', body: b.bodyId }); // cajeado Ø31 para la tuerca (panel de 2 mm bajo la seta)
    const a = p.sketch('XY', 720, undefined, undefined, T('Planta de la almohadilla', 'Pad plan'));
    rectRedondeado(a, -340, -430, 260, -210, 20);
    const c = p.extrude({ sketch: a.finish(), distance: Z_REPOSABRAZOS - 720, color: '#1f2226', name: T('Almohadilla', 'Pad') });
    p.setMaterial(c.bodyId, 'rubber');
  });
}
// visor estéreo: capucha de 340 × 300 × 200 con pared de 8, dos oculares Ø40 a 64 mm (distancia interpupilar) y
// patillas que la cuelgan del travesaño superior; dentro van las dos pantallas y el sensor IR va en la cara frontal
export function capuchaVisor(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Capucha del visor estéreo', 'Stereo viewer hood'), (p) => {
    const s = p.sketch('XY', Z_VISOR - 100, undefined, undefined, T('Planta de la capucha', 'Hood plan'));
    rectRedondeado(s, -170, Y_LENTES, 170, Y_LENTES + 300, 20);
    const b = p.extrude({ sketch: s.finish(), distance: 200, color: '#2b2e33', name: T('Capucha', 'Hood') });
    p.setMaterial(b.bodyId, 'abs');
    p.box({ x: 0, y: Y_LENTES + 150, z: Z_VISOR - 92, w: 324, d: 284, h: 184, op: 'remove', body: b.bodyId });
    const f = p.sketch('XZ', -(Y_LENTES + 9), undefined, undefined, T('Frontal del visor: oculares', 'Viewer front: eyepieces'));
    circuloCotado(f, -32, Z_VISOR, 21, -32, Z_VISOR - 40);
    circuloCotado(f, 32, Z_VISOR, 21, 32, Z_VISOR - 40);
    f.dimension({ type: 'horizontal', refs: [pt(f, -32, Z_VISOR), pt(f, 32, Z_VISOR)], value: 64, labelX: 0, labelY: Z_VISOR + 40 });
    p.extrude({ sketch: f.finish(), distance: 9, op: 'remove', body: b.bodyId });
    const l = p.cylinder({ x: -32, y: Y_LENTES - 2, z: Z_VISOR, r: 20, h: 16, axis: 'y', color: '#3b6ea8', name: T('Lentes oculares', 'Eyepiece lenses') });
    p.cylinder({ x: 32, y: Y_LENTES - 2, z: Z_VISOR, r: 20, h: 16, axis: 'y', op: 'add', body: l.bodyId });
    p.setMaterial(l.bodyId, 'glass');
    for (const sx of [1, -1]) p.box({ x: sx * 120, y: -330, z: Z_VISOR + 100, w: PERFIL, d: PERFIL, h: 10, op: 'add', body: b.bodyId }); // patillas al travesaño
  });
}
// sensor IR de presencia (envolvente): emisor y receptor en un bloque de 10 × 6 × 4; origen en la cara de montaje (+Y)
export function sensorIR(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Sensor IR de presencia', 'IR presence sensor'), (p) => {
    const b = p.box({ x: 0, y: -3, z: -2, w: 10, d: 6, h: 4, color: '#1b1d21', name: T('Sensor IR', 'IR sensor') });
    p.setMaterial(b.bodyId, 'abs');
  });
}
// base de los pedales: chapa de 400 × 300 × 20 con tres bisagras (taco y orejas con taladro Ø6,5)
export const X_PEDALES = [-130, 0, 130];
export const Y_BISAGRA = -620, Z_BISAGRA = 55;
export function basePedales(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Base de los pedales', 'Pedal base'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, T('Planta de la base de pedales', 'Pedal base plan'));
    rectRedondeado(s, -200, -640, 200, -340, 15);
    const b = p.extrude({ sketch: s.finish(), distance: 20, color: '#4f5560', name: T('Chapa de la base', 'Base plate') });
    p.setMaterial(b.bodyId, 'steel');
    for (const x of X_PEDALES) {
      p.box({ x, y: Y_BISAGRA, z: 20, w: 60, d: 30, h: 20, op: 'add', body: b.bodyId });
      for (const sx of [1, -1]) {
        p.box({ x: x + sx * 33, y: Y_BISAGRA, z: 20, w: 6, d: 30, h: Z_BISAGRA + 8 - 20, op: 'add', body: b.bodyId });
        p.cylinder({ x: x + sx * 33, y: Y_BISAGRA, z: Z_BISAGRA, r: 3.25, h: 6.2, axis: 'x', op: 'remove', body: b.bodyId });
      }
    }
  });
}
// pedal articulado propio: origen en el eje de la bisagra, la pala sale hacia +Y. La parte de catálogo `pedal-industrial`
// es una unidad rígida (base, capota y pala en una sola pieza) y no puede articularse para animar el embrague, así que
// el pedal se modela como pieza propia con la pala de 100 × 160 sobre la bisagra de la base; la parte figura en `parts`.
export function pedal(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Pedal industrial (envolvente)', 'Industrial foot pedal (envelope)'), (p) => {
    const s = p.sketch('XY', -12, undefined, undefined, T('Planta del pedal', 'Pedal plan'));
    rectRedondeado(s, -50, 18, 50, 165, 10);
    const b = p.extrude({ sketch: s.finish(), distance: 12, color: '#2b2e33', name: T('Pala del pedal', 'Pedal plate') });
    p.setMaterial(b.bodyId, 'al-6061');
    p.box({ x: 0, y: 10, z: -12, w: 50, d: 20, h: 12, op: 'add', body: b.bodyId }); // cuello entre las orejas de la bisagra
    p.cylinder({ x: 0, y: 0, z: 0, r: 8, h: 58, axis: 'x', op: 'add', body: b.bodyId });
    const e = p.cylinder({ x: 0, y: 0, z: 0, r: 3, h: 72, axis: 'x', color: '#c8cdd4', name: T('Eje de la bisagra', 'Hinge pin') });
    p.setMaterial(e.bodyId, 'steel');
    const g = p.box({ x: 0, y: 92, z: 0, w: 90, d: 136, h: 2, color: '#1c1c1c', name: T('Goma antideslizante', 'Anti-slip rubber') });
    p.setMaterial(g.bodyId, 'rubber');
  });
}
// trayectoria del pedal de embrague: en reposo 4° (punta arriba), se pisa a −7° justo antes de empezar el gesto y se
// suelta al final del lazo
export const clavesEmbrague = (): { t: number; a: number }[] => [
  { t: 0, a: 4 }, { t: 0.6, a: 4 }, { t: T_EMBRAGUE - 0.3, a: -7 }, { t: T_GESTO - 1, a: -7 }, { t: T_GESTO - 0.4, a: 4 }, { t: T_GESTO, a: 4 },
];

// ---------- consola completa ----------
export interface Consola { estructura: string; mandoDer: Mando; mandoIzq: Mando; ids: Record<string, string> }
// inserta la consola completa (estructura anclada en `at`, mandos, visor, pedales, ordenador y seta) en el grupo `grupo`
// y devuelve los ids; `faseAnim` desfasa el gesto de sutura (s)
export function construirConsola(cad: CetcadAPI, ctx: Ctx, o: { at?: At; grupo?: string; faseAnim?: number }): Consola {
  const G = o.grupo ?? T('Consola', 'Console');
  const at = o.at ?? {};
  const ids: Record<string, string> = {};
  const gE = `${G}/${T('Estructura', 'Frame')}`;
  ids.estructura = insertar(cad, { name: T('Estructura de la consola', 'Console frame'), part: estructuraConsola(cad), at, grounded: true, group: gE });
  insertarReposabrazos(cad, ids, ids.estructura, gE);
  const mandoDer = construirMando(cad, ctx, { lado: 'der', grupo: `${G}/${T('Mando derecho', 'Right master')}`, fase: o.faseAnim, parent: ids.estructura, at: { x: X_MANDO, y: Y_MANDO, z: Z_PLATAFORMA } });
  const mandoIzq = construirMando(cad, ctx, { lado: 'izq', grupo: `${G}/${T('Mando izquierdo', 'Left master')}`, fase: o.faseAnim, parent: ids.estructura, at: { x: -X_MANDO, y: Y_MANDO, z: Z_PLATAFORMA } });
  insertarVisor(cad, ids, ids.estructura, `${G}/${T('Visor estéreo', 'Stereo viewer')}`);
  insertarPedales(cad, ids, ids.estructura, `${G}/${T('Pedales', 'Pedals')}`, o.faseAnim ?? 0);
  insertarOrdenador(cad, ids, ids.estructura, `${G}/${T('Electrónica', 'Electronics')}`);
  return { estructura: ids.estructura, mandoDer, mandoIzq, ids };
}
export function insertarReposabrazos(cad: CetcadAPI, ids: Record<string, string>, estructura: string, grupo: string) {
  ids.reposabrazos = insertar(cad, { name: T('Reposabrazos', 'Armrest'), part: reposabrazos(cad), group: grupo });
  fijo(cad, estructura, ids.reposabrazos);
  // seta de catálogo: origen en la cara exterior del panel (0,5 sobre la tabla), rosca M22 por el taladro y tuerca en el cajeado
  ids.seta = piezaCatalogo(cad, 'seta-emergencia-22', { x: 300, y: -260, z: 720.5, name: T('Seta de emergencia', 'Emergency stop'), group: grupo });
  fijo(cad, ids.reposabrazos, ids.seta);
}
export function insertarVisor(cad: CetcadAPI, ids: Record<string, string>, estructura: string, grupo: string) {
  ids.capucha = insertar(cad, { name: T('Capucha del visor', 'Viewer hood'), part: capuchaVisor(cad), group: grupo });
  fijo(cad, estructura, ids.capucha);
  // pantallas de catálogo (panel 74 × 131,5 con la controladora detrás): ry −90 + rz 90 ponen el lado largo en X, la imagen
  // hacia −Y (el cirujano) y la controladora hacia la pared trasera de la capucha (botones a 1 mm de ella)
  const atPantalla = (x: number): At => ({ x, y: Y_LENTES + 279, z: Z_VISOR, ry: -90, rz: 90 });
  ids.pantallaDer = piezaCatalogo(cad, 'pantalla-5-5-2k', { ...atPantalla(66), name: T('Pantalla derecha 5,5"', 'Right 5.5" display'), group: grupo });
  fijo(cad, ids.capucha, ids.pantallaDer);
  ids.pantallaIzq = piezaCatalogo(cad, 'pantalla-5-5-2k', { ...atPantalla(-66), name: T('Pantalla izquierda 5,5"', 'Left 5.5" display'), group: grupo });
  fijo(cad, ids.capucha, ids.pantallaIzq);
  ids.sensorIR = insertar(cad, { name: T('Sensor IR de presencia', 'IR presence sensor'), part: sensorIR(cad), at: { x: 0, y: Y_LENTES, z: Z_VISOR + 40 }, group: grupo });
  fijo(cad, ids.capucha, ids.sensorIR);
}
export function insertarPedales(cad: CetcadAPI, ids: Record<string, string>, estructura: string, grupo: string, fase = 0) {
  ids.basePedales = insertar(cad, { name: T('Base de los pedales', 'Pedal base'), part: basePedales(cad), group: grupo });
  fijo(cad, estructura, ids.basePedales);
  const dp = pedal(cad);
  const nombres: [string, string][] = [['Pedal de embrague', 'Clutch pedal'], ['Pedal de cámara', 'Camera pedal'], ['Pedal de energía (simulada)', 'Energy pedal (simulated)']];
  X_PEDALES.forEach((x, i) => {
    const id = insertar(cad, { name: T(...nombres[i]), part: dp, at: { x, y: Y_BISAGRA, z: Z_BISAGRA }, group: grupo });
    ids[`pedal${i}`] = id;
    if (i === 0) {
      const ks = clavesEmbrague().map(({ t, a }) => ({ t: Math.round((((t - fase) % T_GESTO) + T_GESTO) % T_GESTO * 100) / 100, a })).sort((p, q) => p.t - q.t);
      libre(cad, ids.basePedales, id, [x, Y_BISAGRA, Z_BISAGRA], 'x', T('Embrague', 'Clutch'), ks);
    } else {
      cad.joint({ type: 'revolute', parent: ids.basePedales, child: id, origin: [x, Y_BISAGRA, Z_BISAGRA], axis: 'x', value: 4, min: -7, max: 4, name: T(...nombres[i]) });
    }
  });
}
export function insertarOrdenador(cad: CetcadAPI, ids: Record<string, string>, estructura: string, grupo: string) {
  // Raspberry Pi 5 del catálogo (rpi-5; la variante de 8 GB tiene la misma geometría) sobre separadores de 3 mm
  ids.rpi = piezaCatalogo(cad, 'rpi-5', { x: -290, y: 110, z: Z_PLATAFORMA + 3, name: T('Ordenador Raspberry Pi 5', 'Raspberry Pi 5 computer'), group: grupo });
  fijo(cad, estructura, ids.rpi);
}

// ---------- torre de vídeo ----------
// carro de 600 × 600 con cuatro ruedas, columna de 80 × 80, estante con la unidad de vídeo y monitor de 27" a 1,2–1,57 m
export function torreVideo(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Torre de vídeo', 'Video tower'), (p) => {
    const s = p.sketch('XY', 60, undefined, undefined, T('Planta del carro', 'Cart plan'));
    rectRedondeado(s, -300, -300, 300, 300, 30);
    const b = p.extrude({ sketch: s.finish(), distance: 60, color: '#4f5560', name: T('Carro', 'Cart') });
    p.setMaterial(b.bodyId, 'steel');
    const r = p.cylinder({ x: 250, y: 250, z: 30, r: 30, h: 40, axis: 'x', color: '#1c1c1c', name: T('Ruedas', 'Casters') });
    for (const [x, y] of [[-250, 250], [250, -250], [-250, -250]]) p.cylinder({ x, y, z: 30, r: 30, h: 40, axis: 'x', op: 'add', body: r.bodyId });
    p.setMaterial(r.bodyId, 'rubber');
    p.box({ x: 0, y: 200, z: 120, w: 80, d: 80, h: 1480, op: 'add', body: b.bodyId });
    p.box({ x: 0, y: 0, z: 700, w: 500, d: 400, h: 20, op: 'add', body: b.bodyId });
    const u = p.box({ x: 0, y: -20, z: 720, w: 400, d: 300, h: 80, color: '#2b2e33', name: T('Unidad de vídeo (ordenador de visión)', 'Video unit (vision computer)') });
    p.setMaterial(u.bodyId, 'al-6061');
    const m = p.sketch('XZ', 20, undefined, undefined, T('Frontal del monitor de 27"', '27" monitor front'));
    rectCotado(m, -310, 1200, 310, 1570);
    const mon = p.extrude({ sketch: m.finish(), distance: 40, color: '#1b1d21', name: T('Monitor de 27"', '27" monitor') });
    p.setMaterial(mon.bodyId, 'abs');
    const im = p.box({ x: 0, y: -60.4, z: 1215, w: 596, d: 0.4, h: 335, color: '#3b6ea8', name: T('Imagen del endoscopio', 'Endoscope image') });
    p.setMaterial(im.bodyId, 'glass');
    p.box({ x: 0, y: 90, z: 1350, w: 60, d: 220, h: 60, op: 'add', body: b.bodyId }); // brazo del monitor
  });
}
export function construirTorreVideo(cad: CetcadAPI, _ctx: Ctx, o: { at?: At; grupo?: string }): string {
  const id = insertar(cad, { name: T('Torre de vídeo', 'Video tower'), part: torreVideo(cad), at: o.at ?? {}, grounded: true, group: o.grupo ?? T('Quirófano', 'Operating room') });
  return id;
}

// ---------- endoscopio estéreo Ø10 × 350 ----------
// Sistema del endoscopio: origen en la cara trasera de la placa de cambio rápido, eje del tubo a lo largo de −Y
// (la punta en y = −416), z = 0 en el eje. Dos OV9281 (CSP 3 × 3) con base estéreo de 4 mm, dos LED y ventana.
export const BASELINE = 4; // mm entre los centros ópticos
export const F_MM = 2.0, PIXEL_UM = 3; // objetivo f = 2 mm, píxel de 3 µm → f = 667 px
export const L_TUBO = 350, R_TUBO = 5, R_INT = 4;
export const Y_CARCASA = -6, L_CARCASA = 60, Y_PUNTA = Y_CARCASA - L_CARCASA - L_TUBO; // −416
export function tuboEndoscopio(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Tubo del endoscopio Ø10 × 350', 'Ø10 × 350 endoscope tube'), (p) => {
    const s = p.sketch('XZ', -(Y_CARCASA - L_CARCASA), undefined, undefined, T('Sección del tubo', 'Tube section'));
    circuloCotado(s, 0, 0, R_TUBO, 14, 14);
    circuloCotado(s, 0, 0, R_INT, -14, -14);
    const b = p.extrude({ sketch: s.finish(), distance: L_TUBO, color: '#c8cdd4', name: T('Tubo de acero inoxidable', 'Stainless steel tube') });
    p.setMaterial(b.bodyId, 'ss-304');
  });
}
// portasensores de la punta: tira flexible con los dos OV9281, sus objetivos y los dos LED; cabe en el Ø8 interior
export function portasensores(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Portasensores estéreo de la punta', 'Stereo tip sensor carrier'), (p) => {
    const y0 = Y_PUNTA + 4; // cara delantera de los sensores (la ventana va delante)
    const s = p.sketch('XZ', -(y0 + 3), undefined, undefined, T('Frontal de los sensores', 'Sensor front'));
    rectCotado(s, -3.5, -1.5, -0.5, 1.5);
    rectCotado(s, 0.5, -1.5, 3.5, 1.5, false);
    s.dimension({ type: 'horizontal', refs: [pt(s, -3.5, 1.5), pt(s, 0.5, 1.5)], value: BASELINE, labelX: -1.5, labelY: 3.2 });
    // sensores OV9281 en encapsulado de chip (3 × 3 × 3) soldados a un flex común. La parte de catálogo `camara-ov9281-dual`
    // es la placa USB de 80 × 26 con objetivos M12 (base 60 mm): no cabe en el tubo Ø10; de ella se toman los dos sensores,
    // por eso el portasensores es pieza propia y la parte figura en `parts`.
    const b = p.extrude({ sketch: s.finish(), distance: 3, color: '#1b1d21', name: T('Dos sensores OV9281', 'Two OV9281 sensors') });
    p.setMaterial(b.bodyId, 'carbon');
    const l = p.cylinder({ x: -BASELINE / 2, y: y0 - 0.7, z: 0, r: 1.2, h: 1.4, axis: 'y', color: '#3b6ea8', name: T('Objetivos f = 2 mm', 'f = 2 mm lenses') });
    p.cylinder({ x: BASELINE / 2, y: y0 - 0.7, z: 0, r: 1.2, h: 1.4, axis: 'y', op: 'add', body: l.bodyId });
    p.setMaterial(l.bodyId, 'glass');
    const led = p.box({ x: 0, y: y0 - 0.8, z: 2.1, w: 1.6, d: 0.8, h: 1.2, color: '#f2c037', name: T('LED de iluminación', 'Illumination LEDs') });
    p.box({ x: 0, y: y0 - 0.8, z: -3.3, w: 1.6, d: 0.8, h: 1.2, op: 'add', body: led.bodyId });
    p.setMaterial(led.bodyId, 'glass');
    const fx = p.box({ x: 0, y: (y0 + 3 + Y_CARCASA - L_CARCASA) / 2 - 0.5, z: -3.4, w: 4, d: L_TUBO - 8, h: 0.3, color: '#c9a84c', name: T('Cable flexible', 'Flex cable') });
    p.setMaterial(fx.bodyId, 'copper');
  });
}
export function ventanaEndoscopio(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Ventana de la punta', 'Tip window'), (p) => {
    const v = p.cylinder({ x: 0, y: Y_PUNTA + 1.5, z: 0, r: R_INT - 0.2, h: 1.6, axis: 'y', color: '#9bc7e8', name: T('Ventana de zafiro Ø7,6 × 1,6', 'Ø7.6 × 1.6 sapphire window') });
    p.setMaterial(v.bodyId, 'glass');
  });
}
// carcasa Ø40 × 60 con la electrónica de la cámara (serializador) y asiento del tubo
export function carcasaEndoscopio(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Carcasa del endoscopio', 'Endoscope housing'), (p) => {
    const s = p.sketch('XZ', -Y_CARCASA, undefined, undefined, T('Sección de la carcasa', 'Housing section'));
    circuloCotado(s, 0, 0, 20, 30, 30);
    circuloCotado(s, 0, 0, R_TUBO + 0.25, -30, -30);
    const b = p.extrude({ sketch: s.finish(), distance: L_CARCASA, color: '#2b2e33', name: T('Carcasa', 'Housing') });
    p.setMaterial(b.bodyId, 'al-6061');
  });
}
// interfaz de cambio rápido propia: placa Ø50 × 6 con tres pestañas de bayoneta y pestillo; conector eléctrico detrás
export function interfazCambioRapido(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Interfaz de cambio rápido (bayoneta)', 'Quick-change interface (bayonet)'), (p) => {
    const s = p.sketch('XZ', 0, undefined, undefined, T('Planta de la placa de bayoneta', 'Bayonet plate plan'));
    circuloCotado(s, 0, 0, 25, 36, 36);
    const b = p.extrude({ sketch: s.finish(), distance: 6, color: '#c8cdd4', name: T('Placa con pestañas de bayoneta', 'Plate with bayonet lugs') });
    p.setMaterial(b.bodyId, 'ss-304');
    for (const a of [90, 210, 330]) {
      const c = Math.cos((a * Math.PI) / 180), sn = Math.sin((a * Math.PI) / 180);
      p.cylinder({ x: 30 * c, y: -3, z: 30 * sn, r: 6, h: 6, axis: 'y', op: 'add', body: b.bodyId });
    }
    const k = p.box({ x: 0, y: -3, z: -20, w: 8, d: 6, h: 4, color: '#d64541', name: T('Pestillo', 'Latch') });
    p.setMaterial(k.bodyId, 'abs');
    const con = p.box({ x: 0, y: 3, z: -4, w: 12, d: 6, h: 8, color: '#1b1d21', name: T('Conector eléctrico (vídeo y LED)', 'Electrical connector (video and LED)') });
    p.setMaterial(con.bodyId, 'abs');
  });
}
// endoscopio completo en una sola pieza (para el brazo de cámara y el quirófano)
export function endoscopioEstereo(cad: CetcadAPI): Doc {
  return cad.buildPart(T('Endoscopio estéreo Ø10 × 350', 'Ø10 × 350 stereo endoscope'), (p) => {
    const pl = p.cylinder({ x: 0, y: -3, z: 0, r: 25, h: 6, axis: 'y', color: '#c8cdd4', name: T('Placa de bayoneta', 'Bayonet plate') });
    p.setMaterial(pl.bodyId, 'ss-304');
    const h = p.cylinder({ x: 0, y: Y_CARCASA - L_CARCASA / 2, z: 0, r: 20, h: L_CARCASA, axis: 'y', color: '#2b2e33', name: T('Carcasa', 'Housing') });
    p.setMaterial(h.bodyId, 'al-6061');
    const t = p.cylinder({ x: 0, y: Y_CARCASA - L_CARCASA - L_TUBO / 2, z: 0, r: R_TUBO, h: L_TUBO, axis: 'y', color: '#c8cdd4', name: T('Tubo Ø10', 'Ø10 tube') });
    p.setMaterial(t.bodyId, 'ss-304');
    const v = p.cylinder({ x: 0, y: Y_PUNTA + 0.8, z: 0, r: R_INT, h: 1.6, axis: 'y', color: '#9bc7e8', name: T('Ventana', 'Window') });
    p.setMaterial(v.bodyId, 'glass');
    const s = p.box({ x: -BASELINE / 2, y: Y_PUNTA + 3, z: -1.5, w: 3, d: 3, h: 3, color: '#1b1d21', name: T('Sensores OV9281', 'OV9281 sensors') });
    p.box({ x: BASELINE / 2, y: Y_PUNTA + 3, z: -1.5, w: 3, d: 3, h: 3, op: 'add', body: s.bodyId });
    p.setMaterial(s.bodyId, 'carbon');
  });
}
// inserta el endoscopio como un único componente (sin anclar: el brazo de cámara lo fija con su junta) y devuelve su id
export function construirCamaraEstereo(cad: CetcadAPI, _ctx: Ctx, o: { grupo?: string; at?: At; name?: string }): string {
  return insertar(cad, { name: o.name ?? T('Endoscopio estéreo', 'Stereo endoscope'), part: endoscopioEstereo(cad), at: o.at ?? {}, group: o.grupo ?? T('Brazo de cámara', 'Camera arm') });
}
// profundidad por triangulación: Z = f·b/d (f en píxeles, b en mm, d disparidad en píxeles)
export const F_PX = Math.round((F_MM * 1000) / PIXEL_UM); // 667
export const disparidad = (z: number) => (F_PX * BASELINE) / z;
export const resolucionZ = (z: number) => (z * z) / (F_PX * BASELINE); // mm por píxel de disparidad
