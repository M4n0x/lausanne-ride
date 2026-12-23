// 60 s ride through waypoints with inputOverride; frame intervals + what happened inside the slow frames
import { launch, open, withLock } from './lib.mjs';
import fs from 'node:fs';
const url = process.argv[2] || 'http://127.0.0.1:4300/?skipIntro&nohud&dynres'; const dpr = Number(process.argv[3] || 1); const secs = Number(process.argv[4] || 14);
const b = await launch(); const p = await open(b, url, { w: 1024, h: 640, dpr });
await p.evaluate(() => {
  const G = window.__game, r = G.ctx.renderer, gl = r.getContext();
  const F = (window.__F = { rows: [], on: false }); let cur = null;
  const acc = (k, fn) => function (...a) { const t = performance.now(); const v = fn.apply(this, a); if (cur) { cur[k] = (cur[k] || 0) + performance.now() - t; cur[k + 'N'] = (cur[k + 'N'] || 0) + 1; } return v; };
  for (const k of ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texSubImage3D', 'texStorage2D', 'generateMipmap', 'compileShader', 'linkProgram', 'getProgramParameter', 'getQueryParameter', 'readPixels', 'renderbufferStorageMultisample']) if (gl[k]) gl[k] = acc(k, gl[k]);
  for (const [n, l] of Object.entries(G.ctx.layers)) if (l && typeof l.update === 'function') l.update = acc('u:' + n, l.update);
  if (G.ctx.player?.update) G.ctx.player.update = acc('u:player', G.ctx.player.update);
  { const bs = gl.bufferSubData; gl.bufferSubData = function (t, o, d, s0, n) { const by = n !== undefined ? n * d.BYTES_PER_ELEMENT : d.byteLength; if (cur) { cur.upKB = (cur.upKB || 0) + by / 1024; } const T = performance.now(); bs.apply(this, arguments); if (F.on) { const k = (new Error().stack.match(/[a-zA-Z-]+-[\w-]{8}\.js/g) || []).join('<') + '|' + d.constructor.name + '|' + d.length; const e = (F.up ||= {})[k] ||= { n: 0, kb: 0, ms: 0 }; e.n++; e.kb += by / 1024; e.ms += performance.now() - T; } }; }
  const pr = G.post.render; G.post.render = acc('render', pr); const wr = G.ctx.layers.water?.reflection; if (wr) wr.render = acc('refl', wr.render);
  G.ctx._updates = G.ctx._updates.map((f, i) => acc('fn' + i, f));
  const raf = window.requestAnimationFrame.bind(window); let last = 0;
  window.requestAnimationFrame = (cb) => raf((t) => { const n0 = G.frames, s = performance.now(); const row = { t, dt: last ? t - last : 0 }; cur = row; cb(t); cur = null; row.js = performance.now() - s; if (G.frames !== n0) { last = t; row.scale = G.ctx.quality.renderScale; row.gpu = G.dynres.gpuMs; row.heap = performance.memory?.usedJSHeapSize; if (F.on) F.rows.push(row); } });
  new PerformanceObserver((l) => { for (const e of l.getEntries()) (F.long ||= []).push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
});
const LEGS = [['gare', [-268, -353, -2.1]], ['stfrancois', [-50, -608, 0.4]], ['flon', [-507, -806, 1.9]], ['oldtown', [-50, -842, 0.3]]];
const res = {};
await withLock(async () => {
  for (const [n, tp] of LEGS) {
    await p.evaluate((t) => window.__game.teleport(...t), tp); await p.waitForTimeout(600);
    await p.evaluate(() => { const S = window.__game.ctx.player; let i = 0; window.__F.rows = []; window.__F.on = true; S.inputOverride = { throttle: 0.9, steer: 0, brake: 0 };
      window.__iv = setInterval(() => { i++; const v = S.state.speed; S.inputOverride = { throttle: v > 9 ? 0 : 0.9, steer: v < 1 && i > 6 ? 0.9 : Math.sin(i / 7) * 0.35, brake: 0 }; }, 250); });
    await p.waitForTimeout(secs * 1000);
    res[n] = await p.evaluate(() => { clearInterval(window.__iv); window.__F.on = false; const s = window.__game.ctx.player.state; return { rows: window.__F.rows, end: [s.x, s.z] }; });
  }
});
res.up = await p.evaluate(() => window.__F.up);
res.long = await p.evaluate(() => window.__F.long);
await b.close();
fs.writeFileSync(process.argv[5] || 'ride.json', JSON.stringify(res));
const q = (a, f) => a[Math.min(a.length - 1, Math.floor(a.length * f))];
for (const [n] of LEGS) { const rows = res[n].rows.slice(1); const d = rows.map((r) => r.dt).sort((x, y) => x - y); const js = rows.map((r) => r.js).sort((x, y) => x - y);
  console.log(n.padEnd(11), `${rows.length} frames  dt med ${q(d, .5).toFixed(1)} p95 ${q(d, .95).toFixed(1)} p99 ${q(d, .99).toFixed(1)} max ${q(d, 1).toFixed(1)} | js med ${q(js, .5).toFixed(1)} p95 ${q(js, .95).toFixed(1)} p99 ${q(js, .99).toFixed(1)} max ${q(js, 1).toFixed(1)} | scale ${rows.at(-1).scale} gpuq ${rows.at(-1).gpu?.toFixed(1)}`);
  for (const r of [...rows].sort((x, y) => y.dt - x.dt).slice(0, 4)) console.log('    dt', r.dt.toFixed(0), 'js', r.js.toFixed(0), Object.entries(r).filter(([k, v]) => typeof v === 'number' && !['t', 'dt', 'js', 'scale', 'gpu', 'heap'].includes(k) && !k.endsWith('N') && v > 1).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(1)}${r[k + 'N'] > 1 ? '×' + r[k + 'N'] : ''}`).join('  ')); }

const N = LEGS.reduce((a, [n]) => a + res[n].rows.length, 0);
for (const [k, v] of Object.entries(res.up).sort((a, c) => c[1].kb - a[1].kb).slice(0, 14)) console.log((v.kb / N).toFixed(1).padStart(8), 'KB/frame', (v.ms / N).toFixed(3), 'ms/frame', (v.n / N).toFixed(2), 'calls/frame', k.slice(-60));
