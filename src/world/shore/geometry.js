// Geometry of the shore (w19): bathing deck, jetties, landing stages, coping, pedal boats, buoys, the long basin and the labyrinth
// on Place de la Navigation, fountains with an outline. Node-safe: plain arrays from the hero-lakeside kit, one part per material.
import earcut from 'earcut';
import { OF } from './olympic-plan.js';
import { buildOlympic } from './olympic.js';
import { MB, sound as mirrorSound } from './montbenon-plan.js';
import { buildMontbenon } from './montbenon.js';
import { Kit, hex, mul, rnd } from '../hero-lakeside/kit.js';
import { deckFrame, copingPoints, parapets, cheeks, basinCurve, basinRing, rimGround, pairs, deckSteps, moles, quayEdges, within, SLAB_UP } from './layout.js';

export const MATS = ['stone', 'wood', 'concrete', 'paint', 'water', 'pave', 'flute', 'curtain', 'film', 'leaves'];   // flute, curtain: olympic.js; film, leaves: montbenon.js
const C = {
  coping: hex('#c6c5bf'), walk: hex('#aeaca6'), step: hex('#c9c3b2'), riser: hex('#8f8a7c'), rim: hex('#b9b4a8'), parapet: hex('#b7b6b0'), stage: hex('#a9a69c'), side: hex('#7d7a72'),
  plank: hex('#9b9384'), bath: hex('#a97564'), joint: hex('#5d3d34'), pile: hex('#5b5348'), steel: hex('#a7adb0'), white: hex('#e8e8e2'),
  yellow: hex('#e8c21f'), blue: hex('#2f5fae'), red: hex('#b52a2a'), dark: hex('#2b2d2f'), foam: hex('#d3dcdc'), plinth: hex('#8b8c88'),
  labyrinth: [0.259, 0.191, 0.181], floor: [0.42, 0.32, 0.295], roof: hex('#b0693f'), grating: hex('#8d9496'), edge: hex('#8f7764'), ochre: hex('#9c7650'), mast: hex('#eceae4'),
};
const D2R = Math.PI / 180;
export const OLYMPIC = { far: 110, reach: 700 };   // m
export const newKit = () => new Kit(MATS);

/** Plan rectangle of a deck piece (u0..u1, v0..v1) with top heights at u0 / u1 and a thickness. */
function slab(k, mat, F, u0, u1, v0, v1, th, col, lift = 0) {
  const p = (u, v, dy) => { const [x, z] = F.P(u, v); return [x, F.y(u) + lift + dy, z]; };
  k.quad(mat, p(u0, v0, 0), p(u1, v0, 0), p(u1, v1, 0), p(u0, v1, 0), col, [0, 1, 0]);
  const s = mul(col, 0.8), t = [F.t[0], 0, F.t[1]], n = [F.n[0], 0, F.n[1]], neg = (q) => q.map((v) => -v);
  k.quad(mat, p(u0, v0, 0), p(u1, v0, 0), p(u1, v0, -th), p(u0, v0, -th), s, neg(n));
  k.quad(mat, p(u0, v1, 0), p(u1, v1, 0), p(u1, v1, -th), p(u0, v1, -th), s, n);
  k.quad(mat, p(u0, v0, 0), p(u0, v1, 0), p(u0, v1, -th), p(u0, v0, -th), s, neg(t));
  k.quad(mat, p(u1, v0, 0), p(u1, v1, 0), p(u1, v1, -th), p(u1, v0, -th), s, t);
}

function railing(k, F, u0, v0, u1, v1, h = 0.95) {
  const L = Math.hypot(u1 - u0, v1 - v0), n = Math.max(1, Math.round(L / 1.6));
  const at = (t, y) => { const u = u0 + (u1 - u0) * t, [x, z] = F.P(u, v0 + (v1 - v0) * t); return [x, F.y(u) + y, z]; };
  for (let i = 0; i <= n; i++) k.strut('paint', at(i / n, 0), at(i / n, h), 0.045, C.steel);
  for (const y of [h, h * 0.66, h * 0.33]) k.strut('paint', at(0, y), at(1, y), y === h ? 0.05 : 0.022, C.steel);
}

function ladder(k, F, x, z) { // on the edge of a deck, down into the water
  const v = (x - F.P(0, 0)[0]) * F.n[0] + (z - F.P(0, 0)[1]) * F.n[1], y = F.y(F.L);
  const q = (dv, out, h) => { const [a, b] = F.P(F.L + out, v + dv); return [a, y + h, b]; };
  for (const s of [-0.26, 0.26]) {
    k.strut('paint', q(s, -0.45, 0), q(s, -0.35, 0.85), 0.04, C.steel);
    k.strut('paint', q(s, -0.35, 0.85), q(s, 0.12, 0.8), 0.04, C.steel);
    k.strut('paint', q(s, 0.12, 0.8), q(s, 0.12, -1.5), 0.04, C.steel);
  }
  for (let h = -0.2; h > -1.5; h -= 0.28) k.strut('paint', q(-0.26, 0.12, h), q(0.26, 0.12, h), 0.035, C.steel);
}

