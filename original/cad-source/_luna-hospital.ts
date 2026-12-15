// Microhospital lunar ASAC 2026 (Macizo Malapert): constructores compartidos del interior del domo hospital de 12 m y
// del quirófano lunar con el robot CET-QUIR. Los archivos que empiezan por «_» no entran en los índices (gen-indexes).
// Frente −Y, arriba +Z, z = 0 en el suelo del domo (explanada), mm. El centro del domo está en el origen y la esclusa
// de vehículos sale por +X.
//
// Firmas (todas devuelven ids de componentes; `ctx` es el contexto del ejemplo):
//   construirDomoProvisional(cad, { grupo, mitad }): { membrana, cubierta, suelo, anillo } — membrana inflable
//     (casquete de 12 m, pared 60 mm), casco de la cubierta de bloques (1,2 m) y losa; con `mitad` se corta la mitad
//     y < 0 para ver el interior (corte didáctico). Sustituible por construirDomo del helper común (_luna-comun).
//   construirEsclusa(cad, { grupo }): { tubo, puertaInt, puertaExt, jInt, jExt } — túnel Ø3,2 m de 6,8 m con dos
//     compuertas deslizantes (juntas slider, 0 → 2600 mm) y anillo de descontaminación (CO2 y UV).
//   construirBahiaAmbulancia(cad, { grupo }): string — plataforma exterior con el rover ambulancia (6 ruedas).
//   construirZonas(cad, { grupo }): Record<string, string> — triage/reanimación (camilla, ecógrafo POCUS, monitor),
//     laboratorio, cuarentena, UCI (2 camas), almacén y rehabilitación (exoesqueleto, cinta) e iluminación circadiana.
//   construirQuirofanoLunar(cad, ctx, { grupo, grupoPaciente }): QuirofanoIds — mesa, maniquí con fantoma y tres
//     trocares (construirPaciente del helper quirúrgico) y el carro de brazos con sus soportes.
//   construirBrazosEnCarro(cad, ctx, { grupo, grupoBrazos }): CargaIds — carro de transporte de 6 ruedas con las tres
//     cunas y los tres brazos CET-QUIR (construirBrazo) sin anclar, cada uno con su junta libre para la secuencia.
//   pistasTeleoperacion(cad, brazos, t0, t1): void — pistas de las juntas (cinemática inversa sobre el RCM, gesto
//     gestoSutura 3:1) entre t0 y t1 para los tres brazos.
//   posicionesDescarga(): { S1, S2, cunas, montaje } — posiciones de la araña y de los brazos en la descarga.
import * as THREE from 'three';
import type { CetcadAPI } from '../../api';
import { L, addContentEn } from '../../../i18n';
import {
  type Doc, type V3, type At, type Ctx, type BrazoIds, type TipoInstrumento, EN_COMUN, construirBrazo, construirPaciente, insertar, fijo, r4,
  ALFA, Z_RCM, P_RCM, ejeInstrumento, rectCotado, circuloCotado,
} from '../quirurgico/_quir-comun';
import {
  EN_CONSOLA, construirTorreVideo, gestoSutura, type Gesto, ESCALA, estructuraConsola, insertarReposabrazos, insertarVisor, insertarPedales, insertarOrdenador, X_MANDO, Y_MANDO, Z_PLATAFORMA,
} from '../quirurgico/_quir-consola';
import { rectRedondeado } from '../terrestres/_t1-comun';
import { EN_LUNA, construirCarro, CARRO, qBrazoLunar, qReposoL, APERTURA_MAX, type FilaBrazoL, type QBrazoL } from './_luna-comun';

export type { Doc, V3, At, Ctx, BrazoIds };

// ---------- traducciones del helper (clave = texto español exacto); los ejemplos las fusionan en su `en` ----------
export const EN_HOSP: Record<string, string> = { ...EN_COMUN, ...EN_CONSOLA, ...EN_LUNA };
export const TH = (es: string, en: string): string => { EN_HOSP[es] = en; addContentEn({ [es]: en }); return L(es, en); };
const D = Math.PI / 180;

// ---------- cotas del domo hospital y de la esclusa (mm) ----------
export const R_DOMO = 6000; // radio exterior de la membrana (cúpula de 12 m y 6 m de altura)
export const E_MEMBRANA = 60; // pared equivalente de la membrana multicapa
export const E_CUBIERTA = 1200; // dos capas de dodecaedros de 600 mm (≈ 2,2 t/m² de blindaje)
export const R_LOSA = 7500; // losa de regolito sinterizado bajo el domo y la cubierta
export const Z_LUZ = 4400, R_LUZ = 3800; // anillo de iluminación circadiana
export const ESCLUSA = { x0: 5200, x1: 12000, rIn: 1600, rOut: 1700, zc: 1300, xInt: 6300, xExt: 11700, xDescon: 9000, carrera: 2600 };
export const BAHIA: V3 = [9500, -4200, 0]; // bahía del rover ambulancia (fuera del domo)

// ---------- quirófano: la mesa en QT, el eje largo según Y, la cabecera hacia +Y ----------
export const QT: V3 = [-800, 2900, 0]; // centro de la mesa en el mundo
export const Y_T = -150, Z_T = 1000; // plano de los trocares (abdomen del maniquí, 200 sobre la mesa)
export const Z_MESA = 800;
export const INCL = 25, SEP_PUNTAS = 30;
export const Y_CARRO = 1400, Z_PLUMA = 1800, H_PLUMA = 100, W_PLUMA = 120, Z_SOPORTE_TOP = 1860;
export const X_CONSOLA = -2800;
export const S_LOCAL: V3 = [0, Y_T - 70, Z_T - 90]; // punto de sutura en el marco de la mesa
export const D_PUNTA = 452 - 330, D_PUNTA_CAM = 390 - 330, D_CAM = 45;
export interface DefBrazo { k: 'der' | 'izq' | 'cam'; es: string; en: string; tipo?: TipoInstrumento; trocar: V3; phi: number; off: V3 }
export const BRAZOS: DefBrazo[] = [
  { k: 'der', es: 'Brazo 1 (portaagujas, mano derecha)', en: 'Arm 1 (needle driver, right hand)', tipo: 'portaagujas', trocar: [-100, Y_T, Z_T], phi: -INCL, off: [-SEP_PUNTAS, 0, 0] },
  { k: 'izq', es: 'Brazo 2 (pinza, mano izquierda)', en: 'Arm 2 (grasper, left hand)', tipo: 'pinza', trocar: [100, Y_T, Z_T], phi: INCL, off: [SEP_PUNTAS, 0, 0] },
  { k: 'cam', es: 'Brazo 3 (cámara)', en: 'Arm 3 (camera)', trocar: [0, Y_T, Z_T], phi: 0, off: [0, 0, 0] },
];
export const nombreBrazo = (b: DefBrazo) => TH(b.es, b.en);
const suma = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// raíz del brazo montado (mundo): el RCM está en (0, 0, 800) de su marco → raíz = trocar − Ry(φ)·(0, 0, 800)
export const atMontaje = (b: DefBrazo): Required<Pick<At, 'x' | 'y' | 'z'>> & { ry?: number } => ({
  x: r4(QT[0] + b.trocar[0] - Z_RCM * Math.sin(b.phi * D)), y: r4(QT[1] + b.trocar[1]), z: r4(QT[2] + b.trocar[2] - Z_RCM * Math.cos(b.phi * D)), ry: b.phi || undefined,
});
export const matDe = (a: { x: number; y: number; z: number; ry?: number }): THREE.Matrix4 =>
  new THREE.Matrix4().makeTranslation(a.x, a.y, a.z).multiply(new THREE.Matrix4().makeRotationY((a.ry ?? 0) * D));
export const matMontaje = (b: DefBrazo) => matDe(atMontaje(b));
export const P_VIGA: V3 = [0, 50, 1440]; // centro de la viga del brazo (marco del brazo)
export const P_VIGA_TRASERA: V3 = [0, 125, 1440]; // extremo trasero de la viga (donde la agarra la araña)
const enMundo = (M: THREE.Matrix4, p: V3): V3 => new THREE.Vector3(...p).applyMatrix4(M).toArray() as V3;

