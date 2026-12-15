// Constructores compartidos del robot quirúrgico CET-QUIR (brazo instrumental con RCM por doble paralelogramo,
// instrumento Ø8 × 350 con tendones de nitinol, endoscopio estéreo Ø10). Los archivos que empiezan por «_» no
// entran en los índices (gen-indexes). Frente hacia −Y, arriba +Z, mm.
//
// Firmas (todas devuelven ids de componentes; `ctx` es el contexto del ejemplo y se usa para guardar estado):
//
//   construirBrazo(cad, ctx, { nombre, at, grupo, conInstrumento, faseAnim, columna?, tipo? }): BrazoIds
//     Brazo completo sobre su base (columna, viga, hombro, doble paralelogramo, guía de inserción, carro,
//     adaptador estéril e instrumento o endoscopio). `at` coloca la raíz ('Base') en el mundo: la columna queda
//     en y = +600 (detrás) y el RCM (trocar) en (0, 0, 800) del marco del brazo. `faseAnim` (grados) desfasa los
//     accionamientos para que varios brazos no se muevan a la vez. Devuelve { raiz, hombro, brazoSup, brazoInf,
//     guia, carro, adaptador, instrumento, rcm }. Para construirlo paso a paso: `nuevoBrazo(o)` y después
//     `faseBrazo(cad, ctx, estado, fase)` con las fases de FASES_BRAZO en orden.
//
//   construirInstrumento(cad, ctx, { nombre, grupo, tipo: 'pinza'|'portaagujas'|'tijera', padre?, at?, anim?, subgrupos? }): InstrumentoIds
//     Instrumento Ø8 × 350 (carcasa con cuatro tambores Ø10, discos de arrastre con engrane cuadrado y bayoneta,
//     tubo, muñeca de rodillo de dos grados de libertad con pasadores Ø1, dos mordazas y cuatro tendones de nitinol
//     Ø0,3 con vaina PTFE). Eje del instrumento = +Z local; z = 0 en la cara de cambio rápido; la punta queda en
//     z ≈ 452. Si `padre` se indica, la carcasa se une a él con una junta fija colocada en `at` (marco del padre);
//     si no, la carcasa se inserta en `at` como pieza anclada. `anim` activa los accionamientos de la muñeca
//     (cabeceo ±70°, guiñada ±70°, apertura 0–60°). Paso a paso: `nuevoInstrumento(o)` + `faseInstrumento(...)`.
//
//   construirEndoscopio(cad, ctx, { nombre, grupo, padre?, at? }): string
//     Endoscopio estéreo Ø10 × 350 con la misma carcasa de bayoneta (sin discos): dos objetivos y dos sensores
//     OV9281 en la punta con un anillo de LED. Mismo marco que el instrumento.
//
//   pieza(cad, id, { x, y, z, rx, ry, rz, name?, group, parent? }): string
//     Pieza de catálogo (cad.catalog.insert) unida con una junta fija a `parent`; el origen y el eje son los de la
//     ficha de la parte (ver `origin`/`mount` en src/core/catalog/parts/<id>.ts).
//   envolvente(cad, id, …): solo queda el carril MGN12 (ver ENVOLVENTES: por qué no se usa la parte de catálogo).
import type { CetcadAPI } from '../../api';
import type { ExampleStep } from '../../exampleScripts';
import { L, addContentEn } from '../../../i18n';
import { findCatalogPart } from '../../catalog';

export type Doc = ReturnType<CetcadAPI['buildPart']>;
export type Sk = ReturnType<CetcadAPI['sketch']>;
export type Ctx = Record<string, unknown>;
export type V3 = [number, number, number];
export type At = { x?: number; y?: number; z?: number; rx?: number; ry?: number; rz?: number };

// ---------- traducciones comunes (clave = texto español exacto); los ejemplos las mezclan en su `en` ----------
export const EN_COMUN: Record<string, string> = {};
// (también se registra en el momento: los nombres creados dentro de los constructores llegan después de la carga)
export const TC = (es: string, en: string): string => { EN_COMUN[es] = en; addContentEn({ [es]: en }); return L(es, en); };

export const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const r3 = (v: number) => Math.round(v * 1e3) / 1e3;
const D = Math.PI / 180;
export const pt = (s: Sk, x: number, y: number) => s.points().find((q) => Math.abs(q.x - x) < 1e-3 && Math.abs(q.y - y) < 1e-3)?.id ?? '';

// ---------- geometría del brazo (mm, marco del brazo: RCM en (0, 0, Z_RCM), columna detrás en +Y) ----------
export const ALFA = 35; // inclinación nominal del eje del instrumento respecto de la vertical (°)
export const L_RCM = 250; // distancia del extremo del paralelogramo (pivote B) al RCM = longitud del brazo superior
export const L_PAR = 300; // longitud del brazo inferior (vertical): el RCM queda L_PAR bajo el pivote del hombro
export const E_PAR1 = 60; // separación entre el brazo superior y su tirante (primer paralelogramo)
export const E_PAR2 = 100; // separación, a lo largo del brazo superior, entre el brazo inferior y su tirante (segundo)
export const Z_RCM = 800; // altura del trocar sobre el suelo
export const Z_HOMBRO = Z_RCM + L_PAR; // 1100: pivote de cabeceo O (el eje de guiñada vertical pasa por O y por el RCM)
export const Y_COLUMNA = 600; // la columna queda detrás del paciente
export const Z_VIGA = 1400; // cara inferior de la viga en voladizo
// cadena de guiñada bajo la viga (piezas de catálogo, eje Z): motor GM5208 invertido (rotor hacia abajo, su PCB y
// cables quedan entre la base y la viga, 0,5 bajo ella), reductor cicloidal con la cara de entrada hacia el motor y la
// brida de salida (z 30…36 de la parte) hacia abajo, y el cubo del hombro 0,5 bajo la brida
export const Z_MOTOR_YAW = Z_VIGA - 5.1; // plano de la base del estátor del GM5208 (cables hasta z −4,6 de la parte)
export const Z_RED_YAW = Z_MOTOR_YAW - 25.5; // cara de entrada del reductor (resalte del rotor en z 25 → 0,5 de holgura)
export const Z_CUBO = Z_RED_YAW - 36 - 0.5; // cara superior del cubo del hombro (bajo la brida de salida)
export const U1: V3 = [0, Math.sin(ALFA * D), Math.cos(ALFA * D)]; // dirección del brazo superior (del RCM hacia B)
export const N1: V3 = [0, Math.cos(ALFA * D), -Math.sin(ALFA * D)]; // perpendicular en el plano YZ
const suma = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const esc = (k: number, a: V3): V3 => [k * a[0], k * a[1], k * a[2]];
export const P_RCM: V3 = [0, 0, Z_RCM];
export const P_O: V3 = [0, 0, Z_HOMBRO]; // pivote de cabeceo (hombro ↔ brazo superior)
export const P_A: V3 = suma(P_O, esc(L_RCM, U1)); // brazo superior ↔ brazo inferior
export const P_B: V3 = suma(P_A, [0, 0, -L_PAR]); // brazo inferior ↔ guía de inserción (en el eje del instrumento)
export const P_O2: V3 = suma(P_O, esc(E_PAR1, N1)); // hombro ↔ tirante superior
export const P_A2: V3 = suma(P_A, esc(E_PAR1, N1)); // tirante superior ↔ codo del brazo inferior
export const P_A3: V3 = suma(P_A, esc(-E_PAR2, U1)); // brazo superior ↔ tirante inferior
export const P_B3: V3 = suma(P_B, esc(-E_PAR2, U1)); // tirante inferior ↔ guía de inserción
// capas en X de las barras (cada eslabón en su plano, con 2 mm entre planos; pasadores Ø12 en agujeros Ø13). El eje
// del instrumento (y los ejes de guiñada y del RCM) están en x = 0: las capas empiezan en DX_CAPAS para que el adaptador
// estéril Ø96 y la carcasa Ø80 del instrumento, que giran alrededor de ese eje, queden a 0,5 mm del brazo inferior
export const DX_CAPAS = 48.5;
export const X_HOMBRO: [number, number] = [DX_CAPAS - 46, DX_CAPAS - 26]; // 2,5…22,5 (la placa arranca del cubo Ø60 de guiñada)
export const X_SUP: [number, number] = [DX_CAPAS - 22, DX_CAPAS - 2]; // brazo superior y tirante superior (26,5…46,5)
export const X_INF: [number, number] = [DX_CAPAS, DX_CAPAS + 20]; // brazo inferior y tirante inferior (48,5…68,5)
export const X_GUIA: [number, number] = [DX_CAPAS + 22, DX_CAPAS + 42]; // guía de inserción (70,5…90,5)
// transmisión de inserción en el lado +X del carro (fuera de las capas del brazo): correa y poleas en x = X_CORREA,
// NEMA17 con el eje hacia −X que atraviesa la polea motriz y entra en la placa de la guía
export const X_CORREA = X_GUIA[1] + 9.5; // centro de la correa y de las poleas (100)
export const X_RAIL = X_GUIA[1] + 4.5; // centro del carril MGN12 (x 91…99, 0,5 sobre la placa)
export const X_PATIN = X_RAIL + 3.5; // patín del carro (x 93,5…103,5)
export const D_PASADOR = 12, D_AGUJERO = 13, R_CUBO = 17, ANCHO_BARRA = 30;
export const RX_GUIA = 180 - ALFA; // giro X que lleva el +Z local de la guía a la dirección del instrumento (−U1)
export const Z_RAIZ_INSTR = -80; // cara de cambio rápido del instrumento en el marco de la guía (z = s, 0 en B)
export const Z_GM2804 = Z_RAIZ_INSTR - 28; // base de los GM2804 del adaptador (eje hasta z 22 de la parte → 0,5 bajo los discos de arrastre)
export const Z_ROLL = Z_RAIZ_INSTR - 62; // base del GM4108H de roll (resalte del rotor en z 25,5 → 0,5 bajo el adaptador, que empieza en −116)
export const AMPL = { yaw: 20, pitch: 25, insercion: 40, roll: 60 }; // amplitudes de la animación
export const FREC = { yaw: 0.17, pitch: 0.25, insercion: 0.33, roll: 0.5 }; // Hz
// ---------- instrumento ----------
export const D_TUBO = 8, E_TUBO = 0.5, L_TUBO = 350, Z_TUBO0 = 45, Z_TUBO1 = Z_TUBO0 + L_TUBO + 15; // tubo z 45…410 (15 dentro de la carcasa + 350 vistos)
export const D_CARCASA = 80, H_CARCASA = 60, D_TAMBOR = 10, D_TENDON = 0.3, D_VAINA = 0.9, R_TENDON = 2.5;
export const POS_DISCOS: [number, number][] = [[18, 18], [-18, 18], [-18, -18], [18, -18]]; // discos de arrastre y tambores
export const Z_PITCH = 413.25, Z_YAW = 424.25, Z_MORDAZA = 433; // ejes de la muñeca (contacto de los rodillos)
export const ANG_LENGUETAS = [90, 210, 330]; // bayoneta
export const AMPL_INSTR = { pitch: 70, yaw: 70, apertura: 60 };

