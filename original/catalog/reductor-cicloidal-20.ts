// Reductor cicloidal 20:1 impreso en 3D (diseño propio, fabricable): carcasa con 21 pasadores Ø4, un disco
// cicloidal de 20 lóbulos sobre excéntrica con rodamiento 6704 (20 × 27 × 4) y brida de salida con 6 pasadores
// Ø6 sobre rodamiento 6806 (30 × 42 × 7). Convierte los 0,25–0,39 N·m de los motores gimbal GM4108/GM5208 en
// 5–7 N·m en las articulaciones del RCM del robot quirúrgico CET-QUIR (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Rodamientos 6704 y 6806 (AliExpress, búsqueda; no se pudo abrir: sin verificar):
//    https://www.aliexpress.com/w/wholesale-6704-bearing-6806-bearing.html
//  - Geometría cicloidal: relación i = N (N lóbulos del disco, N + 1 pasadores), aquí N = 20 → 21 pasadores.
// ESTIMADO (E): carcasa Ø70 × 30 en PETG/PLA con 4 × M3 en Ø60 (lado motor, patrón del GM4108), disco Ø58 × 6
// con excentricidad 1,5 mm y 6 agujeros Ø9 para los pasadores Ø6 de salida; brida Ø48 × 6 con 4 × M3 en Ø25;
// masa ≈ 180 g con rodamientos; holgura angular ≈ 0,3° (impresión); eficiencia ≈ 0,8.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'reductor-cicloidal-20',
  category: 'actuador',
  name: 'Reductor cicloidal 20:1 impreso en 3D',
  vendor: 'CETCAD (diseño propio, fabricable)',
  model: 'Cicloidal 20:1 · 21 pasadores Ø4 · rodamientos 6704 + 6806',
  summary: 'Reductor cicloidal de una etapa 20:1 para imprimir en 3D: carcasa Ø70 × 30 con 21 pasadores de acero Ø4, un disco de 20 lóbulos sobre excéntrica con rodamiento 6704 y brida de salida con 6 pasadores Ø6 sobre rodamiento 6806. Multiplica el par de los motores gimbal GM4108/GM5208 (0,25–0,39 N·m) a 5–7 N·m en las articulaciones del RCM con holgura pequeña y sin dientes finos que imprimir.',
  specs: {
    'Reducción': '20:1 (20 lóbulos, 21 pasadores)',
    'Par de salida': '5–7 N·m con GM4108/GM5208 (≈ 0,8 de eficiencia) (E)',
    'Rodamientos': '6704 (20 × 27 × 4) en la excéntrica · 6806 (30 × 42 × 7) en la salida',
    'Pasadores': '21 × Ø4 × 12 mm (anillo) · 6 × Ø6 × 20 mm (salida), acero',
    'Excentricidad': '1,5 mm (E)',
    'Material impreso': 'PETG o PLA, 100 % relleno en disco y carcasa (E)',
    'Holgura angular': '≈ 0,3° (E)',
    'Tamaño': 'Ø70 × 30 mm (36 con la brida)',
    'Masa': '≈ 180 g con rodamientos (E)',
    'Aplicación': 'Articulaciones del RCM (con motor gimbal)',
    'Compra': 'Pieza fabricable; rodamientos y pasadores en AliExpress',
    'Compatibilidad': 'Entrada: 4 × M3 en Ø25 del rotor GM4108 (E); salida: brida con 4 × M3 en Ø25. Añadir contradisco para equilibrar si vibra.',
  },
  // envolvente construida: carcasa Ø70 (z 0…30) y brida de salida Ø48 hasta z = 36
  dims: { w: 70, d: 70, h: 36 },
  mass: 180,
  price: 'Cotizar (ver enlace): pieza impresa + rodamientos 6704/6806 y pasadores de AliExpress (sin verificar)',
  links: [
    { label: 'AliExpress · rodamientos 6704 y 6806 (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-6704-bearing-6806-bearing.html' },
  ],
  origin: 'Centro de la cara de entrada (lado motor) en el origen; eje en +Z; carcasa Ø70 de z = 0 a 30, excéntrica y rodamiento 6704 en z = 4…10, disco cicloidal en z = 10…16, plato de salida Ø48 con los 6 pasadores en z = 16…19,5, cubo Ø30 en el rodamiento 6806 (z = 20…27) y brida de salida Ø48 de z = 30 a 36.',
  mount: 'Entrada: 4 × M3 en Ø60 para la base del motor y excéntrica con 4 × M3 en Ø25 al rotor (E). Salida: brida Ø48 con 4 × M3 ▽6 en Ø25 y agujero central Ø8 (E).',
  build: (cad) => {
    const R = 35, H = 30;
    // carcasa: perfil (radio, z) revolucionado con la cavidad interior Ø60 y el asiento del 6806 Ø42
    const s = cad.sketch('XZ', 0, undefined, undefined, 'Perfil carcasa');
    s.centerline(0, -2, 0, H + 2);
    s.polyline([[8, 0], [R, 0], [R, H], [21, H], [21, 20], [30, 20], [30, 4], [8, 4]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'horizontal', refs: [pid(8, 0), pid(R, 0)], value: 27, labelX: 21, labelY: -5 });
    s.dimension({ type: 'vertical', refs: [pid(R, 0), pid(R, H)], value: H, labelX: R + 6, labelY: H / 2 });
    const housing = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#2f6f8f', name: 'Carcasa impresa' });
    cad.setMaterial(housing.bodyId, 'pla');
    const tM3 = cad.cylinder({ x: 30 * Math.cos(Math.PI / 4), y: 30 * Math.sin(Math.PI / 4), z: -1, r: 1.3, h: 6, name: 'Taladro M3 entrada' });
    cad.patternCirc({ body: tM3.bodyId, count: 4 });
    cad.combine({ base: housing.bodyId, tool: tM3.bodyId, op: 'cut' });
    // 21 pasadores Ø4 del anillo en Ø60 (z 4…16)
    const pin = cad.cylinder({ x: 30, y: 0, z: 4, r: 2, h: 12, color: '#b9bec5', name: 'Pasador de anillo Ø4' });
    cad.patternCirc({ body: pin.bodyId, count: 21 });
    cad.setMaterial(pin.bodyId, 'steel');
    // excéntrica (e = 1,5) con rodamiento 6704 (20 × 27 × 4)
    const ecc = cad.cylinder({ z: 4, r: 10, h: 12, color: '#c8cdd4', name: 'Excéntrica' });
    cad.moveBody({ body: ecc.bodyId, dx: 1.5 });
    cad.setMaterial(ecc.bodyId, 'aluminum');
    const b6704 = cad.cylinder({ x: 1.5, z: 10.5, r: 13.5, h: 4, color: '#9aa4b0', name: 'Rodamiento 6704' });
    cad.cylinder({ x: 1.5, z: 10, r: 10, h: 5, op: 'remove', body: b6704.bodyId });
    cad.setMaterial(b6704.bodyId, 'steel');
    // disco cicloidal de 20 lóbulos (perfil aproximado por 20 arcos: círculo Ø56 con muescas Ø5 entre lóbulos)
    const sd = cad.sketch('XY', 10, undefined, undefined, 'Disco cicloidal');
    sd.circle(1.5, 0, 28);
    sd.dimension({ type: 'diameter', refs: [sd.entities()[0].id], value: 56, labelX: 30, labelY: 30 });
    const disc = cad.extrude({ sketch: sd.finish(), distance: 6, color: '#e0c060', name: 'Disco cicloidal' });
    cad.setMaterial(disc.bodyId, 'pla');
    const notch = cad.cylinder({ x: 1.5 + 29, y: 0, z: 9, r: 2.6, h: 8, name: 'Muesca' });
    cad.patternCirc({ body: notch.bodyId, count: 20, cx: 1.5, cy: 0 });
    cad.combine({ base: disc.bodyId, tool: notch.bodyId, op: 'cut' });
    cad.cylinder({ x: 1.5, z: 9, r: 13.5, h: 8, op: 'remove', body: disc.bodyId });
    const dh = cad.cylinder({ x: 1.5 + 19, y: 0, z: 9, r: 4.5, h: 8, name: 'Agujero de salida' });
    cad.patternCirc({ body: dh.bodyId, count: 6, cx: 1.5, cy: 0 });
    cad.combine({ base: disc.bodyId, tool: dh.bodyId, op: 'cut' });
    // rodamiento 6806 (30 × 42 × 7) en z 20…27 y brida de salida con 6 pasadores Ø6
    const b6806 = cad.cylinder({ z: 20, r: 21, h: 7, color: '#9aa4b0', name: 'Rodamiento 6806' });
    cad.cylinder({ z: 19.5, r: 15, h: 8, op: 'remove', body: b6806.bodyId });
    cad.setMaterial(b6806.bodyId, 'steel');
    const sf = cad.sketch('XY', 16, undefined, undefined, 'Plato de salida');
    sf.circle(0, 0, 24);
    sf.dimension({ type: 'diameter', refs: [sf.entities()[0].id], value: 48, labelX: 28, labelY: 28 });
    const flange = cad.extrude({ sketch: sf.finish(), distance: 3.5, color: '#2f6f8f', name: 'Brida de salida' });
    cad.cylinder({ z: 19.5, r: 15, h: 10.5, op: 'add', body: flange.bodyId });
    cad.cylinder({ z: 30, r: 24, h: 6, op: 'add', body: flange.bodyId });
    cad.hole({ body: flange.bodyId, x: 0, y: 0, diameter: 8, depth: 0 });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: flange.bodyId, x: 12.5 * Math.cos(a), y: 12.5 * Math.sin(a), diameter: 2.5, depth: 6 });
    }
    cad.setMaterial(flange.bodyId, 'pla');
    const opin = cad.cylinder({ x: 19, y: 0, z: 10, r: 3, h: 9.5, color: '#b9bec5', name: 'Pasador de salida Ø6' });
    cad.patternCirc({ body: opin.bodyId, count: 6 });
    cad.setMaterial(opin.bodyId, 'steel');
  },
};

export default part;
