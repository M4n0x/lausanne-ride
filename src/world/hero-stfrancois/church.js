// Église Saint-François (13th c. nave and choir, tower 1523): Gothic facade styles (Node-safe).
// Tracery windows (2 or 3 lights, oculus with a quatrefoil in the head), stepped buttresses, the west windows
// and portal, the south porch, the choir oculi, and the belfry stage of the tower (triple lancets per face).
import { fbox, openingOutline, flatRing, band, rgb, lathe, cyl } from './geom.js';

/** Stone tracery inside a pointed opening o (absolute y): mullions, sub-arches, oculus + quatrefoil. */
function tracery(kit, o, lights = 2) {
  const { env } = kit;
  kit.deco((B, W, lod) => {
    if (lod === 'far') return;
    B.use(env.wallMat);
    const col = rgb(env.pal.reveal, 1.05);
    const c0 = -0.22, c1 = -0.08; // tracery plane inside the reveal
    const w = o.w, R = 0.8 * w;
    const ys = o.y1 - Math.sqrt(R * R - (R - w / 2) ** 2); // springing of the main arch
    const bw = 0.11; // mullion half-width … full width 0.11
    const lw = (w - (lights - 1) * bw) / lights;
    // mullions
    for (let k = 1; k < lights; k++) {
      const s = o.s - w / 2 + k * lw + (k - 0.5) * bw;
      fbox(B, W, s - bw / 2, s + bw / 2, o.y0, ys + (lights === 2 ? 0.0 : -0.1), c0, c1, col);
    }
    // sub-arches over each light (pointed rings)
    for (let k = 0; k < lights; k++) {
      const s = o.s - w / 2 + lw / 2 + k * (lw + bw);
      const inner = openingOutline(s, lw, ys - lw, ys + lw * 0.62, 'pointed', { seg: 6 }).slice(2);
      const outer = openingOutline(s, lw, ys - lw, ys + lw * 0.62, 'pointed', { seg: 6, grow: 0.07 }).slice(2);
      flatRing(B, W, inner, outer, c1, col, { closed: false });
      band(B, W, outer, c0, c1, col, { closed: false });
    }
    // oculus in the head with a quatrefoil
    const r = Math.min(w * 0.3, (o.y1 - ys) * 0.42);
    const cyc = ys + lw * 0.62 + r + 0.05;
    if (cyc + r < o.y1 - 0.05) {
      const ring = (rr, n = 16) => { const p = []; for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; p.push([o.s + rr * Math.cos(t), cyc + rr * Math.sin(t)]); } return p; };
      flatRing(B, W, ring(r - 0.07), ring(r), c1, col);
      band(B, W, ring(r), c0, c1, col);
      // four cusps (small discs) pointing inward → quatrefoil silhouette
      for (let q = 0; q < 4; q++) {
        const t = Math.PI / 4 + (q * Math.PI) / 2;
        const cx = o.s + (r - 0.07) * Math.cos(t) * 0.78, cy = cyc + (r - 0.07) * Math.sin(t) * 0.78;
        const pts = [];
        for (let i = 0; i < 6; i++) { const u = (i / 6) * Math.PI * 2; pts.push([cx + r * 0.2 * Math.cos(u), cy + r * 0.2 * Math.sin(u)]); }
        for (let i = 0; i < 6; i++) B.tri(W(cx, cy, c1), W(pts[i][0], pts[i][1], c1), W(pts[(i + 1) % 6][0], pts[(i + 1) % 6][1], c1), col);
      }
      // fill between the sub-arches and the oculus (spandrel plates)
      const sL = o.s - w / 2, sR = o.s + w / 2;
      B.quad(W(sL, ys + lw * 0.62, c1 - 0.005), W(o.s - r, cyc, c1 - 0.005), W(o.s - r * 0.7, cyc - r * 0.7, c1 - 0.005), W(o.s - 0.05, ys + lw * 0.62, c1 - 0.005), col);
      B.quad(W(o.s + 0.05, ys + lw * 0.62, c1 - 0.005), W(o.s + r * 0.7, cyc - r * 0.7, c1 - 0.005), W(o.s + r, cyc, c1 - 0.005), W(sR, ys + lw * 0.62, c1 - 0.005), col);
    }
  });
}

