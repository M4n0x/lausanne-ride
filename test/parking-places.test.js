// The parking places of the street survey (w20): streets that were empty in the game although cars stand there, painted bays without a place, and places where no car may stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parseFootprints } from '../src/world/buildings/colliders.js';
import { dockLayout } from '../src/world/docks/layout.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const survey = json('pipeline/roads/street_survey.json'), name = new Map(json('public/data/roads/roads.json').ways.map((w) => [w.id, w.name]));
/** Every place: { way, x, z, L, W, ux, uz (along the car) } */
const places = survey.stalls.flatMap(([way, , L, W, ...q]) => Array.from({ length: q.length / 3 }, (_, i) => {
  const h = (q[3 * i + 2] * Math.PI) / 180;
  return { way, L, W, x: q[3 * i], z: q[3 * i + 1], ux: Math.sin(h), uz: -Math.cos(h) };
}));
/** m from a point to the rectangle of a place (0 inside) */
const away = (p, x, z) => {
  const dx = x - p.x, dz = z - p.z, a = Math.abs(dx * p.ux + dz * p.uz) - p.L / 2, b = Math.abs(-dx * p.uz + dz * p.ux) - p.W / 2;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0));
};
/** the centre and four points well inside a place */
const inside = (p) => [[0, 0], [0.35, 0.3], [0.35, -0.3], [-0.35, 0.3], [-0.35, -0.3]].map(([u, v]) => [p.x + p.ux * u * p.L - p.uz * v * p.W, p.z + p.uz * u * p.L + p.ux * v * p.W]);
const within = (ring, x, z) => {
  let c = false;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) c = !c;
  return c;
};

// at least so many places on each (before: 5 to 27)
const STREETS = {
  'Avenue Montagibert': 60,
  'Avenue des Bains': 45,
  "Quai d'Ouchy": 55,
  'Avenue des Mousquines': 50,
  'Rue Mathurin-Cordier': 38,
  'Rue Saint-Martin': 32,
  "Avenue du Mont-d'Or": 45,
  'Chemin des Cèdres': 30,
  'Avenue de Montchoisi': 30,
  'Rue Edouard-Payot': 14,
  'Chemin de Préville': 22,
  'Chemin de Boston': 15,
};
// painted lines with no place beside them: [x, z, m around it, why]
const EMPTY = [
  [-831.2, 674.6, 10.5, 'boxes for bicycles, 0.9 m wide'],
  [-807.3, 689.8, 31.9, 'boxes for bicycles, 0.9 m wide'],
  [-769.2, 703.4, 2.6, 'boxes for bicycles, 0.9 m wide'],
  [-44, 423.8, 11.9, 'boxes for bicycles, 1 m wide'],
  [-1020.9, -202.1, 2.7, 'boxes for two-wheelers'],
  [-985.9, -725, 3.7, 'boxes for two-wheelers'],
  [-615.7, -1073.6, 1.4, 'boxes for two-wheelers'],
  [-501.9, -510.2, 3, 'boxes for two-wheelers'],
  [-104.1, -48.6, 6.4, 'boxes for two-wheelers'],
  [-89.6, -16, 9.7, 'boxes for two-wheelers'],
  [224.6, -821.2, 2.8, 'boxes for two-wheelers'],
  [381.1, -381.5, 4.4, 'boxes for two-wheelers'],
  [538.1, -1464.4, 6, 'boxes for two-wheelers'],
  [545.8, 1016.4, 2.5, 'boxes for two-wheelers'],
  [-326.5, -345.6, 20.9, 'boxes for two-wheelers beside the station'],
  [-1168.7, -18.9, 0.8, 'corner of a row, its places begin behind it'],
  [1116.1, 874.6, 0.8, 'edge line of the street without cross strokes'],
  [-1240.1, 457.8, 3.3, 'end line past the last place of a row at Vidy'],
  [-1227.9, 469, 3.3, 'end line past the last place of a row at Vidy'],
  [-1215.8, 480.2, 3.3, 'end line past the last place of a row at Vidy'],
  [-1203.7, 491.3, 3.3, 'end line past the last place of a row at Vidy'],
  [-1194.5, 407.3, 3.3, 'end line past the last place of a row at Vidy'],
  [-1191.5, 502.5, 3.3, 'end line past the last place of a row at Vidy'],
  [-1182.6, 418.7, 3.3, 'end line past the last place of a row at Vidy'],
  [-1179.4, 513.7, 3.3, 'end line past the last place of a row at Vidy'],
  [-1170.7, 430.2, 3.3, 'end line past the last place of a row at Vidy'],
  [-1158.8, 441.6, 3.3, 'end line past the last place of a row at Vidy'],
  [-1135, 464.5, 3.3, 'end line past the last place of a row at Vidy'],
  [-1119.8, -418.2, 0.8, 'single stroke at the end of a row'],
  [-1096.8, -606.9, 0.8, 'single stroke at the end of a row'],
  [-1070.4, -276.1, 0.8, 'single stroke at the end of a row'],
  [-893.3, -761.7, 0.8, 'single stroke at the end of a row'],
  [-735.2, -1509.4, 0.8, 'single stroke at the end of a row'],
  [-718.8, -216, 0.8, 'single stroke at the end of a row'],
  [-392.2, 88, 0.8, 'single stroke at the end of a row'],
  [-74.3, -1322.2, 0.8, 'single stroke at the end of a row'],
  [-24.2, 136.1, 0.8, 'single stroke at the end of a row'],
  [15.9, 352.8, 0.8, 'single stroke at the end of a row'],
  [37.4, -1053.1, 0.8, 'single stroke at the end of a row'],
  [58.3, -1105, 0.8, 'single stroke at the end of a row'],
  [69.6, -21.9, 0.8, 'single stroke at the end of a row'],
  [302.5, -641.8, 0.8, 'single stroke at the end of a row'],
  [361.4, -15.7, 0.8, 'single stroke at the end of a row'],
  [549.2, -995.5, 0.8, 'single stroke at the end of a row'],
  [781.5, -289.3, 0.8, 'single stroke at the end of a row'],
  [934.3, -1042.8, 0.8, 'single stroke at the end of a row'],
  [1075.1, -732.9, 0.8, 'single stroke at the end of a row'],
  [1087, -104, 0.8, 'single stroke at the end of a row'],
];

