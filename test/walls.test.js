// Retaining walls (Wave 9): data sane, never on a riding surface, colliders register.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { asMeasured, parseWalls, THICK, unpackWalls, WALLS_FILE } from '../src/world/walls/format.js';
import { buildWallArrays, stepped } from '../src/world/walls/index.js';
import { registerColliders } from '../src/world/walls/colliders.js';
import { Heightfield } from '../src/core/heightfield.js';
import { measureTeeth, loadScene, places } from '../tools/wall-teeth.mjs';
import { pieces, edgeGap } from './spans.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))));
const walls = parseWalls(json);
/** (w20) A stone parapet, measured: the wall's own top stands 0.6 m or more over the ground it holds. */
const parapet = (w) => (w.t ?? []).some(([a, b, up]) => b - a > 3 && up >= 0.6);

test('walls: data parses, heights sane, small', async () => {
  assert.ok(walls.length > 500, `${walls.length} walls`);
  assert.ok(fs.statSync(data(WALLS_FILE)).size < 160_000);   // (what the game loads; w19: 3600 walls, 1000 of them measured point by point; w20: with the edges as measured, 8 kB)
  const hf = await Heightfield.load();
  for (const w of walls) for (const p of w.pts) {
    assert.ok(p.yt > p.yb + 0.5 && p.yt - p.yb < 26.6, `wall height ${p.yt - p.yb}`);
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-6);
    if (p.yt - p.yb < 14.6 || w.hidden) continue;         // (hidden: only the ground's step inside a house, nothing is drawn)
    // a wall as high as the Montbenon terrace (w15): the ground really steps that much there, from its foot to its top
    // (along the wall the foot follows the lowest ground beside it, the top the highest: at a tunnel's mouth or beside an
    // abutment the ground slopes along the face)
    const at = (o, l) => hf.getHeight(p.x + p.nx * o - p.nz * l, p.z + p.nz * o + p.nx * l);
    // (`near`: in the corner of a pit that is narrower than that, the 1.9 m before the lift of the Pont Bessières, w20)
    const near = at(0.8, 0), front = Math.min(at(2.5, -2), at(2.5, 0), at(2.5, 2), near), behind = Math.max(at(-2.5, -2), at(-2.5, 0), at(-2.5, 2));
    assert.ok(front < p.yb + 1.4 && behind > p.yt - 1.5, `${(p.yt - p.yb).toFixed(1)} m wall at (${p.x}, ${p.z}): ground ${front.toFixed(1)} before it, ${behind.toFixed(1)} behind it`);
  }
});

test('tunnels: the sheet that keeps sunlight out stays under the street above (w19, report 35: a black patch on the road at the Tunnel de Chauderon)', async () => {
  const hf = await Heightfield.load(), ground = (x, z) => hf.getHeight(x, z), bad = [];
  let n = 0;
  for (const w of walls.filter((q) => q.kind === 'barrel')) {
    const { position: p, normal: q } = buildWallArrays([w], ground), top = Math.max(...w.pts.map((v) => v.yt));
    for (let i = 0; i < p.length; i += 3) {
      if (q[i + 1] > -0.9) continue;                                      // sheets and ceilings look down
      const lid = w.pts.reduce((u, v) => (Math.hypot(v.x - p[i], v.z - p[i + 2]) < Math.hypot(u.x - p[i], u.z - p[i + 2]) ? v : u)).yt, g = ground(p[i], p[i + 2]);
      n++; if (g > lid && p[i + 1] > lid + 0.03 && p[i + 1] > g - 0.05) bad.push(`${w.id} ${(p[i + 1] - g).toFixed(2)} m over the street at (${p[i].toFixed(1)}, ${p[i + 2].toFixed(1)}), ceiling ${top}`);
    }
  }
  assert.ok(n > 100, `${n} corners`);
  assert.deepEqual(bad, []);
});

test('walls: two that should meet do (w20, report 137: the low sun shone through a slit of 30 cm between two walls, a stripe over the underpass)', () => {
  // two ends over the same ground, the low side on the same hand, less than 120 degrees between them
  const E = [];
  for (const w of json.walls) {
    if (['portal', 'barrel'].includes(w.k) || w.g || w.nt || w.u || w.h) continue;
    const p = w.p, n = p.length;
    for (const e of [0, 1]) {
      const k = e ? n - 4 : 0, j = e ? n - 8 : 4, dx = p[j] - p[k], dz = p[j + 1] - p[k + 1], l = Math.hypot(dx, dz) || 1;
      if (!w.x?.[e]) E.push({ w, id: w.id, x: p[k], z: p[k + 1], foot: p[k + 2], top: p[k + 3], ux: dx / l, uz: dz / l, low: e ? -w.s : w.s });
    }
  }
  // closed: another wall's end or face stands there (they may cross or run past each other side by side)
  const met = (a) => json.walls.some((w) => {
    if (w === a.w || w.k === 'barrel' || w.g || w.nt) return false;
    for (let k = 0; k + 4 < w.p.length; k += 4) {
      const [x, z, foot, top, x1, z1, foot1, top1] = w.p.slice(k, k + 8), dx = x1 - x, dz = z1 - z, t = Math.min(1, Math.max(0, ((a.x - x) * dx + (a.z - z) * dz) / (dx * dx + dz * dz || 1)));
      if (Math.hypot(x + dx * t - a.x, z + dz * t - a.z) < 0.15 && Math.min(a.top, top + (top1 - top) * t) - Math.max(a.foot, foot + (foot1 - foot) * t) > 1) return true;
    }
    return false;
  });
  const bad = [];
  for (const [i, a] of E.entries()) {
    for (const b of E.slice(i + 1)) {
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      if (a.w === b.w || d < 0.05 || d > 0.8 || a.low !== -b.low || a.ux * b.ux + a.uz * b.uz > 0.5) continue;
      if (Math.min(a.top, b.top) - Math.max(a.foot, b.foot) > 1.4 && !met(a) && !met(b)) bad.push(`${a.id} | ${b.id} ${d.toFixed(2)} m at (${a.x}, ${a.z})`);
    }
  }
  assert.ok(E.length > 5000 && bad.length <= 8, `${bad.length} slits: ${bad.slice(0, 12).join('; ')}`);      // (143 before; at the 6 left the opening of a stair, a house or a deck lies between)
});

