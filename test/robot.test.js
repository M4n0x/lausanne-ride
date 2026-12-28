// Robot cyclist: graph, controller and detector on synthetic worlds. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/collision.js';
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { buildGraph, dijkstra, routeFromEdges, densify, aside, wayRoute } from '../src/robot/graph.js';
import { createFollower } from '../src/robot/controller.js';
import { createCoveragePlanner, clearNearestNode } from '../src/robot/planners.js';
import { runMission } from '../src/robot/mission.js';
import { clusterProblems, markKnown, ownerFor } from '../src/robot/problems.js';
import { createRng } from '../src/robot/rng.js';

const BOUNDS = { xMin: -500, xMax: 500, zMin: -500, zMax: 500 };
const hfOf = (fn) => ({ getHeight: fn, lakeLevel: 372.13 });
const way = (id, nodes, pts, extra = {}) => ({ id, name: `w${id}`, kind: 'residential', width: 6, bridge: false, tunnel: false, layer: 0, steps: false, oneway: false, nodes, pts, ...extra });

// An L-shaped street (1 → 2 → 3), a footway branching off at node 2 to node 4, and an isolated path.
const ROADS = {
  version: 1,
  ways: [
    way(10, [1, 2], [0, 0, 0, -120]),
    way(11, [2, 3], [0, -120, 100, -120]),
    way(12, [2, 4], [0, -120, -60, -150], { kind: 'footway', width: 2 }),
    way(13, [7, 8], [200, 100, 260, 100], { kind: 'path', width: 2 }),
    way(14, [20, 21], [0, 0, 1, 1], { kind: 'elevator' }),
    way(15, [22, 23], [300, 300, 320, 300], { tunnel: true }),
  ],
};

function flatWorld(h = 400) {
  const hf = hfOf(() => h);
  return { hf, world: new CollisionWorld(hf) };
}

test('graph: ways become pieces, shared nodes become junctions, skipped kinds stay out', () => {
  const { hf, world } = flatWorld();
  const g = buildGraph(ROADS, { heightfield: hf, world, bounds: BOUNDS });
  assert.equal(g.ways.length, 4, 'elevator + tunnel skipped');
  assert.equal(g.skipped.kind, 1);
  assert.equal(g.skipped.tunnel, 1);
  const j = g.ways[0].nodes[1];
  assert.equal(g.ways[1].nodes[0], j, 'node 2 shared');
  assert.equal(new Set(g.nodes[j].adj.map((e) => e.to)).size, 3, 'junction has 3 neighbours');
  assert.ok(g.comps >= 2, 'isolated path is its own component');
  const nw = g.nearestWay(50, -118);
  assert.equal(g.ways[nw.way].id, 11);
  assert.ok(Math.abs(nw.dist - 2) < 1e-6);
  // shortest path 1 → 3 follows the L
  const src = g.ways[0].nodes[0], dst = g.ways[1].nodes[1];
  const res = dijkstra(g, src, (u) => u === dst);
  assert.ok(res && res.edges.length === 2);
  const r = densify(routeFromEdges(g, src, res.edges), 2);
  assert.ok(Math.abs(r[r.length - 1].s - 220) < 1e-6, `length ${r[r.length - 1].s}`);
  assert.ok(r.every((p, i) => i === 0 || p.way >= 0), 'every point knows its way');
});

test('controller: follows an L-shaped route on flat ground, tight lateral error, reaches the end', () => {
  const { hf, world } = flatWorld();
  const g = buildGraph(ROADS, { heightfield: hf, world, bounds: BOUNDS });
  const route = densify([...wayRoute(g, 0, 1), ...wayRoute(g, 1, 1).slice(1)], 2);
  const st = createBikeState({ x: 0, z: 0, heading: 0 }, world);
  const f = createFollower(route);
  let maxLat = 0, t = 0, vmax = 0;
  while (!f.done && t < 120) {
    const input = f.update(st, STEP);
    stepBike(st, input, STEP, world);
    t += STEP;
    if (t > 2) maxLat = Math.max(maxLat, f.lateral);
    vmax = Math.max(vmax, st.speed);
  }
  assert.ok(f.done, `finished (t=${t.toFixed(1)} at ${st.x.toFixed(1)},${st.z.toFixed(1)})`);
  assert.ok(t < 45, `took ${t.toFixed(1)} s for 220 m`);
  assert.ok(maxLat < 2.5, `max lateral error ${maxLat.toFixed(2)} m`);
  assert.ok(vmax > 7, `cruises (${(vmax * 3.6).toFixed(0)} km/h)`);
  assert.ok(Math.hypot(st.x - 100, st.z + 120) < 4, 'at the end of the L');
});

