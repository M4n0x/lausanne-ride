// The bus shelters after open street photos (Panoramax and KartaView, 2018 to 2025: Délices, Elysée, Musée Olympique, Jurigoz, Beaulieu-Jomini, Bourdonnière, Verney). Measures and
// how the parts go together: shelter-plan.js. Facing -z, the floor at 0; plinths and posts run on into the ground. The clear glass is a mesh of its own (index.js), the lettering in text.js.
// City type: panes of frosted turquoise glass on slim brackets over a dark blue box girder, two round columns, a bench of blond slats between them, end walls with a steel plate
// below, a back wall of glass on a plinth of cast stone. Guessed: the canopy at the Place Chauderon and the small roofs at the Avenue Ruchonnet (from laser and aerial photo only).
import * as THREE from 'three';
import { CITY, PULLY, UNIT } from './shelter-plan.js';

export const SHELTER_MATERIALS = {
  roofGlass: ['#7badae', 0.14, 0, 0, 0.3], girder: ['#3d4863', 0.5, 0.25], bracket: ['#4a4f52', 0.5, 0.5], castStone: ['#cfcabb', 0.85, 0], groove: ['#8a8577', 0.9, 0], frameSteel: ['#8b9194', 0.42, 0.6],
  blond: ['#c8985b', 0.55, 0], deskDark: ['#2a2f31', 0.4, 0.2], deskFace: ['#e2e6e3', 0.35, 0], lime: ['#9bc81f', 0.4, 0], perfBlue: ['#30409a', 0.45, 0.2], sedum: ['#86714e', 0.95, 0], roofGrey: ['#c9ccca', 0.5, 0.2],
};

/** A bar of one cross-section P [[z, y] …] (convex) from x0 to x1. */
function prism(k, mat, P, x0, x1) {
  const pos = [], c = [0, 1].map((i) => P.reduce((m, q) => m + q[i] / P.length, 0));
  const tri = (a, b, d, n) => {
    const u = b.map((v, i) => v - a[i]), w = d.map((v, i) => v - a[i]), x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    pos.push(...a, ...(x[0] * n[0] + x[1] * n[1] + x[2] * n[2] > 0 ? [...b, ...d] : [...d, ...b]));
  };
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], n = [0, (a[1] + b[1]) / 2 - c[1], (a[0] + b[0]) / 2 - c[0]], at = (x, q) => [x, q[1], q[0]];
    tri(at(x0, a), at(x0, b), at(x1, b), n); tri(at(x0, a), at(x1, b), at(x1, a), n);
    if (i > 1) for (const [x, s] of [[x0, -1], [x1, 1]]) tri(at(x, P[0]), at(x, P[i - 1]), at(x, a), [s, 0, 0]);
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  k.add(g, mat);
}

