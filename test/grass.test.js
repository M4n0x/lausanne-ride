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
