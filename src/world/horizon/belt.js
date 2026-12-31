// The land right round the map (w19): trees, and what covers the ground. Data: pipeline/horizon/belt.mjs, format and layout: belt-format.js.
// Trees: the far picture of the game's own trees (trees/materials.js), four corners per tree in one still mesh: one draw call, drawn by rings and
// sectors (core/cells.js), the near ones first: those behind them are not shaded. No shadows, no colliders: nobody gets there.
import { crownTint } from '../trees/format.js';
import { makeImpostorMaterial } from '../trees/materials.js';
import { slice } from '../../core/slice.js';
import { BELT, COVER, decodeBelt, outside } from './belt-format.js';

const CORNERS = [[-1, 0, -1], [1, 0, 1], [1, 1, -1], [-1, 1, 1]];   // on the box round the tree, so that the box of a cell holds its trees
const RING = 150, SECTORS = 32;
export const TINT = 2;      // colours are bytes: 255 = twice the picture's own
export const REACH = 0.73;  // half the picture's side over the crown's width (materials.js FRAME)

/** For cellSteps(): 150 m rings round the map, cut in 32; near ones come first in the index. */
export const beltCell = (x, z) => Math.floor(outside(x, z) / RING) * SECTORS + Math.floor((Math.atan2(z, x) / Math.PI + 1) * SECTORS / 2) % SECTORS;

/** The trees as flat arrays, a few thousand at a time. */
export async function beltArrays(trees, pause = slice) {
  const n = trees.length, pos = new Float32Array(n * 12), tree = new Uint8Array(n * 16), col = new Uint8Array(n * 16), index = new Uint32Array(n * 6);
  for (let i = 0; i < n; i++) {
    if (i % 4000 === 0) await pause();
    const t = trees[i], seed = (Math.round(t.x * 2) * 73 + Math.round(t.z * 2) * 151) & 255, tint = crownTint(t.rgb, seed);
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c, [a, h, b] = CORNERS[c], r = t.radius * 2 * REACH;
      pos[v * 3] = t.x + a * r; pos[v * 3 + 1] = t.y - 0.2 + h * t.height; pos[v * 3 + 2] = t.z + b * r;
      tree[v * 4] = Math.round(t.radius * 10); tree[v * 4 + 1] = Math.round(t.height * 4); tree[v * 4 + 2] = t.type; tree[v * 4 + 3] = c + 4 * t.flip;
      for (let k = 0; k < 3; k++) col[v * 4 + k] = Math.min(255, Math.round(tint[k] * 255 / TINT));
      col[v * 4 + 3] = 255;
    }
    index.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6);
  }
  return { pos, tree, col, index };
}

/** → geometry and material of the trees; `impostor`: uniforms of the trees layer (its baked pictures arrive in them). */
export async function beltTrees(THREE, assets, meta, impostor) {
  const { pos, tree, col, index } = await beltArrays(decodeBelt(await assets.loadBinary(`horizon/${meta.trees}`)));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aTree', new THREE.BufferAttribute(tree, 4));
  g.setAttribute('aTint', new THREE.BufferAttribute(col, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingBox(); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere());
  return { geometry: g, material: makeImpostorMaterial(impostor, { still: { tint: TINT, reach: REACH } }) };
}

const f = (v) => v.toFixed(1);
const W = COVER.x1 - COVER.in;            // width of the two upright strips
/** GLSL: hzCover(p, dx, dy) → street, lawn, paving, water (0..1) at p; dx, dy: p's steps to the next pixels. */
export const COVER_GLSL = `
uniform sampler2D uCover;
uniform float uCoverOn;
vec4 hzCover(vec2 p, vec2 dx, vec2 dy) {
  vec2 q; bool lying = false;
  if (p.x < ${f(-COVER.in)}) q = p - vec2(${f(COVER.x0)}, ${f(COVER.z0)});
  else if (p.x > ${f(COVER.in)}) q = p - vec2(${f(COVER.in - W)}, ${f(COVER.z0)});
  else { lying = true; q = vec2(p.y - ${f(COVER.z0)} + ${f(2 * W)}, p.x + ${f(COVER.in)}); dx = dx.yx; dy = dy.yx; }
  if (lying ? p.y > ${f(COVER.inN)} : p.y > ${f(COVER.z1 - 1)}) return vec4(0.0);
  vec2 s = vec2(${f(COVER.w)}, ${f(COVER.h)});
  q.y = s.y - q.y; dx.y = -dx.y; dy.y = -dy.y;
  vec3 c = textureGrad(uCover, q / s, dx / s, dy / s).rgb;
  float px = max(length(dx), length(dy)), e = mix(0.16, 0.5, smoothstep(0.1, 1.2, px));
  c = smoothstep(vec3(0.5 - e), vec3(0.5 + e), c);          // close by a clean edge, not a row of steps
  float water = min(c.r, c.g);
  return vec4(c.r - water, c.g - water, c.b, water);
}`;
/** GLSL: lays the classes over the aerial picture c (linear, graded). Tones: roads/index.js TARGET, the lawns of the game's own aerial photo. */
export const COVER_USE = `
  vec2 hzDx = dFdx(vHzWorld.xz), hzDy = dFdy(vHzWorld.xz);
  float hzOut = length(max(abs(vHzWorld.xz) - vec2(1250.0, 1500.0), 0.0));
  if (uCoverOn > 0.0 && hzOut < ${f(COVER.fade[1])}) {
    vec4 k = hzCover(vHzWorld.xz, hzDx, hzDy) * uCoverOn * (1.0 - smoothstep(${f(COVER.fade[0])}, ${f(COVER.fade[1])}, hzOut));
    float bank = (1.0 - k.x - k.w) * smoothstep(0.96, 0.91, normalize(vHzNormal).y);   // a slope that is no street is grown over, not paved
    k.z *= 1.0 - bank; k.y = max(k.y, bank * uCoverOn * (1.0 - smoothstep(${f(COVER.fade[0])}, ${f(COVER.fade[1])}, hzOut)));
    float hzPx = max(length(hzDx), length(hzDy)), n1 = hzNoise(vHzWorld.xz * 0.11), n2 = mix(hzNoise(vHzWorld.xz * 1.3), 0.5, smoothstep(0.3, 0.9, hzPx));
    float light = clamp(dot(c, vec3(0.2126, 0.7152, 0.0722)) / 0.13, 0.75, 1.2);   // light and dark of the lawn as the picture has them
    c = mix(c, vec3(0.095, 0.122, 0.052) * light * (0.72 + 0.32 * n1 + 0.24 * n2), 0.85 * k.y);
    c = mix(c, vec3(0.28, 0.27, 0.253) * (0.88 + 0.16 * n1 + 0.08 * n2), 0.9 * k.z);
    c = mix(c, vec3(0.20) * (0.90 + 0.12 * n1 + 0.08 * n2), k.x);
    c = mix(c, HZ_WATER * 1.3, k.w);
  }`;
export { BELT };
