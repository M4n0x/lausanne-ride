// The Hôtel Alpha-Palmiers behind its front on the Rue du Petit-Chêne (w20, report 153 "probably need a rework, seems all wrong"): three curved fronts of glass round a garden, planted roofs that
// carry on the hill, half-round light wells. Model: src/world/hero-palud/palmiers.js, plan: palmiers-plan.js.
// LASER: heights in the laser survey of 2025, median of all points within 55 cm, only where they agree within 16 cm: [z, x, height, x, height, …]. BESIDE: the same of the ground round the hotel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadWorld } from '../src/robot/load-world.js';
import { drawnTriangles } from '../tools/ghost-walls.mjs';
import { createBikeState, stepBike } from '../src/physics/bike-physics.js';
import { Builder } from '../src/world/hero-palud/geom.js';
import { inRing } from '../src/world/buildings/hide.js';
import { KNOWN } from '../src/world/hero-palud/known.js';
import assets from '../src/core/assets.js';

const LASER = [
  [-532.5, -315, 483.39, -312, 483.01],
  [-531, -316.5, 483.45, -312, 482.93, -303, 482.15, -295.5, 481.31, -292.5, 481.02],
  [-529.5, -312, 482.86, -309, 482.58, -304.5, 482.32, -301.5, 481.93, -297, 481.41],
  [-528, -315, 483.09, -312, 482.74, -309, 482.56, -306, 482.55, -303, 482.04, -300, 481.63, -289.5, 480.36],
  [-526.5, -315, 482.98, -312, 482.58, -309, 482.51, -306, 482.30, -303, 481.98, -298.5, 481.23],
  [-525, -313.5, 482.64, -310.5, 482.56, -307.5, 482.41, -304.5, 482.08, -301.5, 481.58, -295.5, 480.66],
  [-523.5, -313.5, 482.56, -304.5, 482.04, -289.5, 480.03],
  [-522, -291, 479.81, -286.5, 479.58],
  [-520.5, -316.5, 482.07, -309, 468.61, -292.5, 479.51, -289.5, 479.53, -283.5, 478.50],
  [-519, -321, 482.04, -318, 482.02, -315, 481.98, -309, 468.68, -306, 468.73, -294, 479.34, -291, 479.31, -288, 479.37],
  [-517.5, -321, 482.04, -318, 481.88, -310.5, 468.74, -307.5, 468.77, -304.5, 468.82, -282, 478.11],
  [-516, -322.5, 481.85, -319.5, 481.91, -312, 468.72, -309, 468.84, -306, 468.91, -303, 468.92, -300, 468.91, -286.5, 477.63, -283.5, 477.82, -280.5, 478.09],
  [-514.5, -322.5, 481.85, -319.5, 481.85, -310.5, 468.84, -307.5, 468.94, -304.5, 469.02, -301.5, 468.98, -298.5, 468.94, -291, 477.17, -285, 477.63, -282, 477.90],
  [-513, -324, 484.38, -313.5, 468.82, -310.5, 468.92, -307.5, 469.05, -304.5, 469.10, -301.5, 469.07, -298.5, 469.04, -295.5, 468.99, -286.5, 477.21, -282, 477.76, -279, 478.04],
  [-511.5, -324, 484.38, -321, 484.39, -313.5, 468.86, -310.5, 468.99, -307.5, 469.11, -295.5, 469.06, -292.5, 468.97, -285, 477.18, -280.5, 477.95],
  [-510, -325.5, 484.38, -322.5, 484.38, -319.5, 484.39, -312, 469.01, -309, 469.09, -292.5, 469.01, -285, 477.11, -279, 478.19],
  [-508.5, -324, 484.41, -321, 484.39, -315, 468.88, -312, 469.06, -292.5, 469.06, -289.5, 468.94, -277.5, 478.25],
  [-507, -324, 484.40, -321, 484.40, -315, 468.91, -291, 469.06, -288, 468.92, -282, 477.18],
  [-505.5, -324, 484.39, -321, 484.40, -313.5, 469.04, -289.5, 469.00, -286.5, 468.84, -274.5, 477.80],
  [-504, -324, 484.41, -321, 484.40, -313.5, 469.06, -288, 468.94, -280.5, 477.19],
  [-502.5, -324, 484.40, -321, 484.40, -315, 469.02, -288, 468.95, -285, 468.82, -274.5, 477.64],
  [-501, -327, 484.39, -324, 484.40, -321, 484.38, -313.5, 469.09, -285, 468.82, -279, 477.13],
  [-499.5, -325.5, 484.40, -322.5, 484.39, -315, 468.98, -285, 468.79, -277.5, 477.16],
  [-498, -327, 484.41, -324, 484.38, -321, 484.39, -315, 468.99, -312, 469.13, -285, 468.78],
  [-496.5, -324, 484.36, -321, 484.37, -315, 468.97, -312, 469.11, -289.5, 468.97, -286.5, 468.84, -262.5, 482.77],
  [-495, -316.5, 468.85, -313.5, 469.00, -310.5, 469.13, -289.5, 468.95, -267, 482.80, -264, 482.80, -261, 482.78],
  [-493.5, -325.5, 476.55, -322.5, 476.56, -316.5, 468.80, -313.5, 468.94, -310.5, 469.07, -291, 468.97, -282, 477.06, -267, 482.78, -261, 482.77],
  [-492, -324, 476.58, -321, 476.57, -313.5, 468.89, -310.5, 469.02, -307.5, 469.12, -292.5, 468.99, -282, 477.07, -273, 482.76, -270, 482.78, -265.5, 484.90, -261, 482.75],
  [-490.5, -324, 476.56, -321, 476.56, -315, 468.80, -312, 468.91, -309, 469.01, -306, 469.08, -300, 469.11, -297, 469.07, -294, 468.98, -285, 477.03, -276, 482.77, -273, 482.75, -270, 482.76, -261, 482.76],
  [-489, -330, 468.20, -322.5, 476.56, -319.5, 476.57, -313.5, 468.80, -310.5, 468.92, -307.5, 468.98, -304.5, 469.05, -301.5, 469.05, -298.5, 469.01, -280.5, 482.76, -277.5, 482.74, -274.5, 482.76, -271.5, 482.76, -268.5, 482.76, -262.5, 482.78, -259.5, 482.77],
  [-487.5, -330, 468.22, -322.5, 476.58, -319.5, 476.62, -313.5, 468.75, -310.5, 468.84, -307.5, 468.91, -304.5, 468.95, -292.5, 477.04, -283.5, 482.74, -280.5, 482.76, -277.5, 482.73, -274.5, 482.76, -271.5, 482.76, -268.5, 482.76, -265.5, 482.73, -262.5, 482.78],
  [-486, -330, 468.22, -322.5, 476.66, -319.5, 476.74, -313.5, 468.70, -307.5, 468.84, -288, 482.76, -285, 482.75, -282, 482.77, -279, 482.76, -276, 482.74, -273, 482.76, -270, 482.78, -267, 482.76],
  [-484.5, -324, 476.83, -321, 476.93, -315, 468.60, -291, 482.79, -288, 482.75, -285, 482.75, -282, 482.75, -279, 482.74, -276, 482.74, -273, 482.77, -270, 482.78],
  [-483, -328.5, 468.22, -321, 477.00, -307.5, 477.03, -303, 477.04, -295.5, 482.84, -292.5, 482.75, -289.5, 482.76, -286.5, 482.75, -283.5, 482.75, -280.5, 482.75, -277.5, 482.75],
  [-481.5, -330, 468.25, -322.5, 477.00, -319.5, 477.00, -315, 477.06, -300, 482.82, -295.5, 482.71, -292.5, 482.79, -288, 482.72, -285, 482.72, -282, 482.74, -279, 482.75, -276, 482.75],
  [-480, -328.5, 468.24, -321, 477.00, -318, 477.01, -313.5, 477.04, -303, 482.75, -300, 482.73, -297, 482.82, -294, 482.71, -291, 482.74, -288, 482.75, -285, 482.76, -282, 482.74],
  [-478.5, -324, 476.98, -321, 477.00, -318, 477.02, -309, 482.73, -306, 482.75, -303, 482.77, -294, 482.72, -291, 482.75, -288, 482.75, -285, 482.77],
  [-477, -324, 477.03, -315, 482.74, -312, 482.76, -309, 482.75, -306, 482.74, -300, 485.16, -297, 485.17, -292.5, 482.74, -289.5, 482.75],
  [-475.5, -330, 477.04, -319.5, 482.74, -316.5, 482.73, -313.5, 482.76, -310.5, 482.76, -307.5, 482.76, -304.5, 482.75, -300, 485.15, -294, 482.74],
  [-474, -322.5, 482.74, -319.5, 482.78, -316.5, 482.74, -313.5, 482.76, -310.5, 482.75, -307.5, 482.74, -304.5, 482.74, -298.5, 482.69],
  [-472.5, -325.5, 482.76, -322.5, 482.75, -319.5, 482.80, -316.5, 482.79, -313.5, 482.76, -310.5, 482.76, -307.5, 482.74, -304.5, 482.74],
  [-471, -328.5, 482.77, -325.5, 482.76, -322.5, 482.83, -319.5, 482.78, -316.5, 482.80, -313.5, 482.76, -310.5, 482.73, -307.5, 482.74],
  [-469.5, -328.5, 482.75, -325.5, 482.78, -322.5, 482.81, -319.5, 482.80, -316.5, 482.77, -313.5, 482.76],
  [-468, -328.5, 482.70, -325.5, 482.77, -322.5, 482.79, -319.5, 482.80, -316.5, 482.74],
  [-466.5, -328.5, 482.70, -325.5, 482.75, -322.5, 482.76, -319.5, 482.73],
];
const BESIDE = [
  [-541, -328.5, 486.70, -326, 486.65, -323.5, 486.64, -321, 486.63, -316, 486.66, -313.5, 486.68],
  [-538.5, -331, 485.43, -328.5, 485.29, -326, 485.16, -323.5, 485.05, -321, 485.01, -316, 484.82, -311, 485.37, -293.5, 484.75],
  [-536, -331, 485.26, -328.5, 485.16, -326, 485.02, -323.5, 484.89, -301, 484.42, -298.5, 484.35, -296, 484.32],
  [-533.5, -331, 485.08, -328.5, 484.99, -326, 484.86],
  [-531, -326, 484.80, -281, 480.34],
  [-526, -276, 482.13],
  [-523.5, -278.5, 479.27, -273.5, 482.06, -271, 482.30],
  [-521, -276, 478.99],
  [-518.5, -276, 478.39, -268.5, 482.12],
  [-516, -271, 482.07, -268.5, 482.11],
  [-513.5, -273.5, 478.43, -271, 481.92, -268.5, 481.95, -266, 482.20],
  [-511, -341, 476.22, -338.5, 476.23, -271, 481.93, -268.5, 481.95],
  [-508.5, -336, 476.16, -271, 481.94, -268.5, 481.86, -266, 481.80],
  [-506, -266, 478.40],
  [-503.5, -271, 477.77],
  [-501, -341, 475.95, -266, 477.71],
  [-498.5, -336, 475.91],
];

