// The painted column and the figure of the Fontaine de la Justice (1557, w19, report 71), as smooth bodies after photos on Wikimedia Commons:
// gold bodice, blue skirt open over the shins, blindfold, sword and scales, the four rulers at her feet (pope, emperor, sultan, mayor).
// Sizes from the photo taken square to the basin (its width is known): column 1.9 m, figure 1.63 m. She looks west, to the town hall: in that
// photo the animated clock (OSM, 10 m to the east) is behind her; from the east one sees her back with the town hall behind.
// Local axes: a = her right, y = up, b = where she looks.
import { rgb } from './geom.js';
import { skin, limb, blob } from '../hero-palud/sculpt.js';

const c = Object.fromEntries(Object.entries({
  red: '#8e2219', maroon: '#6a1c1c', gold: '#d6a83c', goldD: '#a87f28', green: '#337741', greenD: '#1f4f2c', blue: '#2f74be', blueD: '#215a9c', white: '#d9d5cc', veil: '#eeebe4',
  skin: '#cfa288', lip: '#a4483f', steel: '#a9b1ba', rock: '#5f6d55', beard: '#2b2019', hair: '#b98a35',
}).map(([k, v]) => [k, rgb(v)]));
export const COLUMN_H = 1.89, FIGURE_H = 1.63;

const TAU = 2 * Math.PI;
/** Closed ring at height y: r(angle) → [half width a, half depth b]; angle 0 looks forward. */
const ring = (n, y, r, at = [0, 0]) => Array.from({ length: n }, (_, k) => { const t = (TAU * k) / n, q = r(t), h = typeof y === 'function' ? y(t) : y; return [at[0] + Math.sin(t) * q[0], h, at[1] + Math.cos(t) * q[1]]; });
const lathe = (B, M, prof, n, col, wave = null) => skin(B, M, prof.map(([r, y]) => ring(n, y, (t) => { const q = r * (wave ? wave(t, y) : 1); return [q, q]; })), col);

