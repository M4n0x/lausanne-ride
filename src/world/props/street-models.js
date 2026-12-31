// The small things of the street (kinds and sizes: parks.js; places: pipeline/props/objects.py). Facing -z, origin on the ground;
// what hangs on a wall has its back at z = 0. Plain colours, no logos; the lettering is in text.js.
import * as THREE from 'three';

export const STREET_MATERIALS = {
  signBlue: ['#1b4fb4', 0.4, 0], taxiY: ['#f3c21a', 0.4, 0], shareRed: ['#c4161c', 0.4, 0], hikeY: ['#f6c400', 0.45, 0], boxGreen: ['#2f7a3d', 0.5, 0.1], ringGreen: ['#4f8559', 0.45, 0.1], paperB: ['#1d5fa8', 0.45, 0.1], tinG: ['#4a9d98', 0.45, 0.1], heartG: ['#1c8a4a', 0.45, 0],
  blockGrey: ['#96948d', 0.9, 0], camGrey: ['#b9bcba', 0.5, 0.2], gateIron: ['#2c3230', 0.5, 0.5], screen: ['#8fb6d8', 0.2, 0, 0, 0.35], evWhite: ['#eceeee', 0.35, 0],
  columnStone: ['#b9b09d', 0.9, 0], poster: ['#d9a441', 0.7, 0], globe: ['#f4f3ee', 0.3, 0, 0, 0.45],
};
const POSTERS = ['paperB', 'evWhite', 'poster', 'anthracite', 'signBlue', 'evWhite', 'shareRed', 'evWhite'];
function posterColumn(k) { // old column for posters: a stepped foot, the pasted drum, a moulded roof of stone with a ball
  k.lathe('columnStone', [[0.86, -0.2], [0.86, 0.12], [0.61, 0.32]], 8, true);
  const r = 0.605, y0 = 0.32, y1 = 2.66;
  for (let i = 0; i < 8; i++) { // sheets side by side round it, in two rows of their own height
    const m = y0 + (y1 - y0) * [0.46, 0.4, 0.55, 0.5][i % 4];
    for (const [a, b, c] of [[y0, m, POSTERS[i]], [m, y1, POSTERS[(i * 3 + 2) % 8]]]) k.sheet(c, r, a, b, (i / 8) * Math.PI * 2, Math.PI / 4, 2);
  }
  k.lathe('columnStone', [[0.61, 2.66], [0.67, 2.7], [0.64, 3.0], [0.85, 3.13], [0.85, 3.22], [0.46, 3.55], [0.1, 3.72]], 10);
  k.ball('columnStone', 0.14, 0, 3.86, 0, 6);
}
function globeLamp(k) { // two white globes on a slim mast
  k.lathe('gateIron', [[0.12, 1.0], [0.1, 1.14], [0.042, 1.3], [0.036, 3.32]], 6);
  k.tube('gateIron', [[-0.3, 3.44, 0], [-0.28, 3.3, 0], [0.28, 3.3, 0], [0.3, 3.44, 0]], 0.02, 5, 3);
  for (const s of [-1, 1]) k.ball('globe', 0.21, s * 0.3, 3.64, 0, 8);
}
function twinGlobe(k) { // Esplanade de Montbenon: two large white globes on the arms of a mast (size and places: laser of 2025; globes as on its balustrade, assumed)
  k.lathe('gateIron', [[0.11, -0.3], [0.11, 0.42], [0.06, 0.5], [0.048, 3.1]], 6);
  k.tube('gateIron', [[-0.79, 3.12, 0], [-0.76, 2.98, 0], [0.76, 2.98, 0], [0.79, 3.12, 0]], 0.028, 5, 3);
  for (const s of [-1, 1]) k.ball('globe', 0.31, s * 0.79, 3.36, 0, 8);
}
function sandwichBoard(k) { // two boards leaning together, a sheet on either side
  for (const s of [-1, 1]) {
    k.box('gateIron', 0.62, 1.04, 0.025, 0, 0.5, s * 0.15, { rx: s * -0.24, r: 0.005 }); k.box('evWhite', 0.54, 0.84, 0.012, 0, 0.55, s * 0.158, { rx: s * -0.24 });
    if (k.hi) k.box('shareRed', 0.4, 0.2, 0.012, 0, 0.78, s * 0.112, { rx: s * -0.24 }); if (k.hi) k.box('anthracite', 0.4, 0.05, 0.012, 0, 0.5, s * 0.18, { rx: s * -0.24 });
  }
}
const post = (k, h, r = 0.03, mat = 'galv') => k.cyl(mat, r, r, h + 0.3, 0, h / 2 - 0.15, 0, 10);

