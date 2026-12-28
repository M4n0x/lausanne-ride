// Routable graph over roads.json for the robot cyclist. Node-safe (no three.js, no DOM).
//
//   const g = buildGraph(roads, { heightfield, world, bounds });
//   g.ways[i]   one in-bounds piece of a way: { idx, id, name, kind, width, surveyed (width from kerb to kerb), bridge, steps, pts, ys, nodes, segLen, len }
//   g.nodes[i]  { x, z, y (NaN = on the ground), adj: [{ to, len, cost, way, seg, dir, kind, area }] , comp }
//   g.areas[i]  pedestrian squares / area polygons { idx, id, name, kind, ring, cx, cz, junctions }
//   dijkstra(g, src, isTarget) -> { target, edges } | null      (multi-target, stops at the first)
//   routeFromEdges(g, src, edges) -> route points [{ x, z, y, way, seg, dir, area }]
//   wayRoute(g, wayIdx, dir), offroad(a, b), densify(points, step), aside(points, world), nearestNode, nearestWay
//
// Every way a cyclist could use is in: streets, service roads, footways, paths, cycleways, pedestrian
// ways, steps, the short through-tunnels (w13), the subways that are built (w19). Not ridden: other tunnels / indoor ways, elevators, corridors,
// railway platforms, bus-stop areas. Squares (area=true) are crossed by straight "area" edges between
// the ways that touch them; dead ends within LINK_DIST of another way get an off-road "link" edge.
import { CLOSED_WAYS } from '../world/props/parks.js';
import { around } from '../world/roads/grandpont.js';
import { beforeBeds } from '../world/europe/square-plan.js';

export const SKIP_KINDS = new Set(['elevator', 'corridor', 'bus_stop', 'platform']);
export const LINK_DIST = 12;
const BESIDE = 3; // m: a mapped way lies at most this far beside the subway built for it
const WELL_DEEP = 12, PAST_WELL = 3; // m: a stair's floor is looked for this far under the street, and this far in from the end of its way

const BIG_ROADS = new Set(['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link',
  'residential', 'unclassified', 'living_street', 'busway']);

/** Routing cost multiplier (connector routes prefer streets; every way is still ridden by coverage). */
export function kindPenalty(kind, grade) {
  let p = BIG_ROADS.has(kind) ? 1 : kind === 'service' ? 1.1 : kind === 'steps' ? (grade > 0 ? 6 : 2.5)
    : kind === 'link' ? 2.5 : kind === 'area' ? 1.3 : 1.25;
  if (grade > 0.08) p *= 1 + 8 * (grade - 0.08);
  return p;
}

