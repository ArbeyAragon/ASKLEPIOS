// Freno electromagnético de seguridad de 24 V CC (aplicado por resorte, liberado con tensión; Ø50, 1 N·m) para
// las articulaciones del RCM del robot quirúrgico CET-QUIR: se monta en el eje del motor gimbal (antes del
// reductor 20:1 → 20 N·m de retención en la articulación) y bloquea el brazo al cortar la potencia o ante
// cualquier fallo del supervisor (lógica a prueba de fallo) (src/core/examples/quirurgico).
// Fuentes de datos:
//  - Frenos de resorte para servomotores pequeños (tipo 1 N·m / 24 V): Ø50 × 20, agujero 8 mm con cubo estriado,
//    3 × M3 en Ø42, bobina ≈ 8 W, entrehierro 0,2 mm, tiempo de aplicación ≈ 20 ms (E).
//  - AliExpress «electromagnetic brake 24V motor brake» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-electromagnetic-brake-24V-motor-brake.html
// ESTIMADO (E): precio orientativo AU$25–50 (sin verificar); masa ≈ 180 g; se dibuja con la cara de montaje en z = 0 y el
// cubo del eje saliendo por +Z.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'freno-electromagnetico-24v',
  category: 'actuador',
  name: 'Freno electromagnético de resorte 24 V Ø50 (1 N·m)',
  vendor: 'Genérico (AliExpress)',
  model: 'Freno de seguridad aplicado por resorte · 24 V CC · 1 N·m · Ø50 × 20 · eje Ø8',
  summary: 'Freno electromagnético de seguridad Ø50 × 20 mm: un resorte aprieta el disco de fricción contra la armadura y la bobina de 24 V (8 W) lo libera, de modo que sin tensión la articulación queda bloqueada con 1 N·m en el eje del motor (20 N·m tras el reductor 20:1). Lógica a prueba de fallo: cualquier corte del supervisor o de la alimentación frena los brazos.',
  specs: {
    'Tipo': 'Freno de seguridad aplicado por resorte, liberado con tensión (fail-safe)',
    'Par de retención': '1 N·m en el eje del motor → ≈ 20 N·m en la articulación (E)',
    'Bobina': '24 V CC · ≈ 8 W · liberación en ≈ 30 ms, aplicación en ≈ 20 ms (E)',
    'Eje': 'Cubo estriado para eje Ø8 (con prisionero) (E)',
    'Entrehierro': '0,2 mm (ajustable con las arandelas de los tornillos) (E)',
    'Tamaño': 'Ø50 × 20 mm (26 con el cubo)',
    'Masa': '≈ 180 g (E)',
    'Aplicación': 'Bloqueo de las articulaciones del RCM sin tensión',
    'Compra': 'AliExpress (frenos para servomotores pequeños)',
    'Precio orientativo': 'AU$25–50 (sin verificar)',
    'Compatibilidad': 'Diodo de rueda libre o supresor en la bobina; liberar el freno 50 ms antes de dar par al motor; es freno de parada, no de servicio.',
  },
  // envolvente construida: cuerpo Ø50 (z 0…20) + cubo Ø20 hasta z = 26 y cables 6 mm por +X
  dims: { w: 56, d: 50, h: 26 },
  mass: 180,
  price: 'AU$25–50 (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · freno electromagnético 24 V (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-electromagnetic-brake-24V-motor-brake.html' },
  ],
  origin: 'Centro de la cara de montaje (lado del motor) en el origen; eje en +Z; cuerpo de la bobina Ø50 de z = 0 a 14, armadura y disco de fricción hasta z = 20 y cubo estriado Ø20 hasta z = 26; cables de la bobina por +X.',
  mount: 'Tres tornillos M3 ▽8 en Ø42 (a 0° + k·120°) a la brida del motor con casquillos distanciadores (fijan el entrehierro) (E); cubo con prisionero M4 sobre el eje Ø8.',
  build: (cad) => {
    const R = 25;
    // cuerpo de la bobina: perfil (radio, z) acotado y revolucionado, con el alojamiento anular de la bobina
    const s = cad.sketch('XZ', 0, undefined, undefined, 'Perfil cuerpo');
    s.centerline(0, -1, 0, 28);
    s.polyline([[6, 0], [R, 0], [R, 14], [21, 14], [21, 4], [13, 4], [13, 14], [6, 14]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'horizontal', refs: [pid(6, 0), pid(R, 0)], value: 19, labelX: 15, labelY: -4 });
    s.dimension({ type: 'vertical', refs: [pid(R, 0), pid(R, 14)], value: 14, labelX: R + 6, labelY: 7 });
    const body = cad.revolve({ sketch: s.finish(), axis: s.entities()[0].id, color: '#2a2d33', name: 'Cuerpo de la bobina' });
    cad.setMaterial(body.bodyId, 'steel');
    const tM3 = cad.cylinder({ x: 21, y: 0, z: -1, r: 1.3, h: 16, name: 'Taladro M3' });
    cad.patternCirc({ body: tM3.bodyId, count: 3 });
    cad.combine({ base: body.bodyId, tool: tM3.bodyId, op: 'cut' });
    // bobina de cobre en el alojamiento anular
    const coil = cad.cylinder({ z: 4.5, r: 20.5, h: 9, color: '#b87333', name: 'Bobina 24 V' });
    cad.cylinder({ z: 4, r: 13.5, h: 10, op: 'remove', body: coil.bodyId });
    cad.setMaterial(coil.bodyId, 'copper');
    // armadura (placa móvil) y disco de fricción con el cubo estriado
    const arm = cad.cylinder({ z: 14.2, r: R, h: 2.8, color: '#9aa4b0', name: 'Armadura' });
    cad.cylinder({ z: 14, r: 10.5, h: 3.2, op: 'remove', body: arm.bodyId });
    cad.setMaterial(arm.bodyId, 'steel');
    const disc = cad.cylinder({ z: 17, r: 23, h: 3, color: '#5a4632', name: 'Disco de fricción' });
    cad.cylinder({ z: 16.5, r: 10, h: 4, op: 'remove', body: disc.bodyId });
    cad.setMaterial(disc.bodyId, 'rubber');
    const hub = cad.cylinder({ z: 14.5, r: 10, h: 11.5, color: '#c8cdd4', name: 'Cubo estriado Ø20' });
    cad.hole({ body: hub.bodyId, x: 0, y: 0, diameter: 8, depth: 0 });
    cad.cylinder({ x: 10, y: 0, z: 23, r: 2, h: 6, axis: 'x', op: 'remove', body: hub.bodyId });
    cad.setMaterial(hub.bodyId, 'aluminum');
    // resortes (3) entre cuerpo y armadura, visibles en Ø36
    for (let k = 0; k < 3; k++) {
      const a = Math.PI / 3 + (k * 2 * Math.PI) / 3;
      const sp = cad.cylinder({ x: 18 * Math.cos(a), y: 18 * Math.sin(a), z: 13.5, r: 1.5, h: 1, color: '#9aa4b0', name: 'Resorte' });
      cad.setMaterial(sp.bodyId, 'steel');
    }
    // cables de la bobina por +X
    const cable = cad.box({ x: R + 3, y: 0, z: 2, w: 6, d: 5, h: 3, color: '#2a2a2a', name: 'Cables de la bobina' });
    cad.setMaterial(cable.bodyId, 'rubber');
  },
};

export default part;
