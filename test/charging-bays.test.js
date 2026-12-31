// The green bays where electric cars are charged (w20x). Four sites are seen: street photos of October 2024 (Rue de l'Industrie), aerial photo of 2023 (the others); the rest stand in the federal
// list of charging stations of December 2026. pipeline/roads/SURVEY.md, "Charging bays".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { parseProps } from '../src/world/props/format.js';
import { sectionOf } from '../src/world/roads/edges.js';
import { buildModel } from '../src/world/props/geometry.js';

const json = async (f) => JSON.parse(await readFile(new URL(`../${f}`, import.meta.url), 'utf8'));
const marks = JSON.parse(new TextDecoder().decode(await assets.loadBinary('roads/markings.json.gz'))), survey = await json('pipeline/roads/street_survey.json'), render = await json('public/data/roads/render.json');
const ways = new Map((await json('public/data/roads/roads.json')).ways.map((w) => [w.id, w])), props = parseProps(await json('public/data/props/props.json'));
const within = (ring, x, z) => { let c = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) c = !c; return c; };
const GREEN = marks.colours.indexOf('green'), area = marks.strips.filter((q) => q[1] === GREEN).map(([, , ax, az, dx, dz, bx, bz, cx, cz]) => [ax, az, bx, bz, cx, cz, dx, dz]);
const green = (x, z) => area.some((r) => within(r, x, z)), mid = (r) => [0, 1].map((k) => (r[k] + r[k + 2] + r[k + 4] + r[k + 6]) / 4);
/** Bays as entered: the corners a, b on the lane's side, c, d at the kerb. */
const bays = (survey.charging ?? []).map(([way, ...p]) => ({ way, p, x: mid(p)[0], z: mid(p)[1], up: [(p[4] + p[6] - p[0] - p[2]) / 2, (p[5] + p[7] - p[1] - p[3]) / 2] }));

test('the green bays seen on photos are green, the islands between them are not', () => {
  assert.ok(GREEN > 0, 'a green among the colours of the paint');
  const seen = { "Rue de l'Industrie 9": [[355.74, -1296.11], [361.14, -1300.49], [365.13, -1303.73], [370.6, -1308.17]], "Avenue d'Ouchy 60": [[-522.1, 659.2], [-524.7, 658.6]], 'Avenue Louis-Ruchonnet 57': [[-884, -758], [-884, -755.6]], 'Rue Saint-Martin 6': [[242.6, -825.3], [244.6, -830.2]] };
  for (const [name, P] of Object.entries(seen)) for (const [x, z] of P) assert.ok(green(x, z) && bays.some((b) => Math.hypot(b.x - x, b.z - z) < 0.6), `${name}: a green bay at ${x}, ${z}`);
  for (const [x, z] of [[358.42, -1298.28], [367.89, -1305.97]]) assert.ok(!green(x, z), `the island at ${x}, ${z}`);
});

test("Rue de l'Industrie: two islands between the bays, posts with white bands before them, the column with its cables and the cabinet on the first, a board on the second", () => {
  const near = (kind, x, z, r) => props.park.filter((p) => p.kind === kind && Math.hypot(p.x - x, p.z - z) < r).length;
  for (const [x, z] of [[358.3, -1298.35], [367.8, -1306.05]]) {
    assert.ok(render.islands.some((q) => q[7] && within(q[7], x, z)), `an island with a kerb of its own at ${x}, ${z}`);
    assert.equal(near('bandPost', x, z, 1.3), 2, `two posts on the island at ${x}, ${z}`);
  }
  // the broad dark one is the second charger, no board with prices: its cables and plugs hang at both ends (photo of October 2024)
  const second = buildModel('evBoard', true); second.computeBoundingBox(); const { min, max } = second.boundingBox, P = second.attributes.position;
  assert.ok(max.x - min.x > 0.8 && max.z - min.z > 0.18, `${(max.x - min.x).toFixed(2)} m wide with its cables, ${(max.z - min.z).toFixed(2)} m deep`);
  for (const s of [-1, 1]) { const ys = Array.from({ length: P.count }, (_, i) => [P.getX(i) * s, P.getY(i)]).filter(([x]) => x > 0.37).map((q) => q[1]); assert.ok(Math.min(...ys) < 0.3 && Math.max(...ys) > 1.2, `a cable on side ${s}`); }
  assert.equal(near('evPost', 358.45, -1298.5, 0.3), 1); assert.equal(near('evCabinet', 358.6, -1297.9, 0.4), 1); assert.equal(near('evBoard', 367.9, -1306, 0.9), 1);
});

