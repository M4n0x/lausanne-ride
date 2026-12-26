// Special pieces placed by the pipeline (Node-safe): the church spire (the rest of the church: church.js),
// chimneys (Poste stone stacks, UBS brick), copper ridge cresting, the BCV dome.
import { cyl, lathe, obox, rgb } from './geom.js';

const COPPER = '#688c7e'; // verdigris (patina) albedo
const COPPER_D = '#557669';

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
    // the spire of the church is plain; dark hatches between its seams (photos)
    B.use('glass');
    for (let i = 0; i < 8; i++) {
      const t0 = i % 2 ? 0.05 : 0.42, a0 = Math.PI / 8 + (i / 8) * Math.PI * 2, a1 = a0 + Math.PI / 4, P = (a, q, f) => { const k = r * (1 - q) + 0.015, m = [Math.cos(a0) + (Math.cos(a1) - Math.cos(a0)) * f, Math.sin(a0) + (Math.sin(a1) - Math.sin(a0)) * f]; void a; return [x + m[0] * k, y0 + 0.4 + (y1 - y0 - 0.4) * q, z + m[1] * k]; };
      B.quad(P(0, t0, 0.92), P(0, t0, 0.08), P(0, t0 + 0.035, 0.08), P(0, t0 + 0.035, 0.92), rgb('#1d211f'));
    }
    B.use('paint');
  }
  // finial: ball, rod, cross-arm and the cockerel (gilded)
  const gold = rgb('#a8843a'), yb = ex.ball, yc = ex.top - 0.85;    // (w19: ball and cock as high as the laser has them)
  cyl(B, x, z, y1 - 0.4, yc, 0.05, 0.03, 6, rgb('#2c2c2a'));
  lathe(B, x, z, [[0.05, yb - 0.36], [0.24, yb - 0.24], [0.34, yb], [0.24, yb + 0.24], [0.05, yb + 0.36]], 8, gold);
  if (lod !== 'far') {
    obox(B, x, z, yc - 0.9, yc - 0.84, 0.45, 0.025, 0.3, rgb('#2c2c2a'));
    // cockerel: body + tail + head as small boxes
    obox(B, x, z, yc, yc + 0.4, 0.32, 0.03, 0.3, gold);
    obox(B, x + 0.22 * Math.cos(0.3), z + 0.22 * Math.sin(0.3), yc + 0.3, yc + 0.7, 0.1, 0.03, 0.3, gold);
    obox(B, x - 0.25 * Math.cos(0.3), z - 0.25 * Math.sin(0.3), yc + 0.1, yc + 0.85, 0.13, 0.03, 0.3, gold);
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

/** Fence of a building site along p [[x, z], …]: posts, two rails and wires; it stands where the outline of the house stops riders. */
function siteFence(B, ex, env) {
  if (env.lod === 'far') return;
  const { p, y, h = 2 } = ex, col = rgb('#8b9093');
  B.use('paint');
  for (let i = 0; i + 1 < p.length; i++) {
    const [a, b] = [p[i], p[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dir = Math.atan2(b[1] - a[1], b[0] - a[0]), n = Math.max(1, Math.round(L / 3.4));
    for (let k = 0; k <= n; k++) obox(B, a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, y, y + h, 0.025, 0.025, dir, col);
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (const [v, t] of [[0.12, 0.02], [h - 0.04, 0.02], ...[0.45, 0.78, 1.11, 1.44].map((q) => [(q * h) / 2 + 0.05, 0.006])]) obox(B, m[0], m[1], y + v - t, y + v + t, L / 2, t, dir, col);
  }
}

export const EXTRAS = { siteFence, spire, chimney, cresting, dome, soffit };
