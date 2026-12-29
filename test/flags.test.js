// Real aerodynamic Verlet cloth flag simulation tests across every flag-bearing layer in Lausanne.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import {
  WIND_DIR, FLAG_MODE, FLAG_TILES, FlagCloth, clusterSpecs,
} from '../src/world/flags/sim.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { placements, propFlagSpecs } from '../src/world/props/index.js';
import { olympicFlags } from '../src/world/shore/olympic.js';
import { tribunalFlags } from '../src/world/hero-palud/tribunal.js';
import { palaceFlags } from '../src/world/hero-palud/palace.js';
import { savoyFlags } from '../src/world/hero-palud/savoy-roof.js';
import { svFrame } from '../src/world/hero-palud/savoy.js';
import { beaurivageFlags } from '../src/world/hero-ouchy/beaurivage.js';

const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const getV = (arr, vi) => [arr[vi * 3], arr[vi * 3 + 1], arr[vi * 3 + 2]];

test('all city flag specs build finite Verlet cloth geometry and warm cleanly', async () => {
  const hf = await Heightfield.load();
  const propsData = parseProps(await assets.loadJSON(PROPS_FILE));
  const propFlags = propFlagSpecs(placements(propsData, (x, z) => hf.getHeight(x, z)));
  assert.ok(propFlags.length >= 35, `expected ≥ 35 prop flags (Ouchy banners + cubes + Olympic masts), got ${propFlags.length}`);

  const all = [
    ...propFlags,
    ...olympicFlags(),
    ...tribunalFlags(),
    ...palaceFlags(),
    ...savoyFlags(svFrame()),
    ...beaurivageFlags(),
  ];
  assert.equal(olympicFlags().length, 4);
  assert.equal(tribunalFlags().length, 1);
  assert.equal(palaceFlags().length, 4);
  assert.equal(savoyFlags(svFrame()).length, 1);
  assert.equal(beaurivageFlags().length, 2);

  for (const s of all) {
    assert.ok(FLAG_TILES[s.pattern], `unknown pattern ${s.pattern}`);
    assert.ok(s.width > 0.5 && s.width <= 4 && s.height > 0.5 && s.height <= 6, `${s.pattern} size ${s.width}x${s.height}`);
    assert.ok(s.anchor.every(Number.isFinite));
  }

  const sim = new FlagCloth(all);
  sim.warm(1.5);
  assert.ok(sim.triangleCount > 10000 && sim.triangleCount < 45000, `triangles ${sim.triangleCount}`);
  for (const key of ['pos', 'nrm', 'foldAO', 'clothUV', 'clothM', 'flagInfo']) {
    assert.ok(sim[key].every(Number.isFinite), `${key} finite`);
  }
  for (const i of sim.index) assert.ok(i < sim.vertexCount);
});

