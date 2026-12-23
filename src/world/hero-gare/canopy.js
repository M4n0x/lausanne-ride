// Platform roofs of the Gare de Lausanne (Node-safe), replacing the swissBUILDINGS3D canopies:
//   - the big hall over platforms 3–8: riveted lattice columns on the platform centre lines with curved knee
//     braces, longitudinal lattice girders, transverse trusses with a cambered bottom chord, purlins, opaque
//     sheeting over the platforms and glazed bands over the tracks (photos: Perrondach Bahnhof Lausanne,
//     Gare de Lausanne novembre 2015, Bahnhof Lausanne)
//   - platform 1 (along the building) and the three narrow canopies east of the hall: steel roofs on a column row.
import { rgb, hash } from './geom.js';
import { polyDir } from './facade.js';
import { hallRoofY, hallChordY, hallLines, canopyColumns, secAt } from './layout.js';

export const CC = { steel: rgb('#55605a'), steelDark: rgb('#3c4540'), sheet: rgb('#4a4f50'), sheetUnder: rgb('#6b6e6a'), fascia: rgb('#5e6862'), white: [1, 1, 1] };

export function buildCanopies(B, D, lod = 'near') {
  const near = lod === 'near';
  const cols = canopyColumns(D);
  hall(B, D, cols.filter((c) => c.kind === 'hall'), near);
  for (const c of D.canopies) strip(B, c, cols.filter((q) => q.kind === c.name), near);
  for (const c of cols) column(B, c, near);
  return { columns: cols };
}

function hall(B, D, cols, near) {
  const H = D.hallRoof;
  const lines = hallLines(H);
  // roof (SWISSIMAGE: one dark-grey sheet roof with a glazed band along the ridge): standing-seam sheet in 3 m panels
  // with tone variation, darker gutters and dirt streaks under the glazing; the glazed ridge band is translucent
  const u0 = H.u0, u1 = H.u1, vR = H.vRidge, GL = 3.4;
  const Y = (v) => hallRoofY(H, v);
  const tone = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
  B.use('glazing'); B.jt = 0;
  polyDir(B, [[u0, Y(vR - GL), vR - GL], [u1, Y(vR - GL), vR - GL], [u1, H.ridge, vR], [u0, H.ridge, vR]], CC.white, [0, 1, -0.3]);
  polyDir(B, [[u0, H.ridge, vR], [u1, H.ridge, vR], [u1, Y(vR + GL), vR + GL], [u0, Y(vR + GL), vR + GL]], CC.white, [0, 1, 0.3]);
  B.use('metal');
  const slopes = [{ lo: H.vN, hi: vR - GL, up: [0, 1, -0.3] }, { lo: H.vS, hi: vR + GL, up: [0, 1, 0.3] }];
  const P = near ? 3 : 12;
  const n = Math.max(1, Math.round((u1 - u0) / P));
  for (const [si, S] of slopes.entries()) {
    const gut = S.lo + Math.sign(S.hi - S.lo) * 1.6, dirt = S.hi - Math.sign(S.hi - S.lo) * 1.2;
    for (let k = 0; k < n; k++) {
      const a = u0 + ((u1 - u0) * k) / n, b = u0 + ((u1 - u0) * (k + 1)) / n;
      const f = 0.86 + 0.2 * hash(k, si, 7);
      const band = (va, vb, col) => polyDir(B, [[a, Y(va), va], [b, Y(va), va], [b, Y(vb), vb], [a, Y(vb), vb]], col, S.up);
      band(S.lo, gut, tone(CC.sheet, f * 0.72));
      band(gut, dirt, tone(CC.sheet, f));
      band(dirt, S.hi, tone(CC.sheet, f * 0.8));
    }
    if (near) {
      // underside boards (lighter paint); the standing seams and streaks are in the metal texture (textures.metalTile)
      polyDir(B, [[u0, Y(S.lo) - 0.08, S.lo], [u1, Y(S.lo) - 0.08, S.lo], [u1, Y(S.hi) - 0.08, S.hi], [u0, Y(S.hi) - 0.08, S.hi]], CC.sheetUnder, [0, -1, 0]);
    }
  }
  // ridge cap rails either side of the glazing
  for (const v of [vR - GL, vR + GL]) B.beam([u0, Y(v) + 0.06, v], [u1, Y(v) + 0.06, v], 0.18, 0.12, CC.steelDark);
  // gable ends: valance following the roof line + glazed end screen down to the end truss's bottom chord
  for (const [u, dir] of [[u0, -1], [u1, 1]]) {
    B.use('metal');
    for (const [a, b] of [[H.vN, vR], [vR, H.vS]]) {
      polyDir(B, [[u, Y(a) - 1.1, a], [u, Y(b) - 1.1, b], [u, Y(b) + 0.06, b], [u, Y(a) + 0.06, a]], CC.fascia, [dir, 0, 0]);
    }
    if (!near) continue;
    B.use('glazing');
    for (const [a, b] of [[H.vN + 0.3, vR], [vR, H.vS - 0.3]]) {
      polyDir(B, [[u + dir * 0.05, hallChordY(H, a), a], [u + dir * 0.05, hallChordY(H, b), b], [u + dir * 0.05, Y(b) - 1.1, b], [u + dir * 0.05, Y(a) - 1.1, a]], CC.white, [dir, 0, 0]);
    }
  }
  // eave fascia + gutters
  B.use('metal');
  for (const [v, e, dir] of [[H.vN, H.eaveN, -1], [H.vS, H.eaveS, 1]]) {
    polyDir(B, [[u0, e - 0.5, v], [u1, e - 0.5, v], [u1, e + 0.08, v], [u0, e + 0.08, v]], CC.fascia, [0, 0, dir]);
    polyDir(B, [[u0, e - 0.5, v - dir * 0.06], [u1, e - 0.5, v - dir * 0.06], [u1, e - 0.5, v], [u0, e - 0.5, v]], CC.steelDark, [0, -1, 0]);
  }
  // trusses at every line
  for (const u of lines) truss(B, H, u, near);
  // purlins along u
  const step = near ? 2.5 : 5;
  for (let v = H.vN + 1.2; v < H.vS - 0.6; v += step) {
    const y = hallRoofY(H, v) - 0.22;
    B.beam([u0, y, v], [u1, y, v], near ? 0.1 : 0.14, 0.2, CC.steelDark);
  }
  B.beam([u0, H.ridge - 0.25, H.vRidge], [u1, H.ridge - 0.25, H.vRidge], 0.22, 0.3, CC.steelDark);
  // longitudinal lattice girders over each column row
  for (const row of ['3-4', '5-6', '7-8']) {
    const rc = rowNodes(cols.filter((c) => c.row === row && c.kind === 'hall'));
    for (let k = 0; k + 1 < rc.length; k++) girder(B, rc[k], rc[k + 1], near);
  }
}