const post = (k, x, z, y0, y1, r, col, mat = 'wood') => k.lathe(mat, x, z, [[r, y0], [r, y1], [0.001, y1 + 0.01]], 8, col);

export function buildDeck(k, d, lake, ground) {
  const F = deckFrame(d, lake), bed = lake - 2.4, W = F.half;
  if (d.mat === 'grating') {
    slab(k, 'paint', F, 0, F.L, -W, W, 0.05, C.grating);
    for (const v of [-W, W]) { const [a, b] = [F.P(0, v), F.P(F.L, v)]; k.strut('paint', [a[0], F.y(0) - 0.15, a[1]], [b[0], F.y(F.L) - 0.15, b[1]], 0.16, C.steel); }
    for (const v of [-W, W]) post(k, ...F.P(F.L - 0.3, v), bed, F.y(F.L) + 0.5, 0.11, C.steel, 'paint');
  } else if (d.mat === 'plank') {
    const n = Math.max(1, Math.round(F.L / 1.9));
    for (let i = 0; i < n; i++) slab(k, 'wood', F, (F.L * i) / n + 0.006, (F.L * (i + 1)) / n - 0.006, -W, W, 0.16, mul(C.plank, 1.5 + 0.35 * rnd(i, d.a[0] * 10, 3)));
    for (let u = 1.2; u < F.L; u += Math.max(2.6, F.L / 4 - 0.3)) for (const v of W > 0.7 ? [-W + 0.15, W - 0.15] : [0]) post(k, ...F.P(u, v), bed, F.y(u) - 0.1, 0.1, mul(C.pile, 1.6));
    if (W < 1.2) for (const v of [-W + 0.06, W - 0.06]) post(k, ...F.P(F.L - 0.15, v), F.y(F.L) - 0.5, F.y(F.L) + 0.55, 0.05, C.steel, 'paint');
  } else if (d.mat === 'bath') {
    // boards along the shore in panels of 2.8 × 1.8 m
    const nu = 5, nv = 8;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u0 = (F.L * i) / nu, v0 = -W + (d.w * j) / nv;
      slab(k, 'wood', F, u0 + 0.012, u0 + F.L / nu - 0.012, v0 + 0.012, v0 + d.w / nv - 0.012, 0.05, mul(C.bath, 1.9 + 0.35 * rnd(i, j, 5)));
    }
    slab(k, 'wood', F, 0.05, F.L - 0.05, -W + 0.05, W - 0.05, 0.3, mul(C.joint, 1.2), -0.035);
    for (let j = 0; j <= 8; j++) for (const u of [0.6, F.L / 2, F.L - 0.5]) post(k, ...F.P(u, -W + 0.4 + ((d.w - 0.8) * j) / 8), bed, F.y(u) - 0.3, 0.13, mul(C.pile, 1.6));
    railing(k, F, 0.1, -W + 0.06, F.L - 0.1, -W + 0.06); railing(k, F, 0.1, W - 0.06, F.L - 0.1, W - 0.06);
  } else {
    slab(k, 'concrete', F, 0, F.L, -W, W, d.mat === 'stage' ? 0.5 : 0.3, d.mat === 'stage' ? C.stage : C.rim);
    const step = d.mat === 'stage' ? 5.5 : 4;
    for (let u = 0.8; u < F.L; u += step) for (const v of [-W + 0.5, W - 0.5]) if (ground(...F.P(u, v)) < lake + 0.3) post(k, ...F.P(u, v), bed, F.y(u) - 0.4, d.mat === 'stage' ? 0.28 : 0.16, C.side, 'concrete');
  }
  if (d.fenders) {        // timbers the boats lie against: 1 / -1 one long side, 2 both, 3 the far end
    const row = [];
    for (const s of d.fenders === 2 ? [-1, 1] : d.fenders === 3 ? [] : [d.fenders]) for (let u = 1; u < F.L; u += 3.2) row.push([u, s * (W + 0.14)]);
    if (d.fenders === 3) for (let v = -W + 0.5; v < W; v += 2.7) row.push([F.L + 0.14, v]);
    for (const [u, v] of row) post(k, ...F.P(u, v), bed, F.y(0) + 0.35, 0.14, mul(C.pile, 1.7));
    for (const [u, v] of row.filter((_, i) => i % 3 === 1)) { const [x, z] = F.P(u + (d.fenders === 3 ? -0.7 : 0), v - Math.sign(v) * (d.fenders === 3 ? 0 : 0.7)); k.lathe('paint', x, z, [[0.13, F.y(0)], [0.1, F.y(0) + 0.22], [0.19, F.y(0) + 0.27], [0.19, F.y(0) + 0.34], [0.001, F.y(0) + 0.36]], 10, C.dark); }
  }
  if (d.rail) { railing(k, F, 0, -W, F.L, -W, 1.0); railing(k, F, 0, W, F.L, W, 1.0); }
  for (const [x, z] of d.ladders ?? []) ladder(k, F, x, z);
  for (const s of deckSteps(d, lake, ground) ?? []) {
    const q = (p, o) => [p[0] + s.t[0] * o, p[1] + s.t[1] * o], m = (s.from + s.to) / 2;
    k.beam('concrete', q(s.a, m), q(s.b, m), s.to - s.from, F.y(0) - 0.2, s.y, C.step);
  }
  if (d.shower) {
    const [x, z] = d.shower, y = F.y(0);
    k.strut('paint', [x, y, z], [x, y + 2.3, z], 0.09, C.steel); k.strut('paint', [x, y + 2.28, z], [x + F.t[0] * 0.45, y + 2.28, z + F.t[1] * 0.45], 0.05, C.steel);
    k.lathe('paint', x + F.t[0] * 0.45, z + F.t[1] * 0.45, [[0.09, y + 2.2], [0.03, y + 2.27]], 8, C.steel);
  }
  if (d.roof) {           // open pavilion over the root of a pier
    const [x, z, w] = d.roof, y = F.y(0), h = w / 2, base = Math.max(y, ground(x, z) + 0.02);
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const px = x + (F.t[0] * a + F.n[0] * b) * (h - 0.35), pz = z + (F.t[1] * a + F.n[1] * b) * (h - 0.35); k.strut('wood', [px, base - 0.6, pz], [px, base + 2.4, pz], 0.14, mul(C.pile, 2)); }
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (F.t[0] * a + F.n[0] * b) * h, base + 2.35, z + (F.t[1] * a + F.n[1] * b) * h]);
    for (let i = 0; i < 4; i++) { k.tri('paint', c[i], c[(i + 1) % 4], [x, base + 3.5, z], C.roof); k.tri('wood', c[i], c[(i + 1) % 4], [x, base + 3.4, z], C.pile, [0, -1, 0]); }
  }
}