/** Pointed window with chamfered surround, hood moulding and tracery. */
function lancet(kit, s, y0, y1, w, { lights = 2, hood = true, depth = 0.5 } = {}) {
  const o = { s, w, y0, y1, shape: 'pointed', glazing: 'leaded', bars: [Math.max(1, lights * 2), Math.max(2, Math.round((y1 - y0) / 0.7))], depth, seg: 10 };
  if (!kit.open(o)) return false;
  if (lights > 1) tracery(kit, o, lights);
  kit.deco((B, W, lod) => {
    if (lod === 'far') return;
    B.use(kit.env.wallMat);
    const col = rgb(kit.env.pal.wall, 0.96);
    // splayed outer order (chamfer) + hood mould
    const inner = openingOutline(s, w, y0, y1, 'pointed', { seg: 10 });
    const outer = openingOutline(s, w, y0, y1, 'pointed', { seg: 10, grow: 0.16 });
    const ii = inner.slice(1).concat([inner[0]]), oo = outer.slice(1).concat([outer[0]]);
    // chamfer: from outer (c = 0) to inner (c = −0.12)
    for (let i = 0; i + 1 < ii.length - 1; i++) B.quad(W(oo[i][0], oo[i][1], 0), W(ii[i][0], ii[i][1], -0.12), W(ii[i + 1][0], ii[i + 1][1], -0.12), W(oo[i + 1][0], oo[i + 1][1], 0), col);
    if (hood) {
      const h0 = openingOutline(s, w, y0, y1, 'pointed', { seg: 10, grow: 0.2 }).slice(2);
      const h1 = openingOutline(s, w, y0, y1, 'pointed', { seg: 10, grow: 0.34 }).slice(2);
      const top = (p) => p[1] > y1 - w * 0.75 - 0.05;
      const a = h0.filter(top), b = h1.filter((p, i) => top(h0[i]));
      flatRing(B, W, a, b, 0.12, col, { closed: false });
      band(B, W, b, 0, 0.12, col, { closed: false });
    }
    // sloped sill
    B.quad(W(s - w / 2 - 0.12, y0 - 0.25, 0.12), W(s + w / 2 + 0.12, y0 - 0.25, 0.12), W(s + w / 2 + 0.12, y0, -0.12), W(s - w / 2 - 0.12, y0, -0.12), col);
  });
  return true;
}

/** Stepped buttress at s: width w, projection p at the foot, from y0 to y1 with two set-offs and a gabled top. */
export function buttress(kit, s, y0, y1, { w = 1.0, p = 1.3 } = {}) {
  kit.deco((B, W, lod) => {
    B.use(kit.env.wallMat);
    const col = rgb(kit.env.pal.wall, 0.94);
    const h = y1 - y0;
    const steps = lod === 'far' ? [[0, 1, p]] : [[0, 0.45, p], [0.45, 0.8, p * 0.75], [0.8, 1, p * 0.5]];
    for (const [a, b, pp] of steps) {
      const ya = y0 + h * a, yb = y0 + h * b;
      fbox(B, W, s - w / 2, s + w / 2, ya, yb, 0, pp, col, { top: false });
      // weathering slope at each set-off
      const pn = b < 1 ? pp * (b < 0.8 ? 0.75 : 0.66) : 0;
      B.quad(W(s - w / 2, yb, pp), W(s + w / 2, yb, pp), W(s + w / 2, yb + (pp - pn) * 0.7, pn), W(s - w / 2, yb + (pp - pn) * 0.7, pn), col);
      for (const sg of [-1, 1]) {
        const ss = s + sg * w / 2;
        B.tri(W(ss, yb, pp), W(ss, yb + (pp - pn) * 0.7, pn), W(ss, yb, pn), col);
      }
    }
  });
}

