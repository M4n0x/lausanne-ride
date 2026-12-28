#!/usr/bin/env node
// Tree pits by rule (w19): every trunk that rises out of asphalt, slabs or setts stands in an opening of the paving -> public/data/trees/pits.bin.gz
//
//   node pipeline/trees/pits.mjs      after build.mjs and all that stands on the ground (props, docks, guards.mjs); about 15 s
//
// The surface at a trunk is what the game draws there: the triangles of the streets layer, else the measured cover of the ground (pipeline/cover). A pit is
// turned with the nearest kerb, else with the nearest way or house front. It is as large as there is room for up to 1.2 to 2 m (big trees more than small ones),
// and trees along one street on one surface get one size, one filling and one edging. It keeps off everything `blocked` lists; under LEAST there is none.
// Its nine corners lie on the drawn surface, so high that no point of it is below that. A trunk in the lane of a street gets none (list: --lanes).
import fs from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { loadWorld } from '../../src/robot/load-world.js';
import { buildRoads, decodeAreas } from '../../src/world/roads/build.js';
import { SurfaceGrid } from '../../src/world/roads/surface.js';
import { edgeGap, pieces, Corner } from '../../src/world/roads/edges.js';
import { classAt, KIND, parseCover } from '../../src/world/terrain/cover.js';
import { parseDetails } from '../../src/world/buildings/details.js';
import { dockLayout } from '../../src/world/docks/layout.js';
import { parseTrees, TREES_FILE } from '../../src/world/trees/format.js';
import { cornersOf, encodePits, FILL, PITS_FILE, STEEL } from '../../src/world/trees/pits.js';

const data = new URL('../../public/data/', import.meta.url);
const read = (p) => { const b = fs.readFileSync(new URL(p, data)); return b[0] === 31 && b[1] === 139 ? gunzipSync(b) : b; };
const json = (p) => JSON.parse(read(p)), bytes = (p) => { const b = read(p); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
export const STEEP = 0.35, LEAST = 0.6;                     // m: a smaller one is no pit
const DRIVABLE = /^(primary|secondary|tertiary|residential|unclassified|living_street|service|busway|bus_guideway)(_link)?$/;
const LANE = 0.2, HOUSE = 0.1, DOOR = 1.3, DOCK = 1.2, STEP = 0.07, CELL = 0.1, FAR = 1.7;
// (w22) The row on the lake side of the Quai de Belgique and the Quai d'Ouchy stands in islands of grass between the cycle path and the walking path. Laid flat, photos of September 2023 show
// 49 of them: from 1.65 to 3.35 m behind the kerb (`path`: what stays free for the cyclists), 5 to 7 m long; the laser of 2025 is brighter there than on the paving. `far`: how far to look for room.
export const ISLAND = { w: 1.7, h: 6.2, far: 3.5, from: 4, to: 6.5, west: -345, east: 522, path: 1.6 };
export const onIsland = (ways, t) => t.x > ISLAND.west && t.x < ISLAND.east && ways.some((w) => { for (let i = 0; i + 3 < w.pts.length; i += 2) { const [a, b, c, d] = w.pts.slice(i, i + 4), e = c - a, f = d - b, l = Math.hypot(e, f), u = ((t.x - a) * e + (t.z - b) * f) / l, s = Math.sign(e) * (e * (t.z - b) - f * (t.x - a)) / l; if (u >= -0.5 && u <= l + 0.5 && s > ISLAND.from && s < ISLAND.to) return true; } return false; });

/** Buckets of things by 8 m cells */
function buckets() {
  const m = new Map(), key = (x, z) => Math.floor(x / 8) * 4096 + Math.floor(z / 8);
  return {
    put(x0, z0, x1, z1, r, v) {
      for (let i = Math.floor((Math.min(x0, x1) - r) / 8); i <= Math.floor((Math.max(x0, x1) + r) / 8); i++)
        for (let j = Math.floor((Math.min(z0, z1) - r) / 8); j <= Math.floor((Math.max(z0, z1) + r) / 8); j++) { const k = i * 4096 + j; if (!m.has(k)) m.set(k, []); m.get(k).push(v); }
    },
    at: (x, z) => m.get(key(x, z)) ?? [],
  };
}
const near = (s, x, z) => { const dx = s[2] - s[0], dz = s[3] - s[1], l = dx * dx + dz * dz, u = l ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / l)) : 0; return Math.hypot(x - s[0] - dx * u, z - s[1] - dz * u); };

