// The garden of the Casino de Montbenon (casino-garden.js) as geometry: dark bodies in the hedge, the yews and the conifers, which one sees from afar only (the leaves over them are the
// grass layer's), and the deck chairs before the windows of the hedge.
import { HEDGE, gardenBodies } from './casino-garden.js';
export const GARDEN_MATERIALS = { hornbeam: ['#49552a', 1, 0], yewDark: ['#343f20', 1, 0], yewDeep: ['#171d0f', 1, 0], yewFar: ['#4d5a24', 1, 0], chairGreen: ['#42564c', 0.55, 0.25], chairDark: ['#2c3a34', 0.6, 0.25] };

function casinoGarden(k) {
  const turn = -Math.atan2(HEDGE.dir[1], HEDGE.dir[0]);
  for (const { ring, at, r, tips, y: [y0, near] } of gardenBodies()) {
    const y1 = k.hi ? near : tips ?? near;
    if (ring) {
      const [a, b, , d] = ring, mid = (i) => ring.reduce((s, p) => s + p[i], 0) / 4;
      k.box('hornbeam', Math.hypot(b[0] - a[0], b[1] - a[1]), y1 - y0, Math.hypot(d[0] - a[0], d[1] - a[1]), mid(0), (y0 + y1) / 2, mid(1), { ry: turn });
    } else { const h = y1 - y0; const mat = !tips ? 'yewDark' : k.hi ? 'yewDeep' : 'yewFar'; k.cyl(mat, r, r, h * 0.8, at[0], y0 + h * 0.4, at[1], k.hi ? 8 : 24, true); k.cyl(mat, r * 0.35, r, h * 0.2, at[0], y0 + h * 0.9, at[1], k.hi ? 8 : 24); }
  }
}

/** Somebody lies in it with bent knees, the head high: [z, height] of the bed from the feet on. */
const BED = [[-0.9, 0.36], [-0.42, 0.52], [0.08, 0.27], [0.24, 0.29], [0.9, 0.92]];
function deckChair(k) {
  const W = 0.3, seg = BED.slice(1).map((q, i) => { const p = BED[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, q, l, rx: -Math.atan2(q[1] - p[1], q[0] - p[0]) }; });
  for (const { p, q, l, rx } of seg) {
    const n = k.hi ? Math.max(1, Math.round(l / 0.13)) : 1, put = (t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let i = 0; i < n; i++) { const [z, y] = put((i + 0.5) / n); k.box('chairGreen', 2 * W, 0.018, l / n - (k.hi ? 0.03 : 0), 0, y, z, { rx }); }
  }
  if (!k.hi) { for (const z of [-0.5, 0.4]) k.box('chairDark', 2 * W, z < 0 ? 0.42 : 0.38, 0.03, 0, z < 0 ? 0.2 : 0.18, z); return; }
  for (const x of [-W - 0.015, W + 0.015]) {
    k.tube('chairGreen', BED.map(([z, y]) => [x, y, z]), 0.017, 9, 4);
    k.tube('chairDark', [[x, 0.5, -0.44], [x, 0.04, -0.6], [x, 0.02, 0.45], [x, 0.46, 0.42]], 0.015, 9, 4);
  }
  for (const [z, y] of [[-0.6, 0.03], [0.46, 0.03]]) k.bar('chairDark', [-W, y, z], [W, y, z], 0.014, 4);
}

/** A mast with a white globe on top and four round it on bent arms (sizes: laser, aerial photo; the mast, assumed: as those of the esplanade). */
function fiveGlobe(k) {
  k.lathe('gateIron', [[0.12, -0.3], [0.12, 0.45], [0.065, 0.55], [0.05, 3.2], [0.042, 4.16]], 8);
  for (let i = 0; i < 4; i++) {
    const c = Math.cos((i * Math.PI) / 2), s = Math.sin((i * Math.PI) / 2), at = (d, y) => [d * c, y, d * s];
    k.tube('gateIron', [at(0.03, 3.2), at(0.42, 3.24), at(0.7, 3.32), at(0.75, 3.5)], 0.022, k.hi ? 6 : 2, 3); k.ball('globe', 0.23, 0.75 * c, 3.71, 0.75 * s, 10);
  }
  k.ball('globe', 0.23, 0, 4.36, 0, 10);
}

export const GARDEN_MODELS = { casinoGarden, deckChair, fiveGlobe };
