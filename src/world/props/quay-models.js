// The harbour front of Ouchy: what stands on its squares and quays, as on the photos of 2023 (places and heights: pipeline/props/quay.json).
// Same conventions as geometry.js: facing -z, origin on the ground, k = kit(hi). Generic shapes, no brand, blank posters.
import * as THREE from 'three';

/** Materials, added to those of park-models.js: [hex, roughness, metalness, layer, emissive] */
export const QUAY_MATERIALS = {
  castC: ['#ece7da', 0.88, 0, 2], slate: ['#5d6064', 0.95, 0, 3], slateD: ['#4c4f54', 0.95, 0, 3], brushed: ['#c3c7c8', 0.3, 0.9], poleG: ['#747e85', 0.45, 0.6],
  tubeLit: ['#f4f3ec', 0.35, 0, 0, 0.18], logW: ['#a19e99', 0.9, 0], trunkW: ['#6c6862', 0.95, 0], beamW: ['#a39c94', 0.9, 0], cladG: ['#94968f', 0.6, 0.15], joint: ['#5b5d58', 0.8, 0],
  paneG: ['#a4bcc4', 0.08, 0.2, 0, 0.06], shadeG: ['#3f4242', 0.95, 0], posterBl: ['#8fb3c4', 0.35, 0], flagRd: ['#c23a35', 0.85, 0], flagBl: ['#2f6fa3', 0.85, 0], clothW: ['#f1efe8', 0.85, 0],
};

