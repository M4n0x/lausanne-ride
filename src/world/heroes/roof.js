// Escaliers du Marché roof plan (Node-safe): the covered stretches of each flight are roofed in straight sections
// (like the real timber roof, which follows the stairs in straight stepped pieces, never curved). Colliders
// (post circles), the camera ceiling and the render all read the same sections.
import { POST_OFFSET, ROOF_CLEAR } from './layout.js';

const TOL = 0.22;    // max distance of the stair line from a section axis (m)
const MIN_LEN = 2.6; // sections shorter than this are merged into a neighbour when the line allows (m)
const MERGE_TOL = 2.0; // in TOL units
const STEP = 0.25;   // neighbouring sections' eaves differ by at least this much at a joint (one laps over the other)
export const EXT_JOINT = 0.4; // sections overlap at joints (stepped roofs)
export const EXT_END = 0.55;  // gable overhang at the end of a covered run

const VTOL = 0.4; // max vertical distance of the deck from a straight slope over the section (m)

/** Worst station of i0..i1 against the chord i0→i1: [index, error in TOL units] (plan and profile). */
function worst(st, i0, i1) {
  const ax = st.x[i0], az = st.z[i0], dx = st.x[i1] - ax, dz = st.z[i1] - az, l = Math.hypot(dx, dz) || 1;
  const ds = st.s[i1] - st.s[i0] || 1;
  let w = -1, m = 0;
  for (let i = i0 + 1; i < i1; i++) {
    const lat = Math.abs(((st.x[i] - ax) * dz - (st.z[i] - az) * dx) / l) / TOL;
    const y = st.deck[i0] + ((st.deck[i1] - st.deck[i0]) * (st.s[i] - st.s[i0])) / ds;
    const e = Math.max(lat, Math.abs(st.deck[i] - y) / VTOL);
    if (e > m) { m = e; w = i; }
  }
  return [w, m];
}

function simplify(st, i0, i1, out) {
  // Douglas–Peucker on the station centreline (plan + deck profile)
  const [w, m] = worst(st, i0, i1);
  if (m <= 1) { out.push(i1); return; }
  simplify(st, i0, w, out);
  simplify(st, w, i1, out);
}

/**
 * Straight roof sections of a stair piece: [{ i0, i1, ax, az, tx, tz, nx, nz, len, e0, g, ext0, ext1 }].
 * Axis from station i0 to i1 (unit T = (tx, tz), left normal N = (tz, −tx) like the stations), eave underside
 * e(s) = e0 + g·s for s along T from (ax, az), clear of deck + ROOF_CLEAR over every covered station.
 */
export function roofSections(st) {
  const runs = [];
  for (let i = 0; i < st.n; i++) {
    if (!st.roof[i]) continue;
    if (i === 0 || !st.roof[i - 1]) runs.push([i, i]);
    runs[runs.length - 1][1] = i;
  }
  const out = [];
  for (const [r0, r1] of runs) {
    if (st.s[r1] - st.s[r0] < 1) continue;
    const v = [r0];
    simplify(st, r0, r1, v);
    // merge short sections where the line allows it
    for (;;) {
      let best = -1, bd = MERGE_TOL;
      for (let k = 1; k + 1 < v.length; k++) {
        const short = Math.min(st.s[v[k]] - st.s[v[k - 1]], st.s[v[k + 1]] - st.s[v[k]]);
        if (short >= MIN_LEN) continue;
        const d = worst(st, v[k - 1], v[k + 1])[1];
        if (d < bd) { bd = d; best = k; }
      }
      if (best < 0) break;
      v.splice(best, 1);
    }
    const secs = [];
    for (let k = 0; k + 1 < v.length; k++) {
      const i0 = v[k], i1 = v[k + 1];
      const ax = st.x[i0], az = st.z[i0];
      let tx = st.x[i1] - ax, tz = st.z[i1] - az;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len; tz /= len;
      // least-squares line through deck + clearance, then lifted to clear every station
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      const pts = [];
      for (let i = i0; i <= i1; i++) {
        const s = (st.x[i] - ax) * tx + (st.z[i] - az) * tz, y = st.deck[i] + ROOF_CLEAR;
        pts.push([s, y]);
        n++; sx += s; sy += y; sxx += s * s; sxy += s * y;
      }
      const den = n * sxx - sx * sx;
      const g = den > 1e-9 ? (n * sxy - sx * sy) / den : 0;
      let e0 = (sy - g * sx) / n;
      for (const [s, y] of pts) e0 = Math.max(e0, y - g * s);
      secs.push({ i0, i1, ax, az, tx, tz, nx: tz, nz: -tx, len, e0, g, ext0: k === 0 ? EXT_END : EXT_JOINT, ext1: k + 2 === v.length ? EXT_END : EXT_JOINT });
    }
    // stepped joints: one section's eave clears the other's by STEP at the joint (usually the uphill one; when the
    // fitted lines already step down by more than STEP the downhill roof simply laps over)
    const order = st.up > 0 ? secs : [...secs].reverse();
    for (let k = 1; k < order.length; k++) {
      const lo = order[k - 1], hi = order[k];
      const j = st.up > 0 ? hi.i0 : hi.i1;
      const yLo = eaveAt(lo, st.x[j], st.z[j]), yHi = eaveAt(hi, st.x[j], st.z[j]);
      const d = yHi - yLo;
      if (d > -STEP && d < STEP) hi.e0 += STEP - d;
    }
    out.push(...secs);
  }
  return out;
}

/** Eave underside of a section above (x, z) (extrapolated along the axis). */
export function eaveAt(sec, x, z) {
  return sec.e0 + sec.g * ((x - sec.ax) * sec.tx + (z - sec.az) * sec.tz);
}

/** The section covering station i (the downhill one at a joint), or null. */
export function sectionOf(secs, st, i) {
  let hit = null;
  for (const s of secs) if (i >= s.i0 && i <= s.i1) {
    if (!hit) hit = s;
    else if ((st.up > 0) === (s.i0 < hit.i0)) hit = s;
  }
  return hit;
}

/** Roof post position for station i, side ±1: on the section's eave-beam line (POST_OFFSET from its axis). */
export function postXZ(secs, st, i, side) {
  const sec = sectionOf(secs, st, i);
  if (!sec) return [st.x[i] + st.nx[i] * POST_OFFSET * side, st.z[i] + st.nz[i] * POST_OFFSET * side];
  const s = (st.x[i] - sec.ax) * sec.tx + (st.z[i] - sec.az) * sec.tz;
  return [sec.ax + sec.tx * s + sec.nx * POST_OFFSET * side, sec.az + sec.tz * s + sec.nz * POST_OFFSET * side];
}
