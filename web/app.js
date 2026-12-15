// ASKLEPIOS — Three.js digital twin of the CET-QUIR surgical robot.
// Renders whatever the controller reports: when connected to the QNX target the
// joint angles, tensions, timing and safety state come over the WebSocket from
// asklepios_rt; otherwise sim.js (a port of the same controller) runs in the page.
// World frame: mm, z up (CET-QUIR operating room). SPDX-License-Identifier: Apache-2.0
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { BrowserController, STATES, CMD, vec as V } from './sim.js';
import { shoulderOf, armParts, yawBack, BEAM_Z } from './armgeom.js';

const $ = (id) => document.getElementById(id);
const MM = 0.001;
const DEG = Math.PI / 180;
const params = new URLSearchParams(location.search);

// ---------------------------------------------------------------- renderer
const canvas = $('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setScissorTest(true);

const scene = new THREE.Scene();
const earthBg = new THREE.Color(0x0d1f2e);
scene.background = earthBg;
scene.fog = new THREE.Fog(0x0d1f2e, 6, 16);

const cam = new THREE.PerspectiveCamera(38, 1, 0.01, 60);
cam.up.set(0, 0, 1);
cam.position.set(-2.3, -2.6, 2.3);
const controls = new OrbitControls(cam, canvas);
controls.target.set(-0.15, -0.05, 1.12);
controls.enableDamping = true;
controls.update();

const endoCam = new THREE.PerspectiveCamera(70, 1.6, 0.002, 5);
endoCam.up.set(0, 0, 1);

scene.add(new THREE.HemisphereLight(0xdff6ff, 0x1a2224, 1.2));
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(1.5, -2, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 0.5, far: 9 });
scene.add(key);
const surgLight = new THREE.SpotLight(0xfff4e0, 30, 3, 0.35, 0.6);
surgLight.position.set(0, -0.2, 2.6);
surgLight.target.position.set(0, -0.2, 0.9);
scene.add(surgLight, surgLight.target);
const endoLight = new THREE.PointLight(0xffffff, 0.25, 0.25, 1.5);
scene.add(endoLight);

// ---------------------------------------------------------------- materials
const M = {
  floor: new THREE.MeshStandardMaterial({ color: 0x2a3e4c, roughness: 0.7, metalness: 0.1 }),
  white: new THREE.MeshStandardMaterial({ color: 0xe8eef0, roughness: 0.38, metalness: 0.05 }),
  alu: new THREE.MeshStandardMaterial({ color: 0xb7c3c8, roughness: 0.3, metalness: 0.8 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2b3236, roughness: 0.55, metalness: 0.3 }),
  teal: new THREE.MeshStandardMaterial({ color: 0x46e3a8, roughness: 0.35, metalness: 0.2, emissive: 0x0b3a2a }),
  steel: new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.18, metalness: 1.0 }),
  jaw: new THREE.MeshStandardMaterial({ color: 0x9aa5ab, roughness: 0.25, metalness: 1.0 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xd9a58c, roughness: 0.7 }),
  phantom: new THREE.MeshPhysicalMaterial({ color: 0xbfe7ff, roughness: 0.1, transmission: 0.0, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
  tissue: new THREE.MeshStandardMaterial({ color: 0xe07a7a, roughness: 0.55, emissive: 0x2a0606 }),
  sheet: new THREE.MeshStandardMaterial({ color: 0x2c8c7c, roughness: 0.9 }),
  drape: new THREE.MeshStandardMaterial({ color: 0x2f9a86, roughness: 0.95, side: THREE.DoubleSide }),
  thread: new THREE.LineBasicMaterial({ color: 0x5b7cff }),
  stitch: new THREE.MeshStandardMaterial({ color: 0x4a6bff, roughness: 0.4 }),
  screen: new THREE.MeshBasicMaterial({ color: 0x0f3b40 }),
};

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 24); // along Y
function box(w, d, h, mat, x, y, z, parent = scene) {
  const m = new THREE.Mesh(unitBox, mat);
  m.scale.set(w * MM, d * MM, h * MM); m.position.set(x * MM, y * MM, z * MM);
  m.castShadow = m.receiveShadow = true; parent.add(m); return m;
}
function cylZ(r, h, mat, x, y, z, parent = scene) {
  const m = new THREE.Mesh(unitCyl, mat);
  m.scale.set(r * MM, h * MM, r * MM); m.rotation.x = Math.PI / 2; m.position.set(x * MM, y * MM, z * MM);
  m.castShadow = true; parent.add(m); return m;
}
const tv = (a) => new THREE.Vector3(a[0] * MM, a[1] * MM, a[2] * MM);
// orient a unit box between points a and b (mm arrays); n = preferred thickness axis
function setBar(m, a, b, w, h, n) {
  const A = tv(a), B = tv(b);
  const x = B.clone().sub(A); const len = x.length(); x.normalize();
  const N = new THREE.Vector3(...n);
  const z = N.sub(x.clone().multiplyScalar(N.dot(x))).normalize();
  const y = new THREE.Vector3().crossVectors(z, x);
  m.matrixAutoUpdate = false;
  m.matrix.makeBasis(x, y, z).scale(new THREE.Vector3(len, w * MM, h * MM)).setPosition(A.add(B).multiplyScalar(0.5));
}
function setCyl(m, a, b, r) {
  const A = tv(a), B = tv(b);
  const d = B.clone().sub(A); const len = d.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  m.matrixAutoUpdate = false;
  m.matrix.compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(r * MM, len, r * MM));
}
const mesh = (geo, mat, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; parent.add(m); return m; };

