// ASKLEPIOS — geometry of the CET-QUIR double-parallelogram RCM arm.
// Shared by the renderer (app.js) and the collision checker (tools/check-collisions.mjs),
// so what is checked is exactly what is drawn. All lengths in mm, world z up.
//
// Design rules (CET-QUIR DISENO §B.2 / §E):
//  - the shoulder (pitch axis P) sits 500 mm from the trocar R, with P->R perpendicular
//    to the instrument's rest axis, so the instrument carriage leans AWAY from the shoulder
//    (the original design: R = (433, -250) from P with the carriage tilted 30 deg);
//  - the crank (P->A) stays parallel to the instrument, the coupler (A->C) keeps the
//    fixed P->R direction, and the carriage at C slides the instrument through R;
//  - the boom hangs over the patient (feet side of the trocars), instrument arms are
//    splayed sideways so the three parallelograms never share space.
// SPDX-License-Identifier: Apache-2.0
import { vec as V, shaftDir } from './sim.js';

export const L_PAR = 250;        // parallelogram bar length
export const L_RCM = 500;        // P -> R
export const BEAM_Z = 1880;      // underside of the overhead crossbeam
export const SPLAY = [-1.2, 0, 1.2]; // sideways lean of each shoulder

const projPerp = (v, n) => V.sub(v, V.sc(n, V.dot(v, n)));

// shoulder position: perpendicular to the rest axis, above the trocar, splayed sideways
export function shoulderOf(tr, i) {
  const up = V.unit(projPerp([0, 0, 1], tr.z));
  const side = V.unit(projPerp([1, 0, 0], tr.z));
  const t = V.unit(V.add(up, V.sc(side, SPLAY[i])));
  return V.add(tr.R, V.sc(t, L_RCM));
}
export const yawBack = (P, R) => V.sub(P, V.sc(V.unit(V.sub(R, P)), 75)); // rear end of the yaw motor

// every rigid part of one arm for joint vector q, as segments with an envelope radius
export function armParts(tr, P, q, i) {
  const R = tr.R;
  const u = shaftDir(tr, q[1], q[2]);
  const w = V.unit(V.sub(R, P));
  let n = V.cross(w, u); n = V.norm(n) < 1e-6 ? [1, 0, 0] : V.unit(n);
  const k = V.unit(V.cross(n, w));
  const A = V.sub(P, V.sc(u, L_PAR));
  const C = V.add(A, V.sub(R, P));
  const off = V.sc(k, 60);
  const side = V.sc(V.unit(V.cross(n, u)), 30);
  const ins = q[3];
  const len = i === 1 ? 350 : 360;
  const hb = V.sub(R, V.sc(u, len + 70 - ins)), ht = V.sub(R, V.sc(u, len - ins));
  const tip = V.add(R, V.sc(u, ins));
  const back = yawBack(P, R);
  const parts = [
    { id: 'hanger', g: 'base', kind: 'box', a: [back[0], back[1], BEAM_Z], b: back, w: 70, h: 70, n: [1, 0, 0] },
    { id: 'yawMotor', g: 'base', kind: 'cyl', a: back, b: V.add(P, V.sc(w, 35)), r: 32 },
    { id: 'pitchMotor', g: 'base', kind: 'cyl', a: V.sub(P, V.sc(n, 58)), b: V.add(P, V.sc(n, 58)), r: 28 },
    { id: 'crank1', g: 'par', kind: 'box', a: V.add(P, V.sc(n, -30)), b: V.add(A, V.sc(n, -30)), w: 30, h: 16, n },
    { id: 'crank2', g: 'par', kind: 'box', a: V.add(V.add(P, off), V.sc(n, -30)), b: V.add(V.add(A, off), V.sc(n, -30)), w: 30, h: 16, n },
    { id: 'link1', g: 'par', kind: 'box', a: V.add(A, V.sc(n, -30)), b: V.add(V.add(A, off), V.sc(n, -30)), w: 24, h: 24, n },
    { id: 'coup1', g: 'par', kind: 'box', a: V.add(A, V.sc(n, -50)), b: V.add(C, V.sc(n, -50)), w: 34, h: 16, n },
    { id: 'coup2', g: 'par', kind: 'box', a: V.add(V.add(A, off), V.sc(n, -50)), b: V.add(V.add(C, off), V.sc(n, -50)), w: 34, h: 16, n },
    { id: 'link2', g: 'par', kind: 'box', a: V.add(C, V.sc(n, -50)), b: V.add(V.add(C, off), V.sc(n, -50)), w: 24, h: 24, n },
    { id: 'rail', g: 'car', kind: 'box', a: V.add(V.sub(R, V.sc(u, 600)), side), b: V.add(V.sub(R, V.sc(u, 190)), side), w: 22, h: 30, n },
    { id: 'housing', g: 'car', kind: 'box', a: V.add(hb, V.sc(side, 0.55)), b: V.add(ht, V.sc(side, 0.55)), w: 56, h: 48, n },
    { id: 'shaft', g: 'tool', kind: 'cyl', a: ht, b: tip, r: i === 1 ? 5 : 4 },
    { id: 'cannula', g: 'tool', kind: 'cyl', a: V.sub(R, V.sc(u, 60)), b: V.add(R, V.sc(u, 30)), r: i === 1 ? 7 : 6.5 },
  ];
  return { parts, tip, u, n, P, A, C };
}

// envelope radius of a part (boxes are bounded by their half diagonal)
export const radiusOf = (p) => (p.kind === 'cyl' ? p.r : Math.hypot(p.w, p.h) / 2);

// closest distance between segments p1-q1 and p2-q2
export function segDist(p1, q1, p2, q2) {
  const d1 = V.sub(q1, p1), d2 = V.sub(q2, p2), r = V.sub(p1, p2);
  const a = V.dot(d1, d1), e = V.dot(d2, d2), f = V.dot(d2, r);
  let s, t;
  if (a <= 1e-9 && e <= 1e-9) return V.norm(r);
  if (a <= 1e-9) { s = 0; t = Math.min(1, Math.max(0, f / e)); }
  else {
    const c = V.dot(d1, r);
    if (e <= 1e-9) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
    else {
      const b = V.dot(d1, d2), den = a * e - b * b;
      s = den !== 0 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -c / a)); }
      else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (b - c) / a)); }
    }
  }
  return V.norm(V.sub(V.add(p1, V.sc(d1, s)), V.add(p2, V.sc(d2, t))));
}
export const clearance = (p, q) => segDist(p.a, p.b, q.a, q.b) - radiusOf(p) - radiusOf(q);
