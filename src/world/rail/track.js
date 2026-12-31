// Track geometry: ballast bed strips, rails (merged), concrete sleepers (instanced near the focus).
// Builders return plain typed arrays (Node-safe, testable); index.js wraps them in three.js objects.
// Owner: rail agent.
import { drain } from '../../core/slice.js';
import { GAUGE_HALF } from './materials.js';

// Ballast cross-section (offset m, height m relative to the bed level = sleeper top)
const BALLAST = [[-4.4, -0.85], [-3.75, -0.4], [-3.05, -0.14], [-2.35, -0.05], [-1.6, -0.038], [-0.75, -0.03], [0.75, -0.03], [1.6, -0.038], [2.35, -0.05], [3.05, -0.14], [3.75, -0.4], [4.4, -0.85]];

// Rail profile (UIC 54-ish), x across, y up from the rail foot (on the sleeper top)
const RAIL = [[-0.075, 0.0], [-0.075, 0.012], [-0.012, 0.032], [-0.009, 0.045], [-0.009, 0.122], [-0.036, 0.133], [-0.036, 0.162],
  [-0.022, 0.172], [0.022, 0.172], [0.036, 0.162], [0.036, 0.133], [0.009, 0.122], [0.009, 0.045], [0.012, 0.032], [0.075, 0.012], [0.075, 0.0]];
// how bright each corner is: 1 polished by the wheels, a band of 4 to 5 cm in the middle of the head; 0 rusty; below 0 = dark, the web in the shade of the head
const SHINE = [0, 0, 0, -0.15, -0.6, -0.8, 0.08, 1, 1, 0.08, -0.8, -0.6, -0.15, 0, 0, 0], BAND = 7; // (the band's own face keeps its 1 to the edge)
const shineAt = (e, k) => (e === BAND ? 1 : e === BAND - 1 || e === BAND + 1 ? 0.08 : e === 5 || e === 9 ? 0.05 : SHINE[e + k]);

export const SLEEPER_STEP = 0.6;

/** Per-vertex frames of a [x,z,y] polyline: tangent (tx,tz), normal (nx,nz = left), arc length s. */
function frames(P) {
  const n = P.length / 3;
  const t = new Float32Array(n * 2), s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let dx = P[3 * b] - P[3 * a], dz = P[3 * b + 1] - P[3 * a + 1];
    const L = Math.hypot(dx, dz) || 1;
    t[2 * i] = dx / L; t[2 * i + 1] = dz / L;
    if (i > 0) s[i] = s[i - 1] + Math.hypot(P[3 * i] - P[3 * i - 3], P[3 * i + 1] - P[3 * i - 2]);
  }
  return { t, s, n };
}

/** Polyline [x,z,y] resampled so that no segment is longer than `step` (original vertices kept). */
export function densify(P, step) {
  const out = [P[0], P[1], P[2]];
  for (let i = 3; i < P.length; i += 3) {
    const L = Math.hypot(P[i] - P[i - 3], P[i + 1] - P[i - 2]);
    const m = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= m; k++) {
      const f = k / m;
      out.push(P[i - 3] + (P[i] - P[i - 3]) * f, P[i - 2] + (P[i + 1] - P[i - 2]) * f, P[i - 1] + (P[i + 2] - P[i - 1]) * f);
    }
  }
  return new Float32Array(out);
}

// Draping: where the terrain mesh rises above the ballast profile (DTM noise, platform-side ground, old
// embankments) the ballast vertices are lifted onto it (+ margin), at most LIFT[j] m, so no ground pokes
// through between tracks. The sleeper zone is never lifted above the sleeper bottoms.
const lift = (a) => (a <= 0.8 ? 0.02 : a <= 1.7 ? 0.07 : a <= 4 ? 0.55 : 0), LIFT = BALLAST.map(([o]) => lift(Math.abs(o)));
const DRAPE_STEP = 2.5;
// Side by side the beds of two tracks overlap. The shoulder that the ground lifts would come to lie on the bed next to it
// (w20: dark dents all along the line): where another track is nearer, it stays this much below that one's stones.
const UNDER = 0.03;
/** Height of the bed over its level, `a` m from the axis. */
const profile = (a) => {
  for (let j = BALLAST.length / 2; j < BALLAST.length; j++) if (a <= BALLAST[j][0]) {
    const [o, h] = BALLAST[j], [p, g] = BALLAST[j - 1];
    return a <= 0.75 ? h : g + (h - g) * (a - p) / (o - p);
  }
  return -1e9;
};
/** A corner `a` m from the axis, at the height `y`, as it is drawn on ground that lies at `g`. */
const drape = (a, y, g) => Math.max(y, Math.min(g + (a <= 3.1 ? 0.05 : 0), y + lift(a)));

