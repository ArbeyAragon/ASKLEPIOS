// Hilo de Dyneema (UHMWPE trenzado) Ø0,5 mm, ≈ 60 kg de rotura, bobina de 50 m: alternativa al nitinol para los
// tendones del instrumento del robot quirúrgico CET-QUIR cuando se prefiere un cable textil (sin fatiga por
// flexión en radios pequeños, muy baja elongación) a costa de fluencia (creep) y de nudos/engastes especiales
// (src/core/examples/quirurgico).
// Fuentes de datos:
//  - AliExpress «dyneema line 0.5mm» (2026-10-19): la búsqueda devolvió hilos de pesca/cometa de 0,1–0,5 mm sin precio
//    claro para 0,5 mm; precios vistos de otros productos Dyneema AU$6–41. Precio orientativo: sin verificar.
//    https://www.aliexpress.com/w/wholesale-dyneema-line-0.5mm.html
// Propiedades típicas del UHMWPE (Dyneema SK75): resistencia ≈ 3 GPa, E ≈ 100 GPa, densidad 0,97 g/cm³,
// elongación a rotura ≈ 3,5 %, fluencia apreciable bajo carga sostenida, Tf ≈ 145 °C (no autoclavable).
// ESTIMADO (E): bobina de plástico Ø46 × 25 con núcleo Ø20, hilo enrollado hasta Ø40; masa ≈ 20 g.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'dyneema-0-5',
  category: 'estructura',
  name: 'Hilo Dyneema Ø0,5 mm 60 kg (alternativa de tendón)',
  vendor: 'Genérico (AliExpress)',
  model: 'UHMWPE trenzado · Ø0,5 mm · ≈ 60 kg · bobina de 50 m',
  summary: 'Hilo trenzado de polietileno de ultra alto peso molecular de Ø0,5 mm con ≈ 60 kg (600 N) de rotura y elongación menor del 4 %: alternativa textil al alambre de nitinol para los tendones de la muñeca y las mordazas. No se fatiga al pasar por los rodillos Ø8, pero fluye bajo carga sostenida (hay que retensar) y no soporta autoclave (funde a 145 °C).',
  specs: {
    'Material': 'UHMWPE trenzado (Dyneema SK75 o equivalente)',
    'Diámetro': '0,5 mm (8 cabos)',
    'Carga de rotura': '≈ 60 kg ≈ 600 N (≈ 10× el margen del tendón)',
    'Elongación a rotura': '≈ 3,5 % · fluencia bajo carga sostenida',
    'Módulo': '≈ 100 GPa (fibra)',
    'Densidad': '0,97 g/cm³ (flota) → 0,19 g/m',
    'Temperatura máx.': '≈ 70 °C de uso; funde a 145 °C (no autoclavable)',
    'Longitud': '50 m por bobina (E)',
    'Tamaño': 'Bobina Ø46 × 25 mm (E)',
    'Masa': '≈ 20 g con la bobina (E)',
    'Aplicación': 'Tendón alternativo del instrumento',
    'Compra': 'AliExpress (hilo de pesca/cometa de Dyneema)',
    'Precio orientativo': 'AU$6–41 según producto (0,5 mm sin precio claro; sin verificar)',
    'Compatibilidad': 'Fijar con nudos de pesca (palomar) o engaste con casquillo de aluminio; pretensar 24 h para eliminar la fluencia inicial.',
  },
  // envolvente construida: bobina Ø46 × 25 con el hilo enrollado hasta Ø40
  dims: { w: 46, d: 46, h: 25 },
  mass: 20,
  price: 'AU$6–41 (AliExpress, 2026-10-19; 0,5 mm sin precio claro: sin verificar)',
  links: [
    { label: 'AliExpress · hilo Dyneema 0,5 mm (búsqueda; precio de 0,5 mm sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-dyneema-line-0.5mm.html' },
  ],
  origin: 'Centro de la cara inferior de la bobina en el origen; eje en +Z; bordes Ø46 en z = 0…2 y 23…25, hilo enrollado Ø20–Ø40 entre z = 2 y 23.',
  mount: 'Pieza de consumo: se corta a medida; se fija en la mordaza/muñeca con nudo palomar o casquillo engastado y en el tambor Ø10 con tornillo prisionero sobre lazo.',
  build: (cad) => {
    // bobina: perfil (radio, z) revolucionado con núcleo Ø20 y bordes Ø46
    const s = cad.sketch('XZ', 0, undefined, undefined, 'Perfil bobina');
    s.centerline(0, -1, 0, 26);
    s.polyline([[4, 0], [23, 0], [23, 2], [10, 2], [10, 23], [23, 23], [23, 25], [4, 25]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'horizontal', refs: [pid(4, 0), pid(23, 0)], value: 19, labelX: 14, labelY: -4 });
    s.dimension({ type: 'vertical', refs: [pid(23, 0), pid(23, 25)], value: 25, labelX: 28, labelY: 12 });
    const spool = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#2c6fb8', name: 'Bobina' });
    cad.setMaterial(spool.bodyId, 'abs');
    // hilo enrollado: anillo Ø20–Ø40 × 21 acotado
    const sw = cad.sketch('XZ', 0, undefined, undefined, 'Sección hilo enrollado');
    sw.centerline(0, 0, 0, 25);
    sw.rect(10, 2, 20, 23);
    const [inf, der, sup, izq] = sw.entities().slice(1).map((e) => e.id);
    sw.dimension({ type: 'lineLine', refs: [izq, der], value: 10, labelX: 15, labelY: 26 });
    sw.dimension({ type: 'lineLine', refs: [inf, sup], value: 21, labelX: 24, labelY: 12.5 });
    const wound = cad.revolve({ sketch: sw.finish(), axis: sw.entities()[0].id, color: '#d9dcd2', name: 'Hilo Dyneema enrollado' });
    cad.setMaterial(wound.bodyId, 'nylon');
    // cabo libre del hilo Ø0,5 saliendo por el borde superior
    const tail = cad.cylinder({ x: 20, y: 0, z: 23, r: 0.25, h: 2, color: '#d9dcd2', name: 'Cabo libre' });
    cad.setMaterial(tail.bodyId, 'nylon');
  },
};

export default part;
