// ASKLEPIOS — in-browser port of the controller (controller/src/*.c).
// Used ONLY when no QNX target is connected (e.g. the GitHub Pages demo), so the
// twin can still be explored. Same geometry, gestures, filter, IK, speed limit
// and safety state machine as the C code; timing numbers in this mode come from
// the browser's (non real-time) event loop and are labelled as such.
// SPDX-License-Identifier: Apache-2.0
import { woundTask, tipFromJaw, W as WOUND } from './wound.js';

const DEG = Math.PI / 180;
const T_GESTURE = 8, T_CLUTCH = 1.5;
export const STATES = ['INIT', 'SELFTEST', 'STANDBY', 'READY', 'TELEOP', 'PAUSE', 'SAFE_STOP'];
export const F = { HEARTBEAT: 1, ENCODER: 2, TENDON: 4, VIDEO: 8, STRESS: 16 };
export const CMD = { POWER: 1, PRESENCE: 2, CLUTCH: 3, ESTOP: 4, RESET: 5, FAULT: 6, CLEAR: 7, PROGRAM: 8 };

const v = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  sc: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
};
v.norm = (a) => Math.sqrt(v.dot(a, a));
v.unit = (a) => v.sc(a, 1 / (v.norm(a) || 1));
export const vec = v;

export function geometry() {
  const site = [0, -220, 910];
  const tx = [-100, 0, 100], off = [-30, 0, 30];
  const trocars = tx.map((x, i) => {
    const R = [x, -150, 1000];
    const z = v.unit(v.sub(R, v.add(site, [off[i], 0, 0])));
    const y = v.unit(v.cross(z, [1, 0, 0]));
    const xx = v.cross(y, z);
    return { R, x: xx, y, z };
  });
  return { site, trocars };
}

export function shaftDir(tr, a, b) {
  const dx = -Math.cos(a) * Math.sin(b), dy = Math.sin(a), dz = -Math.cos(a) * Math.cos(b);
  return v.add(v.add(v.sc(tr.x, dx), v.sc(tr.y, dy)), v.sc(tr.z, dz));
}

function ik(tr, p, q) {
  const d0 = v.sub(p, tr.R); const ins = v.norm(d0); const d = v.sc(d0, 1 / Math.max(ins, 1e-9));
  const dx = v.dot(d, tr.x), dy = v.dot(d, tr.y), dz = v.dot(d, tr.z);
  q[1] = Math.max(-15 * DEG, Math.min(15 * DEG, Math.asin(Math.max(-1, Math.min(1, dy)))));
  q[2] = Math.max(-15 * DEG, Math.min(15 * DEG, Math.atan2(-dx, -dz)));
  q[3] = Math.max(0, Math.min(250, ins));
}
export function fk(tr, q) { return v.add(tr.R, v.sc(shaftDir(tr, q[1], q[2]), q[3])); }

const smooth = (u) => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
const ramp = (t, t0, t1, a, b) => a + (b - a) * smooth((t - t0) / (t1 - t0));
// gestoSutura() of the original CET-QUIR console, unchanged
export function sutureGesture(right, t) {
  const tt = ((t % T_GESTURE) + T_GESTURE) % T_GESTURE;
  const t0 = T_CLUTCH, t1 = T_GESTURE - 1.5;
  const p = tt <= t0 || tt >= t1 ? 0 : (2 * Math.PI * (tt - t0)) / (t1 - t0);
  const s = Math.sin(p), c1 = (1 - Math.cos(p)) / 2;
  if (right) return [18 * s, -16 * c1, -24 * c1, 50 * s, -12 * c1, 8 * s, tt < 2.2 ? ramp(tt, 1.5, 2.2, 18, 4) : ramp(tt, 6.3, 7, 4, 18)];
  return [-8 * s, 8 * c1, 12 * s, -25 * s, 6 * s, -6 * c1, tt < 2 ? ramp(tt, 1.5, 2, 18, 5) : ramp(tt, 7, 7.6, 5, 18)];
}

class Biquad {
  constructor(fc, fs) {
    const K = Math.tan(Math.PI * fc / fs), r2 = Math.SQRT2, n = 1 / (1 + r2 * K + K * K);
    this.b0 = K * K * n; this.b1 = 2 * this.b0; this.b2 = this.b0;
    this.a1 = 2 * (K * K - 1) * n; this.a2 = (1 - r2 * K + K * K) * n; this.p = false;
  }
  step(x) {
    if (!this.p) { this.x1 = this.x2 = this.y1 = this.y2 = x; this.p = true; }
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y;
  }
}

