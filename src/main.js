// Ça monte — bootstrap, game state machine and render loop. Owner: orchestrator.
// URL parameters (handy for agents/tools):
//   ?layers=terrain,roads   load only these world layers (default: all)
//   ?skipIntro              no flyover, start riding immediately
//   ?cam=x,y,z,tx,ty,tz     static debug camera (implies skipIntro, no player control)
//   ?orbit                  orbit-controls debug camera
//   ?spawn=x,z[,heading]    or ?spawn=dock:<id>   start position
//   ?robot=<seed>           autopilot rides the bike (src/robot/autopilot.js)
//   ?q=low|high             quality preset (shadows etc.)
//   ?debug                  stats overlay + extra logging
//   ?nopost                 no post-processing (src/render/post.js): canvas MSAA, tone mapping in the materials
//   ?post=low|medium|high   post preset (default: from the quality preset);  ?postprof  GPU timing in ctx.post.stats
import * as THREE from 'three';
import { CONFIG } from './core/config.js';
import * as geo from './core/geo.js';
import assets, { loadStats } from './core/assets.js';
import { Heightfield } from './core/heightfield.js';
import { events } from './core/events.js';
import { CollisionWorld } from './physics/collision.js';
import { LAYERS, COLLIDERS } from './world/layers.js';
import { startBootPreload } from './core/preload.js';
import { createPost } from './render/post.js';
import { presetFor } from './render/settings.js';

const T0 = performance.now();
const params = new URLSearchParams(location.search);
const opts = {
  layers: params.get('layers') ? params.get('layers').split(',').filter(Boolean) : null,
  cam: params.get('cam') ? params.get('cam').split(',').map(Number) : null,
  orbit: params.has('orbit'),
  spawn: params.get('spawn'),
  robot: params.get('robot'),
  quality: params.get('q') || 'high',
  debug: params.has('debug'),
};
opts.skipIntro = params.has('skipIntro') || !!opts.cam || opts.orbit || opts.robot !== null;

const game = (window.__game = {
  ready: false, // true once the world is loaded and the intro/ride can start
  state: 'loading',
  timings: { boot: 0, heightfield: 0, layers: {}, colliders: {}, ready: 0 },
  errors: [],
  opts,
});
window.addEventListener('error', (e) => game.errors.push(String(e.message || e)));
window.addEventListener('unhandledrejection', (e) => game.errors.push(String(e.reason?.stack || e.reason)));

