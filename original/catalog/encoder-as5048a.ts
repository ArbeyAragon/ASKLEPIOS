// Módulo encoder magnético AS5048A (ams OSRAM): ángulo absoluto de 14 bits (16 384 pasos) por SPI o PWM con
// imán diametral Ø6 × 2,5 sobre el eje. Realimentación de los 4 motores de tendón (eda-quir-tendon) y de los
// capstans del instrumento del robot quirúrgico CET-QUIR (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Listados AliExpress «AS5048A module» (2026-10-19, precios en AU$): módulo PWM/SPI de 14 bits con imán;
//    AU$11–26 según vendedor. https://www.aliexpress.com/w/wholesale-AS5048A-magnetic-encoder-module.html
//  - ams OSRAM AS5048A (ficha del fabricante; la URL redirige a una nota de prensa: sin verificar):
//    https://ams-osram.com/products/sensor-solutions/position-sensors/ams-as5048a-high-resolution-position-sensor
//    Datos de la hoja de datos (de memoria): 14 bits, SPI 4 hilos / PWM, 3,3 o 5 V, TSSOP-14, hasta 10 krpm (E).
// ESTIMADO (E): PCB 21,5 × 21,5 × 1,6 con dos taladros Ø2,2 a 16 mm, chip TSSOP-14 centrado, cabecera de
// 6 pines acodada en el borde −Y; imán Ø6 × 2,5 a 1 mm sobre el chip; masa ≈ 3 g.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'encoder-as5048a',
  category: 'electronica',
  name: 'Módulo encoder magnético AS5048A',
  vendor: 'ams OSRAM (módulo genérico)',
  model: 'AS5048A · 14 bits · SPI / PWM · imán diametral Ø6',
  summary: 'Módulo de 21,5 × 21,5 mm con el sensor magnético absoluto AS5048A: 14 bits (16 384 pasos por vuelta) por SPI de 4 hilos o PWM, alimentado a 3,3 o 5 V, con imán diametral Ø6 × 2,5 en el extremo del eje. Realimentación de posición de los motores de tendón y los capstans del instrumento.',
  specs: {
    'Resolución': '14 bits (16 384 pasos/vuelta), absoluto',
    'Interfaz': 'SPI de 4 hilos (hasta 10 MHz) · PWM',
    'Alimentación': '3,3 V o 5 V',
    'Imán': 'Diametral Ø6 × 2,5 mm a 0,5–2 mm del chip (E)',
    'Velocidad máx.': 'Hasta ≈ 10 000 rpm (E)',
    'Tamaño': '21,5 × 21,5 × 1,6 mm (PCB); 10 mm con la cabecera',
    'Taladros': '2 × Ø2,2 a 16 mm (E)',
    'Masa': '≈ 3 g (E)',
    'Aplicación': 'Encoder de los motores de tendón (eda-quir-tendon)',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio en AliExpress (2026-10-19)': 'AU$11–26 según vendedor (≈ US$7–17)',
    'Compatibilidad': 'Centrar el imán con el eje (< 0,25 mm) y respetar la distancia; SPI compartido con selección CS por canal.',
  },
  // envolvente construida: PCB 21,5 × 21,5 (z 0…1,6) con cabecera hasta z = −6,4 e imán hasta z = 6,1
  dims: { w: 21.5, d: 26.3, h: 12.5 },
  mass: 3,
  price: 'AU$11–26 (AliExpress, 2026-10-19; ≈ US$7–17)',
  links: [
    { label: 'AliExpress · módulo AS5048A (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-AS5048A-magnetic-encoder-module.html' },
    { label: 'ams OSRAM · AS5048A (sin verificar)', url: 'https://ams-osram.com/products/sensor-solutions/position-sensors/ams-as5048a-high-resolution-position-sensor' },
  ],
  origin: 'Centro de la PCB en el origen (cara inferior en z = 0); el chip y el imán están en +Z: la cara del imán queda en z = 3,6…6,1 (eje del motor por +Z hacia la PCB); cabecera de 6 pines por −Y bajo la placa.',
  mount: 'Dos taladros Ø2,2 (M2) a 16 mm en el eje X (E); el eje del motor debe quedar centrado con el chip (0, 0) y el imán a ≈ 1 mm del encapsulado.',
  build: (cad) => {
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta PCB');
    s.rectCentered(0, 0, 21.5, 21.5);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: 21.5, labelX: 0, labelY: -14 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: 21.5, labelX: 15, labelY: 0 });
    const pcb = cad.extrude({ sketch: s.finish(), distance: 1.6, color: '#1f5a3a', name: 'PCB' });
    cad.setMaterial(pcb.bodyId, 'plastic');
    cad.hole({ body: pcb.bodyId, x: 8, y: 0, diameter: 2.2, depth: 0 });
    cad.hole({ body: pcb.bodyId, x: -8, y: 0, diameter: 2.2, depth: 0 });
    const chip = cad.box({ x: 0, y: 0, z: 1.6, w: 5, d: 4.4, h: 1, color: '#111', name: 'Chip AS5048A' });
    cad.setMaterial(chip.bodyId, 'plastic');
    // cabecera acodada de 6 pines por −Y (paso 2,54) bajo la placa
    const hdr = cad.box({ x: 0, y: -8.5, z: -6.4, w: 15.3, d: 2.5, h: 6.4, color: '#111', name: 'Cabecera 6 pines' });
    cad.setMaterial(hdr.bodyId, 'plastic');
    const pins = cad.box({ x: 0, y: -12.5, z: -4.4, w: 13.3, d: 6, h: 0.64, color: '#c9a84c', name: 'Pines' });
    cad.setMaterial(pins.bodyId, 'brass');
    // imán diametral Ø6 × 2,5 a 1 mm sobre el chip (se monta en el eje)
    const magnet = cad.cylinder({ z: 3.6, r: 3, h: 2.5, color: '#4a4f58', name: 'Imán diametral Ø6' });
    cad.setMaterial(magnet.bodyId, 'steel');
  },
};

export default part;
