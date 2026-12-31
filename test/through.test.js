// Public ways lead through in the game as they do in reality (w19): the Chemin de Montolivet under the railway, paths beside houses, level paths.
// Data: public/data (committed). Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { aside, buildGraph } from '../src/robot/graph.js';
import { around } from '../src/world/roads/grandpont.js';
import { wayOut } from '../src/robot/planners.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url));
let world, hf, roads, config;
before(async () => { ({ world, heightfield: hf, roads, config } = await loadWorld()); });

// The street's middle and level on the laser points of 2025, from the upper end to the lower one: x, z, height
const STREET = [[413.6, 96, 447.8], [413.3, 100, 447.0], [413.0, 103.8, 446.4], [411.9, 113.2, 444.45], [411.4, 117.2, 443.75], [411.2, 121, 443.0], [409.3, 141, 439.2],
  [407.7, 159.6, 435.6], [407.3, 163.6, 435.05], [406.8, 169.5, 434.4]];

/** Rides along a line of points, pedalling, steering at a point 3 m ahead. Returns { left: m to the end, off: largest distance to the measured level }. */
function ride(P, seconds = 60) {
  const cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum.at(-1);
  const at = (s) => { let i = 1; while (i < P.length - 1 && cum[i] < s) i++; const f = Math.min(1, (s - cum[i - 1]) / (cum[i] - cum[i - 1])); return P[i].map((v, k) => P[i - 1][k] + f * (v - P[i - 1][k])); };
  const a = at(0), b = at(3), st = createBikeState({ x: a[0], z: a[1], heading: Math.atan2(b[0] - a[0], -(b[1] - a[1])) }, world);
  let s = 0, off = 0;
  for (let t = 0; t < seconds && L - s > 1.5; t += STEP) {
    for (let d = s + 0.5; d > s && d <= L; d += 0.5) { const p = at(d), q = at(s); if (Math.hypot(p[0] - st.x, p[1] - st.z) < Math.hypot(q[0] - st.x, q[1] - st.z)) s = d; else break; }
    const to = at(Math.min(L, s + 3)), want = Math.atan2(to[0] - st.x, -(to[1] - st.z));
    const e = Math.atan2(Math.sin(want - st.heading), Math.cos(want - st.heading));
    stepBike(st, { throttle: st.speed < 5 ? 1 : 0, brake: st.speed > 6 ? 1 : 0, steer: Math.max(-1, Math.min(1, 2.5 * e)) }, STEP, world);
    off = Math.max(off, Math.abs(st.y - at(s)[2]));
  }
  return { left: L - s, off };
}

test('Chemin de Montolivet: down and up under the railway, on the street’s own level', () => {
  for (const [name, P] of [['down', STREET], ['up', [...STREET].reverse()]]) {
    const r = ride(P);
    assert.ok(r.left < 2, `${name}: ${r.left.toFixed(1)} m short of the other end`);
    assert.ok(r.off < 0.7, `${name}: ${r.off.toFixed(2)} m off the measured level`);
  }
});

test('Chemin de Montolivet: tracks and road lie over it, level, with no trench', () => {
  for (const [x, z, y] of [[411, 107, 449.6], [413, 109, 449.7], [410, 124.3, 446], [410, 131, 445.6], [408, 138, 445.6], [409, 144, 445.6], [408, 153, 441], [408, 157, 441]]) {
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.5, `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)} instead of ${y}`);
  }
  const g = buildGraph(roads, { heightfield: hf, world, bounds: config.bounds });
  for (const id of [1243248404, 1243248405, 45873086, 45873087]) assert.ok(g.ways.some((w) => (w.id ?? w.way?.id) === id), `way ${id} is one that can be ridden`);
});

test('corners of the ground beside paths stand where the laser of 2025 has them', () => {
  const m = JSON.parse(read('public/data/terrain/meta.json')), raw = read('public/data/terrain/height.bin');
  const q = JSON.parse(read('pipeline/terrain/path_levels.json')), corners = [...q.corners, ...q.hand];
  assert.ok(corners.length > 50);
  const bad = corners.filter(([x, z, y]) => Math.abs(m.offset + m.scale * raw.readUInt16LE(2 * (((z - m.z0) / m.res) * m.cols + (x - m.x0) / m.res)) - y) > 0.05);
  assert.deepEqual(bad.slice(0, 5), []);
});

