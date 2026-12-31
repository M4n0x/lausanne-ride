#!/usr/bin/env node
// Houses with a front of their own (hero-* layers, heroes): what is still drawn of the surveyed house there, and where a new wall is missing.
//
//   node tools/leftovers.mjs [--json out.json] [--top 20] [--step 0.4]
//
//   front    a surveyed wall stands before the new wall, up to 1.2 m
//   opening  a surveyed wall is seen in an opening of the new front, up to 0.5 m behind it (only where the new front covers most of the wall:
//            pilasters and cornices set on a surveyed wall that stays are no openings)
//   roof     a surveyed roof lies over the new roof, up to 1.5 m (over a new ceiling it is the roof of that room: it stays)
//   small    a balcony, awning, door or shop front of the surveyed house on a new wall (kept shops do not count)
//   free     one of these with no wall behind it at all: its wall was hidden for a new one that stands further back (report 141)
//   air      a new wall ends above the ground: nothing 0.3 m over it, a wall higher up
//   hole     the outline of a replaced house has no wall at all: one looks (or the wall ends) more than 7 m into it (`misses`)
//
// Everything is measured on what the game draws at close range: the models of the layers and the triangles of the buildings layer that
// ctx.hiddenBuildings / hiddenBuildingParts leave standing (src/world/buildings/hide.js); for holes also the stations of the metro. test/leftovers.test.js keeps the numbers.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { assets } from '../src/core/assets.js';
import { CONFIG } from '../src/core/config.js';
import { Events } from '../src/core/events.js';
import { Heightfield } from '../src/core/heightfield.js';
import { inRing, isHiddenAt, partsById } from '../src/world/buildings/hide.js';
import buildingsLayer from '../src/world/buildings/index.js';
import { parseDetails } from '../src/world/buildings/details.js';
import { parseShopfronts } from '../src/world/buildings/shopfronts.js';
import { parseFootprints } from '../src/world/buildings/colliders.js';
import { loadMaybeGz } from '../src/world/buildings/load.js';

const UP = [0, 1, 0];

