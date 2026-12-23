// Hand-measured parameters of the hero-ouchy buildings (from the reference photos in reports/hero-ouchy/ref and
// reports/realism/ref, the LOD2 shells and the orthophoto). Heights are absolute (m a.s.l.).

/** Château d'Ouchy (hotel, Francis Isoz 1889–1893, neo-Gothic around the 12th-century bishops' keep). */
export const CHATEAU = {
  key: 'chateau',
  name: "Château d'Ouchy",
  ids: [2692],
  axis: 0.3595, // long axis of the south wing (rad, from +x toward +z)
  wall: 'ashlar',
  // window rows (absolute heights): ground floor with hood moulds, piano nobile (tall, cross windows), top floor
  rows: [
    { sill: 376.9, head: 379.3, w: 1.2, type: 'cross', hood: true },
    { sill: 380.6, head: 383.1, w: 1.25, type: 'cross', hood: true },
    { sill: 384.3, head: 386.0, w: 1.1, type: 'plain' },
  ],
  bay: 3.2,
  courses: [380.15, 383.85], // string courses (top of band)
  plinth: 0.9, // plinth height above the facet's ground
  frieze: { min: 384.5, h: 0.75 }, // corbel table under every eave above `min`
  dormer: { w: 1.7, win: 1.0, h: 2.6, gap: 5.5, minSlope: 38, style: 'gothic' },
  roofPattern: 'chevron',
  regions: [
    // the medieval keep: rubble masonry, small irregular windows, arcaded triplet under the cornice, patterned
    // pyramid roof with lozenges
    { name: 'keep', box: [-523.8, 808.0, -512.4, 820.0], wall: 'rubble', rows: [], frieze: null, courses: [],
      roofPattern: 'keep', dormer: null, plinth: 0 },
    // low entrance hall between the gatehouse and the north-east pavilion (round-arched windows, portal)
    { name: 'hall', box: [-515.2, 798.5, -501.4, 802.5], ymax: 380, rows: [{ sill: 375.6, head: 377.9, w: 0.85, type: 'arch' }],
      bay: 1.45, frieze: null, courses: [], plinth: 0.6 },
    // gatehouse (north-west block): two floors under a hipped roof
    { name: 'gate', box: [-526.2, 797.0, -514.2, 807.4], dormer: { w: 1.7, win: 1.0, h: 2.4, gap: 2.4, minSlope: 38, style: 'gothic' }, rows: [{ sill: 375.9, head: 377.9, w: 1.1, type: 'cross' }, { sill: 378.9, head: 380.9, w: 1.1, type: 'cross' }],
      bay: 2.6, courses: [378.4], frieze: { min: 380, h: 0.55 } },
    // the restaurant veranda along the lake (south) and the terrace west of it: retaining wall + glazing
    { name: 'veranda', box: [-532.5, 837.6, -504.0, 852.5], ymax: 383.5, glazed: true, wall: 'retaining', rows: [], frieze: null, courses: [], plinth: 0 },
    { name: 'terrace', box: [-544.5, 832.0, -529.0, 846.5], ymax: 378.5, wall: 'retaining', rows: [], frieze: null, courses: [], plinth: 0 },
    // east veranda (glass roof, flat at 377.9)
    { name: 'veranda-e', box: [-504.5, 826.0, -489.5, 849.0], ymax: 378.6, glazed: true, wall: 'retaining', rows: [], frieze: null, courses: [], plinth: 0 },
    // courtyard: lower hall walls (no windows on the courtyard side above its roof)
    { name: 'court', box: [-519.5, 801.5, -500.5, 830.5], ymax: 379.2, rows: [], frieze: null, courses: [] },
  ],
  // round towers (LOD2 cylinders are replaced) and corbelled corner turrets (échauguettes, not in LOD2)
  turrets: [
    { x: -507.3, z: 827.3, r: 2.95, yb: 378.0, yt: 390.0, apex: 399.7, roof: 'pattern', replace: 3.6, windows: 3 },
    { x: -500.9, z: 809.0, r: 1.75, yb: 378.9, yt: 388.8, apex: 394.4, roof: 'slate', replace: 2.6, windows: 2 },
    // SW and SE corners of the south wing (ouchy-1, ouchy-2): corbelled from the first floor, slate cones
    { corner: [-529.4, 835.1], dir: [-0.62, 0.79], r: 1.45, yb: 380.2, yt: 388.4, apex: 393.4, roof: 'slate', corbel: true, windows: 3 },
    { corner: [-503.3, 844.9], dir: [0.62, 0.79], r: 1.45, yb: 380.2, yt: 388.4, apex: 393.4, roof: 'slate', corbel: true, windows: 3 },
  ],
  // tall stone chimney stacks seen above the roofs (av-ouchy-1, ouchy-2)
  chimneys: [
    { x: -524.6, z: 829.2, w: 0.9, d: 0.6, top: 398.0 }, { x: -515.0, z: 832.5, w: 0.9, d: 0.6, top: 397.8 },
    { x: -508.5, z: 835.0, w: 0.9, d: 0.6, top: 397.8 }, { x: -497.4, z: 815.0, w: 0.8, d: 0.6, top: 392.6 },
    { x: -496.0, z: 823.0, w: 0.8, d: 0.6, top: 392.4 }, { x: -499.0, z: 803.4, w: 0.8, d: 0.6, top: 395.6 },
    { x: -492.6, z: 804.0, w: 0.8, d: 0.6, top: 395.6 }, { x: -520.6, z: 801.2, w: 0.7, d: 0.55, top: 387.8 },
  ],
  // keep: hand-placed openings (rubble walls, a few small windows; arcaded triplet under the cornice on each face)
  keep: { box: [-523.2, 808.6, -512.9, 819.5], top: 403.5, triplet: { sill: 399.8, head: 401.9 }, windows: [383.5, 387.5, 391.5, 395.5] },
  ivy: [
    // north and west faces of the keep (av-ouchy-1)
    { face: 'N', u0: 0.15, u1: 0.95, y0: 375.5, y1: 399.0 },
    { face: 'W', u0: 0.55, u1: 1.0, y0: 375.5, y1: 393.0 },
  ],
  // glass veranda along the west façade of the south wing (ouchy-2): on a raised terrace behind a hedge, its roof
  // just under the corbelled SW turret. Corners in plan (wall side first), terrace floor, eave, ridge.
  pavilions: [
    { poly: [[-529.0, 835.0], [-523.6, 819.8], [-527.95, 818.3], [-533.35, 833.5]], y0: 376.6, y1: 379.6, roof: 380.25, wallSide: 0 },
  ],
};

