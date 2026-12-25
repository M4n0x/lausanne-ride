// Hero model builders (Node-safe; return triangle soups, see geom.js). index.js turns them into meshes.
// The covered stairs: escaliers.js.
import { Builder, rgb, cyl, obox } from './geom.js';
import { parapetPoints, PARAPET_H } from './parapets.js';
import { strut } from './escaliers.js';
import { buildJusticeFigure } from './justice.js';
import { skin } from '../hero-palud/sculpt.js';

const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ------------------------------------------------------------------ terrace parapets
// Weathered molasse of the cathedral terrace and the Esplanade du Château (the church itself: cathedral.js).
const K = { stone: '#a59c83', cap: '#988f78' };

/** Terrace parapet: coursed molasse wall from below the drop to 0.95 m above the terrace, moulded coping. */
function parapet(B, p) {
  const P = parapetPoints(p);
  const T = 0.22;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const ya = a.y + PARAPET_H, yb = b.y + PARAPET_H, ba = a.low - 0.35, bb = b.low - 0.35;
    const c = (q, s, y) => [q.x + nx * s, y, q.z + nz * s];
    B.use('ashlar');
    B.hexa([c(a, -T, ba), c(b, -T, bb), c(b, T, bb), c(a, T, ba), c(a, -T, ya - 0.12), c(b, -T, yb - 0.12), c(b, T, yb - 0.12), c(a, T, ya - 0.12)], rgb(K.stone, 0.95 + 0.06 * hash(i)));
    B.use('molasse');
    B.hexa([c(a, -T - 0.05, ya - 0.12), c(b, -T - 0.05, yb - 0.12), c(b, T + 0.05, yb - 0.12), c(a, T + 0.05, ya - 0.12), c(a, -T, ya), c(b, -T, yb), c(b, T, yb), c(a, T, ya)], rgb(K.cap), { bottom: true });
  }
}

export function buildParapets(parapets = []) {
  const B = new Builder('ashlar');
  for (const p of parapets) parapet(B, p);
  return { builder: B, count: parapets.length };
}

// ------------------------------------------------------------------ Fontaine de la Justice
// After the photos (palud-1/2): a low octagonal basin of weathered grey stone on a round paved platform, a bed of
// red geraniums round the grey stone pillar, four wrought-iron arms with spouts, then the painted column and the painted Justice (justice.js).
const J = {
  plat: '#9b968b', kerb: '#a8a397', plinth: '#77736a', basin: '#8e8a7f', rim: '#a19c90', water: '#1b2426',
  pillar: '#a29d91', iron: '#1f1d1b', soil: '#3a2e24', leaf: '#33502a', leafB: '#40602f',
  bloom: ['#b3141c', '#c4212a', '#9e1119', '#c8333a'],
goldD: '#9c7a32',
};
const FOUNTAIN_HEADING = 1.4 + Math.PI; // Justice looks west, to the town hall (w19: see justice.js; she stood the wrong way round)

/** Fountain base height: same rule as the props layer (highest ground under the basin, at most +0.3). */
export function fountainBase(f, hf) {
  let y = hf.getHeight(f.x, f.z);
  const r = f.r;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) y = Math.max(y, Math.min(y + 0.3, hf.getHeight(f.x + dx * r, f.z + dz * r)));
  return y;
}

/** Thin square rod from a to b (half thickness r). */
function rod(B, a, b, r, col) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
  let sx = -dz, sy = 0, sz = dx;
  if (Math.hypot(sx, sz) < 1e-3 * l) { sx = 1; sz = 0; }
  const sl = Math.hypot(sx, sy, sz);
  strut(B, a, b, [sx / sl, sy / sl, sz / sl], r, r, col);
}

/** Small octahedron (a geranium bloom cluster). */
function blob(B, x, y, z, r, col) {
  const P = [[x + r, y, z], [x, y, z + r], [x - r, y, z], [x, y, z - r]];
  const T = [x, y + r * 0.8, z], D = [x, y - r * 0.6, z];
  for (let i = 0; i < 4; i++) { const p = P[i], q = P[(i + 1) % 4]; B.tri(p, q, T, col); B.tri(q, p, D, col); }
}

/**
 * Water jet: a thin tube along a parabola from p0 (horizontal direction d, horizontal speed v m/s) down to the
 * water at yEnd. UV v runs along the stream (the water material scrolls it), u around.
 */