test('no footpath runs through the corner of a house', () => {
  const raw = zlib.gunzipSync(read('public/data/buildings/footprints.bin.gz')), rings = [];
  for (let k = 0, o = 8; k < raw.readUInt32LE(4); k++) {
    const y0 = raw.readFloatLE(o + 4), n = raw.readUInt32LE(o + 12), p = [];
    for (let i = 0; i < n; i++) p.push([raw.readFloatLE(o + 16 + 8 * i), raw.readFloatLE(o + 20 + 8 * i)]);
    o += 16 + 8 * n;
    if (n > 2 && y0 < hf.getHeight(...p[0]) + 2) rings.push(p);
  }
  const depth = (p, x, z) => {                         // m inside the ring, 0: outside
    let ins = false, d = Infinity;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, az] = p[j], [bx, bz] = p[i], ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1)));
      d = Math.min(d, Math.hypot(ax + t * ux - x, az + t * uz - z));
      if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) ins = !ins;
    }
    return ins ? d : 0;
  };
  const box = rings.map((p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))]);
  // measured houses beside paths that maps draw a little into them (a passage leads deeper into its house than 0.6 m)
  const at = [[45781018, -383.2, -1037.9], [299283539, -512.9, -1093.2], [293241959, -159.5, 4.0], [342353717, 607.2, -1221.4]];
  for (const [id, x0, z0] of at) {
    const w = roads.ways.find((v) => v.id === id);
    let most = 0;
    for (let i = 2; i < w.pts.length; i += 2) for (let f = 0; f <= 1; f += 0.05) {
      const x = w.pts[i - 2] + f * (w.pts[i] - w.pts[i - 2]), z = w.pts[i - 1] + f * (w.pts[i + 1] - w.pts[i - 1]);
      if (Math.hypot(x - x0, z - z0) > 6) continue;
      rings.forEach((p, k) => { if (x > box[k][0] && x < box[k][2] && z > box[k][1] && z < box[k][3]) most = Math.max(most, depth(p, x, z)); });
    }
    assert.ok(most < 0.05, `way ${id} runs ${most.toFixed(2)} m inside a house`);
  }
});

/** Along the middle of a way every 0.35 m: { x, z, y, hit }. */
function along(w) {
  const p = w.pts, out = [];
  for (let i = 1, y = null; i < p.length / 2; i++) {
    const dx = p[2 * i] - p[2 * i - 2], dz = p[2 * i + 1] - p[2 * i - 1], n = Math.max(1, Math.round(Math.hypot(dx, dz) / 0.35));
    for (let k = i > 1 ? 1 : 0; k <= n; k++) {
      const x = p[2 * i - 2] + (dx * k) / n, z = p[2 * i - 1] + (dz * k) / n;
      y = world.groundAt(x, z, (y ?? w.ys?.[0] ?? hf.getHeight(x, z)) + 1, {}).y;
      const h = world.collide(x, z, 0.3, y, {});
      out.push({ x, z, y, hit: h.hit ? String(h.id ?? h.kind) : null });
    }
  }
  return out;
}

/** Cars stand in the bays as measured (w20): where one lies across the map's line the street leads past it, and that is where one rides. */
const PARKED = ['car', 'moto'];
/** (w20u) and past the posts on the refuges, which stand on the map's line in the middle of the road */
const POSTS = JSON.parse(read('public/data/props/props.json')).refugeposts ?? [], post = (q) => { for (let i = 0; i < POSTS.length; i += 3) if (Math.hypot(POSTS[i] / 10 - q.x, POSTS[i + 1] / 10 - q.z) < 0.6) return true; return false; };
const past = (S) => (S.some((q) => PARKED.includes(q.hit) || (q.hit && post(q))) ? aside(S, world).map((q) => { const h = world.collide(q.x, q.z, 0.3, q.y, {}); return { ...q, hit: h.hit ? String(h.id ?? h.kind) : null }; }) : S);

