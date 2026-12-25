// The south-east of the map, down to Ouchy, on the classified laser points of 2025 (w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';

const path = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const walls = JSON.parse(zlib.gunzipSync(fs.readFileSync(path('public/data/walls/walls.json.gz')))).walls
  .filter((w) => w.k !== 'barrel').map((w) => ({ ...w, pts: Array.from({ length: w.p.length / 4 }, (_, i) => w.p.slice(4 * i, 4 * i + 4)) }));
const faces = JSON.parse(fs.readFileSync(path('pipeline/walls/southeast_faces.json')));
const hf = await Heightfield.load(), at = (x, z) => hf.getHeight(x, z);

/** Points along a line every `step` m, with its unit normal to the right. */
function* along(pts, step = 1) {
  for (let k = 1; k < pts.length; k++) {
    const [ax, az] = pts[k - 1], [bx, bz] = pts[k], L = Math.hypot(bx - ax, bz - az);
    for (let s = step / 2; s < L; s += step) yield { x: ax + (bx - ax) * s / L, z: az + (bz - az) * s / L, nx: -(bz - az) / L, nz: (bx - ax) / L };
  }
}
/** Distance of (x, z) to the nearest of the walls `list`. */
function toWall(x, z, list = walls) {
  let best = Infinity;
  for (const { pts } of list) for (let i = 1; i < pts.length; i++) {
    const [ax, az] = pts[i - 1], dx = pts[i][0] - ax, dz = pts[i][1] - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// low side on the right; [line, least step from foot to top in m]
const LINES = {
  'terrace over the Avenue d’Ouchy': [[[-73.6, -172], [-72.86, -175.9], [-68.7, -195.4], [-62.9, -221.8], [-57.1, -248.2]], 5],
  'Avenue des Alpes over the yards': [[[530.9, 35.9], [545.4, 33.3], [550.4, 32.6], [554.2, 31.8], [558.1, 30.9], [571, 28.8], [577.8, 27.3], [582.8, 26.1]], 2.4],
};
test('walls: the terrace over the Avenue d’Ouchy and the south side of the Avenue des Alpes stand in one line without a gap (w19)', () => {
  for (const [name, [line, step]] of Object.entries(LINES)) for (const p of along(line)) {
    const where = `(${p.x.toFixed(1)}, ${p.z.toFixed(1)})`, up = at(p.x - p.nx * 0.8, p.z - p.nz * 0.8) - at(p.x + p.nx * 0.8, p.z + p.nz * 0.8);
    assert.ok(toWall(p.x, p.z) < 0.35, `${name}: no wall at ${where}`);
    assert.ok(up > step, `${name}: ${up.toFixed(2)} m of step at ${where}`);
  }
});

test('walls: those of the south-east stand on the face the laser found, not beside it (w19)', () => {
  let n = 0; const off = [];
  for (const [name, [, , pts]] of Object.entries(faces)) for (const p of along(pts)) { n++; const d = toWall(p.x, p.z); if (d > 0.5) off.push(`${name} ${d.toFixed(1)}`); }
  // (some give way to a path that is mapped on them, or end at a stair)
  assert.ok(n > 5000 && off.length < 0.08 * n, `${off.length} of ${n} m: ${off.slice(0, 12).join('; ')}`);
});

test('walls: none measured twice in the south-east (w19)', () => {
  const twice = [];
  for (const [name, [, , pts]] of Object.entries(faces)) {
    const P = [...along(pts, 0.5)];
    for (const [other, [, , q]] of Object.entries(faces)) if (other !== name && P.filter((p) => toWall(p.x, p.z, [{ pts: q }]) < 0.5).length > 0.6 * P.length) twice.push(`${name} on ${other}`);
  }
  assert.deepEqual(twice, []);
});

test('walls: none on an even bank, none at a front right behind another wall (w19)', () => {
  const cliffs = walls.filter((w) => w.id === 'cliff' && !w.g), fronts = walls.filter((w) => w.id === 'cliff' && w.g);
  for (const [x, z] of [[532, 623], [589, -28], [566, -19], [1235, -486]]) assert.ok(toWall(x, z, cliffs) > 2.5, `wall on the bank at (${x}, ${z})`);
  for (const [x, z] of [[1002, -93], [1090, -285], [1219, -100], [654, -190], [694, -166], [711, -158]]) assert.ok(toWall(x, z, fronts) > 2.5, `wall behind the wall at (${x}, ${z})`);
});

test('ground: a terrace over an open stair keeps its level, streets under the railway stay down (w19)', () => {
  // [x, z, height]
  for (const [x, z, y] of [[3, -421, 476.4], [831, 203, 432.4]]) assert.ok(Math.abs(at(x, z) - y) < 0.4, `(${x}, ${z}): ${at(x, z).toFixed(2)}, surveyed ${y}`);
});

test('stairs: a flight whose end the laser hardly saw goes on to the street (w19: they ended on a landing 4 m over it, or 1.6 m under it)', () => {
  const flights = new Map(JSON.parse(fs.readFileSync(path('public/data/stairs/stairs.json'))).flights.map((f) => [f.id, f]));
  // id, a point on the street just past the last tread
  for (const [id, x, z] of [[168244576, 100.9, 468.3], [251218705, -163.0, -412.5]]) {
    const y = flights.get(id).y.at(-1); assert.ok(Math.abs(y - at(x, z)) < 0.3, `${id}: last tread ${y}, street ${at(x, z).toFixed(2)}`);
  }
});

test('ways: none of the south-east runs across a measured wall (w19)', () => {
  // (on the lines as measured: the walls as drawn are open wherever a way crosses them, so the ramp or lane hangs over the step there)
  const cut = ([ax, az], [bx, bz], [cx, cz], [dx, dz]) => {
    const s = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
    return s(ax, az, bx, bz, cx, cz) !== s(ax, az, bx, bz, dx, dz) && s(cx, cz, dx, dz, ax, az) !== s(cx, cz, dx, dz, bx, bz);
  };
  const ways = JSON.parse(fs.readFileSync(path('public/data/roads/roads.json'))).ways
    .filter((w) => !w.bridge && !w.tunnel && !w.area && !['platform', 'corridor', 'elevator'].includes(w.kind));
  const across = [];
  for (const w of ways) for (let i = 2; i < w.pts.length; i += 2) {
    const a = [w.pts[i - 2], w.pts[i - 1]], b = [w.pts[i], w.pts[i + 1]];
    for (const [name, [, , pts]] of Object.entries(faces)) for (let k = 1; k < pts.length; k++) if (cut(a, b, pts[k - 1], pts[k])) across.push(`${w.id} ${w.kind} across ${name}`);
  }
  assert.deepEqual(across, []);
});

test('walls: the pavement of the Avenue Benjamin-Constant that stands out over the square ends in a wall at its outer edge, its garage ramp behind it (w19)', () => {
  // photo of 2023, laser of 2025 (it sees the square under the pavement too): [x, z, height] on the pavement, in the square, on the ramp
  for (const [what, x, z, y] of [['pavement', 254, -528.2, 504.7], ['pavement', 262, -529.6, 504.5], ['pavement', 268, -530.6, 504.2],
    ['square', 254, -525.4, 495.4], ['square', 262, -526.9, 495.4], ['square', 268, -528.0, 495.5], ['ramp', 254, -531.6, 502.2], ['ramp', 262, -532.9, 503.3]]) {
    assert.ok(Math.abs(at(x, z) - y) < 0.6, `${what} (${x}, ${z}): ${at(x, z).toFixed(1)} instead of ${y}`);
  }
});
