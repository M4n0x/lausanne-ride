#!/usr/bin/env node
// Lanes that keep off the kerbs, the islands and whatever stands beside them (w20). A lane lay at one distance from its street's line from end to end, but
// streets get wider and narrower: at 105 places cars had a wheel on the pavement, up to 2.7 m deep, and at 33 they drove through a pier, a wall, a trunk or the
// corner of a house. Now a lane leads aside where it has to, in a gentle curve and with the lanes beside it: network.json link[12], `[[a curve per lane along],
// [per lane against]]`, each `[s dm, cm to the right, s, cm, ...]` in the direction of travel, s along the link's line (0: no curve; format.js parseNetwork).
//
//   node pipeline/traffic/clear_lanes.mjs [--dry]     after everything that stands on the ground, before validate.mjs (which moves the parked cars)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sectionOf } from '../../src/world/roads/edges.js';

const STEP = 0.5;                       // m between two stations along a link, about
export const CAR = 0.9;                 // half the width of a car
const BUS = 1.28, AIR = 0.1;            // of a bus; and from there to the kerb
const APART = 1.9, APART_BUS = 2.25, BESIDE = 2.4;   // m between the middles of two lanes: opposite ones, and two in the same direction
const SLANT = 0.12, SOFT = 4;           // m aside per m of way at most; and over how many stations the curve is rounded
const REACH = 1.6;                      // so far aside a lane looks for room past something solid
const FLAG_BUS = 1;

const cum = (p) => { const c = [0]; for (let i = 1; i < p.length / 2; i++) c.push(c[i - 1] + Math.hypot(p[2 * i] - p[2 * i - 2], p[2 * i + 1] - p[2 * i - 1])); return c; };
const DRIVABLE = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|service|busway)(_link)?$/;

const level = (w) => !!(w.ys || w.bridge || w.tunnel);      // off the ground

