// Guía lineal miniatura MGN12 de 300 mm con patín MGN12H (norma dimensional Hiwin MG, fabricantes genéricos):
// carro de inserción del instrumento del robot quirúrgico CET-QUIR (recorrido ≈ 250 mm, motor NEMA17 + GT2)
// (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Dimensiones del estándar MGN12H (catálogo Hiwin MG; la URL no abrió: sin verificar): raíl 12 × 8 mm, taladros
//    Ø3,5/Ø6 × 4,5 cada 25 mm; patín H: 45,4 × 27 mm, altura total 13, 4 × M3 en 20 × 20, C ≈ 2,8 kN (E).
//    https://www.hiwin.tw
//  - AliExpress «MGN12H 300mm» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-MGN12H-300mm-linear-rail.html
// ESTIMADO (E): precio orientativo AU$15–30 el conjunto (genérico; sin verificar); masa 0,65 kg/m de raíl + 35 g
// del patín; patín de acero con tapas de plástico y engrasador; el patín se dibuja en el centro del raíl.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'guia-mgn12h-300',
  category: 'estructura',
  name: 'Guía lineal MGN12 300 mm + patín MGN12H',
  vendor: 'Genérico (norma Hiwin MG)',
  model: 'MGN12R-300 + MGN12H · 4 × M3 en 20 × 20',
  summary: 'Guía lineal miniatura de bolas: raíl de acero de 12 × 8 mm y 300 mm con taladros cada 25 mm y patín largo MGN12H (45,4 × 27 mm, 13 mm de altura total) con 4 × M3 en 20 × 20 y ≈ 2,8 kN de carga dinámica. Carro de inserción del instrumento: 250 mm de recorrido útil con rigidez suficiente para el error de punta de 1 mm.',
  specs: {
    'Raíl': '12 × 8 mm × 300 mm, acero templado, taladros Ø3,5 / Ø6 × 4,5 cada 25 mm (M3)',
    'Patín': 'MGN12H: 45,4 × 27 mm, altura total 13 mm, 4 × M3 en 20 × 20',
    'Carga dinámica': '≈ 2,8 kN (E)',
    'Precarga / holgura': 'Z0 o ZA (genérico); elegir ZA para el carro',
    'Recorrido útil': '≈ 250 mm con el patín de 45,4',
    'Tamaño': '300 × 27 × 13 mm montado',
    'Masa': '≈ 195 g de raíl + 35 g de patín (E)',
    'Aplicación': 'Carro de inserción del instrumento',
    'Compra': 'AliExpress (varios vendedores) · Hiwin para el original',
    'Precio orientativo': 'AU$15–30 el conjunto genérico (sin verificar)',
    'Compatibilidad': 'Montar el raíl sobre superficie mecanizada o impresa con nervio; dos patines por carro si se quiere rigidez a vuelco.',
  },
  // envolvente construida: raíl 300 (X) × 12 (Y) × 8 (Z) con el patín 45,4 × 27 hasta z = 13
  dims: { w: 300, d: 27, h: 13 },
  mass: 230,
  price: 'AU$15–30 el conjunto (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · MGN12H 300 mm (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-MGN12H-300mm-linear-rail.html' },
    { label: 'Hiwin · guías miniatura MG (dimensiones; sin verificar)', url: 'https://www.hiwin.tw' },
  ],
  origin: 'Extremo del raíl en el origen: el raíl va de x = 0 a 300 en +X, centrado en Y, con la base en z = 0 y la cara superior en z = 8; el patín (45,4 × 27) va centrado en x = 150 con su cara superior en z = 13.',
  mount: 'Raíl: 12 taladros Ø3,5 con avellanado Ø6 × 4,5 cada 25 mm (primer taladro a 12,5) para M3. Patín: 4 × M3 ▽4 en 20 × 20 en la cara superior (z = 13).',
  build: (cad) => {
    const L = 300;
    // raíl: perfil en el plano YZ (u → Z, v → Y) con las dos gargantas de bolas, acotado y extruido 300 hacia +X
    const s = cad.sketch('YZ', 0, undefined, undefined, 'Perfil raíl');
    s.polyline([[0, -6], [0, 6], [3.5, 6], [4.5, 5], [5.5, 6], [8, 6], [8, -6], [5.5, -6], [4.5, -5], [3.5, -6]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'vertical', refs: [pid(0, -6), pid(0, 6)], value: 12, labelX: -4, labelY: 0 });
    s.dimension({ type: 'horizontal', refs: [pid(5.5, 6), pid(8, 6)], value: 2.5, labelX: 6.75, labelY: 11 });
    s.dimension({ type: 'horizontal', refs: [pid(0, 6), pid(3.5, 6)], value: 3.5, labelX: 1.75, labelY: 11 });
    const rail = cad.extrude({ sketch: s.finish(), distance: L, direction: 'reverse', color: '#b9bec5', name: 'Raíl MGN12' });
    cad.setMaterial(rail.bodyId, 'steel');
    // 12 taladros Ø3,5 con avellanado Ø6 × 4,5 cada 25 mm
    const t1 = cad.cylinder({ x: 12.5, y: 0, z: -1, r: 1.75, h: 10, name: 'Taladro raíl' });
    for (let k = 0; k < 12; k++) {
      if (k > 0) cad.cylinder({ x: 12.5 + 25 * k, y: 0, z: -1, r: 1.75, h: 10, op: 'add', body: t1.bodyId });
      cad.cylinder({ x: 12.5 + 25 * k, y: 0, z: 3.5, r: 3, h: 6, op: 'add', body: t1.bodyId });
    }
    cad.combine({ base: rail.bodyId, tool: t1.bodyId, op: 'cut' });
    // patín MGN12H: cuerpo de acero 45,4 × 27 (z 3…13) con canal del raíl y 4 × M3 en 20 × 20
    const sb = cad.sketch('XY', 3, undefined, undefined, 'Planta patín');
    sb.rectCentered(150, 0, 35.4, 27);
    const [inf, der, sup, izq] = sb.entities().map((e) => e.id);
    sb.dimension({ type: 'lineLine', refs: [izq, der], value: 35.4, labelX: 150, labelY: -18 });
    sb.dimension({ type: 'lineLine', refs: [inf, sup], value: 27, labelX: 172, labelY: 0 });
    const block = cad.extrude({ sketch: sb.finish(), distance: 10, color: '#9aa4b0', name: 'Patín MGN12H' });
    cad.box({ x: 150, y: 0, z: 2.5, w: 37, d: 12.6, h: 6.3, op: 'remove', body: block.bodyId });
    cad.setMaterial(block.bodyId, 'steel');
    for (const [dx, dy] of [[-10, -10], [10, -10], [10, 10], [-10, 10]]) cad.hole({ body: block.bodyId, x: 150 + dx, y: dy, diameter: 2.5, depth: 4 });
    // tapas de plástico de 5 mm en ambos extremos (total 45,4) y engrasador
    for (const sgn of [-1, 1]) {
      const cap = cad.box({ x: 150 + sgn * 20.2, y: 0, z: 3, w: 5, d: 27, h: 10, color: '#1c1f26', name: 'Tapa del patín' });
      cad.box({ x: 150 + sgn * 20.2, y: 0, z: 2.5, w: 6, d: 12.6, h: 6.3, op: 'remove', body: cap.bodyId });
      cad.setMaterial(cap.bodyId, 'plastic');
    }
    const nipple = cad.cylinder({ x: 150 + 23.7, y: 8, z: 9.5, r: 1.5, h: 2, axis: 'x', color: '#c9a84c', name: 'Engrasador' });
    cad.setMaterial(nipple.bodyId, 'brass');
  },
};

export default part;
