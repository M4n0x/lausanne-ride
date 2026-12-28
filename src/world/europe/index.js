// The Place de l'Europe since the tram began to run in December 2026 (w19): the Passerelle Lucy-Dutoit, the tram's terminus, the square.
// Three materials, one mesh each: vertex colour, atlas, clear glass. Near model within NEAR m, a plain one beyond. Owner: europe.
import { buildPasserelle } from './passerelle.js';
import { buildTerminus } from './terminus.js';
import { buildSquare } from './square.js';
import { MATS } from './kit.js';
import { paintEurope } from './atlas.js';
import { ROAD_PULL, ROAD_OFFSET } from '../metro/material.js';
import { SHADOW_NEAR_LAYER, SHADOW_PROXY_LAYER } from '../sky/math.js';

const NEAR = 170, FAR = 900, BOX = { x0: -310, x1: -225, z0: -782, z1: -684 };
const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

/** The models of the square, one after the other: [{ near, far }] */
export const MODELS = [buildPasserelle, buildTerminus, buildSquare];

export default {
  name: 'europe',
  async load(ctx) {
    const { THREE, scene, heightfield: hf } = ctx, ground = (x, z) => hf.getHeight(x, z), built = [];
    for (const make of MODELS) { built.push(make(ground, hf)); await nextFrame(); }
    const map = new THREE.CanvasTexture(paintEurope()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = Math.min(8, ctx.renderer?.capabilities?.getMaxAnisotropy?.() || 4);
    const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...o });
    const mats = {
      solid: std({ roughness: 0.62, metalness: 0.08 }), paint: std({ map, roughness: 0.94, alphaTest: 0.45 }),
      glass: std({ roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.15, depthWrite: false }),
    };
    // the streets and the slab of the rails are pulled toward the camera: so is what is painted and laid on them, a little further
    Object.assign(mats.paint, { polygonOffset: true, polygonOffsetFactor: ROAD_OFFSET - 1, polygonOffsetUnits: ROAD_OFFSET - 1 });
    mats.paint.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  gl_Position = projectionMatrix * vec4(mvPosition.xyz * ${(1 - 1.15 * ROAD_PULL).toFixed(5)}, 1.0);`); };
    mats.paint.customProgramCacheKey = () => 'europe-paint';
    const root = new THREE.Group(); root.name = 'layer:europe';
    const meshes = (key) => MATS.flatMap((name) => {
      const parts = built.map((b) => b[key].parts[name]).filter((p) => p.pos.length); if (!parts.length) return [];
      const g = new THREE.BufferGeometry(); for (const [a, k, n] of [['position', 'pos', 3], ['normal', 'nrm', 3], ['color', 'col', 3], ['uv', 'uv', 2]]) g.setAttribute(a, new THREE.Float32BufferAttribute(parts.flatMap((p) => p[k]), n));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mats[name]); m.name = `europe:${key}:${name}`; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = name !== 'glass' && !!ctx.quality?.shadows; root.add(m); return [m];
    });
    const near = meshes('near'), far = meshes('far');
    for (const m of near) m.layers.set(SHADOW_NEAR_LAYER);
    // the far map of the sun gets the plain model while the full one is shown
    const proxies = far.filter((m) => m.castShadow).map((m) => { const p = new THREE.Mesh(m.geometry, m.material); p.layers.set(SHADOW_PROXY_LAYER); p.castShadow = true; p.matrixAutoUpdate = false; root.add(p); return p; });
    scene.add(root);
    const off = ctx.events?.on?.('quality', (q) => { for (const m of [...near, ...far, ...proxies]) m.castShadow = !!q.shadows && m.material !== mats.glass; });
    const cam = new THREE.Vector3(), count = (L) => L.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0);
    let isNear = null;
    return {
      object3D: root,
      stats: { trianglesNear: count(near), trianglesFar: count(far) },
      update() {
        ctx.camera.getWorldPosition(cam);
        const d = Math.hypot(Math.max(BOX.x0 - cam.x, 0, cam.x - BOX.x1), Math.max(BOX.z0 - cam.z, 0, cam.z - BOX.z1), Math.max(0, cam.y - 500));
        root.visible = d < FAR;
        const want = d < NEAR + (isNear ? 12 : 0); if (want === isNear) return;
        isNear = want; for (const m of [...near, ...proxies]) m.visible = isNear; for (const m of far) m.visible = !isNear;
      },
      dispose() { if (typeof off === 'function') off(); scene.remove(root); for (const m of [...near, ...far]) m.geometry.dispose(); for (const m of Object.values(mats)) m.dispose(); map.dispose(); },
    };
  },
};