export function buildGraph(roads, opts = {}) {
  const bounds = opts.bounds ?? { xMin: -1250, xMax: 1250, zMin: -1500, zMax: 1500 };
  const margin = opts.margin ?? 15;
  const hf = opts.heightfield ?? null;
  const world = opts.world ?? null;
  const linkDist = opts.linkDist ?? LINK_DIST;
  const H = (x, z) => (hf ? hf.getHeight(x, z) : 0);
  const inB = (x, z) => x >= bounds.xMin + margin && x <= bounds.xMax - margin && z >= bounds.zMin + margin && z <= bounds.zMax - margin;

  const nodes = [];
  const nodeOf = new Map();
  const ways = [];
  const areas = [];
  const exclude = opts.excludeWays ? new Set([...opts.excludeWays].map(Number)) : null; // OSM way ids to leave out
  const skipped = { kind: 0, tunnel: 0, indoor: 0, outside: 0, excluded: 0 };
  const excludedIds = [];
  const getNode = (key, x, z, y) => {
    let i = nodeOf.get(key);
    if (i === undefined) {
      i = nodes.length;
      nodes.push({ x, z, y: Number.isFinite(y) ? y : NaN, adj: [], comp: -1, key });
      nodeOf.set(key, i);
    } else if (Number.isFinite(y) && !Number.isFinite(nodes[i].y)) nodes[i].y = y;
    return i;
  };
  const nodeY = (i) => (Number.isFinite(nodes[i].y) ? nodes[i].y : H(nodes[i].x, nodes[i].z));
  const addEdge = (a, b, len, info) => {
    const grade = (nodeY(b) - nodeY(a)) / Math.max(len, 1e-3);
    nodes[a].adj.push({ to: b, len, cost: len * kindPenalty(info.kind, grade), ...info, dir: 1 });
    nodes[b].adj.push({ to: a, len, cost: len * kindPenalty(info.kind, -grade), ...info, dir: -1 });
  };

  // w13: a tunnel way is ridden when the physics has a floor all along it (CollisionWorld.addTunnel: the
  // short through-barrels); its graded profile (ys) is the route height, like a bridge deck's
  const TU = {};
  const throughTunnel = (w) => {
    if (!world?.tunnels?.length || !w.ys) return false;
    for (let i = 0; i < w.pts.length / 2; i++) if (!world.tunnelAt(w.pts[2 * i], w.pts[2 * i + 1], w.ys[i] + 0.1, TU)) return false;
    return true;
  };
  // w17: a walkway over a roof (Mon-Repos) has no level of its own in roads.json: its floor's, where it lies on one
  const roofYs = (w) => {
    if (w.ys || w.bridge || !(w.layer > 0) || !world?.groundAt) return null;
    let on = false;
    const ys = Array.from({ length: w.pts.length / 2 }, (_, i) => {
      const x = w.pts[2 * i], z = w.pts[2 * i + 1], h = H(x, z), f = world.groundAt(x, z, h + 30, {});
      if (f.id !== `roofway:${w.id}`) return h;
      on = true;
      return f.y;
    });
    return on ? ys : null;
  };
  const wellFloor = (x, z) => {
    const h = H(x, z);
    for (let y = h; y > h - WELL_DEEP; y -= 1) if (world.tunnelAt(x, z, y, TU) && TU.id === 'metro:stair') return TU.floor;
    return null;
  };
  // w19: a subway for people on foot (src/world/subways): its way on the floor that is built, between the walls. The way with its own points and
  // levels, or null where some of it is not built. (Its ends may lie on a stair down to it.)
  const inSubway = (w) => {
    if (w.ys || !world?.subways) return null;
    const pts = [], ys = [], nodes = [], n = w.pts.length / 2;
    let built = false;
    const put = (x, z, key) => {
      const p = world.subwayNear(x, z, BESIDE), y = p ? p.y : wellFloor(x, z);
      if (y === null) return false;
      built ||= !!p; pts.push(p?.x ?? x, p?.z ?? z); ys.push(y); nodes.push(key);
      return true;
    };
    for (let i = 0; i < n; i++) {
      const x = w.pts[2 * i], z = w.pts[2 * i + 1];
      if (!put(x, z, w.nodes?.[i] ?? `${w.id}:${i}`)) return null;
      if (i === n - 1) break;
      const dx = w.pts[2 * i + 2] - x, dz = w.pts[2 * i + 3] - z, m = Math.ceil(Math.hypot(dx, dz) / 1.5);  // (the mapped line cuts corners)
      for (let k = 1; k < m; k++) if (!put(x + (dx * k) / m, z + (dz * k) / m, `${w.id}:${i}:${k}`)) return null;
    }
    return built ? { ...w, indoor: false, pts, ys, nodes: nodes.map((n, i) => below(n, pts[2 * i], pts[2 * i + 1], ys[i])) } : null;
  };
  // w19: a stair into a metro station runs down through the ground: its nodes lie on its floor, not on the street over it (the
  // robot began at the lower end 3 m too high and fell). A node just past the floor's end takes the level of that end.
  const wellYs = (w) => {
    if (w.ys || w.bridge || !world?.tunnels?.length || !(w.steps || w.kind === 'steps')) return null;
    const floor = wellFloor;
    const n = w.pts.length / 2, P = (i) => [w.pts[2 * i], w.pts[2 * i + 1]];
    let on = false;
    const ys = Array.from({ length: n }, (_, i) => {
      const [x, z] = P(i);
      let f = floor(x, z);
      if (f === null && (i === 0 || i === n - 1) && n > 1) {
        const [bx, bz] = P(i ? n - 2 : 1), L = Math.hypot(bx - x, bz - z);
        for (let d = 0.5; f === null && d <= Math.min(PAST_WELL, L); d += 0.5) f = floor(x + ((bx - x) / L) * d, z + ((bz - z) / L) * d);
      }
      if (f === null || f > H(x, z) - 0.3) return H(x, z);
      on = true;
      return f;
    });
    return on ? ys : null;
  };
  // A platform or hall on street level that shares a node of the map with the subway 3 m under it: a lift or a stair that is not built joins
  // them, no way for a bicycle (Gare: the robot went on below, against the subway's wall). A stair's own node and a mouth in the open stay one.
  const onStreet = new Set(), onStairs = new Set();
  for (const w of roads.ways || []) if (!w.tunnel && !w.area) for (const n of w.nodes || []) (w.steps || w.kind === 'steps' ? onStairs : onStreet).add(n);
  const below = (n, x, z, y) => {
    if (!onStreet.has(n) || onStairs.has(n)) return n;
    for (let a = 0; a < 8; a++) if (Math.abs(H(x + 1.5 * Math.cos((a * Math.PI) / 4), z + 1.5 * Math.sin((a * Math.PI) / 4)) - y) < 1.2) return n;
    return `${n}:below`;
  };
  const areaWays = [];
  for (const mapped of roads.ways || []) {
    const way = beforeBeds(around(mapped));
    const w = (way.tunnel && inSubway(way)) || way;
    if (exclude && exclude.has(Number(w.id))) { skipped.excluded++; excludedIds.push(w.id); continue; }
    if (SKIP_KINDS.has(w.kind)) { skipped.kind++; continue; }
    if (w.tunnel && !throughTunnel(w)) { skipped.tunnel++; continue; }
    if (w.indoor) { skipped.indoor++; continue; }
    if (CLOSED_WAYS.has(w.id)) continue;
    if (w.area) { areaWays.push(w); continue; }
    const n = w.pts.length / 2;
    let run = [];
    const flush = () => {
      if (run.length >= 2) addPiece(w, run); else if (run.length) skipped.outside++;
      run = [];
    };
    for (let i = 0; i < n; i++) {
      if (inB(w.pts[2 * i], w.pts[2 * i + 1])) run.push(i);
      else { if (!run.length) skipped.outside++; flush(); }
    }
    flush();
  }

  function addPiece(w, idxs) {
    const idx = ways.length;
    const m = idxs.length;
    const pts = new Float64Array(2 * m), nIdx = new Int32Array(m), segLen = new Float32Array(m - 1);
    const level = w.ys ?? roofYs(w) ?? wellYs(w), ys = level ? new Float32Array(m) : null;
    for (let k = 0; k < m; k++) {
      const i = idxs[k];
      pts[2 * k] = w.pts[2 * i]; pts[2 * k + 1] = w.pts[2 * i + 1];
      if (ys) ys[k] = level[i];
      const key = w.nodes?.[i] ?? `${w.id}:${i}`;
      nIdx[k] = getNode(key, pts[2 * k], pts[2 * k + 1], ys ? ys[k] : NaN);
    }
    let len = 0;
    for (let s = 0; s < m - 1; s++) {
      segLen[s] = Math.hypot(pts[2 * s + 2] - pts[2 * s], pts[2 * s + 3] - pts[2 * s + 1]);
      len += segLen[s];
    }
    const piece = { idx, id: w.id, name: w.name ?? null, kind: w.kind, width: w.width ?? 3, surveyed: !!w.e, bridge: !!w.bridge, steps: !!w.steps || w.kind === 'steps', footway: w.footway ?? null, pts, ys, nodes: nIdx, segLen, len };
    ways.push(piece);
    for (let s = 0; s < m - 1; s++) {
      if (segLen[s] < 1e-3 || nIdx[s] === nIdx[s + 1]) continue;
      addEdge(nIdx[s], nIdx[s + 1], segLen[s], { way: idx, seg: s, kind: w.kind, area: -1 });
    }
  }

  // ---- squares: straight crossings between the junctions on their outline
  for (const w of areaWays) {
    const n = w.pts.length / 2;
    const ring = Float64Array.from(w.pts);
    let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { cx += ring[2 * i]; cz += ring[2 * i + 1]; }
    cx /= n; cz /= n;
    if (!inB(cx, cz)) { skipped.outside++; continue; }
    const aIdx = areas.length;
    const junctions = [];
    for (let i = 0; i < n; i++) {
      const key = w.nodes?.[i];
      const ni = key !== undefined ? nodeOf.get(key) : undefined;
      if (ni !== undefined && !junctions.includes(ni)) junctions.push(ni);
    }
    let area = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) area += (ring[2 * j] - ring[2 * i]) * (ring[2 * j + 1] + ring[2 * i + 1]);
    areas.push({ idx: aIdx, id: w.id, name: w.name ?? null, kind: w.kind, ring, cx, cz, area: Math.abs(area / 2), junctions });
    const J = junctions.length > 12 ? junctions.filter((_, k) => k % Math.ceil(junctions.length / 12) === 0) : junctions;
    for (let a = 0; a < J.length; a++) for (let b = a + 1; b < J.length; b++) {
      const A = nodes[J[a]], B = nodes[J[b]];
      const len = Math.hypot(B.x - A.x, B.z - A.z);
      if (len < 2) continue;
      let ok = true;
      for (const t of [0.25, 0.5, 0.75]) if (!pointInRing(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t, ring)) { ok = false; break; }
      if (ok && world && (blocked(world, A, B, H) || narrow(world, A, B, H))) ok = false;
      if (ok) addEdge(J[a], J[b], len, { way: -1, seg: -1, kind: 'area', area: aIdx });
    }
  }

  // ---- spatial index of nodes
  const NCELL = 32;
  const nodeGrid = new Map();
  const nkey = (ix, iz) => ix * 100003 + iz;
  nodes.forEach((p, i) => {
    const k = nkey(Math.floor(p.x / NCELL), Math.floor(p.z / NCELL));
    let b = nodeGrid.get(k); if (!b) nodeGrid.set(k, (b = []));
    b.push(i);
  });

  // ---- off-road links from dead ends to nearby nodes of other ways
  let links = 0;
  const wayOfNode = new Map();
  for (const w of ways) for (const ni of w.nodes) { if (!wayOfNode.has(ni)) wayOfNode.set(ni, new Set()); wayOfNode.get(ni).add(w.idx); }
  const under = (i) => !!world?.inOwn?.(nodes[i].x, nodes[i].z, nodeY(i) + 0.05);   // (w19: no short cut through the wall of a subway)
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i];
    if (under(i)) continue;
    const nb = new Set(p.adj.map((e) => e.to));
    if (nb.size > 1) continue;
    const mine = wayOfNode.get(i) || new Set();
    let best = -1, bd = linkDist;
    forNodesNear(p.x, p.z, linkDist, (j) => {
      if (j === i || nb.has(j)) return;
      const q = nodes[j];
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (d >= bd || d < 0.5) return;
      const theirs = wayOfNode.get(j);
      if (theirs) for (const w of theirs) if (mine.has(w)) return;
      if (under(j)) return;
      if (Math.abs(nodeY(i) - nodeY(j)) > 0.5 * d + 0.6) return; // not across a wall / bridge level
      best = j; bd = d;
    });
    if (best >= 0 && !(world && blocked(world, p, nodes[best], H))) {
      addEdge(i, best, bd, { way: -1, seg: -1, kind: 'link', area: -1 });
      links++;
    }
  }

  function forNodesNear(x, z, r, fn) {
    const ix0 = Math.floor((x - r) / NCELL), ix1 = Math.floor((x + r) / NCELL);
    const iz0 = Math.floor((z - r) / NCELL), iz1 = Math.floor((z + r) / NCELL);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const b = nodeGrid.get(nkey(ix, iz));
      if (b) for (const j of b) fn(j);
    }
  }

  // ---- connected components
  let comps = 0;
  const compSize = [];
  for (let i = 0; i < nodes.length; i++) {
    if (nodes[i].comp >= 0) continue;
    const c = comps++;
    let size = 0;
    const stack = [i];
    nodes[i].comp = c;
    while (stack.length) {
      const u = stack.pop(); size++;
      for (const e of nodes[u].adj) if (nodes[e.to].comp < 0) { nodes[e.to].comp = c; stack.push(e.to); }
    }
    compSize.push(size);
  }

  // ---- spatial index of way segments
  const SCELL = 16;
  const segGrid = new Map();
  for (const w of ways) {
    for (let s = 0; s < w.segLen.length; s++) {
      const x0 = w.pts[2 * s], z0 = w.pts[2 * s + 1], x1 = w.pts[2 * s + 2], z1 = w.pts[2 * s + 3];
      for (let ix = Math.floor(Math.min(x0, x1) / SCELL); ix <= Math.floor(Math.max(x0, x1) / SCELL); ix++) {
        for (let iz = Math.floor(Math.min(z0, z1) / SCELL); iz <= Math.floor(Math.max(z0, z1) / SCELL); iz++) {
          const k = nkey(ix, iz);
          let b = segGrid.get(k); if (!b) segGrid.set(k, (b = []));
          b.push(w.idx, s);
        }
      }
    }
  }

  const g = {
    nodes, ways, areas, skipped, excludedIds, links, comps, compSize, nodeY,
    totalLength: ways.reduce((s, w) => s + w.len, 0),
    forNodesNear,
    /** Nearest graph node (optionally filtered) within maxDist (default 400 m). */
    nearestNode(x, z, filter = null, maxDist = 400) {
      let best = -1, bd = Infinity;
      for (let r = NCELL; r <= maxDist + NCELL; r *= 2) {
        forNodesNear(x, z, r, (j) => {
          if (filter && !filter(j)) return;
          const d = Math.hypot(nodes[j].x - x, nodes[j].z - z);
          if (d < bd) { bd = d; best = j; }
        });
        if (best >= 0 && bd <= r) break;
      }
      return best >= 0 && bd <= maxDist ? best : -1;
    },
    /** Nearest way segment within maxDist (≤ 16 m): { way, seg, dist, t } | null. yRef: prefer ways at that height. */
    nearestWay(x, z, maxDist = 16, yRef = NaN) {
      let best = null;
      const ix = Math.floor(x / SCELL), iz = Math.floor(z / SCELL);
      for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
        const b = segGrid.get(nkey(ix + ox, iz + oz));
        if (!b) continue;
        for (let k = 0; k < b.length; k += 2) {
          const w = ways[b[k]], s = b[k + 1];
          const x0 = w.pts[2 * s], z0 = w.pts[2 * s + 1], dx = w.pts[2 * s + 2] - x0, dz = w.pts[2 * s + 3] - z0;
          const l2 = dx * dx + dz * dz;
          const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0;
          let d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
          if (Number.isFinite(yRef)) {
            const wy = w.ys ? w.ys[s] + (w.ys[s + 1] - w.ys[s]) * t : H(x, z);
            if (Math.abs(wy - yRef) > 3) d += 20; // a way on another level (bridge above / street below)
          }
          if (d <= maxDist && (!best || d < best.dist)) best = { way: w.idx, seg: s, dist: d, t };
        }
      }
      return best;
    },
  };
  return g;
}

