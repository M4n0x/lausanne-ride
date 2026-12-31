// The rider and the bike in the light of down here: twins of their meshes on the same bones, seen only from down here. Owner: metro agent.
import { lampLit } from './surface.js';

const MAPS = ['map', 'normalMap', 'roughnessMap'];

/** `layer`: the camera layer they are on; `order`: when they are drawn; `level`: { value }, how bright → { of(model), has(mesh), follow(), dispose() } */
export function createTwins({ layer, order, level }) {
  const twins = new Map();
  return {
    /** A twin for every lit mesh of the model that has none yet. */
    of(model) {
      const all = []; model?.traverse((m) => { if (m.isMesh && !m.userData.twin && !twins.has(m) && m.material.isMeshStandardMaterial) all.push(m); });
      for (const m of all) {
        const c = m.clone(false); c.userData = { twin: true }; c.name = `${m.name}:lamp`; c.material = lampLit(m.material, level); c.castShadow = c.receiveShadow = false; c.layers.set(layer); c.renderOrder = order;
        c.onBeforeRender = (...a) => m.onBeforeRender(...a); // how much of the rider their own eyes see (player/rider/index.js); a clone does not take it along
        if (m.morphTargetInfluences) c.morphTargetInfluences = m.morphTargetInfluences;
        m.parent.add(c); twins.set(m, c);
      }
    },
    has: (m) => twins.has(m),
    /** Before every picture: what is seen, and the shape, bones and textures that came after the twin. */
    follow() {
      for (const [m, c] of twins) {
        c.visible = m.visible;
        if (c.geometry !== m.geometry) c.geometry = m.geometry;
        if (m.isSkinnedMesh && c.skeleton !== m.skeleton) c.bind(m.skeleton, m.bindMatrix);
        const from = m.material, to = c.material;
        for (const k of MAPS) if (to[k] !== from[k]) { if (!to[k] || !from[k]) to.needsUpdate = true; to[k] = from[k]; }
        if (from.normalScale) to.normalScale.copy(from.normalScale);
      }
    },
    dispose() { for (const c of twins.values()) { c.material.dispose(); c.removeFromParent(); } twins.clear(); },
  };
}
