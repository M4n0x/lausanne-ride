#!/usr/bin/env node
// Every edge over a drop of 1 m or more that a walker reaches: is there a guard (railing, parapet, fence, hedge)? SIA 358 asks for one.
//
//   node tools/open-edges.mjs [--at x,z,r] [--top 40] [--json open.json] [--guarded guarded.json] [--service]
//
// The ground, the decks and the colliders are the game's own (src/robot/load-world.js), so this sees what a rider meets. From the surface of every
// public way and square the ground is walked on in steps of CELL up to REACH m further, never up or down more than STEP at once and never through
// a guard. Where the next cell lies DROP or more below, there is an open edge. A second walk goes through the guards: what only this one finds is guarded.
// Not looked at: tunnels, platforms, the lake's edge, ways in buildings; service ways only with --service (yards, ramps, loading docks).
// Prints metres with and without a guard, the longest open edges first, and short holes (< HOLE m) in a guard as a list of their own.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { loadWorld } from '../src/robot/load-world.js';
import { parseHedges } from '../src/world/grass/format.js';
import { pieces, edgeGap } from '../src/world/roads/edges.js';
import { parseWalls } from '../src/world/walls/format.js';

export const CELL = 0.5, REACH = 2.5, STEP = 0.5, DROP = 1.0, GUARD = 0.75, HOLE = 3, BODY = 0.5;
const NOT_WAYS = new Set(['platform', 'elevator', 'bus_stop', 'service']);
const X0 = -1250, Z0 = -1500, NX = Math.round(2500 / CELL), NZ = Math.round(3000 / CELL);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));

/** Hedges stop walkers but have no collider: as walls. */
export function hedgeWalls() {
  return parseHedges(zlib.gunzipSync(fs.readFileSync(data('grass/hedges.bin.gz'))));
}

export const wallsNow = () => parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))));

/** The lines something stands on, by 4 m cells: does a guard cross from a to b, seen by somebody whose feet are at y? */
function guards(world, hedges, walls) {
  const G = new Map(), add = (g) => {
    for (let i = Math.floor((Math.min(g[0], g[2]) - 0.1) / 4); i <= Math.floor((Math.max(g[0], g[2]) + 0.1) / 4); i++)
      for (let j = Math.floor((Math.min(g[1], g[3]) - 0.1) / 4); j <= Math.floor((Math.max(g[1], g[3]) + 0.1) / 4); j++) { const k = i * 10000 + j; if (!G.has(k)) G.set(k, []); G.get(k).push(g); }
  };
  const own = new Set(['walls:osm', 'walls:bank', 'walls:drop']);     // (as drawn: the collider of a wall that climbs is as high as its lower end)
  for (const w of world.walls) if (!(w.id !== null && world._gone.has(w.id)) && !own.has(w.id)) add([w.x0, w.z0, w.x1, w.z1, w.yMin, w.yMax, w.kind === 'building' || w.kind === 'bounds' ? 1 : 0, w.yMax]);
  for (const w of walls) if (own.has(`walls:${w.kind}`)) for (let k = 1; k < w.pts.length; k++) { const a = w.pts[k - 1], b = w.pts[k]; add([a.x, a.z, b.x, b.z, Math.min(a.yb, b.yb) - 1, a.yt, 0, b.yt]); }
  for (const h of hedges) { const y = Math.min(world.hf.getHeight(h.x0, h.z0), world.hf.getHeight(h.x1, h.z1)); add([h.x0, h.z0, h.x1, h.z1, y - 1, Math.max(world.hf.getHeight(h.x0, h.z0), world.hf.getHeight(h.x1, h.z1)) + h.height, 0]); }
  const side = (ax, az, bx, bz, x, z) => (bx - ax) * (z - az) - (bz - az) * (x - ax);
  /** 0 nothing, 1 a guard, 2 a house */
  return (ax, az, bx, bz, y) => {
    let hit = 0;
    for (const g of G.get(Math.floor((ax + bx) / 8) * 10000 + Math.floor((az + bz) / 8)) ?? []) {
      if (Math.max(g[5], g[7] ?? g[5]) < y + GUARD || g[4] > y + GUARD) continue;
      if (side(ax, az, bx, bz, g[0], g[1]) * side(ax, az, bx, bz, g[2], g[3]) > 0 || side(g[0], g[1], g[2], g[3], ax, az) * side(g[0], g[1], g[2], g[3], bx, bz) > 0) continue;
      if (g[7] !== undefined && g[7] !== g[5]) {     // its top where it is crossed
        const p = side(ax, az, bx, bz, g[0], g[1]), q = side(ax, az, bx, bz, g[2], g[3]), t = p === q ? 0.5 : p / (p - q);
        if (g[5] + (g[7] - g[5]) * t < y + GUARD) continue;
      }
      if (g[6]) return 2;
      hit = 1;
    }
    return hit;
  };
}

