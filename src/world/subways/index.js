// Subways for people on foot one can ride and push the bicycle through (w19). Data: pipeline/subways/. Shapes: layout.js, mesh.js. Owner: subways.
// Two draw calls for each one near the camera (a third for the pictures under the station), none otherwise, and nothing in the shadow pass.
import { parseSubways, SUBWAYS_FILE } from './layout.js';
import { buildSubway } from './mesh.js';
import { stationAtlas } from './station.js';

const REACH = 90; // m from the camera to the outline of a subway

// tiles 0.2 x 0.1 m, boards of concrete, asphalt, lamps: drawn from metres along and up, no picture to load
const SURFACE = /* glsl */`
  float sN(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
  float sV(vec2 p) { vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(sN(p), sN(p + vec2(1, 0)), f.x), mix(sN(p + vec2(0, 1)), sN(p + vec2(1, 1)), f.x), f.y); }
  float joint(vec2 p, vec2 size, float w) {
    vec2 q = p / size, a = abs(fract(q) - 0.5), f = fwidth(q) + 1e-5, e = smoothstep(0.5 - w / size - f, 0.5 - w / size + f * 0.2, a);
    return max(e.x, e.y) * clamp(1.2 - 2.0 * max(f.x, f.y), 0.0, 1.0);
  }
  vec3 surface(vec3 c) {
    int k = int(vMat.x + 0.5); vec2 p = vMat.yz; float g = 0.9 + 0.2 * sV(p * 0.9);
    if (k == 0) { float r = floor(p.y / 0.1); vec2 q = p + vec2(mod(r, 2.0) * 0.1, 0.0); c *= g * (0.95 + 0.1 * sN(q / vec2(0.2, 0.1))) * (1.0 - 0.35 * joint(q, vec2(0.2, 0.1), 0.003)); }
    else if (k == 1) c *= g * (0.94 + 0.12 * sV(p * 7.0)) * (1.0 - 0.25 * joint(p, vec2(2.4, 1.2), 0.004));
    else if (k == 2) c *= g * (0.86 + 0.28 * sV(p * 60.0) * clamp(1.0 - 30.0 * fwidth(p.x), 0.0, 1.0));
    else if (k == 5) c *= g * (1.0 - 0.6 * joint(p, vec2(0.5, 100.0), 0.006));
    else if (k == 6) c *= g * (0.95 + 0.1 * sN(p / vec2(0.1, 0.15))) * (1.0 - 0.35 * joint(p, vec2(0.1, 0.15), 0.003));
    else if (k == 7) c *= g * mix(1.0, 0.62 + 0.76 * sV(p * 55.0), clamp(1.6 - 60.0 * max(fwidth(p.x), fwidth(p.y)), 0.0, 1.0)) * (0.9 + 0.2 * sN(p / vec2(1.2, 0.7))) * (1.0 - 0.4 * joint(p, vec2(1.2, 0.7), 0.003));
    else if (k == 8) c *= 1.0 - 0.4 * joint(p, vec2(0.13, 100.0), 0.009);
    else if (k == 9) c *= g * (1.0 - 0.5 * joint(p, vec2(0.9, 100.0), 0.004));
    return c;
  }`;

function patched(mat, basic) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; varying vec3 vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vMat;${SURFACE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb = surface(diffuseColor.rgb);${basic ? '\n  if (vMat.x > 2.5 && vMat.x < 3.5) diffuseColor.rgb = vec3(1.5, 1.45, 1.3);' : ''}`);
  };
  mat.customProgramCacheKey = () => `subways-2-${basic ? 'in' : 'out'}`;
  return mat;
}

export default {
  name: 'subways',
  async load(ctx) {
    const { THREE, scene, camera } = ctx, root = new THREE.Group();
    root.name = 'layer:subways';
    const list = parseSubways(await ctx.assets.loadJSON(SUBWAYS_FILE).catch(() => null));
    const inside = patched(new THREE.MeshBasicMaterial({ vertexColors: true }), true), outside = patched(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), false);
    const all = list.map((s) => ({ s, group: null })), shown = new THREE.MeshBasicMaterial({ vertexColors: true });
    // the pictures are drawn when the first passage that has some comes near
    const drawn = () => { if (shown.map) return; const t = shown.map = new THREE.CanvasTexture(stationAtlas()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; };
    const make = (e) => {
      const g = buildSubway(e.s, ctx.heightfield); e.group = new THREE.Group(); e.group.name = `subway:${e.s.id}`;
      for (const [kit, mat, name] of [[g.inside, inside, 'inside'], [g.outside, outside, 'outside'], [g.pictures, shown, 'pictures']]) {
        if (!kit.idx.length) continue; if (name === 'pictures') drawn();
        const b = new THREE.BufferGeometry();
        for (const [n, a] of [['position', kit.pos], ['normal', kit.nrm], ['color', kit.col], ['aMat', kit.mat]]) b.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
        if (name === 'pictures') b.setAttribute('uv', new THREE.Float32BufferAttribute(kit.mat.filter((_, i) => i % 3), 2));
        b.setIndex(kit.idx); b.computeBoundingSphere();
        const m = new THREE.Mesh(b, mat); m.name = `subway:${e.s.id}:${name}`; m.matrixAutoUpdate = false; m.receiveShadow = name === 'outside';
        e.group.add(m);
      }
      root.add(e.group);
    };
    scene.add(root);
    return {
      object3D: root,
      update() {
        const { x, z } = camera.position;
        for (const e of all) {
          const [x0, z0, x1, z1] = e.s.box, on = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)) < REACH;
          if (on && !e.group) make(e);
          if (e.group) e.group.visible = on;
        }
      },
      dispose() { scene.remove(root); root.traverse((m) => m.geometry?.dispose()); inside.dispose(); outside.dispose(); shown.map?.dispose(); shown.dispose(); },
    };
  },
};
