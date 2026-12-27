// The Olympic park, second part (w19, report 122): clipped yews and hedge rows, the wide steps with the names, the open canal, the low lamps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { loadWorld } from '../src/robot/load-world.js';
import { DOMES, ROWS, domeRecords, greenRings } from '../src/world/hero-lakeside/olympic-green.js';
import { LINES, risers, inscriptions } from '../src/world/hero-lakeside/olympic-names.js';
import { COURT, canalRing, courtColliders } from '../src/world/hero-lakeside/olympic-court.js';
import { parseTrees } from '../src/world/trees/format.js';
import { inside } from '../src/world/hero-lakeside/kit.js';

const at = (p) => new URL(`../${p}`, import.meta.url), json = (p) => JSON.parse(fs.readFileSync(at(p)));
const W = await loadWorld(), hf = W.heightfield, flight = (id) => hf.pits.flights.find((f) => f.id === id);
const pairs = (r) => Array.from({ length: r.length / 2 }, (_, i) => [r[2 * i], r[2 * i + 1]]);
const site = json('public/data/hero-lakeside/lakeside.json').sites.find((s) => s.key === 'museum'), shapes = courtColliders(site, (x, z) => hf.getHeight(x, z));
/** What of the forecourt and its green stops a rider here (the bare world of the tests has these shapes not in it). */
const stops = (x, z, y = hf.getHeight(x, z)) => shapes.find((s) => y + 0.4 > s.yMin && y + 0.4 < s.yMax && (s.circle ? Math.hypot(x - s.circle[0], z - s.circle[1]) < s.circle[2] + 0.35 : inside(pairs(s.ring), x, z) || pairs(s.ring).some((p, i, R) => far(x, z, p, R[(i + 1) % R.length]) < 0.35)))?.id;
const far = (x, z, [ax, az], [bx, bz]) => { const ux = bx - ax, uz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz || 1))); return Math.hypot(x - ax - ux * t, z - az - uz * t); };

test('the hedge rows are one list: the leaves of the grass layer grow where a rider is stopped', () => {
  const lines = json('pipeline/props/edges.json').lines.filter((e) => e.kind === 'hedge' && e.name.includes('olympic-green.js'));
  assert.deepEqual(lines.map(({ p, w, h }) => ({ p, w, h })), ROWS.map(({ p, w, h }) => ({ p, w, h })));
  const b = gunzipSync(fs.readFileSync(at('public/data/grass/hedges.bin.gz'))), R = [];
  for (let o = 0; o < b.length; o += 10) R.push([0, 2, 4, 6].map((k) => b.readInt16LE(o + k) / 10));
  for (const { p } of ROWS) p.slice(1).forEach((q, k) => assert.ok(R.some((r) => Math.hypot(r[0] - p[k][0], r[1] - p[k][1]) < 0.12 && Math.hypot(r[2] - q[0], r[3] - q[1]) < 0.12), `no leaves on the row at ${q}`));
});

test('domes and rows stop a rider; no stem stands in a dome', () => {
  for (const { p } of ROWS) p.slice(1).forEach(([x, z], k) => assert.ok(stops((x + p[k][0]) / 2, (z + p[k][1]) / 2), `row at ${x}, ${z}`));
  for (const [x, z] of DOMES) assert.ok(stops(x, z), `dome at ${x}, ${z}`);
  assert.equal(domeRecords().length, DOMES.length);
  const b = gunzipSync(fs.readFileSync(at('public/data/trees/trees.bin.gz'))), trees = parseTrees(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), rings = greenRings().filter((g) => g.id.startsWith('yew'));
  for (const t of trees) for (const g of rings) assert.ok(!inside(pairs(g.ring), t.x, t.z), `a tree in ${g.id} at ${t.x}, ${t.z}`);
});

test('the lower flights are 4.2 m wide, as in the laser and the photos, and all steps are of the pale stone', () => {
  for (const id of [1494542506, 44784274]) assert.ok(Math.abs(flight(id).half * 2 - 4.2) < 0.05, `${id}: ${flight(id).half * 2}`);
  for (const id of [1494542506, 44784274, 339247314, 1494542504, 1494542518]) assert.ok(flight(id).tone?.every((v) => v > 1), `${id}: ${flight(id).tone}`);
});

test('the names: in the order of the Games, one line for each, on every second riser and inside it', () => {
  const L = inscriptions(hf.pits.flights), years = [...L].sort((a, b) => a.y0 - b.y0).map((l) => +l.left.slice(0, 4)).filter(Boolean);
  assert.equal(L.length, Object.values(LINES).reduce((n, l) => n + l.names.length, 0));
  assert.deepEqual(years, [...years].sort((a, b) => a - b), 'from the quay upwards');
  assert.equal(years[0], 1936); assert.equal(years.at(-1), 2022);
  for (const l of L) {
    assert.ok(l.y1 - l.y0 > 0.09, `${l.left}: riser of ${(l.y1 - l.y0).toFixed(2)} m`);
    const up = hf.getHeight(l.x + l.tx * 0.2, l.z + l.tz * 0.2), down = hf.getHeight(l.x - l.tx * 0.2, l.z - l.tz * 0.2);
    assert.ok(Math.abs(up - l.y1) < 0.03 && Math.abs(down - l.y0) < 0.03, `${l.left}: ${down.toFixed(2)}..${up.toFixed(2)}, the letters ${l.y0.toFixed(2)}..${l.y1.toFixed(2)}`);
  }
});

