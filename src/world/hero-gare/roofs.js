// Roofs and eaves of the passenger building (w29), from the profiles of station-plan.js: tiles that curve up from the gutter, an upper field that hangs over them with a dark
// edge, sheet towards the ridge, glass saddles on it, dormers; and under the gutter the painted cornice with its flat soffit. Node-safe.
import { rgb, jitter } from './geom.js';
import { faceNorth, faceSouth, faceWest, faceEast, polyDir, fbox, rect, paneUV } from './facade.js';
import { WALLS, ROOF, EAVES, SIDE_GUTTERS, SADDLES, PAIRS, DORMERS, FASCIA, COFFERS, STUDIO } from './station-plan.js';
import { BIG, ATTIC } from './south-plan.js';

export const RC = {
  tile: rgb('#695e59'), tileDark: rgb('#6b5e57'), hip: rgb('#75655c'), edge: rgb('#33302f'), under: rgb('#2a2625'), sheet: rgb('#646264'), sheetHall: rgb('#737372'), white: rgb('#cfccc6'),
  lead: rgb('#5b6063'), leadDark: rgb('#43484b'), zinc: rgb('#8d9293'), gutter: rgb('#565b5d'), fascia: rgb('#d8cfae'), soffit: rgb('#6e654d'), coffer: rgb('#625a45'), rib: rgb('#70674f'), cove: rgb('#92846b'), cornice: rgb('#a89a7c'), undercut: rgb('#6a604c'),
  frame: rgb('#d9d6cd'), glass: rgb('#7f8e90'), pane: rgb('#aab4b2'), steel: rgb('#9aa09f'), pipe: rgb('#3f3a35'), render: rgb('#e4e2da'), wood: rgb('#7d5537'),
};
const row = ([y, n, s, w, e]) => ({ y, n, s, w, e });

/** What of a polygon lies beyond (k = 1) or before (k = -1) `at` along one axis. */
function cut(pts, axis, at, k) {
  if (pts.every((p) => (p[axis] - at) * k >= 0)) return pts;
  const out = [];
  pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], a = (p[axis] - at) * k, b = (q[axis] - at) * k; if (a >= 0) out.push(p); if (a * b < 0) { const t = a / (a - b); out.push(p.map((x, j) => x + t * (q[j] - x))); } });
  return out;
}
/** Skin round a block from row to row ({ y, n, s, w, e }: where it stands on each side). It is traced like the outline of a cornice and its roof: from the wall out, up, and in again.
 *  strips[k] = [material, colour, style] between the rows k and k + 1 (null: open). ns, we: pieces of the long and short sides that are drawn ([[from, to], …], all of it without). */
export function skin(B, rows, strips, { sides = 'nswe', ns = [[-1e9, 1e9]], we = [[-1e9, 1e9]] } = {}) {
  for (let k = 0; k + 1 < rows.length; k++) {
    if (!strips[k]) continue;
    const [mat, col, jt = 0] = strips[k], p = rows[k], q = rows[k + 1];
    B.use(mat); B.jt = jt;
    for (const side of sides) {
      const flat = side === 'n' || side === 's', P = (r, x) => (flat ? [x, r.y, r[side]] : [r[side], r.y, x]), [pa, pb, qa, qb] = flat ? [p.w, p.e, q.w, q.e] : [p.n, p.s, q.n, q.s];
      const quad = side === 'n' || side === 'e' ? [P(p, pa), P(q, qa), P(q, qb), P(p, pb)] : [P(p, pa), P(p, pb), P(q, qb), P(q, qa)];
      for (const [from, to] of flat ? ns : we) {
        const pts = cut(cut(quad, flat ? 0 : 2, from, 1), flat ? 0 : 2, to, -1).filter((x, i, l) => { const o = l[(i + l.length - 1) % l.length]; return Math.abs(x[0] - o[0]) + Math.abs(x[1] - o[1]) + Math.abs(x[2] - o[2]) > 1e-5; });
        if (pts.length > 2) B.poly(pts, col);
      }
    }
  }
  B.jt = 0;
}

/** Rows of the eaves of a block from its walls (or from `inner`, metres before them) to the inside of the gutter, and their strips. */
function eaves(near, W, R, [ys, cove, deep], { from = deep, boxed = false, board = 0.47, edge = 0.28 } = {}) {
  if (from !== deep) cove = 0; if (near && boxed) ys += COFFERS.deep;                                   // (its hollow moulding follows the steps of the front: cove() below)
  const [y, n, s, w, e] = R.lip, top = ys - (near && boxed ? COFFERS.deep : 0), out = (d, h) => ({ y: h, n: n + d, s: s - d, w: w + d, e: e - d }), wall = (d, h) => ({ y: h, n: W.n - d, s: W.s + d, w: W.w - d, e: W.e + d });
  const rows = [], strips = [], add = (r, ...st) => { rows.push(r); strips.push(st.length ? st : null); };
  const S = ['stone', RC.cove, 0], F = ['stone', RC.fascia, 0], O = ['stone', near && boxed ? RC.coffer : RC.soffit, 0], Z = ['metal', RC.zinc, 2], T = ['metal', RC.gutter, 2];
  if (near && cove) { const m = cove > 0.3 ? 5 : 2; for (let k = 0; k < m; k++) { const a = (k / m) * Math.PI / 2; add(wall(deep * (1 - Math.cos(a)), top - cove * (1 - Math.sin(a))), ...S); } }
  else if (cove) add(wall(0, top - cove), ...S);
  add(wall(from, ys), ...O);
  if (near) {
    const low = y - board, tall = board > 0.6;                                           // (the hall's boards carry a row of teeth: teeth())
    if (ys > low + 0.02) { add(out(edge, ys), ...F); add(out(edge, low), ...F); }
    for (const [d, h] of tall ? [[0.15, 0.67], [0.15, 0.62], [0.12, 0.6], [0.12, 0.4], [0.07, 0.38], [0.07, 0.24], [0.03, 0.22], [0.03, 0.1]] : [[0.13, 0.47], [0.13, 0.42], [0.1, 0.4], [0.1, 0.25], [0.06, 0.23], [0.02, 0.17], [0.02, 0.1]]) add(out(d, y - h), ...F);
    for (const [d, h] of [[0, 0.09], [0, 0], [0.04, 0]]) add(out(d, y - h), ...Z);
    add(out(0.05, y - 0.1), ...T);
  } else { add(out(0.1, y - board), ...F); add(out(0.02, y - 0.1), ...Z); add(out(0, y), ...Z); add(out(0.05, y - 0.1), ...T); }
  const f = row(R.foot[0]); add({ y: y - 0.1, n: f.n - 0.12, s: f.s + 0.12, w: f.w - 0.12, e: f.e + 0.12 }, ...T);
  return { rows, strips };
}

