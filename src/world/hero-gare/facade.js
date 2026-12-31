// Facade toolkit for the Gare hero (Node-safe). A face is a vertical plane with its own coordinates: s (metres along
// the wall, direction t), y (absolute height), d (metres out of the wall, along the outward normal n).
// Openings are cut from the wall plane (grid of cells, merged per row, arched heads with spandrel fans) and get
// reveals, a pane / infill at depth, sills and stone surrounds. Glass panes map 0..1 into regions of the glazing
// atlas (textures.js, GLASS_REGIONS) via B.uvFn.
import { faceNormal } from './geom.js';
import { QUAY } from './quay-pictures.js';

export const GLASS_REGIONS = {
  // [x0, y0, x1, y1] in the 1024² glazing atlas (canvas pixels, y down)
  lattice: [0, 0, 256, 512], grid: [0, 512, 256, 1024], casement: [512, 768, 768, 1024], fan: [256, 768, 512, 1024], latticeTop: [256, 0, 512, 512], sash: [512, 0, 768, 512], shop: [768, 0, 1024, 512],
  oval: [256, 512, 512, 768], skylight: [512, 512, 768, 768], door: [768, 512, 1024, 1024],
};
const ATLAS = 1024;

/** Face frame: origin (x, z), tangent t (x, z), outward normal n (x, z), all horizontal. */
export function makeFace(ox, oz, tx, tz, nx, nz) {
  const P = (s, y, d = 0) => [ox + tx * s + nx * d, y, oz + tz * s + nz * d];
  return { ox, oz, t: [tx, tz], n: [nx, nz], P, N: [nx, 0, nz] };
}
/** Face of the north side of a block (normal −z, s = x). */
export const faceNorth = (v) => makeFace(0, v, 1, 0, 0, -1);
export const faceSouth = (v) => makeFace(0, v, 1, 0, 0, 1);
export const faceWest = (u) => makeFace(u, 0, 0, 1, -1, 0);
export const faceEast = (u) => makeFace(u, 0, 0, 1, 1, 0);

/** Polygon with the normal forced toward `dir`. */
export function polyDir(B, pts, col, dir, uvs = null) {
  const n = faceNormal(pts);
  if (n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] < 0) { pts = pts.slice().reverse(); if (uvs) uvs = uvs.slice().reverse(); }
  B.poly(pts, col, uvs);
}
/** Flat rectangle on the face at depth d, facing out (dir = n) or in (dir = −n). */
export function rect(B, F, s0, s1, y0, y1, d, col, { dir = 1, uvs = null } = {}) {
  polyDir(B, [F.P(s0, y0, d), F.P(s1, y0, d), F.P(s1, y1, d), F.P(s0, y1, d)], col, [F.N[0] * dir, 0, F.N[2] * dir], uvs);
}
/** Box in face coordinates [s0,s1]×[y0,y1]×[d0,d1]; faces: 'f' front (d1), 'b' back, 'l' (s0), 'r' (s1), 'd' bottom, 'u' top. */
export function fbox(B, F, s0, s1, y0, y1, d0, d1, col, faces = 'flrdu') {
  const T = [F.t[0], 0, F.t[1]], N = F.N;
  if (faces.includes('f')) rect(B, F, s0, s1, y0, y1, d1, col);
  if (faces.includes('b')) rect(B, F, s0, s1, y0, y1, d0, col, { dir: -1 });
  if (faces.includes('l')) polyDir(B, [F.P(s0, y0, d0), F.P(s0, y0, d1), F.P(s0, y1, d1), F.P(s0, y1, d0)], col, [-T[0], 0, -T[2]]);
  if (faces.includes('r')) polyDir(B, [F.P(s1, y0, d0), F.P(s1, y0, d1), F.P(s1, y1, d1), F.P(s1, y1, d0)], col, T);
  if (faces.includes('d')) polyDir(B, [F.P(s0, y0, d0), F.P(s1, y0, d0), F.P(s1, y0, d1), F.P(s0, y0, d1)], col, [0, -1, 0]);
  if (faces.includes('u')) polyDir(B, [F.P(s0, y1, d0), F.P(s1, y1, d0), F.P(s1, y1, d1), F.P(s0, y1, d1)], col, [0, 1, 0]);
  void N;
}
/** uv mapper for a pane: (s, y) inside [s0,s1]×[y0,y1] → atlas region (optionally repeated `rep` times along s). */
export function paneUV(F, s0, s1, y0, y1, region, rep = 1) {
  const [ax0, ay0, ax1, ay1] = GLASS_REGIONS[region];
  return (p) => {
    const s = (p[0] - F.ox) * F.t[0] + (p[2] - F.oz) * F.t[1];
    let fs = (s - s0) / (s1 - s0), fy = (p[1] - y0) / (y1 - y0);
    fs = Math.min(1, Math.max(0, fs)) * rep;
    fy = Math.min(1, Math.max(0, fy));
    return [(ax0 + (ax1 - ax0) * fs) / ATLAS, 1 - (ay1 - (ay1 - ay0) * fy) / ATLAS];
  };
}