test('walls: no wall point on a rideable way surface', () => {
  // (an area's outline is no path: a wall may stand at the edge of a square)
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways
    .filter((w) => !w.bridge && !w.tunnel && !w.ys && !w.area && !['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind));
  const segs = [];
  for (const r of ways) for (const p of pieces(r)) segs.push({ ...p, id: r.id, steps: r.kind === 'steps' });
  // a flight ends with its last step, straight across: the wall round the landing beyond it (a way of its own) stands on none of its steps (w20)
  const beyond = (s, p) => { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, t = ((p.x - s.x0) * dx + (p.z - s.z0) * dz) / (dx * dx + dz * dz || 1e-9); return s.steps && (t < 0 || t > 1); };
  const decks = JSON.parse(fs.readFileSync(data('roads/bridges.json'))).decks.flatMap((d) => d.pts.slice(1).map((q, k) => [d.pts[k], q]));
  const dist = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
    return [Math.hypot(x - ax - t * dx, z - az - t * dz), t];
  };
  // the end of a bridge: the wall stands under the deck, the way goes on above it (an abutment right under it: `flush`)
  const underDeck = (p, flush) => decks.some(([a, b]) => { const [d, t] = dist(p.x, p.z, a[0], a[1], b[0], b[1]); return d < (a[3] ?? 6) / 2 + 1.2 && p.yt < a[2] + (b[2] - a[2]) * t - (flush ? 0.1 : 0.4); });
  // a way that ends at a glass door of the metro: the wall stands on behind the closed door (w19, report 66)
  const doors = JSON.parse(fs.readFileSync(data('metro/metro.json'))).entrances.filter((e) => e.kind === 'door'), atDoor = (p) => doors.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < (e.W ?? 2.4) / 2);
  const bad = [];
  walls.forEach((w, n) => {
    if (w.kind === 'portal' || w.kind === 'barrel') return;
    // a wall on a step of the ground, squeezed between two ways, may take up to 0.5 m of each (build.py CLIFF_PINCH)
    const less = w.id === 'cliff' ? 0.5 : 0;
    for (const p of w.pts) {
      for (const s of segs) {
        if (Math.abs(p.x - s.x0) + Math.abs(p.z - s.z0) > Math.abs(s.x1 - s.x0) + Math.abs(s.z1 - s.z0) + 2 * s.half + 2) continue;
        if (edgeGap(s, p.x, p.z) < -0.1 - less && !beyond(s, p) && !underDeck(p, w.flush) && !atDoor(p)) { bad.push(`${s.id} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
      }
    }
  });
  assert.equal(bad.length, 0, `${bad.length} wall points on a riding surface: ${bad.slice(0, 8).join('; ')}`);
});

test('walls: geometry builds, colliders register', async () => {
  const a = buildWallArrays(walls);
  // (w19: 1,400 walls more than in w18, measured one by one: gardens on garages, the west and south-east on the laser; 18,000 points 3 m apart, about ten
  // triangles each, in two meshes; frame time against w18 at eleven places: -6.5 to +4.7 %. The 328 low garden walls on top: 20,000 triangles; since then
  // only the squares in view are drawn, core/cells.js; with all of them, 26 December against the version online that day at seven places: -19 to +1 %)
  assert.ok(a.index.length / 3 < 216_000 && !a.position.some(Number.isNaN), `${a.index.length / 3} triangles`);
  const segs = [];
  const world = { addWall: (...args) => segs.push(args) };
  const r = await registerColliders(world, { assets: { loadJSON: async () => json } });
  assert.equal(r.walls, segs.length);
  assert.ok(segs.length > 1000);
});

// (w28) Cuts at ways and pieces put on had left 112 points on straight lines: twelve triangles each, and nobody could see them.
test('walls: no point on a straight line that nothing needs (w28)', () => {
  const byHand = /^(cathedrale-|ficelle|montbenon-parking|top-mudac|treyblanc-parking|theatre-|derriere-bourg)/;        // (levels given by hand, kept as they are: gaps.py LEVEL)
  const spare = json.walls.filter((w) => w.k !== 'portal' && w.k !== 'barrel' && !w.u && !w.h && !byHand.test(w.id)).flatMap((w) => {
    const at = (i) => w.p.slice(4 * i, 4 * i + 4);
    return Array.from({ length: w.p.length / 4 - 2 }, (_, i) => i + 1).filter((i) => {
      const [a, q, b] = [at(i - 1), at(i), at(i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, t = ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / L / L;
      const off = (k) => Math.abs(a[k] + (b[k] - a[k]) * t - q[k]);
      return t > 0 && t < 1 && Math.abs((q[0] - a[0]) * dz - (q[1] - a[1]) * dx) / L < 0.05 && off(3) < 0.1 && off(2) < 0.15;
    }).map((i) => `${w.id} at (${at(i)[0]}, ${at(i)[1]})`);
  });
  assert.ok(spare.length < 8, `${spare.length} spare points: ${spare.slice(0, 8).join('; ')}`);
});

// (w17) the coping stands 6 cm out on both sides; behind parapets and over tunnel mouths the face ended at its foot, and a rider
// who looked up along the wall saw a strip of sky through the hollow slab
test('walls: no sky under the coping, seen from below on either side and at a tunnel mouth', () => {
  const pt = (x) => ({ x, z: 0, nx: 0, nz: 1, yb: 0, yt: 5 }), wall = (o) => ({ kind: 'drop', side: 1, mat: 1, pts: [pt(0), pt(8)], ...o });
  const cases = [['wall', wall(), 1], ['wall, other side', wall({ side: -1, pts: [pt(0), pt(8)].map((p) => ({ ...p, nz: -1 })) }), -1], ['tunnel mouth', wall({ kind: 'portal', open: [3, 2.5], y0: 0.4 }), 1]];
  for (const [name, w, s] of cases) {
    const a = buildWallArrays([w]), P = (i) => [0, 1, 2].map((k) => a.position[a.index[i] * 3 + k]);
    /** Distance to the first face seen from its front along o + t·d. */
    const hit = (o, d) => {
      let best = Infinity;
      for (let i = 0; i < a.index.length; i += 3) {
        const [p, q, r] = [P(i), P(i + 1), P(i + 2)], e = q.map((v, k) => v - p[k]), f = r.map((v, k) => v - p[k]);
        const h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], det = e[0] * h[0] + e[1] * h[1] + e[2] * h[2];
        if (det < 1e-9) continue; // from behind, or along it
        const t0 = o.map((v, k) => v - p[k]), u = (t0[0] * h[0] + t0[1] * h[1] + t0[2] * h[2]) / det;
        const g = [t0[1] * e[2] - t0[2] * e[1], t0[2] * e[0] - t0[0] * e[2], t0[0] * e[1] - t0[1] * e[0]], v = (d[0] * g[0] + d[1] * g[1] + d[2] * g[2]) / det;
        if (u >= 0 && v >= 0 && u + v <= 1) best = Math.min(best, (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / det);
      }
      return best;
    };
    // up at 45° to the middle of the 6 cm between the lip and the face, just over the lip's foot (yt − 0.12)
    for (const side of name === 'tunnel mouth' ? [1] : [1, -1]) {
      const face = side > 0 ? 0 : -0.5, z = s * (face + side * 0.03), o = [1.1, 4.89 - 1.5, z + s * side * 1.5];
      assert.ok(hit(o, [0, 1, -s * side]) < 2, `${name}, ${side > 0 ? 'front' : 'back'}: sky under the coping`);
    }
  }
});

// (w17) 4 of 23 km of walls ended over the ground behind them: slabs hanging over the paving at the Riponne, the bare frame of a
// coping at the hospital and in the street above an underpass
test('ground: a bank climbs on to the foot of the wall it leans on, level ground stays level (w20)', () => {
  const N = 21, meta = { cols: N, rows: N, res: 2, x0: 0, z0: 0, lakeLevel: 372, min: 300, max: 500 }, Z = 20.6;          // a wall along x between two rows of corners, its low side to the south
  const lay = (low, foot) => {
    const h = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = 2 * j < Z ? 408 : low(2 * i, 2 * j - Z);
    const p = []; for (let x = 4; x <= 36; x += 4) p.push(x, Z, foot(x) - 0.4, 408); return new Heightfield(meta, h).cutWalls(parseWalls({ walls: [{ k: 'osm', s: 1, m: 0, b: p.filter((_, i) => i % 4 === 0).map(() => 0.5), p }] }));
  };
  const look = (name, low, foot, off) => { const hf = lay(low, foot); for (let x = 9; x <= 31; x += 0.7) for (const d of [0.1, 0.3, 0.8]) { const y = hf.getHeight(x, Z + d); assert.ok(Math.abs(y - low(x, d)) < off, `${name}: ${y.toFixed(2)} instead of ${low(x, d).toFixed(2)}, ${d} m before the wall at x ${x.toFixed(1)}`); } };
  look('a bank', (x, d) => 404 - 0.45 * d, () => 404, 0.12);                   // (before: half a metre too low at the wall)
  look('a street, the foot of the wall a metre too high in the data', () => 403, () => 404, 0.02);
  look('ground that climbs along the wall beside stairs', (x) => 401 + 0.1 * x, (x) => 402 + 0.1 * x, 0.12);
});

// (w28) A road tunnel falls 12 m under the Esplanade de Montbenon; the wall of the terrace 8 m over its tube was compared with the ceiling at the tunnel's upper end, so the
// ground was not cut along it, and earth lay against its foot
test('ground: a wall far over a falling tunnel cuts the ground, one that the tube runs into does not (w28)', () => {
  const N = 41, meta = { cols: N, rows: N, res: 2, x0: 0, z0: 0, lakeLevel: 372, min: 300, max: 500 }, Z = 40.6, h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = 2 * j < Z ? 408 : 405;
  const wall = (x0, x1) => ({ k: 'osm', s: 1, m: 0, b: [0.5, 0.5], p: [x0, Z, 404.6, 408, x1, Z, 404.6, 408] }), tube = { k: 'barrel', s: 1, o: [8, 5], p: [2, 40, 401, 406, 78, 40, 387, 392] };      // its ceiling: 406 at x 2, 392 at x 78
  const hf = new Heightfield(meta, h).cutWalls(parseWalls({ walls: [tube, wall(4, 76)] })), step = (x) => hf.getHeight(x, Z - 0.1) - hf.getHeight(x, Z + 0.1);
  for (const x of [23, 41, 57, 71]) assert.ok(step(x) > 2.8, `${step(x).toFixed(2)} m of step at the wall at x ${x}, the ceiling of the tunnel ${(404.6 - (406 - 14 * (x - 2) / 76)).toFixed(1)} m below its foot`);
  assert.ok(step(7) < 1, `where the tube reaches the foot of the wall its mouth leaves the ground alone: ${step(7).toFixed(2)}`);
});

// (w20) a side wall that meets a tunnel's front 5 cm beside a corner of the grid: the corner is the bank's, and a wedge as high as the hill stood in the opening
test('ground: no wedge of the bank before a front whose side wall passes close by a corner', () => {
  const N = 21, meta = { cols: N, rows: N, res: 2, x0: 0, z0: 0, lakeLevel: 372, min: 300, max: 500 }, X = 23.95, Z = 20.6, h = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = 2 * i < X && 2 * j > Z ? 403 : 408;
  const wall = (...p) => ({ k: 'osm', s: 1, m: 0, b: [0.5], p }), front = wall(4, Z, 402.6, 408, X, Z, 402.6, 408), side = wall(X, Z, 402.6, 408, X, 36, 402.6, 408);
  const hf = new Heightfield(meta, h).cutWalls(parseWalls({ walls: [front, side] }));
  for (let x = 20.1; x < X - 0.03; x += 0.2) for (let z = Z + 0.05; z < 24; z += 0.2) { const y = hf.getHeight(x, z); assert.ok(Math.abs(y - 403) < 0.05, `${y.toFixed(2)} instead of 403 before the front, at (${x.toFixed(1)}, ${z.toFixed(1)})`); }
  for (const [x, z] of [[X + 0.1, 21], [X + 0.6, 22], [X + 0.1, 25], [21, Z - 0.1], [23.1, Z - 0.1], [23.9, Z - 0.1], [23.9, Z - 0.5]]) assert.ok(Math.abs(hf.getHeight(x, z) - 408) < 0.2, `the bank behind the walls stays, at (${x.toFixed(1)}, ${z.toFixed(1)}): ${hf.getHeight(x, z).toFixed(2)}`);
});

test('walls: the back and the ends of every wall reach the ground they stand on', async () => {
  const hf = await Heightfield.load(), ground = (x, z) => hf.getHeight(x, z), open = [];
  let checked = 0;
  for (const w of walls) {
    if (w.kind === 'barrel' || w.hero || w.face) continue; // (hero: not drawn here, only the line the ground is cut along; the model is src/world/heroes/colombes.js. face: src/world/roads/arched.js, looked at from all sides in test/arched.test.js)
    const a = buildWallArrays([w], ground), mouth = w.kind === 'portal' && w.open && w.y0 != null, T = w.kind === 'portal' && !w.railed ? 0.8 : THICK;
    /** Lowest point of the upright faces on the line A–B (plan) at the share t of its length. */
    const lowest = (A, B, t) => {
      const dx = B[0] - A[0], dz = B[1] - A[1], L2 = dx * dx + dz * dz;
      let y = Infinity;
      for (let i = 0; i < a.index.length; i += 3) {
        const V = [0, 1, 2].map((k) => { const v = a.index[i + k] * 3, x = a.position[v] - A[0], z = a.position[v + 2] - A[1]; return [(x * dx + z * dz) / L2, a.position[v + 1], Math.abs(x * dz - z * dx) / Math.sqrt(L2)]; });
        if (V.some((v) => v[2] > 0.01)) continue;
        for (let k = 0; k < 3; k++) {
          const [s0, y0] = V[k], [s1, y1] = V[(k + 1) % 3];
          if (Math.min(s0, s1) <= t + 2e-3 && Math.max(s0, s1) >= t - 2e-3) y = Math.min(y, Math.abs(s1 - s0) < 1e-6 ? Math.min(y0, y1) : y0 + (y1 - y0) * Math.min(1, Math.max(0, (t - s0) / (s1 - s0))));
        }
      }
      return y;
    };
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const p = w.pts[k], q = w.pts[k + 1], at = (e) => [e.x - e.nx * T, e.z - e.nz * T], L = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(L);
      for (let j = 0; j <= n; j++) {
        const t = j / n, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, nx = p.nx + (q.nx - p.nx) * t, nz = p.nz + (q.nz - p.nz) * t;
        if (mouth && Math.abs(L * t - L / 2) < w.open[0] / 2 + 0.2) continue; // its opening
        const g = ground(x - nx * (T + 0.1), z - nz * (T + 0.1)), top = p.yt + (q.yt - p.yt) * t;
        checked++;
        if (g < top - 0.2 && lowest(at(p), at(q), t) > g + 0.02) { open.push(`${w.kind} ${w.id ?? ''} at (${x.toFixed(1)}, ${z.toFixed(1)})`); break; }
      }
    }
    for (const [e, o] of [[w.pts[0], w.pts[1]], [w.pts[w.pts.length - 1], w.pts[w.pts.length - 2]]]) {
      const L = Math.hypot(e.x - o.x, e.z - o.z), dx = (e.x - o.x) / L, dz = (e.z - o.z) / L, g = ground(e.x + dx * 0.1 - e.nx * T / 2, e.z + dz * 0.1 - e.nz * T / 2);
      if (lowest([e.x + e.nx * 0.06, e.z + e.nz * 0.06], [e.x - e.nx * (T + 0.06), e.z - e.nz * (T + 0.06)], 0.5) > g + 0.02) open.push(`end of ${w.kind} ${w.id ?? ''} at (${e.x}, ${e.z})`);
    }
  }
  assert.ok(checked > 20_000, `${checked} places`);
  assert.equal(open.length, 0, `${open.length} open: ${open.slice(0, 8).join('; ')}`);
});

// (w17) 0.56 of 22.5 km of fronts ended over the ground before them: hand-sized gaps with the sky in them, 63 of them in plain view
test('walls: the front of every wall reaches the ground before it, or spans an opening', async () => {
  const hf = await Heightfield.load(), ground = (x, z) => hf.getHeight(x, z), open = [];
  let checked = 0, spans = 0;
  for (const w of walls) {
    if (w.kind === 'barrel' || (w.kind === 'portal' && w.open && w.y0 != null)) continue;
    const a = buildWallArrays([w], ground), faces = [];
    for (let i = 0; i < a.index.length; i += 6) { // quads; the core of a wall (black) is for shadows only
      const V = [0, 1, 2, 5].map((k) => a.index[i + k]);
      if (V.every((v) => a.color[v * 3] > 0)) faces.push(V.map((v) => [a.position[v * 3], a.position[v * 3 + 1], a.position[v * 3 + 2]]));
    }
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const p = w.pts[k], q = w.pts[k + 1], dx = q.x - p.x, dz = q.z - p.z, L = Math.hypot(dx, dz), n = Math.ceil(L);
      const mine = faces.map((f) => f.map(([x, y, z]) => [((x - p.x) * dx + (z - p.z) * dz) / (L * L), y, Math.abs((x - p.x) * dz - (z - p.z) * dx) / L]))
        .filter((f) => f.every(([t, , off]) => off < 0.01 && t > -1e-3 && t < 1.001));
      const hang = [];
      for (let j = 0; j <= 2 * n; j++) {
        const t = j / (2 * n), x = p.x + dx * t, z = p.z + dz * t, nx = p.nx + (q.nx - p.nx) * t, nz = p.nz + (q.nz - p.nz) * t;
        let low = Infinity;
        for (const f of mine) { // the lower edge of each: from its lowest corner at either end
          const T = f.map((v) => v[0]), t0 = Math.min(...T), t1 = Math.max(...T), end = (u) => Math.min(...f.filter((v) => Math.abs(v[0] - u) < 1e-4).map((v) => v[1]));
          if (t > t0 - 1e-4 && t < t1 + 1e-4) low = Math.min(low, end(t0) + ((end(t1) - end(t0)) * (t - t0)) / (t1 - t0));
        }
        const h = low - Math.min(ground(x + nx * 0.05, z + nz * 0.05), ground(x + nx * 0.12, z + nz * 0.12));
        hang.push(p.yt + (q.yt - p.yt) * t - low > 0.2 ? h : 0);
        checked++;
      }
      // from 2 m on a wall over an opening stays, in pieces of a metre: the m2 passes below (w19: all did, and 343 m of garden and street walls hung in the air)
      const far = hang.map((_, j) => w.spans && Math.max(...hang.slice(Math.max(0, j - 2), j + 3)) > 1.8), bad = hang.findIndex((h, j) => h > 0.02 && !far[j]);
      spans += (far.filter(Boolean).length * L) / hang.length;
      if (bad >= 0) open.push(`${w.kind} ${w.id ?? ''} at (${(p.x + (dx * bad) / (2 * n)).toFixed(1)}, ${(p.z + (dz * bad) / (2 * n)).toFixed(1)}): ${hang[bad].toFixed(2)} m`);
    }
  }
  assert.ok(checked > 20_000, `${checked} places`);
  assert.ok(spans < 60, `${spans.toFixed(0)} m of wall end 2 m or more over the ground`);
  assert.equal(open.length, 0, `${open.length} open: ${open.slice(0, 8).join('; ')}`);
});

test('no wall stands where a metro train passes in the open (w14, Grancy and the m1)', () => {
  const metro = JSON.parse(fs.readFileSync(data('metro/metro.json'), 'utf8'));
  const segs = [];
  for (const l of metro.lines) for (const t of l.tracks) {
    for (let i = 0; i + 5 < t.pts.length; i += 3) segs.push([l.id, ...t.pts.slice(i, i + 6)]);
  }
  const hit = [];
  json.walls.forEach((w, n) => {
    let m = 0;
    for (let i = 0; i + 7 < w.p.length; i += 4) {
      const [ax, az, , , bx, bz] = w.p.slice(i, i + 8), L = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(L));
      for (let j = 0; j < k; j++) {
        const f = (j + 0.5) / k, x = ax + (bx - ax) * f, z = az + (bz - az) * f;
        const base = w.p[i + 2] + (w.p[i + 6] - w.p[i + 2]) * f, top = w.p[i + 3] + (w.p[i + 7] - w.p[i + 3]) * f;
        for (const [, x0, z0, y0, x1, z1, y1] of segs) {
          const dx = x1 - x0, dz = z1 - z0, t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
          const y = y0 + (y1 - y0) * t;
          // half a train is 1.22 m wide; 0.3 m over the rail to its roof
          if (Math.hypot(x0 + dx * t - x, z0 + dz * t - z) < 1.3 && top > y + 0.3 && base < y + 3.6) { m += L / k; break; }
        }
      }
    }
    if (m > 1) hit.push(`${n} ${w.k} ${w.id ?? w.w}: ${m.toFixed(1)} m at (${w.p[0]}, ${w.p[1]})`);
  });
  assert.deepEqual(hit, []);
});

// w15: the ground used to stick out of the wall faces like teeth (12.8 % of the walls' length had ground more than
// 0.4 m above the foot within 2 m of the face, 5.9 % more than 1 m). The grid cells are cut along the faces now.
test('walls: the ground in front stays at the foot, up to the face (no saw teeth)', async () => {
  const scene = await loadScene(), hf = await Heightfield.load();
  const r = measureTeeth(hf, scene), worst = JSON.stringify(places(r.worst, 5));
  assert.ok(r.length > 20_000, `${r.length} m of wall measured`);
  assert.ok(r.teeth / r.length < 0.032, `${r.teeth.toFixed(0)} of ${r.length.toFixed(0)} m; worst ${worst}`);
  assert.ok(r.high / r.length < 0.016, `${r.high.toFixed(0)} m over 1 m; worst ${worst}`);
  // the wall above Place de l'Europe, the worst of them all
  assert.ok(!r.worst.some((p) => p.x > -307 && p.x < -268 && p.z > -842 && p.z < -792), worst);
});

test('walls: behind a wall the ground is at the top up to the face, a step apart from the foot', async () => {
  const hf = await Heightfield.load();
  // above Place de l'Europe, from (-268.3, -792.3) to (-306.1, -841.1), all along but its last metres
  // ... and the wall that goes on from there the other way, to the Grand-Pont
  const both = walls.filter((q) => Math.hypot(q.pts[0].x + 268.3, q.pts[0].z + 792.3) < 0.5);
  assert.equal(both.length, 2);
  let n = 0;
  for (const w of both) for (let k = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let s = 0.5; s < L; s += 0.5) {
      const t = s / L, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, nx = -((b.z - a.z) / L) * w.side, nz = ((b.x - a.x) / L) * w.side;
      if (Math.hypot(x + 268.3, z + 792.3) < 3 || Math.hypot(x + 306.1, z + 841.1) < 12) continue;
      const step = hf.getHeight(x - nx * 0.15, z - nz * 0.15) - hf.getHeight(x + nx * 0.15, z + nz * 0.15);
      const want = (a.yt + (b.yt - a.yt) * t - 1) - (a.yb + (b.yb - a.yb) * t + 0.4); // the wall's own top (− parapet) and foot
      assert.ok(step > want - 0.5, `step of ${step.toFixed(2)} m at (${x.toFixed(1)}, ${z.toFixed(1)})`);
      n++;
    }
  }
  assert.ok(n > 60, `${n} samples`);
});

test('the look of a wall hangs on its own name: one more or one less changes no other (w19: ivy came and went with every build)', () => {
  const W = (x, id) => ({ k: 'low', s: 1, p: [x, 0, 1, 2, x + 3, 0, 1, 2], ...(id && { id }) });
  const L = [W(0, 'street-1l'), { ...W(10, 'yard-a'), m: 1 }, W(20), W(30, 86072783), W(40, 'street-1l')], no = (l) => parseWalls({ walls: l }).map((w) => w.no);
  const all = no(L);
  assert.deepEqual(no([L[0], L[3], L[4]]), [all[0], all[3], all[4]]);
  assert.equal(all[0], all[4], 'two pieces of one wall look the same');
  assert.equal(no([W(20.4)])[0], all[2], 'without a name: the place, and a hand to and fro is the same place');
  const shipped = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url))))).filter((w) => !w.hidden && w.no >= 0);
  assert.ok(new Set(shipped.map((w) => w.no)).size > 1500, 'and they do differ from one another');
});

// w15: the paths above and below run a metre from this wall. The ground joined the two levels into a bank 15 m wide, and
// from the car park's mouth to the bend there was no wall at all. Heights: swissSURFACE3D.
test('walls: the terrace of the Place de la Riponne stands 3-4 m over the square, all along', async () => {
  const hf = await Heightfield.load(), low = [];
  for (const line of [[[-101.6, -1061.0], [-97.9, -1062.3], [-63.5, -1133.0]], [[-114.5, -1033.9], [-110.4, -1041.9], [-108.4, -1046.5]]]) {
    for (let k = 0; k + 1 < line.length; k++) {
      const [ax, az] = line[k], [bx, bz] = line[k + 1], L = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let d = 1; d < L; d += 1) {
        const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L;
        const step = hf.getHeight(x - nx * 0.8, z - nz * 0.8) - hf.getHeight(x + nx * 0.8, z + nz * 0.8);
        if (step < 2.0) low.push(`${step.toFixed(1)} m at (${x.toFixed(0)}, ${z.toFixed(0)})`);
      }
    }
  }
  assert.ok(low.length < 8, `${low.length} of about 100 m: ${low.slice(0, 12).join('; ')}`);
});

test('walls that got lost once are there: tall rock, the cycle path by the railway, behind the end of a lane (w18)', async () => {
  const lost = [[56, -793, 'rock above the Rue Centrale'], [95, -789, 'the same, further east'], [475, -1425, 'above the Place du Vallon'], [206, -1064, 'between the Avenue Menthon and the Rue Saint-Martin'],
    [-1029, -536, 'concrete wall along the cycle path by the railway'], [-956, -513, 'the same, further east'], [-773, 102, 'behind the end of a car park lane'],
    [134, -237, 'behind the end of a yard, Avenue de Rosemont'], [-844, -1130.5, 'on the edge of a measured street'],   // (w19: on the step the half-metre survey shows)
    [-500, -747, 'Avenue Jean-Jacques-Mercier'], [-1215, -651, 'where a footbridge lands on it']];
  for (const [x, z, name] of lost) {
    let best = Infinity;
    for (const w of walls) for (let k = 1; k < w.pts.length; k++) {
      const a = w.pts[k - 1], b = w.pts[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
    }
    assert.ok(best < 2.5, `${name} (${x}, ${z}): the nearest wall is ${best.toFixed(1)} m away`);
  }
  const hf = await Heightfield.load();
  // the terrace over the Place de l'Europe is as high as in the survey (a path on it once took its edge down by 5 to 9 m)
  for (const [x, z] of [[-326, -849], [-316, -851], [-322, -845]]) assert.ok(Math.abs(hf.getHeight(x, z) - 492.4) < 1, `terrace at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(1)} m`);
});

test('walls: none runs into an open stair or ramp of the m2, which has walls of its own (w18)', () => {
  const wells = JSON.parse(fs.readFileSync(data('metro/metro.json'))).stairwells, hits = [];
  assert.ok(wells.length > 10, `${wells.length} stairs and ramps`);
  for (const w of walls) {
    if (w.kind === 'barrel' || w.kind === 'portal') continue;
    for (const s of wells) {
      const L = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]), tx = (s.b[0] - s.a[0]) / L, tz = (s.b[1] - s.a[1]) / L;
      for (let i = 0; i + 1 < w.pts.length; i++) {
        const p = w.pts[i], q = w.pts[i + 1], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 0.25) || 1;
        for (let k = 0; k <= n; k++) {
          const x = p.x + ((q.x - p.x) * k) / n - s.a[0], z = p.z + ((q.z - p.z) * k) / n - s.a[1], u = x * tx + z * tz;
          if (u > 0 && u < L && Math.abs(x * tz - z * tx) < s.w / 2 - 0.1) hits.push(`${s.name} (${(x + s.a[0]).toFixed(1)}, ${(z + s.a[1]).toFixed(1)}) ${w.id}`);
        }
      }
    }
  }
  assert.deepEqual([...new Set(hits.map((h) => h.split(' (')[0]))], [], hits.slice(0, 3).join(', '));
});

// w19: "weird wall", "a wall that stops although the step goes on" (Rue Louis-Auguste-Curtat, Rue Pierre-Viret, the cathedral's terrace, Portes
// Saint-François). A line that turned back within two metres made a fin, two sources drew the same wall twice, and the rules that find walls
// each stopped where the next one was to begin.
const plain = () => walls.filter((w) => !['portal', 'barrel'].includes(w.kind) && !w.guard && w.pts.length > 1);
const toWall = (x, z, of = plain()) => {
  let best = Infinity;
  for (const w of of) for (let k = 1; k < w.pts.length; k++) {
    const a = w.pts[k - 1], b = w.pts[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1e-9)));
    best = Math.min(best, Math.hypot(x - a.x - t * dx, z - a.z - t * dz));
  }
  return best;
};

test('walls: no line turns back on itself within a few metres (w19)', () => {
  const bad = [];
  for (const w of plain()) for (let k = 1; k + 1 < w.pts.length; k++) {
    const [a, b, c] = w.pts.slice(k - 1, k + 2), u = [b.x - a.x, b.z - a.z], v = [c.x - b.x, c.z - b.z], lu = Math.hypot(...u), lv = Math.hypot(...v);
    if (Math.min(lu, lv) > 0.05 && Math.min(lu, lv) < 2.5 && (u[0] * v[0] + u[1] * v[1]) / lu / lv < -0.6) bad.push(`${w.id} at (${b.x}, ${b.z})`);
  }
  assert.ok(bad.length <= 2, `${bad.length}: ${bad.slice(0, 8).join('; ')}`);
});

test('walls: they run on as far as their step does (w19)', () => {
  // along the steps as surveyed, a point every metre (north of (38.6, -927) a bank of 1.4 m per metre comes up to the terrace, no step)
  const lines = {
    'Rue Pierre-Viret': [[25, -868.2], [28.6, -868.6], [33.1, -861], [37.9, -854.9], [42.7, -849.9], [46.4, -846.7]],
    'the terrace of the cathedral': [[38.6, -927], [39.2, -929], [41, -930.5], [44.3, -932]],
    'Portes Saint-François': [[-135.4, -693], [-134.8, -695], [-133.8, -697], [-133, -699], [-131.8, -701]],
  };
  for (const [name, L] of Object.entries(lines)) for (let k = 1; k < L.length; k++) {
    const [a, b] = [L[k - 1], L[k]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
    for (let i = 0; i <= n; i++) {
      const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n, d = toWall(x, z);
      assert.ok(d < 1.3, `${name}: no wall within ${d.toFixed(1)} m of (${x.toFixed(1)}, ${z.toFixed(1)})`);
    }
  }
});

test('walls: the landmarks draw no parapet of their own along one of them (w19)', () => {
  const { parapets } = JSON.parse(fs.readFileSync(data('heroes/heroes.json')));
  const drawn = plain().filter((w) => !w.hidden);   // (a step right behind a façade is bare concrete, without a parapet)
  let m = 0;
  for (const p of parapets) for (let k = 0; k < p.pts.length; k += 4) m += toWall(p.pts[k], p.pts[k + 2], drawn) < 2.4;
  assert.equal(m, 0, `${m} points of parapets beside a wall`);
});

test('ground: at a front it keeps the level of the street before it (w19)', async () => {
  // heights: laser survey of 2025. A hump of rock stood between two houses, spikes came through fronts, the terrace sank beside its wall
  const hf = await Heightfield.load();
  for (const [x, z, y, tol, name] of [
    [-250, -660, 479.2, 0.4, 'south corner of the Place de l\'Europe'], [-246, -657, 479.2, 0.4, 'the same, before the house'],
    [-146, -697, 481.1, 0.4, 'forecourt of Portes Saint-François'], [-140, -696, 481.2, 0.4, 'the same, below the street'],
    [-567, -1034, 493.5, 0.4, 'bus platform at Chauderon, before the mouth of a subway'],
    [47, -930, 525.7, 0.3, 'terrace of the cathedral, above the opening of the Escaliers du Marché'], [-404, -766, 479.4, 0.3, 'Voie du Chariot, at the head of a stair'],
    [48, -928, 525.7, 0.3, 'terrace of the cathedral'], [44, -926, 525.7, 0.3, 'the same, at its wall'],
  ]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < tol, `${name} (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, surveyed ${y}`);
});

test('walls: one that drops more than a metre beside a path or a square keeps people from falling (w19)', () => {
  // the coping of Rue des Terreaux was level with the pavement on top of it, 2 m over the street below. `r`: a railing on the coping
  const raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))).walls;
  const metres = raw.filter((w) => w.r).reduce((m, w) => { if (Array.isArray(w.r)) return w.r.reduce((q, [a, b]) => q + b - a, m); for (let k = 4; k < w.p.length; k += 4) m += Math.hypot(w.p[k] - w.p[k - 4], w.p[k + 1] - w.p[k - 3]); return m; }, 0);
  assert.ok(metres > 800, `${metres.toFixed(0)} m of railing on walls`);
  const near = raw.filter((w) => (w.r || w.k === 'drop' || parapet(w)) && w.p.some((v, k) => k % 4 === 0 && Math.hypot(v + 551, w.p[k + 1] + 984) < 6));
  assert.ok(near.length, 'Rue des Terreaux: a wall 2 m high without a railing or a parapet');
});

test('walls: the cut in the ground stops where a way leads past the end of a wall (w19)', () => {
  // a 3 m wall along z = 1 ends at x = 0.4; there the ground falls gently, so a path at x = 1.5 rides down past it
  const meta = { x0: -20, z0: -20, res: 2, cols: 21, rows: 21 };
  const step = (x) => {
    const h = new Float32Array(meta.cols * meta.rows);
    for (let j = 0; j < meta.rows; j++) for (let i = 0; i < meta.cols; i++) {
      const X = meta.x0 + 2 * i, Z = meta.z0 + 2 * j;
      h[j * meta.cols + i] = X <= 0 ? (Z <= 0 ? 403 : 400) : 401.5 - 1.5 * Math.max(-1, Math.min(1, (Z - 1) / 10));
    }
    const w = parseWalls({ walls: [{ k: 'osm', s: 1, m: 0, b: [0, 0], ...x, p: [-18, 1, 399.6, 403.15, 0.4, 1, 399.6, 403.15] }] });
    const hf = new Heightfield(meta, h).cutWalls(w);
    let most = 0;
    for (let z = -6; z < 8; z += 0.02) most = Math.max(most, Math.abs(hf.getHeight(1.5, z + 0.02) - hf.getHeight(1.5, z)));
    return { most, wall: hf.getHeight(-10, 0.9) - hf.getHeight(-10, 1.1) };
  };
  assert.ok(step({}).most > 0.6, `the cut runs on to the edge of its cell: ${step({}).most}`);
  assert.ok(step({ x: [0, 0.75] }).most < 0.1, `eased: ${step({ x: [0, 0.75] }).most}`);
  assert.ok(step({ x: [0, 0.75] }).wall > 2.5, 'along the wall the ground still steps');
});

test('walls: no way is crossed by the cut that runs on from the end of a found wall (w19)', () => {
  const { x0, z0, res } = JSON.parse(fs.readFileSync(data('terrain/meta.json')));
  const segs = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways
    .filter((w) => !w.bridge && !w.tunnel && !w.ys && !w.area && !w.indoor && !['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind))
    .flatMap((w) => Array.from({ length: w.pts.length / 2 - 1 }, (_, i) => [...w.pts.slice(2 * i, 2 * i + 4), w.id]));
  const side = (a, b, x, z) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
  const near = (a, b, p) => { const dx = b.x - a.x, dz = b.z - a.z, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz); };
  const hits = [];
  for (const w of walls) {
    if (w.kind === 'portal' || !/^(street-|cliff|$)/.test(w.id ?? '')) continue; // (a wall placed by hand, a tunnel's mouth or a bridge's end may cross one)
    for (const e of [0, 1]) {
      const P = e ? w.pts : [...w.pts].reverse();
      const end = P[P.length - 1];
      if (walls.some((o) => o !== w && o.kind !== 'barrel' && o.pts.some((p, i) => i && near(o.pts[i - 1], p, end) < 0.6))) continue; // the next wall goes on
      let d = w.ease?.[e] ?? 0, k = P.length - 1, L;
      while (k > 0 && d >= (L = Math.hypot(P[k].x - P[k - 1].x, P[k].z - P[k - 1].z))) { d -= L; k--; }
      if (k < 1) continue;
      const ux = (P[k].x - P[k - 1].x) / L, uz = (P[k].z - P[k - 1].z) / L, a = [P[k].x - ux * d, P[k].z - uz * d];
      const go = Math.min(...[[a[0] - x0, ux], [a[1] - z0, uz]].filter(([, u]) => Math.abs(u) > 1e-9).map(([g, u]) => (Math.floor(g / res) + (u > 0) - g / res) / u)) * res;
      const b = [a[0] + ux * Math.max(go, 0), a[1] + uz * Math.max(go, 0)];
      for (const [px, pz, qx, qz, id] of segs) {
        if (Math.min(px, qx) > Math.max(a[0], b[0]) || Math.max(px, qx) < Math.min(a[0], b[0]) || Math.min(pz, qz) > Math.max(a[1], b[1]) || Math.max(pz, qz) < Math.min(a[1], b[1])) continue;
        if (side(a, b, px, pz) * side(a, b, qx, qz) < 0 && side([px, pz], [qx, qz], ...a) * side([px, pz], [qx, qz], ...b) < 0) hits.push(`${id} (${a[0].toFixed(1)}, ${a[1].toFixed(1)}) ${w.id}`);
      }
    }
  }
  assert.deepEqual(hits, []);
});

test('walls: none stands across a bridge deck, higher than it (w19)', () => {
  // the terrace wall at the Flon ran on across the Passerelle du Grand-Pont, 3 m over its floor: nobody came through
  const bad = [], decks = JSON.parse(fs.readFileSync(data('roads/bridges.json'))).decks.flatMap((d) => d.pts.slice(1).map((q, k) => [d.pts[k], q, d]));
  for (const w of json.walls) for (let k = 4; k < w.p.length; k += 4) {
    const [ax, az, ay, at] = w.p.slice(k - 4, k), [bx, bz, by, bt] = w.p.slice(k, k + 4), sx = bx - ax, sz = bz - az;
    for (const [p, q, d] of decks) {
      if (Math.max(p[0], q[0]) < Math.min(ax, bx) || Math.min(p[0], q[0]) > Math.max(ax, bx) || Math.max(p[1], q[1]) < Math.min(az, bz) || Math.min(p[1], q[1]) > Math.max(az, bz)) continue;
      const rx = q[0] - p[0], rz = q[1] - p[1], c = rx * sz - rz * sx; if (Math.abs(c) < 1e-9) continue;
      const t = ((ax - p[0]) * sz - (az - p[1]) * sx) / c, u = ((ax - p[0]) * rz - (az - p[1]) * rx) / c; if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const y = p[2] + (q[2] - p[2]) * t; if (at + (bt - at) * u > y + 0.3 && ay + (by - ay) * u < y + 1.5) bad.push(`${w.id ?? w.k} at ${(p[0] + rx * t).toFixed(1)}, ${(p[1] + rz * t).toFixed(1)}: ${(at + (bt - at) * u - y).toFixed(1)} m over ${d.name ?? d.id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('walls: the abutments of two bridges side by side meet, no ground runs down between them (w19)', () => {
  const under = walls.filter((w) => /^culee-/.test(w.id ?? '')), gaps = [];
  assert.ok(under.length > 40, `${under.length} abutments`);
  for (const a of under) for (const b of under) {
    const p = a.pts[a.pts.length - 1], q = b.pts[0], d = Math.hypot(p.x - q.x, p.z - q.z);
    if (a !== b && d > 0.3 && d < 1.6) gaps.push(`${d.toFixed(1)} m at (${p.x}, ${p.z})`);
  }
  assert.deepEqual(gaps, []);
});

test('walls: the edge of the street over Place de l\'Europe has no gap beside the Grand-Pont\'s abutment, 6.5 m over the promenade (w19, behind report 21)', () => {
  const open = [], high = walls.flatMap((w) => w.pts.slice(1).map((p, i) => [w.pts[i], p])).filter(([a, b]) => Math.min(a.yt - a.yb, b.yt - b.yb) > 4);
  for (let t = 0; t <= 1; t += 0.05) {     // (up to the first pier: from there on it is the deck's edge, 3.3 m past the stone, report 133)
    const x = -268.05 + 3.1 * t, z = -792.4 + 4.75 * t;
    const d = Math.min(...high.map(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * k - x, a.z + dz * k - z); }));
    if (d > 0.6) open.push(`${d.toFixed(1)} m to the next wall at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  assert.deepEqual(open, []);
});

test('walls: at the Place du Chateau the terrace reaches its parapet at one height, a railing goes on along the whole edge, and the court of the statue ends at a wall (w19, report 55)', async () => {
  const hf = await Heightfield.load(), sides = (w, f) => {
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const p = w.pts[k], q = w.pts[k + 1], L = Math.hypot(q.x - p.x, q.z - p.z), ux = (q.x - p.x) / L, uz = (q.z - p.z) / L;
      for (let s = 0.4; s < L - 0.3; s += 0.4) f((d) => hf.getHeight(p.x + ux * s - uz * d, p.z + uz * s + ux * d), p.yt + ((q.yt - p.yt) * s) / L, p.x + ux * s, p.z + uz * s);   // d > 0: the low side
    }
  };
  // its north end is a platform 0.9 m over the rest, with a ramp up to it (laser of 2025; the plane fitted to the square had cut it down)
  for (const [x, z, y] of [[111, -1173.4, 542.22], [115, -1173.4, 542.22], [118, -1172, 542.22], [109, -1171.5, 542.22], [112, -1166, 541.32], [106, -1163, 541.3], [100, -1148, 541.33]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.12, `the terrace at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
  const parapet = walls.filter((w) => w.id === 'chateau-parapet'), rail = walls.filter((w) => w.id === 'chateau-esplanade'), court = walls.filter((w) => w.id === 'chateau-davel');
  assert.ok(parapet.length && rail.length && court.length, 'all three are there');
  for (const w of parapet) { assert.equal(w.kind, 'drop'); sides(w, (at, top, x, z) => assert.ok(z < -1168.5 ? Math.abs(top - 543.2) < 0.12 : top > 542.4 && top < 543.3, `parapet at ${top.toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)})`)); }
  for (const w of rail) {
    assert.ok(w.rail, 'the edge towards the bank has its railing');
    sides(w, (at, top, x, z) => { assert.ok(Math.abs(top - 541.42) < 0.15, `coping at ${top.toFixed(2)}`); for (const d of [0.5, 1, 1.5, 2.5]) if (z < -1137) assert.ok(Math.abs(at(-d) - 541.33) < 0.15, `the terrace ${d} m behind it at (${x.toFixed(1)}, ${z.toFixed(1)}): ${at(-d).toFixed(2)}`); });
  }
  // nobody falls: every half metre of the edge something to hold on to
  const E = [[120.5, -1175.8], [113.9, -1175.2], [107.3, -1174.6], [105.47, -1169.2], [103.71, -1163.96], [100.55, -1154.6], [99.45, -1151.8], [94.68, -1137.6]], gap = [];
  const P = [...parapet, ...rail].flatMap((w) => w.pts.slice(1).map((q, k) => [w.pts[k], q]));
  for (let k = 0; k + 1 < E.length; k++) for (let t = 0; t <= 1; t += 0.5 / Math.hypot(E[k + 1][0] - E[k][0], E[k + 1][1] - E[k][1])) {
    const x = E[k][0] + (E[k + 1][0] - E[k][0]) * t, z = E[k][1] + (E[k + 1][1] - E[k][1]) * t;
    if (!P.some(([a, b]) => { const dx = b.x - a.x, dz = b.z - a.z, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a.x + dx * u - x, a.z + dz * u - z) < 0.4; })) gap.push(`(${x.toFixed(1)}, ${z.toFixed(1)})`);
  }
  assert.deepEqual(gap, []);
  for (const w of court) sides(w, (at, top, x, z) => {
    if (z > -1152.5) return;                               // (there the bank comes up to it)
    assert.ok(Math.abs(at(-1) - 539.3) < 0.35 && Math.abs(at(1) - 537.35) < 0.4, `court ${at(-1).toFixed(2)}, road ${at(1).toFixed(2)} at (${x.toFixed(1)}, ${z.toFixed(1)})`);
  });
});

test('walls: on both sides of the stairs up from the Place de l\'Europe the wall stands on its face, 5 to 7 m high, without a hole (w19, report 21)', async () => {
  const hf = await Heightfield.load(), bad = [];
  for (const [id, L] of [['europe-terrasse', [[-289.98, -794.58, 479.73, 487.39], [-285.24, -790.04, 479.74, 487], [-281.41, -786.07, 479.77, 486.5], [-277.24, -781.75, 479.8, 486.07], [-273.6, -777.67, 479.83, 485.67], [-269.48, -773.14, 479.86, 485.1]]],
    ['europe-sentier', [[-263.7, -766.65, 479.94, 484.7], [-258.15, -760, 480.06, 484.12], [-254.4, -755.1, 480.16, 483.68], [-250.2, -749.35, 480.24, 483.19], [-246.1, -744.1, 480.4, 482.69]]]]) {
    const W = walls.filter((w) => w.id === id), S = W.flatMap((w) => w.pts.slice(1).map((q, k) => [w.pts[k], q])); assert.ok(W.length, id);
    if (id === 'europe-sentier') assert.ok(json.walls.filter((w) => w.id === id).every((w) => w.r || parapet(w)), 'a railing or a parapet along the lane');
    for (let k = 0; k + 1 < L.length; k++) {
      const [a, b] = [L[k], L[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l;
      for (let s = 0.4; s < l; s += 0.8) {
        const t = s / l, x = a[0] + ux * s, z = a[1] + uz * s, foot = a[2] + (b[2] - a[2]) * t, top = a[3] + (b[3] - a[3]) * t, at = (d) => hf.getHeight(x - uz * d, z + ux * d);
        const d = Math.min(...S.map(([p, q]) => { const dx = q.x - p.x, dz = q.z - p.z, u = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p.x + dx * u - x, p.z + dz * u - z); }));
        if (d > 0.35) bad.push(`${id}: ${d.toFixed(1)} m to it at (${x.toFixed(1)}, ${z.toFixed(1)})`);
        if (Math.abs(at(0.8) - foot) > 0.35 || Math.abs(at(-0.8) - top) > 0.45) bad.push(`${id} at (${x.toFixed(1)}, ${z.toFixed(1)}): street ${at(0.8).toFixed(2)} (${foot.toFixed(2)}), over it ${at(-0.8).toFixed(2)} (${top.toFixed(2)})`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('walls: level ground behind a wall reaches its face, no trough along it (w19, report 55)', async () => {
  const hf = await Heightfield.load();
  let all = 0, low = 0;
  for (const w of walls) if (w.kind !== 'portal' && w.kind !== 'barrel') for (let k = 0; k + 1 < w.pts.length; k++) {
    const p = w.pts[k], q = w.pts[k + 1], L = Math.hypot(q.x - p.x, q.z - p.z), ux = (q.x - p.x) / L, uz = (q.z - p.z) / L;
    for (let s = 0.25; s < L; s += 0.5) {
      const at = (d) => hf.getHeight(p.x + ux * s + uz * d, p.z + uz * s - ux * d), y = at(2.6);
      if (Math.abs(y - at(3.6)) > 0.12) continue;
      all++;
      if (y - Math.min(at(0.5), at(1), at(1.5)) > 0.4) low++;
    }
  }
  assert.ok(all > 40_000 && low < 0.1 * all, `${low / 2} of ${all / 2} m`);      // (11.9 % before)
});

test('ground: beside a wall each side goes on at its own level (w20: a corner of the grid right behind a wall kept the height of its foot or half way, 680 m of wall had a dent or a heap, terraces slid into a pit at their edge)', async () => {
  const hf = await Heightfield.load();
  // four edges 5 to 11 m high, half a step behind the wall: a terrace, a yard over the Rue de Geneve, a bank with a path, the slope beside the station: x, z, the level there
  for (const [x, z, y] of [[-1177, -635.3, 475.8], [-646.9, -951.3, 490.1], [29.3, -1030.9, 523.9], [-520.9, -267.3, 447.3]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.5, `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}, the ground behind the wall is at ${y}`);
  const cell = 4, near = new Map(), all = walls.filter((w) => w.kind !== 'portal' && w.kind !== 'barrel' && !w.guard), key = (x, z) => Math.floor(x / cell) * 5000 + Math.floor(z / cell);
  for (const w of all) for (let k = 0; k + 1 < w.pts.length; k++) {
    const p = w.pts[k], q = w.pts[k + 1], n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z)), in_ = new Set();
    for (let i = 0; i <= n; i++) in_.add(key(p.x + ((q.x - p.x) * i) / n, p.z + ((q.z - p.z) * i) / n));
    for (const c of in_) { if (!near.has(c)) near.set(c, []); near.get(c).push([w, p, q]); }
  }
  const alone = (x, z, w) => { // no other wall within 1.5 m
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const [o, p, q] of near.get(key(x + a * cell, z + b * cell)) ?? []) {
      const dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz)));
      if (o !== w && Math.hypot(p.x + t * dx - x, p.z + t * dz - z) < 1.5) return false;
    }
    return true;
  };
  let looks = 0, off = 0, worst = [0];
  for (const w of all) {
    const len = [0]; for (let k = 0; k + 1 < w.pts.length; k++) len.push(len[k] + Math.hypot(w.pts[k + 1].x - w.pts[k].x, w.pts[k + 1].z - w.pts[k].z));
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const p = w.pts[k], q = w.pts[k + 1], L = len[k + 1] - len[k], ux = (q.x - p.x) / L, uz = (q.z - p.z) / L, nx = -uz * w.side, nz = ux * w.side; // to the low side
      for (let s = 0.25; s < L; s += 0.5) {
        if (Math.min(len[k] + s, len.at(-1) - len[k] - s) < 2.9) continue; // round a wall's end the ground may climb
        const x = p.x + ux * s, z = p.z + uz * s, at = (d) => hf.getHeight(x + nx * d, z + nz * d);
        if (at(-1.2) - at(1.2) < 0.6 || !alone(x, z, w)) continue;
        for (const e of [1, -1]) { // (towards the wall it may go on rising or falling as it does further out)
          const [a, b, c] = [0.15, 1.2, 2.4].map((d) => e * at(e * d)), on = b + Math.max(-1, Math.min(1, (b - c) * 0.875)), d = a - Math.max(on, b, c);
          looks++; if (d > 0.6) off++; if (d > worst[0]) worst = [d, x, z];
        }
      }
    }
  }
  assert.ok(looks > 150_000 && off < 0.0025 * looks, `${off} of ${looks} looks (every half metre, both sides) are more than 0.6 m off, the worst ${worst.map((v) => v.toFixed(1)).join(', ')}`); // (before: 0.33 %, now 0.19 %: steep banks and walls with a wrong top)
});

test('ground: before a wall it stays at its foot where a second wall passes close by, and a narrow terrace between two walls stays up (w20: 70 walls had a heap leaning on them, up to 7 m high)', async () => {
  const hf = await Heightfield.load();
  // x, z, the ground there (laser of 2025): before sixteen walls
  const foot = [[-787.2, -523.3, 447.1], [-359.1, -575, 490.5], [368, -1121.3, 537.95], [-1239.1, -1447.2, 493.3], [711, -570.9, 519.25], [-331.5, -516.9, 477.85], [961.2, -109.4, 467.75], [179.5, -806.9, 505.7], [-1047.1, -1364.7, 505.5],
    [205.1, -1002.7, 529], [-337.1, 493.4, 400.35], [850.3, -171.9, 492.5], [616.2, -37.5, 463.6], [-953.8, -453.5, 445.2], [-266.1, -498.4, 472.65], [989, -1227.4, 577.4]];
  // on a strip two to three metres wide between a wall below and one above
  const strip = [[1065.5, -127.4, 477.75], [-348.7, 485.5, 403.85], [-1237.9, -1410.7, 491], [-1040.9, -1361.2, 507.95], [-149, -1360, 546.05], [1107, -411, 539.45], [-357, 482, 403.85], [-635, -947, 487]];
  const off = [...foot, ...strip].filter(([x, z, y]) => Math.abs(hf.getHeight(x, z) - y) > 0.6).map(([x, z, y]) => `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)} against ${y}`);
  assert.deepEqual(off, [], `${off.length} of ${foot.length + strip.length} places`);
});

test('ground: single corners beside walls keep the level the laser of 2025 has there (w20: some step of the bake had left them on the wrong one, a dent in the lawn or a heap before the wall)', async () => {
  const hf = await Heightfield.load(), { corners } = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../pipeline/terrain/beside_walls.json', import.meta.url))));
  const at = (x, z) => hf.data[Math.round((z - hf.z0) / hf.res) * hf.cols + Math.round((x - hf.x0) / hf.res)];
  // x, z, the ground there
  const known = [[-61, -1287, 542.36], [-461, -1103, 508.86], [1201, -645, 551.93]];
  for (const [x, z, y] of known) assert.ok(Math.abs(at(x, z) - y) < 0.1, `${x}, ${z}: ${at(x, z).toFixed(2)} against ${y}`);
  const off = corners.filter(([x, z, y]) => Math.abs(at(x, z) - y) > 0.1);
  assert.ok(corners.length > 100 && off.length <= 0.03 * corners.length, `${off.length} of ${corners.length} corners: ${off.slice(0, 5).map(([x, z, y]) => `${x}, ${z}: ${at(x, z).toFixed(2)} against ${y}`).join('; ')}`);
});

test('walls: one with a second wall behind it ends at the terrace between the two, not as high as both steps together (w20, 140 m of them)', () => {
  // x, z, the ground right behind that wall (laser of 2025)
  const behind = [[-1238, -1444.9, 493.2], [-360.8, -574, 490.6], [-1147.4, -566.5, 454.9], [118.3, -1293.5, 521.5], [-824.1, -1255.9, 508.1]], off = [];
  for (const [x, z, y] of behind) {
    let best = [Infinity];
    for (const w of walls) if (w.kind !== 'portal' && w.kind !== 'barrel') for (let k = 0; k + 1 < w.pts.length; k++) {
      const p = w.pts[k], q = w.pts[k + 1], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz))), d = Math.hypot(p.x + t * dx - x, p.z + t * dz - z);
      if (d < best[0]) best = [d, p.yt + t * (q.yt - p.yt)];
    }
    if (best[0] > 0.7 || Math.abs(best[1] - y - 0.5) > 0.9) off.push(`${x}, ${z}: top ${best[1]?.toFixed(1)}, ${best[0].toFixed(1)} m away, ground behind ${y}`);
  }
  assert.deepEqual(off, []);
});

test('walls: one wall stands where the grid of the ground makes two of a wall and the bank before it (w20x: Avenue du Tribunal-Fédéral, a yard at the Avenue de France)', () => {
  // the wall as the laser of 2025 has it: x, z, the ground at its foot, the ground on top; before it nothing for 1.5 to 4 m
  const near = (x, z, r) => walls.filter((w) => w.kind !== 'portal' && w.kind !== 'barrel').flatMap((w) => w.pts.slice(1).map((q, k) => {
    const p = w.pts[k], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1)));
    return { d: Math.hypot(p.x + t * dx - x, p.z + t * dz - z), foot: p.yb + t * (q.yb - p.yb), top: p.yt + t * (q.yt - p.yt) };
  })).filter((h) => h.d < r).sort((a, b) => a.d - b.d);
  const off = [];
  for (const [x, z, foot, top, bx, bz] of [[660.25, -595.5, 518, 521, 661.5, -592.7], [696.65, -578.85, 519.05, 522.2, 697.9, -576.1], [711.2, -572.25, 519.5, 522.7, 712.4, -569.5], [725.75, -565.5, 520.05, 523.25, 727, -562.8], [-1046.2, -1364.95, 505.5, 507.95, -1047.8, -1363.1]]) {
    const [w] = near(x, z, 0.4), second = near(bx, bz, 1.4);
    if (!w || w.foot > foot + 0.3 || w.top < top - 0.3 || w.top > top + 1.3) off.push(`${x}, ${z}: ${w ? `${w.foot.toFixed(1)} to ${w.top.toFixed(1)}` : 'no wall'}, wanted ${foot} to ${top}`);
    if (second.length) off.push(`${bx}, ${bz}: a second wall ${second[0].d.toFixed(1)} m away`);
  }
  assert.deepEqual(off, []);
});

test('walls: those the bake of w20x lost or never had stand where the laser of 2025 has them (a yard at the Avenue de France up to its corner, the two terraces of a yard at the Rue du Petit-Chêne, the metro south of the Avenue Edouard-Dapples)', () => {
  const bare = [];      // [x, z, foot, top]
  for (const [x, z, foot, top] of [[-1062.6, -1379.25, 505.45, 508.15], [-1060.3, -1377.3, 505.45, 508.1], [-391, -526.4, 478.05, 480.6], [-395.4, -527.95, 478.6, 480.6], [-395, -523.45, 473.7, 477.85], [-391.2, -522, 474.5, 477.55], [-387.1, -522.3, 475.7, 477.3],
    [-398.9, -520.8, 473.65, 479.7], [-391.2, -518.4, 473.7, 475.25], [-419.3, 10, 417.7, 422], [-421.35, 20, 417.6, 421.3], [-424, 32, 417.5, 420.4], [-425.6, 40, 417, 419.8]]) {
    const near = walls.some((w) => w.pts.slice(1).some((q, k) => {
      const p = w.pts[k], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(p.x + t * dx - x, p.z + t * dz - z) < 0.4 && p.yb + t * (q.yb - p.yb) < foot + 0.3 && Math.abs(p.yt + t * (q.yt - p.yt) - top) < 1.3;
    }));
    if (!near) bare.push(`${x}, ${z}`);
  }
  assert.deepEqual(bare, [], 'no wall there');
});

test('walls: under the cliff south of the cathedral lies a terrace two metres wide with a wall of its own, 2.9 m over the car park (w20: a slope of setts with trees in it)', async () => {
  const hf = await Heightfield.load();
  const off = [[55.6, -791.2, 490.6], [58, -790, 490.6], [61, -788.4, 490.6], [63.6, -786.8, 490.65], [55.5, -788.8, 487.75], [58.2, -787.2, 487.75], [61.5, -785.4, 487.75]].filter(([x, z, y]) => Math.abs(hf.getHeight(x, z) - y) > 0.35).map(([x, z, y]) => `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)} against ${y}`);
  assert.deepEqual(off, [], 'laser of 2025');
  const bare = [[54.3, -790.6], [57.2, -789.05], [60.8, -787.25], [63.5, -785.85]].filter(([x, z]) => !walls.some((w) => w.pts.some((p, k) => { const q = w.pts[k + 1]; if (!q) return false; const dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz))), y = p.yt + t * (q.yt - p.yt); return Math.hypot(p.x + t * dx - x, p.z + t * dz - z) < 0.35 && Math.abs(y - 490.75) < 0.35; })));
  assert.deepEqual(bare, [], 'no wall there');
});

