// Boats data build. Owner: boats agent.
//   node pipeline/boats/osm.mjs                  → data-raw/boats/osm_harbour.json (OSM piers, breakwaters)
//   .venv/bin/python pipeline/boats/detect.py    → data-raw/boats/detected.json (boats seen in SWISSIMAGE)
//   node pipeline/boats/build.mjs                → public/data/boats/boats.json
//
// Moored boats:
//   - Port d'Ouchy, CGN basin, Vieux-Port, Bellerive: every boat detected in the 0.25 m orthophoto
//     (position, heading, length, beam, cover colour), see detect.py.
//   - Port de Vidy (outside the orthophoto): rows along the OSM pontoons A–F, both sides, 3.4 m pitch.
// Steamer: the Belle Époque paddle steamer at the Ouchy landing stage, measured on the orthophoto.
// Lake: a few boats sailing slow loops offshore (checked against the water mask by test/boats.test.js).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { encodeMoored, MOORED_FIELDS, BITS, HULLS, COVERS, FINISH, FOOT, footprint } from '../../src/world/boats/format.js';

const ROOT = new URL('../../', import.meta.url).pathname;
const det = JSON.parse(readFileSync(`${ROOT}data-raw/boats/detected.json`)).boats;
const osm = JSON.parse(readFileSync(`${ROOT}data-raw/boats/osm_harbour.json`));

