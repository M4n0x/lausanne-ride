// Sky layer — owner: sky agent.
// Physically based atmosphere for a clear golden hour in early summer over Lake Geneva (photoreal, ARCHITECTURE §9):
//   • Hillaire 2020 scattering (atmosphere.js): transmittance, multiple-scattering and sky-view LUTs built on the
//     CPU once per sun position → sky dome (deep blue zenith, pale horizon, warm aureole, limb-darkened sun disc)
//     baked to the background cube and a PMREM environment (the only ambient light: no hemisphere light).
//   • Sun colour/intensity from the same model (transmittance to the sun at the lake).
//   • Aerial perspective for every material that uses three's fog chunks (chunks.js): distance + height haze whose
//     colour comes from the scattering model, in linear HDR. Installed when this module is imported, i.e. before any
//     layer compiles.
//   • Cascaded sun shadows (shadows.js): 3 nested texel-snapped boxes, staggered updates, soft PCF.
//   • Tone mapping + exposure (renderer.toneMapping / toneMappingExposure; the post chain's OutputPass applies them).
// Publishes ctx.sun (DirectionalLight, cascade 0) and ctx.atmosphere (see the bottom of load()).
import * as THREE from 'three';
import { sunDirection, displayColorWith, SHADOW_PROXY_LAYER, SHADOW_NEAR_LAYER, CAMERA_CURVE } from './math.js';

export { SHADOW_LAYER, SHADOW_PROXY_LAYER, SHADOW_NEAR_LAYER, NEAR_CASCADES } from './math.js';
import { ATMO, SUN_SCALE, toLight, SUN_ANGULAR_RADIUS, groundLighting, buildAtmosphere, aerial as aerialModel, skyViewV, azimuthFromSun } from './atmosphere.js';
import { installSkyChunks, aerialGlsl } from './chunks.js';
import { createSkyVisibility } from './visibility.js';
import { roomEdges, roomShare } from './rooms.js';
import { createCascades } from './shadows.js';

function urlParams0() { return typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams(); }

// ------------------------------------------------------------------ look (tweak here)
export const SKY = {
  azimuth: 277, // ° clockwise from north (W)
  elevation: 13, // ° above horizon: golden hour, long shadows, and the sun still reaches the streets that run west
  photoSun: { azimuth: 235, elevation: 30 }, // the sun of the photos the light was measured in (bounceWall, bounceGround)
  lowSun: 0.6, // share of the façades a street sees that our lower sun still reaches, against photoSun
  toneMapping: 'camera', // 'camera' (CustomToneMapping, math.js cameraCurve) | 'agx' | 'aces' | 'neutral'  (URL ?tm=)
  exposure: 1.55, // URL ?exposure= overrides (Wave 9: shaded asphalt ~50–60 sRGB and readable, sunlit pale stone ≤ ~240, unclipped)
  disc: 1, // sun disc on/off in the background
  discMax: 3000, // cap of the disc radiance (half-float targets; it is white after tone mapping anyway)
  envIntensity: Number(urlParams0().get('env')) || 1.0, // the sky's own radiance in the IBL (diffuse + specular) — physically 1 (URL ?env=)
  // light of the sunlit town as a share of the sun's illuminance: off the façades around, off the ground (chunks.js cityAmbient)
  bounceWall: 0.2, bounceGround: 0.115,
  skyFloor: 0.12, // skylight left where no sky is visible
  groundAlbedo: 0.22, // town + fields around the viewer (bounce light in the environment's lower half)
  envSkySaturation: 0.6, // saturation of the sky in the environment light: a shaded road is blue in photos (sRGB B/R ≈ 1.4–2)
  // background dome, graded to 13 photos of the town's sky (median top of the picture 127/177/248 sRGB, here 104/150/212)
  skySaturation: Number(urlParams0().get('skysat')) || 1.15, // zenith (URL ?skysat=)
  skyZenithGain: Number(urlParams0().get('skygain')) || 2.4, // brightness towards the zenith (URL ?skygain=)
  skyHorizonGain: 1.35, // … and at the horizon
  skyRamp: 0.7, // sine of the elevation where the zenith's grade is reached
  horizonSaturation: Number(urlParams0().get('hzsat')) || 0.55, // background dome saturation at the horizon (whiter)
  bounceAlbedo: 0.4, // façades around the viewer (warm bounce near the environment's horizon)
  shadowMap: 2048, // per cascade
};

