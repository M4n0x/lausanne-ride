// How often a picture is drawn. Owner: perf.
//
// The city is a heavy picture: at 120 Hz it takes twice the processor and graphics time of 60 Hz, and on a laptop the
// fan. So a fast display gets every second picture (every fourth at 240 Hz), always the same number of refreshes apart:
// no judder. While the game is paused, the keyboard is elsewhere or the player just stands there, main.js asks for fewer still.
//
// Pure logic, no DOM: main.js passes in the time of each display refresh.

export const RATE = 60;   // pictures per second; at most 5 % fewer, up to 45 % more where the display's rate does not divide
const LAST = 40;          // refreshes looked at
export const REST = 30;   // pictures per second while the player stands and looks
export const REST_AFTER = 4000; // ms

/**
 * Is anything going on at the player's end? → { at(t, view): ms since the view moved or the player touched anything }
 * `view`: the camera's 16 numbers; touched(t): a key, the mouse, a finger.
 */
export function createStillness() {
  const last = new Float64Array(16).fill(NaN);
  let since = 0;
  return {
    touched(t) { since = Math.max(since, t); },
    at(t, view) {
      let same = true;
      for (let i = 0; i < 16; i++) if (!(Math.abs(view[i] - last[i]) < 1e-3)) { same = false; break; }
      if (!same) { last.set(view); since = Math.max(since, t); } // (compared with where it stopped, not with the picture before: a slow drift adds up)
      return t - since;
    },
  };
}

/** @returns {{ due(t: number, enough?: number): boolean }} due: draw at this refresh?  t: its time in ms;  enough: pictures per second that do now, 0: RATE */
export function createFrameRate({ rate = RATE } = {}) {
  const gaps = [];
  let before = -1, drawn = -Infinity;
  /** ms between two refreshes: a short one of the last gaps, since a long picture makes the browser miss some. */
  const refresh = () => (gaps.length < 8 ? 1000 / 60 : [...gaps].sort((a, b) => a - b)[gaps.length >> 2]);
  return {
    due(t, enough = 0) {
      const gap = t - before;
      if (before >= 0 && gap > 0.2 && gap < 60) { gaps.push(gap); if (gaps.length > LAST) gaps.shift(); }
      before = t;
      const one = refresh(), every = Math.max(1, Math.floor((enough ? 1000 / enough : 1000 / rate) * 1.05 / one));
      if (t - drawn < (every - 0.5) * one) return false;
      drawn = t;
      return true;
    },
  };
}
