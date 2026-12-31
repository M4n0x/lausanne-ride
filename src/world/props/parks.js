// What stands in parks and squares: chess boards, play equipment, table-tennis tables, sculptures (pipeline/props/parks.py). Node-safe.
// PARK[kind] = { s: [width x, height, depth z] of the model at scale 1, far: m, big: casts into every shadow cascade,
//   flat: lies on the slope of the ground, c: colliders in model metres: [x, z, r, h] a round thing, [x0, z0, x1, z1, h] a block, { p: [[x, z] …], h } any outline,
//   hangs: boards on both sides of it, mark: what is painted on its front [panel, height, how far from its middle] (text.js, panels.js), base: height of its origin, m a.s.l., for a thing that is one of a kind }
import { SPORT } from './sport.js';
import { GATES } from './gates.js';
import { TUNNEL } from './tunnel.js';
import { FOUNTAINS } from './fountains.js';
import { GARDEN } from './casino-garden.js';
import { SQUARE } from './museum-square.js';
const box = (w, d, h) => [-w / 2, -d / 2, w / 2, d / 2, h];
/** Courtyards behind a locked gate (OSM ways): no route and no walk leads in (pipeline/people/build.py, src/robot/graph.js).
 *  342162505: the yard of the Gymnase de la Cité (Mercerie) beside the Escaliers des Grandes-Roches; 342162508: the 3 m of path that lead to its gate only.
 *  119191776…: four stubs of path in the park of the Olympic Museum, 6 to 8 m long, that end at a statue, which stands on their end (laser 2025, OSM). */
