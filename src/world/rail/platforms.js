// How high the platforms lie (Node-safe: no three.js, no DOM). One rule for all who need it: the rail layer that draws them (structures.js) and the station that stands on
// them (pipeline/hero-gare/build.mjs writes the heights into gare.json, for its walls, its columns and the physics).

const CLEAR = 0.02, ALONG = [0, 0.25, 0.5, 0.75], ACROSS = Array.from({ length: 24 }, (_, k) => 0.04 + 0.04 * k);

/** A cut in a floor, [x, z, x, z, half width] along its middle: { near(P): do the corners P [x, y, z, …] come near it, round(P): the convex pieces of the convex P outside it
 *  (whatever else a corner carries is carried on along the edges) } */
export function openFloor([ax, az, bx, bz, half]) {
  const l = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / l, tz = (bz - az) / l, along = (p) => (p[0] - ax) * tx + (p[2] - az) * tz, side = (p) => (p[2] - az) * tx - (p[0] - ax) * tz;
  const out = [(p) => -along(p), (p) => along(p) - l, (p) => side(p) - half, (p) => -side(p) - half];       // > 0: beyond that side of the cut
  const part = (P, f, s) => P.flatMap((p, i) => { const q = P[(i + 1) % P.length], a = s * f(p), b = s * f(q), R = a >= 0 ? [p] : []; if ((a > 1e-6 && b < -1e-6) || (a < -1e-6 && b > 1e-6)) R.push(p.map((v, k) => v + ((q[k] - v) * a) / (a - b))); return R; });
  const flat = (P) => { let s = 0; for (let i = 1; i + 1 < P.length; i++) s += Math.abs((P[i][0] - P[0][0]) * (P[i + 1][2] - P[0][2]) - (P[i][2] - P[0][2]) * (P[i + 1][0] - P[0][0])); return s < 1e-4; };
  return {
    near: (P) => !out.some((f) => P.every((p) => f(p) >= 0)),
    round: (P) => { const R = []; let rest = P; for (const f of out) { const o = part(rest, f, 1); if (o.length > 2 && !flat(o)) R.push(o); rest = part(rest, f, -1); if (rest.length < 3 || flat(rest)) break; } return R; },
  };
}

/** pl: a platform of decodeRail(). heightAt(x, z) → ground. → the height of its asphalt at each cut: as surveyed (pl.T; the ground is made to lie under it, pipeline/terrain/forecourts.py),
 *  else data.platformH over the rails: one level across the platform, lifted where the ground would look out, then a moving max and mean along it so that the edges stay straight. */
export function platformTops(pl, data, heightAt) {
  if (pl.T) return pl.T;
  const { L, R } = pl, n = L.length / 3, own = (i) => Math.max(L[3 * i + 2], R[3 * i + 2]) + data.railTop + data.platformH;
  const at = (i, s, f, t) => { const j = Math.min(n - 1, i + 1), a = L[3 * i + t] + (L[3 * j + t] - L[3 * i + t]) * s, b = R[3 * i + t] + (R[3 * j + t] - R[3 * i + t]) * s; return a + (b - a) * f; };
  const ground = Array.from({ length: n }, (_, i) => Math.max(...ALONG.flatMap((s) => ACROSS.map((f) => heightAt(at(i, s, f, 0), at(i, s, f, 1))))) + CLEAR);       // the highest between this cut and the next
  const raw = ground.map((g, i) => Math.max(own(i), g, ground[Math.max(0, i - 1)])), near = (A, i, r) => A.slice(Math.max(0, i - r), i + r + 1), high = raw.map((_, i) => Math.max(...near(raw, i, 2)));
  return high.map((_, i) => { const w = near(high, i, 2); return Math.max(raw[i], w.reduce((a, b) => a + b, 0) / w.length); });
}
