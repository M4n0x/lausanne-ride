// Facade styles of the Place Saint-François palaces (Node-safe). A style function gets a facet kit (openings to
// cut, decorations to draw after the wall) and its parameters from the pipeline (stfrancois.json → facet.style).
// Heights are relative to the building's ground floor level `g` (bd.ground), lengths in metres; `s` runs to the
// right when facing the wall. Measured on the reference photos (reports/hero-stfrancois/README.md).
import { moulding, fbox, lathe, cyl, openingOutline, flatRing, band, rgb, hash } from './geom.js';
import { makeCoverage } from './wall.js';
import { churchStyles } from './church.js';

// ------------------------------------------------------------------ profiles: [[c (out), dy (up)], …]
export const PROF = {
  plinth: [[0.14, 0], [0.14, 0.75], [0.06, 0.85], [0.0, 0.9]],
  string: [[0, 0], [0.1, 0.02], [0.14, 0.12], [0.14, 0.42], [0.2, 0.5], [0.2, 0.58]],
  sill: [[0, 0], [0.07, 0.0], [0.09, 0.08], [0.09, 0.16]],
  thin: [[0, 0], [0.06, 0.02], [0.08, 0.1], [0.08, 0.2]],
  architrave: [[0, 0], [0.12, 0], [0.12, 0.22], [0.16, 0.26], [0.16, 0.48]],
  cornice: [[0, 0], [0.1, 0.02], [0.16, 0.12], [0.22, 0.3], [0.62, 0.42], [0.86, 0.5], [0.9, 0.62], [1.02, 0.8], [1.08, 0.98], [1.08, 1.12]],
  corniceS: [[0, 0], [0.08, 0.02], [0.12, 0.1], [0.18, 0.22], [0.48, 0.3], [0.6, 0.36], [0.62, 0.46], [0.7, 0.6], [0.72, 0.7]],
  hood: [[0, 0], [0.08, 0.02], [0.14, 0.1], [0.24, 0.18], [0.26, 0.26]],
  eave: [[0, 0], [0.12, 0.05], [0.3, 0.14], [0.45, 0.2], [0.48, 0.28]],
};
const lift = (prof, y) => prof.map(([c, dy]) => [c, y + dy]);