/** Rows of the roof itself, from the foot of the tiles to the ridge. */
function slopes(R, tile, sheet) {
  const [ya, yb, n, s, w, e] = R.edge, rows = R.foot.map(row), strips = R.foot.map(() => ['roof', tile, 0]);
  strips[strips.length - 1] = ['roof', RC.under, 0];
  rows.push({ y: ya, n, s, w, e }, { y: yb, n: n + 0.02, s: s - 0.02, w: w + 0.02, e: e - 0.02 }); strips.push(['roof', RC.edge, 0], ['roof', tile, 0]);
  if (R.top) { rows.push(row(R.top)); strips.push(['metal', sheet, 0]); }
  const [yr, v0, v1, u0, u1] = R.ridge; rows.push({ y: yr, n: v0, s: v1, w: u0, e: u1 });
  return { rows, strips };
}

/** Ridge tiles down the four hips, over the tiled part. */
function hips(B, R, corners, col = RC.hip) {
  const s = slopes(R, col, col).rows, n = R.top ? s.length - 1 : s.length; B.use('roof'); B.jt = 0;
  for (const [ns, we] of corners) for (let k = 0; k + 1 < n; k++) { const a = [s[k][we], s[k].y + 0.03, s[k][ns]], b = [s[k + 1][we], s[k + 1].y + 0.03, s[k + 1][ns]]; B.beam(a, b, 0.26, 0.14, col, [0, 1, 0], true); }
}
const NW = ['n', 'w'], NE = ['n', 'e'], SW = ['s', 'w'], SE = ['s', 'e'];

/** Rods that hold the snow back, on small feet, along one side of a slope: at a height y of the roof whose rows are given. */
function snowRods(B, rows, side, ys, a, b) {
  B.use('metal'); B.jt = 2;
  for (const y of ys) {
    let k = 0; while (k + 2 < rows.length && rows[k + 1].y < y) k++;
    const p = rows[k], q = rows[k + 1], t = (y - p.y) / (q.y - p.y || 1), at = p[side] + t * (q[side] - p[side]), flat = side === 'n' || side === 's', o = side === 'n' || side === 'w' ? -0.1 : 0.1;
    const P = (x) => (flat ? [x, y + 0.13, at + o] : [at + o, y + 0.13, x]);
    B.beam(P(a), P(b), 0.035, 0.035, RC.steel); B.beam(P(a).map((x, i) => x + (i === 1 ? -0.09 : 0)), P(b).map((x, i) => x + (i === 1 ? -0.09 : 0)), 0.03, 0.03, RC.steel);
  }
}

/** A block with four hips: hall, pavilions. */
function block(ctx, key, tile, sheet, o = {}) {
  const { B, near } = ctx, R = ROOF[key], W = WALLS[key], side = key === 'hall' ? undefined : [[-1e9, SIDE_GUTTERS[0]], [SIDE_GUTTERS[1], 1e9]];
  const E = eaves(near, o.walls ?? W, R, EAVES[key], { boxed: true, board: FASCIA[key], edge: COFFERS[key === 'hall' ? key : 'pavilion'].edge, ...o.eaves }), S = slopes(R, tile, sheet);
  skin(B, [...E.rows, S.rows[0]], E.strips, { we: side });
  skin(B, S.rows, S.strips, o.cut ? { sides: 'nwe' } : {});
  if (o.cut) skin(B, S.rows, S.strips, { sides: 's', ns: o.cut });
  if (!near) return S;
  hips(B, R, [NW, NE, SW, SE]);
  // the ridge itself
  const [y, v0, v1, u0, u1] = R.ridge; B.use(R.top ? 'metal' : 'roof'); B.jt = R.top ? 2 : 0;
  B.beam([u0, y + 0.02, v0], [u1, y + 0.02, v1 + (u0 === u1 && v0 === v1 ? 0.01 : 0)], 0.3, 0.16, R.top ? RC.lead : RC.hip, [0, 1, 0], true);
  return S;
}

/** Coffers under the eaves of a block: beams along and across at the height of the soffit, the panels between them lie higher (eaves(), boxed). All places count from the edge of the gutter, as measured
 *  in two photos; `we` = where the west and the east side are free of the wing's roof, `mid` = middle of the front, on a beam. */
