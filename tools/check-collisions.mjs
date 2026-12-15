// ASKLEPIOS — collision / clearance check of the three CET-QUIR arms over the
// surgical programs, using the same part geometry the twin renders (web/armgeom.js)
// and the same control law (web/sim.js).
//   node tools/check-collisions.mjs          -> prints min clearances, exit 1 on interference
// SPDX-License-Identifier: Apache-2.0
import { BrowserController } from '../web/sim.js';
import { shoulderOf, armParts, clearance, radiusOf, BEAM_Z, yawBack } from '../web/armgeom.js';

globalThis.navigator ??= { platform: 'node' };
const MIN_INTER = 15;   // mm between different arms
const MIN_SELF = 8;     // mm between the shoulder/parallelogram and the carriage/instrument of one arm
const MIN_PATIENT = 20; // mm above the drapes (z = 979) for everything except the instruments

const sim = new BrowserController();
const trs = sim.geo.trocars;
const P = trs.map((tr, i) => shoulderOf(tr, i));
const beamY = P.reduce((s, p) => s + yawBack(p, trs[0].R)[1], 0) / 3;
const beam = { id: 'crossbeam', kind: 'cyl', a: [-700, beamY, BEAM_Z + 50], b: [700, beamY, BEAM_Z + 50], r: 55 };

const worst = {};
const note = (key, v, info) => { if (!(key in worst) || v < worst[key].v) worst[key] = { v, info }; };
const joined = new Set(['par|car:coup1|rail', 'par|car:coup2|rail', 'par|car:link2|rail', 'par|car:link2|housing', 'par|car:coup1|housing', 'par|car:coup2|housing']);

function checkPose(q, label) {
  const arms = trs.map((tr, i) => armParts(tr, P[i], q[i], i).parts);
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++)
      for (const a of arms[i]) for (const b of arms[j]) {
        if (a.g === 'tool' && b.g === 'tool' && (a.id === 'shaft' || b.id === 'shaft')) {
          note('instrument shafts', clearance(a, b), `${label} arm${i + 1}.${a.id} / arm${j + 1}.${b.id}`); continue;
        }
        note('between arms', clearance(a, b), `${label} arm${i + 1}.${a.id} / arm${j + 1}.${b.id}`);
      }
    for (const a of arms[i]) for (const b of arms[i]) {
      if (!((a.g === 'base' || a.g === 'par') && (b.g === 'car' || b.g === 'tool'))) continue;
      if (joined.has(`${a.g}|${b.g}:${a.id}|${b.id}`)) continue;
      note('within an arm', clearance(a, b), `${label} arm${i + 1}.${a.id} / ${b.id}`);
    }
    for (const a of arms[i]) {
      if (a.id !== 'hanger') note('crossbeam', clearance(a, beam), `${label} arm${i + 1}.${a.id}`);
      if (a.g !== 'tool') note('patient / drapes', Math.min(a.a[2], a.b[2]) - radiusOf(a) - 979, `${label} arm${i + 1}.${a.id}`);
    }
  }
}

for (const program of [1, 2, 3]) {
  sim.command(8, program);
  const span = program === 3 ? 56000 : 22000;   // program 3: the full 3-stitch wound closure cycle
  for (let ms = 0; ms < span; ms++) {
    sim.step(true);
    if (ms % 25 === 0) checkPose(sim.q, `program ${program} t=${(ms / 1000).toFixed(2)}s`);
  }
}
// joint-range extremes the IK may command (pitch ±45, yaw ±60 limited to the suture field: ±15)
for (const pitch of [-15, 0, 15]) for (const yaw of [-15, 0, 15]) for (const ins of [60, 150]) {
  const q = sim.q.map((r) => { const c = r.slice(); c[1] = pitch * Math.PI / 180; c[2] = yaw * Math.PI / 180; c[3] = ins; return c; });
  checkPose(q, `sweep p=${pitch} y=${yaw} ins=${ins}`);
}

const limits = { 'between arms': MIN_INTER, 'within an arm': MIN_SELF, crossbeam: MIN_INTER, 'patient / drapes': MIN_PATIENT, 'instrument shafts': 2 };
let bad = 0;
for (const [k, { v, info }] of Object.entries(worst)) {
  const ok = v >= limits[k];
  if (!ok) bad++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${k.padEnd(18)} min clearance ${v.toFixed(1).padStart(7)} mm (limit ${limits[k]})   worst at ${info}`);
}
console.log(bad ? `\n${bad} interference(s)` : '\nno interferences');
process.exit(bad ? 1 : 0);