export function buildCoping(k, s, lake, ground) {
  const P = copingPoints(s, lake, ground);
  let u = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], o = 0.06, c = mul(C.coping, 0.92 + 0.14 * rnd(a.x * 10, a.z * 10, 1)), L = Math.hypot(b.x - a.x, b.z - a.z), q = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d];
    k.quad('stone', q(a, -s.cope, a.top), q(b, -s.cope, b.top), q(b, o, b.top), q(a, o, a.top), c, [0, 1, 0]);
    k.quad('stone', q(a, o, a.top), q(b, o, b.top), q(b, o, b.top - 1.1), q(a, o, a.top - 1.1), mul(c, 0.75), [a.nx, 0, a.nz]);
    k.quad('stone', q(a, -s.cope, a.top), q(b, -s.cope, b.top), q(b, -s.cope, b.top - 0.4), q(a, -s.cope, a.top - 0.4), mul(c, 0.75), [-a.nx, 0, -a.nz]);
    u += L;
  }
  return u;
}

const POST = { up: 4.6, r: 0.07, head: [0.85, 0.12] };   // m: the lamps on the moles, every 25 m (photo of 2023: a white square plate on a white post)
/** A mole (w19): its concrete walk from the harbour's edge to the low wall on the lake side, that wall round the head and back to the land, and the lamps. */
export function buildMole(k, m, edge) {
  const up = [0, 1, 0], ring = m.walk, q = (p, d, y) => [p.x + p.nx * p.bend * d, y, p.z + p.nz * p.bend * d];
  const tri = earcut(ring.flatMap((p) => [p.x, p.z]));
  for (let i = 0; i < tri.length; i += 3) k.tri('concrete', ...[0, 1, 2].map((j) => { const p = ring[tri[i + j]]; return [p.x, p.y + SLAB_UP, p.z]; }), C.walk, up);
  for (let i = 0; i + 1 < m.back.length; i++) {
    const a = m.back[i], b = m.back[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = [-(b.z - a.z) / L, 0, (b.x - a.x) / L], c = mul(C.coping, 0.94 + 0.1 * rnd(a.x * 10, a.z * 10, 1));
    k.quad('concrete', q(a, 0, a.top), q(b, 0, b.top), q(b, m.wall, b.top), q(a, m.wall, a.top), c, up);
    k.quad('concrete', q(a, m.wall, a.top), q(b, m.wall, b.top), q(b, m.wall, b.top - m.high - 0.2), q(a, m.wall, a.top - m.high - 0.2), C.parapet, n);
    k.quad('concrete', q(a, 0, a.top), q(b, 0, b.top), q(b, 0, b.top - 1.6), q(a, 0, a.top - 1.6), mul(C.parapet, 0.85), n.map((v) => -v));
  }
  for (const [p, r] of [[m.back[0], m.back[1]], [m.back.at(-1), m.back.at(-2)]]) {
    const L = Math.hypot(p.x - r.x, p.z - r.z), t = [(p.x - r.x) / L, 0, (p.z - r.z) / L];
    k.quad('concrete', q(p, 0, p.top), q(p, m.wall, p.top), q(p, m.wall, p.top - 1.2), q(p, 0, p.top - 1.2), C.parapet, t);
  }
  // joints across the walk, every 5 m from the edge to the wall
  let s = 0;
  const E = edge.pts;
  for (let i = 0; i + 1 < E.length; i++) {
    const a = E[i], b = E[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), n = [-(b.z - a.z) / L, (b.x - a.x) / L], t = [n[1], -n[0]];
    for (; s < L; s += 5) {
      const x = a.x + t[0] * s, z = a.z + t[1] * s, w = toWall(m, x, z, n);
      if (!w || !within(m.walk, x + n[0] * 0.6, z + n[1] * 0.6)) continue;
      const y = a.y + ((b.y - a.y) * s) / L + SLAB_UP + 0.004, r = (d, o) => [x + n[0] * d + t[0] * o, y, z + n[1] * d + t[1] * o];
      k.quad('concrete', r(edge.stone, -0.012), r(edge.stone, 0.012), r(w, 0.012), r(w, -0.012), mul(C.walk, 0.55), up);
    }
    s -= L;
  }
  for (const [x, z] of m.lamps) {
    const y = ring.reduce((b, p) => { const d = Math.hypot(p.x - x, p.z - z); return d < b[0] ? [d, p.y] : b; }, [Infinity, 0])[1], [w, h] = POST.head;
    k.lathe('paint', x, z, [[POST.r * 1.8, y - 0.1], [POST.r * 1.8, y + 0.5], [POST.r, y + 0.55], [POST.r * 0.8, y + POST.up]], 8, C.mast);
    k.lathe('paint', x, z, [[0.001, y + POST.up - h], [w / 2, y + POST.up - h * 0.6], [w / 2, y + POST.up], [0.001, y + POST.up + h * 0.5]], 12, C.white);
  }
}
/** How far (m) from the edge at (x, z) inland, along n, the low wall's inner face is; 0: farther than 6 m. */
function toWall(m, x, z, n) {
  let best = 6;
  for (let i = 0; i + 1 < m.back.length; i++) {
    const a = m.back[i], b = m.back[i + 1], ex = b.x - a.x, ez = b.z - a.z, det = n[0] * ez - n[1] * ex;
    if (Math.abs(det) < 1e-6) continue;
    const t = ((a.x - x) * ez - (a.z - z) * ex) / det, u = ((a.x - x) * n[1] - (a.z - z) * n[0]) / det;
    if (t > 0.5 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best < 6 ? best - m.wall : 0;
}

const BLOCK = 2.4, LEDGE = { out: 0.32, thick: 0.24 }, END = { long: 0.85, out: 0.12, up: 0.07 };   // m
/** A run of the quay's parapet as the city rebuilt it from 2015 to 2025, true to the old one (its photos; laser of 2025): smooth pale concrete in
 *  blocks with a thin joint between them; towards the lake a ledge level with the paving; at both ends a thicker, slightly higher block. */
export function buildParapet(k, { w, high, pts: P }) {
  const q = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d], up = [0, 1, 0], S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const L = S.at(-1), n = Math.max(1, Math.round(L / BLOCK));
  const at = (s) => {
    let i = 0; while (i + 2 < P.length && S[i + 1] <= s) i++;
    const a = P[i], b = P[i + 1], t = (s - S[i]) / (S[i + 1] - S[i]), f = (j) => a[j] + (b[j] - a[j]) * t;
    return { x: f('x'), z: f('z'), top: f('top'), nx: f('nx'), nz: f('nz') };
  };
  const cuts = [...new Set([...S, ...Array.from({ length: n + 1 }, (_, j) => (L * j) / n)].map((s) => Math.round(s * 100) / 100))].sort((a, b) => a - b).filter((s, i, A) => i === 0 || s - A[i - 1] > 0.05);
  cuts[cuts.length - 1] = L;
  const led = high - 0.02, piece = (a, b, v) => {                              // led: the ledge lies about level with the paving
    const out = [a.nx + b.nx, 0, a.nz + b.nz], c = mul(C.coping, v), body = mul(C.parapet, v);
    return { out, c, body, back: [-out[0], 0, -out[2]], face: (d, y0, e, y1, col, m) => k.quad('concrete', q(a, d, a.top - y0), q(b, d, b.top - y0), q(b, e, b.top - y1), q(a, e, a.top - y1), col, m) };
  };
  for (let i = 0; i + 1 < cuts.length; i++) {
    const { out, back, c, body, face } = piece(at(cuts[i]), at(cuts[i + 1]), 0.95 + 0.09 * rnd(Math.floor(((cuts[i] + cuts[i + 1]) / 2 / L) * n), P[0].x * 7, 3));
    face(-w, 0, 0, 0, c, up);
    face(-w, 0, -w, high + 0.45, body, back);
    face(0, 0, 0, led, body, out);
  }
  for (let i = 0; i + 1 < P.length; i++) {                                     // the ledge and the wall under it have no blocks: from bend to bend
    const { out, c, body, face } = piece(P[i], P[i + 1], 0.995);
    face(0, led, LEDGE.out, led, mul(c, 0.96), up);
    face(LEDGE.out, led, LEDGE.out, led + LEDGE.thick, mul(body, 0.97), out);
    face(0.1, led + LEDGE.thick - 0.01, 0.1, 2.6, mul(body, 0.72), out);
  }
  for (let j = 1; j < n; j++) {                                                // the joints
    const p = at((L * j) / n), tx = p.nz * 0.011, tz = -p.nx * 0.011, dark = mul(C.parapet, 0.5), r = (d, y, s) => [p.x + p.nx * d + tx * s, y, p.z + p.nz * d + tz * s];
    k.quad('concrete', r(-w, p.top + 0.002, -1), r(-w, p.top + 0.002, 1), r(0, p.top + 0.002, 1), r(0, p.top + 0.002, -1), dark, up);
    for (const [d, to, m] of [[0.002, high - 0.02, 1], [-w - 0.002, high + 0.1, -1]]) k.quad('concrete', r(d, p.top, -1), r(d, p.top, 1), r(d, p.top - to, 1), r(d, p.top - to, -1), dark, [p.nx * m, 0, p.nz * m]);
  }
  for (const [p, r] of [[P[0], P[1]], [P.at(-1), P.at(-2)]]) {
    const l = Math.hypot(p.x - r.x, p.z - r.z), m = [(p.x - r.x) / l, 0, (p.z - r.z) / l], o = [-m[2], 0, m[0]], s = Math.sign(o[0] * p.nx + o[2] * p.nz), y = p.top + END.up;
    box(k, [p.x - m[0] * END.long, p.z - m[2] * END.long], [p.x, p.z], [o[0] * s, o[2] * s], -w - END.out, END.out, [y, y], y - 2.6);
  }
}

/** A concrete block from a to b, across n from d0 to d1, its top at y[0] over a and y[1] over b. */
function box(k, a, b, n, d0, d1, [ya, yb], foot) {
  const q = (p, d, y) => [p[0] + n[0] * d, y, p[1] + n[1] * d], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, 0, (b[1] - a[1]) / L];
  k.quad('concrete', q(a, d0, ya), q(b, d0, yb), q(b, d1, yb), q(a, d1, ya), C.coping, [0, 1, 0]);
  for (const [d, m] of [[d0, -1], [d1, 1]]) k.quad('concrete', q(a, d, ya), q(b, d, yb), q(b, d, foot), q(a, d, foot), C.parapet, [n[0] * m, 0, n[1] * m]);
  for (const [p, y, m] of [[a, ya, -1], [b, yb, 1]]) k.quad('concrete', q(p, d0, y), q(p, d1, y), q(p, d1, foot), q(p, d0, foot), C.parapet, [t[0] * m, 0, t[2] * m]);
}

/** The slim wall going down beside the steps at an opening. */
export function buildCheek(k, { a, b, w }) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = [-(b.z - a.z) / L, (b.x - a.x) / L];
  box(k, [a.x, a.z], [b.x, b.z], n, -w / 2, w / 2, [a.top, b.top], b.top - 1.6);
}