/** Nave / chapel / choir wall: a tracery window per bay, buttresses between bays. */
function gothic(kit, p) {
  const { g } = kit;
  const a = p.a ?? kit.s0 + 0.3, b = p.b ?? kit.s1 - 0.3;
  const n = p.bays ?? Math.max(1, Math.round((b - a) / (p.bay ?? 6)));
  const bw = (b - a) / n;
  const y0 = g + (p.sill ?? 4.0), y1 = p.head != null ? g + p.head : kit.top - (p.headGap ?? 1.4);
  for (let k = 0; k < n; k++) {
    const s = a + bw * (k + 0.5);
    if (p.skip?.includes(k)) continue;
    const w = Math.min(p.w ?? 2.2, bw * 0.55);
    if (y1 - y0 > w * 1.2) lancet(kit, s, y0, y1, w, { lights: p.lights ?? (w > 1.5 ? 2 : 1) });
    if (p.oculus) {
      const o = { s, w: 1.3, y0: y1 + 0.5, y1: y1 + 1.8, shape: 'round', glazing: 'leaded', bars: [1, 1], depth: 0.4, seg: 14 };
      // round window: approximate the circle by a round-headed opening (lower half hidden by a sill block)
      void o;
    }
  }
  if (p.buttress !== false) for (let k = 0; k <= n; k++) {
    if (p.endButtress === false && (k === 0 || k === n)) continue;
    const s = a + bw * k;
    buttress(kit, Math.min(kit.s1 - 0.5, Math.max(kit.s0 + 0.5, s)), Math.min(kit.cov.y0, g - 1), Math.min(kit.top - 0.8, g + (p.butH ?? 14)), { w: p.butW ?? 1.0, p: p.butP ?? 1.2 });
  }
  if (p.eave !== false) kit.mould(kit.top - 0.35, [[0, 0], [0.12, 0.05], [0.22, 0.15], [0.26, 0.3], [0.26, 0.35]], { far: false, probe: -0.5 });
  if (p.plinth !== false) kit.mould(g - 0.6, [[0.12, 0], [0.12, 0.85], [0.0, 1.05]], {});
}

