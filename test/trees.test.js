import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders as buildings } from '../src/world/buildings/colliders.js';
import { registerColliders } from '../src/world/trees/colliders.js';
import { loadExclusions } from '../pipeline/trees/exclusions.mjs';
import { parseTrees, SPECIES_COUNT, TREES_FILE, TYPE } from '../src/world/trees/format.js';
import { inside } from '../src/world/hero-flon/kit.js';
import { pieces, edgeGap } from './spans.js';
import { parapets, atParapet } from '../src/world/shore/layout.js';

const trees = parseTrees(await assets.loadBinary(TREES_FILE));
// (w19) trees on a roof (`sunk` < 0: that much over the ground), each judged at the height of its own foot; allowed on the Terrasse Jean-Monnet only
const terrace = (await assets.loadJSON('hero-flon/flon.json')).terrace, raised = (t) => t.sunk < 0, foot = (t) => hf.getHeight(t.x, t.z) - Math.min(0, t.sunk);

const hf = await Heightfield.load();

test('trees over the ground: only in the beds of the Terrasse Jean-Monnet, their foot in the soil', () => {
  const up = trees.filter(raised);
  assert.equal(up.length, terrace.trees.length);
  for (const t of up) assert.ok(terrace.beds.some((b) => inside(b.ring, t.x, t.z)) && foot(t) > terrace.y && foot(t) < terrace.bedY, `${t.x}, ${t.z}: foot at ${foot(t).toFixed(2)}`);
});

test('data: enough trees, compact, on the ground, out of the lake', () => {
  assert.ok(trees.length >= 5000, `${trees.length}`);
  assert.ok(fs.statSync(new URL(`../public/data/${TREES_FILE}`, import.meta.url)).size <= 500e3);
  for (const t of trees) {
    assert.ok(Math.abs(t.x) <= 1250 && Math.abs(t.z) <= 1500);
    assert.ok(!hf.isLake(t.x, t.z), `in lake ${t.x},${t.z}`);
    assert.ok(t.type >= 0 && t.type < SPECIES_COUNT && t.height >= 2);
  }
});

test('no tree inside a building footprint', async () => {
  const world = new CollisionWorld(hf);
  await buildings(world, { assets, heightfield: hf });
  const bad = trees.filter((t) => world.insideSolid(t.x, t.z, raised(t) ? foot(t) : undefined));
  assert.equal(bad.length, 0, JSON.stringify(bad.slice(0, 3)));
});

test('no tree on a primary/secondary/tertiary road', async () => {
  const roads = await assets.loadJSON('roads/roads.json');
  const bad = [];
  for (const w of roads.ways) {
    if (!/^(primary|secondary|tertiary)/.test(w.kind) || w.tunnel || w.area) continue;
    for (const p of pieces(w)) for (const t of trees) {
      if (Math.abs(t.x - p.x0) > Math.abs(p.x1 - p.x0) + p.half || Math.abs(t.z - p.z0) > Math.abs(p.z1 - p.z0) + p.half) continue;
      if (edgeGap(p, t.x, t.z) < 0) bad.push([t.x, t.z, w.name]);
    }
  }
  assert.equal(bad.length, 0, JSON.stringify(bad.slice(0, 3)));
});

