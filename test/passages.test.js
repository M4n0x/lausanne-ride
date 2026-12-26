// Paths against the drawn buildings (tools/ghost-walls.mjs): nobody rides through a drawn wall, nobody is stopped by one
// that is not there, and the openings that pipeline/buildings/passages.py cut are open. Reads public/data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { drawnWalls, ghostWalls, wallNear } from '../tools/ghost-walls.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { pointInRing } from '../src/physics/collision.js';

const data = (p) => JSON.parse(fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url), 'utf8'));
const found = await ghostWalls();
const key = (q) => `${q.b}/${q.way}`;

// Known places, building / way: why. Take a line out when its place is mended; do not add one for a street people ride.
const GHOSTS = {
  '974/44613019': 'Passerelle du Grand-Pont: a 5 cm wedge of the house at the bend of the deck',
  '893/375289912': 'Rotillon, upper walkway: ends at a door above the passage of Rue Centrale',
};
const INVISIBLE = {
  '1124/414813179': 'steps down into a sunken entrance, its door 1.5 m further in',
  '1124/1330192747': 'steps down into a sunken entrance, its door 1.5 m further in',
  '893/375289903': 'Rotillon, upper walkway: on the roof of the ground floor',
  '893/375289912': 'Rotillon, upper walkway: on the roof of the ground floor',
};

test('passages: no way goes through a drawn wall that does not hold the bike', () => {
  assert.ok(found.ways > 5000, `only ${found.ways} ways looked at`);
  const bad = found.ghost.filter((q) => !GHOSTS[key(q)]);
  assert.deepEqual(bad, [], `${bad.length} ghost walls: open the wall or close the path in pipeline/buildings/passages.json`);
  assert.ok(found.ghost.length <= 2, `${found.ghost.length} ghost walls at the known places`);
});

test('passages: no building collider across a way without a drawn wall', () => {
  const bad = found.invisible.filter((q) => !INVISIBLE[key(q)]);
  assert.deepEqual(bad, [], `${bad.length} invisible walls`);
  assert.ok(found.invisible.length <= 10, `${found.invisible.length} invisible walls at the known places`);
});

test('passages: the openings are open, drawn and to ride', () => {
  const { openings } = data('buildings/openings.json');
  const open = openings.filter((o) => o.do !== 'recess' && o.do !== 'portal');
  assert.ok(open.length >= 40, `${open.length} openings`);
  assert.ok(openings.some((o) => o.do === 'portal' && o.way === 23407008), 'the tunnel mouth under the Montbenon terrace');
  for (const list of [found.ghost, found.shut, found.invisible]) for (const q of list) {
    const o = open.find((p) => p.b === q.b && p.way === q.way && inside(p.p, q.x, q.z));
    assert.ok(!o, `a wall in the opening of way ${q.way} through building ${q.b} at (${q.x}, ${q.z})`);
  }
});

/** Inside the ring and 0.3 m or more from its edge. */
function inside(ring, x, z) {
  if (!pointInRing(x, z, ring)) return false;
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length, ex = ring[j] - ring[i], ez = ring[j + 1] - ring[i + 1];
    const t = Math.max(0, Math.min(1, ((x - ring[i]) * ex + (z - ring[i + 1]) * ez) / (ex * ex + ez * ez || 1e-9)));
    if (Math.hypot(ring[i] + ex * t - x, ring[i + 1] + ez * t - z) < 0.3) return false;
  }
  return true;
}

// w19 (reports 17, 18, 22, 24, 25): a pavement mapped on the front, or a bridge along it, had the ground floor cut back under the upper
// ones at 236 houses. pipeline/buildings/overhangs.json lists the fronts where the laser sees a wall and no ground behind it.
const fronts = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/overhangs.json', import.meta.url), 'utf8')).closed;
const offSegment = (x, z, a, b, c, d) => {
  const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1e-9)));
  return Math.hypot(a + ex * t - x, b + ez * t - z);
};

const measured = JSON.parse(fs.readFileSync(new URL('../pipeline/roads/street_survey.json', import.meta.url), 'utf8'));

// Gardens and yards on garages are ground now, their outlines no fronts of houses any more (their walls: test/tops.test.js)
const gardens = JSON.parse(fs.readFileSync(new URL('../pipeline/terrain/tops.json', import.meta.url), 'utf8')).areas.map((a) => a.poly);
const onGarden = (x, z) => gardens.some((g) => pointInRing(x, z, g.flat()) || g.some((a, i) => offSegment(x, z, ...a, ...g[(i + 1) % g.length]) < 0.8));

