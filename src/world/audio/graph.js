// The Web Audio graph: a few persistent voices (noise + oscillators) and short one-shots.
// Takes any AudioContext-like object, so it also runs on OfflineAudioContext or a test fake.
import { createSamples } from './samples.js';
import { fin } from './mapping.js';
import { createWindVoice } from './wind.js';

export const MASTER_GAIN = 0.4;
export const NOISE_SECONDS = 7;
/** [beat, semitones above c''] of the musical box of the Horloge de la Palud: a march, a slow walk, a round dance. */
export const HORLOGE_TUNES = [
  { beat: 0.42, notes: [[0, 0], [1, 0], [1.5, 0], [2, 4], [3, 0], [4, 7], [5, 7], [5.5, 5], [6, 4], [8, 2], [9, 2], [9.5, 4], [10, 5], [11, 2], [12, 4], [13, 2], [14, 0], [16, 7], [17, 7], [17.5, 7], [18, 9], [19, 7], [20, 5], [21, 4], [22, 2], [24, 4], [25, 0], [26, 2], [27, -1], [28, 0]] },
  { beat: 0.62, notes: [[0, -5], [1, 0], [2, 2], [3, 4], [4, 5], [5, 4], [6, 2], [8, 0], [9, 4], [10, 7], [11, 5], [12, 4], [13, 2], [14, 0], [16, 4], [17, 5], [18, 7], [19, 9], [20, 7], [22, 4], [23, 2], [24, 0]] },
  { beat: 0.27, notes: [[0, 7], [2, 4], [3, 7], [5, 4], [6, 9], [7, 7], [8, 5], [9, 4], [12, 5], [14, 2], [15, 5], [17, 2], [18, 7], [19, 5], [20, 4], [21, 2], [24, 7], [26, 4], [27, 7], [29, 12], [30, 11], [31, 9], [32, 7], [33, 5], [36, 4], [38, 7], [39, 2], [41, -1], [42, 0], [48, 0]] },
];