/** A pedal boat on the beach, 4.1 × 1.75 m: two floats, a tub between them, two seats, the steering lever. */
export function buildPedalo(k, [x, z, deg, colour], ground) {
  const h = deg * D2R, f = [Math.sin(h), -Math.cos(h)], s = [-f[1], f[0]];
  const y0 = ground(x + f[0] * 1.5, z + f[1] * 1.5), y1 = ground(x - f[0] * 1.5, z - f[1] * 1.5), l0 = ground(x + s[0] * 0.7, z + s[1] * 0.7), l1 = ground(x - s[0] * 0.7, z - s[1] * 0.7);
  const P = (a, b, y) => [x + f[0] * a + s[0] * b, (y0 + y1) / 2 + ((y0 - y1) / 3) * a + ((l0 - l1) / 1.4) * b + 0.03 + y, z + f[1] * a + s[1] * b];
  const hull = { y: C.yellow, b: C.blue, w: C.white, r: C.white }[colour], seat = { y: C.blue, b: C.yellow, w: mul(C.white, 0.7), r: C.red }[colour];
  const box = (a0, a1, b0, b1, ya, yb, col, nose = 0) => {
    const p = [[a0, b0], [a1 - nose, b0], [a1, (b0 + b1) / 2], [a1 - nose, b1], [a0, b1]].filter((_, i) => nose || i !== 2);
    const top = p.map(([a, b]) => P(a, b, yb)), low = p.map(([a, b]) => P(a * 0.96, b, ya));
    k.poly('paint', top, col, [0, 1, 0]);
    const cx = P((a0 + a1) / 2, (b0 + b1) / 2, 0);
    for (let i = 0; i < p.length; i++) { const j = (i + 1) % p.length, m = [(top[i][0] + top[j][0]) / 2 - cx[0], 0, (top[i][2] + top[j][2]) / 2 - cx[2]]; k.quad('paint', low[i], low[j], top[j], top[i], mul(col, 0.85), m); }
  };
  for (const b of [-0.86, 0.42]) box(-2.02, 2.05, b, b + 0.44, 0, 0.42, hull, 0.5);
  box(-1.75, 1.35, -0.45, 0.45, 0.18, 0.34, mul(hull, 0.8));
  for (const a of [-1.15, 0.1]) { box(a, a + 0.52, -0.62, 0.62, 0.34, 0.6, seat); box(a - 0.14, a, -0.62, 0.62, 0.34, 0.98, seat); }
  box(0.95, 1.12, -0.4, 0.4, 0.34, 0.66, C.dark);
  k.strut('paint', P(0.4, 0, 0.55), P(0.4, 0, 0.9), 0.04, C.steel);
}

