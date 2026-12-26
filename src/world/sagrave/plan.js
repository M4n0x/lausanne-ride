// The gravel works of the Sagrave at the Quai des Chalands and the boats on land beside it (w19, reports 109 and 110). Node-safe, shared by the drawn
// geometry (mesh.js), what stops the rider (colliders.js) and the tests. Owner: sagrave.
// Measured on the laser survey of spring 2025 (walls, bins, cranes, lorries, heaps) and the aerial photo of 2023 (gates, tracks, fence, boats).
// The yard's own frame: u metres along the quay from its north-west corner, v from the Chemin des Pêcheurs towards the lake.
export const O = [-1088.1, 560.1], U = [0.7364, 0.6766], V = [-0.6766, 0.7364];
export const at = (u, v) => [O[0] + u * U[0] + v * V[0], O[1] + u * U[1] + v * V[1]];
export const uv = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * V[0] + (z - O[1]) * V[1]];
export const CENTRE = at(90, 28);
export const LONG = 179.6, FENCE_V = 49.3;       // the fence between the yard and the Quai des Chalands: 1.1 m high

/** Walls of concrete: [u0, v0, u1, v1, top, thick], top = metres over the sea. */
export const WALLS = [
  [0, 8.6, 0, 27, 375.75, 0.4], [0, 27, 0, FENCE_V, 374.95, 0.4],                       // towards the car park in the west
  [0, 8.6, 17.5, 8.6, 374.75, 0.3],                                                      // behind the weighbridge
  [173.6, 15.3, LONG, 15.3, 375.5, 0.4], [LONG, 15.3, LONG, FENCE_V, 375.45, 0.5],       // towards the boatyard
  [155.2, 15.2, 154.4, 27, 375.0, 0.35], [154.4, 27, 153.4, 38.8, 374.9, 0.35],          // between two heaps
  [117.7, 15.4, 116.6, 25.3, 375.6, 0.35],
];
/** Gates of steel tubes that slide: [u0, v0, u1, v1, height]. Shut: nobody rides in there. */
export const GATES = [[0, 0.4, 0, 8.4, 1.5], [175.6, 9.3, 175.6, 15.2, 1.6]];
/** Wire fences on posts: [u0, v0, u1, v1, height, metres between the posts] */
export const FENCES = [[0, FENCE_V, LONG, FENCE_V, 1.1, 2.5], [175.3, 0.3, 175.3, 9.3, 1.5, 2.5], [0, 0.45, 67.3, 0.45, 1.2, 2.5], [104.7, 0.45, 175.3, 0.45, 1.2, 2.5]];

/** The ten bins in a row: outline, top, the walls between them. A ledge runs along the lake's side 4 m up. */
export const BINS = { u0: 53.9, u1: 117.1, v0: 25.1, v1: 32.4, top: 381.6, wall: 0.35, ledge: 377.4, parts: [60.2, 66.4, 72.8, 79.1, 85.3, 91.5, 98.0, 104.3, 110.6] };
/** The hopper with the weighing room in front of them: platform on legs, room, lift head. */
export const TOWER = { u0: 78.7, u1: 85.2, v0: 18.9, v1: 25, deck: 377.8, room: [80.2, 84.2, 20.4, 24.6, 380.1], head: [81.2, 82.6, 21, 23.6, 381.7] };
export const SCALES = [[5, 4.6, 17.4, 8.1], [82, 19.3, 109.6, 22.8]];                     // weighbridges for lorries

export const TRACK = { u0: 17.5, u1: 154.6, v: [42.1, 47.9] };
/** The two grab cranes on the track: middle, which way the jib points (1 along u), its joints [u from the middle, height over the rail], the grab. */
export const CRANES = [
  { u: 51.2, dir: -1, jib: [[2, 7.6], [13.4, 8.5], [20.6, 3.6]], grab: 1.7 },
  { u: 136.2, dir: 1, jib: [[1.2, 8.0], [11.0, 13.2], [13, 12.7]], grab: 4.2 },
];

