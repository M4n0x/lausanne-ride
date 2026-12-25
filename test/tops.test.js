// Gardens, courts, car parks and a pitch that lie on garages, cellars and halls are ground, not houses (w19): pipeline/terrain/tops.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld, pointInRing } from '../src/physics/collision.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { drawnWalls } from '../tools/ghost-walls.mjs';

const path = (rel) => fileURLToPath(new URL(`../${rel}`, import.meta.url));
const gz = (rel) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path(rel))));
const areas = JSON.parse(fs.readFileSync(path('pipeline/terrain/tops.json'))).areas.map((a) => {
  const d = zlib.inflateSync(Buffer.from(a.y, 'base64')), y = new Float32Array(a.rows * a.cols);
  for (let j = 0; j < a.rows; j++) for (let i = 0, s = 0; i < a.cols; i++) y[j * a.cols + i] = 400 + 0.03 * (s += d.readInt16LE(2 * (j * a.cols + i)));
  return { ...a, laser: (x, z) => y[Math.min(a.rows - 1, Math.max(0, Math.floor((z - a.z0) * 2))) * a.cols + Math.min(a.cols - 1, Math.max(0, Math.floor((x - a.x0) * 2)))] };
});
const hf = await Heightfield.load();
const inPoly = (p, x, z) => {
  let r = false;
  for (let i = 0, k = p.length - 1; i < p.length; k = i++) if (p[i][1] > z !== p[k][1] > z && x < (p[k][0] - p[i][0]) * (z - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
};
const toLine = (p, x, z, closed) => {
  let best = Infinity;
  for (let i = closed ? 0 : 1; i < p.length; i++) {
    const [ax, az] = p.at(i - 1), dx = p[i][0] - ax, dz = p[i][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
};
/** Places in an area at least `margin` m from its edge, every `step` m, none in a pavilion on it. */
function* on(a, margin, step = 1) {
  const xs = a.poly.map((p) => p[0]), zs = a.poly.map((p) => p[1]);
  for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) for (let z = Math.min(...zs) + step / 2; z < Math.max(...zs); z += step)
    if (inPoly(a.poly, x, z) && toLine(a.poly, x, z, true) > margin && !(a.keep || []).some((k) => inPoly(k, x, z) || toLine(k, x, z, true) < margin)) yield [x, z];
}

const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)).map((r) => {
  const q = { ...r, x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  for (let i = 0; i < r.ring.length; i += 2) { q.x0 = Math.min(q.x0, r.ring[i]); q.x1 = Math.max(q.x1, r.ring[i]); q.z0 = Math.min(q.z0, r.ring[i + 1]); q.z1 = Math.max(q.z1, r.ring[i + 1]); }
  return q;
});
const houseAt = (x, z) => rings.find((q) => x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && pointInRing(x, z, q.ring));

test('tops: no house stands where the laser sees a garden, a yard or a pitch (w19)', () => {
  const bad = [];
  for (const a of areas.filter((q) => q.house)) {
    let n = 0, m = 0; const ids = new Set();
    for (const [x, z] of on(a, 0.8)) { n++; const r = houseAt(x, z); if (r) { m++; ids.add(r.id); } }
    if (m > 0.04 * n) bad.push(`${a.name}: ${m} of ${n} m² in house ${[...ids]}`);
  }
  assert.ok(areas.length > 90);
  assert.deepEqual(bad, []);
});

// Houses that lost only a garden, yard or terrace: number and a place well inside what is left of them.
const KEPT = [
  [27, -818.6, -1510.0], [102, -68.4, -1455.4], [138, 743.9, -1416.8], [197, -180.7, -1370.9], [273, -432.2, -1330.1], [282, -187.9, -1312.6], [390, -486.9, -1228.9], [427, -970.2, -1221.0],
  [431, -230.3, -1217.3], [487, 1104.1, -1175.9], [583, -329.5, -1090.2], [740, 375.8, -912.4], [769, 922.4, -874.7], [772, 165.3, -835.5], [964, -1180.5, -683.2], [985, -999.0, -653.0],
  [1044, -173.3, -581.2], [1145, -209.4, -488.6], [1210, 1098.3, -429.0], [1298, -38.5, -340.4], [1307, -1042.2, -352.4], [1361, 374.4, -344.9], [1397, 445.6, -299.3], [1441, -197.2, -288.3],
  [1454, 790.6, -253.4], [1513, 1130.0, -214.1], [1549, -38.6, -195.9], [1618, 1040.3, -137.6], [1638, 201.6, -124.0], [1665, -370.9, -80.0], [1667, 480.8, -97.4], [1727, -599.3, -35.0],
  [1757, 1178.8, -22.1], [1796, 142.9, 24.3], [1876, -127.8, 88.2], [1932, -1028.5, 126.7], [2054, 254.7, 245.7], [2192, -428.5, 317.7], [2253, -684.0, 383.2], [2290, 860.1, 411.5],
  [2324, -720.6, 445.2], [2325, -172.7, 436.7], [2347, -367.3, 465.6], [2390, 117.3, 492.0], [2401, -221.4, 500.2], [2544, -593.1, 612.1], [2639, -671.5, 715.2], [2758, 567.7, -1451.2],
  [2778, -791.9, -497.6],
];
test('tops: a house keeps its outline when the garden beside it becomes ground (w19)', () => {
  assert.deepEqual(KEPT.filter(([id, x, z]) => !rings.some((q) => q.id === id && pointInRing(x, z, q.ring))), []);
});

test('tops: the ground there lies as the laser has it (w19)', () => {
  const bad = []; let all = 0, off = 0;
  for (const a of areas) {
    let n = 0, m = 0;
    // (the ground is a 2 m grid: beside an edge it is already on its way down, a wall hides that;
    // and a house that stands in the middle of a square, like the museum of Plateforme 10, hides what is under it)
    for (const [x, z] of on(a, 2.1)) { if (!a.house && houseAt(x, z)) continue; n++; if (Math.abs(hf.getHeight(x, z) - a.laser(x, z)) > 0.3) m++; }
    all += n; off += m;
    // (planters, a stair or the edge of a light well inside an area: finer than the 2 m grid. 100 % of most areas before)
    if (m > Math.max(20, 0.13 * n)) bad.push(`${a.name}: ${m} of ${n} m²`);
  }
  assert.ok(all > 25000 && off < 0.03 * all, `${off} of ${all} m² more than 0.3 m off: ${bad}`);
  assert.deepEqual(bad, []);
});

test('tops: a car park ramp, three planted steps and a walk below a garden have levels of their own (w19)', () => {
  // walls hung 3 to 10 m in the air there: the narrow ground before them was in no area and lay as deep as the yard or the tracks beyond it
  const at = [[43, -34, 450.3], [51, -27.5, 451.2], [61, -17.5, 453.1], [69, -11, 453.8],             // the station's car park: from its deck down to the one below
    [-930, -819.65, 475.8], [-930, -818.2, 478.7], [-930, -816.3, 481.5], [-951, -813, 479.3],        // behind the houses of the Avenue de Tivoli
    [-615, -66.5, 420.05], [-603, -60, 420.1]];                                                       // Avenue Edouard-Dapples
  assert.deepEqual(at.flatMap(([x, z, y]) => { const g = hf.getHeight(x, z); return Math.abs(g - y) < 0.3 ? [] : [`(${x}, ${z}): ${g.toFixed(2)} instead of ${y}`]; }), []);
});

test('tops: a wall as high as the step stands along their edges (w19)', () => {
  const walls = gz('public/data/walls/walls.json.gz').walls.filter((w) => w.k !== 'barrel').map((w) => Array.from({ length: w.p.length / 4 }, (_, i) => w.p.slice(4 * i, 4 * i + 4)));
  const near = (x, z, y0, y1) => walls.some((p) => p.some((b, i) => {
    if (!i) return false;
    const a = p[i - 1], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) > 0.7) return false;
    return a[2] + (b[2] - a[2]) * t < y0 + 0.5 && a[3] + (b[3] - a[3]) * t > y1 - 0.3;
  }));
  let n = 0; const none = new Map();
  for (const a of areas) for (const w of a.walls) for (let i = 1; i < w.p.length; i++) {
    const [ax, az, al, ah] = w.p[i - 1], [bx, bz, bl, bh] = w.p[i], L = Math.hypot(bx - ax, bz - az);
    for (let s = 0.5; s < L; s++) {
      const t = s / L, lo = al + (bl - al) * t, hi = ah + (bh - ah) * t;
      if (hi - lo < 0.6) continue;
      n++;
      if (!near(ax + (bx - ax) * t, az + (bz - az) * t, lo, hi)) none.set(a.name, (none.get(a.name) || 0) + 1);
    }
  }
  const m = [...none.values()].reduce((s, v) => s + v, 0);
  assert.ok(n > 2500 && m < 0.05 * n, `${m} of ${n} m without: ${[...none].sort((p, q) => q[1] - p[1]).slice(0, 12).map(String).join('; ')}`);
});

