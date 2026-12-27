// hero-ouchy pipeline: swissBUILDINGS3D LOD2 shells of the Ouchy hero buildings + their decoration plan
// → public/data/hero-ouchy/ouchy.json. Run from the repo root: node pipeline/hero-ouchy/build.mjs (< 5 s).
//
// Per building (config.mjs): the LOD2 triangles inside its footprint ring(s) (ids of buildings/footprints.bin.gz),
// split into wall facets (vertical planes, pipeline/heroes/facets.mjs) and roof planes. The runtime keeps the LOD2
// shell (exact massing) and builds the detail on it: windows cut into the facets, string courses, corbel tables,
// dormers on the roof planes above window columns, turrets, chimneys, finials on the roof apexes, ivy.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseFootprints } from '../../src/world/buildings/colliders.js';
import { Heightfield } from '../../src/core/heightfield.js';
import { lod2Triangles, topAt } from '../heroes/lod2.mjs';
import { wallFacets, triNormal } from '../heroes/facets.mjs';
import { BUILDINGS } from './config.mjs';
import { portColliders } from '../../src/world/hero-ouchy/port.js';
import { panchaudColliders } from '../../src/world/hero-ouchy/panchaud.js';
import { chateauColliders } from '../../src/world/hero-ouchy/chateau.js';

const OUT = new URL('../../public/data/hero-ouchy/ouchy.json', import.meta.url);
const hf = await Heightfield.load();
let fbuf = fs.readFileSync(new URL('../../public/data/buildings/footprints.bin.gz', import.meta.url));
if (fbuf[0] === 0x1f) fbuf = zlib.gunzipSync(fbuf);
const RINGS = parseFootprints(fbuf.buffer.slice(fbuf.byteOffset, fbuf.byteOffset + fbuf.byteLength));

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const r6 = (v) => Math.round(v * 1e6) / 1e6; // directions × ~1 km coordinates: keep µ-precision

function inRing(ring, x, z) {
  let c = false;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i], zi = ring[2 * i + 1], xj = ring[2 * j], zj = ring[2 * j + 1];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function ringDist(ring, x, z) {
  let d = Infinity;
  const n = ring.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[2 * j], az = ring[2 * j + 1], bx = ring[2 * i], bz = ring[2 * i + 1];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L));
    d = Math.min(d, Math.hypot(ax + t * dx - x, az + t * dz - z));
  }
  return d;
}
const inBox = (b, x, z) => x >= b[0] && x <= b[2] && z >= b[1] && z <= b[3];

/** Style of a point: building defaults overridden by the first matching region. */
function styleAt(B, x, z, y = null) {
  for (const r of B.regions ?? []) {
    if (!inBox(r.box, x, z)) continue;
    if (y !== null && r.ymax !== undefined && y > r.ymax) continue;
    if (y !== null && r.ymin !== undefined && y < r.ymin) continue;
    return { ...B, ...r, region: r.name };
  }
  return { ...B, region: null };
}

function buildOne(B) {
  // own outline: explicit rings (part of a merged block, or a building without a collider footprint) or the footprints
  const own = B.rings ? B.rings.map((ring) => ({ id: -1, ring })) : RINGS.filter((r) => B.ids.includes(r.id));
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const r of own) for (let i = 0; i < r.ring.length; i += 2) {
    x0 = Math.min(x0, r.ring[i]); x1 = Math.max(x1, r.ring[i]); z0 = Math.min(z0, r.ring[i + 1]); z1 = Math.max(z1, r.ring[i + 1]);
  }
  const others = RINGS.filter((r) => !own.includes(r) && r.ring.some((v, i) => (i % 2 ? v > z0 - 20 && v < z1 + 20 : v > x0 - 20 && v < x1 + 20)));
  const inOwn = (x, z) => own.some((r) => inRing(r.ring, x, z));
  const inOther = (x, z) => others.some((r) => inRing(r.ring, x, z));
  const nearOwn = (x, z, d) => own.some((r) => ringDist(r.ring, x, z) < d);
  return { own, others, inOwn, inOther, nearOwn, bbox: [x0, z0, x1, z1] };
}

/** Id of the house that stands at a point: numbers move when the buildings are built anew, places do not. */
function idAt([x, z]) {
  const r = RINGS.find((q) => inRing(q.ring, x, z));
  if (!r) throw new Error(`no house at ${x}, ${z}`);
  return r.id;
}
const MODEL_COLLIDERS = { port: portColliders, panchaud: panchaudColliders };
/** A building drawn by a file of its own (B.model): only what it hides, where it stands and its extra colliders. */
function modelOnly(B) {
  return {
    key: B.key, name: B.name, model: B.model, nearDist: B.nearDist, ids: B.ids ?? (B.at ?? []).map(idAt), parts: (B.parts ?? []).map((p) => ({ id: idAt(p.at), ring: p.ring.map(r2) })),
    center: B.center, radius: B.radius, origin: [0, 0, 0], pos: '', tri: [], facets: [], planes: [], windows: [], courses: [], dormers: [], colliders: MODEL_COLLIDERS[B.model](),
    turrets: [], domes: [], balconies: [], chimneys: [], finials: [], ivy: [], spire: null, axis: 0, pavilions: [],
  };
}

