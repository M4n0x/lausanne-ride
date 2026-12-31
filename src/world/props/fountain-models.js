// The fountains of fountains.js as geometry (w28, report 157): stone laid round an outline, turned parts, pipes of bronze and the water that falls from them.
// Same conventions as geometry.js: metres, facing -z (its right hand is +x), origin on the ground, k = kit(hi). Drawn after photos that were looked at only; sizes: fountains.js.
import * as THREE from 'three';
import { robe, limb, head, inscription } from './monuments.js';
import { turn } from './statues.js';
import * as F from './fountains.js';
const { mitres, inset, rect, ngon, bow } = F, TAU = Math.PI * 2, DEG = Math.PI / 180;

const GRAIN = new THREE.Color('#aaa498');
/** Stone that is `hex` in daylight: the tint for the grain of the limestone texture, which is #aaa498 on average. */
const stone = (hex, rough = 0.88) => { const c = new THREE.Color(hex); for (const q of ['r', 'g', 'b']) c[q] = Math.min(1, c[q] / GRAIN[q]); return [`#${c.getHexString()}`, rough, 0, 2]; };
/** Materials added to geometry.js M: [hex, roughness, metalness, layer, emissive]; fFloor*: what one sees under the water. */
export const FOUNTAIN_MATERIALS = {
  fPale: stone('#aaa498'), fGrey: stone('#9c978b'), fGreyD: stone('#746f66'), fBeige: stone('#aca08c'), fSand: stone('#a99878'), fSandD: stone('#8c7c60'), fOchre: stone('#9a7a4c'), fGranite: stone('#9b9994', 0.92), fGraniteG: stone('#87928f', 0.8), fGraniteD: stone('#6a7270', 0.8),
  fSlab: stone('#65636d'), fSlabP: stone('#918578'), fBlue: stone('#777a80'), fSlate: stone('#5d6258', 0.75), fSlateD: stone('#4b5048', 0.75), fRed: stone('#96604c'), fWet: stone('#3a342a', 0.35), fMarble: ['#d0c9bb', 0.82, 0], fMarbleD: ['#a89f8e', 0.86, 0], fWhite: ['#dcd8ce', 0.8, 0],
  fRubA: stone('#8d8579', 0.95), fRubB: stone('#a08a6b', 0.95), fRubC: stone('#7d7c7c', 0.95), fRubJ: stone('#57534d', 1), fRust: stone('#6e4a31', 0.7), fTub: stone('#8a6536', 0.55), fTubD: stone('#4a3a22', 0.45),
  fMossA: ['#39431c', 1, 0], fMossB: ['#4c4f20', 1, 0], fMossC: ['#6b6128', 1, 0], fMossD: ['#7a6a30', 1, 0], fBronze: ['#474a40', 0.45, 0.55], fBronzeD: ['#333436', 0.42, 0.6], fPatina: ['#58796c', 0.65, 0.3], fPipeG: ['#27453a', 0.45, 0.35], fIron: ['#2a2725', 0.6, 0.45], fCast: ['#1d201b', 0.32, 0.35],
  fPink: ['#c9b3cc', 0.85, 0], fRose: ['#ad2f3c', 0.85, 0], fLeafD: ['#3d5426', 0.9, 0], fHedge: ['#3f5427', 0.95, 0],
  fFloorPale: ['#8d9688', 0.05, 0], fFloorGreen: ['#7f8455', 0.05, 0], fFloorDark: ['#3a3d31', 0.05, 0], fFloorBrown: ['#4e4526', 0.05, 0], fFloorMint: ['#93a58e', 0.05, 0], fFloorBlue: ['#7ea3ab', 0.05, 0],
};

// ------------------------------------------------------------------ stone laid round an outline
const unit = ([a, b]) => { const l = Math.hypot(a, b) || 1; return [a / l, b / l]; }, rnd = (i, s = 1) => { const q = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return q - Math.floor(q); };
function put(k, mat, P, N) {
  if (!P.length) return; const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); k.add(g, mat);
}
/** A triangle with a normal at each corner; one sees it from the side they point to. */
function tri(P, N, a, b, c, na, nb = na, nc = na) {
  const e = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]);
  if ((e[1] * f[2] - e[2] * f[1]) * na[0] + (e[2] * f[0] - e[0] * f[2]) * na[1] + (e[0] * f[1] - e[1] * f[0]) * na[2] < 0) [b, c, nb, nc] = [c, b, nc, nb];
  P.push(...a, ...b, ...c); N.push(...na, ...nb, ...nc);
}
const quad = (P, N, a, b, c, d, n) => { tri(P, N, a, b, c, n); tri(P, N, a, c, d, n); };
const triangles = (pts) => THREE.ShapeUtils.triangulateShape(pts.map((p) => new THREE.Vector2(p[0], p[1])), []);
/** Walls round a ring. prof: [metres out of the ring, height, shaded as a curve there?] from the outer foot over the rim and down inside; round: the ring is a curve; part: only these sides; way: { N, M } of mitres(). */
function loft(k, mat, ring, prof, { round = false, part = null, way = mitres(ring) } = {}) {
  const n = ring.length, P = [], Q = [], S = prof.slice(1).map(([o, y], j) => unit([y - prof[j][1], prof[j][0] - o]));
  const slope = (j, s) => (prof[j][2] && j && j < S.length ? unit([S[j - 1][0] + S[j][0], S[j - 1][1] + S[j][1]]) : S[s]);
  for (let i = 0; i < n; i++) {
    if (part && !part(i)) continue;
    const e = (i + 1) % n, at = (c, j, s) => { const [o, y] = prof[j], m = way.M[c], [f, g] = slope(j, s), d = round ? unit(m) : way.N[i]; return [[ring[c][0] + m[0] * o, y, ring[c][1] + m[1] * o], [d[0] * f, g, d[1] * f]]; };
    for (let s = 0; s < S.length; s++) { const [a, b, c, d] = [at(i, s, s), at(e, s, s), at(e, s + 1, s), at(i, s + 1, s)]; tri(P, Q, a[0], b[0], c[0], a[1], b[1], c[1]); tri(P, Q, a[0], c[0], d[0], a[1], c[1], d[1]); }
  }
  put(k, mat, P, Q);
}
/** The end of such a wall at corner i: its section, seen along n = [x, z]. */
function end(k, mat, ring, i, prof, n, way = mitres(ring)) {
  const P = [], N = [], p = ring[i], m = way.M[i], at = ([o, y]) => [p[0] + m[0] * o, y, p[1] + m[1] * o];
  for (const t of triangles(prof)) tri(P, N, ...t.map((j) => at(prof[j])), [n[0], 0, n[1]]); put(k, mat, P, N);
}
/** A level face over a ring. */
function face(k, mat, ring, y) { const P = [], N = []; for (const t of triangles(ring)) tri(P, N, ...t.map((i) => [ring[i][0], y, ring[i][1]]), [0, 1, 0]); put(k, mat, P, N); }
/** Something turned. prof: [radius, height, shaded as a curve there?]; flute: every second corner that much nearer to the axis; e: narrower from front to back; from, to: a part of the round (0 in front, a quarter at its right hand). */
function turned(k, mat, prof, n, { u = 0, v = 0, a = 0, flute = 0, e = 1, from = 0, to = 1, flat = false, far = Math.max(6, n >> 1) } = {}) {
  const m = k.hi ? n : far, f = k.hi ? flute : 0, D = Array.from({ length: m }, (_, i) => { const t = a + (i * TAU) / m, r = i % 2 ? 1 - f : 1; return [r * Math.sin(t), -r * Math.cos(t) * e]; });
  loft(k, mat, D.map(() => [u, v]), prof, { round: !flat && !f, part: from > 0 || to < 1 ? (i) => i >= from * m - 1e-6 && i < to * m - 1e-6 : null, way: { M: D, N: D.map((p, i) => { const q = D[(i + 1) % m]; return unit([q[1] - p[1], p[0] - q[0]]); }) } });
}
/** An upright plate: its outline [[x, y] …], from z0 (in front) to z1. */
function slab(k, mat, pts, z0, z1, { back = true, side = mat } = {}) {
  const n = pts.length, P = [], N = [], R = [], Q = [], s = Math.sign(pts.reduce((a, p, i) => { const q = pts[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0));
  for (const t of triangles(pts)) for (const [z, d] of back ? [[z0, -1], [z1, 1]] : [[z0, -1]]) tri(P, N, ...t.map((i) => [pts[i][0], pts[i][1], z]), [0, 0, d]);
  const E = pts.map((p, i) => { const q = pts[(i + 1) % n]; return unit([s * (q[1] - p[1]), s * (p[0] - q[0])]); }), soft = (i, j) => (E[i][0] * E[j][0] + E[i][1] * E[j][1] > 0.75 ? unit([E[i][0] + E[j][0], E[i][1] + E[j][1]]) : E[i]);
  pts.forEach((p, i) => { const q = pts[(i + 1) % n], a = [...soft(i, (i + n - 1) % n), 0], b = [...soft(i, (i + 1) % n), 0]; tri(R, Q, [...p, z0], [...q, z0], [...q, z1], a, b, b); tri(R, Q, [...p, z0], [...q, z1], [...p, z1], a, b, a); });
  put(k, mat, P, N); put(k, side, R, Q);
}
/** The outline of a stone with a round head: w wide, from y0 to y1, its head `rise` high. */
const arch = (w, y0, y1, rise = w / 2, n = 8, x = 0) => [[x - w / 2, y0], [x + w / 2, y0], ...Array.from({ length: n + 1 }, (_, i) => { const t = (Math.PI * i) / n; return [x + (w / 2) * Math.cos(t), y1 - rise + rise * Math.sin(t)]; })];
const box4 = (u, v, w, d) => rect(u - w / 2, v - d / 2, u + w / 2, v + d / 2);
/** Everything round (u, v) turned by `t` to the right. */
const spin = (ring, t, u = 0, v = 0) => ring.map(([a, b]) => [u + (a - u) * Math.cos(t) - (b - v) * Math.sin(t), v + (a - u) * Math.sin(t) + (b - v) * Math.cos(t)]);
/** A basin: `top` its rim, w wide; under the rim the stone stands `back` behind it. */
function basin(k, mat, ring, top, w, { back = 0.035, lip = 0.1, foot = 0, deep = 0.3, low = -0.4, rim = mat, ...o } = {}) {
  if (!k.hi) { loft(k, mat, ring, [[-back / 2, low], [-back / 2, top], [-w, top], [-w, top - deep]], o); return; }
  loft(k, mat, ring, foot ? [[foot - back, low], [foot - back, 0.1], [-back, 0.14], [-back, top - lip]] : [[-back, low], [-back, top - lip]], o);
  loft(k, rim, ring, [[-back - 0.005, top - lip - 0.004], [0, top - lip + 0.02], [0, top - 0.016], [-0.016, top], [-w, top], [-w, top - deep]], o);
}
/** A pilaster round corner i of a ring, `len` wide on both sides, over a wall that stands `deep` behind the ring. */
function corner(k, mat, ring, i, len, prof, deep, all = mitres(ring)) {
  const n = ring.length, h = (i + n - 1) % n, p = ring[i], to = (q) => { const d = unit([q[0] - p[0], q[1] - p[1]]); return [p[0] + d[0] * len, p[1] + d[1] * len]; }, R = [to(ring[h]), p, to(ring[(i + 1) % n])], P = [], N = [];
  loft(k, mat, R, prof, { part: (j) => j < 2, way: { N: [all.N[h], all.N[i], all.N[i]], M: [all.N[h], all.M[i], all.N[i]] } });
  for (const [q, m] of [[R[0], all.N[h]], [R[2], all.N[i]]]) { const d = unit([q[0] - p[0], q[1] - p[1]]), at = (o, y) => [q[0] + m[0] * o, y, q[1] + m[1] * o]; for (let j = 0; j + 1 < prof.length; j++) quad(P, N, at(...prof[j]), at(...prof[j + 1]), at(-deep, prof[j + 1][1]), at(-deep, prof[j][1]), [d[0], 0, d[1]]); }
  put(k, mat, P, N);
}
/** Layers of small stones on the face from a to b (seen from the side `n`), one quad each, a finger before the joints. */
function layers(k, mats, a, b, y0, y1, n, { high = 0.1, long = 0.24, seed = 1 } = {}) {
  if (!k.hi) return; const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], B = mats.map(() => [[], []]), rows = Math.max(1, Math.round((y1 - y0) / high)); let q = seed * 97;
  for (let r = 0; r < rows; r++) for (let s = 0; s < L - 0.02;) {
    const w = Math.min(L - s, long * (0.55 + 0.9 * rnd(q++))), l = L - s - w < 0.1 ? L - s : w, m = Math.floor(rnd(q++) * mats.length), [P, N] = B[m], o = 0.008 + 0.012 * rnd(q++), Y0 = y0 + ((y1 - y0) * r) / rows + 0.006, Y1 = y0 + ((y1 - y0) * (r + 1)) / rows - 0.006;
    const at = (t, y) => [a[0] + d[0] * t + n[0] * o, y, a[1] + d[1] * t + n[1] * o], t = 0.22 * (rnd(q++) - 0.5), e = 0.3 * (rnd(q++) - 0.4); quad(P, N, at(s + 0.006, Y0), at(s + l - 0.006, Y0), at(s + l - 0.006, Y1), at(s + 0.006, Y1), [n[0] + d[0] * t, e, n[1] + d[1] * t]); s += l;
  }
  mats.forEach((m, i) => put(k, m, ...B[i]));
}

// ------------------------------------------------------------------ pipes, water, flowers, lions
/** A pipe at (u, v), y high: `deg` from ahead to its right hand, len long; the water falls to `to`. rose: the disc at its root; iron: scrolls that carry it (1 below, 2 above too). */
function pipe(k, u, v, y, deg, len, to, { r = 0.024, mat = 'fBronze', rose = 0.06, iron = 0, throws = 0.1, rings = 0, jet = 0.009, bend = 0.05 } = {}) {
  const s = Math.sin(deg * DEG), c = -Math.cos(deg * DEG), at = (d, h) => [u + s * d, h, v + c * d], y1 = y - bend, H = y1 - to;
  if (!k.hi) { k.bar(mat, at(0, y), at(len, y - bend / 2), r * 1.3, 4); if (H > 0.6) k.bar('waterJet', at(len, y1), at(len + throws, to), jet * 1.6, 4); return; }
  k.tube(mat, [at(0, y), at(len * 0.75, y - 0.004), at(len - r, y - bend * 0.3), at(len, y1)], r, 4, 5);
  const ring = (d, R, h, open = false) => k.add(new THREE.CylinderGeometry(R, R, h, open ? 6 : 7, 1, open).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(s, 0, c))).translate(...at(d, y)), mat);
  if (rose) ring(0.012, rose, 0.024); for (let i = 0; i < rings; i++) ring(len * (0.12 + (0.62 * i) / Math.max(1, rings - 1)), r * 1.4, 0.035, true);
  k.tube('waterJet', [at(len, y1), at(len + throws * 0.5, y1 - H * 0.25), at(len + throws * 0.85, y1 - H * 0.7), at(len + throws, to)], jet, 4, 3);
  for (let i = 0; i < iron; i++) {      // from a small coil at the stone up to the pipe and round again
    const L = len * 0.62, g = i ? -1 : 1, S = [[0.1, 0.255], [0.055, 0.235], [0.025, 0.28], [0.06, 0.33], [0.13, 0.32], [L * 0.62, 0.22], [L * 0.86, 0.1], [L * 1.05, 0.05], [L * 1.16, 0.09], [L * 1.04, 0.13], [L * 0.98, 0.095]];
    k.tube('fIron', S.map(([d, h]) => at(d, y - g * h)), 0.0095, 11, 3);
  }
}
/** Flowers on a mound: small leaves that look away from it; at(i) → [x, y, z, normal]. */
function bloom(k, mats, count, at, size) {
  const n = k.hi ? count : 0, B = mats.map(() => [[], []]);
  for (let i = 0; i < n; i++) {
    const [x, y, z, ...m] = at(i), [P, N] = B[Math.floor(rnd(i, 5) * mats.length)], v = new THREE.Vector3(...m).normalize(), a = new THREE.Vector3(rnd(i, 7) - 0.5, rnd(i, 8) - 0.5, rnd(i, 9) - 0.5).cross(v).normalize().multiplyScalar(size * (0.35 + 0.3 * rnd(i, 3))), b = a.clone().cross(v);
    const o = (s, t) => [x + a.x * s + b.x * t, y + a.y * s + b.y * t, z + a.z * s + b.z * t]; tri(P, N, o(-1.1, -0.8), o(1.1, -0.7), o(0.1, 1.25), [v.x, v.y, v.z]);
  }
  mats.forEach((m, i) => put(k, m, ...B[i]));
}
const ball = (k, mat, [x, y, z], [a, b, c], n = 8, m = 5) => k.add(new THREE.SphereGeometry(1, k.hi ? n : 4, k.hi ? m : 3).scale(a, b, c).translate(x, y, z), mat);
/** A lion's head on a face that looks to -z: mane, brow, muzzle. */
function lion(k, mat, x, y, z, r) {
  if (!k.hi) return; const P = [], N = [], n = 18, at = (i) => { const t = (i * TAU) / n, q = r * (i % 2 ? 0.86 : 1.06); return [x + q * Math.sin(t), y + q * Math.cos(t) * 1.12, z]; }, o = [x, y, z - r * 0.55];
  for (let i = 0; i < n; i++) { const t = ((i + 0.5) * TAU) / n + (i % 2 ? 0.4 : -0.4); tri(P, N, at(i), at(i + 1), o, [Math.sin(t) * 0.7, Math.cos(t) * 0.7, -0.7]); } put(k, mat, P, N);
  ball(k, mat, [x, y + r * 0.1, z - r * 0.5], [r * 0.6, r * 0.62, r * 0.42], 7, 4); ball(k, mat, [x, y - r * 0.2, z - r * 0.85], [r * 0.34, r * 0.3, r * 0.3], 5, 3);
}
/** A shield on such a face. */
const shield = (k, mat, x, y, z, w, h) => slab(k, mat, [[x - w / 2, y + h], [x + w / 2, y + h], [x + w / 2, y + h * 0.35], [x + w * 0.3, y + h * 0.1], [x, y], [x - w * 0.3, y + h * 0.1], [x - w / 2, y + h * 0.35]], z - 0.02, z, { back: false });

