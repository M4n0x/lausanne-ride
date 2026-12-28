// The gates and fountains of gates.js as geometry. Rails and bars are plain, four-sided; from far off every third bar, as broad as three.
import * as THREE from 'three';
import { MON_REPOS as G } from './gates.js';
export const GATE_MATERIALS = {
  gateStone: ['#8b9099', 0.95, 0, 2], gateStoneD: ['#757a82', 0.97, 0, 2], gateCap: ['#6d7178', 0.97, 0, 2], ironMR: ['#4b3f3a', 0.6, 0.35], gateIronD: ['#2f2826', 0.7, 0.3],
  gilt: ['#cdb558', 0.38, 0.55], moss: ['#55602f', 1, 0], basinWater: ['#2b3329', 0.12, 0.1], waterJet: ['#c9d6da', 0.1, 0.1],
};

/** Iron fence from x = a to b on the line z = 0: two rails on top, one below, a bar every 14 cm, each with a gilded spear head. at: [x, z] of a point u m along */
function iron(k, a, b, at = (u) => [u, 0], ry = 0) {
  const L = b - a, n = Math.max(2, Math.round(L / 0.14)), mid = at((a + b) / 2), rail = (y, h, d) => k.box('ironMR', L, h, d, mid[0], y, mid[1], { ry });
  rail(G.fence, 0.035, 0.05); rail(G.fence - 0.14, 0.03, 0.04); rail(0.2, 0.04, 0.05);
  for (let i = 0; i < n; i += k.hi ? 1 : 3) {
    const [x, z] = at(a + ((i + 0.5) * L) / n);
    k.bar('ironMR', [x, 0.06, z], [x, G.fence + 0.02, z], k.hi ? 0.0115 : 0.022, 4);
    // a spear head: from its foot out to the blade, then to a point
    if (k.hi) { k.cyl('gilt', 0.054, 0.016, 0.1, x, G.fence + 0.06, z, 4, true); k.cyl('gilt', 0.003, 0.054, 0.19, x, G.fence + 0.205, z, 4, true); } else k.cyl('gilt', 0.01, 0.06, 0.27, x, G.fence + 0.145, z, 4, true);
  }
}

function pillar(k, x) {
  const { wide: W, deep: D, high: H } = G, n = 5, y0 = 0.12, y1 = H - 0.25, h = (y1 - y0) / n;
  k.box('gateStoneD', W + 0.04, y0 + 0.4, D + 0.04, x, (y0 - 0.4) / 2, 0);
  k.box('gateStoneD', W - 0.02, y1 - y0, D - 0.02, x, (y0 + y1) / 2, 0);
  if (k.hi) for (let i = 0; i < n; i++) k.box('gateStone', W, h - 0.014, D, x, y0 + (i + 0.5) * h, 0);
  k.box('gateStone', W + 0.03, 0.12, D + 0.03, x, H - 0.19, 0); k.box('gateCap', W + 0.12, 0.13, D + 0.12, x, H - 0.065, 0);
}

function post(k, x) { // the iron pillars the leaves hang on
  k.box('gateIronD', 0.29, 2.42, 0.29, x, 1.21, 0); k.box('ironMR', 0.36, 0.2, 0.36, x, 0.1, 0);
  for (const y of k.hi ? [0.72, 1.24, 1.76, 2.36] : [2.36]) k.box('ironMR', 0.34, 0.09, 0.34, x, y, 0);
  if (k.hi) for (const s of [-1, 1]) for (const o of [-0.13, 0, 0.13]) { k.box('ironMR', 0.055, 2.2, 0.02, x + o, 1.24, s * 0.155); k.box('ironMR', 0.02, 2.2, 0.055, x + s * 0.155, 1.24, o); }
  k.add(new THREE.ConeGeometry(0.27, 0.2, 4, 1).rotateY(Math.PI / 4).translate(x, 2.51, 0), 'ironMR'); k.ball('ironMR', 0.06, x, 2.63, 0, 8);
}

function gateMonRepos(k) {
  for (const x of G.pillars) pillar(k, x);
  for (const x of G.posts) post(k, x);
  const w = G.wide / 2, [A, B, C, D] = G.pillars, [p, q] = G.posts;
  for (const [a, b] of [[A + w, B - w], [B + w, p - 0.17], [q + 0.17, C - w], [C + w, D - w]]) iron(k, a, b);
  for (const x of [(A + B) / 2, (C + D) / 2]) { k.box('ironMR', 0.07, G.fence, 0.07, x, G.fence / 2, 0); if (k.hi) k.bar('ironMR', [x, 1.9, 0.03], [x, 0, 0.75], 0.015, 4); }
  for (const s of [-1, 1]) { // the leaves stand open into the court
    const t = (G.open * Math.PI) / 180, x0 = s * 1.72, at = (u) => [x0 - s * Math.cos(t) * u, 0.12 + Math.sin(t) * u];
    iron(k, 0.03, 1.68, at, s < 0 ? -t : t - Math.PI);
    for (const u of [0.03, 1.68]) { const [x, z] = at(u); k.box('ironMR', 0.05, G.fence, 0.05, x, 0.06 + G.fence / 2, z, { ry: t }); }
  }
  // on the pillar right of the opening (seen from the street): no vehicles, but for the town's own
  const x = B, z = -G.deep / 2 - 0.02, disc = (mat, r, o) => k.add(new THREE.CircleGeometry(r, k.hi ? 24 : 8).rotateY(Math.PI).translate(x, 2.3, z - o), mat);
  disc('flagRd', 0.21, 0.004); disc('white', 0.15, 0.008); k.box('white', 0.42, 0.2, 0.012, x, 1.86, z);
  if (k.hi) for (const [y, l] of [[1.9, 0.34], [1.83, 0.2]]) k.box('black', l, 0.026, 0.003, x, y, z - 0.008);
}

