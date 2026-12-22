#!/usr/bin/env node
// Load-time benchmark for Ça monte: cold loads of a production build served like GitHub Pages.
//
//   node tools/bench-load.mjs                               # build -> /tmp/perf-dist, profiles 25mbit+fast, 3 runs each
//   node tools/bench-load.mjs --no-build --profiles 25mbit --runs 1
//   node tools/bench-load.mjs --profiles 10mbit,25mbit,fast --profile-cpu --out reports/perf/run-x
//
// Options
//   --no-build            reuse --dist as is (default: `vite build --outDir <dist>` first)
//   --dist DIR            build/serve dir (default /tmp/perf-dist; never the shared dist/)
//   --port N              static server port (default 4180)
//   --profiles a,b        25mbit (25/5 Mbit/s, 40 ms RTT) | 10mbit (10/2 Mbit/s, 40 ms) | fast (no throttling)
//   --runs N              cold runs per profile (default 3); medians are reported
//   --flyover-window S    seconds of flyover to observe after the first frame (default 10)
//   --settle-timeout S    max extra seconds to wait for "visually complete" (default 60)
//   --timeout S           max seconds for a load to reach the first flyover frame (default 240)
//   --query "?a=b"        extra URL query (e.g. "?q=low")
//   --profile-cpu         one extra unthrottled run with the V8 sampling profiler (self time by function/file until ready)
//   --trace               save a Chrome trace (DevTools Performance panel) of the first run of each profile
//   --cpu-throttle N      CDP CPU slowdown factor (e.g. 4 ≈ mid-range laptop); default 1
//   --swiftshader         software GL instead of the GPU
//   --out DIR             output dir (default reports/perf); writes bench-<stamp>.json, latest.json, latest.md
//   --md NAME             markdown file name (default latest.md; reports/perf/baseline.md is the committed baseline)
//
// Metrics (all ms from navigation start, page clock):
//   loadingPaint      first contentful paint (= the loading screen; nothing contentful exists before it)
//   ready             performance.mark('ca:ready') (window.__game.ready)
//   firstFlyoverFrame first renderer.render() to the screen with state 'flyover' returned; firstFlyoverPresented = next rAF
//   visuallyComplete  every request started before firstFlyoverFrame + window has finished (aborted ones excluded, counted)
//   bytes             transferred (encoded on the wire incl. headers) vs decoded (after HTTP Content-Encoding) vs
//                     app-decoded (after the app's own gunzip of *.gz)
//   long tasks (>50 ms, PerformanceObserver), JS heap (performance.memory, precise), frame interval median/p95
//   during the flyover window, renderer.info at the first flyover frame.
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  return v === undefined || v.startsWith('--') ? true : v;
};

const DIST = path.resolve(opt('dist', '/tmp/perf-dist'));
const PORT = Number(opt('port', 4180));
const RUNS = Number(opt('runs', 3));
const WINDOW_MS = Number(opt('flyover-window', 10)) * 1000;
const SETTLE_MS = Number(opt('settle-timeout', 60)) * 1000;
const TIMEOUT_MS = Number(opt('timeout', 240)) * 1000;
const QUERY = String(opt('query', '') || '');
const OUT = path.resolve(ROOT, opt('out', 'reports/perf'));
const MD_NAME = String(opt('md', 'latest.md'));
const gpu = !opt('swiftshader', false);
const CPU_THROTTLE = Number(opt('cpu-throttle', 1));

const PROFILES = {
  '25mbit': { label: '25 Mbit/s down / 5 up, 40 ms RTT', down: 25e6, up: 5e6, latency: 40 },
  '10mbit': { label: '10 Mbit/s down / 2 up, 40 ms RTT', down: 10e6, up: 2e6, latency: 40 },
  fast: { label: 'unthrottled (localhost)', down: 0, up: 0, latency: 0 },
};
const profileNames = String(opt('profiles', '25mbit,fast')).split(',').filter(Boolean);
for (const p of profileNames) if (!PROFILES[p]) { console.error(`unknown profile ${p}`); process.exit(2); }

const log = (...a) => console.error('[bench]', ...a);

// ------------------------------------------------------------------ build
if (!opt('no-build', false)) {
  if (path.resolve(DIST) === path.join(ROOT, 'dist')) { console.error('refusing to build into the shared dist/'); process.exit(2); }
  log(`vite build -> ${DIST}`);
  const r = spawnSync('npx', ['vite', 'build', '--outDir', DIST, '--emptyOutDir', '--logLevel', 'warn'], {
    cwd: ROOT, stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, VITE_CACHE_DIR: process.env.VITE_CACHE_DIR || '/tmp/perf-vite-cache' },
  });
  if (r.status !== 0) { console.error('build failed'); process.exit(1); }
}
if (!fs.existsSync(path.join(DIST, 'index.html'))) { console.error(`no build in ${DIST} (drop --no-build)`); process.exit(1); }

