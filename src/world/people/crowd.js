// Crowd behaviour for the people layer. Owner: people agent. Node-safe (no three; camera planes passed in).
//
// Walkers move along the walk network of people.bin.gz (pipeline/people/build.py): pavements, crossings,
// steps, squares (5 m free-walk grids). At each node they pick the next edge by local density and a
// preference for going straight; they keep to the right of the path's width, sometimes walk in pairs, and
// now and then stop to look around. Seated / standing people fill anchors (bench seats, café chairs, bus
// stops, chatting groups on squares) near the focus. Everything lives within RADIUS of ctx.focus; people are
// spawned out of view (except on the first fill) and recycled when out of range or, out of view, at random
// to keep the density where the data says. Near a stopped bus (traffic layer `busesNear`), people waiting at
// the stop walk to its doors and board, and passengers alight and walk off.
// The bike: people ahead of an approaching bike step aside (and pause when it is close). Never colliders.
import { shut } from '../europe/square-plan.js';

export const RADIUS = 250;         // m around ctx.focus
export const ANCHOR_RADIUS = 170;  // seated / standing people within this
export const ANCHOR_SHARE = 0.42;  // at most this share of the pool is seated / standing
export const CELL = 40;
const UNIT = 0.1;
const TAU = Math.PI * 2;
const M = { OFF: 0, WALK: 1, STAND: 2, SIT: 3, BOARD: 4 };
export const DYN_ANCHORS = 120;
export const MODES = M;
const SEAT_Y = 0.47;               // m: top of the seats (props) and the underside of a seated person at scale 1
const ANCHOR = { BENCH: 0, CAFE: 1, STOP: 2, GROUP: 3, CAFE3: 4 };
const PHONE_BIT = 1 << 15; // looks.js BIT.PHONE

/** Parse people.bin(.gz already gunzipped) → typed arrays + adjacency + spatial cells. */
export function parsePeople(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const magic = String.fromCharCode(u8[0], u8[1], u8[2], u8[3]);
  if (magic !== 'PPL1') throw new Error('people.bin: bad magic ' + magic);
  const nn = dv.getUint32(8, true), ne = dv.getUint32(12, true), na = dv.getUint32(16, true);
  const unit = dv.getFloat32(20, true) || UNIT;
  let o = 24;
  const nx = new Float32Array(nn), nz = new Float32Array(nn), ny = new Float32Array(nn);
  for (let i = 0; i < nn; i++, o += 6) {
    nx[i] = dv.getInt16(o, true) * unit; nz[i] = dv.getInt16(o + 2, true) * unit;
    const y = dv.getUint16(o + 4, true); ny[i] = y ? 300 + y / 100 : 0;
  }
  const ea = new Uint32Array(ne), eb = new Uint32Array(ne), ep = new Float32Array(ne), ek = new Uint8Array(ne), ehw = new Float32Array(ne), el = new Float32Array(ne);
  for (let i = 0; i < ne; i++, o += 12) {
    ea[i] = dv.getUint32(o, true); eb[i] = dv.getUint32(o + 4, true);
    ep[i] = dv.getUint16(o + 8, true) / 1000; ek[i] = u8[o + 10]; ehw[i] = u8[o + 11] / 10;
    el[i] = Math.max(0.05, Math.hypot(nx[eb[i]] - nx[ea[i]], nz[eb[i]] - nz[ea[i]]));
  }
  // + DYN_ANCHORS spare slots for waiting spots learned at run time (where buses really halt)
  const ac = na + DYN_ANCHORS;
  const ax = new Float32Array(ac), az = new Float32Array(ac), ay = new Float32Array(ac), ah = new Float32Array(ac), at = new Uint8Array(ac), ao = new Float32Array(ac), ab = new Float32Array(ac);
  for (let i = 0; i < na; i++, o += 10) {
    ax[i] = dv.getInt16(o, true) * unit; az[i] = dv.getInt16(o + 2, true) * unit;
    const y = dv.getUint16(o + 4, true); ay[i] = y ? 300 + y / 100 : 0;
    ah[i] = (u8[o + 6] / 256) * TAU; at[i] = u8[o + 7]; ao[i] = u8[o + 8] / 255; ab[i] = u8[o + 9] / 255;
  }
  // adjacency (CSR); lines that lead into a bed or a shelter built since they were drawn are walked no more (w19: Place de l'Europe)
  const gone = new Uint8Array(ne); for (let i = 0; i < ne; i++) if (!ny[ea[i]] && shut(nx[ea[i]], nz[ea[i]], nx[eb[i]], nz[eb[i]])) { gone[i] = 1; ep[i] = 0; }
  const deg = new Uint32Array(nn + 1);
  for (let i = 0; i < ne; i++) if (!gone[i]) { deg[ea[i] + 1]++; deg[eb[i] + 1]++; }
  for (let i = 0; i < nn; i++) deg[i + 1] += deg[i];
  const adj = new Uint32Array(ne * 2), fill = deg.slice(0, nn);
  for (let i = 0; i < ne; i++) if (!gone[i]) { adj[fill[ea[i]]++] = i; adj[fill[eb[i]]++] = i; }
  // spatial cells (edges by midpoint, anchors by position)
  const cells = new Map();
  const key = (x, z) => (Math.floor(x / CELL) + 512) * 4096 + (Math.floor(z / CELL) + 512);
  const cellOf = (k) => { let c = cells.get(k); if (!c) { c = { edges: [], cum: [], w: 0, anchors: [] }; cells.set(k, c); } return c; };
  for (let i = 0; i < ne; i++) {
    if (gone[i]) continue;
    const c = cellOf(key((nx[ea[i]] + nx[eb[i]]) / 2, (nz[ea[i]] + nz[eb[i]]) / 2));
    c.w += ep[i]; c.edges.push(i); c.cum.push(c.w);
  }
  for (let i = 0; i < na; i++) cellOf(key(ax[i], az[i])).anchors.push(i);
  return {
    nodes: { n: nn, x: nx, z: nz, y: ny },
    edges: { n: ne, a: ea, b: eb, ppl: ep, kind: ek, hw: ehw, len: el },
    anchors: { n: na, cap: ac, x: ax, z: az, y: ay, h: ah, type: at, occ: ao, busy: ab },
    adjStart: deg, adj, cells, key, cellOf,
  };
}

/**
 * Bench sitters sit where the benches are: the seats in the data were cut from an earlier props.json. A seat without
 * its bench moves to the nearest bench with room (≤ 40 m), else nobody sits there. benches: [{ x, z, heading }].
 */
