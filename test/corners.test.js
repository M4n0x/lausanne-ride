// The corner of the Rue du Maupas and the Place Chauderon, the wall round Mon-Repos, and mapped walls that the game left out (w19, reports 38, 39, 51).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { parseTrees, TREES_FILE, TYPE } from '../src/world/trees/format.js';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';

const faces = [];
for (const w of JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url)))).walls) {
  if (w.k === 'portal' || w.k === 'barrel') continue;
  for (let i = 0; i + 7 < w.p.length; i += 4) faces.push({ id: String(w.id), rail: !!w.r, a: w.p.slice(i, i + 4), b: w.p.slice(i + 4, i + 8) });
}
const props = parseProps(await assets.loadJSON(PROPS_FILE));

const along = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return { t, d: Math.hypot(x - ax - dx * t, z - az - dz * t) };
};
/** The nearest drawn retaining face within `reach` m: its distance, foot, top. */
const face = (x, z, reach = 0.5) => {
  let best = null;
  for (const f of faces) {
    const { t, d } = along(x, z, f.a[0], f.a[1], f.b[0], f.b[1]);
    if (d < reach && (!best || d < best.d)) best = { d, id: f.id, rail: f.rail, foot: f.a[2] + (f.b[2] - f.a[2]) * t, top: f.a[3] + (f.b[3] - f.a[3]) * t };
  }
  return best;
};
const between = ([ax, az], [bx, bz], step = 1) => {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / step);
  return Array.from({ length: n + 1 }, (_, i) => [ax + (bx - ax) * i / n, az + (bz - az) * i / n]);
};
const strip = (list, x, z) => list.reduce((m, s) => {
  for (let i = 0; i + 1 < s.pts.length; i++) m = Math.min(m, along(x, z, s.pts[i][0], s.pts[i][1], s.pts[i + 1][0], s.pts[i + 1][1]).d);
  return m;
}, Infinity);

test('Rue du Maupas: the pavement stands on a wall with a railing, 2.5 m over the yard', async () => {
  const hf = await Heightfield.load();
  for (const [x, z] of [...between([-554, -1114], [-522, -1082.3], 2), [-567.2, -1130.5], [-563.7, -1128.2], [-561, -1124.3], [-558, -1120]]) {
    const f = face(x, z, 0.8);
    assert.ok(f && f.id.startsWith('maupas-'), `a wall at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    assert.ok(f.top - f.foot > 1.4 && f.rail, `${f.id}: ${(f.top - f.foot).toFixed(1)} m high, with a railing`);
  }
  for (const [x, z] of [[-556, -1108], [-548, -1100], [-560, -1104]]) assert.ok(Math.abs(hf.getHeight(x, z) - 498.4) < 0.35, `yard at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
  for (const [x, z] of [[-553, -1118.5], [-545, -1109.5]]) assert.ok(hf.getHeight(x, z) > 500.7, `pavement at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}`);
});

test('Rue du Maupas: the garages under the pavement have a flat roof at its height', async () => {
  const { chunks, decode } = await loadBuildings();
  for (const [x, z, y] of [[-564, -1121, 501.36], [-561, -1121, 501.36], [-568.5, -1126, 502.05]]) {
    let top = -Infinity;
    for (const ch of chunks) {
      const { pos, idx, o, s } = decode(ch), at = (v, k) => o[k] + pos[4 * v + k] * s;
      for (let t = 0; t + 2 < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], ax = at(a, 0), az = at(a, 2), bx = at(b, 0), bz = at(b, 2), cx = at(c, 0), cz = at(c, 2);
        const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
        if (Math.abs(det) < 1e-3) continue;
        const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
        if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) top = Math.max(top, at(a, 1) + u * (at(b, 1) - at(a, 1)) + v * (at(c, 1) - at(a, 1)));
      }
    }
    assert.ok(Math.abs(top - y) < 0.3, `roof at ${x}, ${z}: ${top.toFixed(2)}`);
  }
});

