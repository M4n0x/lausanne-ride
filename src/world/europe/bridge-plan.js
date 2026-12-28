// The Passerelle Lucy-Dutoit over the Place de l'Europe as measured (w19). Plain numbers, Node-safe.
//
// Laser of 2025: deck, railings, mid landing and lower landing, the hall of the lift, the tubes of the south support between 483.4 and 484.3 m, the
// lower chord wherever it shows beside the deck. What lies under the deck comes from three photographs of 2024 to 2026 (Wikimedia Commons,
// "Passerelle Lucy-Dutoit-03", "-08a", "Tram Lausanne-20261217-01-Flon"), their cameras solved from points the laser knows too: the truss has a node
// every 2.50 m on both sides (± 0.05), the rod under it one every 7.50 m (± 0.4 m along, ± 0.3 m in height), the north support is known to ± 0.4 m.
//
// Frame: s = m along the deck from its bend before the Grand-Pont southwards, u = m across, positive to the west (the lift and the stair).
const O = [-253.3, -767.5], T = [-0.31383, 0.94948], N = [-0.94948, -0.31383];
export const at = (s, u) => [O[0] + T[0] * s + N[0] * u, O[1] + T[1] * s + N[1] * u];
export const frame = (x, z) => [(x - O[0]) * T[0] + (z - O[1]) * T[1], (x - O[0]) * N[0] + (z - O[1]) * N[1]];

/** Drawn and made solid here, no longer by src/world/roads: the parts of pipeline/roads/deck_survey.py 44647283, 909930463, 44385864 (which one rides on) */
export const OWN = (id) => /^chain\/(44647283|909930463|44385864)(-|$)/.test(id);

export const DECK = { s0: -2.8, s1: 87.6, half: 2.8, thick: 0.42, notch: [3.8, 11.0, 0.75], step: [2.1, 3.9] };   // notch: beside the stair, on the west: from s, to s, edge; step: where one steps on to it
export const deckY = (s) => 492.5 + 0.0047 * s;
export const TRUSS = { s0: 0, s1: 82.5, node: 2.5, u: 2.4, top: 2.3, chord: 0.12, bar: 0.075 };     // chord, bar: radii
export const chordY = (s) => 490.0 + 0.0045 * s;                                                   // middle of the lower chords
/** The rod under the middle from the south support to the far end: [s, y] */
export const ROD = [[30, 489.75], [37.5, 488.35], [45, 487.15], [52.5, 486.55], [60, 486.55], [67.5, 487.15], [75, 488.35], [82.5, 489.75]];
/** Round tubes from the ground up: foot [s, u], head [s, u, y], radius */
export const TUBES = [
  { id: 'south-west', foot: [28.75, 2.05], head: [30.05, 0.35, 489.7], r: 0.17 },
  { id: 'south-brace', foot: [28.7, -2.6], head: [30.05, 0.35, 489.7], r: 0.17 },
  { id: 'south-east', foot: [28.7, -2.6], head: [30, -2.4, 490.2], r: 0.13 },
  { id: 'north-foot', foot: [11.9, -0.45], head: [10.2, 0, 489.6], r: 0.17 },
  { id: 'north-brace', foot: [10, -2.5], head: [10.2, 0, 489.6], r: 0.17 },
  { id: 'north-east', foot: [10, -2.5], head: [10.2, -2.4, 490.1], r: 0.13 },
];
const GROUND = 480;                                                 // the feet are given at this height
/** Middle of a tube at height y → [s, u] */
export const tubeAt = ({ foot, head }, y) => { const t = (y - GROUND) / (head[2] - GROUND); return [foot[0] + (head[0] - foot[0]) * t, foot[1] + (head[1] - foot[1]) * t]; };

/** The hall before the lift: grey louvres on three sides, open to the deck */
export const HALL = { s0: 50.7, s1: 57.1, u0: 2.5, u1: 5.3, top: 495.64, band: 0.75 };
export const RAIL = { post: 2.5 / 3, west: 1.22, east: 1.05, glass: 1.55 };

/** The stair: flights and landings as they are ridden (deck_survey.json), [s0, s1, u, y0, y1]; half: with the stringers */
export const STAIR = { half: 0.95, depth: 0.95, flights: [[3.85, 7.2, 2.08, 492.48, 490.58], [7.2, 9.2, 2.08, 490.56, 490.2], [9.2, 13.8, 2.08, 490.18, 487.45], [14.67, 8.5, 0.5, 487.16, 484.12]],
  landing: [13.8, 15.65, -0.45, 3.03, 487.22] };
