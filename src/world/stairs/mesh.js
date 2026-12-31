// Stairs as built (w19): treads and risers, the stone or wall on either side of them, handrails, the round stair well at Port-Franc.
// Node-safe. Owner: stairs. Fills the vertex lists of the roads layer (buildRoads): no draw calls of its own. Data and opening: pits.js.
import { EDGE, JOINT } from './pits.js';
import { asBuilt, upright } from './coping.js';
export const DOOR = 2.2;   // m: height of the way out into a subway at the foot of a flight

const LIP = 0.03;          // m: an edge stone lies this far over the higher of the treads and the ground beside it
const HUMP = 0.3;          // m: so far a single station may stand out from its neighbours and is still ground, no tooth
const UPRIGHT = 1.0;       // m: from this step of the ground beside a flight on its cheek ends upright
const WALL = 0.5;          // m: from here the side is a wall, not an edge
const GUARD_FROM = 1.0;    // m: a drop from here on has a railing
const needsGuard = (o) => o.y - o.lo > GUARD_FROM || o.g - o.y > GUARD_FROM;
const BRIDGE = 0.08;       // m: so far over the ground a street's edge may lie
export const GUARD = 1.0, HAND = 0.9;
const WHOLE = [1, 1, 1], TINT = WHOLE, TOP = [1.12, 1.11, 1.08], STEEL = [0.32, 0.33, 0.34];
/** Colour of a wall and of its coping: cast concrete, or darker (`c`: old render, w19 report 7). */
const tints = ({ c }) => (c ? [c, c.map((v) => v * 1.1)] : [TINT, TOP]);

/** Four corners of a stair's masonry; `under`: m below the top of the wall, `over`: m above the ground at its foot, per corner. The shader weathers cast
 *  walls by them (src/world/roads/index.js, concrete: lat = 1 + under, hw = over). */
function masonry(geo, p, c, under, over) {
  geo.quadI(...p, c, ...[0, 1, 2, 3].map((k) => [1 + Math.max(0, under[k]), Math.max(0, over[k])]));
  geo.lat = 0; geo.hw = 0;
}

/** Level strips of a flight: [[from s, to s, height or [h0, h1] of a slope], ...]. n risers have n - 1 treads and half a one at both ends,
 *  so the line at `y` runs through the middle of every tread. */
export function treads(f) {
  const T = [], Y = f.y, add = (a, b, h) => {
    const l = T[T.length - 1];
    if (b - a < 1e-6) return;
    if (l && typeof h === 'number' && typeof l[2] === 'number' && Math.abs(l[2] - h) < 1e-4) l[1] = b; else T.push([a, b, h]);
  };
  for (let k = 0; 2 * k + 3 < Y.length; k++) {
    const s0 = Y[2 * k], h0 = Y[2 * k + 1], s1 = Y[2 * k + 2], h1 = Y[2 * k + 3], n = f.n[k] ?? 0;
    if (!n) { add(s0, s1, Math.abs(h1 - h0) < 0.004 ? h0 : [h0, h1]); continue; }
    const d = (s1 - s0) / n, r = (h1 - h0) / n;
    let a = s0;
    for (let i = 0; i <= n; i++) { const b = i === n ? s1 : s0 + (i + 0.5) * d; add(a, b, h0 + i * r); a = b; }
  }
  return T;
}

/** What stands beside a flight on one side, at stations along it: { s, top, g: ground outside, y: treads, x, z (inner face), ox, oz (outer) }. */
export function sides(f, side, hf) {
  const n = Math.max(2, Math.ceil(f.L / 0.5)), S = new Set(f.P.map((p) => p.s));
  for (let k = 0; k <= n; k++) S.add((f.L * k) / n);
  const st = [...S].sort((a, b) => a - b).filter((s, i, A) => !i || s - A[i - 1] > 0.02), out = [], q = {};
  const ground = (s, t) => { f.at(s, side * t, q); return hf.getHeight(q.x, q.z); };
  // where the ground beside it ends at a wall the coping stood in a ramp, up by 5 m from one station to the next: two stations there, a hand apart
  const g = (s) => ground(Math.min(f.L - 0.05, Math.max(0.05, s)), f.half + EDGE + 0.03);
  for (let k = st.length - 1; k > 0; k--) {
    let a = st[k - 1], b = st[k], u = g(a), v = g(b); const rise = Math.abs(v - u);
    if (rise < UPRIGHT) continue;
    while (b - a > 0.12) { const c = (a + b) / 2, w = g(c); if (Math.abs(w - u) > Math.abs(v - w)) { b = c; v = w; } else { a = c; u = w; } }
    if (Math.abs(v - u) > 0.6 * rise) st.splice(k, 0, ...[a, b].filter((c) => c - st[k - 1] > 0.02 && st[k] - c > 0.02));
  }
  for (const s of st) {
    const c = Math.min(f.L - 0.05, Math.max(0.05, s)), y = f.height(s), h = f.half;
    const a = ground(c, h + EDGE + 0.03), b = ground(c, h + EDGE + 0.22);
    f.at(s, side * h, q); const x = q.x, z = q.z; f.at(s, side * (h + EDGE), q);
    out.push({ s, y, g: Math.max(a, b), lo: Math.min(a, b), x, z, ox: q.x, oz: q.z });
  }
  // the top runs smoothly: no dip or tooth of a single station
  for (let k = 0; k < out.length; k++) {
    const m = [out[Math.max(0, k - 1)], out[k], out[Math.min(out.length - 1, k + 1)]].map((p) => p.g - p.y).sort((u, v) => u - v)[1], o = out[k];
    // at an end: the edge of a wall of its own runs between the two samples and the next station lies below it: a tooth of a single station, too
    const e = out[k ? k - 1 : 1], tooth = (k === 0 || k === out.length - 1) && o.g - o.lo > 1 && e.g - e.y < o.lo - o.y + 0.5;
    const v = o.g - o.y;   // (a small hump counts: the straight line of the wall goes over it, coping.js)
    o.over = Math.max(0, Math.min(tooth ? o.lo - o.y : v > m && v < m + HUMP ? v : m, 9));
    const riser = f.n.some((v) => v) ? 0.5 * Math.min(0.2, Math.abs(f.y[f.y.length - 1] - f.y[1]) / Math.max(1, f.n.reduce((u, v) => u + v, 0))) : 0;
    o.top = o.y + Math.max(o.over, riser) + LIP;
    if (f[side > 0 ? 'pr' : 'pl']) o.top += 0.95;
    if (f.isFree(side)) o.top = Math.max(o.top, f.beside(side, o.s, true) + LIP);
  }
  // a gap of a step's width in the low wall round a landing is nobody's way in
  for (let a = 1; a < out.length - 1; a++) if (openAt(f, side, out[a].s, out) && !openAt(f, side, out[a - 1].s, out)) {
    let b = a; while (b + 1 < out.length && openAt(f, side, out[b + 1].s, out)) b++;
    if (b + 1 < out.length && out[b + 1].s - out[a - 1].s < GAP && wayIn(f, side, out[a].s) === LEVEL_IN) for (let k = a; k <= b; k++) out[k].g = out[k].y + (LEVEL_IN + 0.02) * (Math.sign(out[a - 1].g - out[a - 1].y) || 1);
    a = b;
  }
  const L = asBuilt(out, (o) => openAt(f, side, o.s, out)), lim = L.map((o) => wayIn(f, side, o.s)), way = L.map((o, k) => Math.abs(o.g - o.y) <= lim[k]);
  fence(L, (k) => way[k] || gapAt(f, side, L[k].s)).forEach((on, k) => { L[k].fence = on; });
  // only the stations that change something
  const keep = [L[0]];
  for (let a = 0; a < L.length - 1;) {
    let b = a + 1;
    // (`lo` and `g` only say how deep the outer face goes, 45 cm into the ground; where the railing begins; and whether the side is open there)
    while (b + 1 < L.length && L[b + 1].s - L[a].s < 12 && L[b + 1].fence === L[a].fence && L.slice(a + 1, b + 1).every((o, k) => {
      const p = L[a], q = L[b + 1], t = (o.s - p.s) / (q.s - p.s), on = (v) => p[v] + (q[v] - p[v]) * t, off = (v) => Math.abs(on(v) - o[v]);
      return off('top') < 0.03 && off('y') < 0.03 && off('lo') < 0.25 && off('g') < 0.25 && off('x') < 0.015 && off('z') < 0.015 && Math.abs(on('g') - on('y')) <= lim[a + 1 + k] === way[a + 1 + k];
    })) b++;
    keep.push(L[b]); a = b;
  }
  return keep;
}

