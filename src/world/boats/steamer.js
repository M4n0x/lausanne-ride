// Belle Époque paddle steamer (CGN, Lake Geneva). Node-safe geometry. Owner: boats agent.
// Bow toward −z, +x = starboard, y = 0 at the waterline, metres. Proportions of the 1904–1927
// Sulzer/Escher Wyss saloon steamers: ~64 m on deck, 8.2 m hull beam, 13.8 m over the paddle boxes. Fore and aft
// (t = 0 bow … 1 stern) as on the photo from above at Ouchy: open foredeck to 0.21, promenade deck to 0.95, a grey sun roof
// over 0.335–0.8, the wheelhouse on it at 0.415, the funnel at 0.52; the paddle boxes are no drums but white walls along the
// sponsons (0.33–0.61) with a fan of slots, small windows and the ship's name. Heights and details from photos of 2015–2024.
import { createBuilder, PART, range } from './builder.js';
import { BITS } from './format.js';
import { letter, textWidth } from './letters.js';

const { PI, sin, cos, sqrt, pow, max, min } = Math;
const H = BITS.HULL;

export function steamerDims({ length = 64, beam = 8.2, paddleBeam = 13.8 } = {}) {
  const L = length, B2 = beam / 2;
  const bs = (t) => B2 * (t < 0.26 ? pow(sin((PI / 2) * t / 0.26), 0.8) : t > 0.83 ? sqrt(max(0, 1 - ((t - 0.83) / 0.17) ** 2 * 0.86)) : 1);
  const f = (t) => 2.05 + (t < 0.3 ? 0.95 * (1 - t / 0.3) ** 2 : 0) + (t > 0.72 ? 0.3 * ((t - 0.72) / 0.28) ** 2 : 0);
  const d = (t) => 1.5 * pow(sin(PI * (0.03 + 0.94 * t)), 0.4);
  const w = (u) => sqrt(max(0, 1 - pow(u, 3)));
  const z = (t, u) => -L / 2 + L * t - 1.4 * (1 - u) * (1 - t) ** 5 + 1.1 * (1 - u) * t ** 7;
  const tOf = (zz) => (zz + L / 2) / L;
  return { L, B2, P2: paddleBeam / 2, bs, f, d, w, z, tOf, yU: 4.25, yR: 6.65, tP: 0.48, rP: 1.75, yP: 2.2, tF: 0.52, tW: 0.415 };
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

  // the half width of the ship at promenade-deck height: hull, and the sponsons amidships
  const ease = (k) => { const q = min(1, max(0, k)); return q * q * (3 - 2 * q); };
  const outer = (t) => bs(t) + (P2 - bs(t)) * ease((t - 0.315) / 0.035) * ease((0.625 - t) / 0.035);
  const tS = lod ? range(0.31, 0.63, 8) : [...range(0.31, 0.355, 5), ...range(0.585, 0.63, 5)];
  const at = (t) => z(t, 0);

  // ---------------------------------------------------------------- main-deck saloons (fore + aft), portholes
  const house = (t0, t1, half, y0, y1, part = PART.WINDOWS, round = 0) => { // round: metres the front bulges forward
    const tt = range(t0, t1, lod ? 3 : 10);
    for (const side of [1, -1]) b.grid((t, v) => [side * half(t), y0(t) + (y1 - y0(t)) * v, at(t)], tt, [0, 1], part, H, { flip: side > 0 });
    const x = half(t0), n = round && !lod ? 8 : 1;
    b.grid((q, v) => [x * sin((PI / 2) * q), y0(t0) + (y1 - y0(t0)) * v, at(t0) - round * cos((PI / 2) * q)], range(-1, 1, n), [0, 1], part, H, { flip: false });
    const xe = half(t1);
    b.fan([[xe, y0(t1), at(t1)], [xe, y1, at(t1)], [-xe, y1, at(t1)], [-xe, y0(t1), at(t1)]], [0, 0, 1], part, H);
  };
  house(0.225, 0.345, (t) => bs(t) * 0.86, yD, yU - 0.2, PART.WINDOWS, 1.2); // forward saloon
  house(0.6, 0.92, (t) => bs(t) * 0.88, yD, yU - 0.2);                       // aft (first-class) saloon
  if (!lod) for (const side of [1, -1]) for (const t of [0.09, 0.13, 0.17, 0.21, 0.25, 0.29, 0.67, 0.72, 0.77, 0.82]) {
    const c = hp(t, uAt(t, 1.0), side), e = hp(t + 0.01, uAt(t + 0.01, 1.0), side), l = Math.hypot(e[0] - c[0], e[2] - c[2]), dx = (e[0] - c[0]) / l, dz = (e[2] - c[2]) / l;
    b.fan(range(0, 2 * PI, 8).slice(0, 8).map((a) => [c[0] + side * 0.03 + dx * 0.16 * cos(a), c[1] + 0.16 * sin(a), c[2] + dz * 0.16 * cos(a)]), [side * dz, 0, -side * dx], PART.BLACK, H);
  }

  // ---------------------------------------------------------------- promenade deck: teak, white edge, railings
  {
    const t0 = 0.215, t1 = 0.945, tt = [...new Set([...range(t0, 0.31, lod ? 2 : 6), ...tS, ...range(0.63, t1, lod ? 4 : 10)])].sort((p, q) => p - q);
    const ow = (t) => outer(t) * 0.99, nose = 1.5;
    b.grid((t, s) => [s * ow(t), yU, at(t)], tt, range(-1, 1, 2), PART.SDECK, H, { flip: true });
    b.grid((t, s) => [s * ow(t), yU - 0.22, at(t)], tt, range(-1, 1, 1), PART.SWHITE, H);
    for (const side of [1, -1]) {
      b.grid((t, v) => [side * ow(t), yU - 0.22 + 0.22 * v, at(t)], tt, [0, 1], PART.SWHITE, H, { flip: side > 0 });
      b.grid((t, v) => [side * ow(t) * 0.995, yU + v, at(t)], tt, [0, 1], PART.RAIL, H, { flip: side > 0, aux: (p) => p[1] - yU });
      // stanchions supporting the deck overhang over the side walkways
      if (!lod) for (const t of [0.24, 0.27, 0.3, ...range(0.65, 0.92, 8)]) b.tube([[side * ow(t) * 0.97, yD(t), at(t)], [side * ow(t) * 0.97, yU - 0.2, at(t)]], 0.05, 4, PART.SWHITE, H);
    }
    // the round front and the stern end
    for (const [t, sz, r] of [[t0, -1, nose], [t1, 1, 0.9]]) {
      const x = ow(t), qs = range(-1, 1, lod ? 4 : 10), P = (q, y) => [x * sin((PI / 2) * q), y, at(t) + sz * r * cos((PI / 2) * q)];
      b.fan([...qs].map((q) => P(q, yU)), [0, 1, 0], PART.SDECK, H);
      b.fan([...qs].map((q) => P(q, yU - 0.22)), [0, -1, 0], PART.SWHITE, H);
      b.grid((q, v) => P(q, yU - 0.22 + 0.22 * v), qs, [0, 1], PART.SWHITE, H, { flip: sz > 0 });
      b.grid((q, v) => P(q, yU + v), qs, [0, 1], PART.RAIL, H, { flip: sz > 0, aux: (p) => p[1] - yU });
    }
  }

  // ---------------------------------------------------------------- sponsons: white walls, the fan of slots, windows, the name
  {
    const zP = at(S.tP), r = S.rP, yc = S.yP, yS = 0.8;
    for (const side of [1, -1]) {
      const X = (t) => side * outer(t);
      b.grid((t, v) => [X(t), yS + (yU - 0.2 - yS) * v, at(t)], tS, [0, 1], PART.SWHITE, H, { flip: side > 0 });
      b.grid((t, v) => [X(t) + side * 0.02, yS + 0.02 + 0.1 * v, at(t)], tS, [0, 1], PART.GOLD, H, { flip: side > 0 });
      b.grid((t, s) => [side * bs(t) * 0.9 + (X(t) - side * bs(t) * 0.9) * s, yS, at(t)], tS, [0, 1], PART.BLACK, H, { flip: side > 0 });
      const xo = side * (P2 + 0.015), n = [side, 0], right = [0, -side];
      b.fan(range(0, PI, lod ? 8 : 20).map((a) => [xo, yc + r * sin(a), zP + r * cos(a)]), [side, 0, 0], PART.PADDLE, H);
      if (lod) continue;
      const name = (opts.name || 'Savoie').toUpperCase(), k = 0.19;
      letter(b, name, [xo, 1.35, zP - right[1] * textWidth(name) * k / 2], right, n, k, PART.RED);
      for (const dz of [-6.6, -5.4, -3.4, -2.6, 2.6, 3.4, 5, 6.2]) if (Math.abs(outer((zP + dz + L / 2) / L) - P2) < 0.02) {
        b.box([xo, 2.75, zP + dz], [0.012, 0.6, 0.19], PART.BLACK, H);
      }
      // the wheel in its well: dark, with red floats
      b.box([side * (P2 + S.B2) / 2, 0.1, zP], [(P2 - S.B2) / 2 - 0.25, 0.7, 2.3], PART.BLACK, H);
      for (const q of [-1.6, -0.8, 0, 0.8, 1.6]) b.box([side * (P2 - 0.2), 0.15, zP + q], [0.03, 0.6, 0.09], PART.RED, H);
    }
  }

  // ---------------------------------------------------------------- promenade deck: saloon, casing, sun roof on posts
  const yR = S.yR;
  {
    house(0.36, 0.47, () => 2.5, () => yU, yR, PART.WINDOWS, 1.6);
    house(0.49, 0.56, () => 1.5, () => yU, yR, PART.SWHITE);
    const t0 = 0.35, t1 = 0.8, tt = range(t0, t1, lod ? 5 : 12), hw = (t) => bs(t) * 0.97, x0 = hw(t0), qs = range(-1, 1, lod ? 4 : 10);
    const F = (q, y) => [x0 * sin((PI / 2) * q), y, at(t0) - 1.9 * cos((PI / 2) * q)];
    const crown = (t, s) => yR + 0.1 + 0.12 * (1 - s * s);
    b.grid((t, s) => [s * hw(t), crown(t, s), at(t)], tt, range(-1, 1, lod ? 2 : 4), PART.SWHITE, H, { flip: true });
    b.grid((t, s) => [s * hw(t), yR, at(t)], tt, [-1, 1], PART.SWHITE, H);
    b.fan(qs.map((q) => F(q, yR + 0.1)), [0, 1, 0], PART.SWHITE, H);
    b.fan(qs.map((q) => F(q, yR)), [0, -1, 0], PART.SWHITE, H);
    b.grid((q, v) => F(q, yR + 0.1 * v), qs, [0, 1], PART.SWHITE, H);
    for (const side of [1, -1]) {
      b.grid((t, v) => [side * hw(t), yR + 0.1 * v, at(t)], tt, [0, 1], PART.SWHITE, H, { flip: side > 0 });
      if (!lod) for (const t of range(0.36, 0.795, 16)) b.tube([[side * hw(t) * 0.97, yU, at(t)], [side * hw(t) * 0.97, yR, at(t)]], 0.04, 4, PART.SWHITE, H);
      // railing of the bridge deck
      b.grid((t, v) => [side * hw(t) * 0.97, yR + 0.12 + 0.95 * v, at(t)], [t0, 0.44, 0.58], [0, 1], PART.RAIL, H, { flip: side > 0, aux: (p) => p[1] - yR - 0.12 });
      if (!lod) b.box([side * (hw(0.42) - 0.4), yR + 0.7, at(0.42)], [0.35, 0.6, 0.45], PART.SWHITE, H);
    }
    const xe = hw(t1);
    b.fan([[xe, yR, at(t1)], [xe, yR + 0.1, at(t1)], [0, yR + 0.22, at(t1)], [-xe, yR + 0.1, at(t1)], [-xe, yR, at(t1)]], [0, 0, 1], PART.SWHITE, H);
  }

  // ---------------------------------------------------------------- wheelhouse, round to the front
  {
    const zc = at(S.tW), R = 1.55, y0 = yR + 0.1, y1 = 9.05, n = lod ? 6 : 14;
    const ring = (a, y, e = 0) => { const c = cos(a), s = sin(a); return [(R + e) * c, y, zc - (s > 0 ? (R + e) * s : (1.1 + e) * s)]; };
    b.grid((a, v) => ring(a, y0 + (y1 - y0) * v), range(0, 2 * PI, n), [0, 1], PART.WINDOWS, H, { flip: false });
    for (const [y, up, e] of [[y1, -1, 0.2], [y1 + 0.1, 1, 0.2]]) b.fan(range(0, 2 * PI, n).slice(0, n).map((a) => ring(a, y, e)), [0, up, 0], PART.SWHITE, H);
    b.grid((a, v) => ring(a, y1 + 0.1 * v, 0.2), range(0, 2 * PI, n), [0, 1], PART.SWHITE, H);
    if (!lod) { b.tube([[0, y1, zc], [0, y1 + 0.75, zc]], 0.07, 6, PART.SWHITE, H); b.box([0, y1 + 0.8, zc], [0.95, 0.07, 0.08], PART.SWHITE, H); }
  }

  // ---------------------------------------------------------------- funnel, vents, masts, flags
  {
    const zc = at(S.tF), y0 = yR, h = 5.9, rake = 0.1;
    const fun = (a, s) => [0.85 * cos(a), y0 + h * s, zc + 1.0 * sin(a) + rake * h * s];
    const segs = lod ? 8 : 18, top = 0.56;
    b.grid(fun, range(0, 2 * PI, segs), range(0, top, lod ? 1 : 3), PART.FUNNEL, H, { flip: true });
    b.grid(fun, range(0, 2 * PI, segs), range(top, 1, 1), PART.FUNNEL_TOP, H, { flip: true });
    b.grid((a, s) => { const p = fun(a, 1); return [p[0] * (1 - 0.12 * s), p[1] - 0.6 * s, p[2] - (p[2] - zc - rake * h) * 0.12 * s]; }, range(0, 2 * PI, segs), [0, 1], PART.BLACK, H, { flip: false });
    b.tube([[0.35, y0, zc - 1.1], [0.35, y0 + h * 0.94, zc - 1.1 + rake * h]], 0.08, 6, PART.FUNNEL, H); // steam pipe
    if (!lod) for (const [x, t, hh, r] of [[-1.9, 0.495, 2.5, 0.27], [1.9, 0.495, 1.5, 0.2], [-0.9, 0.6, 1.5, 0.2], [0.9, 0.65, 1.5, 0.2]]) { // vents, red inside
      const zz = at(t), Y = y0 + hh;
      b.tube([[x, y0, zz], [x, Y - 0.5, zz], [x, Y, zz - 0.12], [x, Y + 0.12, zz - 0.5]], (k) => r * [1.15, 1, 1.25, 1.9][k], 10, PART.SWHITE, H);
      b.fan(range(0, 2 * PI, 10).slice(0, 10).map((a) => [x + r * 1.88 * cos(a), Y + 0.12 + r * 1.8 * sin(a), zz - 0.505 + r * 0.5 * sin(a)]), [0, 0.2, -1], PART.RED, H);
    }
    const zf = at(0.235), zm = at(0.77), za = at(0.995) - 0.4, zb = at(0.003) + 0.5;
    b.tube([[0, yD(0.235), zf], [0, 18.6, zf + 1.5]], (k) => [0.15, 0.06][k], 8, PART.FUNNEL, H);                    // foremast
    b.tube([[0, yU, zm], [0, 16.4, zm + 1.1]], (k) => [0.12, 0.05][k], 8, PART.FUNNEL, H);                            // mainmast
    if (!lod) for (const [p, q] of [[[0, 17.8, zf + 1.4], [0, f(0.01), at(0.01)]], [[0, 17.8, zf + 1.4], [0, yR + 0.3, at(0.36)]], [[0, 15.8, zm + 1], [0, yR + 0.3, at(0.66)]],
      ...[1, -1].flatMap((s) => [[[0, 15, zf + 1.1], [s * bs(0.27), f(0.27), at(0.27)]], [[0, 14, zm + 0.8], [s * bs(0.8), yU, at(0.8)]]])]) b.tube([p, q], 0.018, 3, PART.ROPE, H); // stays
    b.tube([[0, yD(0.995) + 0.2, za], [0, yD(0.995) + 5.6, za + 0.6]], (k) => [0.08, 0.04][k], 6, PART.VARNISH, H);  // ensign staff
    b.tube([[0, f(0.003), zb], [0, f(0.003) + 4.4, zb - 0.1]], (k) => [0.06, 0.035][k], 6, PART.SWHITE, H);           // jackstaff
    // flags fly aft; aux = 10 + distance from the hoist (shader flutter)
    // flag uv travels in the morph attribute (the steamer never morphs)
    const flag = (x0, yTop, z0, wdt, hgt, part) => {
      const fp = (u, v) => [0, yTop - hgt * (1 - v), z0 + wdt * u];
      b.grid(fp, range(0, 1, lod ? 2 : 8), range(0, 1, lod ? 1 : 4), part, H, { aux: (p) => 10 + (p[2] - z0), g: (u, v) => { const p = fp(u, v); return [p[0] + u, p[1] + v, p[2]]; } });
    };
    flag(0, yD(0.995) + 5.5, za + 0.62, 2.0, 2.0, PART.FLAG_CH);     // Swiss ensign (square)
    flag(0, f(0.003) + 4.3, zb - 0.08, 1.5, 1.0, PART.FLAG_VD);      // Vaud jack
  }

  // ---------------------------------------------------------------- foredeck: benches, gilded scrolls at the bow; seats aft
  if (!lod) {
    for (const t of [0.105, 0.135, 0.162, 0.189]) b.box([0, yD(t) + 0.4, at(t)], [bs(t) * 0.55, 0.05, 0.32], PART.SWHITE, H, { skipBottom: false });
    for (const t of [0.24, 0.27, 0.3, 0.83, 0.86, 0.89, 0.92]) for (const s of [-1, 1]) b.box([s * bs(t) * 0.5, yU + 0.42, at(t)], [0.55, 0.05, 0.28], PART.VARNISH, H, { skipBottom: false });
    for (const side of [1, -1]) for (const [c, sg] of [[0.42, 1], [0.78, -1]]) {
      b.tube(range(0, 1, 11).map((k) => { const t = 0.022 + 0.045 * k, p = hp(t, uAt(t, f(t) - c - sg * 0.2 * sin(k * 7)), side); return [p[0] + side * 0.02, p[1], p[2]]; }), 0.035, 4, PART.GOLD, H);
    }
  }

  // ---------------------------------------------------------------- lifeboats in their davits, over the sponsons
  for (const side of [1, -1]) {
    const zc = at(0.47), x0 = side * (P2 - 1.05), y0 = yU + 0.55;
    const lb = (t, u, sd) => {
      const W = 0.8 * (t < 0.5 ? pow(sin(PI * t), 0.6) : pow(sin(PI * t), 0.35)), F = 0.55, D = 0.25;
      return [x0 + sd * W * sqrt(max(0, 1 - u ** 2.2)), y0 + F - (F + D) * u, zc - 2.6 + 5.2 * t];
    };
    for (const sd of [1, -1]) b.grid((t, u) => lb(t, u, sd), range(0, 1, lod ? 4 : 10), range(0, 1, lod ? 1 : 3), PART.SWHITE, H, { flip: sd < 0 });
    b.grid((t, s) => [x0 + s * 0.8 * pow(sin(PI * t), 0.5), y0 + 0.62 + 0.08 * (1 - s * s), zc - 2.6 + 5.2 * t], range(0, 1, lod ? 4 : 10), range(-1, 1, 2), PART.SAIL, H, { flip: true });
    if (lod) continue;
    for (const k of [-1, 1]) b.tube(range(0, PI * 0.8, 6).map((a) => [x0 - side * 0.1 - side * 1.0 * cos(a), yU + 0.35 + 1.7 * sin(a), zc + k * 1.7]), 0.05, 4, PART.SWHITE, H);
    for (const dz of [4.1, 5.4]) b.tube([[x0, yU + 0.45, zc + dz], [x0, yU + 0.45, zc + dz + 1]], 0.34, 10, PART.SWHITE, H, { cap: true }); // life rafts
  }
  return b.finish();
}

/** The steamer's footprint (local frame) for placement checks: half length, half paddle beam. */
export function steamerExtent(opts = {}) {
  const S = steamerDims(opts);
  return { halfLength: S.L / 2 + 1.5, halfBeam: S.P2 };
}
