// Models of what stands in parks and squares (sizes: parks.js). Same conventions as geometry.js: facing -z, origin on the
// ground, k = kit(hi). Sculptures are free, faceless likenesses of the real shape and size, not copies.
import * as THREE from 'three';
import { QUAY_MODELS, QUAY_MATERIALS } from './quay-models.js';
import { BLOCKS, CLOCK } from './countdown.js';

/** Materials added to geometry.js M: [hex, roughness, metalness, layer, emissive] */
export const PARK_MATERIALS = {
  ...QUAY_MATERIALS,
  patina: ['#5f7d70', 0.6, 0.35], bronzeD: ['#3f3a30', 0.42, 0.6], ironD: ['#26282a', 0.5, 0.5], croco: ['#2b5a47', 0.38, 0.1],
  steelB: ['#b9bfc2', 0.28, 0.9], marble: ['#cfc8b8', 0.7, 0, 2], sandstone: ['#a89c84', 0.85, 0, 2], jura: ['#dcc698', 0.82, 0], juraD: ['#d3b480', 0.82, 0], larch: ['#fff0d2', 0.7, 0, 1], paleWood: ['#d6c8b0', 0.78, 0],
  pRed: ['#b5302a', 0.45, 0], pYellow: ['#e3b326', 0.45, 0], pBlue: ['#2f6da8', 0.45, 0], pGreen: ['#4c8a4a', 0.45, 0], pPink: ['#c9698f', 0.45, 0],
  chessL: ['#bdbab2', 0.85, 0], chessD: ['#4b4c4d', 0.85, 0], pieceW: ['#e9e6dc', 0.4, 0], pieceB: ['#1f2022', 0.4, 0],
  tableG: ['#4d6f66', 0.6, 0], sand: ['#c9b48a', 0.95, 0], chips: ['#4d3829', 0.98, 0], rope: ['#8c2f2a', 0.8, 0], lawnF: ['#5d7a35', 0.95, 0],
  petalR: ['#b23a3f', 0.85, 0], petalY: ['#d9b43c', 0.85, 0], petalW: ['#e8e4da', 0.85, 0],
};
const V = (a) => new THREE.Vector3(...a);
const TAU = Math.PI * 2;

/** a tapered limb from a to b */
function limb(k, mat, a, b, ra, rb, n = 8) {
  const d = V(b).sub(V(a)), len = d.length();
  const g = new THREE.CylinderGeometry(rb, ra, len, k.hi ? n : 4, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  k.add(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), mat);
}
/** an ellipsoid with half axes [x, y, z], turned about x (rx) and z (rz); a head or a hip needs fewer sides than a boulder */
function blob(k, mat, c, r, { rx = 0, rz = 0, n = Math.max(...r) > 0.3 ? 12 : 10 } = {}) {
  const s = k.hi ? n : 5;
  k.add(new THREE.SphereGeometry(1, s, Math.max(4, s >> 1)).scale(...r).rotateX(rx).rotateZ(rz).translate(...c), mat);
}
/**
 * A figure 1.8 m tall at size 1. Hands and feet are points [x, y, z] in its own metres (its right hand is +x), hip and
 * chest move the trunk; robe: 0..1 how much of the legs a coat or dress covers.
 */
function person(k, mat, { at = [0, 0, 0], size = 1, hip = [0, 0.94, 0], chest = [0, 1.34, 0], head = null, hr = [0.3, 0.85, -0.05], hl = [-0.3, 0.85, -0.05],
  fr = [0.11, 0.06, 0], fl = [-0.11, 0.06, 0], kr = null, kl = null, er = null, el = null, robe = 0, hat = 0, fat = 1 } = {}) {
  const P = (p) => [at[0] + p[0] * size, at[1] + p[1] * size, at[2] + p[2] * size], R = (r) => r * size * fat;
  const mid = (a, b, out) => [(a[0] + b[0]) / 2 + out[0], (a[1] + b[1]) / 2 + out[1], (a[2] + b[2]) / 2 + out[2]];
  const d = [chest[0] - hip[0], chest[1] - hip[1], chest[2] - hip[2]], L = Math.hypot(...d);
  const up = d.map((v) => v / L);
  const neck = [chest[0] + up[0] * 0.18, chest[1] + up[1] * 0.18, chest[2] + up[2] * 0.18];
  const h = head ?? [neck[0] + up[0] * 0.16, neck[1] + up[1] * 0.16, neck[2] + up[2] * 0.16 - 0.03];
  blob(k, mat, P(hip), [R(0.17), R(0.15), R(0.13)]);
  limb(k, mat, P(hip), P(chest), R(0.15), R(0.17), 10);
  blob(k, mat, P(chest), [R(0.2), R(0.18), R(0.14)]);
  limb(k, mat, P(neck), P(h), R(0.06), R(0.055), 6);
  blob(k, mat, P(h), [R(0.085), R(0.12), R(0.1)]);
  if (hat) { const q = P(h); k.cyl(mat, R(0.09), R(0.1), 0.1 * size, q[0], q[1] + 0.11 * size, q[2], 12); }
  for (const [hand, elbow, s] of [[hr, er, 1], [hl, el, -1]]) {
    const sh = [chest[0] + s * 0.2, chest[1] + 0.09, chest[2]], e = elbow ?? mid(sh, hand, [s * 0.06, -0.02, 0.05]);
    limb(k, mat, P(sh), P(e), R(0.06), R(0.047)); limb(k, mat, P(e), P(hand), R(0.047), R(0.034), 6); blob(k, mat, P(hand), [R(0.05), R(0.05), R(0.05)], { n: 6 });
  }
  if (robe < 1) for (const [foot, knee, s] of [[fr, kr, 1], [fl, kl, -1]]) {
    const hp = [hip[0] + s * 0.09, hip[1] - 0.04, hip[2]], q = knee ?? mid(hp, foot, [0, 0.02, -0.05]);
    limb(k, mat, P(hp), P(q), R(0.092), R(0.062)); limb(k, mat, P(q), P(foot), R(0.06), R(0.04)); blob(k, mat, P([foot[0], foot[1] - 0.02, foot[2] - 0.06]), [R(0.05), R(0.04), R(0.12)], { n: 6 });
  }
  if (robe) limb(k, mat, P([hip[0], hip[1] * (1 - robe) + 0.01, hip[2]]), P([hip[0], hip[1] + 0.12, hip[2]]), R(0.27), R(0.16), 14);
}
/** A horse 1.6 m at the withers, 2.4 m long; feet: four points, rear: how far it rises on its hind legs (rad) */
function horse(k, mat, { at = [0, 0, 0], feet, tilt = 0, size = 1 }) {
  const c = Math.cos(tilt), s = Math.sin(tilt);
  const T = ([x, y, z]) => { const yy = y - 1.2, r = [x, 1.2 + yy * c - z * s, yy * s + z * c]; return r.map((v, i) => at[i] + v * size); };
  const F = (p) => p.map((v, i) => at[i] + v * size);
  blob(k, mat, T([0, 1.25, 0.05]), [0.29 * size, 0.33 * size, 0.78 * size], { rx: tilt, n: 16 });
  blob(k, mat, T([0, 1.3, 0.55]), [0.3 * size, 0.33 * size, 0.38 * size], { rx: tilt });
  limb(k, mat, T([0, 1.38, -0.55]), T([0, 1.98, -1.02]), 0.25 * size, 0.13 * size, 10);
  limb(k, mat, T([0, 2.05, -0.98]), T([0, 1.78, -1.5]), 0.14 * size, 0.07 * size, 8);
  for (const x of [-0.06, 0.06]) limb(k, mat, T([x, 2.1, -0.98]), T([x, 2.25, -0.98]), 0.035 * size, 0.008 * size, 5);
  limb(k, mat, T([0, 1.45, 0.85]), T([0, 1.1, 1.2]), 0.07 * size, 0.09 * size); limb(k, mat, T([0, 1.1, 1.2]), T([0, 0.6, 1.25]), 0.09 * size, 0.02 * size);
  const top = [[0.15, 1.05, -0.5], [-0.15, 1.05, -0.5], [0.16, 1.1, 0.6], [-0.16, 1.1, 0.6]];
  feet.forEach((f, i) => {
    const a = T(top[i]), b = F(f), hind = i > 1, knee = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + (hind ? 0.12 : -0.06) * size];
    limb(k, mat, a, knee, 0.13 * size, 0.06 * size); limb(k, mat, knee, b, 0.055 * size, 0.045 * size); limb(k, mat, b, [b[0], b[1] - 0.07 * size, b[2] - 0.02], 0.055 * size, 0.07 * size, 6);
  });
}
const block = (k, mat, w, h, d, y0 = 0, x = 0, z = 0, r = 0.02) => k.box(mat, w, h, d, x, y0 + h / 2, z, { r });
/** foundation: runs on below the ground, so a plinth on a slope has no gap */
const foot = (k, mat, w, d, h = 0.1) => k.box(mat, w, h + 0.5, d, 0, (h - 0.5) / 2, 0);

