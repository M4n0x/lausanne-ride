// Single things of small places, as street photos of 2024 and the aerial photo of 2023 show them (w21; kinds and sizes: parks.js; places: pipeline/props/places.json).
// Facing -z, origin on the ground, k = kit(hi). Plain colours, no brand, no copied poster.
import * as THREE from 'three';

export const SPOT_MATERIALS = { ivy: ['#33482a', 0.85, 0], ivyL: ['#4a6236', 0.85, 0], tubB: ['#26272a', 0.7, 0], boulder: ['#54443f', 0.95, 0, 2], hutWood: ['#c39c70', 0.85, 0, 2], hutWoodD: ['#a88055', 0.88, 0, 2] };
const tuft = (k, mat, x, y, z, rx, ry) => k.add(new THREE.SphereGeometry(1, k.hi ? 6 : 4, k.hi ? 4 : 3).scale(rx, ry, rx).translate(x, y, z), mat);

function ivyTub(k) { // Avenue Benjamin-Constant: a black tub, ivy hanging over its rim, a few bare rods
  k.cyl('tubB', 0.46, 0.4, 0.9, 0, 0.35, 0, 10, true);
  tuft(k, 'ivy', 0, 0.82, 0, 0.55, 0.26);
  for (let i = 0; i < (k.hi ? 5 : 3); i++) { const a = i * (k.hi ? 1.26 : 2.1) + 0.4; tuft(k, i % 2 ? 'ivyL' : 'ivy', Math.cos(a) * 0.42, 0.72 - (i % 3) * 0.09, Math.sin(a) * 0.42, 0.22, 0.27); }
  if (k.hi) for (let i = 0; i < 4; i++) { const a = i * 1.57; k.bar('rust', [Math.cos(a) * 0.08, 0.9, Math.sin(a) * 0.08], [Math.cos(a) * 0.36, 1.55 + (i % 3) * 0.17, Math.sin(a) * 0.36], 0.009, 3); }
}
function loungeSeat(k) { // the same place: a low deck of weathered planks to lie on, its back leaning away
  k.box('anthracite', 1.36, 0.42, 1.02, 0, 0.14, 0);
  const n = k.hi ? 5 : 1, w = 1.1 / n, b = 0.62 / (k.hi ? 3 : 1);
  for (let i = 0; i < n; i++) k.box('logW', 1.46, 0.045, w - (k.hi ? 0.012 : 0), 0, 0.375, -0.55 + (i + 0.5) * w);
  for (let i = 0; i < (k.hi ? 3 : 1); i++) { const t = (i + 0.5) * b; k.box('logW', 1.46, b - (k.hi ? 0.012 : 0), 0.045, 0, 0.4 + t * 0.87, 0.5 + t * 0.5, { rx: 0.52 }); }
  k.box('anthracite', 1.36, 0.5, 0.04, 0, 0.6, 0.72, { rx: 0.52 });
}
function arrowBlock(k) { // a block of concrete at the tip of an island, black and white arrows on its face, a post in it with two round signs
  k.box('blockGrey', 0.68, 1.12, 0.68, 0, 0.42, 0);
  k.box('black', 0.32, 0.66, 0.012, 0.1, 0.56, -0.346);
  if (k.hi) for (const y of [0.38, 0.6, 0.82]) for (const s of [-1, 1]) k.box('evWhite', 0.19, 0.07, 0.006, 0.1 + s * 0.075, y, -0.355, { rz: s * 0.7 });
  k.cyl('galv', 0.03, 0.03, 2.6, 0.05, 2.2, 0.05, 8);
  const disc = (mat, r, y, z) => k.add(new THREE.CircleGeometry(r, k.hi ? 16 : 7).rotateY(Math.PI).translate(0.05, y, z), mat);
  disc('flagRd', 0.25, 3.2, 0.012); disc('blue', 0.19, 3.2, 0.008); k.box('flagRd', 0.4, 0.05, 0.003, 0.05, 3.2, 0.006, { rz: 0.785 }); k.box('blue', 0.4, 0.26, 0.02, 0.05, 2.7, 0.01);
}
function boulder(k) { k.add(new THREE.IcosahedronGeometry(1, k.hi ? 1 : 0).scale(0.72, 0.42, 0.46).rotateZ(0.08).translate(0, 0.2, 0), 'boulder'); }

function timberHut(k) { // Quai de Belgique: a shed of raw boards on the parking strip, five panels to the road, a white sheet for a roof, a crate at its end; no window, no sign
  const w = 4.7, d = 2.3, h = 2.55;
  k.box('hutWood', w - 0.06, h + 0.2, d - 0.06, 0, h / 2 - 0.1, 0);
  for (let i = 0; i < 5; i++) {
    const x = (i - 2) * 0.93, n = k.hi ? 4 : 1;
    for (let j = 0; j < n; j++) k.box(i % 2 ? 'hutWoodD' : 'hutWood', 0.9, (h - 0.05) / n - 0.025, 0.03 + ((i * 3 + j * 5) % 4) * 0.012, x, 0.03 + (j + 0.5) * (h - 0.05) / n, -d / 2 + 0.01);
  }
  if (k.hi) for (const s of [-1, 1]) for (let j = 1; j < 4; j++) k.box('hutWoodD', 0.012, 0.018, d - 0.1, s * (w / 2 - 0.03), j * 0.62, 0);
  k.box('evWhite', w + 0.2, 0.05, d + 0.22, 0, h + 0.06, 0, { rx: -0.02 });
  k.box('hutWood', 0.62, 0.9, 0.7, -w / 2 - 0.4, 0.4, -0.75);
}
function liftGate(k) { // the drive to the Tribunal fédéral, both ways shut: a kerbed island, two boxes, two white arms, the box for the card
  k.box('basinRim', 5.7, 0.42, 0.6, 0, -0.07, 0);
  for (const [x, z, len] of [[-1.15, 3.83, 1], [-0.45, -3.83, -1]]) {
    k.box('goalRed', 0.32, 1.12, 0.36, x, 0.56, 0);
    k.box('evWhite', 0.05, 0.1, 3.6, x + 0.19, 1.02, len * 1.97);
    k.cyl('evWhite', 0.035, 0.05, 1.25, x + 0.19, 0.4, z, 5);
  }
  k.box('evWhite', 0.36, 1.75, 0.3, 1.41, 0.87, 0); k.box('screen', 0.2, 0.16, 0.012, 1.41, 1.3, -0.153);
  k.cyl('galv', 0.03, 0.03, 2.3, 2.15, 1.05, 0, 5); k.add(new THREE.CircleGeometry(0.24, k.hi ? 16 : 7).rotateY(Math.PI / 2).translate(2.19, 1.95, 0), 'flagRd');
}

export const SPOT_MODELS = { ivyTub, loungeSeat, arrowBlock, boulder, timberHut, liftGate };
