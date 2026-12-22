// The compact heightfield (public/data/terrain/height.<checksum>.gz, meta.encoded) must decode to exactly
// height.bin. Fails when height.bin changed without `node pipeline/terrain/encode_height.mjs`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { decodeHeights, encodeHeightPlanes, heightChecksum, usableEncoding } from '../src/core/heightfield.js';

const dir = fileURLToPath(new URL('../public/data/terrain/', import.meta.url));
const meta = JSON.parse(fs.readFileSync(dir + 'meta.json', 'utf8'));
const src = fs.readFileSync(dir + (meta.file || 'height.bin'));
const u16 = new Uint16Array(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength));
const STALE = 'run `node pipeline/terrain/encode_height.mjs`';

test('heightfield encoding: meta.encoded is present, current and decodes to height.bin exactly', () => {
  assert.ok(meta.encoded, `meta.json has no "encoded" entry: ${STALE}`);
  assert.ok(usableEncoding(meta), `meta.encoded does not match meta (stale stamp/grid): ${STALE}`);
  assert.equal(meta.encoded.checksum, heightChecksum(u16), `height.bin changed since it was encoded: ${STALE}`);
  const gz = fs.readFileSync(dir + meta.encoded.file);
  assert.equal(gz.length, meta.encoded.bytes);
  const out = decodeHeights(zlib.gunzipSync(gz), meta);
  assert.equal(out.length, u16.length);
  assert.ok(Buffer.from(out.buffer).equals(src), 'decoded heights differ from height.bin');
  assert.equal(heightChecksum(out), meta.encoded.checksum);
});

test('heightfield encoding: round trip on edge cases (wrap-around, extremes)', () => {
  const cols = 7, rows = 5;
  const g = new Uint16Array(cols * rows);
  const vals = [0, 65535, 1, 65534, 32768, 32767, 30000, 12, 0];
  for (let k = 0; k < g.length; k++) g[k] = vals[(k * 5) % vals.length] ^ (k * 2654435761 >>> 20);
  const back = decodeHeights(encodeHeightPlanes(g, cols, rows), { cols, rows });
  assert.deepEqual(Array.from(back), Array.from(g));
});

test('heightfield encoding: stale or foreign encodings are ignored', () => {
  assert.equal(usableEncoding({ ...meta, encoded: undefined }), null);
  assert.equal(usableEncoding({ ...meta, max: meta.max + 0.01 }), null, 'height.bin rewritten (max changed) -> fall back');
  assert.equal(usableEncoding({ ...meta, encoded: { ...meta.encoded, format: 'other' } }), null);
});
