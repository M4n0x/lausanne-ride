// hero-palud pipeline: Hôtel de Ville (Place de la Palud) + Palais de Rumine (Place de la Riponne).
// Reads swissBUILDINGS3D LOD2 (public/data/buildings/buildings.bin.gz) and the heightfield, writes
// public/data/hero-palud/palud.json (frames, heights, roof triangles in frame coordinates).
//   node pipeline/hero-palud/build.mjs
import { VAULT_S, vaultAt } from '../../src/world/hero-palud/hdv-passage.js';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { lod2Triangles, topAt } from '../heroes/lod2.mjs';
import { wallFacets, triNormal } from '../heroes/facets.mjs';
import { Heightfield } from '../../src/core/heightfield.js';
import { syFrame } from '../../src/world/hero-palud/synagogue.js';
import { pjFrame } from '../../src/world/hero-palud/justice.js';
import { tfFrame } from '../../src/world/hero-palud/tribunal.js';
import { pmFrame } from '../../src/world/hero-palud/piscine.js';
import { moFrame } from '../../src/world/hero-palud/montchoisi-plan.js';
import { cmFrame } from '../../src/world/hero-palud/casino.js';
import { cpFrame } from '../../src/world/hero-palud/capitole.js';
import { PH } from '../../src/world/hero-palud/paix.js';
import { evFrame } from '../../src/world/hero-palud/eveche.js';
import { pvFrame } from '../../src/world/hero-palud/parlement.js';
import { TA } from '../../src/world/hero-palud/ale.js';
import { DM } from '../../src/world/hero-palud/montriond.js';
import { INST } from '../../src/world/hero-palud/instituts.js';
import { hlFrame } from '../../src/world/hero-palud/horloge.js';
import { LINE as lowsAt } from '../../src/world/hero-palud/arcades-plan.js';
import { KNOWN } from '../../src/world/hero-palud/known.js';
import { SL_PLAN } from '../../src/world/hero-palud/landmarks.js';
import { CH } from '../../src/world/hero-palud/churches.js';
import { lod2ById } from '../hero-flon/lod2.mjs';
import { inRing } from '../../src/world/buildings/hide.js';
import { parseFootprints } from '../../src/world/buildings/colliders.js';

const root = new URL('../../', import.meta.url);
const OUT = new URL('public/data/hero-palud/palud.json', root);
const hf = await Heightfield.load();
const r2 = (v) => Math.round(v * 100) / 100;

// OSM outlines (way 44386403 Hôtel de Ville, way 53013854 Palais de Rumine), local metres (geo.wgs84ToLocal)
const POLY = {
  hdv: [[-89.9, -867.5], [-101.8, -855.2], [-110, -848.8], [-111.6, -847.9], [-110.6, -847.2], [-99.8, -832.7], [-99.3, -832.2], [-96.4, -828.3], [-100.6, -825.8], [-96.9, -819.1], [-95.6, -817.5], [-86.4, -821.9], [-83.8, -823.1], [-75.1, -827], [-75.4, -829], [-69.5, -831.9], [-62.4, -836.7], [-72.1, -849.5], [-73.3, -850.4], [-89.9, -867.5]],
  rumine: [[-9.7, -968.2], [-3.8, -981.2], [-4.8, -981.7], [39.2, -1078.7], [40, -1078.4], [45.9, -1091.4], [8.4, -1108.4], [2.7, -1095.5], [4.7, -1094.6], [-8.8, -1064.9], [-9.1, -1064.3], [-11.2, -1065.2], [-13, -1061.1], [-24.7, -1066.4], [-31.9, -1050.5], [-37.5, -1038.1], [-25.7, -1032.7], [-27.6, -1028.5], [-25.5, -1027.6], [-39.3, -997.2], [-41.4, -998.2], [-47.3, -985.2], [-29.1, -976.9], [-23.2, -974.3], [-9.7, -968.2]],
};
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const nearPoly = (x, z, P, d = 1.5) => inPoly(x, z, P) || [[d, 0], [-d, 0], [0, d], [0, -d]].some(([a, b]) => inPoly(x + a, z + b, P));
const centroid = (t) => [(t.v[0][0] + t.v[1][0] + t.v[2][0]) / 3, (t.v[0][2] + t.v[1][2] + t.v[2][2]) / 3];

