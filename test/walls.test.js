// Retaining walls (Wave 9): data sane, never on a riding surface, colliders register.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseWalls, THICK } from '../src/world/walls/format.js';
import { buildWallArrays } from '../src/world/walls/index.js';
import { registerColliders } from '../src/world/walls/colliders.js';
import { Heightfield } from '../src/core/heightfield.js';
import { measureTeeth, loadScene, places } from '../tools/wall-teeth.mjs';
import { pieces, edgeGap } from './spans.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))));
const walls = parseWalls(json);

test('walls: data parses, heights sane, small', async () => {
  assert.ok(walls.length > 500, `${walls.length} walls`);
  assert.ok(fs.statSync(data('walls/walls.json.gz')).size < 150_000);
  const hf = await Heightfield.load();
  for (const w of walls) for (const p of w.pts) {
    assert.ok(p.yt > p.yb + 0.5 && p.yt - p.yb < 26.6, `wall height ${p.yt - p.yb}`);
    assert.ok(Math.abs(Math.hypot(p.nx, p.nz) - 1) < 1e-6);
    if (p.yt - p.yb < 14.6) continue;
    // a wall as high as the Montbenon terrace (w15): the ground really steps that much there, from its foot to its top
    // (along the wall the foot follows the lowest ground beside it, the top the highest: at a tunnel's mouth or beside an
    // abutment the ground slopes along the face)
    const at = (o, l) => hf.getHeight(p.x + p.nx * o - p.nz * l, p.z + p.nz * o + p.nx * l);
    const front = Math.min(at(2.5, -2), at(2.5, 0), at(2.5, 2)), behind = Math.max(at(-2.5, -2), at(-2.5, 0), at(-2.5, 2));
    assert.ok(front < p.yb + 1.4 && behind > p.yt - 1.5, `${(p.yt - p.yb).toFixed(1)} m wall at (${p.x}, ${p.z}): ground ${front.toFixed(1)} before it, ${behind.toFixed(1)} behind it`);
  }
});

test('walls: no wall point on a rideable way surface', () => {
  // (an area's outline is no path: a wall may stand at the edge of a square)
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways
    .filter((w) => !w.bridge && !w.tunnel && !w.ys && !w.area && !['elevator', 'platform', 'corridor', 'bus_stop'].includes(w.kind));
  const segs = [];
  for (const r of ways) for (const p of pieces(r)) segs.push({ ...p, id: r.id });
  const decks = JSON.parse(fs.readFileSync(data('roads/bridges.json'))).decks.flatMap((d) => d.pts.slice(1).map((q, k) => [d.pts[k], q]));
  const dist = (x, z, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
    return [Math.hypot(x - ax - t * dx, z - az - t * dz), t];
  };
  // the end of a bridge: the wall stands under the deck, the way goes on above it (an abutment right under it: `flush`)
  const underDeck = (p, flush) => decks.some(([a, b]) => { const [d, t] = dist(p.x, p.z, a[0], a[1], b[0], b[1]); return d < (a[3] ?? 6) / 2 + 1.2 && p.yt < a[2] + (b[2] - a[2]) * t - (flush ? 0.1 : 0.4); });
  const bad = [];
  walls.forEach((w, n) => {
    if (w.kind === 'portal' || w.kind === 'barrel') return;
    // a wall on a step of the ground, squeezed between two ways, may take up to 0.5 m of each (build.py CLIFF_PINCH)
    const less = w.id === 'cliff' ? 0.5 : 0;
    for (const p of w.pts) {
      for (const s of segs) {
        if (Math.abs(p.x - s.x0) + Math.abs(p.z - s.z0) > Math.abs(s.x1 - s.x0) + Math.abs(s.z1 - s.z0) + 2 * s.half + 2) continue;
        if (edgeGap(s, p.x, p.z) < -0.1 - less && !underDeck(p, w.flush)) { bad.push(`${s.id} at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`); break; }
      }
    }
  });
  assert.equal(bad.length, 0, `${bad.length} wall points on a riding surface: ${bad.slice(0, 8).join('; ')}`);
});

test('walls: geometry builds, colliders register', async () => {
  const a = buildWallArrays(walls);
  assert.ok(a.index.length / 3 < 150_000 && !a.position.some(Number.isNaN));
  const segs = [];
  const world = { addWall: (...args) => segs.push(args) };
  const r = await registerColliders(world, { assets: { loadJSON: async () => json } });
  assert.equal(r.walls, segs.length);
  assert.ok(segs.length > 1000);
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
test('walls: the back and the ends of every wall reach the ground they stand on', async () => {
  const hf = await Heightfield.load(), ground = (x, z) => hf.getHeight(x, z), open = [];
  let checked = 0;
  for (const w of walls) {
    if (w.kind === 'barrel') continue;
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
      // from 2 m on it stays, in pieces of a metre: a train or a path passes below, or another wall stands there
      const far = hang.map((_, j) => Math.max(...hang.slice(Math.max(0, j - 2), j + 3)) > 1.8), bad = hang.findIndex((h, j) => h > 0.02 && !far[j]);
      spans += (far.filter(Boolean).length * L) / hang.length;
      if (bad >= 0) open.push(`${w.kind} ${w.id ?? ''} at (${(p.x + (dx * bad) / (2 * n)).toFixed(1)}, ${(p.z + (dz * bad) / (2 * n)).toFixed(1)}): ${hang[bad].toFixed(2)} m`);
    }
  }
  assert.ok(checked > 20_000, `${checked} places`);
  assert.ok(spans < 250, `${spans.toFixed(0)} m of wall end 2 m or more over the ground`);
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
  const w = walls.find((q) => Math.hypot(q.pts[0].x + 268.3, q.pts[0].z + 792.3) < 0.5);
  let n = 0;
  for (let k = 0; k + 1 < w.pts.length; k++) {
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

test('walls taken out later keep their number: the look of every other wall stays (w15)', () => {
  const W = (x) => ({ k: 'low', s: 1, p: [x, 0, 1, 2, x + 3, 0, 1, 2] });
  // stone (0) and concrete (1) are numbered apart, as they are drawn
  const L = [W(0), { ...W(10), m: 1 }, W(20), { ...W(30), m: 1 }, W(40), { ...W(50), m: 1 }];
  const all = parseWalls({ walls: L }), cut = parseWalls({ gone: [[1, 1], [2, 0]], walls: [L[0], L[3], L[4], L[5]] });
  assert.deepEqual(all.map((w) => w.no), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(cut.map((w) => w.no), [0, 1, 2, 2]);
  // the shipped file: same numbers as the lists the layer draws
  const shipped = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url))));
  const walls = parseWalls(shipped).filter((w) => !w.hidden);
  for (const m of [0, 1]) {
    const no = walls.filter((w) => (w.mat === 1) === (m === 1)).map((w) => w.no), out = (shipped.gone ?? []).filter((g) => (g[1] === 1) === (m === 1)).length;
    assert.equal(no.at(-1), no.length - 1 + out);
    for (let i = 1; i < no.length; i++) assert.ok(no[i] > no[i - 1]);
  }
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
    [134, -237, 'behind the end of a yard, Avenue de Rosemont'], [-842, -1132, 'on the edge of a measured street'],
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
