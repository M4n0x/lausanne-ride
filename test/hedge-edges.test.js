// Streets, drives and pavements end where the hedge begins (pipeline/roads/hedge_edges.py): the survey's edges against the hedges of the laser of 2025
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assets from '../src/core/assets.js';

const file = (p) => readFileSync(new URL(`../pipeline/${p}`, import.meta.url));
const survey = JSON.parse(file('roads/street_survey.json')), bodies = JSON.parse(gunzipSync(file('trees/bushes.json.gz')));
const roads = await assets.loadJSON('roads/roads.json'), byId = new Map(roads.ways.map((w) => [w.id, w]));

/** m from the line of a way to its kerb and to where its street surface ends (kerb and pavement), `s` m along it */
function edge(e, side, s) {
  let i = 0;
  while (i < e.length - 10 && e[i + 5] / 10 < s) i += 5;
  const f = Math.max(0, Math.min(1, (s - e[i] / 10) / ((e[i + 5] - e[i]) / 10 || 1))), at = (k) => (e[i + k] + (e[i + 5 + k] - e[i + k]) * f) / 100;
  const kerb = at(side > 0 ? 2 : 1);
  return { kerb, end: kerb + Math.max(0, at(side > 0 ? 4 : 3)) };
}

test('twelve streets are as wide as between their hedges, and no wider', () => {
  for (const [name, way, side, s, end] of [
    ['Chemin de Meillerie', 30578109, -1, 71, 1.77],                 // (was 4.88: 8.6 m of street where the photo has 5)
    ['Chemin de Passerose', 24811784, -1, 150, 2.55],
    ['Chemin des Fleurettes', 25792175, -1, 72, 0.71],
    ['Avenue Charles-Ferdinand-Ramuz', 1353592288, -1, 90, 5.95],
    ['Avenue Eglantine', 1210998330, -1, 30, 5.11],
    ['Chemin du Pont-du-Diable', 24717848, 1, 60, 0.85],
    ['Chemin de Pierraz-Portay', 541391344, -1, 14, 0.65],
    ['Chemin des Bruyères', 25910778, 1, 147, 2.46],
    ['Avenue Antoine-Michel-Servan', 24811422, -1, 156, 5.95],
    ['Chemin de Montolivet', 1561772699, 1, 6, 4.03],
    ['Avenue de la Dôle', 1350745977, -1, 74, 7.09],
    ['Avenue Floréal', 490118914, 1, 125, 5.45],
  ]) {
    const is = edge(survey.ways[way], side, s).end;
    assert.ok(Math.abs(is - end) < 0.25, `${name} (${way}) at ${s} m: ends ${is.toFixed(2)} m from its line, the hedge begins at ${end}`);
  }
});

test('no street and no pavement reaches into a hedge', () => {
  // Leaves hang 0.25 m out over an edge, and an outline in bushes.json.gz (cells of half a metre) stands up to 0.5 m before the growth itself. 280 m are deeper: outlines that
  // stick out further, a few metres at a time, and the lone trees and tubs that stand on the paving (hedge_edges.json). With the edges as they were before there were 581 m (0.1 and 0.2 % of the street sides).
  const REACH = 0.75, MOST = 320, CELL = 8, cells = new Map(), key = (x, z) => Math.floor(x / CELL) * 4096 + Math.floor(z / CELL);
  for (const [x, z, a, length, width, height, , open] of bodies) {
    if (!open || height < 0.8 || length < 3) continue;
    const b = { x, z, ux: Math.cos(a), uz: Math.sin(a), h: length / 2, r: width / 2 }, far = b.h + b.r;
    for (let i = Math.floor((x - far) / CELL); i <= Math.floor((x + far) / CELL); i++) for (let j = Math.floor((z - far) / CELL); j <= Math.floor((z + far) / CELL); j++) {
      const k = i * 4096 + j;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(b);
    }
  }
  /** m from the outline of a body, inside it */
  const depth = (x, z) => Math.max(0, ...(cells.get(key(x, z)) || []).map((b) => { const p = (x - b.x) * b.ux + (z - b.z) * b.uz, q = (z - b.z) * b.ux - (x - b.x) * b.uz; return b.r - Math.hypot(Math.max(0, Math.abs(p) - b.h), q); }));
  let n = 0, bad = 0;
  const where = new Map();
  for (const [id, e] of Object.entries(survey.ways)) {
    const w = byId.get(+id);
    if (!w?.e || w.bridge || w.tunnel || w.area) continue;
    for (let i = 0, s0 = 0; i + 3 < w.pts.length; i += 2) {
      const dx = w.pts[i + 2] - w.pts[i], dz = w.pts[i + 3] - w.pts[i + 1], L = Math.hypot(dx, dz);
      for (let s = Math.ceil(s0); s < s0 + L; s++) for (const side of [-1, 1]) {
        const t = edge(e, side, s).end * side, x = w.pts[i] + (dx * (s - s0) - dz * t) / L, z = w.pts[i + 1] + (dz * (s - s0) + dx * t) / L;
        n++;
        if (depth(x, z) > REACH) { bad++; where.set(`${w.name || w.kind} ${id}`, (where.get(`${w.name || w.kind} ${id}`) || 0) + 1); }
      }
      s0 += L;
    }
  }
  assert.ok(n > 250000, `${n} m of street side looked at`);
  assert.ok(bad <= MOST, `${bad} m of ${n} end more than ${REACH} m inside a hedge: ${[...where].sort((a, b) => b[1] - a[1]).slice(0, 12).map((q) => q.join(' ')).join(', ')}`);
});
