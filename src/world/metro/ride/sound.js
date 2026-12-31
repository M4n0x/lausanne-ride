// What one hears on the m2: the train one waits for or sits in, its doors, one that comes the other way. Everything softly, and nothing without something one sees.
// The voices hang on the graph of the audio layer (world/audio/): key N, the pause and a hidden window silence them with the rest. The tone is that of the m2 as
// heard from the street (audio/city.js, vehicleTone 'rubber'), lower and duller inside. Recordings of the real doors were not used: two soft notes of our own.
import { vehicleTone, attenuation } from '../../audio/city.js';
import { clamp, fin } from '../../audio/mapping.js';

const ROLL = 0.085, WHINE = 0.0065, OTHER = 0.075; // loudest

/** riding: inside; speed m/s, accel m/s²; dist, pan: of the train from the platform; day 0..1: in the open; dark: of the screen; other: { speed, dist, pan } → levels. Pure. */
export function mixOf({ riding, speed, accel, dist, pan, day, dark, other }) {
  const v = clamp(Math.abs(fin(speed)), 0, 25), tone = vehicleTone('rubber', v), lit = 1 - clamp(fin(dark), 0, 1), open = clamp(fin(day), 0, 1);
  const near = riding ? 1 : attenuation(fin(dist, Infinity), 9, 130), go = v < 0.3 ? 0 : clamp(v / 14, 0, 1);
  const pull = clamp((Math.abs(fin(accel)) - 0.12) / 0.6, 0, 1);
  return {
    roll: ROLL * go ** 0.8 * near * lit * (riding ? 0.85 - 0.3 * open : 1), rollF: riding ? 150 + 14 * v + 160 * open : 220 + 26 * v,
    whine: WHINE * pull * Math.min(1, go * 4) * near * lit, whineF: tone.af, pan: riding ? 0 : clamp(fin(pan), -1, 1),
    other: other && fin(other.speed) > 0.3 ? OTHER * clamp(other.speed / 14, 0, 1) * attenuation(fin(other.dist, Infinity), 5, 60) * lit * (riding ? 0.7 : 1) : 0, otherPan: clamp(fin(other?.pan), -1, 1),
  };
}

export function createRideSound(ctx, { heard = () => {} } = {}) {
  let g = null, v = null, last = 0, speed = 0, accel = 0, levels = mixOf({}), full = false;
  function voices() {
    const now = ctx.layers?.audio?.graph?.() ?? null;
    if (!now || now === g) return now && v;
    g = now;
    const { count, gain, filter, osc, noiseSrc } = g.kit, panner = () => { const p = count(g.ac.createStereoPanner()); p.connect(g.buses.master); return p; };
    const pan = panner(), roll = gain(0, pan), rollF = filter('lowpass', 250, 0.6, roll), whine = gain(0, pan), pan2 = panner(), other = gain(0, pan2), otherF = filter('lowpass', 420, 0.6, other), doors = panner();
    noiseSrc.connect(rollF); noiseSrc.connect(otherF);
    v = { pan, roll, rollF, whine, a: osc('sine', 200, whine), pan2, other, doors };
    return v;
  }
  function send(m, tau) {
    levels = m;
    if (!v) return;
    const { set } = g;
    set(v.roll.gain, m.roll, tau); set(v.rollF.frequency, m.rollF, 0.2); set(v.whine.gain, m.whine, tau); set(v.a.frequency, m.whineF, 0.1); set(v.pan.pan, m.pan, 0.15);
    set(v.other.gain, m.other, tau); set(v.pan2.pan, m.otherPan, 0.1);
  }
  function door(to, near, pan) {
    if (to > 0 && last <= 0) { slide(near, pan); heard('open'); }
    if (to < 1 && full && to < last) { full = false; warn(near, pan); heard('warn'); }
    if (to <= 0 && last > 0) { shut(near); heard('close'); }
    if (to >= 1) full = true; else if (to <= 0) full = false;
    last = to;
  }
  const at = (pan) => { v.doors.pan.setValueAtTime(pan, g.ac.currentTime); return g.ac.currentTime + 0.01; };
  const slide = (k, pan) => { if (v) g.kit.burst(at(pan), { freq: 520, to: 900, q: 0.8, peak: 0.05 * k, attack: 0.25, decay: 0.7, bus: v.doors }); };
  const warn = (k, pan) => { if (!v) return; const t = at(pan); g.kit.tone(t, 784, 0.042 * k, 0.35, 0.01, v.doors); g.kit.tone(t + 0.24, 622, 0.042 * k, 0.5, 0.01, v.doors); g.kit.burst(t + 0.2, { freq: 900, to: 480, q: 0.8, peak: 0.04 * k, attack: 0.3, decay: 0.7, bus: v.doors }); };
  const shut = (k) => { if (v) g.kit.burst(g.ac.currentTime + 0.01, { type: 'lowpass', freq: 240, to: 90, peak: 0.16 * k, attack: 0.004, decay: 0.14, bus: v.doors }); };
  return {
    /** Another train or another place: the doors do not sound for what one did not see */
    on() { last = 0; full = false; speed = NaN; accel = 0; },
    update(dt, q) {
      voices();
      const to = fin(q.door), fresh = !Number.isFinite(speed), k = q.riding ? 0.8 : attenuation(fin(q.dist, Infinity), 9, 60);
      if (fresh) { last = to; full = to >= 1; accel = 0; }
      else if (dt > 0) accel += ((fin(q.speed) - speed) / dt - accel) * Math.min(1, dt * 4);
      speed = fin(q.speed);
      if (!(q.dark > 0.9)) door(to, k, q.riding ? 0 : clamp(fin(q.pan), -1, 1)); else { last = to; full = to >= 1; }
      send(mixOf({ ...q, accel }), 0.12);
    },
    quiet() { send(mixOf({}), 0.08); last = 0; full = false; speed = NaN; },
    levels: () => levels,
    dispose() { this.quiet(); },
  };
}