test('tops: one rides from the street onto a park over a car park, two car parks over the tracks and the pitch (w19)', async () => {
  const world = new CollisionWorld(hf);
  for (const m of ['buildings', 'walls', 'stairs', 'roads']) {
    const f = `../src/world/${m}/colliders.js`;
    if (fs.existsSync(new URL(f, import.meta.url))) await (await import(f)).registerColliders?.(world, { assets, heightfield: hf, config: {} });
  }
  const way = (id) => { const { pts } = JSON.parse(fs.readFileSync(path('public/data/roads/roads.json'))).ways.find((w) => w.id === id); return Array.from({ length: pts.length / 2 }, (_, i) => [pts[2 * i], pts[2 * i + 1]]); };
  // way there as points, height measured at its end
  for (const [what, y1, pts] of [
    ['park (−830, −710), by its path from the street', 487.6, [[-748.7, -711.6], [-752.3, -709.8], [-761.1, -705.2], [-769.9, -700.4], [-771.5, -699.2]]],
    ['car park (66, −29), by its entrance', 453.8, [[91, -39], [85.5, -31.6], [80.6, -29.4], [72.6, -34.9], [56.7, -45.9]]],
    ['car park (−100, −205) on the hall by the tracks, by its lane', 455, way(46784988)],
    ['pitch (649, −720), from its other half', 541.35, [[700, -722], [650, -722]]],
  ]) {
    let y = hf.getHeight(...pts[0]);
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
      for (let k = 0; k <= n; k++) {
        const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, g = world.groundAt(x, z, y + 0.35).y, at = `${what}: (${x.toFixed(1)}, ${z.toFixed(1)})`;
        assert.ok(Math.abs(g - y) < 0.25, `${at} from ${y.toFixed(2)} to ${g.toFixed(2)}`);
        assert.equal(world.collide(x, z, 0.3, g).hit, false, `${at} blocked`);
        y = g;
      }
    }
    assert.ok(Math.abs(y - y1) < 0.3, `${what}: ${y.toFixed(2)}, measured ${y1}`);
  }
});

