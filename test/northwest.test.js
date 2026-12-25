// The north-west of the map (w19): Vigie, Rue de Genève, Minoteries, Boston, Collonges, Avenue d'Echallens. Numbers from the laser survey of 2025.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))));
const hf = await Heightfield.load();
/** The wall that stands at (x, z), at most `off` m beside it: { d, top }, or null. */
function wallAt(x, z, off = 0.35) {
  let best = null;
  for (const w of walls) {
    if (w.kind === 'barrel' || w.kind === 'portal') continue;
    for (let i = 1; i < w.pts.length; i++) {
      const a = w.pts[i - 1], b = w.pts[i], dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (d < off && d < (best?.d ?? Infinity)) best = { d, top: a.yt + (b.yt - a.yt) * t };
    }
  }
  return best;
}
/** Points along a line every `step` m, with its unit normal to the right. */
function* along(pts, step = 1) {
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az);
    for (let s = step / 2; s < L; s += step) yield { x: ax + (bx - ax) * s / L, z: az + (bz - az) * s / L, nx: -(bz - az) / L, nz: (bx - ax) / L };
  }
}

test('walls: a top given by hand runs on without a jump, however high the wall (Montbenon, behind the metro at the Flon)', () => {
  for (const [name, line, top] of [['car park at Montbenon', [[-675, -592], [-647.6, -583.2]], 484.75], ['behind the metro at the Flon', [[-257, -657], [-255.8, -663]], 497.3]]) {
    for (const p of along(line)) {
      const w = wallAt(p.x, p.z);
      assert.ok(w, `${name}: no wall at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
      assert.ok(Math.abs(w.top - top) < 0.6, `${name}: top at ${w.top.toFixed(2)} m instead of ${top} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    }
  }
});

test('ground: solid right up to the wall a bridge starts from (Rue des Minoteries, Vigie)', () => {
  // [bridge, on top behind the wall: x, z, y, at the foot in front of it: x, z, y]
  for (const [name, x, z, y, x0, z0, y0] of [
    ['Minoteries, first bridge', -914.4, -1214.7, 504.89, -916.2, -1212.3, 499.0], ['Minoteries, second bridge', -929.9, -1227.0, 504.88, -931.7, -1224.6, 499.0],
    ['Minoteries, third bridge', -945.7, -1239.1, 504.88, -947.5, -1236.7, 499.0], ['Vigie', -814.4, -836.1, 479.86, -813.0, -838.7, 471.57]]) {
    const high = hf.getHeight(x, z), low = hf.getHeight(x0, z0);
    assert.ok(Math.abs(high - y) < 0.4, `${name}: ground behind the wall at ${high.toFixed(2)} m instead of ${y}`);
    assert.ok(Math.abs(low - y0) < 0.6, `${name}: ground in front of the wall at ${low.toFixed(2)} m instead of ${y0}`);
  }
});

const flights = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways.filter((w) => w.kind === 'steps');
/** Beside a flight of stairs, which has side walls of its own. */
const byStairs = (x, z) => flights.some((w) => {
  for (let i = 2; i < w.pts.length; i += 2) {
    const [ax, az, bx, bz] = w.pts.slice(i - 2, i + 2), dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < 2.5) return true;
  }
  return false;
});
const FACES = JSON.parse(fs.readFileSync(new URL('../pipeline/walls/northwest_faces.json', import.meta.url)));
test('walls: the measured faces stand where the laser found them, the ground steps along them', () => {
  let all = 0, missing = 0, flat = 0;
  const bad = [];
  for (const [name, pts] of Object.entries(FACES)) {
    let n = 0, m = 0, f = 0;
    for (let k = 1; k < pts.length; k++) {
      const step = Math.min(pts[k - 1][3] - pts[k - 1][2], pts[k][3] - pts[k][2]);
      for (const p of along([pts[k - 1], pts[k]], 1)) {
        if (byStairs(p.x, p.z)) continue;
        n++;
        const wall = wallAt(p.x, p.z, 1.1);                       // (it gives way to a street by up to 1 m, build.py MEASURED_MOST)
        if (!wall) { m++; continue; }
        if (wall.d < 0.4 && step > 1 && hf.getHeight(p.x - p.nx * 0.8, p.z - p.nz * 0.8) - hf.getHeight(p.x + p.nx * 0.8, p.z + p.nz * 0.8) < step * 0.5) f++;
      }
    }
    all += n; missing += m; flat += f;
    if (m > 2 && m > n * 0.2) bad.push(`${name}: ${m} of ${n} m`);
  }
  assert.ok(missing < all * 0.08 && flat < all * 0.08, `${missing} m of ${all} m without a wall, ${flat} m without the step`);
  assert.deepEqual(bad, []);
});

/** Metres of a line that bend left and right by more than 12 degrees within 4 m (as in parks-theatre.test.js). */
function backAndForth(pts) {
  const s = [0], turn = [];
  for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  for (let i = 1; i + 1 < pts.length; i++) {
    const a = Math.atan2(pts[i].z - pts[i - 1].z, pts[i].x - pts[i - 1].x), b = Math.atan2(pts[i + 1].z - pts[i].z, pts[i + 1].x - pts[i].x);
    turn[i] = ((((b - a) * 180) / Math.PI + 540) % 360) - 180;
  }
  let sum = 0, end = -1;
  for (let i = 1; i < turn.length; i++) if (Math.abs(turn[i]) > 12) for (let j = i + 1; j < turn.length && s[j] - s[i] <= 4; j++) {
    if (turn[i] * turn[j] < 0 && Math.abs(turn[j]) > 12) { sum += Math.max(0, s[j] - Math.max(s[i], end)); end = Math.max(end, s[j]); }
  }
  return sum;
}

test('walls: the traced faces run straight, not along the raster of the laser points', () => {
  let bends = 0, all = 0;
  for (const w of walls) if (w.id in FACES) { bends += backAndForth(w.pts); w.pts.forEach((p, i) => { if (i) all += Math.hypot(p.x - w.pts[i - 1].x, p.z - w.pts[i - 1].z); }); }
  assert.ok(all > 800, `${all.toFixed(0)} m of traced walls`);
  assert.ok(bends < all * 0.1, `${bends.toFixed(0)} m of ${all.toFixed(0)} bend back and forth`);
});

test('ground: the bank under the south end of the Pont Chauderon and the yard at the end of the Rue de Genève as the laser has them', () => {
  for (const [name, x, z, y] of [['beside the bridge, west', -822, -812, 481.9], ['under the bridge', -812, -806, 483.5], ['yard, Rue de Genève', -623, -967, 483.0], ['yard, its end', -626, -969, 482.9]]) {
    const g = hf.getHeight(x, z);
    assert.ok(Math.abs(g - y) < 0.6, `${name}: ground at ${g.toFixed(2)} m instead of ${y}`);
  }
});
