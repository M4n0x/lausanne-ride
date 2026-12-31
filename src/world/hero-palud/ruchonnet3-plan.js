// Avenue Louis-Ruchonnet 3, 5, 7 and 9, four houses of the row over the station square, and the low annex with the terrace before number 3 (w36): numbers, what goes of the survey, colliders. Owner: hero-palud. Model: ruchonnet3.js.
// Walls, eaves, slopes, every dormer, chimneys, glass roofs, slabs of the loggias: laser survey of 2025. The survey's old walls stand 0.35 to 0.45 m before the real ones on both sides.
// Fronts: free photographs, each wall laid flat with a camera solved on the laser's corners. Number 3 to the square February 2015 (1.5 cm a pixel), its west wing beside number 5 and the annex December 2019, number 9 April 2026 at a grazing angle, the loggias June 2007
// from the air; the avenue 1985 and 2024 from its east end at a grazing angle and April 1949 from the air (axes, bays, balconies, dormers); number 3's east wall 1985 and 2024. All four have the same storeys, each house a step higher up the street.
// Drawn as in spring 2020: without the two new steel flues before number 3's east roof and the site's pipes and scaffolds.
// Assumed, for no picture shows it: the whole ground floor along the avenue (shops in every axis; the address of each house stands at one of them, so its entrance is there), how the windows of the avenue are divided, those of its first floor, doors and windows at the back of
// the loggias, the wings of number 7 (as those of number 5), how far blinds are down.
// Frame R: u east along the avenue, c out of the row to the square, heights those of the map. `d`: so much higher than number 3 lies everything of a house.
import { makeFrame } from './geom.js';

const RAD = Math.PI / 180, turned = (o, deg) => makeFrame(o, [Math.cos(deg * RAD), Math.sin(deg * RAD)], [-Math.sin(deg * RAD), Math.cos(deg * RAD)]);
export const r3Frame = () => turned([-592.17, -447.85], 31.6);

