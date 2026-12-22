// Hero model builders (Node-safe; return triangle soups, see geom.js). index.js turns them into meshes.
import { Builder, rgb, frame, wallFrame, fbox, archOutline, archRise, circleOutline, fan, ring, cyl, obox } from './geom.js';
import { stairTreads, RISE } from './profile.js';
import { stairLayout, PORCH_DEPTH } from './colliders.js';
import { sectionOf, eaveAt } from './roof.js';
import { STAIR_W, POST_OFFSET, FOUNTAIN } from './layout.js';

const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ Escaliers du Marché
// Real albedo (sRGB): worn grey stone treads, dark weathered timber, dark brown old clay tiles.
const C = {
  tread: '#9a9488', treadB: '#8e887c', riser: '#7b7569', cheek: '#858073', sett: '#8b8579',
  post: '#4a3428', beam: '#44301f', brace: '#4b3526', boards: '#5a4432', rafter: '#4f3a29',
  tile: '#5c3c2f', tileB: '#513429', ridge: '#472a20', lamp: '#ffd9a0', lampFrame: '#262422',
};

export function buildEscaliers(pieces, hf, clear = []) {
  const B = new Builder('stone');
  const info = [];
  const ceiling = []; // [x, z, yUnderside] per covered station (camera ceilings)
  for (const { piece, st, posts, sections } of stairLayout(pieces, hf, clear)) {
    B.use('stone');
    const half = STAIR_W / 2;
    const L = (i, o, y) => [st.x[i] + st.nx[i] * o, y, st.z[i] + st.nz[i] * o];
    const treads = stairTreads(st);
    const foot = (i) => st.ground[i] - 0.45; // skirts reach below the ground
    // --- stone treads (box per tread: top, riser on the downhill side, cheeks)
    let k = 0;
    for (const t of treads) {
      const lo = st.up > 0 ? t.i0 : t.i1; // lo = downhill end (nosing)
      const top = rgb(hash(k) > 0.5 ? C.tread : C.treadB, 0.9 + 0.16 * hash(k + 17));
      for (let i = t.i0; i < t.i1; i++) B.quad(L(i, -half, t.top), L(i + 1, -half, t.top), L(i + 1, half, t.top), L(i, half, t.top), top);
      const yb = Math.min(t.top - RISE * 1.05, foot(lo));
      B.quad(L(lo, -half, yb), L(lo, half, yb), L(lo, half, t.top), L(lo, -half, t.top), rgb(C.riser));
      // rounded-off nosing lip (2.5 cm proud, 4.5 cm high), worn lighter
      const dir = st.up;
      const lip = (o, y) => [st.x[lo] + st.nx[lo] * o - st.tx[lo] * 0.025 * dir, y, st.z[lo] + st.nz[lo] * o - st.tz[lo] * 0.025 * dir];
      B.quad(lip(-half, t.top - 0.045), lip(half, t.top - 0.045), lip(half, t.top), lip(-half, t.top), rgb(C.tread, 1.05));
      B.quad(lip(-half, t.top), lip(half, t.top), L(lo, half, t.top + 0.001), L(lo, -half, t.top + 0.001), rgb(C.tread, 1.05));
      for (const s of [-half, half]) for (let i = t.i0; i < t.i1; i++) {
        B.quad(L(i, s, foot(i)), L(i + 1, s, foot(i + 1)), L(i + 1, s, t.top), L(i, s, t.top), rgb(C.cheek));
      }
      k++;
    }
    // --- flat landings (sett)
    for (let i = 0; i + 1 < st.n; i++) {
      if (st.type[i] !== 'F' || st.type[i + 1] !== 'F') continue;
      const y0 = st.deck[i], y1 = st.deck[i + 1];
      B.quad(L(i, -half, y0), L(i + 1, -half, y1), L(i + 1, half, y1), L(i, half, y0), rgb(C.sett, 0.94 + 0.1 * hash(i)));
      for (const s of [-half, half]) B.quad(L(i, s, foot(i)), L(i + 1, s, foot(i + 1)), L(i + 1, s, y1), L(i, s, y0), rgb(C.cheek));
    }
    // --- timber roof in straight stepped sections (roof.js)
    for (let i = 0; i < st.n; i++) {
      const sec = st.roof[i] && sectionOf(sections, st, i);
      if (sec) ceiling.push([st.x[i], st.z[i], eaveAt(sec, st.x[i], st.z[i])]); // eave-beam underside = lowest timber
    }
    const roofInfo = buildRoof(B, st, sections, posts);
    info.push({ id: piece.id, length: +st.length.toFixed(1), treads: treads.length, rise: +(st.prof[st.up > 0 ? st.n - 1 : 0] - st.prof[st.up > 0 ? 0 : st.n - 1]).toFixed(2), ...roofInfo });
  }
  B.use('stone');
  return { builder: B, info, ceiling, ceilingHalf: POST_OFFSET + ROOF_OVER };
}

const ROOF_OVER = 0.42;  // eave overhang beyond the eave beams (m)
const ROOF_M = 0.8;      // roof slope (rise per metre across, ≈ 39°)
const BEAM_H = 0.22, SLAB = 0.13;

