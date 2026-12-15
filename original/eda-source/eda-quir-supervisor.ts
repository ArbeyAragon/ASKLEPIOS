// Ejemplo: supervisor de seguridad independiente del robot quirúrgico CET-QUIR
// (docs/electronica/QUIR_SUPERVISOR.md). Dos canales de parada segura que cortan
// los 24 V de los brazos con dos P-MOSFET IRF9540 en serie: el canal 1 lo
// gobierna un STM32G431KB (pulso de watchdog de la consola a 100 Hz, cadena de
// la seta de emergencia, presencia del cirujano, ventana de los 24 V,
// realimentación de los dos interruptores); el canal 2 es lógica discreta sin
// programa: detector de pulso perdido (diodo, condensador y descarga) con un
// comparador LM358 cuya entrada son los mismos pulsos pasados por el segundo
// contacto de la seta. Tres frenos electromagnéticos de 24 V por MOSFET N con
// diodo de rueda libre, alimentados desde la salida protegida (sin potencia los
// frenos se aplican solos), lámpara de estado y CAN. Simulación: arranque con el
// pulso presente → potencia habilitada y frenos liberados; a los 60 ms el pulso
// desaparece → los dos canales cortan en menos de 20 ms y los frenos se aplican.
import type { EdaDocument } from '../types';
import type { EdaExample } from './types';
import { builder } from './_builder';
import { L } from '../../i18n';
import { fanout, loadRoutes, routeStaged } from './eda-ctrl-inversor-foc';
import RUTAS from './_quir-supervisor-rutas.json';

export const SUPERVISOR_BOARD = { w: 120, h: 90 };

type B = ReturnType<typeof builder>;
type S = ReturnType<B['sym']>;