export const R3 = {
  back: -15.95, foot: 451.2, // (the wall along the avenue; all walls go down into the ground)
  // from the west: number, step, its walls from and to, its roof goes on over the lower neighbour as far as `to`; roof over the wings, over the loggias between them, then the flat part to the edge above the avenue [c, height]
  houses: [
    { n: 9, d: 2.3, u: [12, 29.8], to: 30.2, wing: [[0.47, 471.4], [0.2, 471.52], [-0.5, 472.2], [-0.7, 472.36], [-1.12, 475.25], [-2.6, 475.44], [-6.5, 475.46]], middle: [[-1.1, 474.95], [-3, 475.22], [-6.5, 475.46]], flat: [[-6.5, 475.46], [-9.8, 475.78], [-14.5, 475.42], [-15.1, 475.3]] },
    { n: 7, d: 1.5, u: [29.8, 47.4], to: 48.05, wing: [[0.8, 470.94], [0.5, 471.05], [0.1, 471.28], [-0.5, 471.5], [-1.1, 474.4], [-2.6, 474.58], [-6.5, 474.62]], middle: [[-0.8, 474.03], [-3, 474.37], [-6.5, 474.62]], flat: [[-6.5, 474.62], [-9.5, 474.9], [-14.2, 474.48], [-15.1, 474.36]] },
    { n: 5, d: 0.66, u: [47.4, 65.4], to: 66, wing: [[0.88, 469.86], [0.4, 470.06], [0.1, 470.22], [-0.2, 470.55], [-0.5, 470.66], [-1.05, 473.58], [-2.6, 473.75], [-6.5, 473.8]], middle: [[-0.62, 473.14], [-3, 473.46], [-6.5, 473.8]], flat: [[-6.5, 473.8], [-9.4, 474.1], [-14.2, 473.63], [-15.1, 473.5]] },
    { n: 3, d: 0, u: [65.4, 85.21], to: 85.21 },
  ],
  valley: [3, 1.6], // the roof between the wings goes on behind their fronts: from so far beside the loggias it bends up to that of the wing
  eave: [[-16.85, 469.45], [-16.3, 469.82], [-15.52, 470]], soffit: 469.25, // apron of sheet over the avenue, over `d`; underside of all eaves

  // openings to the square over `d` [sill, head]: garden floor, first to top floor
  rows: [[453.3, 455.47], [457.48, 459.41], [460.72, 462.58], [463.92, 465.68], [467, 468.75]],
  // wings [middle of the windows, front, from, to, house (0 = number 9)]: a strip of pale stone round one triple window on every floor
  wings: [[14.5, -0.6, 12, 17.8, 0], [27.3, -0.6, 24.05, 29.8, 0], [32.25, -0.39, 29.8, 35.55, 1], [44.9, -0.15, 41.8, 47.4, 1], [49.85, -0.26, 47.4, 53.15, 2], [62.9, 0, 59.4, 65.4, 2], [67.93, 0, 65.4, 71.03, 3], [82.195, -1.15, 78.65, 85.21, 3]],
  triple: [[-1.15, 0.73, 1], [0, 1.03, 2], [1.15, 0.73, 1]], // [middle, width, leaves]
  strip: { half: 1.88, out: 0.025, deep: 0.2, transom: 0.57, cut: 459.52, sill: [-1.645, 1.615, 0.14, 0.1], panel: [-1.535, 1.515, 1.1, 0.37], guard: 0.3, band: [1.72, 453.12, 455.76], line: [0.35, 465.5, 465.66] },
  // string course over the garden floor, cornice under the top floor [m out, height]; how far they stay from the wall between two houses
  string: [[0, 456.44], [0.1, 456.5], [0.28, 456.6], [0.35, 456.65], [0.35, 456.8], [0, 456.86]], cornice: [[0, 466.5], [0.05, 466.52], [0.19, 466.61], [0.22, 466.7], [0.32, 466.74], [0.32, 466.81], [0, 466.84]], apart: 0.42,
  // under it two consoles [m from the middle, half its width, outline], small blocks [from, to, y, y, m out], a double moulding between the consoles
  console: [1.74, 0.115, [[0, 465.24], [0.06, 465.27], [0.085, 465.34], [0.05, 465.42], [0.09, 465.72], [0.19, 466.1], [0.27, 466.42], [0.3, 466.42], [0.3, 466.52], [0, 466.52]]], blocks: [[-0.9, -0.42, 466.42, 466.6, 0.2], [0.42, 0.9, 466.42, 466.6, 0.2]], double: [1.6, 466.19, 466.29, 0.05],

  // loggias between the wings of 9, 7 and 5: from the west wall of the house; tops of their slabs over `d`, the last one bears a set-back attic; [from, to] of the half on each side of a wall that numbers 9 and 5 have between them; front of the slabs by house, back wall behind it
  loggia: { u: [5.8, 12.05], halves: [[5.8, 8.7], [9.15, 12.05]], tops: [453.14, 456.74, 459.94, 463.19, 466.39, 469.54], thick: 0.25, front: [-0.45, -0.12, 0.02], deep: 1.75, attic: 0.87, rail: 0.95, eaves: 472.42, door: [0.72, 0.95, 2.18], window: [2.0, 1.15, 0.92, 2.18], roll: 0.16,
    // cloth and plates before the railings [house, slab, half, colour], awnings let down [house, slab over it, half, m out, m down]
    cloth: [[0, 5, 0, 'green'], [0, 5, 1, 'grey'], [0, 4, 0, 'dark'], [0, 4, 1, 'grey'], [1, 5, 1, 'grey'], [2, 5, 0, 'grey']], down: [[0, 5, 0, 0.35, 0.3], [0, 5, 1, 0.35, 0.3], [0, 4, 0, 0.3, 0.28], [0, 4, 1, 0.3, 0.28], [0, 3, 0, 0.55, 0.5], [0, 3, 1, 0.5, 0.55], [1, 5, 1, 0.7, 1.05], [2, 3, 0, 0.55, 0.9]], over: [0, 5.8, 9.1, [[-1.15, 473.88], [-0.28, 473.55]]] },

  // number 3: outline from the south-west; on every side of it how far from the wall [edge of the apron, its bend, foot of the mansard, its upper edge] and those heights; the ridge of the flat roof
  plan: [[65.4, 0], [71.03, 0], [71.03, -3.15], [78.65, -3.15], [78.65, -1.15], [85.21, -1.15], [83.4, -15.95], [65.4, -15.95]],
  lines: [[0.87, 0.2, -0.36, -1.12], [0.67, 0.15, -0.63, -1.33], [0.82, 0.3, -0.45, -1.08], [0.7, 0.2, -0.42, -1.15], [0.82, 0.26, -0.45, -1.15], [0.68, 0.05, -0.45, -1.4], [0.7, 0, -0.75, -1.65]], levels: [469.45, 469.78, 470, 472.86], ridge: [[66, -9.6, 473.31], [78.5, -9.6, 473.25]],
  // its recess: two columns of windows and between them the stairs, half a floor lower [from, to, openings]; flat bands round the windows; slabs, panels, field, hoods of the stairs
  recess: { left: [71.17, 72.26, [[453.4, 455.73], [457.38, 459.38], [460.65, 462.55], [463.85, 465.69], [467.03, 468.75]]], right: [76.73, 77.85, [[456.15, 459.37], [460.69, 462.54], [463.88, 465.7], [467, 468.75]]], stairs: [73.69, 74.81, [[455.77, 457.78], [459.04, 461.05], [462.28, 464.28], [465.48, 467.16]]], band: [0.17, 0.26],
    field: [73.44, 74.93], slab: [73.55, 74.92, 0.14], panel: [73.73, 74.79, 0.88, 0.3], hood: [73.31, 75.17, 467.44, 467.62], jambs: [[73.27, 73.45], [75.01, 75.19]], low: [73.2, 75.2, 458.23, 458.44] },
  terraceDoor: [80.68, 81.41, 456.15, 457.47], pipes: [[78.6, -3.06], [84.5, -1.06], [65.4, 0.09], [47.4, -0.06], [29.8, -0.3]],

  // the annex: front and west wall, terrace on it, openings along the front [middle, width], sill and head, those of the cellar; layers of its edge; railing [from, to, posts]
  annex: { front: [[75, 2.55], [84.67, 1.1]], east: [84.9, -1.15], west: [74.9, -3.15], y: [446.5, 456.15], windows: [[2.16, 1.36], [4.9, 1.36], [7.63, 1.36]], open: [454.5, 455.6], sill: [0.1, 0.1, 0.13], cellar: [[2.22, 1.1], [4.83, 1.05], [7.33, 1]], low: [451.75, 452.1],
    edge: [[74.47, -3.15], [74.47, 3.03], [85.05, 1.445]], mould: [[0, 455.76], [0.05, 455.8], [0.06, 455.9], [0.12, 455.97]], gutter: [[-0.33, 455.98], [0.2, 455.86], [0.26, 455.89], [0.26, 455.93]], rim: [[0.26, 455.93], [-0.02, 456.09], [-0.02, 456.2], [-0.12, 456.25], [-0.2, 456.16]], rail: [456.3, 457.33], posts: 5 },
  // on the edge of the wall over the square, where it gets 0.6 m lower: a pier [from u, to u, from c, to c, foot, underside and top of its cap, how far that stands out]; from it to the annex a railing of flat pickets [u, c], its rails, the place of a post,
  // a picket [from one to the next, broad, deep] (November 2019 from the east, February 2015 from the square; c 0.17 m nearer to the houses than in the laser, as the wall is)
  brink: { pier: [64.4, 65.05, 4.26, 4.86, 451.4, 453.12, 453.3, 0.07], line: [[65.05, 4.45], [73.95, 2.93], [74.98, 2.6]], rails: [452.2, 453.18], post: 72.4, picket: { step: 0.208, wide: 0.055, deep: 0.01 } },
  // vine (November 2019, the aerial photograph of 2023, laser): trunk from the garden up over the corner of the terrace, frame of iron on posts, lamp; the mass of its leaves: height of their underside and top, how far they reach back [u, c] (before the east wing to its wall), so far beyond the front of the annex [u, m]; how low they hang before it [u, height]
  vine: { trunk: [[74.2, 1.95, 451.7, 0.17], [74.26, 2.2, 454.4, 0.2], [74.3, 2.35, 456, 0.22], [74.65, 2.3, 457.2, 0.17], [75.1, 1.8, 458.7, 0.12], [75.6, 1.4, 459.3, 0.08], [77.4, 1, 459.35, 0.055]], frame: 459.25, u: [75.05, 84.15], c: [-2.75, 0.75], posts: [75.1, 79.8, 82, 84.1], lamp: [80.45, -0.6, 458.9],
    mass: { y: [458.95, 459.85], u: [73.05, 84.95], back: [[73, 1.3], [74.4, -1], [75, -2.85]], beyond: [[73, 0.2], [74, 1.2], [76, 1.55], [79, 1.15], [82, 0.8], [85, 0.6]], hang: [[73, 456.6], [73.7, 454.9], [74.8, 454.6], [75.6, 456.3], [77.6, 456.7], [78.8, 457.6], [80.4, 458.1], [85, 458.3]] } },

  // along the avenue: the first floor and what lies over it is the same for 3 and 7 and for 5 and 9: [house it is drawn for, middle axis, the other house, how far it is moved]; axes from the middle; half the length drawn like that
  pairs: { round: [3, 74.4, 1, [-35.8, 1.5]], flat: [2, 56.4, 0, [-35.5, 1.64]] }, axes: [-7, -3.5, 0, 3.5, 7], half: 8.75,
  // 3 and 7: windows; bay windows over the outer axes from the second floor on [half its length at the wall, half its flat front, m out], base; ledges and hoods [y, y, out]; balcony between them; a round gable over each
  round: { w: 1.12, bay: [1.4, 0.87, 0.55], base: [[-0.5, 459.5], [-0.2, 459.62], [0, 459.84], [0.1, 459.9], [0.1, 460.02], [0, 460.07]], ledge: [457, 457.4, 0.15], ledge2: [459.86, 460, 0.15], hood: [463, 463.2, 0.3], line: [[0, 463.6], [0.06, 463.66], [0.06, 463.78], [0, 463.82]],
    cornice: [[0, 465.92], [0.07, 465.97], [0.07, 466.1], [0.2, 466.3], [0.2, 466.5], [0, 466.52]], slab: 466.22, door: 466.55, rail: 1, gable: [1, 470.35, 471.42, 0.7] },
  // 5 and 9: broader windows with a post; string, balcony before the three middle axes [half its length, m out, thickness, rail], ledge, cornice, moulding
  flat: { w: 1.5, string: [457.04, 457.2, 0.12], balcony: [5.1, 0.65, 0.2, 0.96], top: 460.14, ledge: [463.34, 463.64, 0.35], cornice: [466.34, 466.74, 0.45], line: [466.06, 466.14, 0.08] },
  // ground floor: shops 2.5 m wide between piers, their heads, a flat band for signs over them up to the first ledge; house doors [house, axis from the west]; awnings [house, from, to, m out, y at the wall and at its edge]
  shop: { w: 2.5, head: 455.6, sill: 0.45, deep: 0.3, band: 456.95 }, doors: [2, 2, 3, 3], awnings: [[0, 12.4, 18.9, 0.65, 458.72, 458.48, 'olive'], [3, 69.7, 71.8, 0.6, 456.2, 455.98, 'red']],
  // pavement at the foot of the row [u, height]
  street: [[12, 455.15], [16, 454.92], [20, 454.68], [24, 454.44], [28, 454.31], [32, 454.22], [36, 454.06], [40, 453.72], [44, 453.52], [48, 453.34], [52, 453.26], [56, 453.08], [60, 452.91], [64, 452.71], [68, 452.6], [72, 452.41], [76, 452.27], [80, 452.12], [84, 451.97]],

  // dormers: to the square [from, to, front, foot, top, kind, windows side by side], heights absolute; to the avenue the same with c counted to the north
  dormers: {
    south: [[12.35, 15.7, -0.55, 472.2, 474.6, 'slate', 4], [25.3, 29.1, -0.3, 472.2, 474.6, 'slate', 4], [30.25, 33.5, -0.3, 471.35, 473.7, 'strip', 4], [43, 46.8, -0.22, 471.35, 473.74, 'strip', 4], [48.2, 51.6, -0.32, 470.5, 472.78, 'strip', 4], [61, 64.6, -0.25, 470.5, 472.82, 'strip', 4], [66.8, 68.5, 0.05, 469.75, 472.1, 'strip', 2],
      [70.55, 72.15, -3.32, 469.85, 472.2, 'white', 1], [73.5, 74.6, -3.7, 470.05, 471.85, 'round', 1], [76.85, 78.25, -3.42, 469.85, 471.95, 'shut', 1], [81.02, 82.38, -1.32, 469.85, 472.2, 'hood', 2]],
    east: [[4.06, 5.72, -0.42, 469.85, 471.75, 'gable', 2, 472.24]],
    avenue: [[13, 14.9, 15.85, 472.2, 474.6, 'flat', 1], [16.4, 18.2, 15.85, 472.2, 474.6, 'flat', 1], [19, 21.9, 15.85, 472.2, 474.6, 'flat', 2], [23.4, 25.4, 15.85, 472.2, 474.6, 'flat', 1], [26.9, 28.5, 15.85, 472.2, 474.6, 'flat', 1], [15.6, 25.5, 15.25, 472.3, 475.9, 'raised', 0],
      [33.8, 35.6, 15.7, 471.4, 473.8, 'flat', 1], [36.6, 40.1, 15.7, 471.4, 473.8, 'flat', 2], [41.1, 43, 15.7, 471.4, 473.8, 'flat', 1], [30.7, 32.35, 15.65, 471.4, 475.68, 'tall', 1], [44.65, 46.2, 15.65, 471.4, 475.7, 'tall', 1],
      [48.4, 50.3, 15.85, 470.55, 472.86, 'flat', 1], [51.8, 53.5, 15.85, 470.55, 472.86, 'flat', 1], [54.9, 57.9, 15.85, 470.55, 472.86, 'flat', 2], [58.9, 60.9, 15.85, 470.55, 472.86, 'flat', 1], [62.3, 63.95, 15.85, 470.55, 472.86, 'flat', 1], [51.4, 61.1, 15.25, 470.6, 474.26, 'raised', 0],
      [69.4, 71.2, 15.65, 469.9, 472.2, 'flat', 1], [73.75, 75.55, 15.2, 469.9, 471.5, 'gable', 1, 472.12], [76.8, 78.5, 15.2, 469.9, 471.4, 'gable', 1, 471.95], [66.5, 68.2, 15.4, 469.9, 473.55, 'tall', 1], [80.5, 82.2, 15.4, 469.9, 473.6, 'tall', 1]],
  },
  // long low chimneys on the walls between the houses (the wall to number 11 rises over its roof), and those of number 3 [from u, to u, from c, to c, top without pots, kind, pots]
  chimneys: [[11.35, 12.25, -14.85, -1.4, 476.68, 'render', 0], [11.35, 12.25, -14.6, -11.4, 477.2, 'render', 5], [11.35, 12.25, -11.1, -8.3, 477.33, 'render', 6], [11.35, 12.25, -4.9, -1.6, 477.22, 'render', 5], [29.25, 30.1, -14.2, -11.6, 476.17, 'render', 5], [29.25, 30.1, -11.3, -8.3, 476.35, 'render', 6], [29.25, 30.1, -8.2, -7.3, 477.45, 'render', 1], [30.25, 31.05, -8.15, -7.3, 477.75, 'render', 1], [31.5, 32.4, -8.15, -7.35, 477.65, 'render', 1], [29.25, 30.1, -3.1, -1.8, 476, 'render', 2],
    [47.1, 47.95, -14.2, -11.8, 475.35, 'render', 5], [47.1, 47.95, -11.2, -8.4, 475.55, 'render', 6], [47.1, 47.95, -2.9, -1.8, 475.15, 'render', 2], [65.05, 65.9, -13.7, -11.6, 474.5, 'render', 4], [65.05, 65.9, -10.3, -8.3, 474.75, 'render', 4], [64.35, 65.05, -7.85, -7.3, 475.55, 'render', 1], [65.45, 66.45, -7.85, -7.25, 475.6, 'render', 1], [65.05, 65.9, -4.7, -4.2, 474.5, 'render', 1], [65.05, 65.9, -2.7, -1.9, 474.35, 'render', 2],
    [83.75, 84.95, -4.6, -2.26, 472.63, 'brick', 6], [83.25, 84.2, -11.9, -8.9, 472.62, 'brick', 6], [83.25, 84.0, -13.5, -12.9, 472.68, 'brick', 1], [81.35, 82.25, -8.1, -7.4, 474.72, 'render', 2], [70.2, 70.95, -2.7, -0.7, 472.45, 'brick', 2], [72.5, 73.3, -14.3, -12.2, 473.95, 'render', 0], [72.5, 73.3, -11.7, -10.2, 473.95, 'render', 0], [81, 81.7, -3.5, -2.9, 473.1, 'render', 1], [70.2, 70.65, -8.3, -7.65, 474.28, 'render', 0]],
  // glass roofs over the stairs, astride the walls between the houses [from u, to u, from c, to c, ridge]
  lanterns: { drop: 0.63, at: [[9, 15.2, -8.8, -5.6, 477.52], [26.3, 33.1, -8.6, -5.4, 476.68], [44.3, 50.8, -8.4, -5.4, 475.76], [62.1, 68.4, -8.2, -5.4, 475]] },
  // low boxes over the attics, their tops bent to the square [from u, to u, from c, to c, height at the back, in front]; round vents and lights in the sheet [u, c, top, half its width]
  boxes: [[18.6, 24.2, -8.65, -6.5, 477.17, 476.97], [36.52, 42.12, -8.52, -6.37, 476.33, 476.13], [54.45, 60.3, -8.6, -6.1, 475.61, 475.33]], hatches: [[16.5, -7.6, 475.95, 0.3], [24.7, -7.5, 475.95, 0.3], [34.2, -7.4, 475.05, 0.3], [42.8, -7.5, 475.05, 0.3], [20.2, -5.5, 475.52, 0.45], [38.12, -5.37, 474.7, 0.45], [56.05, -5.05, 473.8, 0.45]],
  // solar panels on the flat roofs of 9, 7 and 5 (aerial photograph of 2023; in the laser they lie 0.1 m over the sheet): [from u, to u, from c, height there, to c, height there, how many side by side, one behind the other]; turned ones [three corners [u, c], height]. Those of number 9 lie on number 7 `on` [u, height, c] farther
  solar: {
    nine: [[12.86, 28.72, -14.33, 475.58, -9.75, 475.93, 18, 1], [18.6, 24.2, -8.65, 477.17, -6.5, 476.97, 6, 1], [16.5, 24.97, -4.7, 475.46, -1.4, 475.13, 1, 4], [16.5, 18.67, -6.28, 475.6, -4.7, 475.46, 1, 2], [21.83, 24.97, -6.28, 475.6, -4.7, 475.46, 1, 2], [12.58, 14.63, -3.03, 475.56, -1.3, 475.4, 1, 2], [27.05, 29.1, -2.9, 475.56, -1.3, 475.42, 1, 2]], turned9: [[[15, -5.2], [16.33, -3.58], [13.78, -4.03], 475.53], [[27.88, -3.87], [26.67, -5.08], [26.46, -2.41], 475.55]], on: [17.92, -0.84, 0.13],
    five: [[48.8, 50.45, -13.83, 473.78, -9.71, 474.17, 1, 1], [62.58, 64.28, -13.63, 473.79, -9.55, 474.18, 1, 1], [51.3, 54.6, -8.35, 474.07, -5.5, 473.79, 1, 1], [54.45, 60.3, -8.6, 475.61, -6.1, 475.33, 1, 1], [52.3, 60.8, -3.8, 473.67, -1, 473.32, 1, 3], [52.3, 53.9, -4.9, 473.8, -3.8, 473.67, 1, 1], [57.45, 60.8, -5.55, 473.88, -3.8, 473.67, 1, 2], [48.33, 50.33, -2.63, 473.86, -1, 473.7, 1, 1], [63.1, 65, -2.38, 473.84, -1, 473.7, 1, 1]], turned5: [[[50.88, -4.85], [52, -3.63], [49.6, -3.97], 473.86], [[63.6, -3.46], [62.55, -4.63], [62.25, -2.2], 473.87]],
    glass: [51.25, 54, 56.75, 59.5].map((u) => [u, u + 1.8, -13.5, 473.77, -9.7, 474.15, 1, 3]),
  },
};
/** Height of the pavement along the avenue at u. */
export const r3Street = (u) => { const S = R3.street; let i = 0; while (i + 2 < S.length && u > S[i + 1][0]) i++; const [[a, y], [b, z]] = [S[i], S[i + 1]]; return y + ((z - y) * (u - a)) / (b - a); };
/** Number 3's outline moved outwards by the k-th distance of every side (0 edge of the apron, 1 its bend, 2 foot, 3 upper edge of the mansard); it begins and ends at the wall of number 5's roof, u = from. */
export const r3Line = (k, from = R3.houses[2].to) => {
  const P = R3.plan, S = R3.lines.map((l, i) => { const [a, b] = [P[i], P[i + 1]], s = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(a[1] - b[1]) / s, (b[0] - a[0]) / s]; return { n, d: n[0] * a[0] + n[1] * a[1] + l[k] }; }), cross = (p, q) => { const w = p.n[0] * q.n[1] - p.n[1] * q.n[0]; return [(p.d * q.n[1] - q.d * p.n[1]) / w, (p.n[0] * q.d - q.n[0] * p.d) / w]; }, end = { n: [1, 0], d: from };
  return [cross(end, S[0]), ...S.slice(1).map((s, i) => cross(S[i], s)), cross(S.at(-1), end)];
};

