// The kit all hand-made houses are built with (hero-palud/geom.js, glass.js): what a triangle leaves behind, and how much. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder, makeFrame, box, revolve } from '../src/world/hero-palud/geom.js';
import { panes } from '../src/world/hero-palud/glass.js';
import { flattenFar } from '../src/world/hero-palud/index.js';
import { bunch } from '../src/world/hero-palud/bunches.js';

const near = (a, b, what) => { assert.equal(a.length, b.length, `${what}: ${a.length} numbers`); for (let i = 0; i < b.length; i++) assert.ok(Math.abs(a[i] - b[i]) < 1e-9, `${what}[${i}] ${a[i]}, not ${b[i]}`); };
const thrice = (v) => [...v, ...v, ...v];
const F = makeFrame([-600, -480], [0.8, 0.6], [-0.6, 0.8]); // u along the front, c out of it: a frame that is turned in plan

test('a triangle leaves place, colour, pattern, normal and uv of each corner', () => {
  const B = new Builder(); B.F = F; B.pat = -2; const red = [0.4, 0.1, 0.05], grey = [0.3, 0.31, 0.32];
  const wall = [F(1, 450, 2), F(4, 450, 2), F(4, 453, 2)], side = [F(4, 450, 2), F(4, 450, 0), F(4, 453, 0)], top = [F(1, 453, 2), F(4, 453, 2), F(4, 453, 0)];
  B.tri(...wall, red); B.pat = 0; B.tri(...side, grey); B.tri(...top, grey);
  const p = B.parts.stone; assert.equal(B.triangles, 3);
  near(p.pos, [...wall, ...side, ...top].flat(), 'pos');
  near(p.col, [...thrice(red), ...thrice(grey), ...thrice(grey)], 'col');
  near(p.pat, [-2, -2, -2, 0, 0, 0, 0, 0, 0], 'pat');
  near(p.nrm, [...thrice([-0.6, 0, 0.8]), ...thrice([0.8, 0, 0.6]), ...thrice([0, 1, 0])], 'nrm');
  near(p.uv, [1, 450, 4, 450, 4, 453, /* the side wall: depth, turned so that it is not mirrored */ -2, 450, 0, 450, 0, 453, /* from above: along, out */ 1, 2, 4, 2, 4, 0], 'uv');
});

test('normals and uvs of the model\'s own, and a colour for each corner', () => {
  const B = new Builder(), at = [[0, 1, 0], [2, 1, 0], [2, 3, 0]], white = [1, 1, 1];
  B.tri(...at, white); B.np = (p) => [p[0], p[1], 7]; B.uvp = (p, nx, ny, nz) => [p[0] * 10, nz]; B.tri(...at, white); B.np = B.uvp = null; B.tri(...at, white);
  const corners = [[0.1, 0.2, 0.3], [0.4, 0.5, 0.6], [0.7, 0.8, 0.9]]; B.p.shade(...corners);
  near(B.p.nrm, [...thrice([0, 0, 1]), 0, 1, 7, 2, 1, 7, 2, 3, 7, ...thrice([0, 0, 1])], 'nrm');
  near(B.p.uv, [0, 1, 2, 1, 2, 3, 0, 1, 20, 1, 20, 1, 0, 1, 2, 1, 2, 3], 'uv');
  near(B.p.col, [...thrice(white), ...thrice(white), ...corners.flat()], 'col');
  B.tri(...at, [0.5, 0.5, 0.5]); near(B.p.col.slice(27), thrice([0.5, 0.5, 0.5]), 'col of the triangle after it'); // (the lists grow with the model)
});

