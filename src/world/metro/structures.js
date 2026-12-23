// Open-air track structures, planned and meshed in plain JS (Node-safe: no three.js, no DOM).
// Owner: metro agent.
//
// planStructures(data, hf) turns the track centrelines of metro.json into a plan:
//   runs     visible stretches per line/track with a kind: 'trench' (m2 at grade between walls), 'bridge'
//            (m2 decks), 'ballast' (m1 at grade), 'viaduct' (m1), 'street' (tram 5 rails in the road)
//   walls    fences / parapets the bike can't pass: [{a:[x,z], b:[x,z], y0, y1, kind}]  → colliders.json
//   piers    viaduct piers [{x, z, y0, y1, h, w, d}]                                 → colliders.json
//   poles    catenary masts [{x, z, y, h, heading, arm, wireY}]
//   portals  tunnel mouths [{x, z, y, heading, top}]
// buildStatic(plan, ...) meshes it into one vertex-coloured buffer set (see material.js createStaticMaterial):
// position, normal, color, aRM (roughness, metalness, grime, emissive), aUv (sign atlas or −1).
// The rubber-tyred m2 track (photos Metro_M2_Lausanne.jpg, TL_243-III.jpg): concrete slab, two steel running
// tracks for the tyres, the safety rails and sleepers between them, guide bars, a raised divider between
// the two tracks, gratings, grey concrete walls with a steel cable railing. The m1 (standard gauge, 750 V
// catenary) sits on ballast and on a concrete viaduct; tram 5 has grooved rails in a concrete slab.
import { Track, F_OPEN, F_BRIDGE, F_COVERED, F_CORE } from './track.js';

const STEP = 2.0;
export const M2 = { wall: 2.45, wallT: 0.28, gauge: 1.435 };
export const M1 = { fence: 3.1, deckW: 2.75 };

/** sample a track between s0 and s1 every ~step metres → [{x, y, z, tx, tz, rx, rz, s}] (r = right normal) */
export function samplePath(tr, s0, s1, step = STEP) {
  const n = Math.max(1, Math.ceil((s1 - s0) / step));
  const out = [];
  const p = {}, q = {};
  for (let i = 0; i <= n; i++) {
    const s = s0 + ((s1 - s0) * i) / n;
    tr.at(s, p);
    tr.at(Math.min(s + 1, tr.length), q);
    let tx = q.x - p.x, tz = q.z - p.z;
    if (Math.hypot(tx, tz) < 1e-6) { tr.at(Math.max(s - 1, 0), q); tx = p.x - q.x; tz = p.z - q.z; }
    const L = Math.hypot(tx, tz) || 1;
    tx /= L; tz /= L;
    out.push({ x: p.x, y: p.y, z: p.z, tx, tz, rx: -tz, rz: tx, s });
  }
  return out;
}

function off(P, o) { return [P.x + P.rx * o, P.z + P.rz * o]; }

/**
 * Plan every open-air structure. `hf` = {getHeight(x, z)}. Returns {runs, walls, piers, poles, portals, tracks}.
 */
