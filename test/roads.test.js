// Roads layer: data contract (ARCHITECTURE §6), bridge decks in the collision world, budgets.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders } from '../src/world/roads/colliders.js';
import { buildRoads, decodeAreas, fitFootways, mouthField, offStreets, GROUPS, CURB_H, LV, PAINT_UP, stationChain, stairs, stoneThrough } from '../src/world/roads/build.js';
import { paintField } from '../src/world/roads/surface.js';
import { paintLine, paintZebra, ON_GROUND } from '../src/world/roads/markings.js';
import { bridgeLayout } from '../src/world/roads/bridges.js';
import { WALLS_FILE, parseWalls, unpackWalls } from '../src/world/walls/format.js';

const roads = await assets.loadJSON('roads/roads.json');
const hf = await Heightfield.load();

test('roads.json: schema', async () => {
  assert.equal(roads.version, 1);
  assert.ok(roads.ways.length > 3000, `ways: ${roads.ways.length}`);
  const own = new Set(Object.keys(JSON.parse(await readFile(new URL('../pipeline/heroes/colombes.json', import.meta.url))).ways).map(Number));
  const ids = new Set();
  for (const w of roads.ways) {
    assert.ok(Number.isInteger(w.id) && !ids.has(w.id), `id ${w.id}`);
    ids.add(w.id);
    assert.ok(typeof w.kind === 'string' && w.kind.length, `kind ${w.id}`);
    assert.ok(w.width > 0 && Number.isFinite(w.width), `width ${w.id}`);
    for (const k of ['bridge', 'tunnel', 'steps', 'oneway']) assert.equal(typeof w[k], 'boolean', `${k} ${w.id}`);
    assert.ok(Number.isInteger(w.layer), `layer ${w.id}`);
    assert.ok(w.name === null || typeof w.name === 'string');
    assert.ok(w.surface === null || typeof w.surface === 'string');
    assert.ok(Array.isArray(w.pts) && w.pts.length >= 4 && w.pts.length % 2 === 0, `pts ${w.id}`);
    assert.ok(w.pts.every(Number.isFinite), `finite pts ${w.id}`);
    assert.equal(w.nodes.length, w.pts.length / 2, `nodes ${w.id}`);
    assert.ok(w.nodes.every(Number.isInteger), `node ids ${w.id}`);
    // (bridge decks, through-tunnels on the grade between their portals, and the stairs of the Sentier des Colombes, over a floor of their own)
    if (w.bridge || (w.tunnel && w.ys) || own.has(w.id)) {
      assert.equal(w.ys.length, w.nodes.length, `ys ${w.id}`);
      assert.ok(w.ys.every(Number.isFinite));
    } else assert.equal(w.ys, undefined);
  }
  // all the expected classes are there, incl. footways/steps and flagged tunnels
  const kinds = new Set(roads.ways.map((w) => w.kind));
  for (const k of ['primary', 'secondary', 'tertiary', 'residential', 'footway', 'steps', 'pedestrian', 'service']) assert.ok(kinds.has(k), k);
  assert.ok(roads.ways.some((w) => w.tunnel));
  // shared node ids make a routing graph
  const deg = new Map();
  for (const w of roads.ways) for (const n of w.nodes) deg.set(n, (deg.get(n) || 0) + 1);
  assert.ok([...deg.values()].filter((d) => d > 1).length > 3000);
});

test('a junction is one place: no node id is used at two places (w19: two steps numbered their new points alike)', () => {
  const at = new Map(), apart = [];
  for (const w of roads.ways) {
    w.nodes.forEach((n, i) => {
      const x = w.pts[2 * i], z = w.pts[2 * i + 1], q = at.get(n);
      if (!q) at.set(n, [x, z, w.id]);
      else if (Math.hypot(x - q[0], z - q[1]) > 10) apart.push(`${n}: ways ${q[2]} and ${w.id}`);
    });
  }
  assert.equal(apart.length, 0, apart.slice(0, 5).join('; '));
});

function chainOf(name) {
  const ws = roads.ways.filter((w) => w.bridge && w.name === name);
  assert.ok(ws.length, `no bridge ways named ${name}`);
  // order end-to-end
  const ends = new Map();
  for (const w of ws) for (const n of [w.nodes[0], w.nodes.at(-1)]) ends.set(n, (ends.get(n) || 0) + 1);
  let cur = [...ends].find(([, c]) => c === 1)[0];
  const left = [...ws];
  const pts = [];
  while (left.length) {
    const i = left.findIndex((w) => w.nodes[0] === cur || w.nodes.at(-1) === cur);
    if (i < 0) break;
    const w = left.splice(i, 1)[0];
    let p = [];
    for (let k = 0; k < w.nodes.length; k++) p.push({ x: w.pts[2 * k], z: w.pts[2 * k + 1], y: w.ys[k], node: w.nodes[k] });
    if (w.nodes[0] !== cur) p = p.reverse();
    pts.push(...(pts.length ? p.slice(1) : p));
    cur = p.at(-1).node;
  }
  return pts;
}

function atLength(pts, t) {
  let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    if (s + l >= t) {
      const f = (t - s) / l;
      return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * f, z: pts[i].z + (pts[i + 1].z - pts[i].z) * f, y: pts[i].y + (pts[i + 1].y - pts[i].y) * f };
    }
    s += l;
  }
  return pts.at(-1);
}

const length = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);