function boomGate(k) { // the arm is up, over the way at +x
  k.box('evWhite', 0.34, 1.35, 0.3, 0, 0.375, 0, { r: 0.03 }); k.box('pRed', 0.345, 0.1, 0.305, 0, 0.86, 0);
  const a = 1.42, at = (t) => [0.05 + Math.cos(a) * t, 0.95 + Math.sin(a) * t, -0.2];
  k.cyl('galv', 0.05, 0.05, 0.1, 0.05, 0.95, -0.17, 8);
  for (let i = 0; i < 7; i++) k.bar(i % 2 ? 'pRed' : 'evWhite', at(i * 0.5 - 0.3), at(i * 0.5 + 0.2), 0.035, 6);
}
function gateLeaf(k) { // one leaf, open: from its post at the edge of the drive back into the yard
  k.box('gateIron', 0.1, 1.75, 0.1, 0, 0.6, 0); k.box('gateIron', 0.12, 0.03, 0.12, 0, 1.485, 0);
  for (const y of [0.12, 0.7, 1.28]) k.box('gateIron', 0.035, 0.05, 0.93, 0, y, 0.52);
  k.box('gateIron', 0.04, 1.25, 0.04, 0, 0.69, 0.98);
  for (let i = 1; i < (k.hi ? 8 : 4); i++) k.box('gateIron', 0.016, 1.16, 0.016, 0, 0.7, 0.05 + i * (k.hi ? 0.116 : 0.23));
}
function cycleFrame(k) {
  k.tube('galv', [[-0.38, -0.2, 0], [-0.38, 0.9, 0], [-0.3, 1, 0], [0.3, 1, 0], [0.38, 0.9, 0], [0.38, -0.2, 0]], 0.025, 11, 5);
  k.box('evWhite', 0.74, 0.09, 0.02, 0, 0.62, 0); for (const x of [-0.24, 0.02, 0.28]) k.box('pRed', 0.13, 0.092, 0.023, x, 0.62, 0);
}
const concreteBlock = (k) => k.box('blockGrey', 1, 0.75, 0.5, 0, 0.225, 0, { r: 0.05 });
function board(k, h, w, bh, mat) { post(k, h); k.box(mat, w, bh, 0.08, 0, h - bh / 2, 0); }
const carParkSign = (k) => { for (const x of [-0.3, 0.3]) k.cyl('galv', 0.03, 0.03, 3.2, x, 1.3, 0, 8); k.box('signBlue', 0.9, 1.2, 0.05, 0, 2.3, -0.045, { r: 0.01 }); };
const taxiSign = (k) => { board(k, 2.75, 0.7, 0.3, 'taxiY'); k.box('anthracite', 0.2, 0.42, 0.13, 0, 1.4, -0.07, { r: 0.02 }); k.box('steelB', 0.1, 0.1, 0.02, 0, 1.47, -0.137); };
const carShareSign = (k) => { board(k, 2.3, 0.5, 0.5, 'shareRed'); };
const wcSign = (k) => board(k, 2.45, 0.4, 0.4, 'signBlue');
function chargePost(k) {
  k.box('evWhite', 0.42, 1.8, 0.28, 0, 0.7, 0, { r: 0.04 }); k.box('heartG', 0.425, 0.12, 0.285, 0, 1.38, 0); k.box('screen', 0.2, 0.13, 0.01, 0, 1.18, -0.143);
  for (const s of [-1, 1]) { k.box('black', 0.05, 0.1, 0.08, s * 0.225, 0.95, 0); k.tube('black', [[s * 0.24, 0.92, 0], [s * 0.29, 0.4, -0.02], [s * 0.25, 0.3, 0.06], [s * 0.21, 0.62, 0.1]], 0.014, 6, 4); }
}
/** The city's column for charging cars: a light-grey box on a slim dark post, two coiled cables, a plate of concrete (street photos of 2024). */
function evPost(k) {
  k.box('blockGrey', 0.42, 0.35, 0.42, 0, -0.13, 0); k.box('anthracite', 0.09, 1.32, 0.07, 0, 0.7, 0); k.box('camGrey', 0.3, 0.4, 0.18, 0, 1.5, 0, { r: 0.02 }); k.box('black', 0.13, 0.13, 0.03, 0, 1.52, -0.1);
  const coil = k.hi ? Array.from({ length: 9 }, (_, i) => [i % 2 ? 0.05 : 0.027, 0.28 + i * 0.131]) : [[0.04, 0.28], [0.04, 1.33]];
  for (const s of [-1, 1]) { const g = new THREE.LatheGeometry(coil.map(([r, y]) => new THREE.Vector2(r, y)), 4).translate(s * 0.075, 0, -0.075); k.add(g, 'black'); }
}
function evCabinet(k) { k.box('camGrey', 0.9, 1.4, 0.4, 0, 0.45, 0); k.box('camGrey', 0.96, 0.05, 0.46, 0, 1.175, 0); if (k.hi) for (const x of [-0.44, 0, 0.44]) k.box('anthracite', 0.01, 1.02, 0.004, x, 0.6, -0.201); }
/** The second charger of the same station: a broad dark box on a post, on its front signs, a small screen and a sheet; at each end a thick cable that hangs down in a loop to its plug. */
function evBoard(k) {
  k.box('anthracite', 0.2, 1.3, 0.1, 0, 0.5, 0); k.box('anthracite', 0.74, 0.6, 0.2, 0, 1.4, 0, { r: 0.03 });
  const sheet = (w, h, x, y, mat = 'evWhite') => k.add(new THREE.PlaneGeometry(w, h).rotateY(Math.PI).translate(x, y, -0.103), mat);
  if (k.hi) { for (const x of [-0.29, 0.29]) for (let i = 0; i < 4; i++) sheet(0.07, 0.07, x, 1.6 - i * 0.13); for (const x of [-0.1, 0, 0.1]) sheet(0.08, 0.08, x, 1.4); sheet(0.34, 0.09, 0, 1.28); sheet(0.09, 0.09, 0, 1.56, 'screen'); }
  for (const s of [-1, 1]) { k.box('black', 0.05, 0.16, 0.08, s * 0.4, 1.36, 0); k.tube('black', [[s * 0.42, 1.3, 0], [s * 0.47, 0.5, -0.04], [s * 0.43, 0.16, -0.02], [s * 0.39, 0.5, 0.05], [s * 0.36, 1.12, 0.06]], 0.018, 9, 4); }
}
function bandPost(k) { // black, four white bands that shine back
  k.lathe('black', [[0.085, -0.2], [0.085, 1.04], [0.001, 1.06]], 9); for (const y of k.hi ? [0.56, 0.69, 0.82, 0.95] : [0.755]) k.cyl('evWhite', 0.089, 0.089, k.hi ? 0.075 : 0.4, 0, y, 0, 9, true);
}
function repairPost(k) { // a stand to hang the bicycle on, tools on wires, a pump
  k.box('signBlue', 0.24, 1.75, 0.16, 0, 0.6, 0, { r: 0.03 }); for (const s of [-1, 1]) k.bar('steelB', [0, 1.36, -0.02], [s * 0.3, 1.3, -0.12], 0.018, 6);
  if (k.hi) for (let i = 0; i < 4; i++) k.box('steelB', 0.012, 0.16, 0.012, -0.08 + i * 0.04, 0.98, -0.09);
  k.cyl('steelB', 0.03, 0.03, 0.6, 0.2, 0.35, 0, 8); k.tube('black', [[0.2, 0.08, -0.03], [0.26, 0.3, -0.12], [0.18, 0.75, -0.06]], 0.01, 5, 4); k.box('black', 0.18, 0.03, 0.03, 0.2, 0.67, 0);
}
function airPost(k) {
  k.cyl('steelB', 0.085, 0.085, 1.4, 0, 0.4, 0, 14); k.cyl('signBlue', 0.09, 0.09, 0.2, 0, 1.0, 0, 14); k.box('black', 0.26, 0.035, 0.035, 0, 1.13, 0);
  k.tube('black', [[0.08, 0.85, 0], [0.2, 0.5, -0.06], [0.1, 0.25, -0.08], [0.09, 0.6, -0.04]], 0.011, 6, 4);
}
function cashMachine(k) { // the plate stands a hand's breadth before the wall, the screen and the shelf in it
  k.box('steelB', 0.8, 1.15, 0.07, 0, 1.3, -0.025); k.box('signBlue', 0.8, 0.17, 0.08, 0, 1.79, -0.03);
  k.box('anthracite', 0.56, 0.74, 0.015, 0, 1.27, -0.063); k.box('screen', 0.32, 0.25, 0.01, -0.06, 1.44, -0.072);
  k.box('steelB', 0.5, 0.03, 0.12, 0, 1.13, -0.1); if (!k.hi) return; k.box('steel', 0.18, 0.12, 0.02, -0.08, 1.2, -0.075); k.box('black', 0.26, 0.025, 0.012, -0.05, 0.99, -0.072); k.box('heartG', 0.09, 0.04, 0.02, 0.2, 1.42, -0.073);
}
function defibBox(k) { k.box('evWhite', 0.36, 0.42, 0.18, 0, 1.4, -0.09, { r: 0.03 }); k.box('heartG', 0.26, 0.26, 0.01, 0, 1.42, -0.184); k.box('evWhite', 0.16, 0.045, 0.006, 0, 1.42, -0.19); k.box('evWhite', 0.045, 0.16, 0.006, 0, 1.42, -0.19); k.box('heartG', 0.3, 0.2, 0.012, 0, 1.85, -0.006); }
function parcelLocker(k) {
  k.box('swissYellow', 2.4, 2.3, 0.62, 0, 0.95, 0, { r: 0.02 }); k.box('anthracite', 2.5, 0.06, 0.72, 0, 2.13, -0.03);
  for (let i = 0; i < 5; i++) for (let j = 0; j < (k.hi ? 3 : 1); j++) if (i !== 2) k.box('evWhite', 0.42, k.hi ? 0.6 : 1.9, 0.012, -0.94 + i * 0.47, k.hi ? 0.42 + j * 0.64 : 1.05, -0.312);
  k.box('anthracite', 0.4, 1.9, 0.014, 0, 1.05, -0.312); k.box('screen', 0.26, 0.2, 0.01, 0, 1.4, -0.322);
}
function ringBollard(k) { // painted steel, a round cap over four rings (Rue Saint-Martin, street photos of 2024, laser 2025; w28)
  k.lathe('ringGreen', k.hi ? [[0.065, 0], [0.065, 0.46], ...[0.485, 0.535, 0.585].flatMap((y) => [[0.077, y], [0.064, y + 0.025]]), [0.077, 0.64], [0.05, 0.69], [0.001, 0.7]] : [[0.068, 0], [0.07, 0.67], [0.001, 0.7]], k.hi ? 8 : 5);
}
function newsBox(k) { for (const x of [-0.17, 0.17]) k.box('anthracite', 0.04, 0.5, 0.3, x, 0.15, 0); k.box('paperB', 0.44, 0.75, 0.4, 0, 0.75, 0, { r: 0.03 }); k.box('evWhite', 0.34, 0.42, 0.012, 0, 0.82, -0.203); k.box('anthracite', 0.36, 0.03, 0.03, 0, 0.56, -0.21); }
function wastePost(k) { // over a buried container: a slim column of steel with a turning drum for the bags (aerial 2023, laser 2025: 0.88 m high; w28)
  k.box('steelB', 0.5, 0.62, 0.5, 0, 0.31, 0); k.add(new THREE.CylinderGeometry(0.25, 0.25, 0.5, k.hi ? 18 : 8).rotateZ(Math.PI / 2).translate(0, 0.62, 0), 'steelB');
  k.box('anthracite', 0.52, 0.02, 0.52, 0, 0.01, 0); if (!k.hi) return;
  k.box('anthracite', 0.42, 0.012, 0.02, 0, 0.6, -0.248); k.box('black', 0.3, 0.025, 0.03, 0, 0.72, -0.24); k.box('evWhite', 0.2, 0.13, 0.006, 0, 0.38, -0.253); k.box('boxGreen', 0.2, 0.04, 0.007, 0, 0.44, -0.2535);
}
function wasteBell(k) { // the same with a round lid of concrete and a dome of steel, 1.28 m high (the communes east of the city; laser 2025)
  k.add(new THREE.CircleGeometry(0.8, k.hi ? 24 : 10).rotateX(-Math.PI / 2).translate(0, 0.035, 0), 'concrete'); k.lathe('steelB', [[0.34, 0], [0.34, 0.92], [0.28, 1.13], [0.15, 1.24], [0.001, 1.28]], k.hi ? 14 : 7);
  k.box('anthracite', 0.36, 0.2, 0.08, 0, 0.92, -0.31); if (k.hi) k.box('evWhite', 0.24, 0.24, 0.01, 0, 0.55, -0.338);
}
function chest(k, mat, w, h, d) { // a chest of sheet metal with a sloping lid and a flap
  k.box(mat, w, h * 0.82, d, 0, h * 0.41 + 0.04, 0); k.box(mat, w * 0.98, 0.05, d * 1.02, 0, h * 0.92, 0.01, { rx: -0.16 }); if (k.hi) k.box('evWhite', w * 0.6, h * 0.2, 0.012, 0, h * 0.42, -d / 2 - 0.005); k.box('anthracite', w * 0.55, h * 0.12, 0.03, 0, h * 0.72, -d / 2 - 0.01);
}
const clothesBin = (k) => chest(k, 'paperB', 1.5, 1.5, 1.05), tinBin = (k) => chest(k, 'tinG', 0.75, 1.22, 0.75);
function wheelBin(k) { // 770 litres on four wheels, a grey lid
  k.box('recGrey', 1.28, 0.92, 0.7, 0, 0.66, 0); k.box('anthracite', 1.36, 0.09, 0.8, 0, 1.2, 0, { rx: -0.07 }); k.box('recGrey', 1.36, 0.06, 0.8, 0, 1.13, 0); for (const x of k.hi ? [-0.5, 0.5] : []) k.box('black', 0.06, 0.18, 0.6, x, 0.09, 0);
}
function dogBags(k) { post(k, 1.45, 0.025); k.box('boxGreen', 0.26, 0.42, 0.13, 0, 1.2, -0.07, { r: 0.02 }); k.box('evWhite', 0.15, 0.13, 0.006, 0, 1.28, -0.137); k.box('black', 0.1, 0.03, 0.006, 0, 1.08, -0.137); k.box('boxGreen', 0.32, 0.5, 0.26, 0, 0.62, -0.12, { r: 0.03 }); k.box('black', 0.2, 0.06, 0.006, 0, 0.8, -0.252); }
function hikePost(k) { // yellow signposts of the walking routes, the white plate with the name of the place on top
  post(k, 2.6); k.box('evWhite', 0.5, 0.13, 0.02, 0, 2.48, -0.04);
  for (const [y, s] of [[2.28, 1], [2.1, -1], [1.92, 1]]) {
    k.box('hikeY', 0.52, 0.14, 0.02, s * 0.16, y, -0.04); k.box('hikeY', 0.1, 0.1, 0.02, s * 0.42, y, -0.04, { rz: Math.PI / 4 });
    if (k.hi) for (const [d, w] of [[0.03, 0.34], [-0.03, 0.26]]) k.box('black', w, 0.022, 0.004, s * 0.12, y + d, -0.052);
  }
}
function hospitalPost(k) { // the guide pillars of the hospital: white, a blue head, lines of directions
  k.box('evWhite', 0.6, 2.5, 0.12, 0, 0.95, 0, { r: 0.01 }); k.box('signBlue', 0.605, 0.32, 0.125, 0, 2.02, 0);
  for (const s of [-1, 1]) for (let i = 0; i < (k.hi ? 5 : 0); i++) k.box(i % 3 ? 'anthracite' : 'signBlue', 0.3 + ((i * 5) % 3) * 0.06, 0.045, 0.004, -0.06 * s, 1.7 - i * 0.17, s * 0.061);
}
function speedCamera(k) { k.cyl('camGrey', 0.19, 0.19, 2.8, 0, 1.1, 0, 12); for (const y of [1.55, 1.95, 2.3]) { k.cyl('black', 0.193, 0.193, 0.2, 0, y, 0, 12, true); } k.cyl('camGrey', 0.05, 0.19, 0.06, 0, 2.53, 0, 12); }
function beachShower(k) { k.cyl('galv', 0.6, 0.6, 0.12, 0, 0, 0, 12); k.cyl('steelB', 0.05, 0.05, 2.25, 0, 1.12, 0.1, 12); k.tube('steelB', [[0, 2.2, 0.1], [0, 2.3, 0.05], [0, 2.3, -0.18]], 0.02, 6, 5); k.cyl('steelB', 0.09, 0.05, 0.05, 0, 2.26, -0.2, 12); k.cyl('steelB', 0.02, 0.02, 0.05, 0, 1.1, 0.03, 8); }

export const STREET_MODELS = { boomGate, gateLeaf, cycleFrame, concreteBlock, carParkSign, taxiSign, carShareSign, wcSign, chargePost, evPost, evCabinet, evBoard, bandPost, ringBollard, repairPost, airPost, cashMachine, defibBox, parcelLocker, newsBox, wastePost, wasteBell, clothesBin, tinBin, wheelBin, dogBags, hikePost,
  hospitalPost, speedCamera, beachShower, posterColumn, globeLamp, twinGlobe, sandwichBoard };
