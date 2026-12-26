#!/usr/bin/env node
// Robot cyclist: rides the whole city headless (real heightfield + every collider layer, real bike
// physics at 120 Hz) and reports where a rider gets stuck.
//
//   node tools/robot.mjs [--quick] [--only roads|docks|explore] [--seed N] [--rides N] [--ride-time S] [--out reports/robot]
//                        [--exclude file.json …] [--no-default-exclude] [--max-hops 6] [--target-budget 240] [--attempts 2]
//
//   Exclude lists ({ ways: [{ id, why }], places: [{ at, way, why }] }) remove ways from the graph (indoor / underground ways nobody can
//   ride) and name the places where something real stands across a way that is ridden otherwise (counted as known); reports/buildings-fix/exclude-ways.json is read by default when it exists.
//   A route gives up after --max-hops hops past blockers or --target-budget s (sim); a failed coverage target
//   is retried once from its start (--attempts), and the next route always teleports out of the failure spot.
//
//   roads    coverage: every way at least once, both directions (--quick: one direction)
//   explore  N seeded random rides (default 24 × 240 s sim) incl. off-road cuts and square crossings
//   docks    from each dock's spawn pose to its 3 nearest docks (--quick: 1)
//
// Writes <out>/stuck.json (machine-readable clusters with owners) and <out>/README.md, prints one
// summary line, exits 0. Shared modules: src/robot/*.js (same controller/detector as ?robot=<seed>).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../src/robot/load-world.js';
import { buildGraph } from '../src/robot/graph.js';
import { createCoveragePlanner, createExplorerPlanner, createDocksPlanner } from '../src/robot/planners.js';
import { runMission } from '../src/robot/mission.js';
import { clusterProblems, markKnown, tally, CATEGORIES, OWNERS } from '../src/robot/problems.js';
import { createRng } from '../src/robot/rng.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const has = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 || args[i + 1] === undefined ? d : args[i + 1]; };
const QUICK = has('quick');
const ONLY = opt('only', null);
const SEED = Number(opt('seed', 1)) || 1;
const RIDES = Number(opt('rides', QUICK ? 4 : 24));
const RIDE_TIME = Number(opt('ride-time', QUICK ? 120 : 240));
const OUT = path.resolve(ROOT, opt('out', 'reports/robot'));
const QUIET = has('quiet');
const log = (...a) => { if (!QUIET) console.error(...a); };
const want = (r) => !ONLY || ONLY.split(',').includes(r);
const MAX_HOPS = Number(opt('max-hops', 6));
const TARGET_BUDGET = Number(opt('target-budget', 240));
const ATTEMPTS = Number(opt('attempts', 2));
const DEFAULT_EXCLUDE = 'reports/buildings-fix/exclude-ways.json';
const excludeFiles = args.flatMap((a, i) => (a === '--exclude' && args[i + 1] ? [args[i + 1]] : []));
if (!has('no-default-exclude') && fs.existsSync(path.join(ROOT, DEFAULT_EXCLUDE)) && !excludeFiles.includes(DEFAULT_EXCLUDE)) excludeFiles.unshift(DEFAULT_EXCLUDE);
const excludeWays = new Map(), knownPlaces = [];
for (const f of excludeFiles) {
  try {
    const j = JSON.parse(fs.readFileSync(path.resolve(ROOT, f), 'utf8'));
    for (const w of j.ways || []) excludeWays.set(Number(w.id), { id: Number(w.id), why: w.why ?? null, file: f });
    knownPlaces.push(...(j.places || []));
  } catch (err) { console.error(`[robot] exclude list ${f}: ${err.message}`); }
}

