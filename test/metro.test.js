import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Track, F_OPEN, F_CORE, F_BRIDGE } from '../src/world/metro/track.js';
import { profileRun, buildSchedule, unitState, unitVisible, ACCEL } from '../src/world/metro/sim.js';
import { buildCar, unitLength, TYPES, carLayout } from '../src/world/metro/vehicles.js';
import { planStructures, buildStatic } from '../src/world/metro/structures.js';
import { placeCars } from '../src/world/metro/trains.js';
import { addMetroColliders } from '../src/world/metro/colliders.js';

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
    stairwells: (data.stairwells || []).map((w) => ({ ...w, sign: 'x', band: 'x' })) });
  assert.ok((data.stairwells || []).some((w) => w.name === 'Lausanne-Gare' && w.drop > 2 && w.y > 440), 'Gare stairwell');
  assert.ok(S.opaque.triangles > 10_000 && S.opaque.triangles < 400_000, `${S.opaque.triangles} triangles`);
  for (const v of S.opaque.position) assert.ok(Number.isFinite(v));
  for (const v of S.wires.position) assert.ok(Number.isFinite(v));
});

test('colliders: the cutting is fenced, the street under the Bessières deck is free', () => {
  const world = new CollisionWorld(hf);
  const n = addMetroColliders(world, data, hf);
  assert.ok(n.walls > 100 && n.entrances >= 15 && n.stairwells >= 1);
  // Place de la Gare: riding north across the open stairwell (or into its mouth) is blocked by its balustrade
  for (const [x0, z0, dx, dz] of [[-347.5, -362, 0, -1], [-356, -368, 1, 0]]) {
    const h = world.raycast(x0, z0, dx, dz, 12, hf.getHeight(x0, z0));
    assert.ok(h && h.dist < 8, `stairwell open from (${x0}, ${z0}): ${h?.dist}`);
  }
  // from the lawn west of the Grancy–Délices cutting, ride east across it: blocked within ~12 m
  const x = -440, z = 80, y = hf.getHeight(x, z);
  const hit = world.raycast(x, z, 1, 0, 25, y);
  assert.ok(hit && hit.dist < 15, `blocked at ${hit?.dist}`);
  // Rue Centrale under the m2 deck
  const yb = hf.getHeight(198, -768);
  const r2 = world.raycast(185, -755, 1, -1, 25, yb);
  assert.ok(!r2 || r2.id !== 'metro:m2', 'nothing of ours under the deck');
});
