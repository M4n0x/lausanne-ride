// m2 station entrances (w14, w19): doors in façades, concrete edicules, lift kiosks, station houses (Grancy, Jordils, CHUV), the Ours
// hall, and the open stairs / ramps cut into the ground. Data: metro.json `entrances`, `stairwells`, `platformStairs` (pipeline/metro/
// build.py, one hand-checked record per entrance). Node-safe: the frames are shared with colliders.js and the tests.
// Photos: README.md of pipeline/metro. Forward (heading) always points out of the door, towards the rider.

import { meshBelow } from './bessieres.js';

const WHITE = [0.8, 0.8, 0.78], DARK = [0.05, 0.055, 0.06], CONC = [0.47, 0.46, 0.43], STEP = [0.36, 0.35, 0.33], STEEL = [0.5, 0.51, 0.52];
const GLASS = [0.55, 0.72, 0.7], TEAL = [0.02, 0.035, 0.035], LIT = [0.62, 0.6, 0.53];
const PAINT = [0.45, 0, 0.1, 0], STEELM = [0.45, 0.7, 0.15, 0], CONCM = [0.9, 0, 0.5, 0], METAL = [0.35, 0.9, 0.1, 0], GL = [0.05, 0, 0, 0];
const ESC = [0.16, 0.165, 0.17], NOSE = [0.55, 0.54, 0.5], COPE = [0.58, 0.565, 0.53], NIGHT = [0.012, 0.012, 0.014], RUST = [0.2, 0.09, 0.07];
const RAIL_W = 0.16, TURN = 0.42; // escalator balustrade: how thick, how far its ends reach out from where the handrail turns
export const DOOR_H = 2.5, GUARD = 1.1, PARAPET = 0.2, HEADROOM = 2.7;

/** door frame: at(a, d) = a metres to the right seen along `heading`, d metres out of the door */
export function frameOf(e) {
  const h = e.heading ?? 0, fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
  return { h, fx, fz, rx, rz, at: (a, d) => [e.x + rx * a + fx * d, e.z + rz * a + fz * d] };
}

/** where the sign column of an entrance stands, or null; its broad faces look along the pavement and at the street */
export function totemOf(e) {
  if (e.kind === 'totem') return { x: e.x, z: e.z, heading: e.heading ?? 0 };
  if (!e.totem) return null;
  const F = frameOf(e), [x, z] = F.at(e.totem[0], e.totem[1]);
  return { x, z, heading: F.h + Math.PI };
}

/** Frame of a cut: u along a → b, v to the right. floor(u), rim(u, side) = ground beside it, L, hw (outer), inner, wall (thickness of its parapets). */
export function wellFrame(sw) {
  const [ax, az] = sw.a, [bx, bz] = sw.b;
  const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, rx = -tz, rz = tx;
  const lerp = (T, u, k) => {
    if (u <= T[0][0]) return T[0][k];
    for (let i = 1; i < T.length; i++) if (u <= T[i][0]) { const p = T[i - 1], q = T[i]; return p[k] + ((q[k] - p[k]) * (u - p[0])) / (q[0] - p[0] || 1); }
    return T[T.length - 1][k];
  };
  const rim = sw.rim ?? [[0, sw.y, sw.y], [L, sw.y, sw.y]], wall = sw.wall ?? PARAPET;
  return { L, tx, tz, rx, rz, hw: sw.w / 2, wall, inner: sw.w / 2 - wall, cover: sw.cover ?? L, head: sw.head ?? HEADROOM, heading: Math.atan2(tx, -tz),
    at: (u, v) => [ax + tx * u + rx * v, az + tz * u + rz * v],
    floor: (u) => lerp(sw.prof, u, 1), rim: (u, side) => lerp(rim, u, side < 0 ? 1 : 2) };
}

/** break points along a cut: profile corners, the cover's edge, side doors and at most `step` m between them */
export function wellStations(sw, F, step = 2) {
  const S = new Set([0, F.L]);
  for (const p of sw.prof) if (p[0] > 0 && p[0] < F.L) S.add(p[0]);
  if (sw.cover != null && sw.cover < F.L) S.add(sw.cover);
  for (const g of sw.gaps ?? []) { S.add(g[1]); S.add(g[2]); }
  if (sw.underpass && sw.cover < F.L) for (let k = 1; k < 4; k++) S.add(sw.cover + ((F.L - sw.cover) * k) / 4); // the passage darkens in steps
  const b = [...S].sort((p, q) => p - q), out = [0];
  for (let i = 1; i < b.length; i++) { const n = Math.max(1, Math.ceil((b[i] - b[i - 1]) / step)); for (let k = 1; k <= n; k++) out.push(b[i - 1] + ((b[i] - b[i - 1]) * k) / n); }
  return out;
}

/** The riser across an open mouth at u, in pieces [v0, v1, foot at v0, at v1, top at v0, at v1]: it ends on the ground as it lies right
 *  before the mouth. Up to the tops of the side walls it stood as a sill across the Tunnel Ouest, where the street climbs beside the cut (w20). */
export function mouthRiser(F, u, H, n = 8) {
  const y = F.floor(u), o = u < F.L / 2 ? -0.05 : 0.05, out = [];
  const at = (k) => { const v = F.inner * ((2 * k) / n - 1), g = H(...F.at(u + o, v)) ?? y; return [v, Math.min(y, g) - 0.3, Math.max(y, g + 0.01)]; };
  for (let k = 0, p = at(0); k < n; k++) { const q = at(k + 1); out.push([p[0], q[0], p[1], q[1], p[2], q[2]]); p = q; }
  return out;
}

/** no wall on side sd between u0 and u1: another cut joins there */
export const inGap = (sw, sd, u0, u1) => !!sw.gaps?.some((g) => g[0] === sd && u0 >= g[1] - 1e-6 && u1 <= g[2] + 1e-6);

/** runs [u, u, ...] of the escalator balustrades: from a metre before each flight to just past its foot */
export function wellRails(sw) {
  if (!sw.rails) return [];
  const p = sw.prof, q = p[p.length - 1], F = wellFrame(sw);
  return [[p[p.length - 2][0] - 0.8, p[p.length - 2][0], q[0], Math.min(q[0] + 0.5, F.L)]];
}

/** the landing the rider can reach: the lowest point of the cut, by its doors */
export function wellLanding(sw) {
  const F = wellFrame(sw);
  const u = (sw.doors ?? sw.pass)?.[0]?.[0] ?? (sw.ends?.[1] === 'join' ? F.L : F.L - 0.9);
  const [x, z] = F.at(u, sw.lane ?? 0);
  return { x, z, y: F.floor(u), u };
}

export function meshTotem(B, T, y, tile, sign) {
  // white column 0.78 × 0.24 × 4.1 m on a dark foot (photo Lausanne-Riponne-métro-d)
  B.box(T.x, y - 0.3, T.z, T.heading, 0.7, 0.2, 0.42, DARK, PAINT);
  B.box(T.x, y + 0.12, T.z, T.heading, 0.78, 0.12, 4.0, WHITE, PAINT);
  B.box(T.x, y + 0.12, T.z, T.heading, 0.6, 0.24, 4.0, WHITE, PAINT);
  if (tile && sign) B.sign(T.x, y + 0.14, T.z, T.heading, 0.74, 3.94, tile(sign), 0.25, 0.125);
}

/** a sign band on a vertical plane: P(a, d, y) frame, centre a0, front at d */
function band(B, P, tile, key, a0, d, y, w, h, emit = 0.7, glass = 0) {
  if (!tile?.wide || !key) return;
  // (seen from the front, +a is on the left)
  B.quad(P(a0 + w / 2, d, y), P(a0 - w / 2, d, y), P(a0 - w / 2, d, y + h), P(a0 + w / 2, d, y + h), [1, 1, 1], [0.35, 0, 0, emit], tile.wide(key));
  // on glass one sees it from behind too: a second band `glass` m further in that reads the right way round there (QA 12)
  if (glass) B.quad(P(a0 - w / 2, d - glass, y), P(a0 + w / 2, d - glass, y), P(a0 + w / 2, d - glass, y + h), P(a0 - w / 2, d - glass, y + h), [1, 1, 1], [0.35, 0, 0, emit], tile.wide(key));
}

