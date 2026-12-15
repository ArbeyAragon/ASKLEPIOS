// Pantalla LCD de 5,5" 2560 × 1440 (LS055R1SX04 o similar, la de los visores VR y las impresoras de resina) con
// placa controladora MIPI→HDMI: una por ojo en el visor estéreo de la consola del robot quirúrgico CET-QUIR
// (src/core/examples/quirurgico). 538 ppp: con lentes de 40–50 mm de focal da la nitidez que exige la sutura.
// Fuentes de datos:
//  - Panel Sharp LS055R1SX04 (habitual en los kits): área activa 68,04 × 120,96 mm, contorno ≈ 74 × 131,5 × 1,5 mm,
//    2560 × 1440, 538 ppp, MIPI DSI de 4 carriles; placa controladora HDMI genérica ≈ 100 × 45 mm (E).
//  - AliExpress «5.5 inch 2560x1440 LCD HDMI» (búsqueda; la página no cargó resultados: sin verificar):
//    https://www.aliexpress.com/w/wholesale-5.5-inch-2560x1440-LCD-HDMI.html
// ESTIMADO (E): precio orientativo AU$60–120 el kit panel + controladora (sin verificar); masa 45 g de panel + 40 g de
// placa; la controladora se dibuja bajo el panel con los componentes hacia −Z y el flex de 40 pines por el borde −Y.
import type { CatalogPart } from '../types';

const part: CatalogPart = {
  id: 'pantalla-5-5-2k',
  category: 'electronica',
  name: 'Pantalla LCD 5,5" 2560 × 1440 con controladora HDMI',
  vendor: 'Genérico (panel Sharp LS055R1SX04 o similar)',
  model: '5,5" 2K · 2560 × 1440 · 538 ppp · MIPI DSI → HDMI',
  summary: 'Panel LCD IPS de 5,5" y 2560 × 1440 (538 ppp) con placa controladora que lo alimenta y lo convierte de HDMI a MIPI DSI: una pantalla por ojo en el visor estéreo de la consola, vista a través de lentes de 40–50 mm de focal. El contorno del panel es de 74 × 131,5 × 1,5 mm y la controladora de 100 × 45 mm va detrás.',
  specs: {
    'Panel': 'IPS 5,5" · 2560 × 1440 · 538 ppp · área activa 68,04 × 120,96 mm',
    'Interfaz del panel': 'MIPI DSI de 4 carriles (flex de 40 pines)',
    'Controladora': 'HDMI 1.4 → MIPI · 5 V / ≈ 1 A · 60 Hz',
    'Brillo / contraste': '≈ 350 cd/m² · 1000:1 (E)',
    'Tamaño': 'Panel 74 × 131,5 × 1,5 mm · controladora 100 × 45 × 12 mm',
    'Masa': '≈ 85 g (panel 45 + controladora 40) (E)',
    'Aplicación': 'Visor estéreo de la consola (una por ojo)',
    'Compra': 'AliExpress (kits para VR / impresoras de resina)',
    'Precio orientativo': 'AU$60–120 el kit panel + controladora (sin verificar)',
    'Compatibilidad': 'Dos salidas HDMI (una por ojo) desde el ordenador de la consola; el panel se orienta en vertical (retrato) y la imagen se gira por software.',
  },
  // envolvente construida: panel 74 × 131,5 (z 0…1,5) + flex por −Y hasta y = −70,75 y controladora con componentes hasta z = −12
  dims: { w: 100, d: 136.5, h: 13.6 },
  mass: 85,
  price: 'AU$60–120 el kit (AliExpress; sin verificar)',
  links: [
    { label: 'AliExpress · LCD 5,5" 2560 × 1440 HDMI (búsqueda; sin verificar)', url: 'https://www.aliexpress.com/w/wholesale-5.5-inch-2560x1440-LCD-HDMI.html' },
  ],
  origin: 'Centro del panel en el origen; superficie de la imagen en z = 1,5 mirando a +Z; lado largo (131,5) en Y; flex del panel por el borde −Y hasta la controladora (100 × 45) situada bajo el panel con los componentes hacia −Z.',
  mount: 'El panel se pega por su marco de 3 mm (fuera del área activa) a la pieza impresa del visor con adhesivo de doble cara; la controladora lleva 4 × Ø3 en 92 × 37 (E) y se atornilla al chasis del visor.',
  build: (cad) => {
    const W = 74, L = 131.5;
    // panel: contorno acotado 74 × 131,5 y espesor 1,5 (vidrio con el área activa negra)
    const s = cad.sketch('XY', 0, undefined, undefined, 'Contorno panel');
    s.rectCentered(0, 0, W, L);
    const [inf, der, sup, izq] = s.entities().map((e) => e.id);
    s.dimension({ type: 'lineLine', refs: [izq, der], value: W, labelX: 0, labelY: -72 });
    s.dimension({ type: 'lineLine', refs: [inf, sup], value: L, labelX: 44, labelY: 0 });
    const panel = cad.extrude({ sketch: s.finish(), distance: 1.5, color: '#e9eef2', name: 'Panel LCD 5,5"' });
    cad.setMaterial(panel.bodyId, 'glass');
    const active = cad.box({ x: 0, y: 0, z: 1.5, w: 68.04, d: 120.96, h: 0.1, color: '#0b0d12', name: 'Área activa 2560 × 1440' });
    cad.setMaterial(active.bodyId, 'plastic');
    // flex MIPI de 40 pines por el borde −Y, doblado hacia la controladora
    const flex = cad.box({ x: 0, y: -68, z: -1.5, w: 30, d: 5.5, h: 1.5, color: '#c9a84c', name: 'Flex MIPI 40 pines' });
    cad.setMaterial(flex.bodyId, 'brass');
    // controladora 100 × 45 × 1,6 bajo el panel (z −3…−1,4) con componentes hacia −Z
    const pcb = cad.box({ x: 0, y: -30, z: -3, w: 100, d: 45, h: 1.6, color: '#1f5a3a', name: 'Controladora HDMI→MIPI' });
    for (const [x, y] of [[-46, -48.5], [46, -48.5], [46, -11.5], [-46, -11.5]]) cad.hole({ body: pcb.bodyId, x, y, diameter: 3, depth: 0 });
    cad.setMaterial(pcb.bodyId, 'plastic');
    const hdmi = cad.box({ x: 44, y: -30, z: -9, w: 12, d: 15, h: 6, color: '#c8cdd4', name: 'Conector HDMI' });
    cad.setMaterial(hdmi.bodyId, 'steel');
    const usb = cad.box({ x: 44, y: -12, z: -5.6, w: 12, d: 8, h: 2.6, color: '#c8cdd4', name: 'Alimentación micro-USB' });
    cad.setMaterial(usb.bodyId, 'steel');
    const ic = cad.box({ x: -10, y: -30, z: -5, w: 14, d: 14, h: 2, color: '#111', name: 'Chip conversor' });
    cad.setMaterial(ic.bodyId, 'plastic');
    const fpc = cad.box({ x: 0, y: -50, z: -5.5, w: 32, d: 4, h: 2.5, color: '#f0f0f0', name: 'Conector del flex' });
    cad.setMaterial(fpc.bodyId, 'plastic');
    const btn = cad.box({ x: -40, y: -14, z: -12, w: 6, d: 6, h: 9, color: '#2a2d33', name: 'Botones' });
    cad.setMaterial(btn.bodyId, 'plastic');
  },
};

export default part;
