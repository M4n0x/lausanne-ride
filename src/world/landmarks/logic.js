// When a story starts, and which ones were found. Pure JS (no three / DOM) so it can be unit tested.
import { inZone } from './spot.js';

export const STORAGE_KEY = 'ca-monte:landmarks';
const STAY = 0.5;  // m beyond the ring before the rider has left it
const BLIND = 0.9; // s in the ring without seeing the sight: now one may say where it is

/**
 * sees(l): the sight is in the picture and nothing hides it. free(): Noélie is not in the middle of another story.
 * heard(id): the story was told to its end (or there is no voice to tell it). emit gets 'landmark:near' when a story starts.
 */
export function createTracker(landmarks, { storage = null, emit = () => {}, sees = () => true, free = () => true, heard = () => true } = {}) {
  const ids = new Set(landmarks.map((l) => l.id));
  const discovered = new Set();
  try {
    for (const id of JSON.parse(storage?.getItem(STORAGE_KEY) ?? '[]')) if (ids.has(id)) discovered.add(id);
  } catch { /* corrupt or blocked storage: start fresh */ }
  const before = new Set(discovered); // found on an earlier ride
  let here = null, blind = null, waited = 0, started = false;
  /** Its story is still to be heard. */
  const lit = (l) => !discovered.has(l.id) || (!before.has(l.id) && !heard(l.id));

  return {
    discovered, lit,
    /** The post the rider is at, or null. */
    get here() { return here; },
    /** The same, when its story waits because the rider does not see the sight. */
    get blind() { return blind; },
    update(dt, me) {
      const was = here;
      here = was && inZone(was, me, STAY) ? was : landmarks.find((l) => inZone(l, me)) ?? null;
      if (here !== was) { waited = 0; started = false; }
      blind = null;
      if (!here || started || !lit(here) || !free()) return;
      if (!sees(here)) {
        waited += dt;
        if (waited > BLIND) blind = here;
        return;
      }
      started = true;
      if (!discovered.has(here.id)) {
        discovered.add(here.id);
        try { storage?.setItem(STORAGE_KEY, JSON.stringify([...discovered])); } catch { /* private mode */ }
      }
      emit('landmark:near', { landmark: here, discovered: discovered.size, total: landmarks.length });
    },
  };
}
