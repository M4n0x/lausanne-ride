// Leaf/bark material, impostor material and the impostor atlas baker.
import * as THREE from 'three';
import { RAISED, SPECIES_COUNT } from './format.js';
import { VARIANTS } from './geometry.js';
import { BARK_ALBEDO, BARK_FRAG_HEAD, BARK_MEAN, BARK_NORMAL, BARK_VERT, BARK_VERT_HEAD, plainBark } from './bark.js';

// 1 px stand-in so that the program compiled during loading is the final one (the atlas only replaces the texture)
function plainLeaf() {
  const t = new THREE.DataTexture(new Uint8Array([80, 104, 48, 255]), 1, 1);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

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
    * ((0.05 + 0.1 * pow(toSun, 3.0)) * backlit + 0.022) * vLeaf;
  // sky and leaf-to-leaf bounce fill the inside of the crown; no glossy sheen
  reflectedLight.indirectDiffuse *= mix(1.0, 0.8, vLeaf);
  reflectedLight.indirectSpecular *= mix(1.0, 0.2, vLeaf);
  reflectedLight.directSpecular *= mix(1.0, 0.3, vLeaf);
}
#endif`;

// the height of each tree's lowest leaf comes with its colour (4th number)
const ROSE = `#ifdef USE_BATCHING_COLOR
            rose = raised(position.y, rise, getBatchingColor(getIndirectIndex(gl_DrawID)).a) - position.y;
            transformed.y += rose;
          #endif`;

/** Near/mid models (BatchedMesh). */
export function makeLeafMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.45, alphaToCoverage: true, map: plainLeaf() });
  uniforms.uBark = { value: plainBark() };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uBark = uniforms.uBark;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float leaf;\nattribute float rise;\nvarying float vLeaf;\nuniform float uTime;\n' + RAISED + BARK_VERT_HEAD)
      // crowns take the colour they have in the orthophoto, wood only a little light and dark
      .replace('#include <color_vertex>', `
        vColor = vec4(vec3(color.r), 1.0);
        #ifdef USE_BATCHING_COLOR
          vec4 crownTint = getBatchingColor(getIndirectIndex(gl_DrawID));
          vColor.rgb *= leaf > 0.5 ? crownTint.rgb : vec3(0.72 + 0.28 * crownTint.g);
        #endif`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLeaf = step(0.5, leaf);
        float phase = 0.0, rose = 0.0;
        #ifdef USE_BATCHING
          ${ROSE}
          phase = batchingMatrix[3].x * 0.071 + batchingMatrix[3].z * 0.053;
          float sway = transformed.y * transformed.y;
          transformed.x += sway * (sin(uTime * 1.3 + phase) * 0.011 + sin(uTime * 2.7 + phase * 2.1) * 0.004);
          transformed.z += sway * cos(uTime * 1.1 + phase * 1.4) * 0.009;
          float flutter = vLeaf * 0.006;
          transformed += flutter * sin(uTime * (4.0 + fract(phase)) + position.zxy * 37.0 + phase);
        #endif
        ${BARK_VERT}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeaf;\n' + BARK_FRAG_HEAD)
      // keep thin foliage from dissolving in the mip chain
      .replace('#include <alphatest_fragment>', `
        #ifdef USE_MAP
          vec2 texel = vMapUv * vec2(textureSize(map, 0));
          float mip = max(0.0, 0.5 * log2(max(dot(dFdx(texel), dFdx(texel)), dot(dFdy(texel), dFdy(texel)))));
          diffuseColor.a *= 1.0 + mip * 0.34;
          #ifndef FLAT_SHADED
          vec3 facet = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
          diffuseColor.a *= mix(1.0, smoothstep(0.08, 0.42, abs(dot(facet, normalize(vViewPosition)))), vLeaf);
          #endif
          // the chase camera may sit inside a crown: leaves right in front of the lens fade out
          diffuseColor.a *= mix(1.0, smoothstep(1.1, 2.2, length(vViewPosition)), vLeaf);
        #endif
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.66, 0.62), vLeaf);   // crowns in photos are far darker than the street
        ${BARK_ALBEDO}
        #include <alphatest_fragment>`)
      // leaves are lit with the crown's rounded normal on both faces
      // (no vNormal under FLAT_SHADED: three r188 forces it for geometry without normals, e.g. an empty BatchedMesh)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\n#ifndef FLAT_SHADED\nnormal = normalize(vNormal);\n#endif\n${BARK_NORMAL}`)
      .replace('#include <lights_fragment_end>', TRANSMISSION);
  };
  mat.customProgramCacheKey = () => 'ca-monte-leaf-3';
  return mat;
}

