// Ten small places that street photos, the aerial photo of 2023 and the laser of 2025 show (w21): what was put right there stays right.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProps } from '../src/world/props/format.js';
import { PARK, parkSolids } from '../src/world/props/parks.js';
import { POSTERS, sheets } from '../src/world/subways/posters.js';
import { letters } from '../src/world/roads/arched-marks.js';

const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'), json = (p) => JSON.parse(read(p));
const props = parseProps(json('public/data/props/props.json')), near = (list, x, z, r = 0.3) => list.filter((p) => Math.hypot(p.x - x, p.z - z) < r);
const net = json('public/data/traffic/network.json'), survey = json('pipeline/roads/street_survey.json');

test('what the photos show stands there and is solid', () => {
  for (const [kind, x, z] of [['ivyTub', 231.75, -530.25], ['loungeSeat', 238.5, -529.4], ['posterFrame', 237.4, -531.75], ['arrowBlock', 239.45, -533], ['timberHut', 220.98, 875.34], ['liftGate', 828.9, -538.65]]) {
    const it = near(props.park, x, z, 1).find((p) => p.kind === kind);
    assert.ok(it, `${kind} at ${x}, ${z}`);
    assert.ok(parkSolids(it).length, `${kind} is solid`);
  }
  assert.ok(near(props.shelters, 252.9, -537.75, 1).length, 'the shelter of the Avenue Benjamin-Constant');
  assert.ok(near(props.racks, 259, -539.1, 1.5).length >= 2 && near(props.racks, -300.2, -203.6, 1.5).length >= 2, 'bicycles');
});

test('the lift gate leaves a way past the end of each arm', () => {
  const xs = PARK.liftGate.c.filter((q) => Array.isArray(q) && q.length === 5).flatMap((q) => [q[1], q[3]]);
  assert.ok(Math.max(...xs) < 3.95 && Math.min(...xs) > -3.95);
});

test('posts stand where laser and photo have them, not in the middle of the pavement', () => {
  const lists = { lamp: props.lamps, signals: props.signals, roadsigns: props.roadsigns };
  for (const q of json('pipeline/props/posts.json')) {
    assert.ok(near(lists[q.k], ...q.to, 0.15).length, `${q.k} at ${q.to}`);
    if (q.from && Math.hypot(q.to[0] - q.from[0], q.to[1] - q.from[1]) > 0.5) assert.equal(near(lists[q.k], ...q.from, 0.4).length, 0, `${q.k} still at ${q.from}`);
  }
});

test('no car drives through bollards, a block or a shut gate', () => {
  for (const { at: [x, z], by } of json('pipeline/traffic/data/barriers.json')) for (const l of net.links) {
    const p = l[8];
    for (let i = 2; i + 3 < p.length; i += 2) assert.ok(Math.hypot(p[i] - x, p[i + 1] - z) > 0.3, `a link runs on past ${by}`);
    const ends = [[p[0], p[1], l[0]], [p.at(-2), p.at(-1), l[1]]].filter((e) => Math.hypot(e[0] - x, e[1] - z) < 0.3);
    for (const e of ends) assert.equal(net.links.filter((m) => m[0] === e[2] || m[1] === e[2]).length, 1, `a dead end at ${by}`);
  }
  assert.equal([[-615.85, -1071.5], [-614.35, -1070.55], [-612.8, -1069.75], [-611, -1069.1]].filter(([x, z]) => near(props.bollards, x, z, 0.1).length).length, 4, 'the row in the Rue du Petit-Rocher');
});

test('paint: two crossed boxes at the Place du Tunnel, two crosses in the Avenue de l\'Élysée, bays inside the Avenue de Florimont', () => {
  assert.equal(survey.boxes.filter(([, p]) => Math.hypot(p[0] - 39.8, p[1] + 1346.7) < 0.5).length, 2);
  assert.equal(survey.noparking.find((q) => q[0] === 541578322)[1].length, 4);
  const row = survey.stalls.find((q) => q[0] === 29992436 && Math.abs(q[4] - 572.51) < 1), v = survey.ways['29992436'];
  assert.equal((row.length - 4) / 3, 12);
  for (let i = 0; i < v.length; i += 5) if (v[i] > 2920 && v[i] <= 3240) assert.ok(v[i + 1] >= 600, `the kerb ${v[i + 1]} cm left at ${v[i] / 10} m stands in the bays`);
});

test('the playground of the Place de la Navigation has its blue floor, the Place des Saugettes its grate', () => {
  const list = read('pipeline/cover/install.mjs');
  for (const f of ['navigation', 'saugettes']) assert.ok(list.includes(`'${f}.json'`), f);
  assert.ok(json('pipeline/cover/navigation.json').pieces.some(({ rgb: [r, , b] }) => b > r + 60), 'blue');
});

test('three red parasols on the Place des Saugettes', () => {
  assert.equal(json('public/data/venues/venues.json').parasols.filter((p) => Math.hypot(p[0] + 306.6, p[1] + 196.5) < 4.5).length, 3);
});

test('Olympic Museum: tables under both sails, on the terrace at 399.5 m', () => {
  const up = json('public/data/venues/venues.json').seats.filter((q) => q.at(-1) === 399.5);
  assert.ok(up.filter((q) => q[0] < -10).length >= 4 && up.filter((q) => q[0] > -5).length >= 6, `${up.length}`);
});

test('posters hang on the wall of the passage, one beside the other; the blue board has all its letters', () => {
  const s = sheets(POSTERS['tunnel-riponne']), big = s.filter((q) => q.out < 0.015);
  assert.ok(big.length > 25);
  for (const q of s) assert.ok(q.s1 > q.s0 && q.y1 > q.y0 && q.y1 < 2.9 && q.s0 > 0.5);
  for (const [i, a] of big.entries()) for (const b of big.slice(i + 1)) assert.ok(a.s1 <= b.s0 || b.s1 <= a.s0 || a.y1 <= b.y0 || b.y1 <= a.y0);
  for (const c of 'VallorbeCentreNeuchâtelLeMont') assert.ok(letters.includes(c), c);
});

test('no colour of the park models is given twice: the later one painted the climbing frame orange', async () => {
  const seen = new Map(), dir = new URL('../src/world/props/', import.meta.url);
  for (const f of fs.readdirSync(dir).filter((n) => /^(park-models|quay-models|gate-models|tunnel-models|street-models|ring-models|spot-models|statues|sport-models)\.js$/.test(n))) {
    for (const [name, m] of Object.entries(await import(new URL(f, dir)))) if (/_MATERIALS$/.test(name) && name !== 'PARK_MATERIALS') for (const k of Object.keys(m)) {
      assert.ok(!seen.has(k) || seen.get(k) === name, `${k}: ${seen.get(k)} and ${name}`);
      seen.set(k, name);
    }
  }
  assert.ok(seen.size > 40);
});

test('Pathé Flon: dark stone and poster cases below, milky glass above', async () => {
  const src = read('src/world/hero-flon/models.js'), { PATHE } = await import('../src/world/hero-flon/models.js');
  assert.ok(PATHE.stone && PATHE.cases, 'stone and cases');
  assert.ok(/milkTop/.test(src));
});