export function buildBuoy(k, x, z, lake) {
  k.lathe('paint', x, z, [[0.001, lake - 0.2], [0.17, lake - 0.12], [0.24, lake + 0.03], [0.17, lake + 0.18], [0.05, lake + 0.25], [0.001, lake + 0.26]], 12, C.yellow);
}

/** The long basin with its steps, jets and spring. */
export function buildBasin(k, B, lake) {
  const water = lake + B.water, P = basinCurve(B, lake), T = B.treads, W = B.tread, ring = basinRing(B);
  const tri = earcut(ring.flat());
  for (let i = 0; i < tri.length; i += 3) k.tri('water', ...[0, 1, 2].map((j) => [ring[tri[i + j]][0], water, ring[tri[i + j]][1]]), C.floor, [0, 1, 0]);
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], q = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d], n = [-a.nx, 0, -a.nz], ha = (a.top - water) / (T + 1), hb = (b.top - water) / (T + 1);
    for (let j = 0; j <= T; j++) {
      const d = j * W, y0a = water + ha * j - (j ? 0 : 0.2), y0b = water + hb * j - (j ? 0 : 0.2), y1a = water + ha * (j + 1), y1b = water + hb * (j + 1);
      const c = mul(C.step, 0.93 + 0.12 * rnd(i, j, 2)), wide = j === T ? 0.45 : W;
      k.quad('stone', q(a, d, y0a), q(b, d, y0b), q(b, d, y1b), q(a, d, y1a), C.riser, n);
      k.quad('stone', q(a, d, y1a + (j === T ? 0.02 : 0)), q(b, d, y1b + (j === T ? 0.02 : 0)), q(b, d + wide, y1b + (j === T ? 0.02 : 0)), q(a, d + wide, y1a + (j === T ? 0.02 : 0)), c, [0, 1, 0]);
    }
  }
  for (const [p, dir] of [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]]) {      // both ends closed
    const n = [p.x - dir.x, 0, p.z - dir.z], h = (p.top - water) / (T + 1);
    for (let j = 0; j <= T; j++) k.quad('stone', [p.x + p.nx * j * W, water - 0.3, p.z + p.nz * j * W], [p.x + p.nx * (j + 1) * W, water - 0.3, p.z + p.nz * (j + 1) * W], [p.x + p.nx * (j + 1) * W, water + h * (j + 1), p.z + p.nz * (j + 1) * W], [p.x + p.nx * j * W, water + h * (j + 1), p.z + p.nz * j * W], C.riser, n);
  }
  const e = pairs(B.edge);                                          // a thin band along the square, level with the paving
  for (let i = 0; i + 1 < e.length; i++) k.beam('stone', e[i], e[i + 1], 0.12, water - 0.2, water + 0.03, C.edge, false);
  for (let i = 0; i + 1 < P.length; i++) {                          // and an ochre one at the foot of the steps, just out of the water
    const a = P[i], b = P[i + 1], q = (p, d, y) => [p.x + p.nx * d, y, p.z + p.nz * d];
    k.quad('stone', q(a, -0.24, water + 0.02), q(b, -0.24, water + 0.02), q(b, 0, water + 0.02), q(a, 0, water + 0.02), C.ochre, [0, 1, 0]);
    k.quad('stone', q(a, -0.24, water + 0.02), q(b, -0.24, water + 0.02), q(b, -0.24, water - 0.2), q(a, -0.24, water - 0.2), mul(C.ochre, 0.7), [-a.nx, 0, -a.nz]);
  }
  k.jets ??= [];
  for (const [x0, z0, x1, z1, n] of B.jets) for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    k.jets.push({ x: x0 + (x1 - x0) * t, y: water, z: z0 + (z1 - z0) * t, h: B.jet + 0.16 * (rnd(i, n, 7) - 0.5) });
  }
  k.jets.push({ x: B.spring[0], y: water, z: B.spring[1], h: B.spring[2], w: 0.62 });
  const [gx, gz, deg, gl, gw] = B.grate, c = Math.cos(deg * D2R), s = Math.sin(deg * D2R);
  k.beam('paint', [gx - (c * gl) / 2, gz - (s * gl) / 2], [gx + (c * gl) / 2, gz + (s * gl) / 2], gw, water - 0.05, water + 0.02, C.dark, false);
}

