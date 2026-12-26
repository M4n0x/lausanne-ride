// Paving of the Rue Adrien-Pichard, the Place du 14-Juin and the streets beside them (w19, report 88): aerial photo of 2023, photos of the place, OpenStreetMap.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { decodeAreas, rowPaved, ROW_PAVING } from '../src/world/roads/build.js';

const gz = (p) => zlib.gunzipSync(fs.readFileSync(new URL('../public/data/' + p, import.meta.url)));
const raw = gz('roads/areas.bin.gz'), A = decodeAreas(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
/** The paving at a place: [material, vertex] */
function paving(x, z) {
  for (const m of ['pavers', 'slabs', 'gravel', 'asphalt']) for (let t = 0, g = A[m]; t < g.idx.length; t += 3) {
    const P = [0, 1, 2].map((k) => [g.xz[2 * g.idx[t + k]] / 20 - x, g.xz[2 * g.idx[t + k] + 1] / 20 - z]), s = P.map((p, k) => { const q = P[(k + 1) % 3]; return p[0] * q[1] - p[1] * q[0]; });
    if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) return [m, g.idx[t]];
  }
  return ['none', -1];
}

test('Rue Adrien-Pichard: rows of small pale pavers, slabs at the crossing, and no setts of the next street in streets that have none (report 88)', () => {
  for (const [x, z] of [[-259.5, -902], [-258.7, -897], [-256.5, -888]]) {
    const [m, v] = paving(x, z);
    assert.equal(m, 'slabs', `at ${x}, ${z}`);
    assert.ok(rowPaved(A.slabs, v), `laid in rows at ${x}, ${z}`);
    assert.ok(Math.min(...A.slabs.tone.slice(3 * v, 3 * v + 3)) > 70, `pale at ${x}, ${z}`);
  }
  for (const [x, z, want, name] of [[-262, -917, 'slabs', 'Place du 14-Juin'], [-255, -913, 'slabs', 'Rue Haldimand at the church'], [-207, -860, 'slabs', 'Place Grand-Saint-Jean, north of the seam'], [-212, -846.5, 'pavers', 'Place Grand-Saint-Jean, south of it'], [-295, -900, 'asphalt', 'Rue Haldimand, west'],
    [-159.7, -878, 'asphalt', 'Rue de la Louve'], [-180, -908, 'pavers', 'Rue Saint-Laurent, east'], [-180.5, -840.6, 'pavers', 'Ruelle Grand-Saint-Jean']]) assert.equal(paving(x, z)[0], want, name);
  assert.equal(ROW_PAVING.length, 1);
});
