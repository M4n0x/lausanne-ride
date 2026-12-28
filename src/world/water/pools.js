// Water of the open-air pools (w24): the two basins of Montchoisi and the private and hotel pools of the map, one mesh for all water, one for all copings. Owner: water.
// Outlines and levels: pools-plan.js (pipeline/water/pools.py), Montchoisi: src/world/hero-palud/montchoisi-plan.js. The ground under them is capped by pipeline/terrain/forecourts.py.
// The material is the one of the fountains (pool.js) with a depth per vertex, clear water and the swimming lanes of Montchoisi on its floor. Outside Montchoisi depth and coping are ASSUMED.
import { poolMaterial, poolTick } from './pool.js';
import { POOLS } from './pools-plan.js';
import { MO, moFrame, depthAt } from '../hero-palud/montchoisi-plan.js';

export const BELOW = 0.1;         // m: water under the rim
export const COPING = 0.4, UP = 0.03, SKIRT = 0.45;   // m: width of the edge stones, how far they stand over the ground, how deep they reach into it
const DEPTH = 1.35, REACH = 900;
/** Albedo of the floor (linear). */
export const FLOOR = { clear: [0.36, 0.66, 0.74], dark: [0.035, 0.06, 0.075], green: [0.12, 0.17, 0.12], small: [0.42, 0.72, 0.82], big: [0.17, 0.58, 0.82] };
const STONE = [0.50, 0.48, 0.43];

/** Ears of a ring [[x, z], ...] as index triples. */
export function ears(R) {
  const area = R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), I = R.map((_, i) => i), out = []; if (area < 0) I.reverse();
  const cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let guard = 0; I.length > 3 && guard < 999; guard++) for (let k = 0; k < I.length; k++) {
    const [a, b, c] = [I[(k + I.length - 1) % I.length], I[k], I[(k + 1) % I.length]]; if (cr(R[a], R[b], R[c]) <= 1e-9) { if (Math.abs(cr(R[a], R[b], R[c])) <= 1e-9) { I.splice(k, 1); break; } continue; }
    if (I.some((i) => i !== a && i !== b && i !== c && cr(R[a], R[b], R[i]) >= 0 && cr(R[b], R[c], R[i]) >= 0 && cr(R[c], R[a], R[i]) >= 0)) continue;
    out.push([a, b, c]); I.splice(k, 1); break;
  }
  if (I.length === 3) out.push([...I]);
  return out;
}

/** → { water: { pos, col, depth }, stone: { pos, nrm, col } }, triangles as plain arrays. */
export function poolArrays() {
  const water = { pos: [], col: [], depth: [] }, stone = { pos: [], nrm: [], col: [] };
  const wet = (p, y, d, c) => { water.pos.push(p[0], y, p[1]); water.depth.push(d); water.col.push(...c); };
  const F = moFrame(), at = (u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
  for (const k of ['small', 'big']) { const B = MO.basins[k], [, , c0, c1] = B.at; for (let i = 0; i + 1 < B.floor.length; i++) { const u = B.floor[i][0], v = B.floor[i + 1][0]; for (const [s, c] of [[u, c0], [u, c1], [v, c1], [u, c0], [v, c1], [v, c0]]) wet(at(s, c), MO.water, depthAt(B, s), FLOOR[k]); } }
  for (const { ring: R, rim, kind } of POOLS) {
    for (const t of ears(R)) for (const i of [t[0], t[2], t[1]]) wet(R[i], rim - BELOW, DEPTH, FLOOR[kind]);
    // edge stones: inner face down to the water, top, outer face into the ground
    const n = R.length, sg = R.reduce((s, p, i) => { const q = R[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1, nor = R.map((p, i) => { const q = R[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(sg * (q[1] - p[1])) / l, (-sg * (q[0] - p[0])) / l]; });
    const O = R.map((p, i) => { const a = nor[(i + n - 1) % n], b = nor[i], m = [a[0] + b[0], a[1] + b[1]], l = Math.max(0.5, (m[0] ** 2 + m[1] ** 2) / 2); return [p[0] + (m[0] / l) * COPING, p[1] + (m[1] / l) * COPING]; });
    const quad = (a, b, c, d, w) => { const u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => d[k] - a[k]), cr = u[1] * v[2] - u[2] * v[1], cs = u[2] * v[0] - u[0] * v[2], ct = u[0] * v[1] - u[1] * v[0], ok = cr * w[0] + cs * w[1] + ct * w[2] > 0; for (const p of ok ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) { stone.pos.push(...p); stone.nrm.push(...w); stone.col.push(...STONE); } };
    const T = rim + UP; for (let i = 0; i < n; i++) { const j = (i + 1) % n, v = ([x, z], y) => [x, y, z], [nx, nz] = nor[i]; quad(v(R[i], rim - BELOW - 0.2), v(R[j], rim - BELOW - 0.2), v(R[j], T), v(R[i], T), [-nx, 0, -nz]); quad(v(R[i], T), v(R[j], T), v(O[j], T), v(O[i], T), [0, 1, 0]); quad(v(O[i], T - SKIRT), v(O[j], T - SKIRT), v(O[j], T), v(O[i], T), [nx, 0, nz]); }
  }
  return { water, stone };
}

export function createPools(ctx) {
  const { THREE } = ctx, A = poolArrays(), root = new THREE.Group(), F = moFrame(); root.name = 'water:pools';
  const geo = (o) => { const g = new THREE.BufferGeometry(); for (const [n, a, s] of o) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.computeBoundingSphere(); return g; };
  const L = MO.lanes, wm = poolMaterial(ctx, { name: 'water:pools', deep: true, clear: [0.17, 0.022, 0.012], body: [0.03, 0.27, 0.40], lanes: { o: F.o, t: F.t, n: F.n, at: L.c, u: L.u, cross: L.cross, w: L.w, basin: MO.basins.big.at, ropes: L.ropes } });
  const sm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }); sm.name = 'water:coping';
  const water = new THREE.Mesh(geo([['position', A.water.pos, 3], ['normal', A.water.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3], ['color', A.water.col, 3], ['aDepth', A.water.depth, 1]]), wm), stone = new THREE.Mesh(geo([['position', A.stone.pos, 3], ['normal', A.stone.nrm, 3], ['color', A.stone.col, 3]]), sm);
  water.name = 'water:pools:water'; stone.name = 'water:pools:coping';
  for (const m of [water, stone]) { m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; root.add(m); }
  const near = [[...F(30, 0, 15)], ...POOLS.map((p) => [p.ring[0][0], 0, p.ring[0][1]])];
  return {
    root, triangles: (A.water.pos.length + A.stone.pos.length) / 9,
    update() { poolTick(ctx.time); const c = ctx.camera.position; root.visible = near.some((p) => Math.hypot(p[0] - c.x, p[2] - c.z) < REACH + c.y * 0.3); },
    dispose() { for (const m of [water, stone]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
