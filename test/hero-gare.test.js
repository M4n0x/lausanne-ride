// hero-gare: gare.json shape, local frame, model budgets per LOD, canopy columns on platforms, colliders in Node,
// and corridors: no collider wall crosses a way that runs through the station.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { stationTasks } from '../src/world/hero-gare/station.js';
import { buildCanopies } from '../src/world/hero-gare/canopy.js';
import { buildQuays } from '../src/world/hero-gare/quays.js';
import { quaySolids } from '../src/world/hero-gare/quay-plan.js';
import { makeFrame, platformAt, canopyColumns } from '../src/world/hero-gare/layout.js';
import { squareSolids, buildSquare } from '../src/world/hero-gare/square.js';
import { registerColliders } from '../src/world/hero-gare/colliders.js';
import * as THREE from 'three';
import { createMaterials } from '../src/world/hero-gare/materials.js';
import { flicker } from './flicker.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url)));
const fr = makeFrame(D.frame);
const G = 447.4;
const p1 = platformAt(D, '1');
const env = { ground: () => G, south: (u) => { const p = p1(u); return p ? p[2] : G; } };

function build(lod) {
  const B = new Builder();
  const out = {};
  let worst = 0;
  for (const t of stationTasks(B, D, env, lod, out)) { const a = performance.now(); t(); worst = Math.max(worst, performance.now() - a); }
  buildCanopies(B, D, lod); buildQuays(B, D, lod);
  return { B, out, worst };
}

test('data: ids, frame, station parts, platforms, posts, colliders; size budget', () => {
  assert.deepEqual(D.ids, [1359, 1347, 2779, 2796, 2800, 3139, 2838, 2839]);   // (3139, 2838: a container and a hall of the building years, not there in 2020)
  for (const k of ['wing', 'hall', 'eastPav', 'westPav']) {
    const p = D.station[k];
    assert.ok(p.u1 > p.u0 && p.vS > p.vN, k);
  }
  assert.ok(D.station.wing.u1 - D.station.wing.u0 > 200, 'the passenger building is ~215 m long');
  assert.ok(D.platforms.length >= 4 && canopyColumns(D).length >= 60);        // (the roofs over the platforms: yard-plan.js)
  assert.ok(D.colliders.walls.length > 50);
  assert.ok(fs.statSync(new URL('../public/data/hero-gare/gare.json', import.meta.url)).size < 300e3);
});

test('frame: toWorld / toLocal round trip', () => {
  for (const [u, v] of [[0, 0], [100, 20], [-50, 80], [214, -6]]) {
    const [x, z] = fr.toWorld(u, v);
    const [u2, v2] = fr.toLocal(x, z);
    assert.ok(Math.abs(u2 - u) < 1e-9 && Math.abs(v2 - v) < 1e-9);
  }
});

test('light: every face looks to the side from which its corners are lit (else a post is bright on its dark side, a corner without a direction a white dot)', () => {
  for (const lod of ['near', 'far']) {
    const { B } = build(lod), bad = {}; buildSquare(B, env, lod);
    for (const [m, p] of Object.entries(B.parts)) for (let q = 0; m !== 'lit' && q < p.ni; q += 3) {
      const I = [0, 1, 2].map((k) => 3 * p.idx[q + k]), [A, b, c] = I.map((i) => [p.pos[i], p.pos[i + 1], p.pos[i + 2]]), N = I.map((i) => [p.nrm[i], p.nrm[i + 1], p.nrm[i + 2]]), u = b.map((x, i) => x - A[i]), v = c.map((x, i) => x - A[i]), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...g);
      if (l < 1e-7) continue; const at = `${m} ${A.map((x) => x.toFixed(1)).join(', ')}`; if (N.some((n) => Math.abs(Math.hypot(...n) - 1) > 0.05)) (bad.none ??= []).push(at); else if (N.reduce((t, n) => t + n[0] * g[0] + n[1] * g[1] + n[2] * g[2], 0) < (l > 0.01 ? -0.9 : -2.4) * l && l > 0.002) (bad.turned ??= []).push(at);
    }
    assert.deepEqual(Object.entries(bad).map(([k, L]) => `${lod}: ${L.length} ${k}, as at ${L[0]} and ${L[L.length >> 1]}`), []);
  }
});

test('light: colours and directions are read inside a face, also where its edge crosses a pixel (else narrow faces show single white dots)', () => {
  const { mats } = createMaterials({ THREE }); for (const k of ['stone', 'metal', 'roof']) {
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; mats[k].onBeforeCompile(s);
    for (const [part, text] of [['vertex', s.vertexShader], ['fragment', s.fragmentShader]]) { assert.match(text, /centroid varying vec4 vColor;/, `${k}, ${part}`); assert.match(text, /centroid varying vec3 vNormal;/, `${k}, ${part}`); assert.doesNotMatch(text, /<(color|normal)_pars_/, `${k}, ${part}: declared once`); }
  }
});

