// Stairs in the open (w19): every flight lies in its own opening of the ground, with as many treads as its height asks for, and leads from
// ground to ground; no retaining wall stands in one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Heightfield } from '../src/core/heightfield.js';
import { parseWalls } from '../src/world/walls/format.js';
import { Pits, without } from '../src/world/stairs/pits.js';
import { treads, sides, across, sill } from '../src/world/stairs/mesh.js';
import { registerColliders } from '../src/world/stairs/colliders.js';
import { CollisionWorld } from '../src/physics/collision.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(fs.readFileSync(data('stairs/stairs.json')));
const hf = await Heightfield.load(), F = hf.pits.flights, by = new Map(F.map((f) => [f.id, f]));
const Q = {}, at = (f, s, t = 0) => { f.at(s, t, Q); return hf.getHeight(Q.x, Q.z); };

/** A level field of 40 x 40 m at 100 m with a terrace at 103 m from z = 20 on. */
function terrace(flights) {
  const N = 21, d = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) d[j * N + i] = j * 2 >= 20 ? 103 : 100;
  const h = new Heightfield({ x0: 0, z0: 0, cols: N, rows: N, res: 2, scale: 0.01, offset: 0 }, d);
  return h.openStairs({ flights, wells: [] });
}

test('stairs: polygon without a hole keeps its area', () => {
  const area = (P) => { let s = 0; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; }); return Math.abs(s) / 2; };
  const cell = [[0, 0], [2, 0], [2, 2], [0, 2]], hole = [[0.5, -1], [1.5, -1], [1.5, 1.5], [0.5, 1.5]];
  assert.ok(Math.abs(without(cell, hole).reduce((s, p) => s + area(p), 0) - (4 - 1.5)) < 1e-9);
  assert.deepEqual(without(cell, [[5, 5], [6, 5], [6, 6], [5, 6]]), [cell]);
});

test('stairs: a flight in a cut runs straight, the terrace beside it stays level', () => {
  // cut into the terrace: foot at z 18 (100 m), head at z 25 (103 m), 18 steps
  const h = terrace([{ id: 1, p: [21, 18, 21, 25], w: 2, y: [0, 100, 7, 103], n: [18], l: [103, 103, 103, 103], r: [103, 103, 103, 103], m: 0, h: 3 }]);
  const f = h.pits.flights[0];
  for (let s = 0; s <= 7; s += 0.25) assert.ok(Math.abs(h.getHeight(21, 18 + s) - (100 + 3 / 7 * s)) < 0.02, `tread line at ${s} m: ${h.getHeight(21, 18 + s)}`);
  for (const x of [19.4, 22.6]) for (const z of [21.5, 23, 24.5]) assert.ok(Math.abs(h.getHeight(x, z) - 103) < 0.02, `terrace at (${x}, ${z}): ${h.getHeight(x, z)}`);
  const T = treads(f), level = T.filter((t) => typeof t[2] === 'number');
  assert.equal(level.length, 19); // 17 treads and the half ones at both ends
  for (const side of [-1, 1]) for (const o of sides(f, side, h)) if (o.s > 2.5 && o.s < 6.5) assert.ok(o.top > 103 - 0.01, 'the side reaches the terrace');
  // the ground left beside it: nothing drawn in the opening
  for (const [k] of h.pits.cells) h.pits.faces(k, (poly) => {
    const i = k % h.cols, j = (k - i) / h.cols, x = poly.reduce((s, p) => s + p[0], 0) / poly.length, z = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    assert.ok(!h.pits.inside((i + x) * 2, (j + z) * 2), 'ground over the treads');
  });
});

test('stairs: the file holds the open flights, steps as high as steps are', () => {
  assert.ok(F.length > 400, `${F.length} flights`);
  assert.ok(fs.statSync(data('stairs/stairs.json')).size < 150_000);
  const odd = [];
  for (const f of json.flights) for (let k = 0; 2 * k + 3 < f.y.length; k++) {
    const n = f.n[k], d = Math.abs(f.y[2 * k + 3] - f.y[2 * k + 1]);
    if (n ? d / n < 0.07 || d / n > 0.24 : d > 0.45) odd.push(`${f.id}: ${d.toFixed(2)} m in ${n} steps`);
  }
  assert.ok(odd.length <= F.length * 0.03, `${odd.length}: ${odd.slice(0, 12).join('; ')}`);
});