const F0 = r3Frame(), map = ([u, c]) => { const p = F0(u, 0, c); return [p[0], p[2]]; };
export const r3At = () => [map([21, -9]), map([70, -9])];
/** What goes of the surveyed block of the whole row: from the wall between 11 and 9 to the hotel (ruchonnet1-plan.js), with the annex; the western half of the glass roof that 11 and 9 share and the wall with chimneys between them. */
export const r3Hide = () => [[[12, 3.6], [86.28, 3.6], [82.57, -18.6], [12, -18.6]], [[8.5, -5.5], [11, -5.5], [11, -1.3], [12, -1.3], [12, -14.9], [11, -14.9], [11, -8.9], [8.5, -8.9]]].map((r) => r.flatMap(map));
/** Walls of the four houses in one ring, the annex with its terrace. */
export function r3Colliders() {
  const L = R3.loggia, front = R3.wings.slice(0, 6).flatMap(([, c, a, b, h], i) => [[a, c], [b, c], ...(i % 2 ? [] : [[b, L.front[h] - 0.05], [R3.wings[i + 1][2], L.front[h] - 0.05]])]), [a, b] = R3.annex.front, { pier: [u0, u1, c0, c1, y0, , y1], line } = R3.brink;
  return { decks: [], solids: [{ ring: [...front, ...R3.plan.slice(1, 7), [R3.houses[0].u[0], R3.back]].map(map), y0: 440, y1: 473, kind: 'building' }, { ring: [R3.annex.west, a, b, R3.annex.east, R3.plan[4], R3.plan[3]].map(map), y0: 440, y1: R3.annex.y[1], kind: 'building' }, { ring: [[u0, c1], [u1, c1], [u1, c0], [u0, c0]].map(map), y0, y1, kind: 'building' }],
    rails: line.slice(1).map((p, i) => ({ a: map(line[i]), b: map(p), y0: 451.4, y1: R3.brink.rails[1] })) };
}
