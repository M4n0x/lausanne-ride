// What stands in the way along the Rue du Simplon: fences and containers (w19). The walls and the subways have their own. Node-safe. Owner: simplon.
import { FENCES, BOXES, KIOSK, QUAY, corners } from './plan.js';

export async function registerColliders(world, { heightfield }) {
  const y = (x, z) => heightfield?.getHeight(x, z) ?? 438;
  let n = 0;
  const run = (P, h, id, shut) => { for (let k = 0; k + 1 < P.length + (shut ? 1 : 0); k++) { const a = P[k], b = P[(k + 1) % P.length], g = [y(...a), y(...b)]; world.addWall(...a, ...b, { yMin: Math.min(...g) - 0.5, yMax: Math.max(...g) + h, kind: 'fence', id }); n++; } };
  for (const f of FENCES) run(f.P, 2, `simplon:${f.id}`);
  run(QUAY, 1.1, 'simplon:quay');
  for (const b of [...BOXES, KIOSK]) run(corners(b), b.h, `simplon:${b.k ?? 'kiosk'}`, true);
  return { simplon: n };
}
