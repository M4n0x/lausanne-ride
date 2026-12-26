// Which stations the rider has discovered: riding past is enough. The one the game starts at is known from the beginning.
// Sets `visited` on the docks. Pure: test/stations.test.js.
import { dockLayout } from './layout.js';

export const PASS = 25; // m from the row: the street next to it
const LEVEL = 6;        // m above or below: not from the bridge over it

/** known: ids from the last time; save(ids) after each new one. */
export function createStations(docks, { startId, known = [], save = () => {} } = {}) {
  const rows = docks.map((dock) => ({ dock, L: dockLayout(dock) }));
  for (const d of docks) d.visited = d.id === startId || known.includes(d.id);
  return {
    /** The rider is at me {x, y, z}. → the station just discovered | null */
    pass(me) {
      if (!me) return null;
      const now = rows.find(({ dock, L }) => !dock.visited && L.distance(me.x, me.z) < PASS && Math.abs(me.y - dock.y) < LEVEL)?.dock;
      if (!now) return null;
      now.visited = true;
      save(docks.filter((d) => d.visited).map((d) => d.id));
      return now;
    },
  };
}
