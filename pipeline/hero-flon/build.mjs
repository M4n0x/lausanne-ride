// hero-flon pipeline: footprints + LOD2 heights of the Flon hero buildings → public/data/hero-flon/flon.json
//   node pipeline/hero-flon/build.mjs
// The runtime (src/world/hero-flon/) builds the models from these rings; styles and façade designs are in
// src/world/hero-flon/models.js (from the reference photos, reports/hero-flon/README.md).
import fs from 'node:fs';
import zlib from 'node:zlib';
import { lod2ById } from './lod2.mjs';
import { parseFootprints } from '../../src/world/buildings/colliders.js';

/** footprint id → style (identified from OSM names/addresses and the reference photos) */
const BUILDINGS = [
  { id: 780, style: 'mad', name: 'MAD (Rue de Genève 23), former Entrepôt' },
  { id: 792, style: 'entrepot', name: 'Les Jumeaux west (Rue de Genève 21), Port-Franc warehouse' },
  { id: 797, style: 'entrepot', name: 'Les Jumeaux east (Rue de Genève 19)' },
  { id: 770, style: 'pathe', name: 'Pathé Flon (Rue du Port-Franc 16)' },
  { id: 834, style: 'lace', name: 'Flon Pépinières (lace screen), east block' },
  // 824: the footprint ring has a stair-stepped east edge with a spike and a 31 m² sliver; use its 4 real corners
  { id: 824, style: 'lace', name: 'Flon Pépinières (lace screen), west block', ring: [[-575.82, -791.43], [-571.9, -817.48], [-613.21, -832.56], [-622.05, -808.77]] },
  { id: 841, style: 'cushion', name: 'Esplanade east (Rue du Port-Franc 11): membrane cushions on a steel lattice' },
  { id: 802, style: 'greenglass', name: 'Rue du Port-Franc 17 (pale green enamelled glass, "Quartier du Flon")' },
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
  const height = ys.length ? Math.max(...ys) - Math.min(...ys) : null;
  const parts = b.ring ? [b.ring] : rings.filter((r) => r.id === b.id).map((r) => {
    const pts = [];
    for (let i = 0; i < r.ring.length; i += 2) pts.push([r.ring[i], r.ring[i + 1]]);
    return simplify(pts, 0.7).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]);
  }).filter((p) => p.length >= 3);
  // area-largest first
  const area = (p) => Math.abs(p.reduce((s, a, i) => { const c = p[(i + 1) % p.length]; return s + a[0] * c[1] - c[0] * a[1]; }, 0) / 2);
  parts.sort((p, q) => area(q) - area(p));
  out.buildings.push({ id: b.id, style: b.style, name: b.name, height: +height.toFixed(2), rings: parts.filter((p) => area(p) > 20) });
}
// ---------------------------------------------------------------- Tour Bel-Air / Bel-Air Métropole (block 742)
// Alphonse Laverrière, 1931: the tower (15 storeys above Place Bel-Air, 19 above Rue de Genève), the stepped office
// wings on Rue de Genève and Rue des Terreaux, the Salle Métropole between them. The east part of the merged
// swissBUILDINGS3D block 742 (partial hiding, ARCHITECTURE §5.6). Massing in a frame aligned with the block:
// origin o = the footprint's south-east corner, s along the Rue de Genève façade (east > 0, unit vector e),
// t towards Rue des Terreaux (north). Values read from the LOD2 roof heights of 742 and the photos
// (reports/hero-flon/README.md): wings 513.7 with 3.2 m attic floors set back on the street sides (517),
// tower shaft 545.7 + belvedere + penthouse (551), Métropole hall 499.4 with its fly tower.
const BEL = {
  id: 742, name: 'Tour Bel-Air / Bel-Air Métropole (Laverrière, 1931)',
  frame: { o: [-383.8, -852], e: [0.94284, 0.33318] },
  // render triangles of 742 with the centroid in this (s, t) ring are dropped (the "8" block west of the
  // courtyard and everything west of s = −81.6 stay generic)
  hide: [[2.6, -2.6], [2.6, 40.5], [-81.6, 52.4], [-81.6, 32.65], [-69.6, 32.65], [-69.6, 12.9], [-81.6, 12.9], [-81.6, -2.6]],
  floors: { l0: 494.5, fh: 3.2 }, // Place Bel-Air floor line; floor k at l0 + k·fh
  prisms: [
    { k: 'south', st: [[-81.4, 0], [0, 0], [0, 12.85], [-81.4, 12.85]], top: 513.7, cornice: 1, rail: 1, blindWest: 518.6 },
    { k: 'southAttic', st: [[-81.4, 3.5], [0, 3.5], [0, 12.85], [-81.4, 12.85]], base: 513.7, top: 516.9, cornice: 1, rail: 1 },
    { k: 'north', st: [[0, 32.6], [0, 37.8], [-80.5, 48.98], [-80.5, 32.6]], top: 513.7, cornice: 1, rail: 1 },
    { k: 'northAttic', st: [[0, 32.6], [0, 34.8], [-80.5, 45.98], [-80.5, 32.6]], base: 513.7, top: 516.9, cornice: 1, rail: 1 },
    { k: 'link', st: [[-15.2, 26.5], [0, 26.5], [0, 32.6], [-15.2, 32.6]], top: 516.9, cornice: 1, rail: 1 },
    { k: 'metropole', st: [[-43.1, 12.85], [-15.2, 12.85], [-15.2, 32.6], [-43.1, 32.6]], top: 499.4, cornice: 1, win: 'hall' },
    { k: 'fly', st: [[-33, 27], [-24, 27], [-24, 32.6], [-33, 32.6]], base: 499.4, top: 519.0, win: 'none' },
    { k: 'tower', st: [[-15.2, 10.7], [0.85, 10.7], [0.85, 26.5], [-15.2, 26.5]], top: 545.7, tower: 1 },
  ],
  portico: { t0: 10.7, t1: 26.5, n: 6, lintel: [497.7, 499.5], depth: 0.9 },
  passage: { s0: -63.3, s1: -58.3, south: [-65.8, -60.7], h: 4.6 }, // through the Rue des Terreaux wing into the courtyard
  blank: { sMax: -80 }, // west end walls against the neighbours: no windows
};
out.belair = BEL;

