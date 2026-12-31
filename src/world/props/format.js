// Decoder for public/data/props/props.json (pipeline/props/build.py). Node-safe.
import { parseParks } from './parks.js';
import { SHELTER_KINDS } from './shelter-plan.js';
export const PROPS_FILE = 'props/props.json';
const D2R = Math.PI / 180;
export const HUNG = 200;         // dm, added: a railing on the outer face of a wall whose top is a path's own surface: it stands on the higher ground beside it (pipeline/props/guards.mjs)
export const BALUSTRADE = 300;   // dm, added: turned balusters of stone between piers, on the edge of a terrace (pipeline/props/edges.json)
export const ONWALL = 1000;       // dm, added: an iron fence on a low wall of its own: 1000 + 100 * height of the wall + height of both (pipeline/props/borders.json)
export const LIP = 0.11;         // m: the coping lies on top of a garden wall's own height
export const CONCRETE = 100;     // dm, added to the height of a garden wall: of concrete like the wall it stands on, not of rubble
export const NOISE = 200;         // dm, added to the height of a garden wall: a noise barrier of the railway, panels of concrete between posts of steel (w20y)
export const SHELTER_ROW = 10;    // numbers to one bus shelter
export const CHAINLINK = 100;    // dm, added to the height of a fence: wire mesh between steel posts (pipeline/props/build.py), else a railing

function rows(a, n, fn) {
  const out = [];
  for (let i = 0; i + n <= a.length; i += n) out.push(fn(a, i));
  return out;
}

const wallOf = (type) => Math.floor((type - ONWALL) / 100);      // dm

export function parseProps(data) {
  const u = data.unit;
  const oriented = (a, i) => ({ x: a[i] * u, z: a[i + 1] * u, heading: a[i + 2] * D2R });
  const strip = (s) => ({ height: s[0] * u, pts: rows(s.slice(1), 2, (a, i) => [a[i] * u, a[i + 1] * u]) });
  return {
    lamps: rows(data.lamps, 3, oriented),
    benches: rows(data.benches, 3, oriented),
    // the roof's middle, the way its front looks, length, depth, how high it is over the floor, its kind, the end at which the next roof follows (+ 4: with a ticket machine), the stop's name and lines (shelter-plan.js)
    shelters: rows(data.shelters, SHELTER_ROW, (a, i) => ({ x: a[i] / 100, z: a[i + 1] / 100, heading: (a[i + 2] / 10) * D2R, l: a[i + 3] / 100, w: a[i + 4] / 100, h: a[i + 5] / 100,
      kind: SHELTER_KINDS[a[i + 6]], joined: ['', 'r', 'l'][a[i + 7] & 3], desk: a[i + 7] > 3, name: data.names[a[i + 8]] ?? '', lines: data.names[a[i + 9]] ?? '' })),
    fountains: rows(data.fountains, 4, (a, i) => ({ x: a[i] * u, z: a[i + 1] * u, r: a[i + 2] * u, style: a[i + 3] })),
    lampStyle: data.lampStyle,
    names: data.names,
    stops: rows(data.stops, 5, (a, i) => ({ ...oriented(a, i), name: data.names[a[i + 3]], lines: data.names[a[i + 4]] })),
    plates: rows(data.plates, 4, (a, i) => ({ ...oriented(a, i), name: data.names[a[i + 3]] })),
    roadsigns: rows(data.roadsigns, 4, (a, i) => ({ ...oriented(a, i), kind: a[i + 3] })),
    peds: rows(data.peds, 3, oriented),
    postboxes: rows(data.postboxes, 3, oriented),
    recycling: rows(data.recycling, 3, oriented),
    ticketm: rows(data.ticketm, 3, oriented),
    meters: rows(data.meters, 3, oriented),
    hydrants: rows(data.hydrants, 3, oriented),
    flags: rows(data.flags, 4, (a, i) => ({ ...oriented(a, i), red: a[i + 3] })),
    lanterns: rows(data.lanterns, 3, oriented),
    bins: rows(data.bins, 3, oriented),
    bollards: rows(data.bollards, 3, oriented),
    refugeposts: rows(data.refugeposts ?? [], 3, oriented),      // black and yellow, on the refuges (w20u)
    signals: rows(data.signals, 3, oriented),
    planters: rows(data.planters, 3, oriented),
    racks: rows(data.racks, 4, (a, i) => ({ ...oriented(a, i), variant: a[i + 3] })),
    signs: rows(data.signs, 4, (a, i) => ({ ...oriented(a, i), kind: a[i + 3] })),
    tables: rows(data.tables, 4, (a, i) => ({ ...oriented(a, i), umbrella: a[i + 3] })),
    walls: [...data.walls.map((s) => ({ ...strip([s[0] % CONCRETE, ...s.slice(1)]), concrete: s[0] >= CONCRETE && s[0] < NOISE, noise: s[0] >= NOISE })),
      ...data.fences.filter((s) => s[0] >= ONWALL).map((s) => ({ ...strip([0, ...s.slice(1)]), height: wallOf(s[0]) * u - LIP, concrete: false }))],
    fences: data.fences.map((s) => ({ ...strip([s[0] % CHAINLINK - (s[0] >= ONWALL ? wallOf(s[0]) : 0), ...s.slice(1)]), chainlink: s[0] >= CHAINLINK && s[0] < HUNG, hung: s[0] >= HUNG && s[0] < BALUSTRADE,
      balustrade: s[0] >= BALUSTRADE && s[0] < ONWALL, base: s[0] >= ONWALL ? wallOf(s[0]) * u : 0 })),
    park: parseParks(data),
    stats: data.stats,
  };
}

export const MAX_STEP = 2; // m of ground height change within one strip segment before it is a cliff edge

/** What a fence stands on: its low wall; under a hung one the highest within 0.4 m, the top of the wall it is fixed to. */
export const footOf = (f, ground) => (f.hung ? (x, z) => Math.max(ground(x, z), ground(x + 0.4, z), ground(x - 0.4, z), ground(x, z + 0.4), ground(x, z - 0.4)) : f.base ? (x, z) => ground(x, z) + f.base : ground);

/**
 * Ground-follow a wall/fence polyline with heights sampled at every vertex. Segments that bulge off the
 * terrain are split in four; segments climbing more than MAX_STEP are dropped (cliff edges).
 * → { segments: [{ax,az,ya,bx,bz,yb}], split, dropped: [[x,z,dy]] }
 */
export function groundStrip(pts, ground) {
  const segments = [], dropped = [];
  let split = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const s = [0, 1, 2, 3, 4].map((k) => {
      const x = ax + ((bx - ax) * k) / 4, z = az + ((bz - az) * k) / 4;
      return { x, z, y: ground(x, z) };
    });
    const bulge = s.some((p, k) => Math.abs(p.y - (s[0].y + ((s[4].y - s[0].y) * k) / 4)) > 0.25);
    const stations = bulge ? s : [s[0], s[4]];
    if (bulge) split++;
    for (let k = 0; k < stations.length - 1; k++) {
      const a = stations[k], b = stations[k + 1];
      // a short sub-piece may still sit on a cliff: judge the whole original segment too
      const dy = Math.max(Math.abs(b.y - a.y), Math.abs(s[4].y - s[0].y));
      if (dy > MAX_STEP) dropped.push([+a.x.toFixed(1), +a.z.toFixed(1), +dy.toFixed(1)]);
      else segments.push({ ax: a.x, az: a.z, ya: a.y, bx: b.x, bz: b.z, yb: b.y });
    }
  }
  return { segments, split, dropped };
}
