// Place de la Riponne since summer 2025 (w19, report 68): the wooden deck in place of the fountain, the painting on the ground, the garden behind its paling. Reads public/data. Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { CollisionWorld } from '../src/physics/collision.js';
import { COLLIDERS } from '../src/world/layers.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as assets from '../src/core/assets.js';
import { parseCover, pieceAt, inRing, KIND, PAINTS } from '../src/world/terrain/cover.js';
import { decodeAreas } from '../src/world/roads/build.js';
import { parseProps } from '../src/world/props/format.js';
import { parseTrees } from '../src/world/trees/format.js';
import { HOUSES } from '../src/ui/report/places.js';
import { DECK, STAGE, RUNS, GATE, LAMPS, FREE_LAMPS, RAISED, solids, tier } from '../src/world/riponne/plan.js';
import { buildRiponne, K } from '../src/world/riponne/mesh.js';

const file = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)), json = (f) => JSON.parse(file(f)), unzip = (f) => zlib.gunzipSync(file(f));
const drawn = JSON.parse(fs.readFileSync(new URL('../pipeline/cover/riponne.json', import.meta.url))).pieces;
let hf, world, cover, kit;
before(async () => {
  hf = await Heightfield.load(); world = new CollisionWorld(hf);
  for (const c of COLLIDERS) await (await c.load()).registerColliders(world, { assets: assets.assets ?? assets.default ?? assets, heightfield: hf, config: CONFIG });
  cover = parseCover(unzip('terrain/cover.bin.gz')); kit = buildRiponne((x, z) => hf.getHeight(x, z));
});
const rings = () => solids().map((r) => r.flat()), within = (x, z) => rings().some((r) => inRing(r, x, z));
/** Highest face of the model over a point */
function top(x, z) {
  let best = -Infinity; const { pos: P, idx: I } = kit;
  for (let i = 0; i < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], d = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]); if (Math.abs(d) < 1e-9) continue;
    const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / d, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / d;
    if (u >= 0 && v >= 0 && u + v <= 1) best = Math.max(best, u * P[a + 1] + v * P[b + 1] + (1 - u - v) * P[c + 1]);
  }
  return best;
}

test('Riponne: the deck stands where the fountain was, its tiers, stage and raised part at the measured heights', () => {
  assert.ok(within(-77.7, -999.5) || Math.hypot(-77.7 - STAGE.x, -999.5 - STAGE.z) < 6, 'at the place of the fountain');
  const [a, b] = tier(0), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = tier(3), n = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2], ground = hf.getHeight(...m);
  assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - 10.6) < 0.2, 'front of 10.6 m');
  assert.ok(DECK - ground > 0.45 && DECK - ground < 0.8, `deck ${(DECK - ground).toFixed(2)} m over the square`);
  assert.ok(Math.abs(top(n[0] - 0.4, n[1] - 0.35) - DECK) < 0.02, 'the deck is drawn'); assert.ok(Math.abs(top(STAGE.x, STAGE.z) - STAGE.top) < 0.02, 'the stage is drawn');
  assert.ok(top(-81.4, -1001.4) > 501.6, 'the raised part is drawn');
  for (const r of solids()) for (const [x, z] of r) assert.ok(hf.getHeight(x, z) < STAGE.top - 0.1, `the ground comes through at ${x}, ${z}`);
  assert.ok(kit.triangles < 25000 && Object.values(K).length === 4);
});

