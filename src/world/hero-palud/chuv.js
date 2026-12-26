// Centre hospitalier universitaire vaudois, main building (w19): the slab of 1982 with its eleven balconies of exposed aggregate concrete, the lower wings and terraces round it,
// the main entrance under three barrel roofs. Owner: hero-palud. The long building on the Rue du Bugnon that belongs to the same surveyed block is bugnon44.js.
// Plan and heights: laser survey of 2025. Rhythm of the west and north fronts: a free photo of 2025 rectified on the measured corners (bays of 7.38 m, storeys of 3.2 m,
// bands of 1.25 m); south front, main block, podium, south wing, colours: free photos. No photo shows the east front of the slab and the wing behind it: rhythm of the west front, plain wing.
import { subFrame, box, planeFan, rectOutline, revolve, rgb } from './geom.js';
import { world, face, windows, deck, sides, rect, ledge, rail, blockOf, PANEL, WIN, LOUVRE, BEDS } from './facade.js';
import { GLASS, DARK } from './kit.js';

export const BH = {
  // slab: walls; the balconies stand out by `out`
  slab: [[709.9, -1129.6], [740.0, -1129.6], [740.0, -1203.8], [732.9, -1203.8], [732.9, -1255.4], [702.75, -1255.4], [702.75, -1178.0], [709.9, -1178.0]],
  out: 0.65, foot: 581.2, top: 621.45, band: { y: 617.5, h: 1.25, pitch: 3.2, n: 11, rail: 0.8 },
  plant: { top: 625.2, screen: 626.35, mast: [726.6, -1181.4, 641] }, podium: 581.35,
  entrance: { x: [665.1, 677.4], z: [-1257.3, -1243.6], spring: 580.45, rise: 1.2, floor: 576.05, drum: [671.2, -1250.2, 2.5], posts: [667.1, 671.2, 675.3].flatMap((x) => [-1255.2, -1246].map((z) => [x, z])) },
  skylight: { r: [703, 741, -1263.4, -1258.6], y0: 575.5, y1: 576.55 },
};
export const K = {
  agg: rgb('#857c6f'), panel: rgb('#aba69c'), white: rgb('#cfcec9'), plain: rgb('#a9a59c'), concrete: rgb('#99948a'), louvre: rgb('#5c443a'), glass: rgb('#40535c'), gravel: rgb('#a8a297'), roofGrey: rgb('#8b8983'),
  sedum: rgb('#7a7355'), grass: rgb('#6c7142'), beds: rgb('#a29a86'), steel: rgb('#b9bcbc'), coping: rgb('#c9c9c4'), green: rgb('#1f5a4a'), vault: rgb('#b1a98a'), red: rgb('#b5322a'), dark: rgb('#2b2d2e'), box: rgb('#9a9d9d'),
};
const WINW = 7.38;