export function planStructures(data, hf) {
  const H = (x, z) => { const h = hf.getHeight(x, z); return Number.isFinite(h) ? h : null; };
  const plan = { runs: [], walls: [], piers: [], poles: [], portals: [], tracks: {} };
  for (const line of data.lines) {
    const tracks = line.tracks.map((t) => new Track(t));
    plan.tracks[line.id] = tracks;
    tracks.forEach((tr, k) => {
      const other = tracks[1 - k];
      // visible runs: open air in the core, split into at-grade / bridge
      for (const [a, b] of tr.runs(F_OPEN | F_CORE, F_OPEN | F_CORE, 3)) {
        let s = a;
        while (s < b) {
          const br = (tr.flagsAt(s + 0.01) & F_BRIDGE) !== 0;
          let e = s;
          while (e < b && ((tr.flagsAt(e + 0.01) & F_BRIDGE) !== 0) === br) e = Math.min(b, e + 1);
          const P = samplePath(tr, s, e);
          // which side is the other track on? (+1 right, −1 left, 0 single track)
          const mid = P[P.length >> 1];
          const pr = other.project(mid.x, mid.z);
          let side = 0;
          if (pr.d > 1.2 && pr.d < 12) side = Math.sign((pr.x - mid.x) * mid.rx + (pr.z - mid.z) * mid.rz);
          const kind = line.kind === 'tram' ? 'street' : line.kind === 'm2' ? (br ? 'bridge' : 'trench') : (br ? 'viaduct' : 'ballast');
          plan.runs.push({ line: line.id, kind, k, s0: s, s1: e, P, side, single: pr.d < 1.2 });
          s = e;
        }
      }
      // tunnel portals: open ↔ tunnel/covered transitions inside the core
      for (let i = 1; i < tr.n; i++) {
        const a = tr.flags[i - 1], b = tr.flags[i];
        const openA = (a & F_OPEN) !== 0, openB = (b & F_OPEN) !== 0;
        if (openA === openB || !(a & F_CORE) || line.kind === 'tram') continue;
        const s = tr.s[i];
        const p = tr.at(s, {});
        const dir = openA ? 1 : -1; // tunnel lies towards +s when leaving open track
        const q = tr.at(Math.min(tr.length, Math.max(0, s + dir * 6)), {});
        const hIn = H(q.x, q.z) ?? p.y + 6;
        plan.portals.push({ line: line.id, k, x: p.x, z: p.z, y: p.y, heading: p.heading + (dir < 0 ? Math.PI : 0),
          top: Math.min(Math.max(p.y + 5.2, hIn + 0.4), p.y + 7.5), covered: ((openA ? b : a) & F_COVERED) !== 0 });
      }
    });
  }
  // dedupe portals of double track (the two tracks share one mouth)
  const ports = [];
  for (const p of plan.portals) {
    const q = ports.find((o) => o.line === p.line && Math.hypot(o.x - p.x, o.z - p.z) < 8);
    if (q) { q.x = (q.x + p.x) / 2; q.z = (q.z + p.z) / 2; q.y = Math.min(q.y, p.y); q.top = Math.max(q.top, p.top); q.double = true; }
    else ports.push({ ...p });
  }
  plan.portals = ports;

  // walls / fences / piers / poles per run
  for (const r of plan.runs) {
    const P = r.P;
    if (r.kind === 'trench' || r.kind === 'bridge') {
      // outer wall of each track (side away from the other track); single track: both sides
      const sides = r.side === 0 ? [-1, 1] : [-r.side];
      for (const sd of sides) {
        for (let i = 0; i + 1 < P.length; i++) {
          const a = off(P[i], sd * M2.wall), b = off(P[i + 1], sd * M2.wall);
          const ga = groundOut(H, P[i], sd);
          if (r.kind === 'bridge') {
            // deck parapet only: whatever passes under the deck stays free
            plan.walls.push({ a, b, y0: P[i].y - 0.3, y1: P[i].y + 2.3, kind: 'railing', line: r.line });
            continue;
          }
          const top = Math.max(wallTop(H, P[i], sd), wallTop(H, P[i + 1], sd));
          plan.walls.push({ a, b, y0: Math.min(P[i].y, ga ?? P[i].y) - 1.5, y1: top + 1.1, kind: 'wall', line: r.line });
        }
      }
      if (r.kind === 'bridge' && r.k === 0 && r.s1 - r.s0 > 60) {
        // Y-shaped forked concrete piers of the Pont Saint-Martin: spans ~27.75 + 32 + 27.75 m (Structurae);
        // centred between the two tracks
        const other = plan.tracks[r.line][1];
        for (const f of [0.317, 0.683]) {
          const s = r.s0 + (r.s1 - r.s0) * f;
          const P0 = samplePath(plan.tracks[r.line][0], s, s + 1, 1)[0];
          const pr = other ? other.project(P0.x, P0.z) : { x: P0.x, z: P0.z };
          const x = (P0.x + pr.x) / 2, z = (P0.z + pr.z) / 2;
          const g = H(x, z);
          if (g == null || P0.y - 1.9 - g < 3.5) continue;
          const top = P0.y - 1.9;
          plan.piers.push({ x, z, y0: g - 1, y1: top - 2.3, w: 1.1, d: 1.3, heading: Math.atan2(P0.tx, -P0.tz), fork: { top, spread: 2.3 } });
        }
      }
    } else if (r.kind === 'ballast' || r.kind === 'viaduct') {
      for (const sd of [-1, 1]) {
        for (let i = 0; i + 1 < P.length; i++) {
          const a = off(P[i], sd * (r.kind === 'viaduct' ? M1.deckW : M1.fence)), b = off(P[i + 1], sd * (r.kind === 'viaduct' ? M1.deckW : M1.fence));
          plan.walls.push({ a, b, y0: P[i].y - (r.kind === 'viaduct' ? 0.4 : 3), y1: P[i].y + 1.8, kind: r.kind === 'viaduct' ? 'railing' : 'wall', line: r.line });
        }
      }
      if (r.kind === 'viaduct') {
        const L = r.s1 - r.s0;
        const n = Math.max(1, Math.round(L / 30));
        for (let k = 1; k < n; k++) {
          const P0 = samplePath(plan.tracks[r.line][r.k], r.s0 + (L * k) / n, r.s0 + (L * k) / n + 1, 1)[0];
          const g = H(P0.x, P0.z);
          if (g == null || P0.y - g < 3) continue;
          plan.piers.push({ x: P0.x, z: P0.z, y0: g - 1, y1: P0.y - 1.9, w: 1.3, d: 2.4, heading: Math.atan2(P0.tx, -P0.tz) });
        }
      }
    }
    // catenary masts (m1 every 40 m on the right of travel; tram every 32 m on the outer side)
    if (r.line === 'm1' || r.line === 't5') {
      if (r.line === 'm1' && r.k === 1 && r.single) continue; // single track: one set of masts
      const sp = r.line === 'm1' ? 40 : 32;
      const sd = r.line === 'm1' ? 1 : (r.side === 0 ? 1 : -r.side);
      const o = r.line === 'm1' ? (r.kind === 'viaduct' ? 2.45 : 2.75) : 3.3;
      const tr = plan.tracks[r.line][r.k];
      for (let s = Math.ceil(r.s0 / sp) * sp; s < r.s1; s += sp) {
        const P0 = samplePath(tr, s, s + 1, 1)[0];
        const [x, z] = off(P0, sd * o);
        const g = r.kind === 'viaduct' ? P0.y : (H(x, z) ?? P0.y);
        plan.poles.push({ line: r.line, x, z, y: g, h: P0.y + (r.line === 'm1' ? 7.4 : 6.9) - g,
          ax: P0.x, az: P0.z, ay: P0.y, wireY: P0.y + (r.line === 'm1' ? 5.5 : 5.8), sd });
      }
    }
  }
  // footbridges over the open track (data.gaps): no fence collider under them (their deck is at the
  // level of the cutting's rim; the fence would stop riders on the bridge)
  const gaps = data.gaps || [];
  if (gaps.length) {
    plan.walls = plan.walls.filter((w) => {
      if (w.kind === 'railing') return true;
      const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
      return !gaps.some(([x, z, r]) => Math.hypot(mx - x, mz - z) < r + 2.5);
    });
  }
  return plan;
}

/**
 * Top of the m2 cutting wall at a path point on side sd (±1): at least 1.15 m above the track and 0.25 m
 * above the ground outside; the east wall is the tall retaining wall of the photos (≈ 2.6 m, slatted
 * screen on top), the west side a low parapet with a cable railing along the planted bank.
 */
export function wallTop(H, P, sd) {
  const g = groundOut(H, P, sd);
  const east = P.rx * sd > 0;
  return Math.max(P.y + (east ? 2.6 : 1.15), (g ?? P.y) + 0.25);
}

function groundOut(H, P, sd) {
  const x = P.x + P.rx * sd * (M2.wall + 0.9), z = P.z + P.rz * sd * (M2.wall + 0.9);
  return H(x, z);
}

// ---------------------------------------------------------------------------------------------- mesher
const C = {
  concrete: [0.44, 0.43, 0.4], concreteDark: [0.28, 0.27, 0.25], slab: [0.16, 0.145, 0.13],
  steel: [0.42, 0.42, 0.43], rail: [0.22, 0.13, 0.08], railHead: [0.6, 0.6, 0.6], rust: [0.24, 0.15, 0.09],
  grating: [0.24, 0.24, 0.24], ballast: [0.31, 0.29, 0.26], sleeper: [0.46, 0.45, 0.42], m2sleeper: [0.25, 0.19, 0.14], black: [0.015, 0.015, 0.015],
  railing: [0.5, 0.51, 0.52], mast: [0.33, 0.35, 0.36], tramSlab: [0.44, 0.43, 0.4], groove: [0.06, 0.06, 0.06],
  fence: [0.16, 0.2, 0.17],
};
// roughness, metalness, grime, emissive
const RM = {
  concrete: [0.88, 0, 1, 0], metal: [0.42, 0.85, 0.3, 0], rail: [0.55, 0.8, 0.6, 0], railHead: [0.25, 0.95, 0, 0],
  ballast: [0.97, 0, 0.6, 0], dark: [0.95, 0, 0, 0], grating: [0.6, 0.6, 0.4, 0], paint: [0.5, 0.2, 0.3, 0],
};