// ------------------------------------------------------------------ renderer / scene
const quality = {
  shadows: opts.quality !== 'low',
  pixelRatio: Math.min(window.devicePixelRatio || 1, opts.quality === 'low' ? 1 : 2),
  preset: opts.quality,
  // dynamic resolution (perf): the drawing buffer is pixelRatio × renderScale; renderScale drops in 0.05
  // steps (to minScale) while frames are over budget and climbs back when there is headroom. ?fixedres = off;
  // also off by default under automation (screenshots / benchmarks stay at full size), ?dynres forces it on.
  dynamicResolution: params.has('dynres') || (!params.has('fixedres') && !navigator.webdriver),
  renderScale: 1,
  minScale: 0.75,
  gpuBudgetMs: 14, // GPU ms per frame above which the scale drops (60 fps with headroom for the CPU side)
};
let renderer;
try {
  if (params.has('nogl')) throw new Error('WebGL disabled by ?nogl');
  // reversedDepthBuffer: with float depth (Apple GPUs, most desktop GPUs via ANGLE) this keeps the
  // 0.25 m near plane and the 60 km horizon (Alps across the lake) free of z-fighting. Ignored if
  // EXT_clip_control is missing.
  // With post-processing the scene is anti-aliased by MSAA on the HDR target, so the canvas needs none.
  renderer = new THREE.WebGLRenderer({ antialias: params.has('nopost'), powerPreference: 'high-performance', reversedDepthBuffer: !params.has('noreverse') });
} catch (err) {
  game.errors.push(`webgl: ${err.message}`);
  const box = document.createElement('div');
  box.id = 'nogl';
  box.innerHTML = '<h1>Ça monte</h1><p>This game needs WebGL 2, which isn’t available in this browser or was blocked.</p>'
    + '<p>Try a recent Chrome, Edge, Firefox or Safari on a desktop computer, with hardware acceleration turned on.</p>';
  document.body.appendChild(box);
  game.state = 'nogl';
  throw err;
}
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
// Post-processing (HDR + MSAA → GTAO → bloom → tone mapping → grade). Created before the layers load so they
// can read ctx.post.hdr. Its targets follow the drawing buffer, so dynamic resolution scales them too.
const post = createPost(renderer, {
  enabled: !params.has('nopost'),
  preset: presetFor(quality, params.get('post')),
  profile: params.has('postprof'),
  sun: () => ctx.sun,
});
game.post = post;
const dynres = createDynamicResolution(renderer, quality);
game.dynres = dynres;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = quality.shadows;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.getElementById('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 60000);
camera.position.set(0, 900, 2600);
camera.lookAt(0, 450, -600);
scene.add(camera);

const ctx = {
  THREE, renderer, scene, camera,
  config: CONFIG, geo, assets, events,
  post,           // src/render/post.js: { enabled, hdr, depthTexture, preset, ... }
  heightfield: null, collision: null,
  params: opts, quality,
  focus: new THREE.Vector3(0, 450, 0), // point of interest for LOD / streaming / shadows
  time: 0,
  state: 'loading',
  layers: {},     // name -> loaded layer instance
  spawn: null,    // docks layer may set { x, z, heading, label }
  docks: [],      // docks layer sets the list of docks
  roads: null,    // roads layer sets parsed road data (for HUD / robot)
  sun: null,      // sky layer sets its DirectionalLight
  player: null,
  hud: null,
  progress: () => {},
  _updates: [],
  addUpdate(fn) { this._updates.push(fn); return () => { this._updates = this._updates.filter((f) => f !== fn); }; },
  setState(to) {
    const from = this.state;
    if (from === to) return;
    this.state = game.state = to;
    events.emit('state', { from, to });
  },
};
game.ctx = ctx;

const early = (p) => { p.catch(() => {}); return p; }; // awaited later; no unhandledrejection meanwhile
// The loading screen first: its chunk must not queue behind the boot downloads.
const loadingImport = early(import('./ui/loading.js'));

// ------------------------------------------------------------------ boot preload (perf)
// Start every module import and data request the first frame needs now, in parallel, instead of one
// after another (heightfield -> layers -> player -> HUD -> flyover). Imports are awaited where they used to
// be, so a failing module still only breaks itself.
const wanted = (name) => !opts.layers || opts.layers.includes(name);
const staticCam = !!opts.cam || opts.orbit;
const layerMods = new Map(LAYERS.filter((e) => wanted(e.name)).map((e) => [e.name, early(e.load())]));
const colliderMods = new Map(COLLIDERS.filter((e) => wanted(e.name)).map((e) => [e.name, early(e.load())]));
const playerImport = staticCam ? null : early(import('./player/bike.js'));
const hudImport = early(import('./ui/hud.js'));
const flyoverImport = opts.skipIntro ? null : early(import('./intro/flyover.js'));
const robotImport = opts.robot !== null ? early(import('./robot/autopilot.js')) : null;
// bike.js loads its model + camera rig lazily (import.meta.glob); fetch those chunks now too.
if (playerImport) for (const load of Object.values(import.meta.glob(['./player/bike-model.js', './player/camera-rig.js']))) early(load());
const preload = startBootPreload({ wanted });

// ------------------------------------------------------------------ loading UI
async function optionalImport(path, loader) {
  try {
    return await loader();
  } catch (err) {
    console.warn(`[main] optional module ${path} unavailable:`, err.message);
    game.errors.push(`${path}: ${err.message}`);
    return null;
  }
}

const loadingMod = await optionalImport('ui/loading.js', () => loadingImport);
const loading = loadingMod?.createLoadingScreen?.(ctx) ?? { setProgress() {}, hide() {}, setStatus() {} };
const progressMap = new Map();
ctx.progress = (name, fraction, label) => {
  progressMap.set(name, Math.max(0, Math.min(1, fraction)));
  let sum = 0;
  for (const v of progressMap.values()) sum += v;
  loading.setProgress(sum / Math.max(1, progressMap.size), label || name);
};

// ------------------------------------------------------------------ GPU warm-up (perf)
// Upload textures and compile shader programs while the rest is still downloading, so the first
// flyover frame doesn't stall (it took ~290 ms). compileAsync uses KHR_parallel_shader_compile when
// available, so the main thread stays free. Programs depend on the lights/fog, so wait for the sky.
const uploaded = new WeakSet();
function uploadTextures() {
  scene.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) for (const k in m) {
      const t = m[k];
      if (t && t.isTexture && !t.isRenderTargetTexture && !uploaded.has(t) && t.image && t.version > 0) {
        uploaded.add(t);
        try { renderer.initTexture(t); } catch { /* uploaded on first use instead */ }
      }
    }
  });
}
let warming = null, warmAgain = false;
function warmUp() {
  if (!ctx.layers.sky && wanted('sky')) return;
  if (warming) { warmAgain = true; return; }
  warming = (async () => {
    do {
      warmAgain = false;
      uploadTextures();
      try { await post.withSceneTarget(() => renderer.compileAsync(scene, camera)); } catch { /* compiled on first render instead */ }
    } while (warmAgain);
  })().finally(() => { warming = null; });
}

