import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBrain, HINT, STORIES, T } from '../src/world/noelie/brain.js';
import { boxState, PRESS } from '../src/world/noelie/box.js';
import { createVoice } from '../src/world/noelie/voice.js';
import { readSettings } from '../src/world/noelie/settings.js';
import { foot } from '../src/world/landmarks/spot.js';

const DATA = new URL('../public/data/', import.meta.url);
const json = (f) => JSON.parse(fs.readFileSync(new URL(f, DATA)));
const LANDMARKS = json('landmarks/landmarks.json').landmarks;
const CATHEDRAL = LANDMARKS.find((l) => l.id === 'cathedrale');
const LINES = json('noelie/fr.json'); // complete
const seconds = (id) => LINES[id]?.d ?? 4; // the rules hold for a line that is not recorded yet, too

/** A ride with a voice that takes as long as the real recordings. */
function ride({ missing = [], landmarks = LANDMARKS, at = { x: 1100, z: 1100 }, found = [], hold = false, deaf = false, begun = found.length > 0, greeted = [] } = {}) {
  const discovered = new Set(found);
  const log = [], shorts = [], greets = []; // shorts: which of them went without their last sentence
  let now = null;
  const voice = {
    has: (id) => !missing.includes(id),
    get busy() { return !!now; }, get id() { return now?.id ?? null; },
    get share() { return now ? Math.max(0, now.t) / now.d : 0; },
    get last() { return !!now && now.t >= (LINES[now.id]?.c.at(-1)[0] ?? 0); },
    say(id, { delay = 0, short = false } = {}) { assert.equal(now, null, 'never two lines at once'); now = { id, t: -delay, d: short ? LINES[id].c.at(-1)[0] : seconds(id) }; log.push(id); shorts.push(short); },
    stop() { now = null; },
    finish() { if (now) now.d = Math.min(now.d, (LINES[now.id]?.c ?? []).map(([s]) => s).find((s) => s > now.t) ?? now.t); }, // the sentence, not the line
  };
  const me = { x: at.x, y: 400, z: at.z, heading: 0, speed: 5, pitch: 0, hits: 0, lastHit: null };
  const brain = createBrain({ voice, landmarks, places: { cathedral: { x: 61, z: -911 } }, discovered, hold, begun, greeted, greet: (id) => greets.push(id), random: () => 0 });
  const go = (s, change) => {
    if (change) Object.assign(me, change);
    for (let i = 0; i < s * 20; i++) { if (now && !deaf) { now.t += 0.05; if (now.t >= now.d) now = null; } brain.update(0.05, me); }
  };
  const quiet = () => { for (let i = 0; i < 900 && voice.busy; i++) go(0.1); };
  const met = () => { go(3); quiet(); if (brain.asking) brain.event('bell'); quiet(); go(0.2); log.length = 0; }; // the greeting is over
  const near = (id) => { const l = foot(landmarks.find((k) => k.id === id)); Object.assign(me, { x: l.x, z: l.z }); discovered.add(id); brain.event('landmark:near', { landmark: landmarks.find((k) => k.id === id) }); };
  const hit = (speed, angle = 1.4, id = null) => { me.hits++; me.lastHit = { speed, angle, id }; go(0.1); };
  return { discovered, log, shorts, greets, me, brain, voice, go, quiet, met, near, hit };
}

test('greeting: with the bell, too early, and without', () => {
  let r = ride();
  r.go(1); assert.deepEqual(r.log, []);
  r.go(2); assert.deepEqual(r.log, ['hello']);
  r.quiet(); r.go(3); r.brain.event('bell'); r.go(0.1);
  assert.deepEqual(r.log, ['hello', 'hello-bell']);

  r = ride(); r.go(3); r.brain.event('bell'); r.go(0.2);
  assert.deepEqual(r.log, ['hello'], 'she finishes her sentence');
  r.go(1); assert.deepEqual(r.log, ['hello', 'hello-bell'], 'and does not ask for what she has heard');

  r = ride(); r.go(3); r.quiet(); r.go(T.answer - 1); assert.deepEqual(r.log, ['hello'], 'time to find the key');
  r.go(1.5); assert.deepEqual(r.log, ['hello', 'hello-silence']);
});

test('greeting: she is asking until the bell, T or her patience ends it; the greeting is over after her answer', () => {
  const state = (r) => [r.brain.asking, r.brain.greeting];
  let r = ride(); r.go(1); assert.deepEqual(state(r), [false, true], 'landing');
  r.go(2); assert.deepEqual(state(r), [false, true], 'she says hello first');
  r.go(LINES.hello.c.at(-1)[0] - 0.5); assert.deepEqual(state(r), [true, true], 'her question');
  r.quiet(); r.go(3); assert.deepEqual(state(r), [true, true]);
  r.brain.event('bell'); assert.deepEqual(state(r), [false, true], 'at once');
  r.quiet(); r.go(0.2); assert.deepEqual(state(r), [false, false]);
  r = ride(); r.go(3); r.brain.event('bell'); assert.deepEqual(state(r), [false, true], 'rang while she was still talking');
  r = ride(); r.go(3); r.quiet(); r.brain.event('ask'); assert.deepEqual(state(r), [false, false]);
  r = ride(); r.go(3); r.quiet(); r.go(T.answer + 0.5); assert.deepEqual(state(r), [false, true], 'no bell? fine');
  r.quiet(); r.go(0.2); assert.deepEqual(state(r), [false, false]);
});

