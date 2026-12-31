// The steel arch of the Pont Charles-Bessières and the underside of its deck (report 155). Plain numbers and quads: Node- and worker-safe. Drawn by bridges.js.
// Two photographs of May 2020, taken from the car park beside the Rue Saint-Martin (Wikimedia Commons); their cameras were fitted to what the laser of 2025 has: the posts of the railing, an obelisk, the
// stairs. In them the posts of the girder came out 4.00 m apart, twenty fields between the hinges as the bridge was built, so its heights hold to about 10 cm. Seen: the northern half from the outer
// rib to the third, one diagonal in each field, the web closed over the middle 32 m, the zigzag of bars between the ribs, the plates under the pavement. Two more of the same month, from under the bridge, show
// all five ribs, the gangways and the colours: olive paint, plates of a light ochre (against the concrete of the metro's bridge in the same light). Guessed: that the southern half is like the northern one.
import { middle } from './bessieres-top.js';

/** d: m from the middle of the arch along the bridge, v: m from the bridge's middle across it. Heights over the sea (the arch) or from the street's line (deck, h) */
export const ARCH = { mid: 43.44, half: 40, face: 40.6, crown: 515.48, sag: 0.00441, deep: 0.62, wide: 0.31, ribs: [-6, -3, 0, 3, 6], panel: 4, closed: 16 };
const BEAM = { top: -0.3, low: -1, wide: 0.25, foot: 0.16 }, DECK = -0.45;
const EDGE = { v: 8.09, back: 7.86, low: -0.2, plate: [7.33, 6.55, 6.25], h: -0.06, rib: { every: 2.2, wide: 0.3, deep: 0.05 } };      // v: the outer side of the railing's sill
const BAND = [0.11, 0.125, 0.15], OCHRE = [0.82, 0.69, 0.42], RIB = [0.5, 0.43, 0.28], RIM = [0.78, 0.67, 0.46], DARK = [0.42, 0.35, 0.24];
const GANGWAY = { v: 4.5, half: 0.45, y: 0.17, edge: 0.1, every: 1 };      // on the struts, m over the ribs' underside; a cross bar every metre

/** Height of the ribs' underside. */
export const under = (d) => ARCH.crown - ARCH.sag * d * d;
const steps = (a, b, by) => Array.from({ length: Math.round((b - a) / by) }, (_, k) => [a + k * by, a + (k + 1) * by]);

