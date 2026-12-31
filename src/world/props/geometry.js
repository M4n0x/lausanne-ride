// Street-furniture models. Real sizes, smooth round parts, bevelled boxes. All face -z at heading 0,
// origin on the ground. Every vertex carries color (tint), surf = (roughness, metalness, texture layer,
// emissive) and uv in metres / tile, so one material draws everything.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PARK_MODELS, PARK_MATERIALS } from './park-models.js';
import { SHELTER_MODELS, SHELTER_MATERIALS } from './shelter-models.js';
import { FOUNTAIN_POOLS, FOUNTAIN_WATER } from './fountain-models.js';

export const LAYER = { none: 0, wood: 1, limestone: 2, rubble: 3 };
export const TILE = [1, 0.9, 1.6, 2.4];

/** [hex, roughness, metalness, layer, emissive] */
const M = {
  champagne: ['#b7ad9c', 0.38, 0.75], anthracite: ['#3b3e42', 0.55, 0.4], bronze: ['#7b765f', 0.5, 0.55], steel: ['#8f9497', 0.42, 0.8], concrete: ['#dbd9d2', 0.75, 0],
  swissYellow: ['#f7c600', 0.32, 0.1], recGreen: ['#2f5d3a', 0.5, 0.3], recGrey: ['#777d80', 0.45, 0.6], hydrant: ['#b0231c', 0.38, 0.2],
  post: ['#2b2f31', 0.42, 0.75], galv: ['#868c8e', 0.45, 0.85], black: ['#141516', 0.55, 0.4],
  wood: ['#ffffff', 0.62, 0, 1], stone: ['#ffffff', 0.78, 0, 2], stoneD: ['#b9b6ae', 0.85, 0, 2],
  floor: ['#7d8068', 0.05, 0], foam: ['#cfdde0', 0.3, 0], brass: ['#a8853a', 0.35, 1],
  lens: ['#fff1cc', 0.3, 0, 0, 0.55], glow: ['#ffd590', 0.4, 0, 0, 0.5], red: ['#a8201a', 0.4, 0.1],
  green: ['#2f4a33', 0.5, 0.2], cream: ['#d8ceb4', 0.85, 0], wine: ['#7c2a26', 0.85, 0], leafU: ['#2e4a36', 0.85, 0],
  white: ['#e4e3df', 0.4, 0], blue: ['#1f5aa6', 0.35, 0], yellow: ['#f2bf14', 0.4, 0], tyre: ['#191919', 0.9, 0],
  
  soil: ['#3b2a1c', 0.95, 0], leaf: ['#4f6b2c', 0.8, 0], leaf2: ['#647d35', 0.8, 0], flower: ['#b8324a', 0.7, 0],
  terra: ['#8d877b', 0.8, 0, 2], alu: ['#b4b7b8', 0.35, 0.9], rattan: ['#8a6a44', 0.7, 0],
  ...PARK_MATERIALS,
  ...SHELTER_MATERIALS,
  bikeA: ['#35566e', 0.35, 0.5], bikeB: ['#7a2b22', 0.35, 0.5], bikeC: ['#1d1f21', 0.35, 0.5],
};

