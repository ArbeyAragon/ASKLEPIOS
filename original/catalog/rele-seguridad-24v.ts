// Relé de seguridad de 24 V CC con dos canales de entrada y contactos de salida guiados (relés de contactos
// forzados, tipo PNOZ X / SR genérico de 22,5 mm para carril DIN): corte redundante de la alimentación de potencia
// de los brazos del robot quirúrgico CET-QUIR, mandado por el supervisor (eda-quir-supervisor) y la seta de
// emergencia; la realimentación (EDM) de los contactos vuelve al supervisor (src/core/examples/quirurgico).
// Alternativa barata: dos relés de potencia de 30 A / 24 V con contacto auxiliar de realimentación.
// Fuentes de datos:
//  - Relé de seguridad genérico de 22,5 mm: carcasa 22,5 × 99 × 114 mm (ancho × alto × fondo) para carril DIN 35,
//    bornes de tornillo en dos filas arriba y abajo, 3 NA de seguridad + 1 NC auxiliar, 6 A, LEDs de estado (E).
//  - AliExpress «safety relay 24V dual channel» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-safety-relay-24V-dual-channel.html
// ESTIMADO (E): precio orientativo AU$25–60 el relé de seguridad genérico (sin verificar) · AU$5–10 cada relé de
// potencia de 30 A; masa ≈ 220 g; se dibuja con la cara del carril DIN en y = 0 y los bornes mirando a +Y.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'rele-seguridad-24v',
  category: 'electronica',
  name: 'Relé de seguridad 24 V de dos canales (contactos guiados)',
  vendor: 'Genérico (tipo PNOZ X / SR, 22,5 mm)',
  model: '24 V CC · 2 canales de entrada · 3 NA + 1 NC guiados · 6 A · carril DIN',
  summary: 'Módulo de relé de seguridad de 22,5 mm para carril DIN: dos canales de entrada de 24 V (seta de emergencia y supervisor), rearme manual y tres contactos de salida NA de seguridad con contactos guiados más uno NC de realimentación. Corta de forma redundante la alimentación de potencia de los tres brazos; la realimentación avisa al supervisor si un contacto se ha soldado.',
  specs: {
    'Alimentación': '24 V CC (≈ 2 W)',
    'Entradas': '2 canales (seta + supervisor) con detección de cortocircuito transversal · rearme manual o automático',
    'Salidas': '3 NA de seguridad (contactos guiados) + 1 NC auxiliar de realimentación (EDM)',
    'Corriente de contactos': '6 A / 250 V CA · 6 A / 24 V CC (E)',
    'Tiempo de respuesta': '< 30 ms (E)',
    'Tamaño': '22,5 × 99 × 114 mm (ancho × alto × fondo), carril DIN 35',
    'Masa': '≈ 220 g (E)',
    'Aplicación': 'Corte redundante de la potencia de los brazos',
    'Compra': 'AliExpress (genérico) · Pilz / Schneider / Omron para el original',
    'Precio orientativo': 'AU$25–60 el relé de seguridad genérico · alternativa: 2 × relé de potencia 30 A / 24 V con contacto auxiliar AU$5–10 cada uno (sin verificar)',
    'Compatibilidad': 'Los contactores de potencia de los brazos van en serie con dos salidas NA (dos canales); la plataforma no es equipo médico certificado.',
  },
  // envolvente construida: carcasa 22,5 (X) × 114 (Y, fondo desde el carril) × 99 (Z) con el clip del carril DIN hasta y = −3 y el rótulo hasta y = 114,75
  dims: { w: 22.5, d: 117.8, h: 99 },
  mass: 220,
  price: 'AU$25–60 (AliExpress; sin verificar) · alternativa 2 × relé 30 A AU$5–10',
  links: [
    { label: 'AliExpress · relé de seguridad 24 V dos canales (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-safety-relay-24V-dual-channel.html' },
  ],
  origin: 'Centro de la cara del carril DIN en el origen: la carcasa ocupa x = ±11,25, y = 0…114 (fondo, la cara frontal con los LEDs en y = 114) y z = ±49,5 (alto); dos filas de bornes de tornillo en las caras superior (z = 49,5) e inferior (z = −49,5) cerca del frente; pestaña del carril DIN hacia −Y.',
  mount: 'Clip para carril DIN 35 mm (TS35) en la cara y = 0; bornes de tornillo para hilo de 0,2–2,5 mm² en ambas caras (4 + 4 arriba, 4 + 4 abajo).',
  build: (cad) => {
    const W = 22.5, D = 114, H = 99;
    // carcasa: perfil lateral (Y, Z) acotado y extruido simétrico 22,5 en X; el frente es escalonado (zona de LEDs)
    const s = cad.sketch('YZ', 0, undefined, undefined, 'Perfil lateral');
    s.polyline([[-H / 2, 0], [H / 2, 0], [H / 2, 80], [H / 2 - 16, 80], [H / 2 - 16, D], [-H / 2 + 16, D], [-H / 2 + 16, 80], [-H / 2, 80]], { closed: true });
    const pid = (x: number, y: number) => s.points().find((p) => Math.abs(p.x - x) < 1e-6 && Math.abs(p.y - y) < 1e-6)?.id ?? '';
    s.dimension({ type: 'vertical', refs: [pid(-H / 2, 0), pid(H / 2, 0)], value: H, labelX: -6, labelY: 0 });
    s.dimension({ type: 'horizontal', refs: [pid(H / 2, 0), pid(H / 2, 80)], value: 80, labelX: 40, labelY: H / 2 + 6 });
    s.dimension({ type: 'horizontal', refs: [pid(H / 2 - 16, 80), pid(H / 2 - 16, D)], value: 34, labelX: 97, labelY: H / 2 - 10 });
    const body = cad.extrude({ sketch: s.finish(), distance: W, direction: 'symmetric', color: '#8d9299', name: 'Carcasa 22,5 mm' });
    cad.setMaterial(body.bodyId, 'plastic');
    // pestaña del carril DIN (hueco de 35 mm) y clip
    cad.box({ x: 0, y: 0, z: -17.5, w: 24, d: 6, h: 35, op: 'remove', body: body.bodyId });
    const clip = cad.box({ x: 0, y: -1.5, z: -20, w: 20, d: 3, h: 4, color: '#2a2d33', name: 'Clip del carril DIN' });
    cad.setMaterial(clip.bodyId, 'plastic');
    // bornes de tornillo: 2 filas de 4 en las caras superior e inferior de los escalones (y = 60…78)
    for (const sz of [1, -1]) for (let k = 0; k < 4; k++) {
      const y = 48 + k * 8;
      cad.cylinder({ x: 0, y, z: sz * (H / 2) - (sz > 0 ? 6 : 0), r: 2.2, h: 6, op: 'remove', body: body.bodyId });
      const screw = cad.cylinder({ x: 0, y, z: sz * (H / 2) - (sz > 0 ? 5 : -1), r: 1.8, h: 4, color: '#c8cdd4', name: 'Tornillo de borne' });
      cad.setMaterial(screw.bodyId, 'steel');
    }
    // frente: 4 LEDs de estado (alimentación, canal 1, canal 2, salida) y rótulo
    const colors = ['#2ecc40', '#2ecc40', '#2ecc40', '#e8c21a'];
    colors.forEach((c, i) => {
      const led = cad.cylinder({ x: 0, y: D, z: 30 - i * 8, r: 1.5, h: 1, axis: 'y', color: c, name: 'LED de estado' });
      cad.setMaterial(led.bodyId, 'glass');
    });
    const label = cad.box({ x: 0, y: D + 0.25, z: -30, w: 16, d: 0.5, h: 40, color: '#f0f0f0', name: 'Rótulo' });
    cad.setMaterial(label.bodyId, 'plastic');
  },
};

export default part;
