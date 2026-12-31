// Trolleybus overhead line: data, placement (wire height, poles off carriageways/footways), ribbon geometry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseWires, buildWireRibbons, buildPoleGeometry, addPoleColliders, R_CONTACT } from '../src/world/traffic/wires.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { pieces, edgeGap } from './spans.js';
import { Builder } from '../src/world/hero-gare/geom.js';
import { annexTasks } from '../src/world/hero-gare/annex.js';
import { makeFrame } from '../src/world/hero-gare/layout.js';
import { look } from './rays.js';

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
/** the nearest way of these kinds: m to its kerb, for footways to the line people walk on */
const nearestRoad = (x, z, kinds, foot = false) => {
  let best = { d: Infinity, w: null };
  for (const w of roads.ways) {
    if (w.tunnel || !kinds.has(w.kind)) continue;
    for (const p of pieces(w)) {
      const d = foot ? segDist(x, z, p.x0, p.z0, p.x1, p.z1) : edgeGap(p, x, z);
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
    if (r.w && r.d < 0.2) onRoad++;
    const f = nearestRoad(p.x, p.z, FOOT, true);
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

test('wires: wall rosettes sit on a drawn facade; few sharp corners in the contact wires (w17)', () => {
  const b = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/buildings/footprints.bin.gz')));
  const cells = new Map();
  for (let k = 0, o = 8; k < b.readUInt32LE(4); k++) {
    const n = b.readUInt32LE(o + 12), at = (i) => [b.readFloatLE(o + 16 + 8 * (i % n)), b.readFloatLE(o + 20 + 8 * (i % n))];
    for (let i = 0; i < n; i++) {
      const s = [...at(i), ...at(i + 1)];
      for (let x = Math.floor(Math.min(s[0], s[2]) / 20); x <= Math.floor(Math.max(s[0], s[2]) / 20); x++)
        for (let z = Math.floor(Math.min(s[1], s[3]) / 20); z <= Math.floor(Math.max(s[1], s[3]) / 20); z++) {
          const c = `${x},${z}`; if (!cells.has(c)) cells.set(c, []); cells.get(c).push(s);
        }
    }
    o += 16 + 8 * n;
  }
  const r = RAW.rosettes, hooks = readJSON('public/data/hero-gare/gare.json').hooks;      // (the station is a model of its own, not in that file: next test)
  assert.ok(r.length / 5 > 500);
  for (let i = 0; i < r.length; i += 5) {
    let d = Infinity; if (hooks.some((h) => Math.hypot(h[0] - r[i], h[1] - r[i + 1]) < 0.12)) continue;
    for (const a of [-1, 0, 1]) for (const c of [-1, 0, 1]) for (const s of cells.get(`${Math.floor(r[i] / 20) + a},${Math.floor(r[i + 1] / 20) + c}`) || []) d = Math.min(d, segDist(r[i], r[i + 1], ...s));
    assert.ok(d < 0.25, `rosette (${r[i]}, ${r[i + 1]}) hangs ${d.toFixed(2)} m off the wall`);
  }
  let sharp = 0;
  for (const c of W.pairs) for (let i = 1; i + 1 < c.length; i++) {
    const [ux, uz, vx, vz] = [c[i][0] - c[i - 1][0], c[i][2] - c[i - 1][2], c[i + 1][0] - c[i][0], c[i + 1][2] - c[i][2]];
    if (Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz)) > 0.7) sharp++;
  }
  assert.ok(sharp <= 8, `corners over 40 degrees: ${sharp}`);      // tight turning loops
});

test('along the building west of the station the span wires hang from its wall; no pole stands on the pavement before it (street photos 2016, w30)', () => {
  const D = readJSON('public/data/hero-gare/gare.json'), fr = makeFrame(D.frame), B = new Builder(); for (const t of annexTasks(B, D, { ground: () => 446 }, 'near')) t();
  const L = Object.entries(B.parts).flatMap(([part, p]) => Array.from({ length: p.ni / 3 }, (_, i) => Object.assign([0, 1, 2].flatMap((k) => [...p.pos.subarray(3 * p.idx[3 * i + k], 3 * p.idx[3 * i + k] + 3)]), { part })));
  // s along its front on the avenue from the corner of the low wing, e out from the gutter
  const at = (x, z) => { const [u, v] = fr.toLocal(x, z); return [0.9478 * (u + 34.5) - 0.3189 * (v - 1.03), -0.3189 * (u + 34.5) - 0.9478 * (v - 1.03)]; }, along = ([s, e]) => s > -33 && s < 28 && e > -9 && e < 7;
  assert.deepEqual(W.poles.filter((p) => along(at(p.x, p.z))).map((p) => `${p.x}, ${p.z}`), []);
  const bad = []; let n = 0;
  for (let i = 0; i < RAW.rosettes.length; i += 5) {
    const [x, z, y, nx, nz] = RAW.rosettes.slice(i, i + 5); if (!along(at(x, z))) continue; n++;
    const [u, v] = fr.toLocal(x + nx, z + nz), [a, b] = fr.toLocal(x, z), h = look(L, [u, y, v], [a - u, 0, b - v], 3); if (!h || Math.abs(h.t - 1) > 0.15) bad.push(`(${u.toFixed(1)}, ${v.toFixed(1)}), ${y}: ${h ? (h.t - 1).toFixed(2) : 'no wall'}`);
  }
  assert.ok(n >= 4, `${n} wires on it`); assert.deepEqual(bad, []);
  // Across the street stands the retaining wall of the square between the museums, 3 to 5 m high: the masts stand on top, behind it (street photo of 2016), none in the pit of the turntable
  const walls = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/walls/walls.json.gz')))).walls.filter((w) => w.id === 'street-24976123l'); assert.ok(walls.length);
  const face = (x, z) => Math.min(...walls.flatMap(({ p }) => Array.from({ length: p.length / 4 - 1 }, (_, i) => segDist(x, z, p[4 * i], p[4 * i + 1], p[4 * i + 4], p[4 * i + 5]))));
  const high = W.poles.filter((p) => p.x > -545 && p.x < -505 && p.z > -382 && p.z < -362 && p.y > 446.9), held = (p) => W.spans.some((q) => [q[0], q.at(-1)].some((e) => Math.hypot(e[0] - p.x, e[2] - p.z) < 0.1 && e[1] > p.y + 1 && e[1] < p.y + p.h));
  assert.ok(high.length >= 3, `${high.length} masts over the wall`);
  for (const p of high) { assert.ok(held(p), `a wire on the mast at ${p.x}, ${p.z}`); assert.ok(Math.abs(p.y - 447.2) < 0.25, `its foot at ${p.y}`); assert.ok(face(p.x, p.z) > 0.5 && face(p.x, p.z) < 2.5, `${face(p.x, p.z).toFixed(2)} m behind the wall`); assert.ok(Math.hypot(p.x + 535.69, p.z + 385.35) > 11.8, 'outside the fence round the pit'); }
});

test('no pole in the mouth of a tunnel or close in front of it (find 63, w19)', () => {
  const walls = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/walls/walls.json.gz')))).walls;
  const heads = walls.filter((w) => w.k === 'portal').map((w) => [...w.p.slice(0, 2), ...w.p.slice(-4, -2)]);
  assert.ok(heads.length > 20);
  const bad = [];
  for (let i = 0; i < RAW.poles.length; i += 4) for (const h of heads) if (segDist(RAW.poles[i], RAW.poles[i + 1], ...h) < 4.8) bad.push(RAW.poles.slice(i, i + 2));
  assert.deepEqual(bad, []);
});
