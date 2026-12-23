// Shared helpers: GPU lock, browser, page-side burst timer (renders synchronously, reads GPU timer queries).
import { chromium } from 'playwright';
import fs from 'node:fs';
export const LOCK = '/tmp/gpu-bench.lock';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function withLock(fn) {
  for (;;) { try { fs.mkdirSync(LOCK); break; } catch (e) { if (e.code !== 'EEXIST') throw e; await sleep(500); } }
  const t = Date.now();
  const drop = () => { try { fs.rmdirSync(LOCK); } catch {} };
  const sig = () => { drop(); process.exit(1); };
  process.on('SIGINT', sig); process.on('SIGTERM', sig);
  try { return await fn(); } finally { drop(); process.off('SIGINT', sig); process.off('SIGTERM', sig); console.error(`lock held ${((Date.now() - t) / 1000).toFixed(1)} s`); }
}
export async function waitQuiet() { while (fs.existsSync(LOCK)) await sleep(500); }
export async function launch(extra = []) {
  await waitQuiet();
  return chromium.launch({ headless: true, args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl', '--enable-precise-memory-info', ...extra] });
}
export async function open(browser, url, { w = 1920, h = 1080, dpr = 1 } = {}) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  page.errs = [];
  // the game's loop can be paused: rAF callbacks queue up while window.__gate is set
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window); let held = [];
    window.requestAnimationFrame = (cb) => (window.__gate ? (held.push(cb), 0) : raf(cb));
    window.__freeze = () => { window.__gate = true; };
    window.__thaw = () => { window.__gate = false; const h = held; held = []; h.forEach((cb) => raf(cb)); };
  });
  page.on('pageerror', (e) => page.errs.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') page.errs.push(m.text().slice(0, 300)); });
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 120000, polling: 250 });
  return page;
}
export const VIEWS = {
  lake: { cam: [-300, 1100, 2300, 0, 430, -600] },
  cathedral: { cam: [250, 600, -700, 61, 520, -911] },
  ouchy: { teleport: [-384, 794, 2.97] },
  flon: { teleport: [-507, -806, 1.9] },
  gare: { teleport: [-268, -353, -2.1] },
};
export async function go(page, v) {
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam);
  else await page.evaluate((t) => window.__game.teleport(...t), v.teleport);
}
// Installs window.__B: freeze(), burst(configs, rounds, n) -> per config {gpu, cpu} medians, interleaved.
export const PAGE = () => {
  const G = window.__game, r = G.ctx.renderer, gl = r.getContext(), scene = G.ctx.scene, cam = G.ctx.camera;
  if (G.dynres) G.dynres.enabled = false;
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const med = (a) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
  const tick = () => new Promise((res) => { const c = new MessageChannel(); c.port1.onmessage = res; c.port2.postMessage(0); });
  const px = new Uint8Array(4);
  const B = (window.__B = { ext: !!ext, med });
  B.freeze = () => { window.__freeze(); return new Promise((res) => setTimeout(res, 60)); };
  B.thaw = () => window.__thaw();
  B.layers = () => scene.children.map((c) => c.name || c.type);
  // one timed frame: shadows of the three cascades as in a riding frame (0 every frame, 1/2 alternating)
  let n = 0;
  B.shadowMode = 'ride'; // 'ride' | 'all' | 'none'
  B.frame = () => {
    n++;
    const c = G.ctx.layers.sky?.cascades;
    if (c) c.lights.forEach((l, k) => { l.shadow.needsUpdate = B.shadowMode === 'all' || (B.shadowMode === 'ride' && (k === 0 || n % 2 === k % 2)); });
    const w = G.ctx.layers.water?.reflection;
    if (w && !B.noRefl && G.ctx.layers.water.inView !== false) w.render(cam);
    G.post.render(scene, cam);
  };
  // frames per sample are drawn between two finishes; GPU ms from a timer query around them all
  B.sample = async (frames) => {
    B.frame(); // warm: a toggle may have rebuilt targets or switched programs
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const saved = gl.beginQuery; // inner queries (reflection) would nest: disable them
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    gl.beginQuery = () => {}; const e0 = gl.endQuery; gl.endQuery = () => {};
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) B.frame();
    const cpu = (performance.now() - t0) / frames;
    delete gl.beginQuery; delete gl.endQuery;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    const wall = (performance.now() - t0) / frames;
    for (let i = 0; i < 2000 && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE); i++) await tick();
    const gpu = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6 / frames;
    gl.deleteQuery(q);
    return { gpu, cpu, wall };
  };
  B.count = () => { r.info.autoReset = false; r.info.reset(); B.frame(); const o = { calls: r.info.render.calls, tris: r.info.render.triangles }; r.info.autoReset = true; return o; };
  // configs: [{name, on(), off()}]; "off" applies the change, "on" restores. Interleaved with a baseline each time.
  B.ab = async (configs, rounds, frames) => {
    const out = configs.map(() => ({ d: [], c: [], w: [] })); const base = [], baseC = [], baseW = [];
    for (let k = 0; k < 3; k++) await B.sample(frames);
    for (let k = 0; k < rounds; k++) for (let i = 0; i < configs.length; i++) {
      const a = await B.sample(frames);
      configs[i].off(); const b = await B.sample(frames); configs[i].on();
      const c = await B.sample(frames);
      out[i].d.push((a.gpu + c.gpu) / 2 - b.gpu); out[i].c.push((a.cpu + c.cpu) / 2 - b.cpu); out[i].w.push((a.wall + c.wall) / 2 - b.wall);
      base.push(a.gpu); baseC.push(a.cpu); baseW.push(a.wall);
    }
    return { base: med(base), baseCpu: med(baseC), baseWall: med(baseW), rows: configs.map((c, i) => ({ name: c.name, gpu: med(out[i].d), cpu: med(out[i].c), wall: med(out[i].w) })) };
  };
  B.toggles = () => scene.children.filter((c) => c.visible && !c.isLight && !c.isCamera).map((c) => ({ name: c.name || c.type, off: () => { c.visible = false; }, on: () => { c.visible = true; } }));
};
