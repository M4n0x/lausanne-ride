#!/usr/bin/env node
// Render-cost benchmark: draw calls (main + shadow pass), triangles, programs and frame time at a
// fixed set of views, plus screenshots for before/after comparison.
//
//   node tools/bench-render.mjs --base http://127.0.0.1:5233/ --out reports/perf-render/before
//   node tools/bench-render.mjs --base ... --out ... --only flyover,static,street,robot --frames 90 --query "&q=low"
//
// Sessions (one page load each): flyover (seek t = 0/10/20/30 + a sweep of the whole path for the worst
// frame), static cams (lake, cathedral), street teleports (Ouchy, Flon, Gare), a ?robot=1 ride.
// Per view: calls / triangles of the whole frame, shadow-pass calls / triangles (WebGLShadowMap.render
// wrapped), renderer.info.programs, GPU ms (EXT_disjoint_timer_query_webgl2, if exposed) and CPU ms of
// renderer.render(), rAF interval. Writes <out>/render.json, <out>/render.md and <out>/<view>.png.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};
const BASE = String(opt('base', 'http://127.0.0.1:5233/'));
const OUT = path.resolve(String(opt('out', 'reports/perf-render/run')));
const FRAMES = Number(opt('frames', 90));
const SETTLE = Number(opt('settle', 3000));
const QUERY = String(opt('query', ''));
const ONLY = String(opt('only', 'flyover,static,street,robot')).split(',');
const [W, H] = String(opt('size', '1920x1080')).split('x').map(Number);
const SHOTS = !opt('no-shots', false);
fs.mkdirSync(OUT, { recursive: true });

const launchArgs = ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl'];
const browser = await chromium.launch({ headless: true, args: launchArgs });

// Installed in the page once ready: wraps render + shadow pass, keeps per-frame samples.
const INSTRUMENT = () => {
  const r = window.__game.ctx.renderer;
  if (window.__game.dynres) window.__game.dynres.enabled = false; // fixed scale 1; its timer queries would nest with ours
  const gl = r.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const S = (window.__rb = { samples: [], gpu: !!ext, pending: [], frameStarts: [] });
  const sm = r.shadowMap;
  const smRender = sm.render.bind(sm);
  let sh = { calls: 0, tris: 0 };
  sm.render = function (...a) {
    const c0 = r.info.render.calls, t0 = r.info.render.triangles;
    smRender(...a);
    sh.calls += r.info.render.calls - c0; sh.tris += r.info.render.triangles - t0;
  };
  const render = r.render.bind(r);
  r.render = function (scene, camera) {
    if (camera !== window.__game.ctx.camera) return render(scene, camera); // cube cams, PMREM, etc.
    sh = { calls: 0, tris: 0 };
    let q = null;
    if (ext && S.recording) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    const c0 = performance.now();
    render(scene, camera);
    const cpu = performance.now() - c0;
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); }
    if (S.recording) {
      const s = { calls: r.info.render.calls, tris: r.info.render.triangles, shCalls: sh.calls, shTris: sh.tris, cpu, gpu: null, t: c0 };
      S.samples.push(s);
      if (q) S.pending.push({ q, s });
    }
    // resolve finished queries
    const disjoint = ext ? gl.getParameter(ext.GPU_DISJOINT_EXT) : false;
    S.pending = S.pending.filter(({ q: qq, s: ss }) => {
      if (!gl.getQueryParameter(qq, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!disjoint) ss.gpu = gl.getQueryParameter(qq, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(qq);
      return false;
    });
  };
};

async function measure(page, name, frames = FRAMES) {
  await page.evaluate(() => { window.__rb.samples = []; window.__rb.recording = true; });
  await page.waitForFunction((n) => window.__rb.samples.length >= n, frames, { timeout: 120000, polling: 100 });
  await page.evaluate(() => { window.__rb.recording = false; });
  await page.waitForTimeout(200); // let the last queries resolve
  const res = await page.evaluate(() => {
    const ss = window.__rb.samples;
    const med = (a) => { const b = a.filter((v) => v != null).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : null; };
    const p95 = (a) => { const b = a.filter((v) => v != null).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length * 0.95)] : null; };
    const iv = []; for (let i = 1; i < ss.length; i++) iv.push(ss[i].t - ss[i - 1].t);
    const max = (k) => Math.max(...ss.map((s) => s[k]));
    const r = window.__game.ctx.renderer;
    return {
      calls: max('calls'), shadowCalls: max('shCalls'), tris: max('tris'), shadowTris: max('shTris'),
      callsMed: med(ss.map((s) => s.calls)), trisMed: med(ss.map((s) => s.tris)),
      shadowFrames: ss.filter((s) => s.shCalls > 0).length, frames: ss.length,
      gpuMs: med(ss.map((s) => s.gpu)), gpuP95: p95(ss.map((s) => s.gpu)), cpuMs: med(ss.map((s) => s.cpu)),
      intervalMs: med(iv), programs: r.info.programs?.length ?? null,
      geometries: r.info.memory.geometries, textures: r.info.memory.textures,
      pixelRatio: r.getPixelRatio(), state: window.__game.state,
    };
  });
  res.name = name;
  if (SHOTS) await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  console.error(`${name.padEnd(18)} calls ${res.calls} (shadow ${res.shadowCalls})  tris ${(res.tris / 1e6).toFixed(2)}M (shadow ${(res.shadowTris / 1e6).toFixed(2)}M)  gpu ${res.gpuMs?.toFixed(2)} ms  cpu ${res.cpuMs?.toFixed(2)} ms  programs ${res.programs}`);
  return res;
}