/** Polygonal choir side: tall 2-light lancet, quatrefoil oculus above. */
function choir(kit, p) {
  const { g } = kit;
  const m = (kit.s0 + kit.s1) / 2;
  const w = Math.min(1.7, kit.len * 0.42);
  lancet(kit, m, g + 4.2, kit.top - 5.2, w, { lights: w > 1.4 ? 2 : 1 });
  // oculus with quatrefoil (round opening as a 'round' window whose bottom half is filled by tracery stone)
  const r = Math.min(0.85, kit.len * 0.2);
  const oc = { s: m, w: 2 * r, y0: kit.top - 3.9, y1: kit.top - 3.9 + 2 * r, shape: 'round', glazing: 'leaded', bars: [1, 1], depth: 0.35, seg: 12 };
  if (p.oculus !== false && kit.open(oc)) {
    kit.deco((B, W, lod) => {
      if (lod === 'far') return;
      B.use(kit.env.wallMat);
      const col = rgb(kit.env.pal.reveal, 1.05);
      const cy = oc.y1 - r;
      // lower half: stone filling to make the opening circular
      const pts = [];
      for (let i = 0; i <= 8; i++) { const t = Math.PI + (Math.PI * i) / 8; pts.push([m + r * Math.cos(t), cy + r * Math.sin(t)]); }
      for (let i = 0; i < 8; i++) {
        B.tri(W(m - r, oc.y0, 0), W(pts[i][0], pts[i][1], 0), W(pts[i + 1][0], pts[i + 1][1], 0), col);
      }
      B.tri(W(m - r, oc.y0, 0), W(pts[8][0], pts[8][1], 0), W(m + r, oc.y0, 0), col);
      // reveal of the lower half
      for (let i = 0; i < 8; i++) B.quad(W(pts[i][0], pts[i][1], 0), W(pts[i][0], pts[i][1], -0.35), W(pts[i + 1][0], pts[i + 1][1], -0.35), W(pts[i + 1][0], pts[i + 1][1], 0), col);
      // moulded ring + quatrefoil cusps
      const ring = (rr) => { const q = []; for (let i = 0; i < 16; i++) { const t = (i / 16) * Math.PI * 2; q.push([m + rr * Math.cos(t), cy + rr * Math.sin(t)]); } return q; };
      flatRing(B, W, ring(r), ring(r + 0.18), 0.06, col);
      for (let q = 0; q < 4; q++) {
        const t = (q * Math.PI) / 2 + Math.PI / 4;
        const cx = m + r * 0.62 * Math.cos(t), cyy = cy + r * 0.62 * Math.sin(t);
        const c = -0.15;
        const P = []; for (let i = 0; i < 7; i++) { const u = (i / 7) * Math.PI * 2; P.push([cx + r * 0.32 * Math.cos(u), cyy + r * 0.32 * Math.sin(u)]); }
        for (let i = 0; i < 7; i++) B.tri(W(cx, cyy, c), W(P[i][0], P[i][1], c), W(P[(i + 1) % 7][0], P[(i + 1) % 7][1], c), col);
      }
    });
  }
  kit.mould(kit.top - 0.35, [[0, 0], [0.12, 0.05], [0.22, 0.15], [0.26, 0.3], [0.26, 0.35]], { far: false, probe: -0.5 });
  kit.mould(g - 0.6, [[0.12, 0], [0.12, 0.85], [0.0, 1.05]], {});
  kit.mould(g + 3.6, [[0, 0], [0.1, 0.05], [0.12, 0.15], [0.12, 0.2]], {}); // sill string course
}

/** West front: two tall 3-light windows under the hipped gable, pointed portal below. */
function west(kit, p) {
  const { g } = kit;
  const m = p.m ?? (kit.s0 + kit.s1) / 2;
  const gap = p.gap ?? 3.6;
  for (const sg of [-1, 1]) lancet(kit, m + sg * gap / 2 + (p.shift ?? 0), g + (p.sill ?? 6.6), g + (p.head ?? 16.0), p.w ?? 2.9, { lights: 3, depth: 0.6 });
  // portal: pointed arch, moulded orders, timber doors
  const d = { s: m + (p.portalShift ?? 0), w: 2.4, y0: g + 0.05, y1: g + 4.4, shape: 'pointed', glazing: 'door', depth: 0.9, seg: 10 };
  if (kit.open(d)) {
    kit.deco((B, W, lod) => {
      if (lod === 'far') return;
      B.use(kit.env.wallMat);
      const col = rgb(kit.env.pal.wall, 0.95);
      for (let k = 1; k <= 3; k++) {
        const r0 = openingOutline(d.s, d.w, d.y0, d.y1, 'pointed', { seg: 10, grow: 0.16 * (k - 1) });
        const r1 = openingOutline(d.s, d.w, d.y0, d.y1, 'pointed', { seg: 10, grow: 0.16 * k });
        const i0 = r0.slice(1).concat([r0[0]]), i1 = r1.slice(1).concat([r1[0]]);
        flatRing(B, W, i0, i1, 0.06 * (4 - k) - 0.15, col, { closed: false });
        band(B, W, i1, -0.3, 0.06 * (4 - k) - 0.15, col, { closed: false });
      }
      // gabled hood over the portal
      const top = d.y1 + 0.9;
      B.quad(W(d.s - 2.1, d.y1 - 0.6, 0.25), W(d.s, top + 1.2, 0.25), W(d.s, top + 1.45, 0.25), W(d.s - 2.3, d.y1 - 0.5, 0.25), col);
      B.quad(W(d.s + 2.3, d.y1 - 0.5, 0.25), W(d.s, top + 1.45, 0.25), W(d.s, top + 1.2, 0.25), W(d.s + 2.1, d.y1 - 0.6, 0.25), col);
    });
  }
  if (p.buttress !== false) for (const s of p.butS ?? [kit.s0 + 0.6, kit.s1 - 0.6]) buttress(kit, s, g - 1, g + 15, { w: 1.1, p: 1.3 });
  kit.mould(g - 0.6, [[0.12, 0], [0.12, 0.85], [0.0, 1.05]], {});
  kit.mould(g + 5.9, [[0, 0], [0.1, 0.05], [0.12, 0.15], [0.12, 0.2]], {});
  kit.mould(kit.top - 0.35, [[0, 0], [0.12, 0.05], [0.22, 0.15], [0.26, 0.3], [0.26, 0.35]], { far: false, probe: -0.5 });
}

