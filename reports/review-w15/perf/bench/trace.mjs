// trace.mjs <build> <ride|flight> <secs> [query] [WxH@dpr] [out.json]: programs linked after ready (who, why) and frames > 50 ms with what they did
import { launch, withLock } from './lib.mjs'; import fs from 'node:fs'; import { execSync } from 'node:child_process';
const [,, build, mode, secsS, query = '', size = '1728x1117@2', out] = process.argv; const secs = Number(secsS);
const [, w, h, dpr] = size.match(/(\d+)x(\d+)@([\d.]+)/).map(Number);
const port = process.env.PORT || 4314;
const base = process.env.URL || `http://127.0.0.1:${port}/${build}/`;
const url = `${base}?nohud&dynres${mode === 'ride' ? '&skipIntro' : ''}${query ? '&' + query : ''}`;
const init = (nonce) => {
  const P = WebGL2RenderingContext.prototype, T = (window.__T = { progs: [], frames: [], cur: {}, src: new WeakMap(), sh: new WeakMap(), uploads: 0 });
  if (nonce) { const f = P.shaderSource; P.shaderSource = function (sh, src) { // a first visit: macOS keeps compiled Metal shaders between runs
    const i = src.lastIndexOf('}'), n = (nonce * 1e-30).toExponential(9), out = /\bout\s+(?:highp\s+|mediump\s+)?vec4\s+(\w+)/.exec(src)?.[1];
    const add = this.getShaderParameter(sh, this.SHADER_TYPE) === this.VERTEX_SHADER ? `gl_Position.x += ${n};` : out ? `${out}.x += ${n};` : ''; return f.call(this, sh, i > 0 && add ? src.slice(0, i) + add + src.slice(i) : src); }; }
  const now = () => performance.now(); let depth = 0;
  const wrap = (k, extra) => { const f = P[k]; if (!f) return; P[k] = function (...a) { const t = now(); depth++; let r; try { r = f.apply(this, a); } finally { depth--; } if (!depth) { const d = now() - t; T.cur[k] = (T.cur[k] || 0) + d; T.cur[k + 'N'] = (T.cur[k + 'N'] || 0) + 1; } extra?.(a, r, now() - t); if (!depth && now() - t > 12 && window.__game?.ready) (T.slow ||= []).push([Math.round(now()), k, Math.round(now() - t), typeof a[3] === 'number' && k.startsWith('tex') ? a.slice(1, 7).map((x) => (typeof x === 'object' ? (x?.width ? x.width + 'x' + x.height : 'o') : x)).join(',') : '', new Error().stack.split('\n').slice(2, 12).map((s) => /at (?:Object\.)?([\w$.<>]+)/.exec(s)?.[1]).join('<')]); return r; }; };
  for (const k of ['bufferData', 'bufferSubData', 'texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'generateMipmap', 'compileShader', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'getUniformLocation', 'getActiveAttrib', 'getAttribLocation', 'readPixels', 'renderbufferStorageMultisample', 'getError', 'fenceSync', 'clientWaitSync', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'getExtension', 'getParameter', 'getQueryParameter']) wrap(k);
  wrap('shaderSource', ([s, src]) => T.src.set(s, src));
  wrap('attachShader', ([p, s]) => { const l = T.sh.get(p) || []; l.push(s); T.sh.set(p, l); });
  wrap('getProgramParameter');
  wrap('linkProgram', ([p]) => {
    const src = (T.sh.get(p) || []).map((s) => T.src.get(s) || ''); const f = src[1] || '', v = src[0] || '';
    const cut = (s) => s.split('void main')[0];
    const defs = [...new Set([...(cut(v) + cut(f)).matchAll(/^\s*#define (\w+)(?: (.*))?$/gm)].map((m) => m[1] + (m[2] ? '=' + m[2].slice(0, 40) : '')))].filter((d) => !/^(PI|RECIP|EPS|saturate|whiteComp|varying|attribute|texture2D|gl_FragDepth|highp|PHONG)/.test(d));
    let hash = 0; for (const c of f + v) hash = (hash * 31 + c.charCodeAt(0)) | 0;
    T.progs.push({ t: now(), type: /SHADER_TYPE (.*)/.exec(f)?.[1], name: /SHADER_NAME (.*)/.exec(f)?.[1], defs, hash, len: f.length + v.length, stack: new Error().stack.split('\n').slice(3, 16).map((s) => s.trim()) });
  });
  const raf = window.requestAnimationFrame.bind(window); let last = 0, tag = -1;
  const beat = (t) => { if (last) T.frames.push({ t, dt: t - last, ...T.cur, state: window.__game?.state, f: window.__game?.frames }); T.cur = {}; last = t; raf(beat); }; raf(beat);
  new PerformanceObserver((l) => { for (const e of l.getEntries()) (T.long ||= []).push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
};
// other heavy jobs on this computer (film renders, other browsers) make frame times worthless: wait, and flag a disturbed run
const others = () => { try { return execSync(`pgrep -fl 'node render.mjs film|headless[_-]shell' | grep -v -- --type= | grep -v zsh`, { encoding: 'utf8' }).trim().split('\n').filter((l) => l && +l.split(' ')[0] !== own); } catch { return []; } };
let own = 0; for (let i = 0; others().length && i < (Number(process.env.QUIET) || 0); i++) await new Promise((r) => setTimeout(r, 1000));
const b = await launch(); own = Number(execSync(`pgrep -nf 'headless[_-]shell.*remote-debugging-pipe' || true`, { encoding: 'utf8' })) || 0;
let disturbed = 0; const watch = setInterval(() => { if (others().length) disturbed++; }, 2000); const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr }); const p = await ctx.newPage();
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.text().slice(0, 300)); });
await p.addInitScript(init, process.env.COLD ? 1 + Math.random() : 0);
const res = await withLock(async () => {
  await p.goto(url, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__game?.ready === true, null, { timeout: 20000, polling: 20 }).catch(async (e) => { console.log('NOT READY', errs.slice(0, 5), await p.evaluate(() => [window.__game?.errors, window.__game?.timings])); throw e; });
  if (mode === 'ride') await p.evaluate(() => { const S = window.__game.ctx.player; let i = 0; setInterval(() => { i++; const v = S.state.speed; S.inputOverride = { throttle: v > 9 ? 0 : 0.9, steer: v < 1 && i > 6 ? 0.9 : Math.sin(i / 7) * 0.35, brake: 0 }; }, 250); });
  await p.waitForTimeout(secs * 1000);
  return p.evaluate(() => { const T = window.__T, G = window.__game; return { ready: performance.getEntriesByName('ca:ready')[0].startTime, progs: T.progs, frames: T.frames, long: T.long || [], slow: T.slow || [], warm: G.warm && { ...G.warm }, state: G.state, errors: G.errors, n: G.ctx.renderer.info.programs.length, px: [G.ctx.renderer.domElement.width, G.ctx.renderer.domElement.height] }; });
});
clearInterval(watch); await b.close();
if (out) fs.writeFileSync(out, JSON.stringify(res));
const R = res.ready, late = res.progs.filter((x) => x.t > R), fr = res.frames.filter((f) => f.t > R).map((f) => (f.t - f.dt < R ? { ...f, dt: f.t - R } : f)); // the frame that spans `ready` counts from there
const d = fr.map((f) => f.dt).sort((a, z) => a - z), q = (x) => d[Math.min(d.length - 1, Math.floor(d.length * x))]?.toFixed(0);
console.log(`${build} ${mode} ${process.env.COLD ? 'cold' : 'warm'} ready ${R.toFixed(0)} | programs ${res.progs.length}, after ready ${late.length} | frames ${fr.length} med ${q(.5)} p99 ${q(.99)} max ${q(1)} | >50 ms: ${d.filter((x) => x > 50.5).length}, >33: ${d.filter((x) => x > 34).length} | state ${res.state} px ${res.px}${disturbed ? ` | DISTURBED by another job ${disturbed}x` : ''}`);
if (errs.length || res.errors.length) console.log('ERR', [...new Set([...errs, ...res.errors])].slice(0, 6));
if (res.warm) console.log('  warm', JSON.stringify(res.warm).slice(0, 900));
if (!process.env.BRIEF) {
  for (const [t, k, ms, what, st] of res.slow.sort((a, b) => b[2] - a[2]).slice(0, 14)) console.log(`  slow +${((t - R) / 1000).toFixed(2)}s ${k} ${ms} ms ${what} ${st.slice(0, 150)}`);
  console.log('  long tasks', res.long.filter(([t, d]) => t + d > R).map(([t, d]) => `+${((t - R) / 1000).toFixed(2)}:${d}`).join(' '));
  for (const f of [...fr].filter((f) => f.dt > 34).sort((a, z) => z.dt - a.dt).slice(0, 14)) console.log(`  +${((f.t - R) / 1000).toFixed(2)}s dt ${f.dt.toFixed(0)} ${f.state}`, Object.entries(f).filter(([k, v]) => typeof v === 'number' && !['t', 'dt', 'f'].includes(k) && !k.endsWith('N') && v > 1.5).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([k, v]) => `${k} ${v.toFixed(0)}×${f[k + 'N']}`).join('  '));
  if (process.env.PROGS) for (const x of late) { const same = res.progs.filter((y) => y.t < x.t && y.type === x.type && y.name === x.name).pop(); const diff = same ? [...x.defs.filter((k) => !same.defs.includes(k)).map((k) => '+' + k), ...same.defs.filter((k) => !x.defs.includes(k)).map((k) => '-' + k)].join(' ') : 'NEW'; console.log(`  P +${((x.t - R) / 1000).toFixed(2)}s ${x.type} "${x.name}" ${diff || 'same defines' + (same.hash === x.hash ? ', same source' : ', other source')}`); }
}
