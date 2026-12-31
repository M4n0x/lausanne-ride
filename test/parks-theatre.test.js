// Parks and walls along the Avenue du Théâtre, and what was learnt there for every wall (w19).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseWalls } from '../src/world/walls/format.js';
import { parseCover, pieceAt, classAt, inRing, KIND, TILE_M } from '../src/world/terrain/cover.js';
import { parsePlants, shrubsOf } from '../src/world/grass/format.js';
import { pieces, edgeGap } from './spans.js';
import { parseTrees, TREES_FILE } from '../src/world/trees/format.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { clip, drawOver } from '../pipeline/cover/drawn.mjs';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url)), gz = (p) => zlib.gunzipSync(read(p)), json = (p) => JSON.parse(read(p));
const walls = parseWalls(JSON.parse(gz('public/data/walls/walls.json.gz')));
const segDist = (x, z, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a.x - dx * t, z - a.z - dz * t); };
const toWall = (w, x, z) => Math.min(...w.pts.slice(1).map((p, i) => segDist(x, z, w.pts[i], p)));

/** Metres of a line that bend left and right by more than 12 degrees within 4 m (pipeline/walls/even.py, zigzag). */
function zigzag(pts) {
  const P = pts.filter((p, i) => !i || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.05), s = [0], turn = [];
  for (let i = 1; i < P.length; i++) s.push(s[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  for (let i = 1; i + 1 < P.length; i++) {
    const a = Math.atan2(P[i].z - P[i - 1].z, P[i].x - P[i - 1].x), b = Math.atan2(P[i + 1].z - P[i].z, P[i + 1].x - P[i].x);
    turn[i] = ((((b - a) * 180) / Math.PI + 540) % 360) - 180;
  }
  let sum = 0, end = -1;
  for (let i = 1; i < turn.length; i++) if (Math.abs(turn[i]) > 12) for (let j = i + 1; j < turn.length && s[j] - s[i] <= 4; j++) {
    if (turn[i] * turn[j] < 0 && Math.abs(turn[j]) > 12) { sum += Math.max(0, s[j] - Math.max(s[i], end)); end = Math.max(end, s[j]); }
  }
  return sum;
}

test('walls run straight: hardly a metre bends back and forth (report 44; it was one in twenty)', () => {
  assert.ok(zigzag([[0, 0], [1, 0.3], [2, 0], [3, 0.3]].map(([x, z]) => ({ x, z }))) >= 1, 'the measure sees a zigzag');
  let bad = 0, all = 0;
  for (const w of walls.filter((q) => q.no !== -1)) { bad += zigzag(w.pts); w.pts.forEach((p, i) => { if (i) all += Math.hypot(p.x - w.pts[i - 1].x, p.z - w.pts[i - 1].z); }); }
  assert.ok(bad / all < 0.015, `${bad.toFixed(0)} m of ${all.toFixed(0)}`);      // (a line behind a house's own front is not seen: it follows the corners of the house)
});

// foot and top on the laser points of 2025, one point every 10 to 20 m
const MEASURED = {
  'Avenue du Théâtre, back of the pavement (46)': [[140.3, -512.3, 490.7, 491.4], [153.5, -504.6, 489.9, 490.6], [171.3, -494.3, 488.9, 489.6], [184.4, -486.7, 488.1, 488.9], [199.6, -477.7, 487.2, 487.8]],
  'Chemin des Magnolias, along the parking places (47)': [[215.5, -480, 487.1, 488.5], [221.1, -489.9, 488.2, 489.8], [227.1, -500, 489, 490.8], [240.5, -507.7, 489.7, 491.1], [252, -505.6, 490.2, 491.4]],
  'Avenue Benjamin-Constant, over the promenade (44)': [[171, -536.3, 496.5, 501], [183.7, -533.5, 496.7, 501.5], [198, -530.5, 496.8, 502.2], [208.1, -528.4, 496.9, 502.7]],
};
for (const [name, pts] of Object.entries(MEASURED)) test(`one wall on the measured line: ${name}`, () => {
  const on = pts.map(([x, z]) => walls.filter((w) => toWall(w, x, z) < 0.4));
  pts.forEach(([x, z, foot, top], i) => {
    assert.equal(on[i].length, 1, `${on[i].length} walls at ${x}, ${z}`);
    assert.equal(on[i][0], on[0][0], 'the same wall all along');
    assert.equal(walls.filter((w) => w !== on[0][0] && toWall(w, x, z) < 2).length, 0, `another wall beside it at ${x}, ${z}`);
    const p = on[i][0].pts.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b));
    assert.ok(p.yb < foot + 0.2 && p.yt > top - 0.35 && p.yt < top + 0.8, `at ${x}, ${z}: ${p.yb.toFixed(1)} to ${p.yt.toFixed(1)}, measured ${foot} to ${top}`);
  });
});

