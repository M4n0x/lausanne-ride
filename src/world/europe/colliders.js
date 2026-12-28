// What stands in the way on the Place de l'Europe (w19). Node-safe: no three.js, no DOM. Owner: europe.
import { tubeColliders, stairColliders } from './passerelle.js';
import { terminusSolids } from './terminus.js';
import { squareSolids } from './square.js';

export async function registerColliders(world, { heightfield: hf }) {
  const ground = (x, z) => hf.getHeight(x, z), tubes = tubeColliders(ground), feet = stairColliders(ground);
  for (const c of tubes) world.addCircle(c.x, c.z, c.r, { yMin: c.y0, yMax: c.y1, kind: 'wall', id: c.id });
  for (const f of feet) world.addPolygon(f.ring, { yMin: f.y0, yMax: f.y1, kind: 'wall', id: 'europe:stair' });
  const { decks, polygons, circles } = terminusSolids(ground);
  for (const d of decks) world.addDeck(d.points, d.width, { kind: 'deck', id: 'europe:platform' });
  for (const p of polygons) world.addPolygon(p.ring, { yMin: p.y0, yMax: p.y1, kind: p.kind, id: p.id });
  for (const c of circles) world.addCircle(c.x, c.z, c.r, { yMin: c.y0, yMax: c.y1, kind: 'prop', id: c.id });
  const Q = squareSolids(ground);
  for (const w of Q.walls) world.addWall(...w.a, ...w.b, { yMin: w.y0, yMax: w.y1, kind: 'railing', id: 'europe:fence' });
  for (const c of Q.circles) world.addCircle(...c.at, c.r, { yMin: c.y0, yMax: c.y0 + c.h, kind: 'prop', id: 'europe:square' });
  return { square: Q.walls.length + Q.circles.length, platforms: decks.length, solids: polygons.length + circles.length, tubes: tubes.length, stair: feet.length };
}