/** The white light masts along the harbour: a flat tapering column, two lamps that shine up, a curved white reflector over them. */
export function buildMast(k, [x, z], M, ground) {
  const [tx, tz] = M.t, y0 = ground(x, z) - 0.2, top = y0 + 0.2 + M.top, col = top - 1.5, p = (u, v, y) => [x + tx * u - tz * v, y, z + tz * u + tx * v];
  const n = { '-1': [-tx, 0, -tz], 1: [tx, 0, tz] }, m = { '-1': [tz, 0, -tx], 1: [-tz, 0, tx] };
  const A = [0.52, 0.2], B = [0.32, 0.15];                       // half width along the quay and depth: foot, head
  for (const s of [-1, 1]) {
    k.quad('paint', p(-A[0], s * A[1], y0), p(A[0], s * A[1], y0), p(B[0], s * B[1], col), p(-B[0], s * B[1], col), C.mast, m[s]);
    k.quad('paint', p(s * A[0], -A[1], y0), p(s * A[0], A[1], y0), p(s * B[0], B[1], col), p(s * B[0], -B[1], col), C.mast, n[s]);
  }
  k.quad('paint', p(-B[0], -B[1], col), p(B[0], -B[1], col), p(B[0], B[1], col), p(-B[0], B[1], col), C.mast, [0, 1, 0]);
  k.strut('paint', p(0, 0, col), p(0, 0, top - 0.42), 0.09, C.mast);
  for (const y of [col + 0.2, col - 1.35]) {                     // lamps on the side towards the old port
    k.strut('paint', p(-B[0], 0, y), p(-B[0] - 0.42, 0, y), 0.05, C.steel);
    k.strut('paint', p(-B[0] - 0.42, 0, y - 0.09), p(-B[0] - 0.42, 0, y + 0.12), 0.24, C.steel);
  }
  const R = 5, arc = (i) => { const f = i / R - 0.5; return [f * 1.62, top - 0.42 - f * 1.05 - 0.55 * f * f * (f < 0 ? 1.6 : 0.6)]; };   // the blade: higher towards the old port, bent down at its ends
  for (let i = 0; i < R; i++) {
    const [u0, h0] = arc(i), [u1, h1] = arc(i + 1);
    k.quad('paint', p(u0, -2.2, h0), p(u1, -2.2, h1), p(u1, 2.2, h1), p(u0, 2.2, h0), C.mast, [0, 1, 0]);
    k.quad('paint', p(u0, -2.2, h0 - 0.05), p(u1, -2.2, h1 - 0.05), p(u1, 2.2, h1 - 0.05), p(u0, 2.2, h0 - 0.05), C.mast, [0, -1, 0]);
    for (const s of [-1, 1]) k.quad('paint', p(u0, 2.2 * s, h0), p(u1, 2.2 * s, h1), p(u1, 2.2 * s, h1 - 0.05), p(u0, 2.2 * s, h0 - 0.05), C.mast, m[s]);
  }
}