// ---------- utilidades de sketch ----------
export const circuloCotado = (s: Sk, cx: number, cy: number, r: number, lx: number, ly: number) => {
  s.circle(cx, cy, r);
  s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: r3(2 * r), labelX: lx, labelY: ly });
};
export const rectCotado = (s: Sk, x1: number, y1: number, x2: number, y2: number) => {
  const antes = s.entities().length;
  s.rect(x1, y1, x2, y2);
  const l = s.entities().slice(antes).map((e) => e.id);
  s.dimension({ type: 'lineLine', refs: [l[3], l[1]], value: r3(x2 - x1), labelX: (x1 + x2) / 2, labelY: y1 - 12 });
  s.dimension({ type: 'lineLine', refs: [l[0], l[2]], value: r3(y2 - y1), labelX: x2 + 12, labelY: (y1 + y2) / 2 });
  return l;
};
// placa en un plano paralelo a YZ, x ∈ [x0, x1], contorno (y, z) y cotas 'distance' entre pares de vértices
// (el sketch YZ de CETCAD lleva u → Z y v → Y y extruye hacia −X: offset = −x1)
export function placaYZ(p: CetcadAPI, x0: number, x1: number, pts: [number, number][], o: { sketch: string; name: string; color: string; cotas?: [number, number][]; op?: 'new' | 'add'; body?: string }) {
  const s = p.sketch('YZ', -x1, undefined, undefined, o.sketch);
  const Q = pts.map(([y, z]) => [r4(z), r4(y)] as [number, number]);
  s.polyline(Q, { closed: true });
  for (const [i, j] of o.cotas ?? []) {
    const a = Q[i], b = Q[j];
    s.dimension({ type: 'distance', refs: [pt(s, a[0], a[1]), pt(s, b[0], b[1])], value: r3(Math.hypot(b[0] - a[0], b[1] - a[1])), labelX: (a[0] + b[0]) / 2, labelY: (a[1] + b[1]) / 2 + 22 });
  }
  return p.extrude({ sketch: s.finish(), distance: r4(x1 - x0), op: o.op ?? 'new', body: o.body, color: o.color, name: o.name });
}
// rectángulo (y, z) alrededor del segmento P→Q con ancho w
export const rectBarra = (P: V3, Q: V3, w: number): [number, number][] => {
  const dy = Q[1] - P[1], dz = Q[2] - P[2], l = Math.hypot(dy, dz);
  const ny = (-dz / l) * (w / 2), nz = (dy / l) * (w / 2);
  return [[P[1] + ny, P[2] + nz], [Q[1] + ny, Q[2] + nz], [Q[1] - ny, Q[2] - nz], [P[1] - ny, P[2] - nz]];
};
// cubo (Ø2·R_CUBO) en un pivote, en el plano x ∈ [x0, x1]
// (0,1 mm más allá de cada cara: con las caras coplanarias el booleano fragmentaba la malla en cientos de miles de triángulos)
export const cubo = (p: CetcadAPI, body: string, P: V3, x0: number, x1: number, r = R_CUBO) =>
  p.cylinder({ x: r4((x0 + x1) / 2), y: r4(P[1]), z: r4(P[2]), r, h: r4(x1 - x0 + 0.2), axis: 'x', op: 'add', body });
export const agujeroX = (p: CetcadAPI, body: string, P: V3, x0: number, x1: number, d = D_AGUJERO) =>
  p.cylinder({ x: r4((x0 + x1) / 2), y: r4(P[1]), z: r4(P[2]), r: d / 2, h: r4(x1 - x0 + 2), axis: 'x', op: 'remove', body });
export const pasadorX = (p: CetcadAPI, body: string, P: V3, x0: number, x1: number, d = D_PASADOR) =>
  p.cylinder({ x: r4((x0 + x1) / 2), y: r4(P[1]), z: r4(P[2]), r: d / 2, h: r4(x1 - x0 + 0.2), axis: 'x', op: 'add', body });
// cilindro entre dos puntos cualesquiera (giro Rz·Rx alrededor de su centro)
export function cilindroEntre(p: CetcadAPI, a: V3, b: V3, r: number, o: { op?: 'new' | 'add' | 'remove'; body?: string; color?: string; name?: string } = {}) {
  const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const h = Math.hypot(...d);
  const u = esc(1 / h, d);
  const rx = Math.acos(Math.max(-1, Math.min(1, u[2]))) / D;
  const rz = Math.abs(u[0]) + Math.abs(u[1]) < 1e-9 ? 0 : Math.atan2(u[0], -u[1]) / D;
  const c = esc(0.5, suma(a, b));
  return p.cylinder({ x: r4(c[0]), y: r4(c[1]), z: r4(c[2] - h / 2), r, h: r4(h), rx: r4(rx), rz: r4(rz), op: o.op ?? 'new', body: o.body, color: o.color, name: o.name });
}
export const pasoSinGeometria = (title: string, narration: string, show: 'model' | 'sim' = 'model'): ExampleStep => ({ title, narration, show, run: () => {} });
export const soloCatalogo = (ids: string[]) => ids.filter((id) => !!findCatalogPart(id));
const at = (p: V3): At => ({ x: r4(p[0]), y: r4(p[1]), z: r4(p[2]) });

// ---------- juntas ----------
export const fijo = (cad: CetcadAPI, padre: string, hijo: string): string => {
  cad.joint({ type: 'rigid', parent: padre, child: hijo, origin: [0, 0, 0], axis: 'z', name: TC('Fijo', 'Fixed') });
  return hijo;
};
export interface Osc { amplitude: number; freq: number; phase: number }
export const revolucion = (cad: CetcadAPI, padre: string, hijo: string, origen: V3, eje: 'x' | 'y' | 'z', name: string, o: Partial<Osc> & { value?: number } = {}): string =>
  cad.joint({ type: 'revolute', parent: padre, child: hijo, origin: [r4(origen[0]), r4(origen[1]), r4(origen[2])], axis: eje, name, value: o.value, ...(o.amplitude !== undefined ? { amplitude: o.amplitude, freq: o.freq ?? 1, phase: ((o.phase ?? 0) % 360 + 360) % 360 } : {}) });

// ---------- inserción compacta ----------
// Cada componente embeba una copia completa de su documento de pieza, incluida la tabla de materiales por defecto
// (~9 KB): con 150 componentes el quirófano superaba el máximo de 1500 KB. `compactar` deja solo los materiales que
// usan los cuerpos de la pieza; `insertar` y `piezaCatalogo` son insertComponent / catalog.insert con esa compactación.
export function compactar<T extends Doc>(doc: T): T {
  const usados = new Set((doc.bodies ?? []).map((b) => b.materialId));
  const mats = (doc.materials ?? []) as { id: string }[];
  if (usados.size && mats.length > usados.size) doc.materials = mats.filter((m) => usados.has(m.id)) as typeof doc.materials;
  return doc;
}
export const insertar = (cad: CetcadAPI, o: Parameters<CetcadAPI['insertComponent']>[0]): string => cad.insertComponent({ ...o, part: compactar(o.part) });
export function piezaCatalogo(cad: CetcadAPI, id: string, o: At & { name?: string; group?: string; grounded?: boolean }): string {
  const parte = cad.catalog.get(id), pdoc = cad.catalog.doc(id);
  if (!parte || !pdoc) return cad.catalog.insert(id, o).componentId; // deja la nota «no existe» de la API
  const copia = compactar(JSON.parse(JSON.stringify(pdoc)) as Doc); // (no se toca el documento de la caché del catálogo)
  return cad.insertComponent({ name: o.name ?? parte.name, part: copia, at: { x: o.x, y: o.y, z: o.z, rx: o.rx, ry: o.ry, rz: o.rz }, grounded: o.grounded, group: o.group, catalogId: id, catalogParams: {} });
}

