// Horizon layer — everything beyond the playable core. Owner: horizon agent.
//
// 1. Context ring (render-only): swissALTI3D terrain (10 m grid, RTIN-simplified) + SWISSIMAGE
//    2.5–5 m/px, a 10.24 km square around the core. Its inner edge is tucked just under the core
//    terrain's outer edge (the core heightfield was baked into it), so there is no seam or cliff.
// 2. Far backdrop: 131 km square of open DEM (AWS terrain tiles, 64 m grid, RTIN-simplified with a
//    view-dependent error budget, earth curvature applied) draped with Sentinel-2 cloudless,
//    stylised snow above ~1900 m and an aerial-perspective haze that blends into the sky's fog.
//    Loaded after the ring, without blocking `load()`.
// Loading order (perf): load() only awaits horizon.json + the ring mesh (0.23 MB) and shows it with a flat
// placeholder colour. The rest (≈ 2.5 MB) starts after the first rendered frame (second update()): first
// what the opening shot sees — ring texture + building blocks (`instance.primary`) —, then the far backdrop.
// Textures are decoded off-thread (ImageBitmap); textures and programs are uploaded/compiled before the
// meshes are swapped in, so nothing delays `ready` or stalls a frame. `instance.ready` = everything in.
// Data: public/data/horizon/ (see pipeline/horizon/README.md). 2 draw calls, no colliders.
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const EARTH_K = (1 - 0.13) / (2 * 6371000); // curvature + refraction drop = d² · K (baked into far mesh)
const DEFAULT_HAZE = 0xc6d3df;
const PLACEHOLDER_LAND = [96, 104, 84]; // sRGB, ≈ the ring imagery's mean land colour (until ring.webp is in)
const BITMAP_OPTS = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

async function decodeMesh(THREE, assets, m) {
  const buf = new Uint8Array(await assets.loadBinary(`horizon/${m.file}`));
  await MeshoptDecoder.ready;
  const vb = new Uint8Array(m.vertexCount * 8);
  MeshoptDecoder.decodeVertexBuffer(vb, m.vertexCount, 8, buf.subarray(0, m.vertexBytes));
  const ib = new Uint32Array(m.indexCount);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ib.buffer), m.indexCount, 4, buf.subarray(m.vertexBytes, m.vertexBytes + m.indexBytes));
  const dv = new DataView(vb.buffer);
  const pos = new Float32Array(m.vertexCount * 3);
  const nor = new Float32Array(m.vertexCount * 3);
  let yMin = Infinity, yMax = -Infinity;
  for (let v = 0, o = 0; v < m.vertexCount; v++, o += 8) {
    const y = m.hOff + dv.getUint16(o + 4, true) * m.hScale;
    pos[v * 3] = m.x0 + dv.getUint16(o, true) * m.res;
    pos[v * 3 + 1] = y;
    pos[v * 3 + 2] = m.z0 + dv.getUint16(o + 2, true) * m.res;
    const nx = dv.getInt8(o + 6) / 127, nz = dv.getInt8(o + 7) / 127;
    nor[v * 3] = nx; nor[v * 3 + 1] = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)); nor[v * 3 + 2] = nz;
    if (y < yMin) yMin = y;
    if (y > yMax) yMax = y;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(ib, 1));
  const ext = m.res * (m.n - 1);
  g.boundingBox = new THREE.Box3(new THREE.Vector3(m.x0, yMin, m.z0), new THREE.Vector3(m.x0 + ext, yMax, m.z0 + ext));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

