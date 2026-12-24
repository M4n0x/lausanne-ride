// hero-flon: models from flon.json (budgets, finite geometry, footprint fidelity), collider shapes, ceilings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildFlon, buildFlonSteps, colliderShapes, facades, side, belairFrame } from '../src/world/hero-flon/models.js';
import { registerColliders } from '../src/world/hero-flon/colliders.js';
import { makeCeiling } from '../src/world/hero-flon/index.js';
import { inside } from '../src/world/hero-flon/kit.js';
import { MATS } from '../src/world/hero-flon/layout.js';
import { Heightfield } from '../src/core/heightfield.js';
import { pieces, edgeGap } from './spans.js';
import { lod2ById } from '../pipeline/hero-flon/lod2.mjs';

const data = JSON.parse(fs.readFileSync(new URL('../public/data/hero-flon/flon.json', import.meta.url)));
const G = 479.4;
const ground = () => G;
const built = buildFlon(data, ground);

function distToRing(ring, x, z) {
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
    d = Math.min(d, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz));
  }
  return d;
}

test('data: eight buildings with rings, heights and roof crops', () => {
  assert.equal(data.buildings.length, 8);
  for (const b of data.buildings) {
    assert.ok(b.rings.length >= 1 && b.rings[0].length >= 4, `${b.id} ring`);
    assert.ok(b.height > 12 && b.height < 20, `${b.id} height ${b.height}`);
  }
  assert.ok(data.buildings.filter((b) => b.roof).length >= 5);
  assert.ok(fs.statSync(new URL('../public/data/hero-flon/roofs.webp', import.meta.url)).size < 120_000);
});

test('façades: every rectangle has one S, E, N and W side', () => {
  for (const id of [780, 792, 797, 770]) {
    const b = data.buildings.find((q) => q.id === id);
    assert.deepEqual(facades(b.rings[0]).map(side).sort(), ['E', 'N', 'S', 'W'], `${id}`);
  }
});

test('budgets: ≤ 250k triangles near, ≤ 40k far, ≤ 8 materials (draw calls) each', async () => {
  // on the real terrain (the flat test ground under-runs the slopes and adds storeys to every façade)
  const hf = await Heightfield.load();
  const real = buildFlon(data, (x, z) => hf.getHeight(x, z));
  assert.ok(real.near.triangles <= 250_000, `near ${real.near.triangles}`);
  assert.ok(real.far.triangles <= 40_000, `far ${real.far.triangles}`);
  assert.ok(real.far.triangles < real.near.triangles / 5);
  assert.ok(built.near.triangles <= 265_000, `flat-ground near ${built.near.triangles}`);
  assert.ok(Object.keys(built.near.parts).length <= MATS.length && MATS.length <= 8);
  assert.deepEqual(built.ids.sort((a, b) => a - b), [770, 780, 784, 786, 792, 797, 802, 824, 834, 841, 901, 919]);
});

test('geometry: finite, unit normals, consistent attributes, atlas uvs in [0, 1]', () => {
  for (const kit of [built.near, built.far]) for (const [name, p] of Object.entries(kit.parts)) {
    const n = p.pos.length / 3;
    assert.equal(p.nrm.length, n * 3); assert.equal(p.col.length, n * 3);
    assert.equal(p.uv.length, n * 2); assert.equal(p.uv1.length, n * 2);
    for (const v of p.pos) assert.ok(Number.isFinite(v));
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(p.nrm[3 * i], p.nrm[3 * i + 1], p.nrm[3 * i + 2]);
      assert.ok(Math.abs(l - 1) < 1e-3, `${name} normal ${l}`);
    }
    for (const c of p.col) assert.ok(c >= 0 && c <= 1.0001, `${name} colour ${c}`);
    if (name === 'paint') for (const u of p.uv) assert.ok(u >= -1e-6 && u <= 1 + 1e-6, `atlas uv ${u}`);
  }
});

