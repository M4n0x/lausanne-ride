// Sounds of the street that come from something one sees: passing cars, fountains, birds in the trees, cups on café tables, church bells.
// Each is louder near by and gone a little further off; where nothing is, nothing sounds. A fixed set of voices, looked over ten times a
// second; cityEngine.js lends the listener, the positions and the voices for single sounds.
import * as C from './city.js';
import { clamp, fin } from './mapping.js';

export const CAR_VOICES = 4, FOUNTAIN_VOICES = 2;
export const CAR_RANGE = [5, 48], TABLE_RANGE = [2.5, 15], BIRD_RANGE = [10, 60];
/** By style in props.json (0 trough or small fountain, 1 large basin with jets, 2 Fontaine de la Justice): [full within m, gone after m, level, lowpass]. */
export const WATER = [[2, 22, 0.13, 3600], [6, 55, 0.19, 2000], [3, 32, 0.2, 2800]];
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

// Songs as notes [start s, from Hz, to Hz, length s, level]
const SONGS = {
  sparrow(r) {
    const out = []; let t = 0;
    for (let k = 3 + Math.floor(3 * r()); k > 0; k--) { const f = 3200 + 500 * r(); out.push([t, f, f * 1.4, 0.035, 0.8], [t + 0.035, f * 1.4, f * 1.05, 0.045, 0.8]); t += 0.2 + 0.22 * r(); }
    return out;
  },
  tit(r) {
    const out = [], f = 4700 + 400 * r();
    for (let k = 0, n = 3 + Math.floor(2 * r()); k < n; k++) out.push([k * 0.36, f, f * 0.98, 0.1, 0.6], [k * 0.36 + 0.16, f * 0.76, f * 0.75, 0.13, 0.75]);
    return out;
  },
  blackbird(r) {
    const out = [], scale = [1650, 1850, 2080, 2330, 2620]; let t = 0;
    for (let k = 4 + Math.floor(3 * r()); k > 0; k--) { const f = scale[Math.floor(5 * r())], d = 0.11 + 0.19 * r(); out.push([t, f, f * (0.9 + 0.22 * r()), d, 1]); t += d + 0.03 + 0.07 * r(); }
    for (let k = 0; k < 4; k++) out.push([t + k * 0.06, 3900 + 900 * r(), 4600, 0.045, 0.22]);
    return out;
  },
  chaffinch(r) {
    const out = [], f = 4700 + 300 * r(); let t = 0;
    for (let k = 0; k < 9; k++) { const g = f * (1 - 0.045 * k); out.push([t, g, g * 0.8, 0.06, 0.5 + 0.03 * k]); t += 0.12 - 0.006 * k; }
    out.push([t, 2700, 4300, 0.07, 0.8], [t + 0.08, 4300, 2500, 0.13, 0.8]);
    return out;
  },
};
const SINGERS = ['sparrow', 'sparrow', 'tit', 'tit', 'blackbird', 'blackbird', 'chaffinch'];