test('the bell: calm answer, ladder, answering machine, forgiven', () => {
  const r = ride(); r.met();
  const ring = () => { r.brain.event('bell'); r.quiet(); r.go(1); };
  for (let i = 0; i < 7; i++) ring();
  assert.deepEqual(r.log, ['bell-1', 'bell-4', 'bell-5', 'bell-6', 'bell-7', 'bell-8', 'bell-9']);
  ring(); assert.equal(r.log.length, 7, 'she ignores it');
  r.me.speed = 0.5; r.go(T.ignore);
  ring(); assert.equal(r.log.at(-1), 'bell-10');
  r.go(T.forgive + 5); ring();
  assert.equal(r.log.at(-1), 'bell-2', 'another calm answer');
});

test('a sight: one story, never twice, not over another one', () => {
  const r = ride(); r.met();
  r.near('escaliers-du-marche'); r.go(2.5);
  assert.deepEqual(r.log, ['escaliers-du-marche']);
  r.near('palud'); r.go(1); r.hit(8); r.brain.event('bell');
  assert.deepEqual(r.log, ['escaliers-du-marche'], 'no crash, no bell, no other story in between');
  r.quiet(); r.go(2);
  assert.deepEqual(r.log, ['escaliers-du-marche', 'palud'], 'the next sight had to wait');
  r.quiet(); r.near('palud'); r.go(3); r.quiet();
  assert.equal(r.log.filter((id) => id === 'palud').length, 1);
});

test('a sight already left behind waits for the next visit; the cathedral comes first', () => {
  const r = ride(); r.met();
  r.near('flon'); r.go(2.5); r.near('tour-bel-air');
  r.go(1, { x: 1100, z: 1100 }); r.quiet(); r.go(3);
  assert.deepEqual(r.log, ['flon']);
  r.near('tour-bel-air'); r.go(2.5); assert.equal(r.log.at(-1), 'tour-bel-air');
  r.near('escaliers-du-marche'); r.near('cathedrale');
  r.quiet(); r.go(2);
  assert.equal(r.log.at(-1), 'cathedrale');
});

test('asking the way once all is found: to the cathedral, seen from where one looks, cuts in, third time, at the door', () => {
  const r = ride({ at: { x: 61, z: 0 }, found: LANDMARKS.map((l) => l.id) }); r.met();
  const ask = (heading) => { r.me.heading = heading; r.brain.event('ask'); const id = r.log.at(-1); r.quiet(); r.go(61, { speed: 0.5 }); r.quiet(); return id; };
  assert.equal(ask(0), 'way-ahead');
  assert.equal(ask(Math.PI), 'way-behind');
  assert.equal(ask(Math.PI / 2), 'way-left');
  assert.equal(ask(-Math.PI / 2 + 2 * Math.PI), 'way-right');
  for (let i = 0; i < 3; i++) { r.brain.event('ask'); r.quiet(); }
  assert.equal(r.log.at(-1), 'way-again');
  r.go(61); Object.assign(r.me, { z: -760 }); r.brain.event('ask'); assert.equal(r.log.at(-1), 'way-close');
  r.quiet(); Object.assign(r.me, { z: -880 }); r.brain.event('ask'); assert.equal(r.log.at(-1), 'way-here');
});

test('a story cut off early by a question is told on the next visit', () => {
  const r = ride(); r.met();
  r.near('gare'); r.go(5); r.brain.event('ask'); r.quiet();
  assert.ok(!r.brain.stats().told.includes('gare'));
  r.near('gare'); r.go(3);
  assert.equal(r.log.at(-1), 'gare');
});

test('what happens to the rider', () => {
  const r = ride(); r.met();
  r.hit(2); r.hit(9, 0.2); assert.deepEqual(r.log, [], 'a touch or a scrape is no crash');
  r.hit(8, 1.4, 'car'); r.hit(8, 1.4, 'bus'); r.hit(8, 1.4, 'shore:pedalo'); r.quiet(); assert.deepEqual(r.log, [], 'a car is no wall: "Is the wall all right?"');
  r.hit(8); r.quiet(); assert.deepEqual(r.log, ['crash']);
  r.go(5); r.hit(8); r.quiet(); assert.equal(r.log.at(-1), 'crash-again');
  r.go(5); r.hit(8); assert.equal(r.log.length, 2, 'enough of that');
  r.brain.event('player:splash'); r.quiet(); assert.equal(r.log.at(-1), 'splash');
  r.brain.event('player:respawn', { reason: 'water' }); r.quiet(); assert.equal(r.log.at(-1), 'splash');
  r.brain.event('player:splash'); r.quiet(); assert.equal(r.log.at(-1), 'splash-again');
  r.brain.event('player:respawn', { reason: 'key' }); r.quiet(); assert.equal(r.log.at(-1), 'respawn');
  r.brain.event('dock:found', {}); r.quiet(); assert.equal(r.log.at(-1), 'dock');
  r.go(2, { speed: 13 }); r.quiet(); assert.equal(r.log.at(-1), 'fast');
  r.go(21, { speed: 0 }); r.quiet(); assert.equal(r.log.at(-1), 'stop');
  r.go(70); assert.equal(r.log.at(-1), 'stop-long');
});