test('light: the sun falls on both sides of thin steel; its shadow is looked up on the side one sees', () => {
  const { mats } = createMaterials({ THREE }); for (const k of ['metal', 'sign']) assert.ok('THIN' in (mats[k].defines ?? {}) && mats[k].defines.STANDARD === '', k);
});

test('light: no two faces of different colours lie in one plane, one over the other, where one sees them (they would flicker in triangles and stripes)', () => {
  // the helper itself: two plates at one height, seen from above; the same with a lid over them; a box that stands on a floor; two boxes side by side
  const B0 = () => { const B = new Builder(); B.use('stone'); return B; }, red = [0.6, 0.1, 0.1], blue = [0.1, 0.1, 0.6], n = (f) => { const B = B0(); f(B); return flicker(B.parts, { ground: 0 }).length; };
  const floor = (B) => B.poly([[-9, 0, -9], [-9, 0, 9], [9, 0, 9], [9, 0, -9]], [0.3, 0.3, 0.3]);
  assert.equal(n((B) => { floor(B); B.poly([[0, 0, 0], [0, 0, 1], [1, 0, 1], [1, 0, 0]], red); }), 1); assert.equal(n((B) => { floor(B); B.poly([[0, 0.02, 0], [0, 0.02, 1], [1, 0.02, 1], [1, 0.02, 0]], red); }), 0); assert.equal(n((B) => { floor(B); B.box(0, 1, 0, 1, 0, 1, red, 'xXyYzZ'); }), 0);
  assert.equal(n((B) => { B.box(0, 1, 0, 1, 0, 1, red, 'xXyYzZ'); B.box(1, 2, 0, 1, 0, 1, blue, 'xXyYzZ'); }), 0); assert.equal(n((B) => { B.box(0, 1, 0, 1, 0, 1, red, 'xXyYzZ'); B.box(0.5, 2, 0.5, 1.5, 0, 0.7, blue, 'xXyYzZ'); }), 1);
  for (const lod of ['near', 'far']) {
    const { B } = build(lod); buildSquare(B, env, lod); const L = flicker(B.parts, { ground: G }), fr2 = (x) => x.toFixed(2);
    assert.deepEqual(L.slice(0, 12).map((e) => `${fr2(e.area)} m² at ${e.at.map(fr2).join(', ')} (${e.parts.join('/')})`), [], `${lod}: ${L.length} places, ${fr2(L.reduce((t, e) => t + e.area, 0))} m²`);
  }
});

test('model: far and near LODs within budget, finite, few materials, small tasks', () => {
  const far = build('far'), near = build('near');
  assert.ok(far.B.triangles > 5e3 && far.B.triangles <= 40e3, `far ${far.B.triangles}`);
  assert.ok(near.B.triangles > far.B.triangles && near.B.triangles <= 250e3, `near ${near.B.triangles}`);
  for (const { B } of [far, near]) {
    assert.ok(Object.keys(B.parts).length <= 7, Object.keys(B.parts).join());
    for (const p of Object.values(B.parts)) {
      for (let i = 0; i < p.n * 3; i++) assert.ok(Number.isFinite(p.pos[i]));
      for (let i = 0; i < p.ni; i++) assert.ok(p.idx[i] < p.n);
    }
  }
  assert.ok(near.out.ceilings?.length > 0, 'marquee ceilings exported');
  assert.ok(near.worst < 200, `worst build task (generous: CI machines are loaded) ${near.worst.toFixed(1)} ms`);
});

test('canopy columns stand on platforms, clear of the edges', () => {
  const cols = canopyColumns(D);
  assert.ok(cols.length > 40);
  for (const c of cols) {
    const near = D.platforms.map((p) => platformAt(D, p.name)(c.u)).filter(Boolean)
      .some(([v, w]) => Math.abs(c.v - v) <= w / 2 - 0.75);
    assert.ok(near, `column at u ${c.u.toFixed(1)} v ${c.v.toFixed(1)} is off the platforms`);
    assert.ok(c.y1 > c.y0 + 2.5);
  }
});

