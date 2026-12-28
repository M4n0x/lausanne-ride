// The stops Port-Franc and EPSIC of tram 5 (w19): platforms, shelters, columns, screens, benches, masts of the contact wire with their lamps, and what is
// painted on the slab there. Numbers and sources: stops-plan.js. Node-safe. Owner: metro agent.
// Everything is one mesh per stop near by (NEAR_AT) and a plainer one beyond, in one material more than the metro's (createStaticMaterial with stops-atlas.js).
import { MeshBuilder } from './structures.js';
import { strips, solids, STRIP, FACE, CROSSINGS, WORDS, KERB } from './stops-plan.js';
import { uvOf } from './stops-atlas.js';

export const NEAR_AT = 110, FAR_AT = 900;   // m: full model within, plain one as far as this
const C = {
  top: [0.33, 0.325, 0.31], kerb: [0.5, 0.495, 0.475], face: [0.36, 0.35, 0.33], dark: [0.028, 0.03, 0.034], roof: [0.045, 0.047, 0.052], wall: [0.27, 0.275, 0.28],
  wood: [0.42, 0.25, 0.11], white: [0.85, 0.86, 0.85], red: [0.42, 0.02, 0.05], steel: [0.4, 0.41, 0.42], lamp: [0.6, 0.6, 0.56],
};
const RM = { stone: [0.9, 0, 0, 0], paint: [0.45, 0.25, 0, 0], wood: [0.7, 0, 0, 0], sign: [0.4, 0, 0, 0.12], screen: [0.25, 0, 0, 0.9], flat: [0.85, 0, 0, 0] };