export class MeshBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; this.rm = []; this.uv = []; this.idx = []; this.n = 0; }
  vert(x, y, z, nx, ny, nz, c, rm, u = -1, v = -1) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.col.push(c[0], c[1], c[2]);
    this.rm.push(rm[0], rm[1], rm[2], rm[3]); this.uv.push(u, v);
    return this.n++;
  }
  /** flat quad a b c d (counter-clockwise seen from the front) */
  quad(a, b, c, d, col, rm, uv = null) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i0 = this.vert(...a, nx, ny, nz, col, rm, ...(uv ? uv[0] : [-1, -1]));
    const i1 = this.vert(...b, nx, ny, nz, col, rm, ...(uv ? uv[1] : [-1, -1]));
    const i2 = this.vert(...c, nx, ny, nz, col, rm, ...(uv ? uv[2] : [-1, -1]));
    const i3 = this.vert(...d, nx, ny, nz, col, rm, ...(uv ? uv[3] : [-1, -1]));
    this.idx.push(i0, i1, i2, i0, i2, i3);
  }
  /**
   * Sweep a closed/open 2D section along a path. section: [[o, h], ...] (o lateral to the right, h up from
   * the path y), each consecutive pair becomes a flat strip. `yFn(P, i)` overrides the base height.
   */
  sweep(P, section, col, rm, { close = false, yFn = null } = {}) {
    const m = section.length;
    const segs = close ? m : m - 1;
    for (let k = 0; k < segs; k++) {
      const s0 = section[k], s1 = section[(k + 1) % m];
      let prevA = -1, prevB = -1;
      for (let i = 0; i < P.length; i++) {
        const p = P[i];
        const y = yFn ? yFn(p, i) : p.y;
        const ax = p.x + p.rx * s0[0], az = p.z + p.rz * s0[0], ay = (typeof s0[1] === 'function' ? s0[1](p, i) : y + s0[1]);
        const bx = p.x + p.rx * s1[0], bz = p.z + p.rz * s1[0], by = (typeof s1[1] === 'function' ? s1[1](p, i) : y + s1[1]);
        // strip normal: perpendicular to the section edge, in the section plane
        const eo = s1[0] - s0[0], eh = by - ay;
        let no = eh, nh = -eo; // rotate (eo, eh) by −90°: points to the right of a→b
        const l = Math.hypot(no, nh) || 1; no /= l; nh /= l;
        const nx = p.rx * no, nz = p.rz * no;
        const ia = this.vert(ax, ay, az, nx, nh, nz, col, rm);
        const ib = this.vert(bx, by, bz, nx, nh, nz, col, rm);
        if (i > 0) this.idx.push(prevA, ia, ib, prevA, ib, prevB);
        prevA = ia; prevB = ib;
      }
    }
  }
  /** oriented box: centre (x, y0 base, z), heading h (radians, clockwise from north), size w (across) × d (along) × height */
  box(x, y0, z, h, w, d, height, col, rm, { top = true, bottom = false } = {}) {
    const fx = Math.sin(h), fz = -Math.cos(h); // forward
    const rx = -fz, rz = fx;                   // right
    const P = (a, b, y) => [x + rx * a + fx * b, y, z + rz * a + fz * b];
    const hw = w / 2, hd = d / 2, y1 = y0 + height;
    const c = [P(-hw, -hd, y0), P(hw, -hd, y0), P(hw, hd, y0), P(-hw, hd, y0)];
    const t = [P(-hw, -hd, y1), P(hw, -hd, y1), P(hw, hd, y1), P(-hw, hd, y1)];
    this.quad(c[0], c[1], t[1], t[0], col, rm); // back (−d)
    this.quad(c[1], c[2], t[2], t[1], col, rm); // right
    this.quad(c[2], c[3], t[3], t[2], col, rm); // front
    this.quad(c[3], c[0], t[0], t[3], col, rm); // left
    if (top) this.quad(t[0], t[1], t[2], t[3], col, rm);
    if (bottom) this.quad(c[3], c[2], c[1], c[0], col, rm);
  }
  /** segment tube (square section, cheap) from a to b with half size r */
  bar(a, b, r, col, rm) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const L = Math.hypot(dx, dy, dz) || 1;
    const t = [dx / L, dy / L, dz / L];
    let u = Math.abs(t[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let s = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    let sl = Math.hypot(...s); s = s.map((v) => v / sl);
    u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const corner = (p, a1, b1) => [p[0] + (s[0] * a1 + u[0] * b1) * r, p[1] + (s[1] * a1 + u[1] * b1) * r, p[2] + (s[2] * a1 + u[2] * b1) * r];
    const K = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      this.quad(corner(a, ...K[k]), corner(a, ...K[k1]), corner(b, ...K[k1]), corner(b, ...K[k]), col, rm);
    }
  }
  /** a free-standing quad panel carrying an atlas tile on both faces */
  sign(x, y0, z, h, w, height, uvRect, emit = 0) {
    const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
    const P = (a, y, d = 0) => [x + rx * a + fx * d, y, z + rz * a + fz * d];
    const [u0, v0, u1, v1] = uvRect;
    const rm = [0.35, 0, 0, emit];
    // front faces −forward (towards the viewer standing in front, i.e. at −d); back mirrored
    this.quad(P(-w / 2, y0, -0.061), P(w / 2, y0, -0.061), P(w / 2, y0 + height, -0.061), P(-w / 2, y0 + height, -0.061),
      [1, 1, 1], rm, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    this.quad(P(w / 2, y0, 0.061), P(-w / 2, y0, 0.061), P(-w / 2, y0 + height, 0.061), P(w / 2, y0 + height, 0.061),
      [1, 1, 1], rm, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  }
  arrays() {
    return {
      position: Float32Array.from(this.pos), normal: Float32Array.from(this.nor), color: Float32Array.from(this.col),
      aRM: Float32Array.from(this.rm), aUv: Float32Array.from(this.uv),
      index: (this.n > 65535 ? Uint32Array : Uint16Array).from(this.idx), triangles: this.idx.length / 3,
    };
  }
}

/** railing on top of a polyline of [x, y, z] points (posts every ~2 m, handrail + cables) */
function railing(B, pts, h = 1.1, cables = 4, col = C.railing) {
  let acc = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]);
    if (i === 0 || i === pts.length - 1 || acc >= 1.95) {
      acc = 0;
      const p = pts[i];
      B.bar([p[0], p[1], p[2]], [p[0], p[1] + h, p[2]], 0.025, col, RM.metal);
    }
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    B.bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.025, col, RM.metal);
    for (let c = 1; c <= cables; c++) {
      const y = (h * c) / (cables + 1);
      B.bar([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.005, col, RM.metal);
    }
  }
}