test('colliders: register in Node (walls + columns)', async () => {
  let walls = 0, circles = 0, solids = 0;
  const world = {
    addPolygon(ring, o) { assert.ok(ring.length >= 6 && ring.every(Number.isFinite) && o.yMax > o.yMin + 0.5); solids++; },
    addWall(x0, z0, x1, z1, o) { assert.ok([x0, z0, x1, z1, o.yMin, o.yMax].every(Number.isFinite)); walls++; },
    addCircle(x, z, r, o) { assert.ok(r > 0 && o.yMax > o.yMin); circles++; },
    addDeck(pts, width) { assert.ok(width > 0.05 && pts.length > 1 && pts.every((p) => [p.x, p.y, p.z].every(Number.isFinite))); },       // (platform 1: gare-platform.test.js)
  };
  const assets = { loadJSON: async () => D }, square = squareSolids();   // (the roofs and walls of the square in front stand on its ground, so a ground is needed)
  const r = await registerColliders(world, { assets, heightfield: { getHeight: () => 447 } });
  assert.equal(walls, D.colliders.walls.length + square.walls.length);
  assert.equal(circles, canopyColumns(D).length + square.circles.length); assert.equal(solids, quaySolids(D).length);
  assert.deepEqual(r, { walls, columns: circles });
});

test('corridors: no wall crosses a way that runs through the station', () => {
  const roadsUrl = new URL('../public/data/roads/roads.json', import.meta.url);
  if (!fs.existsSync(roadsUrl)) return;
  const roads = JSON.parse(fs.readFileSync(roadsUrl, 'utf8'));
  const ids = new Set(D.colliders.corridors);
  const ways = roads.ways.filter((w) => ids.has(w.id));
  assert.ok(ways.length >= ids.size - 2, 'corridor ways still exist in roads.json');
  const cross = (a, b, c, d) => {
    const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
    return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
  };
  let hits = 0;
  for (const w of ways) {
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const a = [w.pts[i], w.pts[i + 1]], b = [w.pts[i + 2], w.pts[i + 3]];
      for (const [x0, z0, x1, z1] of D.colliders.walls) if (cross(a, b, [x0, z0], [x1, z1])) hits++;
    }
  }
  assert.equal(hits, 0);
});

test('indoor passages: doors at both ends, nothing in the vestibules of the hall (w17)', () => {
  const { walls, ceil, doors } = D.interior, H = D.station.hall;
  assert.ok(doors.length >= 2); // (w30: the passage of the western wing is a hall of its own now, gare-west.test.js; the plain one left runs from the great hall to that of the eastern pavilion)
  const vest = (u, v) => u > H.u0 && u < H.u1 && (v < H.vN + 5 || v > H.vS - 5);
  for (const [ua, va, ub, vb] of [...walls, ...ceil]) assert.ok(!vest((ua + ub) / 2, (va + vb) / 2), `${ua}, ${va} stands in a vestibule`);
  // every edge of the ceiling's outline is a wall or a door: no way to look out into the hollow building
  const cells = new Set(), G = 0.5, key = (i, j) => `${i},${j}`;
  for (const [ua, va, ub] of ceil) for (let i = Math.round(ua / G); i < Math.round(ub / G); i++) cells.add(key(i, Math.round(va / G)));
  const edges = new Set();
  for (const [ua, va, ub, vb] of [...walls, ...doors]) {
    const flat = va === vb, a = Math.round((flat ? ua : va) / G), b = Math.round((flat ? ub : vb) / G), c = Math.round((flat ? va : ua) / G);
    for (let i = a; i < b; i++) edges.add(`${flat ? 'h' : 'v'}${flat ? key(i, c) : key(c, i)}`);
  }
  for (const k of cells) {
    const [i, j] = k.split(',').map(Number);
    for (const [n, e] of [[key(i, j - 1), `h${key(i, j)}`], [key(i, j + 1), `h${key(i, j + 1)}`], [key(i - 1, j), `v${key(i, j)}`], [key(i + 1, j), `v${key(i + 1, j)}`]]) {
      assert.ok(cells.has(n) || edges.has(e), `open edge at ${i * G}, ${j * G}`);
    }
  }
});