test('every charging bay: its yellow car with the plug, upright for who looks from the lane; one place to park; a post nearby', () => {
  assert.ok(bays.length >= 10, `${bays.length} bays`);
  const cars = marks.glyphs.filter((g) => g[0] === 'charge'), stalls = survey.stalls.flatMap(([way, , , , ...q]) => Array.from({ length: q.length / 3 }, (_, i) => ({ way, x: q[3 * i], z: q[3 * i + 1] })));
  assert.equal(cars.length, bays.length); assert.equal(area.length, bays.length);
  for (const b of bays) {
    const at = `the bay at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`, l = Math.hypot(...b.up);
    const g = cars.find(([, x, z, dx, dz, len]) => Math.hypot(x + (dx * len) / 2 - b.x, z + (dz * len) / 2 - b.z) < 0.4); assert.ok(g, `${at} has its sign`);
    assert.ok((g[3] * b.up[0] + g[4] * b.up[1]) / l > 0.97, `${at}: its sign stands upright`); assert.equal(marks.colours[g[7]], 'yellow');
    assert.equal(stalls.filter((s) => within(b.p, s.x, s.z)).length, 1, `${at}: one place for a car`);
    assert.ok(props.park.some((p) => ['evPost', 'evBoard', 'chargePost'].includes(p.kind) && Math.hypot(p.x - b.x, p.z - b.z) < 14.5), `${at}: a post to charge at`);
  }
});

test('a charging bay lies between the lane and the kerb', () => {
  assert.ok(bays.length > 30, `${bays.length} bays`);
  const on = (w, x, z) => {
    let b = null, s = 0;
    for (let i = 0; i + 3 < w.pts.length; i += 2) {
      const dx = w.pts[i + 2] - w.pts[i], dz = w.pts[i + 3] - w.pts[i + 1], l = Math.hypot(dx, dz) || 1e-9, a = ((x - w.pts[i]) * dx + (z - w.pts[i + 1]) * dz) / l, f = Math.max(0, Math.min(l, a)), d = Math.hypot(x - w.pts[i] - (dx * f) / l, z - w.pts[i + 1] - (dz * f) / l);
      if (!b || d < b.d) b = { d, s: s + f, t: ((z - w.pts[i + 1]) * dx - (x - w.pts[i]) * dz) / l }; s += l;
    }
    return b;
  };
  for (const b of bays) {
    const w = ways.get(b.way), sec = sectionOf(w), at = `the bay at ${b.x.toFixed(1)}, ${b.z.toFixed(1)}`;
    const far = [];
    for (let k = 0; k < 8; k += 2) {
      // (0.3 m in from the side of the bay: where a pocket for the cars begins the kerb steps back right there)
      const n = k % 4 ? k - 2 : k + 2, wide = Math.hypot(b.p[n] - b.p[k], b.p[n + 1] - b.p[k + 1]), q = on(w, b.p[k] + ((b.p[n] - b.p[k]) * 0.3) / wide, b.p[k + 1] + ((b.p[n + 1] - b.p[k + 1]) * 0.3) / wide), over = q.d - sec.kerb(q.s, q.t > 0 ? 1 : -1);
      if (k >= 4) { far.push(over); assert.ok(over < 0.25, `${at}: its far corner is ${over.toFixed(2)} m behind the kerb`); } else assert.ok(over < -1.4, `${at}: its near corner is ${over.toFixed(2)} m from the kerb`);
    }
    // it lies along the kerb; only its end may stand off it, where the kerb rounds the corner of the street (Chemin Auguste-Pidou, on the aerial photo of 2023)
    assert.ok(Math.max(...far) > -0.3 && Math.min(...far) > -1, `${at}: ${far.map((v) => (-v).toFixed(2))} m between its far corners and the kerb`);
  }
});