for (const [where, file, least] of [['in the old town and the north-east', 'east', 2500], ['in the west', 'west', 2000]]) test(`walls: those traced on the laser ${where} stand on their face, with both levels beside it (w19)`, async () => {
  const faces = JSON.parse(fs.readFileSync(fileURLToPath(new URL(`../pipeline/walls/${file}_faces.json`, import.meta.url))));
  const hf = await Heightfield.load();
  let all = 0, off = 0, bare = 0;
  const ids = new Set(walls.map((w) => w.id));
  for (const [id, p] of Object.entries(faces)) {
    if (!ids.has(id)) bare++;
    for (let k = 0; k + 1 < p.length; k++) {
      const [ax, az, al, ah] = p[k], [bx, bz, bl, bh] = p[k + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let s = 0.5; s < L; s += 1) {
        const f = s / L, at = (d) => hf.getHeight(ax + ux * s - uz * d, az + uz * s + ux * d);      // d > 0: the low side
        all++;
        if (Math.abs(at(0.9) - (al + (bl - al) * f)) > 0.6 || Math.abs(at(-0.9) - (ah + (bh - ah) * f)) > 0.6) off++;
      }
    }
  }
  assert.ok(bare < 0.05 * Object.keys(faces).length && all > least, `${bare} of ${Object.keys(faces).length} lines have no wall`);
  assert.ok(off < 0.2 * all, `${off} of ${all} m of them have the ground on one side more than 0.6 m off`);
});

