// Subways for people on foot (w19): one gets through each of them, on the bicycle and pushing it. Data: public/data (committed). Run: npm test
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CollisionWorld } from '../src/physics/collision.js';
import * as THREE from 'three';
import { createCameraRig } from '../src/player/camera-rig.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { COLLIDERS } from '../src/world/layers.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import * as assets from '../src/core/assets.js';
import { buildGraph } from '../src/robot/graph.js';
import { parseSubways, wallsOf, lampsOf } from '../src/world/subways/layout.js';
import { buildSubway, LAMP } from '../src/world/subways/mesh.js';
import { cutArrays, cutRooms, roomsOf, through } from '../src/world/subways/cut.js';
import { withOpenings } from '../src/world/subways/openings.js';
import { parseProps, footOf } from '../src/world/props/format.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
const subways = parseSubways(json('subways/subways.json'));
let world, hf;
before(async () => {
  hf = await Heightfield.load();
  world = new CollisionWorld(hf);
  for (const c of COLLIDERS) await (await c.load()).registerColliders(world, { assets: assets.assets ?? assets.default ?? assets, heightfield: hf, config: CONFIG });
});
const box = (w, half = 5, k = 'osm') => ({ kind: k, pts: w.map(([x, z, yb, yt]) => ({ x, z, yb, yt, nx: 0, nz: 1, back: 0 })), half });
/** Stations every `d` m along a line, `more` m past its open ends: [{ x, z, s }]; in a hall past the lifts that stand in its middle, from wall to wall; `o` m right of the middle */
const along = (l, d, more = 0, o = l.lane) => {
  const out = [], off = l.lane ? 0.8 : 0, a = l.ends[0] ? -more : off, b = l.L + (l.ends[1] ? more : -off);
  for (let s = a; s <= b + 1e-9; s += d) { const c = Math.min(l.L, Math.max(0, s)), p = l.at(c, o, {}); out.push({ x: p.x + p.tx * (s - c), z: p.z + p.tz * (s - c), tx: p.tx, tz: p.tz, s, y: l.height(c) }); }
  return out;
};
const stepped = (l, s) => l.n.some((n, k) => n && s > l.y[2 * k] - 0.4 && s < l.y[2 * k + 2] + 0.4);

test('Place Chauderon is there, 58 m under the square', () => {
  const s = subways.find((q) => q.ways.includes(44860515));
  assert.ok(s && s.lines[0].L > 50 && s.mouths.length === 3);
});

