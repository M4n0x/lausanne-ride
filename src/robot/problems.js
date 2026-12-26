// Problem records, owner suggestions and clustering for the robot cyclist. Node-safe.
//
// A problem record (one detection):
//   { cat, x, z, y, heading, speed, speedHist: [m/s …, oldest first, 0.5 s apart], t, run, route,
//     onWay, lateral, way: { id, name, kind, piece } | null, blocker: { type, kind?, id?, height?, grade? },
//     hard, owner }
// Categories: stuck | wall-on-way | ledge | fall-through | water | unclimbable
// Owners:     buildings | roads | bridges | props | trees | docks | terrain | physics

export const CATEGORIES = ['wall-on-way', 'ledge', 'fall-through', 'water', 'unclimbable', 'stuck'];
export const OWNERS = ['buildings', 'roads', 'bridges', 'props', 'trees', 'docks', 'terrain', 'physics'];

/** Suggested owner for a problem record. */
export function ownerFor(p) {
  const b = p.blocker || {};
  const way = p.way || {};
  if (b.type === 'collider') {
    const id = String(b.id ?? '');
    if (b.kind === 'building') return 'buildings';
    if (b.kind === 'railing') return 'bridges';
    if (b.kind === 'tree') return 'trees';
    if (b.kind === 'dock') return 'docks';
    if (b.kind === 'bounds') return 'roads';
    if (id.includes('/pier') || id.includes('/abutment')) return 'bridges';
    return 'props'; // walls / fences / posts / fountains
  }
  switch (p.cat) {
    case 'ledge': return b.deck ? 'bridges' : 'terrain';
    case 'unclimbable': return way.kind === 'steps' ? 'physics' : b.deck ? 'bridges' : 'terrain';
    case 'water': return way.bridge || b.deck ? 'bridges' : 'terrain';
    case 'fall-through':
      if (b.type === 'inside-solid') return b.kind === 'building' ? 'buildings' : b.deck ? 'bridges' : 'props';
      return b.deck ? 'bridges' : 'physics';
    default: return b.deck ? 'bridges' : 'physics';
  }
}

const SEVERITY = { 'fall-through': 3, water: 2.5, 'wall-on-way': 2, ledge: 2, stuck: 1.5, unclimbable: 1 };

/** Is this record worth a fixer's time (on a way, or a world bug anywhere)? */
export function isActionable(p) {
  if (p.cat === 'fall-through') return true;
  if (p.soft) return false;
  return p.onWay;
}

/**
 * Greedy spatial clustering (radius m, same level ±3 m). Returns clusters ranked by the number of
 * distinct routes they block, then hard stops, then severity.
 */
export function clusterProblems(problems, radius = 6) {
  const clusters = [];
  const CELL = radius;
  const grid = new Map();
  const k = (ix, iz) => `${ix},${iz}`;
  for (const p of problems) {
    const [X, Z] = spot(p);
    const ix = Math.floor(X / CELL), iz = Math.floor(Z / CELL);
    let best = null, bd = radius;
    for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
      for (const c of grid.get(k(ix + ox, iz + oz)) || []) {
        const d = Math.hypot(c.x - X, c.z - Z);
        if (d <= bd && Math.abs(c.y - p.y) < 3) { bd = d; best = c; }
      }
    }
    if (!best) {
      best = { x: X, z: Z, y: p.y, items: [] };
      clusters.push(best);
      const key = k(ix, iz);
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(best);
    }
    best.items.push(p);
  }
  const out = clusters.map((c) => summarize(c));
  out.sort((a, b) => b.score - a.score || b.count - a.count || a.x - b.x || a.z - b.z);
  out.forEach((c, i) => { c.rank = i + 1; });
  return out;
}

/** Spots within `radius` m of a place where something real stands across that way (exclude list, `places`: [{ at, way, why }]) are known: they
 *  stay in the report with their reason, but are no work for anybody. Another way stopped there, or another place on the same way, still counts. */
export function markKnown(clusters, places, radius = 3) {
  for (const c of clusters) {
    const p = places.find((q) => Math.hypot(q.at[0] - c.x, q.at[1] - c.z) <= radius && c.ways.length > 0 && c.ways.every((w) => w.id === q.way));
    if (p && c.cat !== 'fall-through' && c.cat !== 'water') { c.known = p.why; c.actionable = false; }
  }
  return clusters;
}