function finish(geo, mat) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const [hex, rough, metal, layer = 0, emissive = 0] = M[mat];
  const n = g.attributes.position.count, p = g.attributes.position, nor = g.attributes.normal;
  const c = new THREE.Color(hex);
  const col = new Float32Array(n * 3), surf = new Float32Array(n * 4), uv = new Float32Array(n * 2);
  const t = TILE[layer];
  for (let i = 0; i < n; i++) {
    c.toArray(col, i * 3);
    surf.set([rough, metal, layer, emissive], i * 4);
    const ax = Math.abs(nor.getX(i)), ay = Math.abs(nor.getY(i)), az = Math.abs(nor.getZ(i));
    const [u, v] = ay > ax && ay > az ? [p.getX(i), p.getZ(i)] : ax > az ? [p.getZ(i), p.getY(i)] : [p.getX(i), p.getY(i)];
    uv[i * 2] = u / t; uv[i * 2 + 1] = v / t;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('surf', new THREE.BufferAttribute(surf, 4));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Part factory for one level of detail (hi = near). */
/** A box whose edges are rounded off by r: six faces, one strip per edge that shades from one face to the next, eight corners (44 triangles;
 *  RoundedBoxGeometry draws the same with 108). */
export function softBox(w, h, d, r) {
  const H = [w / 2, h / 2, d / 2], q = Math.min(r, ...H), P = [], N = [];
  const at = (s, f) => s.map((v, i) => v * (i === f ? H[i] : H[i] - q));             // the corner s (three signs) of the face across axis f
  const tri = (V, out) => { const [a, b, c] = V.map(([s, f]) => at(s, f)), u = b.map((v, i) => v - a[i]), v = c.map((e, i) => e - a[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const [s, f] of n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0 ? V : [V[0], V[2], V[1]]) { P.push(...at(s, f)); N.push(...[0, 1, 2].map((i) => (i === f ? s[i] : 0))); } };
  const quad = (a, b, c, e, out) => { tri([a, b, c], out); tri([a, c, e], out); };
  for (let f = 0; f < 3; f++) for (const s of [-1, 1]) {
    const c = (x, y) => { const v = [0, 0, 0]; v[f] = s; v[(f + 1) % 3] = x; v[(f + 2) % 3] = y; return [v, f]; }, out = [0, 0, 0]; out[f] = s;
    quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), out);
  }
  for (let e = 0; e < 3; e++) for (const s of [-1, 1]) for (const t of [-1, 1]) {      // the edge along axis e, between the faces across the two others
    const f = (e + 1) % 3, g = (e + 2) % 3, c = (x) => { const v = [0, 0, 0]; v[e] = x; v[f] = s; v[g] = t; return v; }, out = [0, 0, 0]; out[f] = s; out[g] = t;
    quad([c(-1), f], [c(1), f], [c(1), g], [c(-1), g], out);
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri([[[x, y, z], 0], [[x, y, z], 1], [[x, y, z], 2]], [x, y, z]);
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
  return o;
}

function kit(hi) {
  const parts = [];
  const add = (g, mat) => { parts.push(finish(g, mat)); return g; };
  const seg = (n) => (hi ? n : Math.max(4, n >> 2));
  return {
    hi,
    add,
    cyl(mat, rt, rb, h, x, y, z, n = 16, open = false) { add(new THREE.CylinderGeometry(rt, rb, h, seg(n), 1, open).translate(x, y, z), mat); },
    box(mat, w, h, d, x, y, z, { r = 0, rx = 0, ry = 0, rz = 0 } = {}) {
      const g = hi && r > 0.0125 ? softBox(w, h, d, r) : new THREE.BoxGeometry(w, h, d);      // (w20: an edge rounded by a centimetre shows from nowhere on a saddle, and costs 32 triangles)
      g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
      add(g, mat);
    },
    ball(mat, r, x, y, z, n = 12, sy = 1) { add(new THREE.SphereGeometry(r, seg(n), Math.max(3, seg(n) >> 1)).scale(1, sy, 1).translate(x, y, z), mat); },
    tube(mat, pts, r, n = 16, radial = 8) {
      const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'catmullrom', 0.15);
      add(new THREE.TubeGeometry(curve, seg(n), r, hi ? radial : 3), mat);
    },
    bar(mat, a, b, r, n = 8) {
      const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va), len = d.length();
      const g = new THREE.CylinderGeometry(r, r, len, seg(n), 1, true);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      g.translate(...va.addScaledVector(d, len / 2).toArray());
      add(g, mat);
    },
    lathe(mat, profile, n, flat = false) {
      let g = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), hi ? n : Math.max(6, n >> 1)).toNonIndexed();
      if (flat) g.computeVertexNormals();
      add(g, mat);
    },
    /** a sheet round a drum: from angle a on, `w` wide */
    sheet(mat, r, y0, y1, a, w, n = 3) { add(new THREE.CylinderGeometry(r, r, y1 - y0, hi ? n : 1, 1, true, a, w).translate(0, (y0 + y1) / 2, 0), mat); },
    disc(mat, r, y, n = 24) { add(new THREE.CircleGeometry(r, seg(n)).rotateX(-Math.PI / 2).translate(0, y, 0), mat); },
    /** flat polygon in the xy plane facing -z */
    plate(mat, pts, z) {
      const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(-x, y)));
      add(new THREE.ShapeGeometry(s).rotateY(Math.PI).translate(0, 0, z), mat);
    },
    done: () => mergeGeometries(showing(parts).filter(Boolean)),
  };
}

