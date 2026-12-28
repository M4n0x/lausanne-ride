// w20: low walls and fences between the pavement and the front gardens (pipeline/props/borders.py, measured on the laser points of 2025).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseProps, footOf, ONWALL, LIP } from '../src/world/props/format.js';
import { buildFences } from '../src/world/props/strips.js';

const read = (f) => JSON.parse(fs.readFileSync(new URL(f, import.meta.url)));
const raw = read('../public/data/props/props.json'), props = parseProps(raw), list = read('../pipeline/props/borders.json'), not = read('../pipeline/props/borders-not.json');
const off = (x, z, [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const near = (strips, x, z, r) => strips.filter((s) => s.pts.slice(1).some((b, k) => off(x, z, s.pts[k], b) < r));
const metres = (strips) => strips.reduce((m, s) => m + s.pts.slice(1).reduce((n, b, k) => n + Math.hypot(b[0] - s.pts[k][0], b[1] - s.pts[k][1]), 0), 0);

// seen on street photos of 2024 or the aerial photo of 2023: x, z, kind, height over the pavement, m
const PLACES = [
  [959, -173, 'fence', 1.3], [908, -160, 'fence', 1.2], [1055, 603, 'fence', 1.4], [-721, 40, 'fence', 1.0], [392, -105, 'wall', 0.4], [595, -1079, 'wall', 0.6],
  [-1084, -66, 'wall', 0.8], [443, 434, 'wall', 0.6], [1027, -478, 'wall', 0.5], [886, 296, 'wall', 0.9], [530, -921, 'wallfence', 1.5], [281, 678, 'wallfence', 1.7]];

test('twelve places known from photos have their wall or fence, as high as it is', () => {
  for (const [x, z, kind, h] of PLACES) {
    const wall = near(props.walls, x, z, 2), fence = near(props.fences, x, z, 2), at = `${kind} at (${x}, ${z})`;
    const top = kind === 'wall' ? wall.map((s) => s.height + LIP) : fence.filter((s) => !!s.base === (kind === 'wallfence')).map((s) => s.base + s.height);
    assert.ok(top.some((v) => Math.abs(v - h) < 0.26), `${at}: ${h} m, there: ${top.map((v) => v.toFixed(2))}`);
    if (kind === 'wallfence') assert.ok(wall.some((s) => s.height > 0.1 && s.height < 0.9), `${at}: its low wall`);
  }
});

test('several kilometres of them, each a line of its own', () => {
  assert.ok(list.length > 500);
  for (const [kind, w, h, ...p] of list) assert.ok(['wall', 'wallfence', 'fence'].includes(kind) && p.length >= 4 && p.length % 2 === 0 && h >= 0.3 && h <= 2.4 && w <= h, JSON.stringify([kind, w, h, ...p]).slice(0, 90));
  const { borders_m_wall: a = 0, borders_m_wallfence: b = 0, borders_m_fence: c = 0 } = raw.stats;
  assert.ok(a > 1000 && b > 500 && c > 900, `walls ${a}, fences on walls ${b}, fences ${c} m`);
  assert.ok(metres(props.fences.filter((s) => s.base)) > 450);
});

test('none where the laser saw the works of 2025 or something else', () => {
  for (const [x, z, r, what] of not.places) for (const [, , , ...p] of list) assert.ok(Math.hypot((p[0] + p.at(-2)) / 2 - x, (p[1] + p.at(-1)) / 2 - z) > r * 0.6, `${what} at (${x}, ${z})`);
  const G = read('../public/data/roads/roads.json').ways.filter((w) => !w.tunnel && not.streets.some(([n]) => n === w.name));
  assert.ok(G.length > 5);
  const strips = list.map(([, , , ...p]) => ({ pts: Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]) }));
  const inside = strips.filter((s) => { const [a, b] = [s.pts[0], s.pts.at(-1)], x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2; return G.some((w) => { for (let i = 0; i + 3 < w.pts.length; i += 2) if (off(x, z, w.pts.slice(i, i + 2), w.pts.slice(i + 2, i + 4)) < 9) return true; return false; }); });
  assert.ok(metres(inside) < 25, `${metres(inside).toFixed(0)} m on the Rue de Genève`);
});

test('none across the path to a house door', () => {
  const doors = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/terrain/doorpaths.json.gz', import.meta.url)))).paths;
  const cross = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b); };
  const low = [...props.fences.filter((s) => s.base), ...props.walls.filter((s) => list.some(([k, , h, ...p]) => k === 'wall' && Math.abs(h - 0.1 - s.height) < 0.06 && near([s], p[0], p[1], 0.3).length))], bad = [];
  assert.ok(low.length > 150);
  for (const [, ...p] of doors) for (let i = 0; i + 3 < p.length; i += 2) {
    const a = [p[i], p[i + 1]], b = [p[i + 2], p[i + 3]];
    for (const s of low) if (Math.abs(s.pts[0][0] - a[0]) < 60 && Math.abs(s.pts[0][1] - a[1]) < 60) s.pts.slice(1).forEach((q, k) => { if (cross(a, b, s.pts[k], q)) bad.push(a.map((v) => v.toFixed(1)).join(', ')); });
  }
  assert.deepEqual(bad, []);
});

test('an iron fence on a low wall: one number for both, the fence begins on top of the wall', () => {
  const p = parseProps({ ...raw, walls: [], fences: [[ONWALL + 615, 0, 0, 30, 0]] }), [w] = p.walls, [f] = p.fences;
  assert.ok(Math.abs(w.height + LIP - 0.6) < 1e-9 && Math.abs(f.base - 0.6) < 1e-9 && Math.abs(f.height - 0.9) < 1e-9 && !f.chainlink && !f.hung && !f.balustrade);
  assert.equal(footOf(f, () => 5)(1, 1), 5.6);
  const ys = [...buildFences([f], () => 5).values()][0].pos.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) > 6.49 && Math.max(...ys) < 6.6 && Math.min(...ys) > 5.4, `${Math.min(...ys)} to ${Math.max(...ys)}`);
});

test('none is the side of a car that stood in a painted place', () => {
  const places = read('../pipeline/roads/street_survey.json').stalls.flatMap(([, , L, W, ...q]) => Array.from({ length: q.length / 3 }, (_, i) => [q[3 * i], q[3 * i + 1], (q[3 * i + 2] * Math.PI) / 180, L, W]));
  assert.ok(places.length > 4000);
  const inside = (x, z) => places.some(([a, b, h, L, W]) => Math.abs(x - a) < 9 && Math.abs(z - b) < 9 && Math.abs((x - a) * Math.sin(h) - (z - b) * Math.cos(h)) < L / 2 + 0.3 && Math.abs((x - a) * Math.cos(h) + (z - b) * Math.sin(h)) < W / 2 + 0.3);
  const bad = list.filter(([, , , ...p]) => {
    let n = 0, all = 0;
    for (let i = 0; i + 3 < p.length; i += 2) { const k = Math.max(1, Math.round(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 0.25)); for (let j = 0; j < k; j++, all++) n += inside(p[i] + ((p[i + 2] - p[i]) * (j + 0.5)) / k, p[i + 1] + ((p[i + 3] - p[i + 1]) * (j + 0.5)) / k); }
    return n > 0.7 * all;
  });
  assert.deepEqual(bad, []);
});
