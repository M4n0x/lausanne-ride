// The Galerie Saint-François (w19): shopping arcade of 1907-09 between the Place Saint-François and the Rue de Bourg. Its plan: pure numbers, Node-safe. Owner: galerie.
//
// Measured (laser 2025): both fronts and the streets before them, the glass vault inside (crown 506.25, foot 505.0, 5.2 m wide), the glass roof over it (ridge 507.75,
// eaves 507.35), so the middle line, too. After photos: four flights of 7, 8, 7 and 6 steps, the slopes between them (4 and 5 %), arches, shop fronts, floor, ceilings.
// Invented: what lies in the windows, which shop has which window where no photo shows it, the exact place of flights and arches (good to about 1 m).
//
// Frame: s = m from the south front along the arcade, t = m to its right (east), y = height above the sea. The way itself is a flight of
// pipeline/stairs/by_hand.json (id WAY): the ground is open along it and gives the levels.
export const WAY = 345573044, O = [61.08, -577.7], U = [0.25285, -0.9675], R = [0.9675, 0.25285];
export const at = (s, t) => [O[0] + U[0] * s + R[0] * t, O[1] + U[1] * s + R[1] * t];
export const frame = (x, z) => [(x - O[0]) * U[0] + (z - O[1]) * U[1], (x - O[0]) * R[0] + (z - O[1]) * R[1]];

export const HALF = 2.6, LENGTH = 71.75;
export const COURT = [16.6, 54.9];                              // under glass; before and behind it halls under the houses
export const FOOT = 505.0, CROWN = 506.25;                      // the glass vault
export const EAVES = 507.35, RIDGE = 507.75, WEST = -2.9, EAST = 2.75, WELL = [16.05, 57.95], WEST_TOP = 510.45, EAST_TOP = 510.6;   // the roof over it, between the walls of the houses
export const SOUTH = 501.05, NORTH = 505.98;                    // ceilings of the halls
export const vault = (t, d = 0) => FOOT + (CROWN - FOOT - d) * Math.sqrt(Math.max(0, 1 - (t / (HALF - d)) ** 2));

// Arches across: [from, to, half width, foot, crown, how square (2: an ellipse)]
export const ARCHES = { south: [-0.14, 0.95, 2.42, 499.75, 500.95, 2.7], heavy: [44.35, 44.95, 2.12, 503.45, 505.55, 2], end: [54.9, 55.4, 2.12, 503.6, 505.65, 2], north: [70.95, 71.6, 2.4, 504.1, 505.72, 2.3] };
export const RIBS = [22.9, 30.1, 37.3];                         // slender arches of concrete under the vault
export const NORTH_OUT = [71.9, 2.72, 504.2, 506.15, 2.3];      // the arch of the north front is wider outside
export const SOUTH_FACE = -0.14, northFace = (t) => 71.905 + 0.0219 * t;   // the faces of both fronts (hero-palud/galerie-fronts.js), in which the arches end
export const arc = ([, , h, y0, y1, p], n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n), c = Math.cos(a), s = Math.sin(a), q = 2 / p; return [h * Math.sign(c) * Math.abs(c) ** q, y0 + (y1 - y0) * Math.abs(s) ** q]; });

/** Underside of what is overhead at (s, t), for the camera; null outside */
export function ceiling(s, t) {
  if (s < 0 || s > LENGTH || Math.abs(t) > HALF) return null;
  if (s < COURT[0]) return s < 1 ? 500.7 : SOUTH;
  if (s > COURT[1]) return s > 71 || s < 55.4 ? 505.3 : NORTH;
  return Math.abs(s - 44.65) < 0.4 ? 505.2 : vault(t, 0.2);
}
export const RAILS = [[0.1, 2.3], [44.4, 46.8], [51.7, 53.8]];  // the handrail in the middle of the outer and the upper flights
export const POST = 71.1;                                       // the post in the middle of the north entrance

// Hanging signs [s, side, text, ground, ink] and names on glass
export const SIGNS = [
  [19.6, 1, 'FEMINITY', '#f3efe6', '#7a2c4a'], [19.6, -1, 'PO.KI.TO', '#22262a', '#e9e4d6'], [26.4, 1, 'RAMON & PEDRO', '#efe9da', '#1c1c1c'], [26.4, -1, 'PASSAGE 9', '#2c2220', '#d8c9a2'],
  [33.6, 1, 'BAMEE BISTRO', '#1b1a18', '#e8dfc8'], [33.6, -1, 'BERTMANS', '#f2efe9', '#5b6b5e'], [40.6, 1, 'Coiffure Le Jardin', '#1f5a41', '#e8efe2'], [40.6, -1, 'Arthur et Lola', '#dfe9e2', '#c22a66'],
];
export const NAMES = [[58.6, 1, "ESSENCE D'ESPRIT"], [66.6, 1, 'DEVERNOIS'], [66.6, -1, 'LONGCHAMP'], [9.6, -1, 'ST-FRANÇOIS PUB'], [9.6, 1, 'SUSHI SHOP']];
