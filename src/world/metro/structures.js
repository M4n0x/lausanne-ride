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
// catenary) sits on ballast and on a concrete viaduct; tram 5 has grooved rails in a concrete slab, or in the street.
import { meshEntrance, meshWell } from './entrances.js';
import { MASTS, TRACK, on as atTerminus, off as fromTerminus } from '../europe/terminus-plan.js';
import { Track, F_OPEN, F_BRIDGE, F_COVERED, F_CORE } from './track.js';
import { tramBed } from './bed.js';
import { atStop, planStops } from './stops-plan.js';
import { stopGlass, stopMarks } from './stops.js';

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
  const plan = { runs: [], walls: [], piers: [], poles: [], portals: [], tracks: {}, beds: data.lines.flatMap((l) => (l.bed ? [l] : [])), stops: planStops(data, (x, z) => hf.getHeight(x, z)) };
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
          top: Math.min(Math.max(p.y + 5.2, hIn + 0.4), p.y + 7.5), slab: hIn, covered: ((openA ? b : a) & F_COVERED) !== 0 });
      }
    });
  }
  // dedupe portals of double track (the two tracks share one mouth)
  const ports = [];
  for (const p of plan.portals) {
    const q = ports.find((o) => o.line === p.line && Math.hypot(o.x - p.x, o.z - p.z) < 8);
    if (q) { q.x = (q.x + p.x) / 2; q.z = (q.z + p.z) / 2; q.y = Math.min(q.y, p.y); q.top = Math.max(q.top, p.top); q.slab = Math.max(q.slab, p.slab); q.double = true; }
    else ports.push({ ...p });
  }
  for (const h of data.holes ?? []) for (const p of ports) if (Math.hypot(h.a[0] - p.x, h.a[1] - p.z) < 5) { p.out = h.out; p.glass = h.glass; }
  for (const p of ports) p.depth = recessDepth(H, p);
  plan.portals = ports; plan.holes = data.holes;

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
      const tr = plan.tracks[r.line][r.k], at = tr.masts?.filter(([s]) => s >= r.s0 && s < r.s1) ?? [];   // the tram's: clear of the lanes (pipeline/metro/build.py)
      if (!tr.masts) for (let s = Math.ceil(r.s0 / sp) * sp; s < r.s1; s += sp) at.push([s, sd * o]);
      for (const [s, across] of at) {
        const P0 = samplePath(tr, s, s + 1, 1)[0];
        const [x, z] = off(P0, across);
        if (r.line === 't5') { const [a, b] = fromTerminus(x, z); if (a > -8 && a < 50 && Math.abs(b) < 9) continue; }   // at the Place de l'Europe they stand as photographed
        if (r.line === 't5' && atStop(x, z)) continue;     // at the stops they stand as photographed (stops.js)
        const g = r.kind === 'viaduct' ? P0.y : (H(x, z) ?? P0.y);
        plan.poles.push({ line: r.line, x, z, y: g, h: P0.y + (r.line === 'm1' ? 7.4 : 6.9) - g,
          ax: P0.x, az: P0.z, ay: P0.y, wireY: P0.y + (r.line === 'm1' ? 5.5 : 5.8), sd: Math.sign(across) });
      }
    }
  }
  // those of the terminus (w19): drawn by the layer europe, the arms are held here
  for (const [a, b, sides] of data.lines.some((l) => l.id === 't5') ? MASTS : []) for (const m of sides) {
    const [x, z] = atTerminus(a, b), [ax, az] = atTerminus(Math.max(a, 0.2), m * TRACK), g = H(x, z), y = H(ax, az);
    if (g != null && y != null) plan.poles.push({ line: 't5', own: true, x, z, y: g, h: y + 6.9 - g, ax, az, ay: y, wireY: y + 5.8, sd: Math.sign(b) });
  }
  // footbridges over the open track (data.gaps): no fence collider under them (their deck is at the
  // level of the cutting's rim; the fence would stop riders on the bridge)
  const gaps = data.gaps || [];
  plan.crossings = gaps.filter((g) => g[3]);
  if (gaps.length) {
    plan.walls = plan.walls.filter((w) => {
      if (w.kind === 'railing') return true;
      const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
      return !gaps.some(([x, z, r]) => Math.hypot(mx - x, mz - z) < r + 2.5);
    });
  }
  return plan;
}