/** slatted screen (vertical grey-brown slats 0.09 m every 0.13 m between posts) on a polyline */
function slatScreen(B, pts, h) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.round(L / 0.13));
    const hd = Math.atan2(b[0] - a[0], -(b[2] - a[2]));
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const shade = 0.36 + 0.06 * Math.sin(k * 12.9898 + i * 4.1);
      B.box(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, hd, 0.03, 0.09, h,
        [shade, shade * 0.97, shade * 0.92], RM.concrete, { top: true });
    }
    B.bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.03, C.railing, RM.metal);
  }
}

/**
 * Mesh the plan. hf: {getHeight}. signs: {tile(name) → [u0, v0, u1, v1]} for entrance totems (optional).
 * Returns { opaque: arrays(), glass: arrays(), wires: {position, aWire, index} }.
 */
export function buildStatic(plan, hf, { entrances = [], tile = null, stairwells = [] } = {}) {
  const B = new MeshBuilder();
  const G = new MeshBuilder(); // glass
  const W = new WireBuilder();
  const H = (x, z) => { const h = hf.getHeight(x, z); return Number.isFinite(h) ? h : null; };
  for (const r of plan.runs) {
    const P = r.P;
    if (r.kind === 'trench' || r.kind === 'bridge') m2Track(B, r, H);
    else if (r.kind === 'ballast' || r.kind === 'viaduct') m1Track(B, r);
    else if (r.kind === 'street') tramTrack(B, r);
    void P;
  }
  for (const p of plan.piers) {
    B.box(p.x, p.y0, p.z, p.heading, p.d, p.w, p.y1 - p.y0, C.concrete, RM.concrete);
    if (p.fork) {
      // two arms leaning out to the box webs, stepped in 4 pieces each, and a bearing plinth under each arm
      const rx = Math.cos(p.heading), rz = Math.sin(p.heading), n = 4, h = (p.fork.top - p.y1) / n;
      for (const sd of [-1, 1]) {
        for (let k = 0; k < n; k++) {
          const o = sd * (0.35 + ((p.fork.spread - 0.35) * (k + 0.5)) / n);
          B.box(p.x + rx * o, p.y1 + h * k - 0.05, p.z + rz * o, p.heading, 0.75, p.w * 0.9, h + 0.1, C.concrete, RM.concrete);
        }
      }
      continue;
    }
    B.box(p.x, p.y1 - 0.6, p.z, p.heading, p.d + 1.6, p.w + 0.3, 0.6, C.concrete, RM.concrete); // pier cap
  }
  for (const p of plan.portals) portal(B, p);
  catenary(B, W, plan);
  for (const e of entrances) entrance(B, G, e, H, tile);
  for (const sw of stairwells) stairwell(B, G, sw, H, tile);
  return { opaque: B.arrays(), glass: G.arrays(), wires: W.arrays() };
}

function m2Track(B, r, H) {
  const P = r.P;
  const outer = r.side === 0 ? [-1, 1] : [-r.side];
  const inner = r.side === 0 ? [] : [r.side];
  const g = M2.gauge / 2;
  // concrete slab (under everything), with a deck girder on bridges
  if (r.kind === 'bridge') {
    // Pont Saint-Martin (2007, under the Pont Bessières): a concrete box girder with chamfered cantilever edges
    // (photos: the thin edge, the sloped soffit back to the narrower box), not a plain rectangle
    const ow = outer.length === 2 ? -M2.wall - M2.wallT : (outer[0] < 0 ? -M2.wall - M2.wallT : -2.0);
    const ow2 = outer.length === 2 ? M2.wall + M2.wallT : (outer[0] > 0 ? M2.wall + M2.wallT : 2.0);
    const L0 = ow < -2.1, R0 = ow2 > 2.1;   // outer edge on that side (cantilever + chamfer)
    const prof = L0 ? [[ow, 0], [ow, -0.32], [ow + 1.5, -1.0], [ow + 1.5, -1.9]] : [[ow, 0], [ow, -1.9]];
    prof.push(...(R0 ? [[ow2 - 1.5, -1.9], [ow2 - 1.5, -1.0], [ow2, -0.32], [ow2, 0]] : [[ow2, -1.9], [ow2, 0]]));
    B.sweep(P, prof, C.concrete, RM.concrete);
  }
  B.sweep(P, [[-2.0, 0.02], [2.0, 0.02]].reverse(), C.slab, RM.concrete);
  // sleepers every 0.65 m (between the running tracks)
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = ((a.s / 0.65) % 1) * 0; d < L; d += 0.65) {
      const t = d / L;
      const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t;
      B.box(x, y + 0.02, z, Math.atan2(a.tx, -a.tz), 1.9, 0.24, 0.12, C.m2sleeper, RM.ballast, {});
    }
  }
  // safety rails (steel, standard gauge)
  for (const s of [-1, 1]) {
    const o = s * g;
    B.sweep(P, [[o - 0.06, 0.14], [o - 0.035, 0.29], [o + 0.035, 0.29], [o + 0.06, 0.14]], C.rail, RM.rail);
    B.sweep(P, [[o - 0.035, 0.295], [o + 0.035, 0.295]], C.railHead, RM.railHead);
  }
  // running tracks for the tyres (steel I-beams on concrete plinths)
  for (const s of [-1, 1]) {
    const o0 = s * 0.86, o1 = s * 1.2;
    const a = Math.min(o0, o1), b = Math.max(o0, o1);
    B.sweep(P, [[a, 0.02], [a, 0.24], [b, 0.24], [b, 0.02]], C.concrete, RM.concrete);
    B.sweep(P, [[a + 0.02, 0.3], [b - 0.02, 0.3]], C.steel, RM.metal);
    B.sweep(P, [[a + 0.02, 0.24], [a + 0.02, 0.3]], C.rust, RM.rail);
    B.sweep(P, [[b - 0.02, 0.3], [b - 0.02, 0.24]], C.rust, RM.rail);
  }
  // guide bars (lateral, both sides)
  for (const s of [-1, 1]) {
    const o = s * 1.42;
    B.sweep(P, s < 0 ? [[o, 0.12], [o, 0.48], [o - 0.08, 0.48]] : [[o + 0.08, 0.48], [o, 0.48], [o, 0.12]], C.steel, RM.metal);
  }
  // inner divider between the two tracks (concrete upstand with a steel cover)
  for (const s of inner) {
    const o = s * 1.62, o2 = s * 1.78;
    B.sweep(P, s > 0 ? [[o, 0.02], [o, 0.75], [o2, 0.75]] : [[o2, 0.75], [o, 0.75], [o, 0.02]], C.concrete, RM.concrete);
  }
  // outer walkway (grating) + wall + railing
  for (const s of outer) {
    const w0 = s * 1.6, w1 = s * M2.wall;
    B.sweep(P, s > 0 ? [[w0, 0.42], [w1, 0.42]] : [[w1, 0.42], [w0, 0.42]], C.grating, RM.grating);
    B.sweep(P, s > 0 ? [[w0, 0.02], [w0, 0.42]] : [[w0, 0.42], [w0, 0.02]], C.concreteDark, RM.concrete);
    const tops = P.map((p) => (r.kind === 'bridge' ? p.y + 1.15 : wallTop(H, p, s)));
    const east = P[P.length >> 1].rx * s > 0 && r.kind !== 'bridge';
    const wi = s * M2.wall, wo = s * (M2.wall + M2.wallT);
    const bottom = r.kind === 'bridge' ? 0 : -1.5;
    const top = (p, i) => tops[i];
    // inner face, top, outer face
    B.sweep(P, s > 0 ? [[wi, bottom], [wi, top], [wo, top], [wo, bottom]] : [[wo, bottom], [wo, top], [wi, top], [wi, bottom]], C.concrete, RM.concrete);
    const top3 = P.map((p, i) => [p.x + p.rx * s * (M2.wall + M2.wallT / 2), tops[i], p.z + p.rz * s * (M2.wall + M2.wallT / 2)]);
    if (east) slatScreen(B, top3, 1.4);
    else railing(B, top3);
  }
  if (r.side === 0 && r.kind !== 'bridge') return;
}

