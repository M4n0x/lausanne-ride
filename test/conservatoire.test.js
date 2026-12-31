// The music school at the Rue de la Grotte (HEMU and Conservatoire de Lausanne, built 1908-09 as the Galeries du Commerce; w20, report 152 "music school deserve a better model").
// Model: src/world/hero-palud/conservatoire.js (house) and conservatoire-front.js (front to the forecourt with its arches, pilasters and volutes).
// conservatoire.points.json: places on all ten fronts in the laser survey of 2025, one per cell of 0.75 to 0.95 m: [along the front, height over 480, distance before the wall] in cm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Builder } from '../src/world/hero-palud/geom.js';
import { KNOWN } from '../src/world/hero-palud/known.js';

const FRONTS = JSON.parse(readFileSync(new URL('./conservatoire.points.json', import.meta.url), 'utf8')), house = KNOWN.conservatoire;
const make = (lod) => { const B = new Builder(); house?.build(B, { lod }); return Object.entries(B.parts).flatMap(([part, { pos: P }]) => Array.from({ length: P.length / 9 }, (_, i) => Object.assign(P.slice(9 * i, 9 * i + 9), { part }))); };
const near = make('near'), far = make('far');
// a place on a front in the house: u east along the house, c south; the front runs from `from` on, its left end first, seen from outside
const O = [-20.8504, -477.48], T = [0.97306, 0.23056], N = [-T[1], T[0]];
const world = (u, y, c) => [O[0] + u * T[0] + c * N[0], y, O[1] + u * T[1] + c * N[1]];
const on = (f, s, y, d) => { const a = f.from + s * (f.along === 'u' ? f.out : -f.out), b = f.wall + f.out * d; return f.along === 'u' ? world(a, y, b) : world(b, y, a); };
const inward = (f) => { const a = on(f, 0, 0, 1), b = on(f, 0, 0, 0); return [b[0] - a[0], 0, b[2] - a[2]]; };
/** How far before the wall of a front the model is met by somebody who looks at it from 3 m outside: metres, -Infinity when he looks through. (Moeller-Trumbore) */
function depth(T, f, s, y, from = 3) {
  const p = on(f, s, y, from), d = inward(f); let best = Infinity, part = null;
  for (const P of T) {
    if (Math.min(P[1], P[4], P[7]) > y || Math.max(P[1], P[4], P[7]) < y) continue;
    const e = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], g = [P[6] - P[0], P[7] - P[1], P[8] - P[2]], h = [d[1] * g[2] - d[2] * g[1], d[2] * g[0] - d[0] * g[2], d[0] * g[1] - d[1] * g[0]], a = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(a) < 1e-9) continue;
    const r = [p[0] - P[0], p[1] - P[1], p[2] - P[2]], u = (r[0] * h[0] + r[1] * h[1] + r[2] * h[2]) / a; if (u < -1e-6 || u > 1.000001) continue;
    const q = [r[1] * e[2] - r[2] * e[1], r[2] * e[0] - r[0] * e[2], r[0] * e[1] - r[1] * e[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / a; if (v < -1e-6 || u + v > 1.000001) continue;
    const t = (g[0] * q[0] + g[1] * q[1] + g[2] * q[2]) / a; if (t > 0 && t < best) { best = t; part = P.part; }
  }
  return Object.assign([from - best], { part });
}
const front = (u, y) => depth(near, E, u + E.from, y); // (u from the south corner of the front)
const AXIS = 14.86, ARCHES = [3.375, 6.87, 10.72, AXIS, 19.0, 22.85, 26.345], E = FRONTS.east; // (the front is the same on both sides of its middle)

test('the music school has a model of its own', () => { assert.ok(house, 'no entry "conservatoire" in known.js'); assert.ok(near.length > 5000 && far.length > 200, `${near.length} and ${far.length} triangles`); });

for (const [name, f] of Object.entries(FRONTS)) test(`${name}: walls, pilasters, sills and ledges stand where the laser saw them`, () => {
  const e = [], P = f.points; let through = 0;
  for (let i = 0; i < P.length; i += 3) { const [d] = depth(near, f, P[i] / 100, 480 + P[i + 1] / 100); if (d === -Infinity) through++; else e.push([Math.abs(d - P[i + 2] / 100), P[i] / 100, 480 + P[i + 1] / 100, P[i + 2] / 100, +d.toFixed(2)]); }
  e.sort((a, b) => a[0] - b[0]); const share = e.filter((v) => v[0] < 0.16).length / (P.length / 3);
  if (process.env.HOLES) console.log(name, 'median', e[e.length >> 1]?.[0].toFixed(3), 'share', share.toFixed(2), e.filter((v) => v[0] >= 0.16).map((v) => v.slice(1).join('/')).join(' '));
  assert.ok(through <= P.length / 3 / 50, `${through} places without a wall`); assert.ok(e[e.length >> 1][0] < 0.09, `median ${e[e.length >> 1][0].toFixed(3)} m`); assert.ok(share > 0.75, `only ${(100 * share).toFixed(0)} % of the places within 16 cm`);
});

