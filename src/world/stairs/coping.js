// The top of the wall beside a flight of steps, as its builder makes it: a few straight pieces, and an upright end where the wall ends (w28, report 155). The survey of
// the ground behind it goes up and down by 10 to 50 cm from one metre to the next, and the wall with its railing followed every hump: 3,477 bends all over the city. Node-safe.
// Owner: stairs. Called by sides() (mesh.js) with the stations of a side: { s, y (treads), top (what the wall has to reach there: the ground behind it, the treads) … }.

const DIP = 1.0, LONG = 5;       // m: a dip this deep and long between two higher places is filled: the wall stays level until the steps have climbed to it
const STEEP = 0.8, FALL = 0.4;   // rise per metre, m: a top that falls faster, by more than this, is the end of a wall ...
const REACH = 2.1;               // m: ... there it stays up to the low end, at most as far as one cell of the ground, and falls upright
const OFF = 0.25;                 // m: so far a straight piece may pass from what it joins, before it is lifted over all of it
const HAIR = 0.02;               // m along the steps between the two stations of an upright end; they stand in one place

/** Do these two stations beside each other form the upright end of a wall? */
export const upright = (a, b) => b.s - a.s < 0.05 && Math.abs(b.top - a.top) > 0.3;

const line = (P, i, j, steps) => {   // from station i to j straight in space, or straight along the steps (parallel to them, or closing in evenly)
  const a = P[i], b = P[j], L = b.s - a.s || 1;
  return (k) => { const t = (P[k].s - a.s) / L; return steps ? P[k].y + (a.top - a.y) * (1 - t) + (b.top - b.y) * t : a.top + (b.top - a.top) * t; };
};

/** Fills the dips of T (heights of the top) between two places as high, in the order given. */
function fill(P, T, open, order) {
  for (const i of order) {
    if (open[i]) continue;
    const d = order[0] < order.at(-1) ? 1 : -1; let j = i + d, low = T[i];
    while (P[j] && !open[j] && T[j] < T[i] - 0.01) { low = Math.min(low, T[j]); j += d; }
    if (P[j] && !open[j] && Math.abs(j - i) > 1 && T[i] - low <= DIP && Math.abs(P[j].s - P[i].s) <= LONG) for (let k = i + d; k !== j; k += d) T[k] = T[i];
  }
}

/** The stations of a side with the top of its wall straightened; `open`: is this station a way in from the side (there is no wall there). */
export function asBuilt(P, open) {
  const n = P.length, T = P.map((o) => o.top), way = P.map(open), all = P.map((_, k) => k);
  if (n < 3) return P;
  fill(P, T, way, all); fill(P, T, way, [...all].reverse());
  // upright ends (a steep bank longer than one cell becomes a wall in steps)
  const R = [], put = (k, top, more) => R.push({ ...P[k], top, ...more });
  for (let k = 0, end = false; k < n; k++) {
    let e = k; const up = Math.sign((T[k + 1] ?? T[k]) - T[k]);
    while (e + 1 < n && (T[e + 1] - T[e]) * up > STEEP * (P[e + 1].s - P[e].s) && P[e + 1].s - P[k].s < REACH) e++;
    if (Math.abs(T[e] - T[k]) < FALL) { put(k, T[k], { end }); end = false; continue; }
    if (up > 0) { put(k, T[k], { end }); put(k, T[e], { s: P[k].s + HAIR, end: true }); for (let i = k + 1; i < e; i++) put(i, T[e]); end = false; }
    else { for (let i = k; i < e; i++) put(i, T[k], { end: end && i === k }); put(e, T[k], { s: P[e].s - HAIR }); end = true; }
    k = e - 1;
  }
  // (once more: two ends facing each other over a step or two are a notch in the wall)
  const N = R.map((o) => o.top), gaps = R.map(open), row = R.map((_, k) => k); fill(R, N, gaps, row); fill(R, N, gaps, [...row].reverse()); R.forEach((o, k) => { o.top = N[k]; });
  // straight pieces between the ends and the ways in
  const out = R.map((o) => o.top), lift = new Float64Array(R.length), V = [];
  const split = (i, j) => {
    let best = null;
    for (const steps of [false, true]) { const at = line(R, i, j, steps); let off = 0, far = i; for (let k = i + 1; k < j; k++) { const d = Math.abs(at(k) - R[k].top); if (d > off) { off = d; far = k; } } if (!best || off < best.off - 1e-9) best = { off, far, steps }; }
    if (best.off > OFF) { split(i, best.far); split(best.far, j); } else V.push([i, j, best.steps]);
  };
  for (let a = 0, k = 1; k <= R.length; k++) if (k === R.length || R[k].end || open(R[k]) !== open(R[k - 1])) { if (k - 1 > a) split(a, k - 1); a = k; }
  for (const [i, j, steps] of V) { const at = line(R, i, j, steps); let d = 0; for (let k = i + 1; k < j; k++) d = Math.max(d, R[k].top - at(k)); lift[i] = Math.max(lift[i], d); lift[j] = Math.max(lift[j], d); }
  for (const [i, j] of V) for (const k of [i, j]) out[k] = R[k].top + lift[k];
  for (const [i, j, steps] of V) { const Q = [{ ...R[i], top: out[i] }, ...R.slice(i + 1, j), { ...R[j], top: out[j] }], at = line(Q, 0, j - i, steps); for (let k = i + 1; k < j; k++) out[k] = at(k - i); }
  return R.map((o, k) => ({ ...o, top: out[k] }));
}