/** The middle of the roof's glass at v; its underside is a centimetre lower. */
const roofAt = (v) => CITY.high - CITY.tilt * v;
const panes = (k, u0, u1, n, w) => { // (from afar one sheet)
  const m = k.hi ? n : 1, p = (u1 - u0) / m;
  for (let i = 0; i < m; i++) k.box('roofGlass', p - (k.hi ? 0.018 : 0), 0.018, w, u0 + (i + 0.5) * p, CITY.high, 0, { rx: CITY.tilt });
};
function bracket(k, u, w) { // under each joint: a flat bar from behind the front edge to the girder, a fin on under it
  if (!k.hi) return;
  const R = w / 2, a = -R + 0.16, b = R - 1.3;
  prism(k, 'bracket', [[a, roofAt(a) - 0.012], [a, roofAt(a) - 0.075], [b, roofAt(b) - 0.1], [b, roofAt(b) - 0.012]], u - 0.022, u + 0.022);
  prism(k, 'frameSteel', [[b - 0.04, roofAt(b) - 0.09], [b + 0.02, roofAt(b) - 0.17], [b + 0.42, roofAt(b) - 0.2]], u - 0.02, u + 0.02);
}
function girder(k, u0, u1, R) {
  prism(k, 'girder', [[R - 1.35, roofAt(R - 1.35) - 0.012], [R - 1.35, roofAt(R - 1.35) - 0.095], [R - 0.3, 2.27], [R - 0.13, 2.34], [R - 0.13, roofAt(R - 0.13) - 0.012]], u0, u1);
  if (k.hi) for (const d of [0.034, 0.056, 0.078]) k.box('bracket', u1 - u0 - 0.1, 0.007, 0.006, (u0 + u1) / 2, roofAt(R - 1.35) - d, R - 1.352);       // louvres in its thin edge
}
/** The two round tubes along the rear edge, seen at both ends. */
function tubes(k, u0, u1, R) {
  if (!k.hi) return;
  for (const [y, z, r] of [[2.465, R - 0.055, 0.062], [2.4, R - 0.2, 0.036]]) k.add(new THREE.CylinderGeometry(r, r, u1 - u0, 10).rotateZ(Math.PI / 2).translate((u0 + u1) / 2, y, z), 'camGrey');
}
function backWall(k, u0, u1, R, joints) {
  const m = (u0 + u1) / 2, l = u1 - u0;
  k.box('castStone', l, CITY.plinth + CITY.base, 0.5, m, (CITY.plinth - CITY.base) / 2, R - 0.3);
  if (k.hi) for (const y of [0.12, 0.27, 0.42]) k.box('groove', l + 0.006, 0.02, 0.506, m, y, R - 0.3);
  k.box('frameSteel', l, 0.06, 0.05, m, CITY.frame - 0.03, R - CITY.glass);
  if (k.hi) for (const u of joints) k.box('frameSteel', 0.035, CITY.frame - CITY.plinth - 0.05, 0.04, u, (CITY.frame + CITY.plinth) / 2 - 0.03, R - CITY.glass);
}
function endWall(k, u, R) {
  const a = R - CITY.front, b = R - CITY.glass, m = (a + b) / 2, d = b - a;
  for (const z of [a, b]) k.box('frameSteel', 0.05, CITY.frame + CITY.base, 0.05, u, (CITY.frame - CITY.base) / 2, z);
  k.box('frameSteel', 0.05, 0.06, d, u, CITY.frame - 0.03, m); k.box('frameSteel', 0.052, 0.05, d, u, 0.595, m);
  k.box('frameSteel', 0.026, 0.88, d, u, 0.13, m);
}
const strip = (k, u, R, w = 0.2) => k.box('white', 0.024, 1.6, w, u, 1.4, R - CITY.front + 0.14);
/** Four seats of slats between two columns. */
function seat(k, u, R, l = CITY.seat) {
  for (const e of [-1, 1]) k.cyl('camGrey', 0.11, 0.11, 2.32 + CITY.base, u + e * (l / 2 + 0.13), (2.32 - CITY.base) / 2, R - CITY.column, 14, true);
  if (!k.hi) { k.box('blond', l, 0.1, 0.48, u, 0.42, R - 1.03); k.box('blond', l, 0.46, 0.05, u, 0.76, R - 0.76, { rx: 0.14 }); return; }
  for (let i = 0; i < 4; i++) k.box('blond', l, 0.03, 0.098, u, 0.455 - i * 0.006, R - 1.17 + i * 0.112);
  for (const [y, z, rx] of [[0.425, 1.262, 1.0], [0.34, 1.285, 1.6]]) k.box('blond', l, 0.03, 0.09, u, y, R - z, { rx });
  for (let i = 0; i < 4; i++) k.box('blond', l, 0.1, 0.026, u, 0.565 + i * 0.112, R - 0.79 + i * 0.016, { rx: 0.14 });
  k.box('bracket', l - 0.1, 0.05, 0.4, u, 0.405, R - 1.0);
  for (let i = 0; i <= 4; i++) k.box('frameSteel', 0.012, 0.44, 0.03, u - l / 2 + (i * l) / 4, 0.74, R - 0.752, { rx: 0.14 });
  for (const e of [-l / 2 + 0.02, 0, l / 2 - 0.02]) k.tube('frameSteel', [[u + e, 0.43, R - 1.26], [u + e, 0.6, R - 1.24], [u + e, 0.62, R - 1.0], [u + e, 0.47, R - 0.93]], 0.014, 8, 4);
}
/** The board with the map beside the right end and the white band with the name over the back glass. */
function board(k, L, R, v = CITY.glass) {
  if (k.hi) k.box('frameSteel', 0.66, 1.04, 0.045, L - 1.05, 1.5, R - v - 0.024);
  k.box('white', 1.7, 0.25, 0.014, L - 2.8, 2.02, R - v - 0.032);
}
/** Ticket machine and bin of steel, outside the right end, each on the ground of its own (they stand on a slope as well). */
function shelterDesk(k) {
  k.box('deskDark', 0.7, 2.2, 0.5, 0.02, 0.8, -0.6, { r: 0.015 }); k.box('camGrey', 0.74, 0.05, 0.55, 0.02, 1.92, -0.61); k.box('deskFace', 0.6, 1.5, 0.012, 0.02, 1.08, -0.855);
  if (k.hi) {
    k.box('girder', 0.2, 0.05, 0.006, 0.16, 1.78, -0.864); k.box('paperB', 0.16, 0.2, 0.006, 0.2, 1.24, -0.864); k.box('camGrey', 0.24, 0.24, 0.006, 0.06, 0.9, -0.864); k.box('bracket', 0.13, 0.12, 0.012, -0.15, 0.62, -0.864);
    for (const [x, y, w, h] of [[0.06, 1.24, 0.06, 0.2], [-0.17, 1.6, 0.1, 0.05], [-0.17, 1.24, 0.09, 0.2], [-0.15, 0.71, 0.13, 0.03]]) k.box('lime', w, h, 0.007, x, y, -0.8645);
    for (let i = 0; i < 6; i++) k.box('camGrey', 0.1, 0.022, 0.006, -0.17, 1.52 - i * 0.032, -0.864);
  }
  k.add(new THREE.CylinderGeometry(0.23, 0.23, 1.38, k.hi ? 16 : 6).translate(0.73, 0.39, -0.6), 'steelB');
  if (k.hi) { k.box('black', 0.2, 0.09, 0.03, 0.73, 0.92, -0.822); k.box('swissYellow', 0.05, 0.16, 0.012, 0.65, 0.7, -0.827); k.add(new THREE.CylinderGeometry(0.236, 0.236, 0.03, 16).translate(0.73, 1.07, -0.6), 'frameSteel'); }
}