test('walls: none stands in an even bank or in a level street where the laser shows no step (w19)', () => {
  const near = [];
  for (const [what, x, z] of [['Chemin de Montmeillan', 375.5, -1465], ['Avenue Menthon', 218, -988], ['Chemin de Bellevue', 1038, -643]]) for (const w of walls) {
    if (w.kind !== 'portal' && w.kind !== 'barrel' && toWall(x, z, [w]) < 1.5) near.push(`${what}: ${w.kind} ${w.id ?? ''}`);
  }
  assert.deepEqual(near, []);
});

test('ground: the pavement of Avenue Benjamin-Constant stands out over the square, outside the ramps of its garages (w19)', async () => {
  // the laser of 2025 sees the square under it, 495.6 to 497 m; the survey of 2021 has the pavement
  const hf = await Heightfield.load();
  for (const [x, z, y] of [[218, -526.4, 503.3], [255, -528.4, 504.7], [262, -529.4, 504.4]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.6, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(1)}, surveyed ${y}`);
});

test('ground: the ramp of the Parking Riponne goes down to its door, the garden at the Solitude lies level over the yard (w19)', async () => {
  const hf = await Heightfield.load();     // x, z, laser points of 2025
  for (const [x, z, y] of [[-118, -1080.8, 503.06], [-121, -1074.2, 502.15], [-122.6, -1070.9, 501.69], [-123.9, -1068.1, 501.31], [290, -838, 501.8], [294, -840, 501.8], [298, -838, 501.8], [284, -839, 498.4]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.4, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(2)}, surveyed ${y}`);
});

