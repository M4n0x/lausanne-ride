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

export const RADIUS = 250;         // m around ctx.focus
export const ANCHOR_RADIUS = 170;  // seated / standing people within this
export const ANCHOR_SHARE = 0.42;  // at most this share of the pool is seated / standing
export const CELL = 40;
const UNIT = 0.1;
const TAU = Math.PI * 2;
const M = { OFF: 0, WALK: 1, STAND: 2, SIT: 3, BOARD: 4 };
export const MODES = M;
const ANCHOR = { BENCH: 0, CAFE: 1, STOP: 2, GROUP: 3, CAFE3: 4 };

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
  const ax = new Float32Array(na), az = new Float32Array(na), ay = new Float32Array(na), ah = new Float32Array(na), at = new Uint8Array(na), ao = new Float32Array(na), ab = new Float32Array(na);
  for (let i = 0; i < na; i++, o += 10) {
    ax[i] = dv.getInt16(o, true) * unit; az[i] = dv.getInt16(o + 2, true) * unit;
    const y = dv.getUint16(o + 4, true); ay[i] = y ? 300 + y / 100 : 0;
    ah[i] = (u8[o + 6] / 256) * TAU; at[i] = u8[o + 7]; ao[i] = u8[o + 8] / 255; ab[i] = u8[o + 9] / 255;
  }
  // adjacency (CSR)
  const deg = new Uint32Array(nn + 1);
  for (let i = 0; i < ne; i++) { deg[ea[i] + 1]++; deg[eb[i] + 1]++; }
  for (let i = 0; i < nn; i++) deg[i + 1] += deg[i];
  const adj = new Uint32Array(ne * 2), fill = deg.slice(0, nn);
  for (let i = 0; i < ne; i++) { adj[fill[ea[i]]++] = i; adj[fill[eb[i]]++] = i; }
  // spatial cells (edges by midpoint, anchors by position)
  const cells = new Map();
  const key = (x, z) => (Math.floor(x / CELL) + 512) * 4096 + (Math.floor(z / CELL) + 512);
  const cellOf = (k) => { let c = cells.get(k); if (!c) { c = { edges: [], cum: [], w: 0, anchors: [] }; cells.set(k, c); } return c; };
  for (let i = 0; i < ne; i++) {
    const c = cellOf(key((nx[ea[i]] + nx[eb[i]]) / 2, (nz[ea[i]] + nz[eb[i]]) / 2));
    c.w += ep[i]; c.edges.push(i); c.cum.push(c.w);
  }
  for (let i = 0; i < na; i++) cellOf(key(ax[i], az[i])).anchors.push(i);
  return {
    nodes: { n: nn, x: nx, z: nz, y: ny },
    edges: { n: ne, a: ea, b: eb, ppl: ep, kind: ek, hw: ehw, len: el },
    anchors: { n: na, x: ax, z: az, y: ay, h: ah, type: at, occ: ao, busy: ab },
    adjStart: deg, adj, cells, key,
  };
}

