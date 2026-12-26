// Models of the venues layer. Real sizes, metres, heading 0 looks north (-z), origin on the ground. White parts take the
// instance colour; the others carry their own. `hi` = near model, else the plain one.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHAIRS } from './format.js';

const W = '#ffffff', STEEL = '#8d9194', DARK = '#2b2d30';

function kit(hi) {
  const parts = [], M = new THREE.Matrix4();
  const add = (g, hex, m) => {
    const q = g.index ? g.toNonIndexed() : g;
    if (m) q.applyMatrix4(m);
    const n = q.attributes.position.count, c = new THREE.Color(hex), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(col, i * 3);
    q.setAttribute('color', new THREE.BufferAttribute(col, 3));
    q.deleteAttribute('uv');
    parts.push(q);
  };
  return {
    hi, add,
    box: (hex, w, h, d, x, y, z, ry = 0, rx = 0) => add(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z), hex),
    cyl: (hex, a, b, h, x, y, z, n = 12) => add(new THREE.CylinderGeometry(a, b, h, hi ? n : 5).translate(x, y, z), hex),
    ball: (hex, r, x, y, z, sy = 1) => add(new THREE.IcosahedronGeometry(r, hi ? 2 : 0).scale(1, sy, 1).translate(x, y, z), hex),
    /** triangles [[a, b, c], …] */
    tris(hex, list) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3));
      g.computeVertexNormals();
      add(g, hex);
    },
    done: () => mergeGeometries(parts),
    M,
  };
}

