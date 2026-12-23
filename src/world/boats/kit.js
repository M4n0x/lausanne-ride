// The yacht "kit": one geometry that holds a sailboat and a motorboat, drawn per instance with
// a part mask (format.js BITS): a vertex is drawn when the instance has ALL of the vertex's bits. Node-safe. Owner: boats agent.
//
// Reference boat: 9 m × 3 m, bow toward −z, +x = starboard, y = 0 at the waterline (metres).
// Instances scale x by beam/3, z by len/9, y by (len/9)^0.9. The motorboat hull is a morph of the
// sailboat hull (same topology, `morph` attribute), so both share the hull triangles.
// LOD 0 = close-up (smooth hull, rigging, lifelines, fenders, lines), 1 = mid, 2 = far.
import { createBuilder, PART, range } from './builder.js';
import { BITS } from './format.js';

export const REF = Object.freeze({ L: 9, B: 3 });
const { PI, sin, cos, pow, sqrt, max, min } = Math;
const clamp01 = (x) => min(1, max(0, x));

// ------------------------------------------------------------------ hull forms
export const HULL_FORMS = {
  sail: {
    bs: (t) => 1.5 * (t < 0.58 ? pow(sin((PI / 2) * t / 0.58), 0.72) : 1 - 0.14 * ((t - 0.58) / 0.42) ** 2),
    f: (t) => 0.8 + 0.34 * (1 - t) ** 2,
    d: (t) => 0.06 + 0.4 * pow(sin(PI * (0.08 + 0.84 * t)), 0.7),
    w: (u) => sqrt(max(0, 1 - pow(u, 2.4))),
  },
  motor: {
    bs: (t) => 1.5 * (t < 0.48 ? pow(sin((PI / 2) * t / 0.48), 0.55) : 1 - 0.05 * ((t - 0.48) / 0.52) ** 2),
    f: (t) => 1.0 + 0.32 * (1 - t) ** 2,
    d: (t) => 0.1 + 0.36 * pow(sin(PI * (0.12 + 0.76 * t)), 0.5),
    w: (u) => (u < 0.62 ? 1 - 0.07 * u / 0.62 : 0.93 * max(0, 1 - (u - 0.62) / 0.38) ** 1.1),
  },
};
export function hullZ(t, u) { return -4.5 + 9 * t - 0.45 * (1 - u) * (1 - t) ** 3 + 0.12 * (1 - u) * t ** 8; }
/** Hull surface point: t 0 (bow) → 1 (stern), u 0 (sheer) → 1 (keel), side ±1. */
export function hullPoint(form, t, u, side) {
  const H = HULL_FORMS[form];
  const f = H.f(t), d = H.d(t);
  return [side * H.bs(t) * H.w(u), f - (f + d) * u, hullZ(t, u)];
}
const uAtY = (form, t, y) => { const H = HULL_FORMS[form]; const f = H.f(t), d = H.d(t); return clamp01((f - y) / (f + d)); };
const deckY = (form, t) => HULL_FORMS[form].f(t);
const deckX = (form, t) => HULL_FORMS[form].bs(t);
const zAt = (t) => hullZ(t, 0);

const RES = [
  { st: 18, rows: [1, 2, 1, 1], deck: 2, seg: 6, rig: true, detail: true },
  { st: 7, rows: [0, 1, 0, 0], deck: 1, seg: 3, rig: false, detail: false },
  { st: 4, rows: [0, 1, 0, 0], deck: 1, seg: 3, rig: false, detail: false },
];