/** Red-brown stone let into the paving: rings and walls of the labyrinth, on the ground (colour: on the photo 0.56, 0.46 and 0.49 of the slabs'). */
export function buildLabyrinth(k, L, ground) {
  const p = (r, deg) => { const x = L.x + r * Math.sin(deg * D2R), z = L.z - r * Math.cos(deg * D2R); return [x, ground(x, z) + 0.045, z]; };
  for (const [r, w, a0, a1] of L.rings) {
    const n = Math.max(2, Math.ceil((a1 - a0) / 6));
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / n, b = a0 + ((a1 - a0) * (i + 1)) / n;
      k.quad('pave', p(r - w / 2, a), p(r + w / 2, a), p(r + w / 2, b), p(r - w / 2, b), mul(C.labyrinth, 0.92 + 0.16 * rnd(i, r * 10, 4)), [0, 1, 0]);
    }
  }
  for (const [deg, r0, r1] of L.walls) {
    const n = Math.ceil((r1 - r0) / 1.0), h = 0.25;
    for (let i = 0; i < n; i++) {
      const a = r0 + ((r1 - r0) * i) / n, b = r0 + ((r1 - r0) * (i + 1)) / n, da = h / a / D2R, db = h / b / D2R;
      k.quad('pave', p(a, deg - da), p(a, deg + da), p(b, deg + db), p(b, deg - db), C.labyrinth, [0, 1, 0]);
    }
  }
}

/** A fountain with the outline the map gives it: a stone rim, the water inside. */
export function buildFountain(k, f, ground) {
  const ring = pairs(f.ring), n = ring.length, { hi, lo } = rimGround(f, ground), top = hi + f.rim, water = top - Math.min(0.12, f.rim * 0.4);
  let area = 0;
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const s = Math.sign(area), inner = ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1;
    const m = [-(u[1] / lu + v[1] / lv), u[0] / lu + v[0] / lv], l = Math.hypot(...m) || 1, w = f.wall / Math.max(0.5, l / 2);
    return [p[0] + (s * m[0] * w) / l, p[1] + (s * m[1] * w) / l];
  });
  const tri = earcut(inner.flat());
  for (let i = 0; i < tri.length; i += 3) k.tri('water', ...[0, 1, 2].map((j) => [inner[tri[i + j]][0], water, inner[tri[i + j]][1]]), C.floor, [0, 1, 0]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a = ring[i], b = ring[j], c = inner[j], d = inner[i], out = [s * (b[1] - a[1]), 0, -s * (b[0] - a[0])];
    if (Math.hypot(out[0], out[2]) < 1e-3) continue;
    k.quad('stone', [a[0], top, a[1]], [b[0], top, b[1]], [c[0], top, c[1]], [d[0], top, d[1]], C.rim, [0, 1, 0]);
    k.quad('stone', [a[0], top, a[1]], [b[0], top, b[1]], [b[0], lo - 0.4, b[1]], [a[0], lo - 0.4, a[1]], mul(C.rim, 0.85), out);
    k.quad('stone', [d[0], top, d[1]], [c[0], top, c[1]], [c[0], water - 0.3, c[1]], [d[0], water - 0.3, d[1]], mul(C.rim, 0.7), out.map((q) => -q));
  }
  const m = inner.reduce((q, p) => [q[0] + p[0] / n, q[1] + p[1] / n], [0, 0]);
  for (let i = 0; i < (f.jets ?? 0); i++) {
    const o = f.jets > 1 ? (i - (f.jets - 1) / 2) * 4.4 : 0, a = ring[0], b = ring[1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = m[0] + ((b[0] - a[0]) / l) * o, z = m[1] + ((b[1] - a[1]) / l) * o;
    (k.jets ??= []).push({ x, y: water, z, h: 1.0 });
  }
}

