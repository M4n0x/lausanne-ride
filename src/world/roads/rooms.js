// Where people sit under a bridge: the vault of the Pont Bessières and the bar in the arches of the Grand-Pont. The street passes over them and the
// heightfield is not their floor, so terraces (pipeline/signs/venues.mjs) and what one cannot ride through (venues/colliders.js) ask here. Node-safe.
import { frame, floor, inVault } from './vault.js';
import { roomAt } from './grandpont.js';

/** Is (x, z) in one of them, at least r from its walls? */
export const inRoom = (x, z, r = 0) => inVault(x, z, r) || !!roomAt(x, z, r);
/** Height of its floor there; (x, z) is in a room */
export const roomFloor = (x, z) => (inVault(x, z) ? floor(frame(x, z)[1]) : roomAt(x, z).floor);
