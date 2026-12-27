// Where the quay walls stand and how high their coping lies: shared by the drawn stone (quays.js) and what the bike and
// the walkers stand on (colliders.js). Node-safe.
// Data: public/data/water/quays.bin.gz, see quays.js.

export const FACE_OUT = 0.08;   // face sits this far on the water side of the sd = 0 line
const FACE_MAX = 1.2;   // …or up to this far out where the terrain's shore cell is still above the lake
export const CAP_IN = 1.7;      // coping reaches this far inland (past the first land vertex)
const SPREAD_MAX = 0.25; // …and borrows at most this much from its neighbours (a level ledge, not a kerb)
const RAISE_MAX = 0.9;   // the coping rises at most this far above the slab's mean ground to cover the shore cell…
const PROM_MAX = 0.3;    // …and never more than this above the promenade behind the slab (w13, ouchy-w13-01: the
                         // raise left the coping up to 0.8 m above the path on narrow jetties; the terrain bake now
                         // levels the shore vertices under the slab, pipeline/terrain/surface_polish.py quay_shore)
const PROM_AT = 2.6;     // promenade sample: this far inland of the quay line
export const LIP = 0.04; // coping above the sampled ground
const NARROW = 8;        // m between the water on both sides of a mole: the 2 m ground can't carry a walk that narrow (its
                         // next vertex lies in the lake: a row of notches beside the path), so the two slabs meet in the middle

const done = new WeakMap();   // the layer and the colliders ask for the same buffer

/** Only the walls along the contour of the grid: the file's last `measured` records (meta.quays.measured) are the edges measured on the laser, which are
 *  drawn (quays.js) and ridden on (colliders.js) as they are, from shore.json (`quayEdges()` in shore/layout.js).
 *  { rec, n, topAt(a, b), inlandAt(a, b), faceAt(a, b), reachAt(a, b) }: the segments, and per end point (as recorded) the
 *  coping's height over the lake, the unit normal inland, how far the face stands out and how far the slab goes inland. */
export function quayShape(buffer, { lake, heightfield = null, measured = 0 }) {
  let s = done.get(buffer);
  if (!s) done.set(buffer, s = shape(buffer, lake, heightfield, measured));
  return s;
}

