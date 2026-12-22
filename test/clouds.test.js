import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLOUDS, REGION, REGION_TEX, MIN_BASE, MAX_TOP, GRAD_SCALE,
  regionWeight, baseAltitude, alpsWeight, juraWeight, makeRng,
  buildCumulusField, cirrusFieldBuilder, noise3DBuilder, packField, sampleField, cumulusThickness,
  buildRegionTexture, hazeOpticalDepth, slabDirections, slabDistance,
  shadowWindow, worldToUv, fillShadow, acesFilmic, linearToSrgb, srgbToLinear, displayToHDR, regionGLSL,
} from '../src/world/clouds/field.js';

const SMALL = 128; // small fields keep the tests fast
const field = (() => packField(buildCumulusField(SMALL, CLOUDS.tile, CLOUDS.seed, CLOUDS.cloudsPerKm2), null))();

test('rng: deterministic, uniform-ish in [0,1)', () => {
  const a = makeRng(7), b = makeRng(7);
  let sum = 0;
  for (let i = 0; i < 5000; i++) {
    const v = a();
    assert.equal(v, b());
    assert.ok(v >= 0 && v < 1);
    sum += v;
  }
  assert.ok(Math.abs(sum / 5000 - 0.5) < 0.03);
});

test('region: more convection over the Alps (south shore) and the Jura than overhead and over the lake', () => {
  const overhead = regionWeight(0, 0);
  const lake = regionWeight(2000, 7000);
  const alps = regionWeight(8000, 26000); // Chablais, across the lake
  const jura = regionWeight(-25000, -15000); // Jura foot, NW
  assert.ok(alps > overhead + 0.25, `alps ${alps} vs overhead ${overhead}`);
  assert.ok(jura > overhead + 0.2, `jura ${jura}`);
  assert.ok(lake < overhead, 'lake breeze: fewer clouds over the water');
  for (const [x, z] of [[0, 0], [1e6, 1e6], [-1e6, 3e4]]) {
    const w = regionWeight(x, z);
    assert.ok(w >= 0.05 && w <= REGION.max);
  }
  assert.ok(alpsWeight(8000, 26000) > 0.9 && alpsWeight(0, 0) === 0);
  assert.ok(juraWeight(-26000, -15000) > 0.8 && juraWeight(10000, 20000) < 0.01);
});

test('cloud base: flat over the plateau, higher over the Alps; slab bounds enclose every cloud', () => {
  assert.ok(Math.abs(baseAltitude(0, 0) - REGION.base) < 1);
  assert.ok(baseAltitude(8000, 26000) > REGION.base + 600);
  assert.equal(MIN_BASE, REGION.base);
  assert.ok(MAX_TOP >= REGION.base + REGION.baseAlps + REGION.baseJura + REGION.max * CLOUDS.maxH);
  assert.ok(CLOUDS.cirrusY > MAX_TOP, 'cirrus above the cumulus slab');
});

test('cumulus field: tileable, in [0,1], sparse but not empty', () => {
  const f = buildCumulusField(SMALL);
  let covered = 0;
  for (const v of f) {
    assert.ok(v >= 0 && v <= 1);
    if (v > 0) covered++;
  }
  const frac = covered / f.length;
  assert.ok(frac > 0.03 && frac < 0.6, `coverage ${frac}`);
  // wrap: sampling one tile apart gives the same value
  for (const [u, v] of [[0.1, 0.2], [0.999, 0.5], [0.37, 0.001]]) {
    assert.ok(Math.abs(sampleField(field, SMALL, u, v) - sampleField(field, SMALL, u + 1, v - 1)) < 1e-9);
  }
  // seams: neighbours across the tile edge are as similar as neighbours inside
  let seam = 0, inner = 0;
  for (let j = 0; j < SMALL; j++) {
    seam += Math.abs(f[j * SMALL] - f[j * SMALL + SMALL - 1]);
    inner += Math.abs(f[j * SMALL + 10] - f[j * SMALL + 11]);
  }
  assert.ok(seam < inner * 3 + 1, `seam ${seam} vs inner ${inner}`);
});

