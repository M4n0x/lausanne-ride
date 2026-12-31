#!/usr/bin/env node
// Railings by rule (w19): every edge over a drop of 1 m or more that a walker reaches and that has no guard gets a railing (norm SIA 358).
//
//   node pipeline/props/guards.mjs [--dry]      after build.py, hedges and everything else that stands on the ground; about 25 s
//
// tools/open-edges.mjs finds the edges in the world as the game builds it. Along a retaining wall the railing follows the wall's top, elsewhere the edge
// of the ground; holes of up to JOIN m between two railings close, ends go on to the next railing, wall or house within REACH_ON. One shorter than STUB only goes from one
// thing to the next. No railing stands on
// the surface of a way or beside a dock. guards.json: `none` = [[x, z, r, why]]: places where the rule must not put one; `open`: edges of more than 3 m it
// leaves open, with the reason (test/guards.test.js allows these and no others). The railings go to the end of `fences`
// in props.json; `guards` there says how many they are, so that a second run replaces them.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../../public/data/props/props.json', import.meta.url));
const props = JSON.parse(fs.readFileSync(FILE, 'utf8')), text = JSON.stringify(props);
if (props.guards) props.fences.splice(-props.guards);
props.guards = 0;
const { footOf, HUNG, BALUSTRADE, CHAINLINK } = await import('../../src/world/props/format.js');
const { Heightfield } = await import('../../src/core/heightfield.js');
const up = crowns(props.fences, await Heightfield.load());
props.fences = up.fences;
fs.writeFileSync(FILE, JSON.stringify(props));                   // (the world is loaded without them)

const { loadWorld } = await import('../../src/robot/load-world.js');
const { openEdges, wallsNow, wallAt } = await import('../../tools/open-edges.mjs');
const { pieces, edgeGap } = await import('../../src/world/roads/edges.js');
const { parseTrees, TREES_FILE } = await import('../../src/world/trees/format.js'), { stem } = await import('../trees/stems.mjs');
const NONE = JSON.parse(fs.readFileSync(new URL('./guards.json', import.meta.url))).none;
const JOIN = 3, REACH_ON = 1.3, HEIGHT = 1.0, SPAN = 1.8, LEAST = 1.5, STUB = 1.0, BACK = [0.25, 0.15, 0.35, 0.5, 0.08], DOCK = 1.7, MIDDLE = 0.62, BESIDE = 0.5;

const W = await loadWorld(), hf = W.heightfield, walls = wallsNow();
const { offFronts } = await import('./fronts.mjs');
const offFences = offFronts(props.fences, W), offWalls = offFronts(props.walls, W, 0.5);          // (the level ground beside them needs no railing, so W may keep them)
props.fences = offFences.fences; props.walls = offWalls.fences;
const found = openEdges(W, { walls });
const out = [], WHY = process.env.WHY ? [] : null;

