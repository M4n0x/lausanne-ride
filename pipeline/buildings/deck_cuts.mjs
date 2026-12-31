#!/usr/bin/env node
// Surveyed footbridges (pipeline/roads/deck_survey.json) through walls that are not there: swissBUILDINGS3D draws the car
// park Saint-François (and two houses) right across the ramp of the Passerelle du Grand-Pont, which passes between it and the next house.
// Cuts the space of the rider over the deck out of the triangles of the buildings listed in CUTS. Edits the shipped
// buildings.bin.gz only; the triangles outside the cut stay as they are.
// Also divides the walls of a block where a hand-made front begins (`fronts`).
//   node pipeline/buildings/deck_cuts.mjs [--dry]      (after pipeline/buildings/build.py; idempotent)
//   --dry also lists what stands in the way on every surveyed deck
import fs from 'node:fs';
import zlib from 'node:zlib';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { KNOWN } from '../../src/world/hero-palud/known.js';

// [way, building, from m, to m along the deck, m to the left, m to the right of its axis, m over the deck]
const CUTS = [
  [23406978, 973, 0.3, 53, -1.45, 1.45],
  [23406978, 2834, 0.3, 53, -1.45, 1.45],
  [23406978, 2835, 0.3, 53, -1.45, 1.45],
  [44613019, 974, 0, 30, -2.1, 2.1, 2.8],     // the deck starts under a corner of this house (roof 495.8 m)
];
// Flat roofs that are pavement: [building, from, to (x, z), m to the left, m to the right of that line, lowest, highest level]
const SLABS = [
  // Place Chauderon: the podium's roof stood 0.3 m over the walk beside the office block, 1.2 m over the way to the subway
  [686, [-630.6, -979.2], [-697.3, -1007.3], -6.25, 0.3, 488.4, 490.6],
  [686, [-697.3, -1007.3], [-703.7, -992.2], -5.6, 0.3, 488.4, 490.6],
];
// Space that the survey fills and a hand-made model leaves open: [building, frame of the model { o, t } (u along t, c to its left seen from above, y), boxes, each
// a list of half spaces [a, b, k, d]: inside where a u + b c + k y + d > 0]
const SPACES = [
  // report 156, Rue du Grand-Pont 1 (src/world/hero-palud/grandpont1.js): the walkway beside the shop with its roof and its outer wall; the thin roof on the street side,
  // round its south end; the front to the street from the pavement up to that roof
  [974, { o: [-187.37, -671.72], t: [-0.9103, 0.4139] }, [
    [[1, 0, 0, 4], [-1, 0, 0, 13.9], [0, 1, 0, 4.42], [0, -1, 0, 1], [-0.0335, 0, 1, -492.2], [0, 0, -1, 497]],
    [[-1, 0.16667, 0, 0.7333], [0, 1, 0, 27.5], [0, -1, 0, -2], [0, 0, 1, -495], [0, 0, -1, 495.75]],
    [[0, -1, 0, -25.22], [1, 0, 0, 6], [-1, 0, 0, 4.2], [0, 0, 1, -495], [0, 0, -1, 495.75]],
    [[-1, 0.16667, 0, 1.0833], [1, -0.16667, 0, -0.4833], [0, 1, 0, 22.62], [0, -1, 0, -4.4], [0, 0, 1, -492.25], [0, 0, -1, 495.72]],
  ]],
];
const LOW = -0.6, HIGH = 5.5;   // m: from under the slab to over the roofs beside it
const DIR = new URL('../../public/data/', import.meta.url).pathname, FILE = DIR + 'buildings/buildings.bin.gz';
const dry = process.argv.includes('--dry');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const decks = JSON.parse(fs.readFileSync(new URL('../roads/deck_survey.json', import.meta.url))).decks;