function buildRoof(B, st, sections, postList) {
  const W = POST_OFFSET, E = W + ROOF_OVER;
  let lamps = 0;
  for (const sec of sections) {
    const { ax, az, tx, tz, nx, nz, len, e0, g } = sec;
    const P = (s, o, y) => [ax + tx * s + nx * o, y, az + tz * s + nz * o];
    const e = (s) => e0 + g * s;
    const s0 = -sec.ext0, s1 = len + sec.ext1;
    const hd = Math.atan2(tz, tx);
    // underside of the roof boards at lateral offset o (resting on the eave beams), top of the tiles above it
    const yU = (s, o) => e(s) + BEAM_H + ROOF_M * (W - Math.abs(o));
    const yTop = (s, o) => yU(s, o) + SLAB;
    const slopeLen = Math.hypot(E, ROOF_M * E);
    // ---- wood: eave beams, ridge purlin, rafters, trusses, fascia / barge boards
    B.use('wood');
    for (const sg of [-1, 1]) {
      const a = sg * (W - 0.08), b = sg * (W + 0.08), sa = s0 + 0.12, sb = s1 - 0.12;
      B.hexa([P(sa, a, e(sa)), P(sb, a, e(sb)), P(sb, b, e(sb)), P(sa, b, e(sa)), P(sa, a, e(sa) + BEAM_H), P(sb, a, e(sb) + BEAM_H), P(sb, b, e(sb) + BEAM_H), P(sa, b, e(sa) + BEAM_H)], rgb(C.beam), { bottom: true });
    }
    {
      const sa = s0 + 0.12, sb = s1 - 0.12, yr = (s) => yU(s, 0);
      B.hexa([P(sa, -0.09, yr(sa) - 0.24), P(sb, -0.09, yr(sb) - 0.24), P(sb, 0.09, yr(sb) - 0.24), P(sa, 0.09, yr(sa) - 0.24), P(sa, -0.09, yr(sa)), P(sb, -0.09, yr(sb)), P(sb, 0.09, yr(sb)), P(sa, 0.09, yr(sa))], rgb(C.beam), { bottom: true });
    }
    const nR = Math.max(2, Math.round((s1 - s0 - 0.3) / 0.75));
    for (let r = 0; r <= nR; r++) {
      const s = s0 + 0.15 + ((s1 - s0 - 0.3) * r) / nR;
      for (const sg of [-1, 1]) {
        const c = rgb(C.rafter, 0.92 + 0.12 * hash(r * 2 + sg));
        const q = (o, dy, ds) => P(s + ds, o, yU(s + ds, o) + dy);
        B.hexa([q(sg * E, -0.13, -0.04), q(0, -0.13, -0.04), q(0, -0.13, 0.04), q(sg * E, -0.13, 0.04), q(sg * E, 0, -0.04), q(0, 0, -0.04), q(0, 0, 0.04), q(sg * E, 0, 0.04)], c, { bottom: true });
      }
    }
    // trusses: tie beam + king post (+ struts at the gable ends) every ~3 m
    const nT = Math.max(1, Math.round((s1 - s0) / 3));
    for (let t = 0; t <= nT; t++) {
      const s = s0 + 0.3 + ((s1 - s0 - 0.6) * t) / nT;
      const y = e(s);
      B.hexa([P(s - 0.07, -W - 0.12, y), P(s - 0.07, W + 0.12, y), P(s + 0.07, W + 0.12, y), P(s + 0.07, -W - 0.12, y), P(s - 0.07, -W - 0.12, y + 0.2), P(s - 0.07, W + 0.12, y + 0.2), P(s + 0.07, W + 0.12, y + 0.2), P(s + 0.07, -W - 0.12, y + 0.2)], rgb(C.beam), { bottom: true });
      const top = yU(s, 0) - 0.24;
      obox(B, ...xz(P(s, 0, 0)), y + 0.2, top, 0.07, 0.07, hd, rgb(C.beam));
      if (t === 0 || t === nT) for (const sg of [-1, 1]) {
        // struts from the king-post foot to the rafters
        const a0 = P(s, sg * 0.07, y + 0.35), a1 = P(s, sg * W * 0.62, yU(s, sg * W * 0.62) - 0.1);
        strut(B, a0, a1, [tx, 0, tz], 0.05, 0.06, rgb(C.brace));
      }
    }
    // fascia (eave edge) and barge boards (gable edges)
    for (const sg of [-1, 1]) {
      const o = sg * E;
      B.quad(P(s0, o, yU(s0, o) - 0.06), P(s1, o, yU(s1, o) - 0.06), P(s1, o, yTop(s1, o) + 0.02), P(s0, o, yTop(s0, o) + 0.02), rgb(C.beam));
      for (const [s, d] of [[s0, -1], [s1, 1]]) {
        const sb = s + d * 0.03;
        B.quad(P(sb, o, yU(s, o) - 0.12), P(sb, 0, yU(s, 0) - 0.12), P(sb, 0, yTop(s, 0) + 0.03), P(sb, o, yTop(s, o) + 0.03), rgb(C.beam));
      }
    }
    // underside boards (seen from the stairs), planks running down the slope
    for (const sg of [-1, 1]) {
      B.uvp = (p) => { const s = (p[0] - ax) * tx + (p[2] - az) * tz, o = Math.abs((p[0] - ax) * nx + (p[2] - az) * nz); return [s, ((E - o) / E) * slopeLen]; };
      B.quad(P(s0, sg * E, yU(s0, sg * E)), P(s0, 0, yU(s0, 0)), P(s1, 0, yU(s1, 0)), P(s1, sg * E, yU(s1, sg * E)), rgb(C.boards));
      B.uvp = null;
    }
    // ---- tiles: the two roof planes (courses along the run), ridge tiles
    B.use('tiles');
    for (const sg of [-1, 1]) {
      B.uvp = (p) => { const s = (p[0] - ax) * tx + (p[2] - az) * tz, o = Math.abs((p[0] - ax) * nx + (p[2] - az) * nz); return [s, ((E - o) / E) * slopeLen]; };
      // two halves with a slight tint break, like patched old roofs
      const mid = (s0 + s1) / 2 + (hash(sec.i0) - 0.5) * (s1 - s0) * 0.4;
      for (const [a, b, c] of [[s0, mid, C.tile], [mid, s1, hash(sec.i1) > 0.5 ? C.tileB : C.tile]]) {
        B.quad(P(a, sg * E, yTop(a, sg * E)), P(b, sg * E, yTop(b, sg * E)), P(b, 0, yTop(b, 0)), P(a, 0, yTop(a, 0)), rgb(c, 0.94 + 0.1 * hash(sec.i0 + sg)));
      }
      B.uvp = null;
    }
    {
      const yr = (s) => yTop(s, 0);
      B.hexa([P(s0 - 0.04, -0.15, yr(s0) - 0.1), P(s1 + 0.04, -0.15, yr(s1) - 0.1), P(s1 + 0.04, 0.15, yr(s1) - 0.1), P(s0 - 0.04, 0.15, yr(s0) - 0.1),
        P(s0 - 0.04, -0.08, yr(s0) + 0.07), P(s1 + 0.04, -0.08, yr(s1) + 0.07), P(s1 + 0.04, 0.08, yr(s1) + 0.07), P(s0 - 0.04, 0.08, yr(s0) + 0.07)], rgb(C.ridge), { bottom: true });
    }
    // ---- a lantern under the ridge of each longer section (the only emissive surface)
    if (len > 3.4) {
      const s = len * 0.5, c = P(s, 0, 0), yTopL = yU(s, 0) - 0.24, yb = e(s) + 0.3;
      B.use('plain');
      obox(B, c[0], c[2], yb + 0.42, yTopL, 0.01, 0.01, hd, rgb(C.lampFrame)); // hanger
      obox(B, c[0], c[2], yb + 0.36, yb + 0.42, 0.13, 0.13, hd, rgb(C.lampFrame), { bottom: true });
      obox(B, c[0], c[2], yb - 0.04, yb, 0.11, 0.11, hd, rgb(C.lampFrame), { bottom: true });
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = P(s + a * 0.1, b * 0.1, 0);
        obox(B, q[0], q[2], yb, yb + 0.36, 0.012, 0.012, hd, rgb(C.lampFrame));
      }
      B.use('lamp');
      obox(B, c[0], c[2], yb, yb + 0.36, 0.095, 0.095, hd, rgb(C.lamp));
      lamps++;
    }
  }
  // ---- posts on stone bases, knee braces along the eave beam, handrail between neighbouring posts
  let posts = 0;
  for (const p of postList) {
    const sec = sectionOf(sections, st, p.i);
    if (!sec) continue;
    const yb = st.deck[p.i] - RISE - 0.05, yt = eaveAt(sec, p.x, p.z);
    const hd = Math.atan2(sec.tz, sec.tx);
    B.use('stone');
    obox(B, p.x, p.z, yb - 0.25, yb + 0.14, 0.13, 0.13, hd, rgb(C.cheek));
    B.use('wood');
    obox(B, p.x, p.z, yb + 0.14, yt, 0.08, 0.08, hd, rgb(C.post, 0.94 + 0.12 * hash(p.i)));
    for (const d of [-1, 1]) {
      const a0 = [p.x + sec.tx * 0.08 * d, yt - 0.62, p.z + sec.tz * 0.08 * d];
      const a1 = [p.x + sec.tx * 0.6 * d, yt + 0.04, p.z + sec.tz * 0.6 * d];
      strut(B, a0, a1, [sec.nx, 0, sec.nz], 0.045, 0.06, rgb(C.brace));
    }
    posts++;
  }
  B.use('wood');
  for (const side of [1, -1]) {
    const list = postList.filter((p) => p.side === side).sort((a, b) => a.i - b.i);
    for (let k = 0; k + 1 < list.length; k++) {
      const a = list[k], b = list[k + 1];
      if (Math.abs(st.s[b.i] - st.s[a.i]) > 3.4) continue;
      const ya = st.deck[a.i] - RISE + 0.98, yb2 = st.deck[b.i] - RISE + 0.98;
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * 0.035, nz = (dx / l) * 0.035, ux = (dx / l) * 0.08, uz = (dz / l) * 0.08;
      const A = [a.x + ux, ya, a.z + uz], Bp = [b.x - ux, yb2, b.z - uz];
      const r = (q, sn, dy) => [q[0] + nx * sn, q[1] + dy, q[2] + nz * sn];
      B.hexa([r(A, -1, -0.09), r(Bp, -1, -0.09), r(Bp, 1, -0.09), r(A, 1, -0.09), r(A, -1, 0), r(Bp, -1, 0), r(Bp, 1, 0), r(A, 1, 0)], rgb(C.beam), { bottom: true });
    }
  }
  return { posts, lamps, sections: sections.length };
}

