// The sun's shadows on the land round the map (w19). The shadow maps of the ride end at the edge of the map; out there nothing moves and the sun stands still,
// so one picture is enough: the depth from the sun over houses, trees and ground up to 1.3 km out, the map's own houses with them, drawn once after `ready`.
// Read by the ground of the ring and by its houses. The trees do not read it: the game's own far trees stand in full sun as well.
import { STILL_TREE } from '../trees/materials.js';
import { REACH } from './belt.js';

const BOX = { x: [-2600, 2600], y: [370, 900], z: [-2850, 1250] };   // m: what it covers
export const SHADE_SIZE = [4096, 1536];                              // about 1.1 m a pixel, seen from the sun

/** right, up, away from the sun, for its direction d (towards it), and what BOX measures along them: { ax: [3 x [x, y, z]], lo: [3], hi: [3] } */
export function shadeFrame(d) {
  const L = Math.hypot(d.x, d.y, d.z), s = [d.x / L, d.y / L, d.z / L], w = Math.hypot(s[0], s[2]), r = [s[2] / w, 0, -s[0] / w], u = [s[1] * r[2] - s[2] * r[1], s[2] * r[0] - s[0] * r[2], s[0] * r[1] - s[1] * r[0]];
  const ax = [r, u, s.map((v) => -v)], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const x of BOX.x) for (const y of BOX.y) for (const z of BOX.z) ax.forEach((a, k) => { const v = a[0] * x + a[1] * y + a[2] * z; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
  return { ax, lo, hi };
}

/** World → pixel of the picture (x, y) and depth 0..1 (z), as a column-major 4 x 4. */
export function shadeMatrix({ ax, lo, hi }, [w, h] = SHADE_SIZE) {
  const k = [w, h, 1].map((n, i) => n / (hi[i] - lo[i])), m = new Array(16).fill(0);
  ax.forEach((a, i) => { for (let c = 0; c < 3; c++) m[c * 4 + i] = a[c] * k[i]; m[12 + i] = -lo[i] * k[i]; });
  m[15] = 1;
  return m;
}

/** 1 in the sun, 0 in the shade. The sun is low: a pixel up the picture is 5 m along the ground, hence the step off the surface. */
export const SHADE_GLSL = `
uniform highp sampler2D uShade;
uniform mat4 uShadeAt;
uniform vec4 uShadeIs;     // on, depth runs backwards, width, height
float hzLit(vec3 w, vec3 n) {
  if (uShadeIs.x < 0.5) return 1.0;
  vec3 s = (uShadeAt * vec4(w + n * 1.6, 1.0)).xyz;
  if (s.x < 1.0 || s.y < 1.0 || s.x > uShadeIs.z - 2.0 || s.y > uShadeIs.w - 2.0) return 1.0;
  vec2 p = s.xy - 0.5, f = fract(p); ivec2 i = ivec2(floor(p));
  vec4 d = vec4(texelFetch(uShade, i, 0).r, texelFetch(uShade, i + ivec2(1, 0), 0).r, texelFetch(uShade, i + ivec2(0, 1), 0).r, texelFetch(uShade, i + ivec2(1, 1), 0).r);
  if (uShadeIs.y > 0.5) d = 1.0 - d;
  vec4 l = step(vec4(s.z - 0.0003), d);
  return mix(mix(l.x, l.y, f.x), mix(l.z, l.w, f.x), f.y);
}`;
/** After three has added up its lights: the sun is the only one that shines from a direction. */
export const shadeUse = (world, normal) => `{ float lit = hzLit(${world}, normalize(${normal})); reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit; }\n#include <lights_fragment_end>`;
export const shadeUniforms = (THREE, placeholder) => ({ uShade: { value: placeholder }, uShadeAt: { value: new THREE.Matrix4() }, uShadeIs: { value: new THREE.Vector4(0, 0, ...SHADE_SIZE) } });

/** Draws the picture and switches it on. solid: meshes as they are; trees: the still mesh of belt.js. → what to dispose of */
export async function castShade(THREE, { renderer }, uniforms, sunDir, solid, trees) {
  const F = shadeFrame(sunDir), [w, h] = SHADE_SIZE, depth = new THREE.DepthTexture(w, h, THREE.UnsignedShortType);
  const target = new THREE.WebGLRenderTarget(w, h, { depthTexture: depth, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  const camera = new THREE.OrthographicCamera(F.lo[0], F.hi[0], F.hi[1], F.lo[1], F.lo[2], F.hi[2]);
  camera.matrixAutoUpdate = false;                             // looks along -z of its own axes: away from the sun
  camera.matrix.makeBasis(...[F.ax[0], F.ax[1], F.ax[2].map((v) => -v)].map((a) => new THREE.Vector3(...a)));
  camera.matrix.decompose(camera.position, camera.quaternion, camera.scale); camera.updateMatrixWorld(true);
  const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  const crown = new THREE.ShaderMaterial({
    name: 'horizon:tree-shade', side: THREE.DoubleSide, colorWrite: false,
    uniforms: { uRight: { value: new THREE.Vector3(...F.ax[0]) }, uUp: { value: new THREE.Vector3(...F.ax[1]) } },
    vertexShader: `attribute vec4 aTree; uniform vec3 uRight, uUp; varying vec2 vQ; varying float vId;
void main() {${STILL_TREE(REACH)}
  vQ = corner * 2.0; vId = fract(foot.x * 0.37 + foot.z * 0.71);
  gl_Position = projectionMatrix * viewMatrix * vec4(foot + vec3(0.0, tree.y * 0.58, 0.0) + uRight * corner.x * tree.x + uUp * corner.y * tree.y * 0.86, 1.0);
}`,
    // a crown lets a little sun through, most of it at its rim
    fragmentShader: `varying vec2 vQ; varying float vId;
void main() { vec2 c = floor((vQ + vId) * 5.0); float r = fract(sin(dot(c, vec2(12.99, 78.23)) + vId * 40.0) * 43758.5); if (dot(vQ, vQ) > 0.75 + 0.35 * r || r < 0.12) discard; gl_FragColor = vec4(1.0); }`,
  });
  const scene = new THREE.Scene();
  scene.matrixWorldAutoUpdate = false;
  for (const [list, material] of [[solid, plain], [trees ? [trees] : [], crown]]) for (const o of list) {
    const m = new THREE.Mesh(o.geometry, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrixWorld.copy(o.matrixWorld); m.matrix.copy(o.matrixWorld);
    scene.add(m);
  }
  const before = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, clear = renderer.autoClear;
  renderer.setRenderTarget(target);
  try { await renderer.compileAsync?.(scene, camera); } catch { /* compiled when drawn */ }
  renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
  renderer.setRenderTarget(target);
  try { renderer.render(scene, camera); } finally { renderer.setRenderTarget(before); renderer.shadowMap.autoUpdate = shadows; renderer.autoClear = clear; plain.dispose(); crown.dispose(); }
  uniforms.uShade.value = depth; uniforms.uShadeAt.value.fromArray(shadeMatrix(F)); uniforms.uShadeIs.value.set(1, renderer.state.buffers.depth.getReversed?.() ? 1 : 0, w, h);
  return target;
}
