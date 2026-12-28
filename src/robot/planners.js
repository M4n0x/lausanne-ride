// Mission planners for the robot cyclist: what to ride next. Node-safe, deterministic (seeded rng).
//   coverage  — every way at least once (both directions), chained through the graph
//   explorer  — random rides to random targets incl. off-road cuts and square crossings
//   docks     — from each dock's spawn pose to its 3 nearest docks
// planner.next(state) -> { route (densified), id, teleport?: { x, z, heading, y }, meta } | null
import { dijkstra, routeFromEdges, wayRoute, joinRoutes, densify, aside, offroad, pointInRing } from './graph.js';

const headingTo = (dx, dz) => Math.atan2(dx, -dz);
const G = {};

/** Does the straight line go over a ledge a bike can't climb? (The way back up it is the same line: a dock on a terrace was
 *  reached from the street at the foot of its wall, w19.) */
function overLedge(world, x, z, y, x1, z1, d) {
  if (!world.groundAt) return false;
  const n = Math.ceil(d / 0.4);
  for (let k = 0, was = y; k <= n; k++) {
    const g = world.groundAt(x + ((x1 - x) * k) / n, z + ((z1 - z) * k) / n, was, G).y;
    if (Math.abs(g - was) > 0.6) return true;
    was = g;
  }
  return false;
}

/** Nearest node with a clear straight line from (x, z) (no wall in between at riding height, no ledge); strict: -1 if there is none. */
export function clearNearestNode(graph, world, x, z, y, maxDist = 60, strict = false) {
  const cands = [];
  graph.forNodesNear(x, z, maxDist, (j) => {
    const n = graph.nodes[j];
    if (!n.adj.length) return;
    const d = Math.hypot(n.x - x, n.z - z);
    if (d <= maxDist) cands.push([d, j]);
  });
  cands.sort((a, b) => a[0] - b[0]);
  // a node on the bridge above (or in the street below) is not a start: the bike cannot get there from here
  const level = cands.filter(([d, j]) => Math.abs(graph.nodeY(j) - y) <= 0.6 * d + 1);
  for (const [d, j] of level.slice(0, 40)) {
    const n = graph.nodes[j];
    if (d < 1 || !world || (!world.raycast(x, z, n.x - x, n.z - z, d, y + 0.1) && !overLedge(world, x, z, y, n.x, n.z, d))) return j;
  }
  if (strict && level.length) return -1;
  return level.length ? level[0][1] : cands.length ? cands[0][1] : graph.nearestNode(x, z);
}

/** Out of a yard no straight line leads out of (dock Mirabeau, w19: the line went through the house): the first node a rider reaches going
 *  round what stands there, in steps of 0.5 m, and the points on the way. null: shut in. */
export function wayOut(graph, world, x0, z0, y0, reach = 90, room = 1) {
  const S = 0.5, key = (i, j) => i * 1e5 + j, from = new Map([[key(0, 0), null]]), queue = [[0, 0, y0]];
  for (const [i, j, y] of queue) {
    const x = x0 + i * S, z = z0 + j * S; let node = -1;
    graph.forNodesNear(x, z, 1.2, (n) => { if (node < 0 && graph.nodes[n].adj.length && Math.hypot(graph.nodes[n].x - x, graph.nodes[n].z - z) < 1.2 && Math.abs(graph.nodeY(n) - y) < 1) node = n; });
    if (node >= 0) {
      const pts = [];
      for (let c = [i, j, y]; c; c = from.get(key(c[0], c[1]))) pts.unshift({ x: x0 + c[0] * S, z: z0 + c[1] * S, y: c[2] });
      // of the grid's corners only those a free line needs
      const free = (a, b) => { const d = Math.hypot(b.x - a.x, b.z - a.z); for (let s = 0; s <= d; s += 0.4) { const X = a.x + ((b.x - a.x) * s) / (d || 1), Z = a.z + ((b.z - a.z) * s) / (d || 1); if (world.collide(X, Z, room, world.groundAt(X, Z, a.y + ((b.y - a.y) * s) / (d || 1) + 0.3, {}).y, {}).hit) return false; } return true; };
      const out = [pts[0]];
      for (let a = 0; a < pts.length - 1;) { let b = Math.min(pts.length - 1, a + 60); while (b > a + 1 && !free(pts[a], pts[b])) b--; out.push(pts[b]); a = b; }
      return { node, pts: out };
    }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const I = i + a, J = j + b, X = x0 + I * S, Z = z0 + J * S;
      if (from.has(key(I, J)) || Math.hypot(I, J) * S > reach) continue;
      const g = world.groundAt(X, Z, y + 0.3, {}).y;
      if (Math.abs(g - y) > 0.4 || world.collide(X, Z, room, g, {}).hit) continue;
      from.set(key(I, J), [i, j, y]); queue.push([I, J, g]);
    }
  }
  return room > 0.5 ? wayOut(graph, world, x0, z0, y0, reach, room - 0.27) : null;   // (first with a metre to spare)
}