// ---------- piezas de catálogo del brazo ----------
// Se insertan con piezaCatalogo (origen y eje según la ficha de cada parte) y se unen al padre con una junta fija.
export function pieza(cad: CetcadAPI, id: string, o: At & { name?: string; group: string; parent?: string }): string {
  const comp = piezaCatalogo(cad, id, { x: r4(o.x ?? 0), y: r4(o.y ?? 0), z: r4(o.z ?? 0), rx: o.rx, ry: o.ry, rz: o.rz, name: o.name, group: o.group });
  if (o.parent && comp) fijo(cad, o.parent, comp);
  return comp;
}
// Carril MGN12: la parte de catálogo `guia-mgn12h-300` trae el raíl y el patín en una sola pieza rígida (patín fijo en
// el centro del raíl), y aquí el patín va en el carro de inserción, que se desliza ±40 mm; por eso el raíl se modela
// como pieza propia (8 × 12 × 300, mismo nombre) y el patín dentro de docCarro. La parte sí figura en `parts` (BOM).
type Env = { es: string; en: string; cil?: { d: number; h: number }; caja?: { w: number; d: number; h: number }; color: string; mat: string; extra?: (p: CetcadAPI, body: string) => void };
export const ENVOLVENTES: Record<string, Env> = {
  'guia-mgn12h-300': { es: 'Guía lineal MGN12 300 mm', en: 'MGN12 linear rail 300 mm', caja: { w: 8, d: 12, h: 300 }, color: '#b9bdc4', mat: 'steel' },
};
const cacheEnv = new Map<string, Doc>();
export function docEnvolvente(cad: CetcadAPI, id: string): Doc {
  const e = ENVOLVENTES[id];
  if (!e) throw new Error(`envolvente desconocida: ${id}`);
  const hit = cacheEnv.get(id);
  if (hit) return hit;
  const doc = cad.buildPart(TC(e.es, e.en), (p) => {
    const b = e.cil ? p.cylinder({ z: 0, r: e.cil.d / 2, h: e.cil.h, color: e.color, name: TC(e.es, e.en) }) : p.box({ z: 0, w: e.caja!.w, d: e.caja!.d, h: e.caja!.h, color: e.color, name: TC(e.es, e.en) });
    p.setMaterial(b.bodyId, e.mat);
    e.extra?.(p, b.bodyId);
  });
  cacheEnv.set(id, doc);
  return doc;
}
export function envolvente(cad: CetcadAPI, id: string, o: At & { name?: string; group: string; parent?: string }): string {
  const e = ENVOLVENTES[id];
  const comp = insertar(cad, { name: o.name ?? TC(e.es, e.en), part: docEnvolvente(cad, id), at: { x: r4(o.x ?? 0), y: r4(o.y ?? 0), z: r4(o.z ?? 0), rx: o.rx, ry: o.ry, rz: o.rz }, group: o.group });
  if (o.parent) fijo(cad, o.parent, comp);
  return comp;
}

// =====================================================================================================
// INSTRUMENTO Ø8 × 350
// =====================================================================================================
export type TipoInstrumento = 'pinza' | 'portaagujas' | 'tijera';
export interface OpcInstrumento { nombre: string; grupo: string; tipo: TipoInstrumento; padre?: string; at?: At; anim?: boolean; faseAnim?: number; subgrupos?: boolean }
export interface InstrumentoIds { raiz: string; interfaz: string; tubo: string; muneca: string; horquilla: string; mordazas: string[]; tendones: string[] }
export const FASES_INSTRUMENTO = ['carcasa', 'interfaz', 'tubo', 'muneca', 'horquilla', 'mordazas', 'tendones'] as const;
export type FaseInstrumento = (typeof FASES_INSTRUMENTO)[number];
export interface EstadoInstrumento { o: OpcInstrumento; ids: Partial<InstrumentoIds> & { mordazas: string[]; tendones: string[] } }
export const nuevoInstrumento = (o: OpcInstrumento): EstadoInstrumento => ({ o, ids: { mordazas: [], tendones: [] } });
const NOMBRES_TIPO: Record<TipoInstrumento, [string, string]> = { pinza: ['Pinza de agarre', 'Grasper'], portaagujas: ['Portaagujas', 'Needle driver'], tijera: ['Tijera curva', 'Curved scissors'] };
export const nombreTipo = (t: TipoInstrumento) => TC(NOMBRES_TIPO[t][0], NOMBRES_TIPO[t][1]);

