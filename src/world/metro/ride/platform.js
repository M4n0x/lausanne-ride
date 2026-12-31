// What stands on every platform of the m2: the same in all stations, as the city's architects wanted it ("architecture de ligne"). Pure geometry (Node-safe).
// Seen in free photos (Commons, engineers' pages; compared only, none is in the game): a screen of light aluminium frames 9 cm wide round every pane and leaf, 2.2 m high, a
// rail at 1 m in the fixed panes; the name of the station in white on magenta on both leaves of every door, a small blue sign under it; over it a tall band of light grey
// metal with a slanted white plan of the line at every door; a row of long tubes on poles; slabs of dark stone in courses, a pale one before every door; seats of
// orange-brown slats on steel tube; round steel bins, a white pillar for help, a plan of the net in a blue frame, a dark board with the direction. Left out: logos, adverts.
import { CONCRETE, PLAIN, LAMP, STEEL, SIGN, SLAB, PANEL } from './kit.js';
import { MAGENTA, FLOOR } from './stations-plan.js';

export const ALU = [0.52, 0.53, 0.54], GREY = [0.3, 0.31, 0.32], DARK = [0.05, 0.052, 0.058], INOX = [0.46, 0.47, 0.48];
export const SCREEN = 2.22, BAND = 0.72;                       // m: height of the screen, of the band over it
export const TUBE = { from: 0.85, y: FLOOR + SCREEN + 0.62 };  // the row of tubes: m from the edge, over the rails
const HALF = 0.72, FRAME = 0.09, WOOD = [0.52, 0.2, 0.06], PANE = [0.55, 0.68, 0.7];

/** side: { d: to the right (+1) or left of the tracks, e: its edge, w: its wall, deep, k: direction of its trains, set: which doors (uDoors), doors, clear(s, half): away from where the rider waits } */
export function platform(h, side) {
  const { k, glass, q, s0, s1, sheet } = h, { d, e, w, doors, set } = side, scr = e + d * 0.12, top = FLOOR + SCREEN, F = FLOOR;
  k.strip(s0, s1, [e, F], [w, F], q.floor, SLAB, 1, 2, 0.8);
  k.strip(s0, s1, [e, -0.16], [e, F], GREY, CONCRETE, 0.8);
  k.strip(s0, s1, [e, F + 0.004], [e + d * 0.22, F + 0.004], [0.5, 0.5, 0.48], PLAIN);

  // the screen
  const P = (kit, a, b, y0, y1, c, kind = STEEL, f = 1, o = scr) => { if (b - a > 0.02) kit.strip(a, b, [o, y0], [o, y1], c, kind, f, 4); };
  const pane = (a, b) => {
    for (const s of [a, b - FRAME]) k.box(s, s + FRAME, scr - 0.03, scr + 0.03, F, top, ALU, STEEL);
    P(k, a + FRAME, b - FRAME, F, F + 0.14, ALU, STEEL, 1.05, scr + d * 0.02); P(k, a + FRAME, b - FRAME, top - FRAME, top, ALU, STEEL, 1.05, scr + d * 0.02);
    P(glass, a + FRAME, b - FRAME, F + 0.14, top - FRAME, PANE, PLAIN);
    k.bar([a + FRAME, scr + d * 0.05, F + 1], [b - FRAME, scr + d * 0.05, F + 1], 0.018, INOX);
  };
  const edges = [s0, ...doors.flatMap((v) => [v - HALF, v + HALF]), s1];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i], b = edges[i + 1], n = Math.max(1, Math.round((b - a) / 1.55)); if (b - a < 0.25) continue;
    for (let j = 0; j < n; j++) pane(a + ((b - a) * j) / n, a + ((b - a) * (j + 1)) / n);
  }
  const name = sheet[`door:${q.name}`], pic = sheet.door, L = h.L;
  for (const v of doors) {
    for (const f of [-1, 1]) { // a leaf; it slides aside behind the pane
      const a = L.point(v, scr, 0), b = L.point(v + f, scr, 0), x0 = v + (f < 0 ? -HALF : 0), x1 = x0 + HALF, o = scr - d * 0.045, m = (x0 + x1) / 2, wide = HALF - 2 * FRAME + 0.04;
      k.moves = glass.moves = set ? [(b[0] - a[0]) * (HALF - 0.06), 0, (b[2] - a[2]) * (HALF - 0.06), set] : [0, 0, 0, 0];
      for (const p of [x0 + 0.004, x1 - FRAME]) P(k, p, p + FRAME - 0.004, F + 0.02, top - 0.02, ALU, STEEL, 0.95, o);
      for (const [y0, y1] of [[F + 0.02, F + 0.16], [top - 0.11, top - 0.02]]) P(k, x0 + FRAME, x1 - FRAME, y0, y1, ALU, STEEL, 0.95, o);
      P(glass, x0 + FRAME, x1 - FRAME, F + 0.16, top - 0.11, PANE, PLAIN, 1, o);
      k.sign(m, wide, o + d * 0.012, F + 1.16, F + 1.16 + wide / name.ratio, d, name.r, 1.5); P(k, m - wide / 2, m + wide / 2, F + 1.16, F + 1.16 + wide / name.ratio, MAGENTA, PLAIN, 0.9, o - d * 0.012);
      k.sign(m, 0.13, o + d * 0.012, F + 0.88, F + 1.04, d, pic.r, 1.4);
      k.moves = glass.moves = [0, 0, 0, 0];
    }
    k.strip(v - 0.86, v + 0.86, [e + d * 0.42, F + 0.006], [e + d * 0.78, F + 0.006], [0.56, 0.55, 0.52], SLAB); // the pale slab
  }
  // the band over it, with the plans of the line
  k.strip(s0, s1, [scr + d * 0.02, top], [scr - d * 0.02, top + BAND], [0.4, 0.4, 0.39], PANEL, 1.05, 2);
  k.strip(s0, s1, [scr - d * 0.06, top], [scr - d * 0.06, top + BAND], [0.33, 0.33, 0.33], PANEL, 0.8, 4);
  k.strip(s0, s1, [scr - d * 0.06, top], [scr + d * 0.03, top], ALU, STEEL, 0.8, 4); k.strip(s0, s1, [scr - d * 0.06, top + BAND], [scr, top + BAND], ALU, STEEL, 0.8, 4);
  const pl = sheet[`plan:${q.name}:${side.k}`], pw = 1.9, ph = pw / pl.ratio;
  for (const v of doors) {
    const at = (a, y) => [v + (a * d * pw) / 2, scr + d * (0.05 + 0.13 * y), top + 0.05 + ph * y];
    k.plate([at(-1, 0), at(1, 0), at(1, 1), at(-1, 1)], [1, 1, 1], SIGN, 1.4, [[pl.r[0], pl.r[1]], [pl.r[2], pl.r[1]], [pl.r[2], pl.r[3]], [pl.r[0], pl.r[3]]]);
    for (const a of [-1, 1]) k.plate([at(a, 0), at(a, 1), [at(a, 1)[0], scr, at(a, 1)[2]], [at(a, 0)[0], scr, at(a, 0)[2]]], ALU, PLAIN, 0.7);
    const [t] = [at(-1, 1)]; k.strip(v - pw / 2, v + pw / 2, [t[1], t[2]], [scr, t[2]], ALU, PLAIN);
  }
  // the row of tubes
  const o = e + d * TUBE.from, y = TUBE.y, up = h.under(o);
  for (let s = s0 + 0.3; s < s1 - 1.5; s += 1.62) k.box(s, s + 1.4, o - 0.045, o + 0.045, y, y + 0.05, [1.45, 1.38, 1.22], LAMP, 1, 't');
  k.strip(s0, s1, [o - 0.11, y + 0.06], [o + 0.11, y + 0.06], ALU, STEEL, 1, 4); for (const a of [-0.11, 0.11]) k.strip(s0, s1, [o + a, y + 0.02], [o + a, y + 0.14], INOX, STEEL, 0.9, 4);
  for (let s = s0 + 1.8; s < s1; s += 3.24) k.bar([s, o, y + 0.1], [s, o, up], 0.022, INOX);
}

