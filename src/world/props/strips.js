// Walls (stone strips) and fences (posts + rails) following the terrain, triangles grouped by chunk.
import * as THREE from 'three';
import { groundStrip, footOf, LIP } from './format.js';
import { TILE } from './geometry.js';

const CHUNK = 125;

function builder() {
  const chunks = new Map();
  let cur = null;
  const colours = new Map();
  const rgb = (hex) => {
    if (!colours.has(hex)) colours.set(hex, new THREE.Color(hex).toArray());
    return colours.get(hex);
  };
  return {
    at(x, z) {
      const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), k = `${cx},${cz}`;
      cur = chunks.get(k);
      if (!cur) chunks.set(k, (cur = { x: (cx + 0.5) * CHUNK, z: (cz + 0.5) * CHUNK, pos: [], col: [], nor: [], uv: [], surf: [], y: 0 }));
    },
    /** quad a-b-c-d counter-clockwise seen from the normal side; surf = [roughness, metalness, layer] */
    quad(a, b, c, d, n, hex, surf, uvs) {
      const colour = rgb(hex);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        const p = [a, b, c, d][i];
        cur.pos.push(...p); cur.nor.push(...n); cur.col.push(...colour); cur.surf.push(...surf, 0);
        if (uvs) cur.uv.push(...uvs[i]);
        else cur.uv.push((p[0] * -n[2] + p[2] * n[0]) / TILE[surf[2]] || 0, p[1] / TILE[surf[2]]);
      }
      cur.y = a[1];
    },
    chunks,
  };
}

const joins = (a, b) => !!a && !!b && Math.hypot(a.bx - b.ax, a.bz - b.az) < 0.01;

const STONES = ['#fbfbf9', '#f7f1e6', '#eef3ea', '#e9e8e4']; // one for each wall (w20: it changed twice along the same one)
const RUBBLE = [0.9, 0, 3], POURED = [0.92, 0, 2], COPING = [0.8, 0, 2], STEEL = [0.45, 0.8, 0], GALVANIZED = [0.62, 0.7, 0], PAINTED = [0.75, 0.1, 0]; // (steel under paint: no flash of the sun in it)

const FILL = 9; // m: dips narrower than about twice this (ramps to the water) are bridged by a level coping

/** Per segment [capA, capB]: the coping base, never sagging into a dip. Slopes and crests are left alone. */
export function levelCoping(segments) {
  const caps = [];
  for (let i = 0; i < segments.length;) {
    let j = i + 1;
    while (j < segments.length && joins(segments[j - 1], segments[j])) j++;
    const run = segments.slice(i, j), at = [0], y = [run[0].ya];
    for (const s of run) {
      at.push(at[at.length - 1] + Math.hypot(s.bx - s.ax, s.bz - s.az));
      y.push(s.yb);
    }
    const level = y.map((own, k) => {
      let before = own, after = own;
      for (let m = 0; m < y.length; m++) {
        if (Math.abs(at[m] - at[k]) > FILL) continue;
        if (m < k) before = Math.max(before, y[m]);
        else after = Math.max(after, y[m]);
      }
      return Math.max(own, Math.min(before, after));
    });
    run.forEach((_, k) => caps.push([level[k], level[k + 1]]));
    i = j;
  }
  return caps;
}

/** Where two pieces of a wall meet at an angle their faces meet in one line (w20: a slit of daylight stood open at every bend): the vector from the joint to
 *  that line for a wall 1 m thick to either side. null: too sharp a bend, both ends are closed instead. */
export function mitre(a, b) {
  const k = 1 + a[0] * b[0] + a[1] * b[1];
  return k < 0.5 ? null : [(a[0] + b[0]) / k, (a[1] + b[1]) / k];
}

const MAST = 5, PANEL = 1;   // m: from post to post of a noise barrier, the height of one of its panels