test('Grand-Pont: deck high over the Flon, flush with the streets at both ends', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  const chain = chainOf('Rue du Grand-Pont');
  const L = length(chain);
  assert.ok(L > 100 && L < 160, `chain length ${L}`);
  const mid = atLength(chain, L / 2);
  const g = world.groundAt(mid.x, mid.z, Infinity);
  const terrain = hf.getHeight(mid.x, mid.z);
  assert.equal(g.kind, 'deck');
  assert.ok(g.y - terrain >= 8, `deck ${g.y.toFixed(2)} over terrain ${terrain.toFixed(2)}`);
  // under the bridge you are on the valley floor, not teleported onto the deck
  const under = world.groundAt(mid.x, mid.z, terrain + 0.1);
  assert.equal(under.kind, 'terrain');

  // both chain ends join the street network; the deck meets the street's ground there. The street
  // ground is sampled 3 m along the joining street (the 2 m DTM can put the valley cliff right on
  // the OSM end node — the pipeline then adds a short approach deck over it).
  for (const e of [chain[0], chain.at(-1)]) {
    const deck = world.groundAt(e.x, e.z, e.y + 0.2);
    assert.equal(deck.kind, 'deck', 'deck covers the chain end');
    const street = roads.ways.filter((w) => !w.bridge && w.nodes.includes(e.node))
      .sort((a, b) => b.width - a.width)[0];
    assert.ok(street, `a street joins node ${e.node}`);
    const k = street.nodes.indexOf(e.node);
    const k2 = k > 0 ? k - 1 : k + 1;
    const sx = street.pts[2 * k2], sz = street.pts[2 * k2 + 1];
    const d = Math.hypot(sx - e.x, sz - e.z);
    const px = e.x + ((sx - e.x) / d) * Math.min(3, d), pz = e.z + ((sz - e.z) / d) * Math.min(3, d);
    const streetY = hf.getHeight(px, pz);
    assert.ok(Math.abs(deck.y - streetY) < 0.6, `deck end ${deck.y.toFixed(2)} vs street ${streetY.toFixed(2)}`);
    // riding from the street onto the deck never drops more than a kerb
    for (let t = 0; t <= 1.0001; t += 0.1) {
      const x = px + (e.x - px) * t, z = pz + (e.z - pz) * t;
      const g = world.groundAt(x, z, deck.y + 0.2);
      assert.ok(Math.abs(g.y - deck.y) < 0.6, `approach t=${t.toFixed(1)}: ground ${g.y.toFixed(2)} vs deck ${deck.y.toFixed(2)}`);
    }
  }
});

test('bridge piers block riders underneath but not riders on top', async () => {
  const world = new CollisionWorld(hf);
  await registerColliders(world, { assets, heightfield: hf });
  const bridges = await assets.loadJSON('roads/bridges.json');
  const gp = bridges.structures.find((s) => s.name === 'Grand-Pont');
  // the renderer and the colliders share the real layout: round arches on 2 m piers (bridges.js)
  const lay = bridgeLayout(gp, stationChain(gp.stations), hf);
  assert.ok(lay && lay.spans.length >= 12, `Grand-Pont arches: ${lay?.spans.length}`);
  for (const sp of lay.spans) assert.ok(sp.a1 - sp.a0 > 6.5 && sp.a1 - sp.a0 < 7.8, `opening ${(sp.a1 - sp.a0).toFixed(2)}`);
  const open = lay.piers.filter((q) => q.y1 - hf.getHeight(q.x, q.z) > 6);
  assert.ok(open.length >= 5, `piers standing free over the Flon: ${open.length}`);
  const p = open[Math.floor(open.length / 2)];
  const uc = (p.u0 + p.u1) / 2;
  // rider just outside the pier face (along the bridge axis)
  const x = p.x - p.tz * uc + p.tx * (p.t / 2 + 0.25), z = p.z + p.tx * uc + p.tz * (p.t / 2 + 0.25);
  const ground = hf.getHeight(x, z);
  const hit = world.collide(x, z, 0.4, ground);
  assert.ok(hit.hit && hit.kind === 'wall', 'rider under the bridge hits the pier');
  const top = world.groundAt(x, z, Infinity);
  assert.equal(top.kind, 'deck');
  const onTop = world.collide(x, z, 0.4, top.y);
  assert.ok(!onTop.hit, `rider on the deck is not blocked (${onTop.kind})`);
  // named bridges are all in
  const names = new Set(bridges.structures.map((s) => s.name));
  for (const n of ['Grand-Pont', 'Pont Chauderon', 'Pont Charles-Bessières']) assert.ok(names.has(n), n);
});

test('Pont Bessières: deck at street level, arch springing over the m2 portals, piers and vaults beyond the span', async () => {
  // round 6 (bridges): the deck sat ~5 m low (510 m) on the DTM cliffs and the arch sprang from the ground
  const bridges = await assets.loadJSON('roads/bridges.json');
  const s = bridges.structures.find((q) => q.name === 'Pont Charles-Bessières');
  const chain = stationChain(s.stations);
  for (const t of [0, chain.L]) assert.ok(chain.at(t).y > 514.3 && chain.at(t).y < 515.8, `deck end ${chain.at(t).y}`);
  const lay = bridgeLayout(s, chain, hf);
  assert.equal(lay.look, 'bessieres');
  const sp = lay.spans[0];
  assert.ok(Math.abs(sp.a1 - sp.a0 - 80) < 0.5, `hinge span ${sp.a1 - sp.a0}`);
  assert.ok(sp.spring > 505 && sp.crown - sp.spring > 6 && sp.crown - sp.spring < 10, `spring ${sp.spring} crown ${sp.crown}`);
  assert.equal(lay.piers.length, 2);
  assert.ok(lay.piers[0].s < 1 && lay.piers[1].s > chain.L - 1, 'abutment piers stand at / beyond the OSM span ends');
  assert.equal(lay.posts.length, 4, 'four obelisks');
  assert.equal(lay.sides.length, 2, 'a stone vault beyond each pier');
  // the Rue Saint-Martin under the middle of the span is free, a rider on the deck rides on it
  const world = new CollisionWorld();
  await registerColliders(world, { assets, heightfield: hf });
  const m = chain.at(42);
  const g = hf.getHeight(m.x, m.z);
  assert.ok(!world.collide(m.x, m.z, 0.4, g).hit, 'street under the arch is free');
  const top = world.groundAt(m.x, m.z, Infinity);
  assert.equal(top.kind, 'deck');
  assert.ok(Math.abs(top.y - m.y) < 0.3, `deck collider ${top.y} vs ${m.y}`);
});

