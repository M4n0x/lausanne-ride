// Gare de Lausanne, the passenger building (Taillens & Dubois with Monod & Laverrière, 1911–1916) in the frame of the station (gare.json). Node-safe. Rebuilt in w29:
//   station-plan.js  every place and height, after the laser of 2025 and street photos of 2011 to 2022
//   fronts.js        walls: the hall with its ten leaded windows, carved fields and clock over three arches, the three pavilions, the wings, round bays, porches
//   south.js, south-plan.js  the front towards platform 1
//   roofs.js         eaves with their painted soffits, tiled roofs that curve up from the gutter, glass saddles, dormers
//   marquee.js       the roofs of iron and glass before the building
//   hall.js, hall-c.js, hall-w.js  the great hall, the hall of the eastern pavilion and the passage in the west inside, near only (hall-plan.js, hall-light.js, hall-pictures.js)
//   annex.js, annex-*.js  the building between the avenue and platform 1, west of it, with its tower, its turret and its low wing
// Here: the order of the build steps, the ways in.
// lod: 'near' (everything) | 'far' (flat walls with the windows as panes on them, no ornament, lamps or bars).
import { WALLS, G0 } from './station-plan.js';
import { frontTasks, PATHS } from './fronts.js';
import { southTasks } from './south.js';
import { roofTasks } from './roofs.js';
import { marqueeTasks } from './marquee.js';
import { hallTasks, HALL_CEILINGS } from './hall.js';
import { HALL_C_CEILINGS } from './hall-c.js';
import { hallWTasks, HALL_W_CEILINGS } from './hall-w.js';
import { mouths, THINGS } from './hall-plan.js';

/** Build steps, to be run in order (the caller may spread them over frames). env: { ground(u, v) → height of the terrain, south(u) → top of platform 1 }.
 *  They leave { G, ceilings, hallSigns, west: what stands on the floor of the passage in the west } in out. */
export function stationTasks(B, D, env, lod = 'near', out = {}) {
  const ctx = { B, D, env, near: lod === 'near', G: G0, mouths: mouths(D) };
  out.G = G0; out.west = THINGS.west;
  return [...frontTasks(ctx), ...southTasks(ctx), ...roofTasks(ctx, PATHS), ...marqueeTasks(ctx, out), () => { out.hallSigns = ctx.hallSigns; out.ceilings = [...HALL_CEILINGS, ...HALL_C_CEILINGS, ...HALL_W_CEILINGS, ...(out.ceilings ?? [])]; }, ...hallTasks(ctx), ...hallWTasks(ctx)];
}
