// The wall of posters in the passage beside the Tunnel de la Barre, by its western mouth: three rows under a red line (photographs of 2020, Wikimedia Commons "Tunnel de la
// Barre (1)" and "(2)", looked at only). Plain sheets of colour, no copy of any; how they are spread is made up.
export const POSTERS = { 'tunnel-riponne': { side: 1, s: [1.1, 7.2], y: [0.95, 2.3], line: 2.5, n: 13 } };      // side: 1 right of the line, s: m along it, y: m over the floor
const TONES = [[0.12, 0.13, 0.16], [0.75, 0.24, 0.12], [0.16, 0.36, 0.6], [0.9, 0.86, 0.78], [0.8, 0.55, 0.12], [0.55, 0.14, 0.2], [0.2, 0.48, 0.42], [0.62, 0.66, 0.7]];

/** The sheets of a subway: [{ s0, s1, y0, y1, out: m off the wall, c }] */
export function sheets({ s: [a, b], y: [y0, y1], line, n }) {
  const out = [], step = (b - a) / n, high = (y1 - y0) / 3;
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) {
    const k = (i * 5 + j * 3 + ((i * i) >> 1)) % 8, s = a + i * step, y = y0 + j * high;
    if (!j && k % 3 === 1) continue;                          // the lowest row has gaps
    out.push({ s0: s, s1: s + step - 0.02, y0: y, y1: y + high - 0.02, out: 0.012, c: TONES[k] });
    out.push({ s0: s + 0.06, s1: s + step * (0.45 + (k % 4) * 0.12), y0: y + high * 0.66, y1: y + high * 0.86, out: 0.018, c: TONES[(k + 3) % 8] });
  }
  return [...out, { s0: a, s1: b, y0: line, y1: line + 0.04, out: 0.012, c: [0.65, 0.08, 0.08] }];
}