test('trunks stay out of every way corridor', async () => {
  const roads = await assets.loadJSON('roads/roads.json');
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  const bad = [], quay = parapets(await assets.loadJSON('shore/shore.json'));
  // the row along the parapet of the Quai de Belgique fills the strip between the wall and the path: beside its edge, not in it (w19, report 67)
  const atQuay = (t) => { const q = atParapet(quay, t.x, t.z); return q && !q.past && q.v < 0 && q.v > -(q.run.w + 0.7); };
  for (const w of roads.ways) {
    if (w.tunnel || w.indoor || w.area) continue;   // (the outline of a square is no path)
    // street trees stand at the kerb: 0.65 m behind it, 0.75 m beside the line people walk on
    const walk = !w.e && w.footway === 'sidewalk', room = w.e ? 0.55 : walk ? 0.65 : 0.75;
    for (const p of pieces(w)) for (const t of trees) {
      const r = p.half + room;
      if (Math.abs(t.x - p.x0) > Math.abs(p.x1 - p.x0) + r || Math.abs(t.z - p.z0) > Math.abs(p.z1 - p.z0) + r) continue;
      const gap = edgeGap(p, t.x, t.z) + (walk ? p.half : 0);
      if (gap < room && !(gap > 0 && atQuay(t))) bad.push([t.x, t.z, w.kind]);
    }
  }
  assert.equal(bad.length, 0, `${bad.length} ${JSON.stringify(bad.slice(0, 3))}`);
});

test('big trees measured at the edge of a square stand there: its outline is no path (w19)', async () => {
  // the outlines of 113 squares counted as paths 2 to 5 m wide: 45 of 175 such trees were gone, two of 12 and 16 m on the terrace of the Rue Pierre-Viret
  const ways = (await assets.loadJSON('roads/roads.json')).ways.filter((w) => !w.tunnel && !w.indoor), at = (list, x, z) => list.some((p) => edgeGap(p, x, z) < 0.85);
  const rings = ways.filter((w) => w.area).flatMap((w) => pieces(w)), paths = ways.filter((w) => !w.area).flatMap((w) => pieces(w));
  const measured = JSON.parse(gunzipSync(fs.readFileSync(new URL('../pipeline/trees/measured.json.gz', import.meta.url)))), lost = [];
  let n = 0;
  for (const [x, z, h, r] of measured) {
    if (h < 8 || r < 2.5 || !at(rings, x, z) || at(paths, x, z)) continue;
    n++; if (!trees.some((t) => Math.hypot(t.x - x, t.z - z) < Math.max(2, r * 0.6))) lost.push(`(${x}, ${z}) ${h} m`);
  }
  assert.ok(n > 100, `${n} trees`);
  assert.ok(lost.length < 0.1 * n, `${lost.length} of ${n} are missing: ${lost.slice(0, 8).join('; ')}`);
});

test('tall trees measured on steep banks stand there, and no roots hang in the air (w19)', () => {
  // the ravine of the Vuachère, the woods of Sauvabelin: 225 of 745 were gone, some of them over 30 m tall
  const high = (x, z) => hf.getHeight(x, z), slope = (x, z) => Math.hypot(high(x + 1, z) - high(x - 1, z), high(x, z + 1) - high(x, z - 1)) / 2;
  const measured = JSON.parse(gunzipSync(fs.readFileSync(new URL('../pipeline/trees/measured.json.gz', import.meta.url)))), lost = [];
  let n = 0;
  for (const [x, z, h, r] of measured) {
    if (h < 15 || r < 3 || Math.abs(x) > 1240 || Math.abs(z) > 1490 || slope(x, z) < 0.7) continue;
    n++; if (!trees.some((t) => Math.hypot(t.x - x, t.z - z) < Math.max(2.5, r * 0.6))) lost.push(`(${x}, ${z}) ${h} m`);
  }
  assert.ok(n > 300, `${n} trees`);
  assert.ok(lost.length < 0.1 * n, `${lost.length} of ${n} are missing: ${lost.slice(0, 8).join('; ')}`);
  for (const [x, z, h] of [[531.1, 380.7, 33], [562.9, 364.5, 28], [643.2, 314.7, 34], [584.1, 337.5, 33], [405.4, -1055, 29]])
    assert.ok(trees.some((t) => Math.hypot(t.x - x, t.z - z) < 2.5 && t.height >= h - 1), `the beech of ${h} m at (${x}, ${z}) is missing`);
  // a model reaches 3 % of its height + 0.2 m into the ground, its widest roots about 5 % of it outwards
  const hang = (t, sunk) => high(t.x, t.z) - sunk - 0.2 - 0.03 * t.height - Math.min(...Array.from({ length: 12 }, (_, a) =>
    high(t.x + Math.cos(a * Math.PI / 6) * 0.05 * t.height, t.z + Math.sin(a * Math.PI / 6) * 0.05 * t.height)));
  const count = (sunk) => trees.filter((t) => hang(t, sunk(t)) > 0.1).length;
  assert.ok(count((t) => t.sunk) < 0.3 * count(() => 0), `${count((t) => t.sunk)} of ${count(() => 0)} trees on slopes still hang`);
});