// ------------------------------------------------------------------ those one knows
function stJeanColumn(k) {
  const { ring, w, water } = F.SAINT_JEAN, S = 'fGrey', all = mitres(ring);
  basin(k, S, ring, 0.87, w, { back: 0.075, lip: 0.11, deep: 0.4 });
  const die = box4(0, 0, 0.61, 0.61);
  if (k.hi) {
    ring.forEach((_, i) => corner(k, S, ring, i, i % 4 === 0 || i % 4 === 1 ? 0.34 : 0.4, [[0, -0.4], [0, 0.2], [-0.035, 0.33], [-0.035, 0.77]], 0.08, all));
    for (const t of [k, turn(k, Math.PI)]) {      // on both long sides an oval panel: 17, the arms in a wreath, 77
      const oval = (a, b) => [[-a + 0.12, -b], [a - 0.12, -b], [a - 0.1, -b + 0.06], [a, -0.09], [a, 0.09], [a - 0.1, b - 0.06], [a - 0.12, b], [-a + 0.12, b], [-a + 0.1, b - 0.06], [-a, 0.09], [-a, -0.09], [-a + 0.1, -b + 0.06]].map(([x, y]) => [x, y + 0.44]);
      slab(t, 'fGreyD', oval(1.2, 0.27), -1.853, -1.84, { back: false }); slab(t, S, oval(1.17, 0.24), -1.86, -1.84, { back: false });
      t.add(new THREE.TorusGeometry(0.2, 0.03, 3, 12).scale(0.9, 1.15, 1).translate(0, 0.44, -1.865), 'fGreyD'); shield(t, 'fGreyD', 0, 0.3, -1.865, 0.22, 0.28);
      for (const x of [0.86, 0.48]) inscription(t, 'fGreyD', [[x > 0.5 ? '1' : '7', 0.15, 0.37]], -1.862, { x }); for (const x of [-0.48, -0.86]) inscription(t, 'fGreyD', [['7', 0.15, 0.37]], -1.862, { x });
      lion(t, 'fBronzeD', 0, 1.68, -0.305, 0.14);
    }
    for (const s of [-1, 1]) { for (const b of [-0.14, 0.14]) { k.bar('fIron', [s * 0.4, 0.83, b], [s * 2.3, 0.83, b], 0.012, 4); k.bar('fIron', [s * 1.0, 0.6, b], [s * 1.0, 1.42, b * 0.6], 0.009, 4); } k.bar('fIron', [s * 1.0, 1.42, -0.09], [s * 1.0, 1.42, 0.09], 0.009, 4); }
    turned(k, S, [[0.3, 2.31], [0.3, 2.37, 1], [0.255, 2.42], [0.235, 2.45], [0.245, 2.5, 1], [0.2, 2.54]], 14); turned(k, S, [[0.192, 2.53], [0.17, 5.6]], 32, { flute: 0.11 });
    turned(k, S, [[0.168, 5.58], [0.21, 5.66], [0.25, 5.76]], 14); k.box(S, 0.56, 0.07, 0.56, 0, 5.985, 0);
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; k.add(new THREE.CylinderGeometry(0.115, 0.115, 0.13, 10).rotateX(Math.PI / 2).rotateY(Math.PI / 2 - a).translate(0.31 * Math.sin(a), 5.84, -0.31 * Math.cos(a)), S); }
  } else { turned(k, S, [[0.3, 2.31], [0.19, 2.45], [0.17, 5.6], [0.3, 5.95]], 8, { far: 6, flat: true }); k.box(S, 0.58, 0.12, 0.58, 0, 5.96, 0); }
  loft(k, S, die, k.hi ? [[0.12, 0.3], [0.12, 1.1], [0.09, 1.13], [0.05, 1.22, 1], [0, 1.3], [0, 2.05], [0.05, 2.09], [0.06, 2.15], [0.19, 2.2], [0.19, 2.3], [0.17, 2.32], [-0.305, 2.32]] : [[0.12, 0.3], [0.12, 1.13], [0, 1.3], [0, 2.08], [0.19, 2.2], [0.19, 2.32], [-0.305, 2.32]]);
  for (const s of [-1, 1]) pipe(k, s * 0.3, 0, 1.65, s * 90, 1.14, water, { r: 0.034, mat: 'fBronzeD', rose: 0.14, iron: 1, rings: 3, throws: 0.06, jet: 0.012 });
}

function bonnardUrn(k) {
  const { ring, w, water, step } = F.BONNARD, all = mitres(ring);
  loft(k, 'fGranite', step, k.hi ? [[0, -0.7], [0, 0.135], [-0.015, 0.15], [-1.1, 0.15]] : [[0, -0.7], [0, 0.15], [-1.1, 0.15]]);
  loft(k, 'fGranite', [[1.5, -2.6], [2.02, -2.58], [3.42, -1.12], [3.42, -0.55], [2.6, -0.8]], [[0, -0.9], [0, 0.0], [-0.4, 0.0]]);      // the lower step at the corner down the hill
  if (k.hi) {
    loft(k, 'fSlab', ring, [[-0.075, 0.1], [-0.075, 0.76]]); ring.forEach((_, i) => corner(k, 'fSlabP', ring, i, i % 4 > 1 ? 0.3 : 0.26, [[0, 0.1], [-0.015, 0.24], [-0.045, 0.38], [-0.045, 0.74]], 0.08, all));
    for (const s of [-1, 1]) k.box('fSlabP', 0.3, 0.64, 0.06, 0, 0.43, s * 1.41); loft(k, 'fIron', ring, [[-0.05, 0.712], [-0.05, 0.75]], { way: all });
    loft(k, 'fBlue', ring, [[-0.07, 0.745], [-0.015, 0.765], [0, 0.805, 1], [-0.012, 0.85, 1], [-0.05, 0.87], [-w, 0.87], [-w, 0.45]], { way: all });
  } else { loft(k, 'fSlab', ring, [[-0.06, 0.1], [-0.06, 0.76]]); loft(k, 'fBlue', ring, [[0, 0.75], [0, 0.87], [-w, 0.87], [-w, 0.45]], { way: all }); }
  loft(k, 'fBlue', box4(0, 0, 0.46, 0.46), k.hi ? [[0, 0.6], [0, 2.05], [0.025, 2.08], [0.025, 2.13], [0.07, 2.18], [0.07, 2.36], [0.045, 2.41], [-0.23, 2.41]] : [[0, 0.6], [0, 2.1], [0.07, 2.18], [0.07, 2.41], [-0.23, 2.41]]);
  if (k.hi) {
    turned(k, 'fBlue', [[0.2, 2.4], [0.2, 2.47], [0.13, 2.54], [0.095, 2.63, 1], [0.12, 2.73], [0.2, 2.78, 1], [0.29, 2.88, 1], [0.33, 2.98]], 12); turned(k, 'fBlue', [[0.335, 2.98], [0.345, 3.24]], 28, { flute: 0.07 });
    turned(k, 'fBlue', [[0.34, 3.235], [0.4, 3.28], [0.4, 3.35], [0.28, 3.37], [0.1, 3.43]], 12); ball(k, 'fPale', [0, 3.51, 0], [0.13, 0.13, 0.13], 8, 5);
  } else turned(k, 'fBlue', [[0.2, 2.41], [0.1, 2.6], [0.34, 2.95], [0.38, 3.35], [0.1, 3.42], [0.12, 3.52], [0, 3.64]], 10, { far: 6 });
  // the bed round its foot: white and rose petunias, red ones on top
  const e = 0.7, bed = [[0.98, 0.66], [1.06, 0.9, 1], [0.94, 1.1, 1], [0.6, 1.2, 1], [0.2, 1.23]]; turned(k, k.hi ? 'fLeafD' : 'fPink', bed, 14, { e, far: 7 });
  bloom(k, ['fPink', 'fPink', 'petalW'], 300, (i) => { const t = rnd(i) * TAU, q = rnd(i, 2), r = 1.09 - 0.14 * q * q, y = 0.74 + 0.38 * q; return [r * Math.sin(t), y, -r * e * Math.cos(t), Math.sin(t), 0.35 + 0.5 * q, -Math.cos(t)]; }, 0.095);
  bloom(k, ['fRose'], 130, (i) => { const t = rnd(i, 3) * TAU, r = 0.42 + 0.5 * Math.sqrt(rnd(i, 4)); return [r * Math.sin(t), 1.265 - 0.14 * r * r, -r * e * Math.cos(t), 0.4 * Math.sin(t), 1, -0.4 * Math.cos(t)]; }, 0.095);
  for (const s of [-1, 1]) pipe(k, s * 0.23, 0, 1.6, s * 90, 0.86, water, { r: 0.015, mat: 'fIron', rose: 0.04, iron: 2, throws: 0.05, jet: 0.007 });
}

