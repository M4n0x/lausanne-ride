// The train of the m2 (src/world/metro/m2/): outside as the photos show it, inside after the plan of its seats, and both the same train.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCar, TYPES } from '../src/world/metro/vehicles.js';
import * as M from '../src/world/metro/m2/shape.js';
import { PARTS } from '../src/world/metro/m2/body.js';
import { DOORS as STOPS, FLOOR } from '../src/world/metro/ride/stations-plan.js';

const g = buildCar('m2'), nose = -M.LEN / 2;
/** the corners of the triangles of a part: [[x, y, z] x 3] */
const tris = (...parts) => { const out = []; for (let t = 0; t < g.index.length; t += 3) { const I = [0, 1, 2].map((k) => g.index[t + k]); if (parts.includes(g.part[I[0]])) out.push(I.map((i) => [g.position[i * 3], g.position[i * 3 + 1], g.position[i * 3 + 2]])); } return out; };
const range = (T, c) => { const v = T.flat().map((p) => p[c]); return [Math.min(...v), Math.max(...v)]; };

test('m2: measures agree with those of the line: length, width, height, the doors where the doors of the platforms are', () => {
  const T = TYPES.m2; assert.deepEqual([T.len, T.w / 2, T.h, T.b], [M.LEN, M.HW, M.TOP, M.BOTTOM]); assert.equal(M.FLOOR, FLOOR);
  M.DOORS.forEach((z, i) => assert.ok(Math.abs(z - nose - STOPS[i]) < 0.011, `door ${i}`));
});

test('m2: the front leans back, is flat between its corners and narrower at the top; no loaf', () => {
  const lean = M.frontAt(0, M.SCREEN[1]) - M.frontAt(0, M.SCREEN[0]); assert.ok(lean > 0.28 && lean < 0.45, `windscreen leans back ${lean.toFixed(2)} m`);
  assert.ok(M.frontAt(0.9, 2) - M.frontAt(0, 2) < 0.1, 'flat between the corners'); assert.ok(M.frontAt(M.sideX(2), 2) - M.frontAt(0.9, 2) > 0.12, 'round at the corner');
  assert.ok(M.sideX(1) - M.sideX(3) > 0.06, 'the sides lean in'); const face = tris(PARTS.FACE); assert.ok(face.length > 300);
  for (const v of face.flat()) assert.ok(Math.abs(v[2] - nose - M.frontAt(v[0], v[1])) < 0.12, `(${v}) is not on the front`);
});

test('m2: the body stands on high tyres one can see, with guide wheels, gear under the floor and boxes on the roof', () => {
  assert.ok(range(tris(PARTS.BODY, PARTS.FACE), 1)[0] >= 0.79, 'the body ends at the height of the floor');
  const W = tris(PARTS.TYRE); assert.ok(range(W, 1)[1] > 0.9 && range(W, 1)[0] > -0.01, `tyres ${range(W, 1)}`); assert.ok(range(W, 0)[1] > 1.05, 'at the edge, on the beams');
  for (const z of M.AXLES) assert.ok(W.some((t) => Math.abs(t[0][2] - nose - z) < M.TYRE), `no axle at ${z}`);
  assert.ok(range(tris(PARTS.GUIDE), 0)[1] > 1.2, 'guide wheels reach the bars beside the track'); assert.ok(tris(PARTS.UNDER).length > 60 && tris(PARTS.SHINY).length > 10);
  assert.ok(range(tris(PARTS.UNIT), 1)[1] > M.TOP + 0.15 && tris(PARTS.HOUSING).length > 10, 'boxes on the roof');
});

