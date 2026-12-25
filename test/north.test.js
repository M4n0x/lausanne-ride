// The north of the old town as the laser survey of 2025 found it (w19): Rue des Deux-Marchés (report 43) and ground the survey of 2021 has wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assets from '../src/core/assets.js';
import { CONFIG } from '../src/core/config.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { parseWalls } from '../src/world/walls/format.js';
import { pieces, edgeGap } from './spans.js';
import { registerColliders as registerWalls } from '../src/world/walls/colliders.js';
import { registerColliders as registerBuildings } from '../src/world/buildings/colliders.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))));
const walls = parseWalls(json);
const hf = await Heightfield.load();

// u along the street into the passage, v to the right of it (pipeline/walls/north.py)
const at = (u, v) => [-19.1 + u * 0.4256 + v * 0.9049, -1123.3 - u * 0.9049 + v * 0.4256];
const ground = (u, v) => hf.getHeight(...at(u, v));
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

test('Rue des Deux-Marchés: ramp, pavement, terrace, garden courts, walkway and shops at their measured levels (report 43)', () => {
  // [u, v, height], medians of the laser's ground points (the pavement comes down to the street's level over the last 6 m before the tunnel)
  for (const [u, v, y] of [[-3, -3, 500.5], [-3, 0, 500.5], [-10, 0, 500.7], [-14, -3, 500.7], [-14, 2, 500.75], [-10, 5, 501.1],
    [-3, 9, 504.7], [-10, 9, 504.6], [-4, -8, 501.1], [-8, -15, 501.1], [-8, -22, 501.1], [-4, -28.5, 501.1], [-8, -38, 501.1],
    [5, -12, 504.85], [5, -4.5, 504.85], [5, 0, 504.85], [5, 3, 504.85], [3, -20, 504.85], [3, -12, 504.85], [3, -3, 504.85], [3, 0.5, 504.85], [9, -20, 508.1], [9, 0, 508.1],
    [28, 0, 500.4], [30, 3, 500.4]]) {
    assert.ok(Math.abs(ground(u, v) - y) < 0.35, `u ${u}, v ${v}: ${ground(u, v).toFixed(2)}, measured ${y}`);
  }
});

test('Rue des Deux-Marchés: the walls beside the ramp are straight and without a gap', () => {
  for (const [name, v, u0, u1, step] of [['gallery', -4.55, -15.5, 0, 0], ['terrace', 6.35, -16, -1, 2.5]]) for (let u = u0; u <= u1; u += 0.5) {
    const [x, z] = at(u, v);
    assert.ok(toWall(x, z) < 0.25, `${name}: no wall at u ${u}`);
    if (step) assert.ok(ground(u, v + 0.8) - ground(u, v - 0.8) > step, `${name}: ${(ground(u, v + 0.8) - ground(u, v - 0.8)).toFixed(2)} m of step at u ${u}`);
  }
});

test('Rue des Deux-Marchés: street and garden path run on level under walkway, shops and house, which stay above', async () => {
  const world = new CollisionWorld(hf);
  await registerWalls(world, { assets: { loadJSON: async () => json } });
  await registerBuildings(world, { assets, heightfield: hf, config: CONFIG });
  for (const [name, v0, v1, y] of [['street', -3, 4.5, 500.45], ['path', -28.2, -27.6, 501.1]]) for (const v of [v0, (v0 + v1) / 2, v1]) {
    let h = y;
    for (let u = -3; u <= 29; u += 0.5) {
      const [x, z] = at(u, v), g = world.groundAt(x, z, h + 0.3);
      assert.ok(Math.abs(g.y - h) < 0.5 && Math.abs(g.y - y) < 0.8, `${name}: ground at ${g.y.toFixed(2)} at u ${u}, v ${v}`);
      assert.ok(!world.collide(x, z, 0.3, g.y).hit, `${name}: something in the way at u ${u}, v ${v}`);
      h = g.y;
    }
  }
  for (const v of [-20, -8, -2, 2, 5]) assert.ok(Math.abs(world.groundAt(...at(3, v)).y - 504.85) < 0.35, `walkway at v ${v}: ${world.groundAt(...at(3, v)).y.toFixed(2)}`);
});