test('thickness: more and taller clouds over the Alps than overhead', () => {
  const stat = (x0, z0) => {
    let n = 0, max = 0;
    for (let x = x0 - 8000; x < x0 + 8000; x += 250) {
      for (let z = z0 - 4000; z < z0 + 4000; z += 250) {
        const t = cumulusThickness(field, SMALL, x, z);
        if (t > 0) n++;
        max = Math.max(max, t);
      }
    }
    return { n, max };
  };
  const over = stat(0, 0), alps = stat(8000, 26000);
  assert.ok(alps.n > over.n * 2, `alps ${alps.n} vs overhead ${over.n}`);
  assert.ok(alps.max > over.max, 'towers over the mountains');
  assert.ok(over.max <= REGION.floor * CLOUDS.maxH + 1, 'overhead clouds stay small');
  // drift moves the field with the wind
  const d = [1234, -567];
  assert.ok(Math.abs(cumulusThickness(field, SMALL, 8000 + d[0], 26000 + d[1], d) - cumulusThickness(field, SMALL, 8000, 26000)) < 400);
});

test('packed gradient channel ≈ |∇T|', () => {
  const N = 64;
  const T = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) T[j * N + i] = 0.5 + 0.4 * Math.sin((2 * Math.PI * i) / N);
  const p = packField(T, null, 64000); // 1000 m texels
  const px = 1000, i = 0; // slope max at i = 0: 0.4 · 2π / (N·px)
  const g = p[(5 * N + i) * 4 + 2] / 255 / GRAD_SCALE;
  const expect = (0.4 * 2 * Math.PI) / (N * px) * Math.cos(0) * (Math.sin((2 * Math.PI) / N) / ((2 * Math.PI) / N));
  assert.ok(Math.abs(g - expect) / expect < 0.1, `${g} vs ${expect}`);
});

test('cirrus and 3D noise builders: deterministic, in range, tileable noise', () => {
  const c = cirrusFieldBuilder(64);
  for (let j = 0; j < 64; j++) c.row(j);
  assert.ok(c.out.every((v) => v >= 0 && v <= 1));
  assert.ok(c.out.some((v) => v > 0.2), 'some streaks');
  const n = noise3DBuilder(16);
  for (let k = 0; k < 16; k++) n.slice(k);
  const n2 = noise3DBuilder(16);
  for (let k = 0; k < 16; k++) n2.slice(k);
  assert.deepEqual(n.out, n2.out);
  let lo = 255, hi = 0;
  for (const v of n.out) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  assert.ok(hi - lo > 150, 'contrast');
  // wrap in x: voxel 0 and 15 are neighbours
  let seam = 0, inner = 0;
  for (let r = 0; r < 256; r++) { seam += Math.abs(n.out[r * 16] - n.out[r * 16 + 15]); inner += Math.abs(n.out[r * 16 + 7] - n.out[r * 16 + 8]); }
  assert.ok(seam < inner * 2.5 + 255, `seam ${seam} vs inner ${inner}`);
});

test('region texture matches the analytic functions', () => {
  const t = { ...REGION_TEX, size: 64 };
  const d = buildRegionTexture(t);
  for (const [i, j] of [[10, 10], [40, 50], [32, 20]]) {
    const x = t.x0 + ((i + 0.5) / t.size) * t.span, z = t.z0 + ((j + 0.5) / t.size) * t.span;
    const k = (j * t.size + i) * 4;
    assert.ok(Math.abs(d[k] / 255 - regionWeight(x, z)) < 0.01);
    assert.ok(Math.abs(t.baseMin + (d[k + 1] / 255) * t.baseRange - baseAltitude(x, z)) < 6);
  }
  assert.ok(regionGLSL().includes('cl_region') && regionGLSL().includes('cl_base'));
});

