// The ride is remembered in this browser: where the rider was, and how Noélie has greeted them. Whoever comes back goes on there.
// Pure (no three / DOM): test/ride.test.js. forget.js forgets it for a new ride.
import { STORAGE_KEY as STORIES } from './landmarks/logic.js';

export const RIDE = 'ca-monte:ride';
const EVERY = 1; // s between two looks at the place…
const ROOM = 0.45; // m round a bike (bike-physics)
const FAR = 1;   // …which is written down when it is this far from the last one (m)

const read = (storage, key) => { try { return JSON.parse(storage?.getItem(key) ?? 'null'); } catch { return null; } };

/** keep: false = for tools that move the rider about: they do not start there and leave no trace. */
export function createRide({ storage = null, keep = true } = {}) {
  const old = read(storage, RIDE), stories = read(storage, STORIES);
  let at = old && ['x', 'y', 'z', 'heading'].every((k) => Number.isFinite(old[k])) ? { x: old.x, y: old.y, z: old.z, heading: old.heading } : null;
  let greeted = Array.isArray(old?.greeted) ? old.greeted : [], under = false, wait = 0;
  const write = () => { try { storage?.setItem(RIDE, JSON.stringify({ ...at, greeted })); } catch { /* private mode */ } };
  return {
    /** Somebody comes back to their ride: they had rung the bell, ridden, or (before places were remembered) found a story. */
    begun: !!old || (Array.isArray(stories) && stories.length > 0),
    /** Where they were: { x, y, z, heading } | null */
    at: keep ? at : null,
    /** The ids of her greetings so far, the latest last. */
    get greeted() { return greeted; },
    greet(id) { greeted = [...greeted.filter((g) => g !== id), id]; if (keep) write(); },
    rang() { under = true; },
    /** Every frame of the ride; me = state of the bike, held = it still waits for the bell. */
    update(dt, me, held = false) {
      if (!keep || held) return;
      under ||= Math.abs(me.speed) > 0.5;
      if (!under || (wait -= dt) > 0) return;
      wait = EVERY;
      const s = me.safe?.at(-1); // not in the water, not at its edge
      if (!s || (at && Math.hypot(s.x - at.x, s.z - at.z) < FAR)) return;
      at = { x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2), heading: +s.heading.toFixed(3) };
      write();
    },
  };
}

/** Can one still stand there? The city is built anew now and then. */
export function stands(collision, { x, y, z }) {
  const g = collision.groundAt(x, z, y + 0.05, {});
  if (g.kind === 'water' || Math.abs(g.y - y) >= 3 || collision.insideSolid(x, z, g.y + 0.5)) return false;
  const c = collision.collide(x, z, ROOM, g.y, {}); // beside a wall one is pushed off it; between two there must be room
  return !c.hit || (!collision.insideSolid(c.x, c.z, g.y) && !collision.collide(c.x, c.z, ROOM - 0.03, g.y, {}).hit);
}
