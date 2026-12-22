// Street-furniture models. Real sizes, smooth round parts, bevelled boxes. All face -z at heading 0,
// origin on the ground. Every vertex carries color (tint), surf = (roughness, metalness, texture layer,
// emissive) and uv in metres / tile, so one material draws everything.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SHELTER } from './format.js';

export const LAYER = { none: 0, wood: 1, limestone: 2, molasse: 3 };
export const TILE = [1, 0.9, 1.6, 2.2];

/** [hex, roughness, metalness, layer, emissive] */
const M = {
  swissYellow: ['#f7c600', 0.32, 0.1], recGreen: ['#2f5d3a', 0.5, 0.3], recGrey: ['#777d80', 0.45, 0.6], hydrant: ['#b0231c', 0.38, 0.2],
  post: ['#2b2f31', 0.42, 0.75], galv: ['#868c8e', 0.45, 0.85], black: ['#141516', 0.55, 0.4],
  wood: ['#ffffff', 0.62, 0, 1], stone: ['#ffffff', 0.78, 0, 2], stoneD: ['#b9b6ae', 0.85, 0, 2],
  water: ['#1d3a38', 0.05, 0], foam: ['#cfdde0', 0.3, 0], brass: ['#a8853a', 0.35, 1],
  lens: ['#fff1cc', 0.3, 0, 0, 0.55], glow: ['#ffd590', 0.4, 0, 0, 0.5], red: ['#a8201a', 0.4, 0.1],
  green: ['#2f4a33', 0.5, 0.2], cream: ['#d8ceb4', 0.85, 0], wine: ['#7c2a26', 0.85, 0], leafU: ['#2e4a36', 0.85, 0],
  white: ['#e4e3df', 0.4, 0], blue: ['#1f5aa6', 0.35, 0], yellow: ['#f2bf14', 0.4, 0], tyre: ['#191919', 0.9, 0],
  
  soil: ['#3b2a1c', 0.95, 0], leaf: ['#4f6b2c', 0.8, 0], leaf2: ['#647d35', 0.8, 0], flower: ['#b8324a', 0.7, 0],
  terra: ['#8d877b', 0.8, 0, 2], alu: ['#b4b7b8', 0.35, 0.9], rattan: ['#8a6a44', 0.7, 0],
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
function kit(hi) {
  const parts = [];
  const add = (g, mat) => { parts.push(finish(g, mat)); return g; };
  const seg = (n) => (hi ? n : Math.max(4, n >> 2));
  return {
    hi,
    add,
    cyl(mat, rt, rb, h, x, y, z, n = 16, open = false) { add(new THREE.CylinderGeometry(rt, rb, h, seg(n), 1, open).translate(x, y, z), mat); },
    box(mat, w, h, d, x, y, z, { r = 0, rx = 0, ry = 0, rz = 0 } = {}) {
      const g = hi && r ? new RoundedBoxGeometry(w, h, d, 1, r) : new THREE.BoxGeometry(w, h, d);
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
    disc(mat, r, y, n = 24) { add(new THREE.CircleGeometry(r, seg(n)).rotateX(-Math.PI / 2).translate(0, y, 0), mat); },
    /** flat polygon in the xy plane facing -z */
    plate(mat, pts, z) {
      const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(-x, y)));
      add(new THREE.ShapeGeometry(s).rotateY(Math.PI).translate(0, 0, z), mat);
    },
    done: () => mergeGeometries(parts),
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
    if (k.hi) k.tube('post', [[x, 0.43, -0.2], [x, 0.62, -0.19], [x, 0.66, 0], [x, 0.64, 0.22]], 0.02, 12, 6);
  }
}
function bin(k) {
  k.cyl('post', 0.03, 0.03, 0.25, 0, 0.12, 0, 8);
  k.cyl('green', 0.215, 0.19, 0.66, 0, 0.55, 0, 24, true);
  k.lathe('galv', [[0.215, 0.875], [0.235, 0.89], [0.23, 0.92], [0.2, 0.93]], 24);
  k.disc('black', 0.2, 0.86);
  if (k.hi) for (const y of [0.34, 0.76]) k.lathe('galv', [[0.213, y], [0.222, y + 0.012], [0.213, y + 0.024]], 24);
}
function bollard(k) {
  k.lathe('post', [[0.075, 0], [0.065, 0.05], [0.06, 0.78], [0.072, 0.8], [0.072, 0.83], [0.055, 0.86], [0.062, 0.9], [0.04, 0.94], [0.001, 0.955]], 16);
  if (k.hi) k.cyl('galv', 0.062, 0.062, 0.035, 0, 0.72, 0, 16, true);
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
  k.box('water', 1.24, 0.01, 0.56, 0, 0.7, 0);
  k.box('stone', 0.34, 1.35, 0.26, 0, 0.62, 0.53, { r: 0.025 });
  k.box('stoneD', 0.42, 0.09, 0.34, 0, 1.33, 0.53, { r: 0.025 });
  k.ball('stone', 0.11, 0, 1.47, 0.53);
  spout(k, 1.08, 0.4, -1);
}
/** outer radius 1, scaled by the fountain radius in x/z */
function basin(k, sides) {
  const flat = sides <= 8;
  k.lathe('stoneD', [[1.12, -0.7], [1.12, 0.14], [1.0, 0.16]], sides, flat);
  k.lathe('stone', [[0.99, 0.12], [0.97, 0.2], [0.97, 0.58], [1.02, 0.62], [1.04, 0.68], [1.02, 0.72], [0.9, 0.72], [0.87, 0.68], [0.86, 0.3]], sides, flat);
  k.disc('water', 0.87, 0.6, sides <= 8 ? 8 : 40);
}
function fountain(k) {
  basin(k, 8);
  k.lathe('stone', [[0.24, 0.3], [0.24, 0.75], [0.17, 0.85], [0.15, 1.7], [0.23, 1.78], [0.25, 1.9], [0.12, 1.96], [0.16, 2.06], [0.1, 2.2], [0.001, 2.24]], 20);
  for (const d of [-1, 1]) spout(k, 1.35, 0.14 * d, d);
}
function bigBasin(k) {
  basin(k, 48);
  k.lathe('stone', [[0.1, 0.3], [0.08, 0.8], [0.13, 0.86], [0.02, 0.9]], 20);
  k.lathe('foam', [[0.035, 0.88], [0.012, 1.7], [0.001, 1.85]], 8);
}
// ------------------------------------------------------------------ Swiss street objects (text faces live in text.js)
function stopPole(k) { // tl stop: mast, timetable case, the flag panels carry the name
  k.cyl('galv', 0.045, 0.045, 2.64, 0, 1.32, 0, 12);
  k.box('post', 0.05, 0.62, 0.44, 0.075, 1.5, 0, { r: 0.012 });
  k.box('white', 0.012, 0.54, 0.38, 0.104, 1.5, 0);
  if (k.hi) for (let i = 0; i < 10; i++) k.box(i ? 'black' : 'blue', 0.004, i ? 0.012 : 0.07, 0.32, 0.112, i ? 1.66 - i * 0.045 : 1.71, 0);
  k.cyl('post', 0.09, 0.11, 0.1, 0, 0.05, 0, 12);
}
function pedHead(k) {
  k.cyl('galv', 0.045, 0.05, 2.5, 0, 1.25, 0, 12);
  k.box('black', 0.24, 0.52, 0.18, 0, 2.66, -0.02, { r: 0.04 });
  k.box('yellow', 0.11, 0.17, 0.09, 0, 1.1, -0.075, { r: 0.02 });
  if (k.hi) k.add(new THREE.CircleGeometry(0.032, 10).rotateY(Math.PI).translate(0, 1.08, -0.121), 'black');
}
function postbox(k) { // Swiss Post yellow box on a post
  k.box('galv', 0.07, 0.72, 0.07, 0, 0.36, 0);
  k.box('swissYellow', 0.46, 0.58, 0.3, 0, 1.0, 0, { r: 0.05 });
  k.box('black', 0.3, 0.035, 0.012, 0, 1.17, -0.152);
  k.box('white', 0.22, 0.12, 0.006, 0, 0.96, -0.153);
}
function recycling(k) { // glass / metal containers
  for (const x of [-0.55, 0.55]) {
    k.cyl(x < 0 ? 'recGreen' : 'recGrey', 0.46, 0.46, 1.35, x, 0.7, 0, 20);
    k.cyl('black', 0.48, 0.48, 0.08, x, 1.41, 0, 20);
    k.add(new THREE.CircleGeometry(0.1, 16).rotateY(Math.PI).translate(x, 1.12, -0.465), 'black');
    k.box('white', 0.34, 0.16, 0.01, x, 0.72, -0.46);
  }
}
function ticketMachine(k) { // tl ticket automat: white body, blue head, dark screen
  k.box('white', 0.66, 1.45, 0.4, 0, 0.73, 0, { r: 0.035 });
  k.box('blue', 0.68, 0.34, 0.42, 0, 1.62, 0, { r: 0.035 });
  k.box('black', 0.4, 0.3, 0.012, 0, 1.2, -0.205);
  k.box('galv', 0.28, 0.14, 0.02, 0.05, 0.86, -0.208);
  k.box('yellow', 0.09, 0.09, 0.02, -0.2, 0.9, -0.208);
}
function meter(k) {
  k.box('post', 0.3, 1.25, 0.22, 0, 0.625, 0, { r: 0.03 });
  k.box('blue', 0.32, 0.22, 0.24, 0, 1.36, 0, { r: 0.04 });
  k.box('black', 0.18, 0.12, 0.012, 0, 1.08, -0.112);
  k.box('black', 0.3, 0.02, 0.3, 0, 1.49, -0.02, { rx: -0.2 });
}
function hydrant(k) { // Lausanne pillar hydrant
  k.lathe('hydrant', [[0.16, 0], [0.16, 0.06], [0.105, 0.09], [0.1, 0.56], [0.135, 0.59], [0.135, 0.66], [0.1, 0.69], [0.09, 0.78], [0.06, 0.84], [0.001, 0.87]], 20);
  for (const s of [-1, 1]) k.bar('hydrant', [0, 0.48, 0], [s * 0.17, 0.48, 0], 0.052, 12);
  k.bar('hydrant', [0, 0.38, 0], [0, 0.38, -0.17], 0.065, 12);
  k.cyl('galv', 0.022, 0.022, 0.05, 0, 0.89, 0, 8);
}
function flagpole(k, cloth) { // Place de la Navigation: white mast with a tall vertical banner
  k.cyl('white', 0.04, 0.075, 8.6, 0, 4.3, 0, 12);
  k.ball('galv', 0.07, 0, 8.66, 0, 8);
  k.bar('galv', [0, 8.35, 0], [0.82, 8.35, 0], 0.018);
  // banner with a slight billow, two-sided
  for (let i = 0; i < 4; i++) {
    const z = Math.sin(i * 1.7) * 0.07;
    k.box(cloth, 0.78, 1.0, 0.012, 0.44, 7.82 - i, z, { rx: Math.cos(i * 1.7) * 0.08 });
  }
}
function graniteBlock(k) { // the square stone posts along Ouchy
  k.box('stone', 0.34, 0.72, 0.34, 0, 0.36, 0, { r: 0.03 });
  k.box('stoneD', 0.36, 0.05, 0.36, 0, 0.735, 0, { r: 0.012 });
}
const signOnly = (k) => { k.cyl('galv', 0.03, 0.03, 2.5, 0, 1.25, 0, 10); };

