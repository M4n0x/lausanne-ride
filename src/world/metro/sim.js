// Timetable simulation (Node-safe, deterministic, a pure function of the clock). Owner: metro agent.
//
// Each line is run as a shuttle: a unit leaves terminus A on track 0, stops at every stop (dwell, doors
// open), turns round at B, comes back on track 1, turns round at A. Runs between stops follow a
// trapezoid speed profile (accel = brake = 1 m/s², vmax per line). The cycle is split into N equal
// headways; unit k is the same cycle shifted by k·P/N. Positions are computed from the wall clock, so
// they never drift and cost O(log phases) per unit per frame.
import { Track, F_OPEN, F_CORE } from './track.js';
import { unitLength } from './vehicles.js';
import { NOSE } from '../europe/terminus-plan.js';

export const ACCEL = 1.0;     // m/s²
export const TURN = 70;       // s, minimum turnaround at a terminus
export const DOOR_T = 1.6;    // s to open / close the doors

/** trapezoid run of length D: {T, s(t), v(t)} */
export function profileRun(D, vmax, a = ACCEL) {
  if (D <= 0) return { T: 0, s: () => 0, v: () => 0 };
  const dA = (vmax * vmax) / (2 * a);
  if (D <= 2 * dA) {
    const tp = Math.sqrt(D / a), vp = a * tp;
    return {
      T: 2 * tp,
      s: (t) => (t <= tp ? 0.5 * a * t * t : D - 0.5 * a * (2 * tp - t) ** 2),
      v: (t) => (t <= tp ? a * t : Math.max(0, vp - a * (t - tp))),
    };
  }
  const ta = vmax / a, tc = (D - 2 * dA) / vmax, T = 2 * ta + tc;
  return {
    T,
    s: (t) => (t <= ta ? 0.5 * a * t * t : t <= ta + tc ? dA + vmax * (t - ta) : D - 0.5 * a * (T - t) ** 2),
    v: (t) => (t <= ta ? a * t : t <= ta + tc ? vmax : Math.max(0, a * (T - t))),
  };
}

/**
 * Line schedule. `line` = metro.json line; returns {tracks, phases, period, units, headway, len}.
 * phases: [{k: track index, t0, T, sA, sB, run?, dwell?: true, stop}] covering [0, period).
 */
export function buildSchedule(line, { turnB = 0 } = {}) {
  const tracks = line.tracks.map((t) => (t instanceof Track ? t : new Track(t)));
  const len = unitLength(line.kind);
  const phases = [];
  let t = 0;
  for (let k = 0; k < 2; k++) {
    const tr = tracks[k];
    // stopping points = unit front position: the unit is centred on the stop, kept on the track
    // (w19: a tram leaves room for the buffer stop at the end of its track)
    const [back, front] = line.kind === 'tram' ? [NOSE, NOSE] : [1, 0.5];
    const pts = tr.stops.map((q) => ({ name: q.name, s: Math.min(Math.max(q.s + len / 2, len + back), tr.length - front) }));
    pts.sort((a, b) => a.s - b.s);
    const uniq = [];
    for (const p of pts) if (!uniq.length || p.s - uniq[uniq.length - 1].s > 40) uniq.push(p);
    if (!uniq.length) uniq.push({ name: '', s: len + back }, { name: '', s: tr.length - front });
    // terminus dwell (turnaround) at the first stop
    const turn = TURN + (k === 1 ? turnB : 0);
    phases.push({ k, t0: t, T: turn, sA: uniq[0].s, sB: uniq[0].s, dwell: true, stop: uniq[0].name, terminus: true });
    t += turn;
    for (let i = 0; i + 1 < uniq.length; i++) {
      const D = uniq[i + 1].s - uniq[i].s;
      const run = profileRun(D, line.vmax);
      phases.push({ k, t0: t, T: run.T, sA: uniq[i].s, sB: uniq[i + 1].s, run });
      t += run.T;
      if (i + 2 < uniq.length) {
        phases.push({ k, t0: t, T: line.dwell, sA: uniq[i + 1].s, sB: uniq[i + 1].s, dwell: true, stop: uniq[i + 1].name });
        t += line.dwell;
      }
    }
  }
  const period = t;
  const units = Math.max(1, Math.ceil(period / line.headway - 0.15));
  return { id: line.id, kind: line.kind, tracks, phases, period, units, headway: period / units, len };
}

/** state of unit u at clock time `time` (s) → {k, s (front), speed, door (0..1), stop} */
export function unitState(S, u, time, out = {}) {
  let tau = (time + u * S.headway) % S.period;
  if (tau < 0) tau += S.period;
  // binary search the phase
  const P = S.phases;
  let lo = 0, hi = P.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P[m].t0 <= tau) lo = m; else hi = m - 1; }
  const ph = P[lo];
  const dt = tau - ph.t0;
  out.k = ph.k;
  if (ph.dwell) {
    out.s = ph.sA;
    out.speed = 0;
    // doors: open after 1 s, close 2 s before departure (terminus: open most of the turnaround)
    const o = Math.min(1, Math.max(0, (dt - 1) / DOOR_T)), c = Math.min(1, Math.max(0, (ph.T - 2 - dt) / DOOR_T));
    out.door = Math.min(o, c);
    out.stop = ph.stop;
  } else {
    out.s = ph.sA + ph.run.s(dt);
    out.speed = ph.run.v(dt);
    out.door = 0;
    out.stop = null;
  }
  return out;
}

/** is a unit (front at s, length len) on track tr at least partly visible (open air, in the core)? */
export function unitVisible(tr, s, len, margin = 2) {
  const a = Math.max(0, s - len - margin), b = Math.min(tr.length, s + margin);
  const i0 = tr.seg(a), i1 = tr.seg(b);
  for (let i = i0; i <= i1 + 1 && i < tr.n; i++) if ((tr.flags[i] & (F_OPEN | F_CORE)) === (F_OPEN | F_CORE)) return true;
  return false;
}

/**
 * Pick the extra turnaround at terminus B so that units of opposite directions never meet on
 * shared (single) track where it is visible: maximise the smallest distance between two visible units.
 */
export function chooseTurn(line, step = 6) {
  const base = buildSchedule(line);
  let best = { turnB: 0, score: -1 };
  const pA = {}, pB = {}, sa = {}, sb = {};
  for (let turnB = 0; turnB < base.headway; turnB += step) {
    const S = buildSchedule(line, { turnB });
    let minD = Infinity;
    for (let t = 0; t < S.headway * 2 && minD > 0.5; t += 2) {
      const vis = [];
      for (let u = 0; u < S.units; u++) {
        const st = unitState(S, u, t, {});
        const tr = S.tracks[st.k];
        if (!unitVisible(tr, st.s, S.len, 10)) continue;
        vis.push({ k: st.k, s: st.s, tr });
      }
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
        if (vis[i].k === vis[j].k) continue;
        // sample both units at 4 points along their length
        for (let a = 0; a <= 1; a += 0.34) for (let b = 0; b <= 1; b += 0.34) {
          vis[i].tr.at(vis[i].s - a * S.len, pA);
          vis[j].tr.at(vis[j].s - b * S.len, pB);
          minD = Math.min(minD, Math.hypot(pA.x - pB.x, pA.z - pB.z));
        }
      }
    }
    void sa; void sb;
    if (minD > best.score + 1e-6) best = { turnB, score: minD };
    if (minD === Infinity) break;
  }
  return best;
}