// ------------------------------------------------------------------ games and seats
function chessBoard(k) {
  const n = 8, q = 3.15 / n;
  if (k.hi) k.box('chessL', 3.15, 0.03, 3.15, 0, -0.003, 0); else k.add(new THREE.PlaneGeometry(3.15, 3.15).rotateX(-Math.PI / 2).translate(0, 0.012, 0), 'chessL');
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if ((i + j) % 2) k.add(new THREE.PlaneGeometry(q, q).rotateX(-Math.PI / 2).translate((i - 3.5) * q, 0.0165, (j - 3.5) * q), 'chessD');
}
const PIECE = { // [radius, y] outlines, metres
  P: [[0.13, 0], [0.13, 0.05], [0.07, 0.1], [0.05, 0.24], [0.09, 0.26], [0.04, 0.28], [0.08, 0.34], [0.07, 0.4], [0.001, 0.43]],
  R: [[0.14, 0], [0.14, 0.06], [0.09, 0.12], [0.08, 0.32], [0.12, 0.36], [0.12, 0.45], [0.001, 0.45]],
  B: [[0.14, 0], [0.14, 0.06], [0.07, 0.14], [0.05, 0.36], [0.1, 0.38], [0.04, 0.41], [0.08, 0.48], [0.05, 0.56], [0.001, 0.6]],
  Q: [[0.15, 0], [0.15, 0.06], [0.08, 0.15], [0.055, 0.44], [0.11, 0.46], [0.05, 0.49], [0.11, 0.62], [0.07, 0.64], [0.001, 0.68]],
  K: [[0.15, 0], [0.15, 0.06], [0.08, 0.15], [0.06, 0.48], [0.12, 0.5], [0.05, 0.53], [0.1, 0.66], [0.001, 0.68]],
};
function chessSet(k) { // a game under way, taken pieces beside the board
  const q = 3.15 / 8, GAME = ['r..qk..r', 'pp...ppp', '..n.pn..', '..bp....', '...P.B..', '..N.PN..', 'PP..BPPP', 'R..Q.RK.'];
  const put = (c, x, z) => {
    const mat = c === c.toUpperCase() ? 'pieceW' : 'pieceB', t = c.toUpperCase();
    if (!k.hi) { k.cyl(mat, 0.05, 0.12, t === 'P' ? 0.42 : 0.6, x, (t === 'P' ? 0.42 : 0.6) / 2, z, 16); return; }
    const outline = PIECE[t === 'N' ? 'R' : t].map(([r, y]) => [r, t === 'N' ? y * 0.45 : y]);
    k.add(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 10).translate(x, 0.015, z), mat);
    if (t === 'N') { const s = mat === 'pieceW' ? 1 : -1; limb(k, mat, [x, 0.15, z + 0.03 * s], [x, 0.44, z], 0.09, 0.06, 6); limb(k, mat, [x, 0.45, z + 0.03 * s], [x, 0.36, z - 0.15 * s], 0.065, 0.035, 6); }
    if (t === 'K') { k.box(mat, 0.03, 0.12, 0.03, x, 0.74, z); k.box(mat, 0.09, 0.03, 0.03, x, 0.75, z); }
  };
  GAME.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') put(c, (i - 3.5) * q, (j - 3.5) * q); }));
  ['p', 'b', 'P', 'N'].forEach((c, i) => put(c, -1.9, -1 + i * 0.5));
}
function pingPong(k) { // the concrete table of the town's playgrounds
  k.box('tableG', 2.74, 0.06, 1.525, 0, 0.73, 0, { r: 0.02 });
  for (const z of [-0.752, 0, 0.752]) k.box('white', 2.74, 0.004, z ? 0.02 : 0.008, 0, 0.7605, z);
  for (const x of [-1.36, 1.36]) k.box('white', 0.02, 0.004, 1.525, x, 0.7605, 0);
  for (const x of [-0.8, 0.8]) k.box('concrete', 0.16, 1.0, 1.1, x, 0.2, 0, { r: 0.03 });
  k.box('galv', 0.012, 0.15, 1.75, 0, 0.835, 0);
}
function picnicTable(k) {
  for (let i = 0; i < 5; i++) k.box('larch', 1.9, 0.04, 0.135, 0, 0.74, -0.29 + i * 0.145, { r: 0.01 });
  for (const s of [-1, 1]) for (const o of [0, 0.145]) k.box('larch', 1.9, 0.04, 0.135, 0, 0.45, s * (0.6 + o), { r: 0.01 });
  for (const x of [-0.68, 0.68]) {
    k.box('larch', 0.05, 0.09, 1.5, x, 0.385, 0); k.box('larch', 0.05, 0.08, 0.7, x, 0.68, 0);
    for (const s of [-1, 1]) k.bar('larch', [x, -0.15, s * 0.62], [x, 0.7, s * 0.22], 0.045, 4);
  }
}
function boulesFrame(k) {
  if (!k.hi) { for (const z of [-1.66, 1.66]) k.add(new THREE.PlaneGeometry(10.3, 0.13).rotateX(-Math.PI / 2).translate(0, 0.12, z), 'larch'); return; }
  for (const z of [-1.66, 1.66]) k.box('larch', 10.3, 0.3, 0.13, 0, -0.03, z);
  for (const x of [-5.08, 5.08]) k.box('larch', 0.13, 0.3, 3.2, x, -0.03, 0);
}
/** Terrace over the Route Hélène-Monastier (laser of 2025, photo of 2023): round wooden seats, and among them tubs of the same wood with a ring to sit on,
 *  out of which a funnel of thin rods opens, 5 m across and 3 m high, with climbing plants all over it. */
