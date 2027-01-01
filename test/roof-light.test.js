// Flat roofs of ordinary houses looked like clouds, white and blue in patches: (1) the aerial photo's own shadows lay on them, as dark blue shapes with white between them, whatever the sun of the game
// does; (2) a roof gets 2.3 times the light of the sky, for its sunlit neighbours, but that light was as blue as the zenith: in the evening shade a grey roof came out bright blue, beside a dark street.
// The functions of the shader run here as JavaScript.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOF_LIGHT, roofLevel, roofPattern, roofSky } from '../src/world/buildings/roof-light.js';

const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, src = (f) => readFileSync(new URL(`../src/world/${f}`, import.meta.url), 'utf8');
const SKY = [0.62, 0.7, 1.18];   // light of the open evening sky on a level roof, measured in the picture: a grey roof in the shade has 2.06 times as much blue as red

test('flat roofs: a shadow in the aerial photo leaves no shape, and no blue', () => {
  const shade = roofPattern([0.55, 0.62, 0.78], 1, 0), sun = roofPattern([1.6, 1.52, 1.4], 1, 0);
  assert.ok(lum(shade) > 0.82 && lum(shade) < 0.97, `a shadow on the photo: ${lum(shade).toFixed(2)} of the roof's light`); assert.ok(lum(sun) > 1.03 && lum(sun) < 1.2, `beside it ${lum(sun).toFixed(2)}`);
  assert.ok(lum(sun) / lum(shade) < 1.4, `between them ${(lum(sun) / lum(shade)).toFixed(2)} times`); for (const c of [shade, sun]) assert.ok(Math.max(...c) - Math.min(...c) < 0.03, `coloured: ${c.map((v) => v.toFixed(3))}`);
});

test('a planted roof keeps more of its patches, a tiled one all of them as before', () => {
  const r = [0.7, 0.9, 0.7], green = roofPattern(r, 1, 1), bare = roofPattern(r, 1, 0); assert.ok(1 - lum(green) > 1.3 * (1 - lum(bare)), 'a meadow on a roof is as even as gravel');
  const m = (0.6 + 0.8 + 1.1) / 3, old = [0.6, 0.8, 1.1].map((v) => 1 + 0.75 * (m + 0.6 * (v - m) - 1)); roofPattern([0.6, 0.8, 1.1], 0, 0).forEach((v, i) => assert.ok(Math.abs(v - old[i]) < 0.002, 'tiles changed'));
  for (const [level, plants] of [[0, 0], [1, 0], [1, 1]]) roofPattern([1, 1, 1], level, plants).forEach((v) => assert.ok(Math.abs(v - 1) < 1e-6, 'a photo without a pattern leaves the colour alone'));
});

test('flat roofs: grey in the shade, not blue, and darker than in the sun; slopes keep their light', () => {
  const flat = roofSky(SKY, 1); assert.ok(flat[2] / flat[0] < 1.35, `${(flat[2] / flat[0]).toFixed(2)} times as much blue as red`); assert.ok(flat[2] >= flat[0], 'shade is not warmer than the sun');
  assert.ok(lum(flat) / lum(SKY) > 1.3 && lum(flat) / lum(SKY) < 1.8, `${(lum(flat) / lum(SKY)).toFixed(2)} times the sky`); roofSky(SKY, 0).forEach((v, i) => assert.ok(Math.abs(v - 2.3 * SKY[i]) < 1e-6, 'a slope'));
});

test('which roofs count as flat: gravel and sheet from a low slope on, tiles only where they are level', () => {
  const up = (deg) => Math.cos((deg * Math.PI) / 180); assert.equal(roofLevel(up(0), 4), 1); assert.equal(roofLevel(up(12), 3), 1); assert.ok(roofLevel(up(25), 3) > 0.2 && roofLevel(up(25), 3) < 0.9); assert.equal(roofLevel(up(40), 3), 0);
  assert.equal(roofLevel(up(25), 1), 0); assert.equal(roofLevel(up(5), 1), 1); assert.equal(roofLevel(-1, 4), 1, 'seen from below'); assert.match(ROOF_LIGHT, /float roofLevel\(float up, float code\)/);
});

test('both the ordinary houses and those made by hand use it', () => {
  assert.match(ROOF_LIGHT, /vec3 roofPattern\(vec3 ratio, float level, float plants\)/); assert.match(ROOF_LIGHT, /vec3 roofSky\(vec3 light, float level\)/);
  for (const f of ['buildings/facade.js', 'hero-palud/index.js']) { const s = src(f); assert.match(s, /ROOF_LIGHT/, f); assert.match(s, /roofSky\(reflectedLight\.indirectDiffuse/, f); assert.doesNotMatch(s, /indirectDiffuse \*= 2\.3/, f); }
  assert.match(src('buildings/facade.js'), /roofPattern\(bPat/);
});