const xz = (p) => [p[0], p[2]];

/** Square timber from a to b (w across along `side`, t thick vertically-ish). */
function strut(B, a, b, side, w, t, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
  // second axis: side × dir
  const sx = side[0] * w, sy = side[1] * w, sz = side[2] * w;
  let ux = sy * dz - sz * dy, uy = sz * dx - sx * dz, uz = sx * dy - sy * dx;
  const ul = Math.hypot(ux, uy, uz) || 1;
  ux = (ux / ul) * t; uy = (uy / ul) * t; uz = (uz / ul) * t;
  void l;
  const c = (p, i, j) => [p[0] + sx * i + ux * j, p[1] + sy * i + uy * j, p[2] + sz * i + uz * j];
  B.hexa([c(a, -1, -1), c(b, -1, -1), c(b, 1, -1), c(a, 1, -1), c(a, -1, 1), c(b, -1, 1), c(b, 1, 1), c(a, 1, 1)], col, { bottom: true });
}

// ------------------------------------------------------------------ Cathédrale
// Weathered molasse sandstone (the LOD2 walls' colour, a touch greyer), dark leaded glass seen from outside,
// the pale neo-Gothic stone of the Portail peint porch screen, and the faded polychromy of the painted portal.
const K = {
  stone: '#a59c83', stoneD: '#8f8770', tracery: '#b0a78e', cap: '#988f78', pale: '#c3bba5', paleD: '#aaa28c',
  glass: '#1d232a', glassB: '#232933', blue: '#253650', red: '#3d2226', green: '#263024', amber: '#4a3a1e',
  porchGlass: '#2c3236', door: '#3b2b20', vault: '#7d7663',
  pRed: '#8a3d2f', pBlue: '#41546f', pGreen: '#56634a', pOchre: '#a8864a', pCream: '#cdc3a8', pSkin: '#c49d80', pGold: '#a98a45',
};

export function buildCathedral(features) {
  const B = new Builder('molasse');
  const counts = {};
  for (const f of features) {
    counts[f.t] = (counts[f.t] || 0) + 1;
    B.use('molasse');
    if (f.t === 'lancet') lancet(B, f);
    else if (f.t === 'buttress') buttress(B, f);
    else if (f.t === 'rose') rose(B, f);
    else if (f.t === 'triplet') triplet(B, f);
    else if (f.t === 'portal') porch(B, f);
    else if (f.t === 'pinnacle') pinnacle(B, f);
    else if (f.t === 'band') band(B, f);
  }
  B.use('molasse');
  return { builder: B, counts };
}

/** Vertical colonnette (shaft + base + capital) at frame point (a, c), from b0 to b1. */
function colonnette(B, F, a, c, b0, b1, r, col, capCol = col) {
  const p = F(a, b0, c), y0 = p[1], y1 = F(a, b1, c)[1];
  cyl(B, p[0], p[2], y0, y0 + 0.12, r * 1.5, r * 1.3, 10, capCol, { cap: false });
  cyl(B, p[0], p[2], y0 + 0.12, y1 - 0.2, r, r, 10, col, { cap: false });
  cyl(B, p[0], p[2], y1 - 0.2, y1 - 0.06, r, r * 1.7, 10, capCol, { cap: false });
  fbox(B, F, a - r * 2, a + r * 2, b1 - 0.06, b1, c - r * 2, c + r * 2, capCol);
}

/**
 * Window in a stepped, deep reveal: dark glass at c = 0.03, `orders` concentric orders each stepping 0.13 m
 * forward, a colonnette in every step, a hood mould. k = 0.5 → round (Romanesque) arch, k > 0.5 → pointed.
 */
function deepWindow(B, F, w, h, { k = 0.5, orders = 2, seg = 6, glass = K.glass, colon = true, hood = true, sill = true, blind = false } = {}) {
  const hs = h - archRise(w, k);
  const step = 0.13, grow = 0.13;
  if (!blind) { B.use('glass'); fan(B, F, archOutline(w, hs, { k, seg }), 0.03, rgb(glass)); B.use('molasse'); }
  else fan(B, F, archOutline(w, hs, { k, seg }), 0.02, rgb(K.stoneD, 0.92));
  for (let o = 0; o < orders; o++) {
    const inner = archOutline(w, hs, { k, seg, grow: o * grow }), outer = archOutline(w, hs, { k, seg, grow: (o + 1) * grow });
    const c1 = step * (orders - o) + 0.04;
    ring(B, F, inner, outer, 0, c1, rgb(o % 2 ? K.stone : K.tracery), { cIn: o === 0 ? 0.03 : c1 - step, side: rgb(K.stoneD), closed: false, skip: (i) => i < 1 });
    if (colon && o > 0) for (const s of [-1, 1]) colonnette(B, F, s * (w / 2 + o * grow), c1 - step + 0.02, 0, hs, 0.055, rgb(K.tracery), rgb(K.cap));
  }
  const G = orders * grow;
  if (hood) {
    const h0 = archOutline(w, hs, { k, seg, grow: G }), h1 = archOutline(w, hs, { k, seg, grow: G + 0.11 });
    ring(B, F, h0, h1, 0, step * 0.5 + 0.1, rgb(K.cap), { closed: false, skip: (i) => i < 2 });
  }
  if (sill) fbox(B, F, -w / 2 - G - 0.1, w / 2 + G + 0.1, -0.16, 0.0, 0, step * orders + 0.12, rgb(K.cap));
  return hs;
}

