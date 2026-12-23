// Gare de Lausanne passenger building (Taillens & Dubois with Monod & Laverrière, 1911–1916), built in the
// station frame from gare.json (LOD2 measurements). Node-safe.
//   - wings: rusticated ground floor (shopfronts / doors), mezzanine, main floor, cornice, mansard with oculus dormers
//     and roof lights
//   - main hall (salle des pas perdus): three arches, window wall of 10 leaded lights, clock, relief panels, deep
//     bracketed cornice, hipped roof with a glazed lantern
//   - east and west pavilions: two-tier leaded windows over an arched entrance, hipped roofs with lanterns
//   - round corner bays, the west annex (LOD2 walls + roof), the iron-and-glass marquee on Place de la Gare
// lod: 'near' (everything) | 'far' (flat facades: windows as panes on the wall, no dormers / brackets / lamps).
import { rgb, hash, jitter } from './geom.js';
import { faceNorth, faceSouth, faceWest, faceEast, makeFace, wall, rect, fbox, polyDir, hipRoof, corniceProfile, bandProfile, paneUV, archPts } from './facade.js';

export const COL = {
  stone: rgb('#b8a788'), stoneDark: rgb('#a59578'), stoneLight: rgb('#c2b396'), reveal: rgb('#9e8e71'),
  granite: rgb('#8b8882'), soffit: rgb('#bcae94'), bracket: rgb('#8a7c63'),
  roof: rgb('#5a4438'), roofDark: rgb('#4a3a32'), zinc: rgb('#7d8283'), copper: rgb('#6f8a7a'),
  iron: rgb('#52615a'), ironDark: rgb('#38433d'), bronze: rgb('#6a5a40'),
  interior: rgb('#3a332c'), door: rgb('#3b2a1e'), lampShade: rgb('#e8e6df'), white: [1, 1, 1],
};
const CO = { wall: COL.stone, reveal: COL.reveal, sill: COL.stoneLight, frame: COL.stoneLight };
const CR = { wall: COL.stone, reveal: COL.reveal, sill: COL.stoneLight, frame: COL.stoneLight }; // rusticated
export const BAY_R = 2.6;
export const MARQUEE = { depth: 6.15, under: 4.45, top: 5.45 }; // wings: metres from the wall / above the pavement

/**
 * Build tasks (run in order; the caller may spread them over frames). env: { ground(u, v) → terrain y, south(u) →
 * platform 1 top }. The last task stores { ceilings, G } in out.
 */