/** Boxes of a deck: one per segment, each { a, t, l, y0, dy, u0, u1 }; s = arc length. */
function boxes(id, s0 = 0, s1 = Infinity, u0 = -0.6, u1 = 0.6, high = HIGH) {
  const P = decks[id].pts, out = [];
  let s = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, az, ay] = P[i - 1], l = Math.hypot(P[i][0] - ax, P[i][1] - az), t = [(P[i][0] - ax) / l, (P[i][1] - az) / l];
    const a = Math.max(0, s0 - s), b = Math.min(l, s1 - s);
    // (a little over the joints: at a bend two square ends leave a wedge open, with a sliver of wall in it)
    if (b > a) out.push({ ax, az, t, a: i > 1 && a === 0 ? -0.4 : a, b: i + 1 < P.length && b === l ? l + 0.4 : b, ay, g: (P[i][2] - ay) / l, u0, u1, high });
    s += l;
  }
  return out;
}
/** The six planes of a box as functions that are > 0 inside. */
const planes = (k) => {
  const S = (p) => (p[0] - k.ax) * k.t[0] + (p[2] - k.az) * k.t[1], U = (p) => (p[2] - k.az) * k.t[0] - (p[0] - k.ax) * k.t[1];
  const Y = (p) => p[1] - k.ay - k.g * S(p);
  return [(p) => S(p) - k.a, (p) => k.b - S(p), (p) => U(p) - k.u0, (p) => k.u1 - U(p), (p) => Y(p) - LOW, (p) => k.high - Y(p)];
};
/** Polygon split by a plane: [inside, outside]. */
function split(poly, f) {
  const d = poly.map(f), In = [], Out = [];
  for (let i = 0; i < poly.length; i++) {
    const j = (i + 1) % poly.length;
    if (d[i] >= 0) In.push(poly[i]); if (d[i] <= 0) Out.push(poly[i]);
    if (d[i] * d[j] < 0) { const q = d[i] / (d[i] - d[j]), m = poly[i].map((v, k) => v + (poly[j][k] - v) * q); In.push(m); Out.push(m); }
  }
  return [In, Out];
}
const area = (p) => { let a = 0; for (let i = 2; i < p.length; i++) { const u = [0, 1, 2].map((k) => p[i - 1][k] - p[0][k]), v = [0, 1, 2].map((k) => p[i][k] - p[0][k]); a += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return a; };

/**
 * The hidden rings of the well-known houses marked `divide` (known.js), by block: [{ in: [planes > 0 inside], cut }]. The game takes a surveyed wall away by the middle of each triangle
 * (src/world/buildings/hide.js), so a wall that runs on past the end of a model goes or stays whole, by chance: at Rue Caroline 8 it stood through the new front once no shop divided it any more
 * (w27). Not for all models: the fronts of some reach further than their rings (Place de la Riponne 4: 17 m2 of old wall came back before the new one).
 */
const ALONG = 1.2, BEYOND = 0.3;   // m a wall must run inside a ring and go on outside it (the side wall behind a front crosses its ring in less: it stays whole)
function fronts() {
  const F = DIR + 'hero-palud/palud.json', data = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F)) : {}, of = new Map();
  for (const [key, h] of Object.entries(KNOWN)) if (h.divide && data[key]) for (const r of h.hide()) {
    const R = r.ring ?? r, n = R.length / 2, at = (i) => [R[2 * (i % n)], R[2 * (i % n) + 1]], turn = Array.from({ length: n }, (_, i) => { const [a, b, c] = [at(i), at(i + 1), at(i + 2)]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]); });
    const sign = Math.sign(turn.reduce((s, v) => s + v, 0)); if (turn.some((v) => v * sign < -1e-6)) continue;      // (only rings without a corner turned inwards)
    const planes_ = turn.map((_, i) => { const a = at(i), b = at(i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return (p) => (sign * ((b[0] - a[0]) * (p[2] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))) / l; });
    for (const id of new Set(data[key].blocks)) if (id != null) { if (!of.has(id)) of.set(id, []); of.get(id).push({ key, in: planes_, cut: 0 }); }
  }
  return of;
}
const upright = ([a, b, c]) => { const u = [0, 1, 2].map((k) => b[k] - a[k]), v = [0, 1, 2].map((k) => c[k] - a[k]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; return Math.abs(n[1]) < 0.3 * Math.hypot(...n); };
const long = (p) => { let l = 0; for (const a of p) for (const b of p) l = Math.max(l, Math.hypot(a[0] - b[0], a[2] - b[2])); return l; };
/** A wall piece in and outside a ring, or null where it does not run on. */
function divided(poly, planes_) {
  let p = poly; const out = [];
  for (const f of planes_) { const [a, b] = split(p, f); if (b.length > 2 && area(b) > 1e-3) out.push(b); p = a; if (p.length < 3) return null; }
  return long(p) > ALONG && out.some((o) => long(o) > BEYOND && area(o) > 0.05) ? [p, ...out] : null;
}

const raw = zlib.gunzipSync(fs.readFileSync(FILE)), hb = raw.readUInt32LE(4), head = JSON.parse(raw.subarray(8, 8 + hb)), blob = raw.subarray(8 + hb);
const jobs = CUTS.map(([way, id, ...r]) => ({ way, id, box: boxes(way, ...r).map(planes), cut: 0 }));
for (const [id, a, b, u0, u1, y0, y1] of SLABS) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  jobs.push({ way: 'slab', id, box: [planes({ ax: a[0], az: a[1], t, a: 0, b: l, ay: y0 - LOW, g: 0, u0, u1, high: y1 - y0 + LOW })], cut: 0 });
}
for (const [id, { o, t }, boxes] of SPACES) {
  const U = (p) => (p[0] - o[0]) * t[0] + (p[2] - o[1]) * t[1], C = (p) => -(p[0] - o[0]) * t[1] + (p[2] - o[1]) * t[0];
  jobs.push({ way: 'space', id, box: boxes.map((B) => B.map(([a, b, k, d]) => (p) => a * U(p) + b * C(p) + k * p[1] + d)), cut: 0 });
}
const walls = fronts();
const look = dry ? Object.keys(decks).map((id) => ({ id, box: boxes(id), hit: {} })) : [];
const parts = [];
let len = 0, changed = 0;
for (const c of head.chunks) {
  const get = (k, n, size) => { const b = new Uint8Array(n * size); MeshoptDecoder.decodeVertexBuffer(b, n, size, blob.subarray(c[k][0], c[k][0] + c[k][1])); return b; };
  const P = get('pos', c.verts, 8), C = get('col', c.verts, 4), E = get('ext', c.verts, 8), I8 = new Uint8Array(c.tris * 3 * c.indexSize);
  MeshoptDecoder.decodeIndexBuffer(I8, c.tris * 3, c.indexSize, blob.subarray(c.idx[0], c.idx[0] + c.idx[1]));
  const q = new Uint16Array(P.buffer), e = new Uint16Array(E.buffer), I = c.indexSize === 2 ? new Uint16Array(I8.buffer) : new Uint32Array(I8.buffer);
  const pt = (i) => [c.origin[0] + q[4 * i] * c.scale, c.origin[1] + q[4 * i + 1] * c.scale, c.origin[2] + q[4 * i + 2] * c.scale, q[4 * i + 3], e[4 * i]];
  const newV = [], tris = [], bld = [];
  let touched = false;
  for (const [id, s, n] of c.bld ?? []) {
    const start = tris.length, mine = jobs.filter((j) => j.id === id), rings = walls.get(id) ?? [];
    for (let t = s; t < s + n; t++) {
      const v = [I[3 * t], I[3 * t + 1], I[3 * t + 2]], poly = v.map(pt);
      for (const o of look) for (const k of o.box) {
        let p = poly; for (const f of planes({ ...k, ay: k.ay + 0.7, high: 1.9 })) { p = split(p, f)[0]; if (p.length < 3) break; }
        const a = p.length > 2 ? area(p) : 0;
        if (a > 0.02) { const x = p[0], S = (x[0] - k.ax) * k.t[0] + (x[2] - k.az) * k.t[1], h = (o.hit[id] ??= [0, 1e9, -1e9]); h[0] += a; h[1] = Math.min(h[1], S); h[2] = Math.max(h[2], S); }
      }
      let rest = [poly], hit = false;
      for (const j of mine) for (const B of j.box) {
        const next = [];
        for (const r of rest) {
          let p = r; const out = [];
          for (const f of B) { const [a, b] = split(p, f); if (b.length > 2) out.push(b); p = a; if (p.length < 3) break; }
          const a = p.length > 2 ? area(p) : 0;
          if (a < 0.02) next.push(r); else { hit = true; j.cut += a; next.push(...out.filter((o) => area(o) > 1e-3)); }
        }
        rest = next;
      }
      if (rings.length && upright(poly)) for (const r of rings) rest = rest.flatMap((p) => { const q = divided(p, r.in); if (q) { hit = true; r.cut++; } return q ?? [p]; });
      if (!hit) { tris.push(v); continue; }
      touched = true;
      for (const r of rest) {
        const at = r.map((p) => { const k = poly.indexOf(p); if (k >= 0) return v[k]; newV.push({ p, from: v[0] }); return c.verts + newV.length - 1; });
        for (let i = 2; i < at.length; i++) tris.push([at[0], at[i - 1], at[i]]);
      }
    }
    bld.push([id, start, tris.length - start]);
  }
  let enc = null;
  if (touched) {
    changed++;
    const n = c.verts + newV.length, P2 = new Uint8Array(n * 8), C2 = new Uint8Array(n * 4), E2 = new Uint8Array(n * 8);
    P2.set(P); C2.set(C); E2.set(E);
    const p2 = new Uint16Array(P2.buffer), e2 = new Uint16Array(E2.buffer);
    newV.forEach(({ p, from }, k) => {
      const i = c.verts + k;
      for (let a = 0; a < 3; a++) p2[4 * i + a] = Math.round((p[a] - c.origin[a]) / c.scale);
      p2[4 * i + 3] = Math.round(p[3]);
      C2.set(C.subarray(4 * from, 4 * from + 4), 4 * i); e2.set(e.subarray(4 * from, 4 * from + 4), 4 * i); e2[4 * i] = Math.round(p[4]);
    });
    const size = n > 65535 ? 4 : 2, idx = size === 2 ? new Uint16Array(tris.flat()) : new Uint32Array(tris.flat());
    enc = { pos: MeshoptEncoder.encodeVertexBuffer(P2, n, 8), col: MeshoptEncoder.encodeVertexBuffer(C2, n, 4), ext: MeshoptEncoder.encodeVertexBuffer(E2, n, 8),
      idx: MeshoptEncoder.encodeIndexBuffer(new Uint8Array(idx.buffer), idx.length, size) };
    Object.assign(c, { verts: n, tris: tris.length, indexSize: size, bld });
  }
  for (const k of ['pos', 'col', 'idx', 'ext']) {
    const b = enc ? enc[k] : blob.subarray(c[k][0], c[k][0] + c[k][1]);
    c[k] = [len, b.length];
    parts.push(b); len += b.length;
    const pad = (4 - (len % 4)) % 4;
    if (pad) { parts.push(new Uint8Array(pad)); len += pad; }
  }
}
for (const o of look) if (Object.keys(o.hit).length) console.log(o.id, Object.entries(o.hit).map(([b, h]) => `building ${b}: ${h[0].toFixed(1)} m2 at ${h[1].toFixed(1)}..${h[2].toFixed(1)} of its segment`).join('; '));
for (const j of jobs) console.log(`way ${j.way} through building ${j.id}: ${j.cut.toFixed(1)} m2 cut`);
for (const [id, R] of walls) for (const k of new Set(R.map((r) => r.key))) { const n = R.filter((r) => r.key === k).reduce((a, r) => a + r.cut, 0); if (n) console.log(`${k}: ${n} wall pieces of building ${id} divided where the model begins`); }
const cut = jobs.reduce((a, j) => a + j.cut, 0) > 2 || [...walls.values()].flat().some((r) => r.cut);   // (rounding leaves slivers on the edges of an earlier cut)
if (cut && !dry) {
  const h = Buffer.from(JSON.stringify(head), 'utf8'), hpad = (4 - (h.length % 4)) % 4, pre = Buffer.alloc(8);
  pre.write('CMB1', 0, 'ascii'); pre.writeUInt32LE(h.length + hpad, 4);
  const file = Buffer.concat([pre, h, Buffer.alloc(hpad, 0x20), ...parts]), gz = zlib.gzipSync(file, { level: 9 });
  const M = DIR + 'buildings/meta.json', meta = JSON.parse(fs.readFileSync(M));
  const sum = (k) => head.chunks.reduce((a, c) => a + c[k], 0);
  if (meta.triangles === meta.mesh.triangles) meta.triangles = sum('tris');
  meta.totalBytes += gz.length - meta.mesh.bytes;
  Object.assign(meta.mesh, { bytes: gz.length, rawBytes: file.length, triangles: sum('tris'), vertices: sum('verts') });
  fs.writeFileSync(FILE, gz); fs.writeFileSync(M, JSON.stringify(meta, null, 1));
}
console.log(cut ? `${changed} chunks changed` : 'nothing to cut');
