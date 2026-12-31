// Roads geometry builders — pure JS (no three.js, no DOM) so tests can count triangles in Node.
// Input: roads.json (ARCHITECTURE §6), render.json (hints), bridges.json, areas.bin(.gz), Heightfield.
// Output: one Geo (typed arrays) per material group; index.js turns them into a handful of meshes.
//
// Z-fighting strategy: everything draped sits OFF m above the heightfield AND carries a per-vertex
// `lvl` that the material turns into a view-space pull toward the camera (proportional to distance),
// so draw order between classes is stable at every range: gravel < sidewalk < pavers < service <
// roads < markings. Same-material overlaps (junctions) are identical colour + identical terrain normal,
// so they cannot flicker visibly.

// Draped ground surfaces sit ON the heightfield (the bike, cars and people stand on it: a 6-10 cm lift made
// the tyres sink into the asphalt, QA w9 gare-11). Order against the terrain and between surfaces comes
// from the material's depth bias (index.js: polygonOffset + per-level view-space pull), plus LV per level.
export const OFF = 0.0;            // m above terrain for draped ribbons
export const LV = 0.0015;          // m per render level (asphalt 4 → 6 mm, paint 6 → 9 mm + PAINT_UP)
export const PAINT_UP = 0.006;     // paint over the surface it is laid on
export const DECK_UP = 0.012;      // riding surface over a deck's collision height (bridges.json ys)
export const STEP = 2.0;          // max sample spacing along lines (m) = terrain grid
const SIMPLIFY_TOL = 0.015;       // drop samples whose height is linear within this (m; w19: finer than what is allowed in the end, `thin` has more to choose from)
const EDGE_STEP = 0.25;           // m: from here on a bend of one edge is a row across the street
const EDGE_TOL = 0.05;            // and whose edges are straight within this (m)

export const GROUPS = ['asphalt', 'sidewalk', 'gravel', 'pavers', 'steps', 'wood', 'curb', 'markings', 'structure',
  'ashlar', 'concrete', 'steel', 'iron', 'slabs', 'treads', 'rails'];   // treads, rails: stairs in an opening of the ground (src/world/stairs)
// geometry groups with a per-vertex colour (tint for the textured bridge stone / concrete)
const COLOR_GROUPS = new Set(['markings', 'structure', 'ashlar', 'concrete', 'steel', 'iron', 'treads', 'rails']);

const MOTOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential',
  'living_street', 'service', 'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'road', 'track',
  'construction', 'trunk_link', 'motorway_link']);
import { atFront, sticksOut } from '../riponne/parking.js';
import { buildStairs } from '../stairs/mesh.js';
import { buildNamedBridge, bridgeLayout } from './bridges.js';
import { OWN as MODELLED } from '../europe/bridge-plan.js';
import { drawArched, underStreet, UNDER as ARCHED } from './arched.js';
import { buildMarkings, paintLine, maskGlyphs, PaintMask } from './markings.js';
import { SurfaceGrid, paintField } from './surface.js';
import { Patch, streetGround } from './drape.js';
import { pieceOf } from '../walls/cut.js';
import { without } from '../stairs/pits.js';
import { sectionOf, joints, Corner } from './edges.js';
import { ASPHALT, pavements, stretches } from './pavement.js';
import { domeOf, liftAt } from '../../physics/domes.js';
import { under, WAYS as ARCH, AVENUE } from '../underpass/plan.js';
import { archGround } from '../underpass/ground.js';
import { inMouth } from '../hero-palud/car-parks-plan.js';

const STONE = new Set(['sett', 'paving_stones', 'cobblestone', 'unhewn_cobblestone', 'stone', 'grass_paver',
  'paving_stones:30', 'concrete:plates']);
// natural stone setts (old town, squares) vs concrete pavers (sidewalk material)
const SETT = new Set(['sett', 'cobblestone', 'unhewn_cobblestone', 'stone']);
const WOOD = new Set(['wood']);
// carriageways that get granite curbs where a sidewalk or square runs alongside
const CURB_KINDS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street',
  'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'road', 'trunk', 'trunk_link']);
export const CURB_H = 0.13;       // m above the carriageway
export const CURB_W = 0.15;       // m top width (granite kerb stone)
export const CURB_LOW = 0.025;    // m where it is lowered: at crossings, drives and pavements that run on across a side street
const UNPAVED = new Set(['gravel', 'fine_gravel', 'dirt', 'ground', 'compacted', 'grass', 'earth', 'unpaved',
  'sand', 'woodchips', 'pebblestone', 'rock', 'mud']);
const SKIP_KINDS = new Set(['elevator', 'corridor', 'platform', 'bus_stop', 'proposed', 'escalator', 'emergency_bay']);
const CENTRE_LINE = new Set(['primary', 'secondary', 'tertiary']);

// Vertex colours: sRGB hex -> linear (three.js treats vertex colours as linear).
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => lin(v / 255));
export const COLORS = {
  white: hex(0xf0f0ea), yellow: hex(0xf2c12e),
  stone: hex(0xb8aa8c), stoneDark: hex(0x9a8d72), concrete: hex(0xb3afa7),
  concreteDark: hex(0x8f8b84), door: hex(0x4b4038), metal: hex(0x3a3d41), deck: hex(0x8f8b85),
  // Wave 6 bridges: tints over the PBR stone / concrete (1 = as calibrated) and paint colours
  // (ashlar is pale dressed stone since QA w11 flon-14: its tints sit close to 1)
  tint: [1, 1, 1], impost: [1.14, 1.13, 1.1], coping: [1.1, 1.09, 1.07], fascia: [1.75, 1.75, 1.72],
  recess: [0.16, 0.16, 0.16], pierStone: [1.04, 1.03, 1.01], vouA: [1.12, 1.11, 1.08], vouB: [0.84, 0.83, 0.81],
  castIron: hex(0x8d9293), castIronDark: hex(0x2f3133), slat: hex(0x777a7c), slatPost: hex(0x85898b),   // (the grille of the Pont Bessières: bessieres-top.js)
  // footbridges of the Place de la Navigation (street photos): galvanised steel, light concrete
  galv: hex(0xc9cdcf), galvDark: hex(0x8b9093), pale: hex(0xc4c0b6), paleTop: hex(0xd6d3ca), shade: hex(0x3c3a37),
  // paint of the Pont Bessières: a grey green (photograph of May 2020, against the grey band over it in the same shade), flat bars in front paler, what lies under the deck darker
  reseda: hex(0x7d8556), resedaLight: hex(0x8d9567), resedaDark: hex(0x5c6340),
};

// target mean albedo (linear) per texture layer (SETS in index.js): real-world values, natural and slightly desaturated
// (gravel: the middle of 243 paths in the aerial photo, 1.7 times as pale as the carriageways and hardly warmer)
export const TARGET = [[0.20, 0.20, 0.20], [0.28, 0.27, 0.253], [0.355, 0.337, 0.308], [0.255, 0.245, 0.228],
  [0.30, 0.295, 0.285], [0.15, 0.125, 0.10],
  [0.25, 0.24, 0.222], [0.40, 0.40, 0.385]];  // dressed pale grey-beige ashlar (QA w11 flon-14), weathered light concrete

/** Growable geometry buffer: position, normal, uv, lvl (+ colour). */
const PER_VERTEX = [['pos', 3], ['nrm', 3], ['uv', 2], ['lvl', 1], ['col', 3], ['inf', 4], ['tags', 1]];
export class Geo {
  constructor(color = false) {
    this.color = color;
    this.cap = 4096;
    this.n = 0;
    this.pos = new Float32Array(this.cap * 3);
    this.nrm = new Float32Array(this.cap * 3);
    this.uv = new Float32Array(this.cap * 2);
    this.lvl = new Float32Array(this.cap);
    this.col = color ? new Float32Array(this.cap * 3) : null;
    // per-vertex render info: way seed (0..1), m right of the middle between the kerbs, half the width there, m right of
    // the way's own line. Set by the builders through geo.seed / geo.lat / geo.hw / geo.off.
    this.inf = new Float32Array(this.cap * 4);
    // and of a street: 1, 2: setts along its right / left kerb, + 4 x laneCode; of a pavement or path: its surface and tone (< 0: pavement.js)
    this.tags = color ? null : new Float32Array(this.cap);
    this.seed = 0; this.lat = 0; this.hw = 0; this.off = 0; this.tag = 0;
    this.icap = 8192;
    this.ni = 0;
    this.idx = new Uint32Array(this.icap);
  }
  _grow() {
    this.cap *= 2;
    const g = (a, k) => { const b = new Float32Array(this.cap * k); b.set(a); return b; };
    this.pos = g(this.pos, 3); this.nrm = g(this.nrm, 3); this.uv = g(this.uv, 2); this.lvl = g(this.lvl, 1); this.inf = g(this.inf, 4);
    if (this.col) this.col = g(this.col, 3);
    if (this.tags) this.tags = g(this.tags, 1);
  }
  /** What was put in so far, as plain data, and starts empty again (`add` puts it into another Geo). */
  take() {
    const { n, ni, seed, lat, hw, off, tag } = this, o = { n, state: { seed, lat, hw, off, tag }, idx: this.idx.slice(0, ni) };
    for (const [k, w] of PER_VERTEX) if (this[k]) o[k] = this[k].slice(0, n * w);
    this.n = this.ni = 0;
    return o;
  }
  add(o) {
    while (this.n + o.n > this.cap) this._grow();
    for (const [k, w] of PER_VERTEX) if (o[k]) this[k].set(o[k], this.n * w);
    if (this.ni + o.idx.length > this.icap) { while (this.ni + o.idx.length > this.icap) this.icap *= 2; const b = new Uint32Array(this.icap); b.set(this.idx); this.idx = b; }
    for (let i = 0; i < o.idx.length; i++) this.idx[this.ni++] = o.idx[i] + this.n;
    this.n += o.n;
    Object.assign(this, o.state);
  }
  v(x, y, z, nx, ny, nz, u, w, lvl = 0, c = null) {
    if (this.n >= this.cap) this._grow();
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.nrm[i * 3] = nx; this.nrm[i * 3 + 1] = ny; this.nrm[i * 3 + 2] = nz;
    this.uv[i * 2] = u; this.uv[i * 2 + 1] = w;
    this.lvl[i] = lvl;
    this.inf[i * 4] = this.seed; this.inf[i * 4 + 1] = this.lat; this.inf[i * 4 + 2] = this.hw; this.inf[i * 4 + 3] = this.off;
    if (this.tags) this.tags[i] = this.tag;
    if (this.col) { const k = c || COLORS.concrete; this.col[i * 3] = k[0]; this.col[i * 3 + 1] = k[1]; this.col[i * 3 + 2] = k[2]; }
    return i;
  }
  t(a, b, c) {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const b2 = new Uint32Array(this.icap); b2.set(this.idx); this.idx = b2; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  /** Triangle wound so its normal points up (+y) — for draped / horizontal surfaces. */
  up(a, b, c) {
    const p = this.pos;
    const ax = p[a * 3], az = p[a * 3 + 2];
    const cr = (p[b * 3 + 2] - az) * (p[c * 3] - ax) - (p[b * 3] - ax) * (p[c * 3 + 2] - az);
    if (cr >= 0) this.t(a, b, c); else this.t(a, c, b);
  }
  /** Planar quad p0..p3 (each [x,y,z]) with a flat normal (structure mesh is double-sided). */
  quad(p0, p1, p2, p3, c) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const a = this.v(p0[0], p0[1], p0[2], nx, ny, nz, 0, 0, 0, c);
    const b = this.v(p1[0], p1[1], p1[2], nx, ny, nz, 1, 0, 0, c);
    const d = this.v(p2[0], p2[1], p2[2], nx, ny, nz, 1, 1, 0, c);
    const e = this.v(p3[0], p3[1], p3[2], nx, ny, nz, 0, 1, 0, c);
    this.t(a, b, d); this.t(a, d, e);
  }
  /** Quad like quad(), with per-corner render info [lat, hw] (railing panels: along-metres, height). */
  quadI(p0, p1, p2, p3, c, i0, i1, i2, i3) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    const ids = [];
    for (const [p, inf] of [[p0, i0], [p1, i1], [p2, i2], [p3, i3]]) {
      this.lat = inf[0]; this.hw = inf[1];
      ids.push(this.v(p[0], p[1], p[2], nx, ny, nz, 0, 0, 0, c));
    }
    this.lat = 0; this.hw = 0;
    this.t(ids[0], ids[1], ids[2]); this.t(ids[0], ids[2], ids[3]);
  }
  get triangles() { return this.ni / 3; }
  arrays() {
    return {
      position: this.pos.subarray(0, this.n * 3), normal: this.nrm.subarray(0, this.n * 3),
      uv: this.uv.subarray(0, this.n * 2), lvl: this.lvl.subarray(0, this.n), info: this.inf.subarray(0, this.n * 4),
      color: this.col ? this.col.subarray(0, this.n * 3) : null, tags: this.tags ? this.tags.subarray(0, this.n) : null, index: this.idx.subarray(0, this.ni),
    };
  }
}

/** Polyline [x, z, ...] without `a` metres at the start and `b` at the end (null when nothing is left). */
export function trimPolyline(pts, a, b) {
  const n = pts.length / 2, cum = [0];
  for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[2 * i] - pts[2 * i - 2], pts[2 * i + 1] - pts[2 * i - 1]));
  const L = cum[n - 1], s0 = a, s1 = L - b;
  if (s1 - s0 < 0.3) return null;
  const at = (s) => {
    let i = 0;
    while (i < n - 2 && cum[i + 1] < s) i++;
    const f = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
    return [pts[2 * i] + (pts[2 * i + 2] - pts[2 * i]) * f, pts[2 * i + 1] + (pts[2 * i + 3] - pts[2 * i + 1]) * f];
  };
  const out = [...at(s0)];
  for (let i = 1; i < n - 1; i++) if (cum[i] > s0 + 0.05 && cum[i] < s1 - 0.05) out.push(pts[2 * i], pts[2 * i + 1]);
  out.push(...at(s1));
  return out;
}

/** A way on a deck that a stair comes up through (bridges.json `notch`: [side, from, to, edge]) → its paving before the
 *  opening, beside it and after it: [{ pts, ys, width }]. */
export function roundNotch(pts, ys, width, [side, from, to, edge]) {
  const pl = polyline(pts, ys), hw = width / 2;
  const beside = side > 0 ? [-hw, edge - 0.05] : [edge + 0.05, hw];
  return [deckPiece(pl, 0, from, -hw, hw), deckPiece(pl, from, to, ...beside), deckPiece(pl, to, pl.L, -hw, hw)];
}

/** The paving of a deck from `a` to `b` m along it, between `u0` and `u1` across: { pts, ys, width }. */
function deckPiece(pl, a, b, u0, u1) {
  const out = { pts: [], ys: [], width: u1 - u0 }, u = (u0 + u1) / 2, q = {};
  const put = (t) => { pl.at(t, q); out.pts.push(q.x - q.tz * u, q.z + q.tx * u); out.ys.push(q.y); };
  put(a);
  for (let i = 1; i < pl.n - 1; i++) if (pl.s[i] > a + 0.05 && pl.s[i] < b - 0.05) put(pl.s[i]);
  put(b);
  return out;
}

/** Render style for one way, or null (not drawn). */
export function wayStyle(w, hints) {
  // (a through-tunnel with `ys` runs on the grade between its portals: drawn like a deck, QA w12 oldtown-01)
  if ((w.tunnel && !w.ys) || w.indoor || w.area || ARCHED.walks.has(w.id)) return null;     // (those lie on the pavements of the street beside them)
  const k = w.kind;
  if (SKIP_KINDS.has(k)) return null;
  if (hints.lift.has(w.id)) return null;
  if (w.footway === 'crossing') return null;   // (its bars: markings.json)
  if (k === 'steps') return { type: 'steps', mat: 'steps', level: 2 };
  const s = w.surface;
  if (WOOD.has(s)) return { type: 'ribbon', mat: 'wood', level: MOTOR.has(k) ? 3 : 2 };
  if (MOTOR.has(k)) {
    if (SETT.has(s)) return { type: 'ribbon', mat: 'pavers', level: 3 };
    if (STONE.has(s)) return { type: 'ribbon', mat: 'sidewalk', level: 3 };
    if (UNPAVED.has(s) || (k === 'track' && !s)) return { type: 'ribbon', mat: 'gravel', level: 0.5 };
    const centre = CENTRE_LINE.has(k) && !w.oneway && w.laneMarkings !== false && w.width >= 6;
    return { type: 'ribbon', mat: 'asphalt', level: k === 'service' || k === 'track' ? 3 : 4, centre };
  }
  // inside a paved square (any material, pipeline/roads/build_roads.py build_areas): the square is the
  // surface — a ribbon on it would z-fight with it
  if (hints.inSlabs?.has(w.id) || hints.inArea?.has(w.id)) return null;
  if (k === 'pedestrian' && UNPAVED.has(s)) return { type: 'ribbon', mat: 'gravel', level: 0 };     // (w19: twelve gravel walks lay in slabs)
  if (k === 'pedestrian') return { type: 'ribbon', mat: s === 'asphalt' ? 'asphalt' : s && !SETT.has(s) && s !== 'paved' ? 'sidewalk' : 'pavers', level: 2 };
  if (hints.inSquare.has(w.id) || SETT.has(s)) return { type: 'ribbon', mat: 'pavers', level: 2 };
  if (UNPAVED.has(s) || ((k === 'path' || k === 'bridleway') && !s)) return { type: 'ribbon', mat: 'gravel', level: 0 };
  // (its own surface counts: a path of asphalt is no band of paving stones over the asphalt it crosses; pavements keep their look, on bridges too)
  if ((s === 'asphalt' || !s) && w.footway !== 'sidewalk' && !w.bridge) return { type: 'ribbon', mat: 'asphalt', level: 1.2, foot: true };
  return { type: 'ribbon', mat: 'sidewalk', level: 1 };
}

/** Where a street paved with stone runs through and streets of asphalt only end in it, the stone runs on under the wheels and the asphalt stops at its edge
 *  (w19: Rue du Petit-Chêne, aerial photo of 2023; it lay as a dark patch on the setts up to the middle). → { cut: way id → [m at its start, m at its end], nodes } */
const STONE_CROSSING = 256362033, UNDER_STONE = 0.8;   // Petit-Chêne / Mornex / Sainte-Luce: setts on the whole crossing; a render level under every stone
export function stoneThrough(roads, hints) {
  const at = new Map(), cut = new Map(), nodes = new Set();
  for (const w of roads.ways) {
    if (w.bridge || w.tunnel || w.area || !(w.nodes?.length > 1) || !(MOTOR.has(w.kind) || w.kind === 'pedestrian')) continue;
    const st = wayStyle(w, hints), n = w.nodes.length, stone = st ? st.mat === 'pavers' : SETT.has(w.surface);          // (no style of its own: in a square)
    if (!stone && st?.mat !== 'asphalt') continue;
    for (let k = 0; k < n; k++) for (const d of [-1, 1]) {
      if (k + d < 0 || k + d >= n) continue;
      const x = w.pts[2 * (k + d)] - w.pts[2 * k], z = w.pts[2 * (k + d) + 1] - w.pts[2 * k + 1], l = Math.hypot(x, z) || 1;
      const arm = { w, k, x: x / l, z: z / l, stone, end: k === 0 || k === n - 1 };
      if (at.has(w.nodes[k])) at.get(w.nodes[k]).push(arm); else at.set(w.nodes[k], [arm]);
    }
  }
  const through = (A) => A.some((a, i) => A.some((b, j) => j > i && a.x * b.x + a.z * b.z < -0.5));
  for (const [node, arms] of at) {
    const S = arms.filter((a) => a.stone && a.w.width >= 4), T = arms.filter((a) => !a.stone);
    if (!T.length || !S.length || !through(S) || ((through(T) || T.some((a) => !a.end)) && node !== STONE_CROSSING)) continue;
    nodes.add(node);
    for (const a of T) {
      const m = Math.max(...S.map((b) => { const sin = Math.abs(a.x * b.z - a.z * b.x); return a.x * b.x + a.z * b.z < -0.87 ? 0 : b.w.width / 2 / Math.max(0.35, sin); }));
      const c = cut.get(a.w.id) ?? cut.set(a.w.id, [0, 0]).get(a.w.id); c[a.k ? 1 : 0] = Math.max(c[a.k ? 1 : 0], m);
    }
  }
  return { cut, nodes };
}

// ---------------------------------------------------------------------------------------------
/** Polyline helper over flat pts [x0,z0,...] (+ optional ys): arc length, point/tangent at s. */
export function polyline(pts, ys = null) {
  const xs = [], zs = [], yv = [], s = [0];
  for (let i = 0; i < pts.length / 2; i++) {
    const x = pts[2 * i], z = pts[2 * i + 1];
    if (xs.length && Math.hypot(x - xs[xs.length - 1], z - zs[zs.length - 1]) < 1e-3) continue;
    if (xs.length) s.push(s[s.length - 1] + Math.hypot(x - xs[xs.length - 1], z - zs[zs.length - 1]));
    xs.push(x); zs.push(z); yv.push(ys ? ys[i] : 0);
  }
  const L = s[s.length - 1];
  let hint = 0;
  function at(t, out = {}) {
    if (t <= 0) hint = 0;
    while (hint > 0 && s[hint] > t) hint--;
    while (hint < s.length - 2 && s[hint + 1] < t) hint++;
    const i = Math.min(hint, s.length - 2);
    const seg = s[i + 1] - s[i] || 1;
    const f = Math.max(0, Math.min(1, (t - s[i]) / seg));
    const dx = (xs[i + 1] - xs[i]) / seg, dz = (zs[i + 1] - zs[i]) / seg;
    out.x = xs[i] + (xs[i + 1] - xs[i]) * f; out.z = zs[i] + (zs[i + 1] - zs[i]) * f;
    out.y = yv[i] + (yv[i + 1] - yv[i]) * f; out.tx = dx; out.tz = dz;
    return out;
  }
  return { xs, zs, ys: yv, s, L, at, n: xs.length };
}

/** Lane centres of a way (roads.json `lc`, cm right of its line) as one number for the shader's wheel tracks; 0: not known.
 *  (first centre in dm + 128) x 512 + (distance apart in dm - 20) x 8 + how many - 1, + 1 */
export function laneCode(w) {
  const c = w.lc?.flat().sort((a, b) => a - b);
  if (!c?.length) return 0;
  const n = Math.min(8, c.length), gap = n > 1 ? (c[n - 1] - c[0]) / (n - 1) : 300;
  const q = (v, most) => Math.max(0, Math.min(most, Math.round(v)));
  return 1 + (n - 1) + 8 * q(gap / 10 - 20, 63) + 512 * q(c[0] / 10 + 128, 255);
}

/**
 * Lateral bounds of a ribbon that follow the street's section: `at(s)` sets u0 (its right edge) and u1 (its left one), m right of
 * the way's line; they bend at `stops` (`fixed`: a row of points has to lie there). `s0`: where the ribbon's points begin on the way.
 * A carriageway also has its `tag(s)`: setts along the kerbs only where one stands (`runs` of planCurbs), and its lanes.
 */
export function carriageSpan(sec, { s0 = 0, runs = [], lanes = 0 } = {}) {
  const K = runs.map((r) => [r.side > 0 ? 1 : 2, r.samples[0].t - s0, r.samples[r.samples.length - 1].t - s0]);
  return {
    u0: 0, u1: 0, stops: sec.s.map((v) => v - s0), fixed: K.flatMap((k) => [k[1], k[2]]), reach: sec.widest,
    at(s) { this.u0 = sec.kerb(s + s0, 1); this.u1 = -sec.kerb(s + s0, -1); },
    tag(s) { let t = 4 * lanes; for (const k of K) if (s > k[1] && s < k[2]) t |= k[0]; return t; },
  };
}
/** The pavement behind the kerb on one side. made: what of, [[up to m, tag], ...] (pavement.js): another surface begins with a straight joint. */
export function stripSpan(sec, side, s0 = 0, made = null) {
  return {
    u0: 0, u1: 0, stops: sec.s.map((v) => v - s0), reach: sec.widest + 6, least: 0.1,
    ...(made ? { fixed: made.slice(0, -1).map(([to]) => to - s0), tag(s) { return (made.find(([to]) => s + s0 < to) ?? made[made.length - 1])[1]; } } : {}),
    at(s) { const k = sec.kerb(s + s0, side), p = k + sec.pavement(s + s0, side); this.u0 = side > 0 ? p : -k; this.u1 = side > 0 ? k : -p; },
  };
}

/**
 * Ribbon along pts. Draped (hf + OFF) unless `ys` (bridge deck heights) is given.
 * Adds a centre vertex row for wide ribbons so convex cross-profiles don't sink.
 * `span`: bounds that change along the way instead of ± width / 2 (carriageSpan, stripSpan), drawn between `from` and `to` m;
 * `ends`: [normal at the start, normal at the end], where the next way goes on without a seam.
 */
