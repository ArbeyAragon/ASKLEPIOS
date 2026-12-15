// Motor paso a paso NEMA17 17HS4401 (1,7 A, 40 N·cm) con reductor planetario 19:1 (dos etapas, 19,2:1 nominal):
// accionamiento de inserción del instrumento del robot quirúrgico CET-QUIR por correa GT2 sobre la guía MGN12
// (src/core/examples/quirurgico). Con polea de 20T (Ø12,7) un paso completo son 0,01 mm de carro.
// Fuentes de datos:
//  - 17HS4401 (genérico): 42,3 × 42,3 × 40 mm, 1,7 A/fase, 40 N·cm, eje Ø5; reductor planetario NEMA17 19:1
//    genérico: Ø36 × 38 mm, eje de salida Ø8 D con chaveta plana, 4 × M3 en Ø28 (patrón habitual de los
//    reductores NEMA17 planetarios) (E).
//  - AliExpress «NEMA17 planetary gearbox 19:1» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-NEMA17-planetary-gearbox-19-1-stepper.html
// ESTIMADO (E): precio orientativo AU$45–70 (sin verificar); masa 280 g del motor + 220 g del reductor; par de salida
// ≈ 5 N·m (limitado por el reductor, no por 19 × 0,4 N·m); holgura del reductor ≈ 1°.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'nema17-planetario-19',
  category: 'actuador',
  name: 'NEMA17 17HS4401 con reductor planetario 19:1',
  vendor: 'Genérico (AliExpress)',
  model: '17HS4401 (1,7 A · 40 N·cm) + planetario 19,2:1 · eje Ø8 D',
  summary: 'Motor paso a paso NEMA17 de 1,7 A y 40 N·cm con reductor planetario de dos etapas 19,2:1: ≈ 5 N·m de salida (límite del reductor) con 0,09° por paso completo y eje Ø8 con chaveta plana. Mueve por correa GT2 el carro de inserción del instrumento sobre la guía MGN12: 0,01 mm de carro por paso con polea 20T.',
  specs: {
    'Motor': 'NEMA17 17HS4401 · 1,8°/paso · 1,7 A/fase · 40 N·cm · 1,5 Ω / 2,8 mH',
    'Reductor': 'Planetario de dos etapas 19,2:1 (≈ 19:1), holgura ≈ 1° (E)',
    'Par de salida': '≈ 5 N·m (límite del reductor) (E)',
    'Resolución': '0,094° por paso completo (0,01 mm de carro con polea 20T)',
    'Eje de salida': 'Ø8 × 20 mm con chaveta plana (D) (E)',
    'Tamaño': '42,3 × 42,3 × 78 mm sin el eje (motor 40 + reductor 38)',
    'Masa': '≈ 500 g (motor 280 + reductor 220) (E)',
    'Aplicación': 'Inserción del instrumento (correa GT2 + guía MGN12)',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio orientativo': 'AU$45–70 (sin verificar)',
    'Compatibilidad': 'Driver TMC2209 o similar a 24 V; limitar la corriente al 70 % en reposo; detectar colisiones por sensor, el motor paso a paso no la detecta.',
  },
  // envolvente construida: cuerpo 42,3 × 42,3 (conector 8 mm por +X) de z = −78 a 0 y eje Ø8 hasta z = 20
  dims: { w: 50.3, d: 42.3, h: 98 },
  mass: 500,
  price: 'AU$45–70 (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · NEMA17 planetario 19:1 (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-NEMA17-planetary-gearbox-19-1-stepper.html' },
  ],
  origin: 'Centro de la cara frontal del reductor en el origen; eje de salida en +Z (resalte Ø22 hasta z = 2 y eje Ø8 D hasta z = 20); reductor Ø36 de z = −38 a 0 con brida cuadrada 42,3, motor 42,3 × 42,3 de z = −78 a −38; conector del motor en la cara +X.',
  mount: 'Brida frontal del reductor: 4 × M3 ▽6 en Ø28 (45° + k·90°) (E) y resalte de centrado Ø22 × 2; eje Ø8 con plano para la polea GT2 20T de 8 mm de agujero con prisionero.',
  build: (cad) => {
    const S = 42.3, HM = 40, HG = 38;
    // motor: planta cuadrada 42,3 con esquinas achaflanadas, extruida 40 (z −78…−38)
    const s = cad.sketch('XY', -HM - HG, undefined, undefined, 'Planta motor');
    s.rectCentered(0, 0, S, S);
    const l = s.entities().map((e) => e.id);
    s.chamfer(5);
    s.dimension({ type: 'lineLine', refs: [l[3], l[1]], value: S, labelX: 0, labelY: -28 });
    s.dimension({ type: 'lineLine', refs: [l[0], l[2]], value: S, labelX: 28, labelY: 0 });
    const motor = cad.extrude({ sketch: s.finish(), distance: HM, color: '#1b1d21', name: 'Motor 17HS4401' });
    cad.setMaterial(motor.bodyId, 'steel');
    // tapas de aluminio del motor (3 mm) y conector de 4 pines en +X
    const cap1 = cad.box({ x: 0, y: 0, z: -HM - HG, w: S, d: S, h: 3, color: '#c8cdd4', name: 'Tapa trasera' });
    cad.setMaterial(cap1.bodyId, 'aluminum');
    const con = cad.box({ x: S / 2 + 4, y: 0, z: -HM - HG + 8, w: 8, d: 15, h: 8, color: '#f0f0f0', name: 'Conector 4 pines' });
    cad.setMaterial(con.bodyId, 'plastic');
    // reductor: brida cuadrada 42,3 × 8 contra el motor y cuerpo Ø36 hasta la cara frontal; 4 × M3 en Ø28
    const flange = cad.box({ x: 0, y: 0, z: -HG, w: S, d: S, h: 8, color: '#c8cdd4', name: 'Brida del reductor' });
    cad.setMaterial(flange.bodyId, 'aluminum');
    const sg = cad.sketch('XZ', 0, undefined, undefined, 'Perfil reductor');
    sg.centerline(0, -HG - 2, 0, 24);
    sg.polyline([[0, -HG + 8], [18, -HG + 8], [18, 0], [11, 0], [11, 2], [0, 2]], { closed: true });
    const pid = (x: number, y: number) => sg.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    sg.dimension({ type: 'horizontal', refs: [pid(0, 0), pid(18, 0)], value: 18, labelX: 9, labelY: -6 });
    sg.dimension({ type: 'vertical', refs: [pid(18, -HG + 8), pid(18, 0)], value: HG - 8, labelX: 24, labelY: -15 });
    const gear = cad.revolve({ sketch: sg.finish(), axis: sg.entities()[0].id, color: '#b9bec5', name: 'Reductor planetario' });
    cad.setMaterial(gear.bodyId, 'steel');
    const tM3 = cad.cylinder({ x: 14 * Math.cos(Math.PI / 4), y: 14 * Math.sin(Math.PI / 4), z: -6, r: 1.3, h: 7, name: 'Taladro M3' });
    cad.patternCirc({ body: tM3.bodyId, count: 4 });
    cad.combine({ base: gear.bodyId, tool: tM3.bodyId, op: 'cut' });
    // eje de salida Ø8 × 18 con plano de 1 mm
    const shaft = cad.cylinder({ z: 2, r: 4, h: 18, color: '#9aa3ad', name: 'Eje Ø8 D' });
    cad.box({ x: 4, y: 0, z: 6, w: 2, d: 10, h: 15, op: 'remove', body: shaft.bodyId });
    cad.setMaterial(shaft.bodyId, 'steel');
  },
};

export default part;
