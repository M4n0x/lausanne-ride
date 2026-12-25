// The Place de la Riponne: the deck, the stage, the raised part, the paling and the lamps are solid (w19). Node-safe. Owner: riponne.
import { solids, RUNS, PALING_H, LAMPS, FREE_LAMPS, STAGE } from './plan.js';

export async function registerColliders(world, { heightfield: hf }) {
  for (const ring of solids()) world.addPolygon(ring.flat(), { yMin: 499, yMax: STAGE.top + 0.6, kind: 'prop', id: 'riponne' });
  for (const [a, b] of RUNS) { const y = [hf.getHeight(...a), hf.getHeight(...b)]; world.addWall(...a, ...b, { yMin: Math.min(...y) - 0.5, yMax: Math.max(...y) + PALING_H, kind: 'railing', id: 'riponne:paling' }); }
  for (const [x, z] of LAMPS.slice(0, FREE_LAMPS)) { const y = hf.getHeight(x, z); world.addCircle(x, z, 0.12, { yMin: y - 0.5, yMax: y + 5, kind: 'prop', id: 'riponne:lamp' }); }
  return { riponne: solids().length + RUNS.length + FREE_LAMPS };
}