const urlParams = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
const TONE = { camera: THREE.CustomToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping };
const toneName = TONE[urlParams.get('tm')] ? urlParams.get('tm') : SKY.toneMapping;
const exposure = Number(urlParams.get('exposure')) || SKY.exposure;

// ------------------------------------------------------------------ install the atmosphere chunks at import time
const sd0 = sunDirection(SKY.azimuth, SKY.elevation);
const ground0 = groundLighting([sd0.x, sd0.y, sd0.z]);
const apConsts = {
  A: ATMO,
  sunDir: ground0.sunDir,
  sunE: toLight(ground0.sunGround),
  msE: toLight(ground0.msGround),
};
const curve = { ...CAMERA_CURVE };
for (const k of ['contrast', 'saturation', 'shoulderStart', 'desaturation', 'shoulderPower']) if (Number(urlParams.get(k))) curve[k] = Number(urlParams.get(k)); // URL ?contrast= ?saturation=
const photoDir = sunDirection(SKY.photoSun.azimuth, SKY.photoSun.elevation), photoE = toLight(groundLighting([photoDir.x, photoDir.y, photoDir.z]).sunGround);
const sunLum = photoE[0] * 0.2126 + photoE[1] * 0.7152 + photoE[2] * 0.0722;
// what the town throws back under our sun against the photos': weaker, warmer light, on fewer façades and flat along the ground
const low = photoE.map((e, i) => (apConsts.sunE[i] / e) * (0.6 * SKY.lowSun + 0.4 * (sd0.y / photoDir.y)));
const chunkInfo = installSkyChunks(THREE, apConsts, { curve, bounce: { floor: SKY.skyFloor, wall: SKY.bounceWall * sunLum, ground: SKY.bounceGround * sunLum, low } });

// ------------------------------------------------------------------ sky dome (samples the sky-view LUT)
const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** GLSL: sky radiance (light units) from the sky-view LUT. Usable by other layers (ctx.atmosphere.skyViewGlsl). */
const SKY_VIEW_GLSL = /* glsl */`
vec3 skyViewRadiance( sampler2D lut, vec3 dir, vec3 sunDir, vec3 scale ) {
  vec3 d = normalize( dir );
  float el = asin( clamp( d.y, -1.0, 1.0 ) );
  float dl = length( d.xz ), sl = length( sunDir.xz );
  float az = ( dl < 1e-5 || sl < 1e-5 ) ? 0.0 : acos( clamp( dot( d.xz, sunDir.xz ) / ( dl * sl ), -1.0, 1.0 ) );
  float l = clamp( el / 1.5707963, -1.0, 1.0 );
  float v = 0.5 + 0.5 * sign( l ) * sqrt( abs( l ) );
  return texture2D( lut, vec2( az / 3.14159265, v ) ).rgb * scale;
}`;

