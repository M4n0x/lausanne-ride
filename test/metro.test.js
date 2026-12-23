import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Track, F_OPEN, F_CORE, F_BRIDGE } from '../src/world/metro/track.js';
import { profileRun, buildSchedule, unitState, unitVisible, ACCEL } from '../src/world/metro/sim.js';
import { buildCar, unitLength, TYPES, carLayout } from '../src/world/metro/vehicles.js';
import { planStructures, buildStatic, PORTAL_CAP } from '../src/world/metro/structures.js';
import { placeCars } from '../src/world/metro/trains.js';
import { addMetroColliders } from '../src/world/metro/colliders.js';
import { frameOf, wellFrame, wellLanding } from '../src/world/metro/entrances.js';
import { signKeys, signSlots } from '../src/world/metro/signs.js';
import { loadGroundHoles } from '../src/world/terrain/ground-shader.js';
import assets from '../src/core/assets.js';
import { loadWorld } from '../src/robot/load-world.js';
import { buildGraph, dijkstra, routeFromEdges, densify, offroad, joinRoutes } from '../src/robot/graph.js';
import { createFollower } from '../src/robot/controller.js';
import { placeOn } from '../src/robot/mission.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';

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
    const F = frameOf(e), d = { door: 1.0, edicule: 0.9, lift: (e.size?.[1] ?? 0) / 2 + 0.8, totem: 1.2, shelter: 0 }[e.kind];
    const [x, z] = F.at(0, d);
    out.push({ id: `${e.name} ${e.kind} #${i}`, x, z, y: e.kind === 'totem' ? NaN : e.y, r: 1.0 });
  });
  data.stairwells.forEach((w, i) => {
    const F = wellFrame(w), [x, z] = F.at(-1.6, 0), l = wellLanding(w);
    out.push({ id: `${w.name} stairs #${i}`, x, z, y: hf.getHeight(x, z), r: 0.9, via: F.at(0.5, 0), landing: l });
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

test('robot: from ~30 m away on the street network a rider reaches every m2 entrance and goes down to its landing', async () => {
  const { world, heightfield, roads, colliders } = await loadWorld();
  assert.ok(colliders.metro.stairwells >= 6, JSON.stringify(colliders.metro));
  const g = buildGraph(roads, { heightfield, world });
  const N = g.nodes, H = (x, z) => heightfield.getHeight(x, z), bad = [];
  const nodeY = (n) => (Number.isFinite(n.y) ? n.y : H(n.x, n.z));
  for (const T of goals()) {
    // graph nodes with a straight clear run to the entrance, nearest first
    const near = N.map((n, i) => ({ i, d: Math.hypot(n.x - T.x, n.z - T.z) })).filter((q) => q.d < 40 && N[q.i].adj.length
      && Math.abs(nodeY(N[q.i]) - (T.y || H(T.x, T.z))) < 1.5 + q.d * 0.2).sort((a, b) => a.d - b.d);
    let why = near.length ? '' : 'no street node within 40 m', ok = false;
    for (const q of near.slice(0, 30)) {
      const n = N[q.i];
      if (q.d > 0.5 && world.raycast(n.x, n.z, T.x - n.x, T.z - n.z, q.d, nodeY(n))) { why ||= 'no clear run from the street'; continue; }
      const far = dijkstra(g, q.i, (i) => i !== q.i && Math.hypot(N[i].x - T.x, N[i].z - T.z) > 27 && Math.hypot(N[i].x - T.x, N[i].z - T.z) < 70, 160);
      if (!far) { why = 'dead end'; continue; }
      const back = dijkstra(g, far.target, (i) => i === q.i, 400);
      if (!back) continue;
      const pts = joinRoutes(routeFromEdges(g, far.target, back.edges), offroad(n, T, T.y));
      const inner = T.landing ? [[T.x, T.z, T.y], [...T.via, T.y], [T.landing.x, T.landing.z, T.landing.y]] : null;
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
  const slots = () => Array.from({ length: 20 }, () => { const v = []; v.set = (...a) => { v.splice(0, 4, ...a); }; return v; });
  const u = { uHoleA: { value: slots() }, uHoleB: { value: slots() }, uHoleC: { value: slots() }, uHoleN: { value: 0 } };
  const n = await loadGroundHoles(assets, u);
  assert.ok(n >= data.stairwells.length + data.holes.length + 1 && n <= 20, `${n} slots used`);
  for (const h of data.holes) {
    if (h.glass) continue; // a station stands on it
    const L = Math.hypot(h.b[0] - h.a[0], h.b[1] - h.a[1]), tx = (h.b[0] - h.a[0]) / L, tz = (h.b[1] - h.a[1]) / L;
    let low = Infinity;
    // past the cap behind the headwall the ground must lie over the cut
    for (let d = PORTAL_CAP; d <= L; d += 0.25) for (let a = -h.w / 2; a <= h.w / 2; a += 0.25) low = Math.min(low, hf.getHeight(h.a[0] + tx * d - tz * a, h.a[1] + tz * d + tx * a));
    assert.ok(low > h.top + 0.05, `${h.name}: ground at ${low.toFixed(2)} m, cut up to ${h.top} m`);
  }
});
