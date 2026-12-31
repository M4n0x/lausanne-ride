// Single things of small places, as street photos of 2024 and the aerial photo of 2023 show them (w21; kinds and sizes: parks.js; places: pipeline/props/places.json).
// Facing -z, origin on the ground, k = kit(hi). Plain colours, no brand, no copied poster.
import * as THREE from 'three';

export const SPOT_MATERIALS = { ivy: ['#33482a', 0.85, 0], ivyL: ['#4a6236', 0.85, 0], tubB: ['#26272a', 0.7, 0], boulder: ['#54443f', 0.95, 0, 2], hutWood: ['#c39c70', 0.85, 0, 2], hutWoodD: ['#a88055', 0.88, 0, 2],
  washPink: ['#a9877b', 0.95, 0], washBrown: ['#7c564a', 0.95, 0], gateGreen: ['#2f9b67', 0.5, 0.1] };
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

// Avenue de Beaumont (w20x): what keeps the through traffic out, after street photos of 2024; heights from the laser of 2025
const WASH = 0.42;      // half the width of a block over its flat sides
const block = (k, mat, y, top, half, cut) => { // a column of washed concrete with its corners cut off: half its width over the flat sides, how far the cuts reach; its upper edge bevelled
  const P = [[-half, -half + cut], [-half + cut, -half], [half - cut, -half], [half, -half + cut], [half, half - cut], [half - cut, half], [-half + cut, half], [-half, half - cut]], q = 1 - 0.025 / half, v = [];
  const ring = (k.hi ? [[1, y], [1, top - 0.03], [q, top]] : [[1, y], [1, top]]).map(([f, h]) => P.map(([x, z]) => [x * f, h, z * f]));
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; for (let r = 1; r < ring.length; r++) { const a = ring[r - 1], b = ring[r]; v.push(a[i], b[i], b[j], a[i], b[j], a[j]); } if (i > 0 && i < 7) { const T = ring.at(-1); v.push(T[0], T[j], T[i]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length * 2), 2)); g.computeVertexNormals(); k.add(g, mat);
};
const washBlock = (k) => block(k, 'washPink', -0.3, 0.95, WASH, WASH * (2 - Math.SQRT2));
/** A plate of a block: white with black bars that slope down to the side one passes on (s: 1 at +x, on the left of who comes towards it, -1 at -x); w × h, its foot at y0, its middle at x; it looks to -z, on the far side of the block (z > 0) to +z. */
function bars(k, w, h, y0, x, z, s) {
  const y1 = y0 + h, bar = 0.14, black = (P) => (z < 0 ? k.plate('black', P, z - 0.012) : k.add(new THREE.ShapeGeometry(new THREE.Shape(P.map((p) => new THREE.Vector2(...p)))).translate(0, 0, z + 0.012), 'black'));
  if (k.hi) k.box('evWhite', w, h, 0.014, x, y0 + h / 2, z); else k.add(new THREE.PlaneGeometry(w, h).rotateY(z < 0 ? Math.PI : 0).translate(x, y0 + h / 2, z + Math.sign(z) * 0.007), 'evWhite');
  const cut = (P, y, f) => P.flatMap((a, i) => { const b = P[(i + 1) % P.length], da = f * (a[1] - y), db = f * (b[1] - y), at = a[0] + ((b[0] - a[0]) * da) / (da - db); return [...(da >= 0 ? [a] : []), ...(da * db < 0 ? [[at, y]] : [])]; });
  for (let c = y0 - w / 2; c < y1 + w / 2; c += 2 * bar) {
    const P = cut(cut([[-w / 2, c + (s * w) / 2], [w / 2, c - (s * w) / 2], [w / 2, c - (s * w) / 2 + bar], [-w / 2, c + (s * w) / 2 + bar]], y0, 1), y1, -1);
    if (P.length > 2) black(P.map(([a, b]) => [a + x, b]));
  }
}
const stripes = (h, s) => (k) => bars(k, 0.33, h, 0.045, 0, -WASH - 0.007, s);
const signPole = (k) => k.cyl('galv', 0.03, 0.03, 3.2, 0, 1.3, 0, 8);      // (its boards: text.js, panels.js)
/** At the mouth of a 30 zone, facing who rides in: two green posts on a block, a green square on its corner between their heads (at one the posts end bare), a grid of green wire that carries the boards (text.js); on the side one passes a striped plate before and behind. */
const zoneGate = (s, square = true) => (k) => {
  block(k, 'washBrown', -0.3, 0.92, 0.29, 0.127); for (const z of [-0.33, 0.33]) bars(k, 0.2, 0.78, 0.11, 0.265 * s, z, s); k.box('gateGreen', 0.02, 0.95, 0.03, 0.365 * s, 0.44, -0.315);
  for (const x of [-0.25, 0.25]) k.box('gateGreen', 0.05, 2.28, 0.04, x, 2.03, 0);
  for (const y of [1.15, 2.86]) k.box('gateGreen', 0.45, 0.04, 0.03, 0, y, 0);
  if (square) k.box('gateGreen', 0.37, 0.37, 0.026, 0, 3.125, 0, { rz: Math.PI / 4 });
  if (!k.hi) return;
  const wire = (w, h, x, y) => { for (const r of [0, Math.PI]) k.add(new THREE.PlaneGeometry(w, h).rotateY(r).translate(x, y, 0), 'gateGreen'); };
  for (let i = 1; i < 25; i++) wire(0.45, 0.006, 0, 1.17 + i * 0.067); for (const x of [-0.18, -0.09, 0, 0.09, 0.18]) wire(0.006, 1.67, x, 2.005);
};
const gateBlock = (k) => { block(k, 'washBrown', -0.3, 0.92, 0.29, 0.127); bars(k, 0.27, 0.78, 0.11, -0.09, -0.3, 1); };      // a second block beside a gate (Avenue Montagibert)
function payBox(k) { // the machine that serves a whole street: a grey cabinet under a pale sloping lid, the P on its left, a dark recess on its right
  k.box('camGrey', 0.54, 1.72, 0.38, 0, 0.76, 0, { r: 0.02 }); k.box('alu', 0.58, 0.05, 0.46, 0, 1.66, 0, { rx: -0.14 });
  k.box('signBlue', 0.13, 0.2, 0.012, 0.15, 1.36, -0.192); k.box('black', 0.17, 0.28, 0.012, -0.13, 1.33, -0.192);
  if (k.hi) { k.box('evWhite', 0.014, 0.09, 0.004, 0.17, 1.38, -0.2); k.box('evWhite', 0.045, 0.014, 0.004, 0.153, 1.42, -0.2); k.box('evWhite', 0.045, 0.014, 0.004, 0.153, 1.382, -0.2); k.box('evWhite', 0.014, 0.05, 0.004, 0.132, 1.4, -0.2); k.box('anthracite', 0.4, 0.02, 0.01, 0, 0.98, -0.192); }
}

export const SPOT_MODELS = { ivyTub, loungeSeat, arrowBlock, boulder, timberHut, liftGate, washBlock, stripesL: stripes(0.86, 1), stripesR: stripes(0.86, -1), stripesLowL: stripes(0.5, 1), stripesLowR: stripes(0.5, -1), signPole, gateBlock, zoneGateBareL: zoneGate(1, false), zoneGateL: zoneGate(1), zoneGateR: zoneGate(-1), payBox };