test('a railing stands on the wall under the Avenue Benjamin-Constant, all along (report 44)', () => {
  const rails = parseProps(json(`public/data/${PROPS_FILE}`)).fences.flatMap((f) => f.pts.slice(1).map((p, i) => [f.pts[i], p].map(([x, z]) => ({ x, z }))));
  for (const [x, z] of [[166, -537.3], [171, -536.3], [183.7, -533.5], [198, -530.5], [208.1, -528.4]]) assert.ok(rails.some(([a, b]) => segDist(x, z, a, b) < 0.6), `no railing at ${x}, ${z}`);
});

test('outlines drawn by hand are cut at the squares of the ground cover and win over the measured ones', () => {
  assert.deepEqual(clip([[0, 0], [4, 0], [4, 4], [0, 4]], 2, -1, 9, 9).map((p) => p.join()).sort(), ['2,0', '2,4', '4,0', '4,4']);
  const flat = gz('pipeline/cover/cover.bin.gz'), before = parseCover(flat);
  const cross = { k: 'paving', rgb: [1, 2, 3], p: [[120, -505], [130, -505], [130, -495], [120, -495]] };      // where four squares meet
  const after = parseCover(drawOver(flat, [cross]));
  assert.equal(after.pieces, before.pieces + 4);
  for (const [x, z] of [[121, -504], [129, -504], [129, -496], [121, -496], [124.8, -500.2]]) {
    assert.equal(classAt(after, x, z), KIND.paving);
    assert.deepEqual(pieceAt(after, x, z).rgb, [1, 2, 3]);
  }
  for (const [x, z] of [[118, -500], [132, -506], [-400, 300], [700, -200]]) assert.equal(classAt(after, x, z), classAt(before, x, z));
  for (const [t, ps] of after.tiles) for (const p of ps.slice(before.tiles.get(t)?.length ?? 0)) for (let i = 0; i < p.rings[0].length; i += 2) {
    assert.ok(p.rings[0][i] >= -1250 + (t % 20) * TILE_M - 0.01 && p.rings[0][i] <= -1250 + ((t % 20) + 1) * TILE_M + 0.01);
  }
});

test('no bush grows from a bed under an outline drawn on top of it', () => {
  const box = (kind, a, b) => ({ kind, rings: [Float32Array.of(a, a, b, a, b, b, a, b)] });
  assert.ok(shrubsOf([box(KIND.bed, 0, 10)], inRing).length > 20);
  assert.equal(shrubsOf([box(KIND.bed, 0, 10), box(KIND.grass, -1, 11)], inRing).length, 0);
  assert.ok(shrubsOf([box(KIND.grass, -1, 11), box(KIND.bed, 0, 10)], inRing).length > 20, 'a bed drawn on a lawn');
});

test('the garden over the Avenue du Théâtre has lawns, gravel paths, beds and bushes, no plane of slabs (report 46)', () => {
  const cover = parseCover(gz('public/data/terrain/cover.bin.gz'));
  const want = { grass: [[170, -503]], loose: [[170, -508.6]], bed: [[177, -503], [181.9, -500], [192, -498], [197, -490], [199, -484], [230, -508], [250, -508.3]], paving: [[185.4, -497]] };
  for (const [k, pts] of Object.entries(want)) for (const [x, z] of pts) assert.equal(classAt(cover, x, z), KIND[k], `${k} at ${x}, ${z}`);
  const plants = parsePlants(gz('public/data/grass/gardens.bin.gz')), near = (x0, x1, z0, z1, kind) => plants.filter((p) => p.kind === kind && p.x0 > x0 && p.x0 < x1 && p.z0 > z0 && p.z0 < z1);
  assert.ok(near(160, 210, -510, -475, 3).length >= 30, 'bushes in the garden');
  assert.ok(near(208, 260, -512, -476, 3).length >= 20, 'bushes on the bank over the Chemin des Magnolias (report 47)');
  assert.ok(near(186, 212, -465, -448, 3).length >= 20, 'bushes under the pavement (report 45)');
  assert.ok(near(164, 194, -466, -443, 1).length >= 10, 'clipped hedges round the open-air theatre');
  // the square itself is no paved area: no triangle of one over its lawn and beds
  const buf = gz('public/data/roads/areas.bin.gz'), ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), dv = new DataView(ab), groups = dv.getInt32(0, true);
  for (let g = 0, off = 4 + groups * 12; g < groups; g++) {
    const nv = dv.getInt32(8 + g * 12, true), nt = dv.getInt32(12 + g * 12, true), xz = new Int16Array(ab.slice(off, off + nv * 4));
    off += nv * 4 + ((nv * 4) % 4);
    const idx = new Uint32Array(ab.slice(off, off + nt * 12));
    off += nt * 12;
    for (let t = 0; t < nt; t++) {
      const tri = [...idx.subarray(t * 3, t * 3 + 3)].flatMap((k) => [xz[k * 2] / 20, xz[k * 2 + 1] / 20]);
      for (const [x, z] of [[170, -503], [177, -503], [192, -498], [200, -495]]) assert.ok(!inRing(tri, x, z), `paved at ${x}, ${z}`);
    }
  }
});

