// How one rides: through the rider's own eyes, until somebody chooses to ride behind the bike (key C). Remembered in this browser, for
// a new ride as well. Pure (no three / DOM): test/view.test.js.
export const VIEW = 'ca-monte:view';
const KEPT = ['first', 'chase']; // the cinema is for a look, not to ride on in

export function createView({ storage = null } = {}) {
  let old = null;
  try { old = JSON.parse(storage?.getItem(VIEW) ?? 'null'); } catch { /* blocked, or not ours */ }
  let mode = KEPT.includes(old?.mode) ? old.mode : 'first', known = old?.known === true;
  const write = () => { known = true; try { storage?.setItem(VIEW, JSON.stringify({ mode, known })); } catch { /* private mode */ } };
  return {
    get mode() { return mode; },
    /** They pressed C. */
    choose(m) { if (KEPT.includes(m)) mode = m; write(); },
    /** They know that there is another view: they have used it, or have read about it. */
    get known() { return known; },
    told: write,
  };
}