const T0 = Date.now();
const W = await loadWorld();
const { world, heightfield, roads, docks } = W;
const tWorld = Date.now() - T0;
const graph = buildGraph(roads, { heightfield, world, bounds: W.config.bounds, excludeWays: excludeWays.keys() });
const tGraph = Date.now() - T0 - tWorld;
log(`[robot] world ${tWorld} ms ${JSON.stringify(world.stats())}; graph ${tGraph} ms: ${graph.nodes.length} nodes, ${graph.ways.length} way pieces (${(graph.totalLength / 1000).toFixed(1)} km), ${graph.areas.length} squares, ${graph.links} links, ${graph.comps} components; excluded ${graph.skipped.excluded} ways (${excludeWays.size} listed in ${excludeFiles.join(', ') || 'no file'})`);

const problems = [];
const onProblem = (p) => problems.push(p);
const runs = {};
const spawnDock = docks?.docks?.find((d) => d.id === docks.spawnId) ?? docks?.docks?.[0];
const spawn = spawnDock ? { x: spawnDock.spawn?.x ?? spawnDock.x, z: spawnDock.spawn?.z ?? spawnDock.z, heading: spawnDock.spawn?.heading ?? 0 } : null;

// ------------------------------------------------------------------ a. coverage
let coverage = null;
if (want('roads')) {
  const planner = createCoveragePlanner(graph, { world, bothDirs: !QUICK, maxAttempts: ATTEMPTS, targetBudget: TARGET_BUDGET });
  const r = runMission({ world, heightfield, graph, planner, run: 'roads', onProblem, start: spawn, wallBudgetMs: 200000, maxHops: MAX_HOPS, routeBudget: TARGET_BUDGET });
  coverage = planner.coverage();
  coverage.squaresVisited = planner.areaVisited.size;
  runs.roads = summarizeRun(r, { tasks: planner.total, tasksLeft: planner.remaining(), teleports: planner.teleports, escapes: planner.escapes, retries: planner.retries, gaveUp: planner.gaveUp.length, gaveUpTargets: planner.gaveUp, coverage });
  log(`[robot] roads: ${fmtRun(runs.roads)} | ways ${coverage.pct.toFixed(1)} % (both dirs ${coverage.pctBoth.toFixed(1)} %)`);
}

// ------------------------------------------------------------------ b. explorer
if (want('explore')) {
  const rng = createRng(SEED);
  const planner = createExplorerPlanner(graph, { world, heightfield, rng, rides: RIDES, rideTime: RIDE_TIME });
  const r = runMission({ world, heightfield, graph, planner, run: 'explore', onProblem, start: spawn, wallBudgetMs: 60000, maxHops: MAX_HOPS, routeBudget: TARGET_BUDGET });
  runs.explore = summarizeRun(r, { rides: RIDES, rideTime: RIDE_TIME, seed: SEED, legs: planner.legs });
  log(`[robot] explore: ${fmtRun(runs.explore)} legs ${JSON.stringify(planner.legs)}`);
}

// ------------------------------------------------------------------ c. docks
let dockResults = null;
if (want('docks') && docks?.docks?.length > 1) {
  const planner = createDocksPlanner(graph, docks.docks, { world, heightfield, nearest: QUICK ? 1 : 3 });
  const r = runMission({ world, heightfield, graph, planner, run: 'docks', onProblem, start: spawn, wallBudgetMs: 60000, maxHops: MAX_HOPS, routeBudget: 360 });
  dockResults = [...planner.results, ...r.perRoute.map((p) => ({ from: p.meta.from, to: p.meta.to, status: p.status === 'done' ? 'arrived' : `failed:${p.reason}`, time: p.time, dist: p.dist, length: Math.round(p.meta.length) }))];
  const ok = dockResults.filter((d) => d.status === 'arrived').length;
  runs.docks = summarizeRun(r, { pairs: planner.pairs.length, arrived: ok });
  log(`[robot] docks: ${fmtRun(runs.docks)} arrived ${ok}/${planner.pairs.length}`);
}