// ------------------------------------------------------------------ in-page instrumentation
// Runs before any page script. Hooks window.__game (ready/state/ctx) and renderer.render without touching src/.
const INIT = String.raw`(() => {
  const B = window.__bench = { marks: {}, states: [], longtasks: [], paints: [], renders: [], firstFrameInfo: null, heap: {} };
  try { performance.setResourceTimingBufferSize(20000); } catch {}
  const obs = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch {} };
  obs('longtask', (e) => B.longtasks.push({ start: Math.round(e.startTime), dur: Math.round(e.duration) }));
  obs('paint', (e) => { B.paints.push({ name: e.name, t: Math.round(e.startTime) }); });
  const heap = (k) => { const m = performance.memory; if (m) B.heap[k] = { used: m.usedJSHeapSize, total: m.totalJSHeapSize }; };
  const mo = new MutationObserver(() => {
    if (!B.marks.loadingInserted && document.getElementById('loading')) {
      B.marks.loadingInserted = performance.now();
      requestAnimationFrame(() => setTimeout(() => { B.marks.loadingPainted = performance.now(); }, 0));
      mo.disconnect();
    }
  });
  mo.observe(document, { childList: true, subtree: true });

  function hookRenderer(r) {
    if (!r || r.__benchHooked) return;
    r.__benchHooked = true;
    const orig = r.render.bind(r);
    r.render = function (scene, cam) {
      const t0 = performance.now();
      const out = orig(scene, cam);
      const t1 = performance.now();
      if (r.getRenderTarget && r.getRenderTarget() !== null) return out; // offscreen pass (reflections, minimap...)
      const st = window.__game && window.__game.state;
      if (!B.marks.firstFlyoverFrame && st === 'flyover') {
        B.marks.firstFlyoverFrame = t1;
        const i = r.info;
        B.firstFrameInfo = { calls: i.render.calls, triangles: i.render.triangles, points: i.render.points, lines: i.render.lines,
          geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : null, cpuMs: +(t1 - t0).toFixed(2) };
        heap('firstFrame');
        requestAnimationFrame(() => { B.marks.firstFlyoverPresented = performance.now(); });
        setTimeout(() => heap('window'), ${WINDOW_MS});
      }
      if (B.marks.firstFlyoverFrame && t0 - B.marks.firstFlyoverFrame <= ${WINDOW_MS}) B.renders.push([+t0.toFixed(2), +(t1 - t0).toFixed(2), st]);
      return out;
    };
  }
  function hookGame(g) {
    let ctx = g.ctx, ready = g.ready, state = g.state;
    Object.defineProperty(g, 'ctx', { configurable: true, enumerable: true, get: () => ctx, set: (c) => { ctx = c; hookRenderer(c && c.renderer); } });
    Object.defineProperty(g, 'ready', { configurable: true, enumerable: true, get: () => ready, set: (v) => {
      ready = v; if (v && !B.marks.ready) { B.marks.ready = performance.now(); heap('ready'); } } });
    Object.defineProperty(g, 'state', { configurable: true, enumerable: true, get: () => state, set: (v) => {
      state = v; B.states.push([v, Math.round(performance.now())]); } });
    if (ctx) hookRenderer(ctx.renderer);
  }
  let game;
  Object.defineProperty(window, '__game', { configurable: true, enumerable: true, get: () => game, set: (v) => { game = v; if (v && typeof v === 'object') hookGame(v); } });
})();`;