test('the canal lies open: its water below the rim, the ground of the park below the water, the slabs beside it above the ground', () => {
  const { rim, water, beside, p: [A, B] } = COURT.canal, L = Math.hypot(B[0] - A[0], B[1] - A[1]), u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  assert.ok(rim - water > 0.2 && rim - water < 0.35);
  const R = canalRing(0), c = [0, 1].map((k) => R.reduce((s, q) => s + q[k], 0) / 4);
  for (const s of [-10, -5, 0, 5, 10]) assert.ok(hf.getHeight(c[0] + u[0] * s, c[1] + u[1] * s) < water, `ground in the water at ${s}`);
  for (let s = 1; s < L; s += 1) for (const [p, q] of beside) for (const d of [p + 0.1, (p + q) / 2, q - 0.1]) {
    const x = A[0] + u[0] * s - u[1] * d, z = A[1] + u[1] * s + u[0] * d;
    assert.ok(hf.getHeight(x, z) < rim + 0.02, `${s.toFixed(0)} m along, ${d.toFixed(1)} beside: the ground ${hf.getHeight(x, z).toFixed(2)} comes through`);
  }
});

test('the ways over the terrace of the kiosk are of its pale pavers, not dark setts (w19: a strip of cobbles across it)', () => {
  const { foot } = json('public/data/roads/render.json').pavements;
  const { ways } = json('public/data/roads/roads.json');
  for (const id of [339247313, 1024238811]) { assert.equal(foot[id], 'Pp', `${id}`); assert.equal(ways.find((w) => w.id === id).surface, 'paving_stones', `${id}`); }
});

test('every path through the park keeps clear of the canal, the hedges, the yews and the columns (w19: one ran down the middle of the water)', () => {
  const hit = new Map();
  for (const w of json('public/data/roads/roads.json').ways) {
    if (w.tunnel || w.area) continue;
    const p = pairs(w.pts);
    if (!p.some(([x, z]) => x > -100 && x < 60 && z > 610 && z < 760)) continue;
    for (let k = 1; k < p.length; k++) {
      const [a, b] = [p[k - 1], p[k]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4));
      for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n, s = stops(x, z); if (s && !hit.has(`${w.id} ${s.id}`)) hit.set(`${w.id} ${s.id}`, `${x.toFixed(1)}, ${z.toFixed(1)}`); }
    }
  }
  assert.deepEqual([...hit], []);
});

test('from the quay to the forecourt and back: on the steps no ledge, nothing in the way', () => {
  for (const id of [1494542506, 44784274, 339247314]) for (const side of [-1.2, 0, 1.2]) for (const back of [0, 1]) {
    const f = flight(id); let y = null;
    for (let s = -0.6; s <= f.L + 0.6; s += 0.1) {
      const o = f.at(back ? f.L - s : s, side, {}), n = W.world.groundAt(o.x, o.z, y ?? hf.getHeight(o.x, o.z), {}).y;
      if (y !== null) assert.ok(Math.abs(n - y) < 0.3, `${id} at ${s.toFixed(1)}: ${y.toFixed(2)} to ${n.toFixed(2)}`);
      assert.ok(!W.world.collide(o.x, o.z, 0.35, n, {}).hit, `${id} at ${s.toFixed(1)}, ${side}: something stands in the way`);
      assert.equal(stops(o.x, o.z, n), undefined, `${id} at ${s.toFixed(1)}, ${side}`);
      y = n;
    }
  }
});

test('the low lamps stand beside the ways, none in a hedge or on the steps', () => {
  const L = json('pipeline/props/places.json'), all = (Array.isArray(L) ? L : Object.values(L).flat()).filter((p) => p?.k === 'parkLamp');
  assert.ok(all.length >= 20, `${all.length} lamps`);
  for (const p of all) { const { x, z } = p; assert.ok(!greenRings().some((g) => inside(pairs(g.ring), x, z)), `lamp in the green at ${x}, ${z}`);
    for (const f of hf.pits.flights) if (Math.hypot(f.p[0] - x, f.p[1] - z) < 60) for (let s = 0; s <= f.L; s += 0.3) { const o = f.at(s, 0, {}); assert.ok(Math.hypot(o.x - x, o.z - z) > f.half + 0.15, `lamp on the steps ${f.id} at ${x}, ${z}`); }
  }
});

test('the canal has the real water of the fountain below it: shallow, one flat face inside the stone, drawn with that fountain (w20)', async () => {
  const { buildOlympic } = await import('../src/world/shore/olympic.js'), { MATS } = await import('../src/world/shore/geometry.js'), { Kit } = await import('../src/world/hero-lakeside/kit.js');
  for (const near of [true, false]) {
    const k = buildOlympic(new Kit(MATS), near) ?? null, p = k.parts.water.pos, T = [];
    for (let i = 0; i < p.length; i += 9) if (Math.abs(p[i + 1] - COURT.canal.water) < 1e-6) T.push([p[i], p[i + 2], p[i + 3], p[i + 5], p[i + 6], p[i + 8]]);
    const area = T.reduce((s, [a, b, c, d, e, f]) => s + Math.abs((c - a) * (f - b) - (e - a) * (d - b)) / 2, 0), R = canalRing(0);
    const full = Math.abs(R.reduce((s, q, i) => { const n = R[(i + 1) % 4]; return s + q[0] * n[1] - n[0] * q[1]; }, 0)) / 2;
    assert.ok(Math.abs(area - full) < 0.01, `${near ? 'near' : 'far'}: ${area.toFixed(2)} of ${full.toFixed(2)} m2`);
  }
});