test('Verlet cloth physics: strict attachment, pole clearance, real 3D folds, inextensibility and lively motion', () => {
  const specs = [
    tribunalFlags()[0],                                       // MODE 0: HOIST (3.2 × 3.2 m Swiss flag)
    { anchor: [-600, 383.4, 835], fly: [1, 0, 0], down: [0, -1, 0], width: 0.84, height: 5.2, mastGap: 0.08, poleRadius: 0.052, pattern: 'bannerRed', mode: FLAG_MODE.BANNER },
    palaceFlags()[0],                                         // MODE 2: SLANT (Lausanne Palace)
  ];

  for (const s of specs) {
    const sim = new FlagCloth([s]);
    const fl = sim.flags[0];
    const row = fl.nu + 1;
    // Snapshot initial pinned positions
    const initPins = Array.from(fl.pinIdx, (vi) => getV(sim.pos, vi));

    sim.warm(2.2);

    // Track free edge over 2.0 seconds of 60 Hz simulation
    const probeVi = s.mode === FLAG_MODE.BANNER
      ? fl.baseV + fl.nv * row + fl.nu          // bottom-outer corner of banner
      : fl.baseV + Math.round(fl.nv / 2) * row + fl.nu; // mid-fly trailing edge
    const trail = [];

    for (let f = 0; f < 120; f++) {
      sim.step(1 / 60);
      if (f % 4 === 0) trail.push(getV(sim.pos, probeVi));

      // 1. Attachment & pole-clearance invariants every frame
      if (s.mode === FLAG_MODE.HOIST) {
        const topG = getV(sim.pos, fl.baseV);
        const botG = getV(sim.pos, fl.baseV + fl.nv * row);
        assert.ok(Math.abs(topG[1] - fl.ay) < 1e-4, 'HOIST top grommet height');
        assert.ok(Math.abs(botG[1] - (fl.ay - fl.H)) < 1e-4, 'HOIST bottom grommet height');
        assert.ok(Math.abs(Math.hypot(topG[0] - fl.ax, topG[2] - fl.az) - fl.poleRadius) < 1e-4, 'HOIST top swivel radius');
        assert.ok(Math.abs(Math.hypot(botG[0] - fl.ax, botG[2] - fl.az) - fl.poleRadius) < 1e-4, 'HOIST bottom swivel radius');
        // No free vertex enters mast cylinder
        for (let vi = fl.baseV; vi < fl.baseV + fl.vCount; vi++) {
          const p = getV(sim.pos, vi);
          const r = Math.hypot(p[0] - fl.ax, p[2] - fl.az);
          assert.ok(r >= fl.poleRadius - 1e-3, `HOIST pole clipping r=${r}`);
        }
      } else if (s.mode === FLAG_MODE.BANNER) {
        for (let k = 0; k < fl.pinIdx.length; k++) {
          assert.ok(dist3(getV(sim.pos, fl.pinIdx[k]), initPins[k]) < 1e-4, 'BANNER crossbar pinned');
        }
        for (let vi = fl.baseV + row; vi < fl.baseV + fl.vCount; vi++) {
          const p = getV(sim.pos, vi);
          const r = Math.hypot(p[0] - fl.mastX, p[2] - fl.mastZ);
          assert.ok(r >= fl.poleRadius - 1e-3, `BANNER mast clipping r=${r}`);
        }
      } else {
        for (let k = 0; k < fl.pinIdx.length; k++) {
          assert.ok(dist3(getV(sim.pos, fl.pinIdx[k]), initPins[k]) < 1e-4, 'SLANT pole hoist pinned');
        }
      }
    }

    // 2. Lively real excursion over 2 s (not frozen or barely trembling)
    let maxSpan = 0;
    for (let i = 0; i < trail.length; i++) {
      for (let j = i + 1; j < trail.length; j++) maxSpan = Math.max(maxSpan, dist3(trail[i], trail[j]));
    }
    assert.ok(maxSpan > 0.25, `mode ${s.mode}: expected lively excursion > 0.25 m, got ${maxSpan.toFixed(3)} m`);

    // 3. Real 3D folds: normals vary significantly across the cloth surface (NOT a flat board!)
    let minDot = 1;
    const n0 = getV(sim.nrm, fl.baseV + Math.floor(fl.nv / 2) * row + Math.floor(fl.nu / 2));
    for (let vi = fl.baseV; vi < fl.baseV + fl.vCount; vi++) {
      const nv = getV(sim.nrm, vi);
      const len = Math.hypot(nv[0], nv[1], nv[2]);
      assert.ok(Math.abs(len - 1) < 1e-3, 'unit normal');
      const d = n0[0] * nv[0] + n0[1] * nv[1] + n0[2] * nv[2];
      if (d < minDot) minDot = d;
    }
    assert.ok(minDot < 0.85, `mode ${s.mode}: cloth too flat (min normal dot = ${minDot.toFixed(3)})`);

    // 4. Inextensible fabric: mean structural edge stretch stays tight (< 6%)
    let relErrSum = 0, edgeCount = 0;
    const dxRest = fl.W / fl.nu, dyRest = fl.H / fl.nv;
    for (let j = 0; j <= fl.nv; j++) {
      for (let i = 0; i < fl.nu; i++) {
        const a = fl.baseV + j * row + i;
        relErrSum += Math.abs(dist3(getV(sim.pos, a), getV(sim.pos, a + 1)) - dxRest) / dxRest;
        edgeCount++;
      }
    }
    for (let j = 0; j < fl.nv; j++) {
      for (let i = 0; i <= fl.nu; i++) {
        const a = fl.baseV + j * row + i;
        relErrSum += Math.abs(dist3(getV(sim.pos, a), getV(sim.pos, a + row)) - dyRest) / dyRest;
        edgeCount++;
      }
    }
    const meanErr = relErrSum / edgeCount;
    assert.ok(meanErr < 0.06, `mode ${s.mode}: cloth stretched too much (mean err ${(meanErr * 100).toFixed(2)}%)`);
  }
});

