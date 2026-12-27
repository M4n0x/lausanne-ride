// Avenue de Rhodanie 2 with the Migros shop and Place de la Navigation 16-18 (w19, report 134): heights and corners as read from the 2025 laser survey once, every sign on the wall it belongs to,
// the pavement free. Budgets, holes in the walls and ways through the models: test/hero-known.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { Builder, rgb } from '../src/world/hero-palud/geom.js';
import { buildRhodanie2, rhPiece, rhPoint, rhBay, rhWing, rhLength, RH } from '../src/world/hero-palud/rhodanie2.js';
import { buildNavigation16, nvFrame, nvTerraceWall, NV } from '../src/world/hero-palud/navigation16.js';

const hf = await Heightfield.load(), world = new CollisionWorld(hf);
for (const m of ['buildings', 'hero-palud']) await (await import(`../src/world/${m}/colliders.js`)).registerColliders(world, { assets, heightfield: hf, config: {} });
const tris = (f, lod) => { const B = new Builder(); f(B, { lod }); return Object.entries(B.parts).flatMap(([m, { pos: P, col: C }]) => Array.from({ length: P.length / 9 }, (_, i) => ({ m, col: [...C.slice(9 * i, 9 * i + 3)], v: [0, 3, 6].map((k) => P.slice(9 * i + k, 9 * i + k + 3)) }))); };
const R = tris(buildRhodanie2, 'near'), N = tris(buildNavigation16, 'near'), places = JSON.parse(fs.readFileSync(new URL('../pipeline/signs/places.json', import.meta.url))).places;
/** First face a look along `d` (flat) from p meets: distance, or Infinity. */
function look(T, p, d, far = 30) {
  let best = Infinity;
  for (const { v: [a, b, c] } of T) {
    const e = [0, 1, 2].map((k) => b[k] - a[k]), f = [0, 1, 2].map((k) => c[k] - a[k]), h = [-d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1]], q = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(q) < 1e-9) continue;
    const s = [0, 1, 2].map((k) => p[k] - a[k]), u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / q; if (u < -1e-6 || u > 1 + 1e-6) continue;
    const g = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], w = (d[0] * g[0] + d[2] * g[2]) / q; if (w < -1e-6 || u + w > 1 + 1e-6) continue;
    const t = (f[0] * g[0] + f[1] * g[1] + f[2] * g[2]) / q; if (t > 0 && t < Math.min(best, far)) best = t;
  }
  return best;
}
const near = (a, b, e, t) => assert.ok(Math.abs(a - b) < e, `${t}: ${a.toFixed(2)} for ${b}`);

