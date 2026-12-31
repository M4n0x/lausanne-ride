// Places for the report mode: the names for "Go to". Pure JS.
import { NO_RIDE } from '../fly/street.js';

export const plain = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Houses that are neither in the open data of the game nor on its own list of landmarks (at most 20 there): [name, what, x, z] of a free place before the entrance. */
export const HOUSES = [['Capitole', 'Cinema, Avenue du Théâtre', 143.7, -494.8], ['CHUV, main entrance', 'Hospital', 661, -1263], ['CHUV, Rue du Bugnon 44', 'Hospital', 527, -1160], ["CHUV, children's hospital", 'Hospital', 594, -1386],
  ['Liip, Rue Etraz 4', 'Agency', 330.4, -569.4], ['Olympic countdown clock', 'Place de la Navigation, Ouchy', -565, 812], ['Riponne, wooden stage', 'Place de la Riponne', -61.5, -998],
  ['Horloge de la Palud', 'Animated clock, Place de la Palud', -49, -841],
  ['Pavillon thaïlandais', 'Thai pavilion, Parc du Denantou', 515.8, 899.2],
  ['MCBA, Musée cantonal des Beaux-Arts', 'Art museum, Plateforme 10', -649.6, -436.6]];

/** Everything "Go to" knows: [{ name, what, x, z, key }]. A street is found at the middle of its longest way. */
export function placeList({ ways = [], landmarks = [], venues = [], docks = [], metro = [], quarters = [], houses = HOUSES, bounds }) {
  const inside = (x, z) => !bounds || (x > bounds.xMin && x < bounds.xMax && z > bounds.zMin && z < bounds.zMax);
  const streets = new Map(), out = [];
  for (const w of ways) {
    if (!w.name || w.tunnel || w.indoor || NO_RIDE.has(w.kind) && !w.steps) continue;
    const p = w.pts;
    let len = 0;
    for (let i = 0; i + 3 < p.length; i += 2) len += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
    let left = len / 2, x = p[0], z = p[1];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      if (l > 0 && left <= l) { x = p[i] + (p[i + 2] - p[i]) * (left / l); z = p[i + 1] + (p[i + 3] - p[i + 1]) * (left / l); break; }
      left -= l;
    }
    if (inside(x, z) && !(streets.get(w.name)?.len >= len)) streets.set(w.name, { len, x, z });
  }
  const add = (name, what, x, z) => { if (name && Number.isFinite(x) && Number.isFinite(z) && inside(x, z)) out.push({ name, what, x, z, key: plain(name) }); };
  for (const l of landmarks) add(l.name, 'Landmark', l.x, l.z);
  for (const v of venues) add(v.name, v.address || 'Bar, café, restaurant', v.x, v.z);
  for (const h of houses) add(...h);
  const seen = new Set();
  for (const e of metro) if (!seen.has(e.name)) { seen.add(e.name); add(e.name, `Metro ${(e.lines ?? []).join(', ')}`.trim(), e.x, e.z); }
  for (const d of docks) add(d.name, 'Bike dock', d.x, d.z);
  for (const [n, x, z, what = 'Quarter'] of quarters) add(n, what, x, z);
  for (const [n, s] of streets) add(n, 'Street', s.x, s.z);
  return out;
}

/** The addresses of addresses.json.gz (pipeline/buildings/numbers.mjs): [{ name, what, x, z, h, key, address }], h: heading of the house's door. */
export function addressList({ streets }) {
  return streets.flatMap(([street, numbers]) => numbers.map(([n, x, z, h]) => ({ name: `${street} ${n}`, what: 'Address', x: x / 10, z: z / 10, h: h === undefined ? null : h * Math.PI / 180, key: plain(`${street} ${n}`), address: true })));
}

/** A camera before a door, looking at it and its number: { x, y, z, tx, ty, tz }; closer where something solid stands in between. */
export function beforeDoor({ x, z, h }, height, blocked = () => false) {
  const nx = Math.sin(h), nz = -Math.cos(h), y = height(x + nx * 0.5, z + nz * 0.5);
  let d = 1;
  while (d < 7 && !blocked(x + nx * (d + 1), z + nz * (d + 1))) d += 0.5;
  return { x: x + nx * d, y: Math.max(height(x + nx * d, z + nz * d), y - 1) + 1.8, z: z + nz * d, tx: x, ty: y + 1.5, tz: z };
}

/** Matches for what was typed, best first: whole name, beginning of it, beginning of a word, all words somewhere. "x, z" is a place too. */
export function findPlaces(list, text, max = 8) {
  const xz = /^\s*(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text);
  if (xz) return [{ name: `${xz[1]}, ${xz[2]}`, what: 'Map position', x: Number(xz[1]), z: Number(xz[2]) }];
  const q = plain(text);
  if (!q) return [];
  const words = q.split(' '), number = /\d/.test(q), out = [];
  for (const p of list) {
    if (p.address && !number) continue;                  // a street name alone means the street
    const at = ` ${p.key}`;
    const rank = p.key === q ? 0 : p.key.startsWith(q) ? 1 : at.includes(` ${q}`) ? 2 : words.every((w) => at.includes(` ${w}`)) ? 3 : words.every((w) => at.includes(w)) ? 4 : -1;
    if (rank >= 0) out.push([rank, p]);
  }
  const street = q.replace(/ \d+[a-z]*$/, '');               // a number nobody has: the street
  if (!out.length && street !== q) return findPlaces(list, street, max);
  return out.sort((a, b) => a[0] - b[0] || a[1].key.length - b[1].key.length || a[1].key.localeCompare(b[1].key)).slice(0, max).map(([, p]) => p);
}
