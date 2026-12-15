// Transmisión por correa GT2 de 6 mm con dos poleas de 20 dientes: lazo cerrado de correa entre la polea motriz
// (eje Ø8 del NEMA17 planetario) y la polea loca del extremo de la guía MGN12; el carro de inserción del
// instrumento del robot quirúrgico CET-QUIR se fija a un ramal (src/core/examples/quirurgico). Se dibuja con
// 200 mm entre centros (correa de 440 mm ≈ 220 dientes).
// Fuentes de datos:
//  - Listados AliExpress «GT2 belt 6mm 20T pulley kit» (2026-10-19, precios en AU$): kits de polea 20T + correa,
//    AU$1,5–19 según contenido. https://www.aliexpress.com/w/wholesale-GT2-belt-6mm-20T-pulley-kit.html
//  - Perfil GT2: paso 2 mm, altura total de la correa 1,38 mm (diente 0,75); polea 20T: Ø primitivo 12,73,
//    Ø exterior 12,22, bridas Ø16, cubo Ø16 × 6,5 con 2 prisioneros M3, altura total 16 (E).
// ESTIMADO (E): masa 10 g por polea + 4 g de correa; tensión de montaje ≈ 20 N; fuerza máx. ≈ 60 N en el carro.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'correa-gt2-6',
  category: 'estructura',
  name: 'Correa GT2 6 mm + poleas 20T (transmisión del carro)',
  vendor: 'Genérico (AliExpress)',
  model: 'GT2 · paso 2 mm · 6 mm · 2 × polea 20T (Ø8 y Ø5) · 200 mm entre centros',
  summary: 'Transmisión de correa dentada GT2 de 6 mm de ancho con dos poleas de aluminio de 20 dientes (Ø primitivo 12,73): la motriz, de agujero Ø8 en el NEMA17 planetario, y la loca, de agujero Ø5 sobre rodamiento en el extremo de la guía. Mueve el carro de inserción con 40 mm por vuelta y sin holgura apreciable; el lazo dibujado tiene 200 mm entre centros.',
  specs: {
    'Perfil': 'GT2 (paso 2 mm), fibra de vidrio en neopreno, 6 mm de ancho, 1,38 mm de espesor',
    'Poleas': '2 × 20T de aluminio: Ø primitivo 12,73 · exterior 12,22 · bridas Ø16 · 16 mm de alto',
    'Agujeros': 'Motriz Ø8 (2 prisioneros M3) · loca Ø5 (eje sobre rodamientos 625) (E)',
    'Avance': '40 mm por vuelta de polea (0,01 mm por paso con el 19:1)',
    'Fuerza admisible': '≈ 60 N en el carro con tensión de montaje ≈ 20 N (E)',
    'Longitud de correa': '440 mm (220 dientes) para 200 mm entre centros; cortar de rollo o lazo cerrado',
    'Tamaño': '216 × 16 × 16 mm montado (200 entre centros)',
    'Masa': '≈ 24 g (2 poleas + correa) (E)',
    'Aplicación': 'Transmisión del carro de inserción',
    'Compra': 'AliExpress (kits polea + correa)',
    'Precio en AliExpress (2026-10-19)': 'AU$1,5–19 el kit según contenido (≈ US$1–13)',
    'Compatibilidad': 'Tensor por desplazamiento de la polea loca (ranura) o rodillo; alinear poleas a < 0,5 mm para evitar desgaste de la brida.',
  },
  // envolvente construida: poleas Ø16 en x = 0 y 200 (z 0…16) con la correa de 6 mm en z = 5…11
  dims: { w: 216, d: 16, h: 16 },
  mass: 24,
  price: 'AU$1,5–19 el kit (AliExpress, 2026-10-19; ≈ US$1–13)',
  links: [
    { label: 'AliExpress · GT2 6 mm + polea 20T (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-GT2-belt-6mm-20T-pulley-kit.html' },
  ],
  origin: 'Centro de la cara inferior de la polea motriz en el origen; eje de las poleas en +Z; polea loca en x = 200; correa de 6 mm entre z = 5 y 11 con los ramales paralelos a X en y = ±6,86.',
  mount: 'Polea motriz: agujero Ø8 sobre el eje D del reductor, 2 prisioneros M3 en el cubo (z = 0…6,5). Polea loca: agujero Ø5 sobre eje con rodamientos 625 en el soporte del extremo de la guía. El carro se fija al ramal y = −6,86 con una pinza dentada.',
  build: (cad) => {
    const RP = 6.11, RF = 8, CD = 200, T = 1.38;
    // polea 20T: perfil (radio, z) acotado y revolucionado; cubo Ø16 × 6,5, bridas Ø16 × 1, dentado Ø12,22 × 7,5
    const pulley = (x: number, bore: number, name: string) => {
      const s = cad.sketch('XZ', 0, undefined, undefined, 'Perfil polea');
      s.centerline(x, -1, x, 17);
      s.polyline([[x + bore / 2, 0], [x + RF, 0], [x + RF, 7.5], [x + RP, 7.5], [x + RP, 15], [x + RF, 15], [x + RF, 16], [x + bore / 2, 16]], { closed: true });
      const pid = (px: number, py: number) => s.points().find((p) => Math.abs(p.x - px) < 1e-6 && Math.abs(p.y - py) < 1e-6)?.id ?? '';
      s.dimension({ type: 'vertical', refs: [pid(x + RF, 0), pid(x + RF, 16)], value: 16, labelX: x + 13, labelY: 8 });
      s.dimension({ type: 'horizontal', refs: [pid(x + bore / 2, 0), pid(x + RF, 0)], value: RF - bore / 2, labelX: x + 5, labelY: -4 });
      const p = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#c8cdd4', name });
      // 20 dientes: ranuras axiales en la zona dentada
      const groove = cad.box({ x: x + RP, y: 0, z: 8, w: 1.2, d: 1.1, h: 6.5, name: 'Ranura diente' });
      cad.patternCirc({ body: groove.bodyId, count: 20, cx: x, cy: 0 });
      cad.combine({ base: p.bodyId, tool: groove.bodyId, op: 'cut' });
      cad.setMaterial(p.bodyId, 'aluminum');
      return p;
    };
    const drive = pulley(0, 8, 'Polea motriz 20T Ø8');
    cad.cylinder({ x: 6.5, y: 0, z: 3.25, r: 1.5, h: 4, axis: 'x', op: 'remove', body: drive.bodyId });
    pulley(CD, 5, 'Polea loca 20T Ø5');
    // correa: lazo cerrado (ranura exterior menos ranura interior) de 6 mm de alto entre z = 5 y 11
    const sb = cad.sketch('XY', 5, undefined, undefined, 'Lazo de correa');
    sb.slot(0, 0, CD, 0, RP + T);
    const belt = cad.extrude({ sketch: sb.finish(), distance: 6, color: '#1c1c1c', name: 'Correa GT2 6 mm' });
    const si = cad.sketch('XY', 4, undefined, undefined, 'Interior del lazo');
    si.slot(0, 0, CD, 0, RP);
    cad.extrude({ sketch: si.finish(), distance: 8, op: 'remove', body: belt.bodyId });
    cad.setMaterial(belt.bodyId, 'rubber');
  },
};

export default part;
