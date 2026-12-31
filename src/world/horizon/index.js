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
// Data: public/data/horizon/ (see pipeline/horizon/README.md). No colliders.
import { uploadTexture } from '../../core/upload.js';
import { run } from '../../core/slice.js';
import { cellSteps, sector } from '../../core/cells.js';
import { beltCell, beltTrees, COVER_GLSL, COVER_USE } from './belt.js';
import { castShade, SHADE_GLSL, shadeUniforms, shadeUse } from './shade.js';
import { SHADOW_PROXY_LAYER } from '../sky/math.js';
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

/** Alps Giga-Panorama 3D projection mesh: 8-byte vertices (i16 x/xyScale, i16 z/xyScale, u16 y/hScale, u16 pad). */
async function decodeAlpsMesh(THREE, assets, m) {
  const buf = new Uint8Array(await assets.loadBinary(`horizon/${m.file}`));
  await MeshoptDecoder.ready;
  const vb = new Uint8Array(m.vertexCount * 8);
  MeshoptDecoder.decodeVertexBuffer(vb, m.vertexCount, 8, buf.subarray(0, m.vertexBytes));
  const ib = new Uint32Array(m.indexCount);
  MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ib.buffer), m.indexCount, 4, buf.subarray(m.vertexBytes, m.vertexBytes + m.indexBytes));
  const dv = new DataView(vb.buffer);
  const pos = new Float32Array(m.vertexCount * 3);
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity, zMin = Infinity, zMax = -Infinity;
  for (let v = 0, o = 0; v < m.vertexCount; v++, o += 8) {
    const x = dv.getInt16(o, true) * m.xyScale;
    const z = dv.getInt16(o + 2, true) * m.xyScale;
    const y = m.hOff + dv.getUint16(o + 4, true) * m.hScale;
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    if (x < xMin) xMin = x; if (x > xMax) xMax = x;
    if (y < yMin) yMin = y; if (y > yMax) yMax = y;
    if (z < zMin) zMin = z; if (z > zMax) zMax = z;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(ib, 1));
  g.boundingBox = new THREE.Box3(new THREE.Vector3(xMin, yMin, zMin), new THREE.Vector3(xMax, yMax, zMax));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return g;
}

function setupTexture(THREE, ctx, t, { srgb = true, clamp = false } = {}) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (clamp) { t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping; }
  t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy());
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** Texture decoded off the main thread (ImageBitmap, pre-flipped like TextureLoader's flipY). */
async function loadTexture(THREE, ctx, rel, priority = 'low', opts = {}) {
  const url = ctx.assets.dataUrl ? ctx.assets.dataUrl(rel) : `data/${rel}`;
  if (typeof createImageBitmap !== 'function') {
    return new Promise((resolve, reject) => {
      new THREE.TextureLoader().load(url, (t) => resolve(setupTexture(THREE, ctx, t, opts)), undefined, reject);
    });
  }
  const res = await fetch(url, { priority });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  const bmp = await createImageBitmap(await res.blob(), BITMAP_OPTS);
  const t = new THREE.Texture(bmp);
  t.flipY = false; // already flipped
  t.needsUpdate = true;
  return setupTexture(THREE, ctx, t, opts);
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
  const maps = [];
  obj.traverse?.((o) => {
    if (o.material?.map) maps.push(o.material.map);
    if (o.material?.uniforms?.uPano?.value) maps.push(o.material.uniforms.uPano.value);
  });
  for (const t of maps) await uploadTexture(renderer, t);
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
      uSat: { value: 0.92 }, uContrast: { value: 0.95 }, uPivot: { value: 0.16 },
      uHazeColor: { value: new THREE.Color(DEFAULT_HAZE) },
      uHazeDist: { value: 30000 },     // aerial perspective e-folding distance (m)
      uHazeHeight: { value: 3000 },    // haze thins with altitude (scale height, m), half-weighted
      uHazeMax: { value: 0.86 },
      uSnowLine: { value: 2300 }, // early summer (§9): patches on the Chablais tops, snowfields on the Dents du Midi
      uSunDir: { value: new THREE.Vector3(-0.66, 0.5, 0.47).normalize() }, // toward the sun; follows ctx.sun
      uSunCol: { value: new THREE.Color(1.0, 0.82, 0.61) },
      uRingKx: { value: R.tex.kx }, uRingKz: { value: R.tex.kz }, uRingKp: { value: R.tex.kp }, uRingSize: { value: R.tex.size },
      uFarK: { value: F.tex.k }, uFarKp: { value: F.tex.kp }, uFarSize: { value: F.tex.size },
      uRingHalf: { value: (R.res * (R.n - 1)) / 2 },
      uFarMap: { value: null },
      uCover: { value: null }, uCoverOn: { value: 0 },   // what covers the ground right round the map (belt.js), once it is in
      uEarthK: { value: EARTH_K },
      uAlpsReady: { value: 0.0 },
      uAlpsFade: { value: 1.0 },
      uAlpsTime: { value: 0.0 },
      uAlpsAzMin: { value: meta.alps?.azMin ?? 94.0 },
      uAlpsAzMax: { value: meta.alps?.azMax ?? 246.0 },
    };
    Object.assign(shared, shadeUniforms(THREE, solidTexture(THREE, [255, 255, 255])));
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
  // snow from ~2300 m (early summer) on slopes under ~40° (1 - cos 40° = 0.234); steeper faces stay rock
  float snow = smoothstep(uSnowLine - 150.0, uSnowLine + 300.0, alt + (nz - 0.5) * 500.0);
  snow *= 1.0 - smoothstep(0.19, 0.27, slope);
  snow = max(snow, smoothstep(2850.0, 3100.0, alt) * (1.0 - smoothstep(0.3, 0.45, slope))); // high peaks hold more
  hzSnowF = snow;
  return mix(c, vec3(0.80, 0.82, 0.86), snow); // fresh snow albedo ≈ 0.8
}`;

    function patch(material, kind) {
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, shared);
        const farSinkVert = kind === 'far'
          ? `
