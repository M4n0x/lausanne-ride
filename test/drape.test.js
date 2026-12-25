// The streets' surface on the ground (src/world/roads/drape.js): fitting and thinning (w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Patch } from '../src/world/roads/drape.js';
import { Heightfield } from '../src/core/heightfield.js';

const N = 41, field = (h) => new Heightfield({ x0: 0, z0: 0, res: 2, cols: N, rows: N }, Float32Array.from({ length: N * N }, (_, k) => h((k % N) * 2, Math.floor(k / N) * 2)));
/** A street 6 m wide from x = 10 to 70, a row of points every 2 m. */
function street(hf, off = 0.006) {
  const p = new Patch(), n = 31;
  p.reset(60);
  for (let i = 0; i < n; i++) for (const t of [3, -3]) { const x = 10 + 2 * i, z = 40 + t; p.vert(x, z, hf.getHeight(x, z) + off, t, 2 * i, x, 40, i === 0 || i === n - 1 ? 1 : 0); }
  for (let i = 1; i < n; i++) { const a = 2 * i - 2, t = p.nt; p.tri(a, a + 2, a + 1, -1, t + 1, t - 1, 0); p.tri(a + 1, a + 2, a + 3, t, i < n - 1 ? t + 2 : -1, -1, 0); }
  p.fit(hf, (x, z) => hf.getHeight(x, z) + off, off);
  return p;
}
const tris = (p) => { const out = []; for (let t = 0; t < p.nt; t++) p.trim(t, (a, b, c) => out.push([a, b, c])); return out; };
/** m the ground stands over the surface at most. */
const over = (p, hf, T) => Math.max(...T.flatMap(([a, b, c]) => { const out = []; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12 - i; j++) { const f = i / 12, g = j / 12, at = (A) => A[a] * (1 - f - g) + A[b] * f + A[c] * g; out.push(hf.getHeight(at(p.x), at(p.z)) + p.off - at(p.y)); } return out; }));
const area = (p, T) => T.reduce((s, [a, b, c]) => s + Math.abs((p.x[b] - p.x[a]) * (p.z[c] - p.z[a]) - (p.x[c] - p.x[a]) * (p.z[b] - p.z[a])) / 2, 0);

test('thin: on an even slope only the corners are left, and the whole street is still there', () => {
  const p = street(field((x, z) => 400 + 0.05 * x + 0.02 * z));
  assert.ok(tris(p).length >= 60); p.thin();
  const T = tris(p);
  assert.equal(T.length, 2);
  assert.ok(Math.abs(area(p, T) - 360) < 1e-6, `${area(p, T)} m2`);
});

test('thin: on rough ground every triangle keeps the way round it had, no hole, no edge without its neighbour, the ground nowhere higher over it than the fit left it, or 4 cm', () => {
  const hf = field((x, z) => 400 + 0.04 * x + 0.05 * Math.sin(x * 1.7 + z) + 0.04 * Math.cos(z * 2.3 - x * 0.6)), p = street(hf), before = tris(p), was = over(p, hf, before);
  p.thin();
  const T = tris(p), edges = new Map();
  assert.ok(T.length < 0.85 * before.length, `${T.length} of ${before.length} triangles`);
  assert.ok(Math.abs(area(p, T) - 360) < 0.02 * 120, `${area(p, T)} m2`);
  for (const [a, b, c] of T) {
    assert.ok(((p.z[b] - p.z[a]) * (p.x[c] - p.x[a]) - (p.x[b] - p.x[a]) * (p.z[c] - p.z[a])) * p.sign > 0, 'turned over');
    for (const [u, v] of [[a, b], [b, c], [c, a]]) { assert.ok(!edges.has(`${u},${v}`), 'two triangles on one side of an edge'); edges.set(`${u},${v}`, 1); }
  }
  assert.ok(over(p, hf, T) < Math.max(0.04, was + 0.001), `${over(p, hf, T).toFixed(3)} m, ${was.toFixed(3)} m before`);
  // an edge without a twin lies on the outline of the street
  for (const k of edges.keys()) { const [u, v] = k.split(','); if (!edges.has(`${v},${u}`)) for (const q of [u, v]) assert.ok(Math.min(Math.abs(p.x[q] - 10), Math.abs(p.x[q] - 70), Math.abs(p.z[q] - 37), Math.abs(p.z[q] - 43)) < 0.021, 'a hole inside'); }
});

test('fit: a corner of the street down in a stair\'s opening costs no more of the street than the opening itself (w19: a hole of 2 m2 in the square beside the stair)', () => {
  // a piece of 1.6 x 1.6 m that no line of the grid crosses
  const flat = field(() => 400), hf = Object.create(flat), off = 0.006, p = new Patch(), at = [[30.2, 40.2], [31.8, 40.2], [30.2, 41.8], [31.8, 41.8]];
  hf.getHeight = (x, z) => flat.getHeight(x, z) - (x < 30.4 && z < 40.4 ? 1.5 : 0);
  p.reset(2);
  for (const [x, z] of at) p.vert(x, z, hf.getHeight(x, z) + off, z - 41, x - 30, x, 41, 1);
  p.tri(0, 2, 1, -1, 1, -1, 0); p.tri(1, 2, 3, 0, -1, -1, 0);
  assert.ok(p.y[0] < 399, 'no corner in the opening');
  const all = () => { const T = tris(p); assert.ok(area(p, T) > 2.56 - 0.15, `${area(p, T).toFixed(2)} of 2.56 m2`); return T.length; };
  p.fit(hf, (x, z) => hf.getHeight(x, z) + off, off); all();
  p.thin(); assert.ok(all() < 40);
});
