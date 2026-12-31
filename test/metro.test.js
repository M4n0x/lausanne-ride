import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Track, F_OPEN, F_CORE, F_BRIDGE } from '../src/world/metro/track.js';
import { profileRun, buildSchedule, unitState, unitVisible, ACCEL } from '../src/world/metro/sim.js';
import { buildCar, unitLength, TYPES, carLayout } from '../src/world/metro/vehicles.js';
import { planStructures, buildStatic, MeshBuilder, tramTrack, PORTAL_CAP, STATION_FLOOR } from '../src/world/metro/structures.js';
import { placeCars } from '../src/world/metro/trains.js';
import { addMetroColliders } from '../src/world/metro/colliders.js';
import { frameOf, wellFrame, wellLanding } from '../src/world/metro/entrances.js';
import { ROAD_PULL, ROAD_OFFSET } from '../src/world/metro/material.js';
import { signKeys, signSlots } from '../src/world/metro/signs.js';
import { loadGroundHoles, holesIn, splitAtHoles, HOLE_SLOTS } from '../src/world/terrain/ground-shader.js';
import { buildChunkArrays, chunkCounts, chunkExtents, LOD_STEPS } from '../src/world/terrain/geometry.js';
import { decodeAreas, HERO_SURFACES } from '../src/world/roads/build.js';
import { streets } from '../pipeline/trees/streets.mjs';
import assets from '../src/core/assets.js';
import { loadWorld } from '../src/robot/load-world.js';
import { buildGraph, dijkstra, routeFromEdges, densify, offroad, joinRoutes } from '../src/robot/graph.js';
import { createFollower } from '../src/robot/controller.js';
import { placeOn } from '../src/robot/mission.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { EDGE, JOINT } from '../src/world/stairs/pits.js';
import { look } from './rays.js';

const ROOT = new URL('../', import.meta.url).pathname;
const data = JSON.parse(readFileSync(`${ROOT}public/data/metro/metro.json`, 'utf8'));
const hf = await Heightfield.load();
const line = (id) => data.lines.find((l) => l.id === id);

test('data: three lines, two tracks each, stops in order, under budget', () => {
  assert.deepEqual(data.lines.map((l) => l.id), ['m2', 'm1', 't5']);
  for (const L of data.lines) {
    assert.equal(L.tracks.length, 2);
    for (const t of L.tracks) {
      assert.equal(t.pts.length, t.flags.length * 3);
      assert.ok(t.stops.length >= 3, `${L.id}: stops`);
      for (let i = 1; i < t.stops.length; i++) assert.ok(t.stops[i].s >= t.stops[i - 1].s);
    }
  }
  assert.ok(statSync(`${ROOT}public/data/metro/metro.json`).size < 200_000);
  const m2 = new Track(line('m2').tracks[0]);
  assert.equal(m2.stops[0].name, 'Ouchy-Olympique');
  assert.ok(Math.abs(m2.length - 5884) < 60, 'm2 ≈ 5.9 km');
});

test('track: interpolation, runs, open-air pieces where OSM has them', () => {
  const tr = new Track(line('m2').tracks[0]);
  const p = tr.at(100, {});
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.heading));
  const open = tr.runs(F_OPEN | F_CORE, F_OPEN | F_CORE, 3);
  // Délices → Grancy cutting (~185 m) and the Bessières deck (~83 m)
  const near = (x, z) => open.some(([a, b]) => { for (let s = a; s <= b; s += 2) { const q = tr.at(s, {}); if (Math.hypot(q.x - x, q.z - z) < 10) return true; } return false; });
  assert.ok(near(-430, 90), 'Grancy cutting is open');
  assert.ok(near(198, -768), 'Bessières deck is open');
  assert.ok(!near(-330, -370), 'Lausanne-Gare is underground');
  const s = tr.project(198, -768).s;
  assert.ok(tr.flagsAt(s) & F_BRIDGE);
  assert.ok(Math.abs(tr.at(s, {}).y - 500.4) < 0.5, 'deck below the Pont Bessières road (≈509.5)');
});

// The bed of the track is dug into the ground, and the track used to read that ground: with every rebuild it lay deeper, 2 m in the end.
test('m2: between the Avenue Edouard-Dapples and Délices the rails lie where the laser of 2025 has the bed (w19)', () => {
  const bed = [[36, 418.8], [51, 417.7], [66, 416.55], [82, 415.5], [97, 414.4], [120, 412.75], [151, 410.5]];
  for (const { pts } of line('m2').tracks) for (const [z, y] of bed) {
    let best = null;
    for (let i = 0; i < pts.length; i += 3) if (pts[i] < -400 && pts[i] > -475 && (!best || Math.abs(pts[i + 1] - z) < Math.abs(best[1] - z))) best = [pts[i], pts[i + 1], pts[i + 2]];
    const want = y - (best[1] - z) * 0.073;   // the line falls 7.3 % to the south
    assert.ok(Math.abs(best[2] - want) < 0.6, `rails at ${best.map((v) => v.toFixed(1))}, bed ${want.toFixed(1)}`);
  }
});

test('timetable: 1 m/s² trapezoids, headways, ~20 s dwell with doors open', () => {
  const r = profileRun(800, 13);
  let prevV = 0, prevS = 0;
  for (let t = 0.05; t <= r.T; t += 0.05) {
    const v = r.v(t), s = r.s(t);
    assert.ok(Math.abs(v - prevV) / 0.05 <= ACCEL + 1e-6, 'accel ≤ 1 m/s²');
    assert.ok(v <= 13 + 1e-9 && s >= prevS - 1e-9);
    prevV = v; prevS = s;
  }
  assert.ok(Math.abs(r.s(r.T) - 800) < 1e-6);
  const short = profileRun(50, 13);
  assert.ok(Math.abs(short.s(short.T) - 50) < 1e-6 && short.v(short.T / 2) <= Math.sqrt(50) + 1e-6);
  const S2 = buildSchedule(line('m2')), S1 = buildSchedule(line('m1')), S5 = buildSchedule(line('t5'));
  assert.ok(S2.headway >= 180 && S2.headway <= 360, `m2 headway ${S2.headway}`);
  assert.ok(S1.headway >= 300 && S1.headway <= 600, `m1 headway ${S1.headway}`);
  assert.ok(S5.headway <= 600, `tram headway ${S5.headway}`);
  const dw = S2.phases.filter((p) => p.dwell && !p.terminus);
  assert.ok(dw.length >= 20 && dw.every((p) => p.T === 20));
  // doors: open in the middle of a dwell, closed while moving; positions continuous
  const ph = dw[3];
  const st = unitState(S2, 0, ph.t0 + 10, {});
  assert.equal(st.speed, 0); assert.equal(st.door, 1);
  let last = unitState(S2, 0, 0, {});
  for (let t = 0.5; t < S2.period; t += 0.5) {
    const u = unitState(S2, 0, t, {});
    if (u.k === last.k) assert.ok(Math.abs(u.s - last.s) <= 13 * 0.5 + 1e-6, 'no jumps');
    if (u.speed > 0) assert.equal(u.door, 0);
    last = u;
  }
});

