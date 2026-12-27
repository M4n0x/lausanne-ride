// Nets, goals and hoops of the sports grounds, and the skate ramp of the Mon-Repos park (kinds and sizes: sport.js; places: pipeline/props/sport.json). Plain, no brands.
// A net is drawn as flat strips seen from both sides, coarser than real, or it would flicker; from far off only every third strip.
import * as THREE from 'three';
export const SPORT_MATERIALS = {
  netDark: ['#23282a', 0.9, 0], netPale: ['#d9dbd8', 0.9, 0], tape: ['#eeeeea', 0.7, 0], goalWhite: ['#e9eae8', 0.4, 0.1], goalRed: ['#b8262a', 0.4, 0.1], ringRed: ['#c4481f', 0.4, 0.3],
  craneBlue: ['#39578a', 0.45, 0.4], boardWhite: ['#e6e7e4', 0.45, 0], netPost: ['#2d4a3c', 0.45, 0.4], rampSteel: ['#aab0b2', 0.45, 0.5], rampSide: ['#6d6a63', 0.85, 0],
};

/** Strips [a, b, half width] in the plane whose normal is n, each seen from both sides. */
function strips(k, mat, n, list) {
  const p = [], N = new THREE.Vector3(...n);
  for (const [a, b, r] of list) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), w = B.clone().sub(A).cross(N).normalize().multiplyScalar(r);
    const q = [A.clone().add(w), A.clone().sub(w), B.clone().sub(w), B.clone().add(w)];
    for (const i of [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]) p.push(q[i].x, q[i].y, q[i].z);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((p.length / 3) * 2), 2));
  g.computeVertexNormals();
  k.add(g, mat);
}
/** A net in the parallelogram o + s·u + t·v, s and t from 0 to 1: nu lines along v, nv lines along u. */
function net(k, mat, o, u, v, nu, nv, r = 0.006) {
  if (!k.hi) { nu = Math.ceil(nu / 3); nv = Math.ceil(nv / 3); r *= 2; }
  const at = (s, t) => o.map((c, i) => c + u[i] * s + v[i] * t), n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize().toArray(), list = [];
  for (let i = 1; i < nu; i++) list.push([at(i / nu, 0), at(i / nu, 1), r]);
  for (let j = 1; j < nv; j++) list.push([at(0, j / nv), at(1, j / nv), r]);
  strips(k, mat, n, list);
}

function tennisNet(k) { // 1.07 m at the posts, 0.914 m in the middle, a white tape along the top, a strap down the middle
  for (const s of [-1, 1]) { k.cyl('netPost', 0.045, 0.045, 1.4, s * 6.4, 0.42, 0, 8); if (k.hi) k.cyl('netPost', 0.055, 0.055, 0.04, s * 6.4, 1.1, 0, 8); }
  const y = (x) => 0.914 + 0.156 * (Math.abs(x) / 6.4) ** 1.6, n = k.hi ? 64 : 16, X = Array.from({ length: n + 1 }, (_, i) => -6.4 + (12.8 * i) / n), fine = [], tape = [];
  for (let i = 1; i < n; i++) fine.push([[X[i], 0.03, 0], [X[i], y(X[i]) - 0.04, 0], k.hi ? 0.006 : 0.02]);
  const m = k.hi ? 8 : 4, S = Array.from({ length: m + 1 }, (_, i) => -6.4 + (12.8 * i) / m), rows = k.hi ? 7 : 3;
  for (let i = 0; i < m; i++) {
    tape.push([[S[i], y(S[i]) - 0.03, 0], [S[i + 1], y(S[i + 1]) - 0.03, 0], 0.03]);
    for (let j = 0; j < rows; j++) fine.push([[S[i], 0.04 + (j / rows) * (y(S[i]) - 0.06), 0], [S[i + 1], 0.04 + (j / rows) * (y(S[i + 1]) - 0.06), 0], k.hi ? 0.006 : 0.012]);
  }
  strips(k, 'netDark', [0, 0, 1], fine);
  strips(k, 'tape', [0, 0, 1], [...tape, [[0, 0.02, -0.004], [0, 0.9, -0.004], 0.025]]);
}

