// Trunk and limb bark: six tileable CC0 barks in one RGBA8 texture array (pipeline/trees/barks.py), and the shader code
// that uses it. One fetch gives colour and relief: R = brightness (sqrt), G = mix between the bark's two tints,
// B, A = normal x, y. The array is swapped in after `ready`; a 1 px grey one keeps the program the same until then.
import * as THREE from 'three';
import { loadPbrImages } from '../../core/pbr.js';
import { uploadLayers } from '../../core/release.js';

const LAYERS = 6; // order: BARK in geometry.js
// sRGB tints of the mean brightness (cool, warm) and metres of trunk per tile, in layer order.
// Reference: sunlit trunks in photos (reports/review-w15/trees): planes are grey-green with cream and rust plates,
// limes, maples and chestnuts dark grey-brown, cedars almost charcoal.
const LOOK = [
  [[136, 138, 118], [178, 146, 112], 1.25],
  [[92, 92, 84], [104, 95, 80], 1.1],
  [[98, 95, 87], [114, 96, 79], 1.0],
  [[190, 188, 180], [200, 184, 162], 1.0],
  [[92, 82, 72], [130, 94, 70], 1.1],
  [[78, 77, 72], [92, 84, 73], 1.0],
];
const lin = (c) => c.map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);
const vec3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(', ')})`;
const table = (type, name, values) => `const ${type} ${name}[${LAYERS}] = ${type}[${LAYERS}](${values.join(', ')});`;

/** Mean colour per bark (GLSL), for the impostor baker. */
export const BARK_MEAN = table('vec3', 'BARK_MEAN', LOOK.map(([a, b]) => vec3(lin(a).map((v, i) => v * 0.6 + lin(b)[i] * 0.4))));

/** Vertex: vBark = tile coordinates + layer, vBarkH = metres above the ground. Bark vertices carry leaf = −(layer + tube
 *  radius) and color.gb = (turn 0..1, distance along the tube); whole turns of the tile, so there is no seam.
 *  rose = how far the crown is raised here (materials.js): the bark keeps its scale. */
export const BARK_VERT_HEAD = `varying vec3 vBark;\nvarying float vBarkH;\n${table('float', 'BARK_TILE', LOOK.map((l) => l[2].toFixed(2)))}`;
export const BARK_VERT = /* glsl */`
vBark = vec3(0.0);
vBarkH = 9.0;
#ifdef USE_BATCHING
if (leaf < 0.5) {
  float layer = floor(-leaf), tile = BARK_TILE[int(layer)];
  float wide = length(batchingMatrix[0].xyz), tall = batchingMatrix[1].y;
  float along = (color.b + rose) * tall / tile;
  vBark = vec3(color.g * max(1.0, floor(6.2832 * fract(-leaf) * wide / tile + 0.5)) + along * 0.09 + fract(phase * 3.7), along + fract(phase * 9.1), layer);
  vBarkH = (position.y + rose) * tall - 0.2;
}
#endif`;

export const BARK_FRAG_HEAD = `varying vec3 vBark;\nvarying float vBarkH;\nuniform sampler2DArray uBark;
${table('vec3', 'BARK_COOL', LOOK.map((l) => vec3(lin(l[0]))))}\n${table('vec3', 'BARK_WARM', LOOK.map((l) => vec3(lin(l[1]))))}`;
/** Albedo: replaces what the leaf atlas gave. Darker, damp and mossy at the foot. */
export const BARK_ALBEDO = /* glsl */`
vec2 barkN = vec2(0.0), barkDx = dFdx(vBark.xy), barkDy = dFdy(vBark.xy);
vec3 barkEx = dFdx(vViewPosition), barkEy = dFdy(vViewPosition);
if (vLeaf < 0.5) {
  float layer = floor(vBark.z + 0.5);
  vec4 bk = textureGrad(uBark, vec3(vBark.xy, layer), barkDx, barkDy);
  barkN = bk.ba * 2.0 - 1.0;
  float bright = bk.r * bk.r * 2.0;
  float foot = 1.0 - smoothstep(0.0, 1.1, vBarkH + 0.25 * sin(vBark.x * 6.2832 + vBark.y));
  vec3 wood = mix(BARK_COOL[int(layer)], BARK_WARM[int(layer)], bk.g) * bright;
  wood = mix(wood, vec3(0.045, 0.062, 0.02) * (0.5 + 0.7 * bright), foot * 0.55 * smoothstep(0.2, 0.65, 1.0 - bk.g));
  diffuseColor = vec4(wood * vColor.rgb * mix(1.0, 0.4, foot * foot), 1.0);
}`;
/** Relief, from the same fetch. */
export const BARK_NORMAL = /* glsl */`
if (vLeaf < 0.5) {
  vec3 px = cross(normal, barkEy), py = cross(barkEx, normal);
  vec3 bt = px * barkDx.x + py * barkDy.x, bb = px * barkDx.y + py * barkDy.y;
  float k = inversesqrt(max(max(dot(bt, bt), dot(bb, bb)), 1e-20)) * 1.35;
  normal = normalize(normal + (bt * barkN.x + bb * barkN.y) * k);
}`;

const settings = (t) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};
/** Plain grey bark until the real one arrives. */
export const plainBark = () => settings(new THREE.DataArrayTexture(new Uint8Array(Array.from({ length: LAYERS }, () => [180, 100, 128, 128]).flat()), 1, 1, LAYERS));

/** → Promise<DataArrayTexture | null>: decoded and uploaded one layer per frame. */
export async function loadBark(renderer) {
  const imgs = await loadPbrImages('trees-bark');
  if (!imgs?.albedo || !imgs.normal) return null;
  const n = imgs.albedo.width, data = new Uint8Array(n * n * 4 * LAYERS);
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const g = cv.getContext('2d', { willReadFrequently: true });
  for (let k = 0; k < LAYERS; k++) {
    const y = (LAYERS - 1 - k) * n, at = n * n * 4 * k; // the images are flipped at decode time: layer 0 is at the end
    g.drawImage(imgs.albedo, 0, y, n, n, 0, 0, n, n);
    const a = g.getImageData(0, 0, n, n).data;
    g.drawImage(imgs.normal, 0, y, n, n, 0, 0, n, n);
    const b = g.getImageData(0, 0, n, n).data;
    for (let i = 0; i < a.length; i += 4) { data[at + i] = a[i]; data[at + i + 1] = a[i + 1]; data[at + i + 2] = b[i]; data[at + i + 3] = b[i + 1]; }
    await frame();
  }
  const t = settings(new THREE.DataArrayTexture(data, n, n, LAYERS));
  t.anisotropy = 4;
  return uploadLayers(renderer, t, frame);
}