/** The shadows of the same models: their crowns are raised too. Settings as core/warm.js gives them (depthFor). */
export function makeLeafDepth(leaf) {
  const mat = new THREE.MeshDepthMaterial({ map: leaf.map, alphaTest: 0.5, side: THREE.DoubleSide });
  mat.name = 'shadow:trees';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float rise;\n' + RAISED)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat rose = 0.0;\n#ifdef USE_BATCHING\n${ROSE}\n#endif`);
  };
  mat.customProgramCacheKey = () => 'ca-monte-leaf-depth';
  return mat;
}

const VIEWS = [0, 30, 60, 88]; // baked elevations (degrees)
const FRAME = 1.45;            // ortho frame side, unit-tree space
const GRID = 7;                // 7 × 7 tiles for 12 species × 4 views (first variant of each)

// A tree of the still mesh round the map (horizon/belt.js): its middle and its size from one of its four corners. aTree = radius (0.1 m), height (0.25 m), kind, corner + 4 x mirrored
export const STILL_TREE = (reach) => `
        float cornerId = mod(aTree.w, 4.0);
        vec2 corner = vec2(cornerId > 0.5 && cornerId < 2.5 ? 0.5 : -0.5, cornerId > 1.5 ? 0.5 : -0.5);
        vec4 tree = vec4(aTree.x * 0.2, aTree.y * 0.25, aTree.z, step(3.5, aTree.w));
        vec3 foot = position - vec3(corner.x * 2.0 * tree.x * ${reach.toFixed(2)}, (corner.y + 0.5) * tree.y, (cornerId == 1.0 || cornerId == 3.0 ? 1.0 : -1.0) * tree.x * ${reach.toFixed(2)});`;
const STILL = ({ tint, reach }) => ({
  head: 'attribute vec4 aTint;',
  colour: `vColor = vec4(aTint.rgb * ${tint.toFixed(1)}, 1.0);`,
  tree: `${STILL_TREE(reach)}
        corner *= 0.78;   // the picture has a wide empty margin: 40 % fewer pixels to shade, none of the crown
`,
});
const INSTANCED = { head: '', colour: '#include <color_vertex>', tree: 'vec2 corner = position.xy; vec4 tree = aTree; vec3 foot = instanceMatrix[3].xyz;' };