// ------------------------------------------------------------------ the new houses
/** Every model at close range: [{ key, tri: Float32Array(9 n), col: Float32Array(3 n) }], and what its layer hides. */
export async function heroes(hf) {
  const out = [], hidden = new Set(), parts = [];
  const add = (key, builders, to = null) => {
    const list = [], col = [];
    for (const B of builders) for (const p of Object.values(B.parts)) {
      const a = p.pos?.array ?? p.pos ?? [], n = p.pos?.n ?? a.length;
      const v = p.idx?.length ? Array.from(p.idx.slice?.(0, p.ni ?? p.idx.length) ?? p.idx, (i) => 3 * i) : null, m = v ? v.length : n / 3;
      for (let i = 0; i < m; i++) { const o = v ? v[i] : 3 * i; if (to) { const [x, z] = to(a[o], a[o + 2]); list.push(x, a[o + 1], z); } else list.push(a[o], a[o + 1], a[o + 2]); }
      // the stored colour (linear, 0..1) of every triangle: that of its first corner
      const c = p.col?.array ?? p.col, k = c ? Math.round((p.col.n ?? c.length) / a.length * 3) : 0, one = c instanceof Uint8Array ? 255 : 1;
      for (let i = 0; i < m; i += 3) { const o = k * (v ? v[i] / 3 : i); for (let q = 0; q < 3; q++) col.push(c ? c[o + q] / one : 1); }
    }
    out.push({ key, tri: Float32Array.from(list), col: Float32Array.from(col) });
  };
  const ground = (x, z) => hf.getHeight(x, z), mod = (p) => import(`../src/world/${p}`), json = (p) => assets.loadJSON(p);
  { // Ouchy
    const { buildBuilding } = await mod('hero-ouchy/build.js'), d = await json('hero-ouchy/ouchy.json');
    for (const b of d.buildings) { add(b.key, [buildBuilding(b, 'near')]); b.ids.forEach((i) => hidden.add(i)); parts.push(...(b.parts ?? [])); }
  }
  { // Palud and the well-known houses
    const { buildAll, hiddenParts } = await mod('hero-palud/index.js'), d = await json('hero-palud/palud.json');
    for (const [k, b] of Object.entries(buildAll(d, hf, { deep: true }))) add(k, [b.near]);
    Object.values(d).flatMap((q) => q?.hide ?? []).forEach((i) => hidden.add(i)); parts.push(...hiddenParts(d));
  }
  { // Lakeside
    const { buildLakeside } = await mod('hero-lakeside/models.js'), d = await json('hero-lakeside/lakeside.json');
    for (const s of buildLakeside(d, ground).sites) { add(s.site.key, [s.near]); s.site.ids.forEach((i) => hidden.add(i)); }
  }
  { // Saint-François
    const { buildStFrancois } = await mod('hero-stfrancois/build.js'), { buildChapel } = await mod('hero-stfrancois/chapel.js'), d = await json('hero-stfrancois/stfrancois.json');
    for (const b of d.buildings) { add(b.key, [buildStFrancois(d, { lod: 'near', only: [b.key] }).builder]); b.ids.forEach((i) => hidden.add(i)); }
    if (d.chapel) { add(d.chapel.key, [buildChapel(d.chapel).builder]); (d.chapel.ids ?? []).forEach((i) => hidden.add(i)); }
  }
  { // Flon
    const { buildFlon } = await mod('hero-flon/models.js'), b = buildFlon(await json('hero-flon/flon.json'), ground);
    add('flon', [b.near]); b.ids.forEach((i) => hidden.add(i)); parts.push(...b.parts);
  }
  { // Station
    const { Builder } = await mod('hero-gare/geom.js'), { pieceTasks } = await mod('hero-gare/pieces.js'), { makeFrame, platformAt } = await mod('hero-gare/layout.js'), D = await json('hero-gare/gare.json');
    const fr = makeFrame(D.frame), p1 = platformAt(D, '1'), env = { ground: (u, v) => ground(...fr.toWorld(u, v)) };
    env.south = (u) => { const p = p1(u); return p ? p[2] : env.ground(u, D.station.wing.vS + 3); };
    const B = new Builder(); for (const t of pieceTasks(B, D, env, 'near')) t();
    const { buildCanopies } = await mod('hero-gare/canopy.js'), C = new Builder(); buildCanopies(C, D, 'near');      // (the roofs over the platforms)
    add('gare', [B, C], (x, z) => fr.toWorld(x, z)); D.ids.forEach((i) => hidden.add(i));
  }
  { // cathedral, Colombes
    const { buildCathedral, CATHEDRAL_ID } = await mod('heroes/cathedral.js'), { buildColombes, COLOMBES } = await mod('heroes/colombes.js');
    add('cathedral', [buildCathedral({ near: true })]); add('colombes', [buildColombes(ground)]); hidden.add(CATHEDRAL_ID); hidden.add(COLOMBES.building);
  }
  return { models: out, hidden, parts };
}