function m1Track(B, r) {
  const P = r.P;
  if (r.k === 1 && r.single) return; // single track: drawn once
  const g = 0.7175;
  if (r.kind === 'viaduct') {
    const w = M1.deckW;
    B.sweep(P, [[-w - 0.25, 0.0], [-w - 0.25, -0.35], [-w + 0.6, -0.5], [-1.4, -1.9], [1.4, -1.9], [w - 0.6, -0.5], [w + 0.25, -0.35], [w + 0.25, 0.0]], C.concrete, RM.concrete);
    B.sweep(P, [[w + 0.25, 0], [w, 0], [w, 1.0], [w + 0.25, 1.0]].reverse(), C.concrete, RM.concrete);
    B.sweep(P, [[-w - 0.25, 1.0], [-w, 1.0], [-w, 0], [-w - 0.25, 0]].reverse(), C.concrete, RM.concrete);
    B.sweep(P, [[w + 0.25, 1.0], [w + 0.25, 0], [w + 0.25, -0.35]], C.concrete, RM.concrete);
    B.sweep(P, [[-w - 0.25, -0.35], [-w - 0.25, 0], [-w - 0.25, 1.0]], C.concrete, RM.concrete);
    B.sweep(P, [[-w - 0.25, 1.0], [-w, 1.0]], C.concrete, RM.concrete);
    B.sweep(P, [[w, 1.0], [w + 0.25, 1.0]], C.concrete, RM.concrete);
    B.sweep(P, [[-w, 0.0], [w, 0.0]].reverse(), C.concreteDark, RM.concrete);
    railing(B, P.map((p) => [p.x + p.rx * (w + 0.12), p.y + 1.0, p.z + p.rz * (w + 0.12)]), 0.4, 1);
    railing(B, P.map((p) => [p.x - p.rx * (w + 0.12), p.y + 1.0, p.z - p.rz * (w + 0.12)]), 0.4, 1);
  }
  // ballast shoulder
  B.sweep(P, [[-2.1, -0.4], [-1.55, 0.02], [1.55, 0.02], [2.1, -0.4]], C.ballast, RM.ballast);
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    for (let d = 0; d < L; d += 0.6) {
      const t = d / L;
      B.box(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 0.02, a.z + (b.z - a.z) * t, Math.atan2(a.tx, -a.tz), 2.4, 0.26, 0.16, C.sleeper, RM.concrete);
    }
  }
  for (const s of [-1, 1]) {
    const o = s * g;
    B.sweep(P, [[o - 0.07, 0.14], [o - 0.035, 0.3], [o + 0.035, 0.3], [o + 0.07, 0.14]], C.rail, RM.rail);
    B.sweep(P, [[o - 0.035, 0.305], [o + 0.035, 0.305]], C.railHead, RM.railHead);
  }
  if (r.kind === 'ballast') {
    for (const s of [-1, 1]) {
      const pts = P.map((p) => [p.x + p.rx * s * M1.fence, p.y - 0.4, p.z + p.rz * s * M1.fence]);
      railing(B, pts, 1.8, 5, C.fence);
    }
  }
}

function tramTrack(B, r) {
  const P = r.P;
  const yFn = (p) => p.y;
  B.sweep(P, [[-1.45, 0.012], [1.45, 0.012]].reverse(), C.tramSlab, RM.concrete, { yFn });
  for (const s of [-1, 1]) {
    const o = s * 0.7175;
    B.sweep(P, [[o - 0.06, 0.02], [o - 0.02, 0.02]].reverse(), C.railHead, RM.railHead, { yFn });
    B.sweep(P, [[o - 0.02, 0.02], [o + 0.02, 0.02]].reverse(), C.groove, RM.dark, { yFn });
    B.sweep(P, [[o + 0.02, 0.02], [o + 0.05, 0.02]].reverse(), C.railHead, RM.railHead, { yFn });
  }
}