function louveDiscs(k) {
  const { r, foot } = F.LOUVE, M = ['fMossD', 'fMossC', 'fMossB', 'fMossA', 'fMossA'], n = k.hi ? 13 : 7;
  k.box('fRust', 1.15, 0.3, 1.15, 0, -0.135, 0); turned(k, 'fWet', [[0.335, 0], [0.335, 1.6]], 12, { far: 6 });
  M.forEach((mat, i) => {
    const y = foot + i * 0.272, ring = ngon(n, r).map(([a, b], j) => { const q = 0.965 + 0.05 * rnd(j, i + 1); return [a * q, b * q]; }), top = i === 4;
    loft(k, mat, ring, k.hi ? [[-0.2, y + 0.012], [-0.03, y], [0, y + 0.06, 1], [-0.02, y + 0.23, 1], [top ? -r : -0.2, y + 0.245]] : [[-0.02, y], [-0.02, y + 0.255], [top ? -r : -0.12, y + 0.245]], { round: true });
  });
  if (k.hi) { turned(k, 'fIron', [[0.09, 1.66], [0.1, 1.72, 1], [0, 1.75]], 7); for (let i = 0; i < 9; i++) { const t = i * 2.4, q = 0.53; k.bar('waterJet', [q * Math.sin(t), 1.6 - rnd(i) * 0.5, q * Math.cos(t)], [0.47 * Math.sin(t), 0.02, 0.47 * Math.cos(t)], 0.004, 4); } }
}

/** The figure at the pool of the Promenade Derrière-Bourg, much simplified and draped: it kneels, a jug on its shoulder, one arm over the head. */
function kneeling(k, x, y, z) {
  const M = 'fMarble', t = turn(k, 0, x, y, z), P = (p) => p;
  robe(t, M, [[0.0, 0.36, 0.25, -0.03, 0, 0.03], [0.14, 0.37, 0.24, -0.04, 0, 0.05], [0.3, 0.27, 0.21, 0.04, 0, 0.05], [0.44, 0.2, 0.16, 0.08, 0, 0.04], [0.58, 0.155, 0.12, 0.09, 0, 0.03], [0.76, 0.18, 0.125, 0.08, 0, 0.03], [0.88, 0.17, 0.11, 0.07, 0, 0.02], [0.95, 0.06, 0.06, 0.05, 0, 0]], { sides: 14, rings: 8, folds: 7, lo: [6, 5] });
  limb(t, M, [[-0.02, 0.24, 0.1, 0.13], [-0.27, 0.5, 0.12, 0.1], [-0.33, 0.28, 0.13, 0.085], [-0.31, 0.05, 0.14, 0.09]].map(P), { sides: 7, rings: 8, lo: [4, 4] });      // the knee that is up, under the cloth
  head(t, M, [0.0, 1.08, 0.02], 0.25, { sides: 10, rings: 9, lo: [5, 4] }); if (k.hi) ball(t, M, [0.03, 1.12, -0.02], [0.12, 0.12, 0.13], 7, 4);
  limb(t, M, [[0.2, 0.84, 0, 0.06], [0.27, 1.06, 0, 0.055], [0.22, 1.27, 0, 0.05], [0.05, 1.27, 0.01, 0.045], [-0.09, 1.2, 0.02, 0.035]], { sides: 7, rings: 9, lo: [4, 4] }); limb(t, M, [[-0.08, 0.82, 0.03, 0.055], [-0.18, 0.66, 0.06, 0.05], [-0.18, 0.88, 0.08, 0.04]], { sides: 6, rings: 6, lo: [4, 3] });
  turned(t, M, [[0.06, 0.9], [0.075, 0.94], [0.085, 1.1], [0.11, 1.19], [0.11, 1.21], [0.05, 1.19]], 14, { u: -0.18, v: 0.07, flute: 0.08 });
}
function bourgPool(k) {
  const B = F.BOURG, { ring, w, back, wall, water, top, blocks: C, high, bowl: [br, by], figure: [fu, fv] } = B, all = mitres(ring), inside = (i) => !back.includes(i), at = (i, o) => [ring[i][0] + all.M[i][0] * o, ring[i][1] + all.M[i][1] * o];
  loft(k, 'fRubC', ring, [[0, -0.3], [0, 0.005], [-w, 0.005], [-w, -0.5]], { part: inside });
  const P = [[0, -0.4], [0, top - 0.055], [-wall, top - 0.055], [-wall, -0.5]], Q = [[0.025, top - 0.055], [0.025, top - 0.008], [0.015, top], [-wall - 0.015, top], [-wall - 0.025, top - 0.008], [-wall - 0.025, top - 0.055]], on = { part: (i) => back.includes(i) };
  loft(k, 'fRubA', ring, P, on); loft(k, 'fRubC', ring, Q, on);
  for (const [i, j] of [[back[0], 1], [3, -1]]) { const q = ring[(i + (j > 0 ? 1 : ring.length - 1)) % ring.length], d = unit([ring[i][0] - q[0], ring[i][1] - q[1]]); end(k, 'fRubA', ring, i, P, d); end(k, 'fRubC', ring, i, Q, d); }
  for (const i of back) { const e = (i + 1) % ring.length, n = all.N[i]; layers(k, ['fRubA', 'fRubB', 'fRubC'], at(i, -wall), at(e, -wall), water - 0.02, top - 0.06, [-n[0], -n[1]], { seed: i + 1 }); }
  C.forEach(([u, v, deg], i) => {      // the taller blocks with their bowls, turned to the water
    const t = turn(k, Math.PI + (i ? -deg : deg) * DEG, u, 0, v), R = box4(0, 0, 0.6, 0.5); loft(t, 'fRubJ', R, [[0, -0.5], [0, high - 0.05]]); loft(t, 'fRubC', R, [[0.03, high - 0.05], [0.03, high], [-0.25, high]]);
    if (k.hi) for (const [a, b, n] of [[[0.3, -0.25], [-0.3, -0.25], [0, -1]], [[0.3, 0.25], [0.3, -0.25], [1, 0]], [[-0.3, -0.25], [-0.3, 0.25], [-1, 0]], [[-0.3, 0.25], [0.3, 0.25], [0, 1]]]) layers(t, ['fRubA', 'fRubB', 'fRubC'], a, b, -0.12, high - 0.06, n, { seed: 50 + i });
    turned(t, 'fRust', [[0.02, by - 0.19], [0.65 * br, by - 0.16, 1], [0.96 * br, by - 0.06, 1], [br, by], [0.86 * br, by], [0.7 * br, by - 0.07], [0, by - 0.09]], 12, { v: -0.25, far: 4 });
    if (k.hi) for (const s of [-0.07, 0, 0.07]) t.add(new THREE.CylinderGeometry(0.006, 0.004, by - water, 3, 1, true).translate(s, (by + water) / 2, -0.25 - br), 'waterJet');
  });
  k.box('fGranite', 0.8, 0.52, 0.56, fu, 0.06, fv); k.box('fMarble', 0.76, 0.14, 0.52, fu, 0.39, fv); kneeling(k, fu, 0.46, fv);
}

function churchTub(k) {
  const { ring, rim, w, water, post: [u, v, a, d, h] } = F.CHURCH; basin(k, 'fBeige', ring, rim, w, { back: 0.035, lip: 0.1, deep: 0.35, round: true });
  if (k.hi) loft(k, 'fGreyD', ring, [[-0.06, -0.3], [-0.03, 0.075], [-0.036, 0.085]], { round: true });
  const t = turn(k, 0, u, 0, 0); slab(t, 'fOchre', arch(a, -0.2, h, 0.17, k.hi ? 8 : 3), v - d / 2, v + d / 2);
  if (k.hi) { const z = v - d / 2; slab(t, 'fSandD', arch(0.36, 1.1, 1.36, 0.09, 6), z - 0.012, z, { back: false }); slab(t, 'brass', arch(0.29, 1.13, 1.33, 0.07, 6), z - 0.02, z, { back: false }); slab(t, 'fWet', rect(-a / 2, -0.2, a / 2, rim + 0.16), z - 0.004, z, { back: false }); }
  pipe(k, u, v - d / 2, 0.99, 0, 0.12, water, { r: 0.036, mat: 'fBronzeD', rose: 0.075, bend: 0.02, throws: 0.07, jet: 0.012 });
}

function neuveBasket(k) {
  const { ring, rim, w, water, post: [u, v, a, d, h] } = F.NEUVE; basin(k, 'fPale', ring, rim, w, { back: 0.06, lip: 0.14, foot: 0.05, deep: 0.35, round: true, low: -0.5 });
  loft(k, 'fPale', box4(u, v, a, d), k.hi ? [[0, 0.4], [0, 1.3], [0.04, 1.34], [0.04, 1.42], [0.01, 1.48], [-0.23, 1.48]] : [[0, 0.4], [0, 1.32], [0.04, 1.36], [0.04, 1.48], [-0.23, 1.48]]);
  const M = 'fPale', t = turn(k, 0, u, h, v);      // a woman in a long dress, a basket on her hip
  robe(t, M, [[0, 0.2, 0.17, 0, 0.01, 0.07], [0.3, 0.175, 0.15, 0, 0.01, 0.06], [0.62, 0.155, 0.12, 0, 0.01, 0.04], [0.76, 0.115, 0.09, 0, 0.01, 0.02], [0.92, 0.15, 0.105, 0, 0.01, 0.02], [1.02, 0.145, 0.09, 0, 0.01, 0.01], [1.08, 0.055, 0.055, 0, 0.005, 0]], { sides: 16, rings: 8, folds: 8, lo: [6, 5] });
  head(t, M, [0, 1.19, -0.005], 0.22, { sides: 10, rings: 9, lo: [5, 4] }); limb(t, M, [[0.14, 1.0, 0, 0.045], [0.2, 0.8, 0.02, 0.04], [0.14, 0.66, -0.1, 0.033]], { sides: 6, rings: 6, lo: [4, 3] }); limb(t, M, [[-0.14, 1.0, 0, 0.045], [-0.21, 0.8, 0.0, 0.04], [-0.17, 0.67, -0.12, 0.033]], { sides: 6, rings: 6, lo: [4, 3] });
  turned(t, M, [[0.07, 0.55], [0.12, 0.68], [0.12, 0.7], [0, 0.72]], 10, { u: 0, v: -0.17 });
  if (k.hi) ball(k, 'fBronzeD', [u, 1.14, v - d / 2], [0.06, 0.06, 0.04], 6, 4); pipe(k, u, v - d / 2, 1.13, 0, 0.16, water, { r: 0.018, rose: 0.045, bend: 0.03, throws: 0.08 });
}