// ------------------------------------------------------------------ rays
const CELL = 2, cellOf = (i, k) => i * 16384 + k;
/** Triangles in a grid over the plan; hit(p, d, far, test?) = nearest distance along d with its triangle, or null. */
export function rays(models) {
  const n = models.reduce((s, m) => s + m.tri.length / 9, 0), T = new Float32Array(9 * n), own = new Uint16Array(n), grid = new Map(), seen = new Uint32Array(n);
  let t = 0, stamp = 0;
  models.forEach((m, mi) => { T.set(m.tri, 9 * t); own.fill(mi, t, t + m.tri.length / 9); t += m.tri.length / 9; });
  const N = new Float32Array(3 * n), box = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const o = 9 * i, u = [T[o + 3] - T[o], T[o + 4] - T[o + 1], T[o + 5] - T[o + 2]], v = [T[o + 6] - T[o], T[o + 7] - T[o + 1], T[o + 8] - T[o + 2]];
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...c) || 1;
    N.set(c.map((q) => q / l), 3 * i);
    const x0 = Math.min(T[o], T[o + 3], T[o + 6]), x1 = Math.max(T[o], T[o + 3], T[o + 6]), z0 = Math.min(T[o + 2], T[o + 5], T[o + 8]), z1 = Math.max(T[o + 2], T[o + 5], T[o + 8]);
    box[0] = Math.min(box[0], x0); box[1] = Math.min(box[1], z0); box[2] = Math.max(box[2], x1); box[3] = Math.max(box[3], z1);
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const k = cellOf(a, b), q = grid.get(k); if (q) q.push(i); else grid.set(k, [i]); }
  }
  const near = (x, z) => grid.has(cellOf(Math.floor(x / CELL), Math.floor(z / CELL)));
  function hit(p, d, far, from = 0.01, test = null) {
    stamp++;
    let best = far, who = -1;
    // from cell to cell along the ray: at toX it crosses the next line x = ..., at toZ the next line z = ... (distances from p)
    let cx = Math.floor(p[0] / CELL), cz = Math.floor(p[2] / CELL);
    const line = (v, q, c) => (v ? ((c + (v > 0 ? 1 : 0)) * CELL - q) / v : Infinity);
    for (let at = 0; at <= far;) {
      const toX = line(d[0], p[0], cx), toZ = line(d[2], p[2], cz), k = cellOf(cx, cz);
      at = Math.min(toX, toZ); if (toX <= toZ) cx += d[0] > 0 ? 1 : -1; else cz += d[2] > 0 ? 1 : -1;
      for (const i of grid.get(k) ?? []) {
        if (seen[i] === stamp) continue; seen[i] = stamp;
        const o = 9 * i, e0 = T[o + 3] - T[o], e1 = T[o + 4] - T[o + 1], e2 = T[o + 5] - T[o + 2], f0 = T[o + 6] - T[o], f1 = T[o + 7] - T[o + 1], f2 = T[o + 8] - T[o + 2];
        const h0 = d[1] * f2 - d[2] * f1, h1 = d[2] * f0 - d[0] * f2, h2 = d[0] * f1 - d[1] * f0, a = e0 * h0 + e1 * h1 + e2 * h2;
        if (Math.abs(a) < 1e-9) continue;
        const s0 = p[0] - T[o], s1 = p[1] - T[o + 1], s2 = p[2] - T[o + 2], u = (s0 * h0 + s1 * h1 + s2 * h2) / a;
        if (u < -1e-4 || u > 1.0001) continue;
        const q0 = s1 * e2 - s2 * e1, q1 = s2 * e0 - s0 * e2, q2 = s0 * e1 - s1 * e0, v = (d[0] * q0 + d[1] * q1 + d[2] * q2) / a;
        if (v < -1e-4 || u + v > 1.0001) continue;
        const r = (f0 * q0 + f1 * q1 + f2 * q2) / a;
        if (r > from && r < best && (!test || test(i))) { best = r; who = i; }
      }
    }
    return who < 0 ? null : { r: best, i: who, own: own[who], n: [N[3 * who], N[3 * who + 1], N[3 * who + 2]] };
  }
  return { hit, near, box, models };
}

/** Entrances and halls of the metro (they stand in the ground floor of some of these houses), as a model for `rays`. */
async function metro(hf) {
  const { planStructures, buildStatic } = await import('../src/world/metro/structures.js'), data = await assets.loadJSON('metro/metro.json');
  const tile = Object.assign(() => [0, 0, 1, 1], { wide: () => [[0, 0], [1, 0], [1, 1], [0, 1]] }), own = (e) => ({ ...e, sign: 'x', band: 'x', word: 'x' });
  const S = buildStatic(planStructures(data, hf), hf, { entrances: data.entrances.map(own), tile, stairwells: data.stairwells.map(own) });
  return [S.opaque, S.glass].filter((g) => g?.index?.length).map((g) => ({ key: 'metro', tri: Float32Array.from(Array.from(g.index).flatMap((i) => [g.position[3 * i], g.position[3 * i + 1], g.position[3 * i + 2]])) }));
}

