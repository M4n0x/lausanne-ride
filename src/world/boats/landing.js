// CGN landing gear at the Ouchy landing stage (where the steamer lies): fender piles + timber walers
// along the pier face, cast-iron bollards, the steamer's mooring lines (bow, stern, two springs),
// two boarding gangways, the landing-stage hut and CGN signage lettered with a stroke font (our own,
// no logo files). Node-safe; built in world space (y relative to the lake), then merged into the
// steamer mesh in the steamer's frame (no extra draw call). Owner: boats agent.
import { createBuilder, PART, range } from './builder.js';
import { BITS } from './format.js';
import { steamerDims } from './steamer.js';

const H = BITS.HULL;
// west face of landing stage 3 (OSM way 108522505), south → north is A → B
export const PIER_FACE = Object.freeze({ a: [-536.8, 1011.0], b: [-544.4, 1040.2] });
// the landing stage itself (OSM way 108522505): a deck on piles out over the water, not in the terrain
export const STAGE = Object.freeze({
  ring: [[-528.5, 1013.2], [-531.5, 1012.4], [-536.8, 1011.0], [-540.2, 1024.1], [-544.4, 1040.2], [-539.5, 1041.5], [-536.2, 1042.4], [-531.8, 1025.8]],
  deck: 1.45,
});

// ---------------------------------------------------------------- stroke font (2 × 3 cell)
const G = {
  C: [[2, 3, 0, 3], [0, 3, 0, 0], [0, 0, 2, 0]],
  G: [[2, 3, 0, 3], [0, 3, 0, 0], [0, 0, 2, 0], [2, 0, 2, 1.4], [2, 1.4, 1, 1.4]],
  N: [[0, 0, 0, 3], [0, 3, 2, 0], [2, 0, 2, 3]],
  L: [[0, 3, 0, 0], [0, 0, 2, 0]],
  A: [[0, 0, 1, 3], [1, 3, 2, 0], [0.45, 1.2, 1.55, 1.2]],
  U: [[0, 3, 0, 0], [0, 0, 2, 0], [2, 0, 2, 3]],
  S: [[2, 3, 0, 3], [0, 3, 0, 1.5], [0, 1.5, 2, 1.5], [2, 1.5, 2, 0], [2, 0, 0, 0]],
  E: [[2, 3, 0, 3], [0, 3, 0, 0], [0, 0, 2, 0], [0, 1.5, 1.5, 1.5]],
  O: [[0, 0, 2, 0], [2, 0, 2, 3], [2, 3, 0, 3], [0, 3, 0, 0]],
  H: [[0, 0, 0, 3], [2, 0, 2, 3], [0, 1.5, 2, 1.5]],
  Y: [[0, 3, 1, 1.5], [2, 3, 1, 1.5], [1, 1.5, 1, 0]],
  '-': [[0.4, 1.5, 1.6, 1.5]],
  ' ': [],
};
export const textWidth = (s) => s.length * 2.9 - 0.9;

/** Lettering in a vertical plane: o = bottom-left (world), r = unit right vector (x, z), n = facing normal. */
export function letter(b, text, o, r, n, k, part = PART.SWHITE) {
  const w = 0.2 * k;
  text.split('').forEach((ch, i) => {
    for (const [x0, y0, x1, y1] of G[ch] || []) {
      const ax = (i * 2.9 + x0) * k, ay = y0 * k, bx = (i * 2.9 + x1) * k, by = y1 * k;
      const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
      const px = (-dy / L) * w / 2, py = (dx / L) * w / 2;           // stroke half-width (in the plane)
      const ex = (dx / L) * w / 2, ey = (dy / L) * w / 2;            // square caps
      const P = (u, v) => [o[0] + r[0] * u + n[0] * 0.012, o[1] + v, o[2] + r[1] * u + n[1] * 0.012];
      b.fan([P(ax - ex + px, ay - ey + py), P(bx + ex + px, by + ey + py), P(bx + ex - px, by + ey - py), P(ax - ex - px, ay - ey - py)], [n[0], 0, n[1]], part, H);
    }
  });
}

function signBoard(b, text, c, r, n, k, y0, pad = 0.18) {
  const w = textWidth(text) * k + 2 * pad, h = 3 * k + 2 * pad;
  const bl = [c[0] - r[0] * w / 2, y0, c[1] - r[1] * w / 2];
  const P = (u, v, off) => [bl[0] + r[0] * u + n[0] * off, bl[1] + v, bl[2] + r[1] * u + n[1] * off];
  b.fan([P(0, 0, 0), P(w, 0, 0), P(w, h, 0), P(0, h, 0)], [n[0], 0, n[1]], PART.SIGN, H);
  b.fan([P(0, 0, -0.04), P(0, h, -0.04), P(w, h, -0.04), P(w, 0, -0.04)], [-n[0], 0, -n[1]], PART.SWHITE, H);
  letter(b, text, [bl[0] + r[0] * pad, y0 + pad, bl[2] + r[1] * pad], r, n, k);
  return { w, h };
}