async function open(query) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await page.goto(BASE + query + QUERY, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 180000, polling: 250 });
  await page.evaluate(INSTRUMENT);
  page.__errs = errs;
  return page;
}

const results = [];
const sweep = [];
if (ONLY.includes('flyover')) {
  const page = await open('?nohud');
  await page.waitForFunction(() => window.__game.ctx.flyover, null, { timeout: 30000 });
  const dur = await page.evaluate(() => { const f = window.__game.ctx.flyover; f.hold = true; return f.duration; });
  for (const t of [0, 10, 20, 30]) {
    await page.evaluate((tt) => window.__game.ctx.flyover.seek(tt), t);
    await page.waitForTimeout(SETTLE);
    results.push(await measure(page, `flyover-${t}`));
  }
  // sweep: worst frame of the whole path (fewer frames per pose; max over ~0.8 s each)
  for (let t = 0; t < dur; t += 2) {
    await page.evaluate((tt) => window.__game.ctx.flyover.seek(tt), t);
    await page.waitForTimeout(700);
    await page.evaluate(() => { window.__rb.samples = []; window.__rb.recording = true; });
    await page.waitForTimeout(800); // > 30 frames: includes a shadow-map refresh (throttled while held)
    const s = await page.evaluate(() => { window.__rb.recording = false; const ss = window.__rb.samples; return { calls: Math.max(...ss.map((x) => x.calls)), shadowCalls: Math.max(...ss.map((x) => x.shCalls)), tris: Math.max(...ss.map((x) => x.tris)) }; });
    sweep.push({ t, ...s });
  }
  console.error('flyover sweep worst calls', Math.max(...sweep.map((s) => s.calls)), 'worst tris', Math.max(...sweep.map((s) => s.tris)));
  if (page.__errs.length) console.error('errors', page.__errs);
  await page.close();
}
if (ONLY.includes('static') || ONLY.includes('street')) {
  const page = await open('?nohud&skipIntro');
  if (ONLY.includes('static')) {
    for (const [name, cam] of [['lake', [-300, 1100, 2300, 0, 430, -600]], ['cathedral', [250, 600, -700, 61, 520, -911]]]) {
      await page.evaluate((c) => window.__game.setCamera(...c), cam);
      await page.waitForTimeout(SETTLE);
      results.push(await measure(page, name));
    }
  }
  if (ONLY.includes('street')) {
    for (const [name, tp] of [['ouchy', [-384, 794, 2.97]], ['flon', [-507, -806, 1.9]], ['gare', [-268, -353, -2.1]]]) {
      await page.evaluate((t) => window.__game.teleport(...t), tp);
      await page.waitForTimeout(SETTLE);
      results.push(await measure(page, name));
    }
  }
  if (page.__errs.length) console.error('errors', page.__errs);
  await page.close();
}
if (ONLY.includes('robot')) {
  const page = await open('?nohud&robot=1');
  await page.waitForTimeout(4000);
  results.push(await measure(page, 'robot', FRAMES * 4));
  if (page.__errs.length) console.error('errors', page.__errs);
  await page.close();
}
await browser.close();

const summary = { base: BASE, query: QUERY, size: `${W}x${H}`, frames: FRAMES, at: new Date().toISOString(), results, sweep };
fs.writeFileSync(path.join(OUT, 'render.json'), JSON.stringify(summary, null, 1));
const f = (v, d = 2) => (v == null ? '–' : Number(v).toFixed(d));
const md = ['| view | calls (shadow) | tris M (shadow) | GPU ms med/p95 | CPU ms | programs |', '|---|---|---|---|---|---|',
  ...results.map((r) => `| ${r.name} | ${r.calls} (${r.shadowCalls}) | ${f(r.tris / 1e6)} (${f(r.shadowTris / 1e6)}) | ${f(r.gpuMs)} / ${f(r.gpuP95)} | ${f(r.cpuMs)} | ${r.programs} |`)];
if (sweep.length) md.push('', `flyover sweep (every 2 s): worst calls ${Math.max(...sweep.map((s) => s.calls))} @ t=${sweep.reduce((a, b) => (b.calls > a.calls ? b : a)).t}, worst tris ${f(Math.max(...sweep.map((s) => s.tris)) / 1e6)} M @ t=${sweep.reduce((a, b) => (b.tris > a.tris ? b : a)).t}`);
fs.writeFileSync(path.join(OUT, 'render.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