function rochLion(k) {
  const { ring, step, w, water, stele: [u, v, a, d, h] } = F.ROCH, S = 'fGrey';
  loft(k, 'fGranite', step, k.hi ? [[0, -0.5], [0, 0.17], [-0.02, 0.19], [-0.75, 0.19]] : [[0, -0.5], [0, 0.19], [-0.7, 0.19]], { round: true });
  loft(k, S, ring, k.hi ? [[-0.24, 0.1], [-0.2, 0.2], [-0.2, 0.235, 1], [-0.235, 0.26], [-0.2, 0.33, 1], [-0.1, 0.45, 1], [-0.045, 0.505], [0, 0.525], [0, 0.575, 1], [-0.03, 0.6], [-w, 0.6], [-w, 0.3]] : [[-0.22, 0.1], [-0.02, 0.5], [0, 0.6], [-w, 0.6], [-w, 0.3]], { round: true });
  const z = v - d / 2, t = turn(k, 0, u, 0, 0); slab(t, S, arch(a, 0.3, h, a / 2, k.hi ? 10 : 4), z, z + d);
  loft(t, 'fWet', rect(-a / 2, z, a / 2, z + d), [[0.1, 0.3], [0.1, 0.72], [0.02, 0.78], [-0.05, 0.86]]);
  if (k.hi) {
    slab(t, 'fGreyD', arch(a - 0.09, 0.9, h - 0.045, (a - 0.09) / 2, 10), z - 0.008, z, { back: false }); slab(t, S, arch(a - 0.12, 0.915, h - 0.06, (a - 0.12) / 2, 10), z - 0.014, z, { back: false }); lion(t, S, 0, 1.59, z - 0.012, 0.135); shield(t, 'fGreyD', 0, 1.0, z - 0.004, 0.24, 0.27);
    for (let i = 0; i < 5; i++) t.box(S, 0.018, 0.15, 0.008, -0.08 + i * 0.04, 1.11, z - 0.028); for (const x of [-0.2, 0.05]) k.bar('fIron', [x, 0.585, -0.62], [x, 0.585, 0.2], 0.014, 4);
  }
  pipe(k, u, z - 0.1, 1.5, 0, 0.05, water, { r: 0.014, rose: 0, bend: 0.01, throws: 0.1 });
}

/** A monkey that sits, `s` high, its hands at `r` and `l` (in its own size). */
function monkey(k, mat, x, y, z, s, deg, r, l, small = false) {
  const t = turn(k, -deg * DEG, x, y, z), q = (pts) => pts.map((p) => p.map((v) => v * s)), o = small ? { sides: 3, rings: 4 } : { sides: 5, rings: 5 };
  limb(t, mat, q([[0, 0.02, 0.06, 0.2], [0, 0.24, 0.08, 0.24], [0, 0.46, 0.04, 0.2], [0, 0.66, -0.02, 0.13]]), { sides: small ? 5 : 8, rings: small ? 4 : 6, lo: [4, 3] });
  ball(t, mat, [0, 0.82 * s, -0.05 * s], [0.155 * s, 0.18 * s, 0.17 * s], small ? 6 : 8, small ? 4 : 5); if (!k.hi) return;
  ball(t, mat, [0, 0.755 * s, -0.19 * s], [0.095 * s, 0.08 * s, 0.08 * s], small ? 5 : 6, small ? 3 : 4); if (!small) for (const e of [-1, 1]) ball(t, mat, [e * 0.165 * s, 0.82 * s, 0], [0.03 * s, 0.055 * s, 0.045 * s], 5, 3);
  for (const [e, h] of [[1, r], [-1, l]]) {
    const m = [(0.2 * e + h[0]) / 2 + 0.12 * e, (0.52 + h[1]) / 2 - 0.12, h[2] / 2 - 0.02]; limb(t, mat, q([[0.17 * e, 0.55, 0, 0.075], [...m, 0.062], [...h, 0.05]]), o);
    limb(t, mat, q([[0.13 * e, 0.1, 0.02, 0.1], [0.23 * e, 0.34, -0.24, 0.075], [0.15 * e, 0.04, -0.34, 0.055]]), small ? { sides: 3, rings: 3 } : o);
  }
}
function monkeys(k) {
  const { pillar: [u0, u1, v0, v1, h], panel: [a, p0, p1, H], shelf: [b, s0, y], benches: C, seat, sill: [c, t0, t1] } = F.MONKEYS, S = 'fMarble';
  for (const s of [-1, 1]) {
    k.box(S, u1 - u0, h + 0.3, v1 - v0, s * (u0 + u1) / 2, (h - 0.3) / 2, (v0 + v1) / 2);
    for (const [x0, z0, x1, z1] of C) {      // benches: a slab, upright grooves under it
      const w = x1 - x0, d = z1 - z0, x = s * (x0 + x1) / 2, z = (z0 + z1) / 2; k.box(S, w, 0.11, d, x, seat - 0.055, z); k.box(S, w - 0.06, seat + 0.2, d - 0.06, x, (seat - 0.4) / 2 + 0.05, z); if (!k.hi) continue;
      const P = [], N = [], up = (at, n) => quad(P, N, at(-0.024, 0.06), at(0.024, 0.06), at(0.024, 0.34), at(-0.024, 0.34), n), e = x + s * (w / 2 - 0.0285);
      for (let i = 0, n = Math.round(w / 0.16); i < n; i++) up((a, y) => [x - w / 2 + ((i + 0.5) * w) / n + a, y, z0 + 0.0285], [0, 0, -1]); for (let i = 0, n = Math.round(d / 0.16); i < n; i++) up((a, y) => [e, y, z0 + ((i + 0.5) * d) / n + a], [s, 0, 0]); put(k, 'fMarbleD', P, N);
    }
  }
  k.box(S, 2 * a, H + 0.3, p1 - p0, 0, (H - 0.3) / 2, (p0 + p1) / 2); k.box(S, 2 * a + 0.03, 0.09, p1 - p0 + 0.03, 0, H - 0.045, (p0 + p1) / 2); k.box(S, 2 * c, t1 + 0.3, p0 - t0, 0, (t1 - 0.3) / 2, (p0 + t0) / 2);
  const lip = [[-b, p0], [-b, -0.62], ...[-0.66, -0.33, 0, 0.33, 0.66].map((q) => [q * b, -0.62 + (s0 + 0.62) * (1 - q * q)]), [b, -0.62], [b, p0]]; loft(k, S, lip, k.hi ? [[-0.05, y - 0.14], [0, y - 0.11], [0, y], [-0.07, y], [-0.07, y - 0.05]] : [[0, y - 0.13], [0, y], [-0.07, y]]); face(k, 'fTubD', inset(lip, 0.05), y - 0.05);
  if (k.hi) {
    const z = p0 - 0.002, B = 'fBronzeD'; slab(k, 'fMarbleD', rect(-0.3, y, 0.34, y + 0.34), z - 0.001, z, { back: false });      // where the water stained it
    k.bar(B, [0, 2.0, z - 0.03], [0, 1.68, z - 0.05], 0.008, 4); k.bar(B, [-0.05, 1.68, z - 0.05], [0.05, 1.68, z - 0.05], 0.006, 4); for (const s of [-1, 1]) k.bar(B, [0.02 * s, 1.68, z - 0.05], [0.07 * s, 1.36, z - 0.01], 0.007, 4); k.add(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10).rotateX(Math.PI / 2).translate(0, 2.03, z - 0.01), B);
    inscription(k, B, [['SAVOIR SE TAIRE', 0.034, 2.08], ['ETRE TOUJOURS A L\'HEURE', 0.04, 1.25]], z); inscription(k, B, [['NE VOIR', 0.032, 2.05], ['QUE', 0.032, 2.0], ['D\'UN OEIL', 0.032, 1.95]], z, { x: 0.36 }); inscription(k, B, [['N\'ENTENDRE', 0.032, 2.05], ['QUE', 0.032, 2.0], ['D\'UNE OREILLE', 0.032, 1.95]], z, { x: -0.36 });
  }
  const m = (p0 + p1) / 2 + 0.06;
  monkey(k, S, 0, H, m + 0.02, 0.54, 0, [0.03, 0.73, -0.3], [-0.16, 0.2, -0.3]); monkey(k, S, 0.27, H, m, 0.48, 40, [0.1, 0.84, -0.22], [-0.14, 0.35, -0.3]); monkey(k, S, -0.27, H, m, 0.49, -42, [0.14, 0.35, -0.3], [-0.17, 0.84, -0.05]);
  for (const s of [-1, 1]) { const x = (s * (u0 + u1)) / 2, z = (v0 + v1) / 2; k.box(S, 0.46, 0.04, 0.72, x, h + 0.02, z); if (!k.hi) { rough(k, S, x + s * 0.06, h, z, [[0, 0.42], [0.26, 0.42], [0.4, 0.22]], 7, 5, { e: 1.05 }); continue; } for (const [a1, b1, q, d] of [[-0.12, -0.2, 0.4, -25], [0.19, -0.2, 0.42, 25], [-0.06, 0.08, 0.48, -50], [0.2, 0.12, 0.5, 65]]) monkey(k, S, x + s * a1, h + 0.03, z + b1, q, s * d, [0.24, 0.42, -0.3], [-0.24, 0.4, -0.3], true); }
}

function kiosqueShells(k) {
  const { ring, rim, w, water, wall: [u0, v0, u1, v1, h], wings } = F.KIOSQUE, S = 'fSand', m = (u0 + u1) / 2, W = u1 - u0;
  basin(k, 'fPale', ring, rim, w, { back: 0.02, lip: 0.12, deep: 0.35, round: true });
  k.box(S, W, h + 0.3, v1 - v0, m, (h - 0.3) / 2, (v0 + v1) / 2); k.box('fPale', W + 0.16, 0.13, v1 - v0 + 0.16, m, h + 0.015, (v0 + v1) / 2);
  for (const [a, b, c, d, y] of wings) { k.box(S, c - a, y + 0.24, d - b, (a + c) / 2, (y - 0.36) / 2, (b + d) / 2); k.box('fPale', c - a + 0.06, 0.09, d - b + 0.1, (a + c) / 2, y - 0.045, (b + d) / 2); }
  for (const s of [-1, 1]) k.box('fPale', 0.2, rim + 0.3, 0.3, -0.33 + s * 0.9, (rim - 0.3) / 2, 0.24); if (!k.hi) return;
  for (const [x, s] of [[u0, -1], [u1, 1]]) slab(k, S, [[x, 1.0], [x, 1.42], [x + s * 0.04, 1.28], [x + s * 0.13, 1.13], [x + s * 0.3, 1.0]], v0 + 0.06, v1 - 0.06);      // a curve leads down to the wings
  const y0 = 1.13, r = 0.082, n = 12, P = [], N = [], x0 = m - 1.36, z = v0; slab(k, 'fSandD', rect(x0, y0 - 0.02, m + 1.36, y0 + 0.19), z - 0.004, z, { back: false });
  for (let i = 0; i < 16; i++) { if (i === 7 || i === 8) continue; const x = x0 + ((i + 0.5) * 2.72) / 16, at = (j, q) => { const t = (j / n) * Math.PI; return [x + q * Math.cos(t), y0 + q * 1.9 * Math.sin(t), z - (q > 0.02 ? 0.006 : 0.03)]; }; for (let j = 0; j < n; j += 2) tri(P, N, at(j, r), at(j + 2, r), at(j + 1, 0.012), [Math.cos(((j + 1) / n) * Math.PI) * 0.6, 0.2, -0.75]); } put(k, S, P, N);
  k.box('fPatina', 0.32, 0.17, 0.03, m, y0 + 0.085, z - 0.012); for (const s of [-1, 1]) { lion(k, 'fBronze', m + s * 0.105, y0 + 0.08, z - 0.025, 0.05); k.bar('waterJet', [m + s * 0.105, y0 + 0.06, z - 0.07], [m + s * 0.09, water, z - 0.13], 0.004, 4); }
  slab(k, 'fWet', rect(m - 0.35, rim, m + 0.35, y0 - 0.05), z - 0.003, z, { back: false }); k.cyl('fBronze', 0.025, 0.025, 0.12, -0.33, water, -0.02, 6);
}

