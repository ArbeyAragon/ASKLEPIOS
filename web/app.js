// ASKLEPIOS — Three.js digital twin of the CET-QUIR surgical robot.
// Renders whatever the controller reports: when connected to the QNX target the
// joint angles, tensions, timing and safety state come over the WebSocket from
// asklepios_rt; otherwise sim.js (a port of the same controller) runs in the page.
// World frame: mm, z up (CET-QUIR operating room). SPDX-License-Identifier: Apache-2.0
import * as THREE from 'three';
import { OrbitControls } from './vendor/OrbitControls.js';
import { BrowserController, STATES, CMD, vec as V } from './sim.js';
import { shoulderOf, armParts, yawBack, BEAM_Z } from './armgeom.js';
import { woundTask, W as WOUND, STEPS, nPoint, tailEnd, knotPoint, needleCentre, holdPoint } from './wound.js';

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
// suture-training skin pad (program 3): skin over a fat layer, with an open wound along x
const skinPad = new THREE.Group(); env.add(skinPad);
box(72, 56, 9, new THREE.MeshStandardMaterial({ color: 0xf2d27a, roughness: 0.8 }), 0, -220, 901.5, skinPad);
box(72, 56, 3, new THREE.MeshStandardMaterial({ color: 0xc98a6c, roughness: 0.75 }), 0, -220, 908.5, skinPad);
const woundN = 64, woundHalf = 9;
const mkStrip = (color, z) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((woundN + 1) * 2 * 3), 3));
  const idx = []; for (let i = 0; i < woundN; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.userData.z = z; m.frustumCulled = false; skinPad.add(m); return m;
};
const woundEdge = mkStrip(0xb0303c, 910.05), woundGap = mkStrip(0x3a0006, 910.1);
function setWound(closed) {
  for (const [m, wmul] of [[woundEdge, 1.9], [woundGap, 1]]) {
    const pos = m.geometry.attributes.position.array;
    for (let i = 0; i <= woundN; i++) {
      const x = -woundHalf + (2 * woundHalf * i) / woundN;
      let w = 2.6 * Math.sqrt(Math.max(0, 1 - (x / woundHalf) ** 2));
      WOUND.XS.forEach((xs, k) => { w *= 1 - 0.88 * closed[k] * Math.exp(-(((x - xs) / 2.4) ** 2)); });
      w = Math.max(w * wmul, wmul > 1 ? 0.35 : 0.12);
      pos.set([x * MM, (-220 - w / 2) * MM, m.userData.z * MM, x * MM, (-220 + w / 2) * MM, m.userData.z * MM], i * 6);
    }
    m.geometry.attributes.position.needsUpdate = true; m.geometry.computeVertexNormals();
  }
}
setWound([0, 0, 0]);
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
// the surgeon, seated, looking into the stereo viewer, hands on the masters
const scrubs = new THREE.MeshStandardMaterial({ color: 0x2f6fa0, roughness: 0.85 });
const surgeon = new THREE.Group(); consoleG.add(surgeon);
box(420, 420, 60, M.dark, 760, 0, 470, surgeon);                       // seat
box(60, 420, 420, M.dark, 960, 0, 700, surgeon);                       // backrest
const sTorso = mesh(new THREE.CapsuleGeometry(0.15, 0.32, 8, 16), scrubs, surgeon); sTorso.position.set(0.78, 0, 0.86);
sTorso.rotation.order = 'YXZ'; sTorso.rotation.x = Math.PI / 2; sTorso.rotation.y = -0.45;   // upright, leaning into the viewer
const sHead = mesh(new THREE.SphereGeometry(0.095, 24, 16), M.skin, surgeon); sHead.position.set(0.55, 0, 1.18);
const sCap = mesh(new THREE.SphereGeometry(0.1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x46e3a8, roughness: 0.8 }), surgeon); sCap.position.set(0.55, 0, 1.195);
[-1, 1].forEach((sy) => { box(380, 120, 110, scrubs, 640, sy * 110, 520, surgeon); box(110, 110, 420, scrubs, 470, sy * 110, 280, surgeon); });
const sArms = [0, 1].map(() => ({ up: mesh(unitCyl, scrubs, surgeon), fo: mesh(unitCyl, M.skin, surgeon) }));

