// Hero model builders (Node-safe; return triangle soups, see geom.js). index.js turns them into meshes.
import { Builder, rgb, cyl, obox } from './geom.js';
import { stairTreads, RISE } from './profile.js';
import { parapetPoints, PARAPET_H } from './parapets.js';
import { stairLayout } from './colliders.js';
import { sectionOf, eaveAt } from './roof.js';
import { STAIR_W, POST_OFFSET } from './layout.js';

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
      B.use('paint');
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

// ------------------------------------------------------------------ terrace parapets
// Weathered molasse of the cathedral terrace and the Esplanade du Château (the church itself: cathedral.js).
const K = { stone: '#a59c83', cap: '#988f78' };

/** Terrace parapet: coursed molasse wall from below the drop to 0.95 m above the terrace, moulded coping. */
function parapet(B, p) {
  const P = parapetPoints(p);
  const T = 0.22;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const ya = a.y + PARAPET_H, yb = b.y + PARAPET_H, ba = a.low - 0.35, bb = b.low - 0.35;
    const c = (q, s, y) => [q.x + nx * s, y, q.z + nz * s];
    B.use('ashlar');
    B.hexa([c(a, -T, ba), c(b, -T, bb), c(b, T, bb), c(a, T, ba), c(a, -T, ya - 0.12), c(b, -T, yb - 0.12), c(b, T, yb - 0.12), c(a, T, ya - 0.12)], rgb(K.stone, 0.95 + 0.06 * hash(i)));
    B.use('molasse');
    B.hexa([c(a, -T - 0.05, ya - 0.12), c(b, -T - 0.05, yb - 0.12), c(b, T + 0.05, yb - 0.12), c(a, T + 0.05, ya - 0.12), c(a, -T, ya), c(b, -T, yb), c(b, T, yb), c(a, T, ya)], rgb(K.cap), { bottom: true });
  }
}

export function buildParapets(parapets = []) {
  const B = new Builder('ashlar');
  for (const p of parapets) parapet(B, p);
  return { builder: B, count: parapets.length };
}

// ------------------------------------------------------------------ Fontaine de la Justice
// After the photos (palud-1/2): a low octagonal basin of weathered grey stone on a round paved platform, a bed of
// red geraniums round the grey stone pillar, four wrought-iron arms with spouts, then the painted column (green
// acanthus foot, red shaft with gold garlands, green capital) and the painted Justice (blue gown, gold bodice,
// white sleeves, raised sword, scales). Real albedo, slightly faded paint.
const J = {
  plat: '#9b968b', kerb: '#a8a397', plinth: '#77736a', basin: '#8e8a7f', rim: '#a19c90', water: '#1b2426',
  pillar: '#a29d91', iron: '#1f1d1b', soil: '#3a2e24', leaf: '#33502a', leafB: '#40602f',
  bloom: ['#b3141c', '#c4212a', '#9e1119', '#c8333a'],
  green: '#3d6a42', greenB: '#4f8350', red: '#a12a21', gold: '#c09a44', goldD: '#9c7a32',
  blue: '#3f5f9c', bodice: '#d0a543', white: '#e4ded0', skin: '#d1a88a', hair: '#7a5a34', steel: '#c9cdd0', dark: '#3b3631',
};
const FOUNTAIN_HEADING = 1.4; // Justice faces east, towards the Escaliers (photo palud-1 sees her front from there)

/** Fountain base height: same rule as the props layer (highest ground under the basin, at most +0.3). */
export function fountainBase(f, hf) {
  let y = hf.getHeight(f.x, f.z);
  const r = f.r;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, hf.getHeight(f.x + dx * r, f.z + dz * r)));
  return y;
}

/** Thin square rod from a to b (half thickness r). */
function rod(B, a, b, r, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
  let sx = -dz, sy = 0, sz = dx;
  if (Math.hypot(sx, sz) < 1e-3 * l) { sx = 1; sz = 0; }
  const sl = Math.hypot(sx, sy, sz);
  strut(B, a, b, [sx / sl, sy / sl, sz / sl], r, r, col);
}

/** Small octahedron (a geranium bloom cluster). */
function blob(B, x, y, z, r, col) {
  const P = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]];
  const T = [x, y + r * 0.8, z], D = [x, y - r * 0.6, z];
  for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; B.tri(p, q, T, col); B.tri(q, p, D, col); }
}