// ---------------------------------------------------------------- operating room (CET-QUIR quir-quirofano)
const env = new THREE.Group(); scene.add(env);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(7, 6), M.floor);
floor.receiveShadow = true; env.add(floor);
const grid = new THREE.GridHelper(7, 14, 0x3a5566, 0x2f4756); grid.rotation.x = Math.PI / 2; grid.position.z = 0.001; env.add(grid);
// table + mannequin (patient along Y, head towards the cart at +Y)
box(600, 2000, 60, M.dark, 0, -300, 770, env);
box(160, 160, 700, M.alu, 0, -300, 390, env);
box(520, 700, 20, M.dark, 0, -300, 30, env);
box(640, 2040, 10, M.sheet, 0, -300, 805, env);
const torso = mesh(new THREE.CapsuleGeometry(0.17, 0.22, 8, 24), M.skin, env);
torso.scale.set(1, 1, 0.55); torso.position.set(0, 0.22, 0.86);
const pelvis = mesh(new THREE.CapsuleGeometry(0.16, 0.08, 8, 24), M.skin, env);
pelvis.scale.set(1, 1, 0.5); pelvis.position.set(0, -0.47, 0.85);
const head = mesh(new THREE.SphereGeometry(0.1, 24, 16), M.skin, env); head.position.set(0, 0.62, 0.89);
const legs = mesh(new THREE.CapsuleGeometry(0.12, 0.7, 8, 16), M.skin, env); legs.scale.set(1.5, 1, 0.6); legs.position.set(0, -1.02, 0.85);
// sterile drapes (surgical green) leaving the abdominal window open
box(700, 700, 8, M.drape, 0, 380, 975, env); box(700, 820, 8, M.drape, 0, -760, 935, env);
[-1, 1].forEach((sx) => box(8, 2000, 200, M.drape, sx * 335, -300, 880, env));
// OR walls with surgical-green wainscot
[[0, 3000, 7000, 20], [-3500, 0, 20, 6000], [3500, 0, 20, 6000]].forEach(([x, y, w, d]) => {
  box(w, d, 2800, new THREE.MeshStandardMaterial({ color: 0x1c3444, roughness: 0.9 }), x, y, 1400, env);
  box(w + 4, d + 4, 1100, new THREE.MeshStandardMaterial({ color: 0x1f5a52, roughness: 0.85 }), x, y, 550, env);
});
// transparent abdominal phantom (top at the trocar plane z = 1000)
const dome = mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), M.phantom, env);
dome.scale.set(0.2, 0.17, 0.19); dome.position.set(0, -0.15, 0.81); dome.castShadow = false;
// suture pad with incision at S = (0, -220, 910)
const pad = box(90, 70, 14, M.tissue, 0, -220, 903, env);
const incision = box(40, 1.2, 1, new THREE.MeshBasicMaterial({ color: 0x3a0000 }), 0, -220, 910.5, env);
// trocar cannulas
// patient-side cart (deck at +Y), column, boom and crossbeam
box(800, 800, 120, M.white, 0, 1400, 140, env);
box(700, 400, 600, M.white, 0, 1450, 500, env);
box(160, 160, 1880, M.white, 0, 1400, 940, env);
box(20, 400, 6, M.teal, 0, 1251, 520, env);
// surgeon console 2.5 m away (x = -2800), facing +X
const consoleG = new THREE.Group(); consoleG.position.set(-2.8, -0.15, 0); env.add(consoleG);
box(700, 900, 700, M.white, 0, 0, 350, consoleG);
box(420, 520, 380, M.white, 60, 0, 1150, consoleG);
box(30, 300, 140, M.screen, 275, 0, 1200, consoleG);
box(260, 760, 40, M.dark, 300, 0, 745, consoleG);
const masters = [0, 1].map((h) => { const s = mesh(new THREE.SphereGeometry(0.022, 20, 12), M.teal, consoleG); s.userData.base = [430, h === 0 ? -170 : 170, 900]; return s; });
box(200, 600, 40, M.dark, 380, 0, 30, consoleG);

