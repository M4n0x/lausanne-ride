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
  WebGLRenderTarget, DepthTexture, Mesh, PlaneGeometry, FloatType, HalfFloatType, RGBAFormat, RGFormat, RedFormat, LinearFilter, NearestFilter,
  RawShaderMaterial, GLSL3, Vector2, Vector3, Vector4, AdditiveBlending, NoBlending, ColorManagement, SRGBTransfer,
  LinearToneMapping, ReinhardToneMapping, CineonToneMapping, ACESFilmicToneMapping, AgXToneMapping,
  NeutralToneMapping, CustomToneMapping,
} from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { POST_PRESETS, POST_LOOK, DENSE_RATIO, settingsFor, halfSize, bloomChain, depthFactors } from './settings.js';
import { FS_VERT, HALF_DEPTH_FRAG, GTAO_FRAG, AO_BLUR_FRAG, BLOOM_PREFILTER_FRAG, BLOOM_DOWN_FRAG, BLOOM_UP_FRAG, FINAL_FRAG, METER_FRAG } from './shaders.js';

const METER_MS = 66; // between two readings of the exposure meter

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
  // a GPU that draws into half floats only reads the whole depth: rounded to 11 bits, a wall 10 m away is 5 mm off and shades itself
  const halfDepth = !!gl.getExtension('EXT_color_buffer_float');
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
    render, setPreset, withSceneTarget, thumbnail, warm, dispose,
  };
  post.settings = settingsFor(post.preset, renderer.getPixelRatio());
  let dense = renderer.getPixelRatio() >= DENSE_RATIO;
  if (!floatOK && opts.enabled !== false) console.warn('[post] no float colour buffers: post-processing off');

  // ---------------------------------------------------------------- targets
  let W = 0, H = 0, sceneRT = null, halfZ = null, aoRT = null, aoBlurRT = null, bloomRTs = [];
  const halfTarget = (w, h, format, type = HalfFloatType) => new WebGLRenderTarget(w, h, {
    type, format, depthBuffer: false, stencilBuffer: false,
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
    halfZ?.dispose(); aoRT?.dispose(); aoBlurRT?.dispose();
    halfZ = halfDepth ? halfTarget(hw, hh, RedFormat, FloatType) : null;
    if (halfZ) halfZ.texture.minFilter = halfZ.texture.magFilter = NearestFilter;
    aoRT = halfTarget(hw, hh, RGFormat);
    aoBlurRT = halfTarget(hw, hh, RGFormat);
    aoRT.texture.minFilter = aoRT.texture.magFilter = NearestFilter;
    aoBlurRT.texture.minFilter = aoBlurRT.texture.magFilter = NearestFilter;
    for (const rt of bloomRTs) rt.dispose();
    bloomRTs = bloomChain(w, h, post.settings.bloomLevels).map(([bw, bh]) => halfTarget(bw, bh, RGBAFormat));
    post.stats.size = [w, h];
  }

  // ---------------------------------------------------------------- materials
  const depthUniforms = () => ({ tDepth: { value: null }, uProj: { value: new Vector4() }, uClip: { value: new Vector3() }, uLin: { value: new Vector3() } });
  const halfZMat = mat(HALF_DEPTH_FRAG, { ...depthUniforms(), uFull: { value: new Vector2() } });
  const aoMat = mat(GTAO_FRAG, {
    ...depthUniforms(), tHalf: { value: null }, uFull: { value: new Vector2() }, uRadius: { value: new Vector3() }, uParams: { value: new Vector3() }, uUp: { value: new Vector3() },
  });
  const blurMat = mat(AO_BLUR_FRAG, { tAO: { value: null }, uSize: { value: new Vector3() } });
  const preMat = mat(BLOOM_PREFILTER_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uThreshold: { value: new Vector3() } });
  const downMat = mat(BLOOM_DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() } });
  const upMat = mat(BLOOM_UP_FRAG, { tSrc: { value: null }, uTexel: { value: new Vector2() }, uWeight: { value: 1 } },
    { blending: AdditiveBlending, transparent: true });
  // exposure meter: 1×1, mixed with the reading before, for the final pass. Read every METER_MS; the pictures in between go from one reading to the next
  const meterMat = mat(METER_FRAG, { ...depthUniforms(), tColor: { value: null }, tLast: { value: null }, uRate: { value: 1 } });
  let meterRT = halfTarget(1, 1, RGBAFormat), meterLast = halfTarget(1, 1, RGBAFormat);
  let meterT = 0; // ms, last reading
  let readings = 0;
  const finalMat = mat(FINAL_FRAG, {
    ...depthUniforms(), tColor: { value: null }, tAO: { value: null }, tBloom: { value: null }, tGlare: { value: null },
    uFull: { value: new Vector2() }, uHalf: { value: new Vector2() },
    uAO: { value: new Vector4() }, uBloom: { value: new Vector2() }, uSun: { value: new Vector4() },
    uGrade: { value: new Vector4() }, uGrain: { value: new Vector2() }, uDebug: { value: 0 }, toneMappingExposure: { value: 1 },
    tMeter: { value: null }, tLast: { value: null }, uMeter: { value: new Vector4() }, uGain: { value: new Vector2() }, uWhite: { value: new Vector3(1, 1, 1) }, uCrisp: { value: new Vector2() }, uFrame: { value: new Vector2() },
  });
  const quad = new FullScreenQuad(null);
  const materials = [halfZMat, aoMat, blurMat, preMat, downMat, upMat, finalMat, meterMat];
  let toneKey = null;

  const aoDefines = (s) => ({ AO_SLICES: s.aoSlices, AO_STEPS: s.aoSteps, AO_HALF: halfDepth ? 1 : 0 });
  function applyAODefines() {
    aoMat.defines = aoDefines(post.settings);
    aoMat.needsUpdate = true;
  }
  applyAODefines();
  post._debug = { finalMat, aoMat, get targets() { return { sceneRT, aoRT, aoBlurRT, bloomRTs }; } };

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
    finalMat.needsUpdate = true;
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
    w.precompile([halfZMat, aoMat, blurMat, preMat, downMat, upMat, meterMat].map(mesh), chain);
    w.precompile([mesh(finalMat)], { target: null, canvas: true });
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
    u.uLin.value.fromArray(depthFactors(camera.near, camera.far, reversed()));
  }

  function readMeter(camera, now) {
    [meterRT, meterLast] = [meterLast, meterRT];
    const u = meterMat.uniforms;
    setDepthUniforms(u, camera);
    u.tColor.value = sceneRT.texture;
    u.tLast.value = meterLast.texture;
    u.uRate.value = meterT ? 1 - Math.exp(-(now - meterT) / 1000 / post.look.meterSeconds) : 1;
    meterT = now; readings++;
    draw(meterMat, meterRT, 'meter');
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
      if (halfZ) {
        setDepthUniforms(halfZMat.uniforms, camera);
        halfZMat.uniforms.uFull.value.set(W, H);
        draw(halfZMat, halfZ, 'halfDepth');
      }
      const u = aoMat.uniforms;
      setDepthUniforms(u, camera);
      u.tHalf.value = halfZ?.texture ?? null;
      u.uFull.value.set(W, H);
      u.uRadius.value.set(L.aoRadius, L.aoRadiusPerMetre, L.aoRadiusMax);
      u.uParams.value.set(L.aoMaxPixels * (H / 1080), L.aoFadeStart, L.aoFadeEnd);
      u.uUp.value.setFromMatrixColumn(camera.matrixWorldInverse, 1);
      draw(aoMat, aoRT, 'ao');
      blurMat.uniforms.tAO.value = aoRT.texture;
      blurMat.uniforms.uSize.value.set(aoRT.width, aoRT.height, L.aoPower);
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
    const now = performance.now(), first = !meterT;
    if (first) readMeter(camera, now);
    syncTone();
    const u = finalMat.uniforms;
    setDepthUniforms(u, camera);
    u.tColor.value = sceneRT.texture;
    u.tAO.value = aoBlurRT.texture;
    u.tBloom.value = bloomRTs[0]?.texture ?? null;
    u.tGlare.value = bloomRTs[bloomRTs.length - 1]?.texture ?? null;
    u.uFull.value.set(W, H);
    u.uFrame.value.set(W / H, 1 / (0.25 * (W / H) ** 2 + 0.25));
    u.uHalf.value.set(aoBlurRT.width, aoBlurRT.height);
    u.uAO.value.set(L.aoStrength, L.aoLitProtect, aoOn ? 1 : 0, 0);
    u.uBloom.value.set(L.bloomStrength, bloomOn ? 1 : 0);
    u.tMeter.value = meterRT.texture; u.tLast.value = (readings > 1 ? meterLast : meterRT).texture;   // the first reading has none before it
    u.uMeter.value.set(L.meterKey, L.meterDark, L.meterBright, first ? 1 : Math.min(1, (now - meterT) / METER_MS));
    u.uGain.value.set(L.meterMin, L.meterMax);
    u.uWhite.value.fromArray(L.white);
    u.uCrisp.value.set(L.sharpen, L.toe);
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
    u.uDebug.value = post.debug === 'ao' ? 1 : post.debug === 'bloom' ? 2 : post.debug === 'hdr' ? 3 : 0;
    draw(finalMat, null, 'final');

    // 5. exposure meter, for the next pictures: this one does not wait for it
    if (now - meterT >= METER_MS - 4) { readMeter(camera, now); renderer.setRenderTarget(null); }

    renderer.autoClear = autoClear;
    Object.assign(info, keep); // renderer.info keeps describing the scene (tools compare draw calls)
  }

  function dispose() {
    sceneRT?.depthTexture?.dispose(); thumb?.depthTexture.dispose(); thumb?.dispose();
    sceneRT?.dispose(); halfZ?.dispose(); aoRT?.dispose(); aoBlurRT?.dispose(); meterRT.dispose(); meterLast.dispose();
    for (const rt of bloomRTs) rt.dispose();
    for (const m of [...materials, ...spare]) m.dispose();
    quad.dispose();
  }

  return post;
}