function build(): EdaDocument {
  const b = builder();
  const DK = 'https://www.digikey.com/en/products/result?keywords=';
  const LC = 'https://www.lcsc.com/search?q=';
  const r0805 = { footprintId: 'r-0805' };
  const c0805 = { footprintId: 'c-0805' };
  const c1210 = { footprintId: 'c-1210' };
  const off = (s: S) => b.part(s, { offBoard: '1' });

  // ---------- entrada de 24 V, medida y reguladores ----------
  const V0 = b.sym('fuente-dc', 'V0', '24V', 6, 10, 0, { footprintId: 'xt30-tht', spiceParams: { rs: 0.05 } });
  const C1 = b.sym('capacitor-electrolitico', 'C1', '100u', 14, 10, 90, { footprintId: 'c-radial-10', spiceParams: { esr: 0.1, vmax: 50 } });
  const R1 = b.sym('resistor', 'R1', '100k', 22, 6, 90, r0805);
  const R2 = b.sym('resistor', 'R2', '10k', 22, 16, 90, r0805);
  const U4 = b.sym('modulo-dcdc-5v', 'U4', 'LM2596 5V', 36, 10);
  const C2 = b.sym('capacitor', 'C2', '10u', 48, 10, 90, c1210);
  const U5 = b.sym('regulador-ams1117-33', 'U5', 'AMS1117-3.3', 60, 10);
  const C3 = b.sym('capacitor', 'C3', '10u', 72, 10, 90, c1210);

  // ---------- canal 1: P-MOSFET gobernado por el supervisor ----------
  const Q1 = b.sym('mosfet-p-irf9540', 'Q1', 'IRF9540', 92, 8);
  const R12 = b.sym('resistor', 'R12', '10k', 104, 4, 90, r0805);
  const D3 = b.sym('diodo-zener', 'D3', '12V', 110, 8, 90, { footprintId: 'd-axial-7.62' });
  const R13 = b.sym('resistor', 'R13', '4k7', 104, 18, 90, r0805);
  const Q4 = b.sym('bjt-npn-2n2222', 'Q4', 'MMBT2222A', 112, 22, 0, { footprintId: 'sot-23-3' });
  const R14 = b.sym('resistor', 'R14', '10k', 100, 26, 0, r0805);
  // ---------- canal 2: P-MOSFET gobernado por la lógica discreta ----------
  const Q2 = b.sym('mosfet-p-irf9540', 'Q2', 'IRF9540', 128, 8);
  const R11 = b.sym('resistor', 'R11', '10k', 140, 4, 90, r0805);
  const D2 = b.sym('diodo-zener', 'D2', '12V', 146, 8, 90, { footprintId: 'd-axial-7.62' });
  const R10 = b.sym('resistor', 'R10', '4k7', 140, 18, 90, r0805);
  const Q3 = b.sym('bjt-npn-2n2222', 'Q3', 'MMBT2222A', 148, 22, 0, { footprintId: 'sot-23-3' });
  const R9 = b.sym('resistor', 'R9', '10k', 136, 26, 0, r0805);
  // realimentación de los dos interruptores y salida a los brazos
  const R16 = b.sym('resistor', 'R16', '100k', 160, 4, 90, r0805);
  const R17 = b.sym('resistor', 'R17', '10k', 160, 16, 90, r0805);
  const R18 = b.sym('resistor', 'R18', '100k', 168, 4, 90, r0805);
  const R19 = b.sym('resistor', 'R19', '10k', 168, 16, 90, r0805);
  const J3 = b.sym('bornera-2', 'J3', 'BRAZOS', 178, 10);
  const RL = b.sym('resistor', 'R39', '8', 186, 10, 90, r0805);

  // ---------- supervisor STM32G431KB ----------
  const U1 = b.sym('mcu-stm32g431-supervisor', 'U1', 'STM32G431KB', 22, 56, 0, { spiceParams: { twd: 0.015, tstart: 0.004, v24min: 1.6, v24max: 2.7 } });
  const C4 = b.sym('capacitor', 'C4', '100n', 4, 36, 90, c0805);
  const C5 = b.sym('capacitor', 'C5', '100n', 10, 36, 90, c0805);
  const C6 = b.sym('capacitor', 'C6', '1u', 16, 36, 90, c0805);
  const C8 = b.sym('capacitor', 'C8', '100n', 22, 36, 90, c0805);
  const R20 = b.sym('resistor', 'R20', '10k', 28, 36, 90, r0805);
  const J1 = b.sym('header-1x04', 'J1', 'SWD', 6, 78);
  const SW3 = b.sym('pulsador', 'SW3', 'REARME', 40, 78);
  const R21 = b.sym('resistor', 'R21', '10k', 34, 36, 90, r0805);

  // ---------- watchdog de la consola, seta de dos contactos y detector de pulso perdido ----------
  const J2 = b.sym('header-1x02', 'J2', 'CONSOLA', 50, 36);
  // pulso de 100 Hz (1 ms en alto) desde la consola; a los 60 ms la fuente se abre: la consola ha dejado de responder
  const V1 = b.sym('fuente-pulso', 'V1', 'WD 100Hz', 50, 48, 0, { spiceParams: { v1: 0, v2: 3.3, td: 0.001, tr: 1e-5, tf: 1e-5, pw: 0.001, per: 0.01, rs: 50, fault: 'open', faultAt: 0.06 } });
  const R3 = b.sym('resistor', 'R3', '1k', 60, 36, 0, r0805);
  const R4 = b.sym('resistor', 'R4', '100k', 66, 46, 90, r0805);
  const SW1 = b.sym('interruptor', 'SW1', 'SETA 1', 74, 36);
  const SW2 = b.sym('interruptor', 'SW2', 'SETA 2', 80, 56);
  const R15 = b.sym('resistor', 'R15', '10k', 90, 62, 90, r0805);
  const R5 = b.sym('resistor', 'R5', '1k', 90, 36, 0, r0805);
  const D1 = b.sym('diodo-schottky', 'D1', '1N5819', 100, 36, 0, { footprintId: 'sod-123' });
  const C7 = b.sym('capacitor', 'C7', '100n', 98, 42, 90, c0805);
  const R6 = b.sym('resistor', 'R6', '150k', 116, 44, 90, r0805);
  const U2 = b.sym('opamp-lm358', 'U2', 'LM358', 130, 48);
  const R7 = b.sym('resistor', 'R7', '22k', 120, 58, 90, r0805);
  const R8 = b.sym('resistor', 'R8', '10k', 120, 70, 90, r0805);
  const C9 = b.sym('capacitor', 'C9', '100n', 124, 54, 90, c0805);

  // ---------- presencia del cirujano, lámpara, frenos y CAN ----------
  const J7 = b.sym('header-1x03', 'J7', 'PRESENCIA', 50, 66);
  const V2 = b.sym('fuente-dc', 'V2', '3.3V', 50, 78, 0, { spiceParams: { rs: 100 } });
  const R22 = b.sym('resistor', 'R22', '100k', 60, 74, 90, r0805);
  const R23 = b.sym('resistor', 'R23', '1k', 62, 86, 0, r0805);
  const D4 = b.sym('led-5mm', 'D4', 'verde', 72, 86, 0, { spiceParams: { color: 'green' } });
  const R24 = b.sym('resistor', 'R24', '1k', 62, 94, 0, r0805);
  const D5 = b.sym('led-5mm', 'D5', 'rojo', 72, 94);
  const BR = [1, 2, 3].map((k) => {
    const y = 70 + (k - 1) * 16;
    const Q = b.sym('mosfet-n-irlz44', `Q${4 + k}`, 'IRLZ44N', 100, y + 4);
    const Rg = b.sym('resistor', `R${24 + k}`, '100', 90, y + 4, 0, r0805);
    const Rp = b.sym('resistor', `R${27 + k}`, '10k', 94, y + 10, 90, r0805);
    const D = b.sym('diodo-1n4007', `D${5 + k}`, '1N4007', 110, y - 2, 90);
    const J = b.sym('bornera-2', `J${3 + k}`, `FRENO ${k}`, 118, y);
    const Lc = b.sym('inductor', `L${k}`, '100m', 140, y - 4, 90);
    const Rc = b.sym('resistor', `R${35 + k}`, '48', 148, y + 6, 90, r0805);
    return { Q, Rg, Rp, D, J, Lc, Rc };
  });
  const U3 = b.sym('can-tcan1042', 'U3', 'TCAN1042HGV', 18, 110);
  const R35 = b.sym('resistor', 'R35', '120', 32, 110, 90, r0805);
  const C10 = b.sym('capacitor', 'C10', '100n', 38, 100, 90, c0805);
  const J8 = b.sym('header-1x03', 'J8', 'CAN', 46, 110);

  // ---------- redes ----------
  b.nets(V0, { '1': 'VIN24', '2': 'GND' });
  b.nets(C1, { '1': 'VIN24', '2': 'GND' });
  b.nets(R1, { '1': 'VIN24', '2': 'V24_SENSE' });
  b.nets(R2, { '1': 'V24_SENSE', '2': 'GND' });
  b.nets(U4, { 'IN+': 'VIN24', 'IN-': 'GND', 'OUT+': '+5V', 'OUT-': 'GND' });
  b.nets(C2, { '1': '+5V', '2': 'GND' });
  b.nets(U5, { IN: '+5V', GND: 'GND', OUT: '+3V3' });
  b.nets(C3, { '1': '+3V3', '2': 'GND' });
  // canal 1: Q1 entre la entrada y VMID; su puerta baja 12 V cuando EN1 enciende Q4
  b.nets(Q1, { S: 'VIN24', D: 'VMID', G: 'G1' });
  b.nets(R12, { '1': 'VIN24', '2': 'G1' });
  b.nets(D3, { K: 'VIN24', A: 'G1' });
  b.nets(R13, { '1': 'G1', '2': 'C_Q4' });
  b.nets(Q4, { C: 'C_Q4', B: 'B_Q4', E: 'GND' });
  b.nets(R14, { '1': 'EN1', '2': 'B_Q4' });
  // canal 2: Q2 entre VMID y VBRAZOS; su puerta baja cuando el comparador enciende Q3
  b.nets(Q2, { S: 'VMID', D: 'VBRAZOS', G: 'G2' });
  b.nets(R11, { '1': 'VMID', '2': 'G2' });
  b.nets(D2, { K: 'VMID', A: 'G2' });
  b.nets(R10, { '1': 'G2', '2': 'C_Q3' });
  b.nets(Q3, { C: 'C_Q3', B: 'B_Q3', E: 'GND' });
  b.nets(R9, { '1': 'CMP_OUT', '2': 'B_Q3' });
  b.nets(R16, { '1': 'VMID', '2': 'FB1' });
  b.nets(R17, { '1': 'FB1', '2': 'GND' });
  b.nets(R18, { '1': 'VBRAZOS', '2': 'FB2' });
  b.nets(R19, { '1': 'FB2', '2': 'GND' });
  b.nets(J3, { '1': 'VBRAZOS', '2': 'GND' });
  b.nets(RL, { '1': 'VBRAZOS', '2': 'GND' });
  off(RL);

  const mcu: Record<string, string> = {
    VDD: '+3V3', VDD2: '+3V3', VDDA: '+3V3', VSS: 'GND', VSS2: 'GND', VSSA: 'GND', NRST: 'NRST', PB8: 'BOOT0',
    PA0: 'V24_SENSE', PA1: 'FB1', PA2: 'FB2', PA3: 'WD_OK', PA4: 'ESTOP_OK', PA5: 'PRES', PA6: 'REARME',
    PA8: 'EN1', PA9: 'BRK1', PA10: 'BRK2', PA7: 'BRK3', PB0: 'LAMP_G', PF0: 'LAMP_R',
    PA11: 'CAN_RX', PA12: 'CAN_TX', PA13: 'SWDIO', PA14: 'SWCLK',
  };
  b.nets(U1, mcu, 3);
  b.unused(U1, Object.keys(mcu));
  [C4, C5, C6].forEach((c) => b.nets(c, { '1': '+3V3', '2': 'GND' }));
  b.nets(C8, { '1': 'NRST', '2': 'GND' });
  b.nets(R20, { '1': 'BOOT0', '2': 'GND' });
  b.nets(J1, { '1': '+3V3', '2': 'SWDIO', '3': 'SWCLK', '4': 'GND' });
  b.nets(SW3, { '1': 'REARME', '2': 'GND' });
  b.nets(R21, { '1': '+3V3', '2': 'REARME' });
  // watchdog: el pulso entra por el conector de la consola, pasa por el primer contacto de la seta y llega al
  // supervisor (WD_OK, con su descarga) y al detector de pulso perdido; el segundo contacto cierra la cadena de 3,3 V
  b.nets(J2, { '1': 'WD_IN', '2': 'GND' });
  b.nets(V1, { '1': 'WD_IN', '2': 'GND' });
  off(V1);
  b.nets(R3, { '1': 'WD_IN', '2': 'WD_S' });
  b.nets(SW1, { '1': 'WD_S', '2': 'WD_OK' });
  b.nets(R4, { '1': 'WD_OK', '2': 'GND' });
  b.nets(SW2, { '1': '+3V3', '2': 'ESTOP_OK' });
  b.nets(R15, { '1': 'ESTOP_OK', '2': 'GND' });
  b.nets(R5, { '1': 'WD_OK', '2': 'WD_D' });
  b.nets(D1, { A: 'WD_D', K: 'CWD' });
  b.nets(C7, { '1': 'CWD', '2': 'GND' });
  b.nets(R6, { '1': 'CWD', '2': 'GND' });
  b.nets(U2, { '+': 'CWD', '-': 'VREF1', OUT: 'CMP_OUT', 'V+': '+5V', GND: 'GND' });
  b.nets(R7, { '1': '+3V3', '2': 'VREF1' });
  b.nets(R8, { '1': 'VREF1', '2': 'GND' });
  b.nets(C9, { '1': '+5V', '2': 'GND' });
  // presencia, lámpara, frenos
  b.nets(J7, { '1': '+3V3', '2': 'PRES', '3': 'GND' });
  b.nets(V2, { '1': 'PRES', '2': 'GND' });
  off(V2);
  b.nets(R22, { '1': 'PRES', '2': 'GND' });
  b.nets(R23, { '1': 'LAMP_G', '2': 'LED_G' });
  b.nets(D4, { A: 'LED_G', K: 'GND' });
  b.nets(R24, { '1': 'LAMP_R', '2': 'LED_R' });
  b.nets(D5, { A: 'LED_R', K: 'GND' });
  BR.forEach((f, i) => {
    const k = i + 1;
    b.nets(f.Rg, { '1': `BRK${k}`, '2': `G_B${k}` });
    b.nets(f.Rp, { '1': `G_B${k}`, '2': 'GND' });
    b.nets(f.Q, { G: `G_B${k}`, D: `BRK${k}_D`, S: 'GND' });
    b.nets(f.D, { A: `BRK${k}_D`, K: 'VBRAZOS' });
    b.nets(f.J, { '1': 'VBRAZOS', '2': `BRK${k}_D` });
    b.nets(f.Lc, { '1': 'VBRAZOS', '2': `BRK${k}_M` });
    b.nets(f.Rc, { '1': `BRK${k}_M`, '2': `BRK${k}_D` });
    off(f.Lc); off(f.Rc);
  });
  b.nets(U3, { TXD: 'CAN_TX', RXD: 'CAN_RX', STB: 'GND', VIO: '+3V3', VCC: '+5V', CANH: 'CANH', CANL: 'CANL', GND: 'GND' }, 3);
  b.nets(R35, { '1': 'CANH', '2': 'CANL' });
  b.nets(C10, { '1': '+5V', '2': 'GND' });
  b.nets(J8, { '1': 'CANH', '2': 'CANL', '3': 'GND' });

  b.note(4, 1, L('Entrada de 24 V por XT30, 100 µF, divisor de medida (24 V → 2,18 V), módulo de 5 V y regulador de 3,3 V', '24 V input via XT30, 100 µF, sense divider (24 V → 2.18 V), 5 V module and 3.3 V regulator'));
  b.note(84, 1, L('Dos canales de corte en serie: Q1 (supervisor, EN1) y Q2 (lógica discreta); zener de 12 V y realimentación de cada etapa; salida VBRAZOS a los brazos', 'Two series cut-off channels: Q1 (supervisor, EN1) and Q2 (discrete logic); 12 V zener and feedback of each stage; VBRAZOS output to the arms'));
  b.note(4, 32, L('STM32G431KB supervisor: watchdog por PA3, seta por PA4, presencia por PA5, 24 V y realimentaciones por ADC, EN1, tres frenos, lámpara, CAN y rearme', 'STM32G431KB supervisor: watchdog on PA3, e-stop on PA4, presence on PA5, 24 V and feedbacks via ADC, EN1, three brakes, lamp, CAN and reset'));
  b.note(46, 30, L('Consola: pulso de 100 Hz → contacto 1 de la seta → WD_OK; contacto 2 cierra la cadena de 3,3 V. Detector de pulso perdido: 1 k, 1N5819, 100 nF y 150 k (τ = 15 ms) con comparador LM358 a 1,03 V', 'Console: 100 Hz pulse → e-stop contact 1 → WD_OK; contact 2 closes the 3.3 V chain. Missing-pulse detector: 1 k, 1N5819, 100 nF and 150 k (τ = 15 ms) with an LM358 comparator at 1.03 V'));
  b.note(46, 60, L('Presencia del cirujano (sensor IR del visor) y lámpara de estado: verde habilitado, rojo parada', 'Surgeon presence (viewer IR sensor) and status lamp: green enabled, red stopped'));
  b.note(86, 62, L('Tres frenos electromagnéticos de 24 V (bobina de 48 Ω y 100 mH fuera de la placa) por IRLZ44N con 1N4007 de rueda libre, alimentados desde VBRAZOS', 'Three 24 V electromagnetic brakes (48 Ω, 100 mH coil off board) via IRLZ44N with 1N4007 freewheeling diode, powered from VBRAZOS'));
  b.note(4, 104, L('CAN TCAN1042 (VIO 3,3 V, bus 5 V) y conector', 'TCAN1042 CAN (VIO 3.3 V, 5 V bus) and connector'));

  // ---------- simulación ----------
  // 100 ms con paso de 1 µs: arranque, pulsos presentes → habilitación a los 4 ms y frenos liberados; a los 60 ms la
  // consola deja de pulsar → el supervisor corta a los 66,0 ms y el detector discreto a los 66,2 ms; medias de 20 a 50 ms
  b.doc.sim = { analysis: 'tran', tstop: 0.1, tstep: 1e-6, probes: ['VBRAZOS', 'VMID', 'WD_OK', 'CWD', 'CMP_OUT', 'EN1', 'BRK1', 'I(L1)', 'I(R39)', 'G1', 'G2', 'S(U1)', 'FB2', 'V24_SENSE'], avgFrom: 0.02, powerIn: 'V0', powerOut: 'R39', ambient: 25 };

  // ---------- piezas ----------
  b.part(V0, { mpn: L('Conector XT30 macho para placa', 'XT30 male connector, board mount'), buy: `${DK}XT30PW-M`, note: L('Fuente de 24 V del carro con 50 mΩ de cables. En la placa es el XT30.', '24 V cart supply with 50 mΩ of leads. On the board it is the XT30.') });
  b.part(C1, { mpn: L('Electrolítico 100 µF 50 V Ø10 baja ESR', 'Electrolytic 100 µF 50 V Ø10 low ESR'), buy: `${LC}100uF%2050V%2010x16`, note: L('Depósito de la entrada de 24 V.', '24 V input reservoir.') });
  b.part(R1, { mpn: L('Resistencia 100 kΩ 1 % 0805', 'Resistor 100 kΩ 1% 0805'), buy: `${DK}100k%200805`, note: L('Parte alta del divisor de los 24 V: 2,18 V en PA0; ventana de 17,6 a 29,7 V.', 'Upper leg of the 24 V divider: 2.18 V on PA0; 17.6 to 29.7 V window.') });
  b.part(R2, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Parte baja del divisor de los 24 V.', 'Lower leg of the 24 V divider.') });
  b.part(U4, { note: L('Módulo reductor a 5 V para el comparador y el CAN; en la simulación, convertidor ideal al 88 %.', '5 V buck module for the comparator and the CAN; in the simulation, an ideal converter at 88%.') });
  b.part(C2, { mpn: L('Cerámico 10 µF 25 V X7R 1210', 'Ceramic 10 µF 25 V X7R 1210'), buy: `${DK}10uF%2025V%201210`, note: L('Salida de 5 V.', '5 V output.') });
  b.part(U5, { note: L('3,3 V para el supervisor, la cadena de la seta, la referencia del comparador y el sensor de presencia.', '3.3 V for the supervisor, the e-stop chain, the comparator reference and the presence sensor.') });
  b.part(C3, { mpn: L('Cerámico 10 µF 25 V X7R 1210', 'Ceramic 10 µF 25 V X7R 1210'), buy: `${DK}10uF%2025V%201210`, note: L('Salida de 3,3 V.', '3.3 V output.') });
  b.part(Q1, { note: L('Interruptor del canal 1 (alto lado, 117 mΩ): conduce mientras EN1 del supervisor mantiene encendido a Q4. Sin programa, sin alimentación o con la puerta al aire queda abierto.', 'Channel 1 switch (high side, 117 mΩ): conducts while the supervisor EN1 keeps Q4 on. With no program, no supply or a floating gate it stays open.') });
  b.part(R12, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Mantiene apagado Q1 (puerta a su fuente).', 'Keeps Q1 off (gate to source).') });
  b.part(D3, { mpn: L('Zener 12 V 500 mW', 'Zener 12 V 500 mW'), buy: `${DK}zener%2012V`, note: L('Limita la tensión puerta-fuente de Q1 a 12 V.', 'Limits Q1 gate-source voltage to 12 V.') });
  b.part(R13, { mpn: L('Resistencia 4,7 kΩ 1 % 0805', 'Resistor 4.7 kΩ 1% 0805'), buy: `${DK}4.7k%200805`, note: L('Con Q4 conduciendo, unos 2,5 mA fijan los −12 V de puerta de Q1.', 'With Q4 on, about 2.5 mA set the −12 V gate drive of Q1.') });
  b.part(Q4, { note: L('Lleva la puerta de Q1 hacia masa cuando EN1 está a 3,3 V.', 'Pulls Q1 gate towards ground when EN1 is at 3.3 V.') });
  b.part(R14, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Resistencia de base desde la salida EN1 (PA8) del supervisor.', 'Base resistor from the supervisor EN1 output (PA8).') });
  b.part(Q2, { note: L('Interruptor del canal 2, en serie con el 1: conduce mientras el comparador del detector de pulso perdido mantiene encendido a Q3. No depende de ningún programa.', 'Channel 2 switch, in series with channel 1: conducts while the missing-pulse detector comparator keeps Q3 on. It depends on no program.') });
  b.part(R11, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Mantiene apagado Q2 (puerta a su fuente).', 'Keeps Q2 off (gate to source).') });
  b.part(D2, { mpn: L('Zener 12 V 500 mW', 'Zener 12 V 500 mW'), buy: `${DK}zener%2012V`, note: L('Limita la tensión puerta-fuente de Q2 a 12 V.', 'Limits Q2 gate-source voltage to 12 V.') });
  b.part(R10, { mpn: L('Resistencia 4,7 kΩ 1 % 0805', 'Resistor 4.7 kΩ 1% 0805'), buy: `${DK}4.7k%200805`, note: L('Con Q3 conduciendo fija los −12 V de puerta de Q2.', 'With Q3 on it sets the −12 V gate drive of Q2.') });
  b.part(Q3, { note: L('Lleva la puerta de Q2 hacia masa mientras la salida del comparador está alta.', 'Pulls Q2 gate towards ground while the comparator output is high.') });
  b.part(R9, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Resistencia de base desde el comparador.', 'Base resistor from the comparator.') });
  b.part(R16, { mpn: L('Resistencia 100 kΩ 1 % 0805', 'Resistor 100 kΩ 1% 0805'), buy: `${DK}100k%200805`, note: L('Realimentación del canal 1 (VMID) hacia PA1: el supervisor comprueba que Q1 cierra y abre.', 'Channel 1 feedback (VMID) into PA1: the supervisor checks that Q1 closes and opens.') });
  b.part(R17, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Parte baja del divisor de VMID.', 'Lower leg of the VMID divider.') });
  b.part(R18, { mpn: L('Resistencia 100 kΩ 1 % 0805', 'Resistor 100 kΩ 1% 0805'), buy: `${DK}100k%200805`, note: L('Realimentación de VBRAZOS hacia PA2: diagnóstico del canal 2 (si no corta, el supervisor lo detecta).', 'VBRAZOS feedback into PA2: channel 2 diagnostics (if it fails to cut, the supervisor detects it).') });
  b.part(R19, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Parte baja del divisor de VBRAZOS.', 'Lower leg of the VBRAZOS divider.') });
  b.part(J3, { mpn: L('Bornera 2 polos 5,08 mm 15 A', 'Terminal block 2-pole 5.08 mm 15 A'), buy: `${DK}terminal%20block%205.08%202`, note: L('Salida protegida de 24 V hacia los controladores de los tres brazos.', 'Protected 24 V output to the three arm controllers.') });
  b.part(RL, { offBoard: '1', note: L('Fuera de la placa: los tres brazos en reposo, 8 Ω (3 A a 24 V).', 'Off board: the three arms idling, 8 Ω (3 A at 24 V).') });
  b.part(U1, { note: L('Programa supervisor: potencia habilitada solo si llega un pulso cada 15 ms como máximo, la cadena de la seta está cerrada, el cirujano está presente y los 24 V están en ventana; arranca a los 4 ms y cualquier fallo corta en el mismo paso y queda enclavado hasta el rearme.', 'Supervisor program: power enabled only if a pulse arrives at most every 15 ms, the e-stop chain is closed, the surgeon is present and the 24 V is within the window; it starts at 4 ms and any fault cuts in the same step and latches until reset.') });
  [C4, C5].forEach((c) => b.part(c, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Desacoplo de un pin VDD del supervisor.', 'Decoupling of one supervisor VDD pin.') }));
  b.part(C6, { mpn: L('Cerámico 1 µF 25 V X7R 0805', 'Ceramic 1 µF 25 V X7R 0805'), buy: `${DK}1uF%200805`, note: L('Desacoplo de VDDA.', 'VDDA decoupling.') });
  b.part(C8, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Filtro del reinicio NRST.', 'NRST reset filter.') });
  b.part(R20, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('BOOT0 a masa: arranca el programa grabado.', 'BOOT0 to ground: boots the stored program.') });
  b.part(J1, { mpn: L('Tira de pines 1×4, paso 2,54 mm', 'Pin header 1×4, 2.54 mm pitch'), buy: `${DK}pin%20header%201x4`, note: L('Puerto SWD: 3,3 V, SWDIO, SWCLK y masa.', 'SWD port: 3.3 V, SWDIO, SWCLK and ground.') });
  b.part(SW3, { mpn: L('Pulsador táctil 6 × 6 mm', 'Tactile pushbutton 6 × 6 mm'), buy: `${DK}tactile%20switch%206x6`, note: L('Rearme manual tras una parada (PA6 a masa).', 'Manual reset after a stop (PA6 to ground).') });
  b.part(R21, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Carga del pulsador de rearme.', 'Reset button pull-up.') });
  b.part(J2, { mpn: L('Tira de pines 1×2, paso 2,54 mm', 'Pin header 1×2, 2.54 mm pitch'), buy: `${DK}pin%20header%201x2`, note: L('Conector de la consola: pulso de watchdog de 100 Hz y masa.', 'Console connector: 100 Hz watchdog pulse and ground.') });
  b.part(V1, { offBoard: '1', note: L('Watchdog de la consola: pulsos de 3,3 V y 1 ms cada 10 ms desde 1 ms; a los 60 ms la fuente se abre (la consola deja de responder).', 'Console watchdog: 3.3 V, 1 ms pulses every 10 ms from 1 ms; at 60 ms the source opens (the console stops responding).') });
  b.part(R3, { mpn: L('Resistencia 1 kΩ 1 % 0805', 'Resistor 1 kΩ 1% 0805'), buy: `${DK}1k%200805`, note: L('Protección de la entrada del pulso.', 'Pulse input protection.') });
  b.part(R4, { mpn: L('Resistencia 100 kΩ 1 % 0805', 'Resistor 100 kΩ 1% 0805'), buy: `${DK}100k%200805`, note: L('Descarga de WD_OK: sin consola o con la seta pulsada la entrada queda a cero.', 'WD_OK pull-down: with no console or the e-stop pressed the input reads zero.') });
  b.part(SW1, { mpn: L('Seta de emergencia 2 NC (contacto 1)', 'Emergency stop 2 NC (contact 1)'), buy: 'https://www.aliexpress.com/w/wholesale-emergency-stop-button-2nc.html', note: L('Primer contacto NC de la seta, en el camino del pulso: pulsada, el pulso no llega ni al supervisor ni al detector. En la placa, bornes al pulsador real (AliExpress sin verificar).', 'First NC contact of the e-stop, in the pulse path: pressed, the pulse reaches neither the supervisor nor the detector. On the board, terminals to the real button (AliExpress unverified).') });
  b.part(SW2, { mpn: L('Seta de emergencia 2 NC (contacto 2)', 'Emergency stop 2 NC (contact 2)'), buy: 'https://www.aliexpress.com/w/wholesale-emergency-stop-button-2nc.html', note: L('Segundo contacto NC de la seta, en la cadena de 3,3 V hacia PA4: el supervisor distingue la seta de la pérdida de consola.', 'Second NC contact of the e-stop, in the 3.3 V chain into PA4: the supervisor tells the e-stop apart from a lost console.') });
  b.part(R15, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Descarga de la cadena de la seta.', 'E-stop chain pull-down.') });
  b.part(R5, { mpn: L('Resistencia 1 kΩ 1 % 0805', 'Resistor 1 kΩ 1% 0805'), buy: `${DK}1k%200805`, note: L('Carga del condensador del detector en cada pulso (τ = 0,1 ms).', 'Charges the detector capacitor on each pulse (τ = 0.1 ms).') });
  b.part(D1, { mpn: '1N5819 (SOD-123)', buy: `${DK}1N5819HW`, note: L('Detector de pico: deja entrar el pulso y no deja salir la carga del condensador.', 'Peak detector: lets the pulse in and does not let the capacitor charge out.') });
  b.part(C7, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Memoria del último pulso: se carga a 2,9 V y se descarga por R6.', 'Memory of the last pulse: charges to 2.9 V and discharges through R6.') });
  b.part(R6, { mpn: L('Resistencia 150 kΩ 1 % 0805', 'Resistor 150 kΩ 1% 0805'), buy: `${DK}150k%200805`, note: L('Descarga del detector, τ = 15 ms: sin pulsos cruza el umbral unos 14 ms después del último.', 'Detector discharge, τ = 15 ms: with no pulses it crosses the threshold about 14 ms after the last one.') });
  b.part(U2, { note: L('Comparador: salida alta (4 V, alimentado a 5 V) mientras el condensador supera 1,03 V; baja y abre el canal 2 al perderse el pulso. En la simulación, operacional con saturación.', 'Comparator: output high (4 V, 5 V supply) while the capacitor exceeds 1.03 V; goes low and opens channel 2 when the pulse is lost. In the simulation, an op-amp with saturation.') });
  b.part(R7, { mpn: L('Resistencia 22 kΩ 1 % 0805', 'Resistor 22 kΩ 1% 0805'), buy: `${DK}22k%200805`, note: L('Parte alta de la referencia del comparador (3,3 V × 10 / 32 = 1,03 V).', 'Upper leg of the comparator reference (3.3 V × 10 / 32 = 1.03 V).') });
  b.part(R8, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Parte baja de la referencia del comparador.', 'Lower leg of the comparator reference.') });
  b.part(C9, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Desacoplo del comparador.', 'Comparator decoupling.') });
  b.part(J7, { mpn: L('Tira de pines 1×3, paso 2,54 mm', 'Pin header 1×3, 2.54 mm pitch'), buy: `${DK}pin%20header%201x3`, note: L('Sensor de presencia del visor: 3,3 V, señal (alta = cirujano presente) y masa.', 'Viewer presence sensor: 3.3 V, signal (high = surgeon present) and ground.') });
  b.part(V2, { offBoard: '1', note: L('Sensor IR del visor: en la simulación, 3,3 V constantes (cirujano presente).', 'Viewer IR sensor: in the simulation, a constant 3.3 V (surgeon present).') });
  b.part(R22, { mpn: L('Resistencia 100 kΩ 1 % 0805', 'Resistor 100 kΩ 1% 0805'), buy: `${DK}100k%200805`, note: L('Descarga de la entrada de presencia: sensor desconectado = ausente.', 'Presence input pull-down: sensor unplugged = absent.') });
  b.part(R23, { mpn: L('Resistencia 1 kΩ 1 % 0805', 'Resistor 1 kΩ 1% 0805'), buy: `${DK}1k%200805`, note: L('Limita el LED verde a 1,3 mA.', 'Limits the green LED to 1.3 mA.') });
  b.part(D4, { mpn: L('LED verde 5 mm', 'Green LED 5 mm'), buy: 'https://listado.mercadolibre.com.co/led-5mm-verde', note: L('Lámpara verde: potencia habilitada.', 'Green lamp: power enabled.') });
  b.part(R24, { mpn: L('Resistencia 1 kΩ 1 % 0805', 'Resistor 1 kΩ 1% 0805'), buy: `${DK}1k%200805`, note: L('Limita el LED rojo a 1,3 mA.', 'Limits the red LED to 1.3 mA.') });
  b.part(D5, { mpn: L('LED rojo 5 mm', 'Red LED 5 mm'), buy: 'https://listado.mercadolibre.com.co/led-5mm-rojo', note: L('Lámpara roja: parada (frenos aplicados).', 'Red lamp: stopped (brakes applied).') });
  BR.forEach((f, i) => {
    const k = i + 1;
    b.part(f.Q, { note: L(`Transistor del freno ${k}: conecta la bobina a masa mientras BRK${k} está alto (freno liberado). Sin VBRAZOS la bobina no tiene tensión: el freno se aplica solo.`, `Brake ${k} transistor: connects the coil to ground while BRK${k} is high (brake released). Without VBRAZOS the coil has no voltage: the brake applies by itself.`) });
    b.part(f.Rg, { mpn: L('Resistencia 100 Ω 1 % 0805', 'Resistor 100 Ω 1% 0805'), buy: `${DK}100%20ohm%200805`, note: L(`Resistencia de puerta del freno ${k}.`, `Brake ${k} gate resistor.`) });
    b.part(f.Rp, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L(`Mantiene apagado el transistor del freno ${k} con el supervisor sin alimentar.`, `Keeps brake ${k} transistor off with the supervisor unpowered.`) });
    b.part(f.D, { mpn: '1N4007', buy: `${DK}1N4007`, note: L(`Rueda libre de la bobina del freno ${k}: al cortar, la corriente de 0,5 A se extingue por el diodo en unos milisegundos.`, `Brake ${k} coil freewheeling: on cut-off, the 0.5 A current dies through the diode in a few milliseconds.`) });
    b.part(f.J, { mpn: L('Bornera 2 polos 5,08 mm', 'Terminal block 2-pole 5.08 mm'), buy: `${DK}terminal%20block%205.08%202`, note: L(`Bornes de la bobina del freno ${k} (VBRAZOS y drenador).`, `Brake ${k} coil terminals (VBRAZOS and drain).`) });
    b.part(f.Lc, { offBoard: '1', mpn: L('Freno electromagnético 24 V 0,5 A (bobina)', '24 V 0.5 A electromagnetic brake (coil)'), buy: 'https://www.aliexpress.com/w/wholesale-24v-electromagnetic-brake-motor.html', note: L(`Fuera de la placa: inductancia de la bobina del freno ${k} (100 mH). Enlace de AliExpress sin verificar.`, `Off board: brake ${k} coil inductance (100 mH). AliExpress link unverified.`) });
    b.part(f.Rc, { offBoard: '1', note: L(`Fuera de la placa: resistencia de la bobina del freno ${k} (48 Ω: 0,5 A a 24 V, 12 W).`, `Off board: brake ${k} coil resistance (48 Ω: 0.5 A at 24 V, 12 W).`) });
  });
  b.part(U3, { note: L('Transceptor CAN FD: el supervisor publica su estado y recibe el rearme remoto. Sin modelo de simulación.', 'CAN FD transceiver: the supervisor publishes its state and receives the remote reset. No simulation model.') });
  b.part(R35, { mpn: L('Resistencia 120 Ω 1 % 0805', 'Resistor 120 Ω 1% 0805'), buy: `${DK}120%20ohm%200805`, note: L('Terminación del bus CAN.', 'CAN bus termination.') });
  b.part(C10, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Desacoplo del transceptor.', 'Transceiver decoupling.') });
  b.part(J8, { mpn: L('Tira de pines 1×3, paso 2,54 mm', 'Pin header 1×3, 2.54 mm pitch'), buy: `${DK}pin%20header%201x3`, note: L('Conector CAN: CANH, CANL y masa.', 'CAN connector: CANH, CANL and ground.') });

  // ---------- placa ----------
  b.doc.rules.copperOz = 1;
  b.doc.rules.tempRise = 20;
  b.doc.rules.clearance = 0.15;
  b.doc.rules.trackWidth = 0.2;
  b.doc.rules.minTrackWidth = 0.15;
  b.doc.rules.viaDia = 0.6;
  b.doc.rules.viaDrill = 0.3;
  b.doc.rules.netWidths = { GND: 0.5, VIN24: 1.0, VMID: 1.0, VBRAZOS: 1.0, '+5V': 0.4, '+3V3': 0.3, BRK1_D: 0.5, BRK2_D: 0.5, BRK3_D: 0.5 };
  b.outline(SUPERVISOR_BOARD.w, SUPERVISOR_BOARD.h);
  PLACE(b, { V0, C1, R1, R2, U4, C2, U5, C3, Q1, R12, D3, R13, Q4, R14, Q2, R11, D2, R10, Q3, R9, R16, R17, R18, R19, J3, U1, C4, C5, C6, C8, R20, J1, SW3, R21, J2, R3, R4, SW1, SW2, R15, R5, D1, C7, R6, U2, R7, R8, C9, J7, R22, R23, D4, R24, D5, U3, R35, C10, J8 }, BR);
  for (const [x, y] of [[4, 4], [116, 4], [4, 86], [116, 86]]) b.hole(x, y, 3.2);
  b.silk(60, 88.6, L('CET-QUIR SUPERVISOR DE SEGURIDAD 24 V', 'CET-QUIR SAFETY SUPERVISOR 24 V'));
  b.zone('GND', 'B.Cu', 1.5, 1.5, 117, 87);
  // salida en escalera del LQFP-32 (paso 0,8 mm) con vías de masa en los pines de las esquinas
  fanout(b, 'U1', [], { viaAt: ['14', '16', '32'] });
  // pasadas: 0) señales largas (watchdog, seta, presencia, habilitación, frenos, realimentaciones, CAN, SWD) protegidas;
  // 1) potencia; 2) el resto
  if (!loadRoutes(b, RUTAS)) routeStaged(b, [
    /^(WD_IN|WD_S|WD_OK|ESTOP_OK|PRES|REARME|EN1|BRK[123]|LAMP_[GR]|FB[12]|V24_SENSE|CMP_OUT|CWD|VREF1|CAN_RX|CAN_TX|SWDIO|SWCLK|NRST|BOOT0)$/,
    /^(GND|VIN24|VMID|VBRAZOS|\+5V|\+3V3|BRK[123]_D)$/,
    /.*/,
  ], { protect: /^(WD_IN|WD_S|WD_OK|ESTOP_OK|PRES|REARME|EN1|BRK[123]|LAMP_[GR]|FB[12]|V24_SENSE|CMP_OUT|CWD|VREF1|CAN_RX|CAN_TX|SWDIO|SWCLK|NRST|BOOT0)$/ });
  return b.doc;
}

type Br = { Q: S; Rg: S; Rp: S; D: S; J: S; Lc: S; Rc: S };

function PLACE(b: B, s: Record<string, S>, BR: Br[]): void {
  // fila de arriba: XT30, electrolítico, divisor, los dos TO-220 del corte tumbados con su mando debajo y la bornera de salida
  b.place(s.V0, 9, 11, 90);
  b.place(s.C1, 19, 10, 0);
  b.place(s.R1, 26, 7, 90);
  b.place(s.R2, 26, 13, 90);
  b.place(s.Q1, 40, 7, 180);
  b.place(s.R12, 34, 15, 90);
  b.place(s.D3, 40, 15, 0);
  b.place(s.R13, 46, 15, 90);
  b.place(s.Q4, 46, 21);
  b.place(s.R14, 40, 21, 0);
  b.place(s.Q2, 62, 7, 180);
  b.place(s.R11, 56, 15, 90);
  b.place(s.D2, 62, 15, 0);
  b.place(s.R10, 68, 15, 90);
  b.place(s.Q3, 68, 21);
  b.place(s.R9, 62, 21, 0);
  b.place(s.R16, 76, 15, 90);
  b.place(s.R17, 76, 21, 90);
  b.place(s.R18, 80, 15, 90);
  b.place(s.R19, 80, 21, 90);
  b.place(s.J3, 90, 8, 0);
  // columna izquierda: consola, seta, detector y comparador
  b.place(s.J2, 8, 24, 90);
  b.place(s.R3, 14, 22, 0);
  b.place(s.SW1, 14, 30, 0);
  b.place(s.R4, 8, 36, 90);
  b.place(s.R5, 14, 36, 0);
  b.place(s.D1, 20, 36, 0);
  b.place(s.C7, 26, 36, 0);
  b.place(s.R6, 26, 40, 0);
  b.place(s.SW2, 14, 44, 0);
  b.place(s.R15, 26, 46, 0);
  b.place(s.U2, 14, 56, 0);
  b.place(s.R7, 24, 52, 90);
  b.place(s.R8, 24, 58, 90);
  b.place(s.C9, 20, 64, 0);
  // supervisor en el centro con los desacoplos encima, SWD y rearme debajo
  b.place(s.U1, 44, 42);
  b.place(s.C4, 36, 32, 0);
  b.place(s.C5, 41, 32, 0);
  b.place(s.C6, 46, 32, 0);
  b.place(s.C8, 51, 32, 0);
  b.place(s.R20, 56, 36, 90);
  b.place(s.R21, 56, 42, 90);
  b.place(s.J1, 44, 54, 0);
  b.place(s.SW3, 56, 50, 0);
  // presencia y lámpara a la izquierda abajo
  b.place(s.J7, 8, 72, 90);
  b.place(s.R22, 14, 72, 90);
  b.place(s.R23, 20, 76, 0);
  b.place(s.D4, 28, 76, 0);
  b.place(s.R24, 20, 84, 0);
  b.place(s.D5, 28, 84, 0);
  // frenos en la columna derecha: transistor, diodo y bornera por canal
  BR.forEach((f, i) => {
    const y = 30 + i * 16;
    b.place(f.Rg, 86, y, 90);
    b.place(f.Rp, 86, y + 6, 90);
    b.place(f.Q, 96, y + 2);
    b.place(f.D, 106, y + 4, 90);
    b.place(f.J, 114, y + 2, 90);
  });
  // módulo de 5 V tumbado abajo en el centro, regulador de 3,3 V y CAN a su derecha
  b.place(s.U4, 60, 74, 0);
  b.place(s.C2, 66, 58, 0);
  b.place(s.U5, 90, 80);
  b.place(s.C3, 97, 85, 0);
  b.place(s.U3, 98, 78);
  b.place(s.R35, 106, 78, 90);
  b.place(s.C10, 104, 86, 0);
  b.place(s.J8, 113, 78, 90);
}

const ex: EdaExample = {
  id: 'eda-quir-supervisor',
  name: 'Supervisor de seguridad del robot quirúrgico',
  description: 'Supervisor de seguridad independiente del robot quirúrgico CET-QUIR: dos canales de parada segura que cortan los 24 V de los brazos con dos IRF9540 en serie. El canal 1 lo gobierna un STM32G431KB que vigila el pulso de watchdog de la consola (100 Hz), la cadena de la seta de emergencia, la presencia del cirujano, la ventana de los 24 V y la realimentación de los dos interruptores; el canal 2 es lógica discreta sin programa: detector de pulso perdido (diodo, condensador y descarga) con comparador LM358 alimentado por los mismos pulsos a través del segundo contacto de la seta. Tres frenos electromagnéticos de 24 V por IRLZ44N con diodo de rueda libre, alimentados desde la salida protegida, lámpara de estado, CAN y rearme. La simulación arranca con el pulso presente, habilita la potencia y libera los frenos; a los 60 ms el pulso desaparece y los dos canales cortan en menos de 20 ms.',
  howItWorks:
    'Los brazos solo reciben 24 V si dos interruptores en serie conducen, y cada uno lo manda un canal distinto. El primero es el supervisor: un microcontrolador que cuenta los pulsos de la consola, lee la seta, la presencia y la tensión, y mantiene encendido un transistor que lleva la puerta del P-MOSFET doce voltios por debajo de su fuente; si deja de ejecutar su programa, la puerta vuelve a la fuente y el MOSFET se abre. El segundo no tiene programa: cada pulso de la consola carga un condensador por un diodo y una resistencia lo descarga en quince milisegundos; mientras el condensador supera un voltio, un comparador mantiene cerrado el segundo MOSFET. Si la consola calla, si se pulsa la seta (cuyo primer contacto corta el camino del pulso) o si falla la alimentación, los dos canales abren en menos de veinte milisegundos. Los frenos se alimentan desde la salida protegida: sin potencia, los resortes los aplican. Todo fallo lleva al estado seguro y queda enclavado hasta el rearme.',
  steps: [
    { title: 'Entrada de veinticuatro voltios y dos interruptores en serie', narration: 'Los veinticuatro voltios del carro entran por un XT30 con un electrolítico de cien microfaradios y un divisor que lleva dos coma dieciocho voltios al convertidor del supervisor. De ahí la potencia pasa por dos IRF9540 en serie, cada uno con su resistencia de puerta a fuente, un zener de doce voltios y un transistor que lleva la puerta hacia masa por cuatro coma siete kiloohmios. Son dos canales independientes: si cualquiera de los dos se abre, los brazos se quedan sin potencia. Dos divisores devuelven al supervisor la tensión tras cada interruptor para comprobar que de verdad cierran y abren.' },
    { title: 'Supervisor STM32G431KB', narration: 'El STM32G431KB no mueve nada: solo decide si los brazos pueden tener potencia. Un temporizador captura el pulso de la consola en PA3 y exige uno cada quince milisegundos como máximo. Lee la cadena de la seta en PA4, la presencia del cirujano en PA5 y los veinticuatro voltios por el convertidor, con una ventana de diecisiete coma seis a veintinueve coma siete voltios. Si todo está bien, cuatro milisegundos después de arrancar activa EN1, libera los tres frenos y encienden la lámpara verde. Cualquier fallo quita la habilitación en el mismo ciclo y queda enclavado hasta el pulsador de rearme. Por CAN publica su estado.' },
    { title: 'Seta de dos contactos y detector de pulso perdido', narration: 'La seta tiene dos contactos normalmente cerrados. El primero está en el camino del pulso: pulsada, el pulso no llega ni al supervisor ni al detector. El segundo cierra una cadena de tres coma tres voltios hacia PA4, para que el supervisor sepa que fue la seta y no la consola. El detector es lógica sin programa: cada pulso carga cien nanofaradios por un kiloohmio y un 1N5819, y ciento cincuenta kiloohmios los descargan con quince milisegundos de constante. Un LM358 compara el condensador con uno coma cero tres voltios y, mientras lo supera, mantiene encendido el transistor del segundo MOSFET. Sin pulsos, cruza el umbral unos catorce milisegundos después del último.' },
    { title: 'Frenos electromagnéticos y lámpara', narration: 'Cada brazo lleva un freno de veinticuatro voltios que se libera con la bobina alimentada y se aplica por resorte sin corriente: cuarenta y ocho ohmios y cien milihenrios, medio amperio. Un IRLZ44N de nivel lógico pone cada bobina a masa mientras su salida del supervisor está alta, con cien ohmios de puerta y diez kiloohmios que la mantienen baja si el supervisor no está alimentado; un 1N4007 de rueda libre extingue la corriente al cortar. Las bobinas se alimentan desde la salida protegida: aunque el transistor siguiera encendido, sin potencia el freno se aplica. Dos LED, verde y rojo, muestran el estado.' },
    { title: 'Presencia del cirujano, CAN y reguladores', narration: 'El visor lleva un sensor infrarrojo que da tres coma tres voltios cuando el cirujano apoya la cara; entra por un conector de tres pines con cien kiloohmios de descarga, así que un sensor desconectado cuenta como ausente. El TCAN1042 saca el bus CAN con lógica a tres coma tres voltios y bus a cinco. Un módulo reductor da los cinco voltios del comparador y del transceptor, y un AMS1117 los tres coma tres del supervisor, de la cadena de la seta y de la referencia. En la simulación el sensor es una fuente constante y la consola una fuente de pulsos que se abre a los sesenta milisegundos.' },
    { title: 'Simulación: arranque y potencia habilitada', narration: 'Simulamos cien milisegundos con paso de un microsegundo. Al conectar, los reguladores suben y el primer pulso llega al milisegundo: el condensador del detector se carga a casi tres voltios y el comparador cierra el segundo MOSFET. A los cuatro milisegundos el supervisor comprueba que todo está bien, activa EN1 y el primer MOSFET conduce: VBRAZOS sube a veinticuatro voltios, los brazos toman tres amperios y las tres bobinas de los frenos suben a medio amperio con dos milisegundos de constante. Mira VBRAZOS, la tensión intermedia, el pulso, el condensador y la corriente del freno.' },
    { title: 'Simulación: la consola calla y los dos canales cortan', narration: 'A los sesenta milisegundos la consola deja de pulsar; el último pulso fue a los cincuenta y uno. A los sesenta y seis el supervisor cumple sus quince milisegundos sin pulso y quita EN1: la puerta del primer MOSFET vuelve a su fuente y VBRAZOS cae a cero en menos de un milisegundo con los brazos como carga; los tres frenos pierden su salida y su corriente se extingue por los diodos. Casi a la vez, a los sesenta y seis coma dos, el condensador del detector baja de uno coma cero tres voltios y el comparador abre también el segundo MOSFET. Los dos cortes llegan dentro de los veinte milisegundos exigidos y la lámpara pasa a rojo.' },
    { title: 'Placa de ciento veinte por noventa', narration: 'La placa mide ciento veinte por noventa milímetros. Arriba, el XT30, el electrolítico, el divisor y los dos TO-220 del corte tumbados con su mando debajo y la bornera de salida. En la columna izquierda, el conector de la consola, los dos contactos de la seta, el detector y el comparador, y debajo la presencia y los LED. En el centro el supervisor con sus desacoplos encima y el SWD y el rearme debajo. A la derecha, los tres frenos en columna: transistor, diodo y bornera. Abajo, el módulo de cinco voltios, el regulador de tres coma tres y el CAN. El plano de masa va en la cara inferior.' },
    { title: 'Reglas de diseño y resultados', narration: 'Las reglas son las de una placa normal de una onza con cero coma quince milímetros de separación; el LQFP de treinta y dos pines sale en escalera y el autorutador traza primero las señales largas. El DRC no encuentra errores. En la simulación la potencia se habilita a los cuatro milisegundos, los brazos toman tres amperios y cada freno medio amperio; al perderse el pulso el supervisor corta a los sesenta y seis milisegundos y el detector discreto a los sesenta y seis coma dos: unos seis milisegundos después del pulso que faltó. Límites: comparador como operacional ideal, MOSFET de nivel uno, módulo de cinco voltios ideal y numeración del STM32G431 por comprobar.' },
  ],
  build,
};

export default ex;