// ------------------------------------------------------------------ lighting
function lampTall(k) { // 8 m LED head on a tapered galvanised mast
  k.cyl('galv', 0.12, 0.13, 0.5, 0, 0.25, 0, 16);
  k.cyl('galv', 0.055, 0.095, 7.4, 0, 4.2, 0, 16, true);
  k.tube('galv', [[0, 7.85, 0], [0, 8.02, -0.12], [0, 8.08, -0.7]], 0.038, 10);
  k.box('post', 0.3, 0.09, 0.62, 0, 8.08, -0.98, { r: 0.04 });
  k.box('lens', 0.22, 0.02, 0.44, 0, 8.028, -1.0);
  if (k.hi) k.box('black', 0.07, 0.22, 0.012, 0, 1.0, -0.088);
}
function lampStreet(k) { // 4.5 m post-top
  k.cyl('post', 0.09, 0.11, 0.7, 0, 0.35, 0);
  k.cyl('post', 0.045, 0.065, 3.7, 0, 2.5, 0, 14, true);
  k.cyl('post', 0.27, 0.12, 0.14, 0, 4.43, 0, 20);
  k.cyl('lens', 0.2, 0.2, 0.05, 0, 4.34, 0, 20);
  k.cyl('post', 0.05, 0.28, 0.09, 0, 4.545, 0, 20);
}
function lampBowl(k) { // slim dark post under a flat black bowl, lit from inside (Rue du Petit-Chêne, photos of 2022 and 2023)
  k.cyl('post', 0.075, 0.085, 0.9, 0, 0.45, 0, 12);
  k.cyl('post', 0.05, 0.06, 3.5, 0, 2.6, 0, 12, true);
  k.lathe('post', [[0.06, 4.2], [0.1, 4.28], [0.36, 4.5], [0.37, 4.56], [0.2, 4.6], [0.0, 4.62]], 18);
  k.cyl('lens', 0.15, 0.09, 0.05, 0, 4.24, 0, 12);
}
function lanternHead(k, x, y, z) {
  k.cyl('post', 0.15, 0.09, 0.03, x, y - 0.2, z, 6);
  k.cyl('glow', 0.155, 0.095, 0.34, x, y - 0.015, z, 6);
  for (let i = 0; i < 6 && k.hi; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 2;
    k.bar('black', [x + Math.cos(a) * 0.096, y - 0.19, z + Math.sin(a) * 0.096], [x + Math.cos(a) * 0.157, y + 0.155, z + Math.sin(a) * 0.157], 0.009, 5);
  }
  k.cyl('post', 0.05, 0.22, 0.13, x, y + 0.22, z, 6);
  k.ball('post', 0.035, x, y + 0.31, z, 8);
}
function lampHeritage(k) {
  k.lathe('post', [[0.17, 0], [0.16, 0.12], [0.1, 0.2], [0.085, 0.7], [0.1, 0.76], [0.055, 0.86], [0.038, 3.1], [0.06, 3.16], [0.03, 3.3]], 16);
  lanternHead(k, 0, 3.52, 0);
}
function lanternWall(k) { // origin on the facade at ground level, arm towards -z
  k.box('post', 0.16, 0.34, 0.025, 0, 3.55, -0.012, { r: 0.008 });
  k.tube('post', [[0, 3.6, -0.02], [0, 3.86, -0.18], [0, 3.9, -0.42]], 0.016, 10, 6);
  k.tube('post', [[0, 3.42, -0.02], [0, 3.52, -0.2], [0, 3.8, -0.3]], 0.011, 8, 5);
  lanternHead(k, 0, 3.5, -0.42);
  k.bar('black', [0, 3.82, -0.42], [0, 3.9, -0.42], 0.008);
}