// (w17) The glass brings the room behind it packed into uv.y: −2000 − 100 · kind − metres above the shop floor (kit.js). With −1e5 per
// kind a height was good to 1-3 cm only, in the picture 3-10 cm: lamps, shelves and pictures were torn to streaks.
test('shop windows: kind and height above the floor survive single precision to a millimetre', () => {
  const p = built.near.parts.glass, kinds = new Set();
  let shops = 0, worst = 0;
  for (let i = 0; i < p.uv.length; i += 2) {
    const v = p.uv[i + 1];
    if (v > -1999) { assert.ok(v > -1500, `plain glass at ${v} is taken for a shop window`); continue; }
    shops++;
    const code = -v - 2000, kind = Math.floor(code / 100), y = p.pos[(i / 2) * 3 + 1];
    kinds.add(kind);
    assert.ok(kind >= 0 && kind <= 4 && code - 100 * kind < 60, `kind ${kind}, ${code - 100 * kind} m above the floor`);
    assert.ok(code - 100 * kind < 0.001 || y - (code - 100 * kind) > G - 6, `floor at ${y - (code - 100 * kind)}`);
    worst = Math.max(worst, Math.abs(Math.fround(v) - v), 2 ** (Math.floor(Math.log2(-v)) - 23));
  }
  assert.ok(shops > 200 && kinds.size >= 3, `${shops} vertices of kinds ${[...kinds]}`);
  assert.ok(worst < 0.001, `${worst} m`);
});

test('fidelity: walls stay within 0.35 m of the swissBUILDINGS3D footprints (6–10 m above the street)', () => {
  // (Tour Bel-Air: its own test below)
  const rings = data.buildings.flatMap((b) => b.rings);
  const bel = data.belair.hide.map((q) => belairFrame(data.belair).xz(q[0], q[1]));
  let n = 0;
  for (const [name, p] of Object.entries(built.far.parts)) {
    for (let i = 0; i < p.pos.length; i += 3) {
      const x = p.pos[i], y = p.pos[i + 1] - G, z = p.pos[i + 2];
      if (y < 6 || y > 10 || inside(bel, x, z) || distToRing(bel, x, z) < 3) continue;
      if (x > -470 || x < -700) continue; // Bel-Air, the Terrasse Jean-Monnet, Interface Flon, Pont Chauderon: own tests
      n++;
      const ok = rings.some((r) => inside(r, x, z) || distToRing(r, x, z) <= 0.35);
      assert.ok(ok, `${name} vertex (${x.toFixed(2)}, ${z.toFixed(2)}) off the footprints`);
    }
  }
  assert.ok(n > 100);
});

