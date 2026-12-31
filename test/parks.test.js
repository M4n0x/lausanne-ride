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
import { FOUNTAINS } from '../src/world/props/fountains.js';
import { GARDEN } from '../src/world/props/casino-garden.js';
import { SQUARE, SQUARE_THINGS } from '../src/world/props/museum-square.js';
import { buildModel } from '../src/world/props/geometry.js';
import { sectionOf } from '../src/world/roads/edges.js';
import { BLOCKS, CLOCK, GAMES, bars, layout, nextGames, timeLeft } from '../src/world/props/countdown.js';
import { loadWorld } from '../src/robot/load-world.js';

const data = parseProps(await assets.loadJSON(PROPS_FILE));
const roads = await assets.loadJSON('roads/roads.json'), { world, heightfield: hfw } = await loadWorld();
const treesFile = await assets.loadBinary(TREES_FILE), stems = () => parseTrees(treesFile).map((t) => [t.x, t.z]);
// the small things of the street have a test of their own (street-objects.test.js); the boards and book boxes the map has besides are held to the same 2 m here
const inParks = data.park.filter((p) => !STREET_MODELS[p.kind]);
// (statues.json takes the place of what parks.json has under the same id)
const load = (f) => JSON.parse(fs.readFileSync(new URL(`../pipeline/props/${f}.json`, import.meta.url))), works = load('statues'), ownId = new Set(works.map((w) => w.id).filter(Boolean));
const measured = ['parks', 'theatre', 'quay', 'places', 'gates', 'tunnel'].flatMap(load).concat(load('sport').things, load('fountains').things, SQUARE_THINGS).filter((o) => !ownId.has(o.id) && !STREET_MODELS[o.k]).concat(works)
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

test('every thing says what stands in the way: a list of solids, empty where one rides over it (without one the build of the props stops, and so does the game)', () => {
  assert.deepEqual(Object.keys(PARK).filter((k) => !Array.isArray(PARK[k].c)), []);
});

test('nothing stands more than 2 m from where it was measured', () => {
  for (const p of inParks) {
    if (p.kind === 'drinkTap') continue;      // (most of the drinking taps come from the map: next lines, test/fountains.test.js)
    const d = Math.min(...measured.filter((m) => m.k === p.kind).map((m) => Math.hypot(m.x - p.x, m.z - p.z)));
    assert.ok(d < 2.05, `${p.kind} at ${p.x}, ${p.z}: ${d.toFixed(2)} m off`);
  }
  for (const m of measured.filter((q) => q.k === 'drinkTap')) assert.ok(inParks.some((p) => p.kind === m.k && Math.hypot(m.x - p.x, m.z - p.z) < 2.05), `the tap measured at ${m.x}, ${m.z}`);
});

test('the painted terrace beside the stairs to the Place de l\'Europe: twelve round seats, five tubs with their funnel of plants, no tree of the old map (w19, report 21)', async () => {
  const hf = await Heightfield.load(), here = data.park.filter((p) => p.x > -292 && p.x < -267 && p.z > -799 && p.z < -770);
  const seats = here.filter((p) => p.kind === 'roundSeat'), tubs = here.filter((p) => p.kind === 'corolla');
  assert.equal(seats.length, 12); assert.equal(tubs.length, 5);
  for (const p of here) { const y = hf.getHeight(p.x, p.z); assert.ok(y > 485 && y < 487.4, `${p.kind} at (${p.x}, ${p.z}) stands at ${y.toFixed(2)}`); }
  const trees = stems().filter(([x, z]) => here.some((p) => Math.hypot(p.x - x, p.z - z) < 1.5));
  assert.deepEqual(trees, []);
});

