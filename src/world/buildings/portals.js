// Frames round the mouths of passages (w19): where a path goes through a house, the facade has a portal, not a hole. Jambs and a lintel of
// stone blocks on old houses, a slim plain frame on the others, a round arch of dressed stone where pipeline/buildings/passages.json says so.
// Data: the mouths at the end of shopfronts.bin.gz (from openings.json); the facade keeps its windows off them (shopfronts.js, panel mask).
// Node-safe: geometry only.

const LOOK = [
  { w: 0.28, head: 0.32, proud: 0.07, block: 0.46, rgb: [0.39, 0.36, 0.295] },
  { w: 0.15, head: 0.2, proud: 0.045, block: 0, rgb: [0.40, 0.39, 0.37] },
  { w: 0.34, head: 0.34, proud: 0.09, block: 0.42, rgb: [0.35, 0.29, 0.19] },
];
const LAP = 0.04, DEEP = 0.3;        // over the edge of the opening, into the wall
const FOOT = 0.6;                    // under the street
// Moulded bands that run on from an arch along the house: [points outside the wall, level, building]
const BANDS = [{ building: 744, y: 3.28, pts: [[27.0, -911.35], [25.0, -906.01], [32.0, -904.87]] }];

/** { position, normal, color } of all frames, 12 to 40 blocks each. mouths: [{ x0, z0, x1, z1, y0, y1, top, look, half, building }]. */
export function portalGeometry(mouths) {
  const P = [], N = [], C = [];
  const tri = (a, b, c, col) => {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n);
    if (l < 1e-7) return;
    n = n.map((q) => q / l);
    for (const p of [a, b, c]) { P.push(...p); N.push(...n); C.push(...col); }
  };
  /** Prism over the outline q (4 points [s, y] on the wall, clockwise seen from outside), from depth d0 to d1 outwards. */
  const prism = (at, q, d0, d1, col) => {
    const back = q.map(([s, y]) => at(s, y, d0)), front = q.map(([s, y]) => at(s, y, d1));
    tri(front[0], front[1], front[2], col); tri(front[0], front[2], front[3], col);
    if (d0 < 0) { tri(back[0], back[2], back[1], col); tri(back[0], back[3], back[2], col); }        // (seen from inside where the way meets the wall askew)
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(back[i], back[j], front[j], col); tri(back[i], front[j], front[i], col); }
  };
  for (const m of mouths) {
    const L = Math.hypot(m.x1 - m.x0, m.z1 - m.z0), k = LOOK[m.look] || LOOK[0];
    if (L < 0.5 || m.look === 3) continue;                                  // (3: a model has its own frame there)
    const tx = (m.x1 - m.x0) / L, tz = (m.z1 - m.z0) / L;                   // outwards = (tz, -tx)
    // the reveal of an arch goes in along the passage, i.e. towards its other mouth: square to the wall it left a slit on one side
    const far = m.look === 2 && mouths.find((q) => q !== m && q.look === 2 && q.building === m.building);
    const ux = far ? far.x0 + far.x1 - m.x0 - m.x1 : 0, uz = far ? far.z0 + far.z1 - m.z0 - m.z1 : 0, into = uz * tx - ux * tz;
    const skew = into > 1e-3 ? Math.max(-2, Math.min(2, (ux * tx + uz * tz) / into)) : 0;
    const at = (s, y, d) => { const e = d < 0 ? s - d * skew : s; return [m.x0 + tx * e + tz * d, y, m.z0 + tz * e - tx * d]; };
    // seen from outside, s runs to the left: [s0, y0] → [s0, y1] → [s1, y1] → [s1, y0] is anticlockwise from there
    const box = (s0, s1, y0, y1, d1, col) => prism(at, [[s0, y0], [s0, y1], [s1, y1], [s1, y0]], -DEEP, d1, col);
    const tone = (i) => { const h = Math.sin((m.x0 + i * 7.3) * 12.9898 + m.z0 * 78.233) * 43758.5453; return k.rgb.map((q) => q * (k.block ? 0.93 + 0.14 * (h - Math.floor(h)) : 1)); };
    const spring = m.look === 2 ? m.top - m.half : m.top - LAP;
    let i = 0;
    for (const [a, b, y] of [[-k.w, LAP, m.y0], [L - LAP, L + k.w, m.y1]]) {
      const foot = y - FOOT, n = k.block ? Math.max(1, Math.round((spring - y) / k.block)) : 1;
      for (let j = 0; j < n; j++) {
        const lo = j ? y + ((spring - y) * j) / n : foot, hi = y + ((spring - y) * (j + 1)) / n, out = k.block && j % 2 ? 0.07 : 0;       // long and short
        box(a < 0 ? a - out : a, a < 0 ? b : b + out, lo, hi, k.proud - (j % 2 ? 0.012 : 0), tone(i++));
      }
    }
    if (m.look !== 2) {
      const n = k.block ? 5 : 1, a = -k.w - (k.block ? 0.06 : 0), w = L - 2 * a;
      for (let j = 0; j < n; j++) box(a + (w * j) / n, a + (w * (j + 1)) / n, spring, m.top + k.head, k.proud + (j === 2 ? 0.02 : 0), tone(i++));
      continue;
    }
    // the arch: an ellipse where the way meets the wall askew
    const N0 = 13, c = L / 2, on = (t, o) => [c - (c + o) * Math.cos(t), spring + (m.half + o) * Math.sin(t)];
    for (let j = 0; j < N0; j++) {
      const t0 = (Math.PI * j) / N0, t1 = (Math.PI * (j + 1)) / N0, mid = (t0 + t1) / 2, col = tone(i++);
      for (const [p, q] of [[t0, mid], [mid, t1]]) {
        prism(at, [on(p, -LAP), on(p, k.w), on(q, k.w), on(q, -LAP)], -DEEP, k.proud, col);
        prism(at, [on(p, -LAP), on(p, 0.09), on(q, 0.09), on(q, -LAP)], k.proud, k.proud + 0.045, col.map((v) => v * 1.05));        // roll along the edge
      }
    }
  }
  for (const b of BANDS) {
    const m = mouths.find((q) => q.building === b.building && q.look === 2);
    if (!m) continue;
    const y = Math.min(m.y0, m.y1) + b.y, col = LOOK[2].rgb;
    const dir = b.pts.slice(1).map((q, i) => { const d = [q[0] - b.pts[i][0], q[1] - b.pts[i][1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; });
    // outwards = right of the line (the house lies on its left), mitred at the corner
    const off = b.pts.map((_, i) => {
      const u = dir[Math.max(0, i - 1)], v = dir[Math.min(dir.length - 1, i)], n = [-u[1] - v[1], u[0] + v[0]], q = 2 / (n[0] ** 2 + n[1] ** 2);
      return [n[0] * q, n[1] * q];
    });
    for (const [lo, hi, d] of [[0, 0.07, 0.06], [0.07, 0.15, 0.12], [0.15, 0.2, 0.17]]) for (let i = 0; i < dir.length; i++) {
      const at = (e, o, h) => [b.pts[e][0] + off[e][0] * o, y + h, b.pts[e][1] + off[e][1] * o];
      const r = [at(i, -0.1, lo), at(i + 1, -0.1, lo), at(i + 1, d, lo), at(i, d, lo), at(i, -0.1, hi), at(i + 1, -0.1, hi), at(i + 1, d, hi), at(i, d, hi)];
      for (const [p, q, s, t] of [[3, 2, 6, 7], [7, 6, 5, 4], [0, 1, 2, 3], [0, 3, 7, 4], [2, 1, 5, 6]]) { tri(r[p], r[q], r[s], col); tri(r[p], r[s], r[t], col); }
    }
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), color: new Float32Array(C) };
}