export const CLOSED_WAYS = new Set([342162505, 342162508, 1191917768, 1191917769, 1191917770, 1191917771, 44314699]);      // (the last: the drive to the Tribunal fédéral, its lift gate shut)
export const PARK = {
  ...SPORT,
  ...GATES,
  ...TUNNEL,
  ...FOUNTAINS,
  ...GARDEN,
  ...SQUARE,
  chessBoard: { s: [3.15, 0.02, 3.15], far: 160, flat: true, c: [] },
  chessSet: { s: [3.15, 0.7, 3.15], far: 130, c: [box(3, 3, 0.5)] },
  pingPong: { s: [2.74, 0.9, 1.53], far: 220, c: [box(2.74, 1.53, 0.9)] },
  picnicTable: { s: [1.9, 0.76, 1.6], far: 160, c: [box(1.9, 1.5, 0.76)] },
  boulesFrame: { s: [10.3, 0.12, 3.45], far: 160, flat: true, c: [] },
  // the closed courtyard of the school beside the Escaliers des Grandes-Roches (w19, report 80)
  yardGate: { s: [2.3, 1.8, 0.12], far: 220, c: [box(2.4, 0.12, 1.8)] },
  yardWall: { s: [1, 0.85, 0.35], far: 220, c: [box(1, 0.35, 0.85)] },
  seatWall: { s: [2.4, 0.46, 0.6], far: 240, c: [box(2.4, 0.6, 0.46)] },
  starMast6: { s: [2.72, 10.15, 2.72], far: 520, big: true, c: [[0, 0, 0.14, 10]] },     // in the middle of two other roundabouts: masts with a star of six and of four lamps
  starMast4: { s: [2.52, 10.15, 2.52], far: 520, big: true, c: [[0, 0, 0.14, 10]] },
  croixRing: { s: [7.76, 3.24, 7.76], far: 420, big: true, c: [[0, 0, 3.2, 0.84]] },      // the island of the roundabout at the Croix-d'Ouchy (w20)
  woodSeat: { s: [0.8, 0.8, 0.7], far: 160, c: [box(0.78, 0.6, 0.45)] },      // the single wooden seats at the Avenue des Jordils (w19)
  // single things of small places (w21, spot-models.js)
  ivyTub: { s: [1.3, 1.75, 1.3], far: 200, c: [[0, 0, 0.48, 1]] },
  loungeSeat: { s: [1.46, 1, 1.4], far: 200, c: [[-0.72, -0.55, 0.72, 0.52, 0.42], [-0.72, 0.52, 0.72, 0.86, 0.95]] },
  arrowBlock: { s: [0.68, 3.45, 0.68], far: 300, c: [box(0.68, 0.68, 1)] },
  boulder: { s: [1.44, 0.6, 0.92], far: 200, c: [[0, 0, 0.55, 0.55]] },
  timberHut: { s: [4.7, 2.65, 2.3], far: 400, c: [box(4.7, 2.3, 2.65), [-3.06, -1.1, -2.44, -0.4, 0.85]] },
  liftGate: { s: [5.7, 1.75, 7.7], far: 300, c: [box(5.7, 0.6, 0.14), [-1.31, -0.18, -0.29, 0.18, 1.12], [-1, 0.18, -0.92, 3.87, 1.1], [-0.3, -3.87, -0.22, -0.18, 1.1], [1.23, -0.15, 1.59, 0.15, 1.75], [2.15, 0, 0.05, 2]] },
  // the Avenue de Beaumont and the gates of the 30 zones (w20x). hangs: [how high the uppermost board reaches, how far the boards are from the middle], what hangs there: panels.js
  washBlock: { s: [0.84, 0.95, 0.84], far: 320, c: [[0, 0, 0.44, 0.95]] },
  ...Object.fromEntries([['stripesL', 0.9], ['stripesR', 0.9], ['stripesLowL', 0.55], ['stripesLowR', 0.55]].map(([k, h]) => [k, { s: [0.84, h, 0.84], far: 260, c: [] }])),      // (origin: the middle of their block)
  signPole: { s: [0.06, 2.9, 0.06], far: 260, c: [[0, 0, 0.05, 2.9]], hangs: [2.9, 0.045] },
  ...Object.fromEntries([['zoneGateL', 1], ['zoneGateR', -1]].map(([k, s]) => [k, { s: [0.67, 3.39, 0.63], far: 420, c: [box(0.58, 0.58, 0.92), [Math.min(0.2 * s, 0.37 * s), -0.34, Math.max(0.2 * s, 0.37 * s), -0.29, 0.9], box(0.56, 0.08, 3.1)], hangs: [2.84, 0.036], mark: ['thirty', 3.125, 0.019] }])),
  zoneGateBareL: { s: [0.67, 3.17, 0.63], far: 420, c: [box(0.58, 0.58, 0.92), [0.2, -0.34, 0.37, -0.29, 0.9], box(0.56, 0.08, 3.1)], hangs: [2.84, 0.036] }, gateBlock: { s: [0.58, 0.92, 0.6], far: 320, c: [box(0.58, 0.58, 0.92)] },      // (L, R: the side on which one rides past it, as who rides in sees it)
  payBox: { s: [0.54, 1.72, 0.4], far: 220, c: [box(0.54, 0.4, 1.7)] },
  meetingZone: { s: [1.02, 2.5, 0.08], far: 240, c: [[-0.51, -0.04, -0.43, 0.04, 2.4], [0.43, -0.04, 0.51, 0.04, 2.4]] },
  dryBasin: { s: [6.2, 0.36, 6.2], far: 260, big: true, c: [] },      // the empty basins at the Rue du Bugnon: origin on the floor, 0.33 m under the paving
  cornerSeat: { s: [3.2, 0.25, 3.2], far: 200, c: [[-1.5, -1.48, 0.1, -0.74, 0.24], [0.1, -1.47, 0.45, -0.66, 0.24], [0.55, -1.2, 1.2, -0.55, 0.24], [0.66, -0.45, 1.47, -0.1, 0.24], [0.74, -0.1, 1.48, 1.5, 0.24]] },
  roundSeat: { s: [1.5, 0.58, 1.5], far: 260, c: [[0, 0, 0.75, 0.58]] },
  corolla: { s: [5.24, 3.2, 5.24], far: 420, big: true, c: [[0, 0, 0.9, 1.6]] },
  swing: { s: [3.6, 2.4, 1.6], far: 220, c: [[-1.75, 0, 0.3, 2.4], [1.75, 0, 0.3, 2.4]] },
  nestSwing: { s: [3.2, 2.5, 1.8], far: 220, c: [[-1.55, 0, 0.3, 2.4], [1.55, 0, 0.3, 2.4]] },
  playTower: { s: [5, 3.4, 2.2], far: 320, c: [[-2.3, -0.95, -0.2, 0.95, 3.2], [-0.2, -0.35, 2.5, 0.35, 0.9]] },
  climbNet: { s: [5, 4, 5], far: 320, c: [[0, 0, 1.3, 3]] },
  slide: { s: [3.8, 2.6, 0.9], far: 220, c: [box(3.8, 0.8, 1.6)] },
  springRider: { s: [0.9, 0.9, 0.4], far: 120, c: [[0, 0, 0.3, 0.8]] },
  seesaw: { s: [3, 0.9, 0.45], far: 140, c: [box(2.8, 0.3, 0.7)] },
  roundabout: { s: [1.8, 0.85, 1.8], far: 150, c: [[0, 0, 0.9, 0.8]] },
  playHouse: { s: [2, 2.2, 1.6], far: 200, c: [box(1.9, 1.5, 2)] },
  beams: { s: [8, 0.9, 3.6], far: 180, c: [[-2.6, 0, 1, 0.8], [0, 0, 1, 0.8], [2.6, 0, 1, 0.8]] },
  sandpit: { s: [2.6, 0.3, 2.6], far: 160, c: [box(2.6, 2.6, 0.3)] },
  hillSlide: { s: [4.6, 1.8, 0.7], far: 260, c: [box(4.4, 0.6, 1)] },
  maypole: { s: [2.6, 4, 2.6], far: 260, c: [[0, 0, 0.25, 3]] },
  parallelBars: { s: [2.2, 1.35, 0.65], far: 160, c: [box(2.2, 0.65, 1.3)] },
  highBar: { s: [2.4, 2.3, 0.1], far: 180, c: [[-1.15, 0, 0.1, 2.3], [0, 0, 0.1, 2.3], [1.15, 0, 0.1, 2.3]] },
  wallBars: { s: [1.2, 2.4, 0.3], far: 180, c: [box(1.2, 0.2, 2.4)] },
  infoBoard: { s: [1.3, 2.2, 0.16], far: 200, c: [box(1.3, 0.16, 2.2)] },
  binoculars: { s: [0.4, 1.55, 0.5], far: 120, c: [[0, 0, 0.2, 1.5]] },
  bookBooth: { s: [0.95, 2.35, 0.95], far: 220, c: [box(0.95, 0.95, 2.3)] },
  flowerClock: { s: [4.4, 0.35, 4.4], far: 260, flat: true, c: [] },
  // ---- sculptures: one of a kind, except the plain ones at the end
  generalOnHorse: { s: [3.5, 4.53, 1.3], far: 500, big: true, c: [box(3.5, 1.3, 4)] },
  archerAndSon: { s: [3.35, 6.67, 3.35], far: 600, big: true, c: [box(3.35, 3.35, 5)] }, // (Guillaume Tell; he stands alone)
  seatedScholar: { s: [2.56, 4.9, 3.1], far: 450, big: true, c: [box(2.56, 3.1, 0.4), box(1.75, 2.25, 4.6)] },             // Alexandre Vinet
  standingStatesman: { s: [2.34, 5.2, 1.86], far: 450, big: true, c: [box(2.34, 1.86, 5)] },                             // Louis Ruchonnet
  majorMonument: { s: [5.7, 6.64, 1.9], far: 450, big: true, c: [box(1.6, 1.4, 5), [-2.85, 0.45, 2.85, 1.15, 1.5]] },   // Major Davel: its back is the castle's wall
  gratefulWoman: { s: [0.86, 3.06, 0.86], far: 380, c: [box(0.9, 0.9, 2.9)] },
  ladyOnDrum: { s: [2.6, 3.1, 2.6], far: 380, big: true, c: [[0, 0, 1.3, 0.44], [0, 0, 0.6, 3]] },                      // La Vierge du Lac
  lionOnBlock: { s: [1.62, 3.25, 4.65], far: 400, big: true, c: [box(1.62, 4.65, 3)] },                                                  // Montbenon
  kneelingBather: { s: [1.1, 2.35, 1.05], far: 300, c: [box(1, 1, 2.2)] },
  recliningWoman: { s: [2.1, 1.65, 1], far: 300, c: [box(1.84, 0.9, 1.4)] },
  voluptuousWoman: { s: [2.3, 1.7, 1.2], far: 260, c: [box(2.2, 1.2, 1.5)] },
  cyclists: { s: [1.5, 1.6, 2.1], far: 260, c: [box(1.3, 1.9, 1.5)] },
  runner: { s: [0.8, 1.95, 1.15], far: 260, c: [box(0.6, 0.9, 1.8)] },                                                            // Emil Zatopek
  athlete: { s: [0.85, 2.1, 0.85], far: 260, c: [box(0.8, 0.8, 2)] },
  standingGentleman: { s: [0.9, 2.02, 0.9], far: 260, c: [box(0.8, 0.8, 2)] },                                                     // Pierre de Coubertin
  gymnast: { s: [2.3, 2.5, 0.9], far: 260, c: [box(2.3, 0.3, 1.1), box(0.6, 0.4, 2.3)] },
  jumpingHorse: { s: [0.62, 2.2, 2.6], far: 300, c: [box(0.6, 2.2, 1.6)] },                                                           // Jappeloup
  totemPole: { s: [2.1, 5.8, 0.9], far: 450, big: true, c: [[0, 0, 0.45, 5]] },
  sandwichBoard: { s: [0.66, 1.05, 0.6], far: 120, c: [box(0.6, 0.5, 1)] },     // (w19) before a shop: two boards leaning together
  parkLamp: { s: [0.24, 0.95, 0.24], far: 110, c: [[0, 0, 0.12, 0.95]] },      // (w19) low lamps along the ways of the Olympic park
  heavyTorso: { s: [4.2, 4.2, 2.9], far: 450, big: true, c: [box(4, 2.7, 4)] },
  runnerOnBlock: { s: [0.8, 2.6, 2], far: 300, c: [box(0.8, 1.6, 2.4)] },                                                          // Paavo Nurmi
  diadoumenos: { s: [0.85, 1.85, 0.75], far: 260, c: [box(0.6, 0.6, 1.8)] },
  roundWoman: { s: [2.4, 1.55, 2.25], far: 300, c: [box(2.25, 2.25, 0.12), box(2.3, 0.9, 1.3)] },                                    // Botero
  seatedMuse: { s: [3, 4.37, 3.1], far: 380, big: true, c: [[-1.5, -1.45, 1.5, 1.65, 4.1]] },                                                   // corner of Saint-Francois
  olympicGateway: { s: [1.95, 2.8, 0.8], far: 260, c: [box(1.7, 0.55, 2.6)] },
  brokenFace: { s: [1.75, 2.3, 1.6], far: 300, c: [box(1.1, 1.05, 2.2)] },                                                            // Mitoraj
  mottoSlab: { s: [1.9, 2.5, 0.4], far: 260, c: [box(1.8, 0.3, 2.5)] },
  milestoneStone: { s: [0.4, 1.11, 0.12], y: 0.3, far: 120, c: [] },
  castIronPlate: { s: [0.9, 2.58, 0.2], y: 2.05, far: 160, c: [] },
  bonaparteTablet: { s: [0.95, 2, 0.3], far: 120, c: [box(0.95, 0.3, 2)] },
  byronPlate: { s: [0.62, 1.96, 0.04], y: 1.54, far: 90, c: [] },
  sunkenPliers: { s: [0.07, 0.02, 0.2], far: 40, flat: true, c: [] },
  bandAmps: { s: [0.75, 1.27, 0.55], far: 260, c: [box(0.66, 0.45, 1.2)] },                                                           // Unplugged, the fountain of the Flon
  bandDrum: { s: [1.5, 1.25, 0.9], far: 260, c: [box(1.2, 0.7, 1.1)] },
  bandMic: { s: [1, 1.36, 0.6], far: 220, c: [box(0.9, 0.5, 1)] },
  footballers: { s: [4.4, 2.15, 3.3], far: 320, c: [[-2, -0.35, 1.8, 0.35, 1.9]] },
  tallPlayers: { s: [2.7, 3.26, 1.2], far: 380, big: true, c: [box(2.6, 0.7, 3.2)] },                                                // Drazen Petrovic
  wireRock: { s: [12, 9.9, 12], far: 900, big: true, c: [[-1.6, -1.2, 0.3, 5], [1.6, -1.2, 0.3, 5], [0, 1.8, 0.3, 5]] },
  steelStar: { s: [5, 5.2, 5], far: 900, big: true, c: [[0, 0, 2.3, 3]] },
  windArc: { s: [16, 17, 2.4], far: 1500, big: true, c: [[0, 0, 0.6, 10]] },
  countdownClock: { s: [4.9, 3.94, 3.9], far: 380, c: [box(4.9, 3.9, 0.44), box(3.2, 0.7, 3.9)] },
  bronzeWing: { s: [2.4, 4.05, 1.4], far: 350, c: [box(1.4, 0.7, 3)] },
  bronzeColumn: { s: [1.4, 3, 0.9], far: 350, c: [box(1.4, 0.9, 2.8)] },
  frog: { s: [0.95, 1.02, 1.15], far: 200, c: [[0, 0, 0.45, 0.9]] },                                                                 // Le crapaud de Bourg
  flameBowl: { s: [5.4, 1.15, 5.4], far: 300, c: [[0, 0, 2.6, 1]] },
  flagMast: { s: [0.18, 8.6, 0.18], far: 500, c: [[0, 0, 0.1, 8]] },
  stele: { s: [0.9, 1.7, 0.3], far: 200, c: [box(0.9, 0.3, 1.6)] },
  stoneBall: { s: [0.85, 0.82, 0.85], far: 150, c: [[0, 0, 0.4, 0.8]] },
  // ---- the harbour front of Ouchy (quay-models.js, places: pipeline/props/quay.json)
  portalBollard: { s: [0.42, 0.72, 0.36], far: 160, c: [[0, 0, 0.24, 0.72]] },
  steelBin: { s: [0.47, 1.3, 0.47], far: 160, c: [[0, 0, 0.25, 1.2]] },
  wingLamp: { s: [1.35, 5.2, 1.25], far: 380, c: [[0, 0, 0.1, 5]] },
  bannerRed: { s: [0.98, 9.2, 0.26], far: 600, c: [[0, 0, 0.1, 9]] },
  bannerBlue: { s: [0.98, 9.2, 0.26], far: 600, c: [[0, 0, 0.1, 9]] },
  monolith: { s: [1.2, 2.75, 0.88], far: 400, c: [box(1.2, 0.88, 2.7)] },
  tubeLamp: { s: [0.25, 4.1, 0.25], far: 380, c: [[0, 0, 0.13, 4]] },
  quayMast: { s: [0.14, 7.6, 0.13], far: 420, c: [[0, 0, 0.08, 7]] },
  flagCube: { s: [1.43, 7.5, 0.95], far: 420, c: [box(0.95, 0.95, 0.52), [0, 0, 0.08, 7]] },
  discLamp: { s: [1.1, 4.1, 1.1], far: 340, c: [[0, 0, 0.09, 4]] },
  zoneSign: { s: [0.72, 3, 0.55], far: 220, c: [box(0.72, 0.55, 2.9)] },
  posterFrame: { s: [1.3, 2.33, 0.5], far: 240, c: [box(1.3, 0.5, 2.3)] },
  whiteCabinet: { s: [0.98, 2.2, 0.9], far: 240, c: [box(0.95, 0.88, 2.2)] },
  arcBench: { s: [5.05, 0.47, 0.85], far: 260, c: [[-2.5, -0.15, -0.9, 0.5, 0.47], [-0.9, -0.3, 0.9, 0.35, 0.47], [0.9, -0.15, 2.5, 0.5, 0.47]] },
  logBench: { s: [2.8, 0.53, 0.54], far: 220, c: [box(2.8, 0.52, 0.5)] },
  longBench: { s: [5.4, 1, 0.75], far: 280, c: [[-2.7, -0.35, 2.7, 0.2, 0.48], [-2.7, 0.2, 2.7, 0.4, 1]] },
  logFrame: { s: [2.64, 0.52, 2.54], far: 240, c: [[-1.3, -1.27, 1.3, -0.77, 0.5], [-1.3, 0.77, 1.3, 1.27, 0.5], [-1.27, -0.77, -0.77, 0.77, 0.5], [0.77, -0.77, 1.27, 0.77, 0.5]] },
  mastRamp: { s: [17.2, 11.8, 4.2], far: 700, big: true, c: [[-8.5, -1.1, 8.5, 1.1, 1.6]] },
  avenueLamp: { s: [0.3, 10.1, 3.1], far: 480, c: [[0, 0, 0.15, 6]] },
  avenueLampP: { s: [0.3, 10.1, 4.2], far: 480, c: [[0, 0, 0.15, 6]] },
  signTree: { s: [1.65, 3.95, 0.07], far: 220, c: [[0, 0, 0.08, 3.6]] },
  slipRails: { s: [0.64, 0.03, 9.4], far: 160, flat: true, c: [] },
  portPavilion: { s: [12.4, 4.76, 9.7], far: 700, big: true, c: [[-4.7, -3.3, -0.7, 3.3, 4.6], [-0.7, -3, 5.2, 3, 1.15], ...[2.3, 5.45].flatMap((x) => [-3.55, 3.55].map((z) => [x, z, 0.08, 3.2]))] },
  // ---- the small things of the street (street-models.js, places: pipeline/props/objects.py). y: the lower edge of what hangs on a wall; t: lettering
  //      [width, height, height of its middle, z, on both sides] (text.js)
  boomGate: { s: [0.7, 4.2, 0.5], far: 220, c: [box(0.34, 0.3, 1.05)] },
  gateLeaf: { s: [0.12, 1.5, 1], far: 160, c: [[-0.05, -0.05, 0.05, 1, 1.4]] },
  cycleFrame: { s: [0.8, 1.02, 0.05], far: 150, c: [box(0.8, 0.06, 1)] },
  concreteBlock: { s: [1, 0.6, 0.5], far: 160, c: [box(1, 0.5, 0.6)] },
  carParkSign: { s: [0.9, 2.9, 0.1], far: 260, c: [box(0.66, 0.08, 2.9)], t: [0.86, 1.16, 2.3, -0.073] },
  taxiSign: { s: [0.7, 2.75, 0.15], far: 200, c: [[0, 0, 0.08, 2.7]], t: [0.68, 0.28, 2.6, -0.044, true] },
  carShareSign: { s: [0.5, 2.3, 0.08], far: 180, c: [[0, 0, 0.06, 2.3]], t: [0.48, 0.48, 2.05, -0.044, true] },
  wcSign: { s: [0.4, 2.45, 0.08], far: 160, c: [[0, 0, 0.06, 2.4]], t: [0.38, 0.38, 2.25, -0.044, true] },
  chargePost: { s: [0.6, 1.6, 0.3], far: 140, c: [box(0.45, 0.3, 1.6)] },
  evPost: { s: [0.42, 1.7, 0.42], far: 170, c: [box(0.3, 0.26, 1.7)] },
  evCabinet: { s: [0.96, 1.2, 0.46], far: 200, c: [box(0.9, 0.4, 1.2)] },
  evBoard: { s: [0.96, 1.7, 0.21], far: 160, c: [box(0.84, 0.2, 1.7)] },
  bandPost: { s: [0.17, 1.06, 0.17], far: 160, c: [[0, 0, 0.09, 1.05]] },
  ringBollard: { s: [0.15, 0.7, 0.15], far: 110, c: [[0, 0, 0.08, 0.7]] },
  repairPost: { s: [0.6, 1.48, 0.3], far: 140, c: [[0.05, 0, 0.18, 1.4]] },
  airPost: { s: [0.3, 1.15, 0.2], far: 120, c: [[0, 0, 0.12, 1.1]] },
  cashMachine: { s: [0.8, 1.88, 0.16], y: 0.72, far: 130, c: [[-0.4, -0.16, 0.4, 0, 1.88]] },
  defibBox: { s: [0.36, 1.95, 0.2], y: 1.18, far: 110, c: [[-0.18, -0.18, 0.18, 0, 1.95]] },
  parcelLocker: { s: [2.5, 2.16, 0.72], far: 200, c: [box(2.4, 0.62, 2.1)] },
  newsBox: { s: [0.44, 1.13, 0.42], far: 120, c: [box(0.44, 0.4, 1.1)] },
  wastePost: { s: [0.52, 0.87, 0.52], far: 240, c: [box(0.5, 0.5, 0.87)] },
  wasteBell: { s: [1.6, 1.28, 1.6], far: 260, c: [[0, 0, 0.36, 1.28]] },
  clothesBin: { s: [1.5, 1.5, 1.05], far: 260, c: [box(1.5, 1.05, 1.5)] },
  tinBin: { s: [0.75, 1.2, 0.75], far: 220, c: [box(0.75, 0.75, 1.2)] },
  wheelBin: { s: [1.36, 1.25, 0.8], far: 220, c: [box(1.3, 0.74, 1.24)] },
  dogBags: { s: [0.32, 1.45, 0.27], far: 120, c: [[0, -0.1, 0.18, 1.4]] },
  hikePost: { s: [1, 2.6, 0.08], far: 160, c: [[0, 0, 0.06, 2.5]] },
  hospitalPost: { s: [0.6, 2.2, 0.12], far: 200, c: [box(0.6, 0.12, 2.2)] },
  speedCamera: { s: [0.38, 2.56, 0.38], far: 220, c: [[0, 0, 0.19, 2.5]] },
  beachShower: { s: [1.2, 2.3, 1.2], far: 160, c: [[0, 0.1, 0.1, 2.2]] },
  posterColumn: { s: [1.72, 4.02, 1.72], far: 420, c: [[0, 0, 0.72, 3]] },
  globeLamp: { s: [1.02, 3.86, 0.42], far: 340, c: [] },         // on the end pier of a balustrade, which is in the way
  twinGlobe: { s: [2.2, 3.67, 0.62], far: 340, c: [[0, 0, 0.11, 3.1]] },
};

