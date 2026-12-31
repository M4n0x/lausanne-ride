// Fronts after street photos (w25, w28): pipeline/buildings/looks.json -> the built houses carry the colours, storeys and shutters of the records,
// and the palettes of the other houses hold the mixture that the photos show. Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import assets from '../src/core/assets.js';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';
import { AWNINGS, parseDetails } from '../src/world/buildings/details.js';
import { decodeFacadeFlags, decodeFacadeExtZ, facadeDims, LOOK_SHUTTERS } from '../src/world/buildings/facade.js';
import { Heightfield } from '../src/core/heightfield.js';
import { heroes } from '../tools/leftovers.mjs';

const { fronts, mixture } = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/looks.json', import.meta.url), 'utf8'));
const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const recs = fronts.map((r) => {
  const [[x0, z0], [x1, z1]] = r.line, l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l;
  return { ...r, x0, z0, tx, tz, l, name: r.address ?? `${Math.round((x0 + x1) / 2)} / ${Math.round((z0 + z1) / 2)}`, walls: [] };
});
const cells = new Map(), cell = (x, z) => `${Math.floor(x / 40)},${Math.floor(z / 40)}`;                    // records by squares of 40 m
for (const r of recs) for (const k of new Set(Array.from({ length: 2 + Math.ceil(r.l) }, (_, i) => Math.min(i, r.l)).flatMap((u) => [-2, 2].flatMap((a) => [-2, 2].map((b) => cell(r.x0 + r.tx * u + a, r.z0 + r.tz * u + b)))))) cells.set(k, [...(cells.get(k) ?? []), r]);
// every wall triangle that lies in the plane of a record, looks its way and has its middle on it
const { byId, chunks, decode } = await loadBuildings();
for (const [id, runs] of byId) for (const [ci, t0, n] of runs) {
  const { pos, col, ext, idx, o, s } = decode(chunks[ci]);
  for (let t = t0; t < t0 + n; t++) {
    const v = [0, 1, 2].map((k) => idx[3 * t + k]), p = v.map((q) => [0, 1, 2].map((a) => o[a] + pos[4 * q + a] * s));
    const m = [0, 1, 2].map((a) => (p[0][a] + p[1][a] + p[2][a]) / 3);
    let nr = null;
    for (const r of cells.get(cell(m[0], m[2])) ?? []) {
      const u = (m[0] - r.x0) * r.tx + (m[2] - r.z0) * r.tz, d = (m[2] - r.z0) * r.tx - (m[0] - r.x0) * r.tz;
      if (u < 0 || u > r.l || Math.abs(d) > 0.8) continue;
      if (!nr) {
        const e = [0, 1, 2].map((a) => p[1][a] - p[0][a]), w = [0, 1, 2].map((a) => p[2][a] - p[0][a]);
        nr = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]];
      }
      const a = Math.hypot(...nr);
      if (a < 1e-3 || Math.abs(nr[1]) > 0.2 * a || (nr[2] * r.tx - nr[0] * r.tz) / a < 0.9) continue;
      r.walls.push({ id, a: a / 2, y: [Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[1]))], c: [...col.subarray(4 * v[0], 4 * v[0] + 3)], seed: col[4 * v[0] + 3] & 63, kind: col[4 * v[0] + 3] >> 6, f: decodeFacadeFlags(ext[4 * v[0] + 1]), era: decodeFacadeExtZ(ext[4 * v[0] + 2]).era });
    }
  }
}
const like = (c, h, tol = 2) => rgb(h).every((v, k) => Math.abs(v - c[k]) <= tol);
// (0.6: attics, annexes and bay windows in the same plane keep the colour of the house)
const sum = (w) => w.reduce((a, q) => a + q.a, 0);

test('looks: every record finds its front, and the front has its colour', () => {
  assert.ok(recs.length >= 480, `${recs.length} records`);
  const bad = [];
  for (const r of recs) {
    const all = sum(r.walls), own = r.walls.filter((q) => like(q.c, r.wall) || (r.ground && like(q.c, r.ground)));
    if (all < 12 || sum(own) < 0.6 * all || (r.ground && !r.walls.some((q) => like(q.c, r.ground)))) bad.push(`${r.name}: ${sum(own).toFixed(0)} of ${all.toFixed(0)} m2 in ${r.wall}`);
  }
  assert.deepEqual(bad, []);
});

