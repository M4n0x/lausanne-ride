import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PICTURE, CLOUDS, pictureUv, azimuth, domeDirections } from '../src/world/clouds/field.js';
import { CLOUD_SKY_GLSL, DOME_VERT, domeFrag } from '../src/world/clouds/shader.js';

const DIR = new URL('../public/data/clouds/', import.meta.url);
const RAD = Math.PI / 180;

test('cloud picture: present, small, CC0, and as the code expects it', () => {
  const meta = JSON.parse(fs.readFileSync(new URL('fair.json', DIR), 'utf8'));
  assert.equal(meta.license, 'CC0-1.0');
  assert.match(meta.url, /^https:\/\/polyhaven\.com\/a\//);
  for (const k of ['width', 'rows', 'e0', 'pow', 'bmax']) assert.equal(PICTURE[k], meta[k], k);
  assert.equal(PICTURE.file, `clouds/${meta.file}`);
  const b = fs.readFileSync(new URL(meta.file, DIR));
  assert.ok(b.length < 500e3, `${b.length} bytes`);
  assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP');
  assert.equal(b.toString('latin1', 12, 16), 'VP8 ', 'lossy WebP');
  assert.deepEqual([b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff], [meta.width, 2 * meta.rows]);
});

test('cloud picture: our sun faces the chosen spot, rows run from the horizon to the zenith', () => {
  const az = 235 * RAD, dir = (a, e) => [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)];
  const at = pictureUv(...dir(az, 0.5), az);
  assert.ok(Math.abs(((at.u - CLOUDS.facing / 360 + 0.5) % 1) - 0.5) < 1e-9);
  const from = (q) => ((q.u - at.u + 1.5) % 1) - 0.5; // shortest way round
  assert.ok(from(pictureUv(...dir(az + 0.1, 0.5), az)) > 0, 'clockwise');
  assert.ok(from(pictureUv(...dir(az, 0.5), az, 0.1)) < 0, 'drift moves the clouds clockwise');
  let last = -1;
  for (let e = 0; e <= 90; e += 5) { const { v } = pictureUv(...dir(1, e * RAD), az); assert.ok(v > last && v <= 1); last = v; }
  assert.ok(last > 0.999);
  assert.ok(Math.abs(azimuth({ x: 1, z: 0 }) - Math.PI / 2) < 1e-12, 'east = 90°');
});

test('cloud dome: closed ring of unit directions from below the horizon to the zenith, inside the far plane', () => {
  const { positions: p, index } = domeDirections(24, 8);
  let lo = 1, hi = -1;
  for (let i = 0; i < p.length; i += 3) { assert.ok(Math.abs(Math.hypot(p[i], p[i + 1], p[i + 2]) - 1) < 1e-6); lo = Math.min(lo, p[i + 1]); hi = Math.max(hi, p[i + 1]); }
  assert.ok(lo < 0 && hi > 0.99999);
  assert.ok(Math.max(...index) < p.length / 3);
  assert.ok(CLOUDS.radius < 60000);
});

test('cloud shader: every uniform is declared, explicit gradients (no seam), no integer literals', () => {
  const frag = domeFrag(null);
  for (const u of frag.match(/\bu[A-Z]\w+/g)) assert.match(frag, new RegExp(`uniform [^;]*\\b${u}\\b`), u);
  assert.equal(CLOUD_SKY_GLSL.match(/textureGrad\(/g).length, 2);
  assert.ok(!/texture2?D?\(/.test(CLOUD_SKY_GLSL.replace(/textureGrad\(/g, '')));
  assert.match(DOME_VERT, /57000\.0/);
  assert.ok(!/NaN|undefined/.test(frag + DOME_VERT));
});
