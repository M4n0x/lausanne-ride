// hero-palud layer (Hôtel de Ville on the Palud, Palais de Rumine on the Riponne). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, PALUD_FILE } from '../src/world/hero-palud/colliders.js';
import * as THREE from 'three';
import { buildAll, farPool } from '../src/world/hero-palud/index.js';
import { Builder, makeFrame } from '../src/world/hero-palud/geom.js';
import { buildLouve, GALLERY, LOUVE, louveFrame, PAIRS } from '../src/world/hero-palud/hdv-louve.js';
import { vaultAt } from '../src/world/hero-palud/hdv-passage.js';
import { PLAN, porticoCeiling } from '../src/world/hero-palud/rumine.js';
import { COLONNADE } from '../src/world/hero-palud/perron.js';

const hf = await Heightfield.load();
const data = await assets.loadJSON(PALUD_FILE);
const FILE = new URL('../public/data/hero-palud/palud.json', import.meta.url);

test('palud.json: size, frames, hidden ids', () => {
  assert.ok(fs.statSync(FILE).size <= 300 * 1024);
  for (const k of ['hdv', 'rumine']) {
    const { t, n } = data[k].frame;
    assert.ok(Math.abs(Math.hypot(...t) - 1) < 1e-3 && Math.abs(Math.hypot(...n) - 1) < 1e-3, k);
    assert.ok(Math.abs(t[0] * n[0] + t[1] * n[1]) < 1e-3, `${k} frame orthogonal`);
    // right-handed: t × up = n  →  n = (−t.z, t.x)
    assert.ok(Math.abs(n[0] + t[1]) < 1e-3 && Math.abs(n[1] - t[0]) < 1e-3, `${k} frame handedness`);
    assert.ok(data[k].roof.length > 20, `${k} roof triangles`);
  }
  assert.deepEqual(data.rumine.hide, [621]);
  assert.deepEqual(data.stmaire.hide, [472]); // Château Saint-Maire (keep + west wing), QA oldtown-09
  assert.deepEqual(data.stlaurent.hide, [750]); // Église Saint-Laurent, QA oldtown-10
  assert.deepEqual(data.synagogue.hide, [1495]); // report 53
  assert.deepEqual(data.justice.hide, [918]); // Palais de justice de Montbenon, report 57
  assert.deepEqual(data.tribunal.hide, [989, 1018, 1029]); // Tribunal fédéral, report 50
  assert.deepEqual(data.piscine, { hide: [977], block: 1012 }); // Piscine de Mon-Repos, report 49
  assert.deepEqual(data.hdv.hide, []); // overlay on swissBUILDINGS3D block 814 (shared with the whole Palud block)
  assert.ok(data.hdv.ridge > data.hdv.eave && data.hdv.tower.top > data.hdv.eave);
});

test('models: triangle budgets, all materials, finite geometry', () => {
  const t0 = performance.now();
  const r = buildAll(data, hf);
  assert.ok(performance.now() - t0 < 2000);
  for (const k of ['hdv', 'rumine', 'stmaire', 'stlaurent', 'notredame', 'synagogue', 'justice', 'tribunal', 'piscine']) {
    assert.ok(Object.keys(r[k].far.parts).length <= 2, `${k} far: stone + roof only`);
    const near = r[k].near.triangles, far = r[k].far.triangles;
    assert.ok(near > 3000 && near <= 250_000, `${k} near ${near}`);
    assert.ok(far > 500 && far <= 40_000, `${k} far ${far}`);
    assert.ok(far < near / 2, `${k} far < near/2`);
    const mats = Object.keys(r[k].near.parts).filter((m) => r[k].near.parts[m].pos.length);
    assert.ok(mats.length <= 4, `${k} ≤ 4 draw calls (${mats})`);
    for (const m of mats) {
      const p = r[k].near.parts[m];
      assert.ok(p.pos.every(Number.isFinite), `${k}:${m} positions finite`);
      assert.equal(p.col.length, p.pos.length);
      if (m === 'stone') assert.equal(p.pat.length, p.pos.length / 3);
    }
  }
});

test('Hôtel de Ville part-hide (§5.6): ring, shell, deep build', () => {
  const { part, shell, frame } = data.hdv;
  assert.equal(part.id, 814);
  assert.ok(part.ring.length >= 8 && part.ring.length % 2 === 0 && part.ring.every(Number.isFinite));
  // the façade frame origin lies on the ring's outline (within a few metres)
  let dmin = Infinity;
  for (let i = 0; i < part.ring.length; i += 2) dmin = Math.min(dmin, Math.hypot(part.ring[i] - frame.o[0], part.ring[i + 1] - frame.o[1]));
  assert.ok(dmin < 5, `ring vs frame ${dmin}`);
  // the ring is the band of the main façade only: the LOD2 triangles it drops are (nearly) all replaced by the model
  assert.ok(shell.length % 9 === 0 && shell.length / 9 < 60 && shell.every(Number.isFinite));
  // generic triangles reaching into the gallery get tiny extra rings (passage ceiling slab, side wall)
  for (const p of data.hdv.extraParts) assert.ok(p.id === 814 && p.ring.length === 8);
  // the gallery volume behind the arches is clear of shell geometry
  for (let i = 0; i < shell.length; i += 9) {
    const cs = [shell[i + 2], shell[i + 5], shell[i + 8]], us = [shell[i], shell[i + 3], shell[i + 6]], ys = [shell[i + 1], shell[i + 4], shell[i + 7]];
    const inside = Math.max(...cs) < -0.5 && Math.min(...cs) > -2.8 && Math.min(...us) > 1 && Math.max(...us) < frame.len - 1 && Math.min(...ys) < 494.5;
    assert.ok(!inside, `shell triangle in the gallery at ${us}/${cs}`);
  }
  const overlay = buildAll(data, hf, { deep: false }).hdv, deep = buildAll(data, hf, { deep: true }).hdv;
  assert.ok(deep.near.triangles > overlay.near.triangles, 'deep adds the arcade vaults');
  assert.ok(deep.near.triangles <= 250_000 && deep.far.triangles <= 40_000);
});

