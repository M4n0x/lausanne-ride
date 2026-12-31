// The platforms of the m2, from inside (what photos show of each: stations-plan.js). Pure geometry (Node-safe).
import { LineKit, TILE, CONCRETE, PLAIN, LAMP, STEEL, WOOD, HOLES, DAY, BOARDS, SHARE } from './kit.js';
import { STATIONS, MAGENTA, DOORS, NOSE, FLOOR, EDGE } from './stations-plan.js';
import { layTrack, frame } from './tunnel.js';

const ALU = [0.5, 0.51, 0.52], GREY = [0.3, 0.31, 0.32], SCREEN = 2.25, HALF = 0.72; // m: height of the glass screen, half a door in it

/** → { solid, glass }: two kits. `sheet` = where the signs are (signs.js): sheet[name] = { r: [u0, v0, u1, v1], ratio } */
export function buildStation(L, room, sheet) {
  const q = STATIONS[room.i], { s0, s1, mid } = room, T = L.tracks(mid), ouchy = room.i === 0;
  const lo = ouchy ? 0 : Math.min(...T), hi = Math.max(...T);           // the outer tracks
  const eL = lo - EDGE, eR = hi + EDGE, wL = eL - q.left, wR = eR + q.right, H = FLOOR + q.h, base = ouchy ? T.filter((t) => t > 1).concat(0) : T;
  const tubes = [eL - 0.35, eR + 0.35], ty = FLOOR + SCREEN + 0.62;
  const light = ([s, o, y]) => {
    let g = 0;
    for (const t of tubes) { const d = (o - t) ** 2 + (y - ty) ** 2; g += 1 / (1 + 0.3 * d); }
    const ends = Math.min(1, 0.55 + Math.min(s - s0, s1 - s) * 0.08 + 0.15);
    return SHARE * (0.42 + 0.95 * Math.min(1.15, g) + q.day * 0.7 * Math.max(0, Math.min(1, (y - 0.5) / 4))) * Math.max(0.6, ends);
  };
  const k = new LineKit(L, light), glass = new LineKit(L, light);
  layTrack(k, s0, s1, eL, eR, () => base);
  frame(k, L, s0 + 0.02, wL, wR, H, q.end); frame(k, L, s1 - 0.02, wL, wR, H, q.end);
  // ceiling
  const over = q.extra === 'round' ? HOLES : q.extra === 'square' ? WOOD : CONCRETE;
  k.strip(s0, s1, [wL, H], [wR, H], q.ceil, over, 0.85, 2, 1.5);
  for (const [d, e, w, id] of [[-1, eL, wL, 1], [1, eR, wR, 0]]) platform(d, e, w, id);

  function platform(d, e, w, id) { // d: to the right (+1) or left of the tracks; e: its edge, w: its wall
    const mids = ouchy ? (d < 0 ? [mid] : []) : [room.mids[id]], doors = mids.flatMap((m) => DOORS.map((v) => m + NOSE - v));
    const set = ouchy ? 0 : id, scr = e + d * 0.12, S = (a, b, y0, y1, c, kind, f) => { if (b - a > 0.02) k.strip(a, b, [scr, y0], [scr, y1], c, kind, f, 3); };
    k.strip(s0, s1, [e, FLOOR], [w, FLOOR], q.floor, TILE, 1, 2, 1.2);
    k.strip(s0, s1, [e, -0.16], [e, FLOOR], GREY, CONCRETE, 0.8);
    k.strip(s0, s1, [e, FLOOR + 0.003], [e + d * 0.24, FLOOR + 0.003], [0.62, 0.62, 0.58], PLAIN);
    for (const m of doors) k.quad([[-0.7, 0.3], [0.7, 0.3], [0.7, 1.2], [-0.7, 1.2]].map(([a, b]) => L.point(m + a, e + d * b, FLOOR + 0.006)), [0.74, 0.73, 0.66], HOLES, [[0, 0], [1.4, 0], [1.4, 0.9], [0, 0.9]], 1, [[m, e, FLOOR], [m, e, FLOOR], [m, e + d, FLOOR], [m, e + d, FLOOR]]);
    // the wall: a dark foot, the skin of this station, what is special
    k.strip(s0, s1, [w - d * 0.01, FLOOR], [w - d * 0.01, FLOOR + 0.12], GREY, STEEL, 0.8);
    k.strip(s0, s1, [w, FLOOR], [w, H], q.wall, q.extra === 'round' || q.wall[0] > 0.7 ? PLAIN : BOARDS, 1, 2, 1.1);
    if (q.extra === 'windows' || q.extra === 'glass') for (let s = s0 + 1.2; s < s1 - 3; s += 3.4) {
      const y0 = q.extra === 'glass' ? 3.3 : FLOOR + 1.9, y1 = H - 0.35, c = q.extra === 'glass' ? [0.07, 0.17, 0.32] : [0.75, 0.86, 1];
      k.strip(s, s + 2.6, [w - d * 0.03, y0], [w - d * 0.03, y1], c, DAY, q.extra === 'glass' ? 0.55 : 0.6, 4);
      for (const y of [y0, y1]) k.strip(s - 0.06, s + 2.66, [w - d * 0.05, y - 0.05], [w - d * 0.05, y + 0.05], GREY, STEEL);
    }
    if (q.extra === 'beams') { k.strip(s0, s1, [w - d * 0.03, H - 1], [w - d * 0.03, H - 0.45], [0.75, 0.86, 1], DAY, 0.6, 4); }
    if (q.extra === 'ribs') for (let s = s0 + 1.5; s < s1; s += 4) { // slanted buttresses, light between them
      k.strip(s + 0.9, s + 3.1, [w - d * 0.03, FLOOR + 2.7], [w - d * 0.03, H - 0.2], [0.75, 0.86, 1], DAY, 0.55, 4);
      const P = (a, o, y) => L.point(s + a, w - d * o, y), c = [0.52, 0.51, 0.48], lp = (o, y) => [s, w - d * o, y];
      for (const a of [0, 0.5]) k.quad([P(a, 0, FLOOR), P(a, 0.35, FLOOR), P(a, 1.5, H), P(a, 0, H)], c, BOARDS, [[0, 0], [0.35, 0], [1.5, q.h], [0, q.h]], 0.75, [lp(0, FLOOR), lp(0.35, FLOOR), lp(1.5, H), lp(0, H)]);
      k.quad([P(0, 0.35, FLOOR), P(0.5, 0.35, FLOOR), P(0.5, 1.5, H), P(0, 1.5, H)], c, BOARDS, [[0, 0], [0.5, 0], [0.5, q.h], [0, q.h]], 1, [lp(0.35, FLOOR), lp(0.35, FLOOR), lp(1.5, H), lp(1.5, H)]);
    }
    if (q.extra === 'round' || q.extra === 'square') for (let s = mid - 9; s < mid + 10; s += 6) column(s, e + d * Math.min(q.right * 0.55, 2.7), q.extra === 'round');
    // stairs up at the end one walks to, in an opening of the end wall
    const at = s1 - 0.05, m = w - d * 1.1, x0 = Math.min(m - 0.85, m + 0.85), x1 = x0 + 1.7;
    k.across(at - 0.02, x0, x1, FLOOR, FLOOR + 2.4, [0.9, 0.86, 0.74], DAY, 0.075);
    for (let i = 0; i < 6; i++) k.across(at - 0.05 - (5 - i) * 0.002, x0, x1, FLOOR + i * 0.17, FLOOR + i * 0.17 + 0.13, q.floor, TILE, 0.8 - i * 0.05);
    k.sign(at - 0.9, 1.5, w - d * 0.06, FLOOR + 2.35, FLOOR + 2.62, d < 0 ? 1 : -1, sheet.Sortie.r, 1.5);
    // names on the wall, a bench under every second one
    const n = sheet[q.name], size = 0.42;
    for (let i = 0, s = mid - 8.4; s < mid + 9; s += 5.6, i++) {
      k.sign(s, size * n.ratio, w - d * (q.extra === 'ribs' ? 0.6 : 0.07), FLOOR + 1.62, FLOOR + 1.62 + size, d < 0 ? 1 : -1, n.r, 1.5);
      if (i % 2) bench(s, w - d * (q.extra === 'ribs' ? 0.85 : 0.35));
    }
    // the glass screen: posts, panes, doors that slide, the band over them
    const edges = [s0, ...doors.sort((a, b) => a - b).flatMap((v) => [v - HALF, v + HALF]), s1], top = FLOOR + SCREEN;
    for (let i = 0; i < edges.length; i += 2) { // fixed panes
      const a = edges[i], b = edges[i + 1], c = Math.max(1, Math.round((b - a) / 1.6));
      if (b - a < 0.05) continue;
      S(a, b, FLOOR, FLOOR + 0.16, ALU, STEEL); S(a, b, top - 0.08, top, ALU, STEEL);
      for (let j = 0; j <= c; j++) { const s = a + ((b - a) * j) / c; k.box(s - 0.035, s + 0.035, scr - 0.04, scr + 0.04, FLOOR, top, ALU, STEEL); }
      glass.strip(a, b, [scr, FLOOR + 0.16], [scr, top - 0.08], [0.55, 0.68, 0.7], PLAIN, 1, 4);
    }
    S(s0, s1, top, top + 0.46, [0.36, 0.37, 0.38], STEEL, 1.1);
    k.strip(s0, s1, [scr - d * 0.05, top], [scr - d * 0.05, top + 0.46], [0.36, 0.37, 0.38], STEEL, 0.8);
    k.strip(s0, s1, [scr - d * 0.05, top + 0.46], [scr, top + 0.46], ALU, STEEL, 0.8);
    doors.forEach((v, i) => {
      for (const f of [-1, 1]) {
        const a = L.point(v, scr, 0), b = L.point(v + f, scr, 0), out = [(b[0] - a[0]) * (HALF - 0.06), 0, (b[2] - a[2]) * (HALF - 0.06), set + 1], x0 = v + (f < 0 ? -HALF : 0), x1 = x0 + HALF, o = scr - d * 0.03;
        k.moves = glass.moves = out;
        for (const [p, r] of [[x0, x0 + 0.05], [x1 - 0.05, x1]]) k.strip(p, r, [o, FLOOR + 0.02], [o, top], ALU, STEEL);
        for (const [y0, y1] of [[FLOOR + 0.02, FLOOR + 0.16], [top - 0.1, top]]) k.strip(x0, x1, [o, y0], [o, y1], ALU, STEEL);
        k.strip(x0 + 0.05, x1 - 0.05, [o + d * 0.01, FLOOR + 1.28], [o + d * 0.01, FLOOR + 1.4], MAGENTA, PLAIN, 1.3);
        glass.strip(x0 + 0.05, x1 - 0.05, [o, FLOOR + 0.16], [o, top - 0.1], [0.55, 0.68, 0.7], PLAIN);
        k.moves = glass.moves = [0, 0, 0, 0];
      }
      // the line over the door, a slanted white strip
      const p = sheet.line; k.quad([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => L.point(v + a * (d < 0 ? 1 : -1) * 0.95, scr + d * (0.03 + 0.07 * b), top + 0.07 + b * 0.32)), [1, 1, 1], 6, [[p.r[0], p.r[1]], [p.r[2], p.r[1]], [p.r[2], p.r[3]], [p.r[0], p.r[3]]], 1.5, [[v, scr, top], [v, scr, top], [v, scr, top], [v, scr, top]]);
      if (i === 1 || i === 4) { const m = sheet[`>${id ? 'Ouchy' : 'Croisettes'}`], y = top + 0.75, o = e + d * 1.5; for (const f of [-1, 1]) { const P = (a, b) => L.point(v + 2.3, o + a * f, y + b); k.quad([P(-0.85, 0), P(0.85, 0), P(0.85, 0.3), P(-0.85, 0.3)], [1, 1, 1], 6, [[m.r[0], m.r[1]], [m.r[2], m.r[1]], [m.r[2], m.r[3]], [m.r[0], m.r[3]]], 2, [[v, o, y], [v, o, y], [v, o, y], [v, o, y]]); if (f < 0) break; } k.box(v + 2.27, v + 2.33, o - 0.02, o + 0.02, y + 0.3, H, GREY, STEEL); }
    });
    // the row of tubes over the edge
    const o = e + d * 0.35;
    for (let s = s0 + 0.4; s < s1 - 1.4; s += 1.5) k.box(s, s + 1.36, o - 0.05, o + 0.05, ty, ty + 0.07, [1.35, 1.32, 1.25], LAMP, 1, '');
    k.strip(s0, s1, [o - 0.09, ty + 0.1], [o + 0.09, ty + 0.1], ALU, STEEL, 0.9);
    for (let s = s0 + 2; s < s1; s += 6) k.box(s, s + 0.03, o - 0.015, o + 0.015, ty + 0.1, H, GREY, STEEL);
  }
  function column(s, o, round) {
    const r = round ? 0.27 : 0.3, n = round ? 10 : 4, c = round ? [0.09, 0.09, 0.1] : [0.36, 0.36, 0.35], g = round ? 0 : Math.PI / 4, R = round ? r : r * 1.41;
    for (let i = 0; i < n; i++) {
      const P = [i, i + 1].map((v) => { const a = g + (v / n) * 2 * Math.PI; return [Math.cos(a) * R, Math.sin(a) * R]; }), lean = round ? 0.5 : 0;
      const f = 0.7 + 0.3 * Math.abs(Math.sin(g + ((i + 0.5) / n) * 2 * Math.PI));
      k.quad([L.point(s + P[0][0], o + P[0][1], FLOOR), L.point(s + P[1][0], o + P[1][1], FLOOR), L.point(s + P[1][0] + lean, o + P[1][1], H), L.point(s + P[0][0] + lean, o + P[0][1], H)], c, round ? PLAIN : CONCRETE, [[0, 0], [0.4, 0], [0.4, q.h], [0, q.h]], f, [[s, o, FLOOR], [s, o, FLOOR], [s, o, H], [s, o, H]]);
    }
    if (!round) for (const f of [-1, 1]) k.strip(s - 0.05, s + 0.05, [o + f * 0.31, FLOOR + 0.3], [o + f * 0.31, H - 0.2], [1.2, 1.15, 1.02], LAMP, 1, 4);
  }
  function bench(s, o) {
    for (let i = 0; i < 5; i++) k.box(s - 1.1, s + 1.1, o - 0.22 + i * 0.09, o - 0.15 + i * 0.09, FLOOR + 0.43, FLOOR + 0.47, [0.5, 0.2, 0.07], WOOD, 1, '');
    for (const a of [-0.8, 0.8]) k.box(s + a - 0.03, s + a + 0.03, o - 0.2, o + 0.2, FLOOR, FLOOR + 0.43, [0.4, 0.4, 0.41], STEEL);
  }
  return { solid: k, glass };
}
