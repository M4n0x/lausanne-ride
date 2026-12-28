// Lake Geneva water surface. Owner: water agent.
//
// One 60 km plane at CONFIG.lakeLevel, clipped in the fragment shader by signed-distance masks
// of the real shoreline (public/data/water/, see mask.js + pipeline/water/build_mask.py): 2 m on
// the core, 10 m on the horizon ring (±5.12 km), open water beyond (the far land covers it). Only
// the open lake and the harbour basins connected to it; inland hollows stay dry.
// Look (compared with photos of the lake): MeshStandardMaterial + onBeforeCompile (shader.js): wind ripples from one
// tileable texture (ripples.js), calmed in the sheltered harbour basins (wind fetch map, pipeline/water/build_fetch.py)
// and patched by gusts; what is too fine for a pixel stays as roughness. Half-resolution planar reflection of sky, Alps,
// clouds, trees, boats, quay walls, the Ouchy landmarks and a stand-in for the rest of the city (reflection.js, every
// second frame in the flyover; its haze is integrated from the water, not from the mirrored eye under the lake).
// Reflected rays leaving the mirror image use the sky-view LUT of ctx.atmosphere. Blue body, greener near the shore,
// turquoise on the beach shelf; camera → water haze via the fog chunks. Debug: ?norefl, ?waterdebug=1|2.
// API for other layers: ctx.layers.water.heightAt(x, z) / normalAt(x, z) / level / time (the longer wind
// waves, calm in the harbours — boats bob with them).
// Splash: 'player:splash' {x, z} → GPU particle burst (1 draw call while alive) + expanding ripple
// rings drawn inside the water shader (0 extra draw calls). Quay walls along the urban shore
// (quays.js, 1 draw call), open-air pools (pools.js, 2 within 900 m of one). Total: ≤ 5 draw calls.
import { loadWaterMask, WATER_EDGE, RING_EDGE, OPEN_SD } from './mask.js';
import { createQuayWalls } from './quays.js';
import { createPools } from './pools.js';
import { SHORE_FILE, quayEdges } from '../shore/layout.js';
import { createReflection } from './reflection.js';
import { RIPPLE_SIZE, buildRipples, seaState } from './ripples.js';
import { WATER_PARS, WATER_MAIN, WATER_COLOR, WATER_ROUGHNESS, WATER_LIGHT } from './shader.js';

const SIZE = 60000;          // plane size (m), fades into the fog
const MAX_RIPPLES = 4;
const RIPPLE_LIFE = 4.5;     // s
const SPLASH_LIFE = 1.6;     // s
const SPLASH_N = 420;        // particles per burst

