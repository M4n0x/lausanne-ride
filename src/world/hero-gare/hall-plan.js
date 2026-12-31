// The great hall, the hall of pavilion c (w29) and the passage through the western wing (w30) inside, in numbers. Node-safe: the model (hall.js, hall-c.js, hall-w.js), the data step (pipeline/hero-gare/build.mjs: where one walks and what is
// solid) and the tests read it. Station axes as in station-plan.js: u to the east, v to the south, y above sea level.
// Measured in six photos (2011, 2012, 28 February 2020; Wikimedia Commons, for comparison only), whose cameras are solved on the windows, the arch and the doors; the planes of the
// windows after the laser survey of 2025. Within 10 cm near the cameras, 25 cm under the ceiling.
//   below: a floor of 17 × 20 m between two rows of shops; a corner in the north-east and one in the south-west without shops, there the ways go on into the wings
//   above the shops (454.3) the hall is 28 m wide, with ten tall windows in the north and in the south, up to a coffered ceiling at 469.6

export const FLOOR = 447.45;

export const HALL = {
  mid: 107.05, granite: 449.3,
  low: { w: 98.5, e: 115.5, n: 0, s: 19.8 },            // fronts of the shops, inner faces of the northern and the southern wall
  high: { w: 92.9, e: 121.2, n: -3.85, s: 20.15 },      // walls over the shops; front of the columns before the windows
  glass: { n: -4.36, s: 20.46 },                        // panes, seen from inside
  roof: 454.35, cornice: 469.34, ceiling: 469.62,       // flat roof over the shops, moulding under the ceiling, ceiling
  ne: [115.5, 121.2, 0, 7.5], sw: [92.9, 98.5, 16, 19.8],
};
/** Shop fronts: middles of the bays; between them pilasters of 0.81 m. */
export const SHOP_BAYS = { west: { u: 98.5, from: 0, to: 16, mid: Array.from({ length: 8 }, (_, k) => +(1.35 + 1.91 * k).toFixed(2)) }, east: { u: 115.5, from: 7.5, to: 19.8, mid: Array.from({ length: 6 }, (_, k) => +(8.95 + 1.95 * k).toFixed(2)) } };
/** The wide arch to the porch: a segment of a circle on two straight jambs. Its screen of iron and glass: what stands on the floor, the ways through it. */
export const ARCH = { s0: 101.9, s1: 112.2, top: 453.45, rise: 2.1, screen: -0.6, doors: [[105.92, 108.4], [108.9, 110.2]] };
/** The doors to platform 1: so far in from its face the outer wall's stone turns round their corners, behind that the lining of the halls begins. */
export const DOOR = 0.3;
/** Ways out to platform 1 [u0, u1, top] and into the wings [v0, v1, top]. */
export const EXITS = { south: [[100.15, 102.65, 450.85], [111.45, 113.95, 450.85]], west: [17, 19.8, 450.4], east: [3.5, 6.5, 450.4] };

/** The hall behind the arch of pavilion c, open to platform 1 over its whole width; from its middle a stair and two escalators go down to the central underpass (pipeline/metro/wells.py HALL_STAIRS). Its floor is the ground.
 *  Seen in photos from the square (28 February 2020) and from the tracks (10 March 2022): three equal flat arches in the eastern wall with shops in them, one as wide in the western wall, behind it a lobby before the passage to the great
 *  hall (their middles along v; half their width; a segment of a circle from the springings to the top; the plane of the shop fronts; the lobby's walls, e = the back of the arch's wall). */
export const HALL_C = {
  w: 180.6, e: 191.3, n: -1.8, s: 21.4, ceiling: 460.2, granite: 449, out: [[180.6, 191.3, 450.85]], lifts: [[185.06, 186.96, -1.25, 0.95], [186.2, 188.05, 6.05, 8.0]],
  arch: { half: 2.13, spring: 450.05, top: 451.15 }, shops: [4.73, 11.72, 18.7], front: 192.05, west: 3.25, lobby: { w: 174, e: 179.8, n: 1, s: 6.5, ceiling: 451.4 },
};

/** The passage through the western wing: from the square to platform 1, beside it the stair down to the western underpass; along the ramp from there a corridor to the great hall (pipeline/metro/wells.py HALL_STAIRS). Its floor is
 *  the ground. Seen in photos (2013, 2020, 2026): the bay to the square, the ways out, the corner of the shop windows with the pillar before them (the middle of its western window, both windows in the south, [from, to]); where the
 *  ways run: OpenStreetMap. */
export const HALL_W = {
  w: 47.3, e: 54.5, n: 0.51, s: 21.2, ceiling: 452, granite: 449.13, stone: 450.77,
  bay: { mid: 51.5, u: [47.2, 55.8], top: 451, board: [450.36, 450.86] }, out: [[48, 55.2, 450.85], [85.3, 88.4, 450.85]],
  corridor: { n: 12.5, s: 15.5, e: 87.5, ceiling: 451.4 }, ramp: { s: 19.8, e: 83.5 }, great: { u: 90.9, n: 17, s: 19.8 },
  shop: { w: 54.35, e: 62, s: 18.7, deep: 0.55, west: [15.95, 18.22], south: [[55.57, 58], [59.9, 61.55]] },
  cuts: { stair: [1.3, 6.55, 447.46], ramp: [62.02, 83.3, 447.52] },                    // the openings of the stair (along v) and of the ramp (along u) and the level where the building's walls stand on theirs
};

