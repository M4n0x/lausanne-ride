// What the parts of the old turntable (turntable.js, turntable-ends.js) share: colours, soft stains, boxes and turned shapes in the frame of its bridge (turntable-plan.js). Node-safe.
import { rgb, hash, faceNormal } from './geom.js';
import { fbox } from './facade.js';
import { PLAIN } from './annex-kit.js';
import { Y, EAST } from './turntable-plan.js';

export const RIVETS = 5, GRATE = 7, CHEQUER = 8;
export const TT = {
  edge: rgb('#a09d94'), tar: rgb('#7a7977'), ledge: rgb('#6d675c'), wall: rgb('#918e84'), bench: rgb('#837f75'), floor: rgb('#827f76'), moss: rgb('#46522a'), water: rgb('#151513'), crack: rgb('#2c2a26'), bed: rgb('#2d2622'), rust: rgb('#4b2f21'), head: rgb('#8d7058'), clip: rgb('#3a2c25'), chequer: rgb('#6e5b50'), dusty: rgb('#857a70'), wet: rgb('#9b8f7c'),
  grate: rgb('#7b8a96'), lip: rgb('#8a8c8a'), web: rgb('#585a58'), flange: rgb('#7b7d7a'), iron: rgb('#3e3a36'), foot: rgb('#74777a'), grey: rgb('#746f65'), box: rgb('#a5a49a'), bars: rgb('#4a453f'), wood: rgb('#94775a'), chain: rgb('#6f7172'), white: rgb('#cfd0cd'), red: rgb('#8e2428'),
};
export const lerp = (a, b, t) => a + (b - a) * t, mix = (a, b, t) => a.map((x, k) => lerp(x, b[k], t)), dim = (c, k) => c.map((x) => x * k);
/** Soft noise, 0 to 1: one value per metre and three. */
export const soft = (x, y) => { const f = (p, q) => { const [i, j] = [Math.floor(p), Math.floor(q)], s = (t) => t * t * (3 - 2 * t), [a, b] = [s(p - i), s(q - j)], h = (m, n) => hash(i + m, j + n, 91); return lerp(lerp(h(0, 0), h(1, 0), a), lerp(h(0, 1), h(1, 1), a), b); }; return 0.6 * f(x, y) + 0.4 * f(2.9 * x + 7, 2.9 * y + 3); };
export const plain = (B, F, s0, s1, y0, y1, d0, d1, col, faces = 'flrdu', jt = PLAIN) => { B.use('metal'); B.jt = jt; fbox(B, F, s0, s1, Y + y0, Y + y1, d0, d1, col, faces); B.jt = 0; };

/** Rings of corners round the middle of the frame (the pivot), one band from row to row [r, y]: its lit side is to the left of the way from one to the next. tone(r, y, angle, row) → colour. */
export function lathe(B, rows, n, tone, { mat = 'stone', jt = 0, frame = EAST } = {}) {
  B.use(mat); B.jt = jt; const P = B.p; let l = 0;
  for (let j = 0; j + 1 < rows.length; j++) {
    const [r, y] = rows[j], [q, z] = rows[j + 1], h = Math.hypot(q - r, z - y), [out, up] = [(z - y) / h, (r - q) / h], base = P.n; if (h < 1e-5) continue; P.grow(2 * (n + 1), 6 * n);
    for (let k = 0; k <= n; k++) { const a = (2 * Math.PI * k) / n, c = Math.cos(a), e = Math.sin(a), nn = [out * (c * frame.t[0] + e * frame.n[0]), up, out * (c * frame.t[1] + e * frame.n[1])]; for (const [R, H, i] of [[r, y, j], [q, z, j + 1]]) B.v(frame.at(R * c, H, R * e), nn, tone(R, H, a, i), [Math.max(r, q) * a, l + (i > j ? h : 0)]); }
    const at = (i) => [P.pos[3 * i], P.pos[3 * i + 1], P.pos[3 * i + 2]], m = faceNormal([at(base), at(base + 2), at(base + 3), at(base + 1)]), t = [P.nrm[3 * base], P.nrm[3 * base + 1], P.nrm[3 * base + 2]], right = m[0] * t[0] + m[1] * t[1] + m[2] * t[2] > 0;
    for (let k = 0; k < n; k++) { const i = base + 2 * k, T = q < 1e-6 ? [[i, i + 2, i + 1]] : r < 1e-6 ? [[i, i + 3, i + 1]] : [[i, i + 2, i + 3], [i, i + 3, i + 1]]; for (const [a, b, c] of T) for (const x of right ? [a, b, c] : [a, c, b]) P.idx[P.ni++] = x; } l += h;
  }
  B.jt = 0;
}
/** The same frame with its middle at (s, d): for round bodies beside the pivot. */
export const about = (F, s, d) => ({ ...F, at: (a, y, b) => F.at(s + a, y, d + b) });