export default {
  name: 'water',
  async load(ctx) {
    const { THREE, scene, config, events } = ctx;
    const lake = ctx.heightfield?.lakeLevel ?? config.lakeLevel;

    const root = new THREE.Group();
    root.name = 'layer:water';
    scene.add(root);

    // ------------------------------------------------------------------ mask texture
    const mask = await loadWaterMask(ctx.assets);
    function r8Texture(data, w, h) {
      const t = new THREE.DataTexture(data, w, h, THREE.RedFormat, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.generateMipmaps = false;
      t.colorSpace = THREE.NoColorSpace;
      t.needsUpdate = true;
      return t;
    }
    const maskTex = r8Texture(mask.data, mask.cols, mask.rows);
    const ring = mask.ring;
    // no ring data: a 1×1 "open water" texel (beyond the core everything is lake; land hides it)
    const ringTex = ring ? r8Texture(ring.data, ring.cols, ring.rows) : r8Texture(new Uint8Array([255]), 1, 1);
    // "near a quay wall" (8 m): opaque, deep-looking water at the walls
    const urban = mask.meta.urban ? { ...mask.meta.urban } : null;
    let urbanTex = r8Texture(new Uint8Array([0]), 1, 1);
    if (urban) {
      try {
        urbanTex = r8Texture(new Uint8Array(await ctx.assets.loadBinary(`water/${urban.file}`)), urban.cols, urban.rows);
      } catch (err) { console.warn('[water] urban mask', err); }
    }
    // wind fetch (8 m): sheltered harbour basins → calm water (pipeline/water/build_fetch.py)
    const fetchMeta = mask.meta.fetch ? { ...mask.meta.fetch } : null;
    let fetchData = null;
    let fetchTex = r8Texture(new Uint8Array([255]), 1, 1);
    if (fetchMeta) {
      try {
        fetchData = new Uint8Array(await ctx.assets.loadBinary(`water/${fetchMeta.file}`));
        fetchTex = r8Texture(fetchData, fetchMeta.cols, fetchMeta.rows);
      } catch (err) { console.warn('[water] fetch map', err); fetchData = null; }
    }
    const FETCH_UNIT = fetchMeta?.unit ?? 6;
    const enc = mask.meta.encoding;
    // wind ripples: slopes and their variance in half floats, averaged by the GPU (see ripples.js)
    const rippleData = Uint16Array.from(buildRipples(), THREE.DataUtils.toHalfFloat);
    const rippleTex = new THREE.DataTexture(rippleData, RIPPLE_SIZE, RIPPLE_SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    rippleTex.wrapS = rippleTex.wrapT = THREE.RepeatWrapping;
    rippleTex.magFilter = THREE.LinearFilter;
    rippleTex.minFilter = THREE.LinearMipmapLinearFilter;
    rippleTex.generateMipmaps = true;
    rippleTex.anisotropy = Math.min(ctx.quality?.preset === 'low' ? 4 : 16, ctx.renderer.capabilities.getMaxAnisotropy());
    rippleTex.needsUpdate = true;
    ctx.rippleTexture = rippleTex; // basins and fountains use the same ripples (pool.js)
    // ------------------------------------------------------------------ material
    const uniforms = {
      uTime: { value: 0 },
      uMask: { value: maskTex },
      // world (x, z) -> texel-centred uv
      uMaskXf: { value: new THREE.Vector4(mask.x0 - mask.res / 2, mask.z0 - mask.res / 2, 1 / (mask.res * mask.cols), 1 / (mask.res * mask.rows)) },
      uMaskDec: { value: new THREE.Vector2(255 / enc.scale, enc.offset / enc.scale) }, // sd = v01 * a − b
      uEdge: { value: WATER_EDGE },
      uRing: { value: ringTex },
      uRingXf: { value: ring ? new THREE.Vector4(ring.x0 - ring.res / 2, ring.z0 - ring.res / 2, 1 / (ring.res * ring.cols), 1 / (ring.res * ring.rows)) : new THREE.Vector4(0, 0, 0, 0) },
      uRingEdge: { value: RING_EDGE },
      uUrban: { value: urbanTex },
      uUrbanXf: { value: urban ? new THREE.Vector4(urban.x0 - urban.res / 2, urban.z0 - urban.res / 2, 1 / (urban.res * urban.cols), 1 / (urban.res * urban.rows)) : new THREE.Vector4(0, 0, 0, 0) },
      uFetch: { value: fetchTex },
      uRippleTex: { value: rippleTex },
      uFetchXf: { value: fetchData ? new THREE.Vector4(fetchMeta.x0 - fetchMeta.res / 2, fetchMeta.z0 - fetchMeta.res / 2, 1 / (fetchMeta.res * fetchMeta.cols), 1 / (fetchMeta.res * fetchMeta.rows)) : new THREE.Vector4(0, 0, 0, 0) },
      // wind towards the north-east (a light "vent" from the south-west), unit vector in (x, z)
      uWind: { value: new THREE.Vector2(0.78, -0.62).normalize() },
      // core grid extent (vertex positions), where the 2 m mask applies
      uCoreBox: { value: new THREE.Vector4(mask.x0, mask.z0, mask.x0 + (mask.cols - 1) * mask.res, mask.z0 + (mask.rows - 1) * mask.res) },
      // light coming back out of the water (linear reflectance): blue lake, greener near the shore, turquoise pebble shelf
      uDeep: { value: new THREE.Color().setRGB(0.0105, 0.054, 0.133, THREE.LinearSRGBColorSpace) },
      uGreen: { value: new THREE.Color().setRGB(0.016, 0.060, 0.080, THREE.LinearSRGBColorSpace) },
      uShallow: { value: new THREE.Color().setRGB(0.05, 0.15, 0.14, THREE.LinearSRGBColorSpace) },
      uFoam: { value: new THREE.Color().setRGB(0.75, 0.78, 0.78, THREE.LinearSRGBColorSpace) },
      uSkyZenith: { value: new THREE.Color(0x6f9fd4) },
      uSkyHorizon: { value: new THREE.Color(0xbcd3e6) },
      uSunDir: { value: new THREE.Vector3(-0.47, 0.5, 0.33).normalize() },
      uHasRefl: { value: 0 },
      uRefl: { value: null },
      uReflMatrix: { value: new THREE.Matrix4() },
      uReflPxPerRad: { value: 300 },
      // sky-view LUT of ctx.atmosphere (reflected rays that leave the mirror image)
      uHasSky: { value: 0 },
      uSkyLut: { value: null },
      uSkyScale: { value: new THREE.Vector3(1, 1, 1) },
      uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4(0, 0, -1e3, 0)) },
    };

    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      depthWrite: true,
      envMapIntensity: 1.0,
    });
    const qs = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    let skyGlsl = null; // ctx.atmosphere.skyViewGlsl once the sky layer published it
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      let defs = `#define MAX_RIPPLES ${MAX_RIPPLES}\n#define RIPPLE_LIFE ${RIPPLE_LIFE.toFixed(1)}\n#define OPEN_SD ${OPEN_SD.toFixed(1)}\n#define FETCH_UNIT ${FETCH_UNIT.toFixed(2)}\n`;
      if (skyGlsl) defs += '#define WATER_SKY_LUT\n';
      if (qs.get('waterdebug')) defs += `#define WATER_DEBUG ${Number(qs.get('waterdebug')) | 0}\n`;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWaterWorld;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${defs}${WATER_PARS.replace('WATER_SKY_GLSL', skyGlsl ?? '')}`)
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${WATER_MAIN}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${WATER_COLOR}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${WATER_ROUGHNESS}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`)
        .replace('#include <opaque_fragment>', `${WATER_LIGHT}\n#include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => `water-v7${skyGlsl ? '-lut' : ''}${qs.get('waterdebug') ?? ''}`;

    const geom = new THREE.PlaneGeometry(SIZE, SIZE, 48, 48).rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(geom, material);
    water.name = 'water:surface';
    water.position.set(0, lake, 0);
    water.receiveShadow = false;
    water.castShadow = false;
    water.renderOrder = -1; // first among transparents: later transparent things draw over it
    water.frustumCulled = false;
    root.add(water);

    // ------------------------------------------------------------------ quay walls
    let quays = null;
    if (mask.meta.quays) {
      try {
        const [file, shore] = await Promise.all([ctx.assets.loadBinary(`water/${mask.meta.quays.file}`), ctx.assets.loadJSON(SHORE_FILE).catch(() => null)]);
        quays = createQuayWalls(THREE, file, { lake, heightfield: ctx.heightfield, measured: mask.meta.quays.measured, edges: shore ? quayEdges(shore) : [] });
        quays.loadStone(ctx);
        quays.mesh.receiveShadow = !!ctx.quality?.shadows;
        quays.mesh.name = 'water:quays';
        scene.add(quays.mesh); // own scene child: the reflection pass keeps it
      } catch (err) { console.warn('[water] quay walls', err); }
    }

    // ------------------------------------------------------------------ open-air pools (w24): water and copings, 2 draw calls near one
    const pools = createPools(ctx);
    root.add(pools.root);

    // ------------------------------------------------------------------ splash particles
    const pos = new Float32Array(SPLASH_N * 3);
    const vel = new Float32Array(SPLASH_N * 3);
    const seed = new Float32Array(SPLASH_N * 2);
    for (let k = 0; k < SPLASH_N; k++) {
      const a = Math.random() * Math.PI * 2;
      const core = k < SPLASH_N * 0.45; // tall central column vs. wide crown
      const hs = core ? 0.3 + Math.random() * 1.4 : 1.8 + Math.random() * 2.6;
      const vs = core ? 4.5 + Math.random() * 4.5 : 2.2 + Math.random() * 3.0;
      vel[k * 3] = Math.cos(a) * hs; vel[k * 3 + 1] = vs; vel[k * 3 + 2] = Math.sin(a) * hs;
      pos[k * 3] = Math.cos(a) * 0.4 * Math.random(); pos[k * 3 + 2] = Math.sin(a) * 0.4 * Math.random();
      seed[k * 2] = Math.random() * 0.12;          // start delay
      seed[k * 2 + 1] = 0.5 + Math.random();       // size factor
    }
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    pg.setAttribute('aVel', new THREE.BufferAttribute(vel, 3));
    pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
    pg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 12);
    const splashUniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uAge: { value: 99 },
      uScale: { value: 1 },
      uColor: { value: new THREE.Color(0xf2f7fa) },
    }]);
    const splashMat = new THREE.ShaderMaterial({
      uniforms: splashUniforms,
      fog: true,
      transparent: true,
      depthWrite: false,
      vertexShader: `
attribute vec3 aVel; attribute vec2 aSeed;
uniform float uAge, uScale;
varying float vAlpha;
#include <fog_pars_vertex>
void main() {
  float t = max(uAge - aSeed.x, 0.0);
  vec3 p = position + aVel * t + vec3(0.0, -4.9 * t * t, 0.0);
  p.y = max(p.y, 0.0);
  vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  float life = clamp(1.0 - uAge / ${SPLASH_LIFE.toFixed(2)}, 0.0, 1.0);
  vAlpha = life * smoothstep(0.0, 0.35, p.y) * (uAge > aSeed.x ? 1.0 : 0.0);
  gl_PointSize = clamp(uScale * aSeed.y * (0.13 + 0.12 * t) / max(-mvPosition.z, 0.1), 1.0, 48.0);
  #include <fog_vertex>
}`,
      fragmentShader: `
uniform vec3 uColor;
varying float vAlpha;
#include <fog_pars_fragment>
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = dot(c, c);
  if (r > 0.25) discard;
  gl_FragColor = vec4(uColor, vAlpha * smoothstep(0.25, 0.05, r) * 0.9);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
    });
    const splash = new THREE.Points(pg, splashMat);
    splash.name = 'water:splash';
    splash.visible = false;
    splash.renderOrder = 2;
    root.add(splash);

    let rippleIdx = 0;
    let time = 0;
    function addRipple(x, z, strength = 1, delay = 0) {
      uniforms.uRipples.value[rippleIdx].set(x, z, time + delay, strength);
      rippleIdx = (rippleIdx + 1) % MAX_RIPPLES;
    }
    function onSplash(e) {
      if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) return;
      splash.position.set(e.x, lake, e.z);
      splashUniforms.uAge.value = 0;
      splash.visible = true;
      addRipple(e.x, e.z, 1.0, 0);
      addRipple(e.x, e.z, 0.6, 0.45);
    }
    const off = events?.on?.('player:splash', onSplash);

    // ------------------------------------------------------------------ per-frame
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    function syncSky() {
      const atmo = ctx.atmosphere;
      if (atmo?.skyViewGlsl && atmo.skyViewTexture) {
        if (!skyGlsl) { skyGlsl = atmo.skyViewGlsl; material.needsUpdate = true; }
        uniforms.uSkyLut.value = atmo.skyViewTexture;
        uniforms.uSkyScale.value.copy(atmo.lightScale);
        uniforms.uHasSky.value = 1;
      } else uniforms.uHasSky.value = 0;
      if (scene.fog?.color) uniforms.uSkyHorizon.value.copy(scene.fog.color);
      else if (scene.background?.isColor) uniforms.uSkyHorizon.value.copy(scene.background);
      if (scene.background?.isColor) {
        uniforms.uSkyZenith.value.copy(scene.background).multiplyScalar(0.78);
        uniforms.uSkyZenith.value.b = Math.min(1, uniforms.uSkyZenith.value.b * 1.12);
      }
      const sun = ctx.sun;
      if (sun) {
        sun.getWorldPosition(tmpA);
        if (sun.target) sun.target.getWorldPosition(tmpB); else tmpB.set(0, 0, 0);
        tmpA.sub(tmpB);
        if (tmpA.lengthSq() > 1e-6) uniforms.uSunDir.value.copy(tmpA.normalize());
      }
      if (atmo?.sunDir) uniforms.uSunDir.value.copy(atmo.sunDir);
    }
    syncSky();

    // the plane follows the camera in 1 km steps so it always reaches the horizon
    function follow() {
      const c = ctx.camera.position;
      water.position.x = Math.round(c.x / 1000) * 1000;
      water.position.z = Math.round(c.z / 1000) * 1000;
    }
    follow();

    // ------------------------------------------------------------------ planar reflection
    // ?norefl disables it (A/B, weak GPUs); quality 'low' renders it at a third of the resolution.
    let reflection = null;
    if (!qs.has('norefl')) {
      reflection = createReflection(ctx, { lake, scale: ctx.quality?.preset === 'low' ? 0.33 : 0.5 });
      uniforms.uRefl.value = reflection.texture;
      // the city stand-in is a post-`ready` download
      const startProxy = () => reflection.loadProxy().catch((err) => console.warn('[water] reflection proxy', err));
      if (ctx.state && ctx.state !== 'loading') startProxy();
      else {
        const offState = events?.on?.('state', ({ from }) => {
          if (from === 'loading') { offState?.(); startProxy(); }
        });
      }
    }
    // The mirror pass is worth its 2-3 ms only where water shows: an occlusion query around the water draw (depth
    // test and shoreline discard included) says whether any pixel of the lake is on screen.
    const gl = ctx.renderer.getContext();
    const HIDDEN_FRAMES = 10; // this many answers without water before the pass stops
    let hiddenFor = 0, occl = null, occlActive = false;
    water.onBeforeRender = () => {
      if (!reflection || occl) return;
      occl = gl.createQuery(); occlActive = true;
      gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, occl);
    };
    water.onAfterRender = () => {
      if (occlActive) { gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); occlActive = false; }
    };
    const pollWater = () => {
      if (!occl || !gl.getQueryParameter(occl, gl.QUERY_RESULT_AVAILABLE)) return;
      hiddenFor = gl.getQueryParameter(occl, gl.QUERY_RESULT) ? 0 : hiddenFor + 1;
      gl.deleteQuery(occl); occl = null;
    };
    let frameNo = 0;
    // after every layer's update (boats bob, flyover camera moved), before the main render
    const offUpdate = ctx.addUpdate?.(() => {
      if (!reflection) return;
      frameNo++;
      pollWater();
      if (hiddenFor > HIDDEN_FRAMES) { uniforms.uHasRefl.value = 0; return; } // sky fallback for the 1-2 frames it takes to come back
      // the flyover may refresh every second frame (budget)
      if (ctx.state === 'flyover' && (frameNo & 1) && uniforms.uHasRefl.value) return;
      const ok = reflection.render(ctx.camera);
      uniforms.uHasRefl.value = ok ? 1 : 0;
      if (ok) {
        uniforms.uReflMatrix.value.copy(reflection.matrix);
        // mirror-image pixels per radian (vertical), for the roughness spread of the reflection taps
        uniforms.uReflPxPerRad.value = reflection.texture.image.height / (ctx.camera.fov * Math.PI / 180);
      }
    });

    /** Sea-state factor (ripples.js seaState): 0.16 in a sheltered basin … 1 on the open lake, as in the shader. */
    function roughAt(x, z) {
      if (!fetchData) return 1;
      const i = Math.round((x - fetchMeta.x0) / fetchMeta.res), j = Math.round((z - fetchMeta.z0) / fetchMeta.res);
      if (i < 0 || j < 0 || i >= fetchMeta.cols || j >= fetchMeta.rows) return 1;
      return seaState(fetchData[j * fetchMeta.cols + i] * FETCH_UNIT);
    }
    /**
     * Wave elevation (m, absolute) at (x, z): the longer wind waves of the shader (9 m, 3.2 m, 1.5 m trains
     * travelling downwind at their phase speed), scaled by the local sea state — for boats / props.
     */
    const wind = uniforms.uWind.value;
    function heightAt(x, z, t = time) {
      const u = x * wind.x + z * wind.y, v = -x * wind.y + z * wind.x;
      const r = roughAt(x, z);
      return lake + r * (
        0.032 * Math.sin(0.698 * (u - 3.75 * t) + 0.18 * v)
        + 0.011 * Math.sin(1.96 * (0.93 * u + 0.37 * v - 2.24 * t) + 1.3)
        + 0.006 * Math.sin(4.19 * (0.9 * u - 0.43 * v - 1.53 * t) + 4.1));
    }
    /** Surface normal of that swell (for boat pitch/roll). */
    function normalAt(x, z, out = new THREE.Vector3(), t = time) {
      const e = 0.5;
      const dx = (heightAt(x + e, z, t) - heightAt(x - e, z, t)) / (2 * e);
      const dz = (heightAt(x, z + e, t) - heightAt(x, z - e, t)) / (2 * e);
      return out.set(-dx, 1, -dz).normalize();
    }

    return {
      level: lake,
      heightAt,
      normalAt,
      get time() { return time; },
      get reflection() { return reflection; },
      /** False while no pixel of the lake is on screen (the mirror pass rests). */
      get inView() { return hiddenFor <= HIDDEN_FRAMES; },
      mask,
      object3D: root,
      isWater: mask.isWater,
      splash: (x, z) => onSplash({ x, z }),
      update(dt) {
        time += dt;
        uniforms.uTime.value = time;
        syncSky();
        follow();
        pools.update();
        if (splash.visible) {
          splashUniforms.uAge.value += dt;
          // point size scaled to the viewport (world size ≈ 0.35 m per unit)
          splashUniforms.uScale.value = ctx.renderer.domElement.height * ctx.camera.projectionMatrix.elements[5] * 0.5;
          if (splashUniforms.uAge.value > SPLASH_LIFE) splash.visible = false;
        }
      },
      dispose() {
        offUpdate?.();
        reflection?.dispose();
        pools.dispose();
        if (typeof off === 'function') off();
        else events?.off?.('player:splash', onSplash);
        scene.remove(root);
        if (quays) scene.remove(quays.mesh);
        geom.dispose(); material.dispose(); maskTex.dispose(); fetchTex.dispose(); rippleTex.dispose(); ringTex.dispose(); urbanTex.dispose(); quays?.dispose(); pg.dispose(); splashMat.dispose();
      },
    };
  },
};