/** glazed double doors, W wide, in the plane d: lit hall behind dark mullions */
function doors(B, P, W, d, y, H = DOOR_H) {
  const q = (a0, a1, y0, y1, dd, col, rm) => B.quad(P(a0, dd, y0), P(a1, dd, y0), P(a1, dd, y1), P(a0, dd, y1), col, rm);
  q(-W / 2, W / 2, y, y + H, d, [0.12, 0.13, 0.13], [0.12, 0, 0, 0.35]);
  q(-W / 2, W / 2, y + H - 0.42, y + H - 0.3, d + 0.005, LIT, [0.3, 0, 0, 0.8]);
  q(-W / 2, W / 2, y, y + 0.12, d + 0.01, STEEL, METAL);
  const n = Math.max(2, 2 * Math.round(W / 2.2));
  for (let k = 0; k <= n; k++) { const a = -W / 2 + (k * W) / n; B.bar(P(a, d + 0.03, y), P(a, d + 0.03, y + H), 0.035, DARK, STEELM); }
  B.bar(P(-W / 2, d + 0.03, y + H), P(W / 2, d + 0.03, y + H), 0.05, DARK, STEELM);
  for (const a of [-0.12, 0.12]) B.bar(P(a, d + 0.1, y + 0.9), P(a, d + 0.1, y + 1.25), 0.018, STEEL, METAL);
  // the red safety stripe tl puts on its glass doors
  q(-W / 2, W / 2, y + 1.32, y + 1.38, d + 0.012, [0.62, 0.02, 0.05], PAINT);
}

function doorFront(B, G, e, tile, y) {
  const F = frameOf(e), W = e.W ?? 2.4;
  const P = (a, d, yy) => { const [x, z] = F.at(a, d); return [x, yy, z]; };
  const box = (a, d, y0, w, dp, h, col, rm, o) => { const [x, z] = F.at(a, d); B.box(x, y0, z, F.h, w, dp, h, col, rm, o); };
  const D = e.kind === 'edicule' ? e.depth : 0;
  if (e.plate) { // cladding round the opening, down to 1.5 m under the ground
    const [pw, ph] = e.plate, s = (pw - W) / 2;
    for (const sd of [-1, 1]) box(sd * (W / 2 + s / 2), 0.05, y - 1.5, s, 0.3, ph + 1.5, CONC, CONCM);
    box(0, 0.05, y + DOOR_H + 0.05, W, 0.3, ph - DOOR_H - 0.05, CONC, CONCM, { bottom: true });
  }
  if (D) { // free-standing concrete frame: roof slab with a fascia, side walls down into the ground
    for (const sd of [-1, 1]) box(sd * (W / 2 + 0.14), 0.25 - (D + 0.5) / 2, y - 2, 0.28, D + 0.5, DOOR_H + 2.05, CONC, CONCM);
    box(0, 0.35 - (D + 0.7) / 2, y + DOOR_H + 0.05, W + 0.9, D + 0.7, 0.62, WHITE, PAINT, { bottom: true });
    box(0, -D, y - 2, W, 0.2, DOOR_H + 2.05, CONC, CONCM);
  } else {
    for (const sd of [-1, 1]) box(sd * (W / 2 + 0.1), 0.12, y - 0.6, 0.2, 0.3, DOOR_H + 0.65, DARK, STEELM);
    box(0, 0.16, y + DOOR_H + 0.05, W + 0.4, 0.4, 0.62, WHITE, PAINT, { bottom: true });
  }
  box(0, 0.3, y - 0.4, W, 0.7, 0.42, STEP, CONCM); // sill
  doors(B, P, W, 0.08, y);
  const sw = Math.min(W + 0.3, 4.4), f = D ? 0.352 : 0.362;
  band(B, P, tile, e.band, 0, f, y + DOOR_H + 0.1, sw, Math.min(0.54, sw / 8));
  if (e.canopy) {
    const yc = y + DOOR_H + 0.72, cw = W + 0.9;
    { const [x, z] = F.at(0, 0.35 + e.canopy / 2); G.box(x, yc, z, F.h, cw, e.canopy, 0.03, GLASS, GL); }
    B.bar(P(-cw / 2, 0.35 + e.canopy, yc), P(cw / 2, 0.35 + e.canopy, yc), 0.04, DARK, STEELM);
    for (const s of [-1, 1]) B.bar(P((s * cw) / 2, 0.3, yc), P((s * cw) / 2, 0.35 + e.canopy, yc), 0.035, DARK, STEELM);
  }
}

/** The public lift at the Pont Bessières (photos from the bridge and from the Rue Saint-Martin): a free glass tower with steel hoops and corner posts, a steel
 *  front with doors at the pavement (front) and at the street 23 m below (back), a glass canopy over the upper one; and round the pit beside
 *  it a railing, a stone post, glass panes on a low wall (`edge`). */
function tower(B, G, e, y) {
  const F = frameOf(e), [W, D] = e.size, f = D / 2, y0 = e.foot, top = e.roof, base = y0 + 3.6;
  const P = (a, d, yy) => { const [x, z] = F.at(a, d); return [x, yy, z]; };
  const box = (a, d, yy, w, dp, h, col, rm, o) => { const [x, z] = F.at(a, d); B.box(x, yy, z, F.h, w, dp, h, col, rm, o); };
  box(0, 0, y0 - 1.5, W, D, 1.5, CONC, CONCM);
  box(0, 0, y0, W, D, base - y0, STEEL, METAL);                                    // the steel base with the lower door
  { const [x, z] = F.at(0, 0); G.box(x, base, z, F.h, W, D, top - base, GLASS, GL); }
  const n = Math.round((top - base) / 1.22);
  for (let k = 0; k <= n; k++) {
    const yy = base + ((top - base) * k) / n;
    for (const d of [-f, f]) B.bar(P(-W / 2, d, yy), P(W / 2, d, yy), k % n ? 0.025 : 0.05, STEEL, METAL);
    for (const a of [-W / 2, W / 2]) B.bar(P(a, -f, yy), P(a, f, yy), k % n ? 0.025 : 0.05, STEEL, METAL);
  }
  for (const a of [-W / 2, W / 2]) for (const d of [-f, f]) B.bar(P(a, d, base), P(a, d, top), 0.05, STEEL, METAL);
  for (const a of [-0.95, 0.95]) for (const d of [-0.75, 0.75]) B.bar(P(a, d, base), P(a, d, top - 0.5), 0.045, DARK, STEELM);   // guide rails
  box(0, 0, top - 1.35, 1.7, 1.2, 0.7, DARK, STEELM);                              // the machine under the roof
  box(0, 0, y + 0.02, 1.7, 1.7, 2.3, [0.2, 0.22, 0.22], PAINT);                    // the car waits at the pavement
  box(0, 0, y - 0.35, W - 0.1, D - 0.1, 0.36, CONC, CONCM);                        // the edge of the pavement at the upper door
  for (const [s, yy] of [[1, y], [-1, y0]]) {                                      // door fronts: steel, two leaves of glass, a light over them
    const q = (a0, a1, h0, h1, o, col, rm) => B.quad(P(s * a0, s * (f + o), yy + h0), P(s * a1, s * (f + o), yy + h0), P(s * a1, s * (f + o), yy + h1), P(s * a0, s * (f + o), yy + h1), col, rm);
    box(0, s * (f - 0.02), yy, W - 0.1, 0.12, 2.75, STEEL, METAL);
    for (const c of [-0.29, 0.29]) q(c + 0.27, c - 0.27, 0.05, 2.15, 0.055, TEAL, [0.1, 0, 0, 0.12]);
    for (const c of [-0.42, -0.14, 0.14, 0.42]) q(c + 0.02, c - 0.02, 0.05, 2.15, 0.065, STEEL, METAL);
    q(0.17, -0.17, 2.3, 2.42, 0.06, LIT, [0.3, 0, 0, 0.8]);
    q(-0.98, -1.14, 1.0, 1.3, 0.06, DARK, PAINT);                                  // call button
  }
  { const [x, z] = F.at(0, f + 0.6); G.box(x, y + 2.85, z, F.h, W, 1.2, 0.03, GLASS, GL); }
  B.bar(P(-W / 2, f + 1.2, y + 2.86), P(W / 2, f + 1.2, y + 2.86), 0.03, STEEL, METAL);
  for (const a of [-W / 2 + 0.2, W / 2 - 0.2]) B.bar(P(a, f + 1.15, y + 2.88), P(a, f, y + 3.75), 0.02, STEEL, METAL);
  const E = e.edge; if (!E) return;
  const run = ([p, q]) => { const L = Math.hypot(q[0] - p[0], q[1] - p[1]), h = Math.atan2(q[1] - p[1], q[0] - p[0]); return { L, h, m: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], at: (t, yy) => [p[0] + (q[0] - p[0]) * t, yy, p[1] + (q[1] - p[1]) * t] }; };
  { const r = run(E.rail), k = Math.round(r.L / 0.13);
    for (const h of [0.1, 1.05]) B.bar(r.at(0, y + h), r.at(1, y + h), h > 1 ? 0.03 : 0.02, DARK, STEELM);
    for (let i = 0; i <= k; i++) B.bar(r.at(i / k, y - 0.1), r.at(i / k, y + 1.05), i % k ? 0.01 : 0.03, DARK, STEELM); }
  B.box(E.post[0], y - 0.4, E.post[1], F.h, 0.6, 0.6, 1.75, COPE, CONCM);
  { const r = run(E.glass), k = 4;
    B.box(r.m[0], y - 0.4, r.m[1], r.h, r.L, 0.26, 0.8, CONC, CONCM);
    G.box(r.m[0], y + 0.42, r.m[1], r.h, r.L, 0.03, 1.2, GLASS, GL);
    for (let i = 0; i <= k; i++) B.bar(r.at(i / k, y + 0.4), r.at(i / k, y + 1.62), 0.02, STEEL, METAL); }
}