// ---------- descarga: carro de transporte, cunas, posiciones de la araña ----------
// La araña (frente +Y) lleva cada brazo delante de sí con la viga trasera a DY_CARGA de su centro: el mismo gesto en la
// recogida y en el montaje, así que la pose del brazo en la cuna es la del montaje trasladada en X (misma inclinación).
export const DY_CARGA = 1600;
export const Y_ARANA = QT[1] + Y_T + P_VIGA_TRASERA[1] - DY_CARGA; // 1275: y de la araña al recoger y al montar
export const CARRO_T: V3 = [1700, QT[1] + Y_T + P_VIGA_TRASERA[1] + 325, 0]; // centro del carro de bloques (2 × 3,2 m, eje largo según X: rz −90)
export const RZ_CARRO = -90;
export const X_CUNAS: Record<DefBrazo['k'], number> = { izq: 900, cam: 1700, der: 2500 }; // x de la viga de cada brazo en el carro
export const ORDEN_DESCARGA: DefBrazo['k'][] = ['izq', 'cam', 'der'];
export const Z_DECK = CARRO.zPlataforma; // 440: cara superior de la plataforma del carro de bloques
export interface Descarga { S1: V3; S2: V3; cuna: { x: number; y: number; z: number; ry?: number }; vigaMontaje: V3; vigaCuna: V3 }
export function posicionesDescarga(): Record<DefBrazo['k'], Descarga> {
  const out = {} as Record<DefBrazo['k'], Descarga>;
  for (const b of BRAZOS) {
    const at = atMontaje(b);
    const vigaMontaje = enMundo(matDe(at), P_VIGA_TRASERA);
    const dx = X_CUNAS[b.k] - vigaMontaje[0];
    const cuna = { ...at, x: r4(at.x + dx) };
    out[b.k] = { S1: [X_CUNAS[b.k], Y_ARANA, 0], S2: [r4(vigaMontaje[0]), Y_ARANA, 0], cuna, vigaMontaje, vigaCuna: suma(vigaMontaje, [dx, 0, 0]) };
  }
  return out;
}

// ---------- cinemática inversa sobre el RCM (inversa exacta de ejeInstrumento) ----------
export interface Q { yaw: number; pitch: number; ins: number }
export function ikBrazo(b: DefBrazo, objetivoMundo: V3): Q {
  const p = new THREE.Vector3(...objetivoMundo).applyMatrix4(matMontaje(b).clone().invert());
  const v = p.sub(new THREE.Vector3(...P_RCM));
  const prof = v.length();
  const d = v.clone().divideScalar(prof);
  const yaw = Math.atan2(d.x, -d.y) / D;
  const pitch = ALFA - Math.acos(Math.max(-1, Math.min(1, -d.z))) / D;
  return { yaw, pitch, ins: prof - (b.k === 'cam' ? D_PUNTA_CAM : D_PUNTA) };
}
const desplazamiento = (g: Gesto): V3 => [-g.dx / ESCALA, -g.dy / ESCALA, g.dz / ESCALA];
export const S_MUNDO: V3 = suma(QT, S_LOCAL);
export function objetivoPunta(b: DefBrazo, t: number): V3 {
  if (b.k === 'cam') {
    const m = suma(objetivoPunta(BRAZOS[0], t), objetivoPunta(BRAZOS[1], t));
    return [m[0] / 2 + 8 * Math.sin((2 * Math.PI * t) / 8), m[1] / 2, m[2] / 2];
  }
  return suma(suma(S_MUNDO, b.off), desplazamiento(gestoSutura(b.k, t)));
}
export function qBrazoTele(b: DefBrazo, t: number): Q {
  if (b.k === 'cam') { const q = ikBrazo(b, objetivoPunta(b, t)); return { ...q, ins: q.ins - D_CAM }; }
  return ikBrazo(b, objetivoPunta(b, t));
}
// distancia del eje del instrumento al trocar (mundo) para unos valores de las juntas
export function distanciaEjeTrocar(b: DefBrazo, q: Q): number {
  const M = matMontaje(b);
  const { p, d } = ejeInstrumento(q);
  const P = new THREE.Vector3(...p).applyMatrix4(M);
  const Dd = new THREE.Vector3(...d).transformDirection(M);
  const tro = new THREE.Vector3(...suma(QT, b.trocar));
  const v = tro.clone().sub(P);
  return v.clone().sub(Dd.clone().multiplyScalar(v.dot(Dd))).length();
}

// ---------- pistas de teleoperación (cad.sequence) ----------
const jMovil = (cad: CetcadAPI, hijo: string): string => {
  const j = (cad.doc().joints ?? []).find((x) => x.childId === hijo && x.type !== 'rigid');
  if (!j) throw new Error(`sin junta móvil para ${hijo}`);
  return j.id;
};
const hijosMoviles = (cad: CetcadAPI, padre: string) => (cad.doc().joints ?? []).filter((x) => x.parentId === padre && x.type !== 'rigid');
const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
type Clave = { t: number; v: number; ease?: 'smooth' | 'linear' | 'step' };
// las juntas quedan quietas (valor 0, brazos plegados y frenados) hasta t0 y siguen el gesto hasta t1 (muestreo dt)
export function pistasTeleoperacion(cad: CetcadAPI, brazos: Record<DefBrazo['k'], BrazoIds>, t0: number, t1: number, dt = 0.4): void {
  const tiempos: number[] = [];
  for (let t = t0; t <= t1 + 1e-6; t += dt) tiempos.push(Math.round(t * 100) / 100);
  const pista = (jid: string, f: (tg: number) => number, nombre: string, v0 = 0) => {
    const claves: Clave[] = [{ t: 0, v: v0 }, { t: t0 - 0.01, v: v0 }];
    for (const t of tiempos) claves.push({ t, v: r4(f(t - t0)) });
    cad.sequence.track(jid, claves, nombre);
  };
  for (const b of BRAZOS) {
    const ids = brazos[b.k];
    const nb = nombreBrazo(b);
    const q = (tg: number) => qBrazoTele(b, tg);
    pista(jMovil(cad, ids.hombro), (tg) => q(tg).yaw, `${nb} · ${TH('guiñada', 'yaw')}`);
    pista(jMovil(cad, ids.brazoSup), (tg) => q(tg).pitch, `${nb} · ${TH('cabeceo', 'pitch')}`);
    pista(jMovil(cad, ids.tiranteSup), (tg) => q(tg).pitch, `${nb} · ${TH('tirante superior', 'upper tie rod')}`);
    pista(jMovil(cad, ids.brazoInf), (tg) => -q(tg).pitch, `${nb} · ${TH('codo', 'elbow')}`);
    pista(jMovil(cad, ids.tiranteInf), (tg) => -q(tg).pitch, `${nb} · ${TH('tirante inferior', 'lower tie rod')}`);
    pista(jMovil(cad, ids.guia), (tg) => q(tg).pitch, `${nb} · ${TH('guía', 'guide')}`);
    pista(jMovil(cad, ids.carro), (tg) => q(tg).ins, `${nb} · ${TH('inserción', 'insertion')}`);
    if (b.k === 'cam') { pista(jMovil(cad, ids.adaptador), () => 0, `${nb} · ${TH('roll', 'roll')}`); continue; }
    const g = (tg: number) => gestoSutura(b.k as 'der' | 'izq', tg);
    pista(jMovil(cad, ids.adaptador), (tg) => -g(tg).roll, `${nb} · ${TH('roll', 'roll')}`);
    const [muneca] = hijosMoviles(cad, ids.instrumento);
    pista(muneca.id, (tg) => lim(g(tg).pitch, 70), `${nb} · ${TH('muñeca (cabeceo)', 'wrist (pitch)')}`);
    const [horquilla] = hijosMoviles(cad, muneca.childId);
    pista(horquilla.id, (tg) => lim(-g(tg).yaw, 70), `${nb} · ${TH('muñeca (guiñada)', 'wrist (yaw)')}`);
    for (const m of hijosMoviles(cad, horquilla.childId)) {
      const lado = m.value >= 0 ? 1 : -1;
      pista(m.id, (tg) => lado * Math.min(60, 2 * g(tg).apertura), `${nb} · ${TH('mordaza', 'jaw')}`, lado * 30);
    }
  }
}

