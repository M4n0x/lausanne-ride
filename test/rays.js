// For the tests of hand-made houses: the triangles of a model, what somebody meets who looks along a ray, how far a place lies from the model.
import { Builder } from '../src/world/hero-palud/geom.js';

/** Triangles of a house of known.js, nine numbers each, with the part (material), the pattern and the colour they have (that of their first corner; cols: of all three); empty without a house. */
export function triangles(house, lod) {
  const B = new Builder(); house?.build(B, { lod });
  return Object.entries(B.parts).flatMap(([part, { pos: P, col: C, pat: A }]) => Array.from({ length: P.length / 9 }, (_, i) => Object.assign(P.slice(9 * i, 9 * i + 9), { part, pat: A[3 * i], col: C.slice(9 * i, 9 * i + 3), cols: C.slice(9 * i, 9 * i + 9) })));
}
/** The first thing somebody meets who looks along d from p: { t, part, pat, col, tone: the colour just there, where the corners differ } or null. (Moeller-Trumbore) */
export function look(L, p, d, far = 60) {
  let best = null, reach = far;
  for (const P of L) {
    const e = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], g = [P[6] - P[0], P[7] - P[1], P[8] - P[2]], h = [d[1] * g[2] - d[2] * g[1], d[2] * g[0] - d[0] * g[2], d[0] * g[1] - d[1] * g[0]], a = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(a) < 1e-9) continue;
    const r = [p[0] - P[0], p[1] - P[1], p[2] - P[2]], u = (r[0] * h[0] + r[1] * h[1] + r[2] * h[2]) / a; if (u < -1e-6 || u > 1.000001) continue;
    const q = [r[1] * e[2] - r[2] * e[1], r[2] * e[0] - r[0] * e[2], r[0] * e[1] - r[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / a; if (v < -1e-6 || u + v > 1.000001) continue;
    const t = (g[0] * q[0] + g[1] * q[1] + g[2] * q[2]) / a; if (t > 0 && t < reach) { reach = t; best = { t, part: P.part, pat: P.pat, col: P.col, tone: P.cols ? [0, 1, 2].map((k) => P.cols[k] * (1 - u - v) + P.cols[k + 3] * u + P.cols[k + 6] * v) : P.col }; }
  }
  return best;
}
/** Distance of a place from the model: metres, at most `max`. (closest point of a triangle: Ericson, Real-Time Collision Detection 5.1.5) */
export function gap(L, p, max = 0.6) {
  let best = max; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  for (const P of L) {
    let away = false; for (let k = 0; k < 3 && !away; k++) away = Math.min(P[k], P[k + 3], P[k + 6]) > p[k] + best || Math.max(P[k], P[k + 3], P[k + 6]) < p[k] - best; if (away) continue;
    const a = P.slice(0, 3), b = P.slice(3, 6), c = P.slice(6, 9), ab = sub(b, a), ac = sub(c, a), ap = sub(p, a), bp = sub(p, b), cp = sub(p, c), d1 = dot(ab, ap), d2 = dot(ac, ap), d3 = dot(ab, bp), d4 = dot(ac, bp), d5 = dot(ab, cp), d6 = dot(ac, cp), va = d3 * d6 - d5 * d4, vb = d5 * d2 - d1 * d6, vc = d1 * d4 - d3 * d2; if (dot(ab, ab) * dot(ac, ac) - dot(ab, ac) ** 2 < 1e-12) continue;
    const q = d1 <= 0 && d2 <= 0 ? a : d3 >= 0 && d4 <= d3 ? b : d6 >= 0 && d5 <= d6 ? c : vc <= 0 && d1 >= 0 && d3 <= 0 ? mix(a, b, d1 / (d1 - d3)) : vb <= 0 && d2 >= 0 && d6 <= 0 ? mix(a, c, d2 / (d2 - d6)) : va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0 ? mix(b, c, (d4 - d3) / (d4 - d3 + d5 - d6)) : [0, 1, 2].map((k) => a[k] + (ab[k] * vb + ac[k] * vc) / (va + vb + vc));
    best = Math.min(best, Math.hypot(...sub(p, q)));
  }
  return best;
}
/**
 * A house in its own axes: o = its corner on the map, t along its front, n out of it. at(u, c): the place on the map. meet(L, [a, b], s, y): what somebody meets who looks straight at the wall from a to b (walked with the outside
 * on the right hand), s m along it, `from` m away from it; d = metres before the line of the wall. down, up: height of the first face under or over a place. along(L, [u, c], y, [du, dc]): what is met in a direction of the plan.
 */
export function axes(o, t, n) {
  const at = (u, c) => [o[0] + t[0] * u + n[0] * c, o[1] + t[1] * u + n[1] * c], dir = (u, c) => [t[0] * u + n[0] * c, 0, t[1] * u + n[1] * c];
  const meet = (L, [a, b], s, y, from = 5, far = 12) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), p = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q = [-p[1], p[0]], [x, z] = at(a[0] + p[0] * s + q[0] * from, a[1] + p[1] * s + q[1] * from), h = look(L, [x, y, z], dir(-q[0], -q[1]), far);
    return h ? { ...h, d: from - h.t } : { d: -Infinity, part: 'nothing', tone: [0, 0, 0] };
  };
  const down = (L, u, c, y = 490) => { const [x, z] = at(u, c), h = look(L, [x, y, z], [0, -1, 0], 60); return h ? y - h.t : -Infinity; }, up = (L, u, c, y) => { const [x, z] = at(u, c), h = look(L, [x, y, z], [0, 1, 0], 60); return h ? y + h.t : Infinity; };
  return { at, meet, down, up, along: (L, [u, c], y, [du, dc], far = 20) => { const [x, z] = at(u, c), h = look(L, [x, y, z], dir(du, dc), far); return h ? { ...h, d: h.t } : { d: Infinity, part: 'nothing', tone: [0, 0, 0] }; } };
}
