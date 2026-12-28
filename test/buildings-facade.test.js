// Buildings facade attributes (render side): ext stream, snapped window bays, shops, shed roofs, shader hooks.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import assets from '../src/core/assets.js';
import { createBuildingMaterial, decodeFacadeExtZ, decodeFacadeFlags, facadeDims, ERAS } from '../src/world/buildings/facade.js';

import { parseDetails } from '../src/world/buildings/details.js';
import { outward } from '../pipeline/buildings/outward.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/buildings/meta.json'), 'utf8'));

async function decodeAll() {
  const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
  await MeshoptDecoder.ready;
  const buf = await assets.loadBinary(meta.mesh.file);
  const dv = new DataView(buf);
  const len = dv.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, len)));
  const blob = new Uint8Array(buf, 8 + len);
  const src = (r) => blob.subarray(r[0], r[0] + r[1]);
  return header.chunks.map((c) => {
    const pos = new Uint16Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(pos.buffer), c.verts, 8, src(c.pos));
    const col = new Uint8Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(col, c.verts, 4, src(c.col));
    assert.ok(c.ext, `chunk ${c.cx},${c.cz} has an ext stream`);
    const ext = new Uint16Array(c.verts * 4);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(ext.buffer), c.verts, 8, src(c.ext));
    const idx = new Uint32Array(c.tris * 3);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(idx.buffer), c.tris * 3, 4, src(c.idx));
    return { c, pos, col, ext, idx };
  });
}
const chunks = await decodeAll();

test('facade: windowed walls carry bay width + v, and windows snap to whole bays (no cut windows at corners)', () => {
  let win = 0, whole = 0, badBay = 0, badV = 0, facet = 0, civic = 0;
  for (const { c, pos, col, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      const kind = col[4 * i + 3] >> 6;
      const f = decodeFacadeFlags(ext[4 * i + 1]);
      if (kind !== 1 || !f.facade || f.bay === 0) continue;
      win++;
      const seed = col[4 * i + 3] & 63;
      const { era } = decodeFacadeExtZ(ext[4 * i + 2]);
      const { module } = facadeDims(seed, f.tall, era, false, f.look);
      // facets of a rounded facade carry one bay each, from 1.9 m; old civic houses have bays 1.45 x as wide
      if (f.bay < module - 0.011) { if (f.bay >= 1.89) facet++; else badBay++; }
      else if (f.bay >= 2 * module + 0.011) { if (f.bay < 2 * 1.45 * module + 0.011) civic++; else badBay++; }
      const v = ext[4 * i] / 100 - 100;
      if (!(v > -80 && v < 260)) badV++;
      const u = pos[4 * i + 3] / 100; // bay units
      const fr = u - Math.round(u);
      if (Math.abs(fr) <= 0.011) whole++;
    }
  }
  assert.ok(win > 50000, `windowed wall vertices: ${win}`);
  assert.equal(badBay, 0, `bay widths outside [module, 2·module): ${badBay}`);
  assert.ok(facet / win < 0.03 && civic / win < 0.01, `narrow facets ${facet}, wide civic bays ${civic} of ${win}`);
  assert.ok(badV / win < 0.001, `implausible v: ${badV}/${win}`);
  // facade corners/ends must land on whole bays (u = 0 … N); vertices in between (roof lines, T-junctions,
  // passage cuts) need not. Unsnapped metres would put only ~2 % of the vertices within ±1 cm of a whole bay.
  assert.ok(whole / win > 0.5, `vertices on whole bays: ${(100 * whole / win).toFixed(1)} %`);
});

