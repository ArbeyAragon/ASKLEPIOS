// Célula de carga de viga (flexión, tipo TAL220/YZC-131) de 1 kg con amplificador HX711 de 24 bits: mide la
// tensión de cada tendón del instrumento del robot quirúrgico CET-QUIR (0–30 N) a través de un balancín en la
// carcasa; entrada de la placa eda-quir-tendon (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Célula de 1 kg genérica (TAL220B / YZC-131): 80 × 12,7 × 12,7 mm de aluminio, puente de 1 kΩ, 1,0 ± 0,15 mV/V,
//    2 × M4 en un extremo y 2 × M5 en el otro (E: en los kits de 1 kg suelen ser M4 y M5 a 5 y 15 mm del borde).
//  - HX711 (Avia): ADC de 24 bits, 10/80 muestras/s, ganancia 128; módulo verde 33 × 20 mm (E).
//  - AliExpress «load cell 1kg HX711» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-load-cell-1kg-HX711.html
// ESTIMADO (E): precio orientativo AU$3–8 el kit (sin verificar); masa 30 g de célula + 5 g de placa; se dibuja la placa
// HX711 junto a la célula (y = 25) con cables; resolución útil ≈ 1 g (10 mN) con 80 muestras/s.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'celula-carga-1kg',
  category: 'electronica',
  name: 'Célula de carga 1 kg (viga) + HX711',
  vendor: 'Genérico (AliExpress)',
  model: 'TAL220B / YZC-131 1 kg · 1 mV/V · HX711 24 bits',
  summary: 'Célula de carga de viga en aluminio de 80 × 12,7 × 12,7 mm para 1 kg (1 mV/V, puente de 1 kΩ) con el amplificador HX711 de 24 bits a 80 muestras/s: resuelve ≈ 10 mN. Un conjunto por tendón: la vaina del tendón empuja un balancín apoyado en la célula y la placa de tendón corrige la tensión (5–30 N) antes de que el tendón se afloje o se sobrecargue.',
  specs: {
    'Capacidad': '1 kg (≈ 10 N); sobrecarga segura 150 %',
    'Sensibilidad': '1,0 ± 0,15 mV/V · puente de 1 kΩ · excitación 5 V',
    'Amplificador': 'HX711 · 24 bits · ganancia 128 · 10 / 80 muestras/s · interfaz serie de 2 hilos',
    'Resolución útil': '≈ 1 g (10 mN) con 80 muestras/s (E)',
    'Material': 'Aluminio 2024 anodizado, galgas selladas con silicona',
    'Taladros': '2 × M4 y 2 × M5 a 5 y 15 mm de cada extremo (E)',
    'Tamaño': '80 × 12,7 × 12,7 mm (célula) · 33 × 20 × 1,6 mm (placa)',
    'Masa': '≈ 35 g (célula + placa) (E)',
    'Aplicación': 'Medida de tensión de cada tendón (eda-quir-tendon)',
    'Compra': 'AliExpress (kits célula + HX711)',
    'Precio orientativo': 'AU$3–8 el kit (sin verificar)',
    'Compatibilidad': 'Fijar un extremo rígido y cargar el otro con el balancín (brazo de palanca 3:1 para 30 N); blindar los cables de la galga; tarar en arranque.',
  },
  // envolvente construida: célula 80 × 12,7 × 12,7 (y −6,35…6,35) con el sellado de las galgas (z −1…13,7) y placa HX711 33 × 20 con cabeceras en y = 14,25…35,75
  dims: { w: 80, d: 42.1, h: 13.7 },
  mass: 35,
  price: 'AU$3–8 el kit (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · célula 1 kg + HX711 (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-load-cell-1kg-HX711.html' },
  ],
  origin: 'Centro de la cara inferior de la célula en el origen; largo (80) en X, flexión en Z; extremo fijo (2 × M5) en x < 0 y extremo cargado (2 × M4) en x > 0; placa HX711 apoyada en el plano z = 0 junto a la célula (y = 15…35) con los cables hacia ella.',
  mount: 'Extremo fijo: 2 × M5 pasantes en x = −35 y −25 sobre separador de 3 mm; extremo cargado: 2 × M4 en x = 25 y 35 con el balancín del tendón; la célula no debe tocar la base en el centro.',
  build: (cad) => {
    const L = 80, W = 12.7, H = 12.7;
    // viga: planta 80 × 12,7 acotada y extruida 12,7; los dos agujeros Ø8 y la ranura central forman el doble voladizo
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta célula');
    s.rectCentered(0, 0, L, W);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: L, labelX: 0, labelY: -12 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: W, labelX: 46, labelY: 0 });
    const beam = cad.extrude({ sketch: s.finish(), distance: H, color: '#c8cdd4', name: 'Célula de carga' });
    cad.cylinder({ x: -10, y: 0, z: H / 2, r: 4, h: 16, axis: 'y', op: 'remove', body: beam.bodyId });
    cad.cylinder({ x: 10, y: 0, z: H / 2, r: 4, h: 16, axis: 'y', op: 'remove', body: beam.bodyId });
    cad.box({ x: 0, y: 0, z: H / 2 - 1.5, w: 20, d: 16, h: 3, op: 'remove', body: beam.bodyId });
    for (const x of [-35, -25]) cad.hole({ body: beam.bodyId, x, y: 0, diameter: 5, depth: 0 });
    for (const x of [25, 35]) cad.hole({ body: beam.bodyId, x, y: 0, diameter: 4, depth: 0 });
    cad.setMaterial(beam.bodyId, 'aluminum');
    // galgas: dos parches de silicona blanca sobre y bajo la zona central
    const g1 = cad.box({ x: 0, y: 0, z: H, w: 22, d: 9, h: 1, color: '#f0f0f0', name: 'Sellado de las galgas' });
    cad.box({ x: 0, y: 0, z: -1, w: 22, d: 9, h: 1, op: 'add', body: g1.bodyId });
    cad.setMaterial(g1.bodyId, 'rubber');
    // placa HX711 33 × 20 × 1,6 verde con el chip y dos cabeceras
    const pcb = cad.box({ x: 0, y: 25, z: 0, w: 33, d: 20, h: 1.6, color: '#1f5a3a', name: 'Placa HX711' });
    cad.setMaterial(pcb.bodyId, 'plastic');
    const chip = cad.box({ x: 0, y: 25, z: 1.6, w: 10, d: 5, h: 1.5, color: '#111', name: 'Chip HX711' });
    cad.setMaterial(chip.bodyId, 'plastic');
    const h1 = cad.box({ x: 0, y: 34.5, z: 1.6, w: 10.2, d: 2.5, h: 8.5, color: '#111', name: 'Cabecera de salida' });
    cad.setMaterial(h1.bodyId, 'plastic');
    const h2 = cad.box({ x: 0, y: 15.5, z: 1.6, w: 15.2, d: 2.5, h: 8.5, color: '#111', name: 'Cabecera de la célula' });
    cad.setMaterial(h2.bodyId, 'plastic');
    // cables de la célula (4 hilos) desde el extremo fijo a la placa
    const cable = cad.box({ x: -20, y: 10.5, z: 0, w: 40, d: 2, h: 2, color: '#b22222', name: 'Cables de la galga' });
    cad.setMaterial(cable.bodyId, 'rubber');
  },
};

export default part;
