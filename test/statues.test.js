// The statues of Lausanne (w19): each stands where it was measured, on the ground, as high as the laser of 2025 shows it, and is light enough.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { assets } from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { parseProps, PROPS_FILE } from '../src/world/props/format.js';
import { PARK, parkPoint } from '../src/world/props/parks.js';
import { STATUES } from '../src/world/props/statues.js';
import { buildModel } from '../src/world/props/geometry.js';
import { strokes } from '../src/core/letters.js';

const works = JSON.parse(fs.readFileSync(new URL('../pipeline/props/statues.json', import.meta.url)));
const park = parseProps(await assets.loadJSON(PROPS_FILE)).park, hf = await Heightfield.load();
const nearest = (k, x, z) => park.filter((p) => p.kind === k).reduce((a, p) => { const d = Math.hypot(p.x - x, p.z - z); return d < a[0] ? [d, p] : a; }, [Infinity, null]);
/** where src/world/props/index.js puts the foot of a thing */
const foot = (it) => { const { s: [w, , d] } = PARK[it.kind], g = (u, v) => hf.getHeight(...parkPoint(it, u * w * 0.425, v * d * 0.425)); return Math.min(g(0, 0), Math.min(g(1, 0), g(-1, 0), g(0, 1), g(0, -1)) + 0.12); };

test('every work stands within 1.5 m of its place and looks the right way', () => {
  assert.ok(works.length >= 25);
  for (const w of works) {
    const [d, p] = nearest(w.k, w.x, w.z);
    assert.ok(d < 1.5, `${w.n}: ${d.toFixed(2)} m off`);
    assert.ok(Math.abs(((p.heading * 180) / Math.PI - w.h + 540) % 360 - 180) < 2, `${w.n} looks to ${(p.heading * 180) / Math.PI}`);
  }
});

// [kind, x, z, the highest point of the laser survey in metres above sea level]
const TOPS = [['ladyOnDrum', -341.8, 839.5, 376.33], ['seatedScholar', -371.4, -648, 499.7], ['standingStatesman', -49.5, -968.3, 514.2], ['lionOnBlock', -556.3, -696, 495.4], ['lionOnBlock', -543, -691.7, 495.4],
  ['tallPlayers', -51.1, 666.6, 393.46], ['footballers', -5.9, 670.3, 394.39], ['brokenFace', 5.8, 728.6, 386.06], ['seatedMuse', 82.6, -525.6, 496.86], ['mottoSlab', 10.2, 657.9, 396.01], ['kneelingBather', 685.8, -493.5, 514.1], ['recliningWoman', 702.8, -560.5, 518.17], ['bandAmps', -490, -808.9, 480.8]];
test('as high as the laser shows them (0.3 m)', () => {
  for (const [k, x, z, top] of TOPS) {
    const [d, p] = nearest(k, x, z), g = buildModel(k, true); assert.ok(d < 1.5, k); g.computeBoundingBox();
    const y = foot(p) + g.boundingBox.max.y * p.sy; assert.ok(Math.abs(y - top) < 0.31, `${k} at ${x}, ${z}: top at ${y.toFixed(2)}, laser ${top}`);
  }
});

test('light: at most 2,500 triangles near and 300 far', () => {
  for (const k of Object.keys(STATUES)) {
    const [near, far] = [true, false].map((hi) => buildModel(k, hi).attributes.position.count / 3);
    assert.ok(near <= 2500 && far <= 300, `${k}: ${near} near, ${far} far`);
  }
});

test('the letters of the inscriptions exist, digits too', () => { for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') assert.ok(strokes(c, 1).length, c); });