export function stationTasks(B, D, env, lod = 'near', out = {}) {
  const st = D.station, W = st.wing, near = lod === 'near';
  const ctx = { B, D, env, near, st };
  // street level along the north (Place de la Gare) and the south (platform 1)
  ctx.GN = (u0, u1) => { let g = Infinity; for (let u = u0; u <= u1 + 1e-6; u += Math.max(1, (u1 - u0) / 8)) g = Math.min(g, env.ground(u, W.vN - 3)); return g; };
  ctx.GS = (u0, u1) => { let g = Infinity; for (let u = u0; u <= u1 + 1e-6; u += Math.max(1, (u1 - u0) / 8)) g = Math.min(g, env.south(u)); return g; };
  const G = ctx.GN(W.u0, W.u1);
  ctx.G = G;
  ctx.GSo = ctx.GS(W.u0, W.u1);
  out.G = G;
  const north = [[W.u0, st.westPav.u0], [st.westPav.u1, st.hall.u0], [st.hall.u1, st.eastPav.u0], [st.eastPav.u1, W.u1]];
  const ext = 3.6;
  const T = [];
  // wing facades (north, south), ends
  north.forEach(([a, b], i) => T.push(() => wingFacade(ctx, faceNorth(W.vN), a, b, G, 100 + i, { marquee: true })));
  north.forEach(([a, b], i) => T.push(() => wingFacade(ctx, faceSouth(W.vS), a, b, ctx.GSo, 200 + i, {})));
  T.push(() => { wingFacade(ctx, faceWest(W.u0), W.vN, W.vS, G, 300, { end: true }); wingFacade(ctx, faceEast(W.u1), W.vN, W.vS, G, 301, { end: true }); });
  // wing roofs: run into the pavilions (cross roofs), abut the main hall
  T.push(() => wingRoof(ctx, W.u0, st.westPav.u0 + ext, { e: true }, 0));
  T.push(() => wingRoof(ctx, st.westPav.u1 - ext, st.hall.u0, { w: true, e: true }, 1));
  T.push(() => wingRoof(ctx, st.hall.u1, st.eastPav.u0 + ext, { w: true, e: true }, 2));
  T.push(() => wingRoof(ctx, st.eastPav.u1 - ext, W.u1, { w: true }, 3));
  T.push(() => mainHall(ctx));
  T.push(() => pavilion(ctx, st.eastPav, 'east'));
  T.push(() => pavilion(ctx, st.westPav, 'west'));
  // round bays in the corners of the projecting blocks (north side)
  T.push(() => {
    bay(ctx, st.hall.u0 - BAY_R + 0.6, W.vN - BAY_R + 0.6, Math.PI * 0.5, Math.PI * 2.0);
    bay(ctx, st.hall.u1 + BAY_R - 0.6, W.vN - BAY_R + 0.6, Math.PI * -1.0, Math.PI * 0.5);
    bay(ctx, st.eastPav.u1 + BAY_R - 0.6, W.vN - BAY_R + 0.6, Math.PI * -1.0, Math.PI * 0.5);
  });
  T.push(() => annex(ctx));
  T.push(() => { out.ceilings = marquee(ctx); out.hallSigns = ctx.hallSigns; });
  return T;
}
/** Everything at once → { ceilings, G, hallSigns }. */
export function buildStation(B, D, env, lod = 'near') {
  const out = {};
  for (const t of stationTasks(B, D, env, lod, out)) t();
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------
// wings

/** Vertical layout of a wing (metres above street level G) — from the photos (Facade-gare-lausanne, Gare de Lausanne 2026). */
const WL = { plinth: 0.75, gf: 5.6, mezz0: 6.25, mezz1: 7.45, band1: 8.0, win0: 8.65, win1: 11.15, frieze: 12.2 };

function wingFacade(ctx, F, s0, s1, G, seed, { marquee = false, end = false }) {
  const { B, near, st } = ctx;
  const E = st.wing.eave;
  const n = Math.max(1, Math.round((s1 - s0) / 3.45)), m = (s1 - s0) / n;
  const base = G - 1.2;
  const ops = [], gOps = [];
  for (let k = 0; k < n; k++) {
    const c = s0 + (k + 0.5) * m;
    if (!end) {
      // ground floor: shopfronts, every 4th bay a pair of doors (north) / double doors to platform 1 (south)
      const door = (k + seed) % 4 === 1;
      const w = Math.min(m - 1.1, door ? 2.2 : 2.6);
      gOps.push({ s0: c - w / 2, s1: c + w / 2, y0: G + 0.02, y1: G + (door ? 3.4 : 4.1), depth: 0.35, pane: door ? 'door' : 'shop', noBottom: true });
    } else if (k % 2 === 0) gOps.push({ s0: c - 0.65, s1: c + 0.65, y0: G + 1.4, y1: G + 3.6, depth: 0.3, pane: 'sash', sill: true });
    ops.push({ s0: c - 0.55, s1: c + 0.55, y0: G + WL.mezz0, y1: G + WL.mezz1, depth: 0.22, pane: 'sash', sill: true });
    ops.push({ s0: c - 0.64, s1: c + 0.64, y0: G + WL.win0, y1: G + WL.win1, depth: 0.25, pane: 'sash', sill: true, frame: 0.17 });
  }
  if (near) {
    wall(B, F, s0, s1, base, G + WL.plinth, gOps.map((o) => ({ ...o, cut: true })), { ...CR, wall: COL.granite }, { jt: 3, skipDetails: true });
    wall(B, F, s0, s1, G + WL.plinth, G + WL.gf, gOps, CR, { jt: 2 });
    wall(B, F, s0, s1, G + WL.gf, G + WL.frieze, ops, CO, { jt: 1 });
    wall(B, F, s0, s1, G + WL.frieze, E - 1.0, [], CO, { jt: 0 });
    // bands, pilaster strips, cornice
    B.use('stone'); B.jt = 0;
    fbox(B, F, s0, s1, G + WL.gf - 0.05, G + WL.gf + 0.3, 0, 0.14, COL.stoneLight, 'fdu');
    fbox(B, F, s0, s1, G + WL.band1, G + WL.band1 + 0.22, 0, 0.1, COL.stoneLight, 'fdu');
    fbox(B, F, s0, s1, base, G + WL.plinth, 0, 0.05, COL.granite, 'fu');
    for (let k = 0; k <= n; k += 2) {
      const c = s0 + k * m;
      fbox(B, F, c - 0.28, c + 0.28, G + WL.gf + 0.3, G + WL.frieze, 0, 0.08, COL.stone, 'f');
    }
    cornice(ctx, F, s0, s1, E - 1.0, 0.95, 1.0, seed);
  } else {
    flatWall(ctx, F, s0, s1, base, E - 1.0, [...gOps, ...ops]);
    B.use('stone'); B.jt = 0;
    fbox(B, F, s0, s1, E - 1.0, E, 0, 0.9, COL.stoneLight, 'fdu');
  }
  void marquee;
}

/** Far LOD wall: one quad + panes 3 cm proud. */
function flatWall(ctx, F, s0, s1, y0, y1, ops) {
  const { B } = ctx;
  B.use('stone'); B.jt = 1;
  rect(B, F, s0, s1, y0, y1, 0, COL.stone);
  B.use('glass');
  for (const o of ops) {
    if (o.through) continue;
    B.uvFn = paneUV(F, o.s0, o.s1, o.y0, o.y1, o.pane ?? 'sash');
    rect(B, F, o.s0, o.s1, o.y0, o.y1, 0.03, COL.white);
  }
  B.uvFn = null;
}

/** Straight cornice with modillions (near). */
function cornice(ctx, F, s0, s1, y, proj, h, seed, { brackets = true, ret = [0, 0] } = {}) {
  const { B } = ctx;
  B.use('stone'); B.jt = 0;
  const T = F.t, N = F.n;
  const P = (s, d) => [F.ox + T[0] * s + N[0] * d, F.oz + T[1] * s + N[1] * d];
  // sweep along the face, with short returns at the ends (ret = return length at s0 / s1)
  const path = [];
  if (ret[0]) path.push(P(s0, -ret[0]));
  path.push(P(s0 - 0.001, 0)); path.push(P(s1 + 0.001, 0));
  if (ret[1]) path.push(P(s1, -ret[1]));
  // side: offsets go to (−dz, dx) of the travel direction; we want them along +n
  const d = [T[0], T[1]], left = [-d[1], d[0]];
  const side = left[0] * N[0] + left[1] * N[1] > 0 ? 1 : -1;
  B.sweep(path, y, corniceProfile(proj, h), COL.stoneLight, { side });
  if (brackets && ctx.near) {
    const nb = Math.max(1, Math.round((s1 - s0) / 1.15));
    for (let k = 0; k < nb; k++) {
      const c = s0 + (k + 0.5) * (s1 - s0) / nb;
      fbox(B, F, c - 0.11, c + 0.11, y + h * 0.3, y + h * 0.5, proj * 0.2, proj * 0.8, COL.bracket, 'flrd');
    }
  }
  void seed;
}

function wingRoof(ctx, u0, u1, abut, seed) {
  const { B, st, near } = ctx;
  const W = st.wing, E = W.eave, depth = W.vS - W.vN;
  const rings = [{ inset: -0.35, y: E }, { inset: 2.5, y: E + 3.2 }, { inset: depth / 2, y: W.ridge }];
  hipRoof(B, u0, u1, W.vN, W.vS, rings, jitter(COL.roof, seed, 0.04), { abut });
  if (!near) return;
  // oculus dormers (north and south) every ~6.9 m, roof lights on the upper slopes
  const n = Math.max(1, Math.round((u1 - u0 - (abut.w ? 0 : 3) - (abut.e ? 0 : 3)) / 6.9));
  const a = u0 + (abut.w ? 0 : 3), b = u1 - (abut.e ? 0 : 3);
  for (let k = 0; k < n; k++) {
    const u = a + (k + 0.5) * (b - a) / n;
    if (u < st.westPav.u1 + 0.5 && u > st.westPav.u0 - 0.5) continue;
    if (u < st.eastPav.u1 + 0.5 && u > st.eastPav.u0 - 0.5) continue;
    dormer(ctx, u, W.vN, -1, E);
    dormer(ctx, u, W.vS, 1, E);
  }
  // roof lights (glazed panels lying on the upper slope, both sides) as in the orthophoto
  const m = Math.max(1, Math.round((b - a) / 13));
  B.use('glazing');
  for (let k = 0; k < m; k++) {
    const c = a + (k + 0.5) * (b - a) / m;
    for (const side of [-1, 1]) {
      const v0 = side < 0 ? W.vN + 3.6 : W.vS - 3.6, v1 = side < 0 ? W.vN + 8.6 : W.vS - 8.6;
      const y0 = slopeY(W, v0) + 0.12, y1 = slopeY(W, v1) + 0.12;
      polyDir(B, [[c - 2.6, y0, v0], [c + 2.6, y0, v0], [c + 2.6, y1, v1], [c - 2.6, y1, v1]], COL.white, [0, 1, side * 0.2]);
    }
  }
}
/** Height of the wing's upper roof slope at v. */
function slopeY(W, v) {
  const depth = W.vS - W.vN, E = W.eave, half = depth / 2;
  const d = Math.min(v - W.vN, W.vS - v);
  if (d <= 2.5) return E + 3.2 * ((d + 0.35) / 2.85);
  return E + 3.2 + (W.ridge - E - 3.2) * ((d - 2.5) / (half - 2.5));
}

/** Oculus dormer on the lower (steep) mansard slope. side −1: north face (v0 = vN), +1: south. */
function dormer(ctx, u, v0, side, E) {
  const { B } = ctx;
  const F = side < 0 ? makeFace(0, v0 + 1.25, 1, 0, 0, -1) : makeFace(0, v0 - 1.25, 1, 0, 0, 1);
  const y0 = E + 0.55, w = 0.75, top = E + 2.35;
  // front plate with an oval opening (fans from the plate's corners to the ellipse)
  const cy = E + 1.35, rx = 0.38, ry = 0.5, seg = 16;
  const el = [];
  for (let k = 0; k <= seg; k++) { const a = Math.PI * 2 * k / seg; el.push([u + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  B.use('roof'); B.jt = 0;
  const zc = COL.zinc;
  const corners = [[u + w, y0], [u + w, top], [u - w, top], [u - w, y0]]; // quadrants 0..3 by angle
  for (let k = 0; k < seg; k++) {
    const q = Math.floor((k + 0.5) / (seg / 4));
    const c = corners[(q + 0) % 4];
    polyDir(B, [F.P(c[0], c[1], 0), F.P(el[k][0], el[k][1], 0), F.P(el[k + 1][0], el[k + 1][1], 0)], zc, F.N);
  }
  for (let q = 0; q < 4; q++) { // fill between quadrant fans
    const c0 = corners[(q + 3) % 4], c1 = corners[q], e = el[q * seg / 4];
    polyDir(B, [F.P(c0[0], c0[1], 0), F.P(c1[0], c1[1], 0), F.P(e[0], e[1], 0)], zc, F.N);
  }
  // frame ring + pane
  B.use('stone');
  for (let k = 0; k < seg; k++) {
    const a = el[k], b = el[k + 1];
    const o = (p) => [u + (p[0] - u) * 1.28, cy + (p[1] - cy) * 1.22];
    polyDir(B, [F.P(a[0], a[1], 0.06), F.P(b[0], b[1], 0.06), F.P(o(b)[0], o(b)[1], 0.06), F.P(o(a)[0], o(a)[1], 0.06)], COL.stoneLight, F.N);
    polyDir(B, [F.P(a[0], a[1], 0.06), F.P(b[0], b[1], 0.06), F.P(b[0], b[1], -0.12), F.P(a[0], a[1], -0.12)], COL.reveal, [0, 0, 0].map((_, i) => (i === 1 ? -(a[1] - cy) : 0)));
  }
  B.use('glass');
  B.uvFn = paneUV(F, u - rx, u + rx, cy - ry, cy + ry, 'oval');
  polyDir(B, el.map((p) => F.P(p[0], p[1], -0.12)), COL.white, F.N);
  B.uvFn = null;
  // cheeks and hood (zinc), back to the slope
  B.use('roof');
  const back = -1.6;
  polyDir(B, [F.P(u - w, y0, 0), F.P(u - w, top, 0), F.P(u - w, top, back)], zc, [-1, 0, 0]);
  polyDir(B, [F.P(u + w, y0, 0), F.P(u + w, top, back), F.P(u + w, top, 0)], zc, [1, 0, 0]);
  const hs = 8;
  for (let k = 0; k < hs; k++) {
    const a0 = Math.PI * k / hs, a1 = Math.PI * (k + 1) / hs;
    const p = (a, d) => F.P(u + (w + 0.06) * Math.cos(a), top + 0.35 * Math.sin(a), d);
    polyDir(B, [p(a0, 0.12), p(a1, 0.12), p(a1, back), p(a0, back)], zc, [0, 1, 0]);
  }
  polyDir(B, Array.from({ length: hs + 1 }, (_, k) => F.P(u + (w + 0.06) * Math.cos(Math.PI * k / hs), top + 0.35 * Math.sin(Math.PI * k / hs), 0.12)), zc, F.N);
}

// ---------------------------------------------------------------------------------------------------------------------
// main hall

function mainHall(ctx) {
  const { B, st, near } = ctx;
  const H = st.hall, E = H.eave;
  const G = ctx.GN(H.u0, H.u1), GS = ctx.GS(H.u0, H.u1);
  const uc = (H.u0 + H.u1) / 2;
  for (const side of ['n', 's']) {
    const F = side === 'n' ? faceNorth(H.vN) : faceSouth(H.vS);
    const g = side === 'n' ? G : GS;
    hallFront(ctx, F, H.u0, H.u1, uc, g, E, side);
  }
  // returns of the projection (north part) and side walls above the wing roofs
  const W = st.wing;
  for (const [F, s0] of [[faceWest(H.u0), 0], [faceEast(H.u1), 0]]) {
    void s0;
    // projecting part: from the hall front back to the wing face, full height
    if (near) {
      wall(B, F, H.vN, W.vN, G - 1.2, G + WL.plinth, [], { ...CO, wall: COL.granite }, { jt: 3 });
      wall(B, F, H.vN, W.vN, G + WL.plinth, G + 7.6, [], CR, { jt: 2 });
      wall(B, F, H.vN, W.vN, G + 7.6, E - 1.4, [{ s0: (H.vN + W.vN) / 2 - 0.7, s1: (H.vN + W.vN) / 2 + 0.7, y0: G + 12.5, y1: G + 17.2, depth: 0.35, pane: 'lattice' }], CO, { jt: 1 });
    } else flatWall(ctx, F, H.vN, W.vN, G - 1.2, E - 1.4, []);
    // above the wing roof: the hall's side walls (three tall lights each side)
    const yb = W.eave - 0.5;
    const ops = [];
    const mid = (W.vN + W.vS) / 2;
    for (const k of [-1, 0, 1]) ops.push({ s0: mid + k * 3.2 - 0.85, s1: mid + k * 3.2 + 0.85, y0: W.ridge + 0.4, y1: E - 2.4, depth: 0.35, pane: 'lattice' });
    if (near) wall(B, F, W.vN, W.vS, yb, E - 1.4, ops, CO, { jt: 1 });
    else flatWall(ctx, F, W.vN, W.vS, yb, E - 1.4, ops);
  }
  // entablature + cornice all round (sweep around the rectangle), roof with bellcast eaves, glazed lantern
  B.use('stone'); B.jt = 0;
  const ring = [[H.u0, H.vN], [H.u1, H.vN], [H.u1, H.vS], [H.u0, H.vS]];
  B.sweep(ring, E - 1.4, [[0, 0], [0.1, 0], [0.1, 0.25], [0, 0.25]], COL.stoneLight, { closed: true, side: -1 });
  B.sweep(ring, E - 1.15, corniceProfile(1.55, 1.15), COL.stoneLight, { closed: true, side: -1 });
  if (near) {
    // modillions under the corona
    for (const [F, a, b] of [[faceNorth(H.vN), H.u0, H.u1], [faceSouth(H.vS), H.u0, H.u1], [faceWest(H.u0), H.vN, H.vS], [faceEast(H.u1), H.vN, H.vS]]) {
      const nb = Math.round((b - a) / 1.05);
      for (let k = 0; k < nb; k++) { const c = a + (k + 0.5) * (b - a) / nb; fbox(B, F, c - 0.13, c + 0.13, E - 0.95, E - 0.6, 0.2, 1.3, COL.bracket, 'flrd'); }
    }
  }
  const top = H.top, yl = top - 3.05;
  const rings = [{ inset: -1.62, y: E }, { inset: -1.1, y: E + 0.45 }, { inset: 5.9, y: yl }];
  hipRoof(B, H.u0, H.u1, H.vN, H.vS, rings, COL.roofDark, { top: 'none' });
  const R = hipRoof(B, H.u0 + 5.9, H.u1 - 5.9, H.vN + 5.9, H.vS - 5.9, [{ inset: 0, y: yl }, { inset: 0.25, y: yl + 0.35 }], COL.zinc, { top: 'none' });
  const r = R[R.length - 1];
  hipRoof(B, r.a, r.b, r.c, r.d, [{ inset: 0, y: yl + 0.35 }, { inset: Math.min(r.b - r.a, r.d - r.c) / 2, y: top }], COL.white, { mat: 'glazing', top: 'none' });
  void uc;
}

function hallFront(ctx, F, s0, s1, uc, G, E, side) {
  const { B, near } = ctx;
  const north = side === 'n';
  // ground storey: three arches (6.3 m, crown G + 6.85) + side windows
  const aw = 6.3, pier = 1.75;
  const arches = [-1, 0, 1].map((k) => { const c = uc + k * (aw + pier); return { s0: c - aw / 2, s1: c + aw / 2, y0: G - 0.05, y1: G + 6.85, arch: aw / 2, depth: 0.9, through: true, noBottom: true, voussoirs: 0.55, keystone: 0.9, seg: 16 }; });
  const sideWin = [s0 + 2.9, s1 - 2.9].map((c) => ({ s0: c - 1.0, s1: c + 1.0, y0: G + 1.3, y1: G + 3.8, depth: 0.35, pane: 'sash', sill: true, frame: 0.2 }));
  const yWin0 = G + 11.6, yWin1 = G + 17.6, yTop0 = G + 18.25, yTop1 = G + 20.4;
  const cw = 1.5, mul = 0.42, nCol = 10, tot = nCol * cw + (nCol - 1) * mul;
  const tall = [], upper = [];
  for (let k = 0; k < nCol; k++) {
    const a = uc - tot / 2 + k * (cw + mul);
    tall.push({ s0: a, s1: a + cw, y0: yWin0, y1: yWin1, depth: 0.42, pane: 'lattice' });
    if (!north || (k !== 4 && k !== 5)) upper.push({ s0: a, s1: a + cw, y0: yTop0, y1: yTop1, depth: 0.42, pane: 'latticeTop' });
  }
  const yM = G + 7.65; // marquee underside level (north)
  if (near) {
    wall(B, F, s0, s1, G - 1.2, G + WL.plinth, [...arches, ...sideWin].map((o) => ({ ...o, cut: true })), { ...CR, wall: COL.granite }, { jt: 3, skipDetails: true });
    wall(B, F, s0, s1, G + WL.plinth, yM, [...arches, ...sideWin], CR, { jt: 2 });
    wall(B, F, s0, s1, yM, E - 1.4, [...tall, ...upper], CO, { jt: 1 });
    // transom band between the tiers, window wall frame, pilasters, relief panels
    B.use('stone'); B.jt = 0;
    fbox(B, F, uc - tot / 2 - 0.3, uc + tot / 2 + 0.3, yWin1, yTop0, 0, 0.12, COL.stoneLight, 'fdulr');
    fbox(B, F, uc - tot / 2 - 0.45, uc + tot / 2 + 0.45, yWin0 - 0.45, yWin0, 0, 0.16, COL.stoneLight, 'fdulr');
    for (let k = 1; k < nCol; k++) { const a = uc - tot / 2 + k * (cw + mul) - mul; fbox(B, F, a + 0.04, a + mul - 0.04, yWin0, yTop1, 0, 0.1, COL.stoneLight, 'flr'); }
    for (const c of [s0 + 0.6, s1 - 0.6]) fbox(B, F, c - 0.6, c + 0.6, yM + 0.3, E - 1.4, 0, 0.16, COL.stone, 'flr');
    for (const c of [(s0 + uc - tot / 2) / 2 + 0.3, (s1 + uc + tot / 2) / 2 - 0.3]) reliefPanel(ctx, F, c, yWin0 - 0.6, E - 2.2);
    // cartouches over the arches
    for (const a of arches) { const c = (a.s0 + a.s1) / 2; fbox(B, F, c - 0.95, c + 0.95, G + 6.9, G + 7.55, 0, 0.2, COL.stoneLight, 'flrdu'); }
    if (north) {
      // clock panel (the face is a sign quad, see signs) and lettering band
      fbox(B, F, uc - 1.75, uc + 1.75, yTop0 - 0.05, yTop1 + 0.35, 0, 0.12, COL.stoneLight, 'flrdu');
    }
    vestibule(ctx, F, arches, G, north);
  } else {
    flatWall(ctx, F, s0, s1, G - 1.2, E - 1.4, [...sideWin, ...tall, ...upper]);
    B.use('stone'); B.jt = 0;
    for (const a of arches) { // dark arch openings as panes
      B.use('dark');
      const pts = [F.P(a.s0, a.y0, 0.03), F.P(a.s1, a.y0, 0.03), F.P(a.s1, a.y1 - a.arch, 0.03), F.P((a.s0 + a.s1) / 2, a.y1, 0.03), F.P(a.s0, a.y1 - a.arch, 0.03)];
      polyDir(B, pts, COL.interior, F.N);
    }
  }
  if (north) ctx.hallSigns = { uc, clockY: (yTop0 + yTop1) / 2 + 0.15, letterY: G + 9.6, face: F, G };
}

/** Carved relief band: stacked panels with raised frames and bosses (the Art Nouveau reliefs flanking the windows). */
function reliefPanel(ctx, F, c, y0, y1) {
  const { B } = ctx;
  B.use('stone'); B.jt = 0;
  const w = 2.6, n = 5, h = (y1 - y0) / n;
  fbox(B, F, c - w / 2 - 0.15, c + w / 2 + 0.15, y0, y1, 0, 0.06, COL.stone, 'flrdu');
  for (let k = 0; k < n; k++) {
    const a = y0 + k * h + 0.12, b = y0 + (k + 1) * h - 0.12;
    const col = jitter(COL.stoneLight, k * 13 + Math.round(c), 0.03);
    fbox(B, F, c - w / 2, c - w / 2 + 0.16, a, b, 0.06, 0.18, col, 'flrdu');
    fbox(B, F, c + w / 2 - 0.16, c + w / 2, a, b, 0.06, 0.18, col, 'flrdu');
    fbox(B, F, c - w / 2 + 0.16, c + w / 2 - 0.16, a, a + 0.16, 0.06, 0.18, col, 'fdu');
    fbox(B, F, c - w / 2 + 0.16, c + w / 2 - 0.16, b - 0.16, b, 0.06, 0.18, col, 'fdu');
    // carved boss: stepped diamond
    const m = (a + b) / 2;
    fbox(B, F, c - 0.45, c + 0.45, m - 0.35, m + 0.35, 0.06, 0.16, col, 'flrdu');
    fbox(B, F, c - 0.22, c + 0.22, m - 0.18, m + 0.18, 0.16, 0.26, col, 'flrdu');
    if (k === n - 1) fbox(B, F, c - 0.8, c + 0.8, b - 0.05, b + 0.35, 0.06, 0.3, col, 'flrdu'); // capital
  }
}

/** Shallow vaulted vestibule behind the three arches, glazed doors at the back. */
function vestibule(ctx, F, arches, G, north) {
  const { B } = ctx;
  const d0 = 0, d1 = -5.2, yC = G + 6.4;
  const a = arches[0].s0 - 0.6, b = arches[arches.length - 1].s1 + 0.6;
  B.use('stone'); B.jt = 0;
  // floor, ceiling, side walls, back wall with doors
  B.use('dark');
  polyDir(B, [F.P(a, G + 0.01, d0 - 0.9), F.P(b, G + 0.01, d0 - 0.9), F.P(b, G + 0.01, d1), F.P(a, G + 0.01, d1)], rgb('#6d655a'), [0, 1, 0]);
  B.use('stone');
  polyDir(B, [F.P(a, yC, d0 - 0.9), F.P(b, yC, d0 - 0.9), F.P(b, yC, d1), F.P(a, yC, d1)], COL.stoneLight, [0, -1, 0]);
  fbox(B, F, a, b, G, yC, d1 - 0.2, d1, COL.reveal, 'f');
  rect(B, F, a, b, G, yC, d1, COL.reveal);
  polyDir(B, [F.P(a, G, d0 - 0.9), F.P(a, yC, d0 - 0.9), F.P(a, yC, d1), F.P(a, G, d1)], COL.reveal, [F.t[0], 0, F.t[1]]);
  polyDir(B, [F.P(b, G, d0 - 0.9), F.P(b, yC, d0 - 0.9), F.P(b, yC, d1), F.P(b, G, d1)], COL.reveal, [-F.t[0], 0, -F.t[1]]);
  // piers' back faces between the arches
  for (let k = 0; k + 1 < arches.length; k++) fbox(B, F, arches[k].s1, arches[k + 1].s0, G, yC, d0 - 0.9, d0 - 0.9, COL.reveal, 'b');
  // lunettes: the arch heads rise above the vestibule ceiling; close them at the back of the arch reveal with a
  // leaded fan light (otherwise the empty building behind shows through as sky)
  for (const o of arches) {
    const A = archPts(o, o.seg ?? 16).filter((p) => p[1] > yC + 0.01);
    const w = (o.s1 - o.s0) / 2, R = (w * w + o.arch * o.arch) / (2 * o.arch), cy = o.y1 - R, cs = (o.s0 + o.s1) / 2;
    const dx = Math.sqrt(Math.max(0, R * R - (yC - cy) ** 2));
    const pts = [[cs - dx, yC], ...A, [cs + dx, yC]];
    B.use('glass'); B.uvFn = paneUV(F, cs - dx, cs + dx, yC, o.y1, 'latticeTop');
    polyDir(B, pts.map((p) => F.P(p[0], p[1], d0 - 0.88)), COL.white, F.N);
    B.uvFn = null;
    B.use('stone'); B.jt = 0;
    fbox(B, F, cs - dx, cs + dx, yC - 0.18, yC + 0.02, d0 - 0.9, d0 - 0.75, COL.stoneDark, 'fdu'); // transom
  }
  // glazed door screens at the back (one per arch)
  for (const o of arches) {
    B.use('glass'); B.uvFn = paneUV(F, o.s0 + 0.4, o.s1 - 0.4, G, G + 4.6, 'door');
    rect(B, F, o.s0 + 0.4, o.s1 - 0.4, G, G + 4.6, d1 + 0.02, COL.white);
    B.uvFn = paneUV(F, o.s0 + 0.4, o.s1 - 0.4, G + 4.6, yC, 'latticeTop');
    rect(B, F, o.s0 + 0.4, o.s1 - 0.4, G + 4.6, yC, d1 + 0.02, COL.white);
    B.uvFn = null;
  }
  void north;
}

// ---------------------------------------------------------------------------------------------------------------------
// pavilions

function pavilion(ctx, P, which) {
  const { B, st, near } = ctx;
  const W = st.wing, E = P.eave;
  const G = ctx.GN(P.u0, P.u1), GS = ctx.GS(P.u0, P.u1);
  const uc = (P.u0 + P.u1) / 2, wide = P.u1 - P.u0 > 17;
  for (const side of ['n', 's']) {
    const F = side === 'n' ? faceNorth(P.vN) : faceSouth(P.vS);
    const g = side === 'n' ? G : GS;
    const nCol = wide ? 6 : 4, cw = 1.38, mul = 0.45, tot = nCol * cw + (nCol - 1) * mul;
    const y0 = g + 6.3, y1 = g + 10.9, t0 = g + 11.4, t1 = g + 12.9;
    const ops = [], up = [];
    for (let k = 0; k < nCol; k++) {
      const a = uc - tot / 2 + k * (cw + mul);
      up.push({ s0: a, s1: a + cw, y0, y1, depth: 0.38, pane: 'lattice' });
      up.push({ s0: a, s1: a + cw, y0: t0, y1: t1, depth: 0.38, pane: 'latticeTop' });
    }
    const aw = wide ? 6.6 : 5.0;
    ops.push({ s0: uc - aw / 2, s1: uc + aw / 2, y0: g - 0.05, y1: g + (wide ? 6.0 : 5.2), arch: aw / 2, depth: 0.6, pane: 'door', noBottom: true, voussoirs: 0.45, seg: 14 });
    for (const c of [P.u0 + 2.1, P.u1 - 2.1]) ops.push({ s0: c - 0.8, s1: c + 0.8, y0: g + 1.3, y1: g + 3.7, depth: 0.3, pane: 'sash', sill: true, frame: 0.18 });
    if (near) {
      wall(B, F, P.u0, P.u1, g - 1.2, g + WL.plinth, ops.map((o) => ({ ...o, cut: true })), { ...CR, wall: COL.granite }, { jt: 3, skipDetails: true });
      wall(B, F, P.u0, P.u1, g + WL.plinth, g + WL.gf + 0.4, ops, CR, { jt: 2 });
      wall(B, F, P.u0, P.u1, g + WL.gf + 0.4, E - 1.2, up, CO, { jt: 1 });
      B.use('stone'); B.jt = 0;
      fbox(B, F, uc - tot / 2 - 0.3, uc + tot / 2 + 0.3, y1, t0, 0, 0.12, COL.stoneLight, 'fdulr');
      fbox(B, F, uc - tot / 2 - 0.4, uc + tot / 2 + 0.4, y0 - 0.4, y0, 0, 0.15, COL.stoneLight, 'fdulr');
      fbox(B, F, P.u0, P.u1, g + WL.gf + 0.1, g + WL.gf + 0.4, 0, 0.14, COL.stoneLight, 'fdu');
      const side0 = (P.u0 + uc - tot / 2) / 2, side1 = (P.u1 + uc + tot / 2) / 2;
      if (wide) for (const c of [side0, side1]) reliefPanel(ctx, F, c, y0 - 0.2, E - 1.9);
      else for (const c of [side0, side1]) fbox(B, F, c - 0.5, c + 0.5, y0 - 0.2, E - 1.9, 0, 0.12, COL.stoneLight, 'flrdu');
    } else flatWall(ctx, F, P.u0, P.u1, g - 1.2, E - 1.2, [...ops, ...up]);
  }
  // returns (projection) on the north and side walls above the wing roof
  for (const F of [faceWest(P.u0), faceEast(P.u1)]) {
    if (P.vN < W.vN - 0.1) {
      if (near) {
        wall(B, F, P.vN, W.vN, G - 1.2, G + WL.plinth, [], { ...CO, wall: COL.granite }, { jt: 3 });
        wall(B, F, P.vN, W.vN, G + WL.plinth, G + WL.gf + 0.4, [], CR, { jt: 2 });
        wall(B, F, P.vN, W.vN, G + WL.gf + 0.4, E - 1.2, [], CO, { jt: 1 });
      } else flatWall(ctx, F, P.vN, W.vN, G - 1.2, E - 1.2, []);
    }
    if (P.vS > W.vS + 0.1) {
      if (near) wall(B, F, W.vS, P.vS, GS - 1.2, E - 1.2, [], CO, { jt: 1 });
      else flatWall(ctx, F, W.vS, P.vS, GS - 1.2, E - 1.2, []);
    }
    if (E - 1.2 > W.eave - 0.3) { B.use('stone'); B.jt = 1; rect(B, F, W.vN, W.vS, W.eave - 0.5, E - 1.2, 0, COL.stone); }
  }
  B.use('stone'); B.jt = 0;
  const ring = [[P.u0, P.vN], [P.u1, P.vN], [P.u1, P.vS], [P.u0, P.vS]];
  B.sweep(ring, E - 1.2, corniceProfile(1.25, 1.2), COL.stoneLight, { closed: true, side: -1 });
  if (near) {
    for (const [F, a, b] of [[faceNorth(P.vN), P.u0, P.u1], [faceSouth(P.vS), P.u0, P.u1], [faceWest(P.u0), P.vN, P.vS], [faceEast(P.u1), P.vN, P.vS]]) {
      const nb = Math.round((b - a) / 1.0);
      for (let k = 0; k < nb; k++) { const c = a + (k + 0.5) * (b - a) / nb; fbox(B, F, c - 0.11, c + 0.11, E - 0.95, E - 0.65, 0.2, 1.05, COL.bracket, 'flrd'); }
    }
  }
  const depthMin = Math.min(P.u1 - P.u0, P.vS - P.vN);
  const yl = P.top - (wide ? 1.45 : 0);
  const inset = Math.min(depthMin / 2 - 0.5, (yl - E - 0.45) / 1.1 - 1.1);
  const rings = [{ inset: -1.3, y: E }, { inset: -0.85, y: E + 0.4 }, { inset, y: yl }];
  const R = hipRoof(B, P.u0, P.u1, P.vN, P.vS, rings, jitter(COL.roof, which === 'east' ? 3 : 9, 0.04), { top: wide ? 'none' : 'flat' });
  if (wide) {
    const r = R[R.length - 1];
    hipRoof(B, r.a, r.b, r.c, r.d, [{ inset: 0, y: yl }, { inset: Math.min(r.b - r.a, r.d - r.c) / 2, y: P.top }], COL.white, { mat: 'glazing', top: 'none' });
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// round corner bays

function bay(ctx, cu, cv, a0, a1) {
  const { B, st, near } = ctx;
  const G = ctx.GN(cu - 3, cu + 3), top = G + 12.3, R = BAY_R;
  B.use('stone');
  B.jt = 3; B.cyl(cu, cv, R + 0.04, G - 1.2, G + WL.plinth, COL.granite, { a0, a1, seg: near ? 28 : 12 });
  B.jt = 2; B.cyl(cu, cv, R, G + WL.plinth, G + WL.gf, COL.stone, { a0, a1, seg: near ? 28 : 12 });
  B.jt = 1; B.cyl(cu, cv, R, G + WL.gf, top - 0.8, COL.stone, { a0, a1, seg: near ? 28 : 12 });
  B.jt = 0;
  // cornice + cap (stone rings), lead-covered dome cap
  const ringPath = [];
  const n = near ? 28 : 12;
  for (let k = 0; k <= n; k++) { const a = a0 + (a1 - a0) * k / n; ringPath.push([cu + R * Math.cos(a), cv + R * Math.sin(a)]); }
  B.sweep(ringPath.slice().reverse(), top - 0.8, corniceProfile(0.6, 0.8), COL.stoneLight, { side: 1 });
  B.sweep(ringPath.slice().reverse(), G + WL.gf - 0.05, bandProfile(0.12, 0.35), COL.stoneLight, { side: 1 });
  B.use('roof');
  const rr = [R + 0.35, R * 0.75, R * 0.35, 0.05], yy = [top, top + 0.55, top + 0.95, top + 1.05];
  for (let j = 0; j + 1 < rr.length; j++) for (let k = 0; k < n; k++) {
    const a = a0 + (a1 - a0) * k / n, b = a0 + (a1 - a0) * (k + 1) / n;
    const p = (r, ang, y) => [cu + r * Math.cos(ang), y, cv + r * Math.sin(ang)];
    polyDir(B, [p(rr[j], a, yy[j]), p(rr[j], b, yy[j]), p(rr[j + 1], b, yy[j + 1]), p(rr[j + 1], a, yy[j + 1])], COL.zinc, [Math.cos((a + b) / 2), 1, Math.sin((a + b) / 2)]);
  }
  // windows: one per floor, facing the corner's diagonal
  if (near) {
    const am = (a0 + a1) / 2;
    for (const [y0, y1, pane] of [[G + WL.mezz0, G + WL.mezz1, 'sash'], [G + WL.win0, G + WL.win1, 'sash']]) {
      const ox = cu + (R + 0.015) * Math.cos(am), oz = cv + (R + 0.015) * Math.sin(am);
      const F = makeFace(ox, oz, -Math.sin(am), Math.cos(am), Math.cos(am), Math.sin(am));
      B.use('glass'); B.uvFn = paneUV(F, -0.55, 0.55, y0, y1, pane);
      rect(B, F, -0.55, 0.55, y0, y1, 0, COL.white);
      B.uvFn = null;
      B.use('stone');
      fbox(B, F, -0.72, 0.72, y0 - 0.16, y0, 0, 0.1, COL.stoneLight, 'fdulr');
      fbox(B, F, -0.72, -0.55, y0, y1, 0, 0.08, COL.stoneLight, 'f');
      fbox(B, F, 0.55, 0.72, y0, y1, 0, 0.08, COL.stoneLight, 'f');
      fbox(B, F, -0.72, 0.72, y1, y1 + 0.18, 0, 0.08, COL.stoneLight, 'fdulr');
    }
  }
  void st;
}

// ---------------------------------------------------------------------------------------------------------------------
// west annex (LOD2 walls with bays of windows, LOD2 roof)

function annex(ctx) {
  const { B, D, env, near } = ctx;
  const A = D.annex;
  for (const w of A.walls) {
    const [ax, az] = w.a, [bx, bz] = w.b;
    const L = Math.hypot(bx - ax, bz - az);
    if (L < 0.3) continue;
    const tx = (bx - ax) / L, tz = (bz - az) / L;
    const F = makeFace(ax, az, tx, tz, w.n[0], w.n[1]);
    const g = Math.min(env.ground(ax + w.n[0] * 2, az + w.n[1] * 2), env.ground(bx + w.n[0] * 2, bz + w.n[1] * 2));
    const top = w.top;
    const ops = [];
    if (L > 3.2 && top - g > 5) {
      const n = Math.max(1, Math.round(L / 3.3)), m = L / n;
      for (let k = 0; k < n; k++) {
        const c = (k + 0.5) * m;
        ops.push({ s0: c - Math.min(1.1, m / 2 - 0.5), s1: c + Math.min(1.1, m / 2 - 0.5), y0: g + 0.02, y1: g + 3.6, arch: 0.6, depth: 0.3, pane: 'shop', noBottom: true });
        if (top - g > 7.5) ops.push({ s0: c - 0.6, s1: c + 0.6, y0: g + 4.9, y1: g + 6.9, depth: 0.22, pane: 'sash', sill: true });
      }
    }
    if (near) {
      wall(B, F, 0, L, g - 1.2, Math.min(top, g + 4.2), ops, CR, { jt: 2 });
      if (top > g + 4.2) wall(B, F, 0, L, g + 4.2, top, ops.filter((o) => o.y0 > g + 4.2), CO, { jt: 1 });
    } else flatWall(ctx, F, 0, L, g - 1.2, top, ops);
  }
  B.use('roof'); B.jt = 0;
  for (const t of A.roof) {
    const pts = [[t[0], t[1], t[2]], [t[3], t[4], t[5]], [t[6], t[7], t[8]]];
    polyDir(B, pts, COL.roof, [0, 1, 0]);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// marquee (Place de la Gare): glazed iron canopy with an ornamented fascia, cantilever ribs, tie rods, pendant lamps;
// arched bays over the pavilion entrances, three glass domes in front of the main hall.

function marquee(ctx) {
  const { B, st, near } = ctx;
  const W = st.wing;
  const G = ctx.G;
  const ceilings = [];
  const runs = [
    { a: W.u0 + 0.2, b: st.westPav.u0, wall: W.vN },
    { a: st.westPav.u0, b: st.westPav.u1, wall: st.westPav.vN, arch: { c: (st.westPav.u0 + st.westPav.u1) / 2, w: 8.0 } },
    { a: st.westPav.u1, b: st.hall.u0 - BAY_R * 2 + 1.2, wall: W.vN },
    { a: st.hall.u1 + BAY_R * 2 - 1.2, b: st.eastPav.u0, wall: W.vN },
    { a: st.eastPav.u0, b: st.eastPav.u1, wall: st.eastPav.vN, proj: 5.8, arch: { c: (st.eastPav.u0 + st.eastPav.u1) / 2, w: 9.6 } },
    { a: st.eastPav.u1 + BAY_R * 2 - 1.2, b: W.u1 - 0.2, wall: W.vN },
  ];
  // the marquee is level: one height along the square (lowest pavement)
  const yU = G + MARQUEE.under, yT = G + MARQUEE.top;
  for (const r of runs) {
    const edge = r.wall - (r.proj ?? (MARQUEE.depth - (W.vN - r.wall)));
    canopyRun(ctx, r.a, r.b, r.wall, edge, yU, yT, r.arch);
    ceilings.push({ u0: r.a, u1: r.b, v0: edge, v1: r.wall, y: yU - 0.05 });
  }
  // main hall: higher marquee above the arches with three domes
  const H = st.hall, uc = (H.u0 + H.u1) / 2;
  const hU = G + 7.65, hT = G + 8.6, edge = H.vN - 4.6;
  canopyRun(ctx, H.u0 - 0.6, H.u1 + 0.6, H.vN, edge, hU, hT, null, { domes: [-1, 0, 1].map((k) => uc + k * 8.05) });
  ceilings.push({ u0: H.u0, u1: H.u1, v0: edge, v1: H.vN, y: hU - 0.05 });
  void near; void B;
  return ceilings;
}

function canopyRun(ctx, a, b, wallV, edgeV, yU, yT, arch, { domes = null } = {}) {
  const { B, near } = ctx;
  if (b - a < 0.5) return;
  const F = faceNorth(edgeV); // fascia face (outward = north)
  const yG = yU + 0.35; // glazing level (behind the fascia)
  // glazing (flat; around an arched bay it is split and the vault is added)
  B.use('glazing'); B.jt = 0;
  const glaze = (u0, u1) => { if (u1 - u0 > 0.05) polyDir(B, [[u0, yG, edgeV + 0.15], [u1, yG, edgeV + 0.15], [u1, yG, wallV], [u0, yG, wallV]], COL.white, [0, 1, 0]); };
  const ar = arch ? { a0: arch.c - arch.w / 2, a1: arch.c + arch.w / 2, rise: arch.w * 0.32 } : null;
  if (ar) { glaze(a, ar.a0); glaze(ar.a1, b); } else glaze(a, b);
  // fascia (with the arch profile in an arched bay)
  B.use('metal');
  const prof = (u) => {
    if (!ar || u <= ar.a0 || u >= ar.a1) return 0;
    const t = (u - arch.c) / (arch.w / 2);
    return ar.rise * Math.sqrt(Math.max(0, 1 - t * t));
  };
  const steps = [];
  const nS = Math.max(1, Math.ceil((b - a) / 0.5));
  for (let k = 0; k <= nS; k++) steps.push(a + (b - a) * k / nS);
  if (ar) { for (let k = 0; k <= 24; k++) steps.push(ar.a0 + (ar.a1 - ar.a0) * k / 24); steps.sort((x, y) => x - y); }
  const us = steps.filter((u, i) => i === 0 || u - steps[i - 1] > 1e-4);
  const fh = yT - yU;
  for (let k = 0; k + 1 < us.length; k++) {
    const u0 = us[k], u1 = us[k + 1], h0 = prof(u0), h1 = prof(u1);
    const q = (u, h, y, d) => [u, y + h, edgeV - d];
    polyDir(B, [q(u0, h0, yU, 0.12), q(u1, h1, yU, 0.12), q(u1, h1, yT, 0.12), q(u0, h0, yT, 0.12)], COL.iron, [0, 0, -1]);
    polyDir(B, [q(u0, h0, yU, -0.05), q(u1, h1, yU, -0.05), q(u1, h1, yT, -0.05), q(u0, h0, yT, -0.05)], COL.ironDark, [0, 0, 1]);
    polyDir(B, [q(u0, h0, yU, 0.12), q(u1, h1, yU, 0.12), q(u1, h1, yU, -0.05), q(u0, h0, yU, -0.05)], COL.ironDark, [0, -1, 0]);
    // top moulding
    polyDir(B, [q(u0, h0, yT, 0.2), q(u1, h1, yT, 0.2), q(u1, h1, yT + 0.1, 0.2), q(u0, h0, yT + 0.1, 0.2)], COL.iron, [0, 0, -1]);
    polyDir(B, [q(u0, h0, yT + 0.1, 0.2), q(u1, h1, yT + 0.1, 0.2), q(u1, h1, yT + 0.1, -0.05), q(u0, h0, yT + 0.1, -0.05)], COL.iron, [0, 1, 0]);
    if (near) polyDir(B, [q(u0, h0, yU + 0.08, 0.2), q(u1, h1, yU + 0.08, 0.2), q(u1, h1, yU + 0.16, 0.2), q(u0, h0, yU + 0.16, 0.2)], COL.iron, [0, 0, -1]);
  }
  // fascia ends
  for (const [u, dir] of [[a, -1], [b, 1]]) polyDir(B, [[u, yU, edgeV - 0.12], [u, yU, wallV], [u, yT, wallV], [u, yT, edgeV - 0.12]], COL.ironDark, [dir, 0, 0]);
  if (near) {
    // cartouches on the fascia (raised ovals as small boxes), ribs under the glazing, tie rods, wall plates, lamps
    const nC = Math.max(1, Math.round((b - a) / 2.2));
    for (let k = 0; k < nC; k++) {
      const c = a + (k + 0.5) * (b - a) / nC;
      if (ar && c > ar.a0 - 0.6 && c < ar.a1 + 0.6) continue;
      fbox(B, F, c - 0.55, c + 0.55, yU + 0.3, yT - 0.25, 0.12, 0.2, COL.iron, 'flrdu');
      fbox(B, F, c - 0.32, c + 0.32, yU + 0.42, yT - 0.37, 0.2, 0.25, COL.copper, 'flrdu');
    }
    const nR = Math.max(1, Math.round((b - a) / 2.2));
    for (let k = 0; k <= nR; k++) {
      const u = a + (b - a) * k / nR;
      const h = prof(u);
      // cantilever rib (tapered I beam as two boxes)
      B.beam([u, yG - 0.05, wallV], [u, yG - 0.05 + h * 0.0, edgeV + 0.1], 0.1, 0.16, COL.ironDark);
      B.beam([u, yG - 0.35, wallV], [u, yU + 0.1, edgeV + 0.3], 0.08, 0.1, COL.ironDark);
      if (k % 2 === 0 && k > 0 && k < nR) {
        // tie rod from the wall (≈ 3.4 m above the canopy) to the fascia, with a bronze wall plate
        const yA = yT + 3.4;
        B.beam([u, yA, wallV - 0.06], [u, yT - 0.15, edgeV + 0.15], 0.06, 0.06, COL.ironDark);
        B.box(u - 0.3, u + 0.3, yA - 0.3, yA + 0.3, wallV - 0.07, wallV, COL.bronze, 'xXyYz');
        // pendant lamp
        const lv = edgeV + 1.5;
        B.beam([u, yG - 0.4, lv], [u, yU - 0.35, lv], 0.03, 0.03, COL.ironDark);
        const sh = 8, r0 = 0.08, r1 = 0.32, yl0 = yU - 0.35, yl1 = yU - 0.62;
        for (let j = 0; j < sh; j++) {
          const a0 = (Math.PI * 2 * j) / sh, a1 = (Math.PI * 2 * (j + 1)) / sh;
          const p = (r, an, y) => [u + r * Math.cos(an), y, lv + r * Math.sin(an)];
          polyDir(B, [p(r0, a0, yl0), p(r0, a1, yl0), p(r1, a1, yl1), p(r1, a0, yl1)], COL.lampShade, [Math.cos(a0), 0.6, Math.sin(a0)]);
        }
      }
    }
  }
  // arched bay: glazed barrel vault from the wall to the fascia, with ribs
  if (ar) {
    const n = 16;
    const pts = [];
    for (let k = 0; k <= n; k++) { const u = ar.a0 + (ar.a1 - ar.a0) * k / n; pts.push([u, yG + prof(u)]); }
    B.use('glazing');
    for (let k = 0; k < n; k++) {
      const p = pts[k], q = pts[k + 1];
      polyDir(B, [[p[0], p[1], edgeV + 0.15], [q[0], q[1], edgeV + 0.15], [q[0], q[1], wallV], [p[0], p[1], wallV]], COL.white, [0, 1, 0]);
    }
    B.use('metal');
    for (const v of [edgeV + 0.3, (edgeV + wallV) / 2, wallV - 0.1]) for (let k = 0; k < n; k++) B.beam([pts[k][0], pts[k][1] - 0.06, v], [pts[k + 1][0], pts[k + 1][1] - 0.06, v], 0.08, 0.12, COL.ironDark);
  }
  if (domes) {
    for (const c of domes) dome(ctx, c, (edgeV + wallV) / 2 - 0.3, yT + 0.05, 1.9, 0.7);
  }
}

function dome(ctx, cu, cv, y, r, h) {
  const { B } = ctx;
  const n = ctx.near ? 20 : 10, m = 5;
  B.use('glazing');
  const P = (i, j) => { const a = (Math.PI * 2 * i) / n, t = j / m; const rr = r * Math.cos(t * Math.PI / 2); return [cu + rr * Math.cos(a), y + h * Math.sin(t * Math.PI / 2), cv + rr * Math.sin(a) * 0.75]; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1);
    polyDir(B, j === m - 1 ? [a, b, c] : [a, b, c, d], COL.white, [(a[0] - cu), 1, (a[2] - cv)]);
  }
  B.use('metal');
  B.sweep(Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * 2 * i) / n; return [cu + r * Math.cos(a), cv + r * Math.sin(a) * 0.75]; }), y - 0.05, [[0, 0], [0.12, 0], [0.12, 0.2], [0, 0.2]], COL.iron, { side: -1 });
  void hash;
}