// Edges of the roofs in the laser points: [x, z on the edge, direction out of the house (dx, dz), roof there, what lies below it]; the last high point and the first low one agree within 0.3 m
const EDGES = [
  [-325.5, -495.02, 0, 1, 484.4, 477], [-323.5, -495.07, 0, 1, 484.4, 476.6], [-321.5, -495.23, 0, 1, 484.4, 476.6], // south end of the west block
  [-315.2, -477.95, -0.33, -0.94, 482.75, 479.75], [-304.53, -480.9, -0.3, -0.95, 482.75, 479.75], [-300.51, -483.28, -0.6, -0.8, 482.75, 477.2], [-297.51, -484.73, -0.2, -0.98, 482.75, 477.1], [-295.5, -484.99, 0, -1, 482.75, 477.1], [-288.67, -486.55, -0.4, -0.9, 482.75, 479.75],
  [-274.98, -492.64, -0.35, -0.94, 482.75, 470], [-273.49, -493.27, -0.35, -0.94, 482.75, 470], [-271.99, -493.78, -0.35, -0.94, 482.75, 470], [-270.53, -494.39, -0.35, -0.94, 482.75, 470], [-266.88, -497.21, -0.25, -0.97, 482.75, 472.6], // back of the street house: a ledge at 479.75 over the low roofs, none at the bay and over the deep yard
  [-259.64, -497.22, 0.93, -0.36, 482.75, 479.3], [-258.9, -495.54, 0.93, -0.36, 482.75, 479.3], [-258.15, -493.56, 0.93, -0.36, 482.75, 479.1], [-257.51, -491.5, 0.93, -0.36, 482.75, 479.3], [-256.69, -489.54, 0.93, -0.36, 482.75, 479.1], // its east end over the neighbour's terrace
];
// Things in the yards: [x, z, height of the uppermost surface, how far off it may be]
const YARDS = [
  [-268.5, -499, 468.36, 0.3], [-268.4, -498.2, 468.47, 0.3], [-269.2, -500, 468.38, 0.3], [-270, -496.5, 467.6, 0.6], [-271, -495.6, 466.9, 0.6], [-272, -496, 466.0, 0.6], // the bank and the terrace in the deep yard
  [-333.5, -475, 487.22, 0.2], [-333, -473, 487.2, 0.2], [-334.5, -474, 487.25, 0.2], [-332, -470, 485.6, 0.35], [-331.5, -468, 484.4, 0.3], [-330.5, -467, 484.3, 0.3], // stair tower in the gap to the next house
  [-256, -497, 481.55, 0.2], [-255, -496, 481.6, 0.2], [-257, -495.5, 481.45, 0.2], [-253.5, -492.5, 479.1, 0.3], [-255, -492, 479.1, 0.3], // awning and lawn on the roof terrace next door (the survey's roof lies 0.2 m higher)
  [-280, -493.4, 477.1, 0.25], [-279.2, -495, 477.15, 0.25], [-278.7, -492.6, 477.2, 0.25], [-300.9, -484.9, 477.1, 0.25], [-315.5, -482.1, 477.25, 0.25], [-311, -524.3, 482.7, 0.25], // roofs close to the corner slots and the bay
];

