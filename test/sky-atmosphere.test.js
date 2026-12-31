import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ATMO, SUN_SCALE, buildAtmosphere, groundLighting, aerial, layerDepth, skyViewV, skyViewEl, rayleighPhase, miePhase, luminance,
} from '../src/world/sky/atmosphere.js';
import { installSkyChunks, aerialGlsl, SKY_CASCADES } from '../src/world/sky/chunks.js';
import { sunDirection, cascadeHalves, RIDE_CASCADES, agx, neutral, toneMap, cameraCurve, displayColorWith } from '../src/world/sky/math.js';

const s = sunDirection(235, 30);
const SUN = [s.x, s.y, s.z];
const atmoP = buildAtmosphere(SUN, { viewerAltitude: 450 });
const g = groundLighting(SUN);
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));

test('phase functions integrate to 1 over the sphere', () => {
  for (const f of [(mu) => rayleighPhase(mu), (mu) => miePhase(mu, 0.78)]) {
    let sum = 0;
    const N = 4000;
    for (let i = 0; i < N; i++) { const mu = -1 + (2 * (i + 0.5)) / N; sum += f(mu) * 2 * Math.PI * (2 / N); }
    assert.ok(Math.abs(sum - 1) < 0.01, `∫p = ${sum}`);
  }
});

test('sky-view latitude mapping is invertible and dense at the horizon', () => {
  for (const el of [-1.5, -0.3, -0.01, 0, 0.01, 0.2, 1.2]) assert.ok(Math.abs(skyViewEl(skyViewV(el)) - el) < 1e-9);
  assert.ok(skyViewV(0.05) - skyViewV(0) > skyViewV(1.0) - skyViewV(0.95));
});

test('exponential layer depth matches numeric integration', () => {
  for (const [h0, h1, d, H, base] of [[400, 400, 5000, 1200, 0], [375, 2500, 35000, 1200, 0], [1100, 450, 3000, 180, 372.13], [380, 372, 20000, 180, 372.13]]) {
    let num = 0;
    const N = 20000;
    for (let i = 0; i < N; i++) { const t = (i + 0.5) / N; num += Math.exp(-((h0 + (h1 - h0) * t) - base) / H) * (d / N); }
    assert.ok(rel(layerDepth(h0, h1, d, H, base), num) < 1e-3);
  }
});

test('sun at the lake: warm, ~4.5–5.5 light units, fast path agrees with the LUTs', async () => {
  const a = await atmoP;
  const E = g.sunGround;
  assert.ok(E[0] > E[1] && E[1] > E[2], 'reddened by the atmosphere');
  assert.ok(E[0] * SUN_SCALE > 4 && E[0] * SUN_SCALE < 6);
  for (let c = 0; c < 3; c++) {
    assert.ok(rel(a.sunGround[c], E[c]) < 0.03);
    assert.ok(rel(a.msGround[c], g.msGround[c]) < 0.15);
  }
});

test('sky: deep blue zenith, paler and brighter horizon, warm glow around the sun', async () => {
  const a = await atmoP;
  const zen = a.skyRadiance([0, 1, 0]);
  const away = a.skyRadiance([-s.x, 0.02, -s.z]);
  const toward = a.skyRadiance([s.x, 0.02, s.z]);
  const nearSun = a.skyRadiance([s.x * 0.95, s.y + 0.05, s.z * 0.95]);
  assert.ok(zen[2] / zen[0] > 3.5, 'zenith is deep blue');
  assert.ok(away[2] / away[0] < zen[2] / zen[0] * 0.6, 'horizon is paler');
  assert.ok(luminance(away) > 2 * luminance(zen), 'horizon brighter than zenith');
  assert.ok(luminance(toward) > 1.15 * luminance(away), 'sun side brighter');
  assert.ok(toward[0] / toward[2] > away[0] / away[2] * 1.3, 'sun side warmer');
  const sideSameEl = a.skyRadiance([s.z, s.y + 0.05, -s.x]);
  assert.ok(luminance(nearSun) > 2 * luminance(sideSameEl), 'aureole');
  // LUT vs direct ray march
  for (const d of [[0, 1, 0], [-s.x, 0.1, -s.z], [s.z, 0.3, -s.x]]) {
    const L = a.skyRadiance(d), X = a.skyRadianceExact(d, 450);
    for (let c = 0; c < 3; c++) assert.ok(rel(L[c], X[c]) < 0.06, `LUT ${L} vs exact ${X}`);
  }
  // sunlit plaster (albedo 0.6) is brighter than the blue sky but within ~2 stops of the horizon
  const plaster = (0.6 * luminance(g.sunGround) * 0.7) / Math.PI;
  assert.ok(plaster > luminance(zen) && plaster < 6 * luminance(away));
  // sky/sun irradiance ratio of a clear-to-hazy day
  const ratio = luminance(a.skyIrradiance) / (luminance(g.sunGround) * s.y);
  assert.ok(ratio > 0.1 && ratio < 0.5, `diffuse/direct ${ratio}`);
});

