// Post-processing chain — owner: post agent.
//
//   scene → HDR target (RGBA16F, MSAA, float depth texture: works with reversedDepthBuffer)
//         → GTAO at half resolution on that depth (normals from depth) → 4×4 depth-aware blur
//         → bloom: Karis-averaged 13-tap prefilter + soft threshold, dual-filter mip chain
//         → one full-res pass: AO (joint-bilateral upsample) · bloom · sun glare
//           → renderer.toneMapping / toneMappingExposure (as OutputPass) → sRGB → grade, vignette,
//             grain, dither → canvas
//
// ctx.post (created in main.js before the layers load):
//   enabled        false with ?nopost (or when float render targets are missing) → plain renderer.render
//   hdr            true when materials render into scene-linear HDR: three then applies NO tone mapping,
//                  sRGB encoding nor display-space fog in the materials (fog colours must be HDR radiance)
//   depthTexture   the resolved scene depth (FloatType; reversed-Z when renderer reversed depth is on).
//                  Holds the last rendered frame; null when disabled.
//   preset         'low' | 'medium' | 'high'; setPreset(name)
//   look           live-tweakable look parameters (POST_LOOK copy)
//   stats          { passes, gpu: { scene, post } (ms, with ?postprof) }
//   render(scene, camera), withSceneTarget(fn) (compile shader variants for the HDR target)
import {
  WebGLRenderTarget, DepthTexture, FloatType, HalfFloatType, RGBAFormat, RGFormat, LinearFilter, NearestFilter,
  RawShaderMaterial, GLSL3, Vector2, Vector3, Vector4, AdditiveBlending, NoBlending, ColorManagement, SRGBTransfer,
  LinearToneMapping, ReinhardToneMapping, CineonToneMapping, ACESFilmicToneMapping, AgXToneMapping,
  NeutralToneMapping, CustomToneMapping,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { POST_PRESETS, POST_LOOK, halfSize, bloomChain } from './settings.js';
import { FS_VERT, GTAO_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, BLOOM_DOWN_FRAG, BLOOM_UP_FRAG, FINAL_FRAG } from './shaders.js';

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
 * @param {{ enabled?: boolean, preset?: string, profile?: boolean, sun?: () => import('three').Object3D|null }} opts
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
    look: { ...POST_LOOK },
    depthTexture: null,
    colorTexture: null,
    stats: { passes: 0, gpu: { scene: null, post: null }, size: [0, 0] },
    profile: !!opts.profile,
    debug: null, // 'ao' | 'bloom': show that buffer instead of the frame
    sun: opts.sun || (() => null),
    render, setPreset, withSceneTarget, dispose,
  };
  post.settings = { ...POST_PRESETS[post.preset] };
  if (!floatOK && opts.enabled !== false) console.warn('[post] no float colour buffers: post-processing off');

  // ---------------------------------------------------------------- targets
  let W = 0, H = 0, sceneRT = null, aoRT = null, aoBlurRT = null, bloomRTs = [];
  const halfTarget = (w, h, format) => new WebGLRenderTarget(w, h, {
    type: HalfFloatType, format, depthBuffer: false, stencilBuffer: false,
    minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false,
  });

  function buildSceneTarget() {
    sceneRT?.dispose();
    sceneRT?.depthTexture?.dispose();
    const depth = new DepthTexture(W, H, FloatType); // DEPTH_COMPONENT32F: the precision reversed-Z wants
    depth.minFilter = depth.magFilter = NearestFilter;
    sceneRT = new WebGLRenderTarget(W, H, {
      type: HalfFloatType, format: RGBAFormat, samples: Math.min(post.settings.samples, renderer.capabilities.maxSamples || 4),
      depthBuffer: true, stencilBuffer: false, depthTexture: depth,
      minFilter: LinearFilter, magFilter: LinearFilter, generateMipmaps: false,
    });
    sceneRT.texture.name = 'post:scene';
    post.depthTexture = depth;
    post.colorTexture = sceneRT.texture;
  }

  function resize(w, h) {
    W = w; H = h;
    buildSceneTarget();
    const [hw, hh] = halfSize(w, h);
    aoRT?.dispose(); aoBlurRT?.dispose();
    aoRT = halfTarget(hw, hh, RGFormat);
    aoBlurRT = halfTarget(hw, hh, RGFormat);
    aoRT.texture.minFilter = aoRT.texture.magFilter = NearestFilter;
    aoBlurRT.texture.minFilter = aoBlurRT.texture.magFilter = NearestFilter;
    for (const rt of bloomRTs) rt.dispose();
    bloomRTs = bloomChain(w, h, post.settings.bloomLevels).map(([bw, bh]) => halfTarget(bw, bh, RGBAFormat));
    post.stats.size = [w, h];
  }

  // ---------------------------------------------------------------- materials
  const depthUniforms = () => ({ tDepth: { value: null }, uProj: { value: new Vector4() }, uClip: { value: new Vector3() } });
  const aoMat = mat(GTAO_FRAG, {
    ...depthUniforms(), uFull: { value: new Vector2() }, uRadius: { value: new Vector3() }, uParams: { value: new Vector4() },
  });
  const blurMat = mat(AO_BLUR_FRAG, { tAO: { value: null }, uSize: { value: new Vector2() } });
  const preMat = mat(BLOOM_PREFILTER_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: new Vector3() } });
  const downMat = mat(BLOOM_DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() } });
  const upMat = mat(BLOOM_UP_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uWeight: { value: 1 } },
    { blending: AdditiveBlending, transparent: true });
  const finalMat = mat(FINAL_FRAG, {
    ...depthUniforms(), tColor: { value: null }, tAO: { value: null }, tBloom: { value: null }, tGlare: { value: null },
    uFull: { value: new Vector2() }, uHalf: { value: new Vector2() },
    uAO: { value: new Vector4() }, uBloom: { value: new Vector2() }, uSun: { value: new Vector4() },
    uGrade: { value: new Vector4() }, uGrain: { value: new Vector2() }, uDebug: { value: 0 }, toneMappingExposure: { value: 1 },
  });
  const quad = new FullScreenQuad(null);
  const materials = [aoMat, blurMat, preMat, downMat, upMat, finalMat];
  let toneKey = null;

  function applyAODefines() {
    aoMat.defines = { AO_SLICES: post.settings.aoSlices, AO_STEPS: post.settings.aoSteps };
    aoMat.needsUpdate = true;
  }
  applyAODefines();
  post._debug = { finalMat, aoMat, get targets() { return { sceneRT, aoRT, aoBlurRT, bloomRTs }; } };

  function setPreset(name) {
    if (!POST_PRESETS[name]) return;
    const prev = post.settings;
    post.preset = name;
    post.settings = { ...POST_PRESETS[name] };
    applyAODefines();
    if (W && (prev.samples !== post.settings.samples || prev.bloomLevels !== post.settings.bloomLevels)) resize(W, H);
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
    const s = post.settings, L = post.look;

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

    // 2. ambient occlusion
    const aoOn = s.ao && L.aoStrength > 0;
    if (aoOn) {
      const u = aoMat.uniforms;
      setDepthUniforms(u, camera);
      u.uFull.value.set(W, H);
      u.uRadius.value.set(L.aoRadius, L.aoRadiusPerMetre, L.aoRadiusMax);
      u.uParams.value.set(L.aoMaxPixels * (H / 1080), L.aoFadeStart, L.aoFadeEnd, L.aoPower);
      draw(aoMat, aoRT, 'ao');
      blurMat.uniforms.tAO.value = aoRT.texture;
      blurMat.uniforms.uSize.value.set(aoRT.width, aoRT.height);
      draw(blurMat, aoBlurRT, 'aoBlur');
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

    // 4. composite + tone mapping + grade → canvas
    const key = `${renderer.toneMapping}|${renderer.outputColorSpace}`;
    if (key !== toneKey) {
      toneKey = key;
      finalMat.defines = {};
      if (ColorManagement.getTransfer(renderer.outputColorSpace) === SRGBTransfer) finalMat.defines.SRGB_TRANSFER = '';
      const def = TONE_DEFINES.get(renderer.toneMapping);
      if (def) finalMat.defines[def] = '';
      finalMat.needsUpdate = true;
    }
    const u = finalMat.uniforms;
    setDepthUniforms(u, camera);
    u.tColor.value = sceneRT.texture;
    u.tAO.value = aoBlurRT.texture;
    u.tBloom.value = bloomRTs[0]?.texture ?? null;
    u.tGlare.value = bloomRTs[bloomRTs.length - 1]?.texture ?? null;
    u.uFull.value.set(W, H);
    u.uHalf.value.set(aoBlurRT.width, aoBlurRT.height);
    u.uAO.value.set(L.aoStrength, L.aoLitProtect, aoOn ? 1 : 0, 0);
    u.uBloom.value.set(L.bloomStrength, bloomOn ? 1 : 0);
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
    u.uGrade.value.set(L.contrast, L.saturation, L.blackLift, L.vignette);
    u.uGrain.value.set(s.grain, (u.uGrain.value.y + 1) % 4096);
    u.toneMappingExposure.value = renderer.toneMappingExposure;
    u.uDebug.value = post.debug === 'ao' ? 1 : post.debug === 'bloom' ? 2 : 0;
    draw(finalMat, null, 'final');

    renderer.autoClear = autoClear;
    Object.assign(info, keep); // renderer.info keeps describing the scene (tools compare draw calls)
  }

  function dispose() {
    sceneRT?.depthTexture?.dispose();
    sceneRT?.dispose(); aoRT?.dispose(); aoBlurRT?.dispose();
    for (const rt of bloomRTs) rt.dispose();
    for (const m of materials) m.dispose();
    quad.dispose();
  }

  return post;
}