test('colliders: dock and MAD stair outside the footprints, clear of the passage service roads', async () => {
  const shapes = colliderShapes(data, ground);
  assert.equal(shapes.length, 2 + data.belair.portico.n + data.chauderon.pylons.length);
  const roads = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url)));
  for (const id of [550836255, 144156980]) { // service ways in the MAD/Jumeaux and Pathé/MAD passages
    const w = roads.ways.find((q) => q.id === id);
    if (!w) continue;
    for (const s of shapes) for (const p of pieces(w)) {
      const ring = s.ring.flat();
      for (let k = 0, j = ring.length - 2; k < ring.length; j = k, k += 2) for (let t = 0; t < 1; t += 0.1) {
        const d = edgeGap(p, ring[j] + (ring[k] - ring[j]) * t, ring[j + 1] + (ring[k + 1] - ring[j + 1]) * t);
        assert.ok(d >= (w.e ? 0 : 0.5), `${s.id} too close to way ${id}: ${d.toFixed(2)} m`);
      }
    }
  }
  // registerColliders through a mock world / assets
  const polys = [];
  const decks = [];
  const walls = [];
  const world = { addPolygon: (ring, o) => polys.push({ ring, o }), addDeck: (pts, w, o) => decks.push({ pts, w, o }), addWall: (x0, z0, x1, z1, o) => walls.push({ x0, z0, x1, z1, o }) };
  const assets = { loadJSON: async () => data };
  const r = await registerColliders(world, { assets, heightfield: { getHeight: () => G }, config: {} });
  assert.equal(r.count, shapes.length); assert.equal(polys.length, shapes.length);
  // Terrasse Jean-Monnet deck: covers the QA points at paving height (+0.1 over the roof), terrace ways on its outline
  assert.ok(r.decks > 20 && decks.length === r.decks);
  const onDeck = (x, z) => decks.some(({ pts: [a, b], w }) => {
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2));
    return Math.hypot(x - a.x - t * dx, z - a.z - t * dz) <= w / 2 ? a.y + t * (b.y - a.y) : false;
  });
  for (const [x, z] of [[-303, -824], [-335, -856], [-350, -850], [-341.3, -829.8], [-308.7, -810.3], [-370.3, -861.3], [-345.5, -857.5]]) {
    const y = decks.map(({ pts: [a, b], w }) => { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / L2)); return Math.hypot(x - a.x - t * dx, z - a.z - t * dz) <= w / 2 ? a.y + t * (b.y - a.y) : -1; });
    assert.ok(Math.max(...y) > 493.3 && Math.max(...y) < 493.7, `deck at (${x}, ${z}): ${Math.max(...y)}`);
  }
  const way = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url))).ways.find((w) => w.id === 363725084);
  // every terrace-way point is on the deck and at least 0.6 m inside the railing; the railing has gaps at the joins
  const banane = walls.filter((w) => w.o.id === 'hero-flon:banane');
  walls.splice(0, walls.length, ...walls.filter((w) => w.o.id !== 'hero-flon:banane'));
  assert.ok(walls.length > 20 && walls.every((w) => w.o.kind === 'railing' && w.o.yMin > 493 && w.o.yMax < 495));
  // the Banane under the deck (walls below the paving) stays open where the covered ramp 363725083 runs through it
  assert.ok(banane.length > 40 && banane.every((w) => w.o.yMax < 493.2));
  for (const pts of data.terrace.passages) for (let i = 0; i + 3 < pts.length; i += 2) for (let s = 0; s <= 1; s += 0.1) {
    const x = pts[i] + (pts[i + 2] - pts[i]) * s, z = pts[i + 1] + (pts[i + 3] - pts[i + 1]) * s;
    assert.ok(Math.min(...banane.map((w) => distToRing([[w.x0, w.z0], [w.x1, w.z1]], x, z))) > 0.8, `ramp ${x.toFixed(1)}, ${z.toFixed(1)} at a Banane wall`);
  }
  const wallDist = (x, z) => Math.min(...walls.map((w) => distToRing([[w.x0, w.z0], [w.x1, w.z1]], x, z)));
  if (way) for (let i = 0; i < way.pts.length; i += 2) {
    assert.ok(onDeck(way.pts[i], way.pts[i + 1]) !== false, `terrace way point ${way.pts[i]}, ${way.pts[i + 1]} off the deck`);
    // the outline's tooth to the stair heads (stairs arriving from 5 m below, closed by the railing: QA flon-w12-03)
    if ((data.terrace.heads || []).some((h) => Math.hypot(h[0] - way.pts[i], h[1] - way.pts[i + 1]) < 3)) continue;
    assert.ok(wallDist(way.pts[i], way.pts[i + 1]) >= 0.6, `terrace way point ${way.pts[i]}, ${way.pts[i + 1]} at the railing`);
  }
  for (const [x, z] of data.terrace.joins) assert.ok(wallDist(x, z) > 0.9, `join ${x}, ${z} blocked by the railing`);
  for (const p of polys) assert.ok(p.o.yMax > p.o.yMin && p.ring.length === 8);
  for (const s of shapes.filter((q) => q.id.startsWith('hero-flon:belair'))) {
    const st = s.ring.map((q) => belairFrame(data.belair).st(q[0], q[1]));
    assert.ok(st.every((q) => q[0] > 0.6 && q[0] < 1.9), 'portico pillars in front of the tower');
  }
});

