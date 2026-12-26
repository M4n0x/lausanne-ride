// The stone arch of the Avenue d'Ouchy under the railway beside the station (w19). Two draw calls near it, none otherwise. Shapes: plan.js, mesh.js. Owner: underpass.
import { at } from './plan.js';
import { buildArch } from './mesh.js';

const REACH = 420; // m

// blocks and joints from metres along and up, no picture to load (kinds: mesh.js)
const SURFACE = /* glsl */`
  float uN(vec2 p) { vec3 q = fract(vec3(floor(p).xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float uV(vec2 p) { vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(uN(p), uN(p + vec2(1, 0)), f.x), mix(uN(p + vec2(0, 1)), uN(p + vec2(1, 1)), f.x), f.y); }
  float uJoint(vec2 p, vec2 size, float w) {
    vec2 q = p / size, a = abs(fract(q) - 0.5), f = fwidth(q) + 1e-5, e = smoothstep(0.5 - w / size - f, 0.5 - w / size + f * 0.2, a);
    return max(e.x, e.y) * clamp(1.2 - 1.6 * max(f.x, f.y), 0.0, 1.0);
  }
  vec3 uStone(vec2 p, vec2 size, float w, float spread, vec3 c) {
    float r = floor(p.y / size.y); vec2 q = p + vec2((0.3 + 0.4 * uN(vec2(r, 5.0))) * mod(r, 2.0) * size.x, 0.0);
    vec2 cell = floor(q / size); float k = uN(cell + 11.0), far = clamp(1.3 - 1.4 * max(fwidth(q.x) / size.x, fwidth(q.y) / size.y), 0.0, 1.0);
    c *= mix(1.0, 1.0 - spread + 2.0 * spread * k, far); c = mix(c, c * vec3(1.1, 1.0, 0.86), uN(cell + 41.0) * 0.7 * far);
    return c * (0.86 + 0.28 * uV(p * 9.0)) * (1.0 - 0.45 * uJoint(q, size, w));
  }
  vec3 uSurface(vec3 c) {
    int k = int(vMat.x + 0.5); vec2 p = vMat.yz; float g = 0.84 + 0.32 * uV(p * 0.55 + 3.0);
    float drip = smoothstep(0.52, 0.86, 0.6 * uV(vec2(p.x * 1.7, p.y * 0.18)) + 0.4 * uV(vec2(p.x * 6.0, p.y * 0.35)));
    if (k == 0) c *= g * (0.92 + 0.16 * uV(p * 6.0)) * (1.0 - 0.3 * uJoint(p, vec2(2.6, 40.0), 0.008)) * (1.0 - 0.35 * drip);
    else if (k == 1) c = uStone(p, vec2(0.46, 0.27), 0.018, 0.42, c) * g * (1.0 - 0.3 * drip);
    else if (k == 2) c = mix(uStone(p, vec2(0.86, 0.36), 0.012, 0.2, c) * g, vec3(0.21, 0.125, 0.065), drip * 0.5);
    else if (k == 3) {   // small blocks in courses, a pale band two blocks wide along the crown, soot
      float band = step(abs(p.x + 0.35), 0.62); c = uStone(p.yx, vec2(0.52, 0.31), 0.02, 0.3, c) * g; c = mix(c, vec3(0.44, 0.42, 0.37) * (0.8 + 0.3 * uN(floor(vec2(p.y / 0.62, p.x / 0.62)))), band * 0.75);
      c *= 1.0 - 0.4 * smoothstep(0.45, 0.8, uV(p * vec2(0.3, 0.22) + 9.0));
    }
    else if (k == 6) c *= 0.7 + 0.6 * uN(p * 16.0) * clamp(1.0 - 12.0 * fwidth(p.x), 0.0, 1.0) + 0.3 * (1.0 - clamp(1.0 - 12.0 * fwidth(p.x), 0.0, 1.0));
    else if (k == 7) {   // a mural: rings and bands of colour
      vec2 q = vec2(mod(p.x, 1.2) - 0.6, p.y - 0.8); float r = length(q), b = floor(r * 7.0), h = uN(vec2(b, floor(p.x / 1.2)));
      c = 0.5 * (0.5 + 0.5 * cos(6.2832 * (h + vec3(0.0, 0.33, 0.6)))) * (r < 0.75 ? 1.0 : 0.55); c = mix(c, vec3(0.03), smoothstep(0.44, 0.5, abs(fract(r * 7.0) - 0.5)));
    }
    return c;
  }`;

const patched = (mat, clear) => {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMat;${SURFACE}`).replace('#include <color_fragment>', `#include <color_fragment>\n${clear
      ? 'if (vMat.x > 8.5) { vec2 q = abs(fract(vMat.yz / 0.06) - 0.5), f = fwidth(vMat.yz / 0.06); vec2 e = smoothstep(0.46 - f, vec2(0.46), q); diffuseColor.a = mix(max(e.x, e.y), 0.2, clamp(max(f.x, f.y) * 1.6, 0.0, 1.0)); } else diffuseColor.a = 0.22;'
      : 'diffuseColor.rgb = uSurface(diffuseColor.rgb);'}`);
    if (!clear) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vMat.x > 4.5 && vMat.x < 5.5) totalEmissiveRadiance = vec3(2.6, 1.9, 1.1);');
  };
  mat.customProgramCacheKey = () => `underpass-${clear ? 'clear' : 'solid'}-1`;
  return mat;
};

/** The two materials (surfaces by kind: mesh.js), for other models of the same make too (src/world/simplon): the same shader programs. */
export const archMaterials = (THREE) => ({
  solid: patched(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), false),
  clear: patched(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }), true),
});

export default {
  name: 'underpass',
  async load(ctx) {
    const { THREE, scene, camera } = ctx, root = new THREE.Group(), { solid, clear } = buildArch(), [cx, cz] = at(28, 20);
    root.name = 'layer:underpass';
    const mat = archMaterials(THREE);
    const mesh = (kit, material, name) => {
      const g = new THREE.BufferGeometry();
      for (const [n, a] of [['position', kit.pos], ['normal', kit.nrm], ['color', kit.col], ['aMat', kit.mat]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
      g.setIndex(kit.idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.name = `underpass:${name}`; m.matrixAutoUpdate = false; m.receiveShadow = true;
      root.add(m);
      return m;
    };
    mesh(solid, mat.solid, 'solid').castShadow = true;
    mesh(clear, mat.clear, 'clear');
    scene.add(root);
    return {
      object3D: root,
      update() { root.visible = Math.hypot(camera.position.x - cx, camera.position.z - cz) < REACH; },
      dispose() { scene.remove(root); for (const m of root.children) { m.geometry.dispose(); m.material.dispose(); } },
    };
  },
};
