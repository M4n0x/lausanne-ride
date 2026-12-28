// The Place du Tunnel as it has been since June 2024: planters of larch, timber edges, the play hexagon, the pavilion and the deck in the north, and what stands
// between them. Node-safe. Outlines: laser of 2025 (± 0.3 m); heights: the tops of the planks in it (± 5 cm); look: the town's photos of June 2024.
// Models: tunnel-models.js; places: pipeline/props/tunnel.json; gravel, wood chips and soil: pipeline/cover/tunnel.json. `base`: the height (m a.s.l.) of the origin
// of a thing that is one of a kind: what is built level or with a slope of its own does not follow the ground.
const box = (w, d, h) => [-w / 2, -d / 2, w / 2, d / 2, h];

/** Planters: ring [x, z, top of the planks]; backs: [edge, from, to] in shares of that edge, a slanted back to lean on (which edges: photos, their length by eye). */
export const PLANTERS = {
  tunnelBedA: { ring: [[47.5, -1234.4, 512.72], [52.7, -1236.4, 512.85], [53.5, -1234.8, 512.88], [53.5, -1232.2, 512.88], [53.8, -1231, 512.87], [51.6, -1229.1, 512.82]], backs: [[1, 0.05, 1], [2, 0, 0.95]] },
  tunnelBedB: { ring: [[52.3, -1228.5, 512.86], [54.6, -1228.4, 512.87], [60.6, -1223, 512.99], [58.7, -1219.7, 512.92]], backs: [[1, 0.08, 0.92]] },
  tunnelBedC: { ring: [[60, -1217.8, 512.95], [63.5, -1219.6, 513.1], [69.6, -1219.8, 513.35], [69.4, -1214.1, 513.35], [64.1, -1211.9, 513.08]], backs: [[0, 0.1, 0.95], [1, 0.05, 0.95]] },
  tunnelBedD: { ring: [[68, -1206.6, 513.2], [74.8, -1213.5, 513.42], [76, -1212.3, 513.45], [70.3, -1202.8, 513.2]], backs: [[0, 0.5, 0.95]] },
  tunnelBedE: { ring: [[84.4, -1252.9, 514.08], [91.5, -1254.4, 514.25], [90.6, -1249.4, 514.35], [84.4, -1250.8, 514.2]], backs: [[1, 0.08, 0.62], [0, 0.72, 0.95]] },
  tunnelBedF: { ring: [[63.3, -1246.4, 513.4], [70.3, -1249.1, 513.62], [70.5, -1245.2, 513.6], [68.3, -1242.3, 513.42]], backs: [[1, 0.1, 0.9]] },
};

/** The play hexagon: a timber border, a closed deck in the south-west, sloping decks over a floor painted blue (`blue`), a pale ramp in the east, a bed in the north-east. */
export const PLAY = {
  ring: [[81.3, -1239.5, 513.95], [89.4, -1239.4, 514.55], [88.5, -1234.1, 514.38], [87.2, -1232.4, 514.22], [84.7, -1230.2, 514.05], [81, -1227.2, 513.88], [76.9, -1227, 513.72],
    [74.7, -1230.8, 513.6], [76.1, -1233, 513.62], [79.7, -1238, 513.82]],
  back: [0, 0.42, 0.95],
  blue: [[76.6, -1232.6, 513.3], [79.9, -1237.6, 513.56], [83.5, -1233.8, 513.72], [83.6, -1230.4, 513.64], [80, -1229.9, 513.46], [77.2, -1230.2, 513.3]],
  // [x, z, y] corner by corner: heights off the laser (the pattern of the slopes between them is simplified)
  decks: [
    [[75.1, -1230.7, 513.62], [77.1, -1227.4, 513.72], [80.9, -1227.6, 513.88], [83, -1229.3, 513.95], [80.4, -1229.7, 513.88]],
    [[76.4, -1232.8, 513.62], [77.4, -1230.3, 513.78], [79.4, -1230.1, 513.86], [78.3, -1235.5, 513.78]],
    [[78.8, -1236.2, 513.8], [80.4, -1233.4, 513.93], [81.5, -1234.3, 513.72], [80, -1237.9, 513.82]],
    [[80.6, -1232.4, 513.95], [82.2, -1230.2, 513.98], [83.4, -1231.2, 514.02], [81.9, -1233.2, 513.74]],
  ],
  pale: [[84.5, -1230.6, 514.02], [86.9, -1232.7, 514.18], [88.1, -1234.3, 514.27], [88.7, -1236.2, 514.29], [84.2, -1234.6, 514.12], [82.6, -1233.7, 514.04]],
  bed: [[81.7, -1239.1, 513.9], [89, -1239, 514.3], [88.8, -1236.2, 514.28], [84.2, -1234.6, 514.1], [82.7, -1236.4, 513.96]],
};

