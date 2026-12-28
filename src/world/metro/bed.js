// The bed of tram 5 as built (w19): a slab of washed concrete under both tracks with cross joints, a pale edge stone, gravel where the lanes keep away,
// concrete from kerb to kerb in the Rue de Genève east of Port-Franc, nothing where a carriageway of asphalt crosses. Node-safe. Owner: metro agent.
// Data: metro.json line.bed (pipeline/metro/build.py tram_bed): [x, z, north, south, kind] every 4 m along the middle between the tracks.
export const HALF = 3.2;         // m from the middle to the edge of the slab
export const FILL = 4.4;         // a carriageway nearer than this: the slab reaches it, no gravel between
const EDGE = 0.35, KERB = 0.3, STREET = 5.5, END = 3.1;        // edge stone, kerb of the gravel; widest concrete street; between the platforms of the terminus
export const UP = 0.05;          // over the ground, as the rails' foot (structures.js)
const JOINT = 6, RM = [0.92, 0, 0.3, 0], LOOSE = [0.97, 0, 1, 0];       // the third number: how speckled (material.js, onRoad)
const SLAB = [0.2, 0.197, 0.188], STONE = [0.36, 0.357, 0.348], GRAVEL = [0.17, 0.152, 0.13], SEAM = [0.115, 0.113, 0.108];

/** What lies between the middle and one side: { slab: edge of the slab, gravel: edge of the gravel (= slab: none) } */
export function side(d, kind) {
  if (kind === 1) return { slab: Math.min(d - 0.02, STREET), gravel: 0, stone: false };
  if (!d || d < HALF) return { slab: d ? HALF : END, gravel: 0, stone: true };
  if (d < FILL) return { slab: d, gravel: 0, stone: true };
  return { slab: HALF, gravel: d, stone: true };
}

