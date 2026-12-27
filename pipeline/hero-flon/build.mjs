// hero-flon pipeline: footprints + LOD2 heights of the Flon hero buildings → public/data/hero-flon/flon.json
//   node pipeline/hero-flon/build.mjs
// The runtime (src/world/hero-flon/) builds the models from these rings; styles and façade designs are in
// src/world/hero-flon/models.js (from the reference photos, reports/hero-flon/README.md).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { lod2ById } from './lod2.mjs';
import { parseFootprints } from '../../src/world/buildings/colliders.js';

/** footprint id → style (identified from OSM names/addresses and the reference photos).
 *  top: level of the flat roof in the laser points of 2025 (m; one number for each ring), for the pitched ones eave and rise. The height over the
 *  foot of the LOD2 body is no measure: that foot lies 2 – 3 m under the street, and all of these stood that much too high until w19. */
const BUILDINGS = [
  { id: 780, style: 'mad', name: 'MAD (Rue de Genève 23), former Entrepôt', eave: 492.95, rise: 0.45 },
  { id: 792, style: 'entrepot', name: 'Les Jumeaux west (Rue de Genève 21), Port-Franc warehouse', eave: 491.2, rise: 0.4 },
  { id: 797, style: 'entrepot', name: 'Les Jumeaux east (Rue de Genève 19)', eave: 491.2, rise: 0.4 },
  // 770: its four corners (2 m of its north-east corner are cut out of the footprint where the ground of the lane runs in); foot: as surveyed,
  // the walls have been let down to the lane at the back since (472.16), which is no part of the front's height
  { id: 770, style: 'pathe', name: 'Pathé Flon (Rue du Port-Franc 16)', ring: [[-584.22, -861.42], [-537.49, -844.2], [-523.97, -880.92], [-570.99, -897.33]], foot: 476.04, top: [494.27] },
  { id: 834, style: 'lace', name: 'Flon Pépinières (lace screen), east block', top: [490.83] },
  // 824: the footprint ring has a stair-stepped east edge with a spike and a 31 m² sliver; use its 4 real corners,
  // cut where the roof steps down (30 m from the west end: 489.5 there, 490.75 to the east)
  { id: 824, style: 'lace', name: 'Flon Pépinières (lace screen), west block', split: [[[-575.82, -791.43], [-571.9, -817.48], [-584.96, -822.25], [-593.96, -798.23]], [[-593.96, -798.23], [-584.96, -822.25], [-613.21, -832.56], [-622.05, -808.77]]], top: [490.75, 489.5] },
  { id: 841, style: 'cushion', name: 'Esplanade east (Rue du Port-Franc 11): membrane cushions on a steel lattice', top: [494.1] },
  { id: 802, style: 'greenglass', name: 'Rue du Port-Franc 17 (pale green enamelled glass, "Quartier du Flon")', top: [494.2] },
];

const root = new URL('../../public/data/', import.meta.url);
const gunzip = (b) => (b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b);

/** Douglas–Peucker on a closed ring [[x,z],...] */
function simplify(ring, tol) {
  const dp = (pts) => {
    if (pts.length < 3) return pts;
    const a = pts[0], b = pts[pts.length - 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
    let best = -1, k = -1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((pts[i][0] - a[0]) * (b[1] - a[1]) - (pts[i][1] - a[1]) * (b[0] - a[0])) / L;
      if (d > best) { best = d; k = i; }
    }
    if (best <= tol) return [a, b];
    return [...dp(pts.slice(0, k + 1)).slice(0, -1), ...dp(pts.slice(k))];
  };
  // split at the two mutually farthest points
  let i0 = 0, i1 = 0, far = -1;
  for (let i = 0; i < ring.length; i++) { const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]); if (d > far) { far = d; i1 = i; } }
  const A = dp(ring.slice(i0, i1 + 1)), B = dp([...ring.slice(i1), ring[0]]);
  const out = [...A.slice(0, -1), ...B.slice(0, -1)];
  // drop edges < 0.6 m
  return out.filter((p, i) => { const q = out[(i + 1) % out.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.6; });
}