// stars for the lunar hospital program
const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 3000 }, () => (Math.random() - 0.5) * 40), 3)),
  new THREE.PointsMaterial({ color: 0xffffff, size: 0.03 }));
stars.visible = false; scene.add(stars);
const lunarDome = mesh(new THREE.SphereGeometry(5.2, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f969a, roughness: 1, side: THREE.BackSide, transparent: true, opacity: 0.25 }));
lunarDome.rotation.x = Math.PI / 2; lunarDome.visible = false;

// ---------------------------------------------------------------- arms (geometry shared with the collision checker)
let GEO = null;
const arms = [];
const cartG = new THREE.Group(); scene.add(cartG);
function buildArms(geo) {
  arms.forEach((a) => a.g.removeFromParent()); arms.length = 0;
  cartG.clear();
  const Ps = geo.trocars.map((tr, i) => shoulderOf(tr, i));
  const beamY = Ps.reduce((s, p, i) => s + yawBack(p, geo.trocars[i].R)[1], 0) / 3;
  // boom from the cart column over the patient, crossbeam carrying the three hangers
  box(140, 1400 - beamY + 70, 110, M.white, 0, (1400 + beamY) / 2, BEAM_Z + 55, cartG);
  box(1500, 140, 110, M.white, 0, beamY, BEAM_Z + 55, cartG);
  geo.trocars.forEach((tr, i) => {
    const g = new THREE.Group(); scene.add(g);
    const P = Ps[i];
    const meshes = {};
    for (const part of armParts(tr, P, [0, 0, 0, 100, 0, 0, 0, 0], i).parts) {
      const mat = { yawMotor: M.dark, pitchMotor: M.dark, rail: M.alu, link1: M.alu, link2: M.alu, shaft: M.steel, cannula: M.dark, housing: i === 1 ? M.dark : M.white }[part.id] || M.white;
      meshes[part.id] = mesh(part.kind === 'cyl' ? unitCyl : unitBox, mat, g);
    }
    meshes.stripe = mesh(unitBox, M.teal, g);
    const wrist = new THREE.Group(); g.add(wrist);
    const tool = { wrist };
    if (i !== 1) {
      const link = new THREE.Mesh(new THREE.CylinderGeometry(4 * MM, 4 * MM, 9 * MM, 16), M.jaw); link.position.y = 4.5 * MM; wrist.add(link);
      const w2 = new THREE.Group(); w2.position.y = 9 * MM; wrist.add(w2);
      const link2 = new THREE.Mesh(new THREE.CylinderGeometry(3.5 * MM, 3.5 * MM, 9 * MM, 16), M.jaw); link2.position.y = 4.5 * MM; w2.add(link2);
      const jawGeo = new THREE.BoxGeometry(2.2 * MM, 12 * MM, 1.6 * MM); jawGeo.translate(0, 6 * MM, 0);
      const jaws = [0, 1].map(() => { const j = new THREE.Group(); j.position.y = 9 * MM; w2.add(j); j.add(new THREE.Mesh(jawGeo, M.jaw)); return j; });
      Object.assign(tool, { w2, jaws });
      if (i === 0) {
        const needle = new THREE.Mesh(new THREE.TorusGeometry(6 * MM, 0.45 * MM, 8, 32, Math.PI * 1.1), M.steel);
        needle.position.set(0, 11 * MM, 0); needle.rotation.set(0, Math.PI / 2, 0); w2.add(needle); tool.needle = needle;
      }
    } else {
      [-2.25, 2.25].forEach((dx) => { const l = new THREE.Mesh(new THREE.CircleGeometry(1.6 * MM, 16), new THREE.MeshBasicMaterial({ color: 0x113355 })); l.position.set(dx * MM, 0.2 * MM, 0); l.rotation.x = -Math.PI / 2; wrist.add(l); });
    }
    arms.push({ i, g, tr, P, meshes, tool });
  });
}
function poseArm(arm, q) {
  const { tr, P, meshes, tool, i } = arm;
  const { parts, tip, u, n } = armParts(tr, P, q, i);
  for (const p of parts) {
    if (p.kind === 'cyl') setCyl(meshes[p.id], p.a, p.b, p.r);
    else setBar(meshes[p.id], p.a, p.b, p.w, p.h, p.n);
  }
  const h = parts.find((p) => p.id === 'housing');
  setBar(meshes.stripe, V.add(h.a, V.sc(n, 25)), V.add(h.b, V.sc(n, 25)), 57, 4, n);
  const U = tv(u).normalize(); const qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), U);
  const roll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), q[4]);
  tool.wrist.position.copy(tv(tip)); tool.wrist.quaternion.copy(qa).multiply(roll);
  if (tool.w2) {
    tool.wrist.rotateZ(q[5]); tool.w2.rotation.set(q[6], 0, 0);
    tool.jaws[0].rotation.z = q[7] / 2; tool.jaws[1].rotation.z = -q[7] / 2;
    if (tool.needle) tool.needle.visible = q[7] < 12 * DEG;
  }
  return { tip, u };
}

