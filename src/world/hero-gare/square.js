// The Place de la Gare as it was in spring 2020, before the building works (w19): what stood on it. Node-safe (no three.js): index.js builds
// it into the station's meshes, colliders.js makes it solid. Its streets and marks: pipeline/roads/gare_2020.json, street_survey.json.
// Places read off SWISSIMAGE 2020 (0.1 m) in the station's frame moved by AT: u along the square (west to east), v across it (to the station).
// Heights and looks from photos of 2012 to 2020 (Wikimedia Commons, for comparison only): +-0.3 m.
import { rgb } from './geom.js';

const AT = [26.36, -30.84];
export const uv = (u, v) => [u + AT[0], v + AT[1]];

// glass roofs of the four stops: [u0, u1, v0 (street side), v1 (back)]
export const ROOFS = [[18.1, 56.0, -9.6, -12.5], [101.4, 139.3, -11.8, -14.6], [21.6, 59.7, 14.95, 17.6], [103.5, 141.5, 12.9, 15.6]];
// glass pavilions over the stairs of the underpasses, at both ends of the island: [u0, u1, v0, v1, open side (+1 east, -1 west)]
export const PAVILIONS = [[14.7, 23.1, -1.75, 6.3, 1], [137.9, 146.4, -3.4, 4.7, -1]];
// low walls with a railing along the island: [u0, u1, v]
export const WALLS = [[23.3, 66.3, -1.62], [94.2, 137.7, 4.92]];
export const COLUMNS = [[85.9, -1.4], [74.8, 4.3]];                       // poster columns under a small glass roof
// fountains in the roundabouts: [u, v, r of the stone disc, r of the pale ring round it, 1 rings and rays / 0 squares]
export const DISCS = [[-0.57, -0.29, 3.5, 6.2, 0], [161.6, 0.57, 4.07, 6.8, 1]];
// the western one runs: a film of water on its slabs and five rows of five low jets, one on each crossing of the joints (a photo by night shows
// them; the eastern one is dry in every photo): step of the joints, height and width of a jet
export const JETS = { step: 0.95, h: 0.5, w: 0.13 };
// long roof over the bicycles and the way down beside the avenue: axis from its round west end, half width
export const LONG = { a: [187.3, 9.7], b: [205.8, 8.5], r: 4.8, h: 2.9, posts: [[187.5, 9.7], [193.5, 9.3], [199.5, 8.9], [205, 8.5]] };

const TEAL = '#6f9a8e', PALE = '#b9cbc6', STEEL = '#c9cdcb', GLASS = '#8fc4b8', MILK = '#9eb0ae', CONC = '#b8b2a6', BLOCK = '#8f9493', STONE = '#c9b795', RING = '#aaa89f';
const POST_STEP = 5.42, RIB = 1.355;

/** Posts of a stop's roof: [u, v] every fourth rib, behind its middle. */
export function roofPosts([u0, u1, v0, v1]) {
  const n = Math.round((u1 - u0 - 1.2) / POST_STEP), v = v0 + (v1 - v0) * 0.62;
  return Array.from({ length: n + 1 }, (_, k) => [u0 + 0.6 + (k * (u1 - u0 - 1.2)) / n, v]);
}
/** Glass screens with a bench between the posts, in every second bay: [u0, u1, v]. */
export function screens(r) {
  const p = roofPosts(r);
  return p.slice(0, -1).map((a, k) => [a[0] + 0.9, p[k + 1][0] - 0.9, a[1]]).filter((_, k) => k % 2 === 1);
}

/** Top of a fountain's stone disc: 0.3 m over the highest point of the street round it. */
const discTop = (g, [u, v, r]) => 0.3 + Math.max(...Array.from({ length: 12 }, (_, k) => g(u + r * Math.cos(k * Math.PI / 6), v + r * Math.sin(k * Math.PI / 6))));
/** The water of the western fountain in the station's frame: middle and radius of the film, its level, the foot of every jet. */
export function fountain(env) {
  const D = DISCS[0], s = JETS.step * Math.SQRT1_2, n = [-2, -1, 0, 1, 2];
  return { at: uv(D[0], D[1]), r: D[2] - 0.16, y: discTop((u, v) => env.ground(...uv(u, v)), D) + 0.002, jets: n.flatMap((i) => n.map((j) => uv(D[0] + (i - j) * s, D[1] + (i + j) * s))) };
}