test('Pont Bessières: the wall under its end stops where the pavement reaches its top (w20: a beam 20 cm high lay across the street by the metro)', async () => {
  const [render, bridges, ab] = await Promise.all([assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/areas.bin.gz')]);
  const s = bridges.structures.find((q) => q.name === 'Pont Charles-Bessières');
  const { geos } = await buildRoads({ roads: { ways: roads.ways.filter((w) => s.ways.includes(w.id)) }, render: { ...render, corners: [], islands: [] }, bridges: { ...bridges, structures: [s] }, areaData: decodeAreas(ab), hf });
  let n = 0;
  for (const g of ['structure', 'ashlar', 'concrete']) {
    const P = geos[g].arrays().position;
    for (let i = 0; i < P.length; i += 3) {
      n++;
      const up = P[i + 1] - hf.getHeight(P[i], P[i + 2]);
      assert.ok(Math.hypot(P[i] - 246, P[i + 2] + 731) > 4 || up < 0.05 || up > 1, `${g} ${up.toFixed(2)} m over the street at (${P[i].toFixed(1)}, ${P[i + 2].toFixed(1)})`);
    }
  }
  assert.ok(n > 1000);
});

test('render geometry fits the budget', async () => {   // (its time: street-worker.test.js)
  const [render, bridges, ab, mb] = await Promise.all([assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/areas.bin.gz'), assets.loadBinary('roads/markings.json.gz')]);
  const markings = JSON.parse(new TextDecoder().decode(mb));
  const { stats, geos, curbs, decals } = await buildRoads({ roads, render, bridges, areaData: decodeAreas(ab), hf, markings });
  // (w18: 665,000 before the streets had their real width, kerbs on both sides and pavements that vary: 103 km of streets;
  // kerbs, steps and markings, a third of it, are the detail tier: drawn up to 350 m. w19: so are the railings of the stairs,
  // a mesh of their own that is not drawn from afar (index.js, RAIL_DIST): they no longer count as drawn always, but have a limit too)
  const { curb, steps, markings: paint, rails, total } = stats.triangles;
  // (w20: 1,100,000 until then; 1,098,000 with every kerb and pavement in the place the laser and the photo show, plus the Place du Tunnel, the setts with
  // their pavements and the drives of the car parks; 1,110,000 until 29 refuges with their kerbs and the paths beside the hedges came, 4,100 triangles)
  assert.ok(total <= 1_115_000 && total - curb - steps - paint - rails <= 620_000 && rails <= 75_000, `triangles ${JSON.stringify(stats.triangles)}`);
  assert.ok(stats.ribbons > 3000 && stats.structures > 10, JSON.stringify(stats));
  // (w19) every surveyed flight of stairs.json is drawn, and with the ways that still get plain steps no stairs of the town are lost: 449 + 100
  const { flights } = await assets.loadJSON('stairs/stairs.json');
  assert.equal(stats.stairs.flights, flights.length);
  assert.ok(flights.length >= 440 && flights.length + stats.steps >= 540, `${flights.length} flights, ${stats.steps} ways with steps`);
  // Swiss markings (pipeline/roads/markings.py): every kind is there
  const ms6 = markings.stats;
  for (const k of ['laneRuns', 'centreRuns', 'busRuns', 'busSigns', 'taxiSigns', 'busStarts', 'cycleRuns', 'cycle2Runs', 'bicycles', 'bikeBoxes', 'redLanes', 'zigzags', 'zebras', 'stopLines', 'giveWay', 'arrows', 'zones', 'noStopping', 'noParking', 'parkingBays', 'parkingSpaces']) assert.ok(ms6[k] > 10, `${k} ${ms6[k]}`);
  assert.ok(stats.markLines > 1500 && stats.markGlyphs > 1000, `${stats.markLines} lines, ${stats.markGlyphs} glyphs`);
  const types = new Set(markings.glyphs.map((g) => g[0]));
  for (const t of ['BUS', 'TAXI', 'bike', 'barrow', 'tooth', '30', 'ZONE', 'STOP', 'arrowS', 'arrowL', 'arrowR', 'arrowSL', 'arrowSR']) assert.ok(types.has(t), t);
  // slab squares: Place de la Navigation and the Esplanade du Flon are slabs, with a course direction
  const ad = decodeAreas(ab);
  assert.ok(ad.slabs && ad.slabs.angle && ad.slabs.angle.length === ad.slabs.xz.length / 2);
  const inSlabs = (x, z) => { for (let i = 0; i < ad.slabs.idx.length; i += 3) { const v = [0, 1, 2].map((k) => ad.slabs.idx[i + k]); const P = v.map((j) => [ad.slabs.xz[2 * j] / 20, ad.slabs.xz[2 * j + 1] / 20]); const s = (a, b) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]); const d = [s(P[0], P[1]), s(P[1], P[2]), s(P[2], P[0])]; if (d.every((q) => q >= 0) || d.every((q) => q <= 0)) return true; } return false; };
  assert.ok(inSlabs(-680, 805), 'Place de la Navigation');
  assert.ok(inSlabs(-505, -811), 'Esplanade du Flon');
  // every group the merged material knows about, with per-vertex way info for the shader
  for (const g of GROUPS) {
    const a = geos[g].arrays();
    assert.equal(a.info.length / 4, a.position.length / 3, `info ${g}`);
  }
  assert.ok(geos.wood.arrays().index.length > 0, 'surface=wood decks');
  // granite curbs where sidewalks meet carriageways: tens of km, 0.12–0.15 m high
  assert.ok(CURB_H >= 0.12 && CURB_H <= 0.15);
  assert.ok(curbs.length > 500, `curb runs ${curbs.length}`);
  let km = 0;
  for (const c of curbs) {
    assert.ok(c.pts.length >= 4 && c.pts.every(Number.isFinite), `curb ${c.way}`);
    for (let i = 2; i < c.pts.length; i += 2) km += Math.hypot(c.pts[i] - c.pts[i - 2], c.pts[i + 1] - c.pts[i - 1]) / 1000;
  }
  assert.ok(km > 20, `curbs ${km.toFixed(1)} km`);
  // drains + manholes: x, y, z, heading, type, nx, nz
  assert.equal(decals.length % 7, 0);
  assert.ok(decals.length / 7 > 1000, `decals ${decals.length / 7}`);
  for (let i = 0; i < decals.length; i += 7) assert.ok(decals[i + 4] === 0 || decals[i + 4] === 1);
});

// QA w12 oldtown-01: through-tunnels (a walls portal at each mouth) run on the straight grade between the
// mouths' road levels, not over the hill; the draped approaches stop climbing the headwall's grid cell
test('through-tunnels run on the grade between their portals', async () => {
  const render = await assets.loadJSON('roads/render.json');
  // (Fraisse, w20: the street with both pavements 0.11 m higher in one opening; its ends lie outside the fronts, on the grade of the street there, laser 436.47 and 440.82)
  const want = { 23405137: [514.77, 515.8], 24976122: [436.48, 440.82], 1034154456: [440.91, 436.71], 1034154437: [440.93, 436.71], 274137051: [441.18, 440.19] };
  for (const [id, [ya, yb]] of Object.entries(want)) {
    const w = roads.ways.find((q) => q.id === +id);
    assert.ok(w && w.tunnel && w.ys, `tunnel ${id} has ys`);
    assert.ok(Math.abs(w.ys[0] - ya) < 0.05 && Math.abs(w.ys.at(-1) - yb) < 0.05, `tunnel ${id} ends ${w.ys[0]} ${w.ys.at(-1)}`);
    for (let k = 1; k < w.ys.length; k++) assert.ok(Math.abs(w.ys[k] - w.ys[k - 1]) <= Math.abs(w.ys.at(-1) - w.ys[0]) + 0.01, `tunnel ${id} leaves its grade at ${k}`);
  }
  assert.ok(render.mouths.length >= 6, `mouths ${render.mouths.length}`);
  const { geos } = await buildRoads({ roads: { ways: roads.ways.filter((w) => w.id === 23405137 || w.id === 27336568 || w.id === 544983837) }, render: { ...render, corners: [], islands: [] }, bridges: { structures: [], decks: [] }, areaData: null, hf });
  // nothing of the Barre tunnel and its approaches stands more than 0.5 m over the floor grade near the mouths
  const P = geos.asphalt.arrays().position;
  // the road is drawn all the way through: no gap over 12 m between vertices from mouth to mouth
  // (a raw vertex count drifted with the terrain sampling)
  const xs = [];
  for (let i = 0; i < P.length; i += 3) if (P[i] > 117 && P[i] < 185) xs.push(P[i]);
  xs.sort((a, b) => a - b);
  assert.ok(xs.length > 20 && xs[0] < 125 && xs.at(-1) > 177, 'Barre ribbons drawn');
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i] - xs[i - 1] < 12, `gap in the Barre road at x ${xs[i - 1].toFixed(1)}`);
  let worst = 0;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1];
    if (x > 117 && x < 185) worst = Math.max(worst, y - 517.0);
  }
  assert.ok(worst < 0.5, `Barre surface rises ${worst.toFixed(2)} m over the portals`);
});

