// The gravel works of the Sagrave at the Quai des Chalands and the boats on land round the port (w19, reports 109, 110). Plan: plan.js, heaps: heaps.js (measured by
// pipeline/sagrave/heaps.py), geometry: mesh.js, what stops the rider: colliders.js. Owner: sagrave.
// Three materials like those of the shore: no shader of its own. From afar only what is large; fences, wheels and boats near by. Built when the camera first comes near.
import { pbrMaps } from '../../core/pbr.js';
import { castUpTo } from '../sky/casters.js';
import { CENTRE, BINS, at } from './plan.js';
import { MATS, buildSagrave } from './mesh.js';

const REACH = { whole: 2400, fine: 260, boats: 420 }, CAST = 260;
const PBR = { concrete: { set: 'road-concrete', tile: 2.7, mean: [0.266, 0.238, 0.162] }, gravel: { set: 'ground-gravel', tile: 1.9, mean: [0.466, 0.379, 0.265] } };

/** The blocks of the survey (parsed footprints) that stand where the bins are: a house with windows and doors before. */
export function binHouses(footprints) {
  const [x, z] = at((BINS.u0 + BINS.u1) / 2, (BINS.v0 + BINS.v1) / 2), out = [];
  for (const { id, ring: r } of footprints) {
    let c = false; const n = r.length / 2;
    for (let i = 0, j = n - 1; i < n; j = i++) if (r[2 * i + 1] > z !== r[2 * j + 1] > z && x < ((r[2 * j] - r[2 * i]) * (z - r[2 * i + 1])) / (r[2 * j + 1] - r[2 * i + 1]) + r[2 * i]) c = !c;
    if (c) out.push(id);
  }
  return out;
}

export default {
  name: 'sagrave',
  async load(ctx) {
    const { THREE, scene, camera, heightfield: hf, assets } = ctx, root = new THREE.Group(), items = [], mats = {};
    root.name = 'layer:sagrave';
    const { FOOTPRINTS_FILE, parseFootprints } = await import('../buildings/colliders.js');
    const ids = binHouses(parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE)));
    ctx.hiddenBuildings ??= new Set(); for (const id of ids) ctx.hiddenBuildings.add(id);
    ctx.events?.emit?.('buildings:hidden', { ids });
    for (const name of MATS) {
      const m = mats[name] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: name === 'paint' ? 0.55 : 0.92, metalness: 0 }), p = PBR[name];
      m.name = `sagrave:${name}`;
      if (p) pbrMaps(ctx, m, p.set, { repeat: [1 / p.tile, 1 / p.tile], slots: ['map', 'normalMap'], apply: () => m.color.setRGB(1 / p.mean[0], 1 / p.mean[1], 1 / p.mean[2]) });
    }
    let built = false;
    const build = () => {
      built = true;
      for (const [part, kit] of Object.entries(buildSagrave((x, z) => hf.getHeight(x, z)))) for (const mat of MATS) {
        const p = kit.parts[mat]; if (!p.pos.length) continue;
        const g = new THREE.BufferGeometry();
        for (const [n, a, s] of [['position', p.pos, 3], ['normal', p.nrm, 3], ['color', p.col, 3], ['uv', p.uv, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, mats[mat]);
        mesh.name = `sagrave:${part}:${mat}`; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; root.add(mesh);
        if (part !== 'whole') castUpTo(ctx, mesh, 1);
        items.push({ mesh, reach: REACH[part] });
      }
    };
    scene.add(root);
    return {
      object3D: root,
      update() {
        const c = camera.position; root.visible = Math.hypot(c.x - CENTRE[0], c.z - CENTRE[1]) < REACH.whole;
        if (!root.visible) return;
        if (!built) build();
        for (const { mesh, reach } of items) { const s = mesh.geometry.boundingSphere, d = c.distanceTo(s.center) - s.radius; mesh.visible = d < reach; mesh.castShadow = !!ctx.quality?.shadows && d < CAST; }
      },
      dispose() { for (const id of ids) ctx.hiddenBuildings?.delete(id); for (const { mesh } of items) mesh.geometry.dispose(); for (const m of Object.values(mats)) { m.userData.disposed = true; m.dispose(); } scene.remove(root); },
    };
  },
};