const rows = (T) => T.flatMap(([z, ...v]) => Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], z, v[2 * i + 1]]));
const { world, heightfield: hf } = await loadWorld(), hotel = KNOWN.palmiers, data = await assets.loadJSON('hero-palud/palud.json');
const model = (lod) => { const B = new Builder(); hotel.build(B, { lod }); return B; }, soup = (B) => Object.values(B.parts).flatMap(({ pos }) => Array.from({ length: pos.length / 9 }, (_, i) => pos.slice(9 * i, 9 * i + 9)));
const near = model('near'), own = soup(near), far = model('far'), house = (await Promise.all(data.palmiers.blocks.map((id) => drawnTriangles(id)))).flat();

/** Height of the uppermost of the triangles over a point, -Infinity without one */
function top(T, x, z, below = Infinity) {
  let best = -Infinity;
  for (const P of T) {
    const x1 = P[0] - x, z1 = P[2] - z, x2 = P[3] - x, z2 = P[5] - z, x3 = P[6] - x, z3 = P[8] - z, a = x2 * z3 - x3 * z2, b = x3 * z1 - x1 * z3, c = x1 * z2 - x2 * z1;
    if (!((a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)) || Math.abs(a + b + c) < 1e-9) continue;
    const y = (a * P[1] + b * P[4] + c * P[7]) / (a + b + c); if (y > best && y < below) best = y;
  }
  return best;
}
const seen = (T, x, z) => Math.max(top(T, x, z), top(house, x, z), hf.getHeight(x, z));