test('the gallery round the garden courts has its roof, the courts stay open', async () => {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  const buf = new Uint8Array(await assets.loadBinary('buildings/buildings.bin.gz'));
  const len = new DataView(buf.buffer, buf.byteOffset).getUint32(4, true), blob = buf.subarray(8 + len);
  const roof = [];      // triangles between 503.7 and 504.4 m near the gallery, as [u, v] corners
  for (const c of JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + len))).chunks) {
    const pos = new Uint16Array(c.verts * 4), idx = new Uint32Array(c.tris * 3), of = (r) => blob.subarray(r[0], r[0] + r[1]);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, of(c.pos));
    const p = (i) => [0, 1, 2].map((k) => c.origin[k] + pos[4 * i + k] * c.scale);
    if (Math.abs(c.origin[0] + 128 + 40) > 400) continue;
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, 4, of(c.idx));
    for (let t = 0; t < idx.length; t += 3) {
      const q = [p(idx[t]), p(idx[t + 1]), p(idx[t + 2])];
      if (q.some(([x, y, z]) => y < 503.7 || y > 504.4 || Math.hypot(x + 38, z + 1130) > 40)) continue;
      roof.push(q.map(([x, , z]) => [(x + 19.1) * 0.4256 - (z + 1123.3) * 0.9049, (x + 19.1) * 0.9049 + (z + 1123.3) * 0.4256]));
    }
  }
  const covered = (u, v) => roof.some((q) => {
    const s = q.map(([a, b], i) => { const [c, d] = q[(i + 1) % 3]; return (c - a) * (v - b) - (d - b) * (u - a); });
    return Math.max(...s.map(Math.abs)) > 1e-3 && (Math.min(...s) >= -1e-6 || Math.max(...s) <= 1e-6);
  });
  for (const [u, v] of [[-14, -20], [-14, -10], [-14, -40], [-8, -28.5], [-3, -28.5], [-8, -7], [-2, -7]]) assert.ok(covered(u, v), `no roof at u ${u}, v ${v}`);
  for (const [u, v] of [[-6, -18], [-6, -38], [-6, 0]]) assert.ok(!covered(u, v), `a roof at u ${u}, v ${v}`);
});

// Faces of walls as the laser has them, off the 2 m grid by 1 to 3.5 m before (pipeline/walls/north_faces.json): [line, least step], low side on the right
const FACES = {
  'wall over the footway 63873752': [[[-10.94, -1484], [-12.1, -1476], [-13.1, -1467], [-12.7, -1460], [-11.5, -1454]], 2],
  'garden over the Place du Tunnel': [[[133.7, -1226.75], [130.6, -1224.75], [126.7, -1222.75], [122.5, -1220.75], [119.2, -1218.75]], 2.2],
  'terrace over the Avenue Davel': [[[-219.1, -1374.6], [-225.4, -1379.75], [-230.6, -1383.7]], 0.7],
};
test('walls stand where the laser of 2025 has their face', () => {
  for (const [name, [line, step]] of Object.entries(FACES)) for (let k = 1; k < line.length; k++) {
    const [ax, az] = line[k - 1], [bx, bz] = line[k], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let s = 0.5; s < L; s += 1) {
      const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L;
      assert.ok(toWall(x, z) < 0.35, `${name}: no wall at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      const up = hf.getHeight(x - nx * 0.9, z - nz * 0.9) - hf.getHeight(x + nx * 0.9, z + nz * 0.9);
      assert.ok(up > step, `${name}: ${up.toFixed(2)} m of step at (${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
  }
});

// [x, z, height]: what the survey of 2021 has 0.6 to 4.5 m off (pipeline/terrain/laser25.json, areas nord-*), and two ways the grade limit held 1.1 m off
const GROUND = [[-148.25, -1123.25, 517.6], [-147.25, -1124.25, 517.57], [-145.25, -1125.25, 517.57], [-59.25, -1109.25, 500.2], [-49.25, -1104.25, 500.14],
  [-135.25, -1107.25, 512.41], [138, -1296, 528.05], [142, -1296, 528.1],
  [-196, -1361, 534.8], [174, -1333.5, 541.86], [178.5, -1344.2, 544.9]];
test('ground: as the laser of 2025 found it north of the Riponne', () => {
  for (const [x, z, y] of GROUND) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.35, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});

test('no lane runs into the walls set at the laser\'s face: moved to the middle, as wide as there is room', () => {
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways.filter((w) => [375436471, 61427082, 47008038].includes(w.id));
  assert.equal(ways.length, 3);
  for (const w of ways) assert.ok(w.e, `${w.id}: its measured edges are not used`);        // (they are lost when its line moves and the record does not follow)
  const mine = json.walls.filter((w) => /^(tunnel|nord)-/.test(w.id)), bad = [];
  assert.ok(mine.length >= 10, `${mine.length} walls`);
  for (const r of ways) for (const p of pieces(r)) for (const w of mine) for (let i = 0; i < w.p.length; i += 4) {
    const d = edgeGap(p, w.p[i], w.p[i + 1]);
    if (d < -0.1) bad.push(`${w.id} ${(-d).toFixed(2)} m inside the edge of ${r.id} at (${w.p[i]}, ${w.p[i + 1]})`);
  }
  assert.deepEqual(bad, []);
});
