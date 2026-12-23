// Hero model builders (Node-safe; return triangle soups, see geom.js). index.js turns them into meshes.
import { Builder, rgb, frame, wallFrame, fbox, archOutline, archRise, circleOutline, fan, ring, cyl, obox } from './geom.js';
import { stairTreads, RISE } from './profile.js';
import { parapetPoints, PARAPET_H } from './parapets.js';
import { stairLayout, PORCH_DEPTH, MF_OPEN, MF_PIER, MF_DEPTH } from './colliders.js';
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

// ------------------------------------------------------------------ Cathédrale
// Weathered molasse sandstone (the LOD2 walls' colour, a touch greyer), dark leaded glass seen from outside,
// the pale neo-Gothic stone of the Portail peint porch screen, and the faded polychromy of the painted portal.
const K = {
  stone: '#a59c83', stoneD: '#8f8770', tracery: '#b0a78e', cap: '#988f78', pale: '#c3bba5', paleD: '#aaa28c',
  glass: '#1d232a', glassB: '#232933', blue: '#253650', red: '#3d2226', green: '#263024', amber: '#4a3a1e',
  porchGlass: '#2c3236', door: '#3b2b20', vault: '#7d7663',
  pRed: '#8a3d2f', pBlue: '#41546f', pGreen: '#56634a', pOchre: '#a8864a', pCream: '#cdc3a8', pSkin: '#c49d80', pGold: '#a98a45',
};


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

/** Weathered old tiles of the cathedral roofs (Commons photos: dull brown-red, darker on the aisles). sRGB. */
const CATH_TILE = ['#5c4136', '#65473a', '#513c33'];

/** LOD2 pitched roofs of the cathedral (pipeline: 0.08 m proud of the generic roof), in the 'tiles' material with
 *  courses running level along the eaves. */
function cathedralRoofs(B, R) {
  B.use('tiles');
  for (let i = 0, k = 0; i + 8 < R.length; i += 9, k++) {
    const a = [R[i] / 100, R[i + 1] / 100, R[i + 2] / 100], b = [R[i + 3] / 100, R[i + 4] / 100, R[i + 5] / 100], c = [R[i + 6] / 100, R[i + 7] / 100, R[i + 8] / 100];
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    let hx = -nz, hz = nx; const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl; // along the eaves
    const sx = ny * hz, sy = nz * hx - nx * hz, sz = -ny * hx; // up the slope
    B.uvp = (p) => [p[0] * hx + p[2] * hz, p[0] * sx + p[1] * sy + p[2] * sz];
    const low = Math.min(a[1], b[1], c[1]) < 545; // aisles, chapels, porch roofs: darker, more lichen
    const col = rgb(CATH_TILE[low ? 2 : hash(k * 3.7) > 0.5 ? 0 : 1], 0.92 + 0.12 * hash(k + 5));
    B.tri(a, b, c, col);
  }
  B.uvp = null;
}