// deterministic hash → [0, 1)
function rnd(...k) {
  let h = 2166136261;
  for (const v of k) { h ^= Math.round(v * 100) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); }
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const pick = (r, weights) => { let s = 0; const t = weights.reduce((a, b) => a + b, 0) * r; for (let i = 0; i < weights.length; i++) { s += weights[i]; if (t < s) return i; } return weights.length - 1; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// hull colour weights (index into HULLS): white gelcoat dominates, a few dark/cream/colour hulls
// mostly white / off-white, then navy, wood, greys, a few colours
const HULL_W = [40, 16, 12, 7, 4, 2, 2, 2, 2, 4, 5, 4];
function makeBoat({ x, z, heading, len, beam, motor, blueCover, area, sailing = false }) {
  const r1 = rnd(x, z, 1), r2 = rnd(x, z, 2), r3 = rnd(x, z, 3), r4 = rnd(x, z, 4);
  let hull = pick(r1, HULL_W);
  if (motor && hull > 2 && hull !== 9 && r2 < 0.5) hull = 0;
  let cover;
  if (blueCover) cover = r3 < 0.55 ? 0 : r3 < 0.85 ? 1 : 2;            // navy / royal / steel blue
  else cover = pick(r3, [16, 9, 6, 12, 9, 6, 4, 5, 6, 4, 3]);
  const r5 = rnd(x, z, 5), r6 = rnd(x, z, 6);
  const mast = 0.86 + 0.28 * r5;
  let finish = hull === 9 ? FINISH.WOOD_HULL | FINISH.TEAK_DECK : 0;
  if (r6 < 0.07) finish |= FINISH.TEAK_DECK;      // (aerial photo of 2023: about one deck in fifteen is wood, all others are white)
  let bits = BITS.HULL | BITS.FENDERS | BITS.LINES;
  if (motor) {
    bits |= BITS.MOTOR;
    if (r4 < 0.45) bits |= BITS.MOTOR_COVER;
  } else {
    bits |= BITS.SAIL | BITS.COCKPIT | BITS.MAIN_COVER;
    if (r4 < 0.4) bits |= BITS.SPRAYHOOD;
  }
  if (sailing) bits = (bits & ~(BITS.MAIN_COVER | BITS.FENDERS | BITS.LINES)) | (motor ? 0 : BITS.SAILS_UP);
  if (area === 'buoy') bits = (bits & ~(BITS.FENDERS | BITS.LINES)) | BITS.BUOY;
  return { x, z, h: wrap(heading), len, beam, type: motor ? 1 : 0, hull, cover, bits, mast, finish, gap: 0 };
}

const moored = [];
// ------------------------------------------------------------------ detected (orthophoto)
for (const b of det) {
  const inRow = !!b.row;
  const len = clamp(b.len * 1.08 + 0.3, 5.2, 12.5);
  const blue = b.blue > 0.18;
  const r = rnd(b.x, b.z, 7);
  const motor = !blue && (inRow ? r < (len < 6.5 ? 0.42 : 0.24) : r < 0.7);
  const ratio = motor ? 0.36 : 0.33;
  const beam = clamp(Math.min(b.beam * 0.95, len * ratio + 0.15), len * 0.29, len * 0.38);
  // rows: bow toward the pontoon / walkway (the orthophoto bow/stern cue is ambiguous at 0.25 m)
  let heading = b.heading;
  if (inRow && b.pier) {
    const dx = b.pier[0] - b.x, dz = b.pier[1] - b.z;
    const toPier = Math.atan2(dx, -dz);
    const d0 = Math.abs(wrap(heading - toPier)), d1 = Math.abs(wrap(heading + Math.PI - toPier));
    if (d1 < d0) heading += Math.PI;
  }
  let x = b.x, z = b.z, gap = 0;
  if (inRow && b.pier) {
    // keep the bow (+ pulpit / forestay overhang) clear of the pontoon edge or the quay face
    const hx = Math.sin(heading), hz = -Math.cos(heading);
    const pontoon = b.row.startsWith('pier-');
    const face = pontoon ? 1.2 : 0.0;                    // pontoon half-width; quay rows are traced on the face
    const clear = pontoon ? 0.55 : 1.5;                  // quay: forestay / pulpit stay well off the wall
    const fore = len * FOOT.fore;                        // the raked bow reaches past len / 2 (kit.js)
    const along = (b.pier[0] - x) * hx + (b.pier[1] - z) * hz; // pier line ahead of the centre (m)
    const need = fore + face + clear;
    if (along < need) { x -= hx * (need - along); z -= hz * (need - along); }
    gap = Math.max(clear, Math.max(along, need) - fore - face);
  }
  const boat = makeBoat({ x: +x.toFixed(2), z: +z.toFixed(2), heading, len, beam, motor, blueCover: blue, area: inRow ? 'row' : 'buoy' });
  boat.gap = inRow ? gap : 0;
  boat.row = b.row;
  moored.push(boat);
}

// ------------------------------------------------------------------ the two boat hires at the Vieux-Port (w19)
// measured on the 10 cm photo (pipeline/shore/traced.json): small open motorboats at buoys and jetties. They replace what the
// detection made of them and of the pedal boats on the beach. Their jetties belong to the shore layer.
const shore = JSON.parse(readFileSync(`${ROOT}pipeline/shore/traced.json`));
const SHORE_PIERS = new Set([...shore.decks.map((d) => d.osm).filter(Boolean), 338813504]); // 338813504: a concrete ramp, no pier
for (let i = moored.length - 1; i >= 0; i--) if (shore.boxes.some(([x0, z0, x1, z1]) => moored[i].x > x0 && moored[i].x < x1 && moored[i].z > z0 && moored[i].z < z1)) moored.splice(i, 1);
for (const [x, z, h, l] of shore.boats) {
  const len = Math.max(5, l);       // the shortest hull of the kit (eight of them are 4.6 m)
  const b = makeBoat({ x, z, heading: (h * Math.PI) / 180, len, beam: len * 0.36, motor: true, blueCover: false, area: z > 893 ? 'row' : 'buoy' });
  b.gap = 0;
  moored.push(b);
}

// ------------------------------------------------------------------ Port de Vidy (OSM pontoons A–F)
const VIDY = ['A', 'B', 'C', 'D', 'E', 'F'];
let vidy = 0;
for (const p of osm.piers) {
  if (!VIDY.includes(p.ref)) continue;
  const pts = p.pts;
  // walk the pontoon from the shore end (north, small z) to the lake end
  const ordered = pts[0][1] < pts[pts.length - 1][1] ? pts : [...pts].reverse();
  let acc = 0;
  for (let i = 0; i + 1 < ordered.length; i++) {
    const [ax, az] = ordered[i], [bx, bz] = ordered[i + 1];
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 8) { acc += L; continue; }
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    // each side: berths packed on the boats' rendered beam (fenders included) + 0.35 m, ≥ 3.4 m pitch
    for (const side of [-1, 1]) {
      const nx = -tz * side, nz = tx * side;
      let prev = null; // { s, half } of the last boat on this side
      for (let s = 4; s < L - 2;) {
        const along = acc + s;
        if (along < 8 || rnd(ax + s, az, side, 11) < 0.12) { s += 3.4; continue; } // empty berth
        const len = clamp(6 + rnd(ax + s, side, 12) * 3.5 + along * 0.012, 6, 12);
        const d = 1.3 + len * FOOT.fore + 0.6; // pontoon half-width + gap ahead of the raked bow
        const motor = rnd(ax + tx * s + nx * d, az + tz * s + nz * d, 13) < 0.22;
        const beam = len * (motor ? 0.36 : 0.33), half = (beam / 2) * FOOT.side;
        if (prev && s < prev.s + prev.half + half + 0.35) s = prev.s + prev.half + half + 0.35;
        if (s >= L - 2) break;
        const x = ax + tx * s + nx * d, z = az + tz * s + nz * d;
        const heading = Math.atan2(-nx, nz); // bow toward the pontoon
        const blue = !motor && rnd(x, z, 14) < 0.35;
        const vb = makeBoat({ x: +x.toFixed(2), z: +z.toFixed(2), heading, len, beam, motor, blueCover: blue, area: 'row' });
        vb.gap = 0.6;
        moored.push(vb);
        vidy++;
        prev = { s, half };
        s += 3.4;
      }
    }
    acc += L;
  }
}

