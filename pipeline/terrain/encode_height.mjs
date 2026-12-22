#!/usr/bin/env node
// Compact, lossless runtime copy of the heightfield (perf: smaller data on the boot critical path).
//
//   node pipeline/terrain/encode_height.mjs
//
// Reads public/data/terrain/height.bin (+ meta.json), writes public/data/terrain/height.<checksum>.gz and
// the `encoded` entry of meta.json (only that entry; every other field is the terrain pipeline's). Format
// and decoder: src/core/heightfield.js (MED predictor residuals, zigzag, byte planes, gzip; 3.75 MB -> ~1.1 MB).
// Idempotent: same height.bin -> same file name and bytes; older height.*.gz are removed.
// Re-run after anything rewrites height.bin (bake_heightfield.py, condition_corridors.py). If you don't,
// the browser falls back to height.bin (meta stamp mismatch) and `npm test` fails (test/heightfield-encode.test.js).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { HEIGHT_ENCODING, encodeHeightPlanes, decodeHeights, heightChecksum, heightStamp } from '../../src/core/heightfield.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIR = path.join(ROOT, 'public', 'data', 'terrain');
const META = path.join(DIR, 'meta.json');

const metaText = fs.readFileSync(META, 'utf8');
const meta = JSON.parse(metaText);
const src = fs.readFileSync(path.join(DIR, meta.file || 'height.bin'));
const u16 = new Uint16Array(src.buffer.slice(src.byteOffset, src.byteOffset + src.byteLength));
if (u16.length !== meta.cols * meta.rows) throw new Error(`height.bin has ${u16.length} values, meta says ${meta.cols}x${meta.rows}`);

const checksum = heightChecksum(u16);
const planes = encodeHeightPlanes(u16, meta.cols, meta.rows);
// strategy FILTERED suits the residual planes (~1.5 % smaller than the default); mtime 0 in the gzip header
// keeps the output byte-identical between runs.
const gz = zlib.gzipSync(planes, { level: 9, memLevel: 9, strategy: zlib.constants.Z_FILTERED });

// round-trip check before anything is written
const back = decodeHeights(zlib.gunzipSync(gz), meta);
if (heightChecksum(back) !== checksum || Buffer.compare(Buffer.from(back.buffer), src) !== 0) throw new Error('round trip failed');

const file = `height.${checksum}.gz`;
const target = path.join(DIR, file);
if (!fs.existsSync(target) || !fs.readFileSync(target).equals(gz)) fs.writeFileSync(target, gz);
for (const f of fs.readdirSync(DIR)) if (/^height\..+\.gz$/.test(f) && f !== file) fs.unlinkSync(path.join(DIR, f));

const encoded = {
  file, format: HEIGHT_ENCODING, cols: meta.cols, rows: meta.rows, checksum,
  stamp: heightStamp(meta), bytes: gz.length, sourceBytes: src.length,
  step: 'pipeline/terrain/encode_height.mjs',
};
// Edit meta.json as text: replace/append only "encoded" (flat object), so the Python-written floats
// ("res": 2.0) and the other fields stay exactly as the terrain pipeline wrote them.
const entry = `"encoded": ${JSON.stringify(encoded)}`;
let out;
const re = /"encoded"\s*:\s*\{[^{}]*\}/;
if (re.test(metaText)) out = metaText.replace(re, entry);
else {
  const end = metaText.lastIndexOf('}');
  out = `${metaText.slice(0, end).replace(/\s*$/, '')},\n ${entry}\n}`;
}
JSON.parse(out); // still valid
if (out !== metaText) fs.writeFileSync(META, out);
console.log(`${file}: ${(gz.length / 1e6).toFixed(3)} MB (height.bin ${(src.length / 1e6).toFixed(2)} MB), checksum ${checksum}${out === metaText ? ', meta unchanged' : ', meta.encoded written'}`);
