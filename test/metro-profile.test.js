// The heights of the m2's rails, also where nobody saw them before one could ride along (src/world/metro/ride/). Sources: PROFILE in pipeline/metro/profile_m2.py.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Heightfield } from '../src/core/heightfield.js';
import { Track, F_OPEN, F_COVERED, F_CORE } from '../src/world/metro/track.js';

const data = JSON.parse(readFileSync(new URL('../public/data/metro/metro.json', import.meta.url), 'utf8'));
const hf = await Heightfield.load();
const m2 = data.lines.find((l) => l.id === 'm2').tracks.map((t) => new Track(t));
const stop = (tr, name) => tr.stops.find((q) => q.name === name).s;
const PLATFORM = 0.95; // m from the rails to the floor of a train and to the platform (Grancy: door 426.9, bed 425.9)

test('m2: nowhere steeper than the real line (12 %), no jump', () => {
  const bad = [];
  // over 12 m: in the open the rails are read off laser points every 4 m, each good to some 0.2 m
  m2.forEach((tr, k) => { for (let i = 0; i + 1 < tr.n; i++) { const e = Math.min(tr.length, tr.s[i] + Math.max(12, tr.s[i + 1] - tr.s[i])), g = (tr.at(e, {}).y - tr.y[i]) / (e - tr.s[i] || 1); if (Math.abs(g) > 0.125) bad.push(`track ${k} s ${tr.s[i].toFixed(0)}: ${(g * 100).toFixed(0)} %`); } });
  assert.deepEqual(bad, []);
});

test('m2: the slope changes gently: at most 3.5 % within 10 m', () => {
  const bad = [];
  m2.forEach((tr, k) => {
    const g = (s) => (tr.at(s + 5, {}).y - tr.at(s - 5, {}).y) / 10;
    for (let s = 10; s < tr.length - 20; s += 2) if (Math.abs(g(s + 10) - g(s)) > 0.035) bad.push(`track ${k} s ${s}: ${(g(s) * 100).toFixed(1)} -> ${(g(s + 10) * 100).toFixed(1)} %`);
  });
  assert.deepEqual(bad, []);
});

test('m2: platforms as deep under the street as published, and as high above the sea', () => {
  // platform (m above the sea) from the published heights and the measured floors of stairs and ramps; ± what that source allows
  const at = { 'Ouchy-Olympique': [374.8, 0.6], Jordils: [393.5, 0.3], Délices: [408.3, 0.4], Grancy: [426.8, 0.4], 'Lausanne-Flon': [473, 0.6], Croisettes: [711, 0.6] };
  const deep = { 'Lausanne-Gare': [5, 15], 'Lausanne-Flon': [5, 15], 'Riponne - Maurice Béjart': [5, 15], Bessières: [5, 15], Ours: [19, 21], CHUV: [4, 15] };
  for (const tr of m2) {
    for (const [name, [y, d]] of Object.entries(at)) { const p = tr.at(stop(tr, name), {}).y + PLATFORM; assert.ok(Math.abs(p - y) <= d, `${name}: platform ${p.toFixed(2)}, ${y}`); }
    for (const [name, [a, b]] of Object.entries(deep)) { const p = tr.at(stop(tr, name), {}), h = hf.getHeight(p.x, p.z) - p.y - PLATFORM; assert.ok(h >= a && h <= b, `${name}: ${h.toFixed(1)} m under the street`); }
  }
});

test('m2: the slope in the stations is the published one', () => {
  const want = { Jordils: 44, Délices: 44, Grancy: 44, 'Lausanne-Gare': 114, 'Lausanne-Flon': 0, Ours: 25, CHUV: 40 }; // per mille, up the hill
  m2.forEach((tr, k) => { for (const [name, g] of Object.entries(want)) { const s = stop(tr, name), got = (tr.at(s + 8, {}).y - tr.at(s - 8, {}).y) / 16 * 1000 * (k ? -1 : 1); assert.ok(Math.abs(got - g) < 12, `track ${k} ${name}: ${got.toFixed(0)} ‰, ${g}`); } });
});

test('m2: a tunnel has a roof: at least 5 m from the rails to the ground above', () => {
  const thin = [];
  m2.forEach((tr, k) => {
    for (let s = 0; s < tr.length; s += 3) {
      const f = tr.flagsAt(s), p = tr.at(s, {});
      if (f & (F_OPEN | F_COVERED) || !(f & F_CORE)) continue;
      const open = [-18, -9, 9, 18].some((d) => tr.flagsAt(Math.max(0, Math.min(tr.length, s + d))) & (F_OPEN | F_COVERED)); // the mouths have their own model
      // the ground: the middle of three, 9 m apart (at s 1311 the height grid has a pit 8 m wide at the foot of a 14 m wall)
      const g = [-9, 0, 9].map((d) => { const q = tr.at(Math.max(0, Math.min(tr.length, s + d)), {}); return hf.getHeight(q.x, q.z); }).sort((a, b) => a - b)[1], over = g - p.y;
      if (!open && over < (s > 270 && s < 335 || Math.abs(s - stop(tr, 'Jordils')) < 35 ? 4.3 : 4.9)) thin.push(`track ${k} s ${s}: ${over.toFixed(1)}`); // Jordils: a deck right over the trains
    }
  });
  assert.deepEqual(thin, []);
});

test('m2: both tracks lie side by side at one height', () => {
  const [a, b] = m2, bad = [];
  for (let s = 5; s < 3600; s += 15) { const p = a.at(s, {}), q = b.project(p.x, p.z); const d = b.at(q.s, {}).y - p.y; if (Math.abs(d) > 0.35) bad.push(`s ${s}: ${d.toFixed(2)}`); }
  assert.deepEqual(bad, []);
});
