// hero-ouchy geometry (Node-safe). Input: one building of public/data/hero-ouchy/ouchy.json (pipeline/hero-ouchy).
// buildSteps(b, B, lod) is a generator: it yields between pieces so the layer can spread the work over frames
// (ARCHITECTURE §5.3: never block the main thread > 50 ms). lod 'near' = full detail (windows cut into the
// walls with stone reveals, mouldings, dormers with pinnacles, ivy), 'far' = the LOD2 shell plus flush windows,
// simple dormers, turrets and chimneys.
import { clay, Builder, rgb, mix3, scale3, hash, facetFrame, frame, subtractRects } from './geom.js';
import { avenue, dressAvenue, REGIONS } from './avenue.js';
import { port } from './port.js';
import { dressLake, lakeFront } from './beaurivage.js';
import { dressSquare, squareFront } from './navigation.js';
import { panchaud } from './panchaud.js';
import { chateauStreet, GABLE } from './chateau.js';

// shader codes (materials.js)
export const STONE = { ashlar: 0, rubble: 1, plaster: 2, retaining: 3, trim: 4, rustic: 5, ivy: 6 };
export const ROOF = { tile: 0, slate: 1, zinc: 2, glass: 3, moss: 4 };
export const PATTERNS = ['chevron', 'keep', 'nav', 'navtower', 'plain', 'brown', 'terracotta', 'gate'];
const PAT = Object.fromEntries(PATTERNS.map((p, i) => [p, i]));
/** The clay of each house on the aerial photo of 2023 (w28, test/hero-ouchy.test.js). */
const CLAYS = { angleterre: clay('#a0745b'), annex: clay('#8c6a55') };

/** Real albedo (sRGB picked from the reference photos, converted to linear). */
const C = {
  chateau: rgb('#9b9891'), chateauTrim: rgb('#a8a59d'), keepTrim: rgb('#b8b1a2'), sash: rgb('#837d73'), moss: rgb('#8d8358'), timber: rgb('#5d3226'), plinth: rgb('#98948a'), rubble: rgb('#857e72'), retaining: rgb('#8c9195'),
  plaster: rgb('#b8a88f'), plasterTrim: rgb('#ccc3b2'), rustic: rgb('#b7a78e'), navStone: rgb('#c9c0ae'),
  tile: rgb('#ffffff'), slate: rgb('#8f97a2'), zinc: rgb('#8d959e'), glassRoof: rgb('#3f6b80'),
  frameWhite: rgb('#e8e5de'), frameCream: rgb('#efe8d8'), iron: rgb('#2a2e2c'), verdigris: rgb('#6a9a86'), copper: rgb('#7b5a3a'),
  ivy: rgb('#3b4a26'), brick: rgb('#8d4f3a'), pavFrame: rgb('#2f3b37'), verFrame: rgb('#33403d'), turretCone: rgb('#4c423b'), awning: rgb('#c98a52'), blind: rgb('#d8c9a8'),
  dial: rgb('#efece4'), black: rgb('#141414'), gold: rgb('#b08a3a'),
  // Beau-Rivage: cream Palace wing, white 1861 wing, yellow awnings, dark green rotunda frames, zinc dome
  brWall: rgb('#d0c8b8'), brTrim: rgb('#d8d4ca'), brEast: rgb('#d3d1cb'), brAwning: rgb('#c9a044'), brFrame: rgb('#2f4a3c'),
  // Angleterre / Panchaud: white plaster, grey stone dressings, grey-green louvred shutters
  portWhite: rgb('#d2d0c9'), portYellow: rgb('#c9b78f'), cornerWall: rgb('#d1cbc0'), annexWall: rgb('#cec3a4'),
  portBlue: rgb('#566a7c'), portTeal: rgb('#446b66'), cornerRed: rgb('#84443a'), portTrim: rgb('#b5b2a9'),
  angWall: rgb('#d0cfc9'), angTrim: rgb('#989a96'), angShutter: rgb('#525c59'), panShutter: rgb('#6d7470'),
};

const STYLES = {
  chateau: { wall: C.chateau, trim: C.chateauTrim, frame: C.sash, depth: 0.3, surround: 0.16, frieze: 'corbels' },
  navigation: { wall: C.plaster, trim: C.plasterTrim, frame: C.frameCream, depth: 0.22, surround: 0.14, frieze: 'cornice',
    regionWall: Object.fromEntries(Object.entries(REGIONS).map(([k, v]) => [k, v.wall])), regions: REGIONS },
  beaurivage: { wall: C.brWall, trim: C.brTrim, frame: C.frameWhite, depth: 0.25, surround: 0.13, frieze: 'cornice', roof: 'slate',
    awning: C.brAwning, verFrame: C.brFrame, regionWall: { east: C.brEast, centre: C.brEast } },
  angleterre: { wall: C.angWall, trim: C.angTrim, frame: C.frameWhite, depth: 0.2, surround: 0.15, frieze: 'cornice', shutter: C.angShutter },
  annex: { wall: C.annexWall, trim: C.angTrim, frame: C.frameWhite, depth: 0.18, surround: 0.12, frieze: 'cornice' },
};

const lerp = (a, b, t) => a + (b - a) * t;

const KINDS = ['flat', 'glass', 'tile', 'slate'];
function b64bytes(str) {
  if (typeof Buffer !== 'undefined') { const buf = Buffer.from(str, 'base64'); return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength); }
  const bin = atob(str), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/** Expand the compact data format (version 2) in place: pos → Int16Array (cm), planes → objects. Idempotent. */
export function decodeBuilding(b) {
  if (typeof b.pos === 'string') {
    const bytes = b64bytes(b.pos), copy = new Uint8Array(bytes.length);
    copy.set(bytes);
    b.pos = new Int16Array(copy.buffer);
  }
  if (b.planes.length && Array.isArray(b.planes[0])) {
    b.planes = b.planes.map((q) => ({ n: q.slice(0, 3), dp: q[3], slope: q[4], yE: q[5], yT: q[6], kind: KINDS[q[7]], pat: PATTERNS[q[8]] ?? 'plain',
      fall: q.slice(9, 11), uv: q.length > 11 ? q.slice(11, 15) : null }));
  }
  dressAvenue(b); dressLake(b); dressSquare(b);
  return b;
}