test('controller: e-assist only on climbs over 6 %', () => {
  const up = (s) => hfOf((x, z) => 1000 + s * -z);
  for (const [grade, want] of [[0.03, false], [0.1, true]]) {
    const hf = up(grade);
    const world = new CollisionWorld(hf);
    const route = densify([{ x: 0, z: 0, y: NaN, way: -1 }, { x: 0, z: -200, y: NaN, way: -1 }], 2);
    const st = createBikeState({ x: 0, z: 0, heading: 0 }, world);
    const f = createFollower(route);
    let boosted = 0, n = 0;
    for (let i = 0; i < 120 * 10; i++) { const inp = f.update(st, STEP); stepBike(st, inp, STEP, world); if (inp.throttle > 0) { n++; if (inp.boost) boosted++; } }
    assert.equal(boosted > n / 2, want, `grade ${grade}: boosted ${boosted}/${n}`);
  }
});

test('coverage + detector: a wall across a street is found, located on the way and owned by props', () => {
  const { hf, world } = flatWorld();
  world.addWall(-5, -60, 5, -60, { yMin: 399, yMax: 401.5, kind: 'wall', id: 'fence' });
  const g = buildGraph(ROADS, { heightfield: hf, world, bounds: BOUNDS });
  const planner = createCoveragePlanner(g, { world, bothDirs: true });
  const problems = [];
  const r = runMission({ world, heightfield: hf, graph: g, planner, run: 'roads', onProblem: (p) => problems.push(p), start: { x: 0, z: -5, heading: 0 } });
  assert.equal(planner.remaining(), 0, 'all ways attempted');
  const cov = planner.coverage();
  assert.ok(cov.pct > 99, `coverage ${cov.pct}`);
  const wall = problems.filter((p) => p.cat === 'wall-on-way');
  assert.ok(wall.length >= 2, `wall found from both sides (${wall.length})`);
  for (const p of wall) {
    assert.equal(p.blocker.kind, 'wall');
    assert.equal(p.owner, 'props');
    assert.equal(p.way.id, 10);
    assert.ok(Math.abs(p.z + 60) < 2.5, `near the wall (z=${p.z})`);
    assert.ok(p.speedHist.length > 0);
  }
  assert.ok(wall.some((p) => p.hard), 'still blocked after backing up → hard');
  assert.ok(r.rider.stats.skips >= 2, 'hopped past it');
  const clusters = clusterProblems(problems);
  assert.equal(clusters[0].cat, 'wall-on-way');
  assert.ok(clusters[0].routes >= 2, `blocks ${clusters[0].routes} routes`);
  assert.ok(!problems.some((p) => p.cat === 'stuck' || p.cat === 'fall-through'), JSON.stringify(problems.filter((p) => p.cat !== 'wall-on-way').map((p) => [p.cat, p.x, p.z])));
});