/** Two posts and a bar on the line z = 0, the frame of the net behind it; `striped`: red and white, 20 cm each */
function goal(w, d, { striped = false, net: colour = 'netPale' } = {}) {
  return (k) => {
    const x = w / 2 + 0.04, h = 2.04, r = 0.04, beam = (a, b, n) => {
      if (!striped) return k.bar('goalWhite', a, b, r, 6);
      const at = (t) => a.map((c, i) => c + (b[i] - c) * t);
      for (let i = 0; i < n; i++) k.bar(i % 2 ? 'goalWhite' : 'goalRed', at(i / n), at((i + 1) / n), r, 4);
    };
    for (const s of [-1, 1]) {
      beam([s * x, h, 0], [s * x, -0.1, 0], k.hi ? 9 : 5);
      k.bar('galv', [s * x, h, 0.02], [s * x, h - 0.06, d * 0.5], 0.018, 4); k.bar('galv', [s * x, h - 0.06, d * 0.5], [s * x, 0.04, d - 0.03], 0.018, 4); k.bar('galv', [s * x, 0.04, 0], [s * x, 0.04, d - 0.03], 0.018, 4);
    }
    beam([-x, h, 0], [x, h, 0], k.hi ? 15 : 7);
    k.bar('galv', [-x, 0.04, d - 0.03], [x, 0.04, d - 0.03], 0.018, 4);
    const n = Math.round(w / 0.25), back = Math.hypot(h - 0.1, d * 0.5) / 0.25;
    net(k, colour, [-x, h, 0.02], [2 * x, 0, 0], [0, -0.06, d * 0.5 - 0.02], n, Math.max(2, Math.round((d * 0.5) / 0.25)));
    net(k, colour, [-x, h - 0.06, d * 0.5], [2 * x, 0, 0], [0, 0.1 - h, d * 0.5 - 0.03], n, Math.round(back));
    for (const s of [-1, 1]) net(k, colour, [s * x, 0.04, 0.02], [0, 0, d * 0.72], [0, h - 0.08, 0], Math.max(3, Math.round(d / 0.3)), 7);
  };
}

