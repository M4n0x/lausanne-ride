// hero-palud layer (Hôtel de Ville on the Palud, Palais de Rumine on the Riponne). Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders, PALUD_FILE } from '../src/world/hero-palud/colliders.js';
import { buildAll } from '../src/world/hero-palud/index.js';
import { makeFrame } from '../src/world/hero-palud/geom.js';
import { PLAN, porticoCeiling, stairLine, STAIR } from '../src/world/hero-palud/rumine.js';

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
  assert.deepEqual(data.hdv.hide, []); // overlay on swissBUILDINGS3D block 814 (shared with the whole Palud block)
  assert.ok(data.hdv.ridge > data.hdv.eave && data.hdv.tower.top > data.hdv.eave);
});

test('models: triangle budgets, all materials, finite geometry', () => {
  const t0 = performance.now();
  const r = buildAll(data, hf);
  assert.ok(performance.now() - t0 < 2000);
  for (const k of ['hdv', 'rumine', 'stmaire', 'stlaurent']) {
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

test('portico ceiling and perron', () => {
  const F = makeFrame(data.rumine.frame.o, data.rumine.frame.t, data.rumine.frame.n);
  const ceil = porticoCeiling(F, data.rumine);
  const T = data.rumine.terrace;
  const inside = F((PLAN.porticoN[0] + PLAN.porticoN[1]) / 2, 0, 3);
  assert.ok(Math.abs(ceil(inside[0], inside[2]) - (T + 4.7)) < 0.01);
  const out = F(50, 0, 30);
  assert.equal(ceil(out[0], out[2]), null);
  const ground = (u, c) => { const p = F(u, 0, c); return hf.getHeight(p[0], p[2]); };
  const line = stairLine(T, ground);
  assert.ok(line.length >= 10 && line.length <= 40, `${line.length} treads`);
  const [cf, yf] = line[line.length - 1];
  assert.ok(Math.abs(yf - ground((PLAN.steps[0] + PLAN.steps[1]) / 2, cf)) < 0.6, 'flight lands on the square');
  assert.equal(STAIR.rise, 0.16);
});

test('colliders: columns, parapets, perron; footways stay open', async () => {
  const world = new CollisionWorld(hf);
  const c = await registerColliders(world, { assets });
  assert.ok(c.columns >= 25 && c.sphinx === 2 && c.parapets === 2 && c.stairs >= 10, JSON.stringify(c));
  const F = makeFrame(data.rumine.frame.o, data.rumine.frame.t, data.rumine.frame.n);
  const T = data.rumine.terrace;
  // the portico walkway (c 0.5..5) and the terrace between the portico and the parapet are free
  for (const run of [PLAN.porticoN, PLAN.porticoS]) {
    for (let u = run[0] + 1; u < run[1] - 1; u += 1.3) {
      for (const cc of [2.5, 6.4]) {
        const p = F(u, 0, cc);
        assert.equal(world.collide(p[0], p[2], 0.3, T).hit, false, `blocked at u ${u.toFixed(1)} c ${cc}`);
      }
    }
  }
  // riding up the perron: the deck carries the bike from the square to the terrace
  const um = (PLAN.steps[0] + PLAN.steps[1]) / 2;
  const top = F(um, 0, PLAN.pav.c1 + 0.5);
  const g = world.groundAt(top[0], top[2], T);
  assert.ok(g.onDeck && Math.abs(g.y - T) < 0.3, JSON.stringify(g));
  assert.equal(world.collide(top[0], top[2], 0.3, g.y).hit, false);
  // someone standing on the DTM bank under the flight (it stands up to 1.9 m above it) reaches the treads in a few
  // step-ups (walkers query with feet + 0.3), instead of staying inside the stair
  const line = stairLine(T, (u, c) => { const p = F(u, 0, c); return hf.getHeight(p[0], p[2]); });
  for (let u = PLAN.steps[0]; u <= PLAN.steps[1]; u += 2.7) {
    for (let i = 0; i < line.length - 1; i += 2) {
      const p = F(u, 0, line[i][0] + 0.19);
      let y = hf.getHeight(p[0], p[2]);
      for (let f = 0; f < 6; f++) y = world.groundAt(p[0], p[2], y + 0.3).y;
      assert.ok(line[i][1] - y < 0.2, `perron u ${u.toFixed(1)} tread ${i}: ${y.toFixed(2)} vs ${line[i][1].toFixed(2)}`);
    }
  }
  // Église Saint-Laurent: the stair across the west front is a ramp deck
  const S = data.stlaurent, G = makeFrame(S.frame.o, S.frame.t, S.frame.n), q = G(S.frame.len / 2, 0, 1.5);
  const gs = world.groundAt(q[0], q[2], S.steps[0] + 0.5);
  assert.ok(gs.onDeck && gs.y > S.steps[1], JSON.stringify(gs));
});

test('stroke font: every letter of the carved inscriptions has strokes (the Vaud shields read "LIBERTE ET PATRIE")', async () => {
  const { GLYPHS } = await import('../src/world/hero-palud/geom.js');
  const src = ['rumine.js', 'hdv.js', 'landmarks.js'].map((f) => fs.readFileSync(new URL(`../src/world/hero-palud/${f}`, import.meta.url), 'utf8')).join('\n');
  const texts = [...src.matchAll(/inscription\([^,]+,[^,]+,\s*'([^']+)'/g)].map((m) => m[1]);
  assert.ok(texts.includes('ET PATRIE'), 'shield motto');
  for (const t of texts) for (const ch of t) assert.ok(ch === ' ' || GLYPHS[ch]?.length > 0, `glyph ${ch} in "${t}"`);
});