/** Where the problem is: the blocker's crossing with the route if known, else the bike. */
export function spot(p) {
  const b = p.blocker || {};
  return Number.isFinite(b.x) && Number.isFinite(b.z) ? [b.x, b.z] : [p.x, p.z];
}

function mode(list, f) {
  const m = new Map();
  for (const x of list) { const v = f(x); if (v === undefined || v === null) continue; m.set(v, (m.get(v) || 0) + 1); }
  let best = null, bc = 0;
  for (const [v, c] of m) if (c > bc) { best = v; bc = c; }
  return best;
}

function summarize(c) {
  const items = c.items;
  const core = items.filter((p) => !p.soft);
  const pool = core.length ? core : items;
  const cats = {};
  for (const p of items) cats[p.cat] = (cats[p.cat] || 0) + 1;
  const pc = {};
  for (const p of pool) pc[p.cat] = (pc[p.cat] || 0) + 1 + (SEVERITY[p.cat] || 0) * 1e-3;
  const cat = Object.entries(pc).sort((a, b) => b[1] - a[1])[0][0];
  const inCat = pool.filter((p) => p.cat === cat);
  const rep = [...inCat].sort((a, b) => (b.hard - a.hard) || (b.onWay - a.onWay) || (Number.isFinite(b.blocker?.x) - Number.isFinite(a.blocker?.x)))[0];
  const bk = (p) => `${p.blocker?.type}:${p.blocker?.kind ?? ''}`;
  const owner = mode(inCat.filter((p) => bk(p) === bk(rep)), (p) => p.owner) || rep.owner;
  const routes = new Set(items.filter((p) => !p.soft).map((p) => `${p.run}:${p.route}`));
  const allRoutes = new Set(items.map((p) => `${p.run}:${p.route}`));
  const hard = items.filter((p) => p.hard).length;
  const actionable = items.some(isActionable);
  const blockerKey = (p) => {
    const b = p.blocker || {};
    return b.type === 'collider' ? `${b.kind}:${b.id}` : b.type === 'step' ? `step ${b.height?.toFixed?.(2)} m` : b.type === 'slope' ? `grade ${b.grade?.toFixed?.(2)}` : b.type;
  };
  const blockers = {};
  for (const p of items) { const kk = blockerKey(p); blockers[kk] = (blockers[kk] || 0) + 1; }
  const ways = new Map();
  for (const p of items) if (p.way) ways.set(p.way.id, { id: p.way.id, name: p.way.name, kind: p.way.kind });
  const n = items.length;
  const x = items.reduce((s, p) => s + spot(p)[0], 0) / n, z = items.reduce((s, p) => s + spot(p)[1], 0) / n;
  const y = items.reduce((s, p) => s + p.y, 0) / n;
  const stepsOnly = items.every((p) => p.way?.kind === 'steps');
  const sev = SEVERITY[cat] ?? 1;
  const score = (actionable ? 1000 : 0) + routes.size * 10 * sev * (stepsOnly && cat === 'unclimbable' ? 0.3 : 1) + hard * 2 + allRoutes.size * 0.5 + n * 0.1;
  return {
    rank: 0, cat, owner, x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(2),
    heading: +rep.heading.toFixed(3), count: n, routes: routes.size, seenBy: allRoutes.size, hard, actionable, stepsOnly,
    score: +score.toFixed(2), categories: cats, blocker: rep.blocker, blockers,
    ways: [...ways.values()], runs: [...new Set(items.map((p) => p.run))],
    sample: strip(rep),
    occurrences: items.slice(0, 8).map((p) => [p.x, p.z, p.heading, p.run, p.route, p.cat]),
  };
}

function strip(p) {
  const { cat, x, z, y, heading, speed, speedHist, t, run, route, onWay, lateral, way, blocker, hard, owner, soft, sinceTeleport, moveSpeed } = p;
  return { cat, x, z, y, heading, speed, moveSpeed, speedHist, t, run, route, onWay, lateral, way, blocker, hard, owner, soft: !!soft, sinceTeleport };
}

/** Counts per category / owner over clusters. */
export function tally(clusters, filter = () => true) {
  const byCat = {}, byOwner = {};
  for (const c of clusters) {
    if (!filter(c)) continue;
    byCat[c.cat] = (byCat[c.cat] || 0) + 1;
    byOwner[c.owner] = (byOwner[c.owner] || 0) + 1;
  }
  return { byCat, byOwner };
}