const buf = gunzip(fs.readFileSync(new URL('buildings/footprints.bin.gz', root)));
const rings = parseFootprints(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const lod = await lod2ById(BUILDINGS.map((b) => b.id));

const out = { version: 1, generated: 'pipeline/hero-flon/build.mjs', buildings: [] };
for (const b of BUILDINGS) {
  const tris = lod.get(b.id) || [];
  const ys = tris.flatMap((t) => t.v.map((p) => p[1]));
  const height = ys.length ? Math.max(...ys) - (b.foot ?? Math.min(...ys)) : null;
  const parts = b.split ?? (b.ring ? [b.ring] : rings.filter((r) => r.id === b.id).map((r) => {
    const pts = [];
    for (let i = 0; i < r.ring.length; i += 2) pts.push([r.ring[i], r.ring[i + 1]]);
    return simplify(pts, 0.7).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]);
  }).filter((p) => p.length >= 3));
  // area-largest first
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const c = p[(i + 1) % p.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0) / 2);
  if (!b.split) parts.sort((p, q) => area(q) - area(p));
  out.buildings.push({ id: b.id, style: b.style, name: b.name, height: +height.toFixed(2), top: b.top, eave: b.eave, rise: b.rise, rings: parts.filter((p) => area(p) > 20) });
}
// the glass roof over the lane between the twins, as the laser has it
out.twinRoof = { eave: 485.7, ridge: 485.95 };
// ---------------------------------------------------------------- Tour Bel-Air / Bel-Air Métropole (block 742)
// Alphonse Laverrière, 1931: the tower (15 storeys above Place Bel-Air, 19 above Rue de Genève), the stepped office
// wings on Rue de Genève and Rue des Terreaux, the Salle Métropole between them. The east part of the merged
// swissBUILDINGS3D block 742 (partial hiding, ARCHITECTURE §5.6). Massing in a frame aligned with the block:
// origin o = the footprint's south-east corner, s along the Rue de Genève façade (east > 0, unit vector e),
// t towards Rue des Terreaux (north). Levels and edges as in the laser points of 2025: wings 514.5 with attic floors set back on the street
// sides (517.5), tower 13 × 15.5 m to the terrace at 543.9 (the belvedere is its top storey), penthouse 546.5 and a stair bay on its west side,
// a shoulder of the wings round its foot (517.85), Métropole hall 498.7 with its fly tower, a canopy over the pavement of Rue de Genève.
const BEL = {
  id: 742, name: 'Tour Bel-Air / Bel-Air Métropole (Laverrière, 1931)',
  frame: { o: [-383.8, -852], e: [0.94284, 0.33318] },
  // render triangles of 742 with the centroid in this (s, t) ring are dropped (the "8" block west of the
  // courtyard and everything west of s = −81.6 stay generic)
  hide: [[2.6, -2.6], [2.6, 40.5], [-81.6, 52.4], [-81.6, 32.65], [-69.6, 32.65], [-69.6, 12.9], [-81.6, 12.9], [-81.6, -0.15],
    [-81.2, -0.15], [-81.2, -2.6]],   // (in front of the front: past the return wall of the house beside it, which stands 1 m further out)
  floors: { l0: 494.5, fh: 3.2 }, // Place Bel-Air floor line; floor k at l0 + k·fh
  prisms: [
    { k: 'south', st: [[-81.4, 0], [0, 0], [0, 12.85], [-81.4, 12.85]], top: 514.5, cornice: 1, rail: 1, blindWest: 518.6 },
    { k: 'southAttic', st: [[-81.4, 3.5], [0, 3.5], [0, 12.85], [-81.4, 12.85]], base: 514.5, top: 517.5, cornice: 1, rail: 1 },
    { k: 'north', st: [[0, 32.6], [0, 37.8], [-80.5, 48.98], [-80.5, 32.6]], top: 514.5, cornice: 1, rail: 1 },
    { k: 'northAttic', st: [[-1.7, 32.6], [-1.7, 35.04], [-80.5, 45.98], [-80.5, 32.6]], base: 514.5, top: 517.5, cornice: 1, rail: 1 },
    { k: 'link', st: [[-15.2, 25], [0.3, 25], [0.3, 32.6], [-15.2, 32.6]], top: 514.7, cornice: 1, rail: 1 },
    { k: 'linkAttic', st: [[-15.2, 25], [-1.7, 25], [-1.7, 32.6], [-15.2, 32.6]], base: 514.7, top: 518, cornice: 1, rail: 1 },
    { k: 'metropole', st: [[-43.1, 12.85], [-15.2, 12.85], [-15.2, 32.6], [-43.1, 32.6]], top: 498.7, cornice: 1, win: 'hall' },
    { k: 'fly', st: [[-29.5, 28.2], [-15.2, 28.2], [-15.2, 32.6], [-29.5, 32.6]], base: 498.7, top: 517.5, win: 'none' },
    { k: 'shoulder', st: [[-15.2, 10.7], [-1.5, 10.7], [-1.5, 25], [-15.2, 25]], top: 517.85, cornice: 1 },
    { k: 'bay', st: [[-17, 15.2], [-14.6, 15.2], [-14.6, 22.8], [-17, 22.8]], base: 498.7, top: 546.3, win: 'none' },
    { k: 'tower', st: [[-14.6, 12], [0.85, 12], [0.85, 25], [-14.6, 25]], top: 540.2, tower: 1, belvedere: 543.9,
      pent: { st: [[-14.6, 14.3], [-1.5, 14.3], [-1.5, 23.7], [-14.6, 23.7]], top: 546.5 } },
  ],
  canopy: { st: [[-82, -4], [-12.5, -4], [-12.5, 0], [-82, 0]], y: [493.5, 493.85] },   // (its underside is a guess, the top is measured)
  portico: { t0: 12, t1: 26.5, n: 6, lintel: [497.7, 499.5], depth: 0.9 },
  passage: { s0: -63.3, s1: -58.3, south: [-65.8, -60.7], h: 4.6 }, // through the Rue des Terreaux wing into the courtyard
  blank: { sMax: -80 }, // west end walls against the neighbours: no windows
};
out.belair = BEL;