// ---------------------------------------------------------------- Terrasse Jean-Monnet (roof of building 800, "la Banane")
// Visual only (visual QA flon-03): the LOD2 roof triangles of 800 (no footprint, no collider) re-laid as stone paving
// 0.1 m above the generic roof, parapets on the open edges, planters and benches along the deck's centre line
// (from the OSM area way 363725084: the south edge is its first 15 points, the north edge the rest).
{
  const lodT = (await lod2ById([800])).get(800);
  const up = lodT.filter((t) => {
    const [a, b, c] = t.v, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    // (the shell over the covered ramp, up to 495.7 m, is not paving: see `shell`)
    // (nor are the ceilings of the passages below, kind 2)
    return t.kind !== 2 && Math.abs(n[1]) / Math.hypot(...n) > 0.9 && Math.max(a[1], b[1], c[1]) > 488 && Math.max(a[1], b[1], c[1]) < 494;
  });
  const osmT = [[-374, -842.62], [-368.98, -867.54], [-356.99, -863.4], [-350.07, -861.02], [-347.73, -864.22], [-346.31, -866.17], [-342.62, -863.01], [-332.76, -854.07], [-326.76, -848.62], [-316.71, -839.65], [-308.92, -831.26], [-306.56, -828.36], [-302.35, -822.75], [-295.69, -813.87], [-286.27, -800.08], [-290.89, -795.71], [-299.35, -802.76], [-307.26, -809.41], [-315.24, -814.9], [-317.05, -816.05], [-324.68, -820.91], [-328.94, -823.48], [-337.56, -828.05], [-347.63, -832.78], [-355.81, -835.83], [-357.55, -836.48]];
  const heads = [];
  out.terrace = {
    id: 800, name: 'Terrasse Jean-Monnet (roof of Rue de Genève 2–6, "la Banane")',
    tris: up.map((t) => t.v.flat().map((v) => +v.toFixed(2))),
    south: osmT.slice(1, 15), north: [osmT[0], ...osmT.slice(15).reverse()],
    // where other ways join the terrace outline at deck level: gaps in the railing. A join counts only when the
    // joining way's next node is within 1.5 m of the paving (heightfield): the OSM joins of the Banane all come
    // from 4.5–13 m below (stairs and the covered ramp under the deck), so the railing stays closed (QA flon-w12-03)
    joins: await (async () => {
      const { Heightfield } = await import('../../src/core/heightfield.js');
      const hf = await Heightfield.load();
      const deckY = Math.max(...up.flatMap((t) => t.v.map((p) => p[1])));
      const roads = JSON.parse(fs.readFileSync(new URL('roads/roads.json', root)));
      const T = roads.ways.find((w) => w.id === 363725084);
      const nodes = new Map(T.nodes.map((n, i) => [n, [T.pts[2 * i], T.pts[2 * i + 1]]]));
      const out = [];
      for (const w of roads.ways) if (w.id !== T.id) w.nodes.forEach((n, i) => {
        if (!nodes.has(n) || out.some((p) => p === nodes.get(n))) return;
        const k = i > 0 ? i - 1 : i + 1;
        if (k >= w.nodes.length) return;
        if (Math.abs(hf.getHeight(w.pts[2 * k], w.pts[2 * k + 1]) - deckY) < 1.5) out.push(nodes.get(n));
        else if (w.steps || w.kind === 'steps') heads.push(nodes.get(n));
      });
      return out;
    })(),
    heads, // stair heads on the outline (stairs from below; the railing closes them, the roads stairs end at the street)
    // where the ceiling over the covered ramp at the SE side rises above the paving (it follows the ground below, up to w17
    // 3.5 m too high): hidden as a part of 800 (centroids in this ring) and rebuilt as a wall from the ramp up to the deck
    shell: (() => {
      const hi = lodT.filter((t) => Math.max(...t.v.map((p) => p[1])) > 493.7);
      if (!hi.length) return null;
      const pts = hi.flatMap((t) => t.v.map((p) => [p[0], p[2]])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], hu = [];
      for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of pts.slice().reverse()) { while (hu.length >= 2 && cr(hu[hu.length - 2], hu[hu.length - 1], p) <= 0) hu.pop(); hu.push(p); }
      const hull = simplify([...lo.slice(0, -1), ...hu.slice(0, -1)], 0.1);
      // buffered 0.4 m along the edge normals (convex, counter-clockwise from the monotone chain) so every triangle
      // centroid of the shell falls inside
      const B = 0.4, n = hull.length, en = hull.map((p, i) => { const q = hull[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
      const sgn = cr(hull[0], hull[1], hull[2]) > 0 ? 1 : -1; // outward = right of travel for a ccw ring
      const ring = hull.map((p, i) => {
        const a = en[(i + n - 1) % n], b = en[i], m = [a[0] + b[0], a[1] + b[1]], ml = Math.hypot(...m) || 1, k = B / Math.max(0.3, (m[0] * b[0] + m[1] * b[1]) / ml);
        return [+(p[0] + (sgn * m[0] / ml) * k).toFixed(2), +(p[1] + (sgn * m[1] / ml) * k).toFixed(2)];
      });
      return { ring, y0: +Math.min(...hi.flatMap((t) => t.v.map((p) => p[1]))).toFixed(2), top: +Math.max(...hi.flatMap((t) => t.v.map((p) => p[1]))).toFixed(2) };
    })(),
    // ways that run through the Banane under the deck (the covered ramp 363725083 from Rue de Genève up to the
    // Escalier de Bel-Air): the building collider under the deck leaves them open
    passages: (() => {
      const roads = JSON.parse(fs.readFileSync(new URL('roads/roads.json', root)));
      return roads.ways.filter((w) => [363725083, 992455337].includes(w.id)).map((w) => w.pts.map((v) => +v.toFixed(2)));
    })(),
  };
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
  // the TL agency pavilion (footprint 919): glazed hall under a planted roof in green/white strips (Commons
  // Agence_TL_Flon.jpg); generic box with a blurry orthophoto roof before (QA flon-w12-04)
  {
    const r = rings.filter((q) => q.id === 919).sort((a, b) => b.ring.length - a.ring.length)[0];
    let pts = [];
    if (r) for (let i = 0; i < r.ring.length; i += 2) pts.push([r.ring[i], r.ring[i + 1]]);
    const t9 = (await lod2ById([919])).get(919);
    if (!r) {
      const v = t9.flatMap((t) => t.v).map((p) => [p[0], p[2]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up2 = [];
      for (const p of v) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of v.slice().reverse()) { while (up2.length >= 2 && cr(up2[up2.length - 2], up2[up2.length - 1], p) <= 0) up2.pop(); up2.push(p); }
      pts = [...lo.slice(0, -1), ...up2.slice(0, -1)];
    }
    { // convex hull (the footprint has a sliver notch; no way runs inside)
      const v = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
      const lo = [], up2 = [];
      for (const p of v) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
      for (const p of v.slice().reverse()) { while (up2.length >= 2 && cr(up2[up2.length - 2], up2[up2.length - 1], p) <= 0) up2.pop(); up2.push(p); }
      pts = [...lo.slice(0, -1), ...up2.slice(0, -1)];
    }
    out.interface.pavilion = { id: 919, ring: simplify(pts, 0.4).map((p) => [+p[0].toFixed(2), +p[1].toFixed(2)]), top: +Math.max(...t9.flatMap((t) => t.v.map((p) => p[1]))).toFixed(2) };
  }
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
