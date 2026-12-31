// The tunnels of the m2 from inside. Pure geometry (Node-safe).
// Real: the dug pieces are boxes of concrete, the bored ones vaults (lengths: article "Ligne M2" of the French Wikipedia); running beams of brown steel on
// concrete, guide bars outside them, a light strip in the middle (photos of the stations and the open line). No photo of a tunnel's inside was found: lamps, cables
// and the way out along the wall are guessed.
import { LineKit, CONCRETE, BOARDS, LAMP, STEEL, PLAIN, SHARE } from './kit.js';

const BORED = [[1200, 1450], [905, 1140], [1540, 1800], [1960, 2222], [2380, 2660], [2790, 3225]]; // m on track 0: under the railway, Gare - Flon (1877), Saint-Laurent, Viret, Langallerie, Bugnon
const LAMPS = 12, TOP = 4.05, WALL = 1.95;
const LIP = 3;                    // m of box before a station and at a mouth: their walls fit round a box
/** The tunnel from a to b in pieces of one shape → [{ s0, s1, round }] */
export function sectionsOf(a, b) {
  const cut = [a, ...BORED.flat().filter((s) => s > a + LIP && s < b - LIP), b];
  if (cut.length > 1 && isBored(a + LIP)) cut.splice(1, 0, a + LIP);
  if (isBored(b - LIP)) cut.splice(-1, 0, b - LIP);
  return cut.slice(1).map((s1, i) => ({ s0: cut[i], s1, round: s1 - cut[i] > LIP + 0.01 && isBored((cut[i] + s1) / 2) }));
}
const isBored = (s) => BORED.some(([a, b]) => s > a && s < b);
const UP = 2.6, ARCH = 8;         // m where the arch begins; its plates
const DARK = [0.2, 0.195, 0.185], MID = [0.33, 0.32, 0.3], BEAM = [0.2, 0.115, 0.07], STRIP = [0.46, 0.45, 0.42];

/** the track itself, also through stations. `rails`(s): m to the right of track 0 of every track there, in the same order everywhere */
export function layTrack(k, s0, s1, lo, hi, rails) {
  k.strip(s0, s1, [lo, -0.16], [hi, -0.16], DARK, CONCRETE, 1, 2, 1.6);
  for (let s = s0; s < s1 - 0.01; s += 4) {
    const e = Math.min(s1, s + 4), A = rails(s), B = rails(e);
    A.forEach((m, i) => {
      const n = B[i] ?? m;
      if (i && Math.abs(m - A[0]) + Math.abs(n - B[0]) < 0.015) return; // the two are one
      const beam = (d, w, y0, y1, c, kind) => { // from m to n: tracks part and meet
        const l = (y) => [m + d - w, y, n + d - w, y], r = (y) => [m + d + w, y, n + d + w, y];
        k.strip(s, e, l(y0), l(y1), c, kind, 0.9, 4); k.strip(s, e, r(y0), r(y1), c, kind, 0.9, 4); k.strip(s, e, l(y1), r(y1), c, kind, 1, 4);
        k.across(s, m + d - w, m + d + w, y0, y1, c, kind, 0.8); k.across(e, n + d - w, n + d + w, y0, y1, c, kind, 0.8);
      };
      for (const d of [-1, 1]) { beam(d, 0.15, -0.16, 0, BEAM, STEEL); beam(d * 1.3, 0.05, 0.02, 0.2, [0.3, 0.29, 0.28], STEEL); }
      beam(0, 0.22, -0.16, -0.05, STRIP, CONCRETE);
    });
  }
}