/** env.ground(u, v) in the station's frame. far: silhouettes only. */
export function buildSquare(B, env, lod) {
  const near = lod === 'near', g = (u, v) => env.ground(...uv(u, v));
  B.jt = 0;
  const box = (m, u0, u1, y0, y1, v0, v1, col, f) => { B.use(m); B.box(u0 + AT[0], u1 + AT[0], y0, y1, Math.min(v0, v1) + AT[1], Math.max(v0, v1) + AT[1], rgb(col), f); };
  const beam = (a, b, w, h, col) => { B.use('metal'); B.beam([a[0] + AT[0], a[1], a[2] + AT[1]], [b[0] + AT[0], b[1], b[2] + AT[1]], w, h, rgb(col), [0, 1, 0], true); };
  const pane = (pts, col = GLASS) => { B.use('glazing'); B.poly(pts.map(([u, y, v]) => [u + AT[0], y, v + AT[1]]), rgb(col)); };
  // the roofs: pale turquoise glass with a white print on it, what lies under it shows only faintly (aerial photo 2020, photos); jt = 1 tells the material
  const milky = (pts) => { B.jt = 1; pane(pts, MILK); B.jt = 0; };
  const flat = (u0, u1, v0, v1, y) => milky([[u0, y, v0], [u0, y, v1], [u1, y, v1], [u1, y, v0]]);
  // a wall of glass from (u0, v0) to (u1, v1) behind level rails
  const louvre = (u0, v0, u1, v1, y0, y1, n) => {
    pane([[u0, y0, v0], [u1, y0, v1], [u1, y1, v1], [u0, y1, v0]]);
    if (near) for (let k = 0; k < n; k++) { const y = y0 + ((k + 0.5) * (y1 - y0)) / n; beam([u0, y, v0], [u1, y, v1], 0.05, 0.05, STEEL); }
    const L = Math.hypot(u1 - u0, v1 - v0), m = Math.max(1, Math.round(L / 1.6));
    for (let k = 0; k <= m; k++) { const f = k / m, u = u0 + (u1 - u0) * f, v = v0 + (v1 - v0) * f; beam([u, y0 - 0.3, v], [u, y1 + 0.05, v], 0.07, 0.07, TEAL); }
  };

  for (const r of ROOFS) {
    const [u0, u1, v0, v1] = r, vm = (v0 + v1) / 2, out = Math.sign(v0 - v1), G = (u) => g(u, vm), n = Math.round((u1 - u0) / RIB);
    // the roof follows the ground in straight pieces from post to post
    const P = roofPosts(r), Y = (u) => { const a = P[0][0], b = P[P.length - 1][0], f = (u - a) / (b - a); return G(a) + (G(b) - G(a)) * f + 2.75; };
    const cut = Array.from({ length: near ? n + 1 : 3 }, (_, k, q = near ? n : 2) => u0 + ((u1 - u0) * k) / q);
    for (let k = 0; k + 1 < cut.length; k++) {
      const [a, b] = [cut[k], cut[k + 1]];
      milky([[a, Y(a) + 0.28, v0], [b, Y(b) + 0.28, v0], [b, Y(b) + 0.12, vm], [a, Y(a) + 0.12, vm]]);
      milky([[a, Y(a) + 0.12, vm], [b, Y(b) + 0.12, vm], [b, Y(b) + 0.2, v1], [a, Y(a) + 0.2, v1]]);
    }
    if (near) for (const u of cut) { beam([u, Y(u) + 0.24, v0 + out * 0.12], [u, Y(u) + 0.06, vm], 0.06, 0.09, PALE); beam([u, Y(u) + 0.06, vm], [u, Y(u) + 0.16, v1 - out * 0.12], 0.06, 0.09, PALE); }
    for (const d of [-0.16, 0.16]) beam([u0, Y(u0), vm + d], [u1, Y(u1), vm + d], 0.09, 0.16, PALE);
    for (const v of [v0, v1]) beam([u0, Y(u0) + (v === v0 ? 0.26 : 0.18), v], [u1, Y(u1) + (v === v0 ? 0.26 : 0.18), v], 0.05, 0.08, TEAL);
    for (const [u, v] of P) { beam([u, g(u, v) - 0.2, v], [u, Y(u) + 0.02, v], 0.14, 0.14, TEAL); beam([u, Y(u) - 0.05, v], [u, Y(u) - 0.05, vm + out * 0.5], 0.09, 0.12, TEAL); }
    for (const [a, b, v] of screens(r)) {
      const y = g((a + b) / 2, v);
      louvre(a, v, b, v, y + 0.35, y + 2.2, 7);
      if (near) { box('metal', a + 0.2, b - 0.2, y + 0.42, y + 0.48, v + out * 0.12, v + out * 0.55, '#7d5a3a'); for (const u of [a + 0.4, b - 0.4]) box('metal', u, u + 0.06, y - 0.05, y + 0.42, v + out * 0.15, v + out * 0.5, TEAL); }
    }
  }

  for (const [u0, u1, v0, v1, side] of PAVILIONS) {
    const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2, G = g(uc, vc), low = Math.min(g(u0, v0), g(u1, v0), g(u0, v1), g(u1, v1)) - 0.3, top = G + 3.95;
    const e0 = u0 + 0.35, e1 = u1 - 0.35, f0 = v0 + 0.35, f1 = v1 - 0.35, back = side > 0 ? e0 : e1, front = side > 0 ? e1 : e0;
    // stone plinth and the screen of rails on three sides, a glazed front to the island
    for (const v of [f0, f1]) { box('stone', e0, e1, low, G + 0.5, v - 0.12, v + 0.12, CONC); louvre(e0, v, e1, v, G + 0.5, G + 2.95, 10); }
    box('stone', back - 0.12, back + 0.12, low, G + 0.5, f0 - 0.12, f1 + 0.12, CONC); louvre(back, f0, back, f1, G + 0.5, G + 2.95, 10);
    { const x = front - side * 0.02; pane([[x, low, f0], [x, low, f1], [x, G + 2.95, f1], [x, G + 2.95, f0]]); }
    for (let k = 0; k <= 5; k++) { const v = f0 + ((f1 - f0) * k) / 5; beam([front, low, v], [front, G + 2.98, v], 0.08, 0.08, TEAL); }
    beam([front, G + 2.3, f0], [front, G + 2.3, f1], 0.08, 0.1, TEAL);
    // the shaft in the middle and the block on it
    const c = 2.1, b = 1.45;
    for (const [a, q] of [[uc - c, vc - c], [uc + c, vc - c], [uc + c, vc + c], [uc - c, vc + c]]) beam([a, low, q], [a, top, q], 0.16, 0.16, TEAL);
    pane([[uc - c, low, vc - c], [uc + c, low, vc - c], [uc + c, top, vc - c], [uc - c, top, vc - c]]); pane([[uc - c, low, vc + c], [uc + c, low, vc + c], [uc + c, top, vc + c], [uc - c, top, vc + c]]);
    pane([[uc - c, low, vc - c], [uc - c, low, vc + c], [uc - c, top, vc + c], [uc - c, top, vc - c]]); pane([[uc + c, low, vc - c], [uc + c, low, vc + c], [uc + c, top, vc + c], [uc + c, top, vc - c]]);
    box('metal', uc - b, uc + b, top + 0.05, top + 1.25, vc - b, vc + b, BLOCK); box('metal', uc - b - 0.1, uc + b + 0.1, top + 1.25, top + 1.33, vc - b - 0.1, vc + b + 0.1, STEEL);
    // glass roof: four sides round the block, sixteen ribs that reach past its edge
    const o = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], i = [[uc - b, vc - b], [uc + b, vc - b], [uc + b, vc + b], [uc - b, vc + b]];
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4, L = (p, q, f) => [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f];
      milky([[o[k][0], top + 0.1, o[k][1]], [o[j][0], top + 0.1, o[j][1]], [i[j][0], top, i[j][1]], [i[k][0], top, i[k][1]]]);
      beam([o[k][0], top + 0.08, o[k][1]], [o[j][0], top + 0.08, o[j][1]], 0.05, 0.08, TEAL);
      for (let q = 0; q < 4; q++) { const s = L(i[k], i[j], q / 4), t = L(o[k], o[j], q / 4), x = 0.45 / Math.hypot(t[0] - s[0], t[1] - s[1]); beam([s[0], top - 0.02, s[1]], [t[0] + (t[0] - s[0]) * x, top + 0.12, t[1] + (t[1] - s[1]) * x], 0.08, 0.12, '#dfe5e2'); }
    }
  }

  for (const [u0, u1, v] of WALLS) {
    const n = Math.round((u1 - u0) / 2.7);
    for (let k = 0; k < n; k++) {
      const a = u0 + ((u1 - u0) * k) / n, b = u0 + ((u1 - u0) * (k + 1)) / n, y = g(a, v), z = g(b, v);
      box('stone', a, b, Math.min(y, z) - 0.3, (y + z) / 2 + 0.5, v - 0.15, v + 0.15, CONC);
      beam([a, (y + z) / 2 + 1.05, v], [b, (y + z) / 2 + 1.05, v], 0.06, 0.06, STEEL);
      if (near) { beam([a, (y + z) / 2 + 0.75, v], [b, (y + z) / 2 + 0.75, v], 0.04, 0.04, STEEL); beam([a, y + 0.4, v], [a, y + 1.06, v], 0.06, 0.06, STEEL); }
    }
    beam([u1, g(u1, v) + 0.4, v], [u1, g(u1, v) + 1.06, v], 0.06, 0.06, STEEL);
  }

  for (const [u, v] of COLUMNS) {
    const y = g(u, v), h = y + 3.3, r = 1.55, c = 0.95;
    B.use('metal'); B.cyl(u + AT[0], v + AT[1], 0.5, y - 0.1, h, rgb('#5e7a72'), { seg: near ? 20 : 8 });
    for (const [a, b] of [[-c, -c], [c, -c], [c, c], [-c, c]]) beam([u + a, y - 0.1, v + b], [u + a, h, v + b], 0.07, 0.07, TEAL);
    for (const s of [-1, 1]) {
      if (near) for (let k = 0; k < 9; k++) { const q = y + 0.55 + k * 0.29; beam([u - c, q, v + s * c], [u + c, q, v + s * c], 0.04, 0.05, PALE); }
      box('metal', u + s * 0.62, u + s * 0.66, y + 0.8, y + 2.6, v - 0.6, v + 0.6, s > 0 ? '#23252b' : '#7c2b33');
    }
    flat(u - r, u + r, v - r, v + r, h + 0.06);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4, d = k % 2 ? r * 1.38 : r; beam([u, h, v], [u + d * Math.cos(a), h + 0.03, v + d * Math.sin(a)], 0.05, 0.06, PALE); }
  }

  for (const [u, v, r, R, rays] of DISCS) {
    // the pale ring lies in the street, draped; the disc stands 0.3 m over its highest point
    const seg = near ? 48 : 24, at = (a, q, up = 0.02) => { const x = u + q * Math.cos(a), z = v + q * Math.sin(a); return [x + AT[0], g(x, z) + up, z + AT[1]]; };
    B.use('stone');
    const col = rgb(RING), rows = near ? 4 : 2;
    for (let k = 0; k < seg; k++) for (let q = 0; q < rows; q++) {
      const a = (k * 2 * Math.PI) / seg, b = ((k + 1) * 2 * Math.PI) / seg, r0 = r - 0.1 + ((R - r + 0.1) * q) / rows, r1 = r - 0.1 + ((R - r + 0.1) * (q + 1)) / rows;
      B.poly([at(a, r1), at(a, r0), at(b, r0), at(b, r1)], col);
    }
    const top = discTop(g, [u, v, r]);
    B.cyl(u + AT[0], v + AT[1], r, top - 0.75, top, rgb(STONE), { seg, top: true });
    if (!near) continue;
    B.use('stone'); B.jt = 0;
    const line = (a, b, w = 0.05) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / d) * w / 2, nz = ((b[0] - a[0]) / d) * w / 2, y = top + 0.004, X = u + AT[0], Z = v + AT[1];
      B.poly([[X + a[0] + nx, y, Z + a[1] + nz], [X + b[0] + nx, y, Z + b[1] + nz], [X + b[0] - nx, y, Z + b[1] - nz], [X + a[0] - nx, y, Z + a[1] - nz]], rgb('#6d6250'), null, [0, 1, 0]); };
    if (rays) {
      for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, s = k % 2 ? 2.0 : 0.75; line([s * Math.cos(a), s * Math.sin(a)], [(r - 0.45) * Math.cos(a), (r - 0.45) * Math.sin(a)]); }
      for (const q of [0.75, 2.0, 3.0, r - 0.45]) for (let k = 0; k < 32; k++) { const a = (k * Math.PI) / 16, b = ((k + 1) * Math.PI) / 16; line([q * Math.cos(a), q * Math.sin(a)], [q * Math.cos(b), q * Math.sin(b)]); }
      B.use('metal'); B.cyl(u + AT[0], v + AT[1], 0.42, top, top + 0.03, rgb('#3f6b62'), { seg: 20, top: true });
    } else {
      const m = r - 0.3;
      for (let k = -3; k <= 3; k++) { const q = k * 0.95, s = Math.sqrt(Math.max(0, m * m - q * q)), c = Math.SQRT1_2; line([(q - s) * c, (q + s) * c], [(q + s) * c, (q - s) * c]); line([(-q - s) * c, (q - s) * c], [(-q + s) * c, (q + s) * c]); }
    }
  }

  { // the long roof east of the roundabout
    const { a, b, r, h, posts } = LONG, d = [(b[0] - a[0]), (b[1] - a[1])], L = Math.hypot(...d), t = [d[0] / L, d[1] / L], n = [-t[1], t[0]];
    const y = Math.max(...posts.map(([u, v]) => g(u, v - 6))) + h, m = near ? 14 : 8, ring = [[b[0] + n[0] * r, b[1] + n[1] * r]];
    for (let k = 0; k <= m; k++) { const q = Math.PI / 2 + (Math.PI * k) / m, c = Math.cos(q) * r, s = Math.sin(q) * r; ring.push([a[0] + t[0] * c + n[0] * s, a[1] + t[1] * c + n[1] * s]); }
    ring.push([b[0] - n[0] * r, b[1] - n[1] * r]);
    B.use('metal');
    const P = (q, up) => [q[0] + AT[0], y + up, q[1] + AT[1]];
    B.poly(ring.map((q) => P(q, 0.3)).reverse(), rgb('#6b6b66'), null, [0, 1, 0]); B.poly(ring.map((q) => P(q, 0)), rgb('#8a8a84'), null, [0, -1, 0]);
    for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; B.quad(P(p, 0), P(q, 0), P(q, 0.3), P(p, 0.3), rgb('#7d7d77')); }
    for (const [u, v] of posts) beam([u, g(u, v) - 0.3, v], [u, y + 0.02, v], 0.28, 0.28, '#77807c');
    if (near) for (let k = 0; k <= 6; k++) { const s = (L * k) / 6, p = [a[0] + t[0] * s, a[1] + t[1] * s]; beam([p[0] - n[0] * r * 0.98, y + 0.32, p[1] - n[1] * r * 0.98], [p[0] + n[0] * r * 0.98, y + 0.32, p[1] + n[1] * r * 0.98], 0.07, 0.06, '#55554f'); }
  }
  B.use('stone');
}