function jet(B, p0, d, v, yEnd) {
  const g = 9.81, drop = p0[1] - yEnd, T = Math.sqrt((2 * Math.max(0.05, drop)) / g), n = 10, m = 6;
  const uv = new Map();
  const ring = [];
  let len = 0, prev = null;
  for (let i = 0; i <= n; i++) {
    const t = (T * i) / n, cx = p0[0] + d[0] * v * t, cz = p0[2] + d[1] * v * t, cy = p0[1] - 0.5 * g * t * t;
    if (prev) len += Math.hypot(cx - prev[0], cy - prev[1], cz - prev[2]);
    prev = [cx, cy, cz];
    const r = 0.022 + 0.012 * (i / n); // the stream thickens as it falls
    const pts = [];
    for (let k = 0; k < m; k++) {
      const a = (k / m) * Math.PI * 2;
      const q = [cx - d[1] * Math.cos(a) * r, cy + Math.sin(a) * r, cz + d[0] * Math.cos(a) * r];
      uv.set(q, [k / m, len * 2]);
      pts.push(q);
    }
    ring.push(pts);
  }
  B.uvp = (q) => uv.get(q) ?? [0, 0];
  for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
    const k2 = (k + 1) % m;
    B.quad(ring[i][k], ring[i][k2], ring[i + 1][k2], ring[i + 1][k], rgb('#c4d6da'));
  }
  B.uvp = null;
}

