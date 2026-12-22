// Heroes layer — hand-built hero models for Lausanne's star landmarks, placed on top of the generic layers.
// Owner: heroes agent. Data: public/data/heroes/heroes.json (pipeline/heroes/build.mjs).
//   - Escaliers du Marché: stone treads on the runtime ground profile (profile.js), timber roof, lanterns
//   - Cathédrale: lancet windows, south rose, Portail peint, buttresses hugging the LOD2 walls
//   - Place de la Palud: Fontaine de la Justice
// One shared material (vertex colour + warm "glow" emissive), one mesh per hero → 3 draw calls (+ shadows).
// Escaliers and fountain are drawn within CULL_DIST of the camera; the cathedral details always (flyover).
import { buildEscaliers, buildCathedral, buildFountain } from './builders.js';
import { HEROES_FILE } from './colliders.js';
import { CULL_DIST } from './layout.js';

const GLOW = [1.0, 0.62, 0.3]; // warm lantern light (linear)

function createMaterial(THREE) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true, side: THREE.DoubleSide });
  mat.name = 'heroes';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
// lanterns (glow >= 1) shine in their own colour; small glow = warm bounce light tinted by the albedo
vec3 hGlow = vec3(${GLOW.map((v) => v.toFixed(3)).join(', ')});
totalEmissiveRadiance += vGlow >= 0.999 ? hGlow * vGlow : diffuseColor.rgb * hGlow * vGlow * 3.0;`);
  };
  mat.customProgramCacheKey = () => 'heroes-v1';
  return mat;
}

function toMesh(THREE, B, mat, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(B.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(B.col, 3));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(B.glow, 1));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat);
  m.name = name;
  m.matrixAutoUpdate = false;
  m.updateMatrix();
  return m;
}

/**
 * (x, z) → roof underside (m) or null. Samples [x, z, y] every 0.25 m along the covered stair lines; a point is
 * under the roof within `half` m of a sample (lowest wins). Bbox reject, then a 2 m hash: a handful of checks.
 */
export function makeCeiling(samples, half) {
  const CELL = 2, grid = new Map();
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const s of samples) {
    x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); z0 = Math.min(z0, s[1]); z1 = Math.max(z1, s[1]);
    const k = `${Math.floor(s[0] / CELL)},${Math.floor(s[1] / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(s);
  }
  x0 -= half; z0 -= half; x1 += half; z1 += half;
  const h2 = half * half;
  return (x, z) => {
    if (x < x0 || x > x1 || z < z0 || z > z1) return null;
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
    let y = null;
    for (let i = cx - 1; i <= cx + 1; i++) for (let j = cz - 1; j <= cz + 1; j++) {
      const list = grid.get(`${i},${j}`);
      if (list) for (const s of list) {
        if ((s[0] - x) ** 2 + (s[1] - z) ** 2 <= h2 && (y === null || s[2] < y)) y = s[2];
      }
    }
    return y;
  };
}

export default {
  name: 'heroes',
  async load(ctx) {
    const { THREE, scene, assets, heightfield: hf } = ctx;
    const data = await assets.loadJSON(HEROES_FILE);
    const root = new THREE.Group();
    root.name = 'layer:heroes';
    const mat = createMaterial(THREE);
    const shadows = () => !!ctx.quality?.shadows;
    const meshes = [];
    const stats = { triangles: 0 };

    const esc = buildEscaliers(data.escaliers.pieces, hf, data.escaliers.clear);
    const escMesh = toMesh(THREE, esc.builder, mat, 'heroes:escaliers');
    escMesh.userData.cull = CULL_DIST;
    meshes.push(escMesh);
    stats.escaliers = { triangles: esc.builder.triangles, pieces: esc.info };

    const cath = buildCathedral(data.cathedral.features);
    const cathMesh = toMesh(THREE, cath.builder, mat, 'heroes:cathedral');
    meshes.push(cathMesh);
    stats.cathedral = { triangles: cath.builder.triangles, ...cath.counts };

    for (const f of data.fountains) {
      const fo = buildFountain(f, hf);
      const m = toMesh(THREE, fo.builder, mat, `heroes:fountain-${f.id}`);
      m.userData.cull = CULL_DIST;
      meshes.push(m);
      stats[`fountain-${f.id}`] = { triangles: fo.builder.triangles };
    }

    // camera ceiling (ARCHITECTURE §5.6): underside of the Escaliers roof (eave beams, the lowest timber)
    const ceiling = makeCeiling(esc.ceiling, esc.ceilingHalf);
    (ctx.cameraCeilings ??= []).push(ceiling);

    for (const m of meshes) {
      m.castShadow = shadows();
      m.receiveShadow = true;
      stats.triangles += m.geometry.attributes.position.count / 3;
      root.add(m);
    }
    scene.add(root);
    ctx.heroes = stats;

    const offQuality = ctx.events?.on?.('quality', (q) => { for (const m of meshes) m.castShadow = !!q.shadows; });
    const cam = new THREE.Vector3();
    return {
      stats,
      update() {
        ctx.camera.getWorldPosition(cam);
        for (const m of meshes) {
          const d = m.userData.cull;
          if (!d) continue;
          const s = m.geometry.boundingSphere;
          m.visible = cam.distanceTo(s.center) < d + s.radius;
        }
      },
      dispose() {
        const k = ctx.cameraCeilings?.indexOf(ceiling) ?? -1;
        if (k >= 0) ctx.cameraCeilings.splice(k, 1);
        if (typeof offQuality === 'function') offQuality();
        scene.remove(root);
        for (const m of meshes) m.geometry.dispose();
        mat.dispose();
      },
    };
  },
};
