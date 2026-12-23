// Special pieces placed by the pipeline (Node-safe): the church spire and corner turrets, the tower platform,
// chimneys (Poste stone stacks, UBS brick), copper ridge cresting, the BCV dome.
import { cyl, lathe, obox, rgb } from './geom.js';

const COPPER = '#6f9e8b'; // verdigris (patina) albedo
const COPPER_D = '#5b8676';

/** Octagonal pyramid (or cone) with smooth-ish facets: n sides, base radius r at y0, apex y1. */
function pyramid(B, x, z, y0, y1, r, n, col, rot = Math.PI / 8) {
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2, b = rot + ((i + 1) / n) * Math.PI * 2;
    B.tri([x + r * Math.cos(b), y0, z + r * Math.sin(b)], [x + r * Math.cos(a), y0, z + r * Math.sin(a)], [x, y1, z], col);
  }
}

/** Spire: octagonal copper pyramid with its standing seams (ribs), a gabled lucarne on 4 faces, finial and cock. */
function spire(B, ex, env) {
  const { x, z, y0, y1, r } = ex;
  const lod = env.lod;
  B.use('paint');
  const c = rgb(COPPER), cd = rgb(COPPER_D);
  // a short octagonal drum in stone, then the copper pyramid
  B.use(env.wallMat);
  cyl(B, x, z, y0 - 0.6, y0 + 0.4, r * 1.04, r * 1.04, 8, rgb(env.pal.wall));
  B.use('paint');
  pyramid(B, x, z, y0 + 0.4, y1, r, 8, c);
  if (lod !== 'far') {
    // seams on the arrises (slightly darker, raised)
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
      const px = x + r * Math.cos(a), pz = z + r * Math.sin(a);
      const tx = -Math.sin(a) * 0.05, tz = Math.cos(a) * 0.05;
      B.quad([px - tx, y0 + 0.4, pz - tz], [px + tx, y0 + 0.4, pz + tz], [x + tx * 0.2, y1, z + tz * 0.2], [x - tx * 0.2, y1, z - tz * 0.2], cd);
    }
    // four small lucarnes (gabled copper dormers) a third up on the cardinal faces
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + (ex.rot ?? 0);
      const t = 0.28, yl = y0 + 0.4 + (y1 - y0) * t, rr = r * (1 - t) * Math.cos(Math.PI / 8);
      const cx = x + Math.cos(a) * (rr + 0.2), cz = z + Math.sin(a) * (rr + 0.2);
      obox(B, cx, cz, yl, yl + 0.9, 0.5, 0.35, a, c);
      const nx = Math.cos(a), nz = Math.sin(a), sx = -nz, sz = nx;
      const P = (s, y, o) => [cx + sx * s + nx * o, y, cz + sz * s + nz * o];
      for (const sg of [-1, 1]) B.quad(P(sg * 0.42, yl + 0.9, 0.55), P(0, yl + 1.45, 0.55), P(0, yl + 1.45, -0.7), P(sg * 0.42, yl + 0.9, -0.7), c);
      B.tri(P(-0.42, yl + 0.9, 0.36), P(0.42, yl + 0.9, 0.36), P(0, yl + 1.42, 0.36), c);
      B.use('glass');
      B.quad(P(-0.2, yl + 0.2, 0.37), P(0.2, yl + 0.2, 0.37), P(0.2, yl + 0.8, 0.37), P(-0.2, yl + 0.8, 0.37), rgb('#1a1a1a'));
      B.use('paint');
    }
  }
  // finial: ball, rod, cross-arm and the cockerel (gilded)
  const gold = rgb('#a8843a');
  lathe(B, x, z, [[0.12, y1 - 0.3], [0.25, y1 + 0.05], [0.12, y1 + 0.3], [0.05, y1 + 0.35]], 8, gold);
  cyl(B, x, z, y1 + 0.3, y1 + 2.9, 0.035, 0.03, 6, rgb('#2c2c2a'));
  if (lod !== 'far') {
    obox(B, x, z, y1 + 2.0, y1 + 2.06, 0.45, 0.025, 0.3, rgb('#2c2c2a'));
    // cockerel: body + tail + head as small boxes
    obox(B, x, z, y1 + 2.9, y1 + 3.3, 0.32, 0.03, 0.3, gold);
    obox(B, x + 0.22 * Math.cos(0.3), z + 0.22 * Math.sin(0.3), y1 + 3.2, y1 + 3.6, 0.1, 0.03, 0.3, gold);
    obox(B, x - 0.25 * Math.cos(0.3), z - 0.25 * Math.sin(0.3), y1 + 3.0, y1 + 3.75, 0.13, 0.03, 0.3, gold);
  }
}