function lancet(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const { w, h } = f;
  if (h < 6) { deepWindow(B, F, w, h, { k: 0.5, orders: 2 }); return; } // aisle windows: round-headed, Romanesque
  // tall windows: Gothic, pointed, deep three-order reveal; twin lights with cusped heads and an oculus
  const seg = 7, k = f.twin ? 1 : 0.85;
  const hs = deepWindow(B, F, w, h, { k, orders: 3, seg, glass: f.twin ? K.glassB : K.glass });
  if (!f.twin) return;
  const mw = 0.13, tr = rgb(K.tracery);
  colonnette(B, F, 0, 0.1, 0, hs + 0.05, mw / 2, tr, rgb(K.cap));
  const sw = (w - mw) / 2;
  for (const s of [-1, 1]) {
    const c = s * (sw + mw) / 2;
    const sub = archOutline(sw, hs, { seg: 5 }).map(([a, b]) => [a + c, b]);
    const subO = archOutline(sw, hs, { seg: 5, grow: 0.07 }).map(([a, b]) => [a + c, b]);
    ring(B, F, sub, subO, 0.03, 0.17, tr, { closed: false, skip: (i) => i < 2 });
    // cusps: a small trefoil head inside each light
    const ap = hs + archRise(sw) - 0.18;
    for (const d of [-1, 1]) { const cx = c + d * sw * 0.18, cy = ap - sw * 0.28; const o0 = circleOutline(sw * 0.15, 8, cy).map(([x, y]) => [x + cx, y]); ring(B, F, o0, circleOutline(sw * 0.15 + 0.04, 8, cy).map(([x, y]) => [x + cx, y]), 0.03, 0.12, tr); }
  }
  const top = hs + archRise(sw), apex = hs + archRise(w, k);
  const rr = Math.max(0.14, Math.min((apex - top) * 0.44, sw * 0.46));
  const cy = (top + apex) / 2 - 0.04;
  ring(B, F, circleOutline(rr, 14, cy), circleOutline(rr + 0.07, 14, cy), 0.03, 0.17, tr);
  for (let q = 0; q < 4; q++) {
    const t = (q * Math.PI) / 2 + Math.PI / 4, cx = Math.cos(t) * rr * 0.45, cyy = cy + Math.sin(t) * rr * 0.45;
    const o0 = circleOutline(rr * 0.4, 8, cyy).map(([x, y]) => [x + cx, y]), o1 = circleOutline(rr * 0.4 + 0.035, 8, cyy).map(([x, y]) => [x + cx, y]);
    ring(B, F, o0, o1, 0.03, 0.12, tr);
  }
}

function buttress(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const hw = f.w / 2, d = f.d, h = f.h;
  const h1 = h * 0.58, h2 = h * 0.86;
  const col = rgb(K.stone), cap = rgb(K.cap);
  fbox(B, F, -hw - 0.08, hw + 0.08, 0, 0.9, -0.05, d + 0.12, rgb(K.stoneD));
  fbox(B, F, -hw, hw, 0.9, h1, -0.05, d, col);
  const sl = (a0, a1, y, dd, dd2, rise) => B.hexa([F(a0, y, -0.05), F(a1, y, -0.05), F(a1, y, dd), F(a0, y, dd), F(a0, y + rise, -0.05), F(a1, y + rise, -0.05), F(a1, y, dd2 + 0.001), F(a0, y, dd2 + 0.001)], cap, { sides: [false, true, true, true] });
  sl(-hw, hw, h1, d, d * 0.62, 0.45);
  fbox(B, F, -hw * 0.88, hw * 0.88, h1, h2, -0.05, d * 0.62, col);
  const c0 = F(-hw * 0.88, h2, -0.05), c1 = F(hw * 0.88, h2, -0.05), c2 = F(hw * 0.88, h2, d * 0.62), c3 = F(-hw * 0.88, h2, d * 0.62);
  const t0 = F(0, h2 + 0.9, -0.05), t1 = F(0, h2 + 0.35, d * 0.62);
  B.quad(c0, c3, t1, t0, cap); B.quad(c2, c1, t0, t1, cap); B.tri(c3, c2, t1, cap);
}

/** Ring of stone tracery around a circle (r, centre ca, cb), bar width bw, from c0 to c1. */
function tRing(B, F, ca, cb, r, bw, c0, c1, seg, col) {
  const o0 = circleOutline(r, seg).map(([x, y]) => [x + ca, y + cb]), o1 = circleOutline(r + bw, seg).map(([x, y]) => [x + ca, y + cb]);
  ring(B, F, o0, o1, c0, c1, col);
}