/** Tower faces: lancet slits on the shaft, the belfry stage (triple lancets on colonnettes), quatrefoil frieze. */
function belfry(kit, p) {
  const { g } = kit;
  const top = p.top ?? 530.4;
  // the tower face only: a LOD2 facet can continue past the tower (e.g. the east face is coplanar with the
  // choir-arch gable), so the belfry stage uses the widest covered span just under the parapet, within [a, b]
  const spans = kit.spans(top - 1.0, Math.max(kit.s0, p.a ?? -Infinity), Math.min(kit.s1, p.b ?? Infinity));
  if (!spans.length) return;
  const [s0, s1] = spans.reduce((x, y) => (y[1] - y[0] > x[1] - x[0] ? y : x));
  const len = s1 - s0;
  if (len < 3) return;
  const m = (s0 + s1) / 2;
  const yb = top - 6.0, yt = top - 1.25;
  const aw = Math.min(5.6, len * 0.66);
  const lw = (aw - 2 * 0.24) / 3;
  for (let k = 0; k < 3; k++) {
    const s = m - aw / 2 + lw / 2 + k * (lw + 0.24);
    const o = { s, w: lw, y0: yb, y1: yt, shape: 'pointed', glazing: 'louvre', depth: 0.7, seg: 8 };
    kit.open(o, 0.05);
  }
  kit.deco((B, W, lod) => {
    B.use(kit.env.wallMat);
    const col = rgb(kit.env.pal.wall, 1.0);
    if (lod !== 'far') {
      // colonnettes between the openings + outer hood
      for (let k = 0; k <= 3; k++) {
        const s = m - aw / 2 - 0.12 + k * (lw + 0.24);
        const [x, , z] = W(s + 0.12, 0, 0.12);
        cyl(B, x, z, yb, yt - lw * 0.35, 0.1, 0.1, 8, col, { cap: false });
        fbox(B, W, s - 0.04, s + 0.28, yt - lw * 0.35, yt - lw * 0.35 + 0.18, -0.05, 0.3, col);
      }
      const h0 = openingOutline(m, aw + 0.3, yb, yt + 0.45, 'pointed', { seg: 12 }).slice(2);
      const h1 = openingOutline(m, aw + 0.3, yb, yt + 0.45, 'pointed', { seg: 12, grow: 0.16 }).slice(2);
      const keep = (q) => q[1] > yt - 1.2;
      const a = h0.filter(keep), b = h1.filter((q, i) => keep(h0[i]));
      flatRing(B, W, a, b, 0.14, col, { closed: false });
      band(B, W, b, 0, 0.14, col, { closed: false });
      // quatrefoil frieze under the parapet
      const n = Math.max(3, Math.floor((len - 1.6) / 1.05));
      for (let k = 0; k < n; k++) {
        const s = s0 + 0.8 + ((len - 1.6) * (k + 0.5)) / n;
        for (let q = 0; q < 4; q++) {
          const t = (q * Math.PI) / 2;
          const cx = s + 0.17 * Math.cos(t), cy = top - 0.55 + 0.17 * Math.sin(t);
          const P = []; for (let i = 0; i < 7; i++) { const u = (i / 7) * Math.PI * 2; P.push([cx + 0.16 * Math.cos(u), cy + 0.16 * Math.sin(u)]); }
          for (let i = 0; i < 7; i++) B.tri(W(cx, cy, 0.02), W(P[i][0], P[i][1], 0.02), W(P[(i + 1) % 7][0], P[(i + 1) % 7][1], 0.02), rgb('#2b2a27'));
        }
      }
      // gablets on the corner buttress set-offs (pointed little gables)
      for (const sg of [-1, 1]) {
        const s = sg < 0 ? s0 + 0.9 : s1 - 0.9;
        for (const yy of [yb - 1.2, yb - 6.5]) {
          B.quad(W(s - 0.55, yy, 0.35), W(s, yy + 0.9, 0.35), W(s, yy + 1.05, 0.35), W(s - 0.65, yy + 0.05, 0.35), col);
          B.quad(W(s + 0.65, yy + 0.05, 0.35), W(s, yy + 1.05, 0.35), W(s, yy + 0.9, 0.35), W(s + 0.55, yy, 0.35), col);
          fbox(B, W, s - 0.55, s + 0.55, yy - 2.4, yy, 0, 0.35, col);
        }
      }
    }
    // string course under the belfry and parapet cornice
    fbox(B, W, s0 - 0.15, s1 + 0.15, yb - 0.3, yb - 0.05, 0, 0.2, col);
    fbox(B, W, s0 - 0.25, s1 + 0.25, top - 0.15, top + 0.15, 0, 0.28, col);
  });
  // small slit windows lower down
  for (const y of p.slits ?? [g + 14, g + 22]) kit.open({ s: m, w: 0.35, y0: y, y1: y + 1.4, shape: 'pointed', glazing: 'void', depth: 0.4, seg: 6 }, 0.05);
}