// ------------------------------------------------------------------ pontoons
// OSM pier lines (not the CGN landing-stage areas) whose middle lies on the water mask, or beyond it (Vidy)
const wm = JSON.parse(readFileSync(`${ROOT}public/data/water/meta.json`));
const wd = gunzipSync(readFileSync(`${ROOT}public/data/water/${wm.file}`));
export const sdAt = (x, z) => {
  const c = Math.round((x - wm.x0) / wm.res), r = Math.round((z - wm.z0) / wm.res);
  if (c < 0 || r < 0 || c >= wm.cols || r >= wm.rows) return null;
  return (wd[r * wm.cols + c] - wm.encoding.offset) / wm.encoding.scale;
};
const pontoons = [];
for (const p of osm.piers) {
  if (p.area || p.pts.length < 2 || SHORE_PIERS.has(p.id)) continue;
  const n = p.pts.length;
  let water = 0, tot = 0;
  for (let i = 0; i + 1 < n; i++) for (let k = 1; k < 8; k += 2) {
    const x = p.pts[i][0] + (p.pts[i + 1][0] - p.pts[i][0]) * k / 8, z = p.pts[i][1] + (p.pts[i + 1][1] - p.pts[i][1]) * k / 8;
    const d = sdAt(x, z); tot++;
    if (d === null || d > 0.5) water++;
  }
  if (water / tot >= 0.6) pontoons.push(p.pts.map(([x, z]) => [+x.toFixed(2), +z.toFixed(2)]));
  else console.log('skip pier (on land)', p.id);
}