// =====================================================================================================
// DOMO PROVISIONAL, ESCLUSA Y BAHÍA
// =====================================================================================================
function corteMitad(p: CetcadAPI, body: string, mitad: boolean, xPaso: [number, number]) {
  p.box({ x: 0, y: 0, z: -R_DOMO - 1000, w: 4 * R_DOMO, d: 4 * R_DOMO, h: R_DOMO + 1000, op: 'remove', body }); // z < 0
  if (mitad) p.box({ x: 0, y: -R_DOMO, z: -500, w: 4 * R_DOMO, d: 2 * R_DOMO, h: 2 * R_DOMO, op: 'remove', body }); // y < 0
  // paso rectangular de la esclusa (un cilindro que cruza los dos planos de corte dejaba aristas abiertas en la membrana)
  p.box({ x: (xPaso[0] + xPaso[1]) / 2, y: 0, z: -300, w: xPaso[1] - xPaso[0], d: 3600, h: 3300, op: 'remove', body });
}
export function docMembrana(cad: CetcadAPI, mitad: boolean): Doc {
  return cad.buildPart(TH('Membrana inflable del domo hospital Ø12 m', 'Ø12 m hospital dome inflatable membrane'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TH('Planta del domo', 'Dome plan'));
    circuloCotado(s, 0, 0, R_DOMO, R_DOMO + 400, 400);
    s.circle(0, 0, R_DOMO - E_MEMBRANA, { construction: true });
    s.finish();
    const m = p.sphere({ r: R_DOMO, color: '#e7eef2', name: TH('Membrana multicapa (Vectran + Kevlar + aislante)', 'Multilayer membrane (Vectran + Kevlar + insulation)') });
    p.setMaterial(m.bodyId, 'pc');
    p.sphere({ r: R_DOMO - E_MEMBRANA, op: 'remove', body: m.bodyId });
    corteMitad(p, m.bodyId, mitad, [3600, 7000]);
  });
}
export function docCubierta(cad: CetcadAPI, mitad: boolean): Doc {
  return cad.buildPart(TH('Cubierta de bloques de regolito (dos capas, 1,2 m)', 'Regolith block cover (two layers, 1.2 m)'), (p) => {
    const c = p.sphere({ r: R_DOMO + E_MEMBRANA + E_CUBIERTA, color: '#8f8a80', name: TH('Casco de dodecaedros de regolito', 'Regolith dodecahedron shell') });
    p.setMaterial(c.bodyId, 'pom');
    p.sphere({ r: R_DOMO + E_MEMBRANA, op: 'remove', body: c.bodyId });
    corteMitad(p, c.bodyId, mitad, [3600, 7500]);
    // juntas de la primera hilada marcadas con ranuras radiales (relleno de regolito fino)
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) * 15;
      if (mitad && (a > 180)) continue;
      const rr = R_DOMO + E_MEMBRANA + E_CUBIERTA + 1;
      p.box({ x: r4(rr * 0.98 * Math.cos(a * D)), y: r4(rr * 0.98 * Math.sin(a * D)), z: 1, w: 30, d: 1300, h: 600, rz: r4(a), op: 'remove', body: c.bodyId });
    }
  });
}
export function docLosa(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Losa de regolito sinterizado y explanada', 'Sintered regolith slab and pad'), (p) => {
    const s = p.sketch('XY', -200, undefined, undefined, TH('Planta de la losa', 'Slab plan'));
    circuloCotado(s, 0, 0, R_LOSA, R_LOSA + 400, -400);
    const l = p.extrude({ sketch: s.finish(), distance: 200, color: '#a39c90', name: TH('Losa sinterizada Ø15 m', 'Ø15 m sintered slab') });
    p.setMaterial(l.bodyId, 'pom');
    const e = p.box({ x: 5000, y: -1500, z: -400, w: 30000, d: 20000, h: 200, color: '#6f6a62', name: TH('Explanada de regolito compactado', 'Compacted regolith pad') });
    p.setMaterial(e.bodyId, 'pom');
  });
}
export function docAnilloLuz(cad: CetcadAPI, mitad: boolean): Doc {
  return cad.buildPart(TH('Anillo de iluminación circadiana', 'Circadian lighting ring'), (p) => {
    const t = p.torus({ x: 0, y: 0, z: Z_LUZ, R: R_LUZ, r: 60, arc: mitad ? 180 : 360, color: '#fff1c9', name: TH('Luminaria LED sintonizable (2700–6500 K)', 'Tunable LED luminaire (2700–6500 K)') });
    p.setMaterial(t.bodyId, 'pc');
    let tir: string | undefined;
    for (let i = 0; i < (mitad ? 4 : 8); i++) { // tirantes a la red de cables de la membrana
      const a = mitad ? 22.5 + 45 * i : 45 * i;
      const b = p.cylinder({ x: r4(R_LUZ * Math.cos(a * D)), y: r4(R_LUZ * Math.sin(a * D)), z: Z_LUZ + 60, r: 8, h: 700, color: '#555b63', op: tir ? 'add' : 'new', body: tir, name: TH('Tirantes', 'Hangers') });
      tir = tir ?? b.bodyId;
    }
    p.setMaterial(tir!, 'steel');
  });
}
export function construirDomoProvisional(cad: CetcadAPI, o: { grupo: string; mitad: boolean }): { membrana: string; cubierta: string; suelo: string; anillo: string } {
  const suelo = insertar(cad, { name: TH('Losa de regolito sinterizado y explanada', 'Sintered regolith slab and pad'), part: docLosa(cad), grounded: true, group: o.grupo });
  const membrana = insertar(cad, { name: TH('Membrana inflable del domo hospital Ø12 m', 'Ø12 m hospital dome inflatable membrane'), part: docMembrana(cad, o.mitad), grounded: true, group: o.grupo });
  const cubierta = insertar(cad, { name: TH('Cubierta de bloques de regolito (dos capas, 1,2 m)', 'Regolith block cover (two layers, 1.2 m)'), part: docCubierta(cad, o.mitad), grounded: true, group: o.grupo });
  const anillo = insertar(cad, { name: TH('Anillo de iluminación circadiana', 'Circadian lighting ring'), part: docAnilloLuz(cad, o.mitad), grounded: true, group: o.grupo });
  return { membrana, cubierta, suelo, anillo };
}