/** Former Lausanne–Ouchy railway company building, north side of Place de la Navigation (clock tower). */
export const NAVIGATION = {
  key: 'navigation',
  name: 'Place de la Navigation (clock tower)',
  ids: [2656],
  axis: 0.2163,
  wall: 'plaster',
  rows: [
    { sill: 375.0, head: 380.1, w: 2.3, type: 'arcade' },
    { sill: 381.6, head: 383.8, w: 1.2, type: 'arch', balcony: 0.3 },
    { sill: 384.9, head: 387.0, w: 1.2, type: 'plain', shutters: true },
    { sill: 388.2, head: 390.3, w: 1.2, type: 'plain', shutters: true },
    { sill: 391.5, head: 393.5, w: 1.15, type: 'plain', shutters: true },
  ],
  bay: 3.1,
  courses: [380.9, 384.2, 387.5, 390.8],
  plinth: 0.0,
  frieze: { min: 393, h: 0.9, type: 'cornice' },
  mansard: { base: 394.6, top: 400.3, setback: 2.4, exclude: [-584.0, 778.5, -573.0, 789.0] },
  dormer: { w: 1.6, win: 1.05, h: 2.5, gap: 2.2, minSlope: 55, style: 'mansard' },
  roofPattern: 'nav',
  regions: [
    { name: 'tower', box: [-583.0, 779.0, -574.0, 788.5], ymin: 403, roofPattern: 'navtower', dormer: null },
    // back courtyard buildings: plain
    { name: 'back', box: [-640, 680, -520, 768.5], rows: [
      { sill: 373.9, head: 376.3, w: 1.2, type: 'plain' }, { sill: 377.4, head: 379.6, w: 1.15, type: 'plain', shutters: true },
      { sill: 380.6, head: 382.8, w: 1.15, type: 'plain', shutters: true }, { sill: 383.8, head: 386.0, w: 1.15, type: 'plain', shutters: true },
      { sill: 387.0, head: 389.2, w: 1.15, type: 'plain', shutters: true }, { sill: 390.2, head: 392.4, w: 1.15, type: 'plain', shutters: true },
      { sill: 393.4, head: 395.4, w: 1.1, type: 'plain' }], courses: [], frieze: { min: 380, h: 0.5, type: 'cornice' }, bay: 3.0, back: true },
  ],
  turrets: [],
  chimneys: [
    { x: -596.5, z: 776.8, w: 1.0, d: 0.7, top: 403.2, brick: true }, { x: -560.5, z: 785.5, w: 1.0, d: 0.7, top: 403.0, brick: true },
    { x: -533.0, z: 770.0, w: 1.0, d: 0.7, top: 403.0, brick: true },
  ],
  clock: { x: -578.6, z: 783.6 },
  // façade west of the tower: the footprint has a notch there, so these LOD2 wall tris fail the inner-side test
  include: [[-598, 783.5, -583.5, 786.5]],
  // two-storey arched loggia with columns in the bay under the clock tower (navigation-1)
  loggia: { y0: 387.4, y1: 393.7, w: 3.6, bay: 2.9 },
  spire: { box: [-584.0, 778.5, -573.0, 789.0], y0: 403.8, top: 414.5 },
  pavilions: [],
};