/** Everything, cut into groups that are seen and dropped together: [{ name, kit }]. */
export function* buildAll(data, ground) {
  const lake = data.lake;
  let k = newKit();
  for (const d of data.decks) if (d.a[0] < 0) buildDeck(k, d, lake, ground);
  yield;
  for (const p of data.pedalos) buildPedalo(k, p, ground);
  for (const [x, z] of data.swim.buoys) buildBuoy(k, x, z, lake);
  for (const s of data.shores) if (s.line[0] < -330) buildCoping(k, s, lake, ground);
  yield { name: 'harbour', kit: k };
  const E = quayEdges(data);
  for (const m of moles(data)) { k = newKit(); buildMole(k, m, E.find((e) => e.id === m.id)); yield { name: `mole-${m.id}`, kit: k }; }
  k = newKit();
  for (const s of data.shores) if (s.line[0] >= -330) buildCoping(k, s, lake, ground);
  for (const r of parapets(data)) buildParapet(k, r);
  for (const c of cheeks(data)) buildCheek(k, c);
  yield { name: 'promenade', kit: k };
  k = newKit();
  for (const d of data.decks) if (d.a[0] >= 0) buildDeck(k, d, lake, ground);
  yield { name: 'east', kit: k };
  k = newKit();
  buildBasin(k, data.basin, lake);
  buildLabyrinth(k, data.labyrinth, ground);
  yield { name: 'navigation', kit: k };
  k = newKit();
  for (const at of data.masts.at) buildMast(k, at, data.masts, ground);
  yield { name: 'masts', kit: k };
  for (const f of data.fountains) if (f.osm !== OF.osm && f.osm !== MB.osm) { k = newKit(); buildFountain(k, f, ground); yield { name: `fountain-${f.osm}`, kit: k }; }
  // the Olympic Museum's and the mirror of Montbenon: a light one from OLYMPIC.far m on
  yield { name: 'fountain-olympic', kit: buildOlympic(newKit()), at: OF.sound, reach: OLYMPIC.far };
  yield { name: 'fountain-olympic-far', kit: buildOlympic(newKit(), false), at: OF.sound, from: OLYMPIC.far, reach: OLYMPIC.reach };
  yield { name: 'fountain-montbenon', kit: buildMontbenon(newKit(), true, ground), at: mirrorSound, reach: OLYMPIC.far };
  yield { name: 'fountain-montbenon-far', kit: buildMontbenon(newKit(), false, ground), at: mirrorSound, from: OLYMPIC.far, reach: OLYMPIC.reach };
}

/** One angular block of quarry stone, about 1 m across, no two faces alike: { position, normal } (flat). */
export function blockGeometry() {
  const V = [], put = (x, y, z) => V.push([x, y, z]);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {        // a box with three cuts per corner
    const j = (a) => 0.72 + 0.26 * rnd(sx * 3 + sy * 5 + sz * 7, a, 11), c = 0.55;
    put(sx * j(1), sy * j(2) * c, sz * j(3)); put(sx * j(4) * c, sy * j(5), sz * j(6)); put(sx * j(7), sy * j(8), sz * j(9) * c);
  }
  // convex hull by brute force (24 points: 2024 planes)
  const position = [], normal = [], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], n = V.length;
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) {
    const u = sub(V[b], V[a]), v = sub(V[c], V[a]);
    let m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...m); if (l < 1e-6) continue; m = m.map((q) => q / l);
    let pos = 0, neg = 0;
    for (const p of V) { const d = (p[0] - V[a][0]) * m[0] + (p[1] - V[a][1]) * m[1] + (p[2] - V[a][2]) * m[2]; if (d > 1e-6) pos++; else if (d < -1e-6) neg++; }
    if (pos && neg) continue;
    const s = pos ? -1 : 1;
    for (const p of s > 0 ? [V[a], V[b], V[c]] : [V[a], V[c], V[b]]) { position.push(...p.map((q) => q * 0.62)); normal.push(...m.map((q) => q * s)); }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal) };
}
