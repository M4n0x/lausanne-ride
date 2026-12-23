// Node helper: the game's heightfield from public/data/terrain (height.bin, u16 LE).
import fs from 'node:fs';
import { Heightfield } from '../../src/core/heightfield.js';
export function loadHeightfield(root = new URL('../../public/data/terrain/', import.meta.url)) {
  const meta = JSON.parse(fs.readFileSync(new URL('meta.json', root)));
  const raw = fs.readFileSync(new URL(meta.file || 'height.bin', root));
  const u16 = new Uint16Array(raw.buffer, raw.byteOffset, raw.byteLength / 2);
  const f = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) f[i] = meta.offset + u16[i] * meta.scale;
  return new Heightfield(meta, f);
}