/**
 * Water jet: a thin tube along a parabola from p0 (horizontal direction d, horizontal speed v m/s) down to the
 * water at yEnd. UV v runs along the stream (the water material scrolls it), u around.
 */
function jet(B, p0, d, v, yEnd) {
  const g = 9.81, drop = p0[1] - yEnd, T = Math.sqrt((2 * Math.max(0.05, drop)) / g), n = 10, m = 6;
  const uv = new Map();
  const ring = [];
  let len = 0, prev = null;
  for (let i = 0; i <= n; i++) {
    const t = (T * i) / n, cx = p0[0] + d[0] * v * t, cz = p0[2] + d[1] * v * t, cy = p0[1] - 0.5 * g * t * t;
    if (prev) len += Math.hypot(cx - prev[0], cy - prev[1], cz - prev[2]);
    prev = [cx, cy, cz];
    const r = 0.022 + 0.012 * (i / n); // the stream thickens as it falls
    const pts = [];
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2;
      const q = [cx - d[1] * Math.cos(a) * r, cy + Math.sin(a) * r, cz + d[0] * Math.cos(a) * r];
      uv.set(q, [k / m, len * 2]);
      pts.push(q);
    }
    ring.push(pts);
  }
  B.uvp = (q) => uv.get(q) ?? [0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const k2 = (k + 1) % m;
    B.quad(ring[i][k], ring[i][k2], ring[i + 1][k2], ring[i + 1][k], rgb('#c4d6da'));
  }
  B.uvp = null;
}