export function buildCathedral(features, parapets = [], roofs = null) {
  const B = new Builder('molasse');
  const counts = {};
  if (roofs?.length) { cathedralRoofs(B, roofs); counts.roofTris = roofs.length / 9; }
  for (const f of features) {
    counts[f.t] = (counts[f.t] || 0) + 1;
    B.use('molasse');
    if (f.t === 'lancet') lancet(B, f);
    else if (f.t === 'buttress') buttress(B, f);
    else if (f.t === 'rose') rose(B, f);
    else if (f.t === 'triplet') triplet(B, f);
    else if (f.t === 'portal') porch(B, f);
    else if (f.t === 'pinnacle') pinnacle(B, f);
    else if (f.t === 'montfalcon') montfalcon(B, f);
    else if (f.t === 'facing') facing(B, f, features);
    else if (f.t === 'band') band(B, f);
  }
  for (const p of parapets) parapet(B, p);
  counts.parapets = parapets.length;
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

/** Coursed ashlar facing + plinth on the lower west walls, kept clear of the great arch and the windows above. */
function facing(B, f, features) {
  const n = f.n, l = Math.hypot(n[0], n[1]) || 1, nx = n[0] / l, nz = n[1] / l;
  const tx = nz, tz = -nx; // wallFrame T
  const ax = f.a[0], az = f.a[2], y0 = f.a[1];
  const len = (f.b[0] - ax) * tx + (f.b[2] - az) * tz;
  const sgn = Math.sign(len) || 1;
  let top = f.top;
  const onPlane = (o) => Math.abs((o[0] - ax) * nx + (o[2] - az) * nz) < 0.8;
  const along = (o) => ((o[0] - ax) * tx + (o[2] - az) * tz) * sgn;
  for (const q of features) if (q.t === 'lancet' && onPlane(q.o)) {
    const u = along(q.o);
    if (u > -q.w && u < Math.abs(len) + q.w) top = Math.min(top, q.o[1] - 0.55);
  }
  // spans left free by the great arch of the Portail Montfalcon
  let spans = [[0, Math.abs(len)]];
  for (const q of features) if (q.t === 'montfalcon' && onPlane(q.o)) {
    const u = along(q.o), hw = MF.open / 2 + MF.pier + 0.05;
    spans = spans.flatMap(([a, b]) => [[a, Math.min(b, u - hw)], [Math.max(a, u + hw), b]]).filter(([a, b]) => b - a > 0.3);
  }
  const P = (u, y, c) => [ax + tx * u * sgn + nx * c, y, az + tz * u * sgn + nz * c];
  B.use('ashlar');
  for (const [u0, u1] of spans) {
    B.quad(P(u0, y0, 0.05), P(u1, y0, 0.05), P(u1, top, 0.05), P(u0, top, 0.05), rgb(K.stone, 0.98));
    // plinth (projecting base course) and a chamfered string course on top
    B.hexa([P(u0, y0, -0.02), P(u1, y0, -0.02), P(u1, y0, 0.16), P(u0, y0, 0.16), P(u0, y0 + 0.75, -0.02), P(u1, y0 + 0.75, -0.02), P(u1, y0 + 0.75, 0.16), P(u0, y0 + 0.75, 0.16)], rgb(K.stoneD, 0.95));
    B.hexa([P(u0, top - 0.02, -0.02), P(u1, top - 0.02, -0.02), P(u1, top - 0.02, 0.2), P(u0, top - 0.02, 0.2), P(u0, top + 0.18, -0.02), P(u1, top + 0.18, -0.02), P(u1, top + 0.18, 0.08), P(u0, top + 0.18, 0.08)], rgb(K.cap), { bottom: true });
  }
  B.use('molasse');
}

/** Montfalcon west portal dimensions (shared with the colliders). */
export const MF = { open: MF_OPEN, pier: MF_PIER, depth: MF_DEPTH, apex: 14.2, k: 0.78 };

/** A standing stone figure (column statue) on a socle at frame point (a, c), feet at height b. */
function statue(B, F, a, b, c, h, robe, { socle = true, canopy = true } = {}) {
  const p = F(a, b, c), x = p[0], z = p[2], y = p[1];
  if (socle) fbox(B, F, a - 0.24, a + 0.24, b - 0.5, b, c - 0.24, c + 0.2, rgb(K.cap));
  cyl(B, x, z, y, y + h * 0.55, h * 0.13, h * 0.1, 12, robe, { cap: false });
  cyl(B, x, z, y + h * 0.55, y + h * 0.82, h * 0.1, h * 0.085, 12, rgb(K.pale, 0.96), { cap: false }); // mantle / torso
  cyl(B, x, z, y + h * 0.82, y + h * 0.86, h * 0.05, h * 0.045, 10, robe, { cap: false });
  cyl(B, x, z, y + h * 0.86, y + h, h * 0.06, h * 0.045, 10, rgb(K.pale), {});           // head
  const q = F(a, b, c + h * 0.1);
  obox(B, q[0], q[2], y + h * 0.55, y + h * 0.66, h * 0.06, h * 0.03, 0, rgb(K.paleD));    // book / attribute
  if (canopy) {
    fbox(B, F, a - 0.26, a + 0.26, b + h + 0.1, b + h + 0.42, c - 0.24, c + 0.24, rgb(K.pale));
    const t0 = F(a, b + h + 0.95, c);
    cyl(B, t0[0], t0[2], y + h + 0.42, y + h + 1.0, 0.2, 0.02, 4, rgb(K.paleD), { cap: false });
  }
}

/**
 * Portail Montfalcon (1515–36, restored 1892–1909): the great pointed arch of the west porch, 1.6 m deep with
 * stepped orders and shafts; inside it the portal with its double door, trumeau Virgin, carved tympanum,
 * archivolts of statuettes, an ogee gable with crockets, and the apostles on the splays under canopies; a tall
 * traceried window above.
 */
function montfalcon(B, f) {
  const F = wallFrame(f.o, f.n[0], f.n[1]);
  const { open: w, pier, depth: D, apex, k } = MF;
  const hs = apex - archRise(w, k);
  const st = rgb(K.stone), stD = rgb(K.stoneD), pale = rgb(K.pale), paleD = rgb(K.paleD), tr = rgb(K.tracery);
  // back wall of the porch, its side walls (the reveal of the great arch), the floor and a step
  fan(B, F, archOutline(w, hs, { k, seg: 10 }), 0.03, rgb(K.stoneD, 0.9));
  fbox(B, F, -w / 2 - pier, w / 2 + pier, -0.45, 0.1, -0.05, D + 0.35, rgb(K.cap));
  fbox(B, F, -w / 2 - pier + 0.2, w / 2 + pier - 0.2, -0.45, -0.06, D + 0.35, D + 0.75, rgb(K.cap, 0.95));
  // piers (the porch's side walls) with four shafts each, up to the springing
  for (const s of [-1, 1]) {
    const a0 = s * (w / 2), a1 = s * (w / 2 + pier), [lo, hi] = s < 0 ? [a1, a0] : [a0, a1];
    fbox(B, F, lo, hi, 0.1, hs, -0.05, D, st);
    fbox(B, F, lo - 0.05, hi + 0.05, 0.1, 0.9, -0.05, D + 0.1, stD); // base
    for (let i = 0; i < 4; i++) colonnette(B, F, a0 + s * (0.12 + i * 0.26), D - 0.05 - i * 0.12, 0.9, hs, 0.075, tr, rgb(K.cap));
    // apostles on the splays (three each side, in the porch, under canopies)
    for (let i = 0; i < 3; i++) statue(B, F, s * (w / 2 - 0.4), 1.45, 0.4 + i * 0.5, 1.85, rgb(K.pale, 0.92 - i * 0.03), {});
  }
  // great arch: four stepped orders, deepest outermost, then a hood mould with crockets
  for (let o = 0; o < 4; o++) {
    const inner = archOutline(w, hs, { k, seg: 10, grow: o * 0.26 }), outer = archOutline(w, hs, { k, seg: 10, grow: (o + 1) * 0.26 });
    const c1 = D - 0.35 + o * 0.12;
    ring(B, F, inner, outer, -0.05, c1, o % 2 ? st : tr, { closed: false, skip: (i) => i < 1, cIn: o === 0 ? 0.03 : c1 - 0.12, side: stD });
  }
  const G = 4 * 0.26;
  ring(B, F, archOutline(w, hs, { k, seg: 10, grow: G }), archOutline(w, hs, { k, seg: 10, grow: G + 0.16 }), -0.05, D, rgb(K.cap), { closed: false, skip: (i) => i < 2 });
  // ---- the portal at the back of the porch
  const dw = 3.4, dh = 4.0, pk = 0.62, phs = dh + 0.15, papex = phs + archRise(dw, pk);
  B.use('paint');
  fbox(B, F, -dw / 2, dw / 2, 0.1, dh, 0.04, 0.1, rgb(K.door)); // double door (oak)
  for (const s of [-1, 1]) for (let i = 1; i < 4; i++) fbox(B, F, s * 0.2 + (s < 0 ? -dw / 2 + 0.2 : 0), s < 0 ? -0.2 : dw / 2 - 0.2, 0.1 + i * 0.95, 0.14 + i * 0.95, 0.1, 0.12, rgb('#2a211b'));
  B.use('molasse');
  fbox(B, F, -0.2, 0.2, 0.1, dh, 0.04, 0.45, pale);                       // trumeau
  statue(B, F, 0, 1.6, 0.5, 1.75, rgb(K.pale, 0.95), { socle: true, canopy: true }); // Virgin and Child
  fbox(B, F, -dw / 2 - 0.15, dw / 2 + 0.15, dh, dh + 0.3, 0.02, 0.4, pale); // lintel
  // tympanum with carved figures (Coronation of the Virgin, Last Judgement)
  const tym = archOutline(dw, phs, { k: pk, seg: 8 }).filter(([, b]) => b >= phs - 0.001);
  fan(B, F, [[dw / 2, dh + 0.3], ...tym, [-dw / 2, dh + 0.3]], 0.06, rgb(K.stone, 0.92));
  for (let i = -2; i <= 2; i++) {
    const hgt = i === 0 ? 1.0 : 0.75 - Math.abs(i) * 0.08;
    fbox(B, F, i * 0.55 - 0.16, i * 0.55 + 0.16, dh + 0.4, dh + 0.4 + hgt, 0.06, 0.24, pale);
    fbox(B, F, i * 0.55 - 0.07, i * 0.55 + 0.07, dh + 0.4 + hgt, dh + 0.55 + hgt, 0.08, 0.22, paleD);
  }
  // archivolts: three orders of statuettes under little canopies
  for (let o = 0; o < 3; o++) {
    const g0 = o * 0.3, inner = archOutline(dw, phs, { k: pk, seg: 9, grow: g0 }), outer = archOutline(dw, phs, { k: pk, seg: 9, grow: g0 + 0.28 });
    ring(B, F, inner, outer, 0.02, 0.32 + o * 0.06, o === 1 ? paleD : pale, { closed: false, skip: (i) => i < 1, side: stD });
    const mid = archOutline(dw, phs, { k: pk, seg: 9, grow: g0 + 0.14 });
    for (let i = 2; i < mid.length - 1; i += 1) {
      const [ma, mb] = mid[i];
      fbox(B, F, ma - 0.07, ma + 0.07, mb - 0.12, mb + 0.1, 0.3 + o * 0.06, 0.42 + o * 0.06, paleD);
    }
  }
  // jamb shafts of the portal and its ogee gable (accolade) with crockets and a finial
  for (const s of [-1, 1]) for (let i = 0; i < 2; i++) colonnette(B, F, s * (dw / 2 + 0.15 + i * 0.22), 0.25 + i * 0.1, 0.1, phs, 0.06, pale, paleD);
  const og = [];
  const G2 = 0.95, half = dw / 2 + G2, rise = papex + 2.6 - phs;
  for (let i = 0; i <= 12; i++) { // ogee: concave then convex S-curve from the springing to the apex
    const t = i / 12, a = half * (1 - t), b = phs + rise * (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t));
    og.push([a, b]);
  }
  for (const s of [-1, 1]) for (let i = 0; i < og.length - 1; i++) {
    const [a0, b0] = og[i], [a1, b1] = og[i + 1];
    const dx = a1 - a0, dy = b1 - b0, l2 = Math.hypot(dx, dy), nx = (-dy / l2) * 0.2, ny = (dx / l2) * 0.2;
    const q = (a, b, c) => F(s * a, b, c);
    B.hexa([q(a0, b0, 0.3), q(a1, b1, 0.3), q(a1, b1, 0.62), q(a0, b0, 0.62), q(a0 - s * nx * s, b0 + Math.abs(ny), 0.3), q(a1 - s * nx * s, b1 + Math.abs(ny), 0.3), q(a1 - s * nx * s, b1 + Math.abs(ny), 0.62), q(a0 - s * nx * s, b0 + Math.abs(ny), 0.62)], pale);
    if (i % 2 === 1) fbox(B, F, s * a1 - 0.08, s * a1 + 0.08, b1 + 0.18, b1 + 0.36, 0.4, 0.66, paleD); // crocket
  }
  const fin = F(0, papex + 2.6, 0.46);
  spire(B, fin[0], fin[2], fin[1], 1.2, 0.14, pale);
  for (const s of [-1, 1]) { const q = F(s * (half + 0.1), 0, 0.45); spire(B, q[0], q[2], f.o[1] + phs + 0.2, 2.2, 0.16, pale); }
  // tall traceried window above the porch
  const wy = apex + G + 1.4, wh = Math.min(8, f.top - f.o[1] - wy - 1.2);
  if (wh > 4) {
    const o = F(0, wy, 0);
    lancet(B, { o, n: f.n, w: 3.2, h: wh, twin: true });
  }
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