test('uphill, downhill, and a jump that is neither', () => {
  const r = ride(); r.met();
  r.go(20, { speed: 2, pitch: 0.12 }); assert.ok(r.log.includes('steep'));
  r.quiet(); r.log.length = 0;
  Object.assign(r.me, { x: 0, z: 1100, y: 300, pitch: 0, speed: 5 }); r.go(12);
  assert.ok(!r.log.includes('downhill'), 'teleported');
  for (let i = 0; i < 30; i++) { r.me.y -= 1; r.go(0.4); }
  assert.ok(r.log.includes('downhill'));
});

test('her joke: the bell is the laugh', () => {
  for (const laugh of [true, false]) {
    const r = ride({ missing: ['romans', 'women-vote', 'steep', 'stairs'] }); r.met();
    for (let i = 0; i < 60 && r.log.at(-1) !== 'joke'; i++) r.go(5, { speed: 5, pitch: 0.07 });
    assert.equal(r.log.at(-1), 'joke');
    r.quiet(); r.go(1);
    if (laugh) r.brain.event('bell'); else r.go(T.laugh);
    assert.equal(r.log.at(-1), laugh ? 'joke-bell' : 'joke-silence');
  }
});

test('an hour of riding: nothing said twice by itself, long breaks, she runs out in the end', () => {
  const r = ride(); r.met();
  let talk = 0;
  for (let s = 0; s < 3600; s++) { r.go(1, { pitch: s % 200 < 60 ? 0.07 : 0 }); talk += r.voice.busy; }
  assert.equal(new Set(r.log).size, r.log.length);
  assert.ok(r.log.length > 10 && talk / 3600 < 0.3, `${r.log.length} lines, ${talk} s`);
});

test('a missing recording is skipped', () => {
  const r = ride({ missing: ['hello', 'gare', 'way-ahead', 'way-close', 'bell-4'] });
  r.go(3); assert.deepEqual(r.log, []);
  r.near('gare'); r.go(5); assert.deepEqual(r.log, []);
  r.brain.event('bell'); r.quiet(); r.brain.event('bell');
  assert.deepEqual(r.log, ['bell-1', 'bell-5']);
});

/** One sight on an empty plain, the rider passing it at `off` m beside its circle, northwards. */
const PLAIN = [{ id: 'gare', x: 0, z: 0, radius: 50 }];
const pass = (o = {}) => { const r = ride({ landmarks: PLAIN, ...o, at: { x: -170, z: 2000 } }); r.met(); r.go(HINT.quiet + 1); return r; };
/** Rides on in the direction of heading at 5 m/s. */
const roll = (r, s) => { for (let i = 0; i < s * 10; i++) { r.me.x += Math.sin(r.me.heading) * 0.5; r.me.z -= Math.cos(r.me.heading) * 0.5; r.go(0.1); } };

test('a hint: only when the sight is near and no longer ahead, once, and the pointer leaves when one rides on', () => {
  const r = pass(); r.me.z = 160;
  assert.deepEqual([r.log, r.brain.pointer], [[], null]);
  roll(r, 8); assert.deepEqual(r.log, [], 'still ahead: she waits');
  roll(r, 14); assert.deepEqual(r.log, ['hint-right']);
  assert.deepEqual(r.brain.pointer, { id: 'gare', named: false });
  roll(r, seconds('hint-right') + T.point + 1); assert.equal(r.brain.pointer, null);
  r.go(HINT.rest); r.me.z = 60; roll(r, 20);
  assert.equal(r.log.filter((id) => id.startsWith('hint-')).length, 1, 'never insists');
});

test('a hint followed: the pointer stays on a detour and leaves on arrival', () => {
  const r = pass(); r.me.z = 20; roll(r, 1);
  assert.deepEqual(r.brain.pointer, { id: 'gare', named: false });
  r.me.heading = Math.PI / 2; roll(r, 6);
  r.me.heading = 0; roll(r, 9); assert.ok(r.brain.pointer, 'a street that turns away');
  r.go(60, { speed: 0 }); assert.ok(r.brain.pointer, 'a rest');
  Object.assign(r.me, { x: 0, z: 40, speed: 5 }); r.go(0.1); assert.equal(r.brain.pointer, null);
});

