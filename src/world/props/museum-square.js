// What stands on the museums' square west of the station (w30): round slabs to sit on, as if cut out of its floor and laid down askew, some of them planted over, the green engine, slim lamps.
// Data only, Node-safe, no imports: museum-square-models.js draws them, the layer of the greens (../grass) the plants, pipeline/props/build.py takes the places from here. The ground: pipeline/cover/museum-square.json, the old rails in it: pipeline/roads/museum_square.json.
// Laser survey of 2025 (places, tilt, heights), aerial photos of 2020 and 2023 (sizes, planks), photos of December 2019 for the look, for the engine's measures and for the two slabs beside the turntable;
// photos of 2022 (bare still), March 2025 and April 2026 for the planted ones: there the laser saw the top of the plants.

/** x, z, radius; height of the concrete's top in its middle, its rise (m per m), the compass heading it rises to; on five of them planks: the side they lie on, how far they reach over the middle
 *  (share of the radius); 'green': planted. */
export const SLABS = [
  [-689.1, -459.7, 1.45, 0.48, 0.09, 320, 'green'], [-684.4, -460.3, 2.35, 0.47, 0.048, 57, 212, 0.14], [-680.4, -456.7, 1.7, 0.53, 0.172, 61, 199, 0.24], [-664.9, -449.5, 1.45, 0.5, 0.054, 174, 'green'],
  [-659.7, -445.1, 2.9, 0.58, 0.107, 331, 187, -0.38], [-633.4, -439.3, 3.05, 0.72, 0.119, 1, 'green'], [-638.5, -436.3, 1.45, 0.47, 0.126, 241, 'green'], [-603.1, -429.1, 1.45, 0.46, 0.109, 35, 'green'],
  [-582.1, -418.2, 1.7, 0.45, 0.073, 332], [-576.5, -417.3, 2.35, 0.48, 0.121, 82, 222, 0.29], [-516.0, -385.5, 1.74, 0.52, 0.165, 270, 40, 0.3], [-511.4, -381.3, 3.0, 0.4, 0.112, 132],
  [-741.5, -487.25, 2.35, 0.48, 0.028, 262], [-758.1, -458.6, 2.4, 0.5, 0.129, 130, 'green'],
];
/** A slab as its model has it: the planks (or the side it rises to) in front. rise: where it rises to, from the front to the right. */
const front = ([, , , , , to, side]) => (typeof side === 'number' ? side : to);
export const slabOf = (q) => ({ r: q[2], top: q[3], slope: q[4], rise: ((q[5] - front(q)) * Math.PI) / 180, reach: typeof q[6] === 'number' ? q[7] : null, green: q[6] === 'green' });

const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
/** The plants on the planted slabs as records of the grass layer (kind 3: low shrubs in rings, the outermost over the edge; 7: tufts of pale grass). ground(x, z): the height of the ground. */
export function slabPlants(ground) {
  return SLABS.flatMap((q, i) => {
    if (q[6] !== 'green') return [];
    const [x, z, r, top, slope, to] = q, t = (to * Math.PI) / 180, g = ground(x, z), on = (u, v) => g + top + slope * (u * Math.sin(t) - v * Math.cos(t)), out = [];
    const put = (u, v, a, l, sink, p) => { const c = (Math.cos(a) * l) / 2, s = (Math.sin(a) * l) / 2; out.push({ x0: x + u - c, z0: z + v - s, x1: x + u + c, z1: z + v + s, base: [on(u - c, v - s) - sink, on(u + c, v + s) - sink], ...p }); };
    for (let R = r - 0.12, k = 0; R > -0.2; R -= 0.46, k++) {
      const n = Math.max(1, Math.round((2 * Math.PI * Math.max(0, R)) / 0.5));
      for (let j = 0; j < n; j++) { const a = ((j + 0.5 * (k % 2)) / n) * 2 * Math.PI, h = hash(i * 31 + k, j), d = n > 1 ? R : 0; put(d * Math.cos(a), d * Math.sin(a), a + Math.PI / 2, 0.42, k ? 0.02 : 0.16, { width: 0.72, height: (k ? 0.27 : 0.36) + 0.14 * h, kind: 3 }); }
    }
    // pale grass every two square metres; on the large ones a taller shrub or two
    const n = Math.max(3, Math.round(1.55 * r * r));
    for (let j = 0; j < n; j++) { const a = 2.4 * j + 6 * hash(i, 7), d = (r - 0.35) * Math.sqrt((j + 0.6) / n); put(d * Math.cos(a), d * Math.sin(a), a, 0.1, 0, { width: 0.4 + 0.14 * hash(j, i), height: 0.58 + 0.24 * hash(i, j + 3), kind: 7 }); }
    if (r > 2) for (let j = 0; j < 2; j++) put((0.34 - 0.7 * j) * r, (0.1 + 0.3 * j) * r, 2 * j, 0.25, 0.02, { width: 0.8, height: 0.86 - 0.16 * j, kind: 3 });
    return out;
  });
}