const SHORT = 1.5, STUB = 0.9;   // m: a railing shorter than this looks like a ladder on the wall; ... and on a piece of wall as short as this stands none
const DEEP = 1.3;                // m: for a drop of a step or two that is not as deep as this nobody puts one up
/** Where on the stations of a side a railing stands: over every drop, and from there on to both sides until it is as long as a railing is, as far as that piece of wall
 *  goes (to its upright end, or to a way in or a path over it: `gap(k)`). One in five was shorter than 90 cm (w28, report 155). */
function fence(L, gap) {
  const on = L.map((o, k) => needsGuard(o) && !gap(k)), n = L.length;
  for (let a = 0, b; a < n; a = b + 1) {
    b = a; if (gap(a)) continue;
    while (b + 1 < n && !gap(b + 1) && !upright(L[b], L[b + 1])) b++;
    for (let i = a; i <= b; i++) if (on[i]) {
      let p = i, q = i; while (q < b && on[q + 1]) q++;
      const d = L[q].s - L[p].s, deep = Math.max(...L.slice(p, q + 1).map((o) => Math.max(o.y - o.lo, o.g - o.y)));
      while (L[q].s - L[p].s < SHORT && (p > a || q < b)) if (q < b && (p === a || L[q + 1].s - L[q].s <= L[p].s - L[p - 1].s)) q++; else p--;
      on.fill(L[q].s - L[p].s >= STUB && (d >= SHORT || deep >= DEEP), p, q + 1); i = q;
    }
  }
  return on;
}

/** A bridge or a path runs over the edge there: no railing. */
export const gapAt = (f, side, s) => (f.gap || []).some(([d, a, b]) => d === side && s >= a - 1e-6 && s <= b + 1e-6);
const STEP_IN = 0.5;      // m between the treads and the ground beside them up to which a side can be open
const APRON = 0.3, UNDER = 0.08;   // m: the paving of an open side goes on so far under the edge of the ground, and under the treads
const LEVEL_IN = 0.2;     // m ... up to which a level end is open by itself
export const GAP = 2.1;          // m from the last station of the wall before it to the first one after it: as short an opening is none
/** So far (m) the ground beside side `side` of a flight may lie off its treads at s for that side to be open there, a way in; -1: it is closed whatever the ground. */
export function wayIn(f, side, s) {
  if ((f.open || []).some(([d, a, b]) => d === side && s >= a - 1e-6 && s <= b + 1e-6)) return STEP_IN;
  const [a, b] = (f.stepSpan ??= stepped(f));      // its level ends: street, yard or path like the ground beside them (w20: 935 m of stone edge, 11 cm high, ran on over streets and lawns, at 150 flights)
  return s > a - PAST && s < b + PAST ? -1 : LEVEL_IN;
}
/** Is side `side` of a flight open at s (way in from the side)? With its stations P (sides): only where the ground there is on the level of the treads; elsewhere
 *  the side is closed, one looked and fell through (w19: 30 places, among them flights that go on further down than the map has them). */
export function openAt(f, side, s, P) {
  const lim = wayIn(f, side, s);
  if (lim < 0 || !P) return lim === STEP_IN;
  let k = 1; while (k < P.length - 1 && P[k].s < s) k++;
  const a = P[k - 1], b = P[k], t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1)));
  return Math.abs(a.g - a.y + (b.g - b.y - a.g + a.y) * t) <= lim;
}

const PAST = 0.4;         // m: a handrail goes on so far past the last step
/** From where to where along a flight its steps go: the level pieces before the first and after the last one are street or path. */
export function stepped(f) {
  const Y = f.y; let a = 0, b = Y.length - 2;
  while (a + 2 < Y.length && Math.abs(Y[a + 3] - Y[a + 1]) < 0.12) a += 2;
  while (b > a && Math.abs(Y[b + 1] - Y[b - 1]) < 0.12) b -= 2;
  return b > a ? [Y[a], Y[b]] : [Y[0], Y[Y.length - 2]];
}

/** Runs of a side: { kind: 'guard' (railing against a drop, on the edge) | 'hand' (handrail along the steps) | 'wall' (solid higher than one steps), a, b } */
export function runs(f, side, P) {
  const out = [], hand = f.h & (side > 0 ? 2 : 1), parapet = f[side > 0 ? 'pr' : 'pl'];
  if (f.steel) {                                     // (its railing runs from the first to the last step, whatever the drop: steelFlight)
    const [s0, s1] = stepped(f), on = P.map((o, i) => i).filter((i) => P[i].s >= s0 - PAST && P[i].s <= s1 + PAST);
    return on.length > 1 && !gapAt(f, side, (s0 + s1) / 2) ? [{ kind: 'guard', a: on[0], b: on[on.length - 1] }] : [];
  }
  const kind = (o) => openAt(f, side, o.s, P) ? null : { guard: !parapet && !f.isFree(side) && !gapAt(f, side, o.s) && (o.fence ?? needsGuard(o)), wall: o.top - o.y > WALL, drop: o.y - o.lo > 0.6 };
  for (const k of ['guard', 'wall', 'drop']) {
    let a = -1;
    for (let i = 0; i <= P.length; i++) {
      const on = i < P.length && kind(P[i])?.[k];
      if (on && a < 0) a = i;
      if (!on && a >= 0) { if (i - 1 > a) out.push({ kind: k, a, b: i - 1 }); else if (k === 'guard' && i < P.length && a > 0 && P[i].s - P[a - 1].s > 4) out.push({ kind: k, a: a - 1, b: i }); a = -1; }   // (one station alone: the drop lies between its neighbours)
    }
  }
  if (hand) {
    let a = -1; const [s0, s1] = stepped(f);
    for (let i = 0; i <= P.length; i++) {
      const on = i < P.length && P[i].s > s0 - PAST && P[i].s < s1 + PAST && (f.rail || !openAt(f, side, P[i].s, P) && !gapAt(f, side, P[i].s));      // (`rail`: a handrail seen there, though people step in from the side)
      if (on && a < 0) a = i;
      if (!on && a >= 0) { if (P[i - 1].s - P[a].s > 0.8) out.push({ kind: 'hand', a, b: i - 1 }); a = -1; }
    }
  }
  return out;
}