function blocked(world, A, B, H) {
  const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
  if (len < 1e-3) return false;
  const y = Math.min(Number.isFinite(A.y) ? A.y : H(A.x, A.z), Number.isFinite(B.y) ? B.y : H(B.x, B.z));
  const hit = world.raycast(A.x, A.z, dx, dz, len, y + 0.2);
  return !!hit;
}

/** Does a wall stand less than a bike's width beside the straight line A–B, away from its ends? (A square's outline cuts a house's corner.) */
function narrow(world, A, B, H) {
  const dx = B.x - A.x, dz = B.z - A.z, len = Math.hypot(dx, dz);
  if (len < 3) return false;
  const ux = dx / len, uz = dz / len;
  const at = (d, s) => { const x = A.x + ux * d - uz * s, z = A.z + uz * d + ux * s; return { x, z, y: H(x, z) }; };
  return [-0.6, 0.6].some((s) => blocked(world, at(1, s), at(len - 1, s), H));
}

export function pointInRing(x, z, ring) {
  let inside = false;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i], zi = ring[2 * i + 1], xj = ring[2 * j], zj = ring[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

// ------------------------------------------------------------------ shortest paths
let dist = null, prevE = null, prevN = null, stamp = null, gen = 0;
/**
 * Multi-target Dijkstra from node src; stops at the first node for which isTarget(i) is true.
 * Returns { target, cost, edges: [edge, ...] } or null. maxCost bounds the search.
 */
export function dijkstra(g, src, isTarget, maxCost = Infinity) {
  const N = g.nodes.length;
  if (!dist || dist.length < N) {
    dist = new Float64Array(N); prevE = new Array(N); prevN = new Int32Array(N); stamp = new Uint32Array(N);
  }
  gen++;
  const hk = [], hv = [];
  const push = (k, v) => {
    hk.push(k); hv.push(v);
    let i = hk.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hk[p] <= hk[i]) break;
      [hk[p], hk[i]] = [hk[i], hk[p]]; [hv[p], hv[i]] = [hv[i], hv[p]]; i = p;
    }
  };
  const pop = () => {
    const k = hk[0], v = hv[0];
    const lk = hk.pop(), lv = hv.pop();
    if (hk.length) {
      hk[0] = lk; hv[0] = lv;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < hk.length && hk[l] < hk[m]) m = l;
        if (r < hk.length && hk[r] < hk[m]) m = r;
        if (m === i) break;
        [hk[m], hk[i]] = [hk[i], hk[m]]; [hv[m], hv[i]] = [hv[i], hv[m]]; i = m;
      }
    }
    return [k, v];
  };
  const D = (i) => (stamp[i] === gen ? dist[i] : Infinity);
  stamp[src] = gen; dist[src] = 0; prevE[src] = null; prevN[src] = -1;
  push(0, src);
  while (hk.length) {
    const [d, u] = pop();
    if (d > D(u)) continue;
    if (isTarget(u)) {
      const edges = [];
      for (let v = u; v !== src; v = prevN[v]) edges.push(prevE[v]);
      return { target: u, cost: d, edges: edges.reverse() };
    }
    if (d > maxCost) break;
    for (const e of g.nodes[u].adj) {
      const nd = d + e.cost;
      if (nd < D(e.to)) { stamp[e.to] = gen; dist[e.to] = nd; prevE[e.to] = e; prevN[e.to] = u; push(nd, e.to); }
    }
  }
  return null;
}