/** One stop → a MeshBuilder. near: every thing on it; else platforms, shelters, columns, masts */
export function meshStop(S, near) {
  const B = new MeshBuilder();
  for (const q of S.sides) {
    const P = (a, u, y) => { const [x, z] = S.at(a, q.b(a, u)); return [x, y, z]; };
    /** quad seen from the side its corners run counter-clockwise on; the two hands of the platforms are mirrored */
    const quad = (a, b, c, d, col, rm, uv = null) => (q.m < 0 ? B.quad(a, b, c, d, col, rm, uv) : B.quad(b, a, d, c, col, rm, uv && [uv[1], uv[0], uv[3], uv[2]]));
    const box = (a0, a1, u0, u1, y0, y1, col, rm, skip = '') => {
      const c = (i, j, k) => P(i ? a1 : a0, j ? u1 : u0, k ? y1 : y0);
      if (!skip.includes('u')) quad(c(1, 0, 0), c(0, 0, 0), c(0, 0, 1), c(1, 0, 1), col, rm);
      if (!skip.includes('U')) quad(c(0, 1, 0), c(1, 1, 0), c(1, 1, 1), c(0, 1, 1), col, rm);
      if (!skip.includes('a')) quad(c(0, 0, 0), c(0, 1, 0), c(0, 1, 1), c(0, 0, 1), col, rm);
      if (!skip.includes('A')) quad(c(1, 1, 0), c(1, 0, 0), c(1, 0, 1), c(1, 1, 1), col, rm);
      if (!skip.includes('t')) quad(c(1, 0, 1), c(0, 0, 1), c(0, 1, 1), c(1, 1, 1), col, rm);
      if (skip.includes('+b')) quad(c(0, 0, 0), c(1, 0, 0), c(1, 1, 0), c(0, 1, 0), col, rm);
    };
    /** a picture on a face across the platform (looking along the track): dir +1 seen from the west, -1 from the east */
    const across = (name, a, u0, u1, y0, y1, dir, rm) => { const t = uvOf(name), [p, r] = (dir > 0) === (q.m > 0) ? [u0, u1] : [u1, u0]; B.quad(P(a, p, y0), P(a, r, y0), P(a, r, y1), P(a, p, y1), C.white, rm, t); };
    /** a picture on a face along the platform, seen from the track (dir 1) or from behind it (-1) */
    const along = (name, a0, a1, u, y0, y1, rm, dir = 1) => { const t = uvOf(name), [p, r] = (q.m > 0) === (dir > 0) ? [a0, a1] : [a1, a0]; B.quad(P(p, u, y0), P(r, u, y0), P(r, u, y1), P(p, u, y1), C.white, rm, t); };
    const post = (a, u, y0, y1, r) => B.bar(P(a, u, y0), P(a, u, y1), r, C.dark, RM.paint);

    // the platform
    for (const { a0, a1, u, flat } of near ? strips(q) : coarse(strips(q))) {
      for (let i = 0; i + 1 < u.length; i++) {
        const v = [[a1, u[i]], [a0, u[i]], [a0, u[i + 1]], [a1, u[i + 1]]].map(([a, w]) => P(a, w, q.top(a > a0 ? a - 1e-3 : a + 1e-3, w)));
        const strip = flat && u[i] === STRIP[0];
        // the picture has the kerb at its bottom, the bars run along
        quad(...v, i === 0 ? C.kerb : C.top, RM.stone, strip ? uvOf('tactile') : null);
      }
      const y = [q.top(a1 - 1e-3, 0), q.top(a0 + 1e-3, 0)];
      quad(P(a1, 0, y[0] - FACE), P(a0, 0, y[1] - FACE), P(a0, 0, y[1]), P(a1, 0, y[0]), C.face, RM.stone);
      const e = u[u.length - 1], z = [q.top(a0 + 1e-3, e), q.top(a1 - 1e-3, e)];
      if (!q.fall) quad(P(a0, e, z[0] - 0.8), P(a1, e, z[1] - 0.8), P(a1, e, z[1]), P(a0, e, z[0]), C.face, RM.stone);
    }
    // the steps at an end without a slope
    if (!q.ramp[1]) for (const [a, h] of [[q.flat[1], 0], [q.end, KERB / 2]]) { const y = q.level(a) - h; quad(P(a, q.deep, y - KERB), P(a, 0, y - KERB), P(a, 0, y), P(a, q.deep, y), C.kerb, RM.stone); }

    const { box: solid, post: posts } = solids(q);
    for (const c of solid) {
      const y = q.level((c.a0 + c.a1) / 2), y0 = y + c.y0 - 0.02, y1 = y + c.y1, w = c.a1 - c.a0;
      if (c.kind === 'column') {
        const name = `column|${S.index}|${q.k}`;
        box(c.a0, c.a1, c.u0, c.u1, y0, y1, C.white, RM.sign);
        for (const d of [1, -1]) across(name, d > 0 ? c.a1 + 0.006 : c.a0 - 0.006, c.u0, c.u1, y0 + 0.02, y1, d, RM.sign);
      } else if (c.kind === 'shelter-back') {
        if (near) { // the pane itself: stopGlass
          along(`poster|${S.index}`, c.a0 + w * 0.32, c.a0 + w * 0.72, c.u0 - 0.01, y + 0.6, y + 2.3, RM.sign); for (let i = 0; i <= 5; i++) box(c.a0 + w * i / 5 - 0.03, c.a0 + w * i / 5 + 0.03, c.u0 - 0.03, c.u1 + 0.02, y0, y1, C.dark, RM.paint, 't'); }
      } else if (c.kind === 'shelter-wall') {
        box(c.a0, c.a1, c.u0, c.u1, y0, y1, C.wall, RM.flat, 't');
        if (near) { along('map', c.a0 + 0.08, c.a0 + 0.52, c.u0 - 0.012, y + 1.05, y + 1.85, RM.sign); along('ticket', c.a0 + 0.6, c.a1 - 0.08, c.u0 - 0.03, y + 0.55, y + 1.7, RM.sign); }
      } else if (c.kind === 'shelter-end') {
        box(c.a0, c.a1, c.u0, c.u1, y0, y1, C.wall, RM.flat, 't');
        if (near) for (const d of [1, -1]) across('info', d > 0 ? c.a1 + 0.012 : c.a0 - 0.012, c.u0 + 0.16, c.u1 - 0.16, y + 1.0, y + 1.85, d, RM.screen);
      } else if (!near) { if (c.kind === 'cabinet') box(c.a0, c.a1, c.u0, c.u1, y0, y1, c.look === 'red' ? C.red : C.dark, RM.paint); }
      else if (c.kind === 'seat' || c.kind === 'bench') {
        const u = uvOf('wood'), back = c.kind === 'bench';
        for (const a of [c.a0 + 0.25, (c.a0 + c.a1) / 2, c.a1 - 0.25].slice(0, w > 2.5 ? 3 : 2)) box(a - 0.03, a + 0.03, c.u0 + 0.05, c.u1 - 0.05, y0, y1 - 0.05, C.dark, RM.paint, 't');
        box(c.a0, c.a1, c.u0, c.u1, y1 - 0.05, y1, C.wood, RM.wood, 't+b'); quad(P(c.a1, c.u0, y1), P(c.a0, c.u0, y1), P(c.a0, c.u1, y1), P(c.a1, c.u1, y1), C.wood, RM.wood, u);
        if (back) { box(c.a0, c.a1, c.u1 - 0.04, c.u1, y1 + 0.12, y1 + 0.45, C.wood, RM.wood); for (const a of [c.a0 + 0.25, c.a1 - 0.25]) box(a - 0.03, a + 0.03, c.u1, c.u1 + 0.04, y1 - 0.05, y1 + 0.45, C.dark, RM.paint); }
      } else if (c.kind === 'lean') {
        for (const a of [c.a0 + 0.15, c.a1 - 0.15]) post(a, (c.u0 + c.u1) / 2, y0, y1 - 0.05, 0.04);
        quad(P(c.a1, c.u0, y1 - 0.12), P(c.a0, c.u0, y1 - 0.12), P(c.a0, c.u1, y1), P(c.a1, c.u1, y1), C.wood, RM.wood, uvOf('wood'));
      } else if (c.kind === 'cabinet') box(c.a0, c.a1, c.u0, c.u1, y0, y1, c.look === 'red' ? C.red : C.dark, RM.paint);
      else if (c.kind === 'poster') { box(c.a0, c.a1, c.u0, c.u1, y0, y1, C.dark, RM.paint); for (const d of [1, -1]) along('stand', c.a0 + 0.07, c.a1 - 0.07, d > 0 ? c.u0 - 0.008 : c.u1 + 0.008, y + 0.45, y1 - 0.08, RM.sign, d); }
      else if (c.kind === 'stele') box(c.a0, c.a1, c.u0, c.u1, y0, y1, C.steel, RM.paint);
      else if (c.kind === 'rail') { // panels of about 2 m: two posts and a flat bar each, a lower bar
        const n = Math.max(1, Math.round(w / 2)), u = (c.u0 + c.u1) / 2;
        for (let i = 0; i < n; i++) {
          const p = c.a0 + w * i / n, r = p + w / n - 0.12, yp = q.level(p), yr = q.level(r);
          post(p, u, yp, yp + 0.98, 0.03); post(r, u, yr, yr + 0.98, 0.03);
          for (const h of [0.97, 0.2]) B.bar(P(p, u, yp + h), P(r, u, yr + h), h > 0.5 ? 0.03 : 0.015, C.dark, RM.paint);
        }
      }
    }
    for (const [kind, a, ...r] of q.things) if (kind === 'shelter') { // the flat roof: dark edge, perforated ceiling
      const [a1, u0, u1] = r, y = q.level((a + a1) / 2) + 2.6;
      box(a - 0.1, a1 + 0.1, u0, u1, y, y + 0.32, C.roof, RM.paint);
      const n = near ? 4 : 1; for (let i = 0; i < n; i++) { const p = a - 0.1 + (a1 - a + 0.2) * i / n, s = p + (a1 - a + 0.2) / n; quad(P(p, u0, y), P(s, u0, y), P(s, u1, y), P(p, u1, y), C.roof, RM.paint, near ? uvOf('ceiling') : null); }
    }
    for (const c of posts) {
      const y = q.top(c.a, c.u), at = (u, h, a = c.a) => P(a, u, y + h);
      if (c.kind === 'mast') {
        near ? round(B, at(c.u, -0.1), at(c.u, c.h), c.r, C.dark) : post(c.a, c.u, y - 0.1, y + c.h, c.r * 0.85);
        const far = S.sides[1 - q.k], own = S.track(q.k, c.a), other = S.track(1 - q.k, c.a), rail = q.level(c.a) - KERB, B0 = (b, h, a = c.a) => { const [x, z] = S.at(a, b); return [x, rail + h, z]; };
        if (c.look === 'arm') { // one thin beam over both tracks
          B.bar(at(c.u, 6.05 - KERB), B0(other - q.m * 1.2, 6.05), 0.045, C.dark, RM.paint);
          if (near) for (const b of [own, other]) B.bar(B0(b, 6.05), B0(b, 5.84), 0.012, C.dark, RM.paint);
        } else {
          for (const [u, h, l] of [[1, 9.5, 2.9], [-1, 5.6, 1.4]]) { // the long lamp over the street, the short one over the platform
            B.bar(at(c.u, h), at(c.u + u * l, h + 0.18), near ? 0.045 : 0.06, C.dark, RM.paint);
            if (near) { const p = c.u + u * (l - 0.05), e = c.u + u * (l + 0.65), [i, j] = p < e ? [p, e] : [e, p]; box(c.a - 0.14, c.a + 0.14, i, j, y + h + 0.13, y + h + 0.2, C.dark, RM.paint); quad(at(i, h + 0.125, c.a - 0.1), at(i, h + 0.125, c.a + 0.1), at(j, h + 0.125, c.a + 0.1), at(j, h + 0.125, c.a - 0.1), C.lamp, RM.flat); }
          }
          // the span wire to the mast on the other side
          if (near && q.k === 0) { const o = far.masts.reduce((p, r) => (Math.abs(r[0] - c.a) < Math.abs(p[0] - c.a) ? r : p)), e = far.b(o[0], o[1]), s = q.b(c.a, c.u); const over = (b) => B0(b, 7.1, c.a + (o[0] - c.a) * (b - s) / (e - s)); B.bar(over(s), over(e), 0.01, C.dark, RM.paint); for (const b of [own, other]) { const t = over(b); B.bar(t, [t[0], rail + 5.82, t[2]], 0.008, C.dark, RM.paint); } }
        }
      } else if (near) {
        if (c.kind === 'bin') { box(c.a - 0.05, c.a + 0.05, c.u + 0.08, c.u + 0.18, y, y + c.h, C.dark, RM.paint); round(B, at(c.u, 0.45), at(c.u, 1.05), 0.14, C.dark, true); } else post(c.a, c.u, y - 0.02, y + c.h, c.r * 0.8);
        if (c.kind === 'post') box(c.a - 0.15, c.a + 0.15, c.u - 0.45, c.u - 0.05, y + c.h - 0.45, y + c.h - 0.25, C.dark, RM.paint, '+b');
      }
      if ((c.kind === 'screen' || c.more === 'screen') && near) { // hangs from its post toward the kerb, read from both ends of the platform
        const u0 = c.u - 0.95, u1 = c.u - 0.1, h = 2.35;
        box(c.a - 0.09, c.a + 0.09, u0, u1, y + h - 0.04, y + h + 0.44, C.dark, RM.paint, '+b');
        for (const d of [1, -1]) across(`screen|${q.k}`, c.a + d * 0.097, u0 + 0.04, u1 - 0.04, y + h, y + h + 0.36, d, RM.screen);
      }
    }
  }
  return B;
}