export function buildFountain(f, hf) {
  const B = new Builder('stone');
  const { x, z } = f;
  const R = f.r, N = 8;
  const hd = FOUNTAIN_HEADING;
  // The square slopes ~10 % and the heightfield carries a LiDAR hump under the basin. The basin stands on a
  // low octagonal stone plinth only 0.3 m wider than the basin, its top level with the paving on the uphill
  // side; where the paving falls away by more than ~0.25 m one octagonal step takes up the rest.
  const ringH = (r) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2, g = hf.getHeight(x + Math.cos(t) * r, z + Math.sin(t) * r); lo = Math.min(lo, g); hi = Math.max(hi, g); } return [lo, hi]; };
  const RP = R + 0.3, RS = R + 0.62;
  const [, high] = ringH(RP + 0.1);
  const [low] = ringH(RS + 0.1);
  const yp = high + 0.04, y = yp;
  // ---- octagonal basin, one face towards Justice's front
  const poly = (r) => { const p = []; for (let i = 0; i < N; i++) { const t = hd - Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / N; p.push([x + r * Math.cos(t), z + r * Math.sin(t)]); } return p; };
  const ring8 = (rIn, rOut, y0, y1, col, top = col) => {
    const a = poly(rOut), b = rIn > 0 ? poly(rIn) : null;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      B.quad([a[j][0], y0, a[j][1]], [a[i][0], y0, a[i][1]], [a[i][0], y1, a[i][1]], [a[j][0], y1, a[j][1]], col);
      if (b) {
        B.quad([b[i][0], y0, b[i][1]], [b[j][0], y0, b[j][1]], [b[j][0], y1, b[j][1]], [b[i][0], y1, b[i][1]], col);
        B.quad([a[i][0], y1, a[i][1]], [b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], [a[j][0], y1, a[j][1]], top);
      }
    }
  };
  const slab = (r, y0, y1, col, top) => {
    ring8(0, r, y0, y1, col);
    const a = poly(r);
    for (let i = 1; i + 1 < N; i++) B.tri([a[0][0], y1, a[0][1]], [a[i + 1][0], y1, a[i + 1][1]], [a[i][0], y1, a[i][1]], top);
  };
  if (yp - low > 0.25) slab(RS, low - 0.4, (yp + low) / 2, rgb(J.kerb, 0.97), rgb(J.plat, 0.98));
  slab(RP, low - 0.4, yp, rgb(J.kerb), rgb(J.plat));
  const yw = yp + 0.5, yr = yp + 0.62, yt = yp + 0.74;
  ring8(R - 0.2, R + 0.07, yp - 0.05, yp + 0.16, rgb(J.plinth));           // plinth
  ring8(R - 0.2, R, yp + 0.16, yr, rgb(J.basin));                          // wall
  ring8(R - 0.26, R + 0.05, yr, yt, rgb(J.rim), rgb(J.rim, 1.04));          // rim slab
  // corner pilasters (slightly proud strips at each corner of the wall)
  const corners = poly(R + 0.025);
  for (let i = 0; i < N; i++) obox(B, corners[i][0], corners[i][1], yp + 0.16, yr, 0.09, 0.05, hd - Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / N, rgb(J.basin, 0.92));
  B.use('glass');
  const w = poly(R - 0.2);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; B.tri([x, yw, z], [w[j][0], yw, w[j][1]], [w[i][0], yw, w[i][1]], rgb(J.water)); }
  // ---- geranium bed round the pillar (summer)
  B.use('stone');
  const rb0 = 0.42, rb1 = 1.5;
  cyl(B, x, z, yw - 0.1, yw + 0.22, rb1, rb1, 28, rgb(J.basin, 0.95), { cap: false });
  B.use('paint');
  const seg = 28;
  for (let i = 0; i < seg; i++) {
    const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (r, t, yy) => [x + r * Math.cos(t), yy, z + r * Math.sin(t)];
    B.quad(p(rb1, t1, yw + 0.24), p(rb1, t0, yw + 0.24), p((rb0 + rb1) / 2, t0, yw + 0.5), p((rb0 + rb1) / 2, t1, yw + 0.5), rgb(i % 2 ? J.leaf : J.leafB));
    B.quad(p((rb0 + rb1) / 2, t1, yw + 0.5), p((rb0 + rb1) / 2, t0, yw + 0.5), p(rb0, t0, yw + 0.4), p(rb0, t1, yw + 0.4), rgb(i % 2 ? J.leafB : J.leaf));
  }
  let k = 0;
  for (let r = rb0 + 0.08; r < rb1 - 0.04; r += 0.12) {
    const n = Math.floor((2 * Math.PI * r) / 0.12);
    for (let i = 0; i < n; i++) {
      const t = ((i + hash(k) * 0.6) / n) * Math.PI * 2, rr = r + (hash(k + 3) - 0.5) * 0.08;
      const mound = yw + 0.24 + 0.26 * (1 - Math.abs((rr - (rb0 + rb1) / 2) / ((rb1 - rb0) / 2)));
      blob(B, x + rr * Math.cos(t), mound + 0.03 + hash(k + 5) * 0.12, z + rr * Math.sin(t), 0.045 + 0.035 * hash(k + 7), rgb(J.bloom[k % 4], 0.9 + 0.2 * hash(k + 9)));
      k++;
    }
  }
  // ---- grey stone pillar
  B.use('stone');
  const y0 = yw - 0.1, yc = yp + 2.7;
  cyl(B, x, z, y0, y0 + 0.9, 0.42, 0.4, 24, rgb(J.pillar, 0.95));
  cyl(B, x, z, y0 + 0.9, y0 + 1.0, 0.4, 0.32, 24, rgb(J.pillar));
  cyl(B, x, z, y0 + 1.0, yc - 0.18, 0.3, 0.29, 24, rgb(J.pillar));
  cyl(B, x, z, yc - 0.18, yc, 0.29, 0.38, 24, rgb(J.pillar, 1.03));
  // ---- wrought-iron arms with scrolls and spouts (four, diagonal to her front)
  B.use('paint');
  const iron = rgb(J.iron);
  for (let q = 0; q < 4; q++) {
    const t = hd - Math.PI / 2 + Math.PI / 4 + (q * Math.PI) / 2, c = Math.cos(t), s = Math.sin(t);
    const P = (r, yy) => [x + c * r, yy, z + s * r];
    const ya = yp + 1.75;
    rod(B, P(0.3, ya), P(1.55, ya), 0.022, iron);
    rod(B, P(0.3, ya + 0.55), P(1.0, ya + 0.02), 0.018, iron); // stay
    // scroll at the end and a smaller one under the bar
    for (const [rc, yc0, sc, turns] of [[1.38, ya + 0.17, 0.17, 1.6], [0.75, ya - 0.13, 0.12, 1.3]]) {
      let prev = null;
      for (let i = 0; i <= 14; i++) {
        const u = (i / 14) * turns * Math.PI * 2, rad = sc * (1 - (i / 14) * 0.75);
        const pt = P(rc + Math.sin(u) * rad, yc0 - Math.cos(u) * rad);
        if (prev) rod(B, prev, pt, 0.016, iron);
        prev = pt;
      }
    }
    // bronze spout along the arm, its mouth turned down over the water, and the arcing jet (animated water)
    const ys = yp + 1.42;
    rod(B, P(0.28, ys), P(1.62, ys), 0.028, rgb(J.goldD));
    rod(B, P(1.62, ys + 0.02), P(1.7, ys - 0.1), 0.03, rgb(J.goldD));
    B.use('water');
    jet(B, P(1.72, ys - 0.12), [c, s], 0.75, yw);
    B.use('paint');
  }
  // ---- painted column: acanthus foot, red shaft with gold garlands, green capital
  B.use('paint');
  const P2 = (hex, m = 1) => rgb(hex, m);
  cyl(B, x, z, yc, yc + 0.75, 0.31, 0.22, 24, P2(J.green));
  for (let i = 0; i < 10; i++) { // acanthus leaves: tongues curling out
    const t = (i / 10) * Math.PI * 2 + 0.3, c = Math.cos(t), s = Math.sin(t), tc = -s, ts = c;
    const L = (r, dy, o) => [x + c * r + tc * o, yc + dy, z + s * r + ts * o];
    B.quad(L(0.31, 0.05, -0.1), L(0.31, 0.05, 0.1), L(0.33, 0.52, 0.07), L(0.33, 0.52, -0.07), P2(J.greenB));
    B.tri(L(0.33, 0.52, -0.07), L(0.33, 0.52, 0.07), L(0.42, 0.68, 0), P2(J.gold));
  }
  cyl(B, x, z, yc + 0.75, yc + 0.83, 0.24, 0.24, 24, P2(J.gold));
  cyl(B, x, z, yc + 0.83, yc + 2.0, 0.2, 0.19, 24, P2(J.red), { cap: false });
  for (const yb of [yc + 1.08, yc + 1.82]) cyl(B, x, z, yb, yb + 0.05, 0.205, 0.205, 24, P2(J.gold), { cap: false });
  cyl(B, x, z, yc + 1.5, yc + 1.6, 0.205, 0.205, 24, P2(J.green), { cap: false });
  for (let i = 0; i < 8; i++) { // garland swags and rosettes
    const t = (i / 8) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    const tn = ((i + 1) / 8) * Math.PI * 2;
    for (let u = 0; u < 4; u++) {
      const a0 = t + ((tn - t) * u) / 4, a1 = t + ((tn - t) * (u + 1)) / 4, sag = (v) => 0.16 * Math.sin((v / 4) * Math.PI);
      rod(B, [x + Math.cos(a0) * 0.215, yc + 1.42 - sag(u), z + Math.sin(a0) * 0.215], [x + Math.cos(a1) * 0.215, yc + 1.42 - sag(u + 1), z + Math.sin(a1) * 0.215], 0.018, P2(J.gold));
    }
    blob(B, x + c * 0.215, yc + 1.7, z + s * 0.215, 0.04, P2(J.gold));
  }
  cyl(B, x, z, yc + 2.0, yc + 2.07, 0.22, 0.22, 24, P2(J.gold));
  cyl(B, x, z, yc + 2.07, yc + 2.42, 0.2, 0.36, 24, P2(J.green));
  cyl(B, x, z, yc + 2.42, yc + 2.48, 0.38, 0.38, 24, P2(J.gold));
  obox(B, x, z, yc + 2.48, yc + 2.62, 0.4, 0.4, -hd, P2(J.greenB, 0.9));
  // ---- Justice (≈ 1.9 m), facing FOUNTAIN_HEADING
  const fx = Math.sin(hd), fz = -Math.cos(hd), rx = Math.cos(hd), rz = Math.sin(hd);
  const SC = 1.22; // she is about 2.3 m tall, a quarter of the whole fountain
  const S = (a, b, yy) => [x + (rx * a + fx * b) * SC, yy, z + (rz * a + fz * b) * SC];
  const base = yc + 2.62;
  // a small kneeling figure at her feet (front left)
  const kf = S(-0.2, 0.24, 0);
  cyl(B, kf[0], kf[2], base, base + 0.32 * SC, 0.11, 0.08, 12, P2(J.red));
  cyl(B, kf[0], kf[2], base + 0.32 * SC, base + 0.44 * SC, 0.06, 0.055, 12, P2(J.skin));
  // gown: elliptical lathe (front a little flatter), gold hem
  const gown = (y0, y1, r0, r1, col, seg2 = 20) => {
    for (let i = 0; i < seg2; i++) {
      const a = (i / seg2) * Math.PI * 2, b = ((i + 1) / seg2) * Math.PI * 2;
      const E = (r, t, yy) => S(Math.cos(t) * r, Math.sin(t) * r * 0.82, yy); // S scales by SC
      const cx2 = (S(0, 0, 0));
      B.np = (p) => { const dx = p[0] - cx2[0], dz = p[2] - cx2[2], l = Math.hypot(dx, dz) || 1; return [dx / l, 0.15, dz / l]; };
      B.quad(E(r0, b, y0), E(r0, a, y0), E(r1, a, y1), E(r1, b, y1), col);
      B.np = null;
    }
  };
  gown(base, base + 0.08 * SC, 0.4, 0.39, P2(J.gold));
  gown(base + 0.08 * SC, base + 1.05 * SC, 0.39, 0.23, P2(J.blue));
  gown(base + 1.05 * SC, base + 1.12 * SC, 0.235, 0.235, P2(J.goldD));
  gown(base + 1.12 * SC, base + 1.45 * SC, 0.22, 0.25, P2(J.bodice));
  gown(base + 1.45 * SC, base + 1.53 * SC, 0.25, 0.12, P2(J.white));
  // head, hair, small crown
  const hc = S(0, 0.01, 0);
  cyl(B, hc[0], hc[2], base + 1.5 * SC, base + 1.58 * SC, 0.07, 0.07, 12, P2(J.skin), { cap: false });
  cyl(B, hc[0], hc[2], base + 1.58 * SC, base + 1.7 * SC, 0.12, 0.125, 14, P2(J.skin), { cap: false });
  cyl(B, hc[0], hc[2], base + 1.7 * SC, base + 1.8 * SC, 0.125, 0.05, 14, P2(J.hair));
  cyl(B, hc[0], hc[2], base + 1.71 * SC, base + 1.78 * SC, 0.132, 0.135, 14, P2(J.gold), { cap: false });
  // right arm raised with the sword, left arm out with the scales (white sleeves, bare forearms)
  rod(B, S(0.25, 0, base + 1.42 * SC), S(0.36, 0.08, base + 1.2 * SC), 0.06, P2(J.white));
  rod(B, S(0.36, 0.08, base + 1.2 * SC), S(0.4, 0.22, base + 1.38 * SC), 0.045, P2(J.skin));
  rod(B, S(0.4, 0.23, base + 1.3 * SC), S(0.4, 0.24, base + 1.42 * SC), 0.03, P2(J.gold));          // grip
  rod(B, S(0.31, 0.24, base + 1.42 * SC), S(0.49, 0.24, base + 1.42 * SC), 0.022, P2(J.gold));     // cross-guard
  rod(B, S(0.4, 0.24, base + 1.44 * SC), S(0.42, 0.3, base + 2.35 * SC), 0.024, P2(J.steel));      // blade, up
  rod(B, S(-0.25, 0, base + 1.42 * SC), S(-0.42, 0.06, base + 1.28 * SC), 0.06, P2(J.white));
  rod(B, S(-0.42, 0.06, base + 1.28 * SC), S(-0.56, 0.16, base + 1.42 * SC), 0.045, P2(J.skin));
  const sc = S(-0.6, 0.18, 0);
  obox(B, sc[0], sc[2], base + 1.48 * SC, base + 1.52 * SC, 0.26, 0.014, -hd, P2(J.gold));
  for (const s of [-1, 1]) {
    const pc = S(-0.6 + s * 0.24, 0.18, 0);
    rod(B, [sc[0] + (pc[0] - sc[0]), base + 1.5 * SC, sc[2] + (pc[2] - sc[2])], [pc[0], base + 1.24 * SC, pc[2]], 0.005, P2(J.dark));
    cyl(B, pc[0], pc[2], base + 1.19 * SC, base + 1.24 * SC, 0.04, 0.1, 12, P2(J.gold));
  }
  B.use('stone');
  return { builder: B, y };
}
