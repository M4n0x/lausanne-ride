// Street soundscape: buses, metro/tram, SBB trains, crowd, pedestrian signals, quays, gulls, cathedral; street.js adds cars, fountains,
// birds, café tables and the other churches.
// Everything is positioned with a stereo pan + distance gain (cheaper than PannerNode/HRTF) from a fixed
// pool of voices. Sources are scanned at 10 Hz, one group per step, so the per-frame cost stays tiny.
import * as C from './city.js';
import { clamp, fin } from './mapping.js';
import * as Sig from '../props/signals.js';
import { createStreet } from './street.js';

export const VOICES = 6;
const CITY_GAIN = 0.6; // under the bike sounds
const PLACES = ['riponne', 'palud', 'stFrancois', 'europe', 'gare', 'ouchy']; // crowd fallback

export function createCity(graph, { random = Math.random } = {}) {
  const { ac, set, kit, buses, voices: V } = graph;
  const panner = (to) => { const p = kit.count(ac.createStereoPanner()); p.connect(to); return p; };

  // ---- pooled continuous vehicle voices
  const pool = Array.from({ length: VOICES }, () => {
    const pan = panner(buses.city);
    const out = kit.gain(0, pan);
    const muffle = kit.filter('lowpass', 6000, 0.5, out);
    const noiseG = kit.gain(0, muffle);
    const noiseF = kit.filter('lowpass', 300, 0.8, noiseG);
    kit.noiseSrc.connect(noiseF);
    const ag = kit.gain(0, muffle), bg = kit.gain(0, muffle);
    return { pan, out, muffle, noiseF, noiseG, ag, bg, a: kit.osc('triangle', 100, ag), b: kit.osc('sine', 300, bg), id: null, click: 0 };
  });
  // ---- crowd: one murmur voice (two "vowel" bands)
  const crowdG = kit.gain(0, buses.city);
  const bands = [[420, 2.5], [1050, 3]].map(([f, q]) => { const b = kit.filter('bandpass', f, q, crowdG); kit.noiseSrc.connect(b); return b; });
  // ---- positions for one-shots
  const spot = () => { const pan = panner(buses.city); return { g: kit.gain(0, pan), pan }; };
  const spots = Array.from({ length: 4 }, spot), tickSpot = spot(), bellSpot = spot();
  let nextSpot = 0;
  const place = (s, gain, pan) => {
    s.g.gain.setValueAtTime(fin(gain), ac.currentTime);
    s.pan.pan.setValueAtTime(fin(pan), ac.currentTime);
    return s.g;
  };

  const L = { x: 0, y: 500, z: 0, rx: 1, rz: 0, up: 0 };   // up: how far the listener is above the street
  let t = 0, step = 0, acc = 0, lastHour = null, riding = false;
  let buses_ = [], heads = null, ped = null, tickPhase = 0;
  let quays = null, quayLoad = false, quay = null, people = 0;

  const where = (x, z, ref, range) => {
    const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz, L.up);
    return { d, gain: C.attenuation(d, ref, range), pan: C.panOf(dx, dz, L.rx, L.rz) };
  };
  function occluded(ctx, x, z, d) {
    if (d < 6 || !ctx.collision?.raycast) return false;
    const yFeet = L.y - 2.5;
    const hit = ctx.collision.raycast(L.x, L.z, x - L.x, z - L.z, Math.min(d - 3, 120), yFeet);
    return hit?.kind === 'building';
  }

  // ------------------------------------------------------------------ one-shots
  function shot(x, z, ref, range, play) {
    if (!riding) return;
    const p = where(x, z, ref, range);
    if (p.gain < 0.02) return;
    const s = spots[nextSpot++ % spots.length];
    play(place(s, p.gain, p.pan), ac.currentTime + 0.01);
  }
  const hiss = (to, at, dur, peak) => kit.burst(at, { type: 'highpass', freq: 2600, to: 1500, q: 0.6, peak, attack: 0.04, decay: dur, bus: to });
  const busSounds = {
    arrive: (to, at) => hiss(to, at, 0.5, 0.22),                       // brake release
    brake: (to, at) => { hiss(to, at, 0.9, 0.08); kit.tone(at + 0.3, 1850, 0.03, 0.5, 0.15, to); },
    open: (to, at) => { hiss(to, at, 1.4, 0.28); kit.tone(at + 1, 988, 0.12, 0.35, 0.01, to); kit.tone(at + 1.22, 784, 0.12, 0.5, 0.01, to); }, // kneel + chime
    close: (to, at) => { for (let k = 0; k < 3; k++) kit.tone(at + k * 0.22, 1245, 0.08, 0.1, 0.005, to); hiss(to, at + 0.8, 0.6, 0.18); },
  };

  const street = createStreet({ ac, set, kit, to: buses.city, panner, where, occluded, shot, L, random });

  // ------------------------------------------------------------------ vehicles
  /** busesNear has no id or speed: follow each bus from scan to scan. */
  function followBuses(ctx, dt) {
    const list = ctx.layers?.traffic?.busesNear?.(L.x, L.z, 100) ?? [];
    const prev = buses_;
    const used = new Set();
    buses_ = list.map((b) => {
      let best = null, bd = 9;
      for (const p of prev) {
        const d = Math.hypot(p.x - b.x, p.z - b.z);
        if (!used.has(p) && p.line === b.line && d < bd) { bd = d; best = p; }
      }
      const kind = C.DIESEL_LINES.has(String(b.line)) ? 'diesel' : 'trolley';
      if (!best) return { ...b, kind, id: `bus${++step}`, speed: 0, braked: false, fresh: true };
      used.add(best);
      const raw = b.stopped ? 0 : clamp(bd / Math.max(dt, 0.05), 0, 20);
      const speed = best.fresh ? raw : best.speed + (raw - best.speed) * 0.5;
      const slowing = !b.stopped && !best.fresh && (speed - best.speed) / Math.max(dt, 0.05) < -0.9 && speed > 0.8;
      const o = { ...b, kind, id: best.id, speed, braked: best.braked, fresh: false };
      if (slowing && !o.braked) { o.braked = true; shot(b.x, b.z, 7, 70, busSounds.brake); }
      if (b.stopped && !best.stopped) shot(b.x, b.z, 7, 70, busSounds.arrive);
      const door = b.doors?.[0] ?? b;
      if (b.doorsOpen && !best.doorsOpen) shot(door.x, door.z, 7, 60, busSounds.open);
      if (!b.doorsOpen && best.doorsOpen) shot(door.x, door.z, 7, 60, busSounds.close);
      if (speed > 5) o.braked = false;
      return o;
    });
  }

  function vehicles(ctx, dt) {
    followBuses(ctx, dt);
    const list = [...buses_];
    const metro = ctx.layers?.metro?.trainsNear?.(L.x, L.z, 130) ?? [];
    metro.forEach((m) => { if (!m.underground) list.push({ ...m, kind: m.line === 'm2' ? 'rubber' : 'steel', key: m.line }); });
    const rail = ctx.layers?.rail?.trainsNear?.(L.x, L.z, 220) ?? [];
    rail.forEach((m) => list.push({ ...m, kind: 'sbb', key: 'sbb' }));
    // trains have no id either: match the voice that was nearest last time
    const taken = new Set();
    for (const s of list) {
      s.p = where(s.x, s.z, ...C.RANGE[s.kind]);
      if (s.id) continue;
      let bd = 30;
      for (const v of pool) {
        if (v.key !== s.key || taken.has(v)) continue;
        const d = Math.hypot(v.x - s.x, v.z - s.z);
        if (d < bd) { bd = d; s.id = v.id; s.voice = v; }
      }
      if (s.voice) taken.add(s.voice);
      else s.id = `${s.key}:${++step}`;
    }
    const top = list.filter((s) => s.p.gain > 0.015).sort((a, b) => b.p.gain - a.p.gain).slice(0, VOICES);
    const want = new Map(top.map((s) => [s.id, s]));
    for (const v of pool) if (v.id && !want.has(v.id)) { v.id = v.key = null; set(v.out.gain, 0, 0.15); }
    for (const s of top) {
      let v = pool.find((q) => q.id === s.id);
      const fresh = !v;
      if (fresh) { v = pool.find((q) => !q.id); if (!v) continue; v.id = s.id; }
      v.key = s.key; v.x = s.x; v.z = s.z; v.speed = s.speed; v.kind = s.kind; v.gain = s.p.gain;
      const k = C.vehicleTone(s.kind, s.speed);
      const tau = fresh ? 0.005 : 0.12;
      if (v.a.type !== k.a) v.a.type = k.a;
      if (v.b.type !== k.b) v.b.type = k.b;
      set(v.a.frequency, k.af, tau); set(v.b.frequency, k.bf, tau); set(v.noiseF.frequency, k.nf, tau);
      set(v.ag.gain, k.ag, tau); set(v.bg.gain, k.bg, tau); set(v.noiseG.gain, k.ng, tau);
      const behind = occluded(ctx, s.x, s.z, s.p.d);
      set(v.muffle.frequency, behind ? 550 : 6000 / (1 + s.p.d / 90), 0.15);
      set(v.out.gain, s.p.gain * (behind ? 0.4 : 1), 0.15);
      set(v.pan.pan, s.p.pan, 0.1);
    }
  }

  // ------------------------------------------------------------------ crowd + signals
  function countPeople(ctx) {
    const c = ctx.layers?.people?.crowd;
    if (c?.active) {
      let n = 0;
      for (let i = 0; i < c.n; i++) {
        if (!c.active[i]) continue;
        const d2 = (c.x[i] - L.x) ** 2 + (c.z[i] - L.z) ** 2;
        if (d2 < 1600) n += d2 < 225 ? 1.5 : 1;
      }
      return n;
    }
    let n = 0; // no people layer: the busy squares
    for (const k of PLACES) {
      const p = ctx.config?.places?.[k];
      if (p) n = Math.max(n, 40 * C.attenuation(Math.hypot(p.x - L.x, p.z - L.z), 30, 120));
    }
    return n;
  }

  function signals(ctx) {
    const data = ctx.layers?.props?.data;
    if (!heads && data?.peds?.length && Sig.junctions && Sig.vehicleState) {
      const all = [...data.signals.map((s) => ({ ...s, ped: false })), ...data.peds.map((s) => ({ ...s, ped: true }))];
      const info = Sig.junctions(all);
      heads = all.map((h, i) => ({ x: h.x, z: h.z, ped: h.ped, axis: 1 - info[i].axis, offset: info[i].j.offset })).filter((h) => h.ped);
    }
    ped = null;
    let best = 22;
    for (const h of heads ?? []) {
      const d = Math.abs(h.x - L.x) < best ? Math.hypot(h.x - L.x, h.z - L.z) : best;
      if (d < best) { best = d; ped = h; }
    }
    if (ped) {
      const s = Sig.vehicleState(ctx.time + ped.offset, ped.axis);
      ped.walk = !!(s.r && !s.a);
    }
  }

  // ------------------------------------------------------------------ lake + cathedral
  function lake(ctx) {
    if (!quays && !quayLoad && ctx.assets?.loadBinary) {
      quayLoad = true;
      ctx.assets.loadBinary('water/quays.bin.gz').then((b) => { quays = new Int16Array(b); }).catch(() => {});
    }
    const low = L.y - (ctx.config?.lakeLevel ?? 372.13) < 45;
    quay = quays && low ? C.nearestQuay(quays, L.x, L.z) : null;
    graph.shore.dist = quay ? quay.dist : Infinity;
    set(V.lapPan.pan, quay ? C.panOf(quay.x - L.x, quay.z - L.z, L.rx, L.rz) : 0, 0.3);
    if (!quay) return;
    // a wave slapping the wall now and then; gulls overhead
    if (random() < 0.12) {
      shot(quay.x + (random() - 0.5) * 16, quay.z, 8, 70, (to, at) =>
        kit.burst(at, { type: 'lowpass', freq: 900 + 800 * random(), to: 250, peak: 0.22, attack: 0.03, decay: 0.35, bus: to }));
    }
    if (quay.dist < 150 && random() < 0.022) {
      shot(quay.x + (random() - 0.5) * 70, quay.z + (random() - 0.5) * 70, 25, 190, (to, at) => {
        const cries = 2 + Math.floor(random() * 3), base = 1250 + 350 * random();
        for (let k = 0; k < cries; k++) gull(at + k * 0.34, base * (1 - 0.04 * k), to);
      });
    }
  }
  function gull(at, f, to) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(f * 0.8, at);
    o.frequency.linearRampToValueAtTime(f * 1.25, at + 0.07);
    o.frequency.exponentialRampToValueAtTime(f * 0.7, at + 0.27);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.linearRampToValueAtTime(0.09, at + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
    o.connect(g); g.connect(to);
    o.onended = () => { o.disconnect(); g.disconnect(); };
    o.start(at); o.stop(at + 0.3);
  }

  function hourBells(ctx) {
    let h, m;
    const clock = ctx.clock?.hours ?? ctx.hour; // the game has no clock yet: fall back to the real one
    if (Number.isFinite(clock)) { h = Math.floor(clock) % 24; m = (clock % 1) * 60; }
    else { const now = new Date(); h = now.getHours(); m = now.getMinutes(); }
    const last = lastHour;
    lastHour = h;
    if (last === null || h === last || m >= 2) return;
    const c = ctx.config?.places?.cathedral;
    if (!c) return;
    street.hour(h);
    const p = where(c.x, c.z, 180, 2600);
    const to = place(bellSpot, Math.max(0.12, p.gain), p.pan);
    for (let k = 0; k < C.strokes(h); k++) {
      const at = ac.currentTime + 0.05 + k * 2.3;
      for (const [ratio, peak, decay] of [[0.5, 0.12, 4.5], [1, 0.14, 3], [1.19, 0.07, 2.2], [1.5, 0.035, 1.6], [2, 0.05, 1.3]]) {
        kit.tone(at, 196 * ratio, peak, decay, 0.008, to);
      }
    }
  }

  const phases = [
    (ctx, dt) => vehicles(ctx, dt),
    (ctx) => { people = countPeople(ctx); signals(ctx); },
    (ctx) => { lake(ctx); hourBells(ctx); },
  ];
  let phase = 0;
  const since = [0, 0, 0];

  return {
    update(dt, ctx) {
      if (ctx.state === 'paused' || ctx.state === 'loading' || ctx.state === 'warmup') return;
      dt = clamp(fin(dt), 0, 0.1);
      t += dt;
      riding = ctx.state === 'ride';
      set(buses.city.gain, CITY_GAIN, 0.3);
      for (let i = 0; i < 3; i++) since[i] += dt;
      const cam = ctx.camera?.position;
      if (cam) {
        const e = ctx.camera.matrixWorld?.elements;
        L.x = fin(cam.x); L.y = fin(cam.y, 500); L.z = fin(cam.z);
        if (e) { L.rx = fin(e[0], 1); L.rz = fin(e[2]); }
        L.up = Math.max(0, L.y - fin(ctx.heightfield?.getHeight?.(L.x, L.z), L.y) - 6);
      }
      acc += dt;
      if (acc >= 1 / 30) { // three groups in turn → each at ≤ 10 Hz
        acc = 0;
        phases[phase](ctx, since[phase]);
        since[phase] = 0;
        phase = (phase + 1) % 3;

        const m = C.murmur(people);
        const chatter = 0.65 + 0.35 * Math.sin(t * 7.3) * Math.sin(t * 3.1 + 1); // syllables
        set(crowdG.gain, 0.5 * m * chatter, 0.06);
        set(bands[0].frequency, 420 + 130 * Math.sin(t * 2.3), 0.1);
        set(bands[1].frequency, 1050 + 300 * Math.sin(t * 1.7 + 2), 0.1);
      }
      street.update(dt, ctx, riding);
      // Swiss signal tick: slow while waiting, quick while walking
      if (riding && ped) {
        tickPhase += dt * (ped.walk ? 4.5 : 1);
        if (tickPhase >= 1) {
          tickPhase %= 1;
          const p = where(ped.x, ped.z, 4, 24);
          const to = place(tickSpot, p.gain, p.pan);
          kit.burst(ac.currentTime + 0.01, { freq: ped.walk ? 1500 : 950, q: 5, peak: ped.walk ? 0.4 : 0.2, decay: 0.022, bus: to });
        }
      }
      // rail joints under steel wheels
      for (const v of pool) {
        if (!v.id || !riding || (v.kind !== 'sbb' && v.kind !== 'steel') || !(v.speed > 1)) continue;
        v.click += (dt * v.speed) / 14;
        if (v.click < 1) continue;
        v.click %= 1;
        for (const d of [0, 0.13]) kit.burst(ac.currentTime + 0.01 + d, { freq: 1100, q: 2, peak: 0.18, decay: 0.035, bus: v.muffle });
      }
    },
    stats: () => ({ vehicles: pool.filter((v) => v.id).map((v) => `${v.kind}:${v.gain.toFixed(2)}`), people: Math.round(people), signal: ped ? (ped.walk ? 'walk' : 'wait') : null, quay: quay ? Math.round(quay.dist) : null, street: street.stats() }),
  };
}