/** South porch bay: two 2-light windows over a gabled door hood. */
function porch(kit, p) {
  const { g } = kit;
  const m = (kit.s0 + kit.s1) / 2;
  for (const sg of [-1, 1]) lancet(kit, m + sg * 1.25, g + 5.5, kit.top - 1.6, 1.4, { lights: 2, depth: 0.4 });
  const d = { s: m, w: 1.8, y0: g + 0.05, y1: g + 3.4, shape: 'pointed', glazing: 'door', depth: 0.6, seg: 8 };
  kit.open(d);
  kit.deco((B, W, lod) => {
    // little tiled hood on wooden brackets
    const y = g + 4.2;
    B.use('tiles');
    const tc = rgb(kit.env.pal.roof, 0.85);
    for (const sg of [-1, 1]) B.quad(W(m, y + 1.3, 0.1), W(m, y + 1.3, 1.9), W(m + sg * 1.7, y, 1.9), W(m + sg * 1.7, y, 0.1), tc);
    if (lod === 'far') return;
    B.use('paint');
    const wc = rgb('#4a3426');
    for (const sg of [-1, 1]) fbox(B, W, m + sg * 1.45 - 0.08, m + sg * 1.45 + 0.08, y - 1.1, y + 0.05, 0.05, 1.8, wc);
  });
  kit.mould(g - 0.6, [[0.12, 0], [0.12, 0.85], [0.0, 1.05]], {});
  kit.mould(kit.top - 0.35, [[0, 0], [0.12, 0.05], [0.22, 0.15], [0.26, 0.3], [0.26, 0.35]], { far: false, probe: -0.5 });
}

export const churchStyles = { gothic, choir, west, belfry, porch };
void lathe;
