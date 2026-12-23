// Long building work in small pieces, one queue for every layer. Owner: perf.
// The late layers (rail, traffic, metro, …) build tens of ms of geometry each after `ready`. Each waited for "the next
// frame" on its own, so their pieces landed in the same frame. Here a piece starts only while its frame still has room.
//
//   await slice();                              // before each piece (keep pieces under ~10 ms)
//   const g = await run(tileSteps(THREE, geo)); // a generator that says `yield` where it may be interrupted
//   const g = drain(tileSteps(THREE, geo));     // the same in one go (Node, tests, while loading)
const ROOM = 8;       // ms after the start of a frame; later than that, a piece waits for the next frame
const PIECE = 5;      // ms: run() asks for a new turn after this
const MAX_SKIP = 6;   // frames: then one piece runs anyway (a slow computer must get there too)

const now = () => performance.now();
const inPage = typeof requestAnimationFrame === 'function' && typeof MessageChannel !== 'undefined';
const waiting = [];
let paced = false, ticking = false, start = 0, skipped = 0, channel = null;

/** main.js at `ready`: until then nobody is watching, pieces follow each other directly. */
export function pace(on = true) { paced = on; }

const post = () => channel.port2.postMessage(0);
function begin() { start = now(); post(); } // the message arrives after every callback of this frame
function next() {
  if (!waiting.length) { ticking = false; return; }
  if (paced && !document.hidden && now() - start > ROOM && ++skipped <= MAX_SKIP) { requestAnimationFrame(begin); return; }
  skipped = 0;
  waiting.shift()();
  if (paced && !document.hidden && now() - start > ROOM) requestAnimationFrame(begin); else post(); // promise callbacks run before that message
}

/** Resolves when there is room for a piece of work. */
export function slice() {
  if (!inPage) return Promise.resolve();
  return new Promise((go) => {
    waiting.push(go);
    if (ticking) return;
    ticking = true;
    if (!channel) { channel = new MessageChannel(); channel.port1.onmessage = next; }
    if (paced && !document.hidden) requestAnimationFrame(begin); else post();
  });
}

/** Runs a generator to its end, a few ms per turn. → its return value */
export async function run(steps, ms = PIECE) {
  await slice();
  for (let t = now(); ;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (now() - t > ms) { await slice(); t = now(); }
  }
}

/** Runs a generator to its end now. → its return value */
export function drain(steps) {
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}