/**
 * Wall [s0,s1]×[y0,y1] at d = 0 with openings cut out. opening: { s0, s1, y0, y1, arch?: rise (m, segmental or
 * semicircular head ending at y1), depth, pane?: region | null, paneMat?, sill?: bool, frame?: width, keystone?,
 * infillCol?, through?: bool (no pane, reveals run `depth`) }.
 * cols: { wall, reveal, sill, frame, pane } (linear albedo). jt: joint style for the wall.
 */
export function wall(B, F, s0, s1, y0, y1, openings, cols, { jt = 1, revealJt = 0 } = {}) {
  const S = new Set([s0, s1]), Y = new Set([y0, y1]);
  const ops = openings.filter((o) => o.s1 > s0 && o.s0 < s1 && o.y1 > y0 && o.y0 < y1);
  for (const o of ops) { S.add(Math.max(s0, o.s0)); S.add(Math.min(s1, o.s1)); Y.add(Math.max(y0, o.y0)); Y.add(Math.min(y1, o.y1)); }
  const ss = [...S].sort((a, b) => a - b), ys = [...Y].sort((a, b) => a - b);
  B.use('stone'); B.jt = jt;
  for (let j = 0; j + 1 < ys.length; j++) {
    const yc = (ys[j] + ys[j + 1]) / 2;
    let run = -1;
    for (let i = 0; i <= ss.length - 1; i++) {
      const sc = i + 1 < ss.length ? (ss[i] + ss[i + 1]) / 2 : null;
      const solid = sc !== null && !ops.some((o) => sc > o.s0 && sc < o.s1 && yc > o.y0 && yc < o.y1);
      if (solid && run < 0) run = i;
      if (!solid && run >= 0) { rect(B, F, ss[run], ss[i], ys[j], ys[j + 1], 0, cols.wall); run = -1; }
    }
  }
  for (const o of ops) if (!o.cut) opening(B, F, o, cols, revealJt, jt);
}

/** Arch head points (s, y) from the left spring to the right spring, `n` segments. */
export function archPts(o, n = 12) {
  const w = (o.s1 - o.s0) / 2, rise = o.arch, cs = (o.s0 + o.s1) / 2;
  const R = (w * w + rise * rise) / (2 * rise); // circle through springs and crown
  const cy = o.y1 - R, a0 = Math.asin(Math.min(1, w / R));
  const out = [];
  for (let k = 0; k <= n; k++) { const a = -a0 + (2 * a0 * k) / n; out.push([cs + R * Math.sin(a), cy + R * Math.cos(a)]); }
  return out; // from left (a = −a0 → s = cs − w) to right
}

