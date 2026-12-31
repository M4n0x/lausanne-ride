// The kit all hand-made houses are built with (hero-palud/geom.js, glass.js): what a triangle leaves behind, and how much. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Builder, makeFrame, box, revolve } from '../src/world/hero-palud/geom.js';
import { panes } from '../src/world/hero-palud/glass.js';
import { flattenFar } from '../src/world/hero-palud/index.js';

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

test('memory: what is the same at all three corners is kept once', () => {
  // (w30: a model is built in one go while the game runs, and most of its time went into writing these numbers: 36 for each triangle)
  const B = new Builder(); B.F = F; for (let i = 0; i < 500; i++) box(B, F, i, i + 0.5, 450, 452, 0, 1, [0.5, 0.4, 0.3], 'fblrtd');
  const count = (o) => (Array.isArray(o) || ArrayBuffer.isView(o) ? o.length : o && typeof o === 'object' ? Object.values(o).reduce((n, v) => n + count(v), 0) : 0);
  assert.ok(count(B.parts.stone) / B.triangles < 23, `${count(B.parts.stone) / B.triangles} numbers for each triangle`);
});