/** Where one walks inside the thick of the building: [u0, u1, v0, v1]. */
export const FREE = [
  [HALL.low.w, HALL.low.e, 0, 19.6], HALL.ne, [HALL.sw[0], HALL.sw[1], 16, 19.6], [ARCH.s0, ARCH.s1, -1, 0],
  [121.2, 123.1, 3.5, 6.5], [90.9, 92.9, 17, 19.9], ...EXITS.south.map(([a, b]) => [a, b, 19.6, 22.4]),
  [HALL_C.w, HALL_C.e, HALL_C.n, HALL_C.s], ...HALL_C.out.map(([a, b]) => [a, b, HALL_C.s, 22.4]), [HALL_C.lobby.w, 180, 1.1, 6.5], [180, HALL_C.w, 1.1, 5.4],
  // (walls stand on a raster of half a metre: in the west they are taken as far as its next line)
  [47, 54.5, 0, 21], [48, 55.2, 21, 22.4], [54.5, 62, 18.5, 21], [54.5, 87.5, 12.5, 15.5], [62, 87.5, 12.5, 20], [83.5, 87.5, 12.5, 21], [87.5, 90.9, 17, 21], [85, 88.4, 21, 22.4],
];
/** Blocks in which only those places are open, whatever way is mapped there. */
export const BLOCKS = [[91.05, 123, -5.25, 21.99], [HALL_C.lobby.e, HALL_C.e + 0.2, -3.1, 21.99], [43, 91.05, -0.2, 21.99]];
/** Where the ways go in, [from, to] along each front: the passages of gare.json, the doors of the halls to platform 1, the passage in the west. The fronts stay open there. */
export function mouths(D) {
  const at = (test) => (D.interior?.doors ?? []).filter(test).map((d) => [d[0], d[2]]);
  return { north: [...at((d) => d[5] === -1 && d[1] < 3), HALL_W.bay.u], south: [...at((d) => d[5] === 1 && d[1] > 21), ...[...EXITS.south, ...HALL_C.out, ...HALL_W.out].map(([a, b]) => [a, b])] };
}

/** What stands on the floor, solid: [u0, u1, v0, v1, height]. */
export const THINGS = {
  screen: [[ARCH.s0 - 0.1, 105.92, -0.75, -0.45, 3.3], [108.4, 108.9, -0.75, -0.45, 3.3], [110.2, ARCH.s1 + 0.1, -0.75, -0.45, 3.3], [110.25, 110.4, -0.45, 0.75, 3]],
  kiosk: [104.6, 110, 16, 18.7, 3], bin: [112.5, 113.3, 7.25, 8.35, 1], bench: [113, 113.6, 9.2, 11.6, 0.85], vending: [98.5, 99.25, 13.2, 14.2, 1.8], leaflets: [99.15, 99.95, 19.5, 19.8, 2.25], stand: [114.22, 115.62, 0.9, 1.25, 3],
  board: [[116, 116.15, 0.95, 1.15, 3.2], [116, 116.15, 6.85, 7.05, 3.2]], display: [[98.7, 98.85, 16.55, 16.7, 3.2], [98.7, 98.85, 19.2, 19.35, 3.2]],
  lifts: HALL_C.lifts.map((l) => [...l, 3.4]), tickets: [185.06, 186.96, -2, -1.25, 2.3],
  // in the hall of the eastern pavilion: bins, a ticket machine, a letter box, another ticket machine, a machine with drinks along the western wall, a display before the railing of the stair, a machine with snacks, a post to stamp tickets
  centre: [[180.6, 181.15, -1.55, 0, 1.15], [180.6, 181.22, 5.75, 6.47, 2.22], [180.6, 180.95, 8.07, 8.51, 1.28], [180.6, 181.22, 8.88, 9.56, 1.98], [180.6, 181.35, 20.55, 21.35, 1.95], [183.14, 184.54, 20.33, 20.58, 2.4], [191.15, 191.9, 13, 13.84, 1.96], [191.03, 191.3, 21.07, 21.35, 1.5]],
  corner: [[54.4, 55.57, 18.2, 18.7, 3], [58, 59.9, 18.2, 18.7, 3]],                     // the pier and the pillar before the windows of the pharmacy
  west: [[55.4, 56.35, 20.45, 21.2, 1.3], [57, 58.9, 20.7, 21.2, 0.85]],                 // a grey copier and a bench behind the pier beside the way out to platform 1
};
/** All of them in one list. */
export const SOLID = Object.values(THINGS).flatMap((t) => (Array.isArray(t[0]) ? t : [t]));

/** The halls, the passage in the west (its two arms), the lobby of the eastern pavilion and the corridor from there to the great hall for the light map of the town, which finds no light under a roof (src/world/sky/rooms.js): in there rider and people get the light of a room. A little wider than the halls,
 *  as it takes a metre to reach its full strength; the outer faces of the building look 2.4 m away from it. */