/** Lorries as they stood on the day of the survey: u, v of the middle, degrees from u, kind 0 tipper / 1 tank, colour of the cab. */
export const LORRIES = [
  { u: 33.4, v: 2.9, deg: 0, kind: 0, cab: '#e8e8e4' }, { u: 44.0, v: 2.9, deg: 0, kind: 0, cab: '#dfe2e2' }, { u: 55.0, v: 3.1, deg: 180, kind: 0, cab: '#2e6b4a' },
  { u: 54.4, v: 19.6, deg: 58, kind: 0, cab: '#e8e8e4' }, { u: 66.6, v: 17.1, deg: 0, kind: 1, cab: '#e8e8e4' },
];
export const LOADER = { u: 13.4, v: 13.9, deg: 0 };

/** Bollards on the coping of the quay and timbers on its face. */
export const BOLLARDS = Array.from({ length: 12 }, (_, i) => 8 + i * 14.9);
export const TIMBERS = Array.from({ length: 58 }, (_, i) => 3 + i * 3.06);

/** What kind of stone a heap is: first that fits [u0, v0, u1, v1, colour sRGB]. */
export const KINDS = [
  [0, 8, 9, 26, '#a5a196'], [0, 26, 40, 50, '#a29a7f'], [30, 8, 56, 28, '#85888a'], [66, 32, 88, 42, '#a3a096'], [110, 20, 135, 42, '#9c998f'],
  [135, 8, 154.5, 28, '#7f807d'], [135, 28, 154.5, 50, '#8f8e87'], [154, 8, 167, 50, '#b3ac97'], [167, 8, 181, 50, '#aaa492'],
];
/** ... and in the bins, one by one from the north-west. */
export const FILL = ['#9a9890', '#b0aa99', '#8b8c8b', '#a19e94', '#84868a', '#a8a290', '#94938c', '#b5b09f', '#8e8d86', '#9f9b8f'];

/** Boats on land, on trailers and trestles: x, z of the middle, heading in degrees (bow, clockwise from north), length, kind (0 under a cover, 1 open motor boat,
 *  2 sailing boat with its mast up, 3 catamaran, 4 empty trailer), colour: read off the photo one by one. */
