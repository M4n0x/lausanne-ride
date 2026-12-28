// The stops Port-Franc and EPSIC of tram 5 in numbers (w19). Node-safe. Owner: metro agent.
// Frame of a stop: a = metres west along the middle between the tracks, b = metres to the south of it, u = metres behind the kerb of a platform.
// Places: the platforms of OpenStreetMap and photographs of December 2026 (Wikimedia Commons) whose camera was solved from the rails, the kerbs and a house
// corner: along the track good to about 1 m at Port-Franc, 3 m at EPSIC (there the length is the map's). Heights over the rails from the same photographs.
import { Track } from './track.js';

export const KERB = 0.28;          // platform over the rails
export const GAP = 1.42;           // kerb from the middle of its track (a tram is 1.33 m wide on each side)
export const RAIL = 0.07;          // top of the rails over the ground (structures.js)
export const CLEAR = 1.63;         // nothing higher than a kerb stands nearer to the middle of a track: the tram and 0.3 m
export const STRIP = [0.35, 0.95]; // the tactile strip behind the kerb
export const FACE = 0.45;       // height of the kerb's face, down into the slab

/** k: 0 north (to Renens), 1 south (to Flon). flat: [from, to] where the platform is level with its kerb; ramp: m of slope at each end (0 = a step);
 *  deep: m from the kerb to its back; fall: m of slope down to the pavement behind it (0 = an edge). Things: [kind, a, u, ...] */
export const STOPS = [
  { name: 'Port-Franc', o: [-545, -899.138], d: [-0.93816, -0.34619], reach: [-24, 30], sides: [
    { quay: 'A', to: ['Renens VD,', 'gare'], flat: [-15.5, 28.3], ramp: [8, 0], deep: 3.6, fall: 2, things: [
      ['column', 24.2, 1.55], ['shelter', 15.8, 23.6, 1.3, 3.5, 1], ['lean', 12, 14.2, 2.7], ['screen', 8.8, 2.05], ['post', 0, 2.55, 3.6], ['bench', -8.2, -6.4, 2.45],
      ['stele', -9.1, 3.25], ['bin', -15, 3.45]],
      masts: [[9.5, 3.4, 'arm'], [-9.4, 2.85, 'arm']] },
    { quay: 'B', to: ['Lausanne,', 'Flon'], flat: [-15.5, 28.3], ramp: [8, 0], deep: 3.4, fall: 0.6,     /* (behind its eastern end a stair goes down) */ things: [
      ['column', -11.4, 1.4], ['shelter', -10.8, -3.0, 1.2, 3.4, -1], ['lean', -2.3, -0.2, 2.5], ['screen', 2.9, 2.0], ['cabinet', 10, 11.5, 2.4, 3.3, 'dark'], ['bench', 16.6, 19.3, 2.8],
      ['post', 19.9, 3.1, 4.2]],
      masts: [] }] },
  { name: 'EPSIC', o: [-1002, -1032.006], d: [-0.97791, -0.20901], reach: [-22, 24], sides: [
    { quay: 'A', to: ['Renens VD,', 'gare'], flat: [-18.2, 20.2], ramp: [3.5, 3.5], deep: 3.2, fall: 0, things: [
      ['column', 19, 1.35], ['shelter', 10.6, 18.4, 1.1, 2.95, 1], ['bench', 6.6, 8.6, 2.3], ['poster', -1, 2.75], ['bench', -8, -6, 2.3], ['rail', -18, 10.4, 3.05]],
      masts: [[-13, 2.75, 'lamp'], [4, 2.75, 'lamp', 'screen'], [21.4, 2.75, 'lamp']] },
    { quay: 'B', to: ['Lausanne,', 'Flon'], flat: [-18.2, 20.2], ramp: [3.5, 3.5], deep: 2.65, fall: 0, things: [
      ['column', -17, 1.2], ['shelter', -16.4, -8.6, 0.95, 2.5, -1], ['cabinet', -4.6, -3, 1.75, 2.45, 'red'], ['bench', 0, 2, 1.85], ['bench', 10, 12, 1.85], ['rail', -8.4, 20, 2.5]],
      masts: [[-19.6, 2.3, 'lamp'], [-6.5, 2.3, 'lamp', 'screen'], [8, 2.3, 'lamp'], [21.4, 2.3, 'lamp']] }] },
];
/** Painted warnings on the slab where one walks over the tracks: [stop, middle a of the crossing]. Two red-edged triangles with a tram on each track. */
export const CROSSINGS = [[1, -23.6], [1, 27]];
/** "Regardez à gauche! / à droite!" at the foot of the platforms of Port-Franc: [stop, a, b, tile, facing north 1 / south -1] */
export const WORDS = [[0, 31, -4.6, 'left', -1], [0, 31, 4.9, 'right', 1]];