test('repeat: what is drawn once stands at other places too, with its colours, patterns, uvs, normals and shades', () => {
  const red = [0.4, 0.1, 0.05], grey = [0.3, 0.31, 0.32], moves = [[10, 1.5, -4], [0, 3, 0.25]], first = (B) => { B.use('stone'); B.pat = 3; B.tri([0, 0, 0], [1, 0, 0], [1, 1, 0], grey); };
  const draw = (B) => {
    B.F = F; B.use('stone'); B.pat = -2; B.quad(F(1, 450, 2), F(4, 450, 2), F(4, 453, 2), F(1, 453, 2), red); B.np = (p) => [p[0], 0.5, 7]; B.tri(F(0, 450, 2), F(1, 450, 2), F(1, 451, 2), red); B.np = null; B.p.shade([1, 0, 0], [0, 1, 0], [0, 0, 1]);
    B.use('paint'); B.pat = 0; B.tri(F(1, 450, 3), F(2, 450, 3), F(2, 452, 3), grey);
  };
  const one = new Builder(), all = new Builder(); first(one); draw(one); first(all); all.repeat(moves, () => draw(all)); assert.equal(all.triangles, 1 + 4 * 3);
  for (const [part, before] of [['stone', 1], ['paint', 0]]) {
    const a = one.parts[part], b = all.parts[part], tail = (k, w) => a[k].slice(before * 3 * w), moved = moves.flatMap((m) => tail('pos', 3).map((v, i) => v + m[i % 3]));
    near(b.pos, [...a.pos, ...moved], `${part}: pos`); for (const [k, w] of [['uv', 2], ['col', 3], ['nrm', 3], ['pat', 1]]) near(b[k], [...a[k], ...tail(k, w), ...tail(k, w)], `${part}: ${k}`);
  }
  // the lists go on behind it, and into another part
  first(all); assert.equal(all.p.n, 1 + 3 * 3 + 1); near(all.p.pat.slice(-3), [3, 3, 3], 'pat of the next'); const n = all.p.n, was = all.p.nrm; all.p.add(one.parts.paint, 16); near(all.p.nrm.slice(0, 9 * n), was, 'nrm after another part'); const other = new Builder(); first(other); other.p.add(all.p, 0); near(other.p.nrm.slice(9), all.p.nrm, 'nrm in another part');
  // nothing drawn, nothing to repeat
  const none = new Builder(); none.repeat(moves, () => {}); assert.equal(none.triangles, 0);
});

test('far model: paint and glass behind the stone, with their own normals and colours', () => {
  const B = new Builder(); B.F = F; box(B, F, 0, 2, 450, 452, 0, 1, [0.5, 0.5, 0.5]);
  B.use('paint'); revolve(B, -600, -480, [[0.2, 450], [0.2, 451]], 6, [0.2, 0.3, 0.4]); B.tri([0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 0, 0]); B.p.shade([1, 0, 0], [0, 1, 0], [0, 0, 1]);
  B.use('glass'); B.quad(F(0.5, 450.5, 1.01), F(1.5, 450.5, 1.01), F(1.5, 451.5, 1.01), F(0.5, 451.5, 1.01), [0.02, 0.03, 0.04]);
  const own = Object.fromEntries(['stone', 'paint', 'glass'].map((m) => [m, Object.fromEntries(['pos', 'col', 'nrm'].map((k) => [k, [...B.parts[m][k]]]))])), n = B.parts.stone.pos.length / 3 + B.parts.paint.pos.length / 3;
  flattenFar(B); assert.deepEqual(Object.keys(B.parts), ['stone']);
  for (const k of ['pos', 'col', 'nrm']) near(B.parts.stone[k], [...own.stone[k], ...own.paint[k], ...own.glass[k]], k);
  near(B.parts.stone.pat, [...new Array(n).fill(0), ...new Array(6).fill(16)], 'pat'); // 16: an upright pane
});

test('the arrays of the mesh get the same numbers as the lists', () => {
  const B = new Builder(); B.F = F; B.pat = -3; box(B, F, 0, 2, 450, 452, 0, 1, [0.5, 0.25, 0.125]); revolve(B, -600, -480, [[0.25, 450], [0.5, 451]], 8, [0.25, 0.5, 0.75]); B.p.shade([1, 0, 0], [0, 1, 0], [0, 0, 1]);
  const p = B.parts.stone; for (const k of ['nrm', 'col', 'pat']) assert.deepEqual([...p.spread(k, new Float32Array(p[k].length))], [...new Float32Array(p[k])], k);
});

