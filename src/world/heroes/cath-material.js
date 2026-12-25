// Cathedral stone: the molasse ashlar set (pipeline/heroes/textures.py) plus weathering in world space, so that no
// stain repeats up the towers: broad tone patches, rain streaks down the walls, a damp green foot, lichen on ledges.
// The far model uses the same weathering without the tile (its courses would be sub-pixel).
import { pbrMaps } from '../../core/pbr.js';

const NOISE = /* glsl */ `
varying vec3 vCathW; varying vec3 vCathN;
float cathH(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float cathNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cathH(i), cathH(i + vec2(1.0, 0.0)), f.x), mix(cathH(i + vec2(0.0, 1.0)), cathH(i + vec2(1.0, 1.0)), f.x), f.y); }`;

const weather = (far) => /* glsl */ `#include <color_fragment>
{
  vec3 n = normalize(vCathN);
  float a = abs(n.x) > abs(n.z) ? vCathW.z + 31.7 : vCathW.x, y = vCathW.y;
  float wall = 1.0 - smoothstep(0.25, 0.6, abs(n.y));
  float big = cathNoise(vec2(a, y) * 0.17), mid = cathNoise(vec2(a, y) * 0.62 + 9.1);
  float px = fwidth(a) + fwidth(y);
  float streak = cathNoise(vec2(a * 1.6, y * 0.11 + 4.0)) * 0.62 + mix(0.5, cathNoise(vec2(a * 5.5, y * 0.45)), clamp(1.6 - px * 8.0, 0.0, 1.0)) * 0.38;
  vec3 tone = mix(vec3(1.04, 0.995, 0.945), vec3(0.965, 1.0, 1.005), smoothstep(0.25, 0.75, mid)); // brown ↔ grey-green
  diffuseColor.rgb *= tone * (${far ? '0.78' : '0.84'} + 0.2 * big + 0.12 * mid);
  float dirt = smoothstep(0.5, 0.8, streak + 0.14 * (big - 0.5)) * wall;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.56, 0.55), dirt * 0.8);
  float foot = (1.0 - smoothstep(0.3, 3.4, y - 525.4 + 1.6 * (mid - 0.5))) * wall;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.76, 0.8, 0.72), foot * 0.6);
  float ledge = smoothstep(0.46, 0.75, n.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.62, 0.63, 0.61), vec3(1.0, 0.98, 0.86), smoothstep(0.66, 0.85, mid)), ledge * 0.8);
}`;

// Tiles: each one a little lighter, darker, redder or browner than the next, whole patches re-laid, lichen towards the eaves.
const TILES = /* glsl */ `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), 0.65); // flat beaver-tail tiles: the set's round ribs only just show
#include <color_fragment>
{
  vec2 q = vMapUv * 2.0; // metres on the slope
  float fade = clamp(1.5 - fwidth(q.x + q.y) * 3.0, 0.0, 1.0);
  float row = floor(q.y / 0.16), along = q.x / 0.18 + 0.5 * mod(row, 2.0), side = fract(along);     // half a tile from row to row
  vec2 cell = vec2(floor(along), row);
  float h = cathH(cell), h2 = cathH(cell + 17.3), big = cathNoise(q * 0.21 + 3.0), mid = cathNoise(q * 0.9);
  diffuseColor.rgb *= 1.0 - 0.45 * fade * (1.0 - smoothstep(0.0, 0.22, fract(q.y / 0.16))); // shadow under each course
  diffuseColor.rgb *= 1.0 - 0.3 * fade * (1.0 - smoothstep(0.02, 0.08, min(side, 1.0 - side)));
  diffuseColor.rgb *= mix(1.0, 0.72 + 0.5 * h, fade) * (0.84 + 0.22 * big + 0.14 * mid);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.86, 0.95), fade * step(0.72, h2) + 0.35 * smoothstep(0.55, 0.8, mid));
}`;
export function createCathedralTiles(ctx, { set, mean, size }) {
  const { THREE } = ctx, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
  m.name = 'heroes:cathedral-tiles';
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE.replace(/^varying.*$/m, '')}`).replace('#include <color_fragment>', TILES); };
  m.customProgramCacheKey = () => 'heroes-tiles-2';
  pbrMaps(ctx, m, set, {
    repeat: [1 / size, 1 / size],
    apply: () => { m.roughness = 1; m.normalScale.set(0.4, 0.4); m.color.setRGB(1 / mean[0], 1 / mean[1], 1 / mean[2]); },
  });
  return m;
}

/** set: heroes-molasse (tile in metres) or heroes-carved (own coordinates, size 1). */
export function createCathedralStone(ctx, { textured = true, set = 'heroes-molasse', size = 5.6 } = {}) {
  const { THREE } = ctx;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, shadowSide: THREE.DoubleSide }); // front faces cast too: back faces alone let the sun through inner corners
  m.name = textured ? 'heroes:cathedral' : 'heroes:cathedral-far';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCathW; varying vec3 vCathN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCathW = position; vCathN = normal;'); // the model is built in world space
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`).replace('#include <color_fragment>', weather(!textured));
  };
  m.customProgramCacheKey = () => `heroes-cathedral-${textured}`;
  if (textured) {
    pbrMaps(ctx, m, set, {
      repeat: [1 / size, 1 / size],
      apply: (r) => {
        const k = r.source.meanAlbedo;
        m.color.setRGB(1 / k[0], 1 / k[1], 1 / k[2]); // vertex colour = real albedo
        m.roughness = 1; m.normalScale.set(1.1, 1.1);
      },
    });
  }
  return m;
}

/** Kit part(s) → one BufferGeometry (compact attributes: 8-bit normals and colours). */
export function kitGeometry(THREE, parts) {
  let n = 0, ni = 0;
  for (const p of parts) { n += p.n; ni += p.ni; }
  const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), col = new Uint8Array(n * 4), uv = new Float32Array(n * 2), idx = n > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let o = 0, oi = 0;
  for (const p of parts) {
    pos.set(p.pos.subarray(0, p.n * 3), o * 3); nrm.set(p.nrm.subarray(0, p.n * 4), o * 4); col.set(p.col.subarray(0, p.n * 4), o * 4); uv.set(p.uv.subarray(0, p.n * 2), o * 2);
    for (let i = 0; i < p.ni; i++) idx[oi + i] = p.idx[i] + o;
    o += p.n; oi += p.ni;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('color', new THREE.BufferAttribute(col, 4, true));
  const u = new THREE.BufferAttribute(uv, 2);
  g.setAttribute('uv', u); g.setAttribute('uv1', u);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