/** Per-building helpers shared by every step. */
function context(b) {
  decodeBuilding(b);
  const o = b.origin;
  const V = (i) => [o[0] + b.pos[3 * i] / 100, o[1] + b.pos[3 * i + 1] / 100, o[2] + b.pos[3 * i + 2] / 100];
  const tris = [];
  for (let t = 0; t < b.tri.length / 3; t++) tris.push({ v: [V(3 * t), V(3 * t + 1), V(3 * t + 2)], kind: b.tri[3 * t], ref: b.tri[3 * t + 1], glazed: b.tri[3 * t + 2] });
  const frames = b.facets.map(facetFrame);
  const S = STYLES[b.key] ?? STYLES.chateau;
  // the surveyed walls stand up to 0.7 m off their facet plane: offset of the wall itself at (u, y), so that windows,
  // surrounds and shutters sit on it (they used to vanish inside the wall, e.g. the whole Angleterre lake front)
  const byFacet = new Map();
  for (const t of tris) {
    const F = t.kind !== 9 && frames[t.ref];
    if (F) (byFacet.get(t.ref) ?? byFacet.set(t.ref, []).get(t.ref)).push(t.v.map((p) => [p[0] * F.tx + p[2] * F.tz, p[1], p[0] * F.nx + p[2] * F.nz - F.d]));
  }
  const wallOff = (fi, u, y) => {
    let best = null;
    for (const [a, c, d] of byFacet.get(fi) ?? []) {
      const det = (c[0] - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (c[1] - a[1]);
      if (Math.abs(det) < 1e-6) continue;
      const l1 = ((u - a[0]) * (d[1] - a[1]) - (d[0] - a[0]) * (y - a[1])) / det, l2 = ((c[0] - a[0]) * (y - a[1]) - (u - a[0]) * (c[1] - a[1])) / det;
      if (l1 < -1e-4 || l2 < -1e-4 || l1 + l2 > 1.0001) continue;
      const o = a[2] + l1 * (c[2] - a[2]) + l2 * (d[2] - a[2]);
      if (best === null || o > best) best = o;
    }
    return best ?? 0;
  };
  const planeY = (pi, x, z) => { const p = b.planes[pi]; return (p.dp - p.n[0] * x - p.n[2] * z) / p.n[1]; };
  return { tris, frames, S, planeY, wallOff };
}

// ------------------------------------------------------------------------------------------ shell
function wallKindCol(b, kind, S, region) {
  if (kind === 1) return [STONE.rubble, C.rubble];
  if (kind === 2) return [STONE.plaster, S.regionWall?.[region] ?? S.wall];
  if (kind === 3) return [STONE.retaining, C.retaining];
  return [STONE.ashlar, S.wall];
}

/** The feet of the gable on the street, at its two sides: [x, z] each. */
function gableEnds() {
  const { a, b, u, hw } = GABLE, L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [-1, 1].map((s) => [a[0] + (b[0] - a[0]) * (u + s * hw) / L, a[1] + (b[1] - a[1]) * (u + s * hw) / L]);
}
/** Flat convex polygon in space less a rectangle of its projection `to2(p)`. */
function cutFlat(v, to2, rect) {
  const q = v.map(to2);
  if (Math.max(...q.map((p) => p[0])) <= rect[0] || Math.min(...q.map((p) => p[0])) >= rect[1] || Math.max(...q.map((p) => p[1])) <= rect[2] || Math.min(...q.map((p) => p[1])) >= rect[3]) return [v];
  const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
  if (Math.abs(det) < 1e-6) return [v];
  return subtractRects(q, [rect]).map((pc) => pc.map((p) => {
    const l1 = ((p[0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (p[1] - q[0][1])) / det, l2 = ((q[1][0] - q[0][0]) * (p[1] - q[0][1]) - (p[0] - q[0][0]) * (q[1][1] - q[0][1])) / det;
    return [0, 1, 2].map((k) => (1 - l1 - l2) * v[0][k] + l1 * v[1][k] + l2 * v[2][k]);
  }));
}

function* shell(B, b, X, near) {
  const holes = new Map();
  if (near) for (const w of b.windows) {
    const [fi, u, sill, wd, h, type] = w;
    const head = sill + h + (type === 'arch' || type === 'arcade' ? 0 : 0);
    (holes.get(fi) ?? holes.set(fi, []).get(fi)).push([u - wd / 2, u + wd / 2, sill, head]);
  }
  // skirts: a free bottom edge of a wall (an edge no other triangle shares, the triangle above it) that stops
  // above the ground gets a wall strip down to 0.6 m under the facet's lowest ground, set 3 cm behind the face,
  // so sloping ground and terrace walls never show a slot under the building
  const ek = (p, q) => { const a = p.map((v) => v.toFixed(2)).join(), c = q.map((v) => v.toFixed(2)).join(); return a < c ? a + '|' + c : c + '|' + a; };
  const edges = new Map();
  for (const t of X.tris) for (let i = 0; i < 3; i++) { const k = ek(t.v[i], t.v[(i + 1) % 3]); edges.set(k, (edges.get(k) ?? 0) + 1); }
  const skirt = (t, f, F) => {
    for (let i = 0; i < 3; i++) {
      const p = t.v[i], q = t.v[(i + 1) % 3], r = t.v[(i + 2) % 3];
      const lo = Math.min(p[1], q[1]);
      if (Math.abs(p[1] - q[1]) > 0.08 || r[1] < Math.max(p[1], q[1]) + 0.3) continue;
      if (lo < f.g + 0.05 || lo > f.g + 5 || edges.get(ek(p, q)) !== 1) continue;
      const y = f.g - 0.6, ix = -F.N[0] * 0.03, iz = -F.N[2] * 0.03;
      const a = [p[0] + ix, p[1], p[2] + iz], b2 = [q[0] + ix, q[1], q[2] + iz];
      B.quad(a, b2, [b2[0], y, b2[2]], [a[0], y, a[2]], F.N);
    }
  };
  // the eaves of the castle do not run on in front of its stone dormers and its gable: [frame, u0, u1]
  const breaks = b.key !== 'chateau' ? [] : b.dormers.filter((d) => d[6] === 'gothic').map((d) => [X.frames[d[0]], d[1] - d[3] / 2, d[1] + d[3] / 2]);
  if (breaks.length) { const [p, q] = gableEnds(), F = X.frames.find((f) => f.nz < -0.9 && [p, q].every(([x, z]) => Math.abs(x * f.nx + z * f.nz - f.d) < 0.3)); if (F) breaks.push([F, ...[p, q].map(([x, z]) => x * F.tx + z * F.tz).sort((a, c) => a - c)]); }
  let n = 0;
  for (const t of X.tris) {
    if (t.kind === 9) { // roof
      const P = b.planes[t.ref];
      const castle = b.key === 'chateau'; // its verandas have glass walls, but sheet roofs
      const kind = P.kind === 'glass' && !castle ? ROOF.glass : P.kind === 'flat' || P.kind === 'glass' ? ROOF.zinc : P.kind === 'slate' ? ROOF.slate : ROOF.tile;
      const plain = (P.pat === 'plain' && !castle) || P.pat === 'terracotta';
      const col = kind === ROOF.glass ? C.glassRoof : kind === ROOF.zinc ? C.zinc : kind === ROOF.slate ? C.slate : plain ? (P.clay ? clay(P.clay) : CLAYS[b.key] ?? C.tile) : C.tile;
      const low = castle && P.pat === 'chevron' && P.yT < 389.7; // the short slopes carry their zigzag lower down
      if (castle && kind === ROOF.zinc && Math.abs(P.yE - 378.88) < 0.1) B.set('roof', C.moss, ROOF.moss, 0); // the planted roof of the entrance hall
      else B.set('roof', col, kind, plain ? PAT.terracotta : low ? PAT.gate : PAT[P.pat] ?? 4);
      const fx = P.fall[0], fz = P.fall[1];
      // the keep's roof is steeper above its kick: count the tile rows on from the lower part (47 rows), one pattern
      const v0 = P.pat === 'keep' && P.yE > 405 ? 47 * 0.125 : (castle && b.kicks?.find(([y]) => Math.abs(P.yE - y) < 0.1)?.[1]) || 0;
      const [sx, sz, yE, sinS] = P.uv ?? [-fz, fx, P.yE, Math.sin((P.slope * Math.PI) / 180) || 1]; // strike (along the eave)
      B.uvf = P.slope < 10 ? (p) => [p[0] * -fz + p[2] * fx, -(p[0] * fx + p[2] * fz)] : (p) => [p[0] * sx + p[2] * sz, v0 + (p[1] - yE) / sinS];
      const br = breaks.filter(([F]) => F.nx * fx + F.nz * fz > 0.9);
      let pieces = [t.v];
      for (const [F, u0, u1] of br) pieces = pieces.flatMap((v) => cutFlat(v, (p) => [p[0] * F.tx + p[2] * F.tz, p[0] * F.nx + p[2] * F.nz - F.d], [u0, u1, -0.03, 0.8]));
      for (const v of pieces) B.poly(v, [0, 1, 0]);
      B.uvf = null;
    } else {
      const f = b.facets[t.ref];
      if (f && f.glazed) continue; // replaced by the glazing
      const [kind, col] = wallKindCol(b, t.kind, X.S, f?.r);
      B.set('stone', col, kind);
      const F = f ? X.frames[t.ref] : null;
      if (F) B.uvf = (p) => [p[0] * F.tx + p[2] * F.tz, p[1]];
      if (F) skirt(t, f, F);
      const hs = F && holes.get(t.ref);
      if (hs) {
        // cut the window openings: work in (u, y), map back with the triangle's barycentrics
        const q = t.v.map((p) => [p[0] * F.tx + p[2] * F.tz, p[1]]);
        const det = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
        if (Math.abs(det) > 1e-4) {
          const pieces = subtractRects(q, hs);
          const to3 = (p) => {
            const l1 = ((p[0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (p[1] - q[0][1])) / det;
            const l2 = ((q[1][0] - q[0][0]) * (p[1] - q[0][1]) - (p[0] - q[0][0]) * (q[1][1] - q[0][1])) / det;
            const l0 = 1 - l1 - l2;
            return [0, 1, 2].map((k) => l0 * t.v[0][k] + l1 * t.v[1][k] + l2 * t.v[2][k]);
          };
          for (const pc of pieces) B.poly(pc.map(to3), F.N);
          B.uvf = null;
          if (++n % 200 === 0) yield;
          continue;
        }
      }
      B.tri(t.v[0], t.v[1], t.v[2], F ? F.N : null);
      B.uvf = null;
    }
    if (++n % 400 === 0) yield;
  }
}

// ------------------------------------------------------------------------------------------ windows
function archPts(u, spring, r, seg, sign = 1) { // semicircle from left to right
  const pts = [];
  for (let i = 0; i <= seg; i++) { const a = Math.PI - (Math.PI * i) / seg; pts.push([u + r * Math.cos(a), spring + sign * r * Math.sin(a)]); }
  return pts;
}

function* windows(B, b, X, near) {
  let n = 0;
  for (const w of b.windows) {
    const [fi, u, sill, wd, h, type, flags] = w;
    const S = X.S.regions?.[b.facets[fi].r] ?? X.S;
    const F = X.frames[fi];
    const off = X.wallOff(fi, u, sill + h / 2);
    const P = (a, y, c = 0) => F.P(a, y, c + off), N = F.N, T = F.T;
    const head = sill + h, hw = wd / 2;
    const arch = type === 'arch' || type === 'arcade';
    const spring = arch ? head - hw : head;
    const rnd = hash(fi * 131 + Math.round(u * 10), Math.round(sill * 10));
    const isKeep = b.facets[fi].r === 'keep';
    const depth = type === 'slit' ? 0.55 : type === 'arcade' ? 0.45 : isKeep ? 0.6 : S.depth;
    const light = isKeep && b.key === 'chateau'; // the arcaded triplets under the keep's eaves are dressed in pale stone, and so are its other openings
    const stoneTrim = isKeep ? (light ? C.keepTrim : C.rubble) : S.trim;
    // glass (curtains / dark interiors vary per window)
    const glassCol = flags & 16 ? rgb('#3a352d', 0.35) : rgb('#20262b', 0.5 + rnd * 0.4); // (rooms and curtains: hero-palud/glass.js)
    const room = type === 'slit' || isKeep || rnd < 0.45 ? 0 : 1; // hero-palud/glass.js: 0 a dim room, 1 perhaps curtains
    if (!near) {
      // flush dark pane with a light surround, 3 cm proud
      B.set('glass', glassCol, room);
      const pts = arch ? [[u - hw, sill], [u + hw, sill], [u + hw, spring], ...archPts(u, spring, hw, 4).reverse().slice(1, -1), [u - hw, spring]] : [[u - hw, sill], [u + hw, sill], [u + hw, head], [u - hw, head]];
      B.poly(pts.map(([a, y]) => P(a, y, 0.04)), N);
      if (++n % 150 === 0) yield;
      continue;
    }
    const gd = depth - 0.07; // glass plane depth (behind the frame)
    // reveals (jambs, sill top, soffit / arch)
    B.set('stone', stoneTrim, isKeep && !light ? STONE.rubble : STONE.trim);
    B.quad(P(u - hw, sill, 0), P(u - hw, sill, -depth), P(u - hw, spring, -depth), P(u - hw, spring, 0), T);
    B.quad(P(u + hw, sill, 0), P(u + hw, spring, 0), P(u + hw, spring, -depth), P(u + hw, sill, -depth), [-T[0], 0, -T[2]]);
    B.quad(P(u - hw, sill, 0), P(u + hw, sill, 0), P(u + hw, sill, -depth), P(u - hw, sill, -depth), [0, 1, 0]);
    if (arch) {
      const a = archPts(u, spring, hw, 8);
      for (let i = 0; i < a.length - 1; i++) {
        const p = a[i], q = a[i + 1], mu = (p[0] + q[0]) / 2 - u, my = (p[1] + q[1]) / 2 - spring;
        B.quad(P(p[0], p[1], 0), P(q[0], q[1], 0), P(q[0], q[1], -depth), P(p[0], p[1], -depth), [-T[0] * mu, -my, -T[2] * mu]);
      }
      // spandrels: wall between the arch and the rectangular hole
      B.set('stone', isKeep ? C.rubble : S.regionWall?.[b.facets[fi].r] ?? S.wall, isKeep ? STONE.rubble : b.key === 'chateau' ? STONE.ashlar : STONE.plaster);
      B.uvf = (p) => [p[0] * F.tx + p[2] * F.tz, p[1]];
      for (const side of [-1, 1]) {
        const corner = P(u + side * hw, head, 0);
        const arc = a.filter((p) => (p[0] - u) * side >= -1e-6);
        for (let i = 0; i < arc.length - 1; i++) B.tri(corner, P(arc[i][0], arc[i][1], 0), P(arc[i + 1][0], arc[i + 1][1], 0), N);
      }
      B.uvf = null;
    } else {
      B.quad(P(u - hw, head, 0), P(u - hw, head, -depth), P(u + hw, head, -depth), P(u + hw, head, 0), [0, -1, 0]);
    }
    // glass
    B.set('glass', glassCol, room);
    const gpts = arch ? [[u - hw, sill], [u + hw, sill], ...archPts(u, spring, hw, 8).reverse()] : [[u - hw, sill], [u + hw, sill], [u + hw, head], [u - hw, head]];
    B.poly(gpts.map(([a, y]) => P(a, y, -gd)), N);
    // frames (painted): perimeter + mullion / transom
    const fr = flags & 16 ? null : type === 'arcade' ? C.iron : isKeep ? C.iron : S.frame;
    if (fr) B.set('paint', fr, 0);
    const fw = type === 'arcade' ? 0.09 : 0.065, fd0 = -gd - 0.02, fd1 = -gd + 0.05;
    const Fr = (a, y, c) => P(a, y, c);
    const top = arch ? spring : head;
    if (fr) B.box(Fr, u - hw, u - hw + fw, sill, top, fd0, fd1, ['c0', 'a0', 'b0']), B.box(Fr, u + hw - fw, u + hw, sill, top, fd0, fd1, ['c0', 'a1', 'b0']);
    if (fr) B.box(Fr, u - hw, u + hw, sill, sill + fw, fd0, fd1, ['c0', 'b0', 'a0', 'a1']);
    if (fr && !arch) B.box(Fr, u - hw, u + hw, head - fw, head, fd0, fd1, ['c0', 'b1', 'a0', 'a1']);
    if (fr && type !== 'slit') {
      B.box(Fr, u - 0.03, u + 0.03, sill, top, fd0, fd1 + 0.01, ['c0', 'b0', 'b1']); // central mullion (casement meeting stiles)
      const tr = arch ? spring : sill + h * 0.72;
      if (type === 'cross' || type === 'arcade' || h > 1.9) B.box(Fr, u - hw, u + hw, tr - 0.04, tr + 0.04, fd0, fd1 + 0.01, ['c0', 'a0', 'a1']);
      if (type === 'arcade') for (const du of [-hw / 2, hw / 2]) B.box(Fr, u + du - 0.03, u + du + 0.03, sill, spring, fd0, fd1);
    }
    if (flags & 16) { // open loggia: dark interior behind two columns, balustrade
      B.set('stone', S.trim, STONE.trim);
      const c0 = P(u, 0, -0.25);
      for (const du of [-wd / 4, wd / 4]) {
        const c = [c0[0] + T[0] * du, 0, c0[2] + T[2] * du];
        B.cyl(c[0], c[2], sill, spring - 0.3, 0.17, 0.15, near ? 12 : 6);
        B.box((a, y, cc) => [c[0] + a, y, c[2] + cc], -0.24, 0.24, spring - 0.3, spring, -0.24, 0.24);
        B.box((a, y, cc) => [c[0] + a, y, c[2] + cc], -0.24, 0.24, sill, sill + 0.3, -0.24, 0.24);
      }
      B.box(Fr, u - hw, u + hw, sill, sill + 1.0, -0.12, 0.02);
      B.box(Fr, u - hw - 0.2, u + hw + 0.2, sill - 0.2, sill, -0.3, 0.45, ['c0']);
    }
    // shutters / blinds (Navigation): fabric blinds partly lowered
    if (flags & 2 && rnd > 0.45) {
      const drop = lerp(0.25, 0.75, hash(rnd * 1e6 | 0, 3)) * h;
      B.set('paint', S.awning ?? (rnd > 0.75 ? C.awning : C.blind), 0);
      B.box(Fr, u - hw + 0.02, u + hw - 0.02, head - drop, head, -0.12, -0.08);
    }
    // louvred shutters folded back against the wall (flag 32)
    if (flags & 32) {
      B.set('paint', S.shutter ?? C.angShutter, 0);
      const sh = h * (arch ? 0.8 : 1), sw2 = hw * 0.98, so2 = S.surround + 0.02;
      for (const s of [-1, 1]) {
        const a0 = s < 0 ? u - hw - so2 - sw2 : u + hw + so2, a1 = a0 + sw2;
        B.box(Fr, a0, a1, sill, sill + sh, 0.02, near ? 0.06 : 0.04, ['c0']);
        if (near) for (let y = sill + 0.12; y < sill + sh - 0.08; y += 0.2) B.quad(P(a0 + 0.05, y, 0.07), P(a1 - 0.05, y, 0.07), P(a1 - 0.05, y + 0.04, 0.08), P(a0 + 0.05, y + 0.04, 0.08), N);
      }
    }
    // stone surround, sill, hood mould
    B.set('stone', stoneTrim, isKeep && !light ? STONE.rubble : STONE.trim);
    const sw = isKeep ? 0.2 : type === 'slit' ? 0.12 : S.surround, so = 0.05;
    if (type !== 'arcade') {
      B.box(Fr, u - hw - sw, u - hw, sill, spring, 0, so, ['c0']);
      B.box(Fr, u + hw, u + hw + sw, sill, spring, 0, so, ['c0']);
      if (!arch) B.box(Fr, u - hw - sw, u + hw + sw, head, head + sw, 0, so, ['c0']);
      // sill: projecting slab
      B.box(Fr, u - hw - sw - 0.05, u + hw + sw + 0.05, sill - 0.14, sill, -0.02, 0.1, ['c0']);
    }
    if (arch) { // archivolt: voussoir ring
      const a0 = archPts(u, spring, hw, 10), a1 = archPts(u, spring, hw + (type === 'arcade' ? 0.35 : sw), 10);
      const out = type === 'arcade' ? 0.03 : so;
      for (let i = 0; i < a0.length - 1; i++) {
        B.quad(P(a0[i][0], a0[i][1], out), P(a1[i][0], a1[i][1], out), P(a1[i + 1][0], a1[i + 1][1], out), P(a0[i + 1][0], a0[i + 1][1], out), N);
        const mu = (a1[i][0] + a1[i + 1][0]) / 2 - u, my = (a1[i][1] + a1[i + 1][1]) / 2 - spring;
        B.quad(P(a1[i][0], a1[i][1], 0), P(a1[i + 1][0], a1[i + 1][1], 0), P(a1[i + 1][0], a1[i + 1][1], out), P(a1[i][0], a1[i][1], out), [T[0] * mu, my, T[2] * mu]);
      }
      // keystone
      B.box(Fr, u - 0.13, u + 0.13, head - 0.05, head + (type === 'arcade' ? 0.45 : sw + 0.12), 0, out + 0.04, ['c0']);
    }
    if (flags & 1 && !arch) { // label (hood) mould with short drops
      const e = 0.14, hh = 0.13;
      B.box(Fr, u - hw - sw - e, u + hw + sw + e, head + sw, head + sw + hh, 0, 0.12, ['c0']);
      for (const s of [-1, 1]) {
        const a = u + s * (hw + sw + e);
        B.box(Fr, Math.min(a, a - s * 0.13), Math.max(a, a - s * 0.13), head + sw - 0.35, head + sw, 0, 0.1, ['c0']);
      }
    }
    // balcony (flag 4): slab + wrought-iron railing
    if (flags & 4 && (flags & 64 || rnd > 0.35)) {
      const bw = hw + 0.35, bd = 0.62;
      B.set('stone', S.trim, STONE.trim);
      B.box(Fr, u - bw, u + bw, sill - 0.18, sill, 0, bd, ['c0']);
      B.set('paint', C.iron, 0);
      B.box(Fr, u - bw, u + bw, sill + 0.95, sill + 1.0, bd - 0.06, bd - 0.01, ['b0']);
      for (const s of [-1, 1]) B.box(Fr, s < 0 ? u - bw : u + bw - 0.04, s < 0 ? u - bw + 0.04 : u + bw, sill, sill + 0.95, 0, bd - 0.01, ['c0', 'b0', 'b1']);
      for (let a = u - bw + 0.14; a < u + bw - 0.08; a += 0.19) B.quad(P(a - 0.013, sill, bd - 0.035), P(a + 0.013, sill, bd - 0.035), P(a + 0.013, sill + 0.95, bd - 0.035), P(a - 0.013, sill + 0.95, bd - 0.035), N);
    }
    if (++n % 25 === 0) yield;
  }
}

// ------------------------------------------------------------------------------------------ courses
function* courses(B, b, X, near) {
  let n = 0;
  for (const c of b.courses) {
    const [fi, ua, ub, y, h, type] = c;
    const S = X.S.regions?.[b.facets[fi].r] ?? X.S;
    const F = X.frames[fi], ym = y - h / 2;
    const off = Math.max(0, X.wallOff(fi, lerp(ua, ub, 0.05), ym), X.wallOff(fi, (ua + ub) / 2, ym), X.wallOff(fi, lerp(ua, ub, 0.95), ym));
    const P = (a, yy, c = 0) => F.P(a, yy, c === 0 ? 0 : c + off);
    const isKeep = b.facets[fi].r === 'keep';
    if (type === 'course') {
      B.set('stone', isKeep ? C.rubble : S.trim, isKeep ? STONE.rubble : STONE.trim);
      B.box(P, ua, ub, y - h, y, 0, near ? 0.09 : 0.06, ['c0']);
      if (near) B.box(P, ua, ub, y - h - 0.05, y - h, 0, 0.04, ['c0', 'b1']);
    } else if (type === 'plinth') {
      B.set('stone', b.key === 'navigation' ? C.rustic : C.plinth, b.key === 'navigation' ? STONE.rustic : STONE.ashlar);
      B.box(P, ua, ub, y - h, y, 0, 0.06, ['c0']);
      if (near) B.box(P, ua, ub, y - 0.1, y, 0, 0.1, ['c0']);
    } else if (type === 'frieze' || type === 'machi') {
      // neo-Gothic corbel table: projecting cornice on a row of corbels (machicolation-like on the keep)
      const mat = isKeep ? C.keepTrim : S.trim, kind = STONE.trim;
      B.set('stone', mat, kind);
      const proj = type === 'machi' ? 0.3 : 0.3;
      B.box(P, ua - proj, ub + proj, y - 0.22, y, 0, proj, ['c0']);
      if (near) {
        B.box(P, ua - proj * 0.6, ub + proj * 0.6, y - 0.34, y - 0.22, 0, proj * 0.65, ['c0']);
        const step = type === 'machi' ? 0.62 : 0.62, cw = type === 'machi' ? 0.17 : 0.2;
        const ch = h - 0.34;
        const k = Math.max(1, Math.round((ub - ua - 0.2) / step));
        const st = (ub - ua - 0.2) / k;
        for (let i = 0; i <= k; i++) {
          const a = ua + 0.1 + i * st;
          // corbel: three stepped blocks, deepest at the top
          for (let s = 0; s < 3; s++) {
            const y1 = y - 0.34 - (ch * s) / 3, y0 = y - 0.34 - (ch * (s + 1)) / 3;
            B.box(P, a - cw / 2, a + cw / 2, y0, y1, 0, proj * 0.65 * (1 - s * 0.28), ['c0']);
          }
        }
        if (type === 'machi') B.box(P, ua, ub, y - h - 0.12, y - h, 0, 0.05, ['c0']);
      } else B.box(P, ua, ub, y - h, y - 0.22, 0, proj * 0.45, ['c0']);
    } else if (type === 'eave') { // plain moulded cornice with its gutter, broken by the stone dormers and the gable (houses on the street)
      const cut = b.dormers.filter((d) => d[0] === fi && d[6] === 'gothic').map((d) => [d[1] - d[3] / 2 - 0.12, d[1] + d[3] / 2 + 0.12]);
      const gu = gableEnds();
      if (gu.every(([x, z]) => Math.abs(x * F.nx + z * F.nz - F.d) < 0.3)) cut.push(gu.map(([x, z]) => x * F.tx + z * F.tz).sort((p, q) => p - q));
      let from = ua - 0.28;
      for (const [p, q] of [...cut.sort((p, q) => p[0] - q[0]), [ub + 0.28, 0]]) {
        if (p - from > 0.05) {
          B.set('stone', S.trim, STONE.trim); B.box(P, from, p, y - 0.2, y - 0.02, 0, 0.28, ['c0']); B.box(P, from, p, y - h, y - 0.2, 0, 0.13, ['c0', 'b1']);
          if (h > 0.3) { B.set('paint', C.sash, 0); B.box(P, from, p, y - 0.02, y + 0.09, 0.16, 0.32, ['b0']); }
        }
        from = q;
      }
    } else if (type === 'quoin') {
      // dressed-stone corner chain: alternating long and short blocks, proud of the plaster
      B.set('stone', S.trim, STONE.trim);
      const y0 = y - h, w = ub - ua;
      if (!near) B.box(P, ua, ub, y0, y, 0, 0.05, ['c0']);
      else {
        let k = 0;
        for (let yy = y0; yy < y - 0.05; yy += 0.42, k++) {
          const y1 = Math.min(y, yy + 0.38), long = k % 2 === 0;
          const atStart = Math.abs(ua - b.facets[fi].u[0]) < 0.05;
          const a0 = atStart ? ua : long ? ua : ua + w * 0.35, a1 = atStart ? (long ? ub : ub - w * 0.35) : ub;
          B.box(P, a0, a1, yy, y1, 0, 0.05, ['c0']);
        }
      }
    } else if (type === 'cornice') {
      // Belle Époque cornice: architrave, frieze, modillions, corona
      B.set('stone', S.trim, STONE.trim);
      B.box(P, ua, ub, y - 0.22, y, 0, 0.55, ['c0']);
      B.box(P, ua, ub, y - 0.34, y - 0.22, 0, 0.32, ['c0']);
      B.box(P, ua, ub, y - h, y - h + 0.16, 0, 0.1, ['c0']);
      if (near) {
        const k = Math.max(1, Math.round((ub - ua) / 0.75));
        for (let i = 0; i <= k; i++) {
          const a = ua + ((ub - ua) * i) / k;
          B.box(P, a - 0.08, a + 0.08, y - 0.62, y - 0.34, 0, 0.32, ['c0']);
        }
      }
    }
    if (++n % 20 === 0) yield;
  }
}

// ------------------------------------------------------------------------------------------ glazing (verandas)
function* glazing(B, b, X, near) {
  for (const [fi, f] of b.facets.entries()) {
    if (!f.glazed) continue;
    const F = X.frames[fi], P = F.P, N = F.N;
    const [u0, u1] = f.u, top = f.y[1], g = Math.max(f.g, f.y[0]);
    const tall = top - g > 5;
    const yStone = tall ? top - 4.3 : g + 0.45; // the winter garden is one storey, on a high stone base
    B.set('stone', C.retaining, STONE.retaining);
    B.uvf = (p) => [p[0] * F.tx + p[2] * F.tz, p[1]];
    B.quad(P(u0, f.y[0], 0), P(u0, yStone, 0), P(u1, yStone, 0), P(u1, f.y[0], 0), N);
    B.uvf = null;
    B.box(P, u0, u1, yStone - 0.12, yStone, 0, 0.12, ['c0']);
    const yG0 = yStone, yG1 = top - 0.38;
    B.set('glass', rgb('#4a5458', 0.55), 0);
    B.quad(P(u0, yG0, -0.05), P(u0, yG1, -0.05), P(u1, yG1, -0.05), P(u1, yG0, -0.05), N);
    B.set('paint', X.S.verFrame ?? C.verFrame, 0);
    B.box(P, u0, u1, yG1, top, 0, 0.12); // fascia
    B.box(P, u0, u1, yG0 - 0.08, yG0, -0.05, 0.04);
    const k = Math.max(1, Math.round((u1 - u0) / 1.15));
    for (let i = 0; i <= k; i++) {
      const a = u0 + ((u1 - u0) * i) / k;
      B.box(P, a - 0.05, a + 0.05, yG0, yG1, -0.05, near ? 0.05 : 0.02);
    }
    if (near) {
      B.box(P, u0, u1, lerp(yG0, yG1, 0.6) - 0.04, lerp(yG0, yG1, 0.6) + 0.04, -0.05, 0.03);
      if (tall) { // the upper third is divided into small panes
        for (const t of [0.73, 0.86]) B.box(P, u0, u1, lerp(yG0, yG1, t) - 0.018, lerp(yG0, yG1, t) + 0.018, -0.05, 0.0, ['c0']);
        for (let i = 0; i < k; i++) for (const s of [1 / 3, 2 / 3]) { const a = u0 + ((u1 - u0) * (i + s)) / k; B.box(P, a - 0.015, a + 0.015, lerp(yG0, yG1, 0.6), yG1, -0.05, 0.0, ['c0', 'b0', 'b1']); }
      }
    }
    yield;
  }
}

// ------------------------------------------------------------------------------------------ pavilions (glass veranda)
function* pavilions(B, b, X, near) {
  for (const pv of b.pavilions ?? []) {
    const pts = pv.poly;
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cz = pts.reduce((s, p) => s + p[1], 0) / pts.length;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], c = pts[(i + 1) % pts.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]), tx = (c[0] - a[0]) / L, tz = (c[1] - a[1]) / L;
      let nx = tz, nz = -tx;
      if ((a[0] + c[0]) / 2 - cx) { if (nx * ((a[0] + c[0]) / 2 - cx) + nz * ((a[1] + c[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; } }
      const F = frame([a[0], 0, a[1]], tx, tz, nx, nz);
      if (i === (pv.wallSide ?? -1)) continue;
      // raised terrace: retaining wall (grey limestone) and a clipped hedge along its edge
      B.set('stone', C.retaining, STONE.retaining);
      B.uvf = (p) => [p[0] * tx + p[2] * tz, p[1]];
      B.box(F, -0.6, L + 0.6, pv.y0 - 3.0, pv.y0, 0.15, 0.6, ['c0']);
      B.uvf = null;
      B.set('stone', C.retaining, STONE.trim);
      B.box(F, -0.65, L + 0.65, pv.y0, pv.y0 + 0.12, 0.1, 0.65);
      B.set('stone', rgb('#33421f'), STONE.ivy);
      B.box(F, 0.2, L - 0.2, pv.y0 + 0.12, pv.y0 + 1.1, 0.05, 0.6);
      B.set('glass', rgb('#1b2227', 0.8), 0);
      B.quad(F(0, pv.y0 + 0.5, -0.03), F(L, pv.y0 + 0.5, -0.03), F(L, pv.y1 - 0.4, -0.03), F(0, pv.y1 - 0.4, -0.03), [nx, 0, nz]);
      B.set('paint', C.pavFrame, 0);
      B.box(F, 0, L, pv.y0, pv.y0 + 0.5, -0.06, 0.03);
      B.box(F, 0, L, pv.y1 - 0.4, pv.y1, -0.06, 0.1);
      const k = Math.max(1, Math.round(L / 1.1));
      for (let j = 0; j <= k; j++) B.box(F, (L * j) / k - 0.05, (L * j) / k + 0.05, pv.y0 + 0.5, pv.y1 - 0.4, -0.05, 0.03);
      if (near) {
        B.box(F, 0, L, pv.y1 - 1.25, pv.y1 - 1.18, -0.05, 0.02);
        // cast-iron cresting brackets under the fascia
        for (let j = 0; j < k; j++) B.box(F, (L * (j + 0.5)) / k - 0.25, (L * (j + 0.5)) / k + 0.25, pv.y1 - 0.55, pv.y1 - 0.4, -0.03, 0.02);
      }
    }
    // low hipped zinc roof
    B.set('roof', C.zinc, ROOF.zinc, 0);
    const apexY = pv.roof, inset = 0.35;
    const ridge = [lerp(pts[0][0], pts[2][0], 0.5), lerp(pts[0][1], pts[2][1], 0.5)];
    const r0 = [lerp(pts[0][0], pts[3][0], 0.5) * 0.7 + ridge[0] * 0.3, lerp(pts[0][1], pts[3][1], 0.5) * 0.7 + ridge[1] * 0.3];
    const r1 = [lerp(pts[1][0], pts[2][0], 0.5) * 0.7 + ridge[0] * 0.3, lerp(pts[1][1], pts[2][1], 0.5) * 0.7 + ridge[1] * 0.3];
    const ex = pts.map((p) => [p[0] + (p[0] - cx) * 0.06, pv.y1, p[1] + (p[1] - cz) * 0.06]);
    const R0 = [r0[0], apexY, r0[1]], R1 = [r1[0], apexY, r1[1]];
    B.uvf = (p) => [p[0], p[2]];
    B.quad(ex[0], ex[1], R1, R0, [0, 1, 0]); B.quad(ex[2], ex[3], R0, R1, [0, 1, 0]);
    B.tri(ex[1], ex[2], R1, [0, 1, 0]); B.tri(ex[3], ex[0], R0, [0, 1, 0]);
    B.uvf = null;
    void inset;
    yield;
  }
}

// ------------------------------------------------------------------------------------------ dormers
function* dormers(B, b, X, near) {
  const S = X.S;
  let n = 0;
  for (const d of b.dormers) {
    const [fi, u, yb, w, h, pi, style, win, set] = d;
    const F = X.frames[fi], P = F.P, N = F.N;
    const gothic = style === 'gothic';
    const timber = style === 'timber', o = set ?? (gothic ? 0 : timber ? -0.45 : -0.55); // front face offset (mansard dormers stand on the brisis)
    const roofAt = (s) => { const p = P(u, 0, -s); return X.planeY(pi, p[0], p[2]); };
    const r0 = roofAt(-o), g1 = roofAt(-o + 1) - r0; // roof height at the front, rise per metre inward
    if (!(g1 > 0.2)) continue;
    const sAt = (y) => -o + (y - r0) / g1; // inward distance where the roof reaches y
    const hw = w / 2, ye = yb + h, ya = ye + hw * (gothic || timber ? 1.6 : 0.62);
    const ybot = Math.min(r0, yb) - 0.3;
    const wallCol = timber ? C.timber : gothic ? S.wall : S.trim, wallKind = gothic ? STONE.ashlar : STONE.trim;
    // front wall with the window opening
    const ww = Math.min(win, w - 0.5) / 2, wy0 = Math.max(yb, r0) + 0.35, wy1 = ye - 0.3;
    const th = 0.3;
    B.set('stone', wallCol, wallKind);
    const Fr = (a, y, c) => P(a, y, c);
    if (near) {
      B.box(Fr, u - hw, u - ww, ybot, ye, o - th, o); B.box(Fr, u + ww, u + hw, ybot, ye, o - th, o);
      B.box(Fr, u - ww, u + ww, ybot, wy0, o - th, o); B.box(Fr, u - ww, u + ww, wy1, ye, o - th, o);
      // window
      B.set('glass', rgb('#1f252a', 0.6 + 0.3 * hash(fi, u * 10 | 0)), 0);
      B.quad(P(u - ww, wy0, o - 0.2), P(u + ww, wy0, o - 0.2), P(u + ww, wy1, o - 0.2), P(u - ww, wy1, o - 0.2), N);
      B.set('stone', S.trim, STONE.trim);
      B.quad(P(u - ww, wy0, o), P(u - ww, wy0, o - 0.2), P(u - ww, wy1, o - 0.2), P(u - ww, wy1, o), F.T);
      B.quad(P(u + ww, wy0, o), P(u + ww, wy1, o), P(u + ww, wy1, o - 0.2), P(u + ww, wy0, o - 0.2), [-F.T[0], 0, -F.T[2]]);
      B.quad(P(u - ww, wy1, o), P(u - ww, wy1, o - 0.2), P(u + ww, wy1, o - 0.2), P(u + ww, wy1, o), [0, -1, 0]);
      B.box(Fr, u - ww - 0.08, u + ww + 0.08, wy0 - 0.12, wy0, o, o + 0.09, ['c0']);
      const bar = gothic ? 0.06 : 0.03, front = gothic ? o - 0.04 : o - 0.13, yb2 = gothic ? lerp(wy0, wy1, 0.62) : (wy0 + wy1) / 2 + 0.15;
      if (!gothic) B.set('paint', S.frame, 0); // (stone cross in the stone dormers)
      B.box(Fr, u - ww, u + ww, yb2, yb2 + bar * 2, o - 0.2, front);
      B.box(Fr, u - bar, u + bar, wy0, wy1, o - 0.2, front);
    } else {
      B.box(Fr, u - hw, u + hw, ybot, ye, o - th, o);
      B.set('glass', rgb('#1f252a', 0.7), 0);
      B.quad(P(u - ww, wy0, o + 0.03), P(u + ww, wy0, o + 0.03), P(u + ww, wy1, o + 0.03), P(u - ww, wy1, o + 0.03), N);
    }
    // gable (front triangle) and cheeks
    B.set('stone', wallCol, wallKind);
    B.tri(P(u - hw, ye, o), P(u + hw, ye, o), P(u, ya, o), N);
    const sE = Math.max(-o + 0.05, sAt(ye)), sA = Math.max(-o + 0.05, sAt(ya));
    for (const s of [-1, 1]) {
      const a = u + s * hw;
      const sB = Math.max(-o, sAt(Math.max(r0, ybot)));
      B.poly([P(a, Math.max(r0, ybot), -sB), P(a, Math.max(r0, ybot), o), P(a, ye, o), P(a, ye, -sE)], [F.T[0] * s, 0, F.T[2] * s]);
    }
    // dormer roof (tiles)
    if (style === 'scroll') B.set('roof', C.zinc, ROOF.zinc, 0);
    else if (S.roof === 'slate') B.set('roof', C.slate, ROOF.slate, 0);
    else if (gothic || b.key === 'navigation') B.set('roof', C.tile, ROOF.tile, gothic ? PAT.plain : PAT.brown);
    else B.set('roof', CLAYS[b.key] ?? C.tile, ROOF.tile, PAT.terracotta);
    const ov = 0.18, of = gothic ? -0.1 : ov; // (a stone gable hides the tiles behind it)
    for (const s of [-1, 1]) {
      const a = u + s * (hw + ov);
      const pts = [P(a, ye - ov * 0.5, o + of), P(u, ya, o + of), P(u, ya, -sA), P(a, ye - ov * 0.5, -sE)];
      const sl = Math.hypot(hw + ov, ya - ye + ov * 0.5);
      B.uvf = (p) => { const rel = p[0] * F.tx + p[2] * F.tz - u; return [p[0] * F.nx + p[2] * F.nz, (Math.abs(rel) / (hw + ov)) * -sl + sl]; };
      B.poly(pts, [F.T[0] * s * 0.7, 0.7, F.T[2] * s * 0.7]);
      B.uvf = null;
    }
    if (timber) { // brown boards, barge boards under the tiles
      B.set('stone', C.timber, STONE.trim);
      if (near) for (const s of [-1, 1]) { const a = u + s * (hw + 0.15); B.quad(P(a, ye - 0.16, o + 0.17), P(u, ya - 0.1, o + 0.17), P(u, ya + 0.02, o + 0.17), P(a, ye - 0.02, o + 0.17), N); }
    } else if (gothic) {
      B.set('stone', S.trim, STONE.trim);
      // coping on the gable rakes, proud of the dormer roof
      for (const s of [-1, 1]) {
        const a = u + s * (hw + 0.12);
        const A = [a, ye - 0.05], Z = [u, ya + 0.25];
        B.quad(P(A[0], A[1], o + 0.06), P(Z[0], Z[1], o + 0.06), P(Z[0], Z[1] + 0.22, o + 0.06), P(A[0], A[1] + 0.22, o + 0.06), N);
        B.quad(P(A[0], A[1] + 0.22, o + 0.06), P(Z[0], Z[1] + 0.22, o + 0.06), P(Z[0], Z[1] + 0.22, o - 0.5), P(A[0], A[1] + 0.22, o - 0.5), [F.T[0] * s, 1, F.T[2] * s]);
      }
      // kneelers at the gable's feet, stone knob on its tip, coat of arms in the field
      for (const s of [-1, 1]) {
        const a = u + s * hw;
        B.box(Fr, Math.min(a, a + s * 0.24), Math.max(a, a + s * 0.24), ye - 0.12, ye + 0.16, o - 0.25, o + 0.09);
        if (near) B.box(Fr, Math.min(a, a + s * 0.13), Math.max(a, a + s * 0.13), ye - 0.3, ye - 0.12, o - 0.2, o + 0.07);
      }
      if (near) {
        const c = P(u, 0, o - 0.08);
        for (const [y0, y1, r0, r1] of [[0.1, 0.42, 0.09, 0.07], [0.42, 0.52, 0.07, 0.17], [0.52, 0.64, 0.17, 0.09], [0.64, 0.78, 0.13, 0.03]]) B.cyl(c[0], c[2], ya + y0, ya + y1, r0, r1, 7);
        const yc = ye + (ya - ye) * 0.36;
        B.poly([[-0.17, 0.2], [0.17, 0.2], [0.17, -0.04], [0, -0.24], [-0.17, -0.04]].map(([p, q]) => P(u + p, yc + q, o + 0.05)), N);
      }
    } else {
      // classical dormer: pilasters + cornice under the pediment
      B.set('stone', S.trim, STONE.trim);
      B.box(Fr, u - hw - 0.08, u + hw + 0.08, ye - 0.14, ye, o - 0.1, o + 0.1);
      if (near) for (const s of [-1, 1]) B.box(Fr, u + s * hw - 0.12, u + s * hw + 0.12, ybot, ye - 0.14, o - 0.1, o + 0.06);
      if (style === 'scroll') { // volute "ears" at the foot of the cheeks (Angleterre)
        const steps = near ? [[0, 0.55, 0.42], [0.42, 0.42, 0.75], [0.75, 0.25, 1.0]] : [[0, 0.5, 0.9]];
        for (const s of [-1, 1]) for (const [y0, wd, y1] of steps) {
          const a = u + s * hw;
          B.box(Fr, Math.min(a, a + s * wd), Math.max(a, a + s * wd), ybot + 0.3 + y0, ybot + 0.3 + y1, o - 0.12, o + 0.04, ['c0']);
        }
      }
    }
    if (++n % 8 === 0) yield;
  }
}

// ------------------------------------------------------------------------------------------ turrets
function* turrets(B, b, X, near) {
  const S = X.S;
  const seg = near ? 28 : 12;
  for (const t of b.turrets) {
    const { x, z, r } = t;
    B.set('stone', S.wall, STONE.ashlar);
    if (t.sides) { yield* octagon(B, t, S, near); continue; }
    B.cyl(x, z, t.yb, t.yt, r, r, seg);
    if (t.corbel) { // corbelled base: moulded rings narrowing to a pendant
      B.set('stone', S.trim, STONE.trim);
      const rings = near ? [[0, r + 0.06, r - 0.1], [0.25, r - 0.1, r - 0.35], [0.6, r - 0.35, r * 0.45], [1.1, r * 0.45, r * 0.2], [1.6, r * 0.2, 0.05]] : [[0, r, r * 0.3], [1.3, r * 0.3, 0.05]];
      for (let i = 0; i < rings.length; i++) {
        const [dy, ra, rb] = rings[i], dy1 = rings[i + 1]?.[0] ?? dy + 0.4;
        B.cyl(x, z, t.yb - dy1, t.yb - dy, rb, ra, seg);
      }
      B.cyl(x, z, t.yb - 0.12, t.yb, r + 0.06, r + 0.06, seg, { cap: false });
    }
    // corbel ring + cornice at the top
    B.set('stone', S.trim, STONE.trim);
    B.cyl(x, z, t.yt - 0.25, t.yt, r + 0.22, r + 0.22, seg, { cap: true });
    B.cyl(x, z, t.yt - 0.4, t.yt - 0.25, r + 0.05, r + 0.18, seg);
    if (near && !t.plain) {
      const k = Math.round((2 * Math.PI * r) / 0.55);
      for (let i = 0; i < k; i++) {
        const a = (i / k) * Math.PI * 2, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
        const F = frame([cx, 0, cz], -Math.sin(a), Math.cos(a), Math.cos(a), Math.sin(a));
        B.box(F, -0.09, 0.09, t.yt - 0.85, t.yt - 0.4, -0.05, 0.16);
        B.box(F, -0.07, 0.07, t.yt - 1.05, t.yt - 0.85, -0.05, 0.08);
      }
      B.cyl(x, z, t.yb + 0.0, t.yb + 0.18, r + 0.05, r + 0.05, seg);
    }
    if (t.mid) { // moulding on small corbels where the turret passes the eaves of the house
      B.cyl(x, z, t.mid - 0.12, t.mid + 0.12, r + 0.26, r + 0.26, seg, { cap: true }); B.cyl(x, z, t.mid + 0.12, t.mid + 0.3, r + 0.2, r + 0.02, seg);
      B.cyl(x, z, t.mid - 0.3, t.mid - 0.12, r + 0.04, r + 0.22, seg);
      if (near) for (let i = 0, k = Math.round((2 * Math.PI * r) / 0.5); i < k; i++) { const a = (i / k) * Math.PI * 2, F = frame([x + Math.cos(a) * r, 0, z + Math.sin(a) * r], -Math.sin(a), Math.cos(a), Math.cos(a), Math.sin(a)); B.box(F, -0.09, 0.09, t.mid - 0.65, t.mid - 0.2, -0.05, 0.14); }
    }
    // windows: narrow lights facing outward (away from the building centre)
    const away = Math.atan2(z - b.center[1], x - b.center[0]);
    for (let i = 0; i < t.windows; i++) {
      const a = away + (i - (t.windows - 1) / 2) * 0.95;
      const F = frame([x + Math.cos(a) * r, 0, z + Math.sin(a) * r], -Math.sin(a), Math.cos(a), Math.cos(a), Math.sin(a));
      for (const yw of [t.yb + 1.0, t.yb + (t.yt - t.yb) * 0.55]) {
        if (yw + 1.3 > t.yt - 0.9) continue;
        B.set('glass', rgb('#1e2429', 0.7), 0);
        B.quad(F(-0.25, yw, 0.03), F(0.25, yw, 0.03), F(0.25, yw + 1.2, 0.03), F(-0.25, yw + 1.2, 0.03), [Math.cos(a), 0, Math.sin(a)]);
        if (near) {
          B.set('stone', S.trim, STONE.trim);
          B.box(F, -0.38, -0.25, yw, yw + 1.2, -0.02, 0.07); B.box(F, 0.25, 0.38, yw, yw + 1.2, -0.02, 0.07);
          B.box(F, -0.38, 0.38, yw + 1.2, yw + 1.35, -0.02, 0.07); B.box(F, -0.42, 0.42, yw - 0.12, yw, -0.02, 0.1);
        }
      }
    }
    for (const l of t.lights ?? []) turretLight(B, t, r, l, S, near);
    // conical roof (bell-cast eave) + finial
    B.set('roof', t.roof === 'slate' ? C.turretCone : C.tile, t.roof === 'slate' ? ROOF.slate : ROOF.tile, t.roof === 'slate' ? 0 : PAT.keep);
    const re = r + 0.3, yk = t.yt + 0.35;
    B.uvf = (p) => [Math.atan2(p[2] - z, p[0] - x) * re, (Math.hypot(p[0] - x, p[2] - z) > 0 ? (re - Math.hypot(p[0] - x, p[2] - z)) : 0) / re * Math.hypot(re, t.apex - yk)];
    const prevUv = B.uvf;
    const cone = (y0, y1, ra, rb, s) => {
      for (let i = 0; i < s; i++) {
        const a0 = (i / s) * Math.PI * 2, a1 = ((i + 1) / s) * Math.PI * 2, am = (a0 + a1) / 2;
        const p = (rr, a, y) => [x + rr * Math.cos(a), y, z + rr * Math.sin(a)];
        B.uvf = prevUv;
        B.quad(p(ra, a0, y0), p(ra, a1, y0), p(rb, a1, y1), p(rb, a0, y1), [Math.cos(am), 0.6, Math.sin(am)]);
      }
    };
    cone(t.yt - 0.05, yk, re, r + 0.08, seg);
    cone(yk, t.apex, r + 0.08, 0.001, seg);
    B.uvf = null;
    B.set('paint', C.verdigris, 0);
    if (t.roof === 'slate') { const h = (t.apex - yk) * 0.3, rr = (r + 0.08) * 0.3; B.cyl(x, z, t.apex - h, t.apex, rr + 0.03, 0.03, near ? 14 : 8); } // weathered copper tip
    finial(B, x, t.apex, z, 1.7, near);
    yield;
  }
}

/** A window of a turret: l = [direction, sill, width, height], on a face `r` from the axis. */
function turretLight(B, t, r, [a, y0, w, h], S, near) {
  const c = Math.cos(a), s = Math.sin(a), N = [c, 0, s], F = frame([t.x + c * r, 0, t.z + s * r], -s, c, c, s), y1 = y0 + h, e = w / 2, d = 0.04;
  B.uvf = null;
  B.set('glass', rgb('#20262b', 0.6), 0); B.quad(F(-e, y0, d), F(e, y0, d), F(e, y1, d), F(-e, y1, d), N);
  if (!near) return;
  B.set('stone', S.trim, STONE.trim);
  for (const k of [-1, 1]) B.box(F, k < 0 ? -e - 0.14 : e, k < 0 ? -e : e + 0.14, y0, y1, -0.1, 0.12, ['c0']);
  B.box(F, -e - 0.14, e + 0.14, y1, y1 + 0.16, -0.1, 0.12, ['c0']); B.box(F, -e - 0.18, e + 0.18, y0 - 0.13, y0, -0.1, 0.16, ['c0']);
  if (w > 0.5) { B.set('paint', S.frame, 0); B.box(F, -0.03, 0.03, y0, y1, d, d + 0.05, ['c0']); B.box(F, -e, e, y0 + h * 0.68, y0 + h * 0.68 + 0.05, d, d + 0.05, ['c0']); }
}

/** The stair turret of the court: a prism of `sides` faces with string courses, a steep pointed tile roof with a slight kick, copper tip. */
function* octagon(B, t, S, near) {
  const n = t.sides, st = (2 * Math.PI) / n, { x, z } = t, k = 1 / Math.cos(st / 2), at = (r, i, y) => { const a = (i + 0.5) * st; return [x + r * k * Math.cos(a), y, z + r * k * Math.sin(a)]; };
  const ring = (r0, r1, y0, y1) => { for (let i = 0; i < n; i++) { const m = (i + 1) * st, T = [-Math.sin(m), Math.cos(m)]; B.uvf = (p) => [p[0] * T[0] + p[2] * T[1] + i * 7.3, p[1]]; B.quad(at(r0, i, y0), at(r0, i + 1, y0), at(r1, i + 1, y1), at(r1, i, y1), [Math.cos(m), (r0 - r1) * 0.2 + 1e-4, Math.sin(m)]); } B.uvf = null; };
  const lid = (r, y, up) => B.poly(Array.from({ length: n }, (_, i) => at(r, i, y)), [0, up, 0]);
  const r = t.r, yt = t.yt, top = 387.95; // the uppermost storey stands out a little on a moulding
  B.set('stone', S.wall, STONE.ashlar); ring(r - 0.12, r - 0.12, t.yb, top); ring(r, r, top, yt);
  B.set('stone', S.trim, STONE.trim);
  ring(r - 0.12, r + 0.05, top - 0.16, top); ring(r + 0.05, r + 0.05, top, top + 0.1); lid(r + 0.05, top + 0.1, 1);
  ring(r - 0.02, r - 0.02, 383.35, 383.55); lid(r - 0.02, 383.55, 1);
  ring(r, r + 0.22, yt - 0.3, yt - 0.08); ring(r + 0.22, r + 0.22, yt - 0.08, yt + 0.02);
  for (const l of t.lights ?? []) { const i = Math.round(l[0] / st), a = i * st; turretLight(B, t, l[1] > top - 0.6 ? r : r - 0.12, [a, ...l.slice(1)], S, near); }
  yield;
  B.set('roof', C.tile, ROOF.tile, PAT.keep);
  const re = r + 0.32, yk = yt + 0.75, rk = r - 0.12, slope = Math.hypot(re, t.apex - yt);
  const face = (r0, y0, r1, y1, v0, v1) => { for (let i = 0; i < n; i++) { const m = (i + 1) * st, T = [-Math.sin(m), Math.cos(m)]; B.uvf = (p) => [(p[0] - x) * T[0] + (p[2] - z) * T[1], Math.abs(p[1] - y0) < 1e-6 ? v0 : v1]; B.quad(at(r0, i, y0), at(r0, i + 1, y0), at(r1, i + 1, y1), at(r1, i, y1), [Math.cos(m), 0.4, Math.sin(m)]); } B.uvf = null; };
  const vk = Math.hypot(re - rk, yk - yt), tip = 0.17; // (the pattern of tiles starts where that of the keep has its lozenges)
  face(re, yt - 0.02, rk, yk, 3.4, 3.4 + vk); face(rk, yk, rk * tip, lerp(yk, t.apex, 1 - tip), 3.4 + vk, 3.4 + slope * (1 - tip));
  B.set('paint', C.verdigris, 0);
  const yc = lerp(yk, t.apex, 1 - tip) - 0.05; B.cyl(x, z, yc, t.apex, rk * tip * k + 0.03, 0.05, near ? 8 : 6);
  finial(B, x, t.apex, z, 1.9, near);
}

/** Copper finial: rod with knobs and four leaves, `h` high. */
function finial(B, x, y, z, h, near) {
  const n = near ? 7 : 4;
  B.set('paint', C.verdigris, 0);
  B.cyl(x, z, y - 0.2, y + h, 0.055, 0.015, n);
  if (!near) { B.cyl(x, z, y + h * 0.3, y + h * 0.45, 0.16, 0.05, 4); return; }
  for (const [f, r] of [[0.08, 0.13], [0.36, 0.17], [0.62, 0.12], [0.84, 0.07]]) { const c = y + h * f; B.cyl(x, z, c - r * 0.6, c, r * 0.35, r, n); B.cyl(x, z, c, c + r * 0.7, r, r * 0.3, n); }
}

// ------------------------------------------------------------------------------------------ balconies (continuous)
function* balconies(B, b, X, near) {
  for (const [fi, ua, ub, y] of b.balconies ?? []) {
    const F = X.frames[fi], P = F.P, bd = 0.8;
    B.set('stone', X.S.trim, STONE.trim);
    B.box(P, ua, ub, y - 0.2, y, 0, bd, ['c0']);
    if (near) for (let a = ua + 0.3; a < ub; a += 0.9) B.box(P, a - 0.08, a + 0.08, y - 0.55, y - 0.2, 0, bd - 0.15, ['c0']); // consoles
    B.set('paint', C.iron, 0);
    B.box(P, ua, ub, y + 0.95, y + 1.0, bd - 0.07, bd - 0.01);
    for (const a of [ua, ub - 0.05]) B.box(P, a, a + 0.05, y, y + 1.0, 0, bd - 0.01);
    if (near) {
      for (let a = ua + 0.1; a < ub - 0.05; a += 0.1) B.quad(P(a - 0.012, y, bd - 0.04), P(a + 0.012, y, bd - 0.04), P(a + 0.012, y + 0.95, bd - 0.04), P(a - 0.012, y + 0.95, bd - 0.04), F.N);
      B.box(P, ua, ub, y + 0.12, y + 0.16, bd - 0.06, bd - 0.02);
      for (let a = ua + 0.45; a < ub - 0.3; a += 0.9) B.box(P, a - 0.18, a + 0.18, y + 0.35, y + 0.7, bd - 0.055, bd - 0.025); // scroll panels
    } else B.box(P, ua, ub, y, y + 0.95, bd - 0.05, bd - 0.04);
    yield;
  }
}

// ------------------------------------------------------------------------------------------ domes (Beau-Rivage rotunda)
function* domes(B, b, X, near) {
  for (const d of b.domes ?? []) {
    const { x, z, r, y0, apex } = d;
    const seg = near ? 48 : 16, rings = near ? 12 : 5;
    const rl = (d.lantern ?? 1.2) * 0.55, hl = (d.lantern ?? 1.2) * 1.3;
    const yTop = apex - hl - 0.6; // dome crown (lantern base)
    // drum: plaster cylinder with arched windows between pilasters
    if (d.yb !== undefined) {
      B.set('stone', X.S.regionWall?.east ?? X.S.wall, STONE.plaster);
      B.uvf = (p) => [Math.atan2(p[2] - z, p[0] - x) * r, p[1]];
      B.cyl(x, z, d.yb - 0.3, d.y0 - 0.5, r, r, seg);
      B.uvf = null;
      const nw = d.windows ?? 8, wh = Math.min(2.2, d.y0 - d.yb - 1.3), wy = d.yb + 0.55;
      for (let k = 0; k < nw; k++) {
        const a = ((k + 0.5) / nw) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
        const F = frame([x + c * r, 0, z + s2 * r], -s2, c, c, s2);
        B.set('glass', rgb('#1f262b', 0.7), 0);
        B.quad(F(-0.4, wy, 0.02), F(0.4, wy, 0.02), F(0.4, wy + wh, 0.02), F(-0.4, wy + wh, 0.02), [c, 0, s2]);
        B.set('stone', X.S.trim, STONE.trim);
        B.box(F, -0.55, -0.4, wy, wy + wh, -0.02, 0.08); B.box(F, 0.4, 0.55, wy, wy + wh, -0.02, 0.08);
        B.box(F, -0.55, 0.55, wy + wh, wy + wh + 0.18, -0.02, 0.1); B.box(F, -0.62, 0.62, wy - 0.12, wy, -0.02, 0.12);
        if (near) { // pilaster between windows
          const b2 = a + Math.PI / nw, cb = Math.cos(b2), sb = Math.sin(b2);
          const G = frame([x + cb * r, 0, z + sb * r], -sb, cb, cb, sb);
          B.box(G, -0.22, 0.22, d.yb, d.y0 - 0.5, -0.02, 0.12);
        }
      }
    }
    // stone cornice ring at the springing
    B.set('stone', X.S.trim, STONE.trim);
    B.cyl(x, z, y0 - 0.35, y0, r + 0.35, r + 0.35, seg, { cap: false });
    B.cyl(x, z, y0 - 0.55, y0 - 0.35, r + 0.05, r + 0.25, seg, { cap: false });
    // zinc dome: raised half-ellipse, standing seams (ribs) on the meridians
    B.set('roof', rgb('#68716f'), ROOF.zinc, 0);
    const th1 = Math.acos(Math.min(1, rl / r));
    const prof = (i) => { const th = (th1 * i) / rings; return [r * Math.cos(th), y0 + (yTop - y0) * Math.sin(th) / Math.sin(th1)]; };
    let v = 0;
    for (let i = 0; i < rings; i++) {
      const [ra, ya] = prof(i), [rb, yb] = prof(i + 1);
      const dv = Math.hypot(ra - rb, yb - ya);
      const va = v, vb = v + dv;
      B.uvf = (p) => [Math.atan2(p[2] - z, p[0] - x) * r, Math.abs(p[1] - ya) < 1e-6 ? va : vb];
      for (let k = 0; k < seg; k++) {
        const a0 = (k / seg) * Math.PI * 2, a1 = ((k + 1) / seg) * Math.PI * 2, am = (a0 + a1) / 2;
        const P = (rr, a, y) => [x + rr * Math.cos(a), y, z + rr * Math.sin(a)];
        B.quad(P(ra, a0, ya), P(ra, a1, ya), P(rb, a1, yb), P(rb, a0, yb), [Math.cos(am) * (yb - ya), ra - rb + 1e-3, Math.sin(am) * (yb - ya)]);
      }
      v = vb;
    }
    B.uvf = null;
    if (near) {
      B.set('paint', rgb('#4d5655'), 0);
      for (let k = 0; k < (d.sides ?? 16); k++) {
        const a = (k / (d.sides ?? 16)) * Math.PI * 2, c = Math.cos(a), s2 = Math.sin(a);
        for (let i = 0; i < rings; i++) {
          const [ra, ya] = prof(i), [rb, yb] = prof(i + 1);
          const F = frame([x, 0, z], -s2, c, c, s2);
          B.box((aa, y, cc) => F(aa, y, cc), -0.05, 0.05, ya, yb, ra - 0.02, ra + 0.06);
          void rb;
        }
      }
    }
    // lantern: glazed drum with a small cupola and a finial
    B.set('stone', X.S.trim, STONE.trim);
    B.cyl(x, z, yTop - 0.1, yTop + 0.25, rl + 0.25, rl + 0.25, near ? 16 : 8);
    B.set('glass', rgb('#2a3236', 0.8), 0);
    B.cyl(x, z, yTop + 0.25, yTop + hl - 0.3, rl, rl, near ? 16 : 8, { cap: false });
    if (near) {
      B.set('stone', X.S.trim, STONE.trim);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; const px = x + Math.cos(a) * (rl + 0.02), pz = z + Math.sin(a) * (rl + 0.02); B.box((aa, y, cc) => [px + aa, y, pz + cc], -0.08, 0.08, yTop + 0.25, yTop + hl - 0.3, -0.08, 0.08); }
    }
    B.set('stone', X.S.trim, STONE.trim);
    B.cyl(x, z, yTop + hl - 0.3, yTop + hl, rl + 0.2, rl + 0.2, near ? 16 : 8);
    B.set('roof', rgb('#68716f'), ROOF.zinc, 0);
    B.uvf = (p) => [p[0], p[2]];
    B.cyl(x, z, yTop + hl, apex - 0.2, rl + 0.1, 0.12, near ? 16 : 8);
    B.uvf = null;
    B.set('paint', C.gold, 0);
    B.cyl(x, z, apex - 0.25, apex + 0.15, 0.1, 0.1, 8);
    B.cyl(x, z, apex + 0.15, apex + 0.9, 0.05, 0.008, 6);
    yield;
  }
}

// ------------------------------------------------------------------------------------------ chimneys, finials
function* chimneys(B, b, X, near) {
  const ax = b.axis ?? 0, tx = Math.cos(ax), tz = Math.sin(ax);
  for (const c of b.chimneys) {
    const F = frame([c.x, 0, c.z], tx, tz, -tz, tx);
    const col = c.brick ? C.brick : X.S.trim;
    if (b.key === 'chateau') {
      const w = c.w / 2 - (c.stack ? 0 : 0.07), d = c.d / 2 - (c.stack ? 0 : 0.07), top = c.top, y0 = c.foot ?? c.g - 0.8, box = (e, p, q) => B.box(F, -w - e, w + e, p, q, -d - e, d + e, ['b0']);
      B.set('stone', X.S.wall, STONE.trim); box(0, y0, top - 0.42);
      B.set('stone', col, STONE.trim); box(0.13, top - 0.42, top - 0.28); box(0.06, top - 0.28, top - 0.1); if (!near) continue;
      box(0.07, top - 0.56, top - 0.42); box(-0.06, top - 0.1, top);
      if (!c.stack) { const y1 = c.foot ? c.foot + 0.45 : c.g + 0.75; box(0.1, y0, y1); box(0.05, y1, y1 + 0.15); } // foot, a hand wider than the shaft
      continue;
    }
    B.set('stone', col, STONE.trim);
    B.box(F, -c.w / 2, c.w / 2, c.g - 0.8, c.top - 0.3, -c.d / 2, c.d / 2, ['b0']);
    B.box(F, -c.w / 2 - 0.08, c.w / 2 + 0.08, c.top - 0.3, c.top - 0.12, -c.d / 2 - 0.08, c.d / 2 + 0.08, ['b0']);
    if (near) {
      B.box(F, -c.w / 2 - 0.05, c.w / 2 + 0.05, c.top - 0.9, c.top - 0.78, -c.d / 2 - 0.05, c.d / 2 + 0.05, ['b0']);
      B.box(F, -c.w / 2 + 0.06, c.w / 2 - 0.06, c.top - 0.12, c.top, -c.d / 2 + 0.06, c.d / 2 - 0.06, ['b0']);
      B.set('paint', c.brick ? rgb('#7a3e2c') : rgb('#4a4744'), 0);
      for (const s of c.w > 0.85 ? [-0.22, 0.22] : [0]) { const p = F(s, 0, 0); B.cyl(p[0], p[2], c.top, c.top + 0.35, 0.1, 0.09, 8, { cap: true }); }
    }
  }
  yield;
  // finials on the roof apexes (verdigris spikes with a knop; taller on the keep and the clock tower)
  for (const [x, y, z] of b.finials) {
    const big = b.keep && x > b.keep.box[0] && x < b.keep.box[2] && z > b.keep.box[1] && z < b.keep.box[3];
    const hgt = big ? 3.2 : 1.6;
    if (b.key === 'chateau' && !big) { finial(B, x, y, z, 1.75, near); continue; }
    B.set('paint', C.verdigris, 0);
    B.cyl(x, z, y - 0.2, y + 0.3, 0.13, 0.1, near ? 8 : 5);
    B.cyl(x, z, y + 0.3, y + 0.5, 0.18, 0.06, near ? 8 : 5);
    B.cyl(x, z, y + 0.5, y + hgt, 0.045, 0.01, near ? 6 : 4);
    if (near && big) {
      B.cyl(x, z, y + 1.0, y + 1.25, 0.05, 0.2, 8); B.cyl(x, z, y + 1.25, y + 1.5, 0.2, 0.05, 8);
      B.set('paint', C.gold, 0);
      B.box((a, yy, c) => [x + a, yy, z + c], -0.45, 0.45, y + 2.2, y + 2.26, -0.02, 0.02);
      B.box((a, yy, c) => [x + a, yy, z + c], 0.05, 0.6, y + 2.0, y + 2.5, -0.01, 0.01);
    }
  }
  yield;
}

// ------------------------------------------------------------------------------------------ ivy (keep)
function* ivy(B, b, X, near) {
  if (!near) {
    for (const [fi, ua, ub, y0, y1] of b.ivy ?? []) {
      const P = X.frames[fi].P;
      B.set('stone', C.ivy, STONE.ivy);
      const k = 6;
      for (let i = 0; i < k; i++) {
        const a = lerp(ua, ub, i / k), c = lerp(ua, ub, (i + 1) / k), top = y1 - (hash(fi, i) * 0.5 + (i === 0 || i === k - 1 ? 0.35 : 0)) * (y1 - y0);
        B.quad(P(a, y0, 0.12), P(c, y0, 0.12), P(c, top, 0.12), P(a, top, 0.12), X.frames[fi].N);
      }
    }
    yield;
    return;
  }
  for (const [fi, ua, ub, y0, y1] of b.ivy ?? []) {
    const F = X.frames[fi], P = F.P, N = F.N, free = b.windows.filter((w) => w[0] === fi); // the windows are kept clear
    const W = ub - ua, H = y1 - y0;
    // leaf clusters, densest at the bottom-middle, thinning to a ragged top edge
    const n = Math.round(W * H * 3.2);
    B.set('stone', C.ivy, STONE.ivy);
    for (let i = 0; i < n; i++) {
      const hu = hash(fi, i, 1), hy = hash(fi, i, 2), hs = hash(fi, i, 3);
      const yy = y0 + H * Math.pow(hy, 1.25);
      const env = 1 - Math.pow((yy - y0) / H, 2) * (0.7 + 0.6 * Math.abs(hu - 0.5));
      if (hash(fi, i, 4) > env + 0.15) continue;
      if (free.some((w) => Math.abs(ua + W * hu - w[1]) < w[3] / 2 + 0.45 && yy > w[2] - 0.45 && yy < w[2] + w[4] + 0.45)) continue;
      const u = ua + W * hu, s = 0.35 + hs * 0.55, out = 0.04 + hash(fi, i, 5) * 0.22;
      const col = mix3(C.ivy, rgb('#56662f'), hash(fi, i, 6) * 0.8);
      B.col = scale3(col, 0.75 + hash(fi, i, 7) * 0.5);
      B.uvf = (p) => { const du = p[0] * F.tx + p[2] * F.tz - (u - s); return [du / (2 * s), (p[1] - (yy - s)) / (2 * s)]; };
      // the shader cuts a leafy disc out of each quad (uv 0..1) → organic outline
      B.k = [STONE.ivy, 1];
      B.quad(P(u - s, yy - s, out), P(u + s, yy - s, out + 0.05), P(u + s, yy + s, out), P(u - s, yy + s, out - 0.03), N);
      B.uvf = null;
      if (i % 300 === 0) yield;
    }
  }
}

// ------------------------------------------------------------------------------------------ clock tower (Navigation)
function* clock(B, b, X, near) {
  if (!b.clock) return;
  const { x, z } = b.clock;
  const ax = b.axis ?? 0, tx = Math.cos(ax), tz = Math.sin(ax);
  // dial on the south face of the tower (the facet nearest the clock point facing the square)
  let best = null;
  for (const [fi, f] of b.facets.entries()) {
    if (f.r !== 'tower' && !(f.y[1] > 400)) continue;
    const F = X.frames[fi];
    const dist = Math.abs(x * F.nx + z * F.nz - F.d);
    if (F.nz < 0.6 || dist > 5) continue;
    if (!best || dist < best.dist) best = { fi, F, dist, f };
  }
  if (!best) return;
  const F = best.F, P = F.P, u = x * F.tx + z * F.tz;
  const yc = Math.min(best.f.y[1] - 1.6, 401.0), r = 0.95;
  B.set('stone', X.S.trim, STONE.trim);
  B.box(P, u - r - 0.35, u + r + 0.35, yc - r - 0.35, yc + r + 0.35, 0, 0.12, ['c0']);
  B.box(P, u - r - 0.55, u + r + 0.55, yc + r + 0.35, yc + r + 0.6, 0, 0.3, ['c0']);
  B.set('paint', C.dial, 0);
  const seg = near ? 32 : 12;
  const dial = [];
  for (let i = 0; i < seg; i++) { const a = (i / seg) * Math.PI * 2; dial.push(P(u + Math.cos(a) * r, yc + Math.sin(a) * r, 0.16)); }
  B.poly(dial, F.N);
  if (near) {
    B.set('paint', C.black, 0);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const L = i % 3 === 0 ? 0.2 : 0.12;
      const p0 = [u + c * (r - 0.06), yc + s * (r - 0.06)], p1 = [u + c * (r - 0.06 - L), yc + s * (r - 0.06 - L)];
      const nx = -s * 0.025, ny = c * 0.025;
      B.quad(P(p0[0] - nx, p0[1] - ny, 0.17), P(p0[0] + nx, p0[1] + ny, 0.17), P(p1[0] + nx, p1[1] + ny, 0.17), P(p1[0] - nx, p1[1] - ny, 0.17), F.N);
    }
    // hands at 5:52 (the reference photo)
    for (const [ang, L, wdt] of [[Math.PI / 2 - (5.87 / 12) * Math.PI * 2, 0.5, 0.04], [Math.PI / 2 - (52 / 60) * Math.PI * 2, 0.78, 0.025]]) {
      const c = Math.cos(ang), s = Math.sin(ang), nx = -s * wdt, ny = c * wdt;
      B.quad(P(u - nx, yc - ny, 0.18), P(u + nx, yc + ny, 0.18), P(u + c * L + nx, yc + s * L + ny, 0.18), P(u + c * L - nx, yc + s * L - ny, 0.18), F.N);
    }
    B.cyl(...P(u, 0, 0.2).filter((_, i) => i !== 1), yc - 0.05, yc + 0.05, 0.06, 0.06, 8);
  }
  void tx; void tz;
  yield;
}

// ------------------------------------------------------------------------------------------ bell-cast spire + lantern
function* spire(B, b, X, near) {
  const sp = b.spire;
  if (!sp) return;
  const pts = sp.pts, n = pts.length;
  const cx = pts.reduce((a, p) => a + p[0], 0) / n, cz = pts.reduce((a, p) => a + p[1], 0) / n;
  const yR = sp.y0 + (sp.top - sp.y0) * 0.66, kTop = 0.3, flare = 1.1;
  const at = (i, k, y) => [cx + (pts[i % n][0] - cx) * k, y, cz + (pts[i % n][1] - cz) * k];
  // stone cornice at the base of the roof
  B.set('stone', X.S.trim, STONE.trim);
  for (let i = 0; i < n; i++) {
    const a = pts[i], c = pts[(i + 1) % n];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]), tx = (c[0] - a[0]) / L, tz = (c[1] - a[1]) / L;
    let nx = tz, nz = -tx;
    if (nx * ((a[0] + c[0]) / 2 - cx) + nz * ((a[1] + c[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
    const F = frame([a[0], 0, a[1]], tx, tz, nx, nz);
    B.box(F, -0.3, L + 0.3, sp.y0 - 0.35, sp.y0, -0.1, 0.3);
    B.box(F, -0.2, L + 0.2, sp.y0 - 0.6, sp.y0 - 0.35, -0.1, 0.15);
  }
  // clock stage: corner pilasters with capitals, standing on the main cornice
  B.set('stone', X.S.trim, STONE.trim);
  for (let i = 0; i < n; i++) {
    const p = pts[i], dx = p[0] - cx, dz = p[1] - cz, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
    const q = [p[0] + ux * 0.12, 0, p[1] + uz * 0.12];
    const F = frame(q, -uz, ux, ux, uz);
    B.box(F, -0.38, 0.38, sp.base ?? sp.y0 - 9.2, sp.y0 - 0.6, -0.38, 0.38);
    B.box(F, -0.48, 0.48, sp.y0 - 1.1, sp.y0 - 0.6, -0.48, 0.48);
    if (near) B.box(F, -0.5, 0.5, (sp.base ?? sp.y0 - 9.2), (sp.base ?? sp.y0 - 9.2) + 0.5, -0.5, 0.5);
  }
  // Belle Époque dress of the clock stage: a dial on every face under a round moulded hood, scrolls at its foot
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], L = Math.hypot(q[0] - p[0], q[1] - p[1]), tx = (q[0] - p[0]) / L, tz = (q[1] - p[1]) / L;
    let nx = tz, nz = -tx;
    if (nx * ((p[0] + q[0]) / 2 - cx) + nz * ((p[1] + q[1]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
    const F = frame([(p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2], tx, tz, nx, nz), yc = 401.0, R0 = 1.42, R1 = 1.95, out = 0.62;
    B.set('stone', X.S.trim, STONE.trim);
    const m = near ? 14 : 6;
    for (let k = 0; k < m; k++) {
      const a = Math.PI * (k / m), b2 = Math.PI * ((k + 1) / m), at2 = (r, t, c) => F(Math.cos(t) * r, yc + Math.sin(t) * r, c);
      const mid = [tx * Math.cos((a + b2) / 2), Math.sin((a + b2) / 2), tz * Math.cos((a + b2) / 2)];
      B.quad(at2(R0, a, out), at2(R1, a, out), at2(R1, b2, out), at2(R0, b2, out), [nx, 0, nz]);
      B.quad(at2(R1, a, 0), at2(R1, b2, 0), at2(R1, b2, out), at2(R1, a, out), mid);
      B.quad(at2(R0, a, 0), at2(R0, b2, 0), at2(R0, b2, out), at2(R0, a, out), mid.map((v) => -v));
    }
    for (const s of [-1, 1]) { // the hood's ends curl out over the pilasters
      B.box(F, Math.min(s * R0, s * 3.35), Math.max(s * R0, s * 3.35), yc - 0.3, yc + 0.05, 0, out);
      const k = near ? 7 : 3;
      for (let j = 0; j < k; j++) { // scroll buttress at the foot of the stage, on the main cornice
        const t0 = j / k, w0 = 0.15 + 1.5 * (1 - t0) ** 2.2, yb = 394.6, H = 3.6;
        B.box(F, Math.min(s * 3.1, s * (3.1 + w0)), Math.max(s * 3.1, s * (3.1 + w0)), yb + H * t0, yb + H * (j + 1) / k, -0.7, 0.3);
      }
    }
    if (nz < 0.6) { // (the south dial, with its hands, is drawn by clock())
      B.set('paint', C.dial, 0);
      const D = near ? 20 : 10, disc = [];
      for (let k = 0; k < D; k++) disc.push(F(Math.cos((k / D) * 2 * Math.PI) * 0.95, yc + Math.sin((k / D) * 2 * Math.PI) * 0.95, 0.16));
      B.poly(disc, [nx, 0, nz]);
      B.set('paint', C.black, 0);
      B.box(F, -0.03, 0.03, yc - 0.1, yc + 0.72, 0.17, 0.19); B.box(F, -0.04, 0.45, yc - 0.04, yc + 0.04, 0.17, 0.19);
      if (near) for (let k = 0; k < 12; k++) { const t = (k / 12) * 2 * Math.PI, c = Math.cos(t) * 0.82, s = Math.sin(t) * 0.82; B.box(F, c - 0.04, c + 0.04, yc + s - 0.04, yc + s + 0.04, 0.165, 0.18, ['c0']); }
    }
  }
  // concave (bell-cast) roof: flared eave, steep top
  B.set('roof', C.tile, ROOF.tile, PAT.navtower);
  const R = near ? 10 : 5;
  const ring = (r) => { const s = r / R; return [sp.y0 + (yR - sp.y0) * s, kTop + (flare - kTop) * Math.pow(1 - s, 1.7)]; };
  for (let i = 0; i < n; i++) {
    let v = 0;
    for (let r = 0; r < R; r++) {
      const [y0, k0] = ring(r), [y1, k1] = ring(r + 1);
      const a0 = at(i, k0, y0), b0 = at(i + 1, k0, y0), a1 = at(i, k1, y1), b1 = at(i + 1, k1, y1);
      const mx = (a0[0] + b0[0]) / 2 - cx, mz = (a0[2] + b0[2]) / 2 - cz;
      const L = Math.hypot(b0[0] - a0[0], b0[2] - a0[2]), ex = (b0[0] - a0[0]) / L, ez = (b0[2] - a0[2]) / L;
      const seg = Math.hypot(a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]);
      const v0 = v, v1 = v + seg;
      B.uvf = (p) => [p[0] * ex + p[2] * ez, Math.abs(p[1] - y0) < 1e-6 ? v0 : v1];
      B.quad(a0, b0, b1, a1, [mx, 0.5, mz]);
      v = v1;
    }
  }
  B.uvf = null;
  // lantern: four posts, entablature, small pyramid, spike
  const yL1 = yR + (sp.top - yR) * 0.5;
  B.set('stone', X.S.trim, STONE.trim);
  B.poly([0, 1, 2, 3].map((i) => at(i, kTop + 0.05, yR + 0.12)), [0, 1, 0]);
  for (let i = 0; i < n; i++) {
    const p = at(i, kTop * 0.92, 0);
    B.box((a, y, c) => [p[0] + a, y, p[2] + c], -0.14, 0.14, yR, yL1, -0.14, 0.14);
  }
  for (let i = 0; i < n; i++) {
    const a = at(i, kTop + 0.05, 0), c = at(i + 1, kTop + 0.05, 0);
    const L = Math.hypot(c[0] - a[0], c[2] - a[2]), tx = (c[0] - a[0]) / L, tz = (c[2] - a[2]) / L;
    let nx = tz, nz = -tx;
    if (nx * ((a[0] + c[0]) / 2 - cx) + nz * ((a[2] + c[2]) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
    const F = frame([a[0], 0, a[2]], tx, tz, nx, nz);
    B.box(F, -0.05, L + 0.05, yL1, yL1 + 0.35, -0.25, 0.05);
  }
  B.set('roof', C.tile, ROOF.tile, PAT.navtower);
  for (let i = 0; i < n; i++) {
    const a = at(i, kTop + 0.1, yL1 + 0.35), c = at(i + 1, kTop + 0.1, yL1 + 0.35), t = [cx, sp.top, cz];
    B.uvf = (p) => [p[0] + p[2], p[1]];
    B.tri(a, c, t, [(a[0] + c[0]) / 2 - cx, 0.5, (a[2] + c[2]) / 2 - cz]);
  }
  B.uvf = null;
  B.set('paint', C.verdigris, 0);
  B.cyl(cx, cz, sp.top - 0.1, sp.top + 0.3, 0.12, 0.09, 8);
  B.cyl(cx, cz, sp.top + 0.3, sp.top + 0.5, 0.17, 0.05, 8);
  B.cyl(cx, cz, sp.top + 0.5, sp.top + 1.6, 0.045, 0.008, 6);
  yield;
}

/** Generator: fills B (Builder) with the building at the given LOD, yielding between pieces. */
export function* buildSteps(B, b, lod = 'near') {
  const near = lod === 'near';
  if (b.model === 'panchaud') { yield* panchaud(B, b, near, { STONE, ROOF, PAT, windows }); return; }
  if (b.model === 'port') { yield* port(B, b, near, { STONE, ROOF, PAT, windows }); return; }
  const X = context(b);
  yield* shell(B, b, X, near);
  yield* glazing(B, b, X, near);
  yield* windows(B, b, X, near);
  yield* courses(B, b, X, near);
  yield* dormers(B, b, X, near);
  yield* avenue(B, b, X, near, { STONE, C });
  yield* turrets(B, b, X, near);
  if (!b.lake) yield* domes(B, b, X, near); // (the rotunda's: beaurivage.js)
  yield* balconies(B, b, X, near);
  yield* chimneys(B, b, X, near);
  yield* pavilions(B, b, X, near);
  if (b.key === 'navigation') yield* squareFront(B, b, near, { STONE, ROOF });
  if (b.key === 'beaurivage') yield* lakeFront(B, b, near, { STONE, ROOF });
  if (b.key === 'chateau') yield* chateauStreet(B, b, near, { STONE, ROOF, PAT, C, wall: X.S.wall, trim: X.S.trim, planeY: X.planeY });
  yield* ivy(B, b, X, near);
  yield* clock(B, b, X, near);
  yield* spire(B, b, X, near);
}

/** Synchronous build (tests, tools). */
export function buildBuilding(b, lod = 'near') {
  const B = new Builder();
  for (const _ of buildSteps(B, b, lod)) { /* run to completion */ }
  return B;
}