test('m2: door leaves hang outside on the wall and leave the doorway free when they have slid', () => {
  for (const [part, to] of [[PARTS.LEAF_A, -1], [PARTS.LEAF_B, 1]]) {
    const T = tris(part); assert.ok(T.length >= 6 * 10);
    for (const t of T) for (const [x, y, z] of t) {
      assert.ok(Math.abs(x) > M.sideX(y) - 0.001 && Math.abs(x) < M.sideX(y) + 0.05, `leaf at ${x}`);
      const d = M.DOORS.reduce((a, c) => (Math.abs(z - c) < Math.abs(z - a) ? c : a)); assert.ok((z + to * M.SLIDE - d) * to >= M.LEAF - 0.03, 'in the doorway');
    }
  }
  for (const [a, b] of [[M.CAB[1], M.CAB[2]], ...M.PANES]) for (const d of M.DOORS) assert.ok(b < d - M.LEAF || a > d + M.LEAF, 'a window in a door');
});

test('m2: seats as in the plan: eight that fold, two groups face to face, two rows of three at the bellows; none in a doorway, a way through the middle', () => {
  const S = M.SEATS; assert.equal(S.filter((s) => s[3]).length, 8); assert.equal(S.filter((s) => !s[3]).length, 12); // 24 + 16 in the two cars
  for (const [x, z] of S) { assert.ok(M.DOORS.every((d) => Math.abs(z - d) > M.LEAF + 0.2), `seat at ${z} in a doorway`); assert.ok(Math.abs(x) + 0.2 < M.HW - 0.05); }
  for (let z = -7; z < 7.6; z += 0.1) { const near = S.filter((s) => Math.abs(s[1] - z) < 0.3).map((s) => [s[0] - 0.25, s[0] + 0.25]).sort((a, b) => a[0] - b[0]); let free = 0, x = -1.12; for (const [a, b] of [...near, [1.12, 9]]) { free = Math.max(free, a - x); x = Math.max(x, b); } assert.ok(free > 0.6, `only ${free.toFixed(2)} m free at ${z.toFixed(1)}`); }
});

// ------------------------------------------------------------------ the saloon one rides in and sees from the platform (ride/carriage.js)
import { buildCarriage, STAND, inX } from '../src/world/metro/ride/carriage.js';
import { SEAT, LAMP } from '../src/world/metro/ride/kit.js';
const C = buildCarriage([0, 0, 1, 1]);
/** plates of a kit: { P: four corners, kind, slides } */
const plates = (k) => Array.from({ length: k.n / 4 }, (_, i) => ({ P: [0, 1, 2, 3].map((v) => k.pos.slice((i * 4 + v) * 3, (i * 4 + v) * 3 + 3)), kind: k.mat[i * 12], slides: k.slide[i * 16 + 3] > 2.5 ? k.slide[i * 16 + 2] : 0 }));
const solid = plates(C.solid), glass = plates(C.glass);
const span = (p, c) => { const v = p.P.map((q) => q[c]); return [Math.min(...v), Math.max(...v)]; };
/** does a straight line from a to b (car frame) meet a plate that hides something? (door leaves: closed) */
function meets(list, a, b) {
  const D = b.map((v, i) => v - a[i]);
  for (const { P } of list) for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) {
    const u = P[j].map((v, c) => v - P[i][c]), w = P[k].map((v, c) => v - P[i][c]), h = [D[1] * w[2] - D[2] * w[1], D[2] * w[0] - D[0] * w[2], D[0] * w[1] - D[1] * w[0]], det = u[0] * h[0] + u[1] * h[1] + u[2] * h[2]; if (Math.abs(det) < 1e-9) continue;
    const s = a.map((v, c) => v - P[i][c]), x = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det, q = [s[1] * u[2] - s[2] * u[1], s[2] * u[0] - s[0] * u[2], s[0] * u[1] - s[1] * u[0]], y = (D[0] * q[0] + D[1] * q[1] + D[2] * q[2]) / det, t = (w[0] * q[0] + w[1] * q[1] + w[2] * q[2]) / det;
    if (x > 0 && y > 0 && x + y < 1 && t > 0.001 && t < 0.999) return true;
  }
  return false;
}