test('detector: a 1 m terrain step along a way is a ledge owned by terrain', () => {
  const hf = hfOf((x, z) => (z < -60 ? 401 : 400));
  const world = new CollisionWorld(hf);
  const roads = { version: 1, ways: [way(30, [1, 2], [0, 0, 0, -120])] };
  const g = buildGraph(roads, { heightfield: hf, world, bounds: BOUNDS });
  const planner = createCoveragePlanner(g, { world, bothDirs: true });
  const problems = [];
  runMission({ world, heightfield: hf, graph: g, planner, run: 'roads', onProblem: (p) => problems.push(p), start: { x: 0, z: -2, heading: 0 } });
  const up = problems.find((p) => p.cat === 'ledge' && p.blocker.type === 'step');
  assert.ok(up, JSON.stringify(problems.map((p) => [p.cat, p.blocker])));
  assert.ok(up.blocker.height > 0.9 && up.blocker.height < 1.1, `step ${up.blocker.height}`);
  assert.equal(up.owner, 'terrain');
  assert.ok(Math.abs(up.blocker.z + 60) < 1, `located at the step (${up.blocker.z})`);
});

test('problems: owners, clustering radius, determinism of the rng', () => {
  assert.equal(ownerFor({ cat: 'wall-on-way', blocker: { type: 'collider', kind: 'building' } }), 'buildings');
  assert.equal(ownerFor({ cat: 'wall-on-way', blocker: { type: 'collider', kind: 'wall', id: 'outline/1/pier' } }), 'bridges');
  assert.equal(ownerFor({ cat: 'wall-on-way', blocker: { type: 'collider', kind: 'tree' } }), 'trees');
  assert.equal(ownerFor({ cat: 'ledge', blocker: { type: 'step', deck: true } }), 'bridges');
  assert.equal(ownerFor({ cat: 'unclimbable', way: { kind: 'steps' }, blocker: { type: 'slope' } }), 'physics');
  const base = { cat: 'ledge', y: 400, heading: 0, run: 'roads', onWay: true, hard: true, owner: 'terrain', blocker: { type: 'step', height: 1 } };
  const cl = clusterProblems([{ ...base, x: 0, z: 0, route: 1 }, { ...base, x: 3, z: 0, route: 2 }, { ...base, x: 20, z: 0, route: 3 }]);
  assert.equal(cl.length, 2);
  assert.equal(cl[0].routes, 2);
  const a = createRng(7), b = createRng(7);
  for (let i = 0; i < 5; i++) assert.equal(a.next(), b.next());
});

test('graph: exclude list removes ways by OSM id and counts them', () => {
  const { hf, world } = flatWorld();
  const g = buildGraph(ROADS, { heightfield: hf, world, bounds: BOUNDS, excludeWays: [12, 999] });
  assert.equal(g.skipped.excluded, 1);
  assert.deepEqual(g.excludedIds, [12]);
  assert.ok(!g.ways.some((w) => w.id === 12));
});

test('coverage planner: a failing target is retried once, then given up; the next route escapes by teleport', () => {
  const { hf, world } = flatWorld();
  const g = buildGraph(ROADS, { heightfield: hf, world, bounds: BOUNDS });
  const planner = createCoveragePlanner(g, { world, bothDirs: false, maxAttempts: 2, targetBudget: 1000 });
  const trapped = { x: -55, z: -147, y: 400, time: 0 }; // where the bike got stuck
  const bad = planner.next({ x: 0, z: -2, y: 400, time: 0 }).task; // pretend this target always fails
  let p = { task: bad }, failed = 0;
  const planned = new Map();
  planner.result(p, 'failed', 30, trapped); failed++;
  planned.set(bad, 1);
  while ((p = planner.next(trapped))) {
    if (failed) assert.ok(p.meta.escape && p.teleport, 'route after a failure teleports out of the trap');
    planned.set(p.task, (planned.get(p.task) || 0) + 1);
    if (p.task === bad) { planner.result(p, 'failed', 30, trapped); failed = 1; } else { planner.result(p, 'done', 5, trapped); failed = 0; }
  }
  assert.equal(planned.get(bad), 2, 'failed target tried twice');
  assert.equal(planner.gaveUp.length, 1, 'then given up');
  assert.equal(planned.size, planner.total, 'every target planned');
  assert.ok([...planned].every(([t, n]) => t === bad || n === 1));
});

