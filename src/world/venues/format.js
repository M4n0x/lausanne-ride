// The best-known bars, cafés and restaurants: terrace furniture, shop fronts, awnings, lamps. Node-safe.
// Written by pipeline/signs/venues.mjs from pipeline/signs/venues.json (positions already clear of lanes, walls and trees).
//   colours   ['#rrggbb', …]                       (c = index, -1 = none)
//   seats     [x, z, heading°, kind, cTable, cChair, y?]   kind: index into SEATS; y: on a slab instead of the ground
//   parasols  [x, z, heading°, size, round 0/1, c, c2, y?] stands on the table under it
//   tents     [x, z, heading°, width, depth, c, c2, y?]    canopy on four posts
//   sails     [x, z, heading°, size, c]
//   awnings   [x, y, z, heading°, width, c, c2, bulbs 0/1] on the wall, y = upper edge
//   fronts    [x, y, z, heading°, width, height, cFrame, cBase, cGlass]   y = lowest ground in front
//   lamps     [x, y, z, heading°, kind 0 lantern / 1 small lamp]
//   planters, palms [x, z, heading°, y?]; hedges [x0, z0, x1, z1]; bulbs [x0, y0, z0, x1, y1, z1]; bars [x, z, heading°, width]
//   things    [x, y, z, heading°, kind, c]                kind: index into THINGS; c: its colour
//   posts     [x, z]                                       under a free-standing sign board (colliders only)
//   venues    [{ id, name, address, x, z, sign: [x, z], from: { seats: [first, count], … } }]
export const VENUES_FILE = 'venues/venues.json';
export const THINGS = ['counter', 'billiard', 'football', 'cask', 'hut', 'basin'];
/** Half width and half depth (m) of what one cannot ride through, height */
export const THING_SIZE = { counter: [1.7, 0.4, 1.12], billiard: [1.25, 0.7, 0.85], football: [0.72, 0.4, 0.95], cask: [0.32, 0.32, 0.95], hut: [2.85, 1.15, 2.25], basin: [1.05, 1.05, 0.45] };
export const SEATS = ['bistro', 'wood', 'metal', 'long'];
/** Chair centres round a table (table frame: x along, z across) and the way they face (radians), per kind. */
export const CHAIRS = {
  bistro: [[0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]],
  wood: [[0.35, 0.62], [-0.35, 0.62], [0.35, -0.62], [-0.35, -0.62]],
  metal: [[0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]],
  long: [[0.55, 0.62], [-0.55, 0.62], [0.55, -0.62], [-0.55, -0.62]],
};
export const SEAT_R = { bistro: 0.75, wood: 0.75, metal: 0.75, long: 0.85 };

const rad = (d) => (d * Math.PI) / 180;
export function parseVenues(d) {
  const at = (list, f) => (d[list] ?? []).map(f);
  return {
    ...d,
    seats: at('seats', ([x, z, h, kind, table, chair, y]) => ({ x, z, h: rad(h), kind: SEATS[kind], table, chair, y })),
    parasols: at('parasols', ([x, z, h, size, round, c, c2, y]) => ({ x, z, h: rad(h), size, round, c, c2, y })),
    tents: at('tents', ([x, z, h, w, d_, c, c2, y]) => ({ x, z, h: rad(h), w, d: d_, c, c2, y })),
    sails: at('sails', ([x, z, h, size, c]) => ({ x, z, h: rad(h), size, c })),
    awnings: at('awnings', ([x, y, z, h, w, c, c2, bulbs]) => ({ x, y, z, h: rad(h), w, c, c2, bulbs })),
    fronts: at('fronts', ([x, y, z, h, w, height, frame, base, glass]) => ({ x, y, z, h: rad(h), w, height, frame, base, glass })),
    lamps: at('lamps', ([x, y, z, h, kind]) => ({ x, y, z, h: rad(h), kind })),
    planters: at('planters', ([x, z, h, y]) => ({ x, z, h: rad(h), y })),
    palms: at('palms', ([x, z, h, y]) => ({ x, z, h: rad(h), y })),
    things: at('things', ([x, y, z, h, kind, c]) => ({ x, y, z, h: rad(h), kind: THINGS[kind], c })),
    bars: at('bars', ([x, z, h, w]) => ({ x, z, h: rad(h), w })),
  };
}

/** Local (right, forward) of a thing with heading h → world [x, z]. Heading 0 looks north (-z), right is east. */
export function place(it, right, fwd) {
  const s = Math.sin(it.h), c = Math.cos(it.h);
  return [it.x + right * c + fwd * s, it.z + right * s - fwd * c];
}

/** Every chair: { x, z, h } with h the way the guest looks (at the table). */
export function chairsOf(seat) {
  return CHAIRS[seat.kind].map(([a, b]) => {
    const [x, z] = place(seat, a, b);
    const long = seat.kind === 'wood' || seat.kind === 'long';
    const [tx, tz] = place(seat, long ? a : 0, 0);
    return { x, z, h: Math.atan2(tx - x, -(tz - z)) };
  });
}

/** The stretches of wall where a venue has a front or an awning of its own: [{ x, z, nx, nz, w }] (d: the parsed or the raw file). */
export const ownFronts = (d) => [...(d.awnings ?? []), ...(d.fronts ?? [])].map((o) => (Array.isArray(o) ? { x: o[0], z: o[2], h: rad(o[3]), w: o[4] } : o))
  .map(({ x, z, h, w }) => ({ x, z, nx: Math.sin(h), nz: -Math.cos(h), w }));
/** Does an awning of width w at (x, z) with heading a hang on that stretch of wall? */
export const overOwn = (o, x, z, a, w) => {
  const u = (z - o.z) * o.nx - (x - o.x) * o.nz, d = (x - o.x) * o.nx + (z - o.z) * o.nz;
  return Math.abs(d) < 0.6 && Math.sin(a) * o.nx - Math.cos(a) * o.nz > 0.9 && Math.abs(u) < (o.w + w) / 2 - 0.1;
};
