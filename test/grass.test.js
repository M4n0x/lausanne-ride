// Grass layer: data format, placement rules and tile selection (Node, no three.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import {
  parseMask, densityAt, lengthAt, createTileIndex, keepAt, bladeLayout, selectTiles, parseHedges,
  TILE, NEAR_R, FAR_R, FAR_FRACTION, MAX_CAM_AGL,
} from '../src/world/grass/format.js';

const DIR = new URL('../public/data/grass/', import.meta.url);
const meta = JSON.parse(fs.readFileSync(new URL('meta.json', DIR), 'utf8'));
const mask = parseMask(zlib.gunzipSync(fs.readFileSync(new URL(meta.mask, DIR))), meta);

test('data stays inside the 1 MB budget', () => {
  const bytes = fs.statSync(new URL(meta.mask, DIR)).size + fs.statSync(new URL(meta.hedges, DIR)).size
    + fs.statSync(new URL('meta.json', DIR)).size;
  assert.ok(bytes < 1_000_000, `${bytes} B`);
});

test('mask covers the core area at 1 m with valid values', () => {
  assert.equal(mask.cols * mask.res, 2500);
  assert.equal(mask.rows * mask.res, 3000);
  let max = 0, lmax = 0;
  for (const v of mask.density) if (v > max) max = v;
  for (const v of mask.length) if (v > lmax) lmax = v;
  assert.equal(max, 3);
  assert.ok(lmax <= 7);
  assert.equal(densityAt(mask, -5000, 0), 0); // outside
});

test('known lawns have grass: Montbenon esplanade, Olympic park', () => {
  for (const [x, z, name] of [[-580, -645, 'Montbenon'], [-26, 700, 'Olympic park']]) {
    let n = 0;
    for (let dz = -6; dz <= 6; dz += 2) for (let dx = -6; dx <= 6; dx += 2) if (densityAt(mask, x + dx, z + dz) > 0) n++;
    assert.ok(n >= 20, `${name}: ${n}/49 cells`);
  }
  assert.ok(lengthAt(mask, -580, -645) < 0.15, 'Montbenon is a mown lawn');
});

test('never on roads, buildings or the lake', () => {
  const roads = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url), 'utf8')).ways;
  let bad = 0, n = 0;
  for (const w of roads) {
    if (w.tunnel || w.indoor || w.bridge) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      for (const t of [0.25, 0.5, 0.75]) {
        const x = p[i] + (p[i + 2] - p[i]) * t, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t;
        n++;
        if (densityAt(mask, x, z) > 0) bad++;
      }
    }
  }
  assert.ok(bad / n < 0.002, `${bad} of ${n} road samples have grass`);
  // lake off Ouchy, the cathedral nave, Place de la Riponne
  assert.equal(densityAt(mask, -450, 1100), 0);
  assert.equal(densityAt(mask, 61, -911), 0);
});

test('distance thinning: full near, FAR_FRACTION at the ring edge, none at FAR_R', () => {
  assert.equal(keepAt(0), 1);
  assert.ok(Math.abs(keepAt(NEAR_R) - FAR_FRACTION) < 1e-9);
  assert.equal(keepAt(FAR_R), 0);
  let prev = 1;
  for (let d = 0; d <= FAR_R; d += 0.5) { const k = keepAt(d); assert.ok(k <= prev + 1e-12); prev = k; }
});

test('blade layout: every prefix is evenly spread over the tile', () => {
  const n = 1600, L = bladeLayout(n, TILE, 7);
  for (const count of [Math.round(n * FAR_FRACTION), n]) {
    const cells = new Array(16).fill(0);
    for (let b = 0; b < count; b++) {
      const x = L[b * 4], z = L[b * 4 + 1];
      assert.ok(x >= 0 && x < TILE && z >= 0 && z < TILE);
      cells[Math.floor(x / TILE * 4) * 4 + Math.floor(z / TILE * 4)]++;
    }
    const mean = count / 16;
    for (const c of cells) assert.ok(Math.abs(c - mean) < mean * 0.25, `${c} vs ${mean}`);
  }
});