/** The stations of a railing on the top of a side, in lines: at the upright end of a wall one ends and the next begins, each with its own post. */
export function rails(P, r) {
  const out = [[]];
  for (let k = r.a; k <= r.b; k++) { if (k > r.a && upright(P[k - 1], P[k])) out.push([]); out.at(-1).push(P[k]); }
  return out.filter((L) => L.length > 1);
}

/** A line without the points it does not need: none of them lies more than `tol` m off what is left. */
function straighten(line, tol) {
  const keep = new Uint8Array(line.length), todo = [[0, line.length - 1]];
  keep[0] = keep[line.length - 1] = 1;
  while (todo.length) {
    const [i, j] = todo.pop(), a = line[i], d = line[j].map((v, k) => v - a[k]), L2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-12;
    let far = tol, at = 0;
    for (let m = i + 1; m < j; m++) {
      const e = line[m].map((v, k) => v - a[k]), t = Math.max(0, Math.min(1, (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / L2)), l = Math.hypot(e[0] - d[0] * t, e[1] - d[1] * t, e[2] - d[2] * t);
      if (l > far) { far = l; at = m; }
    }
    if (at) { keep[at] = 1; todo.push([i, at], [at, j]); }
  }
  return line.filter((_, i) => keep[i]);
}

/** Round bar along points [x, y, z], `N` sides (smooth normals: at these few cm nobody counts them); `tol`: m it may cut a corner. */
export function bar(geo, line, r, c = STEEL, N = 5, tol = 0.004) {
  const pts = straighten(line, tol);
  let prev = null, open = -1;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
    let ux = -tz, uz = tx, uy = 0; const m = Math.hypot(ux, uz); if (m < 0.01) { ux = 1; uz = 0; } else { ux /= m; uz /= m; }
    const vx = uy * tz - uz * ty, vy = uz * tx - ux * tz, vz = ux * ty - uy * tx, ring = [], low = [];
    for (let i = 0; i < N; i++) {
      const w = (i / N) * 2 * Math.PI, cs = Math.cos(w), sn = Math.sin(w), nx = ux * cs + vx * sn, ny = uy * cs + vy * sn, nz = uz * cs + vz * sn;
      ring.push(geo.v(pts[k][0] + nx * r, pts[k][1] + ny * r, pts[k][2] + nz * r, nx, ny, nz, 0, 0, 0, c)); low.push(ny);
    }
    // the side that faces down most is left out: seen from anywhere the others cover the same outline, and both faces of them are drawn
    if (!k && N < 5) for (let i = 0, best = Infinity; i < N; i++) { const y = low[i] + low[(i + 1) % N]; if (y < best - 1e-6) { best = y; open = i; } }
    if (prev) for (let i = 0; i < N; i++) if (i !== open) { const j = (i + 1) % N; geo.t(prev[i], ring[i], prev[j]); geo.t(prev[j], ring[i], ring[j]); }
    prev = ring;
  }
}
// (three sides, as wide to the eye as a round one of 2 cm: 3.4 to 3.9 cm)
const post = (geo, x, z, y0, y1, r = 0.02) => bar(geo, [[x, y0, z], [x, y1, z]], r * 1.13, STEEL, 3);

/** Railing or handrail along stations (x, z, foot y): posts every 2 m or so, the rail, and for a guard three bars under it. */
function rail(geo, line, height, bars, tol = 0.04) {
  bar(geo, line.map((p) => [p[0], p[1] + height, p[2]]), 0.0265, STEEL, 3, tol);
  for (let k = 1; k <= bars; k++) bar(geo, line.map((p) => [p[0], p[1] + (height * k) / (bars + 1), p[2]]), 0.009, STEEL, 3, tol);
  for (const p of spaced(line, 2.25)) post(geo, p[0], p[2], p[1] - 0.05, p[1] + height);
}

/** Points along a line, evenly, about `gap` m apart, both ends included. */
function spaced(line, gap) {
  const D = [0]; for (let i = 1; i < line.length; i++) D.push(D[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2]));
  const L = D[D.length - 1], n = Math.max(1, Math.round(L / gap)), out = [];
  for (let k = 0, i = 0; k <= n; k++) {
    const s = (L * k) / n; while (i + 2 < D.length && D[i + 1] < s) i++;
    const t = Math.min(1, (s - D[i]) / (D[i + 1] - D[i] || 1)); out.push(line[i].slice(0, 3).map((v, q) => v + (line[i + 1][q] - v) * t));
  }
  return out;
}

/** The last station up to which a wall beside a flight runs on straight from P[k] in one piece: face to a centimetre, top to three, its foot, 0.45 m in the ground, to twenty. */
function straightTo(P, k, open) {
  const a = P[k], gap = open((a.s + P[k + 1].s) / 2);
  let n = k + 1;
  if (gap) return n;
  for (; n + 1 < P.length && !open((P[n].s + P[n + 1].s) / 2); n++) {
    const b = P[n + 1];
    for (let i = k + 1; i <= n; i++) {
      const c = P[i], t = (c.s - a.s) / (b.s - a.s || 1), off = (q) => Math.abs(a[q] + (b[q] - a[q]) * t - c[q]);
      if (off('x') > 0.01 || off('z') > 0.01 || off('ox') > 0.01 || off('oz') > 0.01 || off('top') > 0.03 || off('y') > 0.2 || off('lo') > 0.2) return n;
    }
  }
  return n;
}