function nicheFountain(k) {
  // the block stands half a metre before the face of the wall it is let into: the niche is no deeper
  const W = 2.72, D = 0.85, H = 1.45, o = 0.93, y0 = 0.4, y1 = 1.06, N = 0.42; // o: half the opening, y0 its foot and y1 its head, N the niche
  for (const s of [-1, 1]) k.box('gateStone', W / 2 - o, H + 0.2, D, s * (W / 2 + o) / 2, H / 2 - 0.3, D / 2);
  k.box('gateStone', 2 * o, H - 0.2 - y1, D, 0, (H - 0.2 + y1) / 2, D / 2); k.box('gateStoneD', 2 * o, y1 + 0.4, 0.05, 0, (y1 - 0.4) / 2, N); k.box('gateStoneD', 2 * o, 0.05, N, 0, y0, N / 2);
  k.box('gateCap', W + 0.12, 0.2, D + 0.08, 0, H - 0.1, D / 2 - 0.03);
  const B = 3.05, d = 0.9, t = 0.15; // the basin before it
  k.box('gateStone', B, y0 + 0.4, t, 0, (y0 - 0.4) / 2, -d + t / 2); for (const s of [-1, 1]) k.box('gateStone', t, y0 + 0.4, d - t, s * (B - t) / 2, (y0 - 0.4) / 2, -(d - t) / 2);
  k.box('basinWater', B - 2 * t, 0.02, d - t, 0, y0 - 0.1, -(d - t) / 2);
  if (!k.hi) return;
  // moss hangs from the lintel and grows in the corners; the spout
  k.box('moss', 1.8, 0.07, 0.12, 0, y1 - 0.02, 0.05); for (const s of [-1, 1]) { k.box('moss', 0.16, 0.5, 0.1, s * (o - 0.07), 0.78, 0.07); k.box('gateStoneD', 0.2, 0.2, N - 0.05, s * (o - 0.06), y1 - 0.05, N / 2, { rz: 0.785 }); }
  k.bar('gateIronD', [0, 0.72, N - 0.03], [0, 0.68, 0.12], 0.025, 6); k.bar('waterJet', [0, 0.67, 0.12], [0, 0.34, -0.08], 0.012, 5);
}

function kerbStone(k) { // granite, tapering, its head rounded
  k.lathe('gateStone', [[0.185, -0.2], [0.18, 0.02], [0.14, 0.84], [0.13, 0.91], [0.09, 0.965], [0.001, 0.985]], k.hi ? 16 : 7);
}

function hydrantRail(k) {
  const n = k.hi ? 14 : 6, w = 0.48, h = 0.84, r = 0.045, b = 0.13; // a tube of 9 cm, bent at the corners
  for (const s of [-1, 1]) {
    k.cyl('galv', r, r, h - b + 0.2, s * w, (h - b - 0.2) / 2, 0, k.hi ? 10 : 5); k.bar('galv', [s * w, h - b - 0.01, 0], [s * (w - b * 0.3), h - b * 0.3, 0], r, k.hi ? 10 : 5); k.bar('galv', [s * (w - b * 0.3), h - b * 0.3, 0], [s * (w - b), h, 0], r, k.hi ? 10 : 5);
    if (k.hi) { k.cyl('hydrant', r + 0.003, r + 0.003, 0.15, s * w, 0.45, 0, 10); k.bar('hydrant', [s * 0.22, h, 0], [s * 0.3, h, 0], r + 0.003, 10); }
  }
  k.bar('galv', [-(w - b), h, 0], [w - b, h, 0], r, k.hi ? 10 : 5);
  k.lathe('hydrant', [[0.155, 0], [0.155, 0.07], [0.1, 0.1], [0.095, 0.66], [0.125, 0.69], [0.125, 0.76], [0.1, 0.8], [0.1, 0.87], [0.06, 0.935], [0.001, 0.95]], n);
  if (k.hi) for (const s of [-1, 1]) k.bar('hydrant', [0, 0.73, 0], [0, 0.73, s * 0.16], 0.05, 10);
}

export const GATE_MODELS = { gateMonRepos, nicheFountain, kerbStone, hydrantRail };