function coffers(B, W, R, ys, key, { we = [[-1e9, 1e9]], mid = null } = {}) {
  const [, n, s, uw, ue] = R.lip, C = COFFERS[key], h = COFFERS.deep, edge = C.edge, top = ys + h; B.use('stone'); B.jt = 0;
  const side = (F, lipA, lipB, a, b, out, wallOut, inner) => {                                  // the face through the gutter's edge; lipA…lipB = its ends, a…b = the part to draw, wallOut = distance of the wall
    const rows = C.rows.slice(0, inner ? 2 : 1).filter(([p, q]) => q < wallOut + 0.1), end = wallOut - 0.02, bands = []; let at = edge;
    for (const [p, q] of rows) { bands.push([at, p]); at = q; } bands.push([at, end]);
    for (const [p, q] of bands) if (q - p > 0.03) fbox(B, F, a, b, ys, top, -q, -p, RC.rib, 'fbd');
    const c = [], first = lipA + C.rows[0][1] + C.w / 2, last = lipB - C.rows[0][1] - C.w / 2;
    if (mid !== null && out) for (let k = 0; mid + k * C.step < lipB - 1; k++) c.push(mid + k * C.step, ...(k ? [mid - k * C.step] : [])); else { const k = Math.max(1, Math.round((last - first) / C.step)); for (let i = 0; i <= k; i++) c.push(first + ((last - first) * i) / k); }
    for (const x of c) if (x > a && x < b) for (const [p, q] of rows) fbox(B, F, x - C.w / 2, x + C.w / 2, ys, top, -q, -p, RC.rib, 'lrd');
  };
  side(faceNorth(n), uw, ue, uw + edge, ue - edge, true, W.n - n, true); side(faceSouth(s), uw, ue, uw + edge, ue - edge, true, s - W.s, false);
  for (const [p, q] of we) { const a = Math.max(n + edge, p), b = Math.min(s - edge, q); if (b - a > 0.5) { side(faceWest(uw), n, s, a, b, false, W.w - uw, false); side(faceEast(ue), n, s, a, b, false, ue - W.e, false); } }
}
/** Row of teeth on the boards of the hall. */
function teeth(B, R, sides = 'nwe') {
  const [y, n, , uw, ue] = R.lip, L = { n: [faceNorth(n + 0.12), uw + 0.15, ue - 0.15], w: [faceWest(uw + 0.12), n + 0.15, 22], e: [faceEast(ue - 0.12), n + 0.15, 22] }; B.use('stone'); B.jt = 0;
  for (const k of sides) { const [F, a, b] = L[k], c = Math.round((b - a) / 0.165), w = (b - a) / c; for (let i = 0; i < c; i++) fbox(B, F, a + (i + 0.5) * w - 0.052, a + (i + 0.5) * w + 0.052, y - 0.595, y - 0.42, 0, 0.05, RC.fascia, 'flr'); }
}

/** Eaves of the wing, one piece [u0, u1] on the north and south side; a rounded end turns in to the wall at the front of a pavilion that stands flush with the wing. */
function wingEaves(ctx, side, a, b, { hipA = false, hipB = false, turnA = false, turnB = false, bare = false } = {}) {
  const { B, near } = ctx, R = ROOF.wing, W = WALLS.wing, E = eaves(near, W, R, EAVES.wing), F = row(R.foot[0]), rows = [...E.rows, F].map((r) => ({ ...r })), vw = W[side], sgn = side === 'n' ? -1 : 1;
  const r0 = Math.abs(R.lip[side === 'n' ? 1 : 2] - vw), uA = turnA ? a + r0 : a, uB = turnB ? b - r0 : b;
  skin(B, rows.map((r) => ({ ...r, w: hipA ? r.w : uA, e: hipB ? r.e : uB })), E.strips, { sides: side });
  const n = near ? 7 : 3;
  for (const [on, uc, dir] of [[turnA, uA, -1], [turnB, uB, 1]]) {
    if (!on) continue;
    const P = (r, k) => { const t = (k / n) * Math.PI / 2, d = (r[side] - vw) * sgn; return [uc + dir * d * Math.sin(t), r.y, vw + sgn * d * Math.cos(t)]; };
    for (let j = 0; j + 1 < rows.length; j++) { const [mat, col, jt = 0] = E.strips[j]; B.use(mat); B.jt = jt; for (let k = 0; k < n; k++) { const q = (dir * sgn > 0 ? [P(rows[j], k), P(rows[j], k + 1), P(rows[j + 1], k + 1), P(rows[j + 1], k)] : [P(rows[j], k), P(rows[j + 1], k), P(rows[j + 1], k + 1), P(rows[j], k + 1)]).filter((x, i, l) => { const o = l[(i + 3) % 4]; return Math.hypot(x[0] - o[0], x[1] - o[1], x[2] - o[2]) > 1e-4; }); if (q.length > 2) B.poly(q, col); } }
    // behind the rounded end: the lead at the foot of the roof (at pavilion c its own white wall)
    if (bare) continue; const u0 = Math.min(uc, uc + dir * r0), u1 = Math.max(uc, uc + dir * r0), Fc = side === 'n' ? faceNorth(vw - 0.01) : faceSouth(vw + 0.01);
    B.use('metal'); B.jt = 2; rect(B, Fc, u0, u1, 459.0, 460.3, 0, RC.lead);
  }
  B.jt = 0;
}

const without = (list, blocks) => blocks.reduce((L, W) => L.flatMap(([p, q]) => [[p, Math.min(q, W.w)], [Math.max(p, W.e), q]].filter(([x, y]) => y > x + 1e-6)), list);
/** The wing's own roof, a piece of it: north and south slope, hips only at its two outer ends. They run on under the roofs of the pavilions; its foot does not, where their walls stand flush with those of the wing: it would come out of them. */
function wingRoof(ctx, a, b, { hipA = false, hipB = false, south = [[-1e9, 1e9]] } = {}) {
  const { B } = ctx, S = slopes(ROOF.wing, RC.tile, RC.sheet), rows = S.rows.map((r) => ({ ...r, w: hipA ? r.w : a, e: hipB ? r.e : b })), foot = ROOF.wing.foot.length, ends = (hipA ? 'w' : '') + (hipB ? 'e' : '');
  if (ends) skin(B, rows, S.strips, { sides: ends });
  for (const [side, on, flush] of [['n', [[-1e9, 1e9]], [WALLS.a, WALLS.b]], ['s', south, [WALLS.a, WALLS.b, WALLS.c]]]) { skin(B, rows.slice(0, foot + 1), S.strips, { sides: side, ns: without(on, flush) }); skin(B, rows.slice(foot), S.strips.slice(foot), { sides: side, ns: on }); }
  return rows;
}