/** A noise barrier of the railway (w20y): panels of concrete, one on top of the other, between posts of galvanized steel; no coping, the joints show as dark lines. */
function noiseBarrier(b, w, segments, caps) {
  const total = segments.reduce((s, q) => s + Math.hypot(q.bx - q.ax, q.bz - q.az), 0), bays = Math.max(1, Math.ceil(total / MAST - 0.05)), bay = total / bays, h = w.height, T = 0.08;
  let s0 = 0;
  segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
    const len = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux, [ca, cb] = caps[i];
    b.at(ax, az);
    const at = (s, t, y) => [ax + ux * s + nx * t, y, az + uz * s + nz * t], foot = (s) => ya + ((yb - ya) * s) / len, head = (s) => ca + ((cb - ca) * s) / len + h;
    b.quad(at(0, T, ya - 0.5), at(len, T, yb - 0.5), at(len, T, cb + h), at(0, T, ca + h), [nx, 0, nz], '#b4b4ab', POURED);
    b.quad(at(len, -T, yb - 0.5), at(0, -T, ya - 0.5), at(0, -T, ca + h), at(len, -T, cb + h), [-nx, 0, -nz], '#b4b4ab', POURED);
    b.quad(at(0, T, ca + h), at(len, T, cb + h), at(len, -T, cb + h), at(0, -T, ca + h), [0, 1, 0], '#a3a39b', POURED);
    for (let k = 1; k * PANEL < h - 0.2; k++) for (const o of [1, -1]) {          // the joints between the panels, a hair in front of them
      const [p, q] = o > 0 ? [0, len] : [len, 0], t = o * (T + 0.004), y = (s, d) => head(s) - k * PANEL + d;
      b.quad(at(p, t, y(p, -0.015)), at(q, t, y(q, -0.015)), at(q, t, y(q, 0.015)), at(p, t, y(p, 0.015)), [nx * o, 0, nz * o], '#55554f', POURED);
    }
    for (let k = Math.ceil(s0 / bay - 1e-6); k * bay < s0 + len - (i < segments.length - 1 ? 1e-6 : -1e-6); k++) {
      const c = Math.max(0.08, Math.min(len - 0.08, k * bay - s0)), P = 0.08, D = 0.13, lo = foot(c) - 0.5, hi = head(c) + 0.03;
      b.quad(at(c - P, D, lo), at(c + P, D, lo), at(c + P, D, hi), at(c - P, D, hi), [nx, 0, nz], '#9aa0a2', GALVANIZED);
      b.quad(at(c + P, -D, lo), at(c - P, -D, lo), at(c - P, -D, hi), at(c + P, -D, hi), [-nx, 0, -nz], '#9aa0a2', GALVANIZED);
      b.quad(at(c + P, D, lo), at(c + P, -D, lo), at(c + P, -D, hi), at(c + P, D, hi), [ux, 0, uz], '#9aa0a2', GALVANIZED);
      b.quad(at(c - P, -D, lo), at(c - P, D, lo), at(c - P, D, hi), at(c - P, -D, hi), [-ux, 0, -uz], '#9aa0a2', GALVANIZED);
      b.quad(at(c - P, D, hi), at(c + P, D, hi), at(c + P, -D, hi), at(c - P, -D, hi), [0, 1, 0], '#9aa0a2', GALVANIZED);
    }
    s0 += len;
  });
}

/** A line without the points that lie closer than `d` to the one before: in the pieces of 0.1 m of a mapped round corner the inner face of a wall 0.34 m thick would run backwards. */
const spaced = (pts, d) => pts.filter(((last) => (p, i) => { const keep = !i || i === pts.length - 1 || Math.hypot(p[0] - last[0], p[1] - last[1]) >= d; if (keep) last = p; return keep; })(null));