export function ribbon(geo, hf, pts, width, level, ys = null, { tunnel = false, plain = false, span = null, from = 0, to = Infinity, ends = null } = {}) {
  const pl = polyline(pts, ys);
  if (pl.n < 2) return;
  const hw = span ? span.reach : width / 2;
  if (hf.around) {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, m = 2.3 * hw + 1;
    for (let i = 0; i < pl.n; i++) { x0 = Math.min(x0, pl.xs[i]); x1 = Math.max(x1, pl.xs[i]); z0 = Math.min(z0, pl.zs[i]); z1 = Math.max(z1, pl.zs[i]); }
    hf = hf.around(x0 - m, z0 - m, x1 + m, z1 + m);
  }
  const n = pl.n;
  // segment left-normals
  const snx = [], snz = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pl.xs[i + 1] - pl.xs[i], dz = pl.zs[i + 1] - pl.zs[i], l = Math.hypot(dx, dz) || 1;
    snx.push(-dz / l); snz.push(dx / l);
  }
  // samples
  const S = []; // {x,z,mx,mz,vert,s,y}
  for (let i = 0; i < n - 1; i++) {
    let mx, mz;
    if (i === 0) { mx = ends?.[0]?.[0] ?? snx[0]; mz = ends?.[0]?.[1] ?? snz[0]; } else {
      let ax = snx[i - 1] + snx[i], az = snz[i - 1] + snz[i];
      const l = Math.hypot(ax, az);
      if (l < 1e-6) { ax = snx[i]; az = snz[i]; } else { ax /= l; az /= l; }
      const sc = 1 / Math.max(0.45, ax * snx[i] + az * snz[i]);
      mx = ax * sc; mz = az * sc;
    }
    const segL = pl.s[i + 1] - pl.s[i];
    if (span) {          // rows at the way's points, where the section bends, and STEP apart between them
      const a = pl.s[i], b = pl.s[i + 1], at = [a], fix = [...(span.fixed || []), from, to];
      for (const v of [...span.stops, ...fix].sort((x, y) => x - y)) if (v > at[at.length - 1] + 0.05 && v < b - 0.05) at.push(v);
      at.push(b);
      for (let q = 0; q < at.length - 1; q++) {
        const n1 = Math.max(1, Math.ceil((at[q + 1] - at[q]) / (ys ? 8 : STEP)));
        for (let j = 0; j < n1; j++) {
          const sj = at[q] + ((at[q + 1] - at[q]) * j) / n1, f = (sj - a) / (segL || 1), fixed = j === 0 && fix.some((x) => Math.abs(x - sj) < 0.06), v = fixed || (j === 0 && q === 0);
          if (sj < from - 0.06 || sj > to + 0.06) continue;
          S.push({
            x: pl.xs[i] + (pl.xs[i + 1] - pl.xs[i]) * f, z: pl.zs[i] + (pl.zs[i + 1] - pl.zs[i]) * f, y: pl.ys[i] + (pl.ys[i + 1] - pl.ys[i]) * f,
            mx: v && q === 0 ? mx : snx[i], mz: v && q === 0 ? mz : snz[i], vert: v, fixed, s: sj,
          });
        }
      }
      continue;
    }
    const k = Math.max(1, Math.ceil(segL / (ys ? 8 : STEP)));
    for (let j = 0; j < k; j++) {
      const f = j / k;
      S.push({
        x: pl.xs[i] + (pl.xs[i + 1] - pl.xs[i]) * f, z: pl.zs[i] + (pl.zs[i + 1] - pl.zs[i]) * f,
        y: pl.ys[i] + (pl.ys[i + 1] - pl.ys[i]) * f,
        mx: j === 0 ? mx : snx[i], mz: j === 0 ? mz : snz[i], vert: j === 0, s: pl.s[i] + segL * f,
      });
    }
  }
  if (pl.L <= to + 0.06) S.push({ x: pl.xs[n - 1], z: pl.zs[n - 1], y: pl.ys[n - 1], mx: ends?.[1]?.[0] ?? snx[n - 2], mz: ends?.[1]?.[1] ?? snz[n - 2], vert: true, s: pl.L });
  if (S.length < 2) return;
  for (let k = 1; k < S.length - 1; k++) if (S[k].vert && !S[k].fixed) {     // where the way runs straight on through one of its points nothing bends
    const [a, p, b] = [S[k - 1], S[k], S[k + 1]], ux = p.x - a.x, uz = p.z - a.z, vx = b.x - p.x, vz = b.z - p.z;
    if (Math.abs(ux * vz - uz * vx) < 0.02 * Math.hypot(ux, uz) * Math.hypot(vx, vz) && ux * vx + uz * vz > 0) S[k].vert = false;
  }

  // heights along both edges; between them drape.js adds a vertex wherever the ground asks for one (w19: rows of up to 9 points across, whether it
  // did or not, were a fifth of the asphalt)
  const cols = 2, U = new Float64Array(S.length * cols), H = new Float64Array(S.length * cols);
  const off = OFF + level * LV, ground = ys ? null : streetGround(hf);
  for (let k = 0; k < S.length; k++) {
    const p = S[k];
    let u0 = hw, u1 = -hw;
    if (span) { span.at(p.s); u0 = span.u0; u1 = span.u1; }
    U[2 * k] = u0; U[2 * k + 1] = u1;
    // (the cross section follows the ground, but not up a wall or bank beside the way: streetGround)
    for (let c = 2 * k; c < 2 * k + 2; c++) H[c] = ys ? p.y + DECK_UP + level * LV : ground(p.x + p.mx * U[c], p.z + p.mz * U[c], p.x, p.z) + off;
  }
  // Which samples each edge keeps (1: right, 2: left). Where the way bends both, for good (+ 4, + 8); where the street's width does, the edge that
  // bends, and the other one too when it is a real step: the middle between the kerbs, by which the lanes wear, moves with it.
  const keep = new Uint8Array(S.length), D = S.map((p, k) => (k ? Math.hypot(p.x - S[k - 1].x, p.z - S[k - 1].z) : 0));
  for (let k = 1; k < S.length; k++) D[k] += D[k - 1];
  /** How far `A` (of edge c) leaves the straight line from sample a to b. */
  const bow = (A, c, a, b) => {
    const v = A[2 * a + c], g = (A[2 * b + c] - v) / (D[b] - D[a] || 1);
    let most = 0;
    for (let m = a + 1; m < b; m++) most = Math.max(most, Math.abs(v + g * (D[m] - D[a]) - A[2 * m + c]));
    return most;
  };
  keep[0] = keep[S.length - 1] = 15;
  for (let k = 1; k < S.length - 1; k++) if (S[k].vert || ys) keep[k] = 15;
  if (span) for (const c of [0, 1]) for (let k = 1, last = 0; k < S.length - 1; k++) {
    const d = keep[k] === 15 ? 0 : bow(U, c, last, k + 1);
    if (d > EDGE_STEP) keep[k] = 15; else if (d > EDGE_TOL) keep[k] |= 5 << c;
    if (keep[k] & (4 << c)) last = k;
  }
  if (!ys) for (const c of [0, 1]) for (let k = 1, last = 0; k < S.length - 1; k++) {
    if (keep[k] & (4 << c) || bow(H, c, last, k + 1) > SIMPLIFY_TOL) { keep[k] |= 1 << c; last = k; }
  }
  if (!tunnel) {
    // on the ground: the kept samples are the first guess, drape.js adds vertices where the ground still sticks out
    PATCH.reset(plain ? 0 : pl.L, !!ys);
    const put = (k, c) => { const p = S[k], q = 2 * k + c; return PATCH.vert(p.x + p.mx * U[q], p.z + p.mz * U[q], H[q], U[q], p.s, ys ? H[q] : p.x, p.z, keep[k] >> (2 + c) & 1); };
    let a = put(0, 0), b = put(0, 1), seg = S[0].vert ? 1 : 0;
    for (let k = 1; k < S.length; k++) {
      // a strip: every triangle lies between the one before it and the next
      const t = PATCH.nt, more = k < S.length - 1;
      if (keep[k] & 1) { const v = put(k, 0); PATCH.tri(a, v, b, -1, more || keep[k] & 2 ? t + 1 : -1, t - 1, seg); a = v; }
      if (keep[k] & 2) { const v = put(k, 1), n = PATCH.nt; PATCH.tri(b, a, v, n - 1, more ? n + 1 : -1, -1, seg); b = v; }
      if (S[k].vert) seg++;        // lat bends at the way's own points
    }
    // (a deck is level across; where the ground at its ends stands a little over it, that is what one rides on)
    PATCH.fit(hf, ys ? (x, z, deck) => { const h = hf.getHeight(x, z) + off; return h > deck && h < deck + 0.6 ? h : deck; }
      : (x, z, cx, cz) => ground(x, z, cx, cz) + off, off);
    if (!ys) PATCH.thin();
    emitPatch(geo, hf, PATCH, level, !!ys, span?.tag ? span : null);
    return;
  }
  let prev = null;
  for (let k = 0; k < S.length; k++) {
    if (!keep[k]) continue;
    const p = S[k];
    const row = [];
    for (let c = 0; c < cols; c++) {
      const x = p.x + p.mx * U[k * cols + c], z = p.z + p.mz * U[k * cols + c];
      geo.lat = U[k * cols + c];
      row.push(geo.v(x, H[k * cols + c], z, 0, 1, 0, 0, 0, level));
    }
    if (prev) {
      for (let c = 0; c < row.length - 1; c++) {
        geo.up(prev[c], row[c], prev[c + 1]);
        geo.up(prev[c + 1], row[c], row[c + 1]);
      }
    }
    prev = row;
  }
  geo.lat = 0;
}

const PATCH = new Patch();      // reused by every ribbon and disc
/** A patch into geo; uv = m along the way, m left to its end (0, 0: no way): the shader lays repairs by it.
 *  `span` (carriageSpan): distances from the middle between the kerbs, and a tag for every piece of the street. */
function emitPatch(geo, hf, m, level, flat = false, span = null) {
  const nrm = { x: 0, y: 1, z: 0 }, hw0 = geo.hw, tag0 = geo.tag, made = new Map();
  let tag = tag0, at = null;
  const vertex = (n) => {
    if (at[n] >= 0) return at[n];
    if (!flat) hf.getNormal(m.x[n], m.z[n], nrm);
    geo.lat = geo.off = m.lat[n];
    if (span) { span.at(m.al[n]); geo.lat -= (span.u0 + span.u1) / 2; geo.hw = Math.max(span.least ?? 0.6, (span.u0 - span.u1) / 2); }
    return (at[n] = geo.v(m.x[n], m.y[n], m.z[n], nrm.x, nrm.y, nrm.z, m.len && m.al[n], m.len && m.len - m.al[n], level));
  };
  const use = (t) => { geo.tag = tag = t; at = made.get(t); if (!at) made.set(t, at = []); };
  use(tag0);
  // on the ground no street or path hangs down a wall or a bank, as no square does (w19)
  const up = (a, b, c) => { if (flat || paved(geo, a, b, c, LEDGE)) geo.up(a, b, c); };
  const whole = (a, b, c) => up(vertex(a), vertex(b), vertex(c));
  // none over a stair's opening (src/world/stairs): cut along its edge, there on the ground beside it
  const off = OFF + level * LV, pits = flat ? null : hf.pits ?? null;
  const put = !pits ? whole : (a, b, c) => {
    const { x: X, z: Z } = m, T = [[X[a], Z[a]], [X[b], Z[b]], [X[c], Z[c]]], rings = pits.rings(T);
    if (!rings) return whole(a, b, c);
    let parts = [T];
    for (const r of rings) parts = parts.flatMap((q) => without(q, r));
    if (parts.length === 1 && parts[0] === T) return whole(a, b, c);
    const D = (Z[b] - Z[c]) * (X[a] - X[c]) + (X[c] - X[b]) * (Z[a] - Z[c]), I = [a, b, c];
    if (Math.abs(D) < 1e-9) return;
    for (const P of parts) {
      let mx = 0, mz = 0;
      for (const p of P) { mx += p[0] / P.length; mz += p[1] / P.length; }
      const ids = P.map((p) => {
        const k = T.indexOf(p); if (k >= 0) return vertex(I[k]);
        const [x, z] = p, u = ((Z[b] - Z[c]) * (x - X[c]) + (X[c] - X[b]) * (z - Z[c])) / D, v = ((Z[c] - Z[a]) * (x - X[c]) + (X[a] - X[c]) * (z - Z[c])) / D, mix = (q) => u * q[a] + v * q[b] + (1 - u - v) * q[c];
        const l = Math.hypot(mx - x, mz - z) || 1, q = Math.min(0.02, l / 2) / l, plane = mix(m.y), h = hf.getHeight(x + (mx - x) * q, z + (mz - z) * q) + off, y = h < plane - 0.6 ? plane : h, al = mix(m.al); // (not down the gap to a wall that stands beside it)
        hf.getNormal(x + (mx - x) * q, z + (mz - z) * q, nrm);
        geo.lat = geo.off = mix(m.lat);
        if (span) { span.at(al); geo.lat -= (span.u0 + span.u1) / 2; geo.hw = Math.max(span.least ?? 0.6, (span.u0 - span.u1) / 2); }
        return geo.v(x, y, z, nrm.x, nrm.y, nrm.z, m.len && al, m.len && m.len - al, level);
      });
      for (let k = 1; k + 1 < ids.length; k++) up(ids[0], ids[k], ids[k + 1]);
    }
  };
  for (let t = 0, k = m.nt; t < k; t++) {
    if (span) { const s = span.tag((m.al[m.V[3 * t]] + m.al[m.V[3 * t + 1]] + m.al[m.V[3 * t + 2]]) / 3); if (s !== tag) use(s); }
    m.trim(t, put);
  }
  geo.lat = 0; geo.off = 0; geo.hw = hw0; geo.tag = tag0;
}

/** Filled disc at a junction node (draped or flat at y). */
export function disc(geo, hf, x, z, r, level, y = null, top = null, fit = true, rings = []) {
  // (on the ribbons now: fewer sides needed; `rings`, w20: the islands of a roundabout it would reach into: it ends at their kerb)
  const seg = rings.length ? 48 : r > 4 ? 20 : r > 2 ? 10 : 5;
  const off = OFF + level * LV;
  // draped discs sit on the ribbons that meet there (`top`: their drawn surface, + 1 mm), so no polygon stands
  // over them and cuts the crossing paint (QA w11 flon-16, slopes-12, stfrancois-08); off them, on the ground
  const vy = (px, pz) => {
    if (y !== null) return y + DECK_UP + level * LV;
    const h = hf.getHeight(px, pz), t = top ? top(px, pz, h) : -Infinity;
    return t > -Infinity ? t + 0.001 : h + off;
  };
  PATCH.reset(0, y !== null);
  PATCH.vert(x, z, vy(x, z), 0, 0, x, z);
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2, ux = Math.cos(a), uz = Math.sin(a), d = rings.reduce((m, q) => Math.min(m, toRing(q, x, z, ux, uz)), r), px = x + ux * d, pz = z + uz * d;
    PATCH.vert(px, pz, vy(px, pz), 0, 0, px, pz);
    PATCH.tri(0, i + 1, ((i + 1) % seg) + 1, (i + seg - 1) % seg, -1, (i + 1) % seg, 0);
  }
  if (y === null && fit) { PATCH.fit(hf, vy, off); PATCH.thin(); }
  emitPatch(geo, hf, PATCH, level, y !== null);
}

/** How far it is from (x, z) in the direction (ux, uz) to the ring [x, z, x, z …], Infinity: never. */
function toRing(ring, x, z, ux, uz) {
  let d = Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j] - x, az = ring[j + 1] - z, ex = ring[i] - ring[j], ez = ring[i + 1] - ring[j + 1], den = ux * ez - uz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = (ax * ez - az * ex) / den, f = (ax * uz - az * ux) / den;
    if (t > 0 && f >= 0 && f <= 1 && t < d) d = t;
  }
  return d;
}

/** Dashed marking along a polyline (centre dashes). */
export function dashes(geo, hf, pts, ys, { dash, gap, width, start = 0, end = 0, level = 6, color }) {
  const pl = polyline(pts, ys);
  if (pl.L < dash) return;
  const hw = width / 2;
  const nrm = { x: 0, y: 1, z: 0 };
  const off = OFF + level * LV + PAINT_UP;
  const p = {};
  const period = dash + gap;
  // centre the pattern on the line
  const usable = pl.L - start - end;
  if (usable < dash) return;
  const count = Math.floor((usable + gap) / period);
  const s0 = start + (usable - (count * period - gap)) / 2;
  for (let d = 0; d < count; d++) {
    const a = s0 + d * period;
    const sub = dash > 1.6 ? 2 : 1;
    let prev = null;
    for (let q = 0; q <= sub; q++) {
      pl.at(a + (dash * q) / sub, p);
      const nx = -p.tz, nz = p.tx;
      const row = [];
      for (const u of (width > 3 ? [hw, 0, -hw] : [hw, -hw])) {
        const x = p.x + nx * u, z = p.z + nz * u;
        const y = ys ? p.y + DECK_UP + PAINT_UP + level * LV : hf.getHeight(x, z) + off;
        if (ys) { nrm.x = 0; nrm.y = 1; nrm.z = 0; } else hf.getNormal(x, z, nrm);
        row.push(geo.v(x, y, z, nrm.x, nrm.y, nrm.z, 0, 0, level, color));
      }
      if (prev) for (let c = 0; c < row.length - 1; c++) { geo.up(prev[c], row[c], prev[c + 1]); geo.up(prev[c + 1], row[c], row[c + 1]); }
      prev = row;
    }
  }
}

const RISER_MIN = 0.12, PT = {}; // m per step, unless the treads would get shorter than 0.32 m
const SOLID_FROM = 0.06; // m a tread's side may hang clear of the ground along its whole length
/** Stairs: real treads + risers following the terrain (or bridge deck) profile. */
export function stairs(geo, hf, pts, ys, width, stepCount, ramp = false) {
  const pl = polyline(pts, ys);
  if (pl.L < 0.6) return;
  let n = Math.max(1, Math.round(pl.L / 0.32));
  if (!ys) {
    // a gentle flight has deeper treads, not 3 cm ripples (w14): as many steps as its climb needs at RISER_MIN each
    let climb = 0;
    for (let k = 0, h0; k <= n; k++) { pl.at((pl.L * k) / n, PT); const h = hf.getHeight(PT.x, PT.z); if (k) climb += Math.abs(h - h0); h0 = h; }
    n = Math.max(1, Math.ceil(pl.L / 0.9), Math.min(n, Math.ceil(climb / RISER_MIN)));
  }
  if (stepCount && pl.L / stepCount > 0.22 && pl.L / stepCount < 0.9) n = stepCount;
  const hw = width / 2;
  const p = {};
  // a switchback stair (flight, turn > 100°, flight back: slopes-02 by the M2 overpass) climbs evenly
  // from end to end; the heightfield across its folded flights is meaningless
  let fold = false;
  const segs = [];
  for (let i = 0; i + 3 < pts.length; i += 2) {
    const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], l = Math.hypot(dx, dz) || 1;
    segs.push([dx / l, dz / l]);
  }
  // (a turn > 100°, or two turns in a row that send the stair back the way it came)
  for (let i = 1; !ys && i < segs.length; i++) {
    const c1 = segs[i - 1][0] * segs[i][0] + segs[i - 1][1] * segs[i][1];
    const c2 = i > 1 ? segs[i - 2][0] * segs[i][0] + segs[i - 2][1] * segs[i][1] : 1;
    if (c1 < -0.17 || c2 < -0.5) fold = true;
  }
  if (fold) {
    // one straight flight per leg, climbing evenly by arc length from end to end
    const y0 = hf.getHeight(pts[0], pts[1]), y1 = hf.getHeight(pts[pts.length - 2], pts[pts.length - 1]);
    let acc = 0;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const l = Math.hypot(pts[i + 2] - pts[i], pts[i + 3] - pts[i + 1]);
      const ya = y0 + ((y1 - y0) * acc) / pl.L, yb = y0 + ((y1 - y0) * (acc + l)) / pl.L;
      acc += l;
      stairs(geo, hf, pts.slice(i, i + 4), [ya, yb], width, stepCount ? Math.max(1, Math.round((stepCount * l) / pl.L)) : 0);
    }
    return;
  }
  const y0 = 0, y1 = 0;
  const B = []; // boundaries: {x,z,nx,nz,hl,hr}
  for (let k = 0; k <= n; k++) {
    pl.at((pl.L * k) / n, p);
    const nx = -p.tz, nz = p.tx;
    const xl = p.x + nx * hw, zl = p.z + nz * hw, xr = p.x - nx * hw, zr = p.z - nz * hw;
    const yf = y0 + ((y1 - y0) * k) / n;
    let hl = ys ? p.y : fold ? yf : hf.getHeight(xl, zl), hr = ys ? p.y : fold ? yf : hf.getHeight(xr, zr);
    if (!ys && !fold) {
      // level treads over the highest ground across the flight (edges, quarter points, centre): the terrain
      // bulged through tilted treads as dark triangles (QA w12 oldtown-07, Escaliers Marc-Louis-Arlaud)
      let m = Math.max(hl, hr);
      for (const f of [-0.5, 0, 0.5]) m = Math.max(m, hf.getHeight(p.x + nx * hw * f, p.z + nz * hw * f));
      hl = hr = m;
    }
    B.push({ x: p.x, z: p.z, tx: p.tx, tz: p.tz, xl, zl, xr, zr, hl, hr });
  }
  // level of each tread: the higher of its two edges, and of the ground's crest between them when it is deep
  const crest = (k) => {
    if (ys || pl.L / n < 0.4) return -Infinity;
    pl.at((pl.L * (k + 0.5)) / n, PT);
    let m = -Infinity;
    for (const f of [-1, 0, 1]) m = Math.max(m, hf.getHeight(PT.x - PT.tz * hw * f, PT.z + PT.tx * hw * f));
    return m;
  };
  const T = [];
  for (let k = 0; k < n; k++) { const c = crest(k); T.push([Math.max(B[k].hl, B[k + 1].hl, c), Math.max(B[k].hr, B[k + 1].hr, c)]); }
  const o = OFF + 0.006;
  const lv = 2;
  if (ramp) {
    // a smooth strip for the wheels along the right edge (OSM ramp:bicycle, w19), from nosing to nosing
    const e0 = hw - 0.42, e1 = hw - 0.07, row = [];
    for (let k = 0; k <= n; k++) {
      const q = B[k], y = Math.max(T[Math.max(k - 1, 0)][1], T[Math.min(k, n - 1)][1]) + o + 0.03;
      const at = (d, h, side) => geo.v(q.x + q.tz * d, h, q.z - q.tx * d, side * q.tz, side ? 0 : 1, -side * q.tx, 0.5, 0.5, lv);
      row.push([at(e0, y, 0), at(e1, y, 0), at(e0, y, -1), at(e0, y - 0.25, -1)]);
      if (!k) continue;
      const [a, b] = [row[k - 1], row[k]];
      geo.up(a[0], b[0], a[1]); geo.up(a[1], b[0], b[1]);
      geo.t(a[2], a[3], b[2]); geo.t(b[2], a[3], b[3]);
    }
  }
  for (let k = 0; k < n; k++) {
    const a = B[k], b = B[k + 1];
    const yl = T[k][0] + o, yr = T[k][1] + o;
    // tread (uv.y along: 0 at the front edge -> 1 at the back, for the nosing stripe)
    const up = b.hl + b.hr > a.hl + a.hr; // stairs climb toward b
    const v0 = up ? 1 : 0, v1 = up ? 0 : 1;
    const i0 = geo.v(a.xl, yl, a.zl, 0, 1, 0, 0, v0, lv), i1 = geo.v(a.xr, yr, a.zr, 0, 1, 0, 1, v0, lv);
    const i2 = geo.v(b.xl, yl, b.zl, 0, 1, 0, 0, v1, lv), i3 = geo.v(b.xr, yr, b.zr, 0, 1, 0, 1, v1, lv);
    geo.up(i0, i2, i1); geo.up(i1, i2, i3);
    // riser at boundary b between this tread and the next (or at a for the first tread)
    const riser = (c, ylA, yrA, ylB, yrB) => {
      if (Math.abs(ylA - ylB) < 0.01 && Math.abs(yrA - yrB) < 0.01) return;
      const dir = (ylB + yrB > ylA + yrA) ? 1 : -1; // riser faces the lower tread
      const nx = -c.tx * dir, nz = -c.tz * dir;
      const j0 = geo.v(c.xl, ylA, c.zl, nx, 0, nz, 0, 0.98, lv), j1 = geo.v(c.xr, yrA, c.zr, nx, 0, nz, 1, 0.98, lv);
      const j2 = geo.v(c.xl, ylB, c.zl, nx, 0, nz, 0, 0.98, lv), j3 = geo.v(c.xr, yrB, c.zr, nx, 0, nz, 1, 0.98, lv);
      // winding must agree with the normal (double-sided materials flip normals of back faces)
      const wx = -(c.zr - c.zl) * (ylB - ylA), wz = (c.xr - c.xl) * (ylB - ylA);
      if (wx * nx + wz * nz >= 0) { geo.t(j0, j1, j2); geo.t(j1, j3, j2); } else { geo.t(j0, j2, j1); geo.t(j1, j2, j3); }
    };
    if (k + 1 < n) {
      const ylN = T[k + 1][0] + o, yrN = T[k + 1][1] + o;
      riser(b, yl, yr, ylN, yrN);
    }
    // solid sides where a flight stands above the ground (folded switchbacks, stairs up an embankment:
    // QA w11 slopes-09 "floating flights with no stringers"; w14: also where a level tread hangs clear
    // along its whole side on a cross slope, a slab in the air at CHUV's metro doors)
    for (const [ax, az, bx, bz, y, sgn] of [[a.xl, a.zl, b.xl, b.zl, yl, 1], [a.xr, a.zr, b.xr, b.zr, yr, -1]]) {
      // (a flight on a bridge is as thick as its treads: its slab carries it, nothing goes down to the ground)
      const lo = ys ? Math.min(a.hl, b.hl) - 0.1 : -Infinity;
      const ga = Math.max(lo, hf.getHeight(ax, az)), gb = Math.max(lo, hf.getHeight(bx, bz));
      if (y - Math.max(ga, gb) < SOLID_FROM && y - Math.min(ga, gb) < 0.4) continue;
      const nx = -a.tz * sgn, nz = a.tx * sgn;
      const j0 = geo.v(ax, y, az, nx, 0, nz, 0, 0.98, lv), j1 = geo.v(bx, y, bz, nx, 0, nz, 1, 0.98, lv);
      const j2 = geo.v(ax, ga - 0.05, az, nx, 0, nz, 0, 0.98, lv), j3 = geo.v(bx, gb - 0.05, bz, nx, 0, nz, 1, 0.98, lv);
      const wx = (bz - az), wz = -(bx - ax);   // (b - a) × down, horizontal: the face normal of (j0, j1, j2)
      if (wx * nx + wz * nz >= 0) { geo.t(j0, j1, j2); geo.t(j1, j3, j2); } else { geo.t(j0, j2, j1); geo.t(j1, j2, j3); }
    }
    const foot = (c, y) => ys && y - hf.getHeight(c.x, c.z) > 1 ? y - 0.3 : Math.min(y, hf.getHeight(c.xl, c.zl), hf.getHeight(c.xr, c.zr), hf.getHeight(c.x, c.z)) - 0.05;
    if (k === 0) { const f = foot(a, Math.min(a.hl, b.hl) + o); riser(a, f, f, yl, yr); }
    if (k === n - 1) { const f = foot(b, Math.min(a.hl, b.hl) + o); riser(b, yl, yr, f, f); }
  }
}

/** Pre-triangulated paved areas (areas.bin: int32 header, per group int16 xz*20 + uint32 indices). */
// Place de la Riponne (w19, report 42): light concrete pavers in fields between darker bands, fitted to the aerial photo. `at`: a point of
// the square, `angle`: direction of the bands (LAID in pipeline/roads/build_roads.py), `step`: m from band to band along and across it,
// `first`: the first one from `at`, `half`: half their width. Its vertices are drawn with angle + 10 (info.x), the shader's sign for this paving.
export const GRID_PAVING = { at: [-56, -1056.83], angle: 2.0215, step: [4.54, 4.69], first: [2.15, 3.98], half: 0.21 };

/** Streets laid in rows of small pale pavers across the street, without bands (w19, report 88: Rue Adrien-Pichard; ROWS in build_roads.py). `at`: a point
 *  of the street, `angle`: direction of the rows. Drawn with angle + 20. */
export const ROW_PAVING = [{ at: [-258.5, -897], angle: 2.927 }];
export const rowPaved = (a, i) => ROW_PAVING.some((r) => Math.abs(a.angle[i] - r.angle) < 1e-4 && Math.hypot(a.xz[2 * i] / 20 - r.at[0], a.xz[2 * i + 1] / 20 - r.at[1]) < 40);

export function decodeAreas(buf) {
  const dv = new DataView(buf);
  const groups = dv.getInt32(0, true);
  const heads = [];
  for (let g = 0; g < groups; g++) heads.push([dv.getInt32(4 + g * 12, true), dv.getInt32(8 + g * 12, true), dv.getInt32(12 + g * 12, true)]);
  let off = 4 + groups * 12;
  const out = {};
  const names = ['pavers', 'asphalt', 'slabs', 'gravel'];
  for (const [mat, nv, nt] of heads) {
    const xz = new Int16Array(buf.slice(off, off + nv * 4));
    off += nv * 4; if (off % 4) off += 4 - (off % 4);
    const idx = new Uint32Array(buf.slice(off, off + nt * 12));
    off += nt * 12;
    out[names[mat]] = { xz, idx };
  }
  // trailer: slab course direction per 'slabs' vertex (uint16, 0..65535 = 0..pi)
  if (out.slabs && off + 4 + out.slabs.xz.length <= buf.byteLength && dv.getUint32(off, true) === 0x31474e41) {
    const a = new Uint16Array(buf.slice(off + 4, off + 4 + out.slabs.xz.length));
    out.slabs.angle = Float32Array.from(a, (v) => (v / 65535) * Math.PI);
    // and the colour of the stone (uint8 r, g, b = albedo x 255, 0 = not measured)
    const n = out.slabs.angle.length;
    off += 4 + 2 * n;
    if (off + 4 + 3 * n <= buf.byteLength && [84, 79, 78, 49].every((c, i) => dv.getUint8(off + i) === c)) out.slabs.tone = new Uint8Array(buf.slice(off + 4, off + 4 + 3 * n));
  }
  return out;
}

/** Does vertex i of the slabs belong to the square with the measured paving? */
export const gridPaved = (a, i) => Math.abs(a.angle[i] - GRID_PAVING.angle) < 1e-4 && Math.hypot(a.xz[2 * i] / 20 - GRID_PAVING.at[0], a.xz[2 * i + 1] / 20 - GRID_PAVING.at[1]) < 120;

// Steeper than this (56 degrees) the ground is a bank or the end of a wall, not a square: no paving on it, the ground itself
// shows there as rock, grass or concrete (w16: slabs climbed the bank beside the Fraisse tunnel like a skate ramp)
// (`low`: steps less than this high are paved all the same). Nor a sliver without area, which draws nothing.
const PAVED = 0.56; // least y of the triangle's normal
const paved = (geo, a, b, c, low = 0) => {
  const p = geo.pos, X = 3 * a, ux = p[3 * b] - p[X], uy = p[3 * b + 1] - p[X + 1], uz = p[3 * b + 2] - p[X + 2];
  const vx = p[3 * c] - p[X], vy = p[3 * c + 1] - p[X + 1], vz = p[3 * c + 2] - p[X + 2];
  const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = nx * nx + ny * ny + nz * nz;
  if (l < 4e-12) return false;
  if (inMouth(p, X, 3 * b, 3 * c)) return false;   // (w20: the ramp of a car park goes down under the square there)
  return ny * ny >= PAVED * PAVED * l || Math.max(0, uy, vy) - Math.min(0, uy, vy) < low;
};

