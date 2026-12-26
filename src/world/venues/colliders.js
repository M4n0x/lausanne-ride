// Tables, planters, hedges and posts of the known cafés and bars. Node-safe. The terraces are laid out clear of the lanes
// by pipeline/signs/venues.mjs; the check here only keeps later road changes from closing a way.
import { parseVenues, VENUES_FILE, SEAT_R, THING_SIZE, place } from './format.js';
import { inVault } from '../roads/vault.js';
import { centrelines } from '../props/colliders.js';

export async function registerColliders(world, { assets, heightfield }) {
  const counts = { tables: 0, posts: 0, hedges: 0 };
  let v, roads = null;
  try { v = parseVenues(await assets.loadJSON(VENUES_FILE)); } catch { return counts; }
  try { roads = await assets.loadJSON('roads/roads.json'); } catch { /* full radii */ }
  const clear = centrelines(roads);
  const post = (x, z, r, h, key, at) => {
    const own = inVault(x, z);                        // under the bridge: the street passes 9 m over it
    if (!own && clear(x, z) < r + 1.0) return;
    const y = at ?? heightfield.getHeight(x, z);
    world.addCircle(x, z, r, { yMin: y - 0.5, yMax: y + h, kind: 'prop', id: 'venue', own });
    counts[key]++;
  };
  for (const s of v.seats) post(s.x, s.z, SEAT_R[s.kind], 1.0, 'tables', s.y);
  for (const p of [...v.planters, ...v.palms]) post(p.x, p.z, 0.42, 1.2, 'posts');
  for (const t of v.things) {
    const [a, b, h] = THING_SIZE[t.kind], P = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, f]) => place(t, u, f)), own = inVault(t.x, t.z);
    P.forEach((p, i) => world.addWall(...p, ...P[(i + 1) % 4], { yMin: t.y - 0.5, yMax: t.y + h, kind: 'prop', id: 'venue', own }));
    counts.posts++;
  }
  for (const b of v.bars) for (const u of [-0.35, 0, 0.35]) post(...place(b, u * b.w, 0), 0.45, 1.2, 'posts');
  for (const t of v.tents) for (const u of [-1, 1]) for (const f of [-1, 1]) post(...place(t, (u * t.w) / 2, (f * t.d) / 2), 0.08, 2.4, 'posts', t.y);
  for (const [x, z] of v.posts ?? []) post(x, z, 0.08, 3.4, 'posts');
  for (const s of v.sails) post(s.x, s.z, 0.1, 3, 'posts');
  for (const [x0, z0, x1, z1] of v.hedges) {
    const ya = heightfield.getHeight(x0, z0), yb = heightfield.getHeight(x1, z1);
    world.addWall(x0, z0, x1, z1, { yMin: Math.min(ya, yb) - 0.5, yMax: Math.max(ya, yb) + 1.1, kind: 'wall', id: 'venue-hedge' });
    counts.hedges++;
  }
  return counts;
}