test('Place Chauderon: the lawn ends at a low wall over the street, and the bus stop has its shelter', async () => {
  const hf = await Heightfield.load();
  for (const [x, z] of [[-529.8, -1051.95], [-525.1, -1050.2], [-520.1, -1048.75], [-514.6, -1048.7], [-510.5, -1050.5], [-506.4, -1053.4]]) {
    const f = face(x, z);
    assert.ok(f?.id === 'chauderon-jardin', `a wall at ${x}, ${z}`);
  }
  assert.ok(hf.getHeight(-518, -1052) - hf.getHeight(-520, -1045.5) > 1, 'the lawn lies over the street');
  assert.ok(props.shelters.some((s) => Math.hypot(s.x + 513.1, s.z + 1074.4) < 3), 'a shelter on the Rue du Maupas');
});

test('Place Chauderon: one conifer in the middle, the big trees on their mapped trunks', async () => {
  const trees = parseTrees(await assets.loadBinary(TREES_FILE)), near = (x, z, r) => trees.filter((t) => Math.hypot(t.x - x, t.z - z) < r);
  const middle = near(-506.45, -1061.7, 4);
  assert.deepEqual(middle.map((t) => [TYPE.PINE, TYPE.CEDAR].includes(t.type)), [true], 'one tree, a conifer');
  assert.ok(middle[0].height > 12);
  for (const [x, z, h] of [[-507.7, -1069.5, 12], [-509.7, -1053.5, 14], [-515.7, -1049.9, 18]]) assert.ok(near(x, z, 2.5).some((t) => t.height > h && t.radius > 3), `a tree of ${h} m at ${x}, ${z}`);
});