/** Hôtel Beau-Rivage Palace (Ouchy): the 1861 hotel (east, white, low hipped roofs) and the 1908 Palace wing (west,
 * cream, slate mansards with dormers and taller end pavilions), the domed rotunda and the glazed half-round
 * restaurant between them, toward the lake park. Wrought-iron balconies and yellow awnings (br-* photos). */
const BR_PALACE = [-382, 657, -316, 738], BR_EAST = [-292, 657, -212, 738];
const BR_ROWS_PALACE = [
  { sill: 381.0, head: 384.7, w: 1.6, type: 'arch' },
  { sill: 385.7, head: 388.3, w: 1.3, type: 'plain', balcony: 'all', shutters: true },
  { sill: 389.2, head: 391.7, w: 1.3, type: 'plain', balcony: 'all', shutters: true },
  { sill: 392.6, head: 395.0, w: 1.25, type: 'plain', balcony: 'all', shutters: true },
  { sill: 395.9, head: 398.2, w: 1.2, type: 'plain', balcony: 'all' },
  { sill: 399.1, head: 401.0, w: 1.1, type: 'plain', balcony: 0.3 },
];
const BR_ROWS_EAST = [
  { sill: 381.2, head: 385.0, w: 1.7, type: 'arch' },
  { sill: 386.2, head: 388.7, w: 1.25, type: 'plain', balcony: 'all', shutters: true },
  { sill: 389.6, head: 392.0, w: 1.25, type: 'plain', balcony: 'all', shutters: true },
  { sill: 392.9, head: 395.2, w: 1.2, type: 'plain', balcony: 0.3, shutters: true },
  { sill: 396.1, head: 398.3, w: 1.15, type: 'plain', balcony: 0.3 },
  { sill: 399.2, head: 401.1, w: 1.05, type: 'plain' },
];
export const BEAURIVAGE = {
  key: 'beaurivage',
  name: 'Beau-Rivage Palace',
  ids: [2610],
  // 2610 has no collider footprint: select its LOD2 by a box around the whole complex (colliders.js adds one)
  rings: [[-382, 657, -212, 657, -212, 738, -382, 738]],
  axis: 0.2445,
  wall: 'plaster',
  roof: 'slate',
  rows: BR_ROWS_PALACE,
  bay: 3.0,
  courses: [385.2, 398.6],
  plinth: 0.0,
  frieze: { min: 398, h: 0.9, type: 'cornice' },
  // LOD2 draws the mansard storeys as set-back boxes: the main mansard above the cornice, and the taller mansard
  // of the two end pavilions
  mansard: [{ base: 402.58, top: 405.2, setback: 1.6 }, { base: 405.02, top: 408.4, setback: 1.3 }],
  dormer: { w: 1.5, win: 1.0, h: 2.1, gap: 2.6, minSlope: 50, style: 'mansard' },
  roofPattern: 'plain',
  regions: [
    // terrace slab toward the park (LOD2 floor of the garden level): retaining walls only
    { name: 'terrace', box: [-382, 657, -212, 738], ymax: 382.0, wall: 'retaining', rows: [], frieze: null, courses: [], plinth: 0, dormer: null, noRoof: true },
    // glazed half-round restaurant in front of the rotunda (glass roof)
    { name: 'rotunda', box: [-320, 703.5, -282, 724], ymax: 388.6, glazed: true, wall: 'retaining', rows: [], frieze: null, courses: [], plinth: 0, dormer: null },
    // the rotunda drum under the dome
    { name: 'drum', box: [-309, 696, -295, 711], ymin: 388.6, rows: [{ sill: 389.4, head: 393.2, w: 0.9, type: 'arch' }], bay: 2.2, courses: [], frieze: { min: 394, h: 0.6, type: 'cornice' }, dormer: null },
    { name: 'palace', box: BR_PALACE, rows: BR_ROWS_PALACE },
    { name: 'centre', box: [-316, 657, -292, 703.5], rows: BR_ROWS_EAST, bay: 2.9 },
    { name: 'east', box: BR_EAST, rows: BR_ROWS_EAST, bay: 2.9, courses: [385.6, 399.0], frieze: { min: 399, h: 0.8, type: 'cornice' },
      dormer: { w: 1.4, win: 0.9, h: 1.9, gap: 3.0, minSlope: 22, style: 'mansard' } },
  ],
  // collider (2610 has no footprint collider): the OSM outline of the hotel (© OpenStreetMap contributors)
  colliders: [{ ring: [-361.3, 679.9, -375.3, 683.2, -373.7, 690.0, -375.1, 690.5, -369.9, 712.0, -368.1, 711.7, -366.6, 717.0, -315.9, 704.5, -315.0, 710.4, -312.8, 710.8, -312.6, 712.8, -316.3, 716.0, -314.0, 718.6, -310.8, 720.8, -307.5, 722.4, -304.2, 722.7, -300.7, 723.2, -297.5, 722.4, -294.4, 721.5, -291.8, 719.8, -289.5, 718.2, -288.0, 716.3, -286.2, 713.8, -284.8, 710.6, -288.7, 709.0, -288.5, 706.4, -287.0, 706.2, -287.1, 704.4, -231.9, 698.5, -232.2, 693.9, -222.0, 693.0, -225.3, 666.1, -245.8, 668.1, -246.3, 663.9, -264.0, 665.2, -263.7, 669.6, -290.0, 672.0, -290.9, 667.1, -292.1, 667.3, -292.3, 666.2, -319.2, 671.1, -319.6, 669.3, -333.2, 672.7, -330.5, 683.9, -338.8, 685.9, -336.8, 693.6, -350.0, 696.5, -351.9, 689.2, -358.7, 690.7], yMax: 410 }],
  // dome on a windowed drum (the LOD2 upper drum, 391.9–395.4 m, is replaced)
  domes: [{ x: -302.05, z: 703.3, r: 5.55, yb: 391.86, y0: 395.3, apex: 401.4, sides: 16, replace: 6.3, lantern: 1.3, windows: 8 }],
  turrets: [],
  chimneys: [
    { x: -369.0, z: 690.0, w: 1.1, d: 0.7, top: 412.0 }, { x: -366.0, z: 705.0, w: 1.1, d: 0.7, top: 412.0 },
    { x: -327.0, z: 683.0, w: 1.1, d: 0.7, top: 412.0 }, { x: -324.0, z: 699.0, w: 1.1, d: 0.7, top: 412.0 },
    { x: -348.0, z: 697.0, w: 1.0, d: 0.7, top: 408.5 },
    { x: -270.0, z: 676.0, w: 0.9, d: 0.6, top: 406.6 }, { x: -245.0, z: 674.0, w: 0.9, d: 0.6, top: 406.6 },
  ],
  pavilions: [],
};