test('facade: shopfronts exist (Flon / Palud / centre) and the Gare platform canopies get the shed flag', () => {
  let shop = 0, shed = 0, shedNearGare = 0;
  for (const { c, pos, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      const f = decodeFacadeFlags(ext[4 * i + 1]);
      if (f.shop) shop++;
      if (f.shed) {
        shed++;
        const x = c.origin[0] + pos[4 * i] * c.scale, z = c.origin[2] + pos[4 * i + 2] * c.scale;
        if (x > -600 && x < -150 && z > -400 && z < -200) shedNearGare++;
      }
    }
  }
  assert.ok(shop > 2000, `shopfront vertices ${shop}`);
  assert.ok(shedNearGare > 100, `shed vertices at the Gare ${shedNearGare} (of ${shed})`);
});

test('facade: shader hooks all apply to MeshStandardMaterial (one material, one program)', () => {
  const mat = createBuildingMaterial(THREE);
  const shader = { vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader, uniforms: {} };
  // ShaderLib holds the raw chunks (#include lines), exactly what onBeforeCompile receives
  mat.onBeforeCompile(shader);
  for (const s of ['attribute vec4 aExt', 'vBV = aExt.x', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0)']) assert.ok(shader.vertexShader.includes(s), s);
  for (const s of ['float bFacade', 'diffuseColor.rgb *= bAlbedo', 'roughnessFactor = bRough', 'reflectedLight.indirectDiffuse *= bAO', 'normal = normalize((viewMatrix']) {
    assert.ok(shader.fragmentShader.includes(s), s);
  }
  assert.equal(mat.side, THREE.DoubleSide);
  assert.equal(mat.shadowSide, null, 'core/warm.js sets which sides cast, for all architecture (w16)');
  assert.ok(mat.customProgramCacheKey().startsWith('buildings-facade'));
});

test('facade: construction eras (GWR) are spread over the city, old town in the Cité / Palud', () => {
  const byEra = new Array(8).fill(0);
  let oldInCentre = 0;
  for (const { c, pos, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      const f = decodeFacadeFlags(ext[4 * i + 1]);
      if (!f.facade) continue;
      const { era, height } = decodeFacadeExtZ(ext[4 * i + 2]);
      assert.ok(height < 410, `facade height ${height}`);
      byEra[era]++;
      const x = c.origin[0] + pos[4 * i] * c.scale, z = c.origin[2] + pos[4 * i + 2] * c.scale;
      if (era === 1 && x > -200 && x < 200 && z > -1100 && z < -600) oldInCentre++;
    }
  }
  const total = byEra.reduce((a, b) => a + b, 0);
  for (const e of [1, 2, 3, 4, 5, 6, 7]) assert.ok(byEra[e] > 0.002 * total, `${ERAS[e]}: ${byEra[e]} of ${total}`);
  assert.ok(byEra[0] < 0.15 * total, `unknown era: ${byEra[0]} of ${total}`);
  assert.ok(oldInCentre > 5000, `old-town facade vertices in the centre: ${oldInCentre}`);
});

test('facade: per-building dimensions match the pipeline formula', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pipeline/buildings/build.py'), 'utf8');
  assert.ok(src.includes('pitch = 2.95 + 0.05 * (s6 % 7)'));
  assert.ok(src.includes('plinth = 3.4 + 0.1 * ((s6 >> 3) % 6)'));
  assert.ok(src.includes('module = 2.6 + 0.08 * ((s6 >> 1) % 6)'));
  const d = facadeDims(63);
  assert.ok(Math.abs(d.pitch - (2.95 + 0.05 * 0)) < 1e-9 && Math.abs(d.plinth - (3.4 + 0.1 * 1)) < 1e-9);
  // per era (old town, Belle Époque, post-war, modern)
  for (const [src_, era, s6, want] of [['2.7 + 0.05 * (s6 % 5), 3.0 + 0.1 * ((s6 >> 3) % 5)', 1, 63, [2.85, 3.2]],
    ['3.25 + 0.05 * (s6 % 6), 4.3 + 0.1 * ((s6 >> 3) % 5)', 2, 63, [3.4, 4.5]],
    ['2.75 + 0.03 * (s6 % 5), 3.0 + 0.1 * ((s6 >> 3) % 4)', 4, 63, [2.84, 3.3]],
    ['3.1 + 0.05 * (s6 % 5), 3.6 + 0.1 * ((s6 >> 3) % 5)', 5, 63, [3.25, 3.8]]]) {
    assert.ok(src.includes(src_), src_);
    const e = facadeDims(s6, false, era);
    assert.ok(Math.abs(e.pitch - want[0]) < 1e-9 && Math.abs(e.plinth - want[1]) < 1e-9, `era ${era}: ${e.pitch} ${e.plinth}`);
  }
});