export function buildKit(lod = 0) {
  const R = RES[lod];
  const b = createBuilder();
  const ts = range(0, 1, R.st, 1.35);

  // ---------------------------------------------------------------- hull bands (both forms, morph)
  // band: [part, yTop(form,t), yBottom(form,t), rows]
  const bands = [
    [PART.STRIPE, (fm, t) => deckY(fm, t), (fm, t) => deckY(fm, t) - 0.13, R.rows[0]],
    [PART.HULL, (fm, t) => deckY(fm, t) - (R.rows[0] ? 0.13 : 0), () => 0.07, R.rows[1]],
    [PART.BOOT, () => 0.07, () => -0.03, R.rows[2]],
    [PART.ANTIFOUL, () => -0.03, (fm, t) => -HULL_FORMS[fm].d(t), R.rows[3]],
  ];
  if (!R.rows[2]) bands[1][2] = () => -0.03;
  for (const [part, yA, yB, rows] of bands) {
    if (!rows) continue;
    const vs = range(0, 1, rows);
    for (const side of [1, -1]) {
      const surf = (fm) => (t, v) => {
        const ua = uAtY(fm, t, yA(fm, t)), ub = uAtY(fm, t, yB(fm, t));
        return hullPoint(fm, t, ua + (ub - ua) * v, side);
      };
      b.grid(surf('sail'), ts, vs, part, BITS.HULL, { flip: side < 0, g: surf('motor') });
    }
  }
  // transom (t = 1): fan over the section outline, starboard sheer → keel → port sheer
  {
    const us = range(0, 1, lod ? 1 : 4);
    const outline = (fm) => [...us.map((u) => hullPoint(fm, 1, u, 1)), ...[...us].reverse().slice(1).map((u) => hullPoint(fm, 1, u, -1))];
    const ps = outline('sail'), pm = outline('motor');
    b.fan(ps, [0, 0.2, 1], PART.HULL, BITS.HULL, { morph: pm.map((p, k) => [p[0] - ps[k][0], p[1] - ps[k][1], p[2] - ps[k][2]]) });
  }
  // deck (cambered), morph to the motorboat deck
  {
    const deck = (fm) => (t, s) => [s * deckX(fm, t) * 0.995, deckY(fm, t) + 0.05 * (1 - s * s) * min(1, deckX(fm, t) / 1.5), zAt(t)];
    b.grid(deck('sail'), ts, range(-1, 1, lod === 2 ? 1 : R.deck * 2), PART.DECK, BITS.HULL, { g: deck('motor'), flip: true });
  }
  if (R.detail) {
    // toe rail: thin teak strip on the sheer (both forms)
    for (const side of [1, -1]) {
      const rail = (fm) => (t, v) => {
        const x = deckX(fm, t) * (1 - 0.03 * v) * side, y = deckY(fm, t) + 0.05 * (1 - v);
        return [x, y + 0.02 * v, zAt(t)];
      };
      b.grid(rail('sail'), ts, [0, 1], PART.TEAK, BITS.HULL, { flip: side < 0, g: rail('motor') });
    }
  }

  buildSail(b, R, lod);
  buildMotor(b, R, lod);
  return b.finish();
}

// ---------------------------------------------------------------- shared superstructure helper
/**
 * A deckhouse / cabin trunk on hull `form` between stations t0..t1: side walls leaning in, cambered top,
 * raked front. Windows as glass strips on the sides; front face glass when `screen`.
 */
function trunk(b, form, { t0, t1, rake, wf, h, mask, part = PART.SUPER, nT = 4, windows = true, screen = false, winV = [0.32, 0.78], winT = [0.12, 0.8] }) {
  const zb = (tau) => zAt(t0 + (t1 - t0) * tau);
  const wAt = (z) => {
    // invert zAt approximately (zAt is monotonic): linear search on t
    let lo = 0, hi = 1;
    for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (zAt(m) < z) lo = m; else hi = m; }
    return { w: deckX(form, lo) * wf, y: deckY(form, lo) + 0.02 };
  };
  const pt = (tau, v, side) => {
    // v 0 = base, 1 = top edge; the front is raked by `rake` metres
    const z = zb(tau) + rake * v * (1 - tau);
    const { w, y } = wAt(z);
    const lean = 1 - 0.1 * v;
    return [side * w * lean, y + h * v, z];
  };
  const taus = range(0, 1, nT);
  for (const side of [1, -1]) b.grid((tau, v) => pt(tau, v, side), taus, [0, 1], part, mask, { flip: side > 0 });
  const camber = 0.06;
  const top = (tau, s) => {
    const p = pt(tau, 1, 1);
    return [s * p[0], p[1] + camber * (1 - s * s), p[2]];
  };
  b.grid(top, taus, range(-1, 1, 2), part, mask, { flip: true });
  // front & back faces
  const face = (tau) => {
    const pts = [pt(tau, 0, 1), pt(tau, 1, 1)];
    for (const s of [0.5, 0, -0.5]) pts.push(top(tau, s));
    pts.push(pt(tau, 1, -1), pt(tau, 0, -1));
    return pts;
  };
  const f0 = face(0), f1 = face(1);
  b.fan(f0, [0, rake > 0 ? 0.6 : 0, -1], screen ? PART.GLASS : part, mask);
  b.fan(f1, [0, 0, 1], part, mask);
  if (windows) {
    for (const side of [1, -1]) {
      const win = (tau, v) => {
        const p = pt(tau, v, side);
        return [p[0] + side * 0.012, p[1], p[2]];
      };
      b.grid(win, range(winT[0], winT[1], 2), [winV[0], winV[1]], PART.GLASS, mask, { flip: side > 0 });
    }
  }
  return { pt, top };
}

