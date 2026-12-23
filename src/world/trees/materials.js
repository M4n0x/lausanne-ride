// Leaf/bark material, impostor material and the impostor atlas baker.
import * as THREE from 'three';
import { SPECIES_COUNT } from './format.js';
import { VARIANTS } from './geometry.js';

// Leaves pass light: a crown seen against the sun glows yellow-green instead of going black.
const TRANSMISSION = /* glsl */`
#include <lights_fragment_end>
#if NUM_DIR_LIGHTS > 0
{
  vec3 sunDir = directionalLights[0].direction;
  float toSun = saturate(dot(-geometryViewDir, sunDir));
  float backlit = saturate(0.6 - dot(normal, sunDir));
  // through the leaf (not shadow-tested: it stands for light scattered all through the crown)
  reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.15, 0.7) * directionalLights[0].color
    * ((0.028 + 0.09 * pow(toSun, 3.0)) * backlit + 0.01) * vLeaf;
  // sky and leaf-to-leaf bounce fill the inside of the crown; no glossy sheen
  reflectedLight.indirectDiffuse *= mix(1.0, 1.2, vLeaf);
  reflectedLight.indirectSpecular *= mix(1.0, 0.2, vLeaf);
  reflectedLight.directSpecular *= mix(1.0, 0.3, vLeaf);
}
#endif`;

/** Near/mid models (BatchedMesh). */
export function makeLeafMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.45, alphaToCoverage: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float leaf;\nvarying float vLeaf;\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = leaf;
        #ifdef USE_BATCHING
          float phase = batchingMatrix[3].x * 0.071 + batchingMatrix[3].z * 0.053;
          float sway = position.y * position.y;
          transformed.x += sway * (sin(uTime * 1.3 + phase) * 0.011 + sin(uTime * 2.7 + phase * 2.1) * 0.004);
          transformed.z += sway * cos(uTime * 1.1 + phase * 1.4) * 0.009;
          float flutter = leaf * 0.006;
          transformed += flutter * sin(uTime * (4.0 + fract(phase)) + position.zxy * 37.0 + phase);
        #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeaf;')
      // keep thin foliage from dissolving in the mip chain
      .replace('#include <alphatest_fragment>', `
        #ifdef USE_MAP
          vec2 texel = vMapUv * vec2(textureSize(map, 0));
          float mip = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
          diffuseColor.a *= 1.0 + mip * 0.22;
          #ifndef FLAT_SHADED
          vec3 facet = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          diffuseColor.a *= mix(1.0, smoothstep(0.08, 0.42, abs(dot(facet, normalize(vViewPosition)))), vLeaf);
          #endif
          // the chase camera may sit inside a crown: leaves right in front of the lens fade out
          diffuseColor.a *= mix(1.0, smoothstep(1.1, 2.2, length(vViewPosition)), vLeaf);
        #endif
        #include <alphatest_fragment>`)
      // leaves are lit with the crown's rounded normal on both faces
      // (no vNormal under FLAT_SHADED: three r188 forces it for geometry without normals, e.g. an empty BatchedMesh)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifndef FLAT_SHADED\nnormal = normalize(vNormal);\n#endif')
      .replace('#include <lights_fragment_end>', TRANSMISSION);
  };
  mat.customProgramCacheKey = () => 'ca-monte-leaf';
  return mat;
}

const VIEWS = [0, 30, 60, 88]; // baked elevations (degrees)
const FRAME = 1.45;            // ortho frame side, unit-tree space
const GRID = 7;                // 7 × 7 tiles for 10 species × 4 views (first variant of each)

