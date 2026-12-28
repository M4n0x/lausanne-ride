// Traffic data formats + vehicle constants. Node-safe (no three.js, no DOM): used by the layer,
// colliders.js, the pipeline prune step and the tests. Written by pipeline/traffic/build_traffic.py.

export const NETWORK_FILE = 'traffic/network.json';
export const PARKED_FILE = 'traffic/parked.json';
export const LINES_FILE = 'traffic/lines.json';

/**
 * Vehicle types: real dimensions in metres (body length L, width W without mirrors, height H,
 * wheelbase WB, front overhang FO, wheel radius R, track T). Index = type id in parked.json.
 * hatch ≈ VW Golf 8, sedan ≈ BMW 3 (G20), estate ≈ Škoda Octavia Combi, suv ≈ VW Tiguan,
 * van ≈ VW Transporter T6.1 / Ford Transit Custom, bus ≈ Hess lighTram 19 (articulated, 18.7 m).
 */
export const TYPES = [
  { name: 'hatch', L: 4.28, W: 1.79, H: 1.46, WB: 2.64, FO: 0.86, R: 0.315, T: 1.55 },
  { name: 'sedan', L: 4.71, W: 1.83, H: 1.43, WB: 2.85, FO: 0.80, R: 0.325, T: 1.58 },
  { name: 'estate', L: 4.69, W: 1.83, H: 1.47, WB: 2.69, FO: 0.90, R: 0.32, T: 1.56 },
  { name: 'suv', L: 4.51, W: 1.86, H: 1.66, WB: 2.68, FO: 0.86, R: 0.36, T: 1.59 },
  { name: 'van', L: 5.05, W: 1.90, H: 1.99, WB: 3.00, FO: 0.95, R: 0.35, T: 1.62 },
  // tl buses (Hess): articulated 18.7 m (Swisstrolley 3/4, lighTram 19), double-articulated 24.7 m
  // (lighTram 25), rigid 12.1 m (diesel/hybrid lines). WB/FO = the front section's axles.
  { name: 'bus', L: 18.7, W: 2.55, H: 3.25, WB: 5.9, FO: 2.75, R: 0.5, T: 2.1 },
  { name: 'bus-dbl', L: 24.7, W: 2.55, H: 3.25, WB: 5.9, FO: 2.75, R: 0.5, T: 2.1 },
  { name: 'bus-solo', L: 12.1, W: 2.55, H: 3.1, WB: 5.9, FO: 2.75, R: 0.5, T: 2.1 },
  // more car bodies (w19): city ≈ Fiat 500, supermini ≈ Renault Clio / VW Polo, suv-small ≈ Renault Captur / Yaris Cross,
  // suv-large ≈ BMW X5 / Volvo XC90, delivery ≈ Mercedes Sprinter L2H2, ev ≈ Tesla Model 3
  { name: 'city', L: 3.57, W: 1.63, H: 1.49, WB: 2.30, FO: 0.70, R: 0.295, T: 1.42 },
  { name: 'supermini', L: 4.05, W: 1.75, H: 1.44, WB: 2.57, FO: 0.82, R: 0.31, T: 1.52 },
  { name: 'suv-small', L: 4.18, W: 1.77, H: 1.57, WB: 2.59, FO: 0.83, R: 0.335, T: 1.53 },
  { name: 'suv-large', L: 4.90, W: 1.94, H: 1.76, WB: 2.96, FO: 0.86, R: 0.38, T: 1.66 },
  { name: 'delivery', L: 5.60, W: 1.98, H: 2.60, WB: 3.45, FO: 1.00, R: 0.345, T: 1.70 },
  { name: 'ev', L: 4.69, W: 1.83, H: 1.44, WB: 2.87, FO: 0.84, R: 0.335, T: 1.58 },
];
/** type ids that are cars, in the order of their body index (cars.js, the material's panel table) */
export const CARS = [0, 1, 2, 3, 4, 8, 9, 10, 11, 12, 13];
export const BUS = 5, BUS_DBL = 6, BUS_SOLO = 7;
export const isBus = (t) => t >= BUS && t <= BUS_SOLO;
export const BUS_OF_VEHICLE = { art: BUS, dbl: BUS_DBL, solo: BUS_SOLO };
export const BELLOWS = 0.9; // articulation: hinge in the middle of the bellows
/**
 * Bus sections, front to rear: L = section length, axles = distances from the section's front end,
 * doors = [from, to] distances from the section's front end (door leaves on both sides, kerb side = right).
 */