test('haze: zero at zero distance, grows with distance, thinner for rays climbing', () => {
  assert.equal(hazeOpticalDepth(400, 0, 0), 0);
  const a = hazeOpticalDepth(400, 0, 10000), b = hazeOpticalDepth(400, 0, 20000);
  assert.ok(b > a && a > 0);
  assert.ok(Math.abs(b / a - 2) < 1e-9, 'horizontal: linear');
  assert.ok(hazeOpticalDepth(400, 0.1, 20000) < b, 'climbing ray sees less haze');
  assert.ok(hazeOpticalDepth(1500, 0, 20000) < b, 'higher viewer sees less haze');
});

test('slab mesh: unit directions from just below the horizon to the zenith', () => {
  const { positions, index } = slabDirections(32, 10);
  let minY = 1, maxY = -1;
  for (let i = 0; i < positions.length; i += 3) {
    const l = Math.hypot(positions[i], positions[i + 1], positions[i + 2]);
    assert.ok(Math.abs(l - 1) < 1e-6);
    minY = Math.min(minY, positions[i + 1]); maxY = Math.max(maxY, positions[i + 1]);
  }
  assert.ok(minY < 0 && minY > -0.05 && maxY > 0.999);
  assert.equal(index.length, 32 * 10 * 6);
});

test('slab distance: reaches the cloud base upward, never beyond the far plane', () => {
  const s = Math.SQRT1_2;
  const up = slabDistance(0, 400, 0, 0, 1, 0);
  assert.ok(Math.abs(up - (MIN_BASE - 60 - 400)) < 1);
  const diag = slabDistance(0, 400, 0, s, s, 0);
  assert.ok(Math.abs(diag * s - (MIN_BASE - 60 - 400)) < 5);
  const flat = slabDistance(0, 400, 0, 1, 0, 0);
  assert.ok(flat <= CLOUDS.rMax + 1 && CLOUDS.rMax < 60000);
  const above = slabDistance(0, 3000, 0, 0, 1, 0);
  assert.equal(above, CLOUDS.rMax);
  // toward the Alps the base is higher → farther
  const d = [0, 0.2, 1].map((v, i, a) => v / Math.hypot(...a));
  assert.ok(slabDistance(8000, 400, 14000, d[0], d[1], d[2]) > slabDistance(8000, 400, -14000, d[0], d[1], -d[2]));
});

test('cloud shadows: window follows the focus, uv mapping, transmittance in [0.3, 1]', () => {
  const win = shadowWindow(1234, -987);
  const c = worldToUv(win, 1234, -987);
  assert.ok(Math.abs(c.u - 0.5) < 1 / win.size && Math.abs(c.v - 0.5) < 1 / win.size);
  const a = worldToUv(win, win.x0, win.z0), b = worldToUv(win, win.x0 + win.span, win.z0 + win.span);
  assert.deepEqual([a.u, a.v, b.u, b.v], [0, 0, 1, 1]);
  const out = new Uint8Array(win.size * win.size);
  // window over the Alps: some shadow; edge texels lit
  const w2 = shadowWindow(8000, 26000);
  fillShadow(out, w2, field, SMALL, [0, 0], [-0.7, 0.5, 0.5]);
  let min = 255;
  for (const v of out) min = Math.min(min, v);
  assert.ok(min < 200 && min >= Math.floor(0.3 * 255), `min ${min}`);
  assert.equal(out[0], 255);
});

test('display ↔ HDR: ACES inverse round-trips the fog colour', () => {
  assert.ok(Math.abs(linearToSrgb(srgbToLinear(0.6)) - 0.6) < 1e-9);
  for (const c of [[0.75, 0.76, 0.78], [0.55, 0.65, 0.8]]) {
    const h = displayToHDR(c, 0.95);
    const back = acesFilmic(h, 0.95).map(linearToSrgb);
    back.forEach((v, i) => assert.ok(Math.abs(v - c[i]) < 2e-3, `${back} vs ${c}`));
  }
  const lin = displayToHDR([0.5, 0.5, 0.5], 2, false);
  assert.ok(Math.abs(lin[0] - srgbToLinear(0.5) / 2) < 1e-9);
});