test('no hint: standing, talking, found, unrecorded, too soon after a line or a hint', () => {
  let r = pass(); r.go(1, { z: 0, speed: 0 }); assert.equal(r.brain.pointer, null);
  r = pass({ found: ['gare'] }); r.go(1, { z: 0 }); assert.equal(r.brain.pointer, null);
  r = pass({ missing: ['gare'] }); r.go(1, { z: 0 }); assert.equal(r.brain.pointer, null);
  r = pass(); r.brain.event('bell'); r.quiet(); r.go(HINT.quiet - 2, { z: 0 }); assert.equal(r.brain.pointer, null); r.go(3); assert.ok(r.brain.pointer);
  const row = [0, 1, 2, 3].map((i) => ({ id: ['gare', 'flon', 'palud', 'rumine'][i], x: 0, z: -1000 * i, radius: 50 }));
  r = pass({ landmarks: row });
  const hints = () => r.log.filter((id) => id.startsWith('hint-')).length;
  const at = (i, s) => { r.go(1, { z: 600 - 1000 * i }); r.go(s, { z: -1000 * i }); };
  at(0, 1); at(1, HINT.rest - 40); assert.equal(hints(), 1, 'at least 3 minutes apart');
  r.go(60); assert.equal(hints(), 2);
  let shown = false; at(2, 0);
  for (let i = 0; i < HINT.rest + 60; i++) { r.go(1, { z: -2000 }); shown ||= r.brain.pointer?.id === 'palud'; }
  assert.ok(shown); assert.equal(hints(), HINT.same, 'the same words at most twice, then only the pointer');
});

/** A newcomer 110 m south of the first sight, greeted and standing. */
const CASTLE = [{ id: 'gare', x: 0, z: 0, radius: 50 }, { id: 'flon', x: 0, z: -500, radius: 50 }];
const arrive = (o = {}) => { const r = ride({ landmarks: CASTLE, at: { x: 0, z: 110 }, ...o }); r.me.speed = 0; r.met(); r.go(2); return r; };

test('the first story: after the greeting, as soon as the rider rides, without its name, once', () => {
  const r = arrive(); r.go(10); assert.deepEqual([r.log, r.brain.pointer], [[], null], 'still standing');
  r.go(0.2, { speed: 5 }); assert.deepEqual(r.log, ['hint-ahead']);
  assert.deepEqual(r.brain.pointer, { id: 'gare', named: false });
  r.quiet(); roll(r, 11); assert.ok(r.brain.pointer, 'all the way');
  r.near('gare'); r.go(3); assert.equal(r.brain.pointer, null); assert.equal(r.log.at(-1), 'gare');
  r.quiet(); r.go(20); assert.equal(r.log.filter((id) => id.startsWith('hint-')).length, 1);
});

test('the first story: an invitation only', () => {
  let r = arrive(); r.go(0.2, { speed: 5 }); r.me.heading = Math.PI; roll(r, 20);
  assert.equal(r.brain.pointer, null, 'rode the other way');
  roll(r, 30); assert.deepEqual(r.log.filter((id) => id.startsWith('hint-')), ['hint-ahead'], 'she does not insist');
  r = arrive({ found: ['flon'] }); r.go(5, { speed: 5 }); assert.deepEqual([r.log, r.brain.pointer], [[], null], 'not a newcomer');
  r = arrive({ at: { x: 0, z: 400 } }); r.go(5, { speed: 5 }); r.go(5, { z: 110 }); assert.deepEqual(r.log, [], 'nothing near at the start');
  r = arrive(); r.brain.event('ask'); r.quiet(); r.go(1, { x: 200 }); r.go(5, { speed: 5 }); assert.deepEqual(r.log, ['hint-ahead'], 'has already asked');
  r = arrive({ missing: ['hint-ahead'] }); r.go(5, { speed: 5 }); assert.deepEqual([r.log, r.brain.pointer?.id], [[], 'gare'], 'not recorded: the arrow alone');
});

test('the first story: reached before the bell was rung, she stops waiting and tells it', () => {
  const r = ride({ landmarks: CASTLE, at: { x: 0, z: 110 } }); r.go(3); r.quiet(); r.go(2);
  r.near('gare'); r.go(2.5); assert.deepEqual(r.log, ['hello', 'gare']); assert.equal(r.brain.asking, false);
});

test('a first ride starts with the bell: she holds the rider until it rings, however long it takes', () => {
  const r = ride({ landmarks: CASTLE, at: { x: 0, z: 110 }, hold: true }); r.me.speed = 0;
  assert.equal(r.brain.holding, true); r.go(1.2); assert.deepEqual(r.log, ['hello'], 'she does not let them wait'); assert.equal(r.brain.asking, false, 'she says hello first');
  r.quiet(); r.go(120); assert.deepEqual(r.log, ['hello'], 'no "no bell? fine"'); assert.deepEqual([r.brain.holding, r.brain.asking, r.brain.greeting], [true, true, true]);
  r.brain.event('ask'); r.go(1); assert.deepEqual([r.log.length, r.brain.holding, r.brain.pointer], [1, true, null], 'T is no bell');
  r.brain.event('bell'); assert.deepEqual([r.brain.holding, r.brain.asking], [false, false], 'free at once');
  r.go(1); assert.deepEqual(r.log, ['hello', 'hello-bell']); r.quiet(); r.go(1.5); r.go(1, { speed: 5 }); assert.equal(r.log.at(-1), 'hint-ahead', 'then the first story');
});