export const BUS_SECTIONS = {
  [BUS]: [
    { L: 11.1, axles: [2.75, 8.65], doors: [[0.35, 1.55], [4.9, 6.2]] },
    { L: 6.7, axles: [3.2], doors: [[0.9, 2.2]] },
  ],
  [BUS_DBL]: [
    { L: 11.1, axles: [2.75, 8.65], doors: [[0.35, 1.55], [4.9, 6.2]] },
    { L: 5.9, axles: [3.0], doors: [[0.7, 1.95]] },
    { L: 5.9, axles: [3.3], doors: [[1.0, 2.25]] },
  ],
  [BUS_SOLO]: [
    { L: 12.1, axles: [2.75, 8.65], doors: [[0.35, 1.55], [5.1, 6.4], [9.9, 11.1]] },
  ],
};
export const POLE_BASE = { fromFront: 8.0, y: 3.62, x: 0.32, len: 6.1 }; // trolley poles on the front section

/**
 * Bus close-up texture (bus-texture.js, 1024²; drawn by material.js for the codes 5 window, 6 panel, 8 front / rear face).
 * Along the bus: u = distance from the section front / LEN. Heights y0..y1 and widths ±hw in metres.
 *   body:     panel seams, grime, streaks (multiplies paint and livery)
 *   interior: seats, passengers, stanchions, far-side windows; looked up with parallax, DEPTH m behind the glass
 *   front:    the bumper below the glass mask as seen from the front (lamps, livery); rear: the same from behind
 *   cab:      driver, wheel, dashboard and aisle behind the windscreen (u along x), CAB_DEPTH m behind it
 *   door:     two glazed leaves, lying: u = height, v = along the bus (rear edge of the door first)
 */
export const BUS_TEX = {
  LEN: 12.4,
  body: { v0: 0.0, v1: 0.2, y0: 0.3, y1: 3.2 },
  interior: { v0: 0.205, v1: 0.425, y0: 1.3, y1: 2.46 },
  front: { u0: 0.0, u1: 0.62, v0: 0.43, v1: 0.715, y0: 0.28, y1: 1.44, hw: 1.28 },
  rear: { u0: 0.63, u1: 1.0, v0: 0.43, v1: 0.715, y0: 0.28, y1: 1.44, hw: 1.28 },
  cab: { u0: 0.0, u1: 0.5, v0: 0.72, v1: 1.0, y0: 0.95, y1: 2.95, hw: 1.25 },
  door: { u0: 0.51, u1: 1.0, v0: 0.72, v1: 1.0, y0: 0.37, y1: 2.43 },
  DEPTH: 0.9, CAB_DEPTH: 1.1, SEAM: 1.37,
};

/**
 * Plate / decal atlas (material.js createPlateTexture, 1024²): PLATE_UV.rows rows of plates, row k at
 * v = k × rowH (row 0 = the rects below; the material adds rowH × the car's plate variant), the tl decal on top,
 * plain white in the top-right corner. Rects are [u0, v0, u1, v1] with the plates' real aspect ratios.
 */
export const PLATE_UV = {
  rows: 8, rowH: 0.1,
  rear: [0.004, 0.004, 0.454, 0.0956],     // 500 × 110 mm
  front: [0.47, 0.0125, 0.75, 0.0875],     // 300 × 80
  tall: [0.775, 0.0, 0.965, 0.1],          // 300 × 160
  decal: [0.0, 0.8, 0.32, 1.0],            // "tl" patch (buses)
  white: [0.98, 0.98],
};

/**
 * Paint colours (linear-ish sRGB 0..1) + metallic flag. Index = colour id in parked.json.
 * Lausanne street mix: mostly grey, black, white and silver; some dark blue; a few red, dark green, beige.
 */
