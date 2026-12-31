// Subways for people on foot (w19): floor, walls, mouths, lamps from their middle lines. Pure JS, Node-safe. Owner: subways.
//
//   subways.json (pipeline/subways/build.py) = { subways: [{ id, name, ways: [OSM ids], h: clear height, look,
//     lines: [{ p: [x, z, ...], w: from wall to wall, y: [s, floor, ...], n: [steps of each piece of y], ends: [open at the start, at the end],
//       escalator: [m right of the middle, width] beside the steps, drawn only; lift: 1 = doors of a lift in its closed end;
//       lane: m right of the middle where one goes, past what stands in the middle; to: the platform its open end leads up to }],
//     lifts: shafts that stand in it [x, z, floor, x, z of a unit vector along the first line, m across, m along, side of the doors: 1 left, -1 right of that],
//     mouths: [{ k: flight | well | portal | wall | side, x, z, y, ux, uz: out of the subway, w, fit: [half width, height] of the opening there,
//       apron: m of floor in front of it, own: nothing else stands in the way on it, top: level over it, frame: [m left, right] of its concrete frame }],
//     holes: ground cut away (terrain/ground-shader.js) }] }. Walls and houses that stand there are cut open: openings.js, cut.js.
// A line is a Flight of the stairs (stairs/pits.js): the same way to say where a point lies and how high the floor is.
import { Flight } from '../stairs/pits.js';

export const SUBWAYS_FILE = 'subways/subways.json';
const STEP = 0.25, LAMP_GAP = 4.5, WIDE = 6;      // m; from WIDE on the lamps hang in rows
const Q = {};

export function parseSubways(json) {
  return (json?.subways ?? []).map((d) => {
    const s = { ...d, mouths: d.mouths ?? [], holes: d.holes ?? [], lifts: d.lifts ?? [] };
    s.lines = d.lines.map((l, i) => new Flight({ id: `${d.id}/${i}`, m: 0, h: 0, n: [], ...l }));
    s.lines.forEach((l, i) => { l.escalator = d.lines[i].escalator; l.lift = d.lines[i].lift; l.lane = d.lines[i].lane ?? 0; l.to = d.lines[i].to; });
    for (const l of s.lines) if (!l.n.length) l.n = Array(l.y.length / 2 - 1).fill(0);
    const B = s.lines.map((l) => l.box); s.box = [0, 1, 2, 3].map((k) => Math[k < 2 ? 'min' : 'max'](...B.map((b) => b[k])));
    const Y = s.lines.flatMap((l) => l.y.filter((_, i) => i % 2)); s.yMin = Math.min(...Y); s.yMax = Math.max(...Y) + s.h;
    return s;
  });
}

/** Does (x, z) at floor level y lie in another line of the subway (`shrink` m inside its walls), or in the line itself where its inner side folds
 *  in a bend? (One that begins at the wall of another opens it, though it may miss it by a few centimetres.) */
function covered(s, own, x, z, y, shrink) {
  return s.lines.some((l) => {
    l.locate(x, z, Q);
    return Q.over < (l === own ? 1e-6 : 0.05) && Q.d < l.half - (l === own ? 0.03 : shrink) && Math.abs(l.height(Q.s) - y) < 1.2;
  });
}

/** The four corners of a lift's shaft, round it, `g` m wider; the first two are its front with the doors. */
export function shaftOf([x, z, , tx, tz, w, d, side], g = 0) {
  const at = (o, a) => [x + tz * side * o + tx * a, z - tx * side * o + tz * a], u = w / 2 + g, v = d / 2 + g;
  return [at(u, -v), at(u, v), at(-u, v), at(-u, -v)];
}