test('ground: under the open stair at the Rue des Côtes-de-Montbenon it is the pavement (w19)', async () => {
  // the stair stands free (pipeline/roads/deck_west.py): its steps had been read as ground, a heap in front of it
  const hf = await Heightfield.load();
  for (const [x, z] of [[-414.5, -724.6], [-416, -725.5], [-414, -725.6]]) assert.ok(Math.abs(hf.getHeight(x, z) - 479.44) < 0.3, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(2)}`);
});

test("ground: behind a wall the street before it does not reach through, no pits there (w19, Avenue d'Echallens and 270 more places)", async () => {
  const hf = await Heightfield.load();
  for (const [x, z] of [[-835, -1107], [-831, -1105], [-833, -1105]]) assert.ok(Math.abs(hf.getHeight(x, z) - 499.6) < 0.4, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(2)}, measured 499.6`);
});

test('ground: the building pits of 2025 stay out of it (w19: a trench 10 m deep beside the path off the Avenue Fraisse, shafts of 18 m north of the Avenue du Léman)', async () => {
  const hf = await Heightfield.load();
  for (let x = -680; x <= -656; x += 1) for (let z = -334; z <= -320; z += 1) assert.ok(hf.getHeight(x, z) > 434.5, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(1)}, the yard has 436, the site behind it 441`);
  for (let x = 566; x <= 582; x += 1) for (let z = -64; z <= -52; z += 1) assert.ok(hf.getHeight(x, z) > 473, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(1)}, the ground of 2021 has 476 to 479`);
});