/** Rows of 7 in props.json `park`: kind, x cm, z cm, heading deg, scale x / y / z in %. */
export function parseParks(data) {
  const out = [], a = data.park || [], names = data.parkKinds || [];
  for (let i = 0; i + 7 <= a.length; i += 7) {
    out.push({ kind: names[a[i]], x: a[i + 1] / 100, z: a[i + 2] / 100, heading: (a[i + 3] * Math.PI) / 180, sx: a[i + 4] / 100, sy: a[i + 5] / 100, sz: a[i + 6] / 100 });
  }
  for (const [i, n] of data.parkText || []) out[i].text = data.names[n];
  return out;
}

/** The model's point (u, v) on the map: u along its right-hand axis, v towards its back. */
export function parkPoint(it, u, v) {
  const c = Math.cos(it.heading), s = Math.sin(it.heading);
  return [it.x + u * it.sx * c - v * it.sz * s, it.z + u * it.sx * s + v * it.sz * c];
}

/** Colliders of one thing: { circle: [x, z, r], h } or { ring: [[x, z] …], h }; `bed`: the soil inside an outline, where trees and shrubs may stand. */
export function parkSolids(it) {
  return PARK[it.kind].c.map((q) => {
    if (q.p) return { ring: q.p.map(([u, v]) => parkPoint(it, u, v)), h: q.h * it.sy, outline: true, bed: q.bed?.map(([u, v]) => parkPoint(it, u, v)) };
    if (q.length === 4) return { circle: [...parkPoint(it, q[0], q[1]), q[2] * Math.max(it.sx, it.sz)], h: q[3] * it.sy };
    const [x0, z0, x1, z1, h] = q;
    return { ring: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([u, v]) => parkPoint(it, u, v)), h: h * it.sy };
  });
}