const ASKS = LINES.hello.c.at(-1)[0]; // s into her greeting: "ring your bell"
test('a first ride: the bell waits until she asks for it', () => {
  const r = ride({ hold: true }), state = () => [r.brain.holding, r.brain.asking];
  r.go(0.3); r.brain.event('bell'); assert.deepEqual(state(), [true, false], 'before she has said a word');
  r.go(0.6 + ASKS - 0.5); r.brain.event('bell'); assert.deepEqual(state(), [true, false], 'while she says who she is');
  r.go(0.7); assert.deepEqual(state(), [true, true], 'now she asks'); assert.deepEqual(r.log, ['hello'], 'nothing was cut off');
  r.brain.event('bell'); assert.deepEqual(state(), [false, false], 'free at once'); r.go(0.5); assert.deepEqual(r.log, ['hello', 'hello-bell'], 'in the middle of her question: she stops asking');
});

test('a first ride: she can not be heard: the key is there all the same, and rings', () => {
  const r = ride({ hold: true, deaf: true }); r.go(T.helloHeld + T.unheard - 0.2); assert.equal(r.brain.asking, false);
  r.go(0.4); assert.equal(r.brain.asking, true); r.brain.event('bell'); assert.equal(r.brain.holding, false);
});

test('back again: a short welcome instead of the whole greeting, no bell, never the same twice in a row', () => {
  const back = (o) => { const r = ride({ hold: true, begun: true, ...o }); r.go(T.hello + 0.2); return r; }, OLD = { missing: ['hello-back-1', 'hello-back-2', 'hello-back-all'] };
  let r = back(OLD); assert.deepEqual(r.log, ['bell-10']); assert.deepEqual([r.brain.asking, r.brain.greeting], [false, true]);
  r.brain.event('bell'); r.quiet(); r.go(0.2); assert.deepEqual([r.log, r.brain.greeting], [['bell-10'], false], 'she is talking already');
  r.brain.event('bell'); r.go(0.6); assert.equal(r.log.at(-1), 'bell-1', 'then the bell is a bell');
  const heard = []; for (let i = 0; i < 4; i++) { r = back({ greeted: [...heard] }); assert.deepEqual(r.greets, r.log); heard.push(r.log[0]); }
  assert.deepEqual(heard, ['hello-back-1', 'hello-back-2', 'bell-10', 'hello-back-1']); assert.equal(back({ greeted: ['hello-back-2', 'bell-10', 'hello-back-1'] }).log[0], 'hello-back-2', 'the one heard longest ago');
  const all = LANDMARKS.map((l) => l.id); assert.equal(back({ found: all, greeted: ['hello-back-1'] }).log[0], 'hello-back-all'); assert.equal(back({ found: all, greeted: ['hello-back-all'] }).log[0], 'hello-back-1');
  r = back({ missing: ['hello-back-1', 'hello-back-2', 'bell-10'] }); assert.deepEqual([r.log, r.brain.greeting], [[], false], 'nothing recorded: she stays silent');
});

test('back again: T cuts in, a ring before her welcome changes nothing, a sight they stand at has its story afterwards', () => {
  let r = ride({ begun: true }); r.go(1); r.brain.event('bell'); r.go(T.hello); assert.deepEqual(r.log, ['hello-back-1']); r.go(1); assert.equal(r.voice.id, 'hello-back-1', 'not cut off');
  r.brain.event('ask'); r.go(0.5); assert.match(r.log.at(-1), /^hint-/);
  r = ride({ landmarks: CASTLE, begun: true }); r.near('gare'); r.go(3); r.quiet(); r.go(3); assert.deepEqual(r.log, ['hello-back-1', 'gare']);
});

test('nobody is held who has been here before, or when she can not ask', () => {
  let r = ride({ hold: true, found: ['gare'] }); assert.equal(r.brain.holding, false);
  r = ride({ hold: true, begun: true }); assert.equal(r.brain.holding, false, 'rode, but found nothing yet');
  r = ride(); assert.equal(r.brain.holding, false);
  r = ride({ hold: true, missing: ['hello'] }); r.go(2); assert.deepEqual([r.brain.holding, r.brain.greeting], [false, false], 'not recorded');
  r = ride({ hold: true }); r.go(3); r.brain.reset(); assert.equal(r.brain.holding, true, 'another language: she asks again'); r.go(1.2); assert.deepEqual(r.log, ['hello', 'hello']);
  r.quiet(); assert.equal(r.brain.asking, true); r.brain.release(); assert.equal(r.brain.holding, false, 'her voice is switched off');
});

test('a first ride: a sight reached while she waits has its story after the bell', () => {
  const r = ride({ landmarks: CASTLE, at: { x: 0, z: 110 }, hold: true }); r.me.speed = 0; r.go(2); r.quiet(); r.near('gare'); r.go(5);
  assert.deepEqual([r.log, r.brain.holding], [['hello'], true]); r.brain.event('bell'); r.go(1); r.quiet(); r.go(3); assert.deepEqual(r.log, ['hello', 'hello-bell', 'gare']);
});

