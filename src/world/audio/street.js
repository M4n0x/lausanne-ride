// Sounds of the street that come from something one sees: passing cars, fountains, birds in the trees, cups on café tables, church bells.
// Each is louder near by and gone a little further off; where nothing is, nothing sounds. A fixed set of voices, looked over ten times a
// second; cityEngine.js lends the listener, the positions and the voices for single sounds.
import { createVoices } from './voices.js';
import * as C from './city.js';
import { clamp, fin } from './mapping.js';

export const CAR_VOICES = 4, FOUNTAIN_VOICES = 2;
export const CAR_RANGE = [5, 48], TABLE_RANGE = [2.5, 15], BIRD_RANGE = [10, 60];
/** By style in props.json (0 trough, 1 large basin with jets, 2 Fontaine de la Justice, 3 still pool, 4 a pipe or two that fall into a basin, 5 jets again, 6 a drinking tap, which runs for who drinks): [full within m, gone after m, level, lowpass]. */
const SMALL = [2, 22, 0.13, 3600], LARGE = [6, 55, 0.19, 2000];
export const WATER = [SMALL, LARGE, [3, 32, 0.2, 2800], SMALL, SMALL, LARGE, null];
/** Churches that strike the hour after the cathedral: [x, z, pitch of the bell in Hz, seconds after it]. Which ones do, and the pitches, are a guess. */
export const CHURCHES = [
  [-37, -609, 233, 7], [-233, -901, 311, 11], [-235, -1055, 277, 15], [-247, 421, 294, 6], [-328, 329, 392, 12], [-1130, -1464, 262, 5], [692, -272, 330, 9],
];
const LOOP_SECONDS = 6, CELL = 32, cellOf = (i, j) => (i + 512) * 1024 + j + 512;

/** Water falling into water: many small round drops, each a short ringing bubble. The drops run round the end, so the loop has no seam. */
export function splashLoop(out, rate, seed = 77, perSecond = 220) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, n = out.length;
  for (let k = Math.round((n / rate) * perSecond); k > 0; k--) {
    const f = 420 * 2 ** (2.4 * rnd()), tau = 9 / f, w = (2 * Math.PI * f) / rate, r = Math.exp(-1 / (tau * rate));
    const c = 2 * r * Math.cos(w), d = r * r;
    let i = Math.floor(rnd() * n), y2 = 0, y1 = (0.05 + 0.3 * rnd() ** 4) * Math.sin(w);
    for (let left = Math.min(n, Math.ceil(5 * tau * rate)); left > 0; left--) {
      out[i] += y1;
      const y = c * y1 - d * y2; y2 = y1; y1 = y;
      if (++i === n) i = 0;
    }
  }
  return out;
}

// Short calls in the lake recording, in seconds. Leave out the close splashes.
// The blackbird in the last excerpt is much closer to the microphone.
const CALLS = [[0.55, 2.65, 0.33], [5.02, 6.55, 0.32], [10.93, 13.48, 0.095]];