function frameOf(g) {
  // u runs to the right when facing the wall from outside (t × up = outward n, right-handed (u, y, c))
  const o = g.point(g.u1, 0);
  return { o: [r2(o[0]), r2(o[2])], t: [+(-g.tx).toFixed(5), +(-g.tz).toFixed(5)], n: [+g.nx.toFixed(5), +g.nz.toFixed(5)], len: r2(g.u1 - g.u0) };
}
const toFrame = (F, p) => {
  const dx = p[0] - F.o[0], dz = p[2] - F.o[1];
  return [r2(dx * F.t[0] + dz * F.t[1]), r2(p[1]), r2(dx * F.n[0] + dz * F.n[1])];
};
const fromFrame = (F, u, c) => [F.o[0] + u * F.t[0] + c * F.n[0], F.o[1] + u * F.t[1] + c * F.n[1]];

/** Footprint ids (footprints.bin.gz) that lie in a polygon, with the share of their AREA inside it (0.8 m of play). By area and not by the
 *  corners of the ring: the Château lost its place on the list, and stood twice, when its outline was drawn with fewer corners (w19). */
function footprintIds(P) {
  let fb = fs.readFileSync(new URL('public/data/buildings/footprints.bin.gz', root));
  if (fb[0] === 0x1f) fb = zlib.gunzipSync(fb);
  const rings = parseFootprints(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.byteLength));
  const px = P.map((p) => p[0]), pz = P.map((p) => p[1]), box = [Math.min(...px) - 1, Math.min(...pz) - 1, Math.max(...px) + 1, Math.max(...pz) + 1];
  const inside = new Map();
  for (const f of rings) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < f.ring.length; i += 2) { x0 = Math.min(x0, f.ring[i]); x1 = Math.max(x1, f.ring[i]); z0 = Math.min(z0, f.ring[i + 1]); z1 = Math.max(z1, f.ring[i + 1]); }
    if (x1 < box[0] || x0 > box[2] || z1 < box[1] || z0 > box[3]) continue;
    const d = Math.max(0.25, Math.min(1, Math.sqrt(((x1 - x0) * (z1 - z0)) / 4000))), e = inside.get(f.id) ?? { in: 0, all: 0 };
    for (let x = x0 + d / 2; x < x1; x += d) for (let z = z0 + d / 2; z < z1; z += d) if (inRing(x, z, f.ring)) { e.all++; if (nearPoly(x, z, P, 0.8)) e.in++; }
    inside.set(f.id, e);
  }
  const ids = [];
  for (const [id, e] of inside) if (e.in > 0) ids.push({ id, share: +(e.in / e.all).toFixed(2) });
  return ids;
}

