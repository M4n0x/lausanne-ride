// What Noélie says and when. Pure JS (no DOM, no audio), so every rule can be tested: test/noelie.test.js.
//   const brain = createBrain({ voice, landmarks, places, random });
//   brain.update(dt, me)          every frame of the ride; me = { x, y, z, heading, speed, pitch, hits, lastHit }
//   brain.event(type, payload)    'bell' | 'ask' | 'landmark:near' | 'player:splash' | 'player:respawn' | 'dock:found'
// voice: { has(id), say(id, { delay, short }), stop(), finish(), busy, id, share, last }  (one line at a time; finish = this sentence, not the rest;
//   share = how much of it was heard, 0..1; last = she has got to its last sentence; short = without its last sentence)
// hold: the rider stands at the start. A first ride (nothing found) then begins with the bell: `holding` until it rings. It counts once she
//   has asked for it (`asking`); a ring before that is just a ring.
// begun: they come back to their ride. Then she only says one of WELCOME, the one heard longest ago: greeted = ids, the latest last; greet(id) = said now.
// Time is the game's own: nothing moves on while it is paused.

import { wayTo, side } from './way.js';
import { foot, ZONE } from '../landmarks/spot.js';

export const STORIES = new Set(['port-ouchy', 'chateau-ouchy', 'denantou', 'musee-olympique', 'gare', 'plateforme-10', 'montbenon', 'flon', 'pont-chauderon',
  'grand-pont', 'tour-bel-air', 'saint-francois', 'mon-repos', 'tribunal-federal', 'palud', 'escaliers-du-marche', 'rumine', 'chateau-saint-maire', 'cathedrale',
  'parc-de-milan', 'montriond']);

/** The last sentence of this story sends the rider on to that sight: nothing for somebody who has heard what there is to hear there. */
const SENDS_TO = { 'parc-de-milan': 'montriond' };
const TOWN = new Set(['romans', 'great-fire', 'hammer', 'first-woman', 'women-vote', 'hidden-colours', 'wine']);
const CALM = ['bell-1', 'bell-2', 'bell-3'];
const WELCOME = ['hello-back-1', 'hello-back-2', 'bell-10'], WELCOME_ALL = 'hello-back-all'; // …once every story is found
const NO_WALL = new Set(['car', 'bus', 'moto', 'shore:pedalo']); // "Is the wall all right?" is not for these
const LADDER = ['bell-4', 'bell-5', 'bell-6', 'bell-7', 'bell-8', 'bell-9'];

export const T = {
  hello: 2,          // s after landing…
  helloHeld: 0.8,    // …and when the rider has to wait for her
  unheard: 5,        // s without a sound from her on a first ride, about when she would have asked: the key is shown and counts all the same
  answer: 15,        // s she waits for the first ring: the key is still to be found
  forgive: 60,       // s without a ring: back to calm answers
  ignore: 60,        // s of silence after the answering machine
  laugh: 5,          // s for the bell after her joke
  gapShort: 32,      // s of quiet riding before the next line…
  gapStory: 45,      // …after a story
  gapSilence: 120,   // …after "I'll be quiet for a while"
  heard: 0.6,        // a story cut off after this share counts as told
  keep: 45,          // m from its post: a story still waits for its turn
  point: 10,         // s the pointer stays after her words…
  facing: 1,         // …unless the rider has turned to within this of the sight (rad)
  lost: 60,          // m further than the closest so far: rode off
};
/** She only hints at a sight that is about to be missed: near, and no longer ahead. */
export const HINT = { reach: 150, side: 1.1, late: 40, quiet: 10, rest: 180, same: 2 };