// ------------------------------------------------------------------ breakwater (riprap + harbour light)
// The rubble-mound breakwater west of the Jetée d'Osches isn't mapped as man_made=breakwater; in the DTM it's
// the only island in this box. Boulders cover the island (dilated 3 m to the submerged toe) on a jittered
// 1.35 m grid; y is re-sampled from the live heightfield at runtime (stored y = fallback). The light stands
// on the end facing the harbour entrance (nearest the Jetée tip).
function buildBreakwater() {
  const tm = JSON.parse(readFileSync(`${ROOT}public/data/terrain/meta.json`));
  const hb = readFileSync(`${ROOT}public/data/terrain/height.bin`);
  const H = (i, j) => tm.offset + hb.readUInt16LE((j * tm.cols + i) * 2) * tm.scale;
  const hAt = (x, z) => {
    const gx = (x - tm.x0) / tm.res, gz = (z - tm.z0) / tm.res, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j;
    return (H(i, j) * (1 - fx) + H(i + 1, j) * fx) * (1 - fz) + (H(i, j + 1) * (1 - fx) + H(i + 1, j + 1) * fx) * fz;
  };
  const lakeL = tm.lakeLevel;
  const BOX = { x0: -800, x1: -660, z0: 940, z1: 1070 };
  const i0 = Math.round((BOX.x0 - tm.x0) / tm.res), i1 = Math.round((BOX.x1 - tm.x0) / tm.res);
  const j0 = Math.round((BOX.z0 - tm.z0) / tm.res), j1 = Math.round((BOX.z1 - tm.z0) / tm.res);
  const land = new Set();
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (H(i, j) > lakeL) land.add(j * tm.cols + i);
  // components that don't touch the box edge (the mainland / jetty does)
  const seen = new Set(); let best = null;
  for (const k of land) {
    if (seen.has(k)) continue;
    const comp = [], st = [k]; seen.add(k); let edge = false;
    while (st.length) {
      const c = st.pop(); comp.push(c);
      const i = c % tm.cols, j = (c - i) / tm.cols;
      if (i === i0 || i === i1 || j === j0 || j === j1) edge = true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = (j + dj) * tm.cols + i + di;
        if (land.has(n) && !seen.has(n)) { seen.add(n); st.push(n); }
      }
    }
    if (!edge && (!best || comp.length > best.length)) best = comp;
  }
  if (!best || best.length < 40) { console.log('breakwater: island not found'); return null; }
  const cells = best.map((c) => [tm.x0 + (c % tm.cols) * tm.res, tm.z0 + Math.floor(c / tm.cols) * tm.res]);
  const near = (x, z, d) => cells.some(([cx, cz]) => Math.abs(cx - x) <= d && Math.abs(cz - z) <= d && Math.hypot(cx - x, cz - z) <= d);
  const xs = cells.map((c) => c[0]), zs = cells.map((c) => c[1]);
  const rocks = [];
  const SP = 1.35;
  for (let z = Math.min(...zs) - 4; z <= Math.max(...zs) + 4; z += SP) {
    for (let x = Math.min(...xs) - 4; x <= Math.max(...xs) + 4; x += SP) {
      const jx = x + (rnd(x, z, 31) - 0.5) * SP * 0.8, jz = z + (rnd(x, z, 32) - 0.5) * SP * 0.8;
      if (!near(jx, jz, 3.2)) continue;
      const y = hAt(jx, jz);
      if (y < lakeL - 1.6) continue;
      const r = 0.62 + 0.42 * rnd(x, z, 33);
      rocks.push([+jx.toFixed(2), +jz.toFixed(2), +(y - lakeL).toFixed(2), +r.toFixed(2), +(rnd(x, z, 34) * 6.283).toFixed(2), Math.floor(rnd(x, z, 35) * 997)]);
    }
  }
  // light: island end nearest the Jetée d'Osches tip (harbour entrance)
  const tip = [-646, 990];
  let end = cells[0];
  for (const c of cells) if (Math.hypot(c[0] - tip[0], c[1] - tip[1]) < Math.hypot(end[0] - tip[0], end[1] - tip[1])) end = c;
  const crest = Math.max(...cells.filter((c) => Math.hypot(c[0] - end[0], c[1] - end[1]) < 6).map(([x, z]) => hAt(x, z))) - lakeL;
  console.log(`breakwater: island ${cells.length} cells, ${rocks.length} boulders, light at (${end}) crest ${crest.toFixed(2)} m`);
  return { rocks, light: [end[0], end[1], +crest.toFixed(2)] };
}
const breakwater = buildBreakwater();