test('saloon: finite, light enough to stand in several trains at once, inside the body', () => {
  const n = (C.solid.idx.length + C.glass.idx.length) / 3; assert.ok(n > 2000 && n < 12000, `${n} triangles`);
  for (const k of [C.solid, C.glass]) assert.ok(k.pos.every(Number.isFinite) && k.col.every((v) => Number.isFinite(v) && v >= 0));
  for (const { P, slides } of [...solid, ...glass]) for (const [x, y, z] of P) { assert.ok(Math.abs(x) <= M.sideX(y) + (slides ? 0.03 : 0.012), `through the wall at ${[x, y, z]}`); assert.ok(z > nose + M.frontAt(x, y) - 0.012, `through the front at ${[x, y, z]}`); assert.ok(y < M.TOP - 0.05 && y > 0.85, `at height ${y}`); }
});

test('saloon: every seat of the plan has its cushion and its back, and rows of light over them', () => {
  const S = solid.filter((p) => p.kind === SEAT);
  for (const [x, z, , up] of M.SEATS) { const own = S.filter((p) => Math.abs((span(p, 0)[0] + span(p, 0)[1]) / 2 - x) < 0.32 && Math.abs((span(p, 2)[0] + span(p, 2)[1]) / 2 - z) < 0.32); assert.ok(own.some((p) => span(p, 1)[1] > FLOOR + 0.75), `no back at ${x}, ${z}`); if (!up) assert.ok(own.some((p) => span(p, 1)[1] - span(p, 1)[0] < 0.08 && Math.abs(span(p, 1)[1] - FLOOR - 0.47) < 0.05), `nothing to sit on at ${x}, ${z}`); }
  for (const e of [-1, 1]) assert.ok(solid.some((p) => p.kind === LAMP && span(p, 0)[0] * e > 0.3 && span(p, 1)[0] > 2.7), 'light');
});

test('saloon: one looks out where the body has its panes: through the windscreen, the windows, the doors, and into the other car', () => {
  const eye = [0, FLOOR + 1.6, STAND.z + 0.3];
  for (const [x, y] of [[0.07, 2.2], [0.8, 2.2], [-0.8, 2.6], [0.07, 2.9]]) { const to = [x, y, nose + M.frontAt(x, y) - 0.05]; assert.ok(!meets(solid, eye, to), `the windscreen is walled up at ${x}, ${y}`); assert.ok(meets(glass, eye, to), `no glass at ${x}, ${y}`); }
  for (const e of [-1, 1]) for (const [a, b] of [[M.CAB[1], M.CAB[2]], ...M.PANES]) for (const y of [1.8, 2.3, 2.75]) { const z = (a + b) / 2 + 0.2, from = [0, 2.6, z], to = [e * (M.sideX(y) + 0.05), y, z]; if (y < 2.6 || y > 2.7) { assert.ok(!meets(solid.filter((p) => !p.slides), from, to), `window at ${z}, ${y} is walled up`); assert.ok(meets(glass, from, to), `no glass at ${z}, ${y}`); } }
  for (const e of [-1, 1]) for (const d of M.DOORS) { const from = [0.1, 2, d + 0.3], to = [e * 1.3, 2, d + 0.3], low = [e * 1.3, 1.2, d + 0.3]; assert.ok(!meets(solid.filter((p) => !p.slides), from, low), `the doorway at ${d} is walled up`); assert.ok(meets(solid.filter((p) => p.slides), from, low) && meets(glass.filter((p) => p.slides), from, to), `no door leaf at ${d}`); }
  assert.ok(!meets(solid, [0.3, 2.4, 5], [0.3, 2.4, M.LEN / 2 + 0.3]), 'a wall between the cars');
});