test('trains are visible only on open track, about a tenth of the time for the m2', () => {
  const S = buildSchedule(line('m2'));
  let vis = 0, n = 0;
  for (let t = 0; t < S.period; t += 5) for (let u = 0; u < S.units; u++) {
    const st = unitState(S, u, t, {}); n++;
    if (unitVisible(S.tracks[st.k], st.s, S.len)) vis++;
  }
  assert.ok(vis / n > 0.03 && vis / n < 0.3, `visible fraction ${vis / n}`);
});

test('vehicles: closed bodies with sane sizes and unit normals; cars stay coupled on curves', () => {
  for (const type of Object.keys(TYPES)) {
    const g = buildCar(type);
    assert.ok(g.triangles > 500 && g.triangles < 4000, `${type}: ${g.triangles} triangles`);
    for (const v of g.position) assert.ok(Number.isFinite(v));
    for (let i = 0; i < g.normal.length; i += 3) {
      const l = Math.hypot(g.normal[i], g.normal[i + 1], g.normal[i + 2]);
      assert.ok(l > 0.99 && l < 1.01 || l === 0, `${type}: normal`);
    }
    let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < g.position.length; i += 3) { minX = Math.min(minX, g.position[i]); maxX = Math.max(maxX, g.position[i]); maxY = Math.max(maxY, g.position[i + 1]); }
    assert.ok(Math.abs(maxX - minX - TYPES[type].w) < 0.1, `${type} width`);
    assert.ok(maxY > TYPES[type].h && maxY < TYPES[type].h + 2.1, `${type} height`);
    // the shell (sides, nose, rear cap) faces outwards: front-face culling must keep the roof (visual QA flon-08)
    const P = g.position, I = g.index, cy = (TYPES[type].b + TYPES[type].h) / 2;
    let inward = 0, shell = 0;
    for (let t = 0; t < g.faceEnd; t += 3) {
      const v = (k) => [P[3 * I[k]], P[3 * I[k] + 1], P[3 * I[k] + 2]];
      const [A, B, C] = [v(t), v(t + 1), v(t + 2)];
      const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (Math.hypot(...n) < 1e-9) continue;
      const m = [(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3 - cy, (A[2] + B[2] + C[2]) / 3];
      shell++; if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] < 0) inward++;
    }
    assert.ok(shell > 500 && inward === 0, `${type}: ${inward}/${shell} shell triangles face inwards`);
  }
  assert.ok(Math.abs(unitLength('m2') - 31.3) < 0.5);
  assert.ok(Math.abs(unitLength('tram') - 45) < 1);
  // consecutive cars: the rear pivot of one and the front of the next stay ~ one gap apart
  const tr = new Track(line('t5').tracks[0]);
  const cars = placeCars(tr, 'tram', 600);
  const lay = carLayout('tram');
  for (let i = 1; i < cars.length; i++) {
    const d = Math.hypot(cars[i].x - cars[i - 1].x, cars[i].z - cars[i - 1].z);
    const want = lay[i].off - lay[i - 1].off;
    assert.ok(Math.abs(d - want) < 0.6, `module spacing ${d} vs ${want}`);
  }
});

test('structures: m2 cutting, Bessières deck, m1 viaduct, tram rails; finite buffers', () => {
  const plan = planStructures(data, hf);
  const kinds = new Set(plan.runs.map((r) => `${r.line}:${r.kind}`));
  for (const k of ['m2:trench', 'm2:bridge', 'm1:viaduct', 'm1:ballast', 't5:street']) assert.ok(kinds.has(k), k);
  assert.ok(plan.portals.length >= 4 && plan.piers.length >= 5 && plan.poles.length > 20);
  const tile = () => [0, 0, 1, 1];
  tile.wide = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
  const S = buildStatic(plan, hf, { entrances: data.entrances.map((e) => ({ ...e, sign: 'x', band: 'x' })), tile,
    stairwells: data.stairwells.map((w) => ({ ...w, sign: 'x', band: 'x', word: 'x' })) });
  assert.ok(data.stairwells.some((w) => w.name === 'Lausanne-Gare' && w.drop > 4 && w.y > 440), 'Gare stairwell');
  assert.ok(S.opaque.triangles > 10_000 && S.opaque.triangles < 400_000, `${S.opaque.triangles} triangles`);
  for (const v of S.opaque.position) assert.ok(Number.isFinite(v));
  for (const v of S.wires.position) assert.ok(Number.isFinite(v));
});

test('the m2 goes into the piers of the Pont Bessières at the level of its deck, through a mouth in the pier: no walls of a cutting stand out before it (report 155)', () => {
  // s = m along the bridge from its south end, u = m to its east side (test/bessieres.test.js)
  const plan = planStructures(data, hf), su = (x, z) => [-(x - 227) * 0.6771 - (z + 738.7) * 0.7359, (x - 227) * 0.7359 - (z + 738.7) * 0.6771], near = (s, u, d) => s > -3 && s < 88 && Math.abs(u) < d;
  const mouths = plan.portals.filter((p) => near(...su(p.x, p.z), 4)); assert.equal(mouths.length, 2);
  for (const p of mouths) assert.ok(Math.abs(p.y - 500.4) < 0.4, `a mouth ${p.y.toFixed(1)} m high, the deck lies at 500.4`);
  const tile = () => [0, 0, 1, 1]; tile.wide = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
  const P = buildStatic(plan, hf, { entrances: [], stairwells: [], tile }).opaque.position, bad = [];
  // (the bridge's own handrail: 3.68 m beside the north-east track, 1.94 m over its bed, 1.98 at its bend — test/saint-martin.test.js)
  const own = (x, y, z) => { const t = plan.tracks.m2[1], q = t.project(x, z); return Math.abs(q.d - 3.68) < 0.05 && y < t.at(q.s, {}).y + 2; };
  for (let i = 0; i < P.length; i += 3) { const [s, u] = su(P[i], P[i + 2]); if (P[i + 1] > 502 && s > 72 && s < 83.9 && Math.abs(u) > 4.5 && Math.abs(u) < 6 && !own(P[i], P[i + 1], P[i + 2])) bad.push(`${s.toFixed(1)}, ${u.toFixed(1)}, ${P[i + 1].toFixed(1)}`); }
  assert.deepEqual([...new Set(bad)], [], 'stands before the north pier');
});

