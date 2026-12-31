// The fountains of the city, each as it stands (w28, report 157 "fountain is weird", carried on all over the city): kinds, sizes, colliders and openings in the ground, as in parks.js.
// Places: pipeline/props/fountains.json; models: fountain-models.js. Node-safe.
// Outlines and heights: laser survey of April 2025 (most basins were empty then, a few wore their winter cover), aerial photo of 2023; how they look: photos of 2004 to 2024, looked at only.
// `base`: height above sea level of a model's origin, the ground beside it; `pit`: a pool in an opening of the ground (one rides through its water), else one bumps into the rim.
const TAU = Math.PI * 2;
/** n corners round (u, v), the first one ahead (-v), turned by `turn`. */
export const ngon = (n, r, turn = 0, u = 0, v = 0) => Array.from({ length: n }, (_, i) => [u + r * Math.sin(turn + (i * TAU) / n), v - r * Math.cos(turn + (i * TAU) / n)]);
/** A rectangle of 2 a × 2 b with its corners cut off by c. */
export const cut = (a, b, c, u = 0, v = 0) => [[a, c - b], [a, b - c], [a - c, b], [c - a, b], [-a, b - c], [-a, c - b], [c - a, -b], [a - c, -b]].map(([x, z]) => [u + x, v + z]);
export const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/** A rectangle of 2 a × 2 b with round corners. */
export const soft = (a, b, r, n = 3) => [[a - r, b - r], [r - a, b - r], [r - a, r - b], [a - r, r - b]].flatMap(([u, v], q) => Array.from({ length: n + 1 }, (_, i) => { const w = ((q + i / n) * TAU) / 4; return [u + r * Math.cos(w), v + r * Math.sin(w)]; }));
/** A half round before a wall: its back on the line v = back, 2 a wide, reaching b out to the front; full < 1: fuller than an ellipse. */
export const bow = (a, b, back = 0, n = 12, u = 0, full = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * (1 - i / n), c = Math.cos(t); return [u + a * Math.sign(c) * Math.abs(c) ** full, back - b * Math.sin(t) ** full]; });
/** At every corner the way out of the ring: as long as it takes to be 1 off both sides. */
export function mitres(ring) {
  const n = ring.length; let a = 0; for (let i = 0; i < n; i++) { const p = ring[i], q = ring[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; }
  const s = Math.sign(a), N = ring.map((p, i) => { const q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(s * (q[1] - p[1])) / l, (-s * (q[0] - p[0])) / l]; });
  return { N, M: ring.map((_, i) => { const p = N[(i + n - 1) % n], q = N[i], d = Math.max(0.4, 1 + p[0] * q[0] + p[1] * q[1]); return [(p[0] + q[0]) / d, (p[1] + q[1]) / d]; }) };
}
/** The ring w metres further in. */
export const inset = (ring, w) => { const { M } = mitres(ring); return ring.map(([u, v], i) => [u - M[i][0] * w, v - M[i][1] * w]); };
const move = (ring, u, v) => ring.map(([a, b]) => [a + u, b + v]);