test('aerial perspective: identity up close, blue-grey away from the sun, warm towards it, converges to the horizon sky', async () => {
  const a = await atmoP;
  const ap = (cam, p) => aerial(ATMO, g.sunDir, g.sunGround, g.msGround, cam, p);
  const near = ap([0, 500, 0], [5, 500, 0]);
  assert.ok(near.T.every((t) => t > 0.999) && near.L.every((l) => l < 1e-3));
  // monotone with distance over the lake
  let prevT = 1;
  for (const d of [1000, 5000, 15000, 40000]) {
    const r = ap([0, 375, 0], [0, 372.2, d]);
    assert.ok(r.T[1] < prevT);
    prevT = r.T[1];
  }
  // Alps across the lake (15–40 km, high): faded but still visible (transmittance in green 0.3–0.85)
  for (const [d, y] of [[15000, 2000], [35000, 3000]]) {
    const r = ap([-400, 376, 830], [-400, y, 830 + d]);
    assert.ok(r.T[1] > 0.3 && r.T[1] < 0.85, `T@${d} = ${r.T}`);
    assert.ok(r.T[2] < r.T[0], 'blue extinguished first → bluish veil');
  }
  // away from the sun the veil is blue-grey, towards the sun warm
  const awayL = ap([0, 380, 0], [-s.x * 20000, 380, -s.z * 20000]).L;
  const towardL = ap([0, 380, 0], [s.x * 20000, 380, s.z * 20000]).L;
  assert.ok(awayL[2] > awayL[0], 'blue-grey away');
  assert.ok(towardL[0] / towardL[2] > awayL[0] / awayL[2] * 1.3, 'warmer towards the sun');
  assert.ok(luminance(towardL) > luminance(awayL));
  // thicker low over the lake than at the same distance higher up
  const low = ap([0, 380, 0], [0, 380, 8000]), high = ap([0, 900, 0], [0, 900, 8000]);
  assert.ok(low.T[1] < high.T[1]);
  // very far horizontal haze ≈ the sky at the horizon (no seam between far geometry and sky)
  const far = ap([0, 450, 0], [-s.x * 300000, 450, -s.z * 300000]).L;
  const sky = a.skyRadiance([-s.x, 0.003, -s.z]);
  assert.ok(rel(luminance(far), luminance(sky)) < 0.4, `far ${far} vs sky ${sky}`);
});

test('fog/lights chunks install over three.js r188 chunks', () => {
  const SC = { ...THREE.ShaderChunk };
  const fake = { ShaderChunk: SC };
  const c = { A: ATMO, sunDir: g.sunDir, sunE: g.sunGround.map((v) => v * SUN_SCALE), msE: g.msGround.map((v) => v * SUN_SCALE) };
  const info = installSkyChunks(fake, c);
  assert.ok(info.csm, 'cascaded directional block replaced');
  assert.match(SC.fog_vertex, /vFogRay = transpose\( mat3\( viewMatrix \) \) \* mvPosition\.xyz/);
  assert.match(SC.fog_vertex, /vFogDepth/); // kept for custom shaders
  assert.match(SC.fog_pars_fragment, /skyAerial/);
  assert.match(SC.tonemapping_fragment, /skyApHdr/);
  assert.match(SC.fog_fragment, /linearToOutputTexel/);
  assert.doesNotMatch(aerialGlsl(c), /NaN|Infinity|undefined/);
  // three's unroll_loop regex must match each loop of the patched block
  const unroll = /#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;
  const src = SC.lights_fragment_begin.replace(/NUM_DIR_LIGHTS/g, '4').replace(/NUM_POINT_LIGHTS|NUM_SPOT_LIGHTS|NUM_SUN_LIGHTS|NUM_RECT_AREA_LIGHTS|NUM_HEMI_LIGHTS|NUM_SPOT_LIGHT_COORDS/g, '0');
  const loops = [...src.matchAll(unroll)].map((m) => [m[1], m[2]]);
  assert.ok(loops.some(([a, b]) => a === '0' && b === String(SKY_CASCADES)), 'cascade loop');
  assert.ok(loops.some(([a, b]) => a === String(SKY_CASCADES) && b === '4'), 'extra directional lights');
  // the cascade body samples each cascade's own map and blends
  assert.match(SC.lights_fragment_begin, /directionalShadowMap\[ i \]/);
  assert.match(SC.lights_fragment_begin, /skyAcc \+ skyRem/);
});

