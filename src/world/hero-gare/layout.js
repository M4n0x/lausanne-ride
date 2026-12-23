// Shared layout for the Gare hero (Node-safe): station frame transforms and the canopy column grid, used by the
// renderer (canopy.js), the colliders and the tests.
export const GARE_FILE = 'hero-gare/gare.json';
export const NEAR_DIST = 150; // full detail within this distance of the building's footprint (+ hysteresis)
export const HYST = 25;

/** Station frame: u along the building (west → east), v across (north → south). World x/z ↔ local u/v. */
export function makeFrame(f) {
  const c = Math.cos(f.theta), s = Math.sin(f.theta);
  return {
    theta: f.theta, ox: f.ox, oz: f.oz,
    toLocal(x, z) { const dx = x - f.ox, dz = z - f.oz; return [dx * c + dz * s, -dx * s + dz * c]; },
    toWorld(u, v) { return [f.ox + u * c - v * s, f.oz + u * s + v * c]; },
  };
}

/** Platform centre line lookup: name → (u) → [v, width, top] | null (linear between the 2 m samples). */
export function platformAt(D, name) {
  const p = D.platforms.find((q) => q.name === name);
  if (!p) return () => null;
  const pts = p.pts;
  return (u) => {
    if (u < pts[0][0] || u > pts[pts.length - 1][0]) return null;
    let i = 0;
    while (i + 1 < pts.length && pts[i + 1][0] < u) i++;
    const a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)];
    const t = b[0] === a[0] ? 0 : (u - a[0]) / (b[0] - a[0]);
    return [a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2]), a[3] + t * (b[3] - a[3])];
  };
}

/** Big hall roof height at v (gable, ridge along u). */
export function hallRoofY(H, v) {
  if (v <= H.vRidge) return H.eaveN + (H.ridge - H.eaveN) * Math.max(0, (v - H.vN) / (H.vRidge - H.vN));
  return H.eaveS + (H.ridge - H.eaveS) * Math.max(0, (H.vS - v) / (H.vS - H.vRidge));
}
/** Bottom chord of the hall trusses at v (cambered). */
export function hallChordY(H, v) {
  const half = v <= H.vRidge ? H.vRidge - H.vN : H.vS - H.vRidge;
  const e = v <= H.vRidge ? H.eaveN : H.eaveS;
  return e - 0.6 + (H.ridge - e) * 0.3 * Math.max(0, 1 - Math.abs(v - H.vRidge) / half);
}
export const HALL_ROWS = ['3-4', '5-6', '7-8'];

/** Truss / column lines of the big hall (u values, gable trusses included). */
export function hallLines(H) {
  const n = Math.max(2, Math.round((H.u1 - H.u0 - 1.2) / 10.3));
  return Array.from({ length: n + 1 }, (_, k) => H.u0 + 0.6 + (k * (H.u1 - H.u0 - 1.2)) / n);
}

/**
 * Every canopy column: { u, v, y0 (platform top), y1 (top), r (collider radius), kind }.
 * Hall: on the platform centre lines at every truss line. Platform 1: 2.1 m inside the canopy edge, every ~9.8 m.
 * East canopies: on their platform centre lines every ~9.6 m.
 */
export function canopyColumns(D) {
  const cols = [];
  const H = D.hallRoof;
  for (const row of HALL_ROWS) {
    const at = platformAt(D, row);
    for (const u of hallLines(H)) {
      const p = at(u);
      if (!p || p[1] < 3) continue;
      cols.push({ u, v: p[0], y0: p[2], y1: hallChordY(H, p[0]), r: 0.3, kind: 'hall', row });
    }
  }
  for (const c of D.canopies) {
    const secs = c.secs.filter((s) => s[2] - s[1] > 3);
    if (secs.length < 2) continue;
    const a = secs[0][0], b = secs[secs.length - 1][0];
    const isP1 = c.name === 'platform-1';
    const step = isP1 ? 9.8 : 9.6;
    const n = Math.max(1, Math.round((b - a - 2) / step));
    const row = isP1 ? '1' : c.name.replace('east-', '');
    const at = platformAt(D, row);
    for (let k = 0; k <= n; k++) {
      const u = a + 1 + (k * (b - a - 2)) / n;
      const s = secAt(secs, u);
      const p = at(u);
      if (!s || !p || p[1] < 3) continue;
      let v = isP1 ? s[2] - 2.1 : p[0];
      // keep the column on the platform (≥ 1.2 m from its edges)
      v = Math.min(Math.max(v, p[0] - p[1] / 2 + 1.2), p[0] + p[1] / 2 - 1.2);
      if (v < s[1] + 0.5 || v > s[2] - 0.5) continue;
      cols.push({ u, v, y0: p[2], y1: s[3] - 0.25, r: 0.22, kind: c.name, row });
    }
  }
  // columns moved off the footways that cross the platforms (pipeline: [u, v, du, dv]): du ≠ 0 moves the column
  // along the platform; dv > 0 splits it into a pair at v ± dv (flanking a stair / ramp opening); dv null drops it.
  for (const [u0, v0, du, dv] of D.columnShift ?? []) {
    const i = cols.findIndex((c) => Math.abs(c.u - u0) < 0.02 && Math.abs(c.v - v0) < 0.02 && !c.moved);
    if (i < 0) continue;
    const c = cols[i];
    const p = platformAt(D, c.row)(c.u + du);
    if (!p || (!du && dv == null)) { cols.splice(i, 1); continue; }
    if (du) { c.u += du; c.y0 = p[2]; c.moved = true; continue; }
    cols.splice(i, 1, { ...c, v: c.v - dv, vRow: c.v, moved: true, pair: -1 }, { ...c, v: c.v + dv, vRow: c.v, moved: true, pair: 1 });
  }
  return cols;
}
/** Section of a strip at u (nearest of the 2 m samples, interpolated). */
export function secAt(secs, u) {
  if (u < secs[0][0] - 1 || u > secs[secs.length - 1][0] + 1) return null;
  let i = 0;
  while (i + 1 < secs.length && secs[i + 1][0] < u) i++;
  const a = secs[i], b = secs[Math.min(i + 1, secs.length - 1)];
  const t = b[0] === a[0] ? 0 : Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0])));
  return [u, a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2]), a[3] + t * (b[3] - a[3])];
}
