// The station's south side along the Rue du Simplon as the laser of 2025 has it (w19, reports 114, 115): the entrance under the viaduct, the arches beside it,
// the building site of the Léman 2030 works. World metres; the walls and the ground are pipeline/walls/simplon.json and path_levels.json. Node-safe. Owner: simplon.

/** A line on plan one measures along: at(s, o) = [x, z] s m along it, o m to its right */
export function line(P) {
  const S = [0]; for (let k = 1; k < P.length; k++) S.push(S[k - 1] + Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
  const seg = (s) => { let k = 0; while (k + 2 < P.length && s > S[k + 1]) k++; return k; };
  return { P, S, L: S.at(-1), at(s, o = 0) { const k = seg(s), l = S[k + 1] - S[k], tx = (P[k + 1][0] - P[k][0]) / l, tz = (P[k + 1][1] - P[k][1]) / l, d = s - S[k]; return [P[k][0] + tx * d - tz * o, P[k][1] + tz * d + tx * o]; },
    dir(s) { const k = seg(s), l = S[k + 1] - S[k]; return [(P[k + 1][0] - P[k][0]) / l, (P[k + 1][1] - P[k][1]) / l]; } };
}

// the face of the viaduct from the yard to the Passage des Saugettes, the square on its right
export const FACE = line([[-366.0, -239.6], [-361.84, -238.8], [-354.2, -236.7], [-346.4, -234.9], [-338.46, -233.3], [-330.7, -231.6], [-322.95, -229.65], [-315.15, -227.84], [-303.5, -224.75], [-299.9, -222.95],
  [-296.0, -221.95], [-293.0, -221.1], [-285.3, -218.9], [-280.5, -217.5], [-270.9, -214.7], [-266.0, -213.4], [-256.0, -210.45]]);
export const TOP = 447.05;                       // m: the tracks' level on the viaduct
const sOf = (x) => { let a = 0, b = FACE.L; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (FACE.at(m)[0] < x) a = m; else b = m; } return a; };

// The entrance: a slab over it as wide as the glass below, the street at 439.3 m. Openings (stairs and escalator; way to the lift): pipeline/subways/subways.json
export const ENTRY = { from: sOf(-315.1), to: sOf(-302.4), slab: [446.95, 447.35], deep: 2.0, glass: { in: 1.5, out: 3.9, y0: 445.72, y1: 445.42, bays: 9 }, floor: 439.3,
  mouths: [{ s: sOf(-308.48), w: 4.8 }, { s: sOf(-303.95), w: 2.6 }], head: 441.93 };
export const RAIL = { from: 0, to: FACE.L, h: 1.05 };
// Arches in the wall east of it (photo of 2022; boards in them), evenly spaced: the photo shows some ten of them
export const ARCHES = { from: sOf(-298.6), step: 3.5, n: 12, w: 2.3, spring: 1.7, top: 3.1 };

// Fences 2 m high, white sheets on them; the border of the site as mapped in December 2026, which is where the laser has them round the yard
export const FENCES = [
  { id: 'wall', P: [[-456.4, -244.1], [-431.7, -236.55], [-403.2, -226.9], [-370.0, -216.4], [-369.3, -215.7]] },
  { id: 'yard', P: [[-369.3, -215.7], [-322.4, -200.6], [-315.2, -225.6]], gate: [8, 14] },
];
/** The old platform's edge along track 9: a railing 1.1 m high */
export const QUAY = [[-490.5, -268.7], [-477.1, -264.2], [-458.0, -258.3], [-439.5, -252.9], [-420.1, -248.1], [-400.6, -243.95], [-384.0, -239.7]];

const deg = (x, z) => { const l = Math.hypot(x, z); return [x / l, z / l]; }, ALONG = deg(0.96, 0.29), VIADUCT = deg(0.972, 0.234);
// What stands on the site: middle, length along `u`, width, ground, height. office: windows and a door; box: a container; stack: beams and boards
export const BOXES = [
  { k: 'box', c: [-479.0, -260.5], u: ALONG, l: 9.0, w: 2.5, y: 447.6, h: 2.6, tint: [0.12, 0.2, 0.34] },
  { k: 'office', c: [-456.8, -253.9], u: ALONG, l: 11.0, w: 4.0, y: 447.6, h: 3.4, tint: [0.62, 0.63, 0.62] },
  { k: 'office', c: [-430.0, -245.6], u: ALONG, l: 7.2, w: 4.6, y: 447.6, h: 3.4, tint: [0.62, 0.63, 0.62] },
  { k: 'office', c: [-417.6, -241.0], u: ALONG, l: 18.4, w: 2.8, y: 447.6, h: 3.45, tint: [0.62, 0.63, 0.62] },
  { k: 'box', c: [-404.4, -240.4], u: ALONG, l: 4.4, w: 2.6, y: 447.55, h: 2.55, tint: [0.5, 0.5, 0.48] },
  { k: 'box', c: [-357.6, -221.2], u: deg(0.13, -0.99), l: 6.1, w: 2.5, y: 438.45, h: 2.6, tint: [0.12, 0.2, 0.34] },
  { k: 'stack', c: [-355.9, -228.7], u: deg(0.13, -0.99), l: 5.2, w: 2.3, y: 438.95, h: 2.0 },
  { k: 'box', c: [-334.8, -223.9], u: VIADUCT, l: 6.1, w: 2.5, y: 438.75, h: 2.6, tint: [0.36, 0.1, 0.07] },
  { k: 'box', c: [-330.2, -220.8], u: deg(0.2, -0.98), l: 6.1, w: 2.5, y: 438.75, h: 2.6, tint: [0.5, 0.5, 0.48] },
  { k: 'stack', c: [-345.4, -230.4], u: VIADUCT, l: 5.4, w: 1.6, y: 438.95, h: 1.8 },
  { k: 'stack', c: [-337.4, -227.4], u: VIADUCT, l: 7.6, w: 1.8, y: 438.9, h: 1.6 },
  { k: 'box', c: [-334.7, -230.8], u: VIADUCT, l: 3.4, w: 2.0, y: 439.05, h: 2.4, tint: [0.42, 0.33, 0.05] },
  { k: 'stack', c: [-346.0, -210.4], u: deg(0.95, 0.31), l: 7.0, w: 2.2, y: 438.6, h: 1.9 },
  { k: 'stack', c: [-338.2, -208.3], u: deg(0.95, 0.31), l: 6.0, w: 2.2, y: 438.5, h: 1.6 },
];
// The kiosk of the Place des Saugettes (OSM: TrainTrain, café and wine): a container with a hatch to the square on its long side
export const KIOSK = { c: [-300.3, -215.1], u: deg(0.94, 0.34), l: 6.4, w: 2.5, y: 439.05, h: 2.5, tint: [0.045, 0.08, 0.06] };
// The gangway for the cables over the ledge: a deck of sheet metal on posts
export const GANGWAY = { P: [[-430.0, -239.3], [-421.6, -236.7], [-413.9, -234.45], [-402.6, -230.8], [-391.1, -227.35], [-383.6, -224.7], [-373.2, -221.2]], w: 2.0, foot: 443.42, y: 446.6 };

/** Corners of a box on plan */
export const corners = ({ c, u, l, w }) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + u[0] * a * l / 2 - u[1] * b * w / 2, c[1] + u[1] * a * l / 2 + u[0] * b * w / 2]);