test('stairs are solid down to the ground: no tread floats on a cross slope (w14, CHUV metro)', () => {
  // 6 m down along x, 8 % across: every level tread stands clear of the ground on its low side
  const ground = { getHeight: (x, z) => 100 - 0.25 * x - 0.08 * z };
  const vs = [], tris = [];
  const geo = {
    v: (x, y, z) => vs.push([x, y, z]) - 1,
    t: (a, b, c) => tris.push([a, b, c]),
    up: (a, b, c) => tris.push([a, b, c]),
  };
  stairs(geo, ground, [0, 0, 6, 0], null, 2.2, 0);
  const lowest = new Map(); // the lowest drawn point above each corner of the flight's outline
  for (const [x, y, z] of tris.flat().map((i) => vs[i])) {
    const k = `${x.toFixed(2)},${z.toFixed(2)}`;
    lowest.set(k, Math.min(lowest.get(k) ?? Infinity, y));
  }
  assert.ok(lowest.size > 20 && lowest.size < 34, `${lowest.size / 2 - 1} steps for a climb of 1.5 m`); // 12 cm each
  for (const [k, y] of lowest) {
    const [x, z] = k.split(',').map(Number);
    assert.ok(y - ground.getHeight(x, z) < 0.07, `open gap of ${(y - ground.getHeight(x, z)).toFixed(2)} m under (${k})`);
  }
});