// ---- what a railing must keep off
const CELL = 20, grid = new Map(), cells = (x0, z0, x1, z1, fn) => { for (let i = Math.floor(Math.min(x0, x1) / CELL); i <= Math.floor(Math.max(x0, x1) / CELL); i++) for (let j = Math.floor(Math.min(z0, z1) / CELL); j <= Math.floor(Math.max(z0, z1) / CELL); j++) fn(`${i},${j}`); };
for (const w of W.roads.ways) {
  if (w.tunnel || w.area) continue;
  for (const [i, p] of pieces(w).entries()) {
    const s = { ...p, deck: w.bridge && w.ys ? Math.min(...(w.ys.slice(i, i + 2).length ? w.ys.slice(i, i + 2) : w.ys)) : null };
    cells(Math.min(p.x0, p.x1) - p.half - 0.5, Math.min(p.z0, p.z1) - p.half - 0.5, Math.max(p.x0, p.x1) + p.half + 0.5, Math.max(p.z0, p.z1) + p.half + 0.5, (k) => { if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); });
  }
}
const docks = W.docks.docks.map((d) => {          // the row of posts, and the spawn with its way ahead
  const u = [Math.sin(d.heading), -Math.cos(d.heading)], half = ((d.capacity || 10) - 1) * 0.45, f = [Math.sin(d.spawn.heading), -Math.cos(d.spawn.heading)];
  return [[[d.x - u[0] * half, d.z - u[1] * half], [d.x + u[0] * half, d.z + u[1] * half], DOCK + 1.2], [[d.spawn.x - f[0] * 7, d.spawn.z - f[1] * 7], [d.spawn.x + f[0] * 14, d.spawn.z + f[1] * 14], 1.4]];
}).flat();
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
// ...and the line itself that riders and the robot follow: a measured street may end nearer to it than a handlebar is wide
const lineGrid = new Map();
for (const w of W.roads.ways) if (!w.tunnel && !w.area) for (let i = 0; i + 3 < w.pts.length; i += 2) {
  const s = [...w.pts.slice(i, i + 4), w.bridge];
  cells(Math.min(s[0], s[2]) - 1, Math.min(s[1], s[3]) - 1, Math.max(s[0], s[2]) + 1, Math.max(s[1], s[3]) + 1, (k) => { if (!lineGrid.has(k)) lineGrid.set(k, []); lineGrid.get(k).push(s); });
}
// ...and the trunks: a railing runs beside one, or stops on either side of it
const trunks = new Map(), stems = parseTrees(await (await import('../../src/core/assets.js')).default.loadBinary(TREES_FILE));
for (const t of stems) if (!(t.sunk < 0)) cells(t.x - 1, t.z - 1, t.x + 1, t.z + 1, (k) => { if (!trunks.has(k)) trunks.set(k, []); trunks.get(k).push([t.x, t.z, stem(t) + 0.05]); });
const mids = (a, b) => { const o = new Set(); cells(a[0], a[1], b[0], b[1], (k) => { for (const s of lineGrid.get(k) ?? []) if (!s[4]) o.add(s); }); return o; };
/** Is the piece a-b clear of all ways (as test/props.test.js asks), trunks and docks? */
function clear(a, b = a) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2)), near = new Set();
  cells(a[0], a[1], b[0], b[1], (k) => { for (const s of grid.get(k) ?? []) near.add(s); });
  const up = Math.max(...[-2, 0, 2].flatMap((i) => [-2, 0, 2].map((j) => hf.getHeight((a[0] + b[0]) / 2 + i, (a[1] + b[1]) / 2 + j))));
  for (const p of near) {
    if (p.deck != null && p.deck - up > 2.2) continue;
    for (let k = 0; k <= n; k++) if (edgeGap(p, a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) < 0.02) return false;
  }
  const stand = new Set(); cells(a[0], a[1], b[0], b[1], (k) => { for (const t of trunks.get(k) ?? []) stand.add(t); });
  for (const [x, z, r] of stand) if (segD(x, z, a, b) < r) return false;
  for (const s of mids(a, b)) for (let k = 0; k <= n; k++) if (segD(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, [s[0], s[1]], [s[2], s[3]]) < MIDDLE) return false;
  for (const [p, q, r] of docks) if (Math.abs(p[0] - a[0]) < 40 && Math.abs(p[1] - a[1]) < 40) for (let k = 0; k <= n; k++) if (segD(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, p, q) < r) return false;
  return true;
}
const dm = (v) => Math.round(v * 10) / 10;
/** The place for a post beside the edge point (x, z), n towards the drop, people's feet at y: as near to the edge as the way on top leaves room */
function post(x, z, nx, nz, y) {
  let low = 0, way = 0;
  for (const b of BACK) {
    const p = [dm(x - nx * b), dm(z - nz * b)], level = Math.abs(hf.getHeight(...p) - y) < 0.45;
    if (level && clear(p)) return p;
    if (level) way++; else low++;
  }
  if (way && !low || way > 1) for (const b of [0.08, 0.15, 0.25, 0.35]) {          // the way fills the top: fixed to the outer face
    const p = [dm(x + nx * b), dm(z + nz * b)];
    if (Math.abs(hung(...p) - y) < 0.45 && clear(p)) return Object.assign(p, { hung: true });
  }
  if (WHY) WHY.push([+x.toFixed(1), +z.toFixed(1), way, low]);
  return null;
}
const hung = footOf({ hung: true }, (x, z) => hf.getHeight(x, z)), level = (p) => (p.hung ? hung(...p) : hf.getHeight(...p));
const { parapets, atParapet } = await import('../../src/world/shore/layout.js');
const quay = parapets(JSON.parse(fs.readFileSync(new URL('../../public/data/shore/shore.json', import.meta.url))));
const atQuay = (x, z) => { const q = atParapet(quay, x, z); return q && !q.past && q.v > -q.run.w - 0.6 && q.v < 0.6; };       // (it has a parapet of its own)
const skip = (x, z) => atQuay(x, z) || NONE.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);