/** Corner turret: octagonal stone body with slit windows, moulded top, copper cone, small finial. */
function turret(B, ex, env) {
  const { x, z, y0, yb, y1, r } = ex;
  B.use(env.wallMat);
  const st = rgb(env.pal.wall, 1.02);
  // corbelled base (inverted cone) + body
  cyl(B, x, z, y0 - 0.8, y0, r * 0.55, r, 8, st, { cap: false });
  cyl(B, x, z, y0, yb, r, r, 8, st, { cap: false });
  cyl(B, x, z, yb, yb + 0.18, r * 1.12, r * 1.12, 8, st);
  if (env.lod !== 'far') {
    B.use('glass');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + (ex.rot ?? 0);
      const rr = r * Math.cos(Math.PI / 8) + 0.01;
      const cx = x + Math.cos(a) * rr, cz = z + Math.sin(a) * rr, sx = -Math.sin(a) * 0.09, sz = Math.cos(a) * 0.09;
      const ya = y0 + (yb - y0) * 0.3, yc = y0 + (yb - y0) * 0.8;
      B.quad([cx - sx, ya, cz - sz], [cx + sx, ya, cz + sz], [cx + sx, yc, cz + sz], [cx - sx, yc, cz - sz], rgb('#141414'));
    }
  }
  B.use('paint');
  pyramid(B, x, z, yb + 0.18, y1, r * 1.12, 8, rgb(COPPER));
  lathe(B, x, z, [[0.07, y1 - 0.1], [0.12, y1 + 0.1], [0.03, y1 + 0.3], [0.015, y1 + 0.9]], 6, rgb('#8c7a45'));
}

/** Flat cap (stone platform / parapet floor) over a polygon at y. */
function platform(B, ex, env) {
  B.use(env.wallMat);
  const p = ex.poly, y = ex.y;
  const col = rgb(env.pal.wall, 0.9);
  for (let i = 1; i + 1 < p.length; i++) B.tri([p[0][0], y, p[0][1]], [p[i + 1][0], y, p[i + 1][1]], [p[i][0], y, p[i][1]], col);
  // parapet wall on the platform edge
  if (ex.parapet) {
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      const h = ex.parapet;
      B.quad([a[0], y, a[1]], [b[0], y, b[1]], [b[0], y + h, b[1]], [a[0], y + h, a[1]], col);
    }
  }
}