// ------------------------------------------------------------------ seating & small furniture
function bench(k) {
  for (let i = 0; i < 4; i++) k.box('wood', 1.8, 0.035, 0.095, 0, 0.452, -0.19 + i * 0.112, { r: 0.012 });
  for (let i = 0; i < 3; i++) k.box('wood', 1.8, 0.095, 0.032, 0, 0.6 + i * 0.115, 0.21 + i * 0.028, { r: 0.012, rx: 0.23 });
  for (const x of [-0.78, 0.78]) {
    k.tube('post', [[x, 0, -0.2], [x, 0.42, -0.18], [x, 0.43, 0.16], [x, 0.9, 0.28]], 0.024, 20, 8);
    k.bar('post', [x, 0, 0.26], [x, 0.43, 0.14], 0.024);
    // legs run on below the frame so the downhill feet still reach a sloping pavement (pipeline: <= 0.3 m relief)
    k.bar('post', [x, -0.35, -0.2], [x, 0.01, -0.2], 0.024, 6);
    k.bar('post', [x, -0.35, 0.26], [x, 0.01, 0.26], 0.024, 6);
    if (k.hi) k.tube('post', [[x, 0.43, -0.2], [x, 0.62, -0.19], [x, 0.66, 0], [x, 0.64, 0.22]], 0.02, 12, 6);
  }
}
function bin(k) {
  // a broad foot: on a thin stem the drum looked as if it hovered over the pavement
  k.cyl('post', 0.15, 0.17, 0.26, 0, 0.1, 0, 12);
  k.cyl('steel', 0.215, 0.19, 0.66, 0, 0.55, 0, 24, true);
  k.lathe('galv', [[0.215, 0.875], [0.235, 0.89], [0.23, 0.92], [0.2, 0.93]], 24);
  k.disc('black', 0.2, 0.86);
  if (k.hi) for (const y of [0.34, 0.76]) k.lathe('galv', [[0.213, y], [0.222, y + 0.012], [0.213, y + 0.024]], 24);
}
function bollard(k) {
  k.lathe('post', [[0.075, 0], [0.065, 0.05], [0.06, 0.78], [0.072, 0.8], [0.072, 0.83], [0.055, 0.86], [0.062, 0.9], [0.04, 0.94], [0.001, 0.955]], 16);
  if (k.hi) k.cyl('galv', 0.062, 0.062, 0.035, 0, 0.72, 0, 16, true);
}
function refugePost(k) { // on a refuge: a black tube with four yellow bands, 1.05 m high (street photos of 2024)
  k.lathe('black', [[0.115, 0], [0.115, 0.05], [0.09, 0.07], [0.09, 1.0], [0.07, 1.04], [0.001, 1.05]], k.hi ? 18 : 8);
  for (const y of [0.24, 0.46, 0.68, 0.9]) k.cyl('yellow', 0.0925, 0.0925, 0.11, 0, y, 0, k.hi ? 18 : 8, true);
}
function planter(k) {
  k.box('terra', 0.75, 0.55, 0.45, 0, 0.275, 0, { r: 0.03 });
  k.box('terra', 0.8, 0.06, 0.5, 0, 0.56, 0, { r: 0.015 });
  k.box('soil', 0.68, 0.02, 0.38, 0, 0.592, 0);
  for (let i = 0; i < (k.hi ? 26 : 4); i++) {
    const a = i * 2.4, d = Math.sqrt((i + 0.5) / 26);
    const x = Math.cos(a) * d * 0.33, z = Math.sin(a) * d * 0.17, y = 0.66 + ((i * 7) % 5) * 0.028;
    k.ball(i % 3 ? 'leaf' : 'leaf2', k.hi ? 0.085 : 0.19, x, y, z, 7, 0.8);
    if (k.hi && i % 4 === 0) k.ball('flower', 0.032, x, y + 0.08, z, 6);
  }
}
function chair(k, x, z, ry) { // facing the table: built facing -z then turned
  const c = Math.cos(ry), s = Math.sin(ry);
  const P = (lx, y, lz) => [x + lx * c + lz * s, y, z - lx * s + lz * c];
  for (const sx of [-0.19, 0.19]) {
    k.bar('alu', P(sx, 0, -0.2), P(sx * 0.95, 0.45, -0.17), 0.014, 6);
    k.tube('alu', [P(sx, 0, 0.23), P(sx * 0.95, 0.45, 0.17), P(sx * 0.95, 0.84, 0.24)], 0.014, 8, 6);
  }
  if (!k.hi) { k.box('rattan', 0.42, 0.04, 0.4, x, 0.46, z, { ry }); k.box('rattan', 0.4, 0.2, 0.03, ...P(0, 0.72, 0.22), { ry }); return; }
  for (let i = 0; i < 4; i++) k.box('rattan', 0.42, 0.022, 0.078, ...P(0, 0.462, -0.15 + i * 0.1), { ry, r: 0.008 });
  for (let i = 0; i < 2; i++) k.box('rattan', 0.4, 0.07, 0.02, ...P(0, 0.66 + i * 0.13, 0.215 + i * 0.022), { ry, r: 0.008 });
}
function terrace(k, umbrella) {
  k.cyl('alu', 0.34, 0.34, 0.025, 0, 0.73, 0, 24);
  k.cyl('alu', 0.026, 0.026, 0.72, 0, 0.36, 0, 10);
  k.cyl('black', 0.04, 0.22, 0.04, 0, 0.02, 0, 16);
  chair(k, 0.56, 0.02, Math.PI / 2);
  chair(k, -0.56, -0.02, -Math.PI / 2);
  if (!umbrella) chair(k, 0.03, 0.56, 0);
  if (k.hi) {
    k.cyl('white', 0.03, 0.022, 0.1, 0.13, 0.795, 0.05, 10);
    k.cyl('white', 0.04, 0.034, 0.06, -0.12, 0.775, -0.09, 10);
  }
  if (umbrella) {
    const cloth = ['cream', 'wine', 'leafU'][umbrella - 1];
    k.cyl('alu', 0.022, 0.022, 1.75, 0, 1.6, 0, 8);
    k.lathe(cloth, [[1.25, 2.12], [0.75, 2.36], [0.05, 2.56]], 8, true);
    k.lathe(cloth, [[0.05, 2.545], [0.75, 2.345], [1.25, 2.105]], 8, true);
    k.lathe(cloth, [[1.24, 2.0], [1.25, 2.12]], 8, true);
    k.lathe(cloth, [[1.249, 2.12], [1.239, 2.0]], 8, true);
    k.ball('alu', 0.035, 0, 2.59, 0, 8);
  }
}
function bike(k, x, frame) { // parked, wheels in the yz plane, length along z
  const R = 0.33;
  for (const z of [-0.53, 0.53]) {
    k.add(new THREE.TorusGeometry(R, 0.022, k.hi ? 6 : 3, k.hi ? 28 : 8).rotateY(Math.PI / 2).translate(x, R + 0.02, z), 'tyre');
    if (k.hi) {
      k.add(new THREE.TorusGeometry(R - 0.035, 0.008, 4, 28).rotateY(Math.PI / 2).translate(x, R + 0.02, z), 'alu');
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        k.bar('galv', [x, 0.35 - Math.sin(a) * 0.29, z - Math.cos(a) * 0.29], [x, 0.35 + Math.sin(a) * 0.29, z + Math.cos(a) * 0.29], 0.0025, 4);
      }
    }
  }
  const bb = [x, 0.3, 0.1], seat = [x, 0.82, 0.22], head = [x, 0.8, -0.33], rear = [x, 0.35, 0.53], front = [x, 0.35, -0.53];
  for (const [a, b] of [[bb, seat], [seat, head], [bb, head], [bb, rear], [seat, rear], [head, front]]) k.bar(frame, a, b, 0.017, 7);
  k.bar(frame, head, [x, 0.95, -0.3], 0.015);
  k.bar('black', [x - 0.27, 0.97, -0.28], [x + 0.27, 0.97, -0.28], 0.013);
  k.box('black', 0.09, 0.04, 0.24, x, 0.88, 0.23, { r: 0.015 });
}
function rack(k, variant) { // 3 steel hoops, row along x
  for (const x of [-0.8, 0, 0.8]) k.tube('galv', [[x, 0, -0.36], [x, 0.72, -0.36], [x, 0.8, -0.26], [x, 0.8, 0.26], [x, 0.72, 0.36], [x, 0, 0.36]], 0.025, 24, 8);
  const cols = ['bikeA', 'bikeB', 'bikeC'];
  const spots = [[-0.66, 0.15, 0.9], [-0.9, 0.66], [-0.15, 0.9]][variant];
  spots.forEach((x, i) => bike(k, x, cols[(variant + i) % 3]));
}