test('colliders: the cutting is fenced, the street under the Bessières deck is free', () => {
  const world = new CollisionWorld(hf);
  const n = addMetroColliders(world, data, hf);
  assert.ok(n.walls > 100 && n.entrances >= 24 && n.stairwells >= 6);
  // Place de la Gare: riding north across the open stairwell is blocked by its balustrade, its mouth is open
  const side = world.raycast(-347.5, -362, 0, -1, 12, hf.getHeight(-347.5, -362));
  assert.ok(side && side.dist < 8, `balustrade ${side?.dist}`);
  const mouth = world.raycast(-355, -369.4, 0.977, 0.21, 9, hf.getHeight(-355, -369.4));
  assert.ok(!mouth, `mouth blocked by ${mouth?.id} at ${mouth?.dist}`);
  // from the lawn west of the Grancy–Délices cutting, ride east across it: blocked within ~12 m
  const x = -440, z = 80, y = hf.getHeight(x, z);
  const hit = world.raycast(x, z, 1, 0, 25, y);
  assert.ok(hit && hit.dist < 15, `blocked at ${hit?.dist}`);
  // Rue Centrale under the m2 deck
  const yb = hf.getHeight(198, -768);
  const r2 = world.raycast(185, -755, 1, -1, 25, yb);
  assert.ok(!r2 || r2.id !== 'metro:m2', 'nothing of ours under the deck');
});

// ---- w14: every m2 entrance is there, and a rider gets to it from the street network
const M2_STATIONS = ['Ouchy-Olympique', 'Jordils', 'Délices', 'Grancy', 'Lausanne-Gare', 'Lausanne-Flon', 'Riponne - Maurice Béjart', 'Bessières', 'Ours', 'CHUV'];
/** where a rider should get to: [name, outside point, inside point | null] */
function goals() {
  const out = [];
  data.entrances.forEach((e, i) => {
    if (!e.lines.includes('m2') || e.kind === 'station') return;
    const F = frameOf(e), d = { door: 1.0, edicule: 0.9, lift: (e.size?.[1] ?? 0) / 2 + 0.8, totem: 1.2, shelter: 0, below: 0 }[e.kind];
    const [x, z] = F.at(0, d);
    out.push({ id: `${e.name} ${e.kind} #${i}`, x, z, y: e.kind === 'totem' ? NaN : e.y, r: 1.0 });
  });
  data.stairwells.forEach((w, i) => {
    if (w.part) return; // ridden with the first cut of its group
    const F = wellFrame(w), lane = w.lane ?? 0, [x, z] = w.enter ? F.at(...w.enter) : F.at(-1.6, lane);   // `enter`: from the side
    const path = [F.at(w.enter ? w.enter[0] : 0.5, lane)], cuts = w.group ? data.stairwells.filter((q) => q.group === w.group) : [w];
    // from one cut into the next: the middle of the gap where they meet
    for (const c of cuts) if (cuts.length > 1) { const C = wellFrame(c), g = c.gaps?.[0]; path.push(g ? C.at((g[1] + g[2]) / 2, 0) : C.at(C.L / 2, 0)); }
    const l = wellLanding(cuts[cuts.length - 1]);
    out.push({ id: `${w.name} stairs #${i}`, x, z, y: hf.getHeight(x, z), r: 0.9, via: path, landing: l });
  });
  return out;
}

test('entrances: every station of the area, each with a door, a lift or a stair; the signs fit the atlas', () => {
  for (const n of M2_STATIONS) {
    assert.ok([...data.entrances, ...data.stairwells].filter((e) => e.name === n && e.kind !== 'station' && e.kind !== 'totem').length >= 1, n);
  }
  signSlots(signKeys(data)); // throws when it does not fit
  // the reachable landing is at the foot of the stair, and a rider on the ground beside the cut can't fall in
  for (const w of data.stairwells) assert.ok(Math.abs(wellLanding(w).y - (w.y - w.drop)) < 0.01, `${w.name} landing`);
});

test('entrances: every door stands on the pavement in front of it, at most 0.15 m off (w19)', () => {
  const off = [];
  for (const e of data.entrances) {
    if (!['door', 'edicule', 'lift'].includes(e.kind)) continue;
    const [x, z] = frameOf(e).at(0, e.kind === 'lift' ? e.size[1] / 2 + 1 : 1), g = hf.getHeight(x, z);
    if (Math.abs(e.y - g) > 0.15) off.push(`${e.name} (${e.x}, ${e.z}): sill ${e.y}, ground ${g.toFixed(2)}`);
  }
  assert.deepEqual(off, []);
});

test('Place de l\'Europe: stair and escalators to the m1 and m2 start on the pavement in the car park\'s wing (w19, report 19)', () => {
  const w = data.stairwells.find((s) => s.name === 'Lausanne-Flon'), F = wellFrame(w);
  assert.ok(w.drop > 4 && w.esc.length === 2 && w.lines.includes('m1'));
  const [x, z] = F.at(...w.enter);
  assert.ok(Math.abs(hf.getHeight(x, z) - w.y) < 0.3, `pavement at ${hf.getHeight(x, z).toFixed(2)}, floor ${w.y}`);
});

