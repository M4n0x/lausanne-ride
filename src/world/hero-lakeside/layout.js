// hero-lakeside shared constants (Node-safe). Owner: hero-lakeside agent.
export const DATA_FILE = 'hero-lakeside/lakeside.json';
/** One material (→ one BatchedMesh, one draw call) per part. */
export const MATS = ['ashlar', 'rubble', 'marble', 'slate', 'granite', 'glass', 'metal', 'brick'];
/** PBR set per material (public/data/materials/<set>/), metres per tile and the set's mean linear albedo. */
export const PBR = {
  ashlar: { set: 'hero-stfrancois-ashlar', tile: 3.0, mean: [0.5006, 0.4902, 0.4714] },
  rubble: { set: 'hero-lakeside-rubble', tile: 2.0, mean: [0.3019, 0.2998, 0.2936] },
  marble: { set: 'hero-lakeside-marble', tile: 3.6, mean: [0.7482, 0.7502, 0.733] },
  slate: { set: 'hero-stfrancois-slate', tile: 2.0, mean: [0.4684, 0.4853, 0.5203] },
  brick: { set: 'hero-lakeside-brick', tile: 2.4, mean: [0.5214, 0.5191, 0.5119] },
  granite: { set: 'road-granite', tile: 2.3, mean: [0.0758, 0.0779, 0.0776] },
};