test('T: the nearest sight not found yet, with its name, for as long as it takes; all found: the cathedral', () => {
  const two = [...PLAIN, { id: 'flon', x: 0, z: 900, radius: 50 }];
  const r = ride({ landmarks: two, at: { x: -400, z: 300 } }); r.met();
  r.brain.event('ask'); assert.equal(r.log.at(-1), 'hint-right');
  assert.deepEqual(r.brain.pointer, { id: 'gare', named: true });
  r.go(120, { speed: 0.5 }); assert.ok(r.brain.pointer);
  r.go(1, { x: -400 - T.lost - 20 }); assert.equal(r.brain.pointer, null, 'rode off');
  r.near('gare'); r.go(2); r.quiet(); r.go(1); r.brain.event('ask');
  assert.equal(r.brain.pointer.id, 'flon'); assert.equal(r.log.at(-1), 'hint-behind');
  const all = ride({ at: { x: 61, z: 0 }, found: LANDMARKS.map((l) => l.id) }); all.met();
  all.brain.event('ask'); assert.equal(all.log.at(-1), 'way-ahead'); assert.deepEqual(all.brain.pointer, { id: 'cathedrale', named: true });
});

test('T: a story without a recording is still one to find', () => {
  const r = ride({ landmarks: [...PLAIN, { id: 'cathedrale', x: 0, z: -900, radius: 50 }], found: ['cathedrale'], missing: ['gare'], at: { x: -400, z: 300 } }); r.met();
  r.brain.event('ask'); assert.deepEqual(r.brain.pointer, { id: 'gare', named: true });
});

test('"that\'s all of them" comes back when something cuts it off', () => {
  const r = ride({ landmarks: PLAIN }); r.met();
  r.near('gare'); r.go(3); r.quiet(); r.go(2); assert.equal(r.log.at(-1), 'all-found');
  r.hit(8); r.quiet(); r.go(3); r.quiet(); r.go(3);
  assert.deepEqual(r.log.slice(-3), ['all-found', 'crash', 'all-found']);
  r.quiet(); r.go(3); assert.equal(r.log.filter((id) => id === 'all-found').length, 2);
});

test('"that\'s all of them": after the last story, whatever the number, and not again on the next day', () => {
  for (const n of [3, 19]) {
    const some = LANDMARKS.slice(0, n), before = some.slice(0, -1).map((l) => l.id);
    const r = ride({ landmarks: some, found: before }); r.met();
    r.near(some[0].id); r.go(3); r.quiet(); r.go(3); assert.ok(!r.log.includes('all-found'));
    r.near(some.at(-1).id); r.go(3); r.quiet(); r.go(2); assert.equal(r.log.at(-1), 'all-found');
    const next = ride({ landmarks: some, found: some.map((l) => l.id) }); next.met();
    next.near(some[0].id); next.go(3); next.quiet(); next.go(5); assert.ok(!next.log.includes('all-found'));
  }
});

test('listen again: cuts in, and counts as told', () => {
  const r = ride(); r.met();
  r.brain.event('bell'); r.go(1); r.brain.event('tell', { id: 'gare' });
  assert.equal(r.log.at(-1), 'gare'); r.quiet(); r.go(0.2);
  assert.ok(r.brain.stats().told.includes('gare'));
});

test('Parc de Milan: "extra time is up on the hill" only for those who have not heard the story up there', () => {
  const hears = (o, before = () => {}) => { const r = ride(o); r.met(); before(r); r.near('parc-de-milan'); r.go(2); assert.equal(r.voice.id, 'parc-de-milan'); const short = r.shorts.at(-1); r.quiet(); r.go(0.2); assert.ok(r.brain.heard('parc-de-milan'), 'told, with or without it'); return short; };
  const up = (r, s) => { r.near('montriond'); r.go(s); if (s < 9) r.brain.event('ask'); r.quiet(); r.go(2); };
  assert.equal(hears(), false, 'the park first: she sends them up');
  assert.equal(hears({}, (r) => up(r, 30)), true, 'the hill first');
  assert.equal(hears({ found: ['montriond'] }), true, 'the hill on an earlier day');
  assert.equal(hears({}, (r) => up(r, 3)), false, 'cut off early up there: that story is still to be heard');
  const r = ride(); r.met(); r.near('montriond'); r.go(2); assert.equal(r.shorts.at(-1), false, 'the story of the hill is always whole'); r.quiet(); r.go(1);
  r.brain.event('tell', { id: 'parc-de-milan' }); assert.equal(r.shorts.at(-1), true, 'the same with the key E');
});

test('Parc de Milan: its last sentence is the one about the hill, and nothing before it is, in every language', () => {
  for (const [lang, hill] of [['fr', /colline/i], ['de', /hügel/i], ['en', /hill/i]]) {
    const words = json(`noelie/${lang}.json`)['parc-de-milan'].c.map(([, w]) => w);
    assert.match(words.at(-1), hill, lang); assert.doesNotMatch(words.slice(0, -1).join(' '), hill, lang); assert.equal(words.at(-1).match(/[.!?](\s|$)/g).length, 1, `${lang}: one sentence, no more`);
  }
});

