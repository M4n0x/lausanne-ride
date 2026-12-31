// Loose leaves (w36): the vine over the terrace before the Avenue Louis-Ruchonnet 3 was one closed skin of leaves and looked like a green sheet laid over it; on the photograph of November 2019 its edge is ragged, single shoots hang from it and one looks through. A sheet of loose
// leaves says corner by corner how many of its leaves are missing. The shader's own functions run here as JavaScript.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOSE, looseLeaves } from '../src/world/walls/loose-leaves.js';

const fract = (v) => v - Math.floor(v), mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), vec2 = (x, y) => ({ x, y });
const wH = ({ x, y }) => { let q = [fract(x * 0.1031), fract(y * 0.1031), fract(x * 0.1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map((v) => v + d); return fract((q[0] + q[1]) * q[2]); };
const wN = ({ x, y }) => { const i = Math.floor(x), j = Math.floor(y), s = (v) => v * v * (3 - 2 * v), f = s(x - i), g = s(y - j); return mix(mix(wH(vec2(i, j)), wH(vec2(i + 1, j)), f), mix(wH(vec2(i, j + 1)), wH(vec2(i + 1, j + 1)), f), g); };
const LIB = { wH, wN, fract, mix, clamp, vec2, vec3: (x, y, z) => ({ light: x, high: y, cover: z }), float: (v) => v, floor: Math.floor, abs: Math.abs, max: Math.max, sin: Math.sin, cos: Math.cos, asin: Math.asin, step: (e, v) => (v < e ? 0 : 1), smoothstep: (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); } };
const js = LOOSE.replace(/float\((k [&>]+ 1)\)/g, '($1)').replace(/(float|vec3) (\w+)\(([^)]*)\) \{/g, (m, t, name, args) => `function ${name}(${args.replace(/\b(float|vec2) /g, '')}) {`).replace(/\b(float|int) /g, 'let ');
const leaf = new Function(...Object.keys(LIB), `${js}\nreturn wLoose;`)(...Object.values(LIB));
/** Mean of what(leaf) over a sheet of 30 × 30 m. */
const over = (pw, gone, what, n = 24000) => { let s = 0; for (let i = 0; i < n; i++) s += what(leaf(vec2(3 + 30 * fract(i * 0.754877666), 5 + 30 * fract(i * 0.569840291)), pw, gone)); return s / n; };

test('loose leaves: with none missing the sheet is closed, with all missing nothing is left, at every distance', () => {
  for (const pw of [0.001, 0.01, 0.04, 0.06, 0.1, 0.3]) { assert.equal(over(pw, 0, (l) => l.cover, 4000), 1, `closed at ${pw} m per pixel`); assert.ok(over(pw, 1, (l) => l.cover, 4000) < 0.02, `nothing at ${pw} m per pixel`); }
});

test('loose leaves: as much of the sheet is open from afar as close by; close by single leaves of a hand are missing, not holes with straight sides', () => {
  for (const gone of [0.2, 0.35, 0.5, 0.65, 0.8, 0.9]) { const near = over(0.002, gone, (l) => l.cover); for (const pw of [0.012, 0.04, 0.055, 0.09, 0.14, 0.3]) { const v = over(pw, gone, (l) => l.cover); assert.ok(Math.abs(v - near) < 0.045, `${gone} gone, ${pw} m per pixel: ${v.toFixed(3)} covered, ${near.toFixed(3)} close by`); } }
  const half = over(0.002, 0.5, (l) => l.cover); assert.ok(half > 0.3 && half < 0.5, `with half its leaves ${half.toFixed(2)} of the sheet are covered`);
  // along a line one meets leaves of 2 to 12 cm between gaps
  let runs = 0, on = false, len = 0; for (let x = 0; x < 60; x += 0.004) { const c = leaf(vec2(x, 7.3), 0.002, 0.7).cover > 0.5; if (c) len += 0.004; if (c && !on) runs++; on = c; } const w = len / runs; assert.ok(w > 0.02 && w < 0.09, `leaves ${(100 * w).toFixed(1)} cm across`);
});

test('loose leaves: a leaf is as light as those of the closed cover beside it, its edge is soft over one pixel', () => {
  const light = over(0.002, 0.6, (l) => (l.high > 0 ? l.light : 0)) / over(0.002, 0.6, (l) => (l.high > 0 ? 1 : 0)); assert.ok(light > 0.7 && light < 0.95, `mean light of a leaf ${light.toFixed(2)}`);
  const soft = over(0.012, 0.6, (l) => (l.cover > 0.05 && l.cover < 0.95 ? 1 : 0)); assert.ok(soft > 0.1 && soft < 0.6, `${soft.toFixed(2)} of the pixels lie on an edge`);
});

test('loose leaves: the material keeps to what the renderer asks of a cut-out one', () => {
  const m = looseLeaves({}), sh = { vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <normal_fragment_maps>' }; m.onBeforeCompile(sh);
  assert.ok(m.alphaToCoverage && m.customProgramCacheKey() !== 'leafy-v1'); assert.equal(sh.fragmentShader.split('if (a < 0.1) discard;').length, 2, 'exactly one line of the kind src/render/temporal.js replaces'); assert.match(sh.vertexShader, /1\.0 - length\(normal\)/);
});