test('halls one can go into are clear of houses: the one that stands there gives way (w19)', async () => {
  // an outline at the CHUV changed: the lookup by place found no house, and its collider stayed in the open hall
  const { world } = await loadWorld(), bad = [];
  const halls = [...data.entrances, ...data.stairwells].filter((e) => e.open !== undefined || /^(CHUV|Ours)$/.test(e.name) && /^(station|shelter)$/.test(e.kind));
  assert.ok(halls.length >= 3, `${halls.length} halls`);
  for (const e of halls) {
    if (e.open !== undefined) assert.ok(Array.isArray(e.open) && e.open.length && e.open.every(Number.isInteger), `${e.name}: ${JSON.stringify(e.open)}`);
    if (!e.ring) continue;                                 // (the terrace over the CHUV's hall is ground, no house: nothing has to give way)
    const n = e.ring.length, mx = e.ring.reduce((s, p) => s + p[0], 0) / n, mz = e.ring.reduce((s, p) => s + p[1], 0) / n;
    for (let f = -0.5; f <= 0.5; f += 0.1) {
      const x = mx + (e.ring[1][0] - e.ring[0][0] + e.ring[2][0] - e.ring[3][0]) / 2 * f, z = mz + (e.ring[1][1] - e.ring[0][1] + e.ring[2][1] - e.ring[3][1]) / 2 * f;
      const h = world.collide(x, z, 0.3, e.y, {});
      if (h.hit && (h.kind === 'building' || Number.isInteger(h.id))) bad.push(`${e.name} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${h.id ?? h.kind}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('robot: from ~30 m away on the street network a rider reaches every m2 entrance and goes down to its landing', async () => {
  const { world, heightfield, roads, colliders } = await loadWorld();
  assert.ok(colliders.metro.stairwells >= 6, JSON.stringify(colliders.metro));
  const g = buildGraph(roads, { heightfield, world });
  const N = g.nodes, H = (x, z) => heightfield.getHeight(x, z), bad = [];
  const nodeY = (n) => (Number.isFinite(n.y) ? n.y : H(n.x, n.z));
  for (const T of goals()) {
    // places on the ways with a straight clear run to the entrance, nearest first: their corners, and the points right beside it
    const near = N.flatMap((n, i) => [{ i, p: n }, ...n.adj.map((e) => {
      const m = N[e.to], dx = m.x - n.x, dz = m.z - n.z, t = Math.max(0, Math.min(1, ((T.x - n.x) * dx + (T.z - n.z) * dz) / (dx * dx + dz * dz || 1)));
      return { i, p: { x: n.x + dx * t, z: n.z + dz * t, y: n.y + (m.y - n.y) * t } };
    })]).map((q) => ({ ...q, d: Math.hypot(q.p.x - T.x, q.p.z - T.z) })).filter((q) => q.d < 40 && N[q.i].adj.length
      && Math.abs(nodeY(q.p) - (T.y || H(T.x, T.z))) < 1.5 + q.d * 0.2).sort((a, b) => a.d - b.d);
    let why = near.length ? '' : 'no street node within 40 m', ok = false;
    for (const q of near.slice(0, 60)) {
      const n = q.p;
      if (q.d > 0.5 && world.raycast(n.x, n.z, T.x - n.x, T.z - n.z, q.d, nodeY(n))) { why ||= 'no clear run from the street'; continue; }
      const far = dijkstra(g, q.i, (i) => i !== q.i && Math.hypot(N[i].x - T.x, N[i].z - T.z) > 27 && Math.hypot(N[i].x - T.x, N[i].z - T.z) < 70, 160);
      if (!far) { why = 'dead end'; continue; }
      const back = dijkstra(g, far.target, (i) => i === q.i, 400);
      if (!back) continue;
      const pts = joinRoutes(routeFromEdges(g, far.target, back.edges), offroad(N[q.i], n, n.y), offroad(n, T, T.y));
      const inner = T.landing ? [[T.x, T.z, T.y], ...T.via.map((p) => [...p, T.y]), [T.landing.x, T.landing.z, T.landing.y]] : null;
      const res = ride(world, heightfield, densify(pts, 1), T.landing ? { ...T, r: 1.3 } : T);
      if (!res.ok) { why = `stopped at ${res.at} (${res.hit})`; continue; }
      if (inner) {
        const down = ride(world, heightfield, densify(inner.map(([x, z, y]) => ({ x, z, y, way: -1 })), 0.5), { ...T.landing, r: 0.6 }, res.state);
        if (!down.ok) { why = `on the stair: stopped at ${down.at} (${down.hit})`; continue; }
        if (Math.abs(down.state.y - T.landing.y) > 0.35) { why = `not on the landing: y ${down.state.y} for ${T.landing.y}`; continue; }
        // rest there a moment, then ride back up into the open
        const up = ride(world, heightfield, densify(inner.map(([x, z, y]) => ({ x, z, y, way: -1 })).reverse(), 0.5), { x: T.x, z: T.z, r: 1.0 }, down.state);
        if (!up.ok) { why = `can't get back out: stopped at ${up.at} (${up.hit})`; continue; }
      }
      ok = true; break;
    }
    if (!ok) bad.push(`${T.id}: ${why}`);
  }
  assert.deepEqual(bad, []);
});

function ride(world, heightfield, route, goal, st = null) {
  const a = route[0], b = route[Math.min(3, route.length - 1)];
  const h = Math.atan2(b.x - a.x, -(b.z - a.z));
  if (!st) { st = createBikeState({ x: a.x, z: a.z, heading: h }, world); placeOn(st, world, heightfield, a.x, a.z, h, a.y); }
  const f = createFollower(route), lim = 30 + route[route.length - 1].s / 0.9;
  let hit = 'ok';
  for (let t = 0; t < lim; t += STEP) {
    if (Math.hypot(st.x - goal.x, st.z - goal.z) < goal.r) return { ok: true, state: st };
    stepBike(st, f.done ? { throttle: 0.4 } : f.update(st, STEP), STEP, world);
    if (st.lastHit?.id) hit = st.lastHit.id;
  }
  const c = world.collide(st.x, st.z, 0.7, st.y, {});
  return { ok: false, state: st, at: `${st.x.toFixed(1)}, ${st.z.toFixed(1)}, y ${st.y.toFixed(1)}`, hit: c.hit ? c.id : hit };
}

