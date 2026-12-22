#!/usr/bin/env node
// Headless scripted ride with the real bike physics on the real heightfield + every collider
// layer that registers successfully: cathedral terrace → Ouchy along the OSM street graph
// (no steps / bridges / tunnels unless decks exist), steered by a simple pure-pursuit controller.
//
//   node tools/bike-ride.mjs [--from cathedralTerrace] [--to ouchy] [--max 900] [--out reports/bike/ride-log.json]
//
// Prints a summary: time, distance, max speed, min/max y, NaN check, min clearance above terrain,
// wall hits, splashes, stuck recoveries, time / distance walking the bike (push mode), braking time and
// fall-through recoveries (state.recovered). Exit code 1 if NaN or the bike ever went below terrain − 0.05.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG } from '../src/core/config.js';
import * as geo from '../src/core/geo.js';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { COLLIDERS } from '../src/world/layers.js';
import { createBikeState, stepBike, respawnBike, STEP } from '../src/physics/bike-physics.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
const FROM = CONFIG.places[opt('from', 'cathedralTerrace')];
const TO = CONFIG.places[opt('to', 'ouchy')];
const MAX_T = Number(opt('max', 900));
const OUT = path.resolve(ROOT, opt('out', 'reports/bike/ride-log.json'));

// ------------------------------------------------------------------ world
const t0 = Date.now();
const hf = await Heightfield.load();
const world = new CollisionWorld(hf);
const b = CONFIG.bounds;
world.addBounds({ xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 });
const colliderReport = {};
for (const entry of COLLIDERS) {
  const before = world.stats();
  try {
    const mod = await entry.load();
    await mod.registerColliders(world, { assets, heightfield: hf, config: CONFIG });
    const after = world.stats();
    colliderReport[entry.name] = { walls: after.walls - before.walls, circles: after.circles - before.circles, decks: after.decks - before.decks };
  } catch (err) {
    colliderReport[entry.name] = { error: String(err.message || err).slice(0, 160) };
  }
}
console.log('colliders', JSON.stringify(colliderReport), JSON.stringify(world.stats()));

// ------------------------------------------------------------------ route over the OSM street graph
const osm = JSON.parse(fs.readFileSync(path.join(ROOT, 'data-raw/osm/osm.json'), 'utf8'));
const RIDEABLE = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian',
  'service', 'cycleway', 'primary_link', 'secondary_link', 'tertiary_link', 'busway', 'footway', 'path', 'track']);