/**
 * steamer: { x, z, heading, ... } (boats.json); topAt(x, z) → pier deck height above the lake (m).
 * Returns builder output in WORLD space (y relative to the lake).
 */
export function buildLanding(steamer) {
  const b = createBuilder();
  const topAt = () => STAGE.deck;
  // ---------------------------------------------------------------- the stage deck, skirt, piles, end railings
  {
    const R = STAGE.ring, n0 = R.length, y = STAGE.deck;
    const cx = R.reduce((a, p) => a + p[0], 0) / n0, cz = R.reduce((a, p) => a + p[1], 0) / n0;
    const ring = R.map(([x, z]) => [x, y, z]);
    // deck: fan from the centroid (the ring is convex enough)
    for (let i = 0; i < n0; i++) b.fan([[cx, y, cz], ring[i], ring[(i + 1) % n0]], [0, 1, 0], PART.SDECK, H);
    for (let i = 0; i < n0; i++) {
      const [x0, , z0] = ring[i], [x1, , z1] = ring[(i + 1) % n0];
      const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.1) continue;
      let nx = (z1 - z0) / L, nz = -(x1 - x0) / L;
      if ((x0 - cx) * nx + (z0 - cz) * nz < 0) { nx = -nx; nz = -nz; }
      b.fan([[x0, y, z0], [x1, y, z1], [x1, y - 0.55, z1], [x0, y - 0.55, z0]], [nx, 0, nz], PART.SWHITE, H);
      for (let d = 0.4; d < L; d += 3.2) {
        const px = x0 + (x1 - x0) * d / L - nx * 0.3, pz = z0 + (z1 - z0) * d / L - nz * 0.3;
        b.tube([[px, -1.0, pz], [px, y - 0.5, pz]], 0.2, 6, PART.PILE, H);
      }
      // railings on the short ends (north and south); the long sides are the berth and the quay
      if (L < 6.5) b.grid((u, v) => [x0 + (x1 - x0) * u - nx * 0.05, y + v * 1.05, z0 + (z1 - z0) * u - nz * 0.05], [0, 1], [0, 1], PART.RAIL, H, { aux: (p) => (p[1] - y) / 1.05 });
    }
    b.fan(ring.map(([x, , z]) => [x, y - 0.55, z]).reverse(), [0, -1, 0], PART.PONTOON_SIDE, H);
  }

  const S = steamerDims(steamer);
  const [ax, az] = PIER_FACE.a, [bx, bz] = PIER_FACE.b;
  const FL = Math.hypot(bx - ax, bz - az);
  const t = [(bx - ax) / FL, (bz - az) / FL];
  const n = [-t[1], t[0]];                                   // outward (west, toward the steamer)
  const face = (s, off = 0) => [ax + t[0] * s + n[0] * off, az + t[1] * s + n[1] * off];
  const top = (s) => topAt(...face(s, -1.0));

  // fender piles + two timber walers
  for (let s = 0.6; s < FL; s += 2.6) {
    const [x, z] = face(s, 0.22);
    b.tube([[x, -0.8, z], [x, top(s) + 0.35, z]], 0.16, 8, PART.PILE, H, { cap: true });
  }
  for (const y of [0.45, null]) {
    const pts = [face(0, 0.42), face(FL, 0.42)];
    const yy = y ?? top(FL / 2) - 0.2;
    b.tube(pts.map(([x, z]) => [x, yy, z]), 0.12, 4, PART.PILE, H);
  }

  // bollards on the pier edge
  const bollards = [1.6, 8.5, 21, 28.4].map((s) => {
    const [x, z] = face(s, -0.55), y = top(s);
    b.tube([[x, y, z], [x, y + 0.48, z]], 0.15, 10, PART.BLACK, H);
    b.tube([[x, y + 0.48, z], [x, y + 0.56, z]], 0.22, 10, PART.BLACK, H, { cap: true });
    return [x, y + 0.42, z];
  });

  // steamer frame helpers (local → world)
  const ch = Math.cos(steamer.heading), sh = Math.sin(steamer.heading);
  const W = (lx, ly, lz) => [steamer.x + lx * ch - lz * sh, ly, steamer.z + lx * sh + lz * ch];
  const yD = (tt) => S.f(tt) - 1.0;
  // mooring lines: bow, stern and two springs, from deck bitts to the bollards, with a little sag
  const rope = (p, q, sag) => {
    const pts = range(0, 1, 10).map((u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - sag * 4 * u * (1 - u), p[2] + (q[2] - p[2]) * u]);
    b.tube(pts, 0.028, 4, PART.ROPE, H);
  };
  const bitt = (tt, side = 1) => W(side * S.bs(tt) * 0.85, S.f(tt) + 0.15, S.z(tt, 0));
  rope(bitt(0.07), bollards[0], 0.35);             // bow line
  rope(bitt(0.3), bollards[1], 0.25);              // fore spring
  rope(bitt(0.66), bollards[2], 0.25);             // aft spring
  rope(bitt(0.93), bollards[3], 0.35);             // stern line
  for (const tt of [0.07, 0.3, 0.66, 0.93]) {      // deck bitts
    const p = bitt(tt);
    b.tube([[p[0], p[1] - 0.3, p[2]], [p[0], p[1] + 0.12, p[2]]], 0.09, 6, PART.BLACK, H, { cap: true });
  }

  // gangways from the guard (sponson) deck to the pier, fore and aft of the paddle box
  for (const tt of [0.34, 0.575]) {
    const lz = S.z(tt, 0);
    const p0 = W(S.bs(tt) + 0.9, S.f(tt) - 0.75, lz);
    // nearest point on the face, 0.8 m onto the pier
    const s = Math.max(1, Math.min(FL - 1, (p0[0] - ax) * t[0] + (p0[2] - az) * t[1]));
    const [qx, qz] = face(s, -0.8);
    const p1 = [qx, top(s) + 0.02, qz];
    const dx = p1[0] - p0[0], dz = p1[2] - p0[2], L = Math.hypot(dx, dz);
    const sx = -dz / L * 0.6, sz = dx / L * 0.6;             // half width
    const Q = (u, side, dy = 0) => [p0[0] + dx * u + sx * side, p0[1] + (p1[1] - p0[1]) * u + dy, p0[2] + dz * u + sz * side];
    b.grid((u, v) => Q(u, v), [0, 1], [-1, 1], PART.SDECK, H, { flip: false });
    b.grid((u, v) => Q(u, v, -0.14), [0, 1], [-1, 1], PART.SWHITE, H, { flip: true });
    for (const side of [-1, 1]) {
      b.grid((u, v) => Q(u, side, -0.14 + 0.14 * v), [0, 1], [0, 1], PART.SWHITE, H, { flip: side > 0 });
      b.grid((u, v) => Q(u, side, 1.0 * v), range(0, 1, 2), [0, 1], PART.RAIL, H, { flip: side > 0, aux: (p) => {
        const u = Math.min(1, Math.max(0, ((p[0] - p0[0]) * dx + (p[2] - p0[2]) * dz) / (L * L)));
        return (p[1] - (p0[1] + (p1[1] - p0[1]) * u)) / 1.0;
      } });
    }
  }

  // landing-stage hut (ticket / waiting shelter) on the pier centre line, CGN signs on its fascia
  {
    const s = 17, [cx, cz] = face(s, -4.0), y = top(s);
    const hw = 1.3, hl = 2.4, hh = 2.6;
    const P = (u, v, yy) => [cx + t[0] * u + n[0] * v, y + yy, cz + t[1] * u + n[1] * v];
    const wall = (u0, v0, u1, v1, nn, part) => b.fan([P(u0, v0, 0), P(u1, v1, 0), P(u1, v1, hh), P(u0, v0, hh)], nn, part, H);
    wall(-hl, hw, hl, hw, [n[0], 0, n[1]], PART.WINDOWS);
    wall(hl, -hw, -hl, -hw, [-n[0], 0, -n[1]], PART.WINDOWS);
    wall(hl, hw, hl, -hw, [t[0], 0, t[1]], PART.SWHITE);
    wall(-hl, -hw, -hl, hw, [-t[0], 0, -t[1]], PART.SWHITE);
    // flat roof with a deep overhang + fascia
    const o = 0.45;
    b.fan([P(-hl - o, hw + o, hh + 0.25), P(hl + o, hw + o, hh + 0.25), P(hl + o, -hw - o, hh + 0.25), P(-hl - o, -hw - o, hh + 0.25)], [0, 1, 0], PART.BLACK, H);
    for (const [u0, v0, u1, v1, nn] of [[-hl - o, hw + o, hl + o, hw + o, n], [hl + o, -hw - o, -hl - o, -hw - o, [-n[0], -n[1]]], [hl + o, hw + o, hl + o, -hw - o, t], [-hl - o, -hw - o, -hl - o, hw + o, [-t[0], -t[1]]]]) {
      b.fan([P(u0, v0, hh - 0.1), P(u1, v1, hh - 0.1), P(u1, v1, hh + 0.25), P(u0, v0, hh + 0.25)], [nn[0], 0, nn[1]], PART.SIGN, H);
    }
    b.fan([P(-hl - o, hw + o, hh - 0.1), P(-hl - o, -hw - o, hh - 0.1), P(hl + o, -hw - o, hh - 0.1), P(hl + o, hw + o, hh - 0.1)], [0, -1, 0], PART.SWHITE, H);
    // fascia lettering facing the steamer and the promenade
    const k = 0.075;
    for (const [side, r] of [[1, t], [-1, [-t[0], -t[1]]]]) {
      const txt = 'CGN  LAUSANNE-OUCHY';
      const tw = textWidth(txt) * k;
      const base = P(0, side * (hw + o + 0.005), hh - 0.075);
      letter(b, txt, [base[0] - r[0] * tw / 2, base[1], base[2] - r[1] * tw / 2], r, side > 0 ? n : [-n[0], -n[1]], k);
    }
    // corner posts
    for (const [u, v] of [[-hl - o + 0.1, hw + o - 0.1], [hl + o - 0.1, hw + o - 0.1], [-hl - o + 0.1, -hw - o + 0.1], [hl + o - 0.1, -hw - o + 0.1]]) {
      const p = P(u, v, 0);
      b.tube([[p[0], y, p[2]], [p[0], y + hh, p[2]]], 0.06, 6, PART.SWHITE, H);
    }
  }

  // pole sign at the pier head (lake end), readable from the water and the quay
  {
    const s = 3.0, [cx, cz] = face(s, -2.2), y = top(s);
    for (const d of [-0.9, 0.9]) {
      const px = cx + t[0] * d, pz = cz + t[1] * d;
      b.tube([[px, y, pz], [px, y + 3.0, pz]], 0.05, 6, PART.STEEL, H);
    }
    // reading direction r = (n.z, −n.x) for a viewer facing the normal
    signBoard(b, 'CGN', [cx, cz], t, n, 0.16, y + 2.2);
    signBoard(b, 'LAUSANNE-OUCHY', [cx, cz], t, n, 0.075, y + 1.55, 0.12);
    const back = [-n[0], -n[1]];
    signBoard(b, 'CGN', [cx - n[0] * 0.05, cz - n[1] * 0.05], [-t[0], -t[1]], back, 0.16, y + 2.2);
    signBoard(b, 'LAUSANNE-OUCHY', [cx - n[0] * 0.05, cz - n[1] * 0.05], [-t[0], -t[1]], back, 0.075, y + 1.55, 0.12);
  }
  return b.finish();
}

