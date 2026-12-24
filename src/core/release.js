// Frees the JS copy of static vertex data once the GPU has it. Owner: perf.
// Every static mesh keeps its Float32Arrays alive after the upload although nothing reads them again: ~430 MB.
// sweep(scene) tags the static attributes of the listed layers: the array is dropped by three's upload callback.
// What was uploaded before it was tagged is uploaded once more, a few MB per call. Safe because these layers never
// touch their attributes after building them (moving things use Instanced / Batched meshes or DynamicDrawUsage, both
// skipped here). A restored WebGL context needs the arrays, so main.js reloads the page in that case.
// A ray cast against such a mesh hits nothing sensible (NaN): tools that measure the drawn walls open the game with ?keep.
export const RELEASE_LAYERS = [
  'layer:rail', 'layer:metro', 'layer:roads', 'layer:signs', 'layer:horizon', 'layer:walls', 'layer:heroes', 'layer:landmarks',
  'layer:hero-ouchy', 'layer:hero-gare', 'layer:hero-stfrancois', 'layer:hero-palud', 'layer:hero-flon', 'layer:hero-lakeside',
  'water:quays', 'water:reflect-proxy',
];
const STATIC_DRAW = 35044;

function drop() { this.array = new this.array.constructor(0); this.userDataReleased = true; }

/** → bytes still waiting for their (re-)upload. `seen` = WeakSet kept between calls. */
export function sweep(scene, seen, budget = 6e6) {
  let left = budget, waiting = 0;
  for (const name of RELEASE_LAYERS) {
    const root = scene.getObjectByName(name);
    root?.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || !o.geometry) return;
      const g = o.geometry;
      if (seen.has(g)) return;
      const attrs = [...Object.values(g.attributes), g.index].filter(Boolean);
      if (attrs.some((a) => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== STATIC_DRAW)) { seen.add(g); return; }
      const bytes = attrs.reduce((n, a) => n + a.array.byteLength, 0);
      if (left <= 0) { waiting += bytes; return; }
      left -= bytes;
      seen.add(g);
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingBox) g.computeBoundingBox();
      for (const a of attrs) if (a.array.length) { a.onUpload(drop); a.needsUpdate = true; }
    });
  }
  return waiting;
}

export { uploadLayers } from './upload.js'; // the arrays drop their pixels the same way
