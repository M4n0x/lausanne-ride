// The west of the map as the user found it wrong (w19): Boston, Rue des Terreaux. Numbers from the laser survey of 2025.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';
import { parseProps } from '../src/world/props/format.js';
import { pieces, edgeGap } from './spans.js';
import { buildRoads, decodeAreas, mouthField } from '../src/world/roads/build.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))));
const render = JSON.parse(fs.readFileSync(data('roads/render.json')));
const hf = await Heightfield.load();

/** Points along a line every `step` m, with its unit normal to the right. */
function* along(pts, step = 0.5) {
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az);
    for (let s = step / 2; s < L; s += step) yield { x: ax + (bx - ax) * s / L, z: az + (bz - az) * s / L, nx: -(bz - az) / L, nz: (bx - ax) / L };
  }
}
/** Distance of (x, z) to the nearest drawn wall. */
function toWall(x, z) {
  let best = Infinity;
  for (const w of walls) {
    if (w.kind === 'barrel') continue;
    for (let i = 1; i < w.pts.length; i++) {
      const a = w.pts[i - 1], b = w.pts[i], dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    }
  }
  return best;
}

// low side on the right; [line, least step from foot to top in m]
const LINES = {
  'park over the Avenue de Morges, behind the bus shelter too': [[[-939.2, -1110.7], [-923.85, -1104.55], [-894.25, -1092.3], [-877.0, -1085.82], [-869.4, -1083.34], [-864.6, -1081.75]], 0.2],      // (behind the bus shelter 0.4 m further back than it was measured first: laser of 2025, w27)
  'Avenue d’Echallens over the lawn': [[[-915.95, -1138.75], [-894.2, -1122.0], [-871.95, -1104.9], [-858.15, -1094.45]], 0.45],
  'Rue des Terreaux over the ramp': [[[-553.95, -987.2], [-543.25, -981.7], [-532.95, -976.7]], 0.55],
};
test('walls: Boston and Rue des Terreaux, one straight wall each, without a gap (reports 36, 37, 29)', () => {
  for (const [name, [line, step]] of Object.entries(LINES)) {
    for (const p of along(line)) {
      assert.ok(toWall(p.x, p.z) < 0.35, `${name}: no wall at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
      const low = hf.getHeight(p.x + p.nx * 0.8, p.z + p.nz * 0.8), high = hf.getHeight(p.x - p.nx * 0.8, p.z - p.nz * 0.8);
      assert.ok(high - low > step, `${name}: ${(high - low).toFixed(2)} m of step at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
  }
});

test('ground: as the laser found it round the walls at Boston and in the Rue des Terreaux (reports 37, 29)', () => {
  // [x, z, height]
  for (const [x, z, y] of [[-895, -1119, 493.46], [-880, -1109, 493.98], [-870, -1101, 493.76], [-905, -1132, 496.29],
    [-880, -1113.5, 496.05], [-886, -1086.5, 492.33], [-873, -1082, 493.07], [-880, -1090, 493.45],
    [-549, -983.8, 491.48], [-541, -979.6, 490.78], [-548, -986, 492.65], [-540, -982, 492.75]]) {
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.35, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
  }
});

test('tunnel mouths: a street on top of the headwall keeps to its own ground (report 35)', () => {
  const road = mouthField(hf, render.mouths);
  let seen = 0;
  for (const [x, z, ux, uz, half, , y0] of render.mouths) for (const l of [-0.7, 0, 0.7]) for (const a of [-0.4, -0.9]) {
    const px = x + ux * a - uz * l * half, pz = z + uz * a + ux * l * half, y = hf.getHeight(px, pz);
    if (y < y0 + 3) continue;
    seen++;
    assert.ok(Math.abs(road.getHeight(px, pz) - y) < 0.05, `mouth ${x}, ${z}: the street hangs ${(y - road.getHeight(px, pz)).toFixed(1)} m under the ground ${-a} m behind the headwall`);
  }
  assert.ok(seen > 20, `${seen} places`);
});

test('Boston: no kerb on the link lane, pavements end at the walls, no second wall behind them, the shelters stand (reports 35 to 37)', async () => {
  const [roads, bridges, area, packed] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/bridges.json'),
    assets.loadBinary('roads/areas.bin.gz'), assets.loadBinary('roads/markings.json.gz')]);
  const { geos } = await buildRoads({ roads, render, bridges, areaData: decodeAreas(area), hf, markings: JSON.parse(new TextDecoder().decode(packed)) });
  const lane = [[-889.6, -1076.4], [-888.2, -1080.4]];
  const kerb = geos.curb.arrays().position;
  for (const p of along(lane)) for (let i = 0; i < kerb.length; i += 3) {
    assert.ok(Math.hypot(kerb[i] - p.x, kerb[i + 2] - p.z) > 1, `a kerb on the lane at (${kerb[i].toFixed(1)}, ${kerb[i + 2].toFixed(1)})`);
  }
  const P = geos.sidewalk.arrays().position;
  for (let i = 0; i < P.length; i += 3) {
    const [x, y, z] = [P[i], P[i + 1], P[i + 2]];
    if (x < -892 || x > -858 || z < -1120 || z > -1082) continue;
    assert.ok(Math.abs(y - hf.getHeight(x, z)) < 0.35, `pavement ${(y - hf.getHeight(x, z)).toFixed(1)} m off the ground at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  const props = parseProps(JSON.parse(fs.readFileSync(data('props/props.json'))));
  for (const [name, [line]] of Object.entries(LINES)) for (const p of along(line, 2)) for (const w of props.walls) for (const [x, z] of w.pts) {
    assert.ok(Math.hypot(x - p.x, z - p.z) > 1.3, `${name}: a second wall at (${x}, ${z})`);
  }
  for (const [x, z] of [[-876, -1087], [-861.5, -1098.5]]) assert.ok(props.shelters.some((s) => Math.hypot(s.x - x, s.z - z) < 4), `no shelter at (${x}, ${z})`);
});

// ---- Place Chauderon (reports 32, 33)
const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways;
const decks = JSON.parse(fs.readFileSync(data('roads/bridges.json'))).decks;

test('Chauderon: the yard is level right up to the front of the square, the hall has two floors (report 33)', () => {
  for (const [x, z] of [[-661, -1003], [-657, -1006], [-655, -1010], [-650, -1007], [-646, -1005], [-642, -1005], [-655, -1003], [-659, -996], [-650, -992], [-646, -991]]) {
    assert.ok(Math.abs(hf.getHeight(x, z) - 488.65) < 0.2, `yard at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}`);
  }
  for (const p of along([[-654, -1014.7], [-650, -1013.5], [-646, -1012.1], [-643, -1011], [-640, -1009.6], [-637.3, -1008]])) {
    assert.ok(toWall(p.x, p.z) < 0.35, `front: no wall at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    const low = hf.getHeight(p.x + p.nx * 0.9, p.z + p.nz * 0.9), high = hf.getHeight(p.x - p.nx * 0.9, p.z - p.nz * 0.9);
    assert.ok(Math.abs(low - 488.7) < 0.3 && Math.abs(high - 493) < 0.3, `front at (${p.x.toFixed(1)}, ${p.z.toFixed(1)}): ${low.toFixed(2)} below, ${high.toFixed(2)} above`);
  }
  // no dip behind it: what the laser measured is not lowered as the bump of a house
  for (const [x, z] of [[-655, -1017], [-655, -1019]]) assert.ok(Math.abs(hf.getHeight(x, z) - 493) < 0.45, `square at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}`);
  for (const [x, z, y] of [[-633, -998, 489.65], [-629, -996, 489.65], [-625, -996, 489.65], [-631, -1008, 492.92], [-624, -1005, 492.92]]) {
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.25, `hall at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, should be ${y}`);
  }
});