/** Facet kit: geometry helpers bound to one wall facet. */
export function facetKit(B, W, f, tris, env) {
  const cov = makeCoverage(tris);
  const g = env.bd.ground;
  const kit = {
    f, W, cov, g, openings: [], decos: [], env,
    s0: f.s[0], s1: f.s[1], top: f.y[1], len: f.s[1] - f.s[0],
    stone: rgb(env.pal.wall), dark: rgb(env.pal.reveal),
    /** Add an opening if the wall covers it (with a margin). y in absolute metres. */
    open(o, pad = 0.12) {
      if (!cov.rect(o.s - o.w / 2 - pad, o.s + o.w / 2 + pad, o.y0 - 0.02, o.y1 + pad)) return false;
      kit.openings.push(o);
      return true;
    },
    deco(fn) { kit.decos.push(fn); },
    /** Covered s-intervals at height y (0.25 m scan). */
    spans(y, a = kit.s0, b = kit.s1) {
      const out = [];
      let cur = null;
      for (let s = a; s <= b + 1e-6; s += 0.25) {
        const ins = cov.inside(Math.min(s, b - 0.01), y);
        if (ins && !cur) cur = [s, s];
        if (ins) cur[1] = Math.min(b, s + 0.25);
        if (!ins && cur) { out.push(cur); cur = null; }
      }
      if (cur) out.push(cur);
      return out.filter(([p, q]) => q - p > 0.3);
    },
    /** Horizontal moulding along every covered span at absolute height y (ends wrap the corners by `wrap`). */
    mould(y, prof, { col = kit.stone, mat = null, a = kit.s0, b = kit.s1, wrap = null, far = false, probe = 0.1 } = {}) {
      const spans = kit.spans(y + probe, a, b);
      const w = wrap ?? Math.max(...prof.map((p) => p[0]));
      kit.deco((B, W, lod) => {
        if (lod === 'far' && !far) return;
        B.use(mat ?? env.wallMat);
        for (const [p, q] of spans) moulding(B, W, p - (p <= kit.s0 + 0.3 ? w : 0), q + (q >= kit.s1 - 0.3 ? w : 0), lift(prof, y), col);
      });
    },
    /** Contact shadow on the wall under a projecting ledge: a strip h high below y, darkest at the top. */
    under(y, h, { a = kit.s0, b = kit.s1, k = 0.5, c = 0.012 } = {}) {
      const spans = kit.spans(y - 0.1, a, b).filter(([p, q]) => cov.inside((p + q) / 2, y - h));
      kit.deco((B, W, lod) => {
        if (lod === 'far') return;
        B.use(env.wallMat);
        B.vm = (p) => 1 - k * Math.max(0, 1 - (y - p[1]) / h);
        for (const [p, q] of spans) for (const t of [0, 0.4]) {
          const y1 = y - h * t, y0 = t ? y - h : y - h * 0.4;
          B.quad(W(p, y0, c), W(q, y0, c), W(q, y1, c), W(p, y1, c), kit.stone);
        }
        B.vm = null;
      });
    },
    box(s0, s1, y0, y1, c0, c1, { col = kit.stone, mat = null, far = false } = {}) {
      if (!cov.inside((s0 + s1) / 2, (y0 + y1) / 2)) return;
      kit.deco((B, W, lod) => { if (lod === 'far' && !far) return; B.use(mat ?? env.wallMat); fbox(B, W, s0, s1, y0, y1, c0, c1, col); });
    },
    /** Banded rustication: courses protruding 4.5 cm with chamfered joints, between s a..b and y0..y1, around the openings. */
    rustic(a, b, y0, y1, { course = 0.5, col = kit.stone } = {}) {
      kit.deco((B, W, lod) => {
        if (lod === 'far') return;
        B.use(env.wallMat);
        for (let y = y0, k = 0; y < y1 - 0.1; y += course, k++) {
          const yt = Math.min(y1, y + course);
          const ym = (y + yt) / 2;
          // cut out openings crossing this course
          const cuts = kit.openings.filter((o) => o.y0 < yt && o.y1 > y && (o.shape === 'rect' || ym < o.y1 - o.w / 2 + 0.1 || ym < o.y1 - 0.1)).map((o) => [o.s - o.w / 2 - (o.rusticPad ?? 0), o.s + o.w / 2 + (o.rusticPad ?? 0)]).sort((p, q) => p[0] - q[0]);
          let s = a;
          const segs = [];
          for (const [p, q] of cuts) { if (q < a || p > b) continue; if (p > s) segs.push([s, p]); s = Math.max(s, q); }
          if (s < b) segs.push([s, b]);
          const c = rgb(env.pal.wall, 0.95 + 0.1 * hash(k * 3.7 + a));
          for (const [p, q] of segs) {
            if (q - p < 0.05) continue;
            if (!cov.inside((p + q) / 2, ym)) continue;
            moulding(B, W, p, q, [[0, y + 0.015], [0.045, y + 0.05], [0.045, yt - 0.05], [0, yt - 0.015]], c);
          }
        }
      });
    },
    /** Quoin-like vertical banded pier from y0 to y1 (blocks alternate 0.6 / 0.9 wide? no: full-width bands). */
    pier(a, b, y0, y1, { course = 0.5, proj = 0.12 } = {}) {
      if (!cov.inside((a + b) / 2, (y0 + y1) / 2)) return;
      // never above the wall it is laid on (the UBS side wall steps down towards the south: a stone fin stood in the air)
      y1 = Math.min(y1, Math.max(cov.topAt(a + 0.1) ?? y0, cov.topAt((a + b) / 2) ?? y0, cov.topAt(b - 0.1) ?? y0));
      kit.deco((B, W, lod) => {
        B.use(env.wallMat);
        if (lod === 'far') { fbox(B, W, a, b, y0, y1, 0, proj, kit.stone); return; }
        for (let y = y0, k = 0; y < y1 - 0.05; y += course, k++) {
          const yt = Math.min(y1, y + course);
          moulding(B, W, a, b, [[0, y], [proj - 0.05, y + 0.012], [proj, y + 0.06], [proj, yt - 0.06], [proj - 0.05, yt - 0.012], [0, yt]], rgb(env.pal.wall, 0.95 + 0.1 * hash(k + a * 3.1)));
        }
      });
    },
    /** Column (or 3/4 engaged column when engaged > 0: axis `engaged` m in front of the wall). */
    column(s, y0, y1, r, { order = 'corinthian', engaged = 0, col = kit.stone, mat = null, far = true, banded = false } = {}) {
      if (!cov.inside(s, (y0 + y1) / 2)) return;
      kit.deco((B, W, lod) => {
        B.use(mat ?? env.wallMat);
        const c = engaged > 0 ? engaged : r * 1.15;
        const [x, , z] = W(s, 0, c);
        const [nx, nz] = f.n;
        const th = Math.atan2(nz, nx);
        const arc = engaged > 0 ? { a0: th - Math.PI * 0.75, a1: th + Math.PI * 0.75 } : {};
        const seg = lod === 'far' ? 6 : 18;
        if (lod === 'far') { if (far) cyl(B, x, z, y0, y1, r, r * 0.9, seg, col, { cap: false, ...arc }); return; }
        const hb = r * 0.9, hc = order === 'doric' ? r * 0.7 : order === 'tuscan' ? r * 0.8 : r * 2.2;
        // base: plinth block + torus
        const sq = r * 1.3;
        fbox(B, W, s - sq, s + sq, y0, y0 + hb * 0.35, Math.max(0, c - sq), c + sq, col);
        lathe(B, x, z, [[r * 1.22, y0 + hb * 0.35], [r * 1.25, y0 + hb * 0.55], [r * 1.12, y0 + hb * 0.72], [r * 1.12, y0 + hb * 0.78], [r * 1.02, y0 + hb]], seg, col, { ...arc, capTop: false });
        // shaft with entasis (or drums when banded)
        const ys = y0 + hb, ye = y1 - hc;
        if (banded) {
          const n = Math.max(3, Math.round((ye - ys) / 0.55));
          for (let k = 0; k < n; k++) {
            const a = ys + ((ye - ys) * k) / n, b2 = ys + ((ye - ys) * (k + 1)) / n;
            const rr = k % 2 ? r * 1.14 : r;
            lathe(B, x, z, [[rr, a], [rr, b2]], seg, col, { ...arc, capTop: false });
            if (k % 2) { lathe(B, x, z, [[r, a], [rr, a]], seg, col, { ...arc, capTop: false }); lathe(B, x, z, [[rr, b2], [r, b2]], seg, col, { ...arc, capTop: false }); }
          }
        } else {
          const prof = [];
          for (let k = 0; k <= 4; k++) { const t = k / 4; prof.push([r * (1 - 0.12 * Math.max(0, t - 0.33) / 0.67), ys + (ye - ys) * t]); }
          lathe(B, x, z, prof, seg, col, { ...arc, capTop: false });
        }
        // capital
        const rt = r * 0.88;
        if (order === 'corinthian') {
          lathe(B, x, z, [[rt * 1.06, ye], [rt * 1.06, ye + 0.06], [rt, ye + 0.08], [rt * 1.08, ye + hc * 0.35], [rt * 1.3, ye + hc * 0.7], [rt * 1.45, ye + hc * 0.86]], seg, col, { ...arc, capTop: false });
          // leaves: two rows of small slabs around the bell
          const rows = [[ye + hc * 0.12, ye + hc * 0.48, 1.18], [ye + hc * 0.4, ye + hc * 0.76, 1.34]];
          const n = engaged > 0 ? 5 : 8;
          for (const [a, b2, k] of rows) for (let i = 0; i < n; i++) {
            const t = (arc.a0 ?? 0) + (((arc.a1 ?? Math.PI * 2) - (arc.a0 ?? 0)) * (i + (k > 1.2 ? 0.5 : 0) + (engaged > 0 ? 0.5 : 0))) / (n + (engaged > 0 ? 1 : 0)) * (engaged > 0 ? 1 : 1);
            const px = x + Math.cos(t) * rt * k, pz = z + Math.sin(t) * rt * k;
            const hw = rt * 0.42;
            const tx = -Math.sin(t) * hw, tz = Math.cos(t) * hw;
            const ox = Math.cos(t) * 0.05, oz = Math.sin(t) * 0.05;
            B.quad([px - tx - ox * 1.5, a, pz - tz - oz * 1.5], [px + tx - ox * 1.5, a, pz + tz - oz * 1.5], [px + tx + ox, b2, pz + tz + oz], [px - tx + ox, b2, pz - tz + oz], col);
          }
          // abacus with corner volutes
          fbox(B, W, s - rt * 1.6, s + rt * 1.6, ye + hc * 0.86, ye + hc, Math.max(0, c - rt * 1.6), c + rt * 1.6, col);
          for (const sg of [-1, 1]) fbox(B, W, s + sg * rt * 1.35 - 0.1, s + sg * rt * 1.35 + 0.1, ye + hc * 0.62, ye + hc * 0.86, c + rt * 1.2, c + rt * 1.55, col);
        } else {
          // doric / tuscan: echinus + abacus
          lathe(B, x, z, [[rt, ye], [rt * 1.05, ye + 0.05], [rt, ye + 0.1], [rt * 1.25, ye + hc * 0.55]], seg, col, { ...arc, capTop: false });
          fbox(B, W, s - rt * 1.32, s + rt * 1.32, ye + hc * 0.55, y1, Math.max(0, c - rt * 1.32), c + rt * 1.32, col);
        }
      });
    },
    /** Balustrade from s a..b standing at y (height h), front face at c. */
    balustrade(a0, b0, y, h = 0.95, { c = 0.35, depth = 0.3, col = kit.stone, posts = 0 } = {}) {
      for (const [sa, sb] of kit.spans(y - 0.3, a0, b0)) kit.balustrade1(Math.max(a0, sa), Math.min(b0, sb), y, h, { c, depth, col, posts });
    },
    balustrade1(a, b, y, h, { c, depth, col, posts }) {
      if (b - a < 0.6) return;
      kit.deco((B, W, lod) => {
        B.use(env.wallMat);
        const c0 = c - depth;
        if (lod === 'far') { fbox(B, W, a, b, y, y + h, c0, c, col); return; }
        const base = 0.16, rail = 0.16;
        fbox(B, W, a, b, y, y + base, c0, c, col, { bottom: true });
        fbox(B, W, a - 0.03, b + 0.03, y + h - rail, y + h, c0 - 0.03, c + 0.03, col, { bottom: true });
        const yb = y + base, yt = y + h - rail, hh = yt - yb;
        const n = Math.max(2, Math.floor((b - a) / 0.27));
        const step = (b - a) / n;
        const prof = [[0.07, 0], [0.05, 0.1], [0.1, 0.4], [0.045, 0.72], [0.075, 0.82], [0.075, 1]].map(([r, t]) => [r * 0.9, yb + hh * t]);
        for (let k = 0; k < n; k++) {
          const s = a + step * (k + 0.5);
          const [x, , z] = W(s, 0, c - depth / 2);
          lathe(B, x, z, prof, 5, col, { capTop: false });
        }
        if (posts) for (let k = 0; k <= posts; k++) {
          const s = a + ((b - a) * k) / posts;
          fbox(B, W, s - 0.17, s + 0.17, yb, yt, c0 - 0.02, c + 0.02, col);
        }
      });
    },
    /** Moulded surround (architrave) around an opening, its sill, optional keystone, hood and pediment. */
    surround(o, { w = 0.18, proj = 0.07, sill = true, key = false, hood = null, ped = null, col = kit.stone, ears = false } = {}) {
      kit.deco((B, W, lod) => {
        B.use(env.wallMat);
        const seg = o.seg ?? 10;
        if (lod === 'far') {
          if (hood || ped) moulding(B, W, o.s - o.w / 2 - w - 0.15, o.s + o.w / 2 + w + 0.15, lift(PROF.hood, o.y1 + w), col);
          return;
        }
        const inner = openingOutline(o.s, o.w, o.y0, o.y1, o.shape, { seg });
        const outer = openingOutline(o.s, o.w, o.y0, o.y1, o.shape, { seg, grow: w });
        const ii = inner.slice(1).concat([inner[0]]), oo = outer.slice(1).concat([outer[0]]);
        // open ring (no bottom edge): from bottom-right around to bottom-left
        flatRing(B, W, ii, oo, proj, col, { closed: false });
        band(B, W, oo, 0, proj, col, { closed: false });
        if (sill) moulding(B, W, o.s - o.w / 2 - w - 0.08, o.s + o.w / 2 + w + 0.08, [[0.12, o.y0 - 0.14], [0.16, o.y0 - 0.06], [0.16, o.y0]], col);
        if (ears && o.shape === 'rect') for (const sg of [-1, 1]) fbox(B, W, o.s + sg * (o.w / 2 + w) - (sg > 0 ? 0 : 0.12), o.s + sg * (o.w / 2 + w) + (sg > 0 ? 0.12 : 0), o.y1 - 0.25, o.y1 + w, 0, proj, col);
        if (key) {
          const kw = 0.22, kh = 0.55;
          fbox(B, W, o.s - kw, o.s + kw, o.y1 - 0.05, o.y1 + kh, 0, proj + 0.06, col);
        }
        const yT = o.y1 + w;
        if (hood) moulding(B, W, o.s - o.w / 2 - w - 0.12, o.s + o.w / 2 + w + 0.12, lift(PROF.hood, yT), col);
        if (ped) pediment(B, W, o.s, o.w + 2 * w + 0.3, yT + 0.26, ped, col, 0.26);
      });
    },
  };
  return kit;
}

