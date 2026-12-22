#!/usr/bin/env node
// Copy of tools/shot.mjs with Vite HMR stubbed (no reloads while other agents edit). Headless screenshots of the game for visual verification.
//
//   node tools/shot.mjs --url "http://127.0.0.1:5173/?layers=terrain&cam=0,700,1500,0,450,-500" --out reports/x/a.png
//   node tools/shot.mjs --url "http://127.0.0.1:5173/?skipIntro" --views views.json --outdir reports/x/
//      views.json: [{ "name": "cathedral", "cam": [x,y,z,tx,ty,tz] }, { "name": "ride", "teleport": [x,z,heading], "wait": 3000 }]
//
// Options: --size 1280x720  --wait 1500 (ms after ready, per view)  --timeout 180000  --eval "js run before shots"
//          --swiftshader (software GL instead of the GPU)  --keep-open N (ms)
// Prints a JSON summary: { ready, timings, errors, console, shots }.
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

const url = opt('url');
if (!url) { console.error('need --url'); process.exit(2); }
const [w, h] = String(opt('size', '1280x720')).split('x').map(Number);
const wait = Number(opt('wait', 1500));
const timeout = Number(opt('timeout', 180000));
const outdir = opt('outdir', null);
const out = opt('out', null);
const viewsArg = opt('views', null);
const evalJs = opt('eval', null);
const gpu = !opt('swiftshader', false); // hardware GL (ANGLE Metal) by default; --swiftshader for software

const launchArgs = gpu
  ? ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];

const browser = await chromium.launch({ headless: true, args: launchArgs });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
await page.addInitScript(() => { window.WebSocket = class { constructor() {} addEventListener() {} removeEventListener() {} send() {} close() {} }; }); // no HMR reloads
const consoleMsgs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) consoleMsgs.push(`${m.type()}: ${m.text()}`.slice(0, 500)); });
page.on('pageerror', (e) => consoleMsgs.push(`pageerror: ${String(e.stack || e).slice(0, 800)}`));

const t0 = Date.now();
await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
let ready = false;
try {
  await page.waitForFunction(() => window.__game && window.__game.ready === true, null, { timeout, polling: 250 });
  ready = true;
} catch { /* reported below */ }
const loadMs = Date.now() - t0;
if (evalJs) await page.evaluate(evalJs).catch((e) => consoleMsgs.push(`eval error: ${e.message}`));

let views = [{ name: path.basename(out || 'shot.png', '.png') }];
if (viewsArg) views = JSON.parse(fs.existsSync(viewsArg) ? fs.readFileSync(viewsArg, 'utf8') : viewsArg);

const shots = [];
for (const v of views) {
  if (v.cam) await page.evaluate((c) => window.__game.setCamera(...c), v.cam).catch((e) => consoleMsgs.push(`setCamera: ${e.message}`));
  if (v.teleport) await page.evaluate((t) => window.__game.teleport(...t), v.teleport).catch((e) => consoleMsgs.push(`teleport: ${e.message}`));
  if (v.eval) await page.evaluate(v.eval).catch((e) => consoleMsgs.push(`view eval: ${e.message}`));
  await page.waitForTimeout(v.wait ?? wait);
  const file = outdir ? path.join(outdir, `${v.name}.png`) : out;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  const stats = await page.evaluate(() => {
    const r = window.__game?.ctx?.renderer?.info;
    const p = window.__game?.ctx?.player?.state;
    return { calls: r?.render.calls, triangles: r?.render.triangles, state: window.__game?.state,
      player: p ? { x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), speed: +p.speed.toFixed(2) } : null };
  }).catch(() => ({}));
  shots.push({ file, ...stats });
}

const info = await page.evaluate(() => {
  const g = window.__game || {};
  const r = g.ctx?.renderer?.info;
  return {
    state: g.state, timings: g.timings, errors: g.errors, frames: g.frames,
    loaded: g.loadStats ? { requests: g.loadStats.requests, bytes: g.loadStats.bytes, failed: g.loadStats.failed } : null,
    render: r ? { calls: r.render.calls, triangles: r.render.triangles, geometries: r.memory.geometries, textures: r.memory.textures } : null,
    gl: (() => { try { const c = document.createElement('canvas').getContext('webgl2'); const d = c.getExtension('WEBGL_debug_renderer_info'); return d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'webgl2'; } catch { return 'none'; } })(),
  };
}).catch((e) => ({ error: e.message }));

const keep = Number(opt('keep-open', 0));
if (keep) await page.waitForTimeout(keep);
await browser.close();
const summary = { ready, loadMs, ...info, console: consoleMsgs.slice(0, 40), shots };
console.log(JSON.stringify(summary, null, 1));
process.exit(ready ? 0 : 1);