// ------------------------------------------------------------------ routes
// A route is an array of points { x, z, y, way, seg, dir, area }: y = deck height (NaN = on the ground);
// way/seg/dir describe the segment that ENDS at this point (way −1 = off-road link / square crossing).

const pt = (x, z, y = NaN, way = -1, seg = -1, dir = 0, area = -1) => ({ x, z, y, way, seg, dir, area });

/** Points along a whole way piece, dir 1 = as drawn, −1 = reversed. */
export function wayRoute(g, wayIdx, dir = 1) {
  const w = g.ways[wayIdx];
  const m = w.pts.length / 2;
  const out = [];
  for (let k = 0; k < m; k++) {
    const i = dir > 0 ? k : m - 1 - k;
    const seg = k === 0 ? -1 : dir > 0 ? i - 1 : i;
    out.push(pt(w.pts[2 * i], w.pts[2 * i + 1], w.ys ? w.ys[i] : NaN, k === 0 ? -1 : wayIdx, seg, k === 0 ? 0 : dir));
  }
  return out;
}

/** Points along a list of graph edges starting at node src. */
export function routeFromEdges(g, src, edges) {
  const s = g.nodes[src];
  const out = [pt(s.x, s.z, s.y)];
  let cur = src;
  for (const e of edges) {
    const b = g.nodes[e.to];
    out.push(pt(b.x, b.z, b.y, e.way, e.seg, e.dir, e.area));
    cur = e.to;
  }
  void cur;
  return out;
}