function shape(buffer, lake, heightfield, measured) {
  const all = new Int16Array(buffer), { rec, n } = dropFragments(all.subarray(0, all.length - measured * 5));
  // continuous tops: average the top of segments that share an endpoint
  const acc = new Map();
  const key = (x, z) => `${x},${z}`;
  for (let k = 0; k < n; k++) {
    const o = k * 5, t = rec[o + 4] / 100;
    for (const [a, b] of [[rec[o], rec[o + 1]], [rec[o + 2], rec[o + 3]]]) {
      const kk = key(a, b); const e = acc.get(kk);
      if (e) { e.s += t; e.c++; } else acc.set(kk, { s: t, c: 1 });
    }
  }
  const topAt = (a, b) => { const e = acc.get(key(a, b)); return e.s / e.c; };
  const nrm = new Map();
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    const dx = rec[o + 2] - rec[o], dz = rec[o + 3] - rec[o + 1], l = Math.hypot(dx, dz) || 1;
    for (const kk of [key(rec[o], rec[o + 1]), key(rec[o + 2], rec[o + 3])]) {
      const e = nrm.get(kk);
      if (e) { e[0] += -dz / l; e[1] += dx / l; } else nrm.set(kk, [-dz / l, dx / l]);
    }
  }
  const inlandAt = (a, b) => { const e = nrm.get(key(a, b)); const l = Math.hypot(e[0], e[1]) || 1; return [e[0] / l, e[1] / l]; };

  const reach = across(rec, n, inlandAt);
  const reachAt = (a, b) => reach.get(key(a, b)) ?? CAP_IN;

  // tops from the live terrain: mean ground across the slab, then 3 passes of neighbour smoothing along
  // the wall (endpoints shared by segments)
  // face offset per endpoint: past the line where the terrain's shore cell drops under the lake, so its
  // triangles can't stand proud of the face at the waterline (≤ FACE_MAX)
  const faceOut = new Map();
  if (heightfield?.getHeight) {
    const raw = new Map();
    const push = (kk, d) => { if (d > (raw.get(kk) ?? FACE_OUT)) raw.set(kk, d); };
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      const [ax, az] = inlandAt(rec[o], rec[o + 1]), [bx, bz] = inlandAt(rec[o + 2], rec[o + 3]);
      const x0 = rec[o] * 0.05, z0 = rec[o + 1] * 0.05, x1 = rec[o + 2] * 0.05, z1 = rec[o + 3] * 0.05;
      for (let f = 0; f <= 4; f++) {
        const t = f / 4, ix = ax + (bx - ax) * t, iz = az + (bz - az) * t;
        let out = FACE_OUT;
        for (let d = FACE_OUT; d <= FACE_MAX; d += 0.1) {
          if (heightfield.getHeight(x0 + (x1 - x0) * t - ix * d, z0 + (z1 - z0) * t - iz * d) > lake - 0.03) out = d + 0.1;
        }
        if (t <= 0.5) push(ka, Math.min(FACE_MAX, out));
        if (t >= 0.5) push(kb, Math.min(FACE_MAX, out));
      }
    }
    // spread along the wall (never below the raw need) so the face line doesn't jog in and out
    const adj = new Map();
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      if (!adj.has(ka)) adj.set(ka, []);
      if (!adj.has(kb)) adj.set(kb, []);
      adj.get(ka).push(kb); adj.get(kb).push(ka);
    }
    let cur = new Map([...adj.keys()].map((kk) => [kk, raw.get(kk) ?? FACE_OUT]));
    for (let it = 0; it < 4; it++) {
      const next = new Map();
      for (const [kk, d] of cur) {
        let s = d * 2, c = 2;
        for (const m of adj.get(kk)) { s += cur.get(m); c++; }
        next.set(kk, Math.max(raw.get(kk) ?? FACE_OUT, s / c));
      }
      cur = next;
    }
    for (const [kk, d] of cur) faceOut.set(kk, d);
  }
  const faceAt = (a, b) => faceOut.get(key(a, b)) ?? FACE_OUT;

  if (heightfield?.getHeight) {
    const nb = new Map();
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      if (!nb.has(ka)) nb.set(ka, []);
      if (!nb.has(kb)) nb.set(kb, []);
      nb.get(ka).push(kb); nb.get(kb).push(ka);
    }
    let top = new Map();
    for (const kk of acc.keys()) {
      const [a, b] = kk.split(',').map(Number);
      const [ix, iz] = inlandAt(a, b);
      const x = a * 0.05, z = b * 0.05;
      let g = 0;
      for (const d of [0.5, 1.0, 1.6]) g += heightfield.getHeight(x + ix * d, z + iz * d);
      g = g / 3 - lake;
      const r = reach.get(kk);
      if (r) for (let d = 0.6 * r; d <= 1.4 * r; d += 0.2) g = Math.max(g, heightfield.getHeight(x + ix * d, z + iz * d) - lake);   // the walk along the middle
      if (r) g += 0.05;                                                 // (a path laid on the ground there stays under it)
      top.set(kk, Number.isFinite(g) ? Math.min(6, Math.max(0.3, g)) : topAt(a, b));
    }
    for (let it = 0; it < 3; it++) {
      const next = new Map();
      for (const [kk, t] of top) {
        const ns = nb.get(kk) || [];
        let s = t * 2, c = 2;
        for (const m of ns) { s += top.get(m); c++; }
        next.set(kk, s / c);
      }
      top = next;
    }
    // floor: the highest terrain under the slab (the mean sits below the shore cell's land vertices, whose
    // triangles then poke through the coping as green teeth). Sampled across the slab at both ends and
    // along the segment; a rise of more than RAISE_MAX over the mean is a real step (terrace, stairs) and
    // is left to the terrain.
    const floor = new Map();
    const lift = (kk, g) => { if (Number.isFinite(g) && g > (floor.get(kk) ?? -1e9)) floor.set(kk, g); };
    for (let k = 0; k < n; k++) {
      const o = k * 5, ka = key(rec[o], rec[o + 1]), kb = key(rec[o + 2], rec[o + 3]);
      const [ax, az] = inlandAt(rec[o], rec[o + 1]), [bx, bz] = inlandAt(rec[o + 2], rec[o + 3]);
      const x0 = rec[o] * 0.05, z0 = rec[o + 1] * 0.05, x1 = rec[o + 2] * 0.05, z1 = rec[o + 3] * 0.05;
      let mA = -1e9, mB = -1e9;
      for (let f = 0; f <= 4; f++) {
        const t = f / 4, ix = ax + (bx - ax) * t, iz = az + (bz - az) * t;
        for (let d = -FACE_OUT; d <= CAP_IN + 1e-6; d += (CAP_IN + FACE_OUT) / 6) {
          const g = heightfield.getHeight(x0 + (x1 - x0) * t + ix * d, z0 + (z1 - z0) * t + iz * d) - lake;
          if (t <= 0.5) mA = Math.max(mA, g);
          if (t >= 0.5) mB = Math.max(mB, g);
        }
      }
      lift(ka, mA); lift(kb, mB);
    }
    // need[k]: the floor where it's within RAISE_MAX of the mean; spread 3 hops (~6 m) each way along the
    // wall (≤ SPREAD_MAX above the local floor) and smoothed, so recurring shore-cell teeth give a level
    // ledge, not a row of humps
    // cap[k]: the promenade behind the slab + PROM_MAX (never below the slab's mean)
    const cap = new Map();
    for (const kk of top.keys()) {
      const [a, b] = kk.split(',').map(Number);
      const [ix, iz] = inlandAt(a, b);
      const g = heightfield.getHeight(a * 0.05 + ix * PROM_AT, b * 0.05 + iz * PROM_AT) - lake;
      cap.set(kk, Math.max(top.get(kk), Number.isFinite(g) && !reach.has(kk) ? g + PROM_MAX : Infinity));
    }
    let need = new Map();
    for (const [kk, t] of top) {
      const f = floor.get(kk);
      need.set(kk, f !== undefined && f <= t + RAISE_MAX ? Math.max(t, Math.min(f, cap.get(kk))) : t);
    }
    const hard = new Map(need);
    for (let it = 0; it < 3; it++) {
      const next = new Map();
      for (const [kk, t] of need) {
        let m = t;
        for (const o of nb.get(kk) || []) m = Math.max(m, Math.min(need.get(o), top.get(kk) + RAISE_MAX, hard.get(kk) + SPREAD_MAX, cap.get(kk)));
        next.set(kk, m);
      }
      need = next;
    }
    for (let it = 0; it < 3; it++) {
      const next = new Map();
      for (const [kk, t] of need) {
        const ns = nb.get(kk) || [];
        let s = t * 2, c = 2;
        for (const m of ns) { s += need.get(m); c++; }
        next.set(kk, Math.max(hard.get(kk), Math.min(s / c, cap.get(kk))));
      }
      need = next;
    }
    for (const [kk, v] of need) acc.set(kk, { s: Math.min(6, Math.max(0.3, v)), c: 1 });
  }
  return { rec, n, topAt, inlandAt, faceAt, reachAt };
}

