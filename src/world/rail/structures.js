// Static rail structures merged into ONE mesh (struct material): platforms, rail bridge decks, buffer stops,
// catenary masts / portals / cantilevers / hangers, signals, point machines, lineside fences.
// Plain arrays, Node-safe. Owner: rail agent.
import { drain } from '../../core/slice.js';
import { hash01 } from './format.js';
import { openFloor, platformTops } from './platforms.js';

export class MeshBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.mat = []; this.idx = []; }
  get verts() { return this.pos.length / 3; }
  vert(p, n, c, m) { this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); this.mat.push(m[0], m[1], m[2], m[3] ?? 0); return this.verts - 1; }
  /** quad a b c d (counter-clockwise seen from the front), flat normal computed */
  quad(a, b, c, d, col, mat, mats) {
    const n = triNormal(a, b, c);
    const v = this.verts;
    this.vert(a, n, col, mats ? mats[0] : mat); this.vert(b, n, col, mats ? mats[1] : mat);
    this.vert(c, n, col, mats ? mats[2] : mat); this.vert(d, n, col, mats ? mats[3] : mat);
    this.idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  }
  /** convex polygon (counter-clockwise seen from the front), mat(p) for every corner p [x, y, z, …] */
  fan(P, mat, col = [1, 1, 1]) {
    const n = [0, 0, 0], v = this.verts; for (let i = 1; i + 1 < P.length; i++) { const c = cross(sub(P[i], P[0]), sub(P[i + 1], P[0])); for (let k = 0; k < 3; k++) n[k] += c[k]; }
    const u = scale(n, 1 / (len(n) || 1)); for (const p of P) this.vert(p, u, col, mat(p));
    for (let i = 1; i + 1 < P.length; i++) this.idx.push(v, v + i, v + i + 1);
  }
  /** Beam from p0 to p1 (centre line) with a w × h rectangular section; `up` orients the section. */
  beam(p0, p1, w, h, col, mat, up = [0, 1, 0]) {
    const t = sub(p1, p0); const L = len(t); if (L < 1e-5) return;
    const tz = scale(t, 1 / L);
    let u = sub(up, scale(tz, dot(up, tz)));
    if (len(u) < 1e-4) u = Math.abs(tz[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = sub(u, scale(tz, dot(u, tz)));
    u = scale(u, 1 / len(u));
    const r = cross(tz, u);
    const hw = w / 2, hh = h / 2;
    const c = (p, sr, su) => add(add(p, scale(r, sr * hw)), scale(u, su * hh));
    const A = [c(p0, -1, -1), c(p0, 1, -1), c(p0, 1, 1), c(p0, -1, 1)];
    const B = [c(p1, -1, -1), c(p1, 1, -1), c(p1, 1, 1), c(p1, -1, 1)];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(A[i], A[j], B[j], B[i], col, mat); }
    this.quad(A[3], A[2], A[1], A[0], col, mat); this.quad(B[0], B[1], B[2], B[3], col, mat);
  }
  /** Cylinder p0→p1 radius r, smooth normals, capped. */
  cyl(p0, p1, r, col, mat, seg = 10, cap = true) {
    const t = sub(p1, p0); const L = len(t); if (L < 1e-5) return;
    const tz = scale(t, 1 / L);
    let u = Math.abs(tz[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    u = sub(u, scale(tz, dot(u, tz))); u = scale(u, 1 / len(u));
    const w = cross(tz, u);
    const v0 = this.verts;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2;
      const n = add(scale(u, Math.cos(a)), scale(w, Math.sin(a)));
      this.vert(add(p0, scale(n, r)), n, col, mat);
      this.vert(add(p1, scale(n, r)), n, col, mat);
    }
    for (let i = 0; i < seg; i++) { const a = v0 + 2 * i; this.idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    if (cap) {
      const c1 = this.vert(p1, tz, col, mat); const s1 = this.verts;
      for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.vert(add(p1, add(scale(u, Math.cos(a) * r), scale(w, Math.sin(a) * r))), tz, col, mat); }
      for (let i = 0; i < seg; i++) this.idx.push(c1, s1 + i, s1 + i + 1);
    }
  }
  /** Oriented box: centre c (bottom centre if `base`), size [sx, sy, sz] in the yaw frame (x across, z along). */
  box(c, size, yaw, col, mat, base = true) {
    const [sx, sy, sz] = size;
    const cy = base ? c[1] + sy / 2 : c[1];
    const ax = [Math.cos(yaw), 0, -Math.sin(yaw)], az = [Math.sin(yaw), 0, Math.cos(yaw)];
    const p = (i, j, k) => [c[0] + ax[0] * i * sx / 2 + az[0] * k * sz / 2, cy + j * sy / 2, c[2] + ax[2] * i * sx / 2 + az[2] * k * sz / 2];
    const P = [p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)];
    this.quad(P[4], P[7], P[6], P[5], col, mat);           // top
    this.quad(P[0], P[1], P[2], P[3], col, mat);           // bottom
    this.quad(P[0], P[4], P[5], P[1], col, mat);           // -z
    this.quad(P[2], P[6], P[7], P[3], col, mat);           // +z
    this.quad(P[1], P[5], P[6], P[2], col, mat);           // +x
    this.quad(P[3], P[7], P[4], P[0], col, mat);           // -x
  }
  arrays() {
    return { position: new Float32Array(this.pos), normal: new Float32Array(this.nor), color: new Float32Array(this.col), mat: new Float32Array(this.mat), index: new Uint32Array(this.idx) };
  }
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
function triNormal(a, b, c) { const n = cross(sub(b, a), sub(c, a)); const L = len(n) || 1; return scale(n, 1 / L); }

// linear-ish albedo colours (vertex colours are linear in three.js)
const C = {
  concrete: [0.22, 0.215, 0.2], concreteDark: [0.13, 0.125, 0.118], galv: [0.2, 0.205, 0.205], galvDark: [0.12, 0.125, 0.125],
  black: [0.025, 0.025, 0.025], white: [0.75, 0.75, 0.72], red: [0.55, 0.03, 0.03], rust: [0.16, 0.08, 0.045],
  insul: [0.09, 0.045, 0.025], yellow: [0.6, 0.45, 0.04], grey: [0.25, 0.25, 0.24], fence: [0.2, 0.21, 0.2], coping: [0.42, 0.4, 0.36], course: [0.14, 0.073, 0.044], gap: [0.02, 0.017, 0.014], footing: [0.2, 0.17, 0.125],
};
const M = { concrete: [0.88, 0, 2], plain: [0.8, 0, 0], galv: [0.5, 0.65, 0], paint: [0.45, 0.1, 0], metal: [0.4, 0.8, 0], fence: [0.55, 0.6, 3] };

// The side of a platform at a track, from its edge down (w30; photos of 2010 to 2019): [m under the top, m out from the edge], and what lies between one corner and the next: a coping of pale concrete, under it the old edge,
// a course of brown stone that stands out; its foot goes down into the bed (null)
const SIDE = [[0, 0, C.coping, 0.85, 4], [0.28, 0, C.course, 0.95, 5], [0.32, 0.15, C.course, 0.95, 5], [0.52, 0.15, C.gap, 0.95, 2], [0.545, 0.12, C.footing, 0.95, 2], [null, 0.12]];

/**
 * Build all structures. data = decodeRail(); heightAt(x, z) → terrain y.
 * → { arrays, stats: {platforms, masts, portals, ...}, platformTops: [{L, R}] }
 */
export const buildStructures = (data, heightAt) => drain(structureSteps(data, heightAt));

/** The same in pieces (core/slice.js). */
export function* structureSteps(data, heightAt) {
  const B = new MeshBuilder();
  const RT = data.railTop, CW = data.cwH, SYS = data.sysH;

  // ---------------- platforms
  for (const pl of data.platforms) {
    yield;
    const L = pl.L, R = pl.R, n = L.length / 3;
    const both = pl.edges === 'both';
    const tops = [];
    const level = platformTops(pl, data, heightAt);
    for (let i = 0; i < n; i++) {
      const lx = L[3 * i], lz = L[3 * i + 1], rx = R[3 * i], rz = R[3 * i + 1];
      const W = Math.hypot(rx - lx, rz - lz);
      const mx = (lx + rx) / 2, mz = (lz + rz) / 2;
      const y = level[i];
      tops.push({ y, l: [lx, y, lz], m: [mx, y, mz], r: [rx, y, rz], W, yb: Math.min(L[3 * i + 2], R[3 * i + 2]) - 0.1 });
    }
    // winding: (l → next l) × (l → r) must point up for (l, l', m', m) to face the sky
    const d0 = [tops[1].l[0] - tops[0].l[0], tops[1].l[2] - tops[0].l[2]], d1 = [tops[0].r[0] - tops[0].l[0], tops[0].r[2] - tops[0].l[2]];
    const up = d0[1] * d1[0] - d0[0] * d1[1] > 0;
    const Q = (a, b, c, d, col, mat, mats) => (up ? B.quad(a, b, c, d, col, mat, mats) : B.quad(d, c, b, a, col, mat, mats && [mats[3], mats[2], mats[1], mats[0]]));
    const holes = pl.open.map(openFloor), run = ['l', 'r'].map((k) => { let s = 0; return tops.map((t, i) => (s += i ? Math.hypot(t[k][0] - tops[i - 1][k][0], t[k][2] - tops[i - 1][k][2]) : 0)); });       // m along each edge
    const corner = (t, k, q) => { const e = t[k], f = k === 'l' ? t.r : t.l, [d, o] = SIDE[q], w = o / t.W; return [e[0] + (e[0] - f[0]) * w, d === null ? t.yb : Math.max(t.yb, t.y - d), e[2] + (e[2] - f[2]) * w]; };
    for (let i = 0; i < n - 1; i++) {
      const a = tops[i], b = tops[i + 1];
      const eL = 0, eM = both ? a.W / 2 : a.W, eMb = both ? b.W / 2 : b.W, eR = both ? 0 : a.W, eRb = both ? 0 : b.W;
      const m = (e, s) => [s, 0, 1, e], [s0, s1] = [run[0][i], run[0][i + 1]];      // (asphalt: m along the platform in the place of the roughness)
      // top (two lanes so the edge distance is piecewise linear)
      for (const [P, E] of [[[a.l, b.l, b.m, a.m], [eL, 0, eMb, eM]], [[a.m, b.m, b.r, a.r], [eM, eMb, eRb, eR]]]) {
        const near = holes.filter((h) => h.near(P));
        const S = [s0, s1, s1, s0]; if (!near.length) { Q(...P, [1, 1, 1], null, E.map((e, k) => m(e, S[k]))); continue; }
        for (const F of near.reduce((L, h) => L.flatMap(h.round), [P.map((p, k) => [...p, E[k], S[k]])])) B.fan(up ? F : F.reverse(), (p) => m(p[3], p[4]));
      }
      // the sides; where no track runs along it a plain wall
      for (const [k, j] of both ? [['l', 0], ['r', 1]] : [['l', 0]]) for (let q = 0; q + 1 < SIDE.length; q++) {
        const [, , col, rough, kind] = SIDE[q], P = [corner(a, k, q), corner(b, k, q), corner(b, k, q + 1), corner(a, k, q + 1)], S = [run[j][i], run[j][i + 1], run[j][i + 1], run[j][i]].map((s) => [rough, 0, kind, s]);
        if (j) Q(...P, col, null, S); else Q(P[3], P[2], P[1], P[0], col, null, [S[3], S[2], S[1], S[0]]);
      }
      if (!both) Q(a.r, b.r, [b.r[0], b.yb, b.r[2]], [a.r[0], a.yb, a.r[2]], C.concreteDark, M.concrete);
    }
    // ends: a ramp down to the track bed over RAMP m (service ramp), side faces closed
    const RAMP = 6;
    for (const [t, t2, last] of [[tops[0], tops[1], false], [tops[n - 1], tops[n - 2], true]]) {
      const dx = t.m[0] - t2.m[0], dz = t.m[2] - t2.m[2], dl = Math.hypot(dx, dz) || 1;
      const ex = (dx / dl) * RAMP, ez = (dz / dl) * RAMP;
      const lo = (p) => [p[0] + ex, t.yb + 0.25, p[2] + ez];
      const m = (e) => [0.85, 0, 1, e];
      const eM = both ? t.W / 2 : t.W, eR = both ? 0 : t.W;
      const ord = last === up ? (a, b, c, d, col, mat, mats) => B.quad(a, b, c, d, col, mat, mats) : (a, b, c, d, col, mat, mats) => B.quad(d, c, b, a, col, mat, mats && [mats[3], mats[2], mats[1], mats[0]]);
      ord(t.l, lo(t.l), lo(t.m), t.m, [1, 1, 1], null, [m(0), m(0), m(eM), m(eM)]);
      ord(t.m, lo(t.m), lo(t.r), t.r, [1, 1, 1], null, [m(eM), m(eM), m(eR), m(eR)]);
      for (const k of both ? ['l', 'r'] : ['l']) {      // where the course of stone that stands out begins and ends
        const e = t[k], c = (q) => corner(t, k, q), mid = [e[0], t.y - SIDE[3][0], e[2]];
        for (const [F, col] of [[[c(1), c(2), c(3), mid], C.course], [[mid, c(4), c(5), [e[0], t.yb, e[2]]], C.footing]]) { const g = cross(sub(F[1], F[0]), sub(F[2], F[0])); B.fan(g[0] * ex + g[2] * ez > 0 ? F : F.reverse(), () => [0.95, 0, 2, 0], col); }
      }
      // ramp side faces
      ord([t.l[0], t.yb, t.l[2]], [lo(t.l)[0], t.yb, lo(t.l)[2]], lo(t.l), t.l, C.concreteDark, M.concrete);
      ord(t.r, lo(t.r), [lo(t.r)[0], t.yb, lo(t.r)[2]], [t.r[0], t.yb, t.r[2]], C.concreteDark, M.concrete);
    }
  }

  // ---------------- rail bridge decks: slab + parapet walls
  for (const P of data.bridges) {
    yield;
    const n = P.length / 3;
    if (n < 2) continue;
    const side = (i, o, dy) => {
      const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
      const dx = P[3 * b] - P[3 * a], dz = P[3 * b + 1] - P[3 * a + 1], Ld = Math.hypot(dx, dz) || 1;
      return [P[3 * i] - (dz / Ld) * o, P[3 * i + 2] + dy, P[3 * i + 1] + (dx / Ld) * o];
    };
    for (let i = 0; i < n - 1; i++) {
      for (const s of [-1, 1]) {
        // parapet: outer face, top, inner face
        const o0 = 3.25 * s, o1 = 3.55 * s;
        const ft = s > 0 ? (a, b, c, d) => B.quad(a, b, c, d, C.concrete, M.concrete) : (a, b, c, d) => B.quad(d, c, b, a, C.concrete, M.concrete);
        ft(side(i, o1, -1.15), side(i + 1, o1, -1.15), side(i + 1, o1, 0.95), side(i, o1, 0.95));
        ft(side(i, o1, 0.95), side(i + 1, o1, 0.95), side(i + 1, o0, 0.95), side(i, o0, 0.95));
        ft(side(i, o0, 0.95), side(i + 1, o0, 0.95), side(i + 1, o0, -0.3), side(i, o0, -0.3));
      }
      // soffit
      B.quad(side(i, -3.55, -1.15), side(i, 3.55, -1.15), side(i + 1, 3.55, -1.15), side(i + 1, -3.55, -1.15), C.concreteDark, M.concrete);
    }
  }

  // ---------------- buffer stops (steel frame, two buffers, white board with red band)
  for (const [x, z, y, hd] of data.buffers) {
    yield;
    const fx = Math.sin(hd), fz = -Math.cos(hd);   // towards the dead end
    const lx = -fz, lz = fx;
    const yR = y + RT;
    const at = (f, o, h) => [x + fx * f + lx * o, yR + h, z + fz * f + lz * o];
    for (const o of [-0.7535, 0.7535]) {
      B.beam(at(-1.2, o, -0.05), at(0, o, 1.0), 0.07, 0.14, C.rust, M.paint);      // inclined struts
      B.beam(at(0.1, o, -0.05), at(0, o, 1.05), 0.08, 0.14, C.rust, M.paint);      // rear posts
    }
    B.beam(at(-0.05, -1.25, 1.02), at(-0.05, 1.25, 1.02), 0.28, 0.34, C.black, M.paint);   // buffer beam
    for (const o of [-0.875, 0.875]) {
      B.cyl(at(-0.2, o, 1.02), at(-0.6, o, 1.02), 0.13, C.grey, M.metal, 10);
      B.cyl(at(-0.6, o, 1.02), at(-0.66, o, 1.02), 0.2, C.grey, M.metal, 12);
    }
    B.box(at(0.05, 0, 1.2), [0.75, 0.75, 0.04], hd, C.white, M.paint);
    B.box(at(0.03, 0, 1.45), [0.76, 0.25, 0.05], hd, C.red, M.paint);
  }

  // ---------------- point machines at switches
  for (const [x, z, y, hd] of data.switches) {
    yield;
    const o = hash01(Math.round(x * 10), Math.round(z * 10)) < 0.5 ? -1.55 : 1.55;
    const px = x + Math.cos(hd) * o, pz = z + Math.sin(hd) * o;
    B.box([px, y - 0.08, pz], [0.38, 0.32, 1.1], hd, C.grey, M.paint);
    B.beam([x - Math.cos(hd) * 0.9, y + 0.02, z - Math.sin(hd) * 0.9], [px, y + 0.02, pz], 0.05, 0.05, C.rust, M.paint);
  }

  // ---------------- catenary masts (H-beam) with cantilevers
  const ibeam = (x, z, y0, h, hd) => {
    // flanges face the track: the box frame's z axis = (sin yaw, cos yaw) = direction mast → track
    const yaw = Math.PI - hd;
    const az = [Math.sin(yaw), Math.cos(yaw)];
    for (const s of [-1, 1]) B.box([x + az[0] * 0.115 * s, y0, z + az[1] * 0.115 * s], [0.26, h, 0.022], yaw, C.galv, M.galv);
    B.box([x, y0, z], [0.016, h, 0.21], yaw, C.galv, M.galv);
    B.box([x, y0 + h, z], [0.3, 0.02, 0.28], yaw, C.galvDark, M.galv);
    B.box([x, y0 - 0.5, z], [0.85, 0.75, 0.85], yaw, C.concrete, M.concrete);   // foundation
  };
  for (const [x, z, y, hd, h] of data.masts) { ibeam(x, z, y, h, hd); yield; }
  for (const [mx, mz, tx, tz, yr] of data.cants) {
    yield;
    const dx = tx - mx, dz = tz - mz, L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const ySup = yr + CW + SYS, yCw = yr + CW;
    const reach = L + 0.35;
    // upper tube (messenger) and diagonal (contact wire registration)
    B.cyl([mx, ySup, mz], [mx + ux * reach, ySup, mz + uz * reach], 0.03, C.galv, M.galv, 6, false);
    B.cyl([mx, yCw - 0.15, mz], [mx + ux * (L - 0.5), ySup - 0.05, mz + uz * (L - 0.5)], 0.03, C.galv, M.galv, 6, false);
    B.cyl([mx + ux * 0.5, yCw + 0.35, mz + uz * 0.5], [mx + ux * (L - 0.3), yCw + 0.35, mz + uz * (L - 0.3)], 0.024, C.galv, M.galv, 6, false);
    B.beam([mx + ux * (L - 0.3), yCw + 0.35, mz + uz * (L - 0.3)], [tx, yCw + 0.02, tz], 0.025, 0.025, C.galvDark, M.galv); // steady arm
    // insulators (brown) near the mast
    B.cyl([mx + ux * 0.15, ySup, mz + uz * 0.15], [mx + ux * 0.6, ySup, mz + uz * 0.6], 0.06, C.insul, M.paint, 8, false);
    B.cyl([mx + ux * 0.15, yCw + 0.35, mz + uz * 0.15], [mx + ux * 0.55, yCw + 0.35, mz + uz * 0.55], 0.06, C.insul, M.paint, 8, false);
  }

  // ---------------- anchors at the end of a wire run: the contact and messenger wires are pulled down to the
  // mast, through a pulley to a tension weight stack hanging on the mast's back
  for (const [mx, mz, yr, ex, ez] of data.anchors || []) {
    yield;
    const dx = ex - mx, dz = ez - mz, L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const yCw = yr + CW, ySup = yCw + SYS;
    B.cyl([ex, yCw, ez], [mx + ux * 0.2, yCw + 0.45, mz + uz * 0.2], 0.008, C.galvDark, M.galv, 4, false);
    B.cyl([ex, ySup, ez], [mx + ux * 0.2, ySup - 0.15, mz + uz * 0.2], 0.008, C.galvDark, M.galv, 4, false);
    B.cyl([mx + ux * 0.25, yCw + 0.45, mz + uz * 0.25], [mx + ux * 0.25, ySup - 0.15, mz + uz * 0.25], 0.05, C.insul, M.paint, 8, false);
    B.cyl([mx - ux * 0.3, ySup + 0.1, mz - uz * 0.3], [mx - ux * 0.3, yr + 3.0, mz - uz * 0.3], 0.006, C.galvDark, M.galv, 4, false);
    B.box([mx - ux * 0.3, yr + 1.7, mz - uz * 0.3], [0.32, 1.3, 0.32], Math.atan2(ux, uz), C.concreteDark, M.galv);
    B.cyl([mx - ux * 0.3, ySup + 0.1, mz - uz * 0.3], [mx + ux * 0.1, ySup + 0.1, mz + uz * 0.1], 0.09, C.galvDark, M.galv, 8, false); // pulley
  }

  // ---------------- portals: two lattice masts + lattice girder
  const portalSegs = [];
  for (const [xa, za, ya, xb, zb, yb, yTop] of data.portals) {
    yield;
    const dx = xb - xa, dz = zb - za, L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const yaw = Math.atan2(dx, -dz);
    for (const [x, z, y] of [[xa, za, ya], [xb, zb, yb]]) {
      latticeMast(B, x, z, y, yTop + 0.6 - y, yaw);
    }
    // girder: 4 chords (0.9 m high, 0.7 m deep) + diagonals on both faces
    const H = 0.9, Dp = 0.35;
    const nx = -uz, nz = ux;
    const P = (t, s, h) => [xa + ux * t + nx * s, yTop + h, za + uz * t + nz * s];
    for (const s of [-Dp, Dp]) for (const h of [0, H]) B.beam(P(-0.2, s, h), P(L + 0.2, s, h), 0.07, 0.07, C.galv, M.galv);
    const step = 1.2;
    const k = Math.max(1, Math.round(L / step));
    for (let i = 0; i < k; i++) {
      const t0 = (i / k) * L, t1 = ((i + 1) / k) * L;
      for (const s of [-Dp, Dp]) B.beam(P(t0, s, i % 2 ? H : 0), P(t1, s, i % 2 ? 0 : H), 0.04, 0.04, C.galv, M.galv);
      if (i % 2 === 0) { B.beam(P(t0, -Dp, H), P(t0, Dp, H), 0.035, 0.035, C.galv, M.galv); B.beam(P(t0, -Dp, 0), P(t0, Dp, 0), 0.035, 0.035, C.galv, M.galv); }
    }
    portalSegs.push({ xa, za, ux, uz, L, yTop });
  }

  // hangers under portals for each wire support that sits on a portal line
  let hangers = 0;
  for (const w of data.wires) {
    yield;
    const P = w.P, n = P.length / 3;
    for (let i = 0; i < n; i++) {
      if (!w.m[i] || w.m[i] === 3) continue;
      const x = P[3 * i], z = P[3 * i + 1], yr = P[3 * i + 2];
      for (const ps of portalSegs) {
        const t = (x - ps.xa) * ps.ux + (z - ps.za) * ps.uz;
        if (t < 0 || t > ps.L) continue;
        const d = Math.abs((x - ps.xa) * -ps.uz + (z - ps.za) * ps.ux);
        if (d > 1.0) continue;
        const ySup = yr + CW + SYS;
        B.cyl([x, ps.yTop, z], [x, ySup - 0.2, z], 0.03, C.galv, M.galv, 6, false);
        B.cyl([x, ySup - 0.2, z], [x, ySup - 0.6, z], 0.055, C.insul, M.paint, 8, false);
        B.cyl([x, ySup - 0.6, z], [x, yr + CW + 0.3, z], 0.022, C.galv, M.galv, 6, false);
        hangers++;
        break;
      }
    }
  }

  // ---------------- signals (type N: black screen with a white-rimmed lamp field)
  for (const [x, z, y, face, kind, travel] of data.signals || []) {
    yield;
    const fx = Math.sin(face), fz = -Math.cos(face);
    const yaw = -face;
    if (kind === 1) {
      // on a gantry over the track: posts 3.4 m either side + beam at 7 m
      const lx = Math.cos(travel), lz = Math.sin(travel);
      const yb = y + RT + 7.0;
      for (const s of [-3.4, 3.4]) B.box([x + lx * s, y - 0.3, z + lz * s], [0.24, yb - y + 0.6, 0.24], travel, C.galv, M.galv);
      B.beam([x - lx * 3.6, yb + 0.2, z - lz * 3.6], [x + lx * 3.6, yb + 0.2, z + lz * 3.6], 0.3, 0.45, C.galv, M.galv);
      B.box([x + fx * 0.15, yb - 1.45, z + fz * 0.15], [0.62, 1.3, 0.22], yaw, C.black, M.paint);
      B.box([x + fx * 0.27, yb - 1.35, z + fz * 0.27], [0.5, 0.9, 0.02], yaw, [0.012, 0.012, 0.012], [0.25, 0, 0]);
    } else {
      const top = y + RT + 4.6;
      B.cyl([x, y - 0.2, z], [x, top, z], 0.07, C.galv, M.galv, 8);
      B.box([x + fx * 0.12, top - 1.35, z + fz * 0.12], [0.6, 1.25, 0.22], yaw, C.black, M.paint);
      B.box([x + fx * 0.24, top - 1.25, z + fz * 0.24], [0.48, 0.85, 0.02], yaw, [0.012, 0.012, 0.012], [0.25, 0, 0]);
      B.box([x, y - 0.25, z], [0.5, 0.35, 0.5], 0, C.concrete, M.concrete);
    }
  }

  // ---------------- lineside fences: posts every ~3 m, chain-link panels (alpha-tested), top tube
  let fenceLen = 0;
  yield;
  for (const [x0, z0, y0, x1, z1, y1] of data.fences || []) {
    yield;
    const L = Math.hypot(x1 - x0, z1 - z0);
    if (L < 0.1) continue;
    const H = 1.8;
    const s0 = fenceLen, s1 = fenceLen + L;
    fenceLen += L;
    // panel, both faces (aux = metres along the fence for the wire pattern)
    const a = [x0, y0 + 0.05, z0], b = [x1, y1 + 0.05, z1], c = [x1, y1 + H, z1], d = [x0, y0 + H, z0];
    const mf = (s) => [M.fence[0], M.fence[1], 3, s];
    B.quad(a, b, c, d, C.fence, null, [mf(s0), mf(s1), mf(s1), mf(s0)]);
    B.quad(b, a, d, c, C.fence, null, [mf(s1), mf(s0), mf(s0), mf(s1)]);
    B.cyl([x0, y0 + H, z0], [x1, y1 + H, z1], 0.022, C.galv, M.galv, 5, false);
    const posts = Math.max(1, Math.round(L / 3));
    for (let k = 0; k < posts; k++) {
      const f = k / posts;
      const px = x0 + (x1 - x0) * f, pz = z0 + (z1 - z0) * f, py = y0 + (y1 - y0) * f;
      B.cyl([px, py - 0.2, pz], [px, py + H + 0.05, pz], 0.03, C.galvDark, M.galv, 6);
    }
  }

  return { arrays: B.arrays(), stats: { hangers, fenceM: Math.round(fenceLen) } };
}

/** Square lattice mast (portal leg): 4 angle-iron corners, X-bracing. */
function latticeMast(B, x, z, y0, h, yaw) {
  const w0 = 0.42, w1 = 0.3;
  const ax = [Math.cos(yaw), Math.sin(yaw)], az = [-Math.sin(yaw), Math.cos(yaw)];
  const corner = (i, j, t) => {
    const w = w0 + (w1 - w0) * t;
    return [x + (ax[0] * i + az[0] * j) * w / 2, y0 + h * t, z + (ax[1] * i + az[1] * j) * w / 2];
  };
  const C4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [i, j] of C4) B.beam(corner(i, j, 0), corner(i, j, 1), 0.05, 0.05, C.galv, M.galv);
  const k = Math.max(2, Math.round(h / 0.8));
  for (let s = 0; s < k; s++) {
    const t0 = s / k, t1 = (s + 1) / k;
    for (let f = 0; f < 4; f++) {
      const [i0, j0] = C4[f], [i1, j1] = C4[(f + 1) % 4];
      B.beam(corner(i0, j0, s % 2 ? t0 : t1), corner(i1, j1, s % 2 ? t1 : t0), 0.025, 0.025, C.galv, M.galv);
    }
  }
  B.box([x, y0 - 0.5, z], [1.0, 0.8, 1.0], -yaw, C.concrete, M.concrete);
}
