// ASKLEPIOS: program 3, "Wound closure".
// Three interrupted skin stitches on the suture-training pad, done step by step:
//   1 load & position, 2 bite through both edges, 3 grasp the needle tip,
//   4 pull needle and thread through, 5 instrument tie (wrap), 6 cinch the knot,
//   7 cut & reload.
// woundTask(t) is a pure function of the program time t (s). It returns where the
// JAWS of the needle driver (arm 1) and of the grasper (arm 3) must be, their grip,
// and the pose of the needle (a half-circle, r = 7 mm, that rotates about a fixed
// centre while it is driven through the tissue, like a real curved needle).
// controller/src/control.c contains the same function in C (wound_task); the twin
// uses this one to draw the needle, thread, knots and the closing wound.
// World frame: mm, z up. Suture pad surface z = 910, wound along x at y = -220.
// SPDX-License-Identifier: Apache-2.0

export const W = {
  SITE: [0, -220, 910],
  XS: [-4, 0, 4],          // stitch positions along the wound
  RN: 7, CZ: 3,            // needle radius, centre height above the skin
  TS: 16, TDONE: 6,        // seconds per stitch, pause after the last one
  JAW: 26,                 // wrist base (shaft tip) -> jaw grip point, wrist straight
  CAM_STANDOFF: 50,        // endoscope tip distance from the wound
  CAM_AIM: [0, -220, 911],
};
W.TCYC = W.XS.length * W.TS + W.TDONE;
const D = Math.PI / 180;
W.AE = (180 + Math.asin(W.CZ / W.RN) / D) * D;   // entry angle (near edge, y < -220)
W.AX = (360 - Math.asin(W.CZ / W.RN) / D) * D;   // exit angle (far edge)
W.ABITE = W.AX + 40 * D;                          // tip 40 deg past the exit at the end of the bite
W.APULL = 520 * D;                                // tail fully out
export const STEPS = ['Load & position the needle', 'Bite through both wound edges', 'Grasp the needle tip',
  'Pull needle and thread through', 'Instrument tie: wrap the thread', 'Cinch the knot', 'Cut & reload'];