test('walls: a top that jumps up is drawn with an upright end, not as a strip twisted up the face (w19, 70 places)', () => {
  const steep = (list) => list.reduce((n, w) => n + (w.kind === 'portal' || w.kind === 'barrel' ? 0
    : w.pts.slice(1).filter((q, k) => { const p = w.pts[k], up = Math.abs(q.yt - p.yt); return up > 1.01 && up > 1.21 * Math.hypot(q.x - p.x, q.z - p.z); }).length), 0);
  const long = (list) => list.reduce((s, w) => s + w.pts.slice(1).reduce((t, q, k) => t + Math.hypot(q.x - w.pts[k].x, q.z - w.pts[k].z), 0), 0);
  const drawn = walls.flatMap(stepped);
  assert.ok(steep(walls) > 30, `${steep(walls)} jumps to look at`);
  assert.equal(steep(drawn), 0);
  assert.ok(Math.abs(long(drawn) - long(walls)) < 0.01, 'no wall lost');
  // the drawn coping: no top face steeper than that anywhere on such a wall
  const w = walls.filter((v) => steep([v])), a = buildWallArrays(w);
  let bad = 0;
  for (let t = 0; t < a.index.length; t += 6) {
    const [i, j, , , , l] = a.index.subarray(t, t + 6);
    if (a.normal[3 * i + 1] === 1 && Math.abs(a.position[3 * j + 1] - a.position[3 * i + 1]) > 1.21 * Math.hypot(a.position[3 * j] - a.position[3 * i], a.position[3 * j + 2] - a.position[3 * i + 2]) + 1.01) bad++;
  }
  assert.equal(bad, 0);
});