/** Houses whose surveyed triangles the model takes whole: they are hidden with it (the shelter beside the Beau-Rivage Palace stood there twice). */
function swallowed(all, mine) {
  const n = new Map(), m = new Map();
  for (const t of all) if (t.n) n.set(t.id, (n.get(t.id) ?? 0) + t.area);
  for (const t of mine) m.set(t.id, (m.get(t.id) ?? 0) + t.area);
  return [...m].filter(([id, a]) => id >= 0 && a > 0.95 * n.get(id)).map(([id]) => id);
}

async function processBuilding(B) {
  const F = buildOne(B);
  const [x0, z0, x1, z1] = F.bbox;
  const all = await lod2Triangles(x0 - 25, z0 - 25, x1 + 25, z1 + 25); // neighbours too (open-air tests)
  const mine = [];
  for (const t of all) {
    const tn = triNormal(t.v);
    if (!tn) continue;
    const cx = (t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, cy = (t.v[0][1] + t.v[1][1] + t.v[2][1]) / 3, cz = (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3;
    t.n = tn.n; t.c = [cx, cy, cz]; t.area = tn.area;
    if (Math.abs(tn.n[1]) <= 0.08) {
      const h = Math.hypot(tn.n[0], tn.n[2]), nx = tn.n[0] / h, nz = tn.n[2] / h;
      const inner = F.inOwn(cx - 0.3 * nx, cz - 0.3 * nz), outer = F.inOwn(cx + 0.3 * nx, cz + 0.3 * nz);
      const forced = (B.include ?? []).some((bx) => inBox(bx, cx, cz)); // footprint notches that cut LOD2 wall tris
      if (inner || forced || (outer && !F.inOther(cx - 0.3 * nx, cz - 0.3 * nz))) { t.wall = true; mine.push(t); }
    } else if (F.inOwn(cx, cz) || (F.nearOwn(cx, cz, 0.9) && !F.inOther(cx, cz))) { t.wall = false; mine.push(t); }
  }
  const taken = swallowed(all, mine);
  // open air at (x, y, z): every LOD2 surface above (x, z) is lower than y (outside every building)
  const open = (x, y, z) => { const top = topAt(all, x, z); return top === null || top < y - 0.05; };
  const ground = (x, z) => hf.getHeight(x, z);

  // ---------------------------------------------------------------- turrets (LOD2 cylinders replaced)
  const turrets = [];
  for (const t of B.turrets ?? []) {
    let { x, z } = t;
    if (t.corner) { // corbelled corner turret: centre on the diagonal, 0.35 r outside the corner
      x = t.corner[0] + t.dir[0] * t.r * 0.62; z = t.corner[1] + t.dir[1] * t.r * 0.62;
    }
    turrets.push({ x: r2(x), z: r2(z), r: t.r, yb: t.yb, yt: t.yt, apex: t.apex, roof: t.roof, corbel: !!t.corbel, windows: t.windows ?? 2,
      g: r2(ground(x, z)), ...(t.sides ? { sides: t.sides } : {}), ...(t.plain ? { plain: true } : {}), ...(t.lights ? { lights: t.lights } : {}), ...(t.mid ? { mid: t.mid } : {}) });
    if (t.replace) for (const tri of mine) if (Math.hypot(tri.c[0] - t.x, tri.c[2] - t.z) < t.replace && tri.c[1] > t.yb - 0.3) tri.drop = true;
  }
  let spire = null;
  if (B.spire) {
    const sp = B.spire, base = [];
    for (const tri of mine) {
      if (tri.wall || !inBox(sp.box, tri.c[0], tri.c[2]) || tri.c[1] < sp.y0) continue;
      tri.drop = true;
      for (const p of tri.v) if (Math.abs(p[1] - sp.y0) < 0.3) base.push(p);
    }
    // the four extreme base corners (convex hull of a square)
    const cx = base.reduce((a, p) => a + p[0], 0) / base.length, cz = base.reduce((a, p) => a + p[2], 0) / base.length;
    const corners = [];
    for (const p of base) {
      const a = Math.atan2(p[2] - cz, p[0] - cx), r = Math.hypot(p[0] - cx, p[2] - cz);
      const q = corners.find((c) => Math.abs(Math.atan2(Math.sin(c.a - a), Math.cos(c.a - a))) < 0.5);
      if (!q) corners.push({ a, r, p }); else if (r > q.r) Object.assign(q, { a, r, p });
    }
    corners.sort((a, b) => a.a - b.a);
    spire = { pts: corners.map((c) => [r2(c.p[0]), r2(c.p[2])]), y0: sp.y0, top: sp.top };
  }
  const domes = [];
  for (const d of B.domes ?? []) {
    domes.push({ ...d });
    for (const tri of mine) if (Math.hypot(tri.c[0] - d.x, tri.c[2] - d.z) < (d.replace ?? d.r + 0.5) && tri.c[1] > (tri.wall ? (d.yb ?? d.y0) : d.y0 - 0.2)) tri.drop = true;
  }
  // flat LOD2 slabs at garden level (terrace roofs over basements): the terrain shows instead
  for (const t of mine) if (!t.wall && Math.abs(t.n[1]) > 0.98 && styleAt(B, t.c[0], t.c[2], t.c[1]).noRoof) t.drop = true;
  let shell = mine.filter((t) => !t.drop);

  // ---------------------------------------------------------------- mansard: tilt LOD2 set-back walls
  for (const M of [B.mansard ?? []].flat()) {
    const set = shell.filter((t) => t.wall && Math.min(...t.v.map((p) => p[1])) > M.base - 0.15 && Math.max(...t.v.map((p) => p[1])) < M.top + 0.2
      && !(M.exclude && inBox(M.exclude, t.c[0], t.c[2])));
    // outward horizontal normals, per base vertex the facets meeting there → mitred offset
    const key = (p) => `${Math.round(p[0] * 20)},${Math.round(p[2] * 20)}`;
    const normals = new Map();
    for (const t of set) {
      const h = Math.hypot(t.n[0], t.n[2]);
      let nx = t.n[0] / h, nz = t.n[2] / h;
      if (!open(t.c[0] + nx * 1.2, M.base + 0.5, t.c[2] + nz * 1.2) && open(t.c[0] - nx * 1.2, M.base + 0.5, t.c[2] - nz * 1.2)) { nx = -nx; nz = -nz; }
      t.out = [nx, nz];
      for (const p of t.v) if (Math.abs(p[1] - M.base) < 0.15) {
        const k = key(p);
        const list = normals.get(k) ?? [];
        if (!list.some((q) => q[0] * nx + q[1] * nz > 0.99)) list.push([nx, nz]);
        normals.set(k, list);
      }
    }
    const moved = new Map();
    for (const [k, list] of normals) {
      let ox, oz;
      if (list.length === 1) { ox = list[0][0] * M.setback; oz = list[0][1] * M.setback; } else {
        // two facets: solve o·n1 = s, o·n2 = s
        const [a, b] = list, det = a[0] * b[1] - a[1] * b[0];
        if (Math.abs(det) < 0.15) { ox = a[0] * M.setback; oz = a[1] * M.setback; } else {
          ox = (M.setback * b[1] - M.setback * a[1]) / det; oz = (a[0] * M.setback - b[0] * M.setback) / det;
          const L = Math.hypot(ox, oz); if (L > M.setback * 2.5) { ox *= (M.setback * 2.5) / L; oz *= (M.setback * 2.5) / L; }
        }
      }
      moved.set(k, [ox, oz]);
    }
    for (const t of set) {
      t.v = t.v.map((p) => {
        if (Math.abs(p[1] - M.base) >= 0.15) return p;
        const o = moved.get(key(p));
        return o ? [p[0] + o[0], M.base, p[2] + o[1]] : p;
      });
      const tn = triNormal(t.v);
      if (tn) { t.n = tn.n; t.wall = false; t.mansard = true; }
    }
  }

  // ---------------------------------------------------------------- wall facets
  const wallTris = shell.filter((t) => t.wall);
  // LOD2 winding is not always consistent: point every wall tri at the open-air side when that is unambiguous,
  // so a reversed façade tri joins its façade facet instead of an interior one
  let rewound = 0;
  for (const t of wallTris) {
    const tn = triNormal(t.v); if (!tn) continue;
    const h = Math.hypot(tn.n[0], tn.n[2]), nx = tn.n[0] / h, nz = tn.n[2] / h;
    let votes = 0;
    for (const [wa, wb, wc] of [[1, 1, 1], [4, 1, 1], [1, 4, 1], [1, 1, 4]]) {
      const s = wa + wb + wc, x = (t.v[0][0] * wa + t.v[1][0] * wb + t.v[2][0] * wc) / s, y = (t.v[0][1] * wa + t.v[1][1] * wb + t.v[2][1] * wc) / s, z = (t.v[0][2] * wa + t.v[1][2] * wb + t.v[2][2] * wc) / s;
      const oo = open(x + nx * 0.8, y, z + nz * 0.8), oi = open(x - nx * 0.8, y, z - nz * 0.8);
      if (oo && !oi) votes++; else if (oi && !oo) votes--;
    }
    if (votes <= -3) { t.v = [t.v[0], t.v[2], t.v[1]]; rewound++; }
  }
  if (rewound) console.log(B.key, 'rewound wall tris', rewound);
  const facets = wallFacets(wallTris, { cell: 0.25 }).filter((g) => g.area > 0.5);
  const facetOut = [];
  const windows = [], courses = [], dormerSlots = [], dormerPlan = [], ivy = [];
  // a front read off photos (config `fronts`): the facet that runs from `from` to `to` → [front, u of `from`, ±1]
  const frontOf = (g) => {
    for (const f of B.fronts ?? []) {
      const dx = f.to[0] - f.from[0], dz = f.to[1] - f.from[1], L = Math.hypot(dx, dz), uf = f.from[0] * g.tx + f.from[1] * g.tz, along = (dx * g.tx + dz * g.tz) / L;
      const off = (p) => Math.abs(p[0] * g.nx + p[1] * g.nz - g.d);
      if (Math.abs(along) < 0.99 || off(f.from) > 0.3 || off(f.to) > 0.3 || Math.min(g.u1, Math.max(uf, uf + along * L)) - Math.max(g.u0, Math.min(uf, uf + along * L)) < 0.7 * L) continue;
      f.found = true;
      return [f, uf, Math.sign(along)];
    }
    return null;
  };
  facets.forEach((g, fi) => {
    for (const t of g.tris) t.facet = fi;
    // orientation: outward = open air in front, building behind (sampled along the facet)
    let votes = 0;
    for (let k = 1; k <= 7; k++) {
      const u = g.u0 + ((g.u1 - g.u0) * k) / 8;
      for (const y of [g.y0 + (g.y1 - g.y0) * 0.5, g.y1 - 0.8, Math.max(g.y0, ground(...g.point(u, 0, 0).filter((_, i) => i !== 1)) + 1.5)]) {
        if (!g.covered(u, y)) continue;
        const po = g.point(u, y, 0.8), pi = g.point(u, y, -0.8);
        const oo = open(po[0], y, po[2]), oi = open(pi[0], y, pi[2]);
        if (oo && !oi) votes++; else if (oi && !oo) votes--;
      }
    }
    if (votes < 0) { // flip the facet frame (keep its plane)
      g.nx = -g.nx; g.nz = -g.nz; g.d = -g.d; g.tx = -g.tx; g.tz = -g.tz;
      [g.u0, g.u1] = [-g.u1, -g.u0];
      const cov = g.covered;
      g.covered = (u, y) => cov(-u, y);
    }
    const mid = g.point((g.u0 + g.u1) / 2, 0, 0);
    // ground along the facet
    let gmin = Infinity;
    for (let k = 0; k <= 8; k++) { const p = g.point(g.u0 + ((g.u1 - g.u0) * k) / 8, 0, 0.6); gmin = Math.min(gmin, ground(p[0], p[2])); }
    const S = styleAt(B, mid[0], mid[2], g.y1 - 0.3);
    const fo = { n: [r6(g.nx), r6(g.nz)], d: r3(g.d), u: [r2(g.u0), r2(g.u1)], y: [r2(g.y0), r2(g.y1)], g: r2(gmin), r: S.region ?? '', w: S.wall,
      out: votes !== 0 ? 1 : 0, glazed: S.glazed ? 1 : 0 };
    facetOut.push(fo);
    if (votes === 0 && !S.glazed) return; // interior or undecidable: plain wall
    if (g.u1 - g.u0 < 1.2) return;
    const openAt = (u, y) => { const p = g.point(u, y, 0.9); return open(p[0], y, p[2]); };
    const freeRect = (ua, ub, ya, yb) => {
      if (!g.rectCovered(ua, ub, ya, yb, 0.25)) return false;
      for (const u of [ua, (ua + ub) / 2, ub]) for (const y of [ya, yb]) if (!openAt(u, y)) return false;
      return true;
    };
    // window columns: runs of u where the reference row fits, evenly spaced bays
    const rowsAt = (u) => styleAt(B, ...g.point(u, 0, -0.5).filter((_, i) => i !== 1)).rows ?? [];
    const S0 = S;
    const front = frontOf(g);
    if (front) {
      const [f, uf, dir] = front;
      if (f.drop) { for (const t of g.tris) t.gone = true; return; }
      for (const [u, sill, w, h, type, flags] of f.windows) windows.push([fi, r2(uf + dir * u), sill, w, r2(h), type, flags]);
      for (const [p, q] of f.spans ? f.spans.map((v) => v.map((u) => uf + dir * u).sort((c, d) => c - d)) : [[g.u0, g.u1]]) {
        for (const y of f.courses) courses.push([fi, r2(p), r2(q), y, 0.28, 'course']);
        if (f.eave) courses.push([fi, r2(p), r2(q), r2(g.y1), f.eave, 'eave']);
        if (f.frieze) courses.push([fi, r2(p), r2(q), f.frieze, 0.75, 'frieze'], [fi, r2(p), r2(q), r2(g.y1), 0.2, 'eave']); // corbel table, coping of the parapet
      }
      for (const [u, foot, w, h, style, win, set] of f.dormers ?? []) dormerPlan.push({ fi, g, u: uf + dir * u, foot, w, h, style, win, set });
      return;
    }
    if (S0.region === 'keep' && B.keep && g.u1 - g.u0 > 6) {
      const K = B.keep;
      const face = Object.entries({ N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }).find(([, n]) => g.nx * n[0] + g.nz * n[1] > 0.9)?.[0];
      // (seen from outside, the tangent (-nz, nx) runs to the left)
      for (const [s, sill, w, h, type] of K.faces[face] ?? []) {
        const u = g.u1 - (g.u1 - g.u0) * s;
        if (freeRect(u - w / 2 - 0.1, u + w / 2 + 0.1, sill - 0.2, sill + h + 0.1)) windows.push([fi, r2(u), sill, w, h, type, 0]);
      }
      courses.push([fi, r2(g.u0), r2(g.u1), r2(g.y1), 0.7, 'machi']);
      for (const iv of B.ivy ?? []) {
        const want = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[iv.face];
        if (g.nx * want[0] + g.nz * want[1] < 0.9) continue;
        ivy.push([fi, r2(g.u0 + (g.u1 - g.u0) * iv.u0), r2(g.u0 + (g.u1 - g.u0) * iv.u1), iv.y0, iv.y1]);
      }
      return;
    }
    const rows = S0.rows ?? [];
    if (rows.length) {
      const ref = rows.reduce((a, r) => (freeCount(r) > freeCount(a) ? r : a), rows[0]);
      function freeCount(r) { let c = 0; for (let u = g.u0 + 0.8; u < g.u1 - 0.8; u += 0.5) if (freeRect(u - r.w / 2 - 0.3, u + r.w / 2 + 0.3, r.sill - 0.2, r.head + 0.3)) c++; return c; }
      const runs = [];
      let start = null;
      for (let u = g.u0 + 0.25; u <= g.u1 - 0.25 + 1e-6; u += 0.25) {
        const ok = rows.some((r) => freeRect(u - 0.1, u + 0.1, r.sill - 0.2, r.head + 0.3));
        if (ok && start === null) start = u;
        if ((!ok || u > g.u1 - 0.5) && start !== null) { runs.push([start, ok ? u : u - 0.25]); start = null; }
      }
      const bay = S0.bay ?? 3.2;
      const cols = [];
      for (const [a, b] of runs) {
        const L = b - a - 0.9 * 2 + bay;
        const n = Math.floor((L) / bay);
        if (n < 1) { if (b - a > (ref.w + 0.5)) cols.push((a + b) / 2); continue; }
        const span = (n - 1) * bay, c = (a + b) / 2;
        for (let k = 0; k < n; k++) cols.push(c - span / 2 + k * bay);
      }
      for (const u of cols) {
        let placed = 0;
        for (const r of rows) {
          if (!freeRect(u - r.w / 2 - 0.25, u + r.w / 2 + 0.25, r.sill - 0.15, r.head + 0.25)) continue;
          windows.push([fi, r2(u), r.sill, r2(r.w), r2(r.head - r.sill), r.type,
            (r.hood ? 1 : 0) | (r.shutters ? 2 : 0) | (r.balcony ? 4 : 0) | (r.louvres ? 32 : 0) | (r.balcony === 'all' ? 64 : 0)]);
          placed++;
        }
        if (placed) dormerSlots.push({ fi, u, g });
      }
    }
    // horizontal bands where the facet is covered: string courses, plinth, eave frieze / cornice
    const band = (y, type, h) => {
      let a = null;
      for (let u = g.u0; u <= g.u1 + 1e-6; u += 0.25) {
        const ok = u < g.u1 && g.covered(u + 0.125, y - h / 2) && openAt(u + 0.125, y - h / 2);
        if (ok && a === null) a = u;
        if (!ok && a !== null) { if (u - a >= 1.0) courses.push([fi, r2(a), r2(u), r2(y), r2(h), type]); a = null; }
      }
    };
    for (const y of S0.courses ?? []) band(y, 'course', 0.2);
    if (S0.quoins && votes !== 0 && g.u1 - g.u0 > 2.5 && g.y1 - g.y0 > 5) {
      const w = S0.quoins;
      for (const [ua, ub] of [[g.u0, g.u0 + w], [g.u1 - w, g.u1]]) {
        const um = (ua + ub) / 2;
        let yt = null;
        for (let y = g.y1 - 0.05; y > g.y0; y -= 0.2) if (g.covered(um, y)) { yt = y + 0.05; break; }
        if (yt === null || yt - gmin < 4 || !openAt(um, yt - 1)) continue;
        courses.push([fi, r2(ua), r2(ub), r2(Math.min(yt, g.y1)), r2(Math.min(yt, g.y1) - Math.max(gmin, g.y0) + 0.3), 'quoin']);
      }
    }
    if (S0.plinth) band(Math.max(gmin, g.y0) + S0.plinth, 'plinth', S0.plinth + 1.5);
    if (S0.frieze && g.y1 > S0.frieze.min && g.y1 - g.y0 > 2) {
      // top edge: highest covered row per u; frieze runs along stretches whose top is the same height
      const tops = [];
      for (let u = g.u0 + 0.125; u < g.u1; u += 0.25) {
        let yt = null;
        for (let y = g.y1 - 0.05; y > g.y0; y -= 0.25) if (g.covered(u, y)) { yt = y; break; }
        tops.push([u, yt]);
      }
      let a = null, ya = 0;
      const flush = (uEnd) => { if (a !== null && uEnd - a >= 1.5 && ya > S0.frieze.min) courses.push([fi, r2(a - 0.125), r2(uEnd - 0.125), r2(ya), S0.frieze.h, S0.frieze.type ?? 'frieze']); a = null; };
      for (const [u, yt] of tops) {
        const ytop = yt === null ? null : Math.min(g.y1, yt + 0.25);
        if (ytop === null || (a !== null && Math.abs(ytop - ya) > 0.3)) flush(u);
        if (ytop !== null && a === null && openAt(u, ytop - 0.5)) { a = u; ya = Math.abs(ytop - g.y1) < 0.3 ? g.y1 : ytop; }
      }
      flush(g.u1 + 0.125);
    }
  });

  // loggia under the clock tower: replace the windows of that bay on the façade facing the square
  if (B.loggia && B.clock) {
    let best = null;
    facets.forEach((g, fi) => {
      const dist = g.d - (B.clock.x * g.nx + B.clock.z * g.nz); // the tower front stands proud of the façade: take the front-most face
      if (g.nz < 0.6 || Math.abs(dist) > 10 || g.y1 < B.loggia.y1 || g.y0 > B.loggia.y0) return;
      const u = B.clock.x * g.tx + B.clock.z * g.tz;
      if (u < g.u0 || u > g.u1) return;
      if (!best || dist > best.dist) best = { fi, u, dist };
    });
    if (best) {
      const L = B.loggia;
      for (let i = windows.length - 1; i >= 0; i--) {
        const w = windows[i];
        const g = facets[w[0]], G = facets[best.fi];
        const coplanar = g.nx * G.nx + g.nz * G.nz > 0.999 && Math.abs(g.d - G.d) < 0.6; // LOD2 splits the façade into several coplanar facets
        if (coplanar && Math.abs(B.clock.x * g.tx + B.clock.z * g.tz - w[1]) < L.bay && w[2] + w[4] > L.y0 && w[2] < L.y1) windows.splice(i, 1);
      }
      windows.push([best.fi, r2(best.u), L.y0, L.w, r2(L.y1 - L.y0), 'arcade', 16]);
      // string courses stop at the loggia opening
      const ca = best.u - L.w / 2 - 0.15, cb = best.u + L.w / 2 + 0.15;
      for (let i = courses.length - 1; i >= 0; i--) {
        const c = courses[i];
        if (c[0] !== best.fi || c[3] <= L.y0 || c[3] >= L.y1 || c[2] <= ca || c[1] >= cb) continue;
        courses.splice(i, 1);
        if (c[1] < ca - 0.2) courses.push([c[0], c[1], r2(ca), ...c.slice(3)]);
        if (c[2] > cb + 0.2) courses.push([c[0], r2(cb), c[2], ...c.slice(3)]);
      }
    }
  }

  // a continuous iron balcony across the centre bays of the main front (Angleterre)
  const balconies = [];
  if (B.balconyAt) {
    let best = null;
    facets.forEach((g, fi) => { if (facetOut[fi].out && g.nz > 0.9 && g.y0 < B.balconyAt.y && g.y1 > B.balconyAt.y + 2 && (!best || g.u1 - g.u0 > best.g.u1 - best.g.u0)) best = { g, fi }; });
    if (best) { const um = (best.g.u0 + best.g.u1) / 2; balconies.push([best.fi, r2(um - B.balconyAt.w / 2), r2(um + B.balconyAt.w / 2), B.balconyAt.y]); }
  }

  // ---------------------------------------------------------------- roof planes
  const roofTris = shell.filter((t) => !t.wall);
  const planes = [];
  for (const t of roofTris) {
    const n = t.n[1] < 0 ? t.n.map((q) => -q) : t.n; // up-facing
    const d = n[0] * t.v[0][0] + n[1] * t.v[0][1] + n[2] * t.v[0][2];
    let p = planes.find((q) => q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] > 0.998 && Math.abs(q.d - d) < 0.25);
    if (!p) planes.push(p = { n, d, tris: [], area: 0 });
    p.tris.push(t); p.area += t.area; t.plane = planes.indexOf(p);
  }
  const planeOut = planes.map((p) => {
    const slope = Math.acos(Math.min(1, p.n[1])) * 180 / Math.PI;
    let yE = Infinity, yT = -Infinity, cx = 0, cz = 0, k = 0;
    for (const t of p.tris) for (const v of t.v) { yE = Math.min(yE, v[1]); yT = Math.max(yT, v[1]); cx += v[0]; cz += v[2]; k++; }
    cx /= k; cz /= k;
    const S = styleAt(B, cx, cz, (yE + yT) / 2);
    // material: flat → zinc / glass (glazed regions), steep → patterned glazed tiles (slate on cones is set by turrets)
    const kind = slope < 10 ? (S.glazed ? 'glass' : 'flat') : S.glazed ? 'glass' : S.roof === 'slate' ? 'slate' : 'tile';
    const h = Math.hypot(p.n[0], p.n[2]) || 1;
    return { n: p.n.map(r6), dp: r3(p.d), slope: r2(slope), yE: r2(yE), yT: r2(yT), kind, pat: S.roofPattern ?? 'plain', fall: [r6(p.n[0] / h), r6(p.n[2] / h)], area: p.area, c: [cx, cz] };
  });

  // shared uv frames: near-parallel planes with the same eave height map tiles continuously
  const order = planeOut.map((_, i) => i).sort((a, b) => planeOut[b].area - planeOut[a].area);
  const reps = [];
  for (const i of order) {
    const P = planeOut[i];
    if (P.slope < 10) { P.uv = null; continue; }
    let r = reps.find((q) => q.fall[0] * P.fall[0] + q.fall[1] * P.fall[1] > 0.985 && Math.abs(q.slope - P.slope) < 7 && Math.abs(q.yE - P.yE) < 0.6);
    if (!r) { r = { fall: P.fall, slope: P.slope, yE: P.yE }; reps.push(r); }
    r.yE = Math.min(r.yE, P.yE);
    P.rep = r;
  }
  for (const P of planeOut) if (P.rep) {
    const r = P.rep;
    P.uv = [r6(-r.fall[1]), r6(r.fall[0]), r2(r.yE), r6(Math.sin((r.slope * Math.PI) / 180))];
    delete P.rep;
  }

  // ---------------------------------------------------------------- dormers: above window columns, on steep planes
  const dormers = [];
  for (const s of dormerSlots) {
    const g = s.g, fo = facetOut[s.fi];
    const mid = g.point(s.u, 0, -0.5);
    const S = styleAt(B, mid[0], mid[2], g.y1);
    if (!S.dormer) continue;
    // the top of the wall at this column and the roof plane right above / behind it
    let yt = null;
    for (let y = g.y1 - 0.05; y > g.y0; y -= 0.1) if (g.covered(s.u, y)) { yt = y + 0.1; break; }
    if (yt === null) continue;
    const pIn = g.point(s.u, yt, -1.2);
    let best = null;
    for (const [pi, P] of planeOut.entries()) {
      if (frontOf(g)) break;
      if ((P.kind !== 'tile' && P.kind !== 'slate') || P.slope < S.dormer.minSlope) continue;
      if (P.fall[0] * g.nx + P.fall[1] * g.nz < 0.9) continue; // falls toward this facet
      if (Math.abs(P.yE - yt) > 0.9 && ![B.mansard ?? []].flat().some((M) => Math.abs(P.yE - M.base) < 0.3)) continue;
      // the plane must cover the point behind the wall top
      const hit = planes[pi].tris.some((t) => topAt([t], pIn[0], pIn[2]) !== null);
      if (!hit) continue;
      if (!best || P.area > best.P.area) best = { pi, P };
    }
    if (!best) continue;
    // room above: the plane rises at least dormer height within its extent here
    const rise = best.P.yT - best.P.yE;
    const h = Math.min(S.dormer.h, rise * 0.85);
    if (h < 1.6) continue;
    // keep dormers apart (≥ w + 0.8) on the same facet
    if (dormers.some((d) => d[0] === s.fi && Math.abs(d[1] - s.u) < (S.dormer.gap ?? S.dormer.w + 0.8))) continue;
    const M = [B.mansard ?? []].flat().find((q) => Math.abs(best.P.yE - q.base) < 0.3) ?? (B.mansard && !Array.isArray(B.mansard) ? B.mansard : null);
    dormers.push([s.fi, r2(s.u), r2(M ? M.base : yt), r2(S.dormer.w), r2(h), best.pi, S.dormer.style, r2(S.dormer.win)]);
  }

  // dormers read off the photos: on the roof plane that covers the place 1.2 m behind the wall
  for (const { fi, g, u, foot, w, h, style, win, set } of dormerPlan) {
    const q = g.point(u, 0, -1.2);
    const hit = planeOut.map((P, pi) => [P, pi]).filter(([P, pi]) => P.kind === 'tile' && P.slope > 30 && P.fall[0] * g.nx + P.fall[1] * g.nz > 0.9 && planes[pi].tris.some((t) => topAt([t], q[0], q[2]) !== null));
    if (!hit.length) throw new Error(`${B.key}: no roof behind the dormer at ${u.toFixed(1)} of wall ${fi}`);
    dormers.push([fi, r2(u), foot, w, h, hit[0][1], style, win, ...(set ? [set] : [])]);
  }
  for (const f of B.fronts ?? []) if (!f.found) throw new Error(`${B.key}: no wall for the front ${f.name}`);
  shell = shell.filter((t) => !t.gone);

  // ---------------------------------------------------------------- finials on roof apexes (local maxima)
  const finials = [];
  const rv = [];
  for (const t of shell) if (!t.wall) for (const v of t.v) rv.push(v);
  for (const v of rv) {
    if (rv.some((w) => w !== v && Math.hypot(w[0] - v[0], w[2] - v[2]) < 3.0 && w[1] > v[1] + 0.05)) continue;
    // an apex has the roof falling away on most sides
    let below = 0;
    for (let a = 0; a < 8; a++) {
      const x = v[0] + Math.cos(a * Math.PI / 4) * 1.2, z = v[2] + Math.sin(a * Math.PI / 4) * 1.2;
      const y = topAt(shell.filter((t) => !t.wall), x, z);
      if (y !== null && y < v[1] - 0.4) below++;
    }
    if (below < 6) continue;
    if (finials.some((f) => Math.hypot(f[0] - v[0], f[2] - v[2]) < 1.5)) continue;
    finials.push([r2(v[0]), r2(v[1]), r2(v[2])]);
  }

  // ---------------------------------------------------------------- shell triangles (cm, relative to origin)
  const o = [Math.round(x0), Math.floor(Math.min(...shell.flatMap((t) => t.v.map((p) => p[1])))), Math.round(z0)];
  const pos = [], tri = [];
  for (const t of shell) {
    for (const p of t.v) pos.push(Math.round((p[0] - o[0]) * 100), Math.round((p[1] - o[1]) * 100), Math.round((p[2] - o[2]) * 100));
    let k = 0;
    if (t.wall) {
      const S = t.facet !== undefined ? { wall: facetOut[t.facet].w, glazed: facetOut[t.facet].glazed } : styleAt(B, t.c[0], t.c[2], t.c[1]);
      // wall material per triangle: a = ashlar, r = rubble, p = plaster, w = retaining wall, g = glazing
      k = { ashlar: 0, rubble: 1, plaster: 2, retaining: 3 }[S.wall] ?? 0;
      tri.push(k, t.facet ?? -1, S.glazed ? 1 : 0);
    } else tri.push(9, t.plane, 0);
  }
  const extra = {};
  if (B.keep) {
    const k = B.keep;
    extra.keep = { box: k.box, top: k.top, g: r2(Math.min(ground(k.box[0], k.box[1]), ground(k.box[2], k.box[3]), ground(k.box[0], k.box[3]), ground(k.box[2], k.box[1]))) };
  }
  if (B.clock) extra.clock = B.clock;
  if (B.kicks) extra.kicks = B.kicks;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  return {
    key: B.key, name: B.name, ...(B.nearDist ? { nearDist: B.nearDist } : {}), ids: [...new Set([...B.ids, ...taken])], parts: (B.parts ?? []).map((p) => ({ id: p.id, ring: p.ring.map(r2) })), center: [r2(cx), r2(cz)], radius: r2(Math.hypot(x1 - x0, z1 - z0) / 2),
    origin: o, pos: encodePos(pos), tri, facets: facetOut, planes: planeOut.map(encodePlane), windows, courses, dormers,
    colliders: B.key === 'chateau' ? chateauColliders() : B.colliders ?? [], turrets, domes, balconies, chimneys: (B.chimneys ?? []).map((c) => ({ ...c, g: r2(topAt(shell.filter((t) => !t.wall), c.x, c.z) ?? ground(c.x, c.z)) })),
    finials: finials.filter((f) => !(spire && B.spire && inBox(B.spire.box, f[0], f[2]))), ivy, spire, axis: B.axis ?? 0, pavilions: B.pavilions ?? [], ...extra,
  };
}

// compact encodings (decoded by decodeBuilding in src/world/hero-ouchy/build.js)
const KINDS = ['flat', 'glass', 'tile', 'slate'];
const PATS = ['chevron', 'keep', 'nav', 'navtower', 'plain', 'brown'];
function encodePos(pos) { // cm offsets from the origin → little-endian Int16, base64
  const a = Int16Array.from(pos);
  for (let i = 0; i < pos.length; i++) if (a[i] !== pos[i]) throw new Error('pos out of Int16 range');
  return Buffer.from(a.buffer).toString('base64');
}
function encodePlane(p) { // [nx, ny, nz, dp, slope, yE, yT, kind, pattern, fallX, fallZ, (uv: sx, sz, yE, sin)]
  return [...p.n, p.dp, p.slope, p.yE, p.yT, KINDS.indexOf(p.kind), PATS.indexOf(p.pat), ...p.fall, ...(p.uv ?? [])];
}

const out = { version: 2, generated: 'pipeline/hero-ouchy/build.mjs', source: '© swisstopo swissBUILDINGS3D 3.0 (LOD2) + hand-measured details', buildings: [] };
for (const B of BUILDINGS) {
  const b = B.model ? modelOnly(B) : await processBuilding(B);
  out.buildings.push(b);
  console.log(B.key, 'tris', b.tri.length / 3, 'facets', b.facets.length, 'planes', b.planes.length, 'windows', b.windows.length,
    'courses', b.courses.length, 'dormers', b.dormers.length, 'finials', b.finials.length);
}
fs.mkdirSync(new URL('.', OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out));
console.log('wrote', OUT.pathname, fs.statSync(OUT).size, 'bytes');
if (process.env.FACETS) for (const b of out.buildings.filter((q) => process.env.FACETS.split(',').includes(q.key))) {
  console.log(b.key, 'origin', b.origin);
  b.facets.forEach((f, i) => { if ((f.u[1] - f.u[0]) * (f.y[1] - f.y[0]) > 20) console.log(i, 'n', f.n.map((v) => v.toFixed(2)).join(','), 'u', f.u.join('..'), 'y', f.y.join('..'), 'g', f.g, 'out', f.out); });
  const ps = b.planes.map((p, i) => [i, p]).filter(([, p]) => p.yT - p.yE > 0.5 || p.slope < 10);
  for (const [i, p] of ps) console.log('plane', i, p.kind, 'slope', p.slope, 'y', p.yE, p.yT, 'fall', p.fall.map((v) => v.toFixed(2)).join(','));
}
