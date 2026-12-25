// The Place de la Riponne since summer 2025 (w19, report 68): deck with stage, raised part, water channel, paling, lamps. Plan: plan.js, geometry: mesh.js,
// solid parts: colliders.js; the ground painting and the island: pipeline/cover/riponne.json. Owner: riponne.
// One draw call near by, none past REACH, nothing in the shadow pass. Built when the camera first comes near.
import { CENTRE } from './plan.js';
import { buildRiponne } from './mesh.js';

const REACH = 320;
const SURFACE = /* glsl */`
  float ripN(float x) { return fract(sin(x * 91.7 + 3.1) * 43758.5453); }
  // boards w wide, running along p.y: a dark joint, every board its own tone, streaks of grain
  vec3 ripBoards(vec3 c, vec2 p, float w) {
    float id = floor(p.x / w), e = abs(fract(p.x / w) - 0.5) * w, f = fwidth(p.x) + 1e-5, k = clamp(1.5 - 3.0 * f / w, 0.0, 1.0);
    float joint = smoothstep(0.5 * w - 0.005 - f, 0.5 * w - 0.003 + 0.3 * f, e);
    c *= mix(1.0, 0.8 + 0.4 * ripN(id), k); c *= 1.0 + 0.1 * k * sin(p.x * 260.0 + 2.0 * sin(p.y * 1.7 + id));
    return c * (1.0 - 0.75 * joint * mix(0.35, 1.0, k));
  }
  vec3 ripSurface(vec3 c) {
    int k = int(vRip.x + 0.5); vec2 p = vRip.yz;
    if (k == 1) return ripBoards(c, p, 0.14);
    if (k == 2) { // the stage: four fields of boards that meet on the diagonals, a ring of short boards round them
      float r = length(p), a = atan(p.y, p.x);
      if (r > 3.16) return ripBoards(c * (1.0 - 0.6 * smoothstep(3.185, 3.165, r)), vec2(a * 3.3, r), 0.144);
      return abs(p.x) > abs(p.y) ? ripBoards(c, p.xy, 0.14) : ripBoards(c * 0.94, p.yx, 0.14);
    }
    return c;
  }`;

export default {
  name: 'riponne',
  async load(ctx) {
    const { THREE, scene, camera, heightfield: hf } = ctx, root = new THREE.Group(); let mesh = null;
    root.name = 'layer:riponne';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vRip;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRip = aMat;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRip;${SURFACE}`).replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = ripSurface(diffuseColor.rgb);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (vRip.x > 2.5) roughnessFactor = 0.38;');
    };
    mat.customProgramCacheKey = () => 'riponne-1';
    const build = () => {
      const kit = buildRiponne((x, z) => hf.getHeight(x, z)), g = new THREE.BufferGeometry();
      for (const [n, a] of [['position', kit.pos], ['normal', kit.nrm], ['color', kit.col], ['aMat', kit.mat]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
      g.setIndex(kit.idx); g.computeBoundingSphere();
      mesh = new THREE.Mesh(g, mat); mesh.name = 'riponne:deck'; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; root.add(mesh);
    };
    scene.add(root);
    return {
      object3D: root,
      update() { root.visible = Math.hypot(camera.position.x - CENTRE[0], camera.position.z - CENTRE[1]) < REACH; if (root.visible && !mesh) build(); },
      dispose() { scene.remove(root); mesh?.geometry.dispose(); mat.dispose(); },
    };
  },
};
