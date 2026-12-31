// Wrought iron before the windows and round the balconies of the former hotel at the Avenue Louis-Ruchonnet 1, and the grooves in the plaster of its ground floor (w35). Both are drawn by a shader: seventy guards of scrolls are too many triangles, and lines
// of an iron finger's breadth are finer than a pixel from ten metres on. The functions of the shader run here as JavaScript. Measures: photograph of December 2019, laid flat (guards 0.47 m high and 1.28 m wide: two rails 0.08 m apart at the top, one at the
// bottom, scrolls to the left and to the right, a palmette in the middle; grooves every 0.3625 m), photographs of 1985 and 2024 for the balconies (upright bars, a row of rings between them, a top rail).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GUARD, IRONWORK, RAILING, ironwork } from '../src/world/walls/ironwork.js';
import { GROOVES, grooves } from '../src/world/walls/grooves.js';
import { barsShader } from '../src/core/bars.js';

const share = (L) => L.reduce((a, b) => a + b, 0) / L.length, range = (a, b, step) => { const out = []; for (let v = a; v <= b; v += step) out.push(v); return out; };
/** Share of iron over a box, in the picture of somebody for whom a pixel is `px` metres wide. */
const iron = (kind, [x0, x1], [y0, y1], px = 0.001, step = 0.004) => share(range(x0, x1, step).flatMap((x) => range(y0, y1, step).map((y) => ironwork([x, y], kind, px))));

test('ironwork: the guard of a window has two rails at the top, one at the bottom, scrolls beside a palmette, and is the same on both sides', () => {
  assert.match(IRONWORK, /float ironwork\(vec2 p, float kind, float px\)/); const { half: H, height: T } = GUARD; assert.ok(Math.abs(H - 0.64) < 0.02 && Math.abs(T - 0.47) < 0.02, `size ${H}, ${T}`);
  for (const y of [T - 0.01, T - 0.085, 0.012]) assert.ok(share(range(-H, H, 0.01).map((x) => ironwork([x, y], 3, 0.001))) > 0.97, `no rail at ${y}`); assert.ok(share(range(-H + 0.05, H - 0.05, 0.01).map((x) => ironwork([x, T - 0.045], 3, 0.001))) < 0.15, 'the two upper rails are one');
  for (let x = 0.01; x < H; x += 0.037) for (let y = 0.03; y < T; y += 0.031) assert.ok(Math.abs(ironwork([x, y], 3, 0.004) - ironwork([-x, y], 3, 0.004)) < 1e-6, `not the same on both sides at ${x}, ${y}`);
  const mid = iron(3, [-0.12, 0.12], [0.05, 0.36]), side = iron(3, [0.2, 0.6], [0.05, 0.36]); assert.ok(mid > 0.25 && mid < 0.6, `palmette: ${mid.toFixed(2)} iron`); assert.ok(side > 0.12 && side < 0.4, `scrolls: ${side.toFixed(2)} iron`); assert.ok(mid > 1.25 * side, 'the middle is the densest part');
  // a scroll: whoever walks along the middle of the panel crosses thin lines again and again
  const row = range(0.14, 0.6, 0.002).map((x) => ironwork([x, 0.16], 3, 0.0005) > 0.5); let lines = 0; row.forEach((v, i) => { if (v && !row[i - 1]) lines++; }); assert.ok(lines >= 3 && lines <= 8, `${lines} lines across a scroll`);
});