function portal(B, p) {
  // headwall across the corridor with a dark recessed mouth (the trains are clipped at the mouth plane)
  const hw = p.double ? 5.0 : 2.9, mouth = p.double ? 3.9 : 2.0, mh = 4.4;
  const h = p.heading;
  const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
  const Q = (a, y, d) => [p.x + rx * a + fx * d, y, p.z + rz * a + fz * d];
  const y0 = p.y - 0.8, y1 = p.top;
  // face (towards −forward = open side): left pier, right pier, lintel
  const face = (a0, a1, b0, b1) => B.quad(Q(a1, b0, -0.01), Q(a0, b0, -0.01), Q(a0, b1, -0.01), Q(a1, b1, -0.01), C.concrete, RM.concrete);
  face(-hw, -mouth, y0, y1);
  face(mouth, hw, y0, y1);
  face(-mouth, mouth, p.y + mh, y1);
  // coping on top
  B.box(p.x + fx * 0.2, y1, p.z + fz * 0.2, h, hw * 2 + 0.2, 0.8, 0.25, C.concreteDark, RM.concrete);
  // recess: dark walls + ceiling going 9 m in
  const D = 9;
  B.quad(Q(-mouth, y0, 0), Q(-mouth, y0, D), Q(-mouth, p.y + mh, D), Q(-mouth, p.y + mh, 0), C.black, RM.dark);
  B.quad(Q(mouth, y0, D), Q(mouth, y0, 0), Q(mouth, p.y + mh, 0), Q(mouth, p.y + mh, D), C.black, RM.dark);
  B.quad(Q(-mouth, p.y + mh, 0), Q(-mouth, p.y + mh, D), Q(mouth, p.y + mh, D), Q(mouth, p.y + mh, 0), C.black, RM.dark);
  B.quad(Q(-mouth, p.y + mh, D), Q(-mouth, y0, D), Q(mouth, y0, D), Q(mouth, p.y + mh, D), C.black, RM.dark);
  // side wing walls back into the slope
  B.box(p.x + rx * (hw - 0.2) - fx * 2, y0, p.z + rz * (hw - 0.2) - fz * 2, h, 0.4, 4, y1 - y0 - 0.3, C.concrete, RM.concrete);
  B.box(p.x - rx * (hw - 0.2) - fx * 2, y0, p.z - rz * (hw - 0.2) - fz * 2, h, 0.4, 4, y1 - y0 - 0.3, C.concrete, RM.concrete);
}

// ---------------------------------------------------------------------------------------------- wires
export class WireBuilder {
  constructor() { this.pos = []; this.wire = []; this.idx = []; this.n = 0; }
  /** pts [[x, y, z], ...], radius r */
  line(pts, r) {
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2];
      const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      const p = pts[i];
      this.pos.push(...p, ...p);
      this.wire.push(tx, ty, tz, r, tx, ty, tz, -r);
      if (i > 0) { const k = this.n; this.idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      this.n += 2;
    }
  }
  arrays() {
    return { position: Float32Array.from(this.pos), aWire: Float32Array.from(this.wire),
      index: (this.n > 65535 ? Uint32Array : Uint16Array).from(this.idx) };
  }
}

function catenary(B, W, plan) {
  // masts + cantilevers (opaque), contact / messenger wires and droppers (wires)
  const byRun = new Map();
  for (const p of plan.poles) {
    const key = `${p.line}`;
    if (!byRun.has(key)) byRun.set(key, []);
    byRun.get(key).push(p);
  }
  for (const p of plan.poles) {
    const dx = p.ax - p.x, dz = p.az - p.z;
    const L = Math.hypot(dx, dz) || 1;
    const ux = dx / L, uz = dz / L;
    const top = p.y + p.h;
    // mast: steel H-section approximated by a slim box, concrete foundation
    B.box(p.x, p.y - 0.3, p.z, Math.atan2(ux, -uz), 0.5, 0.5, 0.5, C.concreteDark, RM.concrete);
    B.bar([p.x, p.y, p.z], [p.x, top, p.z], p.line === 'm1' ? 0.11 : 0.09, C.mast, RM.paint);
    // cantilever arm reaching over the track (+0.6 m beyond the centreline)
    const ex = p.ax + ux * 0.6, ez = p.az + uz * 0.6;
    const armY = p.line === 'm1' ? top - 0.6 : top - 0.4;
    B.bar([p.x, armY, p.z], [ex, armY, ez], 0.035, C.mast, RM.metal);
    B.bar([p.x, armY - 0.9, p.z], [p.ax + ux * 0.2, p.wireY + 0.25, p.az + uz * 0.2], 0.03, C.mast, RM.metal);
    // insulator stubs
    B.bar([p.ax, armY, p.az], [p.ax, p.wireY + 0.05, p.az], 0.012, C.mast, RM.metal);
  }
  // wires per track run: contact wire zig-zag ±0.2 m between masts; m1 also a messenger with droppers
  for (const r of plan.runs) {
    if (r.line !== 'm1' && r.line !== 't5') continue;
    if (r.line === 'm1' && r.k === 1 && r.single) continue;
    const H = r.line === 'm1' ? 5.5 : 5.8;
    const sp = r.line === 'm1' ? 40 : 32;
    const contact = [], messenger = [];
    for (const p of r.P) {
      const ph = (p.s / sp) % 2;
      const zig = (ph < 1 ? ph : 2 - ph) * 0.4 - 0.2;
      contact.push([p.x + p.rx * zig, p.y + H, p.z + p.rz * zig]);
      if (r.line === 'm1') {
        const f = (p.s / sp) % 1;
        const sag = 4 * f * (1 - f) * 0.9;
        messenger.push([p.x + p.rx * zig, p.y + H + 1.1 - sag, p.z + p.rz * zig]);
      }
    }
    W.line(contact, 0.007);
    if (messenger.length) {
      W.line(messenger, 0.006);
      for (let i = 0; i < r.P.length; i += 4) W.line([contact[i], messenger[i]], 0.003);
    }
  }
}

// ---------------------------------------------------------------------------------------------- entrances
/**
 * Station entrance: a tl totem (pillar + double-sided panel: red "m" square, line badge, station name)
 * at the entrance node; lift kiosks get a glazed box with a steel canopy (Bessières).
 */
function entrance(B, G, e, H, tile) {
  if (e.kind === 'hall') { hall(B, G, e, H, tile); return; }
  const y = H(e.x, e.z) ?? e.y;
  const h = e.heading ?? 0;
  if (e.kind === 'lift') {
    const fx = Math.sin(h), fz = -Math.cos(h);
    // glass box 2.3 × 2.0 × 2.7 on a steel frame, canopy 3.6 × 3.0 above
    G.box(e.x, y, e.z, h, 2.3, 2.0, 2.7, [0.7, 0.8, 0.78], [0.05, 0, 0, 0]);
    for (const a of [-1.15, 1.15]) for (const d of [-1.0, 1.0]) {
      const rx = -fz, rz = fx;
      const x = e.x + rx * a + fx * d, z = e.z + rz * a + fz * d;
      B.bar([x, y, z], [x, y + 2.75, z], 0.04, C.steel, RM.metal);
    }
    B.box(e.x - fx * 0.4, y + 2.75, e.z - fz * 0.4, h, 3.6, 3.0, 0.12, [0.55, 0.56, 0.57], RM.metal, { bottom: true });
    B.box(e.x, y, e.z, h, 2.3, 2.0, 0.08, C.concreteDark, RM.concrete);
  }
  // totem: pillar 0.16 m, panel 0.62 × 0.95 at 2.35–3.3 m
  const t = tile ? tile(e.sign) : null;
  const px = e.kind === 'lift' ? e.x + Math.cos(h) * 1.8 : e.x, pz = e.kind === 'lift' ? e.z + Math.sin(h) * 1.8 : e.z;
  B.box(px, y - 0.1, pz, h, 0.16, 0.16, 2.45, [0.12, 0.12, 0.13], RM.paint);
  B.box(px, y + 2.3, pz, h, 0.66, 0.11, 1.02, [0.12, 0.12, 0.13], RM.paint);
  if (t) B.sign(px, y + 2.33, pz, h, 0.62, 0.96, t, 0.25);
}

