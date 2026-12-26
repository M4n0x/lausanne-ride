// Frees the JS copy of static vertex data once the GPU has it. Owner: perf.
// Every static mesh keeps its Float32Arrays alive after the upload although nothing reads them again: ~430 MB.
// sweep(scene) tags the static attributes of the listed layers: the array is dropped by three's upload callback.
// What was uploaded before it was tagged is uploaded once more, a few MB per call. Safe because these layers never
// touch their attributes after building them (moving things use Instanced / Batched meshes or DynamicDrawUsage, both
// skipped here). A restored WebGL context needs the arrays, so main.js reloads the page in that case.
// A ray cast against such a mesh hits nothing sensible (NaN): tools that measure the drawn walls open the game with ?keep.
import { cellSteps, cellsPossible } from './cells.js';
import { plain } from './cull.js';
import { run } from './slice.js';

export const RELEASE_LAYERS = [
  'layer:rail', 'layer:metro', 'layer:roads', 'layer:signs', 'layer:horizon', 'layer:walls', 'layer:heroes', 'layer:landmarks',
  'layer:hero-ouchy', 'layer:hero-gare', 'layer:hero-stfrancois', 'layer:hero-palud', 'layer:hero-flon', 'layer:hero-lakeside',
  'water:quays', 'water:reflect-proxy', 'buildings-portals',
];
const STATIC_DRAW = 35044;
const still = (a) => !a.isInterleavedBufferAttribute && !a.isInstancedBufferAttribute && a.usage === STATIC_DRAW;
const attributes = (g) => [...Object.values(g.attributes), g.index].filter(Boolean);

const asked = new WeakSet();   // geometries that have their cells, or shall have none
let ordering = false;

/** Gives the big ones their cells (cells.js), a few ms a frame. → Set of the geometries still to do: their index is about to change */
function order(scene, seen) {
  const todo = new Map(), users = new Map();
  for (const name of RELEASE_LAYERS) scene.getObjectByName(name)?.traverse((o) => {
    const g = o.geometry;
    if (!o.isMesh || !g?.attributes.position || seen.has(g) || asked.has(g)) return;
    const data = g.index ?? g.attributes.position;
    todo.set(g, o); users.set(data, (users.get(data) ?? new Set()).add(g));
  });
  for (const [g, o] of todo) if (!plain(o) || !attributes(g).every(still) || !cellsPossible(o) || users.get(g.index ?? g.attributes.position).size > 1) { asked.add(g); todo.delete(g); }
  if (!ordering && todo.size) {
    ordering = true;
    (async () => {
      try { for (const [g, o] of todo) { try { await run(cellSteps(o)); } finally { asked.add(g); } } } finally { ordering = false; }
    })();
  }
  return todo;
}

function drop() { this.array = new this.array.constructor(0); this.userDataReleased = true; }

/** → bytes still waiting for their (re-)upload. `seen` = WeakSet kept between calls. */
export function sweep(scene, seen, budget = 6e6) {
  let left = budget, waiting = 0;
  const later = order(scene, seen);
  for (const name of RELEASE_LAYERS) {
    const root = scene.getObjectByName(name);
    root?.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || !o.geometry) return;
      const g = o.geometry;
      if (seen.has(g)) return;
      if (later.has(g)) { waiting++; return; }
      const attrs = attributes(g);
      if (!attrs.every(still)) { seen.add(g); return; }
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
