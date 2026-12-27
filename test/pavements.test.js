// Pavements as they are paved (w19): asphalt nearly everywhere, stone and gravel where they really lie, tones of the aerial photo
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { buildRoads, islandNose, stripSpan, Geo } from '../src/world/roads/build.js';
import { sectionOf } from '../src/world/roads/edges.js';
import { mergeTiles, WALK, KIND } from '../src/world/roads/street-mesh.js';
import { ASPHALT, SURFACE, paleness, pavements, stretches, surfaceOf, tagOf, toneOf } from '../src/world/roads/pavement.js';

const [roads, whole, hf] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), Heightfield.load()]);
// the measured table itself, so that the test holds before the data are built anew
const table = JSON.parse(await readFile(new URL('../pipeline/roads/pavements.json', import.meta.url), 'utf8'));
const render = { ...whole, pavements: { ...table, islands: whole.pavements?.islands ?? '' } };
const built = await buildRoads({ roads, render, bridges: null, areaData: null, hf, markings: null });
const made = pavements(render.pavements), byName = (n) => roads.ways.filter((w) => w.name === n && w.e && !w.bridge);

/** m2 of the drawn pavements beside streets and on paths, by surface (-1: no surface given) */
function area(geo) {
  const { position: P, index: I, tags: T } = geo.arrays(), out = {};
  for (let i = 0; i < I.length; i += 3) {
    const [p, q, r] = [3 * I[i], 3 * I[i + 1], 3 * I[i + 2]], t = T[I[i]], k = t < 0 ? surfaceOf(t) : -1;
    out[k] = (out[k] || 0) + Math.abs((P[q] - P[p]) * (P[r + 2] - P[p + 2]) - (P[r] - P[p]) * (P[q + 2] - P[p + 2])) / 2;
  }
  return out;
}

test('a tag says surface and tone, and is never taken for a street', () => {
  for (const s of Object.values(SURFACE)) for (const t of [0, 1, 8, 15, 20]) { const g = tagOf(s, t); assert.ok(g < 0); assert.equal(surfaceOf(g), s); assert.equal(toneOf(g), t); }
  assert.deepEqual(stretches('k60.5Sf'), [[60.5, tagOf(SURFACE.asphalt, 10)], [Infinity, tagOf(SURFACE.setts, 5)]]);
  assert.deepEqual(stretches(''), [[Infinity, ASPHALT]]);
  assert.equal(paleness(0), 0); assert.ok(Math.abs(paleness(7) - 1) < 1e-9 && paleness(9) > 1.1);
});

test('nineteen in twenty square metres of pavement are asphalt, as measured', () => {
  const a = area(built.geos.sidewalk), all = Object.values(a).reduce((x, y) => x + y, 0), share = (a[SURFACE.asphalt] || 0) / all;
  assert.ok(all > 250_000, `${Math.round(all)} m2`);
  assert.ok(share > 0.95 && share < 0.995, `asphalt ${(100 * share).toFixed(1)} %: ${JSON.stringify(a)}`);
});

test('five streets have pavements of asphalt', () => {
  for (const n of ["Avenue d'Ouchy", 'Avenue de la Gare', 'Rue du Simplon', 'Avenue de Cour', 'Avenue de Béthusy']) {
    let m = 0, ok = 0;
    for (const w of byName(n)) for (const side of [1, -1]) {
      const sec = sectionOf(w), st = made.side(w, side);
      for (let s = 1; s < sec.s[sec.s.length - 1]; s += 2) if (sec.pavement(s, side) > 0.3) { m++; if (surfaceOf(st.find(([to]) => s < to)[1]) === SURFACE.asphalt) ok++; }
    }
    assert.ok(m > 60 && ok === m, `${n}: ${ok} of ${m}`);
  }
});