/** Column from its foot (y = 0) to the slab she stands on. */
function column(B, M) {
  const L = (st, seg, col, o) => limb(B, M, st, seg, col, o), P = (t, r, y, ...w) => [r * Math.sin(t), y, r * Math.cos(t), ...w];
  const gold = (y, r, h = 0.018) => lathe(B, M, [[r - 0.02, y - h], [r + 0.006, y - h * 0.5], [r + 0.006, y + h * 0.5], [r - 0.02, y + h]], 24, c.gold);
  // foot: red core, a wreath of small leaves, four big ones with gold ribs
  lathe(B, M, [[0.24, 0], [0.262, 0.03], [0.255, 0.09], [0.222, 0.15], [0.245, 0.24], [0.25, 0.36], [0.232, 0.52], [0.212, 0.68]], 24, c.red);
  gold(0.015, 0.258);
  for (let k = 0; k < 8; k++) { const t = (k * TAU) / 8, w = { side: [Math.cos(t), 0, -Math.sin(t)] }; L([P(t, 0.255, 0.03, 0.085, 0.015), P(t, 0.268, 0.08, 0.09, 0.02), P(t, 0.262, 0.13, 0.05, 0.025), P(t, 0.268, 0.155, 0.012, 0.012)], 6, k % 2 ? c.green : c.greenD, w); }
  for (let k = 0; k < 4; k++) {
    const t = Math.PI / 4 + (k * TAU) / 4, w = (e) => ({ side: [Math.cos(e), 0, -Math.sin(e)] });
    for (let i = -2; i <= 2; i++) {        // one leaf of five lobes
      const e = t + i * 0.2, top = 0.64 - 0.05 * Math.abs(i) + (i ? 0.02 : 0);
      L([P(t + i * 0.07, 0.232, 0.17, 0.03, 0.02), P(e * 0.8 + t * 0.2, 0.256, 0.32, 0.042, 0.024), P(e, 0.25, 0.5, 0.038, 0.022), P(e + i * 0.03, 0.245, top, 0.018, 0.02), P(e + i * 0.05, 0.262, top + 0.02, 0.006, 0.008)], 5, i % 2 ? c.greenD : c.green, w(e));
    }
    L([P(t, 0.255, 0.18, 0.007), P(t, 0.282, 0.34, 0.007), P(t, 0.274, 0.52, 0.006), P(t, 0.272, 0.64, 0.004)], 4, c.gold);
    for (const d of [-0.07, 0.07]) { const e = t + Math.PI / 4 + d; L([P(e, 0.25, 0.22, 0.008), P(e, 0.254, 0.36, 0.008), P(e, 0.214, 0.68, 0.008)], 4, c.gold); }
  }
  gold(0.715, 0.236, 0.03); lathe(B, M, [[0.222, 0.735], [0.24, 0.75], [0.24, 0.765], [0.215, 0.78]], 24, c.goldD);
  // shaft: red flutes between gold ridges
  const N = 48, turn = [0, -0.55, 0, 0.55];   // (the gold ridges are half as wide as the red between them)
  skin(B, M, [0.775, 1.535].map((y) => Array.from({ length: N }, (_, k) => P(((k + turn[k % 4]) * TAU) / N, k % 4 ? 0.203 : 0.216, y))), (_, k) => (k % 4 === 0 || k % 4 === 3 ? c.gold : c.red), { cap: false });
  gold(1.56, 0.226, 0.028);
  for (let k = 0; k < 4; k++) {
    const t = Math.PI / 4 + (k * TAU) / 4, D = (x, y, z) => { const s = Math.sin(t), q = Math.cos(t); return M(0.21 * s + x * q + z * s, 1.33 + y, 0.21 * q - x * s + z * q); };
    blob(B, D, [0, 0.02, 0.012], [0.058, 0.082, 0.045], c.goldD, 8, 5); blob(B, D, [0, 0.012, 0.04], [0.04, 0.052, 0.036], c.gold, 8, 5); blob(B, D, [0, -0.018, 0.07], [0.021, 0.02, 0.02], c.gold, 6, 4);   // lion's mask
    for (const s of [-1, 1]) blob(B, D, [s * 0.017, 0.02, 0.071], [0.007, 0.006, 0.006], c.goldD, 5, 3);
    limb(B, D, [[0, -0.05, 0.02, 0.016], [0, -0.14, 0.025, 0.022], [0, -0.21, 0.02, 0.026], [0, -0.215, 0.02, 0.004]], 6, c.gold);
    const swag = Array.from({ length: 13 }, (_, i) => { const f = i / 12, e = t + f * (TAU / 4); return P(e, 0.236, 1.25 - 0.13 * Math.sin(Math.PI * f), i % 2 ? 0.026 : 0.019); }); L(swag, 6, (i) => (i % 2 ? c.green : c.greenD));
    const m = t + Math.PI / 4;
    if (k % 2) L([P(m, 0.24, 1.12, 0.008), P(m, 0.24, 1.04, 0.018), P(m, 0.24, 0.98, 0.014), P(m, 0.24, 0.9, 0.028), P(m, 0.24, 0.895, 0.005)], 6, c.gold);   // tassel
    else skin(B, M, [[0.003, 1.12], [0.075, 1.1], [0.078, 1.0], [0.05, 0.92], [0.004, 0.88]].map(([w, y]) => [P(m - w / 0.23, 0.236, y), P(m, 0.25, y), P(m + w / 0.23, 0.236, y), P(m, 0.215, y)]), (i) => (i < 2 ? c.white : c.red)); // arms of the city
  }
  // capital: bell, leaves, corner scrolls, red slab with a gold edge, heads of gold
  lathe(B, M, [[0.2, 1.58], [0.205, 1.66], [0.235, 1.76], [0.255, 1.8]], 20, c.greenD);
  for (let k = 0; k < 8; k++) {
    const t = (k * TAU) / 8, w = { side: [Math.cos(t), 0, -Math.sin(t)] }, o = k % 2 ? 0.045 : 0;
    L([P(t, 0.205, 1.585, 0.062, 0.014), P(t, 0.222, 1.67, 0.07, 0.018), P(t, 0.25 + o, 1.745, 0.05, 0.018), P(t, 0.285 + o, 1.755, 0.024, 0.014), P(t, 0.29 + o, 1.735, 0.006, 0.006)], 6, c.green, w);
    L([P(t, 0.22, 1.59, 0.005), P(t, 0.243, 1.68, 0.005), P(t, 0.268 + o, 1.75, 0.004)], 4, c.gold);
    if (k % 2) { L([P(t, 0.24, 1.72, 0.016), P(t, 0.285, 1.79, 0.024), P(t, 0.33, 1.795, 0.03), P(t, 0.345, 1.765, 0.028), P(t, 0.32, 1.75, 0.016)], 6, c.gold, w); } else blob(B, M, P(t, 0.262, 1.835), [0.032, 0.042, 0.032], c.gold, 7, 5);
  }
  const slab = (y, d) => ring(32, y, (t) => { const q = 0.245 + 0.09 * Math.abs(Math.sin(2 * t)) ** 3 + d; return [q, q]; });
  skin(B, M, [slab(1.8, -0.03), slab(1.81, -0.004), slab(1.832, 0)], c.gold); skin(B, M, [slab(1.832, -0.002), slab(1.86, 0.012), slab(1.885, 0.012), slab(1.89, 0)], c.red);
}

