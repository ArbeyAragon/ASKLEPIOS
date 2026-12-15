// Módulo encoder magnético AS5600 (ams OSRAM): ángulo absoluto de 12 bits (4 096 pasos) por I²C o salida
// analógica/PWM, con imán diametral Ø6 × 2,5. Encoder barato de los mandos maestros de la consola (cardán de
// orientación y pinza) y de los pedales del robot quirúrgico CET-QUIR (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Listados AliExpress «AS5600 module» (2026-10-19, precios en AU$): módulo de 12 bits con imán radial,
//    AU$1,5–11 según vendedor y cantidad. https://www.aliexpress.com/w/wholesale-AS5600-magnetic-encoder-module.html
//  - ams OSRAM AS5600 (ficha del fabricante; la URL redirige a una nota de prensa: sin verificar):
//    https://ams-osram.com/products/sensor-solutions/position-sensors/ams-as5600-position-sensor
//    Datos de la hoja de datos (de memoria): 12 bits, I²C (dirección fija 0x36), 3,3 o 5 V, SOIC-8 (E).
// ESTIMADO (E): PCB 22 × 20 × 1,6 con dos taladros Ø2,2 a 16 mm, chip SOIC-8 centrado, cabecera de 5 pines
// recta en el borde −Y; imán Ø6 × 2,5; masa ≈ 2,5 g.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'encoder-as5600',
  category: 'electronica',
  name: 'Módulo encoder magnético AS5600',
  vendor: 'ams OSRAM (módulo genérico)',
  model: 'AS5600 · 12 bits · I²C / analógico / PWM · imán diametral Ø6',
  summary: 'Módulo de 22 × 20 mm con el sensor magnético absoluto AS5600: 12 bits (4 096 pasos por vuelta) por I²C, salida analógica o PWM, alimentado a 3,3 o 5 V, con imán diametral Ø6 × 2,5. Encoder económico de los ejes del mando maestro (cardán, pinza) y de los pedales; dirección I²C fija (un bus por sensor o multiplexor).',
  specs: {
    'Resolución': '12 bits (4 096 pasos/vuelta), absoluto',
    'Interfaz': 'I²C (dirección fija 0x36) · analógica · PWM',
    'Alimentación': '3,3 V o 5 V',
    'Imán': 'Diametral Ø6 × 2,5 mm a 0,5–3 mm del chip (E)',
    'Tamaño': '22 × 20 × 1,6 mm (PCB); 10 mm con la cabecera',
    'Taladros': '2 × Ø2,2 a 16 mm (E)',
    'Masa': '≈ 2,5 g (E)',
    'Aplicación': 'Ejes del mando maestro y pedales de la consola',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio en AliExpress (2026-10-19)': 'AU$1,5–11 según vendedor y cantidad (≈ US$1–7)',
    'Compatibilidad': 'Dirección I²C fija: un bus o un multiplexor (TCA9548A) por grupo de sensores; menos resolución y más ruido que el AS5048A.',
  },
  // envolvente construida: PCB 22 × 20 (z 0…1,6), cabecera recta hasta z = −3 y pines hasta z = 8,5, imán hasta z = 6,1
  dims: { w: 22, d: 20, h: 11.5 },
  mass: 2.5,
  price: 'AU$1,5–11 (AliExpress, 2026-10-19; ≈ US$1–7)',
  links: [
    { label: 'AliExpress · módulo AS5600 (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-AS5600-magnetic-encoder-module.html' },
    { label: 'ams OSRAM · AS5600 (sin verificar)', url: 'https://ams-osram.com/products/sensor-solutions/position-sensors/ams-as5600-position-sensor' },
  ],
  origin: 'Centro de la PCB en el origen (cara inferior en z = 0); chip e imán en +Z (cara del imán en z = 3,6…6,1); cabecera recta de 5 pines en el borde −Y con los pines hacia +Z.',
  mount: 'Dos taladros Ø2,2 (M2) a 16 mm en el eje X (E); el eje con el imán debe quedar centrado con el chip (0, 0).',
  build: (cad) => {
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta PCB');
    s.rectCentered(0, 0, 22, 20);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: 22, labelX: 0, labelY: -13 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: 20, labelX: 15, labelY: 0 });
    const pcb = cad.extrude({ sketch: s.finish(), distance: 1.6, color: '#1d4f8a', name: 'PCB' });
    cad.setMaterial(pcb.bodyId, 'plastic');
    cad.hole({ body: pcb.bodyId, x: 8, y: 0, diameter: 2.2, depth: 0 });
    cad.hole({ body: pcb.bodyId, x: -8, y: 0, diameter: 2.2, depth: 0 });
    const chip = cad.box({ x: 0, y: 0, z: 1.6, w: 5, d: 4, h: 1.5, color: '#111', name: 'Chip AS5600' });
    cad.setMaterial(chip.bodyId, 'plastic');
    // cabecera recta de 5 pines (paso 2,54) en el borde −Y
    const hdr = cad.box({ x: 0, y: -8.3, z: 1.6, w: 12.7, d: 2.5, h: 2.5, color: '#111', name: 'Cabecera 5 pines' });
    cad.setMaterial(hdr.bodyId, 'plastic');
    for (let k = 0; k < 5; k++) {
      const pin = cad.box({ x: -5.08 + k * 2.54, y: -8.3, z: -3, w: 0.64, d: 0.64, h: 11.5, color: '#c9a84c', name: 'Pin' });
      cad.setMaterial(pin.bodyId, 'brass');
    }
    const magnet = cad.cylinder({ z: 3.6, r: 3, h: 2.5, color: '#4a4f58', name: 'Imán diametral Ø6' });
    cad.setMaterial(magnet.bodyId, 'steel');
  },
};

export default part;