// (the areas are drawn on a 1 m grid and took up to 2.5 m of the outline with them: 355 m of wall on 31 houses, one could ride into them)
test('tops: the wall of a house that stands beside a garden holds the bike (w19)', async () => {
  const beside = areas.filter((a) => a.house).map((a) => {
    const xs = a.poly.map((p) => p[0]), zs = a.poly.map((p) => p[1]);
    return { poly: a.poly, x0: Math.min(...xs) - 2.5, x1: Math.max(...xs) + 2.5, z0: Math.min(...zs) - 2.5, z1: Math.max(...zs) + 2.5 };
  });
  const seen = new Set(), loose = new Map();
  let all = 0, off = 0;
  for (const cell of (await drawnWalls()).values()) for (const T of cell) {
    if (seen.has(T)) continue;
    seen.add(T);
    const P = [0, 3, 6].map((i) => T.slice(i, i + 3)), foot = Math.min(T[1], T[4], T[7]) + 0.4;
    const [A, B] = [[0, 1], [1, 2], [2, 0]].map(([i, k]) => [P[i], P[k]]).filter(([a, b]) => a[1] < foot && b[1] < foot).sort(([a, b], [c, d]) => Math.hypot(c[0] - d[0], c[2] - d[2]) - Math.hypot(a[0] - b[0], a[2] - b[2]))[0] ?? P;
    const L = Math.hypot(A[0] - B[0], A[2] - B[2]);
    if (L < 0.5 || !beside.some((q) => Math.max(A[0], B[0]) > q.x0 && Math.min(A[0], B[0]) < q.x1 && Math.max(A[2], B[2]) > q.z0 && Math.min(A[2], B[2]) < q.z1)) continue;
    for (let s = 0.25; s < L; s += 0.5) {
      const x = A[0] + (B[0] - A[0]) * s / L, z = A[2] + (B[2] - A[2]) * s / L, g = hf.getHeight(x, z);
      if (A[1] > g + 0.8 || T[10] < g + 2 || !beside.some((q) => x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && toLine(q.poly, x, z, true) < 2.5)) continue;
      all += 0.5;
      const mine = rings.filter((r) => r.id === T[9]);
      if (mine.some((r) => pointInRing(x, z, r.ring) || toLine(Array.from({ length: r.ring.length / 2 }, (_, i) => [r.ring[2 * i], r.ring[2 * i + 1]]), x, z, true) < 0.6)) continue;
      off += 0.5;
      loose.set(T[9], (loose.get(T[9]) ?? 0) + 0.5);
    }
  }
  assert.ok(all > 2000 && off < 0.03 * all, `${off} of ${all} m of wall hold nobody: ${[...loose].sort((a, b) => b[1] - a[1]).slice(0, 10).map(String).join('; ')}`);
});
