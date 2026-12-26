// Cascaded sun shadows — owner: sky agent.
//
// SKY_CASCADES DirectionalLights with the same colour and direction; each owns one nested, texel-snapped ortho
// shadow box. The global lights_fragment_begin patch (chunks.js) treats them as one sun and samples the finest
// box containing the fragment. Light 0 is `ctx.sun` (the public DirectionalLight).
//
// Update budget (≤ 3 shadow renders per frame; usually 2): cascade 0 every frame (the rider and nearby traffic
// move), cascades 1 and 2 on alternate frames, and only when their snapped box moved or every REFRESH frames
// (moving casters). A cascade's light is only moved on the frames its map is re-rendered, so the shadow matrix
// used by the main pass always matches its map.
import { lightBasis, snapToTexels, cascadeHalves, SHADOW_LAYER, SHADOW_PROXY_LAYER, SHADOW_NEAR_LAYER, NEAR_CASCADES } from './math.js';
import { SKY_CASCADES } from './chunks.js';

const REFRESH = [1, 8, 16]; // max frames between re-renders per cascade
// (w19) The wide map holds nothing that moves (cars, trams and people cast into the two finer ones), and its box is snapped to its texels: drawn
// anew it looks the same, only its edges, 700 m away, move on. So it waits, unless its middle has moved by a twentieth of its half.
const RIDE_MIN = [1, 1, 8], AERIAL_MIN = [1, 2, 8], LAG = 0.05;
const qp = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
/** Shadow bias in shadow-map texels (URL ?nbias= ?dbias= for tuning). */
export const BIAS = { late: 1, normal: Number(qp.get('nbias')) || 1.5, depth: Number(qp.get('dbias')) || 1.2 };
const RADIUS = [2.0, 1.6, 1.2]; // PCF radius (texels): soft near, the texel size softens the far ones anyway