uniform float uAlpsReady, uAlpsFade, uAlpsAzMin, uAlpsAzMax;
varying vec3 vHzWorld;
varying vec3 vHzNormal;`
          : `
varying vec3 vHzWorld;
varying vec3 vHzNormal;`;
        const farSinkProj = kind === 'far'
          ? `
{
  // Once the 2-layer Cycles Alps Giga-Panorama is warmed, cleanly tuck far.bin.gz vertices inside
  // the Alpine interior below lake level so old 64 m peaks never poke through or z-fight (zero discard!).
  float wAlps = uAlpsReady * uAlpsFade;
  if (wAlps > 0.001 && transformed.y > 350.0) {
    float r = length(transformed.xz);
    float az = degrees(atan(transformed.x, -transformed.z));
    if (az < 0.0) az += 360.0;
    float inAz = smoothstep(uAlpsAzMin + 1.8, uAlpsAzMin + 3.8, az) * (1.0 - smoothstep(uAlpsAzMax - 3.8, uAlpsAzMax - 1.8, az));
    float inFront = smoothstep(9600.0, 10800.0, transformed.z) * smoothstep(10600.0, 12000.0, r);
    float inBack = smoothstep(17800.0, 19400.0, r) * (1.0 - step(transformed.z, 4800.0) * step(transformed.x, 19200.0));
    float mask = inAz * max(inFront, inBack) * wAlps;
    transformed.y = mix(transformed.y, 325.0, mask);
  }
}
#include <project_vertex>
vHzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vHzNormal = normal;`
          : `
