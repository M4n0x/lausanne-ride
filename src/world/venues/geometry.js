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

/** Fronts, awnings, lamps, bulbs: { solid, glow } merged geometries in world space around (ox, oz). */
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
      g.add(new THREE.IcosahedronGeometry(0.055, 1).translate(...new THREE.Vector3(...P((i + 0.5) / n)).toArray()), '#ffd893');
    }
  }
  const any = (list) => list.length > 0;
  return {
    solid: any(v.fronts) || any(v.awnings) || any(v.lamps) || any(v.bulbs) ? k.done() : null,
    glow: any(v.lamps) || any(v.bulbs) || v.awnings.some((a) => a.bulbs) ? g.done() : null,
  };
}
