// Retaining walls (Wave 9): OSM barrier=retaining_wall, way-edge banks and drops found in the heightfield,
// road tunnel portals (pipeline/walls/build.py). Owner: walls (ground agent).
// Geometry per wall: a vertical face on the low side from the buried foot to the coping, a coping slab
// (lip, top, back lip) and a back face buried in the high ground; end caps. Terrain stage 12
// (pipeline/terrain/condition_corridors.py) makes the ground step at the wall line.
// Two merged meshes = 2 draw calls: stone ashlar (old town, OSM walls, paths, stairs; tinted molasse or
// limestone per wall) and grey concrete (road walls, portals). World-space UVs, vertex colours for the
// per-wall tone, a damp darker foot and the dark portal openings.
import { parseWalls, WALLS_FILE, THICK, COPING } from './format.js';
import { loadPbrSet } from '../../core/pbr.js';

const TILE_STONE = 1.6, TILE_CONC = 2.5, TILE_CAP = 3.0; // m per texture repeat

function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

/** Build {position, normal, uv, color, index} arrays for a list of walls. */
export function buildWallArrays(walls) {
  // two outputs: the walls (stone / concrete) and the ground caps over bank and OSM walls' backfill (`cap`)
  const mk = () => ({ P: [], N: [], U: [], C: [], I: [], v: 0 });
  const wallBuf = mk(), capBuf = mk();
  let cur = wallBuf;
  let tint = [1, 1, 1];
  const quad = (a, b, c, d, n, uv, col) => { // a,b,c,d counter-clockwise seen from n
    const o = cur;
    for (const [p, t, k] of [[a, uv[0], col[0]], [b, uv[1], col[1]], [c, uv[2], col[2]], [d, uv[3], col[3]]]) {
      o.P.push(p[0], p[1], p[2]); o.N.push(n[0], n[1], n[2]); o.U.push(t[0], t[1]); o.C.push(k * tint[0], k * tint[1], k * tint[2]);
    }
    o.I.push(o.v, o.v + 1, o.v + 2, o.v, o.v + 2, o.v + 3); o.v += 4;
  };
  // quad from 4 corners in any loop order, wound to face n; world-space UVs (planar on the face)
  const quadN = (a, b, c, d, n, col, tile) => {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const fw = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
    const pts = fw ? [a, b, c, d] : [d, c, b, a];
    const cs0 = Array.isArray(col) ? col : [col, col, col, col], cs = fw ? cs0 : [cs0[3], cs0[2], cs0[1], cs0[0]];
    const flat = Math.abs(n[1]) > 0.5;
    const uv = pts.map((p) => flat ? [p[0] / tile, p[2] / tile] : [(p[0] * n[2] - p[2] * n[0]) / tile, p[1] / tile]);
    quad(pts[0], pts[1], pts[2], pts[3], n, uv, cs);
  };
  // w12: through-barrel of a short tunnel, headwall to headwall: floor, walls and ceiling in ~3 m slices,
  // daylight near both mouths falling to the lit-tunnel level inside, a light strip every ~6 m
  const BEND_OV = 0.6; // m
  const barrel = (w, tone) => {
    const [ow] = w.open || [7, 4.5], h = ow / 2;
    const pts = w.pts;
    let tot = 0; for (let k = 0; k + 1 < pts.length; k++) tot += Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].z - pts[k].z);
    const lum = (s) => { const e = Math.min(s, tot - s); return tone * (0.12 + 0.55 * Math.exp(-e / 4)); };
    let s0 = 0, nextLight = 3;
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = pts[k], b = pts[k + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
      if (len < 1e-3) continue;
      const nx = -(b.z - a.z) / len, nz = (b.x - a.x) / len; // right of the direction
      const S = Math.max(1, Math.ceil(len / 3));
      for (let j = 0; j < S; j++) {
        const t0 = j / S, t1 = (j + 1) / S, sa = s0 + len * t0, sb = s0 + len * t1;
        const P = (t, o, top) => {
          const y = top ? a.yt + (b.yt - a.yt) * t : a.yb + (b.yb - a.yb) * t;
          return [a.x + (b.x - a.x) * t + nx * o, y, a.z + (b.z - a.z) * t + nz * o];
        };
        const ca = lum(sa), cb = lum(sb);
        // w13: floor, walls and ceiling run BEND_OV past each inner joint, so the outer side of a bend has no slit
        const u0 = j === 0 && k > 0 ? -BEND_OV / len : t0, u1 = j === S - 1 && k + 2 < pts.length ? t1 + BEND_OV / len : t1;
        quadN(P(u0, -h, false), P(u1, -h, false), P(u1, h, false), P(u0, h, false), [0, 1, 0], [ca * 0.55, cb * 0.55, cb * 0.55, ca * 0.55], TILE_CONC);
        quadN(P(u0, -h, true), P(u1, -h, true), P(u1, h, true), P(u0, h, true), [0, -1, 0], [ca * 0.7, cb * 0.7, cb * 0.7, ca * 0.7], TILE_CONC);
        quadN(P(u0, -h, false), P(u1, -h, false), P(u1, -h, true), P(u0, -h, true), [nx, 0, nz], [ca, cb, cb, ca], TILE_CONC);
        quadN(P(u0, h, false), P(u1, h, false), P(u1, h, true), P(u0, h, true), [-nx, 0, -nz], [ca, cb, cb, ca], TILE_CONC);
        while (nextLight >= sa && nextLight < sb && nextLight < tot - 2) { // ceiling light strip
          const tm = (nextLight - s0) / len, dt = 0.4 / len, yl = (q) => P(q, 0, true)[1] - 0.02;
          const L0 = P(tm - dt, -0.5, true), L1 = P(tm + dt, -0.5, true), L2 = P(tm + dt, 0.5, true), L3 = P(tm - dt, 0.5, true);
          L0[1] = yl(tm - dt); L1[1] = yl(tm + dt); L2[1] = yl(tm + dt); L3[1] = yl(tm - dt);
          quadN(L0, L1, L2, L3, [0, -1, 0], 1.6, TILE_CONC);
          nextLight += 6;
        }
      }
      s0 += len;
    }
  };
  walls.forEach((w, wi) => {
    // stone: between grey-green molasse and grey-beige limestone, darker than the raw scan; concrete: grey
    const h = hash(wi + w.pts[0].x * 0.13), h2 = hash(wi * 3.1 + w.pts[0].z * 0.07);
    const tone = w.mat === 1 ? 0.5 + 0.12 * h : 0.44 + 0.14 * h;
    tint = w.mat === 1 ? [1, 1, 0.98] : (h2 < 0.55 ? [0.92, 0.97, 0.9] : [1.04, 1.0, 0.9]);
    const tile = w.mat === 1 ? TILE_CONC : TILE_STONE;
    const T = w.kind === 'portal' ? 0.8 : THICK;
    const tunnel = w.kind === 'portal' && w.open && (w.depth > 2 || w.thru) && w.y0 != null;
    if (w.kind === 'barrel') { barrel(w, tone); return; }
    let s0 = 0;
    for (let k = 0; k + 1 < w.pts.length; k++) {
      const a = w.pts[k], b = w.pts[k + 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const s1 = s0 + len;
      const ua = s0 / tile, ub = s1 / tile;
      const foot = (yb, y) => tone * (0.72 + 0.28 * Math.min(1, Math.max(0, (y - yb) / 1.2)));
      const n = [(a.nx + b.nx) / 2, 0, (a.nz + b.nz) / 2];
      const nl = Math.hypot(n[0], n[2]) || 1; n[0] /= nl; n[2] /= nl;
      const at = (p, off, y) => [p.x + p.nx * off, y, p.z + p.nz * off];
      // front face (seen from the low side: +n). Points ordered so the winding faces +n for side ±1.
      const fl = w.side > 0 ? [a, b] : [b, a], ul = w.side > 0 ? [ua, ub] : [ub, ua];
      const [p, q] = fl, [up, uq] = ul;
      const cp = p.yt - COPING, cq = q.yt - COPING;
      // w12 (ouchy-w12-04): the face runs up behind the coping lip to the top. Stopping at the lip's foot left
      // its 6 cm overhang open underneath: seen from below, a slit of sky through the hollow coping slab
      if (!tunnel) quad(at(p, 0, p.yb), at(q, 0, q.yb), at(q, 0, q.yt), at(p, 0, p.yt), n,
        [[up, p.yb / tile], [uq, q.yb / tile], [uq, q.yt / tile], [up, p.yt / tile]],
        [foot(p.yb, p.yb), foot(q.yb, q.yb), foot(q.yb, q.yt), foot(p.yb, p.yt)]);
      // coping lip (front), top, back lip
      const o1 = 0.06, o2 = -(T + 0.06);
      const ct = tone * 1.06;
      quad(at(p, o1, cp), at(q, o1, cq), at(q, o1, q.yt), at(p, o1, p.yt), n,
        [[up, cp / tile], [uq, cq / tile], [uq, q.yt / tile], [up, p.yt / tile]], [ct, ct, ct, ct]);
      quad(at(p, o1, p.yt), at(q, o1, q.yt), at(q, o2, q.yt), at(p, o2, p.yt), [0, 1, 0],
        [[up, 0], [uq, 0], [uq, (T + 0.12) / tile], [up, (T + 0.12) / tile]], [ct, ct, ct, ct]);
      const m = [-n[0], 0, -n[2]];
      quad(at(q, o2, cq), at(p, o2, cp), at(p, o2, p.yt), at(q, o2, q.yt), m,
        [[uq, cq / tile], [up, cp / tile], [up, p.yt / tile], [uq, q.yt / tile]], [ct, ct, ct, ct]);
      // back face, buried ~1 m into the high ground (or down to the way behind a parapet)
      const bp = cp - 1.3, bq = cq - 1.3;
      if (!tunnel) quad(at(q, -T, bq), at(p, -T, bp), at(p, -T, cp), at(q, -T, cq), m,
        [[uq, bq / tile], [up, bp / tile], [up, cp / tile], [uq, cq / tile]], [tone, tone, tone, tone]);
      // backfill cap (w11): terrain stage 12 brings every vertex behind the face that shares a grid triangle
      // with the ground in front down to that ground, so no triangle crosses the face; the trough is covered
      // here, at the high side's level, as deep as the triangles sloping out of it (up to 5.7 m, short of
      // ways and buildings). Bank / OSM walls: a ground cap (grass, its own mesh); drop walls: the walkable
      // verge between the road edge and the parapet (the wall's own stone or concrete). A skirt down its
      // back edge where it stops short of the high ground.
      const bk = Math.min(p.back, q.back);
      if (bk > T + 0.3) {
        const drop = w.kind === 'drop';
        const lift = drop ? 1.0 - COPING : 0;
        const gp = cp - lift + 0.05, gq = cq - lift + 0.05, B = -bk;
        const sv = tint;
        if (drop) {
          const g0 = tone * 0.92;
          quad(at(p, o2, gp), at(q, o2, gq), at(q, B, gq), at(p, B, gp), [0, 1, 0],
            [[up, 0], [uq, 0], [uq, (bk - T) / tile], [up, (bk - T) / tile]], [g0, g0, g0, g0]);
        } else {
          cur = capBuf; tint = [1, 1, 1];
          const gt = TILE_CAP, c0 = 0.5 + 0.1 * h2;
          quad(at(p, o2, gp), at(q, o2, gq), at(q, B, gq), at(p, B, gp), [0, 1, 0],
            [[s0 / gt, 0], [s1 / gt, 0], [s1 / gt, (bk - T) / gt], [s0 / gt, (bk - T) / gt]], [c0, c0, c0, c0]);
          cur = wallBuf;
        }
        tint = sv;
        const fp = Math.min(p.yb, gp - 0.5), fq = Math.min(q.yb, gq - 0.5);
        quad(at(q, B, fq), at(p, B, fp), at(p, B, gp), at(q, B, gq), m,
          [[uq, fq / tile], [up, fp / tile], [up, gp / tile], [uq, gq / tile]], [tone * 0.8, tone * 0.8, tone * 0.8, tone * 0.8]);
      }
      s0 = s1;
    }
    // end caps
    const ends = [[w.pts[0], w.pts[1]], [w.pts[w.pts.length - 1], w.pts[w.pts.length - 2]]];
    for (const [e, o] of ends) {
      const dx = e.x - o.x, dz = e.z - o.z, L = Math.hypot(dx, dz) || 1;
      const d = [dx / L, 0, dz / L]; // outward along the wall
      // corners: front (off 0.06) and back (-(T+0.06)); winding seen from +d
      const f = [e.x + e.nx * 0.06, e.z + e.nz * 0.06], bk = [e.x - e.nx * (T + 0.06), e.z - e.nz * (T + 0.06)];
      if (Math.min(e.back, o.back) > T + 0.3) { // the slab's end: from the wall's back to the slab's back edge, foot to ground
        const eb = Math.min(e.back, o.back), gb = [e.x - e.nx * eb, e.z - e.nz * eb];
        const rx0 = -dz / L, rz0 = dx / L;
        const fr0 = (bk[0] - e.x) * rx0 + (bk[1] - e.z) * rz0 > (gb[0] - e.x) * rx0 + (gb[1] - e.z) * rz0;
        const [r0, l0] = fr0 ? [gb, bk] : [bk, gb];
        const yg = e.yt - (w.kind === 'drop' ? 1.0 : COPING) + 0.05, y0 = Math.min(e.yb, yg - 0.5), c1 = tone * 0.8;
        quad([l0[0], y0, l0[1]], [r0[0], y0, r0[1]], [r0[0], yg, r0[1]], [l0[0], yg, l0[1]], d,
          [[0, y0 / tile], [(eb - T) / tile, y0 / tile], [(eb - T) / tile, yg / tile], [0, yg / tile]], [c1, c1, c1, c1]);
      }
      // right of +d is (-dz, dx); choose order so the quad faces +d
      const rx = -d[2], rz = d[0];
      const fr = (f[0] - e.x) * rx + (f[1] - e.z) * rz > 0;
      const [r, l] = fr ? [bk, f] : [f, bk]; // f on the +(rx, rz) side = the viewer's left
      const yb = e.yb, yt = e.yt, c0 = tone * 0.9;
      quad([l[0], yb, l[1]], [r[0], yb, r[1]], [r[0], yt, r[1]], [l[0], yt, l[1]], d,
        [[0, yb / tile], [(T + 0.12) / tile, yb / tile], [(T + 0.12) / tile, yt / tile], [0, yt / tile]], [c0, c0, c0, c0]);
    }
    // recessed tunnel (gare-w10-02): the headwall face around the opening, a box D m deep (floor, walls,
    // ceiling with lights) fading to dark, and a concrete lid with skirts over it (terrain stage 12 digs
    // the ground out of the box)
    if (tunnel) {
      const [ow, oh] = w.open, a = w.pts[0], b = w.pts[w.pts.length - 1];
      const ux0 = b.x - a.x, uz0 = b.z - a.z, ul = Math.hypot(ux0, uz0) || 1, ux = ux0 / ul, uz = uz0 / ul;
      const cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, nx = a.nx, nz = a.nz, D = w.depth;
      const Pt = (l, o, y) => [cx + ux * l + nx * o, y, cz + uz * l + nz * o];
      const n = [nx, 0, nz], m = [-nx, 0, -nz], U = [ux, 0, uz], Um = [-ux, 0, -uz];
      const Lh = ul / 2, h = ow / 2, y0 = w.y0, yb = a.yb, cp = a.yt - COPING, yo = y0 + oh;
      const tf = tone, tl = tile;
      // headwall face: left, right, above and below the opening
      quadN(Pt(-Lh, 0, yb), Pt(-h, 0, yb), Pt(-h, 0, cp), Pt(-Lh, 0, cp), n, tf, tl);
      quadN(Pt(h, 0, yb), Pt(Lh, 0, yb), Pt(Lh, 0, cp), Pt(h, 0, cp), n, tf, tl);
      if (cp > yo) quadN(Pt(-h, 0, yo), Pt(h, 0, yo), Pt(h, 0, cp), Pt(-h, 0, cp), n, tf, tl);
      quadN(Pt(-h, 0, yb), Pt(h, 0, yb), Pt(h, 0, y0), Pt(-h, 0, y0), n, tf * 0.8, tl);
      if (w.thru) return; // the barrel (its own entry) runs from here to the far mouth
      // interior, in depth slices: the light falls off into the hill
      const S = 8, lum = (o) => Math.max(0.015, 0.32 * Math.pow(1 - o / D, 1.6));
      for (let k = 0; k < S; k++) {
        const o0 = -(D * k) / S, o1 = -(D * (k + 1)) / S, c0 = lum(-o0), c1 = lum(-o1);
        quadN(Pt(-h, o0, y0 + 0.03), Pt(h, o0, y0 + 0.03), Pt(h, o1, y0 + 0.03), Pt(-h, o1, y0 + 0.03), [0, 1, 0], [c0 * 0.7, c0 * 0.7, c1 * 0.7, c1 * 0.7], tl);
        quadN(Pt(-h, o0, yo), Pt(h, o0, yo), Pt(h, o1, yo), Pt(-h, o1, yo), [0, -1, 0], [c0 * 0.8, c0 * 0.8, c1 * 0.8, c1 * 0.8], tl);
        quadN(Pt(-h, o0, y0), Pt(-h, o1, y0), Pt(-h, o1, yo), Pt(-h, o0, yo), U, [c0, c1, c1, c0], tl);
        quadN(Pt(h, o0, y0), Pt(h, o1, y0), Pt(h, o1, yo), Pt(h, o0, yo), Um, [c0, c1, c1, c0], tl);
        // a light strip on the ceiling every slice
        const om = (o0 + o1) / 2, L = Math.max(0.5, 1.6 * lum(-om) / 0.32 + 0.35);
        quadN(Pt(-0.5, om - 0.4, yo - 0.02), Pt(0.5, om - 0.4, yo - 0.02), Pt(0.5, om + 0.4, yo - 0.02), Pt(-0.5, om + 0.4, yo - 0.02), [0, -1, 0], L, tl);
      }
      quadN(Pt(-h, -D, y0), Pt(h, -D, y0), Pt(h, -D, yo), Pt(-h, -D, yo), n, 0.01, tl);
      // lid over the dug-out ground (stage 12: |l| <= Lh + 0.5, depth 0.3..D), one grid cell beyond it
      const LW = Lh + 0.5 + 3.0, L0 = -T, L1 = -(D + 3.0), ly = a.yt - COPING + 0.05, ld = Math.min(yb, y0 - 0.6);
      const lc = tone * 0.85;
      quadN(Pt(-LW, L0, ly), Pt(LW, L0, ly), Pt(LW, L1, ly), Pt(-LW, L1, ly), [0, 1, 0], lc, TILE_CONC);
      quadN(Pt(-LW, L0, ld), Pt(-LW, L1, ld), Pt(-LW, L1, ly), Pt(-LW, L0, ly), Um, lc * 0.9, TILE_CONC);
      quadN(Pt(LW, L0, ld), Pt(LW, L1, ld), Pt(LW, L1, ly), Pt(LW, L0, ly), U, lc * 0.9, TILE_CONC);
      quadN(Pt(-LW, L1, ld), Pt(LW, L1, ld), Pt(LW, L1, ly), Pt(-LW, L1, ly), m, lc * 0.9, TILE_CONC);
      for (const s of [-1, 1]) // wing faces beside the headwall
        quadN(Pt(s * Lh, L0, ld), Pt(s * LW, L0, ld), Pt(s * LW, L0, ly), Pt(s * Lh, L0, ly), n, lc * 0.9, TILE_CONC);
    }
    // portal opening (no interior data): a dark arch-topped panel 3 cm proud of the face
    if (w.kind === 'portal' && w.open && !tunnel) {
      const [ow, oh] = w.open, a = w.pts[0], b = w.pts[w.pts.length - 1];
      const cx = (a.x + b.x) / 2 + a.nx * 0.03, cz = (a.z + b.z) / 2 + a.nz * 0.03, y0 = a.yb + 0.6;
      const tx = (b.x - a.x), tz = (b.z - a.z), tl = Math.hypot(tx, tz) || 1;
      const ux = tx / tl, uz = tz / tl, h = ow / 2;
      const n = [a.nx, 0, a.nz];
      const seg = 8, dark = 0.035;
      for (let k = 0; k < seg; k++) { // vertical strips, top follows a flat arch
        const t0 = -1 + (2 * k) / seg, t1 = -1 + (2 * (k + 1)) / seg;
        const top = (t) => y0 + oh - 0.6 * oh * 0.25 * t * t;
        const p0 = [cx + ux * h * t0, cz + uz * h * t0], p1 = [cx + ux * h * t1, cz + uz * h * t1];
        const [L, R] = w.side > 0 ? [p0, p1] : [p1, p0];
        const [tL, tR] = w.side > 0 ? [t0, t1] : [t1, t0];
        quad([L[0], y0, L[1]], [R[0], y0, R[1]], [R[0], top(tR), R[1]], [L[0], top(tL), L[1]], n,
          [[0, 0], [0, 0], [0, 0], [0, 0]], [dark, dark, dark, dark]);
      }
    }
  });
  const out = (o) => ({ position: new Float32Array(o.P), normal: new Float32Array(o.N), uv: new Float32Array(o.U), color: new Float32Array(o.C),
    index: o.v > 65535 ? new Uint32Array(o.I) : new Uint16Array(o.I) });
  return { ...out(wallBuf), cap: out(capBuf) };
}