// ------------------------------------------------------------------ fountains
function spout(k, y, z, dir) {
  k.bar('brass', [0, y, z], [0, y - 0.02, z + 0.2 * dir], 0.018);
  if (k.hi) k.bar('foam', [0, y - 0.03, z + 0.2 * dir], [0, y - 0.45, z + 0.27 * dir], 0.008, 5);
}
function trough(k) { // Swiss stone trough with a stele at the back (1.5 x 0.8 m)
  for (const [w, d, x, z] of [[1.5, 0.13, 0, -0.34], [1.5, 0.13, 0, 0.34], [0.13, 0.56, -0.685, 0], [0.13, 0.56, 0.685, 0]]) k.box('stone', w, 0.4, d, x, 0.55, z, { r: 0.025 });
  k.box('stoneD', 1.38, 0.1, 0.68, 0, 0.4, 0, { r: 0.02 });
  for (const x of [-0.5, 0.5]) k.box('stoneD', 0.24, 0.4, 0.62, x, 0.17, 0, { r: 0.02 });
  k.box('stone', 0.34, 1.35, 0.26, 0, 0.62, 0.53, { r: 0.025 });
  k.box('stoneD', 0.42, 0.09, 0.34, 0, 1.33, 0.53, { r: 0.025 });
  k.ball('stone', 0.11, 0, 1.47, 0.53);
  spout(k, 1.08, 0.4, -1);
}
/** The water in them, drawn with the shared pool material (water/pool.js): [model of the water]. */
export const POOLS = { trough: ['poolTrough'], lowPool: ['poolLow'], ...FOUNTAIN_POOLS };
const poolTrough = (k) => k.box('floor', 1.24, 0.004, 0.56, 0, 0.7, 0), poolLow = (k) => k.disc('floor', 0.94, 0.3, 40);
/** Low round pool without a column: works of art stand in it (Unplugged; rim 0.44 m, laser 2025). */
function lowPool(k) {
  k.lathe('stone', [[1.0, -0.7], [1.0, 0.42], [0.99, 0.44], [0.94, 0.44], [0.93, 0.42], [0.93, 0.1]], 48);
}
// ------------------------------------------------------------------ Swiss street objects (text faces live in text.js)
function stopPole(k) { // tl totem: tall white panel on a grey plinth; lettering comes from text.js
  k.box('galv', 0.13, 0.12, 0.4, 0, 0.06, 0, { r: 0.012 });
  k.box('white', 0.085, 2.6, 0.34, 0, 1.42, 0, { r: 0.015 });
}
function pedHead(k) {
  k.cyl('galv', 0.05, 0.055, 2.5, 0, 1.25, 0, 12);
  k.cyl('white', 0.058, 0.058, 0.45, 0, 0.225, 0, 12, true);
  k.box('cream', 0.3, 0.6, 0.15, 0, 2.66, -0.005, { r: 0.05 });
  k.box('black', 0.22, 0.52, 0.16, 0, 2.66, -0.03, { r: 0.03 }); // ends 2 cm inside the housing: no z-fight at the back
  k.box('yellow', 0.11, 0.17, 0.09, 0, 1.1, -0.075, { r: 0.02 });
  if (k.hi) k.add(new THREE.CircleGeometry(0.032, 10).rotateY(Math.PI).translate(0, 1.08, -0.121), 'black');
}
function postbox(k) { // Swiss Post: yellow box with a rounded crown, on a post
  k.box('galv', 0.07, 0.72, 0.07, 0, 0.36, 0);
  k.box('swissYellow', 0.48, 0.5, 0.28, 0, 0.96, 0, { r: 0.04 });
  k.add(new THREE.CylinderGeometry(0.24, 0.24, 0.28, k.hi ? 20 : 6, 1, false, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.45, 1).translate(0, 1.21, 0), 'swissYellow');
  k.box('black', 0.3, 0.03, 0.012, 0, 1.19, -0.142);
  k.box('white', 0.32, 0.13, 0.006, 0, 1.03, -0.143);
  if (k.hi) for (let i = 0; i < 3; i++) k.box('black', 0.24, 0.01, 0.004, 0, 1.065 - i * 0.032, -0.147);
}
function recycling(k) { // Lausanne street containers: champagne steel bins with round dark drum lids
  for (const x of [-0.56, 0.56]) {
    k.box('champagne', 1.0, 1.05, 0.8, x, 0.53, 0, { r: 0.07 });
    k.add(new THREE.CylinderGeometry(0.36, 0.36, 0.84, k.hi ? 24 : 8).rotateX(Math.PI / 2).translate(x, 1.08, 0), 'anthracite');
    k.add(new THREE.CircleGeometry(0.075, 16).rotateY(Math.PI).translate(x, 1.24, -0.426), 'black');
    k.box('black', 0.56, 0.014, 0.01, x, 1.06, -0.425);
    k.box('white', 0.26, 0.09, 0.008, x, 0.92, -0.424);
  }
}
function ticketMachine(k) { // grey steel cabinet, white face, wedge-shaped screen
  k.box('steel', 0.62, 1.9, 0.36, 0, 0.95, 0, { r: 0.03 });
  k.box('white', 0.44, 1.2, 0.014, 0, 1.2, -0.184);
  k.box('steel', 0.36, 0.26, 0.14, 0, 1.18, -0.23, { r: 0.02, rx: 0.35 });
  k.box('black', 0.27, 0.17, 0.012, 0, 1.2, -0.31, { rx: 0.35 });
  k.box('blue', 0.44, 0.09, 0.016, 0, 1.73, -0.186);
  k.box('black', 0.16, 0.05, 0.02, 0.08, 0.86, -0.188);
}
function meter(k) { // slim light-grey column with the blue P
  k.box('cream', 0.22, 1.82, 0.16, 0, 0.91, 0, { r: 0.025 });
  k.box('blue', 0.18, 0.22, 0.012, 0, 1.64, -0.084);
  k.box('white', 0.028, 0.15, 0.006, 0.035, 1.64, -0.092); // seen from the front (-z) the reader's left is +x
  for (const y of [1.701, 1.643]) k.box('white', 0.07, 0.026, 0.006, 0, y, -0.092);
  k.box('white', 0.026, 0.084, 0.006, -0.033, 1.672, -0.092);
  k.box('black', 0.13, 0.09, 0.012, 0, 1.3, -0.084);
  k.box('black', 0.07, 0.014, 0.012, 0, 1.1, -0.084);
}
function hydrant(k) { // Lausanne pillar hydrant: grey-bronze body, red cap
  k.lathe('bronze', [[0.16, 0], [0.16, 0.06], [0.105, 0.09], [0.1, 0.56], [0.135, 0.59], [0.135, 0.66], [0.1, 0.68]], 20);
  k.lathe('hydrant', [[0.1, 0.68], [0.105, 0.78], [0.07, 0.84], [0.001, 0.87]], 20);
  for (const s of [-1, 1]) k.bar('bronze', [0, 0.48, 0], [s * 0.17, 0.48, 0], 0.052, 12);
  k.bar('bronze', [0, 0.38, 0], [0, 0.38, -0.17], 0.065, 12);
  k.cyl('galv', 0.022, 0.022, 0.05, 0, 0.89, 0, 8);
}
function mast(k) { // Place de la Navigation: pale concrete column carrying a curved wing reflector
  k.cyl('concrete', 0.22, 0.28, 10.6, 0, 5.3, 0, 24);
  if (k.hi) for (let y = 1.4; y < 10; y += 1.45) k.cyl('galv', 0.282 - y * 0.0057, 0.283 - y * 0.0057, 0.015, 0, y, 0, 24, true);
  for (const x of [-0.11, 0.11]) k.box('white', 0.05, 0.72, 0.07, x, 10.96, 0);
  k.box('white', 0.3, 0.05, 0.07, 0, 11.05, 0);
  for (let i = -2; i <= 2; i++) k.box('white', 0.37, 0.045, 0.6, i * 0.355, 11.42 - i * i * 0.028, 0, { rz: -i * 0.078 });
  for (const [y, x] of [[10.55, -0.27], [9.75, -0.3]]) {
    k.box('white', 0.14, 0.13, 0.2, x, y, 0, { r: 0.03 });
    k.box('lens', 0.1, 0.012, 0.15, x, y - 0.072, 0);
  }
}
function flagpole(k) { // Place de la Navigation: white mast with horizontal banner arm (animated cloth in props/index.js)
  k.cyl('white', 0.04, 0.075, 8.6, 0, 4.3, 0, 12);
  k.ball('galv', 0.07, 0, 8.66, 0, 8);
  k.bar('galv', [0, 8.35, 0], [0.82, 8.35, 0], 0.018);
}
function graniteBlock(k) { // the square stone posts along Ouchy
  k.box('stone', 0.34, 0.72, 0.34, 0, 0.36, 0, { r: 0.03 });
  k.box('stoneD', 0.36, 0.05, 0.36, 0, 0.735, 0, { r: 0.012 });
}
const signOnly = (k) => { k.cyl('galv', 0.03, 0.03, 2.5, 0, 1.25, 0, 10); };

