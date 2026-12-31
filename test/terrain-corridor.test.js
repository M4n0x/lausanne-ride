// Corridor conditioning of the heightfield (pipeline/terrain/condition_corridors.py). Run: npm test
// - rideable ways have no ground step > 0.3 m between consecutive centreline samples
//   (1 m apart; 0.5 m on steps), where the ground is ours to shape
// - the lake / shoreline cells are untouched
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { loadJSON } from '../src/core/assets.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { loadMaybeGz } from '../src/world/buildings/load.js';
import * as assets from '../src/core/assets.js';

const hf = await Heightfield.load();
const meta = hf.meta;
const roads = await loadJSON('roads/roads.json');
const bridges = await loadJSON('roads/bridges.json');
const rings = parseFootprints(await loadMaybeGz(assets, FOOTPRINTS_FILE));
const LAKE_PAD = 0.5;
const MAX_STEP = 0.3;

// ---------------------------------------------------------------- helpers
const SKIP_KINDS = new Set(['elevator', 'platform', 'corridor', 'bus_stop']);
const rideable = (w) => !w.bridge && !w.tunnel && !w.indoor && !w.ys && !w.area && !SKIP_KINDS.has(w.kind);

/** Points every ds metres along a polyline [x0,z0,x1,z1,...]. */
function densify(pts, ds) {
  const out = [];
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const ax = pts[k], az = pts[k + 1], bx = pts[k + 2], bz = pts[k + 3];
    const L = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.ceil(L / ds));
    for (let i = k === 0 ? 0 : 1; i <= n; i++) out.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n]);
  }
  return out;
}