// (w28) the platform hall after the laser of 2025 and the aerial photo of 2023: it bends with the tracks at its west end, has two strips of glass, half a metre over
// the roof, and between them a raised ridge. [u, [[v, height], ...]] in the frame of the station
const HALL = [[1, [[36.5, 455.56], [46, 459.12], [56, 462.83], [60, 461.76], [70, 458.07], [77, 455.48]]], [9, [[37, 455.54], [47, 459.21], [57, 462.81], [61, 461.67], [72, 457.6], [78, 455.4]]],
  [17, [[38, 455.69], [48, 459.29], [53, 461.59], [58, 464.17], [63.5, 461.48], [72, 457.89], [79, 455.33]]], [30, [[38.5, 455.67], [48, 459.05], [54.5, 461.85], [59, 464.12], [64.5, 461.46], [74, 457.57], [80, 455.36]]],
  [50, [[39, 455.73], [50, 459.54], [55, 461.82], [60.5, 463.97], [65, 461.61], [74, 457.9], [81, 455.5]]], [75, [[38.5, 455.54], [50, 459.57], [55, 461.71], [58.5, 463.68], [61.5, 463.66], [65, 461.67], [72, 458.67], [81.5, 455.36]]],
  [110, [[38.5, 455.54], [48, 458.73], [55, 461.7], [59.9, 464.11], [65, 461.59], [76, 457.29], [81.5, 455.32]]], [150, [[38.5, 455.61], [48, 458.81], [55, 461.72], [59.9, 464.11], [65, 461.55], [76, 457.23], [81.5, 455.29]]],
  [178, [[38.5, 455.66], [50, 459.55], [55, 461.83], [59.7, 464.14], [65, 461.56], [76, 457.3], [81, 455.64]]], [190, [[38.5, 455.6], [50, 459.54], [59, 462.7], [62, 462.1], [70, 459.3], [81, 455.51]]]];
/** What lies on top at (u, v): { y, mat, col } */
function topOf(B, u, v) {
  let top = null;
  for (const [mat, p] of Object.entries(B.parts)) for (let i = 0; i < p.ni; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => 3 * p.idx[i + k]), P = p.pos, x1 = P[a] - u, z1 = P[a + 2] - v, x2 = P[b] - u, z2 = P[b + 2] - v, x3 = P[c] - u, z3 = P[c + 2] - v;
    const e = x2 * z3 - x3 * z2, f = x3 * z1 - x1 * z3, g = x1 * z2 - x2 * z1, s = e + f + g;
    if (Math.abs(s) < 1e-9 || !((e >= 0 && f >= 0 && g >= 0) || (e <= 0 && f <= 0 && g <= 0))) continue;
    const y = (e * P[a + 1] + f * P[b + 1] + g * P[c + 1]) / s;
    if (!top || y > top.y) top = { y, mat, col: [...p.col.slice(a, a + 3)] };
  }
  return top;
}
test('platform hall: its roof lies on the laser of 2025, with the bend in the west, two strips of glass and the raised ridge (w28)', () => {
  for (const lod of ['near', 'far']) {
    const B = new Builder(), off = [];
    buildCanopies(B, D, lod); buildQuays(B, D, lod);
    for (const [u, row] of HALL) for (const [v, y] of row) {
      const t = topOf(B, u, v), glass = u > 15 && u < 180 && ((v > 53.6 && v < 56) || (v > 63.6 && v < 66));
      if (!t || Math.abs(t.y - y) > 0.15) off.push(`${lod} ${u}, ${v}: ${t?.y.toFixed(2)}, laser ${y}`);
      else if (u > 20 && glass !== (topOf(B, u + 0.45, v - 0.2).mat === 'glazing')) off.push(`${lod} ${u}, ${v}: ${t.mat}`);   // (between two bars)
    }
    for (const [u, v] of [[1, 34.6], [2, 79], [10, 80], [20, 80.8], [60, 36.6], [100, 36.6], [150, 36.6], [40, 82.3], [197, 60]]) if (topOf(B, u, v)?.y > 453) off.push(`${lod}: a roof at ${u}, ${v}, there is none`);
    assert.deepEqual(off, []);
  }
});
test('platform hall: grey sheet as on the aerial photo, the north side darker, a white line along the ridge (w28)', () => {
  const B = new Builder(), lin = (h) => [1, 3, 5].map((k) => { const q = parseInt(h.slice(k, k + 2), 16) / 255; return q <= 0.04045 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4; });
  buildCanopies(B, D, 'near'); buildQuays(B, D, 'near');
  const light = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], SHEET = 0.62;        // the picture on the sheet takes 38 % of the light (textures.js metalTile)
  for (const [name, vs, want] of [['north', [40, 44, 48], '#5c5b5c'], ['south', [70, 74, 79], '#787877']]) {
    const c = vs.flatMap((v) => [41, 63.5, 87, 110.5, 133, 157].map((u) => light(topOf(B, u, v).col) * SHEET)), k = c.reduce((a, b) => a + b, 0) / c.length / light(lin(want));
    assert.ok(k > 0.85 && k < 1.18, `${name}: light x ${k.toFixed(2)}`);
  }
  for (const u of [30, 90, 150]) { const v = u < 40 ? 59.09 : 59.87, t = [-0.1, 0, 0.1].map((d) => topOf(B, u, v + d)).sort((a, b) => b.y - a.y)[0]; assert.ok(light(t.col) > 0.45, `ridge at ${u}: ${light(t.col).toFixed(2)}`); }
});