test('nothing stands across a street, and no pit of a stair lies in one', () => {
  const STREETS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'cycleway', 'busway', 'primary_link', 'secondary_link', 'tertiary_link']);
  // [way, x, z, m]: the long bench that closes the end of this street, before its stairs (laser 2025, report 48); the pier of the Grand-Pont that stands in the pale
  // strip in the middle of the Rue Centrale: the lanes lead past it on either side (lanes-clear.test.js drives them)
  const STANDS = [[46788218, 492.65, -721.38, 3.5], [86072783, -191.1, -692.4, 6]];
  const b = config.bounds, bad = [];
  let n = 0;
  for (const w of roads.ways) {
    if (!STREETS.has(w.kind) || w.tunnel || w.indoor || w.area || w.pts.length < 4) continue;
    const S = past(along(around(w))).filter((q) => q.x > b.xMin + 12 && q.x < b.xMax - 12 && q.z > b.zMin + 12 && q.z < b.zMax - 12); n++;
    const hit = S.find((q) => q.hit && !STANDS.some(([id, x, z, r]) => w.id === id && Math.hypot(q.x - x, q.z - z) < r)), step = S.find((q, i) => i > 1 && Math.hypot(S[i - 2].x - q.x, S[i - 2].z - q.z) < 0.8 && Math.abs(S[i - 2].y - q.y) > 0.5);
    if (hit) bad.push(`${w.id} ${w.name}: ${hit.hit} at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}`);
    if (step) bad.push(`${w.id} ${w.name}: a step at ${step.x.toFixed(1)}, ${step.z.toFixed(1)}`);
  }
  assert.ok(n > 500);
  assert.deepEqual(bad, []);
});