test('prevailing wind matches Lausanne lake breeze, spatial clusters are tight, and Verlet step stays fast', async () => {
  assert.ok(Math.abs(Math.hypot(...WIND_DIR) - 1) < 1e-6);
  assert.ok(WIND_DIR[0] > 0.7 && WIND_DIR[1] < -0.5, 'south-west breeze blowing north-east');

  const hf = await Heightfield.load();
  const propsData = parseProps(await assets.loadJSON(PROPS_FILE));
  const propFlags = propFlagSpecs(placements(propsData, (x, z) => hf.getHeight(x, z)));
  const clusters = clusterSpecs(propFlags, 90);
  assert.ok(clusters.length >= 3 && clusters.length <= 6, `clusters ${clusters.length}`);
  assert.equal(clusters.reduce((n, c) => n + c.specs.length, 0), propFlags.length);

  // Benchmark worst-case cluster (25 Drapeaux d'Ouchy banners): incremental warm-up + 60 Hz + mid-range 30 Hz
  const biggest = clusters.reduce((a, b) => (b.specs.length > a.specs.length ? b : a));
  const sim = new FlagCloth(biggest.specs);
  let maxWarmSlice = 0, warmFrames = 0;
  while (!sim.warmed) {
    const tw = performance.now();
    sim.warmBudget(1.8);
    maxWarmSlice = Math.max(maxWarmSlice, performance.now() - tw);
    warmFrames++;
    assert.ok(warmFrames < 100, 'warmBudget converges');
  }
  assert.ok(sim.pos.every(Number.isFinite) && sim.nrm.every(Number.isFinite), 'warmBudget finite');

  // Interleave close (60 Hz) and mid (30 Hz, 1 substep, 4 iters) so parallel test CPU load doesn't skew one loop
  let closeTotal = 0, midTotal = 0;
  const ROUNDS = 6, CHUNK = 10;
  for (let r = 0; r < ROUNDS; r++) {
    const t0 = performance.now();
    for (let f = 0; f < CHUNK; f++) sim.step(1 / 60);
    closeTotal += performance.now() - t0;
    const t1 = performance.now();
    for (let f = 0; f < CHUNK / 2; f++) sim.step(1 / 30, null, true, 1, 4);
    midTotal += performance.now() - t1;
  }
  const fullMs = closeTotal / (ROUNDS * CHUNK);
  const midMs = midTotal / (ROUNDS * CHUNK); // amortized per 60 Hz frame
  assert.ok(sim.pos.every(Number.isFinite) && sim.nrm.every(Number.isFinite), 'mid-range 30 Hz finite');

  console.log(`[flags bench] 25 banners (${sim.vertexCount} verts): warmBudget max=${maxWarmSlice.toFixed(2)}ms (${warmFrames}f), close=${fullMs.toFixed(2)}ms/f, mid=${midMs.toFixed(2)}ms/f`);
  assert.ok(fullMs < 10.0, `close-range simulation too slow: ${fullMs.toFixed(2)} ms/frame`);
  assert.ok(midMs < fullMs * 0.85, `mid-range 30 Hz should be faster than close-range 60 Hz (got ${midMs.toFixed(2)} vs ${fullMs.toFixed(2)})`);
});