test('fronts: a line along a house does not cut its ground floor back (w19)', async () => {
  const [grid, hf] = await Promise.all([drawnWalls(), Heightfield.load()]);
  const ways = new Map(data('roads/roads.json').ways.map((w) => [w.id, w]));
  let metres = 0, open = 0, near = 0, lines = 0;
  for (const r of fronts) for (const id of r.ways) {
    const w = ways.get(id);
    if (!w || w.area || w.bridge) continue;
    let least = Infinity;
    for (const R of r.house) for (let i = 0; i < R.length; i++) {
      const [ax, az] = R[i], [bx, bz] = R[(i + 1) % R.length], L = Math.hypot(bx - ax, bz - az);
      for (let s = 0.5; s < L - 0.4; s++) {
        const x = ax + ((bx - ax) * s) / L, z = az + ((bz - az) * s) / L;
        let d = Infinity;
        for (let q = 0; q + 3 < w.pts.length; q += 2) d = Math.min(d, offSegment(x, z, ...w.pts.slice(q, q + 4)));
        least = Math.min(least, d);
        if (d > 1.6 || onGarden(x, z)) continue;
        metres++;
        if (wallNear(grid, x, hf.getHeight(x, z) + 1.6, z) > 0.4) open++;
      }
    }
    lines++;
    if (least < 0.6 && !(id in measured.ways) && !(id in measured.paths)) near++;
  }
  assert.ok(metres > 2500, `${metres} m of front looked at`);
  // what is left: roofs level with the street, tagged passages, seams between two houses (before: 60 %)
  assert.ok(open < 0.16 * metres, `${open} of ${metres} m of front have no wall at 1.6 m`);
  // (not the measured ones: their edges are drawn where the photo has them, 0.3 m from the wall if it is so; the mapped line may lie on it)
  // what is left: ways that end at a door or run through the house (before: 287)
  assert.ok(near <= 45, `${near} of ${lines} lines run less than 0.6 m from the wall`);
});

test('fronts: the reported houses stand on the pavement (w19)', async () => {
  const [grid, hf] = await Promise.all([drawnWalls(), Heightfield.load()]);
  for (const [name, x, z] of [['Rue de Genève (25)', -400.2, -840.9], ['Place de l\'Europe (22)', -287.6, -802.9], ['west end of the row (24)', -371.5, -858.5],
    ['Passerelle du Grand-Pont (18), beside the recess', -189.5, -671.1], ['Place du Tunnel (56)', 62.3, -1189.5]]) {
    const d = wallNear(grid, x, hf.getHeight(x, z) + 1.6, z);
    assert.ok(d < 1, `${name}: nearest wall ${d.toFixed(2)} m from the front`);
  }
});