// ---------------------------------------------------------------- sailboat
const MAST_T = 0.36;
function buildSail(b, R, lod) {
  const S = BITS.SAIL;
  const fm = 'sail';
  const zM = zAt(MAST_T) + 0.05;
  const cab = trunk(b, fm, { t0: 0.3, t1: 0.68, rake: 0.38, wf: 0.6, h: 0.42, mask: S, nT: lod ? 1 : 3, windows: lod < 2, winV: [0.38, 0.74] });
  const yCabin = cab.top(0.15, 0)[1];
  const yTop = 12.9, yBoom = yCabin + 0.85, zBoomEnd = 3.45;
  const seg = R.seg;
  // mast (tapered)
  if (lod) b.tube([[0, yCabin - 0.05, zM], [0, yTop, zM]], (k) => [0.085, 0.06][k], 3, PART.ALU, S);
  else b.tube([[0, yCabin - 0.05, zM], [0, 7.3, zM], [0, yTop, zM]], (k) => [0.085, 0.075, 0.05][k], seg, PART.ALU, S);
  if (R.rig) {
    b.tube([[-1.05, 7.3, zM + 0.12], [0, 7.3, zM], [1.05, 7.3, zM + 0.12]], 0.022, 4, PART.ALU, S);       // spreaders
    b.box([0, yTop + 0.06, zM + 0.05], [0.05, 0.06, 0.14], PART.ALU, S);                                     // masthead
    const stern = [0, deckY(fm, 1) + 0.1, zAt(1) - 0.05];
    b.tube([[0, yTop - 0.05, zM + 0.1], stern], 0.012, 3, PART.STEEL, S);                                    // backstay
    for (const side of [1, -1]) {
      const chain = [side * deckX(fm, 0.4) * 0.93, deckY(fm, 0.4) + 0.02, zAt(0.4) + 0.1];
      b.tube([[side * 0.07, yTop - 0.4, zM], [side * 1.03, 7.3, zM + 0.12], chain], 0.011, 3, PART.STEEL, S); // cap shroud
      b.tube([[side * 0.07, 7.1, zM], [side * deckX(fm, 0.38) * 0.9, deckY(fm, 0.38) + 0.02, zAt(0.38) - 0.35]], 0.01, 3, PART.STEEL, S);
      // stanchions + lifelines
      const tl = [0.1, 0.27, 0.47, 0.67, 0.84, 0.96];
      const top = [];
      for (const t of tl) {
        const x = side * (deckX(fm, t) - 0.1), y = deckY(fm, t);
        if (t > 0.12 && t < 0.95) b.tube([[x, y, zAt(t)], [x, y + 0.6, zAt(t)]], 0.013, 4, PART.STEEL, S);
        top.push([x, y + 0.6, zAt(t)]);
      }
      b.tube(top, 0.007, 3, PART.STEEL, S);
      b.tube(top.map((p, k) => [p[0], p[1] - 0.3, p[2]]).slice(1, -1), 0.006, 3, PART.STEEL, S);
    }
    // bow pulpit and stern pushpit (U-shaped rails)
    const tp = 0.1, xp = deckX(fm, tp) - 0.1, yp = deckY(fm, tp);
    b.tube([[xp, yp, zAt(tp)], [xp, yp + 0.6, zAt(tp)], [0.16, deckY(fm, 0.02) + 0.6, zAt(0.02)], [-0.16, deckY(fm, 0.02) + 0.6, zAt(0.02)], [-xp, yp + 0.6, zAt(tp)], [-xp, yp, zAt(tp)]], 0.015, 4, PART.STEEL, S);
    const ts = 0.96, xs = deckX(fm, ts) - 0.1, ys = deckY(fm, ts);
    b.tube([[xs, ys, zAt(ts)], [xs, ys + 0.6, zAt(ts)], [xs * 0.6, ys + 0.62, zAt(1) - 0.05], [-xs * 0.6, ys + 0.62, zAt(1) - 0.05], [-xs, ys + 0.6, zAt(ts)], [-xs, ys, zAt(ts)]], 0.015, 4, PART.STEEL, S);
    // forehatch
    b.box([0, deckY(fm, 0.2) + 0.08, zAt(0.2)], [0.3, 0.06, 0.3], PART.SUPER, S);
    b.box([0, deckY(fm, 0.2) + 0.145, zAt(0.2)], [0.26, 0.006, 0.26], PART.GLASS, S);
  }
  // boom (swings with the main)
  if (lod < 2) b.tube([[0, yBoom, zM + 0.08], [0, yBoom, zBoomEnd]], 0.06, max(3, seg), PART.ALU, S, { aux: 1 });
  // furled main under its cover (moored)
  {
    const z0 = zM + 0.12, z1 = zBoomEnd - 0.25;
    const f = (a, s) => {
      const z = z0 + (z1 - z0) * s;
      const r = 0.24 - 0.1 * s;
      return [r * 0.8 * cos(a), yBoom + 0.17 + r * sin(a) * (a > PI ? 0.75 : 1.15), z];
    };
    b.grid(f, range(0, 2 * PI, max(3, seg)), range(0, 1, lod ? 1 : 4), PART.COVER, BITS.MAIN_COVER, { aux: 1, flip: true });
    if (!lod) b.fan(range(0, 2 * PI, seg).slice(0, seg).map((a) => f(a, 1)), [0, 0, 1], PART.COVER, BITS.MAIN_COVER, { aux: 1 });
  }
  // furled genoa on the forestay (UV strip = cover colour)
  {
    const tack = [0, deckY(fm, 0) + 0.15, zAt(0) + 0.12], head = [0, 11.9, zM - 0.06];
    const pts = range(0, 1, lod ? 1 : 3).map((s) => [0, tack[1] + (head[1] - tack[1]) * s, tack[2] + (head[2] - tack[2]) * s]);
    b.tube(pts, (k, s) => 0.09 * (1 - s) + 0.02, max(3, seg - 2), PART.COVER, BITS.MAIN_COVER);
    // forestay visible when sailing
    if (R.rig) b.tube([tack, head], 0.011, 3, PART.STEEL, BITS.SAILS_UP);
  }
  // cockpit: teak sole + seats, coamings, steering wheel
  if (lod < 1 || lod === 1) {
    const C = BITS.COCKPIT;
    const t0 = 0.69, t1 = 0.965;
    b.grid((t, s) => [s * deckX(fm, t) * 0.62, deckY(fm, t) + 0.065, zAt(t)], range(t0, t1, lod ? 1 : 4), range(-1, 1, 2), PART.TEAK, C, { flip: true });
    if (!lod) {
      for (const side of [1, -1]) {
        b.grid((t, v) => [side * deckX(fm, t) * 0.62, deckY(fm, t) + 0.065 + 0.22 * v, zAt(t)], range(t0, t1 - 0.06, 4), [0, 1], PART.SUPER, C, { flip: side < 0 });
        b.grid((t, v) => [side * deckX(fm, t) * (0.62 + 0.14 * v), deckY(fm, t) + 0.29, zAt(t)], range(t0, t1 - 0.06, 4), [0, 1], PART.TEAK, C, { flip: side > 0 });
      }
      const zw = zAt(0.9), yw = deckY(fm, 0.9) + 0.6;
      b.tube(range(0, 2 * PI, 12).map((a) => [0.38 * cos(a), yw + 0.38 * sin(a), zw]), 0.018, 4, PART.STEEL, C);
      b.tube([[0, yw, zw], [0, yw - 0.35, zw - 0.15], [0, deckY(fm, 0.86) + 0.07, zAt(0.86)]], 0.04, 4, PART.STEEL, C);
    }
  }
  // sprayhood (canvas dodger at the companionway)
  if (lod < 1) {
    const tA = 0.68, zF = zAt(0.6), zA = zAt(tA) + 0.05;
    const W = deckX(fm, tA) * 0.55;
    const yb = cab.top(0.9, 0)[1] - 0.06;
    b.grid((a, s) => {
      const hz = 0.62 * sqrt(max(0, 1 - (1 - s) ** 2));
      return [W * cos(a), yb + hz * sin(a), zF + (zA - zF) * s];
    }, range(0, PI, 5), range(0, 1, 3), PART.COVER, BITS.SPRAYHOOD, { flip: true });
  }
  // hoisted sails (sailing): mainsail with roach and camber, jib to the side
  {
    const z0 = zM + 0.1, yb = yBoom + 0.1, yt = yTop - 0.3;
    const chord0 = zBoomEnd - 0.2 - z0;
    const main = (u, v) => {
      const c = chord0 * pow(1 - u, 0.92) + 0.35 * sin(PI * u) * (1 - u) + 0.12;
      const y = yb + (yt - yb) * u - 0.1 * v * (1 - u);
      return [0.1 * c * sin(PI * v) * (1 - 0.4 * v), y, z0 + c * v];
    };
    b.grid(main, range(0, 1, lod ? lod === 1 ? 2 : 1 : 8), range(0, 1, lod ? 1 : 3), PART.SAIL, BITS.SAILS_UP, { aux: 1 });
    const T = [0, deckY(fm, 0) + 0.35, zAt(0) + 0.2], H = [0, 10.4, zM - 0.6], C = [0, 1.65, zM + 0.9];
    const jib = (u, v) => {
      const lp = [T[0] + (H[0] - T[0]) * u, T[1] + (H[1] - T[1]) * u, T[2] + (H[2] - T[2]) * u];
      const lc = [C[0] + (H[0] - C[0]) * u, C[1] + (H[1] - C[1]) * u, C[2] + (H[2] - C[2]) * u];
      const span = Math.hypot(lc[1] - lp[1], lc[2] - lp[2]);
      return [0.11 * span * sin(PI * v), lp[1] + (lc[1] - lp[1]) * v, lp[2] + (lc[2] - lp[2]) * v];
    };
    b.grid(jib, range(0, 1, lod ? 1 : 5), range(0, 1, lod ? 1 : 3), PART.SAIL, BITS.SAILS_UP, { aux: 2 });
  }
  if (R.rig) buildMooring(b, fm, S);
}

