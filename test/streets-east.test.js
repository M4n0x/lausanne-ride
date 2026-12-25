// Streets, squares and free-standing walls east of x = -250 (w19, finds 27 to 58): one test per rule. The heights and places are those of the laser
// survey of 2025 and the aerial photo of 2023, read once and written down here. Reads public/data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { decodeAreas, wayStyle } from '../src/world/roads/build.js';
import { sectionOf } from '../src/world/roads/edges.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';

const raw = (p) => fs.readFileSync(new URL(`../public/data/${p}`, import.meta.url)), json = (p) => JSON.parse(p.endsWith('.gz') ? zlib.gunzipSync(raw(p)) : raw(p));
const hf = await Heightfield.load(), roads = json('roads/roads.json'), render = json('roads/render.json');
const walls = json('walls/walls.json.gz').walls.map((w) => ({ ...w, pts: Array.from({ length: w.p.length / 4 }, (_, i) => w.p.slice(4 * i, 4 * i + 4)) }));
const seg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z); };
const off = (w, x, z) => { let d = Infinity; for (let i = 0; i + 1 < w.pts.length; i++) d = Math.min(d, seg(x, z, w.pts[i], w.pts[i + 1])); return d; };
const area = decodeAreas(await assets.loadBinary('roads/areas.bin.gz'));
/** Is (x, z) paved with `mat`? */
const paved = (mat, x, z) => {
  const { xz: P, idx: I } = area[mat], X = x * 20, Z = z * 20;
  for (let t = 0; t < I.length; t += 3) {
    const [a, b, c] = [I[t] * 2, I[t + 1] * 2, I[t + 2] * 2], s = (p, q) => (P[q] - P[p]) * (Z - P[p + 1]) - (P[q + 1] - P[p + 1]) * (X - P[p]);
    const u = s(a, b), v = s(b, c), w = s(c, a); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) return true;
  }
  return false;
};