const houses = () => { const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/buildings/footprints.bin.gz', import.meta.url))); return parseFootprints(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

test('houses that swisstopo calls open hold the bike (w19)', () => {
  const have = new Set(houses().map((f) => f.id));
  // blocks of flats, offices and schools, drawn whole: one rode through them
  assert.deepEqual([255, 338, 464, 677, 974, 1072, 2069, 2518].filter((id) => !have.has(id)), []);
});

test('houses: no outline runs out and back on itself (w19: a line without area, not drawn, stopped the bike on the footbridge through house 741)', () => {
  const bad = [];
  for (const { id, ring: r } of houses()) for (let i = 0, N = r.length / 2; i < N; i++) {
    const [a, p, c] = [i + N - 1, i, i + 1].map((k) => [r[2 * (k % N)], r[2 * (k % N) + 1]]);
    const ux = p[0] - a[0], uz = p[1] - a[1], vx = c[0] - p[0], vz = c[1] - p[1], U = Math.hypot(ux, uz), V = Math.hypot(vx, vz);
    if (Math.min(U, V) > 0.31 && ux * vx + uz * vz < -0.991 * U * V && Math.min(U, V) * Math.abs(ux * vz - uz * vx) < 0.07 * U * V) bad.push(`${id} at ${p.map((v) => v.toFixed(1))}`);
  }
  assert.deepEqual(bad, []);
});

test('bridges: no pier stands in a house (w19)', () => {
  // (chain/241870268: its two piers are measured, they stand against the front of house 515)
  const F = houses(), bad = [];
  for (const s of data('roads/bridges.json').structures) for (const p of s.piers ?? []) {
    const x = p.x - (p.tz * (p.u0 + p.u1)) / 2, z = p.z + (p.tx * (p.u0 + p.u1)) / 2;
    const f = F.find((q) => q.yMax > p.y0 + 2 && q.yMin < p.y1 && pointInRing(x, z, q.ring));
    if (f && s.id !== 'chain/241870268') bad.push(`${s.id} at ${p.x}, ${p.z} in ${f.id}`);
  }
  assert.deepEqual(bad, []);
});

// ---- w19: an opening is as wide as its way, has a frame, and the facade knows it
const all = data('buildings/openings.json').openings;
const { parseShopfronts } = await import('../src/world/buildings/shopfronts.js');
const { portalGeometry } = await import('../src/world/buildings/portals.js');
const panels = parseShopfronts(await assets.loadBinary('buildings/shopfronts.bin.gz'));
const footprints = await assets.loadBinary(FOOTPRINTS_FILE);
const roads = new Map(data('roads/roads.json').ways.map((w) => [w.id, w]));

const COLONNADES = new Set([921511875, 921831489]); // covered=colonnade: open to the street, a step wider on purpose
// a tunnel with walls of its own runs on through the house (THROUGH in pipeline/walls/north.py, its width there): the house is cut round it
const LINED = { 991748204: 2.6 };

test('passages: a mapped foot passage is no wider than its way and 0.6 m', () => {
  const wide = [];
  let n = 0;
  for (const o of all.filter((q) => q.do === 'passage' && q.m && roads.has(q.way) && !COLONNADES.has(q.way))) {
    const w = roads.get(o.way);
    if (!['steps', 'footway', 'path', 'cycleway'].includes(w.kind)) continue;
    for (const [x0, z0, x1, z1] of o.m) {
      // (square to the way: many go in askew)
      const L = Math.hypot(x1 - x0, z1 - z0), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      let t = null, best = Infinity;
      for (let i = 0; i + 3 < w.pts.length; i += 2) {
        const ex = w.pts[i + 2] - w.pts[i], ez = w.pts[i + 3] - w.pts[i + 1], l = Math.hypot(ex, ez), f = Math.max(0, Math.min(1, ((mx - w.pts[i]) * ex + (mz - w.pts[i + 1]) * ez) / (l * l)));
        const d = Math.hypot(w.pts[i] + ex * f - mx, w.pts[i + 1] + ez * f - mz);
        if (d < best) { best = d; t = [ex / l, ez / l]; }
      }
      n++;
      if (L * Math.abs(((x1 - x0) / L) * t[1] - ((z1 - z0) / L) * t[0]) > Math.max(w.width, 1.6, LINED[o.way] ?? 0) + 0.65) wide.push([o.b, o.way, +L.toFixed(1)]);
    }
  }
  assert.ok(n > 40, `${n} mouths`);
  assert.deepEqual(wide, []);
});

test('passages: no shop window, sign panel or street door in the mouth of a passage', () => {
  assert.ok(panels.mouths.length > 100, `${panels.mouths.length} mouths with a frame`);
  const bad = [];
  const at = (x, z, y0, y1, what) => {
    for (const m of panels.mouths) {
      const L = Math.hypot(m.x1 - m.x0, m.z1 - m.z0), tx = (m.x1 - m.x0) / L, tz = (m.z1 - m.z0) / L;
      const s = (x - m.x0) * tx + (z - m.z0) * tz, d = (x - m.x0) * tz - (z - m.z0) * tx;
      if (s > 0.15 && s < L - 0.15 && Math.abs(d) < 0.4 && y1 > Math.max(m.y0, m.y1) + 0.3 && y0 < m.top - 0.3) bad.push(`${what} at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  };
  for (let i = 0; i < panels.n; i++) {
    const [x0, z0, x1, z1, y0, y1, top] = panels.f.subarray(7 * i, 7 * i + 7), n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.2);
    for (let k = 0; k <= n; k++) at(x0 + ((x1 - x0) * k) / n, z0 + ((z1 - z0) * k) / n, Math.min(y0, y1), top, 'shop window');
  }
  const b = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/buildings/details.bin.gz', import.meta.url)));
  for (let i = 0; i < b.readUInt32LE(4); i++) {
    const o = 8 + 24 * i, y = b.readFloatLE(o + 4);
    if (b.readUInt8(o + 20) === 3) at(b.readFloatLE(o), b.readFloatLE(o + 8), y, y + 2.2, 'door');
  }
  assert.deepEqual(bad, []);
});

test('passages: frames stand round the mouths, the arch of the Vieux-Lausanne is round', () => {
  const g = portalGeometry(panels.mouths);
  assert.ok(g.position.length > 9 * 12 * panels.mouths.length && g.position.every(Number.isFinite));
  const arches = panels.mouths.filter((m) => m.look === 2);
  for (const [building, look, half, low, high] of [[744, 2, 1, 2.6, 3.1], [814, 3, 1.3, 3.3, 3.8]]) {      // (814: the Passage de l'Hôtel de Ville, report 99: it brings its own ring of stones)
    const own = panels.mouths.filter((m) => m.look === look && m.building === building); assert.equal(own.length, 2);
    for (const m of own) assert.ok(Math.abs(m.half - half) < 0.01 && m.top - Math.min(m.y0, m.y1) > low && m.top - Math.min(m.y0, m.y1) < high, `${building}: ${m.top - m.y0} m high`);
  }
  assert.equal(arches.length, 2);
  // the pier at the corner is solid, the pavement behind it is open
  const rings = parseFootprints(footprints).filter((r) => r.id === 744).map((r) => r.ring);
  assert.ok(rings.some((r) => pointInRing(25.6, -906.5, r)), 'the corner pier');
  assert.ok(!rings.some((r) => pointInRing(26.7, -907.6, r)), 'the way behind it');
});

test('houses: what the map has as a roof on posts has no walls', () => {
  const rings = parseFootprints(footprints);
  // under the roof: the dome on the Montriond, a yard by the lake road, a porch in Pully
  for (const [name, x, z] of [['yard', -367, 445], ['dome', -749.8, -46.8], ['porch', 966.3, 563.6]]) {
    assert.ok(!rings.some((r) => pointInRing(x, z, r.ring)), `${name}: solid`);
  }
});

test('passages: no lantern and no street plate in the mouth of a passage or on its frame', () => {
  const p = data('props/props.json');
  const bad = [];
  for (const [what, n] of [['lanterns', 3], ['plates', 4]]) {
    for (let i = 0; i < p[what].length; i += n) {
      const x = p[what][i] * p.unit, z = p[what][i + 1] * p.unit;
      for (const o of all) for (const [x0, z0, x1, z1] of o.m ?? []) {
        const L2 = (x1 - x0) ** 2 + (z1 - z0) ** 2, t = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / L2));
        if (Math.hypot(x0 + (x1 - x0) * t - x, z0 + (z1 - z0) * t - z) < 0.5) bad.push(`${what} at ${x.toFixed(1)}, ${z.toFixed(1)} (house ${o.b})`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('passages: two ways side by side leave the walls between house and passage standing (Rue Centrale 24)', async () => {
  const { loadBuildings } = await import('../pipeline/signs/floorlines.mjs');
  const { byId, chunks, decode } = await loadBuildings();
  const Y = 485, cuts = [];            // drawn walls of house 843 at eye level over the foot of the stairs
  for (const [ci, s, n] of byId.get(843)) {
    const d = decode(chunks[ci]), at = (v) => [0, 1, 2].map((k) => d.o[k] + d.pos[4 * v + k] * (d.s.length ? d.s[k] : d.s));
    for (let t = s; t < s + n; t++) {
      const p = [0, 1, 2].map((k) => at(d.idx[3 * t + k])), x = [];
      for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if ((p[a][1] - Y) * (p[b][1] - Y) < 0) { const f = (Y - p[a][1]) / (p[b][1] - p[a][1]); x.push([p[a][0] + f * (p[b][0] - p[a][0]), p[a][2] + f * (p[b][2] - p[a][2])]); }
      if (x.length === 2) cuts.push([...x[0], ...x[1]]);
    }
  }
  const hit = (z, lo, hi) => cuts.some(([x0, z0, x1, z1]) => { if ((z0 - z) * (z1 - z) >= 0) return false; const x = x0 + ((z - z0) / (z1 - z0)) * (x1 - x0); return x > lo && x < hi; });
  for (const z of [-760.6, -761.6, -762.6, -763.4]) assert.ok(hit(z, 35.4, 36.4) && hit(z, 37.6, 38.6), `z ${z}: a side without a wall`);
});

test('passages: the garage at the kerb on the hill of (-1201, -1340) is closed (w19: the pavement drawn through its corner opened its front)', () => {
  assert.deepEqual(data('buildings/openings.json').openings.filter((q) => q.b === 3009), []);
});

// find 115 (w19): the car park beside the station lies on a filled terrace (455.0 m, laser 2025). An aisle on it had a hall cut under it, with
// the slope of the raw ground for a floor.
test('no hall under the car park beside the station', async () => {
  const grid = await drawnWalls();
  for (const [x, z] of [[-103, -190], [-112, -200], [-121, -211], [-120, -224.5], [-104, -214]]) {
    const d = wallNear(grid, x, 452, z);
    assert.ok(d > 3, `a wall ${d.toFixed(1)} m from the middle of the terrace at (${x}, ${z})`);
  }
});