test('roofs, copings, the gallery round the garden and the boxes stand as high as the laser measured them', () => {
  for (const [name, T, part, by] of [['near', own, 0.97, 0.3], ['far', soup(far), 0.94, 0.45]]) {
    const off = rows(LASER).map(([x, z, y]) => [x, z, y, seen(T, x, z) - y]), bad = off.filter((o) => Math.abs(o[3]) > by), mean = off.reduce((s, o) => s + Math.min(1, Math.abs(o[3])), 0) / off.length;
    assert.ok(bad.length <= (1 - part) * off.length, `${name}: ${bad.length} of ${off.length} places more than ${by} m off, e.g. ${bad.slice(0, 12).map((o) => `(${o[0]}, ${o[1]}) ${o[3].toFixed(2)}`).join(', ')}`);
    assert.ok(mean < 0.13, `${name}: ${mean.toFixed(3)} m off on average`);
  }
});

test('the roofs end where the laser has their edges, with nothing standing out below them', () => {
  for (const [name, T, d] of [['near', own, 0.32], ['far', soup(far), 0.45]]) {
    const bad = []; for (const [x, z, nx, nz, y, low] of EDGES) { const a = seen(T, x - d * nx, z - d * nz), b = seen(T, x + d * nx, z + d * nz); if (Math.abs(a - y) > 0.35) bad.push(`roof missing at ${x}, ${z}: ${a.toFixed(1)}, not ${y}`); if (b > low + 1.2) bad.push(`${b.toFixed(1)} beyond the edge at ${x}, ${z}, not ${low}`); }
    assert.deepEqual(bad, [], name);
  }
});