#include <project_vertex>
vHzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
vHzNormal = normal;`;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\n${farSinkVert}`)
          .replace('#include <project_vertex>', farSinkProj);
        const sample = kind === 'ring'
          ? `
  vec2 ruv = vec2(hzWarpR(vHzWorld.x, uRingKx, uRingKp, uRingSize), 1.0 - hzWarpR(vHzWorld.z, uRingKz, uRingKp, uRingSize));
  vec3 c = texture2D(map, ruv).rgb;
  // fade into the far backdrop's imagery over the outer 700 m so the two meet invisibly
  float edge = uRingHalf - max(abs(vHzWorld.x), abs(vHzWorld.z));
  float fe = 1.0 - smoothstep(0.0, 700.0, edge);
  if (fe > 0.0) c = mix(c, hzAlpine(texture2D(uFarMap, hzFarUv(vHzWorld.xz)).rgb, vHzWorld, normalize(vHzNormal)), fe);
  c = hzGrade(c);${COVER_USE}
  // lake bed (render-only depression): look like water wherever the water layer doesn't cover it
  c = mix(c, HZ_WATER, 0.85 * (1.0 - smoothstep(369.0, 369.7, vHzWorld.y)));
  diffuseColor.rgb *= c;`
          : `
  vec3 c = texture2D(map, hzFarUv(vHzWorld.xz)).rgb;
  c = hzGrade(hzAlpine(c, vHzWorld, normalize(vHzNormal)));
  c = mix(c, HZ_WATER, 0.85 * (1.0 - smoothstep(340.0, 350.0, vHzWorld.y)) * step(330.0, vHzWorld.y));
  diffuseColor.rgb *= c;`;
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', `#include <common>\n${COMMON_FRAG}${kind === 'ring' ? COVER_GLSL + SHADE_GLSL : ''}`)
          .replace('#include <lights_fragment_end>', kind === 'ring' ? shadeUse('vHzWorld', 'vHzNormal') : '#include <lights_fragment_end>')
          .replace('#include <map_fragment>', `{${sample}\n}`);
        // Aerial perspective comes from the standard fog chunks (the sky layer's physically based haze,
        // ctx.atmosphere), exactly like every other material — no horizon-specific haze any more.
      };
      material.customProgramCacheKey = () => `horizon-${kind}-v6`;
    }

    /** Camera-projected cylindrical Giga-Panorama material (Blender Cycles pre-haze linear HDR + live Hillaire skyAerial). */
    function makeAlpsMaterial(tex, A) {
      const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uPano: { value: tex },
        uOrigin: { value: new THREE.Vector3(...A.origin) },
        uAzMin: { value: A.azMin },
        uAzMax: { value: A.azMax },
        uElMin: { value: A.elMin },
        uElMax: { value: A.elMax },
        uHdrScale: { value: A.hdrScale },
        uAlpsFade: shared.uAlpsFade,
        uAlpsTime: shared.uAlpsTime,
        uSunDir: shared.uSunDir,
      }]);
      return new THREE.ShaderMaterial({
        name: 'horizon:alps-pano',
        uniforms,
        fog: true,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.FrontSide,
        vertexShader: /* glsl */`
varying vec3 vAlpsWorld;
#include <fog_pars_vertex>
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vAlpsWorld = wp.xyz;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
        fragmentShader: /* glsl */`
uniform sampler2D uPano;
uniform vec3 uOrigin, uSunDir;
uniform float uAzMin, uAzMax, uElMin, uElMax, uHdrScale, uAlpsFade, uAlpsTime;
varying vec3 vAlpsWorld;
#include <fog_pars_fragment>
${NOISE_GLSL}
void main() {
  vec3 d = vAlpsWorld - uOrigin;
  float az = degrees(atan(d.x, -d.z));
  if (az < 0.0) az += 360.0;
  float el = degrees(atan(d.y, max(length(d.xz), 1.0)));
  vec2 puv = vec2((az - uAzMin) / (uAzMax - uAzMin), (el - uElMin) / (uElMax - uElMin));
  if (puv.x < 0.0 || puv.x > 1.0 || puv.y < 0.0 || puv.y > 1.0) discard;
  vec4 s = texture2D(uPano, puv);
  // Smooth 3-deg feather into horizon:far at the east/west edges of the 152-deg Alpine arc
  float edge = smoothstep(uAzMin, uAzMin + 3.0, az) * (1.0 - smoothstep(uAzMax - 3.0, uAzMax, az));
  float a = s.a * edge * uAlpsFade;
  if (a < 0.015) discard;
  // Decode pre-haze linear HDR radiance from Blender Cycles
  vec3 lin = pow(s.rgb, vec3(2.2)) * uHdrScale;
  // Subtle slow-drifting dappled cloud shadows across the distant Alpine slopes
  vec2 cPos = vAlpsWorld.xz - uSunDir.xz / max(uSunDir.y, 0.22) * max(2500.0 - vAlpsWorld.y, 0.0);
  vec2 cUv = cPos * 0.00018 + vec2(uAlpsTime * 0.0022, uAlpsTime * 0.0007);
  float cm = hzNoise(cUv) * 0.65 + hzNoise(cUv * 2.3 + vec2(4.1, 7.3)) * 0.35;
  lin *= 1.0 - 0.16 * smoothstep(0.54, 0.78, cm);
  gl_FragColor = vec4(lin, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
      });
    }

    /** Soft wispy summit-hugging cloud ribbon kissing the 1900-2750 m Chablais/Valais peaks. */
    function buildSummitClouds(A) {
      const segs = 80;
      const az0 = (Math.max(A.azMin + 10, 106) * Math.PI) / 180;
      const az1 = (Math.min(A.azMax - 20, 224) * Math.PI) / 180;
      const rad = 22800;
      const drop = rad * rad * EARTH_K;
      const y0 = 1860 - drop, y1 = 2820 - drop;
      const pos = new Float32Array((segs + 1) * 6);
      const uvs = new Float32Array((segs + 1) * 4);
      const idx = new Uint16Array(segs * 6);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const az = az0 + (az1 - az0) * t;
        const x = Math.sin(az) * rad, z = -Math.cos(az) * rad;
        pos[i * 6] = x; pos[i * 6 + 1] = y0; pos[i * 6 + 2] = z;
        pos[i * 6 + 3] = x; pos[i * 6 + 4] = y1; pos[i * 6 + 5] = z;
        uvs[i * 4] = t; uvs[i * 4 + 1] = 0;
        uvs[i * 4 + 2] = t; uvs[i * 4 + 3] = 1;
        if (i < segs) {
          const k = i * 2, o = i * 6;
          idx[o] = k; idx[o + 1] = k + 2; idx[o + 2] = k + 1;
          idx[o + 3] = k + 1; idx[o + 4] = k + 2; idx[o + 5] = k + 3;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingBox();
      g.computeBoundingSphere();
      const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: shared.uAlpsTime,
        uFade: shared.uAlpsFade,
        uSunCol: shared.uSunCol,
      }]);
      const mat = new THREE.ShaderMaterial({
        name: 'horizon:alps-clouds',
        uniforms,
        fog: true,
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */`
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`,
        fragmentShader: /* glsl */`
uniform float uTime, uFade;
uniform vec3 uSunCol;
varying vec2 vUv;
#include <fog_pars_fragment>
${NOISE_GLSL}
float alpsFbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { s += a * hzNoise(p); p = p * 2.07 + vec2(9.3, 14.7); a *= 0.5; }
  return s;
}
void main() {
  float drift = uTime * 0.0045;
  float w1 = alpsFbm(vec2(vUv.x * 13.0 + drift, vUv.y * 2.5));
  float w2 = alpsFbm(vec2(vUv.x * 29.0 - drift * 0.7, vUv.y * 5.2 + 2.1));
  float shape = smoothstep(0.42, 0.76, w1 * 0.72 + w2 * 0.28);
  float vMask = smoothstep(0.0, 0.34, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
  float hMask = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
  float a = shape * vMask * hMask * 0.42 * uFade;
  if (a < 0.008) discard;
  float lit = smoothstep(0.18, 0.80, vUv.y * 0.75 + w2 * 0.35);
  // Warm golden-hour sunlit cloud crests, cool blue-grey shaded bellies (linear HDR)
  vec3 col = mix(vec3(0.32, 0.42, 0.62), uSunCol * 1.15 + vec3(0.25, 0.32, 0.48), lit);
  gl_FragColor = vec4(col, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`,
      });
      const m = new THREE.Mesh(g, mat);
      m.name = 'horizon:alps-clouds';
      m.matrixAutoUpdate = false;
      m.renderOrder = -3;
      m.userData.onePass = true;
      return m;
    }

    // ------------------------------------------------------------------ ring mesh (awaited) + placeholder colour
    const ringGeo = await decodeMesh(THREE, assets, R);
    const placeholder = solidTexture(THREE, PLACEHOLDER_LAND);
    const ringMat = new THREE.MeshStandardMaterial({ map: placeholder, roughness: 0.97, metalness: 0 });
    patch(ringMat, 'ring');
    /** What lies all round the town is drawn by sectors: the camera sees a third of them. */
    // After the town, from the near to the far: ground that a house or a tree covers is not shaded first (the ground of the ring is dear: belt.js, shade.js).
    const ORDER = { 'horizon:buildings': 1, 'horizon:trees': 2, 'horizon:ring': 3, 'horizon:far': 4 };
    const around = async (geometry, material, name, cell = sector) => {
      const m = new THREE.Mesh(geometry, material);
      m.name = name; m.matrixAutoUpdate = false;
      m.renderOrder = ORDER[name] ?? 0;
      // No shadow receiving: the sky's shadow box only covers the ride area, and sampling it out here
      // darkened trench/gorge floors (the "dark band" along the A9 at Vennes).
      m.receiveShadow = false;
      await run(cellSteps(m, cell));
      return m;
    };
    const ring = await around(ringGeo, ringMat, 'horizon:ring');
    root.add(ring);
    // The ring samples the far imagery at its outer edge; until it arrives use the ring texture.
    shared.uFarMap.value = shared.uCover.value = placeholder;
    timings.ring = Math.round(performance.now() - t0);

    // ------------------------------------------------------------------ deferred: ring texture, far backdrop, blocks, Alps
    let ringTex = null;
    let far = null;
    let blocks = null; // low-poly building blocks in the ring
    let alpsBack = null;
    let alpsFront = null;
    let alpsClouds = null;
    let disposed = false;
    let startDeferred;
    const started = new Promise((r) => { startDeferred = r; });

    const ringTexReady = started.then(async () => {
      const tex = await loadTexture(THREE, ctx, `horizon/${R.texture}`, 'high');
      if (disposed) { tex.image?.close?.(); tex.dispose(); return; }
      await uploadTexture(ctx.renderer, tex); // 38 MB: in strips over a few frames
      if (disposed) { tex.dispose(); return; }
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
          Object.assign(shader.uniforms, shared);
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vBkWorld;\nvarying vec3 vBkNormal;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvBkWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBkNormal = normal;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vBkWorld;\nvarying vec3 vBkNormal;${SHADE_GLSL}`)
            .replace('#include <lights_fragment_end>', shadeUse('vBkWorld', 'vBkNormal'))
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
        bMat.customProgramCacheKey = () => 'horizon-blocks-v2';
        const bMesh = await around(bGeo, bMat, 'horizon:buildings');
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
      const farMesh = await around(farGeo, farMat, 'horizon:far');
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
    const alpsReady = primary.then(async () => {
      const A = meta.alps;
      if (!A) return;
      const [bGeo, fGeo, bTex, fTex] = await Promise.all([
        decodeAlpsMesh(THREE, assets, A.back),
        decodeAlpsMesh(THREE, assets, A.front),
        loadTexture(THREE, ctx, `horizon/${A.back.texture}`, 'low', { srgb: false, clamp: true }),
        loadTexture(THREE, ctx, `horizon/${A.front.texture}`, 'low', { srgb: false, clamp: true }),
      ]);
      if (disposed) {
        bGeo.dispose(); fGeo.dispose();
        bTex.image?.close?.(); bTex.dispose();
        fTex.image?.close?.(); fTex.dispose();
        return;
      }
      const bMat = makeAlpsMaterial(bTex, A);
      const fMat = makeAlpsMaterial(fTex, A);
      const bMesh = await around(bGeo, bMat, 'horizon:alps-back');
      const fMesh = await around(fGeo, fMat, 'horizon:alps-front');
      bMesh.renderOrder = -5; // after clouds:dome (-10), before alps-front (-4) and water:surface (-1)
      fMesh.renderOrder = -4;
      bMesh.updateMatrixWorld(true);
      fMesh.updateMatrixWorld(true);
      const cMesh = buildSummitClouds(A);
      cMesh.updateMatrixWorld(true);
      await warm(ctx, bMesh);
      await warm(ctx, fMesh);
      await warm(ctx, cMesh);
      if (disposed) {
        bGeo.dispose(); bMat.dispose(); bTex.dispose();
        fGeo.dispose(); fMat.dispose(); fTex.dispose();
        cMesh.geometry.dispose(); cMesh.material.dispose();
        return;
      }
      alpsBack = bMesh;
      alpsFront = fMesh;
      alpsClouds = cMesh;
      root.add(alpsBack);
      root.add(alpsFront);
      root.add(alpsClouds);
      shared.uAlpsReady.value = 1.0;
      timings.alps = Math.round(performance.now() - t0);
    }).catch((err) => {
      console.error('[horizon] alps Giga-Panorama failed', err);
      report(`horizon alps: ${err.message}`);
    });
    // Right round the map, last of all: what covers the ground, then the trees (belt.js). Without the trees layer there are none: they are its pictures.
    let belt = null, shade = null;
    const beltReady = Promise.all([farReady, alpsReady]).then(async () => {
      const B = meta.belt;
      if (!B) return;
      const cover = await loadTexture(THREE, ctx, `horizon/${B.cover}`, 'low', { srgb: false, clamp: true });
      if (!disposed) await uploadTexture(ctx.renderer, cover);
      if (disposed) { cover.image?.close?.(); cover.dispose(); return; }
      shared.uCover.value = cover; shared.uCoverOn.value = 1;
      const impostor = ctx.layers?.trees?.impostor;
      if (!impostor) return;
      const { geometry, material } = await beltTrees(THREE, assets, B, impostor);
      const m = await around(geometry, material, 'horizon:trees', beltCell);
      m.updateMatrixWorld(true);
      await warm(ctx, m);
      if (disposed) { geometry.dispose(); material.dispose(); return; }
      if (ctx.quality?.shadows) {
        const own = [];                                       // the map's houses as they cast into the widest shadow map
        ctx.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && o.layers.mask === 1 << SHADOW_PROXY_LAYER) own.push(o); });
        shade = await castShade(THREE, ctx, shared, shared.uSunDir.value, [ring, blocks, ...own].filter(Boolean), m);
        if (disposed) shade.dispose();
      }
      belt = m;
      belt.visible = false;                                   // until the pictures are baked (update)
      root.add(belt);
      timings.belt = Math.round(performance.now() - t0);
    }).catch((err) => {
      console.error('[horizon] land round the map failed', err);
      report(`horizon belt: ${err.message}`);
    });
    const ready = Promise.all([primary, farReady, alpsReady, beltReady]).then(() => { timings.all = Math.round(performance.now() - t0); });

    // Start after the first frame has been rendered (2nd update) — or when loadRest() is called.
    let updates = 0;
    const kick = () => startDeferred();

    const tmpColor = new THREE.Color();
    const tmpVec = new THREE.Vector3();
    return {
      root,
      ring,
      get far() { return far; },
      get alps() { return alpsFront ? { front: alpsFront, back: alpsBack, clouds: alpsClouds } : null; },
      get ringTexture() { return ringTex; },
      farReady,
      alpsReady,
      beltReady,
      get belt() { return belt; },
      primary,
      ready,
      timings,
      uniforms: shared,
      /** Start the deferred downloads now (normally: after the first rendered frame). */
      loadRest: kick,
      update(dt) {
        if (++updates === 2) kick();
        if (belt && !belt.visible) belt.visible = !!ctx.layers?.trees?.textured;
        shared.uAlpsTime.value += dt || 0;
        // Cylindrical projection stays exact for all riding & flyover altitudes (y < 820 m);
        // fade smoothly back to horizon:far only if a debug camera rises very high overhead.
        const cy = ctx.camera?.position?.y ?? 450;
        shared.uAlpsFade.value = cy <= 820 ? 1.0 : Math.max(0.0, 1.0 - (cy - 820) / 260);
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
        const meshes = [ring, far, blocks, alpsBack, alpsFront, alpsClouds, belt].filter(Boolean);
        return { drawCalls: meshes.length, triangles: meshes.reduce((n, m) => n + tris(m), 0) };
      },
      dispose() {
        disposed = true;
        scene.remove(root);
        ringGeo.dispose(); ringMat.dispose(); placeholder.dispose(); ringTex?.dispose();
        if (far) { far.geometry.dispose(); const m = far.material; m.map?.dispose(); m.dispose(); }
        if (blocks) { blocks.geometry.dispose(); blocks.material.dispose(); }
        shade?.dispose(); shade?.depthTexture?.dispose();
        if (belt) { belt.geometry.dispose(); belt.material.dispose(); }
        if (shared.uCoverOn.value) shared.uCover.value.dispose();
        for (const m of [alpsBack, alpsFront]) {
          if (m) { m.geometry.dispose(); m.material.uniforms?.uPano?.value?.dispose(); m.material.dispose(); }
        }
        if (alpsClouds) { alpsClouds.geometry.dispose(); alpsClouds.material.dispose(); }
      },
    };
  },
};