test('the sidewalk of a bridge reaches from abutment to abutment', () => {
  const S = [1355620605, 1355620604].flatMap((id) => along(roads.ways.find((w) => w.id === id)));
  for (const [i, q] of S.entries()) {
    assert.equal(q.hit, null, `${q.hit} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
    assert.ok(Math.abs(q.y - 432.1) < 0.4, `${q.y.toFixed(2)} at ${q.x.toFixed(1)}, ${q.z.toFixed(1)}`);
    if (i) assert.ok(Math.abs(q.y - S[i - 1].y) < 0.3);
  }
});

test('Escaliers du Marché: the passage under the Rue Pierre-Viret opens on the foot of its stair', () => {
  for (const [x, z, y] of [[25.1, -913.6, 510.2], [25.6, -914.5, 510.3], [26.1, -915.4, 510.4], [26.6, -916.2, 510.8]]) {
    const h = world.collide(x, z, 0.3, y, {});
    assert.equal(h.hit, false, `${h.id} at ${x}, ${z}`);
  }
});

test('Escaliers du Marché: one rides up and down the whole stair, from the passage to the covered flights (report 138)', () => {
  const pts = [5119059, 302056840].flatMap((id) => { const p = roads.ways.find((w) => w.id === id).pts; return Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]); });
  for (const [name, P, y] of [['up', pts, 509.1], ['down', [...pts].reverse(), 513.7]]) {
    const s = createBikeState({ x: P[0][0], z: P[0][1], y, heading: Math.atan2(P[1][0] - P[0][0], -(P[1][1] - P[0][1])) }, world); s.y = y;
    let i = 1, t = 0;
    for (; i < P.length && t < 30; t += STEP) {
      const dx = P[i][0] - s.x, dz = P[i][1] - s.z;
      if (Math.hypot(dx, dz) < 0.7) { i++; continue; }
      const e = Math.atan2(dx, -dz) - s.heading, a = Math.atan2(Math.sin(e), Math.cos(e));
      stepBike(s, { throttle: Math.abs(a) > 0.8 ? 0.3 : 1, steer: Math.max(-1, Math.min(1, a * 2.5)), brake: 0, boost: false }, STEP, world);
    }
    assert.equal(i, P.length, `${name}: stopped at ${s.x.toFixed(2)}, ${s.z.toFixed(2)}, ${s.y.toFixed(2)}`);
  }
});

test('flights are no wider than their treads', () => {
  const narrow = JSON.parse(read('pipeline/stairs/widths.json')), { flights } = JSON.parse(read('public/data/stairs/stairs.json'));
  assert.ok(Object.keys(narrow).length > 20);
  for (const [id, [a, b]] of Object.entries(narrow)) {
    const f = flights.find((q) => q.id === +id);
    if (f) assert.ok(Math.abs(f.w - a - b) < 0.06, `${id}: ${f.w} m, measured ${(a + b).toFixed(2)}`);
  }
});

test('robot: out of a yard round the houses, and never from the street into the subway under it', () => {
  const g = buildGraph(roads, { heightfield: hf, world, bounds: config.bounds });
  const s = { x: 179.3, z: -342.9 };      // the yard behind the Avenue de la Gare 4, where a bike station stood until w20x (report 150)
  const r = wayOut(g, world, s.x, s.z, hf.getHeight(s.x, s.z));
  assert.ok(r && r.pts.length > 2);
  for (let i = 1; i < r.pts.length; i++) {
    const a = r.pts[i - 1], b = r.pts[i], L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let k = 0; k <= L; k += 0.3) assert.equal(world.collide(a.x + ((b.x - a.x) * k) / L, a.z + ((b.z - a.z) * k) / L, 0.3, a.y + ((b.y - a.y) * k) / L, {}).hit, false);
  }
  for (const w of g.ways.filter((q) => [345760468, 1224488624, 1426400967].includes(q.id))) for (const n of w.nodes ?? []) assert.ok(g.nodeY(n) > 446, `way ${w.id} runs on the square`);
});

test('driveways keep clear of houses, and a path goes round the corner it cut', () => {
  for (const id of [48517584, 48406876, 141864809, 293241200]) {
    const S = along(roads.ways.find((w) => w.id === id)), hit = S.find((q, i) => i > 1 && i < S.length - 2 && q.hit?.startsWith('building'));
    assert.equal(hit, undefined, hit && `${id}: ${hit.hit} at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}`);
  }
});

test('no mapped wall stands across a way: where one is drawn over it, the way has its gap', () => {
  const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };
  const ways = JSON.parse(read('public/data/roads/roads.json')).ways.filter((w) => !w.bridge && !w.tunnel && !w.ys && !w.area && !['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind));
  const segs = ways.flatMap((w) => Array.from({ length: w.pts.length / 2 - 1 }, (_, k) => [w.id, [w.pts[2 * k], w.pts[2 * k + 1]], [w.pts[2 * k + 2], w.pts[2 * k + 3]]]));
  const bad = [];
  for (const w of JSON.parse(zlib.gunzipSync(read('public/data/walls/walls.json.gz'))).walls) {
    if (typeof w.id !== 'number' || w.k === 'portal' || w.k === 'barrel' || w.nt) continue;
    for (let k = 0; k + 7 < w.p.length; k += 4) for (const [id, c, d] of segs) if (cross([w.p[k], w.p[k + 1]], [w.p[k + 4], w.p[k + 5]], c, d)) bad.push(`wall ${w.id} across ${id}`);
  }
  assert.deepEqual(bad, []);
});

test('Pont Bessières: the pavement keeps clear of the obelisk at its end', () => {
  const at = [222.87, -733.72];                  // (r 0.8 m; a rider is 0.35 m wide on either side)
  for (const w of JSON.parse(read('public/data/roads/roads.json')).ways.filter((v) => v.id === 1086374543 || v.id === 1086374544)) {
    for (let k = 0; k + 3 < w.pts.length; k += 2) {
      const [ax, az, bx, bz] = w.pts.slice(k, k + 4), t = Math.min(1, Math.max(0, ((at[0] - ax) * (bx - ax) + (at[1] - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      const d = Math.hypot(ax + (bx - ax) * t - at[0], az + (bz - az) * t - at[1]);
      assert.ok(d > 1.2, `${w.id}: ${d.toFixed(2)} m from its middle`);
    }
  }
});
