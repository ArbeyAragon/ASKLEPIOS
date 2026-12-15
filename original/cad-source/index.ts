// Robot quirúrgico open source CET-QUIR (brazo con RCM, instrumento con tendones de nitinol, consola,
// quirófano simulado; uno por archivo). Se regenera con
// `node scripts/gen-indexes.mjs` al añadir archivos en esta carpeta.

import type { ExampleScript } from '../../exampleScripts';
import quirBrazoRcm from './quir-brazo-rcm';
import quirCamara from './quir-camara';
import quirConsola from './quir-consola';
import quirInstrumento from './quir-instrumento';
import quirQuirofano from './quir-quirofano';

export const QUIR_EXAMPLES: ExampleScript[] = [
  quirBrazoRcm,
  quirCamara,
  quirConsola,
  quirInstrumento,
  quirQuirofano,
];