// stars for the lunar hospital program
const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 3000 }, () => (Math.random() - 0.5) * 40), 3)),
  new THREE.PointsMaterial({ color: 0xffffff, size: 0.03 }));
stars.visible = false; scene.add(stars);
const lunarDome = mesh(new THREE.SphereGeometry(5.2, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f969a, roughness: 1, side: THREE.BackSide, transparent: true, opacity: 0.25 }));
lunarDome.rotation.x = Math.PI / 2; lunarDome.visible = false;

// ---------------------------------------------------------------- EndoWrist-style instrument tips (mm, along +y)
// clevis wrist (pitch) -> distal clevis (yaw) -> two jaws on a pin. Needle driver: short stout serrated jaws;
// grasper: longer, slimmer fenestrated jaws (Cadiere style). Grip point 26 mm from the shaft tip (W.JAW).
const tipSteel = new THREE.MeshStandardMaterial({ color: 0xc9d1d6, roughness: 0.22, metalness: 1.0 });
const tipDark = new THREE.MeshStandardMaterial({ color: 0x3a4248, roughness: 0.4, metalness: 0.6 });
function jawGeometry(kind, side) {
  // profile in (x = thickness, y = length); inner (gripping) face on x = 0
  const L = 12, sh = new THREE.Shape();
  const t0 = kind === 'driver' ? 2.1 : 1.7, t1 = kind === 'driver' ? 1.3 : 0.7;
  sh.moveTo(0, -1.2); sh.lineTo(t0, -1.2); sh.lineTo(t0, 2);
  sh.quadraticCurveTo(t0, L - 2, t1, L - 0.6); sh.quadraticCurveTo(t1 * 0.6, L + 0.2, 0, L);
  sh.lineTo(0, -1.2);
  const width = kind === 'driver' ? 3.4 : 2.8;
  const g = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.2, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -width / 2);
  if (side < 0) g.scale(-1, 1, 1);
  g.scale(MM, MM, MM);
  return g;
}
function makeInstrument(wrist, kind) {
  const jm = new THREE.MeshStandardMaterial({ color: kind === 'driver' ? 0xa9d8ea : 0xe8d3a6, roughness: 0.25, metalness: 0.95,
    emissive: kind === 'driver' ? 0x08303e : 0x3a2806, emissiveIntensity: 0.45 });
  const cyl = (r, h, m, y, parent, rx = 0, rz = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r * MM, r * MM, h * MM, 20), m); c.position.y = y * MM; c.rotation.set(rx, 0, rz); parent.add(c); return c; };
  const bx = (w, h, d, x, y, z, m, parent) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w * MM, h * MM, d * MM), m); b.position.set(x * MM, y * MM, z * MM); parent.add(b); return b; };
  // proximal clevis: collar + two fork plates + pitch pin (axis x)
  cyl(4, 3, tipDark, 1.5, wrist);
  [-1, 1].forEach((sx) => bx(1.3, 7, 6.4, sx * 2.7, 6, 0, tipSteel, wrist));
  cyl(1.1, 7.2, tipSteel, 8, wrist, 0, Math.PI / 2);
  // distal link: pulley drum on the pitch pin, body, yaw clevis
  const w2 = new THREE.Group(); w2.position.y = 9 * MM; wrist.add(w2);
  const drum = cyl(3.1, 4, tipSteel, -1, w2, 0, Math.PI / 2);
  cyl(3.3, 5, tipDark, 3, w2);
  [-1, 1].forEach((sz) => bx(6, 5, 1.2, 0, 7.5, sz * 2.3, tipSteel, w2));
  cyl(0.9, 5.6, tipSteel, 9, w2, Math.PI / 2, 0);            // jaw pivot pin (axis z)
  // tendon lines on the drum (nitinol)
  [-1, 1].forEach((sx) => bx(0.25, 6, 0.25, sx * 3.2, 1.5, 0, new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.3 }), w2));
  const jaws = [-1, 1].map((side) => {
    const j = new THREE.Group(); j.position.y = 9 * MM; w2.add(j);
    const jaw = new THREE.Mesh(jawGeometry(kind, side), jm); j.add(jaw);
    if (kind === 'driver') {        // cross-hatched carbide insert on the gripping face
      for (let k = 0; k < 9; k++) bx(0.35, 0.35, 3.0, side * 0.12, 1.6 + k * 1.05, 0, tipDark, j);
    } else {                        // fenestration (window) in the grasper jaw
      bx(0.9, 6.2, 1.2, side * 0.9, 6.2, 0, new THREE.MeshBasicMaterial({ color: 0x1a1210 }), j);
      for (let k = 0; k < 7; k++) bx(0.3, 0.3, 2.6, side * 0.1, 1.4 + k * 1.5, 0, tipDark, j);
    }
    return j;
  });
  void drum;
  let needle = null;
  if (kind === 'driver') {   // curved needle used by the OR-suture / lunar programs (program 3 draws its own)
    needle = new THREE.Mesh(new THREE.TorusGeometry(6 * MM, 0.45 * MM, 8, 32, Math.PI * 1.1), M.steel);
    needle.position.set(0, 17 * MM, 0); needle.rotation.set(0, Math.PI / 2, 0); w2.add(needle);
  }
  return { w2, jaws, needle };
}

