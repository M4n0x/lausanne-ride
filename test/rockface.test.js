// Stones drawn by a shader (src/world/walls/rockface.js): the light on their faces, its function run here as JavaScript. The base of the former hotel at the Avenue Louis-Ruchonnet 1 is of flat squared stones (photograph of December 2019: mottled faces in pale
// joints, no ridge and no crease in them); the walls at the Escaliers des Grandes-Roches and the piers of the Pont Charles-Bessières have rough faces, with shade under their ridges (photographs of May 2020). The creases of those ran over the flat stones as
// dark curls, like the tracks of worms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROCKFACE } from '../src/world/walls/rockface.js';

const fract = (v) => v - Math.floor(v), mix = (a, b, t) => a + (b - a) * t, smoothstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const rfH = (x, y) => { let q = [fract(x * 0.1031), fract(y * 0.1031), fract(x * 0.1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map((v) => v + d); return fract((q[0] + q[1]) * q[2]); };
const rfN = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = (v) => v * v * (3 - 2 * v), f = s(x - i), g = s(y - j); return mix(mix(rfH(i, j), rfH(i + 1, j), f), mix(rfH(i, j + 1), rfH(i + 1, j + 1), f), g); };
const light = (() => { // float rfLight(float rough, float up, float h, float crease, float big, float mid, float fine, float grain)
  const i = ROCKFACE.indexOf('float rfLight('), names = ROCKFACE.slice(ROCKFACE.indexOf('(', i) + 1, ROCKFACE.indexOf(')', i)).split(',').map((s) => s.trim().split(' ')[1]), a = ROCKFACE.indexOf('{', i), b = ROCKFACE.indexOf('\n}', a);
  const f = new Function(...names, 'smoothstep', 'mix', ROCKFACE.slice(a + 1, b).replace(/\bfloat /g, 'let ')); return (o) => f(...names.map((n) => { assert.ok(n in o, `rfLight asks for ${n}`); return o[n]; }), smoothstep, mix);
})();
/** Light at 6000 places of many stones; rough 0 (flat) to 1. */
const faces = (rough, creased = true) => Array.from({ length: 6000 }, (_, k) => {
  const x = 3 + fract(k * 0.7548777) * 40, y = 5 + fract(k * 0.5698403) * 40, up = fract(k * 0.3819), big = rfN(4 * x, 6 * y), mid = rfN(11 * x, 15 * y), fine = rfN(34 * x, 34 * y), grain = rfN(90 * x, 90 * y);
  const across = fract(k * 0.2247), rim = smoothstep(0.01, 0.06, Math.min(Math.min(across, 1 - across) * 0.44, Math.min(up, 1 - up) * 0.25)); // (a stone of 0.44 x 0.25 m is round at its edges, 5 cm wide)
  return light({ rough, up, h: rim * (0.35 + 0.9 * big + 0.84 * Math.abs(mid - 0.5) + 0.14 * fine), crease: creased ? 1 - smoothstep(0.015, 0.1, Math.abs(rfN(5 * x + 50, 8.5 * y + 50) - 0.5)) : 0, big, mid, fine, grain });
});
const mean = (L) => L.reduce((a, b) => a + b, 0) / L.length, dark = (L) => L.filter((v) => v < 0.76).length / L.length;

test('stones: flat squared ones have no dark creases, only a mottled face; rough ones keep the shade under their ridges', () => {
  const flat = faces(0), rough = faces(1); assert.ok(dark(rough) > 0.04, `rough: ${(100 * dark(rough)).toFixed(1)} % in the shade of a ridge`); assert.ok(dark(flat) < 0.01, `flat: ${(100 * dark(flat)).toFixed(1)} % as dark as a crease`);
  faces(0, false).forEach((v, i) => assert.equal(v, flat[i], 'a crease shows on a flat stone')); const m = mean(flat), spread = Math.sqrt(mean(flat.map((v) => (v - m) ** 2))); assert.ok(spread > 0.05 && spread < 0.13, `mottled, not blank: ${spread.toFixed(3)}`);
});

test('stones: both kinds have the light of the wall in the mean, so that a wall does not change its tone from near to far', () => {
  for (const r of [0, 1]) { const m = mean(faces(r)); assert.ok(Math.abs(m - 1) < 0.04, `${r ? 'rough' : 'flat'}: mean light ${m.toFixed(3)}`); }
});

test('stones: the base of the former hotel is of flat ones: its joints hardly wander, and that is what makes a stone flat', () => {
  assert.match(ROCKFACE, /rfLight\(smoothstep\(0\.1, 0\.4, loose\)/); const s = readFileSync(new URL('../src/world/hero-palud/index.js', import.meta.url), 'utf8'), m = s.match(/rockFace\(vSUv, pw, vec4\(0\.28, [^)]*\), ([0-9.]+)\)/); assert.ok(m && +m[1] < 0.1, `joints of the base wander by ${m?.[1]} of a course`);
});
