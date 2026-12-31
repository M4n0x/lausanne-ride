// The houses that stand there, at their real height: shipped buildings against the laser survey of 2025 (pipeline/buildings/laser.py, w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waySurfaces, awningRoom } from '../pipeline/buildings/headroom.mjs';
import { groundFronts } from '../tools/ground-fronts.mjs';
import fs from 'node:fs';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { pointInRing } from '../src/physics/collision.js';
import { parseFootprints, FOOTPRINTS_FILE } from '../src/world/buildings/colliders.js';
import { parseDetails } from '../src/world/buildings/details.js';
import { loadBuildings } from '../pipeline/signs/floorlines.mjs';
import { wallProbe } from '../pipeline/buildings/wall_probe.mjs';
import { drawnWalls, wallNear } from '../tools/ghost-walls.mjs';
import { inRing } from '../src/world/buildings/hide.js';
import { belairFrame } from '../src/world/hero-flon/models.js';

const laser = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/laser_2025.json', import.meta.url), 'utf8'));
const details = async () => {
  const d = parseDetails(await assets.loadBinary('buildings/details.bin.gz'));
  return Array.from({ length: d.n }, (_, i) => ({ type: d.kind[i], x: d.x[i], y: d.y[i], z: d.z[i], yaw: d.h[i], width: d.w[i] }));
};
const rings = parseFootprints(await assets.loadBinary(FOOTPRINTS_FILE));

/** Highest drawn face over each point [x, z] (NaN: none); `house`: of this house alone. */
async function roofs(points, house = null) {
  const { byId, chunks, decode } = await loadBuildings(), top = points.map(() => NaN);
  for (const [i, from, n] of house === null ? chunks.map((_, i) => [i, 0, Infinity]) : byId.get(house) ?? []) {
    const { pos, idx, o, s } = decode(chunks[i]), at = (v, k) => o[k] + pos[4 * v + k] * s;
    for (let t = 3 * from; t + 2 < Math.min(idx.length, 3 * (from + n)); t += 3) {
      const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], ax = at(a, 0), az = at(a, 2), bx = at(b, 0), bz = at(b, 2), cx = at(c, 0), cz = at(c, 2);
      const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      if (Math.abs(det) < 1e-3) continue;
      points.forEach(([x, z], i) => {
        const u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / det, v = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / det;
        if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) return;
        const y = at(a, 1) + u * (at(b, 1) - at(a, 1)) + v * (at(c, 1) - at(a, 1));
        if (!(y <= top[i])) top[i] = y;
      });
    }
  }
  return top;
}

test('laser: nothing stands where the survey of 2025 finds the ground, and no number was given away', async () => {
  // (numbers from 2754 on move when a canopy or a house is added: those by place and size, as the build finds them)
  const gone = laser.buildings.filter((r) => r.do === 'gone'), ids = new Set(gone.filter((r) => r.id < 2754).map((r) => r.id));
  assert.ok(gone.length >= 30, `${gone.length} on the list`);
  for (const r of gone) assert.ok(r.why, `${r.id} has a reason`);
  const shape = (ring) => {
    let a = 0, x = 0, z = 0;
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const c = (ring[j] - ring[0]) * (ring[i + 1] - ring[1]) - (ring[i] - ring[0]) * (ring[j + 1] - ring[1]);
      a += c / 2; x += (c * (ring[j] + ring[i] - 2 * ring[0])) / 6; z += (c * (ring[j + 1] + ring[i + 1] - 2 * ring[1])) / 6;
    }
    return [ring[0] + x / a, ring[1] + z / a, Math.abs(a)];
  };
  assert.deepEqual(rings.filter((r) => {
    const [x, z, a] = shape(r.ring);
    return ids.has(r.id) || gone.some((g) => Math.hypot(g.at[0] - x, g.at[1] - z) < 1.5 && Math.abs(a - g.area) < 0.2 * g.area);
  }).map((r) => r.id), [], 'no collider');
  const { chunks } = await loadBuildings();
  assert.deepEqual(chunks.flatMap((ch) => ch.c.bld || []).filter(([id]) => ids.has(id)), [], 'nothing drawn');
  // the Vieux-Port, where the map still had a house of 2008
  assert.ok(!rings.some((r) => pointInRing(-484.6, 918, r.ring)), 'open ground at the Vieux-Port');
  assert.ok(Number.isNaN((await roofs([[-485.1, 918.2]]))[0]));
});