for (const s of subways) {
  test(`${s.id}: level floor, at least 1.5 m wide and 2.1 m high, nothing across it`, () => {
    for (const l of s.lines) {
      let last = null;
      for (const p of along(l, 0.1)) {
        const g = world.groundAt(p.x, p.z, p.y + 0.3, {});
        assert.ok(Math.abs(g.y - p.y) < 0.12, `${l.id} at ${p.s.toFixed(1)}: stands at ${g.y.toFixed(2)}, floor ${p.y.toFixed(2)}`);
        if (last !== null && !stepped(l, p.s)) assert.ok(Math.abs(g.y - last) <= 0.12, `${l.id} at ${p.s.toFixed(1)}: a step of ${(g.y - last).toFixed(2)} m`);
        last = g.y;
        assert.ok(world.ceilingAt(p.x, p.z, p.y + 0.3) - g.y >= 2.1, `${l.id} at ${p.s.toFixed(1)}: too low`);
        for (const t of [-0.45, 0, 0.45]) { // three circles of 0.3 m side by side: 1.5 m
          const h = world.collide(p.x - p.tz * t, p.z + p.tx * t, 0.3, g.y + 0.05, {});
          assert.ok(!h.hit, `${l.id} at ${p.s.toFixed(1)}, ${t}: against ${h.id}`);
        }
      }
    }
  });

  test(`${s.id}: the walls that hold are the walls that are drawn`, () => {
    const mine = world.walls.filter((w) => w.id === `subway:${s.id}` && w.own), W = wallsOf(s), kit = buildSubway(s, hf);
    for (const { a, b, nx, nz } of W) {
      assert.ok(mine.some((w) => Math.hypot(w.x0 - a[0], w.z0 - a[1]) < 0.01 && Math.hypot(w.x1 - b[0], w.z1 - b[1]) < 0.01));
      const x = (a[0] + b[0]) / 2 + nx * 0.2, z = (a[1] + b[1]) / 2 + nz * 0.2, y = (a[2] + b[2]) / 2;
      if (world.inOwn(x, z, y + 0.05)) assert.ok(world.collide(x, z, 0.3, y + 0.05, {}).hit, `a hole in the wall at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
    const V = kit.inside.pos;
    for (const { a, b } of W) for (const p of [a, b]) {
      let near = Infinity; for (let i = 0; i < V.length; i += 3) near = Math.min(near, Math.hypot(V[i] - p[0], V[i + 2] - p[1]));
      assert.ok(near < 0.01, 'a wall that is not drawn');
    }
    assert.ok(![...V, ...kit.outside.pos, ...kit.inside.col].some((v) => !Number.isFinite(v)));
    for (const p of lampsOf(s)) assert.ok(world.ceilingAt(p.x, p.z, p.y - 1.2) - (p.y - 0.07) > -0.1);
  });

  // the light inside is baked into the colours and stands beside real daylight: seen from the street a mouth was a pure white panel (w19)
  test(`${s.id}: no brighter than the shade in the street, and not black`, () => {
    const { col: C, mat: M } = buildSubway(s, hf).inside, Y = [];
    for (let i = 0; i < C.length; i += 3) if (M[i] !== LAMP) Y.push(0.2126 * C[i] + 0.7152 * C[i + 1] + 0.0722 * C[i + 2]);
    Y.sort((a, b) => a - b);
    assert.ok(Y.at(-1) < 0.13, `${Y.at(-1).toFixed(2)} at the brightest spot`);
    assert.ok(Y[Y.length >> 1] > 0.006, `${Y[Y.length >> 1].toFixed(4)} in the middle`);
  });

  test(`${s.id}: a bicycle comes through in both directions`, () => {
    for (const l of s.lines) if (l.L > 4) for (const dir of [1, -1]) {
      const P = along(l, 0.25, 0.3); if (dir < 0) P.reverse();
      const st = createBikeState({ x: P[0].x, z: P[0].z, heading: Math.atan2(P[2].x - P[0].x, -(P[2].z - P[0].z)) }, world);
      st.y = P[0].y;
      const rigs = ['chase', 'cinematic'].map((m) => {
        const camera = new THREE.PerspectiveCamera(60, 1.6, 0.1, 100), rig = createCameraRig({ THREE, camera, collision: world, heightfield: hf });
        rig.setMode(m); rig.snap(st);
        return { m, camera, rig };
      });
      let i = 0, t = 0, frame = 0; const end = P[P.length - 1];
      for (; t < l.L * 2 + 30 && Math.hypot(st.x - end.x, st.z - end.z) > 0.8; t += STEP) {
        while (i < P.length - 1 && Math.hypot(P[i].x - st.x, P[i].z - st.z) < 1.3) i++;
        let e = Math.atan2(P[i].x - st.x, -(P[i].z - st.z)) - st.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
        stepBike(st, { throttle: st.speed < 2.2 ? 1 : 0, brake: st.speed > 3 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, e * 2.5)) }, STEP, world);
        assert.ok(st.y < s.yMax - 1.5 && st.y > s.yMin - 1, `${l.id} ${dir}: left the subway at ${st.x.toFixed(1)}, ${st.z.toFixed(1)}, ${st.y.toFixed(1)}`);
        frame += STEP; if (frame < 1 / 60) continue;
        for (const { m, camera: { position: c }, rig } of rigs) { // the camera stays with the rider, under the ceiling
          rig.update(frame, st);
          // (the edge at a mouth itself does not count: under the ceiling is where it goes on 0.5 m to both sides)
          const d = Math.hypot(st.x - c.x, st.z - c.z) || 1, ex = (st.x - c.x) / d / 2, ez = (st.z - c.z) / d / 2;
          const top = Math.max(...[-1, 0, 1].map((k) => world.ceilingAt(c.x + ex * k, c.z + ez * k, st.y + 0.3))), where = `${l.id} ${dir}: the ${m} camera at ${c.x.toFixed(1)}, ${c.z.toFixed(1)}, ${c.y.toFixed(1)}`;
          assert.ok(c.y < top - 0.1, `${where} is over the ceiling (${top.toFixed(1)})`);
          if (Math.min(...[P[0], end].map((p) => Math.hypot(p.x - st.x, p.z - st.z))) > 10) assert.ok(c.y < st.y + 4.5, `${where}, the rider at ${st.y.toFixed(1)}`);
        }
        frame = 0;
      }
      assert.ok(Math.hypot(st.x - end.x, st.z - end.z) <= 0.8, `${l.id} ${dir}: stuck at ${st.x.toFixed(1)}, ${st.z.toFixed(1)} (${st.y.toFixed(2)}), ${Math.hypot(st.x - end.x, st.z - end.z).toFixed(1)} m before its end`);
    }
  });

  test(`${s.id}: whoever stands over it stays up there`, () => {
    for (const l of s.lines) for (const p of along(l, 2)) {
      const up = hf.getHeight(p.x, p.z);
      if (up > p.y + s.h + 0.1) assert.ok(world.groundAt(p.x, p.z, up, {}).y > p.y + s.h, `${l.id} at ${p.s.toFixed(1)}`);
    }
  });
}

test('no railing over a mouth hangs down through the ceiling (w19, Place Chauderon: the ground over the stair lay 2 m too low, three black posts under it)', () => {
  const { fences, walls } = parseProps(json('props/props.json')), found = [];
  for (const f of [...fences, ...walls]) {
    const foot = footOf(f, (x, z) => hf.getHeight(x, z));
    for (const [k, b] of f.pts.entries()) for (const t of k ? [0.25, 0.5, 0.75, 1] : [0]) {
      const a = f.pts[k - 1] ?? b, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      for (const s of subways) for (const l of s.lines) {
        const q = l.at(0, 0, {});
        if (Math.hypot(q.x - x, q.z - z) > l.L + 5) continue;
        for (const p of along(l, 0.25)) if (Math.hypot(p.x - x, p.z - z) < l.w / 2) {
          const y = foot(x, z);
          if (y < p.y + s.h && y > p.y + 0.3) { found.push(`${l.id}: ${x.toFixed(1)}, ${z.toFixed(1)}, ${(p.y + s.h - y).toFixed(2)} m under its ceiling`); break; }
        }
      }
    }
  }
  assert.deepEqual([...new Set(found)], []);
});

// w30: under the platforms of the Gare the ground is cut away anyway, 5 m down
const PLATFORMS = json('metro/metro.json').platformHoles.map((h) => [...h.a, ...h.b, h.w / 2, h.top]);
test('no skirt of the ground hangs down into a subway', () => { // the ground's squares end at 250 k + 1 m, their skirts reach up to 12 m down
  let n = 0;
  for (const s of subways) for (const l of s.lines) for (const o of l.w > 6 ? [0, 0.1 - l.half, l.half - 0.1] : [0]) for (const p of along(l, 0.05, 0, o)) {
    if (![p.x, p.z].some((v) => Math.abs(v - 1 - 250 * Math.round((v - 1) / 250)) < 0.03)) continue;
    if (hf.getHeight(p.x, p.z) > p.y + s.h + 12) continue;
    n++;
    assert.ok([...s.holes, ...PLATFORMS].some(([x0, z0, x1, z1, hw, top]) => {
      const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, a = (p.x - x0) * ux + (p.z - z0) * uz;
      return a >= 0 && a <= L && Math.abs((p.x - x0) * uz - (p.z - z0) * ux) < hw - (o ? 0 : l.w / 2) + 0.1 && hw >= l.w / 2 && top > p.y + s.h;
    }), `${l.id} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
  assert.ok(n >= 4);
});

test('the robot knows the way through them', () => {
  const roads = json('roads/roads.json'), g = buildGraph(roads, { heightfield: hf, world });
  const ridden = new Set(g.ways.map((w) => w.id)), tunnels = new Set(roads.ways.filter((w) => w.tunnel).map((w) => w.id));
  // (Vigie: both of its ways end on the platforms of the m1, which are not built)
  const missing = subways.filter((s) => !s.ways.some((w) => ridden.has(w) || !tunnels.has(w)));
  assert.deepEqual(missing.map((s) => s.id), ['vigie']);
});

test('openings: a wall across a subway is parted, one over it stays', () => {
  const [s] = parseSubways({ subways: [{ id: 't', h: 2.4, lines: [{ p: [0, 0, 0, 20], w: 3, y: [0, 100, 20, 100], ends: [1, 1] }] }] }), rooms = roomsOf([s]);
  const out = withOpenings([box([[-10, 5, 99, 106], [10, 5, 99, 106]])], rooms);
  assert.equal(out.length, 3);
  assert.deepEqual(out.map((w) => !!w.over), [false, true, false]);
  assert.ok(out[1].pts.every((p) => p.yb >= 102.4 && Math.abs(p.x) < 1.7));
  assert.ok(out[0].pts.at(-1).x <= -1.5 && out[2].pts[0].x >= 1.5);
  const high = [box([[-10, 5, 103, 106], [10, 5, 103, 106]])];
  assert.deepEqual(withOpenings(high, rooms), high);
  assert.equal(through(rooms, -10, 25, 10, 25).length, 0);
});

test('houses: the part of a wall in a subway goes, its areas and the houses\' runs stay right', () => {
  const [s] = parseSubways({ subways: [{ id: 't', h: 2.4, lines: [{ p: [50, 0, 50, 20], w: 3, y: [0, 100, 20, 100], ends: [1, 1] }] }] });
  const scale = 0.01, q = (x, y, z) => [x / scale, (y - 90) / scale, z / scale, 7]; // two walls: one across, one beside
  const wall = (x0, x1, z) => [q(x0, 95, z), q(x1, 95, z), q(x1, 110, z), q(x0, 110, z)];
  const pos = new Uint16Array([...wall(40, 60, 5), ...wall(70, 80, 5)].flat()), col = new Uint8Array(32).fill(9), ext = new Uint16Array(32).fill(3);
  const part = { c: { origin: [0, 90, 0], scale, verts: 8, tris: 4, bld: [[1, 0, 2], [2, 2, 2]] }, pos, col, ext, idx: new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]) };
  const out = cutRooms(part, roomsOf([s])), at = (i) => [out.pos[4 * i] * scale, out.pos[4 * i + 1] * scale + 90];
  let area = 0; const [, from, n] = out.c.bld[0];
  for (let t = from; t < from + n; t++) { const [a, b, c] = [0, 1, 2].map((e) => at(out.idx[3 * t + e])); area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; const m = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3]; assert.ok(Math.abs(m[0] - 50) > 1.6 || m[1] > 102.4 || m[1] < 99.8, `left in the way: ${m}`); }
  assert.ok(Math.abs(area - (20 * 15 - 3.24 * 2.74)) < 0.3, `area ${area}`);
  assert.deepEqual(out.c.bld[1].slice(1), [n, 2]);
  assert.deepEqual([...out.idx.slice(-6)], [4, 5, 6, 4, 6, 7]);
  assert.equal(cutRooms(part, []), part);
});