test('thin sheets seen from either side (THIN): the step against shadows on themselves goes towards the sun, never behind the sheet', () => {
  const SC = { ...THREE.ShaderChunk }, info = installSkyChunks({ ShaderChunk: SC }, { A: ATMO, sunDir: g.sunDir, sunE: g.sunGround, msE: g.msGround });
  assert.ok(info.thin, 'chunk of the shadows replaced'); const s = SC.shadowmap_vertex, m = s.match(/#ifdef THIN\s+shadowWorldPosition = worldPosition \+ vec4\( shadowWorldNormal \* (.+?) \* directionalLightShadows\[ i \]\.shadowNormalBias, 0 \);\s+#else\s+shadowWorldPosition = worldPosition \+ vec4\( shadowWorldNormal \* directionalLightShadows\[ i \]\.shadowNormalBias, 0 \);\s+#endif/);
  assert.ok(m, 'the other materials keep the chunk of three.js');
  // the sign, worked out as the shader does: with the matrix of a light over the sheet and over its other side
  const sign = new Function('dot', 'cross', 'vec3', 'shadowWorldNormal', 'directionalShadowMatrix', 'i', `return ${m[1]};`), dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z, vec3 = (x, y, z) => ({ x, y, z }), cross = (a, b) => vec3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  for (const reversed of [false, true]) for (const at of [[3, 1, 0.5], [-3, 1, 0.5], [0.2, 1, -5], [-0.4, 2, 1]]) for (const n of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0.6, -0.8, 0], [-0.6, -0.8, 0], [0, -1, 0], [-0.6, 0, 0.8]]) {          // (the game turns the depth round: near = 1)
    const l = new THREE.DirectionalLight(); l.position.set(...at).multiplyScalar(100); l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.camera._reversedDepth = reversed; l.shadow.camera.updateProjectionMatrix(); l.shadow.updateMatrices(l);
    const e = l.shadow.matrix.elements, M = [[0, 1, 2], [4, 5, 6], [8, 9, 10]].map((c) => ({ x: e[c[0]], y: e[c[1]], z: e[c[2]] })), k = sign(dot, cross, vec3, vec3(...n), [M], 0), towards = k * (n[0] * at[0] + n[1] * at[1] + n[2] * at[2]);
    assert.ok(n[1] < -0.5 ? k === 1 : Math.abs(k) === 1 && towards >= 0, `light at ${at}, face ${n}: ${k}`);        // (the sun never comes from below: the underside of a roof keeps its step away from it)
  }
});