test('looks: storeys, shutters and era of the record are in the wall', async () => {
  const hf = await Heightfield.load();
  const bad = [], off = [];
  let seen = 0;
  for (const r of recs.filter((q) => !q.blind)) {
    const w = r.walls.filter((q) => q.f.look);
    if (!w.length) { bad.push(`${r.name}: no wall with windows`); continue; }
    const seed = w.sort((a, b) => b.a - a.a)[0].seed, d = facadeDims(seed, false, r.era, false, true), top = Math.max(...w.map((q) => q.y[1]));
    const high = top - hf.getHeight(r.x0 + (r.tx * r.l) / 2 - r.tz * 1.5, r.z0 + (r.tz * r.l) / 2 + r.tx * 1.5), rows = 1 + Math.round((high - d.plinth - 0.5) / d.pitch);
    if (LOOK_SHUTTERS[seed >> 3] !== (r.shutters ?? 'none')) bad.push(`${r.name}: shutters ${LOOK_SHUTTERS[seed >> 3]}`);
    if (w[0].era !== r.era) bad.push(`${r.name}: era ${w[0].era}`);
    if (r.storeys > 2) { seen++; if (Math.abs(rows - r.storeys) > 1) off.push(`${r.name}: ${rows} rows on ${high.toFixed(1)} m, ${r.storeys} storeys`); }
  }
  assert.ok(seen > 150, `${seen} fronts with storeys`);
  assert.ok(off.length < 0.06 * seen, off.join('; '));
  assert.deepEqual(bad, []);
});

test('looks: no record lies on a house, or a part of one, that a model replaces', async () => {
  const { models, hidden, parts } = await heroes(await Heightfield.load());
  const inside = (ring, x, z) => {
    let k = false;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if ((ring[i + 1] > z) !== (ring[j + 1] > z) && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) k = !k;
    return k;
  };
  const bad = [];
  assert.ok(hidden.size > 40, `${hidden.size} houses with a model`);
  const own = new Map();                                   // m2 of a model in the plane of a record: a new front stands there
  for (const { key, tri } of models) for (let i = 0; i < tri.length; i += 9) {
    const x = (tri[i] + tri[i + 3] + tri[i + 6]) / 3, z = (tri[i + 2] + tri[i + 5] + tri[i + 8]) / 3;
    for (const r of cells.get(cell(x, z)) ?? []) {
      const u = (x - r.x0) * r.tx + (z - r.z0) * r.tz, d = (z - r.z0) * r.tx - (x - r.x0) * r.tz;
      if (u < 0 || u > r.l || Math.abs(d) > 1.2) continue;
      const e = [0, 1, 2].map((a) => tri[i + 3 + a] - tri[i + a]), w = [0, 1, 2].map((a) => tri[i + 6 + a] - tri[i + a]);
      own.set(r, (own.get(r) ?? 0) + Math.abs((e[1] * w[2] - e[2] * w[1]) * -r.tz + (e[0] * w[1] - e[1] * w[0]) * r.tx) / 2);
      r.model = key;
    }
  }
  for (const [r, m2] of own) if (m2 > 0.1 * sum(r.walls)) bad.push(`${r.name}: ${m2.toFixed(0)} m2 of a model ${r.model ?? ''}`);
  for (const r of recs) {
    const area = new Map();
    for (const q of r.walls) area.set(q.id, (area.get(q.id) ?? 0) + q.a);
    const id = [...area].sort((a, b) => b[1] - a[1])[0]?.[0], x = r.x0 + (r.tx * r.l) / 2 + r.tz * 0.5, z = r.z0 + (r.tz * r.l) / 2 - r.tx * 0.5;      // half a metre behind the wall
    if (hidden.has(id) || parts.some((p) => !p.details && p.id === id && inside(p.ring, x, z))) bad.push(r.name);
  }
  assert.deepEqual(bad, []);
});