// ------------------------------------------------------------------ street
function shelter(k) {
  const { width: w, depth: d } = SHELTER;
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2 + 0.05, d / 2]) k.box('post', 0.07, 2.42, 0.07, x, 1.21, z, { r: 0.015 });
  k.box('galv', w + 0.34, 0.1, d + 0.36, 0, 2.47, -0.02, { r: 0.04 });
  k.box('black', w + 0.2, 0.03, d + 0.22, 0, 2.53, -0.02);
  for (const y of [0.22, 2.1]) k.box('post', w, 0.05, 0.05, 0, y, d / 2);
  for (let i = 0; i < 3; i++) k.box('wood', w * 0.6, 0.035, 0.09, -w * 0.12, 0.47, d / 2 - 0.36 + i * 0.105, { r: 0.012 });
  for (const x of [-w * 0.36, w * 0.12]) k.box('post', 0.05, 0.46, 0.26, x, 0.23, d / 2 - 0.25);
  k.box('galv', 0.66, 0.96, 0.05, w / 2 - 0.45, 1.35, d / 2 - 0.04, { r: 0.012 });
  k.box('white', 0.58, 0.88, 0.012, w / 2 - 0.45, 1.35, d / 2 - 0.072);
  if (k.hi) for (let i = 0; i < 9; i++) k.box(i ? 'black' : 'blue', i ? 0.46 : 0.58, i ? 0.014 : 0.1, 0.004, w / 2 - 0.45, i ? 1.62 - i * 0.075 : 1.74, d / 2 - 0.08);
  // stop flag on its own pole, outside the roof
  k.cyl('galv', 0.035, 0.035, 2.9, -w / 2 - 0.4, 1.45, -d / 2, 10);
  k.box('blue', 0.52, 0.3, 0.05, -w / 2 - 0.4, 2.92, -d / 2, { r: 0.015 });
  k.box('white', 0.4, 0.07, 0.056, -w / 2 - 0.4, 2.92, -d / 2);
}
export function shelterGlassGeometry() {
  const { width: w, depth: d } = SHELTER;
  const pane = (pw, ry, x, z) => new THREE.BoxGeometry(pw, 1.82, 0.012).rotateY(ry).translate(x, 1.16, z);
  return mergeGeometries([pane(w - 0.1, 0, 0, d / 2), pane(d - 0.15, Math.PI / 2, -w / 2, 0.02), pane(d - 0.15, Math.PI / 2, w / 2, 0.02)]);
}
function signal(k) {
  k.cyl('galv', 0.06, 0.07, 3.0, 0, 1.5, 0, 14);
  k.box('black', 0.3, 0.88, 0.22, 0, 3.4, -0.02, { r: 0.05 });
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
  lampTall, lampStreet, lampHeritage, lanternWall, bench, bin, bollard, planter, trough, fountain, bigBasin,
  shelter, signal, signCrossing, signGiveWay, stopPole, pedHead, postbox, recycling, ticketMachine, meter, hydrant, signOnly, graniteBlock,
  flagWhite: (k) => flagpole(k, 'white'), flagRed: (k) => flagpole(k, 'wine'),
  table0: (k) => terrace(k, 0), table1: (k) => terrace(k, 1), table2: (k) => terrace(k, 2), table3: (k) => terrace(k, 3),
  rack0: (k) => rack(k, 0), rack1: (k) => rack(k, 1), rack2: (k) => rack(k, 2),
};
export const MODEL_NAMES = Object.keys(MODELS);

/** → BufferGeometry (non-indexed: position, normal, color, surf, uv) */
export function buildModel(name, hi) {
  const k = kit(hi);
  MODELS[name](k);
  return k.done();
}