test('a face turned away from the sun: its bumps catch no sunlight either, also where the shadow map lets some through (a corner of brick glittered at every joint)', () => {
  const SC = { ...THREE.ShaderChunk }; installSkyChunks({ ShaderChunk: SC }, { A: ATMO, sunDir: g.sunDir, sunE: g.sunGround, msE: g.msGround });
  assert.match(THREE.ShaderChunk.normal_fragment_begin, /vec3 nonPerturbedNormal = normal;/, 'the name three.js has for the normal without bumps');
  assert.match(SC.normal_fragment_begin, /vec3 nonPerturbedNormal = normal;\s*#ifdef USE_NORMALMAP_TANGENTSPACE\s+#define SKY_FACE nonPerturbedNormal\s+#endif/, 'known to the lights only of materials with a normal map: leaves and grass turn their normals themselves');
  const m = SC.lights_fragment_begin.match(/#ifdef SKY_FACE\s+directLight\.color \*= (.+?);\s+#endif\s+RE_Direct\( directLight, geometryPosition, geometryNormal/); assert.ok(m, 'the light of the sun is weakened before it falls on the bumps');
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, light = new Function('dot', 'smoothstep', 'SKY_FACE', 'directLight', `return ${m[1]};`);
  const share = (deg) => { const a = (deg * Math.PI) / 180; return light(dot, smoothstep, [Math.sin(a), 0, Math.cos(a)], { direction: [1, 0, 0] }); };                             // deg: how far the face is turned towards the light
  for (const deg of [0, 1, 13, 45, 90]) assert.equal(share(deg), 1, `turned towards it by ${deg} degrees`);
  assert.ok(share(-12) < 0.05 && share(-20) === 0 && share(-90) === 0, `turned away: ${share(-12)}`); assert.ok(share(-2) > 0.8, 'without an edge where a round thing turns away');
});

test('cascades: nested, fixed while riding, grow with altitude', () => {
  assert.deepEqual(cascadeHalves('ride', 9000, 4000), RIDE_CASCADES);
  for (const [dist, agl] of [[10, 2], [600, 300], [3000, 900]]) {
    const h = cascadeHalves('flyover', dist, agl);
    assert.ok(h[0] < h[1] && h[1] < h[2]);
    assert.ok(h.every((x, k) => x >= RIDE_CASCADES[k]));
  }
  assert.ok(cascadeHalves('flyover', 3000, 900)[2] > cascadeHalves('flyover', 600, 300)[2]);
});

test('tone curves: monotone, bounded, AgX/Neutral/ACES selectable', () => {
  for (const name of ['agx', 'aces', 'neutral']) {
    let prev = -1;
    for (let x = 0; x <= 16; x += 0.125) {
      const y = toneMap(name, [x, x, x])[1];
      assert.ok(y >= prev - 1e-9 && y <= 1 + 1e-9, `${name} at ${x}`);
      prev = y;
    }
  }
  assert.ok(neutral([0.5, 0.3, 0.2])[0] > neutral([0.5, 0.3, 0.2])[2]); // hue kept below the knee
  assert.ok(agx([100, 100, 100]).every((v) => v > 0.9));
});

test('camera curve: monotone, bounded, greys stay grey, more contrast around mid-grey than linear', () => {
  let prev = -1;
  for (let x = 0; x <= 16; x += 0.0625) {
    const y = cameraCurve([x, x, x], 1);
    assert.ok(Math.abs(y[0] - y[2]) < 1e-6, `neutral at ${x}`); // no toe tint: shade greys stay grey
    assert.ok(y[1] >= prev - 1e-9 && y[1] <= 1 + 1e-9, `monotone/bounded at ${x}`);
    prev = y[1];
  }
  const lo = cameraCurve([0.09, 0.09, 0.09])[1], hi = cameraCurve([0.36, 0.36, 0.36])[1];
  assert.ok(hi / lo > 3.2, `local contrast ${hi / lo}`); // > linear's 4× / shoulder compression → ≥ ~3.2
  // saturation boost keeps hue order
  const c = cameraCurve([0.3, 0.2, 0.1]);
  assert.ok(c[0] > c[1] && c[1] > c[2]);
});

test('SHADOW_NEAR_LAYER: rendered by the near cascades only', async () => {
  const { createCascades } = await import('../src/world/sky/shadows.js');
  const { SHADOW_NEAR_LAYER, NEAR_CASCADES, SHADOW_LAYER } = await import('../src/world/sky/math.js');
  assert.ok(![0, SHADOW_LAYER, 6].includes(SHADOW_NEAR_LAYER));
  const camera = new THREE.PerspectiveCamera();
  const ctx = { THREE, renderer: { shadowMap: {} }, camera, scene: new THREE.Scene() };
  const cs = createCascades(ctx, { root: new THREE.Group(), dir: new THREE.Vector3(0.5, 0.6, 0.6).normalize(), color: 0xffffff, intensity: 1 });
  const probe = new THREE.Layers(); probe.set(SHADOW_NEAR_LAYER);
  cs.lights.forEach((l, k) => assert.equal(probe.test(l.shadow.camera.layers), k < NEAR_CASCADES, `cascade ${k}`));
  cs.setProxyMode(true);
  assert.equal(probe.test(cs.lights[cs.lights.length - 1].shadow.camera.layers), false);
  assert.ok(NEAR_CASCADES >= 1 && NEAR_CASCADES < cs.lights.length);
});

test('without shadows (light preset) the sun keeps its direction instead of shining from overhead', async () => {
  const { createCascades } = await import('../src/world/sky/shadows.js');
  const ctx = { THREE, renderer: { shadowMap: {} }, camera: new THREE.PerspectiveCamera(), focus: new THREE.Vector3(), state: 'ride' };
  const dir = new THREE.Vector3(...SUN), at = new THREE.Vector3(), to = new THREE.Vector3();
  const cs = createCascades(ctx, { root: new THREE.Group(), dir, color: 0xffffff, intensity: 1 });
  const seen = () => at.setFromMatrixPosition(cs.sun.matrixWorld).sub(to.setFromMatrixPosition(cs.sun.target.matrixWorld)).normalize();
  cs.setEnabled(true); cs.update(); cs.setEnabled(false); cs.update();
  assert.ok(seen().distanceTo(dir) < 1e-6, `sun at ${at.toArray()}`);
  const low = new THREE.Vector3(-0.6, 0.2, 0.3).normalize();
  cs.setDirection(low);
  assert.ok(seen().distanceTo(low) < 1e-6);
  assert.deepEqual(cs.lights.map((l) => l.visible), [true, false, false]);
});

test('sun and shade look like the photos: neutral sunlit road, blue shaded road, neutral shaded wall', async () => {
  // measured in photos of Lausanne (w15): sunlit asphalt 155/156/159, 141/140/136; shaded 40/49/72, 42/58/87, 67/78/91;
  // shaded stone façades 87/77/67, 53/54/59
  const { SKY } = await import('../src/world/sky/index.js');
  const { BOUNCE_TINT } = await import('../src/world/sky/chunks.js');
  const { toLight } = await import('../src/world/sky/atmosphere.js');
  const { POST_LOOK } = await import('../src/render/settings.js');
  const lum = (v) => 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  const sky0 = toLight(Array.from((await atmoP).skyIrradiance)), ls = lum(sky0), sun = toLight(g.sunGround);
  const sky = sky0.map((v) => ls + (v - ls) * SKY.envSkySaturation); // the env bake desaturates the sky
  const floorE = sun.map((e, i) => SKY.groundAlbedo * (e * s.y + sky0[i])); // light coming up from the env's sunlit ground
  // chunks.js cityAmbient: V = visible share of the sky, up = normal.y
  const ambient = (V, up) => sky.map((v, i) => {
    const ibl = v * (0.5 + 0.5 * up) + floorE[i] * (0.5 - 0.5 * up);
    const walls = SKY.bounceWall * (1 - V) * (0.3 + 0.7 * V), ground = SKY.bounceGround * (0.5 - 0.5 * up) * (0.45 + 0.55 * V);
    return ibl * (SKY.skyFloor + (1 - SKY.skyFloor) * V) + (walls + ground) * lum(sun) * BOUNCE_TINT[i];
  });
  const show = (E, alb, gain = 1) => displayColorWith('camera', E.map((e, i) => (alb * e * gain * POST_LOOK.white[i]) / Math.PI), SKY.exposure).map((v) => v * 255);
  const lit = (E, cos) => E.map((e, i) => e + sun[i] * cos);
  const road = show(lit(ambient(0.8, 1), s.y), 0.165), roadShade = show(ambient(0.6, 1), 0.165, 2), wallShade = show(ambient(0.6, 0), 0.45);
  assert.ok(Math.abs(road[2] / road[0] - 1) < 0.08, `sunlit road ${road.map(Math.round)}`);
  assert.ok(roadShade[2] / roadShade[0] > 1.12 && roadShade[2] / roadShade[0] < 1.8, `shaded road ${roadShade.map(Math.round)}`);
  assert.ok(roadShade[2] / roadShade[0] > wallShade[2] / wallShade[0] + 0.1, `shaded wall ${wallShade.map(Math.round)} is less blue than the road`);
  assert.ok(Math.abs(wallShade[2] / wallShade[0] - 1) < 0.15, `shaded wall ${wallShade.map(Math.round)}`);
  const ratio = (V) => lum(lit(ambient(V, 1), s.y)) / lum(ambient(V, 1));
  for (const V of [0.4, 0.6, 1]) assert.ok(ratio(V) > 4 && ratio(V) < 10, `sun/shade ${ratio(V)} at V ${V}`);
  for (const a of [0.5, 0.6, 0.7]) {
    const c = show(lit(ambient(0.8, 0), 1), a); // pale plaster facing the sun
    assert.ok(Math.max(...c) < 250 && Math.min(...c) > 185, `plaster ${a}: ${c.map(Math.round)}`);
  }
});

test('camera curve: shoulderPower 1 is the PBR Neutral hyperbola; < 1 rolls highlights off lower, shade untouched', async () => {
  const { CAMERA_CURVE } = await import('../src/world/sky/math.js');
  assert.equal(CAMERA_CURVE.shoulderPower, 1);
  const s = CAMERA_CURVE.shoulderStart, d = 1 - s;
  for (const peak of [0.6, 1, 1.9, 4]) {
    // grey input: contrast/saturation leave a neutral grey neutral, so the output is the shoulder of its luminance
    const L = 0.18 * Math.pow(peak / 0.18, CAMERA_CURVE.contrast);
    const want = L < s ? L : 1 - (d * d) / (L + d - s);
    assert.ok(Math.abs(cameraCurve([peak, peak, peak])[1] - want) < 1e-6, `peak ${peak}`);
    const soft = cameraCurve([peak, peak, peak], 1, { ...CAMERA_CURVE, shoulderPower: 0.8 })[1];
    assert.ok(L < s ? Math.abs(soft - want) < 1e-9 : soft < want, `soft ${peak}`);
  }
});
