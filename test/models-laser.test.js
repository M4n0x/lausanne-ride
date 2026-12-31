// The models made by hand at the height the laser survey of 2025 gives: one point for each roof level that was wrong before (tools/models-off-laser.py finds them, w19).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawnRoofs, W, N } from '../tools/drawn-roofs.mjs';

const { M, O, models } = await drawnRoofs();
const at = (x, z) => { const k = Math.floor(z + N / 2) * W + Math.floor(x + W / 2); return { y: M[k], model: O[k] < 0 ? models[-1 - O[k]] : null }; };
/** [model, what, x, z, level of the laser] */
const LEVELS = [
  ['flon', 'cinema', -555, -870, 494.3], ['flon', 'school, east half', -588, -808, 490.7], ['flon', 'school, west half', -608, -816, 489.5], ['flon', 'school, small house', -561, -800, 490.8],
  ['flon', 'MAD', -514, -858, 493.3], ['flon', 'warehouse west', -489, -849, 491.5], ['flon', 'warehouse east', -461, -839, 491.5], ['flon', 'glass roof between the warehouses', -475, -845, 485.9],
  ['flon', 'membrane house', -453, -796, 494.2], ['flon', 'green glass house', -566, -837, 494.2],
  ['flon', 'Bel-Air, terrace of the tower', -387, -866.9, 543.9], ['flon', 'Bel-Air, penthouse', -386, -872, 546.5], ['flon', 'Bel-Air, attic north of the tower', -381.7, -882, 518],
  ['flon', 'Bel-Air, hall', -402, -873, 498.7], ['flon', 'Bel-Air, attic on Rue de Geneve', -420, -872, 517.5], ['flon', 'Bel-Air, canopy over Rue de Geneve', -425, -864, 493.8],
  ['poste', 'yard', -62, -532, 494.4], ['poste', 'raised roof over the front', -55, -563, 530.8],
  ['mcba', 'yard for the machines in the west', -729.2, -444.9, 464.9], ['mcba', 'deck in the west', -715.7, -438.2, 467.3], ['mcba', 'deck in the middle', -663.2, -419.9, 467.3], ['mcba', 'upper edge of a north light', -701.4, -439.9, 469.1],
  ['mcba', 'edge in the south', -706.5, -424.9, 469.25], ['mcba', 'engine shed, ridge', -660.5, -405.4, 462.5], ['mcba', 'engine shed, west slope', -668.6, -406.1, 457.8],
  ['chuv', 'terrace west of the slab', 703, -1140, 576.6], ['chuv', 'terrace south-east of the slab', 743, -1130, 576.4], ['chuv', 'slab', 714, -1140, 621.5],
  ['enfants', 'patio', 594, -1338, 591.2], ['enfants', 'box on the long wing', 643, -1311, 590.4],
];

test('models by hand: their roofs lie within 1 m of the laser of 2025', () => {
  const bad = LEVELS.map(([k, what, x, z, y]) => ({ k, what, y, is: at(x, z) })).filter(({ k, y, is }) => is.model !== k || Math.abs(is.y - y) > 1);
  assert.deepEqual(bad.map((q) => `${q.k}, ${q.what}: ${q.is.y.toFixed(1)} (${q.is.model}), laser ${q.y}`), []);
});