export function createBrain({ voice, landmarks: all = [], places = {}, discovered = new Set(), hold = false, begun = false, greeted = [], greet = () => {}, random = Math.random }) {
  const landmarks = all.map((l) => (l.post ? { ...l, ...foot(l), radius: ZONE } : l)); // she thinks of the posts: there one hears and sees
  const told = new Set(), said = new Set(), last = new Map(), before = new Set(discovered); // before: found on an earlier ride
  const waiting = [];                       // sights whose story has not had its turn
  const sights = new Map(landmarks.map((l) => [l.id, l]));
  const open = () => landmarks.filter((l) => !discovered.has(l.id));
  const incomplete = open().length > 0;     // the last sight is still to be found in this ride
  const newcomer = discovered.size === 0;   // no story yet
  const back = begun || !newcomer;
  let holding = hold && !back && voice.has('hello'); // the bike stays until the bell rings
  const first = holding ? T.helloHeld : T.hello;
  let inviting = newcomer;                  // the first story is still to be offered
  const closest = new Map(), hinted = new Set(), spoken = new Map(); // m beyond each circle | sights | times per line
  let finished = false, pointer = null, hintAt = -Infinity;
  let t = 0, me = null, phase = 'landing', phaseAt = 0, wasBusy = false, current = null;
  let quiet = 0, gap = T.gapShort, storyNext = true;
  let early = false;                        // rang before she had finished her greeting
  let unheard = 0;                          // s she should have been saying hello on a first ride, without a sound
  let rung = false, rings = 0, ringAt = -Infinity, deafUntil = -Infinity, machine = false;
  let jokeAt = -1, libraryAt = -Infinity, asks = [];
  let hits = null, still = 0, steepFor = 0, fastFor = 0, top = null, climbing = 0;

  const ago = (id) => t - (last.get(id) ?? -Infinity);
  /** Say it unless it isn't recorded in this language or was said less than `rest` s ago. */
  function say(id, { delay = 0, rest = 0, cut = false } = {}) {
    if (!voice.has(id) || ago(id) < rest) return false;
    if (voice.busy) {
      if (!cut) return false;
      ended(voice.share);
      voice.stop();
    }
    const next = SENDS_TO[id];
    voice.say(id, { delay, short: !!next && (told.has(next) || before.has(next)) });
    current = id; wasBusy = true;
    last.set(id, t); said.add(id);
    return true;
  }
  /** The current line is over, or was cut off after `share` of it. */
  function ended(share = 1) {
    const id = current;
    current = null; wasBusy = false; quiet = 0;
    if (!id) return;
    if (STORIES.has(id)) {
      if (share < T.heard) return;          // another time, on the next visit
      told.add(id); gap = T.gapStory; storyNext = false;
      if (id === 'rumine') libraryAt = t;
    } else if (TOWN.has(id)) {
      if (share < T.heard) said.delete(id);
      gap = T.gapStory; storyNext = false;
    } else if (id === 'quiet') gap = T.gapSilence;
    else gap = T.gapShort;
    if (id === 'all-found' && share < T.heard) said.delete(id); // the only ending: it comes again
    if (phase === 'back') phase = 'ride';
    if (id === 'hello' && phase === 'hello') {
      phase = early ? 'ride' : 'answer'; phaseAt = t;
      if (early) say('hello-bell', { delay: 0.3 });
    }
    if (id === 'joke' && share === 1) jokeAt = t;
    if (id === 'bell-9') { deafUntil = t + T.ignore; machine = true; }
  }
  const inStory = () => voice.busy && (STORIES.has(current) || TOWN.has(current));
  const distance = (p) => (p && me ? Math.hypot(me.x - p.x, me.z - p.z) : Infinity);

  // ---------------------------------------------------------------- the bell
  /** She has asked for it (the last sentence of her greeting, and the silence after it), or can't be heard on a first ride. */
  const asking = () => phase === 'answer' || (phase === 'hello' && !early && (voice.last || !voice.busy || unheard > T.unheard));
  function ring() {
    if (holding && !asking()) return;
    rung = true; holding = false;
    if (phase === 'landing') { early = !back; return; }
    if (phase === 'hello') { early = true; voice.finish(); return; } // no need to ask for it any more
    if (phase === 'answer') {
      phase = 'ride';
      say('hello-bell', { delay: 0.7 });
      return;
    }
    if (jokeAt >= 0) { jokeAt = -1; if (say('joke-bell', { delay: 0.5 })) return; }
    if (voice.busy || t < deafUntil) return; // she is talking, or on the answering machine
    if (t - libraryAt < 180 && distance(sights.get('rumine')) < sights.get('rumine').radius + 30 && say('bell-library', { delay: 0.4, rest: 600 })) { ringAt = t; return; }
    if (t - ringAt > T.forgive) rings = 0;
    ringAt = t;
    if (machine) { machine = false; rings = 0; if (say('bell-10', { delay: 0.6 })) return; }
    if (rings === 0) {
      const calm = CALM.filter((id) => voice.has(id)).sort((a, b) => ago(b) - ago(a)); // the one unheard for longest
      const never = calm.filter((id) => !last.has(id));
      rings = 1;
      say(never.length ? never[0] : calm[0], { delay: 0.5 });
      return;
    }
    while (rings <= LADDER.length) if (say(LADDER[rings++ - 1], { delay: 0.4 })) return;
    rings = 0;
  }

  // ---------------------------------------------------------------- the way
  function point(l, named) {
    pointer = { id: l.id, named, best: Infinity, age: 0, taken: named };
  }
  function ask() {
    if (!me || phase === 'landing' || holding) return;
    if (phase !== 'ride') phase = 'ride';
    inviting = false;
    const left = open(), recorded = left.filter((l) => voice.has(l.id)); // without a recording there is still its card
    const [next] = (recorded.length ? recorded : left).sort((a, b) => distance(a) - distance(b));
    if (next) {
      const id = `hint-${side(wayTo(me, next).angle)}`;
      if (!(voice.busy && current === id)) say(id, { delay: 0.3, cut: true });
      point(next, true);
      return;
    }
    const c = places.cathedral;
    if (!c) return;
    asks = asks.filter((a) => t - a < 60);
    if (voice.busy && String(current).startsWith('way-')) return;
    asks.push(t);
    const w = wayTo(me, c), way = `way-${side(w.angle)}`;
    const id = w.distance < 85 ? 'way-here' : asks.length >= 3 ? 'way-again' : w.distance < 200 ? 'way-close' : way;
    if (asks.length >= 3) asks = [];
    if (!say(id, { delay: 0.3, cut: true })) say(way, { delay: 0.3, cut: true });
    if (w.distance >= 85 && sights.has('cathedrale')) point(sights.get('cathedrale'), true);
  }
  function follow(dt) {
    if (!pointer) return;
    const l = sights.get(pointer.id), { distance: d, angle } = wayTo(me, l);
    pointer.best = Math.min(pointer.best, d);
    if (!/^(hint|way)-/.test(current ?? '')) pointer.age += dt;
    pointer.taken ||= Math.abs(angle) < T.facing;
    if (d <= l.radius || d > pointer.best + T.lost || (!pointer.taken && pointer.age > T.point)) pointer = null;
  }
  /** A sight she could still show: near, not found, and the rider is about to pass it. */
  function hint() {
    let best = null;
    for (const l of landmarks) {
      const d = distance(l) - l.radius;
      if (d > HINT.reach) { closest.delete(l.id); continue; }
      closest.set(l.id, Math.min(closest.get(l.id) ?? Infinity, d));
      if (discovered.has(l.id) || hinted.has(l.id) || !voice.has(l.id) || d > closest.get(l.id) + HINT.late) continue;
      const { angle } = wayTo(me, l);
      if (Math.abs(angle) >= HINT.side && (!best || d < best.d)) best = { l, d, id: `hint-${side(angle)}` };
    }
    if (!best || phase !== 'ride' || pointer || voice.busy || quiet < HINT.quiet || t - hintAt < HINT.rest || Math.abs(me.speed) < 1) return false;
    return show(best.l, best.id);
  }
  /** Points to a sight without its name, with her words if they are recorded and not worn out. → true when she speaks */
  function show(l, id) {
    hinted.add(l.id); hintAt = t;
    point(l, false);
    const n = spoken.get(id) ?? 0;
    if (n >= HINT.same || !say(id)) return false;
    spoken.set(id, n + 1);
    return true;
  }
  /** A first ride: after the greeting, once the rider rides, she offers the story next door. Only once. */
  function invite() {
    if (!inviting || Math.abs(me.speed) < 1) return false;
    inviting = false;
    if (pointer || discovered.size) return false;
    const [next] = open().filter((l) => voice.has(l.id)).sort((a, b) => distance(a) - distance(b));
    return !!next && distance(next) - next.radius <= HINT.reach && show(next, `hint-${side(wayTo(me, next).angle)}`);
  }

  /** Back again: a few words, not the whole greeting. → true when she speaks */
  function welcome() {
    const heard = (id) => greeted.lastIndexOf(id); // -1: never
    const [id] = [...(open().length ? [] : [WELCOME_ALL]), ...WELCOME].filter((w) => voice.has(w)).sort((a, b) => heard(a) - heard(b));
    if (!id || !say(id)) return false;
    greet(id);
    return true;
  }

  /** Something just happened: she says so at once, but never in the middle of a story. */
  const react = (id, o) => phase === 'ride' && !inStory() && say(id, { cut: true, ...o });

  function event(type, payload) {
    if (type === 'bell') ring();
    else if (type === 'ask') ask();
    else if (type === 'landmark:near') {
      const l = payload?.landmark;
      if (!l) return;
      if (incomplete && !open().length) finished = true;
      if (!STORIES.has(l.id) || told.has(l.id) || current === l.id) return;
      // the rider stands in front of it now: what she is saying makes way, except another story, and her first words
      if (phase === 'ride' && !(voice.busy && (STORIES.has(current) || current === 'hello-bell'))) { jokeAt = -1; if (begin(l.id)) return; }
      if (!waiting.includes(l.id)) waiting.push(l.id);
    } else if (type === 'player:splash') {
      if (ago('splash') > 300) react('splash', { delay: 1.4 });
      else react('splash-again', { delay: 1.4, rest: 90 });
    } else if (type === 'player:respawn') {
      if (payload?.reason === 'key') react('respawn', { delay: 0.6, rest: 240 });
    } else if (type === 'dock:found') react('dock', { delay: 1.2, rest: 300 });
    else if (type === 'tell') { holding = false; if (phase !== 'ride') phase = 'ride'; say(payload.id, { cut: true }); }
  }

  // ---------------------------------------------------------------- what she notices
  let px = null, pz = null;
  function notice(dt) {
    if (px !== null && Math.hypot(me.x - px, me.z - pz) > 15) { top = me.y; still = climbing = 0; closest.clear(); } // put somewhere else
    px = me.x; pz = me.z;
    const v = Math.abs(me.speed), up = me.pitch > 0.055;
    if (hits !== null && me.hits > hits && me.lastHit?.speed > 4.5 && me.lastHit.angle > 0.75 && !NO_WALL.has(me.lastHit.id)) {
      if (ago('crash') > 240) react('crash', { delay: 0.5 });
      else if (ago('crash') > 6) react('crash-again', { delay: 0.5, rest: 120 });
    }
    hits = me.hits;
    still = v < 0.3 ? still + dt : 0;
    steepFor = me.pitch > 0.09 && v > 0.4 && v < 3.6 ? steepFor + dt : 0;
    fastFor = v > 12.2 ? fastFor + dt : 0;
    climbing = up && v > 0.8 ? climbing + dt : Math.max(0, climbing - dt * 2);
    if (top === null || me.y > top) top = me.y;
    if (climbing > 3) top = me.y;           // a new hill, a new descent
    if (phase !== 'ride' || voice.busy) return;
    if (still > 80) { if (say('stop-long', { rest: 300 })) return; }
    else if (still > 20 && still < 21 && quiet > 8) { if (say('stop', { rest: 240 })) return; }
    if (fastFor > 1.5 && say('fast', { rest: 300 })) return;
    if (steepFor > 7 && quiet > 8 && say('steep', { rest: 400 })) return;
    if (top - me.y > 22 && v > 4 && quiet > 8) { if (say('downhill', { rest: 400 })) top = me.y; }
  }

  // ---------------------------------------------------------------- stories and small talk
  const begin = (id) => say(id, { cut: true, delay: id === 'cathedrale' ? 2.5 : 0.6 }); // the bells of the cathedral ring first
  /** The story of a sight that is still near. → true when she starts */
  function tellSight() {
    for (let i = 0; i < waiting.length; i++) {
      const id = waiting[i], l = sights.get(id);
      if (told.has(id) || distance(l) > (l?.radius ?? 0) + T.keep) { waiting.splice(i--, 1); continue; }
      waiting.splice(i, 1);
      if (begin(id)) return true;
      i--;
    }
    return false;
  }
  function talk() {
    const v = Math.abs(me.speed);
    if (v < 1 || quiet < gap) return;
    for (const l of landmarks) if (STORIES.has(l.id) && !told.has(l.id) && voice.has(l.id) && distance(l) < l.radius + 90) return; // its own story is about to come
    const climb = climbing > 4, old = distance(places.cathedral) < 420;
    const stories = [climb && 'romans', climb && 'women-vote', old && 'hidden-colours', rung && 'hammer', 'great-fire', 'first-woman', 'wine'];
    const small = [climb && 'joke', climb && 'stairs', me.y > 420 && 'view', 'watch', 'sandwich', 'ten-oclock', said.size > 14 && 'quiet'];
    const open = (list) => list.filter((id) => id && voice.has(id) && !said.has(id));
    const a = open(storyNext ? stories : small), b = open(storyNext ? small : stories);
    const list = a.length ? a : b;
    if (!list.length) return;
    // what fits this very moment (a climb, the old town, the bell) before what fits anywhere
    const fits = list.filter((id) => ['romans', 'women-vote', 'hidden-colours', 'hammer', 'joke', 'stairs', 'view'].includes(id));
    const from = fits.length ? fits : list, id = from[Math.min(from.length - 1, Math.floor(random() * from.length))];
    say(id);
    storyNext = !storyNext;
  }

  return {
    event,
    update(dt, state) {
      if (!(dt > 0) || !state) return;
      t += dt; me = state;
      if (wasBusy && !voice.busy) ended();
      quiet = voice.busy ? 0 : quiet + dt;
      if (phase === 'landing') {
        if (t - phaseAt >= first && back) phase = welcome() ? 'back' : 'ride';
        else if (t - phaseAt >= first) { phase = say('hello') ? 'hello' : 'ride'; phaseAt = t; holding &&= phase === 'hello'; if (early) voice.finish(); }
      } else if (phase === 'answer' && !holding && (waiting.length || t - phaseAt > T.answer)) {
        phase = 'ride';
        if (!waiting.length) say('hello-silence'); // else a sight is reached: its story matters more than the bell
      }
      if (holding && phase === 'hello' && !voice.share) unheard += dt;
      notice(dt);
      follow(dt);
      const hinting = hint();
      if (hinting || phase !== 'ride' || voice.busy) return;
      if (jokeAt >= 0) {
        if (t - jokeAt < T.laugh) return;   // she waits for the bell
        jokeAt = -1;
        if (say('joke-silence')) return;
      }
      if (quiet < 1.2) return;              // a breath between two lines
      if (tellSight() || invite()) return;
      if (finished && !said.has('all-found') && say('all-found')) return;
      talk();
    },
    /** Another language: what is being said stops, and may be told again. */
    reset() { if (voice.busy) { const id = current; ended(0); voice.stop(); said.delete(id); last.delete(id); if (id === 'hello') { phase = 'landing'; phaseAt = t; early = false; unheard = 0; } } },
    /** She is in the middle of a sight's story, or of her greeting: the next one waits. */
    get telling() { return holding || (voice.busy && STORIES.has(current)); },
    /** Was this story told, or can't it be? */
    heard: (id) => told.has(id) || !STORIES.has(id) || !voice.has(id),
    /** Where the pointer shows to: { id, named } | null */
    get pointer() { return pointer && { id: pointer.id, named: pointer.named }; },
    /** The first ride has not begun: the bike waits for the bell. */
    get holding() { return holding; },
    release() { holding = false; },
    /** She has asked for the bell and waits for it. */
    get asking() { return asking(); },
    /** From landing until her answer to the bell, or to no bell, is over. */
    get greeting() { return holding || phase !== 'ride' || /^hello-/.test(current ?? ''); },
    stats: () => ({ phase, holding, current, told: [...told], said: [...said], waiting: [...waiting], quiet: +quiet.toFixed(1), rings }),
  };
}