function roundSeat(k) {
  k.lathe('post', [[0.66, -0.35], [0.66, 0.08]], 32);
  k.lathe('paleWood', [[0.7, 0.06], [0.75, 0.1], [0.75, 0.55], [0.73, 0.58], [0.001, 0.58]], 36);
}
const FUNNEL = [[0.2, 0.42], [0.24, 1.0], [0.42, 1.65], [0.78, 2.2], [1.25, 2.6], [1.8, 2.87], [2.35, 3.05], [2.62, 3.1]];      // [radius, height] of the laser's points
const onFunnel = (t) => { const u = Math.min(0.9999, Math.max(0, t)) * (FUNNEL.length - 1), i = Math.floor(u), f = u - i; return [0, 1].map((c) => FUNNEL[i][c] + (FUNNEL[i + 1][c] - FUNNEL[i][c]) * f); };
function corolla(k) {
  k.lathe('post', [[0.8, -0.35], [0.8, 0.08]], 32);
  k.lathe('paleWood', [[0.85, 0.06], [0.9, 0.1], [0.9, 0.55], [0.88, 0.58], [0.45, 0.58], [0.43, 0.55], [0.43, 0.4]], 40);
  k.disc('soil', 0.44, 0.5);
  // rods that wind up to the left and to the right and meet in points at the rim
  const N = k.hi ? 16 : 8, S = k.hi ? 9 : 4;
  for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
    const at = (t) => { const [r, y] = onFunnel(t), a = (i / N) * TAU + s * t * t * 1.18; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    if (k.hi) k.tube('petalW', Array.from({ length: S + 1 }, (_, j) => at(j / S)), 0.015, 7, 3); else for (let j = 1; j < S; j++) k.bar('petalW', at(j / S), at((j + 1) / S), 0.03, 4);
  }
  // leaves on both faces of it, thick over the tub, thinner towards the rim
  const n = k.hi ? 900 : 300, size = k.hi ? 0.136 : 0.22, pos = [], other = [];
  let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < n; i++) {
    const t = 0.16 + 0.84 * Math.pow(rnd(), 0.58), [r, y] = onFunnel(t), a = rnd() * TAU, w = 0.6 + rnd() * 0.7;
    if (Math.sin(a * 3 + 1) + Math.sin(a * 5) * 0.6 > 2.4 - 1.5 * t && rnd() < 0.75) continue;       // (here and there one sees the rods)
    const c = new THREE.Vector3(Math.cos(a) * r, y + (rnd() - 0.4) * 0.34, Math.sin(a) * r), e = new THREE.Euler(rnd() * 1.5 - 0.75, rnd() * TAU, rnd() * 1.5 - 0.75);
    const P = [[0, 0, -1.25], [0.62, 0.12, -0.1], [0, 0, 1.1], [-0.62, 0.12, -0.1]].map((p) => new THREE.Vector3(...p).multiplyScalar(size * w).applyEuler(e).add(c));
    const to = i % 3 ? pos : other;
    for (const j of [0, 2, 1, 0, 3, 2, 0, 1, 2, 0, 2, 3]) to.push(P[j].x, P[j].y, P[j].z);
  }
  for (const [p, mat] of [[pos, 'leaf'], [other, 'leaf2']]) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); g.computeVertexNormals(); k.add(g, mat); }
}
function seatWall(k) { if (k.hi) k.box('concrete', 2.405, 0.4, 0.5, 0, 0.06, 0); k.box('concrete', 2.41, k.hi ? 0.2 : 0.6, 0.6, 0, k.hi ? 0.36 : 0.16, 0); }

// ------------------------------------------------------------------ playgrounds
function frame(k, w, h, d, mat) {
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) k.bar(mat, [x * 1.03, -0.2, z], [x * 0.97, h, 0], 0.045, 8);
  k.bar('galv', [-w / 2, h, 0], [w / 2, h, 0], 0.05, 10);
}
function swing(k) {
  frame(k, 3.4, 2.35, 1.5, 'larch');
  for (const c of [-0.75, 0.75]) {
    for (const s of [-0.22, 0.22]) k.bar('galv', [c + s, 2.33, 0], [c + s, 0.47, 0.02], 0.008, 4);
    k.box('black', 0.46, 0.04, 0.18, c, 0.46, 0.02, { r: 0.015 });
  }
}
function nestSwing(k) {
  frame(k, 3, 2.45, 1.7, 'galv');
  k.add(new THREE.TorusGeometry(0.55, 0.045, k.hi ? 6 : 3, k.hi ? 24 : 8).rotateX(Math.PI / 2).translate(0, 0.52, 0), 'pBlue');
  for (let i = 0; i < 5; i++) for (const r of [0, 1]) { const o = -0.4 + i * 0.2, l = Math.sqrt(0.3 - o * o); k.bar('ironD', r ? [o, 0.5, -l] : [-l, 0.5, o], r ? [o, 0.5, l] : [l, 0.5, o], 0.012, 4); }
  for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) k.bar('galv', [x, 0.52, z], [x * 1.6, 2.42, 0], 0.008, 4);
}
/** a steel chute from (x0, y0) down to (x1, y1) along x */
function chute(k, x0, y0, x1, y1, z = 0, w = 0.5) {
  const P = [[x0, y0], [x0 + 0.12 * (x1 - x0), y0 - 0.02], [x0 + 0.82 * (x1 - x0), y1 + 0.06], [x1, y1]];
  for (let i = 0; i < 3; i++) {
    const [a, b] = [P[i], P[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), rz = Math.atan2(b[1] - a[1], b[0] - a[0]), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
    k.box('steelB', L + 0.02, 0.025, w, cx, cy, z, { rz });
    for (const s of k.hi ? [-1, 1] : [1]) k.box('steelB', L + 0.02, 0.17, 0.03, cx, cy + 0.075, z + (s * w) / 2, { rz });
  }
}
function playTower(k) {
  const y = 1.35;
  for (const x of [-2.15, -0.45]) for (const z of [-0.8, 0.8]) k.bar('larch', [x, -0.25, z], [x, 2.65, z], 0.06, 8);
  k.box('larch', 1.75, 0.08, 1.65, -1.3, y, 0);
  for (const s of [-1, 1]) k.box(s < 0 ? 'pGreen' : 'pRed', 1.95, 0.05, 1.12, -1.3, 2.97, s * 0.47, { rx: s * 0.62 });
  for (const s of [-1, 1]) k.box('larch', 1.62, 0.55, 0.04, -1.3, y + 0.4, s * 0.8);
  k.box('pYellow', 0.04, 0.5, 0.5, -0.45, y + 0.4, -0.55); k.box('pYellow', 0.04, 0.5, 0.5, -0.45, y + 0.4, 0.55);
  chute(k, -0.42, y + 0.05, 2.45, 0.28);
  for (const z of [-0.3, 0.3]) k.bar('larch', [-2.55, -0.1, z], [-2.15, y + 0.5, z], 0.035, 6);
  for (let i = 1; i < 5; i++) k.bar('galv', [-2.55 + i * 0.075, i * 0.28, -0.3], [-2.55 + i * 0.075, i * 0.28, 0.3], 0.02, 6);
}
function climbNet(k) { // rope pyramid on a mast
  k.cyl('galv', 0.06, 0.08, 4.2, 0, 1.9, 0, 12);
  const top = 3.9, R = 3.2, ring = (t) => Array.from({ length: 4 }, (_, i) => { const a = (i / 4) * TAU + Math.PI / 4; return [Math.cos(a) * R * (1 - t), 0.12 + top * t, Math.sin(a) * R * (1 - t)]; });
  for (const c of ring(0)) { k.bar('rope', c, [0, top + 0.1, 0], 0.016, 5); k.cyl('concrete', 0.14, 0.14, 0.3, c[0], 0, c[2], 8); }
  for (let j = 0; j < (k.hi ? 8 : 4); j++) { const q = ring(j / (k.hi ? 9 : 4)); q.forEach((a, i) => k.bar('rope', a, q[(i + 1) % 4], 0.012, 4)); }
  if (k.hi) for (let i = 0; i < 4; i++) for (const f of [0.25, 0.5, 0.75]) { const q = ring(0), a = q[i], b = q[(i + 1) % 4]; k.bar('rope', [a[0] + (b[0] - a[0]) * f, 0.12, a[2] + (b[2] - a[2]) * f], [0, top, 0], 0.01, 4); }
}
function slide(k) {
  chute(k, -1.05, 1.65, 1.85, 0.25);
  k.box('larch', 0.75, 0.06, 0.7, -1.4, 1.62, 0);
  for (const x of [-1.72, -1.08]) for (const z of [-0.33, 0.33]) k.bar('galv', [x, -0.2, z], [x, 2.5, z], 0.028, 8);
  for (const z of [-0.33, 0.33]) k.bar('galv', [-1.72, 2.5, z], [-1.08, 2.5, z], 0.028, 8);
  for (let i = 1; i < 6; i++) k.bar('galv', [-1.75, i * 0.27, -0.33], [-1.75, i * 0.27, 0.33], 0.02, 6);
}
function springRider(k) {
  if (k.hi) { const P = []; for (let i = 0; i <= 40; i++) P.push([Math.cos(i * 0.75) * 0.09, i * 0.0085, Math.sin(i * 0.75) * 0.09]); k.tube('ironD', P, 0.014, 80, 5); } else k.cyl('ironD', 0.1, 0.1, 0.34, 0, 0.17, 0);
  k.box('pYellow', 0.62, 0.24, 0.05, 0, 0.5, 0, { r: 0.02 });
  blob(k, 'pYellow', [0.36, 0.7, 0], [0.16, 0.13, 0.03]); k.box('pRed', 0.34, 0.03, 0.24, -0.08, 0.63, 0, { r: 0.01 });
  k.bar('galv', [0.18, 0.72, -0.2], [0.18, 0.72, 0.2], 0.014, 6); k.bar('galv', [0.02, 0.4, -0.2], [0.02, 0.4, 0.2], 0.014, 6);
}
function seesaw(k) {
  k.box('larch', 3, 0.09, 0.14, 0, 0.52, 0, { rz: 0.16 }); k.cyl('ironD', 0.1, 0.14, 0.7, 0, 0.16, 0, 12);
  for (const s of [-1, 1]) { k.box('pBlue', 0.34, 0.04, 0.28, s * 1.32, 0.57 + s * 0.21, 0, { rz: 0.16, r: 0.01 }); k.tube('galv', [[s * 1.08, 0.55 + s * 0.17, -0.15], [s * 1.08, 0.83 + s * 0.17, 0], [s * 1.08, 0.55 + s * 0.17, 0.15]], 0.015, 8, 5); }
}
function roundabout(k) {
  k.cyl('pRed', 0.88, 0.88, 0.06, 0, 0.16, 0, 28); k.cyl('galv', 0.05, 0.05, 0.9, 0, 0.35, 0, 10); k.cyl('steelB', 0.22, 0.22, 0.03, 0, 0.8, 0, 20);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU, c = Math.cos(a), s = Math.sin(a); k.tube('galv', [[c * 0.2, 0.2, s * 0.2], [c * 0.25, 0.75, s * 0.25], [c * 0.72, 0.75, s * 0.72], [c * 0.8, 0.2, s * 0.8]], 0.018, 14, 6); }
}
function playHouse(k) {
  for (const x of [-0.85, 0.85]) for (const z of [-0.65, 0.65]) k.bar('larch', [x, -0.2, z], [x, 1.45, z], 0.05, 6);
  k.box('larch', 1.7, 0.06, 1.3, 0, 0.3, 0); k.box('larch', 1.7, 1.1, 0.04, 0, 0.87, 0.65); for (const x of [-0.85, 0.85]) k.box('larch', 0.04, 0.6, 1.3, x, 0.62, 0);
  for (const s of [-1, 1]) k.box('pBlue', 2, 0.05, 1.0, 0, 1.78, s * 0.42, { rx: s * 0.7 });
}
function beams(k) { // poles and beams to balance on
  for (let i = 0; i < 9; i++) { const x = -3.7 + i * 0.92, a = Math.sin(i * 2.3) * 0.7; k.bar('larch', [x - 0.3, 0.25 + (i % 3) * 0.12, -1.2 - a * 0.4], [x + 0.35, 0.4 + ((i + 1) % 3) * 0.12, 1.2 + a * 0.4], 0.075, 8); for (const z of [-0.95, 0.95]) k.bar('larch', [x, -0.25, z], [x, 0.62 + ((i * 5) % 3) * 0.12, z], 0.07, 8); }
}
function sandpit(k) {
  k.box('sand', 2.5, 0.3, 2.5, 0, 0.02, 0); for (const s of [-1, 1]) { k.box('larch', 2.6, 0.5, 0.2, 0, 0.05, s * 1.2, { r: 0.02 }); k.box('larch', 0.2, 0.5, 2.6, s * 1.2, 0.05, 0, { r: 0.02 }); }
}
const hillSlide = (k) => chute(k, -2.25, 1.6, 2.3, 0.25, 0, 0.55);
function maypole(k) {
  k.cyl('galv', 0.07, 0.1, 4.2, 0, 1.9, 0, 12); k.add(new THREE.TorusGeometry(1.25, 0.03, k.hi ? 6 : 3, k.hi ? 32 : 10).rotateX(Math.PI / 2).translate(0, 1, 0), 'ironD');
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.bar('rope', [0, 3.9, 0], [Math.cos(a) * 1.25, 1, Math.sin(a) * 1.25], 0.012, 4); }
}
function parallelBars(k) { for (const z of [-0.28, 0.28]) { k.bar('galv', [-1.1, 1.3, z], [1.1, 1.3, z], 0.024, 8); for (const x of [-0.9, 0.9]) k.bar('galv', [x, -0.2, z], [x, 1.3, z], 0.03, 8); } }
function highBar(k) { for (const x of [-1.15, 0, 1.15]) k.bar('galv', [x, -0.2, 0], [x, 2.35, 0], 0.045, 8); k.bar('galv', [-1.15, 2.25, 0], [0, 2.25, 0], 0.018, 8); k.bar('galv', [0, 1.75, 0], [1.15, 1.75, 0], 0.018, 8); }
function wallBars(k) { for (const x of [-0.58, 0.58]) k.bar('galv', [x, -0.2, 0], [x, 2.4, 0], 0.045, 8); for (let i = 1; i < 12; i++) k.bar('galv', [-0.58, i * 0.2, 0], [0.58, i * 0.2, 0], 0.018, 6); }

