// Motor gimbal iPower GM5208-24: outrunner BLDC de gimbal grande (24N22P, 0,39 N·m) con eje hueco Ø12,6 y
// encoder AS5048A. Motor del hombro y de los ejes del paralelogramo del brazo de cámara del robot
// quirúrgico CET-QUIR cuando hace falta más par que el GM4108 (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Listados AliExpress «GM5208-24» (2026-10-19, precios en AU$): 0,39 N·m, 24N22P/24N28P según listado,
//    160 g, eje hueco 12,6 mm, encoder AS5048A, 3–6S; AU$54–98 (un listado a AU$167).
//    https://www.aliexpress.com/w/wholesale-GM5208-24-gimbal-motor.html
//  - iFlight iPower (fabricante): https://shop.iflight.com (ficha no abrió: sin verificar)
// ESTIMADO (E): Ø59,5 × 25 (base 3 + campana 20,5 + resalte 1,5), 4 × M3 en Ø32 en base y tapa, 12 ranuras,
// PCB del encoder Ø34 × 1,6 bajo la base; Kv ≈ 55 rpm/V y ≈ 8 Ω por fase.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'gimbal-gm5208',
  category: 'actuador',
  name: 'Motor gimbal iPower GM5208-24',
  vendor: 'iFlight iPower',
  model: 'GM5208-24 · 24N22P · eje hueco Ø12,6 · encoder AS5048A',
  summary: 'Outrunner BLDC de gimbal Ø59,5 × 25 mm (160 g) con 0,39 N·m de par de retención, eje hueco Ø12,6 y encoder AS5048A de 14 bits en la base; funciona de 12 a 24 V. Hombro y ejes del paralelogramo del brazo de cámara del robot quirúrgico, con el reductor cicloidal 20:1 (≈ 7 N·m).',
  specs: {
    'Tipo': 'BLDC outrunner de gimbal, 24N22P',
    'Tensión': '12–24 V (3S–6S)',
    'Par de retención': '0,39 N·m (≈ 7 N·m tras el reductor 20:1)',
    'Kv': '≈ 55 rpm/V (E)',
    'Resistencia de fase': '≈ 8 Ω (E)',
    'Eje': 'Hueco Ø12,6 mm',
    'Encoder': 'AS5048A magnético de 14 bits (SPI/PWM) sobre PCB en la base',
    'Tamaño': 'Ø59,5 × 25 mm (29,6 con el encoder)',
    'Masa': '160 g',
    'Aplicación': 'Hombro y paralelogramo del brazo de cámara',
    'Compra': 'AliExpress (varios vendedores) · iFlight',
    'Precio en AliExpress (2026-10-19)': 'AU$54–98 según vendedor (≈ US$36–65)',
    'Compatibilidad': 'Control FOC con límite de corriente; el par de retención no es par continuo.',
  },
  // envolvente construida: Ø59,5 + cables 6 mm por +X (z 0…25); PCB del encoder y cables hasta z = −4,6
  dims: { w: 65.5, d: 59.5, h: 29.6 },
  mass: 160,
  price: 'AU$54–98 (AliExpress, 2026-10-19; ≈ US$36–65)',
  links: [
    { label: 'AliExpress · GM5208-24 (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-GM5208-24-gimbal-motor.html' },
    { label: 'iFlight iPower (fabricante; sin verificar)', url: 'https://shop.iflight.com' },
  ],
  origin: 'Centro de la cara inferior de la base del estátor en el origen; eje de giro en +Z; base Ø59,5 de z = 0 a 3, campana del rotor hasta z = 23,5 y resalte del eje hueco Ø12,6/Ø19 hasta z = 25; PCB del encoder Ø34 bajo la base; cables trifásicos por +X.',
  mount: 'Base: 4 × M3 ▽4 en Ø32 (45° + k·90°) (E). Rotor: 4 × M3 en Ø32 en la tapa y agujero pasante Ø12,6 (E). El rotor es la salida.',
  build: (cad) => {
    const R = 29.75, RB = 16;
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta base');
    s.circle(0, 0, R);
    s.dimension({ type: 'diameter', refs: [s.entities()[0].id], value: 59.5, labelX: 34, labelY: 34 });
    const base = cad.extrude({ sketch: s.finish(), distance: 3, color: '#2a2d33', name: 'Base del estátor' });
    cad.setMaterial(base.bodyId, 'aluminum');
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: base.bodyId, x: RB * Math.cos(a), y: RB * Math.sin(a), diameter: 2.5, depth: 0 });
    }
    cad.hole({ body: base.bodyId, x: 0, y: 0, diameter: 12.6, depth: 0 });
    const stator = cad.cylinder({ z: 3, r: 27, h: 15, color: '#8a5a2b', name: 'Estátor bobinado' });
    cad.cylinder({ z: 2.5, r: 9.5, h: 16, op: 'remove', body: stator.bodyId });
    cad.setMaterial(stator.bodyId, 'copper');
    const sh = cad.sketch('XZ', 0, undefined, undefined, 'Perfil campana');
    sh.centerline(0, 0, 0, 30);
    sh.polyline([[6.3, 4], [R, 4], [R, 23.5], [9.5, 23.5], [9.5, 25], [6.3, 25]], { closed: true });
    const pid = (x: number, y: number) => sh.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    sh.dimension({ type: 'vertical', refs: [pid(R, 4), pid(R, 23.5)], value: 19.5, labelX: R + 6, labelY: 14 });
    sh.dimension({ type: 'horizontal', refs: [pid(6.3, 25), pid(9.5, 25)], value: 3.2, labelX: 8, labelY: 29 });
    const bell = cad.revolve({ sketch: sh.finish(), axis: sh.entities()[0].id, color: '#1b1d21', name: 'Campana del rotor' });
    cad.cylinder({ z: 3.5, r: 27.5, h: 18.5, op: 'remove', body: bell.bodyId });
    cad.setMaterial(bell.bodyId, 'aluminum');
    const slot = cad.box({ x: R + 0.5, y: 0, z: 10, w: 5, d: 3, h: 9, name: 'Ranura' });
    cad.patternCirc({ body: slot.bodyId, count: 12 });
    cad.combine({ base: bell.bodyId, tool: slot.bodyId, op: 'cut' });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: bell.bodyId, x: RB * Math.cos(a), y: RB * Math.sin(a), diameter: 2.5, depth: 3.5 });
    }
    const pcb = cad.cylinder({ z: -1.6, r: 17, h: 1.6, color: '#1f5a3a', name: 'PCB del encoder' });
    cad.cylinder({ z: -2, r: 9, h: 2.5, op: 'remove', body: pcb.bodyId });
    cad.setMaterial(pcb.bodyId, 'plastic');
    const chip = cad.box({ x: 0, y: -10, z: -2.6, w: 5, d: 4, h: 1, color: '#111', name: 'Chip AS5048A' });
    cad.setMaterial(chip.bodyId, 'plastic');
    const magnet = cad.cylinder({ z: -1.5, r: 8.5, h: 1.5, color: '#4a4f58', name: 'Imán anular' });
    cad.cylinder({ z: -2, r: 6.3, h: 2.5, op: 'remove', body: magnet.bodyId });
    cad.setMaterial(magnet.bodyId, 'steel');
    const cable = cad.box({ x: R + 3, y: 0, z: -4.6, w: 6, d: 6, h: 3, color: '#2a2a2a', name: 'Cables trifásicos' });
    cad.setMaterial(cable.bodyId, 'rubber');
  },
};

export default part;