// ------------------------------------------------------------------ those one knows from photographs
/** Place du Grand-Saint-Jean, 1777: a long basin with cut corners, a fluted column with an Ionic capital on a pedestal, two pipes along its length. */
export const SAINT_JEAN = { ring: [[2.61, -0.9], [2.61, 0.9], [1.84, 1.92], [-1.84, 1.92], [-2.61, 0.9], [-2.61, -0.9], [-1.84, -1.92], [1.84, -1.92]], rim: 0.87, w: 0.34, water: 0.68, top: 6.02 };
/** Placette André-Bonnard: dark slabs between pilasters, on a step of granite; an urn with a ball on the pillar, flowers round its foot. */
export const BONNARD = { ring: cut(2.03, 1.48, 0.76), rim: 0.87, w: 0.3, water: 0.7, step: cut(3.0, 2.18, 1.22, 0.05, 0), top: 3.64 };
/** Place de la Louve: five rough discs of stone one over the other, water runs down over the moss. */
export const LOUVE = { r: 0.52, foot: 0.34, high: 1.7, plate: 1.15 };
/** Promenade Derrière-Bourg: a pool in the lawn with a flat rim; behind it a wall of small stones with two taller blocks that carry bowls, and a figure kneeling with a jug. */
export const BOURG = {
  o: [149.3, -525.6], base: 495.86, rim: 0, w: 0.36, water: -0.11, back: [15, 16, 17, 18, 0, 1, 2], wall: 0.36, top: 0.27,
  ring: [[0.3, -2.66], [2.25, -2.22], [2.3, -2.0], [3.72, -1.0], [3.83, -0.46], [3.79, 0.86], [3.1, 1.93], [2.13, 2.62], [1.14, 3.08], [0.1, 3.16], [-0.93, 3.03], [-1.9, 2.59], [-2.68, 1.81], [-3.3, 0.8], [-3.5, -0.43], [-3.45, -2.42], [-2.5, -2.5], [-1.9, -2.6], [-1.45, -3.06]],
  blocks: [[-2.02, -2.42, 8], [2.77, -1.5, 36]], high: 0.4, bowl: [0.24, 0.23], figure: [0.62, -2.54],
};
/** Beside the church of Saint-François: a shallow half round of cracked limestone, its water comes out of a stone with a round head. */
export const CHURCH = { ring: [[-1.5, 0.12], [-1.44, -0.18], [-1.2, -0.45], [-0.8, -0.63], [-0.3, -0.73], [0.35, -0.75], [0.9, -0.68], [1.3, -0.48], [1.56, -0.15], [1.62, 0.12]], rim: 0.55, w: 0.15, water: 0.36, post: [0.06, 0.2, 0.55, 0.36, 1.42] };
/** Rue Neuve: a half round before the porch of the corner house; a woman with a basket stands on its pillar. */
export const NEUVE = { ring: bow(1.53, 1.54, 0.43, 14, -0.03, 0.88), rim: 0.85, w: 0.2, water: 0.7, post: [0.05, 0.16, 0.48, 0.54, 1.54], top: 2.8 };
/** Rue Saint-Roch: a swelling half round on a step of granite, before the garden wall; a lion's head and a shield on the stone above it. */
export const ROCH = { ring: bow(1.12, 1.05, 0.25, 14), step: bow(1.5, 1.5, 0.25, 14, 0.05), rim: 0.63, w: 0.17, water: 0.53, stele: [0, 0.42, 0.56, 0.26, 1.93] };
/** Denantou, the fountain of the monkeys (white marble): two pillars and a panel between them with a sundial, a shelf the water runs over, four benches; monkeys on top of all three. */
export const MONKEYS = { pillar: [0.53, 0.98, -0.62, 0.1, 1.68], panel: [0.53, -0.1, 0.24, 2.2], shelf: [0.54, -0.82, 1.15], benches: [[0.56, -1.05, 1.5, 0.05], [1.0, -0.6, 2.15, 0.14]], seat: 0.5, sill: [0.54, -0.72, 0.18] };
/** Kiosque Saint-François: a half round of stone before its wall, two lions' heads on a bronze plate in a frieze of shells. */
export const KIOSQUE = { ring: bow(0.93, 0.6, 0.32, 12, -0.33), rim: 0.76, w: 0.17, water: 0.6, wall: [-2.05, 0.3, 1.8, 0.88, 1.58], wings: [[-2.93, 0.36, -2.05, 0.82, 1.0], [1.8, 0.36, 2.65, 0.82, 1.0]] };
/** In memory of the Académie d'Ouchy: three horses' heads of bronze drink from a tub of granite; two posts with domes, two benches, hedges behind. */
export const ACADEMIE = { wall: [0.89, 0.1, 0.36, 1.58, 1.78], tub: { a: 0.98, b: 0.7, y: 0.93 }, posts: [1.06, -0.06, 0.15, 0.86], basin: cut(0.92, 0.42, 0.14, 0, -0.44), low: 0.17, benches: [1.5, -0.36, 2.62, 0.06, 0.43], hedge: [0.9, -0.12, 1.56, 0.62, 1.76], hedges: [1.56, 0.12, 3.9, 0.6, 0.72] };
/** Mon-Repos, on the lookout: an octagon of dark stone, four pipes of bronze on scrolls round a pillar; a small half round beside it. */
export const BELVEDERE = { ring: ngon(8, 2.2, 0.229, 0.02, 0.05), rim: 0.65, w: 0.22, water: 0.52, step: ngon(8, 2.72, 0.229, 0.02, 0.05), post: [0, 0.03, 0.5, 0.5, 3.04], turn: 0.229 + Math.PI / 8, side: [-1.56, 2.12, 0.55, 0.62] };
/** Mon-Repos, before the villa: two bowls of dark cast iron, one over the other, in a sunk square of stone. */
export const VILLA = { ring: cut(2.5, 2.5, 0.45), rim: 0.22, w: 0.47, water: 0.08, bowls: [[1.2, 1.48], [0.55, 2.2]] };
/** Before the casino of Montbenon: a wide round basin, twelve slabs on edge that carry a dish, a small one on a pedestal of red stone; the water springs from it in arcs. pillars: how many, from, to (m from the middle), thickness, the first one's direction (degrees from north).
 *  Aerial photo: the dishes are 2.6 and 0.9 m across; a photo of about 2014 set into the plan: slabs and dishes. */