// ---------------------------------------------------------------- Hôtel de Ville
async function hdv() {
  const all = await lod2Triangles(-125, -885, -50, -805);
  const tris = all.filter((t) => nearPoly(...centroid(t), POLY.hdv));
  const wrapped = tris.map((t) => ({ v: t.v, src: t }));
  const F0 = wallFacets(wrapped);
  // main façade on the Palud: the largest wall facing NE (heading ≈ 47°) whose top is the eave
  const fac = F0.filter((g) => Math.abs(g.heading * 180 / Math.PI - 47) < 6).sort((a, b) => b.area - a.area)[0];
  const F = frameOf(fac);
  // tower: small square walls above the eave close to the façade centre
  const tw = F0.filter((g) => g.y0 > fac.y1 - 0.5 && g.u1 - g.u0 < 6 && g.u1 - g.u0 > 3);
  let u0 = Infinity, u1 = -Infinity, c0 = Infinity, c1 = -Infinity, top = 0;
  for (const g of tw) for (const t of g.tris) for (const p of t.v) {
    const q = toFrame(F, p);
    if (q[2] < -8 || q[2] > 1) continue;
    u0 = Math.min(u0, q[0]); u1 = Math.max(u1, q[0]); c0 = Math.min(c0, q[2]); c1 = Math.max(c1, q[2]); top = Math.max(top, p[1]);
  }
  const tower = { u0: r2(u0), u1: r2(u1), c0: r2(c0), c1: r2(c1), top: r2(top) };
  // roof triangles (frame coords), minus the LOD2 tower pyramid (replaced by the model)
  const roof = [], roofSrc = [];
  let ridge = 0;
  for (const t of tris) {
    const tn = triNormal(t.v);
    if (!tn || tn.n[1] < 0.25) continue;
    const q = t.v.map((p) => toFrame(F, p));
    const cu = (q[0][0] + q[1][0] + q[2][0]) / 3, cc = (q[0][2] + q[1][2] + q[2][2]) / 3;
    if (cu > tower.u0 - 0.3 && cu < tower.u1 + 0.3 && cc > tower.c0 - 0.3 && cc < tower.c1 + 0.3 && Math.max(...q.map((p) => p[1])) > tower.top - 0.5) continue;
    if (Math.max(...q.map((p) => p[1])) < fac.y1 - 3) continue; // low courtyard roofs stay generic
    for (const p of q) { roof.push(...p); ridge = Math.max(ridge, p[1]); }
    roofSrc.push(t);
  }
  const ground = [];
  for (let u = 0; u <= F.len + 0.01; u += 1) { const [x, z] = fromFrame(F, u, 1.0); ground.push(r2(hf.getHeight(x, z))); }
  // part-hide ring (§5.6): tighter than the OSM outline (way 44386403, which also takes in the annex on the
  // north-west and the rear wings, whose generic façades have windows): only the band of the main façade and the arcade gallery behind it (c −3.4..+2),
  // so the deep arcades can open and everything else of block 814 stays generic.
  const PART = [[-0.4, 2.0], [F.len + 0.4, 2.0], [F.len + 0.4, -3.4], [-0.4, -3.4]].map(([u, c]) => fromFrame(F, u, c).map(r2));
  // generic triangles that reach into the gallery volume (u 0..len, c −2.9..−0.4, below 494.9) with their centroid
  // outside PART (e.g. the 31 m LOD2 ceiling slab of a ground-floor passage at 493.9): each gets its own tiny ring
  // around its centroid (§5.6 allows several parts per id), checked to catch no other triangle.
  const extra = [], intruders = [];
  const inGallery = (p) => { const q = toFrame(F, p); return q[0] > 0 && q[0] < F.len && q[2] > -2.9 && q[2] < -0.4 && q[1] < 494.9; };
  for (const t of all) {
    const [cx, cz] = centroid(t);
    if (inPoly(cx, cz, PART)) continue;
    let hit = false;
    for (let i = 0; i <= 12 && !hit; i++) for (let j = 0; j <= 12 - i && !hit; j++) {
      const a = i / 12, b = j / 12, w = 1 - a - b;
      hit = inGallery([0, 1, 2].map((k) => t.v[0][k] * w + t.v[1][k] * a + t.v[2][k] * b));
    }
    if (!hit) continue;
    const qs = t.v.map((p) => toFrame(F, p));
    if (Math.min(...qs.map((q) => q[0])) < -1 || Math.max(...qs.map((q) => q[0])) > F.len + 1) continue; // façades along the row stay
    intruders.push(qs);
    const r = 0.15, ring = [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];
    const others = all.filter((o) => o !== t && inPoly(...centroid(o), ring)).length;
    if (others) { console.warn('gallery intruder ring catches', others, 'other triangles: skipped'); continue; }
    extra.push(ring.map((q) => q.map(r2)));
  }
  console.log('gallery intruders dropped:', extra.length);
  // shell: the LOD2 triangles the buildings layer drops for the part-hide (centroid inside the ring)
  // that the model does not already replace (main façade, tower walls, lifted roof, LOD2 tower pyramid)
  const replaced = new Set([...fac.tris, ...tw.flatMap((g) => g.tris)].map((w) => w.src ?? w));
  const roofSet = new Set(roofSrc);
  const shell = [];
  // jambs and round of the opening which the block has for the Passage de l'Hôtel de Ville: they stood askew in the gallery beside the arch the model has there (report 99)
  const oldMouth = (q) => q.every(([u, y, c]) => u > -0.7 && u < 3.6 && y < 495 && c > -5);
  for (const t of tris) {
    if (!inPoly(...centroid(t), PART) || replaced.has(t) || roofSet.has(t)) continue;
    const tn = triNormal(t.v);
    if (!tn) continue;
    const q = t.v.map((p) => toFrame(F, p));
    const cu = (q[0][0] + q[1][0] + q[2][0]) / 3, cc = (q[0][2] + q[1][2] + q[2][2]) / 3;
    if (cu > tower.u0 - 0.3 && cu < tower.u1 + 0.3 && cc > tower.c0 - 0.3 && cc < tower.c1 + 0.3 && Math.max(...q.map((p) => p[1])) > fac.y1 - 0.5) continue;
    if (Math.abs(tn.n[1]) < 0.25 && Math.abs(cc) < 0.6 && cu > -0.5 && cu < F.len + 0.5) continue; // façade plane
    // LOD2 passage ceilings / floors in the ground floor: the model's vaulted gallery replaces them
    if (Math.abs(tn.n[1]) > 0.7 && Math.max(...q.map((p) => p[1])) < fac.y1 - 3) continue;
    if (oldMouth(q)) continue;
    shell.push(...q.flat());
  }
  // the intruders behind the gallery's back wall (c < −2.95) come back as shell: Sutherland–Hodgman clip
  const CB = -2.95;
  for (const qs of intruders) {
    if (oldMouth(qs)) continue;
    const out = [];
    for (let i = 0; i < 3; i++) {
      const a = qs[i], b = qs[(i + 1) % 3], ia = a[2] <= CB, ib = b[2] <= CB;
      if (ia) out.push(a);
      if (ia !== ib) { const k = (CB - a[2]) / (b[2] - a[2]); out.push(a.map((v, j) => r2(v + (b[j] - v) * k))); }
    }
    for (let i = 1; i < out.length - 1; i++) shell.push(...out[0], ...out[i], ...out[i + 1]);
  }
  // streets that come out through the gallery (Passage de l'Hôtel de Ville): where they cross its back wall the
  // model leaves the wall open, [u0, u1]; a dark wall stood across the exit (visual QA oldtown-w15-14)
  const passages = [], CBACK = -2.9;
  const roads = JSON.parse(fs.readFileSync(new URL('public/data/roads/roads.json', root), 'utf8'));
  for (const w of roads.ways) {
    if (w.tunnel || w.indoor || w.area) continue;
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const a = toFrame(F, [w.pts[i], 0, w.pts[i + 1]]), b = toFrame(F, [w.pts[i + 2], 0, w.pts[i + 3]]);
      if ((a[2] - CBACK) * (b[2] - CBACK) > 0 || a[2] === b[2]) continue;
      const u = a[0] + ((b[0] - a[0]) * (CBACK - a[2])) / (b[2] - a[2]), h = w.width / 2;
      if (u + h > 0 && u - h < F.len) passages.push([r2(u - h), r2(u + h)]);
    }
  }
  console.log('passages through the gallery:', JSON.stringify(passages));
  return {
    vault: VAULT_S.map((s) => r2(hf.getHeight(...vaultAt(s)))),      // ground in the passage (src/world/hero-palud/hdv-passage.js)
    frame: F, eave: r2(fac.y1), ridge: r2(ridge), tower, ground, roof, shell, passages,
    part: { id: 814, ring: PART.flat() },
    extraParts: extra.map((ring) => ({ id: 814, ring: ring.flat() })),
    // swissBUILDINGS3D merges the Palud row into one block: the Hôtel de Ville is not a footprint id of its own
    footprints: footprintIds(POLY.hdv),
  };
}

