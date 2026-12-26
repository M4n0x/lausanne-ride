import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createBrain, STORIES, T } from '../src/world/noelie/brain.js';
import { createVoice } from '../src/world/noelie/voice.js';
import { readSettings } from '../src/world/noelie/settings.js';

const DATA = new URL('../public/data/', import.meta.url);
const json = (f) => JSON.parse(fs.readFileSync(new URL(f, DATA)));
const LANDMARKS = json('landmarks/landmarks.json').landmarks;
const CATHEDRAL = LANDMARKS.find((l) => l.id === 'cathedrale');
const LINES = json('noelie/fr.json'); // complete

/** A ride with a voice that takes as long as the real recordings. */
function ride({ missing = [], landmarks = LANDMARKS, at = { x: 1100, z: 1100 } } = {}) {
  const log = [];
  let now = null;
  const voice = {
    has: (id) => !!LINES[id] && !missing.includes(id),
    get busy() { return !!now; }, get id() { return now?.id ?? null; },
    get share() { return now ? Math.max(0, now.t) / now.d : 0; },
    say(id, { delay = 0 } = {}) { assert.equal(now, null, 'never two lines at once'); now = { id, t: -delay, d: LINES[id].d }; log.push(id); },
    stop() { now = null; },
  };
  const me = { x: at.x, y: 400, z: at.z, heading: 0, speed: 5, pitch: 0, hits: 0, lastHit: null };
  const brain = createBrain({ voice, landmarks, places: { cathedral: { x: 61, z: -911 } }, random: () => 0 });
  const go = (s, change) => {
    if (change) Object.assign(me, change);
    for (let i = 0; i < s * 20; i++) { if (now) { now.t += 0.05; if (now.t >= now.d) now = null; } brain.update(0.05, me); }
  };
  const quiet = () => { for (let i = 0; i < 900 && voice.busy; i++) go(0.1); };
  const met = () => { go(3); quiet(); brain.event('bell'); quiet(); go(0.2); log.length = 0; }; // the greeting is over
  const near = (id) => { const l = landmarks.find((k) => k.id === id); Object.assign(me, { x: l.x, z: l.z }); brain.event('landmark:near', { landmark: l }); };
  const hit = (speed, angle = 1.4) => { me.hits++; me.lastHit = { speed, angle }; go(0.1); };
  return { log, me, brain, voice, go, quiet, met, near, hit };
}

test('greeting: with the bell, too early, and without', () => {
  let r = ride();
  r.go(1); assert.deepEqual(r.log, []);
  r.go(2); assert.deepEqual(r.log, ['hello']);
  r.quiet(); r.go(3); r.brain.event('bell'); r.go(0.1);
  assert.deepEqual(r.log, ['hello', 'hello-bell']);

  r = ride(); r.go(3); r.brain.event('bell'); r.go(1);
  assert.deepEqual(r.log, ['hello'], 'she finishes first');
  r.quiet(); assert.deepEqual(r.log, ['hello', 'hello-bell']);

  r = ride(); r.go(3); r.quiet(); r.go(T.answer + 0.5);
  assert.deepEqual(r.log, ['hello', 'hello-silence']);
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
  r.brain.event('bell', { source: 'docks' }); assert.equal(r.log.at(-1), 'bell-2', 'a check-in is no ring');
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

test('asking the way: seen from where one looks, cuts in, third time, at the door', () => {
  const r = ride({ at: { x: 61, z: 0 } }); r.met();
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
  r.hit(8); r.quiet(); assert.deepEqual(r.log, ['crash']);
  r.go(5); r.hit(8); r.quiet(); assert.equal(r.log.at(-1), 'crash-again');
  r.go(5); r.hit(8); assert.equal(r.log.length, 2, 'enough of that');
  r.brain.event('player:splash'); r.quiet(); assert.equal(r.log.at(-1), 'splash');
  r.brain.event('player:respawn', { reason: 'water' }); r.quiet(); assert.equal(r.log.at(-1), 'splash');
  r.brain.event('player:splash'); r.quiet(); assert.equal(r.log.at(-1), 'splash-again');
  r.brain.event('player:respawn', { reason: 'key' }); r.quiet(); assert.equal(r.log.at(-1), 'respawn');
  r.brain.event('dock:checkin', {}); r.quiet(); assert.equal(r.log.at(-1), 'dock');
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

test('"all eighteen" is only said while there are eighteen', () => {
  const eighteen = LANDMARKS.filter((l) => STORIES.has(l.id));
  assert.equal(eighteen.length, 18);
  for (const landmarks of [eighteen, [...eighteen, { id: 'x', x: 0, z: 0, radius: 1 }]]) {
    const r = ride({ landmarks }); r.met();
    for (const l of landmarks) { r.near(l.id); r.go(3); r.quiet(); r.go(1.5); r.quiet(); }
    r.go(3);
    assert.equal(r.log.includes('all-18'), landmarks.length === 18);
  }
});

test('data: every line has its recording, captions in order and no tags', () => {
  for (const lang of ['fr', 'de', 'en']) {
    const lines = json(`noelie/${lang}.json`);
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
  v.say('a'); await tick(); v.update(0.1);
  assert.ok(v.busy); assert.equal(v.caption(), '', 'not heard, not written');
  v.unlock(); await tick();
  assert.equal(sources.length, 1); assert.equal(v.caption(), 'One'); ac.currentTime = 1.2; assert.equal(v.caption(), 'Two');
  v.hold(true); assert.equal(ac.state, 'suspended'); v.unlock(); assert.equal(ac.state, 'suspended', 'a key in the menu starts nothing');
  v.hold(false); assert.equal(ac.state, 'running');
  v.stop(); assert.ok(!v.busy && sources[0].stopped > 1.2, 'faded out');
  v.say('a', { delay: 0.5 }); await tick(); v.update(0.3); assert.equal(sources.length, 1); v.update(0.3); assert.equal(sources.length, 2);
  sources[0].onended?.(); assert.ok(v.busy, 'the end of an old line does not end this one');
  sources[1].onended(); assert.ok(!v.busy);
  const { warn } = console; console.warn = () => {};
  v.say('broken'); await tick(); console.warn = warn; assert.ok(!v.busy);
  v.say('nothing'); assert.ok(!v.busy);
});

test('settings: chosen, then the browser\'s language, then English', () => {
  const storage = (v) => ({ getItem: () => v });
  assert.equal(readSettings({ languages: ['it-CH', 'de-CH', 'fr'] }).lang, 'de');
  assert.equal(readSettings({ languages: ['it'] }).lang, 'en');
  assert.equal(readSettings({ storage: storage('{"lang":"fr","voice":false}'), languages: ['de'] }).lang, 'fr');
  assert.equal(readSettings({ storage: storage('{"voice":false}') }).voice, false);
  assert.deepEqual(readSettings({ storage: storage('broken') }), { lang: 'en', voice: true, subtitles: true });
});