/** World-space mesh → the steamer's local frame (x, z rotated by −heading about its centre). */
export function toSteamerFrame(k, steamer) {
  const c = Math.cos(steamer.heading), s = Math.sin(steamer.heading);
  const P = k.position.slice(), N = k.normal.slice();
  for (let i = 0; i < k.vertexCount; i++) {
    const wx = P[i * 3] - steamer.x, wz = P[i * 3 + 2] - steamer.z;
    P[i * 3] = wx * c + wz * s; P[i * 3 + 2] = -wx * s + wz * c;
    const nx = N[i * 3], nz = N[i * 3 + 2];
    N[i * 3] = nx * c + nz * s; N[i * 3 + 2] = -nx * s + nz * c;
  }
  return { ...k, position: P, normal: N };
}

/** Concatenate builder outputs. */
export function mergeMeshes(...ms) {
  const cat = (key, T) => { const n = ms.reduce((a, m) => a + m[key].length, 0); const o = new T(n); let k = 0; for (const m of ms) { o.set(m[key], k); k += m[key].length; } return o; };
  const vc = ms.reduce((a, m) => a + m.vertexCount, 0);
  const idx = vc > 65535 ? new Uint32Array(ms.reduce((a, m) => a + m.index.length, 0)) : new Uint16Array(ms.reduce((a, m) => a + m.index.length, 0));
  let off = 0, k = 0;
  for (const m of ms) { for (const i of m.index) idx[k++] = i + off; off += m.vertexCount; }
  return {
    position: cat('position', Float32Array), normal: cat('normal', Float32Array), part: cat('part', Float32Array),
    mask: cat('mask', Float32Array), aux: cat('aux', Float32Array), morph: cat('morph', Float32Array), morphN: cat('morphN', Float32Array),
    index: idx, vertexCount: vc, triangleCount: idx.length / 3,
  };
}
