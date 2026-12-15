// Motor gimbal iPower GM2804 (GBM2804H-100T): outrunner BLDC pequeño de gimbal con encoder AS5048A integrado.
// Motor de cada uno de los 4 tendones (muñeca pitch/yaw y dos mordazas) del instrumento del robot quirúrgico
// CET-QUIR: mueve el tambor Ø10 del tendón de nitinol (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Listados AliExpress «GM2804 encoder» (2026-10-19, precios en AU$): 250 g·cm (≈ 25 mN·m), encoder AS5048A,
//    eje 6,5 mm, carcasa de aluminio, 2–3S; AU$20–70 según vendedor.
//    https://www.aliexpress.com/w/wholesale-GM2804-gimbal-motor-encoder.html
//  - iFlight iPower (fabricante): https://shop.iflight.com (ficha no abrió: sin verificar)
// ESTIMADO (E): Ø35 × 22 (base 2,5 + campana 18 + eje), 12N14P, 4 × M2,5 en Ø19 en la base y la tapa,
// 12 ranuras, PCB del encoder Ø25 × 1,6 bajo la base con imán diametral Ø6 en el eje; ≈ 40 g; Kv ≈ 110 rpm/V.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'gimbal-gm2804',
  category: 'actuador',
  name: 'Motor gimbal iPower GM2804 con encoder',
  vendor: 'iFlight iPower',
  model: 'GBM2804H-100T · 12N14P · encoder AS5048A',
  summary: 'Outrunner BLDC de gimbal Ø35 × 22 mm (≈ 40 g) con 250 g·cm de par y encoder AS5048A de 14 bits integrado bajo la base; funciona a 7–12 V. Mueve el tambor Ø10 de cada tendón de nitinol del instrumento (pitch, yaw y mordazas): 25 mN·m en Ø10 son ≈ 5 N de tensión de tendón.',
  specs: {
    'Tipo': 'BLDC outrunner de gimbal, 12N14P (E)',
    'Tensión': '7–12 V (2S–3S)',
    'Par': '250 g·cm ≈ 25 mN·m (≈ 5 N en el tambor Ø10)',
    'Kv': '≈ 110 rpm/V (E)',
    'Eje': 'Ø6,5 mm (E) con el imán del encoder en la base',
    'Encoder': 'AS5048A magnético de 14 bits (SPI/PWM) integrado',
    'Tamaño': 'Ø35 × 22 mm (25,8 con el encoder)',
    'Masa': '≈ 40 g (E)',
    'Aplicación': 'Motor de tendón del instrumento (4 por instrumento)',
    'Compra': 'AliExpress (varios vendedores) · iFlight',
    'Precio en AliExpress (2026-10-19)': 'AU$20–70 según vendedor (≈ US$13–46)',
    'Compatibilidad': 'Control FOC de baja corriente (DRV8313 o similar); la tensión de tendón se mide con célula de carga.',
  },
  // envolvente construida: Ø35 + cables 5 mm por +X (z 0…22); PCB del encoder y cables hasta z = −3,8
  dims: { w: 40, d: 35, h: 25.8 },
  mass: 40,
  price: 'AU$20–70 (AliExpress, 2026-10-19; ≈ US$13–46)',
  links: [
    { label: 'AliExpress · GM2804 con encoder (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-GM2804-gimbal-motor-encoder.html' },
    { label: 'iFlight iPower (fabricante; sin verificar)', url: 'https://shop.iflight.com' },
  ],
  origin: 'Centro de la cara inferior de la base del estátor en el origen; eje de giro en +Z; base Ø35 de z = 0 a 2,5, campana del rotor hasta z = 20,5 y resalte del eje hasta z = 22; PCB del encoder Ø25 bajo la base; cables por +X.',
  mount: 'Base: 4 × M2,5 ▽3 en Ø19 (45° + k·90°) (E). Rotor: 4 × M2,5 en Ø19 en la tapa (E) para el tambor del tendón.',
  build: (cad) => {
    const R = 17.5, RB = 9.5;
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta base');
    s.circle(0, 0, R);
    s.dimension({ type: 'diameter', refs: [s.entities()[0].id], value: 35, labelX: 21, labelY: 21 });
    const base = cad.extrude({ sketch: s.finish(), distance: 2.5, color: '#2a2d33', name: 'Base del estátor' });
    cad.setMaterial(base.bodyId, 'aluminum');
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: base.bodyId, x: RB * Math.cos(a), y: RB * Math.sin(a), diameter: 2.1, depth: 0 });
    }
    cad.hole({ body: base.bodyId, x: 0, y: 0, diameter: 7, depth: 0 });
    const stator = cad.cylinder({ z: 2.5, r: 15.5, h: 12, color: '#8a5a2b', name: 'Estátor bobinado' });
    cad.cylinder({ z: 2, r: 4.5, h: 13, op: 'remove', body: stator.bodyId });
    cad.setMaterial(stator.bodyId, 'copper');
    const sh = cad.sketch('XZ', 0, undefined, undefined, 'Perfil campana');
    sh.centerline(0, 0, 0, 26);
    sh.polyline([[0, 3.5], [R, 3.5], [R, 20.5], [3.25, 20.5], [3.25, 22], [0, 22]], { closed: true });
    const pid = (x: number, y: number) => sh.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    sh.dimension({ type: 'vertical', refs: [pid(R, 3.5), pid(R, 20.5)], value: 17, labelX: R + 6, labelY: 12 });
    sh.dimension({ type: 'horizontal', refs: [pid(0, 22), pid(3.25, 22)], value: 3.25, labelX: 2, labelY: 25.5 });
    const bell = cad.revolve({ sketch: sh.finish(), axis: sh.entities()[0].id, color: '#1b1d21', name: 'Campana del rotor' });
    cad.cylinder({ z: 3, r: 16, h: 15.5, op: 'remove', body: bell.bodyId });
    cad.setMaterial(bell.bodyId, 'aluminum');
    // eje Ø6,5 que atraviesa el estátor hasta el imán del encoder
    const shaft = cad.cylinder({ z: 0.5, r: 3.25, h: 18, color: '#9aa3ad', name: 'Eje Ø6,5' });
    cad.setMaterial(shaft.bodyId, 'steel');
    const slot = cad.box({ x: R + 0.5, y: 0, z: 8, w: 5, d: 2, h: 7, name: 'Ranura' });
    cad.patternCirc({ body: slot.bodyId, count: 12 });
    cad.combine({ base: bell.bodyId, tool: slot.bodyId, op: 'cut' });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: bell.bodyId, x: RB * Math.cos(a), y: RB * Math.sin(a), diameter: 2.1, depth: 3 });
    }
    const pcb = cad.cylinder({ z: -1.6, r: 12.5, h: 1.6, color: '#1f5a3a', name: 'PCB del encoder' });
    cad.setMaterial(pcb.bodyId, 'plastic');
    const chip = cad.box({ x: 0, y: 0, z: -2.6, w: 5, d: 4, h: 1, color: '#111', name: 'Chip AS5048A' });
    cad.setMaterial(chip.bodyId, 'plastic');
    const magnet = cad.cylinder({ z: -0.5, r: 3, h: 1, color: '#4a4f58', name: 'Imán diametral Ø6' });
    cad.setMaterial(magnet.bodyId, 'steel');
    const cable = cad.box({ x: R + 2.5, y: 0, z: -3.8, w: 5, d: 5, h: 2.2, color: '#2a2a2a', name: 'Cables trifásicos' });
    cad.setMaterial(cable.bodyId, 'rubber');
  },
};

export default part;