test('ground cut-outs: every stair and track mouth has a slot, and none opens a hole behind a headwall (w14)', async () => {
  const slots = () => Array.from({ length: HOLE_SLOTS }, () => { const v = []; v.set = (...a) => { v.splice(0, 4, ...a); }; return v; });
  const u = { uHoleA: { value: slots() }, uHoleB: { value: slots() }, uHoleC: { value: slots() }, uHoleN: { value: 0 } };
  const n = await loadGroundHoles(assets, u);
  assert.ok(n >= data.stairwells.length + data.holes.length + 1 && n <= HOLE_SLOTS, `${n} slots used`);
  // each ground material gets only its own holes, and no 250 m square needs more than its slots
  u.uHoleN.value = n;
  for (const k of ['uHoleA', 'uHoleB', 'uHoleC']) u[k].value = u[k].value.map(([x = 0, y = 0, z = 0, w = 0]) => ({ x, y, z, w }));
  let most = 0, none = 0;
  for (let x0 = -1250; x0 < 1250; x0 += 125) for (let z0 = -1500; z0 < 1500; z0 += 125) {
    const own = holesIn(u, [{ x0, x1: x0 + 250, z0, z1: z0 + 250 }]);
    if (own) { most = Math.max(most, own.uHoleN.value); assert.equal(own.uHoleA.value.length, 24); } else none++;
  }
  assert.ok(most >= 4 && most <= 16, `${most} holes in one square`);
  assert.ok(none > 200, `${none} squares without a hole`);
  // the far view draws 2 x 3 squares as one (terrain/index.js): there too every opening needs its slot (w19: 22 between Vigie and the Tunnel, 20 slots)
  const said = [], warn = console.warn, { cols, rows } = chunkCounts(hf);
  console.warn = (s) => said.push(s);
  try {
    for (let gz = 0; gz < rows; gz += 3) for (let gx = 0; gx < cols; gx += 2) {
      const of = []; for (let cz = gz; cz < Math.min(gz + 3, rows); cz++) for (let cx = gx; cx < Math.min(gx + 2, cols); cx++) of.push(chunkExtents(hf, cx, cz));
      holesIn(u, of);
    }
  } finally { console.warn = warn; }
  assert.deepEqual(said, []);
  for (const h of data.holes) {
    const L = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]), tx = (h.b[0] - h.a[0]) / L, tz = (h.b[1] - h.a[1]) / L;
    let low = Infinity;
    // past the cap behind the headwall (a station's floor) the ground must lie over the cut
    const cut = h.back ?? h.top + 0.05;
    for (let d = h.glass ? STATION_FLOOR : PORTAL_CAP; d <= L; d += 0.25) for (let a = -h.w / 2; a <= h.w / 2; a += 0.25) low = Math.min(low, hf.getHeight(h.a[0] + tx * d - tz * a, h.a[1] + tz * d + tx * a));
    assert.ok(low > cut, `${h.name}: ground at ${low.toFixed(2)} m, cut up to ${cut} m`);
  }
});

