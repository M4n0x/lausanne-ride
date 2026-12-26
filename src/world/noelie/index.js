// Noélie, the guide on the radio: she sits in the cathedral's tower and talks to the rider ("Sam"), who answers with the bell.
// What she says and when: brain.js. Recordings and captions: public/data/noelie/ (made by export_game.py of the voice project).
// Key T asks her the way. The bell comes as an event from the audio layer. Emits 'voice' { on } while she talks (to duck other sounds).
// URL: ?noelie=off silences her, ?noelie=fr|de|en picks her language. Off by itself for the robot, fixed cameras and automation
// (navigator.webdriver) unless ?noelie is given.
import './noelie.css';
import { h, setText, toggle, isTyping } from '../../ui/dom.js';
import { dataUrl } from '../../core/assets.js';
import { createBrain } from './brain.js';
import { createVoice } from './voice.js';
import { readSettings, writeSettings } from './settings.js';

const EVENTS = ['bell', 'landmark:near', 'player:splash', 'player:respawn', 'dock:checkin'];
const SILENT = 500; // ms without a frame: the picture is frozen (?report), so she waits too

export default {
  name: 'noelie',
  async load(ctx) {
    const params = new URLSearchParams(location.search), param = params.get('noelie'), o = ctx.params ?? {};
    if (param === 'off' || (param === null && (navigator.webdriver || o.robot != null || o.cam || o.orbit))) return { off: true };

    let storage = null;
    try { storage = window.localStorage; } catch { /* blocked */ }
    const settings = readSettings({ storage, languages: navigator.languages, param });
    let brain = null, wanted = 0, loaded = false, spoken = settings.lang, frameAt = 0, talking = false;
    const AC = window.AudioContext || window.webkitAudioContext;
    const voice = createVoice({
      createContext: () => (AC ? new AC({ latencyHint: 'playback' }) : null),
      load: async (id) => {
        const r = await fetch(dataUrl(`noelie/${spoken}/${id}.mp3`));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      },
    });

    async function setLanguage(lang) {
      const mine = ++wanted;
      let lines = {};
      try {
        const r = await fetch(dataUrl(`noelie/${lang}.json`));
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        lines = await r.json();
      } catch (err) { console.warn('[noelie] no lines:', err.message); }
      if (mine !== wanted) return;
      brain?.reset();
      spoken = lang;
      voice.setLines(lines);
      loaded = true;
    }
    const ready = setLanguage(settings.lang); // the game does not wait for it

    const text = h('p', '');
    const box = h('div.ui-root.noelie', { 'aria-live': 'off' }, h('div.noelie-name', 'Noélie'), text);
    if (!params.has('nohud')) document.body.appendChild(box);

    const start = () => createBrain({ voice, landmarks: ctx.landmarks ?? [], places: ctx.config.places });
    const on = () => settings.voice && ctx.state === 'ride';
    const offs = EVENTS.map((type) => ctx.events.on(type, (p) => { if (on()) brain?.event(type, p); }));
    const unlock = () => voice.unlock();
    const onKey = (e) => {
      unlock();
      if (e.code !== 'KeyT' || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping() || !on()) return;
      brain?.event('ask');
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    // Another tab, window or program is in front: she stops at once and goes on with the same line when the player is back.
    const away = () => document.hidden || !document.hasFocus();
    const onAway = () => { if (away()) voice.hold(true); }; // update() lets her go on
    document.addEventListener('visibilitychange', onAway);
    window.addEventListener('blur', onAway);
    const watch = setInterval(() => { if (performance.now() - frameAt > SILENT) voice.hold(true); }, 200);

    return {
      settings,
      ready,
      /** From the pause menu: { lang } | { voice } | { subtitles } */
      set(change) {
        const { lang, ...rest } = change;
        Object.assign(settings, rest);
        if (!settings.voice) { brain?.reset(); voice.stop(); }
        if (lang && lang !== settings.lang) { settings.lang = lang; setLanguage(lang); }
        writeSettings(storage, settings);
      },
      update(dt) {
        frameAt = performance.now();
        const riding = ctx.state === 'ride', gone = away();
        voice.hold(gone || (!riding && ctx.state !== 'debug')); // flying in ?report: she finishes her sentence
        voice.mute(ctx.layers.audio?.stats?.().enabled === false); // key N: subtitles go on
        if (!gone) voice.update(dt);
        if (riding && settings.voice && loaded && dt > 0 && !gone) {
          brain ??= start();
          brain.update(dt, ctx.player?.state);
        }
        const caption = settings.subtitles && (riding || ctx.state === 'debug') ? voice.caption() : '';
        if (caption) setText(text, caption);
        toggle(box, 'is-in', !!caption);
        if (talking !== voice.busy) { talking = voice.busy; ctx.events.emit('voice', { on: talking }); }
      },
      say(id) { if (voice.busy) voice.stop(); voice.say(id); }, // for tools
      stats: () => ({ ...settings, ...(brain?.stats() ?? {}), playing: voice.id, sound: voice.state() }),
      dispose() {
        clearInterval(watch);
        document.removeEventListener('visibilitychange', onAway);
        window.removeEventListener('blur', onAway);
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', unlock);
        offs.forEach((off) => off());
        voice.dispose();
        box.remove();
      },
    };
  },
};
