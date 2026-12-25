// The last part of loading: wait behind the loading screen until the graphics driver has caught up. Owner: perf.
//
// Linking a program is not the end of it: the driver makes the final shader at the first draw. On a first visit that is
// 2-3 s of work after everything is loaded (later visits have it cached), and the page stands still at the next call that
// needs an answer. So the first draws happen here, in small pieces with a fence after each: the page stays free, the
// progress bar moves with the real work, and `ready` comes when real frames are quick.
//
// Pure logic, no three.js and no DOM: main.js passes in what draws and what waits.

export const LIMIT = 4000;  // ms: a slow computer starts anyway
const QUICK = 40;           // ms: a frame this fast means the driver has nothing left to do
const IN_A_ROW = 3;
const PIECE = [12, 60];     // ms: pieces quicker than the first grow, slower than the second shrink
const CALM = 400;           // ms before the limit
const FIRST_VISIT = 500;    // ms of first draws: nothing was cached

/**
 * Has the driver caught up? Feed it the time of each frame.
 * Yes after a few quick frames in a row, or after a few equally slow ones: that is the computer, not the driver.
 */
export function createCatchUp({ quick = QUICK, inARow = IN_A_ROW } = {}) {
  const last = [];
  return (ms) => {
    last.push(ms);
    if (last.length > inARow) last.shift();
    if (last.length < inARow) return false;
    const max = Math.max(...last), min = Math.min(...last);
    return max < quick || (last.length === inARow && max < min * 1.2);
  };
}

/** How many first draws to submit at once, from the time the last piece took: 5-60 ms of work for the driver. */
export function createPacer(n = 8) {
  return { get n() { return n; }, took(ms) { if (ms < PIECE[0]) n = Math.min(32, n * 2); else if (ms > PIECE[1]) n = Math.max(1, n >> 1); } };
}

/**
 * How many frames is the graphics chip always behind on this computer? Two on one, five on another: that is no sign of
 * work. Feed it the number of frames on their way each time one is through. → the fewest of the last second
 */
export function createLag(size = 60) {
  const last = [];
  return (n) => { last.push(n); if (last.length > size) last.shift(); return Math.min(...last); };
}

/**
 * @param {{ pieces?: { left: number, draw: (n: number) => void }, frame: (calm: boolean) => void, firstVisit?: () => void, busy?: () => boolean, done: (limit: number) => Promise<unknown>,
 *   progress?: (f: number) => void, limit?: number, now?: () => number }} env
 *   pieces: first draws, `draw(n)` submits the next n of them;  frame: draws a real frame,
 *     `frame(true)` when the limit is near: start nothing new, so that the screen opens on a quiet driver
 *   firstVisit: called once when the driver turns out to have much to do (nothing cached): the late layers may start now
 *   busy: more first draws are on their way. Only waited for on a first visit
 *   done: resolves when the driver has finished what was submitted, or after `limit` ms
 * @returns {Promise<{ ms: number, pieces: number, frames: number, first: boolean, caughtUp: boolean }>}
 */
export async function firstFrames({ pieces = null, frame, firstVisit = () => {}, busy = () => false, done, progress = () => {}, limit = LIMIT, now = () => performance.now() }) {
  const t0 = now(), left = () => limit - (now() - t0);
  const pacer = createPacer();
  const step = async (draw) => { const t = now(); draw(); await done(left()); return now() - t; };
  let caughtUp = createCatchUp(), drawn = 0, frames = 0, ok = false, work = 0, first = false; // work: ms the driver needed for first draws
  while (!ok && left() > 0) {
    if (pieces?.left > 0) {
      const before = pieces.left, ms = await step(() => pieces.draw(pacer.n));
      pacer.took(ms); work += ms;
      drawn += Math.max(0, before - pieces.left);
      caughtUp = createCatchUp();
      if (!first && work > FIRST_VISIT) { first = true; firstVisit(); }
    } else {
      const calm = first && left() < CALM, ms = await step(() => frame(calm));
      frames++;
      ok = caughtUp(ms) && left() > 0 && !(first && !calm && busy());
    }
    // the bar: the first draws are the bigger half; a long wait ends with the limit, so it is also as far as its time
    progress(Math.min(0.99, Math.max(0.6 * (drawn / (drawn + (pieces?.left ?? 0) || 1)), 1 - left() / limit)));
  }
  progress(1);
  return { ms: Math.round(now() - t0), pieces: drawn, frames, first, caughtUp: ok };
}

/** A fence behind everything submitted so far. `passed()` never waits; `done(limit)` resolves when it is through. */
export function fence(gl) {
  let sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const passed = () => {
    if (sync && (gl.isContextLost() || gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED)) { gl.deleteSync(sync); sync = null; }
    return !sync;
  };
  return {
    passed,
    async done(limit = LIMIT) {
      const t = performance.now(); // timers, not animation frames: those stop in a hidden tab
      while (!passed() && performance.now() - t < limit) await new Promise((r) => setTimeout(r, 2));
    },
  };
}