test('laser: twenty known roofs are at the height of the survey, within 1.5 m', async () => {
  const K = [
    ['Eracom', -898.6, -914.7, 485.3], ['Aula des Cèdres', -978.3, 133.4, 435.7], ['Sacré-Coeur', -260.3, 415.0, 425.8],
    ['Casino de Montbenon', -679.1, -700.7, 501.8], ['Palais de justice de Montbenon', -542.6, -715.3, 514.9], ['Église de Villamont', 388.1, -475.8, 497.9],
    ['Tribunal fédéral', 778.7, -600.8, 555.2], ['Notre-Dame', -168.1, -1092.2, 531.3], ['Parlement vaudois', 99.8, -1111.0, 547.4], ['Recordon', -879.5, -1182.3, 522.7],
    // corrected in w19
    ['tower of 2019 at the northern edge', 566.0, -1507.5, 614.2], ['rebuilt, Mont-Calme', 1090.4, -1343.8, 588.6], ['rebuilt, west', -1204.6, -1121.9, 482.1],
    ['two storeys more', -1069.0, -1065.6, 488.1], ['one storey more', 1101.2, -1011.1, 580.8], ['the World Aquatics house', 652.0, -290.2, 513.8],
    ['new school', -1127.0, -615.9, 476.2], ['attic storey', -438.5, 3.2, 441.0], ['Béthusy school', 740.6, -860.8, 565.0], ['Hôpital des enfants', 592.3, -1361.9, 598.9]];
  assert.equal(K.length, 20);
  const y = await roofs(K.map(([, x, z]) => [x, z]));
  assert.deepEqual(K.map(([n, , , h], i) => [n, h, +y[i].toFixed(1)]).filter(([, h, v]) => !(Math.abs(h - v) < 1.5)), []);
});

test('laser: the missing houses stand, with a roof where the survey has it', async () => {
  const shut = laser.new.filter((r) => !r.open && r.area > 150), y = await roofs(shut.map((r) => r.at));
  assert.ok(laser.new.length > 300 && shut.length > 10, `${laser.new.length} new, ${shut.length} large`);
  const off = shut.filter((r, i) => {
    const h = r.parts.map((p) => p.y);                          // (heights at the middle of the house)
    return Number.isFinite(y[i]) && !(y[i] > Math.min(...h) - 1.5 && y[i] < Math.max(...h) + 4);
  });
  assert.deepEqual(off.map((r) => r.at), []);
  assert.ok(y.filter(Number.isFinite).length > 0.8 * shut.length, 'roofs over their middle');
});

test('laser: a room on platform 1 of the station ends below the platform roof: the survey sees only that roof', async () => {
  const [top] = await roofs([[-236.5, -271.1]], 2837);      // (over it: the roof of the station in the survey, which src/world/hero-gare/ takes away)
  assert.ok(top > 449.9 && top < 450.8, `its roof at ${top}`);
});

test('laser: a tent of the day of the flight is no roof on posts (report 131), and a carport is open', async () => {
  const parts = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/laser_parts.json', import.meta.url), 'utf8')).new, hf = await Heightfield.load();
  const middle = (r) => { const p = r.parts[0].p, n = p.length / 2; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += p[2 * i] / n; z += p[2 * i + 1] / n; } return [x, z]; };
  const gone = [...laser.new, ...parts].filter((r) => r.gone), at = gone.map(middle), y = await roofs(at);
  assert.ok(gone.length >= 8 && gone.every((r) => r.gone.length > 20), `${gone.length} tents, each with its reason`);
  assert.ok(at.some(([x, z]) => Math.hypot(x + 41, z + 634) < 3), 'the one before the church Saint-François');
  assert.deepEqual(at.filter(([x, z], i) => y[i] > hf.getHeight(x, z) + 1 && y[i] < hf.getHeight(x, z) + 5), []);
  const carport = parts.find((r) => Math.hypot(r.at[0] - 857.4, r.at[1] + 1123.3) < 1);
  assert.ok(carport.open && !rings.some((r) => pointInRing(...middle(carport), r.ring)), 'one drives under the carport');
});

test('laser: garages, sheds and kiosks have no balconies', async () => {
  const small = new Set(laser.new.filter((r) => r.area < 40 && r.h < 4 && !r.open).map((r) => `${r.at}`)), D = await details(), at = [...small].map((s) => s.split(',').map(Number));
  assert.ok(at.length > 80);
  const bad = [];
  for (const d of D) if (d.type === 0 || d.type === 2) for (const [x, z] of at) if (Math.hypot(d.x - x, d.z - z) < 2.5) bad.push([x, z]);
  assert.deepEqual(bad, []);
});