export const CASINO = { r: 3.15, rim: 0.3, w: 0.32, water: 0.17, pillars: [12, 0.36, 0.69, 0.11, 19.6], dish: [1.29, 1.42], small: [0.45, 2.05], arcs: 8, land: 2.35 };
/** Rue de la Barre, under the trees: a long trough behind the pillar and a short one before it, of granite. */
export const BARRE = { long: rect(-1.53, 0.02, 1.53, 1.22), front: rect(-0.6, -1.7, 0.6, 0.02), rim: 0.48, w: 0.15, water: [0.4, 0.34], post: [0, 0, 0.42, 0.42, 2.2] };
/** Fontaine de Milan: a round paddling pool; from the west to the south-east a deeper part behind higher walls, with five jets. Angles from the north. */
export const MILAN = { r: 14.35, w: 0.45, low: [0.42, 0.16], high: [0.74, 0.62], from: 145.9, to: 265.2, inner: 8.15, thick: 0.32, jets: [[-10.2, 4.7], [-7.9, 7.8], [-4.9, 9.9], [-0.8, 10.9], [3.2, 10.6]], spills: [158, 182, 206, 230, 253] };
/** Boisy: a white shell. By angle from the north: its foot, the edge of its back [distance, height], the ridge [distance, height], where its hollow reaches the water. In the west the ridge comes in like a hinge. */
export const SHELL = {
  o: [-0.3, -0.1], level: 0.2, rows: [
    [3.2, 3.1, 0.55, 2.95, 0.58, 1.95], [2.88, 2.8, 0.47, 2.68, 0.5, 1.75], [2.68, 2.6, 0.41, 2.5, 0.44, 1.7], [2.64, 2.56, 0.43, 2.47, 0.46, 1.9], [2.66, 2.58, 0.38, 2.5, 0.41, 1.95], [2.76, 2.7, 0.37, 2.6, 0.4, 2.0],
    [3.15, 3.02, 0.3, 2.78, 0.4, 2.2], [3.28, 3.2, 0.42, 3.08, 0.46, 2.35], [3.5, 3.42, 0.57, 3.3, 0.61, 2.62], [3.66, 3.6, 0.78, 3.47, 0.81, 2.74], [3.65, 3.58, 0.86, 3.46, 0.91, 2.82], [3.65, 3.58, 0.88, 3.46, 0.93, 2.6],
    [3.42, 3.34, 0.96, 2.85, 1.06, 2.35], [3.24, 3.12, 1.04, 2.55, 1.2, 1.5], [2.82, 2.6, 0.8, 2.05, 0.95, 1.4], [2.75, 2.3, 0.52, 1.6, 0.73, 1.35], [2.4, 2.0, 0.62, 1.7, 0.77, 1.4], [2.3, 2.2, 0.74, 2.08, 0.79, 1.55],
    [2.44, 2.36, 0.62, 2.22, 0.67, 1.5], [2.62, 2.54, 0.51, 2.42, 0.55, 1.7], [2.86, 2.78, 0.5, 2.66, 0.53, 1.85], [3.2, 3.1, 0.49, 2.92, 0.55, 1.95], [3.38, 3.3, 0.6, 3.2, 0.63, 2.0], [3.38, 3.3, 0.61, 3.2, 0.64, 2.0]],
};
/** The same as points [u, v]: the foot (k = 0), the edge of the back (1), the ridge (3), the bottom of the hollow, 6 cm under the water (5), where the water meets it (6). */
export const shellRing = (k) => SHELL.rows.map((q, i) => { const r = k < 6 ? q[k] : q[5] + ((q[3] - q[5]) * 0.08) / (q[4] - SHELL.level + 0.06), t = (i * TAU) / SHELL.rows.length; return [SHELL.o[0] + r * Math.sin(t), SHELL.o[1] - r * Math.cos(t)]; });
/** Avenue du Théâtre: two upright slabs of white stone, water between a basin at breast height behind them and a tray before them. */
export const WHITE = { tray: [[-1.95, 0.42], [-0.38, -0.21], [0.13, 1.13], [-1.55, 2.2]], tray_: [0.27, 0.18], slabs: [[[-0.12, -1.02], [0.6, -1.25], [0.74, -0.42], [0.02, -0.18]], [[0.42, 0.22], [0.86, -0.22], [1.72, 0.1], [1.66, 0.72], [0.86, 0.68]]], high: [2.44, 2.9], basin: [[0.6, -1.0], [2.04, -2.3], [3.0, -0.9], [1.6, 0.2]], rim: 1.05, water: 0.92, ledge: [[-0.42, -0.5], [-0.05, -0.68], [0.02, -0.18], [0.42, 0.22], [0.4, 0.98], [0.12, 1.0], [-0.1, 0.3], [-0.4, 0.05]], step: 0.95 };
/** Montbenon: in the middle of a curved wall a block with a figure; below it two half round basins, one over the other, and the pool the wall embraces. Heading: the front of the block. */
export const EXEDRA = {
  o: [-456.5, -679.0], heading: 287.8, base: 492.45, water: -0.1, wall: { at: [-462.68, -681.03], r: 7.18, w: 0.5, y: [-0.4, 1.36], from: 8, to: 205 }, block: [1.1, -0.8, 1.02, 4.36], pillars: [[1.1, -0.5, 1.97, 0.42, 1.64], [-2.0, -0.5, -1.1, 0.42, 1.58]],
  lower: [2.2, 2.7, 0.31], upper: [1.35, 1.58, 0.91], high: 5.81,
  // the edge of the pool in the west, on the map: [x, z]
  edge: [[-465.3, -674.35], [-464.99, -674.9], [-464.66, -678.25], [-463.8, -681.49], [-462.43, -684.56], [-460.75, -687.3]],
};
/** Montbenon, beside the two walks round the amphitheatre: water winds down a strip of pale stone. Frame: the right hand runs down the strip, the groove on v = 0. along: [metres from its upper end, height above sea level];
 *  edge: the strip, across; wind: how far the groove swings, how long a swing is, half its width; foot: slabs at the lower end [s0, v0, s1, v1, height]. */