/** Colour of the treads: `tone` [r, g, b] by hand (by_hand.json), an escalator's steel, or as the stone is. */
const toneOf = (f) => f.tone ?? (f.esc ? [0.42, 0.43, 0.45] : WHOLE);
function flight(geos, f, hf) {
  const geo = geos.treads, q = {}, T = treads(f), lv = 0, TINT = toneOf(f), [hl, hr] = [-1, 1].map((side) => f.half + (f.row?.includes(side) ? 2 * JOINT : 0)); // (over the joint to the next strip)
  const cross = (s) => { f.at(s, -hl, q); const l = [q.x, q.z], tx = q.tx, tz = q.tz; f.at(s, hr, q); return { l, r: [q.x, q.z], tx, tz }; };
  const split = (a, b) => [a, ...f.P.map((p) => p.s).filter((s) => s > a + 0.01 && s < b - 0.01), b];
  for (let k = 0; k < T.length; k++) {
    const [a, b, H] = T[k], up = k + 1 < T.length ? top(T[k + 1], 0) > top(T[k], 1) : k > 0 && top(T[k], 0) > top(T[k - 1], 1);
    if (f.steel && k && k + 1 < T.length) continue;   // (gratings: steelFlight)
    const S = split(a, b);
    for (let i = 0; i + 1 < S.length; i++) {
      const A = cross(S[i]), B = cross(S[i + 1]), y0 = typeof H === 'number' ? H : H[0] + ((H[1] - H[0]) * (S[i] - a)) / (b - a), y1 = typeof H === 'number' ? H : H[0] + ((H[1] - H[0]) * (S[i + 1] - a)) / (b - a);
      const deep = b - a > 0.8, v = (s) => deep ? 0.5 : up ? 1 - (s - a) / (b - a) : (s - a) / (b - a); // (the nosing stripe: not on landings)
      const i0 = geo.v(A.l[0], y0, A.l[1], 0, 1, 0, 0, v(S[i]), lv, TINT), i1 = geo.v(A.r[0], y0, A.r[1], 0, 1, 0, 1, v(S[i]), lv, TINT);
      const i2 = geo.v(B.l[0], y1, B.l[1], 0, 1, 0, 0, v(S[i + 1]), lv, TINT), i3 = geo.v(B.r[0], y1, B.r[1], 0, 1, 0, 1, v(S[i + 1]), lv, TINT);
      geo.up(i0, i2, i1); geo.up(i1, i2, i3);
    }
    if (k + 1 < T.length && !f.steel) riser(geo, cross(b), top(T[k], 1), top(T[k + 1], 0), lv, 0, TINT);
  }
  // both ends reach into the ground, so nothing shows under the first and the last tread
  const e0 = cross(0), e1 = cross(f.L), t0 = top(T[0], 0), t1 = top(T[T.length - 1], 1);
  riser(geo, e0, t0 - 0.35, t0, lv, -1, TINT); riser(geo, e1, t1 - 0.35, t1, lv, 1, TINT);
  for (const [end, y] of [[0, t0], [1, t1]]) for (const [p, q, hp, hq] of sill(f, end, y, hf)) {
    const n = f.at(end ? f.L : 0, 0, {}), d = end ? -1 : 1, V = [[p, y - 0.02], [q, y - 0.02], [q, hq], [p, hp]].map(([o, h]) => geo.v(o.x, h, o.z, n.tx * d, 0, n.tz * d, o.u, 0.98, lv, TINT));
    if (d > 0) { geo.t(V[0], V[2], V[1]); geo.t(V[0], V[3], V[2]); } else { geo.t(V[0], V[1], V[2]); geo.t(V[0], V[2], V[3]); }
  }
  const stone = f.m === 1 ? geos.ashlar : geos.concrete, [body, coping] = tints(f);
  for (const w of across(f, hf)) acrossMesh(geos, f, w, stone);
  if (f.steel) { steelFlight(geos, f, hf, T); return; }
  for (const side of [-1, 1]) {
    if (f.row?.includes(side)) {               // the next strip lies there: the faces of the treads (it begins further on, and lies a centimetre or two higher or lower)
      for (const [a, b, H] of T) {
        const y = typeof H === 'number' ? [H, H] : H, h = side < 0 ? hl : hr, A = f.at(a, side * h, {}), B = f.at(b, side * h, {});
        masonry(stone, [[A.x, y[0] - 0.4, A.z], [B.x, y[1] - 0.4, B.z], [B.x, y[1], B.z], [A.x, y[0], A.z]], body, [0.4, 0.4, 0, 0], [0, 0, 0.4, 0.4]);
      }
      continue;
    }
    const P = sides(f, side, hf);
    for (let k = 0, n = 1; k + 1 < P.length; k = n) {
      n = straightTo(P, k, (o) => openAt(f, side, o, P));
      const a = P[k], b = P[n];
      if (openAt(f, side, (a.s + b.s) / 2, P)) { // a way in from the side: a strip of paving from the treads to the ground closes the cut between them (w19: a dark slot).
        // It begins a little way under the treads and ends in an apron under the edge of the ground: the three bend differently between their points, light came through the slits as white lines (w20)
        const row = (o) => { const l = Math.hypot(o.ox - o.x, o.oz - o.z) || 1, nx = (o.ox - o.x) / l, nz = (o.oz - o.z) / l;
          return [[o.x - nx * UNDER, o.y - 0.025, o.z - nz * UNDER, 0], [o.x, o.y - 0.01, o.z, 0], [o.ox, o.g - 0.01, o.oz, 1], [o.ox + nx * APRON, o.g - 0.4 * APRON - 0.01, o.oz + nz * APRON, 1]]
            .map(([x, y, z, u]) => geo.v(x, y, z, 0, 1, 0, u, 0.5, lv, TINT)); };
        const A = row(a), B = row(b);
        for (let i = 0; i < 3; i++) { geo.up(A[i], B[i], B[i + 1]); geo.up(A[i], B[i + 1], A[i + 1]); }
        continue;
      }
      const inA = a.y - 0.45, inB = b.y - 0.45, outA = Math.min(a.lo, a.y) - 0.45, outB = Math.min(b.lo, b.y) - 0.45;
      masonry(stone, [[a.x, inA, a.z], [b.x, inB, b.z], [b.x, b.top, b.z], [a.x, a.top, a.z]], body, [a.top - inA, b.top - inB, 0, 0], [0, 0, b.top - b.y, a.top - a.y]);
      masonry(stone, [[a.x, a.top, a.z], [b.x, b.top, b.z], [b.ox, b.top, b.oz], [a.ox, a.top, a.oz]], coping, [0, 0, 0, 0], [a.top - a.y, b.top - b.y, b.top - b.lo, a.top - a.lo]);
      masonry(stone, [[a.ox, outA, a.oz], [b.ox, outB, b.oz], [b.ox, b.top, b.oz], [a.ox, a.top, a.oz]], body, [a.top - outA, b.top - outB, 0, 0], [0, 0, b.top - b.lo, a.top - a.lo]);
    }
    for (const o of [P[0], P[P.length - 1]]) if (!openAt(f, side, o.s, P)) { const y = Math.min(o.lo, o.y) - 0.45; masonry(stone, [[o.x, y, o.z], [o.ox, y, o.oz], [o.ox, o.top, o.oz], [o.x, o.top, o.z]], body, [o.top - y, o.top - y, 0, 0], [0, 0, o.top - o.lo, o.top - o.y]); }
    const R = runs(f, side, P);
    for (const r of R) {
      const mid = (o) => [(o.x + o.ox) / 2, o.top, (o.z + o.oz) / 2];
      if (r.kind === 'guard') for (const L of rails(P, r)) rail(geos.rails, L.map(mid), GUARD, 4);
      if (r.kind === 'hand') handrail(geos.rails, P, r, R.filter((v) => v.kind === 'guard'));
    }
  }
}
const GRATE = [0.5, 0.51, 0.52], BEAM = [0.36, 0.37, 0.38], BARE = [0.6, 0.59, 0.57], PLATE = 0.035, CHEEK = 0.05;
/** The steps of an open stair of steel (`steel`, report 144, the way up to a garden over the Rue Pierre-Viret): gratings between two beams, a railing on
 *  both sides, and under it the ground goes on. The laser had looked through the gratings and seen that ground, so the flight ended before the bank. */
