// Buildings facade attributes (render side): ext stream, snapped window bays, shops, shed roofs, shader hooks.
// Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import assets from '../src/core/assets.js';
import { createBuildingMaterial, decodeFacadeFlags, facadeDims } from '../src/world/buildings/facade.js';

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
    const ext = new Uint16Array(c.verts * 2);
    MeshoptDecoder.decodeVertexBuffer(new Uint8Array(ext.buffer), c.verts, 4, src(c.ext));
    return { c, pos, col, ext };
  });
}
const chunks = await decodeAll();

test('facade: windowed walls carry bay width + v, and windows snap to whole bays (no cut windows at corners)', () => {
  let win = 0, whole = 0, badBay = 0, badV = 0;
  for (const { c, pos, col, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      const kind = col[4 * i + 3] >> 6;
      const f = decodeFacadeFlags(ext[2 * i + 1]);
      if (kind !== 1 || !f.facade || f.bay === 0) continue;
      win++;
      const seed = col[4 * i + 3] & 63;
      const { module } = facadeDims(seed, f.tall);
      if (f.bay < module - 0.011 || f.bay >= 2 * module + 0.011) badBay++;
      const v = ext[2 * i] / 100 - 100;
      if (!(v > -80 && v < 260)) badV++;
      const u = pos[4 * i + 3] / 100; // bay units
      const fr = u - Math.round(u);
      if (Math.abs(fr) <= 0.011) whole++;
    }
  }
  assert.ok(win > 50000, `windowed wall vertices: ${win}`);
  assert.equal(badBay, 0, `bay widths outside [module, 2·module): ${badBay}`);
  assert.ok(badV / win < 0.001, `implausible v: ${badV}/${win}`);
  // facade corners/ends must land on whole bays (u = 0 … N); vertices in between (roof lines, T-junctions,
  // passage cuts) need not. Unsnapped metres would put only ~2 % of the vertices within ±1 cm of a whole bay.
  assert.ok(whole / win > 0.5, `vertices on whole bays: ${(100 * whole / win).toFixed(1)} %`);
});

test('facade: shopfronts exist (Flon / Palud / centre) and the Gare platform canopies get the shed flag', () => {
  let shop = 0, shed = 0, shedNearGare = 0;
  for (const { c, pos, ext } of chunks) {
    for (let i = 0; i < c.verts; i++) {
      const f = decodeFacadeFlags(ext[2 * i + 1]);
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
  for (const s of ['attribute vec2 aExt', 'vBV = aExt.x', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0)']) assert.ok(shader.vertexShader.includes(s), s);
  for (const s of ['float bFacade', 'diffuseColor.rgb *= bAlbedo', 'roughnessFactor = bRough', 'totalEmissiveRadiance += bAlbedo']) {
    assert.ok(shader.fragmentShader.includes(s), s);
  }
  assert.ok(mat.side === THREE.DoubleSide && mat.shadowSide === THREE.BackSide);
  assert.ok(mat.customProgramCacheKey().startsWith('buildings-facade'));
});

test('facade: per-building dimensions match the pipeline formula', () => {
  const src = fs.readFileSync(path.join(ROOT, 'pipeline/buildings/build.py'), 'utf8');
  assert.ok(src.includes('pitch = 2.95 + 0.05 * (s6 % 7)'));
  assert.ok(src.includes('plinth = 3.4 + 0.1 * ((s6 >> 3) % 6)'));
  assert.ok(src.includes('module = 2.6 + 0.08 * ((s6 >> 1) % 6)'));
  const d = facadeDims(63);
  assert.ok(Math.abs(d.pitch - (2.95 + 0.05 * 0)) < 1e-9 && Math.abs(d.plinth - (3.4 + 0.1 * 1)) < 1e-9);
});