const four = (w) => (k) => {
  const L = 3.4, R = w / 2, e = L - CITY.end;
  panes(k, -L, L, 4, w); for (let i = 0; i <= 4; i++) bracket(k, Math.max(-L + 0.05, Math.min(L - 0.05, (i - 2) * CITY.pane)), w);
  girder(k, -L + 0.1, L - 0.1, R); tubes(k, -L + 0.04, L - 0.04, R);
  backWall(k, -e, e, R, [-1.7, 0, 1.7]); k.box('castStone', CITY.stub, CITY.plinth + CITY.base, 0.5, -e - CITY.stub / 2, (CITY.plinth - CITY.base) / 2, R - 0.3);
  if (k.hi) for (const y of [0.12, 0.27, 0.42]) k.box('groove', CITY.stub, 0.02, 0.506, -e - CITY.stub / 2 - 0.003, y, R - 0.3);
  endWall(k, -e, R); endWall(k, e, R); strip(k, e, R); seat(k, 0, R); board(k, L, R);
};
const bay = (w) => (k) => {
  const p = CITY.pane / 2, R = w / 2;
  panes(k, -p, p, 1, w); bracket(k, -p + 0.03, w); girder(k, -p, p, R); tubes(k, -p, p, R); backWall(k, -p, p, R, [-p]);
};
const endRight = (w) => (k) => { bracket(k, -0.05, w); endWall(k, -CITY.end, w / 2); strip(k, -CITY.end, w / 2); };
function shelterEndLeft(k) { // (from the rear edge of the roof)
  endWall(k, CITY.end, 0); k.box('castStone', 0.45, CITY.plinth + CITY.base, 0.5, -0.225, (CITY.plinth - CITY.base) / 2, -0.3);
  if (k.hi) for (const y of [0.12, 0.27, 0.42]) k.box('groove', 0.45, 0.02, 0.506, -0.228, y, -0.3);
}

