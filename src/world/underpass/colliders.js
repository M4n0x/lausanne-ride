// The arch of the Avenue d'Ouchy: a floor to ride on from wall to wall, its walls, the deck over it (w19). Node-safe. Owner: underpass.
import { at, floor, ceiling, west, east, north, covers, WEST, EAST, LANE, SOUTH, SHELTER, WALK, walkY, DECK_TO, FACE, WING, SOUTH_EAST } from './plan.js';

const LANES = 16;           // strips of floor side by side
const ROWS = [-3, 0, 4, 8, 12, 16, 20, 24, 28, 31.5, 34, 37, 40, 43];

export async function registerColliders(world) {
  if (!world.addTunnel || !(world.hf?.x0 < -110)) return { underpass: 0 };
  const id = 'underpass:street', point = (a, i) => { const [x, z] = at(a, i); return { x, z, y: floor(a, i), top: ceiling(a, i) }; };
  // each strip keeps its share of the width between the walls; past the corner of the lane the floor of the lane goes on by itself
  const right = (i) => (i < 31.5 ? east(i) : 34.3), widest = Math.max(...ROWS.map((i) => right(i) - west(i)));
  for (let k = 0; k < LANES; k++) {
    const f = (k + 0.5) / LANES;
    world.addTunnel(ROWS.map((i) => point(west(i) + (right(i) - west(i)) * f, i)), widest / LANES + 0.25, { id, walls: false });
  }
  for (let k = 0; k < 6; k++) {
    const d = 0.7 + k * 1.3;
    const P = [32, 37, 42, 47, 51.5].map((a) => [a, 31.5 + (a - 34.3) * 0.514 + d]).filter(([a, i]) => covers(a, i));
    if (P.length > 1) world.addTunnel(P.map(([a, i]) => point(a, i)), 1.55, { id, walls: false });
  }
  const wall = (P, yMin, yMax, kind = 'wall') => {
    for (let k = 0; k + 1 < P.length; k++) world.addWall(...at(...P[k]), ...at(...P[k + 1]), { yMin, yMax, kind, id: 'underpass:wall' });
  };
  wall(WEST, 439, 446.4); wall([...EAST, LANE[1]], 439, 446.4);
  wall([[41.1, FACE], [41.1, 0], [42.8, 0], [42.8, FACE]], 439, 447.2);                                     // the pillar
  wall([WING.from, WING.to], 439, WING.y);
  wall([[17.7, FACE], [17.7, 0.9]], 439, 447.2); wall([[17.35, 1.6], [17.35, FACE], [17.7, FACE]], 439, 447.2);
  const e = (i, d) => east(i) - d, { from, to, deep } = SHELTER;                                            // glass and bench of the shelter
  wall([[e(from, deep), from], [e(from, 0), from]], 439, 443.1); wall([[e(from, 0.55), from], [e(to, 0.55), to]], 439, 441.3);
  wall([[SOUTH.from, 0], [SOUTH.to, 0], ...SOUTH_EAST.slice(1).map(([a, o]) => [a, o + 0.2])], 446, 448.3); wall([[9.2, north(9.2) - 0.15], [DECK_TO, north(DECK_TO) - 0.15]], 446.3, 449.4);    // both railings
  const run = (P, w) => world.addDeck(P.map(([a, i, y]) => { const [x, z] = at(a, i); return { x, z, y }; }), w, { id: 'underpass:deck', kind: 'deck', walls: false });
  run([[16, 4.4, 446.52], [42.8, 4.4, 446.52]], 8.4);
  run([[9.4, north(9.4) - WALK / 2, walkY(9.4)], [DECK_TO, north(DECK_TO) - WALK / 2, walkY(DECK_TO)]], WALK);
  return { underpass: LANES };
}