/** Far trees: one camera-facing quad per tree, relit from a baked albedo + normal atlas. */
export function makeImpostorMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, alphaTest: 0.4, alphaToCoverage: true });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAlbedo: uniforms.uAlbedo, uNormals: uniforms.uNormals, uBaked: uniforms.uBaked });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTree;\nvarying vec2 vTile;\nvarying vec2 vQuad;\nvarying float vFlip;')
      .replace('#include <project_vertex>', `
        vec3 centre = instanceMatrix[3].xyz + vec3(0.0, aTree.y * 0.5, 0.0);
        vec3 toCam = normalize(cameraPosition - centre);
        float elev = asin(clamp(toCam.y, 0.0, 1.0));
        float view = clamp(floor(elev / radians(30.0) + 0.5), 0.0, 3.0);
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
        vec3 up = cross(toCam, right);
        float halfW = 0.5 * aTree.x * ${FRAME};
        float halfH = 0.5 * length(vec2(aTree.y * cos(elev), aTree.x * sin(elev))) * ${FRAME};
        vec3 wp = centre + right * position.x * halfW * 2.0 + up * position.y * halfH * 2.0;
        float tile = aTree.z * 4.0 + view;
        vTile = vec2(mod(tile, ${GRID}.0), floor(tile / ${GRID}.0));
        vFlip = aTree.w;
        vQuad = position.xy + 0.5;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAlbedo, uNormals;
        uniform float uBaked;
        varying vec2 vTile;
        varying vec2 vQuad;
        varying float vFlip;
        const float vLeaf = 1.0;`)
      .replace('#include <map_fragment>', `
        vec2 q = vec2(vFlip > 0.5 ? 1.0 - vQuad.x : vQuad.x, vQuad.y);
        vec2 auv = (vTile + clamp(q, 0.01, 0.99)) / ${GRID}.0;
        vec3 baked = vec3(0.0, 0.0, 1.0);
        if (uBaked > 0.5) {
          vec4 tx = texture2D(uAlbedo, auv);
          diffuseColor *= vec4(tx.rgb, tx.a);
          baked = texture2D(uNormals, auv).xyz * 2.0 - 1.0;
        } else {
          // until the foliage textures arrive: a plain rounded crown
          vec2 d = (vQuad - 0.5) * ${FRAME} * vec2(2.0, 2.6);
          if (dot(d, d) > 1.0) discard;
          diffuseColor.rgb *= vec3(0.07, 0.11, 0.035);
          baked = vec3(d, sqrt(max(0.0, 1.0 - dot(d, d))));
        }`)
      .replace('#include <normal_fragment_maps>', `
        if (vFlip > 0.5) baked.x = -baked.x;
        normal = normalize(baked);`)
      .replace('#include <lights_fragment_end>', TRANSMISSION);
  };
  mat.customProgramCacheKey = () => 'ca-monte-impostor';
  return mat;
}

const BAKE_VERT = /* glsl */`
attribute vec3 color;
varying vec2 vUv; varying float vAo; varying vec3 vN;
void main() {
  vUv = uv; vAo = color.r; vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BAKE_FRAG = /* glsl */`
uniform sampler2D map; uniform float uNormalPass;
varying vec2 vUv; varying float vAo; varying vec3 vN;
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.4) discard;
  gl_FragColor = uNormalPass > 0.5 ? vec4(normalize(vN) * 0.5 + 0.5, 1.0) : vec4(t.rgb * vAo, 1.0);
}`;

/** Render every species from the four elevations → { albedo, normals } render targets. */
export function bakeImpostors(renderer, models, map, tileSize = 224) {
  const size = GRID * tileSize;
  const make = (colorSpace) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    rt.texture.colorSpace = colorSpace;
    rt.texture.anisotropy = 4;
    return rt;
  };
  const albedo = make(THREE.SRGBColorSpace), normals = make(THREE.NoColorSpace);
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uNormalPass: { value: 0 } }, vertexShader: BAKE_VERT, fragmentShader: BAKE_FRAG, side: THREE.DoubleSide,
  });
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(models[0], material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const h = FRAME / 2, camera = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 10);
  const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
  renderer.autoClear = false;
  for (const [rt, pass, clear] of [[albedo, 0, new THREE.Color(0.06, 0.09, 0.03)], [normals, 1, new THREE.Color(0.5, 0.5, 1)]]) {
    material.uniforms.uNormalPass.value = pass;
    renderer.setClearColor(clear, 0);
    rt.scissorTest = false;
    rt.viewport.set(0, 0, size, size);
    renderer.setRenderTarget(rt);
    renderer.clear();
    for (let type = 0; type < SPECIES_COUNT; type++) {
      mesh.geometry = models[type * VARIANTS];
      VIEWS.forEach((deg, view) => {
        const tile = type * 4 + view, e = (deg * Math.PI) / 180;
        camera.position.set(0, 0.5 + Math.sin(e) * 4, Math.cos(e) * 4);
        camera.up.set(0, Math.cos(e), -Math.sin(e));
        camera.lookAt(0, 0.5, 0);
        rt.viewport.set((tile % GRID) * tileSize, Math.floor(tile / GRID) * tileSize, tileSize, tileSize);
        rt.scissor.copy(rt.viewport);
        rt.scissorTest = true;
        renderer.setRenderTarget(rt);
        renderer.clearDepth();
        renderer.render(scene, camera);
      });
    }
  }
  renderer.setRenderTarget(prev.target);
  renderer.setClearColor(prev.color, prev.alpha);
  renderer.autoClear = prev.auto;
  material.dispose();
  return { albedo, normals };
}