test('saloon: the rider stands free with the bike behind the windscreen, people pass along the middle', () => {
  for (const p of solid) { const [x0, x1] = span(p, 0), [y0, y1] = span(p, 1), [z0, z1] = span(p, 2); if (y0 > FLOOR + 1.9 || y1 < FLOOR + 0.03) continue;
    assert.ok(!(x0 < 0.32 && x1 > -0.32 && z0 < STAND.z + 0.95 && z1 > STAND.z - 0.85 && Math.max(x0, -0.32) < Math.min(x1, 0.32) + 0.001), `in the rider's place: ${JSON.stringify(p.P.map((q) => q.map((v) => +v.toFixed(2))))}`);
  }
  for (let y = 1; y < 3; y += 0.4) assert.ok(inX(y) < M.sideX(y) - 0.04 && inX(y) > 1.02);
});

// ------------------------------------------------------------------ the shaders: what is put into three's own finds its place (it is replaced by text)
import * as THREE from 'three';
import { createM2Material } from '../src/world/metro/m2/livery.js';
import { createSurfaces, lampLit } from '../src/world/metro/ride/surface.js';
import { createFleet, OPEN } from '../src/world/metro/ride/fleet.js';
const compiled = (m, lib) => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib[lib].vertexShader, fragmentShader: THREE.ShaderLib[lib].fragmentShader }; m.onBeforeCompile(sh, null); return sh; };

test('m2: the paint, the lamps, the clipping at a mouth and the open doors are in the shader, in the town and underground', () => {
  const m = createM2Material(THREE, { interior: { value: 1 } });
  for (const x of [m, lampLit(m, { value: 1 })]) {
    const s = compiled(x, 'standard'); for (const t of ['iInfo.y *', 'vSeen = ']) assert.ok(s.vertexShader.includes(t), t);
    for (const t of ['vObj.z < vClip.x', 'diffuseColor.rgb = S.col', 'float roughnessFactor = S.rough', 'float metalnessFactor = S.metal', 'totalEmissiveRadiance += S.emit', 'saloonSeen(p, vSeen']) assert.equal(s.fragmentShader.split(t).length >= 2, true, t); assert.ok(!/undefined|NaN/.test(s.fragmentShader + s.vertexShader));
  }
  assert.equal(OPEN, 8);
});

test('fleet: three meshes on the same cars; light, doors and clipping of a saloon are its own', () => {
  const { make } = createSurfaces(THREE, null), f = createFleet(THREE, { make, level: { value: 1 }, plan: [0, 0, 1, 1] }), [bodies, saloons, panes] = f.meshes, car = { x: 1000, y: 400, z: -700, h: 0.3, pitch: 0.05, clip: null };
  const s = compiled(saloons.material, 'basic'), g = compiled(panes.material, 'basic');
  for (const t of ['aSlide.xyz * iInfo.y', 'modelMatrix * instanceMatrix * vec4']) assert.ok(s.vertexShader.includes(t), t); for (const t of ['*= vCar.x', 'vCar.y < vCar.z']) assert.ok(s.fragmentShader.includes(t), t); assert.ok(!s.vertexShader.includes('uDoors.y'));
  for (const t of ['saloonSeen(vObj', 'diffuseColor = vec4(c']) assert.ok(g.fragmentShader.includes(t), t);
  f.begin({ x: 999, y: 401, z: -700 }); f.add(car, { door: 0.5, lamps: 2, unit: 3 }); f.add(car, { door: 1, unit: 4, body: false, saloon: true, gain: 2 }); f.end();
  assert.deepEqual([bodies.count, saloons.count, panes.count], [1, 1, 1]); const at = new THREE.Matrix4(), p = new THREE.Vector3(); saloons.getMatrixAt(0, at); p.setFromMatrixPosition(at).add(saloons.position); assert.ok(p.distanceTo(new THREE.Vector3(1000, 400, -700)) < 1e-3);
  assert.ok(new THREE.Vector3().setFromMatrixPosition(at).length() < 3, 'small numbers for the graphics card'); assert.deepEqual([...saloons.geometry.attributes.iInfo.array.slice(0, 4)], [2, 1, 0, 4]);
});