const hash = (i, s = 0) => {
  let h = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(s + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 13; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};

/**
 * createCrowd(ctx, buf, { cap, clips, cycle, makeLook }) → crowd (arrays read by render.js) with
 * update(dt, ctx, view?) where view = { planes: Float32Array(24) } | null (frustum for out-of-view spawning).
 */
export function createCrowd(ctx, buf, { cap = 600, clips, cycle = 1.4, makeLook, seed = 1 } = {}) {
  const net = parsePeople(buf);
  const { nodes: N, edges: E, anchors: A } = net;
  const hf = ctx.heightfield;
  const groundY = (x, z) => (hf ? hf.getHeight(x, z) : 372) + 0.06;

  const n = cap;
  const c = {
    n, live: 0, counts: { walking: 0, standing: 0, sitting: 0, boarding: 0, boarded: 0, alighted: 0, busesSeen: 0 },
    active: new Uint8Array(n), mode: new Uint8Array(n),
    x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n), s: new Float32Array(n),
    animA: new Float32Array(n * 4), animB: new Float32Array(n * 4), look0: new Float32Array(n * 4), look1: new Float32Array(n * 4),
  };
  // per person state
  const edge = new Int32Array(n), dir = new Int8Array(n), dist = new Float32Array(n), lat = new Float32Array(n), latT = new Float32Array(n);
  const speed = new Float32Array(n), base = new Float32Array(n), pause = new Float32Array(n), leader = new Int32Array(n).fill(-1);
  const dodX = new Float32Array(n), dodZ = new Float32Array(n), anchor = new Int32Array(n).fill(-1);
  const clipA = new Uint8Array(n), phA = new Float32Array(n), phB = new Float32Array(n), wB = new Float32Array(n);
  const hT = new Float32Array(n), tgtX = new Float32Array(n), tgtZ = new Float32Array(n), followDs = new Float32Array(n), followDl = new Float32Array(n);
  const elderly = new Uint8Array(n), recycle = new Uint8Array(n), spawnDens = new Float32Array(n);
  let curView = null;
  const CLIP = ['walk', 'idle', 'phone', 'chat', 'sit', 'sitTable'].map((k) => clips[k]);
  const CI = { walk: 0, idle: 1, phone: 2, chat: 3, sit: 4, sitTable: 5 };
  const LOOP = [1, 9, 10, 6.5, 8, 7];
  const free = [];
  for (let i = n - 1; i >= 0; i--) free.push(i);
  const anchorPerson = new Int32Array(A.n).fill(-1);
  const anchorCool = new Float32Array(A.n); // seconds until a vacated anchor may refill
  let rnd = seed >>> 0 || 1;
  const rand = () => { rnd = (rnd + 0x6d2b79f5) >>> 0; let t = rnd; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let lookSeq = 1 + Math.floor(hash(seed) * 1e6);
  let firstFill = true;
  let time = 0;

  // ---------------------------------------------------------------- appearance
  function dress(i, lookSeed, shopping) {
    const L = makeLook(lookSeed, { shopping });
    c.look0.set(L.look0, i * 4); c.look1.set(L.look1, i * 4);
    c.s[i] = L.scale; base[i] = L.speed; elderly[i] = L.elderly ? 1 : 0;
  }
  function alloc() { const i = free.pop(); if (i === undefined) return -1; c.active[i] = 1; c.live++; leader[i] = -1; anchor[i] = -1; dodX[i] = dodZ[i] = 0; wB[i] = 0; pause[i] = 0; return i; }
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
      const d = rand() < 0.5 ? 1 : -1, s = rand() * E.len[e], l = laneFor(e, d);
      edgePos(e, d, s, l, tmp);
      const y = Number.isNaN(tmp[3]) ? groundY(tmp[0], tmp[1]) : tmp[3];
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
          c.look0.set(L.look0, j * 4); c.look1.set(L.look1, j * 4); c.s[j] = L.scale; elderly[j] = 0;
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
      const y = A.y[a] || groundY(A.x[a], A.z[a]);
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
      phA[i] = hash(a, 5);
      c.x[i] = A.x[a]; c.z[i] = A.z[a]; c.y[i] = sit ? y - 0.09 : y; c.h[i] = hT[i] = A.h[a];
      if (sit) c.s[i] = Math.max(0.95, Math.min(1.05, c.s[i])); // adults on the furniture (seat height)
    }
  }

  // ---------------------------------------------------------------- walking
  // Next edge at a node: probability ∝ walker density of the edge × a preference for going straight;
  // turning back competes with a small weight so walkers tend to stay where the data puts people.
  const dens = (e) => E.ppl[e] / E.len[e] + 0.001;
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
    const x = tmp[0] + dodX[i], z = tmp[1] + dodZ[i];
    c.x[i] = x; c.z[i] = z;
    c.y[i] = Number.isNaN(tmp[3]) ? groundY(x, z) : tmp[3];
  }

  // ---------------------------------------------------------------- the bike
  function bike(i, dt, P) {
    let tx = 0, tz = 0, stop = false;
    if (P) {
      const rx = c.x[i] - P.x, rz = c.z[i] - P.z;
      const d2 = rx * rx + rz * rz;
      if (d2 < 100 && P.speed > 1.2) {
        const fx = Math.sin(P.heading), fz = -Math.cos(P.heading);
        const along = rx * fx + rz * fz, side = rx * -fz + rz * fx; // side > 0: right of the bike
        if (along > -0.5 && along < 6 + P.speed * 0.6 && Math.abs(side) < 1.7) {
          const sgn = side >= 0 ? 1 : -1;
          const push = (1.8 - Math.abs(side)) * sgn;
          tx = -fz * push; tz = fx * push;
          if (along < 3.5 && c.mode[i] === M.WALK) stop = true;
        }
      }
    }
    // step aside while threatened (~1.3 m/s sideways at most), drift back to the path when clear
    const threat = tx !== 0 || tz !== 0;
    const k = Math.min(1, dt * (threat ? 3.2 : 1.2));
    dodX[i] += ((threat ? tx : 0) - dodX[i]) * k;
    dodZ[i] += ((threat ? tz : 0) - dodZ[i]) * k;
    if (!threat && Math.abs(dodX[i]) + Math.abs(dodZ[i]) < 0.01) dodX[i] = dodZ[i] = 0;
    return stop;
  }

  // ---------------------------------------------------------------- buses (traffic layer)
  const busSeen = new Map(); // key -> time first seen stopped
  let busClock = 0;
  function buses(ctx, fx, fz) {
    const near = ctx.layers?.traffic?.busesNear?.(fx, fz, 180);
    if (!near || !near.length) return;
    c.counts.busesSeen = near.length;
    const now = new Set();
    for (const b of near) {
      if (!b.stopped || !b.doors?.length) continue;
      const key = `${Math.round(b.x)},${Math.round(b.z)}`;
      now.add(key);
      const first = !busSeen.has(key);
      if (first) busSeen.set(key, time);
      // boarding: people waiting at a stop within 14 m of a door
      for (let i = 0; i < n; i++) {
        if (!c.active[i] || c.mode[i] !== M.STAND || anchor[i] < 0 || A.type[anchor[i]] !== ANCHOR.STOP) continue;
        let best = 1e9, bx = 0, bz = 0;
        for (const d of b.doors) { const dd = Math.hypot(d.x - c.x[i], d.z - c.z[i]); if (dd < best) { best = dd; bx = d.x; bz = d.z; } }
        if (best > 14) continue;
        anchorCool[anchor[i]] = time + 40 + 60 * rand();
        anchorPerson[anchor[i]] = -1; anchor[i] = -1;
        c.mode[i] = M.BOARD; tgtX[i] = bx; tgtZ[i] = bz; clipA[i] = CI.walk; speed[i] = base[i] * 1.1;
      }
      // a few passers-by catch the bus too
      if (b.doorsOpen) {
        let taken = 0;
        for (let i = 0; i < n && taken < 2; i++) {
          if (!c.active[i] || c.mode[i] !== M.WALK || leader[i] >= 0 || hash(i, Math.floor(time / 30)) > 0.35) continue;
          for (const d of b.doors) {
            if (Math.hypot(d.x - c.x[i], d.z - c.z[i]) < 12) {
              c.mode[i] = M.BOARD; tgtX[i] = d.x; tgtZ[i] = d.z; speed[i] = base[i] * 1.15; followDs[i] = 0; taken++;
              for (let j = 0; j < n; j++) if (leader[j] === i) { c.mode[j] = M.BOARD; leader[j] = -1; tgtX[j] = d.x; tgtZ[j] = d.z; speed[j] = speed[i]; followDs[j] = 0; }
              break;
            }
          }
        }
      }
      // alighting: 0–3 passengers when the bus has just stopped
      if (first && b.doorsOpen !== false) {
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
          c.x[j] = d.x + (rand() - 0.5) * 0.6; c.z[j] = d.z + (rand() - 0.5) * 0.6; c.y[j] = groundY(c.x[j], c.z[j]);
          tgtX[j] = d.x - hz * sd * 3 + hx * (rand() - 0.5) * 4; tgtZ[j] = d.z + hx * sd * 3 + hz * (rand() - 0.5) * 4;
          c.mode[j] = M.BOARD; anchor[j] = -2 - 0; clipA[j] = CI.walk; speed[j] = base[j]; phA[j] = rand();
          followDs[j] = 1; // 1 = alighting (join the network on arrival)
          c.counts.alighted++;
        }
      }
    }
    for (const k of busSeen.keys()) if (!now.has(k)) busSeen.delete(k);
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
  function board(i, dt) {
    const dx = tgtX[i] - c.x[i], dz = tgtZ[i] - c.z[i], d = Math.hypot(dx, dz);
    if (d < 0.35) {
      if (followDs[i] === 1) { // alighted: continue as a walker
        followDs[i] = 0; anchor[i] = -1;
        const e = nearestNode(c.x[i], c.z[i]);
        if (e < 0) { release(i); return; }
        c.mode[i] = M.WALK; edge[i] = e; dir[i] = rand() < 0.5 ? 1 : -1; dist[i] = rand() * E.len[e]; lat[i] = latT[i] = 0; spawnDens[i] = dens(e); recycle[i] = 0;
        speed[i] = base[i];
        return;
      }
      release(i); // boarded
      c.counts.boarded++;
      return;
    }
    const v = Math.min(d, speed[i] * dt);
    c.x[i] += (dx / d) * v; c.z[i] += (dz / d) * v; c.y[i] = groundY(c.x[i], c.z[i]);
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
        if (moving) phA[i] = (phA[i] + (dt * speed[i]) / (cycle * c.s[i])) % 1;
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