/** Hôtel d'Angleterre (Place du Port 9; 18th-century house where Byron wrote The Prisoner of Chillon in 1816):
 * part of the merged block 2667. White plaster, grey stone quoins and surrounds, grey-green louvred shutters,
 * a three-bay centre rising into an attic, red-tiled hipped roof with scrolled dormers, an iron balcony. */
const ANG_RING = [-464.9, 775.2, -464.42, 774.55, -464.54, 774.19, -458.94, 773.73, -458.81, 774.2, -432.13, 767.1, -437.02, 748.72,
  -463.71, 755.81, -463.43, 756.86, -464.9, 757.0];
export const ANGLETERRE = {
  key: 'angleterre',
  name: "Hôtel d'Angleterre",
  ids: [],
  parts: [{ id: 2667, ring: ANG_RING }],
  rings: [ANG_RING],
  axis: 0.2618,
  wall: 'plaster',
  rows: [
    { sill: 374.5, head: 377.5, w: 1.35, type: 'plain' },
    { sill: 378.7, head: 381.1, w: 1.15, type: 'plain', louvres: true },
    { sill: 381.9, head: 384.0, w: 1.1, type: 'plain', louvres: true },
    { sill: 385.9, head: 387.5, w: 1.0, type: 'plain' },
  ],
  bay: 2.5,
  courses: [378.2, 381.5],
  plinth: 0.5,
  quoins: 0.55,
  frieze: { min: 384.5, h: 0.6, type: 'cornice' },
  dormer: { w: 1.3, win: 0.8, h: 1.8, gap: 2.4, minSlope: 30, style: 'scroll' },
  roofPattern: 'plain',
  balconyAt: { y: 378.7, w: 4.6 }, // the iron balcony across the centre bays (first floor)
  regions: [],
  turrets: [],
  chimneys: [{ x: -455.0, z: 763.0, w: 0.8, d: 0.6, top: 394.0 }, { x: -441.0, z: 759.5, w: 0.8, d: 0.6, top: 394.0 }],
  pavilions: [],
};