export function buildWalls(walls, ground) {
  const b = builder();
  walls.forEach((w, wi) => {
    const t = w.height > 2.5 ? 0.3 : 0.17; // half thickness
    const { segments } = groundStrip(spaced(w.pts, 0.25), ground);
    const caps = levelCoping(segments);
    if (w.noise) return noiseBarrier(b, w, segments, caps);
    const hex = w.concrete ? '#a5a5a0' : STONES[wi % STONES.length], stone = w.concrete ? POURED : RUBBLE;
    const side = segments.map(({ ax, az, bx, bz }) => { const len = Math.hypot(bx - ax, bz - az) || 1; return [-(bz - az) / len, (bx - ax) / len]; });
    const end = segments.length - 1, bend = segments.map((q, i) => (joins(segments[i - 1], q) ? mitre(side[i - 1], side[i]) : null)); // at the start of piece i
    if (end > 1 && joins(segments[end], segments[0])) bend[0] = bend[end + 1] = mitre(side[end], side[0]);                               // (a wall all round)
    segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
      const [ca, cb] = caps[i], [nx, nz] = side[i], h = w.height;
      const A = bend[i] ?? side[i], B = bend[i + 1] ?? side[i];
      b.at(ax, az);
      const Pa = (s, y) => [ax + A[0] * t * s, y, az + A[1] * t * s], Pb = (s, y) => [bx + B[0] * t * s, y, bz + B[1] * t * s];
      const o = 1.35, lip = LIP;
      // the faces run up behind the lip of the coping: it is open underneath, and from below one saw the sky through it (w20)
      b.quad(Pa(1, ya - 0.5), Pb(1, yb - 0.5), Pb(1, cb + h + lip), Pa(1, ca + h + lip), [nx, 0, nz], hex, stone);
      b.quad(Pb(-1, yb - 0.5), Pa(-1, ya - 0.5), Pa(-1, ca + h + lip), Pb(-1, cb + h + lip), [-nx, 0, -nz], hex, stone);
      b.quad(Pa(o, ca + h + lip), Pb(o, cb + h + lip), Pb(-o, cb + h + lip), Pa(-o, ca + h + lip), [0, 1, 0], '#cdcabf', COPING,
        [[i * 1.9, 0], [(i + 1) * 1.9, 0], [(i + 1) * 1.9, 0.3], [i * 1.9, 0], [(i + 1) * 1.9, 0.3], [i * 1.9, 0.3]]);
      b.quad(Pa(o, ca + h), Pb(o, cb + h), Pb(o, cb + h + lip), Pa(o, ca + h + lip), [nx, 0, nz], '#c2beb3', COPING);
      b.quad(Pb(-o, cb + h), Pa(-o, ca + h), Pa(-o, ca + h + lip), Pb(-o, cb + h + lip), [-nx, 0, -nz], '#c2beb3', COPING);
      for (const [open, P, y, top, s] of [[!bend[i], Pa, ya, ca, -1], [!bend[i + 1], Pb, yb, cb, 1]]) {
        if (!open) continue;
        const n = [-nz * -s, 0, nx * -s];
        b.quad(P(s, y - 0.5), P(-s, y - 0.5), P(-s, top + h + lip), P(s, top + h + lip), n, hex, stone);
      }
    });
  });
  return b.chunks;
}

const BAY = 4.48, PIER = 0.45, TURNED = 0.3;   // m: from pier to pier of a balustrade, half a pier along it, between two balusters (terrace of Montbenon: laser and photo)