function steelFlight(geos, f, hf, T) {
  const geo = geos.rails, h = f.half, q = {}, P = (s, t, y) => { f.at(s, t, q); return [q.x, y, q.z]; }, [s0, s1] = stepped(f), rise = f.height(s1) > f.height(s0) ? 1 : -1;
  const face = (g, a, b, c, d, n, col) => {           // four corners with the normal n, wound to agree with it
    const e = b.map((v, i) => v - a[i]), k = c.map((v, i) => v - a[i]), w = (e[1] * k[2] - e[2] * k[1]) * n[0] + (e[2] * k[0] - e[0] * k[2]) * n[1] + (e[0] * k[1] - e[1] * k[0]) * n[2];
    const I = [a, b, c, d].map((p) => g.v(p[0], p[1], p[2], n[0], n[1], n[2], 0, g === geo ? 0 : 0.5, 0, col));
    if (w > 0) { g.t(I[0], I[1], I[2]); g.t(I[0], I[2], I[3]); } else { g.t(I[0], I[2], I[1]); g.t(I[0], I[3], I[2]); }
  };
  const along = (s) => { f.at(s, 0, q); return [q.tx, 0, q.tz]; }, down = (p, d) => [p[0], p[1] - d, p[2]];
  T.forEach(([a, b, H], k) => {
    const last = k === (rise > 0 ? T.length - 1 : 0), first = !last && (!k || k === T.length - 1);
    if (first) return;                                // (the pavement it begins on)
    const y = [top(T[k], 0), top(T[k], 1)], u = rise > 0 ? a - 0.02 : a, v = rise > 0 ? b : b + 0.02, c = [P(u, -h, y[0]), P(u, h, y[0]), P(v, h, y[1]), P(v, -h, y[1])];
    const t = along((a + b) / 2), lip = rise > 0 ? [c[0], c[1]] : [c[2], c[3]], thick = last ? 0.25 : PLATE;
    if (!last) { face(geo, ...c, [0, 1, 0], GRATE); face(geo, ...c.map((p) => down(p, PLATE)), [0, -1, 0], BEAM); }
    face(geo, lip[0], lip[1], down(lip[1], thick), down(lip[0], thick), t.map((x) => -x * rise), GRATE);
  });
  const S = [s0, ...f.y.filter((_, i) => i % 2 === 0).filter((s) => s > s0 + 0.01 && s < s1 - 0.01), ...f.P.map((p) => p.s).filter((s) => s > s0 + 0.01 && s < s1 - 0.01), s1].sort((a, b) => a - b);
  for (const side of [-1, 1]) {
    for (let k = 0; k + 1 < S.length; k++) {          // the beam: 5 cm wide, from a hand over the nosings to 22 cm under them
      const [a, b] = [S[k], S[k + 1]], [ya, yb] = [f.height(a), f.height(b)], t = along((a + b) / 2), n = [-t[2] * side, 0, t[0] * side], i = side * h, o = side * (h + CHEEK);
      const at = (s, y, r, dy) => P(s, r, y + dy);
      face(geo, at(a, ya, o, 0.06), at(b, yb, o, 0.06), at(b, yb, o, -0.22), at(a, ya, o, -0.22), n, BEAM);
      face(geo, at(a, ya, i, 0.06), at(b, yb, i, 0.06), at(b, yb, i, -0.22), at(a, ya, i, -0.22), n.map((v) => -v), BEAM);
      face(geo, at(a, ya, i, 0.06), at(b, yb, i, 0.06), at(b, yb, o, 0.06), at(a, ya, o, 0.06), [0, 1, 0], BEAM);
    }
    if (gapAt(f, side, (s0 + s1) / 2)) continue;
    const L = [Math.max(0, s0 - 0.1), ...S.slice(1, -1), Math.min(f.L, s1 + 0.3)].map((s) => P(s, side * (h + CHEEK / 2), f.height(s)));
    rail(geos.rails, L, GUARD, 3);
  }
  // the ground under it, from one side to the other, never over the steps; its level ends lie on it. Where the ground beside it is higher or lower an upright face closes the step
  const w = h + EDGE, n = Math.max(2, Math.ceil(f.L / 0.35)), beside = (s, side) => { f.at(Math.min(f.L - 0.05, Math.max(0.05, s)), side * (w + 0.03), q); return hf.getHeight(q.x, q.z); };
  const G = (s, side) => (s > T[0][1] && s < T[T.length - 1][0] ? Math.min(beside(s, side), f.height(s) - 0.1) : f.height(s) - 0.02) - 0.012;
  for (let k = 0; k < n; k++) {
    const [a, b] = [(f.L * k) / n, (f.L * (k + 1)) / n], c = [P(a, -w, G(a, -1)), P(a, w, G(a, 1)), P(b, w, G(b, 1)), P(b, -w, G(b, -1))], t = along((a + b) / 2);
    const e = c[1].map((v, i) => v - c[0][i]), g = c[3].map((v, i) => v - c[0][i]); let m = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]; const l = Math.hypot(...m) || 1; m = m.map((v) => (v / l) * Math.sign(m[1] || 1));
    face(geos.treads, ...c, m, BARE);
    for (const side of [-1, 1]) {
      const [ya, yb] = [beside(a, side), beside(b, side)], [p, r] = side < 0 ? [c[0], c[3]] : [c[1], c[2]], d = ya + yb - p[1] - r[1] > 0 ? 1 : -1;
      if (Math.max(Math.abs(ya - p[1]), Math.abs(yb - r[1])) > 0.04) face(geos.treads, p, r, [r[0], yb, r[2]], [p[0], ya, p[2]], [t[2] * side * d, 0, -t[0] * side * d], BARE);
    }
  }
}
/** Where the ground before an end lies over the tread there (a street that falls across the width of the stair) one looked in under its edge, on
 *  the sky (w19: 542 of 885 ends). The pieces of a sill that closes it: [[{ x, z, u }, { x, z, u }, height, height], ...]. */