// ------------------------------------------------------------------ heightfield + collision
const tH = performance.now();
ctx.progress('heightfield', 0, 'Terrain');
ctx.heightfield = await Heightfield.load();
preload.phase2();
ctx.progress('heightfield', 1, 'Terrain');
game.timings.heightfield = Math.round(performance.now() - tH);

ctx.collision = new CollisionWorld(ctx.heightfield);
const b = CONFIG.bounds;
ctx.collision.addBounds({ xMin: b.xMin + 5, xMax: b.xMax - 5, zMin: b.zMin + 5, zMax: b.zMax - 5 });

// ------------------------------------------------------------------ layers + colliders
for (const entry of LAYERS) if (wanted(entry.name)) ctx.progress(`layer:${entry.name}`, 0);

const layerJobs = LAYERS.filter((e) => wanted(e.name)).map(async (entry) => {
  const t = performance.now();
  try {
    const mod = await layerMods.get(entry.name);
    const layer = mod.default;
    const inst = (await layer.load(ctx)) || {};
    ctx.layers[entry.name] = inst;
    warmUp();
    game.timings.layers[entry.name] = Math.round(performance.now() - t);
    events.emit('layer:loaded', { name: entry.name, ms: game.timings.layers[entry.name] });
  } catch (err) {
    console.error(`[main] layer ${entry.name} failed`, err);
    game.errors.push(`layer ${entry.name}: ${err.stack || err}`);
  } finally {
    ctx.progress(`layer:${entry.name}`, 1, entry.name);
  }
});

const colliderJobs = COLLIDERS.filter((e) => wanted(e.name)).map(async (entry) => {
  const t = performance.now();
  try {
    const mod = await colliderMods.get(entry.name);
    await mod.registerColliders(ctx.collision, { assets, heightfield: ctx.heightfield, config: CONFIG });
    game.timings.colliders[entry.name] = Math.round(performance.now() - t);
  } catch (err) {
    console.error(`[main] colliders ${entry.name} failed`, err);
    game.errors.push(`colliders ${entry.name}: ${err.stack || err}`);
  }
});

await Promise.all([...layerJobs, ...colliderJobs]);

// Fallbacks so a single layer can be tested in isolation.
if (!ctx.layers.terrain || ctx.layers.terrain.stub) addDebugTerrain();
if (!ctx.layers.sky || ctx.layers.sky.stub) addDefaultLights();