function portalBollard(k) { // cast stone with a slot right through it, along the street
  if (!k.hi) { k.box('castC', 0.42, 0.72, 0.36, 0, 0.36, 0); return; }
  for (const s of [-1, 1]) k.box('castC', 0.12, 0.8, 0.36, s * 0.15, 0.3, 0);
  k.box('castC', 0.42, 0.13, 0.36, 0, 0.655, 0, { r: 0.025 });
  k.box('castC', 0.2, 0.2, 0.34, 0, 0.0, 0);
}
function steelBin(k) { // a tall brushed drum, its top cut at a slant; the slot faces -z
  const g = new THREE.CylinderGeometry(0.235, 0.235, 1.3, k.hi ? 24 : 8, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + p.getZ(i) * 0.42 - 0.1);
  g.computeVertexNormals();
  k.add(g.translate(0, 0.65, 0), 'brushed');
  k.cyl('black', 0.2, 0.2, 0.06, 0, 0, 0, 16);
  if (k.hi) for (const y of [0.9, 0.76]) k.add(new THREE.CylinderGeometry(0.238, 0.238, 0.075, 8, 1, true, Math.PI * 0.8, Math.PI * 0.4).translate(0, y, 0), 'black');
}
function wingLamp(k) { // a white pole; a spot below throws its light up at a tilted wing
  k.cyl('white', 0.05, 0.065, 4.9, 0, 2.45, 0, 12, true);
  if (k.hi) k.cyl('galv', 0.1, 0.1, 0.03, 0, 0.015, 0, 12);
  k.box('poleG', 0.3, 0.22, 0.26, 0, 4.42, 0.02, { r: 0.03 });
  k.box('lens', 0.22, 0.012, 0.18, 0, 4.537, 0.02);
  for (const s of [-1, 1]) k.box('white', 1.35, 0.035, 0.62, 0, 5.1 + s * 0.055, s * 0.3, { rx: -0.16 - s * 0.05 });
  k.bar('white', [0, 4.8, 0], [0, 5.1, 0], 0.035, 6);
}
const bannerMast = (col) => (k) => { // Drapeaux d'Ouchy: tall masts with a lamp at the top and a long banner
  k.cyl('galv', 0.038, 0.062, 9, 0, 4.5, 0, 12, true);
  k.cyl('galv', 0.13, 0.05, 0.2, 0, 9.08, 0, 12); // the lamp
  const n = k.hi ? 6 : 2, H = 5.2, at = (i) => [Math.sin(i * 1.9 / n * 6) * 0.05 * (i ? 1 : 0), 8.75 - (H * i) / n];
  for (let i = 0; i < n; i++) {
    const [z0, y0] = at(i), [z1, y1] = at(i + 1), a = Math.atan2(z1 - z0, y0 - y1);
    k.box('clothW', 0.84, H / n + 0.004, 0.012, 0.5, (y0 + y1) / 2, (z0 + z1) / 2, { rx: -a });
    if (i > 0 && i < n - 1) k.box(col, 0.3, H / n * 0.92, 0.018, 0.52, (y0 + y1) / 2, (z0 + z1) / 2, { rx: -a });
  }
  k.bar('galv', [0, 8.76, 0], [0.92, 8.76, 0], 0.014, 5);
};
function monolith(k) { // split slabs of dark stone, one on the other
  const n = k.hi ? 13 : 1, h = 2.75 / n;
  for (let i = 0; i < n; i++) {
    const w = Math.sin(i * 2.7) * 0.025, d = Math.cos(i * 4.1) * 0.025;
    k.box(i % 3 ? 'slate' : 'slateD', 1.18 + w, h * 1.0 + (i ? 0 : 0.3), 0.86 + d, w / 2, h * (i + 0.5) - (i ? 0 : 0.15), d / 2, { rz: Math.sin(i * 5.3) * 0.004 });
  }
}
function tubeLamp(k) { // quays: a grey post whose upper half glows
  k.cyl('poleG', 0.115, 0.125, 2.1, 0, 1.05, 0, 16, true);
  k.cyl('tubeLit', 0.11, 0.11, 1.85, 0, 3.02, 0, 16, true);
  k.cyl('poleG', 0.115, 0.115, 0.16, 0, 4.02, 0, 16);
}
function quayMast(k) { // bare flag pole with its halyard
  k.cyl('brushed', 0.035, 0.065, 7.5, 0, 3.75, 0, 12, true);
  k.ball('brushed', 0.055, 0, 7.54, 0, 8);
  if (!k.hi) return;
  k.bar('white', [0.075, 1.2, 0], [0.045, 7.4, 0], 0.005, 4);
  k.box('galv', 0.05, 0.16, 0.04, 0.075, 1.2, 0);
}
function flagCube(k) { // a banner on a cube of concrete
  k.box('concrete', 0.95, 0.75, 0.95, 0, 0.145, 0, { r: 0.03 });
  k.cyl('brushed', 0.03, 0.05, 7, 0, 4, 0, 10, true);
  k.bar('brushed', [0, 7.42, 0], [0.95, 7.42, 0], 0.014, 5);
  const n = k.hi ? 6 : 2;
  for (let i = 0; i < n; i++) k.box(i < n / 2 ? 'flagBl' : 'clothW', 0.88, 4 / n + 0.004, 0.012, 0.5, 7.4 - (4 * (i + 0.5)) / n, Math.sin(i * 1.3) * 0.03);
}
function discLamp(k) { // a post with a round disc on top that throws the light down
  k.cyl('poleG', 0.045, 0.06, 4, 0, 2, 0, 12, true);
  k.cyl('poleG', 0.55, 0.55, 0.05, 0, 4.08, 0, 28);
  k.cyl('lens', 0.3, 0.3, 0.015, 0, 4.048, 0, 20);
}
function zoneSign(k) { // a board between two dark posts in a block of concrete
  k.box('stoneD', 0.72, 0.85, 0.55, 0, 0.225, 0, { r: 0.02 });
  for (const x of [-0.29, 0.29]) k.box('post', 0.06, 2.5, 0.06, x, 1.75, 0);
  k.box('white', 0.52, 1.45, 0.03, 0, 1.95, 0);
  k.add(new THREE.CircleGeometry(0.2, k.hi ? 24 : 8).rotateY(Math.PI).translate(0, 2.36, -0.017), 'blue');
  if (!k.hi) return;
  for (const [x, w, h, y] of [[0, 0.07, 0.17, 2.34], [0, 0.07, 0.07, 2.49]]) k.box('white', w, h, 0.004, x, y, -0.019);
  for (const [y, w] of [[1.98, 0.38], [1.9, 0.3], [1.72, 0.36], [1.64, 0.4], [1.56, 0.24]]) k.box('black', w, 0.028, 0.004, 0, y, -0.017);
  for (let i = 0; i < 3; i++) k.box(i % 2 ? 'white' : 'black', 0.11, 0.42, 0.006, 0.12 - i * 0.12, 0.3, -0.277, { rz: 0.35 });
}
function posterFrame(k) { // a blank poster in a glazed frame on a concrete foot
  k.box('concrete', 1.3, 0.65, 0.5, 0, 0.075, 0, { r: 0.02 });
  k.box('post', 1.3, 1.95, 0.14, 0, 1.36, 0, { r: 0.03 });
  for (const s of [-1, 1]) { k.box('white', 1.12, 1.68, 0.006, 0, 1.38, s * 0.071); k.box('posterBl', 1.02, 0.98, 0.006, 0, 1.62, s * 0.075); }
}
function whiteCabinet(k) {
  k.box('galv', 0.8, 0.3, 0.72, 0, 0, 0); k.box('white', 0.92, 2.0, 0.84, 0, 1.15, 0, { r: 0.015 }); k.box('white', 0.98, 0.05, 0.9, 0, 2.17, 0);
}
function arcBench(k) { // Place du Vieux-Port: a low wall on a curve with slats of pale wood
  const n = k.hi ? 7 : 3, R = 14, A = 5.05 / R;
  for (let i = 0; i < n; i++) {
    const a = A * ((i + 0.5) / n - 0.5), x = R * Math.sin(a), z = R - R * Math.cos(a), w = 5.05 / n;
    k.box('concrete', w + 0.02, 0.72, 0.6, x, 0.05, z, { ry: -a });
    k.box('logW', w - 0.012, 0.05, 0.62, x, 0.445, z, { ry: -a });
    if (k.hi) for (let j = 1; j < 5; j++) k.box('joint', 0.012, 0.052, 0.622, x + (j / 5 - 0.5) * w * Math.cos(a), 0.4455, z + (j / 5 - 0.5) * w * Math.sin(a), { ry: -a });
  }
}
function log(k, x0, z0, x1, z1, y, r) {
  k.bar('trunkW', [x0, y, z0], [x1, y, z1], r, 14);
  const h = Math.atan2(x1 - x0, z1 - z0);
  for (const [x, z, s] of [[x0, z0, 1], [x1, z1, 0]]) k.add(new THREE.CircleGeometry(r, k.hi ? 14 : 4).rotateY(h + s * Math.PI).translate(x, y, z), 'beamW');
}
function logBench(k) { log(k, -1.4, 0, 1.4, 0, 0.26, 0.27); if (k.hi) for (const x of [-1, 1]) k.box('stoneD', 0.3, 0.2, 0.34, x, -0.05, 0); }
function longBench(k) { // Passage Vincent-Perdonnet: the long bench at the end of the street, over the stairs and the lake (length, height and back from the laser of 2025)
  const L = 5.4;
  for (let i = 0; i < 5; i++) k.box('wood', L, 0.04, 0.094, 0, 0.462 - i * 0.012, -0.3 + i * 0.112, { r: 0.01, rx: 0.1 });
  for (let i = 0; i < 4; i++) k.box('wood', L, 0.094, 0.034, 0, 0.56 + i * 0.116, 0.235 + i * 0.038, { r: 0.01, rx: 0.31 });
  for (const x of [-2.35, -0.8, 0.8, 2.35]) {      // four frames of flat steel; the feet reach a pavement that falls away a little
    k.bar('post', [x, 0.42, -0.31], [x, 0.37, 0.2], 0.024, 6); k.bar('post', [x, 0.37, 0.2], [x, 0.97, 0.385], 0.024, 6);
    k.bar('post', [x, -0.3, -0.24], [x, 0.41, -0.27], 0.024, 6); k.bar('post', [x, -0.3, 0.34], [x, 0.39, 0.19], 0.024, 6);
  }
}
function logFrame(k) { // four trunks laid round a tree
  for (const s of [-1, 1]) { log(k, -1.32, s * 1.02, 1.32, s * 1.02, 0.2, 0.27); log(k, s * 1.02, -0.86, s * 1.02, 0.86, 0.22, 0.27); }
}
function mastRamp(k) { // the great climbing frame: a timber ramp that rises between eight pairs of masts, ropes in between
  const deck = (u) => 0.35 + ((u + 8.5) / 17) * 2.6, mast = (u) => 9.55 + 0.315 * u, tilt = Math.atan(2.6 / 17), N = 8;
  k.box('beamW', 17 / Math.cos(tilt), 0.09, 1.5, 0, deck(0), 0, { rz: tilt });
  for (let i = 0; i < N; i++) {
    const u = -7.4 + i * 2.05;
    for (const s of [-1, 1]) {
      const v = s * 0.98;
      k.box('beamW', 0.17, mast(u) + 0.4, 0.17, u, mast(u) / 2 - 0.2, v);
      if (k.hi) k.box('beamW', 0.13, deck(u) + 1.35, 0.13, u + 0.95, (deck(u) + 0.95) / 2, s * 0.84);
      if (i < N - 1) k.bar('beamW', [u, deck(u) + 1.0, s * 0.86], [u + 2.05, deck(u + 2.05) + 1.0, s * 0.86], 0.05, 6);
      if (k.hi && i < N - 1) k.bar('beamW', [u, deck(u) + 0.5, s * 0.86], [u + 2.05, deck(u + 2.05) + 0.5, s * 0.86], 0.04, 5);
    }
    if (!k.hi) continue;
    k.box('beamW', 0.14, 0.16, 2.3, u, deck(u) - 0.13, 0);
    k.bar('ironD', [u, mast(u) - 0.15, -0.98], [u, mast(u) - 0.15, 0.98], 0.02, 5);
    for (let y = deck(u) + 1.7; y < mast(u) - 0.6; y += 0.75) k.bar('ironD', [u, y, -0.98], [u, y, 0.98], 0.012, 4);
    if (i < N - 1) for (const s of [-1, 1]) k.bar('ironD', [u, mast(u) - 0.3, s * 0.98], [u + 2.05, deck(u + 2.05) + 1.1, s * 0.9], 0.012, 4);
    if (i % 2) k.box('beamW', 1.5, 0.08, 0.9, u, 0.55, (i % 4 === 1 ? 1 : -1) * 1.65, { rz: 0.12 });
    if (i % 2) for (const q of [-0.6, 0.6]) k.box('beamW', 0.14, 1.1, 0.14, u + q, 0.3, (i % 4 === 1 ? 1 : -1) * 1.65);
  }
}
function avenueLamp(k) { // a grey mast over the avenue: a long bent blade carries the light
  k.cyl('poleG', 0.08, 0.1, 5.9, 0, 6.95, 0, 14, true);
  k.cyl('poleG', 0.125, 0.145, 4.1, 0, 2.05, 0, 14);
  k.tube('poleG', [[0, 9.15, 0.02], [0, 9.55, -0.55], [0, 9.8, -1.3]], 0.045, 8, 6);
  const n = k.hi ? 6 : 2;
  for (let i = 0; i < n; i++) { const f = (j) => [9.62 + 0.42 * Math.sin((j / n) * 1.5), 0.05 - (3 * j) / n], [a, b] = [f(i), f(i + 1)]; k.box('poleG', 0.26, 0.085, Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.02, 0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { rx: Math.atan2(b[0] - a[0], a[1] - b[1]) }); }
  k.box('lens', 0.18, 0.012, 0.9, 0, 9.965, -2.3, { rx: 0.06 });
}
function avenueLampP(k) { // the same with a poster frame at its back, readable from both ways along the street (the poster is blank)
  avenueLamp(k);
  for (const y of [2.72, 4.18]) k.box('poleG', 0.1, 0.05, 1.12, 0, y, 0.66);
  k.box('poleG', 0.13, 1.5, 0.98, 0, 3.45, 0.7, { r: 0.03 });
  for (const s of [-1, 1]) { k.box('white', 0.006, 1.34, 0.84, s * 0.066, 3.45, 0.7); k.box('posterBl', 0.006, 0.8, 0.76, s * 0.07, 3.66, 0.7); }
}
function signTree(k) { // Quai de Belgique: four signs on one pole, an arrow to the parking of the bikes
  k.cyl('galv', 0.035, 0.035, 3.75, 0, 1.87, 0, 10, true);
  const disc = (mat, r, y, z) => k.add(new THREE.CircleGeometry(r, k.hi ? 24 : 8).rotateY(Math.PI).translate(0, y, z), mat);
  const plate = (y, h) => k.box('galv', 0.5, h, 0.03, 0, y, -0.045, { r: 0.01 });
  plate(3.55, 0.8); disc('flagRd', 0.23, 3.7, -0.063); disc('white', 0.165, 3.7, -0.066); k.box('white', 0.44, 0.2, 0.004, 0, 3.32, -0.062);
  plate(2.35, 0.95); disc('flagRd', 0.23, 2.56, -0.063); disc('blue', 0.18, 2.56, -0.066); k.box('flagRd', 0.36, 0.045, 0.003, 0, 2.56, -0.069, { rz: 0.785 }); k.box('white', 0.44, 0.36, 0.004, 0, 2.1, -0.062);
  disc('galv', 0.28, 1.6, -0.05); disc('blue', 0.26, 1.6, -0.053);
  k.box('white', 0.03, 0.44, 0.003, 0, 1.6, -0.056);
  k.add(new THREE.CircleGeometry(0.28, k.hi ? 24 : 8).translate(0, 1.6, -0.02), 'galv');
  k.box('galv', 1.2, 0.42, 0.03, -0.64, 3, -0.045); k.box('white', 0.86, 0.36, 0.004, -0.72, 3, -0.062); k.box('blue', 0.24, 0.36, 0.004, -0.17, 3, -0.062);
  if (!k.hi) return;
  k.box('galv', 0.3, 0.3, 0.028, -1.24, 3, -0.045, { rz: Math.PI / 4 });
  k.box('white', 0.045, 0.25, 0.003, -0.11, 3, -0.066); k.box('white', 0.12, 0.13, 0.003, -0.17, 3.06, -0.066); k.box('blue', 0.055, 0.05, 0.003, -0.165, 3.06, -0.069); // P
  for (const [x, w] of [[-0.45, 0.17], [-0.7, 0.2], [-0.95, 0.17]]) { k.box('black', w, 0.03, 0.003, x, 3, -0.066); for (const s of [-1, 1]) k.box('black', 0.06, 0.06, 0.003, x + s * w * 0.42, 2.96, -0.066, { rz: 0.785 }); }
  for (const [x, y, w, h] of [[0.025, 3.7, 0.022, 0.16], [0.06, 3.77, 0.07, 0.022], [0.055, 3.7, 0.05, 0.022], [0.06, 3.63, 0.07, 0.022], // 3
    [-0.03, 3.7, 0.022, 0.16], [-0.09, 3.7, 0.022, 0.16], [-0.06, 3.77, 0.05, 0.022], [-0.06, 3.63, 0.05, 0.022], [0, 3.32, 0.34, 0.06], [0, 2.17, 0.24, 0.08], [0, 2.0, 0.34, 0.04]]) k.box('black', w, h, 0.003, x, y, -0.069);
}
function slipRails(k) { // two rails let into the concrete of the slip
  for (const s of [-1, 1]) k.hi ? k.box('brushed', 0.06, 0.05, 9.4, s * 0.29, -0.022, 0) : k.add(new THREE.PlaneGeometry(0.06, 9.4).rotateX(-Math.PI / 2).translate(s * 0.29, 0.003, 0), 'brushed');
}
function portPavilion(k) { // lift and stairs of the car park under the square: a glass roof over a clad room and an open stair
  const W = 12.3, D = 9.6, U = -4.7, Q = -0.7, F = 3.3; // the room: U..Q, -F..F
  for (const s of [-1, 1]) { k.box('white', W, 0.26, 0.1, 0, 3.22, s * D / 2); k.box('white', 0.1, 0.26, D, s * W / 2, 3.22, 0); }
  const nx = k.hi ? 8 : 1, nz = k.hi ? 5 : 1;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.box('paneG', W / nx - (k.hi ? 0.05 : 0.1), 0.03, D / nz - (k.hi ? 0.05 : 0.1), ((i + 0.5) / nx - 0.5) * W, 3.3, ((j + 0.5) / nz - 0.5) * D);
  if (k.hi) { for (let i = 1; i < nx; i++) k.box('white', 0.06, 0.12, D, (i / nx - 0.5) * W, 3.22, 0); for (let j = 1; j < nz; j++) k.box('white', W, 0.09, 0.05, 0, 3.25, (j / nz - 0.5) * D); }
  k.box('cladG', Q - U, 3.6, 2 * F, (U + Q) / 2, 1.35, 0);
  for (let y = 0.55; y < 3 && k.hi; y += 0.52) k.box('joint', Q - U + 0.012, 0.018, 2 * F + 0.012, (U + Q) / 2, y, 0);
  for (const z of [-1.65, 1.55]) { // lift head and air outlet on the roof
    k.box('cladG', 2.9, 1.4, 2.35, -2.8, 4.0, z); k.box('white', 3.0, 0.08, 2.45, -2.8, 4.72, z);
    if (k.hi) for (let i = 0; i < 5; i++) k.box('joint', 2.912, 0.03, 2.362, -2.8, 3.6 + i * 0.22, z);
  }
  k.box('brushed', 0.03, 2.15, 1.15, Q + 0.012, 1.075, -1.9); k.box('joint', 0.034, 2.15, 0.015, Q + 0.013, 1.075, -1.9); // the lift
  k.box('blue', 0.03, 0.42, 0.42, Q + 0.012, 2.6, -1.9);
  for (const x of [2.3, 5.45]) for (const s of [-1, 1]) k.cyl('poleG', 0.07, 0.07, 3.5, x, 1.45, s * 3.55, 10, true);
  // the stair: kerb, railing, treads that go down into the dark (one cannot get in)
  const a = -0.1, b = 5.1, h = 2.9;
  for (const s of [-1, 1]) k.box('castC', b - a, 0.55, 0.16, (a + b) / 2, -0.03, s * h);
  k.box('castC', 0.16, 0.55, 2 * h, b, -0.03, 0);
  const n = k.hi ? 14 : 3;
  for (let i = 0; i < n; i++) k.box(i < n * 0.3 ? 'joint' : i < n * 0.6 ? 'shadeG' : 'black', (b - a) / n - (k.hi ? 0.03 : 0), 0.02, 2 * h - 0.15, a + ((b - a) * (i + 0.5)) / n, 0.03 - i * 0.0012, 0);
  k.box('black', b - a, 0.012, 2 * h, (a + b) / 2, 0.008, 0);
  for (const y of k.hi ? [0.45, 0.62, 0.79, 0.96, 1.12] : [0.6, 1.12]) {
    const r = y > 1 ? 0.025 : 0.01;
    for (const s of [-1, 1]) k.bar('poleG', [a, y, s * h], [b, y, s * h], r, 6);
    k.bar('poleG', [b, y, -h], [b, y, h], r, 6);
  }
  for (let i = 0; i <= 4 && k.hi; i++) { for (const s of [-1, 1]) k.box('poleG', 0.04, 0.95, 0.04, a + ((b - a) * i) / 4, 0.65, s * h); k.box('poleG', 0.04, 0.95, 0.04, b, 0.65, h * (i / 2 - 1)); }
}

export const QUAY_MODELS = { portalBollard, steelBin, wingLamp, bannerRed: bannerMast('flagRd'), bannerBlue: bannerMast('flagBl'), monolith, tubeLamp, quayMast, flagCube, discLamp, zoneSign, posterFrame,
  whiteCabinet, arcBench, logBench, longBench, logFrame, mastRamp, avenueLamp, avenueLampP, signTree, slipRails, portPavilion };
