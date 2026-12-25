// Gothic windows of the Église Saint-François (Node-safe): a pointed opening with stone tracery, splayed sides, hood mould and sill.
// kit: { env: { wallMat, pal }, open(o) → bool, deco(fn(B, W, lod)) } on a wall frame W(s, y, c).
import { fbox, openingOutline, flatRing, band, rgb } from './geom.js';

/** Stone tracery inside a pointed opening o (absolute y): mullions, sub-arches, oculus + quatrefoil. */
export function tracery(kit, o, lights = 2) {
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
export function lancet(kit, s, y0, y1, w, { lights = 2, hood = true, depth = 0.5 } = {}) {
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
