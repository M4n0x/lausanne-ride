#!/usr/bin/env node
// Holes in the fronts: looks from every street and path at the drawn houses (public/data/buildings/buildings.bin.gz) and lists where the first
// thing one sees of a house is the back of a wall: there a piece of its front is missing, and one looks into the hollow block.
//
//   node tools/hollow-fronts.mjs [--every n] [--json out.json] [--add]
//
//   --every n   only every n-th place (one every 7 m along the ways; test/hollow-fronts.test.js takes a few of them)
//   --add       puts the looks into pipeline/buildings/see_through.json: the next build of the houses closes those fronts (see_through.py)
//
// Left out: places under a roof or where nobody can stand (in a wall: squares are drawn along their outline, and that runs along the fronts),
// houses that a model draws and what is hidden behind the models (tools/leftovers.mjs), walls smaller than a man, and looks that come in through no outline (a wall that stands free).
import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { MeshoptDecoder } from 'meshoptimizer';
import { heroes } from './leftovers.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import { parseFootprints } from '../src/world/buildings/colliders.js';
import { inRing, isHiddenAt, partsById } from '../src/world/buildings/hide.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), LIST = path.join(ROOT, 'pipeline/buildings/see_through.json');
const EYE = 1.7, STEP = 7, FAR = 70;                 // m over the way; m between two places; m that one looks
const BODY = 0.4;                                   // m: nobody stands closer to a wall
const ROUND = 90, UP = [-0.02, 0.1, 0.24, 0.42, 0.65]; // directions round the eye, and how much they rise
const TALL = 2, LEAST = 1.5;                         // m, m²: smaller faces are no walls of a hall one looks into
const CELL = 4, W = 640, X0 = -1280, Z0 = -1520;     // grid of the triangles
const read = (p) => { const b = fs.readFileSync(path.join(ROOT, 'public/data', p)); return b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b; };

/** The triangles of the houses as drawn: { F: 9 numbers each, ID: the house, or less than 0 where a model stands instead and in tunnels }. */
async function houses(H) {
  await MeshoptDecoder.ready;
  const buf = read('buildings/buildings.bin.gz'), hl = buf.readUInt32LE(4), head = JSON.parse(buf.subarray(8, 8 + hl)), T = [], ID = [], parts = partsById(H.parts);
  for (const c of head.chunks) {
    const part = (q) => buf.subarray(8 + hl + q[0], 8 + hl + q[0] + q[1]), pos = new Uint16Array(c.verts * 4), idx = c.indexSize === 4 ? new Uint32Array(c.tris * 3) : new Uint16Array(c.tris * 3);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, part(c.pos));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, c.indexSize, part(c.idx));
    for (const [id, a, n] of c.bld) for (let t = a; t < a + n; t++) {
      const v = [];
      for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) v.push(c.origin[q] + pos[4 * idx[3 * t + k] + q] * c.scale);
      T.push(...v);
      ID.push(isHiddenAt(id, (v[0] + v[3] + v[6]) / 3, (v[2] + v[5] + v[8]) / 3, H.hidden, parts) ? -1 - id : id);
    }
  }
  // (w20x: what stands there instead, too: a pavilion drawn as a model before a block whose front was cut away for it counted as 96 looks into that block)
  for (const lined of [tunnels(), ...H.models.map((m) => m.tri)]) for (let i = 0; i < lined.length; i++) { T.push(lined[i]); if (i % 9 === 0) ID.push(-1); }
  return { F: new Float32Array(T), ID };
}

/** The tunnels that lead under houses, 9 numbers a triangle: the walls and the ceiling of each and its headwalls. They are drawn with the walls
 *  (src/world/walls), not with the houses; without them one looked past the edge of their mouth into a house that is whole (house 492, 60 looks). */
function tunnels() {
  const T = [], quad = (a, b, c, d) => T.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const w of JSON.parse(read('walls/walls.json.gz')).walls) {
    if (!w.open || w.k !== 'barrel' && w.k !== 'portal') continue;
    const at = (i) => w.p.slice(4 * i, 4 * i + 4), n = w.p.length / 4, wall = ([ax, az], [bx, bz], y0, y1) => quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]);
    if (w.k === 'barrel') for (let i = 0; i + 1 < n; i++) {
      const [ax, az, a0, a1] = at(i), [bx, bz, b0, b1] = at(i + 1), l = Math.hypot(bx - ax, bz - az) || 1, h = w.open[0] / 2, sx = -(bz - az) / l * h, sz = (bx - ax) / l * h, y0 = Math.min(a0, b0) - 1, y1 = Math.max(a1, b1);
      for (const s of [-1, 1]) wall([ax + s * sx, az + s * sz], [bx + s * sx, bz + s * sz], y0, y1);
      quad([ax - sx, a1, az - sz], [bx - sx, b1, bz - sz], [bx + sx, b1, bz + sz], [ax + sx, a1, az + sz]);
    } else {
      const a = at(0), b = at(n - 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, h = Math.min(0.5, w.open[0] / 2 / l), on = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], y0 = Math.min(a[2], b[2]), y1 = Math.min(a[3], b[3]);
      wall(on(0), on(0.5 - h), y0, y1);
      wall(on(0.5 + h), on(1), y0, y1);
      wall(on(0.5 - h), on(0.5 + h), (w.y0 ?? y0) + w.open[1], y1);
    }
  }
  return T;
}