// ------------------------------------------------------------------ steamer (orthophoto, 0.125 m crop)
// bow tip (-541.9, 996.3), stern (-558.1, 1056.9): 62.7 m on deck, starboard side along the landing stage
const bow = [-541.9, 996.3], stern = [-558.1, 1056.9];
const steamer = {
  name: 'Savoie',
  x: +((bow[0] + stern[0]) / 2).toFixed(2), z: +((bow[1] + stern[1]) / 2).toFixed(2),
  heading: +Math.atan2(bow[0] - stern[0], -(bow[1] - stern[1])).toFixed(4),
  length: 64, beam: 8.2, paddleBeam: 13.8,
};

// ------------------------------------------------------------------ lake (slow loops offshore)
// ellipse: centre, radii, rotation (rad), speed (m/s along the path), start phase, length
const lake = [
  { type: 0, len: 9.5, cx: -720, cz: 1270, rx: 230, rz: 85, rot: 0.25, speed: 2.4, phase: 0.6, hull: 0, cover: 0 },
  { type: 0, len: 11.5, cx: -330, cz: 1420, rx: 300, rz: 110, rot: -0.15, speed: 2.9, phase: 3.4, hull: 1, cover: 0 },
  { type: 0, len: 8, cx: -1050, cz: 1460, rx: 200, rz: 90, rot: 0.4, speed: 2.1, phase: 1.9, hull: 0, cover: 0 },
  { type: 0, len: 10, cx: 150, cz: 1380, rx: 260, rz: 100, rot: 0.1, speed: 2.6, phase: 5.0, hull: 3, cover: 0 },
  { type: 1, len: 8.5, cx: -470, cz: 1320, rx: 360, rz: 150, rot: 0.05, speed: 7.5, phase: 2.2, hull: 0, cover: 0 },
];

// the steamer's own superstructure / the landing stage can read as small boats in the orthophoto
{
  const hx = Math.sin(steamer.heading), hz = -Math.cos(steamer.heading);
  for (let i = moored.length - 1; i >= 0; i--) {
    const dx = moored[i].x - steamer.x, dz = moored[i].z - steamer.z;
    const along = dx * hx + dz * hz, across = -dx * hz + dz * hx;
    if (Math.abs(along) < steamer.length / 2 + 6 && Math.abs(across) < steamer.paddleBeam / 2 + 8) moored.splice(i, 1);
  }
}

// ------------------------------------------------------------------ no two hulls touch
// oriented-rectangle overlap (separating axes) with a 0.3 m margin: narrow the beam toward
// 0.29 × length, then drop the smaller boat
// on the rendered footprint (bow rake, swim platform, fenders; format.js footprint), not on len × beam
function corners(b, m = 0.15) {
  const hx = Math.sin(b.h), hz = -Math.cos(b.h), f = footprint(b), B = f.half + m;
  return [[f.fore + m, 1], [f.fore + m, -1], [-(f.aft + m), -1], [-(f.aft + m), 1]].map(([L, t]) => [b.x + hx * L - hz * B * t, b.z + hz * L + hx * B * t]);
}
export function overlaps(a, b) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.len + b.len) * 0.6 + 1.5) return false;
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % 4];
    const nx = -(z1 - z0), nz = x1 - x0;
    const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
