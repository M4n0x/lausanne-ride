// Noélie, the guide on the radio: she sits in the cathedral's tower and talks to the rider ("Sam"), who answers with the bell.
// What she says and when: brain.js. Recordings and captions: public/data/noelie/ (made by export_game.py of the voice project).
// Key T asks her for the nearest story: a pointer (arrow and distance) then stands on the right of her words, box.js says when. The bell comes as an event from the audio layer. Emits 'voice' { on } while she talks (to duck other sounds).
// She speaks the language of the game (src/lang/). URL: ?noelie=off silences her, ?noelie=fr|de|en turns her on, with everything in that language. Off by itself for the robot, fixed cameras and automation
// (navigator.webdriver) unless ?noelie is given.
import './noelie.css';
import { h, setText, toggle, isTyping } from '../../ui/dom.js';
import { dataUrl } from '../../core/assets.js';
import { formatDistance } from '../../ui/format.js';
import { createBrain } from './brain.js';
import { boxState, PRESS } from './box.js';
import { BOOK, foot } from '../landmarks/spot.js';
import { wayTo } from './way.js';
import { createVoice } from './voice.js';
import { readSettings, writeSettings } from './settings.js';
import { lang, onLang, t as words } from '../../lang/index.js';
import { createSight, createTower, createWatch } from './tower.js';
import { createNoelieModel } from './model.js';