/** Triangular ('tri') or segmental ('seg') pediment centred on s, width w, base at y, projecting `proj`. */
export function pediment(B, W, s, w, y, kind, col, proj = 0.3) {
  const h = kind === 'tri' ? w * 0.22 : w * 0.16;
  const t = 0.22; // cornice thickness
  if (kind === 'tri') {
    // raking cornices as slanted boxes, tympanum
    for (const sg of [-1, 1]) {
      const a = [s + sg * (w / 2 + 0.05), y], b = [s, y + h];
      const P = (p, dy, c) => W(p[0], p[1] + dy, c);
      B.quad(P(a, 0, proj), P(b, 0, proj), P(b, t, proj), P(a, t, proj), col);
      B.quad(P(a, t, proj), P(b, t, proj), P(b, t, 0), P(a, t, 0), col);
      B.quad(P(a, 0, 0), P(b, 0, 0), P(b, 0, proj), P(a, 0, proj), col);
    }
    B.tri(W(s - w / 2, y, proj * 0.4), W(s + w / 2, y, proj * 0.4), W(s, y + h, proj * 0.4), col);
    B.quad(W(s - w / 2 - 0.05, y - 0.12, 0), W(s + w / 2 + 0.05, y - 0.12, 0), W(s + w / 2 + 0.05, y - 0.12, proj), W(s - w / 2 - 0.05, y - 0.12, proj), col);
    B.quad(W(s - w / 2 - 0.05, y - 0.12, proj), W(s + w / 2 + 0.05, y - 0.12, proj), W(s + w / 2 + 0.05, y, proj), W(s - w / 2 - 0.05, y, proj), col);
  } else {
    const R = ((w / 2) ** 2 + h * h) / (2 * h), cy = y + h - R;
    const th = Math.asin(Math.min(1, w / 2 / R));
    const n = 10;
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 + th - (2 * th * i) / n; pts.push([s + R * Math.cos(a), cy + R * Math.sin(a)]); }
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[i + 1];
      B.quad(W(p[0], p[1], proj), W(q[0], q[1], proj), W(q[0], q[1] + t, proj), W(p[0], p[1] + t, proj), col);
      B.quad(W(p[0], p[1] + t, proj), W(q[0], q[1] + t, proj), W(q[0], q[1] + t, 0), W(p[0], p[1] + t, 0), col);
      B.quad(W(p[0], p[1], 0), W(q[0], q[1], 0), W(q[0], q[1], proj), W(p[0], p[1], proj), col);
      B.tri(W(s, y, proj * 0.4), W(q[0], q[1], proj * 0.4), W(p[0], p[1], proj * 0.4), col);
    }
    B.quad(W(s - w / 2, y - 0.12, proj), W(s + w / 2, y - 0.12, proj), W(s + w / 2, y, proj), W(s - w / 2, y, proj), col);
    B.quad(W(s - w / 2, y - 0.12, 0), W(s + w / 2, y - 0.12, 0), W(s + w / 2, y - 0.12, proj), W(s - w / 2, y - 0.12, proj), col);
  }
}

