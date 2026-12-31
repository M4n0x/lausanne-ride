// Platform 1 along the building (w29), and what the wheels stand on on all of them (w30). Its slab is the rail layer's; between that and the walls lies asphalt too, and in the ways out the floor rises to it. Node-safe: fronts.js and
// the halls draw it, colliders.js lets one ride on it. Station axes: u to the east, v to the south, y above sea level.
import { platformAt } from './layout.js';
import { WALLS } from './station-plan.js';
import { EXITS, HALL, HALL_C, HALL_W, mouths } from './hall-plan.js';

const { wing, hall } = WALLS, UNDER = 0.04, LIP = 0.004;       // the asphalt goes so far under the edge of the slab, so little below its top
/** v of the building's face at platform 1. */
export const wallAt = (u) => (u > hall.w && u < hall.e ? hall.s : wing.s);

/** The slab in few pieces: [u, v of its middle, v of its edge at the building, top], within a centimetre of the samples of gare.json. */
export function slabLine(D) {
  const P = D.platforms.find((p) => p.name === '1').pts.map(([u, v, w, y]) => [u, v, v - w / 2, y]), out = [P[0]];
  for (let i = 0; i + 1 < P.length;) {
    let j = i + 1; const fits = (k) => { for (let q = i + 1; q < k; q++) { const t = (P[q][0] - P[i][0]) / (P[k][0] - P[i][0]); if ([1, 2, 3].some((n) => Math.abs(P[i][n] + t * (P[k][n] - P[i][n]) - P[q][n]) > 0.01)) return false; } return true; };
    while (j + 1 < P.length && fits(j + 1)) j++;
    out.push(P[j]); i = j;
  }
  return out;
}

/** What one stands on on the slab of a platform, in pieces of one width: [[u, v, y] at both ends, width]. Its edges lie at most `slack` inside those of the slab, never beyond them, its height
 *  within a centimetre; over a stair it is open (D.platforms[].open). Two pieces overlap a little, but never into an opening. */
export function floors(D, name, slack = 0.08) {
  const { pts, open = [] } = D.platforms.find((p) => p.name === name), slab = platformAt(D, name), first = pts[0][0], last = pts[pts.length - 1][0], out = [];
  const holes = open.map(([u0, v0, u1, v1, half]) => ({ a: Math.min(u0, u1), b: Math.max(u0, u1), v: (u) => v0 + ((v1 - v0) * (u - u0)) / (u1 - u0), half }));
  const cuts = [...new Set([...pts.map((p) => p[0]), ...holes.flatMap((h) => [h.a, h.b])])].filter((u) => u >= first && u <= last).sort((a, b) => a - b);
  /** the lanes [v, v] from north to south at u, within the piece round m */
  const lanes = (u, m) => { const [v, w] = slab(u); let L = [[v - w / 2, v + w / 2]]; for (const h of holes) if (m > h.a && m < h.b) L = L.flatMap(([p, q]) => [[p, Math.min(q, h.v(u) - h.half)], [Math.max(p, h.v(u) + h.half), q]]); return L; };
  const holeAt = (k) => { const m = (cuts[k] + cuts[k + 1]) / 2; return holes.find((h) => m > h.a && m < h.b); };     // (over the k-th interval)
  const longer = (p, q) => { const f = 0.12 / Math.hypot(q[0] - p[0], q[1] - p[1]); return p.map((v, k) => v + (v - q[k]) * f); };
  for (let i = 0; i + 1 < cuts.length;) {
    const m = (cuts[i] + cuts[i + 1]) / 2, here = holeAt(i); let best = null;
    for (let j = i + 1; j < cuts.length && holeAt(j - 1) === here; j++) {
      const U = cuts.slice(i, j + 1), Y = U.map((u) => slab(u)[2]), S = U.map((u) => lanes(u, m)), t = (k) => (U[k] - U[0]) / (U[U.length - 1] - U[0]); let ok = U.every((_, k) => Math.abs(Y[0] + (Y[Y.length - 1] - Y[0]) * t(k) - Y[k]) < 0.01);
      const P = S[0].map((_, n) => { // the widest strip of one width between its two edges: straight along the middle, so narrow that it stays inside everywhere
        const mid = (k) => (S[k][n][0] + S[k][n][1]) / 2, line = (k) => mid(0) + (mid(U.length - 1) - mid(0)) * t(k), half = Math.min(...U.map((_, k) => Math.min(line(k) - S[k][n][0], S[k][n][1] - line(k)))); if (U.some((_, k) => Math.max(line(k) - half - S[k][n][0], S[k][n][1] - line(k) - half) > 2 * slack)) ok = false; return [[U[0], line(0), Y[0]], [U[U.length - 1], line(U.length - 1), Y[Y.length - 1]], 2 * half]; });
      if (!ok && best) break; best = { j, P };
    }
    const on = i > 0 && (here || !holeAt(i - 1)), off = best.j < cuts.length - 1 && (here || !holeAt(best.j));
    for (const [a, b, w] of best.P) if (w > 0.25) out.push([on ? longer(a, b) : a, off ? longer(b, a) : b, w]);
    i = best.j;
  }
  return out;
}

/** The ways out onto it: { u0, u1, from: v where the floor begins to rise, wall, to: v where it reaches the slab, top }, west to east. */
export function slopes(D) {
  const p1 = platformAt(D, '1'), is = (list, u) => list.some(([a]) => a === u);
  return mouths(D).south.map(([u0, u1]) => { const [v, w, top] = p1((u0 + u1) / 2), wall = wallAt(u0); return { u0, u1, wall, from: is(EXITS.south, u0) ? HALL.low.s : is(HALL_C.out, u0) ? HALL_C.s : is(HALL_W.out, u0) ? HALL_W.s : wall, to: v - w / 2 + UNDER, top: top - LIP }; }).sort((a, b) => a.u0 - b.u0);
}
/** Height of the floor in a way out; y0: where it begins. */
export const slopeAt = (s, v, y0) => y0 + (s.top - y0) * Math.min(1, Math.max(0, (v - s.from) / (s.to - s.from)));

/** The asphalt between the face of the building and the slab, without the ways out and without the stair that comes up along the wall: [u0, u1, v at the wall, v of the slab at u0, at u1, height at u0, at u1]. */
export function apron(D) {
  const p1 = platformAt(D, '1'), outs = [...slopes(D), ...(D.platforms.find((p) => p.name === '1').open ?? []).map(([a, , b]) => ({ u0: Math.min(a, b), u1: Math.max(a, b) }))], cuts = [wing.w, hall.w, hall.e, wing.e, ...outs.flatMap((s) => [s.u0, s.u1]), ...slabLine(D).map((p) => p[0])].filter((u) => u >= wing.w && u <= wing.e).sort((a, b) => a - b), at = (u) => { const [v, w, y] = p1(u); return [v - w / 2 + UNDER, y - LIP]; };
  return cuts.slice(1).flatMap((b, k) => {
    const a = cuts[k], m = (a + b) / 2, wall = wallAt(m); if (b - a < 0.01 || outs.some((s) => m > s.u0 && m < s.u1)) return [];
    const [[e0, y0], [e1, y1]] = [at(a), at(b)]; return Math.max(e0, e1) > wall + UNDER ? [[a, b, wall, Math.max(e0, wall), Math.max(e1, wall), y0, y1]] : [];
  });
}
