// Ejemplo: controlador de los cuatro tendones de un instrumento del robot
// quirúrgico CET-QUIR (docs/electronica/QUIR_TENDON.md). STM32G474RE con
// cuatro excitadores trifásicos integrados DRV8313 (3 × ½ puente, 2,5 A) para
// motores gimbal GM2804 de 24 V, medida de la corriente de cada canal con una
// resistencia de 50 mΩ en el retorno de los transistores de abajo y un INA240,
// cuatro codificadores AS5048A por SPI sobre los motores, cuatro células de
// carga de 1 kg en los tambores con un HX711 cada una, CAN TCAN1042 y
// reguladores. Simulación: el canal 1 hace girar un GM2804 con PWM senoidal
// escalonada por los sensores Hall del modelo (sustituto del FOC) con límite de
// 1 A; los canales 2 a 4 son réplicas que quedan en reposo.
import type { EdaDocument } from '../types';
import type { EdaExample } from './types';
import { builder } from './_builder';
import { L } from '../../i18n';
import { fanout, loadRoutes, routeStaged } from './eda-ctrl-inversor-foc';
import RUTAS from './_quir-tendon-rutas.json';

export const TENDON_BOARD = { w: 150, h: 100 };

type B = ReturnType<typeof builder>;
type S = ReturnType<B['sym']>;
type Ch = { U: S; Ccp: S; Cvcp: S; Cvm: S; Cvm2: S; C33: S; RS: S; UA: S; Ca: S; JM: S; JE: S; M: S; UE: S; UH: S; Ch1: S; Ch2: S; JL: S; LC: S };

// pines del microcontrolador de cada canal: tres entradas IN (temporizadores) y su entrada de corriente
const IN_PINS = [['PA8', 'PA9', 'PA10'], ['PC6', 'PC7', 'PC8'], ['PA6', 'PA7', 'PB0'], ['PB3', 'PB4', 'PB5']];
const IS_PINS = ['PA0', 'PC0', 'PC1', 'PC2'];
const CS_PINS = ['PA4', 'PB12', 'PB15', 'PB10'];
const HX_PINS = ['PB14', 'PC3', 'PC4', 'PA5'];
const TIMERS = ['TIM1 CH1–CH3', 'TIM8 CH1–CH3', 'TIM3 CH1–CH3', 'TIM2/TIM3 (AF por comprobar)'];