const SKY_FRAG = /* glsl */`
uniform sampler2D uSkyView;
uniform vec3 uSunDir, uDiscE, uScale, uGround, uBounce;
uniform float uDisc, uSunR, uFlatGround, uEnvSat, uBgSat, uBgGain, uBgLow, uBgRamp, uHzSat;
varying vec3 vDir;
${SKY_VIEW_GLSL}
void main() {
  vec3 d = normalize(vDir);
  // background: below the horizon the far land is lost in the haze anyway → keep the horizon radiance there
  if (uFlatGround > 0.5 && d.y < 0.0) d = normalize(vec3(d.x, 0.0, d.z) + vec3(0.0, 1e-4, 0.0));
  vec3 col = skyViewRadiance(uSkyView, d, uSunDir, uScale);
  if (uFlatGround > 0.5) {
    // background only (the env keeps the physical sky): a camera-like grade of the dome → a whiter horizon and a
    // deeper, lighter cyan-blue zenith (polariser-free photos of the Léman sky), not a grey-blue one
    float w = smoothstep(0.0, uBgRamp, d.y); // a broad gradient: hazy-white low, deep only high up
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = max(mix(vec3(l), col, mix(uHzSat, uBgSat, w)), 0.0) * mix(uBgLow, uBgGain, w);
    // steeply down lies earth, no haze: what a hairline gap in the ground lets through is as dark as ground in the shade (w20: white dots at the Riponne)
    col = mix(col, uGround * 0.25, smoothstep(0.04, 0.16, -normalize(vDir).y));
  }
  // environment: the ground around the viewer (sunlit town and fields, not the far hazy plain) below the horizon
  if (uFlatGround < 0.5) {
    // environment (diffuse/specular light): the skylight a camera sees in shade is less saturated than the sky
    // itself (mixed with interreflections, eyes and cameras adapt) → desaturate the sky's contribution a little
    col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uEnvSat);
    if (d.y < 0.0) col = mix(col, uGround, smoothstep(0.0, 0.2, -d.y));
    // … and the town around it: low in the sky the viewer mostly sees sunlit façades and trees, not sky. This
    // warm bounce is what keeps real street shade grey-blue instead of navy (IBL has no interreflections).
    col = mix(col, uBounce, 0.45 * (1.0 - smoothstep(0.05, 0.45, abs(d.y))));
  }
  if (uDisc > 0.0) {
    // limb-darkened disc: I(μ) ∝ 1 − u(1 − μ), redder towards the limb; mean over the disc = uDiscE
    float sinA = length(cross(d, uSunDir));
    float r = sinA / uSunR;
    if (r < 1.2 && dot(d, uSunDir) > 0.0) {
      float mu = sqrt(max(0.0, 1.0 - min(r * r, 1.0)));
      vec3 u = vec3(0.50, 0.60, 0.72);
      vec3 limb = (1.0 - u * (1.0 - mu)) / (1.0 - u / 3.0);
      float edge = 1.0 - smoothstep(0.92, 1.08, r);
      col += uDisc * uDiscE * limb * edge;
    }
  }
  gl_FragColor = vec4(col, 1.0);
}`;

function toHalfRGBA(THREE_, src, w, h) {
  const out = new Uint16Array(w * h * 4);
  const toHalf = THREE_.DataUtils.toHalfFloat;
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = toHalf(src[i * 3]);
    out[i * 4 + 1] = toHalf(src[i * 3 + 1]);
    out[i * 4 + 2] = toHalf(src[i * 3 + 2]);
    out[i * 4 + 3] = toHalf(1);
  }
  return out;
}

const nextTask = () => new Promise((r) => setTimeout(r, 0));

