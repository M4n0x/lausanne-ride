// The forecourt of the Olympic Museum (w19, report 122): one rides from the quay up to the doors and back, slabs and steps lie on the levels of the laser, nothing stands in the way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadWorld } from '../src/robot/load-world.js';
import { COURT, courtColliders, canalRing } from '../src/world/hero-lakeside/olympic-court.js';
import { buildSite } from '../src/world/hero-lakeside/models.js';
import { localFrame, inside } from '../src/world/hero-lakeside/kit.js';

const W = await loadWorld(), site = JSON.parse(fs.readFileSync(new URL('../public/data/hero-lakeside/lakeside.json', import.meta.url))).sites.find((s) => s.key === 'museum');
const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg), H = (x, z) => W.heightfield.getHeight(x, z), at = (a, b) => H(...LF.W(a, b));

test('the forecourt lies on the levels of the laser of 2025: before the doors, below the steps, the court with the flame', () => {
  for (const [a, b, y] of [[26.5, 49, 394.05], [26.5, 58, 394.05], [24, 64, 394.05], [29, 68, 394.05], [44, 59, 394.05], [20, 73.5, 393.35], [30, 74, 393.33], [38, 66, 393.4], [46, 66, 393.4], [27, 79, 392.65], [30, 83, 392.4], [28, 88, 392.1]]) {
    assert.ok(Math.abs(at(a, b) - y) < 0.12, `a ${a} b ${b}: ${at(a, b).toFixed(2)}, the laser ${y}`);
  }
});

test('from the way through the park up to the doors and back: no ledge, nothing in the way, on three lines', () => {
  for (const a of [26, 27.5, 29.5]) for (const back of [0, 1]) {
    let y = null;
    for (let k = 0; k <= 480; k++) {
      const b = back ? 48 + k * 0.1 : 96 - k * 0.1, [x, z] = LF.W(a, b), n = W.world.groundAt(x, z, y ?? H(x, z), {}).y;
      if (y !== null) assert.ok(Math.abs(n - y) < 0.25, `a ${a} b ${b.toFixed(1)}: from ${y.toFixed(2)} to ${n.toFixed(2)}`);
      assert.ok(!W.world.collide(x, z, 0.35, n, {}).hit, `a ${a} b ${b.toFixed(1)}: something stands in the way`);
      y = n;
    }
  }
});