// ------------------------------------------------------------------ street
function signal(k) {
  k.cyl('galv', 0.06, 0.07, 3.0, 0, 1.5, 0, 14);
  k.cyl('white', 0.078, 0.078, 0.5, 0, 0.25, 0, 14, true);
  k.box('cream', 0.4, 0.98, 0.19, 0, 3.4, -0.015, { r: 0.07 });
  k.box('black', 0.3, 0.88, 0.22, 0, 3.4, -0.02, { r: 0.04 });
  if (k.hi) for (const y of [3.67, 3.4, 3.13]) k.add(new THREE.CylinderGeometry(0.115, 0.115, 0.14, 16, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0, y, -0.19), 'black');
  k.box('yellow', 0.09, 0.14, 0.09, 0, 1.15, -0.09, { r: 0.015 });
}
const signPost = (k) => { k.cyl('galv', 0.03, 0.03, 2.75, 0, 1.375, 0, 10); };
function signCrossing(k) { // Swiss 4.11: blue square, white triangle, walker
  signPost(k);
  k.box('galv', 0.7, 0.7, 0.025, 0, 2.55, -0.035, { r: 0.008 });
  k.plate('blue', [[-0.33, 2.22], [0.33, 2.22], [0.33, 2.88], [-0.33, 2.88]], -0.05);
  k.plate('white', [[-0.28, 2.28], [0.28, 2.28], [0, 2.82]], -0.052);
  k.add(new THREE.CircleGeometry(0.035, 10).rotateY(Math.PI).translate(0.01, 2.63, -0.055), 'black');
  for (const [a, b] of [[[0.01, 2.59], [-0.01, 2.47]], [[-0.01, 2.47], [-0.09, 2.34]], [[-0.01, 2.47], [0.08, 2.35]], [[0.0, 2.56], [0.09, 2.49]]]) k.bar('black', [a[0], a[1], -0.055], [b[0], b[1], -0.055], 0.014, 5);
  for (const x of [-0.14, -0.04, 0.06, 0.16]) k.plate('black', [[x - 0.03, 2.3], [x + 0.02, 2.3], [x + 0.035, 2.335], [x - 0.015, 2.335]], -0.056);
}
function signGiveWay(k) { // inverted triangle, red border
  signPost(k);
  k.plate('red', [[-0.45, 2.85], [0, 2.07], [0.45, 2.85]], -0.04);
  k.plate('white', [[-0.31, 2.77], [0, 2.23], [0.31, 2.77]], -0.043);
  k.plate('galv', [[0.45, 2.85], [0, 2.07], [-0.45, 2.85]].map(([x, y]) => [-x, y]), -0.032);
}