// ------------------------------------------------------------------ roofs
/** The new roof up to 1.5 m under the point p of a surveyed roof that looks along n, or null. A new face that looks down is a ceiling: the surveyed roof is the lid of that room and stays. */
export function roofUnder(R, p, n) {
  const dn = R.hit(p, [0, -1, 0], 1.5);
  return dn && dn.n[1] > 0.55 && dn.n[0] * n[0] + dn.n[1] * n[1] + dn.n[2] * n[2] > 0.8 ? dn : null;
}

// ------------------------------------------------------------------ holes
const LOOK = [0.3, 1.2, 3]; // m over the ground
/**
 * From 1.5 m before the point `at` (x, ground, z) of the outline of a replaced house into it: the heights (LOOK) at which no wall stands within 7 m.
 * N: direction out of the house. h: height of what stood there; over the roof of a low part one looks into the open, there never was a wall.
 * R: the new houses, more: whatever else is drawn. Inside a new room (a floor over the ground, a roof over that) one stands on its floor;
 * a yard the new house has roofed over, or a wall it has moved out, is no hole.
 */
export function misses(R, more, at, N, h) {
  const I = [-N[0], 0, -N[2]], x = at[0] + N[0] * 1.5, z = at[2] + N[2] * 1.5; // (a look begins 2 cm earlier: a wall may stand at the very place, w27)
  const hit = (p, d, far) => { const o = p.map((v, i) => v - d[i] * 0.02); return R.hit(o, d, far + 0.02, 0) || more.some((m) => m.hit(o, d, far + 0.02, 0)); };
  const f = R.hit([x, at[1], z], UP, 2.5), floor = f && f.n[1] > 0.9 && R.hit([x, at[1] + f.r + 0.05, z], UP, 60) ? f.r : 0;
  return LOOK.filter((dy) => { const p = [x, at[1] + floor + dy, z]; return dy < h - 0.2 && !hit(p, I, 8.5) && !(R.hit(p, UP, 60) && hit(p, N, 60)); });
}

// ------------------------------------------------------------------ the surveyed houses
/** Triangles of the buildings layer (walls, roofs, parts on the roofs): [{ id, v, gone }], gone = the layer itself has dropped it for the new house. */
export async function surveyed(box, H) {
  const camera = new THREE.PerspectiveCamera(60, 1.7, 1, 20000);
  const L = await buildingsLayer.load({ THREE, assets, scene: new THREE.Scene(), camera, config: CONFIG, quality: { shadows: false }, events: new Events(), state: 'loading', progress() {}, hiddenBuildings: new Set(H.hidden), hiddenBuildingParts: [...H.parts] });
  const out = [];
  for (const g of L.groups) {
    const P = g.full.attributes.position, s = g.mesh.scale.x, o = g.mesh.position, { idx } = g.src, I = g.full.index.array, left = new Set();
    for (let k = 0; k < I.length; k += 3) left.add(`${I[k]},${I[k + 1]},${I[k + 2]}`);
    for (let r = 0; r < g.bld.length; r += 3) for (let t = g.bld[r + 1]; t < g.bld[r + 1] + g.bld[r + 2]; t++) {
      const v = new Float32Array(9); let inBox = false;
      for (let k = 0; k < 3; k++) { const i = idx[3 * t + k]; v[3 * k] = o.x + P.getX(i) * s; v[3 * k + 1] = o.y + P.getY(i) * s; v[3 * k + 2] = o.z + P.getZ(i) * s; if (v[3 * k] > box[0] - 2 && v[3 * k] < box[2] + 2 && v[3 * k + 2] > box[1] - 2 && v[3 * k + 2] < box[3] + 2) inBox = true; }
      if (inBox) out.push({ id: g.bld[r], v, gone: !left.has(`${idx[3 * t]},${idx[3 * t + 1]},${idx[3 * t + 2]}`) });
    }
  }
  L.dispose();
  return out;
}

