// Dumps the procedural fields as PNGs (reports/clouds/fields/) for inspection: node reports/clouds/dump-fields.mjs
import sharp from 'sharp';
import fs from 'node:fs';
import { buildCumulusField, cirrusFieldBuilder, packField, CLOUDS, cumulusThickness } from '../../src/world/clouds/field.js';
fs.mkdirSync('reports/clouds/fields', { recursive: true });
const cu = buildCumulusField();
const ci = cirrusFieldBuilder();
for (let j = 0; j < ci.size; j++) ci.row(j);
const f = packField(cu, ci.out);
const N = CLOUDS.covSize;
for (const [name, ch] of [['cumulus', 0], ['cirrus', 1], ['grad', 2]]) {
  const g = new Uint8Array(N * N);
  for (let i = 0; i < N * N; i++) g[i] = f[i * 4 + ch];
  await sharp(g, { raw: { width: N, height: N, channels: 1 } }).png().toFile(`reports/clouds/fields/${name}.png`);
}
// thickness over a 80 km world window around Lausanne (north up)
const S = 512, span = 80000, g = new Uint8Array(S * S);
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
  const x = -40000 + (i / S) * span, z = -40000 + (j / S) * span;
  g[j * S + i] = Math.min(255, cumulusThickness(f, N, x, z) / 8);
}
await sharp(g, { raw: { width: S, height: S, channels: 1 } }).png().toFile('reports/clouds/fields/thickness-world.png');
console.log('ok');