test('Riponne: deck, raised part, paling and lamps are solid, and one rides past on all sides', () => {
  for (const r of solids()) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; assert.ok(world.collide((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, 0.3, 500.8).hit, `open at ${p}`); });
  for (const [x, z] of LAMPS.slice(0, FREE_LAMPS)) assert.ok(world.collide(x, z, 0.3, hf.getHeight(x, z)).hit, `lamp ${x}`);
  { const x = (GATE[0][0] + GATE[1][0]) / 2, z = (GATE[0][1] + GATE[1][1]) / 2; assert.ok(!world.collide(x, z, 0.8, hf.getHeight(x, z)).hit, 'the way out of the stair is shut'); }
  for (const [p, q] of RUNS) { const x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2; assert.ok(world.collide(x, z, 0.3, hf.getHeight(x, z)).hit, `paling open at ${x}`); }
  const round = [[-61.8, -999.5], [-65, -1004.6], [-70, -1006], [-75, -1007], [-79, -1011.5], [-85, -1010], [-89.5, -1003], [-86, -994], [-78, -992.5], [-70, -989.8], [-61.8, -999.5]];
  for (let i = 0; i + 1 < round.length; i++) for (let t = 0; t < 1; t += 0.1) { const x = round[i][0] + (round[i + 1][0] - round[i][0]) * t, z = round[i][1] + (round[i + 1][1] - round[i][1]) * t; assert.equal(world.collide(x, z, 0.3, hf.getHeight(x, z)).hit, false, `blocked at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
});

test('Riponne: nothing of the game stands in the deck or on the way of the paling', () => {
  const near = (x, z, r) => within(x, z) || RUNS.some(([p, q]) => { const d = [q[0] - p[0], q[1] - p[1]], t = Math.max(0, Math.min(1, ((x - p[0]) * d[0] + (z - p[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))); return Math.hypot(x - p[0] - d[0] * t, z - p[1] - d[1] * t) < r; });
  const P = parseProps(json('props/props.json')); let n = 0;
  for (const [k, list] of Object.entries(P)) if (Array.isArray(list)) for (const o of list) if (Number.isFinite(o?.x) && Number.isFinite(o?.z)) { n++; assert.ok(!near(o.x, o.z, 0.3), `${k} at ${o.x}, ${o.z}`); }
  assert.ok(n > 4000, `${n} things looked at`);
  const garden = drawn.find((q) => q.k === 'bed').p.flat(); for (const o of P.benches) assert.ok(!inRing(garden, o.x, o.z), `bench behind the paling at ${o.x}, ${o.z}`);
  const T = (({ buffer: b, byteOffset: o, byteLength: l }) => parseTrees(b.slice(o, o + l)))(unzip('trees/trees.bin.gz')), trees = Array.isArray(T) ? T : T.trees ?? T.list; assert.ok(trees.length > 1000); for (const t of trees) assert.ok(!near(t.x, t.z, 0.3), `tree at ${t.x}, ${t.z}`);
  for (const s of json('venues/venues.json').seats.flat?.() ?? []) if (Number.isFinite(s?.x)) assert.ok(!near(s.x, s.z, 0.3), 'seat of a terrace');
});

test('Riponne: the painting lies in the paving, in its colours, and off the lanes for cars', () => {
  // [x, z, colour]: on the bands of the photos of 30 January 2026
  for (const [x, z, c] of [[-66.4, -1016, 3], [-65.4, -1018, 0], [-81.5, -1030, 0], [-78.3, -1026, 1], [-94, -1028, 2], [-66, -1005.5, 2], [-63.4, -995.4, 0], [-71, -989, 2], [-74.5, -988, 3], [-66.8, -991.6, 4]]) assert.deepEqual(pieceAt(cover, x, z)?.rgb, PAINTS[c], `${x}, ${z}`);
  const paint = drawn.filter((q) => PAINTS.some((c) => c.join() === q.rgb.join())); assert.ok(paint.length > 60);
  assert.equal(new Set(paint.map((q) => q.rgb.join())).size, PAINTS.length, 'every colour of the shader is used, and no other');
  const cars = json('roads/roads.json').ways.filter((w) => ['residential', 'unclassified', 'tertiary', 'secondary', 'primary', 'living_street'].includes(w.kind) && !w.tunnel && !w.bridge);
  for (const w of cars) for (let i = 0; i + 3 < w.pts.length; i += 2) for (let t = 0; t < 1; t += 0.05) { const x = w.pts[i] + (w.pts[i + 2] - w.pts[i]) * t, z = w.pts[i + 1] + (w.pts[i + 3] - w.pts[i + 1]) * t; if (Math.hypot(x + 75, z + 1015) < 70) for (const q of paint) assert.ok(!inRing(q.p.flat(), x, z), `${q.n} on the lane of ${w.name} at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
});

test('Riponne: gravel and garden along the palace, no lawn of 2023 left in the paving', () => {
  const kind = (x, z) => pieceAt(cover, x, z)?.kind;
  assert.equal(kind(-58.8, -1012), KIND.loose); assert.equal(kind(-54, -1012), KIND.bed);
  for (const [x, z] of [[-61.5, -1021], [-60, -1023], [-97, -1035], [-104, -1018]]) assert.equal(kind(x, z), KIND.paving, `${x}, ${z}`);
  // the slabs of the streets layer leave the garden and the gravel free and cover the middle of the square
  const b = unzip('roads/areas.bin.gz'), { slabs: s } = decodeAreas(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), on = (x, z) => { for (let i = 0; i < s.idx.length; i += 3) { const r = [0, 1, 2].flatMap((k) => [s.xz[2 * s.idx[i + k]] / 20, s.xz[2 * s.idx[i + k] + 1] / 20]); if (inRing(r, x, z)) return true; } return false; };
  for (const [x, z] of [[-58.8, -1012.1], [-54.03, -1012.1]]) assert.equal(on(x, z), false, `slabs over the garden at ${x}, ${z}`);
  for (const [x, z] of [[-70.03, -1015.1], [-61.53, -1021.1], [-63.43, -992.1]]) assert.equal(on(x, z), true, `no slabs at ${x}, ${z}`);
});

test('Riponne: "Go to" knows the stage, at a free place before it', () => {
  const h = HOUSES.find(([n]) => n === 'Riponne, wooden stage'); assert.ok(h); assert.equal(world.collide(h[2], h[3], 0.4, hf.getHeight(h[2], h[3])).hit, false); assert.ok(Math.hypot(h[2] - STAGE.x, h[3] - STAGE.z) < 15);
  assert.equal(RAISED.eaves.length, 5);
});

test('Riponne: the red kiosk at the foot of the big stair stands round its plain body, on every side', async () => {
  const { KIOSK, sides } = await import('../src/world/riponne/kiosk.js');
  const S = sides(), mid = [-60.4, -983.3]; assert.equal(S.length, 6);
  for (const { F, L } of S) { assert.ok(L > 2.8 && L < 3.2); const p = F(L / 2, 0, 0.1), q = F(L / 2, 0, 0); assert.ok(Math.hypot(p[0] - mid[0], p[2] - mid[1]) > Math.hypot(q[0] - mid[0], q[2] - mid[1]), 'its boards face outward'); }
  const all = buildRiponne((x, z) => hf.getHeight(x, z)); let n = 0, top = 0;
  for (let i = 0; i < all.pos.length; i += 3) if (Math.hypot(all.pos[i] - mid[0], all.pos[i + 2] - mid[1]) < 4.2) { n++; top = Math.max(top, all.pos[i + 1]); }
  assert.ok(n > 600 && Math.abs(top - KIOSK.top - 0.42) < 0.01, `${n} corners, top ${top.toFixed(2)}`);
});