// ---- 1. along the walls
const at = wallAt(walls), along = new Map(), free = [];
for (const g of found.open) for (const e of g.list) {
  if (skip(e.x, e.z)) continue;
  const h = at(e.x, e.z);
  if (!h) { free.push(e); continue; }
  if (!along.has(h.w)) along.set(h.w, []);
  along.get(h.w).push({ s: h.s, y: e.y });
}
function pointAt(w, s) {
  let k = 0;
  while (k + 2 < w.pts.length && s > w.cum[k + 1]) k++;
  const a = w.pts[k], b = w.pts[k + 1], L = w.cum[k + 1] - w.cum[k] || 1, t = (s - w.cum[k]) / L, sd = w.side;
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: -(b.z - a.z) / L * sd, nz: (b.x - a.x) / L * sd };
}
const lines = [];       // { p: [[x, z]...], y: first height }
/** Takes a run of posts; where it changes from the top of the wall to its face it is two railings that meet. */
const flush = (run) => {
  let a = 0;
  for (let k = 1; k <= run.length; k++) if (k === run.length || !!run[k].hung !== !!run[a].hung) {
    const r = run.slice(a, k), b = run[k], p = run[a - 1], both = (q) => Object.assign([...q], { hung: true });     // (the piece between them hangs: it knows the upper level)
    if (r[0].hung) { if (p) r.unshift(both(p)); if (b) r.push(both(b)); }
    if (r.length > 1) lines.push(r);
    a = k;
  }
};
for (const [w, S] of along) {
  w.cum = [0]; for (let k = 1; k < w.pts.length; k++) w.cum.push(w.cum[k - 1] + Math.hypot(w.pts[k].x - w.pts[k - 1].x, w.pts[k].z - w.pts[k - 1].z));
  const L = w.cum.at(-1); S.sort((a, b) => a.s - b.s);
  const runs = [];
  for (const q of S) { const r = runs.at(-1); if (r && q.s - r.b < JOIN && Math.abs(q.y - r.y1) < 1.2) { r.b = Math.max(r.b, q.s); r.y1 = q.y; r.q.push(q); } else runs.push({ a: q.s, b: q.s, y1: q.y, q: [q] }); }
  for (const r of runs) {
    const a = r.a < 1 ? 0 : r.a - 0.25, b = r.b > L - 1 ? L : r.b + 0.25, stops = new Set([a, b, ...w.cum.filter((s) => s > a + 0.3 && s < b - 0.3)]);
    const S1 = [...stops].sort((p, q) => p - q), full = [S1[0]];
    for (let k = 1; k < S1.length; k++) { const n = Math.max(1, Math.round((S1[k] - S1[k - 1]) / SPAN)); for (let i = 1; i <= n; i++) full.push(S1[k - 1] + (S1[k] - S1[k - 1]) * i / n); }
    let run = [];
    for (const s of full) {
      const y = r.q.reduce((m, q) => (Math.abs(q.s - s) < Math.abs(m.s - s) ? q : m)).y, k = w.cum.findIndex((c) => Math.abs(c - s) < 1e-6);
      let { x, z, nx, nz } = pointAt(w, s);
      if (k > 0 && k < w.pts.length - 1) { nx = w.pts[k].nx; nz = w.pts[k].nz; }         // at a corner: half way
      const p = post(x, z, nx, nz, y);
      if (!p || (run.length && !clear(run.at(-1), p))) { flush(run); run = p ? [p] : []; } else if (!run.length || Math.hypot(p[0] - run.at(-1)[0], p[1] - run.at(-1)[1]) > 0.25) run.push(p);
    }
    flush(run);
  }
}

