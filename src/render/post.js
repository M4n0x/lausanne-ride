// Post-processing chain — owner: post agent.
//
//   scene → HDR target (RGBA16F, MSAA, float depth texture: works with reversedDepthBuffer)
//         → GTAO at half resolution on that depth (normals from depth); the same samples bring the light that bounces
//           between surfaces (from a quarter-size copy of the scene) → 4×4 depth-aware blur
//         → sunlit haze at quarter resolution, once the sun is low: through the sun's own shadow maps
//         → bloom: Karis-averaged 13-tap prefilter + soft threshold, dual-filter mip chain
//         → one full-res pass: AO and bounce (joint-bilateral upsample) · haze · bloom · sun glare → exposure → shade,
//           sensor curve and colours as in photos of the town (or another renderer.toneMapping: ?tm=) → sRGB → vignette,
//           grain, dither → canvas. A second variant of it (LENS) is the camera on the helmet: bent lens, colour
//           fringes, motion blur. The look follows the sun from POST_LOOK to POST_EVENING (settings.js).
//
// ctx.post (created in main.js before the layers load):
//   enabled        false with ?nopost (or when float render targets are missing) → plain renderer.render
//   hdr            true when materials render into scene-linear HDR: three then applies NO tone mapping,
//                  sRGB encoding nor display-space fog in the materials (fog colours must be HDR radiance)
//   depthTexture   the resolved scene depth (FloatType; reversed-Z when renderer reversed depth is on).
//                  Holds the last rendered frame; null when disabled.
//   preset         'low' | 'medium' | 'high'; setPreset(name)
//   look, evening  live-tweakable look parameters (copies of POST_LOOK, POST_EVENING)
//   stats          { passes, gpu: { scene, post } (ms, with ?postprof) }
//   render(scene, camera), withSceneTarget(fn) (compile shader variants for the HDR target)
import {
  WebGLRenderTarget, DepthTexture, Mesh, PlaneGeometry, FloatType, HalfFloatType, RGBAFormat, LinearFilter, LinearMipmapNearestFilter, NearestFilter,
  RawShaderMaterial, GLSL3, Vector2, Vector3, Vector4, Matrix4, RedFormat, AdditiveBlending, NormalBlending, NoBlending, ColorManagement, SRGBTransfer,
  LinearToneMapping, ReinhardToneMapping, CineonToneMapping, ACESFilmicToneMapping, AgXToneMapping,
  NeutralToneMapping, CustomToneMapping,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { POST_PRESETS, POST_LOOK, POST_EVENING, POST_HELMET, HELMET_LENS, DENSE_RATIO, settingsFor, halfSize, bloomChain, mixLook, curveOf } from './settings.js';
import { FS_VERT, DISTANCE_FRAG, SOURCE_FRAG, GTAO_FRAG, AIR_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, BLOOM_DOWN_FRAG, BLOOM_UP_FRAG, FINAL_FRAG, METER_FRAG } from './shaders.js';

const TONE_DEFINES = new Map([
  [LinearToneMapping, 'LINEAR_TONE_MAPPING'], [ReinhardToneMapping, 'REINHARD_TONE_MAPPING'],
  [CineonToneMapping, 'CINEON_TONE_MAPPING'], [ACESFilmicToneMapping, 'ACES_FILMIC_TONE_MAPPING'],
  [AgXToneMapping, 'AGX_TONE_MAPPING'], [NeutralToneMapping, 'NEUTRAL_TONE_MAPPING'],
  [CustomToneMapping, 'CUSTOM_TONE_MAPPING'],
]);

function mat(frag, uniforms, extra = {}) {
  return new RawShaderMaterial({
    vertexShader: FS_VERT, fragmentShader: frag, uniforms, glslVersion: GLSL3,
    depthTest: false, depthWrite: false, blending: NoBlending, ...extra,
  });
}

/**
 * @param {import('three').WebGLRenderer} renderer
 * @param {{ enabled?: boolean, preset?: string, profile?: boolean, sun?: () => import('three').Object3D|null, world?: () => object }} opts
 *   world: what else the picture depends on, looked up each frame: { atmosphere (late, sunDir, sunIlluminance, cascades), player, state }
 */
export function createPost(renderer, opts = {}) {
  const gl = renderer.getContext();
  const floatOK = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const reversed = () => !!renderer.state?.buffers?.depth?.getReversed?.();

  const post = {
    enabled: opts.enabled !== false && floatOK,
    get hdr() { return post.enabled; },
    preset: POST_PRESETS[opts.preset] ? opts.preset : 'high',
    settings: null,
    look: { ...POST_LOOK }, evening: { ...POST_EVENING },
    depthTexture: null,
    colorTexture: null,
    stats: { passes: 0, gpu: { scene: null, post: null }, size: [0, 0] },
    profile: !!opts.profile,
    debug: null, // 'ao' | 'bounce' | 'bloom' | 'hdr': show that instead of the frame
    sun: opts.sun || (() => null),
    render, setPreset, withSceneTarget, thumbnail, warm, dispose,
  };
  post.settings = settingsFor(post.preset, renderer.getPixelRatio());
  let dense = renderer.getPixelRatio() >= DENSE_RATIO;
  if (!floatOK && opts.enabled !== false) console.warn('[post] no float colour buffers: post-processing off');

  // ---------------------------------------------------------------- targets
  let W = 0, H = 0, sceneRT = null, distRT = null, sourceRT = null, aoRT = null, aoBlurRT = null, airRT = null, airBlurRT = null, bloomRTs = [];
  const halfTarget = (w, h, format) => new WebGLRenderTarget(w, h, {
    type: HalfFloatType, format, depthBuffer: false, stencilBuffer: false,
    minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false,
  });

  function sceneTarget(w, h) {
    const depth = new DepthTexture(w, h, FloatType); // DEPTH_COMPONENT32F: the precision reversed-Z wants
    depth.minFilter = depth.magFilter = NearestFilter;
    return new WebGLRenderTarget(w, h, {
      type: HalfFloatType, format: RGBAFormat, samples: Math.min(post.settings.samples, renderer.capabilities.maxSamples || 4),
      depthBuffer: true, stencilBuffer: false, depthTexture: depth,
      minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false,
    });
  }

  function buildSceneTarget() {
    sceneRT?.dispose();
    sceneRT?.depthTexture?.dispose();
    sceneRT = sceneTarget(W, H);
    sceneRT.texture.name = 'post:scene';
    post.depthTexture = sceneRT.depthTexture;
    post.colorTexture = sceneRT.texture;
  }

  function resize(w, h) {
    if ((renderer.getPixelRatio() >= DENSE_RATIO) !== dense) { // dynamic resolution crossed the density limit
      dense = !dense;
      post.settings = settingsFor(post.preset, renderer.getPixelRatio());
      applyAODefines();
    }
    W = w; H = h;
    buildSceneTarget();
    const [hw, hh] = halfSize(w, h);
    const [qw, qh] = halfSize(hw, hh);
    for (const rt of [distRT, sourceRT, aoRT, aoBlurRT, airRT, airBlurRT]) rt?.dispose();
    distRT = halfTarget(hw, hh, RedFormat);
    distRT.texture.type = gl.getExtension('EXT_color_buffer_float') ? FloatType : HalfFloatType;
    distRT.texture.minFilter = distRT.texture.magFilter = NearestFilter;
    sourceRT = halfTarget(qw, qh, RGBAFormat);
    sourceRT.texture.generateMipmaps = true; sourceRT.texture.minFilter = LinearMipmapNearestFilter;
    aoRT = halfTarget(hw, hh, RGBAFormat);
    aoBlurRT = halfTarget(hw, hh, RGBAFormat);
    airRT = halfTarget(qw, qh, RedFormat);
    airBlurRT = halfTarget(qw, qh, RedFormat);
    for (const rt of bloomRTs) rt.dispose();
    bloomRTs = bloomChain(w, h, post.settings.bloomLevels).map(([bw, bh]) => halfTarget(bw, bh, RGBAFormat));
    post.stats.size = [w, h];
  }

  // ---------------------------------------------------------------- materials
  const depthUniforms = () => ({ tDepth: { value: null }, uProj: { value: new Vector4() }, uClip: { value: new Vector3() } });
  const sourceMat = mat(SOURCE_FRAG, { tColor: { value: null }, uTexel: { value: new Vector2() } });
  const distMat = mat(DISTANCE_FRAG, { ...depthUniforms(), uFull: { value: new Vector2() } });
  const aoMat = mat(GTAO_FRAG, {
    ...depthUniforms(), tDist: { value: null }, tSource: { value: null }, uFull: { value: new Vector2() }, uRadius: { value: new Vector3() }, uParams: { value: new Vector3() }, uBounce: { value: new Vector4() },
  });
  const blurMat = mat(AO_BLUR_FRAG, { tIn: { value: null }, tDist: { value: null }, uSize: { value: new Vector4() } });
  const airMat = mat(AIR_FRAG, {
    ...depthUniforms(), tDist: { value: null }, tShadow0: { value: null }, tShadow1: { value: null }, uShadow0: { value: new Matrix4() }, uShadow1: { value: new Matrix4() },
    uCamWorld: { value: new Matrix4() }, uFull: { value: new Vector2() }, uAir: { value: new Vector2() },
  });
  const preMat = mat(BLOOM_PREFILTER_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: new Vector3() } });
  const downMat = mat(BLOOM_DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() } });
  const upMat = mat(BLOOM_UP_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uWeight: { value: 1 } },
    { blending: AdditiveBlending, transparent: true });
  // exposure meter: 1×1, blended over time (alpha = rate), read by the final pass
  const meterMat = mat(METER_FRAG, { ...depthUniforms(), tColor: { value: null }, uRate: { value: 1 } }, { blending: NormalBlending, transparent: true });
  const meterRT = halfTarget(1, 1, RGBAFormat);
  let meterT = 0; // ms, last reading
  const finalMat = mat(FINAL_FRAG, {
    ...depthUniforms(), tColor: { value: null }, tDist: { value: null }, tLight: { value: null }, tAir: { value: null }, tBloom: { value: null }, tGlare: { value: null },
    uFull: { value: new Vector2() }, uHalf: { value: new Vector2() }, uQuarter: { value: new Vector2() },
    uAO: { value: new Vector4() }, uBloom: { value: new Vector3() }, uSun: { value: new Vector4() }, uAirLight: { value: new Vector4() }, uSunView: { value: new Vector3() },
    tMeter: { value: meterRT.texture }, uMeter: { value: new Vector4() }, uGain: { value: new Vector2() }, uWhite: { value: new Vector3(1, 1, 1) },
    uShade: { value: new Vector4() }, uCurve: { value: new Vector4() }, uTone: { value: new Vector4() }, uColour: { value: new Vector4() },
    uCool: { value: new Vector3() }, uWarm: { value: new Vector3() }, uGrain: { value: new Vector2() }, uSharpen: { value: 0 },
    uDebug: { value: 0 }, toneMappingExposure: { value: 1 },
    uLens: { value: new Vector3() }, uCamWorld: { value: new Matrix4() }, uPrevVP: { value: new Matrix4() }, uRiderInv: { value: new Matrix4() }, uRiderPrev: { value: new Matrix4() },
  });
  const lensMat = mat(FINAL_FRAG, finalMat.uniforms); // the camera on the helmet
  const quad = new FullScreenQuad(null);
  const materials = [distMat, sourceMat, aoMat, blurMat, airMat, preMat, downMat, upMat, finalMat, lensMat, meterMat];
  let toneKey = null;

  const aoDefines = (s) => ({ AO_SLICES: s.aoSlices, AO_STEPS: s.aoSteps });
  function applyAODefines() {
    aoMat.defines = aoDefines(post.settings);
    aoMat.needsUpdate = true;
  }
  applyAODefines();
  post._debug = { finalMat, lensMat, aoMat, airMat, get targets() { return { sceneRT, distRT, sourceRT, aoRT, aoBlurRT, airRT, airBlurRT, bloomRTs }; } };

  function setPreset(name) {
    if (!POST_PRESETS[name]) return;
    const prev = post.settings;
    post.preset = name;
    post.settings = settingsFor(name, renderer.getPixelRatio());
    applyAODefines();
    if (W && (prev.samples !== post.settings.samples || prev.bloomLevels !== post.settings.bloomLevels)) resize(W, H);
  }

  function syncTone() {
    const key = `${renderer.toneMapping}|${renderer.outputColorSpace}`;
    if (key === toneKey) return;
    toneKey = key;
    finalMat.defines = {};
    if (ColorManagement.getTransfer(renderer.outputColorSpace) === SRGBTransfer) finalMat.defines.SRGB_TRANSFER = '';
    const def = TONE_DEFINES.get(renderer.toneMapping);
    if (def) finalMat.defines[def] = '';
    lensMat.defines = { ...finalMat.defines, LENS: '' };
    finalMat.needsUpdate = lensMat.needsUpdate = true;
  }

  /**
   * Link the chain's programs ahead (core/warm.js), also the ones of the other presets and densities: the dynamic
   * resolution switches between them while riding.
   */
  const spare = []; // keeps their programs alive
  function warm(w) {
    if (!post.enabled) return;
    const mesh = (m) => new Mesh(new PlaneGeometry(2, 2), m);
    syncTone();
    const chain = { target: meterRT };
    w.precompile([distMat, sourceMat, aoMat, blurMat, airMat, preMat, downMat, upMat, meterMat].map(mesh), chain);
    w.precompile([mesh(finalMat), mesh(lensMat)], { target: null, canvas: true });
    const seen = new Set([JSON.stringify(aoMat.defines)]);
    for (const name of Object.keys(POST_PRESETS)) for (const ratio of [1, 2]) {
      const defines = aoDefines(settingsFor(name, ratio)), key = JSON.stringify(defines);
      if (seen.has(key)) continue;
      seen.add(key);
      const m = mat(GTAO_FRAG, aoMat.uniforms);
      m.defines = defines;
      spare.push(m);
    }
    w.precompile(spare.map(mesh), chain);
  }

  function draw(material, target, key) {
    const q = key ? timeBegin() : null;
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
    post.stats.passes++;
    if (q) timeEnd(q, key);
  }

  // ---------------------------------------------------------------- GPU timing (?postprof)
  const timer = post.profile ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const pending = [];
  // One query per pass (passes run one after another, so they never nest). Each key keeps its last 60
  // samples; stats.gpu[key] is their minimum, robust to other GPU clients time-slicing ours.
  const samples = {};
  function timeBegin() {
    if (!timer || pending.length > 64) return null;
    const q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); return q;
  }
  function timeEnd(q, key) { gl.endQuery(timer.TIME_ELAPSED_EXT); pending.push({ q, key }); }
  function pollTimers() {
    const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
    while (pending.length && gl.getQueryParameter(pending[0].q, gl.QUERY_RESULT_AVAILABLE)) {
      const { q, key } = pending.shift();
      if (!disjoint) {
        const arr = (samples[key] ||= []);
        arr.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        if (arr.length > 60) arr.shift();
        post.stats.gpu[key] = +Math.min(...arr).toFixed(3);
      }
      gl.deleteQuery(q);
    }
    const g = post.stats.gpu;
    g.post = +Object.keys(samples).filter((k) => k !== 'scene').reduce((t, k) => t + (g[k] || 0), 0).toFixed(3);
  }
  post.resetTimers = () => { for (const k in samples) delete samples[k]; post.stats.gpu = { scene: null, post: null }; };

  // ---------------------------------------------------------------- frame
  const size = new Vector2();
  const sunV = new Vector3();
  const tmpV = new Vector3();

  function setDepthUniforms(u, camera) {
    const e = camera.projectionMatrix.elements;
    u.tDepth.value = sceneRT.depthTexture;
    u.uProj.value.set(e[0], e[5], e[8], e[9]);
    u.uClip.value.set(camera.near, camera.far, reversed() ? 1 : 0);
  }

  // ---- the camera on the helmet: how it and the rider have moved since the last frame
  const looks = {}; // POST_LOOK for now
  const shutter = { t: 0, vp: new Matrix4(), rider: new Matrix4(), eye: new Vector3() };
  function followCamera(camera, { player, state }, lens, now) {
    const u = finalMat.uniforms, rider = player?.object3D, dt = (now - shutter.t) / 1000;
    const vp = u.uCamWorld.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), eye = tmpV.setFromMatrixPosition(camera.matrixWorld);
    rider?.updateMatrixWorld();
    const cut = !shutter.t || dt > 0.25 || eye.distanceTo(shutter.eye) > 6; // the first frame, after a pause, after a jump
    u.uPrevVP.value.copy(cut ? vp : shutter.vp);
    if (rider) { u.uRiderInv.value.copy(rider.matrixWorld).invert(); u.uRiderPrev.value.copy(cut ? rider.matrixWorld : shutter.rider); shutter.rider.copy(rider.matrixWorld); }
    else u.uRiderInv.value.elements.fill(0); // nobody: never inside the rider's box
    shutter.vp.copy(vp); shutter.eye.copy(eye); shutter.t = now;
    u.uCamWorld.value.copy(camera.matrixWorld);
    u.uLens.value.set(HELMET_LENS.bend * lens, HELMET_LENS.fringe * lens, state === 'ride' ? Math.min(1.6, HELMET_LENS.shutter / Math.max(dt, 0.004)) * lens : 0);
  }

  function withSceneTarget(fn) {
    // Shader variants differ between canvas (tone mapped, sRGB) and render-target (linear) output: compile
    // for the target the scene is really drawn into.
    if (!post.enabled) return fn();
    renderer.getDrawingBufferSize(size);
    if (!sceneRT || size.x !== W || size.y !== H) resize(size.x, size.y);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(sceneRT);
    try { return fn(); } finally { renderer.setRenderTarget(prev); }
  }

  /** A tiny target of the scene target's kind, for draws nobody sees (core/warm.js). null: the canvas itself. */
  let thumb = null;
  function thumbnail() {
    if (!post.enabled) return null;
    if (thumb?.samples !== Math.min(post.settings.samples, renderer.capabilities.maxSamples || 4)) {
      thumb?.depthTexture.dispose(); thumb?.dispose();
      thumb = sceneTarget(4, 4);
    }
    return thumb;
  }

  function render(scene, camera) {
    if (!post.enabled) {
      if (timer) pollTimers();
      const q = timeBegin();
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
      if (q) timeEnd(q, 'scene');
      return;
    }
    renderer.getDrawingBufferSize(size);
    if (!sceneRT || size.x !== W || size.y !== H) resize(size.x, size.y);
    if (timer) pollTimers();
    const s = post.settings, world = opts.world?.() ?? {}, sky = world.atmosphere, lens = world.player?.cameraRig?.lens ?? 0;
    const L = mixLook(looks, post.look, post.evening, sky?.late ?? 0);
    if (lens) mixLook(L, L, POST_HELMET, lens);

    // 1. scene → HDR target
    const q = timeBegin();
    renderer.setRenderTarget(sceneRT);
    renderer.render(scene, camera);
    if (q) timeEnd(q, 'scene');

    const info = renderer.info.render;
    const keep = { calls: info.calls, triangles: info.triangles, points: info.points, lines: info.lines };
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    post.stats.passes = 0;

    // 2. ambient occlusion and bounce light
    const aoOn = s.ao && L.aoStrength > 0, bounceOn = aoOn && s.bounce && L.bounce > 0;
    const blur = (from, to, n, key) => {
      blurMat.uniforms.tIn.value = from.texture;
      blurMat.uniforms.tDist.value = distRT.texture;
      blurMat.uniforms.uSize.value.set(from.width, from.height, n, L.aoPower);
      draw(blurMat, to, key);
    };
    const shadows = s.air && L.air > 0.005 && sky?.cascades?.enabled ? [1, 2].map((i) => sky.cascades.lights[i]?.shadow) : [];
    const airOn = shadows.length === 2 && shadows.every((x) => x?.map?.depthTexture);
    if (aoOn || airOn) {
      setDepthUniforms(distMat.uniforms, camera);
      distMat.uniforms.uFull.value.set(W, H);
      draw(distMat, distRT, 'distance');
    }
    if (bounceOn) {
      sourceMat.uniforms.tColor.value = sceneRT.texture;
      sourceMat.uniforms.uTexel.value.set(1 / W, 1 / H);
      draw(sourceMat, sourceRT, 'source');
    }
    if (aoOn) {
      const u = aoMat.uniforms;
      setDepthUniforms(u, camera);
      u.tDist.value = distRT.texture;
      u.tSource.value = sourceRT.texture;
      u.uFull.value.set(W, H);
      u.uRadius.value.set(L.aoRadius, L.aoRadiusPerMetre, L.aoRadiusMax);
      u.uParams.value.set(L.aoMaxPixels * (H / 1080), L.aoFadeStart, L.aoFadeEnd);
      u.uBounce.value.set(L.bounceRadius, L.bounceRadiusPerMetre, L.bounceMaxPixels * (H / 1080), bounceOn ? L.bounceFadeEnd : 0);
      draw(aoMat, aoRT, 'ao');
      blur(aoRT, aoBlurRT, 1, 'aoBlur');
    }

    // … and the sunlit haze
    if (airOn) {
      const u = airMat.uniforms;
      setDepthUniforms(u, camera);
      u.tShadow0.value = shadows[0].map.depthTexture; u.tShadow1.value = shadows[1].map.depthTexture;
      u.uShadow0.value.copy(shadows[0].matrix); u.uShadow1.value.copy(shadows[1].matrix);
      u.tDist.value = distRT.texture;
      u.uCamWorld.value.copy(camera.matrixWorld);
      u.uFull.value.set(W, H);
      u.uAir.value.set(L.airDensity, L.airReach);
      draw(airMat, airRT, 'air');
      blur(airRT, airBlurRT, 2, 'airBlur');
    }

    // 3. bloom
    const bloomOn = s.bloom && L.bloomStrength > 0 && bloomRTs.length > 1;
    if (bloomOn) {
      preMat.uniforms.tSrc.value = sceneRT.texture;
      preMat.uniforms.uTexel.value.set(1 / W, 1 / H);
      preMat.uniforms.uThreshold.value.set(L.bloomThreshold, L.bloomKnee, renderer.toneMappingExposure);
      draw(preMat, bloomRTs[0], 'bloomPre');
      for (let i = 1; i < bloomRTs.length; i++) {
        const src = bloomRTs[i - 1];
        downMat.uniforms.tSrc.value = src.texture;
        downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        draw(downMat, bloomRTs[i], `bloomDown${i}`);
      }
      for (let i = bloomRTs.length - 1; i > 0; i--) {
        const src = bloomRTs[i];
        upMat.uniforms.tSrc.value = src.texture;
        upMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
        upMat.uniforms.uWeight.value = L.bloomRadius;
        draw(upMat, bloomRTs[i - 1], `bloomUp${i}`);
      }
    }

    // 4. exposure meter
    const now = performance.now();
    setDepthUniforms(meterMat.uniforms, camera);
    meterMat.uniforms.tColor.value = sceneRT.texture;
    meterMat.uniforms.uRate.value = meterT ? 1 - Math.exp(-(now - meterT) / 1000 / L.meterSeconds) : 1;
    meterT = now;
    draw(meterMat, meterRT, 'meter');

    // 5. composite + tone mapping + grade → canvas
    syncTone();
    const u = finalMat.uniforms;
    setDepthUniforms(u, camera);
    u.tColor.value = sceneRT.texture;
    u.tDist.value = distRT.texture;
    u.tLight.value = aoBlurRT.texture;
    u.tAir.value = airBlurRT.texture;
    u.tBloom.value = bloomRTs[0]?.texture ?? null;
    u.tGlare.value = bloomRTs[bloomRTs.length - 1]?.texture ?? null;
    u.uFull.value.set(W, H);
    u.uHalf.value.set(aoBlurRT.width, aoBlurRT.height);
    u.uQuarter.value.set(airBlurRT.width, airBlurRT.height);
    u.uAO.value.set(L.aoStrength, L.aoLitProtect, aoOn ? 1 : 0, bounceOn ? L.bounce : 0);
    u.uBloom.value.set(L.bloomStrength, bloomOn ? 1 : 0, L.halo);
    if (airOn) {
      const c = sky.sunIlluminance, k = L.air / (4 * Math.PI);
      u.uAirLight.value.set(c.r * k, c.g * k, c.b * k, 1);
      u.uSunView.value.copy(sky.sunDir).transformDirection(camera.matrixWorldInverse);
    } else u.uAirLight.value.w = 0;
    u.uMeter.value.set(L.meterKey, L.meterDark, L.meterBright, L.ev);
    u.uGain.value.set(L.meterMin, L.meterMax);
    u.uWhite.value.fromArray(L.white);
    u.uShade.value.fromArray(L.shade);
    u.uCurve.value.fromArray(curveOf(L));
    u.uTone.value.set(L.whiteAt, L.mix, L.hue, L.toe);
    u.uColour.value.set(L.saturation, L.olive, L.blackLift, L.vignette);
    u.uCool.value.fromArray(L.cool); u.uWarm.value.fromArray(L.warm);
    u.uSharpen.value = L.sharpen;
    u.uSun.value.set(0, 0, 0, L.glareStrength);
    const sun = s.glare && bloomOn ? post.sun() : null;
    if (sun) {
      // direction to the sun (the light sits up-sun of its target)
      sunV.copy(sun.position);
      if (sun.target) sunV.sub(sun.target.position);
      sunV.normalize();
      const fwd = sunV.dot(camera.getWorldDirection(tmpV));
      if (fwd > 0.05) {
        sunV.multiplyScalar(1e4).add(camera.position).project(camera);
        const edge = Math.max(Math.abs(sunV.x), Math.abs(sunV.y));
        const w = 1 - Math.min(1, Math.max(0, (edge - 0.9) / 0.4)); // fades out just off screen
        u.uSun.value.set(sunV.x * 0.5 + 0.5, sunV.y * 0.5 + 0.5, w, L.glareStrength);
      }
    }
    u.uGrain.value.set(s.grain * L.grain, (u.uGrain.value.y + 1) % 4096);
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    u.uDebug.value = 1 + ['ao', 'bloom', 'hdr', 'bounce'].indexOf(post.debug);
    if (lens) followCamera(camera, world, lens, now); else shutter.t = 0;
    draw(lens ? lensMat : finalMat, null, 'final');

    renderer.autoClear = autoClear;
    Object.assign(info, keep); // renderer.info keeps describing the scene (tools compare draw calls)
  }

  function dispose() {
    sceneRT?.depthTexture?.dispose(); thumb?.depthTexture.dispose(); thumb?.dispose();
    for (const rt of [sceneRT, distRT, sourceRT, aoRT, aoBlurRT, airRT, airBlurRT, meterRT]) rt?.dispose();
    for (const rt of bloomRTs) rt.dispose();
    for (const m of [...materials, ...spare]) m.dispose();
    quad.dispose();
  }

  return post;
}
