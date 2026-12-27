// New fronts for well-known houses that keep their surveyed roof, volume and collider (w19). Owner: hero-palud. Used by academie.js, savoy.js, palace.js …
// Only the drawn walls of the survey go: a hidden part (ARCHITECTURE 5.6) that is a strip along the wall catches the wall's triangles, its doors, awnings, balconies and
// signs, and no roof. The new wall stands in the same plane, so the collider stays true. Frames as in geom.js; a run is [[u, c], [u, c]], its left end first, seen from outside.
import { subFrame, box, revolve, rgb } from './geom.js';
import { wall, band, railing } from './kit.js';

export const edge = (F, [a, b]) => subFrame(F, a[0], a[1], b[0] - a[0], b[1] - a[1]);
export const runLength = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const IRON = rgb('#26282a');

/** Rings (world, flat) of the strips that hide the walls of `runs`: from `inner` m behind the wall to `outer` before it. */
export function strips(F, runs, inner = 0.75, outer = 0.4) {
  const past = inner === DETAIL ? PAST : -0.02;
  return runs.map((r) => { const Q = edge(F, r), L = runLength(r); return [[-past, -inner], [L + past, -inner], [L + past, outer], [-past, outer]].flatMap(([u, c]) => { const p = Q(u, 0, c); return [p[0], p[2]]; }); });
}
/** Depth of a strip that takes the doors, awnings and balconies of the survey (hide.js `details`): they are asked for 0.5 m behind themselves. Such a strip runs PAST m
 * over the ends of its wall: a balcony or door whose middle lies there still hangs over the new front, and where two walls meet at an angle no wedge stays open
 * between their strips (report 141: the door of Rue Caroline 11 stood alone on the pavement). */
export const DETAIL = 0.9, PAST = 0.7;
/** Ring (world, flat) of a rectangle [u0, u1, c0, c1]. */
export const rectRing = (F, [u0, u1, c0, c1]) => [[u0, c0], [u1, c0], [u1, c1], [u0, c1]].flatMap(([u, c]) => { const p = F(u, 0, c); return [p[0], p[2]]; });

/** Openings of the rows of a front: { at: [u, …] } or { n, m } (n of them, the first and the last m from the ends), the rest as in kit.js `wall`. */
export const openings = (rows, L) => rows.flatMap(({ at, n, m = 1.9, skip = [], ...o }) => (at ?? Array.from({ length: n }, (_, i) => (n < 2 ? L / 2 : m + ((L - 2 * m) * i) / (n - 1)))).filter((_, i) => !skip.includes(i)).map((u) => ({ ...o, u })));

/**
 * One front. s: { y0, y1, style (kit.js wall), rows, bands: [[y0, y1, d, colour]], base: [y, d, colour], outline }.
 * Openings take besides: mull (stone posts), transom (stone bar at this share of the height), balcony { d, col, w }, blind (awning colour), rail (low iron rail in the opening).
 */
export function front(ctx, F, run, s) {
  const { B, near } = ctx, Q = edge(F, run), L = runLength(run), O = openings(s.rows ?? [], L), S = s.style;
  wall(ctx, Q, 0, L, s.y0, s.y1, S, O, s.outline ?? null);
  if (s.base) band(ctx, Q, 0, L, s.y0, s.base[0], s.base[1], s.base[2]);
  for (const [a, b, d, col] of s.bands ?? []) band(ctx, Q, 0, L, a, b, d, col ?? S.trim);
  for (const o of O) {
    if (near) { // stone posts and crossbars of the old windows
      B.F = Q; B.use('stone'); B.pat = 0; const t = o.post ?? 0.07, d = (o.depth ?? 0.22) - 0.02, c = S.c ?? 0;
      for (let i = 1; i <= (o.mull ?? 0); i++) { const u = o.u - o.w / 2 + (o.w * i) / (o.mull + 1); box(B, Q, u - t, u + t, o.y0, o.y1 - (o.arch ? 0.05 : 0), c - d, c - 0.03, S.trim, 'flr'); }
      if (o.transom) { const y = o.y0 + (o.y1 - o.y0) * o.transom; box(B, Q, o.u - o.w / 2, o.u + o.w / 2, y - t, y + t, c - d, c - 0.03, S.trim, 'ftd'); }
      if (o.rail) { railing(ctx, Q, [[o.u - o.w / 2, c + 0.06], [o.u + o.w / 2, c + 0.06]], o.y0 + (o.railUp ?? 0), o.rail, IRON, 0.14); }
    }
    if (o.balcony) balcony(ctx, Q, o.u - (o.balcony.w ?? o.w + 1) / 2, o.u + (o.balcony.w ?? o.w + 1) / 2, o.y0 - 0.04, o.balcony.d ?? 0.9, o.balcony.col ?? S.trim, o.balcony.stone);
    if (o.blind) blind(ctx, Q, o.u, o.w, o.y1, o.blind);
  }
  return Q;
}