const EVENTS = ['bell', 'landmark:near', 'player:splash', 'player:respawn', 'dock:found'];
const svg = (path) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="${path}" fill="currentColor"/></svg>`; return t.content.firstChild; };
const ARROW = 'M20 4 L34 19 H24.5 V36 H15.5 V19 H6 Z',
  BELL = 'M20 4a2.4 2.4 0 0 1 2.4 2.6C27.6 7.8 30.5 12 30.5 17.5V25L35 30.5H5L9.5 25V17.5C9.5 12 12.4 7.8 17.6 6.6A2.4 2.4 0 0 1 20 4Z M15.5 32.5H24.5A4.5 4.5 0 0 1 15.5 32.5Z';
const SILENT = 500; // ms without a frame: the picture is frozen (?report), so she waits too
// Stand-in crowd guest look (Female_Adult_01 in red) used only if the dedicated hero model fails to load
const FALLBACK_LOOK = { look0: [0, 0xb02731, 0x992028, 0], look1: [7, 0, 0, 0], s: 1 };

export default {
  name: 'noelie',
  async load(ctx) {
    const params = new URLSearchParams(location.search), param = params.get('noelie'), o = ctx.params ?? {};
    if (param === 'off' || (param === null && (navigator.webdriver || o.robot != null || o.cam || o.orbit))) return { off: true };

    let storage = null;
    try { storage = window.localStorage; } catch { /* blocked */ }
    const settings = readSettings({ storage });
    let brain = null, rode = false, nudged = 0, wanted = 0, loaded = false, spoken = lang(), frameAt = 0, talking = false;
    const AC = window.AudioContext || window.webkitAudioContext;
    const voice = createVoice({
      createContext: () => (AC ? new AC({ latencyHint: 'playback' }) : null),
      load: async (id) => {
        const r = await fetch(dataUrl(`noelie/${spoken}/${id}.mp3`));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      },
    });

    async function setLanguage(id) {
      const mine = ++wanted;
      let lines = {};
      try {
        const r = await fetch(dataUrl(`noelie/${id}.json`));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        lines = await r.json();
      } catch (err) { console.warn('[noelie] no lines:', err.message); }
      if (mine !== wanted) return;
      brain?.reset();
      spoken = id;
      voice.setLines(lines);
      loaded = true;
    }
    const ready = setLanguage(lang()); // the game does not wait for it

    const text = h('p', ''), name = h('b', ''), arrow = svg(ARROW), far = h('span', ''), before = h('span', ''), after = h('span', ''), up = h('span', '');
    const watch = createWatch(), sees = createSight(ctx), clear = createTower(), free = (place) => clear(ctx.camera.position, place), eyes = { x: 0, y: 0, z: 0 };
    const model = ctx.scene && ctx.renderer ? createNoelieModel(ctx) : null;
    let checkAt = 0, seen = false, currentPlace = null;
    const box = h('div.ui-root.noelie', { 'aria-live': 'off' }, h('div.noelie-words', h('div.noelie-name', 'Noélie', name), text),
      h('div.noelie-tile.noelie-way', arrow, far), h('div.noelie-tile.noelie-story', svg(BOOK)), h('div.noelie-tile.noelie-bell', svg(BELL)),
      h('div.noelie-press', before, h('b', 'B'), after), h('div.noelie-press.noelie-up', up));
    if (!params.has('nohud')) document.body.appendChild(box);

    // A first ride begins with the bell. Not for somebody who rides already (her lines came late, her voice was off), not in ?report.
    const start = () => createBrain({ voice, hold: !rode && !params.has('report'), begun: !!ctx.ride?.begun, greeted: ctx.ride?.greeted, greet: (id) => ctx.ride?.greet(id), landmarks: ctx.landmarks ?? [], places: ctx.config.places, discovered: ctx.layers.landmarks?.discovered });
    const on = () => settings.voice && ctx.state === 'ride';
    const held = () => on() && !!brain?.holding;
    const bar = box.querySelector('.noelie-press'), says = box.querySelector('.noelie-words');
    /** They pedal, but the bike waits for the bell: the bar says it again; before she has asked for it, her words do, less often. */
    function nudge() {
      const asked = box.matches('.has-bell');
      if (frameAt - nudged < (asked ? 900 : 3000) || !box.matches('.is-in')) return;
      nudged = frameAt;
      const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      (asked ? bar : says).animate?.(calm ? [{ filter: 'none' }, { filter: 'invert(1)' }, { filter: 'none' }]
        : [0, -0.55, 0, -0.22, 0].map((y, i) => ({ transform: `translateY(${y}em) scale(${i === 1 ? 1.06 : 1})`, easing: i % 2 ? 'ease-in' : 'ease-out' })), 480);
    }
    /** The sight the pointer shows, or null. */
    const target = () => (on() && brain?.pointer ? ctx.landmarks.find((l) => l.id === brain.pointer.id) ?? null : null);
    function draw(caption) {
      const goal = target(), starting = settings.subtitles && voice.busy && !caption;
      const asking = on() && !!brain?.asking, question = voice.busy ? caption : voice.lastWords('hello'); // her last words stay in the silence after them
      const blind = ctx.layers.landmarks?.blind ?? null;
      const b = boxState({ line: voice.id, look: !!blind, caption, starting, asking, question: settings.subtitles ? question : '', lost: ctx.player?.cameraRig?.look?.knows === false, target: goal, named: !!brain?.pointer?.named, landmarks: ctx.landmarks ?? [] });
      const show = !!(b.tile || b.words);
      if (show) { // else the last picture fades out as it is
        if (b.words) setText(text, b.words);
        setText(name, b.name);
        toggle(box, 'is-solo', !b.words);
        toggle(box, 'has-way', b.tile === 'way');
        toggle(box, 'has-story', b.tile === 'story');
        toggle(box, 'has-bell', b.tile === 'bell');
        toggle(box, 'has-up', !!(b.up || b.look));
        toggle(box, 'has-look', !!b.look);
        if (b.up || b.look) setText(up, words(b.look ? 'her.look' : 'her.up'));
        if (b.tile === 'bell') { const [a, z] = PRESS[spoken] ?? PRESS.en; setText(before, a); setText(after, z); }
        if (b.tile === 'way') {
          // the way to a post, for the bike; the way to look, for the view
          const e = ctx.camera?.matrixWorld?.elements, { distance, angle } = b.look ? wayTo({ x: ctx.camera.position.x, z: ctx.camera.position.z, heading: Math.atan2(-e[8], e[10]) }, { x: blind.look[0], z: blind.look[2] }) : wayTo(ctx.player.renderState ?? ctx.player.state, foot(goal));
          setText(far, b.look ? '' : formatDistance(distance));
          arrow.style.transform = `rotate(${angle.toFixed(2)}rad)`;
        }
      }
      toggle(box, 'is-in', show);
    }
    const offs = [onLang(setLanguage), ...EVENTS.map((type) => ctx.events.on(type, (p) => { if (on()) brain?.event(type, p); }))];
    const unlock = () => voice.unlock();
    const onKey = (e) => {
      unlock();
      if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping() || !on()) return;
      brain?.event('ask');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('click', unlock); // Safari counts the click, not the press
    // Another tab, window or program is in front: she stops at once and goes on with the same line when the player is back.
    const away = () => document.hidden || !document.hasFocus();
    const onAway = () => { if (away()) voice.hold(true); }; // update() lets her go on
    document.addEventListener('visibilitychange', onAway);
    window.addEventListener('blur', onAway);
    const frozen = setInterval(() => { if (performance.now() - frameAt > SILENT) voice.hold(true); }, 200);

    return {
      settings,
      ready,
      /** From the pause menu: { voice } | { subtitles } */
      set(change) {
        Object.assign(settings, change);
        if (!settings.voice) { brain?.reset(); brain?.release(); voice.stop(); }
        writeSettings(storage, settings);
      },
      update(dt) {
        frameAt = performance.now();
        const riding = ctx.state === 'ride', gone = away();
        voice.hold(gone || (!riding && ctx.state !== 'debug')); // flying in ?report: she finishes her sentence
        voice.mute(ctx.layers.audio?.stats?.().enabled === false); // key N: subtitles go on
        if (!gone) voice.update(dt);
        if (ctx.player) ctx.player.held = held;
        if (riding && Math.abs(ctx.player?.state?.speed) > 0.5) rode = true;
        if (riding && settings.voice && loaded && dt > 0 && !gone) {
          brain ??= start();
          brain.update(dt, ctx.player?.state);
        }
        const caption = settings.subtitles && (riding || ctx.state === 'debug') ? voice.caption() : '';
        draw(caption);
        if (held() && ctx.player?.wants) nudge();
        // on the tower, for the rider and for the camera of the opening flight
        const look = ctx.player?.cameraRig?.look, gaze = look?.gaze ?? 0;
        const eye = riding || ctx.state === 'paused' ? ctx.player?.state : ctx.camera?.position;
        const place = eye ? watch.update(dt, eye, { talking: gaze > 0.3 || (/^(cathedrale|way-)/.test(voice.id) && !!voice.caption()), sees: free }) : null;
        currentPlace = place;
        model?.update(place, eye);
        const useFallback = !model || model.failed;
        if (ctx.layers.people) ctx.layers.people.guest = place && useFallback ? { ...place, ...FALLBACK_LOOK } : null;
        const shown = !!(model?.ready || (useFallback && ctx.layers.people?.ready));
        if (look) { // the view settles on her when the rider looks up there and a visible model is present
          if (frameAt - checkAt > 300) { checkAt = frameAt; seen = !!place?.seen && shown && riding && sees(ctx.camera.position, place); }
          look.focus = seen && shown && place ? Object.assign(eyes, { x: place.x, y: place.y + 1.42, z: place.z }) : null;
        }
        if (talking !== voice.busy) { talking = voice.busy; ctx.events.emit('voice', { on: talking }); }
      },
      target,
      /** She is still saying hello: nothing else should ask for a key (before the first key she can't be heard). */
      greeting: () => held() || (on() && !!brain?.greeting && voice.state() !== 'none'),
      /** Is this line recorded in her language? */
      has: (id) => voice.has(id),
      /** She is in the middle of a story, or waits for the bell: another story waits. */
      telling: () => on() && !!brain?.telling,
      /** Was this story told, or can't she tell it? */
      heard: (id) => !settings.voice || (loaded && !voice.has(id)) || !!brain?.heard(id),
      /** Tell a story again, at once (state 'ride'). */
      tell(id) { if (on() && loaded) (brain ??= start()).event('tell', { id }); },
      say(id) { if (voice.busy) voice.stop(); voice.say(id); }, // for tools
      get place() { return currentPlace; },
      get model() { return model; },
      stats: () => ({ lang: spoken, ...settings, ...(brain?.stats() ?? {}), playing: voice.id, sound: voice.state(), model: model?.stats }),
      dispose() {
        clearInterval(frozen);
        if (ctx.layers.people) ctx.layers.people.guest = null;
        model?.dispose();
        if (ctx.player) ctx.player.held = null;
        document.removeEventListener('visibilitychange', onAway);
        window.removeEventListener('blur', onAway);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('click', unlock);
        offs.forEach((off) => off());
        voice.dispose();
        box.remove();
      },
    };
  },
};
