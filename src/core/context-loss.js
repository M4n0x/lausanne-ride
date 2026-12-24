// The graphics driver stopped (GPU process crash, driver reset): every texture, buffer and program is gone.
// Loading the page again is the only sound answer, also while loading. Owner: perf.
const KEY = 'ca:context-loss', MOST = 2, WITHIN = 60000; // reloads, ms
const PATIENCE = 6000; // ms without a context before the player gets a message

/** May the page reload itself once more? Counts it. No storage to count in: no, it could go on for ever. */
export function mayReload(storage, now = Date.now()) {
  try {
    const past = JSON.parse(storage.getItem(KEY) || '[]').filter((t) => now - t < WITHIN && t <= now);
    if (past.length >= MOST) return false;
    storage.setItem(KEY, JSON.stringify([...past, now]));
    return true;
  } catch { return false; }
}

/**
 * Watch a canvas from the moment its renderer exists.
 * @param {HTMLCanvasElement} canvas
 * @param {{ stopped: () => void, reload?: () => void, storage?: Storage, patience?: number }} env  stopped: show the message
 * @returns {{ readonly lost: boolean }}
 */
export function watchContext(canvas, { stopped, reload = () => location.reload(), storage = null, patience = PATIENCE }) {
  let lost = false, timer = 0;
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // or it never comes back
    lost = true;
    clearTimeout(timer);
    timer = setTimeout(stopped, patience);
  });
  canvas.addEventListener('webglcontextrestored', () => { // `lost` stays true: nothing on this page may draw again
    clearTimeout(timer);
    if (mayReload(storage)) reload(); else stopped();
  });
  return { get lost() { return lost; } };
}