export function sill(f, end, y, hf) {
  if (f.shut & (end + 1)) return [];
  const n = Math.max(1, Math.ceil(f.w / 0.1)), out = [], P = [], q = {}, [l, r] = [-1, 1].map((side) => f.half + (f.row?.includes(side) ? 2 * JOINT : 0));
  for (let k = 0; k <= n; k++) {
    const u = k / n, t = u * (l + r) - l;
    f.at(end ? f.L + 0.03 : -0.03, t * 0.995, q); const h = hf.getHeight(q.x, q.z);
    f.at(end ? f.L : 0, t, q); P.push({ x: q.x, z: q.z, u, h });
  }
  if (P.every((p) => p.h - y > 1.2)) return [];           // (a wall stands there: `across`)
  // the street's sheet is flatter than the ground: its edge runs straight from one of its points to the next, over dips of a few centimetres
  const H = [];
  for (const p of P) { while (H.length > 1 && (H[H.length - 1].h - H[H.length - 2].h) * (p.u - H[H.length - 2].u) <= (p.h - H[H.length - 2].h) * (H[H.length - 1].u - H[H.length - 2].u)) H.pop(); H.push({ u: p.u, h: p.h }); }
  for (let k = 0, i = 0; k <= n; k++) {
    while (i + 2 < H.length && H[i + 1].u < P[k].u) i++;
    const c = H[i], d = H[Math.min(i + 1, H.length - 1)], over = d.u > c.u ? c.h + ((d.h - c.h) * (P[k].u - c.u)) / (d.u - c.u) : c.h;
    P[k].h = Math.max(P[k].h, Math.min(over, P[k].h + BRIDGE));
  }
  for (let a = 0; a < n;) {
    let b = a + 1;
    while (b < n && P.slice(a + 1, b + 1).every((p) => Math.abs(P[a].h + ((P[b + 1].h - P[a].h) * (p.u - P[a].u)) / (P[b + 1].u - P[a].u) - p.h) < 0.012)) b++;
    if (Math.max(P[a].h, P[b].h) > y + 0.004) out.push([P[a], P[b], Math.max(P[a].h, y - 0.01), Math.max(P[b].h, y - 0.01)]);
    a = b;
  }
  return out;
}
/** Walls across the ends: beside the foot of a cut (Pits `wings`), and over the foot where the way goes on under the ground: { a, b: from t to t,
 *  s, out: away from the flight, y0, y1, guard, door: height of the opening's top } */
export function across(f, hf) {
  const out = [];
  for (const w of f.wings ?? []) out.push({ s: w.end ? f.L : 0, out: w.end ? 1 : -1, a: w.side * (f.half + EDGE * 0.5), b: w.side * reach(f, w, hf), y0: Math.min(w.g, w.y), y1: Math.max(w.g, w.y), guard: Math.abs(w.g - w.y) > GUARD_FROM });
  for (const end of f.fixed ? [] : [0, 1]) {
    if (f.hall & (end + 1)) continue;                     // (open up to the slab over it, another layer builds what lies behind: Bessières)
    const s = end ? f.L : 0, o = end ? 1 : -1, y = f.height(s), p = f.at(s + o * 0.35, 0, {}), g = hf.getHeight(p.x, p.z);
    const on = [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9].some((t) => taken(f, s, t * f.half, y, y, hf));   // (the way goes on over another flight)
    if (g - y > 1.2 && !on) out.push({ s, out: o, a: -f.half - EDGE, b: f.half + EDGE, y0: y, y1: g, guard: true, door: Math.min(y + DOOR, g - 0.25), open: f.half });
  }
  return out.filter((w) => Math.abs(w.b - w.a) > 0.15);
}
/** Do the treads of another flight, or of another arm of this one, lie at (s, t) between the levels? */
function taken(f, s, t, y0, y1, hf, q = {}, p = {}) {
  f.at(s, t, p);
  for (const o of hf.pits?.flights ?? []) {
    if (p.x < o.box[0] || p.x > o.box[2] || p.z < o.box[1] || p.z > o.box[3]) continue;
    o.locate(p.x, p.z, q); if (q.over > 0 || q.d > o.half || (o === f && Math.abs(q.s - s) < 1.5)) continue;
    const y = o.height(q.s); if (y > y0 - 0.5 && y < y1 + 0.5) return true;
  }
  return false;
}
/** How far a wall beside an end runs: not into other treads. */
function reach(f, w, hf) {
  const a = f.half + EDGE * 0.5;
  for (let t = a; t < w.w; t += 0.1) if (taken(f, w.end ? f.L : 0, w.side * t, Math.min(w.g, w.y), Math.max(w.g, w.y), hf)) return Math.max(a, t - EDGE);
  return w.w;
}

function acrossMesh(geos, f, w, stone) {
  const q = {}, at = (t, o) => { f.at(w.s, t, q); return [q.x + q.tx * w.out * o, q.z + q.tz * w.out * o]; }, T = 0.22;
  const box = (a, b, y0, y1) => {
    const A = at(a, -0.02), B = at(b, -0.02), C = at(b, T), D = at(a, T), Q = (m, n, u, v, c) => masonry(stone, [[m[0], u, m[1]], [n[0], u, n[1]], [n[0], v, n[1]], [m[0], v, m[1]]], c, [v - u, v - u, 0, 0], [u - w.y0, u - w.y0, v - w.y0, v - w.y0]);
    Q(A, B, y0, y1, TINT); Q(D, C, y0, y1, TINT); Q(A, D, y0, y1, TINT); Q(B, C, y0, y1, TINT);
    masonry(stone, [A, B, C, D].map((p) => [p[0], y1, p[1]]), TOP, [0, 0, 0, 0], [2, 2, 2, 2]);
    if (w.door) masonry(stone, [A, B, C, D].map((p) => [p[0], y0, p[1]]), TINT, [1, 1, 1, 1], [2, 2, 2, 2]);   // (else 40 cm under the ground)
  };
  if (w.door) {
    box(w.a, w.b, w.door, w.y1 + LIP);
    for (const e of [-1, 1]) box(e * w.open, e * (w.open + EDGE), w.y0 - 0.4, w.door);
    if (!f.tube) { // the first metres of the passage; the rest of it is not built
      const D = 1.6, dark = [0.1, 0.1, 0.1], c = geos.concrete, P = (t, o, y) => { const p = at(t, o); return [p[0], y, p[1]]; }, h = w.open;
      for (const e of [-h, h]) c.quad(P(e, T, w.y0), P(e, D, w.y0), P(e, D, w.door), P(e, T, w.door), [0.4, 0.4, 0.4]);
      c.quad(P(-h, 0, w.y0), P(h, 0, w.y0), P(h, D, w.y0), P(-h, D, w.y0), [0.35, 0.35, 0.35]); c.quad(P(-h, 0, w.door), P(h, 0, w.door), P(h, D, w.door), P(-h, D, w.door), dark);
      c.quad(P(-h, D, w.y0), P(h, D, w.y0), P(h, D, w.door), P(-h, D, w.door), [0.02, 0.02, 0.02]);
    }
  } else box(w.a, w.b, w.y0 - 0.4, w.y1 + LIP);
  if (w.guard) rail(geos.rails, [w.a, w.b].map((t) => { const p = at(t, T / 2); return [p[0], w.y1 + LIP, p[1]]; }), GUARD, 4);
}
const top = (t, end) => typeof t[2] === 'number' ? t[2] : t[2][end];

/** The lines of a handrail along stations P[r.a…r.b] of a side: { high: on brackets, the side is a wall there | on posts on its edge, line: [[x, y, z] of the tread under it, .o: its station] };
 *  none where a railing on the edge already is one. */