test('no bush of the drawn gardens stands in a basin or on a path', () => {
  const ways = json('public/data/roads/roads.json').ways.filter((w) => !w.tunnel && !w.area).flatMap((w) => pieces(w)).filter((p) => p.x0 > 100 && p.x0 < 300 && p.z0 > -600 && p.z0 < -380);
  const g = json('pipeline/cover/theatre.json'), basin = [184.2, -506.4, 188.7, -506.4, 188.7, -503.6, 184.2, -503.6];
  for (const [x, z, h, w] of g.shrubs) {
    assert.ok(!inRing(basin, x, z), `bush in the basin at ${x}, ${z}`);
    assert.ok(ways.every((p) => edgeGap(p, x, z) > 0.2), `bush on a path at ${x}, ${z}`);
    assert.ok(h >= 0.5 && h <= 3 && w >= 0.8 && w <= 2.5);
  }
  for (const p of g.pieces) assert.ok(KIND[p.k] && p.p.length >= 3 && p.rgb.every((v) => v >= 0 && v < 256), p.n);
});

test('every node of the ways is at one place: numbers given to added points are used once (the robot rode through houses)', () => {
  const at = new Map(), far = [];
  for (const w of json('public/data/roads/roads.json').ways) w.nodes.forEach((n, k) => {
    const x = w.pts[2 * k], z = w.pts[2 * k + 1], o = at.get(n);
    if (!o) at.set(n, [x, z]); else if (Math.hypot(o[0] - x, o[1] - z) > 10) far.push(`${n} of ${w.id}`);
  });
  assert.equal(far.length, 0, far.slice(0, 5).join(', '));
});

test('measured trees stand on a terrace behind its wall and in a row between two roads (they were dropped there)', () => {
  const buf = gz(`public/data/${TREES_FILE}`), trees = parseTrees(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  for (const [x, z, where] of [[239.2, -456.4, 'Avenue du Théâtre, the row: four trees on the photo and in the laser, 8 m apart'], [246.7, -452.4, 'the row'], [254.2, -447.5, 'the row'], [261.6, -443.2, 'the row'], [184.5, -509, 'terrace over the garden: the last crown of the clipped row, which ends at x 186.5 in the laser and on the photo'], [192.4, -534, 'Avenue Benjamin-Constant']]) {
    assert.ok(trees.some((t) => Math.hypot(t.x - x, t.z - z) < 1.6), `no tree at ${x}, ${z} (${where})`);
  }
  assert.ok(trees.filter((t) => t.x > 125 && t.x < 262 && t.z > -560 && t.z < -430).length >= 80, 'trees round the parks (the laser has 88)');
});

test('mapped walls and fences may stand at the edge of a way they run along (pipeline/props/build.py, in_the_way)', () => {
  const p = json(`public/data/${PROPS_FILE}`), all = p.stats.pieces_kept + p.stats.pieces_skipped_corridor;
  assert.ok(p.stats.pieces_kept / all > 0.66, `${p.stats.pieces_kept} of ${all} pieces (0.59 with 0.55 m beside every way)`);
});

test('the open-air theatre of the Promenade Jean Villard-Gilles: rows of steps round the stage, white parasols beside it (report 45)', () => {
  const seats = parseProps(json(`public/data/${PROPS_FILE}`)).park.filter((o) => o.kind === 'seatWall' && Math.hypot(o.x - 179.4, o.z + 447.5) < 14);
  assert.ok(seats.length >= 58, `${seats.length} of 64 blocks`);
  const rows = new Set(seats.map((o) => Math.round(Math.hypot(o.x - 179.4, o.z + 447.5))));
  assert.ok(rows.size >= 5, [...rows].join());
  const para = json('public/data/venues/venues.json').parasols.filter((q) => q[0] > 186 && q[0] < 208 && q[1] > -453 && q[1] < -430);
  assert.ok(para.length >= 6, `${para.length} parasols`);
});