test('whoever looks into a tunnel mouth of the metro looks into the dark: no ground, no rock with ivy stands in the opening', async () => {
  // (behind the piers of the Pont Bessières the face of the ground under the end of the street hung in both of them)
  const slots = () => Array.from({ length: HOLE_SLOTS }, () => ({ x: 0, y: 0, z: 0, w: 0, set(x, y, z, w) { Object.assign(this, { x, y, z, w }); } }));
  const u = { uHoleA: { value: slots() }, uHoleB: { value: slots() }, uHoleC: { value: slots() }, uHoleN: { value: 0 } }; await loadGroundHoles(assets, u);
  const { cols, rows } = chunkCounts(hf), bad = [];
  for (const p of planStructures(data, hf).portals) {
    const f = [Math.sin(p.heading), 0, -Math.cos(p.heading)], T = [];
    for (let cz = 0; cz < rows; cz++) for (let cx = 0; cx < cols; cx++) {
      const e = chunkExtents(hf, cx, cz); if (p.x < e.x0 - 12 || p.x > e.x1 + 12 || p.z < e.z0 - 12 || p.z > e.z1 + 12) continue;
      const { positions: P, indices } = buildChunkArrays(hf, cx, cz, 1, { skirts: false }), holes = holesIn(u, [e]), [I] = (holes && splitAtHoles(P, indices, holes)) ?? [indices];
      for (let q = 0; q < I.length; q += 3) { const t = [0, 1, 2].flatMap((k) => [...P.slice(3 * I[q + k], 3 * I[q + k] + 3)]); if (Math.hypot(t[0] - p.x, t[2] - p.z) < 16) T.push(t); }
    }
    for (const a of [-2.4, -1.2, 0, 1.2, 2.4]) for (const h of [1.2, 2.2, 3.2]) {
      const q = look(T, [p.x - f[2] * a - f[0] * 4, p.y + h, p.z + f[0] * a - f[2] * 4], f, 11.5);
      if (q) bad.push(`${p.line} at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}: ground ${(q.t - 4).toFixed(1)} m behind the mouth, ${h} m over the rails, ${a} m beside the middle`);
    }
  }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} places`);
});

test('ground cut-outs: only the triangles at an opening use the material that discards (w17)', async () => {
  const slots = () => Array.from({ length: HOLE_SLOTS }, () => ({ x: 0, y: 0, z: 0, w: 0, set(x, y, z, w) { Object.assign(this, { x, y, z, w }); } }));
  const u = { uHoleA: { value: slots() }, uHoleB: { value: slots() }, uHoleC: { value: slots() }, uHoleN: { value: 0 } };
  await loadGroundHoles(assets, u);
  // the shader's test, without its exceptions in front of a mouth
  const cutAt = (h, x, y, z) => { for (let k = 0; k < h.uHoleN.value; k++) {
    const a = h.uHoleA.value[k], b = h.uHoleB.value[k], c = h.uHoleC.value[k], L = Math.max(Math.hypot(a.z - a.x, a.w - a.y), 1e-3), dx = (a.z - a.x) / L, dz = (a.w - a.y) / L;
    const t = (x - a.x) * dx + (z - a.y) * dz, s = (z - a.y) * dx - (x - a.x) * dz;
    if (t >= -c.x && t <= L + c.y && Math.abs(s) < b.x && y < b.y + (b.z - b.y) * Math.min(Math.max(t / L, 0), 1)) return true;
  } return false; };
  const { cols, rows } = chunkCounts(hf);
  let all = 0, slow = 0, squares = 0;
  for (let cz = 0; cz < rows; cz++) for (let cx = 0; cx < cols; cx++) {
    const holes = holesIn(u, [chunkExtents(hf, cx, cz)]);
    if (!holes) continue;
    squares++;
    for (const lod of [0, 2, 4]) {
      const { positions: P, indices } = buildChunkArrays(hf, cx, cz, LOD_STEPS[lod]), parts = splitAtHoles(P, indices, holes) ?? [indices, []];
      assert.equal(parts[0].length + parts[1].length, indices.length, `${cx}_${cz}: triangles lost`);
      if (lod === 0) { all += indices.length; slow += parts[1].length; }
      const [I] = parts;
      for (let q = 0; q < I.length; q += 3) for (const [a, b, c] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]]) {
        const [x, y, z] = [0, 1, 2].map((k) => a * P[I[q] * 3 + k] + b * P[I[q + 1] * 3 + k] + c * P[I[q + 2] * 3 + k]);
        if (cutAt(holes, x, y, z)) assert.fail(`${cx}_${cz} lod ${lod}: ground at ${x.toFixed(1)}, ${z.toFixed(1)} is not cut`);
      }
    }
  }
  assert.ok(squares >= 20 && slow > 100 && slow < all * 0.06, `${((100 * slow) / all).toFixed(1)} % of the ground in ${squares} squares discards`);
});

// ---- w15: the stairs down to the pedestrian underpasses are open cuts, not slabs on the pavement
const UNDER = data.stairwells.filter((w) => w.underpass);
const CUTS = data.stairwells; // (w19) those of the metro too
/** [u, v] in the open part of a cut, `m` metres clear of its walls */
function* openPart(w, m, step = 0.4) {
  const F = wellFrame(w), end = Math.min(F.cover, F.L);
  for (let u = m; u <= end - m; u += step) for (let v = -F.inner + m; v <= F.inner - m; v += step) yield [u, v, F];
}

test('underpass stairs: thirteen cuts at six places, no metro sign, the ground level round them', () => {
  assert.equal(UNDER.length, 13);
  for (const n of ['Saint-François ouest', 'Saint-François est', 'Chauderon', 'Jumelles', 'Riponne nord', 'Vigie', 'Bellerive']) assert.ok(UNDER.some((w) => w.name.startsWith(n)), n);
  assert.ok(!signKeys(data).some((k) => UNDER.some((w) => JSON.stringify(k).includes(w.name))), 'no sign for an underpass');
  for (const w of UNDER) {
    assert.ok(w.lines.length === 0 && !w.totem && !w.canopy, `${w.name}: metro furniture`);
    const F = wellFrame(w), end = Math.min(F.cover, F.L);
    // the 2 m survey must not dip beside the parapet (it used to show the pit as a hollow)
    if (w.part || w.name === 'Saint-François ouest, Petit-Chêne') continue;      // (along the passage to the Petit-Chêne stands a house)
    for (const sd of [-1, 1]) for (let u = 0; u <= end; u += 0.5) {
      const [x, z] = F.at(u, sd * (F.hw + 0.5)), d = hf.getHeight(x, z) - F.rim(u, sd);
      assert.ok(Math.abs(d) < 0.6, `${w.name}: ground ${d.toFixed(2)} m off the rim at ${u} m, side ${sd}`);
    }
  }
});

test('open stairs: no paving, street or path drawn over an opening, and the ground is cut there', async () => {
  const [ab, roads] = await Promise.all([assets.loadBinary('roads/areas.bin.gz'), assets.loadJSON('roads/roads.json')]);
  const areas = decodeAreas(ab), bad = [];
  const pts = CUTS.flatMap((w) => [...openPart(w, 0.25)].map(([u, v, F]) => ({ w, u, v, p: F.at(u, v) })));
  assert.ok(pts.length > 600);
  let tris = 0;
  for (const g of Object.values(areas)) for (let t = 0; t < g.idx.length; t += 3) {
    const q = [0, 1, 2].map((k) => [g.xz[2 * g.idx[t + k]] / 20, g.xz[2 * g.idx[t + k] + 1] / 20]);
    tris++;
    for (const { w, u, v, p } of pts) {
      if (p[0] < Math.min(q[0][0], q[1][0], q[2][0]) || p[0] > Math.max(q[0][0], q[1][0], q[2][0]) || p[1] < Math.min(q[0][1], q[1][1], q[2][1]) || p[1] > Math.max(q[0][1], q[1][1], q[2][1])) continue;
      const e = (a, b) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), s = [e(q[0], q[1]), e(q[1], q[2]), e(q[2], q[0])];
      if (s.every((x) => x > 1e-6) || s.every((x) => x < -1e-6)) bad.push(`${w.name}: a square covers ${u.toFixed(1)}, ${v.toFixed(1)}`);
    }
  }
  assert.ok(tris > 1000, `${tris} triangles read`);
  assert.deepEqual(bad.slice(0, 5), []);
  // streets and paths: only the stairs they replace run into a cut, and those are not drawn
  const own = new Set(CUTS.flatMap((w) => w.ways ?? []));
  for (const id of own) assert.ok(HERO_SURFACES.has(id), `way ${id} is drawn by the streets`);
  for (const way of roads.ways) {
    if (own.has(way.id) || way.tunnel || HERO_SURFACES.has(way.id)) continue;
    for (let i = 0; i + 3 < way.pts.length; i += 2) {
      const [x0, z0, x1, z1] = way.pts.slice(i, i + 4), n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.3);
      for (const w of CUTS) {
        if (Math.min(x0, x1) > w.a[0] + 25 || Math.max(x0, x1) < w.a[0] - 25 || Math.min(z0, z1) > w.a[1] + 25 || Math.max(z0, z1) < w.a[1] - 25) continue;
        const F = wellFrame(w);
        for (let k = 0; k <= n; k++) {
          const x = x0 + ((x1 - x0) * k) / n - w.a[0], z = z0 + ((z1 - z0) * k) / n - w.a[1], u = x * F.tx + z * F.tz, v = x * F.rx + z * F.rz;
          if (u > 0.9 && u < Math.min(F.cover, F.L) - 0.6 && Math.abs(v) < F.hw - 0.1) bad.push(`${w.name}: way ${way.id} (${way.hw ?? way.kind ?? ''}) crosses at ${u.toFixed(1)}, ${v.toFixed(1)}`);
        }
      }
    }
  }
  assert.deepEqual([...new Set(bad)].slice(0, 8), []);
});

test('underpass stairs: ridden at from every side, a rider stays out of the cut and gets away again', async () => {
  const { world, heightfield } = await loadWorld();
  const H = (x, z) => heightfield.getHeight(x, z), bad = [];
  let runs = 0;
  for (const w of UNDER) {
    const F = wellFrame(w), end = Math.min(F.cover, F.L);
    const mouth = (e) => e === 'open' || e === 'join';
    const starts = [];
    for (const sd of [-1, 1]) for (const f of [0.2, 0.5, 0.8]) starts.push([end * f, sd * (F.hw + 4), 0, -sd]);
    for (const f of [-0.6, 0, 0.6]) { if (!mouth(w.ends[0])) starts.push([-4, f * F.inner, 1, 0]); if (!mouth(w.ends[1])) starts.push([end + 4, f * F.inner, -1, 0]); }
    for (const [u, v, du, dv] of starts) {
      const [x, z] = F.at(u, v), hx = F.tx * du + F.rx * dv, hz = F.tz * du + F.rz * dv, h = Math.atan2(hx, -hz);
      const y = H(x, z);
      if (world.collide(x, z, 0.5, y, {}).hit || world.insideSolid(x, z, y)) continue; // a house, another cut or a wall stands there (collide() feels a house's walls only: 1.6 m inside house 1070 it found nothing, w19)
      if (UNDER.some((q) => { const Q = wellFrame(q), dx = x - q.a[0], dz = z - q.a[1], a = dx * Q.tx + dz * Q.tz, b = dx * Q.rx + dz * Q.rz; return a > -0.5 && a < Q.L + 0.5 && Math.abs(b) < Q.hw + 0.5; })) continue;
      const st = createBikeState({ x, z, heading: h }, world);
      placeOn(st, world, heightfield, x, z, h, y);
      runs++;
      const inside = () => UNDER.some((q) => { const Q = wellFrame(q), dx = st.x - q.a[0], dz = st.z - q.a[1], a = dx * Q.tx + dz * Q.tz, b = dx * Q.rx + dz * Q.rz; return a > 0.3 && a < Math.min(Q.cover, Q.L) - 0.3 && Math.abs(b) < Q.inner && st.y > Q.floor(a) + 0.6; });
      const at = `${w.name} from ${u.toFixed(1)}, ${v.toFixed(1)}`;
      let hung = false;
      for (let t = 0; t < 4; t += STEP) { stepBike(st, { throttle: 1, steer: 0 }, STEP, world); hung ||= inside(); }
      if (hung) { bad.push(`${at}: over the opening`); continue; }
      // then backwards and away
      const x1 = st.x, z1 = st.z;
      let far = 0;
      for (let t = 0; t < 9 && far < 2; t += STEP) { stepBike(st, t < 3 ? { throttle: -1, steer: 0.5 } : { throttle: 1, steer: 1 }, STEP, world); far = Math.max(far, Math.hypot(st.x - x1, st.z - z1)); }
      if (far < 2) bad.push(`${at}: stuck at ${x1.toFixed(1)}, ${z1.toFixed(1)} (${st.lastHit?.id})`);
    }
  }
  assert.ok(runs > 50, `${runs} rides`);
  assert.deepEqual(bad, []);
});

// ---- w19: the yard in front of the north hall of the CHUV: heaps of earth stood in its doors, and two loose slabs lay where the broad steps are
/** ground of the laser of 2025, m: the level yard, rows of x from to at z; and places on the steps */
const YARD = [[587, 591, -1385, 579.1], [587, 597, -1384, 579.08], [588, 602, -1383, 579.05], [588, 605, -1382, 579.05], [599, 605, -1381, 579.08]];
const BROAD = [[588, -1387, 579.7], [592, -1387, 580.0], [596, -1387, 580.4], [600, -1387, 580.7], [604, -1387, 581.0], [596, -1386, 579.9], [600, -1386, 580.2], [604, -1386, 580.6],
  [600, -1385, 579.8], [604, -1385, 580.1], [604, -1384, 579.6]];
/** the terrace over the hall, the pavement at both ends of the steps, and the ground along its west side and the house behind (a building pit of 8 m in the survey of 2021) */
const ROUND = [[591, -1378, 583.05], [597, -1376, 583], [603, -1377, 583.1], [585, -1379, 578.8], [585, -1377, 578.5], [585, -1375, 578.5], [585, -1371, 578.8], [585, -1365, 578.8], [584, -1359, 578.8],
  [585, -1389, 579.5], [585, -1391, 579.6], [587, -1389, 580], [587, -1391, 580], [589, -1390, 580.2], [605, -1389, 581.4], [606, -1388.4, 581.5]];

test('CHUV: the yard lies level from the steps to the glass front, no ground stands before the doors (w19)', () => {
  const bad = [], check = (what, x, z, y, tol) => { const h = hf.getHeight(x, z); if (!(Math.abs(h - y) <= tol)) bad.push(`${what} ${x.toFixed(1)}, ${z.toFixed(1)}: ${h.toFixed(2)} for ${y}`); };
  for (const [a, b, z, y] of YARD) for (let x = a; x <= b; x += 0.5) check('yard', x, z, y, 0.15);
  const doors = data.entrances.filter((e) => e.name === 'CHUV' && e.kind === 'door' && e.z < -1370);
  assert.equal(doors.length, 2);
  for (const e of doors) {
    const F = frameOf(e);
    for (let a = -1.8; a <= 1.8; a += 0.3) for (const d of [0.1, 0.4, 0.8, 1.2]) check('before a door', ...F.at(a, d), 579.05, 0.15);
    assert.ok(Math.abs(e.y - 579.05) < 0.1, `threshold at ${e.y}`);
  }
  // 10 cm before the glass, all along it
  const [p, q] = data.entrances.find((e) => e.name === 'CHUV' && e.kind === 'station').ring, L = Math.hypot(q[0] - p[0], q[1] - p[1]);
  for (let s = 0.3; s < L - 0.3; s += 0.25) check('front', p[0] + ((q[0] - p[0]) * s) / L + ((q[1] - p[1]) / L) * 0.1, p[1] + ((q[1] - p[1]) * s) / L - ((q[0] - p[0]) / L) * 0.1, 579.05, 0.15);
  for (const [x, z, y] of BROAD) check('steps', x, z, y, 0.15);
  for (const [x, z, y] of ROUND) check('round the terrace', x, z, y, 0.2);
  assert.deepEqual(bad, []);
});

test('CHUV: a rider comes from the pavement down the broad steps to both doors, and up again (w19)', async () => {
  const { world, heightfield } = await loadWorld(), H = (x, z) => heightfield.getHeight(x, z), bad = [];
  const way = (...P) => densify(P.map(([x, z]) => ({ x, z, y: H(x, z), way: -1 })), 0.5);
  for (const e of data.entrances.filter((q) => q.name === 'CHUV' && q.kind === 'door' && q.z < -1370)) {
    const [x, z] = frameOf(e).at(0, 1.2);
    for (const from of [[588, -1390], [594, -1390], [600, -1390], [604.5, -1389.8]]) {
      const down = ride(world, heightfield, way(from, [from[0] - 0.8, -1382.6], [x, z]), { x, z, r: 0.8 });
      if (!down.ok) { bad.push(`from ${from}: stopped at ${down.at} (${down.hit})`); continue; }
      const up = ride(world, heightfield, way([x, z], [from[0] - 0.8, -1382.6], from), { x: from[0], z: from[1], r: 1 }, down.state);
      if (!up.ok) bad.push(`up to ${from}: stopped at ${up.at} (${up.hit})`);
    }
  }
  assert.deepEqual(bad, []);
});

test('CHUV: the broad steps begin level with the pavement: no ridge along their upper edge, no strip above its neighbour by more than a step (w19)', () => {
  const Q = {}, bad = [], strips = hf.pits.flights.filter((f) => f.row);
  assert.ok(strips.length >= 10, `${strips.length} strips`);
  for (const f of strips) {
    const at = (s) => { f.at(s, 0, Q); return hf.getHeight(Q.x, Q.z); }, top = at(-0.3);
    for (let s = -0.25; s < 1; s += 0.05) if (at(s) > top + 0.05) { bad.push(`${f.id} at ${s.toFixed(2)} m: ${at(s).toFixed(2)}, the pavement ${top.toFixed(2)}`); break; }
    if (Math.abs(at(-0.05) - at(0.05)) > 0.05) bad.push(`${f.id}: edge of ${(at(0.05) - at(-0.05)).toFixed(2)} m at the top`);
    for (const t of [-0.95, 0, 0.95]) { f.at(f.L + 0.05, t, Q); const d = hf.getHeight(Q.x, Q.z) - 579.05; if (Math.abs(d) > (t ? 0.15 : 0.05)) bad.push(`${f.id}: ${d.toFixed(2)} m off the yard at the foot, ${t} m beside its middle`); }
  }
  assert.deepEqual(bad, []);
});

test('CHUV: the broad steps lie close in the ground: no slit round them or between two strips (w19)', () => {
  // the ground left of every cell, the strips as they are drawn: points all over the flight and 0.3 m round it lie on one of them, and none on a gap
  const strips = hf.pits.flights.filter((f) => f.row), Q = {}, W = {}, bad = [], half = (f, side) => f.half + (f.row.includes(side) ? 2 * JOINT : EDGE);
  const pieces = new Map(), inside = (P, x, z) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]); if (Math.abs(c) < 1e-9) continue; if (s && Math.sign(c) !== s) return false; s = Math.sign(c); } return true; };
  const ground = (x, z) => {
    const u = (x - hf.x0) / hf.res, v = (z - hf.z0) / hf.res, i = Math.floor(u), j = Math.floor(v), k = j * hf.cols + i;
    if (!hf.pits.cells.has(k)) return true;
    if (!pieces.has(k)) { const l = []; hf.pits.faces(k, (p) => l.push(p)); pieces.set(k, l); }
    return pieces.get(k).some((p) => inside(p, u - i, v - j));
  };
  let n = 0;
  for (const f of strips) for (let s = -0.3; s <= f.L + 0.3; s += s < 0.06 || s > f.L - 0.06 ? 0.004 : 0.05) for (let t = -f.half - 0.3; t <= f.half + 0.3; t += Math.abs(Math.abs(t) - f.half - 0.05) < 0.1 ? 0.004 : 0.05) {
    f.at(s, t, Q); n++;
    if (ground(Q.x, Q.z) || strips.some((g) => { g.locate(Q.x, Q.z, W); return W.over < 1e-6 && Math.abs(W.t) <= half(g, Math.sign(W.t) || 1); })) continue;
    bad.push(`${f.id} at ${s.toFixed(2)}, ${t.toFixed(2)}`);
  }
  assert.ok(n > 10000);
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} of ${n} points in a gap`);
});