/** Glass on the ridge: upright sides out of the sheet, two flat slopes of milky glass between pale bars. */
function saddle(ctx, [u0, u1, v0, v1, yr, half]) {
  const { B, near } = ctx, [yt, vt] = ROOF.wing.top, [ym, vm] = ROOF.wing.ridge, vs = ROOF.wing.top[2], base = (v) => (v < vm ? yt + ((v - vt) / (vm - vt)) * (ym - yt) : yt + ((vs - v) / (vs - vm)) * (ym - yt)), k = half ? 0.22 : 0.3;
  const ya = yr - k * (vm - v0), yb = yr - k * (v1 - vm), up = near ? 0.05 : 0;
  B.use('metal'); B.jt = 2;
  for (const [v, y, d] of [[v0, ya, -1], [v1, yb, 1]]) polyDir(B, [[u0, base(v) - 0.05, v], [u1, base(v) - 0.05, v], [u1, y, v], [u0, y, v]], RC.frame, [0, 0, d]);
  for (const [u, d] of [[u0, -1], [u1, 1]]) for (const [v, y] of [[v0, ya], [v1, yb]]) polyDir(B, [[u, base(v) - 0.05, v], [u, ym - 0.3, vm], [u, yr, vm], [u, y, v]], RC.frame, [d, 0, 0]);
  const slope = (va, y0, y1, glass) => {
    B.use(glass ? 'glazing' : 'metal'); B.jt = glass ? 1 : 2; polyDir(B, [[u0, y0, va], [u1, y0, va], [u1, y1, vm], [u0, y1, vm]], glass ? RC.pane : RC.white, [0, 1, 0]);
    if (glass) { B.use('stone'); B.jt = 0; polyDir(B, [[u0, y0 - 0.12, va], [u1, y0 - 0.12, va], [u1, y1 - 0.12, vm], [u0, y1 - 0.12, vm]], RC.glass, [0, 1, 0]); }
  };
  slope(v0, ya, yr, true); slope(v1, yb, yr, !half);
  if (!near) return;
  B.use('metal'); B.jt = 2; const m = 2 * Math.round((u1 - u0) / 2.3) + 1;
  for (let i = 0; i <= m; i++) { const u = u0 + ((u1 - u0) * i) / m; B.beam([u, ya + up, v0], [u, yr + up, vm], 0.07, 0.07, RC.frame); if (!half) B.beam([u, yb + up, v1], [u, yr + up, vm], 0.07, 0.07, RC.frame); }
  for (const [v, y] of [[v0 + 0.03, ya], [v1 - 0.03, yb], [vm, yr + 0.02], [v0 + (vm - v0) * 0.5, (ya + yr) / 2 - 0.0], [v1 + (vm - v1) * 0.5, (yb + yr) / 2]]) B.beam([u0, y + up, v], [u1, y + up, v], 0.08, 0.08, RC.frame);
}

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ dormers

/** Round-topped slab of lead with a round window in a thick ring, on the steep foot of the northern slope (one over every pair of windows). */
function oculus(ctx, F, s, y0) {
  const { B, near } = ctx, w = 0.52, ys = y0 + 0.86, n = near ? 10 : 4, cy = y0 + 0.82, back = -0.85, O = [[s - w, y0]];
  for (let k = 0; k <= n; k++) { const a = Math.PI * (1 - k / n); O.push([s + w * Math.cos(a), ys + 0.5 * Math.sin(a)]); } O.push([s + w, y0]);
  B.use('metal'); B.jt = 2; polyDir(B, O.map(([a, y]) => F.P(a, y, 0)), RC.lead, F.N);
  for (let k = 0; k + 1 < O.length; k++) { const [p, q] = [O[k], O[k + 1]], m = [(p[0] + q[0]) / 2 - s, (p[1] + q[1]) / 2 - cy]; polyDir(B, [F.P(p[0], p[1], 0), F.P(q[0], q[1], 0), F.P(q[0], q[1], back), F.P(p[0], p[1], back)], RC.lead, [F.t[0] * m[0], m[1], F.t[1] * m[0]]); }
  const rx = 0.23, ry = 0.33, g = near ? 12 : 6, E = (k, a, b, d) => F.P(s + a * Math.cos((2 * Math.PI * k) / g), cy + b * Math.sin((2 * Math.PI * k) / g), d);
  if (near) for (let k = 0; k < g; k++) {
    const m = (2 * Math.PI * (k + 0.5)) / g, o = [F.t[0] * Math.cos(m), Math.sin(m), F.t[1] * Math.cos(m)];
    polyDir(B, [E(k, rx + 0.17, ry + 0.16, 0), E(k + 1, rx + 0.17, ry + 0.16, 0), E(k + 1, rx + 0.12, ry + 0.11, 0.12), E(k, rx + 0.12, ry + 0.11, 0.12)], RC.lead, [o[0] + F.N[0], o[1], o[2] + F.N[2]]);
    polyDir(B, [E(k, rx + 0.12, ry + 0.11, 0.12), E(k + 1, rx + 0.12, ry + 0.11, 0.12), E(k + 1, rx, ry, 0.04), E(k, rx, ry, 0.04)], RC.leadDark, F.N);
  }
  B.use('glass'); B.jt = 0; B.uvFn = paneUV(F, s - rx, s + rx, cy - ry, cy + ry, 'oval'); polyDir(B, Array.from({ length: g }, (_, k) => E(k, rx, ry, 0.045)), [1, 1, 1], F.N); B.uvFn = null;
}

