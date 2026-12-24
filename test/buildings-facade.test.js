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
      const { module } = facadeDims(seed, f.tall, era);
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

test('facade: ext.z carries era, street-door pattern and height without overlap; every pattern is used', () => {
  assert.deepEqual(decodeFacadeExtZ((3 << 13) | (2 << 11) | 660), { era: 3, doors: 2, height: 33 });
  const seen = [0, 0, 0, 0];
  let tallest = 0;
  for (const { c, col, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      if (col[4 * i + 3] >> 6 !== 1 || !decodeFacadeFlags(ext[4 * i + 1]).facade) continue;
      const z = decodeFacadeExtZ(ext[4 * i + 2]);
      seen[z.doors]++;
      tallest = Math.max(tallest, z.height);
    }
  }
  assert.ok(seen.every((n) => n > 100), `door patterns ${seen}`);
  assert.ok(tallest > 60 && tallest < 102.3, `tallest facade ${tallest} m (11 bits of 5 cm)`);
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
