// Walls (stone strips) and fences (posts + rails) following the terrain, triangles grouped by chunk.
import * as THREE from 'three';
import { groundStrip, footOf } from './format.js';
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

const STONES = ['#ffffff', '#ece6da', '#f4f2ea', '#dcdad0'];
const ASHLAR = [0.9, 0, 3], COPING = [0.8, 0, 2], STEEL = [0.45, 0.8, 0];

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

export function buildWalls(walls, ground) {
  const b = builder();
  walls.forEach((w, wi) => {
    const t = w.height > 2.5 ? 0.3 : 0.17; // half thickness
    const { segments } = groundStrip(w.pts, ground);
    const caps = levelCoping(segments);
    segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
      const [ca, cb] = caps[i];
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const h = w.height;
      const hex = STONES[(wi + (i >> 1)) % STONES.length];
      b.at(ax, az);
      const P = (x, z, s, y) => [x + nx * t * s, y, z + nz * t * s];
      b.quad(P(ax, az, 1, ya - 0.5), P(bx, bz, 1, yb - 0.5), P(bx, bz, 1, cb + h), P(ax, az, 1, ca + h), [nx, 0, nz], hex, ASHLAR);
      b.quad(P(bx, bz, -1, yb - 0.5), P(ax, az, -1, ya - 0.5), P(ax, az, -1, ca + h), P(bx, bz, -1, cb + h), [-nx, 0, -nz], hex, ASHLAR);
      const o = 1.35, lip = 0.11;
      b.quad(P(ax, az, o, ca + h + lip), P(bx, bz, o, cb + h + lip), P(bx, bz, -o, cb + h + lip), P(ax, az, -o, ca + h + lip), [0, 1, 0], '#e8e4da', COPING,
        [[i * 1.9, 0], [(i + 1) * 1.9, 0], [(i + 1) * 1.9, 0.3], [i * 1.9, 0], [(i + 1) * 1.9, 0.3], [i * 1.9, 0.3]]);
      b.quad(P(ax, az, o, ca + h), P(bx, bz, o, cb + h), P(bx, bz, o, cb + h + lip), P(ax, az, o, ca + h + lip), [nx, 0, nz], '#d8d4ca', COPING);
      b.quad(P(bx, bz, -o, cb + h), P(ax, az, -o, ca + h), P(ax, az, -o, ca + h + lip), P(bx, bz, -o, cb + h + lip), [-nx, 0, -nz], '#d8d4ca', COPING);
      const first = !joins(segments[i - 1], segments[i]), last = !joins(segments[i], segments[i + 1]);
      for (const [end, x, z, y, top, s] of [[first, ax, az, ya, ca, -1], [last, bx, bz, yb, cb, 1]]) {
        if (!end) continue;
        const n = [(bx - ax) / len * s, 0, (bz - az) / len * s];
        b.quad(P(x, z, -s, y - 0.5), P(x, z, s, y - 0.5), P(x, z, s, top + h), P(x, z, -s, top + h), n, hex, ASHLAR);
      }
    });
  });
  return b.chunks;
}

const WIRE = 0.09, POST = 2.5;  // m: between the wires of a chain-link fence (coarser than real, or it flickers), between its posts

/** Steel railings and chain-link fences; every quad is emitted with both windings. */
export function buildFences(fences, ground) {
  const b = builder();
  const METAL = '#3a3f41', ZINC = '#8b908e';
  const both = (p, q, r, s, n, hex = METAL) => {
    b.quad(p, q, r, s, n, hex, STEEL);
    b.quad(q, p, s, r, [-n[0], n[1], -n[2]], hex, STEEL);
  };
  for (const f of fences) {
    const { segments } = groundStrip(f.pts, footOf(f, ground));
    segments.forEach(({ ax, az, ya, bx, bz, yb }, i) => {
      const len = Math.hypot(bx - ax, bz - az) || 1;
      const ux = (bx - ax) / len, uz = (bz - az) / len, n = [-uz, 0.6, ux];
      const h = f.height;
      b.at(ax, az);
      if (f.chainlink) {
        const at = (s, v) => [ax + ux * s, ya + (yb - ya) * (s / len) + v, az + uz * s];
        const lo = 0.04, hi = h - 0.04, r = 0.0035;
        for (const v of [lo, hi]) both(at(0, v - 0.006), at(len, v - 0.006), at(len, v + 0.006), at(0, v + 0.006), n, ZINC);
        for (let s = -(hi - lo); s < len; s += WIRE) { // both ways at 45 degrees, cut off at the ends of the piece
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
