// One physically based material for every opaque prop, wall and fence: per-vertex roughness / metalness /
// emissive, a 3-layer texture array (CC0 sets, swapped in after `ready`), grime near the ground.
import * as THREE from 'three';
import { loadPbrImages } from '../../core/pbr.js';

const SIZE = 512;
const SETS = ['props-wood', 'props-limestone', 'walls-rubble']; // (w20: garden walls are of the stone of the retaining walls they run on from)
const MEAN = [[132, 101, 73], [170, 164, 152], [126, 125, 123]]; // sRGB averages, used until the maps arrive

function arrayTexture(fill, srgb) {
  const data = new Uint8Array(SIZE * SIZE * 4 * SETS.length);
  for (let l = 0; l < SETS.length; l++) {
    const c = fill(l);
    for (let i = l * SIZE * SIZE * 4; i < (l + 1) * SIZE * SIZE * 4; i += 4) data.set([...c, 255], i);
  }
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, SETS.length);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function createMaterial() {
  const uniforms = { uAlbedo: { value: arrayTexture((l) => MEAN[l], true) }, uNormal: { value: arrayTexture(() => [128, 128, 255], false) } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surf;\nvarying vec4 vSurf;\nvarying vec2 vTex;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vSurf = surf; vTex = uv; vObj = position;
        #ifdef USE_BATCHING
          vObj += batchingMatrix[3].xyz * vec3(1.0, 0.0, 1.0);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vSurf; varying vec2 vTex; varying vec3 vObj;
        uniform highp sampler2DArray uAlbedo; uniform highp sampler2DArray uNormal;
        float pHash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        float pNoise(vec3 p) {
          vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(pHash(i), pHash(i + vec3(1,0,0)), f.x), mix(pHash(i + vec3(0,1,0)), pHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(pHash(i + vec3(0,0,1)), pHash(i + vec3(1,0,1)), f.x), mix(pHash(i + vec3(0,1,1)), pHash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`)
      .replace('#include <map_fragment>', `
        float pLayer = floor(vSurf.z + 0.5);
        vec3 pTex = texture(uAlbedo, vec3(vTex, max(pLayer - 1.0, 0.0))).rgb;
        if (pLayer > 0.5) diffuseColor.rgb *= pTex;
        float pDirt = pNoise(vObj * vec3(2.3, 3.1, 2.3)) * 0.6 + pNoise(vObj * 11.0) * 0.4;
        diffuseColor.rgb *= 0.86 + 0.26 * pDirt;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vSurf.x + (pDirt - 0.5) * 0.18, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <normal_fragment_maps>', `
        vec3 pN = texture(uNormal, vec3(vTex, max(pLayer - 1.0, 0.0))).xyz * 2.0 - 1.0;
        if (pLayer > 0.5) {
          vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition);
          vec2 du1 = dFdx(vTex), du2 = dFdy(vTex);
          vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1);
          vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
          float s = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
          normal = normalize(mat3(T * s, B * s, normal) * pN);
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vSurf.w;');
  };
  mat.customProgramCacheKey = () => 'ca-monte-props';

  /** Fetch the CC0 sets and copy them into the arrays. */
  async function loadTextures() {
    const images = await Promise.all(SETS.map(loadPbrImages));
    const canvas = new OffscreenCanvas(SIZE, SIZE);
    const g = canvas.getContext('2d', { willReadFrequently: true });
    for (const [key, tex] of [['albedo', uniforms.uAlbedo.value], ['normal', uniforms.uNormal.value]]) {
      images.forEach((set, l) => {
        if (!set?.[key]) return;
        g.drawImage(set[key], 0, 0, SIZE, SIZE);
        tex.image.data.set(g.getImageData(0, 0, SIZE, SIZE).data, l * SIZE * SIZE * 4);
      });
      tex.needsUpdate = true;
    }
  }
  return {
    material: mat,
    loadTextures,
    dispose() { mat.dispose(); uniforms.uAlbedo.value.dispose(); uniforms.uNormal.value.dispose(); },
  };
}
