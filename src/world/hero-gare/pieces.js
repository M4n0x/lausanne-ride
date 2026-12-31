// The houses and structures of the station group that are built in steps, as one list: the layer (index.js) and what checks it against the surveyed houses (tools/leftovers.mjs, tools/drawn-roofs.mjs)
// build the same. Node-safe.
import { stationTasks } from './station.js';
import { annexTasks } from './annex.js';
import { terraceTasks } from './terrace.js';
import { turntableTasks } from './turntable.js';

/** Build steps of the passenger building, the building west of it and its terrace, the old turntable with what stands beside it. out: what stationTasks hands back (ceilings, places of the signs). */
export const pieceTasks = (B, D, env, lod, out = {}) => [...stationTasks(B, D, env, lod, out), ...annexTasks(B, D, env, lod), ...terraceTasks(B, D, env, lod), ...turntableTasks(B, D, env, lod)];