/** The surveyed streets and the traffic islands, for "how far is it to the kerb here" */
export class Kerbs {
  constructor(roads, survey, corners = []) {
    this.cells = new Map(); this.isles = new Map(); this.corners = corners;
    for (const w of roads.ways) {
      if (!w.e || w.area || !DRIVABLE.test(w.kind) || w.pts.length < 4) continue;
      const o = { w, p: w.pts, c: cum(w.pts), sec: sectionOf(w) }, seen = new Set();
      for (let i = 0; i + 1 < o.c.length; i++) for (let t = 0; ; t += 6) {
        const f = Math.min(1, t / (o.c[i + 1] - o.c[i] || 1)), a = Math.floor((o.p[2 * i] + (o.p[2 * i + 2] - o.p[2 * i]) * f) / 16), b = Math.floor((o.p[2 * i + 1] + (o.p[2 * i + 3] - o.p[2 * i + 1]) * f) / 16);
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = `${a + u},${b + v}`; if (seen.has(k)) continue; seen.add(k); (this.cells.get(k) ?? this.cells.set(k, []).get(k)).push(o); }
        if (f >= 1) break;
      }
    }
    for (const [, x, z, ux, uz, wide, long, own, ring] of survey.islands ?? []) {
      let r = ring;
      if (!r) { const m = own ? 0 : long / 2, l = long / 2, h = wide / 2, cx = x + ux * m, cz = z + uz * m; r = [[-l, -h], [l, -h], [l, h], [-l, h]].flatMap(([a, b]) => [cx + ux * a - uz * b, cz + uz * a + ux * b]); }
      const k = `${Math.floor(x / 32)},${Math.floor(z / 32)}`; (this.isles.get(k) ?? this.isles.set(k, []).get(k)).push(r);
    }
  }

  near(x, z) { return this.cells.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? []; }

  /** Where (x, z) lies on a street: { s, t (m right of its line), d (from the line), dx, dz, past (m beyond its end) } */
  static on(o, x, z) {
    let b = null;
    for (let i = 0; i + 1 < o.c.length; i++) {
      const x0 = o.p[2 * i], z0 = o.p[2 * i + 1], l = o.c[i + 1] - o.c[i]; if (l < 1e-6) continue;
      const dx = (o.p[2 * i + 2] - x0) / l, dz = (o.p[2 * i + 3] - z0) / l, a = (x - x0) * dx + (z - z0) * dz, f = Math.max(0, Math.min(l, a)), d = Math.hypot(x - x0 - dx * f, z - z0 - dz * f);
      if (!b || d < b.d - 1e-9) b = { d, s: o.c[i] + f, t: (z - z0) * dx - (x - x0) * dz, dx, dz, past: Math.abs(a - f) };
    }
    return b;
  }

  /** The surveyed street that runs along a line in the same direction, or null; high: does it lie on a bridge or in a tunnel? */
  under(p, high) {
    const c = cum(p), votes = new Map();
    for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) {
      const [x, z, dx, dz] = along(p, c, c.at(-1) * f);
      for (const o of this.near(x, z)) { if (level(o.w) !== !!high) continue; const q = Kerbs.on(o, x, z); if (q.d < 2.6 && q.past < 0.3 && Math.abs(q.dx * dx + q.dz * dz) > 0.9) { const v = votes.get(o) ?? votes.set(o, [0, 0]).get(o); v[0]++; v[1] += q.d; } }
    }
    const best = [...votes].filter(([, v]) => v[0] >= 3).sort((a, b) => b[1][0] - a[1][0] || a[1][1] - b[1][1])[0];
    return best ? best[0] : null;
  }

  /** Is (x, z) on the carriageway of a street other than `not`, or in front of a rounded corner? */
  paved(x, z, not) {
    for (const o of this.near(x, z)) {
      if (o === not || (level(o.w) !== level(not.w) && ![o.w.nodes[0], o.w.nodes.at(-1)].some((v) => not.w.nodes.includes(v)))) continue;
      const q = Kerbs.on(o, x, z);
      if (q.past > 0.01 ? q.d < Math.min(o.sec.kerb(q.s, 1), o.sec.kerb(q.s, -1)) : q.d < o.sec.kerb(q.s, q.t > 0 ? 1 : -1)) return true;
    }
    return this.corners.some((k) => Math.abs(k.x - x) < 40 && Math.abs(k.z - z) < 40 && k.drives(x, z, 0));
  }

  /** The room between the kerbs of street `o` across the line through (x, z), which runs in direction (dx, dz): [m to the left (< 0), to the right]; endless in the mouth of a side street */
  room(o, x, z, dx, dz) {
    const q = Kerbs.on(o, x, z), way = q.dx * dx + q.dz * dz > 0 ? 1 : -1, a = -o.sec.kerb(q.s, -way) - q.t * way, b = o.sec.kerb(q.s, way) - q.t * way;
    const open = (t, by) => this.paved(x - dz * (t + 0.25 * by), z + dx * (t + 0.25 * by), o) && this.paved(x - dz * (t + 0.6 * by), z + dx * (t + 0.6 * by), o);
    return [open(a, -1) ? -Infinity : a, open(b, 1) ? Infinity : b];
  }

  /** The islands across the same line: [[from, to m to the right, which one]] */
  across(x, z, dx, dz) {
    const out = [], a = Math.floor(x / 32), b = Math.floor(z / 32), nx = -dz, nz = dx;
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const r of this.isles.get(`${i},${j}`) ?? []) {
      let lo = Infinity, hi = -Infinity;
      for (let k = 0, m = r.length - 2; k < r.length; m = k, k += 2) {
        const u0 = (r[m] - x) * dx + (r[m + 1] - z) * dz, u1 = (r[k] - x) * dx + (r[k + 1] - z) * dz;
        if (u0 > 0 === u1 > 0) continue;
        const f = u0 / (u0 - u1), t = (r[m] + (r[k] - r[m]) * f - x) * nx + (r[m + 1] + (r[k + 1] - r[m + 1]) * f - z) * nz;
        lo = Math.min(lo, t); hi = Math.max(hi, t);
      }
      if (hi > lo && Math.min(Math.abs(lo), Math.abs(hi)) < 14) out.push([lo, hi, r]);
    }
    return out;
  }
}