/** Modillions (brackets) under a cornice soffit, every `step` along the covered spans at y. */
function modillions(kit, y, { step = 0.62, depth = 0.55, h = 0.2, w = 0.14, c0 = 0.2 } = {}) {
  const spans = kit.spans(y - 0.3);
  kit.deco((B, W, lod) => {
    if (lod === 'far') return;
    B.use(kit.env.wallMat);
    for (const [a, b] of spans) {
      const n = Math.floor((b - a) / step);
      const off = (b - a - n * step) / 2;
      for (let k = 0; k <= n; k++) { const s = a + off + k * step; fbox(B, W, s - w / 2, s + w / 2, y - h, y, c0, c0 + depth, kit.stone, { top: false }); }
    }
  });
}

/** Dormer in a mansard (or tiled) roof: stone front with a window, pediment, cheeks; c = front plane. */
function dormer(kit, s, y0, { w = 1.15, h = 1.6, c = -0.55, ped = 'tri', frameW = 0.32, depth = 2.4, roofCol = null, copper = false, finials = 0, scrolls = false } = {}) {
  const { env } = kit;
  if (!kit.cov.inside(s, kit.top - 0.6) || kit.top < y0 - 1.5) return;
  kit.deco((B, W, lod) => {
    const col = kit.stone;
    const W2 = w / 2 + frameW;
    B.use(env.wallMat);
    // body: front stone frame (box) from c−depth to c
    fbox(B, W, s - W2, s + W2, y0, y0 + h + 0.35, c - depth, c, col);
    // window: dark glass + white frame slightly in front
    B.use('glass');
    B.quad(W(s - w / 2, y0 + 0.25, c + 0.005), W(s + w / 2, y0 + 0.25, c + 0.005), W(s + w / 2, y0 + h, c + 0.005), W(s - w / 2, y0 + h, c + 0.005), rgb(env.pal.glass));
    if (lod !== 'far') {
      B.use('paint');
      const fc = rgb(env.pal.frame);
      for (const [a, b2] of [[s - w / 2, s - w / 2 + 0.06], [s + w / 2 - 0.06, s + w / 2], [s - 0.03, s + 0.03]]) B.quad(W(a, y0 + 0.25, c + 0.012), W(b2, y0 + 0.25, c + 0.012), W(b2, y0 + h, c + 0.012), W(a, y0 + h, c + 0.012), fc);
      for (const yy of [y0 + 0.25, y0 + h - 0.06, y0 + 0.25 + (h - 0.25) * 0.62]) B.quad(W(s - w / 2, yy, c + 0.012), W(s + w / 2, yy, c + 0.012), W(s + w / 2, yy + 0.06, c + 0.012), W(s - w / 2, yy + 0.06, c + 0.012), fc);
      B.use(env.wallMat);
      // pilaster strips + scroll cheeks
      for (const sg of [-1, 1]) fbox(B, W, s + sg * (w / 2 + frameW) - (sg > 0 ? 0.18 : 0), s + sg * (w / 2 + frameW) + (sg > 0 ? 0 : 0.18), y0, y0 + h + 0.35, c, c + 0.06, col);
    }
    const yp = y0 + h + 0.47;
    if (scrolls && lod !== 'far') { // carved scroll buttresses leaning against both sides
      const n = 5;
      for (const sg of [-1, 1]) for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, wd = (t) => 0.12 + 0.6 * (1 - t) ** 1.8, x0 = s + sg * W2;
        fbox(B, W, Math.min(x0, x0 + sg * wd(t0)), Math.max(x0, x0 + sg * wd(t0)), y0 + h * 0.85 * t0, y0 + h * 0.85 * t1, c - 0.35, c + 0.02, col);
      }
    }
    if (finials && lod !== 'far') { // carved finials: over the apex and on both shoulders
      const apex = yp + (2 * W2 + 0.2) * (ped === 'tri' ? 0.22 : 0.16) + 0.2;
      for (const [ds, yy, k] of [[0, apex, 1], [-W2, yp + 0.15, 0.7], [W2, yp + 0.15, 0.7]]) {
        const [x, , z] = W(s + ds, 0, c), q = finials * k;
        fbox(B, W, s + ds - 0.2 * q, s + ds + 0.2 * q, yy - 0.1, yy + 0.25 * q, c - 0.2 * q, c + 0.2 * q, col);
        lathe(B, x, z, [[0.1, 0.25], [0.24, 0.5], [0.2, 0.75], [0.08, 0.9], [0.13, 1.05], [0.0, 1.4]].map(([r, t]) => [r * q, yy + t * q]), 7, col, { capTop: false });
      }
    }
    if (ped) pediment(B, W, s, 2 * W2 + 0.2, yp, ped, col, 0.32);
    else if (copper) {
      // round (bonnet) top in copper / zinc: half cylinder lying along the dormer depth
      B.use('paint');
      const R = W2 + 0.05, yc = y0 + h + 0.35, n = lod === 'far' ? 4 : 10;
      const cc = rgb('#2e3436');
      for (let i = 0; i < n; i++) {
        const a = Math.PI * i / n, b2 = Math.PI * (i + 1) / n;
        const P = (t, cz) => W(s + R * Math.cos(t), yc + R * Math.sin(t) * 0.9, cz);
        B.quad(P(a, c + 0.08), P(b2, c + 0.08), P(b2, c - depth), P(a, c - depth), cc);
        B.tri(W(s, yc, c + 0.08), P(b2, c + 0.08), P(a, c + 0.08), cc);
      }
    }
  });
}

/** Carved relief (cartouche with garlands): overlapping bosses inside a w × h panel centred on (s, y). */
function carving(kit, s, y, w, h) {
  if (!kit.cov.rect(s - w / 2, s + w / 2, y - h / 2, y + h / 2)) return;
  kit.deco((B, W, lod) => {
    if (lod === 'far') return;
    B.use(kit.env.wallMat);
    const rows = Math.max(2, Math.round(h / 0.42));
    for (let r = 0; r < rows; r++) for (let q = 0; q < 2; q++) {
      const t = (r + 0.5) / rows, half = (w / 2) * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 1.25 - t)));
      const cs = s + (q ? 1 : -1) * half * 0.5, cy = y - h / 2 + h * t, rx = half * 0.62, ry = (h / rows) * 0.72;
      const out = 0.16 + 0.14 * hash(r * 3.1 + q + s), n = 7, col = rgb(kit.env.pal.wall, 0.82 + 0.2 * hash(r + q * 7 + s));
      const P = (i) => [cs + rx * Math.cos((i / n) * 2 * Math.PI), cy + ry * Math.sin((i / n) * 2 * Math.PI)];
      B.vm = (p) => { const o = W(s, p[1], 0), d = (p[0] - o[0]) * kit.f.n[0] + (p[2] - o[2]) * kit.f.n[1]; return 0.55 + 0.45 * Math.min(1, d / 0.16); };
      for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1); B.tri(W(cs, cy, out), W(a[0], a[1], 0.0), W(b[0], b[1], 0.0), col); }
      B.vm = null;
    }
  });
}

