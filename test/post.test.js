import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Matrix4, Vector4, WebGLCoordinateSystem } from 'three';
import {
  POST_PRESETS, POST_LOOK, presetFor, halfSize, bloomChain, aoRadiusAt, viewDepth, depthOf, integrateArc, gradeLuma, meterGain,
} from '../src/render/settings.js';
import { GTAO_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, FINAL_FRAG, FS_VERT, METER_FRAG } from '../src/render/shaders.js';

const near = (a, b, eps) => Math.abs(a - b) <= eps;

test('quality presets map to post presets; ?post= overrides', () => {
  assert.equal(presetFor({ preset: 'low' }), 'low');
  assert.equal(presetFor({ preset: 'medium' }), 'medium');
  assert.equal(presetFor({ preset: 'high' }), 'high');
  assert.equal(presetFor({}), 'high');
  assert.equal(presetFor(null), 'high');
  assert.equal(presetFor({ preset: 'low' }, 'high'), 'high');
  assert.equal(presetFor({ preset: 'high' }, 'bogus'), 'high');
  for (const p of Object.values(POST_PRESETS)) {
    for (const k of ['samples', 'ao', 'aoSlices', 'aoSteps', 'bloom', 'bloomLevels', 'grain', 'glare']) assert.ok(k in p, k);
  }
  // cheaper going down
  assert.ok(POST_PRESETS.low.samples <= POST_PRESETS.high.samples);
  assert.ok(!POST_PRESETS.low.ao && POST_PRESETS.high.ao);
  assert.ok(POST_PRESETS.medium.aoSlices * POST_PRESETS.medium.aoSteps < POST_PRESETS.high.aoSlices * POST_PRESETS.high.aoSteps);
});

test('half-res and bloom chain sizes (dynamic resolution resizes these)', () => {
  assert.deepEqual(halfSize(1920, 1080), [960, 540]);
  assert.deepEqual(halfSize(1441, 811), [721, 406]); // odd sizes round up: AO covers every pixel
  assert.deepEqual(halfSize(1, 1), [1, 1]);
  const c = bloomChain(1920, 1080, 6);
  assert.equal(c.length, 6);
  assert.deepEqual(c[0], [960, 540]);
  assert.deepEqual(c[5], [30, 17]);
  for (let i = 1; i < c.length; i++) assert.ok(c[i][0] <= c[i - 1][0] && c[i][1] <= c[i - 1][1]);
  assert.ok(bloomChain(8, 8, 10).length < 10, 'stops at tiny mips');
});

// Window depth of a view-space point through three's own projection matrix.
function windowDepth(z, n, f, reversed) {
  const m = new Matrix4().makePerspective(-1, 1, 1, -1, n, f, WebGLCoordinateSystem, reversed);
  const c = new Vector4(0, 0, -z, 1).applyMatrix4(m);
  const ndc = c.z / c.w;
  return reversed ? ndc : ndc * 0.5 + 0.5; // reversed: clip control zero-to-one (depth = ndc z)
}

test('depth → view distance matches three (reversed-Z and classic)', () => {
  for (const reversed of [true, false]) {
    for (const [n, f] of [[0.25, 60000], [4, 60000], [40, 60000]]) {
      for (const z of [n, 1, 2.5, 30, 400, 2500, 20000, f]) {
        if (z < n) continue;
        const d = windowDepth(z, n, f, reversed);
        const back = viewDepth(d, n, f, reversed);
        assert.ok(near(back, z, z * 1e-6 + 1e-6), `${reversed} n=${n} z=${z}: ${back}`);
        assert.ok(near(depthOf(z, n, f, reversed), d, 1e-9));
      }
    }
  }
  // reversed: near → 1, far → 0 (the cleared sky value the shaders test for)
  assert.ok(near(windowDepth(0.25, 0.25, 60000, true), 1, 1e-9));
  assert.ok(near(windowDepth(60000, 0.25, 60000, true), 0, 1e-9));
});

test('reversed-Z keeps metre precision at the horizon in float32', () => {
  // the depth texture is FloatType (DEPTH_COMPONENT32F); round-trip through float32 at 10 km
  const n = 0.25, f = 60000, z = 10000;
  const d = Math.fround(depthOf(z, n, f, true));
  const back = viewDepth(d, n, f, true);
  assert.ok(Math.abs(back - z) / z < 1e-4, `${back}`);
  const dNext = Math.fround(depthOf(z + 1, n, f, true));
  assert.notEqual(d, dNext, '1 m apart at 10 km is still distinguishable');
});

test('GTAO arc integral: open hemisphere = 1, fully occluded = 0', () => {
  // flat surface facing the camera, horizons at ±90°
  assert.ok(near(integrateArc(-Math.PI / 2, 0) + integrateArc(Math.PI / 2, 0), 1, 1e-12));
  // horizons at the normal → no visibility
  assert.ok(near(integrateArc(0, 0) + integrateArc(0, 0), 0, 1e-12));
  // tilted normal, horizons at its tangent plane → still fully open
  const n = 0.6;
  const open = integrateArc(n - Math.PI / 2, n) + integrateArc(n + Math.PI / 2, n);
  const half = integrateArc(n - Math.PI / 2, n) + integrateArc(n, n);
  assert.ok(half < open && half > 0);
  assert.ok(near(open, Math.cos(n) + n * Math.sin(n), 1e-12)); // closed form of the unoccluded slice
});