export function handrails(P, r, guards) {
  const out = []; let run = [], high = null;
  const at = (o, high) => { const w = high ? -0.07 : 0.1, l = Math.hypot(o.ox - o.x, o.oz - o.z) || 1, p = [o.x + ((o.ox - o.x) / l) * w, o.y, o.z + ((o.oz - o.z) / l) * w]; p.o = o; return p; };
  const done = () => { if (run.length > 1) out.push({ high, line: run }); run = []; };
  for (let i = r.a; i <= r.b; i++) {
    const o = P[i], g = guards.some((v) => i > v.a && i < v.b) && o.y - o.lo > 0.6, w = o.top - o.y > HAND + 0.1;
    if (g) { done(); high = null; continue; }
    if (high !== null && w !== high) {     // it leaves the wall where that gets lower than the rail, at once where the wall ends
      const p = P[i - 1], u = p.top - p.y - HAND - 0.1, v = o.top - o.y - HAND - 0.1, m = {}; for (const k of ['s', 'y', 'top', 'g', 'lo', 'x', 'z', 'ox', 'oz']) m[k] = p[k] + ((o[k] - p[k]) * u) / (u - v);
      if (upright(p, o)) done(); else { run.push(at(m, high)); done(); run.push(at(m, w)); }
    }
    high = w; run.push(at(o, w));
  }
  done();
  return out;
}
function handrail(geo, P, r, guards) {
  for (const { high, line: run } of handrails(P, r, guards)) {
    if (high) {
      bar(geo, run.map((p) => [p[0], p[1] + HAND, p[2]]), 0.0265, STEEL, 3, 0.04);
      const o = run[0].o, l = Math.hypot(o.ox - o.x, o.oz - o.z) || 1, ux = ((o.ox - o.x) / l) * 0.09, uz = ((o.oz - o.z) / l) * 0.09;
      for (const p of spaced(run, 2)) bar(geo, [[p[0], p[1] + HAND - 0.02, p[2]], [p[0] + ux, p[1] + HAND - 0.07, p[2] + uz]], 0.009, STEEL, 3);
    } else {   // on posts on the stone, along the steps: over a wall of half a metre the posts are the shorter
      const top = run.map((p) => [p[0], p.o.top, p[2]]), hand = run.map((p) => [p[0], Math.max(p.o.y + HAND, p.o.top + 0.25), p[2]]), foot = spaced(top, 2.25);
      bar(geo, hand, 0.0265, STEEL, 3, 0.04); spaced(hand, 2.25).forEach((q, k) => post(geo, q[0], q[2], foot[k][1] - 0.05, q[1]));
    }
  }
}

function riser(geo, c, y0, y1, lv, face = 0, TINT = WHOLE) {
  if (Math.abs(y1 - y0) < 0.004) return;
  const d = face || (y1 > y0 ? -1 : 1), nx = c.tx * d, nz = c.tz * d, lo = Math.min(y0, y1), hi = Math.max(y0, y1);
  const a = geo.v(c.l[0], lo, c.l[1], nx, 0, nz, 0, 0.98, lv, TINT), b = geo.v(c.r[0], lo, c.r[1], nx, 0, nz, 1, 0.98, lv, TINT);
  const e = geo.v(c.l[0], hi, c.l[1], nx, 0, nz, 0, 0.98, lv, TINT), g = geo.v(c.r[0], hi, c.r[1], nx, 0, nz, 1, 0.98, lv, TINT);
  // winding must agree with the normal (double-sided materials flip normals of back faces)
  const wx = -(c.r[1] - c.l[1]), wz = c.r[0] - c.l[0];
  if (wx * nx + wz * nz >= 0) { geo.t(a, b, e); geo.t(b, g, e); } else { geo.t(a, e, b); geo.t(b, e, g); }
}

const deg = Math.PI / 180;
/** Smooth cylinder wall; dir 1: seen from outside, -1: from inside. */
function drum(geo, x, z, r, y0, y1, a0, a1, dir, c) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 5)); let p = null;
  for (let k = 0; k <= n; k++) {
    const a = (a0 + ((a1 - a0) * k) / n) * deg, cs = Math.cos(a), sn = Math.sin(a), X = x + r * cs, Z = z + r * sn;
    const v = [geo.v(X, y0, Z, cs * dir, 0, sn * dir, 0, 0, 0, c), geo.v(X, y1, Z, cs * dir, 0, sn * dir, 0, 1, 0, c)];
    if (p) { if (dir > 0) { geo.t(p[0], p[1], v[0]); geo.t(v[0], p[1], v[1]); } else { geo.t(p[0], v[0], p[1]); geo.t(v[0], v[1], p[1]); } }
    p = v;
  }
}
/** Level ring sector. */
function ring(geo, x, z, r0, r1, y, a0, a1, c, dy = 0) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 5)); let p = null;
  for (let k = 0; k <= n; k++) {
    const a = (a0 + ((a1 - a0) * k) / n) * deg, cs = Math.cos(a), sn = Math.sin(a);
    const v = [geo.v(x + r0 * cs, y, z + r0 * sn, 0, 1, 0, 0, 0, 0, c), geo.v(x + r1 * cs, y + dy, z + r1 * sn, 0, 1, 0, 0, 1, 0, c)];
    if (p) { geo.up(p[0], p[1], v[0]); geo.up(v[0], p[1], v[1]); }
    p = v;
  }
}
export const RIM = 0.45;   // m: the pale ring round a well over the paving; a railing stands on its inner side
export const rimParts = (w) => [[w.gap[1], w.gap[0] + 360]];

