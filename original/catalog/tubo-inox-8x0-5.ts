// Tubo de acero inoxidable 316 Ø8 × 0,5 mm (interior Ø7) de 500 mm: vástago del instrumento Ø8 × 350 del robot
// quirúrgico CET-QUIR (se corta a 350; el resto sirve para el eje del endoscopio o repuestos). Por dentro pasan
// las cuatro vainas PTFE con los tendones de nitinol; la muñeca de rodillo se engasta en el extremo distal
// (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Tubo capilar de precisión 316/316L Ø8 × 0,5 (sin soldadura, recocido brillante): tolerancia ±0,05 mm, longitud
//    de venta 250 / 500 / 1000 mm; masa 0,094 kg/m (E).
//  - AliExpress «316 stainless steel tube 8mm 0.5mm wall» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-316-stainless-steel-tube-8mm-0.5mm-wall.html
// ESTIMADO (E): precio orientativo AU$5–12 el tramo de 500 mm (sin verificar). Rigidez: I = π(8⁴ − 7⁴)/64 = 83,2 mm⁴,
// EI ≈ 16 N·m² → flecha de 1 N en el extremo de un voladizo de 300 mm ≈ 0,56 mm (de ahí el error de punta).
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'tubo-inox-8x0-5',
  category: 'estructura',
  name: 'Tubo inox 316 Ø8 × 0,5 × 500 mm (vástago del instrumento)',
  vendor: 'Genérico (AliExpress)',
  model: 'AISI 316L sin soldadura · Ø8 × 0,5 (Øint 7) · 500 mm',
  summary: 'Tubo capilar de acero inoxidable 316L sin soldadura de Ø8 exterior y 0,5 mm de pared (Ø7 interior), tramo de 500 mm: vástago del instrumento laparoscópico (se corta a 350 mm) por cuyo interior pasan las cuatro vainas PTFE con los tendones. EI ≈ 16 N·m²: 1 N en la punta de un voladizo de 300 mm flecta ≈ 0,56 mm, que fija el presupuesto de error de punta.',
  specs: {
    'Material': 'AISI 316L (1.4404), recocido brillante, sin soldadura',
    'Diámetros': 'Exterior 8,0 ± 0,05 · interior 7,0 mm (pared 0,5)',
    'Longitud': '500 mm (se corta a 350 para el instrumento; 150 de repuesto)',
    'Momento de inercia': 'I = 83,2 mm⁴ · EI ≈ 16 N·m²',
    'Flecha': '≈ 0,56 mm con 1 N en la punta de un voladizo de 300 mm',
    'Masa': '0,094 kg/m → 47 g (500 mm)',
    'Tamaño': 'Ø8 × 500 mm',
    'Aplicación': 'Vástago del instrumento y eje del endoscopio',
    'Compra': 'AliExpress (tubo capilar inox)',
    'Precio orientativo': 'AU$5–12 el tramo de 500 mm (sin verificar)',
    'Compatibilidad': 'Cortar con tronzadora de disco fino y desbarbar el interior (las vainas no deben rozar); esterilizable en autoclave.',
  },
  // envolvente construida: tubo Ø8 de z = 0 a 500
  dims: { w: 8, d: 8, h: 500 },
  mass: 47,
  price: 'AU$5–12 el tramo (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · tubo inox 316 Ø8 × 0,5 (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-316-stainless-steel-tube-8mm-0.5mm-wall.html' },
  ],
  origin: 'Centro de un extremo del tubo en el origen; eje del tubo en +Z de z = 0 a 500; en el instrumento, z = 0 es el lado de la carcasa (proximal) y la muñeca se engasta en el extremo distal.',
  mount: 'Extremo proximal pegado o engastado en la carcasa impresa del instrumento (ajuste Ø8 H7); extremo distal con dos agujeros Ø1,5 transversales para los pasadores de la base de la muñeca.',
  build: (cad) => {
    // sección anular acotada (Ø8 / Ø7) extruida 500
    const s = cad.sketch('XY', 0, undefined, undefined, 'Sección tubo');
    s.circle(0, 0, 4);
    s.circle(0, 0, 3.5);
    const [outer, inner] = s.entities().map((e) => e.id);
    s.dimension({ type: 'diameter', refs: [outer], value: 8, labelX: 6, labelY: 6 });
    s.dimension({ type: 'diameter', refs: [inner], value: 7, labelX: 6, labelY: -6 });
    const tube = cad.extrude({ sketch: s.finish(), distance: 500, color: '#c8cdd4', name: 'Tubo inox Ø8 × 0,5' });
    // dos agujeros Ø1,5 transversales (eje Y) a 5 mm del extremo distal para los pasadores de la muñeca
    cad.cylinder({ x: 0, y: 0, z: 495, r: 0.75, h: 10, axis: 'y', op: 'remove', body: tube.bodyId });
    cad.cylinder({ x: 0, y: 0, z: 490, r: 0.75, h: 10, axis: 'x', op: 'remove', body: tube.bodyId });
    cad.setMaterial(tube.bodyId, 'steel');
  },
};

export default part;
