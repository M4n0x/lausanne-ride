// The tunnels of the m2 from inside. Pure geometry (Node-safe).
// Real: the dug pieces are boxes of concrete, the bored ones vaults (lengths: article "Ligne M2" of the French Wikipedia); running beams of brown steel on
// concrete, guide bars outside them, a light strip in the middle (photos of the stations and the open line). No photo of a tunnel's inside was found: lamps, cables
// and the way out along the wall are guessed.
import { LineKit, CONCRETE, BOARDS, LAMP, STEEL, PLAIN, SHARE } from './kit.js';

const BORED = [[1200, 1450], [905, 1140], [1540, 1800], [1960, 2222], [2380, 2660], [2790, 3225]]; // m on track 0: under the railway, Gare - Flon (1877), Saint-Laurent, Viret, Langallerie, Bugnon
const LAMPS = 12, TOP = 4.05, WALL = 1.95;
const bored = (s) => BORED.some(([a, b]) => s > a && s < b);
const DARK = [0.2, 0.195, 0.185], MID = [0.33, 0.32, 0.3], BEAM = [0.2, 0.115, 0.07], STRIP = [0.46, 0.45, 0.42];

/** the track itself, also through stations */
export function layTrack(k, s0, s1, lo, hi, tracks) {
  k.strip(s0, s1, [lo, -0.16], [hi, -0.16], DARK, CONCRETE, 1, 2, 1.6);
  for (const o of tracks(s0)) if (tracks(s1).length === tracks(s0).length || o === 0) {
    const t = (s) => { const T = tracks(s); return T.reduce((a, b) => (Math.abs(b - o) < Math.abs(a - o) ? b : a)); };
    for (let s = s0; s < s1 - 0.01; s += 4) {
      const e = Math.min(s1, s + 4), m = t((s + e) / 2);
      for (const d of [-1, 1]) { k.box(s, e, m + d * 1 - 0.15, m + d * 1 + 0.15, -0.16, 0, BEAM, STEEL); k.box(s, e, m + d * 1.3 - 0.05, m + d * 1.3 + 0.05, 0.02, 0.2, [0.3, 0.29, 0.28], STEEL); }
      k.box(s, e, m - 0.22, m + 0.22, -0.16, -0.05, STRIP, CONCRETE);
    }
  }
}

/** One piece of tunnel, s0..s1 on track 0 */
export function buildTunnel(L, s0, s1) {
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
  for (let s = s0; s < s1 - 0.01; s += 2) {
    const e = Math.min(s1, s + 2), m = (s + e) / 2, a = lo(m), b = hi(m), round = bored(m);
    const skin = round ? CONCRETE : BOARDS;
    k.strip(s, e, [a, -0.16], [a, 1.4], MID, skin); k.strip(s, e, [b, -0.16], [b, 1.4], MID, skin);
    if (round) { // an arch over the walls
      const c = (a + b) / 2, r = (b - a) / 2, up = 2.6, rise = Math.min(r, 2.9), n = 8;
      k.strip(s, e, [a, 1.4], [a, up], MID, skin); k.strip(s, e, [b, 1.4], [b, up], MID, skin);
      for (let i = 0; i < n; i++) { const p = (q) => [c - r * Math.cos((Math.PI * q) / n), up + rise * Math.sin((Math.PI * q) / n)]; k.strip(s, e, p(i), p(i + 1), MID, skin); }
    } else {
      k.strip(s, e, [a, 1.4], [a, TOP], MID, skin); k.strip(s, e, [b, 1.4], [b, TOP], MID, skin);
      k.strip(s, e, [a, TOP], [b, TOP], MID, skin, 0.9, 2, 1.7);
    }
    // the way out along both walls, with its rail; cables
    for (const [w, d] of [[a, 1], [b, -1]]) {
      k.strip(s, e, [w, 0.55], [w + d * 0.5, 0.55], STRIP, CONCRETE); k.strip(s, e, [w + d * 0.5, -0.16], [w + d * 0.5, 0.55], MID, CONCRETE);
      k.strip(s, e, [w + d * 0.05, 1.5], [w + d * 0.05, 1.55], [0.55, 0.55, 0.52], STEEL);
      for (const y of [2.1, 2.22, 2.34]) k.strip(s, e, [w + d * 0.06, y], [w + d * 0.06, y + 0.06], [0.05, 0.05, 0.055], PLAIN);
    }
  }
  layTrack(k, s0, s1, Math.min(lo(s0), lo(s1)), Math.max(hi(s0), hi(s1)), L.tracks);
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
