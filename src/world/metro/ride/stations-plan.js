// The ten stations of the m2 one can ride between: where one comes up, and what their platforms look like. Pure numbers (Node-safe).
//
// Platforms: OSM outlines, m to the right of the track up the hill: `right` = depth of the platform towards the Croisettes, `left` = towards Ouchy; [from, to] along the
// track from the stop. What stands on them: platform.js (the same in all stations); what makes each hall that station, and what is guessed: halls.js.
// `h` height of the hall over the platform, `end` colour of the walls at its ends, `up` what one sees at the head of the stairs, light: `amb` everywhere, `tube` from the
// row of tubes, `bright` all of it (daylit halls are brighter than deep ones).
export const MAGENTA = [0.62, 0.05, 0.3];

/** `exit`: [x, z, heading outward, heading one looks in if not outward: along the way, where a wall, steps or a hedge is opposite] of the door one comes up at
 *  (metro.json entrances and stairwells), best first */
export const STATIONS = [
  { name: 'Ouchy-Olympique', short: 'Ouchy', right: 3.1, left: 3.1, span: [-17, 17], h: 4.9, end: [0.2, 0.25, 0.6], floor: [0.302, 0.291, 0.28], up: 'day', amb: 0.62, tube: 0.75, bright: 2.24, exit: [[-581.9, 744.6, -1.357], [-589.3, 784.4, -2.909]] },
  { name: 'Jordils', right: 3.9, left: 2.8, span: [-17, 17], h: 3.2, end: [0.62, 0.62, 0.6], floor: [0.224, 0.185, 0.146], up: 'day', amb: 0.4, tube: 0.85, bright: 1.89, exit: [[-516.34, 490.6, -1.371]] },
  { name: 'Délices', right: 2.3, left: 2.3, span: [-17, 20], h: 3.4, end: [0.74, 0.75, 0.75], floor: [0.168, 0.174, 0.185], up: 'day', amb: 0.65, tube: 0.6, bright: 2.66, exit: [[-459.87, 188.15, 2.3, 2.85], [-445.73, 188.78, -0.21]] },
  { name: 'Grancy', right: 4.4, left: 4.2, span: [-17, 17], h: 4.1, end: [0.3, 0.3, 0.31], floor: [0.28, 0.274, 0.269], up: 'day', amb: 0.55, tube: 0.65, bright: 2.38, exit: [[-401.08, -85.2, -0.4, 0.22], [-387.72, -85.5, 1.784]] },
  { name: 'Lausanne-Gare', short: 'Gare CFF', right: 2.6, left: 2.6, span: [-17, 22], h: 3.7, end: [0.33, 0.29, 0.26], floor: [0.258, 0.241, 0.224], up: 'lit', amb: 0.36, tube: 0.9, bright: 1.89, exit: [[-338, -372.97, -2.927], [-347.3, -374.99, -2.927], [-325.6, -370.27, -2.927]] },
  { name: 'Lausanne-Flon', short: 'Flon', right: 6.4, left: 6.6, span: [-17, 17], h: 3.9, end: [0.4, 0.41, 0.43], floor: [0.202, 0.185, 0.174], up: 'lit', amb: 0.3, tube: 0.75, bright: 2.03, exit: [[-242.6, -708.1, 1.782], [-265.8, -685.5, 0.22], [-266.45, -716.2, -1.313]] },
  { name: 'Riponne - Maurice Béjart', short: 'Riponne', right: 3.1, left: 3, span: [-17, 19], h: 5.2, end: [0.4, 0.4, 0.39], floor: [0.269, 0.269, 0.263], up: 'lit', amb: 0.3, tube: 1, bright: 1.75, exit: [[-77.38, -967.36, 1.801, 0.1], [-80.23, -956.01, 1.801], [-113.1, -951.06, -2.73]] },
  { name: 'Bessières', right: 4.1, left: 5.6, span: [-11.5, 20], h: 4.6, end: [0.52, 0.52, 0.49], floor: [0.19, 0.19, 0.19], up: 'lit', amb: 0.42, tube: 0.85, bright: 2.03, exit: [[227.81, -724.87, 0.826], [241.86, -737.1, -2.316], [221.81, -731.16, -2.401]] },
  { name: 'Ours', right: 3, left: 2.9, span: [-18, 17], h: 4.2, end: [0.55, 0.55, 0.53], floor: [0.269, 0.269, 0.269], up: 'lit', amb: 0.34, tube: 0.85, bright: 2.03, exit: [[517.2, -776.3, 0.326]] },
  { name: 'CHUV', right: 5.4, left: 5.4, span: [-17, 17], h: 5.4, end: [0.46, 0.45, 0.42], floor: [0.336, 0.319, 0.325], up: 'lit', amb: 0.55, tube: 0.6, bright: 2.52, exit: [[601.44, -1380.41, 0.078, -1.45], [590.27, -1381.28, 0.078], [574.15, -1320.6, -1.429]] },
];
/** The line goes on, the map does not. */
export const BEYOND = ['Sallaz', 'Fourmi', 'Vennes', 'Croisettes'];

/** Doors of a train, m behind its nose (vehicles.js, material.js: the same from both ends) */
export const DOORS = [3.12, 7.72, 12.32, 18.96, 23.56, 28.16];
export const NOSE = 15.64;   // m from the middle of a train to its nose
export const FLOOR = 0.95;   // m, platform and floor of the train over the rails
export const EDGE = 1.42;    // m from the middle of the track to the edge of the platform
export const REACH = 8;      // m from a door: here one is told that one can go down
const TALL = 5;              // m up or down that still is the same place

/** Every way down in metro.json: [{ i: station, x, z, y }] */
export function waysDown(data) {
  const out = [], at = (name) => STATIONS.findIndex((s) => s.name === name);
  const add = (name, x, z, y) => { const i = at(name); if (i >= 0) out.push({ i, x, z, y }); };
  for (const e of data.entrances ?? []) if (e.lines?.includes('m2') && e.kind !== 'totem') add(e.name, e.x, e.z, e.y);
  for (const w of data.stairwells ?? []) if (w.lines?.includes('m2') && w.a) add(w.name, w.a[0], w.a[1], w.prof?.[0]?.[1] ?? 0);
  return out;
}

/** The way down at (x, y, z), or null */
export function wayAt(ways, x, y, z, reach = REACH) {
  let best = null, d = reach;
  for (const w of ways) { const q = Math.hypot(w.x - x, w.z - z); if (q < d && Math.abs(w.y - y) < TALL) { d = q; best = w; } }
  return best;
}

/** How far the nearest way down is (m, on the map) */
export const farFrom = (ways, x, z) => ways.reduce((a, w) => Math.min(a, Math.hypot(w.x - x, w.z - z)), Infinity);

/** A free place in front of station i: { x, z, heading }, looking away from the house. `free(x, z, heading)` knows the world. `from`: come up where one went down */
export function placeOutside(i, free) {
  for (const [x, z, h, look = h] of STATIONS[i].exit) for (const d of [3, 4, 5, 2.4, 6.5, 8]) for (const o of [0, 1.2, -1.2, 2.4, -2.4]) {
    const p = { x: x + Math.sin(h) * d + Math.cos(h) * o, z: z - Math.cos(h) * d + Math.sin(h) * o, heading: look };
    if (free(p)) return p;
  }
  const [x, z, h, look = h] = STATIONS[i].exit[0];
  return { x: x + Math.sin(h) * 3, z: z - Math.cos(h) * 3, heading: look };
}
