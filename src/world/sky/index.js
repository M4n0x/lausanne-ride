// Sky layer — owner: sky agent.
// Golden-hour light over Lake Geneva: analytic sky dome (baked once into a cube map → scene.background),
// PMREM environment, warm sun (DirectionalLight, ctx.sun) with a texel-snapped shadow box that follows
// ctx.focus, cool hemisphere fill and exponential haze whose colour matches the sky's horizon on screen.
import { sunDirection, lightBasis, snapToTexels, shadowHalfExtent, displayColor, RIDE_HALF, SHADOW_LAYER } from './math.js';

// Shadow-pass cost (perf): with the big aerial shadow box (flyover / debug cams) the shadow map is only
// re-rendered when the box has moved and at most every AERIAL_EVERY frames (the light is moved only on
// those frames, so the map and its matrix always agree), plus every AERIAL_REFRESH frames for moving
// casters. Riding: every frame, as before.
const AERIAL_EVERY = 3;
const AERIAL_REFRESH = 30;

// ------------------------------------------------------------------ look (tweak here)
export const SKY = {
  azimuth: 235, // ° clockwise from north (SW)
  elevation: 30, // ° above horizon
  exposure: 0.95,
  // HDR linear radiance of the dome
  zenith: [0.035, 0.15, 0.40],
  horizon: [0.52, 0.53, 0.55], // haze band = fog colour (after tone mapping)
  sunHaze: [1.0, 0.74, 0.42], // warm forward scattering around the sun
  ground: [0.22, 0.19, 0.15], // below-horizon radiance for the environment map only
  disc: 40,
  // lights
  sunColor: 0xffd29c, sunIntensity: 4.6,
  hemiSky: 0xdfe2e8, hemiGround: 0xa08462, hemiIntensity: 0.7,
  envIntensity: 0.3,
  fogDensity: 0.000048, // FogExp2: 3 km → 2 %, 15 km → 41 %, 30 km → 87 %
  shadowMap: 2048,
};

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */`
uniform vec3 uSunDir, uZenith, uHorizon, uSunHaze, uGround;
uniform float uDisc, uGroundMix;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  float hp = max(h, 0.0);
  float cs = dot(d, uSunDir);
  float cp = max(cs, 0.0);

  // horizon haze → zenith blue (haze band hugs the horizon)
  float t = 1.0 - exp(-hp * 5.5);
  vec3 col = mix(uHorizon, uZenith, t);
  // Everything directional fades to zero exactly at the horizon so the haze band = fog colour.
  float lift = smoothstep(0.0, 0.08, h);
  // sky is a touch brighter on the sun side, deeper opposite
  col *= mix(1.0, 0.88 + 0.24 * (0.5 + 0.5 * cs), lift);

  // warm forward scattering
  float broad = pow(cp, 4.0) * 0.09;
  float mie = pow(cp, 40.0) * 0.28 + pow(cp, 260.0) * 1.4 + pow(cp, 2400.0) * 4.0;
  col += uSunHaze * (broad + mie) * lift;
  // sun disc (soft limb)
  col += uDisc * vec3(1.0, 0.93, 0.82) * smoothstep(0.999965, 0.999985, cs) * lift;

  // below the horizon: haze (background) or ground bounce (environment)
  float below = smoothstep(0.0, 0.12, -h);
  col = mix(col, mix(uHorizon, uGround, uGroundMix), below);
  gl_FragColor = vec4(col, 1.0);
}`;