test('facade: ext.z carries era, the bay of a house door and height without overlap', () => {
  assert.deepEqual(decodeFacadeExtZ((3 << 13) | (2 << 11) | 660), { era: 3, doors: 2, height: 33 });
  const seen = [0, 0, 0, 0];           // (w19: no patterns any more, 1 = these triangles are the bay of a door)
  let tallest = 0;
  for (const { c, col, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      if (col[4 * i + 3] >> 6 !== 1 || !decodeFacadeFlags(ext[4 * i + 1]).facade) continue;
      const z = decodeFacadeExtZ(ext[4 * i + 2]);
      seen[z.doors]++;
      tallest = Math.max(tallest, z.height);
    }
  }
  assert.ok(seen[1] > 100 && !seen[2] && !seen[3] && seen[1] < 0.15 * seen[0], `vertices by door code ${seen}`);
  assert.ok(tallest > 60 && tallest < 102.3, `tallest facade ${tallest} m (11 bits of 5 cm)`);
});

test('facade: the wall behind a house door knows its bay, and no other bay is without a window for nothing (w19)', async () => {
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz')), cells = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  for (let i = 0; i < d.n; i++) if (d.kind[i] === 3) { const k = key(d.x[i], d.z[i]); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }
  const good = new Set(), bad = new Map();
  let fronts = 0;
  for (const { c, pos, col, ext, idx } of chunks) for (let t = 0; t < idx.length; t += 3) {
    const v = [idx[t], idx[t + 1], idx[t + 2]], a = v[0], z = decodeFacadeExtZ(ext[4 * a + 2]), f = ext[4 * a + 1], w = ext[4 * a + 3];
    if (col[4 * a + 3] >> 6 !== 1 || !decodeFacadeFlags(f).facade || !(f & 1023) || z.era > 5) continue;
    const bays = f & 16384 ? ((w & 3) < 3 ? [((w >> 3) & 255) - 1] : []) : w & 1 ? [((w >> 1) & 127) - 1] : [((w >> 1) & 127) - 1, (w >> 8) - 1];
    if (bays.some((b) => b >= 0)) fronts++;
    const P = v.map((q) => [0, 1, 2].map((k) => c.origin[k] + pos[4 * q + k] * c.scale)), U = v.map((q) => pos[4 * q + 3] / 100), X = P.map((p) => p[0]), Z = P.map((p) => p[2]);
    const near = new Set();
    for (let x = Math.min(...X) - 1; x < Math.max(...X) + 5; x += 4) for (let q = Math.min(...Z) - 1; q < Math.max(...Z) + 5; q += 4) for (const i of cells.get(key(x, q)) ?? []) near.add(i);
    for (const i of near) {                              // the door's middle, 1.2 m over its sill: in this triangle?
      const n = [Math.sin(d.h[i]), -Math.cos(d.h[i])], s = [-n[1], n[0]], q = P.map((p) => [(p[0] - d.x[i]) * s[0] + (p[2] - d.z[i]) * s[1], p[1] - d.y[i] - 1.2, (p[0] - d.x[i]) * n[0] + (p[2] - d.z[i]) * n[1]]);
      if (q.some((p) => Math.abs(p[2]) > 0.06)) continue;
      const den = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]); if (Math.abs(den) < 1e-6) continue;
      const g = ((-q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (-q[0][1])) / den, h = ((q[1][0] - q[0][0]) * (-q[0][1]) - (-q[0][0]) * (q[1][1] - q[0][1])) / den;
      if (g < 0 || h < 0 || g + h > 1) continue;
      const u = Math.floor(U[0] + (U[1] - U[0]) * g + (U[2] - U[0]) * h);
      if (z.doors || bays.includes(u)) good.add(i); else bad.set(i, `(${d.x[i].toFixed(0)}, ${d.z[i].toFixed(0)}) bay ${u}, marked ${bays}`);
    }
  }
  for (const i of good) bad.delete(i);
  assert.ok(good.size > 3000 && fronts > 3000, `${good.size} doors in their bay, ${fronts} triangles with a mark`);
  assert.ok(bad.size <= 0.01 * good.size, `${bad.size} doors over a window: ${[...bad.values()].slice(0, 6).join('; ')}`);
});