function opening(B, F, o, cols, revealJt, jt) {
  const dpt = o.depth ?? 0.25;
  const spring = o.arch ? o.y1 - o.arch : o.y1;
  // spandrels (wall between the arch and the rectangle's top corners)
  if (o.arch) {
    const A = archPts(o, o.seg ?? 14);
    const half = Math.floor(A.length / 2);
    B.use('stone'); B.jt = jt;
    const L = A.slice(0, half + 1), R = A.slice(half);
    for (let k = 0; k + 1 < L.length; k++) polyDir(B, [F.P(o.s0, o.y1, 0), F.P(L[k][0], L[k][1], 0), F.P(L[k + 1][0], L[k + 1][1], 0)], cols.wall, F.N);
    for (let k = 0; k + 1 < R.length; k++) polyDir(B, [F.P(o.s1, o.y1, 0), F.P(R[k][0], R[k][1], 0), F.P(R[k + 1][0], R[k + 1][1], 0)], cols.wall, F.N);
    // curved head reveal
    B.jt = revealJt;
    for (let k = 0; k + 1 < A.length; k++) {
      const a = A[k], b = A[k + 1];
      polyDir(B, [F.P(a[0], a[1], 0), F.P(b[0], b[1], 0), F.P(b[0], b[1], -dpt), F.P(a[0], a[1], -dpt)], cols.reveal, [0, -1, 0]);
    }
    if (o.voussoirs) voussoirs(B, F, o, A, cols);
  } else {
    B.use('stone'); B.jt = revealJt;
    polyDir(B, [F.P(o.s0, o.y1, 0), F.P(o.s1, o.y1, 0), F.P(o.s1, o.y1, -dpt), F.P(o.s0, o.y1, -dpt)], cols.reveal, [0, -1, 0]);
  }
  B.use('stone'); B.jt = revealJt;
  const T = [F.t[0], 0, F.t[1]];
  polyDir(B, [F.P(o.s0, o.y0, 0), F.P(o.s0, spring, 0), F.P(o.s0, spring, -dpt), F.P(o.s0, o.y0, -dpt)], cols.reveal, T);
  polyDir(B, [F.P(o.s1, o.y0, 0), F.P(o.s1, spring, 0), F.P(o.s1, spring, -dpt), F.P(o.s1, o.y0, -dpt)], cols.reveal, [-T[0], 0, -T[2]]);
  if (!o.noBottom) polyDir(B, [F.P(o.s0, o.y0, 0), F.P(o.s1, o.y0, 0), F.P(o.s1, o.y0, -dpt), F.P(o.s0, o.y0, -dpt)], cols.reveal, [0, 1, 0]);
  // pane / infill
  if (!o.through) {
    const mat = o.paneMat ?? 'glass';
    const prev = B.use(mat);
    if (o.pane) B.uvFn = paneUV(F, o.s0, o.s1, o.y0, o.y1, o.pane, o.rep ?? 1);
    const col = o.infillCol ?? [1, 1, 1];
    if (o.arch) {
      const A = archPts(o, o.seg ?? 14);
      const pts = [F.P(o.s0, o.y0, -dpt), F.P(o.s1, o.y0, -dpt), ...A.slice().reverse().map((a) => F.P(a[0], a[1], -dpt))];
      polyDir(B, pts, col, F.N);
    } else rect(B, F, o.s0, o.s1, o.y0, o.y1, -dpt, col);
    B.uvFn = null;
    B.use(prev);
  }
  B.use('stone'); B.jt = 0;
  if (o.sill) fbox(B, F, o.s0 - 0.08, o.s1 + 0.08, o.y0 - 0.14, o.y0, 0, 0.1, cols.sill ?? cols.wall, 'fdulr');
  if (o.frame) {
    const w = o.frame, p = o.frameOut ?? 0.06;
    fbox(B, F, o.s0 - w, o.s0, o.y0, spring, 0, p, cols.frame ?? cols.wall, 'flr');
    fbox(B, F, o.s1, o.s1 + w, o.y0, spring, 0, p, cols.frame ?? cols.wall, 'flr');
    if (!o.arch) fbox(B, F, o.s0 - w, o.s1 + w, o.y1, o.y1 + w, 0, p, cols.frame ?? cols.wall, 'flrud');
  }
  if (o.keystone) {
    const k = o.keystone, cs = (o.s0 + o.s1) / 2;
    fbox(B, F, cs - k / 2, cs + k / 2, o.y1 - 0.2, o.y1 + k * 1.2, 0, 0.14, cols.frame ?? cols.wall, 'flrdu');
  }
}

/** Voussoir ring: radial joints are drawn by the shader; here a barely proud ring (0.02 m) of width o.voussoirs. */
function voussoirs(B, F, o, A, cols) {
  const w = o.voussoirs;
  const cs = (o.s0 + o.s1) / 2, wi = (o.s1 - o.s0) / 2, R = (wi * wi + o.arch * o.arch) / (2 * o.arch), cy = o.y1 - R;
  B.use('stone'); B.jt = 0;
  for (let k = 0; k + 1 < A.length; k++) {
    const a = A[k], b = A[k + 1];
    const out = (p) => { const dx = p[0] - cs, dy = p[1] - cy, l = Math.hypot(dx, dy); return [p[0] + (dx / l) * w, p[1] + (dy / l) * w]; };
    const ao = out(a), bo = out(b);
    polyDir(B, [F.P(a[0], a[1], 0.02), F.P(b[0], b[1], 0.02), F.P(bo[0], bo[1], 0.02), F.P(ao[0], ao[1], 0.02)], cols.frame ?? cols.wall, F.N);
    // (no extrados side face: a 5 cm sliver facing the sky reads as a white light-leak line under grazing sun)
  }
}

/**
 * Hipped / mansard roof over the rectangle [u0,u1]×[v0,v1]: rings = [{ inset, y }, …] from the eave up (inset may be
 * negative = overhang). abut: { w, e, n, s } sides that run into a taller block (no hip there: the ring keeps the full
 * extent on that side and no face is built). Last ring: flat top (top: 'flat' | 'none' | material name).
 */