test('ironwork: the railing of a balcony has a top rail, a second one under it, upright bars and a row of rings', () => {
  const { unit: U, height: T } = RAILING; assert.ok(U > 0.3 && U < 0.6 && Math.abs(T - 1) < 0.05, `size ${U}, ${T}`);
  for (const y of [T - 0.012, 0.05]) assert.ok(share(range(0, 3 * U, 0.01).map((x) => ironwork([x, y], 4, 0.001))) > 0.97, `no rail at ${y}`);
  for (const x of [0.13, 0.3, 0.41]) for (const y of [0.2, 0.45, 0.6]) assert.ok(Math.abs(ironwork([x, y], 4, 0.004) - ironwork([x + 2 * U, y], 4, 0.004)) < 1e-6, 'it goes on evenly');
  const ring = iron(4, [0, 2 * U], [0.28, 0.58]), over = iron(4, [0, 2 * U], [T - 0.16, T - 0.04]); assert.ok(ring > 0.16 && ring < 0.5, `rings: ${ring.toFixed(2)} iron`); assert.ok(over < 0.7 * ring, `it is open under the top rail: ${over.toFixed(2)}`);
});

test('ironwork: from farther away the same share of iron is left, as a veil without waves', () => {
  for (const [kind, x, y] of [[3, [-0.6, 0.6], [0.03, 0.44]], [4, [0, 2 * RAILING.unit], [0.08, 0.94]]]) {
    const near = iron(kind, x, y); for (const px of [0.004, 0.012, 0.03, 0.06]) { const k = iron(kind, x, y, px); assert.ok(Math.abs(k / near - 1) < 0.35, `kind ${kind}, ${px} m a pixel: ${k.toFixed(2)} instead of ${near.toFixed(2)}`); }
    const far = range(x[0], x[1], 0.02).map((a) => share(range(y[0], y[1], 0.02).map((b) => ironwork([a, b], kind, 0.25)))), m = share(far); for (const v of far) assert.ok(Math.abs(v / m - 1) < 0.25, `kind ${kind}: from far away one column has ${v.toFixed(2)} iron, the mean is ${m.toFixed(2)}`);
  }
});

test('grooves: one in every unit, dark and a finger wide, the plaster between them plain; from far away an even tone', () => {
  assert.match(GROOVES, /vec2 grooves\(float y, float px\)/); const tone = (y, px) => grooves(y, px)[0], rise = (y, px) => grooves(y, px)[1];
  for (const n of [0, 1, 5, 8]) { assert.ok(tone(n, 0.002) < 0.75, `no groove at ${n}: ${tone(n, 0.002)}`); assert.ok(rise(n, 0.002) < rise(n + 0.5, 0.002) - 0.004, 'it is no groove, it stands out'); for (const e of [0.1, 0.3, 0.5, 0.7, 0.9]) assert.ok(tone(n + e, 0.002) > 0.97, `between them the plaster is plain, ${e}: ${tone(n + e, 0.002)}`); }
  const wide = share(range(0, 1, 0.001).map((y) => (tone(y, 0.002) < 0.85 ? 1 : 0))); assert.ok(wide > 0.04 && wide < 0.11, `width of a groove: ${(wide * 0.3625).toFixed(3)} m`);
  const mean = share(range(0, 1, 0.002).map((y) => tone(y, 0.002))); for (const px of [0.05, 0.15, 0.4, 1.2]) { const L = range(0, 1, 0.01).map((y) => tone(y, px)); assert.ok(Math.abs(share(L) - mean) < 0.03, `${px}: ${share(L).toFixed(3)} instead of ${mean.toFixed(3)}`); if (px > 0.35) { assert.ok(Math.max(...L) - Math.min(...L) < 0.02, `${px}: grooves finer than a pixel make waves`); assert.ok(Math.max(...range(0, 1, 0.01).map((y) => rise(y, px))) - Math.min(...range(0, 1, 0.01).map((y) => rise(y, px))) < 1e-4, `${px}: relief finer than a pixel`); } }
});

test('grooves: their relief goes before a groove is five pixels wide: in the low sun a slope of two or three pixels turned into a twisted rope', () => {
  const deep = (px) => Math.max(...range(0, 1, 0.002).map((y) => Math.abs(grooves(y, px)[1]))), wide = 0.074;
  assert.ok(deep(wide / 14) > 0.006, `close to it a groove is a groove: ${deep(wide / 14).toFixed(4)} m`); for (const n of [5, 4, 3, 2, 1]) assert.ok(deep(wide / n) < 0.0015, `${n} pixels wide: ${deep(wide / n).toFixed(4)} m deep`);
  for (const n of [5, 4, 3]) assert.ok(grooves(1, wide / n)[0] < 0.7, 'the dark line stays');
});