test('Chauderon: from the street through the hall and down the ramp, no way climbs from one floor to the other (report 32)', () => {
  const at = new Map();                                   // node -> heights at which ways reach it
  for (const id of [1492555152, 1492555156, 1492555157, 1492555158, 1492555159, 552854773, 1492555153]) {
    const w = ways.find((q) => q.id === id);
    assert.ok(w, `way ${id}`);
    const n = w.nodes.length;
    let last = null;
    for (let k = 0; k < n; k++) {
      const x = w.pts[2 * k], z = w.pts[2 * k + 1], y = w.ys ? w.ys[k] : hf.getHeight(x, z);
      if (last) {
        const run = Math.hypot(x - last[0], z - last[1]), grade = Math.abs(y - last[1 + 1]) / Math.max(run, 0.5);
        assert.ok(grade < (w.kind === 'steps' ? 0.45 : 0.16), `way ${id} climbs ${(100 * grade).toFixed(0)} % to (${x}, ${z})`);
      }
      last = [x, z, y];
      if (k === 0 || k === n - 1) at.set(w.nodes[k], [...(at.get(w.nodes[k]) ?? []), y]);
    }
  }
  for (const [n, y] of at) assert.ok(Math.max(...y) - Math.min(...y) < 0.3, `node ${n}: ways meet at ${y.map((v) => v.toFixed(2))}`);
  const ramp = ways.find((q) => q.id === 1492555158);
  assert.ok(Math.abs(ramp.ys[0] - 489.65) < 0.1 && Math.abs(ramp.ys.at(-1) - 492.92) < 0.1, 'the ramp joins the two floors');
  assert.ok(decks.some((d) => String(d.id).includes('1492555158')), 'the ramp is a deck');
});