test('from the quay up both stairs to the doors, and down again: no ledge of more than a step, nothing in the way', () => {
  const P = [[-50.6, 751], [-49.3, 747.6], [-47.2, 742.1], [-45.2, 738.4], [-41.2, 727.7], [-39.8, 722], [-37.4, 716.4], [-33.6, 707], [-28.1, 693.2], [-25.1, 685.9], [-23, 680.6], [-22.2, 678.7], LF.W(28.3, 94.4), LF.W(28, 80), LF.W(27, 70), LF.W(26.5, 48)];
  for (const way of [P, [...P].reverse()]) {
    let y = null;
    for (let i = 0; i + 1 < way.length; i++) {
      const [a, b] = [way[i], way[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
      for (let k = 0; k < n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, g = W.world.groundAt(x, z, y ?? H(x, z), {}).y, at = `${x.toFixed(1)}, ${z.toFixed(1)}`;
        if (y !== null) assert.ok(Math.abs(g - y) < 0.25, `${at}: from ${y.toFixed(2)} to ${g.toFixed(2)}`);
        assert.ok(!W.world.collide(x, z, 0.3, g, {}).hit, `${at}: something stands in the way`);
        y = g;
      }
    }
  }
});

test('slabs lie on the ground: no corner under it, none more than 11 cm over it (where the 2 m ground has a fold), most of them within 4 cm, in the court with the flame up to its wall', () => {
  const p = buildSite(site, 'near', H).parts.granite.pos, on = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map(([a, b]) => LF.W(a, b)), R = COURT.slabs.map(on);
  let n = 0, flat = 0;
  for (let i = 0; i < p.length; i += 9) {
    const m = [0, 2].map((c) => (p[i + c] + p[i + 3 + c] + p[i + 6 + c]) / 3), up = [1, 4, 7].map((c) => p[i + c]);
    if (Math.max(...up) - Math.min(...up) > 0.4 || !R.some((r) => inside(r, ...m)) || COURT.pools.some((q) => inside(on(q), ...m))) continue;
    for (const c of [0, 3, 6]) { const d = p[i + c + 1] - H(p[i + c], p[i + c + 2]); if (d < -0.3 || d > 0.6) continue; if (d < 0.04) flat++; assert.ok(d > 0 && d < 0.11, `${p[i + c].toFixed(1)}, ${p[i + c + 2].toFixed(1)}: ${d.toFixed(3)} m`); n++; }
  }
  assert.ok(n > 1000, `${n} corners`);
  assert.ok(flat > 0.66 * n, `${flat} of ${n} within 4 cm`);
});

test('a slab has one shade: its two halves share their normal', () => {
  const { pos: P, nrm: N } = buildSite(site, 'near', H).parts.granite, up = (i) => N[9 * i + 1] > 0.9, same = (i, j) => [0, 1, 2].every((k) => Math.abs(N[9 * i + k] - N[9 * j + k]) < 1e-6);
  const key = (i, v) => [0, 1, 2].map((k) => P[9 * i + 3 * v + k].toFixed(4)).join(); let slabs = 0, folds = 0;
  for (let i = 0; i + 1 < P.length / 9; i++) { // (halves follow one another and have two corners in common)
    const a = [0, 1, 2].map((v) => key(i, v)); if (!up(i) || !up(i + 1) || [0, 1, 2].filter((v) => a.includes(key(i + 1, v))).length !== 2) continue;
    slabs++; if (!same(i, i + 1)) folds++;
  }
  assert.ok(slabs > 400 && folds === 0, `${folds} of ${slabs} slabs folded`);
});

test('columns stand in the four pools, eight of them, and everything that stops a rider keeps the way of 8 m free', () => {
  assert.equal(COURT.columns.length, 8);
  for (const [a, b] of COURT.columns) assert.ok(COURT.pools.some((p) => a - COURT.r > p[0] - 0.3 && a + COURT.r < p[2] + 0.3 && b > p[1] && b < p[3]), `column ${a}, ${b}`);
  for (const s of courtColliders(site, H)) {
    const P = s.circle ? [[s.circle[0], s.circle[1]]] : Array.from({ length: s.ring.length / 2 }, (_, i) => [s.ring[2 * i], s.ring[2 * i + 1]]);
    for (const q of P) { const [a, b] = LF.L(...q); assert.ok(!(a > 22.5 && a < 30.5 && b > 47 && b < 96), s.id); }
  }
  const R = canalRing(0); // the terrace beside the canal stays free, too
  assert.equal(R.length, 4);
});

test('the mapped steps in the meadow are gone, and the wall of the terrace above it is in one piece', () => {
  assert.ok(!W.heightfield.pits.flights.some((f) => f.id === 339247312));
  for (const [x, z] of [[21.5, 700.2], [25.5, 701.8]]) assert.ok(Math.abs(H(x, z) - 390.4) < 0.25, `terrace at ${x}, ${z}: ${H(x, z).toFixed(2)}`);
  for (const [x, z] of [[20.5, 704.6], [24.5, 706.2]]) assert.ok(Math.abs(H(x, z) - 388.05) < 0.35, `foot at ${x}, ${z}: ${H(x, z).toFixed(2)}`);
});

test('the four flights of the forecourt are as wide as on the aerial photo', () => {
  for (const [id, w] of [[1494542518, 8.3], [151, 10.4], [1494542504, 5.7], [1202852499, 14]]) assert.equal(W.heightfield.pits.flights.find((f) => f.id === id)?.w, w, String(id));
});