/** Where walking starts: [cell x, cell z, height, number of the way, only behind a guard] */
function seeds(world, roads, stop, { service = false, box = null }) {
  const out = [], g = {}, seen = new Map();
  const put = (x, z, bridge, w) => {
    if (box && (Math.abs(x - box[0]) > box[2] || Math.abs(z - box[1]) > box[2])) return;
    const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL);
    if (i < 1 || j < 1 || i >= NX - 1 || j >= NZ - 1) return;
    const k = i * NZ + j + (bridge ? 0.5 : 0);
    const was = seen.get(k);
    if (was === null || (was && !was[4])) return;
    const cx = X0 + (i + 0.5) * CELL, cz = Z0 + (j + 0.5) * CELL;
    world.groundAt(cx, cz, bridge ? Infinity : world.hf.getHeight(cx, cz), g);
    if (g.kind === 'water' || world.insideSolid(cx, cz, g.y + 0.3)) { seen.set(k, null); return; }
    const cut = stop(x, z, cx, cz, g.y) > 0;         // the middle of the cell lies behind a guard at the edge of the way
    if (was) was[4] = cut; else { const s = [i, j, g.y, w, cut]; seen.set(k, s); out.push(s); }
  };
  roads.ways.forEach((w, n) => {
    if (w.tunnel || w.indoor || (NOT_WAYS.has(w.kind) && !(service && w.kind === 'service'))) return;
    const P = w.pts, half = Math.max(0.3, w.width / 2 - 0.2);
    if (w.area) {
      const zs = P.filter((_, i) => i % 2), z1 = Math.max(...zs);
      for (let z = Math.min(...zs) + 0.1; z < z1; z += CELL) {
        const X = [];
        for (let i = 0; i + 3 < P.length; i += 2) if (P[i + 1] > z !== P[i + 3] > z) X.push(P[i] + (P[i + 2] - P[i]) * (z - P[i + 1]) / (P[i + 3] - P[i + 1]));
        X.sort((a, b) => a - b);
        for (let i = 0; i + 1 < X.length; i += 2) for (let x = X[i]; x < X[i + 1]; x += CELL) put(x, z, w.bridge, n);
      }
      return;
    }
    const Q = w.e ? pieces(w) : null, on = (x, z) => !Q || Q.some((p) => Math.abs(p.x0 - x) < 40 && Math.abs(p.z0 - z) < 40 && edgeGap(p, x, z) < 0);      // (a measured street ends at its kerbs, not at its mean width)
    for (let i = 0; i + 3 < P.length; i += 2) {
      const dx = P[i + 2] - P[i], dz = P[i + 3] - P[i + 1], L = Math.hypot(dx, dz);
      if (L < 1e-6) continue;
      const m = Math.ceil(L / 0.35), c = Math.ceil(half / 0.35);
      for (let a = 0; a <= m; a++) for (let b = -c; b <= c; b++) { const x = P[i] + dx * a / m - dz / L * half * b / c, z = P[i + 1] + dz * a / m + dx / L * half * b / c; if (on(x, z)) put(x, z, w.bridge, n); }
    }
  });
  return out;
}