// carcasa: copa Ø80 × 60 con ventana lateral, tres lengüetas de bayoneta y cuatro tambores Ø10
export function docCarcasa(cad: CetcadAPI, nombre: string, conTambores = true, h = H_CARCASA): Doc {
  return cad.buildPart(nombre, (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TC('Planta de la carcasa', 'Housing plan'));
    circuloCotado(s, 0, 0, D_CARCASA / 2, 48, 48);
    for (const [x, y] of POS_DISCOS) { s.point(x, y); s.circle(x, y, D_TAMBOR / 2, { construction: true }); }
    s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: D_TAMBOR, labelX: 30, labelY: -30 });
    s.dimension({ type: 'horizontal', refs: [pt(s, POS_DISCOS[1][0], POS_DISCOS[1][1]), pt(s, POS_DISCOS[0][0], POS_DISCOS[0][1])], value: 36, labelX: 0, labelY: 30 });
    // (un solo cilindro de toda la altura vaciado por dentro: dos cilindros coaxiales del mismo radio unidos
    // dejan aristas abiertas en el CSG por sus teselaciones distintas)
    const c = p.extrude({ sketch: s.finish(), distance: h, color: '#d9dde3', name: TC('Carcasa', 'Housing') });
    p.setMaterial(c.bodyId, 'plastic');
    p.cylinder({ z: 4, r: D_CARCASA / 2 - 4, h: h - 8, op: 'remove', body: c.bodyId }); // cavidad (base y tapa de 4)
    p.cylinder({ z: h - 5, r: D_TUBO / 2 + 0.5, h: 6, op: 'remove', body: c.bodyId }); // paso del tubo (0,5 de holgura)
    p.box({ x: D_CARCASA / 2 - 6, y: 0, z: 10, w: 30, d: 48, h: h - 20, op: 'remove', body: c.bodyId }); // ventana didáctica
    for (const a of ANG_LENGUETAS) { // lengüetas de la bayoneta (r 40 → 43,5)
      p.box({ x: r4(41.25 * Math.cos(a * D)), y: r4(41.25 * Math.sin(a * D)), z: 2, w: 4.5, d: 9, h: 6, rz: a, op: 'add', body: c.bodyId });
    }
    if (conTambores) {
      let t: string | undefined;
      for (const [x, y] of POS_DISCOS) {
        const r = p.cylinder({ x, y, z: 6, r: D_TAMBOR / 2, h: 20, op: t ? 'add' : 'new', body: t, color: '#c9a84c', name: TC('Tambores Ø10 de los tendones', 'Ø10 tendon capstans') });
        t = t ?? r.bodyId;
        p.cylinder({ x, y, z: 2, r: 2, h: 28, op: 'add', body: t });
      }
      p.setMaterial(t!, 'brass');
    }
  });
}
// interfaz de cambio rápido: cuatro discos de arrastre Ø14 con engrane cuadrado 6 × 6 (bajo la cara z = 0)
export function docDiscos(cad: CetcadAPI): Doc {
  return cad.buildPart(TC('Discos de arrastre', 'Drive discs'), (p) => {
    const s = p.sketch('XY', -3.5, undefined, undefined, TC('Discos de arrastre', 'Drive discs'));
    for (const [x, y] of POS_DISCOS) { s.circle(x, y, 7); s.point(x, y); }
    s.dimension({ type: 'diameter', refs: [s.entities()[0].id], value: 14, labelX: 34, labelY: 30 });
    s.dimension({ type: 'horizontal', refs: [pt(s, POS_DISCOS[1][0], POS_DISCOS[1][1]), pt(s, POS_DISCOS[0][0], POS_DISCOS[0][1])], value: 36, labelX: 0, labelY: -30 });
    const d = p.extrude({ sketch: s.finish(), distance: 3, color: '#1e2a44', name: TC('Discos de arrastre', 'Drive discs') });
    p.setMaterial(d.bodyId, 'plastic');
    for (const [x, y] of POS_DISCOS) p.box({ x, y, z: -5.5, w: 6, d: 6, h: 2, op: 'add', body: d.bodyId }); // engrane cuadrado
  });
}
// tubo Ø8 × 0,5 con el rodillo de cabeceo y las dos orejas de los pasadores Ø1 en el extremo
export function docTubo(cad: CetcadAPI): Doc {
  // (la parte de catálogo `tubo-inox-8x0-5` es el tramo de 500 mm de suministro; aquí va cortado a 365 y lleva el rodillo
  // y las orejas de la muñeca soldados, por lo que se modela como pieza propia; la parte figura en `parts`)
  return cad.buildPart(TC('Tubo inox Ø8 × 0,5', 'Ø8 × 0.5 stainless tube'), (p) => {
    const s = p.sketch('XY', Z_TUBO0, undefined, undefined, TC('Sección del tubo', 'Tube section'));
    circuloCotado(s, 0, 0, D_TUBO / 2, 8, 8);
    s.circle(0, 0, D_TUBO / 2 - E_TUBO, { construction: true });
    s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: D_TUBO - 2 * E_TUBO, labelX: -8, labelY: -8 });
    const t = p.extrude({ sketch: s.finish(), distance: Z_TUBO1 - Z_TUBO0, color: '#c8ccd2', name: TC('Tubo inox Ø8 × 0,5', 'Ø8 × 0.5 stainless tube') });
    p.setMaterial(t.bodyId, 'steel');
    p.cylinder({ x: 0, y: 0, z: Z_TUBO0 - 1, r: D_TUBO / 2 - E_TUBO, h: Z_TUBO1 - Z_TUBO0 + 1, op: 'remove', body: t.bodyId }); // interior Ø7
    p.cylinder({ x: 0, y: 0, z: Z_TUBO1, r: 3, h: 5, axis: 'x', op: 'add', body: t.bodyId }); // rodillo de cabeceo (eje X)
    for (const sx of [-1, 1]) p.box({ x: sx * 3.75, y: 0, z: Z_TUBO1 - 4, w: 0.5, d: 4, h: 14, op: 'add', body: t.bodyId }); // orejas (|x| 3,5…4: 0,5 al rodillo superior del eslabón)
    p.cylinder({ x: 0, y: 0, z: Z_PITCH + 3.25, r: 1, h: 10, axis: 'x', op: 'remove', body: t.bodyId }); // agujeros Ø2 de los pasadores
  });
}
// eslabón de cabeceo: rodillo inferior (eje X), cuerpo, rodillo superior (eje Y), orejas y pasador Ø1
export function docMuneca(cad: CetcadAPI): Doc {
  return cad.buildPart(TC('Eslabón de cabeceo', 'Pitch link'), (p) => {
    const zc = Z_PITCH + 3.25; // centro del rodillo inferior (contacto en Z_PITCH, 0,5 de holgura al rodillo del tubo)
    const m = p.cylinder({ x: 0, y: 0, z: zc, r: 3, h: 5, axis: 'x', color: '#8fa3b8', name: TC('Eslabón de cabeceo', 'Pitch link') });
    p.setMaterial(m.bodyId, 'steel');
    p.box({ x: 0, y: 0, z: zc, w: 5, d: 6, h: 4.5, op: 'add', body: m.bodyId });
    p.cylinder({ x: 0, y: 0, z: zc + 4.5, r: 3, h: 5, axis: 'y', op: 'add', body: m.bodyId }); // rodillo superior (eje Y), cima en Z_YAW − 0,25
    for (const sy of [-1, 1]) p.box({ x: 0, y: sy * 3.5, z: zc + 1.5, w: 4, d: 1, h: 10, op: 'add', body: m.bodyId }); // orejas de la guiñada
    p.cylinder({ x: 0, y: 0, z: Z_YAW + 3.25, r: 1, h: 10, axis: 'y', op: 'remove', body: m.bodyId }); // agujeros Ø2
    const pin = p.cylinder({ x: 0, y: 0, z: zc, r: 0.5, h: 8.4, axis: 'x', color: '#e0e0e0', name: TC('Pasador Ø1 de cabeceo', 'Ø1 pitch pin') });
    p.setMaterial(pin.bodyId, 'steel');
  });
}
// horquilla de guiñada: rodillo (eje Y), cuerpo, dos carrillos y el eje Ø1,5 de las mordazas
export function docHorquilla(cad: CetcadAPI): Doc {
  return cad.buildPart(TC('Horquilla de guiñada', 'Yaw clevis'), (p) => {
    const zc = Z_YAW + 3.25;
    const h = p.cylinder({ x: 0, y: 0, z: zc, r: 3, h: 5, axis: 'y', color: '#8fa3b8', name: TC('Horquilla de guiñada', 'Yaw clevis') });
    p.setMaterial(h.bodyId, 'steel');
    p.box({ x: 0, y: 0, z: zc, w: 6, d: 5, h: 2.5, op: 'add', body: h.bodyId });
    for (const sy of [-1, 1]) p.box({ x: 0, y: sy * 3, z: zc + 1.5, w: 6, d: 1, h: 7, op: 'add', body: h.bodyId }); // carrillos
    const pin = p.cylinder({ x: 0, y: 0, z: zc, r: 0.5, h: 8.4, axis: 'y', color: '#e0e0e0', name: TC('Pasador Ø1 de guiñada', 'Ø1 yaw pin') });
    p.setMaterial(pin.bodyId, 'steel');
    const eje = p.cylinder({ x: 0, y: 0, z: Z_MORDAZA, r: 0.75, h: 7, axis: 'y', color: '#e0e0e0', name: TC('Eje Ø1,5 de las mordazas', 'Ø1.5 jaw axle') });
    p.setMaterial(eje.bodyId, 'steel');
  });
}
// mordaza: cubo con agujero Ø2,5 sobre el eje y hoja hacia +Z; lado +1 (y > 0) o −1
export function docMordaza(cad: CetcadAPI, tipo: TipoInstrumento, lado: 1 | -1): Doc {
  const dims = { pinza: { ancho: 4, largo: 19 }, portaagujas: { ancho: 5, largo: 15 }, tijera: { ancho: 2.6, largo: 17 } }[tipo];
  const nombre = lado > 0 ? TC('Mordaza derecha', 'Right jaw') : TC('Mordaza izquierda', 'Left jaw');
  return cad.buildPart(nombre, (p) => {
    const y = lado * 1.125; // y ∈ ±[0,25; 2]
    const m = p.cylinder({ x: 0, y, z: Z_MORDAZA, r: 2.5, h: 1.75, axis: 'y', color: lado > 0 ? '#7f8c9a' : '#6a7684', name: nombre });
    p.setMaterial(m.bodyId, 'steel');
    p.box({ x: 0, y, z: Z_MORDAZA, w: dims.ancho, d: 1.75, h: dims.largo, op: 'add', body: m.bodyId });
    if (tipo === 'pinza') for (let k = 0; k < 4; k++) p.box({ x: 0, y: y - lado * 0.875, z: Z_MORDAZA + 6 + 3 * k, w: dims.ancho + 0.2, d: 0.6, h: 1, op: 'remove', body: m.bodyId }); // dentado
    p.cylinder({ x: 0, y, z: Z_MORDAZA, r: 1.25, h: 2.5, axis: 'y', op: 'remove', body: m.bodyId });
  });
}
// tendón k: hilo de nitinol Ø0,3 desde el tambor (±23,65; ±18) hasta z = 405 por el interior del tubo, con vaina PTFE
export function docTendon(cad: CetcadAPI, k: number): Doc {
  const [sx, sy] = [Math.sign(POS_DISCOS[k][0]), Math.sign(POS_DISCOS[k][1])];
  const nombre = TC(`Tendón ${k + 1} de nitinol Ø0,3 con vaina PTFE`, `Nitinol Ø0.3 tendon ${k + 1} with PTFE sheath`);
  // (la parte de catálogo `nitinol-hilo-0-3` es la bobina de 1 m; el tendón es el alambre cortado y tendido a lo largo
  // del instrumento, así que se modela como pieza propia; la parte figura en `parts`)
  return cad.buildPart(nombre, (p) => {
    const P0: V3 = [sx * (18 + D_TAMBOR / 2 + 0.65), sy * 18, 26];
    const P1: V3 = [P0[0], P0[1], 32];
    const P2: V3 = [sx * R_TENDON * Math.SQRT1_2, sy * R_TENDON * Math.SQRT1_2, Z_TUBO0 - 0.5];
    const P3: V3 = [P2[0], P2[1], Z_TUBO1 - 5];
    const w = p.cylinder({ x: P0[0], y: P0[1], z: P0[2], r: D_TENDON / 2, h: P1[2] - P0[2], color: '#9fb4c7', name: TC('Hilo de nitinol Ø0,3', 'Nitinol Ø0.3 wire') });
    p.setMaterial(w.bodyId, 'steel');
    cilindroEntre(p, P1, P2, D_TENDON / 2, { op: 'add', body: w.bodyId });
    p.cylinder({ x: P3[0], y: P3[1], z: P2[2], r: D_TENDON / 2, h: P3[2] - P2[2], op: 'add', body: w.bodyId });
    const v = p.cylinder({ x: P3[0], y: P3[1], z: Z_TUBO0 + 1, r: D_VAINA / 2, h: Z_TUBO1 - 7 - Z_TUBO0, color: '#f2f2f2', name: TC('Vaina PTFE', 'PTFE sheath') });
    p.cylinder({ x: P3[0], y: P3[1], z: Z_TUBO0, r: 0.25, h: Z_TUBO1 - 5 - Z_TUBO0, op: 'remove', body: v.bodyId });
    p.setMaterial(v.bodyId, 'plastic');
  });
}