test('Parc de Mon-Repos: one wall along the avenue, without a gap from the main gate to the stairs', () => {
  const line = [[551.4, -517.2], [601.05, -486.4], [628.1, -469.95], [648.35, -457.6], [673.65, -442.1], [694.8, -429.2]];
  for (let i = 0; i + 1 < line.length; i++) {
    for (const [x, z] of between(line[i], line[i + 1])) {
      const f = face(x, z);
      assert.ok(f, `a wall at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      assert.ok(f.top - f.foot > 1.2, `${f.id} is ${(f.top - f.foot).toFixed(1)} m high at ${x.toFixed(1)}, ${z.toFixed(1)}`);
    }
  }
  assert.ok(!face(579, -530.5, 1), 'open where the path from the north runs in, level');
  assert.ok(face(638, -463.9).top - face(638, -463.9).foot > 3, 'twice as high under the terrace');
  for (const [x, z] of [[713, -417.8], [719.75, -413.15], [727, -409], [734.8, -404.4], [742.7, -400.2], [749.8, -396.4], [757, -392.95]]) assert.ok(face(x, z), `on along the Avenue des Mousquines at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  for (const [x, z] of [[701, -439.6], [713.7, -429.15]]) assert.ok(face(x, z), `up beside the stairs at ${x}, ${z}`);
});

test('mapped retaining walls whose step the survey shows are drawn', () => {
  const mapped = JSON.parse(fs.readFileSync(new URL('../pipeline/walls/mapped_faces.json', import.meta.url))), open = [];
  for (const [id, pts] of Object.entries(mapped)) {
    const [x, z] = pts[pts.length >> 1];
    if (!face(x, z, 1)) open.push(id);
  }
  assert.ok(Object.keys(mapped).length > 20);
  assert.deepEqual(open, []);
});

test('a mapped wall or fence a little inside a way stands at its edge, not nowhere', () => {
  for (const [x, z] of [[-508.9, -1359.5], [645.8, -1399.9], [585.7, -1209.2], [-602, -97], [-77.5, -1109.9], [622.1, -730.6]]) {
    const off = Math.min(strip(props.walls, x, z), face(x, z, 1.3)?.d ?? Infinity);      // (as a garden wall, or as the retaining wall it is where the ground breaks there)
    assert.ok(off < 1.3, `wall at ${x}, ${z}: ${off.toFixed(1)} m off`);
  }
  for (const [x, z] of [[-385.8, 316.9], [-522.9, -1236], [991.1, -1104.3], [853.6, -1154.2]])
    assert.ok(strip(props.fences, x, z) < 1.3, `fence at ${x}, ${z}: ${strip(props.fences, x, z).toFixed(1)} m off`);
});

test('the terrace south of the Palais de Rumine stands on its wall, and the square before it is level', async () => {
  const hf = await Heightfield.load();
  for (const [x, z] of [[-59, -980.3], [-63.4, -978], [-63.5, -974], [-63.6, -970], [-63.8, -966], [-64.1, -962], [-64.3, -959]]) {
    const f = face(x, z, 0.8);
    assert.ok(f && f.foot < 500.6 && f.top > 508, `a wall at ${x}, ${z}: ${f && `${f.foot.toFixed(1)} to ${f.top.toFixed(1)}`}`);
  }
  for (const [x, z, y] of [[-67, -977, 499.7], [-67, -971, 499.4], [-67, -965, 498.9], [-67.5, -959, 498.45], [-61, -975, 508.35], [-61, -965, 508.4]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.4, `ground at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});

/** The open side of a flight of stairs is a face too (the stair beside the Avenue Benjamin-Constant lies on its wall: 146, -538.5): from the ground beside it to its treads. */
const { flights: STAIRS } = JSON.parse(fs.readFileSync(new URL('../public/data/stairs/stairs.json', import.meta.url)));
function side(x, z) {
  for (const f of STAIRS) {
    let s0 = 0; const T = f.y.at(-2);
    for (let i = 2; i < f.p.length; i += 2) {
      const [ax, az, bx, bz] = f.p.slice(i - 2, i + 2), L = Math.hypot(bx - ax, bz - az), t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L, v = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / L, g = v > 0 ? f.r : f.l;
      if (t >= 0 && t <= L && g && Math.abs(Math.abs(v) - f.w / 2) < 0.6) {
        const s = s0 + t, u = (s / T) * (g.length - 1), k = Math.min(Math.floor(u), g.length - 2), n = f.y.findIndex((q, j) => j % 2 === 0 && q >= s) || 2;
        return { foot: g[k] + (g[k + 1] - g[k]) * (u - k), top: f.y[n - 1] + ((f.y[n + 1] - f.y[n - 1]) * (s - f.y[n - 2])) / (f.y[n] - f.y[n - 2]) };
      }
      s0 += L;
    }
  }
  return null;
}

test('walls that the laser shows as sheer steps, but that a tidying up had taken away', () => {
  const missing = [];
  for (const [x, z, foot, top] of [[1168.1, -644.5, 553.4, 556.4], [-99.3, -1305.8, 540.3, 543.2], [603.0, -1206.3, 562.4, 571.9], [501.0, -707.0, 525.5, 529.2], [309.6, -831.4, 502.5, 504.5],
    [595.6, -1502.3, 588.2, 590.6], [599.1, -958.8, 550.1, 552.3], [800.2, -1323.2, 585.3, 587.9], [-21.7, -1247.5, 517.1, 520.3], [341.7, -1207.5, 525.2, 527.6], [480.1, -1464.2, 543.1, 545.8],
    [-45.9, -1505.1, 521.3, 527.2], [151.0, -1401.5, 556.2, 559.3], [146.0, -538.5, 496.2, 498.7]]) {
    const f = face(x, z, 1.2) || side(x, z);
    if (!f || Math.min(f.top, top) - Math.max(f.foot, foot) < 0.6 * (top - foot)) missing.push(`${x}, ${z}: ${f ? `${f.foot.toFixed(1)} to ${f.top.toFixed(1)}` : 'none'}, measured ${foot} to ${top}`);
  }
  assert.deepEqual(missing, []);
});
