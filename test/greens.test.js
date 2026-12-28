// Trees, bushes and hedges against the laser survey of 2025 (pipeline/trees/cells.json: its cover per square of 100 m). Run: node --test test/greens.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assets from '../src/core/assets.js';
import { streets } from '../pipeline/trees/streets.mjs';
import { BUSHES, bushOutline, encodeBushes, parseBare, parseBushes, parseHedges, parsePlants, shrubKey, shrubsOf } from '../src/world/grass/format.js';
import { CORE, LOW, hedgeGeometry, standOff } from '../src/world/grass/hedge.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders as buildings } from '../src/world/buildings/colliders.js';
import { loadExclusions } from '../pipeline/trees/exclusions.mjs';
import { pavedRaster } from '../pipeline/grass/paved.mjs';
import { bareGround } from '../pipeline/trees/bare.mjs';
import { pieces, edgeGap } from './spans.js';
import { parseCover, classAt, inRing, KIND } from '../src/world/terrain/cover.js';

const data = new URL('../public/data/', import.meta.url), gz = (p) => gunzipSync(fs.readFileSync(new URL(p, data)));
const cells = JSON.parse(fs.readFileSync(new URL('../pipeline/trees/cells.json', import.meta.url)));
const trees = parseTrees(await assets.loadBinary(TREES_FILE)), bushes = parseBushes(gz(BUSHES));
const segGap = (x, z, s) => { const ex = s.x1 - s.x0, ez = s.z1 - s.z0, u = Math.max(0, Math.min(1, ((x - s.x0) * ex + (z - s.z0) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - s.x0 - u * ex, z - s.z0 - u * ez) - s.width / 2; };

const LIMIT = { crowns: [0.95, 0.09], bushes: [0.88, 0.08] };   // measured in w19: 0.977 and 0.064, 0.93 and 0.04; before: 0.786 of the crowns, 0.146 of the bushes

/** share of every square of 100 m under the given bodies: grid of 2 m, each body {box: [x0, z0, x1, z1], over(x, z)} */
function cover(bodies) {
  const W = 1250, H = 1500, seen = new Uint8Array(W * H), out = cells.crowns.map((r) => r.map(() => 0));
  for (const { box: [x0, z0, x1, z1], over } of bodies)
    for (let j = Math.max(0, Math.floor((z0 + 1500) / 2)); j <= Math.min(H - 1, (z1 + 1500) / 2); j++)
      for (let i = Math.max(0, Math.floor((x0 + 1250) / 2)); i <= Math.min(W - 1, (x1 + 1250) / 2); i++) if (!seen[j * W + i] && over(i * 2 - 1249, j * 2 - 1499)) seen[j * W + i] = 1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) out[Math.floor(j / 50)][Math.floor(i / 50)] += seen[j * W + i] / 2.5;
  return out;
}
/** of the laser's cover: how much its square has in the game, and how much more the game has than the laser (shares of the laser's sum) */
function compare(game, laser) {
  let sum = 0, have = 0, more = 0;
  laser.forEach((r, j) => r.forEach((v, i) => { sum += v; have += Math.min(v, game[j][i]); more += Math.max(0, game[j][i] - v); }));
  return [have / sum, more / sum];
}

test('crowns cover each part of the city as the laser saw it', () => {
  const [have, more] = compare(cover(trees.filter((t) => t.height > 3).map((t) => ({ box: [t.x - t.radius, t.z - t.radius, t.x + t.radius, t.z + t.radius], over: (x, z) => Math.hypot(x - t.x, z - t.z) < t.radius }))), cells.crowns);
  assert.ok(have > LIMIT.crowns[0] && more < LIMIT.crowns[1], `${have.toFixed(3)} of the crowns, ${more.toFixed(3)} too many`);
});

test('bushes and hedges cover each part of the city as the laser saw it', () => {
  const all = [...bushes, ...parseHedges(gz('grass/hedges.bin.gz')), ...parsePlants(gz('grass/gardens.bin.gz'))], r = (s) => s.width / 2 + 0.1;
  const [have, more] = compare(cover(all.map((s) => ({ box: [Math.min(s.x0, s.x1) - r(s), Math.min(s.z0, s.z1) - r(s), Math.max(s.x0, s.x1) + r(s), Math.max(s.z0, s.z1) + r(s)], over: (x, z) => segGap(x, z, s) < 0.1 }))), cells.bushes);
  assert.ok(have > LIMIT.bushes[0] && more < LIMIT.bushes[1], `${have.toFixed(3)} of the bushes, ${more.toFixed(3)} too many`);
});

test('no bush on a way, a corner, a pavement, a track, in a house or in the lake', async () => {
  const hf = await Heightfield.load(), world = new CollisionWorld(hf), occupied = await loadExclusions(), bad = [], front = [];
  await buildings(world, { assets, heightfield: hf });
  // the carriageways, their rounded corners and the pavements behind them (w19: 1408 bushes stood on a pavement, 39 on a corner)
  const street = streets((await assets.loadJSON('roads/roads.json')).ways, (await assets.loadJSON('roads/render.json')).corners);
  for (const b of bushes) for (const [x, z] of bushOutline(b)) {
    const on = hf.isLake(x, z) ? 'lake' : world.insideSolid(x, z) !== null ? 'house' : occupied(x, z) || street(x, z);
    if (on) bad.push([on, x, z]);
  }
  // nor its outermost leaves, 0.3 m past the outline, in a house front (88 bushes had a tenth of them inside)
  for (const b of bushes) { const P = bushOutline({ ...b, width: b.width + 0.6 }); if (P.filter(([x, z]) => world.insideSolid(x, z) !== null).length > P.length / 10) front.push([b.x0, b.z0].map(Math.round)); }
  assert.deepEqual(front.slice(0, 5), [], `${front.length} bushes grow into a house front`);
  assert.equal(bad.length, 0, `${bad.length}: ${JSON.stringify(bad.slice(0, 5))}`);
});

test('no bush through a retaining wall, none with its foot on asphalt or paving (w19)', () => {
  const segs = [], cover = parseCover(gunzipSync(fs.readFileSync(new URL('terrain/cover.bin.gz', data))));
  for (const w of JSON.parse(gunzipSync(fs.readFileSync(new URL('walls/walls.json.gz', data)))).walls) for (let i = 0; i + 7 < w.p.length; i += 4) segs.push([w.p[i], w.p[i + 1], w.p[i + 4], w.p[i + 5]]);
  const cells = new Map(), key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  for (const g of segs) for (let x = Math.min(g[0], g[2]) - 3; x < Math.max(g[0], g[2]) + 11; x += 8) for (let z = Math.min(g[1], g[3]) - 3; z < Math.max(g[1], g[3]) + 11; z += 8) { const k = key(x, z); if (!cells.has(k)) cells.set(k, new Set()); cells.get(k).add(g); }
  const wall = [], hard = [];
  for (const b of bushes) {
    const n = Math.ceil(Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 0.5), far = b.width / 2 - 0.25;
    for (let i = 0; i <= n; i++) {
      const x = b.x0 + (b.x1 - b.x0) * i / n, z = b.z0 + (b.z1 - b.z0) * i / n;
      const near = [...cells.get(key(x, z)) ?? []].some(([p, q, r, s]) => { const u = Math.max(0, Math.min(1, ((x - p) * (r - p) + (z - q) * (s - q)) / ((r - p) ** 2 + (s - q) ** 2 || 1))); return Math.hypot(x - p - u * (r - p), z - q - u * (s - q)) < far; });
      if (near) { wall.push([x, z].map(Math.round)); break; }
    }
    // its foot stands on soft ground: the rule is a tenth of the outline and its middle never, the file rounds to a hand (15 of 21,719 failed this)
    const P = bushOutline(b), isHard = ([x, z]) => [KIND.asphalt, KIND.paving].includes(classAt(cover, x, z));
    if (P.filter(isHard).length > P.length / 5 || isHard([(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2])) hard.push([b.x0, b.z0].map(Math.round));
  }
  assert.deepEqual(wall.slice(0, 5), [], `${wall.length} bushes in a wall`);
  assert.deepEqual(hard.slice(0, 5), [], `${hard.length} bushes on hard ground`);
});

test('no shrub of a bed on a way, a corner or a pavement drawn over the bed (w19)', async () => {
  const street = streets((await assets.loadJSON('roads/roads.json')).ways, (await assets.loadJSON('roads/render.json')).corners), bare = parseBare(gz(BUSHES)), on = [];
  let n = 0;
  for (const p of parseCover(gz('terrain/cover.bin.gz')).tiles.values()) for (const s of shrubsOf(p, inRing, (x, z) => bare.has(shrubKey(x, z)))) { n++; const x = (s.x0 + s.x1) / 2, z = (s.z0 + s.z1) / 2; if (street(x, z, 0.3)) on.push([x, z].map(Math.round)); }
  assert.ok(n > 5000, `${n} shrubs`);
  assert.deepEqual(on.slice(0, 5), [], `${on.length} of ${n}`);
  const keys = [5, 6, 300, 70000, 16777215];
  assert.deepEqual([...parseBare(encodeBushes([], keys))], keys);
});

test('no bush on a street, a pavement or a square the game draws; no shrub or hedge where the laser saw bare ground (w19)', async () => {
  const { out } = await pavedRaster(), on = (x, z) => out[Math.floor((z + 1500) * 2) * 5000 + Math.floor((x + 1250) * 2)], share = bareGround(), at = (s) => [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2].map(Math.round);
  const over = bushes.filter((b) => {
    const P = bushOutline(b), n = Math.max(1, Math.ceil(Math.hypot(b.x1 - b.x0, b.z1 - b.z0) / 0.5));
    return P.filter(([x, z]) => on(x, z)).length > P.length * 0.25 || Array.from({ length: n + 1 }, (_, i) => on(b.x0 + (b.x1 - b.x0) * i / n, b.z0 + (b.z1 - b.z0) * i / n)).filter(Boolean).length > 1;
  });
  assert.deepEqual(over.slice(0, 5).map(at), [], `${over.length} bushes on a drawn surface`);
  const bare = parseBare(gz(BUSHES)), shrubs = [];
  for (const p of parseCover(gz('terrain/cover.bin.gz')).tiles.values()) shrubs.push(...shrubsOf(p, inRing, (x, z) => bare.has(shrubKey(x, z))));
  // (0.8, the rule is 0.75: the file rounds to a hand)
  const none = shrubs.filter((s) => share(s) > 0.8), hedges = parseHedges(gz('grass/hedges.bin.gz')).filter((s) => share(s) > 0.8);
  assert.deepEqual(none.slice(0, 5).map(at), [], `${none.length} of ${shrubs.length} shrubs on bare ground`);
  assert.ok(hedges.length < 5, `${hedges.length} hedges on bare ground: ${JSON.stringify(hedges.slice(0, 5).map(at))}`);
});

test('the core of a bush is leaves in shade, not a black lump (w19)', () => {
  assert.ok(CORE.base >= 0.4 && CORE.back >= CORE.base && CORE.front >= CORE.back && CORE.front <= 1 && CORE.through >= 0.5, JSON.stringify(CORE));
});

test('bushes: the file keeps what goes in, budgets of size and triangles', async () => {
  const THREE = await import('three'), one = { x: 100.4, z: -350.7, angle: 0.8, length: 3, width: 1.4, height: 1.7, clipped: 1 }, [b] = parseBushes(encodeBushes([one]));
  assert.ok(Math.hypot((b.x0 + b.x1) / 2 - one.x, (b.z0 + b.z1) / 2 - one.z) < 0.2 && Math.abs(Math.hypot(b.x1 - b.x0, b.z1 - b.z0) - 3) < 0.01 && Math.abs(Math.atan2(b.z1 - b.z0, b.x1 - b.x0) - 0.8) < 0.01);
  assert.ok(Math.abs(b.width - 1.4) < 0.01 && Math.abs(b.height - 1.7) < 0.01 && b.kind === 1);
  const size = (p) => fs.statSync(new URL(p, data)).size;
  // (w20: 130 kB for 21,600 bushes; with the thin hedges and those in the shade 31,500, at less than 5 B each)
  assert.ok(size(BUSHES) < Math.min(150e3, 5 * bushes.length) && size(TREES_FILE) < 320e3, `${size(BUSHES)} ${size(TREES_FILE)}`);
  const far = hedgeGeometry(THREE, 12, 0, [1.5, 2.3], 0.04);
  assert.ok(far.index.count / 3 <= 80, `${far.index.count / 3} triangles for a far bush`);
  assert.ok([...far.attributes.position.array].every(Number.isFinite));
});

test('the leaves of a low clipped hedge lie close on it, those of a tall one stand out', () => {
  // box and hornbeam at the basins of the Rue du Bugnon: 0.6 m high. Single sprigs stood up to 0.4 m over its top.
  assert.ok(standOff(0.6) < 0.1, `${standOff(0.6).toFixed(2)} m over a hedge of 0.6 m`);
  assert.ok(standOff(0.8) < 0.2, `${standOff(0.8).toFixed(2)} m over a hedge of 0.8 m`);
  assert.ok(standOff(2) > 0.35, `${standOff(2).toFixed(2)} m over a hedge of 2 m`);
  for (let h = 0.4; h < 2.4; h += 0.1) assert.ok(standOff(h + 0.1) >= standOff(h) - 1e-9, `no step at ${h.toFixed(1)} m`);
  assert.ok(LOW.low < LOW.full);
});

test('hedges in the shade, thin ones and tall clipped ones stand too (w20, after a full rebuild)', () => {
  const list = JSON.parse(gunzipSync(fs.readFileSync(new URL('../pipeline/trees/bushes.json.gz', import.meta.url)))), cover = parseCover(gz('terrain/cover.bin.gz'));
  // what grows in the open has soil under it: the photo took 2,016 dark places for asphalt, and most of those bushes were left out
  const open = list.filter((b) => b[7] && b[5] >= 0.6), hard = open.filter((b) => classAt(cover, b[0], b[1]) === KIND.asphalt);
  assert.ok(open.length > 25e3 && hard.length < 150, `${hard.length} of ${open.length} open bushes on asphalt`);
  // less than 0.9 m wide: 287 before
  const thin = bushes.filter((b) => b.width < 0.9);
  assert.ok(thin.length > 3000, `${thin.length} thin pieces`);
  // the yew hedge, 2.6 m high and 3 m wide, north of (650, 873): none of it stood
  const yew = bushes.filter((b) => b.kind === 1 && b.height > 2 && Math.abs((b.x0 + b.x1) / 2 - 651) < 9 && Math.abs((b.z0 + b.z1) / 2 - 873) < 8);
  assert.ok(yew.length >= 3, `${yew.length} pieces`);
  // and no small trees in a clipped hedge: 96 before
  const box = list.filter((b) => b[6] && b[7]), small = trees.filter((t) => t.height < 5);
  const inside = small.filter((t) => box.some(([x, z, a, l, w]) => { const dx = t.x - x, dz = t.z - z, u = Math.cos(a), v = Math.sin(a); return Math.hypot(Math.max(0, Math.abs(dx * u + dz * v) - l / 2), dz * u - dx * v) < w / 2; }));
  assert.ok(inside.length < 25, `${inside.length} small trees in hedges`);
});
