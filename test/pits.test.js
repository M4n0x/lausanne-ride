// w19: a tree on paved ground stands in a tree pit (an outside tester named bare trunks in asphalt in 25 of 99 views), and no stem goes through the slab of
// a bridge, a wall, a fence or a railing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as THREE from 'three';
import { scene, HARD, STEEP, LEAST } from '../pipeline/trees/pits.mjs';
import { loadExclusions } from '../pipeline/trees/exclusions.mjs';
import { stemCheck } from '../pipeline/trees/stems.mjs';
import { cornersOf, createPits, FILL, parsePits, PITS_FILE, PIT_DIST } from '../src/world/trees/pits.js';

const file = new URL(`../public/data/${PITS_FILE}`, import.meta.url), raw = gunzipSync(fs.readFileSync(file));
const S = await scene(), { trees, hf } = S, pits = parsePits(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), trees), of = new Map(pits.map((p) => [p.tree, p]));
const at = (t) => `(${t.x}, ${t.z})`;

test('trunks on asphalt, slabs and setts stand in a pit, but for the few without room', () => {
  const bare = [], lane = []; let n = 0;
  trees.forEach((t, i) => {
    if (t.sunk < 0 || !HARD.has(S.under(t))) { assert.ok(!of.has(i), `a pit in soft ground at ${at(t)}`); return; }
    const slope = Math.hypot(hf.getHeight(t.x + 1, t.z) - hf.getHeight(t.x - 1, t.z), hf.getHeight(t.x, t.z + 1) - hf.getHeight(t.x, t.z - 1)) / 2;
    n++;
    if (!of.has(i) && slope <= STEEP) (S.inLane(t.x, t.z) ? lane : bare).push(at(t));
  });
  assert.ok(n > 4500 && bare.length < 0.015 * n, `${bare.length} of ${n} without: ${bare.slice(0, 8).join(' ')}`);
  assert.deepEqual(lane, [], 'a trunk in the lane of a street, or before the kerb at a rounded corner (w20: 26 stood there)');
});

test('no pit reaches over a kerb, into a carriageway, paint, a house, a stair, a dock or a door\'s way, nor into the next one', () => {
  const bad = [];
  for (const p of pits) {
    const t = trees[p.tree], own = S.under(t), [l, r, b, f] = p.reach, c = Math.cos(p.heading), s = Math.sin(p.heading);
    assert.ok(l + r >= LEAST - 1e-6 && b + f >= LEAST - 1e-6 && (p.look === FILL.grass ? l + r < 1.75 && b + f < 6.25 : Math.max(l + r, b + f) < 2.05), `${at(t)}: ${p.reach}`);   // (grass: the long islands of the quay, test/lakefront.test.js)
    for (let k = 0; k < 20; k++) {
      const q = (k % 5) / 4 * 2 - 1, [u, v] = [[q, -1], [q, 1], [-1, q], [1, q]][Math.floor(k / 5)], U = u < 0 ? u * (l - 0.06) : u * (r - 0.06), V = v < 0 ? v * (b - 0.06) : v * (f - 0.06);
      const why = Math.max(Math.abs(U), Math.abs(V)) > 0.25 && S.blocked(t.x + c * U + s * V, t.z + s * U - c * V, t, own);
      if (why) { bad.push(`${why} ${at(t)}`); break; }
    }
  }
  assert.ok(bad.length <= 0.004 * pits.length, `${bad.length}: ${bad.slice(0, 10).join(' | ')}`);
});

test('a pit lies on what is drawn: never below it, never more than 6 cm over it', () => {
  const bad = [];
  for (const p of pits) {
    const t = trees[p.tree];
    cornersOf(p, t.x, t.z).forEach(([x, z], k) => { const d = hf.getHeight(x, z) + p.rise[k] - S.surface(x, z).y; if (d < 0.002 || d > 0.06) bad.push(`${at(t)} ${d.toFixed(3)}`); });
  }
  assert.deepEqual([bad.length, ...bad.slice(0, 5)], [0]);
});

test('pits are drawn over the streets, in one call, with few triangles', () => {
  // (the round grates before them had a smaller offset than the streets, which covered many of them)
  const street = -Number(/const GROUND_OFFSET = -(\d+)/.exec(fs.readFileSync(new URL('../src/world/roads/index.js', import.meta.url), 'utf8'))[1]);
  const P = createPits(THREE, hf, trees, pits, false);
  assert.ok(P.mesh.material.polygonOffsetFactor < street && P.mesh.material.polygonOffsetUnits < street && P.mesh.renderOrder > 1);
  const cell = new Map(); for (const p of pits) { const t = trees[p.tree], k = `${Math.floor(t.x / 40)},${Math.floor(t.z / 40)}`; cell.set(k, [...(cell.get(k) ?? []), t]); }
  let most = 0; for (const [t] of cell.values()) most = Math.max(most, pits.filter((p) => Math.hypot(trees[p.tree].x - t.x, trees[p.tree].z - t.z) < PIT_DIST).length);
  assert.ok(most <= 256, `${most} pits round one place`);
  P.begin(); P.add(pits[0].tree); P.end();
  assert.equal(P.mesh.geometry.drawRange.count, 24);
  const N = P.mesh.geometry.attributes.normal, X = P.mesh.geometry.attributes.position, idx = P.mesh.geometry.index.array, v = (k) => new THREE.Vector3().fromBufferAttribute(X, k);
  assert.ok(N.getY(4) > 0.9);
  for (let k = 0; k < 24; k += 3) { const [a, b, c] = [v(idx[k]), v(idx[k + 1]), v(idx[k + 2])]; assert.ok(b.sub(a).cross(c.sub(a)).y > 0, 'seen from above'); }
  assert.ok(fs.statSync(file).size < 60e3);
  P.dispose();
});

test('trees along one street on one surface have the same kind of pit', () => {
  const N = new Map(); for (const p of pits) N.set(p.look, (N.get(p.look) ?? 0) + 1);
  assert.ok((N.get(FILL.grate) ?? 0) > 100, 'grates on squares');
  let same = 0, n = 0;
  for (const p of pits) for (const q of pits) { if (q.tree <= p.tree || Math.abs(trees[q.tree].x - trees[p.tree].x) > 12 || Math.hypot(trees[q.tree].x - trees[p.tree].x, trees[q.tree].z - trees[p.tree].z) > 12 || S.under(trees[p.tree]) !== 'sidewalk' || S.under(trees[q.tree]) !== 'sidewalk') continue; n++; if (p.look === q.look) same++; }
  assert.ok(n > 500 && same > 0.8 * n, `${same} of ${n} neighbours alike`);
});

test('no stem goes through a deck, a wall, a fence or a railing', async () => {
  const occupied = await loadExclusions({ stems: true }), decks = trees.filter((t) => !(t.sunk < 0) && occupied(t.x, t.z) === 'viaduct').map(at);
  assert.deepEqual(decks, [], 'through the edge of the viaduct of the m1');
  const { through } = await stemCheck(S.W), bad = trees.filter((t) => through(t, 0)).map((t) => `${at(t)} ${through(t, 0)}`);
  assert.deepEqual(bad, []);
});
