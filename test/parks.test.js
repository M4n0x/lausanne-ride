// Chess boards, play equipment, table-tennis tables, sculptures: there, in the right size, and in nobody's way.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { BODY_CLEARANCE, CollisionWorld } from '../src/physics/collision.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { registerColliders } from '../src/world/props/colliders.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { PARK, CLOSED_WAYS, parkSolids, parkPoint } from '../src/world/props/parks.js';
import { STREET_MODELS } from '../src/world/props/street-models.js';
import { PARK_MODELS } from '../src/world/props/park-models.js';
import { STATUES } from '../src/world/props/statues.js';
import { SPORT } from '../src/world/props/sport.js';
import { GATES } from '../src/world/props/gates.js';
import { TUNNEL } from '../src/world/props/tunnel.js';
import { buildModel } from '../src/world/props/geometry.js';
import { BLOCKS, CLOCK, GAMES, bars, layout, nextGames, timeLeft } from '../src/world/props/countdown.js';

const data = parseProps(await assets.loadJSON(PROPS_FILE));
const roads = await assets.loadJSON('roads/roads.json');
const treesFile = await assets.loadBinary(TREES_FILE), stems = () => parseTrees(treesFile).map((t) => [t.x, t.z]);
// the small things of the street have a test of their own (street-objects.test.js); the boards and book boxes the map has besides are held to the same 2 m here
const inParks = data.park.filter((p) => !STREET_MODELS[p.kind]);
// (statues.json takes the place of what parks.json has under the same id)
const load = (f) => JSON.parse(fs.readFileSync(new URL(`../pipeline/props/${f}.json`, import.meta.url))), works = load('statues'), ownId = new Set(works.map((w) => w.id).filter(Boolean));
const measured = ['parks', 'theatre', 'quay', 'places', 'gates', 'tunnel'].flatMap(load).concat(load('sport').things).filter((o) => !ownId.has(o.id)).concat(works)
  .concat(JSON.parse(fs.readFileSync(new URL('../pipeline/props/objects.json', import.meta.url))).filter((q) => ['infoBoard', 'bookBooth'].includes(q[0])).map(([k, x, z]) => ({ k, x, z })));
const outline = (it) => parkSolids(it).map(({ circle, ring }) => circle
  ? Array.from({ length: 12 }, (_, i) => [circle[0] + Math.cos(i * Math.PI / 6) * circle[2], circle[1] + Math.sin(i * Math.PI / 6) * circle[2]])
  : ring.flatMap(([x, z], i) => { const [a, b] = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(a - x, b - z) / 0.5); return Array.from({ length: n }, (_, j) => [x + ((a - x) * j) / n, z + ((b - z) * j) / n]); }));

test('the chess boards of the Quai des Savoyards are there, two with a game on them', () => {
  const near = (k) => data.park.filter((p) => p.kind === k && Math.hypot(p.x + 612, p.z - 857) < 12);
  assert.equal(near('chessBoard').length, 4);
  assert.equal(near('chessSet').length, 2);
  for (const b of near('chessBoard')) assert.ok(Math.abs(b.sx * PARK.chessBoard.s[0] - 3.15) < 0.3, 'a board is about 3.2 m wide');
  assert.ok(near('seatWall').length > 15, 'the long seats around them');
});

test('at least nine in ten of the measured things found room', () => {
  assert.ok(measured.length > 300);
  assert.ok(inParks.length > measured.length * 0.9, `${inParks.length} of ${measured.length}`);
  for (const p of data.park) assert.ok(PARK[p.kind], p.kind);
});

test('nothing stands more than 2 m from where it was measured', () => {
  for (const p of inParks) {
    const d = Math.min(...measured.filter((m) => m.k === p.kind).map((m) => Math.hypot(m.x - p.x, m.z - p.z)));
    assert.ok(d < 2.05, `${p.kind} at ${p.x}, ${p.z}: ${d.toFixed(2)} m off`);
  }
});

test('the painted terrace beside the stairs to the Place de l\'Europe: twelve round seats, five tubs with their funnel of plants, no tree of the old map (w19, report 21)', async () => {
  const hf = await Heightfield.load(), here = data.park.filter((p) => p.x > -292 && p.x < -267 && p.z > -799 && p.z < -770);
  const seats = here.filter((p) => p.kind === 'roundSeat'), tubs = here.filter((p) => p.kind === 'corolla');
  assert.equal(seats.length, 12); assert.equal(tubs.length, 5);
  for (const p of here) { const y = hf.getHeight(p.x, p.z); assert.ok(y > 485 && y < 487.4, `${p.kind} at (${p.x}, ${p.z}) stands at ${y.toFixed(2)}`); }
  const trees = stems().filter(([x, z]) => here.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5));
  assert.deepEqual(trees, []);
});