/** A horse's head that hangs down to drink: from the neck in the relief at z = 0 to the muzzle. */
function horse(k, mat, x, y, z, turnTo) {
  const t = turn(k, turnTo, x, y, z); limb(t, mat, [[0, 0.64, 0.02, 0.17], [0, 0.52, -0.1, 0.16], [0, 0.36, -0.19, 0.12], [0, 0.2, -0.25, 0.085], [0, 0.07, -0.285, 0.075], [0, 0.0, -0.3, 0.05]], { sides: 8, rings: 11, flat: 0.8, lo: [4, 4] }); if (!k.hi) return;
  for (const s of [-1, 1]) { t.add(new THREE.ConeGeometry(0.045, 0.17, 4).rotateZ(-s * 0.35).rotateX(-0.35).translate(s * 0.085, 0.74, -0.07), mat); ball(t, mat, [s * 0.098, 0.43, -0.165], [0.022, 0.026, 0.03], 5, 3); ball(t, mat, [s * 0.05, 0.05, -0.335], [0.02, 0.026, 0.02], 5, 3); }
  for (let i = 0; i < 4; i++) t.add(new THREE.ConeGeometry(0.05, 0.16, 4).rotateX(-0.7 + i * 0.12).translate((i % 2 ? 1 : -1) * 0.02, 0.77 - i * 0.055, -0.1 - i * 0.035), mat);      // tufts of the mane fall over the brow
}
function academieHorses(k) {
  const { wall: [a, v0, v1, y0, y1], tub: T, posts: [pu, pv, pr, ph], basin: low, low: rim, benches: [b0, b1, b2, b3, bh], hedge: H, hedges: G } = F.ACADEMIE, S = 'fGraniteG', D = 'fGraniteD', n = k.hi ? 10 : 4;
  const head_ = (w, foot, sh, top, m) => [[-w, foot], [w, foot], [w, sh - 0.1], [w - 0.035, sh], ...Array.from({ length: m + 1 }, (_, i) => { const q = 1 - (2 * i) / m; return [q * (w - 0.12), sh + 0.06 + (top - sh - 0.06) * (1 - q * q)]; }), [-w + 0.035, sh], [-w, sh - 0.1]];
  slab(k, S, head_(a, -0.3, y0, y1, n), v0, v1); slab(k, 'fBronze', head_(a - 0.24, T.y + 0.02, y0 - 0.2, y1 - 0.21, n), v0 - 0.012, v0, { back: false });
  // the tub: a thick lip, its belly in ribs that the water stained brown and dark
  const R = bow(T.a, T.b, v0, k.hi ? 16 : 8), sides = R.length - 1; loft(k, D, R, k.hi ? [[-0.06, 0.8], [0, 0.82], [0, 0.915], [-0.015, 0.93], [-0.1, 0.93], [-0.1, 0.8]] : [[0, 0.8], [0, 0.93], [-0.1, 0.93], [-0.1, 0.8]], { round: true, part: (i) => i < sides });
  for (const j of [0, 1]) loft(k, j ? 'fTubD' : 'fTub', R, k.hi ? [[-0.42, 0.42], [-0.3, 0.47, 1], [-0.15, 0.62, 1], [-0.07, 0.81]] : [[-0.36, 0.42], [-0.07, 0.81]], { round: true, part: (i) => i < sides && i % 2 === j });
  k.box(D, 1.0, 0.75, 0.26, 0, 0.1, v0 - 0.13); loft(k, 'fTubD', rect(-0.42, v0 - 0.28, 0.42, v0), [[0, 0], [0, 0.46]]);
  basin(k, S, low, rim, 0.13, { back: 0.01, lip: 0.05, deep: 0.15 });
  for (const s of [-1, 1]) {
    turned(k, S, k.hi ? [[pr + 0.03, -0.3], [pr + 0.03, 0.13], [pr - 0.02, 0.16], [pr - 0.02, 0.75], [pr + 0.035, 0.8], [pr + 0.035, ph], [0, ph]] : [[pr, -0.3], [pr, ph], [0, ph]], 10, { u: s * pu, v: pv, far: 5 }); turned(k, 'fPatina', k.hi ? [[0.135, ph], [0.135, ph + 0.04], [0.12, ph + 0.14, 1], [0.08, ph + 0.26, 1], [0, ph + 0.3]] : [[0.13, ph], [0.11, ph + 0.17], [0, ph + 0.3]], 10, { u: s * pu, v: pv, far: 5 });
    k.box(S, b2 - b0 - 0.04, bh + 0.24, b3 - b1 - 0.04, s * (b0 + b2) / 2, (bh - 0.36) / 2, (b1 + b3) / 2); k.box(D, b2 - b0, 0.07, b3 - b1, s * (b0 + b2) / 2, bh - 0.035, (b1 + b3) / 2); k.box(S, b0 - pu, 0.42, 0.22, s * (b0 + pu) / 2, 0.01, 0.0);
    for (const [q0, z0, q1, z1, h] of [H, G]) k.box('fHedge', q1 - q0, h + 0.2, z1 - z0, s * (q0 + q1) / 2, (h - 0.2) / 2, (z0 + z1) / 2, { r: 0.06 });
    horse(k, 'fBronzeD', s * 0.2, T.y - 0.01, v0, s * 0.42); if (k.hi) k.bar('brass', [s * 0.76, 0.98, v0], [s * 0.72, 0.96, v0 - 0.09], 0.014, 5);
  }
  horse(k, 'fBronzeD', 0, T.y - 0.03, v0 - 0.05, 0); k.box('fHedge', 2 * H[0], 1.5, 0.3, 0, 0.75, v1 + 0.17); if (!k.hi) return;
  [['EN SOUVENIR', 0.43, 1.725], ['DE L\'ACADEMIE', -0.1, 1.755], ['D\'OUCHY', -0.52, 1.715]].forEach(([s, x, y]) => inscription(k, 'fRust', [[s, 0.072, y]], v0 - 0.001, { x }));
  for (const [x, y, r] of [[0.52, 1.12, 0.09], [0.56, 1.36, 0.07], [-0.52, 1.1, 0.09], [-0.55, 1.36, 0.07], [0.36, 1.04, 0.06], [-0.37, 1.03, 0.06]]) { const P = [], N = []; for (let i = 0; i < 9; i++) { const t = (i * TAU) / 9, q = (d) => [x + r * Math.sin(t + d), y + r * Math.cos(t + d), v0 - 0.016]; tri(P, N, q(-0.27), q(0.27), [x, y, v0 - 0.045], [Math.sin(t) * 0.5, Math.cos(t) * 0.5, -0.8]); } put(k, 'fPatina', P, N); }
  k.cyl('brass', 0.022, 0.022, 0.16, 0, 0.1, -0.68, 7);
}

function belvedereOctagon(k) {
  const { ring, rim, w, water, step, post: [u, v, a, , h], turn: t0, side: [su, sv, sr, sh] } = F.BELVEDERE, S = 'fSlate', D = 'fSlateD', all = mitres(ring);
  loft(k, 'fGranite', step, [[0, -0.5], [0, 0.05], [-0.65, 0.05]]); basin(k, S, ring, rim, w, { back: 0.05, lip: 0.075, deep: 0.35, foot: 0.03, rim: D }); if (k.hi) ring.forEach((_, i) => corner(k, D, ring, i, 0.2, [[-0.03, 0.1], [-0.03, rim - 0.07]], 0.055, all));
  loft(k, S, spin(box4(u, v, a, a), t0, u, v), k.hi ? [[0.06, 0.3], [0.06, 0.8], [0.03, 0.86], [0, 0.9], [0, h - 0.2], [0.04, h - 0.16], [0.1, h - 0.08], [0.1, h], [-0.25, h + 0.06]] : [[0.05, 0.3], [0, 0.9], [0, h - 0.16], [0.1, h - 0.08], [0.1, h], [-0.25, h + 0.06]]);
  for (let i = 0; i < 4; i++) { const d = t0 / DEG + i * 90, s = Math.sin(d * DEG), c = -Math.cos(d * DEG); pipe(k, u + s * 0.25, v + c * 0.25, 1.55, d, 0.75, water, { r: 0.026, mat: 'fPipeG', rose: 0.075, iron: 1, rings: 3, throws: 0.09, jet: 0.011 }); }
  turned(k, D, k.hi ? [[sr - 0.03, -0.4], [sr - 0.03, sh - 0.08], [sr, sh - 0.07], [sr, sh], [sr - 0.12, sh], [sr - 0.12, sh - 0.3]] : [[sr, -0.4], [sr, sh], [sr - 0.12, sh], [sr - 0.12, sh - 0.3]], 14, { u: su, v: sv });
}

function villaBowls(k) {
  const { ring, rim, w, bowls: [[B1], [B2]] } = F.VILLA, C = 'fCast', lobes = k.hi ? 0.035 : 0;
  basin(k, 'fPale', ring, rim, w, { back: 0.02, lip: 0.08, deep: 0.4, low: -0.4 });
  turned(k, C, k.hi ? [[0.42, -0.1], [0.42, 0.16], [0.3, 0.22], [0.24, 0.32, 1], [0.2, 0.5, 1], [0.19, 0.86, 1], [0.27, 0.98], [0.31, 1.1]] : [[0.42, -0.1], [0.22, 0.3], [0.19, 0.9], [0.31, 1.1]], 12);
  turned(k, C, k.hi ? [[0.3, 1.1], [0.36, 1.14], [0.8, 1.23, 1], [B1 - 0.08, 1.4, 1], [B1, 1.46], [B1, 1.48], [B1 - 0.06, 1.475], [0.95, 1.39], [0.3, 1.36]] : [[0.3, 1.1], [0.8, 1.23], [B1, 1.48], [0.95, 1.4], [0.3, 1.36]], 22, { flute: lobes, far: 9 });
  turned(k, C, k.hi ? [[0.3, 1.34], [0.3, 1.47], [0.21, 1.52], [0.165, 1.62, 1], [0.15, 1.86, 1], [0.2, 1.97], [0.24, 2.0]] : [[0.3, 1.34], [0.16, 1.6], [0.22, 2.0]], 12);
  turned(k, C, k.hi ? [[0.22, 1.99], [0.38, 2.06, 1], [B2 - 0.01, 2.17], [B2, 2.2], [B2 - 0.04, 2.2], [0.34, 2.13], [0.04, 2.11]] : [[0.22, 1.99], [B2, 2.2], [0.34, 2.13], [0, 2.11]], 16, { flute: lobes, far: 7 });
  if (k.hi) { turned(k, C, [[0.035, 2.1], [0.02, 2.26]], 6); for (let i = 0; i < 14; i++) { const t = (i * TAU) / 14 + 0.13, lo = i % 2, r = lo ? B1 - 0.005 : B2 - 0.005, y = lo ? 1.46 : 2.18; k.bar('waterJet', [r * Math.sin(t), y, r * Math.cos(t)], [(r + 0.02) * Math.sin(t), lo ? 0.08 : 1.44, (r + 0.02) * Math.cos(t)], 0.004, 4); } }
}