test('a street goes on from its bridge without a lip (w18: it cut through the crossing at the end of the Pont Chauderon)', async () => {
  const [render, bridges] = await Promise.all([assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json')]);
  const road = mouthField(hf, render.mouths, render.lips), ramps = bridges.decks.filter((d) => String(d.id).startsWith('approach/lip/'));
  assert.ok(render.lips.length >= 12 && ramps.length === render.lips.length, `${render.lips.length} ends, ${ramps.length} ramps`);
  for (const [x, z, ux, uz, left, right, y, run] of render.lips) for (const f of [-0.7, -0.35, 0, 0.35, 0.7]) {
    const t = f * (f < 0 ? left : right), at = (a) => road.getHeight(x + ux * a - uz * t, z + uz * a + ux * t);
    assert.ok(at(0.01) > y - 0.02 && at(0.01) < y + 0.6, `${(at(0.01) - y).toFixed(2)} m at ${x}, ${z}, ${t.toFixed(1)} m across`);
    if (Math.abs(f) < 0.5) for (let a = 0.01; a < run + 0.5; a += 0.25) assert.ok(Math.abs(at(a + 0.25) - at(a)) < 0.08, `a step ${a.toFixed(1)} m past the deck at ${x}, ${z}: ${(at(a + 0.25) - at(a)).toFixed(2)} m`);
  }
  // every carriageway that leaves a deck
  const MOTOR = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service']), at = new Map();
  for (const w of roads.ways) if (MOTOR.has(w.kind) && !w.tunnel) for (const n of [w.nodes[0], w.nodes.at(-1)]) at.set(n, [...(at.get(n) || []), w]);
  const open = [];
  for (const w of roads.ways) {
    if (!MOTOR.has(w.kind) || !w.bridge || w.tunnel || !w.ys) continue;
    for (const [i, j] of [[0, 1], [w.nodes.length - 1, w.nodes.length - 2]]) {
      const on = at.get(w.nodes[i]).filter((o) => o !== w);
      if (!on.length || on.some((o) => o.bridge)) continue;
      const [x, z, px, pz] = [w.pts[2 * i], w.pts[2 * i + 1], w.pts[2 * j], w.pts[2 * j + 1]];
      if (Math.abs(x) > 1249 || Math.abs(z) > 1499) continue;
      const l = Math.hypot(x - px, z - pz), d = road.getHeight(x + ((x - px) / l) * 0.2, z + ((z - pz) / l) * 0.2) - w.ys[i];
      if (d < -0.06) open.push(`${w.name || w.id}: ${d.toFixed(2)} m`);
    }
  }
  assert.ok(open.length <= 1, open.join(', '));       // (a private drive over a cellar)
});

test('the ground does not show through the roads (w15: pale, green or cobbled patches on the asphalt)', async () => {
  const [render, bridges, areas] = await Promise.all([assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/areas.bin.gz')]);
  const { geos } = await buildRoads({ roads, render, bridges, areaData: decodeAreas(areas), hf });
  // in front of a tunnel mouth the ground is cut away over the road (build.js mouthField)
  const mouth = mouthField(hf, render.mouths), over = [0, 0, 0], where = new Map();
  // (beside the end of a wall the bank comes down over the edge of the paving, a square decimetre or two)
  const ends = parseWalls(await assets.loadJSON(WALLS_FILE)).filter((w) => w.kind !== 'barrel').flatMap((w) => [w.pts[0], w.pts.at(-1)]);
  let all = 0, pit = 0; const q = {};
  // (w19: in the open mouth of a tunnel the game cuts the ground away up to the ceiling, as terrain/ground-shader.js loadGroundHoles does: none of it shows there)
  const holes = unpackWalls(await assets.loadJSON(WALLS_FILE)).walls.filter((w) => w.k === 'barrel').flatMap((w) => {
    const out = [], p = w.p, half = (w.open?.[0] ?? 7) / 2 + 0.05;
    for (let k = 0; k + 7 < p.length; k += 4) if (!w.dig || w.dig.includes(k / 4)) out.push({ a: p.slice(k, k + 4), b: p.slice(k + 4, k + 8), half, before: k ? 0 : 2.9, after: k + 8 >= p.length ? 2.9 : 0 });
    return out;
  });
  const cut = (x, z) => holes.some(({ a, b, half, before, after }) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, s = (x - a[0]) * ux + (z - a[1]) * uz;
    return s > -before && s < L + after && Math.abs((z - a[1]) * ux - (x - a[0]) * uz) < half && hf.getHeight(x, z) < a[3] + ((b[3] - a[3]) * Math.max(0, Math.min(L, s))) / L + 0.05;
  });
  // (the floor of a round well, and stairs a model draws with their landings, belong there)
  const drawn = (x, z) => hf.pits.wells.some((w) => Math.hypot(w.x - x, w.z - z) < w.r) || hf.pits.flights.some((f) => f.own && f.locate(x, z, q).d < f.half + 0.4);
  for (const g of ['asphalt', 'sidewalk', 'pavers', 'slabs']) {
    const { position: P, index: I } = geos[g].arrays();
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const area = Math.abs((P[b] - P[a]) * (P[c + 2] - P[a + 2]) - (P[c] - P[a]) * (P[b + 2] - P[a + 2])) / 2;
      const n = Math.max(1, Math.ceil(Math.sqrt(area / 0.25))), part = area / (n * (n + 1) / 2);
      all += area;
      for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
        const u = (i + 1 / 3) / n, v = (j + 1 / 3) / n, at = (k) => P[a + k] + u * (P[b + k] - P[a + k]) + v * (P[c + k] - P[a + k]);
        const x = at(0), z = at(2), d = Math.min(hf.getHeight(x, z), mouth.getHeight(x, z)) - at(1);
        // (w19: over a stair the ground is cut out, and the streets and paths with it: a strip of them sank along every flight)
        if (hf.pits.flights.length && hf.pits.inside(x, z)) { if (Math.abs(d) < 0.6 && !drawn(x, z)) pit += part; continue; }
        if (d < 0.04 || d > 0.6 || cut(x, z)) continue;      // (more than 0.6 m: a street under a deck or in a tunnel)
        over[0] += part;
        if (d > 0.08 && ends.some((e) => Math.hypot(e.x - x, e.z - z) < 2.9)) over[2] += part;
        else if (d > 0.08) { over[1] += part; const k = `${Math.round(x / 10) * 10},${Math.round(z / 10) * 10}`; where.set(k, (where.get(k) || 0) + part); }
      }
    }
  }
  const worst = [...where].sort((p, q) => q[1] - p[1]).slice(0, 5).map(([k, v]) => `${k}: ${v.toFixed(1)} m2`).join('; ');
  // (300 and 50 m2 of the 1.26 million before the streets had their real width, w18)
  assert.ok(pit < 15, `${pit.toFixed(0)} m2 of street or path over the openings of the stairs`);
  assert.ok(over[0] < 238e-6 * all, `${over[0].toFixed(0)} of ${all.toFixed(0)} m2 of road more than 4 cm under the ground`);
  assert.ok(over[1] < 15e-6 * all, `${over[1].toFixed(0)} of ${all.toFixed(0)} m2 of road more than 8 cm under the ground (${worst})`);
  assert.ok(over[2] < 0.02 * ends.length, `${over[2].toFixed(0)} m2 of it at ${ends.length} ends of walls`);
});

test('squares of slabs have the colour of their stone on the aerial photo (w19)', async () => {
  const { slabs: A } = decodeAreas(await assets.loadBinary('roads/areas.bin.gz'));
  assert.equal(A.tone?.length, A.xz.length / 2 * 3, 'one colour per corner');
  const at = (x, z) => { let k = -1, best = 400; for (let i = 0; i < A.xz.length / 2; i++) { const d = (A.xz[2 * i] / 20 - x) ** 2 + (A.xz[2 * i + 1] / 20 - z) ** 2; if (d < best) { best = d; k = i; } } return k < 0 ? null : [0, 1, 2].map((c) => A.tone[3 * k + c] / 255); };
  for (const [name, x, z, tone] of [['Navigation', -683.4, 800.7, [0.46, 0.411, 0.371]], ['Riponne', -85.2, -1055, [0.286, 0.282, 0.275]], ['Flon', -522.1, -802.5, [0.375, 0.362, 0.341]]]) {
    const t = at(x, z); assert.ok(t && t.every((v, c) => Math.abs(v - tone[c]) < 0.02), `${name}: ${t?.map((v) => v.toFixed(2))}`);
  }
  let none = 0; for (let i = 0; i < A.tone.length; i += 3) if (!A.tone[i]) none++;
  assert.ok(none < 0.35 * A.xz.length / 2, `${none} of ${A.xz.length / 2} corners without a measured colour`);
});

test('no path leads out over the lake (w15: harbour footway 68906789)', () => {
  for (const w of roads.ways) {
    if (w.bridge || w.tunnel || w.area) continue;
    let wet = 0;
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const [x0, z0, x1, z1] = w.pts.slice(i, i + 4), L = Math.hypot(x1 - x0, z1 - z0);
      for (let s = 0.25; s < L; s += 0.5) {
        const x = x0 + ((x1 - x0) * s) / L, z = z0 + ((z1 - z0) * s) / L;
        if (Math.abs(x) < 1248 && Math.abs(z) < 1498 && hf.isLake(x, z)) wet += 0.5;
      }
    }
    assert.ok(wet <= (w.steps ? 3 : 1), `way ${w.id}: ${wet} m over water`);    // (stairs for bathers end in the lake: Quai d'Ouchy, by the willow)
  }
});