/** One of the four at her feet: half figure looking sideways (s = side), 0.44 m high. */
function ruler(B, M, s, a, b, robe, trim, kind) {
  const D = (x, y, z) => M(a + s * z, -0.13 + y, b - s * x), L = (st, seg, col) => limb(B, D, st, seg, col);
  limb(B, D, [[0, 0, -0.01, 0.075, 0.105], [0, 0.07, 0, 0.078, 0.11], [0, 0.17, 0.0, 0.062, 0.095], [0, 0.245, -0.005, 0.05, 0.088], [0, 0.28, -0.005, 0.03, 0.045], [0, 0.31, 0, 0.026, 0.028]], 12, robe, { side: [0, 0, 1], fine: 2 });
  L([[0, 0.02, 0.085, 0.012], [0, 0.14, 0.076, 0.012], [0, 0.26, 0.05, 0.01]], 4, trim);
  blob(B, D, [0, 0.355, 0.008], [0.043, 0.058, 0.05], c.skin, 9, 6); blob(B, D, [0, 0.35, 0.06], [0.009, 0.015, 0.011], c.skin, 5, 3);
  for (const e of [-1, 1]) { L([[e * 0.085, 0.235, 0, 0.034], [e * 0.105, 0.15, 0.035, 0.034], [e * 0.045, 0.125, 0.085, 0.024]], 7, robe); blob(B, D, [e * 0.025, 0.125, 0.098], [0.022, 0.018, 0.018], c.skin, 6, 4); }
  if (kind === 'tiara') { lathe(B, (x, y, z) => D(x, y + 0.38, z), [[0.05, 0], [0.052, 0.025], [0.046, 0.05], [0.032, 0.085], [0.006, 0.115]], 10, (i) => (i % 2 ? c.white : c.gold)); }
  else if (kind === 'crown') { lathe(B, (x, y, z) => D(x, y + 0.385, z), [[0.05, 0], [0.056, 0.018], [0.05, 0.03], [0.058, 0.06], [0.03, 0.06]], 10, c.gold); }
  else lathe(B, (x, y, z) => D(x, y + 0.385, z), [[0.053, 0], [0.058, 0.016], [0.05, 0.04], [0.02, 0.06]], 10, kind === 'turban' ? c.white : c.gold);
  if (kind === 'turban' || kind === 'crown') blob(B, D, [0, 0.318, 0.03], [0.032, 0.034, 0.03], c.beard, 7, 4);
}

