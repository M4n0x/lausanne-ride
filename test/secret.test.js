import test from 'node:test';
import assert from 'node:assert/strict';
import { createSecret, listen } from '../src/player/secret.js';
import { setLang, t } from '../src/lang/index.js';

const type = (s, text, { from = 0, every = 150 } = {}) => [...text].map((c, i) => s.press(c, from + i * every));

test('secret: the word is heard once it is complete, in any case, and again', () => {
  const s = createSecret('!tdah');
  assert.deepEqual(type(s, '!tdah'), ['part', 'part', 'part', 'part', 'done']);
  assert.equal(type(s, '!TDAH', { from: 5000 }).at(-1), 'done');
  assert.equal(type(s, '!t!tdah', { from: 9000 }).at(-1), 'done', 'started over');
});

test('secret: the keys of the game stay the keys of the game', () => {
  const s = createSecret('!tdah');
  assert.deepEqual(type(s, 'tdah'), ['no', 'no', 'no', 'no'], 'without the !');
  assert.deepEqual(type(s, '!tw', { from: 3000 }), ['part', 'part', 'no']); assert.deepEqual(type(s, 'dah', { from: 3450 }), ['no', 'no', 'no'], 'another key ends it');
  s.press('!', 9000); assert.equal(s.press('t', 12000), 'no', 'too slow');
});

test('secret: Shift (for the !) and a key that repeats do not disturb it', () => {
  const s = createSecret('!tdah');
  assert.equal(s.press('Shift', 0), 'no'); s.press('!', 10); assert.equal(s.press('Shift', 20), 'no');
  s.press('t', 100); assert.equal(s.press('t', 600, true), 'part', 'held: still hers'); s.press('d', 700); assert.equal(s.press('w', 750, true), 'no', 'W is held all the while');
  s.press('a', 800); assert.equal(s.press('h', 900), 'done');
});

test('secret: turbo on and off, with a message, and none of its keys reaches the game', () => {
  let heard = null; const target = { addEventListener: (type, fn, capture) => { assert.equal(type, 'keydown'); assert.equal(capture, true, 'before everybody else'); heard = fn; }, removeEventListener: () => { heard = null; } };
  const said = [], ctx = { state: 'ride', events: { emit: (n, e) => said.push([n, e.text]) } }, player = { turbo: false }, off = listen(ctx, player, target);
  let time = 0; const press = (key, more = {}) => { const e = { key, timeStamp: time += 100, stopped: false, preventDefault() {}, stopImmediatePropagation() { this.stopped = true; }, ...more }; heard(e); return e.stopped; };
  setLang('fr');
  try {
    assert.deepEqual([...'!tdah'].map((c) => press(c)), [true, true, true, true, true]); assert.equal(player.turbo, true); assert.deepEqual(said, [['toast', t('turbo.on')]]);
    assert.equal(press('h'), false, 'H is the help again');
    for (const c of '!tdah') press(c); assert.equal(player.turbo, false); assert.equal(said.at(-1)[1], t('turbo.off'));
    ctx.state = 'paused'; for (const c of '!tdah') assert.equal(press(c), false); assert.equal(player.turbo, false, 'only while riding');
    ctx.state = 'ride'; for (const c of '!tdah') assert.equal(press(c, { metaKey: true }), false); assert.equal(player.turbo, false);
  } finally { setLang('en'); }
  off(); assert.equal(heard, null);
});
