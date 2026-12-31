// w20y: the mapped walls are as high as the laser points of 2025 have them (pipeline/props/wall_heights.py). The map gives no height: all of them stood 1.4 m high,
// on terraces that end flush, round lawns with a kerb, and along the railway, where noise barriers of concrete are 2.5 to 3.3 m high.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { parseProps, groundStrip, LIP, NOISE, CONCRETE } from '../src/world/props/format.js';
import { buildWalls, buildFences, levelCoping } from '../src/world/props/strips.js';
import { turned } from './turned.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const hf = await Heightfield.load(), ground = (x, z) => hf.getHeight(x, z), raw = read('../public/data/props/props.json'), props = parseProps(raw), measured = read('../pipeline/props/wall_heights.json');
const CELL = 8, grid = new Map(), key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
for (const w of props.walls) {
  const { segments } = groundStrip(w.pts, ground), caps = levelCoping(segments);
  segments.forEach((s, i) => { for (const k of new Set([key(s.ax, s.az), key(s.bx, s.bz), key((s.ax + s.bx) / 2, (s.az + s.bz) / 2)])) (grid.get(k) ?? grid.set(k, []).get(k)).push({ w, s, cap: caps[i] }); });
}
/** the wall of the game nearest to (x, z), within r: { w, top } */
function wallAt(x, z, r = 0.5) {
  let best = null;
  for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const { w, s, cap } of grid.get(key(x + i * CELL, z + j * CELL)) ?? []) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz))), d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
    if (d < r && (!best || d < best.d)) best = { d, w, top: cap[0] + (cap[1] - cap[0]) * t + w.height + LIP };
  }
  return best;
}
const BARRIERS = ['1022365741', '1344800810', '1344800805', '1344800823'];

test('garden walls: as high as the laser has them', () => {
  const off = []; let n = 0;
  for (const [way, rows] of Object.entries(measured)) for (const [x, z, foot, top] of rows) {
    if (top - foot < 0.3) continue;
    const g = wallAt(x, z); if (!g || Math.abs(ground(x, z) - foot) > 0.5) continue;      // (left out for a reason of its own, or the ground of the game is another one here)
    n++; if (Math.abs(g.top - top) > 0.3) off.push(`${way} (${x}, ${z}): ${g.top.toFixed(2)} for ${top}`);
  }
  assert.ok(n > 1300, `${n} m compared`);
  assert.ok(off.length < n * 0.06, `${off.length} of ${n} m: ${off.filter((_, i) => i % 40 === 0).slice(0, 12).join('; ')}`);
});

test('garden walls: none where the ground of the higher side runs up to the edge', () => {
  const there = []; let n = 0;
  for (const [way, rows] of Object.entries(measured)) for (const [x, z, foot, top] of rows) {
    if (top > foot) continue;
    n++; const g = wallAt(x, z); if (g && g.top > foot + 0.45 && g.w.height > 0.35) there.push(`${way} (${x}, ${z}): ${(g.top - foot).toFixed(2)} m`);
  }
  assert.ok(n > 2500, `${n} m`);
  assert.ok(there.length < n * 0.04, `${there.length} of ${n} m: ${there.filter((_, i) => i % 40 === 0).slice(0, 12).join('; ')}`);
});

test('the railway has its noise barriers: 1 km, 2.5 to 3.3 m high', () => {
  const N = props.walls.filter((w) => w.noise), m = N.reduce((s, w) => s + w.pts.slice(1).reduce((t, b, k) => t + Math.hypot(b[0] - w.pts[k][0], b[1] - w.pts[k][1]), 0), 0);
  assert.ok(m > 950, `${m.toFixed(0)} m`);
  let n = 0; const off = [];
  for (const way of BARRIERS) for (const [x, z, foot, top] of measured[way]) {
    if (top - foot < 2) continue;
    n++; const g = wallAt(x, z, 0.9); if (!g?.w.noise || Math.abs(g.top - top) > 0.5) off.push(`(${x}, ${z}): ${g ? g.top.toFixed(2) : 'none'} for ${top}`);
  }
  assert.ok(n > 900 && off.length < n * 0.08, `${off.length} of ${n} m: ${off.filter((_, i) => i % 10 === 0).slice(0, 12).join('; ')}`);
});

test('a noise barrier: panels of concrete between posts of steel, never more than 5 m apart', () => {
  const p = parseProps({ ...raw, fences: [], walls: [[NOISE + 30, 0, 0, 120, 0, 230, 0], [CONCRETE + 14, 0, 0, 30, 0], [9, 0, 0, 30, 0]] }).walls;
  assert.deepEqual(p.map((w) => [+w.height.toFixed(3), w.noise, w.concrete]), [[3, true, false], [1.4, false, true], [0.9, false, false]]);
  const posts = new Set(); let tris = 0, high = 0;
  for (const c of buildWalls([p[0]], () => 0).values()) for (let i = 0; i < c.pos.length; i += 9) {
    tris++; const x = (c.pos[i] + c.pos[i + 3] + c.pos[i + 6]) / 3; high = Math.max(high, c.pos[i + 1], c.pos[i + 4], c.pos[i + 7]);
    if (c.surf[(i / 3) * 4 + 1] > 0.5) posts.add(Math.round(x * 2) / 2);
  }
  const at = [...posts].sort((a, b) => a - b);
  assert.ok(at[0] < 0.6 && at.at(-1) > 22.4 && at.every((x, i) => !i || x - at[i - 1] <= 5.1), `posts at ${at}`);
  assert.ok(high > 2.95 && high < 3.2, `${high} m high`); assert.ok(tris < 160, `${tris} triangles for 23 m`);
});

test('walls, barriers, fences and balustrades: no face is drawn inside out (w30: one looked into every wall at its open end)', () => {
  const M = { walls: buildWalls(props.walls.filter((w) => !w.noise), ground), barriers: buildWalls(props.walls.filter((w) => w.noise), ground), fences: buildFences(props.fences, ground) };
  const bad = Object.entries(M).flatMap(([k, chunks]) => [...chunks.values()].map((c) => `${k}: ${turned({ position: c.pos, normal: c.nor }, 2)}`)).filter((t) => !/: 0 of/.test(t));
  assert.ok(!bad.length, `in ${bad.length} parts: ${bad.slice(0, 6).join(' | ')}`);
});