// ---- 2. along edges of the ground where no wall stands
{
  const edge = free.map((e) => {        // where between the two cells the ground breaks
    let a = -0.25, b = 0.25;
    for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (W.world.groundAt(e.x + e.dx * m, e.z + e.dz * m, e.y, {}).y > e.y - 0.5) a = m; else b = m; }
    return { x: e.x + e.dx * a, z: e.z + e.dz * a, nx: e.nx, nz: e.nz, y: e.y };
  });
  const left = new Set(edge), next = (q, t, max) => { let best = null, d = max; for (const f of left) { const l = Math.hypot(f.x - q.x, f.z - q.z); if (l < d && Math.abs(f.y - q.y) < 0.8 && f.nx * q.nx + f.nz * q.nz > 0.2 && (!t || l < 0.3 || ((f.x - q.x) * t[0] + (f.z - q.z) * t[1]) / l > 0.3)) { d = l; best = f; } } return best; };
  while (left.size) {
    let q = left.values().next().value; left.delete(q);
    const chain = [q];
    for (const end of [1, -1]) {
      q = end > 0 ? chain.at(-1) : chain[0];
      for (;;) {
        const t = [-q.nz * end, q.nx * end], f = next(q, t, 1.2);
        if (!f) break;
        left.delete(f); if (end > 0) chain.push(f); else chain.unshift(f); q = f;
      }
    }
    // as few points as stay within 0.12 m
    const dp = (a, b) => { let m = 0.12, k = -1; for (let i = a + 1; i < b; i++) { const d = segD(chain[i].x, chain[i].z, [chain[a].x, chain[a].z], [chain[b].x, chain[b].z]); if (d > m) { m = d; k = i; } } return k < 0 ? [a] : [...dp(a, k), ...dp(k, b)]; };
    const I = [...dp(0, chain.length - 1), chain.length - 1];
    let run = [];
    for (const i of I) {
      const c = chain[i], p = post(c.x, c.z, c.nx, c.nz, c.y);
      if (!p) { flush(run); run = []; continue; }
      const a = run.at(-1), l = a ? Math.hypot(p[0] - a[0], p[1] - a[1]) : 0;
      if (a && l < 0.25) continue;
      if (a && !clear(a, p)) { flush(run); run = [p]; continue; }
      if (a) { const n = Math.max(1, Math.round(l / SPAN)); for (let k = 1; k < n; k++) run.push(Object.assign([dm(a[0] + (p[0] - a[0]) * k / n), dm(a[1] + (p[1] - a[1]) * k / n)], { hung: p.hung })); }
      run.push(p);
    }
    flush(run);
  }
}

// ---- 3. ends go on to what stands next to them
const have = props.fences.flatMap((f) => { const P = []; for (let i = 1; i + 1 < f.length; i += 2) P.push([f[i] / 10, f[i + 1] / 10]); return P.slice(1).map((b, k) => [P[k], b]); });
const foot = (x, z, [a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return [a[0] + dx * t, a[1] + dz * t]; };
/** Ties an end of a railing to what stands within REACH_ON of it. → is it tied? */
function goOn(run, i, own) {
  const p = run[i]; let best = null, d = REACH_ON;
  for (const s of [...have, ...lines.filter((l) => l !== own && !l.gone).flatMap((l) => l.slice(1).map((b, k) => [l[k], b]))]) {
    const f = foot(...p, s), l = Math.hypot(f[0] - p[0], f[1] - p[1]);
    if (l < d) { d = l; best = f; }
  }
  if (best) {
    const q = Object.assign(best.map(dm), { hung: p.hung });
    if (d < 0.12) return true;
    if (Math.abs(level(q) - level(p)) < 0.6 && clear(p, q)) { if (i === 0) run.unshift(q); else run.push(q); return true; }
  }
  // a parapet, a pier or a house ahead: up to its face (w20x: it only looked whether one stood within 0.8 m, and stopped short of it)
  const o = run[i ? i - 1 : 1], l = Math.hypot(p[0] - o[0], p[1] - o[1]) || 1, ux = (p[0] - o[0]) / l, uz = (p[1] - o[1]) / l, y = level(p) + 0.3, SOLID = ['wall', 'building', 'railing'];
  const hit = W.world.raycast(...p, ux, uz, 0.9, y);
  if (hit && hit.dist > 0.15 && SOLID.includes(hit.kind)) {
    const q = Object.assign([dm(p[0] + ux * (hit.dist - 0.05)), dm(p[1] + uz * (hit.dist - 0.05))], { hung: p.hung });
    if (Math.abs(level(q) - level(p)) < 0.6 && clear(p, q)) { if (i === 0) run.unshift(q); else run.push(q); return true; }
  }
  const c = W.world.collide(...p, 0.2, y);
  return c.hit && SOLID.includes(c.kind);
}
/** Does a railing already run beside all of a-b, on the same level? (Past its end does not count: such a piece closes a gap.) */
function doubles(a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1));
  for (let k = 0; k <= n; k++) {
    const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n;
    if (!have.some((s) => { const f = foot(x, z, s), d = Math.hypot(x - f[0], z - f[1]), l = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]) || 1;
      return d < BESIDE && Math.abs(level(f) - level([x, z])) < 0.5 && Math.abs((x - f[0]) * (s[1][0] - s[0][0]) + (z - f[1]) * (s[1][1] - s[0][1])) / l < 0.5 * d + 0.05; })) return false;
  }
  return true;
}
let m = 0, dropped = 0;
const length = (r) => r.slice(1).reduce((s, b, k) => s + Math.hypot(b[0] - r[k][0], b[1] - r[k][1]), 0);
lines.sort((a, b) => length(b) - length(a));
for (const run of lines) {
  const tied = [0, run.length - 1].map((i, n) => goOn(run, n ? run.length - 1 : 0, run)).filter(Boolean).length;
  run.m = length(run);
  if (run.m < 0.3 || run.m < LEAST && !tied || run.m < STUB && tied < 2 || run.slice(1).every((q, k) => doubles(run[k], q))) { dropped++; run.gone = true; WHY?.push([...run[0], -1, run.m]); continue; }
  out.push([Math.round(HEIGHT * 10) + (run[0].hung ? HUNG : 0), ...run.flat().map((v) => Math.round(v * 10))]); m += run.m;
}
props.fences.push(...out); props.guards = out.length;
props.stats = { ...props.stats, guards: out.length, guards_m: Math.round(m) };
fs.writeFileSync(FILE, process.argv.includes('--dry') ? text : JSON.stringify(props));
console.log(`${out.length} railings, ${m.toFixed(0)} m, for ${found.openM.toFixed(0)} m of open edge; ${dropped} too short`);
if (WHY) fs.writeFileSync(process.env.WHY, JSON.stringify(WHY));
if (offFences.m + offWalls.m) console.log(`${offFences.m.toFixed(0)} m of fences and ${offWalls.m.toFixed(0)} m of garden walls ran along a house front: taken out (fronts.mjs)`);
if (up.raised) console.log(`${up.raised.toFixed(0)} m of mapped railings went from the foot of their wall to its top, ${up.gone.toFixed(0)} m went where the top had one`);