test('big trees measured beside a wall or a house stand near it (w19)', () => {
  // each is looked for under its own crown: 160 were gone, because the search ended 3 m from the measured place and always asked for 1.5 m of room
  const measured = JSON.parse(gunzipSync(fs.readFileSync(new URL('../pipeline/trees/measured.json.gz', import.meta.url)))), lost = [];
  const big = measured.filter(([x, z, h, r]) => h >= 12 && r >= 4 && Math.abs(x) < 1235 && Math.abs(z) < 1485);
  const grid = new Map(); for (const t of trees) { const k = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); }
  for (const [x, z, h, r] of big) {
    let near = false;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) near ||= (grid.get(`${Math.floor(x / 8) + a},${Math.floor(z / 8) + b}`) || []).some((t) => Math.hypot(t.x - x, t.z - z) < Math.max(4, r));
    if (!near) lost.push(`(${x}, ${z}) ${h} m`);
  }
  assert.ok(big.length > 2000, `${big.length} trees`);
  assert.ok(lost.length < 100, `${lost.length} of ${big.length} have no tree within their crown: ${lost.slice(0, 8).join('; ')}`);
});

test('no tree where the laser saw nothing but ivy on a high wall (w20: 56 of them, on asphalt, in yards, on a platform of the metro)', () => {
  // (their foliage ends less than 2 m before the wall; on the aerial photo of 2023 the ground there is bare)
  const spots = [[-688.8, -966.8], [-536.6, -270.2], [-501.4, -259.1], [54.7, -791.2], [58.2, -789], [-117, -1192.6], [-911.5, -1132.9], [53.2, -879.7], [393.5, -1491.1], [358, -1135.5], [-418.5, -429.2], [-941.8, -822.2], [819.5, -85], [-1156, -323.3]];
  assert.deepEqual(spots.filter(([x, z]) => trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.2)), []);
});

test('a shrub on a terrace stands on the terrace, not at the foot of its wall (report 28, w19)', () => {
  // the drive before the garages under the garden at (-600, -946): a conifer of nine metres stood in it
  const drive = trees.filter((t) => t.x > -597.6 && t.x < -591 && t.z > -948.5 && t.z < -943 && hf.getHeight(t.x, t.z) < 481);
  assert.deepEqual(drive.map((t) => [t.x, t.z, t.height]), []);
  assert.ok(trees.some((t) => Math.hypot(t.x + 599.5, t.z + 947.5) < 3 && t.height < 6 && hf.getHeight(t.x, t.z) > 483), 'the shrub on the garden');
});

test('trunk colliders register', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  assert.equal(world.stats().circles, trees.length);
  const t = trees[0];
  const hit = world.collide(t.x + 0.2, t.z, 0.3, hf.getHeight(t.x, t.z));
  assert.ok(hit.hit);
  assert.equal(hit.kind, 'tree');
});

test('tree colliders expose crown sizes for the camera', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  world.circles.forEach((c, i) => {
    assert.ok(c.crownR >= 1 && c.crownBase < c.top, c.id);
    assert.ok(Math.abs(c.yMin + 0.5 - foot(trees[i])) < 1e-6, 'base on the current terrain');
  });
});

test('no trunk on open metro/tram track, railway, platforms, shelters, stop poles, traffic lights or hero decks', async () => {
  const occupied = await loadExclusions();
  const bad = trees.map((t) => [occupied(t.x, t.z), t.x, t.z, raised(t)]).filter((b) => b[0] && !(b[3] && b[0] === 'hero'));   // (raised: the deck is theirs)
  assert.equal(bad.length, 0, `${bad.length} ${JSON.stringify(bad.slice(0, 4))}`);
});

