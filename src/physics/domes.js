// The low domes in the middle of the small roundabouts (render.json `domes`, from pipeline/roads/roundabouts.json): asphalt, stone or concrete, 7 to 16 cm
// high, that one rides over. The ground (2 m grid) does not have them: whoever stands or drives on the ground adds their height. Pure JS.

/** A record [x, z, [m from the middle, cm over the road, …], [out to m, surface and tone, …]] → { x, z, r, rows: [m, m, …], bands } */
export const domeOf = ([x, z, rows, bands]) => ({ x, z, r: rows[rows.length - 2], rows: rows.map((v, i) => (i & 1 ? v / 100 : v)), bands });

/** Its height over the road, `d` m from the middle. */
export function liftAt({ rows }, d) {
  for (let i = 2; i < rows.length; i += 2) if (d <= rows[i]) return rows[i - 1] + ((rows[i + 1] - rows[i - 1]) * (d - rows[i - 2])) / (rows[i] - rows[i - 2]);
  return 0;
}

/** What the domes add to the ground at (x, z). */
export function lift(domes, x, z) {
  for (const q of domes) {
    const dx = x - q.x, dz = z - q.z;
    if (Math.abs(dx) < q.r && Math.abs(dz) < q.r) { const d = Math.hypot(dx, dz); if (d < q.r) return liftAt(q, d); }
  }
  return 0;
}

/** The ground (anything with getHeight) with the domes on it. */
export const withDomes = (hf, domes) => (domes.length ? { getHeight: (x, z) => hf.getHeight(x, z) + lift(domes, x, z) } : hf);