function shelterPully(k) { // the Avenue Général-Guisan: the same panes on tapering brackets of steel, flat posts with round holes, a bench and a roll of blue perforated sheet
  const L = 3.5, R = 1, e = L - PULLY.end, at = [-e, -PULLY.pane, 0, PULLY.pane, e];
  panes(k, -L, L, 4, 2);
  for (const u of at) {
    prism(k, 'frameSteel', [[-R + 0.12, roofAt(-R + 0.12) - 0.012], [-R + 0.12, roofAt(-R + 0.12) - 0.04], [R - 0.62, 2.24], [R - 0.38, 2.24], [R - 0.38, roofAt(R - 0.38) - 0.012]], u - 0.015, u + 0.015);
    k.box('frameSteel', 0.04, 2.3 + CITY.base, 0.24, u, (2.3 - CITY.base) / 2, R - PULLY.post);
    if (k.hi) for (let i = 0; i < 6; i++) for (const f of [-1, 1]) k.add(new THREE.CircleGeometry(0.055, 8).rotateY((f * Math.PI) / 2).translate(u + f * 0.022, 0.72 + i * 0.25, R - PULLY.post), 'deskDark');
  }
  if (k.hi) k.bar('frameSteel', [-L + 0.05, roofAt(-0.55) - 0.1, -0.55], [L - 0.05, roofAt(-0.55) - 0.1, -0.55], 0.034, 8);
  k.bar('camGrey', [-e, 2.32, R - 0.72], [e, 2.32, R - 0.72], 0.075, 10); if (k.hi) k.bar('perfBlue', [-e, 2.12, R - 0.66], [e, 2.12, R - 0.66], 0.026, 6);
  for (const u of [-e, e]) {
    k.box('castStone', 0.26, PULLY.plinth + CITY.base, 1.12, u, (PULLY.plinth - CITY.base) / 2, R - 0.88); if (k.hi) k.box('groove', 0.266, 0.02, 1.126, u, 0.24, R - 0.88);
    k.box('frameSteel', 0.045, PULLY.frame - PULLY.plinth, 0.045, u, (PULLY.frame + PULLY.plinth) / 2, R - PULLY.front); k.box('frameSteel', 0.045, 0.05, 0.98, u, PULLY.frame, R - 0.91);
  }
  k.box('white', 0.024, 1.68, 0.25, e, 1.36, R - PULLY.front + 0.17);
  k.box('castStone', 2 * e, 0.34 + CITY.base, 0.12, 0, (0.34 - CITY.base) / 2, R - 0.42); k.box('frameSteel', 2 * e, 0.05, 0.04, 0, 2.2, R - 0.42);
  k.box('perfBlue', 5.2, 0.035, 0.42, 0, 0.46, R - 0.86); k.box('perfBlue', 5.2, 0.05, 0.03, 0, 0.44, R - 1.07);
  k.add(new THREE.CylinderGeometry(0.1, 0.1, 5.2, k.hi ? 12 : 5).rotateZ(Math.PI / 2).translate(0, 0.88, R - 0.68), 'perfBlue');
  if (k.hi) { for (const u of [-PULLY.pane, 0, PULLY.pane]) prism(k, 'deskDark', [[R - 1.0, 0.44], [R - 0.6, 0.44], [R - 0.6, 0.12]], u - 0.012, u + 0.012); for (const u of [-1.3, 1.3]) k.tube('frameSteel', [[u, 0.46, R - 1.05], [u, 0.66, R - 1.0], [u, 0.64, R - 0.76]], 0.016, 6, 4); }
  k.box('frameSteel', 0.94, 0.94, 0.04, L - 1.05, 1.5, R - 0.43); k.box('white', 1.6, 0.25, 0.014, L - 2.625, 2.02, R - 0.436);
}
function shelterSmall(k) { // a light-grey roof with two ridges, its beam at the back longer than itself
  const L = 2.1, R = 0.75;
  k.box('roofGrey', 2 * L, 0.07, 2 * R, 0, 2.585, 0); if (k.hi) for (const u of [-0.7, 0.7]) k.box('roofGrey', 0.05, 0.05, 2 * R, u, 2.64, 0);
  k.box('camGrey', 5.3, 0.16, 0.14, 0, 2.52, R - 0.12);
  for (const u of [-L + 0.15, L - 0.15]) { for (const z of [-R + 0.12, R - 0.12]) k.box('frameSteel', 0.06, 2.55 + CITY.base, 0.06, u, (2.55 - CITY.base) / 2, z); k.box('frameSteel', 0.03, 0.05, R - 0.1, u, 0.15, R / 2); }
  k.box('frameSteel', 2 * L - 0.3, 0.05, 0.04, 0, 0.15, R - 0.12); k.box('frameSteel', 2 * L - 0.3, 0.05, 0.04, 0, 2.3, R - 0.12);
  for (let i = 0; i < (k.hi ? 3 : 1); i++) k.box('blond', 2.4, 0.035, k.hi ? 0.11 : 0.36, -0.3, 0.46, k.hi ? R - 0.52 + i * 0.125 : R - 0.4);
  for (const u of [-1.2, 0.6]) k.box('frameSteel', 0.05, 0.46 + CITY.base, 0.3, u, (0.44 - CITY.base) / 2, R - 0.4);
  k.box('white', 1.6, 0.25, 0.014, 0, 2.08, R - 0.15);
}
function shelterTray(k) { // two planted trays in white frames on two forked posts
  const L = UNIT / 2 - 0.05, R = 1.45, y = CITY.high - 0.055;      // (its height is that of the planting)
  for (const z of [-R + 0.05, R - 0.05]) k.box('white', 2 * L, 0.2, 0.1, 0, y + 0.02, z);
  for (const u of [-L + 0.06, L - 0.06, ...(k.hi ? [0] : [])]) k.box('white', 0.12, u ? 0.2 : 0.19, 2 * R - 0.2, u, y + 0.02, 0);
  k.box('sedum', 2 * L - 0.2, 0.05, 2 * R - 0.2, 0, y + 0.03, 0); k.box('white', 2 * L - 0.1, 0.04, 2 * R - 0.12, 0, y - 0.06, 0);
  for (const e of [-1, 1]) {
    const u = e * 0.33 * UNIT;
    k.box('white', 0.16, 1.75 + CITY.base, 0.16, u, (1.75 - CITY.base) / 2, 0.2);
    for (const z of [-1.15, 1.2]) prism(k, 'white', [[0.12, 1.6], [0.28, 1.6], [z + 0.07, y - 0.07], [z - 0.07, y - 0.07]], u - 0.06, u + 0.06);
  }
}

export const SHELTER_MODELS = {
  shelterFour: four(2.1), shelterFourDeep: four(2.75), shelterBay: bay(2.1), shelterBayDeep: bay(2.75), shelterEndRight: endRight(2.1), shelterEndRightDeep: endRight(2.75), shelterEndLeft,
  shelterSeat: (k) => seat(k, 0, 0), shelterBoard: (k) => board(k, 0, 0), shelterDesk, shelterPully, shelterSmall, shelterTray,
};