export function areas(geo, hf, a, level) {
  const base = geo.n;
  const nrm = { x: 0, y: 1, z: 0 };
  const off = OFF + level * LV, tone = a.tone;
  let u = 0, w = 0;
  // slabs: course direction in info.x, colour of the stone in uv + tag (index.js)
  const stone = (i) => {
    if (a.angle) geo.seed = a.angle[i] + (gridPaved(a, i) ? 10 : rowPaved(a, i) ? 20 : 0);
    if (tone) { u = tone[3 * i] / 255; w = tone[3 * i + 1] / 255; geo.tag = tone[3 * i + 2] / 255; }
  };
  // a corner right on the edge of a basin or a stair's opening lies on the ground beside it, not on the floor: it is read a little way into its triangle
  let of = null;
  const beside = (i, x, z) => {
    if (!of) { of = new Int32Array(a.xz.length / 2).fill(-1); a.idx.forEach((v, t) => { if (of[v] < 0) of[v] = t - t % 3; }); }
    const mid = (c) => (a.xz[2 * a.idx[of[i]] + c] + a.xz[2 * a.idx[of[i] + 1] + c] + a.xz[2 * a.idx[of[i] + 2] + c]) / 60, dx = mid(0) - x, dz = mid(1) - z, l = Math.hypot(dx, dz) || 1;
    for (const q of [0.03, 0.12, 0.3]) { const X = x + dx / l * q, Z = z + dz / l * q; if (!hf.pits.inside(X, Z)) return hf.getHeight(X, Z); }
    return hf.getHeight(x, z);
  };
  for (let i = 0; i < a.xz.length / 2; i++) {
    const x = a.xz[2 * i] / 20, z = a.xz[2 * i + 1] / 20;
    hf.getNormal(x, z, nrm);
    stone(i);
    geo.v(x, (hf.pits?.inside(x, z) ? beside(i, x, z) : hf.getHeight(x, z)) + off, z, nrm.x, nrm.y, nrm.z, u, w, level);
  }
  const { cutIndex, cuts, cols, res, x0, z0 } = hf, plain = [];
  for (let i = 0; i < a.idx.length; i += 3) {
    const V = [a.idx[i], a.idx[i + 1], a.idx[i + 2]];
    if (cutIndex) {
      // at a wall the ground steps (walls/cut.js): the triangle is cut there too, each piece at its own side's level
      const gx = V.map((v) => (a.xz[2 * v] / 20 - x0) / res), gz = V.map((v) => (a.xz[2 * v + 1] / 20 - z0) / res);
      const ci = Math.floor((gx[0] + gx[1] + gx[2]) / 3), cj = Math.floor((gz[0] + gz[1] + gz[2]) / 3), cut = cutIndex[cj * cols + ci], pit = hf.pits?.cells.get(cj * cols + ci);
      if (cut || pit) {
        const from = V.map((v, k) => [gx[k] - ci, gz[k] - cj]), cell = cut > 1 ? cuts.cell(cut - 2) : null;
        stone(V[0]);
        for (let mask = 0; mask < (cell ? 1 << cell.n : 1); mask++) {
          const whole = cell ? pieceOf(cell.L, cell.n, mask, from) : from;
          if (!whole) continue;
          for (const poly of pit ? hf.pits.around(pit, whole) : [whole]) {   // (none over a stair's opening: src/world/stairs)
          let mx = 0, mz = 0;
          for (const p of poly) { mx += p[0] / poly.length; mz += p[1] / poly.length; }
          hf.faceNormal(ci, cj, mx, mz, nrm);
          const ids = poly.map((p) => {
            const x = x0 + (ci + p[0]) * res, z = z0 + (cj + p[1]) * res, q = 0.01;   // read just inside the piece
            const y = hf.getHeight(x + (mx - p[0]) * res * q, z + (mz - p[1]) * res * q);
            return geo.v(x, y + off, z, nrm.x, nrm.y, nrm.z, u, w, level);
          });
          for (let k = 1; k + 1 < ids.length; k++) if (paved(geo, ids[0], ids[k], ids[k + 1])) geo.up(ids[0], ids[k], ids[k + 1]);
          }
        }
        continue;
      }
    }
    if (paved(geo, base + V[0], base + V[1], base + V[2])) plain.push(V[0], V[1], V[2]);
  }
  geo.seed = 0; geo.tag = 0;
  thinArea(geo, hf, plain, base, off);
}

/** The triangles `idx` (vertices from `base` on) of a square into geo, without the vertices it can do without: areas.bin cuts it at every 2 m
 *  cell, plain or not (w19). Corners shared with a piece cut at a wall stay, and so do those between two kinds of stone. */
function thinArea(geo, hf, idx, base, off) {
  const nt = idx.length / 3, over = new Map(), N = new Int32Array(idx.length).fill(-1), at = new Int32Array(geo.n - base).fill(-1), seen = new Uint8Array(nt), P = geo.pos;
  for (let e = 0; e < idx.length; e++) {      // neighbours across the edges
    const p = idx[e], q = idx[e % 3 === 2 ? e - 2 : e + 1], k = q * 4194304 + p, o = over.get(k);
    if (o === undefined) over.set(p * 4194304 + q, e); else { N[e] = (o / 3) | 0; N[o] = (e / 3) | 0; over.delete(k); }
  }
  const { cutIndex, cols, res, x0, z0, pits } = hf;
  const byCut = (x, z) => {
    if (!cutIndex) return false;
    const i = (x - x0) / res, j = (z - z0) / res;
    for (const u of [i - 0.01, i + 0.01]) for (const v of [j - 0.01, j + 0.01]) { const c = Math.floor(v) * cols + Math.floor(u); if (cutIndex[c] || pits?.cells.has(c)) return true; }
    return false;
  };
  const kind = (v) => [geo.inf[4 * (base + v)], geo.uv[2 * (base + v)], geo.uv[2 * (base + v) + 1], geo.tags[base + v]], same = (a, b) => kind(a).every((q, i) => Math.abs(q - kind(b)[i]) < 0.004);
  const height = (x, z) => hf.getHeight(x, z) + off, no = new Int32Array(nt);
  for (let t0 = 0; t0 < nt; t0++) {
    if (seen[t0]) continue;
    const T = [t0], own = [];                 // one connected square after the other
    seen[t0] = 1;
    for (let k = 0; k < T.length; k++) { no[T[k]] = k; for (let e = 3 * T[k]; e < 3 * T[k] + 3; e++) if (N[e] >= 0 && !seen[N[e]]) { seen[N[e]] = 1; T.push(N[e]); } }
    PATCH.reset();
    const vert = (v) => {
      if (at[v] < 0) { const q = 3 * (base + v); at[v] = PATCH.vert(P[q], P[q + 2], P[q + 1], v, 0, P[q], P[q + 2], byCut(P[q], P[q + 2]) ? 1 : 0); own.push(v); }
      return at[v];
    };
    for (const t of T) {
      const v = [idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]], n = [0, 1, 2].map((k) => (N[3 * t + k] < 0 ? -1 : no[N[3 * t + k]]));
      PATCH.tri(vert(v[0]), vert(v[1]), vert(v[2]), n[0], n[1], n[2], 0);
      for (let k = 0; k < 3; k++) if (!same(v[k], v[(k + 1) % 3])) PATCH.lock[at[v[k]]] = PATCH.lock[at[v[(k + 1) % 3]]] = 1;
    }
    PATCH.aim(hf, height, off);
    PATCH.thin();
    const { V, lat, dead } = PATCH;           // (not through trim: its new points have no number here)
    for (let t = 0; t < PATCH.nt; t++) if (!dead[t]) geo.t(base + lat[V[3 * t]], base + lat[V[3 * t + 1]], base + lat[V[3 * t + 2]]);
    for (const v of own) at[v] = -1;
  }
}

// ---------------------------------------------------------------------------------------------
// Curbs, gutters, drains, manholes (Wave 5, render only: colliders are untouched).
const hash01 = (n) => { let h = (n | 0) ^ 0x9e3779b9; h = Math.imul(h ^ (h >>> 16), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const waySeed = (id) => hash01(id % 2147483647);

/** Uniform grid of items (points or segments with a radius). */
class Grid {
  constructor(cell) { this.c = cell; this.m = new Map(); }
  _k(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  add(x0, z0, x1, z1, r, item) {
    const c = this.c;
    for (let ix = Math.floor((Math.min(x0, x1) - r) / c); ix <= Math.floor((Math.max(x0, x1) + r) / c); ix++) {
      for (let iz = Math.floor((Math.min(z0, z1) - r) / c); iz <= Math.floor((Math.max(z0, z1) + r) / c); iz++) {
        const k = this._k(ix, iz);
        let a = this.m.get(k);
        if (!a) this.m.set(k, (a = []));
        a.push(item);
      }
    }
  }
  at(x, z) { return this.m.get(this._k(Math.floor(x / this.c), Math.floor(z / this.c))) || null; }
}

function segDist(px, pz, s) {
  const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - s.x0) * dx + (pz - s.z0) * dz) / l2));
  return Math.hypot(px - s.x0 - dx * t, pz - s.z0 - dz * t);
}

/**
 * A path pushed off a road at some of its points only makes sudden sideways jumps there (w15, Avenue de Riant-Mont: a
 * triangle of paving on the road, a hole beside it). The shift of every point spreads to its neighbours, EASE m less per
 * m of way. (X0, Z0): the line before; X, Z are changed in place.
 */
const EASE = 0.25;
export function easeShift(X0, Z0, X, Z) {
  const n = X0.length, nx = new Float64Array(n), nz = new Float64Array(n), s = new Float64Array(n), up = new Float64Array(n), dn = new Float64Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), tx = X0[b] - X0[a], tz = Z0[b] - Z0[a], l = Math.hypot(tx, tz) || 1;
    nx[i] = -tz / l; nz[i] = tx / l;
    if (i) s[i] = s[i - 1] + Math.hypot(X0[i] - X0[i - 1], Z0[i] - Z0[i - 1]);
    const dx = X[i] - X0[i], dz = Z[i] - Z0[i], d = Math.hypot(dx, dz), c = dx * nx[i] + dz * nz[i];
    if (d < 1e-3 || Math.abs(c) < 0.5 * d) continue;            // (moved along itself: stays as it is)
    const off = Math.sign(c) * Math.min(d * d / Math.abs(c), 3); // as far across the way as takes it off the road
    if (off > 0) up[i] = off; else dn[i] = -off;
    any = true;
  }
  if (!any) return;
  for (const f of [up, dn]) {
    for (let i = 1; i < n; i++) f[i] = Math.max(f[i], f[i - 1] - EASE * (s[i] - s[i - 1]));
    for (let i = n - 2; i >= 0; i--) f[i] = Math.max(f[i], f[i + 1] - EASE * (s[i + 1] - s[i]));
  }
  for (let i = 0; i < n; i++) {
    const off = up[i] - dn[i];
    if (up[i] > 0 && dn[i] > 0 && Math.hypot(X[i] - X0[i], Z[i] - Z0[i]) > 1e-3) continue;   // roads on both sides
    X[i] = X0[i] + nx[i] * off; Z[i] = Z0[i] + nz[i] * off;
  }
}

/**
 * Paths mapped right along a wall or drop (w15, west end of the Grand-Pont: half the pavement folded down over the wall).
 * ledgeAt: the wall or steep bank (> 45°, LEDGE m high or more) in the ground across a path at (x, z), between u0 and u1 m
 * along (nx, nz) → { a, b: where it begins and ends, d: rise } or null; `within`: it has to touch [-within, within].
 */
const LEDGE = 0.6, LEDGE_STEP = 0.25, LEDGE_ROOM = 0.15, LEDGE_TURN = 1.2;   // (the last: m a ledge comes nearer from one point of the way to the next, 2 m on)
function ledgeAt(hf, x, z, nx, nz, u0, u1, within = Infinity) {
  let best = null, cur = null, last = hf.getHeight(x + nx * u0, z + nz * u0);
  for (let u = u0 + LEDGE_STEP; u <= u1 + 1e-6; u += LEDGE_STEP) {
    const h = hf.getHeight(x + nx * u, z + nz * u), d = h - last;
    if (Math.abs(d) > LEDGE_STEP) {
      if (cur && Math.sign(d) === Math.sign(cur.d)) { cur.b = u; cur.d += d; } else cur = { a: u - LEDGE_STEP, b: u, d };
      if (Math.abs(cur.d) >= LEDGE && cur.a < within && cur.b > -within && (!best || Math.abs(cur.d) > Math.abs(best.d))) best = cur;
    } else cur = null;
    last = h;
  }
  return best;
}
/**
 * Moves the points of a path that has a ledge inside its width across, until it lies wholly on one side: the side its
 * centre line is mostly on, or the high side where it runs on the edge itself. → did anything move
 */
function ledgeShift(hf, X, Z, hw) {
  const n = X.length, NX = new Float64Array(n), NZ = new Float64Array(n), at = new Array(n).fill(null), R = hw + 2;
  let any = false;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1), tx = X[b] - X[a], tz = Z[b] - Z[a], l = Math.hypot(tx, tz) || 1;
    NX[i] = -tz / l; NZ[i] = tx / l;
    at[i] = ledgeAt(hf, X[i], Z[i], NX[i], NZ[i], -R, R, hw - 0.1);
    any ||= !!at[i];
  }
  if (!any) return false;
  const O = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    if (!at[i]) continue;
    let j = i, m = 0, vote = 0, high = 0;                       // a run of ledge points, holes of up to 4 points in it
    for (let k = i; k < n && k - j <= 5; k++) {
      if (!at[k]) continue;
      const mid = (at[k].a + at[k].b) / 2;
      if (Math.abs(mid - (at[j].a + at[j].b) / 2) > LEDGE_TURN * (k - j)) break;   // another one, on the other side of a lane: it goes by itself
      j = k; m++; vote -= Math.max(-0.5, Math.min(0.5, mid)); high += Math.sign(at[k].d);
    }
    const side = Math.abs(vote) > 0.2 * m ? Math.sign(vote) : Math.sign(high) || 1;
    let p = -1;
    for (let k = i; k <= j; k++) {
      if (!at[k]) continue;
      const o = side > 0 ? at[k].b + hw + LEDGE_ROOM : at[k].a - hw - LEDGE_ROOM;
      if (o * side > 0 && !ledgeAt(hf, X[k], Z[k], NX[k], NZ[k], o - hw, o + hw)) O[k] = o;   // (else it climbs the bank there)
      for (let q = p + 1; p >= 0 && q < k; q++) O[q] = O[p] + ((O[k] - O[p]) * (q - p)) / (k - p);
      p = k;
    }
    i = j;
  }
  for (let i = 0; i < n; i++) { X[i] += NX[i] * O[i]; Z[i] += NZ[i] * O[i]; }
  return true;
}

/** → (x, z, r) => the nearest carriageway segment on the ground (`decks`: on a bridge, with its level y0…y1) whose kerb is at most r away, or null. */
function carriageways(roads, hints, decks = false) {
  const car = new Grid(8);
  for (const w of roads.ways) {
    if (!MOTOR.has(w.kind) || !!w.bridge !== decks || w.tunnel || (decks && !w.ys)) continue;
    const st = wayStyle(w, hints);
    if (!st || st.type !== 'ribbon') continue;
    const sec = sectionOf(w);
    let s = 0;
    for (let i = 0; i < w.pts.length / 2 - 1; i++) {
      const x0 = w.pts[2 * i], z0 = w.pts[2 * i + 1], x1 = w.pts[2 * i + 2], z1 = w.pts[2 * i + 3];
      const l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1e-3) continue;
      car.add(x0, z0, x1, z1, sec.widest + 4, { id: w.id, x0, z0, x1, z1, sec, s, hw: 0, tx: (x1 - x0) / l, tz: (z1 - z0) / l, y0: w.ys?.[i], y1: w.ys?.[i + 1] });
      s += l;
    }
  }
  return (x, z, r) => {
    let best = null, bd = Infinity;
    for (const sg of car.at(x, z) || []) {
      const hw = halfAt(x, z, sg), d = segDist(x, z, sg) - hw;
      if (d < r && d < bd) { bd = d; best = sg; sg.hw = hw; }      // (hw: on the side of the last question)
    }
    return best;
  };
}
/** m from the line to the kerb of a segment { x0, z0, tx, tz, sec, s } on the side of (x, z) and beside it. */
function halfAt(x, z, sg) {
  const rx = x - sg.x0, rz = z - sg.z0;
  return sg.sec.kerb(sg.s + rx * sg.tx + rz * sg.tz, rz * sg.tx - rx * sg.tz >= 0 ? 1 : -1);
}
/** The same to the outer edge of its pavement, where one was measured. */
function walkAt(x, z, sg) {
  const rx = x - sg.x0, rz = z - sg.z0, s = sg.s + rx * sg.tx + rz * sg.tz, side = rz * sg.tx - rx * sg.tz >= 0 ? 1 : -1;
  return sg.sec.kerb(s, side) + Math.max(0, sg.sec.pavement(s, side) || 0);
}

/**
 * Footbridges start where their way does, often on the middle of a street: slab and paving lay on the asphalt as a pale wedge (w17,
 * Passerelle du Grand-Pont). They are drawn from the street's edge on; their paving begins behind its pavement, which runs on over the slab (w20).
 * → { decks: Map(structure → the shorter one), ways: Map(way id → [m off its start, m off its end]) }
 */
export function offStreets(roads, hints, structures, hf) {
  const onCar = carriageways(roads, hints), onDeck = carriageways(roads, hints, true), decks = new Map(), ways = new Map(), MOST = 8;
  const byId = new Map(roads.ways.map((w) => [w.id, w]));
  const road = (near, x, z) => near(x, z, -0.05), walk = (near, x, z) => { const g = near(x, z, 6); return g && segDist(x, z, g) < walkAt(x, z, g) - 0.05 ? g : null; };     // on its carriageway; or on that or its pavement
  for (const st of structures) {
    const foot = (st.ways || []).map((id) => byId.get(id)).filter((w) => w && w.ys);
    if (st.outline || !foot.length || foot.some((w) => MOTOR.has(w.kind))) continue;
    const chain = stationChain(st.stations), cut = [0, 0], bare = [0, 0];
    for (const end of [0, 1]) {
      const on = (s, over) => {
        const p = chain.at(end ? chain.L - s : s), level = Math.abs(hf.getHeight(p.x, p.z) - p.y) < 0.4;
        return [p.uL, 0, p.uR].some((u) => {
          const x = p.x + p.nx * u, z = p.z + p.nz * u, d = over(onDeck, x, z);
          return (level && over(onCar, x, z)) || (d && Math.abs(levelAt(d, x, z) - p.y) < 0.4);
        });
      };
      for (const [out, over] of [[cut, road], [bare, walk]]) { let s = 0; while (s < MOST && on(s, over)) s += 0.25; if (s < MOST) out[end] = s; }
      bare[end] = Math.max(cut[end], bare[end]);
    }
    const [a, b] = cut, [aw, bw] = bare;
    if (!(aw || bw) || chain.L - aw - bw < 1) continue;
    if (a || b) {
      const S = [chain.at(a), ...chain.S.filter((q) => q.s > a + 0.05 && q.s < chain.L - b - 0.05), chain.at(chain.L - b)];
      decks.set(st, {
        ...st, stations: S.flatMap((q) => [q.x, q.z, q.y, q.uL, q.uR]), gaps: (st.gaps || []).map(([side, s0, s1]) => [side, s0 - a, s1 - a]),
        ...(st.notch ? { notch: [st.notch[0], st.notch[1] - a, st.notch[2] - a, st.notch[3]] } : {}),
      });
    }
    for (const w of foot) {
      const off = [0, 0], n = w.pts.length;
      for (const [q, x, z] of [[0, w.pts[0], w.pts[1]], [1, w.pts[n - 2], w.pts[n - 1]]]) {
        if (aw && Math.hypot(x - chain.S[0].x, z - chain.S[0].z) < 0.3) off[q] = aw;
        else if (bw && Math.hypot(x - chain.S.at(-1).x, z - chain.S.at(-1).z) < 0.3) off[q] = bw;
      }
      if (off[0] || off[1]) ways.set(w.id, off);
    }
  }
  return { decks, ways };
}

/** How high the pavements of a bridge lie over its deck: 2 cm under the top of their kerb (w20: level with the lanes it stood there like a low wall). */
export const WALK_UP = CURB_H - 0.02;
/**
 * The pavements of the streets on bridges, kerb to railing, in straight pieces: [{ way, a: { x, z, y }, b, width }], y with WALK_UP. The renderer
 * lays them along the kerbs (stripSpan); colliders.js stands riders and walkers on these, `onDeckStreet` finds what was mapped there a second time.
 */
export function deckWalks(roads) {
  const out = [];
  for (const w of roads.ways) {
    const sec = w.bridge && w.ys && !w.tunnel && MOTOR.has(w.kind) ? sectionOf(w) : null;
    if (!sec?.measured) continue;
    const pl = polyline(w.pts, w.ys), cuts = [...pl.s, ...sec.s].filter((s) => s < pl.L + 0.06).map((s) => Math.min(s, pl.L)).sort((a, b) => a - b).filter((s, i, S) => !i || s - S[i - 1] > 0.05);
    for (const side of [1, -1]) for (let i = 1; i < cuts.length; i++) {
      const [a, b] = [cuts[i - 1], cuts[i]].map((s, k) => {
        const p = pl.at(s + (k ? -1e-3 : 1e-3), {}), r = sec.kerb(s, side), wide = sec.pavement(s, side), d = side * (r + wide / 2);
        return { x: p.x - p.tz * d, z: p.z + p.tx * d, y: p.y + WALK_UP, wide };
      });
      if (Math.min(a.wide, b.wide) > 0.3) out.push({ way: w.id, a, b, width: (a.wide + b.wide) / 2 });
    }
  }
  return out;
}
/** The stretches of a way on a deck that lie beside the street there (onDeckStreet), null: all of it. */
export function offStreet(pl, onBridge) {
  const out = [], p = {}, n = Math.max(1, Math.ceil(pl.L / 0.5)); let from = null, met = false;
  for (let i = 0; i <= n; i++) {
    const s = (pl.L * i) / n; pl.at(s, p);
    const free = !onBridge(p.x, p.z, p.y); met ||= !free;
    if (free) from ??= s;
    if ((!free || i === n) && from !== null) { if (s - from > 1) { const { pts, ys } = deckPiece(pl, from, s, 0, 0); out.push({ pts, ys }); } from = null; }
  }
  return met ? out : null;
}
/** The stone at both ends of a raised pavement, down to the deck. */
function walkEnds(geo, pl, sec, side, from, to, s0) {
  for (const [s, dir] of [[from, -1], [to, 1]]) {
    const p = pl.at(s, {}), k = sec.kerb(s + s0, side), y = p.y + DECK_UP + 3.4 * LV, [a, b] = [k, k + sec.pavement(s + s0, side)].map((u) => [p.x - p.tz * side * u, p.z + p.tx * side * u]);
    const v = ([x, z], h, u) => geo.v(x, h, z, p.tx * dir, 0, p.tz * dir, u, h === y ? 1 : 0, 5), q = [v(a, y - WALK_UP - 0.05, 0), v(b, y - WALK_UP - 0.05, 1), v(b, y, 1), v(a, y, 0)];
    if ((side > 0) === (dir > 0)) { geo.t(q[0], q[1], q[2]); geo.t(q[0], q[2], q[3]); } else { geo.t(q[0], q[2], q[1]); geo.t(q[0], q[3], q[2]); }
  }
}
/** The level of the segment { x0, z0, x1, z1, tx, tz, y0, y1 } beside (x, z). */
const levelAt = (g, x, z) => g.y0 + ((g.y1 - g.y0) * ((x - g.x0) * g.tx + (z - g.z0) * g.tz)) / Math.hypot(g.x1 - g.x0, g.z1 - g.z0);
/**
 * → (x, z, y): does this point of a deck of the height y lie on one of these pavements or on the roadway between them? What was mapped there as a
 * way of its own is part of the street: not drawn again (the pavements; the cycle lane of the Pont Marc-Dufour) and no deck of its own to stand on,
 * which was up to 1.5 m wider than the bridge (w20).
 */
export function onDeckStreet(roads) {
  const walks = deckWalks(roads), lanes = [];
  for (const w of roads.ways) {
    const sec = w.bridge && w.ys && !w.tunnel && MOTOR.has(w.kind) ? sectionOf(w) : null;
    if (sec?.measured) for (let i = 0, s = 0; i < w.pts.length / 2 - 1; i++) {
      const [x0, z0, x1, z1] = w.pts.slice(2 * i, 2 * i + 4), l = Math.hypot(x1 - x0, z1 - z0);
      if (l > 1e-3) lanes.push({ x0, z0, x1, z1, tx: (x1 - x0) / l, tz: (z1 - z0) / l, sec, s, y0: w.ys[i], y1: w.ys[i + 1] });
      s += l;
    }
  }
  return (x, z, y) => walks.some(({ a, b, width }) => Math.abs((a.y + b.y) / 2 - WALK_UP - y) < 1.5 && segDist(x, z, { x0: a.x, z0: a.z, x1: b.x, z1: b.z }) < width / 2 + 0.05)
    || lanes.some((g) => { const d = segDist(x, z, g); return d < g.sec.widest && d < halfAt(x, z, g) - 0.05 && Math.abs(levelAt(g, x, z) - y) < 1.5; });
}

/**
 * Foot ways drawn over a carriageway (QA w12 slopes-14 'sharp sidewalk wedges jut into the asphalt',
 * flon-25, gare-16): OSM sidewalks are often mapped 2–3 m from the road's centre line, inside our ribbon,
 * and footways end on the road's centre node. Render-only fit (roads.json is unchanged):
 *  - points of a footway / path / cycleway running roughly parallel (≤ 37°) to a carriageway closer than
 *    the two half widths + 0.15 m are pushed out to that distance (densified to 2 m first), unless that
 *    lands them on another carriageway or needs more than 3 m;
 *  - an end that still lies on a carriageway is cut back until both its corners are off it (≤ 8 m);
 *  - stairs that meet a path from the side start at its edge, not on its centre line (w13 slopes-08);
 *  - with the ground `hf`: a path along a wall or drop lies wholly on one side of it (ledgeShift).
 * Returns Map(way id → pts) for the ways that changed.
 */