// ---------------------------------------------------------------- suture visuals
const trailN = 900, trailPos = new Float32Array(trailN * 3);
const trail = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(trailPos, 3)), M.thread);
trail.frustumCulled = false; scene.add(trail);
let trailCount = 0;
const stitches = [];
let stitchCount = 0, wasClosed = false;
function addStitch() {
  const k = stitchCount++ % 8;
  const s = new THREE.Mesh(new THREE.TorusGeometry(3.2 * MM, 0.5 * MM, 8, 24, Math.PI), M.stitch);
  s.position.set((-14 + k * 4) * MM, -220 * MM, 910.5 * MM); s.rotation.set(0, Math.PI / 2, 0);
  scene.add(s); stitches.push(s);
  if (stitches.length > 8) stitches.shift().removeFromParent();
  $('k_stitch').textContent = stitchCount;
}

// ---------------------------------------------------------------- data source
let src = null, live = false, ws = null, state = null, cfg = null;
const sim = new BrowserController();
function useConfig(c) {
  cfg = c; GEO = { site: c.site, trocars: c.trocars };
  buildArms(GEO);
  $('osinfo').textContent = `${c.platform} · ${c.os} · ${c.machine}`;
}
function setLive(on) {
  live = on;
  $('conn').textContent = on ? 'LIVE · QNX CONTROLLER' : 'BROWSER SIMULATION';
  $('conn').className = 'badge ' + (on ? 'live' : 'sim');
  if (cfg && on && !/QNX/i.test(cfg.platform)) $('conn').textContent = 'LIVE · ' + cfg.platform.toUpperCase();
  $('loopsrc').textContent = on ? (cfg && /QNX/i.test(cfg.platform) ? 'QNX · 1 kHz · SCHED_FIFO 50' : cfg.platform + ' · 1 kHz') : 'browser loop · not real-time';
  $('histhint').textContent = on ? 'Histogram of the tick-to-tick period, measured on the target with ClockCycles().'
    : 'No controller connected: the same control law runs in this page. Connect a QNX target to see real-time timing.';
  if (!on) useConfig(sim.config());
}
function connect(url) {
  if (ws) { ws.onclose = null; ws.close(); }
  try { ws = new WebSocket(url); } catch { setLive(false); return; }
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.type === 'config') { useConfig(m); setLive(true); } else state = m; };
  ws.onclose = () => { if (live) setLive(false); ws = null; };
  ws.onerror = () => {};
}
function send(cmd, arg = 0) { if (live && ws) ws.send(`cmd ${cmd} ${arg}`); else sim.command(cmd, arg); }
setLive(false);
const guess = params.get('ws') || (location.protocol === 'http:' && location.port && !['5500', '5173'].includes(location.port) ? `ws://${location.host}/` : null);
if (guess) { $('wsurl').value = guess; connect(guess); }
$('cfgbtn').onclick = () => $('cfg').classList.toggle('open');
$('connect').onclick = () => { const u = $('wsurl').value.trim() || 'ws://localhost:8080/'; $('wsurl').value = u; connect(u); };

