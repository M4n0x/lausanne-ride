// The line as one rides it: both tracks smoothed for the eye, what lies underground and what in the open. Node-safe.
//
// The rails in metro.json are straight pieces of 4 m in the open and up to 25 m in the tunnels: from outside nobody sees it, through a front window every joint
// is a jolt. Here they are laid anew every 2 m, rounded over 2 x ROUND m. Everything of the ride (tunnel, stations, train, eyes) goes by these.
import { Track, F_OPEN, F_CORE } from '../track.js';
import { STATIONS, DOORS, NOSE } from './stations-plan.js';
import { stopOf } from './journey.js';

const STEP = 2, ROUND = 11;
export const LAST = 3520;             // m on track 0: the tunnel behind the CHUV as far as one can look into it
const VIS = F_OPEN | F_CORE;

/** How far (m) the tunnel reaches out of a mouth at s here (the track says only every few metres where it is in the open): at the bridge at Bessières as far as the openings of its piers */
export const outOf = (s) => (s < 2000 ? 0.25 : s < 2270 ? -0.85 : 2.15);

/** `inside`: its flags say "visible" where the line is NOT in the open: placeCars() (trains.js) then cuts a train at the mouths the other way round */
export function smooth(tr) {
  const n = Math.floor(tr.length / STEP), pts = [], flags = [], p = {}, W = ROUND / STEP | 0;
  const raw = Array.from({ length: n + 1 }, (_, i) => { tr.at(Math.min(tr.length, i * STEP), p); return [p.x, p.z, p.y]; });
  raw.push((tr.at(tr.length, p), [p.x, p.z, p.y]));
  const at = (i) => { // beyond the ends it goes straight on
    const m = raw.length - 1, j = Math.max(0, Math.min(m, i)), a = i < 0 ? [raw[0], raw[1]] : i > m ? [raw[m - 1], raw[m - 2]] : null;
    return a ? raw[j].map((v, c) => v + (a[0][c] - a[1][c]) * Math.abs(i < 0 ? i : i - m)) : raw[j];
  };
  for (let i = 0; i < raw.length; i++) {
    const s = [0, 0, 0]; let w = 0;
    for (let d = -W; d <= W; d++) { const q = at(i + d), g = 1 + Math.cos((Math.PI * d) / (W + 1)); w += g; for (let c = 0; c < 3; c++) s[c] += q[c] * g; }
    pts.push(s[0] / w, s[1] / w, s[2] / w);
    flags.push((tr.flagsAt(Math.min(tr.length, i * STEP)) & VIS) === VIS ? 0 : VIS);
  }
  return new Track({ pts, flags, stops: tr.stops });
}