const FOOT_FIT = new Set(['footway', 'path', 'cycleway', 'bridleway']);
export function fitFootways(roads, hints, ground = null) {
  const onCar = carriageways(roads, hints);
  // foot ways meeting at a node on the road continue across it (a crossing, QA w12 flon-16): ends kept.
  // Footbridges start at the street's edge (offStreets): nothing crosses to them
  const footAt = new Map();
  for (const w of roads.ways) {
    if (!(FOOT_FIT.has(w.kind) || w.kind === 'steps' || w.kind === 'pedestrian') || w.bridge) continue;
    for (const n of [w.nodes[0], w.nodes[w.nodes.length - 1]]) footAt.set(n, (footAt.get(n) || 0) + 1);
  }
  // paths at each node: [half width, unit direction, does it go on there?]
  const pathAt = new Map(), stepEnds = new Set();
  for (const w of roads.ways) if (w.kind === 'steps') stepEnds.add(w.nodes[0]).add(w.nodes[w.nodes.length - 1]);
  for (const w of roads.ways) {
    if (!(FOOT_FIT.has(w.kind) || w.kind === 'pedestrian') || w.bridge || w.tunnel || w.area) continue;
    for (let k = 0, n = w.nodes.length; k < n; k++) {
      if (!stepEnds.has(w.nodes[k])) continue;
      const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dx = w.pts[2 * b] - w.pts[2 * a], dz = w.pts[2 * b + 1] - w.pts[2 * a + 1], l = Math.hypot(dx, dz) || 1;
      if (!pathAt.has(w.nodes[k])) pathAt.set(w.nodes[k], []);
      pathAt.get(w.nodes[k]).push([w.width / 2, dx / l, dz / l, k > 0 && k < n - 1]);
    }
  }
  /** How far a flight's end lies inside a path that passes there. */
  const inPath = (w, end) => {
    const n = w.nodes.length, a = end ? n - 1 : 0, b = end ? n - 2 : 1, list = pathAt.get(w.nodes[a]);
    if (!list || (list.length < 2 && !list[0][3])) return 0;
    const dx = w.pts[2 * b] - w.pts[2 * a], dz = w.pts[2 * b + 1] - w.pts[2 * a + 1], l = Math.hypot(dx, dz) || 1;
    let d = 0;
    for (const [r, tx, tz] of list) { const sin = Math.abs(dx * tz - dz * tx) / l; if (sin > 0.5) d = Math.max(d, r / sin); }
    return d;
  };
  const out = new Map();
  for (const w of roads.ways) {
    if (!(FOOT_FIT.has(w.kind) || w.kind === 'steps') || w.footway === 'crossing' || w.bridge || w.tunnel || w.ys) continue;
    const st = wayStyle(w, hints);
    const isSteps = st?.type === 'steps';          // stairs: ends only (QA w12 stfrancois-10: treads across the road)
    if (!st || (st.type !== 'ribbon' && !isSteps)) continue;
    const tr = hints.trim?.[w.id];
    const P = tr ? trimPolyline(w.pts, tr[0], tr[1]) : w.pts, hf = w.width / 2;
    if (!P) continue;
    const side = isSteps && !tr ? [inPath(w, 0), inPath(w, 1)] : [0, 0];
    let near = side[0] + side[1] > 0, ledge = false;
    for (let i = 0; i < P.length && !near; i += 2) if (onCar(P[i], P[i + 1], hf + 2.5)) near = true;
    // a drop across the path somewhere? (three heights every 2 m; ledgeShift looks closer)
    for (let i = 0; i + 3 < P.length && ground && !isSteps && !ledge; i += 2) {
      const dx = P[i + 2] - P[i], dz = P[i + 3] - P[i + 1], l = Math.hypot(dx, dz) || 1, ox = (-dz / l) * hf, oz = (dx / l) * hf;
      for (let k = 0; k <= l && !ledge; k += 2) {
        const x = P[i] + (dx * k) / l, z = P[i + 1] + (dz * k) / l;
        ledge = Math.abs(ground.getHeight(x + ox, z + oz) - ground.getHeight(x - ox, z - oz)) > LEDGE;
      }
    }
    if (!near && !ledge) continue;
    // densify (2 m)
    const X = [], Z = [];
    for (let i = 0; i < P.length / 2 - 1; i++) {
      const x0 = P[2 * i], z0 = P[2 * i + 1], x1 = P[2 * i + 2], z1 = P[2 * i + 3];
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2));
      for (let k = 0; k < n; k++) { X.push(x0 + (x1 - x0) * k / n); Z.push(z0 + (z1 - z0) * k / n); }
    }
    X.push(P[P.length - 2]); Z.push(P[P.length - 1]);
    const N = X.length, X0 = X.slice(), Z0 = Z.slice();
    let changed = false;
    // push parallel stretches off the carriageway
    for (let i = 0; i < N && !isSteps; i++) {
      const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1);
      let tx = X[b] - X[a], tz = Z[b] - Z[a];
      const tl = Math.hypot(tx, tz);
      if (tl < 1e-3) continue;
      tx /= tl; tz /= tl;
      for (let pass = 0; pass < 2; pass++) {
        const sg = onCar(X[i], Z[i], hf + 0.15 - 0.02);
        if (!sg || Math.abs(tx * sg.tx + tz * sg.tz) < 0.8) break;
        const dx = sg.x1 - sg.x0, dz = sg.z1 - sg.z0;
        const t = Math.max(0, Math.min(1, ((X[i] - sg.x0) * dx + (Z[i] - sg.z0) * dz) / (dx * dx + dz * dz)));
        const px = sg.x0 + dx * t, pz = sg.z0 + dz * t;
        let nx = X[i] - px, nz = Z[i] - pz, d = Math.hypot(nx, nz);
        if (d < 0.05) break;                                  // on the centre line: which side is unknown
        nx /= d; nz /= d;
        let need = sg.hw + hf + 0.15;
        if (need - d > 3) break;
        if (ground) {          // not into a wall beside it, nor round the corner of one just before or after (w17): a narrow pavement
          for (const s of [0, -0.7, 0.7]) {
            const wall = ledgeAt(ground, px + tx * s, pz + tz * s, nx, nz, d + hf - 0.25, need + hf);
            if (wall) need = Math.min(need, wall.a - LEDGE_ROOM - hf);
          }
          if (need <= d) break;
        }
        const x = px + nx * need, z = pz + nz * need;
        const other = onCar(x, z, hf + 0.1);
        if (other && other !== sg && other.id !== sg.id) break;   // between two carriageways: leave it
        X[i] = x; Z[i] = z; changed = true;
      }
    }
    if (ledge && ledgeShift(ground, X, Z, hf)) changed = true;
    if (changed) easeShift(X0, Z0, X, Z);
    // ends still on a carriageway: cut back until both corners are off it
    const cut = [0, 0];
    for (const end of [0, 1]) {
      let s = 0;
      cut[end] = side[end];
      if ((footAt.get(w.nodes[end ? w.nodes.length - 1 : 0]) || 0) >= 2 || (tr && tr[end] > 0)) continue;
      for (let k = 0; k < N - 1; k++) {
        const i = end ? N - 1 - k : k, j = end ? i - 1 : i + 1;
        const tx = X[j] - X[i], tz = Z[j] - Z[i], l = Math.hypot(tx, tz) || 1;
        const nx = -tz / l * hf, nz = tx / l * hf;
        const hit = onCar(X[i] + nx, Z[i] + nz, -0.05) || onCar(X[i] - nx, Z[i] - nz, -0.05) || onCar(X[i], Z[i], -0.05);
        if (!hit) break;
        s += l;
      }
      cut[end] = Math.max(s, side[end]);
    }
    // back to few points (Douglas–Peucker, 6 cm): only the bends the fit made stay
    const keep = new Uint8Array(N);
    keep[0] = keep[N - 1] = 1;
    const stack = [[0, N - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const dx = X[b] - X[a], dz = Z[b] - Z[a], l = Math.hypot(dx, dz) || 1e-9;
      let wi = -1, wd = 0.06;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((X[i] - X[a]) * dz - (Z[i] - Z[a]) * dx) / l;
        if (d > wd) { wd = d; wi = i; }
      }
      if (wi >= 0) { keep[wi] = 1; stack.push([a, wi], [wi, b]); }
    }
    let pts = [];
    for (let i = 0; i < N; i++) if (keep[i]) pts.push(X[i], Z[i]);
    if (cut[0] > 0 || cut[1] > 0) {
      if (cut[0] > 8 || cut[1] > 8) { if (!changed) continue; }
      else {
        const tp = trimPolyline(pts, cut[0], cut[1]);
        if (!tp) { out.set(w.id, null); continue; }      // all of it on the carriageway: not drawn
        pts = tp; changed = true;
      }
    }
    if (changed || tr) out.set(w.id, pts);
  }
  return out;
}

/** The line of a way (polyline) at s m, with the normal to the right that its ribbon has there (`ends`: joints). */
function edgeOf(pl, ends) {
  const nx = [], nz = [], n = pl.n, q = {};
  for (let i = 0; i < n - 1; i++) { const l = pl.s[i + 1] - pl.s[i] || 1; nx.push(-(pl.zs[i + 1] - pl.zs[i]) / l); nz.push((pl.xs[i + 1] - pl.xs[i]) / l); }
  return (s) => {
    const p = pl.at(s, q), i = pl.s.findIndex((v) => Math.abs(v - s) < 1e-6);
    let mx = -p.tz, mz = p.tx;
    if (i === 0 && ends?.[0]) [mx, mz] = ends[0];
    else if (i === n - 1 && ends?.[1]) [mx, mz] = ends[1];
    else if (i > 0 && i < n - 1) {
      const ax = nx[i - 1] + nx[i], az = nz[i - 1] + nz[i], l = Math.hypot(ax, az);
      if (l > 1e-6) { const k = 1 / l / Math.max(0.45, (ax * nx[i] + az * nz[i]) / l); mx = ax * k; mz = az * k; }
    }
    return { x: p.x, y: p.y, z: p.z, tx: p.tx, tz: p.tz, mx, mz };
  };
}

/**
 * The kerbs and pavements of a surveyed street: { runs: like planCurbs, strips: { 1: [[from, to], ...], -1: ... } } in m along the
 * way. `taken(x, z, w, room)`: does the point lie in another street's carriageway; `cut(x, z)`: is the kerb rounded off there;
 * `carry`: the pavements that run on across a side street (carriedPavements). `setts`: a lane of setts, a kerb only where a pavement lies behind it.
 */
function surveyedKerbs(w, ends, taken, cut, carry, setts = false) {
  const pl = polyline(w.pts, w.bridge && w.ys ? w.ys : null), sec = sectionOf(w), edge = edgeOf(pl, ends), runs = [], strips = { 1: [], [-1]: [] };
  const own = new Set(pl.s), at = [...pl.s, ...sec.s], through = carry?.of(w.id) || [];
  for (let t = 1; t < pl.L; t += 1) at.push(t);
  at.sort((a, b) => a - b);
  const S = [];
  for (const t of at) {
    if (t > pl.L + 0.06) break;
    if (S.length && t - S[S.length - 1] < 0.3) { if (own.has(t)) S[S.length - 1] = t; continue; }
    S.push(Math.min(t, pl.L));
  }
  for (const side of [1, -1]) {
    let run = null, from = null, to = 0;
    for (const t of S) {
      const e = edge(t), k = sec.kerb(t, side), p = sec.pavement(t, side), ox = e.mx * side, oz = e.mz * side, x = e.x + ox * k, z = e.z + oz * k;
      const on = through.some((c) => c.side === side && t > c.from - 0.05 && t < c.to + 0.05);
      const ok = (setts ? p > 0.3 : sec.kerbed(t, side)) && (on || (!cut(x, z) && !carry?.over(x, z, w.id)));
      if (ok && (on || !taken(x, z, w, 0.15))) (run ??= { side, samples: [] }).samples.push({ x, z, tx: e.tx, tz: e.tz, ox, oz, y: e.y, t });
      else if (run) { if (run.samples.length > 1) runs.push(run); run = null; }
      if (ok && p > 0.3 && (on || !taken(x + ox * p / 2, z + oz * p / 2, w, 0.3))) { from ??= t; to = t; } else if (from !== null) { if (to - from > 0.8) strips[side].push([from, to]); from = null; }
    }
    if (run && run.samples.length > 1) runs.push(run);
    if (from !== null && to - from > 0.8) strips[side].push([from, to]);
  }
  return { way: w, runs, strips };
}

/**
 * Pavements that run on across the mouth of a side street (render.json `carried`: [way, side, from, to] m along the way): the side street
 * climbs over them and its own kerbs and pavements end behind them. → { of(way id): its stretches, over(x, z, id): does the point lie on
 * another way's pavement there, 6 m further to both sides included }
 */
export function carriedPavements(roads, hints) {
  const of = new Map(), grid = new Grid(8), byId = new Map(roads.ways.map((w) => [w.id, w]));
  for (const [id, side, from, to] of hints.carried || []) {
    const w = byId.get(id);
    if (!w || w.bridge || !sectionOf(w).measured) continue;
    if (!of.has(id)) of.set(id, []);
    of.get(id).push({ side, from, to });
    const sec = sectionOf(w);
    for (let i = 0, s = 0; i < w.pts.length / 2 - 1; i++) {
      const x0 = w.pts[2 * i], z0 = w.pts[2 * i + 1], x1 = w.pts[2 * i + 2], z1 = w.pts[2 * i + 3], l = Math.hypot(x1 - x0, z1 - z0);
      if (l > 1e-3 && s < to + 6 && s + l > from - 6) grid.add(x0, z0, x1, z1, sec.widest + 6, { id, side, from, to, sec, s, l, x0, z0, tx: (x1 - x0) / l, tz: (z1 - z0) / l });
      s += l;
    }
  }
  return {
    of: (id) => of.get(id) || [],
    over: (x, z, id) => (grid.at(x, z) || []).some((g) => {
      const rx = x - g.x0, rz = z - g.z0, a = rx * g.tx + rz * g.tz, t = (rz * g.tx - rx * g.tz) * g.side, s = g.s + a;
      if (g.id === id || a < 0 || a > g.l || s < g.from - 6 || s > g.to + 6) return false;
      const off = t - g.sec.kerb(s, g.side);
      return off > -0.3 && off < g.sec.pavement(s, g.side) + 0.05;
    }),
  };
}

/** The straight kerbs and pavements go on to where the rounded corner begins. → how many of a corner's two ends found one */
function joinCorners(plan, corners) {
  const ends = new Grid(8);
  for (const { runs, strips } of plan.values()) {
    for (const run of runs) for (const e of [0, 1]) { const s = run.samples[e ? run.samples.length - 1 : 0]; ends.add(s.x, s.z, s.x, s.z, 6, { run, e, x: s.x, z: s.z, strips }); }
  }
  let n = 0;
  for (const c of corners) for (const k of c.bare ? [] : [0, 1]) {
    const [x, z] = c.tangent(k), [dx, dz] = c.rays[k];
    let best = null, bd = 6;
    for (const q of ends.at(x, z) || []) {
      const rx = q.x - x, rz = q.z - z, a = rx * dx + rz * dz, s = q.run.samples[q.e ? q.run.samples.length - 2 : 1];
      // (the run leads away from the corner)
      if (q.done || a < -0.3 || a > bd || Math.abs(rx * dz - rz * dx) > 0.7 || (s.x - q.x) * dx + (s.z - q.z) * dz <= 0) continue;
      if (a > 0.5 && (ends.at(q.x, q.z) || []).some((o) => o.run !== q.run && Math.hypot(o.x - q.x, o.z - q.z) < 0.3)) continue;   // (w19: the kerb of the next way goes on from there)
      bd = a; best = q;
    }
    if (!best) continue;
    best.done = true; n++;
    const S = best.run.samples, last = S[best.e ? S.length - 1 : 0], t = last.t + (best.e ? 1 : -1) * Math.max(0, bd);
    for (const iv of best.strips[best.run.side]) if (Math.abs(iv[best.e] - last.t) < 1.5) iv[best.e] = t;
    if (bd < 0.05) S[best.e ? S.length - 1 : 0] = { ...last, x, z };
    else S[best.e ? 'push' : 'unshift']({ ...last, x, z, t });
  }
  return n;
}

const SCRAP = 3, MEETS = 2.5;   // m: a pavement shorter than SCRAP goes on somewhere: to another one, a rounded corner or a path within MEETS of an end
/**
 * Scraps of pavement in the road (w19): where a surveyed pavement begins a metre before a side street's carriageway, that metre was left
 * between the two, a patch of slabs alone in the asphalt of the junction. One that short which meets nothing at either end goes.
 */
function dropScraps(plan, roads, corners) {
  const near = new Grid(8), list = [];
  for (const p of plan.values()) if (p.strips) {
    const pl = polyline(p.way.pts), sec = sectionOf(p.way), q = {};
    for (const side of [1, -1]) for (const iv of p.strips[side]) {
      const ends = iv.map((t) => { pl.at(t, q); const d = sec.kerb(t, side) + sec.pavement(t, side) / 2; return [q.x - q.tz * side * d, q.z + q.tx * side * d]; });
      for (const [x, z] of ends) near.add(x, z, x, z, MEETS, { iv, d: (a, b) => Math.hypot(a - x, b - z) });
      if (iv[1] - iv[0] < SCRAP) list.push({ all: p.strips, side, iv, ends });
    }
  }
  if (!list.length) return;
  for (const c of corners) for (const k of c.bare ? [] : [0, 1]) { const [x, z] = c.tangent(k); near.add(x, z, x, z, 2 * MEETS, { d: (a, b) => Math.hypot(a - x, b - z) - MEETS }); }
  for (const w of roads.ways) if (FOOT_FIT.has(w.kind) && !w.tunnel) for (let i = 0; i + 3 < w.pts.length; i += 2) {
    const [x0, z0, x1, z1] = w.pts.slice(i, i + 4);
    near.add(x0, z0, x1, z1, MEETS + w.width / 2, { d: (a, b) => segDist(a, b, { x0, z0, x1, z1 }) - w.width / 2 });
  }
  for (const { all, side, iv, ends } of list) if (!ends.some(([x, z]) => (near.at(x, z) || []).some((o) => o.iv !== iv && o.d(x, z) < MEETS))) all[side] = all[side].filter((o) => o !== iv);
}

/** The pieces of a kerb's run where `keep(x, z)` holds, with ends of their own there. */
export function keepRun(run, keep) {
  const S = run.samples, out = [];
  let cur = null;
  const mix = (a, b, f) => { const s = { ...b }; for (const k of ['x', 'z', 'tx', 'tz', 'ox', 'oz', 'y', 't']) s[k] = a[k] + (b[k] - a[k]) * f; return s; };
  const add = (s) => { (cur ??= []).push(s); }, end = () => { if (cur?.length > 1) out.push({ ...run, samples: cur }); cur = null; };
  for (let i = 0; i < S.length; i++) {
    const a = S[i - 1], b = S[i], n = a ? Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25) : 1;
    for (let k = 1; k <= n; k++) {
      const s = k < n ? mix(a, b, k / n) : b;
      if (!keep(s.x, s.z, s)) end(); else if (k === n || !cur) add(s);
    }
  }
  end();
  return out;
}

/** Is (x, z) in the ring [x, z, x, z …] or less than `by` m beside it? */
export function nearRing(ring, x, z, by) {
  let within = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az;
    const f = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(ax + dx * f - x, az + dz * f - z) < by) return true;
    if ((az > z) !== (az + dz > z) && x < ax + (dx * (z - az)) / dz) within = !within;
  }
  return within;
}

/** → (x, z) => may a kerb stand there? Not on the stripes of a crossing (a metre from its ends on: it may reach over the kerb) nor on an island. */
export function clearOfKerbs(hints, markings) {
  const grid = new Grid(8);
  for (const [ax, az, bx, bz, width] of markings?.zebras || []) {
    const l = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / (l || 1), uz = (bz - az) / (l || 1);
    if (l > 2.6) grid.add(ax, az, bx, bz, width / 2, { x: ax, z: az, ux, uz, from: 1.2, to: l - 1.2, hw: width / 2 });
  }
  for (const [x, z, ux, uz, width, len, free, ring] of hints?.islands || []) {
    if (ring) { for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) grid.add(ring[j], ring[j + 1], ring[i], ring[i + 1], len / 2, { ring, near: 0.1 }); continue; }
    const from = free ? -len / 2 : 0;
    grid.add(x + ux * from, z + uz * from, x + ux * (from + len), z + uz * (from + len), width / 2, { x, z, ux, uz, from: from - 0.1, to: from + len + 0.1, hw: width / 2 + 0.1 });
  }
  // (w20: nor in the island of a roundabout or up to half a metre beside it: its kerb goes round it in one piece, ringKerb)
  for (const ring of hints?.rings || []) for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    grid.add(ring[j], ring[j + 1], ring[i], ring[i + 1], 0.5, { ring });
  }
  return (x, z) => !(grid.at(x, z) || []).some((b) => {
    if (b.ring) return nearRing(b.ring, x, z, b.near ?? 0.5);
    const a = (x - b.x) * b.ux + (z - b.z) * b.uz;
    return a > b.from && a < b.to && Math.abs((z - b.z) * b.ux - (x - b.x) * b.uz) < b.hw;
  });
}

/** A kerb's samples without an end that climbs a wall (w19: the last metre lay up its face like a plank): its last metres (TAIL / 2 at most) from the last place on that rises more than STEEP. */
const TAIL = 5, STEEP = 0.45;                 // (no street of the city is that steep)
export function offWall(samples, height) {
  const long = (S) => { let l = 0; for (let k = 1; k < S.length; k++) l += Math.hypot(S[k].x - S[k - 1].x, S[k].z - S[k - 1].z); return l; };
  const at = (a, b, f) => ({ ...a, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, t: a.t + (b.t - a.t) * f });
  for (const last of [false, true]) {
    const S = last ? [...samples].reverse() : samples; let l = 0, best = null;
    for (let i = 0; i < S.length - 1 && l < TAIL / 2; i++) {
      const L = Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z), n = Math.max(1, Math.round(L / 0.25));
      for (let k = 0; k < n && l + (k / n) * L < TAIL / 2; k++) {
        const a = at(S[i], S[i + 1], k / n), b = at(S[i], S[i + 1], (k + 1) / n);
        if (height(a.x, a.z) - height(b.x, b.z) > STEEP * L / n && L / n > 0.1) best = { i, f: (k + 1) / n, l: l + ((k + 1) / n) * L };
      }
      l += L;
    }
    if (!best || long(S) - best.l < 0.5) continue;
    const rest = [at(S[best.i], S[best.i + 1], best.f), ...S.slice(best.i + 1)].filter((q, k, A) => !k || Math.hypot(q.x - A[k - 1].x, q.z - A[k - 1].z) > 0.01);
    if (rest.length > 1) samples = last ? rest.reverse() : rest;
  }
  return samples;
}

/** The pieces of a kerb's samples between the walls it runs through: from the foot of a wall (RISE m up, steeper than STEEP) to where the ground is back down, OVER m on at most; a higher step than that takes its steep part only. */
const RISE = 0.45, OVER = 8;
export function betweenWalls(samples, height) {
  const S = [samples[0]];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5 - 1e-6);
    for (let k = 1; k < n; k++) S.push({ ...a, x: a.x + (b.x - a.x) * k / n, z: a.z + (b.z - a.z) * k / n, y: a.y + (b.y - a.y) * k / n, t: a.t + (b.t - a.t) * k / n });
    S.push(b);
  }
  const N = S.length, H = S.map((s) => height(s.x, s.z)), l = [0], off = new Uint8Array(N);
  for (let i = 1; i < N; i++) l.push(l[i - 1] + Math.hypot(S[i].x - S[i - 1].x, S[i].z - S[i - 1].z));
  for (const d of [1, -1]) {
    for (let i = d > 0 ? 0 : N - 1; i + d >= 0 && i + d < N; i += d) {
      let j = i; const far = (k) => Math.abs(l[k] - l[i]);
      while (j + d >= 0 && j + d < N && H[j + d] - H[j] > STEEP * Math.abs(l[j + d] - l[j])) j += d;
      if (H[j] - H[i] < RISE) continue;
      let k = j;
      while (k >= 0 && k < N && far(k) < OVER && H[k] > H[i] + 0.3 + 0.1 * far(k)) k += d;
      const end = k >= 0 && k < N && far(k) < OVER ? k : j;
      for (let q = i + d; q !== end; q += d) off[q] = 1;      // (i and `end` stand at the feet)
      if (end === j) off[j - d] = 1;
      i = end - d;
    }
  }
  if (!off.includes(1)) return [samples];
  const out = []; let run = [];
  for (let i = 0; i <= N; i++) { if (i < N && !off[i]) run.push(S[i]); else { if (run.length > 1) out.push(run); run = []; } }
  return out;
}

/**
 * Kerbs close around their pavement, they do not cross each other or stick out into a lane. Where two of them cross, or one crosses itself at the
 * inside of a sharp bend, what is left over (up to TAIL m) goes; so does a last piece that turns across the street and ends there, and a
 * crumb (under 2.5 m; under 8 m without a pavement) that touches nothing. `clear(x, z)`: see clearOfKerbs.
 */
const BEHIND = 2, LINK = 3;
export function tidyKerbs(plan, corners, clear) {
  const stats = { low: 0, doubled: 0, links: 0, cut: 0, tails: 0, across: 0, crumbs: 0 }, plans = [...plan.values()].filter((p) => !p.way.bridge);
  const cross = (a, b, c, d) => {
    const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z, den = rx * sz - rz * sx;
    if (Math.abs(den) < 1e-9) return null;
    const f = ((c.x - a.x) * sz - (c.z - a.z) * sx) / den, g = ((c.x - a.x) * rz - (c.z - a.z) * rx) / den;
    return f > 0.001 && f < 0.999 && g > 0.001 && g < 0.999 ? f : null;
  };
  const long = (S, i, j) => { let l = 0; for (let k = i; k < j; k++) l += Math.hypot(S[k + 1].x - S[k].x, S[k + 1].z - S[k].z); return l; };
  const at = (a, b, f) => ({ ...a, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, t: a.t + (b.t - a.t) * f });
  // where a rounded corner was measured, it is the kerb: a straight one that runs on in front of it or up to BEHIND m behind it is the same stone once more
  const arcs = new Grid(8), list0 = corners.filter((c) => !c.bare && c.arc);
  for (const c of list0) arcs.add(c.cx, c.cz, c.cx, c.cz, c.R + 1, c);
  const doubled = (self, x, z, ox, oz) => (arcs.at(x, z) || []).some((c) => {
    if (c === self) return false;
    const dx = c.cx - x, dz = c.cz - z, r = Math.hypot(dx, dz) || 1, off = c.R - r;        // (off: m behind the arc, towards its centre)
    if (off < -0.25) return self === null && off < -0.4 && c.drives(x, z);
    return off > 0.25 && off < Math.min(BEHIND, c.R - 0.5) && (dx * ox + dz * oz) / r > 0.7 && c.rays.every(([ux, uz]) => dx * ux + dz * uz >= 0);
  });
  for (const c of list0) c.free = (x, z) => { const r = Math.hypot(c.cx - x, c.cz - z) || 1; return !doubled(c, x, z, (c.cx - x) / r, (c.cz - z) / r); };
  if (list0.length) for (const p of plans) p.runs = p.runs.flatMap((r) => { const k = keepRun(r, (x, z, s) => !doubled(null, x, z, s.ox, s.oz)); if (k.length !== 1 || k[0].samples.length !== r.samples.length) stats.doubled++; return k; });
  for (const p of plans) p.runs = p.runs.flatMap((r) => { const k = keepRun(r, clear); if (k.length !== 1 || k[0].samples.length !== r.samples.length) stats.cut++; return k; });
  // a run that crosses itself: the loop goes
  for (const { runs } of plans) for (const r of runs) {
    const S = r.samples;
    for (let i = 0; i < S.length - 3; i++) for (let j = i + 2; j < S.length - 1 && long(S, i + 1, j) < 2 * TAIL; j++) {
      const f = cross(S[i], S[i + 1], S[j], S[j + 1]);
      if (f === null) continue;
      S.splice(i + 1, j - i, at(S[i], S[i + 1], f)); stats.tails++;
      break;
    }
  }
  // two that cross: what is left over of either
  const grid = new Grid(8), list = plans.flatMap((p) => p.runs.map((r) => ({ r, layer: p.way.layer || 0 })));
  const put = (r, S, layer) => { for (let i = 0; i < S.length - 1; i++) grid.add(S[i].x, S[i].z, S[i + 1].x, S[i + 1].z, 0.1, { r, a: S[i], b: S[i + 1], layer }); };
  for (const { r, layer } of list) put(r, [...r.samples], layer);
  for (const c of corners) if (!c.bare) put(c, c.arc().map(([x, z]) => ({ x, z })), 0);
  for (const { r, layer } of list) for (const back of [false, true]) {
    const S = back ? [...r.samples].reverse() : r.samples;
    let l = 0, best = null;
    for (let i = 0; i < S.length - 1 && l < TAIL; i++) {
      const L = Math.hypot(S[i + 1].x - S[i].x, S[i + 1].z - S[i].z), near = new Set([...(grid.at(S[i].x, S[i].z) || []), ...(grid.at(S[i + 1].x, S[i + 1].z) || [])]);
      for (const q of near) if (q.r !== r && q.layer === layer) { const f = cross(S[i], S[i + 1], q.a, q.b); if (f !== null && l + f * L < TAIL && (!best || best.l < l + f * L)) best = { i, f, l: l + f * L }; }
      l += L;
    }
    if (!best || best.l > long(S, 0, S.length - 1) - 0.5) continue;
    const rest = [at(S[best.i], S[best.i + 1], best.f), ...S.slice(best.i + 1)];
    r.samples = back ? rest.reverse() : rest; stats.tails++;
  }
  // open ends: nothing else begins or ends there
  const ends = new Grid(8), end = (o, s) => ends.add(s.x, s.z, s.x, s.z, 3, { o, x: s.x, z: s.z });
  for (const { r } of list) { end(r, r.samples[0]); end(r, r.samples[r.samples.length - 1]); }
  for (const c of corners) for (const k of [0, 1]) { const [x, z] = c.tangent(k); end(c, { x, z }); }
  const open = (r, s, by = 0.8) => !(ends.at(s.x, s.z) || []).some((e) => e.o !== r && Math.hypot(e.x - s.x, e.z - s.z) < by);
  for (const { r } of list) for (const last of [false, true]) {
    const S = r.samples;
    while (S.length > 2 && open(r, S[last ? S.length - 1 : 0])) {
      const [a, b] = last ? S.slice(-2) : S, l = Math.hypot(b.x - a.x, b.z - a.z);
      if (l < 0.6 || Math.abs((b.x - a.x) * a.tx + (b.z - a.z) * a.tz) > 0.64 * l) break;
      S[last ? 'pop' : 'shift'](); stats.across++;
    }
  }
  // (w19: neither does a stone of up to 8 m with no pavement behind it and no other kerb near its ends: such pieces lay about in yards and on the asphalt)
  const lone = (p, r, l) => { const S = r.samples, a = S[0], b = S[S.length - 1]; return l < 8 && p.strips && !p.strips[r.side].some(([f, t]) => t > a.t && f < b.t) && open(r, a, l < 4 ? 0.8 : 3) && open(r, b, l < 4 ? 0.8 : 3); };
  for (const p of plans) p.runs = p.runs.filter((r) => { const S = r.samples, l = long(S, 0, S.length - 1), ok = !lone(p, r, l) && (l > 2.5 || !open(r, S[0]) || !open(r, S[S.length - 1])); if (!ok) stats.crumbs++; return ok; });
  stats.links = linkKerbs(plans, list0, clear, plan.taken);
  // a short piece that still ends free on both sides, at the corner of a yard or between two drives: its stones lie flush, nothing stands up in the asphalt
  const now = new Grid(8), tips = (r) => [r.samples[0], r.samples[r.samples.length - 1]];
  for (const p of plans) for (const r of p.runs) for (const s of tips(r)) now.add(s.x, s.z, s.x, s.z, 1.5, { r, x: s.x, z: s.z });
  for (const c of list0) for (const k of [0, 1]) { const [x, z] = c.tangent(k); now.add(x, z, x, z, 1.5, { x, z }); }
  for (const p of plans) for (const r of p.runs) {
    r.low = long(r.samples, 0, r.samples.length - 1) < 6 && tips(r).every((s) => !(now.at(s.x, s.z) || []).some((e) => e.r !== r && Math.hypot(e.x - s.x, e.z - s.z) < 1.5));
    if (r.low) stats.low++;
    // and a longer one that stops in the open road, asphalt beyond its end and on both sides, is let down there as at every drive: no stone stands up
    // square in front of a wheel (w20: 47 did)
    const S = r.samples, n = S.length - 1, ring = Math.hypot(S[0].x - S[n].x, S[0].z - S[n].z) < 1.2;
    const free = (s, b) => {
      const l = Math.hypot(s.x - b.x, s.z - b.z) || 1, ux = (s.x - b.x) / l, uz = (s.z - b.z) / l;
      return !(now.at(s.x, s.z) || []).some((e) => e.r !== r && Math.hypot(e.x - s.x, e.z - s.z) < 1.2)
        && [[0.5, 0], [1.2, 0], [0.3, 0.7], [0.3, -0.7], [0.3, 1.4], [0.3, -1.4]].every(([a, t]) => plan.road(s.x + ux * a - uz * t, s.z + uz * a + ux * t, p.way.layer || 0));
    };
    r.tips = r.low || ring || !plan.road ? [] : [[S[0], S[1]], [S[n], S[n - 1]]].filter(([s, b]) => free(s, b)).map(([{ x, z }]) => ({ x, z }));
    stats.tips = (stats.tips || 0) + r.tips.length;
  }
  return stats;
}

