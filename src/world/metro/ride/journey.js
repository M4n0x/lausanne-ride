// One journey on the m2, from the stairs down to the stairs up. Pure (no three, no DOM): test/metro-ride.test.js.
//
// The train is one of the simulated ones (sim.js). Nothing but the clock of the line is ever moved, and only while the screen is dark or no train is near:
// so that the next train comes in a few seconds, does not stand about once one is on board, and for the leap to the next station.
//
//   off -> down -> platform -> board -> ride -> alight -> up -> off
import { unitState } from '../sim.js';

export const COMES_IN = 10;      // s until the next train stands at the platform
const LEAVES_IN = 5.2;           // s from boarding to departure
const LEAP = 9;                  // s before the arrival where a leap to the next station ends
const SIGHT = 260;               // m along the track one could see a train
const FADE = { down: 0.45, up: 0.45, step: 0.28, leap: 0.3 };
const LOOK_BACK = 1.7;           // s on the platform after getting off

const mod = (a, n) => ((a % n) + n) % n;

/** The stop of station `name` on track k: { t0, T, s }, seconds within the cycle. The end of a track has no stop of its own: the train turns there (T = 0). */
export function stopOf(S, k, name) {
  const P = S.phases, d = P.find((p) => p.k === k && p.dwell && p.stop === name);
  if (d) return { t0: d.t0, T: d.T, s: d.sA, terminus: !!d.terminus };
  const last = P.filter((p) => p.k === k).at(-1), end = S.tracks[k].stops.at(-1);
  return end?.name === name ? { t0: last.t0 + last.T, T: 0, s: last.sB, end: true } : null;
}

/** How far the clock must be put forward (s, below one headway) so that some train is at second `tau` of the cycle now → { by, u } */
export function forward(S, tau, now) {
  let best = null;
  for (let u = 0; u < S.units; u++) { const by = mod(tau - now - u * S.headway, S.period); if (!best || by < best.by) best = { by, u }; }
  return best;
}

/**
 * S: schedule of the line; names: the stations one can use, up the hill; time(): the clock of the line; push(s): puts it forward; ready(i): station i is built.
 * `on(event, value)` hears 'platform' i | 'board' | 'inside' | 'leap' | 'alight' | 'out' i | 'off'.
 */
