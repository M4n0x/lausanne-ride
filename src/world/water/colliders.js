// The quays' coping is ground: a deck along every quay wall, as wide as the drawn slab. The terrain's 2 m grid slopes from
// the promenade into the lake below it, so bikes sank to the knees and walkers to the thighs in the stone. Node-safe.
import { LIP, quayShape } from './quay-shape.js';

export async function registerColliders(world, { assets, heightfield }) {
  if (!heightfield) return { decks: 0 };
  let buffer;
  try {
    const meta = await assets.loadJSON('water/meta.json');
    buffer = await assets.loadBinary(`water/${meta.quays.file}`);
  } catch { return { decks: 0 }; }
  const lake = heightfield.lakeLevel;
  const { rec, n, topAt, inlandAt, faceAt, reachAt } = quayShape(buffer, { lake, heightfield });
  const first = world.decks.length, opts = { kind: 'quay', id: 'water:quays' };
  // middle of the slab at an end point of a segment, and its width there
  const across = (a, b) => {
    const [ix, iz] = inlandAt(a, b), out = faceAt(a, b), r = reachAt(a, b), m = (r - out) / 2;
    return { x: a * 0.05 + ix * m, z: b * 0.05 + iz * m, y: lake + topAt(a, b) + LIP, w: r + out };
  };
  const ends = new Map();
  for (let k = 0; k < n; k++) {
    const o = k * 5, a = across(rec[o], rec[o + 1]), b = across(rec[o + 2], rec[o + 3]);
    world.addDeck([a, b], (a.w + b.w) / 2, opts);
    // (a disc at each joint fills the outer side of the bend, see roads/colliders.js)
    ends.set(`${rec[o]},${rec[o + 1]}`, a); ends.set(`${rec[o + 2]},${rec[o + 3]}`, b);
  }
  for (const p of ends.values()) world.addDeck([p, p], p.w, opts);
  return { decks: world.decks.length - first };
}