test('Hôtel de Ville, front on the Place de la Louve: openings apart from each other and inside the wall, its hole for the passage stands on the drawn arch, nothing across the way', () => {
  const F = louveFrame(), mouth = F.inv([vaultAt(0)[0], 0, vaultAt(0)[1]])[0];
  assert.ok(mouth > 17.4 && mouth < 18.2, `arch at ${mouth.toFixed(2)}`);
  const G = GALLERY.at.map(([u, r]) => [u - r, u + r]), P = PAIRS.at.map((u) => [u - PAIRS.off - PAIRS.half, u + PAIRS.off + PAIRS.half]);
  for (const row of [G, P]) row.forEach(([a, b], i) => { assert.ok(a > 0.3 && b < LOUVE.len - 0.3); if (i) assert.ok(a - row[i - 1][1] > 0.5, 'a pier between them'); });
  for (const lod of ['near', 'far']) {
    const B = new Builder(); buildLouve(B, data.hdv.vault, { lod });
    assert.ok(B.triangles < (lod === 'near' ? 20_000 : 1500), `${lod}: ${B.triangles}`);
    // walls crossed by a line at eye height from the square to the back of this front
    const crossed = (u) => { const y = data.hdv.vault[0] + 1.6; let n = 0; for (const { pos: p } of Object.values(B.parts)) for (let i = 0; i < p.length; i += 9) {
      const v = [0, 3, 6].map((k) => F.inv([p[i + k], p[i + k + 1], p[i + k + 2]])), d = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (u - a[0]), s = [d(v[0], v[1]), d(v[1], v[2]), d(v[2], v[0])];
      if (s.every((q) => q > 1e-9) || s.every((q) => q < -1e-9)) n++; } return n; };
    for (const e of [-1, 0, 1]) assert.equal(crossed(mouth + e), 0, `${lod}: the passage is open`);
    assert.ok(crossed(mouth - 2) > 0 && crossed(8) > 0, 'a wall beside it');
  }
});

test('Passage de l\'Hôtel de Ville: open through the first bay of the arcade gallery, no wall across the exit (w17)', () => {
  const { frame, passages } = data.hdv;
  assert.equal(passages.length, 1);
  const F = makeFrame(frame.o, frame.t, frame.n), B = buildAll(data, hf, { deep: true }).hdv.near;
  // walls crossed on the way from the passage (c −4) out to the square (c +1), 1.2 m over the ground, at u
  const crossed = (u) => {
    const a = F(u, 492.2, -4), b = F(u, 492.2, 1), d = b.map((v, k) => v - a[k]);
    let n = 0;
    for (const P of Object.values(B.parts)) {
      const pos = P.pos.array ?? P.pos, idx = P.idx?.array ?? P.idx;
      const count = P.idx ? P.idx.length ?? P.ni : pos.length / 3;
      for (let i = 0; i + 2 < count; i += 3) {
        const v = [0, 1, 2].map((k) => { const j = 3 * (idx ? idx[i + k] : i + k); return [pos[j], pos[j + 1], pos[j + 2]]; });
        const e1 = v[1].map((q, k) => q - v[0][k]), e2 = v[2].map((q, k) => q - v[0][k]), s = a.map((q, k) => q - v[0][k]);
        const x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
        const h = x(d, e2), det = dot(e1, h);
        if (Math.abs(det) < 1e-9) continue;
        const w1 = dot(s, h) / det, q = x(s, e1), w2 = dot(d, q) / det, t = dot(e2, q) / det;
        if (w1 >= 0 && w2 >= 0 && w1 + w2 <= 1 && t > 0 && t < 1) n++;
      }
    }
    return n;
  };
  assert.equal(crossed(1.76), 0, 'through the first arch');
  assert.ok(crossed(1.76 + frame.len / 7) > 0, 'the next bay keeps its back wall');
});