test('ironwork, grooves: the text of the shader says the same as its double in JavaScript', () => {
  const smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), fract = (v) => v - Math.floor(v), mix = (a, b, t) => a + (b - a) * t;
  const lib = { smoothstep, clamp, fract, mix, abs: Math.abs, min: Math.min, max: Math.max, vec2: (x, y) => ({ x, y }) }, body = (text, name) => { const i = text.indexOf(`${name}(`), a = text.indexOf('{', i); let depth = 0, k = a; do { depth += text[k] === '{' ? 1 : text[k] === '}' ? -1 : 0; k++; } while (depth); return text.slice(a + 1, k - 1).replace(/\bfloat /g, 'let '); };
  // (the three small functions work on pairs: written out here)
  const len = (q) => Math.hypot(q.x, q.y), less = (a, b) => ({ x: a.x - b.x, y: a.y - b.y }), dot = (a, b) => a.x * b.x + a.y * b.y;
  const iwCover = (d, hw, px) => Math.max(Math.min(hw, d + 0.5 * px) - Math.max(-hw, d - 0.5 * px), 0) / px, iwLine = (p, a, b) => { const q = less(p, a), d = less(b, a), t = clamp(dot(q, d) / dot(d, d), 0, 1); return len({ x: q.x - d.x * t, y: q.y - d.y * t }); }, iwArc = (p, c, r, m, k, e, g) => { const q = less(p, c), l = len(q); return dot(q, m) >= k * l ? Math.abs(l - r) : Math.min(len(less(p, e)), len(less(p, g))); };
  const all = { ...lib, iwCover, iwLine, iwArc }, iw = new Function('p', 'kind', 'px', ...Object.keys(all), body(IRONWORK, 'float ironwork')), gr = new Function('y', 'px', ...Object.keys(lib), body(GROOVES, 'vec2 grooves'));
  for (const px of [0.001, 0.01, 0.07, 0.3]) for (let i = 0; i < 400; i++) { const x = -0.8 + 1.6 * fract(i * 0.7548777), y = fract(i * 0.5698403); for (const k of [3, 4]) assert.ok(Math.abs(iw({ x, y }, k, px, ...Object.values(all)) - ironwork([x, y], k, px)) < 2e-3, `iron ${k} at ${x}, ${y}, ${px}`); const g = gr(12 * y, px, ...Object.values(lib)), h = grooves(12 * y, px); assert.ok(Math.abs(g.x - h[0]) < 1e-3 && Math.abs(g.y - h[1]) < 1e-4, `groove at ${y}, ${px}`); }
});

test('ironwork: the material of the railings draws it where its attribute says so, and stays as it was for everybody else', () => {
  const shader = (o) => { const m = {}; barsShader(m, o); const s = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <alphatest_fragment>\n#include <normal_fragment_maps>' }; m.onBeforeCompile(s); return { ...s, key: m.customProgramCacheKey() }; };
  const plain = shader({ code: 'pat', key: 'a' }), iron_ = shader({ code: 'pat', key: 'b', ornament: IRONWORK }); assert.ok(!plain.fragmentShader.includes('ironwork'), 'plain railings do not carry it'); assert.ok(iron_.fragmentShader.includes('float ironwork(vec2 p, float kind, float px)') && /if \(vJt > 2\.5\)/.test(iron_.fragmentShader), 'it is not drawn');
  assert.equal(iron_.vertexShader, plain.vertexShader); assert.notEqual(iron_.key, plain.key); for (const s of [plain, iron_]) { const t = s.fragmentShader; assert.equal(t.split('{').length, t.split('}').length, 'brackets'); assert.equal(t.split('if (a < 0.1) discard;').length, 2, 'the line temporal.js looks for: it changes the first only, a second one would keep the picture from settling'); }
});