// ------------------------------------------------------------------ small things
function infoBoard(k) { // town map: a face on both sides
  for (const x of [-0.58, 0.58]) k.box('anthracite', 0.07, 2.6, 0.1, x, 0.9, 0);
  k.box('anthracite', 1.24, 1.45, 0.09, 0, 1.42, 0, { r: 0.01 });
  for (const s of [-1, 1]) {
    k.box('white', 1.06, 1.24, 0.01, 0, 1.42, s * 0.046);
    k.box('cream', 1.0, 0.9, 0.008, 0, 1.3, s * 0.05); k.box('pBlue', 1.0, 0.18, 0.009, 0, 0.94, s * 0.051); k.box('pRed', 1.0, 0.12, 0.009, 0, 1.92, s * 0.051);
    if (k.hi) { for (let i = 0; i < 7; i++) k.box('white', 0.022, 0.62, 0.005, -0.42 + i * 0.14, 1.4, s * 0.0545, { rz: 0.5 - ((i * 7) % 5) * 0.22 }); for (const [x, y, w] of [[-0.25, 1.5, 0.16], [0.2, 1.6, 0.12], [0.3, 1.25, 0.2]]) k.box('pGreen', w, w * 0.7, 0.004, x, y, s * 0.0545); }
  }
}
function binoculars(k) { k.cyl('galv', 0.06, 0.12, 1.35, 0, 0.55, 0, 14); k.box('steelB', 0.34, 0.2, 0.42, 0, 1.38, 0, { r: 0.06 }); for (const x of [-0.08, 0.08]) { limb(k, 'ironD', [x, 1.38, -0.2], [x, 1.38, -0.3], 0.055, 0.06, 12); limb(k, 'ironD', [x, 1.38, 0.2], [x, 1.38, 0.26], 0.04, 0.03, 12); } }
function bookBooth(k) { // an old telephone booth full of books
  foot(k, 'concrete', 0.95, 0.95, 0.06); for (const x of [-0.44, 0.44]) for (const z of [-0.44, 0.44]) k.box('steel', 0.06, 2.15, 0.06, x, 1.12, z);
  k.box('steel', 0.95, 0.14, 0.95, 0, 2.27, 0, { r: 0.02 }); k.box('steel', 0.9, 0.6, 0.03, 0, 0.35, 0.44);
  const C = ['pRed', 'cream', 'pBlue', 'leafU', 'wine', 'white', 'pYellow'];
  for (let j = 0; j < 5; j++) { k.box('larch', 0.8, 0.025, 0.24, 0, 0.35 + j * 0.36, 0.28); for (let i = 0; i < (k.hi ? 12 : 3); i++) k.box(C[(i * 3 + j) % 7], k.hi ? 0.055 : 0.24, 0.21 + ((i * 5 + j) % 4) * 0.02, 0.17, k.hi ? -0.36 + i * 0.065 : -0.26 + i * 0.26, 0.475 + j * 0.36, 0.28); }
}
function flowerClock(k) { // laid out in the lawn, slightly raised towards the back
  const n = k.hi ? 60 : 16;
  k.cyl('lawnF', 1.95, 2.15, 0.12, 0, 0.03, 0, 40);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; blob(k, i % 2 ? 'petalR' : 'petalY', [Math.cos(a) * 2, 0.1, Math.sin(a) * 2], [k.hi ? 0.14 : 0.4, 0.1, k.hi ? 0.14 : 0.4], { n: 6 }); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; blob(k, 'petalW', [Math.cos(a) * 1.55, 0.12, Math.sin(a) * 1.55], [0.16, 0.08, 0.16], { n: 6 }); }
  k.cyl('white', 0.16, 0.16, 0.1, 0, 0.24, 0, 14); for (const [a, l, w] of [[0.9, 1.7, 0.09], [2.35, 1.15, 0.13]]) k.box('white', w, 0.03, l, Math.sin(a) * l * 0.42, 0.27, -Math.cos(a) * l * 0.42, { ry: -a });
}

