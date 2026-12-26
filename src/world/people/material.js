// The one material of the crowd (all avatars, all levels of detail, one call per pass) and its shadow twin.
// Owner: people agent.
//   vertex   render.js draws every (avatar, level) as an instanced part of one multi-draw: gl_DrawID → first list entry,
//            + gl_InstanceID → person → place, clips, colours (data textures); skinning from the baked bone table: two
//            clips cross-faded, frames blended by the texture filter, up to 4 bones.
//   fragment colour from the avatar's layer of the atlas array; its 4th channel says which garment a texel belongs to
//            (recoloured, keeping the photographed folds) or, on hair cards, how opaque it is.
import { CENTRE, KIND } from './avatars.js';
import { tellMoves } from '../../render/moves.js';

export const PERSON_TEXELS = 8; // the last: way since the picture before (m)
export const LIST_WIDTH = 256;

const VERT_HEAD = /* glsl */`
#if ! defined( GL_ANGLE_multi_draw )
uniform int uDraw;
#define PEOPLE_DRAW uDraw
#else
#define PEOPLE_DRAW gl_DrawID
#endif
attribute vec4 aBone;   // bone ids; + 32 × kind on the 4th
attribute vec4 aWeight;
uniform highp sampler2D uPeople;
uniform highp usampler2D uList;
uniform highp sampler2D uBones;
uniform int uPass;
varying vec2 vPUv;
flat varying vec4 vWho;    // layer, kind, seed
flat varying vec4 vTop;
flat varying vec4 vBottom;
const vec3 P_CENTRE = vec3(${CENTRE.map((v) => v.toFixed(4)).join(', ')});
mat4 pBone(float b, float col, vec4 a, vec2 size) {
  float y = (a.x + fract(a.z) * a.y + 0.5) / size.y;
  float x = col + b * 3.0 + 0.5;
  vec4 r0 = textureLod(uBones, vec2(x / size.x, y), 0.0), r1 = textureLod(uBones, vec2((x + 1.0) / size.x, y), 0.0), r2 = textureLod(uBones, vec2((x + 2.0) / size.x, y), 0.0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
mat4 pPose(float b, float col, vec4 A, vec4 B, vec2 size) {
  mat4 m = pBone(b, col, A, size);
  if (B.w > 0.004) m = m * (1.0 - B.w) + pBone(b, col, B, size) * B.w;
  return m;
}
`;
const PRE = /* glsl */`
int pEntry = int(texelFetch(uList, ivec2(PEOPLE_DRAW, uPass), 0).r) + gl_InstanceID;
int pRow = int(texelFetch(uList, ivec2(pEntry & ${LIST_WIDTH - 1}, 2 + pEntry / ${LIST_WIDTH}), 0).r);
vec4 pPlace = texelFetch(uPeople, ivec2(0, pRow), 0), pInfo = texelFetch(uPeople, ivec2(1, pRow), 0);
vec4 pA = texelFetch(uPeople, ivec2(2, pRow), 0), pB = texelFetch(uPeople, ivec2(3, pRow), 0);
vec2 pSize = vec2(textureSize(uBones, 0));
float pKind = floor(aBone.w / 32.0 + 0.001);
mat4 pSkin = pPose(aBone.x, pInfo.z, pA, pB, pSize) * aWeight.x;
if (aWeight.y > 0.0) pSkin += pPose(aBone.y, pInfo.z, pA, pB, pSize) * aWeight.y;
if (aWeight.z > 0.0) pSkin += pPose(aBone.z, pInfo.z, pA, pB, pSize) * aWeight.z;
if (aWeight.w > 0.0) pSkin += pPose(aBone.w - pKind * 32.0, pInfo.z, pA, pB, pSize) * aWeight.w;
float pC = cos(pPlace.w), pS = sin(pPlace.w);
mat3 pTurn = mat3(pC, 0.0, pS, 0.0, 1.0, 0.0, -pS, 0.0, pC);
`;
const BEGIN = (unit) => /* glsl */`
vec3 transformed = (pSkin * vec4(position * ${unit.toExponential(6)} - P_CENTRE, 1.0)).xyz + P_CENTRE;
transformed = pTurn * transformed * pInfo.x + pPlace.xyz;
vPUv = uv;
vWho = vec4(pInfo.y, pKind, pInfo.w, 0.0);
vTop = texelFetch(uPeople, ivec2(pKind > 2.5 ? 6 : 4, pRow), 0);
vBottom = texelFetch(uPeople, ivec2(5, pRow), 0);
`;
const NORMAL = /* glsl */`
vec3 objectNormal = normalize(pTurn * (mat3(pSkin) * normal));
`;