// ---------------------------------------------------------------- Terrasse Jean-Monnet (the square on the roof of house 800, "la Banane")
// Everything on it as measured in the laser points of 2025: jean_monnet.py → jean_monnet.json. The paving lies 0.12 m over the roof of the LOD2 model.
out.terrace = { id: 800, name: 'Terrasse Jean-Monnet (roof of Rue de Genève 2–6, "la Banane")', ...JSON.parse(fs.readFileSync(new URL('jean_monnet.json', import.meta.url))) };

// The Fnac, that house itself (fnac.json, fnac_letters.json). rest: what its fronts leave of the outline, left to right as seen from outside.
{
  const f = JSON.parse(fs.readFileSync(new URL('fnac.json', import.meta.url))), l = JSON.parse(fs.readFileSync(new URL('fnac_letters.json', import.meta.url)));
  const lines = [f.street, f.tip, f.slope, f.court, f.west].flatMap(({ p }) => p.slice(1).map((b, i) => [p[i], b]));
  const off = (p, [a, b]) => { const u = [b[0] - a[0], b[1] - a[1]], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]) / (u[0] ** 2 + u[1] ** 2))); return Math.hypot(a[0] + u[0] * t - p[0], a[1] + u[1] * t - p[1]); };
  f.rest = [];
  for (const r of rings.filter((q) => q.id === 800)) {
    const p = []; for (let i = 0; i < r.ring.length; i += 2) p.push([r.ring[i], r.ring[i + 1]]);
    const s = p.reduce((q, a, i) => { const c = p[(i + 1) % p.length]; return q + a[0] * c[1] - c[0] * a[1]; }, 0) > 0;
    p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05 && ![0.05, 0.35, 0.65, 0.95].every((t) => lines.some((q) => off([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], q) < 0.35))) f.rest.push((s ? [b, a] : [a, b]).map((q) => q.map((v) => +v.toFixed(2)))); });
  }
  delete f.about; out.fnac = { id: 800, name: 'Fnac (Rue de Genève 6)', ...f, letters: { width: l.width, letters: l.letters } };
}

