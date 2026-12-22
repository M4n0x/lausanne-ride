// Headless mission loop: planner → rider → stepBike at 120 Hz. Node-safe (used by tools/robot.mjs and tests).
import { createBikeState, stepBike, placeBike, STEP } from '../physics/bike-physics.js';
import { createRider } from './rider.js';

/** Place the bike at (x, z) on the surface nearest yHint (deck height) or on the ground (yHint NaN). */
export function placeOn(state, world, heightfield, x, z, heading, yHint = NaN) {
  placeBike(state, world, x, z, heading);
  const yRef = Number.isFinite(yHint) ? yHint + 0.1 : heightfield.getHeight(x, z) + 0.1;
  const g = world.groundAt(x, z, yRef, {});
  state.y = g.y; state.surface = g.kind; state.onDeck = !!g.onDeck; state.groundId = g.id ?? null;
  return state;
}

/**
 * Run a planner to completion (or until maxSimTime / wallBudgetMs).
 * Returns { state, rider, simTime, wallMs, steps }.
 */
export function runMission({ world, heightfield, graph, planner, run, onProblem, maxSimTime = Infinity, wallBudgetMs = Infinity, start = null, maxHops = 6, routeBudget = 240 }) {
  const t0 = Date.now();
  const s0 = start ?? { x: graph.nodes[0].x, z: graph.nodes[0].z, heading: 0 };
  const state = createBikeState(s0, world);
  const host = { teleport: (x, z, h, y) => placeOn(state, world, heightfield, x, z, h, y) };
  const rider = createRider({
    world, heightfield, graph, host, onProblem, run,
    maxRouteTime: (r) => Math.min(routeBudget, 60 + r[r.length - 1].s / 1.2), maxSkips: maxHops,
  });
  if (planner.cover) rider.onCover = (p) => planner.cover(p);
  let steps = 0;
  const perRoute = [];
  for (;;) {
    if (state.time > maxSimTime || Date.now() - t0 > wallBudgetMs) break;
    const plan = planner.next(state);
    if (!plan) break;
    if (plan.teleport) host.teleport(plan.teleport.x, plan.teleport.z, plan.teleport.heading, plan.teleport.y);
    else if (steps === 0) {
      const a = plan.route[0], b = plan.route[Math.min(2, plan.route.length - 1)];
      host.teleport(a.x, a.z, Math.atan2(b.x - a.x, -(b.z - a.z)), a.y);
    }
    rider.start(plan.route, { id: plan.id, ...plan.meta });
    const tStart = state.time, dStart = rider.stats.distance;
    while (rider.status === 'riding') {
      const input = rider.update(state, STEP);
      if (rider.status !== 'riding') break;
      stepBike(state, input, STEP, world);
      rider.observe(state, STEP);
      steps++;
      if ((steps & 4095) === 0 && Date.now() - t0 > wallBudgetMs) break;
    }
    planner.result?.(plan, rider.status, state.time - tStart, state);
    perRoute.push({ id: plan.id, status: rider.status, reason: rider.failReason ?? null, time: +(state.time - tStart).toFixed(1), dist: +(rider.stats.distance - dStart).toFixed(1), meta: plan.meta });
    rider.failReason = null;
  }
  return { state, rider, perRoute, simTime: state.time, wallMs: Date.now() - t0, steps };
}