/** where the totem of a hall entrance stands: out on the pavement beside the door, panel across the façade */
export function hallTotem(e) {
  const h = e.heading ?? 0, fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
  const a = -((e.width ?? 4.6) / 2 + 1.1), d = 2.4;
  return { x: e.x + rx * a + fx * d, z: e.z + rz * a + fz * d, heading: h + Math.PI / 2 };
}

/**
 * Entrance in a building front (Lausanne-Gare): anthracite steel portal flush with the façade, lit glazed doors,
 * a back-lit sign band ("m", line badge, name), a cantilevered glass canopy on tie rods with downlights, and the
 * totem out on the pavement. One per station (the other doors only get a totem). Forward (heading) = out of the wall.
 */
function hall(B, G, e, H, tile) {
  const h = e.heading ?? 0, fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
  const W = e.width ?? 4.6;
  const y = H(e.x + fx * 1.5, e.z + fz * 1.5) ?? e.y;
  const P = (a, d, yy) => [e.x + rx * a + fx * d, yy, e.z + rz * a + fz * d];
  const at = (a, d) => [e.x + rx * a + fx * d, e.z + rz * a + fz * d];
  const dark = [0.05, 0.055, 0.06], steelRM = [0.45, 0.7, 0.15, 0];
  const lit = [0.1, 0.095, 0.085], litRM = [0.2, 0, 0, 0.55];
  const HD = 3.0; // door head
  // portal: jambs, head beam / sign box, sill
  for (const s of [-1, 1]) { const [x, z] = at(s * (W / 2 + 0.16), 0.12); B.box(x, y - 0.05, z, h, 0.32, 0.36, HD + 0.95, dark, steelRM); }
  { const [x, z] = at(0, 0.2); B.box(x, y + HD, z, h, W + 0.64, 0.5, 0.9, dark, steelRM, { bottom: true }); }
  { const [x, z] = at(0, 0.25); B.box(x, y - 0.06, z, h, W, 0.5, 0.08, [0.3, 0.3, 0.31], RM.concrete); }
  // sign band on the front of the sign box
  if (tile && tile.wide && e.band) {
    const yb = y + HD + 0.14, yt = y + HD + 0.76, d = 0.452;
    B.quad(P(W / 2, d, yb), P(-W / 2, d, yb), P(-W / 2, d, yt), P(W / 2, d, yt), [1, 1, 1], [0.35, 0, 0, 0.9], tile.wide(e.band));
  }
  // downlights under the sign box
  for (let k = -2; k <= 2; k++) {
    const a = k * W / 5, d0 = 0.3, s = 0.09;
    B.quad(P(a - s, d0 + s, y + HD - 0.005), P(a + s, d0 + s, y + HD - 0.005), P(a + s, d0 - s, y + HD - 0.005), P(a - s, d0 - s, y + HD - 0.005),
      [1, 0.95, 0.85], [0.3, 0, 0, 2.5]);
  }
  // glazed front: lit hall behind dark mullions (the stairs/escalators down are inside the block)
  const dG = 0.06;
  B.quad(P(W / 2, dG, y), P(-W / 2, dG, y), P(-W / 2, dG, y + HD), P(W / 2, dG, y + HD), lit, litRM);
  // brighter ceiling strip seen through the transom
  B.quad(P(W / 2, dG + 0.005, y + HD - 0.55), P(-W / 2, dG + 0.005, y + HD - 0.55), P(-W / 2, dG + 0.005, y + HD - 0.4), P(W / 2, dG + 0.005, y + HD - 0.4),
    [0.85, 0.82, 0.74], [0.3, 0, 0, 0.5]);
  const mull = 4;
  for (let k = 0; k <= mull; k++) {
    const a = -W / 2 + (k * W) / mull;
    B.bar(P(a, dG + 0.05, y), P(a, dG + 0.05, y + HD), 0.04, dark, steelRM);
  }
  B.bar(P(-W / 2, dG + 0.05, y + HD - 0.6), P(W / 2, dG + 0.05, y + HD - 0.6), 0.035, dark, steelRM); // transom
  for (const a of [-W / 8, W / 8]) B.bar(P(a, dG + 0.12, y + 0.95), P(a, dG + 0.12, y + 1.15), 0.018, [0.6, 0.6, 0.6], RM.metal); // door pulls
  // cantilevered glass canopy 2.6 m deep, steel edge, tie rods back to the wall
  const yc = y + HD + 0.95, D = 2.6, cw = W + 1.2;
  { const [x, z] = at(0, 0.45 + D / 2); G.box(x, yc, z, h, cw, D, 0.03, [0.6, 0.7, 0.7], [0.05, 0, 0, 0]); }
  B.bar(P(-cw / 2, 0.45 + D, yc), P(cw / 2, 0.45 + D, yc), 0.05, dark, steelRM);
  for (const s of [-1, 1]) {
    B.bar(P(s * cw / 2, 0.45, yc), P(s * cw / 2, 0.45 + D, yc), 0.04, dark, steelRM);
    B.bar(P(s * (cw / 2 - 0.1), 0.02, yc + 1.5), P(s * (cw / 2 - 0.1), 0.45 + D - 0.1, yc + 0.03), 0.02, [0.5, 0.5, 0.52], RM.metal);
  }
  // totem on the pavement
  const T = hallTotem(e);
  const ty = H(T.x, T.z) ?? y;
  B.box(T.x, ty - 0.1, T.z, T.heading, 0.16, 0.16, 2.45, [0.12, 0.12, 0.13], RM.paint);
  B.box(T.x, ty + 2.3, T.z, T.heading, 0.66, 0.11, 1.02, [0.12, 0.12, 0.13], RM.paint);
  if (tile) B.sign(T.x, ty + 2.33, T.z, T.heading, 0.62, 0.96, tile(e.sign), 0.25);
}