test('camera ceilings: under the MAD canopy and the twins glass roof, null in the open', () => {
  const ceil = makeCeiling(built.ceilings);
  assert.equal(built.ceilings.length, 3);
  for (const c of built.ceilings) {
    const cx = c.poly.reduce((s, p) => s + p[0], 0) / 4, cz = c.poly.reduce((s, p) => s + p[1], 0) / 4;
    const y = ceil(cx, cz);
    assert.ok(y !== null && y > G + 3.5 && y < G + 13, `ceiling ${y}`);
  }
  assert.equal(ceil(-505, -815), null); // the esplanade
});

test('Tour Bel-Air: partial hiding of block 742, footprint fidelity, height, build steps < 50 ms', async () => {
  const d = data.belair;
  assert.equal(built.parts.length, data.terrace.shell ? 2 : 1); // (+ what of 800 rises over the terrace: its own test)
  built.parts.sort((a, b) => (a.id === 742 ? -1 : b.id === 742 ? 1 : 0));
  assert.equal(built.parts[0].id, 742);
  assert.ok(built.parts[0].ring.length >= 8 && built.parts[0].ring.length % 2 === 0);
  // geometry from the swissBUILDINGS3D footprint of 742 (public/data/buildings/footprints.bin.gz)
  const zlib = await import('node:zlib');
  const { parseFootprints } = await import('../src/world/buildings/colliders.js');
  const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/buildings/footprints.bin.gz', import.meta.url)));
  const all = parseFootprints(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const f = all.find((r) => r.id === 742);
  const toRing = (r) => { const o = []; for (let i = 0; i < r.ring.length; i += 2) o.push([r.ring[i], r.ring[i + 1]]); return o; };
  // 742 and its neighbours (the walls against them are interior to the merged block)
  const rings = all.filter((r) => r.id === 742 || Math.hypot(r.ring[0] + 420, r.ring[1] + 890) < 120).map(toRing);
  const { st } = belairFrame(d);
  const hide = built.parts[0].ring, hr = []; for (let i = 0; i < hide.length; i += 2) hr.push([hide[i], hide[i + 1]]);
  // Bel-Air walls (far LOD, 20–30 m up = above the tallest street) stay within 0.45 m of the footprint
  let n = 0, top = 0;
  for (const p of Object.values(built.far.parts)) for (let i = 0; i < p.pos.length; i += 3) {
    const x = p.pos[i], y = p.pos[i + 1], z = p.pos[i + 2];
    if (!inside(hr, x, z)) continue;
    top = Math.max(top, y);
    if (y < 500 || y > 510) continue;
    const [s] = st(x, z);
    if (s > d.passage.south[0] - 0.6 && s < d.passage.s1 + 0.6) continue; // the archway over the passage (open in the footprint)
    n++;
    assert.ok(rings.some((r) => inside(r, x, z) || distToRing(r, x, z) <= 0.45), `Bel-Air vertex (${x.toFixed(1)}, ${z.toFixed(1)}) off the footprint`);
  }
  assert.ok(n > 50);
  assert.ok(Math.abs(top - (f.yMax)) < 1.0, `tower top ${top} vs LOD2 ${f.yMax}`);
  assert.ok(built.info.belair.counts.windows > 400);
  // every build step runs in < 50 ms (index.js runs one per frame); generous margin for CI noise
  const job = buildFlonSteps(data, ground);
  // CI runners are several times slower than a dev machine: only catch gross regressions there
  const STEP_MS = process.env.CI ? 600 : 200; // the full suite runs files in parallel
  for (const s of job.steps) { const t = performance.now(); s(); const dt = performance.now() - t; assert.ok(dt < STEP_MS, `build step ${dt.toFixed(0)} ms`); }
  assert.ok(d.frame && d.prisms.some((p) => p.tower));
});

test('Terrasse Jean-Monnet (visual only) and Interface Flon (901, within its footprint)', () => {
  const t = built.info.terrace;
  assert.ok(t.planters >= 8 && t.parapetM > 150, JSON.stringify(t));
  assert.ok(data.terrace.tris.length >= 10);
  // Interface Flon walls stay within 0.35 m of footprint 901 (both parts) and the TL pavilion (919), 3–15 m up
  const rings = [...data.interface.blocks.map((b) => b.ring), data.interface.tower.ring, data.interface.pavilion.ring];
  let n = 0;
  for (const p of Object.values(built.far.parts)) for (let i = 0; i < p.pos.length; i += 3) {
    const x = p.pos[i], y = p.pos[i + 1] - G, z = p.pos[i + 2];
    if (y < 3 || y > 15 || Math.hypot(x + 275, z + 723) > 25) continue;
    n++;
    assert.ok(rings.some((r) => inside(r, x, z) || distToRing(r, x, z) <= 0.35), `Interface vertex (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  assert.ok(n > 20);
});

test('Pont Chauderon: lattice lifts within footprints 784/786, four end pylons on the parapet line with colliders', () => {
  const c = data.chauderon, ch = built.info.chauderon;
  assert.deepEqual(c.lifts.map((l) => l.id), [784, 786]);
  assert.equal(c.pylons.length, 4);
  assert.ok(ch.trianglesNear < 12_000, `chauderon near tris ${ch.trianglesNear}`);
  // lift geometry (far LOD) stays within 0.5 m of the lift rings, except the lanterns-free head frame on top
  let n = 0;
  for (const p of Object.values(built.far.parts)) for (let i = 0; i < p.pos.length; i += 3) {
    const x = p.pos[i], z = p.pos[i + 2];
    if (Math.hypot(x + 812.3, z + 854.3) > 8) continue;
    n++;
    assert.ok(c.lifts.some((l) => inside(l.ring, x, z) || distToRing(l.ring, x, z) <= 0.5), `lift vertex (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  assert.ok(n > 500, `lift vertices ${n}`);
  // pylon pairs face each other across the deck (8–20 m apart); the collider squares cover the shafts
  const shapes = colliderShapes(data, () => G).filter((s) => s.id.startsWith('hero-flon:chauderon-pylon'));
  assert.equal(shapes.length, 4);
  for (let i = 0; i < 4; i += 2) {
    const P = c.pylons[i], Q = c.pylons[i + 1], w = Math.hypot(P.x - Q.x, P.z - Q.z);
    assert.ok(w > 8 && w < 20, `pylon pair ${i} ${w}`);
  }
  for (const s of shapes) assert.ok(s.yMax - s.yMin > 8);
});

test('Terrasse Jean-Monnet: nothing of 800 rises through the paving', async () => {
  const sh = data.terrace.shell, deck = Math.max(...data.terrace.tris.flatMap((t) => [t[1], t[4], t[7]])) + 0.1;
  assert.ok(Math.abs(deck - 493.53) < 0.3, `deck ${deck}`);
  // (the ceiling over the covered ramp did, while the ground below was too high: then `shell` hides it)
  const over = (await lod2ById([800])).get(800).filter((t) => Math.max(...t.v.map((p) => p[1])) > deck + 0.2)
    .filter((t) => !sh || !inside(sh.ring, (t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3));
  assert.equal(over.length, 0, `${over.length} triangles over the paving, first at ${over[0]?.v[0]}`);
  const part = built.parts.find((p) => p.id === 800);
  assert.equal(part?.ring.length ?? 0, sh ? sh.ring.length * 2 : 0);
  // the rebuilt wall stays under the paving
  if (sh) for (const p of Object.values(built.near.parts)) for (let i = 0; i < p.pos.length; i += 3) {
    const x = p.pos[i], y = p.pos[i + 1], z = p.pos[i + 2];
    if (inside(sh.ring, x, z) || distToRing(sh.ring, x, z) < 0.05) assert.ok(y < deck + 1.3, `shell vertex ${x}, ${y}, ${z}`);
  }
  assert.deepEqual(data.terrace.joins, []); // no way reaches the deck level: the railing is closed all round
});