// ---------------------------------------------------------------- motorboat
function buildMotor(b, R, lod) {
  const M = BITS.MOTOR;
  const fm = 'motor';
  trunk(b, fm, { t0: 0.27, t1: 0.6, rake: 0.75, wf: 0.8, h: 0.68, mask: M, nT: lod ? 1 : 3, windows: lod < 2, screen: true, winV: [0.4, 0.86], winT: [0.15, 0.7] });
  if (lod < 2) {
    // cockpit sole (teak) + swim platform
    b.grid((t, s) => [s * deckX(fm, t) * 0.86, deckY(fm, t) + 0.06, zAt(t)], range(0.61, 0.98, lod ? 1 : 4), range(-1, 1, 2), PART.TEAK, M, { flip: true });
    b.box([0, 0.32, zAt(1) + 0.32], [1.15, 0.04, 0.3], PART.TEAK, M);
  }
  if (R.rig) {
    // stainless bow rail, transom drive, aft rails
    for (const side of [1, -1]) {
      const ts = [0.06, 0.14, 0.24, 0.34];
      const top = ts.map((t) => [side * (deckX(fm, t) - 0.1), deckY(fm, t) + 0.5, zAt(t)]);
      b.tube([[0, deckY(fm, 0.01) + 0.5, zAt(0.01)], ...top], 0.015, 4, PART.STEEL, M);
      for (const t of ts.slice(1)) b.tube([[side * (deckX(fm, t) - 0.1), deckY(fm, t), zAt(t)], [side * (deckX(fm, t) - 0.1), deckY(fm, t) + 0.5, zAt(t)]], 0.013, 4, PART.STEEL, M);
    }
    b.box([0, 0.15, zAt(1) + 0.1], [0.2, 0.32, 0.14], PART.BLACK, M);
    // windscreen frame top bar
    b.box([0, deckY(fm, 0.3) + 0.72, zAt(0.3) + 0.75], [deckX(fm, 0.33) * 0.7, 0.02, 0.03], PART.STEEL, M);
    buildMooring(b, fm, M);
  }
  // canvas cockpit cover
  {
    const t0 = 0.6, t1 = 0.97;
    const f = (t, a) => {
      const W = deckX(fm, t) * 0.9;
      return [W * cos(a), deckY(fm, t) + 0.05 + 0.9 * pow(sin(a), 0.35), zAt(t)];
    };
    b.grid(f, range(t0, t1, lod ? 1 : 3), range(0, PI, lod ? 2 : 7), PART.COVER, BITS.MOTOR_COVER, { flip: true });
    if (!lod) b.fan(range(0, PI, 7).map((a) => f(t1, a)), [0, 0, 1], PART.COVER, BITS.MOTOR_COVER);
  }
}

