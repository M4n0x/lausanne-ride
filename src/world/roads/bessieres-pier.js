// The north pier of the Pont Charles-Bessières beside the Escaliers des Grandes-Roches (report 155). Plain numbers and quads: Node- and worker-safe. Drawn and stood against by bridges.js.
// Laser of April 2025: its face to the valley leans back 13 cm in a metre (77 points, 4 cm scatter) and stands 5 degrees askew to the bridge; its corner with the stairs, the edge of the strip beside the
// portal of the m2. Photographs of May 2020 (Wikimedia Commons), their cameras fitted to that survey: stones with rough faces, white plates of the anchors, cap, smooth stone over it, white paint at the
// foot. Guessed: that the masonry goes on alike where the metro's bridge and the girders hide it.
const P = (st, u, y) => [st.x + st.nx * u, y, st.z + st.nz * u];
export const ROUGH = 3;           // info.w of the stone group: big squared stones with rough faces (index.js, src/world/walls/rockface.js)
export const PAINTED = 1;         // info.w of the concrete group: painted over, no boards and no streaks show (index.js)
// (the rough stone: its own colour; the others: against the mean of their material, TARGET in build.js. Photographs of May 2020 in the sun, against the paint at the foot, which is taken for 0.65)
const STONE = [0.505, 0.494, 0.464], SMOOTH = [2.16, 2.22, 2.28], CAP = [2.1, 2.16, 2.3], PAINT = [1.62, 1.63, 1.72], PLATE = [2.94, 3.04, 3.18];
/** From the face of the upper pier: m to the valley at 500 m over the sea, per m up, per m along the face from its corner; its flank: m to the right of the pier's edge at 504 m, per m up, per m along the bridge; heights; the cap and the slope over it: m along the face from its corner. */
const NP = { lean: [-1.7604, 0.1316, -0.0857], flank: [0.053, 0.025, -0.034], y0: 491, paint: 496.73, top: 507.3, strip: 3.95, side: 506.45, cap: { y: [505.96, 506.45], out: 0.2, wide: 1.42 }, slope: { top: 508, wide: [1.75, 1.15] },
  plates: { size: 0.4, out: 0.05, face: [[1.5, 2.77], [504.5, 503.35, 502.2, 501.07, 499.92, 498.72]], one: [2.68, 506.25], side: [[0, 1.03, 1.93, 2.9], [504.03, 502.77, 501.64, 500.46]] } };

/** Blocks of the pier's foot: [{ u0, u1, y0, y1, face(y, u): s of the face, rough, steps: the same to stand against, three each }] p: the pier, fW: s of the face over it, wall: [u0, u1] of the concrete round the mouth of the m2, old: slope of the foot east of it */
export function northFoot(X, fW, p, wall, old) {
  const [ya, a, yb, b] = old, L = NP.lean, l = p.u0 + NP.strip, r = wall[1];
  const west = (y, u) => fW + L[0] + L[1] * (y - 500) + L[2] * Math.min(Math.max(u - p.u0, 0), NP.strip), east = (y) => fW - a - (b - a) * (ya - y) / (ya - yb);
  const corner = (s, u) => { const q = X.at(s); return [q.x + q.nx * u, q.z + q.nz * u]; };
  return [[p.u0, l, NP.top, west, true], [l, r, p.m2 - 2.1, west, false], [r, p.u1, ya, east, true]].map(([u0, u1, y1, face, rough]) => ({ u0, u1, y0: NP.y0, y1, face, rough, strip: u0 === p.u0, steps: [0, 1, 2].map((k) => {
    const y = (f) => NP.y0 + (y1 - NP.y0) * f / 3, s = (u) => face(y(k + 0.5), u);
    return { s0: s(u0), s1: fW, u0, u1, y0: y(k), y1: y(k + 1), hidden: true, ring: [corner(s(u0), u0), corner(fW, u0), corner(fW, u1), corner(s(u1), u1)] };
  }) }));
}