/** Pieces of wall: [{ a: [x, z, floor], b: …, nx, nz (into the room), line: which line it belongs to, lift: a shaft in it (2: its front) }], sides, closed ends and shafts, open where two lines meet. */
export function wallsOf(s) {
  const out = [];
  for (const [line, l] of s.lines.entries()) {
    const knots = new Set([0, l.L]);
    for (const p of l.P) knots.add(p.s);
    for (let k = 0; k < l.y.length; k += 2) knots.add(Math.min(l.L, l.y[k]));
    const K = [...knots].sort((a, b) => a - b).filter((v, i, A) => !i || v - A[i - 1] > 0.005);
    const at = (v, sd) => { const p = l.at(v, sd * l.half, {}); return [p.x, p.z, l.height(v)]; };
    for (const sd of [-1, 1]) for (let i = 0; i + 1 < K.length; i++) {
      const n = Math.max(1, Math.ceil((K[i + 1] - K[i]) / STEP)), v = (k) => K[i] + ((K[i + 1] - K[i]) * k) / n;
      for (let k = 0, from = -1; k <= n; k++) {
        const m = k < n && l.at((v(k) + v(k + 1)) / 2, sd * l.half, {}), solid = k < n && !covered(s, l, m.x, m.z, l.height((v(k) + v(k + 1)) / 2), 0.02);
        if (solid && from < 0) from = k;
        if (from >= 0 && (!solid || v(k) - v(from) > 3.9)) {
          const a = at(v(from), sd), b = at(v(k), sd), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (len > 0.01) out.push({ a, b, nx: (sd * (b[1] - a[1])) / len, nz: (-sd * (b[0] - a[0])) / len, line });
          from = solid ? k : -1;
        }
      }
    }
    for (const e of [0, 1]) {
      if (l.ends?.[e]) continue;
      const v = e ? l.L : 0, q = l.at(v, 0, {}), y = l.height(v), n = l.w > WIDE ? Math.round(l.w / STEP) : 1, side = (k) => l.at(v, l.half * ((2 * k) / n - 1), {});
      const back = l.lift ? 0.4 * (e ? 1 : -1) : 0, end = (k) => { const p = side(k); return [p.x + q.tx * back, p.z + q.tz * back, y]; };        // (the cabin of a lift: its back holds, its doors are drawn)
      for (let k = 0, from = -1; k <= n; k++) {      // (another line may run on through a part of a wide one)
        const m = k < n && side(k + 0.5), solid = k < n && !s.lines.some((o) => o !== l && covered({ lines: [o] }, null, m.x, m.z, y, 0.02));
        if (solid && from < 0) from = k;
        if (from >= 0 && !solid) { out.push({ a: end(from), b: end(k), nx: q.tx * (e ? -1 : 1), nz: q.tz * (e ? -1 : 1), line }); from = -1; }
      }
    }
  }
  for (const f of s.lifts) {
    const C = shaftOf(f);
    C.forEach((a, k) => { const b = C[(k + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2 - f[0], mz = (a[1] + b[1]) / 2 - f[1], g = Math.hypot(mx, mz); out.push({ a: [...a, f[2]], b: [...b, f[2]], nx: mx / g, nz: mz / g, lift: k ? 1 : 2, len }); });
  }
  return out;
}

/** Lamps along the ceiling, evenly between the ends, in a wide passage in rows: [{ x, z, y, tx, tz }] */
export function lampsOf(s) {
  const out = [];
  for (const l of s.lines) {
    const n = Math.max(1, Math.round(l.L / LAMP_GAP)), rows = l.w > WIDE ? Math.round(l.w / 3.5) : 1;
    for (let k = 0; k < n * rows; k++) {
      const v = (((k % n) + 0.5) * l.L) / n, p = l.at(v, (l.w * (Math.floor(k / n) + 0.5)) / rows - l.half, {}), y = l.height(v) + s.h;
      if (out.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 2.2) || s.lifts.some((f) => Math.abs((p.x - f[0]) * f[3] + (p.z - f[1]) * f[4]) < f[6] / 2 + 0.7 && Math.abs((p.x - f[0]) * f[4] - (p.z - f[1]) * f[3]) < f[5] / 2 + 0.2)) continue;
      out.push({ x: p.x, z: p.z, y, tx: p.tx, tz: p.tz });
    }
  }
  return out;
}

/** The floor in front of a mouth: [{ x, z, y }, …] outwards, down or up to the ground there */
export function apronOf(m, hf) {
  const d = m.apron ?? (m.k === 'portal' ? 2.9 : 0);
  if (!d) return null;
  const x = m.x + m.ux * d, z = m.z + m.uz * d, g = hf?.getHeight(x + m.ux * 0.2, z + m.uz * 0.2);
  return [{ x: m.x, z: m.z, y: m.y }, { x, z, y: Math.abs(g - m.y) < 0.6 ? g : m.y }];
}

/** The wall over an opening in the side of a pit, and beside a mouth narrower than what it opens into: { at(t, o), … } is in the mouth's frame:
 *  t m to the right seen from inside, o m out. */
export const mouthAt = (m) => (t, o) => [m.x - m.uz * t + m.ux * o, m.z + m.ux * t + m.uz * o];