/** Lead-in from the bike to a node (off-road) if it is more than 2 m away. */
function leadIn(graph, state, node) {
  const n = graph.nodes[node];
  return Math.hypot(n.x - state.x, n.z - state.z) > 2 ? offroad({ x: state.x, z: state.z }, n, n.y) : [];
}

// ------------------------------------------------------------------ coverage
// A target (way + direction) whose route fails is retried (from a teleport to its start) until it has
// failed maxAttempts times or used targetBudget s of sim time; after any failure the next route starts with
// a teleport out of the spot (escape), so one trap (a dead-end pocket the bike can't leave) costs one route,
// not the rest of the run.
export function createCoveragePlanner(graph, { world, bothDirs = true, filter = null, teleportCost = 1500, maxAttempts = 2, targetBudget = 240 } = {}) {
  const W = graph.ways.length;
  const covered = graph.ways.map((w) => new Uint8Array(w.segLen.length));
  const covLen = new Float64Array(W * 2);
  const pending = new Set();
  const byNode = new Map();
  const areaVisited = new Set();
  for (const w of graph.ways) {
    if (filter && !filter(w)) continue;
    if (w.len < 0.5) continue;
    for (const d of bothDirs ? [1, -1] : [1]) {
      const t = w.idx * 2 + (d > 0 ? 0 : 1);
      pending.add(t);
      const sn = d > 0 ? w.nodes[0] : w.nodes[w.nodes.length - 1];
      if (!byNode.has(sn)) byNode.set(sn, []);
      byNode.get(sn).push(t);
    }
  }
  const total = pending.size;
  const isDone = (t) => {
    const w = graph.ways[t >> 1];
    const d = t & 1;
    const c = bothDirs ? covLen[t] : Math.max(covLen[w.idx * 2], covLen[w.idx * 2 + 1]);
    void d;
    return c >= 0.9 * w.len;
  };
  const live = (t) => { if (!pending.has(t)) return false; if (isDone(t)) { pending.delete(t); return false; } return true; };
  let routeNo = 0;
  const attempts = new Map(); // task -> { n, time }
  const startOf = (t) => {
    const w = graph.ways[t >> 1];
    const k = (t & 1) ? w.nodes.length - 1 : 0;
    return { x: w.pts[2 * k], z: w.pts[2 * k + 1] };
  };
  let escapeFrom = null; // position of the last failure
  const planner = {
    name: 'roads', total, teleports: 0, escapes: 0, retries: 0, gaveUp: [], covered, covLen, areaVisited,
    /** Called by runMission after each route. */
    result(plan, status, time, state) {
      const t = plan.task;
      if (t === undefined || status === 'done') return;
      const a = attempts.get(t) || { n: 0, time: 0 };
      a.n++; a.time += time;
      attempts.set(t, a);
      escapeFrom = { x: state.x, z: state.z };
      if (isDone(t)) return;
      if (a.n < maxAttempts && a.time < targetBudget) { pending.add(t); planner.retries++; }
      else {
        const w = graph.ways[t >> 1];
        planner.gaveUp.push({ way: w.id, name: w.name, kind: w.kind, dir: (t & 1) ? -1 : 1, attempts: a.n, time: Math.round(a.time), at: [+state.x.toFixed(1), +state.z.toFixed(1)] });
      }
    },
    cover(p) {
      if (p.area >= 0) areaVisited.add(p.area);
      if (p.way < 0 || p.seg < 0) return;
      const bit = p.dir > 0 ? 1 : 2;
      const c = covered[p.way];
      if (c[p.seg] & bit) return;
      c[p.seg] |= bit;
      covLen[p.way * 2 + (p.dir > 0 ? 0 : 1)] += graph.ways[p.way].segLen[p.seg];
    },
    remaining: () => pending.size,
    next(state) {
      while (pending.size) {
        if (escapeFrom) {
          // last route failed: don't plan from inside the trap — teleport to the nearest pending way start
          escapeFrom = null;
          let best = -1, bd = Infinity;
          for (const tt of pending) {
            if (!live(tt)) continue;
            const p = startOf(tt);
            const d = Math.hypot(p.x - state.x, p.z - state.z);
            if (d < bd) { bd = d; best = tt; }
          }
          if (best < 0) return null;
          pending.delete(best);
          const r = aside(densify(wayRoute(graph, best >> 1, (best & 1) ? -1 : 1), 2), world);
          if (r.length < 2) continue;
          const a = r[0], b = r[1];
          planner.escapes++;
          const w = graph.ways[best >> 1];
          return { route: r, id: `roads-${routeNo++}`, task: best, teleport: { x: a.x, z: a.z, heading: headingTo(b.x - a.x, b.z - a.z), y: a.y }, meta: { way: w.id, name: w.name, kind: w.kind, dir: (best & 1) ? -1 : 1, escape: true } };
        }
        const y = state.y;
        const cur = clearNearestNode(graph, world, state.x, state.z, y, 40, true);
        let res = cur >= 0 ? dijkstra(graph, cur, (u) => (byNode.get(u) || []).some(live), teleportCost) : null;
        let route, teleport = null, t;
        if (res) {
          t = byNode.get(res.target).find(live);
          route = joinRoutes(leadIn(graph, state, cur), routeFromEdges(graph, cur, res.edges), wayRoute(graph, t >> 1, (t & 1) ? -1 : 1));
        } else {
          // nothing reachable nearby: teleport to the closest pending way start
          let best = -1, bd = Infinity;
          for (const tt of pending) {
            if (!live(tt)) continue;
            const w = graph.ways[tt >> 1];
            const k = (tt & 1) ? w.nodes.length - 1 : 0;
            const d = Math.hypot(w.pts[2 * k] - state.x, w.pts[2 * k + 1] - state.z);
            if (d < bd) { bd = d; best = tt; }
          }
          if (best < 0) return null;
          t = best;
          route = wayRoute(graph, t >> 1, (t & 1) ? -1 : 1);
          const a = route[0], b = route[1];
          teleport = { x: a.x, z: a.z, heading: headingTo(b.x - a.x, b.z - a.z), y: a.y };
          planner.teleports++;
        }
        pending.delete(t);
        const r = aside(densify(route, 2), world);
        if (r.length < 2) continue;
        const w = graph.ways[t >> 1];
        return { route: r, id: `roads-${routeNo++}`, task: t, teleport, meta: { way: w.id, name: w.name, kind: w.kind, dir: (t & 1) ? -1 : 1 } };
      }
      return null;
    },
    /** Coverage stats over the planned ways. */
    coverage() {
      let ways = 0, waysBoth = 0, len = 0, lenCov = 0, n = 0;
      for (const w of graph.ways) {
        if (filter && !filter(w)) continue;
        if (w.len < 0.5) continue;
        n++;
        const f = covLen[w.idx * 2], b = covLen[w.idx * 2 + 1];
        const any = w.segLen.reduce((s, L, i) => s + (covered[w.idx][i] ? L : 0), 0);
        if (any >= 0.9 * w.len) ways++;
        if (f >= 0.9 * w.len && b >= 0.9 * w.len) waysBoth++;
        len += w.len; lenCov += any;
      }
      return { ways: n, waysCovered: ways, waysBothDirs: waysBoth, pct: n ? (100 * ways) / n : 0, pctBoth: n ? (100 * waysBoth) / n : 0, km: len / 1000, kmCovered: lenCov / 1000 };
    },
  };
  return planner;
}