/** (track, ring's x, z, bed level y, left normal nx, nz, out) → fills out with [offset, bed level] of each other track beside it, returns its length. */
function beside(polys) {
  const C = 9, grid = new Map(), key = (i, j) => i * 4096 + j;
  polys.forEach((P, t) => {
    for (let i = 0; i + 5 < P.length; i += 3) {
      const k = key(Math.floor((P[i] + P[i + 3]) / 2 / C), Math.floor((P[i + 1] + P[i + 4]) / 2 / C)), l = grid.get(k);
      if (l) l.push(t, i); else grid.set(k, [t, i]);
    }
  });
  return (t, x, z, y, nx, nz, out) => {
    let n = 0;
    const ci = Math.floor(x / C), cj = Math.floor(z / C);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = grid.get(key(ci + a, cj + b));
      if (l) for (let m = 0; m < l.length; m += 2) {
        if (l[m] === t) continue;
        const P = polys[l[m]], i = l[m + 1], ax = P[i] - x, az = P[i + 1] - z, bx = P[i + 3] - x, bz = P[i + 4] - z;
        const u = ax * nz - az * nx, v = bx * nz - bz * nx; // along the track: the ring's line is crossed where this is 0
        if (u === v || Math.min(u, v) > 0 || Math.max(u, v) < 0) continue;
        const f = u / (u - v), o = (ax + (bx - ax) * f) * nx + (az + (bz - az) * f) * nz, h = P[i + 2] + (P[i + 5] - P[i + 2]) * f;
        if (Math.abs(h - y) < 0.6 && Math.abs(o) > 0.3) { out[n++] = o; out[n++] = h; } // (another level: not the same bed)
      }
    }
    return n;
  };
}
// On a bridge the bed ends at the inner face of the parapet (structures.js: 3.25 m); its shoulders hung out over the street below (w19).
const BED_ON_BRIDGE = 3.2;

// Under a platform the shoulder of the bed runs on, and it stood in the stairs that come up through some of them (w30): there it ends at their walls.
const PARAPET = 0.17;
/** (x, z on the axis, left normal nx, nz, side: 1 left, -1 right) → how far the bed may reach to that side; stairs: [x, z, x, z, half width] each */
function room(stairs) {
  const S = stairs.map(([x, z, x1, z1, h]) => { const L = Math.hypot(x1 - x, z1 - z); return { x, z, dx: (x1 - x) / L, dz: (z1 - z) / L, L, h: h + PARAPET }; });
  return (x, z, nx, nz, side) => {
    let r = Infinity;
    for (const q of S) {
      const ax = x - q.x, az = z - q.z, u = ax * q.dx + az * q.dz, v = az * q.dx - ax * q.dz, c = nz * q.dx - nx * q.dz;
      if (Math.abs(v) > 9 || Math.abs(v) < q.h || Math.abs(c) < 0.5) continue;
      const o = ((v > 0 ? q.h : -q.h) - v) / c, at = u + o * (nx * q.dx + nz * q.dz);
      if (o * side > 0 && at > -DRAPE_STEP - 0.1 && at < q.L + DRAPE_STEP + 0.1) r = Math.min(r, Math.abs(o));
    }
    return r;
  };
}

/**
 * Ballast strips for all tracks → { position, normal, track (s, offset, kind + 0.5 where the sleepers are of concrete), index }.
 * heightAt(x, z) (optional): terrain mesh height, enables draping (tracks resampled every DRAPE_STEP m).
 * stairs: open stairs in the platforms (rail.json `open`), kept free.
 */