export function seatOnBenches(net, benches, getHeight) {
  const A = net.anchors, seats = [], grid = new Map(), cell = (x, z) => Math.round(x) * 8192 + Math.round(z);
  for (const b of benches) for (const s of [-0.5, 0.5]) {
    const q = { x: b.x + s * Math.cos(b.heading), z: b.z + s * Math.sin(b.heading), b, free: true };
    seats.push(q); const k = cell(q.x, q.z); (grid.get(k) || grid.set(k, []).get(k)).push(q);
  }
  const lost = [];
  for (let a = 0; a < A.n; a++) {
    if (A.type[a] !== ANCHOR.BENCH) continue;
    let hit = null;
    for (let i = -1; i <= 1 && !hit; i++) for (let j = -1; j <= 1 && !hit; j++) {
      hit = (grid.get(cell(A.x[a] + i, A.z[a] + j)) || []).find((q) => q.free && Math.hypot(q.x - A.x[a], q.z - A.z[a]) < 0.15 && Math.cos(q.b.heading - A.h[a]) > 0.99);
    }
    if (hit) hit.free = false; else lost.push(a);
  }
  const room = seats.filter((q) => q.free);
  let moved = 0;
  for (const a of lost) {
    let best = null, bd = 40;
    for (const q of room) { const d = Math.hypot(q.x - A.x[a], q.z - A.z[a]); if (q.free && d < bd) { bd = d; best = q; } }
    if (!best) { A.occ[a] = -1; continue; }
    best.free = false; moved++;
    const from = net.cells.get(net.key(A.x[a], A.z[a])).anchors; from.splice(from.indexOf(a), 1);
    A.x[a] = best.x; A.z[a] = best.z; A.h[a] = ((best.b.heading % TAU) + TAU) % TAU; A.y[a] = getHeight(best.b.x, best.b.z);
    net.cellOf(net.key(best.x, best.z)).anchors.push(a);
  }
  return { moved, dropped: lost.length - moved };
}

const hash = (i, s = 0) => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

/**
 * createCrowd(ctx, buf, { cap, clips, stride, makeLook }) → crowd (arrays read by render.js) with
 * update(dt, ctx, view?) where view = { planes: Float32Array(24) } | null (frustum for out-of-view spawning).
 */