function rose(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const R = f.r, S = R + 0.75, seg = 40;
  const tr = rgb(K.tracery), st = rgb(K.stone);
  // stained glass: sectors in deep medieval colours (from outside: dark, faintly coloured)
  B.use('glass');
  const pal = [K.blue, K.red, K.blue, K.green, K.blue, K.amber];
  const circ = circleOutline(R, seg);
  const ctr = F(0, 0, 0.03);
  for (let i = 0; i < seg; i++) {
    const p = circ[i], q = circ[(i + 1) % seg];
    B.tri(ctr, F(p[0], p[1], 0.03), F(q[0], q[1], 0.03), rgb(pal[Math.floor(i / (seg / 16)) % pal.length], 0.9 + 0.2 * hash(i)));
  }
  B.use('molasse');
  // two mouldings round the opening, square frame, spandrels
  ring(B, F, circleOutline(R, seg), circleOutline(R + 0.26, seg), 0, 0.36, tr, { cIn: 0.03, side: rgb(K.stoneD) });
  ring(B, F, circleOutline(R + 0.26, seg), circleOutline(R + 0.5, seg), 0, 0.24, st, { side: rgb(K.stoneD) });
  for (let q = 0; q < 4; q++) {
    const sa = q < 1 || q > 2 ? 1 : -1, sb = q < 2 ? 1 : -1;
    const corner = [sa * (S - 0.22), sb * (S - 0.22)];
    const arc = [];
    for (let i = 0; i <= 10; i++) { const t = (q + i / 10) * Math.PI / 2; arc.push([Math.cos(t) * (R + 0.5), Math.sin(t) * (R + 0.5)]); }
    for (let i = 0; i < 10; i++) B.tri(F(corner[0], corner[1], 0.14), F(arc[i][0], arc[i][1], 0.14), F(arc[i + 1][0], arc[i + 1][1], 0.14), rgb(K.stone, 0.96));
    const e0 = arc[0], e1 = arc[10];
    B.tri(F(corner[0], corner[1], 0.14), F(e0[0] ? corner[0] : e0[0], e0[0] ? 0 : corner[1], 0.14), F(e0[0], e0[1], 0.14), rgb(K.stone, 0.96));
    B.tri(F(corner[0], corner[1], 0.14), F(e1[0], e1[1], 0.14), F(e1[0] ? corner[0] : e1[0], e1[0] ? 0 : corner[1], 0.14), rgb(K.stone, 0.96));
  }
  // square frame: four moulded bars
  const bar = (a0, a1, b0, b1) => fbox(B, F, a0, a1, b0, b1, 0, 0.32, tr);
  bar(-S, S, -S, -S + 0.22); bar(-S, S, S - 0.22, S); bar(-S, -S + 0.22, -S + 0.22, S - 0.22); bar(S - 0.22, S, -S + 0.22, S - 0.22);
  fbox(B, F, -S - 0.3, S + 0.3, -S - 0.3, -S, 0, 0.42, rgb(K.cap)); // string course under the frame
  // tracery: central quatrefoil in a ring, 8 medallions, 16 roundels, 8 spokes
  const c0 = 0.03, c1 = 0.22;
  const r0 = R * 0.34;
  tRing(B, F, 0, 0, r0, 0.13, c0, c1, 28, tr);
  for (let q = 0; q < 4; q++) { const t = (q * Math.PI) / 2; tRing(B, F, Math.cos(t) * R * 0.15, Math.sin(t) * R * 0.15, R * 0.15, 0.07, c0, c1 - 0.04, 16, tr); }
  for (let i = 0; i < 8; i++) {
    const t = ((i + 0.5) * Math.PI) / 4, d = R * 0.6, rr = R * 0.2;
    const cx = Math.cos(t) * d, cy = Math.sin(t) * d;
    tRing(B, F, cx, cy, rr, 0.1, c0, c1, 18, tr);
    for (let q = 0; q < 4; q++) { const u = (q * Math.PI) / 2 + t; tRing(B, F, cx + Math.cos(u) * rr * 0.42, cy + Math.sin(u) * rr * 0.42, rr * 0.4, 0.04, c0, c1 - 0.06, 10, tr); }
    // spoke between medallions
    const ts = (i * Math.PI) / 4, ca = Math.cos(ts), sa = Math.sin(ts);
    const P = (rad, off) => [ca * rad - sa * off, sa * rad + ca * off];
    const pa = P(r0 + 0.1, -0.06), pb = P(R, -0.06), pc = P(R, 0.06), pd = P(r0 + 0.1, 0.06);
    B.hexa([F(pa[0], pa[1], c0), F(pb[0], pb[1], c0), F(pc[0], pc[1], c0), F(pd[0], pd[1], c0), F(pa[0], pa[1], c1), F(pb[0], pb[1], c1), F(pc[0], pc[1], c1), F(pd[0], pd[1], c1)], tr);
  }
  for (let i = 0; i < 16; i++) {
    const t = (i * Math.PI) / 8 + Math.PI / 16, d = R * 0.895, rr = R * 0.085;
    tRing(B, F, Math.cos(t) * d, Math.sin(t) * d, rr, 0.06, c0, c1 - 0.03, 12, tr);
  }
  // Romanesque blind arcade gallery above the frame, up to the gable foot
  const g0 = S + 0.45, g1 = Math.min(S + 3.1, f.top - f.o[1] - 0.6);
  if (g1 - g0 > 1.2) {
    const half = Math.min(S + 0.4, (f.face ?? 2 * S) / 2 - 0.4), n = Math.max(4, Math.round((2 * half) / 0.95));
    const aw = (2 * half) / n;
    fbox(B, F, -half - 0.2, half + 0.2, g0 - 0.18, g0, 0, 0.34, rgb(K.cap)); // sill
    fbox(B, F, -half - 0.2, half + 0.2, g1, g1 + 0.2, 0, 0.36, rgb(K.cap));  // cornice
    const hs = g1 - g0 - aw / 2 - 0.12;
    for (let i = 0; i < n; i++) {
      const ca = -half + aw * (i + 0.5), w = aw - 0.2;
      const Fi = (a, b, c) => F(a + ca, b + g0, c);
      fan(B, Fi, archOutline(w, hs, { k: 0.5, seg: 5 }), 0.01, rgb(K.stoneD, 0.85)); // shadowed back of the niche
      ring(B, Fi, archOutline(w, hs, { k: 0.5, seg: 5 }), archOutline(w, hs, { k: 0.5, seg: 5, grow: 0.1 }), 0, 0.2, st, { closed: false, skip: (j) => j < 1, side: rgb(K.stoneD) });
    }
    for (let i = 0; i <= n; i++) colonnette(B, (a, b, c) => F(a, b + g0, c), -half + aw * i, 0.16, 0, hs, 0.06, tr, rgb(K.cap));
  }
}

function triplet(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const n = 3, span = f.w / n, w = Math.min(1.45, span - 0.95);
  fbox(B, F, -f.w / 2 - 0.1, f.w / 2 + 0.1, -0.5, -0.12, 0, 0.5, rgb(K.cap)); // shared sill / string course
  for (let i = 0; i < n; i++) {
    const ca = -f.w / 2 + span * (i + 0.5);
    deepWindow(B, (a, b, c) => F(a + ca, b, c), w, f.h, { k: 0.5, orders: 3, sill: false, glass: K.glassB });
  }
}