/** Seven young trees stand on the gravel over the railway, each in the middle of a square planted bed, 1.6 m wide, its sides along the tracks (aerial photo of 2023; what grows there: photos of 2024 and April 2026).
 *  The trees: pipeline/trees/planted.json, the earth: pipeline/cover/museum-square.json, the posts for bicycles beside them: ROWS_SEEN in pipeline/props/build.py. */
export const BEDS = [[-787.12, -457.52], [-781.83, -460.03], [-779.67, -455.05], [-774.13, -457.54], [-772.15, -452.58], [-766.86, -455.05], [-764.43, -450.03]];
/** What grows in them, as records of the grass layer: low dark green round each trunk; in the sixth it has grown into bushes (photo of September 2024). */
export function bedPlants(ground) {
  const c = Math.cos((19 * Math.PI) / 180), s = Math.sin((19 * Math.PI) / 180);
  return BEDS.flatMap(([x, z], i) => [[-0.44, -0.42], [0.42, -0.44], [0.44, 0.42], [-0.42, 0.44], [-0.46, 0.0], [0.46, 0.02], [0.01, -0.46], [-0.02, 0.45]].map(([a, b], j) => {
    const h = hash(i * 7 + 3, j), t = h * Math.PI, [u, v] = [Math.cos(t) * 0.09, Math.sin(t) * 0.09], X = x + a * c - b * s, Z = z + a * s + b * c, tall = i === 5;
    return { x0: X - u, z0: Z - v, x1: X + u, z1: Z + v, base: [ground(X - u, Z - v) - 0.02, ground(X + u, Z + v) - 0.02], width: 0.4 + 0.12 * h, height: tall ? 0.42 + 0.2 * h : 0.18 + 0.18 * h, kind: 3 };
  }));
}
/** Their edging: a low sheet of dark metal, m. */
export const EDGING = { half: 0.82, top: 0.09, thick: 0.03 };

/** Lamps in a row along the drive, then those on the kerb of the avenue over the arches: columns 6 m high, a glass all round under their cap. */
export const LAMPS = [[-552.7, -410.5], [-573.2, -418.7], [-593.7, -426.9], [-614.2, -435.1], [-634.7, -443.3], [-655.2, -451.5], [-675.7, -459.7], [-696.2, -467.9], [-717.8, -477.5], [-738.4, -485.8],
  [-746.1, -517.4], [-736.3, -510.5], [-725.7, -504.4], [-715.9, -497.75], [-705.7, -491.2], [-695.9, -485.4], [-685.5, -479.2]];
export const LAMP = { r: 0.105, high: 6, light: [5.2, 5.83] };

/** "La Crocodile", the outline of the old railway engine in green sheet: the same to both ends and to both sides. x along, y up, z across, m from its middle on the ground. It stood before the museum in
 *  2019 and stands beside the drive east of it since (OSM, laser). */
export const ENGINE = {
  at: [-580.7, -403.51], heading: 27.5, id: 744464506,
  drum: { r: 0.715, x: [7.784, 6.059, 3.143, 1.443], z: 0.961 }, keel: { z: 0.45, y: [0.02, 0.594] }, body: { x: 8.49, z: 0.863, y: [0.594, 1.519] }, bevel: 0.152,
  nose: { z: 1.015, top: [[6.983, 2.764], [8.308, 2.532]], front: 2.35, corner: 2.371, seams: [6.07, 6.99] }, cab: { x: 3.133, z: 1.292, top: 3.309, seams: [-2.24, -0.745, 0.745, 2.24], plates: [-2.73, 2.75] },
};

/** The serpent of mosaics, a sculpture one sits on. Its place and all heights of its upper side: laser survey of April 2025; breadths, undersides, tiles: photo of September 2024 taken from the stairs in the north,
 *  whose camera was fitted to the trees and posts (the laser's points lie on the serpent in it within 5 cm). x to the east, height, z to the south, m from its middle; then half its breadth and half its height there. */
