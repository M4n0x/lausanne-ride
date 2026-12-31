// A station of the m2 from inside: the light in it, the walls at its ends with the stairs, the platforms (platform.js) and the hall round them (halls.js). Pure geometry (Node-safe).
import { LineKit, CONCRETE, PLAIN, LAMP, STEEL, DAY, SLAB, SHARE } from './kit.js';
import { STATIONS, DOORS, NOSE, FLOOR, EDGE } from './stations-plan.js';
import { sideOf } from './line.js';
import { layTrack } from './tunnel.js';
import { RUN, RISE, FIRST } from './passengers.js';
import { platform, TUBE, GREY, INOX } from './platform.js';
import { HALLS } from './halls.js';

const GAP = 1.95, OVER = 4.05;                      // the tunnel at the ends: m from its track to its wall, its height (tunnel.js)
const STEPS = 17, HEAD = 2.45;                       // the stairs

/** → { solid, glass, places }: two kits, and for those who walk there: { seats, solids, lifts, stairs } in the frame of the line (passengers.js). `sheet` = where the signs are (signs.js): sheet[name] = { r: [u0, v0, u1, v1], ratio } */
export function buildStation(L, room, sheet) {
  const q = STATIONS[room.i], { s0, s1, mid } = room, T = L.tracks(mid), ouchy = room.i === 0;
  const eL = (ouchy ? 0 : Math.min(...T)) - EDGE, eR = Math.max(...T) + EDGE, wL = eL - q.left, wR = eR + q.right, H = FLOOR + q.h;
  const h = { L, q, room, sheet, s0, s1, mid, T, eL, eR, wL, wR, H, lo: wL, hi: wR, top: H, places: { seats: [], solids: [], lifts: [], stairs: [] }, spots: [], day: () => 0, under: () => H };
  h.sides = [[-1, eL, wL, 1], [1, eR, wR, 0]].map(([d, e, w, k]) => {
    const waits = [0, 1].filter((c) => sideOf(room.i, c) === d).map((c) => L.wait(room.i, c));
    return { d, e, w, k: ouchy ? 0 : k, deep: Math.abs(w - e), set: ouchy ? (d < 0 ? 1 : 0) : k + 1, doors: DOORS.map((v) => (ouchy ? mid : room.mids[k]) + NOSE - v).filter((v) => v > s0 + 0.8 && v < s1 - 0.8).sort((a, b) => a - b), clear: (s, half) => waits.every((v) => Math.abs(v - s) > half + 1.35) && s - half > s0 && s + half < s1 };
  });
  const build = HALLS[room.i](h), tubes = [eL - TUBE.from, eR + TUBE.from];
  // the light: two rows of tubes, single lamps, daylight; plates that turn away from a lamp get less, corners are darker
  const light = ([s, o, y], n) => {
    let v = q.amb + h.day(s, o, y);
    for (const t of tubes) { const a = t - o, b = TUBE.y - y, r = a * a + b * b + 0.03; v += (q.tube * (0.3 + 0.7 * Math.abs(n[1] * a + n[2] * b) / Math.sqrt(r))) / (1 + 0.32 * r); }
    for (const [S, O, Y, p] of h.spots) { const c = S - s, a = O - o, b = Y - y; if (c * c > 9) continue; const r = c * c + a * a + b * b + 0.05; v += (p * (0.35 + 0.65 * Math.abs(n[0] * c + n[1] * a + n[2] * b) / Math.sqrt(r))) / (1 + 0.8 * r); }
    if (y > FLOOR - 0.01) v *= 0.78 + 0.22 * Math.min(1, Math.min(Math.abs(o - wL), Math.abs(o - wR)) + (y - FLOOR));
    else v *= 0.75;
    if (s < s0 || s > s1) v = q.amb + 0.75;
    return SHARE * q.bright * v;
  };
  const k = (h.k = new LineKit(L, light)), glass = (h.glass = new LineKit(L, light));
  layTrack(k, s0, s1, eL, eR, () => (ouchy ? T.filter((t) => t > 1).concat(0) : T));
  build();
  for (const x of h.sides) platform(h, x);
  for (const far of [-1, 1]) end(far);
  return { solid: k, glass, places: h.places };

  /** the wall at one end: round the tunnel, and round the stairs of the platforms */
  function end(far) {
    const s = far < 0 ? s0 + 0.02 : s1 - 0.02, inner = L.tracks(s), blind = ouchy && far < 0, a = Math.min(...inner) - GAP, b = Math.max(...inner) + GAP, wallAt = (o0, o1, y0, y1) => { for (let y = y0; y < y1 - 0.01; y += 2) k.across(s, o0, o1, y, Math.min(y1, y + 2), q.end, CONCRETE); };
    if (blind) wallAt(a, b, -0.16, h.top); else wallAt(a, b, OVER, h.top);
    for (const { d, e, w } of h.sides) {
      const tun = d < 0 ? a : b, outer = d < 0 ? h.lo : h.hi, closed = L.toOpen(far < 0 ? s0 : s1) < 2, wide = Math.min(2.1, Math.abs(w - e) - 0.7), x1 = w - d * 0.06, x0 = x1 - d * wide, put = (o0, o1, y0, y1) => wallAt(Math.min(o0, o1), Math.max(o0, o1), y0, y1);
      put(e, tun, -0.16, OVER); // the platform's own end, beside the track
      if (closed) { put(tun, outer, -0.16, h.top); continue; } // (a mouth is there: no room for stairs)
      put(tun, x0, -0.16, h.top); put(x0, x1, FLOOR + HEAD, h.top); put(x1, outer, -0.16, h.top); put(x0, x1, -0.16, FLOOR);
      stairs(s, far, Math.min(x0, x1), Math.max(x0, x1)); h.places.stairs.push({ d, far, s, o: (x0 + x1) / 2 });
      const r = sheet[q.name === 'CHUV' ? 'Sortie:orange' : 'Sortie'].r, m = (x0 + x1) / 2; k.signAcross(s - far * 0.03, m, 1, FLOOR + HEAD + 0.08, FLOOR + HEAD + 0.33, far, r, 1.6);
    }
  }
  function stairs(s, far, x0, x1) {
    const at = (m) => s + far * m, F = FLOOR, len = STEPS * RUN, up = STEPS * RISE, strip = (m0, m1, a, b, ...r) => (far > 0 ? k.strip(at(m0), at(m1), a, b, ...r) : k.strip(at(m1), at(m0), [a[2] ?? a[0], a[3] ?? a[1], a[0], a[1]], [b[2] ?? b[0], b[3] ?? b[1], b[0], b[1]], ...r));
    const skin = q.name === 'CHUV' ? [0.3, 0.42, 0.04] : q.end, day = q.up === 'day', head = F + HEAD;
    strip(0, FIRST, [x0, F], [x1, F], q.floor, SLAB);
    for (let i = 0; i < STEPS; i++) {
      const m = FIRST + i * RUN, y = F + i * RISE; k.across(at(m), x0, x1, y, y + RISE, q.floor, PLAIN, 0.8); strip(m, m + RUN, [x0, y + RISE], [x1, y + RISE], q.floor, SLAB, 1.25);
      k.across(at(m) - far * 0.004, x0, x1, y + RISE - 0.03, y + RISE, [0.6, 0.6, 0.56], PLAIN);
    }
    for (const x of [x0, x1]) {
      strip(0, FIRST, [x, F], [x, head], skin, PLAIN); strip(FIRST, FIRST + len, [x, F, x, F + up], [x, head, x, head + up], skin, PLAIN, 1, 1.3); strip(FIRST + len, 2 + len, [x, F + up], [x, head + up], skin, PLAIN);
      const i = x + (x === x0 ? 0.07 : -0.07); k.bar([at(0.1), i, F + 0.95], [at(FIRST), i, F + 0.95], 0.022, INOX); k.bar([at(FIRST), i, F + 0.95], [at(FIRST + len), i, F + up + 0.95], 0.022, INOX);
    }
    strip(0, FIRST, [x0, head], [x1, head], skin, PLAIN); strip(FIRST, FIRST + len, [x0, head, x0, head + up], [x1, head, x1, head + up], skin, PLAIN, 0.9, 1.3); strip(FIRST + len, 2 + len, [x0, head + up], [x1, head + up], skin, PLAIN); strip(FIRST + len, 2 + len, [x0, F + up], [x1, F + up], q.floor, SLAB);
    const m = (x0 + x1) / 2; for (let i = 0; i < 3; i++) strip(0.8 + i * 1.7, 1.9 + i * 1.7, [m - 0.06, head + (0.5 + i * 1.7) * (RISE / RUN) - 0.03, m - 0.06, head + (1.6 + i * 1.7) * (RISE / RUN) - 0.03], [m + 0.06, head + (0.5 + i * 1.7) * (RISE / RUN) - 0.03, m + 0.06, head + (1.6 + i * 1.7) * (RISE / RUN) - 0.03], [1.4, 1.35, 1.22], LAMP);
    k.across(at(2 + len), x0, x1, F + up, head + up, day ? [0.66, 0.82, 1] : [0.85, 0.82, 0.75], DAY, day ? 0.95 : 0.3);
    k.across(at(0.02), x0, x0 + 0.05, F, head, GREY, STEEL); k.across(at(0.02), x1 - 0.05, x1, F, head, GREY, STEEL);
  }
}