export default {
  name: 'sky',
  async load(ctx) {
    const { renderer, scene, quality, events } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:sky';
    scene.add(root);

    // ---------------------------------------------------------------- tone mapping
    renderer.toneMapping = TONE[toneName];
    renderer.toneMappingExposure = exposure;

    const sunDir = new THREE.Vector3(...ground0.sunDir);
    const sunColor = new THREE.Color();
    const sunIlluminance = new THREE.Color();
    let sunIntensity = 1;
    let atmo = null;
    let lutTex = null, bgRT = null, envRT = null;
    let version = 0;
    let atmosphere = null;
    let horizonDisplay = [0.75, 0.8, 0.85];

    // ---------------------------------------------------------------- fog object (drives USE_FOG / FOG_EXP2)
    // density = lake-haze extinction at the water (1/m), read live by the aerial-perspective chunk;
    // colour = linear HDR radiance of the horizon seen side-on to the sun (light units; legacy consumers).
    scene.fog = new THREE.FogExp2(0xbfc8d2, ATMO.lakeHaze);

    // ---------------------------------------------------------------- sun + cascades
    const shadowsOn = !!quality?.shadows;
    const cascades = createCascades(ctx, { root, dir: sunDir.clone(), color: 0xffffff, intensity: 1, mapSize: SKY.shadowMap });
    const sun = cascades.sun;
    // near-only shadow casters live on SHADOW_NEAR_LAYER instead of layer 0 → the main camera must still see them
    ctx.camera?.layers.enable(SHADOW_NEAR_LAYER);
    cascades.setEnabled(shadowsOn);
    ctx.sun = sun;

    // ---------------------------------------------------------------- bake: LUTs → background + environment
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide,
      depthWrite: false, depthTest: false, fog: false, toneMapped: false,
      uniforms: {
        uSkyView: { value: null },
        uSunDir: { value: sunDir.clone() },
        uDiscE: { value: new THREE.Vector3() },
        uScale: { value: new THREE.Vector3(...toLight([1, 1, 1])) },
        uGround: { value: new THREE.Vector3() },
        uBounce: { value: new THREE.Vector3() },
        uDisc: { value: 1 },
        uSunR: { value: SUN_ANGULAR_RADIUS },
        uFlatGround: { value: 0 },
        uEnvSat: { value: SKY.envSkySaturation },
        uBgSat: { value: SKY.skySaturation },
        uBgGain: { value: SKY.skyZenithGain },
        uBgLow: { value: SKY.skyHorizonGain },
        uBgRamp: { value: SKY.skyRamp },
        uHzSat: { value: SKY.horizonSaturation },
      },
    });
    const skyScene = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 96, 48), skyMat);
    dome.frustumCulled = false;
    skyScene.add(dome);

    const tmpC = new THREE.Color();
    const horizonColor = new THREE.Color();
    const zenithColor = new THREE.Color();

    async function bake(az = SKY.azimuth, el = SKY.elevation) {
      const d = sunDirection(az, el);
      sunDir.set(d.x, d.y, d.z);
      atmo = await buildAtmosphere([d.x, d.y, d.z], { viewerAltitude: 450, yieldFn: nextTask });
      const g = groundLighting([d.x, d.y, d.z]);
      // sun light: colour normalised to max 1, intensity = max channel (light units)
      const E = toLight(g.sunGround);
      sunIntensity = Math.max(...E);
      sunColor.setRGB(E[0] / sunIntensity, E[1] / sunIntensity, E[2] / sunIntensity, THREE.LinearSRGBColorSpace);
      sunIlluminance.setRGB(E[0], E[1], E[2], THREE.LinearSRGBColorSpace);
      cascades.setLight(sunColor, sunIntensity);
      // local ground for the environment's lower hemisphere: albedo × (sun + sky) / π
      const sky = toLight(atmo.skyIrradiance);
      const gr = E.map((e, c) => (SKY.groundAlbedo * (e * Math.max(0, d.y) + sky[c])) / Math.PI);
      skyMat.uniforms.uGround.value.set(gr[0], gr[1], gr[2]);
      // sunlit town (façades ~45 % lit at ~60° incidence, albedo ~0.4) + its share of sky
      const bo = E.map((e, c) => (SKY.bounceAlbedo * (e * 0.45 * 0.5 * SKY.lowSun + sky[c] * 0.5)) / Math.PI);
      skyMat.uniforms.uBounce.value.set(bo[0], bo[1], bo[2]);
      cascades.setDirection(sunDir.clone());

      // sky-view LUT texture
      const { data, width, height } = atmo.skyView;
      lutTex?.dispose();
      lutTex = new THREE.DataTexture(toHalfRGBA(THREE, data, width, height), width, height, THREE.RGBAFormat, THREE.HalfFloatType);
      lutTex.magFilter = lutTex.minFilter = THREE.LinearFilter;
      lutTex.wrapS = lutTex.wrapT = THREE.ClampToEdgeWrapping;
      lutTex.generateMipmaps = false;
      lutTex.colorSpace = THREE.NoColorSpace;
      lutTex.needsUpdate = true;
      skyMat.uniforms.uSkyView.value = lutTex;
      skyMat.uniforms.uSunDir.value.copy(sunDir);
      const disc = toLight(atmo.sunDiscRadiance);
      const k = Math.min(1, SKY.discMax / Math.max(...disc));
      skyMat.uniforms.uDiscE.value.set(disc[0] * k, disc[1] * k, disc[2] * k);

      const cube = (size, withDisc) => {
        const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
        const cam = new THREE.CubeCamera(0.1, 100, rt);
        skyMat.uniforms.uDisc.value = withDisc ? SKY.disc : 0;
        skyMat.uniforms.uFlatGround.value = withDisc ? 1 : 0; // background: haze below the horizon; env: lit ground
        cam.update(renderer, skyScene); // render targets are never tone-mapped → linear HDR
        return rt;
      };
      const newBg = cube(1024, true);
      const envSrc = cube(256, false);
      const pmrem = new THREE.PMREMGenerator(renderer);
      const newEnv = pmrem.fromCubemap(envSrc.texture);
      pmrem.dispose();
      envSrc.dispose();
      bgRT?.dispose(); envRT?.dispose();
      bgRT = newBg; envRT = newEnv;
      scene.background = bgRT.texture;
      scene.backgroundIntensity = 1;
      scene.environment = envRT.texture;
      scene.environmentIntensity = SKY.envIntensity;

      // representative colours (linear, light units)
      const away = [-d.x, 0.02, -d.z];
      const h = toLight(atmo.skyRadiance(away));
      horizonColor.setRGB(h[0], h[1], h[2], THREE.LinearSRGBColorSpace);
      const zz = toLight(atmo.skyRadiance([0, 1, 0]));
      zenithColor.setRGB(zz[0], zz[1], zz[2], THREE.LinearSRGBColorSpace);
      // legacy fog colour: the side-on horizon (linear HDR — the frame is scene-referred until the OutputPass)
      const side = toLight(atmo.skyRadiance([d.z, 0.02, -d.x]));
      scene.fog.color.setRGB(side[0], side[1], side[2], THREE.LinearSRGBColorSpace);
      horizonDisplay = displayColorWith(toneName, side, renderer.toneMappingExposure);
      version++;
    }
    await bake();
    dome.geometry.dispose();

    // ---------------------------------------------------------------- quality presets
    const offQuality = events?.on?.('quality', (q) => {
      if (!q || q.shadows === undefined || !!q.shadows === cascades.enabled) return;
      cascades.setEnabled(!!q.shadows);
    });

    // simplified far-cascade casters (SHADOW_PROXY_LAYER) — switch once a layer provides them
    const proxyBit = 1 << SHADOW_PROXY_LAYER;
    function scanProxies() {
      let found = false;
      scene.traverse((o) => { if (!found && (o.layers.mask & proxyBit) && o.castShadow) found = true; });
      if (found !== cascades.proxyMode) cascades.setProxyMode(found);
    }
    const offLoaded = events?.on?.('layer:loaded', () => scanProxies());
    scanProxies();

    // ---------------------------------------------------------------- ctx.atmosphere (water, clouds, horizon …)
    const camArr = [0, 0, 0], wArr = [0, 0, 0];
    const fogParams = {
      get density() { return scene.fog?.density ?? ATMO.lakeHaze; },
      rayleigh: ATMO.rayleigh.map((v) => v / 1000), rayleighH: ATMO.rayleighH * 1000,
      mieScattering: ATMO.mieScattering / 1000, mieExtinction: ATMO.mieExtinction / 1000, mieH: ATMO.mieH * 1000, mieG: ATMO.mieG,
      hazeH: ATMO.lakeHazeH, hazeBase: ATMO.lakeHazeBase, hazeAlbedo: ATMO.lakeHazeAlbedo,
    };
    atmosphere = {
      /** Unit vector towards the sun (world, y up). */
      sunDir,
      /** Linear colour of the sun at the lake, max channel 1; × sunIntensity = irradiance in light units. */
      sunColor,
      get sunIntensity() { return sunIntensity; },
      /** sunColor × sunIntensity (linear, light units). */
      sunIlluminance,
      /** Linear HDR sky radiance (light units, before exposure) in world direction dir. */
      skyColorAt(dir, target = new THREE.Color()) {
        const r = toLight(atmo.skyRadiance([dir.x, dir.y, dir.z]));
        return target.setRGB(r[0], r[1], r[2], THREE.LinearSRGBColorSpace);
      },
      horizonColor, zenithColor,
      /** Display-space (tone-mapped, sRGB) side-on horizon colour, for UI / legacy display-space blending. */
      get horizonDisplay() { return horizonDisplay; },
      /** Aerial perspective between two world points → { T: Color (transmittance), L: Color (in-scatter, light units) }. */
      aerial(camPos, worldPos) {
        camArr[0] = camPos.x; camArr[1] = camPos.y; camArr[2] = camPos.z;
        wArr[0] = worldPos.x; wArr[1] = worldPos.y; wArr[2] = worldPos.z;
        const r = aerialModel(ATMO, apConsts.sunDir, apConsts.sunE, apConsts.msE, camArr, wArr, fogParams.density);
        return { T: new THREE.Color().setRGB(...r.T, THREE.LinearSRGBColorSpace), L: new THREE.Color().setRGB(...r.L, THREE.LinearSRGBColorSpace) };
      },
      /** Same model as the fog chunks; `color` (linear) is modified in place. */
      apply(color, camPos, worldPos) {
        const { T, L } = this.aerial(camPos, worldPos);
        return color.multiply(T).add(L);
      },
      fog: fogParams,
      /** GLSL (needs `uniform vec3 cameraPosition`): skyAerial(color, rayWorld, haze), skyAerialParts(ray, haze, out T, out L). */
      glsl: aerialGlsl(apConsts),
      /** GLSL: skyViewRadiance(lut, dir, sunDir, scale) — lut = skyViewTexture, scale = lightScale (vec3). */
      skyViewGlsl: SKY_VIEW_GLSL,
      get skyViewTexture() { return lutTex; },
      /** Model → light units per channel (SUN_SCALE × white balance). */
      lightScale: new THREE.Vector3(...toLight([1, 1, 1])),
      get envMap() { return envRT?.texture ?? null; },
      get exposure() { return renderer.toneMappingExposure; },
      toneMapping: toneName,
      get version() { return version; },
      cascades,
      chunks: chunkInfo,
      /** Re-bake the sky + environment + sun light for a new sun position (the fog chunk constants stay). */
      async setSun(azimuthDeg, elevationDeg) { await bake(azimuthDeg, elevationDeg); },
      helpers: { skyViewV, azimuthFromSun },
    };
    ctx.atmosphere = atmosphere;

    let visibility = urlParams.get('vis') === '0' ? null : createSkyVisibility(ctx), halls = null;
    const inst = {
      sun, sunDir, atmosphere, cascades,
      fogColor: scene.fog.color,
      update() {
        const cam = ctx.camera;
        cam.updateMatrixWorld();
        cascades.update();
        if (visibility && ctx.state !== 'loading' && visibility()) visibility = null; // built over the first frames
        if (ctx.post && ctx.state !== 'loading') { halls ??= roomEdges(ctx.layers); ctx.post.room = roomShare(halls, cam.position.x, cam.position.y, cam.position.z); }
      },
      /** main.js, when every layer is there and none has been updated yet. */
      prepare() { visibility?.prepare(); },
      dispose() {
        offQuality?.(); offLoaded?.();
        scene.remove(root);
        if (scene.background === bgRT?.texture) scene.background = null;
        if (scene.environment === envRT?.texture) scene.environment = null;
        bgRT?.dispose(); envRT?.dispose(); lutTex?.dispose(); skyMat.dispose();
        cascades.dispose();
        if (ctx.sun === sun) ctx.sun = null;
        if (ctx.atmosphere === atmosphere) ctx.atmosphere = null;
      },
    };
    cascades.update();
    return inst;
  },
};