export function createStreet({ ac, set, kit, samples, lake, voices, to, panner, where, occluded, shot, L, random = Math.random }) {
  const talk = createVoices({ samples, set, panner, to: voices, where, occluded, L, random });
  const cars = Array.from({ length: CAR_VOICES }, (_, i) => {
    const pan = panner(to), out = kit.gain(0, pan), muffle = kit.filter('lowpass', 1800, 0.4, out);
    const roadG = kit.gain(0, muffle), roadF = kit.filter('bandpass', 600, 0.5, roadG);
    kit.noiseSrc.connect(roadF);
    const tyres = samples.loop('tyres', muffle, i / CAR_VOICES);
    return { pan, out, muffle, roadG, roadF, tyres, id: null, gain: 0 };
  });
  const rate = Math.min(24000, ac.sampleRate), loop = ac.createBuffer(1, Math.round(rate * LOOP_SECONDS), rate);
  splashLoop(loop.getChannelData(0), rate);
  // read twice at different speeds: denser, and it does not come round while one stands there
  const splash = [[1, 0], [0.81, 2.3]].map(([speed, at]) => { const s = kit.count(ac.createBufferSource()); s.buffer = loop; s.loop = true; s.playbackRate.value = speed; s.start(0, at); return s; });
  const water = Array.from({ length: FOUNTAIN_VOICES }, () => {
    const pan = panner(to), out = kit.gain(0, pan), tone = kit.filter('lowpass', 4000, 0.4, out);
    for (const s of splash) s.connect(tone);
    return { pan, out, tone, of: null };
  });

  let acc = 0, turn = 0, tables = [], propsTables, venueTables, trees = null, treeList = null, fountains = null, birdIn = 3, cupIn = 2, green = 0;

  function passing(ctx) {
    const list = [];
    for (const c of ctx.layers?.traffic?.carsNear?.(L.x, L.z, CAR_RANGE[1]) ?? []) {
      if (!(c.speed > 0.4)) continue;                       // waiting cars switch off
      const p = where(c.x, c.z, ...CAR_RANGE), k = 1 / Math.max(1, Math.hypot(L.x - c.x, L.z - c.z));
      const closing = c.speed * (Math.sin(fin(c.heading)) * (L.x - c.x) - Math.cos(fin(c.heading)) * (L.z - c.z)) * k;
      const tone = C.carTone(c.speed, c.accel, closing);
      list.push({ c, p, tone, loud: p.gain * tone.road });
    }
    const top = list.filter((s) => s.loud > 0.01).sort((a, b) => b.loud - a.loud).slice(0, CAR_VOICES), want = new Set(top.map((s) => s.c.id));
    for (const v of cars) if (v.id !== null && !want.has(v.id)) { v.id = null; v.gain = 0; set(v.out.gain, 0, 0.2); }
    // Keep a busy intersection close to the level of one passing vehicle.
    const scale = 1 / Math.max(1, Math.sqrt(top.reduce((sum, s) => sum + s.p.gain ** 2, 0)));
    for (const { c, p, tone } of top) {
      let v = cars.find((q) => q.id === c.id);
      const tau = v ? 0.12 : 0.01;
      if (!v) { v = cars.find((q) => q.id === null); if (!v) continue; v.id = c.id; }
      const behind = occluded(ctx, c.x, c.z, p.d);
      v.gain = p.gain * (behind ? 0.3 : 1);
      const sampled = v.tyres.mix(tone.road, tone.rate, 0.22);
      set(v.roadF.frequency, tone.roadF, tau);
      set(v.roadG.gain, sampled ? 0 : tone.road * 0.29, 0.12);
      set(v.muffle.frequency, behind ? 400 : 2700 / (1 + p.d / 28), 0.2);
      set(v.out.gain, v.gain * scale, 0.23); set(v.pan.pan, p.pan * 0.7, 0.18);
    }
  }

  function splashing(ctx) {
    const small = ctx.layers?.props?.data?.fountains, large = ctx.layers?.shore?.fountains;   // street furniture; the lake front and the parks
    if (!fountains && small && large) fountains = [...large, ...small.filter((f) => !large.some((g) => Math.hypot(f.x - g.x, f.z - g.z) < 5))];
    const near = [];
    for (const f of fountains ?? []) {
      const w = WATER[f.style];
      if (!w || Math.abs(f.x - L.x) > w[1] || Math.abs(f.z - L.z) > w[1]) continue;
      const p = where(f.x, f.z, w[0], w[1]);
      if (p.gain * w[2] > 0.01) near.push({ f, w, p, loud: p.gain * w[2] });
    }
    const top = near.sort((a, b) => b.loud - a.loud).slice(0, FOUNTAIN_VOICES);
    for (const v of water) if (v.of && !top.some((s) => s.f === v.of)) { v.of = null; set(v.out.gain, 0, 0.3); }
    for (const { f, w, p, loud } of top) {
      let v = water.find((q) => q.of === f);
      if (!v) { v = water.find((q) => !q.of); if (!v) continue; v.of = f; }
      set(v.out.gain, loud, 0.25); set(v.pan.pan, p.pan, 0.2); set(v.tone.frequency, w[3] / (1 + p.d / 30), 0.2);
    }
  }

  function treesNear(ctx) {
    const list = ctx.layers?.trees?.list;
    if (!list) return [];
    if (list !== treeList) {
      treeList = list; trees = new Map();
      list.forEach((t, i) => { const k = cellOf(Math.floor(t.x / CELL), Math.floor(t.z / CELL)), c = trees.get(k); if (c) c.push(i); else trees.set(k, [i]); });
    }
    const out = [], ci = Math.floor(L.x / CELL), cj = Math.floor(L.z / CELL);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const k of trees.get(cellOf(i, j)) ?? []) {
      const t = list[k], d = Math.hypot(t.x - L.x, t.z - L.z);
      if (d > 7 && d < 45 && t.height > 4) out.push(t);
    }
    return out;
  }
  function sing(at, out) {
    const [start, end, level] = CALLS[Math.floor(random() * CALLS.length)];
    const src = ac.createBufferSource(), high = ac.createBiquadFilter(), env = ac.createGain();
    const rate = 0.91 + 0.16 * random(), stop = at + (end - start) / rate;
    src.buffer = lake.src.buffer;
    src.playbackRate.value = rate;
    high.type = 'highpass'; high.frequency.value = 1450;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + 0.2);
    env.gain.setValueAtTime(level, stop - 0.3);
    env.gain.linearRampToValueAtTime(0, stop);
    src.connect(high); high.connect(env); env.connect(out);
    src.onended = () => { src.disconnect(); high.disconnect(); env.disconnect(); };
    src.start(at, start);
    src.stop(stop);
  }
  /** One bird at a time, from a tree near by: every 4 to 14 s in a park, now and then in a street with a few trees. */
  function birds(ctx, dt) {
    birdIn -= dt;
    if (birdIn > 0 || !lake.ready) return;
    const near = treesNear(ctx);
    green = near.length;
    birdIn = 4 + 10 * random();
    if (random() > Math.min(1, near.length / 25)) return;
    const t = near[Math.floor(random() * near.length)];
    if (t) shot(t.x, t.z, ...BIRD_RANGE, (out, at) => sing(at, out));
  }
  /** A cup on its saucer or a glass, at a table near by. */
  function cups(ctx, dt) {
    cupIn -= dt;
    if (cupIn > 0) return;
    cupIn = 2.5 + 7 * random();
    const seats = tables.filter((q) => Math.hypot(q.x - L.x, q.z - L.z) < TABLE_RANGE[1]);
    if (!seats.length) return;
    const { x, z } = seats[Math.floor(random() * seats.length)], glass = random() < 0.3, f = glass ? 2100 + 500 * random() : 2700 + 1300 * random();
    shot(x, z, ...TABLE_RANGE, (out, at) => {
      for (let k = random() < 0.4 ? 2 : 1, t = at; k > 0; k--, t += 0.09 + 0.08 * random()) {
        for (const [r, peak, len] of [[1, 0.08, glass ? 0.35 : 0.09], [1.51, 0.04, glass ? 0.2 : 0.06], [2.14, 0.02, 0.04]]) kit.tone(t, f * r, peak, len, 0.001, out);
      }
    });
  }

  return {
    update(dt, ctx, riding) {
      acc += dt;
      if (acc < 0.1) return;
      const step = acc;
      acc = 0;
      passing(ctx);
      if (++turn % 2) splashing(ctx);
      else {
        const props = ctx.layers?.props?.data?.tables, seats = ctx.layers?.venues?.seats;
        if (props !== propsTables || seats !== venueTables) {
          propsTables = props; venueTables = seats;
          tables = [...(props ?? []), ...(seats ?? [])];
        }
        talk.update(ctx, 2 * step, riding, tables);
        if (riding) { birds(ctx, 2 * step); cups(ctx, 2 * step); }
      }
    },
    /** The other churches near by, each a little after the cathedral. */
    hour(h) {
      const n = C.strokes(h);
      for (const [x, z, f, after] of CHURCHES) {
        shot(x, z, 60, 650, (out, at) => {
          for (let k = 0; k < n; k++) for (const [r, peak, len] of [[0.5, 0.05, 3], [1, 0.08, 2.2], [1.19, 0.035, 1.6], [2, 0.03, 1]]) kit.tone(at + after + k * 1.9, f * r, peak, len, 0.006, out);
        });
      }
    },
    stats: () => ({ ...talk.stats(), cars: cars.filter((v) => v.id !== null).map((v) => +v.gain.toFixed(2)), fountains: water.filter((v) => v.of).length, green }),
  };
}