test('tile selection: only grassy tiles, rings by distance, nothing from the air', () => {
  const index = createTileIndex(mask, TILE);
  const near = new Float32Array(800), far = new Float32Array(8000);
  const flat = () => 372;
  const cam = { x: -580, y: 374, z: -645 };
  const r = selectTiles(index, cam, 372, flat, null, near, far, 200, 2000);
  assert.ok(r.nNear > 10 && r.nFar > 50, JSON.stringify(r));
  for (let k = 0; k < r.nNear; k++) {
    const x = near[k * 4] + TILE / 2, z = near[k * 4 + 1] + TILE / 2;
    assert.ok(Math.hypot(x - cam.x, z - cam.z) < NEAR_R + TILE, 'near tile within NEAR_R');
    assert.ok(index.tileMax(Math.floor((near[k * 4] - mask.x0) / TILE), Math.floor((near[k * 4 + 1] - mask.z0) / TILE)));
  }
  const air = selectTiles(index, { ...cam, y: 372 + MAX_CAM_AGL + 1 }, 372, flat, null, near, far, 200, 2000);
  assert.deepEqual(air, { nNear: 0, nFar: 0 });
});

test('hedges decode to plausible segments', () => {
  const h = parseHedges(zlib.gunzipSync(fs.readFileSync(new URL(meta.hedges, DIR))));
  assert.equal(h.length, meta.hedgeCount);
  for (const s of h.slice(0, 500)) {
    const len = Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
    assert.ok(len > 0.3 && len < 8, `length ${len}`);
    assert.ok(s.height >= 0.7 && s.height <= 2.7);
    assert.ok(s.width >= 0.5 && s.width <= 1.7);
  }
});

test('paved squares have no grass; the lawns cut out of them do', () => {
  const buf = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/roads/areas.bin.gz', import.meta.url)));
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const dv = new DataView(ab);
  const groups = dv.getInt32(0, true);
  let off = 4 + groups * 12, n = 0, bad = 0;
  for (let g = 0; g < groups; g++) {
    const nv = dv.getInt32(8 + g * 12, true), nt = dv.getInt32(12 + g * 12, true);
    const xz = new Int16Array(ab.slice(off, off + nv * 4));
    off += nv * 4; if (off % 4) off += 4 - (off % 4);
    const idx = new Uint32Array(ab.slice(off, off + nt * 12));
    off += nt * 12;
    for (let t = 0; t < nt; t++) {
      let x = 0, z = 0;
      for (let k = 0; k < 3; k++) { x += xz[idx[t * 3 + k] * 2] / 60; z += xz[idx[t * 3 + k] * 2 + 1] / 60; }
      n++;
      if (densityAt(mask, x, z) > 0.5) bad++;
    }
  }
  assert.ok(n > 1000 && bad / n < 0.01, `${bad} of ${n} paved triangles have grass`);
  const lawnsFile = new URL('../data-raw/roads-real/lawns.json', import.meta.url);
  if (!fs.existsSync(lawnsFile)) return; // raw cache is gitignored
  let cells = 0, green = 0;
  for (const r of JSON.parse(fs.readFileSync(lawnsFile, 'utf8')).lawns) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    for (let z = Math.floor(z0) + 0.5; z < z1; z++) for (let x = Math.floor(x0) + 0.5; x < x1; x++) {
      let inside = false;
      for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        if ((r[i + 1] > z) !== (r[j + 1] > z) && x < r[i] + (z - r[i + 1]) * (r[j] - r[i]) / (r[j + 1] - r[i + 1])) inside = !inside;
      }
      if (!inside) continue;
      cells++;
      if (densityAt(mask, x, z) > 0.5) green++;
    }
  }
  assert.ok(green / cells > 0.75, `${green}/${cells} road-cut lawn cells have grass`);
});