test('trunks keep clear of roof edges, street lamps and fountain basins', async () => {
  const { loadOverhead } = await import('../pipeline/trees/overhead.mjs');
  const { parseProps } = await import('../src/world/props/format.js');
  const { pointInRing } = await import('../src/physics/collision.js');
  const { roofs, CELL } = await loadOverhead();
  const { lamps, fountains } = parseProps(await assets.loadJSON('props/props.json'));
  const bad = [];
  for (const t of trees) {
    const y = foot(t);
    if (lamps.some((l) => Math.hypot(l.x - t.x, l.z - t.z) < 0.9)) bad.push(['lamp', t.x, t.z]);
    if (fountains.some((f) => Math.hypot(f.x - t.x, f.z - t.z) < f.r + 0.8)) bad.push(['basin', t.x, t.z]);
    for (const [dx, dz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) {
      const over = roofs.get(`${Math.floor((t.x + dx) / CELL)},${Math.floor((t.z + dz) / CELL)}`) || [];
      if (over.some((r) => r.y > y + 1.5 && pointInRing(t.x + dx, t.z + dz, r.ring))) { bad.push(['roof', t.x, t.z]); break; }
    }
  }
  assert.equal(bad.length, 0, `${bad.length} ${JSON.stringify(bad.slice(0, 4))}`);
});

test('models: flared foot, bark coordinates on wood, triangle budget', async () => {
  const { createModels, VARIANTS } = await import('../src/world/trees/geometry.js');
  const [near, mid] = [createModels(0), createModels(1)];
  const mean = (m) => trees.reduce((n, t) => n + m[t.type * VARIANTS].index.count / 3, 0) / trees.length;
  assert.ok(mean(near) <= 2500 && mean(mid) <= 230, `${mean(near)} ${mean(mid)}`);
  for (const g of near) {
    const p = g.attributes.position, leaf = g.attributes.leaf, col = g.attributes.color, girth = { foot: 0, chest: 0 };
    for (let i = 0; i < p.count; i++) {
      if (leaf.getX(i) > 0) continue;
      const kind = -leaf.getX(i);
      assert.ok(kind > 0 && kind < 6 && kind % 1 > 0.001 && kind % 1 < 0.2, `bark layer + radius ${kind}`);
      assert.ok(col.getY(i) >= 0 && col.getY(i) <= 1 && Number.isFinite(col.getZ(i)));
      const r = Math.hypot(p.getX(i), p.getZ(i)), y = p.getY(i);
      if (Math.abs(y) < 1e-6) girth.foot = Math.max(girth.foot, r);
      if (y > 0.09 && y < 0.2 && r < 0.05) girth.chest = Math.max(girth.chest, r);
    }
    assert.ok(girth.foot > girth.chest * 1.3, `foot ${girth.foot} chest ${girth.chest}`);
  }
});

test('models: from 60 m on a spruce and a cedar still hide their stem (w20: a tuft of leaves on a bare pole)', async () => {
  const { createModels, VARIANTS } = await import('../src/world/trees/geometry.js'), mid = createModels(1);
  for (const [type, from, share] of [[TYPE.SPRUCE, 0.15, 0.93], [TYPE.CEDAR, 0.3, 0.75]]) for (let v = 0; v < VARIANTS; v++) {
    const g = mid[type * VARIANTS + v], p = g.attributes.position, I = g.index.array, T = [];
    for (let t = 0; t < I.length; t += 3) if (g.attributes.leaf.getX(I[t]) > 0) T.push([0, 1, 2].flatMap((k) => [p.getX(I[t + k]), p.getY(I[t + k]), p.getZ(I[t + k])]));
    let hid = 0, n = 0;
    for (let a = 0; a < 2 * Math.PI; a += Math.PI / 6) for (let y = from; y < 0.94; y += 0.01) {          // from the stem outwards: is there a bough before it?
      const c = Math.cos(a), s = Math.sin(a); n++;
      hid += T.some(([ax, ay, az, bx, by, bz, dx, dy, dz]) => {
        const side = (x, z) => x * s - z * c, q = [[side(ax, az), ay - y], [side(bx, bz), by - y], [side(dx, dz), dy - y]];
        const w = [0, 1, 2].map((k) => q[(k + 1) % 3][0] * q[(k + 2) % 3][1] - q[(k + 2) % 3][0] * q[(k + 1) % 3][1]), all = w[0] + w[1] + w[2];
        return Math.abs(all) > 1e-9 && w.every((u) => u / all >= 0) && (w[0] * (ax * c + az * s) + w[1] * (bx * c + bz * s) + w[2] * (dx * c + dz * s)) / all > 0;
      }) ? 1 : 0;
    }
    assert.ok(hid / n > share, `species ${type}, variant ${v}: ${(100 * hid / n).toFixed(0)} % of the stem hidden`);
  }
});

test('viewOrders: every order holds the same triangles, whole leaf cards, those on the camera\'s side first', async () => {
  const { createModels, viewOrders, sideOf, SIDES } = await import('../src/world/trees/geometry.js');
  const models = createModels(0);
  for (const g of [models[2], models[13]]) {
    const I = g.index.array, P = g.attributes.position.array, L = g.attributes.leaf.array, o = viewOrders(g), n = I.length, key = (a, k) => `${a[k]},${a[k + 1]},${a[k + 2]}`;
    const want = Array.from({ length: n / 3 }, (_, t) => key(I, t * 3)).sort().join(' ');
    for (let s = 0; s < SIDES; s++) {
      const a = s / SIDES * 2 * Math.PI, part = o.subarray(s * n, s * n + n);
      assert.equal(sideOf(Math.cos(a), Math.sin(a)), s);
      assert.equal(Array.from({ length: n / 3 }, (_, t) => key(part, t * 3)).sort().join(' '), want);
      // of the leaves, the first third is nearer to that side than the last: by nearly as much as any order could make it (slim crowns too)
      const d = [];
      for (let t = 0; t < n; t += 3) if (L[part[t]] > 0.5) { let v = 0; for (let e = 0; e < 6; e++) v += (P[part[t + e] * 3] * Math.cos(a) + P[part[t + e] * 3 + 2] * Math.sin(a)) / 6; d.push(v); t += 3; }   // middle of a leaf card: two triangles
      const mean = (q) => q.reduce((x, y) => x + y, 0) / q.length, k = Math.floor(d.length / 3), gain = (q) => mean(q.slice(0, k)) - mean(q.slice(-k));
      const got = gain(d), best = gain([...d].sort((x, y) => y - x));
      assert.ok(best > 0.2 && got > 0.85 * best, `side ${s}: ${got.toFixed(2)} of ${best.toFixed(2)}`);
    }
  }
  assert.equal(sideOf(1, -1e-9), 0);
});

test('trees set by hand are all there, also those in the asphalt of a square; and where one stands, neither the crown the survey made nor the tree of the map stands beside it (w30)', () => {
  const rows = JSON.parse(fs.readFileSync(new URL('../pipeline/trees/planted.json', import.meta.url))), set = rows.filter((p) => !p.gone), near = (p, r) => trees.filter((t) => Math.hypot(t.x - p.x, t.z - p.z) < r);
  const lost = set.filter((p) => !near(p, 4.5).length); assert.deepEqual(lost.map((p) => `${p.x}, ${p.z}: ${p.why}`), []);
  // a row with `gone` clears its circle; what stands in it is a tree of another row, or one measured outside that had to step in from a steep bank
  const gone = rows.filter((p) => p.gone), crowns = JSON.parse(gunzipSync(fs.readFileSync(new URL('../pipeline/trees/measured.json.gz', import.meta.url)))).filter(([x, z]) => !gone.some((g) => Math.hypot(g.x - x, g.z - z) < g.gone));
  const left = gone.flatMap((g) => near(g, g.gone - 0.1).filter((t) => !set.some((p) => Math.hypot(t.x - p.x, t.z - p.z) < 2.2) && !crowns.some(([x, z]) => Math.hypot(t.x - x, t.z - z) < 1.1)).map((t) => `${t.x}, ${t.z}: ${g.why}`));
  assert.deepEqual(left, []);
});

test('trees: those planted by hand with a height stand there as high as that (w20: the wooded bank at the Chemin des Epinettes was bald)', () => {
  const want = JSON.parse(fs.readFileSync(new URL('../pipeline/trees/planted.json', import.meta.url))).filter((p) => p.h);
  assert.ok(want.length >= 17);
  const none = want.filter((p) => !trees.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 4 && t.height > p.h - 1.5));
  assert.deepEqual(none.map((p) => `(${p.x}, ${p.z})`), []);
});

