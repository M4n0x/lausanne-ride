// Kerbs that lay 0.5 to 6 m off (w20x): the step is where the laser of 2025 has it. The places below were measured apart from the tracing: medians of 10 cm strips
// over 5 m of street, the largest step (5 cm and more). pipeline/roads/SURVEY.md, step 21.
import test from 'node:test';
import assert from 'node:assert/strict';
import assets from '../src/core/assets.js';
import { sectionOf } from '../src/world/roads/edges.js';

const { ways } = await assets.loadJSON('roads/roads.json');
/** The point of a way nearest to (x, z): m along it, m to its right */
function on(w, x, z) {
  let best = { d: Infinity }, from = 0; const P = w.pts;
  for (let i = 2; i < P.length; i += 2) {
    const dx = P[i] - P[i - 2], dz = P[i + 1] - P[i - 1], l = Math.hypot(dx, dz); if (!l) continue;
    const u = Math.max(0, Math.min(1, ((x - P[i - 2]) * dx + (z - P[i - 1]) * dz) / l / l)), d = Math.hypot(x - P[i - 2] - dx * u, z - P[i - 1] - dz * u);
    if (d < best.d) best = { d, s: from + l * u, t: ((z - P[i - 1]) * dx - (x - P[i - 2]) * dz) / l };
    from += l;
  }
  return best;
}

test('the kerb runs where the laser has its step', () => {
  const off = [
    ['Avenue de Beaumont', 931.84, -876.48], ['Avenue de Beaumont', 900.07, -1019.19], ['Quai de Belgique', -317.01, 812.35], ['Chemin de Verdonnet', 887.94, -1290.49], ['Rue du Maupas', -567.13, -1139.8],
    ['Chemin des Croix-Rouges', -943.62, -740.04], ['Rue Caroline', 242.02, -697.55], ['Avenue Edouard-Dapples', -244.87, 39.06], ["Avenue d'Echallens", -1212.79, -1456.43], ['Rue Saint-Roch', -544.28, -1246.41],
    ['Rue Pierre-Viret', 131.13, -840.77], ['Rue des Glaciers', -159.2, -1373.38], ['Avenue de Rosemont', 84.9, -216.34], ['Avenue du Théâtre', 48.47, -550.56], ['Avenue Antoine-Michel-Servan', 2.91, 322.13],
    ['Rue Philippe-François-de-Langallerie', 356.43, -641.11], ['Chemin des Mouettes', -758.01, 565.63], ['Chemin de Bellerive', -1018.05, 418.38],
  ].map(([name, x, z]) => {
    const gaps = ways.filter((w) => w.name === name && w.e).map((w) => [w, on(w, x, z)]).filter(([, q]) => q.d < 14).map(([w, q]) => Math.abs(q.d - sectionOf(w).kerb(q.s, q.t > 0 ? 1 : -1)));
    return [name, x, z, Math.min(...gaps)];
  }).filter(([, , , gap]) => !(gap < 0.3));
  assert.deepEqual(off, []);
});
