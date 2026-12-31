// Bunches of loose leaves on the outside of a vine or a creeper: a close skin of leaves (roches.js `leaves`) has a smooth outline like a sheet laid over it, these give it its ragged one (w36). Owner: hero-palud.
// Every bunch is a small bulge of six triangles in the material 'loose' (../walls/loose-leaves.js): close in the middle, at its rim most of the leaves are missing.
import { hash } from './geom.js';

const add = (p, ...L) => p.map((v, k) => v + L.reduce((s, [d, f]) => s + d[k] * f, 0)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/**
 * One bunch in the frame Q round at = [u, y, c]; out = the way it looks [du, dy, dc].
 * r: half its width (m), tall: so many times higher than wide (a hanging shoot: 3 to 6), thick: how far its middle stands out, gone: share of the leaves missing [in the middle, at the rim], seed: which one of many shapes, turn: how much it may lean (radians).
 */
export function bunch({ B }, Q, at, out, col, { r = 0.42, tall = 1.25, thick = 0.14, gone = [0.05, 0.86], seed = 1, turn = 0.35 } = {}) {
  const h = (k) => hash(Math.round(seed * 13) + 3, k * 7 + 1, 5), n0 = unit(Q.dir(...out)), a = unit(Math.abs(n0[1]) > 0.95 ? Q.dir(1, 0, 0) : cross([0, 1, 0], n0)), b = cross(n0, a);
  // leant a little to one side and up or down: neighbours take the light differently
  const n = unit(add(n0, [a, turn * 2 * (h(1) - 0.5)], [b, turn * 2 * (h(2) - 0.4)])), s = unit(cross(b, n)), t = cross(n, s), O = Q(...at), k0 = [h(3) * 40, h(4) * 40];
  const corner = (x, y, e, g, lean) => { const p = add(O, [s, x], [t, y], [n, e]), w = unit(add(n, [s, lean[0]], [t, lean[1]])); p.n = w.map((v) => v * (1 - g)); p.uv = [k0[0] + x, k0[1] + y]; return p; };
  const mid = corner(0, 0, thick, gone[0], [0, 0]), rim = Array.from({ length: 6 }, (_, k) => { const q = ((k + 0.5 + 0.5 * (h(k + 10) - 0.5)) * Math.PI) / 3, l = r * (0.78 + 0.44 * h(k + 20)), x = l * Math.cos(q), y = l * Math.sin(q) * tall; return corner(x, y, -0.35 * thick * h(k + 30), gone[1] + (1 - gone[1]) * 0.6 * h(k + 40), [0.55 * Math.cos(q), 0.55 * Math.sin(q)]); });
  const was = [B.np, B.uvp, B.F]; B.use('loose'); B.pat = 0; B.np = (p) => p.n; B.uvp = (p) => p.uv; rim.forEach((p, k) => B.otri(mid, p, rim[(k + 1) % 6], col, n)); [B.np, B.uvp, B.F] = was;
}