// (w20: the gate of a 30 zone and a block of washed concrete narrow a street on purpose. They may stand on the roadway: 3 m of it stay free on one side. On a pavement, or right before its kerb:
//  0.65 m of the pavement stay free on one side, measured between kerb and house, not from the line somebody drew for it; on other paths 0.65 m from the middle. The laser of 2025 has them there)
// (and what belongs to a bay for charging: its posts stand on islands between the bays or right behind the kerb, street photos of 2024)
// (w28: and the columns over buried containers, which stand on the pavement: aerial photo of 2023, laser of 2025)
const NARROWS = /^(zoneGate|washBlock|gateBlock|bandPost|evPost|evCabinet|evBoard|wastePost|wasteBell)/;
const POLE = 'signPole';      // (its post is 6 cm thick: it may stand on the edge of a path, as on the one at the Avenue de Beaumont, 0.83 m from its middle: laser 2025)
/** m of roadway free beside a thing with these outlines, on the wider side of it; Infinity where it stands beyond a kerb or beyond the end of the way. */
function freeBeside(w, outlines) {
  const E = sectionOf(w), P = outlines.flat(); let best = null;
  for (let i = 0, s = 0; i + 3 < w.pts.length; i += 2) {
    const [ax, az, bx, bz] = w.pts.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L, mx = P[0][0] - ax, mz = P[0][1] - az;
    const t = Math.max(0, Math.min(L, mx * tx + mz * tz)), d = Math.hypot(mx - tx * t, mz - tz * t);
    if (!best || d < best.d) { const lat = P.map(([x, z]) => (z - az) * tx - (x - ax) * tz), l = -E.kerb(s + t, -1), r = E.kerb(s + t, 1), a = Math.min(...lat), b = Math.max(...lat);
      best = { d, free: a > r || b < l || (i === 0 && mx * tx + mz * tz < -0.5) || (i + 5 > w.pts.length && mx * tx + mz * tz > L + 0.5) ? Infinity : Math.max(r - b, a - l) }; }
    s += L;
  }
  return best.free;
}
/** Where it stands on the pavement of `w` or right before the kerb: m of pavement free beside it on the wider side, and its outermost point with the direction away from the street. null elsewhere. */
function onPavement(w, outlines) {
  const E = sectionOf(w), P = outlines.flat(); let best = null;
  for (let i = 0, s = 0; i + 3 < w.pts.length; i += 2) {
    const [ax, az, bx, bz] = w.pts.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L, t = Math.max(0, Math.min(L, (P[0][0] - ax) * tx + (P[0][1] - az) * tz)), d = Math.hypot(P[0][0] - ax - tx * t, P[0][1] - az - tz * t);
    if (!best || d < best.d) { const lat = P.map(([x, z]) => (z - az) * tx - (x - ax) * tz), side = lat[0] > 0 ? 1 : -1, k = E.kerb(s + t, side), p = E.pavement(s + t, side), off = lat.map((v) => v * side), a = Math.min(...off), b = Math.max(...off);
      best = { d, on: p < 0.3 || b < k - 0.1 || a > k + p ? null : { free: Math.min(p, Math.max(a - k, k + p - b)), at: P[off.indexOf(b)], n: [-tz * side, tx * side] } }; }
    s += L;
  }
  return best.on;
}
/** m of level ground without an obstacle from there on, away from the street (the pavement may be wider than the survey has it, or a square lies behind it) */
function levelBeyond({ at: [x, z], n: [nx, nz] }) {
  const y = hfw.getHeight(x, z), h = world.raycast(x + 0.05 * nx, z + 0.05 * nz, nx, nz, 3, y + 1); let o = 0;
  while (o < (h ? h.dist + 0.05 : 3) && Math.abs(hfw.getHeight(x + nx * o, z + nz * o) - y) < 0.25) o += 0.05;
  return o;
}
test('a gate on a pavement leaves room to pass between kerb and house (onPavement)', () => {
  const w = { width: 6, pts: [0, 0, 0, -20], e: [0, 300, 300, 0, 200, 200, 300, 300, 0, 200] }, at = (x) => onPavement(w, [[[x - 0.3, -10], [x + 0.3, -10]]]);      // (kerb at 3 m, 2 m of pavement on the right)
  for (const [x, f] of [[3.3, 1.4], [4, 0.7], [4.7, 1.4]]) assert.ok(Math.abs(at(x).free - f) < 1e-9, `${x}: ${at(x).free}`);
  assert.equal(at(2.65).free, 2, 'right before the kerb: the whole pavement'); assert.equal(at(2), null, 'on the roadway'); assert.equal(at(-3.3), null, 'no pavement on the left');
  assert.deepEqual([at(4).at[0].toFixed(1), at(4).n[0]], ['4.3', 1]);
});
test('a gate leaves the width of a car beside it (freeBeside)', () => {
  const w = { width: 6, pts: [0, 0, 0, -20] }, at = (x) => freeBeside(w, [[[x - 0.3, -10], [x + 0.3, -10]]]);      // (north: right is +x)
  assert.ok(Math.abs(at(0) - 2.7) < 1e-9 && Math.abs(at(1) - 3.7) < 1e-9 && Math.abs(at(-1.5) - 4.2) < 1e-9 && at(4) === Infinity);
  assert.equal(freeBeside(w, [[[0, -26], [0.5, -26]]]), Infinity, 'beyond the end of the street');
});