// ------------------------------------------------------------------ key C on board: out of one's own eyes, the saloon, the train from outside (ride/views.js)
import { readFileSync } from 'node:fs';
import { buildSchedule, chooseTurn } from '../src/world/metro/sim.js';
import { F_OPEN, F_CORE } from '../src/world/metro/track.js';
import { run } from '../src/core/slice.js';
import { layLine, trackAt } from '../src/world/metro/ride/line.js';
import { stopOf } from '../src/world/metro/ride/journey.js';
import { STATIONS, EDGE } from '../src/world/metro/ride/stations-plan.js';
import { placeCars, createTrains, rest } from '../src/world/metro/trains.js';
import { VIEWS, saloonView, outsideView } from '../src/world/metro/ride/views.js';
const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8')), LINE = data.lines.find((l) => l.id === 'm2'), L = await run(layLine(buildSchedule(LINE, { turnB: chooseTurn(LINE).turnB })));
const ahead = (v) => [Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), -Math.cos(v.yaw) * Math.cos(v.pitch)];
/** how far off the middle of the picture a point is, rad */
const off = (v, q) => { const d = q.map((c, i) => c - v.pos[i]), l = Math.hypot(...d), a = ahead(v); return Math.acos((d[0] * a[0] + d[1] * a[1] + d[2] * a[2]) / l); };

/** where along the line a point of the world is, before its beginning too */
const alongAt = (x, z) => { const p = {}, q = L.paths[0].project(x, z); L.paths[0].at(q.s, p); return q.s + (x - p.x) * Math.sin(p.heading) - (z - p.z) * Math.cos(p.heading); };
test('m2: wherever a train stands at a platform, the hall has room for all of it, at the end of the line too', () => {
  for (const k of [0, 1]) L.rooms.forEach((r, i) => { const cars = placeCars(L.paths[k], 'm2', stopOf(L.S, k, STATIONS[i].name).s), ends = cars.map((c, n) => { const f = n ? -1 : 1, t = c.flip ? -1 : 1; return [c.x + Math.sin(c.h) * 7.67 * f * t, c.z - Math.cos(c.h) * 7.67 * f * t]; });
    for (const [x, z] of ends) { const s = alongAt(x, z); if (i && (s < r.s0 || L.toOpen(r.s0) < 6)) continue; assert.ok(i ? s > r.s0 - 0.1 : s > r.s0 + 0.5, `${STATIONS[i].name}, ${k}: an end at ${s.toFixed(1)} m, the hall begins at ${r.s0.toFixed(1)}`); } });
});

test('views: three of them; in the saloon one stands in the way through it and has the rider before one', () => {
  assert.deepEqual(VIEWS, ['eyes', 'saloon', 'outside']); const cars = placeCars(L.paths[0], 'm2', 1700), v = saloonView(cars[0], { yaw: 0, pitch: 0 }), c = cars[0], z = STAND.z, at = [c.x - z * Math.sin(c.h) * 1, c.y + FLOOR + 1.2, c.z + z * Math.cos(c.h)];
  assert.ok(off(v, at) < 0.2, `the rider is ${off(v, at).toFixed(2)} rad off the middle`); const d = Math.hypot(v.pos[0] - at[0], v.pos[2] - at[2]); assert.ok(d > 3 && d < 6, `${d} m behind`);
});

