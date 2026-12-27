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
  // Street side, front by front (report 121): read off two photos (2014 and February 2026) with cameras fitted to the
  // roof corners of the laser of 2025; the two photos agree within 0.3 m. u = metres from `from` toward `to`.
  // windows: [u, sill, width, height, type, flags]; dormers: [u, foot, width, height, style, window]
  fronts: [
    // the entrance between the two houses is drawn whole by src/world/hero-ouchy/chateau.js
    { name: 'link', from: [-501.8, 801.1], to: [-514.7, 799.6], drop: true },
    // north-west house, street front: coupled, single and coupled windows, three slits below; its gable is in chateau.js
    { name: 'gate-n', from: [-514.6, 799.0], to: [-524.8, 797.9], courses: [377.8], eave: 0.42, plinth: 0,
      windows: [[2.15, 378.75, 0.62, 1.68, 'plain', 0], [3.02, 378.75, 0.62, 1.68, 'plain', 0], [5.1, 378.75, 0.78, 1.68, 'plain', 0],
        [7.05, 378.75, 0.66, 1.68, 'plain', 0], [7.95, 378.75, 0.66, 1.68, 'plain', 0],
        [2.65, 376.0, 0.27, 1.15, 'slit', 0], [5.1, 376.0, 0.45, 1.15, 'slit', 0], [7.52, 376.0, 0.27, 1.15, 'slit', 0]] },
    { name: 'gate-w', from: [-524.8, 797.9], to: [-525.7, 805.3], courses: [377.8], eave: 0.42, plinth: 0,
      windows: [[1.55, 378.85, 0.48, 1.65, 'plain', 0], [2.17, 378.85, 0.48, 1.65, 'plain', 0], [2.79, 378.85, 0.48, 1.65, 'plain', 0],
        [4.5, 378.85, 0.48, 1.65, 'plain', 0], [5.12, 378.85, 0.48, 1.65, 'plain', 0], [5.74, 378.85, 0.48, 1.65, 'plain', 0],
        ...[1.5, 2.1, 2.7, 4.6, 5.2, 5.8].map((u) => [u, 376.1, 0.36, 1.25, 'slit', 0])],
      dormers: [[3.3, 381.6, 1.5, 1.35, 'gothic', 0.8]] },
    { name: 'gate-e', from: [-514.6, 799.0], to: [-515.5, 806.4], courses: [], eave: 0.42, plinth: 0,
      windows: [[1.6, 379.2, 0.5, 1.3, 'plain', 0], [3.4, 379.2, 0.5, 1.3, 'plain', 0]], dormers: [[3.5, 381.6, 1.5, 1.35, 'gothic', 0.8]] },
    // north-east house: three axes on the street, two toward the court; a stone dormer between two chimneys, timber ones beside
    { name: 'ne-n', from: [-501.8, 800.7], to: [-489.3, 801.9], courses: [377.8], eave: 0.45, plinth: 0,
      windows: [...[2.35, 5.45, 8.5].flatMap((u) => [[u, 378.75, 1.05, 2.3, 'plain', 0], [u, 382.35, 1.0, 1.98, 'plain', 1]]),
        [2.4, 376.0, 0.45, 1.35, 'slit', 0], [5.45, 376.0, 1.15, 1.35, 'plain', 0], [8.6, 376.0, 0.45, 1.35, 'slit', 0]],
      dormers: [[6.2, 385.8, 1.7, 2.35, 'gothic', 1.05], [2.8, 386.5, 1.25, 1.75, 'timber', 0.7], [9.6, 386.5, 1.25, 1.75, 'timber', 0.7]] },
    { name: 'ne-w', from: [-501.8, 800.7], to: [-502.4, 807.7], courses: [], eave: 0.45, plinth: 0,
      windows: [[1.75, 379.15, 1.25, 1.95, 'plain', 0], [5.0, 379.15, 1.0, 2.05, 'plain', 0], [1.75, 382.6, 1.15, 1.75, 'plain', 1], [5.0, 382.6, 1.0, 1.8, 'plain', 1]],
      dormers: [[3.45, 385.8, 1.45, 2.3, 'gothic', 0.85]] },
    // Lake wing: dormers and chimneys where the laser has them, storeys after photos of 2017-2019; its ground floor and the east wing's
    // windows are guessed. Under the parapet runs a corbel table (`frieze` = its upper edge).
    ...[{ name: 'lake-w', from: [-529.4, 835.1], to: [-524.8, 822.8], us: [3.0, 6.8, 10.2], ground: 376.9 }, { name: 'lake-e', from: [-498.7, 832.6], to: [-503.3, 844.9], us: [2.75, 6.4, 10.1] }].map((f) => ({
      ...f, courses: [383.3], eave: 0, frieze: 386.95, plinth: 0,
      windows: f.us.flatMap((u, i) => [[u, 384.15, 1.05, 1.8, 'plain', 0], [u, 380.15, 1.25, 2.6, 'cross', f.ground && i === 1 ? 69 : 1], ...(f.ground ? [[u, f.ground, 1.1, 1.9, 'plain', 0]] : [])]),
      dormers: [[f.us[0], 387.2, 1.25, 2.3, 'gothic', 0.65], [f.us[1], 387.2, 1.75, 2.9, 'gothic', 1.15], [f.us[2], 387.2, 1.25, 2.3, 'gothic', 0.65],
        [(f.us[0] + f.us[1]) / 2, 390.0, 1.0, 1.35, 'timber', 0.5, -1.75], [(f.us[1] + f.us[2]) / 2, 390.0, 1.0, 1.35, 'timber', 0.5, -1.75]] })),
    { name: 'lake-s', from: [-503.3, 844.9], to: [-529.4, 835.1], courses: [], eave: 0, frieze: 386.95, plinth: 0, spans: [[0, 7.8], [19.25, 27.9]],
      windows: [[3.4, 384.15, 1.1, 1.8, 'plain', 0], [6.3, 384.15, 0.9, 1.8, 'plain', 0], [21.2, 384.15, 0.9, 1.8, 'plain', 0], [23.7, 384.15, 1.1, 1.8, 'plain', 0]],
      dormers: [[3.4, 387.2, 1.75, 2.9, 'gothic', 1.15], [23.7, 387.2, 1.75, 2.9, 'gothic', 1.15], [6.4, 390.0, 1.0, 1.35, 'timber', 0.5, -1.75], [20.9, 390.0, 1.0, 1.35, 'timber', 0.5, -1.75]] },
    { name: 'lake-m', from: [-510.6, 841.7], to: [-521.3, 837.6], courses: [], eave: 0, frieze: 386.95, plinth: 0, // set back 0.4 m between the two ends
      windows: [[1.7, 384.15, 1.0, 1.8, 'plain', 0], [5.25, 384.15, 0.7, 1.8, 'plain', 0], [6.2, 384.15, 0.7, 1.8, 'plain', 0], [9.9, 384.15, 1.0, 1.8, 'plain', 0]],
      dormers: [[1.7, 387.2, 1.25, 2.3, 'gothic', 0.65], [5.75, 387.2, 1.75, 2.9, 'gothic', 1.15], [9.95, 387.2, 1.25, 2.3, 'gothic', 0.65]] },
    { name: 'east', from: [-491.8, 808.7], to: [-499.1, 832.5], courses: [380.0], eave: 0.4, plinth: 0,
      windows: [2.4, 5.8, 9.2, 12.4, 15.6, 19.0, 22.4].flatMap((u) => [[u, 376.9, 1.1, 2.1, 'plain', 0], [u, 380.7, 1.05, 1.9, 'plain', 0], [u, 383.4, 0.95, 1.6, 'plain', 0]]),
      dormers: [[12.4, 385.6, 2.3, 3.0, 'gothic', 1.2], ...[2.4, 5.8, 9.2, 15.6, 19.0, 22.4].map((u) => [u, 386.3, 1.2, 1.55, 'timber', 0.65])] },
  ],
  kicks: [[389.82, 4.4], [391.44, 4.9]], // roofs that go on steeper above this height: metres of slope below it (tile rows count on)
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
    // stair turret of the court: octagonal, centre and eave from the laser (tip 399.9 at -506.9, 827.3)
    { x: -507.0, z: 827.3, r: 2.7, yb: 378.0, yt: 390.4, apex: 399.7, roof: 'pattern', replace: 3.6, windows: 0, sides: 8,
      lights: [[-1.96, 387.1, 0.8, 1.7], [-1.18, 388.2, 0.75, 1.7], [-1.18, 383.9, 0.8, 1.15], [-2.75, 385.0, 0.6, 1.4], [-0.39, 385.6, 0.6, 1.4]] },
    { x: -500.9, z: 809.0, r: 1.75, yb: 378.9, yt: 388.8, apex: 395.2, roof: 'slate', replace: 2.6, windows: 0, plain: true, lights: [[-2.3, 382.6, 0.35, 1.9], [-2.3, 387.0, 0.2, 0.9]] },
    // the corner turret of the lake wing: only the south-east corner has one (laser, photos); it rises 3 m over the eaves
    { corner: [-503.3, 844.9], dir: [0.62, 0.79], r: 1.25, yb: 381.9, yt: 390.6, apex: 395.6, roof: 'slate', corbel: true, plain: true, windows: 0, mid: 387.0,
      lights: [[0.9, 389.0, 0.32, 0.95], [0.0, 389.0, 0.32, 0.95], [1.9, 389.0, 0.32, 0.95], [0.35, 384.3, 0.4, 1.5], [1.5, 384.3, 0.4, 1.5]] },
  ],
  // stone chimney stacks: place and top from the laser of 2025
  chimneys: [
    // north-east house: beside its two stone dormers, and the long stack behind
    { x: -497.2, z: 801.75, w: 0.62, d: 0.62, top: 390.6 }, { x: -493.4, z: 802.1, w: 0.62, d: 0.62, top: 390.6 },
    { x: -501.15, z: 802.4, w: 0.62, d: 0.62, top: 390.6 }, { x: -501.65, z: 805.8, w: 0.62, d: 0.62, top: 390.6 },
    { x: -493.7, z: 808.2, w: 1.9, d: 0.65, top: 393.4, stack: true },
    // the gable of the north-west house stands between these two
    { x: -518.72, z: 799.0, w: 0.6, d: 0.6, top: 386.3, foot: 383.4 }, { x: -520.65, z: 798.8, w: 0.6, d: 0.6, top: 386.3, foot: 383.4 },
    // east wing and south wing
    { x: -496.5, z: 818.1, w: 1.0, d: 0.75, top: 392.5 }, { x: -499.5, z: 824.7, w: 0.8, d: 0.6, top: 393.0 },
    { x: -499.8, z: 832.5, w: 0.85, d: 0.8, top: 392.4 }, { x: -503.5, z: 824.9, w: 0.9, d: 0.8, top: 392.3 },
    { x: -518.5, z: 828.3, w: 1.1, d: 0.8, top: 394.9 }, { x: -520.7, z: 834.1, w: 1.1, d: 0.8, top: 395.5 },
    { x: -508.6, z: 838.7, w: 1.0, d: 0.7, top: 395.0 }, { x: -521.4, z: 836.3, w: 0.8, d: 0.8, top: 392.2 },
    { x: -513.7, z: 839.8, w: 0.8, d: 0.8, top: 391.7 }, { x: -509.3, z: 840.5, w: 0.9, d: 0.8, top: 392.3 },
    { x: -526.6, z: 828.9, w: 0.7, d: 0.7, top: 392.0 }, { x: -518.2, z: 838.8, w: 0.7, d: 0.7, top: 391.7 },
  ],
  // keep, face by face: [u from the left corner as one looks at it (share of the width), sill, width, height, type].
  // North: photos of 2014 and 2026; west: photo of 2020. East and south: guessed after the north face.
  keep: { box: [-523.2, 808.6, -512.9, 819.5], top: 403.5, faces: {
    N: [[0.375, 400.5, 0.72, 1.35, 'arch'], [0.47, 400.5, 0.72, 1.35, 'arch'], [0.565, 400.5, 0.72, 1.35, 'arch'], [0.3, 397.2, 0.6, 1.2, 'slit'], [0.31, 393.9, 0.6, 1.3, 'slit'],
      [0.31, 390.6, 0.6, 1.1, 'slit'], [0.31, 387.6, 0.9, 1.7, 'arch'], [0.3, 384.2, 0.6, 2.0, 'arch'], [0.37, 384.2, 0.6, 2.0, 'arch']],
    W: [[0.3, 400.5, 0.62, 1.3, 'arch'], [0.4, 400.5, 0.62, 1.3, 'arch'], [0.5, 400.5, 0.62, 1.3, 'arch'], [0.6, 400.5, 0.62, 1.3, 'arch'], [0.7, 400.5, 0.62, 1.3, 'arch'],
      [0.44, 397.4, 0.75, 1.7, 'arch'], [0.545, 397.4, 0.75, 1.7, 'arch'], [0.37, 390.6, 0.35, 1.1, 'slit'], [0.46, 384.0, 0.6, 2.1, 'arch'], [0.54, 384.0, 0.6, 2.1, 'arch']],
    E: [[0.4, 400.5, 0.72, 1.35, 'arch'], [0.5, 400.5, 0.72, 1.35, 'arch'], [0.6, 400.5, 0.72, 1.35, 'arch'], [0.5, 396.4, 0.6, 1.2, 'slit'], [0.5, 392.0, 0.6, 1.2, 'slit']],
    S: [[0.4, 400.5, 0.72, 1.35, 'arch'], [0.5, 400.5, 0.72, 1.35, 'arch'], [0.6, 400.5, 0.72, 1.35, 'arch'], [0.5, 396.4, 0.6, 1.2, 'slit']],
  } },
  // ivy as in February 2026: cut back, only the foot of the north face, denser at its west corner
  ivy: [
    { face: 'N', u0: 0.22, u1: 0.55, y0: 379.5, y1: 393.5 },
    { face: 'N', u0: 0.6, u1: 0.99, y0: 379.5, y1: 390.5 },
  ],
  pavilions: [], // (a glass veranda along the west front was a mistake: cars park there, the laser of 2025 has nothing but them)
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
    // floors of the laser of 2025 (slabs at 384.1 and 387.6), round heads under the eaves (photos); the front to the square is drawn in src/world/hero-ouchy/navigation.js
    { sill: 381.1, head: 383.1, w: 1.2, type: 'plain', shutters: true },
    { sill: 384.5, head: 386.5, w: 1.2, type: 'plain', shutters: true, balcony: 0.3 },
    { sill: 388.0, head: 390.0, w: 1.2, type: 'plain', shutters: true, balcony: 0.3 },
    { sill: 391.3, head: 393.2, w: 1.15, type: 'arch', balcony: 0.3 },
  ],
  bay: 3.1,
  courses: [380.5],
  plinth: 0.0,
  frieze: { min: 393, h: 0.9, type: 'cornice' },
  mansard: { base: 394.6, top: 400.3, setback: 2.4, exclude: [-584.0, 778.5, -573.0, 789.0] },
  dormer: { w: 1.6, win: 1.05, h: 2.5, gap: 2.2, minSlope: 55, style: 'mansard' },
  roofPattern: 'nav',
  regions: [
    { name: 'tower', box: [-583.0, 779.0, -574.0, 788.5], ymin: 403, roofPattern: 'navtower', dormer: null },
    // the low yellow house beside it (Place de la Navigation 8): shops, two floors and a half with shutters
    { name: 'riviera', box: [-622, 765, -596.9, 782], bay: 2.9, courses: [377.9], frieze: { min: 386.6, h: 0.4, type: 'cornice' }, dormer: null, rows: [
      { sill: 374.9, head: 377.4, w: 1.7, type: 'plain' }, { sill: 378.4, head: 380.2, w: 1.1, type: 'plain', louvres: true }, { sill: 381.6, head: 383.6, w: 1.1, type: 'plain', louvres: true }, { sill: 384.9, head: 386.4, w: 1.05, type: 'plain', louvres: true }] },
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
// floors of the laser of 2025 (slabs at 387.8, 391.55 and 395.3, cornice at 399.6); the lake front is drawn in src/world/hero-ouchy/beaurivage.js
const BR_ROWS_EAST = [
  { sill: 381.6, head: 385.6, w: 1.5, type: 'plain' },
  { sill: 388.3, head: 390.6, w: 1.2, type: 'plain' },
  { sill: 392.0, head: 394.1, w: 1.2, type: 'plain' },
  { sill: 395.7, head: 397.7, w: 1.15, type: 'plain' },
  { sill: 400.35, head: 401.75, w: 1.05, type: 'plain' },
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
    { name: 'east', box: BR_EAST, rows: BR_ROWS_EAST, bay: 2.9, courses: [387.4], frieze: { min: 399, h: 0.8, type: 'cornice' }, dormer: null },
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
// its party wall to the Crêperie, north to south (the row at the Place du Port, port.js, stands against it)
const ANG_WEST = [-463.43, 756.86, -461.3, 764.8, -460.6, 767.4, -458.88, 773.74];
const ANG_RING = [...ANG_WEST, -458.81, 774.2, -432.13, 767.1, -437.02, 748.72, -463.71, 755.81];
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

/** Maison Panchaud (Alexandre Perregaux, the Résidence of the Angleterre): drawn whole in src/world/hero-ouchy/panchaud.js. */
export const PANCHAUD = {
  key: 'panchaud', name: 'Maison Panchaud', model: 'panchaud', nearDist: 120, ids: [2652], center: [-396.7, 747.5], radius: 14,
};

/** Place du Port, west of the Angleterre: the houses are drawn one by one in src/world/hero-ouchy/port.js. Here only what they
 * replace: the corner block (found by a point in it) and the parts of the hotel's block up to the party walls. The rings go
 * well past the free walls, and 0.15 m past the party wall in the north, so nothing of the survey stays on the line. */
export const PORT = {
  key: 'port', name: 'Place du Port, the row west of the Angleterre', model: 'port', nearDist: 120,
  at: [[-494, 768]],
  parts: [
    { at: [-479, 772], ring: [-487.5, 759.75, -487.42, 759.27, -480.35, 757.7, -473.2, 755.2, -473.2, 780.6, -483, 781.6, -486.6, 768.2] },
    { at: [-468, 773], ring: [-481.2, 758.2, -470.0, 754.9, -463.45, 755.9, ...ANG_WEST, -458.6, 777, -475, 781, -475, 765] },
  ],
  center: [-481.8, 767.8], radius: 27,
};
/** Annex east of the Angleterre (2659): two storeys of pale yellow plaster, grey surrounds, red-tiled hipped roof. */
export const ANNEX = {
  key: 'annex', name: "Hôtel d'Angleterre annex (2659)", ids: [2659],
  axis: 0.2618, wall: 'plaster', bay: 2.4, plinth: 0.4, quoins: 0.4, nearDist: 100, roofPattern: 'plain', regions: [], turrets: [], pavilions: [],
  rows: [{ sill: 375.3, head: 377.9, w: 1.2, type: 'plain' }, { sill: 378.9, head: 381.2, w: 1.1, type: 'plain' }],
  courses: [378.4], frieze: { min: 381.0, h: 0.45, type: 'cornice' },
  dormer: { w: 1.0, win: 0.7, h: 1.4, gap: 3.0, minSlope: 30, style: 'mansard' },
  chimneys: [{ x: -428.0, z: 754.0, w: 0.7, d: 0.5, top: 386.0 }],
};

export const BUILDINGS = [CHATEAU, NAVIGATION, BEAURIVAGE, ANGLETERRE, PANCHAUD, PORT, ANNEX];
