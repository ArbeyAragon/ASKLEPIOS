// Alambre de nitinol superelástico Ø0,3 mm (NiTi, Af ≈ 10 °C): rollo de 1 m sobre bobina. Tendones de la
// muñeca (pitch, yaw) y de las mordazas del instrumento del robot quirúrgico CET-QUIR: al ser superelástico a
// temperatura ambiente recupera hasta ≈ 6–8 % de deformación sin deformación permanente al doblarse en la muñeca
// de rodillo Ø8 (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Listados AliExpress «nitinol wire 0.3mm superelastic» (2026-10-19, precios en AU$): rollos de 1 m de
//    0,05–3 mm, AU$11–40 según vendedor y diámetro; comprobar que sea superelástico (Af < temperatura ambiente)
//    y no «memoria de forma» (Af ≈ 45–60 °C). https://www.aliexpress.com/w/wholesale-nitinol-wire-0.3mm-superelastic.html
// Propiedades típicas del NiTi superelástico: E ≈ 40–75 GPa (austenita), meseta de carga ≈ 400–500 MPa, rotura
// ≈ 1 200 MPa → Ø0,3 mm (0,0707 mm²) ≈ 30 N en la meseta y ≈ 85 N de rotura; densidad 6,45 g/cm³ → 0,46 g/m.
// ESTIMADO (E): bobina de cartón Ø36 × 10 con bordes Ø44; se dibujan 9 espiras (≈ 1 m) con paso 0,4 mm.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'nitinol-hilo-0-3',
  category: 'estructura',
  name: 'Alambre de nitinol superelástico Ø0,3 mm (1 m)',
  vendor: 'Genérico (AliExpress)',
  model: 'NiTi superelástico · Ø0,3 mm · Af ≈ 10 °C · rollo de 1 m',
  summary: 'Alambre de níquel-titanio superelástico de Ø0,3 mm en rollo de 1 m: recupera hasta 6–8 % de deformación con una meseta de ≈ 450 MPa (≈ 30 N en este diámetro) y rompe por encima de 80 N. Tendón de la muñeca y de las mordazas del instrumento: se dobla en los rodillos Ø8 de la muñeca sin deformación permanente, a diferencia del acero.',
  specs: {
    'Material': 'NiTi (≈ 56 % Ni en masa), superelástico, Af ≈ 10 °C',
    'Diámetro': '0,3 mm (sección 0,0707 mm²)',
    'Meseta superelástica': '≈ 400–500 MPa → ≈ 30 N',
    'Carga de rotura': '≈ 1 200 MPa → ≈ 85 N',
    'Deformación recuperable': 'Hasta 6–8 %',
    'Módulo (austenita)': '≈ 40–75 GPa',
    'Densidad': '6,45 g/cm³ → 0,46 g/m',
    'Longitud': '1 m por rollo (se necesitan ≈ 2 × 0,8 m por tendón doble)',
    'Tamaño': 'Bobina Ø44 × 10 mm (E)',
    'Masa': '≈ 6 g con la bobina (E)',
    'Aplicación': 'Tendones de muñeca y mordazas del instrumento',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio en AliExpress (2026-10-19)': 'AU$11–40 el metro según vendedor (≈ US$7–26)',
    'Compatibilidad': 'Pedir «superelastic» (no «shape memory»); no soldar: fijar por engaste (crimp) o lazo con tubo de acero.',
  },
  // envolvente construida: bobina Ø44 × 10 con el alambre enrollado sobre el núcleo Ø36
  dims: { w: 44, d: 44, h: 10 },
  mass: 6,
  price: 'AU$11–40 el metro (AliExpress, 2026-10-19; ≈ US$7–26)',
  links: [
    { label: 'AliExpress · alambre nitinol 0,3 mm superelástico (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-nitinol-wire-0.3mm-superelastic.html' },
  ],
  origin: 'Centro de la cara inferior de la bobina en el origen; eje de la bobina en +Z; bordes Ø44 en z = 0…1 y 9…10, núcleo Ø36 con el alambre enrollado entre z = 3 y 6,5.',
  mount: 'Pieza de consumo: se corta a medida; el tendón se fija en la mordaza/muñeca por engaste y en el tambor Ø10 del motor por tornillo prisionero o nudo con tubo engastado.',
  build: (cad) => {
    // bobina: perfil (radio, z) revolucionado con núcleo Ø36 y bordes Ø44
    const s = cad.sketch('XZ', 0, undefined, undefined, 'Perfil bobina');
    s.centerline(0, -1, 0, 11);
    s.polyline([[6, 0], [22, 0], [22, 1], [18, 1], [18, 9], [22, 9], [22, 10], [6, 10]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'horizontal', refs: [pid(6, 0), pid(22, 0)], value: 16, labelX: 14, labelY: -4 });
    s.dimension({ type: 'vertical', refs: [pid(22, 0), pid(22, 10)], value: 10, labelX: 27, labelY: 5 });
    const spool = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#c9b48a', name: 'Bobina' });
    cad.setMaterial(spool.bodyId, 'abs');
    // alambre: 9 espiras de Ø0,3 sobre el núcleo Ø36,4 (9 × 114 mm ≈ 1 m), paso 0,4
    const wire = cad.torus({ z: 3.15, R: 18.2, r: 0.15, color: '#b8bcc2', name: 'Alambre nitinol Ø0,3' });
    for (let k = 1; k < 9; k++) cad.torus({ z: 3.15 + 0.4 * k, R: 18.2, r: 0.15, op: 'add', body: wire.bodyId });
    cad.setMaterial(wire.bodyId, 'steel');
  },
};

export default part;