function casinoDish(k) {
  const { r, rim, w, water, pillars: [n, near, out, wide, first], dish: [dr, dy], small: [sr, sy], arcs, land } = F.CASINO, m = k.hi ? 34 : 16;
  loft(k, 'fBeige', ngon(m, r), k.hi ? [[-0.01, -0.4], [-0.01, rim - 0.03], [-0.03, rim], [-w, rim], [-w, 0.0]] : [[0, -0.4], [0, rim], [-w, rim], [-w, 0]], { round: true });
  if (k.hi) { const P = [], N = []; for (let i = 0; i < 22; i++) { const t = (i * TAU) / 22, [a, b] = [Math.sin(t), -Math.cos(t)], at = (d, e, y) => [d * a - e * b, y, d * b + e * a]; quad(P, N, at(r - 0.03, -0.006, rim + 0.003), at(r - 0.03, 0.006, rim + 0.003), at(r - w, 0.006, rim + 0.003), at(r - w, -0.006, rim + 0.003), [0, 1, 0]); } put(k, 'fGreyD', P, N); }      // the joints between its blocks
  // twelve slabs on edge that look at the middle, stained by the water; a dish of olive stone with a red edge; a slim red post with a small red dish
  for (let i = 0; i < n; i++) { const t = first * DEG + (i * TAU) / n, q = spin(box4(0, -(near + out) / 2, wide, out - near), t); loft(k, i % 4 === 1 ? 'fOchre' : i % 4 === 2 ? 'fSandD' : 'fSand', q, [[0, 0], [0, 1.06]]); }
  turned(k, 'fSandD', k.hi ? [[0, 1.02], [0.6, 1.03], [dr - 0.06, 1.31]] : [[0, 1.02], [0.6, 1.03], [dr - 0.03, 1.31]], 16, { flat: true, far: 10 });
  turned(k, 'fRed', k.hi ? [[dr - 0.06, 1.31], [dr, 1.33], [dr, dy - 0.02], [dr - 0.03, dy], [1.14, dy + 0.002]] : [[dr - 0.03, 1.31], [dr, dy], [1.14, dy]], 16, { flat: true, far: 10 }); turned(k, 'fBeige', [[1.15, dy], [0.95, 1.375], [0.14, 1.365]], 16, { far: 10 });
  turned(k, 'fRed', [[0.2, 1.34], [0.168, 1.9]], 8, { flat: true, far: 5 }); turned(k, 'fRed', k.hi ? [[0.15, 1.88], [sr - 0.03, sy - 0.05], [sr, sy - 0.035], [sr, sy], [sr - 0.08, sy + 0.004], [0.08, sy - 0.03]] : [[0.15, 1.88], [sr, sy - 0.02], [sr, sy], [0, sy]], 12, { flat: true, far: 7 });
  for (let i = 0; i < arcs; i++) { const t = ((i + 0.5) * TAU) / arcs, at = (d, y) => [d * Math.sin(t), y, -d * Math.cos(t)]; if (k.hi) k.tube('waterJet', [at(0.08, sy), at(0.45, 2.27), at(0.9, 2.36), at(1.4, 2.13), at(1.9, 1.4), at(land, water)], 0.008, 7, 3); else if (i % 2) k.bar('waterJet', at(0.9, 2.34), at(land, water), 0.012, 4); }
}

function barreTrough(k) {
  const { long, front, rim, w, water, post: [u, v, a, d, h] } = F.BARRE, S = 'fGranite'; for (const R of [long, front]) basin(k, S, R, rim, w, { back: 0.012, lip: 0.05, deep: 0.35 });
  loft(k, S, box4(u, v, a, d), k.hi ? [[0, -0.3], [0, h - 0.26], [0.055, h - 0.23], [0.055, h - 0.14], [0.125, h - 0.11], [0.125, h - 0.02], [-0.21, h + 0.01]] : [[0, -0.3], [0, h - 0.25], [0.12, h - 0.12], [0.12, h], [-0.21, h]]);
  pipe(k, u, v - d / 2, 1.24, 0, 0.42, water[1], { r: 0.032, mat: 'brass', rose: 0.1, iron: 1, throws: 0.14, jet: 0.011 }); if (k.hi) for (const y of [-0.72, -1.1]) k.bar('fIron', [-0.55, rim + 0.012, y], [0.55, rim + 0.012, y], 0.014, 4);
}

const milanArc = (r, n) => { const { from, to } = F.MILAN; return Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * DEG; return [r * Math.sin(a), -r * Math.cos(a)]; }); };
function milanPool(k) {
  const { r, w, low: [lo], high: [hi], from, to, inner, thick, spills } = F.MILAN, n = k.hi ? 64 : 27, S = 'fPale', R = ngon(n, r * (1 + 0.6 * (1 - Math.cos(Math.PI / n)))), deep = (i) => { const a = ((i + 0.5) * 360) / n; return a > from && a < to; };
  for (const [y, part] of [[lo, (i) => !deep(i)], [hi, deep]]) loft(k, S, R, k.hi ? [[-0.02, -0.5], [-0.02, y - 0.09], [0, y - 0.08], [0, y], [-w, y], [-w, -0.1]] : [[0, -0.5], [0, y], [-w, y], [-w, -0.1]], { round: true, part });
  const m = k.hi ? 22 : 9, A = [...milanArc(inner + thick, m), ...milanArc(inner, m).reverse()];      // the wall inside, round and along the two radii
  loft(k, S, A, k.hi ? [[0, -0.1], [0, hi - 0.015], [-0.015, hi], [-thick / 2, hi]] : [[0, -0.1], [0, hi], [-thick / 2, hi]]);
  for (const a of [from, to]) { const s = Math.sin(a * DEG), c = -Math.cos(a * DEG), q = a === from ? 1 : -1, Q = (d, o) => [s * d - c * o * q, c * d + s * o * q]; loft(k, S, [Q(inner + 0.05, 0), Q(r - 0.05, 0), Q(r - 0.05, thick), Q(inner + 0.05, thick)], [[0, -0.1], [0, hi], [-thick / 2, hi]]); }
  if (k.hi) for (const a of spills) { const t = turn(k, Math.PI - a * DEG, (inner - 0.12) * Math.sin(a * DEG), 0, -(inner - 0.12) * Math.cos(a * DEG)); t.box('fSlateD', 0.62, 0.62, 0.3, 0, 0.3, 0); t.box('waterJet', 0.5, 0.34, 0.01, 0, 0.36, -0.158); }
}

/** A skin over rows of points, each row a ring of as many: shaded as a curve. */
function skin(k, mat, rows) {
  const n = rows[0].length, P = [], N = [], T = [], V = rows.map((r) => r.map(() => [0, 0, 0])), one = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) for (const t of [[[j, i], [j, (i + 1) % n], [j + 1, (i + 1) % n]], [[j, i], [j + 1, (i + 1) % n], [j + 1, i]]]) {
    const [a, b, c] = t.map(([q, w]) => rows[q][w]), e = b.map((v, m) => v - a[m]), f = c.map((v, m) => v - a[m]), x = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]]; T.push(t); for (const [q, w] of t) for (let m = 0; m < 3; m++) V[q][w][m] += x[m];
  }
  for (const t of T) tri(P, N, ...t.map(([q, w]) => rows[q][w]), ...t.map(([q, w]) => one(V[q][w]))); put(k, mat, P, N);
}
function whiteShell(k) {
  const { rows, level } = F.SHELL, at = (j, y) => F.shellRing(j).map(([u, v], i) => [u, typeof y === 'function' ? y(rows[i]) : y, v]);
  skin(k, 'fWhite', k.hi ? [at(0, -0.4), at(0, 0.02), at(1, (q) => q[2]), at(3, (q) => q[4]), at(5, level - 0.06)] : [at(0, -0.2), at(1, (q) => q[2]), at(3, (q) => q[4]), at(5, level - 0.06)]);
  if (k.hi) for (const [a, r] of [[326, 3.42], [332, 3.5], [338, 3.52], [344, 3.46]]) ball(k, 'fWhite', [F.SHELL.o[0] + r * Math.sin(a * DEG), 0.3, F.SHELL.o[1] - r * Math.cos(a * DEG)], [0.17, 0.32, 0.17], 8, 6);      // scallops at the hinge
}

function whiteSlabs(k) {
  const { tray, tray_: [rim], slabs, high, basin: B, rim: top, ledge, step } = F.WHITE, S = 'fWhite'; loft(k, S, ledge, [[0, -0.8], [0, step]]); face(k, S, ledge, step); loft(k, S, tray, [[0, -0.8], [0, rim], [-0.14, rim], [-0.14, -0.1]]); loft(k, S, B, [[0, -1], [0, top], [-0.16, top], [-0.16, 0.6]]);
  slabs.forEach((R, i) => { loft(k, S, R, k.hi ? [[0, -0.8], [0, high[i] - 0.02], [-0.02, high[i]]] : [[0, -0.8], [0, high[i]]]); face(k, S, inset(R, k.hi ? 0.02 : 0), high[i]); });
  if (k.hi) { const P = [], N = []; quad(P, N, [0.52, 0.9, -0.12], [0.62, 0.9, 0.06], [0.2, 0.2, 0.28], [0.1, 0.2, 0.1], [-0.6, 0.5, 0.4]); put(k, 'waterJet', P, N); }      // through the gap between them the water runs down
}

function montbenonExedra(k) {
  const X = F.EXEDRA, { wall: { y: [y0, y1], w }, block: [a, v0, v1, h], pillars, lower: [la, lb, lt], upper: [ua, ub, ut], high } = X, S = 'fPale', n = k.hi ? 22 : 10;
  const R = [...F.exedraWall(w / 2, n), ...F.exedraWall(-w / 2, n).reverse()]; loft(k, S, R, k.hi ? [[-0.02, y0], [-0.02, y1 - 0.13], [0.02, y1 - 0.12], [0.02, y1 - 0.02], [0, y1], [-w / 2, y1]] : [[0, y0], [0, y1], [-w / 2, y1]], { round: false });
  const E = X.edge.map(([x, z]) => { const c = Math.cos(X.heading * DEG), s = Math.sin(X.heading * DEG); return [(x - X.o[0]) * c + (z - X.o[1]) * s, -(x - X.o[0]) * s + (z - X.o[1]) * c]; });      // the low edge of the pool in the west
  for (let i = 0; i + 1 < E.length; i++) { const p = E[i], q = E[i + 1], d = unit([q[0] - p[0], q[1] - p[1]]), o = [d[1] * 0.15, -d[0] * 0.15]; loft(k, S, [[p[0] + o[0], p[1] + o[1]], [q[0] + o[0], q[1] + o[1]], [q[0] - o[0], q[1] - o[1]], [p[0] - o[0], p[1] - o[1]]], [[0.02, -0.5], [0.02, 0.03], [-0.15, 0.03]]); }
  for (const [q, b, t] of [[la, lb, lt], [ua, ub, ut]]) basin(k, S, bow(q, b, v0 + 0.05, k.hi ? 16 : 8), t, 0.2, { back: 0.03, lip: 0.09, deep: 0.3, low: -0.5, round: true });
  loft(k, S, rect(-a, v0, a, v1), k.hi ? [[0.05, -0.5], [0.05, 0.5], [0, 0.55], [0, 2.2], [-0.13, 2.32], [-0.13, h - 0.42], [-0.06, h - 0.36], [0, h - 0.24], [0.03, h - 0.2], [0.03, h - 0.04], [0, h], [-0.7, h]] : [[0, -0.5], [0, 2.25], [-0.13, 2.32], [-0.13, h - 0.4], [0.02, h - 0.2], [0.02, h], [-0.7, h]]);
  for (const [x0, z0, x1, z1, y] of pillars) loft(k, S, rect(x0, z0, x1, z1), [[0, -0.4], [0, y - 0.1], [0.04, y - 0.09], [0.04, y], [-0.4, y]]);
  // a pillar with a bust of bronze stands on it
  loft(k, 'fGranite', box4(0, 0, 0.62, 0.62), [[0.08, h - 0.01], [0.08, h + 0.1], [0, h + 0.13], [0, h + 0.62], [0.04, h + 0.66], [0.04, h + 0.72], [-0.31, h + 0.72]]); const M = 'fBronzeD', t = turn(k, 0, 0, h + 0.72, 0.02);
  robe(t, M, [[0, 0.2, 0.15, 0, 0, 0], [0.1, 0.31, 0.17, 0, 0, 0.01], [0.24, 0.32, 0.16, 0, 0, 0.01], [0.34, 0.2, 0.13, 0, 0, 0], [0.4, 0.085, 0.085, 0, 0, 0], [0.48, 0.08, 0.08, 0, 0, 0]], { sides: 14, rings: 7, folds: 5, lo: [6, 4] }); head(t, M, [0, high - h - 0.72 - 0.16, -0.02], 0.32, { beard: 1, sides: 12, rings: 10, lo: [5, 4] });
  if (k.hi) { slab(k, 'fGreyD', rect(-0.62, 1.2, 0.62, 2.6), v0 - 0.012, v0, { back: false }); slab(k, S, rect(-0.57, 1.25, 0.57, 2.55), v0 - 0.02, v0, { back: false }); ball(k, 'fBronzeD', [0, 1.55, v0 - 0.02], [0.13, 0.13, 0.08], 8, 5); k.tube('waterJet', [[0, 1.52, v0 - 0.1], [0, 1.4, v0 - 0.25], [0, 0.84, v0 - 0.42]], 0.012, 4, 3); for (const x of [-0.7, 0, 0.7]) k.bar('waterJet', [x, 0.9, v0 - ub * 0.86], [x, 0.24, v0 - ub * 0.93], 0.008, 4); }
}