// Building interiors (minus the first ring of vertices) are never reshaped: a uniform grid index
// over footprint bounding boxes for point-in-polygon.
const CELL = 50;
const index = new Map();
for (const r of rings) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < r.ring.length; i += 2) {
    x0 = Math.min(x0, r.ring[i]); x1 = Math.max(x1, r.ring[i]);
    z0 = Math.min(z0, r.ring[i + 1]); z1 = Math.max(z1, r.ring[i + 1]);
  }
  r.bb = [x0, z0, x1, z1];
  for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
    for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
      const k = `${cx},${cz}`;
      if (!index.has(k)) index.set(k, []);
      index.get(k).push(r);
    }
  }
}
function inPoly(ring, x, z) {
  let inside = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const xi = ring[i], zi = ring[i + 1], xj = ring[j], zj = ring[j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
/** Inside a footprint by more than one grid cell (the conditioning may not reshape there). */
function deepInBuilding(x, z) {
  const near = index.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || [];
  return near.some((r) => x >= r.bb[0] && x <= r.bb[2] && z >= r.bb[1] && z <= r.bb[3] && inPoly(r.ring, x, z)
    && [[2.9, 0], [-2.9, 0], [0, 2.9], [0, -2.9]].every(([dx, dz]) => inPoly(r.ring, x + dx, z + dz)));
}
// Deck footprints (terrain under bridges is left alone), in the same grid
const deckSegs = new Map();
for (const d of bridges.decks) {
  for (let k = 0; k + 1 < d.pts.length; k++) {
    const [ax, az, , aw] = d.pts[k], [bx, bz, , bw] = d.pts[k + 1], reach = Math.max(aw, bw) / 2 + 3;
    for (let cx = Math.floor((Math.min(ax, bx) - reach) / CELL); cx <= Math.floor((Math.max(ax, bx) + reach) / CELL); cx++) {
      for (let cz = Math.floor((Math.min(az, bz) - reach) / CELL); cz <= Math.floor((Math.max(az, bz) + reach) / CELL); cz++) {
        const c = `${cx},${cz}`;
        if (!deckSegs.has(c)) deckSegs.set(c, []);
        deckSegs.get(c).push([ax, az, bx, bz, reach]);
      }
    }
  }
}
function nearDeck(x, z) {
  for (const [ax, az, bx, bz, reach] of deckSegs.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`) || []) {
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(x - ax - t * dx, z - az - t * dz) < reach) return true;
  }
  return false;
}
const nearLake = (x, z) => {
  for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, -2], [2, -2], [-2, 2]]) {
    if (hf.getHeight(x + dx, z + dz) <= hf.lakeLevel + LAKE_PAD + 0.02) return true;
  }
  return false;
};
const inCore = (x, z) => x > hf.x0 + 3 && x < hf.x1 - 3 && z > hf.z0 + 3 && z < hf.z1 - 3;

/** Where one stands: on the ground with the treads in it, on a landing of the stairs on its top (src/world/stairs/colliders.js makes it a deck; the ground under it is cut away). */
const landings = hf.pits.solids.map(({ p, y }) => ({ ring: p, foot: y[0], top: y[1] }));
function standsAt(x, z) {
  const g = hf.getHeight(x, z);     // (a gallery overhead does not count: its foot is in the air)
  return landings.reduce((y, l) => (l.top > y && l.foot < g + 0.5 && inPoly(l.ring, x, z) ? l.top : y), g);
}

/** Max ground step between consecutive centreline samples of a way, on ground the step may shape. */
function maxStep(w) {
  const ds = w.kind === 'steps' || w.steps ? 0.5 : 1.0;
  const P = densify(w.pts, ds);
  let worst = 0, at = null;
  let prev = null;
  for (const [x, z] of P) {
    const free = inCore(x, z) && !nearLake(x, z) && !nearDeck(x, z) && !deepInBuilding(x, z);
    const y = standsAt(x, z);
    if (free && prev) {
      const d = Math.abs(y - prev.y);
      if (d > worst) { worst = d; at = [x, z]; }
    }
    prev = free ? { y } : null;
  }
  return { worst, at };
}

// ---------------------------------------------------------------- tests
test('corridor: the robot\'s worst terrain ledges are gone', () => {
  // ways of the top-ranked terrain ledges in reports/robot (Rue du Petit-Chêne 1.3 m, Cité 0.95 m,
  // Rue de Genève footway 1.02 m, Riponne footway 0.96 m)
  for (const id of [86932058, 1493604421, 46895348, 61178430]) {
    const w = roads.ways.find((q) => q.id === id);
    assert.ok(w, `way ${id} in roads.json`);
    const { worst, at } = maxStep(w);
    assert.ok(worst <= MAX_STEP, `way ${id} (${w.kind}): step ${worst.toFixed(2)} m at ${at?.map((v) => v.toFixed(1))}`);
  }
});

test('corridor: named streets have no step > 0.3 m along the centreline', () => {
  const names = ['Rue du Petit-Chêne', "Avenue d'Ouchy", 'Rue de Genève', 'Avenue de Morges', 'Rue du Nord',
    'Rue des Glaciers', 'Avenue William-Fraisse', 'Chemin des Charmettes', 'Avenue Henri-Warnery', 'Voie du Chariot',
    'Rue de Bourg', 'Rue Centrale', 'Avenue de la Gare', 'Rue Saint-François', 'Place de la Palud'];
  let n = 0;
  for (const w of roads.ways) {
    if (!names.includes(w.name) || !rideable(w)) continue;
    const { worst, at } = maxStep(w);
    assert.ok(worst <= MAX_STEP, `${w.name} (${w.kind} ${w.id}): step ${worst.toFixed(2)} m at ${at?.map((v) => v.toFixed(1))}`);
    n++;
  }
  assert.ok(n >= 40, `only ${n} named way pieces checked`);
});

test('corridor: all ways — steps ≤ 0.3 m on ≥ 97.3 %, ≤ 0.6 m (STEP_UP) on ≥ 99.6 %', () => {
  // (97 % and 99 % until w19, ledges: 180 ways over 0.3 m and 56 over 0.6 m; now about 159 and 22, most of those slopes as steep on the laser of 2025, or under a model that carries the rider)
  // every way, not a sample of them: with one in seven the share moves by 2 % when a single way comes or goes
  const sample = roads.ways.filter(rideable);
  let ok3 = 0, ok6 = 0;
  const bad = [];
  for (const w of sample) {
    const { worst, at } = maxStep(w);
    if (worst <= MAX_STEP) ok3++;
    if (worst <= 0.6) ok6++;
    else bad.push(`${w.id} ${w.kind} ${worst.toFixed(2)} m @ ${at.map((v) => v.toFixed(0))}`);
  }
  const f3 = ok3 / sample.length, f6 = ok6 / sample.length;
  assert.ok(sample.length > 5000, `only ${sample.length} ways`);
  assert.ok(f3 >= 0.973, `only ${(f3 * 100).toFixed(1)} % of ${sample.length} ways ≤ 0.3 m`);
  assert.ok(f6 >= 0.996, `only ${(f6 * 100).toFixed(1)} % ≤ 0.6 m: ${bad.slice(0, 10).join('; ')}`);
});

test('corridor: ways with a ledge of 0.7 to 8 m until w19 (ledges) are even, or end before the wall', () => {
  // measured on the laser of 2025: way -> what was there. Most: a corner of the grid on the wrong level; the others ran up or down a sheer wall
  const was = { 44387757: 7.99, 862069089: 7.76, 53644679: 7.55, 1034154455: 6.4, 1119472506: 5.85, 304120824: 3.71, 333880803: 3.39, 435635576: 3.24, 342973172: 2.93, 46824929: 2.65,
    916821918: 1.74, 653899523: 1.64, 347619285: 1.46, 925586078: 1.28, 342145006: 1.27, 24813746: 1.14, 1161451512: 1.13,
    1374864810: 0.99, 36846935: 0.9, 1161451511: 0.88, 706341382: 0.87, 542972938: 0.84, 240822321: 0.84, 304688830: 0.83, 643719039: 0.68, 672536643: 0.68, 329827199: 0.66, 1355620590: 0.62,
    465127090: 0.67, 46770237: 1.11,   // (w20: a street mapped 3 m beside its course, up on the garden; the end of a wall in a garden gate)
    45064466: 0.98, 302220654: 0.66 };   // (a wall that ended inside a bend; a rockery taken for a wall)
  const bad = [];
  for (const [id, before] of Object.entries(was)) {
    const w = roads.ways.find((q) => q.id === +id);
    assert.ok(w, `way ${id} in roads.json`);
    const { worst, at } = maxStep(w);
    if (worst > 0.6) bad.push(`${id} ${w.kind} ${worst.toFixed(2)} m (was ${before}) @ ${at.map((v) => v.toFixed(0))}`);
  }
  assert.deepEqual(bad, []);
  assert.ok(!roads.ways.some((q) => q.id === 977422047), 'the path from the square down a wall 2.1 m high (Place Arlaud) is no way: its first metres alone lead to the edge');
});

test('corridor: lake and shoreline cells are untouched', () => {
  // the bake counted the flat lake surface (on unquantised heights: ±0.1 % here); the conditioning
  // must not add or remove any of it
  // with the original bake at hand (data-raw is git-ignored), compare cell by cell
  const orig = fileURLToPath(new URL('../data-raw/terrain/height.orig.bin', import.meta.url));
  if (!fs.existsSync(orig)) return;
  const buf = fs.readFileSync(orig);
  const o = new Uint16Array(buf.buffer, buf.byteOffset, buf.length / 2);
  const cur = fs.readFileSync(fileURLToPath(new URL('../public/data/terrain/height.bin', import.meta.url)));
  const c = new Uint16Array(cur.buffer, cur.byteOffset, cur.length / 2);
  assert.equal(o.length, c.length);
  const lim = Math.round((hf.lakeLevel + LAKE_PAD - meta.offset) / meta.scale);
  // exception: low shore cells on the land side of a quay wall (water mask: land) are raised to the
  // promenade level (Wave 4d), the first lake vertices in front of them lowered to the drawn lake bed;
  // only next to a wall
  const wm = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../public/data/water/meta.json', import.meta.url))));
  const sdRaw = zlib.gunzipSync(fs.readFileSync(fileURLToPath(new URL(`../public/data/water/${wm.file}`, import.meta.url))));
  const qRaw = zlib.gunzipSync(fs.readFileSync(fileURLToPath(new URL('../public/data/water/quays.bin.gz', import.meta.url))));
  const q = new Int16Array(qRaw.buffer, qRaw.byteOffset, qRaw.length / 2);
  const nearQuay = new Uint8Array(o.length);
  for (let r = 0; r + 4 < q.length; r += 5) {
    const mx = (q[r] + q[r + 2]) * 0.025, mz = (q[r + 1] + q[r + 3]) * 0.025;
    const ci = Math.round((mx - meta.x0) / meta.res), cj = Math.round((mz - meta.z0) / meta.res);
    for (let dj = -11; dj <= 11; dj++) for (let di = -11; di <= 11; di++) {
      const i = ci + di, j = cj + dj;
      if (i >= 0 && j >= 0 && i < meta.cols && j < meta.rows) nearQuay[j * meta.cols + i] = 1;
    }
  }
  // ...and the survey reads the bottom of the underpass stair at Bellerive, on the shore: the ground round the stair is
  // filled again (level_wells.py), the pit is cut out when it is drawn
  const pits = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../public/data/metro/metro.json', import.meta.url)))).stairwells.filter((w) => w.under);
  const atPit = (k) => {
    const x = meta.x0 + (k % meta.cols) * meta.res, z = meta.z0 + Math.floor(k / meta.cols) * meta.res;
    return pits.some(({ a, b, w }) => {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
      return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < w / 2 + 2.5;
    });
  };
  // ...and the stones beside the steps of the Quai de Belgique (w19, report 67): the 2 m grid would stand up through the treads
  const steps = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../pipeline/shore/traced.json', import.meta.url)))).quaysteps;
  const atSteps = (k) => {
    const x = meta.x0 + (k % meta.cols) * meta.res, z = meta.z0 + Math.floor(k / meta.cols) * meta.res;
    return steps.at.some(([sx, sz, dx, dz, , n]) => { const u = (x - sx) * dx + (z - sz) * dz, v = Math.abs((z - sz) * dx - (x - sx) * dz); return u > -1.5 && u < n * steps.tread + 2.5 && v < steps.w / 2 + 2.1; });
  };
  // ...and a channel between two walls that the lake reaches up (w17, the Vuachère): it was filled in the 2 m survey
  const inChannel = (k) => {
    const x = meta.x0 + (k % meta.cols) * meta.res, z = meta.z0 + Math.floor(k / meta.cols) * meta.res;
    return (wm.channels ?? []).some((q) => {
      let inside = false;
      for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) {
        if ((q[i + 1] > z) !== (q[j + 1] > z) && x < ((q[j] - q[i]) * (z - q[i + 1])) / (q[j + 1] - q[i + 1]) + q[i]) inside = !inside;
      }
      return inside;
    });
  };
  // ...and what is measured along the harbours (w19): the bed before a quay, a slipway, the banks under the stones of the moles and of the spur, no further than 8 m from their lines
  const T = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../pipeline/shore/traced.json', import.meta.url))));
  const lines = [...T.quays.map((e) => e.pts), ...T.moles.flatMap((e) => [e.edge, e.back]), ...T.rocks.map((e) => [e.a, e.b]), ...T.ramps.map((e) => [e.a, e.b])];
  const atShore = (k) => {
    const x = meta.x0 + (k % meta.cols) * meta.res, z = meta.z0 + Math.floor(k / meta.cols) * meta.res;
    return lines.some((P) => P.some((a, i) => { const b = P[i + 1]; if (!b) return false; const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz) < 8; }));
  };
  let changed = 0, sunk = 0, quay = 0, channel = 0, step = 0, shore = 0;
  for (let k = 0; k < o.length; k++) {
    if (c[k] <= lim && c[k] !== o[k] && inChannel(k)) { channel++; continue; }
    if (Math.min(c[k], o[k]) <= lim && c[k] !== o[k] && atSteps(k)) { step++; continue; }
    if (Math.min(c[k], o[k]) <= lim && c[k] !== o[k] && atShore(k)) { shore++; continue; }
    if (o[k] <= lim) {
      if (o[k] === c[k]) continue;
      const land = (sdRaw[k] - wm.encoding.offset) / wm.encoding.scale <= 0.5;
      if (nearQuay[k] && (land ? c[k] > o[k] : c[k] < o[k])) quay++; else if (!(atPit(k) && c[k] > o[k])) changed++;
    } else if (c[k] <= lim) sunk++;
  }
  let lakeCells = 0;
  for (let k = 0; k < hf.data.length; k++) if (Math.abs(hf.data[k] - hf.lakeLevel) < 0.015) lakeCells++;
  assert.ok(Math.abs(lakeCells - meta.lakeCells) <= meta.lakeCells * 1e-3 + quay + shore, `lake cells ${lakeCells} vs bake ${meta.lakeCells}`);
  assert.ok(quay < 4000, `${quay} quay shore cells raised`);
  assert.ok(channel < 60, `${channel} cells of a channel lowered`);
  assert.ok(step < 40, `${step} cells under and beside the steps of the quay moved`);
  assert.ok(shore < 3500, `${shore} cells along the measured edges moved`);
  assert.equal(changed, 0, `${changed} cells at/below lake + ${LAKE_PAD} m changed`);
  assert.equal(sunk, 0, `${sunk} cells lowered to lake + ${LAKE_PAD} m (shoreline moved)`);
});

test('corridor: format unchanged (u16, 1250 × 1500 at 2 m, origin −1249/−1499)', () => {
  assert.equal(meta.format, 'u16le');
  assert.equal(meta.cols, 1250); assert.equal(meta.rows, 1500); assert.equal(meta.res, 2);
  assert.equal(meta.x0, -1249); assert.equal(meta.z0, -1499);
  assert.equal(meta.offset, 300); assert.equal(meta.scale, 0.01);
  assert.equal(hf.data.length, 1250 * 1500);
});