// ------------------------------------------------------------------ spawn, player, HUD, intro
function resolveSpawn() {
  if (opts.spawn) {
    if (opts.spawn.startsWith('dock:')) {
      const d = ctx.docks.find((k) => String(k.id) === opts.spawn.slice(5));
      if (d) return { x: d.spawn?.x ?? d.x, z: d.spawn?.z ?? d.z, heading: d.spawn?.heading ?? d.heading ?? 0, label: d.name };
    } else {
      const [x, z, h] = opts.spawn.split(',').map(Number);
      if (Number.isFinite(x) && Number.isFinite(z)) return { x, z, heading: Number.isFinite(h) ? h : 0, label: 'custom' };
    }
  }
  return ctx.spawn ?? { ...CONFIG.fallbackSpawn, label: CONFIG.places.riponne.name };
}
const spawn = resolveSpawn();
game.spawn = spawn;

if (!staticCam) {
  const playerMod = await optionalImport('player/bike.js', () => playerImport);
  if (playerMod?.createPlayer) {
    try {
      ctx.player = await playerMod.createPlayer(ctx, spawn);
    } catch (err) {
      console.error('[main] player failed', err);
      game.errors.push(`player: ${err.stack || err}`);
    }
  }
}

const hudMod = await optionalImport('ui/hud.js', () => hudImport);
try { ctx.hud = hudMod?.createHud ? await hudMod.createHud(ctx) : null; } catch (err) {
  console.error('[main] hud failed', err); game.errors.push(`hud: ${err.stack || err}`);
}

let flyover = null;
if (!opts.skipIntro && ctx.player) {
  const flyMod = await optionalImport('intro/flyover.js', () => flyoverImport);
  try { flyover = flyMod?.createFlyover ? await flyMod.createFlyover(ctx, { landing: spawn }) : null; ctx.flyover = flyover; } catch (err) {
    console.error('[main] flyover failed', err); game.errors.push(`flyover: ${err.stack || err}`);
  }
}

let autopilot = null;
if (opts.robot !== null && ctx.player) {
  const robotMod = await optionalImport('robot/autopilot.js', () => robotImport);
  try { autopilot = robotMod?.createAutopilot ? await robotMod.createAutopilot(ctx, ctx.player, { seed: Number(opts.robot) || 1 }) : null; } catch (err) {
    console.error('[main] autopilot failed', err); game.errors.push(`autopilot: ${err.stack || err}`);
  }
}

// Debug cameras
let orbitControls = null;
if (opts.cam) setCamera(...opts.cam);
if (opts.orbit) {
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  orbitControls = new OrbitControls(camera, renderer.domElement);
  orbitControls.target.set(CONFIG.places.cathedral.x, 500, CONFIG.places.cathedral.z);
  camera.position.set(CONFIG.places.cathedral.x + 400, 800, CONFIG.places.cathedral.z + 600);
  orbitControls.update();
}

function setCamera(x, y, z, tx, ty, tz) {
  // Tools/debug: a static camera. Takes control away from the player/flyover until teleport().
  if (ctx.state === 'ride' || ctx.state === 'flyover') {
    ctx.player?.setActive?.(false);
    if (ctx.state === 'flyover') { flyover?.dispose?.(); flyover = null; }
    ctx.setState('debug');
  }
  camera.position.set(x, y, z);
  camera.lookAt(tx, ty, tz);
  ctx.focus.set(tx, ty, tz);
  camera.updateMatrixWorld();
}

function startRide() {
  flyover?.dispose?.();
  flyover = null;
  ctx.flyover = null;
  ctx.player?.setActive?.(true);
  ctx.setState('ride');
}

