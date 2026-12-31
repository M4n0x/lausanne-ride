// The entrances of the metro against the survey (w19). The rings and heights below were read off the laser points of 2025 (roof edges:
// planes fitted to the points classified as buildings; floors of open cuts: lowest points), none of them come from pipeline/metro.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Heightfield } from '../src/core/heightfield.js';
import { parseProps } from '../src/world/props/format.js';
import { MeshBuilder } from '../src/world/metro/structures.js';
import { meshEntrance, meshWell, mouthRiser, wellFrame, wellRails } from '../src/world/metro/entrances.js';
import { look } from './rays.js';

const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8'));
const hf = await Heightfield.load();
const H = (x, z) => { const h = hf.getHeight(x, z); return Number.isFinite(h) ? h : null; };
const OUT = 0.4, UP = 0.3; // m

/** top of each roof: outline [x, z], y at a point of it, slope per metre east and south */
const ROOFS = [
  ['Jordils, house over the lift', [[-518.15, 498.14], [-513.64, 499.05], [-511.21, 486.99], [-515.71, 486.08]], 400.68, [-514.5, 490.6], [0.0158, -0.0344]],
  ['Grancy, station house', [[-402.97, -65.9], [-394.42, -64.05], [-392.98, -70.7], [-390.39, -70.14], [-383.71, -101.02], [-386.5, -101.63], [-383.73, -114.43], [-392.14, -116.25], [-395.64, -100.02], [-398.33, -100.6], [-404.99, -69.82], [-402.25, -69.22]], 430.74, [-394.4, -88.5], [0.0108, -0.0443]],
  ['Riponne, portico over the north stairs', [[-107.82, -973.51], [-102.74, -970.92], [-97.79, -980.63], [-102.87, -983.22]], 505.08],
  ['Riponne, north lift', [[-79.96, -966.22], [-75.09, -965.08], [-74.32, -968.39], [-79.18, -969.53]], 503.32],
  ['Riponne, south lift', [[-82.86, -954.88], [-77.9, -953.72], [-77.12, -957.03], [-82.09, -958.19]], 503.33],
  ['Bessières, south lifts', [[224.7, -726.08], [228.71, -721.75], [230.91, -723.78], [226.91, -728.12]], 519.63],
  ['Ours, hall', [[506.39, -776.57], [527.62, -769.76], [529.49, -775.56], [508.25, -782.38]], 538.92],
  ['Ours, canopy on the pavement', [[508.31, -781.82], [531.35, -774.42], [532.02, -776.52], [508.98, -783.92]], 537.25],
  ['Vigie, vault over the east stairs', [[-728.23, -823.45], [-730.09, -825.68], [-739.58, -817.78], [-737.73, -815.55]], 482.07], // a vault, 481.85 at its edges to 482.28: the middle
];
/** CHUV: only the glass front of the hall north of the hospital shows in the survey, the rest is under the street above it: points of its roof edge, y */
const CHUV_FRONT = [[[588.01, -1381.87], [596.5, -1381], [605.81, -1380]], 583.06];

/** floors of the open cuts: a point [x, z] and heading h, then [metres ahead of it, height] along a line u metres to its right */
const FLOORS = [
  ['Délices, west', -464, 207, 12.2, 0, 412, [[17, -0.5], [15, -0.9], [13, -1.8], [11, -2.8], [9, -3.1], [5, -3.3], [1, -3.2], [-5, -2.9], [-15, -2.3], [-25, -1.6], [-33, -1.35]]],
  ['Délices, east', -449, 207, 12.2, 0, 412, [[17, -0.7], [15, -1.2], [13, -2.1], [11, -2.8], [7, -3.05], [1, -3.3], [-9, -2.8], [-19, -2.15], [-29, -1.5], [-33, -1.25]]],
  ['Jordils, stairs at the north-east', -505.2, 456, 11.4, 0, 400, [[4.8, -2.1], [3.8, -2.65], [2.8, -3.2], [0.8, -3.8], [-1.2, -4.5], [-2.8, -5.4], [-4.8, -6.1], [-6.2, -6.1]]],
  ['Jordils, ramp', -524.8, 480, 12.4, 0, 397, [[-26, -2.0], [-14, -2.5], [-2, -3.05], [10, -3.55], [18, -3.3], [22.5, -3.1], [24.5, -2.4], [26.5, -1.4], [28.5, -0.8], [30.5, 0], [32.5, 1.1]]],
  ['Jordils, stairs beside the house', -514.5, 490.6, 11.4, 3.5, 397, [[-6.5, -1.4], [-4.5, -2.5], [-2.5, -2.5], [-1.5, -3.3], [-0.5, -3.9]]],
];