export function buildFountain(f, hf) {
  const B = new Builder('stone');
  const { x, z } = f;
  const R = f.r, N = 8;
  const hd = FOUNTAIN_HEADING;
  // The square slopes ~10 % and the heightfield carries a LiDAR hump under the basin. The basin stands on a
  // low octagonal stone plinth only 0.3 m wider than the basin, its top level with the paving on the uphill
  // side; where the paving falls away by more than ~0.25 m one octagonal step takes up the rest.
  const ringH = (r) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2, g = hf.getHeight(x + Math.cos(t) * r, z + Math.sin(t) * r); lo = Math.min(lo, g); hi = Math.max(hi, g); } return [lo, hi]; };
  const RP = R + 0.3, RS = R + 0.62;
  const [, high] = ringH(RP + 0.1);
  const [low] = ringH(RS + 0.1);
  const yp = high + 0.04, y = yp;
  // ---- octagonal basin, one face towards Justice's front
  const poly = (r) => { const p = []; for (let i = 0; i < N; i++) { const t = hd - Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / N; p.push([x + r * Math.cos(t), z + r * Math.sin(t)]); } return p; };
  const ring8 = (rIn, rOut, y0, y1, col, top = col) => {
    const a = poly(rOut), b = rIn > 0 ? poly(rIn) : null;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      B.quad([a[j][0], y0, a[j][1]], [a[i][0], y0, a[i][1]], [a[i][0], y1, a[i][1]], [a[j][0], y1, a[j][1]], col);
      if (b) {
        B.quad([b[i][0], y0, b[i][1]], [b[j][0], y0, b[j][1]], [b[j][0], y1, b[j][1]], [b[i][0], y1, b[i][1]], col);
        B.quad([a[i][0], y1, a[i][1]], [b[i][0], y1, b[i][1]], [b[j][0], y1, b[j][1]], [a[j][0], y1, a[j][1]], top);
      }
    }
  };
  const slab = (r, y0, y1, col, top) => {
    ring8(0, r, y0, y1, col);
    const a = poly(r);
    for (let i = 1; i + 1 < N; i++) B.tri([a[0][0], y1, a[0][1]], [a[i + 1][0], y1, a[i + 1][1]], [a[i][0], y1, a[i][1]], top);
  };
  if (yp - low > 0.25) slab(RS, low - 0.4, (yp + low) / 2, rgb(J.kerb, 0.97), rgb(J.plat, 0.98));
  slab(RP, low - 0.4, yp, rgb(J.kerb), rgb(J.plat));
  const yw = yp + 0.5, yr = yp + 0.62, yt = yp + 0.74;
  ring8(R - 0.2, R + 0.07, yp - 0.05, yp + 0.16, rgb(J.plinth));           // plinth
  ring8(R - 0.2, R, yp + 0.16, yr, rgb(J.basin));                          // wall
  ring8(R - 0.26, R + 0.05, yr, yt, rgb(J.rim), rgb(J.rim, 1.04));          // rim slab
  // corner pilasters (slightly proud strips at each corner of the wall)
  const corners = poly(R + 0.025);
  for (let i = 0; i < N; i++) obox(B, corners[i][0], corners[i][1], yp + 0.16, yr, 0.09, 0.05, hd - Math.PI / 2 + ((i + 0.5) * Math.PI * 2) / N, rgb(J.basin, 0.92));
  B.use('glass');
  const w = poly(R - 0.2);
  for (let i = 0; i < N; i++) { const j = (i + 1) % N; B.tri([x, yw, z], [w[j][0], yw, w[j][1]], [w[i][0], yw, w[i][1]], rgb(J.water)); }
  // ---- geranium bed round the pillar (summer)
  B.use('stone');
  const rb0 = 0.42, rb1 = 1.5;
  cyl(B, x, z, yw - 0.1, yw + 0.22, rb1, rb1, 28, rgb(J.basin, 0.95), { cap: false });
  B.use('paint');
  const seg = 28;
  for (let i = 0; i < seg; i++) {
    const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2;
    const p = (r, t, yy) => [x + r * Math.cos(t), yy, z + r * Math.sin(t)];
    B.quad(p(rb1, t1, yw + 0.24), p(rb1, t0, yw + 0.24), p((rb0 + rb1) / 2, t0, yw + 0.5), p((rb0 + rb1) / 2, t1, yw + 0.5), rgb(i % 2 ? J.leaf : J.leafB));
    B.quad(p((rb0 + rb1) / 2, t1, yw + 0.5), p((rb0 + rb1) / 2, t0, yw + 0.5), p(rb0, t0, yw + 0.4), p(rb0, t1, yw + 0.4), rgb(i % 2 ? J.leafB : J.leaf));
  }
  let k = 0;
  for (let r = rb0 + 0.08; r < rb1 - 0.04; r += 0.15) {
    const n = Math.floor((2 * Math.PI * r) / 0.15);
    for (let i = 0; i < n; i++) {
      const t = ((i + hash(k) * 0.6) / n) * Math.PI * 2, rr = r + (hash(k + 3) - 0.5) * 0.08;
      const mound = yw + 0.24 + 0.26 * (1 - Math.abs((rr - (rb0 + rb1) / 2) / ((rb1 - rb0) / 2)));
      blob(B, x + rr * Math.cos(t), mound + 0.03 + hash(k + 5) * 0.12, z + rr * Math.sin(t), 0.055 + 0.04 * hash(k + 7), rgb(J.bloom[k % 4], 0.9 + 0.2 * hash(k + 9)));
      k++;
    }
  }
  // ---- grey stone pillar
  B.use('stone');
  const y0 = yw - 0.1, yc = yp + 2.13;     // (the photo square to the basin: the column begins 1.4 m over the rim)
  cyl(B, x, z, y0, y0 + 0.62, 0.37, 0.35, 8, rgb(J.pillar, 0.95));
  cyl(B, x, z, y0 + 0.62, y0 + 0.72, 0.35, 0.27, 24, rgb(J.pillar));
  const flute = [y0 + 0.72, yc - 0.12].map((h) => Array.from({ length: 48 }, (_, i) => { const t = (i / 48) * Math.PI * 2, q = i % 6 < 2 ? 0.262 : 0.24; return [x + q * Math.cos(t), h, z + q * Math.sin(t)]; }));
  skin(B, (...p) => p, flute, rgb(J.pillar, 1.02), { cap: false });
  cyl(B, x, z, yc - 0.12, yc, 0.262, 0.275, 24, rgb(J.pillar, 1.03));
  // ---- wrought-iron arms with scrolls and spouts (four, diagonal to her front)
  B.use('paint');
  const iron = rgb(J.iron);
  for (let q = 0; q < 4; q++) {
    const t = hd - Math.PI / 2 + Math.PI / 4 + (q * Math.PI) / 2, c = Math.cos(t), s = Math.sin(t);
    const P = (r, yy) => [x + c * r, yy, z + s * r];
    const ya = yp + 1.6;
    rod(B, P(0.24, ya), P(1.55, ya), 0.022, iron);
    rod(B, P(0.24, ya + 0.46), P(1.0, ya + 0.02), 0.018, iron); // stay
    // scroll at the end and a smaller one under the bar
    for (const [rc, yc0, sc, turns] of [[1.38, ya + 0.17, 0.17, 1.6], [0.75, ya - 0.13, 0.12, 1.3]]) {
      let prev = null;
      for (let i = 0; i <= 14; i++) {
        const u = (i / 14) * turns * Math.PI * 2, rad = sc * (1 - (i / 14) * 0.75);
        const pt = P(rc + Math.sin(u) * rad, yc0 - Math.cos(u) * rad);
        if (prev) rod(B, prev, pt, 0.016, iron);
        prev = pt;
      }
    }
    // bronze spout along the arm, its mouth turned down over the water, and the arcing jet (animated water)
    const ys = yp + 1.42;
    rod(B, P(0.28, ys), P(1.62, ys), 0.028, rgb(J.goldD));
    rod(B, P(1.62, ys + 0.02), P(1.7, ys - 0.1), 0.03, rgb(J.goldD));
    B.use('water');
    jet(B, P(1.72, ys - 0.12), [c, s], 0.75, yw);
    B.use('paint');
  }
  // ---- painted column and the figure (justice.js)
  buildJusticeFigure(B, x, z, yc, hd);
  B.use('stone');
  return { builder: B, y };
}