/** Maison Panchaud (Alexandre Perregaux, the Résidence of the Angleterre): neoclassical villa with a bow front
 * toward the east, red-tiled mansard roof with dormers, grey shutters. */
export const PANCHAUD = {
  key: 'panchaud',
  name: 'Maison Panchaud',
  ids: [2652],
  axis: 0.2618,
  wall: 'plaster',
  rows: [
    { sill: 375.9, head: 378.3, w: 1.15, type: 'plain', louvres: true },
    { sill: 379.3, head: 381.6, w: 1.15, type: 'plain', louvres: true },
    { sill: 382.4, head: 384.4, w: 1.1, type: 'plain', louvres: true },
  ],
  bay: 2.5,
  courses: [378.9],
  plinth: 0.7,
  quoins: 0.5,
  frieze: { min: 384.5, h: 0.55, type: 'cornice' },
  dormer: { w: 1.2, win: 0.8, h: 1.7, gap: 2.2, minSlope: 50, style: 'mansard' },
  roofPattern: 'plain',
  regions: [],
  turrets: [],
  chimneys: [{ x: -398.5, z: 749.5, w: 0.8, d: 0.6, top: 393.0 }],
  pavilions: [],
};

/** Place du Port, west of the Angleterre (merged block 2667 west ring, the strip of its east ring west of the
 * Angleterre, and the corner house 2670): 19th-century town houses with shops and restaurant terraces on the
 * ground floor. From the photos (an-5): the narrow white house with blue-grey shutters next to the Angleterre,
 * the yellow house with teal shutters and gabled dormers, the white corner house with red shutters. */
const PORT_SHOP = { sill: 375.0, head: 377.9, w: 2.1, type: 'arch' };
const PORT_ROWS = [PORT_SHOP,
  { sill: 378.6, head: 380.5, w: 1.05, type: 'plain', louvres: true },
  { sill: 381.1, head: 382.7, w: 1.0, type: 'plain', louvres: true },
  { sill: 383.3, head: 384.9, w: 0.95, type: 'plain', louvres: true },
];
const STRIP_RING = [-473.2, 777.48, -464.9, 775.2, -464.9, 757.0, -469.61, 757.37, -470.02, 756.15, -473.2, 757.2, -473.2, 763.59,
  -468.8, 762.13, -467.6, 765.7, -469.32, 765.85, -469.18, 767.57, -473.2, 768.91];