/** Concatenate routes (drops duplicated joints). */
export function joinRoutes(...routes) {
  const out = [];
  for (const r of routes) {
    for (const p of r) {
      const q = out[out.length - 1];
      if (q && Math.hypot(q.x - p.x, q.z - p.z) < 0.05) { if (p.way >= 0) Object.assign(q, { way: p.way, seg: p.seg, dir: p.dir }); continue; }
      out.push({ ...p });
    }
  }
  return out;
}

/** Resample to ≤ step m spacing; y interpolated only when both ends are on a deck. */
export function densify(points, step = 2) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const b = points[i];
    if (i === 0) { out.push({ ...b }); continue; }
    const a = points[i - 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const y = Number.isFinite(a.y) && Number.isFinite(b.y) ? a.y + (b.y - a.y) * t : k === n ? b.y : NaN;
      out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y, way: b.way, seg: b.seg, dir: b.dir, area: b.area });
    }
  }
  // cumulative arc length
  let s = 0;
  for (let i = 0; i < out.length; i++) {
    if (i) s += Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
    out[i].s = s;
  }
  return out;
}

const parkedAt = new WeakMap();
/** The outlines of the parked cars and motorbikes of a world by 8 m cells */
function parkedCells(world) {
  let c = parkedAt.get(world);
  if (c && c.n === world.polys.length) return c.cells;
  // (w20u) and the posts on the refuges: small squares, passed on the right with room for the refuge itself
  const cells = new Map();
  for (const p of world.polys) if (p.id === 'car' || p.id === 'moto') {
    for (let i = Math.floor(p.minX / 8); i <= Math.floor(p.maxX / 8); i++) for (let j = Math.floor(p.minZ / 8); j <= Math.floor(p.maxZ / 8); j++) { const k = `${i},${j}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(p); }
  }
  for (const [x, z] of world.refugeposts ?? []) { const p = { ring: [x - 0.1, z - 0.1, x + 0.1, z - 0.1, x + 0.1, z + 0.1, x - 0.1, z + 0.1], post: true }, k = `${Math.floor(x / 8)},${Math.floor(z / 8)}`; (cells.get(k) ?? cells.set(k, []).get(k)).push(p); }
  parkedAt.set(world, c = { n: world.polys.length, cells });
  return cells;
}

/**
 * A dense route led past the cars parked beside it: the map's line runs down the middle of a street, between two kerbs, and where cars stand on one side only a rider keeps to the middle
 * of what is left. Each point gives way (also to a post on a refuge, w20u) as little as leaves `room` m to a car on either side (half the gap where two stand nearer), at most `far`, and the points before and after it follow.
 */
export function aside(points, world, room = 0.95, far = 2.2) {
  const cells = parkedCells(world), n = points.length;
  if (!cells.size || n < 3) return points;
  const lo = new Float64Array(n).fill(-Infinity), hi = new Float64Array(n).fill(Infinity), N = new Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l < 1e-3) { N[i] = N[i - 1] ?? [0, 0]; continue; }           // (where it turns back)
    const dx = (b.x - a.x) / l, dz = (b.z - a.z) / l, seen = new Set();
    N[i] = [-dz, dx];
    for (let u = Math.floor((p.x - 4) / 8); u <= Math.floor((p.x + 4) / 8); u++) for (let v = Math.floor((p.z - 4) / 8); v <= Math.floor((p.z + 4) / 8); v++) for (const c of cells.get(`${u},${v}`) ?? []) {
      if (seen.has(c)) continue; seen.add(c);
      // the part of it within 1.4 m before or behind the point: from where to where it stands beside the line
      let from = Infinity, to = -Infinity;
      for (let k = 0, m = c.ring.length - 2; k < c.ring.length; m = k, k += 2) {
        const s0 = (c.ring[m] - p.x) * dx + (c.ring[m + 1] - p.z) * dz, s1 = (c.ring[k] - p.x) * dx + (c.ring[k + 1] - p.z) * dz, t0 = (c.ring[m + 1] - p.z) * dx - (c.ring[m] - p.x) * dz, t1 = (c.ring[k + 1] - p.z) * dx - (c.ring[k] - p.x) * dz;
        for (const s of [s0, -1.4, 1.4]) { if (s < Math.min(s0, s1) - 1e-9 || s > Math.max(s0, s1) + 1e-9 || Math.abs(s) > 1.4 + 1e-9) continue; const f = Math.abs(s1 - s0) < 1e-9 ? 0 : (s - s0) / (s1 - s0), t = t0 + (t1 - t0) * f; from = Math.min(from, t); to = Math.max(to, t); }
      }
      if (to < from) continue;
      if (c.post && Math.abs(from + to) < 1) lo[i] = Math.max(lo[i], to + 1.4);
      else if (from + to > 0) hi[i] = Math.min(hi[i], from - room); else lo[i] = Math.max(lo[i], to + room);
    }
    if (lo[i] > hi[i]) lo[i] = hi[i] = (lo[i] + hi[i]) / 2;
    lo[i] = Math.min(lo[i], far); hi[i] = Math.max(hi[i], -far);
    if (lo[i] > 0 || hi[i] < 0) any = true;
  }
  if (!any) return points;
  let d = Array.from({ length: n }, (_, i) => Math.min(Math.max(0, lo[i]), hi[i]));
  for (let k = 0; k < 12; k++) d = d.map((v, i) => (i === 0 || i === n - 1 ? v : Math.min(Math.max((d[i - 1] + 2 * v + d[i + 1]) / 4, lo[i]), hi[i])));
  return points.map((p, i) => (Math.abs(d[i]) < 0.02 ? p : { ...p, x: p.x + N[i][0] * d[i], z: p.z + N[i][1] * d[i] }));
}

/** Off-road straight segment (way −1). */
export function offroad(a, b, y = NaN) {
  return [pt(a.x, a.z, a.y ?? NaN), pt(b.x, b.z, y)];
}
