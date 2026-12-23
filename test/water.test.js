// Water mask: real shoreline of the open lake; inland hollows at/below lake level stay dry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBinary, loadJSON } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { loadWaterMask } from '../src/world/water/mask.js';
import { CONFIG } from '../src/core/config.js';

const assets = { loadBinary, loadJSON };
const mask = await loadWaterMask(assets);
const hf = await Heightfield.load();

/** Cells ≤ lakeLevel + 0.05 that are NOT 4-connected to the open lake (south grid edge). */
function findHollows() {
  const { cols, rows, data } = hf;
  const low = new Uint8Array(cols * rows);
  for (let k = 0; k < low.length; k++) low[k] = data[k] <= hf.lakeLevel + 0.05 ? 1 : 0;
  const seen = new Uint8Array(cols * rows);
  const stack = [];
  for (let i = 0; i < cols; i++) { const k = (rows - 1) * cols + i; if (low[k]) { seen[k] = 1; stack.push(k); } }
  while (stack.length) {
    const k = stack.pop(); const i = k % cols, j = (k - i) / cols;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = j + dj;
      if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
      const n = b * cols + a;
      if (low[n] && !seen[n]) { seen[n] = 1; stack.push(n); }
    }
  }
  const out = [];
  for (let k = 0; k < low.length; k++) if (low[k] && !seen[k]) out.push({ x: hf.x0 + (k % cols) * hf.res, z: hf.z0 + Math.floor(k / cols) * hf.res });
  return out;
}

test('mask loads and matches the terrain grid', () => {
  assert.equal(mask.meta.lakeLevel.toFixed(2), CONFIG.lakeLevel.toFixed(2));
  assert.ok(mask.cols > 100 && mask.rows > 100);
  assert.equal(mask.data.length, mask.cols * mask.rows);
});

test('open lake is water, the city is not', () => {
  assert.ok(mask.isWater(0, 1400), 'open lake (0, 1400)');
  assert.ok(mask.isWater(0, 5000), 'far out in the lake (outside the grid, south)');
  assert.ok(mask.signedDistance(0, 1400) > 50);
  assert.ok(!mask.isWater(CONFIG.places.cathedral?.x ?? 61, CONFIG.places.cathedral?.z ?? -911), 'cathedral');
  assert.ok(!mask.isWater(0, 0), 'city centre');
});

test('inland hollows at/below lake level are not water', () => {
  const hollows = findHollows();
  assert.ok(hollows.length > 0, 'expected at least one inland hollow (Ouchy)');
  const ouchy = hollows.filter((p) => Math.hypot(p.x + 505, p.z - 818) < 40);
  assert.ok(ouchy.length > 20, 'the Ouchy hollow near the château');
  for (const p of hollows) assert.ok(!mask.isWater(p.x, p.z), `hollow cell (${p.x}, ${p.z}) must stay dry`);
});

test('every open-lake cell is water', () => {
  const hollow = new Set(findHollows().map((p) => `${p.x},${p.z}`));
  let bad = 0, n = 0;
  for (let j = 0; j < hf.rows; j += 3) for (let i = 0; i < hf.cols; i += 3) {
    const x = hf.x0 + i * hf.res, z = hf.z0 + j * hf.res;
    if (hf.heightAt(i, j) > hf.lakeLevel + 0.05) continue;
    if (hollow.has(`${x},${z}`)) continue; // checked above
    n++; if (!mask.isWater(x, z)) bad++;
  }
  assert.ok(n > 30000);
  assert.equal(bad, 0);
});

test('beyond the core: horizon-ring lake, continuous with the core shoreline', () => {
  assert.ok(mask.ring, 'ring mask loaded');
  assert.ok(mask.isWater(0, 4000), 'ring lake south of Ouchy');
  assert.ok(mask.isWater(-2000, 1500) && mask.isWater(2000, 1500), 'lake beside the core (Vidy / Pully)');
  assert.ok(!mask.isWater(-3000, -2000) && !mask.isWater(3000, -2000), 'land north of the lake in the ring');
  assert.ok(mask.isWater(0, 20000), 'beyond the ring: open water (far land covers it)');
  // the shoreline does not jump where the core grid meets the ring
  for (const [xa, xb] of [[-1245, -1255], [1245, 1255]]) {
    const shore = (x) => { let z = -1400; while (!mask.isWater(x, z)) z += 1; return z; };
    assert.ok(Math.abs(shore(xa) - shore(xb)) < 40, `shore continuity at x=${xa}/${xb}: ${shore(xa)} vs ${shore(xb)}`);
  }
});

test('quay walls: urban shore (Ouchy quays) is walled, tops sane', async () => {
  const q = mask.meta.quays;
  assert.ok(q && q.count > 500, 'quay segments');
  const rec = new Int16Array(await loadBinary(`water/${q.file}`));
  assert.equal(rec.length, q.count * 5);
  const near = (x, z, r) => {
    let n = 0;
    for (let k = 0; k < rec.length; k += 5) {
      const mx = (rec[k] + rec[k + 2]) * 0.025, mz = (rec[k + 1] + rec[k + 3]) * 0.025;
      if (Math.hypot(mx - x, mz - z) < r) n++;
    }
    return n;
  };
  assert.ok(near(-300, 822, 20) > 5, 'Quai d\'Ouchy');
  assert.ok(near(-440, 838, 20) > 5, 'Vieux-Port');
  for (let k = 0; k < rec.length; k += 5) {
    const top = rec[k + 4] / 100;
    assert.ok(top >= 0.4 && top <= 6, `wall top ${top}`);
  }
});

test('wind fetch: harbour basins are sheltered, the open lake is not (Wave 6 calm harbours)', async () => {
  const f = mask.meta.fetch;
  assert.ok(f, 'meta.fetch');
  const data = new Uint8Array(await loadBinary(`water/${f.file}`));
  assert.equal(data.length, f.cols * f.rows);
  const at = (x, z) => data[Math.round((z - f.z0) / f.res) * f.cols + Math.round((x - f.x0) / f.res)] * f.unit;
  assert.ok(at(0, 1400) > 900, `open lake fetch ${at(0, 1400)}`);
  // Ouchy marina (behind the jetties west of the Château)
  assert.ok(at(-840, 820) > 0 && at(-840, 820) < 250, `marina fetch ${at(-840, 820)}`);
  // land is 0
  assert.equal(at(0, 0), 0);
});

test('reflection stand-in parses (CMR1: terrain grid + building blocks)', async () => {
  const THREE = await import('three');
  const { buildProxyGeometry } = await import('../src/world/water/reflection.js');
  const g = buildProxyGeometry(THREE, await loadBinary('water/reflect.bin.gz'), CONFIG.lakeLevel);
  const pos = g.getAttribute('position');
  assert.ok(pos.count > 100000, `vertices ${pos.count}`);
  assert.ok(g.index.count % 3 === 0 && g.index.count > pos.count);
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.y >= CONFIG.lakeLevel, 'nothing below the lake');
});

test('quays: isolated fragments shorter than 14 m are dropped, chains kept', async () => {
  const { dropFragments } = await import('../src/world/water/quays.js');
  // a 20 m chain (10 × 2 m) and a separate 4 m fragment, 0.05 m units
  const segs = [];
  for (let i = 0; i < 10; i++) segs.push(i * 40, 0, (i + 1) * 40, 0, 100);
  segs.push(1000, 1000, 1040, 1000, 100, 1040, 1000, 1080, 1000, 100);
  const { rec, n } = dropFragments(new Int16Array(segs));
  assert.equal(n, 10);
  assert.equal(rec[0], 0);
});