test('Place de la Riponne: no pit in the paving over the stairwell of the car park (find 28)', () => {
  for (const [x, z, y] of [[-105, -1019, 501.15], [-105, -1016.4, 501.25], [-105, -1015, 501.3], [-103.5, -1014, 501.3], [-107, -1011, 501.5], [-105, -1023, 501.05]])
    assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.3, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, the paving round it ${y}`);
});

test('shafts nobody can go down are closed level with the ground round them', () => {
  const { shafts } = JSON.parse(fs.readFileSync(new URL('../pipeline/terrain/shafts.json', import.meta.url))), open = [];
  assert.ok(shafts.length > 50, `${shafts.length} shafts`);
  for (const [, , , , x, z, y] of shafts) if (hf.getHeight(x, z) < y - 0.6) open.push(`(${x.toFixed(0)}, ${z.toFixed(0)}): ${(y - hf.getHeight(x, z)).toFixed(1)} m deep`);
  assert.ok(open.length <= 0.05 * shafts.length, open.join('; '));
});

test('a yard on two levels is no slope between them (find 34, Rovéréaz)', () => {
  for (const [x, z, y] of [[828, -1424, 587], [826, -1425, 587], [824, -1425, 587], [828, -1431, 590.2], [832, -1431, 590.1]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.35, `(${x}, ${z}): ${hf.getHeight(x, z).toFixed(2)}, measured ${y}`);
});

test('the ground beside a flight is read right beside its treads (find 33, Escaliers du Calvaire)', () => {
  const { flights } = json('stairs/stairs.json'), f = flights.find((q) => q.id === 126788523);
  assert.ok(Math.abs(f.l.at(-1) - 532.3) < 0.15 && Math.abs(f.l[2] - 533.95) < 0.15, `left: ${f.l}`);        // it was 533.15 and 534.53, up to 2 m further out
});

test('setts reach from house to house, not to the outlines of the map (find 50, Rue de Bourg)', () => {
  for (const [x, z] of [[90, -650], [95, -649.5], [105, -649], [115, -649], [78, -651], [82, -650]]) assert.ok(paved('pavers', x, z), `no setts at (${x}, ${z})`);
});

test('the kerb of the Rue de la Grotte leads to the house west of the motorbikes (find 37)', () => {
  const w = roads.ways.find((q) => q.id === 5119123), S = sectionOf(w), bay = [-1.3, -528.8];      // the first of the bays
  let L = 0, best = [Infinity];
  for (let i = 2; i < w.pts.length; i += 2) {
    const dx = w.pts[i] - w.pts[i - 2], dz = w.pts[i + 1] - w.pts[i - 1], l = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((bay[0] - w.pts[i - 2]) * dx + (bay[1] - w.pts[i - 1]) * dz) / l ** 2));
    const d = Math.hypot(w.pts[i - 2] + t * dx - bay[0], w.pts[i - 1] + t * dz - bay[1]); if (d < best[0]) best = [d, L + t * l]; L += l;
  }
  assert.ok(best[0] < S.kerb(best[1], -1), `the kerb stands ${S.kerb(best[1], -1)} m from the middle, the bay ${best[0].toFixed(1)} m`);
});

test('gravel walks lie in gravel, and none crosses a square drawn by hand (find 35, Promenade de la Solitude)', () => {
  const none = new Set(), hints = { lift: none, inSquare: none };
  const walks = roads.ways.filter((w) => w.kind === 'pedestrian' && ['gravel', 'fine_gravel'].includes(w.surface) && !w.area && !w.tunnel);
  assert.ok(walks.length > 1, `${walks.length} walks`);
  for (const w of walks) assert.equal(wayStyle(w, hints).mat, 'gravel', `way ${w.id}`);
  for (const id of [53181644, 919950547]) assert.ok(render.inPart[id]?.length, `way ${id} goes on over the landing`);
  assert.ok(paved('asphalt', 380.5, -829) && paved('asphalt', 376.5, -824), 'one surface at the head of the stairs');
});

test('no wall where the survey has an even bank or level ground', () => {
  for (const [x, z] of [[487, -1330], [215, -1361.6]]) { const near = walls.filter((w) => off(w, x, z) < 1); assert.equal(near.length, 0, `(${x}, ${z}): ${near.map((w) => w.id)}`); }
});

test('no wall stands twice on one line', () => {
  const L = walls.filter((w) => !['portal', 'barrel'].includes(w.k) && !w.nt && !w.g && !w.u && w.pts.length > 1), twice = [];
  const long = (w) => w.pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - w.pts[i][0], p[1] - w.pts[i][1]), 0), box = L.map((w) => [Math.min(...w.pts.map((p) => p[0])) - 0.5, Math.min(...w.pts.map((p) => p[1])) - 0.5, Math.max(...w.pts.map((p) => p[0])) + 0.5, Math.max(...w.pts.map((p) => p[1])) + 0.5]);
  L.forEach((w, n) => {
    if (long(w) < 3) return;
    for (let m = 0; m < L.length; m++) {
      if (m === n || box[m][0] > box[n][0] + 0.5 || box[m][2] < box[n][2] - 0.5 || box[m][1] > box[n][1] + 0.5 || box[m][3] < box[n][3] - 0.5 || long(L[m]) < long(w)) continue;
      let on = 0, all = 0;
      for (let i = 0; i + 1 < w.pts.length; i++) for (const t of [0.1, 0.3, 0.5, 0.7, 0.9]) { all++; if (off(L[m], w.pts[i][0] + t * (w.pts[i + 1][0] - w.pts[i][0]), w.pts[i][1] + t * (w.pts[i + 1][1] - w.pts[i][1])) < 0.4) on++; }
      if (on === all) twice.push(`${w.id} on ${L[m].id}`);
    }
  });
  assert.ok(twice.length < 3, twice.join('; '));
});

test('walls read by hand stand: rock at the Riant-Mont, corner of the Falaises, bed at the Rue Pierre-Viret, seat at the César-Roux (finds 30, 31, 48, 58)', () => {
  const H = JSON.parse(fs.readFileSync(new URL('../pipeline/walls/east_hand.json', import.meta.url)));
  for (const [name, pts] of Object.entries(H)) {
    const w = walls.filter((q) => q.id === name); assert.ok(w.length, `${name} is missing`);
    const [a, b] = [pts[0], pts[1]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; assert.ok(w.some((q) => off(q, ...m) < 0.5), `${name}: not at (${m.map((v) => v.toFixed(1))})`);
  }
});

test('no low wall stands before a front it runs along (Rue de Bourg, before the shop windows at (25, -653))', async () => {
  const b = zlib.gunzipSync(raw('buildings/footprints.bin.gz')), rings = [], bad = [];
  for (let o = 8, k = b.readUInt32LE(4); k > 0; k--) { const n = b.readUInt32LE(o + 12); o += 16; const r = []; for (let i = 0; i < n; i++, o += 8) r.push([b.readFloatLE(o), b.readFloatLE(o + 4)]); rings.push(r); }
  const box = rings.map((r) => [Math.min(...r.map((p) => p[0])) - 0.5, Math.min(...r.map((p) => p[1])) - 0.5, Math.max(...r.map((p) => p[0])) + 0.5, Math.max(...r.map((p) => p[1])) + 0.5]);
  for (const { height, pts } of parseProps(await assets.loadJSON(PROPS_FILE)).walls) for (let i = 0; i + 1 < pts.length; i++) {
    const [a, c] = [pts[i], pts[i + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 2 || height < 1) continue;
    const q = [0.15, 0.5, 0.85].map((t) => [a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])]);
    if (rings.some((r, k) => q.every(([x, z]) => x > box[k][0] && x < box[k][2] && z > box[k][1] && z < box[k][3] && r.some((p, j) => seg(x, z, p, r[(j + 1) % r.length]) < 0.45)))) bad.push(L);
  }
  assert.ok(bad.length < 5, `${bad.length} pieces, ${bad.reduce((s, v) => s + v, 0).toFixed(0)} m`);
});

test('a pavement ends at the wall beside it and does not climb on to the ground behind (finds 54 Riant-Mont, 58 César-Roux)', () => {
  const near = new Map(), bad = [];
  for (const w of walls) if (!['portal', 'barrel'].includes(w.k)) for (let i = 0; i + 1 < w.pts.length; i++) {
    const [a, b] = [w.pts[i], w.pts[i + 1]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4) || 1;
    for (let k = 0; k <= n; k++) { const key = `${Math.floor((a[0] + (k / n) * (b[0] - a[0])) / 8)},${Math.floor((a[1] + (k / n) * (b[1] - a[1])) / 8)}`; if (!near.has(key)) near.set(key, new Set()); near.get(key).add([a, b]); }
  }
  /** how far of p -> q a wall is met: 0 to 1, else 1 */
  const met = (p, q) => {
    let best = 1;
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [a, b] of near.get(`${Math.floor(p[0] / 8) + i},${Math.floor(p[1] / 8) + j}`) ?? []) {
      const d = (q[0] - p[0]) * (b[1] - a[1]) - (q[1] - p[1]) * (b[0] - a[0]); if (!d) continue;
      const t = ((a[0] - p[0]) * (b[1] - a[1]) - (a[1] - p[1]) * (b[0] - a[0])) / d, u = ((a[0] - p[0]) * (q[1] - p[1]) - (a[1] - p[1]) * (q[0] - p[0])) / d;
      if (t >= 0 && t < best && u >= 0 && u <= 1) best = t;
    }
    return best;
  };
  let all = 0;
  for (const w of roads.ways) {
    if (w.tunnel || w.bridge || w.steps) continue;
    const S = sectionOf(w); if (!S.measured) continue;
    for (let i = 2, L = 0; i < w.pts.length; i += 2) {
      const [ax, az] = [w.pts[i - 2], w.pts[i - 1]], dx = w.pts[i] - ax, dz = w.pts[i + 1] - az, l = Math.hypot(dx, dz);
      for (let s = 0.5; s < l; s += 1) for (const side of [-1, 1]) {
        const k = S.kerb(L + s, side), wide = S.pavement(L + s, side); if (wide < 0.3) continue; all++;
        const at = (t) => [ax + (dx * s) / l - (dz / l) * side * t, az + (dz * s) / l + (dx / l) * side * t], p = at(k), q = at(k + wide);
        if (Math.abs(hf.getHeight(...q) - hf.getHeight(...at(k + 0.1))) < 0.45) continue;
        const beyond = (1 - met(p, q)) * wide; if (beyond > 0.15) bad.push(`(${q.map((v) => v.toFixed(0))}) ${beyond.toFixed(1)} m`);
      }
      L += l;
    }
  }
  assert.ok(all > 90000, `${all} m`); assert.ok(bad.length < 0.001 * all, `${bad.length} m of pavement: ${bad.slice(0, 8).join('; ')}`);      // (it was 397 m)
  assert.ok(!bad.some((q) => /^\((-1(5|6)\d,-125\d|41\d,-87\d)\)/.test(q)), bad.join('; '));
});