// ------------------------------------------------------------------ cluster + report
const clusters = markKnown(clusterProblems(problems, 6), knownPlaces);
const known = clusters.filter((c) => c.known);
const actionable = clusters.filter((c) => c.actionable);
const counts = tally(actionable);
const countsAll = tally(clusters);
const km = Object.values(runs).reduce((s, r) => s + r.km, 0);
const wallMs = Date.now() - T0;

const report = {
  version: 1,
  generated: new Date().toISOString(),
  command: `node tools/robot.mjs ${args.join(' ')}`.trim(),
  seed: SEED, quick: QUICK, only: ONLY,
  wallMs, worldMs: tWorld, graphMs: tGraph,
  world: world.stats(), colliders: W.colliders,
  graph: { nodes: graph.nodes.length, wayPieces: graph.ways.length, km: +(graph.totalLength / 1000).toFixed(2), squares: graph.areas.length, links: graph.links, components: graph.comps, skipped: graph.skipped },
  exclude: { files: excludeFiles, listed: excludeWays.size, excluded: graph.skipped.excluded, notInRoads: [...excludeWays.keys()].filter((id) => !graph.excludedIds.includes(id)), ways: [...excludeWays.values()] },
  limits: { maxHops: MAX_HOPS, targetBudget: TARGET_BUDGET, attempts: ATTEMPTS },
  runs, coverage, docks: dockResults,
  problems: problems.length,
  counts: { actionable: actionable.length, known: known.length, clusters: clusters.length, byCategory: counts.byCat, byOwner: counts.byOwner, allByCategory: countsAll.byCat, allByOwner: countsAll.byOwner },
  legend: {
    categories: {
      stuck: 'under 0.5 m/s for > 3 s with throttle on and nothing found blocking the route',
      'wall-on-way': 'a collider (building / wall / railing / prop / tree / dock post) across the way corridor',
      ledge: `ground step > STEP_UP (0.6 m) along the way, or a drop > 1 m (blocker.type step | drop | deck-gap)`,
      'fall-through': 'y jump > 1 m in one step (pop), under the terrain, or inside a solid polygon',
      water: 'splashed into water (respawn) while following the way',
      unclimbable: 'stalled on a slope with e-assist on',
    },
    fields: 'x,z = cluster point (blocker crossing if known, else bike); heading = bike heading (rad, clockwise from north); routes = distinct routes blocked; hard = stalls repeated after backing up (needed a hop to pass); actionable = on a way (or a fall-through anywhere)',
  },
  clusters,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'stuck.json'), JSON.stringify(report, null, 1));
fs.writeFileSync(path.join(OUT, 'README.md'), readme(report));

const cov = coverage ? `ways ${coverage.pct.toFixed(1)}% (both dirs ${coverage.pctBoth.toFixed(1)}%)` : 'roads skipped';
const dk = runs.docks ? `docks ${runs.docks.arrived}/${runs.docks.pairs}` : 'docks skipped';
const cat = CATEGORIES.map((c) => `${c} ${counts.byCat[c] || 0}`).join(', ');
console.log(`robot: ${km.toFixed(0)} km ridden, ${cov}, ${dk} | ${actionable.length} actionable spots (${known.length} known, ${clusters.length} clusters, ${problems.length} detections): ${cat} | ${(wallMs / 1000).toFixed(1)} s → ${path.relative(ROOT, OUT)}/stuck.json`);
process.exit(0);

// ------------------------------------------------------------------ helpers
function summarizeRun(r, extra) {
  const st = r.rider.stats;
  const statuses = {};
  for (const p of r.perRoute) { const k = p.status === 'done' ? 'done' : `${p.status}:${p.reason}`; statuses[k] = (statuses[k] || 0) + 1; }
  return {
    km: +(st.distance / 1000).toFixed(2), simTime: Math.round(r.simTime), wallMs: r.wallMs, steps: r.steps,
    routes: r.perRoute.length, statuses, stalls: st.stalls, skips: st.skips, splashes: st.splashes, lost: st.lost,
    avgKmh: +((st.distance / Math.max(1, st.time)) * 3.6).toFixed(1), ...extra,
  };
}
function fmtRun(r) { return `${r.km} km, ${r.routes} routes, sim ${r.simTime} s, wall ${(r.wallMs / 1000).toFixed(1)} s, ${r.stalls} stalls, ${r.skips} hops`; }