test("walls go on as far as the step they hold up (w19: over the Place de l'Europe, at a garage ramp off the Chemin Messidor, a terrace beside its house)", async () => {
  const hf = await Heightfield.load();
  // the ground the laser of 2025 has a good half metre before and behind the last metres of each wall; it hung down there in a ragged bank
  for (const [x, z, y] of [
    [-307.9, -842.9, 491.0], [-306.6, -843.9, 492.7], [-309.1, -844.5, 491.2],                       // Place de l'Europe: up to the steps
    [-313.6, -847.7, 491.8], [-313.0, -848.9, 492.85], [-317.4, -850.2, 492.2], [-316.6, -851.4, 492.85],   // and on behind them
    [502.9, -94.9, 479.6], [502.3, -93.5, 480.35], [-188.3, -1292.3, 526.65], [-186.4, -1293.4, 538.2],
    [281, -530.8, 502.6], [284.6, -530.6, 502.6], [285.8, -531.4, 502.6],                            // the roof terrace beside the Rue de l'Ecole-Supérieure: up to the pavement
  ]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.35, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});

test('walls: the square over the lane beside the Espace Arlaud ends at one upright edge with a parapet, from house to house (w19, report 66)', async () => {
  const hf = await Heightfield.load(), w = walls.find((q) => q.id === 'arlaud');
  assert.ok(w && w.kind === 'drop', 'the wall is there');
  const a = [-118.2, -953.77], b = [-110.8, -950], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, bad = [];
  for (let s = 0; s <= L; s += 0.4) {
    const x = a[0] + ux * s, z = a[1] + uz * s, up = hf.getHeight(x + uz * 0.9, z - ux * 0.9), low = hf.getHeight(x - uz * 0.9, z + ux * 0.9);
    // the wall's top above the point: 8 m of wall and the parapet
    let top = -1;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const p = w.pts[k], q = w.pts[k + 1], f = ((x - p.x) * (q.x - p.x) + (z - p.z) * (q.z - p.z)) / ((q.x - p.x) ** 2 + (q.z - p.z) ** 2);
      if (f >= -0.02 && f <= 1.02) top = Math.max(top, p.yt + (q.yt - p.yt) * f);
    }
    if (Math.abs(up - 500.7) > 0.4 || Math.abs(low - 492.8) > 0.4 || top - up < 0.7 || top - up > 1.3) bad.push([x.toFixed(1), z.toFixed(1), up.toFixed(2), low.toFixed(2), top.toFixed(2)].join(' '));
  }
  assert.deepEqual(bad, []);      // (before: the ground hung as a slope between the two levels, half of it 4 m under the square, and no parapet)
});