const MODELS = {
  lampTall, lampStreet, lampHeritage, lampBowl, lanternWall, bench, bin, bollard, refugePost, planter, trough, lowPool, poolTrough, poolLow,
  signal, signCrossing, signGiveWay, stopPole, pedHead, postbox, recycling, ticketMachine, meter, hydrant, mast, signOnly, graniteBlock,
  flagWhite: (k) => flagpole(k, 'white'), flagRed: (k) => flagpole(k, 'wine'),
  table0: (k) => terrace(k, 0), table1: (k) => terrace(k, 1), table2: (k) => terrace(k, 2), table3: (k) => terrace(k, 3),
  rack0: (k) => rack(k, 0), rack1: (k) => rack(k, 1), rack2: (k) => rack(k, 2),
  ...PARK_MODELS,
  ...SHELTER_MODELS,
  ...FOUNTAIN_WATER,
};
export const MODEL_NAMES = Object.keys(MODELS);

/** → BufferGeometry (non-indexed: position, normal, color, surf, uv) */
export function buildModel(name, hi) {
  const k = kit(hi);
  MODELS[name](k);
  return seen(k.done());
}

/** A part as a solid: its box and the planes round it [nx, ny, nz, d …], or null where one can look into it (open, hollow or bent) or it is too fine to be worth it. */
function solid(p) {
  if (p.length < 72 || p.length > 6300) return null;
  const c = [0, 0, 0], vol = [0, 0, 0], q = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i++) { const k = i % 3; c[k] += (3 * p[i]) / p.length; if (p[i] < lo[k]) lo[k] = p[i]; if (p[i] > hi[k]) hi[k] = p[i]; }
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z);
    if (l < 1e-10) continue;
    vol[0] += x * (p[i] + p[i + 3] + p[i + 6] - 3 * c[0]); vol[1] += y * (p[i + 1] + p[i + 4] + p[i + 7] - 3 * c[1]); vol[2] += z * (p[i + 2] + p[i + 5] + p[i + 8] - 3 * c[2]);
    const d = (x * p[i] + y * p[i + 1] + z * p[i + 2]) / l;
    if ((x * c[0] + y * c[1] + z * c[2]) / l > d - 1e-6) return null;        // turned inwards
    q.push(x / l, y / l, z / l, d);
  }
  if (Math.max(...vol) - Math.min(...vol) > 0.01 * Math.max(...vol)) return null;    // not closed (what is closed has the same volume measured along each axis)
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < q.length; k += 4) if (q[k] * p[i] + q[k + 1] * p[i + 1] + q[k + 2] * p[i + 2] > q[k + 3] + 1e-4) return null;    // bent
  return { q, lo, hi };
}

