// Test helper: the robot of the game (src/robot) rides a route in the whole physics of the game.
import { createBikeState, stepBike, STEP } from '../src/physics/bike-physics.js';
import { createFollower } from '../src/robot/controller.js';
import { densify } from '../src/robot/graph.js';

/** → ride(P): along P [[x, z, y] …], at walking pace; → { ok, st, why: where it ended }, in the axes of the frame fr. */
export const rider = (world, fr) => (P) => {
  const route = densify(P.map(([x, z, y]) => ({ x, z, y, way: -1 })), 0.5), f = createFollower(route, { vMax: 3, lookBase: 1.3 }), end = P.at(-1), k = P.findIndex((p) => Math.hypot(p[0] - P[0][0], p[1] - P[0][1]) > 0.5);
  const st = createBikeState({ x: P[0][0], z: P[0][1], heading: Math.atan2(P[k][0] - P[0][0], -(P[k][1] - P[0][1])) }, world); st.y = P[0][2]; let hit = '';
  for (let t = 0; t < 30 + route.at(-1).s / 0.9; t += STEP) {
    if (Math.hypot(st.x - end[0], st.z - end[1]) < 0.8) return { ok: Math.abs(st.y - end[2]) < 0.3, st, why: `at height ${st.y.toFixed(2)} for ${end[2].toFixed(2)}` };
    stepBike(st, f.done ? { throttle: 0.4 } : f.update(st, STEP), STEP, world); if (st.lastHit?.id) hit = st.lastHit.id;
  }
  const [u, v] = fr.toLocal(st.x, st.z); return { ok: false, st, why: `stopped at u ${u.toFixed(1)}, v ${v.toFixed(1)}, y ${st.y.toFixed(1)} (${hit})` };
};