/** One piece, s0..s1 on track 0, of the tunnel `whole` */
export function buildTunnel(L, s0, s1, whole = [s0, s1]) {
  const lo = (s) => Math.min(...L.tracks(s)) - WALL, hi = (s) => Math.max(...L.tracks(s)) + WALL;
  const first = Math.floor(s0 / LAMPS) - 1, last = Math.ceil(s1 / LAMPS) + 1;
  const k = new LineKit(L, ([s, o, y]) => {
    let g = 0;
    for (let i = Math.max(first, Math.floor(s / LAMPS) - 1); i <= Math.min(last, Math.floor(s / LAMPS) + 2); i++) {
      const at = i * LAMPS, d = (s - at) ** 2 + (o - (i % 2 ? lo(at) + 0.15 : hi(at) - 0.15)) ** 2 + (y - 3) ** 2;
      g += 1 / (1 + 0.4 * d);
    }
    return SHARE * (0.1 + 1.15 * Math.min(1, g));
  });
  const arch = (a, b) => { const c = (a + b) / 2, r = (b - a) / 2, rise = Math.min(r, 2.9); return (q) => [c - r * Math.cos((Math.PI * q) / ARCH), UP + rise * Math.sin((Math.PI * q) / ARCH)]; };
  for (const q of sectionsOf(...whole)) for (let s = Math.max(s0, q.s0), end = Math.min(s1, q.s1); s < end - 0.01; s += 2) {
    const e = Math.min(end, s + 2), a = lo(s), b = hi(s), a1 = lo(e), b1 = hi(e), skin = q.round ? CONCRETE : BOARDS;
    const wall = (w, w1, d, y, D, Y, c, kind) => k.strip(s, e, [w + d, y, w1 + d, y], [w + D, Y, w1 + D, Y], c, kind);
    for (const [w, w1, d] of [[a, a1, 1], [b, b1, -1]]) {
      wall(w, w1, 0, -0.16, 0, 1.4, MID, skin); wall(w, w1, 0, 1.4, 0, q.round ? UP : TOP, MID, skin);
      // the way out along both walls, with its rail; cables
      wall(w, w1, 0, 0.55, d * 0.5, 0.55, STRIP, CONCRETE); wall(w, w1, d * 0.5, -0.16, d * 0.5, 0.55, MID, CONCRETE);
      wall(w, w1, d * 0.05, 1.5, d * 0.05, 1.55, [0.55, 0.55, 0.52], STEEL);
      for (const y of [2.1, 2.22, 2.34]) wall(w, w1, d * 0.06, y, d * 0.06, y + 0.06, [0.05, 0.05, 0.055], PLAIN);
    }
    if (q.round) { const p = arch(a, b), p1 = arch(a1, b1); for (let i = 0; i < ARCH; i++) k.strip(s, e, [...p(i), ...p1(i)], [...p(i + 1), ...p1(i + 1)], MID, skin); }
    else k.strip(s, e, [a, TOP, a1, TOP], [b, TOP, b1, TOP], MID, skin, 0.9, 2, 1.7);
  }
  for (const { s1: s } of sectionsOf(...whole)) { // the wall between a vault and a box: what one has more than the other
    if (s < s0 || s >= s1 || s >= whole[1]) continue;
    const p = arch(lo(s), hi(s));
    for (let i = 0; i < ARCH; i++) {
      const [o, y] = p(i), [q, z] = p(i + 1), P = [[s, o, y], [s, q, z], [s, q, TOP], [s, o, TOP]];
      k.quad(P.map((v) => L.point(...v)), MID, CONCRETE, P.map((v) => [v[1], v[2]]), 1, P);
    }
  }
  layTrack(k, s0, s1, Math.min(lo(s0), lo(s1)), Math.max(hi(s0), hi(s1)), L.rails);
  for (let i = first; i <= last; i++) {
    const at = i * LAMPS; if (at < s0 || at >= s1) continue;
    const w = i % 2 ? lo(at) + 0.07 : hi(at) - 0.07, d = i % 2 ? 0.06 : -0.06;
    k.box(at - 0.6, at + 0.6, Math.min(w, w + d), Math.max(w, w + d), 2.92, 3.06, [1.1, 1.05, 0.92], LAMP, 1, '');
  }
  return k;
}

/** the wall round a tunnel's mouth where it meets a wider room: from (lo, hi, TOP) out to (a, b, h) */
export function frame(k, L, s, a, b, h, c, y0 = -0.16) {
  const lo = Math.min(...L.tracks(s)) - WALL, hi = Math.max(...L.tracks(s)) + WALL;
  k.across(s, a, lo, y0, h, c, CONCRETE); k.across(s, hi, b, y0, h, c, CONCRETE); k.across(s, lo, hi, TOP, h, c, CONCRETE);
}