// ------------------------------------------------------------------ explorer
export function createExplorerPlanner(graph, { world, heightfield, rng, rides = 6, rideTime = 180, startHere = false }) {
  const hf = heightfield;
  const nodesWithEdges = [];
  graph.nodes.forEach((n, i) => { if (n.adj.length && graph.compSize[n.comp] > 200) nodesWithEdges.push(i); });
  const squares = graph.areas.filter((a) => a.area > 150);
  let ride = -1, rideStart = 0, leg = 0;
  const validSpot = (x, z) => {
    const g = world.groundAt(x, z, hf.getHeight(x, z) + 0.1, G);
    if (g.kind === 'water') return null;
    if (world.insideSolid(x, z, g.y)) return null;
    if (world.collide(x, z, 0.6, g.y, {}).hit) return null;
    return g;
  };
  function randomInside(a) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < a.ring.length; i += 2) { x0 = Math.min(x0, a.ring[i]); x1 = Math.max(x1, a.ring[i]); z0 = Math.min(z0, a.ring[i + 1]); z1 = Math.max(z1, a.ring[i + 1]); }
    for (let k = 0; k < 30; k++) {
      const x = rng.range(x0, x1), z = rng.range(z0, z1);
      if (pointInRing(x, z, a.ring) && validSpot(x, z)) return { x, z };
    }
    return null;
  }
  function graphTo(state, targetNode) {
    const cur = clearNearestNode(graph, world, state.x, state.z, state.y, 60);
    if (cur < 0) return null;
    const res = dijkstra(graph, cur, (u) => u === targetNode, 20000);
    if (!res) return null;
    return joinRoutes(leadIn(graph, state, cur), routeFromEdges(graph, cur, res.edges));
  }
  const planner = {
    name: 'explore', rides, ride: 0, legs: { node: 0, square: 0, cut: 0 }, escapes: 0,
    result(plan, status) { if (status === 'failed') { rideStart = -Infinity; planner.escapes++; } },
    next(state) {
      if (ride < 0 && startHere) { ride = 0; rideStart = state.time; }
      if (ride < 0 || state.time - rideStart > rideTime) {
        ride++;
        if (ride >= rides) return null;
        rideStart = state.time;
        const si = rng.pick(nodesWithEdges);
        const s = graph.nodes[si];
        const nb = graph.nodes[s.adj[0].to];
        return planner.next({ ...state, x: s.x, z: s.z, y: graph.nodeY(si), _teleport: { x: s.x, z: s.z, heading: headingTo(nb.x - s.x, nb.z - s.z), y: s.y } });
      }
      const teleport = state._teleport || null;
      planner.ride = ride;
      for (let attempt = 0; attempt < 20; attempt++) {
        const r = rng.next();
        let route = null, kind;
        if (r < 0.5 || attempt > 12) {
          kind = 'node';
          const tn = rng.pick(nodesWithEdges);
          const n = graph.nodes[tn];
          const d = Math.hypot(n.x - state.x, n.z - state.z);
          if (d < 120 || d > 900) continue;
          route = graphTo(state, tn);
        } else if (r < 0.78 && squares.length) {
          kind = 'square';
          // the nearest few squares, picked at random
          const near = squares.map((a) => [Math.hypot(a.cx - state.x, a.cz - state.z), a]).filter(([d]) => d < 700).sort((a, b) => a[0] - b[0]).slice(0, 6);
          if (!near.length) continue;
          const a = rng.pick(near)[1];
          const p = randomInside(a);
          if (!p) continue;
          const entry = clearNearestNode(graph, world, p.x, p.z, hf.getHeight(p.x, p.z), 80);
          if (entry < 0) continue;
          const g = graphTo(state, entry);
          if (!g) continue;
          const tail = offroad(graph.nodes[entry], p);
          tail[1].area = a.idx;
          route = joinRoutes(g, tail);
        } else {
          kind = 'cut';
          const y0 = state.y;
          for (let k = 0; k < 10 && !route; k++) {
            const ang = rng.range(-Math.PI, Math.PI), dist = rng.range(25, 90);
            const x = state.x + Math.sin(ang) * dist, z = state.z - Math.cos(ang) * dist;
            if (Math.abs(x) > 1200 || Math.abs(z) > 1450) continue;
            const g = validSpot(x, z);
            if (!g || Math.abs(g.y - y0) > dist * 0.15) continue;
            if (world.raycast(state.x, state.z, x - state.x, z - state.z, dist, Math.min(y0, g.y) + 0.1)) continue;
            route = offroad({ x: state.x, z: state.z }, { x, z });
          }
        }
        if (!route) continue;
        const d = aside(densify(route, 2), world);
        if (d.length < 3) continue;
        planner.legs[kind]++;
        leg++;
        return { route: d, id: `explore-${ride}-${leg}`, teleport, meta: { kind, ride } };
      }
      // could not find anything from here: start the next ride
      rideStart = -Infinity;
      return planner.next(state);
    },
  };
  return planner;
}