function lift(B, G, e, tile, y) {
  if (e.style === 'tower') return tower(B, G, e, y);
  const F = frameOf(e), [W, D] = e.size;
  const P = (a, d, yy) => { const [x, z] = F.at(a, d); return [x, yy, z]; };
  const box = (a, d, y0, w, dp, h, col, rm, o) => { const [x, z] = F.at(a, d); B.box(x, y0, z, F.h, w, dp, h, col, rm, o); };
  const f = D / 2, two = W > 3.6;
  box(0, 0, y - 7, W, D, 7.04, CONC, CONCM); // shaft: the kiosk never floats, whatever the slope beside it
  const shaft = (a) => {
    // steel lift front: surround, sliding doors (dark glass leaves), call post
    box(a, f - 0.06, y, 1.7, 0.16, 2.55, STEEL, METAL);
    for (const s of [-1, 1]) B.quad(P(a + s * 0.3 - 0.27, f + 0.025, y + 0.05), P(a + s * 0.3 + 0.27, f + 0.025, y + 0.05), P(a + s * 0.3 + 0.27, f + 0.025, y + 2.15), P(a + s * 0.3 - 0.27, f + 0.025, y + 2.15), TEAL, [0.1, 0, 0, 0.12]);
    B.quad(P(a - 0.17, f + 0.03, y + 2.24), P(a + 0.17, f + 0.03, y + 2.24), P(a + 0.17, f + 0.03, y + 2.36), P(a - 0.17, f + 0.03, y + 2.36), [0.5, 0.05, 0.03], [0.3, 0, 0, 0.8]);
  };
  if (e.style === 'white') {
    // Riponne (photo Lausanne-Riponne-métro-b): white panels, a glass band, a deep white roof
    for (const sd of [-1, 1]) box(sd * (W / 2 - 0.08), 0, y, 0.16, D, 2.35, WHITE, PAINT);
    box(0, -f + 0.08, y, W, 0.16, 2.35, WHITE, PAINT);
    for (const sd of [-1, 1]) { const w = (W - 1.7) / 2; if (w > 0.05) box(sd * (0.85 + w / 2), f - 0.08, y, w, 0.16, 2.95, WHITE, PAINT); }
    shaft(0);
    box(0, 0, y + 2.3, W - 0.2, D - 0.2, 0.1, STEEL, METAL);
    const yr = (e.roof ?? y + 3.9) - 0.7; // underside of the roof
    G.box(...((q) => [q[0], y + 2.35, q[1]])(F.at(0, 0)), F.h, W - 0.06, D - 0.06, yr - y - 2.35, GLASS, GL);
    for (const a of [-1, 1]) for (const d of [-1, 1]) B.bar(P(a * (W / 2 - 0.1), d * (f - 0.1), y + 2.3), P(a * (W / 2 - 0.1), d * (f - 0.1), yr), 0.05, DARK, STEELM);
    box(0, 0.25, yr, W + 0.6, D + 0.9, 0.7, WHITE, PAINT, { bottom: true });
    band(B, P, tile, e.band, 0, f + 0.03, y + 2.56, Math.min(W - 0.2, 2.7), 0.34, 0.7, 0.02);
    return;
  }
  // Bessières (photo Lausanne-Bessières-métro-a): a glass box with two steel lift fronts, a map case between them
  // and a thin tilted steel canopy through the glass at door height
  const top = (e.roof ?? y + 4.5) - y;
  G.box(...((q) => [q[0], y, q[1]])(F.at(0, 0)), F.h, W, D, top, GLASS, GL);
  for (const a of two ? [-W / 2, -W / 6, W / 6, W / 2] : [-W / 2, W / 2]) for (const d of [-f, f]) B.bar(P(a, d, y), P(a, d, y + top), 0.045, STEEL, METAL);
  for (const yy of [2.7, top]) {
    for (const d of [-f, f]) B.bar(P(-W / 2, d, y + yy), P(W / 2, d, y + yy), 0.045, STEEL, METAL);
    for (const a of [-W / 2, W / 2]) B.bar(P(a, -f, y + yy), P(a, f, y + yy), 0.045, STEEL, METAL);
  }
  for (const a of two ? [-1.3, 1.3] : [0]) { shaft(a); box(a, -0.2, y, 1.6, D - 0.6, 2.4, [0.2, 0.22, 0.22], PAINT); band(B, P, tile, e.band, a, f + 0.05, y + 2.62, 1.75, 0.22, 0.7, 0.02); }
  if (two) {
    const Y = y + 0.75;
    box(0, f + 0.05, Y, 0.86, 0.08, 1.3, [0.05, 0.07, 0.35], PAINT, { bottom: true });
    B.quad(P(-0.36, f + 0.095, Y + 0.07), P(0.36, f + 0.095, Y + 0.07), P(0.36, f + 0.095, Y + 1.15), P(-0.36, f + 0.095, Y + 1.15), [0.75, 0.76, 0.74], [0.3, 0, 0, 0.25]);
  }
  if (e.low) { // Bessières, laser and photo: glass panes at 3 m round the front, white slats beyond the box at one end and behind
    const [a0, a1, d0, d1, yl] = e.low, half = W / 2, s = a1 > -a0 ? 1 : -1, end = s > 0 ? a1 : a0;
    G.quad(P(-half, f, yl), P(half, f, yl), P(half, d1, yl), P(-half, d1, yl), GLASS, GL);
    for (let k = 0; k <= 4; k++) { const a = -half + (k * W) / 4; B.bar(P(a, f, yl), P(a, d1, yl), 0.03, STEEL, METAL); }
    B.bar(P(a0, d1, yl), P(a1, d1, yl), 0.05, STEEL, METAL); B.bar(P(end, d0, yl), P(end, d1, yl), 0.05, STEEL, METAL);
    const n = Math.round((d1 - d0) / 0.42);
    for (let k = 0; k < n; k++) { const d = d0 + ((k + 0.5) * (d1 - d0)) / n; box((s * half + end) / 2, d, yl - 0.03, Math.abs(end - s * half), 0.24, 0.05, WHITE, PAINT, { bottom: true }); }
    return;
  }
  const cw = W / 2 + 0.8, c0 = f - 0.3, c1 = f + 1.2, yl = y + 2.92, yr = y + 3.35;
  for (const t of [0, 0.07]) B.quad(P(-cw, c0, yl + t), P(cw, c0, yr + t), P(cw, c1, yr + t), P(-cw, c1, yl + t), STEEL, METAL);
  B.quad(P(-cw, c1, yl), P(cw, c1, yr), P(cw, c1, yr + 0.07), P(-cw, c1, yl + 0.07), STEEL, METAL);
}