/** Timber edges round gravel and chips: [[x, z, height of the ground] …], closed unless `open`. Low: a bicycle rolls over them. */
export const EDGES = {
  tunnelEdgeGravel: { h: 0.12, w: 0.22, ring: [[53.9, -1236.7, 512.36], [62.1, -1237.3, 512.58], [69.8, -1236.9, 512.94], [80.3, -1239.8, 513.3], [75.3, -1231.2, 513.04], [70.5, -1225.3, 512.81], [69.6, -1220.3, 512.94]], open: true },
  tunnelEdgeWest: { h: 0.15, w: 0.25, ring: [[45.2, -1238.8, 512.09], [47, -1239.2, 512.14], [53.4, -1239.7, 512.36], [54.6, -1241, 512.38], [54, -1244.8, 512.38]], open: true },
  tunnelEdgeNorthEast: { h: 0.15, w: 0.2, ring: [[94.8, -1243.3, 513.97], [96.9, -1246.3, 514.03], [98.8, -1248.3, 514.09], [100.8, -1250.1, 514.14], [103.6, -1249.7, 514.21], [104.4, -1246.3, 514.24], [99.3, -1240.6, 514.06]] },
  tunnelEdgeHouses: { h: 0.15, w: 0.2, ring: [[93.9, -1242, 513.95], [89.9, -1239.7, 513.89]], open: true },
  tunnelEdgeHousesWest: { h: 0.15, w: 0.2, ring: [[76.6, -1226.7, 513.13], [76, -1214.4, 513.08], [78.9, -1217.1, 513.09], [87.5, -1228.9, 513.54], [98.4, -1239.7, 514.03]], open: true },
  tunnelEdgeIslet: { h: 0.18, w: 0.2, ring: [[84.4, -1252.9, 513.44], [70.4, -1249.1, 513.08]], open: true },
  tunnelEdgeIsletSouth: { h: 0.18, w: 0.2, ring: [[90.6, -1249.3, 513.88], [89.9, -1245.9, 513.74], [83.5, -1246.4, 513.47], [76, -1244.4, 513.18], [68.4, -1242.4, 512.77]], open: true },
};

/** The pavilion, in its own metres: x along it, the square behind (+z). Roof: [half length, z of the eaves and height there, on the street and on the square]. */
export const PAVILION = { half: 8.58, roof: [-1.8, 2.52, 1.8, 3], posts: [-7.9, -4.74, -1.58, 1.58, 4.74, 7.9], row: 1.25, deck: 0.45, table: -6.3 };
const V = PAVILION;

const middle = (ring) => [0, 1].map((k) => Math.round(5 * (Math.min(...ring.map((q) => q[k])) + Math.max(...ring.map((q) => q[k])))) / 10);
const size = (ring, [x, z], up) => [0, 2].map((k) => 2 * Math.max(...ring.map((q) => Math.abs(k ? q[1] - z : q[0] - x)))).reduce((w, d) => [w, up, d]);
/** a thing drawn along an outline: at = its origin on the map (the middle of its box), heading 0; its model has the outline less this origin; `bed`: its soil, only for what one cannot walk through */
function along(ring, foot, rise, far, bed) {
  const at = middle(ring), solid = !!bed, own = (list) => list.map(([x, z]) => [+(x - at[0]).toFixed(2), +(z - at[1]).toFixed(2)]), base = Math.round(100 * Math.min(...ring.map((q) => q[2] - foot))) / 100, top = Math.max(...ring.map((q) => q[2]));
  return { s: size(ring, at, Math.round(100 * (top + rise - base)) / 100), far, at, base, ...(solid && { big: true }), c: solid ? [{ p: own(ring), h: +(top - base).toFixed(2), bed: own(bed) }] : [] };
}

export const TUNNEL = {
  ...Object.fromEntries(Object.entries(PLANTERS).map(([k, { ring }]) => [k, along(ring, 0.6, 0.4, 340, ring)])),
  tunnelPlay: along(PLAY.ring, 0.65, 0.4, 380, PLAY.bed),
  ...Object.fromEntries(Object.entries(EDGES).map(([k, { ring, h }]) => [k, along(ring, 0, h, 200)])),
  tunnelPavilion: { s: [17.16, 3.1, 3.6], far: 500, big: true, base: 513.65, c: [[-8.2, -1.35, 8.2, 1.35, V.deck], ...V.posts.flatMap((x) => [-V.row, V.row].map((z) => [x, z, 0.12, 2.6]))] },
  tunnelDeck: { s: [2.75, 0.75, 9.5], far: 300, big: true, base: 513.65, c: [box(2.75, 9.5, 0.75)] },
  tunnelKiosk: { s: [5, 2.52, 2], far: 340, big: true, c: [box(3.9, 1.65, 2.4)] },
  slatBench: { s: [1.5, 0.86, 0.72], far: 200, c: [box(1.5, 0.6, 0.48)] },
  larchTable: { s: [1.9, 0.76, 1.6], far: 200, c: [box(1.9, 1.5, 0.76)] },
  timberCrate: { s: [0.95, 0.66, 0.95], far: 200, c: [box(0.95, 0.95, 0.66)] },
  cylinderBin: { s: [0.7, 1.12, 0.7], far: 160, c: [[0, 0, 0.35, 1.1]] },
  walkZoneBoard: { s: [1, 2.45, 0.6], far: 240, c: [box(1, 0.5, 2.4)] },
};
