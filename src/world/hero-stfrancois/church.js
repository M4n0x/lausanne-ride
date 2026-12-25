// Église Saint-François (nave and choir 13th/14th century, tower 1523, restored about 1900), Node-safe: built piece by piece on the
// measured plan (church-plan.js), not on the surveyed blocks. Windows, clock, porches and mouldings after free photos of the church.
import { fbox, openingOutline, flatRing, band, rgb, lathe, cyl, obox, fan } from './geom.js';
import { buildFacetWall, buildOpening } from './wall.js';
import { lancet } from './tracery.js';
import { NAVE, CHOIR, CHOIR_EAVE, TOWER, BUTTRESSES, PIERS, LOW, EAVE, RIDGE, GROUND, toWorld } from './church-plan.js';

const COPPER = '#6fa893', COPPER_D = '#4c7d6c', SHEET = '#5b625c', WOOD = '#3b2c22', LEAD = '#7f837f', DARK = '#1c1b19';
const FACE = { w: [0, 1, -1, 0], s: [1, 0, 0, 1], e: [0, -1, 1, 0], n: [-1, 0, 0, -1] };   // along (right, seen from outside), outward

export function buildChurch(B, env) {
  const { lod, wallMat, pal, wallCol } = env, far = lod === 'far';
  const P = (u, y, v) => { const [x, z] = toWorld(u, v); return [x, y, z]; };
  const wall = rgb(pal.wall), light = rgb(pal.wall, 1.12), trim = rgb(pal.wall, 0.94), wood = rgb(WOOD);

  // ---------------------------------------------------------------- walls
  /** Frame on the wall through (u, v): s along [du, dv], c outward. */
  const frameAt = (u, v, [du, dv, nu, nv]) => (s, y, c) => P(u + du * s + nu * c, y, v + dv * s + nv * c);
  const side = (n, at) => frameAt(...(n === 'w' || n === 'e' ? [at, 0] : [0, at]), FACE[n]);
  const sOf = (n, q) => (n === 'e' || n === 'n' ? -q : q);
  const mapped = (W, fn) => { // texture coordinates along the wall itself
    const o = W(0, 0, 0), a = W(1, 0, 0), dx = a[0] - o[0], dz = a[2] - o[2], prev = B.uvp;
    B.uvp = (p) => [(p[0] - o[0]) * dx + (p[2] - o[2]) * dz, p[1]]; fn(); B.uvp = prev;
  };
  /** Wall from (u0, v0) to (u1, v1), outside on the left hand of someone walking that way … facing it, s runs to the right. */
  function wallOn(W, s0, s1, y0, y1, draw = null, top = null) {
    const openings = [], decos = [], holes = [];
    const kit = { env, open: (o) => { openings.push(o); return true; }, deco: (f) => decos.push(f), hole: (o) => holes.push(o), s0, s1 };
    draw?.(kit);
    if (far) for (const o of openings) o.seg = 4;
    const tris = top ? [s0, y0, s1, y0, ...top, s0, y0, ...top, s0, y1] : [s0, y0, s1, y0, s1, y1, s0, y0, s1, y1, s0, y1];
    mapped(W, () => {
      buildFacetWall(B, W, tris, [...openings, ...holes], { lod, wallMat, wallCol });
      for (const o of openings) buildOpening(B, W, o, { lod, revealMat: wallMat, revealCol: rgb(pal.reveal), frameCol: rgb(pal.frame), glassCol: rgb(pal.glass), doorCol: rgb(pal.door), darkCol: rgb(DARK) });
      for (const f of decos) f(B, W, lod);
    });
  }
  const mould = (W, s0, s1, y, h = 0.2, c = 0.14, col = trim) => { if (far) return; B.use(wallMat); fbox(B, W, s0, s1, y, y + h, 0, c, col, { bottom: true }); };
  const plinth = (W, s0, s1, y) => { if (far) return; B.use(wallMat); fbox(B, W, s0, s1, y - 1.2, y + 0.75, 0, 0.12, trim, { top: false }); B.quad(W(s0, y + 0.75, 0.12), W(s1, y + 0.75, 0.12), W(s1, y + 0.9, 0), W(s0, y + 0.9, 0), trim); };

  /** Outline [distance, height] (see church-plan.js) carried along s0 … s1, closed at both sides. */
  function buttress(W, s0, s1, prof, foot, gables = []) {
    if (far) prof = prof.filter(([c], i) => i === prof.length - 1 || Math.abs(c - prof[i + 1][0]) > 0.3 || (i > 0 && Math.abs(c - prof[i - 1][0]) > 0.3));   // the big steps only
    B.use(wallMat);
    mapped(W, () => {
      let [c0, y0] = [prof[0][0], foot];
      prof.forEach(([c1, y1], i) => {
        if (y1 - y0 < 0.01) { c0 = c1; return; }
        const slope = Math.abs(c1 - c0) > 0.01;
        B.quad(W(s0, y0, c0), W(s1, y0, c0), W(s1, y1, c1), W(s0, y1, c1), slope ? light : wallCol(y0 + 1.5));
        for (const [s, k] of [[s0, 1], [s1, 0]]) { const q = [W(s, y0, 0), W(s, y0, c0), W(s, y1, c1), W(s, y1, 0)]; if (k) B.quad(...q, wall); else B.quad(q[3], q[2], q[1], q[0], wall); }
        if (slope && !far) { // drip stone under each slope, open to the front and the sides
          const o = 0.07, h = 0.13;
          B.quad(W(s0 - o, y0 - h, c0 + o), W(s1 + o, y0 - h, c0 + o), W(s1 + o, y0 + 0.02, c0 + o), W(s0 - o, y0 + 0.02, c0 + o), light);
          B.quad(W(s0 - o, y0 + 0.02, c0 + o), W(s1 + o, y0 + 0.02, c0 + o), W(s1 + o, y1 + 0.03, c1), W(s0 - o, y1 + 0.03, c1), light);
          for (const s of [s0 - o, s1 + o]) B.quad(W(s, y0 - h, c0 + o), W(s, y0 + 0.02, c0 + o), W(s, y1 + 0.03, c1), W(s, y1 - h, c1), light);
        }
        if (slope && gables.includes(i) && !far) gablet(W, (s0 + s1) / 2, (s1 - s0) / 2, y0 - 0.1, c0, Math.max(0, c1 - 0.3));
        [c0, y0] = [c1, y1];
      });
    });
  }
  /** Little saddle roof on the head of a pier: its gable stands out over the front. */
  function gablet(W, m, h, y, c1, c0, rise = h * 1.35, col = light) {
    const o = 0.12, k = h + o, f = c1 + o;
    for (const sg of [-1, 1]) {
      const q = [W(m + sg * k, y - 0.1, f), W(m, y + rise + 0.05, f), W(m, y + rise + 0.05, c0), W(m + sg * k, y - 0.1, c0)];
      if (sg > 0) B.quad(...q, col); else B.quad(q[3], q[2], q[1], q[0], col);
      B.quad(W(m + sg * k, y - 0.24, f), W(m, y + rise - 0.11, f), W(m, y + rise + 0.05, f), W(m + sg * k, y - 0.1, f), trim);
    }
    B.tri(W(m - h, y - 0.15, c1), W(m + h, y - 0.15, c1), W(m, y + rise - 0.1, c1), wall);
  }

  // ---------------------------------------------------------------- roofs
  const normal = (a, b, c) => { const p = b.map((q, i) => q - a[i]), q = c.map((r, i) => r - a[i]); return [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; };
  const roofUv = (n) => { const L = Math.hypot(...n), [nx, ny, nz] = n.map((q) => q / L), hl = Math.hypot(nx, nz); if (hl < 1e-3) return null; const hx = -nz / hl, hz = nx / hl; return (p) => [p[0] * hx + p[2] * hz, p[0] * ny * hz + p[1] * (nz * hx - nx * hz) - p[2] * ny * hx]; };
  /** Convex roof plane from points [u, y, v]. */
  function plane(pts, { mat = 'tiles', col = pal.roof, k = 1 } = {}) {
    let q = pts.map(([u, y, v]) => P(u, y, v)), n = normal(q[0], q[1], q[2]);
    if (Math.hypot(...n) < 1e-4) n = normal(q[0], q[2], q[3] ?? q[1]);
    if (n[1] < 0) { q = q.reverse(); n = n.map((r) => -r); }
    B.use(mat); B.uvp = mat === 'tiles' ? roofUv(n) : null;
    for (let i = 1; i + 1 < q.length; i++) B.tri(q[0], q[i], q[i + 1], rgb(col, k));
    B.uvp = null;
  }
  /** Row of ridge tiles (or a sheet valley) from a to b. */
  const DOWN = 0.05;
  function ridge(a, b, { w = 0.15, h = 0.09, mat = 'tiles', col = pal.roof, k = 0.92 } = {}) {
    if (far) return;
    const A = P(...a), D = P(...b), L = Math.hypot(D[0] - A[0], D[2] - A[2]) || 1, px = (-(D[2] - A[2]) / L) * w, pz = ((D[0] - A[0]) / L) * w;
    B.use(mat);
    for (const g of [-1, 1]) { const q = [[A[0] + g * px, A[1] - DOWN, A[2] + g * pz], [D[0] + g * px, D[1] - DOWN, D[2] + g * pz], [D[0], D[1] + h, D[2]], [A[0], A[1] + h, A[2]]]; if (g > 0) q.reverse(); B.quad(...(normal(q[0], q[1], q[2])[1] > 0 ? q : q.reverse()), rgb(col, k)); }
  }
  /** Eaves along line e (points [u, v]) before the wall line w: boards under the overhang, edge, gutter. */
  function eaves(e, w, y, { gutter = true } = {}) {
    B.use('paint');
    for (let i = 0; i + 1 < e.length; i++) {
      const [a, b] = [e[i], e[i + 1]], [c, d] = [w[i], w[i + 1]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]), nu = (b[1] - a[1]) / L, nv = -(b[0] - a[0]) / L, sg = nu * (c[0] - a[0]) + nv * (c[1] - a[1]) > 0 ? -1 : 1, N = [nu * sg, nv * sg];
      const q = [P(a[0], y - 0.17, a[1]), P(b[0], y - 0.17, b[1]), P(d[0], y - 0.17, d[1]), P(c[0], y - 0.17, c[1])];
      B.quad(...(normal(q[0], q[1], q[2])[1] < 0 ? q : q.reverse()), wood);
      const out = (s, yy, [u, v]) => P(u + N[0] * s, yy, v + N[1] * s);
      B.quad(out(0, y - 0.19, a), out(0, y - 0.19, b), out(0, y + 0.01, b), out(0, y + 0.01, a), wood);
      if (far) continue;
      if (gutter) { const g = rgb('#5d4a3d'); B.quad(out(0.01, y - 0.14, a), out(0.01, y - 0.14, b), out(0.14, y - 0.06, b), out(0.14, y - 0.06, a), g); B.quad(out(0.14, y - 0.06, a), out(0.14, y - 0.06, b), out(0.15, y + 0.03, b), out(0.15, y + 0.03, a), g); }
      const n = Math.max(1, Math.round(L / 0.95)), rc = rgb(WOOD, 0.8);   // rafter ends
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], r = Math.hypot(c[0] - a[0], c[1] - a[1]) * 0.93, du = ((b[0] - a[0]) / L) * 0.06, dv = ((b[1] - a[1]) / L) * 0.06;
        const R = (s, g, yy) => P(m[0] - N[0] * s + du * g, yy, m[1] - N[1] * s + dv * g);
        B.quad(R(0.05, -1, y - 0.29), R(0.05, 1, y - 0.29), R(r, 1, y - 0.29), R(r, -1, y - 0.29), rc);
        for (const g of [-1, 1]) B.quad(R(0.05, g, y - 0.29), R(r, g, y - 0.29), R(r, g, y - 0.17), R(0.05, g, y - 0.17), rc);
      }
    }
  }
  /** Snow rail: a low bar all along a slope, t of the way from the eaves line a–b to the line c–d over it. */
  function snowRail(a, b, c, d, t = 0.45) {
    if (far) return;
    const m = (p, q) => p.map((r, i) => r + (q[i] - r) * t), [u0, y0, v0] = m(a, d), [u1, y1, v1] = m(b, c);
    B.use('paint');
    for (const h of [0.06, 0.16]) B.quad(P(u0, y0 + h, v0), P(u1, y1 + h, v1), P(u1, y1 + h + 0.045, v1), P(u0, y0 + h + 0.045, v0), rgb(LEAD, 0.8));
  }
  function pipe(u, v, y0, y1) { if (far) return; B.use('paint'); const [x, z] = toWorld(u, v); cyl(B, x, z, y0, y1, 0.06, 0.06, 6, rgb('#4a3a30'), { cap: false }); }
  function finial(u, v, y0, y1) { const [x, z] = toWorld(u, v); B.use('paint'); if (far) { cyl(B, x, z, y0 - 0.2, y1, 0.12, 0, 4, rgb(COPPER)); return; } lathe(B, x, z, [[0.22, y0 - 0.25], [0.1, y0 + 0.35], [0.07, y0 + 1.1], [0.17, y0 + 1.35], [0.05, y0 + 1.6], [0.02, y1]], 8, rgb(COPPER)); }
  /** Skylight in a roof plane y = f(u, v), w wide. */
  function skylight(u, v, f, w = 0.5) {
    if (far) return;
    const q = (du, dv, h) => P(u + du, f(u + du, v + dv) + h, v + dv), h = w / 2;
    B.use('paint'); B.quad(q(-h - 0.06, h + 0.06, 0.05), q(h + 0.06, h + 0.06, 0.05), q(h + 0.06, -h - 0.06, 0.05), q(-h - 0.06, -h - 0.06, 0.05), rgb(LEAD, 0.7));
    B.use('glass'); B.quad(q(-h, h, 0.08), q(h, h, 0.08), q(h, -h, 0.08), q(-h, -h, 0.08), rgb('#2c3336'));
  }

  // ================================================================ nave
  const { u0, n, s } = NAVE, yb = 512.55;
  { // west front: two great windows side by side, lancets beside the porch, the door inside it
    const W = side('w', u0);
    wallOn(W, n, s, GROUND - 2, EAVE - 0.17, (kit) => {
      for (const v of [-1.5, 1.8]) lancet(kit, v, 502.9, 508.7, 2.5, { lights: 3, depth: 0.6 });
      for (const v of [-4.4, 4.4]) lancet(kit, v, 496.7, 500.0, 0.85, { lights: 1, hood: false });
      kit.open({ s: 0, w: 2.3, y0: 495.74, y1: 499.6, shape: 'pointed', glazing: 'door', depth: 0.8, seg: 10 });
      kit.deco((B2, W2) => { mould(W2, n + 1.1, s - 1.9, 502.2); if (!far) orders(W2, 0, 2.3, 495.74, 499.6, 3); });
    });
    plinth(W, n, s, 494.3);
  }
  // south wall over the aisle, and what is seen of the north wall
  const SW = side('s', s), NW = side('n', n);
  wallOn(SW, u0, NAVE.u1, 498, EAVE - 0.17, (kit) => {
    for (const u of [6.6, 14.4, 22.9, 30.9]) lancet(kit, u, 501.7, 509.6, 1.9, { lights: 2 });
    lancet(kit, 38.9, 507.75, 509.7, 1.8, { lights: 2 });
  });
  wallOn(NW, -36.8, -u0, 494, EAVE - 0.17, (kit) => { for (const u of [6.4, 14.6, 32.2]) lancet(kit, -u, 504.7, 509.7, 1.9, { lights: 2 }); });
  wallOn(side('e', NAVE.u1), -7.9, -CHOIR.s, GROUND - 2, EAVE - 0.17, null);           // the nave is wider than the choir
  // ---- its roof: steep planes, flatter over the eaves
  const R = { W: [9, RIDGE, 0], H: [37.05, RIDGE, 0], K: [48.2, RIDGE, -0.1] };
  const bw = [1.6, yb, -7.3], bs = [1.6, yb, 7.15], es = [44.75, yb, 7.15], ec = [44.75, yb, 5.7];
  const X = [40.25, 518.1, -2.74], X2 = [40.25, 518.1, -2.15], Y = [36.6, 513.9, -6.2], J = [39.4, RIDGE, 0], nb = [36.6, yb, -7.3];
  const oSW = [-0.25, EAVE, 9.2], oSE = [46.9, EAVE, 9.42], oNW = [-0.25, EAVE, -9.25], oNE = [33.9, EAVE + 0.1, -9.25];
  plane([R.W, R.H, es, bs]); plane([bs, es, oSE, oSW]);
  plane([R.W, bs, bw]); plane([bw, bs, oSW, oNW]);
  plane([R.W, bw, nb, Y, X, J], { col: pal.roofN }); plane([bw, [33.9, yb, -7.3], oNE, oNW], { col: pal.roofN }); plane([[33.9, yb, -7.3], nb, [36.6, 512.25, -8.1], [33.9, 512.25, -8.1]], { col: pal.roofN });
  plane([R.H, ec, es]); plane([ec, [46.9, 511.82, 6.5], oSE, es]);
  // the small cross roof to the tower
  plane([X, Y, [36.6, 513.9, -8.3], [40.25, 518.1, -8.3]]); const T1 = [44.4, 512.7, -5.62], T2 = [44.4, 512.7, -8.4];
  plane([X2, [40.25, 518.1, -8.3], T2, T1]); plane([J, X, X2]);
  // ---- choir
  const cb = CHOIR_EAVE.map(([u, v], i) => { const t = i === 0 || i === 4 ? 0.86 : 0.79; return [R.K[0] + (u - R.K[0]) * t, 512.75, R.K[2] + (v - R.K[2]) * t]; });
  const ce = CHOIR_EAVE.map(([u, v]) => [u, EAVE + 0.1, v]);
  plane([R.H, R.K, cb[0], ec]); plane([ec, cb[0], ce[0], [46.9, 511.82, 6.5]]);
  for (let i = 0; i < 4; i++) { plane([R.K, cb[i], cb[i + 1]]); plane([cb[i], cb[i + 1], ce[i + 1], ce[i]]); }
  plane([J, R.K, cb[4], T1, X2], { col: pal.roofN }); plane([T1, cb[4], ce[4], [47.2, EAVE + 0.1, -6.6]]); plane([T1, T2, [47.2, EAVE + 0.1, -8.4], [47.2, EAVE + 0.1, -6.6]]);
  // ridges, hips, valley, rails
  ridge(R.W, R.K); ridge(R.W, bs); ridge(bs, oSW); ridge(R.W, bw); ridge(bw, oNW); ridge(R.H, es); ridge(es, oSE); ridge(X2, [40.25, 518.1, -8.3]);
  for (let i = 0; i < 5; i++) { if (i) ridge(R.K, cb[i]); if (i) ridge(cb[i], ce[i]); } ridge(R.K, cb[0]); ridge(cb[0], ce[0]);
  ridge(R.H, ec, { mat: 'paint', col: LEAD, k: 1, h: 0.05 }); ridge(X, Y, { mat: 'paint', col: LEAD, k: 1, h: 0.05 });
  snowRail(oSW, oSE, es, bs); snowRail(oNW, oNE, [33.9, yb, -7.3], bw); snowRail(oNW, oSW, bs, bw);
  for (let i = 0; i < 4; i++) snowRail(ce[i], ce[i + 1], cb[i + 1], cb[i]); snowRail([46.9, 511.82, 6.5], ce[0], cb[0], ec);
  const ys = (u, v) => 521.35 - 1.231 * v, yn = (u, v) => 521.45 + 1.219 * v, yw = (u) => 510.65 + 1.205 * u;
  for (const [u, v] of [[12.7, 3.0], [20.6, 3.0], [28.4, 3.0], [36.1, 3.2], [16.8, 6.4]]) skylight(u, v, ys);
  for (const [u, v] of [[13.7, -6.8], [12.9, -3.5], [20.8, -3.7], [28.8, -3.6], [33.2, -6.9]]) skylight(u, v, yn);
  for (const v of [-1.35, 1.35]) { skylight(4.2, v, yw, 0.45); hatch(2.2, v); }
  finial(9, 0, RIDGE, 523.85); finial(48.2, -0.1, RIDGE, 524.2);
  function hatch(u, v) { if (far) return; B.use('paint'); const y = yw(u), h = 0.55; plane([[u - 0.1, y + 0.75, v - h], [u - 0.1, y + 0.75, v + h], [u + 1.0, y + 1.25, v + h], [u + 1.0, y + 1.25, v - h]], { mat: 'paint', col: LEAD, k: 0.8 }); B.quad(P(u, y - 0.1, v - h), P(u, y - 0.1, v + h), P(u, y + 0.75, v + h), P(u, y + 0.75, v - h), rgb(DARK)); for (const g of [-h, h]) B.quad(P(u, y - 0.1, v + g), P(u, y + 0.78, v + g), P(u + 1.0, y + 1.25, v + g), P(u + 1.0, y + 1.1, v + g), rgb(LEAD, 0.7)); }
  // eaves
  const end = [NAVE.u1, s];
  eaves([[-0.25, 9.2], [46.9, 9.42]], [[u0, s], end], EAVE); eaves([[46.9, 9.42], [46.9, 6.5]], [end, [NAVE.u1, CHOIR.s]], EAVE);
  eaves([[-0.25, -9.25], [-0.25, 9.2]], [[u0, n], [u0, s]], EAVE); eaves([[33.9, -9.25], [-0.25, -9.25]], [[33.9, n], [u0, n]], EAVE);
  eaves([[46.9, 6.5], ...CHOIR_EAVE, [47.2, -6.6]], [[NAVE.u1, CHOIR.s], ...CHOIR.ring, [46.9, CHOIR.n]], EAVE + 0.1);
  { // chimney over the south aisle's third bay
    const [x, z] = toWorld(36.0, 6.95); B.use(wallMat); obox(B, x, z, 511.9, 515.0, 0.42, 0.36, 0.07, light); obox(B, x, z, 515.0, 515.2, 0.52, 0.46, 0.07, trim, { bottom: true }); obox(B, x, z, 515.2, 515.55, 0.36, 0.3, 0.07, light);
  }

  // ================================================================ choir: long lancets, a round window over each
  const ring = [[NAVE.u1, CHOIR.s], ...CHOIR.ring, [NAVE.u1 - 1, CHOIR.n]];
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i], ring[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), du = (b[0] - a[0]) / L, dv = (b[1] - a[1]) / L;
    const W = frameAt(a[0], a[1], [du, dv, -dv, du]);
    wallOn(W, 0, L, GROUND - 2, EAVE - 0.07, (kit) => {
      if (i === 5) return;
      const m = i === 0 ? 2.15 : L / 2;
      lancet(kit, m, 499.9, 507.1, 1.15, { lights: 1, depth: 0.55 });
      if (i) rose(kit, m, 509.35, 0.8);
      kit.deco(() => { if (!far && i) mould(W, 0.55, L - 0.55, 508.0, 0.1, 0.08); });
    });
    plinth(W, 0, L, GROUND + (i > 2 ? 1.2 : 0.3));
  }
  CHOIR.ring.forEach(([u, v]) => { const du = u - CHOIR.c[0], dv = v - CHOIR.c[1], r = Math.hypot(du, dv), n2 = [du / r, dv / r]; buttress(frameAt(u, v, [n2[1], -n2[0], n2[0], n2[1]]), -0.5, 0.5, [[1.55, 500.2], [1.05, 500.9], [1.05, 505.8], [0.9, 506.1], [0.9, 509.2], [0, 510.7]], GROUND - 2); });
  pipe(50.0, 5.35, GROUND, EAVE); pipe(1.9, 7.88, 500.3, EAVE); pipe(26.0, 7.88, 500.3, EAVE); pipe(45.2, 5.4, GROUND, EAVE);

  /** Round window with four lobes of stone in a moulded ring. */
  function rose(kit, m, y, r) {
    if (far) { kit.deco((B2, W) => { B.use('glass'); fan(B, W, Array.from({ length: 8 }, (_, k) => [m + r * Math.cos((k * Math.PI) / 4), y + r * Math.sin((k * Math.PI) / 4)]), 0.03, rgb(pal.glass, 0.7)); }); return; }
    const N = 32, at = (f, k) => { const t = (k / N) * 2 * Math.PI, q = f(t); return [m + q * Math.cos(t), y + q * Math.sin(t)]; }, line = (f) => Array.from({ length: N }, (_, k) => at(f, k));
    const R1 = r + 0.32, sq = (t) => R1 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t)));
    kit.hole({ s: m, w: 2 * R1, y0: y - R1, y1: y + R1, shape: 'rect' });
    const d = 0.44 * r, a = 0.42 * r, lobes = (t) => Math.max(...[0, 1, 2, 3].map((k) => { const g = t - (k * Math.PI) / 2, w = a * a - (d * Math.sin(g)) ** 2; return Math.cos(g) > 0 && w > 0 ? d * Math.cos(g) + Math.sqrt(w) : 0.2 * r; }));
    kit.deco((B2, W) => {
      B.use(wallMat);
      flatRing(B, W, line(() => R1), line(sq), 0, wallCol(y)); band(B, W, line(() => R1), -0.12, 0, trim, { outward: false });
      flatRing(B, W, line(() => r), line(() => R1), -0.12, light); band(B, W, line(() => r), -0.34, -0.12, trim, { outward: false });
      flatRing(B, W, line(lobes), line(() => r), -0.24, light); band(B, W, line(lobes), -0.42, -0.24, trim, { outward: false });
      B.use('glass'); fan(B, W, line(() => r), -0.42, rgb(pal.glass, 0.8));
    });
  }
  /** Moulded arches stepping out round a doorway. */
  function orders(W, m, w, y0, y1, k = 3, step = 0.17) {
    B.use(wallMat);
    for (let i = 1; i <= k; i++) {
      const o = (g) => { const p = openingOutline(m, w, y0, y1, 'pointed', { seg: 12, grow: g }); return p.slice(1).concat([p[0]]).map(([a, b]) => [a, Math.max(b, y0)]); }, c = 0.06 * i;
      flatRing(B, W, o(step * (i - 1)), o(step * i), c, i % 2 ? light : trim, { closed: false }); band(B, W, o(step * i), 0, c, trim, { closed: false }); band(B, W, o(step * (i - 1)), 0, c, trim, { closed: false, outward: false });
    }
  }

  // ================================================================ buttresses, piers and flyers
  for (const b of BUTTRESSES) {
    if (far && b.prof[b.prof.length - 1][1] < 509) continue;   // the small ones do not show from afar
    const W = side(b.n, b.at), a = sOf(b.n, b.a), c = sOf(b.n, b.b), onRoof = b.n === 's' && Math.abs(b.at) < 9;
    buttress(W, Math.min(a, c), Math.max(a, c), b.prof, onRoof ? (b.at < 0 ? 512 : 500) : b.prof[0][1] > 515 ? 511 : GROUND - 1.5, b.g);
  }
  for (const u of PIERS.u) {
    const W = side('s', PIERS.v0), h = PIERS.w / 2, d = PIERS.v1 - PIERS.v0;
    buttress(W, u - h, u + h, [[d + 0.6, 498.3], [d + 0.25, 498.9], [d + 0.25, 501.2], [d, 502.2], [d, PIERS.top]], GROUND - 1, [3]);
    B.use(wallMat); B.quad(W(u + h, GROUND, 0), W(u - h, GROUND, 0), W(u - h, PIERS.top, 0), W(u + h, PIERS.top, 0), wall);
    gablet(W, u, h, PIERS.top + 0.1, d, -0.12, PIERS.peak - PIERS.top - 0.15);
    B.tri(W(u + h, PIERS.top - 0.05, 0), W(u - h, PIERS.top - 0.05, 0), W(u, PIERS.peak - 0.1, 0), wall);
    // flyer: straight on top, a quarter arch below
    const N = far ? 2 : 8, q = 0.3, S0 = [], l = PIERS.v0 - s;
    for (let k = 0; k <= N; k++) { const t = (k / N) * (Math.PI / 2), v = PIERS.v0 - l * (1 - Math.cos(t)); S0.push([v, 500.7 + 4.9 * Math.sin(t), 503.5 + (PIERS.v0 - v) * 0.8]); }
    for (let k = 0; k < N; k++) {
      const [v0, a0, t0] = S0[k], [v1, a1, t1] = S0[k + 1], F = (g, y, v) => P(u + g * q, y, v);
      B.quad(F(-1, t0, v0), F(1, t0, v0), F(1, t1, v1), F(-1, t1, v1), light); B.quad(F(1, a0, v0), F(-1, a0, v0), F(-1, a1, v1), F(1, a1, v1), trim);
      B.quad(F(1, a0, v0), F(1, a1, v1), F(1, t1, v1), F(1, t0, v0), wall); B.quad(F(-1, a1, v1), F(-1, a0, v0), F(-1, t0, v0), F(-1, t1, v1), wall);
    }
  }

  // ================================================================ low parts
  const stoneBox = (q, y1, sides, y0 = GROUND - 1.5) => { // sides: { w: draw, … } → walls with their windows
    const [a0, b0, a1, b1] = q;
    for (const [k, draw] of Object.entries(sides)) { const W = side(k, { w: a0, e: a1, n: b0, s: b1 }[k]), r = k === 'w' || k === 'e' ? [b0, b1] : [a0, a1], s0 = Math.min(...r.map((c) => sOf(k, c))), s1 = Math.max(...r.map((c) => sOf(k, c))); wallOn(W, s0, s1, y0, y1, typeof draw === 'function' ? (kit) => draw(kit, W, s0, s1) : null); plinth(W, s0, s1, Math.max(GROUND + (k === 'n' || k === 'e' ? 0.7 : 0.1), 494.2)); }
  };
  { // south aisle: a lean-to between the piers, deep arches under its eaves
    const [a0, b0, a1, b1, y] = LOW.aisle;
    const arch = (kit, m, w, top) => { kit.open({ s: m, w, y0: 494.35, y1: top, shape: 'pointed', glazing: 'door', depth: 0.75, seg: 10 }); kit.deco((B2, W) => { if (!far) orders(W, m, w, 494.35, top, 2, 0.15); }); };
    stoneBox([a0, b0, a1, b1], y, { s: (kit) => { for (const u of [6.7, 14.75, 22.8, 30.6]) arch(kit, u, 1.7, 497.4); } });
    { const W = side('w', a0); wallOn(W, b0, b1, GROUND - 1.5, 498.45, (kit) => arch(kit, 10.0, 1.7, 497.5)); }
    const yA = (v) => 503.87 - 0.434 * v;
    const aw = [3.92, yA(7.75), 7.75], ae = [0, yA(12.95), 12.95];                    // hipped at the west end
    plane([aw, [34.3, yA(7.75), 7.75], [34.3, yA(12.95), 12.95], ae], { col: pal.roof2 }); plane([aw, ae, [0, 498.5, 7.75]], { col: pal.roof2 }); ridge(aw, ae, { col: pal.roof2 });
    eaves([[0, 7.75], [0, 12.95]], [[a0, 7.75], [a0, 12.95]], 498.45, { gutter: false });
    const be = PIERS.u.flatMap((u) => [u - PIERS.w / 2, u + PIERS.w / 2]), run = [0, ...be, 33.4]; for (let i = 0; i < run.length; i += 2) eaves([[run[i], 12.95], [run[i + 1], 12.95]], [[run[i], b1], [run[i + 1], b1]], yA(12.95));
    hood(16.55, 14.25, 9.6, 500.25, 498.2, 2.2, 's', pal.roof2);
  }
  { // sacristy
    const [a0, b0, a1, b1, y] = LOW.sacristy;
    stoneBox([a0, b0, a1, b1], y, {
      w: true, e: (kit) => { for (const v of [10.6]) kit.open({ s: -v, w: 0.35, y0: 496.0, y1: 497.4, shape: 'rect', glazing: 'void', depth: 0.35 }); },
      s: (kit) => {
        for (const u of [37.1, 41.1]) lancet(kit, u, 499.9, 502.1, 1.3, { lights: 2, depth: 0.4 });
        kit.open({ s: 39.1, w: 1.9, y0: 494.4, y1: 498.1, shape: 'pointed', glazing: 'door', depth: 0.6, seg: 10 });
        for (const u of [36.2, 42.1]) kit.open({ s: u, w: 0.32, y0: 495.9, y1: 497.3, shape: 'rect', glazing: 'void', depth: 0.35 });
        kit.deco((B2, W) => { if (!far) orders(W, 39.1, 1.9, 494.4, 498.1, 2, 0.15); });
      },
    });
    const A0 = [39.0, 507.5, 7.75], A1 = [39.0, 507.5, 9.9], c0 = [35.4, 504.05, 13.35], c1 = [42.65, 504.05, 13.35], w0 = [35.4, 504.05, 7.75], w1 = [42.65, 504.05, 7.75];
    const e0 = [32.95, 502.65, 15.95], e1 = [45.05, 502.65, 15.95], g0 = [32.95, 502.65, 7.75], g1 = [45.05, 502.65, 7.75], o = { col: pal.roof2 };
    plane([A1, c1, c0], o); plane([A0, A1, c0, w0], o); plane([A1, A0, w1, c1], o); plane([c0, c1, e1, e0], o); plane([w0, c0, e0, g0], o); plane([c1, w1, g1, e1], o);
    ridge(A0, A1, o); ridge(A1, c0, o); ridge(c0, e0, o); ridge(A1, c1, o); ridge(c1, e1, o); snowRail(e0, e1, c1, c0); snowRail(g0, e0, c0, w0); snowRail(e1, g1, w1, c1);
    eaves([[32.95, 7.75], [32.95, 15.95], [45.05, 15.95], [45.05, 7.75]], [[a0, b0], [a0, b1], [a1, b1], [a1, b0]], 502.65);
    hood(39.1, 16.4, 14.3, 499.8, 497.75, 2.65, 's', pal.roof2);
  }
  { // chapels on the north side
    const yW = (v) => 506.68 + 0.416 * v, yE = (v) => 507.35 + 0.42 * v, o = {};
    stoneBox(LOW.chapelW, 501.5, { w: true, n: (kit) => lancet(kit, -6.1, 496.6, 500.6, 1.7, { lights: 2 }) });
    stoneBox(LOW.chapelE, 501.5, { w: true, n: (kit, W) => {
      lancet(kit, -10.5, 497.2, 500.7, 1.5, { lights: 2 }); lancet(kit, -17.0, 497.2, 500.8, 1.7, { lights: 2 });
      kit.open({ s: -13.75, w: 1.6, y0: 495.25, y1: 499.3, shape: 'pointed', glazing: 'door', depth: 0.6, seg: 10 }); kit.deco(() => { if (!far) orders(W, -13.75, 1.6, 495.25, 499.3, 3, 0.15); });
    } });
    const ra = 3.95, xw = 8.1; // roofs: hipped at the west end
    plane([[ra, yW(n), n], [xw, yW(n), n], [xw, yW(-12.95), -12.95], [1.35, yW(-12.95), -12.95]], o); plane([[ra, yW(n), n], [1.35, yW(-12.95), -12.95], [1.35, yW(-12.95), n]], o);
    plane([[xw, yE(n), n], [19.7, yE(n), n], [19.7, yE(-14.25), -14.25], [xw, yE(-14.25), -14.25]], o);
    B.use(wallMat); B.quad(P(xw + 0.02, 501, n), P(xw + 0.02, 501, -13.9), P(xw + 0.02, yE(-13.9) - 0.03, -13.9), P(xw + 0.02, yE(n) - 0.03, n), wall);
    ridge([ra, yW(n), n], [1.35, yW(-12.95), -12.95], o); snowRail([1.35, yW(-12.95), -12.95], [xw, yW(-12.95), -12.95], [xw, yW(n), n], [1.35, yW(n), n], 0.15); snowRail([xw, yE(-14.25), -14.25], [19.7, yE(-14.25), -14.25], [19.7, yE(n), n], [xw, yE(n), n], 0.12);
    eaves([[xw, -12.95], [1.35, -12.95], [1.35, n]], [[xw, -11.75], [2.7, -11.75], [2.7, n]], yW(-12.95)); eaves([[18.7, -14.25], [xw, -14.25]], [[18.7, -13.2], [xw, -13.2]], yE(-14.25)); eaves([[xw, -14.25], [xw, -13.0]], [[8.65, -14.25], [8.65, -13.0]], yE(-14.25), { gutter: false });
    hood(13.75, -15.5, -13.2, 501.65, 500.0, 1.95, 'n', pal.roof);
    // the taller chapel with its hipped roof
    stoneBox(LOW.chapel, 505.45, { w: true, e: true, n: (kit) => { lancet(kit, -24.0, 498.6, 504.2, 2.6, { lights: 3, depth: 0.55 }); kit.deco((B2, W) => mould(W, -27, -20.9, 498.0, 0.16, 0.1)); } });
    const t0 = [23.75, 510.95, -11.7], t1 = [23.75, 510.95, n], p0 = [20.4, 506.9, -14.35], p1 = [27.15, 506.9, -14.35], q0 = [20.4, 506.9, n], q1 = [27.15, 506.9, n], f0 = [18.35, 505.6, -15.95], f1 = [29.2, 505.6, -15.95], h0 = [18.35, 505.6, n], h1 = [29.2, 505.6, n];
    plane([t0, p1, p0]); plane([t0, t1, q0, p0]); plane([t0, t1, q1, p1]); plane([p0, p1, f1, f0]); plane([p0, q0, h0, f0]); plane([p1, q1, h1, f1]);
    ridge(t0, t1); ridge(t0, p0); ridge(p0, f0); ridge(t0, p1); ridge(p1, f1); snowRail(f0, f1, p1, p0); snowRail(h0, f0, p0, q0); snowRail(f1, h1, q1, p1);
    eaves([[29.2, n], [29.2, -15.95], [18.35, -15.95], [18.35, n]], [[28.3, n], [28.3, -14.8], [19.7, -14.8], [19.7, n]], 505.6); pipe(28.42, -14.5, 495, 505.5);
    // flat link to the tower, with a wide door
    stoneBox(LOW.link, 499.75, { n: (kit, W) => { kit.open({ s: -31.0, w: 2.2, y0: 495.25, y1: 498.6, shape: 'pointed', glazing: 'door', depth: 0.35, seg: 10 }); kit.deco(() => { if (!far) orders(W, -31.0, 2.2, 495.25, 498.6, 1, 0.3); mould(W, -36.7, -28.3, 499.6, 0.25, 0.12, light); }); } });
    plane([[28.3, 499.85, -14.1], [36.7, 499.85, -14.1], [36.7, 499.85, n], [28.3, 499.85, n]], { mat: 'slate', col: '#6b6a66' });
  }
  /** Tiled hood on brackets over a door: ridge at yr from v0 (free end) to v1 (at the wall), eaves ye, half width h. */
  function hood(m, v0, v1, yr, ye, h, dir, col) {
    const g = dir === 's' ? -1 : 1, hip = [m, yr, v0 + g * 0.55];   // the gable leans back at its head
    for (const sg of [-1, 1]) { plane([hip, [m, yr, v1], [m + sg * h, ye, v1], [m + sg * h, ye, v0], [m + sg * h * 0.42, yr - (yr - ye) * 0.42, v0]], { col }); }
    plane([hip, [m - h * 0.42, yr - (yr - ye) * 0.42, v0], [m + h * 0.42, yr - (yr - ye) * 0.42, v0]], { col });
    ridge(hip, [m, yr, v1], { col, w: 0.12, h: 0.07 });
    B.use('paint');
    for (const sg of [-1, 1]) {
      B.quad(P(m, yr - 0.2, v1), P(m, yr - 0.2, v0 + g * 0.5), P(m + sg * h, ye - 0.1, v0 + g * 0.03), P(m + sg * h, ye - 0.1, v1), wood);
      B.quad(P(m + sg * h * 0.42, yr - (yr - ye) * 0.42 - 0.24, v0), P(m + sg * h, ye - 0.24, v0), P(m + sg * h, ye + 0.02, v0), P(m + sg * h * 0.42, yr - (yr - ye) * 0.42 + 0.02, v0), wood);
      if (far) continue;
      const a = m + sg * (h - 0.35), b = 0.07, vb = v0 + g * 0.45, wl = dir === 's' ? (m > 30 ? 14.3 : 11.6) : -13.2;    // bracket: beam and strut
      for (const [ya, va, yc, vc] of [[ye - 0.05, vb, ye - 0.05, wl], [ye - 0.1, vb, ye - 1.3, wl]]) for (const q of [-1, 1]) { B.quad(P(a + q * b, ya - 0.08, va), P(a + q * b, yc - 0.08, vc), P(a + q * b, yc + 0.08, vc), P(a + q * b, ya + 0.08, va), wood); B.quad(P(a - b, ya + q * 0.08, va), P(a + b, ya + q * 0.08, va), P(a + b, yc + q * 0.08, vc), P(a - b, yc + q * 0.08, vc), wood); }
    }
  }

  { // ================================================================ west porch on its columns, steps on three sides
    const yr = 503.65, ye = 500.55, h = 3.35, v = 0, a = -3.6, fl = 495.42;
    for (const sg of [-1, 1]) { plane([[a, yr, v], [u0, yr, v], [u0, ye, sg * h], [a, ye, sg * h]]); B.use('paint'); B.quad(P(a, yr - 0.16, v), P(u0, yr - 0.16, v), P(u0, ye - 0.16, sg * h), P(a, ye - 0.16, sg * h), wood); B.quad(P(a, yr - 0.2, v), P(a, ye - 0.2, sg * h), P(a, ye + 0.03, sg * h), P(a, yr + 0.03, v), wood); }
    ridge([a, yr, v], [u0, yr, v]);
    eaves([[a, h], [u0, h]], [[a, h - 0.4], [u0, h - 0.4]], ye); eaves([[u0, -h], [a, -h]], [[u0, -h + 0.4], [a, -h + 0.4]], ye);
    const W = side('w', -2.75), arch = { s: 0, w: 2.9, y0: 496.4, y1: 501.0, shape: 'round', glazing: 'none', seg: far ? 6 : 14 }, base = 498.45, k = 2.35, tip = [k, 501.4, 0, 503.35, -k, 501.4];
    // front: arch over two columns, gable over it; the same outline carries the side arches
    const front = (F, c) => { B.use(wallMat); const o = openingOutline(0, arch.w, base, arch.y1, 'round', { seg: arch.seg }).slice(2), top = (q) => 503.35 - Math.abs(q) * 0.83; for (let i = 0; i + 1 < o.length; i++) B.quad(F(o[i][0], o[i][1], c), F(o[i][0], top(o[i][0]), c), F(o[i + 1][0], top(o[i + 1][0]), c), F(o[i + 1][0], o[i + 1][1], c), wall); for (const g of [-1, 1]) B.quad(F(g * 1.45, base, c), F(g * k, base, c), F(g * k, top(k), c), F(g * 1.45, top(1.45), c), wall); band(B, F, openingOutline(0, arch.w, base, arch.y1, 'round', { seg: arch.seg }).slice(2), c - 0.45, c, light, { closed: false, outward: false }); };
    mapped(W, () => { front(W, 0.3); front(W, -0.15); }); void tip;
    for (const sg of [-1, 1]) {
      const F = side(sg > 0 ? 's' : 'n', sg * 2.35), q = (u) => sOf(sg > 0 ? 's' : 'n', u);
      mapped(F, () => { B.use(wallMat); const m = q(-0.75), o = openingOutline(m, 2.6, 498.0, 500.0, 'round', { seg: far ? 6 : 12 }).slice(2); for (const c of [0, -0.4]) { for (let i = 0; i + 1 < o.length; i++) B.quad(F(o[i][0], o[i][1], c), F(o[i][0], 501.4, c), F(o[i + 1][0], 501.4, c), F(o[i + 1][0], o[i + 1][1], c), wall); for (const [x0, x1] of [[q(-3.05), q(-2.05)], [q(0.55), q(1.15)]]) B.quad(F(x0, base, c), F(x1, base, c), F(x1, 501.4, c), F(x0, 501.4, c), wall); } band(B, F, o, -0.4, 0, light, { closed: false, outward: false }); });
      for (const u of far ? [-2.85] : [-2.85, 0.85]) {
        const [x, z] = toWorld(u, sg * 1.9), t = u < 0 ? fl : 495.72; B.use(wallMat);
        if (!far) { obox(B, x, z, t, t + 0.4, 0.36, 0.36, 0.073, light); lathe(B, x, z, [[0.33, t + 0.4], [0.33, t + 0.48], [0.24, t + 0.6]], 12, light, { capTop: false }); }
        cyl(B, x, z, t + (far ? 0 : 0.5), base - 0.5, 0.22, 0.21, far ? 5 : 12, light, { cap: false }); if (!far) lathe(B, x, z, [[0.21, base - 0.52], [0.26, base - 0.46], [0.24, base - 0.4], [0.36, base - 0.12]], 12, light, { capTop: false });
        obox(B, x, z, base - 0.14, base, 0.4, 0.4, 0.073, light, { bottom: true });
      }
    }
    // steps: six rings, then the sill of the door
    B.use(wallMat);
    const st = rgb('#8b887e'), box = (x0, x1, w, y) => { const c = [[x0, -w], [x1, -w], [x1, w], [x0, w]].map(([u, q]) => [u, q]); B.quad(P(x0, y, -w), P(x0, y, w), P(x1, y, w), P(x1, y, -w), st); for (const [i, j] of [[3, 0], [0, 1], [2, 3]]) B.quad(P(c[i][0], y - 0.5, c[i][1]), P(c[j][0], y - 0.5, c[j][1]), P(c[j][0], y, c[j][1]), P(c[i][0], y, c[i][1]), rgb('#7b786e')); };
    const nS = far ? 0 : 6; for (let i = 0; i <= nS; i++) box(-5.05 + (far ? 2 : i * 0.36), u0, 5.15 - (far ? 1.8 : i * 0.36), far ? fl : 494.28 + i * 0.19); box(-1.35, u0, 2.0, 495.74);
  }

  { // ================================================================ tower
    const T = TOWER, louvre = (kit, m) => {
      const w = 0.98, g = 0.3, y0 = 522.75, y1 = 526.5;
      for (let i = -1; i <= 1; i++) kit.open({ s: m + i * (w + g), w, y0, y1, shape: 'pointed', glazing: 'louvre', depth: 0.65, seg: 10 });
      kit.deco((B2, W) => {
        if (far) return;
        B.use(wallMat); mould(W, m - 2.3, m + 2.3, y0 - 0.25, 0.2, 0.16, light);
        for (let i = -1; i <= 1; i++) { const o = (q) => openingOutline(m + i * (w + g), w, y0, y1, 'pointed', { seg: 10, grow: q }).slice(2); flatRing(B, W, o(0.02), o(0.16), 0.1, light, { closed: false }); band(B, W, o(0.16), 0, 0.1, light, { closed: false }); }
        for (const q of [-1.5, -0.5, 0.5, 1.5]) { const [x, , z] = W(m + q * (w + g), 0, 0.1); cyl(B, x, z, y0 - 0.05, y1 - 0.95, 0.09, 0.09, 8, light, { cap: false }); fbox(B, W, m + q * (w + g) - 0.14, m + q * (w + g) + 0.14, y1 - 0.95, y1 - 0.78, 0, 0.24, light); }
        mould(W, m - 2.4, m + 2.4, 526.75, 0.18, 0.16, light);
        for (let i = 0; i < 6; i++) { const c = m - 1.75 + i * 0.7; B.use('glass'); for (let k = 0; k < 4; k++) { const a = c + 0.13 * [1, 0, -1, 0][k], b = 527.42 + 0.13 * [0, 1, 0, -1][k]; fan(B, W, Array.from({ length: 6 }, (_, j) => [a + 0.12 * Math.cos((j * Math.PI) / 3), b + 0.12 * Math.sin((j * Math.PI) / 3)]), 0.012, rgb(DARK)); } }
      });
    };
    const set = { w: [T.u0, T.n, T.s, 37.25], e: [T.u1, T.n, T.s, 43.75], n: [T.n, T.u0, T.u1, -15.3], s: [T.s, T.u0, T.u1, -8.45] };
    const mid = { w: -11.95, e: -11.95, n: 40.5, s: 40.5 };
    for (const k of ['w', 'e', 'n', 's']) {
      const [at, a, b, up] = set[k], r = [sOf(k, a), sOf(k, b)].sort((x, y) => x - y), m = sOf(k, mid[k]), slits = k === 'n' ? [[513.4, 0.5]] : k === 's' ? [] : [[502.5, 0.35], [508.4, 0.35], [514.2, 0.35], [518.6, 0.35]];
      const W = side(k, at), U = side(k, up);
      wallOn(W, r[0], r[1], k === 's' ? 511 : GROUND - 1.5, 521.5, (kit) => {
        for (const [y, w] of slits) kit.open({ s: m + (k === 'e' ? 1.6 : 0), w, y0: y, y1: y + 1.3, shape: 'rect', glazing: 'void', depth: 0.45 });
        if (k === 'n') { kit.open({ s: m, w: 2.0, y0: 495.65, y1: 499.9, shape: 'pointed', glazing: 'door', depth: 0.4, seg: 10 }); clock(kit, W, m); }
      });
      B.use(wallMat); const d = Math.abs(at - up); B.quad(W(r[0], 521.5, 0), W(r[1], 521.5, 0), W(r[1], 521.5 + d + 0.2, -d), W(r[0], 521.5 + d + 0.2, -d), light);
      wallOn(U, r[0] + 0.5, r[1] - 0.5, 521.5, 528.0, (kit) => louvre(kit, m));
      plinth(W, r[0], r[1], k === 's' ? 511 : 495.4);
    }
    // north door: a deep pointed porch between the buttresses, under a gable with its finial
    const F = side('n', -19.15), D = 3.0, m = -40.45;
    wallOn(F, -42.75, -38.2, GROUND - 1, 504.9, (kit) => {
      kit.open({ s: m, w: 3.1, y0: 495.5, y1: 502.0, shape: 'pointed', glazing: 'none', depth: D, seg: 14 });
      kit.deco((B2, W) => {
        if (far) return;
        orders(W, m, 3.1, 495.5, 502.0, 3, 0.16); B.use(wallMat);
        for (const sg of [-1, 1]) { const e = (q, c) => [W(m + sg * 2.2, 501.0 + q, c), W(m, 505.35 + q * 1.4, c)], [a, b] = e(0, 0.24), [c2, d2] = e(0.22, 0.24), [e2, f2] = e(0.22, 0), quad = (...q) => (sg > 0 ? B.quad(...q, light) : B.quad(...q.reverse(), light)); quad(a, c2, d2, b); quad(c2, e2, f2, d2); }
        for (let k = 0; k < 4; k++) fan(B, W, Array.from({ length: 8 }, (_, j) => [m + 0.17 * [1, 0, -1, 0][k] + 0.17 * Math.cos((j * Math.PI) / 4), 503.35 + 0.17 * [0, 1, 0, -1][k] + 0.17 * Math.sin((j * Math.PI) / 4)]), 0.02, rgb(pal.wall, 0.55));
        const [x, , z] = W(m, 0, 0.05); obox(B, x, z, 505.3, 506.0, 0.16, 0.16, 0.073, light); lathe(B, x, z, [[0.14, 506.0], [0.34, 506.35], [0.16, 506.6], [0.28, 506.8], [0.05, 507.1]], 8, light);
        mould(W, -42.75, m - 1.95, 504.72, 0.2, 0.12, light); mould(W, m + 1.95, -38.2, 504.72, 0.2, 0.12, light);
      });
    });
    B.use(wallMat); { const o = openingOutline(m, 3.1, 495.5, 502.0, 'pointed', { seg: far ? 6 : 14 }); if (far) { B.use('paint'); fan(B, F, o, 0.04, rgb(DARK)); } }
    plane([[38.2, 503.6, -19.0], [42.75, 503.6, -19.0], [42.75, 503.6, -15.4], [38.2, 503.6, -15.4]], { mat: 'slate', col: '#6b6a66' });
    B.use(wallMat); B.quad(F(-38.2, 503.6, -0.35), F(-42.75, 503.6, -0.35), F(-42.75, 504.9, -0.35), F(-38.2, 504.9, -0.35), wall); B.quad(F(-42.75, 504.9, 0), F(-38.2, 504.9, 0), F(-38.2, 504.9, -0.35), F(-42.75, 504.9, -0.35), light);
    // the south-east corner next to the choir, under its stone slope
    stoneBox(LOW.stair, 511.85, { n: true, e: (kit) => { for (const [v, y] of [[8.9, 499], [8.9, 503.5], [8.9, 507.6]]) kit.open({ s: v, w: 0.32, y0: y, y1: y + 1.2, shape: 'rect', glazing: 'void', depth: 0.4 }); } });
    B.use(wallMat); B.quad(P(45.3, 513.35, -5.7), P(47.15, 511.85, -5.7), P(47.15, 511.85, -11.2), P(45.3, 513.35, -11.2), light); B.quad(P(44.2, 513.35, -11.05), P(45.3, 513.35, -11.05), P(46.9, 511.8, -11.05), P(44.2, 511.8, -11.05), wall); B.quad(P(44.2, 513.35, -5.7), P(45.3, 513.35, -5.7), P(45.3, 513.35, -11.05), P(44.2, 513.35, -11.05), light);
    // corners of the bell storey, turrets with copper caps
    for (const [u, v] of T.turrets) {
      const [x, z] = toWorld(u, v), seg = far ? 6 : 8; B.use(wallMat);
      cyl(B, x, z, 521.2, 527.9, 1.36, 1.3, seg, wall, { cap: false }); cyl(B, x, z, 527.9, 530.75, 1.02, 1.02, seg, light, { cap: false }); if (!far) { lathe(B, x, z, [[1.3, 527.9], [1.02, 528.6]], seg, light, { capTop: false }); lathe(B, x, z, [[1.02, 530.2], [1.2, 530.5], [1.2, 530.75]], seg, trim, { capTop: false });
        B.use('glass'); for (let i = 0; i < 8; i++) { const a = ((i + 0.5) * Math.PI) / 4, r = 1.02 * Math.cos(Math.PI / 8) + 0.012, tx = -Math.sin(a) * 0.09, tz = Math.cos(a) * 0.09, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r; if (i % 2 === 0) { const q = [[cx - tx, 529.0, cz - tz], [cx + tx, 529.0, cz + tz], [cx + tx, 530.0, cz + tz], [cx - tx, 530.0, cz - tz]]; B.quad(...q.reverse(), rgb(DARK)); } } }
      B.use('paint'); lathe(B, x, z, far ? [[1.38, 530.7], [0.8, 531.8], [0.03, 535.2]] : [[1.38, 530.7], [1.0, 531.35], [0.62, 532.7], [0.1, 534.7]], seg, rgb(COPPER)); if (!far) lathe(B, x, z, [[0.09, 534.6], [0.16, 534.9], [0.04, 535.15], [0.015, 536.25]], far ? 3 : 6, rgb(COPPER_D));
    }
    // copper roof round the foot of the spire, its boards under the eaves
    const c = [40.72, -12.25], E = 4.85, I = 2.45, sq = (h) => [[c[0] - h, c[1] - h], [c[0] + h, c[1] - h], [c[0] + h, c[1] + h], [c[0] - h, c[1] + h]], oe = sq(E), ie = sq(I), we = sq(3.4);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; plane([[oe[i][0], 528.12, oe[i][1]], [oe[j][0], 528.12, oe[j][1]], [ie[j][0], 530.0, ie[j][1]], [ie[i][0], 530.0, ie[i][1]]], { mat: 'paint', col: SHEET }); eaves([oe[i], oe[j]], [we[i], we[j]], 528.12); }
    plane(ie.map(([u, v]) => [u, 530.0, v]), { mat: 'paint', col: SHEET });
  }
  /** The great dial on the north face, painted on a stone panel, under its own little roof. */
  function clock(kit, W, m) {
    const y = 517.55, r = 1.42, h = 1.72;
    kit.deco(() => {
      B.use('paint'); const disc = (q, k) => Array.from({ length: k }, (_, i) => [m + q * Math.cos((i / k) * 2 * Math.PI), y + q * Math.sin((i / k) * 2 * Math.PI)]);
      fbox(B, W, m - h, m + h, y - h, y + h, 0, 0.05, rgb('#b9ab8c'));
      fan(B, W, disc(r, far ? 8 : 32), 0.065, rgb('#7d3a2b')); fan(B, W, disc(r * 0.66, far ? 6 : 28), 0.08, rgb('#cfc4a9')); if (far) return;
      fan(B, W, disc(0.24, 12), 0.09, rgb('#2c3b57'));
      const gold = rgb('#c9a54a'), bar = (a, r0, r1, w, c2, col) => { const ca = Math.sin(a), sa = Math.cos(a), Q = (q, g) => W(m + ca * q + sa * g, y + sa * q - ca * g, c2); B.quad(Q(r0, -w), Q(r1, -w), Q(r1, w), Q(r0, w), col); };
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 2 * Math.PI; for (const g of [-0.05, 0.05]) bar(a + g, r * 0.74, r * 0.93, 0.025, 0.075, rgb('#e6dcc2')); bar(a, 0.3, 0.52, 0.02, 0.09, rgb('#6b5a40')); }
      flatRing(B, W, disc(r * 0.66, 28), disc(r * 0.69, 28), 0.09, gold); flatRing(B, W, disc(r * 0.97, 28), disc(r * 1.01, 28), 0.09, gold);
      for (const g of [-1, 1]) { fbox(B, W, m + g * h - 0.06, m + g * h + 0.06, y - h, y + h, 0, 0.08, rgb('#8d8069')); fbox(B, W, m - h, m + h, y + g * h - 0.06, y + g * h + 0.06, 0, 0.08, rgb('#8d8069')); }
      bar(2.05, -0.3, 0.85, 0.05, 0.13, gold); bar(0.02, -0.35, 1.25, 0.035, 0.15, gold);   // ten to four, about: the hands of the photo
    });
    const g = 2.25; plane([[-m - g, 521.15, -15.3], [-m + g, 521.15, -15.3], [-m + g, 519.95, -17.4], [-m - g, 519.95, -17.4]], { mat: 'paint', col: SHEET });
    eaves([[-m + g, -17.4], [-m - g, -17.4]], [[-m + g, -15.5], [-m - g, -15.5]], 519.95, { gutter: false });
    if (far) return; B.use('paint'); for (const sg of [-1, 1]) for (const q of [-0.07, 0.07]) B.quad(W(m + sg * 2.0 + q, 518.2, 0), W(m + sg * 2.0 + q, 518.4, 0), W(m + sg * 2.0 + q, 519.75, 1.55), W(m + sg * 2.0 + q, 519.5, 1.55), wood);
  }
}