export default {
  name: 'walls',
  async load(ctx) {
    const { THREE, scene } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:walls';
    scene.add(root);
    let walls = [];
    try {
      walls = parseWalls(await ctx.assets.loadJSON(WALLS_FILE));
    } catch (err) {
      console.warn('[walls] no data', err);
    }
    const shadows = ctx.quality?.shadows !== false;
    const meshes = [];
    const make = (list, color, rough, setName, pick = (x) => x) => {
      if (!list.length) return null;
      const a = pick(buildWallArrays(list));
      if (!a.index.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
      g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
      g.setIndex(new THREE.BufferAttribute(a.index, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, vertexColors: true });
      const mesh = new THREE.Mesh(g, m);
      mesh.name = `walls:${setName}`;
      mesh.castShadow = shadows; mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
      meshes.push(mesh);
      // CC0 maps after `ready` (flat colour until then)
      setTimeout(() => loadPbrSet(ctx, setName).then((set) => {
        if (!set) return;
        const maps = { ...set.maps };
        delete maps.aoMap; delete maps.metalnessMap; // no uv1; metalness stays 0
        Object.assign(m, maps);
        m.color.set(0xffffff);
        m.needsUpdate = true;
      }).catch(() => {}), 3000);
      return mesh;
    };
    make(walls.filter((w) => w.mat !== 1), 0x7f7c70, 0.92, 'hero-stfrancois-ashlar');
    make(walls.filter((w) => w.mat === 1), 0x8a8984, 0.9, 'props-limestone');
    // ground caps over the bank / OSM walls' backfill: one more draw call, the terrain's grass set
    make(walls.filter((w) => w.kind === 'bank' || w.kind === 'osm'), 0x6f7a4a, 0.97, 'ground-grass', (a) => a.cap);
    const tris = meshes.reduce((s, m) => s + m.geometry.index.count / 3, 0);
    return {
      root, count: walls.length, triangles: tris,
      update() {},
      dispose() {
        scene.remove(root);
        for (const m of meshes) { m.geometry.dispose(); m.material.dispose(); }
      },
    };
  },
};
