// Refuges on crossings and motorbike parks the game lacked (w20): measured on the aerial photo of 2023 and the laser points of 2025.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseMotos } from '../src/world/traffic/motos.js';
import { parseNetwork } from '../src/world/traffic/format.js';
import { buildLanes } from '../src/world/traffic/sim.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const survey = json('pipeline/roads/street_survey.json'), render = json('public/data/roads/render.json');
const motos = parseMotos(json('public/data/traffic/motos.json')), rows = json('pipeline/traffic/data/moto_rows.json').rows;
const lanes = buildLanes(parseNetwork(json('public/data/traffic/network.json'))).lanes;

// the middle of every new island
const REFUGES = {
  "Avenue d'Ouchy": [[-425.6, 417.2], [-434, 434.6]],
  'Avenue de Milan': [[-1010.9, -178.1], [-1014.9, -174.4]],
  'Avenue Frédéric-César-de-La-Harpe': [[-652.5, -9.6], [-652, -3.4]],
  'Avenue William-Fraisse': [[-461.8, -369.7], [-455.1, -369.8]],
  'Avenue Jules-Gonin': [[-355.1, -655.2], [-360, -657.6]],
  'Avenue du Denantou': [[472.4, 779.8], [475.6, 784.2]],
  'Rue Centrale': [[-123.4, -720]],
  'Avenue Charles-Ferdinand-Ramuz': [[988, 538.6], [994.2, 538]],
  'Avenue Alexandre-Vinet': [[-227.5, -1179.4], [-232.8, -1184]],
  'Rue du Valentin': [[-211.9, -1195.5], [-212.9, -1188.4], [-211.6, -1269.3], [-211.3, -1263.6], [-201.8, -1386.2], [-202.7, -1380.6]],
  "Avenue de l'Université": [[21.5, -1132.8], [15.7, -1130.2]],
  'Rue Dr-César-Roux': [[298.3, -1161.3], [300.1, -1155.6]],
  'Rue du Bugnon': [[573, -1386.2], [571.8, -1380.5]],
  "Avenue du Mont-d'Or": [[-1161, -289]],
  'Avenue Général-Guisan': [[649.5, 860], [646.4, 864]],
};
/** the corners of an island [x, z, ux, uz, width, length, of its own?, outline?] */
const shape = ([x, z, ux, uz, wide, long, own, ring]) => {
  if (ring) return Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]);
  const a = own ? -long / 2 : 0;
  return [[a, -1], [a + long, -1], [a + long, 1], [a, 1]].map(([s, t]) => [x + ux * s - (uz * t * wide) / 2, z + uz * s + (ux * t * wide) / 2]);
};
const inside = (P, x, z) => P.reduce((c, p, i) => { const q = P[(i + P.length - 1) % P.length]; return p[1] > z !== q[1] > z && x < ((q[0] - p[0]) * (z - p[1])) / (q[1] - p[1]) + p[0] ? !c : c; }, false);
const off = (P, x, z) => (inside(P, x, z) ? 0 : Math.min(...P.map((p, i) => {
  const q = P[(i + 1) % P.length], dx = q[0] - p[0], dz = q[1] - p[1], f = Math.max(0, Math.min(1, ((x - p[0]) * dx + (z - p[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p[0] + dx * f - x, p[1] + dz * f - z);
})));
const at = (x, z) => render.islands.map(shape).find((P) => inside(P, x, z));
const lines = lanes.map((l) => { const p = []; for (let i = 0; i + 3 < l.pts.length; i += 2) { const [a, b, c, d] = l.pts.slice(i, i + 4), n = Math.ceil(Math.hypot(c - a, d - b) / 0.4) || 1; for (let k = 0; k <= n; k++) p.push([a + ((c - a) * k) / n, b + ((d - b) * k) / n]); } return p; });

test('refuges: 18 more crossings have theirs, and the bars leave them free', () => {
  for (const [street, list] of Object.entries(REFUGES)) for (const [x, z] of list) {
    const P = at(x, z); assert.ok(P, `${street}: no island at ${x}, ${z}`);
    for (const [, , ax, az, bx, bz, wide] of survey.zebras) {
      const l = Math.hypot(bx - ax, bz - az), s = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l, t = ((z - az) * (bx - ax) - (x - ax) * (bz - az)) / l;
      assert.ok(!(s > 0 && s < l && Math.abs(t) < wide / 2), `${street}: bars over the island at ${x}, ${z}`);
    }
  }
});

test('refuges: cars and buses drive past the new ones, at the Avenue du Mont-d\'Or on both sides', () => {
  for (const [street, list] of Object.entries(REFUGES)) for (const [x, z] of list) {
    const P = at(x, z); assert.ok(P, `${street}: no island at ${x}, ${z}`);
    for (const l of lines) for (const [a, b] of l) if (Math.abs(a - x) < 32 && Math.abs(b - z) < 32) assert.ok(off(P, a, b) > 0.5, `${street}: a lane ${off(P, a, b).toFixed(2)} m from the island at ${x}, ${z}`);
  }
  const past = lines.flat().filter(([x]) => Math.abs(x + 1161) < 1).map(([, z]) => z + 289).filter((d) => Math.abs(d) < 5);
  assert.ok(past.some((d) => d < 0) && past.some((d) => d > 0), 'one direction north of the island, one south');
});

// motorbikes in the game near a place: [x, z, m around it, at least so many, painted boxes?]
const PARKS = {
  'Rue du Grand-Chêne, the long row': [-319.5, -645.6, 24, 18, true],
  'Place du Tunnel, the island in its west': [7.7, -1371.8, 7, 4, true],
  'Place du Tunnel': [63.7, -1210.5, 5, 2, false],
  'Avenue de Béthusy': [616.6, -757.8, 6, 6, false],
  'Avenue de Florimont': [362, -150.8, 5, 3, true],
  'Avenue de Cour': [-456.5, 258.7, 7, 7, true],
  'Avenue Ramuz': [951, 550.5, 8, 5, true],
  'Avenue Edouard-Dapples': [-566, -76.3, 4, 3, true],
  'Rue de la Tour': [-486.2, -1114.5, 8, 4, false],
};
test('motorbikes: they stand in the parks where none stood, in their painted boxes', () => {
  for (const [name, [x, z, r, least, painted]] of Object.entries(PARKS)) {
    const n = motos.filter((m) => Math.hypot(m.x - x, m.z - z) < r).length;
    assert.ok(n >= least, `${name}: ${n} motorbikes, at least ${least}`);
    if (painted) assert.ok(survey.bays.some((b) => b.slice(3).some((v, i, q) => i % 2 === 0 && Math.hypot(v - x, q[i + 1] - z) < r)), `${name}: no painted box`);
  }
});

test('motorbikes: no place for a car lies on theirs where the photo has them', () => {
  for (const id of [1108391013, 1264600371, 680311968, 163630454]) {
    const row = rows.filter((r) => r[0] === id); assert.ok(row.length, `row ${id}`);
    for (const r of row) for (let i = 3; i < r.length; i += 3) for (const [way, , long, wide, ...q] of survey.stalls) for (let k = 0; k < q.length; k += 3) {
      const h = (q[k + 2] * Math.PI) / 180, dx = r[i] - q[k], dz = r[i + 1] - q[k + 1];
      assert.ok(Math.abs(dx * Math.sin(h) - dz * Math.cos(h)) > long / 2 || Math.abs(dx * Math.cos(h) + dz * Math.sin(h)) > wide / 2, `street ${way}: a car on the motorbike at ${r[i]}, ${r[i + 1]}`);
    }
  }
});