export function createGraph(ac) {
  let persistent = 0, oneShots = 0;
  const count = (n) => { persistent++; return n; };
  const gain = (v, to) => { const g = count(ac.createGain()); g.gain.value = v; if (to) g.connect(to); return g; };
  const filter = (type, freq, q, to) => {
    const f = count(ac.createBiquadFilter());
    f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(to); return f;
  };
  const osc = (type, freq, to) => {
    const o = count(ac.createOscillator());
    o.type = type; o.frequency.value = freq; o.connect(to); o.start(); return o;
  };

  const comp = count(ac.createDynamicsCompressor());
  comp.threshold.value = -18; comp.ratio.value = 4; comp.attack.value = 0.008; comp.release.value = 0.25;
  comp.connect(ac.destination);
  const master = gain(0, comp);
  const ride = gain(0, master);    // bike sounds
  const ambient = gain(0, master); // wind, lake, city
  const fx = gain(0, master);      // bells, splash, chime
  const city = gain(0, master);    // street sources (cityEngine.js): a background bed

  // One shared noise loop, long enough that nobody hears it come round.
  const noise = ac.createBuffer(1, Math.round(ac.sampleRate * NOISE_SECONDS), ac.sampleRate);
  const data = noise.getChannelData(0);
  let seed = 12345;
  for (let i = 0; i < data.length; i++) { seed = (seed * 16807) % 2147483647; data[i] = (seed / 2147483647) * 2 - 1; }
  const noiseSrc = count(ac.createBufferSource());
  noiseSrc.buffer = noise; noiseSrc.loop = true; noiseSrc.start();

  const voice = (type, freq, q, bus) => {
    const g = gain(0, bus);
    const f = filter(type, freq, q, g);
    noiseSrc.connect(f);
    return { f, g };
  };
  const windV = createWindVoice(ac, { count, gain, filter }, ambient);
  const lapPan = count(ac.createStereoPanner());
  lapPan.connect(ambient);
  const lapV = voice('lowpass', 500, 0.8, lapPan);
  const humV = voice('lowpass', 140, 0.5, ambient);

  // Tyre: noise → lowpass → bump tremolo → level
  const tyreG = gain(0, ride);
  const bump = gain(1, tyreG);
  const tyreF = filter('lowpass', 300, 0.7, bump);
  noiseSrc.connect(tyreF);
  const bumpDepth = gain(0);
  bumpDepth.connect(bump.gain);
  const bumpLfo = osc('triangle', 12, bumpDepth);

  const squealG = gain(0, ride);
  const squealF = filter('bandpass', 2300, 6, squealG);
  const squealA = osc('sawtooth', 2200, squealF);
  const squealB = osc('sine', 2233, squealF);

  const scrubV = voice('bandpass', 700, 0.9, ride);

  const motorG = gain(0, ride);
  const motorF = filter('lowpass', 1400, 1, motorG);
  const motorA = osc('triangle', 220, motorF);
  const motorB = osc('sine', 660, motorF);

  /** Smoothly move an AudioParam; never lets a NaN reach the graph. */
  function set(param, value, tau = 0.08) {
    if (Number.isFinite(value)) param.setTargetAtTime(value, ac.currentTime, tau);
  }

  const samples = createSamples(ac, count, gain, set);
  const coast = samples.loop('coast', ride);
  const lake = samples.loop('lake', lapPan);
  const street = samples.loop('street', ambient);

  // ---- one-shots ------------------------------------------------------------
  function env(t, peak, attack, decay, to) {
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(to);
    return g;
  }
  function tone(t, freq, peak, decay, attack = 0.004, to = fx) {
    const o = ac.createOscillator();
    const g = env(t, peak, attack, decay, to);
    o.type = 'sine'; o.frequency.value = freq; o.connect(g);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    o.start(t); o.stop(t + attack + decay + 0.05);
    oneShots++;
  }
  function burst(t, { type = 'bandpass', freq, to: endFreq, q = 1, peak, attack = 0.001, decay, bus = fx }) {
    const s = ac.createBufferSource();
    const f = ac.createBiquadFilter();
    const g = env(t, peak, attack, decay, bus);
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + attack + decay);
    s.buffer = noise; s.connect(f); f.connect(g);
    s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
    s.start(t, (oneShots * 0.137) % 1); s.stop(t + attack + decay + 0.05);
    oneShots++;
  }
  const now = (delay = 0) => ac.currentTime + Math.max(0, fin(delay)) + 0.005;

  const sounds = {
    tick(delay) { burst(now(delay), { freq: 3800, q: 4, peak: 0.032, decay: 0.018, bus: ride }); },
    pedal(delay) {
      const t = now(delay);
      burst(t, { freq: 850, q: 1.6, peak: 0.025, attack: 0.02, decay: 0.09, bus: ride });
      burst(t + 0.03, { freq: 2600, q: 5, peak: 0.011, decay: 0.02, bus: ride });
    },
    bell() {
      const t = now();
      [[2350, 0], [1870, 0.19]].forEach(([f, d]) => {
        tone(t + d, f, 0.16, 0.9, 0.002);
        tone(t + d, f * 1.006, 0.08, 0.8, 0.002);
        tone(t + d, f * 2.76, 0.04, 0.25, 0.002);
      });
    },
    splash() {
      const t = now();
      burst(t, { type: 'lowpass', freq: 3500, to: 250, peak: 0.6, attack: 0.02, decay: 0.9 });
      burst(t + 0.12, { freq: 1500, to: 600, q: 0.8, peak: 0.2, attack: 0.05, decay: 0.6 });
    },
    /** The bike hits something: a dull knock, the frame rattles, the bell answers a hard one. force 0..1 */
    crash(force = 1) {
      const t = now(), k = Math.min(1, Math.max(0, fin(force)));
      if (!(k > 0)) return;
      burst(t, { type: 'lowpass', freq: 420, to: 70, q: 0.9, peak: 0.25 + 0.75 * k, attack: 0.002, decay: 0.16 + 0.1 * k });
      tone(t, 78, 0.12 + 0.34 * k, 0.16, 0.002);
      [0.012, 0.05, 0.095, 0.15].forEach((d, i) => burst(t + d, { freq: 1900 + 620 * ((i * 7) % 3), q: 7, peak: (0.2 * k) / (1 + 0.6 * i), decay: 0.05 }));
      if (k > 0.55) { tone(t + 0.02, 2350, 0.05 * k, 0.4, 0.002); tone(t + 0.02, 2350 * 2.76, 0.014 * k, 0.15, 0.002); }
    },
    /** Off the ground: the tyres let go, a short breath of air. */
    hop() {
      const t = now();
      burst(t, { type: 'lowpass', freq: 260, to: 620, q: 0.8, peak: 0.16, attack: 0.012, decay: 0.07, bus: ride });
      burst(t + 0.03, { freq: 900, to: 1700, q: 0.7, peak: 0.035, attack: 0.05, decay: 0.14, bus: ride });
    },
    /** Back on it: two tyres a moment apart, then chain and mudguards. force 0..1 */
    land(force = 0.27) {
      const t = now(), k = Math.min(1, Math.max(0, fin(force)));
      if (!(k > 0)) return;
      [0, 0.028].forEach((d, i) => burst(t + d, { type: 'lowpass', freq: 300 + 160 * k - 60 * i, to: 65, q: 0.9, peak: (0.2 + 0.55 * k) * (i ? 0.6 : 1), attack: 0.002, decay: 0.1 + 0.1 * k, bus: ride }));
      tone(t, 72, 0.06 + 0.2 * k, 0.12, 0.002);
      [0.02, 0.055, 0.1].forEach((d, i) => burst(t + d, { freq: 2300 + 540 * ((i * 5) % 3), q: 6, peak: (0.03 + 0.1 * k) / (1 + 0.7 * i), decay: 0.035, bus: ride }));
    },
    station() {
      const t = now();
      [659.25, 830.61, 987.77, 1318.5].forEach((f, i) => tone(t + i * 0.11, f, 0.11, 0.7, 0.01));
    },
    landmark() {
      const t = now();
      tone(t, 880, 0.07, 1.8, 0.02);
      tone(t, 1320, 0.03, 1.2, 0.02);
    },
    /** The Horloge de la Palud: three strokes, then a few bars of a musical box for every scene (tunes made for the game), one stroke to end. */
    horloge(cue = 0, gain = 1) {
      const t = now(), k = 0.5 * Math.min(1, Math.max(0, fin(gain)));
      const stroke = (d, f = 523.25) => { for (const [r, p, l] of [[0.5, 0.1, 2.6], [1, 0.14, 2], [2.4, 0.05, 0.9], [4.1, 0.02, 0.4]]) tone(t + d, f * r, p * k, l, 0.004); };
      if (cue === 0) { for (let i = 0; i < 3; i++) stroke(i * 1.3); return; }
      const tune = HORLOGE_TUNES[cue - 1]; if (!tune) { stroke(0, 392); return; }
      for (const [beat, semi] of tune.notes) { const f = 523.25 * 2 ** (semi / 12), d = 0.4 + beat * tune.beat; tone(t + d, f, 0.09 * k, 0.8, 0.003); tone(t + d, f * 3.01, 0.018 * k, 0.25, 0.002); }
    },
    toll() {
      const t = now();
      for (let k = 0; k < 3; k++) {
        const s = t + k * 2.4;
        for (const [ratio, peak, decay] of [[0.5, 0.11, 5], [1, 0.13, 3.5], [1.19, 0.07, 2.6], [1.5, 0.04, 2], [2, 0.06, 1.6], [2.74, 0.025, 0.8]]) {
          tone(s, 220 * ratio, peak, decay, 0.008);
        }
      }
    },
  };

  return {
    ac, sounds, set, samples,
    kit: { count, gain, filter, osc, noiseSrc, tone, burst },
    shore: { dist: Infinity }, // nearest quay, filled in by cityEngine.js
    buses: { master, ride, ambient, fx, city },
    voices: {
      coast, lake, street, wind: windV, lap: lapV, lapPan, hum: humV,
      tyre: { g: tyreG, f: tyreF, depth: bumpDepth, lfo: bumpLfo },
      squeal: { g: squealG, f: squealF, a: squealA, b: squealB },
      scrub: scrubV,
      motor: { g: motorG, a: motorA, b: motorB },
    },
    stats: () => ({ persistentNodes: persistent, oneShots }),
  };
}