export const COLOURS = [
  { name: 'white', rgb: [0.78, 0.79, 0.79], metal: 0 },
  { name: 'pearl', rgb: [0.74, 0.74, 0.71], metal: 1 },
  { name: 'silver', rgb: [0.62, 0.64, 0.66], metal: 1 },
  { name: 'grey', rgb: [0.36, 0.37, 0.38], metal: 1 },
  { name: 'anthracite', rgb: [0.15, 0.155, 0.165], metal: 1 },
  { name: 'black', rgb: [0.034, 0.035, 0.039], metal: 1 },
  { name: 'darkblue', rgb: [0.04, 0.07, 0.16], metal: 1 },
  { name: 'red', rgb: [0.45, 0.035, 0.03], metal: 0 },
  { name: 'darkgreen', rgb: [0.07, 0.12, 0.09], metal: 1 },
  { name: 'beige', rgb: [0.52, 0.47, 0.38], metal: 1 },
];
// ≈ 30 % greys, 24 % white / pearl, 15 % black, 12 % silver, 9 % blue, 5 % red, 3 % green, 2 % beige
// (black reads as a car, not a hole, now that the paint reflects the street: material.js streetReflection)
export const COLOUR_WEIGHTS = [0.19, 0.05, 0.12, 0.17, 0.13, 0.15, 0.09, 0.05, 0.03, 0.02];
// moving traffic, by type id (buses are spawned separately)
export const TYPE_WEIGHTS = [0.17, 0.07, 0.12, 0.15, 0.06, 0, 0, 0, 0.07, 0.14, 0.11, 0.04, 0.03, 0.04];
/** bodies that may stand in a parking place measured for a type (none longer or wider), with their weights */
export const PARKED_BODIES = [[[0, 0.38], [9, 0.32], [8, 0.14], [10, 0.16]], [[1, 0.6], [13, 0.4]], [[2, 0.8], [13, 0.2]], [[3, 0.62], [10, 0.38]], [[4, 1]]];
PARKED_BODIES[8] = [[8, 1]]; PARKED_BODIES[9] = [[9, 0.7], [8, 0.3]];       // (tight bays: placement.js SMALLER)
/** gives the parked cars their bodies: the same car the same body every time; `slot` keeps the type its place was checked for */
export function dressParked(cars) {
  for (const c of cars) {
    let r = (Math.imul(Math.round(c.x * 10), 73856093) ^ Math.imul(Math.round(c.z * 10), 19349663)) >>> 0;
    r = (Math.imul(r ^ (r >>> 15), 2246822519) >>> 0) / 4294967296;
    c.slot = c.type;
    const B = PARKED_BODIES[c.type] ?? PARKED_BODIES[0];
    c.type = (B.find(([, w]) => (r -= w) <= 0) ?? B[0])[0];
  }
  return cars;
}

/** parked.json → [{ x, z, heading (rad), type, colour }] */
export function parseParked(json) {
  const a = json?.cars || [];
  const out = [];
  for (let i = 0; i + 3 < a.length; i += 4) {
    out.push({ x: a[i] / 10, z: a[i + 1] / 10, heading: (a[i + 2] * Math.PI) / 180, type: a[i + 3] >> 4, colour: a[i + 3] & 15, bay: i / 4 < (json.inBays || 0) });
  }
  return out;
}

export const LINK_FLAGS = { bus: 1, busOnly: 2, destination: 4, cycleRight: 8, cycleLeft: 16, roundabout: 32, contraBus: 64, busLane: 128, busLaneBack: 256 };

/** lines.json → { names, lines: [{ ref, to, display: [..], vehicle, type, trolley, headway, hops: [[link, dir]], stops: [{ hop, s, name }] }] } */
export function parseLines(json) {
  const names = json?.names || [];
  const lines = (json?.lines || []).map((l) => {
    const hops = [];
    for (let i = 0; i + 1 < l.hops.length; i += 2) hops.push([l.hops[i], l.hops[i + 1]]);
    return {
      ref: String(l.ref), from: l.from, to: l.to, display: l.display || [l.to || ''], vehicle: l.vehicle,
      type: BUS_OF_VEHICLE[l.vehicle] ?? BUS, trolley: !!l.trolley, headway: l.headway || 600, len: l.len || 0,
      hops, stops: (l.stops || []).map(([hop, s, n]) => ({ hop, s, name: names[n] ?? '' })),
    };
  });
  return { names, lines };
}