test('details: every awning hangs over the pavement before it, none on an upper floor (w19, report 20)', async () => {
  const D = await details(), hf = await Heightfield.load(), off = [];
  const decks = JSON.parse(fs.readFileSync(new URL('../public/data/roads/bridges.json', import.meta.url))).decks.flatMap((d) => d.pts ?? []);
  for (const d of D) {
    if (d.type !== 1) continue;
    const at = [-0.45, 0, 0.45].map((u) => [d.x + Math.cos(d.yaw) * u * d.width + Math.sin(d.yaw) * 1.4, d.z + Math.sin(d.yaw) * u * d.width - Math.cos(d.yaw) * 1.4]);
    const h = d.y - Math.max(...at.map(([x, z]) => hf.getHeight(x, z)));
    if (h > 2.1 && h < 5.3) continue;
    if (h > 5 && decks.some((q) => d.y - q[2] > 2.1 && d.y - q[2] < 5.3 && Math.hypot(q[0] - d.x, q[1] - d.z) < q[3] / 2 + 12)) continue;   // a street on a bridge
    off.push(`${h.toFixed(1)} m at (${d.x.toFixed(1)}, ${d.z.toFixed(1)})`);
  }
  assert.deepEqual(off, []);
});

// (w19, find 122: an awning at head height across the public stairs to the Rue de la Grotte)
test('details: no awning hangs lower than 2.4 m over a stair or a way', async () => {
  const D = await details(), hf = await Heightfield.load(), low = [];
  const json = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url)));
  const at = waySurfaces(json('roads/roads.json').ways, json('stairs/stairs.json').flights, (x, y, z) => hf.getHeight(x, z));
  for (const d of D) if (d.type === 1 && awningRoom(at, d.x, d.y, d.z, d.yaw, d.width) < 2.39) low.push([+d.x.toFixed(1), +d.z.toFixed(1)]);
  assert.equal(low.length, 0, `${low.length} awnings, first ${JSON.stringify(low.slice(0, 8))}`);
});

test('details: every awning has a wall right behind it over its whole width (w19, Place de l\'Europe)', async () => {
  const front = await wallProbe(), D = await details(), loose = [];
  let n = 0;
  for (const d of D) {
    if (d.type !== 1) continue;
    n++;
    const nx = Math.sin(d.yaw), nz = -Math.cos(d.yaw);
    const v = [-0.45, 0, 0.45].map((u) => front(d.x - nz * u * d.width, d.y - 0.1, d.z + nx * u * d.width, nx, nz));
    if (v.some((q) => q === null || q < -0.35)) loose.push([+d.x.toFixed(1), +d.z.toFixed(1)]);
  }
  assert.ok(n > 1500, `${n} awnings`);
  assert.deepEqual(loose, []);
});

// (w19, report 27: only in the bays of a shop, 5,300 before. w28: a front on a street photo has the awnings of the photo, looks.test.js: they are not in this count)
test('details: more than half of the shop fronts that no photo shows have an awning', async () => {
  const D = (await details()).filter((d) => d.type === 1), on = (x, z, [x0, z0, x1, z1]) => {
    const l = Math.hypot(x1 - x0, z1 - z0), tx = (x1 - x0) / l, tz = (z1 - z0) / l, u = (x - x0) * tx + (z - z0) * tz;
    return u > -0.2 && u < l + 0.2 && Math.abs((x - x0) * tz - (z - z0) * tx) < 0.8;
  };
  const seen = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/looks.json', import.meta.url))).fronts.map((r) => r.line.flat());
  const shops = (await groundFronts()).filter(([, x0, z0, x1, z1, shop]) => shop && Math.hypot(x1 - x0, z1 - z0) >= 4 && !seen.some((l) => on((x0 + x1) / 2, (z0 + z1) / 2, l)));
  const with_ = shops.filter(([, ...l]) => D.some((d) => on(d.x, d.z, l)));
  assert.ok(shops.length > 800, `${shops.length} shop fronts`);
  assert.ok(with_.length > 0.55 * shops.length, `${with_.length} of ${shops.length} shop fronts have an awning`);
});

