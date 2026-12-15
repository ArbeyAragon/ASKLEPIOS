// Motor gimbal iPower GM4108H-120T: outrunner BLDC de alto número de polos y baja KV (24N22P) con eje hueco
// Ø8 y encoder magnético AS5048A opcional en la base. Motor de los dos ejes del RCM (con reductor cicloidal
// 20:1) y del giro (roll) del instrumento del robot quirúrgico CET-QUIR (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Listados AliExpress «GM4108H-120T» (2026-10-19, precios en AU$): Ø47 mm, 24N22P, 137 g, eje hueco 8 mm,
//    versión con encoder AS5048A y carcasa de aluminio; AU$43–98 según vendedor y encoder.
//    https://www.aliexpress.com/w/wholesale-GM4108H-120T-gimbal-motor.html
//  - iFlight iPower (fabricante): https://shop.iflight.com (ficha del GM4108H no abrió: sin verificar)
// ESTIMADO (E): altura total 25,5 (base 3 + campana 21 + resalte 1,5), 4 × M3 en Ø25 en la base y en la tapa,
// 12 ranuras de ventilación, encoder sobre PCB Ø30 × 1,6 bajo la base con imán anular Ø12/Ø8 × 1,5 en el eje hueco;
// resistencia de fase ≈ 11 Ω, Kv ≈ 70 rpm/V (orden de magnitud de los 120T a 24 V), par continuo ≈ 0,25 N·m.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'gimbal-gm4108h',
  category: 'actuador',
  name: 'Motor gimbal iPower GM4108H-120T',
  vendor: 'iFlight iPower',
  model: 'GM4108H-120T · 24N22P · eje hueco Ø8 · encoder AS5048A (opcional)',
  summary: 'Outrunner BLDC de gimbal Ø47 × 25,5 mm (137 g) con 22 polos, bobinado de 120 vueltas para 12–24 V y eje hueco Ø8 para pasar cables o tendones; la versión con encoder AS5048A integra la posición absoluta de 14 bits para el control FOC. Articulaciones del RCM (con reductor cicloidal 20:1) y giro del instrumento del robot quirúrgico.',
  specs: {
    'Tipo': 'BLDC outrunner de gimbal, 24N22P (11 pares de polos)',
    'Tensión': '12–24 V (3S–6S)',
    'Bobinado': '120 vueltas (120T) · ≈ 11 Ω por fase (E)',
    'Kv': '≈ 70 rpm/V (E)',
    'Par continuo': '≈ 0,25 N·m (E); 5 N·m tras el reductor 20:1',
    'Eje': 'Hueco Ø8 mm (pasa cables o tendones)',
    'Encoder': 'AS5048A magnético de 14 bits (SPI/PWM) sobre PCB en la base (opcional)',
    'Tamaño': 'Ø47 × 25,5 mm (30,1 con el encoder)',
    'Masa': '137 g',
    'Aplicación': 'Articulaciones del RCM y roll del instrumento',
    'Compra': 'AliExpress (varios vendedores) · iFlight',
    'Precio en AliExpress (2026-10-19)': 'AU$43–98 según vendedor y encoder (≈ US$29–65)',
    'Compatibilidad': 'Controlar en FOC con corriente limitada: sin reductor el par es bajo y el motor calienta parado.',
  },
  // envolvente construida: Ø47 + cables 6 mm por +X (z 0…25,5); PCB del encoder Ø30 y cables hacia −Z hasta z = −4,6
  dims: { w: 53, d: 47, h: 30.1 },
  mass: 137,
  price: 'AU$43–98 (AliExpress, 2026-10-19; ≈ US$29–65)',
  links: [
    { label: 'AliExpress · GM4108H-120T (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-GM4108H-120T-gimbal-motor.html' },
    { label: 'iFlight iPower (fabricante; sin verificar)', url: 'https://shop.iflight.com' },
  ],
  origin: 'Centro de la cara inferior de la base del estátor en el origen; eje de giro en +Z; base Ø47 de z = 0 a 3, campana del rotor hasta z = 24 y resalte del eje hueco Ø8/Ø14 hasta z = 25,5; PCB del encoder Ø30 bajo la base (z = −1,6…0) con el imán en el eje; cables trifásicos por +X.',
  mount: 'Base: 4 × M3 ▽4 en Ø25 (45° + k·90°) (E). Rotor: 4 × M3 en Ø25 en la tapa y agujero pasante Ø8 (E). El rotor es la salida: se fija a él la brida del reductor o del tambor.',
  build: (cad) => {
    const R = 23.5;
    // base del estátor Ø47 × 3 con 4 × M3 en Ø25
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta base');
    s.circle(0, 0, R);
    s.dimension({ type: 'diameter', refs: [s.entities()[0].id], value: 47, labelX: 28, labelY: 28 });
    const base = cad.extrude({ sketch: s.finish(), distance: 3, color: '#2a2d33', name: 'Base del estátor' });
    cad.setMaterial(base.bodyId, 'aluminum');
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: base.bodyId, x: 12.5 * Math.cos(a), y: 12.5 * Math.sin(a), diameter: 2.5, depth: 0 });
    }
    cad.hole({ body: base.bodyId, x: 0, y: 0, diameter: 8, depth: 0 });
    // estátor (devanado) Ø42 × 15 sobre la base
    const stator = cad.cylinder({ z: 3, r: 21, h: 15, color: '#8a5a2b', name: 'Estátor bobinado' });
    cad.cylinder({ z: 2.5, r: 7, h: 16, op: 'remove', body: stator.bodyId });
    cad.setMaterial(stator.bodyId, 'copper');
    // campana del rotor: perfil (radio, z) revolucionado con 12 ranuras en la falda
    const sh = cad.sketch('XZ', 0, undefined, undefined, 'Perfil campana');
    sh.centerline(0, 0, 0, 30);
    sh.polyline([[4, 4], [R, 4], [R, 24], [7, 24], [7, 25.5], [4, 25.5]], { closed: true });
    const pid = (x: number, y: number) => sh.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    sh.dimension({ type: 'vertical', refs: [pid(R, 4), pid(R, 24)], value: 20, labelX: R + 6, labelY: 14 });
    sh.dimension({ type: 'horizontal', refs: [pid(4, 25.5), pid(7, 25.5)], value: 3, labelX: 5.5, labelY: 29 });
    const bell = cad.revolve({ sketch: sh.finish(), axis: sh.entities()[0].id, color: '#1b1d21', name: 'Campana del rotor' });
    cad.cylinder({ z: 3.5, r: 21.5, h: 19, op: 'remove', body: bell.bodyId });
    cad.setMaterial(bell.bodyId, 'aluminum');
    const slot = cad.box({ x: R + 0.5, y: 0, z: 10, w: 5, d: 2.5, h: 9, name: 'Ranura' });
    cad.patternCirc({ body: slot.bodyId, count: 12 });
    cad.combine({ base: bell.bodyId, tool: slot.bodyId, op: 'cut' });
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      cad.hole({ body: bell.bodyId, x: 12.5 * Math.cos(a), y: 12.5 * Math.sin(a), diameter: 2.5, depth: 3.5 });
    }
    // PCB del encoder Ø30 × 1,6 bajo la base, chip AS5048A e imán diametral en el eje
    const pcb = cad.cylinder({ z: -1.6, r: 15, h: 1.6, color: '#1f5a3a', name: 'PCB del encoder' });
    cad.cylinder({ z: -2, r: 6.5, h: 2.5, op: 'remove', body: pcb.bodyId });
    cad.setMaterial(pcb.bodyId, 'plastic');
    const chip = cad.box({ x: 0, y: -7, z: -2.6, w: 5, d: 4, h: 1, color: '#111', name: 'Chip AS5048A' });
    cad.setMaterial(chip.bodyId, 'plastic');
    const magnet = cad.cylinder({ z: -1.5, r: 6, h: 1.5, color: '#4a4f58', name: 'Imán anular' });
    cad.cylinder({ z: -2, r: 4, h: 2.5, op: 'remove', body: magnet.bodyId });
    cad.setMaterial(magnet.bodyId, 'steel');
    // cables trifásicos por +X
    const cable = cad.box({ x: R + 3, y: 0, z: -4.6, w: 6, d: 6, h: 3, color: '#2a2a2a', name: 'Cables trifásicos' });
    cad.setMaterial(cable.bodyId, 'rubber');
  },
};

export default part;