/** Urn / finial (pot à feu) on a cornice. */
function urn(kit, s, y, c, sc = 1) {
  if (!kit.cov.inside(s, kit.top - 0.6)) return;
  kit.deco((B, W, lod) => {
    if (lod === 'far') return;
    B.use(kit.env.wallMat);
    const [x, , z] = W(s, 0, c);
    fbox(B, W, s - 0.35 * sc, s + 0.35 * sc, y, y + 0.5 * sc, c - 0.35 * sc, c + 0.35 * sc, kit.stone);
    lathe(B, x, z, [[0.18, 0.5], [0.3, 0.62], [0.38, 0.85], [0.3, 1.1], [0.16, 1.2], [0.2, 1.3], [0.12, 1.55], [0.04, 1.8], [0.0, 1.85]].map(([r, t]) => [r * sc, y + t * sc]), 8, kit.stone);
  });
}

// ================================================================== palace styles
/** Bays: split [a, b] into the given relative widths → [[s0, s1], …]. */
function split(a, b, rel) {
  const tot = rel.reduce((p, q) => p + q, 0);
  const out = [];
  let s = a;
  for (const r of rel) { const w = ((b - a) * r) / tot; out.push([s, s + w]); s += w; }
  return out;
}

/** BCV (1903): rusticated ground floor with round-arched windows, giant Corinthian order over the piano nobile
 *  (round-arched windows, balconettes) and the second floor (paired windows), entablature with modillions,
 *  mansard with pedimented stone dormers. `center`: the avant-corps with the 1903 pediment and the main door. */
function bcv(kit, p) {
  const { g } = kit;
  const a = p.a ?? kit.s0, b = p.b ?? kit.s1;
  const nb = p.bays ?? 4;
  const corner = p.corner ?? 2.9;
  const center = p.only === 'center' ? b - a : p.center ?? 0;
  const rel = p.only === 'center' ? [center] : [corner, ...Array(nb).fill(4.65), ...(center ? [center] : []), ...Array(p.bays2 ?? (center ? nb : 0)).fill(4.65), corner];
  const parts = split(a, b, rel);
  const E = g + 17.8, top = g + 20.4;
  // plinth, rustication, string course
  kit.mould(g - 1.5, [[0.14, 0], [0.14, 2.35], [0.06, 2.45], [0, 2.5]].map(([c, d]) => [c, d]), { far: false });
  const bays = [];
  parts.forEach(([s0, s1], i) => {
    const kind = p.only === 'center' ? 'center' : i === 0 || i === parts.length - 1 ? 'corner' : center && i === nb + 1 ? 'center' : 'bay';
    bays.push({ s0, s1, kind, m: (s0 + s1) / 2 });
  });
  const i0 = (bay) => bay === bays[0]; // the left corner bay
  for (const bay of bays) {
    if (bay.kind === 'center' && p.centerSkip) continue;
    if (p.upper && bay.kind !== 'bay') continue;
    if (bay.kind === 'corner') {
      kit.pier(bay.s0, bay.s1, g + 0.9, g + 8.3, { proj: 0.14 });
      kit.pier(i0(bay) ? bay.s0 - 0.55 : bay.s0, i0(bay) ? bay.s1 : bay.s1 + 0.55, g + 8.9, E, { proj: 0.55 });
      urn(kit, bay.m, top + 0.05, -0.3, 1.1);
      continue;
    }
    if (bay.kind === 'center') {
      const w = bay.s1 - bay.s0, m = bay.m;
      const pw = Math.min(2.2, w * 0.18);
      for (const [y0, y1, proj] of [[g + 0.9, g + 8.3, 0.3], [g + 8.9, E, 0.75]]) { kit.pier(bay.s0, bay.s0 + pw, y0, y1, { proj }); kit.pier(bay.s1 - pw, bay.s1, y0, y1, { proj }); }
      // main door between banded columns, balcony above
      const door = { s: m, w: 3.6, y0: g + 0.15, y1: g + 6.6, shape: 'rect', glazing: 'grid', bars: [2, 3], depth: 0.6, frameCol: rgb('#2a2824') };
      if (!kit.open(door)) {
        // the survey's wall is open here: a stone portal block with the glazed door set back in it
        kit.deco((B, W, lod) => {
          const t = 0.34, col = kit.stone;
          B.use(kit.env.wallMat);
          for (const [a, b2, y0, y1] of [[bay.s0 + pw, m - 1.8, g - 0.6, g + 8.3], [m + 1.8, bay.s1 - pw, g - 0.6, g + 8.3], [m - 1.8, m + 1.8, g + 6.6, g + 8.3]]) fbox(B, W, a, b2, y0, y1, 0, t, col, { bottom: true });
          B.use('glass');
          B.quad(W(m - 1.8, g, 0.03), W(m + 1.8, g, 0.03), W(m + 1.8, g + 6.6, 0.03), W(m - 1.8, g + 6.6, 0.03), rgb(kit.env.pal.glass));
          if (lod === 'far') return;
          B.use('paint');
          const fr = rgb('#2a2824');
          for (const x of [-1.8, -0.92, -0.04, 0.84, 1.72]) fbox(B, W, m + x, m + x + 0.08, g, g + 6.6, 0.03, 0.1, fr);
          for (const y of [g, g + 2.9, g + 3.7, g + 6.5]) fbox(B, W, m - 1.8, m + 1.8, y, y + 0.1, 0.03, 0.1, fr);
        });
      } else kit.surround(door, { w: 0.35, proj: 0.12, sill: false });
      for (const sg of [-1, 1]) kit.column(m + sg * 2.75, g + 0.15, g + 8.3, 0.42, { order: 'tuscan', banded: true, engaged: 0.7 });
      kit.box(bay.s0 + pw, bay.s1 - pw, g + 8.3, g + 8.9, 0, 1.25, { far: true });
      kit.balustrade(m - 3.4, m + 3.4, g + 8.9, 0.95, { c: 1.2, depth: 0.3, posts: 2 });
      const win = { s: m, w: 3.9, y0: g + 9.9, y1: g + 17.0, shape: 'round', glazing: 'grid', bars: [3, 5], depth: 0.45, transom: true };
      kit.open(win);
      kit.surround(win, { w: 0.3, proj: 0.1, sill: false, key: true });
      for (const sg of [-1, 1]) kit.column(m + sg * 3.3, g + 8.9, E, 0.55, { engaged: 0.5 });
      kit.rustic(bay.s0 + pw, bay.s1 - pw, g + 0.9, g + 8.3, { course: 0.55 });
      // inscription band + segmental pediment over the cornice + sculpture group
      kit.box(bay.s0 + 0.2, bay.s1 - 0.2, E + 0.5, E + 1.4, 0.05, 0.25, { far: false });
      kit.deco((B, W) => {
        B.use(kit.env.wallMat);
        pediment(B, W, m, w + 0.6, top + 0.1, 'seg', kit.stone, 1.0);
        // sculpture group: stacked rough masses (two seated figures + cartouche) on the apex
        const ya = top + 0.1 + (w + 0.6) * 0.16 + 0.22;
        fbox(B, W, m - 1.6, m + 1.6, ya - 0.3, ya + 0.5, -0.4, 0.7, kit.stone);
        fbox(B, W, m - 0.6, m + 0.6, ya + 0.5, ya + 2.4, -0.2, 0.5, kit.stone);
        for (const sg of [-1, 1]) fbox(B, W, m + sg * 1.35 - 0.5, m + sg * 1.35 + 0.5, ya + 0.5, ya + 1.5, -0.3, 0.6, rgb(kit.env.pal.wall, 0.9));
        lathe(B, ...[W(m, 0, 0.15)].map((q) => [q[0], q[2]])[0], [[0.4, ya + 2.4], [0.55, ya + 2.7], [0.3, ya + 3.1], [0.05, ya + 3.4]], 8, kit.stone);
      });
      continue;
    }
    // ---- regular bay
    const m = bay.m;
    const gw = { s: m, w: 2.55, y0: g + 1.75, y1: g + 6.7, shape: 'round', glazing: 'grid', bars: [2, 4], depth: 0.5, transom: true, rusticPad: 0.02 };
    if (kit.open(gw)) {
      // voussoirs: radiating blocks as a thick arch ring + keystone
      kit.surround(gw, { w: 0.42, proj: 0.05, sill: false, key: true });
    }
    const pn = { s: m, w: 2.15, y0: g + 9.75, y1: g + 13.4, shape: 'round', glazing: 'grid', bars: [2, 4], depth: 0.38, transom: true };
    if (kit.open(pn)) {
      kit.surround(pn, { w: 0.22, proj: 0.07, sill: false, key: true });
      kit.balustrade(m - 1.45, m + 1.45, g + 8.9, 0.85, { c: 0.6, depth: 0.28 });
    }
    // second floor: paired windows
    for (const sg of [-1, 1]) {
      const sw = { s: m + sg * 0.85, w: 1.25, y0: g + 14.95, y1: g + 17.0, shape: 'rect', glazing: 'grid', bars: [2, 3], depth: 0.3 };
      if (kit.open(sw)) kit.surround(sw, { w: 0.12, proj: 0.05, sill: true });
    }
    kit.box(m - 0.25, m + 0.25, g + 13.5, g + 14.5, 0, 0.12); // cartouche between the floors
    // dormer
    dormer(kit, m, top + 0.6, { w: 1.2, h: 1.75, c: 0.05, ped: 'tri', frameW: 0.42, depth: 3.0, scrolls: true });
  }
  // giant columns at the bay boundaries (between regular bays and next to the corners / centre)
  const cols = new Set();
  for (let i = 0; i + 1 < bays.length; i++) {
    const l = bays[i], r = bays[i + 1];
    if (l.kind === 'bay' || r.kind === 'bay') cols.add(+(l.s1).toFixed(2));
  }
  for (const s of cols) {
    const near = (q) => Math.abs(q - s) < 0.1;
    const nextToPier = bays.some((bb) => bb.kind !== 'bay' && (near(bb.s0) || near(bb.s1)));
    kit.column(s + (nextToPier ? (bays.find((bb) => near(bb.s0) && bb.kind !== 'bay') ? -0.55 : 0.55) : 0), g + 8.9, E, 0.55, { engaged: 0.52 });
  }
  // rustication of the regular bays and pier course lines
  for (const bay of bays) if (bay.kind === 'bay') kit.rustic(bay.s0, bay.s1, g + 0.9, g + 8.3, { course: 0.55 });
  // horizontal: string course over the ground floor, sill course of the 2nd floor, entablature, cornice
  // the giant order carries a full entablature in its own plane: everything between the columns lies deep in shade
  kit.mould(g + 8.3, [[0, 0], [0.3, 0.03], [0.42, 0.12], [0.98, 0.2], [1.06, 0.3], [1.06, 0.6], [0, 0.61]], { far: true });
  kit.under(g + 8.3, 1.0, { k: 0.45 });
  kit.mould(g + 14.45, PROF.thin, {});
  kit.mould(E, [[0, 0], [0.92, 0], [0.92, 0.24], [0.97, 0.28], [0.97, 0.52], [0.88, 0.56], [0.88, 1.35]], { far: true, wrap: 0.9 });
  kit.under(E, 0.75, { k: 0.6 });
  kit.mould(top - 1.25, [[0.88, 0], [0.98, 0.02], [1.04, 0.12], [1.08, 0.3], [1.42, 0.42], [1.6, 0.5], [1.64, 0.62], [1.72, 0.8], [1.76, 0.98], [1.76, 1.1], [0.05, 1.18]], { far: true, wrap: 1.75 });
  modillions(kit, top - 1.25 + 0.42, { c0: 1.04, depth: 0.52, w: 0.18, h: 0.24 });
  // low parapet behind the cornice (the mansard rises behind it)
  kit.mould(top - 0.13, [[-0.05, 0], [0.05, 0], [0.05, 0.55], [0.1, 0.62], [0.1, 0.72], [-0.05, 0.72]], { far: false, probe: -0.4 });
}

