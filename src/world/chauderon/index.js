// Place Chauderon, the terrace in the yard under the square (w19): canopy, glass roof, tables. Shapes: layout.js.
import { build, YARD } from './layout.js';

const REACH = 420; // m

export default {
  name: 'chauderon',
  async load(ctx) {
    const { THREE, scene, camera } = ctx, root = new THREE.Group(), { solid, glass } = build();
    root.name = 'layer:chauderon';
    const mesh = (kit, material, name) => {
      const g = new THREE.BufferGeometry();
      for (const [n, a] of [['position', kit.pos], ['normal', kit.nrm], ['color', kit.col]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.name = `chauderon:${name}`;
      m.matrixAutoUpdate = false;
      m.receiveShadow = true;
      root.add(m);
      return m;
    };
    mesh(solid, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), 'solid').castShadow = true;
    mesh(glass, new THREE.MeshStandardMaterial({ color: 0x9fb4b8, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false }), 'glass');
    scene.add(root);
    return {
      update() { root.visible = Math.hypot(camera.position.x + 650, camera.position.y - YARD, camera.position.z + 1003) < REACH; },
      dispose() { scene.remove(root); for (const m of root.children) { m.geometry.dispose(); m.material.dispose(); } },
    };
  },
};