// Gates of garages and loading bays (w19): a leaf of horizontal sections in a slim frame, on the wall.
const LEAF = [[0.42, 0.43, 0.43], [0.30, 0.31, 0.32], [0.50, 0.48, 0.44], [0.17, 0.24, 0.20]];

/** { position, normal, color }, about 200 triangles each. gates: [{ x0, z0, x1, z1, y0, y1, top, look }], outwards = (dz, -dx). */
export function gateGeometry(gates) {
  const P = [], N = [], C = [];
  for (const g of gates) {
    const L = Math.hypot(g.x1 - g.x0, g.z1 - g.z0), tx = (g.x1 - g.x0) / L, tz = (g.z1 - g.z0) / L, leaf = LEAF[g.look % LEAF.length];
    const at = (s, y, d) => [g.x0 + tx * s + tz * d, y, g.z0 + tz * s - tx * d];
    const quad = (a, b, c, d, n, col) => { for (const p of [a, b, c, a, c, d]) { P.push(...p); N.push(...n); C.push(...col); } };
    const out = [tz, 0, -tx];
    const box = (s0, s1, y0, y1, d, col) => {                    // front, both sides, top and underside
      quad(at(s0, y0, d), at(s0, y1, d), at(s1, y1, d), at(s1, y0, d), out, col);
      quad(at(s0, y0, 0), at(s0, y1, 0), at(s0, y1, d), at(s0, y0, d), [-tx, 0, -tz], col);
      quad(at(s1, y0, d), at(s1, y1, d), at(s1, y1, 0), at(s1, y0, 0), [tx, 0, tz], col);
      quad(at(s0, y1, d), at(s0, y1, 0), at(s1, y1, 0), at(s1, y1, d), [0, 1, 0], col);
      quad(at(s0, y0, 0), at(s0, y0, d), at(s1, y0, d), at(s1, y0, 0), [0, -1, 0], col);
    };
    const foot = Math.min(g.y0, g.y1) - 0.3, floor = Math.max(g.y0, g.y1), W = 0.12, dark = leaf.map((v) => v * 0.45), rim = leaf.map((v) => v * 0.7);
    if (g.look >= 8) { door(g, L, box, at, quad, floor, foot); continue; }
    box(W, L - W, foot, g.top - W, 0.03, dark);                  // the joints between the sections
    const n = Math.max(3, Math.round((g.top - W - floor) / 0.5)), h = (g.top - W - floor) / n;
    for (let j = 0; j < n; j++) box(W + 0.02, L - W - 0.02, j ? floor + h * j + 0.015 : foot, floor + h * (j + 1) - 0.015, 0.055, leaf);
    box(0, W, foot, g.top, 0.1, rim); box(L - W, L, foot, g.top, 0.1, rim); box(W, L - W, g.top - W, g.top, 0.1, rim);
  }
  return { position: new Float32Array(P), normal: new Float32Array(N), color: new Float32Array(C) };
}