// ---------------------------------------------------------------- Palais de Rumine
async function rumine() {
  const all = await lod2Triangles(-60, -1120, 60, -955);
  const tris = all.filter((t) => nearPoly(...centroid(t), POLY.rumine));
  const F0 = wallFacets(tris.map((t) => ({ v: t.v })));
  // Every number of this model is measured in this frame (u along the front on the Riponne, c out of it), so it stays, whatever pieces the survey's wall comes in:
  // it used to be the longest wall of the front, and when that one was joined with its neighbour, portal, stairs and columns moved 10 m along (w19).
  const F = { o: [5.23, -1094.92], t: [-0.41357, 0.91047], n: [-0.91047, -0.41357], len: 107.24 };
  const aside = (g, u) => Math.abs(toFrame(F, g.point(u, 0))[2]);
  if (!F0.some((g) => Math.abs(g.heading * 180 / Math.PI + 65.6) < 4 && g.u1 - g.u0 > 90 && aside(g, g.u0) < 0.3 && aside(g, g.u1) < 0.3)) throw new Error('the front of the Palais de Rumine no longer stands in its frame');
  const roof = [];
  for (const t of tris) {
    const tn = triNormal(t.v);
    if (!tn || tn.n[1] < 0.25) continue;
    roof.push(...t.v.flatMap((p) => toFrame(F, p)));
  }
  const terrace = r2(hf.getHeight(...fromFrame(F, 20, 3)));
  return { frame: F, terrace, roof, footprints: footprintIds(POLY.rumine) };
}