test('ceiling under the colonnades', () => {
  const F = makeFrame(data.rumine.frame.o, data.rumine.frame.t, data.rumine.frame.n);
  const ceil = porticoCeiling(F, data.rumine);
  for (const [a, b] of COLONNADE.runs) {
    const p = F((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    assert.ok(Math.abs(ceil(p[0], p[2]) - (data.rumine.terrace + 4.7)) < 0.01);
  }
  const out = F(50, 0, 30);
  assert.equal(ceil(out[0], out[2]), null);
});

test('colliders: columns, parapets; terraces of the wings stay open', async () => {
  const world = new CollisionWorld(hf);
  const c = await registerColliders(world, { assets });
  assert.ok(c.columns >= 25 && c.sphinx === 2 && c.parapets >= 2 && c.stairs >= 10, JSON.stringify(c));
  const F = makeFrame(data.rumine.frame.o, data.rumine.frame.t, data.rumine.frame.n);
  const T = data.rumine.terrace;
  // between the wings and the colonnades (12 degrees askew, from c 6.3 to 13.1) the terraces are free
  for (const [a, b] of [PLAN.wingN, PLAN.wingS]) {
    for (let u = a + 1.5; u < b - 1.5; u += 1.3) {
      for (const cc of [1.5, 3.5]) {
        const p = F(u, 0, cc);
        assert.equal(world.collide(p[0], p[2], 0.3, T).hit, false, `blocked at u ${u.toFixed(1)} c ${cc}`);
      }
    }
  }
  // Église Saint-Laurent: the stair across the west front is a ramp deck
  const S = data.stlaurent, G = makeFrame(S.frame.o, S.frame.t, S.frame.n), q = G(S.frame.len / 2, 0, 3.0);
  const gs = world.groundAt(q[0], q[2], S.steps[1] + 0.2);
  assert.ok(gs.onDeck && Math.abs(gs.y - 500.1) < 0.05, JSON.stringify(gs));
});

test('stroke font: every letter of the carved inscriptions has strokes (the palace reads "VNIVERSITE · MVSEES · BIBLIOTHEQVE")', async () => {
  const { GLYPHS } = await import('../src/world/hero-palud/geom.js');
  const src = ['rumine.js', 'rumine-front.js', 'hdv.js', 'landmarks.js', 'notredame.js', 'synagogue.js', 'justice.js', 'tribunal.js', 'piscine.js', 'parlement.js'].map((f) => fs.readFileSync(new URL(`../src/world/hero-palud/${f}`, import.meta.url), 'utf8')).join('\n');
  const texts = [...src.matchAll(/inscription\([^,]+,[^,]+,\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(texts.includes('· VNIVERSITE · MVSEES · BIBLIOTHEQVE ·') && texts.includes('PALAIS DE RUMINE'), 'frieze and banner of the palace');
  for (const t of texts) for (const ch of t) assert.ok(ch === ' ' || GLYPHS[ch]?.length > 0, `glyph ${ch} in "${t}"`);
});

test('far models: two draw calls for all buildings, and only the far ones are listed (w19: 30 calls in every pass)', () => {
  const geo = (n, at) => { const g = new THREE.BufferGeometry(), a = (s, v) => new THREE.BufferAttribute(new Float32Array(n * s).fill(v), s); for (const [k, s] of [['position', 3], ['normal', 3], ['color', 3], ['uv', 2]]) g.setAttribute(k, a(s, at)); g.setAttribute('uv1', g.attributes.uv); return g; };
  const part = (key, at, ns) => { const far = new THREE.Group(); for (const [name, n] of Object.entries(ns)) { const m = new THREE.Mesh(geo(n, at)); m.name = `hero-palud:${key}:far:${name}`; far.add(m); } return { key, far }; };
  const { meshes, show } = farPool(THREE, [part('a', 1, { stone: 6, roof: 3 }), part('b', 2, { stone: 9 }), part('c', 3, { stone: 3, roof: 6 })], {});
  assert.equal(meshes.length, 2);
  // what a camera draws of a mesh: x of the building → vertices
  const seen = (m, cam) => {
    const out = {}; m.onBeforeRender({}, {}, cam, m.geometry, m.material);
    for (let i = 0; i < m._multiDrawCount; i++) for (let v = 0; v < m._multiDrawCounts[i]; v++) { const x = m.geometry.attributes.position.getX(m._multiDrawStarts[i] + v); out[x] = (out[x] ?? 0) + 1; }
    return out;
  };
  const box = (l, r) => { const c = new THREE.OrthographicCamera(l, r, 50, -50, -50, 50); c.updateMatrixWorld(); return c; }, all = box(-50, 50);
  show(() => true); assert.deepEqual(meshes.map((m) => seen(m, all)), [{ 1: 6, 2: 9, 3: 3 }, { 1: 3, 3: 6 }]);
  show((k) => k === 'b'); assert.deepEqual(seen(meshes[0], all), { 2: 9 }); assert.equal(meshes[1].visible, false);
  show((k) => k !== 'a'); assert.deepEqual(meshes.map((m) => seen(m, all)), [{ 2: 9, 3: 3 }, { 3: 6 }]); assert.equal(meshes[1].visible, true);
  // each camera, and each shadow map, gets only the buildings it sees
  show(() => true); assert.deepEqual(meshes.map((m) => seen(m, box(1.5, 2.5))), [{ 2: 9 }, {}]);
});