/** Draws them, the pier's flank over the stairs and its face over the mouth of the m2. g: { ashlar, concrete }, over: the top of the concrete round that, top: the underside of the deck */
export function drawNorthPier(g, X, batters, p, fW, over, C, top) {
  const at = (s, u, y) => P(X.at(s), u, y), D = NP, west = batters[0], u0 = p.u0, back = p.s + p.t / 2, S = g.ashlar;
  /** a quad with metres along and up it for the stones; c: its corners [s, u, y] */
  const rough = (c, along, col = STONE) => { S.off = ROUGH; S.quadI(...c.map((q) => at(...q)), col, ...c.map((q) => [along(q), q[2] - 480])); S.off = 0; };
  const plain = (geo, c, col) => geo.quad(...c.map((q) => at(...q)), col);
  const painted = (c) => { g.concrete.off = PAINTED; plain(g.concrete, c, PAINT); g.concrete.off = 0; };
  const F = (y, u = u0) => west.face(y, u), w = (s, y) => u0 + D.flank[0] + D.flank[1] * (y - 504) + D.flank[2] * (s - fW), z = west.u1;
  for (const b of batters) {
    const f = b.face, [a, z, lo, hi] = [b.u0, b.u1, b.y0, b.y1], mid = Math.min(D.paint, hi), l = (y) => { const u = b.strip ? w(f(y, a), y) : a; return [f(y, a), u, y]; };
    painted([l(lo), [f(lo, z), z, lo], [f(mid, z), z, mid], l(mid)]);
    if (hi > mid) (b.rough ? (c) => rough(c, (q) => q[1]) : painted)([l(mid), [f(mid, z), z, mid], [f(hi, z), z, hi], l(hi)]);
    plain(S, [l(hi), [f(hi, z), z, hi], [fW, z, hi], [fW, a, hi]], C.impost);
    if (!b.strip) for (const u of [a, z]) plain(S, [[f(lo, u), u, lo], [fW, u, lo], [fW, u, hi], [f(hi, u), u, hi]], C.pierStone);
  }
  // its flank over the stairs, rough up to the cap, and the reveal of the strip beside the portal
  rough([[F(D.y0), D.y0], [back, D.y0], [back, D.side], [F(D.side), D.side]].map(([s, y]) => [s, w(s, y), y]), (q) => -q[0]);
  plain(g.concrete, [[F(D.y0, z), z, D.y0], [fW + 0.4, z, D.y0], [fW + 0.4, z, D.top], [F(D.top, z), z, D.top]], C.tint);
  // the wall over the portal and beside it, as far as the deck
  const s1 = fW - 0.03; rough([[s1, u0 + 1.1, D.top], [s1, p.u1, D.top], [s1, p.u1, top - 0.5], [s1, u0 + 1.1, top - 0.5]], (q) => q[1]); rough([[s1, z, over], [s1, p.u1, over], [s1, p.u1, D.top], [s1, z, D.top]], (q) => q[1]);
  // cap over the corner, then smooth stone sloping back to the pilaster
  { const { y: [lo, hi], out, wide } = D.cap, a = u0 - 0.17, e = u0 + wide, f = (u) => F(lo, u) - out, b = (u) => F(hi, u) + 0.07, q = [[f(a), a], [f(e), e]];
    plain(S, [[...q[0], lo], [...q[1], lo], [...q[1], hi], [...q[0], hi]], CAP); plain(S, [[...q[0], lo], [...q[1], lo], [b(e), e, lo], [b(a), a, lo]], C.vouB); plain(S, [[...q[0], hi], [...q[1], hi], [b(e), e, hi], [b(a), a, hi]], SMOOTH);
    for (const [u, k] of [[a, 1], [e, 0]]) plain(S, [[f(u), u, lo], [k ? back : b(u), u, lo], [k ? back : b(u), u, hi], [f(u), u, hi]], CAP);
    const { top: t, wide: [w0, w1] } = D.slope, c = [[b(a), u0 - 0.1, hi], [b(e), u0 + w0, hi], [fW - 0.17, u0 + w1, t], [fW - 0.17, u0 - 0.1, t]]; plain(S, c, SMOOTH);
    plain(S, [c[1], [fW, u0 + w0, hi], [fW, u0 + w1, t], c[2]], SMOOTH); plain(S, [c[0], [fW, u0 - 0.1, hi], [fW, u0 - 0.1, t], c[3]], SMOOTH); }
  // plates of the anchors
  const { size, out, face: [us, ys], one, side: [ss, yy] } = D.plates, h = size / 2;
  for (const [du, y] of [...us.flatMap((u) => ys.map((v) => [u, v])), one]) { const u = u0 + du, c = (v, e, k) => [F(e, v) - k, v, e], B = [[u - h, y - h], [u + h, y - h], [u + h, y + h], [u - h, y + h]]; plain(S, B.map(([v, e]) => c(v, e, out)), PLATE); B.forEach((q, i) => { const n = B[(i + 1) % 4]; plain(S, [c(...q, 0), c(...n, 0), c(...n, out), c(...q, out)], C.vouB); }); }
  for (const s of ss) for (const y of yy) { const B = [[-h, -h], [h, -h], [h, h], [-h, h]].map(([i, j]) => [fW + s + i, y + j]), c = ([v, e], k) => [v, w(v, e) - k, e]; plain(S, B.map((q) => c(q, out)), PLATE); B.forEach((q, i) => { const n = B[(i + 1) % 4]; plain(S, [c(q, 0), c(n, 0), c(n, out), c(q, out)], C.vouB); }); }
}