const drawn = (() => {
  const all = [];
  for (const e of data.entrances) { const B = new MeshBuilder(), G = new MeshBuilder(); meshEntrance(B, G, e, H, null, []); all.push([...B.pos, ...G.pos]); }
  for (const w of data.stairwells) { const B = new MeshBuilder(), G = new MeshBuilder(); meshWell(B, G, w, H, null); all.push([...B.pos, ...G.pos]); }
  // the level faces of each piece, four corners a face
  return all.map((p) => {
    const faces = [];
    for (let i = 0; i < p.length; i += 12) {
      const q = [0, 1, 2, 3].map((k) => [p[i + 3 * k], p[i + 3 * k + 1], p[i + 3 * k + 2]]), a = [1, 2, 3].map((k) => [q[k][0] - q[0][0], q[k][2] - q[0][2]]);
      if (Math.abs(a[0][0] * a[1][1] - a[0][1] * a[1][0]) + Math.abs(a[1][0] * a[2][1] - a[1][1] * a[2][0]) > 1) faces.push(q); // > 0.5 m² seen from above
    }
    return faces;
  });
})();
const inside = (R, x, z) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > z) !== (R[j][1] > z) && x < ((R[j][0] - R[i][0]) * (z - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; };
const edge = (R, x, z) => Math.min(...R.map((p, i) => { const q = R[(i + 1) % R.length], dx = q[0] - p[0], dz = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] + dx * t - x, p[1] + dz * t - z); }));
function hull(P) {
  const S = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (Q) => { const h = []; for (const p of Q) { while (h.length > 1 && cr(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(S), ...half(S.reverse())];
}

test('entrances: roofs as measured, outline within 0.4 m and height within 0.3 m', () => {
  const bad = [];
  for (const [name, ring, y, at = ring[0], slope = [0, 0]] of ROOFS) {
    const top = (x, z) => y + slope[0] * (x - at[0]) + slope[1] * (z - at[1]);
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    // the level face over the middle of the ring at roof height, and all that hang together with it
    let best = null;
    for (const faces of drawn) {
      const near = faces.filter((q) => q.every(([x, yy, z]) => Math.abs(yy - top(x, z)) < UP));
      const set = near.filter((q) => inside(q.map((v) => [v[0], v[2]]), cx, cz));
      if (!set.length) continue;
      for (let k = 0; k < set.length; k++) for (const q of near) if (!set.includes(q) && q.some((v) => set[k].some((w) => Math.hypot(v[0] - w[0], v[2] - w[2]) < 0.02))) set.push(q);
      best = set.flat();
    }
    if (!best) { bad.push(`${name}: no roof within ${UP} m of ${top(cx, cz).toFixed(2)}`); continue; }
    // (the hulls: Grancy has notched corners)
    const D = hull(best.map(([x, , z]) => [x, z]));
    const M = hull(ring), miss = Math.max(...M.map(([x, z]) => edge(D, x, z))), over = Math.max(...D.map(([x, z]) => edge(M, x, z)));
    if (process.env.SHOW) console.log(name, 'corner off', miss.toFixed(2), 'drawn corner off', over.toFixed(2));
    if (miss > OUT || over > OUT) bad.push(`${name}: outline ${Math.max(miss, over).toFixed(2)} m off`);
  }
  assert.deepEqual(bad, []);
});

test('entrances: the hall of CHUV has its roof edge where the survey has it', () => {
  const [pts, y] = CHUV_FRONT;
  const near = drawn.flat().filter((q) => q.every((v) => Math.abs(v[1] - y) < UP && Math.hypot(v[0] - 596.5, v[2] + 1378) < 25)).flat();
  assert.ok(near.length > 3, `no roof within ${UP} m of ${y}`);
  const D = hull(near.map(([x, , z]) => [x, z])), off = pts.map(([x, z]) => edge(D, x, z));
  if (process.env.SHOW) console.log('CHUV front', off.map((d) => d.toFixed(2)).join(' '));
  assert.ok(Math.max(...off) <= OUT, `roof edge ${Math.max(...off).toFixed(2)} m off`);
});

test('entrances: the floor of every open cut as measured, within 0.3 m', () => {
  const bad = [];
  for (const [name, x0, z0, deg, u, ref, pts] of FLOORS) {
    const h = (deg * Math.PI) / 180, fx = Math.sin(h), fz = -Math.cos(h), off = [];
    for (const [v, rel] of pts) {
      const x = x0 + fx * v - fz * u, z = z0 + fz * v + fx * u;
      let y = null;
      for (const w of data.stairwells) {
        const F = wellFrame(w), a = (x - w.a[0]) * F.tx + (z - w.a[1]) * F.tz, b = (x - w.a[0]) * F.rx + (z - w.a[1]) * F.rz;
        if (a >= 0 && a <= F.L && Math.abs(b) < F.hw) y = F.floor(a);
      }
      if (y === null) bad.push(`${name}: no cut ${v} m along`);
      else off.push(y - ref - rel);
    }
    if (process.env.SHOW) console.log(name, off.map((d) => d.toFixed(2)).join(' '));
    const worst = Math.max(...off.map(Math.abs));
    if (worst > UP) bad.push(`${name}: floor ${worst.toFixed(2)} m off`);
  }
  assert.deepEqual(bad, []);
});

test('entrances: one goes level into every open mouth, no sill across it (w20, report 140, "weird entry": the riser stood up to the tops of the side walls)', () => {
  let mouths = 0;
  for (const w of data.stairwells) {
    const F = wellFrame(w), B = new MeshBuilder(), G = new MeshBuilder(); meshWell(B, G, w, H, null);
    for (const [end, u, out] of [[w.ends?.[0] ?? 'open', w.prof[0][0], -1], [w.ends?.[1], F.L, 1]]) {
      if (end !== 'open' || u > F.cover) continue;
      mouths++;
      for (const [v0, v1, , , t0, t1] of mouthRiser(F, u, H)) for (const [v, t] of [[v0, t0], [v1, t1]]) {
        const g = H(...F.at(u + out * 0.05, v)) ?? F.floor(u);
        assert.ok(t <= Math.max(g, F.floor(u)) + 0.02, `${w.name}: a sill of ${(t - Math.max(g, F.floor(u))).toFixed(2)} m, ${v.toFixed(1)} m beside the middle`);
      }
      // nothing else of the cut stands in the opening either, up to a rider's head
      const P = B.pos, [ox, oz] = F.at(u, 0), [ax, az] = F.at(u + 1, 0), dx = ax - ox, dz = az - oz;
      for (let i = 0; i < P.length; i += 3) {
        const a = (P[i] - ox) * dx + (P[i + 2] - oz) * dz, v = (P[i + 2] - oz) * dx - (P[i] - ox) * dz;
        if (Math.abs(a) > 0.1 || Math.abs(v) > F.inner - 0.12 || P[i + 1] > F.floor(u) + 1.9) continue;
        const g = Math.max(F.floor(u), H(...F.at(u + out * 0.05, v)) ?? -Infinity);
        assert.ok(P[i + 1] < g + 0.06, `${w.name}: something ${(P[i + 1] - g).toFixed(2)} m high in its mouth`);
      }
    }
  }
  assert.ok(mouths >= 12, `${mouths} open mouths`);
});

test('Saint-François, passage to the Petit-Chêne: floor and street before it as on the laser of 2025 (w20, report 140)', () => {
  const w = data.stairwells.find((q) => q.name === 'Saint-François ouest, Petit-Chêne'), F = wellFrame(w);
  for (const [u, y] of [[0.6, 488.83], [1.6, 488.76], [2.6, 488.68], [3.6, 488.61], [4.6, 488.53], [5.6, 488.44]]) assert.ok(Math.abs(F.floor(u) - y) < 0.08, `floor ${F.floor(u).toFixed(2)} for ${y} at ${u} m`);
  for (const [u, y] of [[-2.4, 489], [-0.4, 488.92]]) for (const v of [-1.5, 0, 1.5]) assert.ok(Math.abs(H(...F.at(u, v)) - y) < 0.2, `street ${H(...F.at(u, v)).toFixed(2)} for ${y}, ${-u} m before the mouth, ${v} m beside its middle`);
});

test('entrances: nothing of the street furniture stands in a cut of the metro', () => {
  const props = parseProps(JSON.parse(readFileSync(new URL('../public/data/props/props.json', import.meta.url), 'utf8'))), bad = [];
  let n = 0;
  for (const [kind, list] of Object.entries(props)) if (Array.isArray(list)) for (const { x, z } of list) if (Number.isFinite(x) && Number.isFinite(z)) {
    n++;
    for (const w of data.stairwells) {
      const F = wellFrame(w), u = (x - w.a[0]) * F.tx + (z - w.a[1]) * F.tz, v = (x - w.a[0]) * F.rx + (z - w.a[1]) * F.rz;
      if (u > 0 && u < Math.min(F.L, F.cover) && Math.abs(v) < F.hw) bad.push(`${w.name}: ${kind} at ${x}, ${z}`);
    }
  }
  assert.ok(n > 4000, `${n} props read`);
  assert.deepEqual(bad, []);
});

test('walls and roofs of the station houses look outwards: a face that looks inwards keeps itself in the shade', () => {
  const list = data.entrances.filter((e) => e.kind === 'station' || e.kind === 'shelter'); assert.ok(list.length >= 4);
  for (const e of list) {
    const B = new MeshBuilder(), G = new MeshBuilder(); meshEntrance(B, G, e, () => e.y, () => [0, 0, 1, 1], []);
    const m = [0, 1].map((k) => e.ring.reduce((s, p) => s + p[k], 0) / e.ring.length); let out = 0, walls = 0, up = 0, roof = 0;
    for (let t = 0; t < B.idx.length; t += 3) {
      const v = [0, 1, 2].map((k) => B.pos.slice(B.idx[t + k] * 3, B.idx[t + k] * 3 + 3)), n = B.nor.slice(B.idx[t] * 3, B.idx[t] * 3 + 3);
      const a = v[1].map((q, k) => q - v[0][k]), b = v[2].map((q, k) => q - v[0][k]), A = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]) / 2;
      const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3);
      if (Math.abs(n[1]) < 0.5) { if (e.kind === 'station') { walls += A; if (n[0] * (c[0] - m[0]) + n[2] * (c[2] - m[1]) > 0) out += A; } } else if (c[1] > e.roof[0] - 0.1) { roof += A; if (n[1] > 0) up += A; }
    }
    assert.ok(up > 0.9 * roof, `${e.name}: ${up.toFixed(0)} of ${roof.toFixed(0)} m2 of the roof look up`);
    if (e.kind === 'station') assert.ok(out > 0.85 * walls, `${e.name}: ${out.toFixed(0)} of ${walls.toFixed(0)} m2 of the walls look out`);
  }
});