test('streets that are lined with cars have their places', () => {
  const n = {};
  for (const p of places) n[name.get(p.way)] = (n[name.get(p.way)] || 0) + 1;
  const less = Object.entries(STREETS).filter(([s, k]) => (n[s] || 0) < k).map(([s, k]) => `${s}: ${n[s] || 0} of ${k}`);
  assert.deepEqual(less, []);
});

test('every painted bay line touches a place for a car or a motorbike, or a bike of the one station that stands in painted bays', () => {
  const motos = json('pipeline/traffic/data/moto_rows.json').rows.flatMap((r) => Array.from({ length: (r.length - 3) / 3 }, (_, i) => [r[3 + 3 * i], r[4 + 3 * i]]));
  const cells = new Map(), key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  const put = (x, z, v) => { const k = key(x, z); (cells.get(k) ?? cells.set(k, []).get(k)).push(v); };
  for (const p of places) put(p.x, p.z, (x, z) => away(p, x, z) < 0.65);
  for (const [a, b] of motos) put(a, b, (x, z) => Math.hypot(x - a, z - b) < 2.6);
  for (const L of json('public/data/docks/docks.json').docks.filter((d) => d.painted).map(dockLayout)) for (const p of L.posts()) for (const out of [0.3, 1, 1.7]) { const [a, b] = L.along(p.u, out); put(a, b, (x, z) => Math.hypot(x - a, z - b) < 0.7); }
  const bare = [], used = new Set();
  for (const [way, , , ...q] of survey.bays) {
    let hit = false;
    for (let i = 2; i < q.length && !hit; i += 2) {
      const n = Math.max(1, Math.ceil(Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]) / 0.2));
      for (let k = 0; k <= n && !hit; k++) {
        const x = q[i - 2] + ((q[i] - q[i - 2]) * k) / n, z = q[i - 1] + ((q[i + 1] - q[i - 1]) * k) / n;
        for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) hit = (cells.get(key(x + 10 * a, z + 10 * b)) || []).some((f) => f(x, z));
      }
    }
    if (hit) continue;
    const x = (q[0] + q[q.length - 2]) / 2, z = (q[1] + q[q.length - 1]) / 2, why = EMPTY.findIndex(([a, b, r]) => Math.hypot(a - x, b - z) < r);
    if (why < 0) bare.push(`${name.get(way)} ${way} ${x.toFixed(0)}, ${z.toFixed(0)}`); else used.add(why);
  }
  assert.deepEqual(bare.slice(0, 12), [], `${bare.length} lines`);
  assert.deepEqual(EMPTY.filter((_, i) => !used.has(i)), [], 'reasons nobody needs');
});

test('no place on a crossing, in a bus stop or in a house', () => {
  const bad = [], at = (p) => `${name.get(p.way)} ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`;
  const buf = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, 'public/data/buildings/footprints.bin.gz')));
  const houses = parseFootprints(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)), cells = new Map();
  for (const h of houses) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < h.ring.length; i += 2) { x0 = Math.min(x0, h.ring[i]); x1 = Math.max(x1, h.ring[i]); z0 = Math.min(z0, h.ring[i + 1]); z1 = Math.max(z1, h.ring[i + 1]); }
    for (let i = Math.floor(x0 / 20); i <= Math.floor(x1 / 20); i++) for (let j = Math.floor(z0 / 20); j <= Math.floor(z1 / 20); j++) (cells.get(`${i},${j}`) ?? cells.set(`${i},${j}`, []).get(`${i},${j}`)).push(h);
  }
  for (const p of places) {
    const P = inside(p);
    for (const [, , ax, az, bx, bz, wide] of survey.zebras) {
      if (Math.abs(p.x - ax) > 25 || Math.abs(p.z - az) > 25) continue;
      const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      if (P.some(([x, z]) => { const s = (x - ax) * ux + (z - az) * uz; return s > 0 && s < L && Math.abs((x - ax) * uz - (z - az) * ux) < wide / 2; })) bad.push(`crossing: ${at(p)}`);
    }
    for (const [, q] of survey.halts) for (let i = 2; i < q.length; i += 2) {
      if (Math.abs(p.x - q[i]) > 15 || Math.abs(p.z - q[i + 1]) > 15) continue;
      const L = Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]) || 1, ux = (q[i] - q[i - 2]) / L, uz = (q[i + 1] - q[i - 1]) / L;
      if (P.some(([x, z]) => { const s = (x - q[i - 2]) * ux + (z - q[i - 1]) * uz; return s > 0 && s < L && Math.abs((x - q[i - 2]) * uz - (z - q[i - 1]) * ux) < 1; })) bad.push(`bus stop: ${at(p)}`);
    }
    const inHouse = (cells.get(`${Math.floor(p.x / 20)},${Math.floor(p.z / 20)}`) || []).some((h) => P.every(([x, z]) => within(h.ring, x, z)));
    if (inHouse) bad.push(`house: ${at(p)}`);
  }
  assert.deepEqual(bad, []);
});