/** Rounded east end of the BCV: two-storey curved bay with the terrace balustrade (one facet segment each). */
function bcvApse(kit) {
  const { g } = kit;
  const m = (kit.s0 + kit.s1) / 2;
  const w = Math.min(1.3, kit.len - 0.5);
  const o = { s: m, w, y0: g + 1.9, y1: g + 6.3, shape: 'round', glazing: 'grid', bars: [1, 3], depth: 0.4 };
  kit.open(o);
  kit.rustic(kit.s0, kit.s1, g + 0.9, g + 8.3, { course: 0.55 });
  kit.mould(g + 8.3, [[0, 0], [0.16, 0.03], [0.22, 0.15], [0.22, 0.45], [0.3, 0.52], [0.3, 0.6]], { far: true });
  const t = kit.top;
  kit.mould(t - 0.9, PROF.corniceS, { far: true, wrap: 0.05 });
  kit.balustrade(kit.s0, kit.s1, t - 0.2, 0.95, { c: 0.15, depth: 0.3 });
}

/** Hôtel des Postes (1896–1900): French Renaissance revival — rusticated ground floor with round arches,
 *  first floor with alternating pediment hoods, second floor round-headed windows, carved frieze, cornice,
 *  ornate stone dormers; corner pavilions with paired window bays and cartouches. */