test('panes: triangles that share corners and a direction, however many stand in a row', () => {
  const B = new Builder(); B.F = F; B.use('glass'); B.pat = 1; for (let i = 0; i < 4; i++) B.quad(F(2 * i, 450, 0), F(2 * i + 1, 450, 0), F(2 * i + 1, 452, 0), F(2 * i, 452, 0), [0, 0, 0]);
  B.quad(F(6, 452, 0), F(7, 452, 0), F(7, 452, -1), F(6, 452, -1), [0, 0, 0]); // a roof light that touches the last pane: another direction, another pane
  const { pane, room } = panes(B.parts.glass), of = (t) => [...pane.subarray(12 * t, 12 * t + 4)].map((v) => +v.toFixed(3));
  for (let i = 0; i < 4; i++) { assert.deepEqual(of(2 * i).slice(1), [0, 0.5, 2], `pane ${i}`); assert.equal(room[6 * i], room[6 * i + 5], `pane ${i}: one room`); assert.equal(Math.floor(room[6 * i]), 1); }
  assert.equal(of(8)[3], 0, 'the roof light does not stand upright'); assert.ok(new Set([0, 1, 2, 3].map((i) => room[6 * i])).size > 2, 'the rooms differ');
});

test('bunch: a small bulge of leaves, close in the middle and nearly bare at its rim, that looks the way it is told; the next one has another shape, and the frame is as it was', () => {
  const shape = (o, out = [0, 0, 1]) => { const B = new Builder(); B.F = F; const np = B.np, uvp = B.uvp; bunch({ B }, F, [3, 455, 1], out, [0.1, 0.2, 0.05], { r: 0.4, tall: 1.5, thick: 0.15, ...o }); assert.ok(B.np === np && B.uvp === uvp && B.F === F, 'left as they were'); return B.parts.loose; };
  const p = shape({ seed: 4 }), q = shape({ seed: 5 }), inv = (P) => Array.from({ length: P.n * 3 }, (_, i) => F.inv(P.pos.slice(3 * i, 3 * i + 3))), V = inv(p); assert.equal(p.n, 6);
  const full = Array.from({ length: 18 }, (_, i) => Math.hypot(...p.nrm.slice(3 * i, 3 * i + 3))); assert.ok(full.filter((l) => l > 0.9).length === 6 && full.filter((l) => l < 0.2).length === 12, full.map((l) => l.toFixed(2)).join());
  // all six look out of the wall: the way their corners run and the light they take
  for (let t = 0; t < 6; t++) { const [a, b, c] = V.slice(3 * t, 3 * t + 3), n = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); assert.ok(n > 0, `triangle ${t} looks into the wall`); for (let k = 0; k < 3; k++) { const m = p.nrm.slice(9 * t + 3 * k, 9 * t + 3 * k + 3), d = F.dir(0, 0, 1); assert.ok(m[0] * d[0] + m[1] * d[1] + m[2] * d[2] > 0, 'light from outside'); } }
  const half = (k) => Math.max(...V.map((v) => Math.abs(v[k] - [3, 455, 1][k]))); assert.ok(half(0) > 0.28 && half(0) < 0.55 && half(1) > 0.4 && half(1) < 0.8 && half(2) > 0.1 && half(2) < 0.45, [0, 1, 2].map((k) => half(k).toFixed(2)).join());
  assert.ok(inv(q).some((v, i) => Math.hypot(...v.map((x, k) => x - V[i][k])) > 0.05), 'two of one shape'); assert.ok(inv(shape({ seed: 4 }, [0, 1, 0])).every((v) => Math.abs(v[1] - 455) < 0.4), 'one that looks up lies flat');
});

test('memory: what is the same at all three corners is kept once', () => {
  // (w30: a model is built in one go while the game runs, and most of its time went into writing these numbers: 36 for each triangle)
  const B = new Builder(); B.F = F; for (let i = 0; i < 500; i++) box(B, F, i, i + 0.5, 450, 452, 0, 1, [0.5, 0.4, 0.3], 'fblrtd');
  const count = (o) => (Array.isArray(o) || ArrayBuffer.isView(o) ? o.length : o && typeof o === 'object' ? Object.values(o).reduce((n, v) => n + count(v), 0) : 0);
  assert.ok(count(B.parts.stone) / B.triangles < 23, `${count(B.parts.stone) / B.triangles} numbers for each triangle`);
});