const lerp = (a, b, t) => a + (b - a) * t, clamp = (v) => Math.max(0, Math.min(1, v));
/** Is this place within a stop (the masts of the open line do not stand there)? */
export const atStop = (x, z) => STOPS.some((S) => { const dx = x - S.o[0], dz = z - S.o[1], a = dx * S.d[0] + dz * S.d[1], b = dx * S.d[1] - dz * S.d[0]; return a > S.reach[0] - 1 && a < S.reach[1] + 1 && Math.abs(b) < 14; });

/** data: metro.json, ground(x, z) → the stops with their heights */
export function planStops(data, ground) {
  const line = data.lines.find((l) => l.id === 't5'); if (!line) return [];
  const tracks = line.tracks.map((t) => new Track(t));
  return STOPS.map((S, index) => {
    const { o, d } = S, n = [d[1], -d[0]], at = (a, b) => [o[0] + d[0] * a + n[0] * b, o[1] + d[1] * a + n[1] * b], off = (x, z) => [(x - o[0]) * d[0] + (z - o[1]) * d[1], (x - o[0]) * n[0] + (z - o[1]) * n[1]];
    const along = tracks.map((t) => { const P = []; for (let i = 0; i < t.n; i++) { const [a, b] = off(t.x[i], t.z[i]); if (Math.abs(a) < 90 && Math.abs(b) < 20) P.push([a, b]); } return P.sort((p, q) => p[0] - q[0]); });
    /** place across of the middle of track k */
    const track = (k, a) => { const P = along[k]; let i = 0; while (i < P.length - 2 && P[i + 1][0] < a) i++; return lerp(P[i][1], P[i + 1][1], (a - P[i][0]) / (P[i + 1][0] - P[i][0])); };
    const G = (a, b) => ground(...at(a, b));
    const sides = S.sides.map((q, k) => {
      const m = k ? 1 : -1, kerb = (a) => track(k, a) + m * GAP, [f0, f1] = q.flat, [r0, r1] = q.ramp, start = f0 - r0, end = f1 + (r1 || 0.5);
      // a platform is straight: the median line through the rails beside it (Theil-Sen; the pits of the building site do not move it)
      const P = []; for (let a = f0; a <= f1; a++) for (const e of [-0.7175, 0.7175]) P.push([a, G(a, track(k, a) + e)]);
      const mid = (L) => L.sort((p, r) => p - r)[L.length >> 1], rise = mid(P.flatMap(([a, y], i) => P.slice(i + 1).filter((r) => r[0] - a > 8).map(([b, z]) => (z - y) / (b - a)))), foot = mid(P.map(([a, y]) => y - rise * a));
      const level = (a) => foot + rise * a + RAIL + KERB;
      const low = (a, b) => { let h = G(a, b); const h0 = h; for (const [i, j] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) { const v = G(a + i, b + j); if (v > h && v - h0 < 0.4) h = v; } return h + 0.06; };
      const top = (a, u) => {
        if (a > f1 + 1e-6 && !r1) return level(a) - KERB / 2;                                              // the low step at the western end
        const f = Math.min(a < f0 ? clamp((a - start) / r0) : a > f1 ? clamp((end - a) / r1) : 1, u > q.deep + 1e-6 ? clamp((q.deep + q.fall - u) / q.fall) : 1);
        return f === 1 ? level(a) : lerp(low(a, kerb(a) + m * u), level(a), f);
      };
      return { ...q, k, m, kerb, level, top, start, end, b: (a, u) => kerb(a) + m * u };
    });
    return { ...S, index, n, at, off, track, ground: G, sides, heading: Math.atan2(d[0], -d[1]) };
  });
}

const cuts = (from, to, must) => { const L = [from, to, ...must.filter((v) => v > from + 1e-6 && v < to - 1e-6)].sort((p, q) => p - q), out = [L[0]]; for (let i = 1; i < L.length; i++) { const n = Math.ceil(L[i] - L[i - 1] - 1e-6); for (let j = 1; j <= n; j++) out.push(lerp(L[i - 1], L[i], j / n)); } return out; };
/** A platform as strips across it, 1 m wide at most: [{ a0, a1, u: [from the kerb to its back or the foot of the slope] }]. Drawn and ridden the same. */
export function strips(q) {
  const A = cuts(q.start, q.end, q.flat), u = [0, ...STRIP, q.deep, ...(q.fall ? [q.deep + q.fall] : [])];
  return A.slice(1).map((a1, i) => ({ a0: A[i], a1, u, flat: A[i] >= q.flat[0] - 1e-6 && a1 <= q.flat[1] + 1e-6 }));
}