test('the rails in a street are pulled toward the camera like its uppermost marks (w19)', async () => {
  const src = readFileSync(new URL('../src/world/roads/index.js', import.meta.url), 'utf8'), num = (k) => Number(src.match(new RegExp(`const ${k} = (-?[\\d.]+)`))[1]);
  assert.ok(Math.abs(ROAD_PULL - num('BIAS') * (1 + num('BIAS_PER_LEVEL') * 7)) < 1e-9 && ROAD_OFFSET === num('GROUND_OFFSET') - 1);
  const S = buildStatic(planStructures(data, hf), hf, { entrances: [], tile: null });
  assert.ok(S.track.triangles > 5000, `${S.track.triangles} triangles of rails in a mesh of their own`);
});

test('tram: no mast of the wire in a lane, every rail on the ground under it (w19)', async () => {
  const street = streets((await assets.loadJSON('roads/roads.json')).ways.filter((w) => !['footway', 'path', 'steps', 'pedestrian', 'platform', 'cycleway'].includes(w.kind) && !w.bridge));
  const plan = planStructures(data, hf), masts = plan.poles.filter((p) => p.line === 't5');
  assert.ok(masts.length >= 60, `${masts.length} masts`);
  const bad = masts.filter((p) => ['way', 'corner'].includes(street(p.x, p.z, 0.2)));
  assert.equal(bad.length, 0, `${bad.length} masts in a lane: ${bad.slice(0, 5).map((p) => `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`)}`);
  assert.ok(masts.every((p) => Math.hypot(p.x - p.ax, p.z - p.az) >= 2.05), 'clear of the tram');
  let n = 0, off = 0;
  for (const r of plan.runs) {
    if (r.kind !== 'street') continue;
    const B = new MeshBuilder();
    tramTrack(B, r, (x, z) => hf.getHeight(x, z));
    for (let i = 0; i < B.pos.length; i += 3) { const up = B.pos[i + 1] - hf.getHeight(B.pos[i], B.pos[i + 2]); n++; if (up < 0.03 || up > 0.12) off++; }
  }
  assert.ok(n > 10000 && off < n * 0.001, `${off} of ${n} points of the rails under the asphalt or in the air`);
});
