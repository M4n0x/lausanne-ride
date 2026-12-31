// The ten halls of the m2 between Ouchy and the CHUV: walls, ceilings, columns, what lies behind the glass. Pure geometry (Node-safe).
//
// Seen in photos (Commons, compared only) and in what the engineers and architects show of them:
//   Ouchy     white beams of concrete close together, light between them; windows over the screens; blue walls at the ends, red buffers and stop discs
//   Jordils   the platform towards the Croisettes runs along the old station: arches of brown sandstone on a pale foot, dark glass in them, dark round columns (ingphi.ch)
//   Délices   glass on both sides, behind it a court open to the sky: pale wall with a ramp and a handrail, a railing on top; yellow-green parapet, dark flat columns (ingphi.ch)
//   Grancy    from above: a roof of turquoise glass over the tracks, upstands of white concrete, a long front of glass on one side
//   Gare      blue wall, ceiling of metal with large round holes, dark round columns by the edge, steel trusses over the tracks, yellow arrows on the floor
//   Flon      ceiling of wooden slats with square recesses, square pale columns with an upright lamp, a drain across the dark floor; lift fronts in lime green
//   Riponne   tall grey band, dark ceiling with small lamps, piers of concrete, blue glass high up
//   Bessières smooth pale concrete with the holes of its formwork, turquoise glass round the lifts (up on the bridge)
//   Ours      a shaft of 22 m from the square down to the rails, pale and blue concrete, struts across it, four lifts, daylight through a floor of glass (batiweb.com)
//   CHUV      leaning ribs of concrete, pale green panels between them, white props, daylight along the top of the wall, orange signs
// Guessed: all heights but that of Ours; Bessières but for its concrete; Grancy from the inside; the upper part of Riponne; the lift fronts at Flon down here (seen one
// storey up); how the shaft at Ours was finished (from its section); all stairs. Left out on purpose: works of art, adverts, logos.
import { CONCRETE, PLAIN, LAMP, STEEL, WOOD, HOLES, DAY, SLAB, MASONRY, FORM, PANEL, ROOF, BOARDS } from './kit.js';
import { FLOOR as F } from './stations-plan.js';
import { ALU, GREY, DARK, INOX, SCREEN, BAND, seats, bin, pillar, map, plate, lifts, hang } from './platform.js';

const WHITE = [0.72, 0.72, 0.7], SKY = [0.62, 0.8, 1], RAW = [0.42, 0.415, 0.4], PALE = [0.56, 0.555, 0.53];
const near = (v, a) => Math.min(1, Math.abs(v) / a);

/** the furniture along the wall: a place for each thing, never where the rider waits */
function furnish(h, x, { seat = [-7.2, 3.4], off = 0.06, help = -2.2, plan = -4.6, can = [-9.6, 0.4], clear = 1.2 } = {}) {
  for (const s of seat) if (x.clear(h.mid + s, 0.95)) seats(h, x, h.mid + s, off);
  for (const s of can) if (x.clear(h.mid + s, 0.3)) bin(h, x, h.mid + s, off + 0.28);
  if (help !== null && x.clear(h.mid + help, 0.4)) pillar(h, x, h.mid + help, off + 0.18);
  if (plan !== null && x.clear(h.mid + plan, 0.7)) map(h, x, h.mid + plan, off);
}
const boards = (h, x, { at = [-5.6, 6.4], to = 1.75, y = h.H - 0.75 } = {}) => { for (const s of at) { const b = h.sheet[x.k ? '>Ouchy' : '>Croisettes']; hang(h, h.mid + s, x.e + x.d * to, 1.0, Math.min(y, F + 2.75), b, b); } };
/** the name across the platform, on magenta, under the ceiling */
const banner = (h, x, s, to, w = 1.5) => { const n = h.sheet[h.q.name]; hang(h, h.mid + s, x.e + x.d * to, w, Math.min(h.H - 0.62, F + 2.6), n, n, [0.5, 0.04, 0.24]); };
/** a wall along the whole hall */
const wall = (h, { d, w }, y0, y1, c, kind, off = 0, f = 1, a = h.s0, b = h.s1) => h.k.strip(a, b, [w - d * off, y0], [w - d * off, y1], c, kind, f, 1.3, 0.65);
const foot = (h, x, c = GREY) => { wall(h, x, F, F + 0.12, c, STEEL, 0.012, 0.8); };
/** posts, a rail below and one on top, glass between: from s = a to b at o */
function front(h, o, a, b, y0, y1, step, c = GREY, tint = [0.5, 0.66, 0.68]) {
  const n = Math.max(1, Math.round((b - a) / step)); h.glass.strip(a, b, [o, y0], [o, y1], tint, PLAIN, 1, 3);
  for (let i = 0; i <= n; i++) { const s = a + ((b - a) * i) / n; h.k.box(s - 0.025, s + 0.025, o - 0.04, o + 0.04, y0, y1, c, STEEL, 1, 't'); }
  for (const y of [y0, y1 - 0.06]) h.k.strip(a, b, [o, y], [o, y + 0.06], c, STEEL, 1, 3);
}
/** windows high in the wall */
function windows(h, { d, w }, y0, y1, step, c = SKY, f = 0.6, a = h.s0 + 0.6, b = h.s1 - 0.6) {
  const n = Math.round((b - a) / step);
  for (let i = 0; i < n; i++) { const s = a + ((b - a) * i) / n, e = a + ((b - a) * (i + 1)) / n; h.k.strip(s + 0.06, e - 0.06, [w - d * 0.02, y0], [w - d * 0.02, y1], c, DAY, f, 4); h.k.strip(e - 0.06, e + 0.06, [w - d * 0.05, y0], [w - d * 0.05, y1], WHITE, STEEL); }
  for (const y of [y0, y1]) h.k.strip(a, b, [w - d * 0.05, y - 0.05], [w - d * 0.05, y + 0.05], WHITE, STEEL, 1, 3);
}