/** g: { steel, concrete, ashlar }, X: the station chain, C: the colours */
export function drawArch(g, X, C) {
  const A = ARCH, S = g.steel, at = (d, v, y) => { const s = A.mid + d, q = X.at(s), u = middle(s) + v; return [q.x + q.nx * u, y, q.z + q.nz * u]; }, deck = (d, h) => X.at(A.mid + d).y + h;
  const quad = (geo, col, ...c) => geo.quad(...c.map((p) => at(...p)), col), foot = (d) => under(d) + A.deep;
  /** a strip along the bridge between two lines [v, height(d)]; an upright bar with four sides */
  const strip = (geo, col, [a, b], [v0, y0], [v1, y1]) => quad(geo, col, [a, v0, y0(a)], [b, v0, y0(b)], [b, v1, y1(b)], [a, v1, y1(a)]);
  const bar = (col, d, w, v0, v1, y0, y1) => { const r = [[d - w, v0], [d + w, v0], [d + w, v1], [d - w, v1]]; r.forEach((p, i) => { const q = r[(i + 1) % 4]; quad(S, col, [...p, y0], [...q, y0], [...q, y1], [...p, y1]); }); };
  const h = (y) => (d) => deck(d, y), inner = [...steps(-A.half, A.half, A.panel)];

  for (const v of A.ribs) {
    const o = Math.sign(v), outer = Math.abs(v) === 6, w = A.wide;
    for (const p of steps(-A.half, A.half, outer ? 2 : 4)) {
      const shut = Math.abs(p[0] + p[1]) / 2 < A.closed, top = shut ? h(BEAM.top) : foot;
      strip(S, C.reseda, p, [v, under], [v, top]); strip(S, C.resedaDark, p, [v - w, under], [v + w, under]);
      if (outer) strip(S, C.resedaLight, p, [v + o * w, under], [v + o * w, (d) => under(d) + 0.05]);
      if (!shut) { strip(S, C.resedaDark, p, [v - w, foot], [v + w, foot]); if (outer) strip(S, C.resedaLight, p, [v + o * w, (d) => foot(d) - 0.05], [v + o * w, foot]); }
    }
    for (const e of [-1, 1]) quad(S, C.reseda, [e * A.half, v - w, under(A.half)], [e * A.half, v + w, under(A.half)], [e * A.half, v + w, foot(A.half)], [e * A.half, v - w, foot(A.half)]);
    // the long beam under the deck, as far as the web is open
    for (const e of [-1, 1]) for (const p of [[A.face, 36], ...steps(A.closed, 36, 4).map(([a, b]) => [b, a])]) {
      const q = p.map((d) => e * d), [t, l] = outer ? [BEAM.top, BEAM.low] : [DECK, -0.9];
      strip(S, C.reseda, q, [v, h(l)], [v, h(t)]); strip(S, C.resedaDark, q, [v - BEAM.foot, h(l)], [v + BEAM.foot, h(l)]);
    }
    // posts: at the outer ribs a flat bar on either side with a lattice between them
    for (let k = 0; k <= 6; k++) for (const e of [-1, 1]) {
      const d = e * (A.half - A.panel * k), y0 = foot(d), y1 = deck(d, BEAM.low); if (!outer) { bar(C.reseda, d, 0.08, v - 0.2, v + 0.2, y0, y1); continue; }
      bar(C.resedaLight, d, 0.11, v + o * w, v + o * (w - 0.05), under(d), deck(d, BEAM.top)); bar(C.reseda, d, 0.11, v - o * (w - 0.05), v - o * w, y0, deck(d, BEAM.top));
      const n = Math.floor((y1 - y0) / 0.55); for (let i = 0; i < n; i++) for (const m of [-1, 1]) { const a = y0 + (y1 - y0) * i / n, b = y0 + (y1 - y0) * (i + 1) / n; quad(S, C.reseda, [d, v - m * w, a], [d, v + m * w, b - 0.07], [d, v + m * w, b], [d, v - m * w, a + 0.07]); }
    }
    // one diagonal in each open field, with its plates
    for (let k = 0; k < 6; k++) for (const e of [-1, 1]) {
      const a = e * (A.half - A.panel * k), b = a - e * A.panel, ya = deck(a, BEAM.low), yb = foot(b), r = 0.075;
      quad(S, C.reseda, [a, v, ya - r], [b, v, yb - r], [b, v, yb + r], [a, v, ya + r]); if (!outer) continue;
      quad(S, C.resedaLight, [a, v, ya], [b, v, yb], [b, v + o * 0.15, yb], [a, v + o * 0.15, ya]);
      quad(S, C.reseda, [b, v, yb], [b + e * 0.8, v, foot(b + e * 0.8)], [b + e * 0.45, v, yb + (ya - yb) * 0.112 + r], [b, v, yb + 0.3]);
    }
    // where the web is closed: flat bars every 4 m, thin plates between them
    if (outer) for (let d = -14; d <= 14; d += 2) { if (d % 4 === 0) bar(C.resedaLight, d, 0.085, v + o * w, v + o * (w - 0.05), under(d), deck(d, DECK)); else quad(S, C.reseda, [d, v, under(d)], [d, v + o * 0.24, under(d)], [d, v + o * 0.24, deck(d, DECK)], [d, v, deck(d, DECK)]); }
    // hinges on their stone, before the piers
    for (const e of [-1, 1]) for (const [geo, col, w0, d0, y0, y1] of [[S, C.resedaDark, 0.36, 39.72, 507.78, under(A.half) + 0.12], [g.ashlar, C.impost, 0.5, 40.05, 507.4, 507.78]]) {
      const c = [[d0, v - w0], [d0, v + w0], [A.face + 0.05, v + w0], [A.face + 0.05, v - w0]].map(([d, q]) => [e * d, q]);
      for (let i = 0; i < 4; i++) { const p = c[i], q = c[(i + 1) % 4]; if (i !== 2) quad(geo, col, [...p, y0], [...q, y0], [...q, y1], [...p, y1]); } quad(geo, col, ...c.map((p) => [...p, y1])); quad(geo, col, ...c.map((p) => [...p, y0]));
    }
  }
  // between the ribs: a strut at every post, long bars in a zigzag from the outer rib to the middle one and back
  for (let d = -36; d <= 36; d += 4) { const y = under(d) + 0.05; quad(S, C.resedaDark, [d - 0.07, -6, y], [d + 0.07, -6, y], [d + 0.07, 6, y], [d - 0.07, 6, y]); quad(S, C.reseda, [d, -6, y], [d, 6, y], [d, 6, y + 0.12], [d, -6, y + 0.12]); }
  for (const o of [-1, 1]) for (let k = 0; k < 20; k++) {
    const V = [6, 3, 0, 3], a = -40 + 4 * k, b = a + 4, v0 = o * V[k % 4], v1 = o * V[(k + 1) % 4], l = Math.hypot(4, v1 - v0), m = (v0 - v1) / l * 0.08, n = 4 / l * 0.08;
    quad(S, C.resedaDark, [a + m, v0 + n, under(a) + 0.03], [b + m, v1 + n, under(b) + 0.03], [b - m, v1 - n, under(b) + 0.03], [a - m, v0 - n, under(a) + 0.03]);
  }
  // the painters' gangways between the outer rib and the next, on the struts: plates with upturned edges, a flat bar across every metre
  { const { v: m, half: w, y: lift, edge, every } = GANGWAY, y = (d) => under(d) + lift, hi = (d) => y(d) + edge; for (const o of [-1, 1]) for (const p of inner) {
    strip(S, C.reseda, p, [o * m - w, y], [o * m + w, y]); for (const e of [-w, w]) strip(S, C.resedaLight, p, [o * m + e, (d) => y(d) - 0.02], [o * m + e, hi]);
    for (let d = p[0] + every / 2; d < p[1]; d += every) quad(S, C.resedaLight, [d - 0.03, o * m - w, y(d) - 0.02], [d + 0.03, o * m - w, y(d) - 0.02], [d + 0.03, o * m + w, y(d) - 0.02], [d - 0.03, o * m + w, y(d) - 0.02]);
  } }
  // the deck between the outer ribs, its cross beams and stringers
  for (const p of [[-A.face, -A.half], ...inner, [A.half, A.face]]) { strip(g.concrete, DARK, p, [-5.75, h(DECK)], [5.75, h(DECK)]); for (const v of [-4.5, -1.5, 1.5, 4.5]) strip(S, C.resedaDark, p, [v, h(DECK)], [v, h(-0.72)]); }
  for (let d = -40; d <= 40; d += 4) { const [t, l] = [deck(d, DECK), deck(d, -0.85)]; for (const e of [-0.1, 0.1]) quad(S, C.resedaDark, [d + e, -6, l], [d + e, 6, l], [d + e, 6, t], [d + e, -6, t]); quad(S, C.resedaDark, [d - 0.1, -6, l], [d + 0.1, -6, l], [d + 0.1, 6, l], [d - 0.1, 6, l]); }
  // under the pavements: the lower side of the dark band along the edge (its face: bessieres-top.js), its beam, ochre plates that slope down to the outer rib, a rib every 2.2 m
  const { v: V, back, low: lo, plate: [p0, p1, p2], h: ph, rib: R } = EDGE, end = A.face + 0.5;
  for (const o of [-1, 1]) {
    for (const p of [[-end, -A.half], ...inner, [A.half, end]]) {
      strip(S, BAND, p, [o * V, h(lo)], [o * back, h(lo)]);
      strip(g.concrete, RIM, p, [o * back, h(lo)], [o * p0, h(lo)]); strip(g.concrete, RIM, p, [o * p0, h(lo)], [o * p0, h(ph)]);
      strip(g.concrete, OCHRE, p, [o * p0, h(ph)], [o * p1, h(ph)]); strip(g.concrete, OCHRE, p, [o * p1, h(ph)], [o * p2, h(BEAM.top)]); strip(S, C.resedaDark, p, [o * p2, h(BEAM.top)], [o * (6 - BEAM.wide), h(BEAM.top)]); strip(S, C.resedaDark, p, [o * (6 - BEAM.wide), h(BEAM.top)], [o * (6 - BEAM.wide), h(DECK)]);
    }
    for (let d = -39.83 + R.every / 2; d < 39.8; d += R.every) {
      const a = d - R.wide / 2, b = d + R.wide / 2, r = ph - R.deep, q = [a, b]; strip(g.concrete, RIB, q, [o * p0, h(r)], [o * p1, h(r)]); strip(g.concrete, RIB, q, [o * p1, h(r)], [o * p2, h(BEAM.top - R.deep)]);
      for (const e of q) quad(g.concrete, RIB, [e, o * p0, deck(e, r)], [e, o * p1, deck(e, r)], [e, o * p1, deck(e, ph)], [e, o * p0, deck(e, ph)]);
    }
  }
}