const B = (x, z, h, len, kind, c) => ({ x, z, h, len, kind, c });
export const LOT = [      // on the square over the Parking du Port d'Ouchy
  B(-829, 671, 133, 4.4, 0, '#3049a0'), B(-831.8, 673.3, 133, 4.3, 0, '#8d8a80'), B(-833.1, 675.4, 133, 4.8, 0, '#2f64b8'), B(-834.5, 677.2, 133, 4.3, 0, '#a5a297'),
  B(-835.2, 679.4, 133, 4.6, 0, '#3049a0'), B(-813.4, 671.8, 133, 4.9, 2, '#e4e3dc'), B(-814.5, 674, 133, 4.2, 0, '#2c53c0'), B(-817.6, 678.3, 133, 4, 4, '#888888'),
  B(-820.9, 681.7, 133, 5.4, 0, '#22332f'), B(-815.5, 684.3, 133, 5, 1, '#e8e7e0'), B(-817.0, 685.4, 133, 5, 1, '#ece6d8'), B(-803.1, 687, 133, 4.8, 0, '#d9d8d2'),
  B(-804.6, 688.7, 133, 4.7, 0, '#74777a'), B(-805.9, 690.3, 133, 3.6, 2, '#e8e7e0'), B(-808.9, 693.4, 133, 4.4, 2, '#e4e3dc'), B(-812.6, 697, 133, 5.4, 3, '#e8e8e4'),
  B(-814.9, 699.8, 133, 5.4, 3, '#e8e8e4'), B(-803.3, 698.4, 133, 4.4, 0, '#1f4a44'), B(-807.8, 701.5, 133, 5.7, 0, '#1f7f8c'), B(-783.7, 693.3, 133, 5.6, 0, '#3049a0'),
  B(-777.7, 695.5, 133, 6.4, 0, '#dcdbd5'), B(-788.3, 697.5, 133, 4, 0, '#22284a'), B(-792, 702, 133, 4.7, 0, '#2f5fb8'), B(-795, 706, 133, 4.6, 2, '#e0dfd8'),
  B(-798.6, 709.7, 133, 5.4, 3, '#e8e8e4'), B(-801.6, 712.2, 133, 5.4, 3, '#e8e8e4'), B(-789, 704.7, 82, 4.4, 4, '#888888'),
  B(-866.7, 727.7, 350, 4.6, 0, '#2f4aa8'), B(-858.2, 724.7, 346, 5, 2, '#d8d7d0'), B(-856.3, 723.9, 346, 4.8, 1, '#e4e3dc'), B(-853.6, 723.7, 346, 4.6, 1, '#e8e2c8'),
  B(-850, 722.6, 346, 4.8, 4, '#888888'), B(-844.2, 720, 346, 5.4, 4, '#888888'), B(-836.9, 718.2, 346, 4.8, 0, '#dad9d3'),
];
export const COLLIDE = 0.55;     // of a boat's length and width: what stops the rider
export const YARD_BOATS = [      // round the two boatyards at the Chemin des Pêcheurs and on the Quai de la Nautique
  B(-962.2, 730.6, 345, 5.4, 0, '#e2e1db'), B(-960.2, 730.2, 345, 6, 0, '#e8e7e1'), B(-958.6, 740.9, 345, 6.2, 1, '#eceae2'), B(-955.9, 740.4, 340, 6, 0, '#2f4fa8'),
  B(-939.4, 725.9, 335, 6, 0, '#deddd6'), B(-934.6, 729.2, 340, 8.6, 2, '#8a5a34'), B(-932.5, 672.7, 55, 5, 1, '#e8e7e0'), B(-931.6, 676.9, 75, 6, 1, '#e4e3dc'),
  B(-930.2, 684, 75, 5.5, 1, '#e8e7e0'), B(-910.6, 690, 345, 6, 1, '#e8e7e0'), B(-898.7, 685.4, 350, 6.4, 0, '#6d7276'),
  B(-908, 687, 345, 5.4, 4, '#888888'), B(-904.9, 686.9, 345, 5.4, 4, '#888888'), B(-901.9, 686.6, 345, 5.4, 4, '#888888'), B(-894.4, 683.4, 345, 5.4, 4, '#888888'),
  B(-910.5, 745, 350, 4.8, 0, '#2f5fb8'), B(-897.2, 738.5, 350, 4.6, 0, '#e2e1db'), B(-889.1, 736, 345, 4.5, 0, '#2d5a50'), B(-903.4, 741.2, 340, 4.4, 4, '#888888'),
  B(-968, 739.5, 75, 5.2, 4, '#888888'), B(-967, 743, 75, 5.2, 4, '#888888'), B(-966, 746.3, 75, 5.2, 4, '#888888'),
];
/** Masts laid down on trestles beside the boatyard: x, z, heading, length. */
export const MASTS = [[-969.2, 732.4, 75, 9], [-969, 733.1, 75, 10.5], [-968.6, 733.8, 75, 8.4], [-968.4, 734.5, 75, 9.6]];
/** The boatyard's wire fence along the slip: x, z, x, z. */
export const YARD_FENCE = [-943.9, 722.6, -939.6, 735.8];

/** Everything on land that stands in the way of a rider: { x, z, h (rad), l, w, top over the ground }. */
export const ashore = () => [...LOT, ...YARD_BOATS].map((b) => ({ ...b, rad: (b.h * Math.PI) / 180, w: b.kind === 3 ? 2.4 : b.kind === 4 ? 1.5 : 0.32 * b.len + 0.35, top: b.kind === 4 ? 0.7 : 1.7 }));