function readme(rep) {
  const L = [];
  const c = rep.coverage;
  L.push('# Robot cyclist — where riders get stuck', '');
  L.push(`Generated ${rep.generated} by \`${rep.command}\` in ${(rep.wallMs / 1000).toFixed(1)} s wall time. Re-run it after fixing things; it is deterministic for a given seed.`, '');
  L.push('The robot loads the heightfield and every collider layer exactly like the game, builds a routing graph from `roads.json` (streets, service roads, footways, paths, cycleways, pedestrian ways, steps, square crossings; not tunnels / indoor / elevators / platforms), and rides it through `stepBike` at 120 Hz with a pure-pursuit controller (keyboard-shaped input, e-assist on climbs > 6 %). Stalls are classified by probing the route centreline ahead of the bike. Detections within 6 m are clustered; clusters are ranked by how many routes they blocked.', '');
  const ex = rep.exclude;
  L.push(`Excluded ways: ${ex.excluded} of ${ex.listed} listed (${ex.files.map((f) => `\`${f}\``).join(', ') || 'no exclude list'})${ex.notInRoads.length ? `; not in roads.json: ${ex.notInRoads.join(', ')}` : ''}. Limits: a route gives up after ${rep.limits.maxHops} hops or ${rep.limits.targetBudget} s; a failed target is tried ${rep.limits.attempts}× at most, and the next route teleports out of the failure spot.`, '');
  L.push('## Runs', '', '| run | km ridden | routes | sim time | stalls | hops past blockers | notes |', '|---|---:|---:|---:|---:|---:|---|');
  for (const [name, r] of Object.entries(rep.runs)) {
    const note = name === 'roads' && c ? `${c.waysCovered}/${c.ways} ways (${c.pct.toFixed(1)} %), both directions ${c.pctBoth.toFixed(1)} %, ${c.kmCovered.toFixed(1)}/${c.km.toFixed(1)} km of way; ${r.teleports} teleports to disconnected ways; ${r.escapes} escapes after a failed route, ${r.retries} retries, ${r.gaveUp} targets given up`
      : name === 'explore' ? `${r.rides} rides × ${r.rideTime} s, seed ${r.seed}, legs ${JSON.stringify(r.legs)}`
        : name === 'docks' ? `${r.arrived}/${r.pairs} dock→dock rides arrived` : '';
    L.push(`| ${name} | ${r.km.toFixed(1)} | ${r.routes} | ${r.simTime} s | ${r.stalls} | ${r.skips} | ${note} |`);
  }
  L.push('');
  L.push(`## Counts (${rep.counts.actionable} actionable spots of ${rep.counts.clusters} clusters, ${rep.problems} detections)`, '');
  L.push('Actionable = on a way the route needed (or a fall-through anywhere); off-road cuts and soft hits are in `stuck.json` only.', '');
  L.push('| category | spots |', '|---|---:|');
  for (const k of CATEGORIES) L.push(`| ${k} | ${rep.counts.byCategory[k] || 0} |`);
  L.push('', '| suggested owner | spots |', '|---|---:|');
  for (const k of OWNERS) L.push(`| ${k} | ${rep.counts.byOwner[k] || 0} |`);
  L.push('', '## Top 30', '');
  L.push('Teleport there in the game: `__game.teleport(x, z, heading)` or `?spawn=x,z,heading` (`node tools/robot-shots.mjs` writes `reports/robot/shots/views.json`: the bike a few metres back, facing the blocker).', '');
  L.push('| # | category | owner | x | z | y | routes | hard | way | blocker |', '|---:|---|---|---:|---:|---:|---:|---:|---|---|');
  for (const k of rep.clusters.filter((q) => q.actionable).slice(0, 30)) {
    const w = k.ways[0];
    const way = w ? `${w.name ?? '(unnamed)'} — ${w.kind} ${w.id}` : '—';
    L.push(`| ${k.rank} | ${k.cat} | ${k.owner} | ${k.x} | ${k.z} | ${k.y.toFixed(1)} | ${k.routes} | ${k.hard} | ${way} | ${blockerText(k.blocker)} |`);
  }
  L.push('');
  if (rep.docks) {
    const bad = rep.docks.filter((d) => d.status !== 'arrived');
    L.push('## Docks', '', `${rep.docks.length - bad.length}/${rep.docks.length} dock→dock rides arrived (spawn pose → street → the 3 nearest docks; the legs between a dock and the street count as "on the way").`, '');
    for (const d of bad) {
      const id = `dock-${d.from}->${d.to}`;
      const hits = rep.clusters.filter((c) => c.occurrences.some((o) => o[4] === id));
      L.push(`- ${d.from} → ${d.to}: ${d.status}; blocked at ${hits.map((c) => `#${c.rank} ${c.cat} (${c.x}, ${c.z}) ${blockerText(c.blocker)}`).join('; ') || '?'}`);
    }
    L.push('');
  }
  if (fs.existsSync(path.join(OUT, 'shots', 'notes.md'))) {
    L.push('## Screenshots of the top spots', '', fs.readFileSync(path.join(OUT, 'shots', 'notes.md'), 'utf8'), '');
  }
  const apFile = path.join(OUT, 'autopilot-60s.json');
  if (fs.existsSync(apFile)) {
    try {
      const ap = JSON.parse(fs.readFileSync(apFile, 'utf8'));
      const sm = ap.summary;
      L.push('## In-game autopilot (`?robot=<seed>`)', '',
        `Last check (\`node tools/robot-browser.mjs --seconds ${ap.seconds}\`, ${ap.url}): ${sm.distance} m ridden in ${sm.time} s, ${sm.routes} routes, ${sm.hops} hops, ${sm.problems} problems ${JSON.stringify(sm.counts)}, ${ap.errors.length} page errors, ${ap.wallFps} fps. Screenshots: ${ap.shots.map((f) => `\`${path.basename(f)}\``).join(', ')}. In the page: \`window.__game.robot\` → \`{ stuck: [...], distance, time, summary(), clusters() }\`.`, '');
    } catch { /* ignore */ }
  }
  L.push('## Files', '', '- `stuck.json` — every cluster: `cat, owner, x, z, y, heading, routes, hard, blocker, blockers, ways, sample (speed history…), occurrences`.',
    '- `shots/` — screenshots of the top spots (`node tools/robot-shots.mjs`); `shots/notes-initial-run.md` describes the top 12 of the first run (840 spots, before the fix loop) and is kept for history, the PNGs match it.',
    '- `autopilot-60s.json` — the in-browser autopilot check (`?robot=1`).', '');
  return L.join('\n');
}

function blockerText(b) {
  if (!b) return '';
  if (b.type === 'collider') return `${b.kind} \`${b.id}\`${b.crossesWay ? ' crossing the way' : ''}`;
  if (b.type === 'step') return `step ${b.height} m${b.deck ? ' (deck seam)' : ''}${b.steep ? ' (steep DTM wall)' : ''}`;
  if (b.type === 'drop' || b.type === 'deck-gap') return `${b.type} ${b.height} m`;
  if (b.type === 'slope') return `grade ${(b.grade * 100).toFixed(0)} %`;
  if (b.type === 'pop') return `y jump ${b.dy} m`;
  if (b.type === 'inside-solid') return `inside ${b.kind} \`${b.id}\``;
  if (b.type === 'under-terrain') return `${b.depth} m under the terrain`;
  return b.type;
}