const box = (o) => boxState({ line: null, caption: '', target: null, named: false, landmarks: LANDMARKS, ...o });
const GARE = LANDMARKS.find((l) => l.id === 'gare');

test('dialog: a story has its icon and the name of its sight', () => {
  assert.deepEqual(box({ line: 'gare', caption: 'Hop.' }), { tile: 'story', name: GARE.name, words: 'Hop.' });
  assert.equal(box({ line: 'gare', caption: 'Hop.', target: CATHEDRAL }).tile, 'story', 'the arrow comes back afterwards');
});
test('dialog: any other line has no icon', () => {
  assert.deepEqual(box({ line: 'crash', caption: 'Aïe.' }), { tile: null, name: '', words: 'Aïe.' });
  assert.deepEqual(box({ line: 'great-fire', caption: 'Feu.' }), { tile: null, name: '', words: 'Feu.' }, 'not one of the list');
});
test('dialog: the arrow comes with her hint, a name only when asked, and stays without words', () => {
  assert.deepEqual(box({ line: 'hint-left', caption: 'Psst.', target: GARE }), { tile: 'way', name: '', words: 'Psst.' });
  assert.deepEqual(box({ line: 'hint-left', caption: 'Psst.', target: GARE, named: true }), { tile: 'way', name: GARE.name, words: 'Psst.' });
  assert.deepEqual(box({ line: 'crash', caption: 'Aïe.', target: GARE, named: true }), { tile: 'way', name: '', words: 'Aïe.' });
  assert.deepEqual(box({ target: GARE, named: true }), { tile: 'way', name: '', words: '' });
});
test('dialog: arrow and words come together, but another line does not hide the arrow', () => {
  assert.equal(box({ line: 'hint-left', target: GARE, starting: true }).tile, null);
  assert.equal(box({ line: 'crash', target: GARE, starting: true }).tile, 'way');
});
test('dialog: subtitles off, the arrow stays, a story leaves nothing on the screen', () => {
  assert.deepEqual(box({ line: 'hint-left', target: GARE }), { tile: 'way', name: '', words: '' });
  assert.deepEqual(box({ line: 'gare' }), { tile: null, name: '', words: '' });
});

test('at a post: her story starts at once, small talk makes way, another story does not', () => {
  const r = ride(); r.met(); r.brain.event('player:splash'); r.go(2); assert.equal(r.voice.id, 'splash');
  r.near('gare'); r.go(1); assert.equal(r.voice.id, 'gare', 'small talk makes way'); assert.deepEqual([r.brain.telling, r.brain.heard('gare')], [true, false]);
  r.near('flon'); r.go(2); assert.equal(r.voice.id, 'gare', 'one story at a time'); r.quiet(); assert.deepEqual([r.brain.telling, r.brain.heard('gare')], [false, true]);
});

test('at a post: cut off early, the story is still to be heard, and comes on the next visit', () => {
  const r = ride(); r.met(); r.near('gare'); r.go(3); r.brain.event('ask'); r.quiet(); assert.equal(r.brain.heard('gare'), false);
  r.near('gare'); r.go(2); assert.equal(r.voice.id, 'gare'); r.quiet(); assert.equal(r.brain.heard('gare'), true);
});

test('the way leads to the post, not to the middle of the sight', () => {
  const l = [{ id: 'gare', x: 0, z: 0, post: [100, 400, 0], look: [0, 410, 0], open: 5 }], r = ride({ landmarks: l, at: { x: 100, z: 300 } }); r.met(); r.brain.event('ask');
  assert.equal(r.log.at(-1), 'hint-ahead'); r.go(1, { x: 96, z: 6 }); assert.ok(r.brain.pointer, 'not there yet'); r.go(0.1, { x: 99, z: 2 }); assert.equal(r.brain.pointer, null);
});

test('dialog: in the ring without seeing the sight: an arrow and how to look there', () => {
  assert.deepEqual(box({ look: true }), { tile: 'way', name: '', words: '', look: true });
  assert.deepEqual(box({ look: true, line: 'bell-1', caption: 'Oui ?', target: GARE }), { tile: 'way', name: '', words: 'Oui ?', look: true }, 'more important than her arrow');
  assert.equal(box({ look: true, asking: true, question: 'Un coup de sonnette.' }).tile, 'bell', 'the first ride begins with the bell');
});

test('dialog: she asks for the bell: her question stays, the key too, and nothing else', () => {
  const asking = { asking: true, question: 'Un coup de sonnette.' };
  assert.deepEqual(box({ line: 'hello', caption: 'Un coup de sonnette.', ...asking }), { tile: 'bell', name: '', words: 'Un coup de sonnette.' });
  assert.deepEqual(box({ ...asking, target: GARE }), { tile: 'bell', name: '', words: 'Un coup de sonnette.' }, 'she waits');
  assert.deepEqual(box({ asking: true, question: '' }), { tile: 'bell', name: '', words: '' }, 'subtitles off');
  assert.equal(box({ line: 'hello', caption: 'Bonjour.' }).tile, null, 'she has not asked yet');
});
test('dialog: the key is explained in every language she speaks', () => {
  for (const lang of ['fr', 'de', 'en']) assert.ok(PRESS[lang].length === 2 && PRESS[lang].every(Boolean), lang);
});