const FRAG_HEAD = /* glsl */`
uniform highp sampler2DArray uAtlas;
varying vec2 vPUv;
flat varying vec4 vWho;
flat varying vec4 vTop;
flat varying vec4 vBottom;
`;
const HAIR_ALPHA = /* glsl */`
  vec2 pTexel = vPUv * vec2(textureSize(uAtlas, 0).xy);
  float pMip = max(0.0, 0.5 * log2(max(dot(dFdx(pTexel), dFdx(pTexel)), dot(dFdy(pTexel), dFdy(pTexel)))));
  float pAlpha = min(1.0, pTex.a * (1.0 + 0.25 * pMip)); // strands must not dissolve in the mip chain
`;
const COLOR = /* glsl */`
float pRough = 0.86;
if (vWho.y > ${KIND.THING}.0 - 0.5) {
  diffuseColor = vec4(vTop.rgb * vPUv.x, 1.0); pRough = vTop.w;
} else {
  vec4 pTex = texture(uAtlas, vec3(vPUv, vWho.x));
  vec3 c = pTex.rgb;
  if (vWho.y > ${KIND.CARD}.0 - 0.5) { ${HAIR_ALPHA} diffuseColor.a = pAlpha; pRough = 0.5; }
  else {
    float g = pTex.a * 2.0 - 1.0, l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float t = smoothstep(0.2, 0.85, g), b = smoothstep(0.2, 0.85, -g);
    c = mix(c, vTop.rgb * l, t * vTop.w);
    c = mix(c, vBottom.rgb * l, b * vBottom.w);
    pRough = mix(vWho.y > 0.5 ? 0.52 : 0.6, 0.9, max(t, b)); // skin, hair and shoes; cloth
  }
  diffuseColor.rgb = min(c, vec3(0.8));
}
`;

export function createPeopleMaterial(THREE, unit, textures) {
  const uniforms = { uPeople: { value: textures.people }, uList: { value: textures.list }, uBones: { value: textures.bones }, uAtlas: { value: textures.atlas }, uDraw: { value: 0 } };
  const vertex = (sh, pass, normal) => {
    Object.assign(sh.uniforms, uniforms, { uPass: { value: pass } });
    sh.vertexShader = VERT_HEAD + (normal
      ? sh.vertexShader.replace('#include <beginnormal_vertex>', PRE + NORMAL).replace('#include <begin_vertex>', BEGIN(unit))
      : sh.vertexShader.replace('#include <begin_vertex>', PRE + BEGIN(unit)));
  };
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
  material.name = 'people';
  material.extensions = { multiDraw: true };
  material.onBeforeCompile = (sh) => {
    vertex(sh, 0, true);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;');
    tellMoves(sh, 'transformed - texelFetch( uPeople, ivec2( 7, pRow ), 0 ).xyz');
  };
  material.customProgramCacheKey = () => 'people-w16';
  const depthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depthMaterial.extensions = { multiDraw: true };
  depthMaterial.onBeforeCompile = (sh) => {
    vertex(sh, 1, false);
    sh.fragmentShader = FRAG_HEAD + sh.fragmentShader.replace('#include <map_fragment>', `
      if (abs(vWho.y - ${KIND.CARD}.0) < 0.5) { vec4 pTex = texture(uAtlas, vec3(vPUv, vWho.x)); ${HAIR_ALPHA} if (pAlpha < 0.45) discard; }`);
  };
  depthMaterial.customProgramCacheKey = () => 'people-depth-w15';
  return { material, depthMaterial, uniforms };
}
