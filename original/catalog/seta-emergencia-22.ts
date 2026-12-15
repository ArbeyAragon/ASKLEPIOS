// Pulsador de seta de emergencia Ø22 mm (cabeza Ø40 roja, giro para desenclavar) con dos bloques de contacto
// NC + NO: parada de emergencia de la consola y del carro del robot quirúrgico CET-QUIR; los dos NC van en serie
// a los dos canales del supervisor de seguridad (eda-quir-supervisor) (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Pulsador de seta genérico 22 mm (LAY5 / XB2-BS542 compatible): cabeza Ø40 × 20, rosca M22 × 1,5, anillo Ø29 × 3,
//    profundidad tras el panel ≈ 55 mm con dos bloques de contacto de 10 A / 600 V (E).
//  - AliExpress «emergency stop mushroom 22mm NC NO» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-emergency-stop-mushroom-button-22mm-NC-NO.html
// ESTIMADO (E): precio orientativo AU$3–10 (sin verificar); masa ≈ 60 g; panel de 1–6 mm; se dibuja con el panel
// en z = 0 (cabeza en +Z, cuerpo y contactos en −Z).
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'seta-emergencia-22',
  category: 'electronica',
  name: 'Pulsador de seta de emergencia Ø22 (NC + NO)',
  vendor: 'Genérico (compatible LAY5 / XB2)',
  model: 'Seta Ø40 roja · rosca M22 × 1,5 · enclavamiento con giro · 1 NC + 1 NO · 10 A',
  summary: 'Pulsador de seta de emergencia de 22 mm con cabeza roja Ø40 que enclava al pulsarse y se libera girándola, con un bloque de contacto NC y otro NO de 10 A: parada de emergencia de la consola y del carro. El contacto NC (apertura positiva) corta la habilitación de los dos canales del supervisor; el NO avisa al ordenador.',
  specs: {
    'Cabeza': 'Seta Ø40 roja, enclavamiento al pulsar, desenclavado por giro (E)',
    'Montaje': 'Rosca M22 × 1,5 en taladro Ø22,3; panel de 1–6 mm',
    'Contactos': '1 NC + 1 NO (bloques modulares), apertura positiva en el NC',
    'Corriente': '10 A / 600 V CA, 24 V CC sin problema (E)',
    'Profundidad tras el panel': '≈ 55 mm (E)',
    'Tamaño': 'Ø40 × 20 sobre el panel · Ø29 × 55 bajo el panel',
    'Masa': '≈ 60 g (E)',
    'Aplicación': 'Parada de emergencia (consola y carro)',
    'Compra': 'AliExpress (varios vendedores)',
    'Precio orientativo': 'AU$3–10 (sin verificar)',
    'Compatibilidad': 'Usar sólo el NC para la seguridad (serie con los dos canales); no es componente certificado: plataforma de investigación, no uso clínico.',
  },
  // envolvente construida: cabeza Ø40 de z = 3 a 23; anillo Ø29 sobre el panel (z 0…3); cuerpo y bloques de contacto y bornes hasta z = −55,5
  dims: { w: 40, d: 40, h: 78.5 },
  mass: 60,
  price: 'AU$3–10 (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · seta de emergencia 22 mm NC+NO (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-emergency-stop-mushroom-button-22mm-NC-NO.html' },
  ],
  origin: 'Eje del pulsador en +Z con la cara exterior del panel en z = 0: anillo Ø29 (z 0…3) y seta Ø40 (z 3…23) por encima; rosca M22, tuerca y dos bloques de contacto (NC y NO) por debajo hasta z = −55.',
  mount: 'Taladro Ø22,3 en el panel (chapa o pieza impresa de 1–6 mm) con muesca antigiro; tuerca de fijación tras el panel; bornes de tornillo en los bloques de contacto.',
  build: (cad) => {
    // seta roja y anillo: perfil (radio, z) acotado y revolucionado
    const s = cad.sketch('XZ', 0, undefined, undefined, 'Perfil seta');
    s.centerline(0, -2, 0, 26);
    s.polyline([[0, 3], [14.5, 3], [14.5, 8], [20, 10], [20, 20], [17, 23], [0, 23]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'horizontal', refs: [pid(0, 23), pid(17, 23)], value: 17, labelX: 8, labelY: 27 });
    s.dimension({ type: 'vertical', refs: [pid(20, 10), pid(20, 20)], value: 10, labelX: 25, labelY: 15 });
    const head = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#c81e1e', name: 'Seta roja Ø40' });
    cad.setMaterial(head.bodyId, 'plastic');
    const ring = cad.cylinder({ z: 0, r: 14.5, h: 3, color: '#e8c21a', name: 'Anillo amarillo Ø29' });
    cad.cylinder({ z: -0.5, r: 11.5, h: 4, op: 'remove', body: ring.bodyId });
    cad.setMaterial(ring.bodyId, 'plastic');
    // rosca M22 × 1,5 (Ø22 × 30 bajo el panel) con la tuerca de fijación
    const thread = cad.cylinder({ z: -30, r: 11, h: 30.5, color: '#1c1f26', name: 'Cuerpo roscado M22' });
    cad.setMaterial(thread.bodyId, 'plastic');
    const nut = cad.cylinder({ z: -8, r: 14.5, h: 5, color: '#2a2d33', name: 'Tuerca de fijación' });
    cad.cylinder({ z: -8.5, r: 11.2, h: 6, op: 'remove', body: nut.bodyId });
    cad.setMaterial(nut.bodyId, 'plastic');
    // soporte de contactos y dos bloques (NC rojo, NO verde) con bornes
    const holder = cad.box({ x: 0, y: 0, z: -34, w: 30, d: 30, h: 4, color: '#2a2d33', name: 'Soporte de contactos' });
    cad.setMaterial(holder.bodyId, 'plastic');
    const nc = cad.box({ x: -7.5, y: 0, z: -55, w: 13, d: 22, h: 21, color: '#b22222', name: 'Bloque NC' });
    cad.setMaterial(nc.bodyId, 'plastic');
    const no = cad.box({ x: 7.5, y: 0, z: -55, w: 13, d: 22, h: 21, color: '#2e8b57', name: 'Bloque NO' });
    cad.setMaterial(no.bodyId, 'plastic');
    for (const x of [-7.5, 7.5]) for (const y of [-7, 7]) {
      const t = cad.cylinder({ x, y, z: -55.5, r: 2, h: 1, color: '#c9a84c', name: 'Borne' });
      cad.setMaterial(t.bodyId, 'brass');
    }
  },
};

export default part;