// ------------------------------------------------------------------ main loop
const timer = new THREE.Timer();
timer.connect?.(document); // pauses delta while the tab is hidden
const LAYER_NAMES = LAYERS.map((l) => l.name);
let lastNear = camera.near;
function adaptNearPlane() {
  // Near plane grows with altitude above ground: crisp depth when flying high, no clipping on the bike.
  const gy = ctx.heightfield.getHeight(camera.position.x, camera.position.z);
  const agl = Math.max(0, camera.position.y - gy);
  const near = Math.min(40, Math.max(0.25, agl * 0.02));
  if (Math.abs(near - lastNear) / lastNear > 0.15) {
    camera.near = near; lastNear = near; camera.updateProjectionMatrix();
  }
}

function frame(timestamp) {
  timer.update(timestamp);
  const dt = Math.min(timer.getDelta(), 0.1);
  ctx.time += dt;
  if (ctx.state === 'flyover' && flyover) {
    if (flyover.update(dt)) startRide();
  } else if (ctx.state === 'ride' && ctx.player) {
    autopilot?.update?.(dt);
    ctx.player.update(dt);
  }
  if (ctx.state === 'ride' && ctx.player?.position) ctx.focus.copy(ctx.player.position);
  else if (flyover?.focus) ctx.focus.copy(flyover.focus);
  orbitControls?.update();
  for (const name of LAYER_NAMES) ctx.layers[name]?.update?.(dt, ctx);
  for (const fn of ctx._updates) fn(dt, ctx);
  ctx.hud?.update?.(dt, ctx);
  adaptNearPlane();
  dynres.render(scene, camera, dt);
  game.frames = (game.frames || 0) + 1;
}

events.on?.('quality', () => { // the HUD menu sets quality.pixelRatio (and the renderer's) directly
  dynres.apply();
  post.setPreset(presetFor(quality, params.get('post')));
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' && (ctx.state === 'ride' || ctx.state === 'paused')) {
    ctx.setState(ctx.state === 'paused' ? 'ride' : 'paused');
  }
});

// Last warm-up with the first flyover pose (or the ride/debug camera) in place.
{
  const tW = performance.now();
  await warming;
  uploadTextures();
  try { await post.withSceneTarget(() => renderer.compileAsync(scene, camera)); } catch { /* compiled on first render instead */ }
  game.timings.warmup = Math.round(performance.now() - tW);
}

loading.hide();
game.timings.ready = Math.round(performance.now() - T0);
game.loadStats = loadStats;
performance.mark('ca:ready');
game.ready = true;

if (flyover) {
  ctx.setState('flyover');
} else if (ctx.player && !staticCam) {
  ctx.player.setActive?.(true);
  ctx.setState('ride');
} else {
  ctx.setState('debug');
}
renderer.setAnimationLoop(frame);
// The request cache dedupes boot loads (layer + colliders, prefetches); free the bytes now.
assets.clearCache?.();
assets.keepRequests?.(false);

// ------------------------------------------------------------------ tool hooks
Object.assign(game, {
  setCamera,
  teleport(x, z, heading = 0) {
    if (!ctx.player) return;
    ctx.player.teleport?.(x, z, heading);
    ctx.player.setActive?.(true);
    ctx.setState('ride');
  },
  skipIntro() { if (ctx.state === 'flyover') { flyover?.skip?.(); startRide(); } },
  renderOnce() { post.render(scene, camera); },
});
if (opts.debug) console.info('[main] ready', JSON.stringify(game.timings), ctx.collision.stats());