/** What is drawn and what stands round the trees. */
export async function scene() {
  const W = await loadWorld(), hf = W.heightfield, trees = parseTrees(bytes(TREES_FILE)), render = json('roads/render.json');
  const drawn = await buildRoads({
    roads: json('roads/roads.json'), render, bridges: json('roads/bridges.json'), areaData: decodeAreas(bytes('roads/areas.bin.gz')), hf,
    markings: json('roads/markings.json.gz'), roofways: json('buildings/roofways.json'), skipSteps: new Set(json('heroes/heroes.json').escaliers?.roadWays ?? []),
  });
  const top = new SurfaceGrid(drawn.geos, ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel', 'steps', 'wood', 'curb']), paint = new SurfaceGrid(drawn.geos, ['markings']);
  await top.build(); await paint.build();
  const cover = parseCover(read('terrain/cover.bin.gz')), CLASS = Object.fromEntries(Object.entries(KIND).map(([k, v]) => [v, k]));
  /** What the game draws at a place: a group of the streets, or a class of the ground; y: how high. */
  const surface = (x, z) => { const h = hf.getHeight(x, z), q = top.top(x, z, undefined, h + 0.6); return q.group && q.y > h - 0.12 ? { y: Math.max(h, q.y), group: q.group } : { y: h, group: null }; };
  const under = (t) => surface(t.x, t.z).group ?? `ground ${CLASS[classAt(cover, t.x, t.z)]}`;

  const lanes = buckets(), lines = buckets(), solids = buckets(), rounds = buckets(), corners = buckets(), others = buckets();
  for (const w of W.roads.ways) {
    if (w.tunnel || w.indoor || w.area) continue;
    for (const p of pieces(w)) if (DRIVABLE.test(w.kind)) lanes.put(p.x0, p.z0, p.x1, p.z1, p.half + 1, p);
    for (let i = 0; i + 3 < w.pts.length; i += 2) lines.put(...w.pts.slice(i, i + 4), 14, { s: w.pts.slice(i, i + 4), name: w.name || `way ${w.id}` });
  }
  const kerbs = buckets();
  for (const { pts } of drawn.curbs) for (let i = 0; i + 3 < pts.length; i += 2) kerbs.put(...pts.slice(i, i + 4), 5, pts.slice(i, i + 4));
  for (const r of render.corners) { const c = new Corner(r); if (c.open) corners.put(c.x - c.T, c.z - c.T, c.x + c.T, c.z + c.T, 1, c); }
  for (const s of W.world.walls) if (s.kind !== 'bounds' && !(s.id !== null && W.world._gone.has(s.id))) solids.put(s.x0, s.z0, s.x1, s.z1, 3, [s.x0, s.z0, s.x1, s.z1, s.yMin, s.yMax, s.kind === 'building']);
  for (const c of W.world.circles) if (c.kind !== 'tree') rounds.put(c.x, c.z, c.x, c.z, 3, [c.x, c.z, c.r + 0.05]);
  for (let i = 0; i < drawn.decals.length; i += 7) rounds.put(drawn.decals[i], drawn.decals[i + 2], drawn.decals[i], drawn.decals[i + 2], 3, [drawn.decals[i], drawn.decals[i + 2], 0.45]);
  const D = parseDetails(bytes('buildings/details.bin.gz'));       // one steps out of a door on to paving, 1.3 m of it
  for (let i = 0; i < D.n; i++) if (D.kind[i] === 3) { const x = D.x[i] + Math.sin(D.h[i]) * 0.65, z = D.z[i] - Math.cos(D.h[i]) * 0.65; rounds.put(x, z, x, z, 3, [x, z, DOOR / 2]); }
  const docks = W.docks.docks.map((d) => dockLayout(d));
  trees.forEach((t, i) => others.put(t.x, t.z, t.x, t.z, 4, i));

  /** What a pit of tree i must not reach, or null: seen from its trunk, which stands on `own` */
  function blocked(x, z, t, own) {
    const q = surface(x, z);
    if (q.group === 'curb' || q.group === 'steps' || q.group === 'wood') return q.group;
    if (q.group === 'asphalt' && own !== 'asphalt') return 'carriageway';
    if (lanes.at(x, z).some((p) => edgeGap(p, x, z) < LANE) || corners.at(x, z).some((c) => c.drives(x, z))) return 'carriageway';
    if (paint.top(x, z, undefined, q.y + 0.5).y > q.y - 0.1) return 'paint';
    for (const s of solids.at(x, z)) if (s[5] > q.y + 0.15 && s[4] < q.y + 1.5 && near(s, x, z) < HOUSE) return s[6] ? 'house' : 'wall';
    if (W.world.insideSolid(x, z, q.y) !== null) return 'house';
    if (rounds.at(x, z).some(([a, b, r]) => Math.hypot(x - a, z - b) < r)) return 'thing';
    if (docks.some((d) => Math.abs(d.at(0, 0)[0] - x) < 25 && Math.abs(d.at(0, 0)[1] - z) < 25 && d.distance(x, z) < DOCK)) return 'dock';
    const mine = Math.hypot(x - t.x, z - t.z) + 0.05;
    if (others.at(x, z).some((j) => trees[j] !== t && Math.hypot(x - trees[j].x, z - trees[j].z) < mine)) return 'tree';
    return null;
  }
  const inLane = (x, z) => lanes.at(x, z).some((p) => edgeGap(p, x, z) < 0) || corners.at(x, z).some((c) => c.drives(x, z));
  return { W, hf, trees, surface, under, blocked, inLane, kerbs, lines, solids };
}

export const HARD = new Set(['asphalt', 'sidewalk', 'pavers', 'slabs', 'curb', 'ground asphalt', 'ground paving']);
const turn = (s) => { const a = Math.round(Math.atan2(s[2] - s[0], -(s[3] - s[1])) / Math.PI * 256); return (((a % 256) + 256) % 256) * Math.PI / 256; };        // of the line, half turn, in the steps of the file
const least = (list, x, z, max, of = (s) => s) => { let b = null, d = max; for (const q of list) { const e = near(of(q), x, z); if (e < d) { d = e; b = q; } } return b; };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const S = await scene(), { trees, hf } = S, quay = S.W.roads.ways.filter((w) => !w.tunnel && w.kind === 'tertiary' && /^Quai (de Belgique|d'Ouchy)$/.test(w.name || '')), count = {}, inLanes = [], groups = new Map(), all = [];
  trees.forEach((t, i) => {
    const own = t.sunk < 0 ? 'terrace' : S.under(t);
    count[own] = (count[own] || 0) + 1;
    if (!HARD.has(own)) return;
    if (S.inLane(t.x, t.z)) { inLanes.push([t.x, t.z, t.height]); return; }
    const g = Math.hypot(hf.getHeight(t.x + 1, t.z) - hf.getHeight(t.x - 1, t.z), hf.getHeight(t.x, t.z + 1) - hf.getHeight(t.x, t.z - 1)) / 2;
    if (g > STEEP) { count.steep = (count.steep || 0) + 1; return; }
    const way = least(S.lines.at(t.x, t.z), t.x, t.z, 14, (q) => q.s), kerb = least(S.kerbs.at(t.x, t.z), t.x, t.z, 5), wall = least(S.solids.at(t.x, t.z), t.x, t.z, 6);
    const heading = turn(kerb ?? way?.s ?? wall ?? [0, 0, 0, -1]);
    const key = `${way?.name ?? `yard ${Math.floor(t.x / 60)},${Math.floor(t.z / 60)}`}/${own}`;
    // what is free round the trunk, in the pit's own axes: sums over the grid, so that a rectangle is one look
    const island = onIsland(quay, t), mid = Math.round((island ? ISLAND.far : FAR) / CELL), N = 2 * mid, path = island && kerb ? Math.min(ISLAND.path, near(kerb, t.x, t.z) - 0.35) : 0, c = Math.cos(heading), s = Math.sin(heading), sum = new Int32Array((N + 1) * (N + 1));
    for (let b = 0; b < N; b++) for (let a = 0, row = 0; a < N; a++) {
      const u = (a + 0.5 - mid) * CELL, v = (b + 0.5 - mid) * CELL;
      if (Math.max(Math.abs(u), Math.abs(v)) > 0.2 && ((path > 0 && near(kerb, t.x + c * u + s * v, t.z + s * u - c * v) < path) || S.blocked(t.x + c * u + s * v, t.z + s * u - c * v, t, own))) row++;     // (the trunk itself stands where it stands)
      sum[(b + 1) * (N + 1) + a + 1] = sum[b * (N + 1) + a + 1] + row;
    }
    const e = { t, i, own, heading, sum, mid, island, big: Math.min(2, Math.max(1.2, 0.9 + 0.055 * t.height)) };
    all.push(e); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(e);
  });

  /** The best rectangle round the trunk of at most w x h m: large, and the trunk near its middle. -> reach [left, right, back, ahead] in cells */
  const fit = ({ sum, mid }, w, h) => {
    let best = null, score = -Infinity; const at = (a, b) => sum[(mid + b) * (2 * mid + 1) + mid + a];
    const W2 = Math.round(w / CELL), H2 = Math.round(h / CELL), from = 2, a1 = Math.min(mid, W2 - from), b1 = Math.min(mid, H2 - from);
    for (let l = from; l <= a1; l++) for (let r = from; r <= Math.min(a1, W2 - l); r++) for (let b = from; b <= b1; b++) for (let f = from; f <= Math.min(b1, H2 - b); f++) {
      const q = (l + r) * (b + f) - 1.2 * Math.abs(l - r) - 1.2 * Math.abs(b - f) - 1.5 * Math.abs(l + r - b - f);
      if (q > score && at(r, f) - at(-l, f) - at(r, -b) + at(-l, -b) === 0) { score = q; best = [l, r, b, f]; }
    }
    return best;
  };
  const some = (list, p) => list.sort((a, b) => a - b)[Math.floor(p * (list.length - 1))], pits = [], none = [];
  let islands = 0;
  for (const list of groups.values()) for (let k = list.length - 1; k >= 0; k--) {
    const e = list[k]; if (!e.island) continue;
    for (let h = ISLAND.h; h >= 2; h -= 0.4) {
      const reach = fit(e, ISLAND.w, h), rise = reach && lay(e, reach.map((v) => v * CELL));
      if (!rise || (reach[0] + reach[1]) * CELL < 0.9) continue;
      pits.push({ tree: e.i, heading: e.heading, reach: reach.map((v) => v * CELL), look: FILL.grass, rise }); list.splice(k, 1); islands++; break;
    }
  }
  console.log({ islands });
  for (const [key, list] of groups) {
    if (!list.length) continue;
    const big = some(list.map((e) => e.big), 0.5), R = list.map((e) => fit(e, big, big)), ok = R.filter(Boolean);
    const w = some(ok.map((r) => (r[0] + r[1]) * CELL), 0.4) ?? 0, h = some(ok.map((r) => (r[2] + r[3]) * CELL), 0.4) ?? 0;     // what most trees of the street have room for
    let hash = 7; for (const ch of key) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) >>> 0;
    const square = /^(pavers|slabs)$/.test(list[0].own), look = square ? FILL.grate : (hash % 3 ? FILL.earth : FILL.gravel) + (hash % 5 < 2 ? STEEL : 0);
    for (const e of list) {
      let reach = fit(e, Math.max(w, 1), Math.max(h, 1)), rise = null, W1 = w, H1 = h;
      for (; reach && !rise; reach = rise ? reach : fit(e, W1 = Math.max(0.4, W1 - 0.2), H1 = Math.max(0.4, H1 - 0.2))) {
        if ((reach[0] + reach[1]) * CELL < LEAST - 1e-6 || (reach[2] + reach[3]) * CELL < LEAST - 1e-6) { reach = null; break; }
        rise = lay(e, reach.map((v) => v * CELL));
        if (rise) break;
        if (W1 <= 0.4 && H1 <= 0.4) { reach = null; break; }
      }
      if (!reach || !rise) { none.push([e.t.x, e.t.z]); continue; }
      const r = reach.map((v) => v * CELL), tight = Math.min(r[0] + r[1], r[2] + r[3]) < 0.95;
      pits.push({ tree: e.i, heading: e.heading, reach: r, look: look === FILL.grate && tight ? FILL.gravel + STEEL : look, rise });
    }
  }
  /** Heights of its nine corners over the ground: nowhere under the drawn surface. null: a step or an edge runs through it */
  function lay({ t, heading }, reach) {
    const C = cornersOf({ heading, reach }, t.x, t.z), Y = C.map(([x, z]) => S.surface(x, z).y), M = 9;
    let up = 0;
    for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) {
      const u = a / (M - 1) * 2, v = b / (M - 1) * 2, i = Math.min(1, Math.floor(u)), j = Math.min(1, Math.floor(v)), p = u - i, q = v - j, k = j * 3 + i;
      const y = p > q ? Y[k] + (Y[k + 1] - Y[k]) * p + (Y[k + 4] - Y[k + 1]) * q : Y[k] + (Y[k + 4] - Y[k + 3]) * p + (Y[k + 3] - Y[k]) * q;
      const x = C[0][0] + (C[2][0] - C[0][0]) * u / 2 + (C[6][0] - C[0][0]) * v / 2, z = C[0][1] + (C[2][1] - C[0][1]) * u / 2 + (C[6][1] - C[0][1]) * v / 2, d = S.surface(x, z).y - y;
      if (Math.abs(d) > STEP) return null;
      up = Math.max(up, d);
    }
    if (up > 0.045) return null;
    return C.map(([x, z], k) => Y[k] + up + 0.008 - hf.getHeight(x, z));
  }
  pits.sort((a, b) => a.tree - b.tree);
  const bin = gzipSync(encodePits(pits, trees), { level: 9 });
  fs.writeFileSync(new URL(PITS_FILE, data), bin);
  const sizes = pits.map((p) => (p.reach[0] + p.reach[1]) * (p.reach[2] + p.reach[3])).sort((a, b) => a - b);
  console.log({ trunksOn: count, pits: pits.length, grates: pits.filter((p) => p.look === FILL.grate).length, gravel: pits.filter((p) => (p.look & 3) === FILL.gravel).length, streets: groups.size, noRoom: none.length, inLanes: inLanes.length,
    m2: [0.1, 0.5, 0.9].map((q) => +sizes[Math.floor(q * sizes.length)].toFixed(2)), bytes: bin.length });
  if (process.argv.includes('--lanes')) console.log(JSON.stringify(inLanes));
  if (process.argv.includes('--none')) console.log(JSON.stringify(none));
}