test('the handrail of an escalator turns round at both ends: no box cut off square, and none one looks into (w30)', () => {
  const bad = []; let ends = 0;
  for (const w of [...data.stairwells, ...(data.platformStairs ?? [])].filter((q) => q.esc && q.rails)) {
    const F = wellFrame(w), B = new MeshBuilder(); meshWell(B, new MeshBuilder(), w, H, null); const T = Array.from({ length: B.idx.length / 3 }, (_, i) => [0, 1, 2].flatMap((k) => { const j = 3 * B.idx[3 * i + k]; return [B.pos[j], B.pos[j + 1], B.pos[j + 2]]; }));
    const [o, q] = [F.at(0, 0), F.at(1, 0)], along = [q[0] - o[0], 0, q[1] - o[1]];
    for (const r of wellRails(w)) for (const v of w.rails) for (const [u, k, room] of [[r[0], -1, r[1] - r[0]], [r.at(-1), 1, r.at(-1) - r.at(-2)]]) {
      if (room < 0.3) continue; ends++;                                                     // (the foot stands at a door)
      const from = F.at(u + k * 0.6, v), deep = (h, side) => { const p = [from[0] - along[2] * side, F.floor(u) + h, from[1] + along[0] * side], t = look(T, p, along.map((c) => -k * c), 1.6)?.t; return t === undefined ? Infinity : t - 0.6; }, at = (h) => Math.max(...[-0.05, 0.05].map((s) => deep(h, s)));
      const mid = at(0.57), up = at(0.88), down = at(0.3), name = `${w.name} at ${u.toFixed(1)}, ${v}`; if (Math.abs(mid) > 0.08) bad.push(`${name}: its middle ${mid.toFixed(2)} m behind the end`); if (up < mid + 0.12 || up > 0.5) bad.push(`${name}: above ${up.toFixed(2)}`); if (down < mid + 0.05 || down > 0.4) bad.push(`${name}: below ${down.toFixed(2)}`);
      for (let h = 0.03; h < 0.9; h += 0.05) if (at(h) > 0.55) bad.push(`${name}: open at ${h.toFixed(2)}`);
      for (let h = 0.25; h < 0.88; h += 0.01) if (deep(h, 0) > at(h) - 0.02) bad.push(`${name}: the handrail has a gap at ${h.toFixed(2)}`);
    }
    for (let i = 0; i < B.nor.length; i += 3) if (Math.abs(Math.hypot(B.nor[i], B.nor[i + 1], B.nor[i + 2]) - 1) > 1e-3) { bad.push(`${w.name}: a face without a side, it would be black`); break; }
  }
  assert.ok(ends > 12, `only ${ends} ends looked at`); assert.deepEqual(bad.slice(0, 6), [], `${bad.length} of ${ends} ends`);
});

test('the glass of the railings lies in the shade of the houses round it: in the hall of the station the evening sun lit it through the wall (w30)', async () => {
  const { glassMesh } = await import('../src/world/metro/index.js'), m = glassMesh(THREE, new THREE.BufferGeometry()); assert.equal(m.name, 'metro-glass'); assert.equal(m.receiveShadow, true); assert.ok(m.material.transparent && !m.castShadow, 'and throws none itself');
});