test('nothing solid within 1 m of the middle of a way, or in a tree trunk', () => {
  const bad = [];
  const trunks = stems();
  // (CLOSED_WAYS: a yard behind a shut gate and the two metres of path that end at it; the gate stands on those by its nature: w19, report 80)
  const segs = roads.ways.filter((w) => !w.tunnel && !w.bridge && !w.area && !w.indoor && !CLOSED_WAYS.has(w.id)).flatMap((w) => Array.from({ length: w.pts.length / 2 - 1 }, (_, i) => [...w.pts.slice(2 * i, 2 * i + 4), Math.min(w.width / 2, 1), w.id]));
  for (const it of data.park.filter((p) => p.kind !== 'longBench')) { // (that one closes the end of a street, before its stairs: laser 2025)
    const R = 12, ways = segs.filter((s) => Math.min(s[0], s[2]) < it.x + R && Math.max(s[0], s[2]) > it.x - R && Math.min(s[1], s[3]) < it.z + R && Math.max(s[1], s[3]) > it.z - R);
    const close = trunks.filter((t) => Math.hypot(t[0] - it.x, t[1] - it.z) < R);
    const low = it.sy * PARK[it.kind].s[1] < BODY_CLEARANCE;      // (w20: a step of a square no higher than a kerb: one rolls over it (next test); it may border a way, as at the Place Liliane-Bergier, not lie on it)
    for (const pts of outline(it)) for (const [x, z] of pts) {
      const room = it.kind === 'hydrantRail' ? 0.65 : low ? 0 : 0.25;      // (w20: the rail round the hydrant in the Rue Caroline stands in the middle of the pavement, some 0.7 m free on both sides: photo 2024)
      for (const [ax, az, bx, bz, half, id] of ways) {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < (it.kind === 'hydrantRail' ? room : half + room)) bad.push(`${it.kind} ${it.x},${it.z} on way ${id}`);
      }
      if (close.some((t) => Math.hypot(t[0] - x, t[1] - z) < 0.2)) bad.push(`${it.kind} ${it.x},${it.z} in a tree`);
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('one hits a sculpture and rides over a chess board', async () => {
  const heightfield = await Heightfield.load(), world = new CollisionWorld(heightfield);
  const counts = await registerColliders(world, { assets, heightfield });
  assert.ok(counts.park > 250);
  const horse = data.park.find((p) => p.kind === 'generalOnHorse'), y = heightfield.getHeight(horse.x, horse.z);
  assert.ok(world.insideSolid(horse.x, horse.z, y), 'the plinth is solid');
  const chess = data.park.find((p) => p.kind === 'chessBoard' && Math.hypot(p.x + 610, p.z - 863) < 2);
  assert.ok(!world.insideSolid(chess.x, chess.z, heightfield.getHeight(chess.x, chess.z)), 'the board is not');
  const steps = data.park.filter((p) => p.kind === 'seatWall' && Math.hypot(p.x + 832, p.z + 1385) < 24);
  assert.ok(steps.length > 55 && steps.every((p) => p.sy * PARK.seatWall.s[1] < BODY_CLEARANCE), 'the steps of the Place Liliane-Bergier');
  for (const x of [-834.5, -831, -828]) for (let z = -1372.5; z > -1394.5; z -= 0.25) assert.ok(!world.collide(x, z, 0.45, heightfield.getHeight(x, z)).hit, `one rides up over them: stopped at ${x}, ${z}`);
});

test('models: true size, light enough, no face missing', () => {
  let near = 0, others = 0;
  for (const [name, m] of Object.entries(PARK)) {
    assert.ok(PARK_MODELS[name], name);
    const hi = buildModel(name, true), lo = buildModel(name, false);
    hi.computeBoundingBox();
    const s = hi.boundingBox.getSize(new THREE.Vector3()), n = hi.attributes.position.count / 3;
    assert.ok(Math.abs(s.x - m.s[0]) < 0.25 * m.s[0] + 0.35 && Math.abs(hi.boundingBox.max.y - m.s[1]) < 0.2 * m.s[1] + 0.2, `${name} ${s.x.toFixed(2)} x ${hi.boundingBox.max.y.toFixed(2)}`);
    assert.ok(n < 5500 && lo.attributes.position.count / 3 <= n, `${name}: ${n} triangles`);
    assert.ok(hi.attributes.position.array.every(Number.isFinite), name);
    for (let p = hi.attributes.position.array, i = 0; i < p.length; i += 9) {                        // (w20: no underside that lies in the ground)
      const ny = (p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]);
      assert.ok(ny > -1e-4 || Math.max(p[i + 1], p[i + 4], p[i + 7]) > 0.02 || Math.abs(p[i + 1] - p[i + 4]) + Math.abs(p[i + 1] - p[i + 7]) > 0.001, `${name}: a face nobody sees`);
    }
    if (STATUES[name]) near += n; else if (!SPORT[name] && !GATES[name] && !TUNNEL[name]) others += n;      // (nets, hoops and goals have their own limit: sport.test.js; gates: park-gate.test.js; the Place du Tunnel: place-tunnel.test.js)
  }
  // (the works of art have a limit of their own, those of the task: 45,000 near; what is left of the 75,000 all models shared before is 58,500)
  assert.ok(near < 45000, `${near} triangles for the works of art`);
  assert.ok(others < 58500, `${others} triangles for all other models`);
  // the wind arc was once drawn inside out: its steel must enclose a positive volume
  const parts = [], k = { hi: true, add: (g) => parts.push(g) };
  for (const f of ['cyl', 'box', 'ball', 'tube', 'bar', 'lathe', 'disc', 'plate']) k[f] = () => {};
  for (const name of ['windArc', 'steelStar', 'mosaicSnake']) {
    parts.length = 0;
    PARK_MODELS[name](k);
    let v = 0;
    const [a, b, c] = [0, 1, 2].map(() => new THREE.Vector3());
    for (const g of parts.filter((q) => q.type === 'BufferGeometry')) for (let i = 0, p = g.attributes.position; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); v += a.dot(b.cross(c)) / 6; }
    assert.ok(v > 0, `${name} inside out`);
  }
});

test('a thing turned by its heading: right hand and back', () => {
  const [x, z] = parkPoint({ x: 0, z: 0, heading: Math.PI / 2, sx: 1, sz: 1 }, 1, 0); // facing east, the right hand points south
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(z - 1) < 1e-9);
});