/** Cross sections every `step` m: { x, z, nx, nz (to the south), s, kind, sides: [north, south] } */
export function sections(bed, step = 1) {
  const out = []; let s = 0;
  for (let i = 0; i + 1 < bed.length; i++) {
    const a = bed[i], b = bed[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / step));
    const dir = (k) => { const p = bed[Math.max(0, k - 1)], q = bed[Math.min(bed.length - 1, k + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; };
    const na = dir(i), nb = dir(i + 1), sa = [side(a[2], a[4]), side(a[3], a[4])], sb = [side(b[2], b[4]), side(b[3], b[4])];
    for (let k = 0; k < n + (i + 2 === bed.length ? 1 : 0); k++) {
      const t = k / n, mix = (u, v) => u + (v - u) * t, near = t < 0.5 ? a : b;
      out.push({ x: mix(a[0], b[0]), z: mix(a[1], b[1]), nx: mix(na[0], nb[0]), nz: mix(na[1], nb[1]), s: s + L * t, kind: near[4], sides: [0, 1].map((m) => {
        const p = sa[m], q = sb[m]; return { slab: mix(p.slab, q.slab), gravel: mix(p.gravel || p.slab, q.gravel || q.slab), stone: p.stone && q.stone };
      }) });
    }
    s += L;
  }
  return out;
}

/** The bed ends at the kerb of a platform: under it, it would show through from afar (the marks of a street are pulled toward the camera). stops: planStops() */
export function besideStops(S, stops) {
  let out = S;
  const mix = (p, q, t) => { const m = (u, v) => u + (v - u) * t, near = t < 0.5 ? p : q; return { ...near, x: m(p.x, q.x), z: m(p.z, q.z), nx: m(p.nx, q.nx), nz: m(p.nz, q.nz), s: m(p.s, q.s), sides: near.sides.map((g) => ({ ...g })) }; };
  for (const stop of stops) stop.sides.forEach((q, k) => {
    const cut = [];
    out.forEach((p, i) => {
      if (i) {      // a section close before and one close behind each end of the platform
        const o = out[i - 1], a = stop.off(o.x, o.z), b = stop.off(p.x, p.z), at = [];
        if (Math.abs(a[1]) < 20) for (const e of [q.start, q.end]) for (const d of [-0.01, 0.01]) { const t = (e + d - a[0]) / (b[0] - a[0]); if (t > 0 && t < 1) at.push(t); }
        for (const t of at.sort((u, v) => u - v)) cut.push(mix(o, p, t));
      }
      cut.push(p);
    });
    out = cut.map((p) => {
      const [a, b] = stop.off(p.x, p.z); if (a < q.start || a > q.end || Math.abs(b) > 20) return p;
      const sides = [...p.sides]; sides[k] = { slab: Math.min(sides[k].slab, Math.abs(q.kerb(a) - b)), gravel: 0, stone: false };
      return { ...p, sides };
    });
  });
  return out;
}

const YELLOW = [0.72, 0.42, 0.02], PAINT = [0.8, 0, 0, 0];
/** A crossing painted over the slab: bars along the tracks, between the rails and beside them, and a thin line on both sides of every rail. at: m along the bed */
export const BARS = [[-2.95, 0.42], [-1.77, 0.5], [0, 0.5], [1.77, 0.5], [2.95, 0.42], ...[-1.77, 1.77].flatMap((t) => [-0.86, -0.575, 0.575, 0.86].map((o) => [t + o, 0.1]))];
export const LONG = 3.6;

/** Draws the bed into the mesh of the marks (material.js `onRoad`). H(x, z): ground */
export function tramBed(B, bed, H, cross = [], stops = []) {
  const S = besideStops(sections(bed), stops), at = (p, o, up) => { const x = p.x + p.nx * o, z = p.z + p.nz * o; return [x, (H(x, z) ?? 0) + up, z]; };
  /** A band between the places u(p) and v(p) across the tracks, along all sections it exists in */
  const band = (u, v, col, up, rm = RM) => {
    let last = null;
    for (let i = 0; i < S.length; i++) {
      const p = S[i], a = u(p), b = v(p);
      if (p.kind === 2 || a == null || b == null || Math.abs(b - a) < 0.04) { last = null; continue; }
      const [q, r] = a < b ? [a, b] : [b, a];
      const m = B.vert(...at(p, q, up), 0, 1, 0, col, rm), n = B.vert(...at(p, r, up), 0, 1, 0, col, rm);
      if (last) B.idx.push(last[0], n, last[1], last[0], m, n);
      last = [m, n];
    }
  };
  [-1, 1].forEach((m, k) => {
    const slab = (p) => p.sides[k].slab - (p.sides[k].stone ? EDGE : 0), gravel = (p) => { const g = p.sides[k]; return g.gravel - g.slab > KERB + 0.2 ? g.gravel : null; }, n = 4;
    for (let i = 0; i < n; i++) band((p) => m * slab(p) * i / n, (p) => m * slab(p) * (i + 1) / n, SLAB, UP);
    band((p) => m * slab(p), (p) => (p.sides[k].stone ? m * p.sides[k].slab : null), STONE, UP + 0.01);
    for (let i = 0; i < 2; i++) band((p) => { const g = gravel(p); return g && m * (p.sides[k].slab + (g - KERB - p.sides[k].slab) * i / 2); }, (p) => { const g = gravel(p); return g && m * (p.sides[k].slab + (g - KERB - p.sides[k].slab) * (i + 1) / 2); }, GRAVEL, UP - 0.02, LOOSE);
    band((p) => { const g = gravel(p); return g && m * (g - KERB); }, (p) => { const g = gravel(p); return g && m * g; }, STONE, UP + 0.03);
  });
  for (const s of cross) {
    const i = Math.max(1, S.findIndex((p) => p.s >= s)), p = S[i], q = S[i - 1], l = Math.hypot(p.x - q.x, p.z - q.z), t = [(p.x - q.x) / l, (p.z - q.z) / l], n = 4;
    const v = (o, d) => { const x = p.x + p.nx * o + t[0] * d, z = p.z + p.nz * o + t[1] * d; return B.vert(x, (H(x, z) ?? 0) + UP + 0.012, z, 0, 1, 0, YELLOW, PAINT); };
    for (const [o, w] of BARS) for (let k = 0; k < n; k++) { const [d, e] = [k, k + 1].map((j) => (j / n - 0.5) * LONG), c = [v(o - w / 2, d), v(o - w / 2, e), v(o + w / 2, e), v(o + w / 2, d)]; B.idx.push(c[0], c[1], c[2], c[0], c[2], c[3]); }
  }
  // joints across, from edge stone to edge stone
  let due = JOINT;
  for (const p of S) {
    if (p.s < due) continue; due += JOINT; if (p.kind === 2) continue;
    const [a, b] = p.sides.map((g, k) => (k ? 1 : -1) * (g.slab - (g.stone ? EDGE : 0.02))), n = 8, t = [p.nz * 0.015, -p.nx * 0.015];
    const q = (o, d) => { const [x, y, z] = at(p, o, UP + 0.006); return [x + t[0] * d, y, z + t[1] * d]; };
    for (let i = 0; i < n; i++) { const u = a + (b - a) * i / n, v = a + (b - a) * (i + 1) / n; const k = [q(u, -1), q(v, -1), q(v, 1), q(u, 1)].map((c) => B.vert(...c, 0, 1, 0, SEAM, RM)); B.idx.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  }
}
