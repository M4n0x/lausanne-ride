// prof.mjs <build> <ride|flight> <secs>: CPU profile of the frames > 34 ms after ready, by module; programs first used while drawing. SERVE=<folder the server serves> (source maps; build with minify off)
import { launch, withLock } from './lib.mjs'; import fs from 'node:fs'; import { SourceMap } from 'node:module'; import path from 'node:path';
const maps = new Map(); const where = (n) => { const u = n.callFrame.url; if (!/assets\//.test(u)) return ''; const f = path.join(process.env.SERVE || 'serve', new URL(u).pathname + '.map'); if (!maps.has(f)) maps.set(f, fs.existsSync(f) ? new SourceMap(JSON.parse(fs.readFileSync(f))) : null); const e = maps.get(f)?.findEntry(n.callFrame.lineNumber, n.callFrame.columnNumber); return e?.originalSource ? e.originalSource.replace(/^.*?(src|node_modules)\//, '').replace('world/', '') + ':' + (e.originalLine + 1) : ''; };
const [,, build, mode='ride', secs='4', size='1728x1117@2'] = process.argv; const [, w, h, dpr] = size.match(/(\d+)x(\d+)@([\d.]+)/).map(Number);
const b = await launch(); const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
await p.addInitScript(() => { const P = WebGL2RenderingContext.prototype; window.__first = []; const used = new WeakSet(); const f = P.getProgramParameter;
  P.getProgramParameter = function (g, k) { const t = performance.now(); const r = f.call(this, g, k); if (k === this.ACTIVE_UNIFORMS && !used.has(g)) { used.add(g); const st = new Error().stack; if (window.__game?.ready && /renderBufferDirect/.test(st)) { const s = this.getAttachedShaders(g).map((x) => this.getShaderSource(x)).find((x) => /gl_FragCoord|pc_fragColor|out /.test(x)) || ''; const o = window.__game.ctx.renderer; window.__first.push([g, Math.round(t), +(performance.now() - t).toFixed(1), (/SHADER_NAME (.*)/.exec(s)?.[1] || '?') + '/' + (/SHADER_TYPE (.*)/.exec(s)?.[1] || '?')]); } } return r; };
  window.__fr = []; let last = 0; const raf = requestAnimationFrame.bind(window); const beat = (t) => { window.__fr.push([t, t - last]); last = t; raf(beat); }; raf(beat); });
await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
const R = await withLock(async () => { await cdp.send('Profiler.start'); const t0 = null;
  await p.goto(`http://127.0.0.1:4314/${build}/?nohud&dynres${mode === 'ride' ? '&skipIntro' : ''}`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 20000, polling: 20 });
  if (mode === 'ride') await p.evaluate(() => { window.__game.ctx.player.inputOverride = { throttle: 0.7, steer: 0, brake: 0 }; });
  await p.waitForTimeout(secs * 1000); const r = await p.evaluate(() => { const t = performance.now(); performance.mark('x'); return { now: t, origin: performance.timeOrigin, ready: performance.getEntriesByName('ca:ready')[0].startTime, first: window.__first.map(([g, ...x]) => { const R = window.__game.ctx.renderer, P = R.info.programs.find((q) => q.program === g), n = new Set(); window.__game.ctx.scene.traverse((o) => { for (const m of [o.material, o.customDepthMaterial].flat()) if (m && [...(R.properties.get(m).programs?.values() || [])].includes(P)) { let a = o, k = []; while (a && k.length < 4) { if (a.name) k.push(a.name); a = a.parent; } n.add(k.join('<') + '#' + (m.name || m.type)); } }); x[2] += ' {' + [...n].slice(0, 3).join('; ') + '}' + (P ? ' clip' + P.cacheKey.split(',').slice(-60, -50).join('') : ' gone'); return x; }), fr: window.__fr }; });
  r.prof = (await cdp.send('Profiler.stop')).profile; return r; });
await b.close();
const { prof } = R; const off = prof.endTime / 1000 - R.now; // end of the profile ≈ now
const nodes = new Map(prof.nodes.map((n) => [n.id, n])); for (const n of prof.nodes) for (const c of n.children || []) nodes.get(c).parent = n;
let t = prof.startTime / 1000; const S = prof.samples.map((id, i) => { t += prof.timeDeltas[i] / 1000; return [t - off, id]; });
const name = (n) => (n.nm ??= `${n.callFrame.functionName || 'anon'}@${where(n)}`);
console.log(build, 'ready', Math.round(R.ready), 'first uses while drawing:', R.first.map(([t, d, n]) => `+${((t - R.ready) / 1000).toFixed(2)} ${d}ms ${n}`).join(' | '));
for (const [ft, dt] of R.fr.filter(([t, d]) => t - d > R.ready - 20 && d > 34)) {
  const T = new Map(), se = new Map(); let busy = 0;
  // the work that made this frame late ran between its predecessor and it
  for (let i = 1; i < S.length; i++) { const [ts, id] = S[i]; if (ts < ft - dt || ts > ft) continue; const d = ts - S[i - 1][0]; const n = nodes.get(id); if (/^\((idle|program|root)/.test(name(n))) { se.set(name(n), (se.get(name(n)) || 0) + d); continue; } busy += d;
    se.set(name(n), (se.get(name(n)) || 0) + d); const seen = new Set(); for (let x = n; x; x = x.parent) { const k = name(x); if (/node_modules|three/.test(k)) continue; if (!seen.has(k)) { seen.add(k); T.set(k, (T.get(k) || 0) + d); } } }
  const top = (m, n) => [...m].sort((a, z) => z[1] - a[1]).slice(0, n).filter((x) => x[1] > 3).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
  console.log(`+${((ft - R.ready) / 1000).toFixed(2)}s dt ${dt.toFixed(0)} js ${busy.toFixed(0)}\n   total: ${top(T, 16)}\n   self: ${top(se, 7)}`);
}