/** cast(x, y, z, dx, dy, dz, far) → the first triangle on the way: [metres, triangle, seen from behind] or null. */
function caster(F) {
  const N = F.length / 9, cells = new Map(), mark = new Int32Array(N);
  let stamp = 0;
  for (let t = 0; t < N; t++) {
    const o = 9 * t, lo = (a) => Math.min(F[o + a], F[o + 3 + a], F[o + 6 + a]), hi = (a) => Math.max(F[o + a], F[o + 3 + a], F[o + 6 + a]);
    for (let i = Math.floor((lo(0) - X0) / CELL); i <= Math.floor((hi(0) - X0) / CELL); i++) for (let j = Math.floor((lo(2) - Z0) / CELL); j <= Math.floor((hi(2) - Z0) / CELL); j++) {
      const k = j * W + i, a = cells.get(k);
      if (a) a.push(t); else cells.set(k, [t]);
    }
  }
  return (ox, oy, oz, dx, dy, dz, far) => {
    stamp++;
    const si = Math.sign(dx), sj = Math.sign(dz), tx = si ? CELL / Math.abs(dx) : 1e9, tz = sj ? CELL / Math.abs(dz) : 1e9;
    let i = Math.floor((ox - X0) / CELL), j = Math.floor((oz - Z0) / CELL), best = far, bt = -1, back = false, t0 = 0;
    let nx = si ? ((i + (si > 0 ? 1 : 0)) * CELL + X0 - ox) / dx : 1e9, nz = sj ? ((j + (sj > 0 ? 1 : 0)) * CELL + Z0 - oz) / dz : 1e9;
    while (t0 < best) {
      for (const t of cells.get(j * W + i) ?? []) {
        if (mark[t] === stamp) continue;
        mark[t] = stamp;
        const o = 9 * t, ax = F[o], ay = F[o + 1], az = F[o + 2], ux = F[o + 3] - ax, uy = F[o + 4] - ay, uz = F[o + 5] - az, vx = F[o + 6] - ax, vy = F[o + 7] - ay, vz = F[o + 8] - az;
        const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
        if (det > -1e-9 && det < 1e-9) continue;
        const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) / det;
        if (u < 0 || u > 1) continue;
        const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < 0 || u + v > 1) continue;
        const w = (vx * qx + vy * qy + vz * qz) / det;
        if (w > 0.05 && w < best - (det < 0 ? 0.02 : 0)) { best = w; bt = t; back = det < 0; }     // (of two in one place the front counts)
      }
      if (nx < nz) { t0 = nx; nx += tx; i += si; } else { t0 = nz; nz += tz; j += sj; }
    }
    return bt < 0 ? null : [best, bt, back];
  };
}

/** The places one looks from: every STEP metres along the ways, [x, z, height of a deck or null]. */
function places() {
  const out = [];
  for (const w of JSON.parse(read('roads/roads.json')).ways) {
    if (w.tunnel || (w.layer ?? 0) < 0) continue;
    const p = w.pts;
    let rest = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
      for (let s = rest; s < l; s += STEP) out.push([p[i] + (p[i + 2] - p[i]) * s / l, p[i + 1] + (p[i + 3] - p[i + 1]) * s / l, w.bridge && w.ys ? w.ys[i / 2] : null]);
      rest = (rest - l) % STEP;
      if (rest < 0) rest += STEP;
    }
  }
  return out;
}

/** Does the look from (ax, az) to (bx, bz) come into the house through its outline? (Rings are cut in two at courts: such a cut is no wall.) */
function comesIn(rings, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz), X = [];
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], D = dx * ez - dz * ex;
    if (Math.abs(D) < 1e-9) continue;
    const t = ((r[j] - ax) * ez - (r[j + 1] - az) * ex) / D, u = ((r[j] - ax) * dz - (r[j + 1] - az) * dx) / D;
    if (u >= 0 && u <= 1 && t > 0 && t < 1 - 0.3 / l) X.push(t - 0.05 / l);
  }
  return X.some((t) => !rings.some((r) => inRing(ax + dx * t, az + dz * t, r)));
}