test('walls: the ground beside a house does not climb its wall: no corner of the grid inside at the height of the roof (w19, report 66)', async () => {
  // Espace Arlaud: a measured patch of the square had the eaves in it, 14 m up; the paving rose in a hump beside the doors of the metro
  const hf = await Heightfield.load(), bad = [];
  for (const [x, z, y] of [[-109, -949, 500.5], [-109, -951, 500.5], [-107, -951, 500.5], [-105, -949, 500.5], [-111, -947, 492.8], [-111.2, -949.4, 492.8], [-110.9, -948.7, 492.8]]) {
    const h = hf.getHeight(x, z);
    if (h > y + 0.6) bad.push(`${x} ${z}: ${h.toFixed(1)}`);
  }
  assert.deepEqual(bad, []);
});

test('walls: the ground beside them keeps its level from one rebuild to the next (w19)', async () => {
  // it swung between two states, up to 12 m apart here: each run built it for the houses of the run before (now pipeline/terrain/start/)
  // (three of them lie in the open vaults of the Grand-Pont, where the bar Les Arches has its rooms: up to w20 the bridge stood there as a hill)
  const hf = await Heightfield.load(), raw = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz')))).walls;
  for (const [x, z, y] of [[-725, -995, 491.2], [-721, -991, 491.1], [-231, -745, 481.9], [-231, -751, 482.2], [-237, -751, 482.7], [-186.4, -1293.4, 538.2]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.6, `(${x}, ${z}) at ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
  assert.ok(raw.filter((w) => Array.isArray(w.r)).length > 20, 'railings on a part of a wall are noted by metres along it');
});

test('walls: garden walls lower than a metre hold their ground too (w19: a crumpled bank or a heap beside the street before)', async () => {
  const hf = await Heightfield.load(), faces = Object.values(JSON.parse(fs.readFileSync(new URL('../pipeline/walls/low_faces.json', import.meta.url))));
  assert.ok(faces.length > 300);
  let looks = 0, upright = 0;
  for (const q of faces) for (let i = 1; i < q.length; i++) {
    const [a, b] = [q[i - 1], q[i]], long = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(long / 3));
    if (long < 1.5) continue;
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) / n, [x, z, foot, top] = a.map((v, d) => v + (b[d] - v) * t), nx = -(b[1] - a[1]) / long * 0.6, nz = (b[0] - a[0]) / long * 0.6;
      looks++;
      if (Math.abs(hf.getHeight(x + nx, z + nz) - foot) < 0.4 && Math.abs(hf.getHeight(x - nx, z - nz) - top) < 0.4) upright++;
    }
  }
  assert.ok(upright > 0.7 * looks, `${upright} of ${looks} looks: foot and top where the laser has them`);
});

test('walls: the packed file the game loads holds the walls of the pipeline, to the last digit', () => {
  const packed = JSON.parse(zlib.gunzipSync(fs.readFileSync(data(WALLS_FILE)))), back = unpackWalls(packed);
  assert.ok(packed.cols && !packed.walls[0].p, 'packed');
  assert.equal(back.walls.length, json.walls.length);
  json.walls.forEach((w, i) => { assert.equal(back.walls[i].id, w.id); assert.deepEqual(back.walls[i].p, w.p, `wall ${w.id}`); });
  assert.deepEqual(parseWalls(packed), parseWalls(json));
  assert.equal(unpackWalls(json), json, 'an unpacked list stays as it is');
});

test('the drive west of the Chemin de Pierraz-Portay runs smooth between its two walls (w19: the wall stood 3 m back, the ground lay before it in heaps)', async () => {
  const hf = await Heightfield.load();
  assert.ok(walls.some((w) => w.id === 'yard-pierraz-nord'));
  // its middle, x, z, height by the laser of 2025
  for (const [x, z, y] of [[757, 470, 428.0], [755, 470, 428.05], [753, 470, 428.2], [751, 470, 428.35], [749, 470.5, 428.75], [747, 471, 429.1], [745, 472.5, 429.4]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.25, `${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
  // no other wall within 4 m behind the north one: that was the misplaced one
  const near = walls.filter((w) => w.id === 'cliff' && w.pts.some((p) => p.x > 743 && p.x < 757 && p.z > 460 && p.z < 471));
  assert.equal(near.length, 0);
});

test('walls: a parapet of stone stands only where the laser shows one, as high as it is; elsewhere a railing (w20: 3 km of them were steel in reality, Avenue Benjamin-Constant)', async () => {
  const { railPieces } = await import('../src/world/walls/format.js');
  const len = (P) => P.reduce((s, p, k) => (k ? s + Math.hypot(p.x - P[k - 1].x, p.z - P[k - 1].z) : 0), 0);
  let n = 0;
  for (const w of walls.filter((q) => q.tops)) {
    const L = len(w.pts), parts = asMeasured([w]); n += w.tops.length;
    // (a top that slopes, four numbers, was given by hand: a garden wall may rise higher over the lane behind it than any parapet)
    w.tops.forEach(([a, b, dy, to], k) => assert.ok(a >= 0 && b <= L + 0.1 && b > a && (!k || a >= w.tops[k - 1][1] - 0.01) && (to === undefined ? Math.abs(dy) < 1.6 : Math.max(dy, to) < 3 && Math.min(dy, to) > 0), `${w.id}: ${w.tops[k]} of ${L.toFixed(1)} m`));
    assert.ok(Math.abs(parts.reduce((s, q) => s + len(q.pts), 0) - L) < 0.2, `${w.id}: its pieces are not the whole wall`);
    for (const q of parts) for (const p of q.pts) assert.ok(p.yt > p.yb && Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-3, `${w.id} at ${p.x}, ${p.z}`);
  }
  assert.ok(n > 1000, `${n} stretches`);
  // over the ground behind (yt of the wall as the ground has it, less its parapet or coping): [name, height of the stone, railing on it]
  for (const [id, high, railed] of [['benjamin-constant-rampe-o', 0.1, true], ['benjamin-constant-avenue', 0.1, true], ['p10-escalier-n', 0.1, true], ['cathedrale-sud', 1, false], ['boston-echallens', 1.05, false], ['echallens', 1.2, false]]) {
    const w = walls.find((q) => q.id === id), L = len(w.pts), base = w.kind === 'drop' ? 1 : 0.15, mid = asMeasured([w]).map((q) => [len(q.pts), base + ((w.tops ?? []).find(([a]) => Math.abs(a - (q.from ?? 0)) < 0.06)?.[2] ?? 0)]).sort((a, b) => b[0] - a[0])[0];
    assert.ok(Math.abs(mid[1] - high) < 0.16, `${id}: ${mid[1].toFixed(2)} m of stone, not ${high}`);
    assert.equal(railPieces(w).reduce((s, q) => s + Math.hypot(q[2] - q[0], q[3] - q[1]), 0) > 0.8 * L, railed, `${id}: railing`);
  }
});

test('a garden wall keeps a level top while the lane behind it falls (w20, Avenue du Mont-d\'Or)', () => {
  const p = [0, 0, 420, 424, 6, 0, 420, 423, 10, 0, 420, 422];
  const [w, ...rest] = asMeasured(parseWalls({ walls: [{ k: 'osm', s: 1, id: 'x', p, t: [[0, 6, 1, 2], [6, 10, 2, 3]] }] })).filter((q) => q.from < 6);
  assert.equal(rest.length, 0);
  for (const q of asMeasured(parseWalls({ walls: [{ k: 'osm', s: 1, id: 'x', p, t: [[0, 6, 1, 2], [6, 10, 2, 3]] }] })).flatMap((o) => o.pts)) assert.ok(Math.abs(q.yt - 425) < 1e-6, `${q.yt} at ${q.x}`);
  assert.equal(w.lip, 0);
  // the wall itself: the ground on top is that of the lane, its stone 1 to 2.6 m higher
  const mur = parseWalls(json).find((q) => q.id === 'mont-dor-ecke'), tops = asMeasured([mur]).flatMap((q) => q.pts);
  assert.ok(mur.pts.every((q) => q.yt < 425.3) && mur.pts.at(-1).yt < 423.6, mur.pts.map((q) => q.yt).join(' '));
  assert.ok(tops.every((q) => q.yt > 425.2 && q.yt < 426), tops.map((q) => q.yt.toFixed(2)).join(' '));
});

test('walls: a step the survey measured keeps its wall, whatever is parked before it, starts beside it or is built from it (w20)', () => {
  // [x, z, foot, top]: 700 m of such walls came and went with the lists of parked cars and bike stations, which are laid out after the walls and keep clear of them.
  // The first three stood in no version since: a car of an old list, long gone, was parked there
  const at = [[-933.9, -318.4, 431, 433.3], [-394.5, 484.5, 398.4, 399.7], [638.8, 773.8, 390, 392.3], [-258.6, -211.4, 439.7, 447.1], [-803, -583.8, 461.2, 466.6], [1009.9, 94.3, 436.3, 440.4], [144.9, -1345.6, 533.8, 537.7],
    [-852.9, -1028.8, 478.4, 485.6], [-979.6, -977.8, 454.7, 462.4], [-339.2, -842.3, 485.6, 493.6]];
  const bad = at.flatMap(([x, z, yb, yt]) => {
    let best = { d: 9 };
    for (const w of walls) w.pts.slice(1).forEach((q, k) => { const p = w.pts[k], dx = q.x - p.x, dz = q.z - p.z, t = Math.max(0, Math.min(1, ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p.x + dx * t - x, p.z + dz * t - z), foot = p.yb + (q.yb - p.yb) * t, top = p.yt + (q.yt - p.yt) * t;
      if (d < best.d && Math.min(top, yt) - Math.max(foot, yb) > 0.6 * (yt - yb)) best = { d, id: w.id }; });
    return best.d < 0.6 ? [] : [`${x}, ${z}: no wall from ${yb} to ${yt}, the nearest ${best.d.toFixed(1)} m off`];
  });
  assert.deepEqual(bad, []);
});