/** Level of the walkways beside and between the two m2 tracks over the bed (laser 2025: 1.1 to 1.3 m all the way from Grancy to Délices). */
export const WALKWAY = 1.18;
/**
 * Top of the m2 cutting wall at a path point on side sd (±1): just over the walkway, and 0.25 m above the ground outside where that is higher
 * (w19: the east side was 2.6 m high everywhere; the laser has a tall wall there only where the hill stands behind it). A tall wall has the
 * slatted screen of the photos on top, a low one a cable railing.
 */
export function wallTop(H, P, sd) {
  return Math.max(P.y + WALKWAY + 0.07, (groundOut(H, P, sd) ?? P.y) + 0.25);
}
const TALL = 1.9;   // m over the track: from here on the wall carries the screen
/** How far below the track an outer wall goes: into the ground beside it (north of the Avenue Edouard-Dapples the path lies 6 m lower). */
export const wallFoot = (H, P, sd) => Math.min(-1.5, (groundOut(H, P, sd) ?? P.y) - P.y - 0.6);

function groundOut(H, P, sd) {
  const x = P.x + P.rx * sd * (M2.wall + 0.9), z = P.z + P.rz * sd * (M2.wall + 0.9);
  return H(x, z);
}

// ---------------------------------------------------------------------------------------------- mesher
const C = {
  concrete: [0.44, 0.43, 0.4], concreteDark: [0.28, 0.27, 0.25], slab: [0.16, 0.145, 0.13],
  steel: [0.42, 0.42, 0.43], rail: [0.22, 0.13, 0.08], railHead: [0.6, 0.6, 0.6], rust: [0.24, 0.15, 0.09],
  grating: [0.24, 0.24, 0.24], ballast: [0.31, 0.29, 0.26], sleeper: [0.46, 0.45, 0.42], m2sleeper: [0.25, 0.19, 0.14], black: [0.015, 0.015, 0.015],
  railing: [0.5, 0.51, 0.52], mast: [0.33, 0.35, 0.36], tramMast: [0.028, 0.03, 0.034], tramRail: [0.3, 0.29, 0.28], groove: [0.06, 0.06, 0.06],
  fence: [0.16, 0.2, 0.17],
};
// roughness, metalness, grime, emissive
const RM = {
  concrete: [0.88, 0, 1, 0], metal: [0.42, 0.85, 0.3, 0], rail: [0.55, 0.8, 0.6, 0], railHead: [0.25, 0.95, 0, 0], tramRail: [0.38, 0.75, 0, 0],
  ballast: [0.97, 0, 0.6, 0], dark: [0.95, 0, 0, 0], mouth: [0.95, 0, -1, 0], grating: [0.6, 0.6, 0.4, 0], paint: [0.5, 0.2, 0.3, 0],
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
  sign(x, y0, z, h, w, height, uvRect, emit = 0, off = 0.061) {
    const fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx;
    const P = (a, y, d = 0) => [x + rx * a + fx * d, y, z + rz * a + fz * d];
    const [u0, v0, u1, v1] = uvRect;
    const rm = [0.35, 0, 0, emit];
    // front faces −forward (towards the viewer standing in front, i.e. at −d); back mirrored
    this.quad(P(-w / 2, y0, -off), P(w / 2, y0, -off), P(w / 2, y0 + height, -off), P(-w / 2, y0 + height, -off),
      [1, 1, 1], rm, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
    this.quad(P(w / 2, y0, off), P(-w / 2, y0, off), P(-w / 2, y0 + height, off), P(w / 2, y0 + height, off),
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
 * Returns { opaque: arrays(), track: arrays(), glass: arrays(), wires: {position, aWire, index} }.
 */
export function buildStatic(plan, hf, { entrances = [], tile = null, stairwells = [] } = {}) {
  const B = new MeshBuilder();
  const G = new MeshBuilder(); // glass
  const T = new MeshBuilder(); // the tram's rails: drawn like a mark of the street (material.js, `onRoad`)
  const W = new WireBuilder();
  const H = (x, z) => { const h = hf.getHeight(x, z); return Number.isFinite(h) ? h : null; };
  for (const r of plan.runs) {
    const P = r.P;
    if (r.kind === 'trench' || r.kind === 'bridge') m2Track(B, r, H);
    else if (r.kind === 'ballast' || r.kind === 'viaduct') m1Track(B, r, H, plan.crossings);
    else if (r.kind === 'street') tramTrack(T, r, H);
    void P;
  }
  for (const l of plan.beds) tramBed(T, l.bed, H, l.cross, plan.stops);
  if (plan.stops.length) { stopMarks(T, plan.stops); for (const s of plan.stops) stopGlass(G, s); }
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
  for (const e of entrances) meshEntrance(B, G, e, H, tile, plan.holes);
  for (const sw of stairwells) meshWell(B, G, sw, H, tile);
  return { opaque: B.arrays(), track: T.arrays(), glass: G.arrays(), wires: W.arrays() };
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
    const o = s * 1.56, o2 = s * 1.95;     // (the middles are 3.4 to 3.9 m apart: both halves meet)
    B.sweep(P, s > 0 ? [[o, 0.02], [o, WALKWAY], [o2, WALKWAY]] : [[o2, WALKWAY], [o, WALKWAY], [o, 0.02]], C.concrete, RM.concrete);
  }
  // outer walkway (grating) + wall + railing
  for (const s of outer) {
    const w0 = s * 1.6, w1 = s * M2.wall;
    B.sweep(P, s > 0 ? [[w0, WALKWAY], [w1, WALKWAY]] : [[w1, WALKWAY], [w0, WALKWAY]], C.grating, RM.grating);
    B.sweep(P, s > 0 ? [[w0, 0.02], [w0, WALKWAY]] : [[w0, WALKWAY], [w0, 0.02]], C.concreteDark, RM.concrete);
    const tops = P.map((p) => (r.kind === 'bridge' ? p.y + WALKWAY + 0.07 : wallTop(H, p, s)));
    const east = P[P.length >> 1].rx * s > 0 && r.kind !== 'bridge';
    const wi = s * M2.wall, wo = s * (M2.wall + M2.wallT);
    const feet = P.map((p) => (r.kind === 'bridge' ? 0 : wallFoot(H, p, s)));
    const top = (p, i) => tops[i], bottom = (p, i) => p.y + feet[i];
    // inner face, top, outer face
    B.sweep(P, s > 0 ? [[wi, bottom], [wi, top], [wo, top], [wo, bottom]] : [[wo, bottom], [wo, top], [wi, top], [wi, bottom]], C.concrete, RM.concrete);
    const top3 = P.map((p, i) => [p.x + p.rx * s * (M2.wall + M2.wallT / 2), tops[i], p.z + p.rz * s * (M2.wall + M2.wallT / 2)]);
    for (let i = 0; i + 1 < P.length;) {      // stretch by stretch: screen on the tall wall, railing on the low one
      const tall = (k) => east && tops[k] - P[k].y > TALL, t = tall(i); let j = i + 1;
      while (j + 1 < P.length && tall(j) === t) j++;
      if (t) slatScreen(B, top3.slice(i, j + 1), 1.4); else railing(B, top3.slice(i, j + 1));
      i = j;
    }
  }
  if (r.side === 0 && r.kind !== 'bridge') return;
}

function m1Track(B, r, H, crossings = []) {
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
    m1Rails(B, P, g);
    return;
  }
  // level crossings: road slabs flush with the ground, the fence stays open; ballasted track between them
  const at = (p) => crossings.some(([x, z, rr]) => Math.hypot(p.x - x, p.z - z) < rr);
  for (let i = 0, j; i < P.length - 1; i = j) {
    const cross = at(P[i]);
    for (j = i + 1; j < P.length - 1 && at(P[j]) === cross;) j++;
    const Q = P.slice(i, j + 1);
    if (cross) {
      const yFn = (p) => (H(p.x, p.z) ?? p.y) + 0.03;
      B.sweep(Q, [[-2.4, 0], [2.4, 0]].reverse(), C.concrete, RM.concrete, { yFn });
      for (const s of [-g, g]) {
        B.sweep(Q, [[s - 0.1, 0.012], [s + 0.1, 0.012]].reverse(), C.groove, RM.dark, { yFn });
        B.sweep(Q, [[s - 0.035, 0.02], [s + 0.035, 0.02]].reverse(), C.railHead, RM.railHead, { yFn });
      }
      continue;
    }
    // shelf under the track, held by a wall where the ground falls away (the ground covers it on the uphill side)
    const o = M1.fence + 0.2;
    const foot = Q.map((p) => [-1, 1].map((sd) => Math.min(p.y - 0.42, (H(p.x + p.rx * sd * (o + 0.6), p.z + p.rz * sd * (o + 0.6)) ?? p.y) - 0.4)));
    // (sections run right to left, so the normals point outward: shadows need that)
    B.sweep(Q, [[-o, -0.42], [-o, (p, k) => foot[k][0]]], C.concrete, RM.concrete);
    B.sweep(Q, [[o, (p, k) => foot[k][1]], [o, -0.42]], C.concrete, RM.concrete);
    B.sweep(Q, [[o, -0.42], [-o, -0.42]], C.ballast, RM.ballast);
    m1Rails(B, Q, g);
    for (const s of [-1, 1]) railing(B, Q.map((p) => [p.x + p.rx * s * M1.fence, p.y - 0.42, p.z + p.rz * s * M1.fence]), 1.8, 5, C.fence);
  }
}

function m1Rails(B, P, g) {
  // ballast shoulder
  B.sweep(P, [[2.1, -0.42], [1.55, 0.02], [-1.55, 0.02], [-2.1, -0.42]], C.ballast, RM.ballast);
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
    B.sweep(P, [[o + 0.07, 0.14], [o + 0.035, 0.3], [o - 0.035, 0.3], [o - 0.07, 0.14]], C.rail, RM.rail);
    B.sweep(P, [[o + 0.035, 0.305], [o - 0.035, 0.305]], C.railHead, RM.railHead);
  }
}

const RAIL_UP = 0.07;
/** The path with a point every half metre: the ground has an edge every metre or two, and a rail between two far points cut through it. */
const dense = (P, step = 0.5) => P.flatMap((a, i) => {
  const b = P[i + 1], n = b ? Math.max(1, Math.round((b.s - a.s) / step)) : 1;
  return Array.from({ length: n }, (_, k) => (k ? Object.fromEntries(Object.keys(a).map((q) => [q, a[q] + (b[q] - a[q]) * k / n])) : a));
});

export function tramTrack(B, r, H) {
  const P = dense(r.P);
  // Every rail lies on the ground under itself, not on that under the middle of the track (w19: 85 % of them ran under the asphalt or the grass, others
  // up to 0.35 m over it). The asphalt is drawn 2-6 cm over the ground (and pulled toward the camera): the rails go on top of it.
  const on = (o, up) => [o, (p) => (H(p.x + p.rx * o, p.z + p.rz * o) ?? p.y) + up];
  for (const s of [-1, 1]) {
    const o = s * 0.7175;
    B.sweep(P, [on(o - 0.02, RAIL_UP), on(o - 0.06, RAIL_UP)], C.tramRail, RM.tramRail);
    B.sweep(P, [on(o + 0.02, RAIL_UP), on(o - 0.02, RAIL_UP)], C.groove, RM.dark);
    B.sweep(P, [on(o + 0.05, RAIL_UP), on(o + 0.02, RAIL_UP)], C.tramRail, RM.tramRail);
  }
}

/** Depth (m) of the cap behind a headwall whose ground is cut away; the cut (metro.json `holes`) ends under it. */
export const PORTAL_CAP = 3.0;
/** The same under a station (Grancy): how far (m) the floor over the tunnel's ceiling reaches behind the headwall. */
export const STATION_FLOOR = 4.6;
const MOUTH = (p) => (p.double ? 3.9 : 2.0), MOUTH_H = 4.4; // half width, height (m)

/** How far (m, up to 9) the dark recess can go in before the ground over it dips below its ceiling: past that its
 *  corner stood in the grass as a black pyramid (w14, Délices). */
function recessDepth(H, p) {
  const max = p.out && !p.glass ? PORTAL_CAP : 9, fx = Math.sin(p.heading), fz = -Math.cos(p.heading), m = MOUTH(p) + 0.3;
  if (p.glass) return max; // a station stands on it
  for (let d = 2; d <= max; d += 0.5) {
    for (let a = -m; a <= m + 1e-6; a += m / 3) {
      const g = H(p.x - fz * a + fx * d, p.z + fx * a + fz * d);
      if (g !== null && g !== undefined && g < p.y + MOUTH_H + 0.05) return p.out && !p.glass ? max : Math.max(1.5, d - 0.5);
    }
  }
  return max;
}

function portal(B, p) {
  // headwall across the corridor with a dark recessed mouth (the trains are clipped at the mouth plane)
  const hw = p.double ? 5.0 : 2.9, mouth = MOUTH(p), mh = MOUTH_H;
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
  // where the ground is cut away inside the opening (metro.json `holes`), its last cell dips behind the
  // headwall and left a black slit in the slab (w14, Délices): a solid cap level with the slab covers the cut
  if (p.out && !p.glass) {
    const yc = p.y + mh + 0.05;
    B.box(p.x + fx * (PORTAL_CAP / 2 + 0.05), yc, p.z + fz * (PORTAL_CAP / 2 + 0.05), h, hw * 2, PORTAL_CAP - 0.1, Math.min(y1, p.slab + 0.2) - yc, C.concrete, RM.concrete);
  }
  // under a station (Grancy) the ground's first cell behind the headwall climbs from the track: a floor over the ceiling
  if (p.glass) {
    const d = STATION_FLOOR / 2 + 0.1;
    B.box(p.x + fx * d, p.y + mh + 0.01, p.z + fz * d, h, mouth * 2 + 1.4, STATION_FLOOR - 0.2, 0.16, C.concrete, RM.concrete);
  }
  // recess: dark walls + ceiling going up to 9 m in
  const D = p.depth ?? 9;
  B.quad(Q(-mouth, y0, 0), Q(-mouth, y0, D), Q(-mouth, p.y + mh, D), Q(-mouth, p.y + mh, 0), C.black, RM.mouth);
  B.quad(Q(mouth, y0, D), Q(mouth, y0, 0), Q(mouth, p.y + mh, 0), Q(mouth, p.y + mh, D), C.black, RM.mouth);
  B.quad(Q(-mouth, p.y + mh, 0), Q(-mouth, p.y + mh, D), Q(mouth, p.y + mh, D), Q(mouth, p.y + mh, 0), C.black, RM.mouth);
  B.quad(Q(-mouth, p.y + mh, D), Q(-mouth, y0, D), Q(mouth, y0, D), Q(mouth, p.y + mh, D), C.black, RM.mouth);
  // floor of the recess (the terrain may be cut away inside: metro.json `holes`)
  const o = -(p.out ?? 0);
  B.quad(Q(-mouth, p.y - 0.12, o), Q(mouth, p.y - 0.12, o), Q(mouth, p.y - 0.12, D), Q(-mouth, p.y - 0.12, D), C.black, RM.mouth);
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
    const top = p.y + p.h, paint = p.line === 't5' ? C.tramMast : C.mast;     // those of the tram are nearly black (photos of December 2026)
    // mast: steel H-section approximated by a slim box, concrete foundation
    if (!p.own) B.box(p.x, p.y - 0.3, p.z, Math.atan2(ux, -uz), 0.5, 0.5, 0.5, C.concreteDark, RM.concrete);
    if (!p.own) B.bar([p.x, p.y, p.z], [p.x, top, p.z], p.line === 'm1' ? 0.11 : 0.09, paint, RM.paint);
    // cantilever arm reaching over the track (+0.6 m beyond the centreline)
    const ex = p.ax + ux * 0.6, ez = p.az + uz * 0.6;
    const armY = p.line === 'm1' ? top - 0.6 : top - 0.4;
    B.bar([p.x, armY, p.z], [ex, armY, ez], p.own ? 0.012 : 0.035, paint, RM.metal);
    B.bar([p.x, armY - 0.9, p.z], [p.ax + ux * 0.2, p.wireY + 0.25, p.az + uz * 0.2], p.own ? 0.01 : 0.03, paint, RM.metal);
    // insulator stubs
    B.bar([p.ax, armY, p.az], [p.ax, p.wireY + 0.05, p.az], 0.012, paint, RM.metal);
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