/** [x, z, dx, dz] at s m along a line, its direction taken over a metre to either side */
function along(p, c, s) {
  const at = (v) => { v = Math.max(0, Math.min(c.at(-1), v)); let i = 0; while (i < c.length - 2 && c[i + 1] < v) i++; const f = (v - c[i]) / (c[i + 1] - c[i] || 1); return [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * f, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * f]; };
  const [x, z] = at(s), a = at(s - 1), b = at(s + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return [x, z, (b[0] - a[0]) / l, (b[1] - a[1]) / l];
}

/** Places for the lanes at x (from left to right), as near to them as the limits lo, hi and the gaps between them allow; null: no room */
export function seat(x, gaps, lo, hi) {
  const y = [...x], n = x.length;
  for (let i = 0; i < n; i++) y[i] = Math.max(y[i], lo[i], i ? y[i - 1] + gaps[i - 1] : -Infinity);
  for (let i = n - 1; i >= 0; i--) y[i] = Math.min(y[i], hi[i], i < n - 1 ? y[i + 1] - gaps[i] : Infinity);
  return y.every((v, i) => v >= lo[i] - 1e-6) ? y : null;
}

/** Does a lane at t pass an island on its right side (seen along the link)? One that it touches: in the middle it parts the directions (keep right), a lane alone takes the wider side; but only where a car fits */
function passes({ from, to, mid, left, right }, t, dir, both, alone) {
  if (t > to + 0.6 || t < from - 0.6) return t > to;
  const by = both ? (dir ? t > mid + 1 : t > mid - 1) : alone ? right > left : t >= mid, fits = 2 * CAR + 0.1;
  return by ? right > fits || left < fits : left < fits && right > fits;
}

/** Shifts asked for at stations h m apart as a curve: nowhere less than asked for, no steeper than SLANT, rounded */
export function gentle(d, h = STEP) {
  const n = d.length, grow = (v) => {
    const w = v.map((_, i) => { let m = 0; for (let k = Math.max(0, i - SOFT); k <= Math.min(n - 1, i + SOFT); k++) m = Math.max(m, v[k]); return m; });
    for (let i = 1; i < n; i++) w[i] = Math.max(w[i], w[i - 1] - SLANT * h);
    for (let i = n - 2; i >= 0; i--) w[i] = Math.max(w[i], w[i + 1] - SLANT * h);
    return w.map((_, i) => { let m = 0; for (let k = i - SOFT; k <= i + SOFT; k++) m += w[Math.max(0, Math.min(n - 1, k))]; return m / (2 * SOFT + 1); });
  };
  const r = grow(d.map((v) => Math.max(0, v))), l = grow(d.map((v) => Math.max(0, -v)));
  return r.map((v, i) => v - l[i]);
}

/** The knots of a curve: [s dm, cm, ...], as few as keep within 3 cm; 0 where it is nowhere 6 cm */
export function knots(d, h = STEP) {
  if (d.every((v) => Math.abs(v) < 0.06)) return 0;
  const keep = new Set([0, d.length - 1]), cut = (a, b) => {
    let far = 0.03, at = -1;
    for (let i = a + 1; i < b; i++) { const e = Math.abs(d[i] - (d[a] + ((d[b] - d[a]) * (i - a)) / (b - a))); if (e > far) { far = e; at = i; } }
    if (at > 0) { keep.add(at); cut(a, at); cut(at, b); }
  };
  cut(0, d.length - 1);
  return [...keep].sort((a, b) => a - b).flatMap((i) => [Math.round(i * h * 10), Math.round(d[i] * 100)]);
}

/** The height a car rolls at along a list of [x, z, height to begin from or null]: from both ends, so that the end of a bridge does not count as the bank under it */
export function roll(world, hf, list) {
  const go = (v) => { let y = null; return v.map(([x, z, r]) => (y = world.groundAt(x, z, r ?? (y === null ? hf.getHeight(x, z) + 0.9 : y + 0.6)).y)); }, up = go(list), down = go([...list].reverse()).reverse();
  return up.map((v, j) => Math.max(v, down[j]));
}

/** How far a car at (x, z) stands in something solid, m; parked cars do not count (validate.mjs moves them), nor what lies over a tunnel's mouth */
export function solid(world, x, z, y) {
  const k = world.collide(x, z, CAR, y + 0.3);
  return k && !(k.kind === 'prop' && k.id === 'car') && k.id !== 'walls:portal' ? Math.hypot(k.x - x, k.z - z) : 0;
}

/** Gives the links of network.json their curves (in place); returns { bent, gone, left } */
export function clearLanes(world, hf, net, kerbs) {
  const bent = [], gone = [], left = [], links = net.links, J = new Map();
  for (const l of links) for (const j of [l[0], l[1]]) (J.get(j) ?? J.set(j, []).get(j)).push(l);
  // (a lane ends before the crossing street: sim.js buildLanes)
  const short = (l, j, L) => (J.get(j).length >= 3 ? Math.min(0.35 * L, Math.max(0, ...J.get(j).filter((o) => o !== l).map((o) => o[3] / 2)) + 1.2) : 0);
  const free = [-Infinity, Infinity];
  links.forEach((l, id) => {
    l.length = 12;
    if (!Array.isArray(l[11])) return;
    const p = l[8], c = cum(p), L = c.at(-1), n = Math.max(2, Math.round(L / STEP) + 1), h = L / (n - 1), ys = Array.isArray(l[9]) ? l[9] : null, own = kerbs.under(p, !!ys), bus = !!(l[7] & FLAG_BUS), wide = (bus ? BUS : CAR) + AIR;
    const from = short(l, l[0], L), to = L - short(l, l[1], L), S = Array.from({ length: n }, (_, j) => along(p, c, j * h)), driven = S.map((_, j) => j * h > from - 0.3 && j * h < to + 0.3 && Math.abs(S[j][0]) < 1240 && Math.abs(S[j][1]) < 1490);
    const deck = (s) => { let i = 0; while (i < c.length - 2 && c[i + 1] < s) i++; return ys[i] + ((ys[i + 1] - ys[i]) * (s - c[i])) / (c[i + 1] - c[i] || 1) + 0.6; };
    const room = S.map((q, j) => (own && driven[j] ? kerbs.room(own, ...q) : free)), isles = S.map((q, j) => (own && driven[j] ? kerbs.across(...q).filter(([u, v]) => v > room[j][0] && u < room[j][1]) : []));
    const sides = new Map();            // of each island: where it lies, its middle, and the room to its left and right
    isles.forEach((list, j) => { for (const [u, v, r] of list) { const q = sides.get(r) ?? sides.set(r, { mid: 0, n: 0, from: Infinity, to: -Infinity, left: Infinity, right: Infinity }).get(r); q.mid = (q.mid * q.n + (u + v) / 2) / (q.n + 1); q.n++; q.from = Math.min(q.from, u); q.to = Math.max(q.to, v); q.left = Math.min(q.left, u - room[j][0]); q.right = Math.min(q.right, room[j][1] - v); } });
    const at = (j, t) => [S[j][0] - S[j][3] * t, S[j][1] + S[j][2] * t];
    for (;;) {
      const [f, b] = l[11], lanes = [...b.map((v, k) => ({ x: -v, dir: 1, k })), ...f.map((v, k) => ({ x: v, dir: 0, k }))].sort((u, v) => u.x - v.x), x = lanes.map((v) => v.x);
      if (!lanes.length) return;
      const gaps = x.slice(1).map((v, i) => Math.min(v - x[i], lanes[i].dir !== lanes[i + 1].dir ? (bus ? APART_BUS : APART) : BESIDE));
      for (const lane of lanes) {
        Object.assign(lane, { y: roll(world, hf, S.map((_, j) => [...at(j, lane.x), ys ? deck(j * h) : null])), lo: S.map(() => -Infinity), hi: S.map(() => Infinity), d: S.map(() => 0), hits: 0 });
      }
      const hit = (lane, j, t) => solid(world, ...at(j, t), lane.y[j]);
      const both = f.length > 0 && b.length > 0;
      let tight = 0, narrow = 0, worst = null;
      for (let round = 0; round < 4; round++) {
        // what is solid beside a lane: from there on to the nearest place where a car passes it
        for (const lane of lanes) {
          lane.hits = 0;
          for (let j = 0; j < n; j++) {
            const t = lane.x + lane.d[j]; if (!driven[j] || hit(lane, j, t) <= 0.05) continue;
            lane.hits++;
            for (let d = 0.1, on = true; on && d <= REACH; d += 0.1) for (const e of [-d, d]) if (on && hit(lane, j, t + e) <= 0.05) { on = false; if (e < 0) lane.hi[j] = Math.min(lane.hi[j], t + e); else lane.lo[j] = Math.max(lane.lo[j], t + e); }
          }
        }
        if (round && !lanes.some((v) => v.hits)) break;
        tight = narrow = 0; worst = null;
        const put = S.map(([px, pz], j) => {
          if (!driven[j]) return x;
          for (let m = wide; m > 0.3; m -= 0.1) {
            const lo = lanes.map((v) => Math.max(room[j][0] + m, v.lo[j])), hi = lanes.map((v) => Math.min(room[j][1] - m, v.hi[j]));
            for (const isle of isles[j]) x.forEach((t, i) => { if (passes(sides.get(isle[2]), t, lanes[i].dir, both, x.length < 2)) lo[i] = Math.max(lo[i], isle[1] + m); else hi[i] = Math.min(hi[i], isle[0] - m); });
            const y = seat(x, gaps, lo, hi); if (!y) continue;
            if (m < CAR - 0.16) narrow++;
            if (m < CAR - 0.36) { tight++; if (!worst || m < worst[0]) worst = [m, px, pz]; }
            return y;
          }
          narrow++; tight++; worst = [0, px, pz];
          return null;
        });
        lanes.forEach((lane, i) => {
          const d = put.map((y) => (y ? y[i] - x[i] : NaN)); if (d.every(Number.isNaN)) return;
          for (let j = 0; j < n; j++) if (Number.isNaN(d[j])) d[j] = j ? d[j - 1] : d.find((v) => !Number.isNaN(v));
          lane.d = gentle(d, h); lane.ask = d;
        });
      }
      // no room for all of them over some length: a direction with two lanes loses the one that gives way most
      const out = lanes.filter((v) => l[11][v.dir].length > 1).map((v) => [v, (v.ask ?? []).reduce((a, d) => a + Math.abs(d), 0) + 2 * v.hits]).sort((u, v) => v[1] - u[1])[0];
      if (narrow * h > 7 && out) { gone.push({ id, off: +out[0].x.toFixed(2), m: +(narrow * h).toFixed(1), at: (worst ?? [0, ...S[n >> 1]]).slice(1, 3).map((v) => +v.toFixed(1)) }); l[11][out[0].dir].splice(out[0].k, 1); l[4 + out[0].dir]--; continue; }
      const curves = [f.map(() => 0), b.map(() => 0)];
      for (const lane of lanes) {
        const k = curves[lane.dir][lane.k] = knots(lane.dir ? [...lane.d].reverse().map((v) => -v) : lane.d, h);
        if (k) bent.push({ id, lane: lane.x, most: +Math.max(...lane.d.map(Math.abs)).toFixed(2) });
      }
      if (curves.some((v) => v.some(Boolean))) l[12] = curves;
      const hits = lanes.reduce((a, v) => a + v.hits, 0);
      if (tight || hits) left.push({ id, m: +(tight * h).toFixed(1), hits, at: (worst ?? [0, ...S[Math.max(0, S.findIndex((_, j) => driven[j] && lanes.some((v) => hit(v, j, v.x + v.d[j]) > 0.05)))]]).slice(1, 3).map((v) => +v.toFixed(1)), room: worst ? +worst[0].toFixed(1) : null });
      return;
    }
  });
  return { bent, gone, left };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), read = (f) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  const { loadWorld } = await import('../../src/robot/load-world.js'), { Corner } = await import('../../src/world/roads/edges.js');
  const FILE = 'public/data/traffic/network.json', { world, heightfield, roads } = await loadWorld(), net = read(FILE);
  const r = clearLanes(world, heightfield, net, new Kerbs(roads, read('pipeline/roads/street_survey.json'), read('public/data/roads/render.json').corners.map((c) => new Corner(c)).filter((c) => c.open)));
  if (!process.argv.includes('--dry')) fs.writeFileSync(path.join(root, FILE), JSON.stringify(net));
  console.log(`lanes: ${r.bent.length} led aside on ${new Set(r.bent.map((v) => v.id)).size} links, ${r.gone.length} taken out, ${r.left.length} links with too little room somewhere`);
  for (const k of ['gone', 'left']) for (const v of r[k]) console.log(`  ${k} ${JSON.stringify(v)}`);
}