const PORTW_RING = [-507.6, 746.64, -507.38, 746.6, -506.75, 750.07, -507.04, 750.12, -505.87, 755.15, -496.42, 752.95, -497.08, 750.12,
  -493.44, 749.51, -492.94, 752.72, -490.96, 752.11, -490.25, 755.04, -489.95, 754.94, -488.62, 760.12, -486.95, 759.62, -484.66, 768.18,
  -484.94, 768.27, -481.61, 779.28, -474.63, 777.17, -474.41, 777.89, -473.2, 777.48, -473.2, 768.91, -477.24, 770.26, -478.54, 765.38,
  -473.2, 763.59, -473.2, 757.2, -480.18, 759.53, -480.54, 758.19, -480.88, 758.26, -480.77, 752.94, -481.01, 752.97, -481.12, 748.07,
  -483.22, 748.39, -483.73, 743.47, -489.51, 744.37, -489.66, 743.41, -492.48, 743.85, -493.43, 738.26, -508.66, 740.78, -508.44, 740.75,
  -507.66, 745.05, -507.95, 745.11];
/** Clip a flat [x,z,...] ring to z >= zc (Sutherland–Hodgman, one half-plane). */
function clipZ(r, zc) {
  const out = [], n = r.length / 2;
  for (let i = 0; i < n; i++) {
    const ax = r[2 * i], az = r[2 * i + 1], bx = r[(2 * i + 2) % r.length], bz = r[(2 * i + 3) % r.length];
    const ain = az >= zc, bin = bz >= zc;
    if (ain) out.push(ax, az);
    if (ain !== bin) { const t = (zc - az) / (bz - az); out.push(Math.round((ax + (bx - ax) * t) * 100) / 100, zc); }
  }
  return out;
}
// only the quay house: the flat-roofed back block of 2667 west (z < 757) stays generic
const PORTS_RING = clipZ(PORTW_RING, 757.0);
const PORT_BASE = {
  axis: 0.2618, wall: 'plaster', bay: 2.4, plinth: 0.4, quoins: 0.45,
  frieze: { min: 381.5, h: 0.45, type: 'cornice' },
  dormer: { w: 1.1, win: 0.75, h: 1.6, gap: 2.4, minSlope: 30, style: 'mansard' },
  roofPattern: 'plain', regions: [], turrets: [], pavilions: [], nearDist: 110,
};
export const CREPERIE = {
  ...PORT_BASE, key: 'creperie', name: 'Place du Port, white house (2667 east, west strip)',
  ids: [], parts: [{ id: 2667, ring: STRIP_RING }], rings: [STRIP_RING],
  rows: PORT_ROWS, courses: [378.2],
  chimneys: [{ x: -469.5, z: 772.5, w: 0.7, d: 0.5, top: 388.6 }],
};
export const PORTW = {
  ...PORT_BASE, key: 'portw', name: 'Place du Port, yellow house (2667 west)',
  ids: [], parts: [{ id: 2667, ring: PORTS_RING }], rings: [PORTS_RING],
  rows: PORT_ROWS.slice(0, 3), courses: [378.2],
  chimneys: [{ x: -478.5, z: 773.5, w: 0.7, d: 0.5, top: 393.0 }],
};
export const CORNER = {
  ...PORT_BASE, key: 'corner', name: 'Place du Port, corner house (2670)',
  ids: [2670], rows: PORT_ROWS.slice(0, 3), courses: [378.2],
  chimneys: [{ x: -494.0, z: 767.0, w: 0.7, d: 0.5, top: 390.5 }],
};
/** Annex east of the Angleterre (2659): two storeys of pale yellow plaster, grey surrounds, red-tiled hipped roof. */
export const ANNEX = {
  ...PORT_BASE, key: 'annex', name: "Hôtel d'Angleterre annex (2659)",
  ids: [2659], axis: 0.2618, quoins: 0.4, nearDist: 100,
  rows: [{ sill: 375.3, head: 377.9, w: 1.2, type: 'plain' }, { sill: 378.9, head: 381.2, w: 1.1, type: 'plain' }],
  courses: [378.4], frieze: { min: 381.0, h: 0.45, type: 'cornice' },
  dormer: { w: 1.0, win: 0.7, h: 1.4, gap: 3.0, minSlope: 30, style: 'mansard' },
  chimneys: [{ x: -428.0, z: 754.0, w: 0.7, d: 0.5, top: 386.0 }],
};

export const BUILDINGS = [CHATEAU, NAVIGATION, BEAURIVAGE, ANGLETERRE, PANCHAUD, CREPERIE, PORTW, CORNER, ANNEX];