test('stairs: no step in the way up, both ends on the ground they lead to', () => {
  const bad = [], ends = [];
  for (const f of F) {
    for (let s = 0.1; s < f.L; s += 0.2) { const d = Math.abs(at(f, s) - at(f, s - 0.1)); if (d > 0.18) bad.push(`${f.id} at ${s.toFixed(1)} m: ${d.toFixed(2)}`); }
    if (f.fixed) continue;
    for (const e of [0, 1]) if (!(f.shut & (e + 1)) && Math.abs(at(f, e ? f.L + 0.05 : -0.05) - f.height(e ? f.L : 0)) > 0.03) ends.push(f.id);
  }
  assert.deepEqual(bad, []);
  assert.ok(ends.length < F.length * 2 * 0.3, `${ends.length} of ${F.length * 2} ends more than 3 cm off the ground before them`);
});

test('stairs: no retaining wall in an opening', () => {
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))))), bad = [];
  for (const w of walls) if (w.kind !== 'portal' && w.kind !== 'barrel') for (let k = 0; k + 1 < w.pts.length; k++) {
    const a = w.pts[k], b = w.pts[k + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.25);
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n;
      for (const f of F) { if (f.fixed || x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue; f.locate(x, z, Q); if (Q.over < 1e-6 && Q.d < f.half - 0.1 && Q.s > 0.1 && Q.s < f.L - 0.1) bad.push(`${f.id} (${x.toFixed(1)}, ${z.toFixed(1)})`); }
    }
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('stairs: the places players reported', () => {
  // the round well at Port-Franc: level paving round it, floor 5.4 m lower, the flight along its wall
  assert.ok(Math.abs(hf.getHeight(-385.2, -768.7) - 479.4) < 0.15); assert.ok(Math.abs(hf.getHeight(-390.4, -768.7) - 474.0) < 0.05);
  const w = by.get(1380921254); assert.equal(w.n.reduce((a, b) => a + b), 33);
  // in front of the school: up to a landing and down again
  assert.ok(Math.abs(hf.getHeight(109, -842.9) - 516.1) < 0.02); assert.ok(hf.getHeight(109, -840.5) < 514.2);
  // cut into the terrace: treads well under the ground beside them
  for (const [id, deep] of [[338958733, 1.5], [333350263, 2.5], [435635576, 2.5]]) {
    const f = by.get(id); assert.ok(f, `flight ${id}`);
    const d = Math.max(...[-1, 1].flatMap((side) => sides(f, side, hf).map((o) => o.g - o.y))); assert.ok(d > deep, `${id}: ${d.toFixed(2)} m below the terrace`);
  }
  // down to a passage under the street: an opening as high as a person, as wide as the flight
  for (const id of [435635576, 333350263]) { const f = by.get(id), d = across(f, hf).find((o) => o.door); assert.ok(d && d.door - d.y0 > 2 && d.open >= 0.7, `way out at the foot of ${id}`); }
});

test('stairs: a yard below the wall is not taken for the ground beside a flight (by_hand.json, sides) (w19)', () => {
  // at its bend the flight's right side was read 6 m down, behind the wall: a hole of 2.3 m in the path along it
  const f = by.get(1375862251), { set } = JSON.parse(fs.readFileSync(new URL('../pipeline/stairs/by_hand.json', import.meta.url))).sides['1375862251'];
  for (const [side, i, j, level] of set) for (let k = i; k <= j; k++) assert.equal(f[side][k], level, `${side}[${k}]`);
  for (const [x, z] of [[745.3, -1288], [746, -1288]]) assert.ok(Math.abs(hf.getHeight(x, z) - 582.4) < 0.4, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}`);
});

test('stairs: where the ground beside a flight ends at a wall its cheek ends upright, not in a ramp twisted up the steps (w19, report 21)', () => {
  const f = by.get(338958733), W = sides(f, -1, hf), up = W.slice(1).filter((o, k) => o.s - W[k].s < 0.15 && o.top - W[k].top > 2);
  assert.equal(up.length, 1); assert.ok(up[0].s > 4.4 && up[0].s < 5.4, `the tip of the terrace stands at ${up[0].s.toFixed(2)} m`);
  const bad = [];
  for (const g of F) for (const side of [-1, 1]) {
    const P = sides(g, side, hf);
    for (let k = 1; k < P.length; k++) {
      const a = P[k - 1], b = P[k], d = Math.abs((b.top - b.y) - (a.top - a.y));
      if (b.s - a.s < 0.15 || b.s - a.s > 0.75 || d < 1.5) continue;
      // sharp: within a tenth of that stretch the ground beside it does most of the way
      const q = {}, G = Array.from({ length: 11 }, (_, i) => { g.at(a.s + ((b.s - a.s) * i) / 10, side * (g.half + 0.27), q); return hf.getHeight(q.x, q.z); });
      if (Math.max(...G.slice(1).map((v, i) => Math.abs(v - G[i]))) > 0.75 * Math.abs(G[10] - G[0]) && Math.abs(G[10] - G[0]) > 1.5) bad.push(`${g.id} side ${side} at ${a.s.toFixed(1)} m: ${d.toFixed(1)} m up in ${(b.s - a.s).toFixed(2)} m`);
    }
  }
  assert.deepEqual(bad, []);
});

test('stairs: the terrace beside the Escalier de Bel-Air carries people, a rider on the steps passes between the walls', async () => {
  const world = new CollisionWorld(hf); await registerColliders(world, { heightfield: hf });
  assert.ok(world.decks.some((d) => Math.abs(d.y0 - 493.8) < 0.01 && Math.hypot(d.x0 + 375, d.z0 + 858) < 5), 'a deck level with Place Bel-Air');
  const f = by.get(949415049);
  for (let s = 0.5; s < f.L; s += 0.5) { f.at(s, 0, Q); const c = world.collide(Q.x, Q.z, 0.45, hf.getHeight(Q.x, Q.z)); assert.ok(!c.hit, `blocked at ${s} m`); }
  // no crater round the light shaft beside the stairs of the car park Bellefontaine
  for (const [x, z] of [[360, -284], [360, -282], [361, -283]]) assert.ok(hf.getHeight(x, z) > 481.4, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(1)}`);
});