/** Moles with a wall on both sides, less than NARROW apart: end point -> half the way over to the other wall */
function across(rec, n, inlandAt) {
  const cell = (v) => Math.floor(v / NARROW), grid = new Map(), half = new Map();
  const seg = Array.from({ length: n }, (_, k) => Array.from(rec.subarray(k * 5, k * 5 + 4), (v) => v * 0.05));
  seg.forEach(([x0, z0, x1, z1], k) => {
    const c = `${cell((x0 + x1) / 2)},${cell((z0 + z1) / 2)}`;
    if (!grid.has(c)) grid.set(c, []);
    grid.get(c).push(k);
  });
  for (let k = 0; k < 2 * n; k++) {
    const o = (k >> 1) * 5 + (k & 1) * 2, a = rec[o], b = rec[o + 1], kk = `${a},${b}`;
    if (half.has(kk)) continue;
    const x = a * 0.05, z = b * 0.05, [ix, iz] = inlandAt(a, b);
    let d = NARROW;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const m of grid.get(`${cell(x) + i},${cell(z) + j}`) ?? []) {
      const [x0, z0, x1, z1] = seg[m], ex = x1 - x0, ez = z1 - z0, det = ix * ez - iz * ex;
      if (det < 0.7 * Math.hypot(ex, ez)) continue;                    // (only a wall that faces the other way)
      const t = ((x0 - x) * ez - (z0 - z) * ex) / det, u = ((x0 - x) * iz - (z0 - z) * ix) / det;
      if (t > 1 && t < d && u > -0.05 && u < 1.05) d = t;
    }
    half.set(kk, d < NARROW ? Math.max(CAP_IN, d / 2 + 0.05) : null);
  }
  for (const [kk, d] of half) if (!d) half.delete(kk);
  return half;
}

// Drop isolated quay fragments: chains (segments joined at shared endpoints) shorter than MIN_CHAIN metres are
// marching-squares noise around a water notch or a stray mask cell, not a quay (they read as floating slabs).
const MIN_CHAIN = 14;
export function dropFragments(rec) {
  const n = Math.floor(rec.length / 5);
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const at = new Map();
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    for (const kk of [`${rec[o]},${rec[o + 1]}`, `${rec[o + 2]},${rec[o + 3]}`]) {
      const j = at.get(kk);
      if (j === undefined) at.set(kk, k); else parent[find(k)] = find(j);
    }
  }
  const len = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const o = k * 5;
    len[find(k)] += Math.hypot(rec[o + 2] - rec[o], rec[o + 3] - rec[o + 1]) * 0.05;
  }
  const keep = [];
  for (let k = 0; k < n; k++) if (len[find(k)] >= MIN_CHAIN) keep.push(k);
  if (keep.length === n) return { rec, n };
  const out = new Int16Array(keep.length * 5);
  keep.forEach((k, i) => out.set(rec.subarray(k * 5, k * 5 + 5), i * 5));
  return { rec: out, n: keep.length };
}