export const ROOMS = [{ u0: HALL.high.w - 0.7, u1: HALL.high.e + 0.7, v0: -1.6, v1: 21, light: 1, top: HALL.ceiling }, { u0: HALL_C.w - 0.7, u1: HALL_C.e + 0.7, v0: -2.4, v1: 21.2, light: 1, top: HALL_C.ceiling },
  { u0: HALL_W.w - 1, u1: HALL_W.e + 1, v0: 0.7, v1: 21.35, light: 1, top: HALL_W.ceiling }, { u0: HALL_W.e - 1, u1: HALL_W.great.u + 0.7, v0: HALL_W.corridor.n - 0.8, v1: 21.35, light: 1, top: HALL_W.corridor.ceiling },
  { u0: HALL_C.lobby.w - 1, u1: HALL_C.w + 1, v0: 0.62, v1: 7.1, light: 1, top: HALL_C.lobby.ceiling }, { u0: 122.4, u1: HALL_C.lobby.w + 0.6, v0: 2.9, v1: 7.1, light: 1, top: 452 }];
export const rooms = (fr) => ROOMS.map(({ u0, u1, v0, v1, light, top }) => ({ light, top, ring: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => fr.toWorld(u, v)) }));

/** Who is in the halls (pipeline/people/build.py, by way of gare.json). ways: mapped as indoors, walked all the same; not: only the door of a lift, or straight through the railing of a stair; lines: ways that the map lacks;
 *  spots: where somebody stands or sits: [u, v, looks to u, v, how often there is somebody, 0 = on a seat]. */
export const PEOPLE = {
  ways: [345762368, 345760462], not: [1224488624, 1006309928, 345760468],
  lines: [[[107.5, 12.8], [103, 14.4], [101.4, 16.6], [101.4, 19.8], [101.4, 23.2]], [[107.5, 12.8], [111, 14.6], [112.7, 17], [112.7, 19.8], [113.4, 21.9]], [[107.6, 4.9], [102.2, 9.5], [101.4, 14.6], [101.4, 16.6]],
    [[85.6, 18.4], [86.8, 20.4], [86.8, 23.2]], [[52.3, 14.3], [52, 18.6], [52, 23.6]],
    [[181.5, -9.4], [182.7, -5.6], [183.4, -2.6], [183.3, 1.8], [182.7, 4.9], [182.6, 10.9]], [[182.7, 4.9], [184.9, 9], [187.6, 10.2], [188.4, 11.8]], [[183.3, 1.8], [185, 2.4]]],      // (the eastern pavilion: from the square and from the great hall to the stair and to platform 1)
  spots: [
    [111.6, 2.4, 116, 4, 0.75], [110.6, 3.7, 116, 4, 0.6], [112.4, 4.9, 116, 4, 0.55], [111.2, 6.2, 116, 4, 0.45], [109.4, 5.3, 116, 4, 0.35],       // before the board of the departures
    [106.5, 15.2, 106.5, 17, 0.75], [106.9, 14.3, 106.6, 17, 0.5], [108.5, 15.2, 108.5, 17, 0.5], [105.3, 15.2, 105.3, 17, 0.35],                   // at the bakery
    [114.9, 2.6, 114.9, 1, 0.45], [100.2, 13.7, 98.5, 13.7, 0.35], [99.7, 6.6, 98, 6.9, 0.3], [114.3, 14.8, 116, 14.8, 0.35],                       // at the screen, the vending machine, shop windows
    [103.4, 7.4, 104.3, 7.9, 0.45], [104.3, 7.9, 103.4, 7.4, 0.45], [110.1, 9.9, 110.9, 9.4, 0.4], [110.9, 9.4, 110.1, 9.9, 0.4],                   // two and two, talking
    [113.2, 9.8, 100, 9.8, 0.6, 0], [113.2, 11, 100, 11, 0.5, 0],                                                                                  // on the bench
    [190.4, 4.4, 192, 4.4, 0.4], [190.3, 11.2, 192, 11.4, 0.5], [190.4, 18.3, 192, 18.5, 0.4], [185.4, 7.3, 186.2, 7, 0.35], [181.6, 9.2, 180.6, 9.2, 0.35], [184.6, 9.9, 185.3, 9.5, 0.4], [185.3, 9.5, 184.6, 9.9, 0.4],      // the eastern pavilion: at its shops, the lift, a ticket machine, two talking
    [57.1, 19.7, 57.1, 18, 0.45], [50.4, 16.7, 47.3, 16.7, 0.4], [53.4, 8.2, 54.5, 8.6, 0.35], [52.9, 10.4, 53.6, 11, 0.4], [53.6, 11, 52.9, 10.4, 0.4], [68.6, 13.2, 68.6, 12, 0.3], [57.5, 20.95, 57.5, 18, 0.5, 0], [58.3, 20.95, 58.3, 18, 0.4, 0],       // in the west: shop windows, the map, two talking, on the bench
  ],
};
