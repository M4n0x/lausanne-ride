// The terrace on the avenue before the building west of the passenger building (annex-plan.js): level with the square, one row of parked cars wide. A wall of rough squared stones under a smooth dark parapet
// with an iron fence holds it over the pavement, which climbs beside it to the square; past its end a low edge in two steps goes on beside the turret. Places: s along the front of the building from its
// western corner, e out from its gutter to the avenue, metres above sea level. Laser survey of 2025; stones, mouldings and iron: street photos of 2016. The ground steps with it: pipeline/walls/yards.json
// (gare-terrasse-ouest). Node-safe.
import { N } from './annex-plan.js';

/** The wall from the low wing to beside the turret: rough stones up to a roll, a slab that stands out, the parapet [inner face, outer face, top]; courses: heights of their joints from the top down. */
export const TERRACE = { from: 0.62, to: 23.2, face: 2.95, roll: [447.15, 447.27, 3.0], slab: [447.3, 447.55, 2.98, 447.6], parapet: [2.2, 2.72, 447.9], floor: 447.4, courses: [447.13, 446.7, 446.24, 445.77, 445.31, 444.85, 444.39, 443.93] };
/** The fence: middle of its posts, where it stands, its two rails (top), bars; a post: half its width along and across, top. */
export const FENCE = { posts: [23.1, 19.25, 15.45, 11.65, 7.8, 3.95], e: 2.45, rail: 449.7, low: 448.08, bar: 0.02, step: 0.2, post: [0.11, 0.09, 450] };
/** The low edge from the end of the wall to where the pavement has come up to it: a ledge before a second step. */
export const EDGE = { to: 29.4, ledge: [2.95, 447.2], step: [2.55, 447.41] };

const box = (id, s0, s1, e0, e1, y0, y1) => ({ id, row: 'annex', ring: [N(s0, e0), N(s1, e0), N(s1, e1), N(s0, e1)], y0, y1 });
/** What of it stands in the way. */
export const TERRACE_SOLIDS = [box('annex-terrace', TERRACE.from, TERRACE.to, TERRACE.parapet[0], TERRACE.slab[2], 444, FENCE.rail), box('annex-edge', TERRACE.to, EDGE.to, EDGE.step[0] - 0.3, EDGE.ledge[0], 446.2, EDGE.step[1])];