test('stone and gravel stay where they are', () => {
  const has = (n, surface) => byName(n).some((w) => [1, -1].some((side) => made.side(w, side).some(([, t]) => surfaceOf(t) === surface)));
  for (const n of ['Place Saint-François', 'Place de la Cathédrale', "Rue de l'Académie", 'Rue Marterey', 'Rue Centrale', 'Chemin de Mornex', 'Rue du Petit-Chêne']) assert.ok(has(n, SURFACE.setts), `no setts: ${n}`);
  for (const n of ['Place Bel-Air', 'Avenue Marc-Dufour']) assert.ok(has(n, SURFACE.slabs), `no slabs: ${n}`);
  assert.ok(has('Rue Edouard-Payot', SURFACE.gravel), 'no gravel: Rue Edouard-Payot');
});

test('another surface begins with a straight joint: no triangle of a pavement reaches across one', async () => {
  const w = byName('Rue Edouard-Payot').find((q) => made.side(q, -1).length > 1), st = [[20, tagOf(SURFACE.setts, 5)], [Infinity, tagOf(SURFACE.asphalt, 9)]], g = new Geo();
  const { ribbon } = await import('../src/world/roads/build.js');
  ribbon(g, hf, w.pts, 0, 3.4, null, { span: stripSpan(sectionOf(w), -1, 0, st), from: 0, to: 60 });
  const { index: I, uv: U, tags: T } = g.arrays(), seen = new Set();
  for (let i = 0; i < I.length; i += 3) {
    const s = [0, 1, 2].map((k) => U[2 * I[i + k]]), t = T[I[i]];
    seen.add(t);
    assert.ok(t === st[0][1] ? Math.max(...s) < 20.1 : Math.min(...s) > 19.9, `a triangle from ${Math.min(...s)} to ${Math.max(...s)} m`);
  }
  assert.equal(seen.size, 2);
});

test('islands and paths are drawn in what they are made of; streets keep their asphalt', async () => {
  const geos = { ...built.geos, pavers: new Geo(), curb: new Geo() };
  islandNose(geos, hf, 0, 0, 1, 0, 2, 4, true, tagOf(SURFACE.asphalt, 9));
  assert.ok([...geos.pavers.arrays().tags].every((t) => t === tagOf(SURFACE.asphalt, 9)));
  const count = {}, pale = new Set();
  for (const t of await mergeTiles(built.geos, async () => {})) if (t) for (let i = 0; i < t.rmat.length; i++) {
    const k = t.rmat[i] & 15; count[k] = (count[k] || 0) + 1;
    if (k === WALK) pale.add(Math.round(100 * t.color[3 * i + 2]));
  }
  assert.ok(count[WALK] > 20_000 && count[KIND.asphalt] > 100_000 && count[KIND.sidewalk] < count[WALK] / 10, JSON.stringify(count));
  assert.ok(pale.size >= 10, `tones ${[...pale]}`);
});

test('gravel is as pale as the aerial photo has it, path by path (w20: all of it was one reddish brown)', async () => {
  const ids = Object.entries(table.foot).filter(([, c]) => /^G[b-u]$/.test(c)).map(([id]) => +id);
  assert.ok(ids.length > 200, `${ids.length} ways measured`);
  assert.equal(made.gravel({ id: 1 }), 0);
  assert.ok(ids.every((id) => surfaceOf(made.gravel({ id })) === SURFACE.gravel && toneOf(made.gravel({ id })) > 0));
  const pale = []; let silent = 0;
  for (const t of await mergeTiles(built.geos, async () => {})) if (t) for (let i = 0; i < t.rmat.length; i++) if (t.rmat[i] === KIND.gravel) { if (t.color[3 * i + 2] > 0) pale.push(t.color[3 * i + 2]); else silent++; }
  pale.sort((a, b) => a - b);
  const mid = pale[pale.length >> 1];
  assert.ok(pale.length > 4 * silent, `${pale.length} corners with a tone, ${silent} without`);
  assert.ok(mid > 1.45 && mid < 1.95, `the middle ${mid.toFixed(2)} times the carriageways`);
});