test('the Olympic countdown clock in Ouchy counts for real (report 65)', () => {
  const now = Date.UTC(2026, 11, 25, 15, 59, 39), la = nextGames(GAMES.summer, now), alps = nextGames(GAMES.winter, now);
  assert.deepEqual([la.name.join(''), ...timeLeft(la.at, now)], ['LA28', 567, 8, 0, 21]);
  assert.deepEqual([alps.name.at(-1), ...timeLeft(alps.at, now)], ['2030', 1134, 3, 0, 21]);
  assert.equal(nextGames(GAMES.summer, la.at + 1000).name[1], '2032', 'after the ceremony the next Games');
  assert.deepEqual(timeLeft(la.at, la.at + 5000), [0, 0, 0, 0]);
  assert.deepEqual(bars(7, 2), [0, 0b0000111], 'no nought in front');
  assert.deepEqual(bars(12345, 4), bars(9999, 4));
  // every letter, figure and digit lies on a block, on both sides; the digits on the tall one
  const cells = Array.from({ length: 7 }, () => [0, 0, 1, 1]), { carved, digits } = layout(cells, [[0, 0, 1, 1], [0, 0, 1, 1]]);
  assert.deepEqual([carved.length, digits.length], [16, 8]);
  const inside = ([side, u, y, w, h], [x, foot, tall]) => { const x0 = side > 0 ? u : -u - w; return x0 > x - 1e-6 && x0 + w < x + CLOCK.L + 1e-6 && y > foot - 1e-6 && y + h < foot + tall + 1e-6; };
  for (const q of carved) assert.ok(BLOCKS.some((b) => inside(q, b)));
  for (const q of digits) assert.ok(inside(q, BLOCKS[6]) && BLOCKS[6][2] === 2 * CLOCK.ROW);
});

// [x, z, reach m, ground round it]: the laser takes steps and basins for ground; the asphalt rose to them in a hump of 0.3 to 0.6 m
const FEET = [[-560.8, 820.1, 2.4, 374.75], [111, -1067.6, 1.5, 532.35], [-49.5, -968.3, 1.4, 508.85], [-555.8, -675, 1.5, 491.13], [-491.2, -807.4, 3, 479.53]];
test('monuments stand on their square, not on a hump (report 65)', async () => {
  const hf = await Heightfield.load(), bad = [];
  for (const [x, z, r, y] of FEET) for (let a = 0; a < 12; a++) { const h = hf.getHeight(x + r * Math.cos(a / 1.9), z + r * Math.sin(a / 1.9)); if (Math.abs(h - y) > 0.25) bad.push(`(${x}, ${z}): ${(h - y).toFixed(2)} m`); }
  assert.deepEqual(bad, []);
});