/** Wide dormer in lead: windows [[s0, s1], …] from y0 to y1, its top a flat lid or a shallow arch. */
export function dormer(ctx, F, s0, s1, y0, y1, wins, { sill = y0, arch = 0, back = -1, region = 'sash', col = RC.lead, face = RC.lead, lid = 0.06, head = 0.12 } = {}) {
  const { B, near } = ctx, n = arch ? (near ? 8 : 4) : 1, top = (k) => { const t = k / n; return [s0 - lid + (s1 - s0 + 2 * lid) * t, y1 + arch * 4 * t * (1 - t)]; };
  B.use('metal'); B.jt = 2;
  polyDir(B, [F.P(s0, y0, 0), F.P(s1, y0, 0), F.P(s1, y1, 0), ...(arch ? Array.from({ length: n - 1 }, (_, k) => F.P(...top(n - 1 - k), 0)) : []), F.P(s0, y1, 0)], face, F.N);
  for (const [s, d] of [[s0, -1], [s1, 1]]) polyDir(B, [F.P(s, y0, 0), F.P(s, y1, 0), F.P(s, y1, back), F.P(s, y0, back)], col, [F.t[0] * d, 0, F.t[1] * d]);
  for (let k = 0; k < n; k++) { const [a, ya] = top(k), [b, yb] = top(k + 1); polyDir(B, [F.P(a, ya, lid), F.P(b, yb, lid), F.P(b, yb, back), F.P(a, ya, back)], col, [0, 1, 0]); if (near) polyDir(B, [F.P(a, ya - 0.09, lid), F.P(b, yb - 0.09, lid), F.P(b, yb, lid), F.P(a, ya, lid)], RC.leadDark, F.N); }
  for (const [a, b] of wins) {
    const yb = sill, yt = y1 - head + arch * 0.55;
    if (near) { B.use('metal'); B.jt = 2; fbox(B, F, a - 0.07, b + 0.07, yb - 0.07, yb, 0, 0.05, RC.frame, 'flru'); fbox(B, F, a - 0.07, b + 0.07, yt, yt + 0.06, 0, 0.05, RC.frame, 'flrd'); fbox(B, F, a - 0.07, a, yb, yt, 0, 0.05, RC.frame, 'flr'); fbox(B, F, b, b + 0.07, yb, yt, 0, 0.05, RC.frame, 'flr'); }
    B.use('glass'); B.jt = 0; B.uvFn = paneUV(F, a, b, yb, yt, region); rect(B, F, a, b, yb, yt, 0.012, [1, 1, 1]); B.uvFn = null;
  }
  B.jt = 0;
}

/** Low half-moon of tiles with a dark opening, on a slope: at (u, y, v), facing `n`; `up` = how the roof goes on behind it for one metre up. */
function eyebrow(ctx, p, n, run) {
  const { B } = ctx, t = [-n[2], 0, n[0]], w = 0.75, h = 0.34, m = 6, back = (h / 1) * run + 0.25;
  const P = (a, y, d) => [p[0] + t[0] * a - n[0] * d, p[1] + y, p[2] + t[2] * a - n[2] * d], O = Array.from({ length: m + 1 }, (_, k) => { const s = -1 + (2 * k) / m; return [w * s, h * (1 - s * s)]; });
  B.use('stone'); B.jt = 0; polyDir(B, O.map(([a, y]) => P(a, y - 0.02, -0.02)), RC.under, n);
  B.use('roof'); for (let k = 0; k < m; k++) { const [a, ya] = O[k], [b, yb] = O[k + 1]; polyDir(B, [P(a * 1.12, ya, -0.1), P(b * 1.12, yb, -0.1), P(b * 0.4, h * 0.9, back + 0.5), P(a * 0.4, h * 0.9, back + 0.5)], RC.tile, [0, 1, 0]); }
}

/** Box standing on a roof (chimneys, hatches). */
const boxOn = (B, u0, u1, y0, y1, v0, v1, col, mat = 'metal') => { B.use(mat); B.jt = mat === 'metal' ? 2 : 0; B.box(u0, u1, y0, y1, v0, v1, col, 'xXYzZ'); B.jt = 0; };

// ------------------------------------------------------------------------------------------------------------------------------------------------------------ tasks

/** Path of the hollow moulding round the hall or pavilion c: it follows the steps of the fronts. */
function cove(ctx, path, ys, h, deep) {
  const { B, near } = ctx, sweep = (prof, col) => B.sweep(path, ys, prof, col, { closed: true, side: -1 }); B.use('stone'); B.jt = 0;
  if (h > 0.45) {                                                                                 // the hall: a ledge that stands out, two narrow bands, a hollow, a fillet
    sweep([[-0.15, -h], [0, -h], [0.2, 0.03 - h]], RC.undercut); if (near) sweep([[0.2, 0.03 - h], [0.2, 0.19 - h], [0.23, 0.21 - h], [0.23, 0.29 - h], [0.27, 0.33 - h], [0.33, 0.37 - h], [0.42, 0.41 - h], [0.45, 0.42 - h], [0.45, 0.48 - h], [deep, 0.48 - h], [deep, 0]], RC.cornice); else sweep([[0.2, 0.03 - h], [0.23, 0.3 - h], [deep, 0]], RC.cornice);
  } else { sweep([[-0.15, -h], [0, -h]], RC.undercut); if (near) sweep([[0, -h], [0.035, 0.015 - h], [0.035, 0.06 - h], [0.01, 0.075 - h]], RC.cornice); const m = near ? 5 : 2, k0 = near ? 0.075 - h : -h; sweep(Array.from({ length: m + 1 }, (_, k) => { const a = (k / m) * Math.PI / 2; return [0.01 + (deep - 0.01) * (1 - Math.cos(a)), k0 * (1 - Math.sin(a))]; }), RC.cove); }
}

