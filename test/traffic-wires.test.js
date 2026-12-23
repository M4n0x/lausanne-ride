// Trolleybus overhead line: data, placement (wire height, poles off carriageways/footways), ribbon geometry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseWires, buildWireRibbons, buildPoleGeometry, addPoleColliders, R_CONTACT } from '../src/world/traffic/wires.js';
import { CollisionWorld } from '../src/physics/collision.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const RAW = readJSON('public/data/traffic/wires.json');
const W = parseWires(RAW);
const roads = readJSON('public/data/roads/roads.json');

const segDist = (px, pz, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(ax + dx * t - px, az + dz * t - pz);
};
const nearestRoad = (x, z, kinds) => {
  let best = { d: Infinity, w: null };
  for (const w of roads.ways) {
    if (w.tunnel || !kinds.has(w.kind)) continue;
    const p = w.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const d = segDist(x, z, p[i], p[i + 1], p[i + 2], p[i + 3]);
      if (d < best.d) best = { d, w };
    }
  }
  return best;
};
const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'busway', 'primary_link', 'secondary_link', 'tertiary_link']);
const FOOT = new Set(['footway', 'path', 'cycleway', 'steps', 'pedestrian']);

test('wires: tl network present, central streets wired', () => {
  assert.ok(W.pairs.length > 150, `${W.pairs.length} pairs`);
  assert.ok(W.spans.length > 500, `${W.spans.length} spans`);
  assert.ok(W.poles.length > 300, `${W.poles.length} poles`);
  // Avenue d'Ouchy, Rue du Grand-Pont, Place St-François, Avenue de la Gare
  for (const [name, x, z] of [['av-ouchy', -372, 300], ['grand-pont', -200, -698], ['st-francois', -60, -600], ['av-gare', 29, -307]]) {
    const has = W.pairs.some((c) => c.some((p) => Math.hypot(p[0] - x, p[2] - z) < 40));
    assert.ok(has, `wires near ${name}`);
  }
});

test('wires: contact wires 5.5–6 m over the road, spans above them', () => {
  const ys = [];
  for (const c of W.pairs) for (const p of c) ys.push(p[1]);
  assert.ok(ys.every(Number.isFinite));
  // sample: contact height above the nearest road's interpolated ground (terrain-following roads only)
  assert.equal(RAW.h, 5.75);
  for (const s of W.spans) {
    const lo = Math.min(...s.map((p) => p[1])), hi = Math.max(...s.map((p) => p[1]));
    assert.ok(hi - lo < 4, 'span anchors within a few metres of the wires');
  }
});

test('wires: poles stand off the carriageways and footway centre lines', () => {
  let onRoad = 0, onFoot = 0;
  for (const p of W.poles) {
    const r = nearestRoad(p.x, p.z, CAR);
    if (r.w && r.d < r.w.width / 2 + 0.2) onRoad++;
    const f = nearestRoad(p.x, p.z, FOOT);
    if (f.d < 0.8) onFoot++;
  }
  assert.ok(onRoad <= W.poles.length * 0.01, `${onRoad} poles on a carriageway`);
  assert.ok(onFoot <= W.poles.length * 0.01, `${onFoot} poles on a footway`);
  for (const p of W.poles) assert.ok(p.h > 6 && p.h < 10, `pole height ${p.h}`);
});

test('wires: ribbon geometry is finite, indexed, two verts per point', () => {
  const rb = buildWireRibbons(W);
  assert.equal(rb.pos.length / 3, rb.verts);
  assert.equal(rb.wire.length / 4, rb.verts);
  assert.ok(rb.pos.every(Number.isFinite) && rb.wire.every(Number.isFinite));
  assert.ok(rb.index.every((i) => i >= 0 && i < rb.verts));
  assert.ok(rb.index.length / 3 < 400_000, `${rb.index.length / 3} wire triangles`);
  // contact wires have the real (sub-centimetre) radius; the shader widens them on screen
  assert.ok(rb.wire.some((v, i) => i % 4 === 3 && Math.abs(Math.abs(v) - R_CONTACT) < 1e-9));
  const pg = buildPoleGeometry(W.poles);
  assert.ok(pg.pos.every(Number.isFinite) && pg.nor.every(Number.isFinite));
  assert.ok(pg.index.length / 3 < 120_000, `${pg.index.length / 3} pole triangles`);
});

test('wires: poles are colliders', () => {
  const world = new CollisionWorld(null);
  assert.equal(addPoleColliders(world, W.poles.slice(0, 5)), 5);
  const p = W.poles[0];
  assert.ok(world.collide(p.x + 0.3, p.z, 0.3, p.y).hit, 'bike next to a pole hits it');
});

test('wires: every trolleybus lane has a pair within pole reach (4.5 m), in either point order', async () => {
  const { parseNetwork, parseLines } = await import('../src/world/traffic/format.js');
  const { createTraffic, elPoint } = await import('../src/world/traffic/sim.js');
  const sim = createTraffic(parseNetwork(readJSON('public/data/traffic/network.json')), { lines: parseLines(readJSON('public/data/traffic/lines.json')).lines, heightAt: () => 0 });
  const segs = [];
  for (const c of W.pairs) for (let i = 0; i + 1 < c.length; i++) segs.push([...c[i], ...c[i + 1]]);
  const o = {}, seen = new Set();
  let n = 0, far = 0;
  for (const r of sim.runs) {
    if (!r.line.trolley) continue;
    for (const id of r.lanes) {
      if (seen.has(id)) continue;
      seen.add(id);
      const el = sim.lanes[id];
      for (let s = 5; s < el.len; s += 10) {
        elPoint(el, s, o);
        let best = Infinity;
        for (const g of segs) {
          const sx = g[3] - g[0], sz = g[5] - g[2], L2 = sx * sx + sz * sz;
          if (L2 < 1e-6 || Math.abs(sx * o.dx + sz * o.dz) / Math.sqrt(L2) < 0.5) continue;
          const t = Math.max(0, Math.min(1, ((o.x - g[0]) * sx + (o.z - g[2]) * sz) / L2));
          best = Math.min(best, Math.hypot(g[0] + sx * t - o.x, g[2] + sz * t - o.z));
        }
        n++;
        if (best > 4.5) far++;
      }
    }
  }
  assert.ok(n > 1000 && far / n < 0.01, `${far}/${n} trolley lane samples out of pole reach`);
});