/** Portail peint: the neo-Gothic glazed porch screen with its pinnacle piers and gable; the painted portal inside. */
function porch(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const D = PORCH_DEPTH, fw = Math.max(f.face, f.w + 2.6), H = Math.max(6.4, f.top - f.o[1] - 0.2);
  const pw = 0.95, ai = fw / 2 - pw;               // piers outside ±ai
  const w = 2 * ai - 0.5, k = 0.78, hA = H - 0.2;   // glazed arch
  const hs = hA - archRise(w, k);
  const pale = rgb(K.pale), paleD = rgb(K.paleD);
  // ---- floor, steps, side walls, vault (the inside of the porch)
  fbox(B, F, -fw / 2, fw / 2, -0.4, 0.12, -0.05, D + 0.45, rgb(K.cap));
  fbox(B, F, -fw / 2 + 0.3, fw / 2 - 0.3, -0.4, -0.04, D + 0.45, D + 0.85, rgb(K.cap, 0.95));
  fbox(B, F, -fw / 2 + 0.6, fw / 2 - 0.6, -0.4, -0.2, D + 0.85, D + 1.25, rgb(K.cap, 0.92));
  B.quad(F(-ai, 0.12, 0), F(-ai, 0.12, D), F(-ai, hA + 0.4, D), F(-ai, hA + 0.4, 0), rgb(K.stone, 0.9));
  B.quad(F(ai, 0.12, D), F(ai, 0.12, 0), F(ai, hA + 0.4, 0), F(ai, hA + 0.4, D), rgb(K.stone, 0.9));
  B.quad(F(-ai, hA + 0.4, 0), F(-ai, hA + 0.4, D), F(ai, hA + 0.4, D), F(ai, hA + 0.4, 0), rgb(K.vault));
  // ---- painted portal on the old façade (c ≈ 0 … 0.55)
  paintedPortal(B, (a, b, c) => F(a, b + 0.12, c), Math.min(3.0, w - 1.6), Math.min(hA - 0.6, 6.0));
  // ---- the screen: piers with pinnacles, glazed arch with mullions and tracery, gable with a trefoil
  B.use('molasse');
  for (const s of [-1, 1]) {
    const a0 = s * ai, a1 = s * (ai + pw);
    const [lo, hi] = s < 0 ? [a1, a0] : [a0, a1];
    fbox(B, F, lo, hi, 0.12, H, -0.1, D + 0.35, pale);
    fbox(B, F, lo - 0.06, hi + 0.06, 0.12, 0.7, -0.1, D + 0.45, paleD); // plinth
    // engaged shafts on the pier front
    for (const da of [0.22, 0.5, 0.78]) colonnette(B, F, lo + da * (hi - lo), D + 0.38, 0.7, H - 0.3, 0.07, pale, paleD);
    // pinnacle cluster: shaft with gablets, octagonal spire, finial; two small spirelets at the front corners
    const ca = (lo + hi) / 2, top = H + 0.1;
    fbox(B, F, lo + 0.08, hi - 0.08, H, top + 1.5, 0.0, D + 0.25, pale);
    const pc = F(ca, 0, D / 2 + 0.12);
    spire(B, pc[0], pc[2], f.o[1] + top + 1.5, 3.4, 0.42, pale);
    for (const e of [lo + 0.12, hi - 0.12]) { const q = F(e, 0, D + 0.28); spire(B, q[0], q[2], f.o[1] + top, 1.9, 0.14, paleD); }
  }
  const arch = archOutline(w, hs, { k, seg: 9 });
  // glass (in front, see-through) and a deep moulded arch in pale stone
  B.use('porch');
  const Fg = (a, b, c) => F(a, b + 0.12, c);
  fan(B, Fg, arch, D + 0.02, rgb(K.porchGlass));
  B.use('molasse');
  for (let o = 0; o < 3; o++) {
    const inner = archOutline(w, hs, { k, seg: 9, grow: o * 0.12 }), outer = archOutline(w, hs, { k, seg: 9, grow: (o + 1) * 0.12 });
    ring(B, Fg, inner, outer, D - 0.05, D + 0.38 - o * 0.1, o === 1 ? paleD : pale, { closed: false, skip: (i) => i < 1, cIn: D - 0.05, side: paleD });
  }
  // mullions, transom and tracery of the glazing (thin pale bars just inside the glass)
  const bars = (a0, a1, b0, b1) => fbox(B, Fg, a0, a1, b0, b1, D - 0.06, D + 0.0, paleD);
  for (const m of [-w / 6, w / 6]) bars(m - 0.045, m + 0.045, 0, hs + 0.2);
  bars(-w / 2, w / 2, 2.55, 2.65);
  for (let l = 0; l < 3; l++) {
    const cx = -w / 3 + (l * w) / 3, sw = w / 3 - 0.09;
    const sub = archOutline(sw, hs - 0.1, { k: 0.6, seg: 5 }).map(([a, b]) => [a + cx, b]);
    const subO = archOutline(sw, hs - 0.1, { k: 0.6, seg: 5, grow: 0.05 }).map(([a, b]) => [a + cx, b]);
    ring(B, Fg, sub, subO, D - 0.06, D, paleD, { closed: false, skip: (i) => i < 2 });
  }
  const tc = hs + archRise(w, k) * 0.55;
  for (const [dx, dy, rr] of [[0, 0.32, 0.36], [-0.42, -0.2, 0.36], [0.42, -0.2, 0.36]]) tRing(B, Fg, dx * w / 2.4, tc + dy, rr * w / 5, 0.05, D - 0.06, D, 14, paleD);
  // the doors in the screen (dark oak, glazed upper half reads as glass already)
  B.use('paint');
  fbox(B, Fg, -w / 6 + 0.05, w / 6 - 0.05, 0, 2.5, D - 0.09, D - 0.06, rgb(K.door));
  B.use('molasse');
  // gable (wimperg): crocketed rakes, trefoil, finial; the tympanum panel behind it
  const gw = w / 2 + 0.55, gb = hA - 0.5, ga = gb + gw * 1.25;
  const Fp = (a, b, c) => F(a, b + 0.12, c);
  const panel = [[-gw, gb], [gw, gb], [0, ga]];
  B.tri(Fp(panel[0][0], panel[0][1], D + 0.12), Fp(panel[1][0], panel[1][1], D + 0.12), Fp(panel[2][0], panel[2][1], D + 0.12), rgb(K.pale, 0.95));
  B.tri(Fp(panel[0][0], panel[0][1], -0.1), Fp(panel[2][0], panel[2][1], -0.1), Fp(panel[1][0], panel[1][1], -0.1), rgb(K.pale, 0.95));
  B.quad(Fp(-gw, gb, -0.1), Fp(gw, gb, -0.1), Fp(gw, gb, D + 0.12), Fp(-gw, gb, D + 0.12), paleD);
  const rake = (x0, y0, x1, y1) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), nx = (-dy / l) * 0.26, ny = (dx / l) * 0.26;
    B.hexa([Fp(x0, y0, -0.1), Fp(x1, y1, -0.1), Fp(x1, y1, D + 0.32), Fp(x0, y0, D + 0.32), Fp(x0 + nx, y0 + ny, -0.1), Fp(x1 + nx, y1 + ny, -0.1), Fp(x1 + nx, y1 + ny, D + 0.32), Fp(x0 + nx, y0 + ny, D + 0.32)], pale);
    const nC = Math.floor(l / 0.62);
    for (let i = 1; i < nC; i++) { // crockets
      const t = i / nC, px = x0 + dx * t + nx * 1.1, py = y0 + dy * t + ny * 1.1;
      fbox(B, Fp, px - 0.09, px + 0.09, py - 0.06, py + 0.16, D + 0.1, D + 0.36, paleD);
    }
  };
  rake(-gw - 0.1, gb - 0.15, 0, ga); rake(0, ga, gw + 0.1, gb - 0.15);
  const fin = Fp(0, ga + 0.2, D / 2 + 0.1);
  spire(B, fin[0], fin[2], fin[1] - 0.1, 1.3, 0.16, pale);
  const tcy = gb + (ga - gb) * 0.36, tr0 = gw * 0.2;
  for (const [dx, dy] of [[0, tr0 * 0.62], [-tr0 * 0.6, -tr0 * 0.35], [tr0 * 0.6, -tr0 * 0.35]]) {
    fan(B, Fp, circleOutline(tr0 * 0.62, 12, tcy + dy).map(([x, y]) => [x + dx, y]), D + 0.14, rgb(K.paleD, 0.8));
    tRing(B, Fp, dx, tcy + dy, tr0 * 0.62, 0.07, D + 0.12, D + 0.26, 12, pale);
  }
}

/** Octagonal stone spire with a finial, base centre (x, y, z). */
function spire(B, x, z, y, h, r, col) {
  cyl(B, x, z, y, y + h, r, 0.02, 8, col, { cap: false });
  cyl(B, x, z, y - 0.12, y, r * 1.18, r * 1.18, 8, col);
  // crockets: four small knobs up the spire, the finial
  for (let i = 1; i <= 3; i++) {
    const t = i / 4.2, rr = r * (1 - t) + 0.05, yy = y + h * t;
    for (let q = 0; q < 4; q++) { const a = (q * Math.PI) / 2 + Math.PI / 8; obox(B, x + Math.cos(a) * rr, z + Math.sin(a) * rr, yy - 0.05, yy + 0.07, 0.05, 0.05, a, col); }
  }
  cyl(B, x, z, y + h - 0.05, y + h + 0.16, 0.08, 0.02, 6, col);
}