test('Chauderon: no mounds beside the ramp, its canopy stands on the yard (report 33)', async () => {
  for (const s of [3, 5, 7, 9, 11, 13]) for (const t of [-2.45, 2.85]) { // beside both lanes
    const x = -640 - 0.9252 * s + 0.3794 * t, z = -993.9 - 0.3794 * s - 0.9252 * t;
    assert.ok(Math.abs(hf.getHeight(x, z) - 488.66) < 0.25, `(${x.toFixed(1)}, ${z.toFixed(1)}): ${hf.getHeight(x, z).toFixed(2)}, the yard is at 488.66`);
  }
  const { posts, build, YARD } = await import('../src/world/chauderon/layout.js');
  for (const [x, z, y] of posts()) assert.ok(Math.abs(hf.getHeight(x, z) - YARD) < 0.15 && y > YARD + 2.5, `post at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  const { solid, glass } = build();
  assert.ok(solid.pos.length === solid.nrm.length && solid.pos.every(Number.isFinite) && glass.pos.length > 0 && solid.pos.length / 9 < 1500);
});

// [line, least step]: from pipeline/walls/west.py
const MISSED = {
  'ouest715_-3': [[[-715.71, -3.75], [-715.4, -5.73], [-715.59, -7.76], [-714.18, -11.64], [-713.44, -19.6], [-713.72, -21.64], [-712.6, -27.56], [-712.39, -29.55], [-711.55, -37.5], [-710.71, -45.46]], 0.7],
  'ouest802_-392': [[[-802.14, -392.96], [-794.63, -390.21], [-787.15, -387.36], [-779.6, -384.65], [-772.07, -381.9], [-764.61, -379.01], [-757.11, -376.21], [-749.65, -373.32], [-744.9, -371.5]], 0.9],
  'ouest777_-385': [[[-777.2, -385.55], [-773.48, -384.06], [-769.71, -382.72], [-762.23, -379.87], [-754.76, -377.01], [-747.15, -374.53], [-743.41, -373.1]], 2],
  'ouest1080_165': [[[-1080.26, 165.63], [-1073.23, 169.47], [-1066.16, 173.23], [-1064.39, 174.17], [-1062.47, 174.85], [-1059.19, 177.16], [-1057.11, 177.58], [-1055.55, 178.87]], 1.5],
  'ouest1161_123': [[[-1161.11, 123.0], [-1152.17, 127.48], [-1145.19, 131.4]], 1.5],
  'ouest1224_-420': [[[-1224.52, -420.11], [-1224.6, -422.17], [-1222.87, -427.94], [-1222.0, -435.93], [-1220.98, -439.81]], 0.8],
  'ouest1175_141': [[[-1175.29, 141.36], [-1173.65, 142.54], [-1171.74, 143.2], [-1168.19, 145.04], [-1164.73, 147.06]], 1.1],
};
test('walls: steps beside a way that were drawn as a slope have their wall', () => {
  for (const [name, [line, step]] of Object.entries(MISSED)) {
    let bad = 0, n = 0;
    for (const p of along(line, 1)) {
      n++;
      const low = hf.getHeight(p.x + p.nx * 0.9, p.z + p.nz * 0.9), high = hf.getHeight(p.x - p.nx * 0.9, p.z - p.nz * 0.9);
      if (toWall(p.x, p.z) > 0.4 || high - low < step) bad++;
    }
    assert.ok(bad <= n * 0.1, `${name}: ${bad} of ${n} m without a wall or a step of ${step} m`);
  }
});

const GROUND_2025 = [[-1002, -531, 454.14, 0.50], [-894, -502, 448.24, 0.60], [-1047, -548, 456.72, 0.50], [-768, -479, 447.16, 0.50], [-773, -527, 455.23, 0.60], [-1232, -402, 432.18, 0.70], [-1105, -625, 466.36, 0.35], [-1118, -602, 459.76, 0.40],
  [-600, -925, 479.32, 0.50], [-505, -889, 479.40, 0.50], [-1000, -1030, 466.83, 0.50]];
test('ground: as rebuilt since the flight of 2021, not as dug up on the day of the flight of 2025', () => {
  // [x, z, height]: the embankment of the railway, the slope of a new hall, a school yard | Rue de Genève over the open trench
  for (const [x, z, y, off] of GROUND_2025) assert.ok(Math.abs(hf.getHeight(x, z) - y) < off, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});

test('Rue des Terreaux: the stair from the ramp goes up to the pavement, no wall across it (report 29)', () => {
  const w = ways.find((q) => q.id === 33819707), [x0, z0, x1, z1] = [w.pts[0], w.pts[1], w.pts.at(-2), w.pts.at(-1)];
  assert.ok(Math.hypot(x0 + 534.3, z0 + 975.55) < 0.6 && Math.hypot(x1 + 529.3, z1 + 975.3) < 0.6, `the flight of the survey, not ${w.pts}`);
  assert.ok(w.ys && Math.abs(w.ys[0] - 490.5) < 0.2 && Math.abs(w.ys.at(-1) - 492.85) < 0.2, `its ends: ${w.ys}`);
  // (its own abutment lies under the top step)
  for (const p of along([[x0, z0], [x1, z1]])) for (const v of walls) for (const q of v.pts) {
    if (Math.hypot(q.x - p.x, q.z - p.z) < 0.6) assert.ok(q.yt < 492.85, `wall ${v.id} at (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
  }
  for (const v of walls.filter((q) => !String(q.id).startsWith('culee-'))) for (let k = 1; k < v.pts.length; k++) {
    const [a, b] = [v.pts[k - 1], v.pts[k]], side = (p, q, r) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)), s = { x: x0, z: z0 }, t = { x: x1, z: z1 };
    assert.ok(side(a, b, s) === side(a, b, t) || side(s, t, a) === side(s, t, b), `wall ${v.id} runs across it`);
  }
});

test('walls: those placed by hand in the west stand beside the ways, not on them', () => {
  const on = [];
  for (const w of walls.filter((q) => /^(boston|terreaux|chauderon-(front|halle|rampe)|ouest)/.test(String(q.id)))) for (const p of w.pts) for (const r of ways) {
    if (r.bridge || r.tunnel || r.ys || r.area) continue;
    for (const s of pieces(r)) if (edgeGap(s, p.x, p.z) < -0.1) on.push(`${w.id} on ${r.id} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
  }
  assert.deepEqual([...new Set(on)], []);
});