/** Column nodes along a row line, sorted by u: a pair flanking a stair opening counts once, on the row line. */
function rowNodes(cols) {
  return cols.filter((c) => c.pair !== -1).map((c) => (c.pair === 1 ? { ...c, v: c.vRow } : c)).sort((a, b) => a.u - b.u);
}

function truss(B, H, u, near) {
  const v0 = H.vN + 0.25, v1 = H.vS - 0.25;
  const n = Math.max(6, Math.round((v1 - v0) / 2.35));
  const top = (v) => hallRoofY(H, v) - 0.3, bot = (v) => hallChordY(H, v);
  const vAt = (k) => v0 + ((v1 - v0) * k) / n;
  const pts = [];
  for (let k = 0; k <= n; k++) pts.push(vAt(k));
  if (!pts.some((v) => Math.abs(v - H.vRidge) < 0.3)) { pts.push(H.vRidge); pts.sort((a, b) => a - b); }
  const w = near ? 0.16 : 0.22;
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], b = pts[k + 1];
    B.beam([u, top(a), a], [u, top(b), b], w, 0.24, CC.steel);
    B.beam([u, bot(a), a], [u, bot(b), b], w, 0.2, CC.steel);
    if (!near) continue;
    B.beam([u, bot(a), a], [u, top(a), a], 0.1, 0.12, CC.steel);
    // diagonals slope toward the ridge (Pratt)
    if (b <= H.vRidge + 0.01) B.beam([u, bot(b), b], [u, top(a), a], 0.09, 0.1, CC.steel);
    else B.beam([u, bot(a), a], [u, top(b), b], 0.09, 0.1, CC.steel);
  }
  // ends: tie the chords to the eave
  B.beam([u, bot(v0), v0], [u, top(v0), v0], 0.12, 0.14, CC.steel);
  B.beam([u, bot(v1), v1], [u, top(v1), v1], 0.12, 0.14, CC.steel);
}

function girder(B, a, b, near) {
  const ya = a.y1 - 0.15, yb = b.y1 - 0.15, h = 0.95;
  B.beam([a.u, ya, a.v], [b.u, yb, b.v], 0.18, 0.2, CC.steel);
  B.beam([a.u, ya - h, a.v], [b.u, yb - h, b.v], 0.18, 0.2, CC.steel);
  if (!near) return;
  const L = Math.hypot(b.u - a.u, b.v - a.v), n = Math.max(2, Math.round(L / 0.95));
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n;
    const P = (t, y) => [a.u + (b.u - a.u) * t, y, a.v + (b.v - a.v) * t];
    const y0 = ya + (yb - ya) * t0, y1 = ya + (yb - ya) * t1;
    if (k % 2 === 0) B.beam(P(t0, y0 - h), P(t1, y1), 0.05, 0.08, CC.steel);
    else B.beam(P(t0, y0), P(t1, y1 - h), 0.05, 0.08, CC.steel);
  }
}