test('stairs that meet a path from the side start at its edge (w15: Parc de Milan)', () => {
  const pts = [0, 0, 0, 10], path = { id: 1, kind: 'footway', width: 2, surface: 'asphalt', nodes: [1, 2, 3], pts: [-10, 0, 0, 0, 10, 0] };
  const flight = { id: 2, kind: 'steps', width: 2.2, steps: true, nodes: [2, 4], pts };
  const set = () => new Set(), hints = { trim: {}, inSquare: set(), inSlabs: set(), inArea: set(), lift: set() };
  const fit = fitFootways({ ways: [path, flight] }, hints);
  assert.deepEqual(fit.get(2).map((v) => +v.toFixed(2)), [0, 1, 0, 10]);
  // …but a flight that carries on a path that ends there keeps its end
  assert.equal(fitFootways({ ways: [{ ...path, nodes: [1, 2], pts: [-10, 0, 0, 0] }, flight] }, hints).has(2), false);
});

test('a path along a wall lies wholly on one side of it (w15: west end of the Grand-Pont)', () => {
  const set = () => new Set(), hints = { trim: {}, inSquare: set(), inSlabs: set(), inArea: set(), lift: set() };
  const wall = { getHeight: (x) => (x > 0.1 ? 5 : 0) };         // 5 m high at x = 0.1, the high side beyond it
  const path = { id: 1, kind: 'footway', width: 2, surface: 'asphalt', nodes: [1, 2], pts: [0, 0, 0, 30] };
  const xs = (pts) => pts.filter((v, i) => i % 2 === 0);
  // mapped right on the edge: up it goes, as a pavement above a wall
  assert.ok(xs(fitFootways({ ways: [path] }, hints, wall).get(1)).every((x) => x > 1.1 && x < 1.6));
  // mapped clearly at the foot, one edge in the wall: stays below
  assert.ok(xs(fitFootways({ ways: [{ ...path, pts: [-0.6, 0, -0.6, 30] }] }, hints, wall).get(1)).every((x) => x < -0.9 && x > -1.5));
  // a road beside it pushes the path away from its edge, but not up the wall
  const road = { id: 2, kind: 'residential', width: 6, surface: 'asphalt', nodes: [3, 4], pts: [-4, 0, -4, 30] };
  const fit = fitFootways({ ways: [road, { ...path, pts: [-1.6, 0, -1.6, 30] }] }, hints, wall).get(1);
  assert.ok(xs(fit).every((x) => x <= -0.9), JSON.stringify(fit));
});

test('a path between two walls stays between them (w19: the drive beside a garage ramp was drawn on the lawn over its wall)', () => {
  const set = () => new Set(), hints = { trim: {}, inSquare: set(), inSlabs: set(), inArea: set(), lift: set() };
  // on one side a ramp 4 m down that comes up on the way (the bigger step first), on the other a garden 1.9 m up; 3.1 m between them, mapped 3.4 m wide
  const lane = { getHeight: (x, z) => (x > 1.55 ? 1.9 : x < -1.55 ? Math.min(0, z / 7 - 4.2) : 0) };
  for (const turn of [1, -1]) {
    const path = { id: 1, kind: 'footway', width: 3.4, surface: 'paved', nodes: [1, 2], pts: turn > 0 ? [0, 0, 0, 30] : [0, 30, 0, 0] };
    const fit = fitFootways({ ways: [path] }, hints, lane).get(1) ?? path.pts;
    assert.ok(fit.every((x, i) => i % 2 || Math.abs(x) < 0.5), JSON.stringify(fit));
  }
});

/** Zigzags of a way: two turns of more than 40 degrees the other way round within 3 m (as `jogs` in pipeline/roads/street.py). */
function jogs({ pts }) {
  const p = [];
  for (let i = 0; i < pts.length; i += 2) if (!p.length || Math.hypot(pts[i] - p.at(-1)[0], pts[i + 1] - p.at(-1)[1]) > 0.05) p.push([pts[i], pts[i + 1]]);
  const dir = p.slice(1).map((q, i) => Math.atan2(q[1] - p[i][1], q[0] - p[i][0])), far = (i, j) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
  const turn = p.map((_, i) => (i && i < p.length - 1 ? ((dir[i] - dir[i - 1] + 5 * Math.PI) % (2 * Math.PI)) - Math.PI : 0));
  let n = 0;
  for (let i = 1; i < p.length - 2; i++) for (let j = i + 1; j < Math.min(i + 3, p.length - 1); j++)
    if (turn[i] * turn[j] < 0 && Math.min(Math.abs(turn[i]), Math.abs(turn[j])) > 0.7 && far(i, j) < 3) n++;
  return n;
}

test('paths moved off a wall or a house run on without a zigzag (w19: they went left and right by turns)', async () => {
  const { ways } = await assets.loadJSON('roads/roads.json');
  const by = new Map(ways.map((w) => [w.id, w]));
  // behind the low wall at (-1169, 144), ramp at Chauderon, Passerelle du Grand-Pont, Rue du Nord
  for (const id of [161526551, 269607196, 46895348, 706343959, 916821910])
    assert.ok(by.get(id) && jogs(by.get(id)) === 0, `${id}: ${by.get(id) ? jogs(by.get(id)) : 'missing'}`);
  const all = ways.filter((w) => !w.area && !w.indoor).reduce((n, w) => n + jogs(w), 0);
  assert.ok(all < 200, `${all} zigzags in all (238 before, about 130 of them are mapped so or lead over a kerb)`);
});