test('controller: where the route turns back it turns the bike on the spot, and stays on a narrow path', () => {
  const { world } = flatWorld();
  const pt = (z, way = 0) => ({ x: 0, z, y: 400, way, seg: 0, dir: 1, area: -1 });
  // 40 m up a path, then straight back; and the same as two routes, the second not known while riding the first
  const there = densify([pt(0), pt(-40)], 2), back = densify([pt(-40), pt(0)], 2);
  const both = densify([pt(0), pt(-40), pt(0)], 2);
  for (const legs of [[both], [there, back]]) {
    const s = createBikeState({ x: 0, z: 0, heading: 0 }, world);
    let off = 0, past = 0, t = 0;
    for (const leg of legs) {
      const f = createFollower(leg);
      while (!f.done && t < 60) {
        stepBike(s, f.update(s, STEP), STEP, world); t += STEP;
        off = Math.max(off, Math.abs(s.x)); past = Math.max(past, -40 - s.z);
      }
    }
    assert.ok(t < 60, `${legs.length} legs: arrives`);
    assert.ok(off < 1, `${legs.length} legs: ${off.toFixed(2)} m to the side`);
    assert.ok(past < 1.5, `${legs.length} legs: ${past.toFixed(2)} m past the end`);
  }
});

test('graph: a stair into a station starts on its floor, not on the street over it (w19)', () => {
  const { hf, world } = flatWorld();
  world.addTunnel([{ x: 0, z: 0.6, y: 400, top: 409 }, { x: 0, z: -8, y: 395, top: 404 }], 3, { id: 'metro:stair', walls: false });
  world.addTunnel([{ x: 30, z: 5, y: 395, top: 399 }, { x: 30, z: -15, y: 395, top: 399 }], 7, { id: 'walls:tunnel', walls: false });
  const steps = { kind: 'steps', steps: true, width: 2 };
  const g = buildGraph({ version: 1, ways: [way(40, [1, 2], [0, 2, 0, -8.8], steps), way(41, [3, 4], [30, 0, 30, -10], steps)] }, { heightfield: hf, world, bounds: BOUNDS });
  const y = (w, k) => g.nodeY(g.ways[w].nodes[k]);
  assert.equal(y(0, 0), 400);
  assert.ok(Math.abs(y(0, 1) - 395) < 0.3, `the lower end: ${y(0, 1)}`);
  assert.equal(y(1, 1), 400, 'a stair over a road tunnel stays on the ground');
});

test('graph: no way across a square so close to a corner that a bike does not fit (w19)', () => {
  const { hf, world } = flatWorld();
  world.addPolygon([[20, 0.3], [30, 0.3], [30, 12], [20, 12]], { yMin: 399, yMax: 410, kind: 'building', id: 'house' });
  const square = way(50, [1, 2, 3, 4, 1], [0, 0, 50, 0, 50, -40, 0, -40, 0, 0], { kind: 'pedestrian', area: true });
  const ways = [square, way(51, [1, 11], [0, 0, -20, 0]), way(52, [2, 12], [50, 0, 70, 0]), way(53, [3, 13], [50, -40, 70, -40]), way(54, [4, 14], [0, -40, -20, -40])];
  const g = buildGraph({ version: 1, ways }, { heightfield: hf, world, bounds: BOUNDS });
  const n = (w) => g.ways[w].nodes[0], across = (a, b) => g.nodes[a].adj.some((e) => e.to === b);
  assert.ok(!across(n(0), n(1)), 'along the house');
  assert.ok(across(n(0), n(2)) && across(n(2), n(3)), 'the others stay');
});

test('planners: a street at the foot of a terrace wall is no start for a bike on the terrace (w19)', () => {
  const hf = hfOf((x) => (x < -4 ? 403.5 : 400)), world = new CollisionWorld(hf);
  world.addWall(-4, -200, -4, 50, { yMin: 399.6, yMax: 403.3, kind: 'wall', id: 'walls:osm' });
  const g = buildGraph({ version: 1, ways: [way(60, [1, 2], [0, 0, 0, -120]), way(61, [3, 4], [-30, 0, -30, -120])] }, { heightfield: hf, world, bounds: BOUNDS });
  assert.equal(g.nodes[clearNearestNode(g, world, -12, 0, 403.5)].x, -30);
  assert.equal(g.nodes[clearNearestNode(g, world, -2, 0, 400)].x, 0);
});

