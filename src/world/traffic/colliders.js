// Traffic colliders: one box per parked car, one outline per few parked motorbikes, one circle per trolleybus pole (moving cars: sim.js bodies()). Owner: traffic agent.
// Node-safe: no three.js, no DOM. In the browser the data is fetched after `__game.ready` (new downloads
// load after ready); the headless robot (Node) awaits it so it rides with the cars in place.
import { PARKED_FILE, TYPES, parseParked, dressParked, footprintRing } from './format.js';
import { MOTOS_FILE, parseMotos, addMotoColliders } from './motos.js';
import { WIRES_FILE, parseWires, addPoleColliders } from './wires.js';

const IS_NODE = typeof window === 'undefined';

export function addParkedColliders(world, cars, heightfield) {
  let n = 0;
  for (const c of cars) {
    const T = TYPES[c.type] ?? TYPES[0];
    const y = heightfield ? heightfield.getHeight(c.x, c.z) : 0;
    // body from the sills up: a bike can't pass under; the box is the body without mirrors
    world.addPolygon(footprintRing(c.x, c.z, c.heading, c.type, -0.03), { yMin: y + 0.18, yMax: y + T.H, kind: 'prop', id: 'car' });
    n++;
  }
  return n;
}

export async function registerColliders(world, { assets, heightfield }) {
  const load = async () => {
    const out = { parked: 0, poles: 0 };
    try {
      out.parked = addParkedColliders(world, dressParked(parseParked(await assets.loadJSON(PARKED_FILE))), heightfield);
    } catch { /* no data */ }
    try {
      out.poles = addPoleColliders(world, parseWires(await assets.loadJSON(WIRES_FILE)).poles);
    } catch { /* no data */ }
    try {
      out.motos = addMotoColliders(world, parseMotos(await assets.loadJSON(MOTOS_FILE)), heightfield);
    } catch { /* no data */ }
    return out;
  };
  if (IS_NODE) return await load();
  // browser: don't add to the boot download — wait for ready, then add the boxes (the world is live)
  (async () => {
    while (!window.__game?.ready) await new Promise((r) => setTimeout(r, 400));
    await load();
  })();
  return { parked: 'deferred' };
}