test('facade: ashlar without windows is for churches, chapels and towers only (QA w13 oldtown-10, slopes-11, ouchy-11)', () => {
  // m2 of windowless stone wall per building; whole blocks around a chapel used to be stone (54,000 m2 in the city)
  let area = 0;
  for (const { c, pos, col, idx } of chunks) {
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, d] = [idx[t], idx[t + 1], idx[t + 2]];
      if (col[4 * a + 3] >> 6 !== 3) continue;
      const v = (p, q, k) => (pos[4 * p + k] - pos[4 * q + k]) * c.scale;
      const ux = v(b, a, 0), uy = v(b, a, 1), uz = v(b, a, 2), wx = v(d, a, 0), wy = v(d, a, 1), wz = v(d, a, 2);
      area += Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
    }
  }
  assert.ok(area > 20000 && area < 60000, `windowless stone ${Math.round(area)} m2 (94,000 before wave 15; the cathedral, churches and towers are 50,000)`);
});

test('walls face the street: from behind a front is dark and has no windows (w19)', () => {
  // a house of 10 x 10 m, 9 m high, with a wing of 3 m along its east side, all as one block; every second triangle the wrong way round
  const pos = [], col = [], idx = [];
  const face = (kind, ...P) => { const n = pos.length / 4; for (const p of P) { pos.push(...p, 0); col.push(200, 200, 200, kind << 6); } for (const t of [[0, 1, 2], [0, 2, 3]]) idx.push(...(idx.length % 2 ? t : [t[0], t[2], t[1]]).map((k) => n + k)); };
  const box = (x0, x1, y0, y1) => { const c = [[x0, 0], [x1, 0], [x1, 10], [x0, 10]]; c.forEach(([x, z], i) => { const [u, w] = c[(i + 1) % 4]; face(1, [x, y0, z], [u, y0, w], [u, y1, w], [x, y1, z]); }); face(0, ...c.map(([x, z]) => [x, y1, z])); };
  box(0, 10, 0, 9); box(10, 16, 0, 3);
  const house = { pos, col, ext: new Uint16Array(pos.length), idx };
  assert.ok(outward([house]).turned > 0);
  let high = 0;
  for (let o = 0; o < idx.length; o += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => pos.slice(4 * idx[o + k], 4 * idx[o + k] + 3)), u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = a.map((v, i) => (v + b[i] + c[i]) / 3);
    if (Math.abs(n[1]) > 1e-6 || m[0] > 10.01) continue;
    high++; assert.ok(n[0] * (m[0] - 5) + n[2] * (m[2] - 5) > 0, `the wall at ${m.map((v) => v.toFixed(1))} faces in`);
  }
  assert.equal(high, 8 + 2, 'the four walls of the house and what the wing shares with it');
  // the houses of the city: nothing is left to turn
  const { m2 } = outward(chunks.map(({ c, pos: q, col: k, ext, idx: i }) => ({ pos: Float32Array.from(q, (v, j) => (j % 4 < 3 ? c.origin[j % 4] + v * c.scale : v)), col: k, ext, idx: i.slice() })));
  assert.ok(m2 < 20000, `${m2} m2 of walls face in`);
});