/** Doors set by hand (look 8: wood with panels, 9: glass in a dark frame with a big round handle), two leaves from 1.2 m on. */
function door(g, L, box, at, quad, floor, foot) {
  const glass = g.look === 9, F = 0.1, n = L > 1.2 ? 2 : 1, w = (L - 2 * F) / n;
  const rim = glass ? [0.05, 0.055, 0.06] : [0.42, 0.39, 0.33], leaf = glass ? [0.03, 0.045, 0.055] : [0.17, 0.045, 0.035];
  box(0, F, foot, g.top, 0.1, rim); box(L - F, L, foot, g.top, 0.1, rim); box(F, L - F, g.top - F, g.top, 0.1, rim);
  for (let i = 0; i < n; i++) {
    const a = F + w * i, b = a + w;
    box(a, b, foot, g.top - F, 0.03, leaf);
    if (glass) {
      for (const [s0, s1, y0, y1] of [[a, a + 0.07, foot, g.top - F], [b - 0.07, b, foot, g.top - F], [a, b, floor, floor + 0.12], [a, b, g.top - F - 0.08, g.top - F]]) box(s0, s1, y0, y1, 0.06, rim);
    } else for (const [lo, hi] of [[0.12, 0.42], [0.48, 0.92]]) box(a + 0.12, b - 0.12, floor + (g.top - F - floor) * lo, floor + (g.top - F - floor) * hi, 0.045, leaf.map((v) => v * 1.35));
  }
  if (!glass) return;
  const y = floor + 1.15, R = 0.3, out = [(g.z1 - g.z0) / L, 0, -(g.x1 - g.x0) / L];         // half a ring on each leaf
  for (let i = 0; i < 20; i++) {
    const p = [i, i + 1].flatMap((k) => { const t = (k / 20) * 2 * Math.PI; return [R - 0.045, R].map((r) => at(L / 2 + r * Math.cos(t), y + r * Math.sin(t), 0.1)); });
    quad(p[0], p[2], p[3], p[1], out, [0.55, 0.55, 0.54]);
  }
}

/** One mesh with all frames and gates, or null. */
export function createPortals(THREE, mouths, shadows, gates = []) {
  const a = portalGeometry(mouths), b = gateGeometry(gates), g = {};
  for (const k of ['position', 'normal', 'color']) { g[k] = new Float32Array(a[k].length + b[k].length); g[k].set(a[k]); g[k].set(b[k], a[k].length); }
  if (!g.position.length) return null;
  const geom = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'color']) geom.setAttribute(k, new THREE.BufferAttribute(g[k], 3));
  const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, side: THREE.DoubleSide }));
  mesh.name = 'buildings-portals';
  mesh.receiveShadow = shadows;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
