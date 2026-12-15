// Tubo de PTFE 0,5 × 1,0 mm (interior × exterior), rollo de 1 m: vaina de baja fricción (μ ≈ 0,05–0,1) por la
// que corre cada tendón de nitinol Ø0,3 desde el tambor del motor hasta la muñeca, dentro del tubo Ø8 del
// instrumento del robot quirúrgico CET-QUIR (src/core/examples/quirurgico). Guiar el tendón en vaina reduce el
// rozamiento con el tubo de acero y las pérdidas por histéresis del control de tensión.
// Fuentes de datos:
//  - AliExpress «PTFE tube 0.5mm 1mm» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-PTFE-tube-0.5mm-1mm.html
// Propiedades típicas del PTFE: densidad 2,2 g/cm³, μ 0,05–0,1, uso continuo hasta 260 °C, E ≈ 0,5 GPa.
// ESTIMADO (E): precio orientativo AU$3–8 el metro (AliExpress; sin verificar); se dibuja enrollado en 4 anillos
// Ø80 (≈ 1 m) con tubo Ø1; masa ≈ 1,3 g/m.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'vaina-ptfe-0-5x1',
  category: 'estructura',
  name: 'Tubo PTFE 0,5 × 1,0 mm (vaina de tendón, 1 m)',
  vendor: 'Genérico (AliExpress)',
  model: 'PTFE · Øint 0,5 × Øext 1,0 mm · rollo de 1 m',
  summary: 'Tubo de politetrafluoroetileno de Ø0,5 interior y Ø1,0 exterior, en rollo de 1 m: vaina de baja fricción (μ ≈ 0,05–0,1) por la que corre el tendón de nitinol Ø0,3 dentro del tubo del instrumento. Cuatro vainas por instrumento, pegadas en la carcasa y en la base de la muñeca; aguanta la esterilización por calor (260 °C).',
  specs: {
    'Material': 'PTFE virgen (teflón), blanco translúcido',
    'Diámetros': 'Interior 0,5 mm · exterior 1,0 mm (pared 0,25)',
    'Coeficiente de fricción': '≈ 0,05–0,1 contra NiTi/acero',
    'Temperatura de uso': 'Hasta 260 °C continuos (autoclave sin problema)',
    'Densidad': '2,2 g/cm³ → ≈ 1,3 g/m',
    'Radio mínimo de curvatura': '≈ 10 mm sin aplastarse (E)',
    'Longitud': '1 m por rollo (4 × 0,4 m por instrumento)',
    'Tamaño': 'Rollo Ø81 × 4,6 mm (E)',
    'Masa': '≈ 1,3 g (E)',
    'Aplicación': 'Vaina de los tendones del instrumento',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio orientativo': 'AU$3–8 el metro (sin verificar)',
    'Compatibilidad': 'Holgura radial 0,1 mm con el tendón Ø0,3; fijar con adhesivo tras grabado químico o con casquillo mecánico (el PTFE no se pega bien).',
  },
  // envolvente construida: 4 anillos Ø80 (tubo Ø1) apilados con paso 1,2 → Ø81 × 4,6
  dims: { w: 81, d: 81, h: 4.6 },
  mass: 1.3,
  price: 'AU$3–8 el metro (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · tubo PTFE 0,5 × 1 mm (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-PTFE-tube-0.5mm-1mm.html' },
  ],
  origin: 'Centro del rollo en el origen; eje del rollo en +Z; cuatro espiras Ø80 entre z = 0 y 4,6.',
  mount: 'Pieza de consumo: se corta a medida con cuchilla; el extremo se fija en la carcasa y en la base de la muñeca por casquillo o pegado tras grabado.',
  build: (cad) => {
    // sección del tubo acotada (Ø1 exterior, Ø0,5 interior) revolucionada en la primera espira
    const s = cad.sketch('XZ', 0, undefined, undefined, 'Sección tubo');
    s.centerline(0, -1, 0, 6);
    s.circle(40, 0.5, 0.5);
    s.circle(40, 0.5, 0.25);
    const [outer, inner] = s.entities().slice(1).map((e) => e.id);
    s.dimension({ type: 'diameter', refs: [outer], value: 1, labelX: 44, labelY: 3 });
    s.dimension({ type: 'diameter', refs: [inner], value: 0.5, labelX: 44, labelY: -2 });
    const tube = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#eef2f3', name: 'Tubo PTFE Ø1' });
    for (let k = 1; k < 4; k++) {
      cad.torus({ z: 0.5 + 1.2 * k, R: 40, r: 0.5, op: 'add', body: tube.bodyId });
      cad.torus({ z: 0.5 + 1.2 * k, R: 40, r: 0.25, op: 'remove', body: tube.bodyId });
    }
    cad.setMaterial(tube.bodyId, 'pom');
  },
};

export default part;
