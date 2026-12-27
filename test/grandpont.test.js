// The Grand-Pont as measured on a photograph of April 2020, and the bar Les Arches in three of its vaults (w19, report 133: "Les arches have
// table inside the Arches actually, these walls inside are weird").
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { at, frame, pier, arch, ROOMS, roomAt, COUNT, WEST, EAST, SPRING, CROWN, R } from '../src/world/roads/grandpont.js';
import { parseVenues, SEAT_R } from '../src/world/venues/format.js';
import { parseNetwork } from '../src/world/traffic/format.js';
import { buildLanes } from '../src/world/traffic/sim.js';
import { parseCover, classAt } from '../src/world/terrain/cover.js';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const gz = (p) => zlib.gunzipSync(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
const { world, heightfield: hf, roads } = await loadWorld();
const venues = parseVenues(json('public/data/venues/venues.json')), walls = JSON.parse(gz('public/data/walls/walls.json.gz')).walls;

/** Rides straight on from (s, u) towards (s1, u1) of the bridge's frame, t seconds; → [s, u, y] on the way */
function ride([s, u], [s1, u1], t, y = 484) {
  const [x, z] = at(s, u), [x1, z1] = at(s1, u1), g = world.groundAt(x, z, y).y, b = createBikeState({ x, z, y: g, heading: Math.atan2(x1 - x, -(z1 - z)) }, world), out = [];
  b.y = g;
  for (let i = 0; i < t * 120; i++) { stepBike(b, { throttle: 0.6, steer: 0, brake: 0, boost: false }, 1 / 120, world); if (i % 6 === 0) out.push([...frame(b.x, b.z), b.y]); }
  return out;
}

test('the piers stand where the photograph has them, with round arches of 7.2 m between them', () => {
  for (const [k, s] of [[6, 56.45], [8, 74.8], [12, 111.49], [13, 120.67]]) assert.ok(Math.abs(pier(k) - s) < 0.2, `pier ${k} at ${pier(k)}`);
  const [a, b] = arch(9);
  assert.ok(Math.abs(b - a - 7.2) < 0.05 && Math.abs(CROWN - SPRING - R) < 1e-9 && COUNT === 16);
});

test('one rides through every open arch, on both sides of the pier in the Rue Centrale, and through the open passages in two piers (after a full rebuild: a young tree stood in arch 8)', () => {
  for (const k of [7, 8, 9, 10, 11, 12, 13, 14]) {
    const s = (arch(k)[0] + arch(k)[1]) / 2, way = ride([s, 7], [s, -9], 9); // (from a standstill, over the kerb: 16 m)
    assert.ok(Math.min(...way.map((p) => p[1])) < EAST - 0.6, `arch ${k}: as far as u ${Math.min(...way.map((p) => p[1])).toFixed(1)}`);
    assert.ok(Math.max(...way.map((p) => p[2])) < 485, `arch ${k}: not on the bridge`);
  }
  for (const k of [8, 9]) assert.ok(Math.max(...ride([pier(k) - 2.4, -1.6], [pier(k) + 2.4, -1.6], 4).map((p) => p[0])) > pier(k) + 1.8, `passage of pier ${k}`);
  for (const k of [10, 11]) assert.ok(Math.max(...ride([pier(k) - 2.4, -1.6], [pier(k) + 2.4, -1.6], 4).map((p) => p[0])) < pier(k), `pier ${k} is walled up`);
});

test('one rides from the square into the three rooms of the bar, on their floors, and no further than their back wall (after a full rebuild)', () => {
  for (const [k, s, deep] of [[4, 41.0, 1.6], [5, 49.5, -4], [6, 63.2, -1.5]]) {
    const m = ROOMS.find((q) => q.k === k), way = ride([s, 6.2], [s, -5], 8), u = Math.min(...way.map((p) => p[1]));
    assert.ok(u < deep, `room ${k}: as far as u ${u.toFixed(1)}`);
    assert.ok(u > -6.25, `room ${k}: through the back wall, u ${u.toFixed(1)}`);
    for (const p of way) if (p[1] < 2.5) assert.ok(Math.abs(p[2] - m.floor) < 0.12, `room ${k}: ${p[2].toFixed(2)} on a floor of ${m.floor}`);
  }
});

test('neither the hill nor a retaining wall stands in the rooms, and the ground outside is no more than a step below their floors (after a full rebuild)', () => {
  for (const m of ROOMS) {
    const [a, b] = arch(m.k);
    for (let s = a + 0.3; s < b; s += 0.6) for (let u = -5.9; u < WEST; u += 0.6) { const h = hf.getHeight(...at(s, u)); assert.ok(h < m.floor + 0.01, `room ${m.k}: ground ${h.toFixed(2)} over the floor at ${s.toFixed(1)}, ${u.toFixed(1)}`); }
    for (let s = a + 0.3; s < b; s += 0.6) { const h = hf.getHeight(...at(s, WEST + 1.2)); assert.ok(h > m.floor - 0.6 && h < m.floor + 0.1, `room ${m.k}: ${h.toFixed(2)} before it at ${s.toFixed(1)}`); }
  }
  for (const w of walls) for (let i = 0; i + 7 < w.p.length; i += 4) for (let t = 0; t <= 1; t += 0.05) {
    const x = w.p[i] + (w.p[i + 4] - w.p[i]) * t, z = w.p[i + 1] + (w.p[i + 5] - w.p[i + 1]) * t, [s, u] = frame(x, z);
    if (w.g && s < pier(4) + 0.5) continue;                                      // (`g`: nothing but the ground's step, behind the front of the four closed arches)
    assert.ok(!(s > pier(0) && s < pier(7) && u > -6 && u < WEST - 0.5), `wall ${w.id} under the arches at ${s.toFixed(1)}, ${u.toFixed(1)}`);
  }
});

test('tables stand on the floors of the rooms, clear of walls and benches, under rows of bulbs', () => {
  const seats = venues.seats.filter((q) => roomAt(q.x, q.z)), bulbs = venues.bulbs.filter((q) => roomAt(q[0], q[2]));
  assert.ok(seats.length >= 15, `${seats.length} tables`);
  assert.deepEqual([4, 6].filter((k) => !seats.some((q) => roomAt(q.x, q.z).k === k)), []);
  for (const q of seats) { assert.equal(q.y, roomAt(q.x, q.z).floor); assert.ok(roomAt(q.x, q.z, SEAT_R[q.kind] - 0.02), `table at ${frame(q.x, q.z)}`); }
  assert.ok(bulbs.length >= 12);
  for (const [x, y, z] of bulbs) assert.ok(y > roomAt(x, z).floor + 2.4 && y < SPRING, `${y}`);
});

test('no path under the bridge leads through its stone (after a full rebuild)', () => {
  const bad = new Set(), hole = (s, u) => [8, 9].some((k) => Math.abs(s - pier(k)) < 1.3) && Math.abs(u + 1.6) < 1.3;
  // (a street's line may run in the strip between its two lanes, where a pier stands: there the sides of a car count, on each lane as it is driven)
  const lines = roads.ways.filter((w) => !w.bridge && !w.tunnel && !w.lc).map((w) => [`${w.id} ${w.name ?? w.kind}`, w.pts, 0]);
  for (const el of buildLanes(parseNetwork(json('public/data/traffic/network.json'))).lanes) if (!el.ys) for (const side of [-0.9, 0, 0.9]) lines.push([`cars on link ${el.link}`, el.pts, side]);
  for (const [name, pts, side] of lines) {
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const [x0, z0, x1, z1] = pts.slice(i, i + 4), l = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(l / 0.4);
      if (Math.hypot(x0 + 219, z0 + 732) > 160) continue;
      for (let j = 0; j <= n; j++) {
        const x = x0 + ((x1 - x0) * j) / n - ((z1 - z0) / l) * side, z = z0 + ((z1 - z0) * j) / n + ((x1 - x0) / l) * side, [s, u] = frame(x, z);
        if (s < pier(7) || s > pier(15) || u < EAST || u > WEST || hf.getHeight(x, z) > 487) continue;
        let free = hole(s, u); for (let k = 7; k < 15; k++) { const [a, b] = arch(k); if (s > a + 0.4 && s < b - 0.4) free = true; }
        if (!free) bad.add(`${name} at ${s.toFixed(1)}, ${u.toFixed(1)}`);
      }
    }
  }
  assert.deepEqual([...bad].slice(0, 5), []);
});

test('the ground under the bridge is asphalt, as on the photograph: the outlines seen from the air had soil and gravel there', () => {
  const cover = parseCover(gz('public/data/terrain/cover.bin.gz'));
  for (let s = pier(7); s < pier(15); s += 0.7) for (let u = EAST; u < WEST + 3; u += 0.7) assert.ok(![1, 2, 3, 4].includes(classAt(cover, ...at(s, u))), `${s.toFixed(1)}, ${u.toFixed(1)}`);
});