// esclusa de vehículos: túnel Ø3,2 m interior con suelo plano, dos compuertas deslizantes y anillo de descontaminación
export function docTuboEsclusa(cad: CetcadAPI): Doc {
  const E = ESCLUSA;
  const L_T = E.x1 - E.x0;
  return cad.buildPart(TH('Túnel de la esclusa de vehículos', 'Vehicle airlock tunnel'), (p) => {
    const s = p.sketch('XY', -150, undefined, undefined, TH('Planta del suelo del túnel', 'Tunnel floor plan'));
    rectCotado(s, E.x0, -940, E.x1, 940);
    const t = p.extrude({ sketch: s.finish(), distance: 150, color: '#c9ccd1', name: TH('Túnel de aluminio-litio con MLI', 'Al-Li tunnel with MLI') }); // suelo plano (cuerda a z = 0)
    p.setMaterial(t.bodyId, 'al-6061');
    const xm = (E.x0 + E.x1) / 2; // los cilindros según X se dan por su centro
    p.cylinder({ x: xm, y: 0, z: E.zc, r: E.rOut, h: L_T, axis: 'x', op: 'add', body: t.bodyId });
    p.cylinder({ x: xm, y: 0, z: E.zc, r: E.rIn, h: L_T + 200, axis: 'x', op: 'remove', body: t.bodyId });
    p.box({ x: (E.x0 + E.x1) / 2, y: 0, z: -150, w: L_T - 0.2, d: 1880, h: 150, op: 'add', body: t.bodyId });
    for (const x of [E.xInt, E.xExt]) p.box({ x, y: 0, z: E.zc + E.rIn - 200, w: 400, d: 3900, h: 3100, op: 'add', body: t.bodyId }); // cajas de las compuertas
    // ranura cerrada de la compuerta (hasta su posición abierta; su techo queda 100 bajo el de la caja: sin caras coplanarias)
    for (const x of [E.xInt, E.xExt]) p.box({ x, y: 0, z: -200, w: 140, d: 3700, h: E.zc + E.rIn - 200 + 3100 - 100 + 200, op: 'remove', body: t.bodyId });
    // anillo de descontaminación: toberas de CO2 y barras UV-C
    const an = p.cylinder({ x: E.xDescon, y: 0, z: E.zc, r: E.rIn - 1, h: 200, axis: 'x', color: '#3b6ea8', name: TH('Anillo de descontaminación (CO2 y UV-C)', 'Decontamination ring (CO2 and UV-C)') });
    p.setMaterial(an.bodyId, 'al-6061');
    p.cylinder({ x: E.xDescon, y: 0, z: E.zc, r: E.rIn - 90, h: 220, axis: 'x', op: 'remove', body: an.bodyId });
    for (let i = 0; i < 8; i++) {
      const a = 22.5 + 45 * i;
      p.cylinder({ x: E.xDescon, y: r4((E.rIn - 120) * Math.cos(a * D)), z: r4(E.zc + (E.rIn - 120) * Math.sin(a * D)), r: 25, h: 60, axis: 'x', op: 'add', body: an.bodyId });
    }
  });
}
export function docCompuerta(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const c = p.cylinder({ x: 0, y: 0, z: ESCLUSA.zc, r: ESCLUSA.rIn + 150, h: 100, axis: 'x', color: '#5d6675', name: nombre });
    p.setMaterial(c.bodyId, 'al-6061');
    p.box({ x: 0, y: 0, z: -600, w: 101, d: 3600, h: 600, op: 'remove', body: c.bodyId }); // base plana en z = 0 (la ranura del suelo queda libre)
    p.box({ x: 0, y: 0, z: ESCLUSA.zc - 200, w: 20, d: 400, h: 400, op: 'add', body: c.bodyId }); // ventanilla
  });
}
export function construirEsclusa(cad: CetcadAPI, o: { grupo: string }): { tubo: string; puertaInt: string; puertaExt: string; jInt: string; jExt: string } {
  const tubo = insertar(cad, { name: TH('Túnel de la esclusa de vehículos', 'Vehicle airlock tunnel'), part: docTuboEsclusa(cad), grounded: true, group: o.grupo });
  const puerta = (x: number, es: string, en: string) => {
    const id = insertar(cad, { name: TH(es, en), part: docCompuerta(cad, TH(es, en)), at: { x }, group: o.grupo });
    const j = cad.joint({ type: 'slider', parent: tubo, child: id, origin: [x, 0, 0], axis: 'z', name: TH(`Apertura · ${es}`, `Opening · ${en}`), value: 0, min: 0, max: ESCLUSA.carrera });
    return { id, j };
  };
  const pi = puerta(ESCLUSA.xInt, 'Compuerta interior', 'Inner hatch');
  const pe = puerta(ESCLUSA.xExt, 'Compuerta exterior', 'Outer hatch');
  return { tubo, puertaInt: pi.id, puertaExt: pe.id, jInt: pi.j, jExt: pe.j };
}

export function docRoverAmbulancia(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Rover ambulancia presurizado', 'Pressurised ambulance rover'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TH('Planta de la bahía', 'Bay plan'));
    rectCotado(s, -2500, -1600, 2500, 1600);
    const pl = p.extrude({ sketch: s.finish(), distance: 120, color: '#a39c90', name: TH('Plataforma de la bahía', 'Bay platform') });
    p.setMaterial(pl.bodyId, 'pom');
    const c = p.box({ x: 0, y: 0, z: 520, w: 3000, d: 1800, h: 1300, color: '#eef0f3', name: TH('Cabina presurizada (2 camillas)', 'Pressurised cabin (2 stretchers)') });
    p.setMaterial(c.bodyId, 'al-6061');
    p.box({ x: 0, y: 0, z: 1800, w: 2800, d: 1600, h: 100, op: 'add', body: c.bodyId }); // radiador superior (entra 20 mm en la cabina)
    for (const sy of [-1, 1]) {
      const cruz = p.box({ x: 0, y: sy * 905, z: 950, w: 400, d: 10, h: 120, color: '#d63031', name: TH('Cruz roja', 'Red cross') });
      p.setMaterial(cruz.bodyId, 'abs');
      const cruzV = p.box({ x: 0, y: sy * 906, z: 810, w: 120, d: 8, h: 400, color: '#d63031', name: TH('Cruz roja (barra vertical)', 'Red cross (vertical bar)') }); // cuerpo aparte: sin booleano
      p.setMaterial(cruzV.bodyId, 'abs');
    }
    let r: string | undefined;
    for (const x of [-1000, 0, 1000]) for (const sy of [-1, 1]) {
      const w = p.cylinder({ x, y: sy * 1000, z: 470, r: 350, h: 200, axis: 'y', color: '#2b2e33', op: r ? 'add' : 'new', body: r, name: TH('Ruedas de malla metálica Ø700', 'Ø700 metal mesh wheels') });
      r = r ?? w.bodyId;
      p.box({ x, y: sy * 850, z: 410, w: 120, d: 200, h: 130, op: 'add', body: c.bodyId }); // brazos de suspensión (entran 20 mm en la cabina)
    }
    p.setMaterial(r!, 'al-6061');
  });
}
export function construirBahiaAmbulancia(cad: CetcadAPI, o: { grupo: string }): string {
  return insertar(cad, { name: TH('Rover ambulancia presurizado', 'Pressurised ambulance rover'), part: docRoverAmbulancia(cad), at: { x: BAHIA[0], y: BAHIA[1], z: BAHIA[2] }, grounded: true, group: o.grupo });
}