// ------------------------------------------------------------------ sculptures
function generalOnHorse(k) {
  foot(k, 'stoneD', 3.9, 1.6, 0.12); block(k, 'marble', 3.6, 1.15, 1.4, 0.1);
  const parts = turned(k, Math.PI / 2); // the horse stands along the long side
  horse(parts, 'patina', { at: [0, 1.25, 0.1], feet: [[0.15, 0.08, -0.62], [-0.15, 0.08, -0.5], [0.16, 0.08, 0.85], [-0.16, 0.08, 0.62]] });
  person(parts, 'patina', { at: [0, 2.06, 0.12], size: 1.2, hip: [0, 0.75, 0], chest: [0, 1.17, 0.02], hr: [0.2, 0.86, -0.32], hl: [-0.36, 0.8, 0.05], fr: [0.36, 0.05, -0.1], fl: [-0.36, 0.05, -0.1], kr: [0.36, 0.5, -0.22], kl: [-0.36, 0.5, -0.22], hat: 1 });
}
/** the same kit, everything turned about the vertical axis */
function turned(k, ry, dx = 0, dy = 0, dz = 0) {
  const add = (g, mat) => k.add(g.rotateY(ry).translate(dx, dy, dz), mat), seg = (n) => (k.hi ? n : 4);
  return { hi: k.hi, add,
    cyl: (mat, a, b, h, x, y, z, n = 12) => add(new THREE.CylinderGeometry(a, b, h, seg(n)).translate(x, y, z), mat),
    box: (mat, w, h, d, x, y, z, { rx = 0, ry: r = 0, rz = 0 } = {}) => add(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(r).rotateZ(rz).translate(x, y, z), mat) };
}
function archerAndSon(k) {
  foot(k, 'stoneD', 3.1, 2.6, 0.25); block(k, 'marble', 2.5, 0.45, 2.1, 0.2); block(k, 'marble', 2.05, 2.0, 1.75, 0.6); block(k, 'marble', 2.4, 0.25, 2.05, 2.55);
  person(k, 'marble', { at: [-0.2, 2.8, 0], size: 1.62, hr: [0.42, 0.95, -0.16], hl: [-0.24, 1.3, -0.18], fr: [0.18, 0.06, -0.14], fl: [-0.14, 0.06, 0.12], robe: 0.45 });
  person(k, 'marble', { at: [0.62, 2.8, -0.3], size: 0.98, hr: [0.2, 0.9, -0.1], hl: [-0.2, 1.35, 0.05], robe: 0.3 });
  k.bar('marble', [-0.75, 2.85, 0.1], [-0.42, 5.7, 0.2], 0.05, 6);
}
function seatedScholar(k) {
  foot(k, 'stoneD', 2.5, 2.3, 0.3); block(k, 'sandstone', 2.0, 0.35, 1.85, 0.28); block(k, 'sandstone', 1.5, 1.35, 1.4, 0.6); block(k, 'sandstone', 1.8, 0.2, 1.7, 1.9);
  block(k, 'marble', 0.85, 0.75, 0.7, 2.1, 0, 0.25); block(k, 'marble', 0.85, 0.85, 0.16, 2.8, 0, 0.55);
  person(k, 'marble', { at: [0, 2.05, 0.05], size: 1.35, hip: [0, 0.66, 0.05], chest: [0, 1.1, 0.02], fr: [0.14, 0.08, -0.42], fl: [-0.12, 0.08, -0.32], kr: [0.14, 0.62, -0.42], kl: [-0.13, 0.62, -0.38], hr: [0.2, 0.75, -0.35], hl: [-0.12, 1.25, -0.2] });
}
function standingStatesman(k) {
  foot(k, 'stoneD', 2.05, 1.9, 0.2); block(k, 'marble', 1.75, 0.35, 1.6, 0.18); block(k, 'marble', 1.3, 1.35, 1.2, 0.5); block(k, 'marble', 1.55, 0.2, 1.45, 1.82);
  person(k, 'patina', { at: [-0.1, 2.0, 0], size: 1.58, robe: 0.62, hr: [0.34, 0.95, -0.12], hl: [-0.24, 0.98, -0.2] });
  block(k, 'patina', 0.4, 1.1, 0.4, 2.0, 0.48, 0.12);
}
function majorMonument(k) { // against the castle wall
  foot(k, 'stoneD', 4.6, 1.7, 0.3); block(k, 'marble', 3.8, 0.4, 1.4, 0.28); block(k, 'marble', 2.6, 5.0, 0.5, 0.6, 0, 0.42); block(k, 'marble', 2.95, 0.3, 0.65, 5.5, 0, 0.4); block(k, 'marble', 1.3, 1.3, 0.9, 0.6, 0, -0.15);
  person(k, 'marble', { at: [0, 1.9, -0.15], size: 1.55, robe: 0.4, hr: [0.36, 1.15, -0.25], hl: [-0.34, 0.8, 0] }); for (const x of [-1.6, 1.6]) block(k, 'marble', 0.5, 0.9, 0.5, 0.6, x);
}
function gratefulWoman(k) { foot(k, 'marble', 0.95, 0.95, 0.05); block(k, 'marble', 0.75, 0.8, 0.75); person(k, 'patina', { at: [0, 0.8, 0], size: 0.98, robe: 0.98, hr: [0.42, 1.5, -0.25], hl: [0.25, 1.62, -0.3], el: [-0.12, 1.55, -0.3] }); }
function ladyOnDrum(k) {
  k.cyl('stoneD', 1.45, 1.5, 0.8, 0, -0.12, 0, 32); k.cyl('stone', 1.12, 1.16, 1.9, 0, 1.2, 0, 32); k.cyl('stone', 1.24, 1.24, 0.14, 0, 2.18, 0, 32);
  person(k, 'marble', { at: [0, 2.24, 0], size: 0.68, robe: 0.98, hr: [0.12, 1.2, -0.24], hl: [-0.12, 1.2, -0.24] });
}
function lionOnBlock(k) { // head towards -z, on the cheek wall of a flight of steps
  foot(k, 'stoneD', 1.55, 4.65, 0.25); block(k, 'marble', 1.35, 1.5, 4.45, 0.2); block(k, 'marble', 1.5, 0.16, 4.6, 1.68);
  const m = 'marble', y = 1.84;
  blob(k, m, [0, y + 0.5, 0.25], [0.36, 0.42, 0.95], { n: 14 }); blob(k, m, [0, y + 0.52, 0.85], [0.42, 0.44, 0.45]); blob(k, m, [0, y + 0.85, -0.7], [0.42, 0.5, 0.4], { n: 14 }); blob(k, m, [0, y + 0.95, -1.05], [0.23, 0.25, 0.26]); blob(k, m, [0, y + 0.86, -1.27], [0.13, 0.12, 0.13]);
  for (const s of [-1, 1]) { limb(k, m, [s * 0.26, y + 0.3, -0.55], [s * 0.27, y + 0.1, -1.55], 0.14, 0.1); blob(k, m, [s * 0.27, y + 0.09, -1.62], [0.13, 0.09, 0.16]); limb(k, m, [s * 0.42, y + 0.25, 0.95], [s * 0.45, y + 0.1, 0.35], 0.16, 0.1); }
  k.tube(m, [[0.1, y + 0.3, 1.25], [0.45, y + 0.12, 1.4], [0.6, y + 0.1, 0.9]], 0.05, 10, 6);
}
function kneelingBather(k) { foot(k, 'sandstone', 0.85, 0.9, 0.05); block(k, 'sandstone', 0.75, 0.95, 0.8); person(k, 'sandstone', { at: [0, 0.95, 0], hip: [0, 0.34, 0.12], chest: [0.02, 0.72, 0.05], kr: [0.14, 0.42, -0.3], kl: [-0.14, 0.08, -0.32], fr: [0.14, 0.06, -0.18], fl: [-0.12, 0.06, 0.3], hr: [0.1, 1.12, 0.06], hl: [-0.24, 0.3, -0.2], er: [0.36, 0.95, 0.02], size: 0.95 }); }
/** a woman lying on her side along x, head at -x */
function lying(k, mat, y, fat, s = 1) {
  person(k, mat, { at: [0, y, 0], size: s, fat, hip: [0.12, 0.17, 0], chest: [-0.38, 0.42, 0], head: [-0.62, 0.72, -0.04], hr: [-0.05, 0.42, -0.2], er: [-0.25, 0.34, -0.28], hl: [-0.72, 0.06, 0.08], el: [-0.75, 0.32, 0.05], kr: [0.5, 0.62, -0.06], kl: [0.52, 0.12, -0.16], fr: [0.78, 0.1, -0.04], fl: [0.95, 0.07, -0.1] });
}
function recliningWoman(k) { foot(k, 'sandstone', 2.1, 1.05, 0.08); block(k, 'sandstone', 2, 0.7, 0.95); lying(k, 'sandstone', 0.7, 1.05, 1.02); }
function voluptuousWoman(k) { foot(k, 'stoneD', 2.3, 1.3, 0.28); lying(k, 'bronzeD', 0.42, 1.75, 1.25); }
function cyclists(k) { // two riders side by side
  foot(k, 'stoneD', 1.0, 2.3, 0.1);
  for (const [x, z] of [[-0.26, 0.22], [0.26, -0.22]]) {
    for (const w of [-0.52, 0.52]) k.add(new THREE.TorusGeometry(0.4, 0.022, k.hi ? 6 : 3, k.hi ? 28 : 10).rotateY(Math.PI / 2).translate(x, 0.52, z + w), 'bronzeD');
    for (const [a, b] of [[[0, 0.4, 0.05], [0, 0.95, 0.2]], [[0, 0.95, 0.2], [0, 0.9, -0.35]], [[0, 0.4, 0.05], [0, 0.9, -0.35]], [[0, 0.4, 0.05], [0, 0.52, 0.52]], [[0, 0.95, 0.2], [0, 0.52, 0.52]], [[0, 0.95, -0.36], [0, 0.52, -0.52]]]) k.bar('bronzeD', a.map((v, i) => v + [x, 0, z][i]), b.map((v, i) => v + [x, 0, z][i]), 0.018, 6);
    person(k, 'bronzeD', { at: [x, 0.1, z], hip: [0, 1.02, 0.22], chest: [0, 1.3, -0.12], head: [0, 1.48, -0.4], hr: [0.16, 0.82, -0.46], hl: [-0.16, 0.82, -0.46], fr: [0.1, 0.18, 0.02], fl: [-0.1, 0.5, 0.05], kr: [0.12, 0.6, -0.12], kl: [-0.12, 0.9, -0.16] });
  }
}
const athletePlinth = (k) => { foot(k, 'stoneD', 0.85, 0.95, 0.06); block(k, 'stone', 0.75, 0.3, 0.85); };
function runner(k) { athletePlinth(k); person(k, 'bronzeD', { at: [0, 0.3, 0], hip: [0, 0.96, 0], chest: [0, 1.36, -0.08], hr: [0.24, 1.2, -0.38], hl: [-0.28, 1.02, 0.3], er: [0.3, 1.1, -0.05], el: [-0.32, 1.2, 0.28], fr: [0.1, 0.42, 0.62], kr: [0.1, 0.56, 0.1], fl: [-0.1, 0.06, -0.12], kl: [-0.1, 0.56, -0.2] }); }
function athlete(k) { athletePlinth(k); person(k, 'bronzeD', { at: [0, 0.3, 0], hr: [0.24, 1.55, -0.1], er: [0.42, 1.38, -0.05], hl: [-0.36, 0.86, 0], fr: [0.16, 0.06, -0.12], fl: [-0.1, 0.06, 0.12] }); }
function standingGentleman(k) { foot(k, 'stoneD', 0.95, 0.95, 0.05); block(k, 'stone', 0.85, 0.25, 0.85); person(k, 'bronzeD', { at: [0, 0.25, 0], robe: 0.5, hr: [0.24, 0.95, -0.2], hl: [-0.2, 0.98, -0.2] }); }
function gymnast(k) { // a bridge, backwards
  foot(k, 'stoneD', 2, 0.5, 0.08); person(k, 'steelB', { at: [0, 0.06, 0], hip: [0.1, 0.98, 0], chest: [-0.34, 0.85, 0], head: [-0.62, 0.55, 0], hr: [-0.82, 0.05, 0.12], hl: [-0.82, 0.05, -0.12], er: [-0.72, 0.4, 0.14], el: [-0.72, 0.4, -0.14], fr: [0.78, 0.06, 0.1], fl: [0.78, 0.06, -0.1], kr: [0.62, 0.6, 0.1], kl: [0.62, 0.6, -0.1] });
}
function jumpingHorse(k) { foot(k, 'stoneD', 0.6, 2.2, 0.15); horse(k, 'bronzeD', { at: [0, 0.18, 0.1], size: 0.85, tilt: 0.28, feet: [[0.14, 0.95, -1.05], [-0.14, 1.05, -0.95], [0.16, 0.05, 1.0], [-0.16, 0.05, 0.85]] }); }
function totemPole(k) { // carved cedar with a pair of wings
  k.cyl('larch', 0.36, 0.42, 6.2, 0, 2.7, 0, 18);
  const C = ['ironD', 'pRed', 'patina']; for (let i = 0; i < 5; i++) { const y = 0.5 + i * 1.08; blob(k, C[i % 3], [0, y + 0.55, -0.24], [0.33, 0.3, 0.22]); blob(k, C[(i + 1) % 3], [0, y + 0.15, -0.36], [0.24, 0.09, 0.14]); for (const s of [-1, 1]) { blob(k, 'white', [s * 0.15, y + 0.66, -0.41], [0.07, 0.06, 0.05], { n: 8 }); blob(k, 'ironD', [s * 0.15, y + 0.66, -0.45], [0.035, 0.035, 0.03], { n: 6 }); } }
  limb(k, 'pYellow', [0, 5.15, -0.3], [0, 4.95, -0.85], 0.14, 0.04); for (const s of [-1, 1]) { k.box('larch', 0.8, 0.75, 0.07, s * 0.7, 5.05, -0.05, { rz: s * 0.12 }); k.box('ironD', 0.7, 0.13, 0.085, s * 0.68, 5.22, -0.05, { rz: s * 0.12 }); k.box('pRed', 0.7, 0.11, 0.085, s * 0.72, 4.95, -0.05, { rz: s * 0.12 }); }
}
function heavyTorso(k) {
  foot(k, 'stoneD', 4.2, 2.9, 0.55); const m = 'bronzeD';
  blob(k, m, [-0.85, 1.7, 0], [0.75, 1.25, 0.7], { rz: 0.18, n: 18 }); blob(k, m, [0.85, 1.75, 0.1], [0.78, 1.3, 0.72], { rz: -0.2, n: 18 }); blob(k, m, [0, 2.3, 0], [0.7, 0.8, 0.75]);
  k.box(m, 3.3, 0.55, 1.9, 0, 3.85, 0, { r: 0.18 }); blob(k, m, [-1.1, 3.3, 0], [0.65, 0.6, 0.8]); blob(k, m, [1.1, 3.3, 0], [0.65, 0.6, 0.8]);
}
function footballers(k) { // round and painted
  const F = (x, c1, c2, o) => { const at = [x, 0.05, 0]; person(k, c1, { at, fat: 1.55, size: 1.05, ...o }); k.cyl(c2, 0.31, 0.36, 0.34, x + (o.hip?.[0] ?? 0), 0.95, o.hip?.[2] ?? 0, 16); for (let i = 0; i < 3; i++) k.cyl(['pYellow', 'white', 'pPink'][i], 0.33, 0.33, 0.07, x + (o.chest?.[0] ?? 0) * 0.9, 1.2 + i * 0.12, 0, 16); };
  F(-1.1, 'ironD', 'pRed', { hr: [0.75, 1.5, 0], hl: [-0.55, 1.5, 0], fr: [0.75, 0.5, 0], fl: [-0.1, 0.06, 0], kr: [0.45, 0.85, 0] }); F(0.75, 'pGreen', 'pBlue', { hr: [0.6, 1.7, 0], hl: [-0.5, 1.1, 0], fr: [0.2, 0.06, 0.1], fl: [-0.6, 0.35, 0], kl: [-0.4, 0.75, 0] });
  k.ball('white', 0.17, 1.75, 0.28, 0, 14); k.cyl('stoneD', 1.9, 1.9, 0.5, 0, -0.2, 0, 24);
}
function tallPlayers(k) { foot(k, 'stoneD', 2.6, 0.95, 0.2); ['pBlue', 'pRed', 'white', 'pBlue', 'pYellow'].forEach((c, i) => person(k, c, { at: [-0.95 + i * 0.48, 0.2, (i % 2) * 0.2 - 0.1], size: 1.35, fat: 0.95, hr: [0.12, 2.05 - (i % 3) * 0.12, -0.06], hl: [-0.12, 1.98 - ((i + 1) % 3) * 0.14, -0.06], er: [0.22, 1.7, 0], el: [-0.22, 1.7, 0] })); k.ball('pRed', 0.16, 0.05, 3.15, -0.05, 14); }
function mosaicSnake(k) { // a coil on the ground, the body rising to a bow overhead; a mosaic of small bright tiles
  const P = [[1.9, 0.3, 0.55], [1.3, 0.32, 1.1], [0.3, 0.33, 1.1], [-0.55, 0.34, 0.5], [-0.35, 0.35, -0.5], [0.5, 0.35, -1.05], [1.4, 0.35, -0.8], [1.55, 0.36, 0.05], [0.7, 0.42, 0.35], [-0.6, 0.55, 0.1], [-1.55, 1.0, 0], [-1.85, 1.6, -0.05], [-1.35, 2.12, -0.1], [-0.4, 2.2, -0.15], [0.35, 1.95, -0.2]];
  const curve = new THREE.CatmullRomCurve3(P.map(V)), n = k.hi ? 90 : 26, m = k.hi ? 14 : 6, C = ['pRed', 'pBlue', 'pGreen', 'pYellow', 'pPink', 'white'], at = [];
  for (let i = 0; i <= n; i++) { const t = i / n, c = curve.getPoint(t), T = curve.getTangent(t), S = new THREE.Vector3(0, 1, 0).cross(T).normalize(), U = T.clone().cross(S), r = 0.31 * Math.min(1, 0.25 + t * 5) * (t > 0.93 ? 1.15 : 1); at.push(Array.from({ length: m }, (_, j) => { const a = (j / m) * TAU; return c.clone().addScaledVector(S, Math.cos(a) * r).addScaledVector(U, Math.sin(a) * r).toArray(); })); }
  const pos = C.map(() => []); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const j2 = (j + 1) % m, [a, b, c, d] = [at[i][j], at[i][j2], at[i + 1][j], at[i + 1][j2]]; pos[(((i * 7 + j * 13) ^ (i * j)) % 6 + 6) % 6].push(...a, ...b, ...c, ...c, ...b, ...d); }
  pos.forEach((p, i) => { if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2)); g.computeVertexNormals(); k.add(g, C[i]); });
  blob(k, 'pRed', P[P.length - 1], [0.42, 0.24, 0.33]);
}
function greenEngine(k) { // the outline of an old railway engine as a block of green metal: low noses, a cab in the middle
  const S = new THREE.Shape([[-6.95, 0.75], [-6.95, 1.7], [-6.55, 2.35], [-2.35, 2.35], [-2.2, 3.05], [-1.8, 3.4], [1.8, 3.4], [2.2, 3.05], [2.35, 2.35], [6.55, 2.35], [6.95, 1.7], [6.95, 0.75]].map(([x, y]) => new THREE.Vector2(x, y)));
  k.add(new THREE.ExtrudeGeometry(S, { depth: 2.2, bevelEnabled: true, bevelSize: 0.14, bevelThickness: 0.14, bevelSegments: 1, steps: 1 }).translate(0, 0, -1.1), 'croco');
  for (const x of [-5.6, -4.2, -2.8, 2.8, 4.2, 5.6]) k.add(new THREE.CylinderGeometry(0.72, 0.72, 2.3, k.hi ? 26 : 8).rotateX(Math.PI / 2).translate(x, 0.72, 0), 'croco');
  for (const x of [-2.33, 2.33]) k.box('ironD', 0.06, 1.6, 2.46, x, 1.5, 0);
}
function wireRock(k) { // a faceted shell of wire mesh on three legs
  const top = [0, 9.8, -0.4], R1 = [], R2 = []; for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, w = 1 + 0.12 * Math.sin(i * 2.7); R1.push([Math.cos(a + 0.3) * 3.3 * w, 8.9 - 0.4 * Math.sin(i * 1.9), Math.sin(a + 0.3) * 3.3 * w]); R2.push([Math.cos(a) * 5.7 * w, 6.9 - 0.8 * Math.sin(i * 2.3), Math.sin(a) * 5.7 * w]); }
  const low = [[-1.6, 4.4, -1.2], [1.6, 4.4, -1.2], [0, 4.2, 1.8]], tri = [];
  for (let i = 0; i < 7; i++) { const j = (i + 1) % 7; tri.push([top, R1[i], R1[j]], [R1[i], R2[i], R1[j]], [R1[j], R2[i], R2[j]]); const q = low[Math.floor((i * 3) / 7 + 1) % 3]; tri.push([R2[i], q, R2[j]]); }
  const n = k.hi ? 7 : 2, L = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  for (const [a, b, c] of tri) { k.bar('steel', a, b, 0.045, 5); k.bar('steel', b, c, 0.045, 5); for (let i = 1; i < n; i++) { k.bar('galv', L(a, b, i / n), L(a, c, i / n), 0.012, 3); k.bar('galv', L(b, a, i / n), L(b, c, i / n), 0.012, 3); } }
  for (const p of low) limb(k, 'steel', [p[0], -0.4, p[2]], p, 0.13, 0.1, 10);
}
function steelStar(k) { // twenty-pointed star of bright steel in a round bed
  k.lathe('stone', [[2.3, -0.5], [2.3, 0.45], [2.05, 0.47], [1.98, 0.42], [1.98, 0.2]], 40); k.disc('lawnF', 2.02, 0.28, 32);
  if (k.hi) for (let i = 0; i < 22; i++) { const a = i * 2.4, r = 1.8 * Math.sqrt((i + 0.5) / 22); blob(k, i % 3 ? 'leaf' : 'leaf2', [Math.cos(a) * r, 0.36, Math.sin(a) * r], [0.25, 0.18, 0.25], { n: 6 }); }
  k.cyl('steel', 0.12, 0.16, 1.9, 0, 0.9, 0, 12);
  const g = new THREE.DodecahedronGeometry(1.05), p = g.attributes.position, pos = [];
  for (let f = 0; f < p.count; f += 9) { // twelve faces of three triangles each: a spike over every edge fan
    const c = new THREE.Vector3(), q = []; for (let i = 0; i < 9; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, f + i); c.add(v); q.push(v); }
    const tip = c.normalize().multiplyScalar(2.45), key = (v) => v.toArray().map((t) => t.toFixed(3)).join(), edges = new Map();
    for (let t = 0; t < 9; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const A = q[t + a], B = q[t + b], r = key(B) + key(A); if (edges.has(r)) edges.delete(r); else edges.set(key(A) + key(B), [A, B]); }
    for (const [A, B] of edges.values()) pos.push(...A, ...B, ...tip);
  }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); s.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); s.computeVertexNormals(); k.add(s.translate(0, 2.85, 0), 'steelB');
}
function windArc(k) { // a great steel crescent that turns with the wind on its mast
  k.cyl('concrete', 0.5, 0.7, 1.6, 0, 0.4, 0, 20); k.cyl('steelB', 0.05, 0.16, 16, 0, 9, 0, 14); k.box('steelB', 2.4, 0.09, 0.3, 0, 11.93, 0);
  const n = k.hi ? 64 : 24, R = 8.6, pos = [], ring = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = -Math.PI / 2 - 0.68 + t * 2.08, w = 0.03 + 0.32 * Math.sin(Math.PI * Math.min(1, t * 1.02)) ** 0.8, c = [Math.cos(a), Math.sin(a)]; ring.push([[1, -0.12], [1, 0.12], [-1, 0.12], [-1, -0.12]].map(([o, z]) => [c[0] * (R + o * w), 2.3 + R + c[1] * (R + o * w), z])); }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const [a, b, c, d] = [ring[i][j], ring[i][(j + 1) % 4], ring[i + 1][j], ring[i + 1][(j + 1) % 4]]; pos.push(...a, ...c, ...b, ...b, ...c, ...d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2)); g.computeVertexNormals(); k.add(g, 'steelB');
}
function countdownClock(k) { // three steps of concrete, blocks of yellow limestone laid like bricks, the clock in the tall one; letters and digits: countdown.js
  for (const [w, d, top] of [[4.9, 3.9, 0.15], [4.25, 3.15, 0.295], [3.6, 2.45, CLOCK.base]]) k.box('concrete', w, top + 0.5, d, 0, top / 2 - 0.25, 0);
  if (k.hi) for (const s of [-1, 1]) k.box('croco', 2.6, 0.02, 0.07, -0.3, CLOCK.base - 0.006, s * 0.5); // strips of glass with lamps under them
  BLOCKS.forEach(([x, y, h], i) => k.box(i % 3 === 1 ? 'juraD' : 'jura', CLOCK.L - 0.012, h - 0.01, 2 * CLOCK.HALF, x + CLOCK.L / 2, y + h / 2, 0));
}
function discMast(k) { k.cyl('ironD', 0.04, 0.06, 5.1, 0, 2.35, 0, 10); k.cyl('patina', 0.42, 0.42, 0.06, 0, 4.92, 0, 24); }
function bronzeWing(k) { foot(k, 'stoneD', 1.6, 0.9, 0.15); limb(k, 'bronzeD', [-0.35, 0.1, 0], [-0.25, 3.5, 0], 0.13, 0.09); limb(k, 'bronzeD', [0.45, 0.1, 0], [0.3, 3.7, 0], 0.13, 0.09); blob(k, 'bronzeD', [0, 3.72, 0], [1.2, 0.17, 0.68], { rz: 0.2, n: 16 }); blob(k, 'bronzeD', [0.05, 2.4, 0], [0.42, 0.55, 0.22]); }
function bronzeColumn(k) { foot(k, 'stoneD', 1.4, 0.95, 0.12); limb(k, 'bronzeD', [-0.3, 0.1, 0], [0.05, 1.5, 0], 0.32, 0.18, 14); limb(k, 'bronzeD', [0.35, 0.1, 0], [0.05, 1.5, 0], 0.28, 0.18, 14); blob(k, 'bronzeD', [0.05, 2.1, 0], [0.42, 0.85, 0.3], { rz: -0.15, n: 16 }); blob(k, 'bronzeD', [0.28, 2.65, 0], [0.4, 0.2, 0.26], { rz: 0.4 }); }
function frog(k) { block(k, 'stoneD', 0.95, 0.4, 0.95, -0.25); blob(k, 'patina', [0, 0.42, 0.08], [0.4, 0.33, 0.45], { rx: 0.35, n: 16 }); blob(k, 'patina', [0, 0.65, -0.28], [0.32, 0.18, 0.24]); for (const s of [-1, 1]) { blob(k, 'pGreen', [s * 0.18, 0.84, -0.28], [0.1, 0.1, 0.1]); blob(k, 'patina', [s * 0.42, 0.28, 0.22], [0.15, 0.13, 0.32]); limb(k, 'patina', [s * 0.26, 0.45, -0.25], [s * 0.32, 0.17, -0.42], 0.09, 0.07); } }
function flameBowl(k) {
  k.lathe('stone', [[2.7, -0.4], [2.7, 0.18], [2.5, 0.2], [0.6, 0.3]], 40); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.bar('ironD', [Math.cos(a) * 2.62, 0.1, Math.sin(a) * 2.62], [Math.cos(a) * 2.62, 0.95, Math.sin(a) * 2.62], 0.014, 5); }
  k.add(new THREE.TorusGeometry(2.62, 0.018, k.hi ? 6 : 3, k.hi ? 40 : 14).rotateX(Math.PI / 2).translate(0, 0.95, 0), 'ironD');
  k.lathe('stone', [[0.25, 0.25], [0.3, 0.38], [0.68, 0.62], [0.72, 0.85], [0.55, 0.86], [0.3, 0.7]], 28); k.lathe('ironD', [[0.62, 0.84], [0.5, 0.95], [0.001, 0.98]], 20);
  k.lathe('glow', [[0.12, 0.95], [0.17, 1.05], [0.09, 1.25], [0.001, 1.5]], 9);
}
function flagMast(k) {
  k.cyl('white', 0.04, 0.08, 8.9, 0, 4.05, 0, 12); for (let i = 0; i < 3; i++) k.box('white', 0.57, 1.05, 0.012, 0.33 + i * 0.52, 7.8, Math.sin(i * 1.6) * 0.06, { ry: Math.cos(i * 1.6) * -0.12 });
  ['pBlue', 'ironD', 'pRed', 'pYellow', 'pGreen'].forEach((c, i) => k.add(new THREE.TorusGeometry(0.15, 0.022, 4, k.hi ? 20 : 8).scale(1, 1, 3).translate(0.5 + (i < 3 ? i * 0.34 : (i - 2.5) * 0.34), i < 3 ? 7.88 : 7.72, 0.02), c));
}
function stele(k) { foot(k, 'stoneD', 1.05, 0.5, 0.1); block(k, 'marble', 0.85, 1.55, 0.26, 0.08, 0, 0, 0.04); k.box('bronzeD', 0.5, 0.55, 0.012, 0, 1.0, -0.135); }
function stoneBall(k) { k.ball('stoneD', 0.425, 0, 0.4, 0, 20); }

export const PARK_MODELS = { ...QUAY_MODELS, chessBoard, chessSet, pingPong, picnicTable, boulesFrame, seatWall, roundSeat, corolla, swing, nestSwing, playTower, climbNet, slide, springRider, seesaw, roundabout, playHouse, beams, sandpit,
  hillSlide, maypole, parallelBars, highBar, wallBars, infoBoard, binoculars, bookBooth, flowerClock, generalOnHorse, archerAndSon, seatedScholar, standingStatesman, majorMonument,
  gratefulWoman, ladyOnDrum, lionOnBlock, kneelingBather, recliningWoman, voluptuousWoman, cyclists, runner, athlete, standingGentleman, gymnast, jumpingHorse, totemPole, heavyTorso, footballers,
  tallPlayers, mosaicSnake, greenEngine, wireRock, steelStar, windArc, countdownClock, discMast, bronzeWing, bronzeColumn, frog, flameBowl, flagMast, stele, stoneBall };