test('views: nothing stands before the eyes in the saloon, and one sees the rider from head to wheels', () => {
  const k = buildCarriage([0, 0, 1, 1]).solid.arrays(), P = k.position, car = { x: 0, y: 0, z: 0, h: 0, pitch: 0 }, v = saloonView(car, { yaw: 0, pitch: 0 }), sub = (a, b) => a.map((q, i) => q - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const free = (to, far = 1) => { const d = sub(to, v.pos); for (let t = 0; t < k.index.length; t += 3) { const [A, B, C] = [0, 1, 2].map((n) => { const i = k.index[t + n] * 3; return [P[i], P[i + 1], P[i + 2]]; }), e = sub(B, A), f = sub(C, A), h = X(d, f), a = dot(e, h); if (Math.abs(a) < 1e-9) continue; const q = sub(v.pos, A), u = dot(q, h) / a, r = X(q, e), w = dot(d, r) / a, s = dot(f, r) / a; if (u >= 0 && w >= 0 && u + w <= 1 && s > 0.001 && s < far) return false; } return true; };
  for (const [x, y] of [[0, 1.65], [0, 1.4], [0.15, 1.3], [-0.15, 1.3], [0, 1], [0, 0.6]]) assert.ok(free([STAND.x + x, FLOOR + y, STAND.z]), `something before the rider at ${x}, ${y}`);
  for (let a = -0.5; a <= 0.5; a += 0.05) for (let b = -0.3; b <= 0.3; b += 0.1) { const g = v.yaw + a, h = v.pitch + b; assert.ok(free([v.pos[0] + Math.sin(g) * Math.cos(h), v.pos[1] + Math.sin(h), v.pos[2] - Math.cos(g) * Math.cos(h)], 0.7), `something right before the eyes, ${a.toFixed(2)}, ${b.toFixed(1)}`); }
});

test('views: from outside the camera stays in the tunnel or the hall, before the train, and looks at its front, all along the line, both ways, wherever one turns it', () => {
  const p = {};
  for (const k of [0, 1]) { let last = null; const from = stopOf(L.S, k, STATIONS[k ? 9 : 0].name).s, to = stopOf(L.S, k, STATIONS[k ? 0 : 9].name).s; assert.ok(to > from + 2000);
    for (let s = from; s <= to; s += 1.5) {
      const cars = placeCars(L.paths[k], 'm2', s), c = cars[0], n = [c.x + Math.sin(c.h) * 7.67, c.y + 1.9, c.z - Math.cos(c.h) * 7.67];
      for (const [yaw, pitch] of [[0, 0], [1.9, 1.28], [-1.9, -0.75]]) {
        const v = outsideView(L, k, s, { yaw, pitch }), a = alongAt(v.pos[0], v.pos[2]); L.paths[0].at(Math.max(0, a), p); const o = (v.pos[0] - p.x) * Math.cos(p.heading) + (v.pos[2] - p.z) * Math.sin(p.heading), y = v.pos[1] - p.y, T = L.tracks(Math.max(0, a)), where = `${k}: ${s.toFixed(0)} m, turned ${yaw}`;
        const side = trackAt(L, Math.max(0, a), 1 - k), mine = trackAt(L, Math.max(0, a), k); if (Math.abs(side - mine) > 2.7) assert.ok(Math.abs(o - side) > 1.4, `${where}: in the way of the train on the other track`);
        const open = L.toOpen(a) === 0; assert.ok(a > L.rooms[0].s0 + 0.2, `${where}: behind the end wall`); assert.ok(Math.abs(a - v.s) < 1.5, `${where}: says it is at ${v.s}`);
        assert.ok(o > Math.min(...T) - 1.5 && o < Math.max(...T) + 1.5, `${where}: ${o.toFixed(2)} m aside`); assert.ok(y > 0.6 && y < (open ? 9 : 3.75), `${where}: ${y.toFixed(2)} m up`);
        const d = Math.hypot(v.pos[0] - n[0], v.pos[2] - n[2]); assert.ok(d > 2.2 && d < 11, `${where}: ${d.toFixed(1)} m from the front`); assert.ok(off(v, n) < 0.45, `${where}: the front is ${off(v, n).toFixed(2)} rad off`);
        const ax = (v.pos[0] - c.x) * Math.cos(c.h) + (v.pos[2] - c.z) * Math.sin(c.h), az = -(v.pos[0] - c.x) * Math.sin(c.h) + (v.pos[2] - c.z) * Math.cos(c.h); assert.ok(az < -7.9 || Math.abs(ax) > 1.6, `${where}: in the train`);
        if (!yaw) { if (last) assert.ok(Math.hypot(...v.pos.map((e, i) => e - last[i])) < 4.5, `${where}: the camera jumps`); last = v.pos; }
      }
    } }
});

test('views: what is in the open and what is in the tunnel are the two parts of one train', () => {
  assert.deepEqual(rest({ visible: true, clip: null }), null); assert.deepEqual(rest({ visible: false, clip: null }), [-99, 99]); assert.deepEqual(rest({ visible: true, clip: [-99, 2] }), [2, 99]); assert.deepEqual(rest({ visible: true, clip: [2, 99] }), [-99, 2]);
});

test('trains: the one that is ridden is drawn in the town where the ride says it is, with its saloon open to the eyes, and only as far as it is in the open', () => {
  const ctx = { THREE, camera: new THREE.PerspectiveCamera(), time: 0 }, T = createTrains(ctx, data, { clock: () => 36000 }), ln = T.lines.find((l) => l.L.id === 'm2'), mesh = T.meshes.find((m) => m.name === 'metro-m2'); ctx.camera.position.set(0, 1e5, 0); ctx.camera.lookAt(0, 2e5, 1); ctx.camera.updateMatrixWorld();
  T.update(0); assert.equal(mesh.count, 0, 'nothing in the picture'); const cars = placeCars(L.paths[0], 'm2', 605), open = cars.map(rest); assert.deepEqual(open.map((r) => r !== null), [true, false], `${JSON.stringify(open)}`);
  ln.hidden = 3; ln.own = { unit: 3, door: 0.4, cars }; T.update(0); assert.equal(mesh.count, 1); const info = mesh.geometry.getAttribute('iInfo'), clip = mesh.geometry.getAttribute('iClip');
  assert.ok([1, 0.4, 8 + 2, 3].every((v, i) => Math.abs(info.array[i] - v) < 1e-6), `${info.array.slice(0, 4)}`); assert.ok(Math.abs(clip.array[0] - open[0][0]) < 1e-4 && Math.abs(clip.array[1] - open[0][1]) < 1e-4); assert.ok(Math.abs(mesh.instanceMatrix.array[12] - cars[0].x) < 1e-3);
  ln.own = { unit: 3, door: 0, cars: placeCars(L.paths[0], 'm2', 700) }; T.update(0); assert.equal(mesh.count, 2); assert.ok(Math.abs(info.array[6] - 12) < 1e-6 && Math.abs(info.array[7] - 3.3) < 1e-5, 'the rear car, its lamps red'); ln.own = null; T.update(0); assert.equal(mesh.count, 0); T.dispose();
});

test('trains: at a tunnel mouth each car is cut there, the rear one too, whichever way it faces', () => {
  const line = LINE, S = L.S; let n = 0;
  for (const k of [0, 1]) for (let s = 40; s < S.tracks[k].length; s += 0.7) for (const [i, c] of placeCars(S.tracks[k], 'm2', s).entries()) {
    if (!c.clip) continue; n++; const mid = s - 7.67 - i * 15.94; assert.ok(c.clip[0] < c.clip[1], `${k}, ${s.toFixed(1)}, car ${i}: ${c.clip}`);
    for (let z = -7.6; z <= 7.6; z += 0.4) { const at = mid + (c.flip ? z : -z), open = S.tracks[k].runs(F_OPEN | F_CORE, F_OPEN | F_CORE).some(([a, b]) => at > a && at < b), near = S.tracks[k].runs(F_OPEN | F_CORE, F_OPEN | F_CORE).some(([a, b]) => Math.abs(at - a) < 0.3 || Math.abs(at - b) < 0.3); if (!near) assert.equal(z > c.clip[0] && z < c.clip[1], open, `${k}, ${s.toFixed(1)}, car ${i} at ${z.toFixed(1)}: ${c.clip}`); }
  }
  assert.ok(n > 100, `${n} of ${line.id}`);
});