// ---------------------------------------------------------------- Interface Flon (Bernard Tschumi, 2001), building 901
// The station block on Place de l'Europe along the Passerelle Lucy-Dutoit (glass + grey expanded-metal panels,
// "métro" sign) and the red-glass lift tower up to the passerelle. Both parts of footprint 901 (generic boxes).
{
  const parts901 = rings.filter((r) => r.id === 901).map((r) => {
    const pts = []; for (let i = 0; i < r.ring.length; i += 2) pts.push([r.ring[i], r.ring[i + 1]]);
    return { yMin: r.yMin, yMax: r.yMax, ring: simplify(pts, 0.5).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]) };
  });
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const c = p[(i + 1) % p.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0) / 2);
  parts901.sort((a, b) => area(b.ring) - area(a.ring));
  // the lift tower stands between the two footprint parts (no footprint of its own): convex hull of the LOD2 roof
  // triangles above 490 m
  const hi = (await lod2ById([901])).get(901).filter((t) => Math.min(...t.v.map((p) => p[1])) > 490).flatMap((t) => t.v);
  const pts = hi.map((p) => [p[0], p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  const hull = simplify([...lo.slice(0, -1), ...up.slice(0, -1)], 0.3).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]);
  const lowTop = 485.1; // both footprint parts: the low station block (LOD2 roof 485)
  out.interface = {
    id: 901, name: 'Interface Flon (Tschumi, 2001): low station block (two parts) + red-glass lift tower to the passerelle',
    blocks: parts901.map((p) => ({ ring: p.ring, top: lowTop })),
    tower: { ring: hull, top: Math.max(...hi.map((p) => p[1])) },
  };
  // One flat roof covers both parts and the way through between them (laser 2025, photo of 2023; report 146). On it, written to
  // be read from the footbridge: FLON and INTERFACE in red dots, DES TRANSPORTS PUBLICS in white (text, foot of the first letter,
  // height, metres per letter, dots or strokes); all of it reads northwards, along `dir`
  out.interface.roof = {
    ring: [[-274.46, -706.63], [-273.56, -715.13], [-271.78, -720.19], [-272.7, -723.25], [-271.05, -738.98], [-276.44, -739.55], [-277.86, -726.02], [-278.03, -724.38], [-279.85, -707.19]],
    passage: [[-277.86, -726.02], [-276.2, -726.54], [-275.93, -725.69], [-275.31, -726.46], [-273.44, -724.96], [-274.65, -723.45], [-272.7, -723.25], [-271.78, -720.19], [-277.11, -721.43], [-278.03, -724.38]],
    ceiling: 483.2, border: 0.8, dir: [0.12, -0.993],
    text: [['FLON', -277.0, -708.15, 2.1, 1.47, 1], ['INTERFACE', -274.8, -721.75, 2.25, 1.62, 1], ['DES TRANSPORTS PUBLICS', -273.45, -725.6, 0.66, 0.583, 0]],
  };
  // The net of small discs over the east end of the Voie du Chariot, 7.3 m over the street (photos of 2020 and 2023, laser 2025;
  // report 147): o = its middle, u = along the street, s/t = from … to along and across, y = height
  out.interface.discs = { o: [-318, -741.9], u: [0.963, 0.27], s: [-10.5, 7.5], t: [0.9, 5.5], y: 486.8 };
  // the TL agency pavilion (footprint 919): glazed hall under a planted roof (Commons Agence_TL_Flon.jpg). Outline of the
  // roof as measured in SWISSIMAGE 2023 (the LOD2 body ends up to 4 m short of its west side), height of its west and east
  // edge in the laser points of 2025
  out.interface.pavilion = { id: 919, ring: [[-269.2, -705.3], [-265.0, -721.2], [-240.8, -714.9], [-243.8, -701.7]], top: 488, roof: [486.2, 488.0] };
}