// ---------------------------------------------------------------- UI
const stList = $('states');
STATES.forEach((s) => { const li = document.createElement('li'); li.textContent = s.replace('_', ' '); li.dataset.s = s; li.className = s; stList.appendChild(li); });
const tBody = $('joints').querySelector('tbody');
['R hand', 'Camera', 'L hand'].forEach((n) => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${n}</td>` + '<td></td>'.repeat(5); tBody.appendChild(tr); });
const tEl = $('tendons');
const tBars = [];
for (let i = 0; i < 8; i++) { if (i === 4) { const g = document.createElement('div'); g.className = 'gap'; tEl.appendChild(g); } const d = document.createElement('div'); d.innerHTML = '<span></span><i></i>'; tEl.appendChild(d); tBars.push(d); }
const progHints = {
  1: 'Suture gesture from the CET-QUIR console: the needle driver (right hand) draws the needle arc while the grasper (left) holds tissue. 3:1 scaling about each trocar\'s remote centre of motion.',
  2: 'CET-QUIR in the ASAC lunar hospital: the same suture tele-operated from Earth through a 2.6 s one-way link. The controller runs a delay line and a supervised 20 mm/s tip limit.',
  0: 'Instruments hold position; the loop, watchdog and supervisor keep running.',
};
document.querySelectorAll('#programs button').forEach((b) => b.onclick = () => send(CMD.PROGRAM, +b.dataset.p));
document.querySelectorAll('.faults button').forEach((b) => b.onclick = () => send(CMD.FAULT, +b.dataset.f));
$('power').onclick = () => send(CMD.POWER);
$('estop').onclick = () => send(CMD.ESTOP);
$('reset').onclick = () => { send(CMD.CLEAR); send(CMD.RESET); };
$('presence').onclick = () => send(CMD.PRESENCE, state && state.presence ? 0 : 1);
$('clutch').onclick = () => send(CMD.CLUTCH, state && state.clutch ? 0 : 1);
addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); send(CMD.ESTOP); } });

const periodTrace = [];
const hc = $('hist').getContext('2d');
function drawHist(s) {
  const W = hc.canvas.width, H = hc.canvas.height;
  hc.clearRect(0, 0, W, H);
  hc.font = '18px ui-monospace, Menlo, monospace';
  if (s.loop.hist) {
    const h = s.loop.hist, mx = Math.max(1, ...h);
    const bw = W / h.length;
    h.forEach((c, i) => {
      const v = c ? Math.max(2, (Math.log10(c + 1) / Math.log10(mx + 1)) * (H - 26)) : 0;
      hc.fillStyle = i === 20 ? '#46e3a8' : (i < 16 || i > 24 ? '#ff5a6e' : '#2f9e7a');
      hc.fillRect(i * bw + 1, H - 20 - v, bw - 2, v);
    });
    hc.fillStyle = '#8aa2b8';
    hc.fillText('500 µs', 4, H - 2); hc.fillText('1000', W / 2 - 22, H - 2); hc.fillText('1500 µs', W - 76, H - 2);
    hc.fillText('log count', 4, 18);
  } else {
    periodTrace.push(s.loop.last); if (periodTrace.length > 240) periodTrace.shift();
    const mx = Math.max(2000, ...periodTrace);
    hc.strokeStyle = '#ffc857'; hc.lineWidth = 2; hc.beginPath();
    periodTrace.forEach((p, i) => { const x = (i / 240) * W, y = H - 20 - (p / mx) * (H - 30); i ? hc.lineTo(x, y) : hc.moveTo(x, y); });
    hc.stroke();
    hc.fillStyle = '#8aa2b8'; hc.fillText('browser frame-step period (µs) — not deterministic', 4, 18);
  }
}

// sweeping monitor traces (like a patient monitor)
class Wave {
  constructor(id, color, lo, hi) { this.c = $(id).getContext('2d'); this.color = color; this.lo = lo; this.hi = hi; this.n = 140; this.buf = new Array(this.n).fill(null); this.i = 0; }
  push(v) { this.buf[this.i] = v; this.i = (this.i + 1) % this.n; }
  draw() {
    const { c } = this, W = c.canvas.width, H = c.canvas.height;
    c.clearRect(0, 0, W, H);
    c.strokeStyle = 'rgba(130,180,230,.08)'; c.lineWidth = 1;
    for (let y = 0; y <= 4; y++) { c.beginPath(); c.moveTo(0, (y * H) / 4); c.lineTo(W, (y * H) / 4); c.stroke(); }
    c.strokeStyle = this.color; c.lineWidth = 2.4; c.shadowColor = this.color; c.shadowBlur = 8; c.beginPath();
    let pen = false;
    for (let k = 0; k < this.n; k++) {
      const v = this.buf[k]; const x = (k / (this.n - 1)) * W;
      if (v == null || k === this.i) { pen = false; continue; }
      const y = H - 4 - ((Math.min(this.hi, Math.max(this.lo, v)) - this.lo) / (this.hi - this.lo)) * (H - 8);
      pen ? c.lineTo(x, y) : c.moveTo(x, y); pen = true;
    }
    c.stroke(); c.shadowBlur = 0;
    const xs = (this.i / (this.n - 1)) * W; c.fillStyle = 'rgba(3,10,18,.95)'; c.fillRect(xs, 0, 10, H);
  }
}
const waves = { loop: new Wave('w_loop', '#46e3a8', 700, 1300), ipc: new Wave('w_ipc', '#4fd1ff', 0, 40), speed: new Wave('w_speed', '#ffc857', 0, 60) };
const fmt = (x, d = 1) => (x == null || isNaN(x) ? '—' : x.toFixed(d));
let uiTick = 0;
function updateUI(s) {
  stList.querySelectorAll('li').forEach((li) => li.classList.toggle('on', li.dataset.s === s.state));
  $('p_state').textContent = s.state.replace('_', ' ');
  $('p_state').parentElement.className = 'statebox ' + s.state;
  $('p_proc').textContent = ['Hold position', 'Laparoscopic suture', 'Lunar tele-suture (2.6 s)'][s.program] || '—';
  const el = Math.floor(s.t); $('p_elapsed').textContent = `${String(Math.floor(el / 60)).padStart(2, '0')}:${String(el % 60).padStart(2, '0')}`;
  waves.loop.push(s.loop.last); waves.ipc.push(live ? s.ipc.joints : 0); waves.speed.push(s.tip_speed);
  $('reason').textContent = s.reason;
  $('presence').classList.toggle('on', !!s.presence);
  $('clutch').classList.toggle('on', !!s.clutch);
  document.querySelectorAll('.faults button').forEach((b) => b.classList.toggle('on', !!(s.faults & +b.dataset.f)));
  document.querySelectorAll('#programs button').forEach((b) => b.classList.toggle('on', +b.dataset.p === s.program));
  $('proghint').textContent = progHints[s.program] || '';
  $('novideo').style.display = s.faults & 8 ? 'flex' : 'none';
  if (uiTick++ % 3) return;
  $('k_period').textContent = fmt(s.loop.last);
  $('k_jitter').textContent = fmt(s.loop.jitter, 2);
  $('k_max').textContent = fmt(s.loop.max);
  $('k_over').textContent = s.loop.overruns ?? 0;
  $('k_ipcj').textContent = live ? fmt(s.ipc.joints, 1) : 'n/a';
  $('k_ipcs').textContent = live ? fmt(s.ipc.supervisor, 1) : 'n/a';
  $('k_react').textContent = s.reaction.ms ? fmt(s.reaction.ms, 2) : '—';
  $('reactcause').textContent = s.reaction.cause ? `Last cut: ${s.reaction.cause}` : 'Watchdog: 20 ms console heartbeat timeout.';
  $('k_speed').textContent = fmt(s.tip_speed, 1);
  $('k_t').textContent = fmt(s.t, 1);
  s.tension.flat().forEach((t, i) => { const d = tBars[i]; d.querySelector('i').style.height = `${(t / 15) * 100}%`; d.querySelector('i').classList.toggle('low', t < 1); d.querySelector('span').textContent = t.toFixed(1); });
  s.q.forEach((q, a) => { const c = tBody.children[a].children; [q[1] / DEG, q[2] / DEG, q[3], q[4] / DEG, q[7] / DEG].forEach((v, k) => { c[k + 1].textContent = a === 1 && k > 2 ? '—' : v.toFixed(1); }); });
  drawHist(s);
  waves.loop.draw(); waves.ipc.draw(); waves.speed.draw();
  const lunar = s.program === 2;
  stars.visible = lunar; lunarDome.visible = lunar;
  scene.background = lunar ? new THREE.Color(0x020306) : earthBg;
  scene.fog.color.set(lunar ? 0x020306 : 0x0d1f2e);
  M.floor.color.set(lunar ? 0x4b4f52 : 0x2a3e4c);
}

// ---------------------------------------------------------------- caption API (used by the video recorder)
window.asklepios = {
  send, CMD, caption(t) { const c = $('caption'); c.textContent = t || ''; c.classList.toggle('show', !!t); },
  view(p, t, dur = 1.5) { camAnim = { from: cam.position.clone(), to: new THREE.Vector3(...p), tf: controls.target.clone(), tt: new THREE.Vector3(...t), t0: performance.now(), dur: dur * 1000 }; },
  state: () => state, live: () => live,
};
let camAnim = null;

// ---------------------------------------------------------------- loop
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

function frame() {
  requestAnimationFrame(frame);
  if (!live) { sim.advance(params.get('auto') !== '0'); state = sim.snapshot(); }
  if (camAnim) {
    const k = Math.min(1, (performance.now() - camAnim.t0) / camAnim.dur), e = k * k * (3 - 2 * k);
    cam.position.lerpVectors(camAnim.from, camAnim.to, e); controls.target.lerpVectors(camAnim.tf, camAnim.tt, e);
    if (k >= 1) camAnim = null;
  }
  controls.update();
  let endo = null;
  if (state && arms.length) {
    const poses = arms.map((a) => poseArm(a, state.q[a.i]));
    endo = poses[1];
    // masters at the console move unscaled (3x the instrument motion)
    masters.forEach((m, h) => { const b = m.userData.base, g = state.master[h]; m.position.set((b[0] + g[1]) * MM, (b[1] - g[0]) * MM, (b[2] + g[2]) * MM); });
    // thread trail from the needle driver
    const t = poses[0].tip;
    trailPos.copyWithin(0, 3); trailPos.set([t[0] * MM, t[1] * MM, t[2] * MM], (trailN - 1) * 3);
    if (trailCount < trailN) { for (let i = 0; i < trailN - 1 - trailCount; i++) trailPos.set([t[0] * MM, t[1] * MM, t[2] * MM], i * 3); trailCount = trailN; }
    trail.geometry.attributes.position.needsUpdate = true;
    const closed = state.q[0][7] < 8 * DEG;
    if (wasClosed && !closed && state.state === 'TELEOP') addStitch();
    wasClosed = closed;
    updateUI(state);
  }
  const W = innerWidth, H = innerHeight;
  renderer.setViewport(0, 0, W, H); renderer.setScissor(0, 0, W, H); renderer.render(scene, cam);
  // endoscope view: from the camera-arm tip along its shaft
  const ee = $('endo').getBoundingClientRect();
  if (endo && !(state.faults & 8)) {
    const p = tv(endo.tip), d = tv(endo.u).normalize();
    endoCam.position.copy(p); endoCam.lookAt(p.clone().add(d)); endoCam.aspect = ee.width / ee.height; endoCam.updateProjectionMatrix();
    endoLight.position.copy(p);
    const fogSave = scene.fog; scene.fog = null;
    renderer.setViewport(ee.left, H - ee.bottom, ee.width, ee.height); renderer.setScissor(ee.left, H - ee.bottom, ee.width, ee.height);
    renderer.render(scene, endoCam); scene.fog = fogSave;
  }
}
frame();
