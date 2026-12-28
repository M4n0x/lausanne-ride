// The black and yellow posts on the refuges (w20u): street photos of 2024 and the laser points of 2025 (pipeline/props/refuge_posts.json).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parseProps } from '../src/world/props/format.js';
import { buildModel } from '../src/world/props/geometry.js';
import { loadWorld } from '../src/robot/load-world.js';
import { aside } from '../src/robot/graph.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const known = json('pipeline/props/refuge_posts.json').posts, posts = parseProps(json('public/data/props/props.json')).refugeposts;
const { world } = await loadWorld();

test('refuges have their posts where a photo or the laser shows one', () => {
  assert.ok(posts.length >= 250, `${posts.length} posts`);
  const bare = known.filter(([x, z]) => !posts.some((p) => Math.hypot(p.x - x, p.z - z) < 0.15));
  assert.ok(bare.length <= 0.12 * known.length, `${bare.length} of ${known.length} missing (a mast or sign of the map stands there)`);
});

test('every post stands on a traffic island, not in the road', () => {
  const at = json('public/data/roads/render.json').islands.map(([x, z, ux, uz, wide, long, own, ring]) => { const a = own ? 0 : long / 2; return { x: x + ux * a, z: z + uz * a, ux, uz, wide, long, ring }; });
  const on = (p) => at.some((r) => {
    if (r.ring) { let c = false; const q = r.ring; for (let i = 0, j = q.length - 2; i < q.length; j = i, i += 2) if (q[i + 1] > p.z !== q[j + 1] > p.z && p.x < ((q[j] - q[i]) * (p.z - q[i + 1])) / (q[j + 1] - q[i + 1]) + q[i]) c = !c; return c; }
    const dx = p.x - r.x, dz = p.z - r.z; return Math.abs(dx * r.ux + dz * r.uz) < r.long / 2 + 0.05 && Math.abs(dz * r.ux - dx * r.uz) < r.wide / 2 + 0.05;
  });
  const off = posts.filter((p) => !on(p));
  assert.deepEqual(off.slice(0, 5).map((p) => [p.x, p.z]), [], `${off.length} beside the islands`);
});

test('a rider runs into them, and they look like posts: black with yellow bands, a metre high', () => {
  const solid = new Set();
  for (const c of world.circles ?? []) solid.add(`${c.x.toFixed(1)},${c.z.toFixed(1)}`);
  const free = posts.filter((p) => !solid.has(`${p.x.toFixed(1)},${p.z.toFixed(1)}`)); assert.ok(solid.size > 0 && free.length === 0, `${free.length} one rides through`);
  const g = buildModel('refugePost', false), p = g.attributes.position, c = g.attributes.color; let high = 0, wide = 0, yellow = 0, black = 0;
  for (let i = 0; i < p.count; i++) {
    high = Math.max(high, p.getY(i)); wide = Math.max(wide, Math.hypot(p.getX(i), p.getZ(i)));
    if (c.getX(i) > 0.4 && c.getZ(i) < 0.3 * c.getX(i)) yellow++; else if (c.getX(i) < 0.1) black++;
  }
  assert.ok(high > 0.9 && high < 1.2 && wide < 0.15, `${high.toFixed(2)} m high, ${wide.toFixed(2)} m thick`);
  assert.ok(yellow > 20 && black > 20, `${yellow} yellow and ${black} black corners`);
});

test('the robot rides round them: a street\'s line that runs through a refuge leads past its post on the right', () => {
  const roads = json('public/data/roads/roads.json'); let n = 0; const hit = [];
  for (const w of roads.ways) {
    if (!['primary', 'secondary', 'tertiary', 'residential'].includes(w.kind) || w.tunnel || w.bridge || w.area) continue;
    const P = []; for (let i = 0; i + 3 < w.pts.length; i += 2) { const [a, b, c, d] = w.pts.slice(i, i + 4), k = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 0.5)); for (let j = i ? 1 : 0; j <= k; j++) P.push({ x: a + ((c - a) * j) / k, z: b + ((d - b) * j) / k }); }
    if (!posts.some((p) => P.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.35))) continue;
    n++; const R = aside(P, world); if (posts.some((p) => R.slice(4, -4).some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 0.5))) hit.push(w.name ?? w.id);
  }
  assert.ok(n > 40, `${n} such streets`); assert.ok(hit.length <= 0.05 * n, `${hit.length} of ${n}: ${hit.slice(0, 6)}`);
});