// ---------------------------------------------------------------- Pont Chauderon: lifts + end pylons
// The two "Ascenseurs du Pont Chauderon" (footprints 784/786, generic cream boxes) are open steel lattice shafts with
// glazed cabins and pulley head frames (Commons: AscenseursPontChauderon-1/2.jpg). The bridge's "deux paires de
// pylônes monumentaux" (fr.wikipedia) stand on the parapet line at both ends: stone shaft, capital, lanterns
// (Commons: Pylone_Pont_Chauderon.JPG). Pylon spots from the roads structure (public/data/roads/bridges.json).
{
  // OSM-filled boxes (no swissBUILDINGS3D footprint): convex hull of the mesh vertices
  const lt = await lod2ById([784, 786]);
  const lifts = [784, 786].map((id) => {
    const v = lt.get(id).flatMap((t) => t.v);
    const pts = v.map((p) => [p[0], p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    const ring = simplify([...lo.slice(0, -1), ...up.slice(0, -1)], 0.3).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]);
    return { id, ring, y0: +Math.min(...v.map((p) => p[1])).toFixed(2), y1: +Math.max(...v.map((p) => p[1])).toFixed(2) };
  });
  const br = JSON.parse(fs.readFileSync(new URL('roads/bridges.json', root)));
  const S = (br.structures || br).find((s) => s.name === 'Pont Chauderon');
  const st = S.stations, n = st.length / 5, pylons = [];
  // m along the deck and out from its edge, read from the shafts and capitals in the 2025 laser survey: they stand
  // just outside the parapet line, so the pavement passes them at its full width
  const S0 = [0]; for (let i = 1; i < n; i++) S0.push(S0[i - 1] + Math.hypot(st[5 * i] - st[5 * i - 5], st[5 * i + 1] - st[5 * i - 4]));
  for (const [s, dir] of [[5.9, 1], [204.8, -1]]) {
    const i = Math.max(1, S0.findIndex((v) => v >= s)), f = (s - S0[i - 1]) / (S0[i] - S0[i - 1]), at = (k) => st[5 * i - 5 + k] + (st[5 * i + k] - st[5 * i - 5 + k]) * f;
    const l = S0[i] - S0[i - 1], tx = (dir * (st[5 * i] - st[5 * i - 5])) / l, tz = (dir * (st[5 * i + 1] - st[5 * i - 4])) / l; // into the bridge
    const nx = -tz * dir, nz = tx * dir;
    for (const u of [at(3) - 0.3, at(4) + 0.3]) {
      const px = at(0) + nx * u, pz = at(1) + nz * u;
      pylons.push({ x: +px.toFixed(2), z: +pz.toFixed(2), tx: +tx.toFixed(4), tz: +tz.toFixed(4), y: +at(2).toFixed(2) });
    }
  }
  out.chauderon = { lifts, pylons };
}

fs.mkdirSync(new URL('hero-flon/', root), { recursive: true });
fs.writeFileSync(new URL('hero-flon/flon.json', root), JSON.stringify(out));
for (const b of out.buildings) console.log(b.id, b.style, 'h', b.height, 'rings', b.rings.map((r) => r.length).join('/'));
console.log('bytes', fs.statSync(new URL('hero-flon/flon.json', root)).size);