export function createStreet({ ac, set, kit, to, panner, where, occluded, shot, L, random = Math.random }) {
  const cars = Array.from({ length: CAR_VOICES }, () => {
    const pan = panner(to), out = kit.gain(0, pan), muffle = kit.filter('lowpass', 1800, 0.4, out);
    const roadG = kit.gain(0, muffle), roadF = kit.filter('bandpass', 600, 0.5, roadG), engineG = kit.gain(0, muffle);
    kit.noiseSrc.connect(roadF);
    return { pan, out, muffle, roadG, roadF, engineG, engine: kit.osc('triangle', 60, engineG), id: null, gain: 0 };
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

  let acc = 0, turn = 0, tables = null, trees = null, treeList = null, fountains = null, birdIn = 3, cupIn = 2, green = 0;

  function passing(ctx) {
    const list = [];
    for (const c of ctx.layers?.traffic?.carsNear?.(L.x, L.z, CAR_RANGE[1]) ?? []) {
      if (!(c.speed > 0.4)) continue;                       // waiting cars switch off
      const p = where(c.x, c.z, ...CAR_RANGE), k = 1 / Math.max(1, Math.hypot(L.x - c.x, L.z - c.z));
      const closing = c.speed * (Math.sin(fin(c.heading)) * (L.x - c.x) - Math.cos(fin(c.heading)) * (L.z - c.z)) * k;
      const tone = C.carTone(c.speed, c.accel, closing);
      list.push({ c, p, tone, loud: p.gain * (tone.road + tone.engine) });
    }
    const top = list.filter((s) => s.loud > 0.01).sort((a, b) => b.loud - a.loud).slice(0, CAR_VOICES), want = new Set(top.map((s) => s.c.id));
    for (const v of cars) if (v.id !== null && !want.has(v.id)) { v.id = null; v.gain = 0; set(v.out.gain, 0, 0.2); }
    for (const { c, p, tone } of top) {
      let v = cars.find((q) => q.id === c.id);
      const tau = v ? 0.12 : 0.01;
      if (!v) { v = cars.find((q) => q.id === null); if (!v) continue; v.id = c.id; }
      const behind = occluded(ctx, c.x, c.z, p.d);
      v.gain = p.gain * (behind ? 0.3 : 1);
      set(v.roadF.frequency, tone.roadF, tau); set(v.engine.frequency, tone.engineF, tau);
      set(v.roadG.gain, tone.road, tau); set(v.engineG.gain, tone.engine, tau);
      set(v.muffle.frequency, behind ? 400 : 1500 / (1 + p.d / 40), 0.15);
      set(v.out.gain, v.gain, 0.15); set(v.pan.pan, p.pan, tau);
    }
  }

  function splashing(ctx) {
    const small = ctx.layers?.props?.data?.fountains, large = ctx.layers?.shore?.fountains;   // street furniture; the lake front and the parks
    if (!fountains && small && large) fountains = [...large, ...small.filter((f) => !large.some((g) => Math.hypot(f.x - g.x, f.z - g.z) < 5))];
    const near = [];
    for (const f of fountains ?? []) {
      const w = WATER[f.style] ?? WATER[0];
      if (Math.abs(f.x - L.x) > w[1] || Math.abs(f.z - L.z) > w[1]) continue;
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
  function sing(at, song, out) {
    for (const [t, f0, f1, len, level] of song) {
      const o = ac.createOscillator(), g = ac.createGain(), a = at + t, soft = Math.min(0.02, len * 0.3);
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, a); o.frequency.linearRampToValueAtTime(f1, a + len);
      g.gain.setValueAtTime(0.0001, a);
      g.gain.linearRampToValueAtTime(0.12 * level, a + soft);
      g.gain.linearRampToValueAtTime(0.0001, a + len);
      o.connect(g); g.connect(out);
      o.onended = () => { o.disconnect(); g.disconnect(); };
      o.start(a); o.stop(a + len + 0.02);
    }
  }
  /** One bird at a time, from a tree near by: every 4 to 14 s in a park, now and then in a street with a few trees. */
  function birds(ctx, dt) {
    birdIn -= dt;
    if (birdIn > 0) return;
    const near = treesNear(ctx);
    green = near.length;
    birdIn = 4 + 10 * random();
    if (random() > Math.min(1, near.length / 25)) return;
    const t = near[Math.floor(random() * near.length)], kind = SINGERS[Math.floor(random() * SINGERS.length)];
    if (t) shot(t.x, t.z, ...BIRD_RANGE, (out, at) => sing(at, SONGS[kind](random), out));
  }
  /** A cup on its saucer or a glass, at a table near by. */
  function cups(ctx, dt) {
    const inStreet = ctx.layers?.props?.data?.tables, own = ctx.layers?.venues?.seats;
    if (inStreet && own && !tables) tables = [...inStreet, ...own];
    cupIn -= dt;
    if (cupIn > 0) return;
    cupIn = 2.5 + 7 * random();
    const seats = (tables ?? []).filter((q) => Math.hypot(q.x - L.x, q.z - L.z) < TABLE_RANGE[1]);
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
      else if (riding) { birds(ctx, 2 * step); cups(ctx, 2 * step); }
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
    stats: () => ({ cars: cars.filter((v) => v.id !== null).map((v) => +v.gain.toFixed(2)), fountains: water.filter((v) => v.of).length, green }),
  };
}