test('the round front follows the roof edge of the laser survey', () => {
  // roof edge: x, z
  for (const [x, z] of [[-730.63, 683], [-731.35, 679], [-732.09, 675], [-715.3, 692.95], [-711.1, 693.7], [-707, 693.35], [-703.2, 692.1], [-699.7, 689.8], [-696.7, 686.5], [-694.57, 683.5]]) {
    let d = Infinity; for (let s = -14; s <= rhLength; s += 0.05) { const p = rhPoint(s); d = Math.min(d, Math.hypot(p[0] - x, p[1] - z)); } assert.ok(d < 0.3, `${x}, ${z}: ${d.toFixed(2)} m off`);
  }
});
test('Avenue de Rhodanie 2: piers in pairs with a slit every 5.5 m, dark glass set back, the shop windows open at the foot', () => {
  const at = (s, y, c = 1.5) => { const [F] = rhPiece(s, s + 0.02), p = F(0, y, c); return look(R, p, F.dir(0, 0, -1)) - c; };   // how far behind the line of the walls
  for (const s of [1.2, 6.7, 12.2, 17.7, 23.2, 28.7, 34.2, 39.7]) { assert.ok(at(s, 384.2) > 0.15 && at(s, 384.2) < 0.4, `slit at ${s}: ${at(s, 384.2)}`); assert.ok(at(s, 381.5) > 0.3, `low slit at ${s}`); for (const e of [-0.62, 0.62]) for (const y of [381.5, 384.2]) assert.ok(Math.abs(at(s + e, y)) < 0.06, `pier at ${s + e}, ${y}: ${at(s + e, y)}`); }
  for (const g of [0, 1, 2, 3, 4, 5, 6]) { const s = rhBay(g) + 0.3; assert.ok(at(s, 376.9) > 0.7, `ground floor of bay ${g}: ${at(s, 376.9)}`); assert.ok(at(s, 384.2) > 0.2, `window of bay ${g}`); assert.ok(at(s, 383.1) < 0.06, `stone under the top floor, bay ${g}`); }
});
const NF = nvFrame(), front = (u, y) => 9 - look(N, NF(u, y, 9), NF.dir(0, 0, -1)), west = (c, y) => look(N, NF(-12, y, c), NF.dir(1, 0, 0)) - 12;
test('Place de la Navigation 16-18: the balconies end where the laser has them, 3 m apart, the windows 1.8 m behind', () => {
  for (const y of [381.85, 384.95, 387.95, 390.95, 393.95]) { for (const u of [1, 8, 15, 23]) near(front(u, y), 0, 0.3, `edge at ${u}, ${y}`); for (const c of [-1, -6, -12, -20]) near(west(c, y), 0.0868 * c, 0.3, `west edge at ${c}, ${y}`); }
  for (const y of [383.5, 386.5, 389.5, 392.5]) { near(front(12.2, y), -1.75, 0.3, `windows, ${y}`); near(west(-8.1, y), -0.7 + 1.85, 0.3, `windows to the west, ${y}`); }
  // corners (laser): of the slabs at the crossing and at the east end, of the low shops
  for (const [u, c, x, z] of [[0, 0, -685.9, 716.9], [24.9, 0, -665.4, 731.1], [41.5, 2.15, -653.1, 742.4]]) { const p = NF(u, 0, c); assert.ok(Math.hypot(p[0] - x, p[2] - z) < 0.3, `${x}, ${z}: ${p}`); }
  near(front(5, 379.2), 1.55, 0.3, 'dark band over the shops'); near(front(30, 379.2), 2, 0.3, 'band of the low shops'); assert.ok(front(5, 377.8) < 0.1, 'shop front under the band');
});
test('every sign is where the photos have it, on the front or the board made for it', () => {
  const F = (s, c = 0) => { const [Q, L] = rhPiece(s - 0.1, s + 0.1), p = Q(L / 2, 0, c); return [p[0], p[2]]; }, W = rhWing(), wing = (u) => { const p = W[0](W[1] + u, 0, 0.1); return [p[0], p[2]]; }, V = (u, c) => { const p = NF(u, 0, c); return [p[0], p[2]]; };
  const want = [ // place, text, where, height
    ['migros-ouchy', 'M', F(12.8, 0.7), 379.1], ['migros-ouchy', 'MIGROS', F(8.5), 385.6], ['migros-ouchy', 'PARTENAIRE', F(10.4), 385.6], ['migros-ouchy', 'MIGROS', F(14.3), 379], ['migros-ouchy', 'PARTENAIRE', F(15.6), 379],
    ['capitale-olympique-ouchy', 'LAUSANNE', F(4), 385.6], ['capitale-olympique-ouchy', 'LAUSANNE', F(9.5), 379], ['lausanne-region-ouchy', 'RÉGION', F(15), 385.4], ['swixim-ouchy', 'swixim', wing(-3.9), 379.9],
    ['boillat-ouchy', 'CHRISTIAN BOILLAT', V(3, 1.6), 379.2], ['boillat-ouchy', 'CONFISERIE TEA-ROOM', V(8.7, 1.6), 379.2], ['change-migros-ouchy', 'change', V(14.4, 1.6), 379.2], ['rytz-ouchy', 'RYTZ & CIE S. A.', V(29.5, 2.15), 379.1], ['spgi-ouchy', 'SPGI', V(40.5, 2.15), 379.1],
  ];
  for (const [id, text, [x, z], y] of want) { const L = places.find((p) => p.id === id)?.signs.filter((s) => s.text === text) ?? []; assert.ok(L.some((s) => Math.hypot(s.at[0] - x, s.at[1] - z, s.abs - y) < 1), `${id}: ${text}: ${JSON.stringify(L.map((s) => [...s.at, s.abs]))}`); }
  // nothing hangs in the air or inside a wall: 5 cm at most to the face behind the letters (the M stands out from its pier)
  for (const p of places.filter((q) => want.some(([id]) => id === q.id))) for (const s of p.signs) { if (s.text === 'M') continue; const h = (s.at[2] * Math.PI) / 180, d = [Math.sin(h), 0, -Math.cos(h)], T = s.at[1] > 700 ? N : R, y = s.abs + 0.03, t = look(T, [s.at[0] + d[0] * 2, y, s.at[1] + d[2] * 2], [-d[0], 0, -d[2]]) - 2; assert.ok(Math.abs(t) < 0.05, `${p.id}: ${s.text}: ${t.toFixed(3)} m to the wall`); }
  const post = places.find((p) => p.id === 'poste-ouchy').signs; assert.equal(post.length, 1); assert.ok(post[0].w <= 1.2, 'the post is a counter in the shop: one small sign');
});
test('the clock hangs beside the M, one pier further west', () => {
  const same = (c, k) => c.every((x, i) => Math.abs(x - rgb(k)[i]) < 1e-6), P = R.filter(({ m, col }) => m === 'paint' && same(col, '#17181a')).flatMap(({ v }) => v), m = [0, 1, 2].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length), [F, L] = rhPiece(7.2, 7.4), p = F(L / 2, 379.2, 0.75);
  assert.ok(Math.hypot(...m.map((x, k) => x - p[k])) < 0.3, `${m}`); assert.ok(RH.m.s - RH.clock.s > 5 && RH.m.s - RH.clock.s < 6);
});
test('the pavement before both houses is free, the terrace has its wall and its two gates', () => {
  const hit = (F, u, c) => { const p = F(u, 0, c); return world.collide(p[0], p[2], 0.3, world.groundAt(p[0], p[2], 377).y).hit; };
  for (let s = 1; s < rhLength - 2; s += 0.5) { const [F] = rhPiece(s, s + 0.02); assert.equal(hit(F, 0, 1.2), false, `pavement at ${s}`); }
  for (let u = 11; u < 41; u += 0.5) assert.equal(hit(NF, u, 2.9), false, `pavement before the shops at ${u}`);
  for (const u of [3, 5, 7, 9.8]) assert.ok(hit(NF, u, NV.terrace.c + 0.1), `terrace wall at ${u}`); assert.equal(hit(NF, 8.8, NV.terrace.c + 0.1), false, 'gate'); assert.ok(nvTerraceWall().some((w) => w[4]) && nvTerraceWall().some((w) => !w[4]), 'half of it rubble stone');
});
test('from afar: the same outlines', () => {
  const r = tris(buildRhodanie2, 'far'), n = tris(buildNavigation16, 'far'); for (const s of [0.4, 14, 26, 38]) { const [F] = rhPiece(s, s + 0.02); near(look(r, F(0, 383.1, 6), F.dir(0, 0, -1)), 6, 0.35, `front at ${s}`); }
  for (const y of [381.85, 387.95, 393.95]) near(9 - look(n, NF(12, y, 9), NF.dir(0, 0, -1)), 0, 0.3, `edge at ${y}`);
});
