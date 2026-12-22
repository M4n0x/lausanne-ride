// Belle Époque paddle steamer (CGN, Lake Geneva). Node-safe geometry. Owner: boats agent.
// Bow toward −z, +x = starboard, y = 0 at the waterline, metres. Proportions of the 1904–1927
// Sulzer/Escher Wyss saloon steamers: ~64 m on deck, 8.2 m hull beam, ~15 m over the paddle boxes,
// white hull and saloons with big windows, promenade deck with railings, gilded paddle-box rays,
// buff funnel aft of the paddle boxes, varnished masts, Swiss ensign at the stern.
import { createBuilder, PART, range } from './builder.js';
import { BITS } from './format.js';

const { PI, sin, cos, sqrt, pow, max, min } = Math;
const H = BITS.HULL;

export function steamerDims({ length = 64, beam = 8.2, paddleBeam = 15.2 } = {}) {
  const L = length, B2 = beam / 2;
  const bs = (t) => B2 * (t < 0.26 ? pow(sin((PI / 2) * t / 0.26), 0.8) : t > 0.83 ? sqrt(max(0, 1 - ((t - 0.83) / 0.17) ** 2 * 0.86)) : 1);
  const f = (t) => 2.05 + (t < 0.3 ? 0.95 * (1 - t / 0.3) ** 2 : 0) + (t > 0.72 ? 0.3 * ((t - 0.72) / 0.28) ** 2 : 0);
  const d = (t) => 1.5 * pow(sin(PI * (0.03 + 0.94 * t)), 0.4);
  const w = (u) => sqrt(max(0, 1 - pow(u, 3)));
  const z = (t, u) => -L / 2 + L * t - 1.4 * (1 - u) * (1 - t) ** 5 + 1.1 * (1 - u) * t ** 7;
  const tOf = (zz) => (zz + L / 2) / L;
  return { L, B2, P2: paddleBeam / 2, bs, f, d, w, z, tOf, yU: 4.25, tP: 0.45, rP: 3.25, yP: 1.25, tF: 0.555 };
}