// ------------------------------------------------------------------ helpers
const median = (xs) => { const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q); if (!a.length) return null; const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const pct = (xs, p) => { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return null; return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const r0 = (x) => (x == null ? null : Math.round(x));
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const MB = (b) => (b / 1e6).toFixed(2);
const sec = (ms) => (ms == null ? '—' : (ms / 1000).toFixed(2) + ' s');

// Size of *.gz after the app's own gunzip (from disk; cached).
const appDecodedCache = new Map();
function appDecodedSize(relPath, fallback) {
  if (!relPath.endsWith('.gz')) return fallback;
  if (appDecodedCache.has(relPath)) return appDecodedCache.get(relPath);
  let n = fallback;
  try { n = zlib.gunzipSync(fs.readFileSync(path.join(DIST, relPath))).length; } catch {}
  appDecodedCache.set(relPath, n);
  return n;
}

// ------------------------------------------------------------------ one cold run
async function runOnce(browser, profName, runIdx, { cpuProfile = false, trace = false } = {}) {
  const prof = PROFILES[profName];
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  await context.addInitScript(INIT);
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${String(e.message || e).slice(0, 300)}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 300)}`); });

  await cdp.send('Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0 });
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: prof.latency,
    downloadThroughput: prof.down ? prof.down / 8 : -1, uploadThroughput: prof.up ? prof.up / 8 : -1,
  });
  if (CPU_THROTTLE > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_THROTTLE });
  const reqs = new Map();
  cdp.on('Network.requestWillBeSent', (e) => {
    if (reqs.has(e.requestId) && e.redirectResponse) return;
    reqs.set(e.requestId, { id: e.requestId, url: e.request.url, method: e.request.method, type: e.type, start: e.timestamp, decoded: 0, initiator: e.initiator?.type });
  });
  cdp.on('Network.responseReceived', (e) => {
    const r = reqs.get(e.requestId); if (!r) return;
    const tm = e.response.timing;
    r.ttfb = tm && tm.requestTime > 0 ? tm.requestTime + tm.receiveHeadersEnd / 1000 : e.timestamp; r.status = e.response.status; r.mime = e.response.mimeType;
    const h = e.response.headers || {};
    r.contentEncoding = h['Content-Encoding'] || h['content-encoding'] || null;
    r.contentLength = Number(h['Content-Length'] || h['content-length'] || 0) || null;
  });
  cdp.on('Network.dataReceived', (e) => { const r = reqs.get(e.requestId); if (r) r.decoded += e.dataLength; });
  cdp.on('Network.loadingFinished', (e) => { const r = reqs.get(e.requestId); if (r) { r.end = e.timestamp; r.encoded = e.encodedDataLength; } });
  cdp.on('Network.loadingFailed', (e) => { const r = reqs.get(e.requestId); if (r) { r.end = e.timestamp; r.failed = e.canceled ? 'canceled' : (e.errorText || 'failed'); } });

  if (cpuProfile) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 250 });
    await cdp.send('Profiler.start');
  }
  const tracePath = trace ? path.join(OUT, `trace-${profName}.json`) : null;
  if (trace) await browser.startTracing(page, { path: tracePath, screenshots: true });

  const url = `http://127.0.0.1:${PORT}/${QUERY}`;
  log(`${profName} run ${runIdx + 1}${cpuProfile ? ' (cpu profile)' : ''}: ${url}`);
  await page.goto(url, { waitUntil: 'commit', timeout: TIMEOUT_MS });

  let ok = true;
  try {
    await page.waitForFunction(() => window.__bench?.marks.firstFlyoverFrame || (window.__game && window.__game.ready && window.__game.state !== 'flyover' && window.__game.state !== 'loading'),
      null, { timeout: TIMEOUT_MS, polling: 50 });
  } catch (e) { ok = false; errors.push(`timeout waiting for first flyover frame: ${e.message.split('\n')[0]}`); }

  let cpu = null;
  if (cpuProfile) {
    const { profile } = await cdp.send('Profiler.stop');
    cpu = summarizeProfile(profile);
  }

  // Observe the flyover window (page clock), then wait for "visually complete".
  const firstFrame = await page.evaluate(() => window.__bench.marks.firstFlyoverFrame || null);
  if (firstFrame) {
    const now = await page.evaluate(() => performance.now());
    await page.waitForTimeout(Math.max(0, firstFrame + WINDOW_MS - now + 50));
  }
  // CDP monotonic clock (s) -> page clock (ms): calibrate on resource timing entries.
  const calib = async () => {
    const rt = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => [e.name, e.startTime]));
    const firstByUrl = new Map();
    for (const r of [...reqs.values()].sort((a, b) => a.start - b.start)) if (!firstByUrl.has(r.url)) firstByUrl.set(r.url, r.start);
    const diffs = [];
    const seen = new Set();
    for (const [name, st] of rt) { if (seen.has(name)) continue; seen.add(name); const c = firstByUrl.get(name); if (c != null) diffs.push(c * 1000 - st); }
    return median(diffs);
  };
  let offset = await calib();
  const toPage = (ts) => (ts == null || offset == null ? null : ts * 1000 - offset);

  let visuallyComplete = null, pendingAtEnd = 0;
  if (firstFrame && offset != null) {
    const cutoff = firstFrame + WINDOW_MS;
    const tEnd = Date.now() + SETTLE_MS;
    for (;;) {
      const watched = [...reqs.values()].filter((r) => toPage(r.start) <= cutoff);
      const pending = watched.filter((r) => r.end == null);
      if (!pending.length) {
        const done = watched.filter((r) => !r.failed);
        visuallyComplete = Math.max(firstFrame, ...done.map((r) => toPage(r.end)));
        break;
      }
      if (Date.now() > tEnd) { pendingAtEnd = pending.length; errors.push(`visually complete: ${pending.length} requests still pending after settle timeout`); break; }
      await page.waitForTimeout(200);
    }
  }
  if (trace) await browser.stopTracing();

  const pageData = await page.evaluate(() => {
    const g = window.__game || {};
    const rtDecoded = {};
    for (const e of performance.getEntriesByType('resource')) if (!(e.name in rtDecoded)) rtDecoded[e.name] = e.decodedBodySize;
    const nav = performance.getEntriesByType('navigation')[0];
    return {
      bench: window.__bench, rtDecoded,
      timings: g.timings, state: g.state, errors: (g.errors || []).slice(0, 20),
      loadStatsLog: g.loadStats?.log || null,
      imagery: g.ctx?.layers?.terrain?.imagery?.stats || null,
      nav: nav ? { responseEnd: nav.responseEnd, domContentLoaded: nav.domContentLoadedEventEnd, load: nav.loadEventEnd } : null,
      gl: (() => { try { const gl = g.ctx.renderer.getContext(); const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : 'webgl2'; } catch { return null; } })(),
    };
  });
  const heapNow = await cdp.send('Runtime.getHeapUsage').catch(() => null);
  let shot = null;
  if (runIdx === 0) {
    shot = path.join(OUT, `shot-${profName}-visually-complete.png`);
    await page.screenshot({ path: shot }).catch(() => { shot = null; });
  }
  await context.close();
  offset = offset ?? 0;

  // ---- per-request table (page clock)
  const base = `http://127.0.0.1:${PORT}/`;
  const requests = [...reqs.values()].filter((r) => r.url.startsWith('http')).map((r) => {
    const rel = r.url.startsWith(base) ? decodeURIComponent(r.url.slice(base.length).split('?')[0]) || 'index.html' : r.url;
    // dataReceived isn't emitted for every fetch (e.g. blob()): fall back to Resource Timing / Content-Length.
    const decoded = Math.max(r.decoded || 0, pageData.rtDecoded[r.url] || 0, !r.contentEncoding && r.end != null && !r.failed ? r.contentLength || 0 : 0);
    return {
      path: rel, type: r.type, status: r.status ?? null, mime: r.mime ?? null, contentEncoding: r.contentEncoding,
      start: r1(toPage(r.start)), ttfb: r1(toPage(r.ttfb)), end: r1(toPage(r.end)),
      dur: r.end != null ? r1((r.end - r.start) * 1000) : null,
      encoded: r.encoded ?? null, decoded, appDecoded: appDecodedSize(rel, decoded), failed: r.failed || null,
    };
  }).sort((a, b) => (a.start ?? 1e12) - (b.start ?? 1e12));

  const b = pageData.bench;
  const m = b.marks;
  const fcp = b.paints.find((p) => p.name === 'first-contentful-paint')?.t ?? null;
  const fp = b.paints.find((p) => p.name === 'first-paint')?.t ?? null;
  const ready = m.ready ?? null;
  const ff = m.firstFlyoverFrame ?? null;

  const sumB = (list, k) => list.reduce((s, r) => s + (r[k] || 0), 0);
  const beforeReady = requests.filter((r) => ready != null && r.end != null && r.end <= ready && !r.failed);
  const all = requests.filter((r) => !r.failed);
  const lt = b.longtasks;
  const ltBefore = lt.filter((t) => ready == null || t.start < ready);
  const ltWindow = lt.filter((t) => ff != null && t.start >= ff && t.start <= ff + WINDOW_MS);
  const frames = b.renders.map((x) => x[0]);
  const intervals = frames.slice(1).map((t, i) => t - frames[i]);
  const cpuMs = b.renders.map((x) => x[1]);
  const lastNetBeforeReady = beforeReady.length ? Math.max(...beforeReady.map((r) => r.end)) : null;

  return {
    profile: profName, run: runIdx, ok, gl: pageData.gl, state: pageData.state,
    metrics: {
      firstPaint: fp, loadingPaint: fcp, loadingInserted: r0(m.loadingInserted), loadingPaintedRaf: r0(m.loadingPainted),
      ready: r0(ready), firstFlyoverFrame: r0(ff), firstFlyoverPresented: r0(m.firstFlyoverPresented),
      visuallyComplete: r0(visuallyComplete), pendingAtEnd,
      domContentLoaded: r0(pageData.nav?.domContentLoaded),
      lastNetworkBeforeReady: r0(lastNetBeforeReady), mainThreadTailAfterNetwork: ready != null && lastNetBeforeReady != null ? r0(ready - lastNetBeforeReady) : null,
      requestsBeforeReady: beforeReady.length, requestsTotal: requests.length,
      bytesTransferredBeforeReady: sumB(beforeReady, 'encoded'), bytesDecodedBeforeReady: sumB(beforeReady, 'decoded'), bytesAppDecodedBeforeReady: sumB(beforeReady, 'appDecoded'),
      bytesTransferred: sumB(all, 'encoded'), bytesDecoded: sumB(all, 'decoded'), bytesAppDecoded: sumB(all, 'appDecoded'),
      longTasksBeforeReady: ltBefore.length, longTaskMsBeforeReady: ltBefore.reduce((s, t) => s + t.dur, 0),
      longTasksFlyover: ltWindow.length, longTaskMsFlyover: ltWindow.reduce((s, t) => s + t.dur, 0),
      frameIntervalMedian: r1(median(intervals)), frameIntervalP95: r1(pct(intervals, 0.95)), frameIntervalMax: r1(intervals.length ? Math.max(...intervals) : null),
      framesInWindow: frames.length, framesOver50ms: intervals.filter((x) => x > 50).length,
      renderCpuMedian: r1(median(cpuMs)), renderCpuP95: r1(pct(cpuMs, 0.95)),
      heapUsedAtReadyMB: b.heap.ready ? +(b.heap.ready.used / 1e6).toFixed(1) : null,
      heapUsedFirstFrameMB: b.heap.firstFrame ? +(b.heap.firstFrame.used / 1e6).toFixed(1) : null,
      heapUsedAfterWindowMB: b.heap.window ? +(b.heap.window.used / 1e6).toFixed(1) : (heapNow ? +(heapNow.usedSize / 1e6).toFixed(1) : null),
      drawCalls: b.firstFrameInfo?.calls ?? null, triangles: b.firstFrameInfo?.triangles ?? null,
    },
    firstFrameInfo: b.firstFrameInfo, states: b.states, longTasks: lt, timings: pageData.timings,
    loadStatsLog: pageData.loadStatsLog, imagery: pageData.imagery, requests, cpu, errors: [...errors, ...pageData.errors], shot, trace: tracePath,
  };
}

