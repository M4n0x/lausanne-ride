// Escaliers du Marché: stair stations and walking profile from the RUNTIME heightfield. Node-safe (no three,
// no DOM) — shared by the render layer (index.js) and the colliders (colliders.js) so the treads and the
// physics deck agree exactly.
//
// A piece (public/data/heroes/heroes.json → escaliers.pieces[]) is a polyline [x0,z0,x1,z1,…] with a segment
// code per segment: 'S' steps / 'F' flat landing, + 'R' where the timber roof is.
//
// Profile: the ground envelope along the line (max of the terrain over the central 1 m), made monotone in
// the climbing direction and smoothed, then never below the terrain again. The walking surface (deck) is
// RISE above it: every tread nosing touches the deck line and every tread top is at or above the ground, so
// the terrain never pokes through the steps (whatever shape the terrain fixer gives the ground).
// The smoothing shrinks towards both ends: a flight starts at the level of the street, landing or passage it comes from.

export const RISE = 0.17;     // nominal riser (m)
export const DS = 0.25;       // station spacing (m)
const SMOOTH = 2.5;           // half-window of the moving average (m): rounds the crests so descents do not launch

function smoothLine(xs, zs, half) {
  const n = xs.length, ox = new Float64Array(n), oz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let sx = 0, sz = 0, c = 0;
    for (let k = Math.max(0, i - half); k <= Math.min(n - 1, i + half); k++) { sx += xs[k]; sz += zs[k]; c++; }
    ox[i] = sx / c; oz[i] = sz / c;
  }
  // keep the exact ends (they meet the streets)
  ox[0] = xs[0]; oz[0] = zs[0]; ox[n - 1] = xs[n - 1]; oz[n - 1] = zs[n - 1];
  return [ox, oz];
}

/**
 * Stations every DS metres along a piece: { n, s, x, z, tx, tz (unit tangent), nx, nz (left normal),
 * ground (terrain envelope), prof (smoothed monotone profile), deck (= prof + RISE), type ('S'|'F'), roof (bool),
 * canopy (LOD2 canopy top or NaN), up (+1 if the climb follows the polyline order, else −1), length }.
 */
export function stairStations(piece, hf) {
  const P = piece.pts;
  // resample the raw polyline
  const rx = [], rz = [], rs = [], seg = [];
  let L = 0;
  for (let i = 0; i + 3 < P.length; i += 2) {
    const ax = P[i], az = P[i + 1], bx = P[i + 2], bz = P[i + 3];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / DS));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) {
      rx.push(ax + ((bx - ax) * k) / n); rz.push(az + ((bz - az) * k) / n); rs.push(L + (len * k) / n);
      seg.push(piece.seg[i / 2]);
    }
    L += len;
  }
  const n = rx.length;
  const [x, z] = smoothLine(rx, rz, Math.round(1.0 / DS));
  const tx = new Float64Array(n), tz = new Float64Array(n), nx = new Float64Array(n), nz = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    let dx = x[b] - x[a], dz = z[b] - z[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    tx[i] = dx; tz[i] = dz; nx[i] = dz; nz[i] = -dx; // left of the direction of travel (x east, z south)
  }
  // ground envelope across the central metre
  const ground = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let g = -Infinity;
    for (const o of [-0.5, -0.25, 0, 0.25, 0.5]) g = Math.max(g, hf.getHeight(x[i] + nx[i] * o, z[i] + nz[i] * o));
    ground[i] = g;
  }
  const up = ground[n - 1] >= ground[0] ? 1 : -1;
  // monotone (running max in the climbing direction)
  const prof = Float64Array.from(ground);
  const order = up > 0 ? [...Array(n).keys()] : [...Array(n).keys()].reverse();
  let m = -Infinity;
  for (const i of order) { m = Math.max(m, prof[i]); prof[i] = m; }
  // smooth, then never below the envelope, then monotone again
  const full = Math.round(SMOOTH / DS);
  for (let pass = 0; pass < 2; pass++) {
    const src = Float64Array.from(prof);
    for (let i = 0; i < n; i++) {
      const half = Math.min(full, i, n - 1 - i);
      let s = 0, c = 0;
      for (let k = Math.max(0, i - half); k <= Math.min(n - 1, i + half); k++) { s += src[k]; c++; }
      prof[i] = Math.max(s / c, ground[i]);
    }
  }
  m = -Infinity;
  for (const i of order) { m = Math.max(m, prof[i]); prof[i] = m; }
  const deck = prof.map((v) => v + RISE);
  const type = seg.map((c) => c[0]);
  const roof = seg.map((c) => c.includes('R'));
  const canopy = new Float64Array(n).fill(NaN);
  if (piece.canopy) for (let i = 0; i < n; i++) {
    const c = piece.canopy[Math.round(rs[i])];
    if (c !== null && c !== undefined) canopy[i] = c;
  }
  return { n, s: rs, x, z, tx, tz, nx, nz, ground, prof, deck, type, roof, canopy, up, length: L };
}

/**
 * Treads for the 'S' runs: [{ i0, i1 (station range), top }]. Tread k of a run spans the stations where the
 * profile is in [base + k·r, base + (k+1)·r) with r ≤ RISE; its top = base + k·r + RISE (= deck at its nosing).
 */
export function stairTreads(st) {
  const out = [];
  const { n, prof, type, up } = st;
  let i = 0;
  while (i < n) {
    if (type[i] !== 'S') { i++; continue; }
    let j = i;
    while (j + 1 < n && type[j + 1] === 'S') j++;
    // run i..j in polyline order; walk it in the climbing direction
    const lo = up > 0 ? i : j, hi = up > 0 ? j : i, dir = up;
    const base = prof[lo], H = prof[hi] - base;
    const cnt = Math.max(1, Math.ceil(H / RISE - 1e-6));
    const r = H / cnt;
    let k = 0, start = lo;
    for (let q = lo; q !== hi + dir; q += dir) {
      const kk = r > 1e-6 ? Math.min(cnt - 1, Math.floor((prof[q] - base) / r + 1e-9)) : 0;
      if (kk !== k) {
        out.push({ i0: Math.min(start, q), i1: Math.max(start, q), top: base + k * r + RISE });
        start = q; k = kk;
      }
    }
    out.push({ i0: Math.min(start, hi), i1: Math.max(start, hi), top: base + k * r + RISE });
    i = j + 1;
  }
  return out;
}
