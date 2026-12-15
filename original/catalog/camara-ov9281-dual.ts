// Módulo de cámara doble OV9281 (OmniVision, obturador global, 1 MP monocromo) sincronizado por USB: los dos
// sensores del endoscopio estéreo Ø10 del robot quirúrgico CET-QUIR; en el endoscopio propio los dos sensores
// se desmontan de la placa y van en la punta del tubo con cables flex, y la placa USB queda en la carcasa
// (src/core/examples/quirurgico).
// Fuentes de datos:
//  - OmniVision OV9281 (ficha del fabricante, verificada 2026-10-19): 1 MP 1280 × 800, píxel 3,0 µm, obturador
//    global, 120 fps a resolución completa, formato óptico 1/4". https://www.ovt.com/products/ov9281/
//  - Listados AliExpress «OV9281 dual camera USB» (2026-10-19, precios en AU$): módulos binoculares sincronizados
//    2560 × 800 a 60–120 fps por USB 2.0/3.0, AU$79–167. https://www.aliexpress.com/w/wholesale-OV9281-dual-camera-usb-global-shutter.html
// ESTIMADO (E): PCB 80 × 25 × 1,6 con dos objetivos M12 (Ø14 × 16) a 60 mm de base estéreo, conector micro-USB
// en el borde −Y, 4 × Ø2,2 en 72 × 18, chip puente USB en el centro; masa ≈ 25 g.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'camara-ov9281-dual',
  category: 'electronica',
  name: 'Cámara doble OV9281 global shutter USB (estéreo)',
  vendor: 'Genérico (sensor OmniVision OV9281)',
  model: '2 × OV9281 · 2560 × 800 a 60–120 fps · USB 2.0/3.0 · base 60 mm',
  summary: 'Módulo binocular con dos sensores OmniVision OV9281 de obturador global (1280 × 800 monocromo, píxel 3 µm, hasta 120 fps) sincronizados y unidos en un solo flujo USB de 2560 × 800. Fuente de imagen del endoscopio estéreo: sin distorsión de movimiento y con ambos ojos expuestos en el mismo instante, lo que necesita la triangulación de la punta del instrumento.',
  specs: {
    'Sensor': '2 × OmniVision OV9281 · 1/4" · 1280 × 800 · píxel 3,0 µm · monocromo',
    'Obturador': 'Global (ambos sensores sincronizados por hardware)',
    'Velocidad': '60 fps (USB 2.0) o 120 fps (USB 3.0) a 2560 × 800',
    'Óptica': '2 × objetivo M12 (se sustituyen por microóptica en el endoscopio propio)',
    'Base estéreo': '60 mm en la placa (≈ 4 mm en el endoscopio Ø10)',
    'Interfaz': 'USB UVC (sin driver) · 5 V / ≈ 300 mA',
    'Tamaño': '80 × 25 × 1,6 mm (PCB); 19 mm con los objetivos',
    'Taladros': '4 × Ø2,2 en 72 × 18 (E)',
    'Masa': '≈ 25 g (E)',
    'Aplicación': 'Sensores del endoscopio estéreo',
    'Compra': 'AliExpress (módulos binoculares UVC)',
    'Precio en AliExpress (2026-10-19)': 'AU$79–167 según velocidad e interfaz (≈ US$52–110)',
    'Compatibilidad': 'Monocromo: la imagen en color del quirófano simulado exige un tercer sensor o iluminación conmutada RGB; calibrar estéreo tras montar la óptica.',
  },
  // envolvente construida: PCB 80 × 25 (z 0…1,6) con objetivos hasta z = 19 y conector micro-USB saliendo 1 mm por −Y
  dims: { w: 80, d: 26, h: 19 },
  mass: 25,
  price: 'AU$79–167 (AliExpress, 2026-10-19; ≈ US$52–110)',
  links: [
    { label: 'AliExpress · OV9281 dual USB (búsqueda, precios vistos 2026-10-19)', url: 'https://www.aliexpress.com/w/wholesale-OV9281-dual-camera-usb-global-shutter.html' },
    { label: 'OmniVision · OV9281 (ficha, verificada)', url: 'https://www.ovt.com/products/ov9281/' },
  ],
  origin: 'Centro de la PCB en el origen (cara inferior en z = 0); ejes ópticos paralelos a +Z en x = ±30 (base 60); conector micro-USB en el borde −Y; chip puente USB en el centro.',
  mount: 'Cuatro taladros Ø2,2 (M2) en 72 × 18 mm (E); dejar libre la cara −Y para el cable USB; los objetivos M12 se enfocan a rosca.',
  build: (cad) => {
    const s = cad.sketch('XY', 0, undefined, undefined, 'Planta PCB');
    s.rectCentered(0, 0, 80, 25);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: 80, labelX: 0, labelY: -17 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: 25, labelX: 46, labelY: 0 });
    const pcb = cad.extrude({ sketch: s.finish(), distance: 1.6, color: '#1f5a3a', name: 'PCB' });
    cad.setMaterial(pcb.bodyId, 'plastic');
    for (const [x, y] of [[-36, -9], [36, -9], [36, 9], [-36, 9]]) cad.hole({ body: pcb.bodyId, x, y, diameter: 2.2, depth: 0 });
    // dos sensores OV9281 con portaobjetivo M12 (Ø14 × 16) y lente frontal
    for (const x of [-30, 30]) {
      const sensor = cad.box({ x, y: 0, z: 1.6, w: 9, d: 9, h: 1.4, color: '#111', name: 'Sensor OV9281' });
      cad.setMaterial(sensor.bodyId, 'plastic');
      const holder = cad.cylinder({ x, y: 0, z: 3, r: 7, h: 16, color: '#1c1f26', name: 'Objetivo M12' });
      cad.cylinder({ x, y: 0, z: 17.5, r: 4.5, h: 2, op: 'remove', body: holder.bodyId });
      cad.setMaterial(holder.bodyId, 'plastic');
      const lens = cad.cylinder({ x, y: 0, z: 17.5, r: 4, h: 1, color: '#3b6ea8', name: 'Lente frontal' });
      cad.setMaterial(lens.bodyId, 'glass');
    }
    // chip puente USB y conector micro-USB en el borde −Y
    const chip = cad.box({ x: 0, y: 2, z: 1.6, w: 9, d: 9, h: 1.2, color: '#111', name: 'Chip puente USB' });
    cad.setMaterial(chip.bodyId, 'plastic');
    const usb = cad.box({ x: 0, y: -10.5, z: 1.6, w: 7.5, d: 6, h: 2.6, color: '#c8cdd4', name: 'Conector micro-USB' });
    cad.setMaterial(usb.bodyId, 'steel');
  },
};

export default part;