export function faseInstrumento(cad: CetcadAPI, ctx: Ctx, est: EstadoInstrumento, fase: FaseInstrumento): void {
  void ctx;
  const { o, ids } = est;
  const g = (sub: string, en: string) => (o.subgrupos ? `${o.grupo}/${TC(sub, en)}` : o.grupo);
  const osc = (amp: number, freq: number, value = 0, fase0 = 0): Partial<Osc> & { value?: number } => (o.anim ? { amplitude: amp, freq, phase: (o.faseAnim ?? 0) + fase0, value } : { value });
  switch (fase) {
    case 'carcasa': {
      ids.raiz = insertar(cad, { name: TC('Carcasa del instrumento', 'Instrument housing'), part: docCarcasa(cad, o.nombre), at: o.at ?? {}, group: g('Carcasa', 'Housing'), grounded: !o.padre });
      if (o.padre) fijo(cad, o.padre, ids.raiz);
      break;
    }
    case 'interfaz':
      ids.interfaz = fijo(cad, ids.raiz!, insertar(cad, { name: TC('Discos de arrastre', 'Drive discs'), part: docDiscos(cad), group: g('Carcasa', 'Housing') }));
      break;
    case 'tubo':
      ids.tubo = fijo(cad, ids.raiz!, insertar(cad, { name: TC('Tubo inox Ø8 × 0,5', 'Ø8 × 0.5 stainless tube'), part: docTubo(cad), group: g('Tubo', 'Tube') }));
      break;
    case 'muneca':
      ids.muneca = insertar(cad, { name: TC('Eslabón de cabeceo', 'Pitch link'), part: docMuneca(cad), group: g('Muñeca', 'Wrist') });
      revolucion(cad, ids.raiz!, ids.muneca, [0, 0, Z_PITCH], 'x', TC('Cabeceo de la muñeca', 'Wrist pitch'), osc(AMPL_INSTR.pitch, 0.3));
      break;
    case 'horquilla':
      ids.horquilla = insertar(cad, { name: TC('Horquilla de guiñada', 'Yaw clevis'), part: docHorquilla(cad), group: g('Muñeca', 'Wrist') });
      revolucion(cad, ids.muneca!, ids.horquilla, [0, 0, Z_YAW], 'y', TC('Guiñada de la muñeca', 'Wrist yaw'), osc(AMPL_INSTR.yaw, 0.2));
      break;
    case 'mordazas':
      for (const lado of [1, -1] as const) {
        const id = insertar(cad, { name: `${nombreTipo(o.tipo)} · ${lado > 0 ? TC('Mordaza derecha', 'Right jaw') : TC('Mordaza izquierda', 'Left jaw')}`, part: docMordaza(cad, o.tipo, lado), group: g('Muñeca', 'Wrist') });
        // apertura 0–60°: cada mordaza gira ±30° alrededor de Y (la derecha hacia +X); valor medio 30°
        revolucion(cad, ids.horquilla!, id, [0, 0, Z_MORDAZA], 'y', lado > 0 ? TC('Apertura de la mordaza derecha', 'Right jaw opening') : TC('Apertura de la mordaza izquierda', 'Left jaw opening'), osc(lado * AMPL_INSTR.apertura / 2, 0.5, lado * AMPL_INSTR.apertura / 2));
        ids.mordazas.push(id);
      }
      break;
    case 'tendones':
      for (let k = 0; k < 4; k++) ids.tendones.push(fijo(cad, ids.raiz!, insertar(cad, { name: TC(`Tendón ${k + 1} de nitinol Ø0,3 con vaina PTFE`, `Nitinol Ø0.3 tendon ${k + 1} with PTFE sheath`), part: docTendon(cad, k), group: g('Tendones', 'Tendons') })));
      break;
  }
}
export function construirInstrumento(cad: CetcadAPI, ctx: Ctx, o: OpcInstrumento): InstrumentoIds {
  const est = nuevoInstrumento(o);
  for (const f of FASES_INSTRUMENTO) faseInstrumento(cad, ctx, est, f);
  return est.ids as InstrumentoIds;
}

// =====================================================================================================
// ENDOSCOPIO ESTÉREO Ø10 × 350
// =====================================================================================================
export function construirEndoscopio(cad: CetcadAPI, ctx: Ctx, o: { nombre: string; grupo: string; padre?: string; at?: At }): string {
  void ctx;
  const doc = cad.buildPart(o.nombre, (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TC('Planta de la carcasa', 'Housing plan'));
    circuloCotado(s, 0, 0, D_CARCASA / 2, 48, 48);
    const c = p.extrude({ sketch: s.finish(), distance: 40, color: '#d9dde3', name: TC('Carcasa del endoscopio', 'Endoscope housing') });
    p.setMaterial(c.bodyId, 'plastic');
    for (const a of ANG_LENGUETAS) p.box({ x: r4(41.25 * Math.cos(a * D)), y: r4(41.25 * Math.sin(a * D)), z: 2, w: 4.5, d: 9, h: 6, rz: a, op: 'add', body: c.bodyId });
    const s2 = p.sketch('XY', 40, undefined, undefined, TC('Sección del endoscopio', 'Endoscope section'));
    circuloCotado(s2, 0, 0, 5, 10, 10);
    const t = p.extrude({ sketch: s2.finish(), distance: 350, color: '#c8ccd2', name: TC('Tubo Ø10 del endoscopio', 'Ø10 endoscope tube') });
    p.setMaterial(t.bodyId, 'steel');
    // dos objetivos Ø3 (base estéreo 5,2 mm) y dos LED Ø1,5 en la punta; dos sensores OV9281 (dado 3,9 mm) detrás
    let lente: string | undefined;
    for (const sx of [-1, 1]) {
      const l = p.cylinder({ x: sx * 2.6, y: 0, z: 390, r: 1.5, h: 0.5, op: lente ? 'add' : 'new', body: lente, color: '#1a2a40', name: TC('Objetivos estéreo Ø3', 'Ø3 stereo lenses') });
      lente = lente ?? l.bodyId;
    }
    p.setMaterial(lente!, 'glass');
    let led: string | undefined;
    for (const sy of [-1, 1]) {
      const l = p.cylinder({ x: 0, y: sy * 3.2, z: 390, r: 0.75, h: 0.3, op: led ? 'add' : 'new', body: led, color: '#fff3b0', name: TC('LED de iluminación', 'Illumination LEDs') });
      led = led ?? l.bodyId;
    }
    p.setMaterial(led!, 'plastic');
  });
  const id = insertar(cad, { name: o.nombre, part: doc, at: o.at ?? {}, group: o.grupo, grounded: !o.padre });
  if (o.padre) fijo(cad, o.padre, id);
  return id;
}

// =====================================================================================================
// BRAZO CON RCM
// =====================================================================================================
export interface OpcBrazo { nombre: string; at: At; grupo: string; conInstrumento: boolean; faseAnim: number; columna?: boolean; tipo?: TipoInstrumento }
export interface BrazoIds { raiz: string; hombro: string; brazoSup: string; tiranteSup: string; brazoInf: string; tiranteInf: string; guia: string; carro: string; adaptador: string; instrumento: string; rcm: V3 }
export const FASES_BRAZO = ['base', 'hombro', 'paralelogramo1', 'paralelogramo2', 'guia', 'carro', 'adaptador', 'instrumento'] as const;
export type FaseBrazo = (typeof FASES_BRAZO)[number];
export interface EstadoBrazo { o: OpcBrazo; ids: Partial<BrazoIds> }
export const nuevoBrazo = (o: OpcBrazo): EstadoBrazo => ({ o, ids: { rcm: P_RCM } });
export const G_BASE = 'Base', G_HOMBRO = 'Hombro', G_PAR = 'Paralelogramo', G_PAR_SUP = 'Paralelogramo/Brazo superior', G_PAR_INF = 'Paralelogramo/Brazo inferior', G_CARRO = 'Carro', G_INSTR = 'Instrumento';
TC(G_BASE, 'Base'); TC(G_HOMBRO, 'Shoulder'); TC(G_PAR, 'Parallelogram'); TC('Brazo superior', 'Upper arm'); TC('Brazo inferior', 'Lower arm'); TC(G_CARRO, 'Carriage'); TC(G_INSTR, 'Instrument');

