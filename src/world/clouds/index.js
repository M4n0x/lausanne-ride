// Clouds layer — owner: clouds agent.
// Fair-weather cumulus (2.5D raymarch: drifting dome field × world-anchored regional weight — more over
// the Alps and the Jura, few overhead — eroded by 3D billow noise, lit by ctx.sun with multi-scatter phase
// octaves and a silver lining) plus high cirrus streaks. Slow drift with the wind.
//
// Cost: 2 draw calls. (1) the raymarch at half resolution into a HalfFloat target, rendered from the
// composite mesh's onBeforeRender with the frame's final camera; (2) the composite, a camera-centred
// direction mesh pushed out to the cloud base, depth-tested so terrain/mountains in front hide it.
// Haze: height-exponential aerial perspective toward the HDR equivalent of scene.fog's colour.
// Optional: ctx.cloudShadow = { texture, worldToUv(x, z), uvTransform } (CPU texture of sun
// transmittance under the clouds, 128² over 12.8 km around ctx.focus, refreshed every 0.5 s).
// Everything procedural (no downloads). Debug: __game.ctx.layers.clouds.{uniforms, params, setTime}.
import {
  CLOUDS, MIN_BASE, MAX_TOP, REGION_TEX, buildCumulusField, cirrusFieldBuilder, noise3DBuilder, packField,
  buildRegionTexture, slabDirections, shadowWindow, worldToUv, fillShadow, displayToHDR,
} from './field.js';
import { SLAB_VERT, marchFrag, COMPOSITE_FRAG } from './shader.js';

const yieldFrame = () => new Promise((r) => setTimeout(r, 0));

async function runChunked(count, fn, budgetMs = 8) {
  let t0 = performance.now();
  for (let i = 0; i < count; i++) {
    fn(i);
    if (performance.now() - t0 > budgetMs) { await yieldFrame(); t0 = performance.now(); }
  }
}