function gardenFunnel(k) {
  const { r, w, stone: [sr, sh] } = F.FUNNEL; turned(k, 'fPale', [[r, -0.3], [r, 0.03], [r - 0.02, 0.045], [r - w, 0.045], [r - w, -0.4]], 28, { far: 14 }); rough(k, 'fBeige', 0, -0.5, 0, [[0, sr], [0.6, sr * 0.96], [1.2, sr * 0.86], [1.5, sr * 0.7], [1.68, sr * 0.45]], 9, 3);
  if (k.hi) k.tube('waterJet', [[0, sh - 0.02, 0], [0.05, sh + 0.05, 0.02], [0.22, 0.6, 0.06], [0.34, -0.1, 0.1]], 0.007, 5, 3); void sh;
}
/** A stone as it came out of the ground: rows [height over y, radius], sides uneven. */
function rough(k, mat, x, y, z, rows, n, seed, { e = 1, much = 0.14, tilt = 0 } = {}) {
  const m = k.hi ? n : Math.max(5, n - 3), at = (j, i) => { const [h, r] = rows[j], t = (i * TAU) / m + 0.25 * rnd(j, seed), q = r * (1 + much * (rnd(i + 17 * j, seed) - 0.5) * 2); return [x + q * Math.sin(t), y + h + tilt * q * Math.sin(t), z - q * e * Math.cos(t)]; }, P = [], N = [];
  const add = (a, b, c) => { const g = b.map((v, i) => v - a[i]), f = c.map((v, i) => v - a[i]), d = [g[1] * f[2] - g[2] * f[1], g[2] * f[0] - g[0] * f[2], g[0] * f[1] - g[1] * f[0]], l = Math.hypot(...d) || 1, o = [a[0] - x, 0.15, a[2] - z], s = d[0] * o[0] + d[1] * o[1] + d[2] * o[2] < 0 ? -1 : 1; tri(P, N, a, b, c, d.map((v) => (s * v) / l)); };
  for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < m; i++) { const a = at(j, i), b = at(j, (i + 1) % m), c = at(j + 1, (i + 1) % m), d = at(j + 1, i); add(a, b, c); add(a, c, d); }
  const l = rows.length - 1, o = [x, y + rows[l][0] + 0.02, z]; for (let i = 0; i < m; i++) { const a = at(l, i), b = at(l, (i + 1) % m); tri(P, N, a, b, o, [0, 1, 0]); } put(k, mat, P, N);
}
function boulderBasin(k) {
  const R = ngon(k.hi ? 11 : 7, 1).map(([u, v], i) => { const q = 0.92 + 0.14 * rnd(i, 4); return [u * 0.85 * q, v * 0.57 * q]; }); loft(k, 'fGrey', R, k.hi ? [[-0.12, -0.3], [0, 0.22], [-0.02, 0.5], [-0.12, 0.62], [-0.2, 0.63], [-0.27, 0.45]] : [[-0.08, -0.3], [0, 0.4], [-0.14, 0.63], [-0.27, 0.45]], { round: true });
  rough(k, 'fGrey', -0.28, 0.3, 0.28, [[0, 0.3], [0.35, 0.26], [0.52, 0.16]], 8, 6); if (k.hi) k.tube('waterJet', [[-0.2, 0.78, 0.12], [-0.12, 0.76, 0.02], [-0.05, 0.54, -0.04]], 0.007, 4, 3);
}
function roughBlock(k) {
  loft(k, 'fGranite', [[-0.8, -0.42], [0.62, -0.47], [0.65, 0.4], [-0.76, 0.45]], k.hi ? [[0.02, -0.3], [0, 0.5], [0.02, 0.9], [-0.02, 1.42], [-0.06, 1.46], [-0.43, 1.48]] : [[0, -0.3], [0, 1.46], [-0.43, 1.48]]); rough(k, 'fGranite', -0.25, 1.35, -0.2, [[0, 0.32], [0.3, 0.27], [0.44, 0.17]], 8, 2);
  basin(k, 'fGranite', rect(-0.25, -0.75, 0.35, -0.44), 0.8, 0.07, { back: 0.01, lip: 0.05, deep: 0.2 }); pipe(k, 0.05, -0.46, 1.12, 0, 0.12, 0.72, { r: 0.016, rose: 0.035, bend: 0.03, throws: 0.05 });
}
function roundPost(k) {
  turned(k, 'fPale', k.hi ? [[0.38, -0.3], [0.38, 0.1], [0.3, 0.14], [0.27, 0.2], [0.25, 1.35], [0.3, 1.4], [0.3, 1.48], [0.2, 1.58, 1], [0, 1.64]] : [[0.36, -0.3], [0.27, 0.2], [0.26, 1.4], [0.26, 1.5], [0, 1.64]], 12, { far: 6 });
  turned(k, 'fPale', [[0.1, 0.42], [0.2, 0.5], [0.22, 0.6], [0.18, 0.6], [0.05, 0.54]], 12, { v: -0.27 }); pipe(k, 0, -0.25, 1.02, 0, 0.12, 0.56, { r: 0.016, rose: 0.04, bend: 0.03, throws: 0.03 });
}
function rollingBall(k) {
  turned(k, 'fGranite', k.hi ? [[0.7, -0.3], [0.7, 0.28], [0.67, 0.31], [0.46, 0.31], [0.42, 0.24]] : [[0.7, -0.3], [0.7, 0.31], [0.42, 0.31]], 18, { far: 9 }); ball(k, 'fBallG', [0, 0.6, 0], [0.45, 0.45, 0.45], 16, 9);
}
function nicheBowl(k) {
  slab(k, 'fPale', arch(0.27, 0.45, 1.14, 0.135, k.hi ? 8 : 3), -0.12, 0.04);
  turned(k, 'fPale', k.hi ? [[0.21, -0.2], [0.21, 0.04], [0.14, 0.08], [0.115, 0.16, 1], [0.15, 0.25], [0.2, 0.27]] : [[0.21, -0.2], [0.12, 0.12], [0.2, 0.27]], 12, { v: -0.33 }); turned(k, 'fPale', [[0.18, 0.26], [0.36, 0.33, 1], [0.52, 0.46, 1], [0.58, 0.56]], 28, { v: -0.33, flute: 0.045, e: 0.75, far: 10 }); turned(k, 'fPale', [[0.575, 0.55], [0.6, 0.57], [0.6, 0.6], [0.53, 0.6], [0.45, 0.5]], 16, { v: -0.33, e: 0.75, far: 10 });
  if (k.hi) k.add(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 10).rotateX(Math.PI / 2).translate(0, 0.96, -0.125), 'fIron'); pipe(k, 0, -0.12, 0.96, 0, 0.05, 0.55, { r: 0.014, mat: 'fIron', rose: 0, bend: 0.01, throws: 0.06, jet: 0.006 });
}
function gardenFigure(k) {
  basin(k, 'fWhite', ngon(5, 1.2), 0.16, 0.14, { back: 0.01, lip: 0.05, deep: 0.2, low: -0.3 }); k.box('fPale', 0.56, 0.5, 0.5, 0.27, 0.05, -1.55); const M = 'fWhite', t = turn(k, Math.PI, 0.27, 0.3, -1.55);      // (it looks at the pool)
  robe(t, M, [[0, 0.24, 0.2, 0, 0, 0.06], [0.5, 0.21, 0.17, 0, 0, 0.06], [0.95, 0.19, 0.15, 0, 0, 0.04], [1.15, 0.145, 0.11, 0, 0, 0.02], [1.4, 0.19, 0.125, 0, 0, 0.02], [1.54, 0.17, 0.1, 0, 0, 0.01], [1.62, 0.065, 0.065, 0, 0, 0]], { sides: 14, rings: 7, folds: 7, lo: [6, 5] }); head(t, M, [0, 1.77, -0.01], 0.25, { sides: 10, rings: 8, lo: [5, 4] });
  for (const s of [-1, 1]) limb(t, M, [[s * 0.18, 1.5, 0, 0.055], [s * 0.26, 1.24, 0.0, 0.048], [s * 0.1, 1.08, -0.17, 0.04]], { sides: 6, rings: 6, lo: [4, 3] });
}

/** What the town set up at 93 places: a slab of dark steel, slim, leaning to the one who drinks, on a small foot; a button, the spout, a grate under it. */
function drinkTap(k) {
  const L = 0.19, y = 1.17, P = [[0.1, 0], [0.19, 0], [0.19 - L, y], [0.1 - L - 0.02, y - 0.02]].map(([z, h]) => [h, z]);      // its section: [height, depth]
  const A = [], N = [], w = 0.12; for (const s of [-1, 1]) quad(A, N, ...P.map(([h, z]) => [s * w, h, z]), [s, 0, 0]); P.forEach((p, i) => { const q = P[(i + 1) % 4], d = unit([q[0] - p[0], q[1] - p[1]]); quad(A, N, [-w, p[0], p[1]], [w, p[0], p[1]], [w, q[0], q[1]], [-w, q[0], q[1]], [0, -d[1], d[0]]); }); put(k, 'fTap', A, N);
  k.box('fTap', 0.3, 0.05, 0.42, 0, 0.0, 0.02); if (!k.hi) return; k.bar('steel', [0, 1.02, -0.03], [0, 1.0, -0.13], 0.014, 6); k.add(new THREE.CylinderGeometry(0.022, 0.022, 0.012, 8).rotateX(Math.PI / 2 - 0.16).translate(0, 1.1, -0.082), 'steel'); k.box('steel', 0.2, 0.012, 0.16, 0, 0.03, -0.09); k.box('white', 0.07, 0.07, 0.004, 0, 0.88, -0.038, { rx: -0.16 });
}
const tapPost = (k) => { turned(k, 'fPale', [[0.26, -0.2], [0.26, 0.08], [0.17, 0.13], [0.15, 0.8], [0.24, 0.86], [0.24, 0.92], [0.17, 0.92], [0.05, 0.88]], 14, { far: 7 }); if (k.hi) k.bar('brass', [0, 0.9, 0.12], [0, 1.0, 0.04], 0.012, 6); };