test('nothing solid within 1 m of the middle of a way, or in a tree trunk', () => {
  const bad = [];
  const trunks = stems(), byId = new Map(roads.ways.map((w) => [w.id, w]));
  // (CLOSED_WAYS: a yard behind a shut gate and the two metres of path that end at it; the gate stands on those by its nature: w19, report 80)
  const segs = roads.ways.filter((w) => !w.tunnel && !w.bridge && !w.area && !w.indoor && !CLOSED_WAYS.has(w.id)).flatMap((w) => Array.from({ length: w.pts.length / 2 - 1 }, (_, i) => [...w.pts.slice(2 * i, 2 * i + 4), Math.min(w.width / 2, 1), w.id]));
  for (const it of data.park.filter((p) => p.kind !== 'longBench')) { // (that one closes the end of a street, before its stairs: laser 2025)
    const R = 12, ways = segs.filter((s) => Math.min(s[0], s[2]) < it.x + R && Math.max(s[0], s[2]) > it.x - R && Math.min(s[1], s[3]) < it.z + R && Math.max(s[1], s[3]) > it.z - R);
    const close = trunks.filter((t) => Math.hypot(t[0] - it.x, t[1] - it.z) < R);
    const low = it.sy * PARK[it.kind].s[1] < BODY_CLEARANCE;      // (w20: a step of a square no higher than a kerb: one rolls over it (next test); it may border a way, as at the Place Liliane-Bergier, not lie on it)
    const street = NARROWS.test(it.kind) ? new Set(ways.map((q) => q[5]).filter((id) => byId.get(id).e)) : new Set();
    for (const id of street) { const f = freeBeside(byId.get(id), outline(it)); if (f < 3) bad.push(`${it.kind} ${it.x},${it.z} leaves ${f.toFixed(1)} m of way ${id}`); }
    const walk = NARROWS.test(it.kind) ? roads.ways.filter((w) => w.e && w.pts.some((v, i) => i % 2 === 0 && Math.hypot(v - it.x, w.pts[i + 1] - it.z) < 60)).map((w) => [w.id, onPavement(w, outline(it))]).filter((q) => q[1]) : [];
    for (const [id, q] of walk) { const f = Math.max(q.free, levelBeyond(q)); if (f < 0.65) bad.push(`${it.kind} ${it.x},${it.z} leaves ${f.toFixed(2)} m on the pavement of way ${id}`); }
    for (const pts of outline(it)) for (const [x, z] of pts) {
      const tight = it.kind === 'hydrantRail' || it.kind === POLE || NARROWS.test(it.kind), room = tight ? 0.65 : low ? 0 : 0.25;      // (w20: the rail round the hydrant in the Rue Caroline stands in the middle of the pavement, some 0.7 m free on both sides: photo 2024)
      for (const [ax, az, bx, bz, half, id] of ways) {
        if (street.has(id) || (walk.length && byId.get(id).kind === 'footway')) continue;
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
        if (Math.hypot(x - ax - dx * t, z - az - dz * t) < (tight ? room : half + room)) bad.push(`${it.kind} ${it.x},${it.z} on way ${id}`);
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
    if (STATUES[name]) near += n; else if (!SPORT[name] && !GATES[name] && !TUNNEL[name] && !FOUNTAINS[name] && !GARDEN[name] && !SQUARE[name]) others += n;      // (nets, hoops and goals have their own limit: sport.test.js; gates: park-gate.test.js; the Place du Tunnel: place-tunnel.test.js; the fountains: fountains.test.js; the garden before the casino: casino-garden.test.js)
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