// ---------------------------------------------------------------- roof orthophotos (flat roofs)
// Crops of the SWISSIMAGE high-res chunks (public/data/imagery/high, 0.25 m/px, © swisstopo) around each flat roof,
// packed left → right into a 1536 × 512 strip → public/data/hero-flon/roofs.webp. The runtime draws it into the
// paint atlas (REGION.roofs) and maps the roof tops by plan position.
import sharp from 'sharp';
const FLAT = new Set(['pathe', 'lace', 'cushion', 'greenglass']);
const man = JSON.parse(fs.readFileSync(new URL('imagery/manifest.json', root)));
const PX = 0.25, STRIP = [1536, 512];
// mosaic of the chunks covering the Flon
const bb = [Infinity, Infinity, -Infinity, -Infinity];
for (const b of out.buildings) if (FLAT.has(b.style)) for (const r of b.rings) for (const p of r) { bb[0] = Math.min(bb[0], p[0]); bb[1] = Math.min(bb[1], p[1]); bb[2] = Math.max(bb[2], p[0]); bb[3] = Math.max(bb[3], p[1]); }
const cx0 = Math.floor((bb[0] - man.xMin) / man.chunk), cx1 = Math.floor((bb[2] - man.xMin) / man.chunk);
const cz0 = Math.floor((bb[1] - man.zMin) / man.chunk), cz1 = Math.floor((bb[3] - man.zMin) / man.chunk);
const mx0 = man.xMin + cx0 * man.chunk, mz0 = man.zMin + cz0 * man.chunk;
const tpx = Math.round(man.chunk / PX); // px per chunk without margin
const comp = [];
for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
  const f = new URL(`imagery/high/${cx}_${cz}.webp`, root);
  // drop the margin: the 1024 px image covers chunk + 2 × margin
  const s = man.high.px / (man.chunk + 2 * man.margin);
  const tile = await sharp(fs.readFileSync(f)).extract({ left: Math.round(man.margin * s), top: Math.round(man.margin * s), width: Math.round(man.chunk * s), height: Math.round(man.chunk * s) }).resize(tpx, tpx).toBuffer();
  comp.push({ input: tile, left: (cx - cx0) * tpx, top: (cz - cz0) * tpx });
}
const mosaic = await sharp({ create: { width: (cx1 - cx0 + 1) * tpx, height: (cz1 - cz0 + 1) * tpx, channels: 3, background: '#808080' } }).composite(comp).png().toBuffer();
let px = 0;
const pieces = [];
for (const b of out.buildings) {
  if (!FLAT.has(b.style)) continue;
  const xs = b.rings.flat().map((p) => p[0]), zs = b.rings.flat().map((p) => p[1]);
  const w = [Math.min(...xs) - 1.5, Math.min(...zs) - 1.5, Math.max(...xs) + 1.5, Math.max(...zs) + 1.5];
  const left = Math.round((w[0] - mx0) / PX), top = Math.round((w[1] - mz0) / PX);
  const width = Math.round((w[2] - w[0]) / PX), height = Math.round((w[3] - w[1]) / PX);
  if (px + width > STRIP[0] || height > STRIP[1]) throw new Error(`roof strip full at ${b.id}`);
  pieces.push({ input: await sharp(mosaic).extract({ left, top, width, height }).toBuffer(), left: px, top: 0 });
  b.roof = { px: [px, 0, px + width, height], world: [w[0], w[1], w[0] + width * PX, w[1] + height * PX] };
  px += width + 4;
}
await sharp({ create: { width: STRIP[0], height: STRIP[1], channels: 3, background: '#7f7b70' } }).composite(pieces).webp({ quality: 80 }).toFile(new URL('hero-flon/roofs.webp', root).pathname);
fs.writeFileSync(new URL('hero-flon/flon.json', root), JSON.stringify(out));
console.log('roofs.webp', fs.statSync(new URL('hero-flon/roofs.webp', root)).size, 'bytes, strip used', px, 'px; flon.json', fs.statSync(new URL('hero-flon/flon.json', root)).size);