// smallest separating push (SAT): axis (unit, from a to b) and depth, or null when apart
function penetration(a, b) {
  const A = corners(a), B = corners(b);
  let best = null;
  for (const P of [A, B]) for (let i = 0; i < 2; i++) {
    const [x0, z0] = P[i], [x1, z1] = P[i + 1];
    let nx = -(z1 - z0), nz = x1 - x0; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
    const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
    const d = Math.min(Math.max(...pa) - Math.min(...pb), Math.max(...pb) - Math.min(...pa));
    if (d <= 0) return null;
    if (!best || d < best.d) { const sgn = (b.x - a.x) * nx + (b.z - a.z) * nz >= 0 ? 1 : -1; best = { d, nx: nx * sgn, nz: nz * sgn }; }
  }
  return best;
}
// first nudge neighbours apart sideways (berth rows: the detected centres are ~0.5 m off), ≤ 0.9 m per boat
let nudged = 0;
for (const b of moored) b.moved = 0;
for (let pass = 0; pass < 30; pass++) {
  let hits = 0;
  for (let i = 0; i < moored.length; i++) for (let j = i + 1; j < moored.length; j++) {
    const a = moored[i], b = moored[j];
    const p = penetration(a, b);
    if (!p || p.d > 0.9) continue;
    const lat = (o) => Math.abs(p.nx * Math.sin(o.h) - p.nz * Math.cos(o.h)) < 0.6; // push across the hulls only
    if (!lat(a) || !lat(b)) continue;
    const s = p.d / 2 + 0.01;
    if (a.moved + s > 0.9 || b.moved + s > 0.9) continue;
    a.x -= p.nx * s; a.z -= p.nz * s; b.x += p.nx * s; b.z += p.nz * s; a.moved += s; b.moved += s;
    hits++; nudged++;
  }
  if (!hits) break;
}
for (const b of moored) { delete b.moved; b.x = +b.x.toFixed(2); b.z = +b.z.toFixed(2); }
let dropped = 0, narrowed = 0;
for (let pass = 0; pass < 40; pass++) {
  let hits = 0;
  for (let i = 0; i < moored.length; i++) for (let j = i + 1; j < moored.length; j++) {
    const a = moored[i], b = moored[j];
    if (!a || !b || !overlaps(a, b)) continue;
    hits++;
    const big = a.beam / a.len >= b.beam / b.len ? a : b;
    if (big.beam > big.len * 0.3 + 0.01) { big.beam = Math.max(big.len * 0.29, big.beam - 0.25); narrowed++; continue; }
    const small = a.len < b.len ? a : b;
    if (small.len > 6.2) { small.len -= 0.4; small.beam = Math.min(small.beam, small.len * 0.36); continue; }
    moored[moored.indexOf(small)] = null; dropped++;
  }
  for (let i = moored.length - 1; i >= 0; i--) if (!moored[i]) moored.splice(i, 1);
  if (!hits) break;
}
let left = 0;
for (let i = 0; i < moored.length; i++) for (let j = i + 1; j < moored.length; j++) if (overlaps(moored[i], moored[j])) left++;
console.log(`overlaps: nudged ${nudged}, narrowed ${narrowed}, dropped ${dropped}, left ${left}`);

const out = {
  version: 1,
  source: 'Moored boats detected in SWISSIMAGE (© swisstopo); Port de Vidy pontoons © OpenStreetMap contributors (ODbL)',
  hulls: HULLS, covers: COVERS,
  moored: { fields: MOORED_FIELDS, count: moored.length, data: encodeMoored(moored) },
  steamer, lake, pontoons, breakwater,
};
mkdirSync(`${ROOT}public/data/boats`, { recursive: true });
const json = JSON.stringify(out);
writeFileSync(`${ROOT}public/data/boats/boats.json`, json);
const motors = moored.filter((b) => b.type === 1).length;
console.log(`pontoons ${pontoons.length}, moored ${moored.length} (vidy ${vidy}, motor ${motors}), lake ${lake.length}, ${(json.length / 1024).toFixed(1)} KB`);
