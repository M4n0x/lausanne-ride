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
import { encodeMoored, MOORED_FIELDS, BITS, HULLS, COVERS, FINISH } from '../../src/world/boats/format.js';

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
  if (r6 < (motor ? 0.35 : 0.22)) finish |= FINISH.TEAK_DECK;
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
    const clear = pontoon ? 0.55 : 1.0;
    const along = (b.pier[0] - x) * hx + (b.pier[1] - z) * hz; // pier line ahead of the centre (m)
    const need = len / 2 + face + clear;
    if (along < need) { x -= hx * (need - along); z -= hz * (need - along); }
    gap = Math.max(clear, along - len / 2 - face);
  }
  const boat = makeBoat({ x: +x.toFixed(2), z: +z.toFixed(2), heading, len, beam, motor, blueCover: blue, area: inRow ? 'row' : 'buoy' });
  boat.gap = inRow ? gap : 0;
  boat.row = b.row;
  moored.push(boat);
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
    for (let s = 4; s < L - 2; s += 3.4) {
      const along = acc + s;
      if (along < 8) continue;
      for (const side of [-1, 1]) {
        if (rnd(ax + s, az, side, 11) < 0.12) continue; // empty berth
        const nx = -tz * side, nz = tx * side;
        const len = clamp(6 + rnd(ax + s, side, 12) * 3.5 + along * 0.012, 6, 12);
        const px = ax + tx * s, pz = az + tz * s;
        const d = 1.3 + len / 2 + 0.6; // pontoon half-width + gap
        const x = px + nx * d, z = pz + nz * d;
        const heading = Math.atan2(-nx, nz); // bow toward the pontoon
        const motor = rnd(x, z, 13) < 0.22;
        const blue = !motor && rnd(x, z, 14) < 0.35;
        const vb = makeBoat({ x: +x.toFixed(2), z: +z.toFixed(2), heading, len, beam: len * (motor ? 0.36 : 0.33), motor, blueCover: blue, area: 'row' });
        vb.gap = 0.6;
        moored.push(vb);
        vidy++;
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
  if (p.area || p.pts.length < 2) continue;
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

// ------------------------------------------------------------------ steamer (orthophoto, 0.125 m crop)
// bow tip (-541.9, 996.3), stern (-558.1, 1056.9): 62.7 m on deck, starboard side along the landing stage
const bow = [-541.9, 996.3], stern = [-558.1, 1056.9];
const steamer = {
  name: 'Savoie',
  x: +((bow[0] + stern[0]) / 2).toFixed(2), z: +((bow[1] + stern[1]) / 2).toFixed(2),
  heading: +Math.atan2(bow[0] - stern[0], -(bow[1] - stern[1])).toFixed(4),
  length: 64, beam: 8.2, paddleBeam: 15.2,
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
function corners(b, m = 0.15) {
  const hx = Math.sin(b.h), hz = -Math.cos(b.h), L = b.len / 2 + m, B = b.beam / 2 + m;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([s, t]) => [b.x + hx * L * s - hz * B * t, b.z + hz * L * s + hx * B * t]);
}
export function overlaps(a, b) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > (a.len + b.len) / 2 + 1) return false;
  const A = corners(a), B = corners(b);
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x0, z0] = P[i], [x1, z1] = P[(i + 1) % 4];
    const nx = -(z1 - z0), nz = x1 - x0;
    const pa = A.map(([x, z]) => x * nx + z * nz), pb = B.map(([x, z]) => x * nx + z * nz);
    if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false;
  }
  return true;
}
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
console.log(`overlaps: narrowed ${narrowed}, dropped ${dropped}, left ${left}`);

const out = {
  version: 1,
  source: 'Moored boats detected in SWISSIMAGE (© swisstopo); Port de Vidy pontoons © OpenStreetMap contributors (ODbL)',
  hulls: HULLS, covers: COVERS,
  moored: { fields: MOORED_FIELDS, count: moored.length, data: encodeMoored(moored) },
  steamer, lake, pontoons,
};
mkdirSync(`${ROOT}public/data/boats`, { recursive: true });
const json = JSON.stringify(out);
writeFileSync(`${ROOT}public/data/boats/boats.json`, json);
const motors = moored.filter((b) => b.type === 1).length;
console.log(`pontoons ${pontoons.length}, moored ${moored.length} (vidy ${vidy}, motor ${motors}), lake ${lake.length}, ${(json.length / 1024).toFixed(1)} KB`);