/** the board with its painted frame, the ring and its net; z: the board's face */
function basket(k, z, { w = 1.8, h = 1.05, foot = 2.9, steel = false } = {}) {
  const y = foot + h / 2, ry = foot + 0.15, rz = z - 0.38;
  k.box(steel ? 'galv' : 'boardWhite', w, h, 0.03, 0, y, z + 0.015);
  if (!steel) strips(k, 'netDark', [0, 0, 1], [...[-0.295, 0.295].map((x) => [[x, ry, z - 0.004], [x, ry + 0.45, z - 0.004], 0.022]), ...[ry, ry + 0.45].map((v) => [[-0.31, v, z - 0.004], [0.31, v, z - 0.004], 0.022]),
    ...(k.hi ? [[[-w / 2 + 0.03, y, z - 0.004], [-w / 2 + 0.03, y + h / 2 - 0.01, z - 0.004], 0.02], [[w / 2 - 0.03, y, z - 0.004], [w / 2 - 0.03, y + h / 2 - 0.01, z - 0.004], 0.02]] : [])]);
  k.add(new THREE.TorusGeometry(0.225, 0.011, k.hi ? 5 : 3, k.hi ? 14 : 7).rotateX(Math.PI / 2).translate(0, ry, rz), 'ringRed');
  k.box('ringRed', 0.16, 0.06, 0.16, 0, ry - 0.02, z - 0.08);
  if (!k.hi) return;
  const n = 10, at = (i, r, v) => [Math.cos((i / n) * Math.PI * 2) * r, v, rz + Math.sin((i / n) * Math.PI * 2) * r];
  for (let i = 0; i < n; i++) for (const d of [-1, 1]) {
    const a = ((i + d * 0.5) / n) * Math.PI * 2;
    strips(k, 'netPale', [Math.cos(a), 0, Math.sin(a)], [[at(i, 0.22, ry), at(i + d, 0.14, ry - 0.22), 0.006], [at(i + d, 0.14, ry - 0.22), at(i, 0.12, ry - 0.42), 0.006]]);
  }
}
/** a post with an arm of `reach` metres that carries the board */
const hoop = (reach, board = {}, mat = 'galv') => (k) => {
  const y = (board.foot ?? 2.9) + 0.2, z = -reach, r = 0.07;
  k.cyl(mat, r, r + 0.01, y - 0.25 + 0.4, 0, (y - 0.25) / 2 - 0.2, 0, 10);
  k.bar(mat, [0, y - 0.35, 0], [0, y, z + 0.05], 0.045, 6);
  k.bar(mat, [0, y - 0.95, 0], [0, y - 0.05, z * 0.55], 0.03, 5);
  k.bar(mat, [0, y, z + 0.05], [0, y + 0.45, z + 0.05], 0.03, 5);
  basket(k, z, board);
};
function hoopCrane(k) { // two posts side by side and two long arms
  const z = -4.5, y = 3.1;
  for (const s of [-1, 1]) {
    k.box('craneBlue', 0.1, 3.3, 0.12, s * 0.28, 1.3, 0.2); k.bar('craneBlue', [s * 0.28, 2.85, 0.2], [s * 0.2, y + 0.05, z + 0.05], 0.045, 6);
    k.bar('craneBlue', [s * 0.28, 1.9, 0.15], [s * 0.24, 2.98, z * 0.5], 0.035, 5);
  }
  for (const t of [0.05, 0.5, 0.95]) k.bar('craneBlue', [-0.27, 2.86 + 0.28 * t, z * t], [0.27, 2.86 + 0.28 * t, z * t], 0.03, 5);
  basket(k, z);
}
function hoopCart(k) {
  k.box('anthracite', 1.3, 0.3, 1.2, 0, 0.2, -0.6, { r: 0.03 }); for (const s of [-1, 1]) for (const z of [-1.05, -0.15]) k.box('black', 0.06, 0.16, 0.16, s * 0.68, 0.08, z);
  for (const s of [-1, 1]) { k.bar('galv', [s * 0.3, 0.3, -0.3], [s * 0.22, 2.2, -1.05], 0.045, 6); k.bar('galv', [s * 0.22, 2.2, -1.05], [s * 0.2, 3.15, -2.65], 0.04, 6); k.bar('galv', [s * 0.3, 0.35, -1.1], [s * 0.2, 3.5, -2.65], 0.03, 5); }
  basket(k, -2.7);
}
function goalHoop(k) {
  goal(3, 1)(k); k.box('galv', 0.08, 0.5, 0.05, 0, 2.2, 0.06);
  basket(k, -0.02, { w: 0.9, h: 0.6, foot: 2.42, steel: true });
}
function miniRamp(k) { // two platforms 2.08 m high, the bends between them and the flat, railings (every measure: laser 2025)
  const W = 2.35, H = 2.08, F = 1.75, n = k.hi ? 8 : 4, P = [];
  for (let i = 0; i <= n; i++) { const t = (i / n) * 1.29; P.push([F + 2 * Math.sin(t) * 0.96, 0.32 + 2.4 * (1 - Math.cos(t))]); }     // from the flat up to the lip
  const top = P.at(-1)[0]; P.at(-1)[1] = H;
  const quad = (mat, a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(12), 2)); g.computeVertexNormals(); k.add(g, mat); };
  quad('rampSteel', [-F, 0.32, W], [F, 0.32, W], [F, 0.32, -W], [-F, 0.32, -W]);
  for (const z of [-W, W]) quad('rampSide', ...(z > 0 ? [[-F, 0, z], [F, 0, z], [F, 0.32, z], [-F, 0.32, z]] : [[F, 0, z], [-F, 0, z], [-F, 0.32, z], [F, 0.32, z]]));
  for (const s of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      const [a, y] = P[i], [b, v] = P[i + 1], q = [[s * a, y, W], [s * b, v, W], [s * b, v, -W], [s * a, y, -W]];
      quad('rampSteel', ...(s > 0 ? q : q.reverse()));
      for (const z of [-W, W]) { const f = [[s * a, 0, z], [s * b, 0, z], [s * b, v, z], [s * a, y, z]]; quad('rampSide', ...(s * z > 0 ? f : f.reverse())); }
    }
    k.box('rampSide', 5.4 - top, H + 0.1, 2 * W, (s * (5.4 + top)) / 2, H / 2 - 0.05, 0); k.bar('galv', [s * top, H, -W], [s * top, H, W], 0.03, 6);
    for (const y of [H + 0.55, H + 1.1]) { k.bar('galv', [s * 5.35, y, -W], [s * 5.35, y, W], 0.022, 4); for (const z of [-W, W]) k.bar('galv', [s * 5.35, y, z * 0.99], [s * (top + 0.4), y, z * 0.99], 0.022, 4); }
    for (const [x, z] of [[5.35, -W], [5.35, 0], [5.35, W], [top + 0.4, -W], [top + 0.4, W]]) k.bar('galv', [s * x, H, z * 0.99], [s * x, H + 1.12, z * 0.99], 0.025, 4);
  }
}

export const SPORT_MODELS = { tennisNet, goalWide: goal(5, 1.5), goalSmall: goal(3, 1), goalRed: goal(3, 1, { striped: true }), goalHoop, hoopWall: hoop(1), hoopPost: hoop(2.1), hoopCrane,
  hoopStreet: hoop(1.9, { w: 0.9, h: 0.6, foot: 2.8, steel: true }), hoopCart, miniRamp };