export function createJourney({ S, names, time, push, ready = () => true, on = () => {} }) {
  const j = {
    phase: 'off', at: 0, to: 0, k: 0, unit: -1,
    dark: 0,                       // 0..1 of the screen
    s: 0, speed: 0, door: 0,       // the train one waits for or sits in: its nose along track k
    next: 0, standing: false,      // the station it goes to or stands in
    since: 0,                      // s in this phase
    get here() { return j.phase === 'ride' ? j.next : j.at; },
    /** seconds until the next train stands here; 0: it does */
    wait: 0,
    get canBoard() { return j.phase === 'platform' && !fade && j.standing && j.door > 0.8; },
    get canLeap() { return j.phase === 'ride' && !fade && !end && (j.standing ? j.next === j.at || j.next !== j.to : left > LEAP + 4); },
  };
  let fade = null, left = 0, end = null; // end: the train has come to the end of its track { s, t }
  const st = {};
  const go = (phase) => { j.phase = phase; j.since = 0; };
  const dim = (secs, then) => { fade = { secs, then, up: true }; };
  const stop = (i, k = j.k) => stopOf(S, k, names[i]);
  const dirTo = (i) => (i > j.at ? 0 : 1);

  function call() { // the next train
    const q = stop(j.at), f = forward(S, mod(q.terminus ? q.t0 + q.T - 40 : q.t0 - COMES_IN, S.period), time());
    push(f.by); j.unit = f.u;
  }
  function follow() {
    unitState(S, j.unit, time(), st);
    if (end || (j.phase === 'ride' && st.k !== j.k)) { // the terminus: the simulation is on the other track already
      end ??= { s: stop(j.k ? 0 : names.length - 1).s, t: time() };
      Object.assign(j, { s: end.s, speed: 0, door: Math.min(1, Math.max(0, (time() - end.t - 0.6) / 1.6)), standing: true, next: j.k ? 0 : names.length - 1 });
      left = 0;
      return;
    }
    if (st.k !== j.k) { j.standing = false; j.door = 0; j.speed = 0; j.s = -1e4; j.wait = Infinity; return; } // not on this track yet, or no more
    j.s = st.s; j.speed = st.speed; j.door = st.door; j.standing = st.stop != null;
    if (j.phase === 'ride' || j.phase === 'alight') {
if (j.standing) { const i = names.indexOf(st.stop); if (i >= 0) j.next = i; left = 0; }
      else {                       // the one whose turn comes first
        left = Infinity;
        for (let i = 0; i < names.length; i++) { const q = stop(i), d = q ? mod(q.t0 - time() - j.unit * S.headway, S.period) : Infinity; if (d < left) { left = d; j.next = i; } }
      }
    } else if (j.phase === 'platform' || j.phase === 'board') {
      j.standing &&= st.stop === names[j.at];
      j.wait = j.standing ? 0 : mod(stop(j.at).t0 - time() - j.unit * S.headway, S.period);
    }
  }
  const nobodyNear = () => { for (let u = 0; u < S.units; u++) { unitState(S, u, time(), st); if (Math.abs(st.s - S.len / 2 - stop(j.at, st.k).s + S.len / 2) < SIGHT) return false; } return true; };

  /** Go down at station i, to `to` or as far as the line goes on the longer side */
  j.enter = (i, to = null) => {
    if (j.phase !== 'off') return;
    j.at = j.next = i; j.to = to ?? (i < names.length / 2 ? names.length - 1 : 0); j.k = dirTo(j.to); end = null; j.unit = -1; j.standing = false; j.door = 0; j.wait = Infinity;
    go('down');
    dim(FADE.down, () => { if (!ready(j.at)) return false; call(); go('platform'); on('platform', j.at); return true; });
  };
  /** The next station up (+1) or down (-1) the hill as the place to get off */
  j.choose = (d) => {
    if (fade || (j.phase !== 'platform' && j.phase !== 'ride')) return false;
    let to = j.to + d;
    if (j.phase === 'platform' && to === j.at) to += d;
    if (to < 0 || to >= names.length) return false;
    if (j.phase === 'ride' && (j.k ? to > j.next : to < j.next)) return false; // behind us
    if (j.phase === 'ride' && to === j.next && j.standing) return false;
    j.to = to;
    if (j.phase === 'platform' && dirTo(to) !== j.k) dim(FADE.step, () => { j.k = dirTo(j.to); call(); on('platform', j.at); return true; });
    return true;
  };
  j.board = () => {
    if (!j.canBoard) return false;
    go('board'); on('board');
    dim(FADE.step, () => {
      const f = stop(j.at), at = mod(time() + j.unit * S.headway - f.t0, S.period);
      if (f.T - at > LEAVES_IN) push(f.T - at - LEAVES_IN);
      go('ride'); on('inside');
      return true;
    });
    return true;
  };
  /** Get off at the next station, or here if the doors are open */
  j.off = () => {
    if (fade || j.phase !== 'ride') return false;
    if (!(j.standing && j.door > 0.8) || j.next === j.at) { if (j.next === j.to || (j.standing && j.next === j.at)) return false; j.to = j.next; return true; }
    j.to = j.next; alight();
    return true;
  };
  j.leap = () => {
    if (!j.canLeap) return false;
    const goal = j.standing ? j.next + (j.k ? -1 : 1) : j.next; // out of a station: on to the one after it
    dim(FADE.leap, () => {
      if (!ready(goal)) return false;
      const wait = mod(stop(goal).t0 - time() - j.unit * S.headway, S.period);
      if (wait > LEAP && wait < S.period / 2) push(wait - LEAP);
      on('leap'); return true;
    });
    return true;
  };
  /** Back up to the street, before one has boarded */
  j.leave = () => { if (j.phase !== 'platform' || fade) return false; up(); return true; };
  /** Somebody else moves the rider (a dock, a new ride): the journey is over at once */
  j.stop = () => { if (j.phase === 'off') return; fade = null; j.dark = 0; end = null; go('off'); on('off'); };

  function alight() { go('alight'); on('alight'); dim(FADE.step, () => { j.at = j.next; on('platform', j.at); return true; }); }
  function up() { go('up'); dim(FADE.up, () => { on('out', j.at); return true; }); }

  j.update = (dt) => {
    if (j.phase === 'off') return;
    j.since += dt;
    if (fade) {
      j.dark = Math.max(0, Math.min(1, j.dark + (fade.up ? dt : -dt) / fade.secs));
      if (fade.up && j.dark === 1) { if (fade.then()) fade.up = false; }
      else if (!fade.up && j.dark === 0) { fade = null; if (j.phase === 'up') { end = null; go('off'); on('off'); return; } }
    }
    if (j.unit < 0) return;
    follow();
    if (j.phase === 'platform' && !fade && !j.standing && j.wait > COMES_IN + 2 && nobodyNear()) { call(); follow(); }
    if (j.phase === 'ride' && !fade && j.standing && j.next === j.to && j.next !== j.at && j.door > 0.9) alight();
    if (j.phase === 'alight' && !fade && j.since > LOOK_BACK) up();
  };
  return j;
}