/** Everything about the line the ride needs, from its schedule (sim.js) */
export function* layLine(S) { // in small pieces (core/slice.js)
  const paths = [];
  for (const t of S.tracks) { paths.push(smooth(t)); yield; }
  const up = paths[0], p = {}, off = [];                       // m from track 0 to track 1, to the right (they run on the left), every 4 m
  let last = null; // (the next point is beside the last one)
  const apart = (x, z) => { const q = up.project(x, z, last); last = q.s; up.at(q.s, p); return [q.s, (x - p.x) * Math.cos(p.heading) + (z - p.z) * Math.sin(p.heading)]; };
  function* measure() {
    off.length = 0; last = null;
    for (let s = 0; s <= LAST + 60; s += 4) {
      up.at(s, p);
      const { x, z, heading } = p, q = paths[1].project(x, z, last); last = q.s;
      off.push((q.x - x) * Math.cos(heading) + (q.z - z) * Math.sin(heading));
      if (s % 400 === 0) yield;
    }
  }
  yield* measure();
  const L = {
    S, paths,
    aside(s) { const i = Math.max(0, Math.min(off.length - 1.001, s / 4)), k = i | 0; return off[k] + (off[k + 1] - off[k]) * (i - k); },
    /** m to the right of track 0 of every track there */
    tracks(s) { const a = L.aside(s), t = Math.abs(a) < 0.6 ? [a / 2] : [a, 0]; if (s < 62) t.push(3); return t.sort((x, y) => x - y); },
    /** the same for laying rails: always in the same order, and both to where they are one (tracks(): the room they need) */
    rails(s) { return s < 62 ? [0, L.aside(s), 3] : [0, L.aside(s)]; },
    /** the point o m to the right of track 0 and y over its rails */
    point(s, o, y, out = []) { up.at(s, p); if (s < 0) { p.x += Math.sin(p.heading) * s; p.z -= Math.cos(p.heading) * s; } out[0] = p.x + Math.cos(p.heading) * o; out[1] = p.y + y; out[2] = p.z + Math.sin(p.heading) * o; return out; },
    /** where the nose on track k is, along track 0 */
    along(k, s) { if (!k) return s; paths[1].at(s, p); return up.project(p.x, p.z).s; },
  };
  L.open = up.runs(VIS, 0).filter(([a]) => a < LAST);
  L.rooms = STATIONS.map((q, i) => {
    const mid = stopOf(S, 0, q.name).s - S.len / 2, mids = [mid, L.along(1, stopOf(S, 1, q.name).s - S.len / 2)];
    const mouth = Math.max(i ? 0 : -3, ...L.open.map(([, b]) => b - outOf(b) + 0.6).filter((b) => b < mid)); // the trains down the hill stop a few metres lower: room for them too, at Ouchy 1.6 m beyond where the line begins
    return { i, mid, mids, s0: Math.max(mouth, Math.min(mid + q.span[0], mids[1] - 16.8)), s1: mid + q.span[1] };
  });
  /** In the halls track 1 runs along the platforms, `c` m from track 0: on the map the two draw together or apart there by up to 0.4 m, and the trains brushed an edge. */
  function* straighten() {
    const halls = L.rooms.slice(1).map(({ s0, s1 }) => {
      let c = 0; for (let i = 0; i <= 16; i++) c += L.aside(s0 + ((s1 - s0) * i) / 16) / 17;
      const near = [s0, s1].find((s) => L.toOpen(s) < 2); // a mouth: the rails of the town go on there
      if (near !== undefined) c = Math.max(L.aside(near) - 0.15, Math.min(L.aside(near) + 0.15, c));
      const side = (s, d) => { for (let m = 4; m < 50; m += 2) if (Math.abs(L.aside(s + d * m)) < 0.2) return { m: m + 18, one: true }; return { m: L.toOpen(s) < 30 ? 12 : 26 }; }; // how far on it goes back to its place
      return { s0: s0 - 1, s1: s1 + 1, c, before: side(s0, -1), after: side(s1, 1) };
    });
    const d = paths[1], pts = []; last = null;
    for (let i = 0; i < d.n; i++) {
      let x = d.x[i], z = d.z[i]; const [s, o] = apart(x, z);
      for (const h of halls) {
        const by = s < h.s0 ? h.before : h.after, far = Math.max(0, h.s0 - s, s - h.s1) / by.m; if (far >= 1) continue;
        const w = 1 - far * far * (3 - 2 * far), m = by.one ? h.c * w - o : (h.c - o) * w; x += Math.cos(p.heading) * m; z += Math.sin(p.heading) * m; // where two become one it is a new switch, as gentle as there is room
      }
      pts.push(x, z, d.y[i]); if (i % 200 === 0) yield;
    }
    paths[1] = new Track({ pts, flags: d.flags, stops: d.stops });
  }
  /** where one waits at station i for a train of direction k, m along the line: at its front door, but in the hall */
  L.wait = (i, k) => { const r = L.rooms[i], up = k ? -1 : 1; return Math.max(r.s0 + 2, Math.min(r.s1 - 2, r.mids[k] + up * (NOSE - DOORS[0] + 1.9))); };
  // tunnels: what is neither open nor a station
  L.tunnels = [];
  let from = 0;
  for (const [a, b] of [...L.open.map(([a, b]) => [a + outOf(a), b - outOf(b)]), ...L.rooms.map((r) => [r.s0, r.s1])].sort((x, y) => x[0] - y[0])) { if (a > from + 0.5) L.tunnels.push([from, a]); from = Math.max(from, b); }
  L.tunnels.push([from, LAST]);
  /** m along the line to the nearest piece in the open (0: in it) */
  L.toOpen = (s) => L.open.reduce((d, [a, b]) => Math.min(d, s < a ? a - s : s > b ? s - b : 0), Infinity);
  yield* straighten();
  yield* measure();
  return L;
}

/** Which side the platform is on, seen up the hill (+1 right). At Ouchy both directions use the one track at the western platform. */
export const sideOf = (i, k) => (i === 0 ? -1 : k ? -1 : 1);
/** m to the right of track 0 of the track a train of direction k stands on */
export const trackAt = (L, s, k) => (k ? L.aside(s) : 0);