/** The panes of the shelters, into the metro's mesh of glass */
export function stopGlass(G, S) {
  for (const q of S.sides) for (const c of solids(q).box) if (c.kind === 'shelter-back') {
    const u = (c.u0 + c.u1) / 2, y = q.level((c.a0 + c.a1) / 2), p = (a, h) => { const [x, z] = S.at(a, q.b(a, u)); return [x, y + h, z]; };
    G.quad(p(c.a0, 0.15), p(c.a1, 0.15), p(c.a1, 2.6), p(c.a0, 2.6), [1, 1, 1], [0.1, 0, 0, 0]);
  }
}

/** Strips of the far model: whole lengths between the ends of the slopes, 6 m at most */
function coarse(L) {
  const out = [];
  for (const s of L) { const p = out[out.length - 1]; if (p && p.flat === s.flat && s.a1 - p.a0 < 11.5) p.a1 = s.a1; else out.push({ ...s, u: [s.u[0], ...s.u.slice(1, 3), ...s.u.slice(3)] }); }
  return out;
}

/** Round post, eight-sided */
function round(B, a, b, r, col, cap = false, n = 8) {
  const p = (c, i) => { const t = (2 * Math.PI * i) / n; return [Math.cos(t), 0, Math.sin(t), c[0] + Math.cos(t) * r, c[1], c[2] + Math.sin(t) * r]; };
  for (let i = 0; i < n; i++) {
    const v = [p(a, i), p(b, i), p(b, i + 1), p(a, i + 1)].map(([nx, ny, nz, x, y, z]) => B.vert(x, y, z, nx, ny, nz, col, RM.paint));
    B.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    if (cap) { const t = [B.vert(...b, 0, 1, 0, col, RM.paint), ...[p(b, i + 1), p(b, i)].map(([, , , x, y, z]) => B.vert(x, y, z, 0, 1, 0, col, RM.paint))]; B.idx.push(...t); }
  }
}