/** network.json → { kinds, junctions: [{x, z}], links: [{ a, b, kind, width, lf, lb, speed (m/s), flags, pts, ys, pkR, pkL, at, bend }] } */
export function parseNetwork(json) {
  const J = json?.junctions || [];
  const junctions = [];
  for (let i = 0; i + 1 < J.length; i += 2) junctions.push({ x: J[i], z: J[i + 1] });
  // the small roundabouts: middle, edge of the dome, middle of the road round it, outer circle (sim.js roundWay)
  for (const [j, x, z, r, ring, out] of json?.rounds || []) junctions[j].round = { x, z, r, ring, out };
  const kinds = json?.kinds || [];
  const links = (json?.links || []).map((l) => ({
    a: l[0], b: l[1], kind: kinds[l[2]] ?? 'residential', width: l[3], lf: l[4], lb: l[5],
    speed: l[6] / 3.6, flags: l[7], pts: l[8], ys: Array.isArray(l[9]) ? l[9] : null,
    // parallel parking strips inside the carriageway (m): right / left of the pts direction
    pkR: l[10]?.[0] ?? 0, pkL: l[10]?.[1] ?? 0,
    // the lanes (w18): m to the right of the line in the direction of travel, the rightmost first: [along pts, against them]
    at: Array.isArray(l[11]) ? l[11] : null,
    // and where they lead aside, off a kerb, an island or a wall (w20, clear_lanes.mjs): per lane [s dm, cm further to the right, s, cm, ...] in the direction of travel, or 0
    bend: Array.isArray(l[12]) ? l[12] : null,
  }));
  return { kinds, junctions, links };
}

/** Car footprint corners (x, z pairs) for a car of type t at (x, z) with heading h. */
export function footprintRing(x, z, h, t, pad = 0) {
  const T = TYPES[t] ?? TYPES[0];
  const dx = Math.sin(h), dz = -Math.cos(h), rx = -dz, rz = dx;
  const hl = T.L / 2 + pad, hw = T.W / 2 + pad;
  return [
    x + dx * hl + rx * hw, z + dz * hl + rz * hw,
    x + dx * hl - rx * hw, z + dz * hl - rz * hw,
    x - dx * hl - rx * hw, z - dz * hl - rz * hw,
    x - dx * hl + rx * hw, z - dz * hl + rz * hw,
  ];
}

/** Distance from segment (ax, az)-(bx, bz) to a car rectangle (centre, heading, half-length, half-width). 0 if they overlap. */
export function segRectDistance(ax, az, bx, bz, cx, cz, h, hl, hw) {
  const dx = Math.sin(h), dz = -Math.cos(h);
  // into the car frame: u along the car, v across
  const toU = (x, z) => (x - cx) * dx + (z - cz) * dz;
  const toV = (x, z) => (x - cx) * -dz + (z - cz) * dx;
  const u0 = toU(ax, az), v0 = toV(ax, az), u1 = toU(bx, bz), v1 = toV(bx, bz);
  // Liang–Barsky clip: does the segment touch the box?
  let t0 = 0, t1 = 1;
  const du = u1 - u0, dv = v1 - v0;
  const clip = (p, q) => {
    if (Math.abs(p) < 1e-12) return q >= 0;
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    return true;
  };
  if (clip(-du, u0 + hl) && clip(du, hl - u0) && clip(-dv, v0 + hw) && clip(dv, hw - v0)) return 0;
  const boxDist = (u, v) => Math.hypot(Math.max(0, Math.abs(u) - hl), Math.max(0, Math.abs(v) - hw));
  let d = Math.min(boxDist(u0, v0), boxDist(u1, v1));
  const l2 = du * du + dv * dv;
  for (const [cu, cv] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw]]) {
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((cu - u0) * du + (cv - v0) * dv) / l2)) : 0;
    d = Math.min(d, Math.hypot(u0 + du * t - cu, v0 + dv * t - cv));
  }
  return d;
}

