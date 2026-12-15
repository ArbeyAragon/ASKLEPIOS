// Microcontrolador STM32G431KB (LQFP-32) en el papel de supervisor de seguridad
// del robot quirúrgico: vigila el pulso del watchdog de la consola, la seta de
// emergencia, la presencia del cirujano y los 24 V, y gobierna el primer canal
// de corte de potencia, los frenos y la lámpara. Misma numeración LQFP-32 que
// `mcu-stm32g431` (hoja de datos DS12589; NV: comprobar antes de pedir la
// placa). En la simulación ejecuta el programa `supervisor`.
import type { EdaComponent, PinType } from '../../types';
import { G } from '../helpers';
import { icSymbol } from './_semis-helpers';

const L: [string, string, PinType][] = [
  ['1', 'VDD', 'power_in'], ['15', 'VDDA', 'power_in'], ['4', 'NRST', 'input'],
  ['5', 'PA0', 'input'], ['6', 'PA1', 'input'], ['7', 'PA2', 'input'], ['8', 'PA3', 'input'],
  ['9', 'PA4', 'input'], ['10', 'PA5', 'input'], ['11', 'PA6', 'input'],
  ['23', 'PA13', 'bidirectional'], ['24', 'PA14', 'bidirectional'], ['14', 'VSSA', 'power_in'], ['32', 'VSS', 'power_in'],
];
const R: [string, string, PinType][] = [
  ['17', 'VDD2', 'power_in'], ['18', 'PA8', 'output'], ['19', 'PA9', 'output'], ['20', 'PA10', 'output'],
  ['12', 'PA7', 'output'], ['13', 'PB0', 'output'], ['2', 'PF0', 'output'], ['3', 'PF1', 'output'],
  ['22', 'PA12', 'output'], ['21', 'PA11', 'input'],
  ['25', 'PA15', 'input'], ['26', 'PB3', 'input'], ['27', 'PB4', 'input'], ['28', 'PB5', 'input'], ['29', 'PB6', 'input'], ['30', 'PB7', 'input'], ['31', 'PB8', 'input'], ['16', 'VSS2', 'power_in'],
];

const comp: EdaComponent = {
  id: 'mcu-stm32g431-supervisor',
  name: 'Microcontrolador STM32G431KB (supervisor de seguridad)',
  category: 'integrados',
  description: 'Microcontrolador Arm Cortex-M4 a 170 MHz en el papel de supervisor de seguridad independiente: captura el pulso del watchdog de la consola con un temporizador, lee la cadena de la seta de emergencia, la presencia del cirujano y los 24 V, y gobierna la habilitación del primer canal de corte, los tres frenos y la lámpara de estado. LQFP-32, 3,3 V. En la simulación ejecuta el programa `supervisor`.',
  theory: 'El supervisor no mueve nada: solo decide si los brazos pueden tener potencia. Cada diez milisegundos la consola debe mandarle un pulso; si falta uno, si se pulsa la seta, si el cirujano se aparta del visor o si los 24 V se salen de su ventana, quita la habilitación y los frenos se aplican. Cualquier fallo lleva al estado seguro y queda enclavado hasta un rearme manual. El segundo canal de corte no depende de él: lo hace lógica discreta con los mismos pulsos.',
  pinNotes: {
    VDD: 'Alimentación digital, 3,3 V, con 100 nF pegado.', VDD2: 'Segunda alimentación digital, 3,3 V.',
    VDDA: 'Alimentación analógica y referencia del convertidor.', VSS: 'Masa.', VSS2: 'Masa.', VSSA: 'Masa analógica.',
    NRST: 'Reinicio, activo a nivel bajo, con 100 nF a masa.',
    PA0: 'ADC1_IN1: tensión de los 24 V de entrada por el divisor 100 k / 10 k.',
    PA1: 'ADC1_IN2: realimentación tras el primer interruptor (diagnóstico).',
    PA2: 'ADC1_IN3: realimentación de VBRAZOS tras el segundo interruptor (diagnóstico).',
    PA3: 'Entrada: pulso del watchdog de la consola (100 Hz), capturado por TIM2.',
    PA4: 'Entrada: cadena de la seta de emergencia (alto = contactos cerrados).',
    PA5: 'Entrada: presencia del cirujano en el visor (alto = presente).',
    PA6: 'Entrada: rearme manual.',
    PA8: 'Salida: habilitación del primer canal de corte (EN1), al transistor que lleva la puerta del P-MOSFET a masa.',
    PA9: 'Salida: freno 1 (alto = bobina alimentada = freno liberado).', PA10: 'Salida: freno 2.', PA7: 'Salida: freno 3.',
    PB0: 'Salida: lámpara verde (potencia habilitada).', PF0: 'Salida: lámpara roja (parada).', PF1: 'Salida: zumbador o lámpara ámbar (libre).',
    PA11: 'FDCAN1_RX: recepción del bus CAN.', PA12: 'FDCAN1_TX: transmisión del bus CAN.',
    PA13: 'SWDIO: datos del puerto de programación.', PA14: 'SWCLK: reloj del puerto de programación.',
    PA15: 'Entrada libre.', PB3: 'Entrada libre.', PB4: 'Entrada libre.', PB5: 'Entrada libre.', PB6: 'Entrada libre.', PB7: 'Entrada libre.',
    PB8: 'BOOT0: a masa para arrancar el programa.',
  },
  keywords: ['stm32', 'stm32g431', 'supervisor', 'seguridad', 'watchdog', 'parada', 'estop', 'microcontrolador', 'mcu', 'U'],
  refPrefix: 'U',
  defaultValue: 'STM32G431KB',
  symbol: icSymbol(L, R, 10 * G),
  footprintId: 'lqfp-32',
  footprints: ['lqfp-32'],
  mpn: 'STM32G431KBT6',
  datasheet: 'https://www.st.com/resource/en/datasheet/stm32g431kb.pdf',
  buy: [
    { name: 'Mouser', url: 'https://www.mouser.com/c/?q=STM32G431KBT6' },
    { name: 'DigiKey', url: 'https://www.digikey.com/en/products/result?keywords=STM32G431KBT6' },
  ],
  ratings: { vmax: 3.6, tjmax: 125, rth: 60 },
  spice: { kind: 'CTRL', program: 'supervisor', params: { vout: 3.3, twd: 0.015, tstart: 0.004, v24min: 1.6, v24max: 2.7 } },
  spicePins: { '1': 'VDD', '32': 'VSS', '8': 'WD', '9': 'ESTOP', '10': 'PRES', '5': 'V24', '6': 'FB1', '7': 'FB2', '18': 'EN1', '19': 'BRK1', '20': 'BRK2', '12': 'BRK3', '13': 'LAMPG', '2': 'LAMPR' },
  price: 'US$5,00',
};

export default comp;