/** The parts of a model without the triangles that lie wholly (2 mm and more) inside another solid part of it: a post in its block, limbs where they meet (w20). A part of which nothing is left: null. */
export function showing(parts) {
  const P = parts.map((g) => g.attributes.position.array), S = P.map(solid);
  const inside = (s, p, i) => {
    for (let v = 0; v < 9; v++) if (p[i + v] < s.lo[v % 3] || p[i + v] > s.hi[v % 3]) return false;
    for (let v = 0; v < 9; v += 3) for (let k = 0; k < s.q.length; k += 4) if (s.q[k] * p[i + v] + s.q[k + 1] * p[i + v + 1] + s.q[k + 2] * p[i + v + 2] > s.q[k + 3] - 0.002) return false;
    return true;
  };
  return parts.map((g, n) => {
    const keep = [];
    for (let i = 0; i < P[n].length; i += 9) if (!S.some((s, m) => s && m !== n && inside(s, P[n], i))) keep.push(i / 3);
    return keep.length ? only(g, keep) : null;
  });
}

/** The triangles of g whose first corners `keep` counts. */
function only(g, keep) {
  if (keep.length * 3 === g.attributes.position.count) return g;
  const o = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const n = a.itemSize * 3, out = new a.array.constructor(keep.length * n);
    keep.forEach((v, j) => out.set(a.array.subarray(v * a.itemSize, v * a.itemSize + n), j * n));
    o.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
  }
  return o;
}

/** The model without the triangles nobody can see: undersides that lie on or in the ground, and slivers of less than 0.3 cm² (the tips of turned parts). */
export function seen(g) {
  const p = g.attributes.position.array, keep = [];
  for (let i = 0; i < p.length; i += 9) {
    const ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx, l = Math.hypot(nx, ny, nz);
    if (l < 6e-5 || (ny < -0.9 * l && Math.max(p[i + 1], p[i + 4], p[i + 7]) <= 0.021)) continue;
    keep.push(i / 3);
  }
  return only(g, keep);
}