/** The studio in the southern slope of pavilion c: dark panes between pale sashes, a cover of zinc from the ridge of the slope down over them, slats under its edge; eight posts, wires, a guard of light sheet. */
function studio(ctx) {
  const { B, near } = ctx, { u: [s0, s1], glass: [y0, y1, v0, lean], cover: C, slats: L, posts, at, wires, guard, rails, sashes, bars } = STUDIO, v = (y) => v0 - (y - y0) * lean, SLOPE = [0, lean, 1], a = posts[0], b = posts[posts.length - 1] + 0.1;
  B.use('glass'); B.jt = 0; const n = 7, w = (b - a) / n; for (let k = 0; k < n; k++) { const p = a + k * w; B.uvFn = (q) => [(652 + (42 * (q[0] - p)) / w) / 1024, 1 - (378 - (114 * (q[1] - y0)) / (y1 - y0)) / 1024]; polyDir(B, [[p, y0, v0], [p + w, y0, v0], [p + w, y1, v(y1)], [p, y1, v(y1)]], [1, 1, 1], SLOPE); } B.uvFn = null;
  B.use('metal'); B.jt = 2; for (const [p, q] of [[s0, a], [b, s1]]) polyDir(B, [[p, y0, v0], [q, y0, v0], [q, y1, v(y1)], [p, y1, v(y1)]], RC.leadDark, SLOPE); polyDir(B, [[s0, y1, v(y1)], [s1, y1, v(y1)], [s1, 464.98, v(y1)], [s0, 464.98, v(y1)]], RC.leadDark, [0, 0, 1]);
  const tiles = [[461.98, 22.2], [462.7, 21.65], [463.25, 21.25], [464.2, 20.95], [y1, 20.93], [464.98, 20.82]].map(([y, t]) => [y, Math.max(t, v(Math.min(y, y1))) + 0.03, t - 0.1]);       // (its cheeks: from the panes to the tiles, which are cut there)
  for (const [u, d] of [[s0, -1], [s1, 1]]) for (let i = 0; i + 1 < tiles.length; i++) { const [p, q] = [tiles[i], tiles[i + 1]]; polyDir(B, [[u, p[0], p[1]], [u, q[0], q[1]], [u, q[0], q[2]], [u, p[0], p[2]]], RC.leadDark, [d, 0, 0]); }
  const [c0, c1] = L.u, P = (u, i, d = 0) => [u, C[i][1] - d, C[i][0]], brown = rgb('#7d7168'), end = C.length - 1; for (let i = 0; i < end; i++) { polyDir(B, [P(c0, i), P(c1, i), P(c1, i + 1), P(c0, i + 1)], RC.zinc, [0, 1, 0]); if (near) polyDir(B, [P(c0, i, 0.03), P(c1, i, 0.03), P(c1, i + 1, 0.03), P(c0, i + 1, 0.03)], brown, [0, -1, 0]); }
  if (!near) { polyDir(B, [P(c0, end), P(c1, end), [c1, L.y[L.y.length - 1], C[end][0]], [c0, L.y[L.y.length - 1], C[end][0]]], brown, [0, 0, 1]); return; }
  for (const [u, d] of [[c0, -1], [c1, 1]]) polyDir(B, [P(u, 0), P(u, 1), P(u, 2), P(u, 3), P(u, 3, 0.05), P(u, 0, 0.27)], RC.zinc, [d, 0, 0]);
  const pale = rgb('#bcb5ab'), post = rgb('#bcbfbd'), line = (y, h, z, col, p = c0, q = c1) => polyDir(B, [[p, y - h / 2, z], [q, y - h / 2, z], [q, y + h / 2, z], [p, y + h / 2, z]], col, [0, 0, 1]);
  line(C[end][1] - 0.02, 0.05, C[end][0] + 0.004, pale); for (const y of L.y) { polyDir(B, [[c0, y, L.v[0]], [c1, y, L.v[0]], [c1, y + L.rise, L.v[1]], [c0, y + L.rise, L.v[1]]], brown, [0, -1, 0]); line(y + 0.01, 0.04, L.v[0] + 0.004, pale); }
  for (const u of posts) B.box(u - 0.03, u + 0.03, 462.05, C[end][1], at - 0.03, at + 0.03, post, 'xXzZ'); for (const y of wires) line(y, 0.014, at, post, a, b - 0.1);
  line((guard[0] + guard[1]) / 2, guard[1] - guard[0], at + 0.04, rgb('#aab3b9'), a - 0.05, b - 0.05); for (let u = a + 0.4; u < b; u += 0.82) line(guard[0] + 0.02, 0.1, at + 0.05, RC.leadDark, u - 0.05, u + 0.05);
  const rake = (u, wide) => B.beam([u, y0, v0 + 0.02], [u, y1, v(y1) + 0.02], wide, 0.07, RC.white, SLOPE); for (const [p, q] of sashes) { rake(p + 0.05, 0.11); rake(q - 0.05, 0.11); for (const y of rails) B.beam([p, y, v(y) + 0.02], [q, y, v(y) + 0.02], 0.1, 0.06, RC.white, SLOPE); } for (const u of bars) rake(u, 0.2);
}