/** Walks on from the seeds; `through`: guards do not stop it. Returns the edges: Map key → { x, z, dx, dz, y, drop, way } */
function walk(world, start, stop, through) {
  const Y = new Map(), edges = new Map(), g = {}, q = [];
  const visit = (i, j, y, w, si, sj) => {
    const k = i * NZ + j, l = Y.get(k);
    if (l) { for (const v of l) if (Math.abs(v - y) < 0.8) return; l.push(y); } else Y.set(k, [y]);
    q.push([i, j, y, w, si, sj]);
  };
  for (const [i, j, y, w, cut] of start) if (through || !cut) visit(i, j, y, w, i, j);
  const far = (REACH / CELL) ** 2;
  for (let n = 0; n < q.length; n++) {
    const [i, j, y, w, si, sj] = q[n], x = X0 + (i + 0.5) * CELL, z = Z0 + (j + 0.5) * CELL;
    for (const [di, dj] of DIRS) {
      const a = i + di, b = j + dj;
      if (a < 1 || b < 1 || a >= NX - 1 || b >= NZ - 1) continue;
      const bx = x + di * CELL, bz = z + dj * CELL, s = stop(x, z, bx, bz, y);
      if (s === 2 || (s && !through)) continue;
      world.groundAt(bx, bz, y, g);
      if (y - g.y >= DROP) {
        if (g.kind === 'water') continue;
        const out = stop(x, z, bx + di * BODY, bz + dj * BODY, y);     // the ground ends a little behind the face: in the body of the wall
        if (out === 2 || (out && !through)) continue;
        if (!through && stop(x - di * CELL, z - dj * CELL, x, z, y)) continue;                      // the strip between a railing and the edge it stands on
        const next = world.groundAt(bx + di * CELL, bz + dj * CELL, y, {});
        if (next.onDeck && Math.abs(next.y - y) < STEP) continue;                                    // the seam between two decks
        edges.set(`${i},${j},${di},${dj},${Math.round(y)}`, { x: x + di * CELL / 2, z: z + dj * CELL / 2, dx: di, dz: dj, y, drop: y - g.y, way: w });
        continue;
      }
      if (Math.abs(y - g.y) > STEP || g.kind === 'water' || (a - si) ** 2 + (b - sj) ** 2 > far || world.insideSolid(bx, bz, g.y + 0.3)) continue;
      visit(a, b, g.y, w, si, sj);
    }
  }
  return edges;
}

/** Sets the length each crossing stands for (m) and groups what lies within 1.1 m: [{ m, x, z, drop, list }] */
function grouped(list) {
  const H = new Map(), at = (x, z) => `${Math.floor(x / 1.2)},${Math.floor(z / 1.2)}`;
  for (const e of list) { const k = at(e.x, e.z); if (!H.has(k)) H.set(k, []); H.get(k).push(e); }
  const near = (e, r) => { const o = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const f of H.get(at(e.x + i * 1.2, e.z + j * 1.2)) ?? []) if (Math.hypot(f.x - e.x, f.z - e.z) < r && Math.abs(f.y - e.y) < 1.5) o.push(f); return o; };
  for (const e of list) { let nx = 0, nz = 0; for (const f of near(e, 1.2)) { nx += f.dx; nz += f.dz; } const l = Math.hypot(nx, nz) || 1; e.nx = nx / l; e.nz = nz / l; e.m = CELL * Math.max(0, e.nx * e.dx + e.nz * e.dz); }
  const seen = new Set(), out = [];
  for (const e of list) {
    if (seen.has(e)) continue;
    seen.add(e); const c = [e];
    for (let i = 0; i < c.length; i++) for (const f of near(c[i], 1.1)) if (!seen.has(f)) { seen.add(f); c.push(f); }
    const mx = c.reduce((s, f) => s + f.x, 0) / c.length, mz = c.reduce((s, f) => s + f.z, 0) / c.length;
    const mid = c.reduce((a, f) => (Math.hypot(f.x - mx, f.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? f : a));
    out.push({ m: c.reduce((s, f) => s + f.m, 0), x: mid.x, z: mid.z, drop: c.map((f) => f.drop).sort((a, b) => a - b)[c.length >> 1], way: mid.way, list: c });
  }
  return out.sort((a, b) => b.m - a.m);
}

/** { open: groups, guarded: groups, openM, guardedM } for the world of loadWorld() */
export function openEdges({ world, roads }, opts = {}) {
  const stop = guards(world, opts.hedges ?? hedgeWalls(), opts.walls ?? wallsNow()), start = seeds(world, roads, stop, opts);
  const free = walk(world, start, stop, false), all = walk(world, start, stop, true);
  const kept = [...all].filter(([k]) => !free.has(k)).map(([, e]) => e);
  const open = grouped([...free.values()]), guarded = grouped(kept), sum = (l) => l.reduce((s, c) => s + c.m, 0);
  for (const c of open) c.hole = c.m < HOLE && c.list.some((e) => kept.some((f) => Math.hypot(f.x - e.x, f.z - e.z) < 1.2 && Math.abs(f.y - e.y) < 1.5));
  return { open, guarded, openM: sum(open), guardedM: sum(guarded) };
}

