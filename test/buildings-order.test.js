import test from 'node:test';
import assert from 'node:assert/strict';
import { orderBuildings, cellsWith } from '../src/world/buildings/order.js';

/** Two chunks of houses (12 triangles each, 0.1 m units) strewn over 250 m */
function town() {
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, n = 80, pos = new Uint16Array(n * 8 * 4), idx = new Uint32Array(n * 36), bld = [];
  const face = [0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7, 0, 1, 4, 4, 1, 5, 2, 3, 6, 6, 3, 7, 0, 2, 4, 4, 2, 6, 1, 3, 5, 5, 3, 7];
  for (let b = 0; b < n; b++) {
    const x = r() * 2300 + (b >= n / 2 ? 2500 : 0), z = r() * 2300;
    for (let v = 0; v < 8; v++) pos.set([x + (v & 1) * 100, (v >> 1 & 1) * 90, z + (v >> 2) * 120, 7], (b * 8 + v) * 4);
    face.forEach((f, i) => { idx[b * 36 + i] = b * 8 + f; }); bld.push(1000 + b, b * 12, 12);
  }
  return { m: { pos, idx, ranges: [[0, n * 18], [n * 18, n * 18]] }, bld, areas: Float32Array.from({ length: n * 12 }, (_, t) => (t % 5) + 0.5 * (t % 3)) };
}
const tri = (idx, t) => [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]].join();

test('buildings in order: each keeps its triangles, their areas and its chunk', () => {
  const { m, bld, areas } = town(), was = { idx: m.idx.slice(), bld: [...bld], areas: areas.slice() };
  const cells = orderBuildings(m, areas, bld, 0.1);
  let at = 0;
  for (let r = 0; r < bld.length; r += 3) {
    const [id, t0, n] = bld.slice(r, r + 3), w = 3 * (id - 1000), old = was.bld[w + 1];
    assert.equal(was.bld[w], id); assert.equal(n, was.bld[w + 2]); assert.equal(t0, at, 'one after the other'); at += n;
    assert.equal(t0 < 480, old < 480, 'the same chunk');
    for (let t = 0; t < n; t++) { assert.equal(tri(m.idx, t0 + t), tri(was.idx, old + t)); assert.equal(areas[t0 + t], was.areas[old + t]); }
  }
  assert.equal(new Set(bld.filter((_, i) => i % 3 === 0)).size, 80);
  at = 0;
  for (const { t0, t1, lo, hi } of cells) {
    assert.equal(t0, at); at = t1;
    for (let i = 3 * t0; i < 3 * t1; i++) for (let k = 0; k < 3; k++) { const v = m.pos[4 * m.idx[i] + k]; assert.ok(v >= lo[k] && v <= hi[k]); }
    assert.ok((hi[0] - lo[0]) * 0.1 < 48 + 14 && (hi[2] - lo[2]) * 0.1 < 48 + 14, 'a square and half a house on each side');
  }
  assert.equal(at, 960); assert.ok(cells.length > 20);
  // an index with the big triangles only
  const keep = (t) => areas[t] >= 2, out = [];
  for (let t = 0; t < 960; t++) if (keep(t)) out.push(m.idx[3 * t], m.idx[3 * t + 1], m.idx[3 * t + 2]);
  const part = cellsWith(cells, out, keep);
  let start = 0;
  for (const c of part.list) { assert.equal(c.start, start); start += c.count; for (let i = c.start; i < start; i++) assert.ok(m.pos[4 * out[i]] >= c.lo[0] && m.pos[4 * out[i]] <= c.hi[0]); }
  assert.equal(start, out.length); assert.equal(part.index, out);
});

test('buildings in order: left alone when a triangle belongs to no building', () => {
  const { m, bld, areas } = town(), was = m.idx.slice();
  assert.equal(orderBuildings(m, areas, bld.slice(3), 0.1), null);
  assert.deepEqual(m.idx, was);
});