test('the front opens in seven round arches on piers, the middle one with a door under a gable', () => {
  for (const [i, u] of ARCHES.entries()) {
    for (const y of [483.2, 484.2, 485.5]) { const d = front(u, y); assert.ok(d[0] < -0.45 && d[0] > -3, `arch ${i + 1} at ${y}: ${d[0].toFixed(2)} m before the wall`); }
    if (i === 3) continue;
    for (const s of [-1, 1]) { const d = front(u + s * 1.12, 485.72); assert.ok(d[0] > -0.35, `arch ${i + 1} is not round: ${d[0].toFixed(2)} m at its shoulder`); }
    assert.ok(front(u, 486.2)[0] > -0.3, `arch ${i + 1} is too high`);
  }
  for (const u of [(ARCHES[0] + ARCHES[1]) / 2, (ARCHES[5] + ARCHES[6]) / 2]) for (const y of [482.5, 483.4, 484.2]) assert.ok(front(u, y)[0] > -0.12, `no pier at ${u.toFixed(2)}, ${y}`);
  assert.ok(front(AXIS, 487.75)[0] > 0.6, 'no gable over the door'); assert.ok(front(AXIS, 487.95)[0] < 0.3, 'the gable is too high');
});

test('two volutes stand on the inner pilasters: round, flat in front', () => {
  for (const s of [-1, 1]) { const u = AXIS + s * 2.16, y = 490.75; for (const [a, b, inside] of [[0, 0.5, 1], [0.45, 0.3, 1], [-0.45, -0.3, 1], [0.58, 0.58, 0], [0.58, -0.58, 0]]) { const d = front(u + a * s, y + b)[0]; assert.ok(inside ? d > 0.9 && d < 1.2 : d < 0.9, `volute at ${u.toFixed(2)}: ${d.toFixed(2)} m at ${a}, ${b}`); } }
});

test('behind every window there is a pane or a blind, nobody looks through the house', () => {
  for (const u of ARCHES) for (const y of [488.6, 492.3]) { if (u === AXIS && y < 490) continue; const d = front(u + (u === AXIS ? 0.2 : 0.4), y); assert.ok(d[0] < -0.2 && d[0] > -1.2, `window ${u}, ${y}: ${d[0].toFixed(2)}`); }
  for (const [name, f] of Object.entries(FRONTS)) for (let i = 0; i < f.points.length; i += 9) for (const T of [near, far]) assert.ok(depth(T, f, f.points[i] / 100, 480 + f.points[i + 1] / 100)[0] > -4, `${name}: a hole at ${f.points[i] / 100}, ${480 + f.points[i + 1] / 100}`);
});

test('the terrace over the front has a parapet, and the bridge to the car park leaves it on the north side', () => {
  const top = (u, c) => { const [x, , z] = world(u, 0, c); let best = -Infinity; for (const P of near) { const x1 = P[0] - x, z1 = P[2] - z, x2 = P[3] - x, z2 = P[5] - z, x3 = P[6] - x, z3 = P[8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c_ = x1 * z2 - x2 * z1; if (!((a >= 0 && b >= 0 && c_ >= 0) || (a <= 0 && b <= 0 && c_ <= 0)) || Math.abs(a + b + c_) < 1e-9) continue; best = Math.max(best, (a * P[1] + b * P[4] + c_ * P[7]) / (a + b + c_)); } return best; };
  for (const [u, c, y] of [[-5, -25, 494.76], [-2, -20.5, 494.76], [-9, -9, 494.76], [-0.45, -25, 495.78], [-0.45, -8, 495.78], [-6, -30.5, 494.76], [-6, -33, 494.75], [-6, -36, 494.75], [-90, -20, 494.72], [-90, -29.5, 494.75]]) assert.ok(Math.abs(top(u, c) - y) < 0.15, `${u}, ${c}: ${top(u, c).toFixed(2)} instead of ${y}`);
});