export function hipRoof(B, u0, u1, v0, v1, rings, col, { abut = {}, top = 'flat', topCol = col, mat = 'roof', skip = null } = {}) {
  const R = rings.map((r) => {
    const ix = (side) => (abut[side] ? 0 : r.inset);
    let a = u0 + ix('w'), b = u1 - ix('e'), c = v0 + ix('n'), d = v1 - ix('s');
    if (a > b) a = b = (a + b) / 2;
    if (c > d) c = d = (c + d) / 2;
    return { a, b, c, d, y: r.y };
  });
  B.use(mat); B.jt = 0;
  for (let k = 0; k + 1 < R.length; k++) {
    const p = R[k], q = R[k + 1];
    const faces = {
      n: [[p.a, p.y, p.c], [p.b, p.y, p.c], [q.b, q.y, q.c], [q.a, q.y, q.c]],
      s: [[p.b, p.y, p.d], [p.a, p.y, p.d], [q.a, q.y, q.d], [q.b, q.y, q.d]],
      w: [[p.a, p.y, p.d], [p.a, p.y, p.c], [q.a, q.y, q.c], [q.a, q.y, q.d]],
      e: [[p.b, p.y, p.c], [p.b, p.y, p.d], [q.b, q.y, q.d], [q.b, q.y, q.c]],
    };
    for (const side of ['n', 's', 'w', 'e']) {
      if (abut[side] || (skip && skip(side, k))) continue;
      const pts = dedupe(faces[side]);
      if (pts.length >= 3) polyDir(B, pts, col, { n: [0, 1, -1], s: [0, 1, 1], w: [-1, 1, 0], e: [1, 1, 0] }[side]);
    }
  }
  const t = R[R.length - 1];
  if (top !== 'none' && t.b - t.a > 0.01 && t.d - t.c > 0.01) {
    const prev = B.use(top === 'flat' ? mat : top);
    polyDir(B, [[t.a, t.y, t.c], [t.b, t.y, t.c], [t.b, t.y, t.d], [t.a, t.y, t.d]], topCol, [0, 1, 0]);
    B.use(prev);
  }
  return R;
}
function dedupe(pts) {
  const out = [];
  for (const p of pts) if (!out.some((q) => Math.abs(q[0] - p[0]) < 1e-4 && Math.abs(q[1] - p[1]) < 1e-4 && Math.abs(q[2] - p[2]) < 1e-4)) out.push(p);
  return out;
}

/** Cornice profile (out, up) from the wall at height 0: classical stack, total projection `proj`, height `h`. */
export function corniceProfile(proj, h) {
  const p = proj, q = h;
  return [[0, 0], [p * 0.12, 0], [p * 0.12, q * 0.12], [p * 0.2, q * 0.16], [p * 0.2, q * 0.3], [p * 0.82, q * 0.42],
    [p * 0.82, q * 0.5], [p, q * 0.55], [p, q * 0.82], [p * 0.92, q * 0.88], [p * 0.92, q], [0, q]];
}
export const bandProfile = (proj, h) => [[0, 0], [proj, h * 0.15], [proj, h * 0.85], [0, h]];

/** Parts of the sign atlas (textures.js), 1024 x 512, pixels from the top left. */
export const SIGN_SIZE = [1024, 2048];
export const SIGN_REGIONS = {
  clock: [0, 0, 256, 256], sbbBox: [256, 0, 564, 128], sbbText: [0, 384, 822, 512], hallText: [0, 256, 1024, 352],
  track: [564, 0, 1024, 72], services: [564, 72, 1024, 144], visitor: [564, 144, 824, 184], info: [824, 144, 936, 184], cafe: [564, 184, 794, 220], station: [794, 184, 1024, 220], flowers: [564, 220, 794, 256], bakery: [794, 220, 1024, 256],
  departures: [256, 128, 356, 256], map: [356, 128, 456, 256], lake: [456, 128, 564, 256], ticket: [822, 352, 922, 512], alps: [922, 352, 1024, 512],
  ...QUAY,                                                                                // (platforms: quay-pictures.js)
};
/** Corners of a region: foot left, foot right, head right, head left. */
export const signUV = (key) => { const [x0, t, x1, b] = SIGN_REGIONS[key], [W, H] = SIGN_SIZE, [a, c, e, f] = [x0 / W, x1 / W, 1 - b / H, 1 - t / H]; return [[a, e], [c, e], [c, f], [a, f]]; };
/** A picture of the sign atlas on a face, the right way round for whoever looks at it. */
export function picture(B, F, s0, s1, y0, y1, d, key) {
  const flip = F.t[0] * F.n[1] - F.t[1] * F.n[0] < 0, [l, r] = flip ? [s1, s0] : [s0, s1];
  B.use('sign'); B.jt = 0; polyDir(B, [F.P(l, y0, d), F.P(r, y0, d), F.P(r, y1, d), F.P(l, y1, d)], [1, 1, 1], F.N, signUV(key));
}