/** The slab with balconies, plant and mast. */
function slab(ctx) {
  const { B, near } = ctx, F = world(), S = sides(F, BH.slab), { y: by, h, pitch, n, rail: hr } = BH.band, d = BH.out;
  // groups of windows along a side: [from, to, number], metres from the corner of the wall
  const pairs = (a, m) => Array.from({ length: m }, (_, i) => [a + i * WINW, a + i * WINW + 5.0, 2]);
  const G = [
    [[8.0, 14.0, 5], [15.9, 21.9, 5]], pairs(1.7, 10), [[1.5, 5.6, 2]], pairs(2.2, 6),
    [[9.3, 15.3, 5], [16.7, 22.6, 5]], [...pairs(2.2, 7), [53.4, 74.7, 17]], [[1.5, 5.6, 2]], pairs(1.5, 6),
  ];
  S.forEach((side, i) => {
    const { F: Q, L } = side; face(ctx, Q, 0, L, BH.foot - 1, BH.top, 0, K.panel, PANEL);
    for (let k = 0; k < n; k++) {
      const y = by - k * pitch; ledge(ctx, side, y - h, y, d, K.agg); if (near) rail(ctx, side, y, y + hr, d - 0.08, K.steel);
      if (near && k < n - 1) for (const [a, b, m] of G[i]) windows(ctx, Q, a, b, y - pitch + 0.05, y - h - 0.08, 0.03, m, K.panel);
    }
    if (!near) for (const [a, b, m] of G[i]) windows(ctx, Q, a, b, by - h - 0.08 - (n - 1) * pitch, by - h - 0.08, 0.08, m, K.panel, WIN, n - 1);
    // edge of the roof
    B.use('stone'); B.pat = 0; box(B, Q, 0, L, BH.top - 0.35, BH.top + 0.05, -0.3, 0.2, K.coping, 'ftbd');
    if (near) rail(ctx, { ...side, e0: 0, e1: 0 }, BH.top, BH.top + 1.15, -0.9, K.steel, 3.0);
  });
  // attic: ribbon in the north, louvres in the west, open loggias in the south
  const [N, W, W2, SO] = [S[4], S[5], S[7], S[0]], slot = (Q, a, b, y0, y1) => { B.F = Q; B.use('paint'); B.pat = 0; planeFan(B, Q, rectOutline(a, b, y0, y1), 0.03, DARK); };
  windows(ctx, N.F, 9.3, 14.9, 618.4, 619.9, 0.03, 5, K.panel); windows(ctx, N.F, 16.5, 22.0, 618.4, 619.9, 0.03, 5, K.panel);
  slot(W.F, 11.4, 12.4, 618.2, 619.1); slot(W.F, 12.6, 13.6, 618.2, 619.1); slot(W2.F, 41.7, 45.6, 618.7, 620.3); slot(SO.F, 9.6, 21.6, 618.7, 620.3); slot(W2.F, 14.5, 17.5, 618.4, 619.4);
  for (const r of [[702.75, 732.9, -1255.4, -1203.8], [702.75, 740, -1203.8, -1178], [709.9, 740, -1178, -1129.6]]) deck(ctx, F, rect(r), BH.top - 0.15, K.gravel);
  // plant on the roof: brown louvres round machines, two closed rooms, a white hall
  const t = BH.plant.top, y0 = BH.top - 0.15, room = (r, y1, col, pat = LOUVRE, roof = K.roofGrey) => { for (const { F: Q, L } of sides(F, rect(r))) face(ctx, Q, 0, L, y0, pat === LOUVRE ? BH.plant.screen : y1, 0, col, pat); deck(ctx, F, rect(r), y1, roof); };
  for (const r of [[708.5, 732.5, -1204.4, -1184], [712.8, 722.2, -1230.6, -1217.8], [719.3, 723.2, -1214.5, -1204.4], [726.5, 730.6, -1184, -1170.8], [720.3, 730.6, -1174.4, -1171.6], [720.3, 728.6, -1164.6, -1155.8]]) room(r, t, K.louvre);
  room([731.4, 738.1, -1180.2, -1158], 624.3, K.white, 0, K.white);
  for (const [a, b] of [[[710.3, -1204.4], [710.3, -1243.9]], [[710.3, -1243.9], [726, -1243.9]], [[726, -1243.9], [726, -1204.4]], [[717.5, -1144.2], [717.5, -1182.6]], [[738.2, -1144.2], [717.5, -1144.2]], [[738.2, -1158], [738.2, -1144.2]]]) { const Q = subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]); face(ctx, Q, 0, Math.hypot(b[0] - a[0], b[1] - a[1]), y0, BH.plant.screen, 0, K.louvre, LOUVRE); }
  B.F = F; B.use('paint'); box(B, F, 712, 724.4, y0, 624.5, -1245.6, -1239.8, K.box, 'fblrt'); box(B, F, 720.4, 725.4, y0, 626.3, -1238.5, -1233.4, K.box, 'fblrt'); box(B, F, 721.5, 725.5, y0, 624.6, -1152.5, -1147, K.box, 'fblrt');
  const [mx, mz, my] = BH.plant.mast; // lattice mast, red and white
  for (let i = 0, m = 7, h = (my - 2.4 - t) / m; i < m; i++) box(B, F, mx - 0.27, mx + 0.27, t + h * i, t + h * (i + 1), mz - 0.27, mz + 0.27, i % 2 ? K.coping : K.red, near ? 'fblr' : 'fr');
  box(B, F, mx - 0.05, mx + 0.05, my - 2.4, my, mz - 0.05, mz + 0.05, K.steel, 'fr'); if (near) for (const y of [t + 5, t + 9.5]) for (const [dx, dz] of [[-0.55, 0], [0.55, 0.1], [0, 0.55]]) box(B, F, mx + dx - 0.16, mx + dx + 0.16, y, y + 2, mz + dz - 0.1, mz + dz + 0.1, K.coping, 'fblrt');
}