test('data: every line has its recording, captions in order and no tags', () => {
  const needed = [...STORIES, 'hint-ahead', 'hint-left', 'hint-right', 'hint-behind', 'all-found'];
  for (const lang of ['fr', 'de', 'en']) {
    const lines = json(`noelie/${lang}.json`);
    assert.deepEqual(needed.filter((id) => !lines[id]), [], `${lang}: not recorded`);
    for (const [id, { d, c }] of Object.entries(lines)) {
      assert.ok(fs.statSync(new URL(`noelie/${lang}/${id}.mp3`, DATA)).size > 3000, `${lang}/${id}`);
      assert.ok(c.length && c[0][0] === 0 && c.every(([t, s], i) => t < d && s && !/[<>]/.test(s) && (!i || t > c[i - 1][0])), `${lang}/${id}`);
    }
  }
  for (const id of STORIES) assert.ok(LINES[id] && LANDMARKS.some((l) => l.id === id), id);
});

test('voice: waits for the first key, pauses, one line, never stuck on a broken file', async () => {
  const sources = [], param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime(v) { this.value = v; } });
  const ac = {
    currentTime: 0, state: 'suspended', destination: {},
    resume() { ac.state = 'running'; return Promise.resolve(); }, suspend() { ac.state = 'suspended'; return Promise.resolve(); },
    createGain: () => ({ gain: param(), connect() {}, disconnect() {} }),
    createBufferSource: () => { const s = { connect() {}, start(t) { s.started = t; }, stop(t) { s.stopped = t; } }; sources.push(s); return s; },
    decodeAudioData: async (b) => { if (b === 'broken') throw new Error('broken'); return {}; },
  };
  const v = createVoice({ load: async (id) => id, createContext: () => ac });
  const tick = () => new Promise((r) => setTimeout(r));
  v.setLines({ a: { d: 2, c: [[0, 'One'], [1, 'Two']] }, broken: { d: 1, c: [[0, 'x']] } });
  assert.deepEqual([v.lastWords('a'), v.lastWords('nothing')], ['Two', '']);
  v.say('a'); await tick(); v.update(0.1);
  assert.ok(v.busy); assert.equal(v.caption(), '', 'not heard, not written');
  v.unlock(); await tick();
  assert.equal(sources.length, 1); assert.equal(v.caption(), 'One'); assert.equal(v.last, false); ac.currentTime = 1.2; assert.equal(v.caption(), 'Two'); assert.equal(v.last, true);
  v.hold(true); assert.equal(ac.state, 'suspended'); v.unlock(); assert.equal(ac.state, 'suspended', 'a key in the menu starts nothing');
  v.hold(false); assert.equal(ac.state, 'running');
  v.stop(); assert.ok(!v.busy && sources[0].stopped > 1.2, 'faded out');
  v.say('a'); await tick(); ac.currentTime += 0.4; v.finish(); v.finish(); const cut = sources.pop(); assert.ok(v.busy, 'she finishes her sentence');
  assert.ok(Math.abs(cut.stopped - (cut.started + 1)) < 0.01, `${cut.stopped - cut.started}`); cut.onended(); assert.ok(!v.busy);
  v.say('a'); await tick(); ac.currentTime += 1.5; v.finish(); assert.ok(!v.busy, 'the last sentence: at once'); sources.pop(); v.finish();
  v.say('a', { short: true }); await tick(); const short = sources.pop(); assert.ok(Math.abs(short.stopped - (short.started + 1)) < 0.01, 'without its last sentence');
  ac.currentTime = short.started + 0.98; assert.equal(v.caption(), 'One', 'which is not written either'); short.onended(); assert.ok(!v.busy);
  v.say('a', { delay: 0.5 }); await tick(); v.update(0.3); assert.equal(sources.length, 1); v.update(0.3); assert.equal(sources.length, 2);
  sources[0].onended?.(); assert.ok(v.busy, 'the end of an old line does not end this one');
  sources[1].onended(); assert.ok(!v.busy);
  const { warn } = console; console.warn = () => {};
  v.say('broken'); await tick(); console.warn = warn; assert.ok(!v.busy);
  v.say('nothing'); assert.ok(!v.busy);
});

test('settings: voice and subtitles are on until switched off', () => {
  const storage = (v) => ({ getItem: () => v });
  assert.deepEqual(readSettings({ storage: storage('{"lang":"fr","voice":false}') }), { voice: false, subtitles: true });
  assert.deepEqual(readSettings({ storage: storage('broken') }), { voice: true, subtitles: true });
  assert.deepEqual(readSettings(), { voice: true, subtitles: true });
});