// V8 sampling profile -> self time by function and by file (whole profile ≈ navigation .. first flyover frame).
function summarizeProfile(profile) {
  const nodes = new Map(profile.nodes.map((n) => [n.id, n]));
  const self = new Map();
  for (let i = 0; i < profile.samples.length; i++) {
    const id = profile.samples[i];
    self.set(id, (self.get(id) || 0) + (profile.timeDeltas[i] || 0));
  }
  const byFn = new Map(), byFile = new Map();
  let total = 0;
  for (const [id, us] of self) {
    const n = nodes.get(id); const cf = n.callFrame;
    total += us;
    const file = cf.url ? cf.url.replace(/^https?:\/\/[^/]+\//, '') : `(${cf.functionName || 'native'})`;
    const fnKey = `${cf.functionName || '(anonymous)'}  ${file}${cf.url ? `:${cf.lineNumber + 1}` : ''}`;
    byFn.set(fnKey, (byFn.get(fnKey) || 0) + us);
    byFile.set(file, (byFile.get(file) || 0) + us);
  }
  const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, us]) => ({ name: k, ms: Math.round(us / 1000) }));
  return { totalMs: Math.round(total / 1000), topFunctions: top(byFn, 30), byFile: top(byFile, 25) };
}

// ------------------------------------------------------------------ main
fs.mkdirSync(OUT, { recursive: true });
const launchArgs = gpu
  ? ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=metal', '--enable-webgl', '--enable-precise-memory-info']
  : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--enable-precise-memory-info'];