const STEP_T = [0, 2, 5, 6.5, 9, 12, 14];

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const sc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const nrm = (a) => Math.hypot(a[0], a[1], a[2]);
const unit = (a) => sc(a, 1 / (nrm(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, u) => add(a, sc(sub(b, a), u));
const sm = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const rp = (t, t0, t1) => sm((t - t0) / (t1 - t0));
const lin = (t, t0, t1, a, b) => a + (b - a) * rp(t, t0, t1);

export const needleCentre = (k) => [W.XS[k], W.SITE[1], W.SITE[2] + W.CZ];
export const nPoint = (C, a) => [C[0], C[1] + W.RN * Math.cos(a), C[2] + W.RN * Math.sin(a)];
const hOf = (k) => add(needleCentre(k), [0, 0, 8]);     // hand-over / approach pose of the needle
const lOf = (k) => add(needleCentre(k), [4, 4, 12]);    // needle lifted after the pull
const drvHold = (C, a) => nPoint(C, a - 160 * D);       // driver grips near the swaged end
const grsHold = (C, a) => nPoint(C, a - 15 * D);        // grasper grips near the point
const tissue = (k) => [W.XS[k] + 4, -212.5, 911];       // grasper everts the far edge
const standby = (k) => [W.XS[k] - 9, -229, 922];
export const tailEnd = (k) => [W.XS[k] - 3, -236, 910.4];  // short end of the thread, lying on the pad
export const knotPoint = (k) => [W.XS[k], -224.8, 911];

export function woundTask(t) {
  const T = W.TCYC;
  t = ((t % T) + T) % T;
  const n = W.XS.length;
  const done = t >= n * W.TS;
  const k = done ? n - 1 : Math.floor(t / W.TS);
  const tau = done ? W.TS : t - k * W.TS;
  const kn = (k + 1) % n;
  const C = needleCentre(k), L = lOf(k);
  let nc, a, holder;                 // needle centre, tip angle, 0 driver / 1 grasper
  let dJ, gJ, dG, gG;                // jaw points, grips (deg)
  const L2 = add(L, [6, 2, 4]);
  const Dend = add(tailEnd(k), [-1, -4, 8]);
  // wrap geometry (step 5)
  const X = nPoint(C, W.AX);
  const tailP = nPoint(L, W.APULL - Math.PI);
  const e = unit(sub(tailP, X));
  const b1 = unit(cross(e, [0, 0, 1])), b2 = cross(e, b1);
  const Wc = add(X, sc(sub(tailP, X), 0.35));
  const wrapAt = (phi) => add(Wc, add(sc(b1, 3.5 * Math.cos(phi)), sc(b2, 3.5 * Math.sin(phi))));
  let step = 0;
  for (let i = 0; i < STEP_T.length; i++) if (tau >= STEP_T[i]) step = i;

  if (tau < 5) {                                    // 1 position, 2 bite
    nc = mix(hOf(k), C, rp(tau, 0.3, 1.8));
    a = tau < 2 ? W.AE : lin(tau, 2, 5, W.AE, W.ABITE);
    holder = 0;
    dJ = drvHold(nc, a); dG = 4;
    gJ = mix(grsHold(hOf(k), W.AE), tissue(k), rp(tau, 0.2, 1.6));
    gG = tau < 1.4 ? 25 : lin(tau, 1.4, 1.8, 25, 4);
  } else if (tau < 6.5) {                           // 3 grasp the tip
    nc = C; a = W.ABITE; holder = tau < 6.2 ? 0 : 1;
    dJ = drvHold(C, a); dG = lin(tau, 6.3, 6.5, 4, 25);
    gJ = mix(tissue(k), grsHold(C, a), rp(tau, 5.2, 6.0));
    gG = tau < 6 ? lin(tau, 5, 5.3, 4, 25) : lin(tau, 6, 6.3, 25, 3);
  } else if (tau < 9) {                             // 4 pull through
    a = lin(tau, 6.5, 8.2, W.ABITE, W.APULL);
    nc = mix(C, L, rp(tau, 8.2, 9)); holder = 1;
    gJ = grsHold(nc, a); gG = 3;
    dJ = mix(drvHold(C, W.ABITE), standby(k), rp(tau, 6.5, 7.5)); dG = 25;
  } else if (tau < 12) {                            // 5 wrap
    nc = L; a = W.APULL; holder = 1; gJ = grsHold(nc, a); gG = 3;
    const phi = lin(tau, 9.4, 11, 0, 4 * Math.PI);
    if (tau < 9.4) dJ = mix(standby(k), wrapAt(0), rp(tau, 9, 9.4));
    else if (tau < 11) dJ = wrapAt(phi);
    else dJ = mix(wrapAt(4 * Math.PI), tailEnd(k), rp(tau, 11, 11.8));
    dG = tau < 11 ? lin(tau, 9, 9.4, 25, 8) : tau < 11.6 ? lin(tau, 11, 11.3, 8, 25) : lin(tau, 11.6, 12, 25, 3);
  } else if (tau < 14) {                            // 6 cinch
    nc = mix(L, L2, rp(tau, 12, 13.4)); a = W.APULL; holder = 1;
    gJ = grsHold(nc, a); gG = 3;
    dJ = mix(tailEnd(k), Dend, rp(tau, 12, 13.4)); dG = 3;
  } else {                                          // 7 cut & reload (needle back to the driver)
    const u = rp(tau, 14, 15.3);
    nc = mix(L2, hOf(kn), u); a = lin(tau, 14, 15.3, W.APULL, W.AE + 2 * Math.PI);
    holder = tau < 15.45 ? 1 : 0;
    gJ = grsHold(nc, a); gG = tau < 15.6 ? 3 : lin(tau, 15.6, 15.9, 3, 25);
    dJ = mix(Dend, drvHold(nc, a), rp(tau, 14, 15.3));
    dG = tau < 15.3 ? lin(tau, 14, 14.3, 3, 25) : lin(tau, 15.3, 15.6, 25, 4);
  }
  if (done) step = 7;
  const closed = W.XS.map((_, i) => (done || i < k ? 1 : i > k ? 0 : sm((tau - 12.8) / 1.2)));
  return { t, k, tau, step, done, kn, needle: { c: nc, a, holder }, drv: { J: dJ, grip: dG }, grs: { J: gJ, grip: gG },
    closed, knot: sm((tau - 12) / 1.6), wrap: { X, tailP, Wc, b1, b2, phi: tau < 9.4 ? 0 : Math.min(4 * Math.PI, lin(tau, 9.4, 11, 0, 4 * Math.PI)) } };
}

// shaft-tip target that puts the jaw grip point at J (wrist straight)
export function tipFromJaw(R, J) {
  const d = sub(J, R); const l = nrm(d);
  return add(R, sc(d, Math.max(0, l - W.JAW) / l));
}

// point where the holder's jaws grip the needle (0 = needle driver, 1 = grasper)
export const holdPoint = (holder, c, a) => nPoint(c, a - (holder ? 15 : 160) * D);