/** Everything lower than the slab, as blocks: [x0, x1, z0, z1], height, layers from the top. */
function wings(ctx) {
  const F = world(), col = K, agg = ['agg', 2.45], win = (h, o) => ['win', h, o], strip = (h, o) => ['strip', h, o], panel = ['panel', 9], blk = (r, y0, top, layers, roof, o = {}) => blockOf(ctx, F, { r, y0, top, layers, roof, col, ...o });
  const gravel = { col: K.gravel }, grass = { col: K.grass }, beds = { col: K.beds, pat: BEDS }, bedsZ = { ...beds, along: 'z' }, P = BH.podium;
  const base = [agg, win(1.95, { n: 4, w: 1.2, gap: 1.4 }), panel];
  // podium under the slab, its north-east front with the tall panes of the emergency hall; south part with two storeys above the avenue
  blk([694.9, 745.3, -1257.9, -1187.4], 573, P, base, { ...gravel, y: 581.2 }, { skip: [0], on: { 2: [agg, ['panel', 9]] } });
  { const [, , N] = sides(F, rect([694.9, 745.3, -1257.9, -1187.4])); windows(ctx, N.F, 0.8, 27.2, 576.1, 578.75, 0.03, 13, K.panel, 10); windows(ctx, N.F, 29.2, 36.8, 577, 578.6, 0.03, 6, K.panel); windows(ctx, N.F, 38.2, 48.6, 577, 578.6, 0.03, 8, K.panel); face(ctx, N.F, 27.3, 29.1, 576.05, 578.75, 0.04, K.dark, 0); }
  // (south of z -1156.4 it reaches no further than the slab: beside it lies the lower terrace)
  blk([697.5, 745.3, -1187.4, -1156.4], 566, P, [agg, win(2.1), agg, win(1.9), panel], gravel, { skip: [2] });
  blk([709.3, 741, -1156.4, -1124], 566, P, [agg, win(2.1), agg, win(1.9), panel], gravel, { skip: [2] });
  blk([687.5, 741, -1156.4, -1115.6], 560, 576.35, [agg, win(1.9), agg, win(1.9), panel], bedsZ, { skip: [2] });
  // main block with its two terraces
  blockOf(ctx, F, { plan: [[637.6, -1187.4], [694.9, -1187.4], [694.9, -1240.3], [632.1, -1240.3], [632.1, -1204.4], [637.6, -1204.4]], col, y0: 570, top: P + 0.05, layers: base, roof: grass, skip: [0, 1], on: { 2: [agg, ['panel', 9]] } });
  { const [, , N] = sides(F, rect([632.1, 694.9, -1240.3, -1187.4])); for (const [a, b, n] of [[1.5, 6.5, 4], [8, 14, 5], [33.5, 39.7, 5], [41.1, 47.3, 5], [48.7, 54.9, 5]]) windows(ctx, N.F, a, b, 577, 578.6, 0.03, n, K.panel); }
  const five = { n: 5, w: 1.28, gap: 1.1 };
  blk([644.6, 690.4, -1226.7, -1187.5], P - 0.3, 589.05, [['agg', 1.6], win(1.85, five), ['agg', 1.6], panel], gravel, {});
  blk([644.7, 691, -1219.5, -1193.9], 588.9, 595.65, [['panel', 2.3], ['agg', 1.5], win(2.8, { ...five, sill: 0.9 })], { col: K.roofGrey }, { coping: K.green });
  blk([690.4, 702.8, -1204.7, -1187.5], P - 0.3, 589.05, [['agg', 1.6], panel], gravel, { skip: [3, 1] }); blk([691, 702.8, -1204.7, -1193.9], 588.9, 592.2, [['agg', 1.5], panel], gravel, { skip: [3, 1] });
  // T-shaped terrace house with rounded corners, planted roofs round it
  blk([637.5, 709.9, -1187.5, -1165], 566, P, [agg, panel], bedsZ, { skip: [2] });
  const rounded = ([x0, x1, z0, z1], r, n = ctx.near ? 5 : 2) => [[x0 + r, z1 - r, 90], [x1 - r, z1 - r, 0], [x1 - r, z0 + r, -90], [x0 + r, z0 + r, -180]].flatMap(([x, z, a]) => Array.from({ length: n + 1 }, (_, k) => { const t = ((a + (a === 90 ? 90 : 90) - (90 * k) / n) * Math.PI) / 180; return [x + r * Math.cos(t), z + r * Math.sin(t)]; }));
  const white = [['slab', 1.5], ['panel', 1.6, { col: K.dark }], ['slab', 9]];
  for (const r of [[622.6, 704.6, -1171, -1156.5], [673, 704.6, -1175.6, -1168], [663.7, 673, -1187.6, -1170]]) blockOf(ctx, F, { r, y0: 566, top: r[0] === 673 ? 585.49 : 585.5, layers: white, roof: { col: K.sedum, y: 585.12 }, col });
  blk([622.6, 709.9, -1156.5, -1154.4], 566, 579.1, [['slab', 0.35], ['glass', 2.4], ['slab', 9]], { col: K.white }, { skip: [2] });
  // west and south terraces
  blk([608.6, 637.6, -1181.6, -1152.4], 564, 576.45, [['slab', 1.3], strip(1.7), ['slab', 1.6], strip(1.7), ['slab', 9]], beds);
  blk([637.6, 709.9, -1156.4, -1152.4], 566, 576.35, [['slab', 1.3], strip(1.7), ['slab', 9]], beds, { skip: [2] });
  blk([620.8, 622.6, -1169.6, -1154.4], 566, 578.9, [['slab', 9]], gravel); blk([598.8, 608.6, -1181.6, -1173.8], 562, 576.3, [['slab', 9]], gravel); blk([560.4, 565.3, -1168.2, -1163.8], 560, 570.55, [['slab', 9]], gravel); blk([620.8, 627.4, -1132.2, -1129.6], 577, 578, [['panel', 9]], gravel);
  blk([602.4, 608.6, -1181.6, -1149], 562, 572.6, [['slab', 1.3], strip(1.7), ['slab', 9]], beds, { skip: [1] });
  blk([565.3, 575, -1181, -1156.5], 560, 572, [['slab', 1.3], strip(1.7), ['slab', 9]], beds); blk([575, 602.4, -1181, -1156.5], 560, 568.25, [['slab', 9]], bedsZ, { skip: [1, 3] }); blk([555.5, 565.3, -1181, -1122.4], 556, 568.45, [['slab', 1.3], strip(1.7), ['slab', 1.6], strip(1.7), ['slab', 9]], beds);
  blk([565.2, 631.2, -1156.5, -1122.5], 556, 577.2, [['slab', 9]], beds); blk([569.8, 600, -1146.1, -1125.2], 577, 580.5, [['panel', 9, { col: K.dark }]], { col: K.beds, pat: BEDS });
  // new south wing: white bands and dark strips round the corner
  blockOf(ctx, F, { plan: rounded([637.5, 682.3, -1147, -1115.6], 3), y0: 558, top: 576.9, layers: [['slab', 2.4], ['glass', 1.7, { w: 2.4, col: K.dark }], ['slab', 2.4], ['glass', 1.7, { w: 2.4, col: K.dark }], ['slab', 9]], roof: { col: K.beds, pat: BEDS, y: 576.35 }, col });
  blk([631.2, 687.5, -1152.4, -1115.7], 556, 568.4, [['slab', 9]], gravel); blk([682.3, 687.5, -1147, -1120], 556, 572.8, [['slab', 9]], gravel, { skip: [1, 3] });
  blk([602.6, 630.6, -1122.5, -1111.2], 552, 567.7, [['plain', 9, { col: K.concrete }]], gravel); blk([603, 631.2, -1111.2, -1100.8], 552, 563.8, [['plain', 9, { col: K.concrete }]], gravel);
  // north-west corner by the yard
  blk([616.4, 632.2, -1240.7, -1225.4], 569, 581.85, base, { col: K.sedum }); blk([625, 632.6, -1235.4, -1228.4], 581, 583.8, [['panel', 9]], gravel); blk([632, 637.6, -1204.4, -1181.5], 562, 580.3, [['panel', 9]], gravel);
  // wing behind the slab (no photo: bands and panels as elsewhere, few windows)
  const flat = { col: K.gravel, y: 585.0 }, east = [['agg', 1.6], win(1.7, five), ['agg', 1.5], win(1.7, five), panel];
  blk([740, 770.4, -1203.4, -1181.5], 572, 585.75, east, flat, { skip: [3] }); blk([740, 778.2, -1188.4, -1148.6], 572, 585.75, east, flat, { skip: [3] }); blk([740, 761.8, -1152, -1133.6], 570, 585.75, east, flat, { skip: [3] });
  blk([747.2, 760.8, -1183, -1152.8], 585, 588.7, [['panel', 9]], { col: K.roofGrey }); blk([764.8, 785.3, -1181.4, -1156.8], 573, 587.6, [['panel', 5], panel], { col: K.roofGrey }); blk([760.8, 764.8, -1181.4, -1156.8], 585, 586.3, [['panel', 9]], { col: K.roofGrey });
  // low house with a plant room in the corner north of the main block, tall chimney of the plant behind the wing (laser 2025; no photo, so plain)
  blk([621.4, 632, -1210.4, -1204.4], 565, 580.2, [['panel', 9]], gravel, { skip: [0] }); blk([625.6, 629.5, -1207.5, -1203.2], 580, 585.1, [['panel', 9]], { col: K.roofGrey });
  blk([780.2, 784.2, -1151, -1146.9], 572, 590.2, [['panel', 9]], { col: K.roofGrey });
  blk([740, 752.2, -1133.6, -1124.8], 560, 576.2, [['plain', 9]], { col: K.grass }); blk([741.4, 754.8, -1125, -1109.4], 560, 579.6, [['louvre', 3, { col: K.box }], ['plain', 9]], { col: K.box });
}