export function buildSteamer(opts = {}, lod = 0) {
  const S = steamerDims(opts);
  const { L, bs, f, d, w, z, yU, P2 } = S;
  const b = createBuilder();
  const hp = (t, u, side) => { const F = f(t), D = d(t); return [side * bs(t) * w(u), F - (F + D) * u, z(t, u)]; };
  const uAt = (t, y) => Math.min(1, Math.max(0, (f(t) - y) / (f(t) + d(t))));
  const ts = range(0, 1, lod ? 18 : 44, 1.15);

  // ---------------------------------------------------------------- hull bands
  const bands = [
    [PART.SWHITE, (t) => f(t), (t) => f(t) - 0.55, 1],
    [PART.GOLD, (t) => f(t) - 0.55, (t) => f(t) - 0.63, 1],
    [PART.SWHITE, (t) => f(t) - 0.63, () => 0.32, 3],
    [PART.BOOT, () => 0.32, () => -0.05, 1],
    [PART.ANTIFOUL, () => -0.05, (t) => -d(t), 2],
  ];
  for (const [part, yA, yB, rows] of bands) {
    for (const side of [1, -1]) {
      b.grid((t, v) => { const ua = uAt(t, yA(t)), ub = uAt(t, yB(t)); return hp(t, ua + (ub - ua) * v, side); },
        ts, range(0, 1, lod ? 1 : rows), part, H, { flip: side < 0 });
    }
  }
  // inner bulwarks + main deck (seen at the open bow and stern)
  const yD = (t) => f(t) - 1.0;
  for (const side of [1, -1]) {
    b.grid((t, v) => [side * bs(t) * 0.96, f(t) - v * 1.0, z(t, 0)], ts, [0, 1], PART.SWHITE, H, { flip: side > 0 });
    b.grid((t, v) => [side * bs(t) * (1 - 0.04 * v), f(t) + 0.02 * v, z(t, 0)], ts, [0, 1], PART.VARNISH, H, { flip: side < 0 }); // capping rail
  }
  b.grid((t, s) => [s * bs(t) * 0.96, yD(t), z(t, 0)], ts, range(-1, 1, 2), PART.SDECK, H, { flip: true });
  // stern: close the counter
  {
    const us = range(0, 1, 6);
    const ring = [...us.map((u) => hp(1, u, 1)), ...[...us].reverse().slice(1).map((u) => hp(1, u, -1))];
    b.fan(ring, [0, 0, 1], PART.SWHITE, H);
  }

  // ---------------------------------------------------------------- main-deck saloons (fore + aft)
  const house = (t0, t1, wf, yTop, part = PART.WINDOWS) => {
    const tt = range(t0, t1, lod ? 4 : 12);
    for (const side of [1, -1]) b.grid((t, v) => [side * bs(t) * wf, yD(t) + (yTop - yD(t)) * v, z(t, 0)], tt, [0, 1], part, H, { flip: side > 0 });
    for (const [t, nz] of [[t0, -1], [t1, 1]]) {
      const x = bs(t) * wf;
      b.fan([[x, yD(t), z(t, 0)], [x, yTop, z(t, 0)], [-x, yTop, z(t, 0)], [-x, yD(t), z(t, 0)]], [0, 0, nz], part, H);
    }
  };
  house(0.13, 0.36, 0.84, yU - 0.2);   // forward saloon
  house(0.55, 0.9, 0.86, yU - 0.2);    // aft (first-class) saloon
  house(0.36, 0.55, 0.62, yU - 0.2, PART.SWHITE); // engine casing between the paddle boxes

  // promenade (upper) deck: teak top, white edge, railings
  {
    const t0 = 0.11, t1 = 0.93, tt = range(t0, t1, lod ? 8 : 24);
    const ow = (t) => bs(t) * 0.99;
    b.grid((t, s) => [s * ow(t), yU, z(t, 0)], tt, range(-1, 1, 2), PART.SDECK, H, { flip: true });
    b.grid((t, s) => [s * ow(t), yU - 0.22, z(t, 0)], tt, range(-1, 1, 1), PART.SWHITE, H);
    for (const side of [1, -1]) {
      b.grid((t, v) => [side * ow(t), yU - 0.22 + 0.22 * v, z(t, 0)], tt, [0, 1], PART.SWHITE, H, { flip: side > 0 });
      b.grid((t, v) => [side * ow(t) * 0.995, yU + 1.0 * v, z(t, 0)], tt, [0, 1], PART.RAIL, H, { flip: side > 0, aux: (p) => p[1] - yU });
      // stanchions supporting the deck overhang over the side walkways
      if (!lod) for (const t of range(t0 + 0.02, t1 - 0.02, 14)) if (t < 0.34 || t > 0.6) b.tube([[side * ow(t) * 0.97, yD(t), z(t, 0)], [side * ow(t) * 0.97, yU - 0.2, z(t, 0)]], 0.05, 4, PART.SWHITE, H);
    }
    for (const [t, nz] of [[t0, -1], [t1, 1]]) {
      const x = ow(t);
      b.grid((s, v) => [s * x, yU + v, z(t, 0)], range(-1, 1, 1), [0, 1], PART.RAIL, H, { flip: nz > 0, aux: (p) => p[1] - yU });
      b.fan([[x, yU - 0.22, z(t, 0)], [x, yU, z(t, 0)], [-x, yU, z(t, 0)], [-x, yU - 0.22, z(t, 0)]], [0, 0, nz], PART.SWHITE, H);
    }
  }

  // ---------------------------------------------------------------- paddle boxes, sponsons, bridge
  {
    const zP = z(S.tP, 0), r = S.rP, yc = S.yP;
    const seg = lod ? 8 : 20;
    for (const side of [1, -1]) {
      const xo = side * P2, xi = side * bs(S.tP) * 0.98;
      // drum
      b.grid((a, s) => [xi + (xo - xi) * s, yc + r * sin(a), zP + r * cos(a)], range(0, PI, seg), [0, 1], PART.SWHITE, H, { flip: side < 0 });
      // outer face: half disc + skirt to the water (gilded rays pattern in the shader)
      const arc = range(0, PI, seg).map((a) => [xo, yc + r * sin(a), zP + r * cos(a)]);
      b.fan([[xo, 0.25, zP + r], ...arc, [xo, 0.25, zP - r]], [side, 0, 0], PART.PADDLE, H);
      // ends below the axle
      for (const sz of [1, -1]) b.fan([[xi, 0.25, zP + sz * r], [xo, 0.25, zP + sz * r], [xo, yc, zP + sz * r], [xi, yc, zP + sz * r]], [0, 0, sz], PART.SWHITE, H);
      // sponson guard deck fore and aft of the box, tapering into the hull
      const tA = 0.3, tB = 0.62;
      const outer = (t) => {
        const tz = z(t, 0);
        if (Math.abs(tz - zP) <= r) return P2;
        const k = tz < zP ? (zP - r - tz) / (zP - r - z(tA, 0)) : (tz - zP - r) / (z(tB, 0) - zP - r);
        return bs(t) + (P2 - bs(t)) * (1 - min(1, k) ** 1.6);
      };
      const tt = range(tA, tB, lod ? 8 : 24);
      b.grid((t, s) => [side * (bs(t) + (outer(t) - bs(t)) * s), f(t) - 0.75, z(t, 0)], tt, [0, 1], PART.SDECK, H, { flip: side < 0 });
      b.grid((t, v) => [side * outer(t), f(t) - 0.75 - 0.45 * v, z(t, 0)], tt, [0, 1], PART.SWHITE, H, { flip: side > 0 });
      b.grid((t, v) => [side * outer(t), f(t) - 0.75 + 1.0 * v, z(t, 0)], tt.filter((t) => Math.abs(z(t, 0) - zP) > r - 0.2), [0, 1], PART.RAIL, H, { flip: side > 0, aux: (p) => p[1] - (f(S.tP) - 0.75) });
    }
    // navigating bridge across the paddle boxes, wheelhouse on the centreline
    const yB = yc + r + 0.1;
    b.box([0, yB, zP], [P2 - 0.2, 0.1, 0.8], PART.SWHITE, H);
    b.box([0, yB + 0.11, zP], [P2 - 0.25, 0.012, 0.78], PART.SDECK, H);
    for (const sz of [1, -1]) b.grid((s, v) => [s * (P2 - 0.25), yB + 0.1 + v, zP + sz * 0.8], range(-1, 1, 1), [0, 1], PART.RAIL, H, { aux: (p) => p[1] - yB - 0.1 });
    b.box([0, yB + 1.2, zP + 0.1], [1.5, 1.1, 1.2], PART.WINDOWS, H);
    b.box([0, yB + 2.35, zP + 0.1], [1.7, 0.06, 1.4], PART.SWHITE, H);
  }

  // ---------------------------------------------------------------- funnel, vents, masts, flags
  {
    const zc = z(S.tF, 0), h = 6.8, rake = 0.12;
    const fun = (a, s) => [0.95 * cos(a), yU + h * s, zc + 1.2 * sin(a) + rake * h * s];
    const segs = lod ? 8 : 18;
    b.grid(fun, range(0, 2 * PI, segs), range(0, 0.86, lod ? 1 : 3), PART.FUNNEL, H, { flip: true });
    b.grid(fun, range(0, 2 * PI, segs), range(0.86, 1, 1), PART.FUNNEL_TOP, H, { flip: true });
    b.grid((a, s) => { const p = fun(a, 1); return [p[0] * (1 - 0.12 * s), p[1] - 0.6 * s, p[2] - (p[2] - zc - rake * h) * 0.12 * s]; }, range(0, 2 * PI, segs), [0, 1], PART.BLACK, H, { flip: false });
    b.tube([[0.35, yU, zc - 1.3], [0.35, yU + h + 0.6, zc - 1.3 + rake * h]], 0.09, 6, PART.FUNNEL, H); // steam pipe
    if (!lod) for (const side of [1, -1]) {
      const x = side * 1.9, zz = zc - 2.4;
      b.tube([[x, yU, zz], [x, yU + 1.5, zz], [x, yU + 1.95, zz - 0.25], [x, yU + 2.05, zz - 0.6]], (k) => [0.22, 0.22, 0.3, 0.38][k], 10, PART.SWHITE, H);
    }
    const zf = z(0.17, 0), za = z(0.995, 0) - 0.4, zb = z(0.003, 0) + 0.5;
    b.tube([[0, yU, zf], [0, yU + 11.5, zf + 0.5]], (k) => [0.14, 0.07][k], 8, PART.VARNISH, H);                      // foremast
    b.tube([[-1.8, yU + 6.5, zf + 0.28], [1.8, yU + 6.5, zf + 0.28]], 0.05, 6, PART.VARNISH, H);                     // yard
    b.tube([[0, yD(0.995) + 0.2, za], [0, yD(0.995) + 5.6, za + 0.6]], (k) => [0.08, 0.04][k], 6, PART.VARNISH, H);  // ensign staff
    b.tube([[0, f(0.003), zb], [0, f(0.003) + 3.2, zb - 0.25]], (k) => [0.06, 0.035][k], 6, PART.VARNISH, H);         // jackstaff
    // flags fly aft; aux = 10 + distance from the hoist (shader flutter)
    // flag uv travels in the morph attribute (the steamer never morphs)
    const flag = (x0, yTop, z0, wdt, hgt, part) => {
      const fp = (u, v) => [0, yTop - hgt * (1 - v), z0 + wdt * u];
      b.grid(fp, range(0, 1, lod ? 2 : 8), range(0, 1, lod ? 1 : 4), part, H, { aux: (p) => 10 + (p[2] - z0), g: (u, v) => { const p = fp(u, v); return [p[0] + u, p[1] + v, p[2]]; } });
    };
    flag(0, yD(0.995) + 5.5, za + 0.62, 2.0, 2.0, PART.FLAG_CH);     // Swiss ensign (square)
    flag(0, f(0.003) + 3.1, zb - 0.22, 1.5, 1.0, PART.FLAG_VD);      // Vaud jack
    flag(0, yU + 11.4, zf + 0.52, 0.9, 0.9, PART.FLAG_CH);           // masthead
  }

  // ---------------------------------------------------------------- lifeboats on the promenade deck
  for (const side of [1, -1]) {
    const zc = z(0.7, 0), x0 = side * (bs(0.7) - 1.3), y0 = yU + 0.55;
    const lb = (t, u, sd) => {
      const W = 0.8 * (t < 0.5 ? pow(sin(PI * t), 0.6) : pow(sin(PI * t), 0.35)), F = 0.55, D = 0.25;
      return [x0 + sd * W * sqrt(max(0, 1 - u ** 2.2)), y0 + F - (F + D) * u, zc - 2.6 + 5.2 * t];
    };
    for (const sd of [1, -1]) b.grid((t, u) => lb(t, u, sd), range(0, 1, lod ? 4 : 10), range(0, 1, lod ? 1 : 3), PART.SWHITE, H, { flip: sd < 0 });
    b.grid((t, s) => [x0 + s * 0.8 * pow(sin(PI * t), 0.5), y0 + 0.62 + 0.08 * (1 - s * s), zc - 2.6 + 5.2 * t], range(0, 1, lod ? 4 : 10), range(-1, 1, 2), PART.SAIL, H, { flip: true });
    for (const k of [-1, 1]) b.tube([[x0 - side * 0.6, yU, zc + k * 1.8], [x0 - side * 0.6, yU + 1.6, zc + k * 1.8], [x0 + side * 0.2, yU + 1.9, zc + k * 1.8]], 0.05, 4, PART.SWHITE, H);
  }
  return b.finish();
}

/** The steamer's footprint (local frame) for placement checks: half length, half paddle beam. */
export function steamerExtent(opts = {}) {
  const S = steamerDims(opts);
  return { halfLength: S.L / 2 + 1.5, halfBeam: S.P2 };
}