const ccw = (R) => { let s = 0; for (let i = 0; i < R.length; i++) { const p = R[i], q = R[(i + 1) % R.length]; s += p[0] * q[1] - q[0] * p[1]; } return s > 0 ? R : [...R].reverse(); };
/** ring offset outwards by d (rings run clockwise seen from above, z south) */
function grow(R, d) {
  const n = R.length;
  return R.map((p, i) => {
    const a = R[(i + n - 1) % n], b = R[(i + 1) % n];
    const l0 = Math.hypot(p[0] - a[0], p[1] - a[1]), l1 = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const n0 = [(p[1] - a[1]) / l0, -(p[0] - a[0]) / l0], n1 = [(b[1] - p[1]) / l1, -(b[0] - p[0]) / l1];
    const k = d / Math.max(0.3, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
    return [p[0] + (n0[0] + n1[0]) * k, p[1] + (n0[1] + n1[1]) * k];
  });
}
/** ear clipping of a simple ring → triangles as index triples */
function ears(R) {
  const I = R.map((_, i) => i), T = [];
  const cr = (a, b, c) => (R[b][0] - R[a][0]) * (R[c][1] - R[a][1]) - (R[b][1] - R[a][1]) * (R[c][0] - R[a][0]);
  for (let guard = 0; I.length > 3 && guard < 400; guard++) {
    for (let k = 0; k < I.length; k++) {
      const a = I[(k + I.length - 1) % I.length], b = I[k], c = I[(k + 1) % I.length];
      if (cr(a, b, c) <= 0 || I.some((q) => q !== a && q !== b && q !== c && cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0)) continue;
      T.push([a, b, c]); I.splice(k, 1); break;
    }
  }
  T.push(I);
  return T;
}
/** y0, y1: heights, or (x, z) => height for a roof that slopes. Its faces look outwards: a face that looks into the slab looks up its shadow behind
 *  itself and stays dark in the sun (w23: all four station houses did) */
function slab(B, R, y0, y1, col, rm, topCol = col, topRm = rm) {
  const lo = typeof y0 === 'function' ? y0 : () => y0, hi = typeof y1 === 'function' ? y1 : () => y1;
  const L = R.map((p) => [p[0], lo(p[0], p[1]), p[1]]), U = R.map((p) => [p[0], hi(p[0], p[1]), p[1]]);
  for (let i = 0; i < R.length; i++) { const k = (i + 1) % R.length; B.quad(L[k], L[i], U[i], U[k], col, rm); }
  for (const [a, b, c] of ears(R)) {
    B.quad(U[a], U[c], U[b], U[b], topCol, topRm);
    B.quad(L[a], L[b], L[c], L[c], col, rm);
  }
}

/** top of the roof of a station or shelter at (x, z), as measured: `roof` = [height at the entry's x, z, rise per m east, per m south] */
export function roofTop(e, x, z) { const [c, gx, gz] = e.roof; return c + gx * (x - e.x) + gz * (z - e.z); }

const DECKS = { sedum: [[0.16, 0.19, 0.07], CONCM], white: [[0.66, 0.65, 0.61], CONCM], dark: [[0.07, 0.085, 0.1], [0.25, 0.1, 0.1, 0]] };

/** A house of its own: Grancy (photo Entree-station-metro-m2-grancy) glass walls to the ground under a thick pale roof edge, a glass strip
 *  between beds of sedum on top; Jordils white walls; CHUV a glass front under a dark flat roof */
function station(B, G, e, H, holes) {
  const R = ccw(e.ring), ys = R.map((p) => H(p[0], p[1]) ?? e.y), T = e.thick ?? 0.75, over = e.over ?? 0.7;
  const top = (x, z) => roofTop(e, x, z), under = (x, z) => top(x, z) - T;
  for (let i = 0; i < R.length; i++) {
    const p = R[i], q = R[(i + 1) % R.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 2.4));
    for (let k = 0; k < n; k++) {
      const a = [p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n], b = [p[0] + ((q[0] - p[0]) * (k + 1)) / n, p[1] + ((q[1] - p[1]) * (k + 1)) / n];
      let ga = (H(...a) ?? ys[i]) - 0.8, gb = (H(...b) ?? ys[i]) - 0.8;
      // no glass across the track mouth under the building
      for (const h of holes ?? []) if (h.glass && Math.hypot((a[0] + b[0]) / 2 - h.a[0], (a[1] + b[1]) / 2 - h.a[1]) < h.w / 2 + 1) { ga = Math.max(ga, h.glass); gb = Math.max(gb, h.glass); }
      const ta = under(...a), tb = under(...b);
      if (Math.min(ga, gb) > Math.min(ta, tb)) continue;
      if (e.side === 'white') { B.quad([b[0], gb, b[1]], [a[0], ga, a[1]], [a[0], ta, a[1]], [b[0], tb, b[1]], WHITE, PAINT); continue; }
      B.quad([b[0], gb, b[1]], [a[0], ga, a[1]], [a[0], ta, a[1]], [b[0], tb, b[1]], [0.018, 0.034, 0.034], [0.06, 0, 0, 0.05]);
      B.quad([b[0], gb, b[1]], [a[0], ga, a[1]], [a[0], ga + 0.95, a[1]], [b[0], gb + 0.95, b[1]], CONC, CONCM);
      B.bar([a[0], ga, a[1]], [a[0], ta, a[1]], 0.05, STEEL, STEELM);
    }
  }
  const [deck, rm] = DECKS[e.deck ?? 'sedum'], edge = grow(R, over);
  slab(B, edge, under, top, WHITE, PAINT, deck, rm);
  if (e.deck) { // a raised rim round a flat roof
    for (let i = 0; i < edge.length; i++) { const p = edge[i], q = edge[(i + 1) % edge.length]; B.bar([p[0], top(...p) - 0.02, p[1]], [q[0], top(...q) - 0.02, q[1]], 0.07, WHITE, PAINT); }
    return;
  }
  // (photo) the middle of the roof is a band of glass, 7 m wide, the beds beside it lie between white beams
  const F = frameOf(e), at = (a, d, h = 0.03) => { const [x, z] = F.at(a, d); return [x, top(x, z) + h, z]; };
  const inside = (a, d) => { const [x, z] = F.at(a, d); let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; };
  for (let a = -24; a < 24; a += 1.5) if (inside(a + 0.1, 0) && inside(a + 1.4, 0)) {
    B.quad(at(a, -3.5), at(a + 1.5, -3.5), at(a + 1.5, 3.5), at(a, 3.5), [0.1, 0.12, 0.13], [0.2, 0.2, 0.1, 0]);
    B.bar(at(a, -3.5), at(a, 3.5), 0.03, STEEL, METAL);
  }
  for (let a = -14.4; a < 15; a += 3.6) for (const s of [-1, 1]) if (inside(a, s * 5.2)) B.bar(at(a, s * 3.5), at(a, s * 6.4), 0.12, WHITE, PAINT);
}