/** Slab on two consoles with an iron rail (or a stone parapet, `stone` = its colour). */
export function balcony(ctx, Q, u0, u1, y, d, col, stone = null, step = 0.16) {
  const { B, near } = ctx; B.F = Q; B.use('stone'); B.pat = 0; box(B, Q, u0, u1, y - 0.18, y, 0, d, col, 'flrtd');
  if (near) for (const u of [u0 + 0.22, u1 - 0.22]) { box(B, Q, u - 0.09, u + 0.09, y - 0.45, y - 0.18, 0, d * 0.75, col, 'flrd'); box(B, Q, u - 0.09, u + 0.09, y - 0.75, y - 0.45, 0, d * 0.35, col, 'flrd'); }
  if (stone) { box(B, Q, u0, u1, y, y + 0.95, d - 0.14, d, stone, 'fbt'); for (const [a, b] of [[u0, u0 + 0.14], [u1 - 0.14, u1]]) box(B, Q, a, b, y, y + 0.95, 0, d, stone, 'lrt'); } else railing(ctx, Q, [[u0 + 0.04, 0], [u0 + 0.04, d - 0.05], [u1 - 0.04, d - 0.05], [u1 - 0.04, 0]], y, 0.95, IRON, step);
}

/** Cloth awning half let down over an opening. */
export function blind({ B, near }, Q, u, w, y, col) {
  const m = B.use('paint'), h = w / 2 + 0.05, a = y + 0.06, b = y - 0.5, d = 0.62; B.F = Q; B.pat = 0;
  B.oquad(Q(u - h, a, 0.05), Q(u + h, a, 0.05), Q(u + h, b, d), Q(u - h, b, d), col, Q.dir(0, 1, 0.8)); B.oquad(Q(u - h, b, d), Q(u + h, b, d), Q(u + h, b - 0.2, d), Q(u - h, b - 0.2, d), col, Q.dir(0, 0, 1));
  if (near) for (const s of [-h, h]) B.otri(Q(u + s, a, 0.05), Q(u + s, b, d), Q(u + s, b, 0.05), col, Q.dir(Math.sign(s), 0, 0));
  B.use(m);
}

/** Roof over a square: profile [[half width, y], …] from the eaves up, sloped sides; `material` 'paint' (slate, lead) or 'roof' (tiles). */
export function squareRoof({ B }, F, u, c, profile, col, material = 'paint', ratio = 1) {
  const m = B.use(material); B.F = F; B.pat = 0; const at = (h, y) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => F(u + a * h, y, c + b * h * ratio));
  for (let i = 0; i + 1 < profile.length; i++) {
    const p = at(...profile[i]), q = at(...profile[i + 1]);
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, d = [[0, -1], [1, 0], [0, 1], [-1, 0]][k], dy = profile[i + 1][1] - profile[i][1], dh = profile[i][0] - profile[i + 1][0]; B.oquad(p[k], p[j], q[j], q[k], col, F.dir(d[0] * Math.max(dy, 1e-3), dh || 1e-3, d[1] * Math.max(dy, 1e-3))); }
  }
  B.use(m);
}
/** Round turret or finial: profile [[r, y], …] at (u, c). */
export const spin = ({ B, near, plain = 0 }, F, u, c, profile, col, seg = 10, material = 'paint') => { const m = B.use(material), [x, , z] = F(u, 0, c); B.F = F; B.pat = plain; revolve(B, x, z, profile, near ? seg : Math.max(4, seg >> 1), col, { cap: false }); B.use(m); };