test('hedges are not the low skirts of tree crowns', async () => {
  const { parseTrees, CROWN_BASE, LIFT = [0] } = await import('../src/world/trees/format.js');
  const tb = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/trees/trees.bin.gz', import.meta.url)));
  const trees = parseTrees(tb.buffer.slice(tb.byteOffset, tb.byteOffset + tb.byteLength));
  const grid = new Map();
  trees.forEach((t) => {
    const key = `${Math.floor(t.x / 20)},${Math.floor(t.z / 20)}`;
    (grid.get(key) ?? grid.set(key, []).get(key)).push(t);
  });
  const h = parseHedges(zlib.gunzipSync(fs.readFileSync(new URL(meta.hedges, DIR))));
  let skirts = 0;
  for (const s of h) {
    const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2;
    const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = Math.max(dx * dx + dz * dz, 1e-6);
    let hit = false;
    for (let j = -1; j <= 1 && !hit; j++) for (let i = -1; i <= 1 && !hit; i++) {
      for (const t of grid.get(`${Math.floor(mx / 20) + i},${Math.floor(mz / 20) + j}`) ?? []) {
        const u = Math.min(1, Math.max(0, ((t.x - s.x0) * dx + (t.z - s.z0) * dz) / l2));
        const d = Math.hypot(t.x - s.x0 - u * dx, t.z - s.z0 - u * dz);
        // crownR = radius × 1.1 (trees/colliders.js); crown bottom at hedge height = a skirt, not a hedge
        if (d < t.radius * 1.1 + s.width / 2 - 0.4 && t.height * Math.max(CROWN_BASE[t.type], LIFT[t.lift ?? 0] ?? 0) < s.height + 1.1) { hit = true; break; }
      }
    }
    if (hit) skirts++;
  }
  assert.ok(skirts / h.length < 0.01, `${skirts} of ${h.length} hedges sit in a low tree crown`);
});

test('hedge leaf cards are small (street-scale leaves) and cover the whole hedge', async () => {
  const { cardLayout } = await import('../src/world/grass/format.js');
  const prof = [[-0.5, 0], [-0.5, 1], [0.5, 1], [0.5, 0]], pn = [[-1, 0], [-0.7, 0.7], [0.7, 0.7], [1, 0]];
  const L = cardLayout(560, prof, pn, 7, [0.3, 0.5]);
  const xs = new Set();
  for (let k = 0; k < 560; k++) {
    const size = L[k * 11 + 6];
    assert.ok(size >= 0.3 && size <= 0.5, `card ${size} m`);
    xs.add(Math.min(19, Math.floor(L[k * 11] * 20)));
  }
  assert.equal(xs.size, 20, 'every 5 % of the length has cards');
});

const ROADS = JSON.parse(fs.readFileSync(new URL('../public/data/roads/roads.json', import.meta.url), 'utf8')).ways
  .filter((w) => !w.tunnel && !w.indoor && !w.area && w.pts.length >= 4);

test('no grass on carriageways, crossings or bridge decks (visual QA stfrancois-05)', () => {
  let n = 0, bad = 0;
  for (const w of ROADS) {
    if (['footway', 'path', 'track', 'steps', 'cycleway', 'bridleway'].includes(w.kind)) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      for (let t = 0; t < L; t += 2) {
        const x = p[i] + (p[i + 2] - p[i]) * t / L, z = p[i + 1] + (p[i + 3] - p[i + 1]) * t / L;
        if (Math.abs(x) > 1240 || Math.abs(z) > 1490) continue;
        n++;
        if (densityAt(mask, x, z) > 0.3) bad++;
      }
    }
  }
  assert.ok(bad / n < 0.002, `${bad} of ${n} carriageway samples have grass`);
  // the zebra crossing at the east end of the Grand-Pont (traced as a 'lawn' by the roads data)
  for (const [x, z] of [[-142, -620], [-140, -618], [-144, -622]]) assert.ok(densityAt(mask, x, z) < 0.2, `grass at ${x},${z}`);
});