// ---------------------------------------------------------------- arms (geometry shared with the collision checker)
let GEO = null;
const arms = [];
const cartG = new THREE.Group(); scene.add(cartG);
function buildArms(geo) {
  arms.forEach((a) => {
    a.g.traverse((o) => { if (o.geometry && o.geometry !== unitBox && o.geometry !== unitCyl) o.geometry.dispose(); if (o.material && !Object.values(M).includes(o.material)) o.material.dispose(); });
    a.g.removeFromParent();
  });
  arms.length = 0;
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
    if (i !== 1) Object.assign(tool, makeInstrument(wrist, i === 0 ? 'driver' : 'grasper'));
    else {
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

// ---------------------------------------------------------------- wound closure visuals (program 3)
const sutureMat = new THREE.MeshStandardMaterial({ color: 0x8b5cf6, roughness: 0.45, emissive: 0x2a1060, emissiveIntensity: 0.5 });
const needleG = new THREE.Group(); scene.add(needleG); needleG.matrixAutoUpdate = false;
const needleM = new THREE.Mesh(new THREE.TorusGeometry(WOUND.RN * MM, 0.42 * MM, 8, 48, Math.PI), M.steel); needleG.add(needleM);
const needleTip = new THREE.Mesh(new THREE.ConeGeometry(0.42 * MM, 1.6 * MM, 8), M.steel); needleM.add(needleTip);
let threadMesh = null;
const stitchG = new THREE.Group(); scene.add(stitchG);
const knotBlob = new THREE.Mesh(new THREE.SphereGeometry(0.9 * MM, 12, 8), sutureMat); scene.add(knotBlob);
let stitchesShown = -1;
const P3 = (a) => new THREE.Vector3(a[0] * MM, a[1] * MM, a[2] * MM);
const lift = (p, dz) => [p[0], p[1], p[2] + dz];
function tube(points, r = 0.3, seg = 96) {
  const curve = new THREE.CatmullRomCurve3(points.map(P3), false, 'centripetal');
  return new THREE.TubeGeometry(curve, seg, r * MM, 6, false);
}
function stitchMesh(k) {
  const C = needleCentre(k), X = nPoint(C, WOUND.AX), K = knotPoint(k);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(tube([lift(X, 0.2), [X[0], -220, 911.0], lift(K, 0.2)], 0.3, 24), sutureMat));
  g.add(new THREE.Mesh(tube([K, [K[0] - 1.0, K[1] - 1.5, 910.8]], 0.3, 6), sutureMat));
  g.add(new THREE.Mesh(tube([K, [K[0] + 1.1, K[1] - 1.6, 910.8]], 0.3, 6), sutureMat));
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.9 * MM, 12, 8), sutureMat); b.position.copy(P3(K)); g.add(b);
  return g;
}
function showStitches(n) {
  if (n === stitchesShown) return;
  stitchG.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  stitchG.clear(); for (let k = 0; k < n; k++) stitchG.add(stitchMesh(k));
  stitchesShown = n;
}
const stepList = $('st_list');
STEPS.forEach((t) => { const li = document.createElement('li'); li.textContent = t; stepList.appendChild(li); });
function underArc(C, a0, a1) { const pts = []; const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / (12 * DEG))); for (let i = 0; i <= n; i++) pts.push(nPoint(C, a0 + ((a1 - a0) * i) / n)); return pts; }
function drawWound(s, poses) {
  const w = woundTask(Math.max(0, (s.tprog ?? 0) - 0.06));
  // jaw grip points as actually measured (joint telemetry -> forward kinematics)
  const jaw = [0, 2].map((a) => V.add(poses[a].tip, V.sc(V.unit(poses[a].u), WOUND.JAW)));
  const hp = holdPoint(w.needle.holder, w.needle.c, w.needle.a);
  const glue = V.sub(jaw[w.needle.holder], hp);       // keep the needle in the jaws that hold it
  const nc = V.add(w.needle.c, glue), a = w.needle.a;
  // needle: half circle in the y-z plane, spanning [a - 180, a]; local x -> world y, local y -> world z
  const rot = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0));
  needleG.matrix.copy(rot).setPosition(P3(nc)); needleG.visible = true;
  needleM.rotation.z = a - Math.PI;
  needleTip.position.set(WOUND.RN * MM * Math.cos(Math.PI), WOUND.RN * MM * Math.sin(Math.PI), 0); needleTip.rotation.z = Math.PI;
  const ntail = nPoint(nc, a - Math.PI);
  // thread
  const k = w.k, tau = w.tau, C = needleCentre(k), E = nPoint(C, WOUND.AE), X = nPoint(C, WOUND.AX), K = knotPoint(k);
  let pts = null;
  const hang = (from, to) => [from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, Math.max(910.6, (from[2] + to[2]) / 2 - 3)], to];
  if (w.done) pts = null;
  else if (tau < 2 || tau >= 14) pts = hang(tailEnd(tau < 2 ? k : w.kn), ntail);
  else {
    const T0 = tau >= 11.8 ? jaw[0] : tailEnd(k);
    const ta = a - Math.PI;
    if (tau < 12) {
      if (ta < WOUND.AE) pts = [T0, lift(E, 0.4), ntail];
      else if (ta < WOUND.AX) pts = [T0, lift(E, 0.4), ...underArc(C, WOUND.AE, ta).slice(1), ntail];
      else {
        pts = [T0, lift(E, 0.4), ...underArc(C, WOUND.AE, WOUND.AX).slice(1, -1), lift(X, 0.4)];
        if (tau >= 9.4) {          // wraps around the driver's jaws
          const turns = Math.min(2, w.wrap.phi / (2 * Math.PI)), c = jaw[0];
          const e = V.unit(V.sub(ntail, X)), b1 = V.unit(V.cross(e, [0, 0, 1])), b2 = V.cross(e, b1);
          const n = Math.ceil(turns * 10);
          for (let i = 0; i <= n; i++) { const ph = (i / 10) * 2 * Math.PI; pts.push(V.add(c, V.add(V.add(V.sc(b1, 1.6 * Math.cos(ph)), V.sc(b2, 1.6 * Math.sin(ph))), V.sc(e, (i / 10 - 1) * 0.8)))); }
        }
        pts.push(ntail);
      }
    } else {                       // cinch: short end (driver) -> knot -> E ... X -> over the wound -> knot -> long end (grasper)
      const kp = w.knot, Kk = lift(K, 0.4 + (1 - kp) * 4);
      pts = [jaw[0], Kk, lift(E, 0.3), ...underArc(C, WOUND.AE, WOUND.AX).slice(1, -1), lift(X, 0.3), [X[0], -220, 911 + (1 - kp) * 5], lift(Kk, 0.2), ntail];
    }
  }
  if (threadMesh) { threadMesh.geometry.dispose(); threadMesh.removeFromParent(); threadMesh = null; }
  if (pts) { threadMesh = new THREE.Mesh(tube(pts, 0.28, 160), sutureMat); threadMesh.frustumCulled = false; scene.add(threadMesh); }
  knotBlob.visible = !w.done && tau >= 12 && tau < 14; knotBlob.position.copy(P3(lift(K, 0.4 + (1 - w.knot) * 4))); knotBlob.scale.setScalar(0.4 + 0.6 * w.knot);
  showStitches(w.done ? 3 : tau >= 14 ? k + 1 : k);
  setWound(w.closed);
  // step panel
  $('st_count').textContent = w.done ? 'wound closed · 3 / 3' : `stitch ${k + 1} / 3`;
  [...stepList.children].forEach((li, i) => { li.className = w.done || i < w.step ? 'done' : i === w.step ? 'on' : ''; });
  $('k_stitch').textContent = w.done ? 3 : tau >= 14 ? k + 1 : k;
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
  3: 'A simple, complete task on a skin suture pad: three interrupted stitches. Arm 1 drives a 7 mm curved needle through both wound edges about its own centre, arm 3 takes the tip and pulls the thread, then an instrument tie and knot. The controller drives the jaws to every point; the endoscope shows the surgeon\'s view.',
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
  $('p_proc').textContent = ['Hold position', 'Laparoscopic suture', 'Lunar tele-suture (2.6 s)', 'Wound closure · 3 stitches'][s.program] || '—';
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
  layout(mode) { endoMain = mode === 'endo'; },
};
let endoMain = false;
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
    const p3 = state.program === 3;
    needleG.visible = p3; stitchG.visible = p3; skinPad.visible = p3; pad.visible = incision.visible = !p3; trail.visible = !p3;
    if (threadMesh) threadMesh.visible = p3;
    knotBlob.visible = false;
    stitches.forEach((m) => { m.visible = !p3; });
    $('steps').classList.toggle('show', p3);
    arms.forEach((a) => { if (a.tool.needle) a.tool.needle.visible = !p3 && state.q[a.i][7] < 12 * DEG; });
    M.phantom.opacity = p3 ? 0.07 : 0.18;
    endoLight.intensity = p3 ? 0.35 : 0.25;
    if (p3) drawWound(state, poses);
    // surgeon's arms follow the master handles
    masters.forEach((m, h) => {
      const sh = new THREE.Vector3(0.67, h === 0 ? -0.19 : 0.19, 1.06), hand = m.position.clone();
      const el = sh.clone().add(hand).multiplyScalar(0.5).add(new THREE.Vector3(0.06, (h === 0 ? -1 : 1) * 0.06, -0.14));
      const toMM = (v) => [v.x / MM, v.y / MM, v.z / MM];
      setCyl(sArms[h].up, toMM(sh), toMM(el), 45); setCyl(sArms[h].fo, toMM(el), toMM(hand), 32);
    });
    // thread trail from the needle driver
    const t = poses[0].tip;
    trailPos.copyWithin(0, 3); trailPos.set([t[0] * MM, t[1] * MM, t[2] * MM], (trailN - 1) * 3);
    if (trailCount < trailN) { for (let i = 0; i < trailN - 1 - trailCount; i++) trailPos.set([t[0] * MM, t[1] * MM, t[2] * MM], i * 3); trailCount = trailN; }
    trail.geometry.attributes.position.needsUpdate = true;
    const closed = state.q[0][7] < 8 * DEG;
    if (wasClosed && !closed && state.state === 'TELEOP' && !p3) addStitch();
    wasClosed = closed;
    updateUI(state);
  }
  const W = innerWidth, H = innerHeight;
  const ee = $('endo').getBoundingClientRect();
  const video = endo && !(state.faults & 8);
  if (video) {   // endoscope: from the camera-arm tip along its shaft
    const p = tv(endo.tip), d = tv(endo.u).normalize();
    endoCam.position.copy(p); endoCam.lookAt(p.clone().add(d));
    endoCam.fov = state.program === 3 ? 44 : 70;
    endoLight.position.copy(p);
  }
  const renderEndo = (x, y, w, h) => {
    endoCam.aspect = w / h; endoCam.updateProjectionMatrix();
    const fogSave = scene.fog; scene.fog = null;
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.render(scene, endoCam); scene.fog = fogSave;
  };
  const renderOR = (x, y, w, h) => { cam.aspect = w / h; cam.updateProjectionMatrix(); renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.render(scene, cam); };
  const endoEff = endoMain && video;
  document.body.classList.toggle('endomain', endoEff);
  const lbl = document.querySelector('.endolabel').lastChild, want = endoEff ? 'OPERATING ROOM · arms 1-3' : 'ENDOSCOPE · ARM 2 · 60 fps';
  if (lbl.textContent !== want) lbl.textContent = want;
  if (endoEff) {
    renderEndo(0, 0, W, H);
    renderOR(ee.left, H - ee.bottom, ee.width, ee.height);
  } else {
    renderOR(0, 0, W, H);
    if (video) renderEndo(ee.left, H - ee.bottom, ee.width, ee.height);
  }
}
frame();