test('looks: houses without a photo have the mixture of colours of their age', () => {
  const ages = { belle: 2, interwar: 3, postwar: 4, modern: 5 }, seen = { 2: new Map(), 3: new Map(), 4: new Map(), 5: new Map() };
  const own = new Set(recs.flatMap((r) => r.walls.map((q) => q.id)));
  for (const [id, runs] of byId) {
    if (own.has(id)) continue;
    for (const [ci, t0, n] of runs) {
      const { col, ext, idx } = decode(chunks[ci]);
      for (let t = t0; t < t0 + n; t++) {
        const v = idx[3 * t], f = decodeFacadeFlags(ext[4 * v + 1]), { era } = decodeFacadeExtZ(ext[4 * v + 2]);
        if (col[4 * v + 3] >> 6 !== 1 || !f.facade || f.stone || !seen[era]) continue;
        const c = [...col.subarray(4 * v, 4 * v + 3)];
        seen[era].set(`${id}|${c}`, c);
      }
    }
  }
  for (const [age, era] of Object.entries(ages)) {
    const pal = mixture[age].map(([h, family]) => [rgb(h), family]), n = {};
    let far = 0;
    for (const c of seen[era].values()) {
      const [d, family] = pal.map(([p, f]) => [Math.hypot(...p.map((v, k) => v - c[k])), f]).sort((a, b) => a[0] - b[0])[0];
      if (d > 14) far++; else n[family] = (n[family] ?? 0) + 1;
    }
    const all = seen[era].size, fams = new Set(pal.map((p) => p[1]));
    assert.ok(all > 100, `${age}: ${all} houses`);
    assert.ok(far < 0.12 * all, `${age}: ${far} of ${all} houses have a colour that no photo shows`);
    for (const f of fams) {
      const want = pal.filter((p) => p[1] === f).length / pal.length, is = (n[f] ?? 0) / (all - far);
      assert.ok(Math.abs(is - want) < 0.09, `${age}, ${f}: ${(100 * is).toFixed(0)} % of the houses, ${(100 * want).toFixed(0)} % on the photos`);
    }
  }
});
test('looks: a blind piece of wall has no windows, and the one column of windows in a fire wall stands alone', () => {
  const blind = recs.filter((r) => r.blind), wall = (r) => r.walls.filter((q) => q.kind === 1);           // kind 1: a wall with windows
  assert.ok(blind.length >= 20, `${blind.length} blind pieces`);
  assert.deepEqual(blind.filter((r) => wall(r).length).map((r) => r.name), []);
  // (w28) a gable of 12 m with one window per floor in its middle; all bays had one
  const strips = recs.filter((r) => r.bays === 1 && r.cut && r.l < 3.8);
  assert.ok(strips.length >= 4, `${strips.length} columns of windows`);
  for (const r of strips) assert.ok(wall(r).length > 0 && blind.some((b) => Math.min(Math.hypot(b.x0 - r.x0 - r.tx * r.l, b.z0 - r.z0 - r.tz * r.l), Math.hypot(b.x0 + b.tx * b.l - r.x0, b.z0 + b.tz * b.l - r.z0)) < 0.1), r.name);
});
test('looks: west, south and lake side have their fronts too (w28)', () => {
  // [x from, to, z from, to, fronts]: quarters that no photo of the first round showed
  for (const [name, x0, x1, z0, z1, n] of [['under the station', -760, -350, -450, 200, 14], ['Avenue de Cour', -1250, -150, 250, 760, 10], ['the lake front to the east', 250, 1250, 560, 1200, 20], ['Place du Tunnel to the hospital', -200, 700, -1500, -950, 25]]) {
    const k = recs.filter((r) => { const x = r.x0 + (r.tx * r.l) / 2, z = r.z0 + (r.tz * r.l) / 2; return x > x0 && x < x1 && z > z0 && z < z1; }).length;
    assert.ok(k >= n, `${name}: ${k} fronts`);
  }
});
test('looks: fronts by name', () => {
  const is = {
    redbrown: ([r, g, b]) => r < 160 && r - g > 25 && Math.abs(g - b) < 22, ochre: ([r, g, b]) => r > 165 && r - b > 45 && r - g > 18, yellow: ([r, g, b]) => r > 195 && r - b > 26 && r - g < 22,
    salmon: ([r, g, b]) => r > 165 && r - g > 24 && g - b < 22, pink: ([r, g, b]) => r > 180 && r - g > 15 && r - g < 32 && g - b < 16, white: (c) => Math.min(...c) > 195 && Math.max(...c) - Math.min(...c) < 16,
    orangered: ([r, g, b]) => r > 145 && r - g > 45 && g - b < 40, orange: ([r, g, b]) => r > 170 && r - b > 80 && r - g > 40, redbrick: ([r, g, b]) => r > 140 && r < 195 && r - g > 24 && r - b > 40, blue: ([r, g, b]) => b > 195 && b - r > 40,
    darkgreen: ([r, g, b]) => g > r && g > b && r < 110, brown: ([r, g, b]) => r < 150 && r - b > 20,
    grey: (c) => Math.max(...c) < 190 && Math.max(...c) - Math.min(...c) < 16, darkgrey: (c) => Math.max(...c) < 160 && Math.max(...c) - Math.min(...c) < 16,
  };
  for (const [address, colour] of [
    ['Rue du Bugnon 2', 'redbrown'],                       // the Hôtel de l'Ours at the Place de l'Ours
    ['Avenue Montagibert 10', 'yellow'], ['Rue Dr-César-Roux 2', 'yellow'], ['Avenue Gabriel-de-Rumine 2', 'pink'], ["Rue de l'Ancienne-Douane 1", 'salmon'], ['Rue du Bugnon 1', 'ochre'],
    ['Place du Tunnel 8', 'orangered'], ['Boulevard de Grancy 46', 'orangered'], ['Avenue de Béthusy 36', 'orange'], ['Rue William-Haldimand 2', 'redbrick'],        // (w28)
    ['Chemin de Montmeillan 12', 'ochre'], ['Avenue du Léman 18', 'grey'], ['Avenue de Beaumont 23', 'darkgrey'], ['Avenue de Florimont 8', 'white'],
  ]) {
    const all = recs.filter((r) => r.address === address && r.family === colour);
    assert.ok(all.length > 0, `${address}: no record`);
    for (const r of all) {
      const by = new Map(), top = Math.max(...r.walls.map((q) => q.y[1]));            // the upper floors: the ground floor may have a colour of its own
      for (const q of r.walls.filter((w) => w.y[1] > top - 3)) by.set(q.c.join(), (by.get(q.c.join()) ?? 0) + q.a);
      const c = [...by].sort((a, b) => b[1] - a[1])[0]?.[0].split(',').map(Number) ?? [0, 0, 0];
      assert.ok(is[colour](c), `${address} is ${c}, not ${colour}`);
    }
  }
});
test('looks: a front on a photo has the awnings that the photo shows, in their colour, and no others (w28)', async () => {
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz')), bad = [];
  const seen = recs.filter((r) => r.awnings);
  assert.ok(seen.length >= 14, `${seen.length} fronts with awnings`);
  for (const r of recs) {
    const hung = [];                                       // [from, to, colour] in metres from the left end of the record
    for (let i = 0; i < d.n; i++) {
      const u = (d.x[i] - r.x0) * r.tx + (d.z[i] - r.z0) * r.tz, o = (d.z[i] - r.z0) * r.tx - (d.x[i] - r.x0) * r.tz;
      if (d.kind[i] === 1 && u > 0.3 && u < r.l - 0.3 && Math.abs(o) < 0.8 && -Math.sin(d.h[i]) * r.tz - Math.cos(d.h[i]) * r.tx > 0.9) hung.push([u - d.w[i] / 2, u + d.w[i] / 2, AWNINGS[d.variant[i]]]);
    }
    const on = ([a, b, c], [f, t, k]) => (c === k ? Math.max(0, Math.min(b, t) - Math.max(a, f)) : 0);
    for (const h of hung) if (!(r.awnings ?? []).some((s) => on(h, s) > 0.9 * (h[1] - h[0]))) bad.push(`${r.name}: a ${h[2]} awning at ${h[0].toFixed(1)} to ${h[1].toFixed(1)} m that no photo shows`);
    for (const s of r.awnings ?? []) if (hung.reduce((m, h) => m + on(h, s), 0) < 0.8 * (Math.min(s[1], r.l) - s[0])) bad.push(`${r.name}: no ${s[2]} awning from ${s[0]} to ${s[1]} m`);
  }
  assert.deepEqual(bad, []);
});