// base: placa de suelo, columna 100 × 100 y viga en voladizo hasta el eje de guiñada
export function docBase(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TC('Planta de la placa de suelo', 'Floor plate plan'));
    rectCotado(s, -250, Y_COLUMNA - 250, 250, Y_COLUMNA + 250);
    const b = p.extrude({ sketch: s.finish(), distance: 20, color: '#5b6069', name: nombre });
    p.setMaterial(b.bodyId, 'steel');
    placaYZ(p, -50, 50, [[Y_COLUMNA - 50, 19], [Y_COLUMNA + 50, 19], [Y_COLUMNA + 50, Z_VIGA + 80], [-50, Z_VIGA + 80], [-50, Z_VIGA], [Y_COLUMNA - 50, Z_VIGA]], { sketch: TC('Alzado de la columna y la viga', 'Column and beam elevation'), name: nombre, color: '#5b6069', cotas: [[0, 1], [1, 2], [4, 3]], op: 'add', body: b.bodyId });
  });
}
// hombro: cubo de salida del motor de guiñada, placa en x ∈ X_HOMBRO con los pasadores O y O'
export function docHombro(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const h = p.cylinder({ x: 0, y: 0, z: Z_CUBO - 8, r: 30, h: 8, color: '#8a8f99', name: nombre }); // cubo atornillado a la brida Ø48 del reductor
    p.setMaterial(h.bodyId, 'aluminum');
    p.box({ x: -2, y: 0, z: Z_CUBO - 16.5, w: 64, d: 44, h: 9.5, op: 'add', body: h.bodyId }); // solapa 1 mm con el cubo
    placaYZ(p, X_HOMBRO[0], X_HOMBRO[1], [[-22, Z_CUBO - 8], [22, Z_CUBO - 8], [P_O2[1] + 26, P_O2[2] - 20], [-22, P_O2[2] - 20]], { sketch: TC('Perfil del hombro', 'Shoulder profile'), name: nombre, color: '#8a8f99', cotas: [[0, 1], [0, 3]], op: 'add', body: h.bodyId });
    pasadorX(p, h.bodyId, P_O, X_HOMBRO[1], X_SUP[1]); // eje de salida del reductor de cabeceo
    pasadorX(p, h.bodyId, P_O2, X_HOMBRO[1], X_SUP[1]);
  });
}
// barra con cubos en sus pivotes (y agujeros o pasadores hacia +X / −X)
function docBarra(cad: CetcadAPI, o: { nombre: string; sketch: string; x: [number, number]; tramos: [V3, V3][]; pivotes: V3[]; agujeros: V3[]; pasadores: { P: V3; x0: number; x1: number }[]; color: string }): Doc {
  return cad.buildPart(o.nombre, (p) => {
    let body: string | undefined;
    o.tramos.forEach(([P, Q], i) => {
      const f = placaYZ(p, o.x[0], o.x[1], rectBarra(P, Q, ANCHO_BARRA), { sketch: i === 0 ? o.sketch : `${o.sketch} ${i + 1}`, name: o.nombre, color: o.color, cotas: [[0, 1]], op: body ? 'add' : 'new', body });
      body = body ?? f.bodyId;
    });
    p.setMaterial(body!, 'aluminum');
    for (const P of o.pivotes) cubo(p, body!, P, o.x[0], o.x[1]);
    for (const P of o.agujeros) agujeroX(p, body!, P, o.x[0], o.x[1]);
    for (const q of o.pasadores) pasadorX(p, body!, q.P, q.x0, q.x1);
  });
}
// guía de inserción (marco local: origen B, +Z hacia la punta, X = X del brazo): placa, agujeros de los pivotes B y B'' y del eje del NEMA17
export function docGuia(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const pts: [number, number][] = [[-20, -260], [60, -260], [60, -210], [20, -210], [20, 70], [60, 70], [60, 110], [-20, 110]];
    const g = placaYZ(p, X_GUIA[0], X_GUIA[1], pts, { sketch: TC('Perfil de la guía de inserción', 'Insertion guide profile'), name: nombre, color: '#8a8f99', cotas: [[0, 7], [0, 1]] });
    p.setMaterial(g.bodyId, 'aluminum');
    agujeroX(p, g.bodyId, [0, 0, 0], X_GUIA[0], X_GUIA[1]); // pivote B (brazo inferior)
    agujeroX(p, g.bodyId, [0, 0, E_PAR2], X_GUIA[0], X_GUIA[1]); // pivote B'' (tirante inferior)
    agujeroX(p, g.bodyId, [0, 35, -235], X_GUIA[0], X_GUIA[1], 9); // extremo del eje Ø8 del NEMA17 (entra 5 mm en la placa)
  });
}
// poleas GT2 30T (Ø19) y correa de 6 mm en lazo entre z = −235 y z = 95 (lado +X del carro, x = X_CORREA)
function docPolea(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const b = p.cylinder({ x: X_CORREA, y: 0, z: 0, r: 9.5, h: 9.5, axis: 'x', color: '#9aa0a8', name: nombre });
    // agujero Ø8,5 para el eje Ø8 del NEMA17 (motriz) o del eje tensor (0,25 radial de holgura)
    p.cylinder({ x: X_CORREA, y: 0, z: 0, r: 4.25, h: 12, axis: 'x', op: 'remove', body: b.bodyId, name: nombre });
    p.setMaterial(b.bodyId, 'aluminum');
  });
}
function docCorrea(cad: CetcadAPI, nombre: string): Doc {
  // (la parte de catálogo `correa-gt2-6` es un lazo de 200 mm entre ejes con poleas 20T; aquí el lazo mide 330 mm entre
  // ejes con poleas 30T, así que la correa y las poleas se modelan como piezas propias; la parte figura en `parts`)
  return cad.buildPart(nombre, (p) => {
    // ri = radio de polea + 0,5 de holgura; primero los dos arcos (medios anillos) y después los ramales rectos
    const yC = 35, z0 = -235, z1 = 95, ri = 10, e = 1.4, w = 6, xc = X_CORREA;
    let body: string | undefined;
    for (const [z, lado] of [[z0, -1], [z1, 1]] as const) {
      const a = p.cylinder({ x: xc, y: yC, z, r: ri + e, h: w, axis: 'x', op: body ? 'add' : 'new', body, color: '#222222', name: nombre });
      body = body ?? a.bodyId;
      p.cylinder({ x: xc, y: yC, z, r: ri, h: w + 2, axis: 'x', op: 'remove', body });
      p.box({ x: xc, y: yC, z: lado > 0 ? z - 30 : z, w: w + 2, d: 2 * (ri + e) + 2, h: 30, op: 'remove', body }); // mitad interior del lazo
    }
    p.setMaterial(body!, 'plastic');
    p.box({ x: xc, y: yC - ri - e / 2, z: z0, w, d: e, h: z1 - z0, op: 'add', body });
    p.box({ x: xc, y: yC + ri + e / 2, z: z0, w, d: e, h: z1 - z0, op: 'add', body });
  });
}
// carro de inserción (marco de la guía): patín MGN12H, soporte en C, brida del motor de roll y mordaza de la correa
export function docCarro(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => { // patín MGN12H 45,4 × 27 × 13 (propio: ver ENVOLVENTES)
    const zc = -130;
    const patin = p.box({ x: X_PATIN, y: 0, z: zc - 22.7, w: 10, d: 27, h: 45.4, color: '#b9bdc4', name: TC('Patín MGN12H', 'MGN12H carriage block') });
    p.setMaterial(patin.bodyId, 'steel');
    p.box({ x: X_RAIL + 1, y: 0, z: zc - 23.7, w: 7, d: 13, h: 47.4, op: 'remove', body: patin.bodyId }); // hueco del carril (0,5 de holgura al carril)
    const xC = X_PATIN + 5; // cara +X del patín: ahí arranca la C del soporte
    const s = p.sketch('XY', zc - 22, undefined, undefined, TC('Planta del soporte del carro', 'Carriage bracket plan'));
    s.polyline([[xC, -45], [xC + 8, -45], [xC + 8, 13.5], [xC, 13.5], [xC, -25], [-25, -25], [-25, -45]], { closed: true });
    s.dimension({ type: 'horizontal', refs: [pt(s, -25, -45), pt(s, xC + 8, -45)], value: r4(xC + 8 + 25), labelX: 25, labelY: -57 });
    s.dimension({ type: 'vertical', refs: [pt(s, xC + 8, -45), pt(s, xC + 8, 13.5)], value: 58.5, labelX: xC + 20, labelY: -16 });
    const sop = p.extrude({ sketch: s.finish(), distance: 35.5, color: '#d8842b', name: nombre }); // z ∈ [−152; −116,5] (0,5 bajo el adaptador)
    p.setMaterial(sop.bodyId, 'plastic');
    // brida del motor de roll GM4108H (y −45…25): la base del estátor apoya 0,5 sobre ella (z −142); el PCB del encoder y
    // el chip cuelgan bajo la base en un paso Ø32 y los cables trifásicos (lado −X) salen por una muesca
    p.box({ x: 0, y: -10, z: Z_ROLL - 5.5, w: 50, d: 70, h: 5, op: 'add', body: sop.bodyId });
    p.cylinder({ z: Z_ROLL - 6, r: 16, h: 6, op: 'remove', body: sop.bodyId });
    p.box({ x: -26.75, y: 0, z: Z_ROLL - 6, w: 7.5, d: 7, h: 6, op: 'remove', body: sop.bodyId });
    p.box({ x: X_CORREA, y: 18.3, z: -135, w: 7, d: 9.6, h: 10, op: 'add', body: sop.bodyId }); // mordaza de la correa: del patín (y 13,5) y la C al ramal −Y (y 23,6)
  });
}
// adaptador estéril: plataforma Ø96 sobre el rotor del motor de roll con el anillo de bayoneta ranurado
export function docAdaptador(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const s = p.sketch('XY', Z_RAIZ_INSTR - 36, undefined, undefined, TC('Planta del adaptador estéril', 'Sterile adapter plan'));
    circuloCotado(s, 0, 0, 48, 56, 56);
    const a = p.extrude({ sketch: s.finish(), distance: 46, color: '#eef0f3', name: nombre }); // disco de 12,5 + anillo de bayoneta hasta z = −70
    p.setMaterial(a.bodyId, 'plastic');
    p.cylinder({ z: Z_RAIZ_INSTR - 23.5, r: 44, h: 36, op: 'remove', body: a.bodyId }); // interior del anillo (los GM2804 quedan a 1 mm)
    // asientos de los cuatro GM2804 (base Ø35 en z −108,5, 0,5 bajo la base): cajeado Ø37, paso Ø26 para el PCB del
    // encoder y el chip, y canal tangencial para los cables trifásicos (salen a +90° de la posición de cada motor)
    for (const [x, y] of POS_DISCOS) {
      p.cylinder({ x, y, z: Z_GM2804 - 0.5, r: 18.5, h: 6, op: 'remove', body: a.bodyId });
      p.cylinder({ x, y, z: Z_GM2804 - 3.1, r: 13, h: 3, op: 'remove', body: a.bodyId });
      const ang = Math.atan2(y, x) / D + 90;
      p.box({ x: r4(x + 11.75 * Math.cos(ang * D)), y: r4(y + 11.75 * Math.sin(ang * D)), z: Z_GM2804 - 4.3, w: 23.5, d: 6, h: 4, rz: r4(ang), op: 'remove', body: a.bodyId });
    }
    for (const ang of ANG_LENGUETAS) p.box({ x: r4(46 * Math.cos(ang * D)), y: r4(46 * Math.sin(ang * D)), z: Z_RAIZ_INSTR + 1.5, w: 6, d: 10, h: 7, rz: ang, op: 'remove', body: a.bodyId }); // ranuras de la bayoneta
  });
}
// fantoma y trocar (grupo 'Paciente')
export function construirPaciente(cad: CetcadAPI, o: { grupo: string; at?: At }): { fantoma: string; trocar: string } {
  const fantoma = cad.buildPart(TC('Fantoma', 'Phantom'), (p) => {
    const s = p.sketch('XY', Z_RCM - 15, undefined, undefined, TC('Planta del fantoma', 'Phantom plan'));
    rectCotado(s, -200, -150, 200, 150);
    s.circle(0, 0, 20, { construction: true });
    s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: 40, labelX: 30, labelY: -30 });
    const f = p.extrude({ sketch: s.finish(), distance: 15, color: '#e8c9a8', name: TC('Fantoma', 'Phantom') });
    p.setMaterial(f.bodyId, 'rubber');
    p.cylinder({ z: Z_RCM - 16, r: 20, h: 17, op: 'remove', body: f.bodyId }); // paso del trocar
  });
  const trocar = cad.buildPart(TC('Trocar Ø12', 'Ø12 trocar'), (p) => {
    const s = p.sketch('XY', -40, undefined, undefined, TC('Sección del trocar', 'Trocar section'));
    circuloCotado(s, 0, 0, 6, 12, 12);
    s.circle(0, 0, 4.5, { construction: true });
    s.dimension({ type: 'diameter', refs: [s.lastEntity()], value: 9, labelX: -12, labelY: -12 });
    const t = p.extrude({ sketch: s.finish(), distance: 80, color: '#4a6fa5', name: TC('Trocar Ø12', 'Ø12 trocar') });
    p.setMaterial(t.bodyId, 'plastic');
    p.cylinder({ z: -40, r: 10, h: 5, op: 'add', body: t.bodyId });
    p.cylinder({ z: -41, r: 4.5, h: 82, op: 'remove', body: t.bodyId });
  });
  const base = o.at ?? {};
  const fId = insertar(cad, { name: TC('Fantoma', 'Phantom'), part: fantoma, at: base, group: o.grupo, grounded: true });
  // el trocar va en el eje nominal del instrumento (+Z local → −U1), centrado en el RCM
  const tId = insertar(cad, { name: TC('Trocar Ø12', 'Ø12 trocar'), part: trocar, at: { ...base, z: (base.z ?? 0) + Z_RCM, rx: RX_GUIA }, group: o.grupo, grounded: true });
  return { fantoma: fId, trocar: tId };
}