test('a raised crown takes its boughs along: none hangs from the foot of the trunk like a hammock (w20)', async () => {
  const { createModels } = await import('../src/world/trees/geometry.js'), { raised } = await import('../src/world/trees/format.js');
  createModels(0).forEach((g, k) => {
    const p = g.attributes.position, leaf = g.attributes.leaf, rise = g.attributes.rise, I = g.index.array, own = g.userData.low;
    for (const base of [0.12, 0.3, 0.45, 0.68]) {
      const y = Array.from({ length: p.count }, (_, i) => raised(p.getY(i), rise.getX(i), base));
      let low = 1, leaves = 1, stretch = 0;
      for (let i = g.userData.stem; i < p.count; i++) if (leaf.getX(i) < 0) low = Math.min(low, y[i]); else leaves = Math.min(leaves, y[i]);
      const long = Math.max(1, (1 - base) / (1 - own));       // (let down, the whole crown gets deeper)
      for (let t = 0; t < I.length; t += 3) if (I[t] >= g.userData.stem && leaf.getX(I[t]) < 0) for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]]]) stretch = Math.max(stretch, Math.abs(y[a] - y[b]) - long * Math.abs(p.getY(a) - p.getY(b)));
      assert.ok(Math.abs(leaves - base) < 0.03, `model ${k} raised to ${base}: its lowest leaf is at ${leaves.toFixed(3)}`);
      assert.ok(low > base - 0.12, `model ${k} raised to ${base}: a bough starts at ${low.toFixed(3)}`);
      assert.ok(stretch < 0.02, `model ${k} raised to ${base}: a bough is drawn out by ${stretch.toFixed(3)} of the tree's height`);
    }
  });
});

test('conifers have green needles, and none is cut off by the edge of its tile', async () => {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(new URL('../public/data/materials/trees-foliage/albedo.webp', import.meta.url).pathname).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const T = info.width / 4;
  for (const [name, type] of [['spruce', TYPE.SPRUCE], ['pine', TYPE.PINE], ['cedar', TYPE.CEDAR]]) {
    let solid = 0, brown = 0, edge = 0;
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const i = (((type >> 2) * T + y) * info.width + (type & 3) * T + x) * info.channels;
      if (data[i + 3] <= 128) continue;
      solid++; if (data[i] > data[i + 1]) brown++;
      if (x < 1 || y < 1 || x > T - 2 || y > T - 2) edge++;
    }
    assert.ok(solid > 0.3 * T * T, `${name}: ${(100 * solid / T / T).toFixed(0)} % of the tile is needles`);
    assert.ok(brown < 0.03 * solid, `${name}: ${(100 * brown / solid).toFixed(1)} % of the needles are brown`);      // the cedar had 21: the rule that keeps twigs brown had taken its tips for wood
    assert.equal(edge, 0, `${name}: needles cut off at the edge of the tile`);
  }
});