/** What is painted on the slab at the stops, into the mesh of the marks: triangles with a tram, "Regardez …" */
export function stopMarks(B, stops) {
  /** picture w × l m, its middle at (a, b), read by one who walks toward +b (dir 1) or -b; laid on the ground */
  const lay = (S, name, a, b, w, l, dir, up) => {
    const n = 2, t = uvOf(name), y = (p, q) => S.ground(p, q) + up;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([r, s]) => { const f = r / n, g = s / n, p = a + dir * (0.5 - f) * -w, q = b + dir * (g - 0.5) * l, [x, z] = S.at(p, q); return [x, y(p, q), z, t[0][0] + (t[1][0] - t[0][0]) * f, t[0][1] + (t[3][1] - t[0][1]) * g]; });
      const v = c.map(([x, h, z, u, w2]) => B.vert(x, h, z, 0, 1, 0, C.white, [0.85, 0, 0, 0], u, w2));
      B.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
    }
  };
  for (const [i, a] of CROSSINGS) for (const k of [0, 1]) for (const [d, dir] of [[-0.75, 1], [0.75, -1]]) lay(stops[i], 'tram', a + d, stops[i].track(k, a), 1.15, 1.15, dir, 0.064);
  for (const [i, a, b, name, dir] of WORDS) lay(stops[i], name, a, b, 2.4, 1, dir, 0.064);
}