export function faseBrazo(cad: CetcadAPI, ctx: Ctx, est: EstadoBrazo, fase: FaseBrazo): void {
  const { o, ids } = est;
  const g = (s: string) => (o.grupo ? `${o.grupo}/${s}` : s);
  const osc = (amp: number, freq: number, fase0 = 0): Osc => ({ amplitude: amp, freq, phase: o.faseAnim + fase0 });
  switch (fase) {
    case 'base': {
      const nombre = TC('Base del brazo (placa, columna y viga)', 'Arm base (plate, column and beam)');
      ids.raiz = insertar(cad, { name: nombre, part: o.columna === false ? docHombroViga(cad, o.nombre) : docBase(cad, o.nombre), at: o.at, group: g(G_BASE), grounded: true });
      // motor invertido (rx 180: rotor hacia abajo, PCB y cables entre la base y la viga) sobre la cara de entrada del reductor
      pieza(cad, 'gimbal-gm5208', { x: 0, y: 0, z: Z_MOTOR_YAW, rx: 180, group: g(G_BASE), parent: ids.raiz, name: TC('Motor gimbal GM5208 de guiñada', 'GM5208 yaw gimbal motor') });
      pieza(cad, 'reductor-cicloidal-20', { x: 0, y: 0, z: Z_RED_YAW, rx: 180, group: g(G_BASE), parent: ids.raiz, name: TC('Reductor cicloidal 20:1 de guiñada', 'Yaw 20:1 cycloidal reducer') });
      break;
    }
    case 'hombro':
      ids.hombro = insertar(cad, { name: TC('Hombro', 'Shoulder'), part: docHombro(cad, TC('Hombro', 'Shoulder')), group: g(G_HOMBRO) });
      revolucion(cad, ids.raiz!, ids.hombro, P_O, 'z', TC('Guiñada (eje vertical por el RCM)', 'Yaw (vertical axis through the RCM)'), osc(AMPL.yaw, FREC.yaw));
      // motor de cabeceo con su reductor cicloidal en el lado −X del hombro: eje de las partes (+Z) hacia +X (ry 90); la
      // brida de salida del reductor queda 0,5 de la placa del hombro (x −34,5) y el rotor del motor 0,5 de la cara de entrada
      pieza(cad, 'reductor-cicloidal-20', { x: X_HOMBRO[0] - 0.5 - 36, y: P_O[1], z: P_O[2], ry: 90, group: g(G_HOMBRO), parent: ids.hombro, name: TC('Reductor cicloidal 20:1 de cabeceo', 'Pitch 20:1 cycloidal reducer') });
      pieza(cad, 'gimbal-gm5208', { x: X_HOMBRO[0] - 0.5 - 36 - 25.5, y: P_O[1], z: P_O[2], ry: 90, group: g(G_HOMBRO), parent: ids.hombro, name: TC('Motor gimbal GM5208 de cabeceo', 'GM5208 pitch gimbal motor') });
      break;
    case 'paralelogramo1':
      ids.brazoSup = insertar(cad, { name: TC('Brazo superior', 'Upper arm'), part: docBarra(cad, { nombre: TC('Brazo superior', 'Upper arm'), sketch: TC('Perfil del brazo superior', 'Upper arm profile'), x: X_SUP, tramos: [[P_O, P_A]], pivotes: [P_O, P_A, P_A3], agujeros: [P_O], pasadores: [{ P: P_A, x0: X_SUP[0], x1: X_INF[1] }, { P: P_A3, x0: X_SUP[0], x1: X_INF[1] }], color: '#c9ced6' }), group: g(G_PAR_SUP) });
      revolucion(cad, ids.hombro!, ids.brazoSup, P_O, 'x', TC('Cabeceo (brazo superior)', 'Pitch (upper arm)'), osc(AMPL.pitch, FREC.pitch));
      ids.tiranteSup = insertar(cad, { name: TC('Tirante superior', 'Upper tie rod'), part: docBarra(cad, { nombre: TC('Tirante superior', 'Upper tie rod'), sketch: TC('Perfil del tirante superior', 'Upper tie rod profile'), x: X_SUP, tramos: [[P_O2, P_A2]], pivotes: [P_O2, P_A2], agujeros: [P_O2, P_A2], pasadores: [], color: '#aeb5bf' }), group: g(G_PAR_SUP) });
      revolucion(cad, ids.hombro!, ids.tiranteSup, P_O2, 'x', TC('Tirante superior (paralelo al brazo)', 'Upper tie rod (parallel to the arm)'), osc(AMPL.pitch, FREC.pitch));
      break;
    case 'paralelogramo2':
      ids.brazoInf = insertar(cad, { name: TC('Brazo inferior', 'Lower arm'), part: docBarra(cad, { nombre: TC('Brazo inferior', 'Lower arm'), sketch: TC('Perfil del brazo inferior', 'Lower arm profile'), x: X_INF, tramos: [[P_A, P_B], [P_A, P_A2]], pivotes: [P_A, P_A2, P_B], agujeros: [P_A, P_A2], pasadores: [{ P: P_B, x0: X_INF[0], x1: X_GUIA[1] }, { P: P_A2, x0: X_SUP[0], x1: X_INF[0] }], color: '#c9ced6' }), group: g(G_PAR_INF) });
      revolucion(cad, ids.brazoSup!, ids.brazoInf, P_A, 'x', TC('Codo (brazo inferior, siempre vertical)', 'Elbow (lower arm, always vertical)'), osc(AMPL.pitch, FREC.pitch, 180));
      // módulo AS5048A con su imán (z 3,6…6,1 de la parte) frente al extremo del pasador de A (x 32): chip hacia −X (ry −90)
      pieza(cad, 'encoder-as5048a', { x: X_INF[1] + 0.5 + 6.1, y: P_A[1], z: P_A[2], ry: -90, group: g(G_PAR_INF), parent: ids.brazoInf, name: TC('Encoder AS5048A del codo', 'Elbow AS5048A encoder') });
      ids.tiranteInf = insertar(cad, { name: TC('Tirante inferior', 'Lower tie rod'), part: docBarra(cad, { nombre: TC('Tirante inferior', 'Lower tie rod'), sketch: TC('Perfil del tirante inferior', 'Lower tie rod profile'), x: X_INF, tramos: [[P_A3, P_B3]], pivotes: [P_A3, P_B3], agujeros: [P_A3], pasadores: [{ P: P_B3, x0: X_INF[0], x1: X_GUIA[1] }], color: '#aeb5bf' }), group: g(G_PAR_INF) });
      revolucion(cad, ids.brazoSup!, ids.tiranteInf, P_A3, 'x', TC('Tirante inferior (paralelo al brazo inferior)', 'Lower tie rod (parallel to the lower arm)'), osc(AMPL.pitch, FREC.pitch, 180));
      break;
    case 'guia': {
      // marco de la guía: origen en B, +Z local hacia la punta del instrumento (−U1)
      ids.guia = insertar(cad, { name: TC('Guía de inserción', 'Insertion guide'), part: docGuia(cad, TC('Guía de inserción', 'Insertion guide')), at: { ...at(P_B), rx: RX_GUIA }, group: g(G_CARRO) });
      revolucion(cad, ids.brazoInf!, ids.guia, P_B, 'x', TC('Pivote B (guía, paralela al brazo superior)', 'Pivot B (guide, parallel to the upper arm)'), osc(AMPL.pitch, FREC.pitch));
      envolvente(cad, 'guia-mgn12h-300', { x: X_RAIL, y: 0, z: -215, group: g(G_CARRO), parent: ids.guia }); // carril 0,5 sobre la placa
      pieza(cad, 'encoder-as5048a', { x: X_GUIA[1] + 0.5 + 6.1, y: 0, z: E_PAR2, ry: -90, group: g(G_CARRO), parent: ids.guia, name: TC('Encoder AS5048A del pivote B″', 'Pivot B″ AS5048A encoder') });
      // NEMA17 + planetario en el lado +X del carro con el eje hacia −X (ry −90): el resalte Ø22 queda 0,75 de la polea
      // motriz y el eje Ø8 la atraviesa y entra en el agujero Ø9 de la placa de la guía
      pieza(cad, 'nema17-planetario-19', { x: X_CORREA + 4.75 + 0.75 + 2, y: 35, z: -235, ry: -90, group: g(G_CARRO), parent: ids.guia, name: TC('NEMA17 con planetario 19:1 (inserción)', 'NEMA17 with 19:1 planetary (insertion)') });
      fijo(cad, ids.guia, insertar(cad, { name: TC('Polea GT2 30T motriz', 'GT2 30T drive pulley'), part: docPolea(cad, TC('Polea GT2 30T motriz', 'GT2 30T drive pulley')), at: { x: 0, y: 35, z: -235 }, group: g(G_CARRO) }));
      fijo(cad, ids.guia, insertar(cad, { name: TC('Polea GT2 30T tensora', 'GT2 30T idler pulley'), part: docPolea(cad, TC('Polea GT2 30T tensora', 'GT2 30T idler pulley')), at: { x: 0, y: 35, z: 95 }, group: g(G_CARRO) }));
      fijo(cad, ids.guia, insertar(cad, { name: TC('Correa GT2 6 mm', 'GT2 6 mm belt'), part: docCorrea(cad, TC('Correa GT2 6 mm', 'GT2 6 mm belt')), group: g(G_CARRO) }));
      break;
    }
    case 'carro':
      ids.carro = insertar(cad, { name: TC('Carro de inserción', 'Insertion carriage'), part: docCarro(cad, TC('Carro de inserción', 'Insertion carriage')), group: g(G_CARRO) });
      cad.joint({ type: 'slider', parent: ids.guia!, child: ids.carro, origin: [0, 0, 0], axis: 'z', name: TC('Inserción (±40 mm)', 'Insertion (±40 mm)'), amplitude: AMPL.insercion, freq: FREC.insercion, phase: o.faseAnim });
      pieza(cad, 'gimbal-gm4108h', { x: 0, y: 0, z: Z_ROLL, rz: 180, group: g(G_CARRO), parent: ids.carro, name: TC('Motor gimbal GM4108H de roll', 'GM4108H roll gimbal motor') }); // cables hacia −X (muesca de la brida)
      break;
    case 'adaptador':
      ids.adaptador = insertar(cad, { name: TC('Adaptador estéril', 'Sterile adapter'), part: docAdaptador(cad, TC('Adaptador estéril', 'Sterile adapter')), group: g(G_CARRO) });
      revolucion(cad, ids.carro!, ids.adaptador, [0, 0, Z_RAIZ_INSTR - 32], 'z', TC('Roll del instrumento', 'Instrument roll'), osc(AMPL.roll, FREC.roll));
      // cuatro GM2804 en sus cajeados del adaptador, cables tangenciales (+90° respecto de la posición de cada motor)
      if (o.conInstrumento) for (const [x, y] of POS_DISCOS) pieza(cad, 'gimbal-gm2804', { x, y, z: Z_GM2804, rz: r4(Math.atan2(y, x) / D + 90), group: g(G_CARRO), parent: ids.adaptador, name: TC('Motor gimbal GM2804 de tendón', 'GM2804 tendon gimbal motor') });
      break;
    case 'instrumento':
      if (o.conInstrumento) ids.instrumento = construirInstrumento(cad, ctx, { nombre: nombreTipo(o.tipo ?? 'pinza'), grupo: g(G_INSTR), tipo: o.tipo ?? 'pinza', padre: ids.adaptador, at: { z: Z_RAIZ_INSTR }, anim: false }).raiz;
      else ids.instrumento = construirEndoscopio(cad, ctx, { nombre: TC('Endoscopio estéreo Ø10', 'Ø10 stereo endoscope'), grupo: g(G_INSTR), padre: ids.adaptador, at: { z: Z_RAIZ_INSTR } });
      break;
  }
}
// variante sin columna (para montar sobre otra estructura): solo la viga corta y el asiento del motor de guiñada
function docHombroViga(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const b = p.box({ x: 0, y: 50, z: Z_VIGA, w: 100, d: 200, h: 80, color: '#5b6069', name: nombre });
    p.setMaterial(b.bodyId, 'steel');
  });
}
export function construirBrazo(cad: CetcadAPI, ctx: Ctx, o: OpcBrazo): BrazoIds {
  const est = nuevoBrazo(o);
  for (const f of FASES_BRAZO) faseBrazo(cad, ctx, est, f);
  return est.ids as BrazoIds;
}