export function buildBallast(tracks, heightAt = null, stairs = []) {
  const polys = tracks.map((tr) => (heightAt ? densify(tr.P, DRAPE_STEP) : tr.P));
  let nv = 0, ni = 0;
  for (const P of polys) { const n = P.length / 3; nv += n * BALLAST.length; ni += (n - 1) * (BALLAST.length - 1) * 6; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), trk = new Float32Array(nv * 3);
  const idx = new Uint32Array(ni);
  let v = 0, k = 0;
  const next = heightAt && beside(polys), side = [], seen = new Float64Array(BALLAST.length), free = stairs.length ? room(stairs) : null;
  tracks.forEach((tr, ti) => {
    const P = polys[ti], { t, s, n } = frames(P);
    const v0 = v;
    for (let i = 0; i < n; i++) {
      const nx = -t[2 * i + 1], nz = t[2 * i]; // left normal (x,z)
      const v1 = v, near = next ? next(ti, P[3 * i], P[3 * i + 1], P[3 * i + 2], nx, nz, side) : 0, wide = [-1, 1].map((e) => (tr.bridge ? BED_ON_BRIDGE : free ? free(P[3 * i], P[3 * i + 1], nx, nz, e) : Infinity));
      for (let j = 0; j < BALLAST.length; j++, v++) {
        const h = BALLAST[j][1], o = Math.max(-wide[0], Math.min(wide[1], BALLAST[j][0]));
        const x = P[3 * i] + nx * o, z = P[3 * i + 1] + nz * o;
        let y = P[3 * i + 2] + h;
        seen[j] = y;
        if (heightAt) {
          const a = Math.abs(o), g = heightAt(x, z), own = y;
          if (LIFT[j]) y = drape(a, y, g);
          if (a > 1.7 && y > own) for (let m = 0; m < near; m += 2) {
            const d = Math.abs(o - side[m]);
            if (d < a - 0.05) y = Math.max(own, Math.min(y, drape(d, side[m + 1] + profile(d), g) - UNDER));
          }
          seen[j] = Math.max(y, g); // where the ground lies higher, it is what one sees
        }
        pos[3 * v] = x; pos[3 * v + 1] = y; pos[3 * v + 2] = z;
        trk[3 * v] = s[i]; trk[3 * v + 1] = o; trk[3 * v + 2] = tr.kind + (tr.concrete ? 0.5 : 0);
      }
      // section normal: slope of the neighbouring cross-section edges, as they lie
      for (let j = 0; j < BALLAST.length; j++) {
        const ja = Math.max(0, j - 1), jb = Math.min(BALLAST.length - 1, j + 1), w = v1 + j;
        const dO = BALLAST[jb][0] - BALLAST[ja][0], dH = seen[jb] - seen[ja];
        const L = Math.hypot(dO, dH);
        const cy = dO / L, co = -dH / L;
        nor[3 * w] = nx * co; nor[3 * w + 1] = cy; nor[3 * w + 2] = nz * co;
      }
    }
    const W = BALLAST.length;
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < W - 1; j++) {
      const a = v0 + i * W + j, b = a + W;
      // the section runs right→left (offset increasing = left), tangent forward: CCW from above = (a, a+1, b)
      idx[k++] = a; idx[k++] = a + 1; idx[k++] = b;
      idx[k++] = b; idx[k++] = a + 1; idx[k++] = b + 1;
    }
  });
  return { position: pos, normal: nor, track: trk, index: idx.subarray(0, k) };
}

/** Rail meshes (two rails per track, flat-shaded profile faces) → { position, normal, shine, index } */
export function buildRails(tracks) {
  const E = RAIL.length - 1; // faces per ring
  let nv = 0, ni = 0;
  for (const tr of tracks) { const n = tr.P.length / 3; nv += 2 * n * E * 2; ni += 2 * (n - 1) * E * 6; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), shine = new Float32Array(nv);
  const idx = new Uint32Array(ni);
  let v = 0, k = 0;
  for (const tr of tracks) {
    const P = tr.P, { t, n } = frames(P);
    for (const side of [-1, 1]) {
      const v0 = v;
      for (let i = 0; i < n; i++) {
        const nx = -t[2 * i + 1], nz = t[2 * i];
        const cx = P[3 * i] + nx * side * GAUGE_HALF, cz = P[3 * i + 1] + nz * side * GAUGE_HALF, cy = P[3 * i + 2];
        for (let e = 0; e < E; e++) {
          const a = RAIL[e], b = RAIL[e + 1];
          const dO = b[0] - a[0], dH = b[1] - a[1], L = Math.hypot(dO, dH) || 1;
          // outward normal of the profile edge (profile is ordered left→over the top→right; outward = (dH, -dO))
          const no = dH / L, ny = -dO / L;
          for (let q = 0; q < 2; q++) {
            const p = q ? b : a;
            pos[3 * v] = cx + nx * p[0]; pos[3 * v + 1] = cy + p[1]; pos[3 * v + 2] = cz + nz * p[0];
            nor[3 * v] = nx * -no; nor[3 * v + 1] = -ny; nor[3 * v + 2] = nz * -no;
            shine[v] = shineAt(e, q);
            v++;
          }
        }
      }
      const R = E * 2;
      for (let i = 0; i < n - 1; i++) for (let e = 0; e < E; e++) {
        const a = v0 + i * R + 2 * e, b = a + R;
        idx[k++] = a; idx[k++] = a + 1; idx[k++] = b;      // (until w30 the other way round: every rail was drawn inside out, its bright head left out)
        idx[k++] = a + 1; idx[k++] = b + 1; idx[k++] = b;
      }
    }
  }
  return { position: pos, normal: nor, shine, index: idx.subarray(0, k) };
}

/**
 * Sleeper placements: every SLEEPER_STEP m along each track, skipping spots already covered by another
 * track's sleeper (switches). → { x, z, y, yaw (Float32Array each), wood (Uint8Array), cells: Map(key → [i...]) }
 */