// ------------------------------------------------------------------ docks
const line = (P) => joinRoutes(...P.slice(1).map((b, k) => offroad(P[k], b)));
export function createDocksPlanner(graph, docks, { world, heightfield, nearest = 3 }) {
  const pairs = [];
  for (const d of docks) {
    const others = docks.filter((o) => o !== d).map((o) => [Math.hypot(o.x - d.x, o.z - d.z), o]).sort((a, b) => a[0] - b[0]).slice(0, nearest);
    for (const [, o] of others) pairs.push([d, o]);
  }
  let k = 0;
  const sp = (d) => ({ x: d.spawn?.x ?? d.x, z: d.spawn?.z ?? d.z, heading: d.spawn?.heading ?? d.heading ?? 0 });
  const planner = {
    name: 'docks', pairs, results: [],
    next() {
      while (k < pairs.length) {
        const [a, b] = pairs[k++];
        const A = sp(a), B = sp(b);
        const ya = heightfield.getHeight(A.x, A.z), yb = heightfield.getHeight(B.x, B.z);
        const near = (D, y) => { // straight to the street; round the houses of a yard where that line leads through one
          const n = clearNearestNode(graph, world, D.x, D.z, y, 80), q = graph.nodes[n]; if (n < 0) return [n, null];
          const d = Math.hypot(q.x - D.x, q.z - D.z), way = d > 1 && world.raycast(D.x, D.z, q.x - D.x, q.z - D.z, d, y + 0.1)?.kind === 'building' ? wayOut(graph, world, D.x, D.z, y) : null;
          return way ? [way.node, way.pts.map(({ x, z }) => ({ x, z }))] : [n, null];
        };
        const [s, out] = near(A, ya), [t, back] = near(B, yb);
        if (s < 0 || t < 0) { planner.results.push({ from: a.id, to: b.id, status: 'no-route' }); continue; }
        const res = dijkstra(graph, s, (u) => u === t, 50000);
        if (!res) { planner.results.push({ from: a.id, to: b.id, status: 'no-route' }); continue; }
        const route = joinRoutes(out ? line([...out, graph.nodes[s]]) : offroad(A, graph.nodes[s], graph.nodes[s].y), routeFromEdges(graph, s, res.edges), back ? line([graph.nodes[t], ...back.reverse()]) : offroad(graph.nodes[t], B));
        const d = aside(densify(route, 2), world);
        return { route: d, id: `dock-${a.id}->${b.id}`, teleport: { x: A.x, z: A.z, heading: A.heading, y: NaN }, meta: { from: a.id, to: b.id, length: d[d.length - 1].s } };
      }
      return null;
    },
  };
  return planner;
}