/** → (x, z) → the wall whose line is nearest (0.9 m at most): { w, s: metres along it } or null */
export function wallAt(walls) {
  const L = walls.flatMap((w) => { let s = 0; return w.pts.slice(1).map((b, k) => { const a = w.pts[k], l = Math.hypot(b.x - a.x, b.z - a.z), o = { w, a, b, l, s }; s += l; return o; }); });
  const H = new Map(); for (const o of L) for (let i = Math.floor((Math.min(o.a.x, o.b.x) - 1) / 8); i <= Math.floor((Math.max(o.a.x, o.b.x) + 1) / 8); i++) for (let j = Math.floor((Math.min(o.a.z, o.b.z) - 1) / 8); j <= Math.floor((Math.max(o.a.z, o.b.z) + 1) / 8); j++) { const k = `${i},${j}`; if (!H.has(k)) H.set(k, []); H.get(k).push(o); }
  return (x, z) => {
    let best = null, d = 0.9;
    for (const o of H.get(`${Math.floor(x / 8)},${Math.floor(z / 8)}`) ?? []) {
      const t = Math.min(1, Math.max(0, ((x - o.a.x) * (o.b.x - o.a.x) + (z - o.a.z) * (o.b.z - o.a.z)) / (o.l * o.l || 1))), e = Math.hypot(x - o.a.x - (o.b.x - o.a.x) * t, z - o.a.z - (o.b.z - o.a.z) * t);
      if (e < d) { d = e; best = { w: o.w, s: o.s + t * o.l, d: e }; }
    }
    return best;
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
  const box = opt('at', null)?.split(',').map(Number) ?? null, W = await loadWorld();
  const r = openEdges(W, { box, service: args.includes('--service') });
  const at = wallAt(wallsNow()), ways = W.roads.ways;
  const named = ways.filter((w) => w.name && !w.tunnel);
  const street = (x, z) => { let b = '', d = 40; for (const w of named) for (let i = 0; i + 1 < w.pts.length; i += 2) { const e = Math.hypot(w.pts[i] - x, w.pts[i + 1] - z); if (e < d) { d = e; b = w.name; } } return b; };
  const row = (c) => {
    const ids = new Map(); for (const e of c.list) { const h = at(e.x, e.z), k = h ? `${h.w.kind}:${h.w.id}` : 'none'; ids.set(k, (ids.get(k) ?? 0) + e.m); }
    c.walls = [...ids].sort((a, b) => b[1] - a[1]).map(([k, m]) => [k, +m.toFixed(1)]); c.street = street(c.x, c.z); c.kind = ways[c.way].kind; c.wayId = ways[c.way].id;
    return `${c.m.toFixed(1).padStart(6)} m  drop ${c.drop.toFixed(1)}  (${c.x.toFixed(1)}, ${c.z.toFixed(1)})  ${c.kind} ${c.wayId}  ${c.street}  [${c.walls.slice(0, 3).map(([k, m]) => `${k} ${m}`).join(', ')}]`;
  };
  const long = r.open.filter((c) => !c.hole), holes = r.open.filter((c) => c.hole), top = Number(opt('top', 40)), sum = (l) => l.reduce((s, c) => s + c.m, 0).toFixed(0);
  r.open.forEach(row);
  console.log(`guarded ${r.guardedM.toFixed(0)} m; open ${r.openM.toFixed(0)} m in ${r.open.length} places: ${long.length} edges ${sum(long)} m (over 3 m: ${long.filter((c) => c.m > 3).length}, ${sum(long.filter((c) => c.m > 3))} m), ${holes.length} holes in a guard ${sum(holes)} m`);
  for (const c of long.slice(0, top)) console.log(row(c));
  if (holes.length) console.log('holes:'); for (const c of holes.slice(0, top / 2)) console.log(row(c));
  const flat = ({ list, ...c }) => ({ ...c, pts: list.map((e) => [e.x, e.z, +e.y.toFixed(2), +e.drop.toFixed(2), +e.nx.toFixed(2), +e.nz.toFixed(2), +e.m.toFixed(2)]) });
  if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify(r.open.map(flat)));
  if (opt('guarded', null)) { r.guarded.forEach(row); fs.writeFileSync(opt('guarded'), JSON.stringify(r.guarded.map(flat))); }
}