const tables = {
  bistro(k) { k.cyl(W, 0.36, 0.36, 0.03, 0, 0.735, 0, 20); k.cyl(DARK, 0.03, 0.03, 0.72, 0, 0.36, 0, 8); k.cyl(DARK, 0.05, 0.22, 0.03, 0, 0.02, 0, 14); },
  wood(k) { k.box(W, 1.2, 0.04, 0.72, 0, 0.74, 0); for (const x of [-0.52, 0.52]) for (const z of [-0.28, 0.28]) k.box(W, 0.06, 0.72, 0.06, x, 0.36, z); },
  metal(k) { k.box(W, 0.72, 0.02, 0.72, 0, 0.735, 0); for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) k.box(W, 0.025, 0.73, 0.025, 0.3 * s, 0.36, z); },
  long(k) { for (const z of [-0.24, 0, 0.24]) k.box(W, 1.8, 0.04, 0.22, 0, 0.74, z); for (const x of [-0.7, 0.7]) for (const s of [-1, 1]) k.box(DARK, 0.04, 0.76, 0.04, x, 0.37, 0.22 * s, 0, 0.35 * s); },
};
function chairs(kind, k) {
  if (kind === 'long') { // two benches
    for (const s of [-1, 1]) { for (const z of [0.52, 0.68]) k.box(W, 1.8, 0.04, 0.14, 0, 0.45, s * z); for (const x of [-0.7, 0.7]) k.box(DARK, 0.04, 0.44, 0.28, x, 0.22, s * 0.6); }
    return;
  }
  const wood = kind === 'wood';
  for (const [a, b] of CHAIRS[kind]) {
    const x = a, z = -b, face = wood ? (b > 0 ? Math.PI : 0) : Math.atan2(-x, -z) + Math.PI, s = Math.sin(face), c = Math.cos(face);
    const P = (u, f) => [x + u * c + f * s, z - u * s + f * c];         // f > 0: behind the guest
    k.box(W, 0.42, 0.035, 0.42, x, 0.45, z, face);
    const [bx, bz] = P(0, 0.2);
    if (kind === 'bistro' && k.hi) { k.box(W, 0.42, 0.3, 0.025, bx, 0.7, bz, face); k.box(DARK, 0.44, 0.03, 0.035, bx, 0.86, bz, face); }
    else if (k.hi) for (const y of [0.62, 0.74, 0.86]) k.box(W, 0.42, 0.06, 0.02, bx, y, bz, face);
    else k.box(W, 0.42, 0.34, 0.03, bx, 0.7, bz, face);
    if (k.hi) for (const u of [-0.18, 0.18]) for (const f of [-0.18, 0.2]) { const [lx, lz] = P(u, f), h = f > 0 ? 0.88 : 0.45; k.box(wood ? W : DARK, 0.03, h, 0.03, lx, h / 2, lz, face); }
  }
}
/** Cloth of a parasol, 1 m across, edge at 2.15 m; part 0: all of it, 1 / 2: every other panel. */
function cloth(k, round, part) {
  const n = round ? 8 : 4, sub = round ? 1 : 2, R = round ? 0.5 : Math.SQRT1_2, list = [];
  const rim = (i) => { const a = (i * 2 * Math.PI) / n + Math.PI / n; return [R * Math.cos(a), R * Math.sin(a)]; };
  let p = 0;
  for (let i = 0; i < n; i++) {
    const a = rim(i), b = rim(i + 1);
    for (let j = 0; j < sub; j++, p++) {
      if (part && p % 2 !== part - 1) continue;
      const q = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [x0, z0] = q(j / sub), [x1, z1] = q((j + 1) / sub);
      list.push([[0, 2.72, 0], [x1, 2.2, z1], [x0, 2.2, z0]]);
      list.push([[x0, 2.2, z0], [x1, 2.2, z1], [x1, 2.05, z1]], [[x0, 2.2, z0], [x1, 2.05, z1], [x0, 2.05, z0]]);
    }
  }
  k.tris(W, list);
}
/** Canopy 1 × 1 m on posts, edge at 2.3 m. */
function tent(k, part) {
  const a = 0.5, list = [], c = [[-a, -a], [a, -a], [a, a], [-a, a]];
  for (let i = 0; i < 4; i++) {
    const [x0, z0] = c[i], [x1, z1] = c[(i + 1) % 4];
    if (!part || part === 1) list.push([[0, 2.95, 0], [x1, 2.42, z1], [x0, 2.42, z0]]);
    const n = part ? 8 : 1;
    for (let j = 0; j < n; j++) {
      if (part && j % 2 !== part - 1) continue;
      const q = (t) => [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], [p, r] = q(j / n), [s, t] = q((j + 1) / n);
      list.push([[p, 2.42, r], [s, 2.42, t], [s, 2.16, t]], [[p, 2.42, r], [s, 2.16, t], [p, 2.16, r]]);
    }
  }
  k.tris(W, list);
}
const MODELS = {
  parasol: (k) => cloth(k, 0, 0), parasolA: (k) => cloth(k, 0, 1), parasolB: (k) => cloth(k, 0, 2),
  round: (k) => cloth(k, 1, 0), roundA: (k) => cloth(k, 1, 1), roundB: (k) => cloth(k, 1, 2),
  pole: (k) => { k.cyl(STEEL, 0.024, 0.024, 2.7, 0, 1.36, 0, 8); k.box('#77787a', 0.5, 0.07, 0.5, 0, 0.035, 0); },
  tent: (k) => tent(k, 0), tentA: (k) => tent(k, 1), tentB: (k) => tent(k, 2),
  post: (k) => k.box(STEEL, 0.07, 2.45, 0.07, 0, 1.2, 0),
  sail: (k) => k.tris(W, [[[0, 3.9, 0.1], [0.5, 2.5, 0.45], [-0.5, 2.5, 0.45]], [[0, 3.9, 0.1], [-0.5, 2.5, 0.45], [-0.42, 2.6, -0.5]], [[0, 3.9, 0.1], [0.42, 2.6, -0.5], [0.5, 2.5, 0.45]], [[0, 3.9, 0.1], [-0.42, 2.6, -0.5], [0.42, 2.6, -0.5]]]),
  mast: (k) => k.cyl(STEEL, 0.045, 0.06, 3.9, 0, 1.95, 0, 10),
  planter: (k) => { k.box('#4a4c4e', 0.9, 0.5, 0.4, 0, 0.25, 0); for (let i = 0; i < (k.hi ? 9 : 3); i++) k.ball(i % 2 ? '#4f6b2c' : '#647d35', 0.2, -0.32 + (k.hi ? i * 0.08 : i * 0.32), 0.64 + (i % 3) * 0.05, (i % 2) * 0.08 - 0.04, 0.9); },
  palm: (k) => {
    k.cyl('#6b5a48', 0.28, 0.22, 0.5, 0, 0.25, 0, 12); k.cyl('#7a6248', 0.05, 0.08, 1.5, 0, 1.2, 0, 8);
    const list = [], n = k.hi ? 14 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i * 2 * Math.PI) / n, c = Math.cos(a), s = Math.sin(a), w = 0.1, drop = 0.15 + (i % 3) * 0.18, P = (r, y, t) => [r * c - t * s, y, r * s + t * c];
      list.push([P(0, 1.92, 0), P(0.55, 2.3, w), P(0.55, 2.3, -w)], [P(0.55, 2.3, w), P(1.15, 2.3 - drop, 0), P(0.55, 2.3, -w)]);
    }
    k.tris('#4c7238', list);
  },
  hedge: (k) => k.box('#48642c', 1, 1.05, 0.6, 0, 0.52, 0),
};
for (const t of Object.keys(tables)) { MODELS[`table-${t}`] = tables[t]; MODELS[`chairs-${t}`] = (k) => chairs(t, k); }

