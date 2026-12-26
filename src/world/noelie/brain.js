// What Noélie says and when. Pure JS (no DOM, no audio), so every rule can be tested: test/noelie.test.js.
//   const brain = createBrain({ voice, landmarks, places, random });
//   brain.update(dt, me)          every frame of the ride; me = { x, y, z, heading, speed, pitch, hits, lastHit }
//   brain.event(type, payload)    'bell' | 'ask' | 'landmark:near' | 'player:splash' | 'player:respawn' | 'dock:checkin'
// voice: { has(id), say(id, { delay }), stop(), busy, id, share }  (one line at a time; share = how much of it was heard, 0..1)
// Time is the game's own: nothing moves on while it is paused.

export const STORIES = new Set(['port-ouchy', 'chateau-ouchy', 'denantou', 'musee-olympique', 'gare', 'plateforme-10', 'montbenon', 'flon', 'pont-chauderon',
  'grand-pont', 'tour-bel-air', 'saint-francois', 'mon-repos', 'palud', 'escaliers-du-marche', 'rumine', 'chateau-saint-maire', 'cathedrale']);
const FINALE = 18; // "All eighteen!" is only true while the game has as many sights

const TOWN = new Set(['romans', 'great-fire', 'hammer', 'first-woman', 'women-vote', 'hidden-colours', 'wine']);
const CALM = ['bell-1', 'bell-2', 'bell-3'];
const LADDER = ['bell-4', 'bell-5', 'bell-6', 'bell-7', 'bell-8', 'bell-9'];

export const T = {
  hello: 2,          // s after landing
  answer: 9,         // s she waits for the first ring
  forgive: 60,       // s without a ring: back to calm answers
  ignore: 60,        // s of silence after the answering machine
  laugh: 5,          // s for the bell after her joke
  gapShort: 32,      // s of quiet riding before the next line…
  gapStory: 45,      // …after a story
  gapSilence: 120,   // …after "I'll be quiet for a while"
  heard: 0.6,        // a story cut off after this share counts as told
  keep: 45,          // m beyond a sight's radius: its story still waits for its turn
};

export function createBrain({ voice, landmarks = [], places = {}, random = Math.random }) {
  const told = new Set(), said = new Set(), last = new Map();
  const waiting = [];                       // sights whose story has not had its turn
  const sights = new Map(landmarks.map((l) => [l.id, l]));
  const found = new Set();
  let t = 0, me = null, phase = 'landing', phaseAt = 0, wasBusy = false, current = null;
  let quiet = 0, gap = T.gapShort, storyNext = true;
  let early = false;                        // rang before she had finished her greeting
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
    voice.say(id, { delay });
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
  function ring() {
    rung = true;
    if (phase === 'landing') return;
    if (phase === 'hello') { early = true; return; }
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
  function ask() {
    const c = places.cathedral;
    if (!me || !c || phase === 'landing') return;
    if (phase !== 'ride') phase = 'ride';
    asks = asks.filter((a) => t - a < 60);
    if (voice.busy && String(current).startsWith('way-')) return;
    asks.push(t);
    const dx = c.x - me.x, dz = c.z - me.z, far = Math.hypot(dx, dz);
    let a = Math.atan2(dx, -dz) - me.heading;
    a = Math.atan2(Math.sin(a), Math.cos(a));
    const side = Math.abs(a) < 0.8 ? 'way-ahead' : Math.abs(a) > 2.3 ? 'way-behind' : a < 0 ? 'way-left' : 'way-right';
    const id = far < 85 ? 'way-here' : asks.length >= 3 ? 'way-again' : far < 200 ? 'way-close' : side;
    if (asks.length >= 3) asks = [];
    if (!say(id, { delay: 0.3, cut: true })) say(side, { delay: 0.3, cut: true });
  }

  /** Something just happened: she says so at once, but never in the middle of a story. */
  const react = (id, o) => phase === 'ride' && !inStory() && say(id, { cut: true, ...o });

  function event(type, payload) {
    if (type === 'bell') { if (payload?.source !== 'docks') ring(); }
    else if (type === 'ask') ask();
    else if (type === 'landmark:near') {
      const l = payload?.landmark;
      if (!l) return;
      found.add(l.id);
      if (STORIES.has(l.id) && !told.has(l.id) && current !== l.id && !waiting.includes(l.id)) {
        if (l.id === 'cathedrale') waiting.unshift(l.id); else waiting.push(l.id); // arriving comes first
      }
    } else if (type === 'player:splash') {
      if (ago('splash') > 300) react('splash', { delay: 1.4 });
      else react('splash-again', { delay: 1.4, rest: 90 });
    } else if (type === 'player:respawn') {
      if (payload?.reason === 'key') react('respawn', { delay: 0.6, rest: 240 });
    } else if (type === 'dock:checkin') react('dock', { delay: 1.2, rest: 300 });
  }

  // ---------------------------------------------------------------- what she notices
  let px = null, pz = null;
  function notice(dt) {
    if (px !== null && Math.hypot(me.x - px, me.z - pz) > 15) { top = me.y; still = climbing = 0; } // put somewhere else
    px = me.x; pz = me.z;
    const v = Math.abs(me.speed), up = me.pitch > 0.055;
    if (hits !== null && me.hits > hits && me.lastHit && me.lastHit.speed > 4.5 && me.lastHit.angle > 0.75) {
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
  /** The story of a sight that is still near. → true when she starts */
  function tellSight() {
    for (let i = 0; i < waiting.length; i++) {
      const id = waiting[i], l = sights.get(id);
      if (told.has(id) || distance(l) > (l?.radius ?? 0) + (id === 'cathedrale' ? 90 : T.keep)) { waiting.splice(i--, 1); continue; }
      waiting.splice(i, 1);
      if (say(id, { delay: id === 'cathedrale' ? 2.5 : 1 })) return true; // the bells of the cathedral ring first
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
        if (t - phaseAt >= T.hello) { phase = say('hello') ? 'hello' : 'ride'; phaseAt = t; }
      } else if (phase === 'answer' && t - phaseAt > T.answer) {
        phase = 'ride';
        say('hello-silence');
      }
      notice(dt);
      if (phase !== 'ride' || voice.busy) return;
      if (jokeAt >= 0) {
        if (t - jokeAt < T.laugh) return;   // she waits for the bell
        jokeAt = -1;
        if (say('joke-silence')) return;
      }
      if (quiet < 1.2) return;              // a breath between two lines
      if (tellSight()) return;
      if (landmarks.length === FINALE && found.size === FINALE && told.has('cathedrale') && !said.has('all-18') && say('all-18')) return;
      talk();
    },
    /** Another language: what is being said stops, and may be told again. */
    reset() { if (voice.busy) { const id = current; ended(0); voice.stop(); said.delete(id); last.delete(id); if (id === 'hello') { phase = 'landing'; phaseAt = t; early = false; } } },
    stats: () => ({ phase, current, told: [...told], said: [...said], waiting: [...waiting], quiet: +quiet.toFixed(1), rings }),
  };
}
