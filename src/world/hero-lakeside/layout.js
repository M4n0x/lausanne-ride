// hero-lakeside shared constants (Node-safe). Owner: hero-lakeside agent.
export const DATA_FILE = 'hero-lakeside/lakeside.json';
/** One material (→ one BatchedMesh, one draw call) per part. */
export const MATS = ['ashlar', 'rubble', 'marble', 'slate', 'granite', 'glass', 'metal', 'brick'];
/** The materials whose far models throw the shadow of the far cascade: walls and roofs. */
export const CASTERS = ['ashlar', 'rubble', 'marble', 'slate', 'brick'];
/** PBR set per material (public/data/materials/<set>/), metres per tile (a pair: along and up) and the set's mean linear albedo; `bond`: length of a brick and height of a course with their joints. */
export const PBR = {
  ashlar: { set: 'hero-stfrancois-ashlar', tile: 3.0, mean: [0.5006, 0.4902, 0.4714] },
  rubble: { set: 'hero-lakeside-rubble', tile: 2.0, mean: [0.3019, 0.2998, 0.2936] },
  marble: { set: 'hero-lakeside-marble', tile: 3.6, mean: [0.7482, 0.7502, 0.733] },
  slate: { set: 'hero-stfrancois-slate', tile: 2.0, mean: [0.4684, 0.4853, 0.5203] },
  brick: { set: 'hero-lakeside-brick', tile: [3, 2.8836], bond: [0.25, 0.0801], mean: [0.493, 0.4926, 0.4845] },
  granite: { set: 'road-granite', tile: 2.3, mean: [0.0758, 0.0779, 0.0776] },
};