// ---------------------------------------------------------------- landmarks (visual QA w9: oldtown-09/10)
// Frames from the LOD2 wall corners (lod2dump.mjs): origin at the left corner of the main façade seen from outside.
function cornerFrame(a, b) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  return { o: a.map(r2), t: t.map((v) => +v.toFixed(5)), n: [+(-t[1]).toFixed(5), +t[0].toFixed(5)], len: r2(L) };
}
/** Ground along the perimeter of a frame rectangle (u0..u1, c0..c1): min / max of the heightfield. */
function groundRange(F, u0, u1, c0, c1) {
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k <= 40; k++) {
    const s = k / 40;
    for (const [u, c] of [[u0 + (u1 - u0) * s, c1 + 0.6], [u0 + (u1 - u0) * s, c0 - 0.6], [u0 - 0.6, c0 + (c1 - c0) * s], [u1 + 0.6, c0 + (c1 - c0) * s]]) {
      const y = hf.getHeight(...fromFrame(F, u, c)); lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
  }
  return [r2(lo), r2(hi)];
}
function stMaire() {
  // keep: south façade on Place du Château from the SW corner (134.1, −1162.1) to the SE corner (157.8, −1164.0)
  const F = cornerFrame([134.1, -1162.1], [157.8, -1164.0]);
  const D = 25.9;
  const annex = [[121.9, -1169.0], [133.4, -1169.9], [132.4, -1181.9], [120.9, -1180.9]].map(([x, z]) => { const q = toFrame(F, [x, 0, z]); return [q[0], q[2]]; });
  return { frame: F, D, wallTop: 561.8, apex: 570.0, annex, annexTop: 552.4, annexRidge: 556.6,
    ground: groundRange(F, 0, F.len, -D, 0), annexGround: groundRange(F, annex[0][0], annex[1][0], annex[2][1], annex[0][1]),
    footprints: footprintIds([[134.7, -1162.1], [158.2, -1164.1], [156.1, -1187.7], [132.5, -1185.7], [133, -1180.6], [120.9, -1179.6], [121.9, -1167.7], [134.1, -1168.8]]) };
}
function stLaurent() {
  // west façade on Rue Saint-Laurent, from the NW corner (−243.5, −906.7) to the SW corner (−244.3, −893.2)
  const F = cornerFrame([-243.5, -906.7], [-244.3, -893.2]);
  return { frame: F, D: 19.8, apse: 3.6, eave: 511.7, ridge: 517.4, gable: 515.1, front: [3.9, 9.4, 2.2], attic: SL_PLAN.top, dome: SL_PLAN.dome.at(-1)[1], lantern: SL_PLAN.vane,
    ground: groundRange(F, 0, F.len, -23.4, 0), steps: [SL_PLAN.steps.foot, SL_PLAN.steps.T],
    footprints: footprintIds([[-244.9, -908], [-223.6, -907.1], [-219.2, -901.9], [-219.5, -896.6], [-224.5, -892.2], [-245.6, -893.2], [-246.6, -897], [-246.6, -903]]) };
}

