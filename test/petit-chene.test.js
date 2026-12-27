// The Rue du Petit-Chêne as it is (w19, report 126: "a famous road ... it looks a bit empty"): the shops people know have their sign at their own door, no long blank
// ground floors, houses that differ, terraces that leave the bike its way, and the street rides from the station to Saint-François and back.
// Places of the shops: OpenStreetMap of 22 December 2026, written down here. Reads public/data and pipeline/signs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { buildBas, buildMitte, buildHaut, pcRuns, BAYS } from '../src/world/hero-palud/petit-chene.js';
import { parseSigns } from '../src/world/signs/format.js';
import { parseVenues } from '../src/world/venues/format.js';

const PARTS = { bas: buildBas, mitte: buildMitte, haut: buildHaut }, near = {}, far = {};
for (const [k, f] of Object.entries(PARTS)) { f(near[k] = new Builder(), { lod: 'near' }); f(far[k] = new Builder(), { lod: 'far' }); }
const read = (f) => fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)), json = (f) => JSON.parse(read(f));
const { shopfronts } = json('signs/shopfronts.json'), signs = parseSigns(zlib.gunzipSync(read('signs/signs.bin.gz'))), venues = parseVenues(json('venues/venues.json'));
const byHand = ['venues', 'places'].flatMap((f) => JSON.parse(fs.readFileSync(new URL(`../pipeline/signs/${f}.json`, import.meta.url)))[f]);
const ways = json('roads/roads.json').ways;
const seg = (x, z, [a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L || 1))); return { d: Math.hypot(a[0] + t * dx - x, a[1] + t * dz - z), u: t * L, p: [a[0] + t * dx, a[1] + t * dz], L }; };
const RUNS = Object.keys(PARTS).flatMap((k) => pcRuns(k).map((r) => ({ part: k, key: r[5], line: [r[0], r[1]] })));

const SHOPS = [["McDonald's", -353, -377], ['Vasano', -358, -388], ['Sun Store', -383, -390], ['Subway', -377, -402], ['Chez Xu', -331, -420], ['Bagel Shop', -324, -431], ['Pathé Galeries', -301, -440], ['Istanbul Kebab', -346, -441],
  ['GMT Exchange', -318, -441], ["Eva's Sandwich House", -296, -446], ['La Mamma Osteria', -296, -475], ['Le 20', -255, -473], ['Geny', -228, -486], ['Ordinary Man – Coffee – Food – Art', -244, -494], ["Beef'Or", -226, -505], ['Domani Pizza', -181, -517],
  ['Song', -195, -519], ['Tam Kebab', -187, -525], ['Ice Cream Corner', -172, -542], ["Cuppin's", -175, -543], ['La Bavaria', -157, -565], ['Five Guys', -154, -619]];
test('Rue du Petit-Chêne: every known shop has its sign within 6 m of its own front', () => {
  const missing = [];
  for (const [name, x, z] of SHOPS) {
    // the point on the map often lies in the depth of the house: its front is the nearest wall with a shop or a drawn front
    const fronts = [...RUNS.map((r) => r.line), ...shopfronts.map((s) => [[s.x0, s.z0], [s.x1, s.z1]])], door = fronts.map((l) => seg(x, z, l)).sort((a, b) => a.d - b.d)[0];
    const at = [[x, z], door.p], close = (l) => Math.min(...at.map((q) => seg(...q, l).d)) < 6;
    const slot = shopfronts.some((s) => s.name === name && close([[s.x0, s.z0], [s.x1, s.z1]]));
    const hung = byHand.filter((v) => v.name === name).flatMap((v) => v.signs ?? []).some((q) => { const out = q.blade ? 0.5 : 0, hd = q.at[2] * Math.PI / 180, a = q.at[0] + Math.sin(hd) * out, b = q.at[1] - Math.cos(hd) * out; /* a projecting sign hangs 0.45 to 0.55 m out from `at` */ if (!close([[a, b], [a, b]])) return false; // … and the sign is really in the data, with its letters or its logo
      return Array.from({ length: signs.n }, (_, i) => i).some((i) => Math.hypot(signs.x[i] - a, signs.z[i] - b) < 0.3 && Array.from({ length: signs.count[i] }, (_, k) => signs.first[i] + k).some((e) => signs.type[e] >= 8 || signs.num[e] >= (q.text ?? '').replace(/ /g, '').length && signs.type[e] >= 4)); });
    if (!slot && !hung) missing.push(name);
  }
  assert.deepEqual(missing.filter((n) => n !== 'Pathé Galeries'), []);
  // the cinema: the model writes its name under the canopy at the cut corner, 10 m from the point on the map, before its own doors
  assert.ok(BAYS.bas.some(([a, b, c, d, kind]) => kind === 'door' && Math.hypot((a + c) / 2 + 304.3, (b + d) / 2 + 452.4) < 1), 'entrance of the cinema');
});

