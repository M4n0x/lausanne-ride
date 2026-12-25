// Place Chauderon: posts and tables (w19). Node-safe.
import { posts, TABLES, YARD } from './layout.js';

export async function registerColliders(world) {
  for (const [x, z, y] of posts()) world.addCircle(x, z, 0.12, { yMin: YARD - 0.5, yMax: y, kind: 'prop', id: 'chauderon:post' });
  for (const [x, z] of TABLES) world.addCircle(x, z, 0.8, { yMin: YARD - 0.5, yMax: YARD + 0.9, kind: 'prop', id: 'chauderon:table' });
}