export function buildModel(name, hi) { const k = kit(hi); MODELS[name](k); return k.done(); }

const WOOD = '#6f5f4d', PLANK = '#85735d';
/** Single pieces: (box, cylinder, colour, kit, frame); front (where the guests are) = forward (-z) */
const THINGS = {
  counter: (b, c, col) => {
    for (let i = 0; i < 12; i++) b(i % 3 ? WOOD : PLANK, 0.27, 1.02, 0.04, -1.51 + i * 0.275, 0.52, -0.3);
    b(DARK, 3.3, 1.0, 0.03, 0, 0.5, 0.3); for (const x of [-1.63, 1.63]) b(WOOD, 0.04, 1.02, 0.6, x, 0.52, 0);
    b(col, 3.5, 0.05, 0.76, 0, 1.06, 0); b('#c9ccce', 0.1, 0.34, 0.1, -0.6, 1.25, 0); b('#c9ccce', 0.5, 0.05, 0.06, -0.6, 1.42, 0);     // beer tap
    for (const [x, hex] of [[0.5, '#3d6b3a'], [0.66, '#7a4a22'], [0.82, '#c9d3cf'], [1.2, '#a8342b']]) c(hex, 0.04, 0.045, 0.28, x, 1.22, 0.1, 8);
  },
  billiard: (b, c, col) => {
    b(col, 2.24, 0.03, 1.12, 0, 0.8, 0);
    for (const s of [-1, 1]) { b(WOOD, 2.5, 0.12, 0.13, 0, 0.79, s * 0.62); b(WOOD, 0.13, 0.12, 1.12, s * 1.185, 0.79, 0); for (const f of [-1, 1]) b(DARK, 0.13, 0.75, 0.13, s * 1.0, 0.37, f * 0.48); }
    b(DARK, 2.1, 0.16, 1.0, 0, 0.67, 0);
    for (const [x, z, hex] of [[0.5, 0.1, '#d7a52c'], [0.58, 0.05, '#a8342b'], [0.58, 0.15, '#2f4f8a'], [-0.6, -0.2, '#f2efe6']]) b(hex, 0.05, 0.05, 0.05, x, 0.84, z);
  },
  football: (b, c, col) => {
    b(col, 1.4, 0.28, 0.03, 0, 0.76, -0.36); b(col, 1.4, 0.28, 0.03, 0, 0.76, 0.36); for (const s of [-1, 1]) { b(col, 0.03, 0.28, 0.72, s * 0.7, 0.76, 0); for (const f of [-1, 1]) b(DARK, 0.07, 0.64, 0.07, s * 0.62, 0.32, f * 0.3); }
    b('#3f7a45', 1.36, 0.02, 0.7, 0, 0.7, 0);
    for (let i = 0; i < 8; i++) { const x = -0.56 + i * 0.16, s = i % 2 ? 1 : -1; b('#c9ccce', 0.016, 0.016, 1.2, x, 0.84, s * 0.12); b(DARK, 0.035, 0.035, 0.12, x, 0.84, s * 0.72); for (const z of [-0.2, 0, 0.2]) b(i % 4 < 2 ? '#a8342b' : '#2f4f8a', 0.03, 0.12, 0.035, x, 0.79, z); }
  },
  cask: (b, c, col) => { c(col, 0.3, 0.26, 0.45, 0, 0.225, 0); c(col, 0.26, 0.3, 0.45, 0, 0.675, 0); for (const [y, r] of [[0.1, 0.285], [0.38, 0.305], [0.55, 0.305], [0.82, 0.28]]) c(DARK, r, r, 0.05, 0, y, 0); },
  hut: (b, c, col, k, m) => {      // a bar built onto the end wall of a house (its back is that wall): plank front with a wide hatch and its counter, staff door, flat tiled roof
    const H = 2.02;
    for (const x of [-2.8, 1.72, 2.8]) b(WOOD, 0.1, H, 2.3, x, H / 2, 0);
    b('#b9b0a0', 5.6, H, 0.06, 0, H / 2, 1.12);
    for (let i = 0; i < 16; i++) b(i % 3 ? WOOD : PLANK, 0.275, 1.0, 0.05, -2.61 + i * 0.28, 0.5, -1.1);
    b(WOOD, 5.7, 0.26, 0.06, 0, 1.92, -1.1); b(PLANK, 4.5, 0.06, 0.5, -0.54, 1.05, -1.15);
    b(PLANK, 0.92, 1.8, 0.05, 2.26, 0.9, -1.09); b('#c9ccce', 0.03, 0.14, 0.05, 1.92, 0.98, -1.14);
    b(col, 5.9, 0.1, 2.62, 0, H + 0.09, -0.12); b(DARK, 5.9, 0.07, 0.09, 0, H + 0.03, -1.46);                                                 // roof, gutter
    b(DARK, 4.4, 0.04, 2.1, -0.54, 0.03, 0); for (const y of [1.3, 1.68]) b(PLANK, 4.2, 0.04, 0.26, -0.54, y, 0.96);
    for (let i = 0; i < 18; i++) c(['#3d6b3a', '#7a4a22', '#c9d3cf', '#a8342b', '#d7a52c'][i % 5], 0.04, 0.045, 0.26, -2.5 + i * 0.23, i % 2 ? 1.45 : 1.83, 0.94, 7);
    b('#d9dadb', 0.7, 0.85, 0.55, 1.2, 0.45, 0.75);                                                                                          // fridge
    for (const x of [-1.6, 0.4]) { b('#c9ccce', 0.1, 0.34, 0.1, x, 1.25, -1.05); b('#c9ccce', 0.4, 0.05, 0.06, x, 1.42, -1.05); }             // taps
    b('#22262a', 1.0, 0.6, 0.03, -2.1, 0.55, -1.14);                                                                                         // slate with the menu
  },
  basin: (b, c, col, k, m) => {      // round stone rim, water in it
    const pts = [[0.82, 0.02], [0.82, 0.34], [1.05, 0.34], [1.05, 0]].map(([x, y]) => new THREE.Vector2(x, y));
    k.add(new THREE.LatheGeometry(pts, 24), col, m); k.add(new THREE.CylinderGeometry(0.83, 0.83, 0.02, 24).translate(0, 0.2, 0), '#2b3a38', m); c(col, 0.07, 0.1, 0.42, 0, 0.21, 0, 10);
  },
};

