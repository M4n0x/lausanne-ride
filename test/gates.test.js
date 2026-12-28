// Gates of garages, plain walls under gardens and ground floors set by hand (wave 19, reports 27, 28, 7, 11).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseShopfronts } from '../src/world/buildings/shopfronts.js';
import { gateGeometry } from '../src/world/buildings/portals.js';
import { wallProbe } from '../pipeline/buildings/wall_probe.mjs';
import { groundFronts } from '../tools/ground-fronts.mjs';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));
const raw = zlib.gunzipSync(fs.readFileSync(new URL('../public/data/buildings/shopfronts.bin.gz', import.meta.url)));
const panels = parseShopfronts(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
const front = await wallProbe(), rows = (await groundFronts()).filter((r) => r[12] === 1);   // walls with windows
const mid = (g) => [(g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2];
const near = (x, z, r) => panels.gates.filter((g) => Math.hypot(mid(g)[0] - x, mid(g)[1] - z) < r);

// the walls round the gardens on garages (terrain/tops.json) are drawn by the walls layer: is there one here that covers the whole gate?
const gardenWalls = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/walls/walls.json.gz', import.meta.url)))).walls
  .filter((w) => String(w.id).startsWith('top-')).flatMap((w) => Array.from({ length: w.p.length / 4 - 1 }, (_, i) => w.p.slice(4 * i, 4 * i + 8)));
const onGardenWall = (g, x, z, nx, nz) => gardenWalls.some(([ax, az, al, ah, bx, bz, bl, bh]) => {
  const ux = bx - ax, uz = bz - az, det = nx * uz - nz * ux;
  if (Math.abs(det) < 0.9 * Math.hypot(ux, uz)) return false;
  const d = ((ax - x) * uz - (az - z) * ux) / det, u = ((ax - x) * nz - (az - z) * nx) / det;
  return Math.abs(d) <= 0.15 && u >= 0 && u <= 1 && al + (bl - al) * u < Math.min(g.y0, g.y1) && ah + (bh - ah) * u > g.top;
});

test('gates: they stand on a wall, not in a shop window', () => {
  assert.ok(panels.gates.length > 150, `${panels.gates.length} gates`);
  const loose = panels.gates.filter((g) => {
    const L = Math.hypot(g.x1 - g.x0, g.z1 - g.z0), [x, z] = mid(g), nx = (g.z1 - g.z0) / L, nz = -(g.x1 - g.x0) / L, d = front(x, Math.max(g.y0, g.y1) + 1.2, z, nx, nz);
    return (d === null || Math.abs(d) > 0.15) && !onGardenWall(g, x, z, nx, nz);
  });
  assert.equal(loose.length, 0, `off the wall: ${loose.slice(0, 5).map((g) => mid(g).map(Math.round))}`);
  const shop = panels.gates.filter((g) => {
    const [x, z] = mid(g);
    for (let i = 0; i < panels.n; i++) {
      const [a, b, c, d] = panels.f.subarray(7 * i, 7 * i + 4), l = Math.hypot(c - a, d - b), u = ((x - a) * (c - a) + (z - b) * (d - b)) / l;
      if (u > 0 && u < l && Math.abs((x - a) * (d - b) - (z - b) * (c - a)) / l < 0.5) return true;
    }
    return false;
  });
  assert.equal(shop.length, 0);
});

test('gates: every face looks the way its normal says', () => {
  const g = gateGeometry([0, 8, 9].map((look) => ({ x0: 0, z0: 0, x1: 3, z1: 4, y0: 0, y1: 0.2, top: 2.6, look })));
  const p = g.position, n = g.normal;
  for (let i = 0; i < p.length; i += 9) {
    const u = [0, 1, 2].map((k) => p[i + 3 + k] - p[i + k]), v = [0, 1, 2].map((k) => p[i + 6 + k] - p[i + k]);
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(c[0] * n[i] + c[1] * n[i + 1] + c[2] * n[i + 2] > 0, `triangle ${i / 9}`);
  }
});

test('garages under a garden: plain walls, a gate where the drive ends (report 28)', () => {
  const { fronts } = json('pipeline/buildings/garden_fronts.json');
  assert.ok(fronts.length > 100);
  let all = 0, windows = 0;
  for (const { l: [x0, z0, x1, z1], y } of fronts) {
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
    all += L;
    for (const [, a, b, c, d, , , , top] of rows) {
      const off = (px, pz) => Math.abs((px - x0) * uz - (pz - z0) * ux), s = [a, c].map((px, k) => (px - x0) * ux + ([b, d][k] - z0) * uz);
      if (Math.max(off(a, b), off(c, d)) < 0.4 && top < y + 1) windows += Math.max(0, Math.min(L, Math.max(...s)) - Math.max(0, Math.min(...s)));
    }
  }
  assert.ok(windows < 0.03 * all, `${Math.round(windows)} of ${Math.round(all)} m have windows`);
  assert.equal(near(-595.8, -946.6, 1.5).length, 1);
});

test('Rue de Genève: the loading bay is open, with a gate at its back (report 27)', () => {
  const n = [-0.771, 0.636], d = front(-562.1, 481.2, -931.2, ...n);
  assert.ok(d === null || d < -1, `wall at ${d}`);
  assert.ok(near(-560.5, -932.5, 4).length === 1);
});

test('ground floors set by hand: Pyxis and Vieux-Lausanne (reports 7 and 11)', () => {
  const { plain, doors, no_window: none } = json('pipeline/buildings/ground_hand.json');
  for (const g of doors) assert.ok(near((g.l[0] + g.l[2]) / 2, (g.l[1] + g.l[3]) / 2, 0.8).some((q) => q.look === g.look), g.why);
  for (const { l: [x0, z0, x1, z1], why } of plain) {            // (ground-fronts lists walls with windows that reach the ground)
    const L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L, on = (x, z) => Math.abs((x - x0) * uz - (z - z0) * ux) < 0.3
      && (x - x0) * ux + (z - z0) * uz > -0.1 && (x - x0) * ux + (z - z0) * uz < L + 0.1;
    assert.equal(rows.filter(([, a, b, c, d]) => on(a, b) && on(c, d)).length, 0, why);
  }
  for (let i = 0; i < panels.n; i++) for (const h of none) assert.ok(Math.hypot(panels.f[7 * i] - h.at[0], panels.f[7 * i + 1] - h.at[1]) > 6, h.name);
});


test('no gate in front of the doors a model draws (`no_gate`: the entrance hall of the Piscine de Montchoisi)', () => {
  const { no_gate: list } = json('pipeline/buildings/ground_hand.json');
  assert.ok(list.some((g) => /Montchoisi/.test(g.why)));
  for (const { at: [x, z], why } of list) assert.equal(near(x, z, 3).length, 0, why);
});