/** Solid parts: { walls: [[u0, v0, u1, v1, height]], circles: [[u, v, r, height]] } in the station's frame. */
export function squareSolids() {
  const walls = [], circles = [], wall = (a, b, c, d, h) => walls.push([...uv(a, b), ...uv(c, d), h]);
  for (const r of ROOFS) {
    for (const [u, v] of roofPosts(r)) circles.push([...uv(u, v), 0.12, 2.7]);
    for (const [a, b, v] of screens(r)) wall(a, v, b, v, 2.2);
  }
  for (const [u0, u1, v0, v1] of PAVILIONS) { const a = u0 + 0.35, b = u1 - 0.35, c = v0 + 0.35, d = v1 - 0.35; wall(a, c, b, c, 3); wall(b, c, b, d, 3); wall(b, d, a, d, 3); wall(a, d, a, c, 3); }
  for (const [u0, u1, v] of WALLS) wall(u0, v, u1, v, 1.1);
  for (const [u, v] of COLUMNS) circles.push([...uv(u, v), 1.2, 3.3]);
  for (const [u, v, r] of DISCS) circles.push([...uv(u, v), r, 0.5]);
  for (const [u, v] of LONG.posts) circles.push([...uv(u, v), 0.22, 3.5]);
  return { walls, circles };
}