test('what stands beside it: a bank with a terrace in the deep yard, the stair tower in the west, the roof terrace in the east', () => {
  const bad = YARDS.map(([x, z, y, by]) => [x, z, seen(own, x, z) - y, by]).filter((o) => Math.abs(o[2]) > o[3]); assert.deepEqual(bad.map((o) => `(${o[0]}, ${o[1]}) ${o[2].toFixed(2)}`), []);
});

test('the ground round the hotel lies where the laser found it', () => {
  const off = rows(BESIDE).map(([x, z, y]) => [x, z, hf.getHeight(x, z) - y]), bad = off.filter((o) => Math.abs(o[2]) > 0.35);
  assert.ok(bad.length <= 0.06 * off.length, `${bad.length} of ${off.length} places: ${bad.map((o) => `(${o[0]}, ${o[1]}) ${o[2].toFixed(2)}`).join(', ')}`);
});

test('no ground comes through the roofs; the garden lies at its level; the wells are open to the depth', () => {
  // (on the last half metre before the Rue du Petit-Chêne lies its pavement, over the edge of the pit: there the ground may come up to it, not through it)
  const kerb = (x, z) => [[-300, -530.8, -292.5, -531.2], [-292.5, -531.2, -289, -524]].some(([ax, az, bx, bz]) => { const l = (bx - ax) ** 2 + (bz - az) ** 2, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)); return Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az)) < 0.5; });
  const through = rows(LASER).filter(([x, z, y]) => y > 468 && z < -486 && top(own, x, z) > -Infinity).map(([x, z, y]) => [x, z, y, hf.getHeight(x, z)]).filter(([x, z, y, g]) => g > (kerb(x, z) && Math.abs(top(own, x, z) - y) < 0.12 ? top(own, x, z) - 0.02 : y - 0.8));
  assert.deepEqual(through.map(([x, z, y, g]) => `ground at ${g.toFixed(2)} under the roof of ${y} at ${x}, ${z}`), []);
  for (const [x, z, y] of [[-301.5, -508, 465.7], [-296, -505.5, 465.7], [-306, -506, 465.7], [-306, -500, 464.6], [-300, -499, 464.6], [-294, -500, 464.6], [-302, -494, 464.6]]) assert.ok(Math.abs(hf.getHeight(x, z) - y) < 0.3, `the garden at ${x}, ${z}: ${hf.getHeight(x, z).toFixed(2)}, not ${y}`);
  // middles of the wells: nothing over their floors (the laser had no echo out of them)
  for (const [x, z] of [[-325.8, -520.8], [-326.4, -518.6], [-321.3, -531.2], [-320.6, -528.9], [-319.5, -532.3], [-310.9, -534.8], [-309.6, -534.5]]) { const y = seen(own, x, z); assert.ok(y < 470, `something at ${y.toFixed(2)} in the well at ${x}, ${z}`); }
  assert.ok(seen(own, -295, -529.2) < 478.3, 'the open half of the eastern well: a small court, 2.5 m down');
  // and no look into the hollow hotel: under the ring of a well stands a wall
  assert.ok(top(own, -325.8, -520.8) > 466, 'the well has a floor');
});