// ---------------------------------------------------------------- fenders, mooring lines, pile
function buildMooring(b, fm, type) {
  // required bits: the boat type AND fenders / lines
  const F = BITS.FENDERS | type, L = BITS.LINES | type;
  for (const side of [1, -1]) {
    for (const t of [0.34, 0.63]) {
      const x = side * (deckX(fm, t) + 0.12), y = deckY(fm, t);
      b.tube([[x, y - 0.08, zAt(t)], [x, y - 0.5, zAt(t)]], 0.1, 6, PART.FENDER, F, { cap: true });
      b.tube([[x, y - 0.08, zAt(t)], [side * deckX(fm, t) * 0.97, y + 0.05, zAt(t)]], 0.008, 3, PART.ROPE, F);
    }
    // bow lines down to the pontoon, stern lines back to the piles
    b.tube([[side * 0.15, deckY(fm, 0.02) + 0.05, zAt(0.02)], [side * 0.55, 0.75, -5.6], [side * 0.9, 0.5, -6.2]], 0.012, 3, PART.ROPE, L, { aux: (p) => (p[2] < -6 ? 3 : 0) });
    b.tube([[side * deckX(fm, 1) * 0.8, deckY(fm, 1) + 0.03, zAt(1) - 0.1], [side * 1.6, 0.4, 8.0]], 0.012, 3, PART.ROPE, L);
  }
  if (fm === 'sail') b.tube([[1.65, -0.5, 8.1], [1.65, 1.05, 8.1]], 0.15, 8, PART.PILE, L, { cap: true });
  // swinging mooring: buoy ahead of the bow + pennant line
  const U = BITS.BUOY | type;
  b.tube(range(0, 1, 4).map((s) => [0, 0.06 + 0.32 * Math.sin(PI * s) * 0 + (s - 0.5) * 0.5, -9.2]), (k, s) => 0.04 + 0.27 * Math.sin(PI * s), 8, PART.RED, U, { cap: true });
  b.tube([[0, deckY(fm, 0.01), zAt(0.01)], [0, 0.15, -8.95]], 0.012, 3, PART.ROPE, U);
}

export const KIT_INFO = { MAST_T, mastZ: () => zAt(MAST_T) + 0.05 };