function justice(B, M) {
  const L = (st, seg, col, o) => limb(B, M, st, seg, col, o), N = 40;
  blob(B, M, [0, -0.06, 0.02], [0.24, 0.075, 0.2], c.rock, 14, 5);
  // legs in sandals
  for (const [a, b] of [[0.05, 0.075], [-0.085, 0.01]]) {
    L([[a, 0.66, b - 0.03, 0.068], [a, 0.42, b, 0.052], [a, 0.32, b - 0.005, 0.051], [a, 0.16, b - 0.015, 0.036], [a, 0.06, b - 0.015, 0.026]], 9, c.skin, { fine: 2 });
    L([[a, 0.05, b - 0.045, 0.024], [a, 0.035, b - 0.01, 0.032, 0.03], [a, 0.022, b + 0.06, 0.034, 0.018], [a, 0.014, b + 0.105, 0.024, 0.009]], 7, c.skin, { side: [1, 0, 0] });
    L([[a - 0.034, 0.03, b + 0.02, 0.007], [a, 0.06, b + 0.022, 0.007], [a + 0.034, 0.03, b + 0.02, 0.007]], 4, c.maroon); L([[a, 0.055, b + 0.024, 0.006], [a, 0.1, b + 0.016, 0.006]], 4, c.maroon);
  }
  // skirt: gathered at the waist, folds deepening to the hem, which is high in front and low behind; red lining
  const hem = (t) => { const q = Math.cos(t); return q > 0 ? 0.25 + 0.27 * q ** 1.4 : 0.25 + 0.2 * q; };
  const skirt = (d, y0 = 0) => Array.from({ length: 12 }, (_, i) => {
    const f = Math.min(1, i / 10) , e = i === 11 ? 1 : f * 0.95, y = (t) => 0.9 + (hem(t) + y0 - 0.9) * e, g = e ** 0.75;
    return ring(N, y, (t) => { const q = Math.cos(t), fold = 0.022 * e * Math.sin(11 * t + 1.7 * Math.sin(2 * t) + 2.2 * e) + 0.008 * e * Math.sin(23 * t); return [0.148 + 0.1 * g + fold - d, (q > 0 ? 0.112 + 0.1 * g : 0.112 + 0.2 * g) + fold - d]; }, [0, 0.005 - 0.01 * e]);
  });
  skin(B, M, skirt(0), (i, k) => (i >= 10 ? c.gold : k % 4 === 0 ? c.blueD : c.blue), { cap: false }); skin(B, M, skirt(0.012, 0.004).slice(5), c.maroon, { cap: false });
  // bodice with its short skirt, white shift at the neck
  const torso = [[0.84, 0.178, 0.142, 0.004], [0.862, 0.176, 0.14, 0.004], [0.9, 0.158, 0.122, 0.004], [0.945, 0.134, 0.106, 0.003], [1.0, 0.136, 0.108, 0.005], [1.08, 0.152, 0.12, 0.01], [1.15, 0.16, 0.136, 0.018], [1.2, 0.163, 0.132, 0.016], [1.25, 0.168, 0.112, 0.006], [1.285, 0.162, 0.093, 0], [1.31, 0.13, 0.078, -0.004], [1.335, 0.08, 0.06, -0.006], [1.36, 0.052, 0.05, -0.004]];
  skin(B, M, torso.map(([y, a, b, o]) => ring(24, y, (t) => [a, b * (1 + (y > 1.1 && y < 1.22 && Math.cos(t) > 0.3 ? 0.05 * Math.cos(6 * t) * -1 : 0))], [0, o])), (i, k) => { const front = Math.min(k, 24 - k) < 5; return i > 8 || (front && i > 6) ? c.white : i === 0 ? c.goldD : c.gold; }, { cap: false });
  L(Array.from({ length: 13 }, (_, i) => { const t = (i / 12 - 0.5) * 2.5; return [0.125 * Math.sin(t) * 1.15, 1.262 + 0.045 * (1 - Math.cos(t)), 0.106 * Math.cos(t) + 0.012, 0.011]; }), 5, c.gold);              // edge of the bodice
  L(Array.from({ length: 13 }, (_, i) => { const t = (TAU * i) / 12; return [0.058 * Math.sin(t), 1.35 - 0.018 * Math.cos(t), 0.056 * Math.cos(t) + 0.004, 0.009]; }), 5, c.gold); blob(B, M, [0, 1.285, 0.092], [0.012, 0.016, 0.008], c.gold, 6, 4);   // necklace
  // red sash with its bow
  L(Array.from({ length: 21 }, (_, i) => { const t = (TAU * i) / 20; return [0.152 * Math.sin(t), 0.937 - 0.01 * Math.cos(t), 0.115 * Math.cos(t) + 0.003, 0.013, 0.02]; }), 5, c.maroon, { side: [0, 1, 0] });
  for (const s of [-1, 1]) { L([[-0.03, 0.93, 0.125, 0.012], [-0.03 + s * 0.035, 0.97, 0.13, 0.016], [-0.03 + s * 0.055, 0.945, 0.128, 0.012], [-0.03 + s * 0.01, 0.925, 0.13, 0.01]], 5, c.red); L([[-0.03, 0.925, 0.13, 0.012], [-0.03 + s * 0.022, 0.87, 0.15, 0.014], [-0.03 + s * 0.04, 0.8, 0.165, 0.014, 0.006], [-0.03 + s * 0.045, 0.78, 0.166, 0.002]], 5, c.red); }
  // neck, head: egg with brow, nose, mouth, chin
  L([[0, 1.32, -0.004, 0.05], [0, 1.37, 0, 0.043], [0, 1.43, 0.004, 0.044]], 10, c.skin);
  const face = [[1.398, 0.018, 0.045, -0.01], [1.408, 0.04, 0.068, 0.02], [1.43, 0.055, 0.078, 0.05], [1.46, 0.064, 0.082, 0.07], [1.49, 0.069, 0.082, 0.078], [1.52, 0.07, 0.081, 0.082], [1.55, 0.066, 0.074, 0.08], [1.58, 0.05, 0.055, 0.062], [1.598, 0.02, 0.025, 0.03]];
  skin(B, M, face.map(([y, a, f, k]) => ring(16, y, (t) => [a, Math.cos(t) > 0 ? f : k])), c.skin);
  L([[0, 1.512, 0.076, 0.006], [0, 1.488, 0.088, 0.008], [0, 1.47, 0.096, 0.012, 0.01], [0, 1.463, 0.084, 0.008]], 6, c.skin); blob(B, M, [0, 1.443, 0.077], [0.02, 0.0065, 0.007], c.lip, 8, 3); blob(B, M, [0, 1.415, 0.066], [0.018, 0.013, 0.012], c.skin, 7, 4);
  skin(B, M, [[1.488, 0], [1.494, 0.006], [1.512, 0.008], [1.527, 0.006], [1.532, 0]].map(([y, d]) => ring(16, (t) => y + 0.006 * (1 - Math.cos(t)), (t) => [0.0705 + d, (Math.cos(t) > 0 ? 0.0825 : 0.083) + d])), c.veil, { cap: false });     // the blindfold
  // hair in a golden net, a braid laid round it, locks before the ears
  skin(B, M, [[1.44, 0.05, 0.02, 0.085], [1.47, 0.072, 0.028, 0.105], [1.52, 0.078, 0.045, 0.112], [1.56, 0.076, 0.072, 0.105], [1.595, 0.06, 0.066, 0.082], [1.618, 0.03, 0.035, 0.045], [1.624, 0.006, 0.006, 0.01]].map(([y, a, f, k]) => ring(16, y, (t) => [a, Math.cos(t) > 0 ? f : k], [0, -0.004])), (i, k) => ((i + k) % 2 ? c.hair : c.goldD));
  L(Array.from({ length: 19 }, (_, i) => { const t = (i / 18 - 0.5) * 3.7; return [0.08 * Math.sin(t), 1.548 + 0.05 * Math.cos(t) - (Math.abs(i - 9) > 7 ? 0.035 : 0), 0.066 * Math.cos(t) + 0.002, i % 2 ? 0.021 : 0.016]; }), 6, (i) => (i % 2 ? c.gold : c.hair));
  // arms: blue puffed sleeve, white pleated ones tied twice
  const arm = (sh, el, ha) => {
    const at = (p, q, f, ...w) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f, ...w];
    L([at(sh, el, -0.12, 0.035), at(sh, el, 0, 0.066), at(sh, el, 0.35, 0.074), at(sh, el, 0.7, 0.066), at(sh, el, 0.85, 0.045)], 10, c.blue, { fine: 2 });
    L([at(sh, el, 0.78, 0.05), at(sh, el, 0.9, 0.066), at(el, ha, 0.06, 0.066), at(el, ha, 0.22, 0.045)], 12, (_, k) => (k % 3 ? c.white : c.veil), { fine: 2 });
    L([at(el, ha, 0.22, 0.046), at(el, ha, 0.38, 0.06), at(el, ha, 0.6, 0.055), at(el, ha, 0.72, 0.038), at(el, ha, 0.86, 0.05), at(el, ha, 0.9, 0.03)], 12, (_, k) => (k % 3 ? c.white : c.veil), { fine: 2 });
    for (const q of [at(el, ha, 0.215, 0.049), at(el, ha, 0.72, 0.041)]) L([q, at(q, [q[0] + ha[0] - el[0], q[1] + ha[1] - el[1], q[2] + ha[2] - el[2]], 0.05, q[3])], 10, c.blueD);
    L([at(el, ha, 0.84, 0.024), at(el, ha, 0.95, 0.028, 0.022), at(el, ha, 1.08, 0.034, 0.03), at(el, ha, 1.2, 0.022, 0.02)], 8, c.skin, { fine: 2 });
  };
  const R = [0.232, 0.86, 0.15], W = [-0.262, 0.76, 0.13]; arm([0.165, 1.25, -0.005], [0.258, 1.05, -0.035], R); arm([-0.165, 1.25, -0.005], [-0.262, 1.03, -0.03], W);
  for (let k = 0; k < 4; k++) L([[R[0] + 0.03, R[1] - 0.03 + k * 0.017, R[2] + 0.008, 0.009], [R[0] + 0.012, R[1] - 0.026 + k * 0.017, R[2] + 0.044, 0.01], [R[0] - 0.02, R[1] - 0.03 + k * 0.017, R[2] + 0.03, 0.008]], 5, c.skin);      // fingers round the hilt
  // sword, leaning forward: pommel, grip, curved guard, blade
  const S = (f, w, d = 0) => [R[0] - 0.02 * f + d, R[1] + 0.92 * f, R[2] + 0.02 + 0.4 * f, ...(Array.isArray(w) ? w : [w])];
  blob(B, M, S(-0.12, 0).slice(0, 3), [0.022, 0.024, 0.022], c.gold, 8, 5); L([S(-0.1, 0.012), S(0.0, 0.015), S(0.085, 0.012)], 6, c.goldD);
  const G = S(0.09, 0); L([[G[0], G[1] + 0.035, G[2] - 0.125, 0.014], [G[0], G[1] + 0.0, G[2] - 0.1, 0.01], [G[0], G[1] + 0.012, G[2] - 0.04, 0.012], [G[0], G[1] - 0.012, G[2] + 0.05, 0.012], [G[0], G[1] - 0.045, G[2] + 0.1, 0.01], [G[0], G[1] - 0.02, G[2] + 0.125, 0.014]], 6, c.gold);
  L([S(0.1, [0.005, 0.026]), S(0.5, [0.005, 0.023]), S(0.9, [0.004, 0.017]), S(1.0, [0.001, 0.002])], 4, c.steel, { side: [1, 0, 0] });
  // scales: ring in her hand, beam askew, two pans on three cords each
  const H = [W[0] - 0.02, 0.5, W[2] + 0.05], d = [-0.1, -0.022, 0.18];
  L([[W[0], W[1] - 0.02, W[2] + 0.02, 0.005], [H[0], H[1] + 0.09, H[2], 0.006], [H[0], H[1] - 0.01, H[2], 0.012]], 5, c.gold); L([[H[0] - d[0], H[1] - d[1], H[2] - d[2], 0.006], [...H, 0.012], [H[0] + d[0], H[1] + d[1], H[2] + d[2], 0.006]], 5, c.gold);
  for (const s of [-1, 1]) {
    const e = [H[0] + s * d[0], H[1] + s * d[1], H[2] + s * d[2]], y = e[1] - 0.31;
    lathe(B, (x, h, z) => M(e[0] + x, y + h, e[2] + z), [[0.01, -0.03], [0.05, -0.024], [0.078, -0.006], [0.084, 0.004], [0.076, 0.002], [0.045, -0.014], [0.005, -0.018]], 14, c.gold);
    for (let k = 0; k < 3; k++) { const t = (k * TAU) / 3 + 0.4; L([[...e, 0.003], [e[0] + 0.078 * Math.sin(t), y, e[2] + 0.078 * Math.cos(t), 0.003]], 3, c.goldD); }
  }
  ruler(B, M, -1, -0.17, 0.09, c.white, c.gold, 'tiara'); ruler(B, M, -1, -0.17, -0.14, c.green, c.gold, 'turban');
  ruler(B, M, 1, 0.17, 0.09, c.maroon, c.gold, 'cap'); ruler(B, M, 1, 0.17, -0.14, c.red, c.gold, 'crown');
}

/** Column and figure over (x, z), the foot of the column at y; hd: where she looks (0 = north, clockwise). */
export function buildJusticeFigure(B, x, z, y, hd) {
  const f = [Math.sin(hd), -Math.cos(hd)], r = [-f[1], f[0]], at = (up) => (a, h, b) => [x + r[0] * a + f[0] * b, up + h, z + r[1] * a + f[1] * b];
  const prev = B.use('paint');
  column(B, at(y)); justice(B, at(y + COLUMN_H + 0.13));
  B.use(prev);
}
