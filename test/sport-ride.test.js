// Sports grounds (w19): one never rides through a net, a goal, the post of a hoop or the skate ramp, and still gets on and off every open ground.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PARK, parkPoint } from '../src/world/props/parks.js';
import { loadWorld } from '../src/robot/load-world.js';

const json = (f) => JSON.parse(fs.readFileSync(new URL(`../${f}`, import.meta.url)));
const { things } = json('pipeline/props/sport.json'), { pitches } = json('public/data/terrain/pitches.json'), { world, heightfield } = await loadWorld();
const R = 0.35, hit = (x, z) => world.collide(x, z, R, heightfield.getHeight(x, z) + 0.02).hit;
const laid = (o) => { const s = PARK[o.k].s, [w, h, d] = o.s ?? s; return { ...o, heading: (o.h * Math.PI) / 180, sx: w / s[0], sy: h / s[1], sz: d / s[2] }; };

test('no way through a net, a goal, a post or the ramp, from any side', () => {
  const bad = [];
  let n = 0;
  for (const o of things) {
    const it = laid(o), c = PARK[o.k].c, round = c[0].length === 4;
    const X0 = Math.min(...c.map((q) => (round ? q[0] : q[0]))), X1 = Math.max(...c.map((q) => (round ? q[0] : q[2]))), Z0 = Math.min(...c.map((q) => q[1])), Z1 = Math.max(...c.map((q) => (round ? q[1] : q[3])));
    /** straight over the thing from 0.6 m before it to 0.6 m behind it: something is in the way */
    const across = (a, b) => { n++; for (let k = 0; k <= 60; k++) { const t = k / 60; if (hit(...parkPoint(it, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))) return; } bad.push(`${o.k} at ${o.x}, ${o.z}: from ${a.map((v) => v.toFixed(1))} to ${b.map((v) => v.toFixed(1))}`); };
    for (let i = 0; i <= 12; i++) {
      const u = X0 + ((X1 - X0) * i) / 12, v = Z0 + ((Z1 - Z0) * i) / 12;
      across([u, Z0 - 0.6], [u, Z1 + 0.6]); across([X0 - 0.6, v], [X1 + 0.6, v]);
    }
  }
  assert.ok(n > 1500);
  assert.deepEqual(bad, []);
});

// Shut in on all sides: by what, is said here. No others.
const SHUT = {};

test('one rides onto every open ground and off it again', () => {
  const shut = [];
  for (const p of pitches) {
    const c = Math.cos(p.a), s = Math.sin(p.a), out = (x, z) => Math.max(Math.abs((x - p.c[0]) * c + (z - p.c[1]) * s) - p.l, Math.abs((z - p.c[1]) * c - (x - p.c[0]) * s) - p.w);
    // from the ground outwards over a grid of half a metre, no step higher than a kerb of 0.4 m, until 10 m beyond its edge
    const G = 0.5, at = (i, j) => [p.c[0] + i * G, p.c[1] + j * G], start = [], been = new Set(), go = (i, j) => { const k = `${i},${j}`; if (been.has(k)) return; been.add(k); if (!hit(...at(i, j))) start.push([i, j]); };
    for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if (out(...at(i, j)) < -0.4) go(i, j);
    let free = false;
    while (start.length && !free) {
      const [i, j] = start.pop(), [x, z] = at(i, j), y = heightfield.getHeight(x, z);
      free = out(x, z) > 10;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.abs(heightfield.getHeight(...at(i + a, j + b)) - y) < 0.4) go(i + a, j + b);
    }
    if (!free) shut.push(p.id);
  }
  assert.deepEqual(shut.sort(), Object.keys(SHUT).map(Number).sort());
});