test('a footbridge that starts in the middle of a street is drawn from its edge (w17: Passerelle du Grand-Pont)', () => {
  const set = () => new Set(), hints = { trim: {}, inSquare: set(), inSlabs: set(), inArea: set(), lift: set() }, flat = { getHeight: () => 0 };
  const road = { id: 1, kind: 'residential', width: 6, surface: 'asphalt', nodes: [1, 2, 3], pts: [0, -20, 0, 0, 0, 20] };
  const foot = { id: 2, kind: 'footway', width: 2, surface: 'asphalt', bridge: true, nodes: [2, 4], pts: [0, 0, 20, 0], ys: [0, 0.5] };
  const deck = (y) => ({ ways: [2], stations: [0, 0, y, -1, 1, 10, 0, y, -1, 1, 20, 0, y, -1, 1], gaps: [[1, 6, 8]] });
  const at = (roads, y) => { const st = deck(y), { decks, ways } = offStreets(roads, hints, [st], flat); return [decks.get(st), ways.get(2)]; };
  const [cut, off] = at({ ways: [road, foot] }, 0);
  assert.ok(Math.abs(cut.stations[0] - 3) < 0.3 && cut.stations.at(-5) === 20, JSON.stringify(cut.stations));
  assert.ok(Math.abs(cut.gaps[0][1] - 3) < 0.3, 'the gaps in the railings move with its start');
  assert.deepEqual(off, [cut.stations[0], 0]);
  // …also from a street on another bridge, but not from one that runs under it
  const [onBridge] = at({ ways: [{ ...road, bridge: true, ys: [7, 7, 7] }, foot] }, 7);
  assert.ok(Math.abs(onBridge.stations[0] - 3) < 0.3);
  assert.deepEqual(at({ ways: [road, foot] }, 7), [undefined, undefined]);
  // the path on the other side ends at its own kerb
  const path = { id: 3, kind: 'footway', width: 2, surface: 'asphalt', nodes: [5, 2], pts: [-20, 0, 0, 0] };
  const end = fitFootways({ ways: [road, foot, path] }, hints).get(3).at(-2);           // (found in steps of 2 m)
  assert.ok(end <= -3 && end > -5.1, `ends at x = ${end}`);
});

test('paint on bare ground lies flat on it and says so, paint on a street lies on the street (w20)', () => {
  // asphalt 5 cm over the ground for x < 0, only the ground beyond
  const grid = { top(x, z, q) { q.y = x < 0 ? 0.05 : -Infinity; q.group = x < 0 ? 'asphalt' : null; return q; } };
  const flat = { getHeight: () => 0, getNormal: (x, z, o) => Object.assign(o, { x: 0, y: 1, z: 0 }) }, off = 6 * LV + PAINT_UP;
  const pf = paintField(flat, grid, off), v = [], geo = { v: (x, y, z, nx, ny, nz, u, w, lvl) => v.push({ x, y, lvl }) - 1, up() {} };
  paintLine(geo, pf, [-9, 0, -1, 0], 0.12, 0, 0, null); const street = v.splice(0);
  paintLine(geo, pf, [1, 0, 9, 0], 0.12, 0, 0, null);
  assert.ok(street.length && street.every((p) => p.lvl === 6 && Math.abs(p.y - 0.056) < 1e-6), JSON.stringify(street[0]));
  assert.ok(v.length > street.length && v.every((p) => p.lvl === ON_GROUND && p.y > 0.004 && p.y < 0.008), JSON.stringify(v[0]));
});

test('zebra bars stop at kerbs and islands (w15: Place du Tunnel)', () => {
  // asphalt for z < 1, an island beyond it; a kerb line at z = -1.5
  const grid = { top(x, z, q) { q.y = 0; q.group = z < 1 ? 'asphalt' : 'sidewalk'; return q; } };
  const flat = { getHeight: () => 0, getNormal: (x, z, o) => o };
  const pf = paintField(flat, grid, 0.05, [{ pts: [-5, -1.5, 5, -1.5] }]);
  const bar = pf.bar(0, 0, 1, 0, 2);            // runs from z = -2 to 2
  assert.equal(bar.length, 1);
  assert.ok(bar[0][0] > -1.3 && bar[0][1] < 1.01 && bar[0][1] - bar[0][0] > 1.5, JSON.stringify(bar));
  assert.deepEqual(pf.bar(0, 3, 1, 0, 1), []);
});

test('a zebra bar has as many pieces as the street under it asks for, and lies on it (w20: every one was cut in its middle, on even ground too)', () => {
  const lay = (h) => {
    const v = [], out = { v, t: 0 };
    paintZebra({ v: (x, y, z) => v.push([x, y, z]) - 1, up: () => { out.t++; } }, { getHeight: h, getNormal: (x, z, o) => o }, [0, 0, 3, 0, 4, 0, 1, [50, 150]], null, (x, z, tx, tz, hw) => [[-hw, hw]]);
    return out;
  };
  assert.equal(lay(() => 0).t, 4, 'two bars on even ground');
  assert.equal(lay((x, z) => 0.08 * z + 0.03 * x).t, 4, 'on an even slope');
  const lift = lay(() => 0).v[0][1];
  for (const [what, h] of Object.entries({ crown: (x, z) => -0.01 * z * z, ridge: (x, z) => -0.03 * Math.abs(z), waves: (x, z) => 0.03 * Math.sin(2 * z), edge: (x, z) => 0.05 * Math.max(0, z - 0.7) })) {
    const { v, t } = lay(h), row = v.filter(([x]) => Math.abs(x - 0.25) < 1e-6).map(([, y, z]) => [z, y - lift]).sort((a, b) => a[0] - b[0]);
    assert.ok(row.length > 2 && t < 60 && Math.abs(row[0][0] + 2) < 1e-6 && Math.abs(row.at(-1)[0] - 2) < 1e-6, `${what}: ${t} triangles`);
    for (let z = -2; z <= 2; z += 0.05) {
      const i = Math.max(1, row.findIndex((q) => q[0] >= z - 1e-9)), [a, b] = [row[i - 1], row[i]], y = a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]);
      assert.ok(Math.abs(y - h(0, z)) < 0.007, `${what}: ${((y - h(0, z)) * 1000).toFixed(1)} mm off at ${z.toFixed(2)}`);
    }
  }
});

test('road paint: stencils stay between the lane lines (w17)', async () => {
  const marks = await assets.loadJSON('roads/markings.json.gz');
  // sample every painted lengthwise line; no stencil may have one running through it
  const cells = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  for (const l of marks.lines) if (l[1] < 0.3) for (let i = 5; i + 3 < l.length; i += 2) {
    const n = Math.ceil(Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]) / 0.4) || 1;
    for (let k = 0; k <= n; k++) {
      const p = [l[i] + ((l[i + 2] - l[i]) * k) / n, l[i + 1] + ((l[i + 3] - l[i + 1]) * k) / n], c = key(...p);
      if (!cells.has(c)) cells.set(c, []);
      cells.get(c).push(p);
    }
  }
  const count = {}, crossed = {};
  for (const [name, x, z, dx, dz, len, wid] of marks.glyphs) {
    if (!['ZONE', 'BUS', 'TAXI', 'STOP', 'bike'].includes(name)) continue;
    count[name] = (count[name] || 0) + 1;
    const cx = x + (dx * len) / 2, cz = z + (dz * len) / 2;
    let hit = false;
    for (const a of [-4, 0, 4]) for (const b of [-4, 0, 4]) for (const p of cells.get(key(cx + a, cz + b)) || []) {
      const px = p[0] - cx, pz = p[1] - cz;
      if (Math.abs(px * dx + pz * dz) < len / 2 && Math.abs(pz * dx - px * dz) < wid / 2 - 0.1) hit = true;
    }
    if (hit) crossed[name] = (crossed[name] || 0) + 1;
  }
  const { signs } = JSON.parse(await readFile(new URL('../pipeline/roads/street_survey.json', import.meta.url))), read = (k) => signs.filter((q) => q[0] === k).length;
  for (const [k, least] of [['ZONE', 20], ['BUS', read('bus')], ['TAXI', read('taxi')], ['STOP', 9], ['bike', 450]]) {
    assert.ok(count[k] >= least, `${k}: ${count[k]}`);
    assert.ok((crossed[k] || 0) <= 0.02 * count[k], `${k} with a line through it: ${crossed[k]} of ${count[k]}`);
  }
});