export default {
  name: 'sky',
  async load(ctx) {
    const { THREE, renderer, scene, quality } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:sky';
    scene.add(root);

    const d = sunDirection(SKY.azimuth, SKY.elevation);
    const sunDir = new THREE.Vector3(d.x, d.y, d.z);

    // ---------------------------------------------------------------- tone mapping
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = SKY.exposure;

    // ---------------------------------------------------------------- sky dome → cube maps (once)
    const skyMat = new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide,
      depthWrite: false, depthTest: false, fog: false, toneMapped: false,
      uniforms: {
        uSunDir: { value: sunDir.clone() },
        uZenith: { value: new THREE.Vector3(...SKY.zenith) },
        uHorizon: { value: new THREE.Vector3(...SKY.horizon) },
        uSunHaze: { value: new THREE.Vector3(...SKY.sunHaze) },
        uGround: { value: new THREE.Vector3(...SKY.ground) },
        uDisc: { value: SKY.disc },
        uGroundMix: { value: 0 },
      },
    });
    const skyScene = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), skyMat);
    skyScene.add(dome);

    const bake = (size, disc, groundMix) => {
      const rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false });
      const cam = new THREE.CubeCamera(0.1, 100, rt);
      skyMat.uniforms.uDisc.value = disc;
      skyMat.uniforms.uGroundMix.value = groundMix;
      cam.update(renderer, skyScene); // render targets are never tone-mapped → linear HDR
      return rt;
    };
    const bgRT = bake(1024, SKY.disc, 0); // background: crisp disc, haze below horizon
    const envSrc = bake(256, 0, 1); // environment: no disc (the DirectionalLight already gives the specular), ground below
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromCubemap(envSrc.texture);
    pmrem.dispose();
    envSrc.dispose();
    skyMat.dispose();
    dome.geometry.dispose();

    scene.background = bgRT.texture;
    scene.backgroundIntensity = 1;
    scene.environment = envRT.texture;
    scene.environmentIntensity = SKY.envIntensity;

    // ---------------------------------------------------------------- fog (display-space horizon colour)
    const fogRGB = displayColor(SKY.horizon, SKY.exposure);
    const fogColor = new THREE.Color().setRGB(fogRGB[0], fogRGB[1], fogRGB[2], THREE.LinearSRGBColorSpace);
    scene.fog = new THREE.FogExp2(fogColor, SKY.fogDensity);

    // ---------------------------------------------------------------- lights
    const hemi = new THREE.HemisphereLight(SKY.hemiSky, SKY.hemiGround, SKY.hemiIntensity);
    hemi.name = 'sky:fill';
    root.add(hemi);

    const sun = new THREE.DirectionalLight(SKY.sunColor, SKY.sunIntensity);
    sun.name = 'sky:sun';
    root.add(sun, sun.target);
    ctx.sun = sun;

    const shadowsOn = !!quality?.shadows;
    sun.castShadow = shadowsOn;
    if (shadowsOn) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap; // PCFSoft was removed in r18x (falls back with a warning)
      sun.shadow.mapSize.set(SKY.shadowMap, SKY.shadowMap);
      sun.shadow.radius = 2;
      // shadow-only proxies (e.g. simplified buildings) live on SHADOW_LAYER; the main camera never sees them
      sun.shadow.camera.layers.enable(0);
      sun.shadow.camera.layers.enable(SHADOW_LAYER);
    }

    const basis = lightBasis(d);
    const fwd = new THREE.Vector3();
    const cam = ctx.camera;
    let lastHalf = -1;
    const center = { x: 0, y: 0, z: 0 };
    const placed = { x: NaN, y: NaN, z: NaN, half: -1 };
    let sinceShadow = 0;

    function placeSun() {
      // Shadow box centre: the focus, pushed ahead of the camera while riding so most of the box
      // lies in view. Snapped to the shadow texel grid (light space) → no shimmer.
      const state = ctx.state;
      const f = ctx.focus;
      const camDist = cam.position.distanceTo(f);
      const gy = ctx.heightfield ? ctx.heightfield.getHeight(cam.position.x, cam.position.z) : 0;
      const half = shadowsOn ? shadowHalfExtent(state, camDist, Math.max(0, cam.position.y - gy)) : RIDE_HALF;
      center.x = f.x; center.y = f.y; center.z = f.z;
      if (half <= RIDE_HALF) {
        cam.getWorldDirection(fwd);
        fwd.y = 0;
        if (fwd.lengthSq() > 1e-6) {
          fwd.normalize();
          center.x += fwd.x * half * 0.45;
          center.z += fwd.z * half * 0.45;
        }
      }
      const texel = (2 * half) / SKY.shadowMap;
      const c = inst.snap ? snapToTexels(center, basis, texel) : center;
      if (shadowsOn) {
        const sm = renderer.shadowMap;
        sinceShadow++;
        if (half > RIDE_HALF && inst.throttle) {
          const moved = c.x !== placed.x || c.y !== placed.y || c.z !== placed.z || half !== placed.half;
          sm.autoUpdate = false;
          if (!((moved && sinceShadow >= AERIAL_EVERY) || sinceShadow >= AERIAL_REFRESH || placed.half < 0)) return;
          sm.needsUpdate = true;
        } else {
          sm.autoUpdate = true;
        }
        sinceShadow = 0;
        placed.x = c.x; placed.y = c.y; placed.z = c.z; placed.half = half;
      }
      const dist = Math.max(400, half * 1.3); // far enough up-sun to catch tall casters
      sun.target.position.set(c.x, c.y, c.z);
      sun.position.set(c.x + d.x * dist, c.y + d.y * dist, c.z + d.z * dist);
      sun.target.updateMatrixWorld();
      sun.updateMatrixWorld();
      if (shadowsOn && half !== lastHalf) {
        lastHalf = half;
        const sc = sun.shadow.camera;
        sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
        sc.near = 1; sc.far = dist * 2;
        sc.updateProjectionMatrix();
        // Biases scale with texel size (world units) and depth range.
        sun.shadow.normalBias = texel * 0.6;
        sun.shadow.bias = -(texel * 0.4) / (sc.far - sc.near);
        sun.shadow.radius = half <= RIDE_HALF ? 2.0 : 1.2;
      }
    }
    const inst = {
      sun, hemi, sunDir,
      fogColor,
      snap: true, // texel snapping of the shadow box (debug toggle for the shimmer test)
      throttle: true, // aerial shadow-map updates every few frames only (perf; debug toggle)
      update() { placeSun(); },
      dispose() {
        scene.remove(root);
        if (scene.background === bgRT.texture) scene.background = null;
        if (scene.environment === envRT.texture) scene.environment = null;
        bgRT.dispose(); envRT.dispose();
        sun.shadow.map?.dispose();
        if (ctx.sun === sun) ctx.sun = null;
      },
    };
    placeSun();
    return inst;
  },
};