/**
 * A railing whose line on the map runs just outside the wall it crowns stood at the foot of that wall (368 of 13,314 m, w19): it is fixed to the top.
 * Where the top has one of its own already, the one below goes.
 */
function crowns(fences, ground) {
  const UP = 1, LOW = 12, at = (x, z) => ground.getHeight(x, z), top = footOf({ hung: true }, at), out = [];
  const near = (a, b, x, z) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l)) : 0; return [a[0] + dx * t, a[1] + dz * t]; };
  const lines = fences.map(([type, ...c]) => ({ type, p: Array.from({ length: c.length / 2 }, (_, i) => [c[2 * i] / 10, c[2 * i + 1] / 10]) }));
  let raised = 0, gone = 0;
  const own = (line, x, z, y) => lines.some((o) => o !== line && o.p.some((b, k) => {
    if (!k) return false;
    const q = near(o.p[k - 1], b, x, z);
    return Math.hypot(q[0] - x, q[1] - z) < 0.7 && Math.abs((o.type >= HUNG && o.type < BALUSTRADE ? top : at)(...q) - y) < 0.6;
  }));
  for (const line of lines) {
    const { type, p } = line, flat = (r) => r.flat().map((v) => Math.round(v * 10));
    if (type > LOW) { out.push([type, ...flat(p)]); continue; }      // (a high one or wire mesh may well stand below)
    const state = p.slice(1).map((b, k) => {
      const a = p[k], s = [0.1, 0.3, 0.5, 0.7, 0.9].map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]), hi = s.map((q) => top(...q)), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (s.filter((q, i) => hi[i] - at(...q) > UP).length < 3 || Math.max(...hi) - Math.min(...hi) > 0.3 + 0.5 * l) return 0;
      if ([a, s[2], b].every((q) => own(line, ...q, top(...q)))) { gone += l; return 2; }
      raised += l;
      return 1;
    });
    for (let a = 0, k = 1; k <= state.length; k++) if (k === state.length || state[k] !== state[a]) {
      if (state[a] < 2) out.push([type + (state[a] ? HUNG : 0), ...flat(p.slice(a, k + 1))]);
      a = k;
    }
  }
  return { fences: out, raised, gone };
}
