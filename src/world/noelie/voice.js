// Plays Noélie's recordings, one at a time, in an AudioContext of her own: once the first key or click has started it, every
// later line may play in every browser (a new <audio> element may not, in Safari), and the pause menu just stops its clock.
// A line said before that first key waits for it.
const FADE = 0.18; // s, when a line is cut off
const SOON = 0.05; // s a sentence is written before it is heard

export function createVoice({ load, volume = 0.9, createContext }) {
  let lines = {}, ac = null, out = null, now = null, held = false, muted = false;

  /** Start the line of this moment once it is due, decoded and may be heard. */
  function start() {
    if (!now || now.src || !now.buffer || now.wait > 0 || held || ac?.state !== 'running') return;
    const mine = now;
    mine.gain = ac.createGain();
    mine.gain.gain.value = volume;
    mine.gain.connect(out);
    mine.src = ac.createBufferSource();
    mine.src.buffer = mine.buffer;
    mine.src.connect(mine.gain);
    mine.src.onended = () => { mine.gain.disconnect(); if (now === mine) now = null; };
    mine.at = ac.currentTime + 0.02;
    mine.src.start(mine.at);
    if (mine.end) endAt(mine);
  }
  function decode() {
    const mine = now;
    if (!mine || !ac || !mine.data || mine.decoding) return;
    mine.decoding = true;
    mine.data.then((bytes) => ac.decodeAudioData(bytes)).then((buffer) => { mine.buffer = buffer; start(); }, (err) => {
      console.warn(`[noelie] ${mine.id} can't be played:`, err?.message ?? err);
      if (now === mine) now = null; // she stays silent
    });
  }
  /** The sentence ends, the line with it. */
  function endAt(mine) {
    const t = mine.at + mine.end, { gain } = mine.gain;
    gain.setValueAtTime(volume, Math.max(ac.currentTime, t - FADE / 2));
    gain.linearRampToValueAtTime(0, t);
    mine.src.stop(t);
  }
  const heard = () => (now?.src ? Math.max(0, ac.currentTime - now.at) : 0);

  return {
    /** { id: { d: seconds, c: [[start, caption], ...] } } of one language */
    setLines(v) { lines = v ?? {}; },
    has: (id) => !!lines[id],
    get busy() { return !!now; },
    get id() { return now?.id ?? null; },
    /** She has got to the last sentence of the line. */
    get last() { return !!now?.src && heard() >= now.line.c.at(-1)[0] - SOON; },
    get share() { return now ? Math.min(1, heard() / now.line.d) : 0; },
    /** short: without its last sentence. */
    say(id, { delay = 0, short = false } = {}) {
      if (!lines[id]) return;
      now = { id, line: lines[id], wait: delay, data: load(id), buffer: null, src: null, end: short ? lines[id].c.at(-1)[0] : 0 };
      now.data.catch(() => {}); // handled in decode()
      decode();
    },
    stop() {
      const { src, gain } = now ?? {};
      now = null;
      if (!src) return;
      const t = ac.currentTime;
      gain.gain.setValueAtTime(volume, t);
      gain.gain.linearRampToValueAtTime(0, t + FADE);
      src.stop(t + FADE + 0.02);
    },
    /** She finishes her sentence and leaves out the rest; the last sentence of a line stops at once. */
    finish() {
      if (!now || now.end) return;
      const t = heard(), next = now.line.c.map(([s]) => s).find((s) => s > t);
      if (next === undefined) { this.stop(); return; }
      now.end = next;
      if (now.src) endAt(now);
    },
    /** Call it from a key or click handler. */
    unlock() {
      if (!ac) {
        ac = createContext();
        if (!ac) return;
        out = ac.createGain();
        out.gain.value = muted ? 0 : 1;
        out.connect(ac.destination);
      }
      if (held) ac.suspend().catch(() => {}); // a new one may start by itself
      else if (ac.state !== 'running') ac.resume().then(start, () => {});
      decode();
    },
    hold(v) { // pause menu, frozen picture, hidden tab
      if (v === held) return;
      held = v;
      if (!ac) return;
      if (v) ac.suspend().catch(() => {});
      else ac.resume().then(start, () => {});
    },
    mute(v) {
      if (v === muted) return;
      muted = v;
      if (out) out.gain.value = v ? 0 : 1;
    },
    update(dt) {
      if (now && now.wait > 0) now.wait -= dt;
      start();
    },
    /** The caption of this moment, or '' */
    caption() {
      if (!now?.src) return '';
      const t = heard();
      let text = '';
      for (const [s, c] of now.line.c) if (t >= s - SOON && !(now.end && s >= now.end)) text = c; else break;
      return text;
    },
    /** How a line ends: its last caption, or '' */
    lastWords: (id) => lines[id]?.c.at(-1)[1] ?? '',
    state: () => ac?.state ?? 'none',
    dispose() { now = null; ac?.close?.().catch(() => {}); },
  };
}