const hasDecks = world.decks.length > 0;
const nodes = new Map(); // id -> {x, z, adj: [[id, cost]]}
let rejected = 0;
for (const e of osm.elements) {
  if (e.type !== 'way' || !e.tags || !RIDEABLE.has(e.tags.highway) || !e.geometry) continue;
  if (e.tags.area === 'yes') continue;
  // The DTM has no bridges: without decks, only short bridges/underpasses are worth trying (penalised)
  const structure = (e.tags.bridge && e.tags.bridge !== 'no') || (e.tags.tunnel && e.tags.tunnel !== 'no');
  if (structure && !hasDecks) {
    let L = 0;
    for (let i = 1; i < e.geometry.length; i++) {
      const p = geo.wgs84ToLocal(e.geometry[i - 1].lat, e.geometry[i - 1].lon), q = geo.wgs84ToLocal(e.geometry[i].lat, e.geometry[i].lon);
      L += Math.hypot(q.x - p.x, q.z - p.z);
    }
    if (L > 40) continue;
  }
  const pen = (['footway', 'path', 'track'].includes(e.tags.highway) ? 1.6 : e.tags.highway === 'service' ? 1.2 : 1) * (structure && !hasDecks ? 3 : 1);
  for (let i = 0; i < e.nodes.length; i++) {
    const id = e.nodes[i];
    const q = geo.wgs84ToLocal(e.geometry[i].lat, e.geometry[i].lon);
    if (!geo.inBounds(q.x, q.z, 15)) continue; // playable area only (bounds walls at 5 m)
    if (!nodes.has(id)) { const p = geo.wgs84ToLocal(e.geometry[i].lat, e.geometry[i].lon); nodes.set(id, { x: p.x, z: p.z, adj: [] }); }
  }
  for (let i = 0; i + 1 < e.nodes.length; i++) {
    const a = nodes.get(e.nodes[i]), c = nodes.get(e.nodes[i + 1]);
    if (!a || !c) continue;
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    if (len < 1e-3) continue;
    // edges crossing DTM "walls" (retaining walls, cuttings under missing bridges) are avoided when possible
    let worst = 0, prev = hf.getHeight(a.x, a.z);
    const n = Math.max(1, Math.ceil(len / 2));
    for (let k = 1; k <= n; k++) {
      const y = hf.getHeight(a.x + ((c.x - a.x) * k) / n, a.z + ((c.z - a.z) * k) / n);
      worst = Math.max(worst, Math.abs(y - prev) / (len / n)); prev = y;
    }
    if (worst > (Number(process.env.WALL_TH) || 4.0)) { rejected++; continue; } // near-vertical: skip
    const dy = hf.getHeight(c.x, c.z) - hf.getHeight(a.x, a.z);
    const grade = dy / len;
    const cost = (s) => len * pen * (1 + 6 * Math.max(0, s - 0.08)) + (worst > 0.7 ? 400 * worst : 0); // DTM walls: strongly avoided
    a.adj.push([e.nodes[i + 1], cost(grade)]);
    c.adj.push([e.nodes[i], cost(-grade)]);
  }
}
function nearest(p) {
  let best = null, bd = Infinity;
  for (const [id, n] of nodes) {
    if (!n.adj.length) continue;
    const d = Math.hypot(n.x - p.x, n.z - p.z);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
function dijkstra(src, dst) {
  const dist = new Map([[src, 0]]), prev = new Map();
  const heap = [[0, src]];
  const push = (it) => { heap.push(it); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const top = heap[0]; const last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  while (heap.length) {
    const [d, u] = pop();
    if (u === dst) break;
    if (d > (dist.get(u) ?? Infinity)) continue;
    for (const [v, w] of nodes.get(u).adj) {
      const nd = d + w;
      if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, u); push([nd, v]); }
    }
  }
  if (!prev.has(dst)) return null;
  const out = [dst];
  while (out[out.length - 1] !== src) out.push(prev.get(out[out.length - 1]));
  return out.reverse().map((id) => ({ x: nodes.get(id).x, z: nodes.get(id).z }));
}
const SRC = nearest(FROM), DST = nearest(TO);
if (process.env.DEBUG_ROUTE) { const seen = new Set([SRC]); const q = [SRC]; while (q.length) { const u = q.pop(); for (const [v] of nodes.get(u).adj) if (!seen.has(v)) { seen.add(v); q.push(v); } } let far = null, fd = 1e9; for (const id of seen) { const n = nodes.get(id); const d = Math.hypot(n.x - TO.x, n.z - TO.z); if (d < fd) { fd = d; far = n; } } console.log("reachable", seen.size, "closest to goal", far, fd, nodes.get(SRC), nodes.get(DST)); }
const route = dijkstra(SRC, DST);
if (!route) { console.error('no route found'); process.exit(2); }
// densify to ~2 m and keep cumulative distance
const pts = [];
for (let i = 0; i + 1 < route.length; i++) {
  const a = route[i], c = route[i + 1];
  const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 2));
  for (let k = 0; k < n; k++) pts.push({ x: a.x + ((c.x - a.x) * k) / n, z: a.z + ((c.z - a.z) * k) / n });
}
pts.push(route[route.length - 1]);
let routeLen = 0;
for (let i = 1; i < pts.length; i++) routeLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
console.log(`route: ${route.length} nodes, ${routeLen.toFixed(0)} m (graph ${nodes.size} nodes, ${rejected} edges rejected as DTM walls)`);

