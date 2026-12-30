// pipeline/rebuild.sh builds the whole town: a step that is missing there leaves old data in the game without a word
// (w19: the houses of Ouchy were repaired and drawn as before, for two days).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const BY_HAND = ['avatars', 'noelie']; // made once from downloaded figures; nothing in the town changes them

test('rebuild.sh runs every build step of the pipeline', () => {
  const sh = readFileSync(at('pipeline/rebuild.sh'), 'utf8').split('\n').map((l) => l.replace(/(^|\s)#.*$/, '')).join('\n');
  const steps = readdirSync(at('pipeline'), { withFileTypes: true }).filter((d) => d.isDirectory() && ['build.py', 'build.mjs'].some((f) => existsSync(at(`pipeline/${d.name}/${f}`)))).map((d) => d.name);
  assert.ok(steps.length > 15, `${steps.length} steps`);
  assert.deepEqual(steps.filter((s) => !BY_HAND.includes(s) && !new RegExp(`(^|[\\s/])${s}(?=[\\s/;]|$)`, 'm').test(sh)), []);
});

test('the ground is made with the metro tracks of the same run', () => {
  const sh = readFileSync(at('pipeline/rebuild.sh'), 'utf8'), ground = sh.slice(sh.indexOf('ground() {'), sh.indexOf('shells() {'));
  const metro = ground.indexOf('pipeline/metro/build.py'), bake = ground.indexOf('pipeline/terrain/condition_corridors.py');
  assert.ok(metro > 0 && bake > 0 && metro < bake, 'the ground would follow the tracks of the last run');
});