/** A balustrade of stone: plinth, turned balusters, coping, and piers a little higher than it; `runs` on through all pieces of the line. */
function balustrade(b, f, segments) {
  const total = segments.reduce((s, q) => s + Math.hypot(q.bx - q.ax, q.bz - q.az), 0), bays = Math.max(1, Math.round(total / BAY)), bay = total / bays;
  const STONE = '#cfc8b8', TOP = '#8d897e', h = f.height, cap = 0.13, foot = 0.17;
  let s0 = 0;
  segments.forEach(({ ax, az, ya, bx, bz, yb }) => {
    const len = Math.hypot(bx - ax, bz - az) || 1, ux = (bx - ax) / len, uz = (bz - az) / len, nx = -uz, nz = ux;
    b.at(ax, az);
    const at = (s, t, v) => [ax + ux * s + nx * t, ya + ((yb - ya) * s) / len + v, az + uz * s + nz * t];
    /** a block from s to e along it, t half its thickness, v to w its height; `ends`: its short sides show */
    const block = (s, e, t, v, w, ends, top = TOP) => {
      b.quad(at(s, t, v), at(e, t, v), at(e, t, w), at(s, t, w), [nx, 0, nz], STONE, COPING);
      b.quad(at(e, -t, v), at(s, -t, v), at(s, -t, w), at(e, -t, w), [-nx, 0, -nz], STONE, COPING);
      b.quad(at(s, t, w), at(e, t, w), at(e, -t, w), at(s, -t, w), [0, 1, 0], top, COPING);
      if (!ends) return;
      b.quad(at(e, t, v), at(e, -t, v), at(e, -t, w), at(e, t, w), [ux, 0, uz], STONE, COPING);
      b.quad(at(s, -t, v), at(s, t, v), at(s, t, w), at(s, -t, w), [-ux, 0, -uz], STONE, COPING);
    };
    block(0, len, 0.17, -0.4, foot, false, STONE);
    block(0, len, 0.18, h - cap, h, false);
    b.quad(at(len, 0.18, h - cap), at(0, 0.18, h - cap), at(0, -0.18, h - cap), at(len, -0.18, h - cap), [0, -1, 0], STONE, COPING);
    for (let k = 0; k <= bays; k++) { // a pier belongs to every piece it reaches into
      const s = Math.max(0, k * bay - PIER - s0), e = Math.min(len, k * bay + PIER - s0);
      if (e - s < 0.02) continue;
      block(s, e, 0.2, -0.4, h + 0.02, true, STONE); block(Math.max(0, s - 0.04), Math.min(len, e + 0.04), 0.24, h + 0.02, h + 0.09, true);
    }
    // the turned part: a foot, a belly low down, a neck, four sides of three pieces each
    const n = Math.max(1, Math.round((bay - 2 * PIER) / TURNED)), step = (bay - 2 * PIER) / n, P = [[0.05, foot], [0.083, foot + 0.2], [0.042, h - cap - 0.16], [0.062, h - cap]];
    for (let k = 0; k < bays; k++) for (let i = 0; i < n; i++) {
      const s = k * bay + PIER + (i + 0.5) * step - s0;
      if (s < 0 || s >= len) continue;
      for (let j = 0; j + 1 < P.length; j++) {
        const [r, v] = P[j], [q, w] = P[j + 1];
        for (const [p, m] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { // corner on the line, then across it: the sides stand at 45 degrees
          const o = p * m > 0, A = o ? [p, 0] : [0, m], B = o ? [0, m] : [p, 0], c = Math.SQRT1_2;
          const near = (R, [a, d], y) => at(s + a * R, d * R, y);
          const face = [near(r, A, v), near(r, B, v), near(q, B, w), near(q, A, w)], norm = [(ux * p + nx * m) * c, 0, (uz * p + nz * m) * c];
          // counter-clockwise seen from outside
          const [a, d, e] = face, cx = (d[1] - a[1]) * (e[2] - a[2]) - (d[2] - a[2]) * (e[1] - a[1]), cz = (d[0] - a[0]) * (e[1] - a[1]) - (d[1] - a[1]) * (e[0] - a[0]);
          if (cx * norm[0] + cz * norm[2] < 0) face.reverse();
          b.quad(...face, norm, STONE, COPING);
        }
      }
    }
    s0 += len;
  });
}

const BAR = 0.18;               // m between the bars of an iron fence on a low wall (real ones 0.12: they flicker)
const WIRE = 0.09, POST = 2.5;  // m: between the wires of a chain-link fence (coarser than real, or it flickers), between its posts
const TALL = 2.2, MESH = 0.24;  // m: the ball fences of sports grounds from this height on have wider meshes (w19: a third of the triangles)

/** Steel railings, chain-link fences (every quad of theirs with both windings) and balustrades of stone. */
export function buildFences(fences, ground) {
  const b = builder();
  const METAL = '#3a3f41', ZINC = '#8b908e';
  const both = (p, q, r, s, n, hex = METAL, surf = STEEL) => {
    b.quad(p, q, r, s, n, hex, surf);
    b.quad(q, p, s, r, [-n[0], n[1], -n[2]], hex, surf);
  };
  for (const f of fences) {
    const { segments } = groundStrip(f.pts, footOf(f, ground));
    if (f.balustrade) { balustrade(b, f, segments); continue; }
    segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / len, uz = (bz - az) / len, n = [-uz, 0.6, ux];
      const h = f.height;
      b.at(ax, az);
      if (f.chainlink) {
        const at = (s, v) => [ax + ux * s, ya + (yb - ya) * (s / len) + v, az + uz * s];
        const lo = 0.04, hi = h - 0.04, tall = h > TALL, r = tall ? 0.005 : 0.0035, step = tall ? MESH : WIRE;
        for (const v of [lo, hi]) both(at(0, v - 0.006), at(len, v - 0.006), at(len, v + 0.006), at(0, v + 0.006), n, ZINC);
        for (let s = -(hi - lo); s < len; s += step) { // both ways at 45 degrees, cut off at the ends of the piece
          const s0 = Math.max(0, s), s1 = Math.min(len, s + hi - lo), v0 = lo + s0 - s, v1 = lo + s1 - s;
          if (s1 - s0 < 0.02) continue;
          both(at(s0, v0 - r), at(s1, v1 - r), at(s1, v1 + r), at(s0, v0 + r), n, ZINC);
          both(at(s0, hi + lo - v0 - r), at(s1, hi + lo - v1 - r), at(s1, hi + lo - v1 + r), at(s0, hi + lo - v0 + r), n, ZINC);
        }
        const posts = Math.max(1, Math.round(len / POST));
        for (let p = 0; p <= posts; p++) {
          if (p === posts && joins(segments[i], segments[i + 1])) break;
          const s = (p / posts) * len, q = 0.024;
          both(at(s - q, -0.3), at(s + q, -0.3), at(s + q, h + 0.04), at(s - q, h + 0.04), n, ZINC);
        }
        return;
      }
      if (f.base) {                                       // the iron fence of a front garden: upright bars between two rails
        const at = (s, v) => [ax + ux * s, ya + ((yb - ya) * s) / len + v, az + uz * s];
        for (const v of [0.08, h - 0.14]) both(at(0, v), at(len, v), at(len, v + 0.035), at(0, v + 0.035), n, METAL, PAINTED);
        const bars = Math.max(1, Math.round(len / BAR));
        for (let p = 0; p < bars; p++) { const s = ((p + 0.5) / bars) * len; both(at(s - 0.009, 0), at(s + 0.009, 0), at(s + 0.009, h), at(s - 0.009, h), n, METAL, PAINTED); }
        for (const s of joins(segments[i], segments[i + 1]) ? [0] : [0, len]) both(at(s - 0.025, -0.1), at(s + 0.025, -0.1), at(s + 0.025, h + 0.05), at(s - 0.025, h + 0.05), n, METAL, PAINTED);
        return;
      }
      for (const [lo, hi] of [[h - 0.08, h], [h * 0.42, h * 0.42 + 0.05]]) {
        both([ax, ya + lo, az], [bx, yb + lo, bz], [bx, yb + hi, bz], [ax, ya + hi, az], n);
      }
      const posts = Math.max(1, Math.round(len / 0.6));
      for (let p = 0; p <= posts; p++) {
        if (p === posts && joins(segments[i], segments[i + 1])) break;
        const t = p / posts, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ya + (yb - ya) * t;
        const main = p === 0 || p === posts;
        const r = main ? 0.035 : 0.011, top = y + h + (main ? 0.05 : -0.04);
        both([x - ux * r, y - 0.3, z - uz * r], [x + ux * r, y - 0.3, z + uz * r], [x + ux * r, top, z + uz * r], [x - ux * r, top, z - uz * r], n);
      }
    });
  }
  return b.chunks;
}