export const RILLS = {
  rillNorth: { base: 485.2, long: 21.4, along: [[-0.4, 486.25], [3, 485.9], [9, 485.3], [13, 484.97], [19, 484.4], [21.45, 484.27]], edge: [-0.51, 0.43], wind: [0.1, 0.2229, 0.06], foot: [[20.6, -1.33, 21.97, -0.51, 484.28], [21.45, -0.8, 22.0, 0.43, 484.31]] },
  rillSouth: { base: 487.95, long: 21.1, along: [[-0.3, 488.5], [3, 488.31], [9, 488.06], [15, 487.79], [21.2, 487.49]], edge: [-0.4, 0.44], wind: [0.1, 0.2221, 0.06], foot: [] },
};
/** A garden east of the Denantou: a funnel in the ground, a pale ring round it, a stone in the middle. */
export const FUNNEL = { o: [831.4, 924.2], base: 377.5, r: 2.3, w: 0.3, water: -0.12, stone: [0.5, 1.2] };

// ------------------------------------------------------------------ plain ones: ring: the outside of the rim; top: the rim, w: its width, water: its level; posts: [u, v, width, depth, height];
// pipes: [u, v, height, direction in degrees (0 ahead, 90 to the right), length]; rocks: [u, v, radius, height, depth : width]; look: [stone, floor under the water]
export const BASINS = {
  basinBellerive: { base: 373.57, ring: ngon(16, 1.24), top: 0.42, w: 0.2, water: 0.28, posts: [[0.46, -0.86, 0.34, 0.34, 1.66]], pipes: [[0.38, -0.7, 1.2, 208, 0.32]] },
  basinCour: { base: 411.94, ring: ngon(16, 0.82), top: 0.46, w: 0.16, water: 0.37 },
  basinMorges: { base: 485.73, ring: ngon(14, 0.58, 0, 0.04, 0.1), top: 0.52, w: 0.12, water: 0.42, posts: [[0.1, -0.4, 0.3, 0.26, 1.45]], pipes: [[0.1, -0.28, 1.0, 180, 0.25]] },
  basinCathedral: { base: 525.78, ring: ngon(16, 0.76, 0, 0.17, -0.3), top: 0.8, w: 0.14, water: 0.68, posts: [[0.22, 0.6, 0.58, 0.52, 1.77]], pipes: [[0.22, 0.34, 1.25, 0, 0.3]] },
  basinNord: { base: 514.32, ring: ngon(16, 1.0, 0, 0, 0.04), top: 0.66, w: 0.16, water: 0.52, posts: [[-0.92, 0.2, 0.52, 0.56, 1.24]], pipes: [[-0.68, 0.2, 0.98, 90, 0.3]] },
  basinBiasini: { base: 527.92, ring: cut(1.02, 0.48, 0.14, 0, 0.02), top: 0.51, w: 0.14, water: 0.4, posts: [[0, 0.74, 0.5, 0.46, 1.5]], pipes: [[0, 0.5, 1.05, 0, 0.36]] },
  basinRuchonnet: { base: 427.71, ring: ngon(24, 1.78), top: 0.33, w: 0.32, water: 0.25, stone: [0, 0, 0.45, 1.84], look: ['fPale', 'fFloorPale'] },
  basinBellefontaine: { base: 485.7, ring: ngon(32, 2.24), top: 0.2, w: 0.5, water: 0.16, look: ['fPale', 'fFloorPale'] },
  basinBethusy: { base: 546.87, ring: bow(1.36, 1.38, 0.18, 14), top: 0.74, w: 0.17, water: 0.64, wall: { line: [[-1.25, 0.06], [-0.34, 0.0], [-0.3, 0.3], [0.3, 0.3], [0.34, 0.0], [1.05, 0.08]], w: 0.4, y: 1.95 }, pipes: [[0, 0.32, 1.1, 0, 0.42]], look: ['fPale', 'fFloorDark'] },
  basinValentin: { base: 508.09, ring: bow(1.32, 1.3, 0.3, 14), top: 0.8, w: 0.17, water: 0.66, rocks: [[0, 0.66, 0.62, 2.42, 0.8], [0.72, 0.68, 0.46, 2.1, 0.9], [1.28, 0.38, 0.52, 1.24, 0.9], [-0.86, 0.8, 0.5, 1.5, 0.8], [-1.35, 0.7, 0.46, 1.2, 0.8]], pipes: [[0, 0.3, 1.3, 0, 0.5]] },
  // Rue Cheneau-de-Bourg, before the low wall of a terrace; Place de l'Ours; Chemin du Levant; Avenue Alexandre-Vinet, a low block in a rosette of setts (nobody has photographed these four)
  basinCheneau: { base: 496.33, ring: rect(-0.975, -0.475, 0.975, 0.475), top: 0.41, w: 0.13, water: 0.3, posts: [[0.03, 0.62, 0.48, 0.44, 1.55]], pipes: [[0.03, 0.4, 1.1, 0, 0.35]], wall: { line: [[-3.79, 0.16], [-3.18, 0.43], [-2.39, 0.74], [-1.64, 0.82], [-1.06, 0.89], [-0.45, 0.91], [0.29, 0.84], [1.02, 0.755], [1.72, 0.63], [2.45, 0.41]], w: 0.3, y: 0.92 } },
  basinOurs: { base: 537.5, ring: soft(1.13, 0.57, 0.4), top: 1.24, w: 0.16, water: 1.12, posts: [[0.03, 0.76, 0.42, 0.45, 1.7]], pipes: [[0.03, 0.54, 1.5, 0, 0.35]], wall: { line: [[-2.8, 0.71], [1.25, 0.71]], w: 0.76, y: 1.4 } },
  basinLevant: { base: 565.76, ring: rect(-1, -0.53, 1, 0.53), top: 0.74, w: 0.14, water: 0.64, posts: [[0, 0.72, 0.4, 0.36, 1.35]], pipes: [[0, 0.55, 1.08, 0, 0.35]] },
  basinVinet: { base: 518.62, ring: rect(-0.33, -0.37, 0.33, 0.37), top: 0.31, w: 0.08, water: 0.26, stone: [0, 0, 0.13, 0.42] },
  basinHarpe: { base: 445.7, ring: bow(0.74, 0.74, 0, 12), top: 0.7, w: 0.13, water: 0.58, drum: [0.05, 2.78, 2.8, 2.6], pipes: [[0, 0.1, 1.15, 0, 0.3]], look: ['fPale', 'fFloorDark'] },
};
const reach = (P) => [0, 1].map((k) => [Math.min(...P.map((p) => p[k])), Math.max(...P.map((p) => p[k]))]), size = (P, h) => { const [[a, b], [c, d]] = reach(P); return [b - a, h, d - c].map((v) => Math.round(v * 100) / 100); };
const block = ([u, v, w, d, h]) => [u - w / 2, v - d / 2, u + w / 2, v + d / 2, h], both = ([u0, v0, u1, v1, h]) => [[u0, v0, u1, v1, h], [-u1, v0, -u0, v1, h]];
const plain = (B) => {
  const P = [...B.ring, ...(B.posts ?? []).flatMap(([u, v, w, d]) => [[u - w / 2, v - d / 2], [u + w / 2, v + d / 2]]), ...(B.wall?.line.flatMap(([u, v]) => [[u, v], [u, v + B.wall.w]]) ?? []), ...(B.rocks ?? []).flatMap(([u, v, r, , e]) => [[u - r, v - r * e], [u + r, v + r * e]])], q = B.drum;
  if (q) P.push([q[0] - q[2], q[1] - q[2]], [q[0] + q[2], q[1] + q[2]]);
  const high = Math.max(B.top, ...(B.posts ?? []).map((p) => p[4] + 0.05), B.wall?.y ?? 0, B.stone?.[3] ?? 0, ...(B.rocks ?? []).map((r) => r[3]), q ? q[3] + 0.55 : 0);
  return { s: size(P, high), far: high > 1 ? 320 : 220, big: true, base: B.base, c: [{ p: B.ring, h: B.top }, ...(B.posts ?? []).map(block), ...(q ? [[q[0], q[1], q[2], q[3]]] : []), ...(B.rocks ?? []).map(([u, v, r, h, e]) => [u, v, r * e, h * 0.85]),
    ...(B.wall ? B.wall.line.slice(1).map((p, i) => { const a = B.wall.line[i], w = B.wall.w; return { p: [a, p, [p[0], p[1] + w], [a[0], a[1] + w]], h: B.wall.y }; }) : [])] };
};
const M = MONKEYS, A = ACADEMIE, K = KIOSQUE, X = EXEDRA, flat = (ring) => ({ p: ring, h: 0.02 });
/** From the map into the frame of a thing that stands at `o` and looks along `h` degrees. */
const local = (o, h) => { const c = Math.cos((h * Math.PI) / 180), s = Math.sin((h * Math.PI) / 180); return ([x, z]) => [(x - o[0]) * c + (z - o[1]) * s, -(x - o[0]) * s + (z - o[1]) * c]; };
const arc = ({ at: [x, z], r, from, to }, n) => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [x + r * Math.sin(a), z - r * Math.cos(a)]; });
/** The curved wall of the monument at Montbenon, `off` metres out of its middle, and the outline of the pool before it, both in the frame of the model. */
export const exedraWall = (off, n = 28) => arc({ ...X.wall, r: X.wall.r + off }, n).map(local(X.o, X.heading));
export const exedraPool = (past = 0, n = 28) => [...arc({ ...X.wall, r: X.wall.r - X.wall.w / 2 + past, from: 17 }, n), ...X.edge.slice(1, -1).map(([x, z]) => [x - 0.98 * past, z - 0.2 * past])].map(local(X.o, X.heading));

