// Pedal de pie industrial momentáneo (carcasa de aluminio con capota, 1 NA + 1 NC, 10 A): los tres pedales de la
// consola del robot quirúrgico CET-QUIR (embrague, cámara y electrobisturí simulado) (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Pedal industrial genérico tipo TFS-1 / EKW-5A-B con capota: ≈ 230 × 95 × 100 mm, carcasa de aluminio fundido,
//    microinterruptor de 1 NA + 1 NC 10 A / 250 V, cable de 2 m, 4 taladros Ø5 en la base (E).
//  - AliExpress «industrial foot pedal switch momentary» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-industrial-foot-pedal-switch-momentary.html
// ESTIMADO (E): precio orientativo AU$10–25 (sin verificar); masa ≈ 900 g; fuerza de accionamiento ≈ 20 N, carrera 15°.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'pedal-industrial',
  category: 'electronica',
  name: 'Pedal de pie industrial momentáneo con capota',
  vendor: 'Genérico (tipo TFS-1 / EKW-5A-B)',
  model: 'Pedal momentáneo · 1 NA + 1 NC · 10 A · aluminio con capota · cable 2 m',
  summary: 'Pedal de pie industrial de aluminio fundido con capota protectora y microinterruptor momentáneo de 1 NA + 1 NC (10 A): 230 × 95 × 100 mm, ≈ 20 N para accionarlo y 15° de carrera. Tres en la consola: embrague (desacopla mandos e instrumentos), control de cámara y electrobisturí simulado; la capota evita pisadas accidentales.',
  specs: {
    'Función': 'Momentáneo (vuelve por resorte), 1 NA + 1 NC',
    'Contactos': '10 A / 250 V CA · 24 V CC sin problema (E)',
    'Fuerza / carrera': '≈ 20 N · 15° (E)',
    'Carcasa': 'Aluminio fundido con capota antipisada y suela antideslizante',
    'Cable': '2 m, 3 hilos (E)',
    'Tamaño': '230 × 95 × 100 mm',
    'Masa': '≈ 900 g (E)',
    'Aplicación': 'Pedales de la consola (embrague, cámara, electro simulado)',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio orientativo': 'AU$10–25 (sin verificar)',
    'Compatibilidad': 'Leer NA y NC a la vez (coherencia) en el supervisor; el embrague debe ser pulsar-para-mover, nunca enclavado.',
  },
  // envolvente construida: base 230 (Y) × 90 (X) con la capota hasta z = 100 y el cable 15 mm por −Y
  dims: { w: 95, d: 245, h: 100 },
  mass: 900,
  price: 'AU$10–25 (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · pedal industrial momentáneo (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-industrial-foot-pedal-switch-momentary.html' },
  ],
  origin: 'Centro de la base en el origen (suelo en z = 0); largo (230) en Y con el talón del pedal en −Y y la capota sobre el extremo +Y; el pedal sube hacia +Y y gira sobre un eje paralelo a X en el talón; cable por −Y.',
  mount: 'Apoyo libre en el suelo con suela de goma o 4 taladros Ø5 en 200 × 70 en la base (E) para fijarlo a la tarima de la consola.',
  build: (cad) => {
    const W = 90, L = 230;
    // base de aluminio: planta 90 × 230 acotada, extruida 12
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta base');
    s.rectCentered(0, 0, W, L);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.filletBetween(inf, der, 8).filletBetween(der, sup, 8).filletBetween(sup, izq, 8).filletBetween(izq, inf, 8);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: W, labelX: 0, labelY: -125 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: L, labelX: 58, labelY: 0 });
    const base = cad.extrude({ sketch: s.finish(), distance: 12, color: '#8d9299', name: 'Base de aluminio' });
    for (const [x, y] of [[-35, -100], [35, -100], [35, 100], [-35, 100]]) cad.hole({ body: base.bodyId, x, y, diameter: 5, depth: 0 });
    cad.setMaterial(base.bodyId, 'aluminum');
    const sole = cad.box({ x: 0, y: 0, z: -3, w: W - 10, d: L - 10, h: 3, color: '#1c1c1c', name: 'Suela antideslizante' });
    cad.setMaterial(sole.bodyId, 'rubber');
    // pedal: perfil lateral (Y, Z) en cuña, acotado y extruido 80 en X (simétrico), articulado en el talón (y = −95)
    const sp = cad.sketch('YZ', 0, undefined, undefined, 'Perfil pedal');
    sp.polyline([[18, -95], [18, 60], [50, 60], [55, 55], [55, -90], [50, -95]], { closed: true });
    const pid = (x: number, y: number) => sp.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    sp.dimension({ type: 'horizontal', refs: [pid(18, -95), pid(50, -95)], value: 32, labelX: 34, labelY: -100 });
    sp.dimension({ type: 'vertical', refs: [pid(18, -95), pid(18, 60)], value: 155, labelX: 12, labelY: -20 });
    const pedal = cad.extrude({ sketch: sp.finish(), distance: 80, direction: 'symmetric', color: '#2a2d33', name: 'Pedal' });
    cad.setMaterial(pedal.bodyId, 'aluminum');
    const tread = cad.box({ x: 0, y: -15, z: 55, w: 70, d: 140, h: 2, color: '#1c1c1c', name: 'Goma del pedal' });
    cad.setMaterial(tread.bodyId, 'rubber');
    const hinge = cad.cylinder({ x: 0, y: -90, z: 24, r: 4, h: 88, axis: 'x', color: '#c8cdd4', name: 'Eje del pedal' });
    cad.setMaterial(hinge.bodyId, 'steel');
    // capota: perfil lateral (Y, Z) en arco sobre el extremo +Y, extruido 95 en X
    const sc = cad.sketch('YZ', 0, undefined, undefined, 'Perfil capota');
    sc.polyline([[12, 115], [12, 70], [70, 70], [95, 85], [100, 105], [100, 115]], { closed: true });
    const cid = (x: number, y: number) => sc.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    sc.dimension({ type: 'horizontal', refs: [cid(12, 70), cid(100, 70)], value: 88, labelX: 56, labelY: 64 });
    sc.dimension({ type: 'vertical', refs: [cid(12, 115), cid(100, 115)], value: 45, labelX: 120, labelY: 92 });
    const hood = cad.extrude({ sketch: sc.finish(), distance: 95, direction: 'symmetric', color: '#8d9299', name: 'Capota' });
    cad.box({ x: 0, y: 92, z: 10, w: 85, d: 50, h: 85, op: 'remove', body: hood.bodyId });
    cad.setMaterial(hood.bodyId, 'aluminum');
    // prensaestopas y cable por −Y
    const gland = cad.cylinder({ x: 0, y: -117, z: 6, r: 5, h: 6, axis: 'y', color: '#1c1f26', name: 'Prensaestopas' });
    cad.setMaterial(gland.bodyId, 'plastic');
    const cable = cad.cylinder({ x: 0, y: -126, z: 6, r: 3, h: 12, axis: 'y', color: '#2a2a2a', name: 'Cable 3 hilos' });
    cad.setMaterial(cable.bodyId, 'rubber');
  },
};

export default part;