test('AO radius grows with distance and is capped', () => {
  assert.equal(aoRadiusAt(0), POST_LOOK.aoRadius);
  assert.ok(aoRadiusAt(100) > aoRadiusAt(10));
  assert.equal(aoRadiusAt(1e6), POST_LOOK.aoRadiusMax);
  assert.ok(POST_LOOK.aoFadeStart < POST_LOOK.aoFadeEnd);
});

test('shaders are GLSL 3 and handle reversed depth, sky and NaN', () => {
  for (const src of [FS_VERT, GTAO_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, FINAL_FRAG, METER_FRAG]) {
    assert.ok(!/texture2D|gl_FragColor|\bvarying\b|\battribute\b/.test(src), 'GLSL 3 only');
  }
  for (const src of [GTAO_FRAG, FINAL_FRAG, METER_FRAG]) {
    assert.match(src, /uClip\.z > 0\.5 \? d <= 0\.0 : d >= 1\.0/, 'sky test for both depth conventions');
  }
  assert.match(GTAO_FRAG, /AO_SLICES/);
  assert.match(GTAO_FRAG, /AO_STEPS/);
  assert.match(BLOOM_PREFILTER_FRAG, /isnan/, 'Inf/NaN guard before the blur');
  assert.match(FINAL_FRAG, /isnan/);
  assert.match(METER_FRAG, /isnan/, 'one NaN pixel must not stick in the exposure meter');
  // the renderer's tone mapping curve is selected by define, like OutputPass
  for (const d of ['ACES_FILMIC_TONE_MAPPING', 'AGX_TONE_MAPPING', 'NEUTRAL_TONE_MAPPING', 'SRGB_TRANSFER']) assert.match(FINAL_FRAG, new RegExp(d));
});

test('ambient occlusion leaves open ground alone: samples sit on their own pixel, count as they rise, and nothing is clipped before the blur', () => {
  assert.doesNotMatch(GTAO_FRAG, /textureLod\(tDepth/); // a depth belongs to the middle of its pixel, not to the point asked for
  assert.match(GTAO_FRAG, /smoothstep\(0\.02, 0\.12, rise\)/);
  assert.match(GTAO_FRAG, /coarse/); // far ground, too coarse to tell the edge of a slab from a wall
  assert.doesNotMatch(GTAO_FRAG, /pow\(vis|clamp\(vis/);
  assert.match(AO_BLUR_FRAG, /pow\(clamp\(/);
  assert.match(GTAO_FRAG, /float i = crack\(crack\(/); // a gap of a pixel or two between road tiles is no hole
  // what counts as flat on a street follows from how far its layers are drawn towards the eye
  const roads = fs.readFileSync(new URL('../src/world/roads/index.js', import.meta.url), 'utf8');
  assert.match(roads, /GROUND_OFFSET = -4;/, 'changed: the 4.5 px in GTAO_FRAG belong to it');
  assert.match(roads, /const BIAS = 0\.0011;/, 'changed: the 1.5 cm in GTAO_FRAG belong to it');
  assert.match(GTAO_FRAG, /paint = 0\.015 \+ 4\.5 \* px/);
});

// w15: contrast and toe were fitted to 20 photos of Lausanne (percentiles of the non-sky pixels, display space)
test('grade: monotone, keeps black and white, deep shade goes near black without crushing mid tones', () => {
  let last = -1;
  for (let y = 0; y <= 1.0001; y += 0.01) { const v = gradeLuma(Math.min(1, y)); assert.ok(v > last || y === 0, `monotone at ${y}`); last = v; }
  assert.ok(Math.abs(gradeLuma(0)) < 1e-9 && Math.abs(gradeLuma(1) - 1) < 1e-9);
  assert.ok(gradeLuma(0.14) < 0.07, `darkest 2 %: ${gradeLuma(0.14)}`); // photos 0.05
  assert.ok(Math.abs(gradeLuma(0.42) - 0.38) < 0.04, `median: ${gradeLuma(0.42)}`); // photos 0.38
  assert.ok(gradeLuma(0.77) > 0.8, `brightest 2 %: ${gradeLuma(0.77)}`); // photos 0.86
});

test('exposure meter: darker streets are lifted more than bright squares are lowered, within limits', () => {
  assert.equal(meterGain(POST_LOOK.meterKey), 1);
  const shade = meterGain(POST_LOOK.meterKey - 1.2), sun = meterGain(POST_LOOK.meterKey + 0.8);
  assert.ok(shade > 1.7 && shade < 2.2, `shade ${shade}`);
  assert.ok(sun > 0.75 && sun < 0.9, `sun ${sun}`);
  assert.equal(meterGain(-20), POST_LOOK.meterMax);
  assert.equal(meterGain(20), POST_LOOK.meterMin);
});