test('nothing of the surveyed heap is left behind the street front', () => {
  const ring = [-330.6, -496.5, -329.5, -491.2, -327.8, -480.5, -329, -474.2, -309, -481.2, -302, -482.8, -300, -484.8, -296, -485.8, -293, -485.4, -286.5, -488.8, -279.6, -491.6, -277.8, -495.8, -273.6, -497.9, -274.2, -502, -278, -513.5, -289, -524, -292.5, -531.2, -300, -530.8, -314, -533.3, -325, -515.5, -327.7, -509, -330, -504.5];
  const left = house.filter((P) => inRing((P[0] + P[3] + P[6]) / 3, (P[2] + P[5] + P[8]) / 3, ring));
  assert.equal(left.length, 0, `${left.length} triangles, e.g. at ${left.slice(0, 5).map((P) => [0, 1, 2].map((i) => ((P[i] + P[i + 3] + P[i + 6]) / 3).toFixed(1)).join(' ')).join('; ')}`);
});

test('the fronts of the court step back storey by storey, all of glass', () => {
  // from the middle of the garden towards each front, at half the height of every storey: how far to the first thing met
  const from = [-300, -501], hit = (y, dx, dz) => { let best = Infinity; for (const P of own) { const e = [P[3] - P[0], P[4] - P[1], P[5] - P[2]], f = [P[6] - P[0], P[7] - P[1], P[8] - P[2]], h = [-dz * f[1], dz * f[0] - dx * f[2], dx * f[1]], a = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(a) < 1e-9) continue; const s = [from[0] - P[0], y - P[1], from[1] - P[2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / a; if (u < 0 || u > 1) continue; const q = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (dx * q[0] + dz * q[2]) / a; if (v < 0 || u + v > 1) continue; const t = (f[0] * q[0] + f[1] * q[1] + f[2] * q[2]) / a; if (t > 0 && t < best) best = t; } return best; };
  for (const [name, dx, dz, ys] of [['north-east', 0.5, -0.866, [469.9, 472.2, 474.8]], ['south', -0.1, 0.995, [469.9, 472.2, 474.8]], ['west', -1, 0.02, [469.9, 472.2, 474.8, 477.5, 480.2, 482.8]]]) {
    const d = ys.map((y) => hit(y, dx, dz)); for (let i = 1; i < d.length; i++) assert.ok(d[i] - d[i - 1] > 0.3 && d[i] - d[i - 1] < 0.7, `${name}: storeys at ${d.map((v) => v.toFixed(2)).join(', ')} m`);
  }
});

test('one is held where the drawing shows a railing or a wall: nobody falls into a well or on to a roof', () => {
  const go = (x, z, x1, z1, t = 5) => { const y = world.groundAt(x, z, hf.getHeight(x, z) + 0.5).y, b = createBikeState({ x, z, y, heading: Math.atan2(x1 - x, -(z1 - z)) }, world); let low = b.y, way = 0; for (let i = 0; i < t * 120; i++) { stepBike(b, { throttle: 0.6, steer: 0, brake: 0, boost: false }, 1 / 120, world); low = Math.min(low, b.y); way = Math.hypot(b.x - x, b.z - z); } return { drop: y - low, way, at: [b.x, b.z] }; };
  for (const [x, z, x1, z1] of [[-327.5, -536, -318.9, -529.7], [-330, -533, -323.6, -519.8], [-322, -538, -318.9, -529.7], [-317, -538.6, -310.4, -532.9], [-327, -539, -300, -520]]) {
    const r = go(x, z, x1, z1); assert.ok(r.drop < 1.6 && r.way > 0.4, `from ${x}, ${z} towards ${x1}, ${z1}: fell ${r.drop.toFixed(1)} m, came ${r.way.toFixed(1)} m to ${r.at.map((v) => v.toFixed(1))}`);
  }
});

test('the hotel keeps to its share of triangles', () => {
  assert.ok(near.triangles < 34_000, `near ${near.triangles}`); assert.ok(far.triangles < 4200, `far ${far.triangles}`);
  for (const B of [near, far]) for (const p of Object.values(B.parts)) for (const k of ['pos', 'col', 'uv', 'nrm', 'pat']) assert.ok(p[k].every(Number.isFinite), k);
});