/**
 * A kerb that stops and goes on within LINK m, on the same line or a step beside it, is one kerb (w19: 190 such gaps, with the ends of the
 * stones and hooks in them): the first goes on to the second. Not where a street or a crossing comes in between. `taken`: see planCurbs.
 */
function linkKerbs(plans, corners, clear, taken) {
  const grid = new Grid(8), ends = [];
  const put = (o) => { ends.push(o); grid.add(o.x, o.z, o.x, o.z, LINK, o); };
  const look = (S, last) => {      // the end of a run: where it lies and which way it leads out, a hook of up to 1.5 m not counted
    const at = (i) => S[last ? S.length - 1 - i : i];
    let k = 0, l = 0;
    while (k < S.length - 2 && l < 1.5) {
      const a = at(k), b = at(k + 1), c = at(k + 2), u = Math.hypot(a.x - b.x, a.z - b.z), v = Math.hypot(b.x - c.x, b.z - c.z);
      if (u > 1.5 || (u > 1e-3 && v > 1e-3 && ((a.x - b.x) * (b.x - c.x) + (a.z - b.z) * (b.z - c.z)) / u / v > 0.8)) break;
      l += u; k++;
    }
    const a = at(k), b = at(k + 1), d = Math.hypot(a.x - b.x, a.z - b.z) || 1;
    return { x: a.x, z: a.z, ox: a.ox, oz: a.oz, ux: (a.x - b.x) / d, uz: (a.z - b.z) / d, hook: k };
  };
  const tips = new Grid(8), tip = (run, x, z) => tips.add(x, z, x, z, 0.3, { run, x, z });
  for (const p of plans) for (const run of p.runs) { const S = run.samples; tip(run, S[0].x, S[0].z); tip(run, S[S.length - 1].x, S[S.length - 1].z); }
  for (const c of corners) for (const k of [0, 1]) tip(c, ...c.tangent(k));
  const joined = (run, s) => (tips.at(s.x, s.z) || []).some((o) => o.run !== run && Math.hypot(o.x - s.x, o.z - s.z) < 0.3);
  for (const p of plans) for (const run of p.runs) for (const last of [false, true]) if (!joined(run, run.samples[last ? run.samples.length - 1 : 0])) put({ p, run, last, ...look(run.samples, last) });
  for (const c of corners) {
    const arc = c.arc();
    for (const k of [0, 1]) {
      const [x, z, ox, oz] = arc[k ? arc.length - 1 : 0];
      if (c.free(x, z) && clear(x, z)) put({ x, z, ox, oz, ux: c.rays[k][0], uz: c.rays[k][1] });
    }
  }
  const near = (e) => { let best = null, bd = LINK; for (const q of grid.at(e.x, e.z) || []) if (q !== e && (!e.run || q.run !== e.run)) { const d = Math.hypot(q.x - e.x, q.z - e.z); if (d < bd) { bd = d; best = q; } } return best; };
  let n = 0;
  for (const e of ends) {
    const q = e.run && !e.done && near(e);
    if (!q || q.done || near(q) !== e || (q.p && (q.p.way.layer || 0) !== (e.p.way.layer || 0))) continue;
    const dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz), on = (f) => [e.x + dx * f, e.z + dz * f];
    if (d < 0.05) continue;
    if (e.ux * q.ux + e.uz * q.uz > -0.5) {      // (w20) both stop short of the corner of a pavement: round it, where the two lines meet, with the pavement of both on the same side
      const det = q.ux * e.uz - e.ux * q.uz, a = (q.ux * dz - q.uz * dx) / det, b = (e.ux * dz - e.uz * dx) / det;
      if (Math.abs(det) < 0.5 || Math.min(a, b) < -0.3 || Math.max(a, b) > LINK || (e.ox * q.ux + e.oz * q.uz) * (q.ox * e.ux + q.oz * e.uz) <= 0.1) continue;
      const cx = e.x + e.ux * a, cz = e.z + e.uz * a, r = Math.min(0.6, Math.max(0.15, Math.min(a, b))), bend = [0, 0.5, 1].map((f) => {
        const ox = e.ox * (1 - f) + q.ox * f, oz = e.oz * (1 - f) + q.oz * f, l = Math.hypot(ox, oz) || 1;
        return { x: cx - (e.ux * (1 - f) ** 2 + q.ux * f * f) * r, z: cz - (e.uz * (1 - f) ** 2 + q.uz * f * f) * r, ox: ox / l, oz: oz / l };
      });
      if ([[(e.x + cx) / 2, (e.z + cz) / 2], [(q.x + cx) / 2, (q.z + cz) / 2], ...bend.map((o) => [o.x, o.z])].some(([x, z]) => !clear(x, z)) || bend.some((o) => taken?.(o.x + o.ox * 0.8, o.z + o.oz * 0.8, e.p.way, 0))) continue;
      e.done = q.done = true; n++;
      for (const o of [e, q]) if (o.run) for (let k = 0; k < o.hook; k++) o.run.samples[o.last ? 'pop' : 'shift']();
      const S = e.run.samples, to = q.run ? q.run.samples[q.last ? q.run.samples.length - 1 : 0] : q;
      for (const o of [...bend, to]) { const own = S[e.last ? S.length - 1 : 0], l = Math.hypot(o.x - own.x, o.z - own.z); if (l > 0.05) S[e.last ? 'push' : 'unshift']({ ...own, x: o.x, z: o.z, ox: o.ox, oz: o.oz, y: o.y ?? own.y, t: own.t + (e.last ? l : -l) }); }
      continue;
    }
    if (e.ox * q.ox + e.oz * q.oz < 0.5) continue;
    if ([0.25, 0.5, 0.75].some((f) => !clear(...on(f)) || taken?.(on(f)[0] + e.ox * 0.8, on(f)[1] + e.oz * 0.8, e.p.way, 0))) continue;
    e.done = q.done = true; n++;
    // a step to the side: both draw back by as much, so that the stones lead over in a slant
    const back = Math.min(1.5, Math.abs(dx * e.uz - dz * e.ux));
    for (const o of [e, q]) if (o.run) {
      const S = o.run.samples, drop = () => S[o.last ? 'pop' : 'shift'](), now = () => S[o.last ? S.length - 1 : 0];
      for (let k = 0; k < o.hook; k++) drop();
      const from = now();
      while (back > 0.3 && S.length > 2 && Math.hypot(now().x - from.x, now().z - from.z) < back) drop();
    }
    const S = e.run.samples, own = S[e.last ? S.length - 1 : 0], to = q.run ? q.run.samples[q.last ? q.run.samples.length - 1 : 0] : q;
    S[e.last ? 'push' : 'unshift']({ ...own, x: to.x, z: to.z, ox: to.ox, oz: to.oz, y: to.y ?? own.y, t: own.t + (e.last ? 1 : -1) * Math.hypot(to.x - own.x, to.z - own.z) });
  }
  return n;
}

/**
 * Where do kerbs stand along a carriageway? Of surveyed streets as measured (surveyedKerbs); else where sidewalks / squares run
 * alongside. Returns, per carriageway way id, the curb runs [{ side, samples: [{x, z, tx, tz, t}] }] (edge samples every ~2 m,
 * gaps where another carriageway joins). Pure geometry on roads.json — the same input as everything else here.
 */
export async function planCurbs(roads, hints, areaData = null, tick = null, { corners = [], joins = new Map() } = {}) {
  const ped = new Grid(8), car = new Grid(8), bend = new Grid(8);
  const cand = [], setts = new Set();
  for (const c of corners) bend.add(c.x, c.z, c.x, c.z, c.T + 1, c);
  const cut = (x, z) => (bend.at(x, z) || []).some((c) => c.cuts(x, z)), carry = carriedPavements(roads, hints);
  for (const w of roads.ways) {
    const st = wayStyle(w, hints);
    if (!st || st.type !== 'ribbon') continue;
    const motor = MOTOR.has(w.kind), sec = sectionOf(w);
    const hw = w.width / 2;
    for (let i = 0, s = 0; i < w.pts.length / 2 - 1; i++) {
      const x0 = w.pts[2 * i], z0 = w.pts[2 * i + 1], x1 = w.pts[2 * i + 2], z1 = w.pts[2 * i + 3], l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1e-3) continue;
      if (motor) { car.add(x0, z0, x1, z1, sec.widest + 1, { id: w.id, x0, z0, x1, z1, tx: (x1 - x0) / l, tz: (z1 - z0) / l, sec, s, service: w.kind === 'service', layer: w.layer || 0 }); s += l; }
      else if (st.mat === 'sidewalk' || st.mat === 'pavers' || st.foot) {
        const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / 1.5));
        for (let k = 0; k <= n; k++) {
          const x = x0 + (x1 - x0) * (k / n), z = z0 + (z1 - z0) * (k / n);
          ped.add(x, z, x, z, 0, { x, z, hw });
        }
      }
    }
    if (!motor || w.tunnel) continue;
    // (of setts, w20: the pavements measured beside them, but no stone at the foot of a wall: these lanes are level from house to house)
    if (st.mat === 'asphalt' ? CURB_KINDS.has(w.kind) || sec.measured : sec.measured && [...sec.pl, ...sec.pr].some((v) => v > 0.3)) { cand.push(w); if (st.mat !== 'asphalt') setts.add(w.id); }
  }
  // (a driveway crosses the pavement, a street interrupts it)
  const taken = (x, z, w, room) => (car.at(x, z) || []).some((sg) => sg.id !== w.id && !sg.service && sg.layer === (w.layer || 0) && segDist(x, z, sg) < halfAt(x, z, sg) - room);
  for (const sq of [areaData?.pavers, areaData?.slabs]) if (sq) for (let i = 0; i < sq.xz.length / 2; i++) { const x = sq.xz[2 * i] / 20, z = sq.xz[2 * i + 1] / 20; ped.add(x, z, x, z, 0, { x, z, hw: 1 }); }
  // asphalt squares too (QA w12 ouchy-10: the Espace Jacques-Rogge plaza ran flush into the Quai d'Ouchy
  // carriageway, cars seemed to drive across it), but only right behind the edge (hw -3: ≤ 3 m), not a
  // car park behind a verge
  if (areaData?.asphalt) { const sq = areaData.asphalt; for (let i = 0; i < sq.xz.length / 2; i++) { const x = sq.xz[2 * i] / 20, z = sq.xz[2 * i + 1] / 20; ped.add(x, z, x, z, 0, { x, z, hw: -3 }); } }

  const out = new Map();
  const p = {};
  let nWay = 0;
  for (const w of cand) {
    if (tick && ++nWay % 40 === 0) await tick();
    if (sectionOf(w).measured) { out.set(w.id, surveyedKerbs(w, joins.get(w.id), taken, cut, carry, setts.has(w.id))); continue; }
    const pl = polyline(w.pts, w.bridge && w.ys ? w.ys : null);
    if (pl.L < 6) continue;
    const hw = w.width / 2;
    const n = Math.max(2, Math.ceil(pl.L / 2));
    const runs = [];
    for (const side of [1, -1]) {
      let cur = null, hit = null;
      for (let k = 0; k <= n; k++) {
        const t = (pl.L * k) / n;
        pl.at(t, p);
        const ox = -p.tz * side, oz = p.tx * side; // outward (away from the centre line)
        const ex = p.x + ox * hw, ez = p.z + oz * hw;
        let ok = false;
        // sidewalk right behind the edge, or behind a verge / tree alley (Avenue d'Ouchy: 3–5 m)?
        const beside = (q) => {
          const rx = q.x - p.x, rz = q.z - p.z, along = rx * p.tx + rz * p.tz;
          if (along >= 3 || along <= -3) return false;
          const lat = rx * ox + rz * oz;
          return lat > hw - 0.6 && lat < hw + q.hw + 6;
        };
        const ce = Math.floor(ex / 8), cf = Math.floor(ez / 8);
        if (hit && Math.abs(Math.floor(hit.x / 8) - ce) <= 1 && Math.abs(Math.floor(hit.z / 8) - cf) <= 1 && beside(hit)) ok = true;   // often the same one again
        for (let dx = -1; dx <= 1 && !ok; dx++) for (let dz = -1; dz <= 1 && !ok; dz++) {
          // (cells whose nearest corner lies on the road's side of the edge hold nothing)
          const bx = (ce + dx + (ox > 0 ? 1 : 0)) * 8 - p.x, bz = (cf + dz + (oz > 0 ? 1 : 0)) * 8 - p.z;
          if (bx * ox + bz * oz <= hw - 0.6) continue;
          const cell = ped.at((ce + dx + 0.5) * 8, (cf + dz + 0.5) * 8);
          if (!cell) continue;
          for (const q of cell) if (beside(q)) { ok = true; hit = q; break; }
        }
        let junction = false;
        {
          const cell = car.at(ex, ez);
          if (cell) for (const sg of cell) if (sg.id !== w.id && segDist(ex, ez, sg) < halfAt(ex, ez, sg) + 0.5) { junction = true; break; }
        }
        const s = { x: ex, z: ez, tx: p.tx, tz: p.tz, ox, oz, y: p.y, t };
        if (ok && !junction) {
          if (!cur) cur = { side, samples: [], miss: [] };
          if (cur.miss.length) cur.samples.push(...cur.miss), cur.miss = []; // bridge short gaps (≤ 4 m)
          cur.samples.push(s);
        } else if (cur && !junction && cur.miss.length < 2) cur.miss.push(s);
        else if (cur) { if (cur.samples.length >= 3) runs.push(cur); cur = null; }
      }
      if (cur && cur.samples.length >= 3) runs.push(cur);
      for (const r of runs) delete r.miss;
    }
    if (runs.length) out.set(w.id, { way: w, runs });
  }
  joinCorners(new Map([...out].filter(([, p]) => p.strips)), corners);
  dropScraps(out, roads, corners);
  out.carry = carry; out.taken = taken;
  // (on any carriageway, a driveway's and its own too)
  out.road = (x, z, layer = 0) => (car.at(x, z) || []).some((sg) => sg.layer === layer && segDist(x, z, sg) < halfAt(x, z, sg));
  return out;
}

/** What is left of a piece { from, to } of a strip that begins at `s0` of its way, without the stretches [[from, to], …] of the way that lie on a yard of one surface (w20: a drive over a terrace) */
const offYards = (piece, yards, s0) => yards.reduce((P, [a, b]) => P.flatMap((q) => [{ ...q, to: Math.min(q.to, a - s0) }, { ...q, from: Math.max(q.from, b - s0) }].filter((r) => r.to - r.from > 0.05)), [piece]);
/**
 * The parts of a footway that are drawn: [pts, ...] (null: all of it). None where a pavement strip or paved corner lies already
 * (`paved(x, z, s)`; it may reach a metre under that), none on a carriageway (`road(x, z, tx, tz, hw)`): there the ribbon would lie a
 * few millimetres under the asphalt and show through it and its paint in patches (w18).
 */
function footParts(pts, hw, paved, road) {
  const pl = polyline(pts), n = Math.max(1, Math.ceil(pl.L)), q = {}, state = [], out = [];
  const onRoad = (s) => { pl.at(s, q); return road(q.x, q.z, q.tx, q.tz, hw); };
  for (let k = 0; k <= n; k++) state.push(onRoad((pl.L * k) / n) ? 2 : paved(q.x, q.z, (pl.L * k) / n) ? 1 : 0);
  if (!state.some(Boolean)) return null;
  /** From the free station i towards its neighbour j: under a pavement, or up to the edge of the road. */
  const end = (i, j) => {
    let a = (pl.L * i) / n, b = (pl.L * j) / n;
    if (state[j] === 1) return b;
    while (Math.abs(b - a) > 0.05) { const m = (a + b) / 2; if (onRoad(m)) b = m; else a = m; }
    return a;
  };
  for (let k = 0; k <= n; k++) {
    if (state[k]) continue;
    const a = k;
    while (k < n && !state[k + 1]) k++;
    const s0 = a ? end(a, a - 1) : 0, s1 = k < n ? end(k, k + 1) : pl.L, piece = s1 - s0 > 0.6 && trimPolyline(pts, s0, pl.L - s1);
    if (piece) out.push(piece);
  }
  return out;
}
/** The metres along `way` of a point (x, z) that lies s metres along `pts`, a piece of it that begins later or was moved aside (render.json counts from the way's first point). */
export function alongWay(way, pts) {
  const seg = [];
  for (let i = 0, c = 0; i + 3 < way.length; i += 2) { const dx = way[i + 2] - way[i], dz = way[i + 3] - way[i + 1], l = Math.hypot(dx, dz); if (l > 1e-6) seg.push([way[i], way[i + 1], dx / l, dz / l, l, c]); c += l; }
  const near = (x, z, from, to) => {
    let d = Infinity, at = null;
    for (const [ax, az, ux, uz, l, c] of seg) {
      const a = Math.max(0, from - c), b = Math.min(l, to - c);
      if (a > b) continue;
      const t = Math.max(a, Math.min(b, (x - ax) * ux + (z - az) * uz)), q = Math.hypot(x - ax - ux * t, z - az - uz * t);
      if (q < d - 1e-6) { d = q; at = c + t; }
    }
    return at;
  };
  const start = near(pts[0], pts[1], 0, Infinity) ?? 0;
  return (x, z, s) => near(x, z, start + s - 4, start + s + 4) ?? start + s;      // (within 4 m of where it should be: a way may come back to itself)
}
/** → (x, z, tx, tz, hw) => does a foot ribbon that wide lie on a carriageway or its rounded corner there? One along the road: its middle; one across: its edges too. */
function onStreet(roads, hints, corners) {
  const car = carriageways(roads, hints), bend = new Grid(8);
  for (const c of corners) bend.add(c.x, c.z, c.x, c.z, c.T + 0.5, c);
  const on = (x, z) => car(x, z, -0.05) || (bend.at(x, z) || []).some((c) => c.drives(x, z));
  return (x, z, tx, tz, hw) => {
    if (on(x, z)) return true;
    for (const h of [-hw, hw]) {
      const ex = x - tz * h, ez = z + tx * h, sg = car(ex, ez, -0.05);
      if (sg ? Math.abs(tx * sg.tx + tz * sg.tz) < 0.8 : on(ex, ez)) return true;
    }
    return false;
  };
}
/** → (x, z) => does a pavement strip of a surveyed street (planCurbs) or a paved corner lie there? */
function pavedAlready(roads, plan, corners) {
  const grid = new Grid(8), bend = new Grid(8);
  for (const c of corners) if (c.p[0] && c.p[1]) bend.add(c.cx, c.cz, c.cx, c.cz, c.R + 0.5, c);
  for (const { way: w, strips } of plan.values()) {
    if (!strips || w.bridge || w.tunnel || !(strips[1].length || strips[-1].length)) continue;
    const sec = sectionOf(w), most = sec.widest + Math.max(...sec.pl, ...sec.pr) + 0.5;
    for (let i = 0, s = 0; i < w.pts.length / 2 - 1; i++) {
      const x0 = w.pts[2 * i], z0 = w.pts[2 * i + 1], x1 = w.pts[2 * i + 2], z1 = w.pts[2 * i + 3], l = Math.hypot(x1 - x0, z1 - z0);
      if (l < 1e-3) continue;
      grid.add(x0, z0, x1, z1, most, { x0, z0, tx: (x1 - x0) / l, tz: (z1 - z0) / l, l, s, sec, strips });
      s += l;
    }
  }
  return (x, z) => (grid.at(x, z) || []).some((g) => {
    const rx = x - g.x0, rz = z - g.z0, a = rx * g.tx + rz * g.tz;
    if (a < -0.3 || a > g.l + 0.3) return false;
    const lat = rz * g.tx - rx * g.tz, side = lat >= 0 ? 1 : -1, s = g.s + a, off = Math.abs(lat) - g.sec.kerb(s, side);
    return off > -0.4 && off < g.sec.pavement(s, side) + 0.4 && g.strips[side].some(([p, q]) => s > p - 0.1 && s < q + 0.1);
  }) || (bend.at(x, z) || []).some((c) => c.paves(x, z, 0.4));
}

/** A rounded corner: asphalt between the two kerb lines and the arc, the pavement behind it. → the kerb stones' run */
export function cornerGround(geos, hf, c, { paved = true, made = 0 } = {}) {
  if (hf.around) hf = hf.around(c.x - c.T - 2, c.z - c.T - 2, c.x + c.T + 2, c.z + c.T + 2);
  const arc = c.arc(), n = arc.length, ground = streetGround(hf), l = Math.hypot(c.cx - c.x, c.cz - c.z), ox = (c.cx - c.x) / l, oz = (c.cz - c.z) / l;
  /** rows of points across the arc, [m from the centre, m off the middle of the "street"], inwards or outwards */
  const lay = (geo, level, rows, tip, hw, tag = hw ? 1 : 0) => {
    const off = OFF + level * LV, hx = c.x - ox * 0.5, hz = c.z - oz * 0.5;
    const vert = (x, z, lat) => PATCH.vert(x, z, ground(x, z, hx, hz) + off, lat, 0, hx, hz);
    PATCH.reset();
    for (const [x, z, nx, nz, f] of arc) for (const [r, lat] of rows) { const d = c.R - (typeof r === 'number' ? r : r(f)); vert(x + nx * d, z + nz * d, lat); }
    const top = tip && vert(tip[0], tip[1], tip[2]), m = rows.length, q = 2 * (m - 1), T = (i, k) => (i < 0 || i >= n - 1 ? -1 : i * (q + (tip ? 1 : 0)) + k);
    for (let i = 0; i < n - 1; i++) {
      const a = i * m, b = a + m;
      if (tip) PATCH.tri(top, a, b, T(i - 1, 0), T(i, 1), T(i + 1, 0), 0);
      for (let k = 0, t = tip ? 1 : 0; k < m - 1; k++, t += 2) {      // as in ribbon(): two triangles per field
        PATCH.tri(b + k, a + k, a + k + 1, k ? T(i, t - 1) : tip ? T(i, 0) : -1, T(i - 1, t + 1), T(i, t + 1), 0);
        PATCH.tri(b + k, a + k + 1, b + k + 1, T(i, t), k < m - 2 ? T(i, t + 2) : -1, T(i + 1, t), 0);
      }
    }
    PATCH.fit(hf, (x, z, cx, cz) => ground(x, z, cx, cz) + off, off);
    PATCH.thin();
    geo.hw = hw; geo.tag = tag;
    emitPatch(geo, hf, PATCH, level);
    geo.hw = 0; geo.tag = 0;
  };
  lay(geos.asphalt, 4.2, [[c.R + 0.5, 2.5], [c.R, 3]], [c.x - ox * 0.5, c.z - oz * 0.5, 0], 3);
  if (paved && c.p[0] && c.p[1]) lay(geos.sidewalk, 3.4, [[c.R, 0], [(f) => Math.max(0.02, c.R - c.pavement(f)), 0]], null, 0, made);
  let t = 0;
  return { side: 1, samples: arc.map(([x, z, nx, nz], i) => { if (i) t += Math.hypot(x - arc[i - 1][0], z - arc[i - 1][1]); return { x, z, tx: -nz, tz: nx, ox: nx, oz: nz, y: 0, t }; }) };
}

/** A ring in slices across (ux, uz), half a metre each → [middle x, z, ux, uz, half its length, half its width]: no paint lies in them. */
function slices(ring, ux, uz) {
  const P = []; for (let k = 0; k < ring.length; k += 2) P.push([ring[k] * ux + ring[k + 1] * uz, ring[k + 1] * ux - ring[k] * uz]);
  const b0 = Math.min(...P.map((p) => p[0])), b1 = Math.max(...P.map((p) => p[0])), n = Math.max(1, Math.round((b1 - b0) / 0.5)), h = (b1 - b0) / n / 2, out = [];
  for (let k = 0; k < n; k++) {
    const b = b0 + (2 * k + 1) * h, A = [];
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[0] > b) !== (q[0] > b)) A.push(p[1] + ((q[1] - p[1]) * (b - p[0])) / (q[0] - p[0])); }
    if (A.length < 2) continue;
    const a0 = Math.min(...A), a1 = Math.max(...A), a = (a0 + a1) / 2;
    out.push([b * ux - a * uz, b * uz + a * ux, ux, uz, h, (a1 - a0) / 2]);
  }
  return out;
}
/** An island of any outline (`ring`: x, z, x, z …, seen whole from its middle): its kerb all round, filled like the others. Returns its kerb line. */
export function islandShape(geos, hf, ring, made = 0) {
  const line = ringKerb(geos, hf, ring), g = geos.pavers, tag = g.tag, n = {}, N = ring.length / 2, in_ = CURB_W / 2, P = [];
  for (let k = 0; k < N; k++) P.push([ring[2 * k], ring[2 * k + 1]]);
  const c = [0, 1].map((o) => P.reduce((t, p) => t + p[o], 0) / N);
  const v = (x, z) => { hf.getNormal(x, z, n); return g.v(x, hf.getHeight(x, z) + OFF + 5 * LV + CURB_H - 0.02, z, n.x, n.y, n.z, 0, 0, 5); };
  g.tag = made;
  const mid = v(...c), edge = P.map(([x, z], k) => { const a = P[(k + N - 1) % N], b = P[(k + 1) % N], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return v(x - (dz / l) * in_, z + (dx / l) * in_); });
  for (let k = 0; k < N; k++) g.up(mid, edge[k], edge[(k + 1) % N]);
  g.tag = tag;
  return line;
}