/** Ours: a flat roof over two lifts between the stop and the pavement; one walks (or rides) through. Jordils: over one lift */
export function shelterPosts(e) {
  const R = e.ring, n = e.posts ?? 5, out = [];
  for (const [p, q] of [[R[1], R[2]], [R[0], R[3]]]) for (let k = 0; k <= n; k++) {
    const t = (k + 0.1 * (k === 0 ? 1 : k === n ? -1 : 0)) / n;
    const cx = (R[0][0] + R[2][0]) / 2, cz = (R[0][1] + R[2][1]) / 2, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, l = Math.hypot(cx - x, cz - z);
    out.push([x + ((cx - x) * 0.5) / l, z + ((cz - z) * 0.5) / l]);
  }
  return out;
}
/** posts of the canopy beside the hall [x, z] */
export function awningPosts(e) { if (!e.awning) return []; const [, , c, d] = e.awning; return [0, 1, 2, 3].map((k) => [d[0] + ((c[0] - d[0]) * k) / 3, d[1] + ((c[1] - d[1]) * k) / 3]); }
export function shelterLifts(e) { return e.lifts.map(([x, z, turn], i) => ({ x, z, heading: (e.heading ?? 0) + (turn ?? (i ? Math.PI / 2 : -Math.PI / 2)), size: [2.6, 2.4] })); }
function shelter(B, G, e, H, tile) {
  const yt = roofTop(e, e.x, e.z) - 0.55, R = ccw(e.ring);
  slab(B, grow(R, 0.3), yt, yt + 0.55, WHITE, PAINT, [0.3, 0.3, 0.29], CONCM);
  slab(B, grow(R, -0.8), yt - 0.03, yt - 0.01, [0.9, 0.88, 0.8], [0.4, 0, 0, 0.35]); // lit ceiling
  for (const [x, z] of shelterPosts(e)) { const g = H(x, z) ?? e.y; B.bar([x, g - 0.3, z], [x, yt, z], 0.07, STEEL, METAL); }
  for (const l of shelterLifts(e)) {
    const y = (H(l.x, l.z) ?? e.y) + 0.02, F = frameOf(l), [W, D] = l.size;
    const P = (a, d, yy) => { const [x, z] = F.at(a, d); return [x, yy, z]; };
    B.box(l.x, y - 1, l.z, l.heading, W, D, 1, CONC, CONCM);
    B.box(l.x, y, l.z, l.heading, W - 0.1, D - 0.1, 2.6, [0.24, 0.26, 0.26], PAINT);
    G.box(l.x, y, l.z, l.heading, W, D, yt - y, GLASS, GL);
    B.quad(P(-0.85, D / 2 + 0.02, y), P(0.85, D / 2 + 0.02, y), P(0.85, D / 2 + 0.02, y + 2.5), P(-0.85, D / 2 + 0.02, y + 2.5), STEEL, METAL);
    for (const s of [-0.29, 0.29]) B.quad(P(s - 0.27, D / 2 + 0.04, y + 0.05), P(s + 0.27, D / 2 + 0.04, y + 0.05), P(s + 0.27, D / 2 + 0.04, y + 2.12), P(s - 0.27, D / 2 + 0.04, y + 2.12), TEAL, [0.1, 0, 0, 0.12]);
    band(B, P, tile, e.band, 0, D / 2 + 0.05, y + 2.55, 2.3, 0.29, 0.7, 0.02);
  }
  if (e.awning) { // the lower glass canopy along the pavement, hung from the hall's edge on one side, on slim posts on the other
    const [a, b, c, d, y] = e.awning, m = (p, q, t, h = 0) => [p[0] + (q[0] - p[0]) * t, y + h, p[1] + (q[1] - p[1]) * t], n = 9;
    G.quad(m(a, b, 0), m(a, b, 1), m(d, c, 1), m(d, c, 0), GLASS, GL);
    for (let k = 0; k <= n; k++) {
      const p = m(a, b, k / n), q = m(d, c, k / n);
      B.bar(p, q, 0.04, DARK, STEELM);
      if (k % 3 === 0) { const [x, , z] = m(d, c, k / n); B.bar([x, (H(x, z) ?? e.y) - 0.2, z], q, 0.05, DARK, STEELM); }
    }
    B.bar(m(d, c, 0), m(d, c, 1), 0.05, DARK, STEELM);
  }
  // name on the fascia, both long sides
  for (const s of [0, Math.PI]) {
    const F = frameOf({ x: e.x, z: e.z, heading: (e.heading ?? 0) + s });
    let d = 0; for (const p of grow(R, 0.3)) d = Math.max(d, (p[0] - e.x) * F.fx + (p[1] - e.z) * F.fz);
    const P = (a, dd, yy) => { const [x, z] = F.at(a, dd); return [x, yy, z]; };
    band(B, P, tile, e.band, 0, d + 0.02, yt + 0.04, 3.7, 0.46);
  }
}

export function meshEntrance(B, G, e, H, tile, holes) {
  const y = e.kind === 'totem' ? H(e.x, e.z) ?? e.y : e.y;
  if (e.kind === 'door' || e.kind === 'edicule') doorFront(B, G, e, tile, y);
  else if (e.kind === 'below') meshBelow(B, G, e, tile);
  else if (e.kind === 'lift') lift(B, G, e, tile, y);
  else if (e.kind === 'station') station(B, G, e, H, holes);
  else if (e.kind === 'shelter') shelter(B, G, e, H, tile);
  const T = totemOf(e);
  if (T) meshTotem(B, T, H(T.x, T.z) ?? y, tile, e.sign);
}

/**
 * A stair or ramp cut: treads (or a slab), lined walls up to a parapet with a glass guard, the covered part with a lit
 * ceiling, glass doors at the ends and sides, and the portico (Riponne) over it.
 */