test('Rue du Petit-Chêne: no blank ground floor longer than 12 m, no shop twice', () => {
  const long = []; let n = 0;
  for (const part of Object.keys(PARTS)) {
    let blank = 0, last = null;
    for (const r of RUNS.filter((q) => q.part === part)) {
      const L = seg(...r.line[0], r.line).L, open = [];
      if (last && Math.hypot(last[0] - r.line[0][0], last[1] - r.line[0][1]) > 1.6) blank = 0;
      for (const s of [...BAYS[part].map(([a, b, c, d]) => [[a, b], [c, d]]), ...shopfronts.map((q) => [[q.x0, q.z0], [q.x1, q.z1]])]) { const a = seg(...s[0], r.line), b = seg(...s[1], r.line); if (a.d < 0.8 && b.d < 0.8 && Math.abs(a.u - b.u) > 0.4) open.push([Math.min(a.u, b.u), Math.max(a.u, b.u)]); }
      open.sort((a, b) => a[0] - b[0]); let u = 0; n += open.length;
      for (const [a, b] of [...open, [L, L]]) { blank += Math.max(0, a - u); if (blank > 12) long.push(`${r.key}: ${blank.toFixed(1)} m before ${a.toFixed(1)} of ${L.toFixed(1)}`); if (b > a) blank = 0; u = Math.max(u, b); }
      last = r.line[1];
    }
  }
  assert.deepEqual(long, []); assert.ok(n > 80, `${n} shop windows and doors`);
  const names = shopfronts.filter((s) => RUNS.some((r) => seg((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, r.line).d < 1)).map((s) => s.name.toLowerCase().normalize('NFKD').replace(/ø/g, 'o').replace(/ae/g, 'a').replace(/[^a-z]/g, ''));
  assert.equal(new Set(names).size, names.length, 'a shop has two signs');
});

test('Rue du Petit-Chêne: at least 12 different fronts', () => {
  // look of a house: the colour with the largest wall area, its pattern, how many windows per metre and the height of the wall
  const looks = new Map();
  for (const part of Object.keys(PARTS)) {
    const P = near[part].parts;
    for (const r of RUNS.filter((q) => q.part === part)) {
      const area = new Map();
      for (let t = 0; t < P.stone.pos.length / 9; t++) {
        const p = P.stone.pos.slice(9 * t, 9 * t + 9), x = (p[0] + p[3] + p[6]) / 3, z = (p[2] + p[5] + p[8]) / 3; if (seg(x, z, r.line).d > 0.25 || Math.abs(P.stone.nrm[9 * t + 1]) > 0.5) continue;
        const e = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], f = [p[6] - p[0], p[7] - p[1], p[8] - p[2]], A = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2, k = [...P.stone.col.slice(9 * t, 9 * t + 3)].map((v) => v.toFixed(2)).join() + `/${P.stone.pat[3 * t]}`;
        area.set(k, (area.get(k) ?? 0) + A);
      }
      const best = [...area].sort((a, b) => b[1] - a[1])[0]; if (best && best[1] > 8 && !looks.has(r.key)) looks.set(r.key, best[0]);
    }
  }
  assert.ok(looks.size >= 18, `${looks.size} houses`); assert.ok(new Set(looks.values()).size >= 12, `${new Set(looks.values()).size} colours and stones: ${[...looks].map((q) => q.join(' ')).join('; ')}`);
});