export function createCascades(ctx, { root, dir, color, intensity, mapSize = 2048 }) {
  const { THREE, renderer, camera: cam } = ctx;
  const basis = lightBasis(dir);
  const lights = [];
  for (let k = 0; k < SKY_CASCADES; k++) {
    const l = new THREE.DirectionalLight(color, intensity);
    l.name = k === 0 ? 'sky:sun' : `sky:sun-c${k}`;
    l.shadow.mapSize.set(mapSize, mapSize);
    l.shadow.autoUpdate = false;
    l.shadow.camera.userData.map = k; // casters.js
    l.shadow.camera.layers.enable(0);
    l.shadow.camera.layers.enable(SHADOW_LAYER);
    if (k < NEAR_CASCADES) l.shadow.camera.layers.enable(SHADOW_NEAR_LAYER); // near-only detail casters
    root.add(l, l.target);
    lights.push(l);
  }
  const state = lights.map(() => ({ x: NaN, y: NaN, z: NaN, half: -1, since: 1e9 }));
  const fwd = new THREE.Vector3();
  let frame = 0;
  let enabled = false;
  let proxyMode = false;

  function setEnabled(on) {
    enabled = !!on;
    renderer.shadowMap.enabled = enabled;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    for (let k = 0; k < lights.length; k++) {
      const l = lights[k];
      l.castShadow = enabled;
      // without shadows the extra cascades must not exist for the shader (it would add the sun 3×)
      l.visible = k === 0 || enabled;
      state[k].half = -1;
    }
    aim();
  }

  /** Without shadows nothing calls place(): point the one sun left (three's default is straight overhead). */
  function aim() {
    if (enabled) return;
    lights[0].target.position.set(0, 0, 0);
    lights[0].position.copy(dir).multiplyScalar(400);
    lights[0].target.updateMatrixWorld();
    lights[0].updateMatrixWorld();
  }

  /** Far cascade: simplified proxies only, once a layer provides them (SHADOW_PROXY_LAYER). */
  function setProxyMode(on) {
    proxyMode = !!on;
    const far = lights[lights.length - 1].shadow.camera.layers;
    far.set(0);
    far.enable(proxyMode ? SHADOW_PROXY_LAYER : SHADOW_LAYER);
  }

  function place(k, c, half) {
    const l = lights[k];
    const dist = Math.max(400, half * 1.3); // far enough up-sun to catch tall casters
    l.target.position.set(c.x, c.y, c.z);
    l.position.set(c.x + dir.x * dist, c.y + dir.y * dist, c.z + dir.z * dist);
    l.target.updateMatrixWorld();
    l.updateMatrixWorld();
    const sc = l.shadow.camera;
    if (sc.right !== half || sc.far !== dist * 2) {
      sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half;
      sc.near = 1; sc.far = dist * 2;
      sc.updateProjectionMatrix();
    }
    const texel = (2 * half) / l.shadow.mapSize.x;
    // normal offset ~1 texel kills acne on sun-grazing walls; depth bias tiny (no peter-panning)
    l.shadow.normalBias = texel * BIAS.normal * BIAS.late; // late: index.js, for a low sun
    l.shadow.bias = -(texel * BIAS.depth) / (sc.far - sc.near);
    l.shadow.radius = RADIUS[k] ?? 1;
    l.shadow.needsUpdate = true;
  }

  function update() {
    frame++;
    if (!enabled) return;
    const st = ctx.state;
    const riding = st === 'ride' || st === 'paused';
    const f = ctx.focus;
    const camDist = cam.position.distanceTo(f);
    const gy = ctx.heightfield ? ctx.heightfield.getHeight(cam.position.x, cam.position.z) : 0;
    const halves = cascadeHalves(st, camDist, Math.max(0, cam.position.y - gy));
    cam.getWorldDirection(fwd);
    fwd.y = 0;
    const hasFwd = fwd.lengthSq() > 1e-6;
    if (hasFwd) fwd.normalize();
    for (let k = 0; k < lights.length; k++) {
      const s = state[k];
      s.since++;
      const half = halves[k];
      // riding: boxes start just behind the camera and reach ahead; flying: centred on the look-at point
      const c = riding
        ? { x: cam.position.x, y: f.y, z: cam.position.z }
        : { x: f.x, y: f.y, z: f.z };
      if (riding && hasFwd) { c.x += fwd.x * half * 0.7; c.z += fwd.z * half * 0.7; }
      const texel = (2 * half) / lights[k].shadow.mapSize.x;
      const p = snapToTexels(c, basis, texel);
      const moved = p.x !== s.x || p.y !== s.y || p.z !== s.z || half !== s.half;
      let go;
      if (k === 0) go = true;
      else if (s.half < 0) go = true;
      else {
        const due = s.since >= (riding ? RIDE_MIN : AERIAL_MIN)[k] || half !== s.half || Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z) > LAG * half;
        go = riding ? (frame % 2 === k % 2) && ((moved && due) || s.since >= REFRESH[k]) : (moved && due) || s.since >= REFRESH[k] * 2;
      }
      if (!go) continue;
      s.x = p.x; s.y = p.y; s.z = p.z; s.half = half; s.since = 0;
      place(k, p, half);
    }
  }

  function setLight(col, inten) {
    for (const l of lights) { l.color.copy(col); l.intensity = inten; }
  }

  /** The sun moved a little: every map follows when it is drawn anew anyway (the nearest at once), a few centimetres late at most. */
  function turn(d) {
    dir = d;
    Object.assign(basis, lightBasis(d));
  }

  function setDirection(d) {
    dir = d;
    Object.assign(basis, lightBasis(d));
    for (const s of state) s.half = -1;
    aim();
  }

  return {
    lights,
    sun: lights[0],
    update,
    setEnabled,
    setProxyMode,
    /** Shadow-map size of every cascade (quality tiers); the maps are rebuilt on the next frame. */
    setMapSize(n) {
      lights.forEach((l, k) => {
        if (l.shadow.mapSize.x === n) return;
        l.shadow.mapSize.set(n, n); l.shadow.map?.dispose(); l.shadow.map = null; state[k].half = -1;
      });
    },
    setLight,
    setDirection,
    turn,
    get enabled() { return enabled; },
    get proxyMode() { return proxyMode; },
    stats: () => state.map((s, k) => ({ half: s.half, since: s.since, texel: s.half > 0 ? (2 * s.half) / lights[k].shadow.mapSize.x : null })),
    dispose() { for (const l of lights) { l.shadow.map?.dispose(); l.dispose?.(); } },
  };
}
