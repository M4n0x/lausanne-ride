import test from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector4, WebGLCoordinateSystem } from 'three';
import {
  POST_PRESETS, POST_LOOK, POST_EVENING, POST_HELMET, presetFor, halfSize, bloomChain, aoRadiusAt, viewDepth, depthOf, integrateArc, mixLook, curveOf, develop, meterGain,
} from '../src/render/settings.js';
import { DISTANCE_FRAG, SOURCE_FRAG, GTAO_FRAG, AO_BLUR_FRAG, AIR_FRAG, BLOOM_PREFILTER_FRAG, FINAL_FRAG, FS_VERT, METER_FRAG } from '../src/render/shaders.js';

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
    for (const k of ['samples', 'ao', 'aoSlices', 'aoSteps', 'bounce', 'air', 'bloom', 'bloomLevels', 'grain', 'glare']) assert.ok(k in p, k);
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
  for (const src of [FS_VERT, DISTANCE_FRAG, SOURCE_FRAG, GTAO_FRAG, AO_BLUR_FRAG, AIR_FRAG, BLOOM_PREFILTER_FRAG, FINAL_FRAG, METER_FRAG]) {
    assert.ok(!/texture2D|gl_FragColor|\bvarying\b|\battribute\b/.test(src), 'GLSL 3 only');
  }
  for (const src of [DISTANCE_FRAG, GTAO_FRAG, FINAL_FRAG, METER_FRAG]) {
    assert.match(src, /uClip\.z > 0\.5 \? d <= 0\.0 : d >= 1\.0/, 'sky test for both depth conventions');
  }
  assert.match(GTAO_FRAG, /AO_SLICES/);
  assert.match(GTAO_FRAG, /AO_STEPS/);
  assert.match(BLOOM_PREFILTER_FRAG, /isnan/, 'Inf/NaN guard before the blur');
  assert.match(FINAL_FRAG, /isnan/);
  assert.match(SOURCE_FRAG, /isnan/, 'nor go round as bounce light');
  assert.match(METER_FRAG, /isnan/, 'one NaN pixel must not stick in the exposure meter');
  // the renderer's tone mapping curve is selected by define, like OutputPass
  for (const d of ['ACES_FILMIC_TONE_MAPPING', 'AGX_TONE_MAPPING', 'NEUTRAL_TONE_MAPPING', 'SRGB_TRANSFER']) assert.match(FINAL_FRAG, new RegExp(d));
});

const grey = (v, look) => develop([v, v, v], look)[1];
const looks = { day: POST_LOOK, evening: mixLook({}, POST_LOOK, POST_EVENING, 1), between: mixLook({}, POST_LOOK, POST_EVENING, 0.5), helmet: mixLook({}, POST_LOOK, POST_HELMET, 1) };

test('sensor curve: a grey card comes out where it should, the brightest light white, and more light is never darker', () => {
  for (const [name, look] of Object.entries(looks)) {
    const [a, d, b, c] = curveOf(look), f = (x) => x ** a / (x ** (a * d) * b + c);
    assert.ok(near(f(0.18), look.mid, 1e-9) && near(f(look.whiteAt), 1, 1e-9), name);
    let last = -1;
    for (let e = -10; e <= 4; e += 0.1) { const v = grey(2 ** e, look); assert.ok(v >= last - 1e-9, `${name}: monotone at 2^${e.toFixed(1)}`); last = v; }
    assert.ok(grey(0.001, look) < 0.03, `${name}: windows and gaps go near black: ${grey(0.001, look)}`);
    assert.ok(grey(100, look) > 0.97, `${name}: ${grey(100, look)}`);
  }
});

test('colours: a blue sky stays blue, a red jacket stays red in the shade, and shade loses some of the blue the sky gives it', () => {
  const [r, g, b] = develop([0.25, 0.5, 1.1]); assert.ok(b > g && g > r && g / b < 0.88, `sky ${[r, g, b]}`); // cyan would be g near b
  const red = develop([0.09, 0.006, 0.005]); assert.ok(red[1] / red[0] < 0.3, `jacket ${red}`);
  const road = [0.021, 0.031, 0.065], out = develop(road), raw = develop(road, { ...POST_LOOK, shade: [1, 0, 0.3, 0.03] });
  assert.ok(out[2] / out[0] < raw[2] / raw[0] - 0.1 && out[2] > out[0], `road ${out} instead of ${raw}`);
  assert.ok(out[1] > raw[1], 'and is a little lighter');
});

test('the look follows the sun: every value it changes exists by day, and half way is half way', () => {
  for (const [name, o] of [['evening', POST_EVENING], ['helmet', POST_HELMET]]) for (const k in o) {
    assert.ok(k in POST_LOOK, `${name}: ${k}`); assert.equal(Array.isArray(o[k]), Array.isArray(POST_LOOK[k]), k);
  }
  assert.deepEqual(mixLook({}, POST_LOOK, POST_EVENING, 0), POST_LOOK);
  assert.ok(near(looks.between.contrast, (POST_LOOK.contrast + POST_EVENING.contrast) / 2, 1e-12));
  assert.ok(near(looks.between.white[2], (POST_LOOK.white[2] + POST_EVENING.white[2]) / 2, 1e-12));
  assert.ok(POST_LOOK.air < 0 && looks.evening.air > 0.5, 'no haze by day'); // and so no pass for it
  const same = { ...POST_LOOK }; mixLook(same, same, POST_HELMET, 1); assert.deepEqual(same, looks.helmet, 'also in place');
});

test('exposure meter: darker streets are lifted more than bright squares are lowered, within limits', () => {
  assert.equal(meterGain(POST_LOOK.meterKey), 1);
  const shade = meterGain(POST_LOOK.meterKey - 1.2), sun = meterGain(POST_LOOK.meterKey + 0.8);
  assert.ok(shade > 1.7 && shade < 2.2, `shade ${shade}`);
  assert.ok(sun > 0.75 && sun < 0.9, `sun ${sun}`);
  assert.equal(meterGain(-20), POST_LOOK.meterMax);
  assert.equal(meterGain(20), POST_LOOK.meterMin);
});