export const buildSleepers = (tracks, cell) => drain(sleeperSteps(tracks, cell));

/** The same in pieces (core/slice.js). */
export function* sleeperSteps(tracks, cell = 32) {
  const xs = [], zs = [], ys = [], yaw = [], wood = [];
  const grid = new Map();
  const key = (x, z) => `${Math.floor(x / 1.0)},${Math.floor(z / 1.0)}`;
  const near = (x, z) => {
    const gx = Math.floor(x), gz = Math.floor(z);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
      const l = grid.get(`${gx + a},${gz + b}`);
      if (l) for (const j of l) if (Math.hypot(xs[j] - x, zs[j] - z) < 0.5) return true;
    }
    return false;
  };
  const order = tracks.map((t, i) => i).sort((a, b) => tracks[a].kind - tracks[b].kind);
  for (const ti of order) {
    const tr = tracks[ti], P = tr.P, n = P.length / 3;
    let carry = SLEEPER_STEP * 0.5;
    for (let i = 0; i < n - 1; i++) {
      const x0 = P[3 * i], z0 = P[3 * i + 1], y0 = P[3 * i + 2];
      const dx = P[3 * i + 3] - x0, dz = P[3 * i + 4] - z0, dy = P[3 * i + 5] - y0;
      const L = Math.hypot(dx, dz);
      if (L < 1e-4) continue;
      let d = carry;
      while (d < L) {
        const f = d / L;
        const x = x0 + dx * f, z = z0 + dz * f;
        if (!near(x, z)) {
          const j = xs.length;
          xs.push(x); zs.push(z); ys.push(y0 + dy * f); yaw.push(Math.atan2(dx, dz)); wood.push(tr.concrete ? 0 : 1);
          const kk = key(x, z);
          if (!grid.has(kk)) grid.set(kk, []);
          grid.get(kk).push(j);
        }
        d += SLEEPER_STEP;
      }
      carry = d - L;
      if (i % 64 === 0) yield;
    }
    yield;
  }
  // bucket by cell
  const cells = new Map();
  for (let j = 0; j < xs.length; j++) {
    const ck = `${Math.floor(xs[j] / cell)},${Math.floor(zs[j] / cell)}`;
    if (!cells.has(ck)) cells.set(ck, []);
    cells.get(ck).push(j);
  }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs), y: Float32Array.from(ys), yaw: Float32Array.from(yaw), wood: Uint8Array.from(wood), cells, cell, count: xs.length };
}

/** B 70 concrete sleeper (2.6 × 0.26 × 0.21 m, tapered top), top face at y = 0. → { position, normal, index } */
export function sleeperGeometry() {
  const hl = 1.3, wb = 0.15, wt = 0.11, h = 0.21, wm = 0.09; // half length, half widths bottom/top, height, mid narrowing
  // vertices: per face (flat shading)
  const pos = [], nor = [], idx = [];
  const quad = (a, b, c, d, n) => {
    const v = pos.length / 3;
    for (const p of [a, b, c, d]) { pos.push(...p); nor.push(...n); }
    idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
  };
  // top: three sections (wider at the rail seats, narrower in the middle)
  const xs = [-hl, -0.45, 0.45, hl];
  const ws = [wt, wm, wm, wt];
  for (let i = 0; i < 3; i++) {
    quad([xs[i], 0, -ws[i]], [xs[i], 0, ws[i]], [xs[i + 1], 0, ws[i + 1]], [xs[i + 1], 0, -ws[i + 1]], [0, 1, 0]);
    // sides
    const s = (wb - wt) / h;
    quad([xs[i], 0, ws[i]], [xs[i], -h, ws[i] + (wb - wt)], [xs[i + 1], -h, ws[i + 1] + (wb - wt)], [xs[i + 1], 0, ws[i + 1]], norm([0, (wb - wt) / h, 1]));
    quad([xs[i + 1], 0, -ws[i + 1]], [xs[i + 1], -h, -ws[i + 1] - (wb - wt)], [xs[i], -h, -ws[i] - (wb - wt)], [xs[i], 0, -ws[i]], norm([0, (wb - wt) / h, -1]));
    void s;
  }
  // ends
  quad([hl, 0, wt], [hl, -h, wb], [hl, -h, -wb], [hl, 0, -wt], [1, 0, 0]);
  quad([-hl, 0, -wt], [-hl, -h, -wb], [-hl, -h, wb], [-hl, 0, wt], [-1, 0, 0]);
  return { position: new Float32Array(pos), normal: new Float32Array(nor), index: new Uint16Array(idx) };
}

function norm(v) { const L = Math.hypot(...v); return v.map((c) => c / L); }