export default {
  name: 'clouds',
  async load(ctx) {
    const { THREE, scene, renderer } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:clouds';

    // ---------------------------------------------------------------- procedural fields (chunked)
    const cumulus = buildCumulusField();
    await yieldFrame();
    const ci = cirrusFieldBuilder();
    await runChunked(ci.size, ci.row);
    const fieldData = packField(cumulus, ci.out);
    await yieldFrame();
    const regionData = buildRegionTexture();
    await yieldFrame();
    const nz = noise3DBuilder();
    await runChunked(nz.n, nz.slice);

    const fieldTex = new THREE.DataTexture(fieldData, CLOUDS.covSize, CLOUDS.covSize, THREE.RGBAFormat, THREE.UnsignedByteType);
    fieldTex.wrapS = fieldTex.wrapT = THREE.RepeatWrapping;
    fieldTex.magFilter = THREE.LinearFilter;
    fieldTex.minFilter = THREE.LinearMipmapLinearFilter;
    fieldTex.generateMipmaps = true;
    fieldTex.anisotropy = 4;
    fieldTex.needsUpdate = true;

    const regionTex = new THREE.DataTexture(regionData, REGION_TEX.size, REGION_TEX.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    regionTex.wrapS = regionTex.wrapT = THREE.ClampToEdgeWrapping;
    regionTex.magFilter = regionTex.minFilter = THREE.LinearFilter;
    regionTex.needsUpdate = true;

    const noiseTex = new THREE.Data3DTexture(nz.out, nz.n, nz.n, nz.n);
    noiseTex.format = THREE.RedFormat;
    noiseTex.type = THREE.UnsignedByteType;
    noiseTex.wrapS = noiseTex.wrapT = noiseTex.wrapR = THREE.RepeatWrapping;
    noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter;
    noiseTex.unpackAlignment = 1;
    noiseTex.needsUpdate = true;

    // ---------------------------------------------------------------- slab mesh (shared geometry)
    const dirs = slabDirections();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dirs.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(dirs.index, 1));

    const cirrusAngle = -0.5; // streak orientation (rad)
    const slabUniforms = {
      uRMax: { value: CLOUDS.rMax },
      uEarthR: { value: CLOUDS.earthR },
      uMinBase: { value: MIN_BASE },
    };
    const uniforms = {
      ...slabUniforms,
      uField: { value: fieldTex },
      uRegion: { value: regionTex },
      uNoise: { value: noiseTex },
      uDrift: { value: new THREE.Vector2() },
      uCirrusDrift: { value: new THREE.Vector2() },
      uCirrusRot: { value: new THREE.Vector2(Math.cos(cirrusAngle), Math.sin(cirrusAngle)) },
      uTile: { value: CLOUDS.tile },
      uCirrusTile: { value: 45000 },
      uMaxH: { value: CLOUDS.maxH },
      uSigma: { value: CLOUDS.sigma },
      uMaxTop: { value: MAX_TOP },
      uCirrusY: { value: CLOUDS.cirrusY },
      uHazeBeta: { value: CLOUDS.hazeBeta },
      uHazeH: { value: CLOUDS.hazeH },
      uLakeY: { value: CLOUDS.lakeY },
      uSunGain: { value: CLOUDS.sunGain },
      uCirrusOpacity: { value: 0.16 },
      uDetail: { value: 1 },
      uSunDir: { value: new THREE.Vector3(-0.709, 0.5, 0.497) },
      uSunCol: { value: new THREE.Vector3(4.6, 3.0, 1.6) },
      uAmbTop: { value: new THREE.Vector3(...CLOUDS.ambTop) },
      uAmbBot: { value: new THREE.Vector3(...CLOUDS.ambBot) },
      uHaze: { value: new THREE.Vector3(0.47, 0.5, 0.55) },
      uAtmoHaze: { value: 2.2e-5 },
    };
    // The raymarch material uses the sky's aerial perspective (ctx.atmosphere.glsl) once it exists (the sky
    // layer loads in parallel); until then, a fallback haze toward the fog colour.
    const makeMarchMat = (atmoGlsl) => new THREE.ShaderMaterial({
      name: atmoGlsl ? 'clouds:march' : 'clouds:march-fallback',
      vertexShader: SLAB_VERT,
      fragmentShader: marchFrag(atmoGlsl),
      uniforms,
      depthTest: false, depthWrite: false,
      blending: THREE.NoBlending,
      side: THREE.DoubleSide, // star-shaped around the camera: every ray crosses the surface once
      fog: false,
      toneMapped: false,
    });
    let marchAtmo = ctx.atmosphere?.glsl ? ctx.atmosphere : null;
    let marchMat = makeMarchMat(marchAtmo?.glsl ?? null);
    const marchMesh = new THREE.Mesh(geo, marchMat);
    marchMesh.frustumCulled = false;
    const marchScene = new THREE.Scene();
    marchScene.add(marchMesh);
    marchScene.matrixWorldAutoUpdate = false;

    const rt = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false,
      magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false,
    });
    rt.texture.name = 'clouds:half';

    const compUniforms = {
      ...slabUniforms,
      uClouds: { value: rt.texture },
      uInvSize: { value: new THREE.Vector2(1, 1) },
    };
    const compMat = new THREE.ShaderMaterial({
      name: 'clouds:composite',
      vertexShader: SLAB_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: compUniforms,
      transparent: true,
      premultipliedAlpha: true,
      blending: THREE.NormalBlending,
      depthTest: true, depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
      toneMapped: true,
    });
    const mesh = new THREE.Mesh(geo, compMat);
    mesh.name = 'clouds:slab';
    mesh.frustumCulled = false;
    mesh.renderOrder = -10; // farthest transparent thing: draw before other transparents
    root.add(mesh);
    scene.add(root);

    // ---------------------------------------------------------------- half-res pass, just in time
    const params = { timeScale: 1, freeze: false, scale: 0.5, enabled: true };
    const size = new THREE.Vector2();
    const clear = new THREE.Color();
    mesh.onBeforeRender = (r, _scene, camera) => {
      if (!params.enabled) return;
      const target = r.getRenderTarget();
      r.getDrawingBufferSize(size);
      if (target) size.set(target.width, target.height);
      const w = Math.max(1, Math.round(size.x * params.scale)), h = Math.max(1, Math.round(size.y * params.scale));
      if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
      compUniforms.uInvSize.value.set(1 / size.x, 1 / size.y);
      // nested render (like three's Reflector): no shadow pass, no info reset, transparent clear
      const face = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
      const shadowAuto = r.shadowMap.autoUpdate, shadowNeeds = r.shadowMap.needsUpdate;
      const infoReset = r.info.autoReset, xr = r.xr.enabled;
      const clearA = r.getClearAlpha();
      r.getClearColor(clear);
      r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
      r.info.autoReset = false; r.xr.enabled = false;
      r.setClearColor(0x000000, 0);
      r.setRenderTarget(rt);
      r.clear(true, false, false);
      r.render(marchScene, camera);
      r.setRenderTarget(target, face, mip);
      r.setClearColor(clear, clearA);
      r.shadowMap.autoUpdate = shadowAuto; r.shadowMap.needsUpdate = shadowNeeds;
      r.info.autoReset = infoReset; r.xr.enabled = xr;
    };

    // ---------------------------------------------------------------- cloud shadows (CPU, optional)
    const sSize = CLOUDS.shadowSize;
    const shadowData = new Uint8Array(sSize * sSize).fill(255);
    const shadowTex = new THREE.DataTexture(shadowData, sSize, sSize, THREE.RedFormat, THREE.UnsignedByteType);
    shadowTex.magFilter = shadowTex.minFilter = THREE.LinearFilter;
    shadowTex.wrapS = shadowTex.wrapT = THREE.ClampToEdgeWrapping;
    shadowTex.unpackAlignment = 1;
    shadowTex.needsUpdate = true;
    let win = shadowWindow(0, 0);
    const uvTransform = new THREE.Vector4(); // u = x * X + Y, v = z * Z + W
    const setUv = () => uvTransform.set(1 / win.span, -win.x0 / win.span, 1 / win.span, -win.z0 / win.span);
    setUv();
    const cloudShadow = {
      texture: shadowTex, // R: 1 = full sun, ≥ 0.3 under the thickest cloud; edge texels = 1
      uvTransform,
      worldToUv: (x, z) => worldToUv(win, x, z),
    };
    ctx.cloudShadow = cloudShadow;

    // ---------------------------------------------------------------- per frame
    const drift = [0, 0];
    const sunDir = [uniforms.uSunDir.value.x, uniforms.uSunDir.value.y, uniforms.uSunDir.value.z];
    const tmp = new THREE.Vector3();
    let time = 0, shadowT = Infinity;
    let hazeKey = '';
    let ambVersion = -1;

    function readSun() {
      // direction: ctx.atmosphere.sunDir if published, else the DirectionalLight (position − target)
      const atmo = ctx.atmosphere, sun = ctx.sun;
      if (atmo?.sunDir) tmp.copy(atmo.sunDir);
      else if (sun) tmp.copy(sun.position).sub(sun.target.position);
      else return;
      if (tmp.lengthSq() > 1e-6) {
        tmp.normalize();
        uniforms.uSunDir.value.copy(tmp);
        sunDir[0] = tmp.x; sunDir[1] = tmp.y; sunDir[2] = tmp.z;
      }
      const I = atmo?.sunIlluminance;
      if (I) uniforms.uSunCol.value.set(I.r, I.g, I.b);
      else if (sun) uniforms.uSunCol.value.set(sun.color.r * sun.intensity, sun.color.g * sun.intensity, sun.color.b * sun.intensity);
    }
    function syncAtmosphere() {
      const atmo = ctx.atmosphere;
      if (!atmo?.glsl) return;
      if (atmo !== marchAtmo) {
        marchAtmo = atmo;
        const old = marchMat;
        marchMat = makeMarchMat(atmo.glsl);
        marchMesh.material = marchMat;
        old.dispose();
        renderer.compileAsync?.(marchScene, ctx.camera).catch(() => {});
      }
      uniforms.uAtmoHaze.value = atmo.fog?.density ?? uniforms.uAtmoHaze.value;
      const v = atmo.version ?? 0;
      if (v !== ambVersion && atmo.skyColorAt) {
        ambVersion = v;
        const amb = ambientFromSky(atmo);
        uniforms.uAmbTop.value.fromArray(amb.top);
        uniforms.uAmbBot.value.fromArray(amb.bottom);
      }
    }
    // Ambient light on the cloud: tops see the sky dome, bases see the ground and the horizon haze.
    function ambientFromSky(atmo) {
      const c = new THREE.Color(), d = new THREE.Vector3();
      const up = [0, 0, 0], hor = [0, 0, 0];
      let nu = 0, nh = 0;
      for (let e = 0; e < 6; e++) {
        const el = ((e + 0.5) / 6) * (Math.PI / 2);
        for (let a = 0; a < 12; a++) {
          const az = (a / 12) * Math.PI * 2;
          d.set(Math.cos(el) * Math.sin(az), Math.sin(el), -Math.cos(el) * Math.cos(az));
          atmo.skyColorAt(d, c);
          const w = Math.cos(el); // solid angle of the ring
          up[0] += c.r * w; up[1] += c.g * w; up[2] += c.b * w; nu += w;
          if (e === 0) { hor[0] += c.r; hor[1] += c.g; hor[2] += c.b; nh++; }
        }
      }
      const sky = up.map((v) => v / nu), horizon = hor.map((v) => v / nh);
      const sunI = atmo.sunIlluminance ?? { r: 4, g: 3.4, b: 2.8 };
      const sunUp = Math.max(0.1, (atmo.sunDir?.y ?? 0.5));
      // Lambert ground, albedo ~0.14, lit by the sun + sky
      const ground = [sunI.r, sunI.g, sunI.b].map((s, i) => (0.14 * (s * sunUp + Math.PI * sky[i])) / Math.PI);
      return {
        top: sky.map((v, i) => CLOUDS.ambTopK * (0.75 * v + 0.25 * horizon[i])),
        bottom: ground.map((g, i) => CLOUDS.ambBotK * (0.55 * g + 0.45 * horizon[i])),
      };
    }
    function readHaze() {
      // three mixes fog in display space: find the HDR radiance that displays as the fog colour
      const f = scene.fog?.color;
      if (!f) return;
      const aces = renderer.toneMapping === THREE.ACESFilmicToneMapping;
      const key = `${f.r.toFixed(4)},${f.g.toFixed(4)},${f.b.toFixed(4)},${renderer.toneMappingExposure},${aces}`;
      if (key === hazeKey) return;
      hazeKey = key;
      const h = displayToHDR([f.r, f.g, f.b], renderer.toneMappingExposure, aces);
      uniforms.uHaze.value.set(h[0], h[1], h[2]);
    }
    function updateShadow() {
      const f = ctx.focus || ctx.camera.position;
      win = shadowWindow(f.x, f.z);
      setUv();
      const gy = ctx.heightfield?.getHeight ? ctx.heightfield.getHeight(f.x, f.z) : 500;
      fillShadow(shadowData, win, fieldData, CLOUDS.covSize, drift, sunDir, Number.isFinite(gy) ? gy : 500);
      shadowTex.needsUpdate = true;
    }

    const inst = {
      root, mesh, uniforms, params, cloudShadow, renderTarget: rt,
      update(dt) {
        if (!params.freeze) time += (dt || 0) * params.timeScale;
        // keep the drift inside one tile (float precision); the field repeats with the tile
        drift[0] = (CLOUDS.wind[0] * time) % CLOUDS.tile;
        drift[1] = (CLOUDS.wind[1] * time) % CLOUDS.tile;
        uniforms.uDrift.value.set(drift[0], drift[1]);
        { // cirrus drift in the rotated texture space (wraps exactly at the texture period)
          const r = uniforms.uCirrusRot.value, T = uniforms.uCirrusTile.value;
          const wx = CLOUDS.cirrusWind[0] * time, wz = CLOUDS.cirrusWind[1] * time;
          // GLSL mat2(c, s, -s, c) * q = (c*qx - s*qz, s*qx + c*qz)
          const u = (r.x * wx - r.y * wz) / T, v = (r.y * wx + r.x * wz) / T;
          uniforms.uCirrusDrift.value.set(u - Math.floor(u), v - Math.floor(v));
        }
        readSun();
        syncAtmosphere();
        readHaze();
        mesh.visible = params.enabled;
        shadowT += dt || 0;
        if (shadowT >= CLOUDS.shadowEvery) { shadowT = 0; updateShadow(); }
      },
      setTime(t) { time = t; this.update(0); },
      dispose() {
        scene.remove(root);
        geo.dispose(); marchMesh.material.dispose(); compMat.dispose(); rt.dispose();
        fieldTex.dispose(); regionTex.dispose(); noiseTex.dispose(); shadowTex.dispose();
        if (ctx.cloudShadow === cloudShadow) ctx.cloudShadow = null;
      },
    };
    inst.update(0);
    return inst;
  },
};
