// Shared layout for the Gare hero (Node-safe): the frame of the station, its platforms and the roof of the big hall, used by the renderer, the colliders and the tests.
// The posts under the roofs and what else carries them: yard-plan.js.
export { canopyColumns, roofOver } from './yard-plan.js';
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

/** (w28) Across the big hall at u: v of its north edge, ridge and south edge. It bends with the tracks at its west end. */
export function hallAt(H, u) {
  const B = H.bend;
  let i = 0;
  while (i + 2 < B.length && B[i + 1][0] < u) i++;
  const a = B[i], b = B[i + 1], t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0])));
  return [1, 2, 3].map((k) => a[k] + t * (b[k] - a[k]));
}
/** Roof of the big hall at (u, v): its two plain slopes, without the glass and the ridge that are raised on them (canopy.js). */
export function hallRoofY(H, u, v) {
  const [n, r, s] = hallAt(H, u);
  return v <= r ? H.eaveN + (H.ridge - H.eaveN) * Math.max(0, (v - n) / (r - n)) : H.eaveS + (H.ridge - H.eaveS) * Math.max(0, (s - v) / (s - r));
}