test('stairs: nothing stands in the middle of a flight, nor across a bridge or a path over its edge', async () => {
  const world = new CollisionWorld(hf); await registerColliders(world, { heightfield: hf });
  const bad = [];
  for (const f of F) for (let s = 0.4; s < f.L - 0.4; s += 0.4) { f.at(s, 0, Q); const y = hf.getHeight(Q.x, Q.z); if (Math.abs(y - f.height(s)) < 0.3 && world.collide(Q.x, Q.z, 0.3, y).hit) { bad.push(`${f.id} at ${s.toFixed(1)} m`); break; } }
  assert.deepEqual(bad, []);
  // the footbridge way/344984078 spans the flight way/344984084
  const W = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways.find((w) => w.id === 344984078).pts, f = by.get(344984084), n = 30;
  for (let i = 0; i <= n; i++) { const x = W[0] + (W[2] - W[0]) * i / n, z = W[1] + (W[3] - W[1]) * i / n; f.locate(x, z, Q); if (Q.over < 1) assert.ok(!world.collide(x, z, 0.3, 400).hit, `railing across the bridge at ${x.toFixed(1)}, ${z.toFixed(1)}`); }
});

test('stairs: a flight goes one way, its line has no hook', () => {
  for (const f of json.flights) {
    if (f.fixed || f.id < 1000 || json.flights.find((q) => q.id === f.id).with) continue;
    for (let i = 2; i < f.p.length - 2; i += 2) { const a = [f.p[i] - f.p[i - 2], f.p[i + 1] - f.p[i - 1]], b = [f.p[i + 2] - f.p[i], f.p[i + 3] - f.p[i + 1]]; assert.ok(a[0] * b[0] + a[1] * b[1] > -0.5 * Math.hypot(...a) * Math.hypot(...b), `${f.id} turns back at point ${i / 2}`); }
  }
});