// ------------------------------------------------------------------ dynamic resolution (perf)
// Budget: 60 fps. With EXT_disjoint_timer_query_webgl2 the decision uses the GPU time of the frame (so a
// CPU-bound frame doesn't blur the picture for nothing): down when the GPU EMA > quality.gpuBudgetMs (14)
// for 1 s, up when < 65 % of it for 3 s. Without it, the rAF interval: down when > 20 ms for 1 s; a cautious up-probe every 8 s
// (back-off doubles when the probe makes it slow again). Resizing the drawing buffer is the only cost,
// at most twice a second. game.dynres.enabled = false freezes it at 1 (benchmarks).
function createDynamicResolution(renderer, quality) {
  const gl = renderer.getContext();
  const ext = quality.dynamicResolution ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null;
  const queries = [];             // in flight, oldest first
  let ema = 0, slowT = 0, fastT = 0, probeWait = 8, sinceChange = 0, applied = -1;
  const INTERVAL_HIGH = 20;
  const api = {
    enabled: quality.dynamicResolution,
    gpuMs: null,
    apply() {
      const pr = quality.pixelRatio * (api.enabled ? quality.renderScale : 1);
      if (pr === applied) return;
      applied = pr;
      renderer.setPixelRatio(pr);
      renderer.setSize(window.innerWidth, window.innerHeight);
    },
    set(scale) {
      quality.renderScale = Math.max(quality.minScale, Math.min(1, Math.round(scale * 20) / 20));
      sinceChange = 0; slowT = fastT = 0;
      api.apply();
    },
    render(scene, camera, dt) {
      if (!api.enabled) {
        if (quality.renderScale !== 1) api.set(1);
        post.render(scene, camera);
        return;
      }
      let q = null;
      if (ext && queries.length < 4) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
      post.render(scene, camera);
      if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); queries.push(q); }
      let sample = null;
      if (ext) {
        while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
          const qq = queries.shift();
          if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) sample = gl.getQueryParameter(qq, gl.QUERY_RESULT) / 1e6;
          gl.deleteQuery(qq);
        }
        if (sample !== null) api.gpuMs = sample;
      } else if (dt > 0) sample = dt * 1000;
      sinceChange += dt;
      if (sample === null || ctx.state === 'loading') return;
      ema = ema ? ema + (sample - ema) * 0.1 : sample;
      const high = ext ? quality.gpuBudgetMs : INTERVAL_HIGH;
      slowT = ema > high ? slowT + dt : 0;
      fastT = (ext ? ema < quality.gpuBudgetMs * 0.65 : ema < 1000 / 60 * 1.05) ? fastT + dt : 0;
      if (sinceChange < 0.5) return;
      if (slowT > 1 && quality.renderScale > quality.minScale) {
        if (!ext && sinceChange < 2) probeWait = Math.min(64, probeWait * 2); // the last up-probe was too much
        api.set(quality.renderScale - 0.05);
      } else if (quality.renderScale < 1 && fastT > (ext ? 3 : probeWait)) {
        api.set(quality.renderScale + 0.05);
      }
    },
  };
  return api;
}

// ------------------------------------------------------------------ fallbacks
function addDebugTerrain() {
  const hf = ctx.heightfield;
  const step = 4; // every 4th vertex = 8 m
  const nx = Math.floor((hf.cols - 1) / step) + 1;
  const nz = Math.floor((hf.rows - 1) / step) + 1;
  const pos = new Float32Array(nx * nz * 3);
  const col = new Float32Array(nx * nz * 3);
  const c = new THREE.Color();
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const k = j * nx + i;
    const x = hf.x0 + i * step * hf.res, z = hf.z0 + j * step * hf.res;
    const y = hf.heightAt(i * step, j * step);
    pos.set([x, y, z], k * 3);
    const t = (y - hf.lakeLevel) / (hf.max - hf.lakeLevel);
    c.setHSL(0.25 - t * 0.15, 0.25, 0.35 + t * 0.35);
    col.set([c.r, c.g, c.b], k * 3);
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, bb = a + 1, cc = a + nx, d = cc + 1;
    idx.push(a, cc, bb, bb, cc, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
  m.receiveShadow = true;
  m.name = 'debug-terrain';
  scene.add(m);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(40000, 40000).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x2f6f9f, roughness: 0.3 }));
  water.position.y = hf.lakeLevel + 0.02;
  water.name = 'debug-water';
  scene.add(water);
}

function addDefaultLights() {
  scene.background = new THREE.Color(0xa9c8e8);
  scene.fog = new THREE.Fog(0xa9c8e8, 1500, 9000);
  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6f604c, 1.4));
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
  sun.position.set(-600, 1400, 900);
  scene.add(sun);
  ctx.sun = sun;
}