/** Ring building blocks: 12-byte vertices (i16 x/4, i16 z/4, u16 (y-300)*20, i8 nx, i8 nz, u8 rgb). */
async function decodeBuildings(THREE, assets, m) {
  const buf = new Uint8Array(await assets.loadBinary(`horizon/${m.file}`));
  await MeshoptDecoder.ready;
  const vb = new Uint8Array(m.vertexCount * 12);
  MeshoptDecoder.decodeVertexBuffer(vb, m.vertexCount, 12, buf.subarray(0, m.vertexBytes));
  const ib = new Uint32Array(m.indexCount);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ib.buffer), m.indexCount, 4, buf.subarray(m.vertexBytes, m.vertexBytes + m.indexBytes));
  const dv = new DataView(vb.buffer);
  const n = m.vertexCount;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const c = i / 255; lin[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
  for (let v = 0, o = 0; v < n; v++, o += 12) {
    pos[v * 3] = dv.getInt16(o, true) * m.xyScale;
    pos[v * 3 + 1] = m.hOff + dv.getUint16(o + 4, true) * m.hScale;
    pos[v * 3 + 2] = dv.getInt16(o + 2, true) * m.xyScale;
    const nx = dv.getInt8(o + 6) / 127, nz = dv.getInt8(o + 7) / 127;
    nor[v * 3] = nx; nor[v * 3 + 1] = Math.sqrt(Math.max(0, 1 - nx * nx - nz * nz)); nor[v * 3 + 2] = nz;
    col[v * 3] = lin[vb[o + 8]]; col[v * 3 + 1] = lin[vb[o + 9]]; col[v * 3 + 2] = lin[vb[o + 10]];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(new THREE.BufferAttribute(ib, 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function setupTexture(THREE, ctx, t) {
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Texture decoded off the main thread (ImageBitmap, pre-flipped like TextureLoader's flipY). */
async function loadTexture(THREE, ctx, rel, priority = 'low') {
  const url = ctx.assets.dataUrl ? ctx.assets.dataUrl(rel) : `data/${rel}`;
  if (typeof createImageBitmap !== 'function') {
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(url, (t) => resolve(setupTexture(THREE, ctx, t)), undefined, reject);
    });
  }
  const res = await fetch(url, { priority });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  const bmp = await createImageBitmap(await res.blob(), BITMAP_OPTS);
  const t = new THREE.Texture(bmp);
  t.flipY = false; // already flipped
  t.needsUpdate = true;
  return setupTexture(THREE, ctx, t);
}

/** 1×1 placeholder (sRGB colour). */
function solidTexture(THREE, rgb) {
  const t = new THREE.DataTexture(new Uint8Array([rgb[0], rgb[1], rgb[2], 255]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Upload textures + compile programs off the critical frame (KHR_parallel_shader_compile when available). */
async function warm(ctx, obj) {
  const { renderer, camera, scene } = ctx;
  obj.traverse?.((o) => { const m = o.material; if (m?.map) renderer.initTexture?.(m.map); });
  try { await renderer.compileAsync?.(obj, camera, scene); } catch { /* compiled on first render instead */ }
}

/** GLSL: piecewise-linear world -> texture coordinate warp (knots in metres, kp in texels). */
function warpGlsl(name, n) {
  return `
float ${name}(float w, float k[${n}], float kp[${n}], float size) {
  float p = kp[0];
  for (int a = 0; a < ${n - 1}; a++) {
    if (w >= k[a]) p = kp[a] + (min(w, k[a + 1]) - k[a]) / (k[a + 1] - k[a]) * (kp[a + 1] - kp[a]);
  }
  return p / size;
}`;
}

const NOISE_GLSL = `
float hzHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hzNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hzHash(i), hzHash(i + vec2(1, 0)), u.x), mix(hzHash(i + vec2(0, 1)), hzHash(i + vec2(1, 1)), u.x), u.y);
}`;

export default {
  name: 'horizon',
  async load(ctx) {
    const { THREE, scene, assets } = ctx;
    const t0 = performance.now();
    const timings = { ring: 0, far: 0 };
    const report = (msg) => (globalThis.__game?.errors || []).push(msg);
    const root = new THREE.Group();
    root.name = 'layer:horizon';
    scene.add(root);

    const meta = await assets.loadJSON('horizon/horizon.json');
    const R = meta.ring, F = meta.far;

    // Shared uniforms: grading like the core terrain, haze colour follows the sky's fog.
    const shared = {
      uSat: { value: 0.86 }, uContrast: { value: 0.9 }, uPivot: { value: 0.16 },
      uHazeColor: { value: new THREE.Color(DEFAULT_HAZE) },
      uHazeDist: { value: 30000 },     // aerial perspective e-folding distance (m)
      uHazeHeight: { value: 3000 },    // haze thins with altitude (scale height, m), half-weighted
      uHazeMax: { value: 0.86 },
      uSnowLine: { value: 1700 },
      uSunDir: { value: new THREE.Vector3(-0.66, 0.5, 0.47).normalize() }, // toward the sun; follows ctx.sun
      uSunCol: { value: new THREE.Color(1.0, 0.82, 0.61) },
      uRingKx: { value: R.tex.kx }, uRingKz: { value: R.tex.kz }, uRingKp: { value: R.tex.kp }, uRingSize: { value: R.tex.size },
      uFarK: { value: F.tex.k }, uFarKp: { value: F.tex.kp }, uFarSize: { value: F.tex.size },
      uRingHalf: { value: (R.res * (R.n - 1)) / 2 },
      uFarMap: { value: null },
      uEarthK: { value: EARTH_K },
    };
    const nR = R.tex.kx.length, nF = F.tex.k.length;

    const COMMON_FRAG = `
varying vec3 vHzWorld;
varying vec3 vHzNormal;
uniform float uSat, uContrast, uPivot, uHazeDist, uHazeHeight, uHazeMax, uSnowLine, uRingSize, uFarSize, uRingHalf, uEarthK;
uniform vec3 uHazeColor, uSunDir, uSunCol;
float hzSnowF = 0.0; // snow cover of this fragment (set while sampling, used by the far lighting tweaks)
uniform float uRingKx[${nR}], uRingKz[${nR}], uRingKp[${nR}], uFarK[${nF}], uFarKp[${nF}];
uniform sampler2D uFarMap;
const vec3 HZ_WATER = vec3(0.07, 0.17, 0.27); // muted lake blue (linear), close to the water layer at a distance
${warpGlsl('hzWarpR', nR)}
${warpGlsl('hzWarpF', nF)}
${NOISE_GLSL}
vec2 hzFarUv(vec2 p) { return vec2(hzWarpF(p.x, uFarK, uFarKp, uFarSize), 1.0 - hzWarpF(p.y, uFarK, uFarKp, uFarSize)); }
vec3 hzGrade(vec3 c) {
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSat);
  return max(uPivot + (c - uPivot) * uContrast, 0.0);
}
// stylised alpine dressing on top of the satellite colour: rock on steep slopes, snow up high
vec3 hzAlpine(vec3 c, vec3 p, vec3 n) {
  float alt = p.y + uEarthK * dot(p.xz, p.xz);           // undo the baked curvature drop
  float slope = 1.0 - clamp(n.y, 0.0, 1.0);
  float nz = hzNoise(p.xz * 0.0011) * 0.6 + hzNoise(p.xz * 0.0047) * 0.4;
  float rock = smoothstep(1500.0, 2100.0, alt + nz * 250.0) * smoothstep(0.25, 0.55, slope);
  c = mix(c, vec3(0.42, 0.40, 0.38) * (0.8 + 0.4 * nz), rock * 0.55);
  // snow above ~1700 m on slopes under ~40° (1 - cos 40° = 0.234); steeper faces stay rock
  float snow = smoothstep(uSnowLine - 100.0, uSnowLine + 200.0, alt + (nz - 0.5) * 300.0);
  snow *= 1.0 - smoothstep(0.19, 0.27, slope);
  snow = max(snow, smoothstep(2600.0, 2900.0, alt) * (1.0 - smoothstep(0.3, 0.45, slope))); // high peaks hold more
  hzSnowF = snow;
  return mix(c, vec3(0.92, 0.94, 0.97), snow);
}`;

    function patch(material, kind) {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vHzWorld;\nvarying vec3 vHzNormal;')
          .replace('#include <project_vertex>', '#include <project_vertex>\nvHzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvHzNormal = normal;');
        const sample = kind === 'ring'
          ? `
  vec2 ruv = vec2(hzWarpR(vHzWorld.x, uRingKx, uRingKp, uRingSize), 1.0 - hzWarpR(vHzWorld.z, uRingKz, uRingKp, uRingSize));
  vec3 c = texture2D(map, ruv).rgb;
  // fade into the far backdrop's imagery over the outer 700 m so the two meet invisibly
  float edge = uRingHalf - max(abs(vHzWorld.x), abs(vHzWorld.z));
  float fe = 1.0 - smoothstep(0.0, 700.0, edge);
  if (fe > 0.0) c = mix(c, hzAlpine(texture2D(uFarMap, hzFarUv(vHzWorld.xz)).rgb, vHzWorld, normalize(vHzNormal)), fe);
  c = hzGrade(c);
  // lake bed (render-only depression): look like water wherever the water layer doesn't cover it
  c = mix(c, HZ_WATER, 0.85 * (1.0 - smoothstep(369.0, 369.7, vHzWorld.y)));
  diffuseColor.rgb *= c;`
          : `
  vec3 c = texture2D(map, hzFarUv(vHzWorld.xz)).rgb;
  c = hzGrade(hzAlpine(c, vHzWorld, normalize(vHzNormal)));
  c = mix(c, HZ_WATER, 0.85 * (1.0 - smoothstep(340.0, 350.0, vHzWorld.y)) * step(330.0, vHzWorld.y));
  diffuseColor.rgb *= c;`;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${COMMON_FRAG}`)
          .replace('#include <map_fragment>', `{${sample}\n}`);
        if (kind === 'far') {
          // own aerial perspective: matches the scene fog near the ring, much lighter far away
          // (so the Alps across the lake still read), thinner with altitude.
          shader.fragmentShader = shader.fragmentShader.replace('#include <fog_fragment>', `
{
  vec3 hzN = normalize(vHzNormal);
  vec3 hzV = normalize(cameraPosition - vHzWorld);
  float d = length(vHzWorld - cameraPosition);
  float alt = vHzWorld.y + uEarthK * dot(vHzWorld.xz, vHzWorld.xz);
  float ndl = dot(hzN, uSunDir);
  // sunlit snow glows a little; ridges turned to the sun get a warm rim
  gl_FragColor.rgb += hzSnowF * max(ndl, 0.0) * uSunCol * 0.35;
  float rim = pow(1.0 - clamp(dot(hzN, hzV), 0.0, 1.0), 4.0) * smoothstep(0.05, 0.5, ndl) * smoothstep(700.0, 1400.0, alt);
  gl_FragColor.rgb += rim * uSunCol * vec3(1.0, 0.72, 0.45) * 0.45;
  // aerial perspective: distance-graded, bluish in the middle distance, sky-fog colour at the skyline,
  // so successive ridges separate into lighter, bluer silhouettes
  float h = max(0.0, 0.5 * (vHzWorld.y + cameraPosition.y) - 372.0);
  float haze = (1.0 - exp(-pow(d / uHazeDist, 1.6))) * mix(1.0, exp(-h / uHazeHeight), 0.4); // steeper with distance: clear front ridges, pale back ones
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float sf = 1.0 - exp(-fogDensity * fogDensity * d * d);
    #else
      float sf = smoothstep(fogNear, fogFar, d);
    #endif
    haze = mix(max(haze, sf), haze, smoothstep(5000.0, 11000.0, d));
  #endif
  float l = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, l * vec3(0.80, 0.94, 1.2), 0.55 * smoothstep(6000.0, 30000.0, d) * (1.0 - hzSnowF * 0.6));
  vec3 hazeCol = mix(uHazeColor * vec3(0.74, 0.87, 1.10), uHazeColor, smoothstep(22000.0, 60000.0, d));
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeCol, min(haze, uHazeMax));
}`);
        }
      };
      material.customProgramCacheKey = () => `horizon-${kind}-v2`;
    }

    // ------------------------------------------------------------------ ring mesh (awaited) + placeholder colour
    const ringGeo = await decodeMesh(THREE, assets, R);
    const placeholder = solidTexture(THREE, PLACEHOLDER_LAND);
    const ringMat = new THREE.MeshStandardMaterial({ map: placeholder, roughness: 0.97, metalness: 0 });
    patch(ringMat, 'ring');
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.name = 'horizon:ring';
    // No shadow receiving: the sky's shadow box only covers the ride area, and sampling it out here
    // darkened trench/gorge floors (the "dark band" along the A9 at Vennes).
    ring.receiveShadow = false;
    ring.matrixAutoUpdate = false;
    root.add(ring);
    // The ring samples the far imagery at its outer edge; until it arrives use the ring texture.
    shared.uFarMap.value = placeholder;
    timings.ring = Math.round(performance.now() - t0);

    // ------------------------------------------------------------------ deferred: ring texture, far backdrop, blocks
    let ringTex = null;
    let far = null;
    let blocks = null; // low-poly building blocks in the ring
    let disposed = false;
    let startDeferred;
    const started = new Promise((r) => { startDeferred = r; });

    const ringTexReady = started.then(async () => {
      const tex = await loadTexture(THREE, ctx, `horizon/${R.texture}`, 'high');
      if (disposed) { tex.image?.close?.(); tex.dispose(); return; }
      ctx.renderer.initTexture?.(tex); // upload now, not inside a frame
      ringTex = tex;
      ringMat.map = tex;
      if (shared.uFarMap.value === placeholder) shared.uFarMap.value = tex;
      timings.ringTex = Math.round(performance.now() - t0);
    }).catch((err) => {
      console.error('[horizon] ring texture failed', err);
      report(`horizon ring texture: ${err.message}`);
    });

    const blocksReady = started.then(async () => {
      if (meta.buildings) {
        const bGeo = await decodeBuildings(THREE, assets, meta.buildings);
        if (disposed) { bGeo.dispose(); return; }
        const bMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
        // subtle window rhythm on the walls (3 m floors, ~3.2 m bays), faded out with distance
        bMat.onBeforeCompile = (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vBkWorld;\nvarying vec3 vBkNormal;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvBkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBkNormal = normal;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vBkWorld;\nvarying vec3 vBkNormal;')
            .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vBkNormal);
  if (abs(n.y) < 0.5) {
    float fl = fract(vBkWorld.y / 3.0);
    float bay = fract(dot(vBkWorld.xz, vec2(-n.z, n.x)) / 3.2);
    float win = step(0.38, fl) * step(fl, 0.78) * step(0.28, bay) * step(bay, 0.72);
    float fade = 1.0 - smoothstep(250.0, 900.0, length(vBkWorld - cameraPosition));
    diffuseColor.rgb *= 1.0 - 0.45 * win * fade;
  }
}`);
        };
        bMat.customProgramCacheKey = () => 'horizon-blocks-v1';
        const bMesh = new THREE.Mesh(bGeo, bMat);
        bMesh.name = 'horizon:buildings';
        bMesh.matrixAutoUpdate = false;
        bMesh.receiveShadow = false;
        bMesh.updateMatrixWorld(true);
        await warm(ctx, bMesh);
        if (disposed) { bGeo.dispose(); bMat.dispose(); return; }
        blocks = bMesh;
        root.add(blocks);
      }
      timings.blocks = Math.round(performance.now() - t0);
    }).catch((err) => {
      console.error('[horizon] building blocks failed', err);
      report(`horizon blocks: ${err.message}`);
    });
    const primary = Promise.all([ringTexReady, blocksReady]);

    const farReady = primary.then(async () => {
      const [farGeo, farTex] = await Promise.all([
        decodeMesh(THREE, assets, F),
        loadTexture(THREE, ctx, `horizon/${F.texture}`),
      ]);
      if (disposed) { farGeo.dispose(); farTex.image?.close?.(); farTex.dispose(); return; }
      const farMat = new THREE.MeshStandardMaterial({ map: farTex, roughness: 1, metalness: 0 });
      patch(farMat, 'far');
      const farMesh = new THREE.Mesh(farGeo, farMat);
      farMesh.name = 'horizon:far';
      farMesh.matrixAutoUpdate = false;
      farMesh.updateMatrixWorld(true);
      await warm(ctx, farMesh);
      if (disposed) { farGeo.dispose(); farTex.dispose(); farMat.dispose(); return; }
      far = farMesh;
      shared.uFarMap.value = farTex;
      root.add(far);
      timings.far = Math.round(performance.now() - t0);
    }).catch((err) => {
      console.error('[horizon] far backdrop failed', err);
      report(`horizon far: ${err.message}`);
    });
    const ready = Promise.all([primary, farReady]).then(() => { timings.all = Math.round(performance.now() - t0); });

    // Start after the first frame has been rendered (2nd update) — or when loadRest() is called.
    let updates = 0;
    const kick = () => startDeferred();

    const tmpColor = new THREE.Color();
    const tmpVec = new THREE.Vector3();
    return {
      root,
      ring,
      get far() { return far; },
      get ringTexture() { return ringTex; },
      farReady,
      primary,
      ready,
      timings,
      uniforms: shared,
      /** Start the deferred downloads now (normally: after the first rendered frame). */
      loadRest: kick,
      update() {
        if (++updates === 2) kick();
        // follow the sky's fog/background colour
        const f = scene.fog;
        if (f && f.color) shared.uHazeColor.value.copy(f.color);
        else if (scene.background && scene.background.isColor) shared.uHazeColor.value.copy(scene.background);
        else shared.uHazeColor.value.copy(tmpColor.set(DEFAULT_HAZE));
        const sun = ctx.sun;
        if (sun) {
          sun.updateMatrixWorld?.();
          shared.uSunDir.value.setFromMatrixPosition(sun.matrixWorld).sub(sun.target.getWorldPosition(tmpVec)).normalize();
          const c = sun.color, m = Math.max(c.r, c.g, c.b) || 1;
          shared.uSunCol.value.setRGB(c.r / m, c.g / m, c.b / m);
        }
      },
      stats() {
        const tris = (m) => (m ? m.geometry.index.count / 3 : 0);
        return { drawCalls: 1 + (far ? 1 : 0) + (blocks ? 1 : 0), triangles: tris(ring) + tris(far) + tris(blocks) };
      },
      dispose() {
        disposed = true;
        scene.remove(root);
        ringGeo.dispose(); ringMat.dispose(); placeholder.dispose(); ringTex?.dispose();
        if (far) { far.geometry.dispose(); far.material.map?.dispose(); far.material.dispose(); }
        if (blocks) { blocks.geometry.dispose(); blocks.material.dispose(); }
      },
    };
  },
};