/** What stands on a platform as boxes { a0, a1, u0, u1, y0, y1 (over the platform) } and posts { a, u, r, h } */
export function solids(q) {
  const box = [], post = [];
  for (const [kind, a, ...r] of q.things) {
    if (kind === 'column') box.push({ kind, a0: a - 0.12, a1: a + 0.12, u0: r[0], u1: r[0] + 1, y0: 0, y1: 4 });
    else if (kind === 'shelter') {
      const [a1, , u1, lead] = r, wall = lead > 0 ? [a, a + 1.1] : [a1 - 1.1, a1], end = lead > 0 ? [a1 - 0.35, a1 - 0.05] : [a + 0.05, a + 0.35];
      box.push({ kind: 'shelter-back', a0: a, a1, u0: u1 - 0.22, u1: u1 - 0.1, y0: 0, y1: 2.6 }, { kind: 'shelter-wall', a0: wall[0], a1: wall[1], u0: u1 - 0.75, u1: u1 - 0.1, y0: 0, y1: 2.6 },
        { kind: 'shelter-end', a0: end[0], a1: end[1], u0: u1 - 0.95, u1: u1 - 0.1, y0: 0, y1: 2.6 },
        { kind: 'seat', a0: (lead > 0 ? wall[1] : end[1]) + 0.5, a1: (lead > 0 ? end[0] : wall[0]) - 0.5, u0: u1 - 0.8, u1: u1 - 0.35, y0: 0, y1: 0.47 });
    } else if (kind === 'bench') box.push({ kind, a0: a, a1: r[0], u0: r[1], u1: r[1] + 0.55, y0: 0, y1: 0.47 });
    else if (kind === 'lean') box.push({ kind, a0: a, a1: r[0], u0: r[1], u1: r[1] + 0.3, y0: 0, y1: 0.95 });
    else if (kind === 'cabinet') box.push({ kind, a0: a, a1: r[0], u0: r[1], u1: r[2], y0: 0, y1: 1.75, look: r[3] });
    else if (kind === 'rail') box.push({ kind, a0: a, a1: r[0], u0: r[1] - 0.03, u1: r[1] + 0.03, y0: 0, y1: 1 });
    else if (kind === 'poster') box.push({ kind, a0: a - 0.65, a1: a + 0.65, u0: r[0] - 0.08, u1: r[0] + 0.08, y0: 0, y1: 2.5 });
    else if (kind === 'stele') box.push({ kind, a0: a - 0.04, a1: a + 0.04, u0: r[0], u1: r[0] + 0.6, y0: 0, y1: 2.6 });
    else if (kind === 'screen') post.push({ kind, a, u: r[0], r: 0.07, h: 3.1 });
    else if (kind === 'post') post.push({ kind, a, u: r[0], r: 0.07, h: r[1] });
    else if (kind === 'bin') post.push({ kind, a, u: r[0], r: 0.16, h: 1.25 });
  }
  for (const [a, u, look, more] of q.masts) post.push({ kind: 'mast', a, u, r: look === 'lamp' ? 0.13 : 0.09, h: look === 'lamp' ? 9.8 : 6.3, look, more });
  return { box, post };
}

/** Platforms to ride on and what stands on them, for the CollisionWorld */
export function addStopColliders(world, data, hf) {
  let n = 0;
  for (const S of planStops(data, (x, z) => hf.getHeight(x, z))) for (const q of S.sides) {
    for (const { a0, a1, u } of strips(q)) {
      const a = (a0 + a1) / 2, U = [u[0], ...u.slice(3)];
      world.addDeck(U.map((v) => { const [x, z] = S.at(a, q.b(a, v)); return { x, z, y: q.top(a, v) }; }), a1 - a0 + 0.04, { kind: 'deck', id: `metro:platform:${S.name}` });
      n++;
    }
    const { box, post } = solids(q);
    for (const c of box) {
      const y = q.level((c.a0 + c.a1) / 2), ring = [[c.a0, c.u0], [c.a1, c.u0], [c.a1, c.u1], [c.a0, c.u1]].map(([a, u]) => S.at(a, q.b(a, u)));
      if (c.kind === 'rail') world.addWall(...ring[0], ...ring[1], { yMin: Math.min(q.level(c.a0), q.level(c.a1)) - 0.5, yMax: Math.max(q.level(c.a0), q.level(c.a1)) + 1, kind: 'railing', id: 'metro:stop' });
      else world.addPolygon(ring, { yMin: y - 0.3, yMax: y + c.y1, kind: c.kind.startsWith('shelter') ? 'wall' : 'prop', id: `metro:stop:${c.kind}` });
    }
    for (const c of post) { const [x, z] = S.at(c.a, q.b(c.a, c.u)), y = q.top(c.a, c.u); world.addCircle(x, z, c.r + 0.03, { yMin: y - 0.3, yMax: y + c.h, kind: 'prop', id: `metro:stop:${c.kind}` }); }
  }
  return n;
}