/**
 * One end of a refuge island: kerbed, flat towards the crossing at (x, z), round `len` m on along (ux, uz); or, `free`-standing, a whole
 * island with (x, z) in its middle and both ends round. Returns its kerb line.
 */
export function islandNose(geos, hf, x, z, ux, uz, width, len, free = false, made = 0) {
  if (hf.around) hf = hf.around(x - len - 2, z - len - 2, x + len + 2, z + len + 2);
  const hw = width / 2, r = Math.min(hw, len - 0.1), N = 10, outline = [], parts = Math.ceil((len - r) / 2.5);
  for (let k = 0; k < parts; k++) outline.push([hw, ((len - r) * k) / parts, 1, 0]);
  for (let k = 0; k <= N; k++) { const a = (Math.PI * k) / N; outline.push([hw * Math.cos(a), len - r + r * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  for (let k = parts - 1; k >= 0; k--) outline.push([-hw, ((len - r) * k) / parts, -1, 0]);
  if (free) {
    // the same half again, turned round
    const half = Math.min(hw, len / 2), s = len / 2 - half, end = [];
    for (let k = 0; k <= N; k++) { const a = (Math.PI * k) / N; end.push([hw * Math.cos(a), s + half * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    outline.length = 0;
    const m = Math.ceil((2 * s) / 2.5), side = (sg) => { for (let k = 1; k < m; k++) outline.push([sg * hw, sg * (-s + (2 * s * k) / m), sg, 0]); };
    side(1); outline.push(...end); side(-1); outline.push(...end.map((p) => p.map((q) => -q)));
    outline.push(outline[0]);
  }
  const at = (a, b) => [x - uz * a + ux * b, z + ux * a + uz * b];
  const run = (pts) => {
    let t = 0;
    return { samples: pts.map(([a, b, na, nb], i) => {
      const [px, pz] = at(a, b), nx = -uz * na + ux * nb, nz = ux * na + uz * nb;       // (nx, nz): out of the island
      if (i) t += Math.hypot(a - pts[i - 1][0], b - pts[i - 1][1]);
      return { x: px, z: pz, tx: -nz, tz: nx, ox: -nx, oz: -nz, y: 0, t };
    }) };
  };
  const line = curbRun(geos.curb, hf, run(outline), 5, false);
  if (!free) curbRun(geos.curb, hf, run([[-hw, 0, 0, -1], [hw, 0, 0, -1]]), 5, false);
  // filled to just under the top of its kerb
  const g = geos.pavers, tag = g.tag, n = {}, inner = 1 - CURB_W / 2 / hw;
  const v = (a, b) => { const [px, pz] = at(a, b); hf.getNormal(px, pz, n); return g.v(px, hf.getHeight(px, pz) + OFF + 5 * LV + CURB_H - 0.02, pz, n.x, n.y, n.z, 0, 0, 5); };
  g.tag = made;
  const c = free ? 0 : len / 2, mid = v(0, c), ring = outline.map(([a, b]) => v(a * inner, c + (b - c) * inner));
  if (free) ring.pop();
  for (let k = 0; k < ring.length; k++) g.up(mid, ring[k], ring[(k + 1) % ring.length]);
  g.tag = tag;
  return free ? line : [...line, line[0], line[1]];
}

/**
 * The kerb of the island in the middle of a roundabout (render.json `rings`, from roads/roundabouts.json): all round in one piece, open: in it
 * lies the ground with its own lawn or bed (w20: put together from the stations of the streets it had gaps and steps). Returns its line.
 */
export function ringKerb(geos, hf, ring) {
  const n = ring.length / 2, xs = ring.filter((_, i) => !(i & 1)), zs = ring.filter((_, i) => i & 1), samples = [];
  if (hf.around) hf = hf.around(Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2);
  for (let k = 0, t = 0; k <= n; k++) {
    const i = k % n, a = (i + n - 1) % n, b = (i + 1) % n, dx = xs[b] - xs[a], dz = zs[b] - zs[a], l = Math.hypot(dx, dz) || 1;
    if (k) t += Math.hypot(xs[i] - xs[a], zs[i] - zs[a]);
    samples.push({ x: xs[i], z: zs[i], tx: dx / l, tz: dz / l, ox: -dz / l, oz: dx / l, y: 0, t });      // (o: into the island)
  }
  return curbRun(geos.curb, hf, { samples }, 5, false);
}

const domeSides = (q) => (q.r > 3 ? 32 : 20), HOLE = 0.12, EVEN = 0.45;     // m from its edge: so far in the asphalt goes on under it; there it has come down from the asphalt to the ground
const round = (q, d) => Array.from({ length: domeSides(q) }, (_, k) => { const a = (2 * Math.PI * k) / domeSides(q); return [q.x + d * Math.cos(a), q.z + d * Math.sin(a)]; });

/**
 * The low dome in the middle of a small roundabout (physics/domes.js): as high over the ground as one rides on it, and nowhere under the road drawn so far, top(x, z). Rings of corners at every bend
 * of its profile and wherever its surface changes; there twice, one for each surface. Returns its outline.
 */
export function domeShape(geo, hf, top, q) {
  const N = domeSides(q), n = {}, tag = geo.tag, radii = new Set(), bands = [];
  radii.add(q.r - HOLE); if (q.r > 3) radii.add(q.r - EVEN);
  for (let i = 2; i < q.rows.length; i += 2) radii.add(q.rows[i]);
  for (let i = 0; i < q.bands.length; i += 2) { radii.add(q.bands[i]); bands.push([q.bands[i], stretches(q.bands[i + 1])[0][1]]); }
  const R = [...radii].sort((a, b) => a - b), slope = (d) => (liftAt(q, Math.min(q.r - 1e-4, d + 0.15)) - liftAt(q, Math.max(0, d - 0.15))) / (Math.min(q.r, d + 0.15) - Math.max(0, d - 0.15));
  const ring = (d, t) => {
    geo.tag = t;
    return Array.from({ length: d ? N : 1 }, (_, k) => {
      const a = (2 * Math.PI * k) / N, ux = Math.cos(a), uz = Math.sin(a), x = q.x + ux * d, z = q.z + uz * d, s = d ? slope(d) : 0;
      hf.getNormal(x, z, n);
      const nx = n.x / n.y - ux * s, nz = n.z / n.y - uz * s, l = Math.hypot(nx, 1, nz);
      return geo.v(x, Math.max(hf.getHeight(x, z) + liftAt(q, d), top(x, z) + LV), z, nx / l, 1 / l, nz / l, 0, 0, 5.4);
    });
  };
  let b = 0, last = ring(0, bands[0][1]);
  for (const [i, d] of R.entries()) {
    const at = ring(d, bands[b][1]);
    for (let k = 0; k < N; k++) {
      const m = (k + 1) % N;
      if (!i) geo.up(last[0], at[k], at[m]); else { geo.up(last[k], at[k], at[m]); geo.up(last[k], at[m], last[m]); }
    }
    last = d >= bands[b][0] - 1e-6 && b < bands.length - 1 ? ring(d, bands[++b][1]) : at;
  }
  geo.tag = tag;
  return round(q, q.r).flat();
}

/** Takes what a surface has inside a convex ring [[x, z], …] out of it: the asphalt under a dome lies up to 7 cm over the ground and would stand out of it. */
export function cutOut(geo, ring) {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  let to = 0;
  const parts = [];
  for (let i = 0; i < geo.ni; i += 3) {
    const I = [geo.idx[i], geo.idx[i + 1], geo.idx[i + 2]], X = I.map((v) => geo.pos[3 * v]), Z = I.map((v) => geo.pos[3 * v + 2]);
    if (Math.max(...X) > x0 && Math.min(...X) < x1 && Math.max(...Z) > z0 && Math.min(...Z) < z1) {
      const T = I.map((_, k) => [X[k], Z[k]]), left = without(T, ring);
      if (!(left.length === 1 && left[0] === T)) { parts.push([I, T, left]); continue; }
    }
    for (let k = 0; k < 3; k++) geo.idx[to++] = I[k];
  }
  geo.ni = to;
  for (const [I, T, left] of parts) {
    const [[ax, az], [bx, bz], [cx, cz]] = T, D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(D) < 1e-9) continue;
    for (const P of left) {
      const ids = P.map((p) => {
        const k = T.indexOf(p); if (k >= 0) return I[k];
        const u = ((bz - cz) * (p[0] - cx) + (cx - bx) * (p[1] - cz)) / D, v = ((cz - az) * (p[0] - cx) + (ax - cx) * (p[1] - cz)) / D, W = [u, v, 1 - u - v], id = geo.v(p[0], 0, p[1], 0, 1, 0, 0, 0);
        for (const [f, w] of PER_VERTEX) if (geo[f] && f !== 'tags') for (let c = 0; c < w; c++) geo[f][id * w + c] = W.reduce((t, q, j) => t + q * geo[f][I[j] * w + c], 0);
        if (geo.tags) geo.tags[id] = geo.tags[I[0]];
        return id;
      });
      for (let k = 1; k + 1 < ids.length; k++) geo.up(ids[0], ids[k], ids[k + 1]);
    }
  }
}

/**
 * Where kerbs are lowered: → (x, z) => height of the kerb stone there. At the ends of a zebra, where a drive crosses and along a pavement that
 * runs on across a side street, and where the laser shows no step at a junction (render.json `flush`); back to full height within RAMP m.
 */
const RAMP = 0.6;
export function loweredKerbs(roads, hints, markings, carry) {
  const grid = new Grid(8);
  // each: a band from (x, z) `len` m along (ux, uz), `hw` to both sides
  const band = (x, z, ux, uz, len, hw) => grid.add(x, z, x + ux * len, z + uz * len, hw + RAMP, { x, z, ux, uz, len, hw });
  for (const [ax, az, bx, bz, width] of markings?.zebras || []) {
    const l = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / l, uz = (bz - az) / l;
    band(ax - ux * 1.5, az - uz * 1.5, ux, uz, l + 3, width / 2);
  }
  for (const w of roads.ways) {
    if (w.kind !== 'service' || w.bridge || w.tunnel || w.area) continue;
    const sec = sectionOf(w), n = w.pts.length / 2;
    let L = 0;
    for (let i = 0; i < n - 1; i++) L += Math.hypot(w.pts[2 * i + 2] - w.pts[2 * i], w.pts[2 * i + 3] - w.pts[2 * i + 1]);
    // (its two ends: there it leaves a street)
    for (const [i, j, s] of [[0, 1, 0], [n - 1, n - 2, L]]) {
      const x = w.pts[2 * i], z = w.pts[2 * i + 1], dx = w.pts[2 * j] - x, dz = w.pts[2 * j + 1] - z, l = Math.hypot(dx, dz);
      if (l > 0.5) band(x, z, dx / l, dz / l, Math.min(l, 9), Math.min(3.5, Math.max(1.5, (sec.kerb(s, 1) + sec.kerb(s, -1)) / 2)));
    }
  }
  const byId = new Map(roads.ways.map((w) => [w.id, w])), low = new Map();
  for (const id of new Set((hints.carried || []).map((c) => c[0]))) low.set(id, [...carry.of(id)]);
  for (const [id, side, from, to] of hints.flush || []) { if (!low.has(id)) low.set(id, []); low.get(id).push({ side, from, to }); }
  for (const [id, list] of low) {
    const w = byId.get(id);
    if (!w) continue;
    const pl = polyline(w.pts), sec = sectionOf(w), p = {}, q = {};
    for (const c of list) for (let t = c.from; t < c.to; t += 2) {
      const to = Math.min(t + 2, c.to), mid = (t + to) / 2, k = sec.kerb(mid, c.side) * c.side;
      pl.at(t, p); pl.at(to, q);
      const l = Math.hypot(q.x - p.x, q.z - p.z);
      if (l > 0.05) band(p.x - p.tz * k, p.z + p.tx * k, (q.x - p.x) / l, (q.z - p.z) / l, l, 0.8);
    }
  }
  return (x, z) => {
    let far = RAMP;
    for (const b of grid.at(x, z) || []) {
      const a = (x - b.x) * b.ux + (z - b.z) * b.uz, t = Math.abs((z - b.z) * b.ux - (x - b.x) * b.uz);
      far = Math.min(far, Math.hypot(Math.max(0, -a, a - b.len), Math.max(0, t - b.hw)));
    }
    return CURB_LOW + ((CURB_H - CURB_LOW) * far) / RAMP;
  };
}
/** The height of one kerb: as `drops` has it, and down to the road over the last TIP m before an end that stands free (tidyKerbs: `tips`). */
const TIP = 0.9;
export function runHeight(run, drops) {
  if (run.low) return () => CURB_LOW;
  if (!run.tips?.length) return drops;
  return (x, z) => Math.min(drops(x, z), ...run.tips.map((p) => CURB_LOW + ((CURB_H - CURB_LOW) * Math.min(1, Math.max(0, Math.hypot(x - p.x, z - p.z) - TIP) / RAMP))));
}
/** A kerb's run with samples of its own where its height changes. */
export function withDrops(run, height) {
  const S = run.samples, out = [S[0]];
  for (let i = 1; i < S.length; i++) {
    const a = S[i - 1], b = S[i], L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(L / 0.3), mix = (k, f) => a[k] + (b[k] - a[k]) * f;
    const at = (f) => { const s = { ...b }; for (const k of ['x', 'z', 'tx', 'tz', 'ox', 'oz', 'y', 't']) s[k] = mix(k, f); return s; };
    let prev = height(a.x, a.z), run = null;
    for (let k = 1; k <= n; k++) {
      const s = k < n ? at(k / n) : b, h = height(s.x, s.z);
      if (k < n && Math.abs(h - prev) > 0.004) { if (run) out.push(run); out.push(s); run = null; } else run = k < n ? s : null;
      if (k === n && run) out.push(run);
      prev = h;
    }
    out.push(b);
  }
  return { ...run, samples: out };
}

/** Granite curb along one run: road-side face, top, back face, end caps; `height(x, z)`: how high it stands (all of it CURB_H). Returns the kept edge line. */
export function curbRun(geo, hf, run, level, deck, height = null) {
  if (!deck && !run.whole) {
    const h = (x, z) => hf.getHeight(x, z), parts = betweenWalls(offWall(run.samples, h), h);
    return parts.flatMap((samples) => [...curbRun(geo, hf, { ...run, samples, whole: true }, level, deck, height)]);
  }
  const S = run.samples;
  const W = CURB_W, up = (s) => (height ? height(s.x, s.z) : CURB_H);
  const base = (s) => (deck ? s.y + DECK_UP + level * LV : hf.getHeight(s.x, s.z) + OFF + level * LV);
  const back = (s) => (deck ? base(s) : hf.getHeight(s.x + s.ox * W, s.z + s.oz * W) + OFF + LV);
  // keep samples where the line or the heights bend
  const U = S.map(up), Y = S.map((s, k) => base(s) + U[k]), keep = new Uint8Array(S.length), todo = [[0, S.length - 1]];
  /** The sample between i and j furthest off the straight stone between them, -1: none by too much. */
  const worst = (i, j) => {
    const a = S[i], b = S[j], dx = b.x - a.x, dz = b.z - a.z, round = Math.hypot(dx, dz) < 0.01, L = round ? 1 : Math.hypot(dx, dz);
    let far = 1, at = -1;
    for (let k = i + 1; k < j; k++) {
      const rx = S[k].x - a.x, rz = S[k].z - a.z, f = (rx * dx + rz * dz) / (L * L);
      // (the ground under it to 5 cm; where the stone itself is lowered, to 2 cm)
      // (round, w20: from the end back to the start of a closed kerb: on level ground nothing of it was left)
      const d = Math.max(round ? Math.hypot(rx, rz) : Math.abs(rx * dz - rz * dx) / L, Math.abs(Y[i] + (Y[j] - Y[i]) * f - Y[k]), height ? 2.5 * Math.abs(U[i] + (U[j] - U[i]) * f - U[k]) : 0) / 0.05;
      if (d > far) { far = d; at = k; }
    }
    return at < 0 && L > 24 && j - i > 1 ? (i + j) >> 1 : at;
  };
  keep[0] = keep[S.length - 1] = 1;
  while (todo.length) {
    const [i, j] = todo.pop(), at = worst(i, j);
    if (at > 0) { keep[at] = 1; todo.push([i, at], [at, j]); }
  }
  // (w19) ... and as few of them as do: from each the stone goes on as far as it fits, up to 24 m
  for (let i = 0, k = 1; k < S.length; i = k, k++) {
    while (!keep[k]) k++;                       // (this far it fits already)
    keep[k] = 0;
    while (k + 1 < S.length && Math.hypot(S[k + 1].x - S[i].x, S[k + 1].z - S[i].z) < 24 && worst(i, k + 1) < 0) keep[++k] = 0;
    keep[k] = 1;
  }
  const P = S.filter((_, k) => keep[k]);
  const quad = (a, b, c, d, nx, ny, nz) => {
    // a-b along the run at one edge, d-c at the other; wind to agree with (nx, ny, nz)
    const i0 = geo.v(a[0], a[1], a[2], nx, ny, nz, 0, 0, level), i1 = geo.v(b[0], b[1], b[2], nx, ny, nz, 1, 0, level);
    const i2 = geo.v(c[0], c[1], c[2], nx, ny, nz, 1, 1, level), i3 = geo.v(d[0], d[1], d[2], nx, ny, nz, 0, 1, level);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
    if (cx * nx + cy * ny + cz * nz >= 0) { geo.t(i0, i1, i2); geo.t(i0, i2, i3); } else { geo.t(i0, i2, i1); geo.t(i0, i3, i2); }
  };
  const prof = P.map((s) => {
    const y0 = base(s), yb = back(s), H = up(s);
    return {
      a: [s.x, y0 - 0.03, s.z], b: [s.x, y0 + H, s.z],
      c: [s.x + s.ox * W, y0 + H, s.z + s.oz * W], d: [s.x + s.ox * W, Math.min(yb, y0 + H) - 0.03, s.z + s.oz * W], s,
    };
  });
  for (let k = 0; k < prof.length - 1; k++) {
    const A = prof[k], B = prof[k + 1];
    const ox = (A.s.ox + B.s.ox) / 2, oz = (A.s.oz + B.s.oz) / 2;
    quad(A.a, B.a, B.b, A.b, -ox, 0, -oz); // face toward the road
    quad(A.b, B.b, B.c, A.c, 0, 1, 0); // top
    quad(A.c, B.c, B.d, A.d, ox, 0, oz); // back (toward the sidewalk)
  }
  for (const [E, dir] of [[prof[0], -1], [prof[prof.length - 1], 1]]) {
    quad(E.a, E.d, E.c, E.b, E.s.tx * dir, 0, E.s.tz * dir);
  }
  const line = [];
  for (const s of P) line.push(+s.x.toFixed(2), +s.z.toFixed(2));
  return line;
}

// ---------------------------------------------------------------------------------------------
/** Station chain of a bridge structure: interpolation by arc length. */
export function stationChain(stations) {
  const n = stations.length / 5;
  const S = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const x = stations[5 * i], z = stations[5 * i + 1];
    if (i) s += Math.hypot(x - S[i - 1].x, z - S[i - 1].z);
    S.push({ x, z, y: stations[5 * i + 2], uL: stations[5 * i + 3], uR: stations[5 * i + 4], s });
  }
  for (let i = 0; i < n; i++) {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(n - 1, i + 1)];
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    S[i].tx = dx / l; S[i].tz = dz / l; S[i].nx = -dz / l; S[i].nz = dx / l;
  }
  const L = S[n - 1].s;
  function at(t) {
    let i = 0;
    while (i < n - 2 && S[i + 1].s < t) i++;
    const a = S[i], b = S[Math.min(n - 1, i + 1)];
    const f = b.s > a.s ? Math.max(0, Math.min(1, (t - a.s) / (b.s - a.s))) : 0;
    const L2 = (k) => a[k] + (b[k] - a[k]) * f;
    const tx = L2('tx'), tz = L2('tz'), tl = Math.hypot(tx, tz) || 1;
    return { x: L2('x'), z: L2('z'), y: L2('y'), uL: L2('uL'), uR: L2('uR'), tx: tx / tl, tz: tz / tl, nx: -tz / tl, nz: tx / tl, s: t };
  }
  return { S, L, at };
}

const P = (st, u, y) => [st.x + st.nx * u, y, st.z + st.nz * u];

/** Abutment wall extents: stations where the deck is low over the ground (gap closed by stone). */
export function abutmentRanges(struct, chain, hf) {
  const out = [];
  // ground under a deck's edge. Where the step below it is a wall of its own (src/world/walls) just inside the edge, the
  // ground behind that wall counts: the stone hung down in front of it in teeth, one per station (w15, Grand-Pont)
  const ground = (st, u, inward, yb) => {
    const g = hf.getHeight(st.x + st.nx * u, st.z + st.nz * u);
    if (yb - g < 2) return g;
    const v = u + 1.6 * inward, i = hf.getHeight(st.x + st.nx * v, st.z + st.nz * v);
    return i > yb - 1 ? i : g;
  };
  const lay = bridgeLayout(struct, chain, hf);
  if (lay) {
    // named bridges close their ends themselves (bridges.js); walls only outside the arched part
    for (const st of chain.S) {
      const yb = st.y - struct.thick;
      const gl = ground(st, st.uL, Math.sign(st.uR - st.uL), yb), gr = ground(st, st.uR, Math.sign(st.uL - st.uR), yb);
      const inside = st.s >= lay.covered[0] - 0.5 && st.s <= lay.covered[1] + 0.5;
      out.push({ wall: !inside && yb - Math.min(gl, gr) > 0.05, gl, gr, yb });
    }
    return out;
  }
  const thick = struct.thick;
  if (struct.finish === 'galv') return chain.S.map((st) => ({ wall: false, gl: st.y, gr: st.y, yb: st.y - thick }));
  // (under a surveyed footbridge it is open as soon as somebody fits through)
  const lim = struct.style === 'arch' ? Infinity : struct.exact ? 1.6 : 3.0;
  const archRanges = struct.arches || [];
  const firstArch = archRanges.length ? archRanges[0][0] : Infinity;
  const lastArch = archRanges.length ? archRanges[archRanges.length - 1][1] : -Infinity;
  for (const st of chain.S) {
    const yb = st.y - thick;
    const inArch = struct.style === 'arch' && st.s >= firstArch - 0.5 && st.s <= lastArch + 0.5;
    const pierCovered = struct.style === 'arch' && archRanges.length && inArch;
    const gl = ground(st, st.uL, Math.sign(st.uR - st.uL), yb), gr = ground(st, st.uR, Math.sign(st.uL - st.uR), yb);
    const clear = yb - Math.min(gl, gr);
    out.push({ wall: !pierCovered && clear > 0.05 && clear < lim, gl, gr, yb });
  }
  return out;
}

/**
 * Railing runs of a structure: [s0, s1] arc-length ranges per side (−1 = uL edge, +1 = uR edge), i.e.
 * [0, L] minus `struct.gaps` (openings where ways join the deck or another deck lies alongside;
 * pipeline/roads/bridge_fix.py). Shared by the renderer and the colliders so both agree.
 */
export function railRuns(struct, L) {
  const out = { [-1]: [], [1]: [] };
  for (const side of [-1, 1]) {
    const g = (struct.gaps || []).filter((q) => q[0] === side).map((q) => [q[1], q[2]]).sort((a, b) => a[0] - b[0]);
    let s = 0;
    for (const [a, b] of g) {
      if (a > s + 0.05) out[side].push([s, Math.min(a, L)]);
      s = Math.max(s, b);
    }
    if (s < L - 0.05) out[side].push([s, L]);
  }
  return out;
}

/** Points along a railing run: the run ends plus every station strictly inside it. */
export function railPoints(chain, run) {
  const pts = [chain.at(run[0])];
  for (const st of chain.S) if (st.s > run[0] + 1e-6 && st.s < run[1] - 1e-6) pts.push(st);
  pts.push(chain.at(run[1]));
  return inOnePiece(pts);
}
/** (`stay`: the stations that are kept whatever they are) */
function inOnePiece(pts, stay = null) {
  // a straight, even stretch is one piece: leave out the stations within 1 cm of the line between their neighbours
  const off = (p, a, b, k) => Math.abs(p[k] - a[k] - ((b[k] - a[k]) * (p.s - a.s)) / (b.s - a.s)) > 0.01;
  for (let i = 1; i + 1 < pts.length;) {
    const [a, p, b] = [pts[i - 1], pts[i], pts[i + 1]];
    if (!stay?.has(p) && b.s - a.s > 0 && b.s - a.s < 24 && !['x', 'z', 'y', 'uL', 'uR', 'nx', 'nz'].some((k) => off(p, a, b, k))) pts.splice(i, 1); else i++;
  }
  return pts;
}

/** Does [s0, s1] on `side` overlap a railing gap? (abutment walls are left open there too) */
export function inGap(struct, side, s0, s1) {
  for (const q of struct.gaps || []) if (q[0] === side && q[1] < s1 && q[2] > s0) return true;
  return false;
}

/** Closed ends of a deck (struct.ends): { st, out, kind } per end that has one, `out` = +-1 along the tangent, away from
 *  the deck. 'door': the house it leads to; 'gate': a railing across (stairs or a roof nobody rides on from here).
 *  struct.back: m the closing stands before the end, where that lies on the pavement it leads to. */
export function closedEnds(struct, chain) {
  const out = [], back = struct.back ?? 0;
  if (struct.ends?.[0]) out.push({ st: back ? chain.at(back) : chain.S[0], out: -1, kind: struct.ends[0] });
  if (struct.ends?.[1]) out.push({ st: back ? chain.at(chain.L - back) : chain.S[chain.S.length - 1], out: 1, kind: struct.ends[1] });
  return out;
}

const DOOR_W = 1.1, DOOR_H = 2.15;
function drawEnd(geo, struct, e) {
  const { st, kind } = e, y = st.y;
  const p = { x: st.x, z: st.z, tx: st.tx, tz: st.tz };
  if (kind === 'gate') {
    if (struct.parapet === 'stone') { pierBox(geo, p, st.uL, st.uR, 0.25, y - 0.05, y + 1.0, COLORS.concrete); return; }
    for (const [y0, y1] of [[0.98, 1.06], [0.48, 0.53]]) pierBox(geo, p, st.uL, st.uR, 0.06, y + y0, y + y1, COLORS.metal);
    const n = Math.max(1, Math.round((st.uR - st.uL) / 0.14));
    for (let i = 0; i <= n; i++) {
      const u = st.uL + 0.03 + ((st.uR - st.uL - 0.06) * i) / n;
      pierBox(geo, p, u - 0.012, u + 0.012, 0.024, y, y + 1.0, COLORS.metal, false);
    }
    return;
  }
  // door: a frame with a dark leaf, standing on the deck against the facade; a railing closes what is left beside it
  const c = (st.uL + st.uR) / 2, h = DOOR_W / 2;
  pierBox(geo, p, c - h - 0.1, c - h, 0.16, y - 0.05, y + DOOR_H + 0.1, COLORS.concrete);
  pierBox(geo, p, c + h, c + h + 0.1, 0.16, y - 0.05, y + DOOR_H + 0.1, COLORS.concrete);
  pierBox(geo, p, c - h, c + h, 0.16, y + DOOR_H, y + DOOR_H + 0.1, COLORS.concrete);
  pierBox(geo, p, c - h, c + h, 0.08, y - 0.05, y + DOOR_H, COLORS.door);
  for (const [u0, u1] of [[st.uL, c - h - 0.1], [c + h + 0.1, st.uR]]) {
    if (u1 - u0 < 0.15) continue;
    for (const [y0, y1] of [[0.98, 1.06], [0.48, 0.53]]) pierBox(geo, p, u0, u1, 0.06, y + y0, y + y1, COLORS.metal);
  }
}

const GALV = { post: 1.3, rail: [1.0, 1.045, 0.11], wires: [0.2, 0.4, 0.6, 0.8] };
/** A light footbridge of boards between two slim steel beams, open underneath: flat posts, a wide flat handrail, wires. */
function galvBridge(geo, hf, struct, chain) {
  const S = chain.S, L = chain.L, th = struct.thick, C = COLORS;
  const strip = (pts, key, inner, outer, y0, y1, col, flat = false) => {       // a bar along one edge, `inner` / `outer` m inside of it
    const side = key === 'uL' ? 1 : -1;
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1], ua = a[key] + side * outer, ub = b[key] + side * outer, va = a[key] + side * inner, vb = b[key] + side * inner;
      geo.quad(P(a, ua, a.y + y0), P(b, ub, b.y + y0), P(b, ub, b.y + y1), P(a, ua, a.y + y1), col);
      if (flat) continue;
      geo.quad(P(a, va, a.y + y0), P(b, vb, b.y + y0), P(b, vb, b.y + y1), P(a, va, a.y + y1), col);
      geo.quad(P(a, ua, a.y + y1), P(b, ub, b.y + y1), P(b, vb, b.y + y1), P(a, va, a.y + y1), col);
      geo.quad(P(a, ua, a.y + y0), P(b, ub, b.y + y0), P(b, vb, b.y + y0), P(a, va, a.y + y0), col);
    }
  };
  for (let i = 0; i + 1 < S.length; i++) {
    const a = S[i], b = S[i + 1];
    geo.quad(P(a, a.uL, a.y - 0.03), P(b, b.uL, b.y - 0.03), P(b, b.uR, b.y - 0.03), P(a, a.uR, a.y - 0.03), C.deck);
    geo.quad(P(a, a.uL, a.y - 0.1), P(b, b.uL, b.y - 0.1), P(b, b.uR, b.y - 0.1), P(a, a.uR, a.y - 0.1), C.shade);
  }
  const runs = railRuns(struct, L);
  for (const [side, key] of [[-1, 'uL'], [1, 'uR']]) {
    strip(S, key, 0.08, 0, -th, 0.02, C.galv);
    for (const run of runs[side]) {
      const pts = railPoints(chain, run), l = run[1] - run[0], bays = Math.max(1, Math.round((l - 0.1) / GALV.post));
      strip(pts, key, GALV.rail[2], 0, GALV.rail[0], GALV.rail[1], C.galv);
      for (const y of GALV.wires) strip(pts, key, 0.05, 0.05, y, y + 0.014, C.galvDark, true);
      for (let i = 0; i <= bays; i++) {                        // flat posts, edge on to the deck
        const st = chain.at(run[0] + 0.05 + ((l - 0.1) * i) / bays), u = st[key] - side * 0.05;
        pierBox(geo, { x: st.x + st.nx * u, z: st.z + st.nz * u, tx: st.tx, tz: st.tz }, -0.05, 0.05, 0.05, st.y - th, st.y + GALV.rail[0], C.galv, false);
      }
    }
  }
  for (const f of [0.3, 0.62]) {                               // short legs in the water
    const st = chain.at(L * f), g = hf.getHeight(st.x, st.z);
    if (st.y - th - g > 0.15) for (const u of [st.uL + 0.45, st.uR - 0.45]) pierBox(geo, { x: st.x + st.nx * u, z: st.z + st.nz * u, tx: st.tx, tz: st.tz }, -0.08, 0.08, 0.16, g - 0.3, st.y - 0.1, C.shade);
  }
}

/** The walls that stand on a deck (bridges.json `beams`: [from, to m along it, left and right edge m across, height at each]) in straight pieces: [{ a, b: stations, u0, u1, h0, h1 }] */
export function deckBeams(struct, chain) {
  return (struct.beams || []).flatMap(([from, to, u0, u1, h0, h1]) => { const P = railPoints(chain, [Math.max(0, from), Math.min(chain.L, to)]); return P.slice(1).map((b, i) => ({ a: P[i], b, u0, u1, h0, h1, first: i === 0, last: i === P.length - 2 })); });
}
/** Deck slab, parapets/railings, piers, arches, abutments for one bridge structure. */
export function bridgeStructure(geo, hf, struct) {
  const chain = stationChain(struct.stations);
  if (struct.finish === 'galv' && chain.S.length > 1) { galvBridge(geo, hf, struct, chain); return; }
  const S = chain.S;
  const n = S.length;
  if (n < 2) return;
  const stoneLike = struct.style === 'arch', pale = struct.finish === 'pale';
  const body = pale ? COLORS.pale : struct.steel ? COLORS.metal : stoneLike ? COLORS.stone : COLORS.concrete;
  const bodyDark = struct.steel ? COLORS.metal : stoneLike ? COLORS.stoneDark : COLORS.concreteDark;
  const thick = struct.thick;
  const ab = abutmentRanges(struct, chain, hf);
  const walled = new Set(S.filter((_, i) => ab[i].wall)), even = inOnePiece([...S], walled);     // (w19: the slab too is one piece where it runs straight and even)
  for (let i = 0; i + 1 < even.length; i++) {
    const a = even[i], b = even[i + 1];
    const ya = a.y - 0.03, yb = b.y - 0.03;
    // slab top (between the way ribbons and the parapets)
    geo.quad(P(a, a.uL, ya), P(b, b.uL, yb), P(b, b.uR, yb), P(a, a.uR, ya), COLORS.deck);
    // slab sides + underside
    geo.quad(P(a, a.uL, ya), P(b, b.uL, yb), P(b, b.uL, yb - thick), P(a, a.uL, ya - thick), body);
    geo.quad(P(a, a.uR, ya), P(b, b.uR, yb), P(b, b.uR, yb - thick), P(a, a.uR, ya - thick), body);
    // (between two abutment walls down to the ground nobody sees the underside)
    if (!(walled.has(a) && walled.has(b)) || inGap(struct, -1, a.s, b.s) || inGap(struct, 1, a.s, b.s)) geo.quad(P(a, a.uL, ya - thick), P(b, b.uL, yb - thick), P(b, b.uR, yb - thick), P(a, a.uR, ya - thick), bodyDark);
  }
  for (let i = 0; i < n - 1; i++) {
    const a = S[i], b = S[i + 1];
    const ya = a.y - 0.03, yb = b.y - 0.03;
    // abutment walls down to the ground where the deck is low
    if (ab[i].wall && ab[i + 1].wall) {
      if (!inGap(struct, -1, a.s, b.s)) geo.quad(P(a, a.uL, ya - thick), P(b, b.uL, yb - thick), P(b, b.uL, ab[i + 1].gl - 0.5), P(a, a.uL, ab[i].gl - 0.5), bodyDark);
      if (!inGap(struct, 1, a.s, b.s)) geo.quad(P(a, a.uR, ya - thick), P(b, b.uR, yb - thick), P(b, b.uR, ab[i + 1].gr - 0.5), P(a, a.uR, ab[i].gr - 0.5), bodyDark);
    }
  }
  // parapets / railings: along the open runs only (gaps where ways join the deck, see railRuns)
  const runs = railRuns(struct, chain.L);
  for (const side of [-1, 1]) {
    const key = side < 0 ? 'uL' : 'uR';
    for (const run of runs[side]) {
      const pts = railPoints(chain, run);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const ya = a.y - 0.03, yb = b.y - 0.03;
        const ua = a[key], ub = b[key];
        if (struct.parapet === 'stone') {
          const w = 0.4 * -side, h = 1.0;
          geo.quad(P(a, ua, ya - 0.01), P(b, ub, yb - 0.01), P(b, ub, yb + h), P(a, ua, ya + h), body);
          geo.quad(P(a, ua + w, ya), P(b, ub + w, yb), P(b, ub + w, yb + h), P(a, ua + w, ya + h), body);
          geo.quad(P(a, ua, ya + h), P(b, ub, yb + h), P(b, ub + w, yb + h), P(a, ua + w, ya + h), pale ? COLORS.paleTop : COLORS.stoneDark);
        } else {
          const w = 0.06 * -side;
          for (const [y0, y1] of [[0.98, 1.06], [0.48, 0.53]]) {
            geo.quad(P(a, ua, ya + y0), P(b, ub, yb + y0), P(b, ub, yb + y1), P(a, ua, ya + y1), COLORS.metal);
            geo.quad(P(a, ua + w, ya + y1), P(b, ub + w, yb + y1), P(b, ub, yb + y1), P(a, ua, ya + y1), COLORS.metal);
            geo.quad(P(a, ua + w, ya + y0), P(b, ub + w, yb + y0), P(b, ub + w, yb + y1), P(a, ua + w, ya + y1), COLORS.metal);
          }
        }
      }
      // railing posts
      if (struct.parapet !== 'stone') {
        // one at each end of the run (w17: the rails stuck out up to 1.6 m past the last one)
        const L = run[1] - run[0], bays = Math.max(1, Math.round((L - 0.1) / 1.6));
        for (let i = 0; i <= bays; i++) {
          const st = chain.at(run[0] + 0.05 + ((L - 0.1) * i) / bays);
          const u = (side < 0 ? st.uL + 0.03 : st.uR - 0.03);
          pierBox(geo, { x: st.x + st.nx * u, z: st.z + st.nz * u, tx: st.tx, tz: st.tz }, -0.03, 0.03, 0.06, st.y - 0.05, st.y + 1.0, COLORS.metal, false, side < 0 ? 3 : 1);   // (its top is inside the rail; the face to the outside is left out: both faces of the others are drawn, the outline is the same)
        }
      }
    }
  }
  for (const e of closedEnds(struct, chain)) drawEnd(geo, struct, e);
  for (const { a, b, u0, u1, h0, h1, first, last } of deckBeams(struct, chain)) {
    const [A, B, C, D] = [[a, u0, h0], [b, u0, h0], [b, u1, h1], [a, u1, h1]].map(([st, u, h]) => [P(st, u, st.y - 0.05), P(st, u, st.y + h)]);
    for (const [p, q, draw] of [[A, B, true], [D, C, true], [A, D, first], [B, C, last]]) if (draw) geo.quad(p[0], q[0], q[1], p[1], COLORS.concrete);
    geo.quad(A[1], B[1], C[1], D[1], COLORS.concrete);
  }
  // piers
  for (const p of struct.piers || []) {
    if (struct.steel) {   // two slim steel columns instead of a concrete wall pier
      for (const u of [p.u0 + 0.12, p.u1 - 0.12]) pierBox(geo, p, u - 0.1, u + 0.1, 0.2, p.y0, p.y1, COLORS.metal);
    } else pierBox(geo, p, p.u0, p.u1, p.t, p.y0, p.y1, struct.style === 'arch' ? COLORS.stone : COLORS.concrete);
  }
  // arches (stone barrel vaults between piers)
  for (const [a0, a1] of struct.arches || []) {
    const r = (a1 - a0) / 2, mid = (a0 + a1) / 2;
    const stm = chain.at(mid);
    const crown = stm.y - thick - 0.55;
    let gmin = Infinity;
    for (let t = a0; t <= a1; t += 1) {
      const st = chain.at(t);
      gmin = Math.min(gmin, hf.getHeight(st.x, st.z));
    }
    const rise = Math.min(r, crown - (gmin + 2.2));
    if (rise < 0.8) continue;
    const N = 14;
    let prev = null;
    for (let k = 0; k <= N; k++) {
      const t = a0 + ((a1 - a0) * k) / N;
      const st = chain.at(t);
      const q = (t - mid) / r;
      const ya = crown - rise + rise * Math.sqrt(Math.max(0, 1 - q * q));
      const yb = st.y - thick;
      const cur = { st, ya, yb };
      if (prev) {
        const A = prev.st, B = st;
        for (const side of ['uL', 'uR']) {
          geo.quad(P(A, A[side], prev.yb), P(B, B[side], yb), P(B, B[side], ya), P(A, A[side], prev.ya), body);
          // voussoir ring: slightly darker band along the arch
          geo.quad(P(A, A[side], prev.ya + 0.45), P(B, B[side], ya + 0.45), P(B, B[side], ya), P(A, A[side], prev.ya), COLORS.stoneDark);
        }
        geo.quad(P(A, A.uL, prev.ya), P(B, B.uL, ya), P(B, B.uR, ya), P(A, A.uR, prev.ya), bodyDark);
      }
      prev = cur;
    }
  }
}

