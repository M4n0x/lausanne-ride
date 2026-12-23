// Overhead contact line geometry (Node-safe arrays): per electrified track a contact wire (zig-zag ±0.2 m at
// the supports), a messenger wire sagging between supports, droppers every ~9 m. Ribbons: two vertices per
// point, attribute `wire` = (tangent xyz, ±radius); the material widens them to ≥ 1.2 px (see materials.js).
// Owner: rail agent.

export const R_CONTACT = 0.0062;  // 120 mm² grooved copper
export const R_MESSENGER = 0.0055;
export const R_DROPPER = 0.0025;
const STAGGER = 0.2;

export class Ribbons {
  constructor() { this.pos = []; this.wire = []; this.idx = []; this.verts = 0; }
  /** pts [[x,y,z]...] (already subdivided) */
  line(pts, r) {
    if (pts.length < 2) return;
    const v0 = this.verts;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      for (const s of [1, -1]) { this.pos.push(pts[i][0], pts[i][1], pts[i][2]); this.wire.push(tx, ty, tz, s * r); }
      this.verts += 2;
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = v0 + 2 * i;
      this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); // front faces the camera (wS × wT ∥ −wC⊥)
    }
  }
  arrays() { return { position: new Float32Array(this.pos), wire: new Float32Array(this.wire), index: new Uint32Array(this.idx) }; }
}

/** data = decodeRail() → Ribbons arrays + stats */
export function buildWires(data) {
  const R = new Ribbons();
  const CW = data.cwH, SYS = data.sysH, SYS_LO = data.sysLo ?? 0.45; // support y is already rail top
  let spans = 0, droppers = 0;
  for (const w of data.wires) {
    const P = w.P, n = P.length / 3;
    if (n < 2) continue;
    // support frames (left normal) for the stagger
    const sup = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = P[3 * b] - P[3 * a], dz = P[3 * b + 1] - P[3 * a + 1], L = Math.hypot(dx, dz) || 1;
      const st = (i % 2 ? 1 : -1) * STAGGER;
      // flag 3: support at a road bridge deck edge, reduced system height to pass under the deck
      const sys = w.m && w.m[i] === 3 ? SYS_LO : SYS;
      sup.push({ x: P[3 * i] - (dz / L) * st, z: P[3 * i + 1] + (dx / L) * st, xc: P[3 * i], zc: P[3 * i + 1], y: P[3 * i + 2], sys });
    }
    const cw = [], ms = [];
    for (let i = 0; i < n - 1; i++) {
      const a = sup[i], b = sup[i + 1];
      const L = Math.hypot(b.xc - a.xc, b.zc - a.zc);
      const k = Math.max(2, Math.round(L / 9));
      spans++;
      for (let j = 0; j <= k; j++) {
        if (i > 0 && j === 0) continue;
        const t = j / k;
        const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t;
        const xm = a.xc + (b.xc - a.xc) * t, zm = a.zc + (b.zc - a.zc) * t;
        const yr = a.y + (b.y - a.y) * t;
        const yc = yr + CW - 0.04 * 4 * t * (1 - t);              // slight presag of the contact wire
        const ym = yr + CW + a.sys + (b.sys - a.sys) * t - Math.max(0, Math.min(a.sys, b.sys) - 0.45) * 4 * t * (1 - t); // messenger (parabola)
        cw.push([x, yc, z]);
        ms.push([xm, ym, zm]);
        if (j > 0 && j < k) { R.line([[x, yc + 0.01, z], [xm, ym, zm]], R_DROPPER); droppers++; }
      }
    }
    R.line(cw, R_CONTACT);
    R.line(ms, R_MESSENGER);
  }
  return { arrays: R.arrays(), stats: { spans, droppers } };
}
