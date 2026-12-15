// Fuente de alimentación conmutada 24 V 10 A (240 W, chasis abierto tipo S-240-24 / LRS-350-24): alimentación de
// potencia de los motores de un brazo del robot quirúrgico CET-QUIR (3 fuentes, una por brazo, cortadas por los
// contactos del relé de seguridad) (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Fuente genérica S-240-24 (chasis metálico perforado): 215 × 115 × 50 mm, entrada 110/220 V CA conmutable, salida
//    24 V ajustable ±10 %, 10 A, bornera de 9 posiciones, ventilador o convección según modelo (E).
//  - AliExpress «24V 10A power supply 240W» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-24V-10A-power-supply-240W.html
// ESTIMADO (E): precio orientativo AU$20–35 (sin verificar); masa ≈ 700 g; 4 taladros M4 en la base (190 × 50) (E).
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'fuente-24v-10a',
  category: 'electronica',
  name: 'Fuente conmutada 24 V 10 A (240 W)',
  vendor: 'Genérico (tipo S-240-24)',
  model: 'S-240-24 · 110/220 V CA → 24 V CC 10 A · chasis abierto',
  summary: 'Fuente conmutada de chasis metálico perforado de 215 × 115 × 50 mm: entrada 110/220 V CA, salida 24 V (ajustable ±10 %) y 10 A, bornera de tornillo de 9 posiciones y LED de salida. Una por brazo: alimenta los motores gimbal y los frenos a través de los contactos del relé de seguridad; la electrónica de control va en una fuente aparte.',
  specs: {
    'Entrada': '110 / 220 V CA (selector), 50/60 Hz',
    'Salida': '24 V CC ajustable ±10 % · 10 A · 240 W',
    'Protecciones': 'Sobrecarga, sobretensión y cortocircuito (rearme automático) (E)',
    'Conexiones': 'Bornera de tornillo de 9 posiciones (L, N, tierra, 3 × V−, 3 × V+)',
    'Refrigeración': 'Convección o ventilador según modelo (E)',
    'Tamaño': '215 × 115 × 50 mm',
    'Masa': '≈ 700 g (E)',
    'Aplicación': 'Potencia de los motores de un brazo (una fuente por brazo)',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio orientativo': 'AU$20–35 (sin verificar)',
    'Compatibilidad': 'Cortar la salida de 24 V (no la entrada) con los contactos de seguridad para que el freno actúe de inmediato; condensador de 2 200 µF en el bus de los motores.',
  },
  // envolvente construida: chasis 215 (X) × 115 (Y) × 50 (Z) con los tornillos de la bornera 1 mm por −Y
  dims: { w: 215, d: 116, h: 50 },
  mass: 700,
  price: 'AU$20–35 (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · fuente 24 V 10 A 240 W (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-24V-10A-power-supply-240W.html' },
  ],
  origin: 'Centro de la base en el origen; largo (215) en X, ancho (115) en Y, altura (50) en +Z; bornera de 9 posiciones en la cara −Y (extremo −X), potenciómetro de ajuste y LED junto a ella; rejilla de ventilación en la tapa y los laterales.',
  mount: 'Cuatro taladros M4 en 190 × 50 en la base (E); montar en vertical o con 30 mm libres sobre la tapa para la convección; bornera accesible por −Y.',
  build: (cad) => {
    const L = 215, W = 115, H = 50;
    // chasis: planta acotada 215 × 115 y extrusión 50; la tapa y los laterales llevan ranuras de ventilación
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta chasis');
    s.rectCentered(0, 0, L, W);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: L, labelX: 0, labelY: -70 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: W, labelX: 125, labelY: 0 });
    const chassis = cad.extrude({ sketch: s.finish(), distance: H, color: '#b9bec5', name: 'Chasis perforado' });
    cad.setMaterial(chassis.bodyId, 'aluminum');
    for (const [x, y] of [[-95, -25], [95, -25], [95, 25], [-95, 25]]) cad.hole({ body: chassis.bodyId, x, y, diameter: 4.3, depth: 3 });
    // ranuras de ventilación en la tapa (12) y en el lateral +X (6)
    const vent = cad.box({ x: 20, y: 0, z: H - 2, w: 3, d: 90, h: 3, name: 'Ranura' });
    for (let k = 1; k < 12; k++) cad.box({ x: 20 + k * 7, y: 0, z: H - 2, w: 3, d: 90, h: 3, op: 'add', body: vent.bodyId });
    for (let k = 0; k < 6; k++) cad.box({ x: L / 2, y: -35 + k * 14, z: 12, w: 3, d: 3, h: 26, op: 'add', body: vent.bodyId });
    cad.combine({ base: chassis.bodyId, tool: vent.bodyId, op: 'cut' });
    // rebaje de la bornera en la cara −Y (extremo −X): bornera negra de 9 posiciones con tornillos
    cad.box({ x: -60, y: -W / 2 + 6, z: 12, w: 90, d: 12.5, h: 26, op: 'remove', body: chassis.bodyId });
    const tb = cad.box({ x: -60, y: -W / 2 + 6, z: 14, w: 86, d: 12, h: 22, color: '#1c1f26', name: 'Bornera 9 posiciones' });
    cad.setMaterial(tb.bodyId, 'plastic');
    for (let k = 0; k < 9; k++) {
      const sc = cad.cylinder({ x: -98 + k * 9.5, y: -W / 2 + 0.5, z: 25, r: 2.2, h: 1, axis: 'y', color: '#c8cdd4', name: 'Tornillo de borne' });
      cad.setMaterial(sc.bodyId, 'steel');
    }
    // potenciómetro de ajuste y LED de salida
    const pot = cad.cylinder({ x: 5, y: -W / 2 + 0.5, z: 25, r: 2.5, h: 1, axis: 'y', color: '#2d6be0', name: 'Ajuste V' });
    cad.setMaterial(pot.bodyId, 'plastic');
    const led = cad.cylinder({ x: 14, y: -W / 2 + 0.5, z: 25, r: 1.5, h: 1, axis: 'y', color: '#2ecc40', name: 'LED de salida' });
    cad.setMaterial(led.bodyId, 'glass');
    // etiqueta de características en la tapa
    const label = cad.box({ x: -40, y: 10, z: H, w: 80, d: 60, h: 0.3, color: '#f0f0f0', name: 'Etiqueta' });
    cad.setMaterial(label.bodyId, 'plastic');
  },
};

export default part;