test('houses: a pavilion over the stair leaves the foot of the stair free', () => {
  const [s] = parseSubways({ subways: [{ id: 't', h: 2.4, lines: [{ p: [50, 0, 50, 20], w: 3, y: [0, 100, 20, 100], ends: [1, 1] }],
    mouths: [{ k: 'well', x: 50, z: 0, y: 100, ux: 0, uz: -1, w: 3, fit: [2.5, 2.4] }] }] });
  const inside = (rooms, x, z) => through(rooms, x - 0.01, z, x + 0.01, z).length > 0;
  for (const [x, z, yes] of [[50, -1, true], [52.3, -2, true], [47.7, -2, true], [52.8, -1, false], [50, -3, false]]) assert.equal(inside(roomsOf([s], true), x, z), yes, `${x}, ${z}`);
  assert.ok(!inside(roomsOf([s]), 50, -1), 'walls that stand there on purpose stay');
  // real ones: the pavilion at Saint-François hung into the stair on both sides
  assert.ok(roomsOf(subways, true).length > roomsOf(subways).length + 10);
});

test('bridges: what of a pier or an abutment stands in a subway is left out, the rest stays as it is', () => {
  const [s] = parseSubways({ subways: [{ id: 't', h: 2.4, lines: [{ p: [0, 0, 0, 20], w: 3, y: [0, 100, 20, 100], ends: [1, 1] }] }] }), rooms = roomsOf([s]);
  // an upright 10 x 10 m plate across it, from 98 to 108 m; and one beside it
  const a = { position: new Float32Array([-5, 98, 5, 5, 98, 5, 5, 108, 5, -5, 108, 5, 9, 98, 5, 12, 98, 5, 12, 108, 5]), lvl: new Float32Array([0, 0, 1, 1, 0, 0, 1]), index: new Uint16Array([0, 1, 2, 0, 2, 3, 4, 5, 6]) };
  const o = cutArrays(a, { position: 3, lvl: 1 }, rooms), P = o.position;
  let area = 0;
  for (let t = 0; t < o.index.length; t += 3) {
    const [A, B, C] = [0, 1, 2].map((e) => 3 * o.index[t + e]), x = (P[A] + P[B] + P[C]) / 3, y = (P[A + 1] + P[B + 1] + P[C + 1]) / 3;
    assert.ok(!(Math.abs(x) < 1.5 && y > 100 && y < 102.4), `still there at ${x}, ${y}`);
    area += Math.abs((P[B] - P[A]) * (P[C + 1] - P[A + 1]) - (P[C] - P[A]) * (P[B + 1] - P[A + 1])) / 2;
  }
  assert.ok(Math.abs(area - (115 - 3.24 * 2.74)) < 0.05, `${area}`);
  for (let i = 0; i < o.lvl.length; i++) if (P[3 * i] < 6) assert.ok(Math.abs(o.lvl[i] - (P[3 * i + 1] - 98) / 10) < 1e-4);
  assert.equal(cutArrays(a, { position: 3, lvl: 1 }, []), a);
});

test('openings: a wall aslant to a subway keeps its thick end out of it', () => {
  const [s] = parseSubways({ subways: [{ id: 't', h: 2.4, lines: [{ p: [0, 0, 0, 20], w: 3, y: [0, 100, 20, 100], ends: [1, 1] }] }] }), rooms = roomsOf([s]);
  const w = box([[-10, 0, 99, 106], [10, 20, 99, 106]]); for (const p of w.pts) { p.nx = Math.SQRT1_2; p.nz = -Math.SQRT1_2; }
  for (const q of withOpenings([w], rooms)) if (!q.over) for (const p of q.pts) assert.ok(Math.abs(p.x - p.nx * 0.5) > 1.6 && Math.abs(p.x) > 1.6, `${p.x}`);
});