const data = { version: 1, hdv: await hdv(), rumine: await rumine(), stmaire: stMaire(), stlaurent: stLaurent() };
// Notre-Dame du Valentin (w19) is measured by hand (src/world/hero-palud/notredame.js); from here only the merged block it stands in
data.notredame = { block: footprintIds([[-224, -1044], [-219, -1038], [-224, -1034], [-229, -1038]]).sort((a, b) => b.share - a.share)[0]?.id ?? null };
// the Synagogue and the Palais de justice de Montbenon too: the footprints that lie inside the walls of the model
const inside = (F, u0, u1, c0, c1) => footprintIds([[u0, c0], [u1, c0], [u1, c1], [u0, c1]].map(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; })).filter((f) => f.share > 0.8).map((f) => f.id);
data.synagogue = { hide: inside(syFrame(), -9.8, 9.8, -30, 8.5) };
data.justice = { hide: inside(pjFrame(), -30, 30, -27.5, 6) };
data.tribunal = { hide: inside(tfFrame(), -58, 58, -55, 9) };      // report 50: the old building and the two wings of its extension
data.casino = { hide: inside(cmFrame(), -48, 25, -20, 23) };      // public buildings of the centre (w19)
// Towers and fronts of the other churches (w19, src/world/hero-palud/churches.js): the building each belongs to, and for a bell storey the outline of
// its walls just under the eaves, read from the surveyed volume (y: the eaves, wall: its colour in pipeline/buildings/churches.py)
const BELL = { saintpaul: { at: [-1122.8, -1462.7], y: 533.0, r: 5, wall: '#bfb9a9' }, terreaux: { at: [-458.9, -967.0], y: 516.2, r: 3.5, wall: '#bdb8a8' }, chamblandes: { at: [1010.8, 550.6], y: 427.35, r: 2.6, wall: '#dedacf', plaster: true } };
const block = ([x, z]) => {
  const b = fs.readFileSync(new URL('public/data/buildings/footprints.bin.gz', root)), u = b[0] === 0x1f ? zlib.gunzipSync(b) : b;
  return parseFootprints(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)).find((f) => inRing(x, z, f.ring))?.id ?? null;
};
// the Piscine de Mon-Repos (report 49): its tower, and the block it forms in the survey with the car park beside it
{ const F = pmFrame(), p = F(10, 0, 10); data.piscine = { hide: inside(F, -24, -16.5, -25, -15.8), block: block([p[0], p[2]]) }; }
{ const F = moFrame(); data.montchoisi = { hide: [[30, -8], [-8.7, -6]].map(([u, c]) => { const p = F(u, 0, c); return block([p[0], p[2]]); }).filter((i) => i != null) }; }      // (Piscine de Montchoisi: stand and changing rooms are one block, the low annex at the end wall another)
data.ale = { hide: [block(TA.o)].filter((i) => i != null) };
{ const p = cpFrame()(12, 0, -8); data.capitole = { block: block([p[0], p[2]]) }; }      // (the Capitole, the bank and the end of Coop City are one block with the rest of the department store)
{ const p = PH.A.F(17, 0, -8); data.paix = { block: block([p[0], p[2]]) }; }      // (the Hôtel de la Paix is one block with its neighbours)
{ const p = lowsAt(70, 0, -8); data.vaults = { block: block([p[0], p[2]]) }; }      // (the two low houses on the old wall of the museums' square are parts of the block behind them)
{ const p = hlFrame()(4, 0, -4); data.horloge = { block: block([p[0], p[2]]) }; }      // (Place de la Palud 23, the house with the clock)
{ const p = evFrame()(4, 0, -4); data.eveche = { block: block([p[0], p[2]]) }; }      // (the tower and the wing: a part of the merged block of the museum)
{ const F = pvFrame(), at = (u, c) => { const p = F(u, 0, c); return block([p[0], p[2]]); }; data.parlement = { block: at(3, -5), gate: at(-22, -25) }; }      // (the old house on the esplanade; the glazed entrance in the Rue Cité-Devant)
/** Convex hull of [x, z] points, without corners closer than 0.35 m to the last one or on a straight side. */
function hull(p) {
  p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (q) => { const h = []; for (const c of q) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (c[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (c[0] - h.at(-2)[0]) <= 1e-9) h.pop(); h.push(c); } return h.slice(0, -1); };
  return [...half(p), ...half(p.reverse())].filter((c, i, h) => { const q = h[(i + h.length - 1) % h.length]; return Math.hypot(c[0] - q[0], c[1] - q[1]) > 0.35; })
    .filter((c, i, h) => { const a = h.at(i - 1), b = h[(i + 1) % h.length]; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.2; });
}
for (const key of Object.keys(CH)) {
  const b = BELL[key], id = CH[key].o ? null : b ? block(b.at) : null;
  data[key] = key === 'croixouchy' ? { block: block(CH[key].o) } : {};
  if (!b) continue;
  const q = ((await lod2ById([id])).get(id) ?? []).filter((t) => t.kind !== 0).flatMap((t) => t.v).filter((v) => Math.abs(v[1] - b.y) < 0.12 && Math.hypot(v[0] - b.at[0], v[2] - b.at[1]) < b.r);
  if (q.length < 6) { console.warn(key, 'no bell storey in the survey'); continue; }
  data[key] = { ring: hull(q.map((v) => [+v[0].toFixed(2), +v[2].toFixed(2)])), y1: b.y, wall: b.wall, plaster: b.plaster };
}
console.log('churches', JSON.stringify(Object.fromEntries(Object.keys(CH).map((k) => [k, data[k]]))));
data.stmaire.hide = data.stmaire.footprints.filter((f) => f.share > 0.8).map((f) => f.id);
data.stlaurent.hide = data.stlaurent.footprints.filter((f) => f.share > 0.9).map((f) => f.id);
// ids hidden by the layer (ARCHITECTURE §5.6): Rumine's own footprint; the Hôtel de Ville block stays (overlay)
data.rumine.hide = data.rumine.footprints.filter((f) => f.share > 0.95).map((f) => f.id);
data.hdv.hide = data.hdv.footprints.filter((f) => f.share > 0.95).map((f) => f.id);
/** Blocks without a footprint (roofs on posts), under `size` m: [id, x0, x1, z0, z1]. */
async function looseRoofs(size = 25) {
  const raw = zlib.gunzipSync(fs.readFileSync(new URL('public/data/buildings/buildings.bin.gz', root))), head = JSON.parse(raw.subarray(8, 8 + raw.readUInt32LE(4)).toString());
  const known = new Set(parseFootprints(((b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))(zlib.gunzipSync(fs.readFileSync(new URL('public/data/buildings/footprints.bin.gz', root))))).map((f) => f.id));
  const ids = [...new Set(head.chunks.flatMap((c) => (c.bld ?? []).map((b) => b[0])))].filter((id) => !known.has(id));
  return [...await lod2ById(ids)].map(([id, T]) => { const X = T.flatMap((t) => t.v.map((v) => v[0])), Z = T.flatMap((t) => t.v.map((v) => v[2])); return [id, Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)]; }).filter(([, a, b, c, d]) => b - a < size && d - c < size);
}
const LOOSE = await looseRoofs();
// the university hospital: slab, wings and the building on the Rue du Bugnon are one block of the survey; the barrel roofs of the entrance stand on posts
// (the low house at (704, -1317) stands inside the new wing of the children's hospital, its roof came through the new one; the pathology has a second shell without a footprint)
// (over the north end of the children's hospital the survey still has a roof on tall posts from the building site)
{ const id = block([720, -1190]), LARGE = await looseRoofs(35), loose = (x, z) => LARGE.filter(([, a, b, c, d]) => x > a && x < b && z > c && z < d).map((l) => l[0]), over = loose(671, -1250); data.chuv = { hide: [id, ...over] }; data.bugnon44 = { hide: [block([545, -1150])] }; data.maternite = { block: block([700, -1340]) }; const HALLS = await looseRoofs(100); data.instituts = Object.fromEntries(Object.entries(INST).map(([k, h]) => [k, block(h.at)])); data.shells = { pathologie: HALLS.filter(([, a, b, c, d]) => INST.pathologie.at[0] > a && INST.pathologie.at[0] < b && INST.pathologie.at[1] > c && INST.pathologie.at[1] < d).map((l) => l[0]) }; data.nestle = { block: block([760, -1418]) }; data.enfants = { hide: [...new Set([block([594, -1325]), block([704, -1317]), ...loose(592, -1360)])] }; console.log('chuv', data.chuv, data.bugnon44, data.enfants, data.maternite, data.nestle, data.instituts); }
data.ouchy3 = { block: block([9, -232]) }; data.rasude = { deck: 1 }; data.treyblanc = { stair: 1 }; { const [x, z] = DM.at; data.montriond = { hide: [block([x - 1, z - 1]) ?? LOOSE.find(([, a, b, c, d]) => x > a && x < b && z > c && z < d)?.[0]].filter((i) => i != null) }; console.log('montriond', data.montriond); } // Avenue d'Ouchy 6: stands under the terrain, takes nothing away
const LONG = await looseRoofs(50);
/** The block whose surveyed roof lies over a point: its outline may be cut out of the colliders there (collider_patches.json: the court of the Hôtel Alpha-Palmiers, w20). */
async function roofOver([x, z]) {
  const T = await lod2Triangles(x - 40, z - 40, x + 40, z + 40), over = [...new Set(T.map((q) => q.id))].map((id) => [id, topAt(T, x, z, (q) => q.id === id)]).filter(([, y]) => y !== null);
  return over.sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
for (const [k, h] of Object.entries(KNOWN)) { // new fronts on the surveyed volume (w19); the roofs on posts that the survey has where the house gets its real porch go whole
  // (`buried`: a house under a park, without an outline: the largest one round the point)
  const under = h.buried && (await looseRoofs(250)).sort((a, b) => (b[2] - b[1]) * (b[4] - b[3]) - (a[2] - a[1]) * (a[4] - a[3])), ids = [];
  for (const p of h.at()) ids.push(under ? under.find(([, a, b, c, d]) => p[0] > a && p[0] < b && p[1] > c && p[1] < d)?.[0] ?? null : block(p) ?? await roofOver(p));
  data[k] = { blocks: [...new Set(ids)] }; if (data[k].blocks.includes(null)) console.warn(k, 'stands on no surveyed house');
  const over = (h.porches?.() ?? []).map(([x, z]) => [...LOOSE, ...LONG].find(([, a, b, c, d]) => x > a && x < b && z > c && z < d)?.[0]).filter((id) => id != null); if (over.length) data[k].hide = over; // (LONG: canopies along a whole front)
}
fs.mkdirSync(new URL('.', OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(data));
console.log('synagogue', data.synagogue, 'justice', data.justice, 'tribunal', data.tribunal, 'piscine', data.piscine, 'montchoisi', data.montchoisi, 'casino', data.casino, 'capitole', data.capitole, 'paix', data.paix, 'ale', data.ale, 'eveche', data.eveche, 'parlement', data.parlement);
console.log('hdv frame', data.hdv.frame, 'eave', data.hdv.eave, 'ridge', data.hdv.ridge, 'tower', data.hdv.tower, 'roof tris', data.hdv.roof.length / 9, 'fp', JSON.stringify(data.hdv.footprints), 'hide', data.hdv.hide);
console.log('rumine frame', data.rumine.frame, 'terrace', data.rumine.terrace, 'roof tris', data.rumine.roof.length / 9, 'fp', JSON.stringify(data.rumine.footprints), 'hide', data.rumine.hide);
console.log('stmaire', JSON.stringify(data.stmaire));
console.log('stlaurent', JSON.stringify(data.stlaurent));
console.log('new fronts', JSON.stringify(Object.fromEntries(Object.keys(KNOWN).map((k) => [k, [...data[k].blocks, ...(data[k].hide ?? []).map((i) => `roof ${i}`)]]))));
console.log('bytes', fs.statSync(OUT).size);
// A model that does not find its house leaves the surveyed one standing in it (Avenue d'Ouchy 3 in w19: its outline had moved by a metre): say so, and let the step fail
const lost = Object.keys(data).filter((k) => data[k]?.block === null || data[k]?.blocks?.includes(null));
if (lost.length) { console.error('no house at the place given for:', lost.join(', ')); process.exitCode = 1; }