/** Box from y0 to y1, centred on (x,z), long axis across the bridge (u0..u1 along the normal),
 *  thickness t along the bridge tangent. 4 sides + top. */
export function pierBox(geo, p, u0, u1, t, y0, y1, color, top = true, open = -1) {
  const nx = -p.tz, nz = p.tx;
  const h = t / 2;
  const c = (u, v, y) => [p.x + nx * u + p.tx * v, y, p.z + nz * u + p.tz * v];
  const A = [u0, -h], B = [u1, -h], C = [u1, h], D = [u0, h];
  const ring = [A, B, C, D];
  for (let i = 0; i < 4; i++) {
    if (i === open) continue;
    const a = ring[i], b = ring[(i + 1) % 4];
    geo.quad(c(a[0], a[1], y0), c(b[0], b[1], y0), c(b[0], b[1], y1), c(a[0], a[1], y1), color);
  }
  if (top) geo.quad(c(A[0], A[1], y1), c(B[0], B[1], y1), c(C[0], C[1], y1), c(D[0], D[1], y1), color);
}

// ---------------------------------------------------------------------------------------------
/** The deck of a bridge (its ways, end to end) as a ground for paint: `hf` beyond its ends, else its height at the nearest point of the line. */
export function deckField(ways, hf) {
  const ends = new Map();
  for (const w of ways) for (const n of [w.nodes[0], w.nodes[w.nodes.length - 1]]) ends.set(n, (ends.get(n) || 0) + 1);
  const lines = ways.map((w) => ({ pl: polyline(w.pts, w.ys), open: [w.nodes[0], w.nodes[w.nodes.length - 1]].map((n) => ends.get(n) === 1) }));
  const near = (x, z) => {
    let best = Infinity, q = null;
    for (const { pl, open } of lines) {
      for (let i = 0; i < pl.n - 1; i++) {
        const dx = pl.xs[i + 1] - pl.xs[i], dz = pl.zs[i + 1] - pl.zs[i], l2 = dx * dx + dz * dz || 1e-9;
        const g = ((x - pl.xs[i]) * dx + (z - pl.zs[i]) * dz) / l2, f = Math.max(0, Math.min(1, g)), d = Math.hypot(pl.xs[i] + dx * f - x, pl.zs[i] + dz * f - z);
        if (d >= best) continue;
        const l = Math.sqrt(l2), dy = pl.ys[i + 1] - pl.ys[i];
        best = d;
        q = { off: (i === 0 && open[0] && g < 0) || (i === pl.n - 2 && open[1] && g > 1), y: pl.ys[i] + dy * f, slope: dy / l, tx: dx / l, tz: dz / l };
      }
    }
    return q;
  };
  return {
    getHeight(x, z) { const q = near(x, z); return q.off ? hf.getHeight(x, z) : q.y + DECK_UP - OFF; },
    getNormal(x, z, out = {}) {
      const q = near(x, z);
      if (q.off) return hf.getNormal(x, z, out);
      const l = Math.hypot(q.slope, 1); out.x = -q.slope * q.tx / l; out.y = 1 / l; out.z = -q.slope * q.tz / l; return out;
    },
  };
}

// ways whose surface a hero layer models (treads, plaza): never drawn by roads. 342267473 steps and
// 1587109082 footway up the middle of the Palais de Rumine perron (src/world/heroes); 130073008 the open stair
// down to the metro Riponne, and the stairs down to the underpasses (pipeline/metro/wells.py `ways`; src/world/metro).
export const HERO_SURFACES = new Set([342267473, 1587109082, 130073008,
  45779810, 364702432,   // (w19) the stairs of the Palais de justice (hero-palud/justice.js) and of Saint-Laurent (landmarks.js)
  61461052, 342267474, 342267475, 744363603, 744363607, 744363586, 744363596, 342267472, 744363590, 744363597,   // (w19) the forecourt of the Palais de Rumine: hero-palud/perron.js
  8020205, 5118828, 24607569, 44176030, 338140490, 338140489, 25507656, 23413104, 61456949, 1088119043, 1119973983, 956063203, 956063201,
  340172453, 1086372822, 1086906102,   // (w19) Délices: the ramp down to the platform, drawn by the metro layer
  // (w30) across the platforms of the Gare at its stairs, ramps and lifts: the slabs lie over them (rail/platforms.js), in the openings strips of asphalt hung in the air
  1421524550, 1421524551, 1421524552, 1421524553, 1421524554, 1421524555, 1421524556, 1421524557, 1421524558, 1423871581, 1423871582, 1423871583, 1423871584, 1423871585, 1423871586, 1423871587,
  1426400964, 1426400965, 1426400966, 1426400967, 1426400968, 1426400969]);

/**
 * Heightfield seen by the roads layer: the ground, except in front of through-tunnel mouths (render.json
 * `mouths`: [x, z, ux, uz, halfWidth, run, y0, yRun], built by pipeline/roads/build_roads.py
 * tunnel_grades). There the heightfield cell straddles the headwall and climbs the hill above the tunnel
 * (Barre: 517 → 522 m in the last 2 m), so the approach ribbons, kerbs, discs and paint stay on the ground
 * capped at the portal's road level y0 near the mouth (from -1 m inside it), and over the straight grade
 * from y0 to the ground `run` m out.
 * And except where a carriageway leaves a bridge (`lips`: [x, z, ux, uz, m left, m right, y, run], bridge_fix.py end_lips): the
 * ground beyond the end of the deck rises to it over `run` m, across the whole street, so that no lip runs across the asphalt.
 */
const HOLE_REACH = 2.9, UNDER = 1.5, ON_TOP = 2.5;
export function mouthField(ground, mouths, lips = null) {
  const hf = under(ground);                // (w19) the street under the arch of the Avenue d'Ouchy
  if (!mouths?.length && !lips?.length) return hf;
  const Z = (mouths || []).map(([x, z, ux, uz, hw, run, y0, yR]) => ({ x, z, ux, uz, hw, run, y0, yR, r: Math.hypot(run + 1, hw) + 0.5 }));
  const ends = (lips || []).map(([x, z, ux, uz, left, right, y, run]) => ({ x, z, ux, uz, left, right, y: y + DECK_UP - OFF, run, r: Math.hypot(run, Math.max(left, right) + 1) + 0.5 }));
  const base = hf.getHeight.bind(hf);
  const f = Object.create(hf);
  // 64 m squares a mouth reaches into (+ the step of getNormal): everywhere else it is the plain ground
  for (const m of [...Z, ...ends]) m.r += hf.res;
  const M = 64, nx = Math.ceil((hf.x1 - hf.x0) / M) + 1, nz = Math.ceil((hf.z1 - hf.z0) / M) + 1, near = new Uint8Array(nx * nz);
  for (const m of [...Z, ...ends]) {
    for (let i = Math.max(0, Math.floor((m.x - m.r - hf.x0) / M)); i <= Math.min(nx - 1, Math.floor((m.x + m.r - hf.x0) / M)); i++) {
      for (let j = Math.max(0, Math.floor((m.z - m.r - hf.z0) / M)); j <= Math.min(nz - 1, Math.floor((m.z + m.r - hf.z0) / M)); j++) near[j * nx + i] = 1;
    }
  }
  /** The ground at (x, z), raised to the end of a deck. */
  const risen = (x, z) => {
    let h = base(x, z);
    for (const e of ends) {
      const dx = x - e.x, dz = z - e.z;
      if (Math.abs(dx) > e.r || Math.abs(dz) > e.r) continue;
      const a = dx * e.ux + dz * e.uz, t = dz * e.ux - dx * e.uz, side = Math.max(0, t - e.right, -e.left - t);
      if (a < -UNDER || a > e.run || side > 1) continue;
      // (under the deck itself a touch lower: the ribbons beyond begin on a mitre, partly below its last metre)
      const top = a < 0 ? e.y - 0.02 : e.y + (base(x + e.ux * (e.run - a), z + e.uz * (e.run - a)) - e.y) * a / e.run;
      if (top > h) h += (top - h) * (1 - side);
    }
    return h;
  };
  const FACE = 0.1; // m: a point on the line of the headwall belongs to the street, not to the ground on top of it (two mouths share one, 1.6 degrees apart)
  /** Behind the face of a mouth's headwall, on top of it: a street that runs there keeps to its own ground (w19, Chauderon: kerbs
   *  and asphalt of the junction over the tunnel hung down to its floor, a dark ramp 6 m deep behind the wall). */
  const above = (m, x, z) => base(x, z) > m.y0 + ON_TOP;
  /** Is the ground near (x, z) not the plain ground? */
  f.nearMouth = (x, z) => near[Math.floor((z - hf.z0) / M) * nx + Math.floor((x - hf.x0) / M)] === 1;
  f.mouths = Z;
  f.getHeight = (x, z) => {
    if (near[Math.floor((z - hf.z0) / M) * nx + Math.floor((x - hf.x0) / M)] !== 1) return hf.getHeight(x, z);
    for (let i = 0; i < Z.length; i++) {
      const m = Z[i], dx = x - m.x, dz = z - m.z;
      if (Math.abs(dx) > m.r || Math.abs(dz) > m.r) continue;
      const a = dx * m.ux + dz * m.uz, l = Math.abs(dx * m.uz - dz * m.ux);
      if (a < -1 || a > m.run || l > m.hw) continue;
      if (a < -FACE && above(m, x, z)) return risen(x, z);
      // the ground, but never under the straight grade, and within the walls layer's terrain hole (2.9 m out
      // of the mouth, terrain cut above floor + 0.15 m: ground-shader.js uHole*) never over the floor
      const g = base(x, z), lin = m.y0 + (m.yR - m.y0) * Math.max(0, a) / m.run;
      const cap = a < HOLE_REACH ? m.y0 + 0.15 * Math.min(1, Math.max(0, a) / 1.5) : Infinity;
      return Math.max(lin, Math.min(g, cap));
    }
    return risen(x, z);
  };
  f.getNormal = (x, z, out) => {
    if (!f.nearMouth(x, z)) return hf.getNormal(x, z, out);
    // w15: on the approach the slope is that of the drawn road. Measured across the mouth it took in the hill behind the
    // headwall: a normal lying on its side, and the asphalt smeared over the first 3 m
    for (const m of Z) {
      const dx = x - m.x, dz = z - m.z, a = dx * m.ux + dz * m.uz, l = Math.abs(dx * m.uz - dz * m.ux);
      if (a < -1 || a > m.run || l > m.hw) continue;
      if (a < -FACE && above(m, x, z)) return hf.getNormal(x, z, out);
      const k = (m.yR - m.y0) / m.run, n = Math.hypot(k, 1);
      out = out ?? { x: 0, y: 1, z: 0 };
      out.x = -k * m.ux / n; out.y = 1 / n; out.z = -k * m.uz / n;
      return out;
    }
    return hf.constructor.prototype.getNormal.call(f, x, z, out);
  };
  /** The plain ground if no mouth is near the box, else this one. */
  f.around = (x0, z0, x1, z1) => {
    for (let x = x0; ; x = Math.min(x1, x + M)) {
      for (let z = z0; ; z = Math.min(z1, z + M)) { if (f.nearMouth(x, z)) return f; if (z >= z1) break; }
      if (x >= x1) return hf.around ? hf.around(x0, z0, x1, z1) : hf;
    }
  };
  return f;
}

/** Where the list of ways is cut for two to work on: this much of the points comes before. */
const SPLIT = 0.5;
export function splitAt(ways) {
  const all = ways.reduce((n, w) => n + w.pts.length, 0);
  let n = 0, k = 0;
  while (k < ways.length && n < SPLIT * all) n += ways[k++].pts.length;
  return k;
}

const LAID = ['asphalt', 'sidewalk', 'gravel', 'pavers', 'slabs', 'curb', 'markings'], CLIMB = 1, FLAT = 0.8;   // m; upward part of the normal of the steepest thing that is still a street (75 %)
/**
 * Takes out what hangs down a headwall (w19, report 72): a pavement along the wall over a mouth has one edge on the hill and the other in the street,
 * and the piece between them stood in the opening as a dark sheet (car park of the Riponne, Tunnel de la Vigie, Fraisse). Nothing laid on
 * the ground climbs more than CLIMB m within one steep triangle there.
 */
function noSheets(geos, mouths) {
  const at = (x, y, z) => atFront(x, z) || mouths.some((m) => {
    const dx = x - m.x, dz = z - m.z;
    if (Math.abs(dx) > m.r || Math.abs(dz) > m.r || y > m.y0 + 8) return false;
    const a = dx * m.ux + dz * m.uz;
    return a > -3 && a < 3 && Math.abs(dx * m.uz - dz * m.ux) < m.hw + 1;
  });
  for (const g of LAID) {
    const { pos, idx } = geos[g];
    let n = 0;
    for (let i = 0; i < geos[g].ni; i += 3) {
      const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
      if ([a, b, c].some((v) => sticksOut(pos[v], pos[v + 1], pos[v + 2]))) continue;      // (kerbs of the terrace, through its parapet)
      const lo = Math.min(pos[a + 1], pos[b + 1], pos[c + 1]);
      const [ux, uy, uz, vx, vy, vz] = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]).concat([0, 1, 2].map((k) => pos[c + k] - pos[a + k])), ny = Math.abs(uz * vx - ux * vz);
      if (Math.max(pos[a + 1], pos[b + 1], pos[c + 1]) - lo > CLIMB && ny < FLAT * Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx) && at((pos[a] + pos[b] + pos[c]) / 3, lo, (pos[a + 2] + pos[b + 2] + pos[c + 2]) / 3)) continue;
      idx[n++] = idx[i]; idx[n++] = idx[i + 1]; idx[n++] = idx[i + 2];
    }
    geos[g].ni = n;
  }
}

/**
 * Build everything. `yieldFn` (optional, async) is awaited periodically to keep frames < 50 ms.
 * `skipSteps` (optional Set of way ids): steps drawn by another layer (heroes.json escaliers.roadWays).
 * Returns { geos: {group: Geo}, stats }.
 */
