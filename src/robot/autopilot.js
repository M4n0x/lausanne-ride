// In-game robot cyclist (?robot=<seed>). Owner: robot agent.
// Contract: createAutopilot(ctx, player, { seed }) -> { update(dt) } — drives player.inputOverride.
//
// Same route graph, pure-pursuit controller and problem detector as the headless runner
// (tools/robot.mjs): seeded random rides to random targets (streets, squares, short off-road cuts),
// starting from wherever the player is. Problems go to window.__game.robot:
//   { seed, stuck: [problem records], distance (m), time (s riding), routes, status, route, counts, summary() }
// A human can watch it ride; tools read the results (tools/robot-browser.mjs).
import { buildGraph } from './graph.js';
import { createExplorerPlanner } from './planners.js';
import { createRider } from './rider.js';
import { createRng } from './rng.js';
import { clusterProblems } from './problems.js';

export async function createAutopilot(ctx, player, { seed = 1, rideTime = 300 } = {}) {
  const world = ctx.collision, heightfield = ctx.heightfield;
  const roads = ctx.roads ?? (await ctx.assets.loadJSON('roads/roads.json'));
  const t0 = performance.now();
  const graph = buildGraph(roads, { heightfield, world, bounds: ctx.config?.bounds });
  const graphMs = Math.round(performance.now() - t0);
  const rng = createRng(seed);
  const planner = createExplorerPlanner(graph, { world, heightfield, rng, rides: Infinity, rideTime, startHere: true });
  const G = {};

  const out = {
    seed, stuck: [], distance: 0, time: 0, routes: 0, hops: 0, status: 'starting', route: null, graphMs,
    counts: {},
    summary() {
      return { seed, distance: Math.round(out.distance), time: Math.round(out.time), routes: out.routes, hops: out.hops, problems: out.stuck.length, counts: out.counts, clusters: clusterProblems(out.stuck).length };
    },
    clusters: () => clusterProblems(out.stuck),
  };
  if (typeof window !== 'undefined' && window.__game) window.__game.robot = out;

  const state = player.state;
  const host = {
    teleport(x, z, heading, yHint) {
      player.teleport(x, z, heading);
      const yRef = Number.isFinite(yHint) ? yHint + 0.1 : heightfield.getHeight(x, z) + 0.1;
      const g = world.groundAt(x, z, yRef, G);
      state.y = g.y; state.surface = g.kind; state.onDeck = !!g.onDeck; state.groundId = g.id ?? null;
      out.hops++;
    },
  };
  const rider = createRider({
    world, heightfield, graph, host, run: 'browser',
    maxRouteTime: (r) => 60 + r[r.length - 1].s / 1.2,
    onProblem(p) {
      out.stuck.push(p);
      out.counts[p.cat] = (out.counts[p.cat] || 0) + 1;
      console.info(`[robot] ${p.cat} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)} (${p.way?.name ?? p.way?.kind ?? 'off-road'}) — ${p.blocker?.type} ${p.blocker?.kind ?? ''} ${p.blocker?.id ?? ''} → ${p.owner}`);
    },
  });

  let lastT = state.time;
  const idle = { throttle: 0, steer: 0, brake: true, boost: false };
  player.inputOverride = idle;

  function nextRoute() {
    const plan = planner.next(state);
    if (!plan) { out.status = 'finished'; return false; }
    if (plan.teleport) host.teleport(plan.teleport.x, plan.teleport.z, plan.teleport.heading, plan.teleport.y);
    rider.start(plan.route, { id: plan.id, ...plan.meta });
    out.routes++;
    out.route = { id: plan.id, kind: plan.meta?.kind, length: Math.round(plan.route[plan.route.length - 1].s) };
    out.status = 'riding';
    return true;
  }

  return {
    rider, graph,
    update() {
      if (ctx.state !== 'ride') return;
      // physics time actually advanced since the last frame (player.update steps at 120 Hz after us)
      const dt = state.time - lastT;
      lastT = state.time;
      if (dt > 0) rider.observe(state, dt);
      if (rider.status !== 'riding' && !nextRoute()) { player.inputOverride = idle; return; }
      player.inputOverride = rider.update(state, Math.max(dt, 0));
      out.distance = rider.stats.distance;
      out.time = rider.stats.time;
    },
    dispose() { player.inputOverride = null; },
  };
}
