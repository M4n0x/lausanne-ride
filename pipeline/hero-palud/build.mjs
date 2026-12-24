// hero-palud pipeline: Hôtel de Ville (Place de la Palud) + Palais de Rumine (Place de la Riponne).
// Reads swissBUILDINGS3D LOD2 (public/data/buildings/buildings.bin.gz) and the heightfield, writes
// public/data/hero-palud/palud.json (frames, heights, roof triangles in frame coordinates).
//   node pipeline/hero-palud/build.mjs
import fs from 'node:fs';
import zlib from 'node:zlib';
import { lod2Triangles } from '../heroes/lod2.mjs';
import { wallFacets, triNormal } from '../heroes/facets.mjs';
import { Heightfield } from '../../src/core/heightfield.js';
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

/** Footprint ids (footprints.bin.gz) whose rings lie (mostly) inside a polygon, and the ids touching it. */
function footprintIds(P) {
  let fb = fs.readFileSync(new URL('public/data/buildings/footprints.bin.gz', root));
  if (fb[0] === 0x1f) fb = zlib.gunzipSync(fb);
  const rings = parseFootprints(fb.buffer.slice(fb.byteOffset, fb.byteOffset + fb.byteLength));
  const inside = new Map();
  for (const f of rings) {
    const n = f.ring.length / 2;
    let k = 0;
    for (let i = 0; i < n; i++) if (nearPoly(f.ring[2 * i], f.ring[2 * i + 1], P, 0.8)) k++;
    const e = inside.get(f.id) ?? { in: 0, all: 0 };
    e.in += k; e.all += n;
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
    shell.push(...q.flat());
  }
  // the intruders behind the gallery's back wall (c < −2.95) come back as shell: Sutherland–Hodgman clip
  const CB = -2.95;
  for (const qs of intruders) {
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
  // front of the wings on the Riponne: heading ≈ −66°, the longest such wall
  const fac = F0.filter((g) => Math.abs(g.heading * 180 / Math.PI + 65.6) < 4).sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0))[0];
  const F = frameOf(fac);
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
  return { frame: F, D: 19.8, apse: 3.6, eave: 511.7, ridge: 517.4, gable: 515.1, front: [3.9, 9.4, 2.2], attic: 519.0, dome: 520.5, lantern: 526.1,
    ground: groundRange(F, 0, F.len, -23.4, 0), steps: [r2(hf.getHeight(...fromFrame(F, 6.7, 6))), r2(hf.getHeight(...fromFrame(F, 6.7, 2.6)))],
    footprints: footprintIds([[-244.9, -908], [-223.6, -907.1], [-219.2, -901.9], [-219.5, -896.6], [-224.5, -892.2], [-245.6, -893.2], [-246.6, -897], [-246.6, -903]]) };
}

const data = { version: 1, hdv: await hdv(), rumine: await rumine(), stmaire: stMaire(), stlaurent: stLaurent() };
data.stmaire.hide = data.stmaire.footprints.filter((f) => f.share > 0.8).map((f) => f.id);
data.stlaurent.hide = data.stlaurent.footprints.filter((f) => f.share > 0.9).map((f) => f.id);
// ids hidden by the layer (ARCHITECTURE §5.6): Rumine's own footprint; the Hôtel de Ville block stays (overlay)
data.rumine.hide = data.rumine.footprints.filter((f) => f.share > 0.95).map((f) => f.id);
data.hdv.hide = data.hdv.footprints.filter((f) => f.share > 0.95).map((f) => f.id);
fs.mkdirSync(new URL('.', OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(data));
console.log('hdv frame', data.hdv.frame, 'eave', data.hdv.eave, 'ridge', data.hdv.ridge, 'tower', data.hdv.tower, 'roof tris', data.hdv.roof.length / 9, 'fp', JSON.stringify(data.hdv.footprints), 'hide', data.hdv.hide);
console.log('rumine frame', data.rumine.frame, 'terrace', data.rumine.terrace, 'roof tris', data.rumine.roof.length / 9, 'fp', JSON.stringify(data.rumine.footprints), 'hide', data.rumine.hide);
console.log('stmaire', JSON.stringify(data.stmaire));
console.log('stlaurent', JSON.stringify(data.stlaurent));
console.log('bytes', fs.statSync(OUT).size);
