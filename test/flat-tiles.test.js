// Flat clay tiles with round ends in staggered courses (w33): the mansard of the yellow house at the Avenue Louis-Ruchonnet has them, as two photographs show; the layer of hand-made houses knew only ribbed pantiles. Their size and look: the picture of
// December 2019 laid flat and some 400 tiles of it averaged (courses 0.133-0.139 m high, tiles 0.154-0.165 m wide; one soft dark spot a tile, where two round ends meet; hardly any difference from tile to tile). The shader's own function runs here as JavaScript.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLAT_TILES, TILE } from '../src/world/walls/flat-tiles.js';

const fract = (v) => v - Math.floor(v), mixed = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.min(1, Math.max(0, v));
const rfH = ({ x, y }) => { let q = [fract(x * 0.1031), fract(y * 0.1031), fract(x * 0.1031)]; const d = q[0] * (q[1] + 33.33) + q[1] * (q[2] + 33.33) + q[2] * (q[0] + 33.33); q = q.map((v) => v + d); return fract((q[0] + q[1]) * q[2]); };
const rfN = ({ x, y }) => { const i = Math.floor(x), j = Math.floor(y), s = (v) => v * v * (3 - 2 * v), f = s(x - i), g = s(y - j), h = (a, b) => rfH({ x: i + a, y: j + b }); return mixed(mixed(h(0, 0), h(1, 0), f), mixed(h(0, 1), h(1, 1), f), g); };
const tiles = (() => {
  const body = FLAT_TILES.slice(FLAT_TILES.indexOf('{') + 1, FLAT_TILES.lastIndexOf('}')).replace(/\bfloat /g, 'let ');
  const lib = { rfH, rfN, fract, clamp: (v, a, b) => Math.min(b, Math.max(a, v)), floor: Math.floor, abs: Math.abs, sqrt: Math.sqrt, max: Math.max, exp: Math.exp, min: Math.min, mix: mixed, mod: (a, b) => a - b * Math.floor(a / b), smoothstep: (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, vec2: (x, y) => ({ x, y }), vec3: (...v) => v };
  const f = new Function('p', 'pw', ...Object.keys(lib), body); return (x, y, pw) => f({ x, y }, pw, ...Object.values(lib));
})();
/** Values over a piece of roof, one every `step` metres. */
const field = (w, h, step, pw, ox = 41.3, oy = 7.7) => { const out = []; for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) out.push(tiles(ox + x, oy + y, pw)); return out; };
const mean = (L) => L.reduce((a, b) => a + b, 0) / L.length;

test('flat tiles: near and far a roof has the colour it was given', () => {
  for (const pw of [0.001, 0.008, 0.02, 0.04, 0.1, 0.4]) { const F = field(14.4, 12, 0.031, pw); for (const k of [0, 1, 2]) { const m = mean(F.map((v) => v[k])); assert.ok(Math.abs(m - 1) < 0.03, `${pw} m per pixel, colour ${k}: ${m.toFixed(3)} times what was given`); } }
});

/** Place of the joint number i of course k: there two round ends meet; h: height over the lowest line of the course. */
const joint = (i, k, h, pw) => tiles((i + (k % 2 ? 0.5 : 0)) * TILE.width, k * TILE.course + h, pw), middle = (i, k, h, pw) => tiles((i + (k % 2 ? 0 : 0.5)) * TILE.width, k * TILE.course + h, pw);

test('flat tiles: every course is laid half a tile beside the one under it, and where two round ends meet there is a dark spot', () => {
  const { course: C, width: W, round: R } = TILE, up = [], wide = []; assert.ok(C > 0.133 && C < 0.143 && W > 0.155 && W < 0.167 && R > 0.03 && R < 0.055, `size of a tile: ${C}, ${W}, ${R}`);
  for (const k of [100, 101, 102, 103]) for (const i of [300, 301, 302, 303]) { const spot = joint(i, k, 0.45 * R, 0.001)[1], on = [middle(i, k, 0.45 * R, 0.001)[1], middle(i, k, 0.075, 0.001)[1]]; for (const v of on) assert.ok(spot < 0.6 * v, `course ${k}, joint ${i}: ${spot.toFixed(2)} beside ${v.toFixed(2)} on the tile`); up.push(joint(i, k, R + 0.03, 0.001)[1] / spot); for (const e of [-0.12, 0.12]) wide.push(joint(i + e, k, 0.45 * R, 0.001)[1] / on[1]); }
  assert.ok(mean(up) > 1.5, `the spots run on up the joints, ${mean(up).toFixed(2)}`); assert.ok(mean(wide) < 0.75, `the spots are a third of a tile wide, two centimetres beside the joint: ${mean(wide).toFixed(2)}`);
  // (they lie across the line where the course begins: no edge there)
  for (const pw of [0.001, 0.02, 0.04]) for (const x of [0, 0.05, -0.1]) for (const k of [80, 81]) { const [a, b] = [-0.0005, 0.0005].map((h) => joint(300 + x, k, h, pw)[1]); assert.ok(Math.abs(a / b - 1) < 0.05, `${pw} m per pixel, ${x}: ${a.toFixed(2)} under the line, ${b.toFixed(2)} over it`); }
});

test('flat tiles: the roof is evenly coloured, no tile stands out and none has a bright rim; from far away only broad patches are left', () => {
  const one = (pw) => { const out = []; for (let k = 40; k < 70; k++) for (let i = 40; i < 70; i++) out.push(middle(i, k, 0.075, pw)); return out; }, spread = (L) => { const m = mean(L); return Math.sqrt(mean(L.map((v) => (v - m) ** 2))) / m; };
  const near = one(0.002), far = one(0.25), s = spread(near.map((v) => v[1])), t = spread(far.map((v) => v[1])); assert.ok(s > 0.02 && s < 0.05, `tones close by differ by ${s.toFixed(3)}`); assert.ok(t > 0.008 && t < 0.05, `from far away by ${t.toFixed(3)}`);
  const warm = mean(near.map((v) => (v[0] / v[2] > 1.2 ? 1 : 0))); assert.ok(warm < 0.01, `${warm.toFixed(2)} of them orange`); for (const v of far) assert.ok(Math.abs(v[0] / v[2] - 1) < 0.02, 'far away no single tiles');
  for (const pw of [0.001, 0.01, 0.03]) { const top = field(6, 5, 0.013, pw).reduce((m, v) => Math.max(m, v[1]), 0); assert.ok(top < 1.3, `${pw} m per pixel: something is ${top.toFixed(2)} times as bright as the roof`); }
});

test('flat tiles: seen as large as in the photograph the pattern still shows, as soft as there', () => {
  const { course: C, width: W } = TILE, nu = 12, nv = 10, cell = Array.from({ length: nu * nv }, () => 0); for (let k = 200; k < 230; k++) for (let i = 300; i < 330; i++) for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) cell[a + nu * b] += tiles((i + (k % 2 ? 0.5 : 0) + a / nu) * W, (k + b / nv) * C, 0.037)[1] / 900;
  const m = mean(cell), s = Math.sqrt(mean(cell.map((v) => (v - m) ** 2))) / m, low = Math.min(...cell) / m; assert.ok(s > 0.03 && s < 0.08, `0.03 in the overexposed photograph, ${s.toFixed(3)} here`); assert.ok(low > 0.78 && low < 0.94, `darkest part of a tile: ${low.toFixed(2)}`);
});