export class BrowserController {
  constructor() {
    this.geo = geometry();
    this.state = 0; this.reason = 'power-on'; this.since = 0; this.t = 0;
    this.presence = 1; this.clutch = 1; this.faults = 0; this.program = 3; this.estop = false;
    this.filt = [0, 1].map(() => Array.from({ length: 7 }, () => new Biquad(6, 1000)));
    this.off = [-30, 0, 30];
    this.tgt = this.geo.trocars.map((_, a) => a === 1 ? v.add(this.geo.site, [0, 0, 45]) : v.add(this.geo.site, [this.off[a], 0, 0]));
    this.qc = [0, 1, 2].map(() => new Array(8).fill(0));
    this.tgt.forEach((p, a) => { ik(this.geo.trocars[a], p, this.qc[a]); this.qc[a][7] = 18 * DEG; });
    this.q = this.qc.map((r) => r.slice());
    this.tProg = 0; this.tick = 0; this.lastHb = 0; this.delay = []; this.hist = new Array(40).fill(0);
    this.reaction = { ms: 0, cause: '' }; this.master = [[0, 0, 0, 18], [0, 0, 0, 18]];
    this.tension = [[4, 4, 4, 4], [4, 4, 4, 4]]; this.tipSpeed = 0; this.period = { last: 1000, min: 0, max: 0, jit: 0 }; this.jv = 0;
    this.lastWall = performance.now();
  }
  config() {
    return { type: 'config', name: 'ASKLEPIOS', platform: 'browser-simulation', os: 'Web browser (not real-time)', machine: navigator.platform, site: this.geo.site, trocars: this.geo.trocars };
  }
  set(st, why) { if (st !== this.state) { this.state = st; this.reason = why; this.since = this.t; } }
  safeStop(why, tFault) { if (this.state === 6) return; this.set(6, why); this.reaction = { ms: (this.t - tFault) * 1000, cause: why }; }
  command(cmd, arg) {
    switch (cmd) {
      case CMD.POWER: if (this.state === 2 && !this.estop) this.set(3, 'power on, brakes released'); break;
      case CMD.PRESENCE: this.presence = arg ? 1 : 0; break;
      case CMD.CLUTCH: this.clutch = arg ? 1 : 0; break;
      case CMD.ESTOP: this.estop = true; this.safeStop('EMERGENCY STOP pressed', this.t); break;
      case CMD.RESET: if (this.state === 6) { this.estop = false; this.faults &= F.STRESS; this.set(2, 'manual re-arm'); } break;
      case CMD.FAULT: this.faults ^= arg; break;
      case CMD.CLEAR: this.faults = 0; break;
      case CMD.PROGRAM: this.program = arg; this.lastProg = -1; break;   // (re)start the program
    }
  }
  // advance wall-clock time in 1 ms ticks
  advance(auto) {
    const now = performance.now();
    let dtw = Math.min(100, now - this.lastWall); this.lastWall = now;
    const n = Math.round(dtw);
    for (let i = 0; i < n; i++) this.step(auto);
    // browser timing (rAF), honestly reported
    const per = dtw * 1000 / Math.max(1, n);
    this.period.last = per;
    if (this.tick > 2000) { this.period.min = this.period.min ? Math.min(this.period.min, per) : per; this.period.max = Math.max(this.period.max, per); }
    this.jv = 0.95 * this.jv + 0.05 * (dtw * 1000 - n * 1000) ** 2; this.period.jit = Math.sqrt(this.jv);
  }
  step(auto) {
    const dt = 0.001; this.t += dt; this.tick++;
    const since = (this.t - this.since) * 1000;
    if (this.tick % 5 === 0) {
      if (this.state === 0) this.set(1, 'cross-check of cut channels, encoders, brakes');
      else if (this.state === 1 && since > 800) this.set(2, 'self-test passed');
      else if (this.state === 2 && auto && since > 600 && !this.estop) this.set(3, 'power on (auto)');
      if ((this.state >= 3 && this.state <= 5) && this.lastHb && (this.t - this.lastHb) * 1000 > 20) this.safeStop('console heartbeat timeout (20 ms)', this.lastHb);
    }
    const teleop = this.state === 4;
    if (this.program !== this.lastProg) { this.tProg = 0; this.lastProg = this.program; this.delay = []; }
    if (teleop) this.tProg += dt;
    let g;
    if (this.program === 3) {
      // wound closure: jaw targets -> console (master) coordinates, so the same filter/scaling path is used
      const w = woundTask(this.tProg);
      g = [w.drv, w.grs].map((j, h) => { const b = v.add(this.geo.site, [this.off[h === 0 ? 0 : 2], 0, 0]); const d = v.sub(j.J, b); return [-3 * d[0], -3 * d[1], 3 * d[2], 0, 0, 0, j.grip]; });
    } else g = [0, 1].map((h) => this.program === 0 ? [0, 0, 0, 0, 0, 0, 18] : sutureGesture(h === 0, this.tProg));
    if (this.program === 2) { this.delay.push(g); g = this.delay.length > 2600 ? this.delay.shift() : [[0, 0, 0, 0, 0, 0, 18], [0, 0, 0, 0, 0, 0, 18]]; }
    const vmax = (this.program === 2 ? 20 : 50) * dt; let vt = 0;
    for (let h = 0; h < 2; h++) {
      const a = h === 0 ? 0 : 2, gv = g[h].map((x, k) => this.filt[h][k].step(x));
      let want = v.add(v.add(this.geo.site, [this.off[a], 0, 0]), [-gv[0] / 3, -gv[1] / 3, gv[2] / 3]);
      if (this.program === 3) want = tipFromJaw(this.geo.trocars[a].R, want);   // jaws, not the wrist base, on the target
      if (teleop) { let d = v.sub(want, this.tgt[a]); const nn = v.norm(d); if (nn > vmax) d = v.sc(d, vmax / nn); this.tgt[a] = v.add(this.tgt[a], d); vt = Math.max(vt, Math.min(nn, vmax) / dt); }
      ik(this.geo.trocars[a], this.tgt[a], this.qc[a]);
      if (teleop) { this.qc[a][4] = gv[3] * DEG; this.qc[a][5] = Math.max(-80, Math.min(80, gv[4])) * DEG; this.qc[a][6] = Math.max(-80, Math.min(80, gv[5])) * DEG; this.qc[a][7] = Math.max(0, Math.min(60, gv[6])) * DEG; }
      this.master[h] = [gv[0], gv[1], gv[2], gv[6]];
    }
    if (this.program === 3) {   // endoscope fixed on the wound, 50 mm away
      ik(this.geo.trocars[1], WOUND.CAM_AIM, this.qc[1]); this.qc[1][3] = Math.max(0, this.qc[1][3] - WOUND.CAM_STANDOFF);
    } else {
      const mid = v.sc(v.add(this.tgt[0], this.tgt[2]), 0.5); mid[0] += this.program ? 8 * Math.sin(2 * Math.PI * this.tProg / T_GESTURE) : 0;
      ik(this.geo.trocars[1], mid, this.qc[1]); this.qc[1][3] = Math.max(0, this.qc[1][3] - 45);
    }
    const al = 1 - Math.exp(-2 * Math.PI * 10 * dt);
    if (teleop) for (let a = 0; a < 3; a++) for (let j = 0; j < 8; j++) this.q[a][j] += al * (this.qc[a][j] - this.q[a][j]);
    for (let i = 0; i < 2; i++) {
      const a = i === 0 ? 0 : 2, wp = this.q[a][5], wy = this.q[a][6], gr = this.q[a][7], gl = 2.5 * (1 - Math.min(1, gr / 0.35));
      this.tension[i] = [4 + 9.625 * Math.max(0, wp) + gl, 4 + 9.625 * Math.max(0, -wp) + gl, 4 + 9.625 * Math.max(0, wy), 4 + 9.625 * Math.max(0, -wy)].map((x) => Math.min(15, x));
    }
    if (this.faults & F.TENDON) this.tension[0][1] = 0.3;
    this.tipSpeed = vt;
    if (!(this.faults & F.HEARTBEAT)) {
      this.lastHb = this.t;
      if (this.state !== 6) {
        if (this.faults & F.ENCODER) this.safeStop('dual-encoder mismatch', this.t);
        else if (this.tension.flat().some((x) => x < 1)) this.safeStop('tendon break (<1 N)', this.t);
        else if (this.state === 4 || this.state === 5) {
          if (!this.presence) this.set(5, 'surgeon presence lost');
          else if (this.faults & F.VIDEO) this.set(5, 'endoscope video lost');
          else if (!this.clutch) this.set(5, 'clutch released');
          else if (this.state === 5) this.set(4, 'presence + clutch');
        } else if (this.state === 3 && this.presence && this.clutch && !(this.faults & F.VIDEO)) this.set(4, 'presence + clutch');
      }
    }
  }
  snapshot() {
    const tips = this.geo.trocars.map((tr, a) => fk(tr, this.q[a]));
    return {
      type: 'state', t: this.t, tprog: this.tProg, state: STATES[this.state], reason: this.reason, faults: this.faults, presence: this.presence, clutch: this.clutch, program: this.program,
      q: this.q.map((r) => r.slice()), tip: tips, master: this.master, tension: this.tension, tip_speed: this.tipSpeed,
      loop: { last: this.period.last, min: this.period.min, max: this.period.max, jitter: this.period.jit, ticks: this.tick, overruns: 0, work: 0, hist: null },
      ipc: { joints: 0, supervisor: 0, hb_seq: this.tick }, reaction: this.reaction,
    };
  }
}