function poste(kit, p) {
  const { g } = kit;
  const a = p.a ?? kit.s0, b = p.b ?? kit.s1;
  const top = Math.min(p.top ?? kit.top, g + 21.05); // one cornice line all round (parts of the LOD2 walls stand higher)
  if (kit.f.y[0] > top - 2) return; // attic strips behind the cornice
  const yG = Math.max(g + 0.2, kit.f.y[0] + 0.05), away = (m) => p.hidden && m > p.hidden[0] && m < p.hidden[1]; // behind the pavilion
  const pav = p.pav ?? 7.0;
  const n = p.bays ?? Math.max(1, Math.round((b - a - 2 * pav) / 3.6));
  const rel = [pav, ...Array(n).fill(3.6), pav];
  const parts = split(a, b, rel);
  const E = top - 1.9, yF1 = g + 6.7, yF2 = g + 12.9; // three tall storeys fill the wall up to the frieze
  kit.mould(g - 1.5, [[0.14, 0], [0.14, 2.3], [0.06, 2.42], [0, 2.5]], {});
  kit.rustic(a, b, g + 1.0, yF1 - 0.2, { course: 0.48 });
  parts.forEach(([s0, s1], i) => {
    const m = (s0 + s1) / 2;
    const isPav = i === 0 || i === parts.length - 1;
    if (away(m)) return;
    if (isPav) {
      // pavilion: projecting by 0.35 m (boxes), quoins, a large paired window bay per floor, cartouche
      kit.pier(s0, s0 + 1.1, g + 1.0, E, { proj: 0.3, course: 0.48 });
      kit.pier(s1 - 1.1, s1, g + 1.0, E, { proj: 0.3, course: 0.48 });
      const gd = { s: m, w: 2.8, y0: yG, y1: g + 5.7, shape: 'round', glazing: 'grid', bars: [2, 4], depth: 0.6, transom: true, rusticPad: 0.02 };
      if (kit.open(gd)) kit.surround(gd, { w: 0.4, proj: 0.06, sill: false, key: true });
      const big = { s: m, w: 2.5, y0: yF1 + 1.5, y1: yF2 + 4.3, shape: 'rect', glazing: 'grid', bars: [2, 7], depth: 0.4, transom: true };
      if (kit.open(big)) {
        kit.surround(big, { w: 0.42, proj: 0.2, sill: true, ears: true });
        // carved cartouches hanging on both sides of the great window, and the one over the ground-floor arch
        for (const sg of [-1, 1]) carving(kit, m + sg * 2.5, yF2 + 2.6, 0.95, 4.2);
        carving(kit, m, yF1 + 0.35, 1.7, 1.7);
        kit.box(m - 1.55, m + 1.55, yF2 - 0.6, yF2 - 0.25, 0, 0.18); // transom band (stone)
        kit.box(m - 0.7, m + 0.7, yF2 + 4.75, E - 0.1, 0, 0.28); // cartouche over the bay
      }
      // big pavilion dormer: two windows under a tall carved pediment
      dormer(kit, m, top + 0.3, { w: 2.5, h: 2.7, c: -0.2, ped: 'seg', frameW: 0.75, finials: 1.5, scrolls: true });
      return;
    }
    const gd = { s: m, w: 2.4, y0: g + 1.2, y1: g + 5.75, shape: 'round', glazing: 'grid', bars: [2, 4], depth: 0.55, transom: true, rusticPad: 0.02 };
    if (kit.open(gd)) kit.surround(gd, { w: 0.36, proj: 0.05, sill: false, key: true });
    const w1 = { s: m, w: 1.7, y0: yF1 + 1.15, y1: yF1 + 4.35, shape: 'rect', glazing: 'grid', bars: [2, 3], depth: 0.35 };
    if (kit.open(w1)) kit.surround(w1, { w: 0.24, proj: 0.14, sill: true, ped: i % 2 ? 'seg' : 'tri' });
    const w2 = { s: m, w: 1.65, y0: yF2 + 0.95, y1: yF2 + 4.45, shape: 'round', glazing: 'grid', bars: [2, 3], depth: 0.32, transom: true };
    if (kit.open(w2)) kit.surround(w2, { w: 0.22, proj: 0.13, sill: true, key: true });
    dormer(kit, m, top + 0.3, { w: 1.15, h: 1.85, c: -0.25, ped: i % 2 ? 'seg' : 'tri', frameW: 0.4, finials: i % 2 ? 0.9 : 0, scrolls: true });
  });
  // pilaster strips between the regular bays on the upper floors
  for (let i = 1; i + 1 < parts.length; i++) {
    for (const s of [parts[i][0]]) if (i > 1) kit.box(s - 0.32, s + 0.32, yF1 + 0.3, E, 0, 0.2);
  }
  kit.mould(yF1 - 0.2, [[0, 0], [0.24, 0.03], [0.34, 0.12], [0.46, 0.2], [0.46, 0.42], [0.5, 0.5]], { far: true });
  kit.under(yF1 - 0.2, 0.42, { k: 0.45 });
  kit.mould(yF2 - 0.1, PROF.thin, {});
  kit.mould(E, [[0, 0], [0.24, 0], [0.24, 0.3], [0.2, 0.35], [0.2, 0.95]], {}); // carved frieze band
  kit.under(E, 0.6, { k: 0.5 });
  kit.mould(top - 1.0, [[0.2, 0], [0.28, 0.02], [0.34, 0.12], [0.4, 0.26], [0.86, 0.36], [1.08, 0.44], [1.12, 0.55], [1.22, 0.7], [1.26, 0.85], [1.26, 0.96], [0.05, 1.02]], { far: true });
  modillions(kit, top - 1.0 + 0.36, { c0: 0.36, depth: 0.55, step: 0.62, w: 0.17, h: 0.22 });
  kit.balustrade(a + pav, b - pav, top - 0.05, 0.6, { c: 0.1, depth: 0.25 });
}

/** Place Saint-François 16 (UBS): stripped classicism — fluted Doric portico (7 columns) in front of the recessed
 *  two-storey ground floor between rusticated end piers, terrace over the entablature, two floors with corniced
 *  windows, deep main cornice, attic with rosettes, hipped roof with round-topped dormers. */