/** The plain ones: a basin; perhaps a stone with a pipe, a wall behind it, a stone in its middle, a drum with plants. */
const plain = (B) => (k) => {
  const [S] = B.look ?? ['fGrey'], round = B.ring.length > 9; basin(k, S, B.ring, B.top, B.w, { round, back: 0.03, lip: Math.min(0.1, B.top * 0.3), deep: B.top - B.water + 0.12 });
  for (const [u, v, w, d, h] of B.posts ?? []) loft(k, S, box4(u, v, w, d), k.hi ? [[0.03, -0.3], [0.03, 0.12], [0, 0.16], [0, h - 0.13], [0.03, h - 0.11], [0.03, h - 0.02], [-Math.min(w, d) / 2, h + 0.05]] : [[0, -0.3], [0, h - 0.02], [-Math.min(w, d) / 2, h + 0.05]]);
  if (B.wall) { const { line, w, y } = B.wall, R = [...line, ...line.map(([u, v]) => [u, v + w]).reverse()]; loft(k, 'fRubA', R, [[0, -0.4], [0, y - 0.1]]); loft(k, S, R, [[0.03, y - 0.1], [0.03, y], [-w / 2, y]]); if (k.hi) line.slice(1).forEach((q, i) => { const p = line[i], d = unit([q[0] - p[0], q[1] - p[1]]); layers(k, ['fRubA', 'fRubB', 'fRubC'], p, q, 0, y - 0.1, [d[1], -d[0]], { high: 0.19, long: 0.36, seed: i + 70 }); }); }
  if (B.stone) { const [u, v, r, h] = B.stone; rough(k, S, u, 0, v, [[-0.2, r], [h * 0.3, r * 0.92], [h * 0.62, r * 0.7], [h * 0.88, r * 0.5], [h - 0.03, r * 0.26]], 10, 9, { much: 0.1 }); }
  (B.rocks ?? []).forEach(([u, v, r, h, e], i) => {      // layers of broken stone, each set back or out a little
    const M = ['fRubA', 'fRubC', 'fRubB'], n = k.hi ? Math.max(3, Math.round(h / 0.34)) : 0; if (!n) { rough(k, 'fRubA', u, 0, v, [[-0.1, r * 1.05], [h * 0.72, r * 0.95], [h - 0.02, r * 0.4]], 9, 21 + i, { e, much: 0 }); return; }
    for (let j = 0; j < n; j++) { const y0 = j ? (h * j) / n - 0.05 : -0.3, y1 = (h * (j + 1)) / n - 0.02, f = (y) => (y < h * 0.55 ? 1 : 1 - 0.62 * ((y / h - 0.55) / 0.45) ** 1.6) * (0.93 + 0.14 * rnd(j, i + 60)), du = 0.07 * r * (rnd(j, i + 61) - 0.5) * 2; rough(k, M[(i + j * 2) % 3], u + du, 0, v, [[y0, r * f(y1) * 0.97], [y1 - 0.06, r * f(y1)], [y1, r * f(y1) * 0.86]], 8, 21 + i * 9 + j, { e, much: 0.13 }); }
  });
  if (B.drum) { const [u, v, r, h] = B.drum; turned(k, 'fRubA', [[r - 0.03, -0.4], [r - 0.03, h - 0.12]], 32, { u, v, far: 14 }); turned(k, S, [[r + 0.02, h - 0.12], [r + 0.02, h], [r - 0.35, h], [r - 0.35, h - 0.1]], 32, { u, v, far: 14 }); turned(k, 'fLeafD', [[r - 0.3, h - 0.06], [r - 0.7, h + 0.36, 1], [r - 1.5, h + 0.5, 1], [0, h + 0.55]], 14, { u, v, far: 7 }); bloom(k, ['leaf', 'leaf2', 'fHedge'], 110, (i) => { const t = rnd(i) * TAU, q = Math.sqrt(rnd(i, 2)) * (r - 0.4); return [u + q * Math.sin(t), h + 0.55 - 0.6 * (q / r) ** 4, v - q * Math.cos(t), Math.sin(t) * 0.5, 1, -Math.cos(t) * 0.5]; }, 0.36); }
  for (const [u, v, y, deg, len] of B.pipes ?? []) pipe(k, u, v, y, deg, len, B.water, { r: 0.02, rose: 0.05, throws: 0.09 });
};
/** A groove that winds down a strip of stone: the top in two halves, the sides of the groove, the sides of the strip. */
const rillAt = ({ base, long, along }) => (s) => { let i = 1; while (i < along.length - 1 && along[i][0] < s) i++; const [[a, p], [b, q]] = [along[i - 1], along[i]]; return [s - long / 2, p + ((q - p) * (s - a)) / (b - a) - base]; };
const rill = (R) => (k) => {
  const { base, long, along, edge: [e0, e1], wind: [a, q, w], foot } = R, at = rillAt(R), P = [], N = [], G = [], H = [], up = [0, 1, 0], S = along.map(([s]) => s), p3 = (s, v, d = 0) => { const [u, y] = at(s); return [u, y + d, v]; };
  const n = Math.round(long / q), cut = k.hi ? Array.from({ length: n + 1 }, (_, i) => [i * q, i % 2 ? a : -a]) : [], C = k.hi ? [[S[0], -a], ...cut, [S[S.length - 1], cut[n][1]]] : S.map((s) => [s, 0]);
  for (let i = 0; i + 1 < C.length; i++) {
    const [[s, c], [t, d]] = [C[i], C[i + 1]]; if (t - s < 1e-6) continue;
    quad(P, N, p3(s, e0), p3(t, e0), p3(t, d - w), p3(s, c - w), up); quad(P, N, p3(s, c + w), p3(t, d + w), p3(t, e1), p3(s, e1), up);
    if (k.hi && (!i || i === C.length - 2)) { quad(P, N, p3(s, c - w), p3(t, d - w), p3(t, d + w), p3(s, c + w), up); continue; }
    if (k.hi) for (const g of [-1, 1]) { const m = unit([(c - d) * g, (t - s) * g]); quad(G, H, p3(s, c + g * w), p3(t, d + g * w), p3(t, d + g * w, -0.07), p3(s, c + g * w, -0.07), [-m[0], 0, -m[1]]); }
  }
  for (let i = 0; i + 1 < S.length; i++) for (const [e, m] of [[e0, -1], [e1, 1]]) quad(P, N, p3(S[i], e), p3(S[i + 1], e), p3(S[i + 1], e, -0.35), p3(S[i], e, -0.35), [0, 0, m]);
  for (const [s, m] of [[S[0], -1], [S[S.length - 1], 1]]) quad(P, N, p3(s, e0), p3(s, e1), p3(s, e1, -0.35), p3(s, e0, -0.35), [m, 0, 0]);
  put(k, 'fPale', P, N); put(k, 'fSandD', G, H);
  for (const [s0, v0, s1, v1, y] of foot) k.box('fPale', s1 - s0, 0.5, v1 - v0, (s0 + s1) / 2 - long / 2, y - base - 0.25, (v0 + v1) / 2);
};
/** Its water, a finger under the edge: a plain strip, the stone lies over what shows no groove. */
const rillWater = (R) => (k) => { const at = rillAt(R), [a, , w] = R.wind, b = k.hi ? a + w + 0.012 : w + 0.02, S = [0.02, ...R.along.map(([s]) => s).filter((s) => s > 0.1 && s < R.long - 0.3), R.long - 0.04], P = [], N = [], p3 = (s, v) => { const [u, y] = at(s); return [u, y - 0.03, v]; }; for (let i = 0; i + 1 < S.length; i++) quad(P, N, p3(S[i], -b), p3(S[i + 1], -b), p3(S[i + 1], b), p3(S[i], b), [0, 1, 0]); put(k, 'fFloorBrown', P, N); };
FOUNTAIN_MATERIALS.fBallG = ['#5c5b53', 0.12, 0]; FOUNTAIN_MATERIALS.fTap = ['#3c4042', 0.42, 0.6];

export const FOUNTAIN_MODELS = {
  stJeanColumn, bonnardUrn, louveDiscs, bourgPool, churchTub, neuveBasket, rochLion, monkeys, kiosqueShells, academieHorses, belvedereOctagon, villaBowls, casinoDish, barreTrough, milanPool, whiteShell, whiteSlabs, montbenonExedra, gardenFunnel, boulderBasin, roughBlock, roundPost, rollingBall, nicheBowl, gardenFigure,
  drinkTap, tapPost, ...Object.fromEntries(Object.entries(F.RILLS).map(([name, R]) => [name, rill(R)])), ...Object.fromEntries(Object.entries(F.BASINS).map(([name, B]) => [name, plain(B)])),
};

// ------------------------------------------------------------------ the water in them: level faces, their edges in the stone; the colour is the floor's
/** Every k-th corner of a round ring, as far out as the arcs between them are deep: 40 triangles are enough for a lake. */
const few = (ring, n) => { if (ring.length <= n) return ring; const s = ring.length / n; return Array.from({ length: n }, (_, i) => ring[Math.floor(i * s)]); };
const level = (mat, y, ring) => (k) => face(k, mat, ring, y), into = (ring, w) => inset(ring, w * 0.6);
const WATER = {
  stJeanColumn: level('fFloorDark', F.SAINT_JEAN.water, into(F.SAINT_JEAN.ring, F.SAINT_JEAN.w)), bonnardUrn: level('fFloorDark', F.BONNARD.water, into(F.BONNARD.ring, F.BONNARD.w)), bourgPool: level('fFloorBrown', F.BOURG.water, inset(F.BOURG.ring, 0.3)),
  churchTub: level('fFloorDark', F.CHURCH.water, into(F.CHURCH.ring, F.CHURCH.w)), neuveBasket: level('fFloorPale', F.NEUVE.water, into(F.NEUVE.ring, F.NEUVE.w)), rochLion: level('fFloorDark', F.ROCH.water, into(F.ROCH.ring, F.ROCH.w)), kiosqueShells: level('fFloorPale', F.KIOSQUE.water, into(F.KIOSQUE.ring, F.KIOSQUE.w)),
  academieHorses: (k) => { face(k, 'fFloorDark', inset(bow(F.ACADEMIE.tub.a, F.ACADEMIE.tub.b, F.ACADEMIE.wall[1] + 0.05, 14), 0.06), F.ACADEMIE.tub.y - 0.035); face(k, 'fFloorPale', inset(F.ACADEMIE.basin, 0.08), F.ACADEMIE.low - 0.06); },
  belvedereOctagon: (k) => { face(k, 'fFloorGreen', into(F.BELVEDERE.ring, F.BELVEDERE.w), F.BELVEDERE.water); const [u, v, r, h] = F.BELVEDERE.side; face(k, 'fFloorDark', ngon(10, r - 0.05, 0, u, v), h - 0.1); },
  villaBowls: (k) => { face(k, 'fFloorBrown', into(F.VILLA.ring, F.VILLA.w), F.VILLA.water); face(k, 'fCast', ngon(16, F.VILLA.bowls[0][0] - 0.16), 1.44); }, casinoDish: level('fFloorMint', F.CASINO.water, ngon(24, F.CASINO.r - F.CASINO.w * 0.6)), barreTrough: (k) => { face(k, 'fFloorDark', into(F.BARRE.long, F.BARRE.w), F.BARRE.water[0]); face(k, 'fFloorDark', into(F.BARRE.front, F.BARRE.w), F.BARRE.water[1]); },
  milanPool: (k) => {
    const { r, w, low, high, from, to, inner, thick } = F.MILAN, R = r - w * 0.55, m = 9, A = milanArc(R, m), B = milanArc(inner + thick * 0.5, m), P = [], N = [], up = [0, 1, 0], at = ([x, z], y) => [x, y, z];      // the deep part a strip, the rest a ring round the middle cut out of the round
    for (let i = 0; i < m; i++) quad(P, N, at(A[i], high[1]), at(A[i + 1], high[1]), at(B[i + 1], high[1]), at(B[i], high[1]), up); put(k, 'fFloorGreen', P, N);
    const n = 15, out = Array.from({ length: n + 1 }, (_, i) => { const a = (to + ((360 + from - to) * i) / n) * DEG; return [R * Math.sin(a), -R * Math.cos(a)]; }); face(k, 'fFloorGreen', [...out, ...few(milanArc(inner + thick * 0.4, 5), 6)], low[1]);
  },
  whiteShell: level('fFloorGreen', F.SHELL.level, F.shellRing(6)), whiteSlabs: (k) => { face(k, 'fFloorBlue', inset(F.WHITE.tray, 0.1), F.WHITE.tray_[1]); face(k, 'fFloorBlue', inset(F.WHITE.basin, 0.1), F.WHITE.water); },
  montbenonExedra: (k) => { const X = F.EXEDRA, v = X.block[1] + 0.05; face(k, 'fFloorGreen', F.exedraPool(0.12, 14), X.water); face(k, 'fFloorGreen', inset(bow(X.lower[0], X.lower[1], v, 9), 0.12), X.lower[2] - 0.09); face(k, 'fFloorGreen', inset(bow(X.upper[0], X.upper[1], v, 8), 0.12), X.upper[2] - 0.09); },
  gardenFunnel: level('fFloorDark', F.FUNNEL.water, ngon(20, F.FUNNEL.r - F.FUNNEL.w * 0.6)), boulderBasin: level('fFloorDark', 0.55, ngon(8, 1).map(([u, v]) => [u * 0.63, v * 0.37])), roughBlock: level('fFloorDark', 0.72, inset(rect(-0.25, -0.75, 0.35, -0.44), 0.04)), roundPost: level('fFloorDark', 0.57, ngon(9, 0.19, 0, 0, -0.27)),
  nicheBowl: level('fFloorDark', 0.565, ngon(14, 0.55).map(([u, v]) => [u, v * 0.75 - 0.33])), gardenFigure: level('fFloorBlue', 0.1, inset(ngon(5, 1.2), 0.08)), ...Object.fromEntries(Object.entries(F.RILLS).map(([name, R]) => [name, rillWater(R)])), ...Object.fromEntries(Object.entries(F.BASINS).map(([name, B]) => [name, level(B.look?.[1] ?? 'fFloorDark', B.water, into(few(B.ring, 24), B.w))])),
};
/** The pieces of water by name, and which one belongs to which fountain. */
export const FOUNTAIN_WATER = Object.fromEntries(Object.entries(WATER).map(([name, f]) => [`${name}Water`, f])), FOUNTAIN_POOLS = Object.fromEntries(Object.keys(WATER).map((name) => [name, [`${name}Water`]]));

/** Froth that stands or falls in them: where in the model [x, y, z], how high, how wide (water/pool.js, jetMesh). */
export const FOUNTAIN_JETS = {
  villaBowls: [{ at: [0, 2.24, 0], h: 0.85, w: 0.2, ring: 2.15 }],
  casinoDish: Array.from({ length: F.CASINO.arcs }, (_, i) => { const t = ((i + 0.5) * TAU) / F.CASINO.arcs; return { at: [F.CASINO.land * Math.sin(t), F.CASINO.water, -F.CASINO.land * Math.cos(t)], h: 0.14, w: 0.16 }; }),
  milanPool: F.MILAN.jets.map(([u, v]) => ({ at: [u, F.MILAN.high[1], v], h: 1.15, w: 0.62 })),
};