function build(): EdaDocument {
  const b = builder();
  const DK = 'https://www.digikey.com/en/products/result?keywords=';
  const LC = 'https://www.lcsc.com/search?q=';
  const r0805 = { footprintId: 'r-0805' };
  const c0805 = { footprintId: 'c-0805' };
  const c1210 = { footprintId: 'c-1210' };
  const off = (s: S) => b.part(s, { offBoard: '1' });

  // ---------- alimentación: 24 V por XT30, condensador de volumen, divisor de medida, 5 V y 3,3 V ----------
  const V0 = b.sym('fuente-dc', 'V0', '24V', 6, 10, 0, { footprintId: 'xt30-tht', spiceParams: { rs: 0.05 } });
  const C1 = b.sym('capacitor-electrolitico', 'C1', '100u', 14, 10, 90, { footprintId: 'c-radial-10', spiceParams: { esr: 0.1, vmax: 50 } });
  const R1 = b.sym('resistor', 'R1', '100k', 22, 6, 90, r0805);
  const R2 = b.sym('resistor', 'R2', '10k', 22, 16, 90, r0805);
  const U14 = b.sym('modulo-dcdc-5v', 'U14', 'LM2596 5V', 36, 10);
  const C2 = b.sym('capacitor', 'C2', '10u', 48, 10, 90, c1210);
  const U15 = b.sym('regulador-ams1117-33', 'U15', 'AMS1117-3.3', 60, 10);
  const C3 = b.sym('capacitor', 'C3', '10u', 72, 10, 90, c1210);

  // ---------- microcontrolador STM32G474RE ----------
  // programa sixstep2 en modo senoidal escalonado (sine): tres PWM por fase a 20 kHz, EN común por PC13 (PRE) desde los
  // 3 ms, límite de 1 A por la salida del INA240 (50 mΩ × 20 = 1 V por amperio), rampa de 3 ms; vigilancia de los 24 V
  // por PA3 (corte por encima de 33 V)
  const U1 = b.sym('mcu-stm32g474re', 'U1', 'STM32G474RET6', 22, 56, 0, { spiceParams: { sine: 1, fpwm: 20000, ilimit: 1, rshunt: 0.05, csagain: 20, ramp: 0.003, dmax: 0.95, tpre: 0.003, vbusmax: 3.05 } });
  const CM = [0, 1, 2, 3].map((i) => b.sym('capacitor', `C${4 + i}`, '100n', 4 + i * 6, 30, 90, c0805));
  const C8 = b.sym('capacitor', 'C8', '1u', 28, 30, 90, c0805);
  const C9 = b.sym('capacitor', 'C9', '100n', 34, 30, 90, c0805);
  const R3 = b.sym('resistor', 'R3', '10k', 40, 30, 90, r0805);
  const J1 = b.sym('header-1x04', 'J1', 'SWD', 6, 86);
  const R4 = b.sym('resistor', 'R4', '10k', 46, 30, 90, r0805);
  const R5 = b.sym('resistor', 'R5', '10k', 52, 30, 90, r0805);
  const R6 = b.sym('resistor', 'R6', '10k', 58, 30, 90, r0805);
  // consigna de velocidad del canal 1: en la placa real llega por CAN; en la simulación, un escalón al 60 % a los 10 ms
  const V1 = b.sym('fuente-pulso', 'V1', '2V', 4, 74, 0, { spiceParams: { v1: 0, v2: 1.98, td: 0.01, tr: 1e-4, tf: 1e-4, pw: 10, per: 20 } });
  // CAN
  const U16 = b.sym('can-tcan1042', 'U16', 'TCAN1042HGV', 18, 100);
  const R7 = b.sym('resistor', 'R7', '120', 32, 100, 90, r0805);
  const C10 = b.sym('capacitor', 'C10', '100n', 38, 100, 90, c0805);
  const J2 = b.sym('header-1x03', 'J2', 'CAN', 46, 100);

  // ---------- cuatro canales: DRV8313, medida de corriente, motor, codificador y célula de carga ----------
  const ch = (k: number, x0: number, y0: number): Ch => {
    const n = (p: string) => `${p}${k}`;
    const U = b.sym('driver-drv8313', `U${1 + k}`, 'DRV8313', x0, y0);
    const Ccp = b.sym('capacitor', `C${10 + 6 * k - 5}`, '10n', x0 - 18, y0 - 12, 90, c0805);
    const Cvcp = b.sym('capacitor', `C${10 + 6 * k - 4}`, '100n', x0 - 12, y0 - 12, 90, c0805);
    const Cvm = b.sym('capacitor', `C${10 + 6 * k - 3}`, '100n', x0 - 6, y0 - 12, 90, c0805);
    const Cvm2 = b.sym('capacitor', `C${10 + 6 * k - 2}`, '10u', x0, y0 - 12, 90, c1210);
    const C33 = b.sym('capacitor', `C${10 + 6 * k - 1}`, '470n', x0 + 6, y0 - 12, 90, c0805);
    const RS = b.sym('resistor-shunt', `RS${k}`, '50m', x0 + 18, y0 + 2, 90);
    const UA = b.sym('csa-ina240', `U${5 + k}`, 'INA240A1', x0 + 30, y0 + 8);
    const Ca = b.sym('capacitor', `C${10 + 6 * k}`, '100n', x0 + 40, y0 + 2, 90, c0805);
    const JM = b.sym('header-1x03', `J${2 + k}`, `MOTOR ${k}`, x0 + 22, y0 - 8);
    // motor gimbal GM2804 (7 pares de polos, 5 Ω y 1,5 mH por fase, Kv 100 rpm/V) con el tambor del tendón: inercia
    // 3·10⁻⁶ kg·m² y 0,03 N·m de carga (20 N de tensión del tendón en un tambor de Ø10 mm ≈ 0,1 N·m de pico);
    // sus sensores Hall existen solo en el modelo: sustituyen a la posición del AS5048A
    const M = b.sym('motor-bldc', `M${k}`, 'GM2804 24V', x0 + 36, y0 - 8, 0, { spiceParams: { r: 5, l: 1.5e-3, ke: 0.048, pp: 7, j: 3e-6, b: 2e-6, load: 0.03 } });
    const JE = b.sym('header-1x06', `J${6 + k}`, `ENC ${k}`, x0 + 54, y0 - 6);
    const UE = b.sym('encoder-as5048a', `U${9 + k}`, 'AS5048A', x0 + 68, y0 - 6);
    const UH = b.sym('adc-hx711', `U${13 + k + 3}`, 'HX711', x0 + 92, y0 + 2);
    const Ch1 = b.sym('capacitor', `C${34 + 2 * k - 1}`, '100n', x0 + 80, y0 - 14, 90, c0805);
    const Ch2 = b.sym('capacitor', `C${34 + 2 * k}`, '100n', x0 + 104, y0 - 14, 90, c0805);
    const JL = b.sym('header-1x04', `J${10 + k}`, `CELULA ${k}`, x0 + 110, y0 + 2);
    const LC = b.sym('celula-carga', `LC${k}`, '1kg', x0 + 122, y0 + 2, 0, { spiceParams: { load: 0.3 } });
    // redes del excitador: EN común, IN desde los temporizadores, fuentes de los transistores de abajo unidas en la resistencia de medida
    const drv: Record<string, string> = {
      VM: 'VIN24', GND: 'GND', CPH: n('CPH'), CPL: n('CPL'), VCP: n('VCP'), V3P3: n('V3P3'),
      IN1: n('IN') + 'A', EN1: 'EN_DRV', IN2: n('IN') + 'B', EN2: 'EN_DRV', IN3: n('IN') + 'C', EN3: 'EN_DRV',
      nSLEEP: 'nSLEEP', nRESET: 'nRESET_DRV', nFAULT: 'nFAULT',
      OUT1: n('OUT') + 'A', PGND1: n('SNS'), OUT2: n('OUT') + 'B', PGND2: n('SNS'), OUT3: n('OUT') + 'C', PGND3: n('SNS'),
    };
    b.nets(U, drv, 3);
    b.unused(U, Object.keys(drv));
    b.nets(Ccp, { '1': n('CPH'), '2': n('CPL') });
    b.nets(Cvcp, { '1': n('VCP'), '2': 'VIN24' });
    b.nets(Cvm, { '1': 'VIN24', '2': 'GND' });
    b.nets(Cvm2, { '1': 'VIN24', '2': 'GND' });
    b.nets(C33, { '1': n('V3P3'), '2': 'GND' });
    b.nets(RS, { '1': n('SNS'), '2': 'GND' });
    b.nets(UA, { 'IN+': n('SNS'), 'IN-': 'GND', REF1: '+3V3', REF2: 'GND', VS: '+3V3', GND: 'GND', OUT: n('IS') }, 3);
    b.unused(UA, ['IN+', 'IN-', 'REF1', 'REF2', 'VS', 'GND', 'OUT']);
    b.nets(Ca, { '1': '+3V3', '2': 'GND' });
    b.nets(JM, { '1': n('OUT') + 'A', '2': n('OUT') + 'B', '3': n('OUT') + 'C' }, 3);
    // los sensores Hall del modelo solo se leen en el canal 1 (en los demás el programa no los necesita)
    const hall: Record<string, string> = k === 1 ? { HA: 'HALL_A', HB: 'HALL_B', HC: 'HALL_C', '+5V': '+3V3', GND: 'GND' } : { '+5V': '+3V3', GND: 'GND' };
    b.nets(M, { U: n('OUT') + 'A', V: n('OUT') + 'B', W: n('OUT') + 'C', ...hall }, 3);
    if (k !== 1) b.unused(M, ['U', 'V', 'W', '+5V', 'GND']);
    b.nets(JE, { '1': '+3V3', '2': 'GND', '3': 'ENC_SCK', '4': 'ENC_MISO', '5': 'ENC_MOSI', '6': n('ENC_CS') }, 3);
    b.nets(UE, { CSn: n('ENC_CS'), CLK: 'ENC_SCK', MISO: 'ENC_MISO', MOSI: 'ENC_MOSI', TEST: 'GND', VDD5V: '+3V3', VDD3V3: '+3V3', GND: 'GND' }, 3);
    b.unused(UE, ['CSn', 'CLK', 'MISO', 'MOSI', 'TEST', 'VDD5V', 'VDD3V3', 'GND']);
    const hx: Record<string, string> = { VSUP: '+5V', AVDD: '+5V', VFB: 'GND', AGND: 'GND', 'INA+': n('LC') + 'P', 'INA-': n('LC') + 'N', 'INB+': 'GND', 'INB-': 'GND', DVDD: '+3V3', PD_SCK: 'HX_SCK', DOUT: n('HX_DO'), XI: 'GND', RATE: 'GND' };
    b.nets(UH, hx, 3);
    b.unused(UH, Object.keys(hx));
    b.nets(Ch1, { '1': '+5V', '2': 'GND' });
    b.nets(Ch2, { '1': '+3V3', '2': 'GND' });
    b.nets(JL, { '1': '+5V', '2': 'GND', '3': n('LC') + 'P', '4': n('LC') + 'N' }, 3);
    b.nets(LC, { 'E+': '+5V', 'E-': 'GND', 'S+': n('LC') + 'P', 'S-': n('LC') + 'N' }, 3);
    off(M); off(UE); off(LC);
    // piezas
    b.part(U, { note: L(`Excitador del tendón ${k}: tres medios puentes integrados de 2,5 A. IN desde ${TIMERS[k - 1]}, EN común (PC13), fuentes de abajo unidas en RS${k}. ${k === 1 ? 'En la simulación: programa drv8313, gira el motor.' : 'En la simulación queda habilitado con las entradas en reposo: réplica del canal 1.'}`, `Tendon ${k} driver: three integrated 2.5 A half bridges. IN from ${TIMERS[k - 1]}, shared EN (PC13), low-side sources tied at RS${k}. ${k === 1 ? 'In the simulation: drv8313 program, spins the motor.' : 'In the simulation it is enabled with idle inputs: a replica of channel 1.'}`) });
    b.part(Ccp, { mpn: L('Cerámico 10 nF 50 V X7R 0805', 'Ceramic 10 nF 50 V X7R 0805'), buy: `${DK}10nF%200805`, note: L(`Bomba de carga del excitador ${k} (CPH–CPL).`, `Driver ${k} charge pump (CPH–CPL).`) });
    b.part(Cvcp, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L(`Salida de la bomba de carga del excitador ${k}, entre VCP y VM.`, `Driver ${k} charge pump output, between VCP and VM.`) });
    b.part(Cvm, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L(`Desacoplo de VM del excitador ${k}, pegado al pin.`, `Driver ${k} VM decoupling, right at the pin.`) });
    b.part(Cvm2, { mpn: L('Cerámico 10 µF 50 V X7R 1210', 'Ceramic 10 µF 50 V X7R 1210'), buy: `${DK}10uF%2050V%201210`, note: L(`Reserva local de VM del excitador ${k}.`, `Driver ${k} local VM reservoir.`) });
    b.part(C33, { mpn: L('Cerámico 470 nF 10 V X7R 0805', 'Ceramic 470 nF 10 V X7R 0805'), buy: `${DK}470nF%200805`, note: L(`Regulador interno de 3,3 V del excitador ${k}.`, `Driver ${k} internal 3.3 V regulator.`) });
    b.part(RS, { mpn: L('Resistencia 50 mΩ 1 % 1 W 2512', 'Resistor 50 mΩ 1% 1 W 2512'), buy: `${DK}0.05%20ohm%202512`, note: L(`Medida de la corriente del canal ${k} en el retorno de los tres transistores de abajo: 50 mV por amperio.`, `Channel ${k} current sense in the return of the three low-side transistors: 50 mV per amp.`) });
    b.part(UA, { note: L(`Amplifica 20 veces la caída de RS${k} y la centra en 1,65 V: 1 V por amperio hacia ${IS_PINS[k - 1]}.`, `Amplifies the RS${k} drop by 20 and centers it at 1.65 V: 1 V per amp into ${IS_PINS[k - 1]}.`) });
    b.part(Ca, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L(`Desacoplo del amplificador de corriente ${k}.`, `Current amplifier ${k} decoupling.`) });
    b.part(JM, { mpn: L('Tira de pines 1×3, paso 2,54 mm', 'Pin header 1×3, 2.54 mm pitch'), buy: `${DK}pin%20header%201x3`, note: L(`Tres fases del motor del tendón ${k}.`, `Three phases of tendon ${k} motor.`) });
    b.part(M, { offBoard: '1', mpn: L('Motor gimbal iPower GM2804 (24 V, 7 pares de polos)', 'iPower GM2804 gimbal motor (24 V, 7 pole pairs)'), buy: 'https://www.aliexpress.com/w/wholesale-gm2804-gimbal-motor.html', note: L(`Fuera de la placa, en la carcasa del instrumento: 7 pares de polos, 5 Ω y 1,5 mH por fase, Kv 100 rpm/V, tambor del tendón ${k} de Ø10 mm. Enlace de AliExpress sin verificar. ${k === 1 ? 'Sus Hall existen solo en el modelo.' : 'Réplica del canal 1: en la simulación no gira.'}`, `Off board, in the instrument housing: 7 pole pairs, 5 Ω and 1.5 mH per phase, Kv 100 rpm/V, Ø10 mm tendon ${k} drum. AliExpress link unverified. ${k === 1 ? 'Its Halls exist only in the model.' : 'Replica of channel 1: it does not spin in the simulation.'}`) });
    b.part(JE, { mpn: L('Tira de pines 1×6, paso 2,54 mm', 'Pin header 1×6, 2.54 mm pitch'), buy: `${DK}pin%20header%201x6`, note: L(`Codificador del tendón ${k}: 3,3 V, masa, SCK, MISO, MOSI y CS${k}.`, `Tendon ${k} encoder: 3.3 V, ground, SCK, MISO, MOSI and CS${k}.`) });
    b.part(UE, { offBoard: '1', note: L(`Codificador absoluto de 14 bits sobre el eje del motor ${k} (placa del motor), en modo de 3,3 V; CS por ${CS_PINS[k - 1]}.`, `14-bit absolute encoder on motor ${k} shaft (motor board), 3.3 V mode; CS via ${CS_PINS[k - 1]}.`) });
    b.part(UH, { note: L(`Convertidor de 24 bits de la célula ${k}: AVDD externo de 5 V (VFB a masa), 10 muestras por segundo, DOUT a ${HX_PINS[k - 1]} y reloj común PB13.`, `24-bit converter of load cell ${k}: external 5 V AVDD (VFB to ground), 10 samples per second, DOUT to ${HX_PINS[k - 1]} and shared clock PB13.`) });
    b.part(Ch1, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L(`Desacoplo analógico (AVDD) del HX711 ${k}.`, `HX711 ${k} analog (AVDD) decoupling.`) });
    b.part(Ch2, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L(`Desacoplo digital (DVDD) del HX711 ${k}.`, `HX711 ${k} digital (DVDD) decoupling.`) });
    b.part(JL, { mpn: L('Tira de pines 1×4, paso 2,54 mm', 'Pin header 1×4, 2.54 mm pitch'), buy: `${DK}pin%20header%201x4`, note: L(`Célula de carga del tendón ${k}: E+, E−, S+, S−.`, `Tendon ${k} load cell: E+, E−, S+, S−.`) });
    b.part(LC, { offBoard: '1', mpn: L('Célula de carga de barra 1 kg, 2 mV/V, 4 hilos', 'Bar load cell 1 kg, 2 mV/V, 4 wires'), buy: 'https://www.aliexpress.com/w/wholesale-load-cell-1kg.html', note: L(`Bajo el tambor del tendón ${k}: la tensión del alambre de nitinol (hasta 10 N ≈ 1 kg) da hasta 10 mV con 5 V de excitación. En la simulación, al 30 %. Enlace de AliExpress sin verificar.`, `Under tendon ${k} drum: the nitinol wire tension (up to 10 N ≈ 1 kg) gives up to 10 mV with 5 V excitation. In the simulation, at 30%. AliExpress link unverified.`) });
    return { U, Ccp, Cvcp, Cvm, Cvm2, C33, RS, UA, Ca, JM, JE, M, UE, UH, Ch1, Ch2, JL, LC };
  };
  const CH = [1, 2, 3, 4].map((k) => ch(k, 100, 10 + (k - 1) * 40));

  // ---------- redes ----------
  b.nets(V0, { '1': 'VIN24', '2': 'GND' });
  b.nets(C1, { '1': 'VIN24', '2': 'GND' });
  b.nets(R1, { '1': 'VIN24', '2': 'V24_SENSE' });
  b.nets(R2, { '1': 'V24_SENSE', '2': 'GND' });
  b.nets(U14, { 'IN+': 'VIN24', 'IN-': 'GND', 'OUT+': '+5V', 'OUT-': 'GND' });
  b.nets(C2, { '1': '+5V', '2': 'GND' });
  b.nets(U15, { IN: '+5V', GND: 'GND', OUT: '+3V3' });
  b.nets(C3, { '1': '+3V3', '2': 'GND' });

  const mcu: Record<string, string> = {
    VDD: '+3V3', VDDA: '+3V3', 'VREF+': '+3V3', VBAT: '+3V3', VSS: 'GND', VSSA: 'GND', NRST: 'NRST', PB8: 'BOOT0',
    PA3: 'V24_SENSE', PC5: 'THR', PB6: 'HALL_A', PB7: 'HALL_B', PB9: 'HALL_C',
    PC13: 'EN_DRV', PA15: 'nSLEEP', PD2: 'nFAULT',
    PC10: 'ENC_SCK', PC11: 'ENC_MISO', PC12: 'ENC_MOSI', PB13: 'HX_SCK',
    PA13: 'SWDIO', PA14: 'SWCLK', PA11: 'CAN_RX', PA12: 'CAN_TX',
  };
  [1, 2, 3, 4].forEach((k) => {
    IN_PINS[k - 1].forEach((p, i) => { mcu[p] = `IN${k}${'ABC'[i]}`; });
    mcu[IS_PINS[k - 1]] = `IS${k}`;
    mcu[CS_PINS[k - 1]] = `ENC_CS${k}`;
    mcu[HX_PINS[k - 1]] = `HX_DO${k}`;
  });
  b.nets(U1, mcu, 3);
  b.unused(U1, Object.keys(mcu));
  CM.forEach((c) => b.nets(c, { '1': '+3V3', '2': 'GND' }));
  b.nets(C8, { '1': '+3V3', '2': 'GND' });
  b.nets(C9, { '1': 'NRST', '2': 'GND' });
  b.nets(R3, { '1': 'BOOT0', '2': 'GND' });
  b.nets(J1, { '1': '+3V3', '2': 'SWDIO', '3': 'SWCLK', '4': 'GND' });
  b.nets(R4, { '1': '+3V3', '2': 'nFAULT' });
  b.nets(R5, { '1': '+3V3', '2': 'nSLEEP' });
  b.nets(R6, { '1': '+3V3', '2': 'nRESET_DRV' });
  b.nets(V1, { '1': 'THR', '2': 'GND' });
  off(V1);
  b.nets(U16, { TXD: 'CAN_TX', RXD: 'CAN_RX', STB: 'GND', VIO: '+3V3', VCC: '+5V', CANH: 'CANH', CANL: 'CANL', GND: 'GND' }, 3);
  b.nets(R7, { '1': 'CANH', '2': 'CANL' });
  b.nets(C10, { '1': '+5V', '2': 'GND' });
  b.nets(J2, { '1': 'CANH', '2': 'CANL', '3': 'GND' });

  b.note(4, 1, L('Entrada de 24 V por XT30, 100 µF, divisor de medida (24 V → 2,18 V), módulo de 5 V y regulador de 3,3 V', '24 V input via XT30, 100 µF, sense divider (24 V → 2.18 V), 5 V module and 3.3 V regulator'));
  b.note(4, 26, L('STM32G474RE: doce PWM (TIM1, TIM8, TIM3 y TIM2/3) hacia los cuatro excitadores, EN común, cuatro corrientes por ADC, SPI3 a los codificadores, HX711 por dos hilos, CAN', 'STM32G474RE: twelve PWM (TIM1, TIM8, TIM3 and TIM2/3) to the four drivers, shared EN, four currents via ADC, SPI3 to the encoders, two-wire HX711, CAN'));
  b.note(84, 1, L('Canal 1: DRV8313, bomba de carga y desacoplos, resistencia de 50 mΩ con INA240, motor GM2804 y codificador AS5048A fuera de la placa, HX711 con la célula de carga del tambor', 'Channel 1: DRV8313, charge pump and decoupling, 50 mΩ resistor with INA240, GM2804 motor and AS5048A encoder off board, HX711 with the drum load cell'));
  b.note(84, 41, L('Canales 2, 3 y 4: réplicas del canal 1 (en la simulación quedan en reposo)', 'Channels 2, 3 and 4: replicas of channel 1 (idle in the simulation)'));
  b.note(4, 94, L('CAN TCAN1042 (VIO 3,3 V, bus 5 V) y conector', 'TCAN1042 CAN (VIO 3.3 V, 5 V bus) and connector'));

  // ---------- simulación ----------
  // 60 ms con paso de 1 µs: arranque de los reguladores, EN a los 3 ms, consigna del 60 % a los 10 ms, arranque con el
  // límite de 1 A y régimen; medias de 40 a 60 ms
  b.doc.sim = { analysis: 'tran', tstop: 0.06, tstep: 1e-6, probes: ['I(M1)', 'N(M1)', 'T(M1)', 'IS1', 'SNS1', 'OUT1A', 'VIN24', 'I(V0)', 'EN_DRV', 'IN1A', 'D(U1)', 'LC1P'], avgFrom: 0.04, powerIn: 'V0', powerOut: 'M1', ambient: 25 };

  // ---------- piezas ----------
  b.part(V0, { mpn: L('Conector XT30 macho para placa', 'XT30 male connector, board mount'), buy: `${DK}XT30PW-M`, note: L('Alimentación de 24 V del carro (por el supervisor de seguridad) con 50 mΩ de cables. En la placa es el XT30.', '24 V supply from the cart (through the safety supervisor) with 50 mΩ of leads. On the board it is the XT30.') });
  b.part(C1, { mpn: L('Electrolítico 100 µF 50 V Ø10 baja ESR', 'Electrolytic 100 µF 50 V Ø10 low ESR'), buy: `${LC}100uF%2050V%2010x16`, note: L('Depósito de los 24 V para los pulsos de los cuatro excitadores.', '24 V reservoir for the pulses of the four drivers.') });
  b.part(R1, { mpn: L('Resistencia 100 kΩ 1 % 0805', 'Resistor 100 kΩ 1% 0805'), buy: `${DK}100k%200805`, note: L('Parte alta del divisor de los 24 V: 2,18 V en PA3; corte por encima de 33 V.', 'Upper leg of the 24 V divider: 2.18 V on PA3; trip above 33 V.') });
  b.part(R2, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Parte baja del divisor de los 24 V.', 'Lower leg of the 24 V divider.') });
  b.part(U14, { note: L('Módulo reductor a 5 V para los HX711, la excitación de las células y el CAN; en la simulación, convertidor ideal al 88 %.', '5 V buck module for the HX711s, the load cell excitation and the CAN; in the simulation, an ideal converter at 88%.') });
  b.part(C2, { mpn: L('Cerámico 10 µF 25 V X7R 1210', 'Ceramic 10 µF 25 V X7R 1210'), buy: `${DK}10uF%2025V%201210`, note: L('Salida de 5 V.', '5 V output.') });
  b.part(U15, { note: L('3,3 V para el microcontrolador, los amplificadores de corriente, los codificadores y la lógica de los HX711, desde los 5 V.', '3.3 V for the microcontroller, the current amplifiers, the encoders and the HX711 logic, from the 5 V.') });
  b.part(C3, { mpn: L('Cerámico 10 µF 25 V X7R 1210', 'Ceramic 10 µF 25 V X7R 1210'), buy: `${DK}10uF%2025V%201210`, note: L('Salida de 3,3 V.', '3.3 V output.') });
  b.part(U1, { note: L('En la placa real corre un FOC por tendón con la posición del AS5048A y regula la tensión del tendón leída por el HX711. En la simulación ejecuta el programa de seis pasos en modo senoidal escalonado: tres PWM a 20 kHz por fase (TIM1) con el ángulo del sector Hall, límite de 1 A por la salida del INA240 (PA0), consigna en PC5 y habilitación común de los excitadores por PC13 a los 3 ms.', 'On the real board it runs an FOC per tendon with the AS5048A position and regulates the tendon tension read by the HX711. In the simulation it runs the six-step program in stepped sine mode: three 20 kHz PWM per phase (TIM1) with the Hall sector angle, 1 A limit from the INA240 output (PA0), setpoint on PC5 and shared driver enable via PC13 at 3 ms.') });
  CM.forEach((c) => b.part(c, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Desacoplo de un pin VDD del microcontrolador.', 'Decoupling of one microcontroller VDD pin.') }));
  b.part(C8, { mpn: L('Cerámico 1 µF 25 V X7R 0805', 'Ceramic 1 µF 25 V X7R 0805'), buy: `${DK}1uF%200805`, note: L('Desacoplo de VDDA y VREF+.', 'VDDA and VREF+ decoupling.') });
  b.part(C9, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Filtro del reinicio NRST.', 'NRST reset filter.') });
  b.part(R3, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('BOOT0 a masa: arranca el programa grabado.', 'BOOT0 to ground: boots the stored program.') });
  b.part(J1, { mpn: L('Tira de pines 1×4, paso 2,54 mm', 'Pin header 1×4, 2.54 mm pitch'), buy: `${DK}pin%20header%201x4`, note: L('Puerto SWD: 3,3 V, SWDIO, SWCLK y masa.', 'SWD port: 3.3 V, SWDIO, SWCLK and ground.') });
  b.part(R4, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Carga de nFAULT, común a los cuatro excitadores (drenador abierto) hacia PD2.', 'nFAULT pull-up, shared by the four drivers (open drain) into PD2.') });
  b.part(R5, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Carga de nSLEEP (PA15): los excitadores despiertan con el microcontrolador alimentado.', 'nSLEEP pull-up (PA15): the drivers wake up once the microcontroller is powered.') });
  b.part(R6, { mpn: L('Resistencia 10 kΩ 1 % 0805', 'Resistor 10 kΩ 1% 0805'), buy: `${DK}10k%200805`, note: L('Carga de nRESET de los cuatro excitadores (sin pin del microcontrolador: el reinicio se hace por nSLEEP).', 'nRESET pull-up of the four drivers (no microcontroller pin: reset is done through nSLEEP).') });
  b.part(V1, { offBoard: '1', note: L('Consigna del canal 1: en la placa real llega por CAN desde el controlador del brazo; en la simulación, un escalón de 0 a 1,98 V (60 %) a los 10 ms.', 'Channel 1 setpoint: on the real board it arrives over CAN from the arm controller; in the simulation, a 0 to 1.98 V step (60%) at 10 ms.') });
  b.part(U16, { note: L('Transceptor CAN FD: lógica a 3,3 V por VIO, bus a 5 V. Sin modelo de simulación.', 'CAN FD transceiver: 3.3 V logic via VIO, 5 V bus. No simulation model.') });
  b.part(R7, { mpn: L('Resistencia 120 Ω 1 % 0805', 'Resistor 120 Ω 1% 0805'), buy: `${DK}120%20ohm%200805`, note: L('Terminación del bus CAN.', 'CAN bus termination.') });
  b.part(C10, { mpn: L('Cerámico 100 nF 50 V X7R 0805', 'Ceramic 100 nF 50 V X7R 0805'), buy: `${DK}100nF%200805`, note: L('Desacoplo del transceptor.', 'Transceiver decoupling.') });
  b.part(J2, { mpn: L('Tira de pines 1×3, paso 2,54 mm', 'Pin header 1×3, 2.54 mm pitch'), buy: `${DK}pin%20header%201x3`, note: L('Conector CAN: CANH, CANL y masa.', 'CAN connector: CANH, CANL and ground.') });

  // ---------- placa ----------
  b.doc.rules.copperOz = 1;
  b.doc.rules.tempRise = 20;
  // reglas finas (0,1 mm de separación, pistas de 0,15, vías de 0,6/0,3) para salir del LQFP-64 y de los HTSSOP-28 de paso 0,65 mm
  b.doc.rules.clearance = 0.1;
  b.doc.rules.trackWidth = 0.15;
  b.doc.rules.minTrackWidth = 0.1;
  b.doc.rules.viaDia = 0.6;
  b.doc.rules.viaDrill = 0.3;
  const wide: Record<string, number> = { GND: 0.5, VIN24: 0.8, '+5V': 0.4, '+3V3': 0.3 };
  for (const k of [1, 2, 3, 4]) { for (const ph of 'ABC') wide[`OUT${k}${ph}`] = 0.5; wide[`SNS${k}`] = 0.5; }
  b.doc.rules.netWidths = wide;
  b.outline(TENDON_BOARD.w, TENDON_BOARD.h);
  PLACE(b, { V0, C1, R1, R2, U14, C2, U15, C3, U1, C8, C9, R3, J1, R4, R5, R6, U16, R7, C10, J2 }, { CM }, CH);
  for (const [x, y] of [[4, 4], [146, 4], [4, 96], [146, 96]]) b.hole(x, y, 3.2);
  b.silk(75, 98.6, L('CET-QUIR TENDONES x4 - DRV8313', 'CET-QUIR TENDONS x4 - DRV8313'));
  b.zone('GND', 'B.Cu', 1.5, 1.5, 147, 97);
  // salida en escalera de los pines de paso fino: microcontrolador (LQFP-64) y los cuatro HTSSOP-28, con vías de masa
  // en los pines de masa de las esquinas; el pad térmico (29) baja al plano por sí solo
  fanout(b, 'U1', [], { viaAt: ['12', '19', '31', '48', '63'], shortEnd: { L: 'T', T: 'R', R: 'B', B: 'L' } });
  for (const c of CH) fanout(b, c.U.ref, ['29'], { viaAt: ['14', '28'] });
  // pasadas: 0) señales largas multipunto (EN, nSLEEP, nRESET, nFAULT, SPI de los codificadores, HX711, corrientes, CAN,
  // medida de 24 V, Hall, consigna) sobre la placa vacía y protegidas; 1) redes locales de los excitadores (IN, bomba de
  // carga, V3P3); 2) potencia y fases; 3) el resto
  if (!loadRoutes(b, RUTAS)) routeStaged(b, [
    /^(EN_DRV|nSLEEP|nRESET_DRV|nFAULT|ENC_SCK|ENC_MISO|ENC_MOSI|ENC_CS[1-4]|HX_SCK|HX_DO[1-4]|IS[1-4]|V24_SENSE|THR|HALL_[ABC]|CAN_RX|CAN_TX|SWDIO|SWCLK|NRST|BOOT0)$/,
    /^(IN[1-4][ABC]|CPH[1-4]|CPL[1-4]|VCP[1-4]|V3P3_?[1-4]|LC[1-4][PN])$/,
    /^(GND|VIN24|\+5V|\+3V3|OUT[1-4][ABC]|SNS[1-4])$/,
    /.*/,
  ], { protect: /^(EN_DRV|nSLEEP|nRESET_DRV|nFAULT|ENC_SCK|ENC_MISO|ENC_MOSI|ENC_CS[1-4]|HX_SCK|HX_DO[1-4]|IS[1-4]|V24_SENSE|THR|HALL_[ABC]|CAN_RX|CAN_TX|SWDIO|SWCLK|NRST|BOOT0)$/ });
  return b.doc;
}

function PLACE(b: B, s: Record<string, S>, a: Record<string, S[]>, CH: Ch[]): void {
  // columna izquierda: entrada de 24 V arriba, módulo de 5 V vertical, regulador de 3,3 V, microcontrolador y CAN
  b.place(s.V0, 9, 10, 90);
  b.place(s.C1, 19, 10, 0);
  b.place(s.R1, 27, 7, 90);
  b.place(s.R2, 27, 13, 90);
  b.place(s.U14, 12, 40, 90);
  b.place(s.C2, 26, 60, 90);
  b.place(s.U15, 12, 68);
  b.place(s.C3, 21, 68, 90);
  // microcontrolador con los desacoplos encima, SWD debajo, cargas y divisor a su derecha
  b.place(s.U1, 36, 36);
  a.CM.forEach((c, i) => b.place(c, 28 + i * 4.5, 23.5, 0));
  b.place(s.C8, 46, 23.5, 0);
  b.place(s.C9, 27, 48, 0);
  b.place(s.R3, 32, 48, 0);
  b.place(s.J1, 36, 56, 0);
  b.place(s.R4, 37, 48, 0);
  b.place(s.R5, 42, 48, 0);
  b.place(s.R6, 47, 43, 90);
  // CAN abajo a la izquierda
  b.place(s.U16, 12, 84);
  b.place(s.R7, 20, 84, 90);
  b.place(s.C10, 12, 90, 0);
  b.place(s.J2, 28, 84, 90);
  // cuatro canales en franjas horizontales de 21 mm: excitador girado 180° (lógica hacia el microcontrolador, fases hacia
  // el conector), condensadores en columna a su derecha, resistencia de medida y amplificador, conectores del motor y del
  // codificador, HX711 con sus desacoplos y conector de la célula en el borde derecho
  CH.forEach((c, i) => {
    const y = 13 + i * 22;
    // los condensadores quedan 5 mm más allá del extremo de las escaleras de salida (hasta x ≈ 68): pegados al
    // encapsulado las pistas de salida tocaban sus pads
    b.place(c.U, 60, y, 180);
    b.place(c.C33, 50, y - 7.5, 0);
    b.place(c.Ccp, 73, y + 7.5, 0);
    b.place(c.Cvcp, 73, y + 4, 0);
    b.place(c.Cvm, 73, y + 0.5, 0);
    b.place(c.Cvm2, 73, y - 3.5, 0);
    b.place(c.RS, 72, y - 8, 0);
    b.place(c.UA, 84, y - 4, 0);
    b.place(c.Ca, 84, y + 2.5, 0);
    b.place(c.JM, 84, y + 7, 0);
    b.place(c.JE, 101, y + 7, 0);
    b.place(c.UH, 116, y - 1, 90);
    b.place(c.Ch1, 108, y - 7, 0);
    b.place(c.Ch2, 124, y - 7, 0);
    b.place(c.JL, 138, y + 4, 90);
  });
}

const ex: EdaExample = {
  id: 'eda-quir-tendon',
  name: 'Controlador de cuatro tendones del instrumento quirúrgico',
  description: 'Controlador de los cuatro tendones de nitinol de un instrumento del robot quirúrgico CET-QUIR: STM32G474RE con cuatro excitadores trifásicos integrados DRV8313 (tres medios puentes de 2,5 A cada uno) para motores gimbal GM2804 de 24 V, medida de la corriente de cada canal con 50 mΩ e INA240, cuatro codificadores AS5048A por SPI sobre los motores, cuatro células de carga de 1 kg en los tambores con un HX711 cada una, CAN TCAN1042 y reguladores de 5 y 3,3 V. La simulación hace girar el motor del canal 1 con PWM senoidal escalonada por los sensores Hall del modelo (sustituto del FOC) y límite de 1 A; los otros tres canales son réplicas en reposo.',
  howItWorks:
    'Cada tendón lo mueve un motor gimbal de siete pares de polos que enrolla el alambre de nitinol en un tambor de diez milímetros. Un DRV8313 lleva dentro los seis transistores: el microcontrolador le da tres PWM, una por fase, y una habilitación común; el chip conecta cada salida al positivo o a masa. Las fuentes de sus tres transistores de abajo salen juntas por una resistencia de 50 mΩ y un INA240 entrega al convertidor 1 V por amperio centrado en 1,65 V: así el programa recorta el ciclo si se pasa de 1 A. En la placa real el FOC toma el ángulo del AS5048A por SPI y el lazo de fuerza toma la tensión del tendón del HX711 que lee la célula de carga bajo el tambor; el simulador no tiene FOC, así que el chip aplica tres senos escalonados con el ángulo del sector de los sensores Hall del modelo del motor. Los cuatro canales son iguales; la simulación mueve el primero.',
  steps: [
    { title: 'Entrada de veinticuatro voltios y reguladores', narration: 'La placa recibe los veinticuatro voltios del carro por un XT30, siempre a través del supervisor de seguridad, que puede cortarlos. Un electrolítico de cien microfaradios almacena la energía de los pulsos de los cuatro excitadores y un divisor de cien y diez kiloohmios lleva dos coma dieciocho voltios al convertidor del microcontrolador para vigilar la tensión. Un módulo reductor da cinco voltios para los HX711, la excitación de las células y el transceptor CAN, y un AMS1117 baja a tres coma tres para el control.' },
    { title: 'STM32G474RE: doce PWM y cuatro corrientes', narration: 'El STM32G474RE gobierna los cuatro tendones. TIM1 da las tres PWM del canal uno, TIM8 las del dos y TIM3 y TIM2 las de los otros dos; un solo pin, PC13, habilita los cuatro excitadores. Cuatro entradas analógicas leen la corriente de cada canal, otra la tensión del bus, y el SPI3 recorre los cuatro codificadores con una selección por canal. Los HX711 comparten el reloj y entregan su dato por un hilo cada uno. Por CAN recibe las consignas de tensión y posición de los tendones desde el controlador del brazo.' },
    { title: 'Excitador DRV8313: tres medios puentes integrados', narration: 'Para un motor gimbal de un amperio no hace falta un excitador externo con seis MOSFET: el DRV8313 lleva los seis dentro, de doscientos cuarenta miliohmios cada uno, y aguanta dos amperios y medio de pico. Cada medio puente obedece a dos pines: IN dice si la salida va a veinticuatro voltios o a masa y EN la habilita. La bomba de carga alimenta las puertas altas con diez nanofaradios entre CPH y CPL y cien nanofaradios en VCP; su regulador interno de tres coma tres voltios lleva cuatrocientos setenta nanofaradios. Un pin nFAULT en drenador abierto, común a los cuatro, avisa de sobrecorriente o temperatura.' },
    { title: 'Medida de corriente con cincuenta miliohmios e INA240', narration: 'Las fuentes de los tres transistores de abajo de cada excitador salen por los pines PGND y se unen en una resistencia de cincuenta miliohmios: por ella vuelve toda la corriente del motor. Un INA240, que rechaza los flancos de la PWM, la amplifica veinte veces y la centra en uno coma sesenta y cinco voltios: un voltio por amperio hacia el convertidor. Con un amperio de límite, un gimbal de cinco ohmios no pasa de cinco vatios de cobre y el tendón de nitinol de tres décimas no supera su carga de trabajo.' },
    { title: 'Codificadores AS5048A y células de carga con HX711', narration: 'Cada motor lleva en su placa un AS5048A: catorce bits de ángulo absoluto por SPI leyendo un imán diametral en el eje, en modo de tres coma tres voltios. Entra por un conector de seis pines con el reloj, los dos datos y su selección. El tambor de cada tendón apoya en una célula de carga de un kilogramo: diez newtons de tensión dan diez milivoltios con cinco voltios de excitación, y el HX711 los convierte a veinticuatro bits diez veces por segundo con AVDD externo y VFB a masa. Así el controlador conoce la tensión real de cada alambre, no solo la corriente del motor.' },
    { title: 'Motor GM2804 y sustitutos de la simulación', narration: 'El motor es un iPower GM2804 de veinticuatro voltios: siete pares de polos, cinco ohmios y uno coma cinco milihenrios por fase, cien revoluciones por voltio. En el modelo lleva la inercia del tambor y una carga de tres centésimas de newton metro, veinte newtons de tendón en un radio de cinco milímetros. Va fuera de la placa, por el conector de tres fases. Sus sensores Hall existen solo en el modelo: sustituyen al codificador, y el programa aplica tres senos escalonados con el ángulo del sector en lugar del FOC. Los HX711 y los codificadores no tienen modelo eléctrico.' },
    { title: 'Simulación: arranque y régimen del canal uno', narration: 'Simulamos sesenta milisegundos con paso de un microsegundo. A los tres milisegundos PC13 habilita los cuatro excitadores; a los diez llega la consigna del sesenta por ciento y el canal uno arranca con el límite de un amperio: el INA240 sube por encima de dos coma sesenta y cinco voltios y el programa recorta el ciclo hasta que la fuerza contraelectromotriz lo deja bajar. Después el motor se asienta en unas setecientas setenta revoluciones con la corriente que pide el par del tendón, unas tres décimas de amperio eficaces. Mira la corriente de fase, la velocidad, el par, la salida del amplificador y la tensión del bus. Los canales dos, tres y cuatro quedan habilitados con las entradas en reposo.' },
    { title: 'Placa de ciento cincuenta por cien', narration: 'La placa mide ciento cincuenta por cien milímetros. En la columna izquierda, el XT30 y el electrolítico arriba, el módulo de cinco voltios en vertical, el regulador de tres coma tres, el microcontrolador con sus desacoplos encima y el SWD debajo, y el CAN abajo. A la derecha, cuatro franjas iguales de veintidós milímetros: el DRV8313 girado ciento ochenta grados con la lógica mirando al microcontrolador, sus condensadores en columna, la resistencia de medida y el INA240, los conectores del motor y del codificador, el HX711 con sus desacoplos y el conector de la célula en el borde derecho. El plano de masa va en la cara inferior.' },
    { title: 'Reglas de diseño y resultados', narration: 'Las reglas son finas, cero coma uno milímetros de separación y vías de cero coma seis, para salir del LQFP de sesenta y cuatro pines y de los cuatro HTSSOP de paso cero coma sesenta y cinco; cada encapsulado sale en escalera y el autorutador traza primero las señales largas sobre la placa vacía. El DRC no encuentra errores. En la simulación el canal uno arranca al límite de un amperio, con un pico de uno coma cero ocho, y se asienta en setecientas setenta revoluciones con tres décimas de amperio eficaces y tres centésimas de newton metro, tomando dos décimas de amperio del bus. Límites: senos escalonados por Hall en lugar de FOC, transistores integrados como resistencias con diodos de cuerpo, módulo de cinco voltios ideal y numeraciones del AS5048A y del STM32G474 por comprobar.' },
  ],
  build,
};

export default ex;