export const FOUNTAINS = {
  stJeanColumn: { s: [5.22, 6.02, 3.84], far: 520, big: true, base: 495.69, c: [{ p: SAINT_JEAN.ring, h: 0.87 }, [-0.45, -0.45, 0.45, 0.45, 6]] },
  bonnardUrn: { s: [6, 3.64, 4.36], far: 420, big: true, base: 532.45, c: [{ p: BONNARD.ring, h: 0.87 }, [-0.25, -0.25, 0.25, 0.25, 3.5]] },
  louveDiscs: { s: [1.15, 1.7, 1.15], far: 300, big: true, c: [[0, 0, 0.52, 1.7]] },
  bourgPool: { s: [7.35, 1.82, 6.1], far: 420, big: true, base: BOURG.base, c: [flat(BOURG.ring), ...BOURG.blocks.map(([u, v]) => [u, v, 0.34, 0.5]), [BOURG.figure[0] - 0.4, BOURG.figure[1] - 0.32, BOURG.figure[0] + 0.4, BOURG.figure[1] + 0.32, 1.78]], pit: { at: [0, 0.6] } },
  churchTub: { s: [3.12, 1.42, 1.2], far: 260, big: true, base: 494.87, c: [{ p: CHURCH.ring, h: CHURCH.rim }, block(CHURCH.post)] },
  neuveBasket: { s: [3.06, 2.8, 1.54], far: 380, big: true, base: 500.88, c: [{ p: NEUVE.ring, h: NEUVE.rim }, block(NEUVE.post)] },
  rochLion: { s: [3.0, 1.93, 1.8], far: 280, big: true, base: 509.82, c: [{ p: ROCH.ring, h: ROCH.rim }, { p: ROCH.step, h: 0.19 }, block(ROCH.stele)] },
  monkeys: { s: [4.3, 2.74, 1.35], far: 420, big: true, base: 380.32, c: [...both(M.benches[0]).map((q) => [...q.slice(0, 4), M.seat]), ...both(M.benches[1]).map((q) => [...q.slice(0, 4), M.seat]), ...both([M.pillar[0], M.pillar[2], M.pillar[1], M.pillar[3], M.pillar[4]]), [-M.panel[0], M.panel[1], M.panel[0], M.panel[2], M.panel[3]], [-M.shelf[0], M.shelf[1], M.shelf[0], M.panel[1], M.shelf[2]]] },
  kiosqueShells: { s: [5.75, 1.66, 1.2], far: 300, big: true, base: 494.42, c: [{ p: K.ring, h: K.rim }, K.wall, ...K.wings] },
  academieHorses: { s: [7.8, 1.8, 1.65], far: 380, big: true, base: 374.05, c: [{ p: A.basin, h: A.low }, [-0.95, -0.62, 0.95, A.wall[1], 0.93], [-A.wall[0], A.wall[1], A.wall[0], A.wall[2], 1.7], [A.posts[0], A.posts[1], A.posts[2], 1.16], [-A.posts[0], A.posts[1], A.posts[2], 1.16], ...both(A.benches), ...both(A.hedge), ...both(A.hedges)] },
  belvedereOctagon: { s: [5.44, 3.1, 5.5], far: 420, big: true, base: 518.32, c: [{ p: BELVEDERE.ring, h: BELVEDERE.rim }, block(BELVEDERE.post), [BELVEDERE.side[0], BELVEDERE.side[1], BELVEDERE.side[2], BELVEDERE.side[3]]] },
  villaBowls: { s: [5, 2.26, 5], far: 420, big: true, base: 511.86, c: [{ p: VILLA.ring, h: VILLA.rim }, [0, 0, 1.1, 2.2]] },
  casinoDish: { s: [6.3, 2.12, 6.3], far: 560, big: true, base: 485.29, c: [{ p: ngon(20, CASINO.r), h: CASINO.rim }, [0, 0, 1.24, 1.42]] },
  barreTrough: { s: [3.06, 2.2, 2.92], far: 300, big: true, base: 531.88, c: [{ p: BARRE.long, h: BARRE.rim }, { p: BARRE.front, h: BARRE.rim }, block(BARRE.post)] },
  milanPool: { s: [28.7, 0.74, 28.7], far: 900, big: true, base: 416.65, c: [{ p: ngon(32, MILAN.r), h: MILAN.low[0] }] },
  whiteShell: { s: size(shellRing(0), 1.18), far: 420, big: true, base: 475.76, c: [{ p: shellRing(1), h: 0.6 }] },
  whiteSlabs: { s: [4.95, 2.9, 4.5], far: 420, big: true, base: 475.66, c: [{ p: WHITE.tray, h: WHITE.tray_[0] }, { p: WHITE.slabs[0], h: WHITE.high[0] }, { p: WHITE.slabs[1], h: WHITE.high[1] }, { p: WHITE.basin, h: WHITE.rim }, { p: WHITE.ledge, h: WHITE.step }] },
  montbenonExedra: { s: size([...exedraWall(0.25), ...exedraPool()], X.high), far: 620, big: true, base: X.base, pit: { at: local(X.o, X.heading)([-461, -682]) },
    c: [flat(exedraPool()), ...Array.from({ length: 14 }, (_, i) => { const a = exedraWall(-0.25, 14), b = exedraWall(0.25, 14); return { p: [a[i], a[i + 1], b[i + 1], b[i]], h: X.wall.y[1] }; }), [-X.block[0], X.block[1], X.block[0], X.block[2], X.block[3]], ...X.pillars, { p: bow(X.lower[0], X.lower[1], X.block[1], 10), h: X.lower[2] }, { p: bow(X.upper[0], X.upper[1], X.block[1], 10), h: X.upper[2] }] },
  gardenFunnel: { s: [4.6, 1.2, 4.6], far: 260, big: true, base: FUNNEL.base, c: [flat(ngon(16, FUNNEL.r)), [0, 0, FUNNEL.stone[0], FUNNEL.stone[1]]], pit: { at: [1.1, 0] } },
  // Avenue du Denantou: a boulder with a hollow; behind the Rue Neuve: a rough block with a lower step to the west
  boulderBasin: { s: [1.7, 0.9, 1.15], far: 200, big: true, base: 379.53, c: [{ p: ngon(8, 0.7).map(([u, v]) => [u * 1.15, v * 0.75]), h: 0.62 }] },
  roughBlock: { s: [1.45, 1.8, 1.2], far: 200, big: true, base: 505.55, c: [[-0.8, -0.47, 0.65, 0.45, 1.45], [-0.25, -0.75, 0.35, -0.47, 0.8]] },
  // a round stone post with a spout; a ball of granite that turns on the water
  roundPost: { s: [0.8, 1.66, 0.8], far: 220, big: true, base: 493.04, c: [[0, 0, 0.38, 1.6]] },
  rollingBall: { s: [1.4, 1.06, 1.4], far: 240, big: true, base: 505.08, c: [[0, 0, 0.68, 0.95]] },
  // in the ivy behind the Promenade Derrière-Bourg: a fluted bowl on a foot, a small stone with a round head above it
  nicheBowl: { s: [1.2, 1.14, 0.9], far: 220, big: true, base: 496.33, c: [[-0.55, -0.62, 0.55, 0.02, 0.6]] },
  // a garden in the east: a pale blue pool of five sides, a white figure of stone beside it
  gardenFigure: { s: [2.3, 2.3, 3.2], far: 220, big: true, base: 380.3, c: [{ p: ngon(5, 1.2), h: 0.16 }, [-0.2, -1.85, 0.75, -1.25, 2.2]] },
  ...Object.fromEntries(Object.entries(RILLS).map(([k, { base, long, along, edge }]) => [k, { s: [long + 0.7, along[0][1] - base, edge[1] - edge[0]], far: 260, big: true, base, c: [flat(rect(along[0][0] - long / 2, edge[0], along[along.length - 1][0] - long / 2, edge[1]))] }])),
  // what the town has at 93 places: a slim dark slab, leaning, with a push button (street photo of 2023); one is a pale round post
  drinkTap: { s: [0.3, 1.17, 0.42], far: 130, c: [[0, 0, 0.17, 1.15]] },
  tapPost: { s: [0.52, 0.93, 0.52], far: 130, c: [[0, 0, 0.26, 0.93]] },
  ...Object.fromEntries(Object.entries(BASINS).map(([k, B]) => [k, plain(B)])),
};

