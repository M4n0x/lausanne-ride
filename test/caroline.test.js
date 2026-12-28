// Rue Caroline 11 (w19, report 81, src/world/hero-palud/caroline.js): the house stands on columns, one goes along under it past the kiosk, the shops and the tax office; the canopy to the
// Place Bessières is open below. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder, rgb } from '../src/world/hero-palud/geom.js';
import { buildCaroline, crColliders, crOpen, walk, groundAt, CR } from '../src/world/hero-palud/caroline.js';

const hf = await Heightfield.load(), B = new Builder(); buildCaroline(B, { lod: 'near' });
const S = walk(CR.street), at = (e, c) => S.off(S.L - e, c), local = (x, z) => { let best = [Infinity]; for (let e = 0; e <= S.L; e += 0.1) { const p = at(e, 0), d = Math.hypot(p[0] - x, p[1] - z); if (d < best[0]) best = [d, e]; } return best; };
const T = Object.entries(B.parts).flatMap(([m, p]) => Array.from({ length: p.pos.length / 9 }, (_, i) => ({ m, v: p.pos.slice(9 * i, 9 * i + 9), col: p.col.slice(9 * i, 9 * i + 3) })));
const mid = ({ v }) => [(v[0] + v[3] + v[6]) / 3, (v[1] + v[4] + v[7]) / 3, (v[2] + v[5] + v[8]) / 3], is = (t, hex) => rgb(hex).every((k, i) => Math.abs(k - t.col[i]) < 1e-6);

test('Rue Caroline 11: 26 windows a floor to the street, five floors 3 m apart and a higher one', () => {
  const panes = T.filter((t) => t.m === 'glass' && mid(t)[1] > CR.soffit + 1).map((t) => ({ y: mid(t)[1], p: mid(t) })).filter(({ p }) => local(p[0], p[2])[0] < 0.6);
  for (let i = 0; i < 6; i++) { const y = 522.55 + 3 * i - (i > 4 ? 0.7 : 0), n = panes.filter((q) => q.y > y && q.y < y + 2.95 - (i > 4 ? 0 : 1)).length; assert.equal(n, 52, `floor ${i}: ${n / 2} windows`); }
});
test('the ground floor is open: floor above the terrain and level with the pavement, 2.4 m free, columns every 6.8 m', () => {
  for (let e = 0.5; e < S.L; e += 1.5) for (const c of [0.2, -0.8, -1.8, -2.8]) { const [x, z] = at(e, c), y = groundAt(e) + 0.03 + (CR.rise * Math.max(0, -c)) / CR.wall, g = hf.getHeight(x, z); assert.ok(g < y + 0.03, `ground through the floor at ${e}, ${c}: ${(g - y).toFixed(2)}`); if (c > 0) assert.ok(y - g < 0.12, `step to the pavement at ${e}: ${(y - g).toFixed(2)}`); assert.ok((e > CR.canopy.end ? CR.canopy.y0 : CR.soffit) - y > 2.3); }
  const C = crColliders().circles; assert.equal(C.length, 7); for (const { p, r } of C) { const d = local(...p); assert.ok(Math.abs(d[0] - 1.4) < 0.1 && r < 0.4, `${d}`); }
});
test('the kiosk with its blue board and goods, the house number and the plate of the tax office at the last door', () => {
  const near = (e0, e1, y0, y1) => T.filter((t) => { const p = mid(t), [d, e] = local(p[0], p[2]); return e > e0 && e < e1 && p[1] > y0 && p[1] < y1 && d > 2.5 && d < 4.8; }), k = near(25, 28.6, 517, 520.2);
  assert.ok(k.filter((t) => is(t, '#1f55a5')).length > 6 && new Set(k.map((t) => t.col.map((x) => x.toFixed(3)).join())).size > 9, 'kiosk'); const o = near(0, 3.6, 518.5, 521.2); assert.ok(o.filter((t) => is(t, '#1f55a5')).length >= 8, 'number 11 bis'); assert.ok(o.filter((t) => is(t, '#1d1f22')).length > 40, 'plate');
});
test('the open ground is cut from the collider of the block, and one gets along under the house to the wall of the shops', async () => {
  const patch = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/collider_patches.json', import.meta.url))).patches.filter((p) => p.op === 'cut' && p.ring && /caroline\.js/.test(p.why)); assert.deepEqual(patch.map((p) => [p.ring, p.over]), [[crOpen().house, CR.soffit], [crOpen().canopy, undefined]]);
  const world = new CollisionWorld(hf); for (const m of ['buildings', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
  let n = 0; for (let e = 1.5; e < 44; e += 0.5) { const [x, z] = at(e, -2.4), y = groundAt(e) + 0.2; assert.ok(Math.abs(world.groundAt(x, z, y + 0.6).y - y) < 0.15, `floor at ${e}`); assert.equal(world.collide(x, z, 0.3, y).hit, false, `blocked at ${e}`); n++; const [a, b] = at(e, -3.5); assert.equal(world.collide(a, b, 0.3, y).hit, true, `no shop wall at ${e}`); }
  assert.ok(n > 80); const [x1, z1] = at(20, 0); assert.equal(world.collide(x1, z1, 0.3, 530).hit, true, 'the storeys above are open'); const L = walk(CR.low); for (let s = 1; s < L.L - 0.5; s += 1) { const [x, z] = L.off(s, -1.8); assert.equal(world.collide(x, z, 0.3, hf.getHeight(x, z)).hit, false, `canopy blocked at ${s}`); }
});
