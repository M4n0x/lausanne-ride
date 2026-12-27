// The clipped green of the Olympic park (w19, report 122): the yews cut to domes and the hedge rows. Data only, Node-safe, no imports.
// Places: aerial photo of 2023 (10 cm); sizes: surface model of the laser survey of 2025 (0.5 m). The grass layer draws the domes with its leaves (grass/hedge.js, kind 4),
// far off a plain body stands for them (olympic-court.js); the rows are drawn from pipeline/props/edges.json (test/olympic-green.test.js: both lists are one).

/** [x, z, half its width, half its length, direction of its length in degrees (0 = x, 90 = z), height] */
export const DOMES = [
  // round the niche below the villa, and the row up its slope
  [7.9, 697.5, 1.45, 1.6, 0, 3.7], [14.95, 705.2, 2.15, 3.0, 77, 4.5], [18.75, 702.3, 1.55, 1.6, 0, 4.2], [25.95, 705.3, 1.7, 1.75, 0, 4.3], [26.9, 709.8, 2.0, 3.1, 150, 4.2], [37.0, 709.3, 1.5, 1.6, 0, 3.3],
  // at the fork of the ways and at the end of the canal
  [-5.9, 720.5, 3.4, 3.6, 0, 5.3], [2.2, 738.2, 4.2, 4.5, 0, 7.5], [0.8, 743.4, 4.5, 4.7, 0, 8.3], [-13.3, 738.9, 1.45, 1.6, 0, 3.6], [-30.35, 732.25, 1.3, 1.35, 0, 4.5],
  // on the lawns beside the running track
  [-80.6, 640.5, 1.4, 1.45, 0, 4.6], [-70.4, 643.1, 1.5, 1.6, 0, 4.9], [-83.3, 652.8, 1.55, 1.6, 0, 5.7], [-73.7, 654.9, 1.75, 1.85, 0, 5.6], [-67.5, 631.9, 1.65, 1.7, 0, 4.2], [-79.0, 629.8, 1.9, 2.0, 0, 5.6],
];

/** Rows: points [x, z], width, height. */
export const ROWS = [
  { p: [[-34.2, 668.3], [-30.3, 669.9], [-25.6, 671.8]], w: 1.0, h: 1.1 },
  { p: [[-35.4, 670.3], [-32.3, 671.3], [-29.4, 672.3]], w: 1.2, h: 1.5 },
  { p: [[-16.6, 675.1], [-13.8, 676.3], [-10.1, 677.9], [-6.4, 679.4], [-2.9, 680.9]], w: 0.9, h: 0.85 },
  { p: [[-19.6, 680.0], [-15.8, 681.6], [-12.0, 683.2], [-8.3, 684.7]], w: 1.3, h: 1.3 },
  { p: [[-7.9, 683.8], [-6.3, 683.5], [-3.4, 684.7], [-0.4, 686.0]], w: 1.2, h: 1.2 },
  { p: [[0.5, 686.4], [4.4, 686.6]], w: 2.5, h: 2.3 },
  { p: [[0.5, 688.0], [0.1, 691.0], [0.3, 693.9]], w: 1.2, h: 1.3 },
  { p: [[1.3, 695.0], [3.8, 696.3], [5.9, 697.1]], w: 1.2, h: 1.35 },
  { p: [[5.2, 700.2], [8.6, 701.3], [12.0, 702.5]], w: 2.2, h: 2.4 },
  // the two blocks beside the small steps of the court with the flame
  { p: [[4.35, 660.4], [6.0, 661.1]], w: 1.5, h: 0.6 },
  { p: [[8.7, 660.6], [8.6, 662.6]], w: 1.2, h: 0.7 },
];

const RAD = Math.PI / 180;
/** The domes as records of the grass layer: a round end is as deep as 0.6 of the width (hedge.js, hRound), so the line of one is shorter by that. */
export const domeRecords = () => DOMES.map(([x, z, a, b, deg, height]) => {
  const l = Math.max(0.2, 2 * b - 1.2 * a) / 2, c = Math.cos(deg * RAD) * l, s = Math.sin(deg * RAD) * l;
  return { x0: x - c, z0: z - s, x1: x + c, z1: z + s, height, width: 2 * a, kind: 4 };
});

/** Outline of a dome with n corners; grow: m. */
export function domeRing([x, z, a, b, deg], n = 10, grow = 0) {
  const c = Math.cos(deg * RAD), s = Math.sin(deg * RAD), R = [];
  for (let k = 0; k < n; k++) { const t = (k / n) * 2 * Math.PI, u = Math.cos(t) * (b + grow), v = Math.sin(t) * (a + grow); R.push(x + c * u - s * v, z + s * u + c * v); }
  return R;
}

/** What stops a rider: { id, ring, h }. */
export function greenRings() {
  const out = DOMES.map((d, i) => ({ id: `yew${i}`, ring: domeRing(d, 8, -0.3), h: d[5] }));      // (the outer leaves give way to a shoulder)
  ROWS.forEach(({ p, w, h }, i) => p.slice(1).forEach(([x1, z1], k) => {
    const [x0, z0] = p[k], L = Math.hypot(x1 - x0, z1 - z0), u = (z1 - z0) / L * w / 2, v = (x1 - x0) / L * w / 2;
    out.push({ id: `row${i}-${k}`, ring: [x0 + u, z0 - v, x1 + u, z1 - v, x1 - u, z1 + v, x0 - u, z0 + v], h });
  }));
  return out;
}
