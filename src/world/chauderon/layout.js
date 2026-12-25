// Place Chauderon, the yard under the square (w19): what stands there and no other layer draws. Placed by hand on the laser points
// and the aerial photo of 2025. No three.js, no DOM. The ground, the front of the square and the decks (ramp, escalators, gallery) are
// data of their own: pipeline/terrain/laser25.json, pipeline/walls/west.py, pipeline/roads/deck_west.py.
export const YARD = 488.66;                       // the yard is level
const RED = [0.42, 0.10, 0.06], ORANGE = [0.62, 0.27, 0.09], WOOD = [0.24, 0.14, 0.07], WHITE = [0.72, 0.71, 0.68];

// the canopy of the terrace: [x, z, top], north edge west to east, then the south edge back
export const CANOPY = [[-656.0, -1011.0, 492.05], [-643.0, -1005.6, 492.0], [-644.4, -1002.8, 491.5], [-657.4, -1008.1, 491.55]];
// the glass roof between it and the front of the square
export const GLASS = [[-655.6, -1013.3, 492.45], [-642.0, -1008.2, 492.4], [-642.9, -1005.7, 492.12], [-656.0, -1011.1, 492.12]];
export const PARASOLS = [[-655.8, -1005.1], [-653.3, -1005.3]];         // (beside the footway 46895348, which leads through the terrace)
export const TABLES = [[-655.8, -1005.1], [-653.3, -1005.3], [-650.6, -1005.2], [-648.0, -1004.3]];
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** The posts under both edges of the canopy: [x, z, top]. */
export function posts() {
  const out = [];
  for (const [a, b] of [[CANOPY[0], CANOPY[1]], [CANOPY[3], CANOPY[2]]]) for (const t of [0.03, 0.27, 0.5, 0.73, 0.97]) out.push(lerp(a, b, t));
  return out.map(([x, z, y]) => [x, z, y - 0.18]);
}

class Kit {
  constructor() { this.pos = []; this.nrm = []; this.col = []; }
  tri(a, b, c, col) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const p of [a, b, c]) { this.pos.push(...p); this.nrm.push(n[0] / l, n[1] / l, n[2] / l); this.col.push(...col); }
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  /** Upright prism over a ring of [x, z, top], `h` thick or down to `y0`; closed. */
  slab(ring, h, col, edge = col) {
    let area = 0;
    ring.forEach(([x, z], i) => { const [u, w] = ring[(i + 1) % ring.length]; area += x * w - u * z; });
    const R = area < 0 ? ring : [...ring].reverse(), n = R.length, T = R.map(([x, z, y]) => [x, y, z]), B = R.map(([x, z, y]) => [x, y - h, z]);
    for (let i = 1; i + 1 < n; i++) { this.tri(T[0], T[i], T[i + 1], col); this.tri(B[0], B[i + 1], B[i], edge); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(T[i], B[i], B[j], T[j], edge); }
  }
  box(x, z, w, d, y0, y1, col) { this.slab([[x - w / 2, z - d / 2, y1], [x + w / 2, z - d / 2, y1], [x + w / 2, z + d / 2, y1], [x - w / 2, z + d / 2, y1]], y1 - y0, col); }
}

/** { solid, glass }: triangles with normals and colours. */
export function build() {
  const solid = new Kit(), glass = new Kit();
  solid.slab(CANOPY, 0.18, ORANGE, RED);
  for (const [x, z, y] of posts()) solid.box(x, z, 0.12, 0.12, YARD - 0.1, y, RED);
  glass.slab(GLASS, 0.03, [1, 1, 1]);
  for (let k = 0; k <= 10; k++) {                                  // its bars, across and along
    const a = lerp(GLASS[0], GLASS[1], k / 10), b = lerp(GLASS[3], GLASS[2], k / 10), n = [0.025, 0.01];
    solid.slab([[a[0] - n[0], a[1] - n[1], a[2] + 0.03], [a[0] + n[0], a[1] + n[1], a[2] + 0.03], [b[0] + n[0], b[1] + n[1], b[2] + 0.03], [b[0] - n[0], b[1] - n[1], b[2] + 0.03]], 0.09, RED);
  }
  for (const [a, b] of [[GLASS[0], GLASS[1]], [GLASS[3], GLASS[2]]]) solid.slab([[a[0], a[1] - 0.04, a[2] + 0.03], [b[0], b[1] - 0.04, b[2] + 0.03], [b[0], b[1] + 0.04, b[2] + 0.03], [a[0], a[1] + 0.04, a[2] + 0.03]], 0.1, RED);
  for (const [x, z] of PARASOLS) {
    solid.box(x, z, 0.05, 0.05, YARD, YARD + 2.45, WOOD);
    for (let k = 0; k < 8; k++) {
      const p = (i) => [x + 1.35 * Math.sin(i * Math.PI / 4), YARD + 2.05, z + 1.35 * Math.cos(i * Math.PI / 4)], top = [x, YARD + 2.55, z], c = k % 2 ? WHITE : [0.55, 0.05, 0.05];
      solid.tri(top, p(k), p(k + 1), c); solid.tri(top, p(k + 1), p(k), c);
    }
  }
  for (const [x, z] of TABLES) {
    solid.box(x, z, 0.75, 0.75, YARD + 0.7, YARD + 0.74, WOOD);
    solid.box(x + 0.12, z, 0.06, 0.06, YARD, YARD + 0.7, RED);
    for (const [dx, dz] of [[0.75, 0], [-0.75, 0], [0, 0.75], [0, -0.75]]) {
      solid.box(x + dx, z + dz, 0.42, 0.42, YARD + 0.42, YARD + 0.46, WOOD);
      solid.box(x + dx * 1.26, z + dz * 1.26, dx ? 0.04 : 0.42, dz ? 0.04 : 0.42, YARD, YARD + 0.85, WOOD);
    }
  }
  return { solid, glass };
}
