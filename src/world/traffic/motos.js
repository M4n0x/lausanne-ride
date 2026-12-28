// Parked scooters and motorbikes: data format, pose on the ground, choice of the version by distance, colliders. Node-safe: no three.js, no DOM.
// The models: moto-models.js; where they stand: pipeline/traffic/motos.mjs → public/data/traffic/motos.json, loaded after the first picture.
//   motos.json: { version, rows: [[x cm, z cm, heading°, kind × 16 + colour, … (four numbers a vehicle, in the order they stand)], …] }
import { MOTOS } from './moto-models.js';

export const MOTOS_FILE = 'traffic/motos.json';
/** Paints (like COLOURS of the cars: linear rgb, metal) and how many of a hundred have them; `retro`: only on the small classic scooter */
export const MOTO_COLOURS = [
  { name: 'black', rgb: [0.03, 0.031, 0.034], metal: 0, of: 30 },
  { name: 'white', rgb: [0.76, 0.77, 0.77], metal: 0, of: 16 },
  { name: 'grey', rgb: [0.27, 0.28, 0.29], metal: 1, of: 15 },
  { name: 'silver', rgb: [0.55, 0.56, 0.58], metal: 1, of: 8 },
  { name: 'darkblue', rgb: [0.025, 0.05, 0.15], metal: 1, of: 10 },
  { name: 'red', rgb: [0.46, 0.022, 0.02], metal: 0, of: 11 },
  { name: 'darkgreen', rgb: [0.04, 0.09, 0.055], metal: 1, of: 3 },
  { name: 'orange', rgb: [0.6, 0.17, 0.02], metal: 0, of: 2 },
  { name: 'mint', rgb: [0.42, 0.62, 0.53], metal: 0, of: 2, retro: true },
  { name: 'cream', rgb: [0.72, 0.66, 0.5], metal: 0, of: 2, retro: true },
  { name: 'skyblue', rgb: [0.33, 0.5, 0.64], metal: 0, of: 1, retro: true },
];
/** how many of a hundred are of each kind (order of MOTOS) */
export const MOTO_WEIGHTS = [21, 28, 16, 20, 10, 5];
/** metres from the camera: near version, middle, far; beyond nothing. At most NEAR_MOST near ones, the closest: some yards hold fifty. */
export const MOTO_NEAR = 16, MOTO_MIDDLE = 60, MOTO_FAR = 250, NEAR_MOST = 24;
export const MOTO_SOLID = 1.05, GROUP = 6;

/** motos.json → [{ x, z, heading (rad), kind, colour, row }] */
export function parseMotos(json) {
  const out = [];
  (json?.rows ?? []).forEach((a, row) => {
    for (let i = 0; i + 3 < a.length; i += 4) out.push({ x: a[i] / 100, z: a[i + 1] / 100, heading: (a[i + 2] * Math.PI) / 180, kind: a[i + 3] >> 4, colour: a[i + 3] & 15, row });
  });
  return out;
}

/** box on the ground (as carBox of placement.js): the body, `pad` wider */
export function motoBox(m, pad = 0) {
  const T = MOTOS[m.kind];
  return { x: m.x, z: m.z, h: m.heading, dx: Math.sin(m.heading), dz: -Math.cos(m.heading), hl: T.L / 2 + pad, hw: T.W / 2 + pad };
}

/** how it stands: height of the middle between the wheels, pitch from the ground under both wheels, roll on its stand */
export function motoPose(m, heightAt) {
  const T = MOTOS[m.kind], dx = Math.sin(m.heading), dz = -Math.cos(m.heading), a = T.WB / 2;
  const yf = heightAt(m.x + dx * a, m.z + dz * a), yr = heightAt(m.x - dx * a, m.z - dz * a);
  return { y: (yf + yr) / 2, pitch: Math.atan2(yf - yr, T.WB), roll: T.lean };
}

/** version of every vehicle seen from (x, y, z): 0 near, 1 middle, 2 far, 3 none; list: [{ x, y, z }], out: Int8Array */
export function motoVersions(list, x, y, z, out = new Int8Array(list.length)) {
  const near = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i], d2 = (m.x - x) ** 2 + (m.y - y) ** 2 + (m.z - z) ** 2;
    out[i] = d2 < MOTO_MIDDLE ** 2 ? 1 : d2 < MOTO_FAR ** 2 ? 2 : 3;
    if (d2 < MOTO_NEAR ** 2) near.push([d2, i]);
  }
  if (near.length > NEAR_MOST) near.sort((a, b) => a[0] - b[0]);
  for (let k = 0; k < Math.min(near.length, NEAR_MOST); k++) out[near[k][1]] = 0;
  return out;
}

function hull(P) {
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (Q) => { const h = []; for (const p of Q) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half(P.reverse())];
}
const corners = ({ x, z, dx, dz, hl, hw }) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([f, r]) => [x + dx * hl * f - dz * hw * r, z + dz * hl * f + dx * hw * r]);

/** Outlines of what is solid: neighbours of a row that leave no room between them, at most GROUP together. [{ ring: [x, z, …], list }] */
export function motoGroups(motos) {
  const out = [];
  let g = null;
  for (const m of motos) {
    const last = g?.at(-1), dx = last && m.x - last.x, dz = last && m.z - last.z;
    // side by side: at most half a metre of air; behind each other along a kerb: the same
    const s = last && Math.sin(last.heading), c = last && -Math.cos(last.heading), along = last && Math.abs(dx * s + dz * c), across = last && Math.abs(dz * s - dx * c);
    const next = last && last.row === m.row && g.length < GROUP && Math.abs(Math.sin(m.heading - last.heading)) < 0.35 && ((across < 1.3 && along < 1.4) || (across < 0.5 && along < 2.75));
    if (next) g.push(m); else out.push((g = [m]));
  }
  return out.map((list) => ({ list, ring: hull(list.flatMap((m) => corners(motoBox(m, -0.04)))).flat() }));
}

export function addMotoColliders(world, motos, heightfield) {
  const groups = motoGroups(motos);
  for (const { ring, list } of groups) {
    const y = list.map((m) => heightfield?.getHeight(m.x, m.z) ?? 0);
    world.addPolygon(ring, { yMin: Math.min(...y), yMax: Math.max(...y) + MOTO_SOLID, kind: 'prop', id: 'moto' });
  }
  return groups.length;
}