/** frame of an open stairwell: u along the stair (0 at the open top end, L where it goes on under the square), v across */
export function stairwellFrame(sw) {
  const [ax, az] = sw.a, [bx, bz] = sw.b;
  const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
  const rx = -tz, rz = tx;
  return { L, tx, tz, rx, rz, hw: sw.w / 2, at: (u, v) => [ax + tx * u + rx * v, az + tz * u + rz * v], heading: Math.atan2(tx, -tz) };
}

/**
 * Open stairwell from the square down to the station (Lausanne-Gare: OSM wall 862089270 around steps 315754583):
 * concrete upstand + glass balustrade + steel handrail on three sides, the mouth open at the top end, steps going
 * down, lined pit walls, and at the bottom the way on under the square: a dark opening with the station band over it.
 * The terrain carves the pit (metro.json `stairwells`); the colliders close all four sides (no riding down the stairs).
 */
function stairwell(B, G, sw, H, tile) {
  const F = stairwellFrame(sw);
  const { L, hw } = F;
  const y = sw.y, drop = sw.drop;
  const P = (u, v, yy) => { const [x, z] = F.at(u, v); return [x, yy, z]; };
  const conc = [0.47, 0.46, 0.43], step = [0.36, 0.35, 0.33], dark = [0.05, 0.055, 0.06], steelRM = [0.45, 0.7, 0.15, 0];
  const t = 0.22, inner = hw - t;
  // steps: from a 0.3 m top landing down to a landing at the far end
  const N = Math.max(4, Math.round(drop / 0.165)), rise = drop / N, run = (L - 0.9) / N;
  for (let k = 0; k < N; k++) {
    const u0 = 0.3 + k * run, u1 = u0 + run, yt = y - (k + 1) * rise;
    B.quad(P(u0, -inner, yt), P(u0, inner, yt), P(u0, inner, yt + rise), P(u0, -inner, yt + rise), [0.2, 0.2, 0.2], RM.metal); // riser + nosing
    B.quad(P(u0, -inner, yt), P(u0, inner, yt), P(u1, inner, yt), P(u1, -inner, yt), step, RM.concrete);
  }
  B.quad(P(-0.3, -hw, y + 0.01), P(-0.3, hw, y + 0.01), P(0.3, hw, y + 0.01), P(0.3, -hw, y + 0.01), [0.42, 0.41, 0.39], RM.concrete);
  const yb = y - drop;
  B.quad(P(L - 0.6, -inner, yb), P(L - 0.6, inner, yb), P(L + 1.5, inner, yb), P(L + 1.5, -inner, yb), step, RM.concrete);
  // pit walls (both faces drawn by the double-sided material), from the top of the upstand down below the steps
  for (const v of [-inner, inner]) {
    B.quad(P(0, v, y + 0.35), P(L, v, y + 0.35), P(L, v, yb - 0.1), P(0, v, y - 0.25), conc, RM.concrete);
  }
  // end wall: lintel over the dark way on under the square
  const dh = 2.25;
  B.quad(P(L, -inner, yb + dh), P(L, inner, yb + dh), P(L, inner, y + 0.35), P(L, -inner, y + 0.35), conc, RM.concrete);
  B.quad(P(L + 1.5, -inner, yb), P(L + 1.5, inner, yb), P(L + 1.5, inner, yb + dh), P(L + 1.5, -inner, yb + dh), [0.09, 0.085, 0.08], [0.3, 0, 0, 0.6]); // lit corridor end
  B.quad(P(L, -inner, yb + dh), P(L, inner, yb + dh), P(L + 1.5, inner, yb + dh), P(L + 1.5, -inner, yb + dh), [0.75, 0.72, 0.66], [0.3, 0, 0, 0.6]); // ceiling light
  for (const v of [-inner, inner]) B.quad(P(L, v, yb), P(L + 1.5, v, yb), P(L + 1.5, v, yb + dh), P(L, v, yb + dh), [0.3, 0.29, 0.27], RM.concrete);
  if (tile && tile.wide && sw.band) {
    const bw = Math.min(1.6, inner - 0.1), y0 = yb + dh + 0.08, y1 = Math.min(y0 + 0.4, y + 0.3);
    if (y1 > y0 + 0.2) B.quad(P(L - 0.02, -bw, y0), P(L - 0.02, bw, y0), P(L - 0.02, bw, y1), P(L - 0.02, -bw, y1), [1, 1, 1], [0.35, 0, 0, 0.9], tile.wide(sw.band));
  }
  // balustrade on the two long sides and the far end
  const sides = [
    [P(0, -hw + t / 2, 0), P(L, -hw + t / 2, 0)],
    [P(0, hw - t / 2, 0), P(L, hw - t / 2, 0)],
    [P(L - t / 2, -hw, 0), P(L - t / 2, hw, 0)],
  ];
  for (const [p0, p1] of sides) {
    const dx = p1[0] - p0[0], dz = p1[2] - p0[2], len = Math.hypot(dx, dz), h = Math.atan2(dx / len, -dz / len);
    B.box((p0[0] + p1[0]) / 2, y - 0.05, (p0[2] + p1[2]) / 2, h, t, len, 0.4, conc, RM.concrete);
    const g0 = [p0[0], y + 0.37, p0[2]], g1 = [p1[0], y + 0.37, p1[2]];
    G.quad(g0, g1, [p1[0], y + 1.08, p1[2]], [p0[0], y + 1.08, p0[2]], [0.6, 0.7, 0.7], [0.05, 0, 0, 0]);
    B.bar([p0[0], y + 1.12, p0[2]], [p1[0], y + 1.12, p1[2]], 0.03, [0.55, 0.56, 0.57], RM.metal);
    const n = Math.max(1, Math.round(len / 1.3));
    for (let k = 0; k <= n; k++) {
      const f = k / n, x = p0[0] + dx * f, z = p0[2] + dz * f;
      B.bar([x, y + 0.35, z], [x, y + 1.12, z], 0.022, dark, steelRM);
    }
  }
  // totem beside the open mouth
  const [tx0, tz0] = F.at(-0.5, hw + 0.5);
  const th = F.heading + Math.PI / 2;
  B.box(tx0, y - 0.1, tz0, th, 0.16, 0.16, 2.45, [0.12, 0.12, 0.13], RM.paint);
  B.box(tx0, y + 2.3, tz0, th, 0.66, 0.11, 1.02, [0.12, 0.12, 0.13], RM.paint);
  if (tile && sw.sign) B.sign(tx0, y + 2.33, tz0, th, 0.62, 0.96, tile(sw.sign), 0.25);
}