// ------------------------------------------------------------------ ride
const start = pts[0];
const st = createBikeState({ x: start.x, z: start.z, heading: geo.dirToHeading(pts[3].x - start.x, pts[3].z - start.z) }, world);
let idx = 0;
const log = [];
const stats = { maxSpeed: 0, minY: Infinity, maxY: -Infinity, minClear: Infinity, nan: false, dist: 0, stuck: 0, skips: 0, splashes: 0, respawns: 0, airTime: 0, stuckAt: [], pushTime: 0, brakeTime: 0, pushDist: 0 };
let recover = 0, recoverSteer = 0, lastProgT = 0, lastProgIdx = 0, stuckHere = 0;
const wrap = geo.wrapAngle;
let t = 0, finished = false;
while (t < MAX_T) {
  // closest route point (forward window)
  let best = idx, bd = Infinity;
  for (let i = idx; i < Math.min(pts.length, idx + 40); i++) {
    const d = (pts[i].x - st.x) ** 2 + (pts[i].z - st.z) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  idx = best;
  if (idx >= pts.length - 3 || Math.hypot(TO.x - st.x, TO.z - st.z) < 12) { finished = true; break; }
  const look = Math.min(pts.length - 1, idx + Math.round((3 + 0.45 * Math.abs(st.speed)) / 2));
  const tgt = pts[look];
  const err = wrap(geo.dirToHeading(tgt.x - st.x, tgt.z - st.z) - st.heading);
  // speed target from the turn coming up in the next ~25 m
  const far = pts[Math.min(pts.length - 1, idx + 12)], mid = pts[Math.min(pts.length - 1, idx + 6)];
  const turn = Math.abs(wrap(geo.dirToHeading(far.x - mid.x, far.z - mid.z) - geo.dirToHeading(mid.x - st.x, mid.z - st.z)));
  const vT = Math.max(3.5, 14 - 13 * turn - 6 * Math.abs(err));
  const input = { throttle: 0, steer: Math.max(-1, Math.min(1, err * 2.2)), brake: false, boost: false };
  if (recover > 0) {
    recover -= STEP;
    input.throttle = -1; input.steer = recoverSteer;
  } else if (st.speed < vT - 0.3) { input.throttle = 1; input.boost = st.slope > 0.03 || st.speed < 3; }
  else if (st.speed > vT + 1.5) input.brake = true;

  const px = st.x, pz = st.z;
  const ev = stepBike(st, input, STEP, world);
  t += STEP;
  if (ev === 'splash') stats.splashes++;
  if (ev === 'respawn') stats.respawns++;
  if (!st.grounded) stats.airTime += STEP;
  if (st.pushing) { stats.pushTime += STEP; stats.pushDist += Math.hypot(st.x - px, st.z - pz); }
  if (st.braking) stats.brakeTime += STEP;
  stats.dist += Math.hypot(st.x - px, st.z - pz);
  for (const k of ['x', 'y', 'z', 'speed', 'vy', 'heading']) if (!Number.isFinite(st[k])) stats.nan = true;
  if (stats.nan) break;
  stats.maxSpeed = Math.max(stats.maxSpeed, st.speed);
  stats.minY = Math.min(stats.minY, st.y); stats.maxY = Math.max(stats.maxY, st.y);
  if (!st.splashed) {
    const clear = st.y - hf.getHeight(st.x, st.z);
    if (clear < stats.minClear) { stats.minClear = clear; stats.minClearAt = { x: +st.x.toFixed(1), z: +st.z.toFixed(1), t: +t.toFixed(2) }; }
  }
  // stuck detection: no route progress for 2.5 s → back up with opposite lock; repeated → skip ahead
  if (idx > lastProgIdx + 1) { lastProgIdx = idx; lastProgT = t; stuckHere = 0; }
  else if (t - lastProgT > 2.5 && recover <= 0) {
    stats.stuck++; stuckHere++;
    stats.stuckAt.push({ x: +st.x.toFixed(1), z: +st.z.toFixed(1), t: +t.toFixed(1), hit: st.lastHit?.kind ?? null });
    if (stuckHere >= 3) {
      const j = Math.min(pts.length - 2, idx + 8);
      const p2 = pts[j + 1];
      respawnBike(st, world, 'stuck'); // exercise the API, then hop past the obstacle
      Object.assign(st, createBikeState({ x: pts[j].x, z: pts[j].z, heading: geo.dirToHeading(p2.x - pts[j].x, p2.z - pts[j].z) }, world), { time: st.time });
      idx = j; stats.skips++; stuckHere = 0;
    } else { recover = 1.2; recoverSteer = err > 0 ? -1 : 1; }
    lastProgT = t;
  }
  if (Math.round(t * 120) % 120 === 0) log.push({ t: Math.round(t), x: +st.x.toFixed(1), z: +st.z.toFixed(1), y: +st.y.toFixed(2), kmh: +(st.speed * 3.6).toFixed(1), s: st.surface, g: st.grounded ? 1 : 0 });
}

const summary = {
  from: FROM.name, to: TO.name, finished, simTime: +t.toFixed(1), wallMs: Date.now() - t0,
  routeLength: Math.round(routeLen), distance: Math.round(stats.dist),
  avgKmh: +((stats.dist / t) * 3.6).toFixed(1), maxKmh: +(stats.maxSpeed * 3.6).toFixed(1),
  minY: +stats.minY.toFixed(2), maxY: +stats.maxY.toFixed(2), nan: stats.nan,
  minClearance: +stats.minClear.toFixed(3), minClearanceAt: stats.minClearAt,
  airTime: +stats.airTime.toFixed(2), wallHits: st.hits, splashes: stats.splashes, respawns: stats.respawns,
  pushTime: +stats.pushTime.toFixed(1), pushDist: Math.round(stats.pushDist), brakeTime: +stats.brakeTime.toFixed(1), recovered: st.recovered,
  stuckRecoveries: stats.stuck, skips: stats.skips, stuckAt: stats.stuckAt.slice(0, 20),
  end: { x: +st.x.toFixed(1), z: +st.z.toFixed(1), distToGoal: +Math.hypot(TO.x - st.x, TO.z - st.z).toFixed(1) },
  colliders: colliderReport,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ summary, route: route.map((p) => [+p.x.toFixed(1), +p.z.toFixed(1)]), log }, null, 1));
console.log(JSON.stringify(summary, null, 1));
const ok = !stats.nan && stats.minClear > -0.05;
console.log(ok ? 'OK' : 'FAIL');
process.exit(ok ? 0 : 1);