// ---- dock spawn keep-out (parked cars must leave the start of a ride free)
export const DOCK_AHEAD = 24;      // corridor length ahead of a spawn (brief: >= 20 m)
export const DOCK_HALF = 2.0;      // corridor half width (brief: 3 m wide, + 0.5 m margin each side)
export const DOCK_ROUND = 6.5;     // free radius around the spawn point

/** Points of a polygon in any of the shapes docks.json may use: flat [x,z,...], [[x,z]...], [{x,z}...]. */
function ringOf(v) {
  if (!v) return null;
  if (Array.isArray(v) && v.length && typeof v[0] === 'number') { const r = []; for (let i = 0; i + 1 < v.length; i += 2) r.push([v[i], v[i + 1]]); return r; }
  if (Array.isArray(v) && Array.isArray(v[0]) && typeof v[0][0] === 'number') return v.map((p) => [p[0], p[1]]);
  if (Array.isArray(v) && v[0] && typeof v[0].x === 'number') return v.map((p) => [p.x, p.z]);
  return null;
}

/**
 * Keep-out shapes for a dock: segments [ax, az, bx, bz, clearance] (a car rectangle must stay farther than
 * `clearance` from the segment) and polygons (car centre and corners must stay outside). Uses the dock's
 * published `clear` corridor(s) when present, and always the default corridor + circle around the spawn.
 */
export function dockKeepOut(dock) {
  const segs = [], rings = [];
  const s = dock?.spawn;
  if (s && Number.isFinite(s.x)) {
    const dx = Math.sin(s.heading), dz = -Math.cos(s.heading);
    segs.push([s.x - dx * 2, s.z - dz * 2, s.x + dx * DOCK_AHEAD, s.z + dz * DOCK_AHEAD, DOCK_HALF]);
    segs.push([s.x, s.z, s.x, s.z, DOCK_ROUND]);
  }
  const clear = dock?.clear;
  const list = Array.isArray(clear) && clear.length && (Array.isArray(clear[0]) && typeof clear[0][0] !== 'number' || (clear[0] && (clear[0].ring || clear[0].points || clear[0].poly || clear[0].polygon || Number.isFinite(clear[0].heading)))) ? clear : [clear];
  for (const c of list) {
    if (!c) continue;
    if (Number.isFinite(c.heading) && Number.isFinite(c.x)) {
      const len = c.length ?? c.len ?? DOCK_AHEAD, half = (c.width ?? 3) / 2;
      const dx = Math.sin(c.heading), dz = -Math.cos(c.heading);
      segs.push([c.x, c.z, c.x + dx * len, c.z + dz * len, half + 0.3]);
      continue;
    }
    const r = ringOf(c.ring || c.points || c.poly || c.polygon || c);
    if (r && r.length >= 3) rings.push(r);
    else if (r && r.length === 2) segs.push([r[0][0], r[0][1], r[1][0], r[1][1], (c.width ?? 3) / 2 + 0.3]);
  }
  return { segs, rings };
}

function inRing(x, z, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > z) !== (r[j][1] > z) && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) inside = !inside;
  }
  return inside;
}

/** true if a parked car (x, z, heading, type) intrudes on a dock keep-out */
export function carInKeepOut(c, keep) {
  const T = TYPES[c.type] ?? TYPES[0];
  for (const s of keep.segs) if (segRectDistance(s[0], s[1], s[2], s[3], c.x, c.z, c.heading, T.L / 2, T.W / 2) < s[4]) return true;
  if (keep.rings.length) {
    const f = footprintRing(c.x, c.z, c.heading, c.type, 0.3);
    const pts = [[c.x, c.z], [f[0], f[1]], [f[2], f[3]], [f[4], f[5]], [f[6], f[7]]];
    for (const r of keep.rings) {
      if (pts.some(([x, z]) => inRing(x, z, r))) return true;
      // ring edges crossing the car
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        if (segRectDistance(a[0], a[1], b[0], b[1], c.x, c.z, c.heading, T.L / 2, T.W / 2) < 0.3) return true;
      }
    }
  }
  return false;
}
