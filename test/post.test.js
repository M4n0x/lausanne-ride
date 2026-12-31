import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { FloatType, HalfFloatType, Matrix4, Mesh, MeshBasicMaterial, PerspectiveCamera, RawShaderMaterial, Scene, SRGBColorSpace, Vector4, WebGLCoordinateSystem } from 'three';
import {
  POST_PRESETS, POST_LOOK, presetFor, halfSize, bloomChain, aoRadiusAt, viewDepth, depthOf, depthFactors, integrateArc, gradeLuma, meterGain,
} from '../src/render/settings.js';
import { createPost } from '../src/render/post.js';
import { SCALE, biased, createSmall, forSmall, jitter } from '../src/render/temporal.js';
import { setFast } from '../src/ui/menu.js';
import { UNPACK } from '../src/render/moves.js';
import { OVER } from '../src/world/roads/drape.js';
import { GTAO_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, BLOOM_UP_FRAG, FINAL_FRAG, FS_VERT, METER_FRAG } from '../src/render/shaders.js';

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

test('bloom: two filtered reads per axis weigh the texels like the three of the tent', () => {
  const px = Array.from({ length: 16 }, (_, i) => Math.sin(i * 7.3) * 5 + i % 3), read = (x) => { const i = Math.floor(x), f = x - i, at = (k) => px[Math.max(0, Math.min(15, k))]; return at(i) * (1 - f) + at(i + 1) * f; };
  for (let p = -0.4; p < 15.4; p += 0.13) {   // in texels from the middle of the first: BLOOM_UP_FRAG, on one axis
    const i = Math.floor(p), f = p - i, g = 0.75 - 0.5 * f, a = i - 1 + (0.5 - 0.25 * f) / g, b = i + 1 + 0.25 * f / (1 - g);
    assert.ok(near(read(a) * g + read(b) * (1 - g), (read(p - 1) + 2 * read(p) + read(p + 1)) / 4, 1e-9), `at ${p}`);
  }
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

test('depth factors: the same view depth in one division', () => {
  for (const reversed of [true, false]) for (const z of [0.3, 2, 40, 900, 30000]) {
    const d = depthOf(z, 0.25, 60000, reversed), [x, y, k] = depthFactors(0.25, 60000, reversed);
    assert.ok(near(x / (y + d * k), viewDepth(d, 0.25, 60000, reversed), 1e-6 * z + 1e-9 * z * z), `${z} m`);
  }
});

test('GTAO without trigonometry: the slice integral from the cosines of its horizons, arc cosine included', () => {
  const src = GTAO_FRAG.match(/r = sqrt\(1\.0 - a\) \* \((.+)\);/)[1], poly = new Function('a', `return ${src}`);
  const arccos = (x) => { const r = Math.sqrt(1 - Math.abs(x)) * poly(Math.abs(x)); return x >= 0 ? r : Math.PI - r; };
  for (let x = -1; x <= 1; x += 1e-3) assert.ok(near(arccos(x), Math.acos(x), 7e-5));
  for (let n = -1.5; n <= 1.5; n += 0.125) for (let a = 0; a <= 1; a += 0.125) for (let b = 0; b <= 1; b += 0.125) {
    const c1 = Math.max(Math.cos(a * Math.PI / 2), -Math.sin(n)), c0 = Math.max(Math.cos(b * Math.PI / 2), Math.sin(n));   // horizons at least as high as the plane of the surface
    const plain = integrateArc(-Math.acos(c0), n) + integrateArc(Math.acos(c1), n);
    const fast = 0.5 * (Math.cos(n) * (2 - c1 * c1 - c0 * c0) + Math.sin(n) * (arccos(c1) - arccos(c0) - c1 * Math.sqrt(1 - c1 * c1) + c0 * Math.sqrt(1 - c0 * c0)));
    assert.ok(near(fast, plain, 1e-4), `n ${n}: ${fast} instead of ${plain}`);
  }
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const e = x ^ y; assert.equal((e & 1) << 3 | (y & 1) << 2 | (e & 2) | y >> 1, bayer[4 * y + x]); }
});

test('sRGB encoding without pow: within a hundredth of an 8-bit step', () => {
  const body = FINAL_FRAG.match(/return mix\((-0\.0646.+?), c \* 12\.92/)[1], fast = new Function('s', 'q', 'c', `return ${body}`);
  for (let i = 0; i <= 20000; i++) { const c = 0.0031308 + (1 - 0.0031308) * (i / 20000) ** 3, s = Math.sqrt(c); assert.ok(near(fast(s, Math.sqrt(s), c) * 255, (c ** 0.41666 * 1.055 - 0.055) * 255, 0.01), `at ${c}`); }
});

test('AO radius grows with distance and is capped', () => {
  assert.equal(aoRadiusAt(0), POST_LOOK.aoRadius);
  assert.ok(aoRadiusAt(100) > aoRadiusAt(10));
  assert.equal(aoRadiusAt(1e6), POST_LOOK.aoRadiusMax);
  assert.ok(POST_LOOK.aoFadeStart < POST_LOOK.aoFadeEnd);
});

test('shaders are GLSL 3 and handle reversed depth, sky and NaN', () => {
  for (const src of [FS_VERT, GTAO_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, BLOOM_UP_FRAG, FINAL_FRAG, METER_FRAG]) {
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
  assert.match(GTAO_FRAG, /paint = 0\.015 \+ AO_PAINT \* px/);
  // … and from how far a street may lie over a hollow in the ground (w19: a dark line along the edges of the pavement strips); a kerb of 10 cm still counts
  const [, all, more] = GTAO_FRAG.match(/paint = ([\d.]+) \+ AO_PAINT \* px \* level \+ ([\d.]+) \* level/) || [];
  assert.ok(+all + +more >= OVER - 1e-9 && +all + +more < 0.06, `${+all + +more} m on level ground, the streets' ${OVER} m`);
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

test('exposure meter: in a hall the picture is exposed for its walls, as a photographer does it (w29)', () => {
  const L = -4.3, street = meterGain(L), half = meterGain(L, POST_LOOK, 0.5), hall = meterGain(L, POST_LOOK, 1);
  assert.ok(hall / street > 1.25 && hall / street < 1.6, `${(hall / street).toFixed(2)} times as bright`); assert.ok(street < half && half < hall); assert.equal(meterGain(-20, POST_LOOK, 1), POST_LOOK.meterMax);
  const keys = [0, 1].map((room) => { const c = chain(['EXT_color_buffer_float']); c.post.room = room; return c.picture(1000).map((d) => d.u?.uMeter?.x).find((k) => k !== undefined); });
  assert.equal(keys[0], POST_LOOK.meterKey); assert.equal(keys[1], POST_LOOK.meterKey + POST_LOOK.roomKey, 'the final pass takes it');
});

/** The chain with a renderer that only takes notes: → [{ target, material, u }] of the picture at `ms` */
function chain(extensions, opts) {
  const gl = { getExtension: (n) => (extensions.includes(n) ? {} : null) }; let target = null, out = [], ms = 0;
  const renderer = {
    getContext: () => gl, getPixelRatio: () => 1.5, getDrawingBufferSize: (v) => v.set(1281, 721), capabilities: { maxSamples: 4 },
    outputColorSpace: SRGBColorSpace, toneMapping: 0, toneMappingExposure: 1, autoClear: true, info: { render: {} }, getRenderTarget: () => target, setRenderTarget: (t) => { target = t; },
    render: (o) => out.push({ target, u: o.material?.uniforms && Object.fromEntries(Object.entries(o.material.uniforms).map(([k, { value: v }]) => [k, v?.clone && !v.isTexture ? v.clone() : v])) }),
  };
  const post = createPost(renderer, opts), clock = performance.now;
  return { post, target: () => target, picture(at) { ms = at; out = []; performance.now = () => ms; try { post.render(new Scene(), new PerspectiveCamera()); } finally { performance.now = clock; } return out; } };
}

test('post chain: a GPU that draws into half floats only is not asked for more, its occlusion reads the whole depth', () => {
  for (const [ext, half] of [['EXT_color_buffer_float', 1], ['EXT_color_buffer_half_float', 0]]) {
    const c = chain([ext]), types = c.picture(1000).map((d) => d.target?.texture.type);
    assert.equal(types.filter((t) => t === FloatType).length, half, ext); assert.ok(types.filter((t) => t === HalfFloatType).length > 4);
    assert.equal(c.post._debug.aoMat.defines.AO_HALF, half);
  }
});

test('post chain: the exposure starts from its first reading, and every picture leaves the canvas as the target', () => {
  const c = chain(['EXT_color_buffer_float']), readings = [];
  for (const at of [1000, 1016, 1033, 1050, 1066, 1083, 1100, 1133, 1150]) {
    const draws = c.picture(at), final = draws.find((d) => d.u?.tMeter);
    for (const d of draws) if (d.target?.width === 1 && d.target.height === 1) readings.push(d.target.texture);
    const before = readings.length - (draws.at(-1).target?.width === 1);   // a reading at the end of a picture is for the next one
    assert.equal(final.u.tMeter, readings[before - 1], `at ${at}`);
    assert.equal(final.u.tLast, readings[Math.max(0, before - 2)], `at ${at}: never one that nobody wrote`);
    assert.equal(c.target(), null, `at ${at}`);
  }
  assert.ok(readings.length >= 3 && readings.length <= 4, `${readings.length} readings in 150 ms`);
});

test('small picture: every shift is inside its pixel, and together they lie evenly', () => {
  const l = Array.from({ length: 18 }, (_, i) => jitter(i, 0.667));
  for (const [x, y] of l) assert.ok(Math.abs(x) <= 0.5 && Math.abs(y) <= 0.5);
  for (const k of [0, 1]) assert.ok(near(l.reduce((s, p) => s + p[k], 0) / l.length, 0, 0.04), 'the picture does not wander');
  assert.deepEqual(jitter(18, 0.667), l[0]);
  assert.equal(new Set(l.map(String)).size, 18);
});

test('small picture: plain texture reads get finer, the others stay as they are', () => {
  assert.equal(biased('a = texture2D( map, vUv );', -1), 'a = texture2D( map, vUv , -1.000);');
  assert.equal(biased('texture(uAtlas, vec3(vPUv, vWho.x))', -1), 'texture(uAtlas, vec3(vPUv, vWho.x), -1.000)');
  assert.equal(biased('texture(a, texture(b, uv).xy)', -1), 'texture(a, texture(b, uv, -1.000).xy, -1.000)');
  for (const same of ['texture(map, uv, 0.5)', 'textureLod(map, uv, 0.0)', 'texture( shadowMap, vec3( uv, z ) )', 'texelFetch(t, p, 0)', 'textureSize(t, 0)']) assert.equal(biased(same, -1), same);
  const f = forSmall('#define varying in\nvoid main() { if ( diffuseColor.a == 0.0 ) discard; }', 0.5);
  assert.match(f, /#define SMALL/); assert.doesNotMatch(f, /a == 0\.0/);
  assert.match(forSmall('#define varying out\nvoid main() {}', 0.5), /#define SMALL/);
  assert.equal(forSmall('void main() {}', 0.5), 'void main() {}');
});

test('who moves: the codes in the alpha are numbers a half float holds, apart from 1 and 1.5', () => {
  const N = 61, half = (b) => { const e = (b >> 10) & 31; return 2 ** (e - 15) * (1 + (b & 1023) / 1024); };
  for (const c of [0, 1, (2 * N + 1) ** 2 >> 1, (2 * N + 1) ** 2 - 1]) { const b = 16384 + c; assert.ok(b < 0x7c00, 'no infinity'); assert.ok(half(b) >= 2); }
  assert.match(UNPACK, /% 123u/);
});

test('fast and back: the scene is drawn at two thirds without MSAA, and sharp is what it was before', () => {
  const c = chain(['EXT_color_buffer_float']), seen = (draws) => draws.map((d) => [d.target?.width ?? 0, d.target?.height ?? 0, d.target?.samples ?? 0, d.target?.texture.type ?? 0]);
  const defines = () => JSON.stringify([c.post._debug.aoMat.defines, c.post._debug.finalMat.defines]);
  c.picture(1000); const sharp = seen(c.picture(1001)), before = defines();
  assert.equal(sharp[0][2], POST_PRESETS.high.dense.samples); assert.equal(c.post.small, 0);
  assert.equal(c.post.setSmall(true), true); assert.equal(c.post.setSmall(true), false, 'already on'); assert.equal(c.post.small, SCALE);
  const fast = c.picture(1002), small = fast[0].target, whole = fast.filter((d) => d.u?.tHistory);
  assert.deepEqual([small.width, small.height, small.samples], [Math.round(1281 * SCALE), Math.round(721 * SCALE), 0]);
  assert.deepEqual([whole.length, whole[0].target.width, whole[0].target.height, whole[0].u.uFirst], [1, 1281, 721, 1]);
  const next = c.picture(1003).find((d) => d.u?.tHistory);
  assert.equal(next.u.uFirst, 0); assert.equal(next.u.tHistory, whole[0].target.texture, 'laid over the picture before');
  assert.notEqual(defines(), before);
  assert.equal(c.post.setSmall(false), true);
  c.picture(1004); assert.deepEqual(seen(c.picture(1005)), sharp); assert.equal(defines(), before);
});

test('fast: every material gets a program of its own kind, the post chain keeps its own, and off leaves the context as it was', () => {
  const calls = [], gl = { shaderSource: (s, src) => calls.push(src), useProgram: () => {}, polygonOffset: (f, u) => calls.push([f, u]), getUniformLocation: () => null }, was = { ...gl };
  const plain = new MeshBasicMaterial(), own = new MeshBasicMaterial(), raw = new RawShaderMaterial(), small = createSmall(gl, () => false);
  own.customProgramCacheKey = () => 'mine';
  const keys = () => [plain, own, raw].map((m) => m.customProgramCacheKey()), sharp = keys();
  assert.equal(sharp[1], 'mine');
  small.set(0.5);
  const later = new MeshBasicMaterial(); later.customProgramCacheKey = () => 'later'; // made while it is on
  const fast = keys(); assert.notEqual(fast[0], sharp[0]); assert.match(fast[1], /0\.5.*mine/); assert.equal(fast[2], sharp[2]);
  gl.shaderSource(null, '#define varying out\n'); assert.match(calls.pop(), /SMALL/);
  gl.polygonOffset(-2, -1); assert.deepEqual(calls.pop(), [-1, -1]); gl.polygonOffset(2, 1); assert.deepEqual(calls.pop(), [2, 1]);
  small.set(0.25); assert.match(own.customProgramCacheKey(), /0\.25/); gl.polygonOffset(-2, -1); assert.deepEqual(calls.pop(), [-0.5, -1]);
  small.set(0);
  assert.deepEqual(keys(), sharp); assert.equal(later.customProgramCacheKey(), 'later'); assert.deepEqual(gl, was);
});

test('fast in the menu: the size of the picture stays, and only the first of two clicks asks for other shaders', async () => {
  const asked = [], scene = new Scene(), m = [new MeshBasicMaterial(), new MeshBasicMaterial()]; scene.add(new Mesh(undefined, m[0]), new Mesh(undefined, m));
  const ctx = (preset, enabled = true) => { let on = false; return { scene, quality: { preset, pixelRatio: 1 }, post: { enabled, setSmall: (x) => x !== on && ((on = x), true) }, events: { emit: (n, q) => asked.push(q.pixelRatio) }, relink: async () => 'done' }; };
  globalThis.window = { devicePixelRatio: 2 };
  try {
    const high = ctx('high'), v = m[1].version;
    assert.equal(await setFast(high, true), 'done'); assert.equal(high.quality.pixelRatio, 2); assert.equal(high.quality.fastRes, true); assert.ok(m[1].version > v);
    assert.equal(setFast(high, true), undefined); assert.equal(await setFast(high, false), 'done'); assert.equal(high.quality.pixelRatio, 2);
    for (const c of [ctx('low'), ctx('high', false)]) { assert.equal(setFast(c, true), undefined); assert.equal(c.quality.pixelRatio, 1); setFast(c, false); assert.equal(c.quality.pixelRatio, 2); }
  } finally { delete globalThis.window; }
  assert.equal(asked.length, 7);
});