/** Is it a drinking tap? It makes no splash that one hears, and has no basin. */
export const isTap = (kind) => kind === 'drinkTap' || kind === 'tapPost';

/** The pools that lie in an opening of the ground (src/world/stairs/pits.js). The corners of the 2 m grid beside one go down to its rim where they are higher. */
export function fountainPools() {
  const near = (ring, x, z) => Math.min(...ring.map(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length], l = (c - a) ** 2 + (d - b) ** 2, t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / l)); return Math.hypot(x - a - (c - a) * t, z - b - (d - b) * t); }));
  const h = (X.heading * Math.PI) / 180, back = ([u, v]) => [X.o[0] + u * Math.cos(h) - v * Math.sin(h), X.o[1] + u * Math.sin(h) + v * Math.cos(h)];
  const B = move(inset(BOURG.ring, 0.3), ...BOURG.o), F = ngon(24, FUNNEL.r - 0.18, 0, ...FUNNEL.o), E = exedraPool(0.12).map(back);
  return [
    { id: 'fountain-bourg', water: BOURG.base + BOURG.water, ring: B, flush: true, apron: (x, z, wet) => (wet || near(B, x, z) < (z > -526 ? 2.3 : 0.7) ? BOURG.base - 0.015 : NaN) },
    { id: 'fountain-funnel', water: FUNNEL.base + FUNNEL.water, ring: F, apron: (x, z) => (near(F, x, z) < 2.3 ? FUNNEL.base + 0.02 : NaN) },
    // (behind its wall the terrace stays as it is; the corners of the grid under the pool and before its edge in the west lie on the level of the paving)
    { id: 'fountain-exedra', water: X.base + X.water, ring: E, apron: (x, z) => (Math.hypot(x - X.wall.at[0], z - X.wall.at[1]) < X.wall.r - 0.1 && near(E, x, z) < 2.3 ? X.base - 0.02 : NaN) },
    // (raised basins on ground whose corners reach into their water: it ends in their walls)
    { id: 'fountain-casino', water: FOUNTAINS.casinoDish.base + CASINO.water, ring: ngon(24, CASINO.r - CASINO.w / 2, 0, -694.4, -658.3) },
    { id: 'fountain-shell', water: FOUNTAINS.whiteShell.base + SHELL.level, ring: move(shellRing(6), -1167.2, -690) },
    { id: 'fountain-figure', water: FOUNTAINS.gardenFigure.base + 0.1, ring: move(inset(ngon(5, 1.2), 0.04), 1185.3, 860.4) },
  ];
}