test('controller: on steps it turns on the landing and touches neither side (w19)', () => {
  const { hf, world } = flatWorld();
  // a flight 1.8 m wide that turns by 90 degrees on a landing: walls 0.9 m on either side of its line
  const pts = [0, 0, 0, -8, 9, -8], h = 0.9, o = { yMin: 399, yMax: 402, kind: 'wall', id: 'side' };
  for (const [ax, az, bx, bz] of [[-h, 1, -h, -8 - h], [-h, -8 - h, 10, -8 - h], [h, 1, h, -8 + h], [h, -8 + h, 10, -8 + h]]) world.addWall(ax, az, bx, bz, o);
  const g = buildGraph({ version: 1, ways: [way(30, [30, 31], pts, { kind: 'steps', steps: true, width: 1.8 })] }, { heightfield: hf, world, bounds: BOUNDS });
  for (const dir of [1, -1]) {
    const f = createFollower(densify(wayRoute(g, 0, dir), 2), { isSteps: (w) => g.ways[w]?.steps });
    const s = createBikeState(dir > 0 ? { x: 0, z: 0, heading: 0 } : { x: 9, z: -8, heading: -Math.PI / 2 }, world);
    let t = 0;
    while (!f.done && t < 30) { stepBike(s, f.update(s, STEP), STEP, world); t += STEP; }
    assert.ok(f.done, `it gets round the corner (direction ${dir}), stands at ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
    assert.equal(s.hits, 0, `and touches nothing (direction ${dir})`);
  }
});

test('problems: a stop at a known wall across a way is no work, one on another way or further on is (w19)', () => {
  const p = (x, way, cat = 'wall-on-way') => ({ cat, x, z: 0, y: 400, heading: 0, run: 'roads', route: `r${x}`, onWay: true, hard: true, way: { id: way, kind: 'service' }, blocker: { type: 'collider', kind: 'wall', id: 'w', x, z: 0 } });
  const c = markKnown(clusterProblems([p(0, 1), p(20, 1), p(40, 2), p(60, 1, 'water')]), [{ at: [1, 0], way: 1, why: 'wall' }, { at: [40, 0], way: 1, why: 'wall' }, { at: [60, 0], way: 1, why: 'wall' }]);
  assert.deepEqual(c.filter((q) => q.known).map((q) => q.x), [0]);
  assert.deepEqual(c.filter((q) => q.actionable).map((q) => q.x).sort((a, b) => a - b), [20, 40, 60]);
});

test('graph: a route keeps off the cars parked beside it, and to the middle between two (w20)', () => {
  const world = new CollisionWorld(), car = (x, z) => world.addPolygon([x - 2, z - 0.9, x + 2, z - 0.9, x + 2, z + 0.9, x - 2, z + 0.9], { id: 'car', kind: 'prop' });
  const route = densify([{ x: 0, z: 0 }, { x: 100, z: 0 }], 1);
  assert.equal(aside(route, world), route, 'nothing parked: the same route');
  car(20, 1.4); car(60, 2); car(60, -1.8); car(90, -6);
  const r = aside(route, world), at = (x) => r.reduce((b, p) => (Math.abs(p.x - x) < Math.abs(b.x - x) ? p : b)).z;
  assert.equal(r.length, route.length);
  assert.ok(at(20) < 0.5 - 0.95 + 0.02 && at(20) > -0.6, `0.95 m from its side: ${at(20)}`);
  assert.ok(Math.abs(at(60) - 0.1) < 0.06, `between two 2 m apart: ${at(60)}`);
  assert.ok(Math.abs(at(40)) < 0.05 && Math.abs(at(90)) < 0.05 && at(0) === 0 && at(100) === 0, 'as before elsewhere');
  for (let i = 1; i < r.length; i++) assert.ok(Math.abs(r[i].z - r[i - 1].z) < 0.4, `${r[i].x}: ${r[i].z - r[i - 1].z}`);
});
