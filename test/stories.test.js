import test from 'node:test';
import assert from 'node:assert/strict';
import { storyList, listWords, canListen, tellsItself, firstMessage } from '../src/ui/stories.js';

const L = [{ id: 'a', x: 0, z: -500 }, { id: 'b', x: 100, z: 0 }, { id: 'c', x: 0, z: 50 }, { id: 'd', x: -9, z: 0 }];
const guide = (voice, ids) => ({ settings: { voice }, has: (id) => ids.includes(id) });

test('list: found in the order of discovery, the others nearest first', () => {
  const { found, open } = storyList(L, new Set(['d', 'c', 'gone']), { x: 0, z: 0 });
  assert.deepEqual(found.map((l) => l.id), ['d', 'c']);
  assert.deepEqual(open.map((o) => [o.landmark.id, o.distance, o.direction]), [['b', 100, 'E'], ['a', 500, 'N']]);
});

test('listen again: only with her voice on and a recording', () => {
  assert.equal(canListen(guide(true, ['a']), 'a'), true);
  for (const n of [guide(false, ['a']), guide(true, []), { off: true }, undefined]) assert.equal(canListen(n, 'a'), false);
});

test('list: "listen again" is only promised when one can', () => {
  const some = { found: [L[0]], open: [{}, {}] }, all = { found: [L[0]], open: [] };
  assert.deepEqual(listWords(some, guide(true, ['a'])), { lead: '1 of 3 found. No order, no hurry.', found: 'Found: listen again' });
  assert.deepEqual(listWords(some, guide(false, ['a'])), { lead: '1 of 3 found. No order, no hurry.', found: 'Found' });
  assert.equal(listWords(all, guide(true, ['a'])).lead, 'All 1 found. Listen again whenever you like.');
  assert.equal(listWords(all, undefined).lead, 'All 1 found.');
});

test('card: without its text only when she is free to tell the story', () => {
  const her = (playing, o = guide(true, ['a'])) => ({ ...o, stats: () => ({ playing }) });
  assert.equal(tellsItself(her(null), 'a'), true);
  assert.equal(tellsItself(her('b'), 'a'), false, 'she is telling another one');
  assert.equal(tellsItself(her(null, guide(false, ['a'])), 'a'), false);
  assert.equal(tellsItself(undefined, 'a'), false);
});

test('first message: names her only when she is there', () => {
  assert.equal(firstMessage(19, guide(true, [])), 'Ride anywhere. Noélie has 19 stories for you.');
  for (const n of [guide(false, []), { off: true }, undefined]) assert.equal(firstMessage(19, n), 'Ride anywhere. 19 stories to discover.');
  assert.equal(firstMessage(0, undefined), 'Ride anywhere.');
});