/** Lausanne's painted portal (c. 1220): column figures, painted archivolts and tympanum, doors, trumeau. */
function paintedPortal(B, F, dw, dh) {
  const k = 0.62, hs = dh - archRise(dw, k);
  const P = (hex, m = 1) => rgb(hex, m * 0.78); // faded, in the porch's shade
  B.use('paint');
  // doors and lintel
  fbox(B, F, -dw / 2, dw / 2, 0, 3.0, 0.0, 0.05, P(K.door));
  fbox(B, F, -dw / 2 - 0.1, dw / 2 + 0.1, 3.0, 3.35, 0.0, 0.2, P(K.pCream, 0.9));
  // tympanum: Christ in majesty among angels on a blue ground
  const ty = archOutline(dw, hs, { k, seg: 8 }).filter(([, b]) => b >= hs - 0.001);
  fan(B, F, [[dw / 2, 3.35], ...ty, [-dw / 2, 3.35]], 0.04, P(K.pBlue, 0.85));
  const fig = (a, b, s, robe, mantle) => {
    fbox(B, F, a - 0.16 * s, a + 0.16 * s, b, b + 0.75 * s, 0.05, 0.22, P(robe));
    fbox(B, F, a - 0.19 * s, a + 0.19 * s, b + 0.35 * s, b + 0.7 * s, 0.06, 0.25, P(mantle, 0.92));
    fbox(B, F, a - 0.08 * s, a + 0.08 * s, b + 0.75 * s, b + 0.95 * s, 0.07, 0.24, P(K.pSkin));
  };
  const tyTop = hs + archRise(dw, k);
  fig(0, 3.45, Math.min(1.6, (tyTop - 3.5) / 1.0), K.pCream, K.pRed);
  for (const s of [-1, 1]) { fig(s * dw * 0.27, 3.45, 0.85, K.pGreen, K.pOchre); fig(s * dw * 0.41, 3.45, 0.6, K.pRed, K.pBlue); }
  // trumeau with a figure
  fbox(B, F, -0.14, 0.14, 0, 3.0, 0.05, 0.3, P(K.pCream, 0.85));
  fig(0, 1.0, 1.85, K.pBlue, K.pRed);
  // archivolts: three orders of painted voussoirs (figures in niches, alternating colours)
  const ords = [[K.pRed, K.pCream], [K.pGreen, K.pOchre], [K.pBlue, K.pCream]];
  for (let o = 0; o < 3; o++) {
    const g0 = o * 0.26, g1 = g0 + 0.24;
    const inner = archOutline(dw, hs, { k, seg: 9, grow: g0 }), outer = archOutline(dw, hs, { k, seg: 9, grow: g1 });
    const c1 = 0.55 - o * 0.12;
    for (let i = 1; i < inner.length - 1; i++) {
      const j = i + 1;
      const col = P(ords[o][i % 2], 0.85 + 0.15 * hash(i + o * 7));
      ring(B, F, [inner[i], inner[j]], [outer[i], outer[j]], 0, c1, col, { closed: false });
    }
  }
  // jamb statues: three per side on corbels under small canopies (prophets and apostles), painted robes
  const robes = [K.pRed, K.pBlue, K.pGreen, K.pOchre, K.pCream, K.pRed];
  B.use('paint');
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const a = s * (dw / 2 + 0.25 + i * 0.42), c = 0.5 - i * 0.1;
    const base = F(a, 0, c), robe = robes[(i + (s > 0 ? 3 : 0)) % robes.length];
    const y0 = base[1];
    B.use('molasse');
    fbox(B, F, a - 0.2, a + 0.2, 0, 1.1, c - 0.2, c + 0.15, rgb(K.stoneD)); // socle
    B.use('paint');
    cyl(B, base[0], base[2], y0 + 1.1, y0 + 2.55, 0.17, 0.14, 12, P(robe, 0.9));
    cyl(B, base[0], base[2], y0 + 1.6, y0 + 2.5, 0.19, 0.16, 12, P(robes[(i + 2) % robes.length], 0.82), { cap: false });
    cyl(B, base[0], base[2], y0 + 2.55, y0 + 2.82, 0.1, 0.09, 10, P(K.pSkin));
    fbox(B, F, a - 0.24, a + 0.24, 2.9, 3.15, c - 0.2, c + 0.2, P(K.pGold, 0.9)); // canopy
  }
  B.use('molasse');
}

function pinnacle(B, f) {
  // turret caps of the towers: a crocketed spirelet (where the LOD2 cap is low) and a finial on the apex
  const [x, y, z] = f.o;
  const col = rgb(K.stone);
  if (f.cone < 3.2) spire(B, x, z, y - 0.15, 3.6, Math.min(0.62, f.r * 0.9), col);
  else spire(B, x, z, y - 0.25, 1.4, 0.16, col);
}

function band(B, f) {
  const n = [f.n[0], 0, f.n[1]];
  const o = (p, c, dy) => [p[0] + n[0] * c, p[1] + dy, p[2] + n[2] * c];
  B.hexa([o(f.a, 0, 0), o(f.b, 0, 0), o(f.b, 0.18, 0), o(f.a, 0.18, 0), o(f.a, 0, 0.22), o(f.b, 0, 0.22), o(f.b, 0.12, 0.22), o(f.a, 0.12, 0.22)], rgb(K.stone), { bottom: true });
}

// ------------------------------------------------------------------ Fontaine de la Justice
const J = { basin: '#a39c88', basinD: '#8b8472', water: '#1f2b2c', column: '#aea592', gold: '#b08a3c', red: '#8f3328', blue: '#34507f', skin: '#c9a184', white: '#ddd6c6', dark: '#3b3631' };

/** Fountain base height: same rule as the props layer (highest ground under the basin, at most +0.3). */
export function fountainBase(f, hf) {
  let y = hf.getHeight(f.x, f.z);
  const r = f.r;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, hf.getHeight(f.x + dx * r, f.z + dz * r)));
  return y;
}