function ubs(kit, p) {
  const { g } = kit;
  const a = p.a ?? kit.s0, b = p.b ?? kit.s1;
  const L = b - a;
  const pier = p.pier ?? 4.2;
  const yT = g + 9.4; // entablature top of the portico (terrace level)
  const top = p.top ?? kit.top;
  const C = top - 4.2; // main cornice base
  // end piers: banded rustication full height
  kit.pier(a, a + pier, g + 0.6, C, { proj: 0.15, course: 0.62 });
  kit.pier(b - pier, b, g + 0.6, C, { proj: 0.15, course: 0.62 });
  for (const s of [a + pier / 2, b - pier / 2]) {
    const d = { s, w: 1.45, y0: g + 0.2, y1: g + 3.6, shape: 'rect', glazing: 'door', depth: 0.45 };
    if (kit.open(d)) kit.surround(d, { w: 0.15, proj: 0.04, sill: false });
    kit.deco((B, W, lod) => { // roundel
      if (lod === 'far') return;
      B.use(kit.env.wallMat);
      const o = openingOutline(s, 2.0, g + 5.0, g + 7.0, 'round', { seg: 12 });
      const circ = []; for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; circ.push([s + Math.cos(t), g + 6.0 + Math.sin(t)]); }
      const circ2 = circ.map(([x, y]) => [s + (x - s) * 0.85, g + 6.0 + (y - g - 6.0) * 0.85]);
      flatRing(B, W, circ2, circ, 0.2, kit.stone);
      band(B, W, circ, 0, 0.2, kit.stone);
      void o;
    });
  }
  // portico: recessed ground floor (dark glass bays and doors) behind 7 fluted Doric columns
  const pa = a + pier, pb = b - pier, pl = pb - pa;
  const nCol = p.cols ?? 7;
  const rec = p.recess ?? 2.6; // the portico stands this far in front of the recessed wall (columns at the facade line)
  kit.deco((B, W, lod) => {
    B.use(kit.env.wallMat);
    // entablature beam across the portico + terrace parapet
    fbox(B, W, pa - 0.1, pb + 0.1, g + 8.2, yT, -0.1, 0.55, kit.stone, { bottom: true });
    fbox(B, W, pa - 0.1, pb + 0.1, yT, yT + 0.9, 0.25, 0.55, kit.stone, { bottom: false });
    if (lod !== 'far') {
      // triglyph-ish frieze rhythm + shields
      for (let k = 0; k < nCol; k++) { const s = pa + (pl * (k + 0.5)) / nCol; fbox(B, W, s - 0.45, s + 0.45, g + 8.45, g + 9.1, 0.55, 0.6, rgb(kit.env.pal.wall, 0.85)); }
      // steps
      for (let k = 0; k < 3; k++) fbox(B, W, pa - 0.3, pb + 0.3, g - 0.5 + 0, g + 0.18 * (k + 1) - 0.36, -rec, 1.4 - k * 0.35, rgb('#a59d8e'));
    }
  });
  const walls = { s0: pa, s1: pb };
  void walls;
  for (let k = 0; k < nCol; k++) {
    const s = pa + (pl * (k + 0.5)) / nCol;
    kit.column(s, g + 0.2, g + 8.2, 0.48, { order: 'doric', engaged: 0.55, far: true });
  }
  // the ground floor behind: openings at the facade line read as the recess (deep dark voids with glazing far back)
  // one continuous loggia behind the free-standing columns (no walls between the bays), a shopfront per bay
  // and the bank entrance in the middle two bays (visual QA stfrancois-w10-01: the bays read as sealed)
  const fronts = [];
  for (let k = 0; k < nCol - 1; k++) {
    const s0 = pa + (pl * (k + 0.5)) / nCol + 0.3, s1 = pa + (pl * (k + 1.5)) / nCol - 0.3;
    fronts.push([(s0 + s1) / 2, s1 - s0, k === Math.floor((nCol - 1) / 2) || k === Math.floor((nCol - 1) / 2) - 1]);
  }
  const la = pa + (pl * 0.5) / nCol - 0.45, lb = pa + (pl * (nCol - 0.5)) / nCol + 0.45;
  kit.open({ s: (la + lb) / 2, w: lb - la, y0: g + 0.2, y1: g + 8.15, shape: 'rect', glazing: 'recess', depth: rec, fronts }, 0.02);
  // upper floors: 8 bays (window centres spread over the full width between the piers + inside the piers)
  const nb = p.bays ?? 8;
  const ws = [];
  for (let k = 0; k < nb; k++) ws.push(a + pier * 0.62 + ((L - pier * 1.24) * k) / (nb - 1));
  for (const s of ws) {
    for (const [y0, h] of [[yT + 0.9, 2.15], [yT + 4.4, 2.15]]) {
      const o = { s, w: 1.3, y0, y1: y0 + h, shape: 'rect', glazing: 'grid', bars: [2, 3], depth: 0.32 };
      if (kit.open(o)) kit.surround(o, { w: 0.14, proj: 0.05, sill: true, hood: true });
    }
    const at = { s, w: 1.25, y0: C + 1.55, y1: C + 2.6, shape: 'rect', glazing: 'grid', bars: [2, 2], depth: 0.28 };
    if (kit.open(at)) kit.surround(at, { w: 0.1, proj: 0.04, sill: false });
  }
  // rosettes between the attic windows
  kit.deco((B, W, lod) => {
    if (lod === 'far') return;
    B.use(kit.env.wallMat);
    for (let k = 0; k <= nb; k++) {
      const s = k === 0 ? a + 0.5 : k === nb ? b - 0.5 : (ws[k - 1] + ws[k]) / 2;
      if (!kit.cov.rect(s - 0.42, s + 0.42, C + 1.63, C + 2.47)) continue; // only where the attic wall is there
      const circ = []; for (let i = 0; i < 12; i++) { const t = (i / 12) * Math.PI * 2; circ.push([s + 0.42 * Math.cos(t), C + 2.05 + 0.42 * Math.sin(t)]); }
      fanAt(B, W, circ, 0.1, kit.stone);
      band(B, W, circ, 0, 0.1, kit.stone);
    }
  });
  kit.under(C - 0.1, 0.9, { k: 0.5 });
  kit.mould(C - 0.1, [[0, 0], [0.1, 0], [0.1, 0.35], [0.2, 0.45], [0.3, 0.55], [0.9, 0.7], [1.15, 0.8], [1.2, 0.95], [1.3, 1.1], [1.3, 1.3]], { far: true });
  modillions(kit, C + 0.62, { c0: 0.28, depth: 0.7, step: 0.5, w: 0.12, h: 0.16 });
  kit.mould(top - 0.35, [[0, 0], [0.12, 0.05], [0.25, 0.15], [0.3, 0.3], [0.3, 0.38]], { far: true });
  // dormers in the roof (round copper tops), between the chimneys
  const nd = p.dormers ?? 7;
  for (let k = 0; k < nd; k++) dormer(kit, a + pier * 0.9 + ((L - pier * 1.8) * k) / (nd - 1), top + 0.25, { w: 1.15, h: 1.25, c: -1.0, ped: null, copper: true, frameW: 0.35, depth: 2.0 });
}
function fanAt(B, W, pts, c, col) {
  let ca = 0, cb = 0;
  for (const [x, y] of pts) { ca += x; cb += y; }
  ca /= pts.length; cb /= pts.length;
  for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; B.tri(W(ca, cb, c + 0.04), W(p[0], p[1], c), W(q[0], q[1], c), col); }
}

/** Plain classical office facade (hidden annex blocks, back walls): rows of corniced windows. */
function plain(kit, p) {
  const { g } = kit;
  const fl = p.floor ?? 3.4, y0 = p.y0 ?? g + 0.6;
  const n = Math.floor((kit.top - y0 - 1.2) / fl);
  const bw = p.bay ?? 3.2;
  const nb = Math.floor((kit.len - 1.2) / bw);
  if (nb < 1) return;
  const off = kit.s0 + (kit.len - nb * bw) / 2;
  for (let r = 0; r < n; r++) for (let k = 0; k < nb; k++) {
    const s = off + bw * (k + 0.5);
    const yb = y0 + r * fl + (r === 0 ? 0.9 : 0.95);
    const o = { s, w: p.w ?? 1.25, y0: yb, y1: yb + (r === 0 ? 2.2 : 1.85), shape: 'rect', glazing: 'grid', bars: [2, 3], depth: 0.25 };
    if (kit.open(o) && p.surround !== false) kit.surround(o, { w: 0.1, proj: 0.035, sill: true });
  }
  if (p.cornice !== false && kit.len > 4) kit.mould(kit.top - 0.6, PROF.corniceS, { far: kit.len > 12 });
}

/** Bare attic wall behind a cornice: the pavilion dormer stands in front of it. */
function attic(kit) { kit.mould(kit.top - 0.55, PROF.corniceS.map(([c, y]) => [c * 0.6, y * 0.8]), { far: true }); }

export const STYLES = { attic, bcv, bcvApse, poste, ubs, plain, ...churchStyles };
export { dormer, urn, modillions, split };