/** stride(look) = metres of one walk cycle at scale 1. */
export function createCrowd(ctx, buf, { cap = 600, guests = 0, clips, stride = () => 1.4, makeLook, seed = 1, benches = null } = {}) {
  const net = parsePeople(buf);
  if (benches) seatOnBenches(net, benches, (x, z) => ctx.heightfield.getHeight(x, z));
  const { nodes: N, edges: E, anchors: A } = net;
  const hf = ctx.heightfield;
  const groundY = (x, z) => (hf ? hf.getHeight(x, z) : 372) + 0.06;
  // Walkable surface under the body: bridge decks / footbridges from the collision world (the layer people are on
  // is picked by yRef, their current feet height), else the terrain. Never registers colliders, read only.
  const col = ctx.collision, gOut = {}, cOut = {};
  const deckTop = (x, z) => { const r = col.groundAt(x, z, Infinity, gOut); return r.onDeck ? r.y : NaN; };
  const ground = (x, z, yRef) => {
    const t = hf ? hf.getHeight(x, z) : 372;
    if (col?.groundAt) {
      // yRef = deck height from the data (bridges); NaN on terrain walkways, where the walkable top is the highest
      // surface up to 1.8 m above the terrain (raised terraces, perrons, platforms; never a footbridge overhead)
      const fin = Number.isFinite(yRef);
      const r = col.groundAt(x, z, fin ? yRef + 0.3 : t + 1.2, gOut);
      if (Number.isFinite(r.y)) {
        const y0 = r.y;
        if (r.onDeck && y0 > t + 0.4 && y0 > (fin ? yRef : t) + 0.4) {
          // a steep deck piece is a lift shaft / stair flight in the data (the Passerelle du Grand-Pont drops 14 m
          // in 3 m at its pillar): not walked on. Steep = deck on both sides, > 1 m apart over 1 m.
          const ax = deckTop(x + 0.5, z), bx = deckTop(x - 0.5, z), az = deckTop(x, z + 0.5), bz = deckTop(x, z - 0.5);
          if (Math.abs(ax - bx) > 1.0 || Math.abs(az - bz) > 1.0) return t + 0.06;
          return y0 + 0.02;
        }
        return y0 + (r.onDeck ? 0.02 : 0.06);
      }
    }
    return t + 0.06;
  };
  // Stair flights drawn by the roads layer (roads/build.js stairs()): every tread is level at the highest ground
  // across the flight (edges, quarter points, centre) of its two boundaries, so on a cross-slope the treads stand
  // well above the terrain under the path line (QA flon-w12-24: walkers waist-deep in the stairs below Bel-Air).
  // Walkers on a steps edge stand on that tread height. Stair half width = walk half width + 0.3 (build.py), at
  // least 1.1 m: 571 of 587 flights are 2.2 m wide, and lanes narrowed off a façade can have half width 0.
  const TREAD_F = [-1, -0.5, 0, 0.5, 1];
  const treadY = (e, x, z) => {
    const ax = N.x[E.a[e]], az = N.z[E.a[e]], L = E.len[e];
    const tx = (N.x[E.b[e]] - ax) / L, tz = (N.z[E.b[e]] - az) / L, W = Math.max(1.1, E.hw[e] + 0.3);
    const s = Math.max(0, Math.min(L, (x - ax) * tx + (z - az) * tz));
    let m = -Infinity;
    for (let k = -1; k <= 1; k += 2) {
      const px = ax + tx * (s + 0.16 * k), pz = az + tz * (s + 0.16 * k);
      for (let f = 0; f < 5; f++) m = Math.max(m, hf.getHeight(px - tz * W * TREAD_F[f], pz + tx * W * TREAD_F[f]));
    }
    return m + 0.026;
  };

  const n = cap, all = cap + guests; // guests: the last places, filled by index.js, never by the crowd
  const c = {
    n: all, live: 0, counts: { walking: 0, standing: 0, sitting: 0, boarding: 0, boarded: 0, alighted: 0, busesSeen: 0 },
    active: new Uint8Array(all), mode: new Uint8Array(all),
    x: new Float32Array(all), y: new Float32Array(all), z: new Float32Array(all), h: new Float32Array(all), s: new Float32Array(all),
    animA: new Float32Array(all * 4), animB: new Float32Array(all * 4), look0: new Float32Array(all * 4), look1: new Float32Array(all * 4),
  };
  // per person state
  const edge = new Int32Array(n), dir = new Int8Array(n), dist = new Float32Array(n), lat = new Float32Array(n), latT = new Float32Array(n);
  const speed = new Float32Array(n), base = new Float32Array(n), pause = new Float32Array(n), leader = new Int32Array(n).fill(-1);
  const dodX = new Float32Array(n), dodZ = new Float32Array(n), sepX = new Float32Array(n), sepZ = new Float32Array(n);
  const wallX = new Float32Array(n), wallZ = new Float32Array(n), anchor = new Int32Array(n).fill(-1);
  const clipA = new Uint8Array(n), phA = new Float32Array(n), phB = new Float32Array(n), wB = new Float32Array(n);
  const hT = new Float32Array(n), tgtX = new Float32Array(n), tgtZ = new Float32Array(n), followDs = new Float32Array(n), followDl = new Float32Array(n);
  const elderly = new Uint8Array(n), recycle = new Uint8Array(n), spawnDens = new Float32Array(n);
  let curView = null;
  const cycle = new Float32Array(n).fill(1.4); // m per walk cycle, by look
  const CLIP = ['walk', 'idle', 'phone', 'chat', 'sit', 'sitTable'].map((k) => clips[k]);
  const CI = { walk: 0, idle: 1, phone: 2, chat: 3, sit: 4, sitTable: 5 };
  const LOOP = [1, 9, 10, 6.5, 8, 7];
  const free = [];
  for (let i = n - 1; i >= 0; i--) free.push(i);
  const anchorPerson = new Int32Array(A.cap ?? A.n).fill(-1);
  const anchorCool = new Float32Array(A.cap ?? A.n); // seconds until a vacated anchor may refill
  let rnd = seed >>> 0 || 1;
  const rand = () => { rnd = (rnd + 0x6d2b79f5) >>> 0; let t = rnd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let lookSeq = 1 + Math.floor(hash(seed) * 1e6);
  let firstFill = true;
  let time = 0;

  // ---------------------------------------------------------------- appearance
  function dress(i, lookSeed, shopping) {
    const L = makeLook(lookSeed, { shopping });
    c.look0.set(L.look0, i * 4); c.look1.set(L.look1, i * 4);
    cycle[i] = stride(L) * L.scale;
    c.s[i] = L.scale; base[i] = L.speed; elderly[i] = L.elderly ? 1 : 0;
  }
  function alloc() { const i = free.pop(); if (i === undefined) return -1; c.active[i] = 1; c.live++; leader[i] = -1; anchor[i] = -1; dodX[i] = dodZ[i] = sepX[i] = sepZ[i] = wallX[i] = wallZ[i] = 0; wB[i] = 0; pause[i] = 0; return i; }
  function release(i) {
    if (!c.active[i]) return;
    if (anchor[i] >= 0) { anchorPerson[anchor[i]] = -1; anchor[i] = -1; }
    c.active[i] = 0; c.mode[i] = M.OFF; c.live--; free.push(i);
    for (let j = 0; j < n; j++) if (leader[j] === i) leader[j] = -1;
  }

  // ---------------------------------------------------------------- spawning walkers
  let cellList = [], cellCum = [], cellTotal = 0, cellFx = NaN, cellFz = NaN;
  let anchorList = [];
  let effR = RADIUS;
  function refreshCells(fx, fz) {
    cellList = []; cellCum = []; cellTotal = 0; anchorList = [];
    const r = Math.ceil(RADIUS / CELL);
    const cx = Math.floor(fx / CELL), cz = Math.floor(fz / CELL);
    const found = [];
    for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      const mx = (cx + i + 0.5) * CELL, mz = (cz + j + 0.5) * CELL;
      const d = Math.hypot(mx - fx, mz - fz);
      if (d > RADIUS + CELL * 0.7) continue;
      const cell = net.cells.get((cx + i + 512) * 4096 + (cz + j + 512));
      if (!cell) continue;
      // people far away are a few pixels tall: thin them out (keeps the near streets full within the cap)
      const fall = d < 75 ? 1 : Math.max(0.12, 1 - (d - 75) / 190);
      found.push([d, cell, cell.w * fall]);
      if (d < ANCHOR_RADIUS + CELL) for (const a of cell.anchors) anchorList.push(a);
    }
    const ad = new Map(anchorList.map((a) => [a, Math.hypot(A.x[a] - fx, A.z[a] - fz)]));
    anchorList.sort((p, q) => ad.get(p) - ad.get(q));
    // in very busy places shrink the walker radius so the pool fills the near streets first
    found.sort((a, b) => a[0] - b[0]);
    const capW = n * (1 - ANCHOR_SHARE * 0.6);
    effR = RADIUS;
    for (const [d, cell, w] of found) {
      if (cellTotal > capW && d > 130) { effR = d; break; }
      if (w > 0) { cellTotal += w; cellList.push(cell); cellCum.push(cellTotal); }
    }
    cellFx = fx; cellFz = fz;
    c.counts.expected = Math.round(cellTotal);
    c.counts.radius = Math.round(effR);
  }
  function pickEdge() {
    if (!cellTotal) return -1;
    const t = rand() * cellTotal;
    let lo = 0, hi = cellCum.length - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cellCum[m] < t) lo = m + 1; else hi = m; }
    const cell = cellList[lo];
    const u = rand() * cell.w;
    let a = 0, b = cell.cum.length - 1;
    while (a < b) { const m = (a + b) >> 1; if (cell.cum[m] < u) a = m + 1; else b = m; }
    return cell.edges[a];
  }
  function edgePos(e, d, s, l, out) {
    const a = d > 0 ? E.a[e] : E.b[e], b = d > 0 ? E.b[e] : E.a[e];
    const L = E.len[e], t = Math.min(1, Math.max(0, s / L));
    const dx = (N.x[b] - N.x[a]) / L, dz = (N.z[b] - N.z[a]) / L;
    out[0] = N.x[a] + (N.x[b] - N.x[a]) * t - dz * l; // right of travel: (−dz, dx) with x east / z south
    out[1] = N.z[a] + (N.z[b] - N.z[a]) * t + dx * l;
    out[2] = Math.atan2(dx, -dz);
    const ya = N.y[a], yb = N.y[b];
    out[3] = ya || yb ? (ya || groundY(N.x[a], N.z[a]) - 0.06) + ((yb || groundY(N.x[b], N.z[b]) - 0.06) - (ya || groundY(N.x[a], N.z[a]) - 0.06)) * t + 0.05 : NaN;
    return out;
  }
  const tmp = new Float64Array(4);
  function inView(x, z, y, view, fx, fz) {
    if (!view) return false;
    const P = view.planes;
    const yy = y + 0.9;
    for (let k = 0; k < 6; k++) if (P[k * 4] * x + P[k * 4 + 1] * yy + P[k * 4 + 2] * z + P[k * 4 + 3] < -1.2) return false;
    return Math.hypot(x - view.cx, z - view.cz) < 140;
  }
  function laneFor(e, d) {
    const hw = E.hw[e];
    // keep right a little; wide streets / squares spread people out
    return Math.max(-hw, Math.min(hw, (0.25 + (rand() - 0.5) * 1.4) * hw + (hw > 1.5 ? (rand() - 0.5) * hw : 0)));
  }
  function spawnWalker(view) {
    for (let tries = 0; tries < 8; tries++) {
      const e = pickEdge();
      if (e < 0) return -1;
      if (steep[e]) continue;
      const d = rand() < 0.5 ? 1 : -1, s = rand() * E.len[e], l = laneFor(e, d);
      edgePos(e, d, s, l, tmp);
      const y = ground(tmp[0], tmp[1], tmp[3]);
      if (!firstFill && inView(tmp[0], tmp[1], y, view)) continue;
      if (view && Math.hypot(tmp[0] - view.cx, tmp[1] - view.cz) < 6) continue; // not on top of the camera
      const i = alloc();
      if (i < 0) return -1;
      c.mode[i] = M.WALK; edge[i] = e; dir[i] = d; dist[i] = s; lat[i] = latT[i] = l; spawnDens[i] = dens(e); recycle[i] = 0;
      const busy = E.ppl[e] / E.len[e];
      dress(i, lookSeq++, busy > 0.04 ? 0.12 : 0.05);
      speed[i] = base[i] * (E.kind[e] === 2 ? 0.7 : 1);
      c.x[i] = tmp[0]; c.z[i] = tmp[1]; c.y[i] = y; c.h[i] = hT[i] = tmp[2];
      clipA[i] = CI.walk; phA[i] = rand(); phB[i] = rand();
      // a companion walking alongside (couples, friends, parent + child)
      if (rand() < 0.28 && free.length > 4) {
        const j = alloc();
        if (j >= 0) {
          c.mode[j] = M.WALK; leader[j] = i; edge[j] = e; dir[j] = d; dist[j] = s; spawnDens[j] = spawnDens[i]; recycle[j] = 0;
          followDs[j] = (rand() - 0.5) * 0.5; followDl[j] = (l > 0 ? -1 : 1) * (0.55 + rand() * 0.2);
          const child = rand() < 0.22;
          const L = makeLook(lookSeq++, { age: child ? 'child' : undefined });
          c.look0.set(L.look0, j * 4); c.look1.set(L.look1, j * 4); c.s[j] = L.scale; cycle[j] = stride(L) * L.scale; elderly[j] = 0;
          lat[j] = latT[j] = l + followDl[j];
          c.x[j] = tmp[0]; c.z[j] = tmp[1]; c.y[j] = y; c.h[j] = tmp[2];
          clipA[j] = CI.walk; phA[j] = rand();
        }
      }
      return i;
    }
    return -1;
  }

  // ---------------------------------------------------------------- anchors (seated / standing)
  function fillAnchors(view, fx, fz) {
    const maxAnch = Math.floor(n * ANCHOR_SHARE);
    let used = 0;
    for (let i = 0; i < n; i++) if (c.active[i] && anchor[i] >= 0) used++;
    // release anchors out of range
    for (let i = 0; i < n; i++) {
      const a = anchor[i];
      if (!c.active[i] || a < 0 || c.mode[i] === M.BOARD) continue;
      if (Math.hypot(A.x[a] - fx, A.z[a] - fz) > ANCHOR_RADIUS + 25) { release(i); used--; }
    }
    // how many seats / spots want someone right now (walkers leave room for them)
    let want = 0;
    for (const a of anchorList) if (hash(a, 7) <= A.occ[a] && Math.hypot(A.x[a] - fx, A.z[a] - fz) <= ANCHOR_RADIUS) want++;
    anchorsWanted = Math.min(maxAnch, want);
    // occupy anchors in range (deterministic per anchor so revisiting looks the same); nearest first
    for (const a of anchorList) {
      if (anchorPerson[a] >= 0 || anchorCool[a] > time) continue;
      if (hash(a, 7) > A.occ[a]) continue;
      if (Math.hypot(A.x[a] - fx, A.z[a] - fz) > ANCHOR_RADIUS) continue;
      if (used >= maxAnch || free.length < 2) break;
      const y = ground(A.x[a], A.z[a], A.y[a] || NaN);
      if (!firstFill && inView(A.x[a], A.z[a], y, view) && Math.hypot(A.x[a] - fx, A.z[a] - fz) < 90) continue;
      const i = alloc();
      if (i < 0) break;
      anchor[i] = a; anchorPerson[a] = i; used++;
      dress(i, 100000 + a * 13 + (anchorCool[a] > 0 ? Math.floor(time) : 0), 0.06);
      const t = A.type[a];
      const sit = t === ANCHOR.BENCH || t === ANCHOR.CAFE || t === ANCHOR.CAFE3;
      c.mode[i] = sit ? M.SIT : M.STAND;
      const r = hash(a, 3);
      clipA[i] = t === ANCHOR.BENCH ? CI.sit : sit ? (r < 0.6 ? CI.sitTable : CI.sit)
        : t === ANCHOR.GROUP ? (r < 0.6 ? CI.chat : r < 0.85 ? CI.idle : CI.phone)
          : (r < 0.45 ? CI.phone : CI.idle);
      if (clipA[i] === CI.phone) c.look1[i * 4 + 2] += PHONE_BIT; // the phone mesh in the right hand
      phA[i] = hash(a, 5);
      // bench sitters on the level seat: the anchor carries the terrain height at the bench centre (as props places it)
      c.x[i] = A.x[a]; c.z[i] = A.z[a]; c.y[i] = t === ANCHOR.BENCH && A.y[a] ? A.y[a] - 0.03 : sit ? y - 0.09 : y; c.h[i] = hT[i] = A.h[a];
      if (sit) { c.s[i] = Math.max(0.95, Math.min(1.05, c.s[i])); c.y[i] += SEAT_Y * (1 - c.s[i]); c.look1[i * 4 + 2] &= ~3; } // on the furniture whatever their size, bags put away
    }
  }

  // ---------------------------------------------------------------- walking
  // Next edge at a node: probability ∝ walker density of the edge × a preference for going straight;
  // turning back competes with a small weight so walkers tend to stay where the data puts people.
  const steep = new Uint8Array(E.len.length);
  for (let e = 0; e < steep.length; e++) {
    const a = E.a[e], b = E.b[e];
    const ya = N.y[a] || groundY(N.x[a], N.z[a]), yb = N.y[b] || groundY(N.x[b], N.z[b]);
    if (Math.abs(ya - yb) > 1.5 && Math.abs(ya - yb) > 0.75 * E.len[e]) steep[e] = 1;
    // ground steeper than ~30° (QA: walkers climbing the bank under Ruelle du Grand-Pont): on terrain edges that
    // are not stairs, a steep grade keeps walkers off the edge; a steep cross-slope pulls the lanes onto the path line
    if (!hf || N.y[a] || N.y[b]) continue;
    const L = E.len[e], ux = (N.x[b] - N.x[a]) / L, uz = (N.z[b] - N.z[a]) / L;
    if (E.kind[e] !== 2 && L > 1 && Math.abs(ya - yb) > 0.6 * L) steep[e] = 1;
    const off = Math.max(0.6, E.hw[e]);
    let bank = 0;
    for (const t of [0.25, 0.5, 0.75]) {
      const x = N.x[a] + (N.x[b] - N.x[a]) * t, z = N.z[a] + (N.z[b] - N.z[a]) * t, y = hf.getHeight(x, z);
      bank = Math.max(bank, Math.abs(hf.getHeight(x - uz * off, z + ux * off) - y), Math.abs(hf.getHeight(x + uz * off, z - ux * off) - y));
    }
    if (bank > 0.58 * off) E.hw[e] = Math.min(E.hw[e], 0.25);
  }
  const dens = (e) => (steep[e] ? 0 : E.ppl[e] / E.len[e]) + 0.001;
  function nextEdge(i, node, from) {
    const s0 = net.adjStart[node], s1 = net.adjStart[node + 1];
    const inDx = Math.sin(hT[i]), inDz = -Math.cos(hT[i]);
    const cand = nextEdge.cand || (nextEdge.cand = new Int32Array(64)), w = nextEdge.w || (nextEdge.w = new Float32Array(64));
    let tot = 0, k = 0;
    for (let q = s0; q < s1 && k < 63; q++) {
      const e = net.adj[q];
      if (e === from) continue;
      const o = E.a[e] === node ? E.b[e] : E.a[e];
      const dx = (N.x[o] - N.x[node]) / E.len[e], dz = (N.z[o] - N.z[node]) / E.len[e];
      const straight = Math.max(0, dx * inDx + dz * inDz);
      const ww = dens(e) * (0.2 + 2.2 * straight * straight) * (E.kind[e] === 4 ? 0.8 : 1);
      tot += ww; cand[k] = e; w[k] = tot; k++;
    }
    const back = dens(from) * (k ? 0.12 : 1);
    tot += back; cand[k] = from; w[k] = tot; k++;
    const t = rand() * tot;
    for (let q = 0; q < k; q++) if (w[q] >= t) return cand[q];
    return cand[k - 1];
  }

  function walk(i, dt) {
    let e = edge[i];
    if (leader[i] >= 0 && c.active[leader[i]] && c.mode[leader[i]] === M.WALK) {
      const L = leader[i];
      edge[i] = e = edge[L]; dir[i] = dir[L];
      dist[i] = Math.max(0, Math.min(E.len[e], dist[L] + followDs[i]));
      const hw = E.hw[e] + 0.6;
      latT[i] = Math.max(-hw, Math.min(hw, lat[L] + followDl[i]));
      speed[i] = speed[L]; pause[i] = pause[L];
    } else {
      leader[i] = -1;
      if (pause[i] > 0) { pause[i] -= dt; }
      else {
        let s = dist[i] + speed[i] * dt;
        let guard = 0;
        while (s >= E.len[e] && guard++ < 4) {
          s -= E.len[e];
          const node = dir[i] > 0 ? E.b[e] : E.a[e];
          const ne = nextEdge(i, node, e);
          // drifted into a quiet street, out of view: recycle (respawns where the data says people are)
          if (dens(ne) < 0.35 * spawnDens[i] && !inView(c.x[i], c.z[i], c.y[i], curView) && rand() < 0.6) { recycle[i] = 1; break; }
          if (ne === e) dir[i] = -dir[i];
          else { dir[i] = E.a[ne] === node ? 1 : -1; e = ne; }
          edge[i] = e;
          speed[i] = base[i] * (E.kind[e] === 2 ? 0.72 : 1);
          if (Math.abs(latT[i]) > E.hw[e] || rand() < 0.15) latT[i] = laneFor(e, dir[i]);
          // stop for a moment (look at the lake, a shop window, the phone)
          if (rand() < 0.02) { pause[i] = 2 + rand() * 5; phB[i] = rand(); }
          walk.arrived = (walk.arrived || 0) + 1;
        }
        dist[i] = s;
      }
    }
    const dl = latT[i] - lat[i];
    lat[i] += Math.sign(dl) * Math.min(Math.abs(dl), 0.35 * dt);
    edgePos(e, dir[i], dist[i], lat[i], tmp);
    hT[i] = tmp[2];
    settle(i, tmp[0] + dodX[i] + sepX[i], tmp[1] + dodZ[i] + sepZ[i], tmp[3], dt);
  }
  // final body position: keep 0.3 m off walls / props (collision world, re-checked every 3rd frame per person, the
  // offset eased so nobody jitters along a façade), feet on the surface under the body every frame
  let frameNo = 0;
  function settle(i, x, z, yRef, dt) {
    if (col?.collide && (i + frameNo) % 3 === 0) {
      const r = col.collide(x, z, Math.abs(dodX[i]) + Math.abs(dodZ[i]) > 0.2 ? 0.24 : 0.36, c.y[i], cOut); // flatten against the wall for the bike
      const k = Math.min(1, dt * 3 * 6);
      wallX[i] += ((r.hit ? r.dx : 0) - wallX[i]) * k; wallZ[i] += ((r.hit ? r.dz : 0) - wallZ[i]) * k;
    }
    x += wallX[i]; z += wallZ[i];
    if (hf && (sepX[i] || sepZ[i] || dodX[i] || dodZ[i]) && !(yRef > hf.getHeight(x, z) + 0.5)) {
      const ox = sepX[i] + dodX[i], oz = sepZ[i] + dodZ[i], o = Math.hypot(ox, oz);
      const x0 = x - ox, z0 = z - oz;
      if (o > 0.05 && Math.abs(hf.getHeight(x, z) - hf.getHeight(x0, z0)) > 0.58 * o + 0.04) {
        x = x0 + ox * 0.3; z = z0 + oz * 0.3; sepX[i] *= 0.9; sepZ[i] *= 0.9;
      }
    }
    c.x[i] = x; c.z[i] = z;
    c.y[i] = ground(x, z, yRef);
    const e = edge[i];
    if (hf && c.mode[i] === M.WALK && e >= 0 && E.kind[e] === 2 && !Number.isFinite(yRef)) c.y[i] = Math.max(c.y[i], treadY(e, x, z));
  }

  // ---------------------------------------------------------------- personal space
  // Spatial hash of everyone (1.5 m cells). Walkers keep ~0.6 m apart, sidestep to their right for someone in their
  // lane ahead, give standing / sitting people room and keep out of the camera's way (a torso filling the screen).
  const GH = 4096, gHead = new Int32Array(GH), gNext = new Int32Array(n), GC = 2.0;
  const gKey = (ix, iz) => ((Math.imul(ix, 73856093) ^ Math.imul(iz, 19349663)) >>> 0) & (GH - 1);
  function buildGrid() {
    gHead.fill(-1);
    for (let i = 0; i < n; i++) {
      if (!c.active[i]) continue;
      const k = gKey(Math.floor(c.x[i] / GC), Math.floor(c.z[i] / GC));
      gNext[i] = gHead[k]; gHead[k] = i;
    }
  }
  // seats (benches, café chairs) are obstacles even when empty: nobody walks through the slats
  const sHead = new Int32Array(GH).fill(-1), sNext = new Int32Array(A.cap ?? A.n).fill(-1);
  for (let a = 0; a < A.n; a++) {
    const t = A.type[a];
    if (t !== ANCHOR.BENCH && t !== ANCHOR.CAFE && t !== ANCHOR.CAFE3) continue;
    const k = gKey(Math.floor(A.x[a] / GC), Math.floor(A.z[a] / GC));
    sNext[a] = sHead[k]; sHead[k] = a;
  }
  function separate(i, dt, view, P) {
    const x = c.x[i], z = c.z[i], y = c.y[i];
    const fx = Math.sin(hT[i]), fz = -Math.cos(hT[i]);
    let vx = 0, vz = 0;
    const ix = Math.floor(x / GC), iz = Math.floor(z / GC);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (let j = gHead[gKey(ix + a, iz + b)]; j >= 0; j = gNext[j]) {
        if (j === i) continue;
        const rx = x - c.x[j], rz = z - c.z[j], d2 = rx * rx + rz * rz;
        if (d2 > 6.25 || Math.abs(c.y[j] - y) > 1.2) continue;
        const d = Math.sqrt(d2) + 1e-4, still = c.mode[j] !== M.WALK;
        const R = still ? 0.7 : 0.6;
        if (d < R) { const k = (R - d) * (still ? 5 : (leader[i] === j || leader[j] === i ? 7 : 5)) / d; vx += rx * k; vz += rz * k; } // companions too
        const ahead = -(rx * fx + rz * fz);
        const same = !still && Math.sin(hT[j]) * fx - Math.cos(hT[j]) * fz > 0.5; // walking my way: only when close
        if (ahead > 0.05 && ahead < (same ? 0.9 : 2.5)) {
          const side = -(rx * -fz + rz * fx); // their offset to my right
          const w = 0.7 - Math.abs(side);
          if (w > 0) {
            const sg = side > 0.08 ? -1 : 1; // pass on the right unless they are already there
            const k = w * (2.5 - ahead) * 1.05 * sg;
            vx += -fz * k; vz += fx * k;
          }
        }
      }
    }
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      for (let s = sHead[gKey(ix + a, iz + b)]; s >= 0; s = sNext[s]) {
        const rx = x - A.x[s], rz = z - A.z[s], d = Math.hypot(rx, rz) + 1e-4;
        if (d < 0.75) { const k = (0.75 - d) * 6 / d; vx += rx * k; vz += rz * k; }
      }
    }
    if (P) { // the rider and bike, moving or not: keep 1.3 m clear
      const rx = x - P.x, rz = z - P.z, d = Math.hypot(rx, rz) + 1e-4;
      if (d < 1.3) { const k = (1.3 - d) * 4 / d; vx += rx * k; vz += rz * k; }
    }
    if (view && view.cy - y < 2.6) { // the camera (chase / first person): keep 1.4 m away
      const rx = x - view.cx, rz = z - view.cz, d = Math.hypot(rx, rz) + 1e-4;
      if (d < 1.4) { const k = (1.4 - d) * 4 / d; vx += rx * k; vz += rz * k; }
    }
    const v = Math.hypot(vx, vz), vmax = 1.6;
    if (v > vmax) { vx *= vmax / v; vz *= vmax / v; }
    const decay = Math.max(0, 1 - dt * (v > 0.01 ? 0.15 : 0.45));
    sepX[i] = sepX[i] * decay + vx * dt; sepZ[i] = sepZ[i] * decay + vz * dt;
    const m = Math.hypot(sepX[i], sepZ[i]);
    if (m > 1.4) { sepX[i] *= 1.4 / m; sepZ[i] *= 1.4 / m; }
  }

  // ---------------------------------------------------------------- the bike
  function bike(i, dt, P) {
    let tx = 0, tz = 0, stop = false;
    if (P) {
      const rx = c.x[i] - P.x, rz = c.z[i] - P.z;
      const d2 = rx * rx + rz * rz;
      if (d2 < 625 && P.speed > 1.2) {
        const fx = Math.sin(P.heading), fz = -Math.cos(P.heading);
        const along = rx * fx + rz * fz, side = rx * -fz + rz * fx; // side > 0: right of the bike
        // seen from ~2 s ahead (8 m + 1.4 s of travel): step out of the line early, wait at the side when close
        if (along > -0.8 && along < 8 + P.speed * 1.4 && Math.abs(side) < 2.0) {
          const sgn = side >= 0 ? 1 : -1;
          const push = (2.1 - Math.abs(side)) * sgn;
          tx = -fz * push; tz = fx * push;
          if (along < 5 && c.mode[i] === M.WALK) stop = true;
        }
      } else if (d2 < 25 && c.mode[i] === M.WALK && !(Math.abs(P.y - c.y[i]) > 2)) {
        // a standing rider is an obstacle: walk round them, on the side the path already passes. Measured from the
        // path itself (without the step aside), so the way round holds until the bike is behind
        const fx = Math.sin(hT[i]), fz = -Math.cos(hT[i]);
        const px = dodX[i] - rx, pz = dodZ[i] - rz;
        const ahead = px * fx + pz * fz, right = pz * fx - px * fz; // the rider from the walker's path
        const across = Math.abs(Math.sin(P.heading - hT[i]));       // 1: the bike stands across the way
        const room = 0.75 + 0.6 * across - Math.abs(right);
        if (ahead > -1.2 && ahead < 4 && room > 0) {
          const push = right > 0 ? -room : room;
          tx = -fz * push; tz = fx * push;
        }
      }
    }
    // step aside while threatened (~1.3 m/s sideways at most), drift back to the path when clear
    const threat = tx !== 0 || tz !== 0;
    const k = Math.min(1, dt * (threat ? 4.0 : 1.0));
    dodX[i] += ((threat ? tx : 0) - dodX[i]) * k;
    dodZ[i] += ((threat ? tz : 0) - dodZ[i]) * k;
    if (!threat && Math.abs(dodX[i]) + Math.abs(dodZ[i]) < 0.01) dodX[i] = dodZ[i] = 0;
    return stop;
  }

  // ---------------------------------------------------------------- buses (traffic layer)
  const busSeen = new Map(); // key -> time first seen stopped
  const busAlit = new Map(); // key -> time its passengers got off
  // kerb side of a stopped bus: from its centre line through the doors; people across the road don't board
  function kerbSide(b, d, x, z) {
    const nx = d.x - b.x, nz = d.z - b.z, hx = Math.sin(b.heading), hz = -Math.cos(b.heading);
    const s = nx * -hz + nz * hx; // door side of the axis (right > 0)
    const px = x - d.x, pz = z - d.z;
    return (px * -hz + pz * hx) * Math.sign(s || 1) > -1.0;
  }
  // Learned stops: OSM stop poles and the places where tl buses actually halt can be 10–30 m apart (or on the
  // other side of a junction). The first time a bus is seen halted somewhere, waiting spots are added on its
  // kerb side (only where the walk network runs, so never inside a wall); later buses find people waiting there.
  const learned = [];
  function learnStop(b) {
    let mx = 0, mz = 0;
    for (const d of b.doors) { mx += d.x; mz += d.z; }
    mx /= b.doors.length; mz /= b.doors.length;
    for (let k = 0; k < learned.length; k += 2) if (Math.abs(learned[k] - mx) + Math.abs(learned[k + 1] - mz) < 10) return;
    learned.push(mx, mz);
    const hx = Math.sin(b.heading), hz = -Math.cos(b.heading);
    const s = Math.sign((mx - b.x) * -hz + (mz - b.z) * hx || 1), nx = -hz * s, nz = hx * s;
    const face = Math.atan2(-nx, nz); // looking at the road
    for (let k = 0; k < 6 && A.n < A.cap; k++) {
      const along = ((k % 3) - 1) * 2.4 + (hash(learned.length, k) - 0.5) * 0.8, out = 1.7 + Math.floor(k / 3) * 1.1 + hash(k, learned.length) * 0.4;
      const x = mx + hx * along + nx * out, z = mz + hz * along + nz * out;
      if (netDist(x, z) > 3.5) continue;
      const a = A.n++;
      A.x[a] = x; A.z[a] = z; A.y[a] = 0; A.h[a] = face + (hash(a, 3) - 0.5) * 1.0; A.type[a] = ANCHOR.STOP; A.occ[a] = 0.75; A.busy[a] = 0.8;
      anchorPerson[a] = -1; anchorCool[a] = 0;
      const cell = net.cells.get(net.key(x, z));
      if (cell) cell.anchors.push(a);
      anchorList.unshift(a); // ahead of benches and café chairs when the anchor share is full
      c.counts.learnedSpots = (c.counts.learnedSpots || 0) + 1;
    }
  }
  // distance from (x, z) to the nearest walk-network edge (segment) in its cell
  function netDist(x, z) {
    const cell = net.cells.get(net.key(x, z));
    if (!cell) return 1e9;
    let best = 1e9;
    for (const e of cell.edges) {
      const ax = N.x[E.a[e]], az = N.z[E.a[e]], bx = N.x[E.b[e]], bz = N.z[E.b[e]];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      best = Math.min(best, Math.hypot(ax + dx * t - x, az + dz * t - z));
    }
    return best;
  }
  // a spot just outside the door, spread along the bus so a crowd doesn't merge into one point
  function doorTarget(i, b, d) {
    const hx = Math.sin(b.heading), hz = -Math.cos(b.heading);
    const nx = d.x - b.x, nz = d.z - b.z, s = Math.sign(nx * -hz + nz * hx || 1);
    const a = (rand() - 0.5) * 1.0, o = 0.3 + rand() * 0.3;
    tgtX[i] = d.x + hx * a - hz * s * o; tgtZ[i] = d.z + hz * a + hx * s * o;
  }
  let busClock = 0;
  function buses(ctx, fx, fz) {
    const near = ctx.layers?.traffic?.busesNear?.(fx, fz, 180) || [];
    // boarders whose bus has pulled out (doors no longer there): missed it, carry on walking
    const open = [];
    for (const b of near) if (b.stopped && b.doors) for (const d of b.doors) open.push(d.x, d.z);
    for (let i = 0; i < n; i++) {
      if (!c.active[i] || c.mode[i] !== M.BOARD || followDs[i] === 1) continue;
      let ok = false;
      for (let k = 0; k < open.length && !ok; k += 2) ok = Math.abs(open[k] - tgtX[i]) + Math.abs(open[k + 1] - tgtZ[i]) < 3.5;
      if (ok) continue;
      joinNetwork(i);
    }
    if (!near.length) return;
    c.counts.busesSeen = near.length;
    const now = new Set();
    for (const b of near) {
      if (!b.stopped || !b.doors?.length) continue;
      const key = `${Math.round(b.x)},${Math.round(b.z)}`;
      learnStop(b);
      now.add(key);
      const first = !busSeen.has(key);
      if (first) busSeen.set(key, time);
      // boarding: people waiting at a stop within 14 m of a door
      for (let i = 0; i < n; i++) {
        if (!c.active[i] || c.mode[i] !== M.STAND || anchor[i] < 0 || A.type[anchor[i]] !== ANCHOR.STOP) continue;
        let best = 1e9, bd = null;
        for (const d of b.doors) { const dd = Math.hypot(d.x - c.x[i], d.z - c.z[i]); if (dd < best) { best = dd; bd = d; } }
        if (best > 30) continue; // OSM stop pole vs. where the bus actually halts: up to ~30 m apart
        if (!kerbSide(b, bd, c.x[i], c.z[i])) continue; // the stop across the road is for the other direction
        anchorCool[anchor[i]] = time + 40 + 60 * rand();
        anchorPerson[anchor[i]] = -1; anchor[i] = -1;
        doorTarget(i, b, bd);
        c.mode[i] = M.BOARD; clipA[i] = CI.walk; speed[i] = base[i] * 1.1;
      }
      // a few passers-by catch the bus too
      if (b.doorsOpen) {
        let taken = 0;
        for (let i = 0; i < n && taken < 2; i++) {
          if (!c.active[i] || c.mode[i] !== M.WALK || leader[i] >= 0 || hash(i, Math.floor(time / 30)) > 0.35) continue;
          for (const d of b.doors) {
            if (Math.hypot(d.x - c.x[i], d.z - c.z[i]) < 15 && kerbSide(b, d, c.x[i], c.z[i])) {
              c.mode[i] = M.BOARD; doorTarget(i, b, d); speed[i] = base[i] * 1.15; followDs[i] = 0; taken++;
              for (let j = 0; j < n; j++) if (leader[j] === i) { c.mode[j] = M.BOARD; leader[j] = -1; doorTarget(j, b, d); speed[j] = speed[i]; followDs[j] = 0; }
              break;
            }
          }
        }
      }
      // alighting: 0–3 passengers when the bus has just stopped
      if (b.doorsOpen && !busAlit.has(key)) {
        busAlit.set(key, time);
        const k = Math.floor(rand() * 4);
        for (let q = 0; q < k; q++) {
          const d = b.doors[q % b.doors.length];
          const j = alloc();
          if (j < 0) break;
          dress(j, lookSeq++, 0.15);
          // step off toward the pavement (away from the bus centre), then join the network
          const ax = d.x - b.x, az = d.z - b.z;
          const hx = Math.sin(b.heading), hz = -Math.cos(b.heading);
          const sd = ax * -hz + az * hx >= 0 ? 1 : -1;
          c.x[j] = d.x + (rand() - 0.5) * 0.6; c.z[j] = d.z + (rand() - 0.5) * 0.6; c.y[j] = ground(c.x[j], c.z[j], Infinity);
          tgtX[j] = d.x - hz * sd * 3 + hx * (rand() - 0.5) * 4; tgtZ[j] = d.z + hx * sd * 3 + hz * (rand() - 0.5) * 4;
          c.mode[j] = M.BOARD; anchor[j] = -2 - 0; clipA[j] = CI.walk; speed[j] = base[j]; phA[j] = rand();
          followDs[j] = 1; // 1 = alighting (join the network on arrival)
          c.counts.alighted++;
        }
      }
    }
    for (const k of busSeen.keys()) if (!now.has(k)) busSeen.delete(k);
    for (const k of busAlit.keys()) if (!now.has(k)) busAlit.delete(k);
  }
  function nearestNode(x, z) {
    const cell = net.cells.get(net.key(x, z));
    let best = -1, bd = 1e9;
    if (!cell) return -1;
    for (const e of cell.edges) {
      for (const v of [E.a[e], E.b[e]]) { const d = Math.hypot(N.x[v] - x, N.z[v] - z); if (d < bd) { bd = d; best = e; } }
    }
    return best;
  }
  // back onto the walk network from wherever the person stands: nearest edge, projected (no jump; the lateral
  // offset eases back onto the path)
  function joinNetwork(i) {
    const e = nearestNode(c.x[i], c.z[i]);
    if (e < 0) { release(i); return; }
    const d = rand() < 0.5 ? 1 : -1;
    const a = d > 0 ? E.a[e] : E.b[e], b = d > 0 ? E.b[e] : E.a[e];
    const L = E.len[e], ux = (N.x[b] - N.x[a]) / L, uz = (N.z[b] - N.z[a]) / L;
    const px = c.x[i] - N.x[a], pz = c.z[i] - N.z[a];
    c.mode[i] = M.WALK; edge[i] = e; dir[i] = d; anchor[i] = -1; followDs[i] = 0;
    dist[i] = Math.max(0, Math.min(L, px * ux + pz * uz));
    lat[i] = -px * uz + pz * ux;
    latT[i] = Math.max(-E.hw[e], Math.min(E.hw[e], lat[i]));
    spawnDens[i] = dens(e); recycle[i] = 0; speed[i] = base[i];
  }
  function board(i, dt) {
    const dx = tgtX[i] - c.x[i], dz = tgtZ[i] - c.z[i], d = Math.hypot(dx, dz);
    if (d < (followDs[i] === 1 ? 0.35 : 0.5)) {
      if (followDs[i] === 1) { // alighted: continue as a walker
        followDs[i] = 0;
        joinNetwork(i);
        return;
      }
      release(i); // boarded
      c.counts.boarded++;
      return;
    }
    const v = Math.min(d, speed[i] * dt);
    c.x[i] += (dx / d) * v; c.z[i] += (dz / d) * v; c.y[i] = ground(c.x[i], c.z[i], c.y[i] - 0.06);
    hT[i] = Math.atan2(dx, -dz);
  }

  // ---------------------------------------------------------------- per frame
  let anchorTimer = 0, busTimer = 0, lastFx = NaN, lastFz = NaN, anchorsWanted = 0;
  function update(dt, ctx, view) {
    time += dt;
    curView = view;
    const F = ctx.focus;
    const fx = F?.x ?? 0, fz = F?.z ?? 0;
    // the focus jumped (teleport, respawn, debug camera): start over around the new focus
    if (Math.hypot(fx - lastFx, fz - lastFz) > 120) {
      for (let i = 0; i < n; i++) if (c.active[i] && (c.mode[i] === M.WALK || Math.hypot(c.x[i] - fx, c.z[i] - fz) > RADIUS)) release(i);
      firstFill = true;
    }
    lastFx = fx; lastFz = fz;
    if (!(Math.hypot(fx - cellFx, fz - cellFz) < 15)) refreshCells(fx, fz);
    anchorTimer -= dt;
    if (anchorTimer <= 0 || firstFill) { anchorTimer = 0.4; fillAnchors(view, fx, fz); }
    busTimer -= dt;
    if (busTimer <= 0) { busTimer = 0.5; buses(ctx, fx, fz); }
    // walker population: expected count from the data, capped
    let walkers = 0;
    for (let i = 0; i < n; i++) if (c.active[i] && (c.mode[i] === M.WALK)) walkers++;
    const target = Math.min(n - anchorsWanted - 4, Math.round(cellTotal));
    let spawns = firstFill ? target - walkers : Math.min(6, target - walkers);
    while (spawns-- > 0) if (spawnWalker(view) < 0) break;
    firstFill = false;

    const P = ctx.player?.state && ctx.state === 'ride' ? ctx.player.state : null;
    frameNo++;
    buildGrid();
    const cnt = c.counts; cnt.walking = cnt.standing = cnt.sitting = cnt.boarding = 0;
    const R2 = (effR + 25) ** 2;
    for (let i = 0; i < n; i++) {
      if (!c.active[i]) continue;
      const m = c.mode[i];
      if (m === M.WALK) {
        const ddx = c.x[i] - fx, ddz = c.z[i] - fz;
        if (ddx * ddx + ddz * ddz > R2 && (ddx * ddx + ddz * ddz > (RADIUS + 20) ** 2 || !inView(c.x[i], c.z[i], c.y[i], view))) { release(i); continue; }
        // out of view and over target: recycle to keep the density where the data says
        if (walkers > target + 2 && leader[i] < 0 && !inView(c.x[i], c.z[i], c.y[i], view) && rand() < 0.08) { release(i); walkers--; continue; }
        separate(i, dt, view, P);
        walk(i, dt);
        if (recycle[i]) { recycle[i] = 0; release(i); walkers--; continue; }
        const stop = bike(i, dt, P);
        if (stop) pause[i] = Math.max(pause[i], 0.6);
        cnt.walking++;
      } else if (m === M.BOARD) {
        board(i, dt); cnt.boarding++;
        if (!c.active[i]) continue;
      } else {
        if (m === M.STAND) {
          bike(i, dt, P);
          const a = anchor[i];
          if (a >= 0) { c.x[i] = A.x[a] + dodX[i]; c.z[i] = A.z[a] + dodZ[i]; }
          cnt.standing++;
        } else cnt.sitting++;
      }
      // heading: turn smoothly toward the travel direction
      let dh = hT[i] - c.h[i];
      dh -= Math.round(dh / TAU) * TAU;
      c.h[i] += Math.sign(dh) * Math.min(Math.abs(dh), dt * 4.5);
      // animation: walk cycle matched to speed and size, idle cross-fade while paused
      const q = i * 4;
      const moving = (m === M.WALK && pause[i] <= 0) || m === M.BOARD;
      if (c.mode[i] === M.WALK || m === M.BOARD) {
        const k = CLIP[CI.walk];
        if (moving) phA[i] = (phA[i] + (dt * speed[i]) / cycle[i]) % 1;
        wB[i] = Math.max(0, Math.min(1, wB[i] + (moving ? -dt * 3 : dt * 3)));
        c.animA[q] = k.row; c.animA[q + 1] = k.frames; c.animA[q + 2] = phA[i]; c.animA[q + 3] = 0;
        const kb = CLIP[CI.idle];
        phB[i] = (phB[i] + dt / LOOP[CI.idle]) % 1;
        c.animB[q] = kb.row; c.animB[q + 1] = kb.frames; c.animB[q + 2] = phB[i]; c.animB[q + 3] = wB[i];
      } else {
        const ci = clipA[i], k = CLIP[ci];
        phA[i] = (phA[i] + dt / LOOP[ci]) % 1;
        c.animA[q] = k.row; c.animA[q + 1] = k.frames; c.animA[q + 2] = phA[i]; c.animA[q + 3] = 0;
        c.animB[q + 3] = 0;
      }
    }
    // vacated cooldowns don't need bookkeeping; anchors refill after anchorCool
  }

  function dispose() {}
  return Object.assign(c, { update, dispose, net, release, modes: M, debug: { edge, dir, dist, lat, anchor, leader, pause, dodX, dodZ } });
}