/** Chimney stack: stone (Poste: tall, panelled, corniced) or brick (UBS). */
function chimney(B, ex, env) {
  const { x, z, y0, y1, w, d, h = 0 } = ex;
  if (ex.style === 'brick') {
    B.use('paint');
    const bc = rgb('#8a4a3a');
    obox(B, x, z, y0, y1, w / 2, d / 2, h, bc);
    obox(B, x, z, y1, y1 + 0.18, w / 2 + 0.08, d / 2 + 0.08, h, rgb('#7a7068'));
    return;
  }
  B.use(env.wallMat);
  const col = rgb(env.pal.wall, 1.02);
  obox(B, x, z, y0, y1 - 1.6, w / 2, d / 2, h, col);
  if (env.lod !== 'far') {
    // base band, panel recess lines, top cornice block and cap
    obox(B, x, z, y0 + 1.2, y0 + 1.5, w / 2 + 0.12, d / 2 + 0.12, h, col);
    obox(B, x, z, y1 - 2.4, y1 - 2.15, w / 2 + 0.1, d / 2 + 0.1, h, col);
  }
  obox(B, x, z, y1 - 1.6, y1 - 0.5, w / 2 + 0.06, d / 2 + 0.06, h, col);
  obox(B, x, z, y1 - 0.5, y1 - 0.25, w / 2 + 0.22, d / 2 + 0.22, h, col);
  obox(B, x, z, y1 - 0.25, y1, w / 2 + 0.1, d / 2 + 0.1, h, col);
  B.use('paint');
  for (const sg of [-1, 1]) {
    const c = Math.cos(h), s = Math.sin(h);
    const o = sg * w * 0.22;
    cyl(B, x + o * c, z + o * s, y1, y1 + 0.5, 0.14, 0.14, 6, rgb('#5d5650'), { cap: true });
  }
}

/** Copper ridge flashing / cresting along a polyline of [x, y, z]. */
function cresting(B, ex, env) {
  B.use('paint');
  const col = rgb(COPPER);
  const p = ex.pts;
  const hh = ex.h ?? 0.35;
  for (let i = 0; i + 1 < p.length; i++) {
    const a = p[i], b = p[i + 1];
    const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L * 0.12, nz = dx / L * 0.12;
    B.quad([a[0] - nx, a[1] - 0.05, a[2] - nz], [b[0] - nx, b[1] - 0.05, b[2] - nz], [b[0], b[1] + 0.12, b[2]], [a[0], a[1] + 0.12, a[2]], col);
    B.quad([b[0] + nx, b[1] - 0.05, b[2] + nz], [a[0] + nx, a[1] - 0.05, a[2] + nz], [a[0], a[1] + 0.12, a[2]], [b[0], b[1] + 0.12, b[2]], col);
    if (env.lod !== 'far' && ex.cresting) {
      // ornamental cresting: thin vertical fleurons every 0.6 m
      const n = Math.floor(L / 0.6);
      for (let k = 0; k <= n; k++) {
        const t = k / Math.max(1, n);
        const x = a[0] + dx * t, z = a[2] + dz * t, y = a[1] + (b[1] - a[1]) * t + 0.1;
        B.quad([x - dx / L * 0.06, y, z - dz / L * 0.06], [x + dx / L * 0.06, y, z + dz / L * 0.06], [x, y + hh, z], [x, y + hh, z], rgb('#3a3d3c'));
      }
    }
  }
}

/** Low slate dome with a copper lantern (BCV, behind the centre pediment). */
function dome(B, ex, env) {
  const { x, z, y0, r, h } = ex;
  B.use('slate');
  const prof = [];
  for (let i = 0; i <= 6; i++) { const t = (i / 6) * Math.PI / 2; prof.push([r * Math.cos(t) + 0.01, y0 + h * Math.sin(t)]); }
  lathe(B, x, z, prof, env.lod === 'far' ? 10 : 20, rgb(env.pal.roof), { capTop: false });
  B.use('paint');
  cyl(B, x, z, y0 + h - 0.05, y0 + h + 0.9, r * 0.22, r * 0.2, 10, rgb(COPPER));
  pyramid(B, x, z, y0 + h + 0.9, y0 + h + 1.8, r * 0.24, 8, rgb(COPPER));
}

/** Ceiling of a building passage (four [x, y, z] corners), seen from below; drawn both ways (4 triangles). */
function soffit(B, ex, env) {
  B.use(env.wallMat);
  const [a, b, c, d] = ex.pts, col = rgb(env.pal.reveal, 0.82);
  B.quad(a, b, c, d, col);
  B.quad(a, d, c, b, col);
}

export const EXTRAS = { spire, turret, platform, chimney, cresting, dome, soffit };