const server = await startStaticServer({ root: DIST, port: PORT, cache: 'cold' });
log(`serving ${DIST} on ${server.url}`);
const results = { date: new Date().toISOString(), dist: DIST, query: QUERY, windowMs: WINDOW_MS, gpu, cpuThrottle: CPU_THROTTLE, runsPerProfile: RUNS, profiles: {} };
let browser;
try {
  browser = await chromium.launch({ headless: true, args: launchArgs });
  results.browser = browser.version();
  for (const p of profileNames) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) runs.push(await runOnce(browser, p, i, { trace: !!opt('trace', false) && i === 0 }));
    const keys = Object.keys(runs[0].metrics);
    const med = Object.fromEntries(keys.map((k) => [k, median(runs.map((r) => r.metrics[k]))]));
    // representative run = the one whose ready is the median
    const sorted = runs.slice().sort((a, b) => (a.metrics.ready ?? 1e12) - (b.metrics.ready ?? 1e12));
    const rep = sorted[(sorted.length - 1) >> 1];
    results.profiles[p] = { label: PROFILES[p].label, median: med, runs: runs.map((r) => ({ run: r.run, ok: r.ok, metrics: r.metrics, errors: r.errors })), representative: rep };
    log(`${p}: ready ${sec(med.ready)}, first frame ${sec(med.firstFlyoverFrame)}, visually complete ${sec(med.visuallyComplete)}, ${MB(med.bytesTransferred)} MB`);
  }
  if (opt('profile-cpu', false)) results.cpuProfile = (await runOnce(browser, 'fast', 99, { cpuProfile: true })).cpu;
} finally {
  await browser?.close();
  await server.close();
}