export function buildFountain(f, hf) {
  const B = new Builder('stone');
  const y = fountainBase(f, hf);
  const { x, z } = f;
  const R = FOUNTAIN.basinR, rim = FOUNTAIN.rimH;
  // octagonal basin: wall, rim, water
  const oct = (r) => { const p = []; for (let i = 0; i < 8; i++) { const t = (i + 0.5) * Math.PI / 4; p.push([x + r * Math.cos(t), z + r * Math.sin(t)]); } return p; };
  const o0 = oct(R), o1 = oct(R - 0.28), oRim = oct(R + 0.06);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    B.quad([o0[i][0], y - 0.6, o0[i][1]], [o0[j][0], y - 0.6, o0[j][1]], [o0[j][0], y + rim - 0.12, o0[j][1]], [o0[i][0], y + rim - 0.12, o0[i][1]], rgb(J.basin, i % 2 ? 1 : 0.94));
    // rim slab (slightly proud)
    B.hexa([[oRim[i][0], y + rim - 0.12, oRim[i][1]], [oRim[j][0], y + rim - 0.12, oRim[j][1]], [o1[j][0], y + rim - 0.12, o1[j][1]], [o1[i][0], y + rim - 0.12, o1[i][1]],
      [oRim[i][0], y + rim, oRim[i][1]], [oRim[j][0], y + rim, oRim[j][1]], [o1[j][0], y + rim, o1[j][1]], [o1[i][0], y + rim, o1[i][1]]], rgb(J.basin, 1.08));
    // inner wall to the water
    B.quad([o1[i][0], y + rim - 0.2, o1[i][1]], [o1[j][0], y + rim - 0.2, o1[j][1]], [o1[j][0], y + rim, o1[j][1]], [o1[i][0], y + rim, o1[i][1]], rgb(J.basinD));
    B.use('glass');
    B.tri([x, y + rim - 0.2, z], [o1[j][0], y + rim - 0.2, o1[j][1]], [o1[i][0], y + rim - 0.2, o1[i][1]], rgb(J.water));
    B.use('stone');
  }
  // square pedestal with spouts (encloses the props layer's generic column)
  const P = FOUNTAIN.pedestal;
  obox(B, x, z, y, y + 0.35, P + 0.1, P + 0.1, Math.PI / 4, rgb(J.basinD));
  obox(B, x, z, y + 0.35, y + 2.3, P, P, Math.PI / 4, rgb(J.column));
  obox(B, x, z, y + 2.3, y + 2.5, P + 0.1, P + 0.1, Math.PI / 4, rgb(J.basinD));
  for (let i = 0; i < 4; i++) {
    const t = Math.PI / 4 + (i * Math.PI) / 2, cx = x + Math.cos(t) * (P + 0.05), cz = z + Math.sin(t) * (P + 0.05);
    B.use('paint');
    obox(B, cx + Math.cos(t) * 0.2, cz + Math.sin(t) * 0.2, y + 1.15, y + 1.22, 0.25, 0.03, t, rgb(J.gold)); // spout
    // water jet (thin falling stream)
    B.use('glass');
    const sx = cx + Math.cos(t) * 0.45, sz = cz + Math.sin(t) * 0.45;
    cyl(B, sx + Math.cos(t) * 0.15, sz + Math.sin(t) * 0.15, y + rim - 0.2, y + 1.15, 0.035, 0.03, 8, rgb('#9fb4b8'), { cap: false });
    B.use('stone');
  }
  // column: base, shaft, capital
  const c0 = y + 2.5, c1 = y + FOUNTAIN.columnTop;
  cyl(B, x, z, c0, c0 + 0.25, 0.42, 0.36, 24, rgb(J.column));
  cyl(B, x, z, c0 + 0.25, c1 - 0.35, 0.3, 0.26, 24, rgb(J.column, 1.04));
  B.use('paint');
  cyl(B, x, z, c1 - 0.35, c1 - 0.15, 0.27, 0.42, 24, rgb(J.gold, 0.85));
  B.use('stone');
  obox(B, x, z, c1 - 0.15, c1, 0.46, 0.46, 0.0, rgb(J.basin));
  B.use('paint');
  // Justice: painted statue facing south-west (towards the square)
  const h = -0.65; // heading of her front (radians clockwise from north); dir = (sin h, −cos h)
  const fx = Math.sin(h), fz = -Math.cos(h), rx = Math.cos(h), rz = Math.sin(h);
  const S = (a, b, yy) => [x + rx * a + fx * b, yy, z + rz * a + fz * b];
  const base = c1;
  // robe (red), flaring skirt
  const skirt = (y0, y1, r0, r1, col) => {
    const seg = 8;
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, b = ((i + 1) / seg) * Math.PI * 2;
      B.quad(S(Math.cos(a) * r0, Math.sin(a) * r0 * 0.8, y0), S(Math.cos(b) * r0, Math.sin(b) * r0 * 0.8, y0), S(Math.cos(b) * r1, Math.sin(b) * r1 * 0.8, y1), S(Math.cos(a) * r1, Math.sin(a) * r1 * 0.8, y1), col);
    }
  };
  skirt(base, base + 0.9, 0.34, 0.24, rgb(J.red));
  skirt(base + 0.9, base + 1.35, 0.24, 0.2, rgb(J.red, 0.92));
  // blue mantle over the shoulders and back
  skirt(base + 0.35, base + 1.38, 0.36, 0.25, rgb(J.blue));
  // gold belt
  skirt(base + 0.88, base + 0.95, 0.245, 0.245, rgb(J.gold));
  // head + crown
  const hc = S(0, 0.02, base + 1.52);
  cyl(B, hc[0], hc[2], base + 1.38, base + 1.44, 0.07, 0.07, 6, rgb(J.skin));
  cyl(B, hc[0], hc[2], base + 1.44, base + 1.62, 0.11, 0.1, 8, rgb(J.skin));
  cyl(B, hc[0], hc[2], base + 1.62, base + 1.7, 0.1, 0.03, 8, rgb('#5a3a22'));
  cyl(B, hc[0], hc[2], base + 1.6, base + 1.7, 0.115, 0.12, 8, rgb(J.gold), { cap: false });
  // right arm raised with the sword (blade up), left arm holding the scales
  const arm = (a0, b0, y0, a1, b1, y1, r, col) => {
    const p = S(a0, b0, y0), q = S(a1, b1, y1);
    const dx = q[0] - p[0], dz = q[2] - p[2], dy = q[1] - p[1];
    const hd = Math.atan2(dz, dx);
    // a thin box from p to q
    const L = Math.hypot(dx, dy, dz);
    const ux = dx / L, uy = dy / L, uz = dz / L;
    const sx = -Math.sin(hd) * r, sz = Math.cos(hd) * r;
    const v = (pt, s1, s2) => [pt[0] + sx * s1, pt[1] + r * s2, pt[2] + sz * s1];
    void ux; void uy; void uz;
    B.hexa([v(p, -1, -1), v(p, 1, -1), v(q, 1, -1), v(q, -1, -1), v(p, -1, 1), v(p, 1, 1), v(q, 1, 1), v(q, -1, 1)], col, { bottom: true });
  };
  arm(0.24, 0, base + 1.3, 0.38, 0.1, base + 1.05, 0.055, rgb(J.red, 0.9));   // right upper arm, down-out
  arm(0.38, 0.1, base + 1.05, 0.4, 0.3, base + 1.12, 0.05, rgb(J.skin));       // forearm forward
  arm(0.4, 0.3, base + 1.08, 0.4, 0.34, base + 1.95, 0.025, rgb('#d9dde0'));   // sword blade, up
  arm(0.32, 0.3, base + 1.12, 0.48, 0.3, base + 1.12, 0.03, rgb(J.gold));      // cross-guard
  arm(-0.24, 0, base + 1.3, -0.4, 0.05, base + 1.32, 0.055, rgb(J.blue));      // left arm out
  arm(-0.4, 0.05, base + 1.32, -0.55, 0.12, base + 1.45, 0.045, rgb(J.skin));  // raised forearm
  // scales: beam + two pans on chains
  const sc = S(-0.58, 0.12, base + 1.5);
  obox(B, sc[0], sc[2], base + 1.48, base + 1.52, 0.24, 0.015, -h, rgb(J.gold));
  for (const s of [-1, 1]) {
    const pc = S(-0.58 + s * 0.22, 0.12, 0);
    obox(B, pc[0], pc[2], base + 1.22, base + 1.48, 0.006, 0.006, 0, rgb(J.dark));
    cyl(B, pc[0], pc[2], base + 1.18, base + 1.23, 0.04, 0.09, 8, rgb(J.gold));
  }
  B.use('stone');
  return { builder: B, y };
}
