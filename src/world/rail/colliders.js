// Rail colliders (Node-safe: no three.js, no DOM). Owner: rail agent.
//
// The track field is fenced: public/data/rail/colliders.json holds wall segments along the outline of the
// union of all track beds (3.3 m either side of every track axis) and the platforms, each with the vertical
// extent [bed - 1.0, bed + 2.6] of the nearest track. Road bridges over the railway (rider ≥ 5 m above the
// rails) and underpasses below rail bridges (rider ≥ 5 m below) are outside that extent, so they stay open.
// Trains therefore never need colliders: the bike cannot reach the tracks.
export const COLLIDERS_FILE = 'rail/colliders.json';

export async function registerColliders(world, { assets }) {
  let doc;
  try { doc = await assets.loadJSON(COLLIDERS_FILE); } catch { return { fences: 0 }; }
  let n = 0;
  for (const [x0, z0, x1, z1, yMin, yMax] of doc.fences || []) {
    world.addWall(x0, z0, x1, z1, { yMin, yMax, kind: 'wall', id: 'rail-fence' });
    n++;
  }
  return { fences: n };
}