/** Riveted column: built-up box shaft with a moulded base, capital and curved knee braces. */
function column(B, c, near) {
  B.use('metal');
  const { u, v } = c;
  const s = c.kind === 'hall' ? 0.19 : 0.14;
  B.box(u - s, u + s, c.y0, c.y1 - 0.05, v - s, v + s, CC.steel, 'xXzZ');
  if (!near) return;
  B.box(u - s - 0.12, u + s + 0.12, c.y0, c.y0 + 0.55, v - s - 0.12, v + s + 0.12, CC.steelDark, 'xXzZY');
  B.box(u - s - 0.05, u + s + 0.05, c.y0 + 0.55, c.y0 + 0.75, v - s - 0.05, v + s + 0.05, CC.steelDark, 'xXzZY');
  // flange plates (riveted look): thin strips on two faces
  B.box(u - s - 0.03, u + s + 0.03, c.y0 + 0.75, c.y1 - 0.4, v - 0.05, v + 0.05, CC.steelDark, 'xX');
  B.box(u - 0.05, u + 0.05, c.y0 + 0.75, c.y1 - 0.4, v - s - 0.03, v + s + 0.03, CC.steelDark, 'zZ');
  B.box(u - s - 0.08, u + s + 0.08, c.y1 - 0.45, c.y1 - 0.3, v - s - 0.08, v + s + 0.08, CC.steelDark, 'xXzZyY');
  // knee braces: quarter circles from the shaft to the chord / girder, 4 directions
  const R = c.kind === 'hall' ? 1.7 : 1.2, top = c.y1 - 0.1;
  for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let prev = null;
    for (let k = 0; k <= 5; k++) {
      const a = (Math.PI / 2) * (k / 5);
      const r = R * (1 - Math.cos(a)), y = top - R + R * Math.sin(a);
      const p = [u + du * (s + r), y, v + dv * (s + r)];
      if (prev) B.beam(prev, p, 0.07, 0.12, CC.steel, [du === 0 ? 1 : 0, 0, du === 0 ? 0 : 1]);
      prev = p;
    }
    // spandrel lattice (two straight struts)
    B.beam([u + du * s, top - R * 0.95, v + dv * s], [u + du * (s + R * 0.95), top - 0.02, v + dv * (s + R * 0.95)], 0.04, 0.06, CC.steel);
  }
  // a pair flanking a stair opening: plate-girder crosshead under the row girder
  if (c.pair === 1) {
    const h = c.kind === 'hall' ? 0.55 : 0.35;
    B.box(u - 0.12, u + 0.12, c.y1 - 0.1 - h, c.y1 - 0.05, v - (v - c.vRow) * 2 - s, v + s, CC.steelDark, 'xXyY');
  }
}

/** Narrow canopy strip along a platform: sheet roof with fascias, a beam on the column row and ribs. */
function strip(B, c, cols, near) {
  const secs = c.secs.filter((s) => s[2] - s[1] > 3);
  if (secs.length < 2) return;
  const isP1 = c.name === 'platform-1';
  B.use('metal'); B.jt = 0;
  for (let k = 0; k + 1 < secs.length; k++) {
    const a = secs[k], b = secs[k + 1];
    // roof: slight fall toward the building (platform 1) / butterfly to the centre (others)
    const ya = a[3], yb = b[3];
    const f = 0.84 + 0.22 * hash(k, isP1 ? 1 : 2, 11), sh = [CC.sheet[0] * f, CC.sheet[1] * f, CC.sheet[2] * f];
    polyDir(B, [[a[0], ya, a[1]], [b[0], yb, b[1]], [b[0], yb, b[2]], [a[0], ya, a[2]]], sh, [0, 1, 0]);
    polyDir(B, [[a[0], ya - 0.22, a[1]], [b[0], yb - 0.22, b[1]], [b[0], yb - 0.22, b[2]], [a[0], ya - 0.22, a[2]]], CC.sheetUnder, [0, -1, 0]);
    // fascias
    const fasc = (va, vb, dir, h) => polyDir(B, [[a[0], ya - h, va], [b[0], yb - h, vb], [b[0], yb + 0.1, vb], [a[0], ya + 0.1, va]], CC.fascia, [0, 0, dir]);
    fasc(a[2], b[2], 1, 0.55);
    if (!isP1 || a[1] > 22.6) fasc(a[1], b[1], -1, 0.45);
  }
  // ends
  for (const s of [secs[0], secs[secs.length - 1]]) {
    const dir = s === secs[0] ? -1 : 1;
    polyDir(B, [[s[0], s[3] - 0.45, s[1]], [s[0], s[3] - 0.45, s[2]], [s[0], s[3] + 0.1, s[2]], [s[0], s[3] + 0.1, s[1]]], CC.fascia, [dir, 0, 0]);
  }
  // beam over the columns and cross ribs
  const sorted = rowNodes(cols);
  for (let k = 0; k + 1 < sorted.length; k++) {
    const p = sorted[k], q = sorted[k + 1];
    B.beam([p.u, p.y1 - 0.1, p.v], [q.u, q.y1 - 0.1, q.v], 0.2, 0.4, CC.steelDark);
  }
  if (!near) return;
  const a0 = secs[0][0], a1 = secs[secs.length - 1][0];
  for (let u = a0 + 1.5; u < a1 - 0.5; u += 3.0) {
    const s = secAt(secs, u);
    if (!s) continue;
    B.beam([u, s[3] - 0.32, s[1] + 0.1], [u, s[3] - 0.32, s[2] - 0.1], 0.08, 0.18, CC.steelDark);
  }
}