/** Fronts, awnings, lamps, bulbs, single things: { solid, glow } merged geometries in world space around (ox, oz). */
export function buildFixed(v, ox, oz) {
  const k = kit(true), g = kit(true);
  const col = (i) => (i < 0 ? '#ffffff' : v.colours[i]);
  const frame = (it) => new THREE.Matrix4().makeRotationY(-it.h).setPosition(it.x - ox, it.y, it.z - oz);
  const on = (kitTo, m) => (hex, w, h, d, x, y, z, rx = 0) => kitTo.add(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), hex, m);
  for (const f of v.fronts) {
    const b = on(k, frame(f)), H = f.height, w = f.w, n = Math.max(3, Math.round(w / 1.15)), pw = w / n, door = n >> 1, base = H - 2.55 + 0.62;
    b(col(f.frame), w + 0.1, 0.2, 0.14, 0, H - 0.1, -0.05);                                   // head
    b(col(f.base), w, base + 0.5, 0.1, 0, base / 2 - 0.25, -0.03);                            // foot, into the slope
    b(col(f.glass), w, H - base - 0.15, 0.03, 0, (H + base) / 2 - 0.08, -0.005);
    for (let i = 0; i <= n; i++) b(col(f.frame), 0.12, H + 0.1, 0.13, -w / 2 + i * pw, H / 2 - 0.05, -0.05);
    b(col(f.frame), w, 0.08, 0.1, 0, H - 0.62, -0.05);                                        // transom
    for (let i = 0; i < n; i++) if (i !== door) b(col(f.frame), pw, 0.09, 0.16, -w / 2 + (i + 0.5) * pw, base + 0.02, -0.06);
    const x = -w / 2 + (door + 0.5) * pw;                                                      // the door: panel, pane, handle
    b(col(f.frame), pw, H - 0.66, 0.06, x, (H - 0.66) / 2, -0.075);
    b(col(f.glass), pw - 0.36, H - base - 0.95, 0.02, x, (H - 0.75 + base) / 2 + 0.02, -0.11);
    b('#b99a4c', 0.03, 0.26, 0.05, x + pw / 2 - 0.16, H - 1.5, -0.12);
  }
  for (const a of v.awnings) {
    const m = frame(a), D = 1.35, dy = 0.42, n = a.c2 >= 0 ? Math.round(a.w / 0.28) : 1, sw = a.w / n, L = Math.hypot(D, dy);
    for (let i = 0; i < n; i++) {
      const b = on(k, m), hex = col(i % 2 ? a.c2 : a.c), x = -a.w / 2 + (i + 0.5) * sw;
      b(hex, sw, 0.025, L, x, -dy / 2, -D / 2, -Math.atan2(dy, D));
      b(hex, sw, 0.2, 0.02, x, -dy - 0.09, -D);
    }
    if (a.bulbs) for (let i = 0, q = Math.round(a.w / 0.45); i < q; i++) g.add(new THREE.IcosahedronGeometry(0.05, 1).translate(-a.w / 2 + ((i + 0.5) * a.w) / q, -dy - 0.24, -D - 0.02), '#ffe2a8', m);
  }
  for (const l of v.lamps) {
    const m = frame(l), b = on(k, m), q = on(g, m);
    if (l.kind === 0) { b(DARK, 0.05, 0.3, 0.03, 0, 0, 0); b(DARK, 0.03, 0.03, 0.3, 0, 0.16, -0.14); b(DARK, 0.2, 0.04, 0.2, 0, 0.13, -0.27); b(DARK, 0.14, 0.03, 0.14, 0, -0.2, -0.27); for (const x of [-0.08, 0.08]) for (const z of [-0.35, -0.19]) b(DARK, 0.015, 0.32, 0.015, x, -0.03, z); q('#ffdc9a', 0.12, 0.27, 0.12, 0, -0.04, -0.27); }
    else { b(DARK, 0.03, 0.03, 0.34, 0, 0.05, -0.17); b(DARK, 0.18, 0.1, 0.18, 0, 0, -0.34); q('#ffe2a8', 0.12, 0.02, 0.12, 0, -0.06, -0.34); }
  }
  for (const [x0, y0, z0, x1, y1, z1] of v.bulbs) {
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(2, Math.round(L / 0.55)), P = (t) => [x0 - ox + (x1 - x0) * t, y0 + (y1 - y0) * t - 0.32 * 4 * t * (1 - t), z0 - oz + (z1 - z0) * t];
    for (let i = 0; i < n; i++) {
      const a = new THREE.Vector3(...P(i / n)), b = new THREE.Vector3(...P((i + 1) / n)), d = b.clone().sub(a), len = d.length();
      k.add(new THREE.CylinderGeometry(0.008, 0.008, len, 3, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a.add(b).multiplyScalar(0.5).toArray()), DARK);
      g.add(new THREE.OctahedronGeometry(0.058, 1).translate(...new THREE.Vector3(...P((i + 0.5) / n)).toArray()), '#ffd893');
    }
  }
  for (const t of v.things) THINGS[t.kind]((hex, w, h, d, x, y, z) => on(k, frame(t))(hex, w, h, d, x, y, z), (hex, a, b, h, x, y, z, n = 14) => k.add(new THREE.CylinderGeometry(a, b, h, n).translate(x, y, z), hex, frame(t)), col(t.c), k, frame(t));
  const any = (list) => list.length > 0;
  return {
    solid: any(v.fronts) || any(v.awnings) || any(v.lamps) || any(v.bulbs) || any(v.things) ? k.done() : null,
    glow: any(v.lamps) || any(v.bulbs) || v.awnings.some((a) => a.bulbs) ? g.done() : null,
  };
}