test('hedges stand clear of carriageways (visual QA gare-13)', () => {
  const h = parseHedges(zlib.gunzipSync(fs.readFileSync(new URL(meta.hedges, DIR))));
  const grid = new Map();
  ROADS.forEach((w, k) => {
    const p = w.pts;
    for (let i = 0; i < p.length; i += 2) {
      const key = `${Math.floor(p[i] / 30)},${Math.floor(p[i + 1] / 30)}`;
      const l = grid.get(key) ?? grid.set(key, new Set()).get(key);
      l.add(k);
    }
  });
  const segD = (px, pz, ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / Math.max(dx * dx + dz * dz, 1e-9)));
    return Math.hypot(px - ax - t * dx, pz - az - t * dz);
  };
  let bad = 0;
  for (const s of h) {
    const near = new Set();
    for (const [x, z] of [[s.x0, s.z0], [s.x1, s.z1]]) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++)
      for (const k of grid.get(`${Math.floor(x / 30) + i},${Math.floor(z / 30) + j}`) ?? []) near.add(k);
    let hit = false;
    for (const k of near) {
      const w = ROADS[k], p = w.pts;
      for (let i = 0; i + 3 < p.length && !hit; i += 2) {
        for (const [x, z] of [[s.x0, s.z0], [(s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2], [s.x1, s.z1]]) {
          if (segD(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]) < w.width / 2 + s.width / 2) { hit = true; break; }
        }
      }
      if (hit) break;
    }
    if (hit) bad++;
  }
  assert.ok(bad / h.length < 0.005, `${bad} of ${h.length} hedges overlap a way`);
});

test('hedges stand clear of rail, metro and tram tracks (visual QA flon-w12-04)', async () => {
  const { decodeRail } = await import('../src/world/rail/format.js');
  const rail = decodeRail(JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/rail/rail.json.gz', import.meta.url)))));
  const metro = JSON.parse(fs.readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8'));
  const segs = [];   // [ax, az, bx, bz]
  for (const t of rail.tracks) for (let i = 0; i + 5 < t.P.length; i += 3) segs.push([t.P[i], t.P[i + 1], t.P[i + 3], t.P[i + 4]]);
  for (const l of metro.lines) for (const t of l.tracks) for (let i = 0; i + 1 < t.flags.length; i++) {
    if ((t.flags[i] & 1) && (t.flags[i + 1] & 1) && !(t.flags[i] & 2)) segs.push([t.pts[3 * i], t.pts[3 * i + 1], t.pts[3 * i + 3], t.pts[3 * i + 4]]);
  }
  const grid = new Map();
  segs.forEach((s, k) => {
    const n = Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / 15);
    const keys = new Set();
    for (let q = 0; q <= n; q++) keys.add(`${Math.floor((s[0] + (s[2] - s[0]) * q / n) / 30)},${Math.floor((s[1] + (s[3] - s[1]) * q / n) / 30)}`);
    for (const key of keys) (grid.get(key) ?? grid.set(key, []).get(key)).push(k);
  });
  const h = parseHedges(zlib.gunzipSync(fs.readFileSync(new URL(meta.hedges, DIR))));
  let bad = 0;
  for (const s of h) {
    const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2;
    let hit = false;
    for (let j = -1; j <= 1 && !hit; j++) for (let i = -1; i <= 1 && !hit; i++) {
      for (const k of grid.get(`${Math.floor(mx / 30) + i},${Math.floor(mz / 30) + j}`) ?? []) {
        const [ax, az, bx, bz] = segs[k], dx = bx - ax, dz = bz - az;
        const u = Math.min(1, Math.max(0, ((mx - ax) * dx + (mz - az) * dz) / Math.max(dx * dx + dz * dz, 1e-9)));
        if (Math.hypot(mx - ax - u * dx, mz - az - u * dz) < 1.6 + s.width / 2) { hit = true; break; }
      }
    }
    if (hit) bad++;
  }
  assert.ok(bad === 0, `${bad} hedges on a track`);
});