/** The round stair well at Port-Franc: ring, wall, floor, lift with its lid, glass doors at the foot. */
function well(geos, w) {
  const { x, z, y, g } = w, C = geos.concrete, [r0, r1] = w.rim, S = geos.rails, pale = [1.2, 1.19, 1.16], wall = [1.05, 1.04, 1.02], black = [0.03, 0.032, 0.035];
  const slabs = geos.sidewalk;
  { const n = 48, c = slabs.v(x, y, z, 0, 1, 0, 0, 0, 0); let p = null; for (let k = 0; k <= n; k++) { const a = (k / n) * 2 * Math.PI, v = slabs.v(x + r0 * Math.cos(a), y, z + r0 * Math.sin(a), 0, 1, 0, 0, 0, 0); if (p !== null) slabs.up(c, p, v); p = v; } }
  drum(C, x, z, r0, y - 0.2, g, 0, 360, -1, wall);
  ring(C, x, z, r0, r1, g + 0.012, w.gap[0], w.gap[1], pale, -0.01);
  for (const [a, b] of rimParts(w)) {
    drum(C, x, z, r0, g - 0.02, g + RIM, a, b, -1, pale); drum(C, x, z, r1, g - 0.3, g + RIM, a, b, 1, pale); ring(C, x, z, r0, r1, g + RIM, a, b, pale);
    for (const e of [a, b]) { const c = Math.cos(e * deg), s = Math.sin(e * deg); C.quad([x + r0 * c, g - 0.1, z + r0 * s], [x + r1 * c, g - 0.1, z + r1 * s], [x + r1 * c, g + RIM, z + r1 * s], [x + r0 * c, g + RIM, z + r0 * s], pale); }
    const n = Math.ceil((b - a) / 4); rail(S, Array.from({ length: n + 1 }, (_, k) => { const t = (a + ((b - a) * k) / n) * deg; return [x + (r0 + 0.12) * Math.cos(t), g + RIM, z + (r0 + 0.12) * Math.sin(t)]; }), 1.1 - RIM, 2, 0.004);
  }
  if (w.door) { // glass doors in the wall at the foot, under a lintel
    const [a, b] = w.door, r = r0 - 0.03; drum(S, x, z, r, y, y + 2.5, a, b, -1, black);
    for (let t = a; t <= b + 0.1; t += (b - a) / 4) post(S, x + (r - 0.03) * Math.cos(t * deg), z + (r - 0.03) * Math.sin(t * deg), y, y + 2.5, 0.035);
    for (const h of [0.05, 2.1, 2.5]) bar(S, Array.from({ length: 9 }, (_, k) => { const t = (a + ((b - a) * k) / 8) * deg; return [x + (r - 0.03) * Math.cos(t), y + h, z + (r - 0.03) * Math.sin(t)]; }), 0.03);
  }
  if (w.lift) {
    const [lx, lz, lr, ly] = w.lift; drum(C, lx, lz, lr - 0.12, y - 0.2, ly, 0, 360, 1, wall); drum(C, lx, lz, lr, ly - 0.28, ly, 0, 360, 1, pale); ring(C, lx, lz, 0, lr, ly, 0, 360, pale);
    ring(C, lx, lz, lr - 0.13, lr, ly - 0.28, 0, 360, pale);
    // doors: at the top towards the landing, at the foot towards the floor
    for (const [h, a] of [[g + 0.02, w.liftDoor[0]], [y, w.liftDoor[1]]]) { drum(S, lx, lz, lr - 0.1, h, h + 2.1, a - 22, a + 22, 1, [0.42, 0.43, 0.44]); post(S, lx + (lr - 0.09) * Math.cos(a * deg), lz + (lr - 0.09) * Math.sin(a * deg), h, h + 2.1, 0.012); }
  }
  for (const [sx, sz, r, R, h] of w.skylights ?? []) { // a round pane with a cross of bars in a low pale ring (the smaller one beside it lights the passage)
    drum(C, sx, sz, R, g - 0.2, g + h, 0, 360, 1, pale); ring(C, sx, sz, r, R, g + h, 0, 360, pale); drum(C, sx, sz, r, g, g + h, 0, 360, -1, pale);
    ring(S, sx, sz, 0, r, g + h - 0.06, 0, 360, [0.16, 0.21, 0.26]);
    for (const a of [15, 105]) bar(S, [-1, 1].map((e) => [sx + e * r * Math.cos(a * deg), g + h - 0.04, sz + e * r * Math.sin(a * deg)]), 0.03);
  }
}

/** A terrace of masonry: its sides, its top, railings on the edges people could fall from; under: open below, so its underside too. */
function solid(geos, { p, y: [y0, y1], h, rail: R = [], c, under, stone }) {
  const n = p.length / 2, C = stone ? geos.ashlar : geos.concrete, [body, coping] = tints({ c }), at = (i, y) => [p[2 * (i % n)], y, p[2 * (i % n) + 1]], top = (i) => h?.[i % n] ?? y1;
  let turn = 0; for (let i = 0; i < n; i++) { const a = at(i, 0), b = at(i + 1, 0); turn += a[0] * b[2] - b[0] * a[2]; }
  C.lat = 0; C.hw = 0;
  for (let i = 0; i < n; i++) { const a = turn > 0 ? i + 1 : i, b = turn > 0 ? i : i + 1, l = top(a) - y0, r = top(b) - y0; masonry(C, [at(a, y0), at(b, y0), at(b, top(b)), at(a, top(a))], body, [l, r, 0, 0], [0, 0, r, l]); }
  if (h) {          // a leaning face: four corners in one plane, the two at its foot first
    const q = [0, 1, 2, 3].map((i) => at(turn > 0 ? [1, 0, 3, 2][i] : i, top(turn > 0 ? [1, 0, 3, 2][i] : i))), L = Math.hypot(...q[3].map((v, k) => v - q[0][k]));
    masonry(C, q, body, [L, L, 0, 0], [0, 0, L, L]);
  } else {
    const lid = Array.from({ length: n }, (_, i) => C.v(p[2 * i], y1, p[2 * i + 1], 0, 1, 0, 0, 0, 0, coping));
    for (let i = 2; i < n; i++) C.up(lid[0], lid[i - 1], lid[i]);
  }
  if (under) for (let k = 1; k + 1 < n; k += 2) C.quad(...[0, k, k + 1, Math.min(k + 2, n - 1)].map((i) => at(turn > 0 ? i : n - 1 - i, y0)), body);
  for (const i of R) rail(geos.rails, [at(i, y1), at(i + 1, y1)], GUARD, 4);
}

/** A flight that another layer draws (`own`: the covered Escaliers du Marché, src/world/heroes/escaliers.js): here only what goes with the
 *  streets, the setts of its landings and the walls across its ends. */
function covered(geos, f, hf) {
  const geo = geos.pavers, q = {};
  for (const w of across(f, hf)) acrossMesh(geos, f, w, f.m === 1 ? geos.ashlar : geos.concrete);
  if (f.bare) return;          // (its layer draws the floor between the steps, too: src/world/galerie)
  geo.lat = 0; geo.hw = 0; geo.tag = 0;
  for (const [a, b, H] of treads(f)) {
    if (b - a <= 0.8) continue;
    const y = (s) => typeof H === 'number' ? H : H[0] + ((H[1] - H[0]) * (s - a)) / (b - a), n = Math.ceil((b - a) / 0.8), S = [...new Set([...Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), ...f.P.map((p) => p.s).filter((s) => s > a + 0.01 && s < b - 0.01)])].sort((u, v) => u - v);
    let p = null;
    for (const s of S) {
      const v = [-1, 1].map((e) => { f.at(s, e * f.half, q); return geo.v(q.x, y(s), q.z, 0, 1, 0, 0, 0, 3); });
      if (p) { geo.up(p[0], p[1], v[0]); geo.up(v[0], p[1], v[1]); }
      p = v;
    }
  }
}

/** Everything of the stairs into the lists of the roads layer. Yields between pieces. */
export async function buildStairs(geos, hf, tick = async () => {}) {
  const pits = hf.pits; if (!pits) return { flights: 0 };
  for (const f of pits.flights) { for (const k of ['treads', 'concrete', 'ashlar', 'rails']) geos[k].seed = (f.id % 997) / 997; (f.own ? covered : flight)(geos, f, hf); await tick(); }
  for (const w of pits.wells) well(geos, w);
  for (const o of pits.solids) if (!o.own) solid(geos, o);   // (`own`: a model draws it)
  return { flights: pits.flights.length, wells: pits.wells.length };
}
