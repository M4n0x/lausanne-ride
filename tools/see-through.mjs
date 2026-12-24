#!/usr/bin/env node
// Finds slits between the walls of the cathedral's model: places where one looks past the end of a wall into the building and out
// again on its far side. Its stone is drawn from the front only, so such a slit shows whatever stands behind the church.
// (w17: a 1.35 m step in the west front and four more, 2 to 140 cm wide. hole-scan.mjs --inside finds them in the running game.)
//
//   node tools/see-through.mjs [far]
//
// The model is cut at a few heights. Round each cut stand about 200 eyes, 3 m apart on two rings; each looks all round with a
// one-dimensional picture of the cut walls. A direction counts when the first wall in it is seen from behind, `depth` metres past
// the edge one looks by and inside the church (the backs of mouldings, gables and flying arches are open too, but only a metre or two deep).
import { AXIS } from '../src/world/heroes/cath-kit.js';

const RING = [[-72, -23], [-45, -21], [-20, -19], [8, -24], [30, -14], [31, 10], [16, 23], [-14, 24], [-30, 24], [-52, 22], [-66, 23], [-75, 18], [-78, 0]];
/** Inside the church: nave and choir, transepts with their towers, the two west towers. */
const within = (u, v) => (Math.abs(v) < 11.4 && u > -66.7 && u < 22) || (Math.abs(v) < 17.2 && ((u > -6 && u < 12.8) || (u > -65 && u < -52.2)));
export const HEIGHTS = [527.1, 529.6, 532.1, 534.1, 538.6, 541.1, 543.6, 545.1];

function eyes(step = 3) {
  const out = [];
  RING.forEach((a, i) => {
    const b = RING[(i + 1) % RING.length], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step);
    for (let k = 0; k < n; k++) for (const o of [0, 7]) {
      const u = a[0] + ((b[0] - a[0]) * k) / n, v = a[1] + ((b[1] - a[1]) * k) / n, l = Math.hypot(u + 24, v * 2) || 1;
      out.push([u + ((u + 24) / l) * o, v + ((v * 2) / l) * o]);
    }
  });
  return out;
}

/** The walls cut at height y: [au, av, bu, bv, nu, nv] in the cathedral's axes, n = outward normal. */
function cut(parts, y) {
  const S = [];
  for (const p of Object.values(parts)) for (let i = 0; i < p.ni; i += 3) {
    const [a, b, c] = [p.idx[i] * 3, p.idx[i + 1] * 3, p.idx[i + 2] * 3], da = p.pos[a + 1] - y, db = p.pos[b + 1] - y, dc = p.pos[c + 1] - y;
    if (da > 0 === db > 0 && db > 0 === dc > 0) continue;
    const t = [a, b, c].map((j) => { const dx = p.pos[j] - AXIS.x, dz = p.pos[j + 2] - AXIS.z; return [dx * AXIS.c + dz * AXIS.s, p.pos[j + 1], -dx * AXIS.s + dz * AXIS.c]; }), d = [da, db, dc], P = [];
    for (let k = 0; k < 3; k++) { const q = (k + 1) % 3; if (d[k] > 0 !== d[q] > 0) { const f = d[k] / (d[k] - d[q]); P.push(t[k][0] + (t[q][0] - t[k][0]) * f, t[k][2] + (t[q][2] - t[k][2]) * f); } }
    if (Math.hypot(P[0] - P[2], P[1] - P[3]) < 1e-5) continue;
    const e = [0, 1, 2].map((k) => t[1][k] - t[0][k]), g = [0, 1, 2].map((k) => t[2][k] - t[0][k]);
    S.push([...P, e[1] * g[2] - e[2] * g[1], e[0] * g[1] - e[1] * g[0]]);
  }
  return S;
}

/** Slits in a model (Kit.parts): [{ u, v, y, width, depth, eye }], (u, v) = the nearer edge, the widest view of each at each height. */
export function seeThrough(parts, { heights = HEIGHTS, depth = 15, width = 0.015, bins = 12288 } = {}) {
  const W = (2 * Math.PI) / bins, Z = new Float64Array(bins), B = new Uint8Array(bins), found = new Map(), from = eyes();
  for (const y of heights) {
    const S = cut(parts, y);
    for (const [eu, ev] of from) {
      Z.fill(1e9); B.fill(0); // how far the first wall is, and whether one sees its back
      for (const [au, av, bu, bv, nu, nv] of S) {
        const pu = au - eu, pv = av - ev, qu = bu - eu, qv = bv - ev, cr = pu * qv - pv * qu;
        let t = Math.atan2(pv, pu), d = Math.atan2(qv, qu) - t;
        if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
        if (d < 0) { t += d; d = -d; }
        for (let i = Math.ceil(t / W - 0.5), e = Math.floor((t + d) / W - 0.5); i <= e; i++) {
          const c = Math.cos((i + 0.5) * W), sn = Math.sin((i + 0.5) * W), den = c * (qv - pv) - sn * (qu - pu), r = cr / den, k = ((i % bins) + bins) % bins;
          if (r > 0.02 && r < Z[k]) { Z[k] = r; B[k] = nu * c + nv * sn > 0; }
        }
      }
      for (let k = 0; k < bins; k++) {
        if (!B[k] || B[(k + bins - 1) % bins]) continue;
        let e = k; while (B[e % bins] && e - k < bins) e++;
        const l = Z[(k + bins - 1) % bins], r = Z[e % bins], near = Math.min(l, r), at = (l < r ? k - 0.5 : e + 0.5) * W, w = (e - k) * W * near, inside = Z[(k + ((e - k) >> 1)) % bins] - near, half = near + inside / 2;
        if (w < width || inside < depth || !within(eu + half * Math.cos(at), ev + half * Math.sin(at))) continue;
        const u = eu + near * Math.cos(at), v = ev + near * Math.sin(at), key = `${Math.round(u / 0.6)},${Math.round(v / 0.6)},${y}`, o = found.get(key);
        if (!o || o.width < w) found.set(key, { u: +u.toFixed(2), v: +v.toFixed(2), y, width: +w.toFixed(3), depth: +inside.toFixed(1), eye: [+eu.toFixed(1), +ev.toFixed(1)] });
      }
    }
  }
  return [...found.values()].sort((a, b) => b.width - a.width);
}

if (process.argv[1]?.endsWith('see-through.mjs')) {
  const { buildCathedral } = await import('../src/world/heroes/cathedral.js'), t0 = Date.now();
  const out = seeThrough(buildCathedral({ near: process.argv[2] !== 'far' }).parts);
  console.log(`${out.length} slits (${Date.now() - t0} ms)`);
  for (const s of out.slice(0, 30)) console.log(`  (u ${s.u}, v ${s.v}) at ${s.y} m: ${(s.width * 100).toFixed(1)} cm wide, ${s.depth} m deep, seen from (${s.eye})`);
}