export function meshWell(B, G, sw, H, tile) {
  const F = wellFrame(sw), { L, hw, inner } = F, cover = Math.min(F.cover, L);
  const P = (u, v, yy) => { const [x, z] = F.at(u, v); return [x, yy, z]; };
  const [endA, endB] = sw.ends ?? ['open', 'door'];
  // underpasses: little daylight reaches the foot, and the passage goes dark within a few metres (vertex colours)
  const up = !!sw.underpass, y00 = F.rim(0, 1);
  const shade = (u) => (!up ? 1 : (1 - 0.1 * Math.min(4, Math.max(0, y00 - F.floor(u)))) * (u <= cover ? 1 : Math.max(endB === 'tube' ? 0.42 : 0.06, 0.6 - 0.62 * (u - cover) / (L - cover))));
  const dim = (c, u) => { const k = shade(u); return [c[0] * k, c[1] * k, c[2] * k]; };
  // floor: strips across the stair, escalator lanes in metal
  const strips = [];
  { let v = -inner; for (const [a, b] of sw.esc ?? []) { if (a > v + 0.05) strips.push([v, a, false]); strips.push([a, b, true]); v = b; } if (inner > v + 0.05) strips.push([v, inner, false]); }
  const tread = (u0, u1, y0, y1, c = STEP, rm = CONCM) => B.quad(P(u0, -inner, y0), P(u0, inner, y0), P(u1, inner, y1), P(u1, -inner, y1), dim(c, (u0 + u1) / 2), rm);
  let flight = 0;
  for (let i = 0; i + 1 < sw.prof.length || i === 0; i++) {
    const p = sw.prof[i], q = sw.prof[i + 1] ?? [L, p[1]];
    if (i === 0 && p[0] > 0) B.quad(P(-0.15, -inner, Math.min(p[1], F.rim(0, -1)) + 0.01), P(-0.15, inner, Math.min(p[1], F.rim(0, 1)) + 0.01), P(p[0], inner, p[1] + 0.01), P(p[0], -inner, p[1] + 0.01), STEP, CONCM);
    const run = q[0] - p[0], rise = q[1] - p[1];
    if (Math.abs(rise) / run < 0.2) { const n = up && run > 4 ? Math.ceil(run / 2) : 1; for (let k = 0; k < n; k++) tread(p[0] + (run * k) / n, p[0] + (run * (k + 1)) / n, p[1] + (rise * k) / n, p[1] + (rise * (k + 1)) / n); continue; }
    const n = sw.steps?.[flight++] ?? Math.max(2, Math.round(Math.abs(rise) / 0.165));
    for (let k = 0; k < n; k++) {
      const u0 = p[0] + (run * k) / n, u1 = p[0] + (run * (k + 1)) / n, y0 = p[1] + (rise * k) / n, y1 = p[1] + (rise * (k + 1)) / n;
      const yt = Math.min(y0, y1), ur = rise < 0 ? u0 : u1, yh = Math.max(y0, y1); // riser at the high end of the tread
      for (const [v0, v1, esc] of strips) {
        B.quad(P(u0, v0, yt), P(u0, v1, yt), P(u1, v1, yt), P(u1, v0, yt), dim(esc ? ESC : STEP, u0), esc ? STEELM : CONCM);
        B.quad(P(ur, v0, yt), P(ur, v1, yt), P(ur, v1, yh), P(ur, v0, yh), dim(esc ? DARK : [0.24, 0.24, 0.23], u0), CONCM);
        if (!up || esc) continue; // light nosing: the steps read from above, as on the aerial photo
        const un = rise < 0 ? u1 - 0.05 : u0 + 0.05;
        B.quad(P(un - 0.03, v0, yt + 0.006), P(un - 0.03, v1, yt + 0.006), P(un + 0.03, v1, yt + 0.006), P(un + 0.03, v0, yt + 0.006), dim(NOSE, u0), CONCM);
      }
    }
  }
  if (sw.bar) B.quad(P(-0.1, -inner, sw.y + 0.006), P(-0.1, inner, sw.y + 0.006), P(-0.03, inner, sw.y + 0.006), P(-0.03, -inner, sw.y + 0.006), NOSE, CONCM); // a pale strip along the first step
  const last = sw.prof[sw.prof.length - 1];
  if (last[0] < L && sw.prof.length > 1) {
    const n = up ? 4 : 1;
    for (let k = 0; k < n; k++) tread(last[0] + ((L - last[0]) * k) / n, last[0] + ((L - last[0]) * (k + 1)) / n, last[1], last[1]);
  }
  // where the ground stops at an open end (`prof` starts there) it is a few cm off the floor on one side or the other, and the
  // sky showed between the two (w15): a riser from below the lower one up to the higher one
  for (const [end, u] of [[endA, sw.prof[0][0]], [endB, L]]) if (end === 'open' && u <= cover) for (const q of mouthRiser(F, u, H)) {
    B.quad(P(u, q[0], q[2]), P(u, q[1], q[3]), P(u, q[1], q[5]), P(u, q[0], q[4]), STEP, CONCM);
  }
  // skirt under an open end that stands clear of the ground (the terrain is cut away under the floor)
  if (endA === 'open' && sw.guard === false) B.quad(P(0, -hw, F.floor(0) - 2), P(0, hw, F.floor(0) - 2), P(0, hw, F.floor(0)), P(0, -hw, F.floor(0)), CONC, CONCM);
  // side walls, parapet and guard
  const S = wellStations(sw, F), lining = sw.canopy ? WHITE : CONC, lrm = sw.canopy ? PAINT : CONCM;
  const kerbOf = (sd) => (sw.guard === 'wall' ? (Array.isArray(sw.gh) ? sw.gh[sd < 0 ? 0 : 1] : sw.gh ?? 1) : sw.guard === 'rail' ? 0.12 : sw.guard === 'pane' ? 0 : 0.3), kerb = Math.max(kerbOf(-1), kerbOf(1));
  const top = (u, sd) => Math.max(F.rim(u, sd), F.floor(u)) + kerbOf(sd);
  /** `pane`: sheets of glass between posts of steel on a low steel kerb, a round handrail over them; the kerb reaches down to where the floor of the house is cut. */
  const panes = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / 1.7)), q = 0.03, m = (d, h) => [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l + h, a[2] + ((b[2] - a[2]) * d) / l];
    B.box((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.06, (a[2] + b[2]) / 2, Math.atan2(b[0] - a[0], a[2] - b[2]), 0.05, l + 0.05, 0.18, STEEL, METAL); B.bar(m(-0.02, 1.05), m(l + 0.02, 1.05), 0.024, STEEL, METAL);
    for (let k = 0; k <= n; k++) { const d = (l * k) / n; B.bar(m(d, 0.1), m(d, 1.05), 0.02, STEEL, METAL); if (k < n) { const e = d + l / n - q; G.quad(m(d + q, 0.14), m(e, 0.14), m(e, 1), m(d + q, 1), GLASS, GL); } }
  };
  /** what stands on the wall top from a to b: glass and a steel rail, a white steel railing, a steel rail on short posts (`bar`), or nothing (solid parapet).
   *  ends: 1 = it begins at the open mouth, leaning out there; 2 = it needs a post at its end too */
  const guard = (a, b, ends = 0) => {
    const at = (p, h) => [p[0], p[1] + h, p[2]];
    if (sw.guard === 'pane') return;
    if (sw.bar) {
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / 1.2)), m = (d, h) => [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l + h, a[2] + ((b[2] - a[2]) * d) / l], hi = sw.bar - 0.022, lo = sw.bar * 0.35, from = ends & 1 ? 0.3 : 0;
      B.bar(m(ends & 1 ? 0.04 : 0, hi), m(l, hi), 0.022, STEEL, METAL); B.bar(m(from, lo), m(l, lo), 0.011, STEEL, METAL);
      for (let k = 0; k < n + (ends & 2 ? 1 : 0); k++) { const d = (l * k) / n; B.bar(m(d + (k ? 0 : from), -0.01), m(d + (!k && ends & 1 ? 0.05 : 0), hi), 0.014, STEEL, METAL); }
      return;
    }
    if (sw.guard === false || sw.guard === 'wall') return;
    if (sw.guard === 'rail') {
      for (const h of [0.32, 0.6, 0.94]) B.bar(at(a, h), at(b, h), h > 0.9 ? 0.03 : 0.016, WHITE, PAINT);
      for (const p of [a, b]) B.bar(p, at(p, 0.94), 0.025, WHITE, PAINT);
      return;
    }
    G.quad(at(a, 0.02), at(b, 0.02), at(b, 0.76), at(a, 0.76), GLASS, GL);
    B.bar(at(a, 0.8), at(b, 0.8), 0.025, STEEL, METAL);
    B.bar(a, at(a, 0.8), 0.02, STEEL, METAL);
  };
  for (const sd of [-1, 1]) {
    for (let i = 0; i + 1 < S.length; i++) {
      const u0 = S[i], u1 = S[i + 1], cov = u0 >= cover - 1e-6;
      if (inGap(sw, sd, u0, u1)) continue;
      const f0 = F.floor(u0) - 0.2, f1 = F.floor(u1) - 0.2;
      const t0 = cov ? F.floor(u0) + F.head : top(u0, sd), t1 = cov ? F.floor(u1) + F.head : top(u1, sd);
      B.quad(P(u0, sd * inner, f0), P(u1, sd * inner, f1), P(u1, sd * inner, t1), P(u0, sd * inner, t0), dim(lining, (u0 + u1) / 2), lrm);
      if (cov) continue;
      const cap = sw.guard === 'wall' ? COPE : CONC;
      B.quad(P(u0, sd * inner, t0), P(u1, sd * inner, t1), P(u1, sd * hw, t1), P(u0, sd * hw, t0), cap, CONCM);
      B.quad(P(u0, sd * hw, Math.min(t0 - 0.6, F.rim(u0, sd) - 1.2)), P(u1, sd * hw, Math.min(t1 - 0.6, F.rim(u1, sd) - 1.2)), P(u1, sd * hw, t1), P(u0, sd * hw, t0), CONC, CONCM);
      const m = sd * (hw - F.wall / 2), end = sw.bar && u1 > cover - 1e-6 && cover < L ? cover + F.wall / 2 : u1;       // (a rail goes on to the one across)
      if (!sw.bar || kerbOf(sd)) guard(P(u0, m, t0), P(end, m, t1), i ? 0 : 1);
    }
    // the parapet's end face at an open mouth
    for (const [end, u] of [[endA, 0], [endB, L]]) if (up && end === 'open') B.quad(P(u, sd * inner, F.floor(u) - 0.3), P(u, sd * hw, F.floor(u) - 0.3), P(u, sd * hw, top(u, sd)), P(u, sd * inner, top(u, sd)), CONC, CONCM);
    // handrail down the stair
    if (sw.rails?.some((v) => Math.abs(v - sd * inner) < 0.4)) continue;
    for (let i = 0; i + 1 < S.length; i++) if (Math.abs(F.floor(S[i + 1]) - F.floor(S[i])) > 0.05 && !inGap(sw, sd, S[i], S[i + 1])) B.bar(P(S[i], sd * (inner - 0.07), F.floor(S[i]) + 0.95), P(S[i + 1], sd * (inner - 0.07), F.floor(S[i + 1]) + 0.95), 0.022, STEEL, METAL);
  }
  if (sw.guard === 'pane') { // along both sides in one piece each, across the closed end
    const c = cover + F.wall / 2, m = hw - F.wall / 2, y = (u, sd) => Math.max(F.rim(u, sd), F.floor(u)); for (const sd of [-1, 1]) panes(P(0, sd * m, y(0, sd)), P(c, sd * m, y(c, sd))); if (cover < L - 0.05) panes(P(c, -m, y(c, -1)), P(c, m, y(c, 1)));
  }
  // escalator balustrades: steel skirts with a black handrail, which turns round at both ends and dives into the foot
  for (const r of wellRails(sw)) for (const v of sw.rails) {
    const e = RAIL_W / 2, n = r.length - 1, deep = [r[1] - r[0], r[n] - r[n - 1]].map((l) => Math.min(TURN, l * 0.8)), S = [r[0] + deep[0], ...r.slice(1, n), r[n] - deep[1]];
    for (let i = 0; i < n; i++) {
      const [a, b] = [S[i], S[i + 1]], fa = F.floor(a), fb = F.floor(b), c = dim(STEEL, (a + b) / 2);
      for (const o of [-e, e]) B.quad(P(a, v + o, fa - 0.2), P(b, v + o, fb - 0.2), P(b, v + o, fb + 0.9), P(a, v + o, fa + 0.9), c, METAL);
      B.quad(P(a, v - e, fa + 0.9), P(a, v + e, fa + 0.9), P(b, v + e, fb + 0.9), P(b, v - e, fb + 0.9), c, METAL);
      B.bar(P(a, v, fa + 0.94), P(b, v, fb + 0.94), 0.045, DARK, PAINT);
    }
    for (const [u, k, l] of [[S[0], -1, deep[0]], [S[n], 1, deep[1]]]) {
      const y = F.floor(u), c = dim(STEEL, u), m = 6, at = (q, out) => { const f = Math.PI * (0.5 - q / m); return [u + k * (l + out) * Math.cos(f), y + 0.55 + (0.35 + out) * Math.sin(f)]; }, foot = u + k * l * 0.8;
      const rail = (q, i) => { const [p, h] = at(q, i < 2 ? 0.085 : -0.005); return P(p, v + (i % 3 ? 0.045 : -0.045), h); };                              // (corners of the handrail, square like the straight part)
      for (let q = 0; q < m; q++) {
        const [p0, y0] = at(q, 0), [p1, y1] = at(q + 1, 0); for (const o of [-e, e]) if (q < m / 2) B.quad(P(p1, v + o, y1), P(u, v + o, y1), P(u, v + o, y0), P(p0, v + o, y0), c, METAL); else B.quad(P(p0, v + o, y0), P(u, v + o, y0), P(u, v + o, y1), P(p1, v + o, y1), c, METAL);
        B.quad(P(p0, v - e, y0), P(p0, v + e, y0), P(p1, v + e, y1), P(p1, v - e, y1), c, METAL); for (let i = 0; i < 4; i++) B.quad(rail(q, i), rail(q, (i + 1) % 4), rail(q + 1, (i + 1) % 4), rail(q + 1, i), DARK, PAINT);
      }
      for (const o of [-e, e]) B.quad(P(u, v + o, y - 0.2), P(foot, v + o, y - 0.2), P(foot, v + o, y + 0.2), P(u, v + o, y + 0.2), c, METAL);
      B.quad(P(foot, v - e, y - 0.2), P(foot, v + e, y - 0.2), P(foot, v + e, y + 0.2), P(foot, v - e, y + 0.2), c, METAL); B.quad(P(u, v - e, y + 0.2), P(u, v + e, y + 0.2), P(foot, v + e, y + 0.2), P(foot, v - e, y + 0.2), c, METAL);
    }
  }
  // the covered part: ceiling with a light strip, and the head wall over its mouth
  if (cover < L - 0.05) {
    const y0 = F.floor(cover) + F.head, y1 = F.floor(L) + F.head;
    const yc = (u) => F.floor(u) + F.head, C = S.filter((u) => u >= cover - 1e-6); // like the walls, which bend with the floor
    for (let k = 0; k + 1 < C.length; k++) { const a = C[k], b = C[k + 1]; B.quad(P(a, -inner, yc(a)), P(a, inner, yc(a)), P(b, inner, yc(b)), P(b, -inner, yc(b)), up ? dim(CONC, (a + b) / 2) : WHITE, up ? CONCM : PAINT); }
    if (up) {
      B.quad(P(cover + 0.5, -0.06, yc(cover + 0.5) - 0.02), P(cover + 0.5, 0.06, yc(cover + 0.5) - 0.02), P(cover + 1.6, 0.06, yc(cover + 1.6) - 0.02), P(cover + 1.6, -0.06, yc(cover + 1.6) - 0.02), LIT, [0.3, 0, 0, 0.8]);
    } else for (let k = 0; k + 1 < C.length; k++) { // the light strip along it
      const a = k ? C[k] : cover + 0.1, b = C[k + 1];
      B.quad(P(a, -0.25, yc(a) - 0.02), P(a, 0.25, yc(a) - 0.02), P(b, 0.25, yc(b) - 0.02), P(b, -0.25, yc(b) - 0.02), [1, 0.97, 0.9], [0.3, 0, 0, 1.6]);
    }
    // roof slab where the ground beside the cut is lower than the ceiling (the terrain is cut away there too), on walls of its own:
    // the ground falls off beside and behind it (w15, Bellerive: one looked in under the slab)
    if (sw.under) {
      B.box(...((q) => [q[0], y0 + 0.02, q[1]])(F.at((cover + L) / 2 + 0.12, 0)), F.heading, sw.w, L - cover, 0.2, CONC, CONCM);
      const w = (u0, v0, s0, u1, v1, s1) => B.quad(P(u0, v0, F.rim(u0, s0) - 0.4), P(u1, v1, F.rim(u1, s1) - 0.4), P(u1, v1, y0 + 0.05), P(u0, v0, y0 + 0.05), CONC, CONCM);
      for (const s of [-1, 1]) w(cover, s * hw, s, L + 0.1, s * hw, s);
      w(L + 0.1, -hw, -1, L + 0.1, hw, 1);
    }
    const yt = Math.max(top(cover, -1), top(cover, 1));
    if (yt > y0) {
      B.quad(P(cover, -inner, y0), P(cover, inner, y0), P(cover, inner, yt), P(cover, -inner, yt), dim(lining, cover), lrm);
      const c = cover + F.wall / 2, e = sw.bar ? hw - F.wall / 2 : hw;
      B.box(...((q) => [q[0], yt - 0.6 - (kerb - 0.3), q[1]])(F.at(c, 0)), F.heading, sw.w, F.wall, 0.6 + kerb - 0.3, sw.guard === 'wall' ? COPE : CONC, CONCM);
      guard(P(c, -e, yt), P(c, e, yt), 2);
      const w = Math.min(2 * inner - 0.3, 3.2), y = y0 + 0.08;
      if (tile?.wide && sw.band && yt - y > w / 8) B.quad(P(cover - 0.02, -w / 2, y), P(cover - 0.02, w / 2, y), P(cover - 0.02, w / 2, y + w / 8), P(cover - 0.02, -w / 2, y + w / 8), [1, 1, 1], [0.35, 0, 0, 0.8], tile.wide(sw.band));
    }
  }
  if (sw.glaze) { // a sheet of glass lies on the parapets
    const [u0, u1] = sw.glaze, n = Math.round((u1 - u0) / 1.2), y = (u, sd) => top(u, sd) + 0.04;
    for (let k = 0; k <= n; k++) {
      const u = u0 + ((u1 - u0) * k) / n, w = u + (u1 - u0) / n;
      B.bar(P(u, -hw, y(u, -1)), P(u, hw, y(u, 1)), 0.035, STEEL, METAL);
      if (k < n) G.quad(P(u, -hw, y(u, -1)), P(w, -hw, y(w, -1)), P(w, hw, y(w, 1)), P(u, hw, y(u, 1)), GLASS, GL);
    }
  }
  // ends and side doors
  const door = (x, z, heading, W, y) => { const E = frameOf({ x, z, heading }); doors(B, (a, d, yy) => { const q = E.at(a, d); return [q[0], yy, q[1]]; }, W, 0.02, y, 2.4); };
  for (const [end, u, h, dir] of [[endA, 0, F.heading, 1], [endB, L, F.heading + Math.PI, -1]]) {
    const y = F.floor(u), covd = u >= cover - 1e-6, yt = covd ? y + F.head : Math.max(top(u, -1), top(u, 1));
    if (end === 'open' || end === 'join' || end === 'tube') continue; // (tube: the subway behind it is built, src/world/subways)
    B.quad(P(u, -inner, y - 0.2), P(u, inner, y - 0.2), P(u, inner, yt), P(u, -inner, yt), end === 'passage' ? NIGHT : dim(CONC, u), CONCM);
    if (end === 'door') { const [x, z] = F.at(u + dir * 0.02, 0); door(x, z, h, 2 * inner - 0.1, y); }
    if (!covd) {
      B.box(...((q) => [q[0], yt - 0.6, q[1]])(F.at(u, 0)), F.heading, sw.w, 0.2, 0.6, CONC, CONCM);
      guard(P(u, -hw, yt), P(u, hw, yt));
    }
  }
  for (const [u, sd, W] of sw.doors ?? []) {
    const [x, z] = F.at(u, sd * (inner - 0.02)), h = F.heading - (sd * Math.PI) / 2, E = frameOf({ x, z, heading: h }), y = F.floor(u);
    door(x, z, h, W, y);
    band(B, (a, d, yy) => { const q = E.at(a, d); return [q[0], yy, q[1]]; }, tile, sw.band, 0, 0.04, y + 2.5, Math.max(W, 2.2), Math.max(W, 2.2) / 8);
  }
  for (const [u, sd, W, through] of sw.pass ?? []) {
    if (through) continue; // the passage leaves sideways: a dark opening in a concrete frame
    const v = sd * (inner - 0.02), y = F.floor(u), q = (a, b, y0, y1, vv, c) => B.quad(P(a, vv, y0), P(b, vv, y0), P(b, vv, y1), P(a, vv, y1), c, CONCM);
    q(u - W / 2, u + W / 2, y, y + 2.3, v, NIGHT);
    for (const s of [-1, 1]) q(u + s * (W / 2 + 0.08) - 0.08, u + s * (W / 2 + 0.08) + 0.08, y, y + 2.45, v - sd * 0.015, COPE);
    q(u - W / 2, u + W / 2, y + 2.3, y + 2.45, v - sd * 0.015, COPE);
  }
  if (sw.roof) { // light ribbed vault on slim posts (Vigie)
    const [[u0, u1], h] = sw.roof, y = sw.y, W = hw + 0.15, n = 8, C = [];
    for (let k = 0; k <= n; k++) { const a = -1 + (2 * k) / n; C.push([a * W, y + h - 0.45 * a * a]); }
    for (let k = 0; k < n; k++) for (const [d, c] of [[0, [0.62, 0.62, 0.6]], [-0.06, [0.3, 0.3, 0.3]]]) B.quad(P(u0, C[k][0], C[k][1] + d), P(u0, C[k + 1][0], C[k + 1][1] + d), P(u1, C[k + 1][0], C[k + 1][1] + d), P(u1, C[k][0], C[k][1] + d), c, STEELM);
    const m = Math.round((u1 - u0) / 1.9);
    for (let i = 0; i <= m; i++) {
      const u = u0 + ((u1 - u0) * i) / m;
      for (let k = 0; k < n; k++) B.bar(P(u, C[k][0], C[k][1] + 0.01), P(u, C[k + 1][0], C[k + 1][1] + 0.01), 0.03, STEEL, METAL);
      for (const sd of [-1, 1]) if (u >= 0.1) B.bar(P(u, sd * (hw - F.wall / 2), F.rim(u, sd)), P(u, sd * (hw - F.wall / 2), C[0][1]), 0.045, STEEL, METAL);
    }
    for (const c of [C[0], C[n]]) B.bar(P(u0, c[0], c[1]), P(u1, c[0], c[1]), 0.05, STEEL, METAL);
  }
  if (sw.skylight) { // glass pyramid on a plinth, over the hall below
    const [x, z, w, d, h] = sw.skylight, E = frameOf({ x, z, heading: F.heading }), y = Math.max(...[-1, 1].flatMap((a) => [-1, 1].map((b) => { const q = E.at((a * w) / 2, (b * d) / 2); return H(q[0], q[1]) ?? sw.y; })));
    B.box(x, y - 0.6, z, F.heading, w, d, 1.05, CONC, CONCM);
    const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const q = E.at(a * (w / 2 - 0.1), b * (d / 2 - 0.1)); return [q[0], y + 0.46, q[1]]; }), T = [x, y + 0.45 + h, z];
    for (let k = 0; k < 4; k++) {
      const a = K[k], b = K[(k + 1) % 4], m = [(a[0] + b[0]) / 2, a[1], (a[2] + b[2]) / 2];
      G.quad(a, m, T, T, GLASS, GL); G.quad(m, b, T, T, GLASS, GL);
      B.bar(a, b, 0.04, RUST, STEELM); B.bar(a, T, 0.04, RUST, STEELM);
    }
  }
  if (sw.canopy) { // Riponne portico (photo Lausanne-Riponne-métro-a): white box edge, lit ceiling, four dark posts
    const [[u0, u1], W, h] = sw.canopy, y = sw.y, hd = F.heading, um = (u0 + u1) / 2, lu = u1 - u0;
    B.box(...((q) => [q[0], y + h, q[1]])(F.at(um, 0)), hd, W, lu, 0.95, WHITE, PAINT, { bottom: true });
    B.quad(P(u0 + 0.35, -W / 2 + 0.35, y + h - 0.01), P(u0 + 0.35, W / 2 - 0.35, y + h - 0.01), P(u1 - 0.35, W / 2 - 0.35, y + h - 0.01), P(u1 - 0.35, -W / 2 + 0.35, y + h - 0.01), [1, 0.98, 0.93], [0.4, 0, 0, 0.9]);
    for (const [u, v] of wellPosts(sw)) { const [x, z] = F.at(u, v), g = H(x, z) ?? y; B.box(x, Math.min(g, y) - 0.4, z, hd, 0.22, 0.3, y + h - Math.min(g, y) + 0.4, DARK, STEELM); }
    for (const [u, s] of [[u0, 1], [u1, -1]]) {
      const [x, z] = F.at(u, 0), E = frameOf({ x, z, heading: hd + (s > 0 ? Math.PI : 0) });
      band(B, (a, d, yy) => { const q = E.at(a, d); return [q[0], yy, q[1]]; }, tile, sw.word, 0, 0.012, y + h + 0.18, 4.8, 0.6, 0.35);
    }
  }
  if (sw.totem) {
    const [x, z] = F.at(sw.totem[0], sw.totem[1]);
    meshTotem(B, { x, z, heading: F.heading }, H(x, z) ?? sw.y, tile, sw.sign);
  }
}

/** posts of the portico [u, v] in the cut's frame: outside the parapets */
export function wellPosts(sw) {
  if (!sw.canopy) return [];
  const [[u0, u1], W] = sw.canopy, v = W / 2 - 0.12;
  return [[u0 + 0.2, -v], [u0 + 0.2, v], [u1 - 0.2, -v], [u1 - 0.2, v]];
}