test('stairs: where a path comes in from the side the flight is open on that side', () => {
  const ways = JSON.parse(fs.readFileSync(data('roads/roads.json'))).ways, shut = []; let n = 0;
  for (const f of F) {
    if (f.fixed || f.own) continue;
    const mine = new Set([f.id, ...(f.with ?? [])]);
    for (const w of ways) {
      if (mine.has(w.id) || w.bridge || w.tunnel || ['elevator', 'corridor', 'platform'].includes(w.kind)) continue;
      const m = w.pts.length / 2, p = Array.from({ length: m }, (_, k) => [w.pts[2 * k], w.pts[2 * k + 1]]);
      for (const P of [p, [...p].reverse()]) {
        const [x, z] = P[0];
        if (x < f.box[0] || x > f.box[2] || z < f.box[1] || z > f.box[3]) continue;
        f.locate(x, z, Q);
        if (Q.over > 0 || Q.d > f.half || Q.s < 1 || Q.s > f.L - 1) continue;    // its end lies in the flight: where does it leave it?
        let out = null;
        for (let k = 0; k + 1 < m && !out && k < 6; k++) {
          const [a, b] = [P[k], P[k + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let t = 0; t < L && !out; t += 0.1) { f.locate(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L, Q); if (Q.d > f.half + 0.12) out = Q.over > 0 ? 'end' : { side: Q.t < 0 ? -1 : 1, s: Q.s }; }
        }
        if (!out || out === 'end') continue;
        n++;
        if (!(f.open ?? []).some(([d, a, b]) => d === out.side && out.s >= a - 0.1 && out.s <= b + 0.1)) shut.push(`${w.id} into ${f.id} at ${out.s.toFixed(1)} m`);
      }
    }
  }
  assert.ok(n >= 12, `${n} paths from the side`);
  assert.deepEqual(shut, []);
});

test('stairs: no heap or hollow in a street beside a short flight (w19)', () => {
  // Avenue Marc-Dufour, two metres of steps down from the pavement: the even slope of the paths round them had thrown up the street by 2 m and dug it as deep
  const bad = [];
  for (let x = -1158; x <= -1149; x++) for (let z = -309; z <= -305; z++) { const h = hf.getHeight(x, z); if (Math.abs(h - 424.65) > 0.5) bad.push(`(${x}, ${z}) ${h.toFixed(2)}`); }
  assert.deepEqual(bad, []);
});

test('stairs: a path mapped past a flight leaves no hump or hollow in level ground (w19)', () => {
  // x, z, laser points of 2025; the slope laid along such paths had these corners 1.2 to 2 m off
  for (const [x, z, y] of [[387, -625, 510.0], [-919, -1147, 496.3], [225, -1101, 517.3], [407, -903, 533.3], [-1103, -607, 460.9], [-1153, -309, 424.7], [953, -159, 486.3], [-771, 41, 440.2], [-183, 539, 403.7]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.7, `ground at (${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, surveyed ${y}`);
});

// (w19) the ground is cut square at the outer corner of a bend, asked there it said it was whole: a hole to look through beside the landing
test('stairs: the outer corner of a bend belongs to the opening, for whoever asks', () => {
  let corners = 0; const out = [];
  for (const f of F) for (let k = 1; k + 1 < f.P.length; k++) for (const side of [-1, 1]) {
    const p = f.P[k], m = Math.hypot(p.mx, p.mz), h = f.half + 0.1;
    if (m < 1.02) continue;                    // (hardly a bend)
    corners++;
    if (!hf.pits.inside(p.x + p.mx * h * side, p.z + p.mz * h * side)) out.push(`${f.id} at (${p.x}, ${p.z})`);
  }
  assert.ok(corners > 20, `${corners} corners`);
  assert.deepEqual(out, []);
});

test('stairs: no retaining wall stands in front of the cheek of a stair built by hand (w19, report 7)', () => {
  // the double flight in front of a school at the Rue Pierre-Viret: the laser saw its cheek, and the search for walls had put an ivy wall before it
  const walls = parseWalls(JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))))), Q = {}, bad = [];
  const made = F.filter((f) => f.fixed);
  assert.ok(made.length >= 3, `${made.length} stairs by hand`);
  for (const w of walls) {
    if (w.kind === 'barrel' || w.kind === 'portal' || w.hero) continue;
    for (const f of made) {
      let m = 0;
      for (let k = 0; k + 1 < w.pts.length; k++) {
        const a = w.pts[k], b = w.pts[k + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
        for (let t = 0; t < L; t += 0.25) {
          const x = a.x + (b.x - a.x) * t / L, z = a.z + (b.z - a.z) * t / L;
          if (x < f.box[0] - 1 || x > f.box[2] + 1 || z < f.box[1] - 1 || z > f.box[3] + 1) continue;
          f.locate(x, z, Q);
          if (Q.over <= 0 && Q.s > 0.3 && Q.s < f.L - 0.3 && Q.d < f.half + 0.55) m += 0.25;
        }
      }
      if (m > 1.5) bad.push(`${w.id} ${m.toFixed(1)} m along ${f.id}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('stairs: no gap under the edge of a street that lies over the first or the last step (w19)', () => {
  const top = (t, e) => typeof t[2] === 'number' ? t[2] : t[2][e], bad = [], q = {}; let closed = 0;
  for (const f of hf.pits.flights) for (const end of [0, 1]) {
    if (f.shut & (end + 1)) continue;
    const T = treads(f), y = end ? top(T[T.length - 1], 1) : top(T[0], 0), S = sill(f, end, y, hf), H = [];
    for (let u = 0.05; u < 1; u += 0.1) { f.at(end ? f.L + 0.03 : -0.03, (2 * u - 1) * f.half * 0.995, q); H.push([u, hf.getHeight(q.x, q.z)]); }
    if (H.every(([, h]) => h - y > 1.1)) continue;                       // (a wall across the end)
    closed += S.length > 0;
    for (const [u, h] of H) {
      if (h < y + 0.03) continue;
      const p = S.find(([a, b]) => u >= a.u && u <= b.u), to = p ? p[2] + ((p[3] - p[2]) * (u - p[0].u)) / (p[1].u - p[0].u) : y;
      if (h - to > 0.08) bad.push(`${f.id} end ${end}: ${(h - to).toFixed(2)} m open`);
    }
  }
  assert.ok(closed > 300, `${closed} ends closed`);
  assert.ok(new Set(bad.map((b) => b.split(':')[0])).size <= 6, `${bad.length}: ${bad.slice(0, 6).join('; ')}`);
});
