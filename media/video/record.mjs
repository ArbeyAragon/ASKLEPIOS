// Records the ASKLEPIOS demo: drives the live twin through the scenes of script.json
// with the scene lengths taken from the synthesized narration.
// usage: node record.mjs <puppeteer-core path> <twin url> <outdir>
import fs from 'node:fs';
import path from 'node:path';
const [, , pptr, URL, OUT] = process.argv;
const puppeteer = (await import(pptr)).default;
const dur = JSON.parse(fs.readFileSync(URL_('durations.json'), 'utf8'));
function URL_(f) { return path.join(path.dirname(new globalThis.URL(import.meta.url).pathname), f); }
const script = JSON.parse(fs.readFileSync(URL_('script.json'), 'utf8'));
const cap = Object.fromEntries(script.map((s) => [s.id, s.caption]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: false, defaultViewport: { width: 1920, height: 1080 },
  args: ['--window-size=1920,1160', '--hide-scrollbars', '--force-device-scale-factor=1'],
});
const page = await browser.newPage();
await page.setViewport({ width: 1920, height: 1080 });

async function recordTitle(hash, file, seconds) {
  await page.goto('file://' + URL_('title.html') + hash);
  await sleep(300);
  const rec = await page.screencast({ path: path.join(OUT, file) });
  await sleep(seconds * 1000);
  await rec.stop();
}
await recordTitle('', 'title.webm', dur.title + 0.8);

await page.goto(URL, { waitUntil: 'load' });
await page.waitForFunction(() => window.asklepios && window.asklepios.live() && window.asklepios.state() && window.asklepios.state().state === 'TELEOP', { timeout: 20000 });
const A = (fn, ...a) => page.evaluate(fn, ...a);
const send = (c, a = 0) => A((c, a) => window.asklepios.send(c, a), c, a);
const view = (p, t, d = 1.6) => A((p, t, d) => window.asklepios.view(p, t, d), p, t, d);
const caption = (t) => A((t) => window.asklepios.caption(t), t);
const C = { POWER: 1, PRESENCE: 2, CLUTCH: 3, ESTOP: 4, RESET: 5, FAULT: 6, CLEAR: 7, PROGRAM: 8 };
await view([-2.3, -2.7, 2.3], [0, -0.25, 1.2], 0.1);
await sleep(1500);

const marks = [];
const SHOTS = path.join(URL_('.'), '..', 'screenshots'); fs.mkdirSync(SHOTS, { recursive: true });
const shot = (name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
const rec = await page.screencast({ path: path.join(OUT, 'twin.webm') });
const t0 = Date.now();
async function scene(id, body) {
  marks.push({ id, t: (Date.now() - t0) / 1000 });
  await caption(cap[id]);
  const end = Date.now() + (dur[id] + 0.7) * 1000;
  if (body) await body();
  const left = end - Date.now();
  if (left > 0) await sleep(left);
}
const tprog = () => A(() => window.asklepios.state().tprog);
const untilT = (t) => page.waitForFunction((t) => window.asklepios.state().tprog >= t, { timeout: 90000, polling: 10 }, t);
async function callout(id, t) { await untilT(t); marks.push({ id, t: (Date.now() - t0) / 1000 }); await caption(cap[id]); }
const CLOSE = [[0.06, -0.30, 0.97], [0, -0.222, 0.912]];
await send(C.PROGRAM, 1);
await scene('overview', async () => { await view([-1.9, -2.3, 2.0], [0, -0.25, 1.2], 5); await sleep(5200); await shot('01-overview'); await view([2.1, -1.5, 1.85], [0, -0.3, 1.15], 7); await sleep(7200); await shot('02-arms'); });
await scene('console', async () => { await view([-0.9, -2.9, 2.3], [-1.5, -0.15, 0.95], 4); await sleep(9000); await shot('03-console'); await view([-1.75, -1.35, 1.55], [-2.3, -0.15, 0.95], 7); });
// wound closure: restart program 3 so its clock starts at 0 with the narration
marks.push({ id: 'w_intro', t: (Date.now() - t0) / 1000 }); await caption(cap.w_intro);
await send(C.PROGRAM, 3);
await view([0.5, -0.9, 1.45], [0, -0.22, 0.95], 4); await sleep(4200); await view(...CLOSE, 5);
const ST = ['st_load', 'st_bite', 'st_grasp', 'st_pull', 'st_wrap', 'st_cinch', 'st_cut'], STT = [0, 2, 5, 6.5, 9, 12, 14];
for (let i = 0; i < 7; i++) { await callout(ST[i], 16 + STT[i]); if (i === 1) { await sleep(1800); await shot('04-wound-bite'); } if (i === 4) { await sleep(1500); await shot('05-wound-tie'); } }
await callout('w_ctrl', 32);
await view([0.5, -0.9, 1.45], [0, -0.22, 0.95], 3); await sleep(5000);
await view([0.075, -0.205, 0.955], [0, -0.222, 0.912], 4);
await untilT(46.5); await view([0.012, -0.262, 0.985], [0, -0.221, 0.911], 2.5);
await callout('w_done', 48.6); await sleep(2500); await shot('06-wound-closed');
await sleep((dur.w_done + 0.6) * 1000 - 2500);
await scene('ipc', async () => { await view([1.6, -1.6, 1.75], [0, -0.35, 1.2], 3); });
await scene('hang', async () => { await sleep(2500); await send(C.FAULT, 1); await sleep(2500); await shot('07-safe-stop'); });
await scene('tendon', async () => { await send(C.CLEAR); await send(C.RESET); await sleep(300); await send(C.POWER); await sleep(2400); await send(C.FAULT, 4); });
await scene('video', async () => { await send(C.CLEAR); await send(C.RESET); await sleep(300); await send(C.POWER); await sleep(900); await send(C.FAULT, 8); });
await scene('stress', async () => { await send(C.FAULT, 8); await sleep(400); await send(C.FAULT, 16); });
await scene('lunar', async () => { await send(C.FAULT, 16); await send(C.PROGRAM, 2); await view([-2.6, -3.2, 2.6], [0, -0.1, 1.2], 4); await sleep(4400); await shot('08-lunar-hospital'); });
await scene('estop', async () => { await sleep(2500); await page.keyboard.press('Space'); });
marks.push({ id: 'end', t: (Date.now() - t0) / 1000 });
await caption('');
await rec.stop();
await send(C.RESET); await send(C.PROGRAM, 3);
await recordTitle('#outro', 'outro.webm', dur.outro + 1.2);
fs.writeFileSync(path.join(OUT, 'marks.json'), JSON.stringify(marks, null, 1));
await browser.close();
console.log(marks);