test('streets are drawn from above only: their triangles face up, as their normals do (w19)', async () => {
  const [render, bridges, ab, mb] = await Promise.all([assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), assets.loadBinary('roads/areas.bin.gz'), assets.loadBinary('roads/markings.json.gz')]);
  const { geos } = await buildRoads({ roads, render, bridges, areaData: decodeAreas(ab), hf, markings: JSON.parse(new TextDecoder().decode(mb)) });
  let all = 0, turned = 0;     // m2
  for (const g of GROUPS) {
    const { position: P, normal: N, index: I } = geos[g].arrays();
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
      const G = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m2 = Math.hypot(...G) / 2;
      all += m2;
      if (G[0] * (N[a] + N[b] + N[c]) + G[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + G[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) turned += m2;
    }
  }
  assert.ok(all > 1e6 && turned < 0.0005 * all, `${turned.toFixed(0)} of ${all.toFixed(0)} m2 face down`);
  // and nothing of them hangs down a wall or a bank (w19: 1,090 m2 of paving stood before walls like torn paper; now four slivers), or has no area
  const hung = []; let m2 = 0, none = 0;
  for (const g of ['asphalt', 'sidewalk', 'gravel', 'pavers', 'slabs']) {
    const { position: P, index: I } = geos[g].arrays();
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]], u = [0, 1, 2].map((k) => P[b + k] - P[a + k]), v = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
      const up = u[2] * v[0] - u[0] * v[2], l = Math.hypot(u[1] * v[2] - u[2] * v[1], up, u[0] * v[1] - u[1] * v[0]), y = [P[a + 1], P[b + 1], P[c + 1]];
      if (l < 2e-6) none++;
      else if (Math.abs(up) < 0.55 * l && Math.max(...y) - Math.min(...y) > 0.6) { m2 += l / 2; hung.push(`${g} ${P[a].toFixed(0)},${P[a + 2].toFixed(0)}`); }
    }
  }
  assert.ok(m2 < 2 && none < 50, `${m2.toFixed(1)} m2 hang down a step: ${hung.slice(0, 5).join(' | ')}; ${none} without area`);
});

test('where a street of stone runs through, the asphalt of a street that only ends in it stops at its edge (w19: Petit-Chêne)', () => {
  const hints = { trim: {}, inSquare: new Set(), inSlabs: new Set(), inArea: new Set(), lift: new Set() }, way = (id, surface, nodes, pts, o = {}) => ({ id, kind: 'residential', width: 6, surface, nodes, pts, ...o });
  const stone = way(1, 'sett', [1, 2, 3], [-20, 0, 0, 0, 20, 0], { width: 8 }), side = way(2, 'asphalt', [2, 4], [0, 0, 0, 30]), slant = way(3, 'asphalt', [5, 2], [30, 30, 0, 0]), across = way(4, 'asphalt', [6, 2, 7], [0, -30, 0, 0, 0, 30]);
  assert.deepEqual(stoneThrough({ ways: [stone, side] }, hints).cut.get(2), [4, 0]);
  assert.ok(Math.abs(stoneThrough({ ways: [stone, slant] }, hints).cut.get(3)[1] - 4 * Math.SQRT2) < 1e-6);
  assert.equal(stoneThrough({ ways: [stone, side, across] }, hints).nodes.size, 0, 'a street of asphalt that crosses stays whole');
  assert.equal(stoneThrough({ ways: [way(5, 'sett', [1, 2], [-20, 0, 0, 0]), side] }, hints).nodes.size, 0, 'stone that ends there is no street running through');
  const real = stoneThrough(roads, hints);
  for (const id of [25422188, 25874688, 229151145]) assert.ok(Math.max(...(real.cut.get(id) ?? [0])) > 2.4, `${id}`);
  assert.ok(real.nodes.size < 15, `${real.nodes.size}`);
});

test('a line on the road is painted once where two streets merge (w20: 377 m of cycle lanes and edge lines lay twice, a hand apart)', async () => {
  const { lines } = await assets.loadJSON('roads/markings.json.gz');
  const long = lines.filter((l) => l[0] < 2 && l[1] > 0.14 && l[1] < 0.25 && l[4]), grid = new Map(), at = (x, z) => `${Math.floor(x)},${Math.floor(z)}`;
  const steps = long.flatMap((l) => {
    const out = [];
    for (let k = 7; k < l.length; k += 2) {
      const dx = l[k] - l[k - 2], dz = l[k + 1] - l[k - 1], L = Math.hypot(dx, dz);
      for (let s = 0.25; s < L; s += 0.5) out.push({ l, x: l[k - 2] + dx / L * s, z: l[k - 1] + dz / L * s, u: dx / L, w: dz / L });
    }
    return out;
  });
  assert.ok(steps.length > 60000, `${steps.length} half metres of line`);
  for (const p of steps) { const k = at(p.x, p.z); (grid.get(k) ?? grid.set(k, []).get(k)).push(p); }
  const twice = steps.filter((p) => {
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of grid.get(at(p.x + i, p.z + j)) ?? [])
      if (q.l !== p.l && q.l[0] === p.l[0] && q.l[4] !== p.l[4] && Math.hypot(q.x - p.x, q.z - p.z) < 0.5 && Math.abs(q.u * p.u + q.w * p.w) > 0.94) return true;
    return false;
  });
  assert.ok(twice.length / 4 < 40, `${Math.round(twice.length / 4)} m of line painted twice, e.g. at ${twice.slice(0, 1).map((p) => [p.x, p.z].map(Math.round))}`);
});