// ------------------------------------------------------------------ static size audit (what's in the build)
results.sizes = auditSizes();
function auditSizes() {
  const files = ['data/terrain/height.bin', 'data/roads/roads.json', 'data/roads/areas.bin.gz', 'data/buildings/buildings.bin.gz',
    'data/buildings/footprints.bin.gz', 'data/horizon/ring.webp', 'data/horizon/far.webp', 'data/horizon/buildings.bin.gz',
    'data/horizon/far.bin.gz', 'data/horizon/ring.bin.gz', 'data/imagery/overview.webp', 'data/props/props.json', 'data/roads/bridges.json'];
  const out = [];
  for (const f of files) {
    const p = path.join(DIST, f);
    if (!fs.existsSync(p)) continue;
    const buf = fs.readFileSync(p);
    const raw = f.endsWith('.gz') ? zlib.gunzipSync(buf) : buf;
    out.push({ path: f, onDisk: buf.length, raw: raw.length, gzip9: zlib.gzipSync(raw, { level: 9 }).length,
      brotli: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }).length });
  }
  const dirSize = (d) => { let n = 0, c = 0; if (!fs.existsSync(d)) return { bytes: 0, files: 0 }; for (const f of fs.readdirSync(d)) { const s = fs.statSync(path.join(d, f)); if (s.isFile()) { n += s.size; c++; } } return { bytes: n, files: c }; };
  return { files: out, imageryLow: dirSize(path.join(DIST, 'data/imagery/low')), imageryHigh: dirSize(path.join(DIST, 'data/imagery/high')) };
}

const stamp = results.date.replace(/[:.]/g, '-');
fs.writeFileSync(path.join(OUT, `bench-${stamp}.json`), JSON.stringify(results, null, 1));
fs.writeFileSync(path.join(OUT, 'latest.json'), JSON.stringify(results, null, 1));
fs.writeFileSync(path.join(OUT, MD_NAME), renderMarkdown(results));
log(`wrote ${path.join(OUT, `bench-${stamp}.json`)}, latest.json, ${MD_NAME}`);
console.log(JSON.stringify(Object.fromEntries(Object.entries(results.profiles).map(([k, v]) => [k, {
  loadingPaint: v.median.loadingPaint, ready: v.median.ready, firstFlyoverFrame: v.median.firstFlyoverFrame,
  visuallyComplete: v.median.visuallyComplete, MBtransferred: +MB(v.median.bytesTransferred), MBbeforeReady: +MB(v.median.bytesTransferredBeforeReady) }])), null, 1));

