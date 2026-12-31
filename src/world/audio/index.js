// Spatial Web Audio mix of generated clips and procedural effects.
// Nothing is created until the first user gesture (autoplay policy). KeyN toggles sound
// (remembered in localStorage); KeyB rings the bell.
import { createGraph } from './graph.js';
import { createEngine } from './engine.js';
import { createCity } from './cityEngine.js';
import { t } from '../../lang/index.js';

const STORE = 'ca-monte.sound';
const EVENTS = ['bell', 'player:splash', 'dock:found', 'landmark:near', 'horloge'];

const read = () => { try { return localStorage.getItem(STORE) !== 'off'; } catch { return true; } };
const write = (on) => { try { localStorage.setItem(STORE, on ? 'on' : 'off'); } catch { /* private mode */ } };

export default {
  name: 'audio',
  async load(ctx) {
    let enabled = read(), talking = false;
    let ac = null, graph = null, engine = null, city = null, failed = false;
    let cpuAvg = 0, cpuMax = 0, frames = 0;
    let pausedAt = 0, bellAt = -1e9;

    // Must run inside a gesture handler (Safari); the graph itself waits for the end of loading.
    function unlock() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!enabled || failed || !AC) return;
      try {
        ac ??= new AC({ latencyHint: 'interactive' });
        if (ac.state === 'suspended' && ctx.state !== 'paused' && !document.hidden) ac.resume().catch(() => {});
      } catch (err) {
        failed = true;
        console.warn('[audio] unavailable:', err.message);
      }
    }

    function build() {
      if (graph || !ac) return;
      graph = createGraph(ac);
      engine = createEngine(graph);
      city = createCity(graph);
      graph.samples.load(ctx.assets);
    }

    function toggle() {
      enabled = !enabled;
      write(enabled);
      if (enabled) unlock();
      else ac?.suspend().catch(() => {});
      ctx.events.emit('toast', { text: t(enabled ? 'sound.on' : 'sound.off'), ms: 1500 });
    }

    function onKey(e) {
      const el = document.activeElement;
      const typing = el && (el.tagName === 'INPUT' || el.tagName === 'SELECT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
      const game = !typing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && ctx.state !== 'paused';
      if (game && e.code === 'KeyN') { toggle(); return; }
      unlock();
      if (game && e.code === 'KeyB' && ctx.state === 'ride') {
        const pressed = performance.now();
        // Emit 'bell' ourselves unless someone else just did for this key press.
        setTimeout(() => { if (bellAt < pressed - 50) ctx.events.emit('bell'); }, 0);
      }
    }

    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('click', unlock); // Safari counts the click, not the press
    const onVisibility = () => {
      if (!ac) return;
      if (document.hidden) ac.suspend().catch(() => {}); // the render loop stops: don't drone on
      else if (enabled && ctx.state !== 'paused') ac.resume().catch(() => {});
    };
    document.addEventListener('visibilitychange', onVisibility);
    const offs = EVENTS.map((type) => ctx.events.on(type, (payload) => {
      if (type === 'bell') bellAt = performance.now();
      if (enabled) engine?.event(type, payload, ctx.state);
    }));

    offs.push(ctx.events.on('voice', ({ on }) => { talking = on; }));

    return {
      /** for sounds of other layers (world/metro/ride/sound.js): null while there is no sound */
      graph: () => (enabled && ac?.state === 'running' ? graph : null),
      update(dt) {
        if (!ac || !enabled || ctx.state === 'loading' || ctx.state === 'warmup') return;
        build();
        if (ctx.state === 'paused') {
          pausedAt ||= performance.now(); // no game time passes now
          if (ac.state === 'running') {
            engine.update(dt, ctx); // fade out…
            if (performance.now() - pausedAt > 200) ac.suspend().catch(() => {}); // …then stop the audio thread
          }
          return;
        }
        pausedAt = 0;
        if (ac.state !== 'running') {
          if (!document.hidden) ac.resume().catch(() => {});
          return; // don't pile up one-shots on a frozen clock
        }
        const t0 = performance.now();
        engine.update(dt, ctx, talking);
        city.update(dt, ctx, talking);
        const ms = performance.now() - t0;
        cpuAvg += (ms - cpuAvg) / Math.min(++frames, 300);
        if (frames > 10) cpuMax = Math.max(cpuMax, ms); // skip the one-off set-up frames
      },
      stats: () => ({ enabled, context: ac?.state ?? 'none', ...(graph?.stats() ?? { persistentNodes: 0, oneShots: 0 }),
        cpuAvgMs: +cpuAvg.toFixed(4), cpuMaxMs: +cpuMax.toFixed(3), samples: graph?.samples.ready() ?? [], city: city?.stats() ?? null }),
      dispose() {
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('click', unlock);
        document.removeEventListener('visibilitychange', onVisibility);
        offs.forEach((off) => off());
        ac?.close().catch(() => {});
      },
    };
  },
};