export async function buildRoads({ roads, render, bridges, areaData, hf: ground, yieldFn = null, budgetMs = 12, skipSteps = null, markings = null, roofways = null, share = null }) {
  const pits = ground.pits ?? null, own = new Set(pits ? pits.flights.flatMap((f) => [f.id, ...(f.with ?? [])]) : []);   // (w19: src/world/stairs)
  const hf = mouthField(pits ? pits.sunk() : ground, render?.mouths, render?.lips);
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let t0 = now();
  const tick = async () => { if (yieldFn && now() - t0 > budgetMs) { await yieldFn(); t0 = now(); } };
  const geos = {};
  for (const g of GROUPS) geos[g] = new Geo(COLOR_GROUPS.has(g));
  const hints = { trim: render?.trim || {}, inSquare: new Set(render?.inSquare || []), inSlabs: new Set(render?.inSlabs || []), inArea: new Set(render?.inArea || []), lift: new Set(render?.lift || []), carried: render?.carried || [], flush: render?.flush || [] };
  const stats = { ways: 0, ribbons: 0, steps: 0, centre: 0, discs: 0, structures: 0 };

  // junction bookkeeping
  const nodeInfo = new Map(); // node -> {count, end, mats: {mat: {r, level}}, x, z, y}
  // (dx, dz: unit direction in which the way leaves its end node)
  /** what a walk is made of (0: not one, or its material says it all) */
  const walk = (w, st) => (st.mat === 'gravel' ? made.gravel(w) : st.foot || (st.mat === 'sidewalk' && !MOTOR.has(w.kind)) ? made.foot(w) : 0);
  const touch = (node, x, z, mat, r, level, isEnd, y, dx = 0, dz = 0, joined = false, tag = 0) => {
    let e = nodeInfo.get(node);
    if (!e) { e = { count: 0, end: false, mats: {}, x, z, y: null }; nodeInfo.set(node, e); }
    e.count += isEnd ? 1 : 2;
    e.end = e.end || isEnd;
    if (y !== null && y !== undefined) e.y = e.y === null ? y : Math.max(e.y, y);
    const m = e.mats[mat] || (e.mats[mat] = { r: 0, level: 0, n: 0, dx: 0, dz: 0, joined: 0 });
    m.n += isEnd ? 1 : 2;
    if (isEnd) { m.dx += dx; m.dz += dz; } else m.dx = 9;
    if (r > m.r) m.tag = tag;       // (the widest one's surface)
    m.r = Math.max(m.r, r); m.level = Math.max(m.level, level); if (joined) m.joined++;
  };

  const bounds = { x0: hf.x0, z0: hf.z0, x1: hf.x0 + (hf.cols - 1) * hf.res, z1: hf.z0 + (hf.rows - 1) * hf.res };
  const corners = (render?.corners || []).map((c, nth) => Object.assign(new Corner(c), { nth })).filter((c) => c.open);
  const joins = joints(roads.ways.filter((w) => MOTOR.has(w.kind) && wayStyle(w, hints)?.type === 'ribbon'));
  const curbPlan = await planCurbs(roads, hints, areaData, tick, { corners, joins });
  const stone = stoneThrough(roads, hints);
  const kerbHere = clearOfKerbs(render, markings);
  stats.kerbs = tidyKerbs(curbPlan, corners, kerbHere);
  const pavedThere = pavedAlready(roads, curbPlan, corners);
  const drops = loweredKerbs(roads, hints, markings, curbPlan.carry);
  const made = pavements(render?.pavements);
  const onRoad = onStreet(roads, hints, corners), footFit = fitFootways(roads, hints, hf);
  stats.footFit = footFit.size;
  await tick();
  await tick();
  const curbs = [];       // ctx.roads.curbs: { way, side, pts: [x, z, ...] } (road-side kerb line)
  const decals = [];      // x, y, z, heading, type (0 drain grate, 1 manhole), nx, nz
  const inside = (x, z) => x > bounds.x0 + 1 && x < bounds.x1 - 1 && z > bounds.z0 + 1 && z < bounds.z1 - 1;
  const domes = (render?.domes || []).map(domeOf);
  const decal = (x, z, heading, type, level) => {
    if (!inside(x, z) || domes.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 0.4)) return;
    const nrm = { x: 0, y: 1, z: 0 };
    hf.getNormal(x, z, nrm);
    decals.push(x, hf.getHeight(x, z) + OFF + level * LV + 0.004, z, heading, type, nrm.x, nrm.z);
  };
  const markedCentre = new Set(markings?.centre || []);   // lane lines laid out by pipeline/roads/markings.py
  const paintJobs = [];   // paint is laid after all ground surfaces (see SurfaceGrid below)
  // no other paint on a zebra or a stencil (QA w12 stfrancois-13 lane line + zigzag through a zebra)
  const mask = new PaintMask();
  let before = null;
  for (const z of markings?.zebras || []) {
    mask.addZebra(z.slice(0, 4), z[4]);
    // nor on the refuge between two parts of one crossing
    if (before && before[6] === z[6] && Math.hypot(z[0] - before[2], z[1] - before[3]) < 5) mask.addZebra([before[2], before[3], z[0], z[1]], Math.min(z[4], before[4]));
    before = z;
  }
  const kerbs = offStreets(roads, hints, bridges?.structures || [], hf), onBridge = onDeckStreet(roads);
  const notches = new Map((bridges?.structures || []).filter((s) => s.notch).flatMap((s) => s.ways.map((id) => [id, s.notch])));
  // two at work (street-worker.js): the helper lays the ways from `cut` on, the squares, stairs and bridges, the other the rest
  const helper = !!share?.give, cut = share ? splitAt(roads.ways) : Infinity, take = () => Object.fromEntries(GROUPS.map((g) => [g, geos[g].take()]));
  const add = (part) => { for (const g of GROUPS) geos[g].add(part[g]); };
  for (let at = helper ? cut : 0; at < roads.ways.length; at++) {
    const w = roads.ways[at], mine = helper || at < cut;    // not mine: only what the junctions and the paint need to know of it
    const st = wayStyle(w, hints);
    if (!st) continue;
    // surfaces a hero model draws itself (Palais de Rumine perron: QA w11 oldtown-12 z-fighting treads)
    if (HERO_SURFACES.has(w.id)) { stats.heroSurfaces = (stats.heroSurfaces || 0) + 1; continue; }
    if (ARCH.has(w.id)) continue;             // (w19) drawn whole by archGround() below
    if (own.has(w.id)) { stats.stairWays = (stats.stairWays || 0) + 1; continue; }
    const seed = waySeed(w.id);
    for (const g of GROUPS) geos[g].seed = seed;
    // stay on the heightfield
    let inside = false;
    for (let i = 0; i < w.pts.length; i += 2) {
      if (w.pts[i] > bounds.x0 && w.pts[i] < bounds.x1 && w.pts[i + 1] > bounds.z0 && w.pts[i + 1] < bounds.z1) { inside = true; break; }
    }
    if (!inside) continue;
    stats.ways++;
    let ys = (w.bridge || w.tunnel) && w.ys ? w.ys : null;
    if (footFit.has(w.id) && !footFit.get(w.id)) { stats.footDropped = (stats.footDropped || 0) + 1; continue; }
    let pts = footFit.get(w.id) || w.pts;
    const tr = hints.trim[w.id];
    if (tr && !ys && !footFit.has(w.id)) { pts = trimPolyline(pts, tr[0], tr[1]); if (!pts) continue; stats.trimmed = (stats.trimmed || 0) + 1; }
    const clipped = clipToBounds(pts, ys, bounds);
    if (!clipped) continue;
    if (clipped !== true) { pts = clipped.pts; ys = clipped.ys; }
    const sec = sectionOf(w), s0 = clipped === true ? 0 : clipped.s0, ends = clipped === true && pts === w.pts ? joins.get(w.id) : null;
    const under = ys && underStreet(w);                     // (w20) the street under the arch of the Avenue William-Fraisse, from wall to wall
    if (under && mine) for (const p of under.sides) {
      geos.sidewalk.tag = ASPHALT;
      ribbon(geos.sidewalk, hf, p.pts, p.width, 1, p.ys, { tunnel: true, plain: true });
      geos.sidewalk.tag = 0;
      curbRun(geos.curb, hf, p, 5, true);
    }
    const off = ys && kerbs.ways.get(w.id);
    if (off) {
      const pl = polyline(pts, ys);
      if (pl.L - off[0] - off[1] < 0.3) continue;
      ({ pts, ys } = deckPiece(pl, off[0], pl.L - off[1], 0, 0));
    }
    if (st.type === 'steps') {
      // stair ways the heroes layer models itself (covered Escaliers du Marché): no second stair mesh
      if (!mine) continue;
      if (skipSteps?.has(w.id)) { stats.heroSteps = (stats.heroSteps || 0) + 1; continue; }
      stairs(geos.steps, hf, pts, ys, w.width, w.stepCount, !!w.ramp);
      stats.steps++;
    } else {
      if (mine) {   // (up to the centre lines; not indented, to keep the lines as they were)
      const plan = curbPlan.get(w.id);
      const g = geos[st.mat];
      const plain = w.name === 'Rue de Genève';   // (tram rails in it: no trenches)
      const notch = ys && notches.get(w.id);
      const [low0, low1] = (!ys && clipped === true && pts === w.pts && stone.cut.get(w.id)) || [0, 0], L = low0 || low1 ? polyline(pts).L : Infinity;       // under the stone of the street it ends in
      const lay = [{ from: 0, to: low0, level: UNDER_STONE }, { from: low0, to: L - low1, level: st.level }, ...(low1 ? [{ from: L - low1, to: L, level: UNDER_STONE }] : [])].filter((p) => p.to - p.from > 0.05);
      if (sec.measured && !notch) {
        for (const p of render?.yards?.[w.id] ? lay.flatMap((q) => offYards(q, render.yards[w.id], s0)) : lay) ribbon(g, hf, pts, w.width, p.level, ys, { plain, ends, span: carriageSpan(sec, { s0, runs: plan?.runs, lanes: laneCode(w) }), from: p.from, to: p.to });
        // (not under a piece that is carried across the mouth of a side street, below: that one lies on it, as wide)
        const over = ys ? [] : curbPlan.carry.of(w.id).map((c) => ({ side: c.side, from: c.from - 1, to: c.to + 1 }));
        const bare = (side, a, b) => over.filter((c) => c.side === side && Math.min(b, c.to) - Math.max(a, c.from) >= 0.8)
          .reduce((P, c) => P.flatMap(([p, q]) => [[p, Math.min(q, c.from)], [Math.max(p, c.to), q]].filter(([u, v]) => v - u > 0.05)), [[a, b]]);
        const up = ys && ys.map((y) => y + WALK_UP);        // (w20: on a bridge as high as its kerb, see deckWalks)
        for (const side of [1, -1]) for (const [a, b] of (plan?.strips?.[side] || []).flatMap(([p, q]) => bare(side, p, q))) {
          ribbon(geos.sidewalk, hf, pts, 0, 3.4, up, { ends, span: stripSpan(sec, side, s0, made.side(w, side)), from: a - s0, to: b - s0 });
          if (ys) walkEnds(geos.curb, polyline(pts, up), sec, side, a - s0, b - s0, s0);
          stats.strips = (stats.strips || 0) + 1;
        }
        // across the mouth of a side street: over its asphalt, with a flush stone at the back
        for (const c of ys ? [] : curbPlan.carry.of(w.id)) for (const [a, b] of plan?.strips?.[c.side] || []) {
          const from = Math.max(a, c.from - 1), to = Math.min(b, c.to + 1), edge = edgeOf(polyline(w.pts), ends), samples = [];
          if (to - from < 0.8) continue;
          ribbon(geos.sidewalk, hf, pts, 0, 4.6, null, { ends, span: stripSpan(sec, c.side, s0, made.side(w, c.side)), from: from - s0, to: to - s0 });
          for (let k = 0, n = Math.max(1, Math.ceil(c.to - c.from)); k <= n; k++) {
            const t = c.from + ((c.to - c.from) * k) / n, e = edge(t), d = sec.kerb(t, c.side) + sec.pavement(t, c.side), ox = e.mx * c.side, oz = e.mz * c.side;
            samples.push({ x: e.x + ox * d, z: e.z + oz * d, tx: e.tx, tz: e.tz, ox: -ox, oz: -oz, y: 0, t });
          }
          curbRun(geos.curb, hf, { samples }, 5, false, () => CURB_LOW);
          stats.carried = (stats.carried || 0) + 1;
        }
      } else {
        // a mapped sidewalk is drawn only where no surveyed pavement lies already, and no path on a carriageway, in a square or across a yard of one
        // surface (that is the surface; pipeline/roads/yard_paths.py)
        const strip = st.mat === 'sidewalk' || st.foot, squares = [...(render?.inPart?.[w.id] || []), ...(render?.yards?.[w.id] || [])];
        const along = pts === w.pts || !squares.length ? null : alongWay(w.pts, pts);      // (a path that ends at the kerb begins metres further on than its way)
        const parts = !ys && (FOOT_FIT.has(w.kind) || squares.length) ? footParts(pts, w.width / 2, (x, z, s) => { if (strip && pavedThere(x, z)) return true; const at = along ? along(x, z, s) : s; return squares.some(([a, b]) => at >= a && at <= b); }, onRoad) : null;
        if (parts) stats.footCut = (stats.footCut || 0) + 1;
        const bare = ys && !notch && !under && FOOT_FIT.has(w.kind) ? offStreet(polyline(pts, ys), onBridge) : null;      // (mapped a second time on the street of that bridge)
        if (bare) stats.deckWalks = (stats.deckWalks || 0) + 1;
        g.hw = w.width / 2; g.tag = walk(w, st) || (plan ? 3 : 0);      // setts along the kerbs
        if (st.mat === 'wood') g.seed = Math.atan2(pts[pts.length - 1] - pts[1], pts[pts.length - 2] - pts[0]);     // boards lie across (index.js)
        for (const p of notch ? roundNotch(pts, ys, w.width, notch) : parts ? parts.map((q) => ({ pts: q, ys, width: w.width })) : under ? [{ pts: under.middle, ys: under.ys, width: under.width }] : bare ? bare.map((q) => ({ ...q, width: w.width })) : [{ pts, ys, width: w.width, ends }]) ribbon(g, hf, p.pts, p.width, st.level, p.ys, { tunnel: w.tunnel, plain: plain || !MOTOR.has(w.kind), ends: p.ends });   // (a walk has no trenches: report 86)
        g.hw = 0; g.tag = 0;
      }
      stats.ribbons++;
      if (plan) {
        for (const run of plan.runs) {
          const height = runHeight(run, drops), line = curbRun(geos.curb, hf, ys ? run : withDrops(run, height), 5, !!ys, ys ? null : height);
          if (line.length) curbs.push({ way: w.id, side: run.side, pts: line });      // (none: it stood in a wall all along)
          stats.curbs = (stats.curbs || 0) + 1;
          if (ys) continue;
          // drain grates in the gutter, every ~20 m
          let next = 6 + hash01(w.id + run.side) * 14;
          for (const s of run.samples) {
            if (s.t < next) continue;
            next = s.t + 16 + hash01(Math.round(s.t) * 31 + w.id) * 12;
            decal(s.x - s.ox * 0.28, s.z - s.oz * 0.28, Math.atan2(s.tx, -s.tz), 0, st.level);
          }
        }
      }
      if (st.mat === 'asphalt' && !ys && MOTOR.has(w.kind) && w.width >= 4) {
        // manholes on the carriageway, every 30-70 m, in a wheel-free spot of a lane
        const pl = polyline(pts);
        const q = {};
        const two = !w.oneway && w.width >= 6, lanes = w.lc?.flat();
        for (let t = 10 + hash01(w.id * 7) * 30, i = 0; t < pl.L - 5; t += 30 + hash01(w.id + i * 13) * 40, i++) {
          pl.at(t, q);
          const lat = (lanes?.length ? lanes[Math.floor(hash01(w.id + i) * lanes.length)] / 100 : two ? (hash01(w.id + i) < 0.5 ? 1 : -1) * w.width / 4 : 0) + (hash01(w.id * 3 + i) - 0.5) * 0.8;
          decal(q.x - q.tz * lat, q.z + q.tx * lat, Math.atan2(q.tx, -q.tz), 1, st.level);
        }
      }
      }
      if (st.centre && !sec.measured && !markedCentre.has(w.id)) {
        const cp = under?.line ?? pts, cy = under?.ys ?? ys;
        paintJobs.push((pf) => dashes(geos.markings, pf, cp, cy, { dash: 2, gap: 4, width: 0.15, start: 4, end: 4, level: 6, color: COLORS.white }));
        stats.centre++;
      }
      const nn = w.nodes.length;
      for (let k = 0, s = 0; k < nn; k++) {
        const x = w.pts[2 * k], z = w.pts[2 * k + 1];
        if (k) s += Math.hypot(x - w.pts[2 * k - 2], z - w.pts[2 * k - 1]);
        if ((st.mat === 'sidewalk' || st.foot) && !ys && pavedThere(x, z) || render?.yards?.[w.id]?.some(([a, b]) => s > a - 0.3 && s < b + 0.3)) continue;
        if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) continue;
        const isEnd = k === 0 || k === nn - 1, k2 = k ? k - 1 : 1;
        const ex = isEnd ? w.pts[2 * k2] - x : 0, ez = isEnd ? w.pts[2 * k2 + 1] - z : 0, el = Math.hypot(ex, ez) || 1;
        touch(w.nodes[k], x, z, st.mat, sec.measured ? Math.min(sec.kerb(s, 1), sec.kerb(s, -1)) : w.width / 2, st.level, isEnd, ys ? ys[k] : null, ex / el, ez / el, isEnd && sec.measured && !!ends?.[k ? 1 : 0], walk(w, st));
      }
      // through-tunnel mouths: the disc lies on the tunnel and approach ribbons, never on the hill above
      if (w.tunnel && ys) for (const k of [0, nn - 1]) { const e = nodeInfo.get(w.nodes[k]); if (e) e.grade = true; }
    }
    await tick();
  }
  // ramps from an outline bridge's end down / up to the street (pipeline: abutment cliff in the DTM at the
  // deck end, QA w12 flon-02): asphalt on the ramp profile over the street ribbon
  for (const d of (share && !helper ? [] : bridges?.decks) || []) {
    if (!d.approach || !String(d.id).startsWith('approach/outline/')) continue;
    const pts = [], ys = [];
    for (const q of d.pts) { pts.push(q[0], q[1]); ys.push(q[2] - DECK_UP + 0.012); }
    geos.asphalt.seed = 0;
    ribbon(geos.asphalt, hf, pts, d.width, 4.5, ys);
    stats.ramps = (stats.ramps || 0) + 1;
  }
  if (helper) share.give({ geos: take(), curbs, decals, stats });
  else if (share) {
    const o = await share.ways;
    add(o.geos); curbs.push(...o.curbs); for (const v of o.decals) decals.push(v);
    for (const k of ['steps', 'heroSteps', 'ribbons', 'strips', 'carried', 'footCut', 'deckWalks', 'curbs', 'ramps']) if (o.stats[k]) stats[k] = (stats[k] || 0) + o.stats[k];
    t0 = now();
  }
  if (!helper) {
  if (roads.ways.some((w) => w.id === AVENUE)) curbs.push(...archGround(geos, hf, (f) => paintJobs.push(f)));
  // junction discs, on the ribbons drawn so far
  const ribGrid = new SurfaceGrid(geos, ['asphalt', 'sidewalk', 'pavers', 'gravel', 'wood']);
  await ribGrid.build(tick);
  const rq = { y: -Infinity, group: null };
  const ribTop = (px, pz, h) => ribGrid.top(px, pz, rq, h + 0.5).y;
  for (const [node, e] of nodeInfo) {
    if (stone.nodes.has(node)) for (const k of Object.keys(e.mats)) if (k !== 'pavers') delete e.mats[k];         // the stone runs on
    if (!Object.keys(e.mats).length || !(e.count >= 3 || (e.end && e.count >= 2))) continue;
    // a street that ends at the headwall of a closed tunnel: its disc lies level in the mouth too (w15, Riponne car park)
    const mouth = e.grade ? null : (render?.mouths || []).find((q) => Math.hypot(q[0] - e.x, q[1] - e.z) < 1);
    if (mouth) { e.grade = true; e.y = mouth[6]; }
    // one disc, of the widest way's surface (a carriageway of asphalt wins): a paved side street's or footpath's
    // disc on top showed as a patch in the lanes (QA w10 oldtown-04, stfrancois-05; w13 slopes-24, stfrancois-24).
    // Only where ways of that surface really branch or turn: elsewhere it cut wheel tracks and gutter for nothing
    let mat = null, m = null;
    for (const [k, q] of Object.entries(e.mats)) {
      if (!m || (k === 'asphalt' && q.r >= 2) || (q.r > m.r && !(mat === 'asphalt' && m.r >= 2))) { mat = k; m = q; }
    }
    if (m.r < 0.6 || m.n < 2 || (m.n === 2 && (m.dx === 9 || m.joined === 2 || Math.hypot(m.dx, m.dz) < 0.05))) continue;
    geos[mat].tag = m.tag || 0;
    const ground = hf.getHeight(e.x, e.z), rings = (render?.rings || []).filter((q) => nearRing(q, e.x, e.z, m.r));
    const y = e.y !== null && e.y > ground + 0.3 ? e.y : null;
    // a touch above the ribbons that meet here: the junction shows plain surface (no lane wear / gutter)
    if (e.grade) {
      const lv = OFF + (m.level + 0.25) * LV - 0.001;
      disc(geos[mat], hf, e.x, e.z, m.r, m.level + 0.25, null, (px, pz) => { const t = ribTop(px, pz, e.y); return t > -Infinity ? t : e.y + lv; }, false, rings);
    } else disc(geos[mat], hf, e.x, e.z, m.r, m.level + 0.25, y, ribTop, true, rings);
    geos[mat].tag = 0;
    stats.discs++;
  }
  await tick();
  // street corners rounded as surveyed, and the islands at the crossings
  for (const c of corners) {
    if (!inside(c.x, c.z)) continue;
    const run = cornerGround(geos, hf, c, { made: made.corners[c.nth] ?? ASPHALT });
    if (c.bare) continue;
    for (const r of keepRun(run, (x, z) => kerbHere(x, z) && (c.free?.(x, z) ?? true))) curbs.push({ way: 0, side: 1, pts: curbRun(geos.curb, hf, withDrops(r, drops), 5, false, drops) });
    stats.corners = (stats.corners || 0) + 1;
  }
  for (const [nth, [x, z, ux, uz, width, len, free, ring]] of (render?.islands || []).entries()) {
    if (!inside(x, z)) continue;
    if (ring) {
      curbs.push({ way: 0, side: 1, island: true, pts: islandShape(geos, hf, ring, made.islands[nth] ?? ASPHALT) });
      for (const b of slices(ring, ux, uz)) mask.add(...b, 1);
      stats.islands = (stats.islands || 0) + 1;
      continue;
    }
    curbs.push({ way: 0, side: 1, island: true, pts: islandNose(geos, hf, x, z, ux, uz, width, len, !!free, made.islands[nth] ?? ASPHALT) });
    const mid = free ? 0 : len / 2;
    mask.add(x + ux * mid, z + uz * mid, ux, uz, len / 2 + 0.2, width / 2, 1);
    stats.islands = (stats.islands || 0) + 1;
  }
  for (const ring of render?.rings || []) if (inside(ring[0], ring[1])) curbs.push({ way: 0, side: 1, island: true, pts: ringKerb(geos, hf, ring) });
  await tick();
  }
  // paved areas (squares); what follows has no way's seed: the two workers draw it after different ones
  for (const g of GROUPS) geos[g].seed = 0;
  if (share && !helper) add((await share.rest).areas);
  else if (areaData) {
    if (areaData.pavers) areas(geos.pavers, hf, areaData.pavers, 1);
    if (areaData.asphalt) areas(geos.asphalt, hf, areaData.asphalt, 2.5);
    if (areaData.slabs) areas(geos.slabs, hf, areaData.slabs, 2.6);   // over footpath ribbons, under carriageways
    if (areaData.gravel) areas(geos.gravel, hf, areaData.gravel, 0.5);
  }
  const squares = helper ? take() : null;
  await tick();
  if (!helper) {
  // paint last, on the surfaces actually drawn (surface.js): crossings, bus stops, centre lines, and the
  // Swiss markings (lanes, bus / cycle lanes, parking, stop and give-way lines, arrows, zone 30)
  for (const q of domes) if (inside(q.x, q.z)) cutOut(geos.asphalt, round(q, q.r - HOLE));
  const grid = new SurfaceGrid(geos, ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel', 'wood']);
  await grid.build(tick);
  // the domes of the small roundabouts, on the asphalt; no paint runs over them
  const dq = { y: -Infinity, group: null };
  for (const q of domes) {
    if (!inside(q.x, q.z)) continue;
    const before = geos.sidewalk.triangles;
    const ring = domeShape(geos.sidewalk, hf, (x, z) => grid.top(x, z, dq, hf.getHeight(x, z) + 0.5).y, q);
    for (const b of slices(ring, 1, 0)) mask.add(...b, 1);
    stats.domes = (stats.domes || 0) + 1; stats.domeTriangles = (stats.domeTriangles || 0) + geos.sidewalk.triangles - before;
  }
  const pf = paintField(hf, grid, OFF + 6 * LV + PAINT_UP, curbs);
  const glyphOk = maskGlyphs(mask, markings);
  for (let i = 0; i < paintJobs.length; i++) {
    paintJobs[i](pf);
    if ((i & 63) === 63) await tick();
  }
  // paint of a street on a bridge lies on its deck (markings.py names the bridge)
  const decked = new Map(roads.ways.filter((w) => w.bridge && w.ys && MOTOR.has(w.kind)).map((w) => [w.id, w])), decks = new Map();
  const on = (id) => {
    if (!decked.has(id)) return pf;
    if (!decks.has(id)) {
      const ways = [decked.get(id)];
      for (const w of ways) for (const o of decked.values()) if (!ways.includes(o) && [o.nodes[0], o.nodes[o.nodes.length - 1]].some((n) => n === w.nodes[0] || n === w.nodes[w.nodes.length - 1])) ways.push(o);
      const field = pf.over(deckField(ways, hf));
      for (const w of ways) decks.set(w.id, field);
    }
    return decks.get(id);
  };
  const ms = await buildMarkings(geos.markings, pf, markings, inside, tick, mask, glyphOk, on);
  stats.markMasked = ms.masked;
  stats.markLines = ms.lines; stats.zebras = ms.zebras; stats.strips = ms.strips; stats.markGlyphs = ms.glyphs;
  await tick();
  }
  if (share && !helper) {
    const o = await share.rest;
    add(o.bodies); stats.stairs = o.stairs; stats.structures = o.structures;
  } else {
  // walkways over roofs (public/data/buildings/roofways.json: the edge of the Mon-Repos car park): paved like any path
  for (const d of roofways?.decks || []) {
    const w = roads.ways.find((q) => q.id === d.way);
    geos.sidewalk.tag = w ? made.foot(w) : ASPHALT;
    ribbon(geos.sidewalk, hf, d.pts.flatMap((p) => [p[0], p[2]]), d.width, 1, d.pts.map((p) => p[1]), { plain: true });
  }
  geos.sidewalk.tag = 0;
  // bridges
  // footbridges whose ways are all surface=metal (the Chauderon lift walkways, QA w11 flon-14) are steel
  // gangways: dark painted steel slab and posts, not a pale concrete deck
  stats.stairs = await buildStairs(geos, ground, tick);
  const metalWays = new Set();
  for (const w of roads.ways) if (w.surface === 'metal') metalWays.add(w.id);
  for (const whole of bridges?.structures || []) {
    if (MODELLED(whole.id)) continue;      // the Passerelle Lucy-Dutoit: src/world/europe
    const s = kerbs.decks.get(whole) || whole, runs = railRuns(s, stationChain(s.stations).L);
    if (!buildNamedBridge(geos, hf, s, runs)) {
      const steel = s.style === 'foot' && s.ways?.length && s.ways.every((id) => metalWays.has(id));
      bridgeStructure(geos.structure, hf, steel ? { ...s, steel: true, thick: Math.min(s.thick, 0.3) } : s);
    }
    stats.structures++;
    await tick();
  }
  if (bridges?.structures?.length) drawArched(geos);      // the fronts of the Tunnel de la Barre
  }
  if (helper) return { areas: squares, bodies: take(), stairs: stats.stairs, structures: stats.structures };
  noSheets(geos, hf.mouths ?? []);
  for (const g of GROUPS) geos[g].seed = 0;
  stats.decals = decals.length / 7;
  stats.triangles = {};
  let tot = 0;
  for (const g of GROUPS) { stats.triangles[g] = geos[g].triangles; tot += geos[g].triangles; }
  stats.triangles.total = tot;
  return { geos, stats, curbs, decals: new Float32Array(decals) };
}

/** Clip a polyline to the heightfield rectangle. true = fully inside, null = outside,
 *  else { pts, ys, s0 } of the inside part (first inside run, which is all the pipeline keeps) and where it begins, m along. */
export function clipToBounds(pts, ys, b) {
  const n = pts.length / 2;
  const ins = (x, z) => x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1;
  let all = true;
  for (let i = 0; i < n; i++) if (!ins(pts[2 * i], pts[2 * i + 1])) { all = false; break; }
  if (all) return true;
  const outP = [], outY = [];
  const push = (x, z, y) => { outP.push(x, z); outY.push(y); };
  let s0 = 0, cum = 0;
  for (let i = 0; i < n - 1; i++) {
    const x0 = pts[2 * i], z0 = pts[2 * i + 1], x1 = pts[2 * i + 2], z1 = pts[2 * i + 3];
    const y0 = ys ? ys[i] : 0, y1 = ys ? ys[i + 1] : 0;
    // Liang–Barsky
    let t0 = 0, t1 = 1;
    const dx = x1 - x0, dz = z1 - z0;
    let ok = true;
    for (const [p, q] of [[-dx, x0 - b.x0], [dx, b.x1 - x0], [-dz, z0 - b.z0], [dz, b.z1 - z0]]) {
      if (p === 0) { if (q < 0) { ok = false; break; } continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) { ok = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { ok = false; break; } if (r < t1) t1 = r; }
    }
    const l = Math.hypot(dx, dz);
    cum += l;
    if (!ok) { if (outP.length) break; continue; }
    const ax = x0 + dx * t0, az = z0 + dz * t0, bx = x0 + dx * t1, bz = z0 + dz * t1;
    if (!outP.length) { push(ax, az, y0 + (y1 - y0) * t0); s0 = cum - l * (1 - t0); }
    push(bx, bz, y0 + (y1 - y0) * t1);
    if (t1 < 1) break;
  }
  return outP.length >= 4 ? { pts: outP, ys: ys ? outY : null, s0 } : null;
}