/** Places that are meant so: [kind, model or house at a point, reason]; they are left out of the numbers. */
const MEANT = [
  ...['valentin', 'terreaux', 'saintpaul', 'chamblandes', 'villamont'].map((m) => ['front', m, 'the church keeps its surveyed walls, only windows and stones are set on them']),
  ['opening', 'terreaux', 'the tower of the same church: its louvres and stones are set on the surveyed wall'],
  ['roof', 'savoy', 'the surveyed pyramid on the new tower'],
  ['front', 'cathedral', 'the wooden cabin at the foot of the tower is a house of its own'],
  ['hole', [-756, -494], 'mudac: the survey has the building pit, the plaza lies there now'],
  ['hole', [15.4, -1075], 'Palais de Rumine: one open yard instead of three, seen from the air only'],
];
/** … and single spots: [kind, x, z, within m, reason]; the rest of the house still counts. Each was looked at in a picture and in the laser survey of 2025. */
const SPOTS = [
  ['hole', 628, -1107, 4.6, 'CHUV: the small house on the south terrace is gone, the laser sees flat ground at 563.5 m'],
  ['hole', 744.7, -1288.9, 2, 'children\'s hospital: this corner of the old wing is open ground now (582 m)'],
  ['hole', 730.9, -1287.5, 1.5, 'children\'s hospital: the old wing reached further south, ground at 579 m now'],
  ['roof', 314.55, -563.1, 2.2, 'Avenue d\'Etraz: a surveyed plant box (2.8 x 3.3 m) stands on the new flat roof (529.5 m), as in the laser'],
  ['roof', -201.4, -601.3, 1.2, 'Lausanne Palace: the main roof (523.1 m) begins over the back of the dormer (521.9 m), the laser sees both'],
  // small houses of their own before a new front (their walls face it since every wall of the city faces the street, before they were seen from behind and not counted)
  ['roof', -74.5, -938.4, 3.2, 'Place de la Riponne 4: the roof of the south part is 0.9 to 1 m higher and overhangs the new slope by half a metre, in the laser too'],
  ['front', 510.5, -1314.3, 5, 'university institutes: the three garages'],
  ['front', 527.2, -640.1, 3, 'swimming hall: the flat box with a lawn on it'],
  ['front', 99.2, -1118.9, 12, 'parliament: the box on the roof terrace'],
  ['hole', -95.9, -538.3, 1.5, 'post office: the hall in the yard is pulled down, a deck lies there at the level of the street (494.7 m in the laser of 2025)'],
  ['hole', 82.05, -1121.9, 1.7, 'Parlement: the passage between the old house and the glazed hall is open'],
  ['hole', 73.2, -281, 2.6, 'Tour Edipresse: the drive passes under the lobby to the yard behind it (street photo of 2018, the laser sees 458.4 m on both sides)'],
  ['hole', 63.4, -284.7, 0.8, 'Tour Edipresse: the jamb of the same drive, at its west mouth'],
  ['hole', 80.9, -1102.9, 1.4, 'Parlement: over the low house on the garden side one looks into the yard'],
  ['hole', 208.4, -391, 3.2, 'opera: the survey has a niche in the back of the stage that is not there; the steel front stands 2.7 m before this bit of the outline (laser of 2025)'],
  ['hole', -18.5, -234, 1, 'the kiosk at Montriond: this bit of the outline lies in the shaft of the ramp, between its own walls and under the lawn'],
];
// the Tribunal cantonal has a hand of its own (its yard)
const ELSEWHERE = [[826, -578], [737, -622]];