/** Every hall: (h) → build(); before that it says what else is lit (h.spots, h.day), and how far its end walls must reach (h.lo, h.hi, h.top) */
export const HALLS = [
  function ouchy(h) {
    h.day = (s, o, y) => 0.75 * near(y - F, 4) + 0.15; h.under = () => h.H - 0.55;
    return () => {
      const { k, H, wL, wR, s0, s1 } = h, B = [0.78, 0.78, 0.77];
      k.strip(s0, s1, [wL, H], [wR, H], [0.86, 0.93, 1], DAY, 0.75, 3, 2.5);
      for (let s = s0 + 0.5; s < s1 - 0.4; s += 1.5) k.beam(s, s + 0.4, wL, wR, H - 0.55, H, B, PLAIN);
      for (const x of h.sides) {
        wall(h, x, F, H, WHITE, PLAIN); foot(h, x); windows(h, x, H - 1.75, H - 0.75, 3, SKY, 0.8);
        const scr = x.e + x.d * 0.1; front(h, scr, s0, s1, F + SCREEN + BAND, H - 0.55, 3, [0.5, 0.52, 0.55]);
        for (const s of [-9.5, 1.2, 11]) if (x.clear(h.mid + s, 0.1)) plate(h, x, h.mid + s, F + 1.95, 0.34);
        furnish(h, x, { seat: [-6.4, 4.2, 8.2] }); boards(h, x);
      }
      for (const t of h.T.filter((v) => v > 1).concat(0)) { // where the line ends
        k.box(s0 + 0.03, s0 + 0.75, t - 0.62, t + 0.62, -0.16, 0.75, [0.55, 0.03, 0.03], PLAIN); k.signAcross(s0 + 0.82, t, 0.5, 0.42, 0.92, -1, h.sheet.stop.r, 1.6);
      }
    };
  },
  function jordils(h) {
    const right = h.sides[1], a0 = 286.6, b0 = 313.8, bays = 6;
    h.day = (s, o, y) => 0.12 + (o < 0 ? 0.25 * near(y - F, 3) : 0);
    return () => {
      const { k, H, wL, wR, s0, s1 } = h;
      k.strip(s0, s1, [wL, H], [wR, H], [0.66, 0.66, 0.64], PANEL, 1, 2, 1.4);
      const [left] = h.sides; wall(h, left, F, H, RAW, FORM, 0, 1.1); foot(h, left); windows(h, left, H - 0.75, H - 0.2, 3.4, SKY, 0.55);
      for (const s of [-8.6, 1, 9.5]) if (left.clear(h.mid + s, 0.1)) plate(h, left, h.mid + s, F + 1.75, 0.34);
      furnish(h, left, { seat: [-5.6, 4] }); boards(h, left); banner(h, left, -1.5, 1.6, 1.25);
      // the old station
      const { d, w } = right, STONE = [0.46, 0.43, 0.36], SAND = [0.36, 0.27, 0.165], n = 10, step = (b0 - a0) / bays, P = 0.55, o = w - d * 0.36, spring = F + 1.85, rise = H - 0.22 - spring;
      for (const [a, b] of [[s0, a0 - P], [b0 + P, s1]]) wall(h, right, F, H, WHITE, PLAIN, 0, 1, a, b);
      for (let i = 0; i <= bays; i++) {
        const s = a0 + i * step; h.places.solids.push({ s, o: w, r: 0.75 }); const sides = (y0, y1, grow, c) => { k.strip(s - P - grow, s + P + grow, [o - d * grow, y0], [o - d * grow, y1], c, MASONRY, 1, 2, 0.8); for (const e of [-1, 1]) k.across(s + e * (P + grow), Math.min(o - d * grow, w), Math.max(o - d * grow, w), y0, y1, c, MASONRY, 0.8); };
        sides(F, F + 1.05, 0.05, STONE); k.strip(s - P - 0.05, s + P + 0.05, [o - d * 0.05, F + 1.05], [o, F + 1.05], STONE, MASONRY); sides(F + 1.05, spring, 0, SAND);
        k.strip(s - P, s + P, [o, spring], [o, H], SAND, MASONRY, 1, 2, 0.8); if (!i || i === bays) k.across(s + (i ? P : -P), Math.min(o, w), Math.max(o, w), spring, H, SAND, MASONRY, 0.8);
        h.places.solids.push({ s, o: right.e + d * 2.95, r: 0.15 }); k.post(s, right.e + d * 2.95, 0.13, F, H, [0.05, 0.055, 0.065], PLAIN, 10);
        if (i === bays) continue;
        const x0 = s + P, x1 = s + step - P, c = (x0 + x1) / 2, r = (x1 - x0) / 2, at = (j) => { const t = (j / n) * Math.PI; return [c - r * Math.cos(t), spring + rise * Math.sin(t)]; };
        for (let j = 0; j < n; j++) { // the arch: its face up to the ceiling, its underside
          const [u, y] = at(j), [v, z] = at(j + 1), uv = [[u, y], [v, z], [v, H], [u, H]];
          k.plate([[u, o, y], [v, o, z], [v, o, H], [u, o, H]], SAND, MASONRY, 1, uv); k.plate([[u, o, y], [v, o, z], [v, w, z], [u, w, y]], STONE, MASONRY, 0.7);
        }
        // in it a dark panel, over it dark glass in pale frames
        k.strip(x0, x1, [w, F], [w, F + 1.1], [0.055, 0.056, 0.06], PLAIN, 1, 2); k.strip(x0, x1, [w, F + 1.1], [w, H], [0.05, 0.07, 0.085], PLAIN, 1, 2);
        for (const y of [F + 1.1, F + 1.95]) k.strip(x0, x1, [w - d * 0.02, y], [w - d * 0.02, y + 0.07], ALU, STEEL);
        for (const s of [x0 + 0.04, c - 0.55, c + 0.55, x1 - 0.1]) k.strip(s, s + 0.06, [w - d * 0.02, F + 1.1], [w - d * 0.02, H], ALU, STEEL);
      }
      foot(h, right, DARK); boards(h, right, { to: 1.6 }); banner(h, right, 1.5, 2.1, 1.25);
      const mid = (i) => a0 + (i + 0.5) * step; seats(h, right, mid(1), 0.1); seats(h, right, mid(3), 0.1); pillar(h, right, mid(2) + 0.7, 0.3); bin(h, right, mid(2) - 0.8, 0.35); map(h, right, mid(4), 0.09); plate(h, right, s0 + 2.4, F + 1.9, 0.34);
      k.strip(s0, s1, [right.e + d * 2.35, F + 0.005], [right.e + d * 2.43, F + 0.005], DARK, STEEL, 1, 4);
    };
  },
  function delices(h) {
    const out = 6.2; h.lo = h.wL - out; h.hi = h.wR + out; h.top = F + 7.5;
    h.day = (s, o, y) => 0.95 * Math.exp(-Math.min(Math.abs(o - h.wL), Math.abs(o - h.wR)) / 1.6) + 0.15; h.under = () => h.H;
    return () => {
      const { k, H, wL, wR, s0, s1 } = h;
      k.strip(s0, s1, [wL, H], [wR, H], [0.8, 0.81, 0.81], PANEL, 1, 2, 1.2);
      for (const x of h.sides) {
        const { d, w } = x, LIME = [0.36, 0.44, 0.03], C = [0.66, 0.76, 0.84], court = w + d * 3.3, up = F + 3.5;
        wall(h, x, F, F + 0.55, LIME, PLAIN, 0, 1); k.strip(s0, s1, [w - d * 0.05, F + 0.55], [w + d * 0.12, F + 0.55], GREY, STEEL, 1, 3); front(h, w, s0, s1, F + 0.58, H, 2.3, [0.09, 0.1, 0.115]);
        k.own = 0.62; // outside: daylight, not the hall's
        k.strip(s0, s1, [w, F - 0.3], [court, F - 0.3], [0.4, 0.4, 0.38], SLAB, 0.7, 3); k.strip(s0, s1, [court, F - 0.3], [court, up], C, PANEL, 0.95, 2, 1.3); k.strip(s0, s1, [court, up], [court + d * 0.35, up], WHITE, CONCRETE, 1, 3);
        const y = (s) => F - 0.3 + ((s - s0) / (s1 - s0)) * 2.4 * (d > 0 ? 1 : 1), ya = y(s0), yb = y(s1), r = court - d * 1.15; // the ramp along the wall, its handrail
        k.strip(s0, s1, [r, F - 0.3, r, F - 0.3], [r, ya, r, yb], [0.6, 0.66, 0.7], CONCRETE, 0.8, 3); k.strip(s0, s1, [r, ya, r, yb], [court, ya, court, yb], [0.45, 0.45, 0.43], CONCRETE, 0.8, 3);
        for (const g of [0.55, 0.95]) k.bar([s0, court - d * 0.09, ya + g], [s1, court - d * 0.09, yb + g], 0.025, INOX);
        for (let s = s0 + 0.2; s < s1; s += 0.3) k.strip(s, s + 0.035, [court + d * 0.1, up], [court + d * 0.1, up + 1], INOX, STEEL, 0.85); k.strip(s0, s1, [court + d * 0.1, up + 1], [court + d * 0.1, up + 1.06], INOX, STEEL, 1, 3);
        k.strip(s0, s1, [court + d * 1.1, up], [court + d * 1.25, up + 1.5], [0.1, 0.19, 0.05], CONCRETE, 0.9, 1.3, 0.8);
        const n = h.sheet[h.q.name]; k.sign(h.mid - 2, 0.6 * n.ratio, court - d * 0.04, F + 2.1, F + 2.7, -d, n.r, 1.1);
        k.own = null;
        k.strip(s0, s1, [w + d * out, F + 2], [w + d * out, F + 7.5], SKY, DAY, 0.95, 4); k.strip(s0, s1, [w + d * out, F + 7.4], [w - d * 0.1, F + 7.5], SKY, DAY, 0.85, 4);
        for (let s = h.mid - 11.5; s < s1 - 1; s += 4.6) if (x.clear(s, 0.2)) { h.places.solids.push({ s, o: w - d * 0.12, r: 0.15 }); k.box(s - 0.09, s + 0.09, w - d * 0.12 - 0.12, w - d * 0.12 + 0.12, F, H, [0.085, 0.095, 0.115], STEEL); }
        furnish(h, x, { seat: [-9.2, 0, 4.6], can: [-6.4], help: -2.4, plan: 7, off: 0.12 }); boards(h, x, { to: 1.3 });
      }
    };
  },
  function grancy(h) {
    const out = 7; h.top = h.H + 3; h.lo = h.wL - out; h.under = (o) => (o > h.eL - 1.05 && o < h.eR + 1.05 ? h.H + 0.05 : h.H - 0.3);
    h.day = (s, o, y) => { const a = Math.max(0, h.eL - 0.9 - o, o - h.eR - 0.9); return 0.85 / (1 + a * a * 0.35) * (0.55 + 0.45 * near(y, 5)) + 0.7 * Math.exp((h.wL - o) / 2); };
    return () => {
      const { k, H, wL, wR, eL, eR, s0, s1 } = h, a = eL - 1, b = eR + 1, W = [0.7, 0.7, 0.68];
      k.strip(s0, s1, [a, H + 0.5], [b, H + 0.5], [0.27, 0.6, 0.55], ROOF, 0.8, 2, 1.6);
      for (const [o, o1] of [[a, wL], [b, wR]]) { k.strip(s0, s1, [o, H - 0.3], [o, H + 0.5], W, CONCRETE, 1, 2); k.strip(s0, s1, [o, H - 0.3], [o1, H - 0.3], W, FORM, 1, 2, 1.2); }
      for (let s = s0 + 0.8; s < s1; s += 1.6) k.beam(s - 0.06, s + 0.06, a, b, H + 0.22, H + 0.48, [0.42, 0.45, 0.45], STEEL);
      for (let s = s0 + 2; s < s1; s += 4.8) k.beam(s - 0.16, s + 0.16, a, b, H - 0.3, H + 0.2, W, CONCRETE);
      const [left, right] = h.sides;
      wall(h, right, F, H, RAW, FORM, 0, 1.15); foot(h, right); windows(h, right, H - 1.25, H - 0.45, 3.2, SKY, 0.7);
      for (const s of [-9.4, 0.6, 10.2]) if (right.clear(h.mid + s, 0.1)) plate(h, right, h.mid + s, F + 1.85, 0.36);
      furnish(h, right, { seat: [-6.2, 4.6, 8] }); boards(h, right);
      // the front of glass: the yard, its hedge, a house over the way
      wall(h, left, F, F + 0.18, GREY, STEEL); front(h, wL, s0, s1, F + 0.18, H - 0.3, 2.4, [0.2, 0.21, 0.22]);
      k.own = 0.5; k.strip(s0, s1, [wL, F - 0.05], [wL - 6, F - 0.05], [0.16, 0.16, 0.165], CONCRETE, 1, 3, 2); k.strip(s0, s1, [wL - 5, F], [wL - 5.2, F + 1.7], [0.08, 0.15, 0.04], CONCRETE, 1, 1.2, 0.7);
      k.strip(s0, s1, [wL - 6.4, F], [wL - 6.4, H + 3], [0.62, 0.52, 0.3], PLAIN, 1.1, 3);
      for (let s = s0 + 1.4; s < s1 - 1; s += 3.1) for (const y of [F + 2.1, F + 4.9]) { k.strip(s, s + 1.1, [wL - 6.36, y], [wL - 6.36, y + 1.7], [0.1, 0.13, 0.16], PLAIN, 1); k.strip(s - 0.45, s, [wL - 6.34, y], [wL - 6.34, y + 1.7], [0.12, 0.25, 0.18], WOOD, 1); }
      k.own = null; k.strip(s0, s1, [wL - 6.4, H + 3], [wL - 0.1, H + 2.9], SKY, DAY, 0.9, 4);
      for (const s of [-6.8, 2.6]) if (left.clear(h.mid + s, 1)) seats(h, left, h.mid + s, 0.12); bin(h, left, h.mid + 5.2, 0.4); pillar(h, left, h.mid - 2, 0.3); boards(h, left); banner(h, left, -0.6, 2.3);
    };
  },
  function gare(h) {
    const up = h.H + 2.5, inner = 0.62; h.top = up; h.under = (o) => h.H;
    for (const x of h.sides) for (let s = h.s0 + 1.6; s < h.s1; s += 3.2) h.spots.push([s, x.e + x.d * 1.7, h.H, 0.55]);
    return () => {
      const { k, s0, s1, eL, eR, H } = h, METAL = [0.5, 0.49, 0.47], BLACK = [0.035, 0.037, 0.043], Y = [0.85, 0.58, 0.02];
      k.strip(s0, s1, [eL - 2, up], [eR + 2, up], [0.07, 0.08, 0.095], CONCRETE, 1, 3, 2);
      for (const x of h.sides) {
        const { d, e, w } = x, o = e + d * inner;
        k.grain = 2.9; k.strip(s0, s1, [o, H], [w, H], METAL, HOLES, 1, 2, 1); k.grain = 1;
        k.strip(s0, s1, [o, H], [o, H + 0.32], METAL, STEEL, 0.9, 3); front(h, o, s0, s1, H + 0.32, up, 3.2, [0.16, 0.18, 0.2], [0.25, 0.42, 0.48]); // the gallery over the tracks
        k.strip(s0, s1, [e + d * 2, H], [e + d * 2, up], [0.05, 0.09, 0.12], PLAIN, 1, 3);
        for (let s = s0 + 1.6; s < s1; s += 3.2) { k.disc(s, e + d * 1.7, H - 0.012, 0.13, [1.4, 1.35, 1.2], LAMP); }
        wall(h, x, F, H, [0.1, 0.15, 0.4], PLAIN, 0, 1.1); foot(h, x);
        for (const s of [-10.6, 0, 9.8]) if (x.clear(h.mid + s, 0.1)) plate(h, x, h.mid + s, F + 1.75, 0.4);
        for (const s of [h.mid - 10.22, h.mid, h.mid + 10.22]) if (x.clear(s, 0.5)) { h.places.solids.push({ s, o: e + d * 0.75, r: 0.3 }); k.post(s, e + d * 0.75, 0.27, F, up, BLACK, STEEL, 16, 1.4); k.post(s, e + d * 0.75, 0.3, F, F + 0.05, INOX, STEEL, 16); }
        for (const v of x.doors) { // step aside, then in: yellow lines beside the doors, arrows out in the middle
          const L = (a, b, c, e1, r = 0.045) => { const n = Math.hypot(c - a, e1 - b), u = (-(e1 - b) / n) * r, t = ((c - a) / n) * r; k.plate([[v + a + u, e + d * (b + t), F + 0.009], [v + c + u, e + d * (e1 + t), F + 0.009], [v + c - u, e + d * (e1 - t), F + 0.009], [v + a - u, e + d * (b - t), F + 0.009]], Y, PLAIN, 1.3); };
          for (const f of [-1, 1]) { L(f * 0.86, 0.42, f * 0.86, 0.85); L(f * 0.86, 0.85, f * 1.5, 1.35); for (const g of [0, 0.22, 0.44]) { L(f * (1.35 + g), 0.62, f * (1.2 + g), 0.75, 0.035); L(f * (1.2 + g), 0.75, f * (1.35 + g), 0.88, 0.035); } }
        }
        furnish(h, x, { seat: [-7.6, -3.2, 3.6, 7], can: [-5.4], help: 1.9, plan: null }); boards(h, x, { at: [-4.2, 7], to: 1.6 });
      }
      for (let s = s0 + 1, i = 0; s < s1 - 3; s += 3.2, i++) { // the trusses
        const A = [s, eL - 0.6, H + 0.5], B = [s, eR + 0.6, H + 0.5], C = [s, eL - 0.6, up - 0.1], D = [s, eR + 0.6, up - 0.1], c = [0.24, 0.27, 0.29], M = (u, v, t) => u.map((q, j) => q + (v[j] - q) * t);
        k.bar(A, B, 0.07, c); k.bar(C, D, 0.05, c); for (const [u, v] of [[0, 0.25], [0.5, 0.25], [0.5, 0.75], [1, 0.75]]) k.bar(M(A, B, u), M(C, D, v), 0.035, c); if (i % 2) k.bar([s, eL - 0.6, up - 0.1], [s + 3.2, eR + 0.6, up - 0.1], 0.035, c); else k.bar([s, eR + 0.6, up - 0.1], [s + 3.2, eL - 0.6, up - 0.1], 0.035, c);
      }
    };
  },
  function flon(h) {
    const up = h.H + 0.7, cols = [-9.6, -3.2, 3.2, 9.6].map((s) => h.mid + s), at = 3.5; h.top = up; h.under = (o) => (o < h.eL - 0.55 || o > h.eR + 0.55 ? h.H : up);
    for (const x of h.sides) for (const s of cols) { h.spots.push([s, x.e + x.d * at, F + 2.9, 1.15]); h.spots.push([s + 3.2, x.e + x.d * 4.6, h.H, 0.5]); h.spots.push([s + 3.2, x.e + x.d * 2.2, h.H, 0.45]); }
    return () => {
      const { k, s0, s1, eL, eR, H } = h, SLAT = [0.52, 0.27, 0.09];
      k.strip(s0, s1, [eL - 0.6, up], [eR + 0.6, up], [0.2, 0.215, 0.235], PANEL, 1, 3, 2);
      for (const x of h.sides) {
        const { d, e, w } = x;
        k.strip(s0, s1, [e + d * 0.55, H], [w, H], SLAT, WOOD, 1, 1.6, 0.96); k.strip(s0, s1, [e + d * 0.55, H - 0.04], [e + d * 0.55, up], SLAT, PLAIN, 0.5, 3);
        for (const s of cols) for (const o of [2.2, 4.6]) { // a recess with its lamp
          const c = s + 3.2, m = e + d * o; if (c > s1 - 1) continue;
          k.box(c - 0.45, c + 0.45, m - 0.45, m + 0.45, H - 0.012, H + 0.01, [0.05, 0.03, 0.015], PLAIN, 1, 't'); k.strip(c - 0.45, c + 0.45, [m - 0.45, H - 0.014], [m + 0.45, H - 0.014], [0.06, 0.035, 0.018], PLAIN); k.disc(c, m, H - 0.03, 0.14, [1.5, 1.35, 1.05], LAMP); k.post(c, m, 0.17, H - 0.045, H - 0.014, DARK, PLAIN, 8);
        }
        wall(h, x, F, H, [0.4, 0.41, 0.43], PANEL); foot(h, x);
        for (const s of cols) if (x.clear(s, 0.35)) {
          const m = e + d * at; h.places.solids.push({ s, o: m, r: 0.4 }); k.box(s - 0.3, s + 0.3, m - 0.3, m + 0.3, F, H, [0.58, 0.58, 0.57], PLAIN, 1, 't', 0.6); k.box(s - 0.32, s + 0.32, m - 0.32, m + 0.32, F, F + 0.14, GREY, STEEL);
          for (const f of [-1, 1]) { const u = s + f * 0.33; k.across(u, m - 0.055, m + 0.055, F + 1.5, H - 0.02, [1.55, 1.42, 1.15], LAMP); for (const v of [-0.075, 0.075]) k.across(u, m + v - 0.02, m + v + 0.02, F + 1.5, H, INOX, STEEL); }
        }
        lifts(h, x, h.mid + 0.4, [0.36, 0.55, 0.02]);
        for (const s of [-10, 6.6]) plate(h, x, h.mid + s, F + 1.85, 0.42);
        banner(h, x, 5.2, 2.4, 1.9); banner(h, x, -7, 2.4, 1.9); boards(h, x, { at: [-3.8, 8.4], to: 1.55 });
        k.strip(s0, s1, [e + d * 2.72, F + 0.006], [e + d * 2.84, F + 0.006], [0.12, 0.12, 0.125], HOLES, 1, 3); for (const o of [2.7, 2.84]) k.strip(s0, s1, [e + d * o, F + 0.008], [e + d * (o + 0.02), F + 0.008], INOX, STEEL, 1, 3);
        seats(h, x, h.mid - 6.4, 0.06); seats(h, x, h.mid - 4.4, 0.06); seats(h, x, h.mid + 9, 0.06); bin(h, x, h.mid + 3.2, 0.36); pillar(h, x, h.mid + 4.4, 0.24); map(h, x, h.mid - 2.6);
      }
    };
  },
  function riponne(h) {
    for (const x of h.sides) for (let s = h.s0 + 1.2; s < h.s1; s += 2.4) h.spots.push([s, x.w - x.d * 0.9, h.H, 0.35]);
    h.day = (s, o, y) => 0.22 * near(y - F - 1, 3);
    return () => {
      const { k, s0, s1, wL, wR, H } = h, CEIL = [0.13, 0.135, 0.145];
      k.strip(s0, s1, [wL, H], [wR, H], CEIL, PLAIN, 1, 2, 1.4);
      for (const x of h.sides) {
        const { d, e, w } = x, scr = e + d * 0.1, y = F + SCREEN + BAND;
        k.strip(s0, s1, [scr, y], [scr - d * 0.55, y + 1.15], [0.36, 0.36, 0.36], PANEL, 1, 2, 0.8); k.strip(s0, s1, [scr - d * 0.55, y + 1.15], [scr - d * 0.55, H], CEIL, PLAIN, 1, 3); // the tall band
        wall(h, x, F, F + 2.95, PALE, FORM, 0, 0.9); foot(h, x);
        const g = F + 3.05; k.strip(s0, s1, [w - d * 0.02, g], [w - d * 0.02, H], [0.12, 0.2, 0.75], DAY, 0.42, 3); k.strip(s0, s1, [w - d * 0.12, g - 0.12], [w - d * 0.12, g], GREY, STEEL, 1, 3); k.strip(s0, s1, [w, g], [w - d * 0.12, g], GREY, STEEL, 1, 3);
        for (let s = s0 + 0.4; s < s1; s += 0.62) k.strip(s, s + 0.045, [w - d * 0.05, g], [w - d * 0.05, H], [0.16, 0.2, 0.34], STEEL, 1, 1); k.strip(s0, s1, [w - d * 0.05, g + 1.05], [w - d * 0.05, g + 1.1], [0.16, 0.2, 0.34], STEEL, 1, 3);
        for (let s = h.mid - 13; s < s1 - 0.5; s += 5.2) if (x.clear(s, 0.35)) { h.places.solids.push({ s, o: w, r: 0.45 }); k.box(s - 0.24, s + 0.24, Math.min(w, w - d * 0.4), Math.max(w, w - d * 0.4), F, H, [0.46, 0.455, 0.44], CONCRETE, 1, 't', 0.5); }
        for (let s = s0 + 1.2; s < s1; s += 2.4) for (const o of [0.9, 1.9]) k.disc(s + (o > 1 ? 1.2 : 0), w - d * o, H - 0.01, 0.06, [1.3, 1.35, 1.5], LAMP);
        for (const s of [-10.4, 0, 10.4]) if (x.clear(h.mid + s, 0.1)) plate(h, x, h.mid + s, F + 1.8, 0.34);
        furnish(h, x, { seat: [-6.4, -4.6, 5.3], can: [-9, 3.4], help: 1.2, plan: -1.2 }); boards(h, x);
      }
    };
  },
  function bessieres(h) {
    h.day = (s, o, y) => 0.5 * Math.exp(-Math.min(Math.abs(o - h.wL), Math.abs(o - h.wR)) / 1.1) * near(y - F + 1.5, 5) + 0.1;
    for (const x of h.sides) h.spots.push([h.mid + 0.5, x.w - x.d * 0.7, F + 2.2, 0.5]);
    return () => {
      const { k, s0, s1, eL, eR, wL, wR, H } = h;
      k.strip(s0, s1, [wL + 0.5, H], [wR - 0.5, H], [0.44, 0.44, 0.42], FORM, 1, 2, 1.4);
      for (const x of h.sides) {
        const { d, w } = x;
        wall(h, x, F, H + 0.4, PALE, FORM); foot(h, x);
        k.strip(s0, s1, [w - d * 0.5, H], [w - d * 0.5, H + 0.42], PALE, PLAIN, 0.8, 3); k.strip(s0, s1, [w - d * 0.5, H + 0.4], [w, H + 0.4], [0.62, 0.92, 0.95], DAY, 0.62, 3); // light from a slot along the wall
        const c = h.mid + 0.5; lifts(h, x, c, [0.12, 0.32, 0.33], { glass: true, high: 2.7 });
        front(h, w - d * 0.12, c - 1.9, c + 1.9, F + 2.7, H, 0.95, [0.2, 0.36, 0.37], [0.3, 0.75, 0.75]); k.strip(c - 1.9, c + 1.9, [w - d * 0.03, F + 2.7], [w - d * 0.03, H], [0.2, 0.62, 0.62], DAY, 0.35, 2);
        plate(h, x, h.mid - 6.6, F + 1.75, 0.62); if (x.clear(h.mid + 8.4, 1.5)) plate(h, x, h.mid + 8.4, F + 1.75, 0.62);
        for (const s of [-8.4, -6.6, -4.8, 7.4, 9.2]) if (s > h.s0 - h.mid + 1 && x.clear(h.mid + s, 0.95)) seats(h, x, h.mid + s, 0.05);
        bin(h, x, h.mid - 2.6, 0.34); pillar(h, x, h.mid + 3.7, 0.22); map(h, x, h.mid + 5.3); boards(h, x);
      }
    };
  },
  function ours(h) {
    const a = h.s0, b = h.s1, top = F + 20; h.top = top;
    h.day = (s, o, y) => 0.3 + 1.1 * Math.exp((y - top) / 7);
    return () => {
      const { k, s0, s1, wL, wR, H } = h, C = [0.6, 0.595, 0.57], BLUE = [0.035, 0.07, 0.3];
      for (let s = s0 + 1.8 + 3.24 / 2; s < s1; s += 6.48) k.box(s - 0.07, s + 0.07, wL, wR, H, H + 0.22, [0.5, 0.52, 0.54], STEEL, 1, ''); // light steel over the platforms: the tubes hang on it
      for (const x of h.sides) k.box(s0, s1, x.e + x.d * 0.8, x.e + x.d * 0.9, H + 0.02, H + 0.14, [0.5, 0.52, 0.54], STEEL, 1, '');
      for (const x of h.sides) {
        const { d, w } = x; wall(h, x, F, H, [0.55, 0.555, 0.56], FORM); foot(h, x);
        k.strip(a, b, [w, H], [w, top], C, FORM, 1, 2.2, 2);
        const c = h.mid - 0.4, o = w - d * 0.1; // the blue tower of the lifts, windows up its height
        k.strip(c - 2.5, c + 2.5, [o, F], [o, top], BLUE, BOARDS, 1.2, 1.7, 2); for (const s of [c - 2.5, c + 2.5]) for (let y = F; y < top; y += 2) k.across(s, Math.min(o, w), Math.max(o, w), y, Math.min(top, y + 2), BLUE, PLAIN, 0.8);
        for (let y = F + 3.6; y < top - 2; y += 2.7) for (const f of [-0.95, 0.95]) { k.strip(c + f - 0.45, c + f + 0.45, [o - d * 0.02, y], [o - d * 0.02, y + 1.6], [0.75, 0.88, 0.95], LAMP, 0.3, 2); k.strip(c + f - 0.5, c + f + 0.5, [o - d * 0.03, y - 0.05], [o - d * 0.03, y], INOX, STEEL); }
        lifts(h, x, c, BLUE, { glass: true, off: 0.16, high: 2.7 });
        for (const s of [-7.4, 6]) plate(h, x, h.mid + s, F + 1.85, 0.42);
        furnish(h, x, { seat: [-8.4, -6.5, 5.2, 7.1], can: [-4.4], help: 3.2, plan: -10.4 }); boards(h, x, { at: [-9.4, 9.4] });
      }
      for (const y of [F + 7.6, F + 13]) for (const s of [-13, -6.5, 0, 6.5, 13]) { const u = h.mid + s; k.beam(u - 0.3, u + 0.3, wL, wR, y, y + 0.8, C, CONCRETE); k.strip(u - 0.3, u + 0.3, [wL, y + 0.8], [wR, y + 0.8], C, CONCRETE, 1, 4, 1.4); }
      for (let s = a + 0.8; s < b; s += 1.6) k.beam(s - 0.12, s + 0.12, wL, wR, top - 0.9, top - 0.05, [0.62, 0.62, 0.6], CONCRETE);
      k.strip(a, b, [wL, top], [wR, top], [0.5, 0.86, 0.86], ROOF, 0.9, 2.2, 2);
    };
  },
  function chuv(h) {
    const lean = 1.7, out = lean + 0.3; h.lo = h.wL - out; h.hi = h.wR + out;
    h.day = (s, o, y) => { const a = Math.min(o - h.wL + lean, h.wR + lean - o); return 1.0 * Math.exp(-Math.max(0, a) / 2.6) * (0.45 + 0.55 * near(y - F, 4.5)) + 0.12; };
    return () => {
      const { k, s0, s1, wL, wR, H } = h, MINT = [0.6, 0.72, 0.66], CON = [0.47, 0.455, 0.42], deep = 1.5;
      k.strip(s0, s1, [wL - lean + deep, H], [wR + lean - deep, H], [0.68, 0.68, 0.66], PLAIN, 1, 2, 1.5);
      for (const x of h.sides) {
        const { d, w } = x, at = (y) => w + d * lean * ((y - F) / (H - F)), rib = (y) => at(y) - d * (0.85 - 0.5 * ((y - F) / (H - F)));
        k.strip(s0, s1, [w, F], [at(H), H], MINT, PANEL, 1, 1.6, 0.9); k.strip(s0, s1, [w - d * 0.02, F], [at(F + 0.14) - d * 0.02, F + 0.14], GREY, STEEL, 0.8, 3);
        k.strip(s0, s1, [at(H), H + 0.02], [at(H) - d * deep, H + 0.02], [0.86, 0.94, 1], DAY, 1, 3); k.strip(s0, s1, [at(H) - d * deep, H], [at(H) - d * deep, H - 0.35], WHITE, PLAIN, 1, 3);
        const n = h.sheet[h.q.name], so = h.sheet['Sortie:orange'];
        for (let s = h.mid - 15.4, i = 0; s < s1 - 0.6; s += 3.3, i++) {
          if (s < s0 + 0.4) continue; h.places.solids.push({ s, o: w - d * 0.2, r: 0.7 });
          for (let j = 0; j < 5; j++) { const y = F + ((H - F) * j) / 5, z = F + ((H - F) * (j + 1)) / 5; for (const u of [s - 0.26, s + 0.26]) k.plate([[u, at(y), y], [u, rib(y), y], [u, rib(z), z], [u, at(z), z]], CON, CONCRETE, 0.85); k.plate([[s - 0.26, rib(y), y], [s + 0.26, rib(y), y], [s + 0.26, rib(z), z], [s - 0.26, rib(z), z]], CON, CONCRETE, 1, [[s, y], [s + 0.52, y], [s + 0.52, z], [s, z]]); }
          const y = F + 3.35; k.bar([s, rib(y), y], [s, x.e + d * 0.85, y - 0.25], 0.04, [0.72, 0.73, 0.73], PLAIN); // a white prop across to the tubes
          if (i % 3 === 1) { const a = F + 1.62, b = a + 0.42 / so.ratio * 1.6, w1 = 0.46, u = [0, 1].map((t) => (t ? b : a)); const P = (f, y1) => [s - f * d * w1 / 2, rib(y1) - d * 0.02, y1]; k.plate([P(-1, u[0]), P(1, u[0]), P(1, u[1]), P(-1, u[1])], [1, 1, 1], 6, 1.4, [[so.r[0], so.r[1]], [so.r[2], so.r[1]], [so.r[2], so.r[3]], [so.r[0], so.r[3]]]); }
          if (i % 3 === 2 && s + 3.3 < s1) { const m = s + 1.65, o = w - d * 0.3; k.sign(m, 1.5, o, F + 2.0, F + 2.0 + 1.5 / n.ratio, -d, n.r, 1.4); k.strip(m - 0.75, m + 0.75, [o + d * 0.02, F + 2], [o + d * 0.02, F + 2 + 1.5 / n.ratio], [0.5, 0.04, 0.24], PLAIN); k.bar([s + 0.2, o + d * 0.03, F + 2.2], [s + 3.1, o + d * 0.03, F + 2.2], 0.02, INOX); }
        }
        k.own = 0.36; for (const v of x.doors) k.plate([[v - 0.5, x.e + d * 1.1, F + 0.007], [v + 0.75, x.e + d * 1.1, F + 0.007], [v + 0.15, x.e + d * 2.5, F + 0.007], [v - 1.1, x.e + d * 2.5, F + 0.007]], h.q.floor, SLAB, 1.15, [[v, 0], [v + 1.2, 0], [v + 1.2, 1.4], [v, 1.4]]); k.own = null; // sun on the floor
        for (const s of [-10.3, -7, -0.6, 2.7, 6]) if (x.clear(h.mid + s, 0.95)) seats(h, x, h.mid + s, 0.95); pillar(h, x, h.mid - 3.9, 1.1); bin(h, x, h.mid + 4.3, 1.1); boards(h, x);
      }
    };
  },
];
