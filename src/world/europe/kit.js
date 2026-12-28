// Geometry kit of the Place de l'Europe: that of the Flon (hero-flon/kit.js) with round tubes and boxes in a frame of its own. Node-safe.
import { Kit, hex, mul } from '../hero-flon/kit.js';
export { hex, mul };

export const MATS = ['solid', 'paint', 'glass'];                   // vertex colour; atlas (atlas.js); clear panes
export const ATLAS = 1024;
/** Pixels of the atlas, [x0, y0, x1, y1], y down */
export const REGION = {
  white: [992, 992, 1024, 1024],
  red: [0, 0, 256, 256],                                             // panes of the footbridge: red bars with gaps
  mesh: [256, 0, 512, 256],                                          // its other railing: flat bars, one above the other
  louvre: [512, 0, 768, 256],                                        // grey louvres of the lift's hall
  gold: [768, 0, 1024, 256],                                         // perforated ceiling
  words: [0, 256, 768, 448],                                         // on the ground at the crossings
  sedum: [768, 256, 1024, 512],
  tee: [0, 448, 128, 960],                                           // the tall column
  map: [128, 448, 384, 704], screen: [384, 448, 640, 576], ticket: [384, 576, 512, 832],
  stop: [640, 448, 768, 576],                                        // the round red sign of the buffers
  ballast: [768, 512, 1024, 768],
  tactile: [512, 576, 768, 832],
  stakes: [128, 704, 384, 960],                                      // fence of split chestnut
  name: [128, 960, 640, 1024],
  leaf: [384, 832, 512, 960], brown: [512, 832, 640, 960],           // shrubs
  paving: [768, 768, 992, 992],                                      // 3 x 3 m of small stones
};
const uv = ([x0, y0, x1, y1], a, b) => [(x0 + 0.5 + a * (x1 - x0 - 1)) / ATLAS, 1 - (y1 - 0.5 - b * (y1 - y0 - 1)) / ATLAS];
const WHITE = [1, 1, 1], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Shapes extends Kit {
  /** at(s, u) → [x, z] of the frame the boxes stand in */
  constructor(at) { super(MATS); this.at = at; this.atlas = () => uv(REGION.white, 0.5, 0.5); }
  p(s, u, y) { const [x, z] = this.at(s, u); return [x, y, z]; }
  dir(s, u, y = 0) { const o = this.at(0, 0), q = this.at(s, u); return [q[0] - o[0], y, q[1] - o[1]]; }

  /** Quad with a piece of the atlas on it: corners bottom left, bottom right, top right, top left; w, h: how often the piece is repeated is left to the caller */
  pic(name, a, b, c, d, n = null, colour = WHITE) {
    const R = REGION[name], q = [a, b, c, d], t = [[0, 0], [1, 0], [1, 1], [0, 1]], keep = this.atlas;
    this.atlas = (p) => { const i = q.findIndex((v) => v === p); return uv(R, ...t[i]); };
    this.quad('paint', a, b, c, d, colour, n);
    this.atlas = keep;
  }

  /** Box between s0 and s1, u0 and u1, y0 and y1. skip: b underside, t top, s S u U the ends along s and across */
  block(s0, s1, u0, u1, y0, y1, colour, { skip = '', mat = 'solid', top = colour } = {}) {
    const c = (i, j, k) => this.p(i ? s1 : s0, j ? u1 : u0, k ? y1 : y0), f = (n, a, b, d, e, dir, col = colour) => { if (!skip.includes(n)) this.quad(mat, a, b, d, e, col, dir); };
    f('u', c(0, 0, 0), c(1, 0, 0), c(1, 0, 1), c(0, 0, 1), this.dir(0, -1)); f('U', c(0, 1, 0), c(1, 1, 0), c(1, 1, 1), c(0, 1, 1), this.dir(0, 1));
    f('s', c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1), this.dir(-1, 0)); f('S', c(1, 0, 0), c(1, 1, 0), c(1, 1, 1), c(1, 0, 1), this.dir(1, 0));
    f('t', c(0, 0, 1), c(1, 0, 1), c(1, 1, 1), c(0, 1, 1), [0, 1, 0], top); f('b', c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), [0, -1, 0]);
  }

  /** The same with other heights at its two ends: [bottom, top] at s0 and at s1 */
  wedge(s0, s1, u0, u1, [a0, a1], [b0, b1], colour, skip = '') {
    const p = (i, j, k) => this.p(i ? s1 : s0, j ? u1 : u0, i ? (k ? b1 : b0) : k ? a1 : a0), f = (n, a, b, d, e, dir) => { if (!skip.includes(n)) this.quad('solid', a, b, d, e, colour, dir); };
    f('u', p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1), this.dir(0, -1)); f('U', p(0, 1, 0), p(1, 1, 0), p(1, 1, 1), p(0, 1, 1), this.dir(0, 1));
    f('s', p(0, 0, 0), p(0, 1, 0), p(0, 1, 1), p(0, 0, 1), this.dir(-1, 0)); f('S', p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1), this.dir(1, 0));
    f('t', p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), [0, 1, 0]); f('b', p(0, 0, 0), p(1, 0, 0), p(1, 1, 0), p(0, 1, 0), [0, -1, 0]);
  }

  /** Round tube between two points of the world, n-sided, open at its ends */
  tube(A, B, r, colour, n = 6, r1 = r) {
    const d = norm(sub(B, A)), e = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), f = cross(d, e);
    const o = Array.from({ length: n }, (_, i) => { const a = (2 * Math.PI * (i + 0.5)) / n; return e.map((v, k) => v * Math.cos(a) + f[k] * Math.sin(a)); }), q = (P, v, R) => P.map((c, k) => c + v[k] * R);
    for (let i = 0; i < n; i++) {
      const v = o[i], w = o[(i + 1) % n], m = v.map((c, k) => c + w[k]), a = q(A, v, r), b = q(A, w, r), c = q(B, w, r1), g = q(B, v, r1);
      this.tri('solid', a, b, c, colour, m, [v, w, w]); this.tri('solid', a, c, g, colour, m, [v, w, v]);
    }
  }
}