// ---------- cinemática del brazo (la misma del árbol de juntas) para comprobar el RCM ----------
// Devuelve, para los valores (°, mm) de las juntas, el punto de la cara de cambio rápido y la dirección del eje
// del instrumento en el marco del brazo. Cadena: guiñada Z en O · cabeceo X en O (brazo superior) · −cabeceo en A ·
// +cabeceo en B · marco de la guía Rx(145°) · inserción en +Z local.
export function ejeInstrumento(q: { yaw: number; pitch: number; ins: number }): { p: V3; d: V3 } {
  const rotX = (a: number, v: V3): V3 => { const c = Math.cos(a * D), s = Math.sin(a * D); return [v[0], c * v[1] - s * v[2], s * v[1] + c * v[2]]; };
  const rotZ = (a: number, v: V3): V3 => { const c = Math.cos(a * D), s = Math.sin(a * D); return [c * v[0] - s * v[1], s * v[0] + c * v[1], v[2]]; };
  const resta = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  // posición de B: O + Rot(θ)·d1 − L2·ẑ (el brazo inferior sigue vertical); la guía gira θ alrededor de B
  const A = suma(P_O, rotX(q.pitch, resta(P_A, P_O)));
  const B = suma(A, [0, 0, -L_PAR]);
  const dirEje = rotX(q.pitch, esc(-1, U1)); // +Z local de la guía
  const p = suma(B, esc(Z_RAIZ_INSTR + q.ins, dirEje));
  return { p: rotZ(q.yaw, p), d: rotZ(q.yaw, dirEje) };
}
// valores de las juntas en el instante t con los accionamientos senoidales del brazo (fase 0)
export const juntasEn = (t: number, fase = 0) => ({
  yaw: AMPL.yaw * Math.sin(2 * Math.PI * FREC.yaw * t + fase * D),
  pitch: AMPL.pitch * Math.sin(2 * Math.PI * FREC.pitch * t + fase * D),
  ins: AMPL.insercion * Math.sin(2 * Math.PI * FREC.insercion * t + fase * D),
});
// distancia del eje del instrumento al RCM (mm) y posición de la punta (a 452 mm de la cara de cambio rápido)
export function errorRcm(q: { yaw: number; pitch: number; ins: number }): { dist: number; punta: V3 } {
  const { p, d } = ejeInstrumento(q);
  const v: V3 = [P_RCM[0] - p[0], P_RCM[1] - p[1], P_RCM[2] - p[2]];
  const k = v[0] * d[0] + v[1] * d[1] + v[2] * d[2];
  const perp: V3 = [v[0] - k * d[0], v[1] - k * d[1], v[2] - k * d[2]];
  return { dist: Math.hypot(...perp), punta: suma(p, esc(452, d)) };
}