/** Main entrance: three barrel roofs on green steel trees, the round revolving door, green glazing behind. */
function entrance(ctx) {
  const { B, near } = ctx, F = world(), E = BH.entrance, [x0, x1] = E.x, [z0, z1] = E.z, w = (x1 - x0) / 3, n = near ? 8 : 4, up = [0, 1, 0]; B.F = F;
  for (let i = 0; i < 3; i++) {
    const r = w / 2 + 0.12, xm = x0 + w * (i + 0.5), at = (k, z, e = 0) => { const a = Math.PI - (Math.PI * k) / n; return F(xm + (r + e) * Math.cos(a), E.spring + (E.rise + e) * Math.sin(a) + 0.004 * i, z); };
    B.use('paint'); B.pat = 0; for (let k = 0; k < n; k++) B.oquad(at(k, z0), at(k + 1, z0), at(k + 1, z1), at(k, z1), K.vault, up);
    if (near) { for (let k = 0; k < n; k++) for (const z of [z0, z1]) B.oquad(at(k, z), at(k + 1, z), at(k + 1, z, -0.22), at(k, z, -0.22), K.green, [0, 0, z === z0 ? -1 : 1]); for (let z = z0 + 0.9; z < z1; z += 1.2) for (let k = 0; k < n; k++) B.oquad(at(k, z - 0.03, 0.03), at(k + 1, z - 0.03, 0.03), at(k + 1, z + 0.03, 0.03), at(k, z + 0.03, 0.03), K.coping, up); }
  }
  for (let i = 0; i <= 3; i++) box(B, F, x0 + w * i - 0.13, x0 + w * i + 0.13, E.spring - 0.25, E.spring + 0.05, z0, z1, K.green, 'fblrd');
  if (near) for (const [x, z] of E.posts) {
    box(B, F, x - 0.09, x + 0.09, E.floor - 0.3, 578.9, z - 0.09, z + 0.09, K.green, 'fblr');
    for (const s of [-1, 1]) B.oquad(F(x - 0.07 * s, 578.6, z), F(x + 0.07 * s, 578.6, z), F(x + s * (w / 2) + 0.07 * s, E.spring - 0.2, z), F(x + s * (w / 2) - 0.07 * s, E.spring - 0.2, z), K.green, [0, 0, 1]);
  }
  const [dx, dz, r] = E.drum, y = E.floor; // round door
  B.use('glass'); revolve(B, dx, dz, [[r, y], [r, y + 2.6]], near ? 20 : 8, GLASS, { cap: false }); B.use('paint'); revolve(B, dx, dz, [[r + 0.1, y + 2.6], [r + 0.1, y + 3.1]], near ? 20 : 8, K.vault);
  if (near) for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5, X = dx + (r + 0.02) * Math.cos(a), Z = dz + (r + 0.02) * Math.sin(a); box(B, F, X - 0.04, X + 0.04, y, y + 2.6, Z - 0.04, Z + 0.04, K.green, 'fblr'); }
  box(B, F, x0 + 0.6, x1 - 0.6, 579, 579.5, z1, -1240.4, K.vault, 'fblrtd');
  // passage to the glazed front, dark hall behind green frames
  const Q = subFrame(F, 679.5, -1240.45, -1, 0); B.F = Q; B.use('glass'); planeFan(B, Q, rectOutline(0, 16, y, 578.75), 0.03, GLASS); B.use('paint');
  for (let i = 0; i <= 8; i++) box(B, Q, i * 2 - 0.05, i * 2 + 0.05, y, 578.75, 0.03, 0.13, K.green, 'flr'); for (const h of [y + 0.05, 578.2, 578.7]) box(B, Q, 0, 16, h - 0.05, h + 0.05, 0.03, 0.12, K.green, 'ftd');
  // low glass roof over the hall under the yard
  const [a, b, c, d] = BH.skylight.r; B.F = F; B.use('glass'); box(B, F, a, b, BH.skylight.y0, BH.skylight.y1, c, d, rgb('#38505a'), 'fblrt'); B.use('paint'); if (near) for (let x = a; x <= b + 0.1; x += 1.9) box(B, F, x - 0.04, x + 0.04, BH.skylight.y1, BH.skylight.y1 + 0.04, c, d, K.dark, 'fblrt');
}

export function buildChuv(B, { lod = 'near' } = {}) {
  const ctx = { B, near: lod === 'near' }; slab(ctx); wings(ctx); entrance(ctx); B.F = null; B.pat = 0; return B;
}

/** Posts of the entrance, its round door and the low glass roof in the yard; the walls are the surveyed outline. */
export function chuvColliders() {
  const E = BH.entrance, [a, b, c, d] = BH.skylight.r, y0 = E.floor - 1;
  return { decks: [], circles: [...E.posts.map((p) => ({ p, r: 0.15, y0, y1: E.spring })), { p: E.drum.slice(0, 2), r: E.drum[2] + 0.05, y0, y1: E.floor + 3.1 }], solids: [{ ring: [[a, d], [b, d], [b, c], [a, c]], y0, y1: BH.skylight.y1 + 0.05 }] };
}