// =====================================================================================================
// ZONAS CLÍNICAS (todas ancladas, grupo Entorno/…)
// =====================================================================================================
function docCama(cad: CetcadAPI, nombre: string, w: number, d: number, conRuedas: boolean, color = '#d9dfe3'): Doc {
  return cad.buildPart(nombre, (p) => {
    const s = p.sketch('XY', 450, undefined, undefined, TH(`Planta · ${nombre}`, `Plan · ${nombre}`));
    rectRedondeado(s, -w / 2, -d / 2, w / 2, d / 2, 40);
    const b = p.extrude({ sketch: s.finish(), distance: 60, color: '#8d8f93', name: TH('Bastidor', 'Frame') });
    p.setMaterial(b.bodyId, 'al-6061');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      p.box({ x: sx * (w / 2 - 60), y: sy * (d / 2 - 100), z: conRuedas ? 100 : 0, w: 40, d: 40, h: conRuedas ? 350 : 450, op: 'add', body: b.bodyId });
      if (conRuedas) p.cylinder({ x: sx * (w / 2 - 60), y: sy * (d / 2 - 100), z: 50, r: 50, h: 30, axis: 'x', op: 'add', body: b.bodyId });
    }
    const col = p.box({ x: 0, y: 0, z: 510, w: w - 20, d: d - 20, h: 100, color, name: TH('Colchón', 'Mattress') });
    p.setMaterial(col.bodyId, 'tpu');
    p.box({ x: 0, y: d / 2 - 30, z: 510, w: w - 20, d: 60, h: 400, op: 'add', body: b.bodyId }); // cabecero
  });
}
function docMonitor(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Monitor multiparamétrico en poste', 'Multiparameter monitor on pole'), (p) => {
    const b = p.cylinder({ r: 200, h: 30, color: '#5b6069', name: TH('Base', 'Base') });
    p.setMaterial(b.bodyId, 'steel');
    p.cylinder({ r: 20, h: 1300, z: 30, op: 'add', body: b.bodyId });
    const m = p.box({ x: 0, y: -40, z: 1300, w: 320, d: 60, h: 240, color: '#1b1d21', name: TH('Pantalla', 'Screen') });
    p.setMaterial(m.bodyId, 'abs');
    const im = p.box({ x: 0, y: -70.5, z: 1320, w: 290, d: 1, h: 200, color: '#2fb27a', name: TH('Curvas ECG y SpO2', 'ECG and SpO2 traces') });
    p.setMaterial(im.bodyId, 'glass');
  });
}
function docEcografo(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Ecógrafo POCUS en carro', 'POCUS ultrasound cart'), (p) => {
    const c = p.box({ z: 60, w: 450, d: 450, h: 700, color: '#eef0f3', name: TH('Carro del ecógrafo', 'Ultrasound cart') });
    p.setMaterial(c.bodyId, 'abs');
    let r: string | undefined;
    for (const [x, y] of [[-180, -180], [180, -180], [-180, 180], [180, 180]]) {
      const w = p.cylinder({ x, y, z: 30, r: 30, h: 30, axis: 'x', op: r ? 'add' : 'new', body: r, color: '#1c1c1c', name: TH('Ruedas', 'Casters') });
      r = r ?? w.bodyId;
    }
    p.setMaterial(r!, 'rubber');
    const t = p.box({ x: 0, y: -60, z: 760, w: 380, d: 40, h: 260, rx: -15, color: '#1b1d21', name: TH('Tableta de ecografía', 'Ultrasound tablet') });
    p.setMaterial(t.bodyId, 'abs');
    const s = p.cylinder({ x: 180, y: 0, z: 760, r: 25, h: 150, color: '#4a6fa5', name: TH('Sonda convexa inalámbrica', 'Wireless convex probe') });
    p.setMaterial(s.bodyId, 'abs');
  });
}
function docMesaLab(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Banco de laboratorio con cabina de guantes', 'Laboratory bench with glove box'), (p) => {
    const s = p.sketch('XY', 850, undefined, undefined, TH('Planta del banco', 'Bench plan'));
    rectCotado(s, -350, -1000, 350, 1000);
    const t = p.extrude({ sketch: s.finish(), distance: 40, color: '#dfe3e8', name: TH('Encimera', 'Worktop') });
    p.setMaterial(t.bodyId, 'pom');
    const arm = p.box({ z: 0, w: 660, d: 1960, h: 850, color: '#9fb3c2', name: TH('Armarios', 'Cabinets') });
    p.setMaterial(arm.bodyId, 'al-6061');
    const gb = p.box({ x: 0, y: 500, z: 890, w: 600, d: 700, h: 600, color: '#cfe0e6', name: TH('Cabina de guantes (muestras y cultivos)', 'Glove box (samples and cultures)') });
    p.setMaterial(gb.bodyId, 'pc');
    p.box({ x: 0, y: 500, z: 898, w: 584, d: 684, h: 600, op: 'remove', body: gb.bodyId });
    const cf = p.cylinder({ x: 0, y: -400, z: 890, r: 150, h: 220, color: '#5b6069', name: TH('Centrífuga y analizador de sangre', 'Centrifuge and blood analyser') });
    p.setMaterial(cf.bodyId, 'abs');
    const mi = p.box({ x: 0, y: -800, z: 890, w: 200, d: 260, h: 350, color: '#2e3338', name: TH('Microscopio digital', 'Digital microscope') });
    p.setMaterial(mi.bodyId, 'abs');
  });
}
function docEstanteria(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Estantería del almacén médico', 'Medical store shelving'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TH('Planta de la estantería', 'Shelving plan'));
    rectCotado(s, -300, -900, 300, 900);
    const b = p.extrude({ sketch: s.finish(), distance: 30, color: '#8d8f93', name: TH('Bastidor', 'Frame') });
    p.setMaterial(b.bodyId, 'al-6061');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.box({ x: sx * 280, y: sy * 880, z: 30, w: 40, d: 40, h: 1970, op: 'add', body: b.bodyId });
    for (const z of [500, 950, 1400, 1850]) p.box({ x: 0, y: 0, z, w: 600, d: 1800, h: 30, op: 'add', body: b.bodyId });
    let caja: string | undefined;
    for (const [z, k] of [[530, 0], [980, 1], [1430, 2]] as [number, number][]) for (let i = 0; i < 4; i++) {
      const c = p.box({ x: 0, y: -675 + 450 * i, z, w: 500, d: 400, h: 300 - 40 * k, op: caja ? 'add' : 'new', body: caja, color: '#3b6ea8', name: TH('Contenedores de material estéril y fármacos', 'Sterile supplies and drug containers') });
      caja = caja ?? c.bodyId;
    }
    p.setMaterial(caja!, 'pp');
  });
}
function docRehabilitacion(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Rehabilitación: exoesqueleto de marcha y cinta', 'Rehabilitation: gait exoskeleton and treadmill'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TH('Planta de la cinta', 'Treadmill plan'));
    rectRedondeado(s, -700, -450, 700, 450, 60);
    const c = p.extrude({ sketch: s.finish(), distance: 150, color: '#5b6069', name: TH('Cinta de marcha con arnés de descarga', 'Treadmill with body-weight support harness') });
    p.setMaterial(c.bodyId, 'steel');
    for (const sx of [-1, 1]) p.box({ x: sx * 620, y: 0, z: 150, w: 60, d: 60, h: 2000, op: 'add', body: c.bodyId });
    p.box({ x: 0, y: 0, z: 2100, w: 1300, d: 60, h: 60, op: 'add', body: c.bodyId }); // travesaño del arnés
    const ex = p.box({ x: 0, y: 0, z: 1050, w: 420, d: 200, h: 250, color: '#f28c28', name: TH('Exoesqueleto de cadera y rodilla (caja conceptual)', 'Hip and knee exoskeleton (conceptual box)') });
    p.setMaterial(ex.bodyId, 'abs');
    for (const sx of [-1, 1]) { p.box({ x: sx * 180, y: 0, z: 600, w: 60, d: 120, h: 450, op: 'add', body: ex.bodyId }); p.box({ x: sx * 180, y: 0, z: 150, w: 60, d: 120, h: 440, op: 'add', body: ex.bodyId }); }
    p.cylinder({ x: 0, y: 0, z: 1300, r: 25, h: 800, op: 'add', body: ex.bodyId }); // cable del arnés al travesaño
  });
}
function docCabinaCuarentena(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Cabina de cuarentena con presión negativa', 'Negative-pressure quarantine cabin'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TH('Planta de la cabina', 'Cabin plan'));
    rectCotado(s, -600, -800, 600, 800);
    const b = p.extrude({ sketch: s.finish(), distance: 40, color: '#8d8f93', name: TH('Bastidor', 'Frame') });
    p.setMaterial(b.bodyId, 'al-6061');
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) p.box({ x: sx * 580, y: sy * 780, z: 40, w: 40, d: 40, h: 2160, op: 'add', body: b.bodyId });
    p.box({ x: 0, y: 0, z: 2200, w: 1200, d: 1600, h: 60, op: 'add', body: b.bodyId });
    const v = p.box({ x: 0, y: 0, z: 40, w: 1120, d: 1520, h: 2160, color: '#cfe0e6', name: TH('Paneles transparentes', 'Transparent panels') });
    p.setMaterial(v.bodyId, 'pc');
    p.box({ x: 0, y: 0, z: 30, w: 1104, d: 1504, h: 2180, op: 'remove', body: v.bodyId });
    p.box({ x: -600, y: 0, z: 100, w: 60, d: 700, h: 1900, op: 'remove', body: v.bodyId }); // puerta
    const f = p.box({ x: 0, y: 0, z: 2260, w: 400, d: 400, h: 200, color: '#5b6069', name: TH('Filtro HEPA y extractor', 'HEPA filter and exhaust') });
    p.setMaterial(f.bodyId, 'steel');
  });
}
export function construirZonas(cad: CetcadAPI, o: { grupo: string }): Record<string, string> {
  const G = (es: string, en: string) => `${o.grupo}/${TH(es, en)}`;
  const ids: Record<string, string> = {};
  const fijoEn = (k: string, nombre: string, part: Doc, at: At, grupo: string) => { ids[k] = insertar(cad, { name: nombre, part, at, grounded: true, group: grupo }); };
  // triage y reanimación (junto a la esclusa)
  const gT = G('Triage y reanimación', 'Triage and resuscitation');
  fijoEn('camilla', TH('Camilla de reanimación', 'Resuscitation stretcher'), docCama(cad, TH('Camilla de reanimación', 'Resuscitation stretcher'), 2000, 700, true, '#2f5d8a'), { x: 2300, y: -2600 }, gT);
  fijoEn('ecografo', TH('Ecógrafo POCUS en carro', 'POCUS ultrasound cart'), docEcografo(cad), { x: 1500, y: -3300 }, gT);
  fijoEn('monitorTriage', TH('Monitor multiparamétrico en poste', 'Multiparameter monitor on pole'), docMonitor(cad), { x: 3300, y: -3250, rz: 0 }, gT);
  // cuarentena
  fijoEn('cuarentena', TH('Cabina de cuarentena con presión negativa', 'Negative-pressure quarantine cabin'), docCabinaCuarentena(cad), { x: 4000, y: -2100 }, G('Cuarentena', 'Quarantine'));
  fijoEn('camaCuarentena', TH('Cama de cuarentena', 'Quarantine bed'), docCama(cad, TH('Cama de cuarentena', 'Quarantine bed'), 800, 1400, false, '#8fb3a0'), { x: 4100, y: -2100 }, G('Cuarentena', 'Quarantine'));
  // UCI: dos camas con monitor
  const gU = G('UCI', 'ICU');
  for (const [i, x] of [[1, -1500], [2, 1000]] as [number, number][]) {
    fijoEn(`uci${i}`, TH(`Cama de UCI ${i}`, `ICU bed ${i}`), docCama(cad, TH(`Cama de UCI ${i}`, `ICU bed ${i}`), 2000, 900, false), { x, y: -3800 }, gU);
    fijoEn(`monitorUci${i}`, TH(`Monitor de UCI ${i}`, `ICU monitor ${i}`), docMonitor(cad), { x: x + 1150, y: -4100 }, gU);
  }
  // laboratorio
  fijoEn('laboratorio', TH('Banco de laboratorio con cabina de guantes', 'Laboratory bench with glove box'), docMesaLab(cad), { x: -4300, y: -800 }, G('Laboratorio', 'Laboratory'));
  // almacén
  fijoEn('almacen', TH('Estantería del almacén médico', 'Medical store shelving'), docEstanteria(cad), { x: -4600, y: 1200 }, G('Almacén', 'Store'));
  // rehabilitación (gimnasio)
  fijoEn('rehabilitacion', TH('Rehabilitación: exoesqueleto de marcha y cinta', 'Rehabilitation: gait exoskeleton and treadmill'), docRehabilitacion(cad), { x: 1200, y: 4700 }, G('Rehabilitación', 'Rehabilitation'));
  return ids;
}

