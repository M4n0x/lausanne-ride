// Tiny mesh builder for the boats kit. Node-safe (plain arrays, no three.js). Owner: boats agent.
// Every vertex carries: position, normal, part (material id, see PART), mask (BITS group it belongs to),
// aux (animation: 1 = swings with the main boom, 2 = swings with the jib, ≥ 10 = flag, 10 + metres
// from the hoist), morph / morphN (motorboat hull offset from the sailboat hull, same topology).

export const PART = Object.freeze({
  HULL: 0, STRIPE: 1, BOOT: 2, ANTIFOUL: 3, DECK: 4, TEAK: 5, SUPER: 6, GLASS: 7, ALU: 8, STEEL: 9,
  COVER: 10, SAIL: 11, ROPE: 12, FENDER: 13, BLACK: 14, VARNISH: 15, SWHITE: 16, WINDOWS: 17,
  PADDLE: 18, FUNNEL: 19, FUNNEL_TOP: 20, GOLD: 21, FLAG_CH: 22, FLAG_VD: 23, RAIL: 24, RED: 25,
  PILE: 26, SDECK: 27, CONCRETE: 28, PONTOON_SIDE: 29, SIGN: 30, ROCK: 31, GREEN: 32,
});

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

export function createBuilder() {
  const P = [], N = [], PT = [], MK = [], AX = [], MO = [], MN = [], I = [];
  let n = 0;
  function vert(p, nn, part, mask, aux = 0, mo = null, mn = null) {
    P.push(p[0], p[1], p[2]); N.push(nn[0], nn[1], nn[2]); PT.push(part); MK.push(mask); AX.push(aux);
    MO.push(...(mo || [0, 0, 0])); MN.push(...(mn || [0, 0, 0]));
    return n++;
  }
  function tri(a, b, c) { I.push(a, b, c); }

  function surfNormal(f, u, v, u0, u1, v0, v1) {
    const e = 1e-3;
    for (let k = 0; k < 4; k++) {
      const uu = Math.min(u1 - e, Math.max(u0 + e, u)), vv = Math.min(v1 - e, Math.max(v0 + e, v));
      const du = sub(f(uu + e, vv), f(uu - e, vv));
      const dv = sub(f(uu, vv + e), f(uu, vv - e));
      const c = cross(du, dv);
      if (len(c) > 1e-12) return norm(c);
      // degenerate (pointed bow / pole): probe a little further inside
      u = u + (u <= u0 + e ? 4 * e : u >= u1 - e ? -4 * e : 0);
      v = v + (v <= v0 + e ? 4 * e : v >= v1 - e ? -4 * e : 0);
    }
    return [0, 1, 0];
  }

  /**
   * Parametric surface over us × vs (ascending parameter lists). Normal = ∂u × ∂v (flip to invert).
   * g: optional second surface with the same parametrisation (motor hull) → morph attributes.
   */
  function grid(f, us, vs, part, mask, { flip = false, g = null, aux = 0 } = {}) {
    const u0 = us[0], u1 = us[us.length - 1], v0 = vs[0], v1 = vs[vs.length - 1];
    const idx = [];
    for (const v of vs) {
      const row = [];
      for (const u of us) {
        const p = f(u, v);
        let nn = surfNormal(f, u, v, u0, u1, v0, v1);
        if (flip) nn = [-nn[0], -nn[1], -nn[2]];
        let mo = null, mn = null;
        if (g) {
          const q = g(u, v);
          let gn = surfNormal(g, u, v, u0, u1, v0, v1);
          if (flip) gn = [-gn[0], -gn[1], -gn[2]];
          mo = sub(q, p); mn = sub(gn, nn);
        }
        row.push(vert(p, nn, part, mask, typeof aux === 'function' ? aux(p) : aux, mo, mn));
      }
      idx.push(row);
    }
    for (let j = 0; j + 1 < vs.length; j++) {
      for (let i = 0; i + 1 < us.length; i++) {
        const a = idx[j][i], b = idx[j][i + 1], c = idx[j + 1][i + 1], d = idx[j + 1][i];
        if (flip) { tri(a, c, b); tri(a, d, c); } else { tri(a, b, c); tri(a, c, d); }
      }
    }
    return idx;
  }

  /** Flat polygon fan (convex, points in order); normal given. */
  function fan(pts, nn, part, mask, { aux = 0, morph = null } = {}) {
    nn = norm(nn);
    const ids = pts.map((p, k) => vert(p, nn, part, mask, aux, morph ? morph[k] : null, null));
    // orient so the winding agrees with nn
    const c = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
    const ok = c[0] * nn[0] + c[1] * nn[1] + c[2] * nn[2] >= 0;
    for (let k = 1; k + 1 < ids.length; k++) ok ? tri(ids[0], ids[k], ids[k + 1]) : tri(ids[0], ids[k + 1], ids[k]);
  }

  /** Tube along a polyline. r: number or (k, t) => radius. seg sides; caps optional. */
  function tube(pts, r, seg, part, mask, { aux = 0, cap = false, ellipse = 1 } = {}) {
    const rows = [];
    const m = pts.length;
    for (let k = 0; k < m; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(m - 1, k + 1)];
      const t = norm(sub(b, a));
      const ref = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const s1 = norm(cross(t, ref)), s2 = cross(s1, t);
      const rr = typeof r === 'function' ? r(k, k / (m - 1)) : r;
      const row = [];
      for (let i = 0; i <= seg; i++) {
        const ang = (i / seg) * Math.PI * 2;
        const cx = Math.cos(ang), sy = Math.sin(ang) * ellipse;
        const nn = norm([s1[0] * cx + s2[0] * sy, s1[1] * cx + s2[1] * sy, s1[2] * cx + s2[2] * sy]);
        const p = [pts[k][0] + (s1[0] * cx + s2[0] * sy) * rr, pts[k][1] + (s1[1] * cx + s2[1] * sy) * rr, pts[k][2] + (s1[2] * cx + s2[2] * sy) * rr];
        row.push(vert(p, nn, part, mask, typeof aux === 'function' ? aux(p) : aux));
      }
      rows.push(row);
    }
    for (let k = 0; k + 1 < m; k++) {
      for (let i = 0; i < seg; i++) {
        const a = rows[k][i], b = rows[k][i + 1], c = rows[k + 1][i + 1], d = rows[k + 1][i];
        tri(a, b, c); tri(a, c, d);
      }
    }
    if (cap) {
      for (const [k, sgn] of [[0, -1], [m - 1, 1]]) {
        const a = pts[Math.max(0, k - 1)], b = pts[Math.min(m - 1, k + 1)];
        const t = norm(sub(b, a)).map((x) => x * sgn);
        const ring = rows[k].slice(0, seg).map((id) => [P[id * 3], P[id * 3 + 1], P[id * 3 + 2]]);
        fan(ring, t, part, mask, { aux });
      }
    }
    return rows;
  }

  /** Axis-aligned-ish box from 8 corners helper: centre, half sizes, flat normals. */
  function box(c, h, part, mask, { aux = 0, skipBottom = true } = {}) {
    const [x, y, z] = c, [a, b, d] = h;
    const faces = [
      [[1, 0, 0], [[x + a, y - b, z - d], [x + a, y + b, z - d], [x + a, y + b, z + d], [x + a, y - b, z + d]]],
      [[-1, 0, 0], [[x - a, y - b, z + d], [x - a, y + b, z + d], [x - a, y + b, z - d], [x - a, y - b, z - d]]],
      [[0, 1, 0], [[x - a, y + b, z - d], [x - a, y + b, z + d], [x + a, y + b, z + d], [x + a, y + b, z - d]]],
      [[0, 0, 1], [[x - a, y - b, z + d], [x + a, y - b, z + d], [x + a, y + b, z + d], [x - a, y + b, z + d]]],
      [[0, 0, -1], [[x + a, y - b, z - d], [x - a, y - b, z - d], [x - a, y + b, z - d], [x + a, y + b, z - d]]],
    ];
    if (!skipBottom) faces.push([[0, -1, 0], [[x - a, y - b, z - d], [x + a, y - b, z - d], [x + a, y - b, z + d], [x - a, y - b, z + d]]]);
    for (const [nn, pts] of faces) fan(pts, nn, part, mask, { aux });
  }

  function finish() {
    return {
      position: new Float32Array(P), normal: new Float32Array(N), part: new Float32Array(PT),
      mask: new Float32Array(MK), aux: new Float32Array(AX), morph: new Float32Array(MO), morphN: new Float32Array(MN),
      index: n > 65535 ? new Uint32Array(I) : new Uint16Array(I), vertexCount: n, triangleCount: I.length / 3,
    };
  }
  return { vert, tri, grid, fan, tube, box, finish, get count() { return n; } };
}

export const range = (a, b, k, pow = 1) => Array.from({ length: k + 1 }, (_, i) => a + (b - a) * Math.pow(i / k, pow));