/** The whole check: { list: [{ kind, model, house, area, x, y, z }], sum: { front, opening, roof, small, hole, air } }; areas in m2, holes and air in m of outline. */
export async function leftovers({ step = 0.4 } = {}) {
  const hf = await Heightfield.load(), H = await heroes(hf), R = rays(H.models), parts = partsById(H.parts), details = partsById(H.parts, false, true), M = rays(await metro(hf)), S = await surveyed(R.box, H), found = new Map();
  const gone = rays([{ key: 'gone', tri: Float32Array.from(S.filter((q) => q.gone).flatMap((q) => [...q.v])) }]);
  const rest = rays([{ key: 'survey', tri: Float32Array.from(S.filter((q) => !q.gone).flatMap((q) => [...q.v])) }]);
  const note = (kind, model, house, a, p, r = 0, N = [0, 0, 0]) => {
    if (SPOTS.some(([k, x, z, d]) => k === kind && Math.hypot(p[0] - x, p[2] - z) < d)) return;
    const k = `${kind}|${model}|${house}`, q = found.get(k) ?? found.set(k, { kind, model, house, area: 0, m: [0, 0, 0], at: [] }).get(k);
    q.area += a; p.forEach((v, i) => { q.m[i] += v * a; }); q.at.push([+p[0].toFixed(1), +p[1].toFixed(1), +p[2].toFixed(1), +a.toFixed(2), +r.toFixed(2), +N[0].toFixed(2), +N[2].toFixed(2)]);
  };
  const share = (p, N, T) => { // how much of the wall around (1.6 m) is new, within half a metre before p
    let n = 0, all = 0; const side = [0, 0, 0, 0];
    for (const du of [-1.6, -0.8, 0, 0.8, 1.6]) for (const dy of [-1.6, -0.8, 0, 0.8, 1.6]) {
      if (!du && !dy) continue;
      all++;
      const h = R.hit([p[0] + T[0] * du - N[0] * 0.05, p[1] + dy, p[2] + T[2] * du - N[2] * 0.05], N, 0.6, 0.02);
      if (h && Math.abs(h.n[0] * N[0] + h.n[2] * N[2]) > 0.8) { n++; if (!dy) side[du < 0 ? 0 : 1]++; if (!du) side[dy < 0 ? 2 : 3]++; }
    }
    return (side[0] && side[1]) || (side[2] && side[3]) ? n / all : 0;
  };
  for (const { id, v, gone: out } of S) {
    if (out) continue;
    const e = [v[3] - v[0], v[4] - v[1], v[5] - v[2]], f = [v[6] - v[0], v[7] - v[1], v[8] - v[2]], c = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...c);
    if (l < 1e-3) continue;
    const n = c.map((q) => q / l), area = l / 2, k = Math.max(1, Math.ceil(Math.sqrt(area) / step)), da = area / (k * k), wall = Math.abs(n[1]) < 0.3;
    for (let i = 0; i < k; i++) for (let j = 0; j < 2 * (k - i) - 1; j++) { // centres of k^2 equal triangles
      const w = j % 2 ? 2 / 3 : 1 / 3, a = (i + w) / k, b = ((j >> 1) + w) / k, p = [0, 1, 2].map((q) => v[q] + e[q] * a + f[q] * b);
      if (!R.near(p[0], p[2])) continue;
      if (wall) {
        const h = Math.hypot(n[0], n[2]), N = [n[0] / h, 0, n[2] / h], I = [-N[0], 0, -N[2]];
        if (R.hit(p, N, 3, 0.02) || rest.hit(p, N, 0.5, 0.02)) continue;                                                     // out of sight behind something new, or between two houses
        if (R.hit([p[0] + N[0] * 0.3, p[1], p[2] + N[2] * 0.3], UP, 60) && R.hit(p, N, 15, 0.02)) continue; // inside a new house
        const b2 = R.hit(p, I, 1.2, 0.0); // a new wall that looks the same way, not the back of one
        if (b2 && b2.n[0] * N[0] + b2.n[2] * N[2] > 0.8) { note('front', H.models[b2.own].key, id, da, p, b2.r, N); continue; }
        if (p[1] < hf.getHeight(p[0] + N[0] * 0.3, p[2] + N[2] * 0.3) + 0.05) continue;           // under the ground
        const T = [-N[2], 0, N[0]];
        if (share(p, N, T) > 0.5) { let own = null; for (const du of [-1.6, -0.8, 0.8, 1.6]) own ??= R.hit([p[0] + T[0] * du - N[0] * 0.05, p[1], p[2] + T[2] * du - N[2] * 0.05], N, 0.7); note('opening', own ? H.models[own.own].key : '?', id, da, p, own?.r, N); }
      } else if (n[1] > 0) {
        const dn = roofUnder(R, p, n);
        const wide = () => [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].filter(([dx, dz]) => R.hit([p[0] + dx, p[1] + 1, p[2] + dz], [0, -1, 0], 3.5)).length > 2; // not the new eaves under the edge of a roof that stays
        if (dn && !R.hit(p, UP, 25, 0.02) && wide()) note('roof', H.models[dn.own].key, id, da, p, dn.r);
      }
    }
  }
  // small parts: 0.6 m2 for each metre of width
  const D = parseDetails(await loadMaybeGz(assets, 'buildings/details.bin.gz')), kinds = ['balcony', 'awning', 'balcony', 'door'];
  const small = (id, x, y, z, N, w, what, shops) => {
    if (!R.near(x, z) || isHiddenAt(id, x - N[0] * 0.5, z - N[2] * 0.5, H.hidden, shops ? partsById(H.parts, true) : details)) return;
    const p = [x + N[0] * 0.3, y, z + N[2] * 0.3], b = R.hit(p, [-N[0], 0, -N[2]], 1.2);
    if (b && Math.abs(b.n[0] * N[0] + b.n[2] * N[2]) > 0.8 && !(shops && H.parts.some((q) => q.keepShops && q.id === id))) note('small', H.models[b.own].key, `${id} ${what}`, w * 0.6, [x, y, z]);
    const seen = () => !R.hit(p, N, 2.5) && !rest.hit(p, N, 2.5);                                                                // (nobody sees one behind a wall)
    if (!b && !rest.hit(p, [-N[0], 0, -N[2]], 0.9) && !M.hit(p, [-N[0], 0, -N[2]], 0.9) && seen()) note('free', 'outline', `${id} ${what}`, w * 0.6, [x, y, z]);
  };
  for (let i = 0; i < D.n; i++) small(D.building[i], D.x[i], D.y[i] + (D.kind[i] === 3 ? 1 : 0), D.z[i], [Math.sin(D.h[i]), 0, -Math.cos(D.h[i])], D.w[i], kinds[D.kind[i]], false);
  const F = parseShopfronts(await loadMaybeGz(assets, 'buildings/shopfronts.bin.gz'));
  for (let i = 0; i < F.n; i++) {
    const [x0, z0, x1, z1, y0, , y1] = F.f.slice(7 * i, 7 * i + 7), L = Math.hypot(x1 - x0, z1 - z0) || 1, N = [(z1 - z0) / L, 0, -(x1 - x0) / L];
    small(F.building[i], (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, N, L, 'shop', true);
  }
  // holes: along the outline of what was replaced, a look into the house 0.4, 1.2 and 3 m over the ground must end at a wall
  const all = parseFootprints(await loadMaybeGz(assets, 'buildings/footprints.bin.gz'));
  for (const { id, ring } of all) {
    const ps = parts?.get(id);
    if (!H.hidden.has(id) && !ps) continue;
    const m = ring.length / 2; let A = 0;
    for (let i = 0; i < m; i++) A += ring[2 * i] * ring[(2 * i + 3) % (2 * m)] - ring[(2 * i + 2) % (2 * m)] * ring[2 * i + 1];
    if (all.some((q) => q.id === id && q.ring !== ring && inRing((ring[0] + ring[2]) / 2, (ring[1] + ring[3]) / 2, q.ring))) A = -A; // a yard
    for (let i = 0; i < m; i++) {
      const a = [ring[2 * i], ring[2 * i + 1]], b = [ring[(2 * i + 2) % (2 * m)], ring[(2 * i + 3) % (2 * m)]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L < 2.5) continue;
      const s = Math.sign(A), N = [((b[1] - a[1]) / L) * s, 0, (-(b[0] - a[0]) / L) * s];
      for (let u = 1.25; u <= L - 1.25; u += 0.5) {
        const x = a[0] + ((b[0] - a[0]) * u) / L, z = a[1] + ((b[1] - a[1]) * u) / L;
        if (ps && !H.hidden.has(id) && !ps.some((r) => inRing(x - N[0] * 0.3, z - N[2] * 0.3, r))) continue;
        if (all.some((q) => q.ring !== ring && inRing(x + N[0] * 0.5, z + N[2] * 0.5, q.ring))) continue; // against another house
        const y = Math.max(hf.getHeight(x + N[0] * 0.6, z + N[2] * 0.6), hf.getHeight(x, z));
        const top = gone.hit([x - N[0] * 0.4, y + 80, z - N[2] * 0.4], [0, -1, 0], 79); // what stood there: a ramp or the lid of a cellar leaves no hole
        if (!top || 80 - top.r < 1.5) continue;
        if (all.filter((q) => q.id === id && inRing(x + N[0] * 1.5, z + N[2] * 1.5, q.ring)).length % 2) continue; // inside the house, between two of its parts
        const miss = misses(R, [rest, M], [x, y, z], N, 80 - top.r);
        if (miss.length) note(miss.length === 1 && miss[0] === 0.3 ? 'air' : 'hole', 'outline', id, 0.5, [x, y, z], 80 - top.r, N);
      }
    }
  }
  const at = ([x, z]) => all.filter((q) => inRing(x, z, q.ring)).map((q) => q.id), nearest = ([x, z]) => [...found.values()].filter((q) => q.model === 'outline').map((q) => [Math.min(...q.at.map((a) => Math.hypot(a[0] - x, a[2] - z))), q.house]).sort((a, b) => a[0] - b[0])[0];
  const skip = (q) => MEANT.some(([kind, m]) => kind === q.kind && (Array.isArray(m) ? nearest(m)?.[0] < 25 && nearest(m)[1] === q.house : m === q.model)) || (q.model === 'outline' && ELSEWHERE.some((p) => at(p).includes(q.house) || (nearest(p)?.[0] < 6 && nearest(p)[1] === q.house)));
  for (const [k, q] of found) if (skip(q)) found.delete(k);
  const list = [...found.values()].map((q) => ({ kind: q.kind, model: q.model, house: q.house, area: +q.area.toFixed(2), x: +(q.m[0] / q.area).toFixed(1), y: +(q.m[1] / q.area).toFixed(1), z: +(q.m[2] / q.area).toFixed(1), at: q.at })).sort((a, b) => b.area - a.area);
  const sum = Object.fromEntries(['front', 'opening', 'roof', 'small', 'free', 'hole', 'air'].map((k) => [k, +list.filter((q) => q.kind === k).reduce((s, q) => s + q.area, 0).toFixed(1)]));
  return { list, sum };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
  const r = await leftovers({ step: Number(arg('--step', 0.4)) });
  console.log(JSON.stringify(r.sum), r.list.filter((q) => q.area >= 0.5).length, 'places of 0.5 or more');
  for (const q of r.list.slice(0, Number(arg('--top', 20)))) console.log(String(q.area).padStart(7), q.kind.padEnd(8), String(q.model).padEnd(12), String(q.house).padEnd(14), `(${q.x}, ${q.y}, ${q.z})`);
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(r));
}