test('Rue du Petit-Chêne: the terraces stand on the ground, off the carriageway, and leave the bike 2 m', async () => {
  const hf = await Heightfield.load(), names = ['Chez Xu', 'Vasano', 'Subway', 'Le Jardin Thaï', 'Le 20', 'La Bavaria'], got = [], bad = [];
  const V = json('venues/venues.json').venues;
  for (const name of names) {
    const v = V.find((q) => q.name === name && q.x > -400 && q.x < -130 && q.z < -370 && q.z > -640); assert.ok(v, `${name}: no terrace`);
    const [i, n] = v.from.seats ?? [0, 0], S = venues.seats.slice(i, i + n); if (S.length) got.push(name);
    for (const s of S) {
      const h = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].map(([a, b]) => hf.getHeight(s.x + a, s.z + b)); if (s.y !== undefined || Math.max(...h) - Math.min(...h) > 0.45) bad.push(`${name}: table on a slope at ${s.x}, ${s.z}`);
      for (const w of ways) if (!w.tunnel && !w.bridge && !w.area) for (let k = 0; k + 3 < w.pts.length; k += 2) { const d = seg(s.x, s.z, [[w.pts[k], w.pts[k + 1]], [w.pts[k + 2], w.pts[k + 3]]]).d, drive = /^(residential|service|tertiary|secondary|primary|unclassified|living_street)/.test(w.kind); if (d - 0.75 < (drive ? w.width / 2 : 1)) bad.push(`${name}: ${d.toFixed(1)} m from way ${w.id}`); }
    }
  }
  assert.deepEqual(bad, []); assert.deepEqual(got, names);
  assert.ok(venues.parasols.filter((p) => p.x > -400 && p.x < -130 && p.z < -370 && p.z > -640).length >= 7, 'parasols');
});

test('Rue du Petit-Chêne: a ride up to Saint-François and down again', async () => {
  const hf = await Heightfield.load(), world = new CollisionWorld(hf);
  for (const m of ['buildings', 'walls', 'stairs', 'hero-palud', 'props', 'venues', 'trees']) { const c = await import(`../src/world/${m}/colliders.js`).catch(() => null); if (c?.registerColliders) await c.registerColliders(world, { assets, heightfield: hf, config: {} }); }
  const pts = []; for (const id of [1551305314, 1282103977, 44660098, 31480422, 47253265, 1330192748, 86932058]) { const p = ways.find((w) => w.id === id).pts, q = Array.from({ length: p.length / 2 }, (_, i) => [p[2 * i], p[2 * i + 1]]), end = pts.at(-1) ?? [-371.1, -376.1], from = q.findIndex((a) => Math.hypot(a[0] - end[0], a[1] - end[1]) < 0.3); if (id === 47253265) q.splice(2); if (from === q.length - 1 || id === 47253265) q.reverse(); pts.push(...q.slice(pts.length ? 1 : 0)); }
  assert.ok(Math.hypot(pts.at(-1)[0] + 138.8, pts.at(-1)[1] + 598.6) < 0.5, 'the line ends at Saint-François');
  for (const line of [pts, [...pts].reverse()]) {
    let y = hf.getHeight(...line[0]);
    for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / 0.2); assert.ok(L < 45, `gap at ${a}`);
      for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, g = world.groundAt(x, z, y + 0.35).y; assert.ok(Math.abs(g - y) < 0.35, `step at ${x.toFixed(1)}, ${z.toFixed(1)}`); assert.equal(world.collide(x, z, 0.35, g).hit, false, `blocked at ${x.toFixed(1)}, ${z.toFixed(1)}`); y = g; } }
  }
});

test('Rue du Petit-Chêne: budget of the whole street, lamps and boards of its own', () => {
  const V = venues.seats.filter((s) => s.x > -400 && s.x < -130 && s.z < -370 && s.z > -640).length, sum = (o) => Object.values(o).reduce((s, B) => s + B.triangles, 0);
  assert.ok(sum(near) <= 52_000, `near ${sum(near)}`); assert.ok(sum(far) <= 7000, `far ${sum(far)}`); assert.ok(V >= 20, `${V} tables`);
  const p = json('props/props.json'), L = []; for (let i = 0; i < p.lamps.length; i += 3) { const x = p.lamps[i] * p.unit, z = p.lamps[i + 1] * p.unit; if (p.lampStyle[i / 3] === 4) L.push([x, z]); }
  assert.ok(L.length >= 20, `${L.length} lamps with a flat bowl`); assert.ok([[-176.6, -531.2], [-166.6, -535.1], [-182.9, -518], [-193.3, -515.5], [-250.2, -481.4], [-299.9, -460]].every(([a, b]) => L.some(([x, z]) => Math.hypot(x - a, z - b) < 4.5)), 'the lamps on the aerial photo (they step out of the lane)');
});
