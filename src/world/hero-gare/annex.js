// The building between the avenue and platform 1, west of the passenger building (w30): two floors under a tall tiled roof with seventeen dormers, a square tower over the platform, a round turret with a
// spire at the square, a low wing along the bend of the avenue. Node-safe.
//   annex-plan.js   every place and height
//   annex-kit.js    skin of eaves and roofs, windows, hood mouldings, keystones, turned pieces
//   annex-roof.js   eaves, roof, dormers · annex-walls.js the four fronts · annex-tower.js tower and turret · annex-wing.js the low wing, the strip with the pipes
import { lowRoof, highRoof, dormerTasks } from './annex-roof.js';
import { northFront, southFront, westFront, eastFront } from './annex-walls.js';
import { tower, turretWalls, turretRoof } from './annex-tower.js';
import { wingStreet, wingFoot, wingRoof, wingSouth } from './annex-wing.js';

/** Build steps, in any order (the caller may spread them over frames). env: { ground(u, v) → height of the terrain }. lod: 'near' | 'far' (flat walls, panes on them, dormers of a few faces). */
export function annexTasks(B, D, env, lod = 'near') {
  const ctx = { B, D, env, near: lod === 'near' };
  return [lowRoof, highRoof, ...dormerTasks(ctx), northFront, southFront, westFront, eastFront, tower, turretWalls, turretRoof, wingStreet, wingFoot, wingRoof, wingSouth].map((f) => () => f(ctx));
}