/** Far trees: one camera-facing quad per tree, relit from a baked albedo + normal atlas. `still`: { tint, reach }, four corners per tree in a plain mesh. */
export function makeImpostorMaterial(uniforms, { still = null } = {}) {
  const from = still ? STILL(still) : INSTANCED;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, alphaTest: 0.4, alphaToCoverage: true, vertexColors: !!still });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uAlbedo: uniforms.uAlbedo, uNormals: uniforms.uNormals, uBaked: uniforms.uBaked, uLowest: uniforms.uLowest });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aTree;\n' + from.head + '\nuniform float uLowest[' + SPECIES_COUNT + '];\nvarying vec2 vTile;\nvarying vec2 vQuad;\nvarying vec2 vRaise;\nvarying float vFlip;')
      .replace('#include <color_vertex>', from.colour)
      .replace('#include <project_vertex>', `
        ${from.tree}
        vec3 centre = foot + vec3(0.0, tree.y * 0.5, 0.0);
        vec3 toCam = normalize(cameraPosition - centre);
        float elev = asin(clamp(toCam.y, 0.0, 1.0));
        float view = clamp(floor(elev / radians(30.0) + 0.5), 0.0, 3.0);
        vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
        vec3 up = cross(toCam, right);
        float halfW = 0.5 * tree.x * ${FRAME};
        float halfH = 0.5 * length(vec2(tree.y * cos(elev), tree.x * sin(elev))) * ${FRAME};
        vec3 wp = centre + right * corner.x * halfW * 2.0 + up * corner.y * halfH * 2.0;
        // tree.w = mirrored (1) + height of the lowest leaf: the crown is raised like its model (format.js raised), side views only
        float kind = tree.z, low = uLowest[int(kind)], base = fract(tree.w);
        vRaise = view < 1.5 && base > 0.002 ? vec2(low, base) : vec2(low);
        float tile = kind * 4.0 + view;
        vTile = vec2(mod(tile, ${GRID}.0), floor(tile / ${GRID}.0));
        vFlip = floor(tree.w);
        vQuad = corner + 0.5;
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        gl_Position = projectionMatrix * mvPosition;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D uAlbedo, uNormals;
        uniform float uBaked;
        varying vec2 vTile;
        varying vec2 vQuad;
        varying vec2 vRaise;
        varying float vFlip;
        ${still ? 'float' : 'const float'} vLeaf = 1.0;`)
      .replace('#include <map_fragment>', `
        vec2 q = vec2(vFlip > 0.5 ? 1.0 - vQuad.x : vQuad.x, vQuad.y);
        float up = (q.y - 0.5) * ${FRAME} + 0.5;
        if (up > 0.0 && up < 1.0) up = up > vRaise.y ? 1.0 - (1.0 - up) * (1.0 - vRaise.x) / (1.0 - vRaise.y) : up * vRaise.x / vRaise.y;
        q.y = (up - 0.5) / ${FRAME} + 0.5;
        vec2 auv = (vTile + clamp(q, 0.01, 0.99)) / ${GRID}.0;
        vec3 baked = vec3(0.0, 0.0, 1.0);
        if (uBaked > 0.5) {
          vec4 tx = texture2D(uAlbedo, auv);
          diffuseColor *= vec4(tx.rgb * vec3(0.62, 0.66, 0.62), tx.a);
          baked = texture2D(uNormals, auv).xyz * 2.0 - 1.0;${still ? '\n          vLeaf = smoothstep(0.96, 1.08, tx.g / max(tx.r, 0.01));   // seen from closer by than the others: light shines through what is green, not through wood' : ''}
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
      // the models shade themselves and each other, a flat picture cannot: matched to them at the 220 m switch
      .replace('#include <lights_fragment_end>', `reflectedLight.directDiffuse *= 0.65;\n${TRANSMISSION}`);
  };
  mat.customProgramCacheKey = () => (still ? 'ca-monte-impostor-still-5' : 'ca-monte-impostor-4');
  return mat;
}

const BAKE_VERT = /* glsl */`
attribute vec3 color;
attribute float leaf;
varying vec2 vUv; varying float vAo; varying vec3 vN; varying float vKind;
void main() {
  vUv = uv; vAo = color.r; vKind = leaf; vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const BAKE_FRAG = /* glsl */`
uniform sampler2D map; uniform float uNormalPass;
varying vec2 vUv; varying float vAo; varying vec3 vN; varying float vKind;
${BARK_MEAN}
void main() {
  vec4 t = texture2D(map, vUv);
  if (t.a < 0.4) discard;
  if (vKind < 0.0) t.rgb = min(BARK_MEAN[int(-vKind)], vec3(1.0));
  gl_FragColor = uNormalPass > 0.5 ? vec4(normalize(vN) * 0.5 + 0.5, 1.0) : vec4(t.rgb * vAo, 1.0);
}`;

/**
 * Render every species from the four elevations → { albedo, normals } render targets. One species per call of the
 * returned function (one frame each: all of them at once is a 100 ms freeze); it returns the targets when done.
 */
export function bakeImpostors(renderer, models, map, { tileSize = 224, warm = null } = {}) {
  const size = GRID * tileSize;
  const make = (colorSpace) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter });
    rt.texture.colorSpace = colorSpace;
    rt.texture.anisotropy = 4;
    return rt;
  };
  const albedo = make(THREE.SRGBColorSpace), normals = make(THREE.NoColorSpace);
  const material = new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uNormalPass: { value: 0 } }, vertexShader: BAKE_VERT, fragmentShader: BAKE_FRAG, side: THREE.DoubleSide,
  });
  material.name = 'trees:bake';
  const scene = new THREE.Scene(), mesh = new THREE.Mesh(models[0], material);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const h = FRAME / 2, camera = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 10);
  const passes = [[albedo, 0, new THREE.Color(0.06, 0.09, 0.03)], [normals, 1, new THREE.Color(0.5, 0.5, 1)]];
  const linked = passes.map(([rt]) => warm?.precompile([mesh], { target: rt, where: scene }));
  let type = 0;
  return () => {
    if (linked.some((l) => l && !l.ready)) return null;
    const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
    renderer.autoClear = false;
    const last = type === SPECIES_COUNT - 1;
    for (const [rt, pass, clear] of passes) {
      material.uniforms.uNormalPass.value = pass;
      material.uniformsNeedUpdate = true;
      renderer.setClearColor(clear, 0);
      if (type === 0) {
        rt.scissorTest = false;
        rt.viewport.set(0, 0, size, size);
        renderer.setRenderTarget(rt);
        renderer.clear();
      }
      mesh.geometry = models[type * VARIANTS];
      VIEWS.forEach((deg, view) => {
        const tile = type * 4 + view, e = (deg * Math.PI) / 180;
        camera.position.set(0, 0.5 + Math.sin(e) * 4, Math.cos(e) * 4);
        camera.up.set(0, Math.cos(e), -Math.sin(e));
        camera.lookAt(0, 0.5, 0);
        rt.viewport.set((tile % GRID) * tileSize, Math.floor(tile / GRID) * tileSize, tileSize, tileSize);
        rt.scissor.copy(rt.viewport);
        rt.scissorTest = true;
        rt.texture.generateMipmaps = last && view === VIEWS.length - 1; // once, after the last tile
        renderer.setRenderTarget(rt);
        renderer.clearDepth();
        renderer.render(scene, camera);
      });
    }
    renderer.setRenderTarget(prev.target);
    renderer.setClearColor(prev.color, prev.alpha);
    renderer.autoClear = prev.auto;
    if (++type < SPECIES_COUNT) return null;
    material.dispose();
    return { albedo, normals };
  };
}