/** a board across the platform at s, hung from the ceiling: read by who walks up the hill (`up`) and who walks down (`down`) */
export function hang(h, s, o, w, y0, up, down, back = DARK) {
  const { k } = h, y1 = y0 + w / up.ratio, f = back === DARK ? 2 : 1.5;
  k.box(s - 0.045, s + 0.045, o - w / 2 - 0.015, o + w / 2 + 0.015, y0 - 0.015, y1 + 0.015, back, PLAIN, 1, '');
  k.signAcross(s - 0.05, o, w, y0, y1, 1, up.r, f); k.signAcross(s + 0.05, o, w, y0, y1, -1, down.r, f);
  for (const a of [-0.36, 0.36]) k.bar([s, o + a * w, y1], [s, o + a * w, h.under(o)], 0.014, INOX);
}
/** seats of slats, `n` in a row, their back `off` m from the wall */
export function seats(h, { d, w }, s, off = 0.06, n = 3) {
  const { k } = h, F = FLOOR, at = (a) => w - d * (off + a);
  for (let i = 0; i < n; i++) {
    const a = s + (i - n / 2) * 0.56 + 0.02, b = a + 0.52; h.places.seats.push({ d, s: a + 0.26, o: at(0.36) });
    for (let j = 0; j < 6; j++) { const u = 0.17 + j * 0.075, y = F + 0.43 + Math.max(0, j - 3) * 0.012, f = 0.86 + 0.28 * ((i * 7 + j * 5) % 4) / 3; k.strip(a, b, [at(u), y], [at(u + 0.062), y], WOOD, PLAIN, f, 1); if (j === 5) k.strip(a, b, [at(u + 0.062), y - 0.03], [at(u + 0.062), y], WOOD, PLAIN, f * 0.8, 1); }
    for (let j = 0; j < 6; j++) { const u = 0.14 - j * 0.02, y = F + 0.48 + j * 0.072, f = 0.86 + 0.28 * ((i * 5 + j * 3) % 4) / 3; k.strip(a, b, [at(u), y], [at(u - 0.016), y + 0.06], WOOD, PLAIN, f, 1); }
    for (const x of [a + 0.03, b - 0.03]) { k.bar([x, at(0.16), F + 0.42], [x, at(0.04), F + 0.9], 0.014, INOX); k.bar([x, at(0.14), F + 0.41], [x, at(0.6), F + 0.41], 0.014, INOX); }
  }
  k.bar([s - n * 0.28, at(0.34), F + 0.36], [s + n * 0.28, at(0.34), F + 0.36], 0.035, INOX);
  for (const x of [-0.36, 0.36]) { k.bar([s + x * n * 0.5, at(0.34), F + 0.36], [s + x * n * 0.5, at(0.34), F], 0.03, INOX); k.bar([s + x * n * 0.5, at(0.16), F + 0.015], [s + x * n * 0.5, at(0.56), F + 0.015], 0.025, INOX); }
}
export function bin(h, { d, w }, s, off = 0.3) { const { k } = h, o = w - d * off; h.places.solids.push({ s, o, r: 0.2 }); k.post(s, o, 0.19, FLOOR, FLOOR + 0.92, INOX, STEEL, 12); k.disc(s, o, FLOOR + 0.9, 0.18, DARK); }
/** the white pillar one calls for help at */
export function pillar(h, { d, w }, s, off = 0.24) { const { k, sheet } = h, o = w - d * off, r = sheet.help.r; h.places.solids.push({ s, o, r: 0.3 }); k.box(s - 0.26, s + 0.26, o - 0.14, o + 0.14, FLOOR, FLOOR + 1.72, [0.68, 0.68, 0.66], PLAIN); k.sign(s, 0.48, o - d * 0.146, FLOOR + 0.8, FLOOR + 1.67, -d, r, 1.2); }
/** the plan of the net in its blue frame */
export function map(h, { d, w }, s, off = 0.05) { const { k, sheet } = h, o = w - d * off, r = sheet.map.r; k.box(s - 0.66, s + 0.66, o - 0.035, o + 0.035, FLOOR + 0.92, FLOOR + 1.88, [0.03, 0.09, 0.42], PLAIN, 1, ''); k.sign(s, 1.22, o - d * 0.04, FLOOR + 0.96, FLOOR + 1.84, -d, r, 1.25); }
/** the name of the station on the wall */
export function plate(h, { d, w }, s, y, size, off = 0.05, tile = h.sheet[h.q.name]) { const { k } = h, o = w - d * off, wide = size * tile.ratio; k.box(s - wide / 2, s + wide / 2, o - 0.018, o + 0.018, y, y + size, MAGENTA, PLAIN, 0.8, ''); k.sign(s, wide, o - d * 0.022, y, y + size, -d, tile.r, 1.5); }
/** two lifts side by side in the wall; `c`: colour round their doors, `see`: doors of glass */
export function lifts(h, { d, w }, s, c, { off = 0.05, high = 2.75, glass = false } = {}) {
  const { k, sheet } = h, o = w - d * off, F = FLOOR, r = sheet.lift.r; h.places.lifts.push({ d, s: s - 0.95, o: w });
  k.box(s - 1.9, s + 1.9, Math.min(o, w), Math.max(o, w), F, F + high, c, PLAIN, 1.1);
  for (const x of [-0.95, 0.95]) {
    k.strip(s + x - 0.62, s + x + 0.62, [o - d * 0.015, F], [o - d * 0.015, F + 2.17], GREY, STEEL);
    for (const f of [-1, 1]) { const a = s + x + (f < 0 ? -0.55 : 0.01); k.strip(a, a + 0.54, [o - d * 0.025, F + 0.01], [o - d * 0.025, F + 2.1], glass ? [0.1, 0.24, 0.27] : INOX, STEEL, 1.1); if (glass) for (const e of [a, a + 0.48]) k.strip(e, e + 0.06, [o - d * 0.03, F], [o - d * 0.03, F + 2.1], INOX, STEEL); }
    k.strip(s + x - 0.16, s + x + 0.16, [o - d * 0.03, F + 2.22], [o - d * 0.03, F + 2.34], DARK, PLAIN); k.strip(s + x - 0.05, s + x + 0.05, [o - d * 0.035, F + 2.25], [o - d * 0.035, F + 2.31], [1.2, 0.35, 0.1], LAMP, 0.9);
  }
  k.strip(s - 0.07, s + 0.07, [o - d * 0.02, F + 0.95], [o - d * 0.02, F + 1.2], INOX, STEEL); k.sign(s, 0.3, o - d * 0.02, F + 2.3, F + 2.6, -d, r, 1.3);
}