// ------------------------------------------------------------------ markdown
function renderMarkdown(R) {
  const L = [];
  const P = R.profiles;
  L.push(`# Load-time benchmark`, '', `${R.date} · Chromium ${R.browser} · ${R.gpu ? 'GPU (ANGLE Metal)' : 'SwiftShader'} · cold cache, fresh context per run · median of ${RUNS} runs${R.cpuThrottle > 1 ? ` · **CPU throttled ×${R.cpuThrottle}**` : ''}`,
    `Build: \`${R.dist}\`${R.query ? ` · query \`${R.query}\`` : ''} · served by tools/static-server.mjs (GitHub Pages-like: gzip text only, no-store)`, '');
  L.push('## Headline (median)', '', `| metric | ${Object.keys(P).map((k) => `${k}`).join(' | ')} |`, `|---|${Object.keys(P).map(() => '---:').join('|')}|`);
  const row = (name, f) => L.push(`| ${name} | ${Object.values(P).map((p) => f(p.median)).join(' | ')} |`);
  row('loading screen painted (FCP)', (m) => sec(m.loadingPaint));
  row('`__game.ready`', (m) => sec(m.ready));
  row('**first flyover frame** (goal < 20 s)', (m) => `**${sec(m.firstFlyoverFrame)}**`);
  row('visually complete (requests of first 10 s of flyover done)', (m) => sec(m.visuallyComplete));
  row('last byte before ready → ready (main-thread tail)', (m) => sec(m.mainThreadTailAfterNetwork));
  row('transferred before ready', (m) => `${MB(m.bytesTransferredBeforeReady)} MB (${m.requestsBeforeReady} req)`);
  row('transferred total (to visually complete)', (m) => `${MB(m.bytesTransferred)} MB`);
  row('decoded total (HTTP) / after app gunzip', (m) => `${MB(m.bytesDecoded)} / ${MB(m.bytesAppDecoded)} MB`);
  row('long tasks before ready (count / ms)', (m) => `${m.longTasksBeforeReady} / ${r0(m.longTaskMsBeforeReady)} ms`);
  row('long tasks in flyover window (count / ms)', (m) => `${m.longTasksFlyover} / ${r0(m.longTaskMsFlyover)} ms`);
  row('flyover frame interval median / p95 / max', (m) => `${m.frameIntervalMedian} / ${m.frameIntervalP95} / ${m.frameIntervalMax} ms`);
  row('frames > 50 ms in flyover window', (m) => `${m.framesOver50ms}`);
  row('render() CPU median / p95', (m) => `${m.renderCpuMedian} / ${m.renderCpuP95} ms`);
  row('JS heap at ready / after window', (m) => `${m.heapUsedAtReadyMB} / ${m.heapUsedAfterWindowMB} MB`);
  row('draw calls / triangles at t=0 flyover frame', (m) => `${m.drawCalls} / ${m.triangles != null ? (m.triangles / 1e6).toFixed(2) + ' M' : '—'}`);
  L.push('', 'Per-run values (ready / first frame / visually complete):', '');
  for (const [k, p] of Object.entries(P)) L.push(`- ${k}: ${p.runs.map((r) => `${sec(r.metrics.ready)} / ${sec(r.metrics.firstFlyoverFrame)} / ${sec(r.metrics.visuallyComplete)}`).join(' · ')}`);

  for (const [k, p] of Object.entries(P)) {
    const rep = p.representative;
    const reqs = rep.requests;
    const ready = rep.metrics.ready;
    L.push('', `## Waterfall — ${k} (${p.label}), representative run`, '');
    if (rep.timings) {
      const lay = Object.entries(rep.timings.layers || {}).sort((a, b) => b[1] - a[1]).map(([n, ms]) => `${n} ${ms}`).join(', ');
      const col = Object.entries(rep.timings.colliders || {}).sort((a, b) => b[1] - a[1]).map(([n, ms]) => `${n} ${ms}`).join(', ');
      L.push(`\`__game.timings\` (ms from main.js start; layers load in parallel after the heightfield): heightfield ${rep.timings.heightfield}, ready ${rep.timings.ready}`, '',
        `- layers: ${lay}`, `- colliders: ${col}`, '');
    }
    const fmtRow = (r) => `| ${r.path.length > 52 ? '…' + r.path.slice(-51) : r.path} | ${r.start ?? '—'} | ${r.ttfb ?? '—'} | ${r.end ?? '—'} | ${r.encoded != null ? (r.encoded / 1e3).toFixed(0) : '—'} | ${(r.decoded / 1e3).toFixed(0)} | ${r.appDecoded !== r.decoded ? (r.appDecoded / 1e3).toFixed(0) : ''} | ${r.contentEncoding || ''} | ${r.failed || (ready != null && r.end != null && r.end <= ready ? 'pre-ready' : '')} |`;
    const head = ['| request | start ms | ttfb ms | end ms | wire kB | decoded kB | after gunzip kB | enc | note |', '|---|---:|---:|---:|---:|---:|---:|---|---|'];
    L.push('### Top 20 by transferred size', '', ...head, ...reqs.slice().sort((a, b) => (b.encoded || 0) - (a.encoded || 0)).slice(0, 20).map(fmtRow), '');
    const finished = reqs.filter((r) => r.end != null);
    L.push('### Top 20 by finish time (latest first)', '', ...head, ...finished.slice().sort((a, b) => b.end - a.end).slice(0, 20).map(fmtRow), '');
    const gate = finished.filter((r) => ready != null && r.end <= ready && !r.failed).sort((a, b) => b.end - a.end).slice(0, 12);
    L.push(`### Requests gating ready (last to finish before ready at ${ready} ms)`, '',
      `Network for the ready path ends at ${rep.metrics.lastNetworkBeforeReady} ms; the remaining ${rep.metrics.mainThreadTailAfterNetwork} ms is main-thread work (parse, decode, geometry, GPU upload).`, '',
      ...head, ...gate.map(fmtRow), '');
    const dupCount = new Map();
    for (const r of reqs) if (ready != null && r.start != null && r.start <= ready) dupCount.set(r.path, (dupCount.get(r.path) || 0) + 1);
    const dups = [...dupCount].filter(([, n]) => n > 1);
    if (dups.length) {
      const wasted = dups.reduce((s2, [pth, n]) => s2 + (n - 1) * (reqs.find((r) => r.path === pth)?.encoded || 0), 0);
      L.push(`### Duplicate fetches before ready`, '', dups.map(([pth, n]) => `\`${pth}\` ×${n}`).join(' · ') + ` — ${MB(wasted)} MB wire wasted`, '');
    }
    // grouped by data folder
    const groups = new Map();
    for (const r of reqs) {
      const g = r.path.startsWith('data/') ? r.path.split('/').slice(0, r.path.startsWith('data/imagery/') ? 3 : 2).join('/') : (r.path.startsWith('assets/') ? 'assets (js/css)' : r.path);
      const e = groups.get(g) || { n: 0, wire: 0, decoded: 0, app: 0, firstStart: Infinity, lastEnd: 0, preReady: 0 };
      e.n++; e.wire += r.encoded || 0; e.decoded += r.decoded; e.app += r.appDecoded; e.firstStart = Math.min(e.firstStart, r.start ?? Infinity); e.lastEnd = Math.max(e.lastEnd, r.end ?? 0);
      if (ready != null && r.end != null && r.end <= ready) e.preReady++;
      groups.set(g, e);
    }
    L.push('### By group', '', '| group | requests (pre-ready) | wire MB | decoded MB | after gunzip MB | first start ms | last end ms |', '|---|---:|---:|---:|---:|---:|---:|',
      ...[...groups].sort((a, b) => b[1].wire - a[1].wire).map(([g, e]) => `| ${g} | ${e.n} (${e.preReady}) | ${MB(e.wire)} | ${MB(e.decoded)} | ${MB(e.app)} | ${r0(e.firstStart)} | ${r0(e.lastEnd)} |`), '');
    const lts = rep.longTasks.slice().sort((a, b) => b.dur - a.dur).slice(0, 12);
    L.push(`### Longest main-thread tasks (> 50 ms)`, '', lts.map((t) => `${t.dur} ms @ ${t.start}`).join(' · ') || 'none', '');
    if (rep.errors?.length) L.push('Errors: ' + rep.errors.slice(0, 5).map((e) => `\`${e.slice(0, 160)}\``).join(' · '), '');
  }
  if (R.cpuProfile) {
    L.push('## CPU profile (unthrottled, navigation → first flyover frame, self time)', '', `Total sampled: ${R.cpuProfile.totalMs} ms`, '',
      '| file | self ms |', '|---|---:|', ...R.cpuProfile.byFile.slice(0, 15).map((f) => `| ${f.name} | ${f.ms} |`), '',
      '| function | self ms |', '|---|---:|', ...R.cpuProfile.topFunctions.slice(0, 20).map((f) => `| \`${f.name}\` | ${f.ms} |`), '');
  }
  L.push('## Size audit (files in the build)', '', '| file | on disk | raw | gzip -9 | brotli 11 |', '|---|---:|---:|---:|---:|',
    ...R.sizes.files.map((f) => `| ${f.path} | ${MB(f.onDisk)} | ${MB(f.raw)} | ${MB(f.gzip9)} | ${MB(f.brotli)} |`),
    `| imagery/low (${R.sizes.imageryLow.files} files) | ${MB(R.sizes.imageryLow.bytes)} | | | |`,
    `| imagery/high (${R.sizes.imageryHigh.files} files, streamed) | ${MB(R.sizes.imageryHigh.bytes)} | | | |`, '');
  L.push('<!-- OPPORTUNITIES -->', '');
  return L.join('\n');
}