/** Triangles of a building: [[x, y, z] x 3]. */
async function trianglesOf(id) {
  const { byId, chunks, decode } = await loadBuildings(), out = [];
  for (const [i, s0, n] of byId.get(id) ?? []) {
    const { pos, idx, o, s } = decode(chunks[i]);
    for (let t = s0; t < s0 + n; t++) out.push([0, 1, 2].map((j) => [0, 1, 2].map((k) => o[k] + pos[4 * idx[3 * t + j] + k] * s)));
  }
  return out;
}

test('open sides: a wall closes the holes between two houses or two parts of one (w19, report 26)', async () => {
  const grid = await drawnWalls();
  const at = [[155.7, 498, -704.6], [392.2, 544, -754.0], [213.5, 505, -713.2], [-155.6, 495, -806.1], [334.3, 455, 60.4]];
  assert.deepEqual(at.filter(([x, y, z]) => !(wallNear(grid, x, y, z) < 0.15)), []);
  // Rue de Geneve: the model of the Tour Bel-Air hid the return wall of the house beside it
  const { belair } = JSON.parse(fs.readFileSync(new URL('../public/data/hero-flon/flon.json', import.meta.url), 'utf8'));
  const ring = belair.hide.flatMap((v) => belairFrame(belair).xz(...v));
  const side = (await trianglesOf(742)).filter((t) => t.every(([x, , z]) => Math.hypot(x + 460.7, z + 878.6) < 0.8)
    && Math.max(...t.map((p) => p[2])) - Math.min(...t.map((p) => p[2])) > 0.3);
  assert.ok(side.length >= 2, `${side.length} triangles`);
  assert.equal(side.filter((t) => inRing((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3, ring)).length, 0);
});

test('eaves of a low wing do not run across the taller front behind it (w19, Avenue de Florimont)', async () => {
  let bar = 0;                                                  // m2 of it left
  for (const t of await trianglesOf(1495)) {
    const [a, b, c] = t, u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3);
    if (Math.abs(n[1]) > 0.5 * Math.hypot(...n) && m[1] > 489 && m[1] < 490.8 && Math.hypot(m[0] - 281.6, m[2] + 232.9) < 1.2) bar += Math.hypot(...n) / 2;
  }
  assert.ok(bar < 0.3, `${bar.toFixed(2)} m2`);
});

test('the numbers of laser_2025.json mean the houses they were given to (w19: wings that came or went with the ground moved them)', async () => {
  const footprintsFile = await assets.loadBinary(FOOTPRINTS_FILE);
  const list = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/laser_2025.json', import.meta.url), 'utf8')).buildings.filter((r) => r.do === 'model' || r.do === 'lift');
  const at = new Map();
  for (const f of parseFootprints(footprintsFile)) {
    for (let i = 0; i < f.ring.length; i += 2) (at.get(f.id) ?? at.set(f.id, []).get(f.id)).push([f.ring[i], f.ring[i + 1]]);
  }
  let seen = 0;
  for (const r of list) {
    const P = at.get(r.id);
    if (!P) continue;                         // (a hero stands there, or it has no collider)
    seen++;
    const d = Math.min(...P.map(([x, z]) => Math.hypot(x - r.at[0], z - r.at[1])));
    assert.ok(d < 45 + Math.sqrt(r.area), `house ${r.id} is ${d.toFixed(0)} m from ${r.at}`);
  }
  assert.ok(seen > 100, `${seen} houses looked at`);
});

test('built since the laser flight: four houses of the register stand, with walls to run into and a roof at the height written down', async () => {
  const hand = JSON.parse(fs.readFileSync(new URL('../pipeline/buildings/laser_hand.json', import.meta.url), 'utf8')).new, known = [...hand, ...laser.buildings.filter((r) => r.do === 'model')];
  const houses = [['Chemin des Allières 5bis', 991, -1172.5], ['Collège de Béthusy', 664, -798], ["Collège de l'Elysée", -219, 572], ['Collège Champittet', 624.5, 667.8]];
  const tops = await roofs(houses.map(([, x, z]) => [x, z]));
  houses.forEach(([name, x, z], i) => {
    const r = known.find((h) => Math.hypot(h.at[0] - x, h.at[1] - z) < 1.5 && /GUESSED/.test(h.why));
    assert.ok(r, `${name} is on the list, with what is guessed named`);
    assert.equal(rings.filter((g) => pointInRing(x, z, g.ring)).length, 1, `${name}: one collider`);
    assert.ok(Math.abs(tops[i] - r.parts[0].y) < 0.6, `${name}: roof ${tops[i]}, written down ${r.parts[0].y}`);
  });
});