// =====================================================================================================
// QUIRÓFANO LUNAR: mesa, paciente, trocares, carro de brazos con soportes, consola y torre
// =====================================================================================================
function docMesaQuir(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Mesa quirúrgica lunar', 'Lunar operating table'), (p) => {
    const s = p.sketch('XY', 0, undefined, undefined, TH('Planta de la base de la mesa', 'Table base plan'));
    rectRedondeado(s, -250, -450, 250, 450, 60);
    const b = p.extrude({ sketch: s.finish(), distance: 100, color: '#6b7280', name: TH('Base', 'Base') });
    p.setMaterial(b.bodyId, 'steel');
    p.box({ x: 0, y: 0, z: 100, w: 300, d: 500, h: Z_MESA - 30 - 100 - 30, op: 'add', body: b.bodyId });
    const t = p.sketch('XY', Z_MESA - 60, undefined, undefined, TH('Planta del tablero', 'Table top plan'));
    rectCotado(t, -300, -1000, 300, 1000);
    const tab = p.extrude({ sketch: t.finish(), distance: 30, color: '#aeb5bf', name: TH('Tablero', 'Table top') });
    p.setMaterial(tab.bodyId, 'ss-304');
    const col = p.box({ x: 0, y: 0, z: Z_MESA - 30, w: 580, d: 1980, h: 30, color: '#2f5d8a', name: TH('Colchoneta', 'Mattress') });
    p.setMaterial(col.bodyId, 'tpu');
  });
}
function docManiqui(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Maniquí', 'Mannequin'), (p) => {
    const s = p.sketch('XY', Z_MESA, undefined, undefined, TH('Planta del tórax', 'Chest plan'));
    rectRedondeado(s, -175, Y_T - 150, 175, Y_T + 450, 60);
    const t = p.extrude({ sketch: s.finish(), distance: Z_T - 15 - Z_MESA, color: '#e8c9a8', name: TH('Tórax', 'Chest') });
    p.setMaterial(t.bodyId, 'silicone');
    p.cylinder({ x: 0, y: Y_T + 490, z: 890, r: 45, h: 100, axis: 'y', op: 'add', body: t.bodyId });
    p.sphere({ x: 0, y: Y_T + 590, z: 895, r: 95, op: 'add', body: t.bodyId });
    for (const sx of [-1, 1]) {
      p.box({ x: sx * 90, y: Y_T - 600, z: Z_MESA, w: 150, d: 900, h: 130, op: 'add', body: t.bodyId });
      p.box({ x: sx * 245, y: Y_T + 100, z: Z_MESA, w: 70, d: 650, h: 80, op: 'add', body: t.bodyId });
    }
  });
}
function docTrocarSimple(cad: CetcadAPI, nombre: string): Doc {
  return cad.buildPart(nombre, (p) => {
    const t = p.cylinder({ z: -40, r: 6.5, h: 80, color: '#4a6fa5', name: nombre });
    p.setMaterial(t.bodyId, 'plastic');
    p.cylinder({ z: 33, r: 10.5, h: 7, op: 'add', body: t.bodyId });
    p.cylinder({ z: -41, r: 5, h: 82, op: 'remove', body: t.bodyId });
  });
}
function docCarroBrazos(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Carro de brazos CET-QUIR (lunar)', 'CET-QUIR arm cart (lunar)'), (p) => {
    const s = p.sketch('XY', 150, undefined, undefined, TH('Planta del carro 800 × 800', '800 × 800 cart plan'));
    rectRedondeado(s, -400, Y_CARRO - 400, 400, Y_CARRO + 400, 40);
    const c = p.extrude({ sketch: s.finish(), distance: 50, color: '#5b6069', name: TH('Plataforma', 'Deck') });
    p.setMaterial(c.bodyId, 'steel');
    let r: string | undefined;
    for (const [x, y] of [[-340, Y_CARRO - 340], [340, Y_CARRO - 340], [-340, Y_CARRO + 340], [340, Y_CARRO + 340]]) {
      const w = p.cylinder({ x, y, z: 60, r: 60, h: 40, axis: 'x', op: r ? 'add' : 'new', body: r, color: '#1c1c1c', name: TH('Ruedas Ø120 con freno', 'Ø120 braked casters') });
      r = r ?? w.bodyId;
      p.box({ x, y, z: 118, w: 30, d: 30, h: 32, op: 'add', body: c.bodyId });
    }
    p.setMaterial(r!, 'rubber');
    const arm = p.box({ x: 0, y: Y_CARRO + 50, z: 200, w: 700, d: 400, h: 600, color: '#eef0f3', name: TH('Armario de potencia y control', 'Power and control cabinet') });
    p.setMaterial(arm.bodyId, 'steel');
    p.box({ x: 0, y: Y_CARRO + 50, z: 200, w: 160, d: 160, h: Z_PLUMA + H_PLUMA - 200, op: 'add', body: c.bodyId });
    p.box({ x: 0, y: (Y_T - W_PLUMA / 2 + Y_CARRO + 130) / 2, z: Z_PLUMA, w: W_PLUMA, d: Y_CARRO + 130 - (Y_T - W_PLUMA / 2), h: H_PLUMA, op: 'add', body: c.bodyId });
    p.box({ x: 0, y: Y_T, z: Z_PLUMA, w: 1240, d: W_PLUMA, h: H_PLUMA, op: 'add', body: c.bodyId });
    for (const b of BRAZOS) { // soporte de cada brazo: bloque en el marco del brazo sobre la viga (z local 1480,1 → travesaño)
      const a = atMontaje(b);
      const h = (Z_SOPORTE_TOP - (a.z - QT[2])) / Math.cos(b.phi * D) - 1480.1;
      const M = matDe({ x: a.x - QT[0], y: a.y - QT[1], z: a.z - QT[2], ry: a.ry });
      const centro = new THREE.Vector3(0, -20, 1480.1 + h / 2).applyMatrix4(M);
      p.box({ x: r4(centro.x), y: r4(centro.y), z: r4(centro.z - h / 2), w: 100, d: 60, h: r4(h), ry: b.phi || undefined, op: 'add', body: c.bodyId });
    }
    const seta = p.cylinder({ x: 0, y: Y_CARRO - 120, z: 800, r: 22, h: 20, color: '#f2cd37', name: TH('Seta de emergencia del carro', 'Cart emergency stop') });
    p.setMaterial(seta.bodyId, 'abs');
    const bot = p.cylinder({ x: 0, y: Y_CARRO - 120, z: 820, r: 20, h: 22, color: '#b3232d', name: TH('Pulsador', 'Mushroom button') });
    p.setMaterial(bot.bodyId, 'abs');
  });
}
export interface QuirofanoIds { mesa: string; maniqui: string; fantoma: string; trocares: Record<DefBrazo['k'], string>; carro: string }
export function construirQuirofanoLunar(cad: CetcadAPI, _ctx: Ctx, o: { grupo: string; grupoPaciente: string; grupoRobot: string }): QuirofanoIds {
  const at = (p: V3): At => ({ x: p[0], y: p[1], z: p[2] });
  const mesa = insertar(cad, { name: TH('Mesa quirúrgica lunar', 'Lunar operating table'), part: docMesaQuir(cad), at: at(QT), grounded: true, group: o.grupo });
  const maniqui = insertar(cad, { name: TH('Maniquí', 'Mannequin'), part: docManiqui(cad), at: at(QT), grounded: true, group: o.grupoPaciente });
  // fantoma y trocar central del helper quirúrgico: su RCM queda en (0, 0, 800) de su marco → at.z = Z_T − 800
  const pac = construirPaciente(cad, { grupo: o.grupoPaciente, at: { x: QT[0], y: QT[1] + Y_T, z: QT[2] + Z_T - Z_RCM } });
  const trocares = { cam: pac.trocar } as Record<DefBrazo['k'], string>;
  for (const b of BRAZOS) {
    if (b.k === 'cam') continue;
    const nombre = TH(`Trocar Ø13 · ${b.es}`, `Ø13 trocar · ${b.en}`);
    trocares[b.k] = insertar(cad, { name: nombre, part: docTrocarSimple(cad, nombre), at: { x: QT[0] + b.trocar[0], y: QT[1] + b.trocar[1], z: QT[2] + b.trocar[2], ry: b.phi, rx: -ALFA }, grounded: true, group: o.grupoPaciente });
  }
  const carro = insertar(cad, { name: TH('Carro de brazos CET-QUIR (lunar)', 'CET-QUIR arm cart (lunar)'), part: docCarroBrazos(cad), at: at(QT), grounded: true, group: `${o.grupoRobot}/${TH('Carro de brazos', 'Arm cart')}` });
  return { mesa, maniqui, fantoma: pac.fantoma, trocares, carro };
}
// mando maestro como envolvente (los dos mandos completos del helper de la consola suman 350 KB y 140 000 triángulos:
// con los tres brazos y la araña el documento superaría los 1 500 KB; el ejemplo quir-quirofano los tiene completos)
function docMandoEnvolvente(cad: CetcadAPI, lado: 'der' | 'izq'): Doc {
  const nombre = lado === 'der' ? TH('Mando maestro derecho (envolvente)', 'Right master controller (envelope)') : TH('Mando maestro izquierdo (envolvente)', 'Left master controller (envelope)');
  return cad.buildPart(nombre, (p) => {
    const b = p.cylinder({ r: 100, h: 90, color: '#2e3338', name: nombre });
    p.setMaterial(b.bodyId, 'al-6061');
    p.box({ x: 0, y: -60, z: 89.9, w: 50, d: 60, h: 150, op: 'add', body: b.bodyId }); // hombro y brazo superior
    p.box({ x: 0, y: -120, z: 220, w: 40, d: 200, h: 40, op: 'add', body: b.bodyId }); // antebrazo hacia el cirujano
    p.sphere({ x: 0, y: -220, z: 200, r: 45, op: 'add', body: b.bodyId }); // cardán
    p.cylinder({ x: 0, y: -260, z: 150, r: 14, h: 100, op: 'add', body: b.bodyId }); // mango de la pinza
  });
}
export function construirConsolaLunar(cad: CetcadAPI, ctx: Ctx, o: { grupoRobot: string; grupoSala: string }): { consola: string; torre: string } {
  const G = `${o.grupoRobot}/${TH('Consola', 'Console')}`;
  const ids: Record<string, string> = {};
  const gE = `${G}/${TH('Estructura', 'Frame')}`;
  ids.estructura = insertar(cad, { name: TH('Estructura de la consola', 'Console frame'), part: estructuraConsola(cad), at: { x: QT[0] + X_CONSOLA, y: QT[1], z: QT[2], rz: -90 }, grounded: true, group: gE });
  insertarReposabrazos(cad, ids, ids.estructura, gE);
  for (const lado of ['der', 'izq'] as const) {
    const id = insertar(cad, { name: lado === 'der' ? TH('Mando maestro derecho (envolvente)', 'Right master controller (envelope)') : TH('Mando maestro izquierdo (envolvente)', 'Left master controller (envelope)'), part: docMandoEnvolvente(cad, lado), at: { x: lado === 'der' ? X_MANDO : -X_MANDO, y: Y_MANDO, z: Z_PLATAFORMA }, group: `${G}/${lado === 'der' ? TH('Mando derecho', 'Right master') : TH('Mando izquierdo', 'Left master')}` });
    fijo(cad, ids.estructura, id);
  }
  insertarVisor(cad, ids, ids.estructura, `${G}/${TH('Visor estéreo', 'Stereo viewer')}`);
  insertarPedales(cad, ids, ids.estructura, `${G}/${TH('Pedales', 'Pedals')}`, 0);
  insertarOrdenador(cad, ids, ids.estructura, `${G}/${TH('Electrónica', 'Electronics')}`);
  const torre = construirTorreVideo(cad, ctx, { at: { x: -2400, y: 4500, z: 0, rz: 180 }, grupo: o.grupoSala });
  return { consola: ids.estructura, torre };
}