/** Is the place in a wall, or closer to one than a rider gets? (R: the outlines with their boxes) */
const inWall = (R, x, z) => R.some(({ r, x0, x1, z0, z1 }) => {
  if (x < x0 || x > x1 || z < z0 || z > z1) return false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], t = Math.max(0, Math.min(1, ((x - r[j]) * ex + (z - r[j + 1]) * ez) / (ex * ex + ez * ez || 1)));
    if (Math.hypot(x - r[j] - t * ex, z - r[j + 1] - t * ez) < BODY) return true;
  }
  return false;
});

/** Every look into a house: { places, houses: Map(id → [[eye x, y, z, wall seen from behind x, y, z], …]) }. */
export async function looksIn({ every = 1, first = 0 } = {}) {
  const hf = await Heightfield.load(), { F, ID } = await houses(await heroes(hf)), cast = caster(F), ground = (x, z) => hf.getHeight(x, z), rings = new Map(), found = new Map(), P = places();
  const fp = read('buildings/footprints.bin.gz');
  for (const f of parseFootprints(fp.buffer.slice(fp.byteOffset, fp.byteOffset + fp.length))) (rings.get(f.id) ?? rings.set(f.id, []).get(f.id)).push(f.ring);
  const under = (x, y, z) => cast(x, y, z, 1e-7, 1, 1e-7, 60), box = (r, k, f) => f(...r.filter((_, i) => i % 2 === k)) + (f === Math.min ? -BODY : BODY);
  const walls = [...rings.values()].flat().map((r) => ({ r, x0: box(r, 0, Math.min), x1: box(r, 0, Math.max), z0: box(r, 1, Math.min), z1: box(r, 1, Math.max) }));
  let n = 0;
  for (let e = first; e < P.length; e += every) {
    const [x, z, deck] = P[e], y = (deck ?? ground(x, z)) + EYE, off = (e * 0.61803) % 1;
    if (under(x, y, z) || deck == null && inWall(walls, x, z)) continue;
    n++;
    for (let a = 0; a < ROUND; a++) {
      const A = (a + off) / ROUND * 2 * Math.PI, dx = Math.cos(A), dz = Math.sin(A);
      for (const dy of UP) {
        const h = cast(x, y, z, dx, dy, dz, FAR);
        if (!h || !h[2] || ID[h[1]] < 0) continue;
        const [r, t] = h, o = 9 * t, px = x + dx * r, py = y + dy * r, pz = z + dz * r;
        if (py < ground(px, pz) + 0.05) continue;
        const ux = F[o + 3] - F[o], uy = F[o + 4] - F[o + 1], uz = F[o + 5] - F[o + 2], vx = F[o + 6] - F[o], vy = F[o + 7] - F[o + 1], vz = F[o + 8] - F[o + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
        if (Math.abs(ny) > 0.2 * l || l / 2 < LEAST || Math.max(F[o + 1], F[o + 4], F[o + 7]) - Math.min(F[o + 1], F[o + 4], F[o + 7]) < TALL) continue;
        let free = true;                              // (nor a hill between)
        for (let s = 2; s < r && free; s += 2) free = y + dy * s > ground(x + dx * s, z + dz * s);
        if (!free || !under(px - dx, py - dy, pz - dz) || !comesIn(rings.get(ID[t]) ?? [], x, z, px, pz)) continue;
        (found.get(ID[t]) ?? found.set(ID[t], []).get(ID[t])).push([x, y, z, px, py, pz].map((v) => +v.toFixed(2)));
      }
    }
  }
  return { places: n, houses: found };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i < 0 ? null : process.argv[i + 1]; }, { places: n, houses: H } = await looksIn({ every: +(arg('--every') ?? 1) });
  const L = [...H].sort((a, b) => b[1].length - a[1].length), sum = L.reduce((s, q) => s + q[1].length, 0);
  console.log(`${n} places, ${sum} looks into ${L.length} houses`);
  for (const [id, q] of L.filter((v) => v[1].length >= 5)) console.log(`  house ${id}: ${q.length} looks, e.g. from ${q[0].slice(0, 3)} to ${q[0].slice(3)}`);
  if (arg('--json')) fs.writeFileSync(arg('--json'), JSON.stringify(Object.fromEntries(L)));
  if (process.argv.includes('--add')) {
    const D = JSON.parse(fs.readFileSync(LIST, 'utf8')), rows = (a) => `[\n${a.map((v) => `  ${JSON.stringify(v)}`).join(',\n')}\n ]`;
    D.looks.push(...L.flatMap((q) => q[1]));
    fs.writeFileSync(LIST, `{\n "looks": ${rows(D.looks)},\n "anew": ${rows(D.anew)}\n}\n`);
    console.log(`${LIST}: ${D.looks.length} looks`);
  }
}