export function roofTasks(ctx, paths) {
  const { B, near } = ctx, T = [];
  // eaves of the wing between the blocks
  T.push(() => {
    const A = WALLS.a, Bb = WALLS.b, H = WALLS.hall, C = WALLS.c, o = 0.02;
    wingEaves(ctx, 'n', 0, A.w, { hipA: true, turnB: true }); wingEaves(ctx, 's', 0, A.w, { hipA: true, turnB: true });
    { // the west and the east end
      const E = eaves(near, WALLS.wing, ROOF.wing, EAVES.wing), rows = [...E.rows, row(ROOF.wing.foot[0])];
      skin(B, rows, E.strips, { sides: 'we' });
    }
    for (const s of ['n', 's']) {
      wingEaves(ctx, s, A.e, Bb.w, { turnA: true, turnB: true }); wingEaves(ctx, s, Bb.e, H.w + o, { turnA: true }); wingEaves(ctx, s, H.e - o, s === 'n' ? C.w + o : BIG.eaves[0], { turnB: s === 's', bare: true });
      wingEaves(ctx, s, s === 'n' ? C.e - o : BIG.eaves[1], 0, { hipB: true, turnA: s === 's', bare: true });       // (in the south they run on a little before pavilion c)
    }
  });
  // roofs of the wing
  T.push(() => {
    const [a0, a1] = ATTIC.u, all = [wingRoof(ctx, 0, 12, { hipA: true }), wingRoof(ctx, 12, 34.95), wingRoof(ctx, 34.95, 91.06), wingRoof(ctx, 122.98, 185.75), wingRoof(ctx, 185.75, 0, { hipB: true, south: [[-1e9, a0], [a1, 1e9]] })];
    // from pavilion c to u = 213 the southern slope runs on over a white attic wall, to a dark gutter of its own
    const R = ROOF.wing, k = (R.top[0] - R.edge[1]) / (R.edge[3] - R.top[2]), ve = 22.1, ye = R.edge[1] - k * (ve - R.edge[3]);
    skin(B, [{ y: ye - 0.1, n: 0, s: ATTIC.v, w: a0, e: a1 }, { y: ye - 0.02, n: 0, s: ve, w: a0, e: a1 }, { y: R.top[0], n: 0, s: R.top[2], w: a0, e: 211 }, { y: R.ridge[0], n: 0, s: R.ridge[1], w: a0, e: 204.5 }], [['roof', RC.under], ['roof', RC.tile], ['metal', RC.sheet]], { sides: 's' });
    B.use('metal'); B.jt = 2; B.beam([a0, ye - 0.05, ve + 0.05], [a1, ye - 0.05, ve + 0.05], 0.14, 0.13, RC.pipe, [0, 1, 0], true);
    for (const u of [a0, a1]) { const d = u < 200 ? -1 : 1, x = u + d * 0.01; B.use('roof'); B.jt = 0; polyDir(B, [[x, ye, ve], [x, ye - 0.1, 21.42], [x, R.edge[1], R.edge[3]]], RC.tile, [d, 0, 0]); }
    if (near) {
      hips(B, R, [NW, NE, SW, SE]);
      for (const [a, b] of [[41.5, 90.8], [123.3, 174.3]]) { snowRods(B, all[0], 'n', [459.62, 462.0, 463.6], a, b); snowRods(B, all[0], 's', [459.62, 462.0, 463.6], a, b); }
      snowRods(B, all[0], 'n', [459.62, 462.0], 197.4, 213); snowRods(B, all[0], 'n', [459.62, 462.0], 18.6, 28.2); snowRods(B, all[0], 'e', [462.0], 3, 19); snowRods(B, all[0], 'w', [462.0], 3, 19);
    }
    for (const s of SADDLES) saddle(ctx, s);
  });
  // the hall
  T.push(() => {
    const R = ROOF.hall, W = WALLS.hall; cove(ctx, paths.hall, ...EAVES.hall);
    const S = block(ctx, 'hall', RC.tileDark, RC.sheetHall, { walls: { ...W, n: -4.7, s: 21.1 }, eaves: { from: 0 } });
    if (!near) return;
    coffers(B, W, R, EAVES.hall[0], 'hall', { mid: 107 }); teeth(B, R);
    for (const s of ['n', 's']) snowRods(B, S.rows, s, [470.75, 474.2, 477.9], 91.2, 122.8); for (const s of ['w', 'e']) snowRods(B, S.rows, s, [470.75, 474.2, 477.9], -5, 21.5);
    // half-moon openings low on every side of the upper field
    const at = (side, y) => { const p = S.rows[R.foot.length + 1], q = S.rows[R.foot.length + 2], t = (y - p.y) / (q.y - p.y); return [p[side] + t * (q[side] - p[side]), Math.abs((q[side] - p[side]) / (q.y - p.y))]; };
    for (const u of [98.4, 106.5, 114.2]) { const [v, r] = at('n', 475.1); eyebrow(ctx, [u, 475.1, v], [0, 0, -1], r); }
    for (const u of [102.5, 106.5, 110.5]) { const [v, r] = at('s', 475.1); eyebrow(ctx, [u, 475.1, v], [0, 0, 1], r); }
    for (const v of [1.3, 6.6, 12]) for (const s of ['w', 'e']) { const [u, r] = at(s, 475.1); eyebrow(ctx, [u, 475.1, v], [s === 'w' ? -1 : 1, 0, 0], r); }
    B.use('metal'); B.jt = 2; B.beam([107, 480.4, 8.4], [107, 487.6, 8.4], 0.07, 0.07, RC.steel, [1, 0, 0]); B.jt = 0;                                                            // the mast
  });
  // pavilions a and b
  T.push(() => {
    for (const k of ['a', 'b']) {
      const S = block(ctx, k, RC.tileDark, null), c = ROOF[k].ridge[3]; if (!near) continue;
      coffers(B, WALLS[k], ROOF[k], EAVES[k][0], 'pavilion', { we: [[-9, 1.3], [20.5, 30]] });
      for (const s of ['n', 's']) snowRods(B, S.rows, s, [462.35, 465.2, 467.2], c - 3.2, c + 3.2);
      // roof windows
      for (const [u0, u1, v0, v1] of k === 'a' ? [[6.7, 7.9, 4.2, 5.9], [15.4, 16.6, 4.5, 5.8]] : [[29.8, 31.2, 3.8, 5.9], [38.1, 39.6, 3.2, 5.3]]) {
        const [ye, yr] = [ROOF[k].edge[1], ROOF[k].ridge[0]], half = c - ROOF[k].edge[4], y = (u) => ye + ((half - Math.abs(u - c)) / half) * (yr - ye) + 0.07;
        B.use('metal'); B.jt = 2; polyDir(B, [[u0 - 0.08, y(u0 - 0.08) - 0.02, v0 - 0.08], [u1 + 0.08, y(u1 + 0.08) - 0.02, v0 - 0.08], [u1 + 0.08, y(u1 + 0.08) - 0.02, v1 + 0.08], [u0 - 0.08, y(u0 - 0.08) - 0.02, v1 + 0.08]], RC.leadDark, [0, 1, 0]);
        B.use('glass'); B.jt = 0; B.uvFn = (p) => [(520 + 240 * ((p[0] - u0) / (u1 - u0))) / 1024, 1 - (520 + 240 * ((p[2] - v0) / (v1 - v0))) / 1024]; polyDir(B, [[u0, y(u0), v0], [u1, y(u1), v0], [u1, y(u1), v1], [u0, y(u0), v1]], [1, 1, 1], [0, 1, 0]); B.uvFn = null;
      }
    }
  });
  // pavilion c with the studio on its southern side
  T.push(() => {
    const R = ROOF.c, W = WALLS.c, [s0, s1] = STUDIO.u; cove(ctx, paths.c, ...EAVES.c);
    const S = block(ctx, 'c', RC.tileDark, RC.sheetHall, { walls: { ...W, n: -2.7, s: 21.6 }, eaves: { from: 0 }, cut: [[-1e9, s0], [s1, 1e9]] });
    skin(B, S.rows.slice(R.foot.length + 1), S.strips.slice(R.foot.length + 1), { sides: 's', ns: [[s0, s1]] });
    studio(ctx); if (!near) return;
    coffers(B, W, R, EAVES.c[0], 'pavilion', { we: [[-9, 1.3], [20.5, 30]] });
    snowRods(B, S.rows, 'n', [462.4, 465.9, 468.6], 178, 193.4); snowRods(B, S.rows, 'w', [465.9, 468.6], 0.5, 20.5); snowRods(B, S.rows, 'e', [465.9, 468.6], 0.5, 20.5);
    // roof windows, chimney
    const sheet = (u) => R.top[0] + ((u < 185.75 ? u - R.top[3] : R.top[4] - u) / 5.25) * (R.ridge[0] - R.top[0]) + 0.1;
    B.use('glass'); B.jt = 0;
    for (const [a, b, c, d] of [[182.2, 183.4, 7.1, 9.1], [187.6, 189, 7.1, 9.1]]) { B.uvFn = (p) => [(520 + 240 * ((p[0] - a) / (b - a))) / 1024, 1 - (520 + 240 * ((p[2] - c) / (d - c))) / 1024]; polyDir(B, [[a, sheet(a), c], [b, sheet(b), c], [b, sheet(b), d], [a, sheet(a), d]], [1, 1, 1], [0, 1, 0]); } B.uvFn = null;
    B.use('metal'); B.jt = 2; B.cyl(193.15, 1.1, 0.24, 465.6, 468.5, RC.leadDark, { seg: 10, top: true }); B.jt = 0;
  });
  // dormers
  T.push(() => {
    const N = faceNorth(-0.1), S = faceSouth(22.12), skip = (c, l) => l.some((x) => Math.abs(x - c) < 0.6);
    for (const c of PAIRS.north) if (!skip(c, [3.2, 20.8, 23.5, 26.6, 202, 206.5, 211, 44.37])) oculus(ctx, N, c, 459.42);
    for (const [c, w] of [[3.2, 1.8], [20.8, 1.4], [23.5, 1.4], [26.6, 1.6], [43.3, 1.8], [198.9, 1.5], [202.6, 1.5], [207.2, 1.5], [211.4, 1.5]]) dormer(ctx, N, c - w / 2, c + w / 2, 459.4, 460.78, [[c - w / 2 + 0.2, c + w / 2 - 0.2]], { sill: 459.75, arch: 0.2, back: -0.95, region: 'casement' });
    for (const c of DORMERS) dormer(ctx, S, c - 0.72, c + 0.72, 459.4, 460.98, [[c - 0.4, c + 0.4]], { sill: 459.88, back: -0.95, head: 0.2 });
    dormer(ctx, S, 2.3, 4.3, 459.4, 460.98, [[2.55, 3.2], [3.4, 4.05]], { sill: 459.88, back: -0.95, head: 0.2 });
    // the ends of the wing
    const W = faceWest(-0.6), E = faceEast(215.25);
    for (const c of [3.85, 8.45, 11.1, 13.85, 18.6]) dormer(ctx, W, c - 0.72, c + 0.72, 459.4, 460.95, [[c - 0.4, c + 0.4]], { sill: 459.85, back: -0.95, head: 0.2 });
    for (const c of [4.05, 8.55, 13.2, 17.8]) dormer(ctx, E, c - 1.3, c + 1.3, 459.4, 460.95, [[c - 0.95, c - 0.25], [c + 0.25, c + 0.95]], { sill: 459.75, arch: 0.42, back: -0.95, head: 0.3 });
    // a hatch, chimneys, a box on the sheet
    boxOn(B, 55.3, 57.8, 464, 465.05, 17.6, 19.4, RC.leadDark); boxOn(B, 42.3, 42.95, 465, 467.3, 15.1, 15.75, rgb('#9c8a78'), 'stone'); boxOn(B, 32.3, 32.9, 465.6, 468.6, 18.9, 19.5, rgb('#9c8a78'), 'stone'); boxOn(B, 43.5, 45.3, 464.6, 465.7, 15.6, 16.9, RC.lead);
    boxOn(B, 55.6, 56.5, 465.4, 466.25, 10.7, 11.5, RC.glass); boxOn(B, 56.6, 57.5, 465.1, 465.75, 13, 13.8, RC.glass);
    if (near) for (const [u, v0, v1] of [[1.3, 4.5, 7.5]]) { B.use('glass'); B.uvFn = () => [640 / 1024, 1 - 640 / 1024]; const y = (x) => 461.45 + ((x - 0.12) / 3.68) * 2.75 + 0.08; polyDir(B, [[u - 0.9, y(u - 0.9), v0], [u + 0.9, y(u + 0.9), v0], [u + 0.9, y(u + 0.9), v1], [u - 0.9, y(u - 0.9), v1]], [1, 1, 1], [0, 1, 0]); B.uvFn = null; }
  });
  void jitter;
  return T;
}