export const SERPENT = {
  at: [-770.55, -457.32], id: 11752468156,
  coil: { x: 0.58, z: -0.65, r: 1.0, y: 0.25, a: 0.4, b: 0.33 },
  tail: [[1.3, 0.28, 0.28, 0.2, 0.2], [0.92, 0.38, 0.4, 0.27, 0.26], [0.52, 0.42, 0.62, 0.31, 0.3], [0.17, 0.45, 0.9, 0.33, 0.33], [0.02, 0.42, 1.13, 0.3, 0.3], [-0.07, 0.38, 1.33, 0.19, 0.19], [-0.1, 0.37, 1.4, 0.02, 0.02]],
  neck: [[0.07, 0.26, -0.2, 0.3, 0.26], [-0.33, 0.42, 0.1, 0.28, 0.26], [-0.75, 0.68, 0.35, 0.27, 0.25], [-1.14, 1.02, 0.52, 0.26, 0.24], [-1.48, 1.33, 0.68, 0.24, 0.22], [-1.71, 1.58, 0.92, 0.23, 0.21], [-1.74, 1.79, 1.2, 0.26, 0.2], [-1.54, 1.95, 1.47, 0.33, 0.18],
    [-1.22, 2.08, 1.62, 0.35, 0.17], [-0.88, 2.17, 1.65, 0.31, 0.16], [-0.53, 2.21, 1.58, 0.27, 0.16], [-0.16, 2.15, 1.37, 0.34, 0.18], [0.17, 2.04, 1.17, 0.42, 0.21], [0.47, 1.95, 0.98, 0.4, 0.22], [0.68, 1.9, 0.83, 0.36, 0.2], [0.81, 1.87, 0.74, 0.24, 0.15], [0.88, 1.86, 0.69, 0.02, 0.02]],
};

const E = ENGINE;
export const SQUARE = {
  ...Object.fromEntries(SLABS.map(([, , r, top, slope], i) => [`seatSlab${i + 1}`, { s: [2 * r, top + slope * r, 2 * r], far: 420, c: [[0, 0, r, top + slope * r]] }])),
  squareLamp: { s: [2 * LAMP.r, LAMP.high, 2 * LAMP.r], far: 420, c: [[0, 0, LAMP.r, LAMP.high]] },
  treeBed: { s: [2 * EDGING.half, EDGING.top, 2 * EDGING.half], far: 160, c: [] },
  mosaicSnake: { s: [4, 2.4, 3.9], far: 380, big: true, c: [[SERPENT.coil.x, SERPENT.coil.z, SERPENT.coil.r + SERPENT.coil.a, 0.56], [0.12, 1, 0.34, 0.78], [-0.85, 0.42, 0.3, 1.25], [-1.45, 0.68, 0.27, 1.6], [-1.77, 1.12, 0.26, 2.05]] },
  greenEngine: { s: [2 * E.body.x, E.cab.top, 2 * E.cab.z], far: 700, big: true, c: [[-E.body.x, -E.nose.z, E.body.x, E.nose.z, E.nose.top[0][1]], [-E.cab.x, -E.cab.z, E.cab.x, E.cab.z, E.cab.top]] },
};
/** What stands in the way of a café's tables there: [x, z, radius]; the engine as a row of circles. */
export const standing = () => [...SLABS.map(([x, z, r]) => [x, z, r]), ...LAMPS.map(([x, z]) => [x, z, LAMP.r]), ...[-7, -4.7, -2.35, 0, 2.35, 4.7, 7].map((d) => { const h = (E.heading * Math.PI) / 180; return [E.at[0] + d * Math.cos(h), E.at[1] + d * Math.sin(h), 1.6]; })];
/** Rows for the list of the parks' things (props.json, `park`). */
export const SQUARE_THINGS = [
  ...SLABS.map((q, i) => ({ k: `seatSlab${i + 1}`, x: q[0], z: q[1], h: front(q), s: null, by: 'laser' })), ...LAMPS.map(([x, z]) => ({ k: 'squareLamp', x, z, h: 202, s: null, by: 'laser' })),
  { k: 'greenEngine', x: E.at[0], z: E.at[1], h: E.heading, s: null, by: 'laser', id: E.id }, { k: 'mosaicSnake', x: SERPENT.at[0], z: SERPENT.at[1], h: 0, s: null, by: 'laser', id: SERPENT.id },
  ...BEDS.map(([x, z]) => ({ k: 'treeBed', x, z, h: 19, s: null, by: 'aerial' })),
];