// =====================================================================================================
// CARRO DE TRANSPORTE (provisional, hasta construirCarro del helper común) CON LAS CUNAS Y LOS TRES BRAZOS
// =====================================================================================================
export function docCarroTransporte(cad: CetcadAPI): Doc {
  return cad.buildPart(TH('Carro de transporte de 6 ruedas', '6-wheel transport cart'), (p) => {
    const s = p.sketch('XY', Z_DECK - 100, undefined, undefined, TH('Planta de la plataforma 2400 × 1400', '2400 × 1400 deck plan'));
    rectRedondeado(s, -1200, -700, 1200, 700, 80);
    const d = p.extrude({ sketch: s.finish(), distance: 100, color: '#b8b1a3', name: TH('Plataforma (Al-Li, MLI dorada)', 'Deck (Al-Li, gold MLI)') });
    p.setMaterial(d.bodyId, 'al-6061');
    let r: string | undefined;
    for (const x of [-900, 0, 900]) for (const sy of [-1, 1]) {
      const w = p.cylinder({ x, y: sy * 780, z: 250, r: 250, h: 160, axis: 'y', op: r ? 'add' : 'new', body: r, color: '#2b2e33', name: TH('Ruedas de malla Ø500', 'Ø500 mesh wheels') });
      r = r ?? w.bodyId;
      p.box({ x, y: sy * 700, z: 200, w: 160, d: 60, h: 60, op: 'add', body: d.bodyId }); // mangueta
    }
    p.setMaterial(r!, 'al-6061');
    const bat = p.box({ x: 0, y: 0, z: 90, w: 1400, d: 900, h: 160, color: '#3b6ea8', name: TH('Batería y electrónica de tracción', 'Battery and drive electronics') });
    p.setMaterial(bat.bodyId, 'al-6061');
    const m = p.cylinder({ x: -1150, y: 0, z: Z_DECK, r: 25, h: 900, color: '#555b63', name: TH('Mástil del LiDAR y la cámara', 'LiDAR and camera mast') });
    p.setMaterial(m.bodyId, 'al-6061');
    p.cylinder({ x: -1150, y: 0, z: Z_DECK + 900, r: 60, h: 60, op: 'add', body: m.bodyId });
  });
}
// tres cunas (pinza en C sobre la viga trasera y poste inclinado hasta la plataforma), en el marco del carro
export function docCunas(cad: CetcadAPI, pos: Record<DefBrazo['k'], Descarga>): Doc {
  return cad.buildPart(TH('Cunas de transporte de los brazos', 'Arm transport cradles'), (p) => {
    let body: string | undefined;
    const caja = (M: THREE.Matrix4, phi: number, x: [number, number], y: [number, number], z: [number, number]) => {
      const c = new THREE.Vector3((x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2).applyMatrix4(M);
      const h = z[1] - z[0];
      const b = p.box({ x: r4(c.x - CARRO_T[0]), y: r4(c.y - CARRO_T[1]), z: r4(c.z - h / 2), w: x[1] - x[0], d: y[1] - y[0], h, ry: phi || undefined, op: body ? 'add' : 'new', body, color: '#b8b1a3', name: TH('Cunas de transporte de los brazos', 'Arm transport cradles') });
      body = body ?? b.bodyId;
    };
    for (const b of BRAZOS) {
      const M = matDe(pos[b.k].cuna);
      caja(M, b.phi, [-50, 50], [300, 340], [1370, 1510]); // placa trasera
      caja(M, b.phi, [-50, 50], [60, 340], [1480.1, 1500]); // labio superior sobre la viga
      caja(M, b.phi, [-50, 50], [100, 340], [1380, 1399.9]); // labio inferior bajo la viga (libra el motor de guiñada)
      const z0 = r4((Z_DECK + 0.1 + 30 * Math.abs(Math.sin(b.phi * D)) - pos[b.k].cuna.z) / Math.cos(b.phi * D)); // la esquina más baja del poste a 0,1 sobre la plataforma
      caja(M, b.phi, [-30, 30], [300, 340], [z0, 1370]); // poste inclinado hasta la plataforma
    }
    p.setMaterial(body!, 'al-6061');
  });
}
export interface CargaIds { carro: string; jCarro: string; jRuedas: string[]; cunas: string; brazos: Record<DefBrazo['k'], BrazoIds>; jBrazos: Record<DefBrazo['k'], string>; pos: Record<DefBrazo['k'], Descarga> }
// el carro de bloques del helper común (2 × 3,2 m, 6 ruedas, barra de remolque hacia −X) con las cunas de los brazos fijadas al chasis
export function construirBrazosEnCarro(cad: CetcadAPI, ctx: Ctx, o: { grupoCarro: string; grupoRobot: string }): CargaIds {
  const pos = posicionesDescarga();
  const c = construirCarro(cad, ctx, { at: { x: CARRO_T[0], y: CARRO_T[1], z: CARRO_T[2], rz: RZ_CARRO }, grupo: o.grupoCarro });
  const jCarro = cad.joint({ type: 'free', parent: '', child: c.chasis, origin: [CARRO_T[0], CARRO_T[1], CARRO_T[2]], axis: 'z', name: TH('Recorrido del carro', 'Cart path') });
  // las cunas se calculan alineadas con el mundo: en el marco del chasis (girado RZ_CARRO) van con rz = −RZ_CARRO
  const cunas = insertar(cad, { name: TH('Cunas de transporte de los brazos', 'Arm transport cradles'), part: docCunas(cad, pos), at: { x: 0, y: 0, z: 0, rz: -RZ_CARRO }, group: o.grupoCarro });
  fijo(cad, c.chasis, cunas);
  const carro = c.chasis;
  const brazos = {} as Record<DefBrazo['k'], BrazoIds>;
  const jBrazos = {} as Record<DefBrazo['k'], string>;
  for (const b of BRAZOS) {
    const c = pos[b.k].cuna;
    const ids = construirBrazo(cad, ctx, { nombre: nombreBrazo(b), at: { x: c.x, y: c.y, z: c.z, ry: c.ry }, grupo: `${o.grupoRobot}/${nombreBrazo(b)}`, conInstrumento: b.k !== 'cam', faseAnim: 0, columna: false, tipo: b.tipo });
    cad.ground(ids.raiz, false);
    jBrazos[b.k] = cad.joint({ type: 'free', parent: '', child: ids.raiz, origin: [c.x, c.y, c.z], axis: 'z', name: TH(`Traslado · ${b.es}`, `Transfer · ${b.en}`) });
    brazos[b.k] = ids;
  }
  return { carro, jCarro, jRuedas: c.j.ruedas, cunas, brazos, jBrazos, pos };
}

// ---------- gesto de descarga de la araña lunar (marco del robot: frente −Y; la araña mira a +Y en la descarga) ----------
// Pasa un punto del mundo al marco de una araña situada en S con rumbo absoluto 180° (frente hacia +Y).
export const aMarcoArana = (S: V3, w: V3): V3 => [r4(-(w[0] - S[0])), r4(-(w[1] - S[1])), r4(w[2] - S[2])];
export const C_DESCARGA = { alcanza: 0.5, agarra: 2.5, izado: 4, llega: 8, baja: 9.5, abre: 10.5, vuelve: 14 }; // s dentro de cada ciclo
export const DZ_IZADO = 300;
// filas de consignas de los dos brazos de la araña para un ciclo que empieza en t0 con la araña en S1 (recoge) y S2 (monta):
// la pinza derecha agarra la viga del brazo desde arriba (dedos a lo largo de Y, luz 200 = largo de la viga); la izquierda
// acompaña abierta junto a la guía de inserción
export function filasDescargaLunar(t0: number, S1: V3, vigaCuna: V3): { der: FilaBrazoL[]; izq: FilaBrazoL[] } {
  const C = C_DESCARGA;
  const g = aMarcoArana(S1, vigaCuna); // el mismo punto relativo en S2 (el brazo se traslada con la araña)
  const der = (o: V3): QBrazoL => qBrazoLunar(o, 1, 0);
  const izq = (o: V3): QBrazoL => qBrazoLunar(o, -1, 0);
  const rep = qReposoL();
  const agarre = der(g), izado = der([g[0], g[1], g[2] + DZ_IZADO]);
  const acomp = izq([g[0] - 330, g[1] + 60, g[2] - 150]), acompIz = izq([g[0] - 330, g[1] + 60, g[2] - 150 + DZ_IZADO]);
  const A = APERTURA_MAX, V = 200;
  return {
    der: [
      { t: t0, q: rep, ancho: A }, { t: t0 + C.alcanza, q: rep, ancho: A }, { t: t0 + C.agarra - 0.6, q: agarre, ancho: A }, { t: t0 + C.agarra, q: agarre, ancho: V },
      { t: t0 + C.izado, q: izado, ancho: V }, { t: t0 + C.llega, q: izado, ancho: V }, { t: t0 + C.baja, q: agarre, ancho: V }, { t: t0 + C.abre, q: agarre, ancho: A }, { t: t0 + C.abre + 1, q: rep, ancho: A },
    ],
    izq: [
      { t: t0, q: rep, ancho: A }, { t: t0 + C.alcanza, q: rep, ancho: A }, { t: t0 + C.agarra - 0.6, q: acomp, ancho: A }, { t: t0 + C.agarra, q: acomp, ancho: A },
      { t: t0 + C.izado, q: acompIz, ancho: A }, { t: t0 + C.llega, q: acompIz, ancho: A }, { t: t0 + C.baja, q: acomp, ancho: A }, { t: t0 + C.abre, q: acomp, ancho: A }, { t: t0 + C.abre + 1, q: rep, ancho: A },
    ],
  };
}
// comprobación numérica: distancia del eje de cada instrumento a su trocar en varios instantes del gesto
export function comprobacionRcm(instantes: number[]): { k: string; distMax: number; yawMax: number; pitchMax: number; insMin: number; insMax: number }[] {
  return BRAZOS.map((b) => {
    let distMax = 0, yawMax = 0, pitchMax = 0, insMin = 1e9, insMax = -1e9;
    for (const t of instantes) {
      const q = qBrazoTele(b, t);
      distMax = Math.max(distMax, distanciaEjeTrocar(b, q));
      yawMax = Math.max(yawMax, Math.abs(q.yaw)); pitchMax = Math.max(pitchMax, Math.abs(q.pitch)); insMin = Math.min(insMin, q.ins); insMax = Math.max(insMax, q.ins);
    }
    return { k: b.k, distMax: r4(distMax), yawMax: r4(yawMax), pitchMax: r4(pitchMax), insMin: r4(insMin), insMax: r4(insMax) };
  });
}
