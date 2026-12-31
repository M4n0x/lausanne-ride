// Per-frame mixing: reads the game state and drives the graph. Node-testable with a fake context.
import * as M from './mapping.js';
import { MASTER_GAIN } from './graph.js';
import { createSurfaceProbe } from './surface.js';
import { createGusts } from './wind.js';

const TOLL_RADIUS = 90;

export function createEngine(graph, { random = Math.random } = {}) {
  const { set, sounds, voices: v, buses } = graph;
  const gusts = createGusts(random);
  let t = 0, tickPhase = 0, pedalPhase = 0, slowTimer = 0;
  let shore = Infinity, rough = 0, probe = null, probeRoads = null;
  let hits = null, hops = null, landings = null, knockAt = -1, talkedAt = -Infinity;
  let tolled = false, lastCam = null, camSpeed = 0, lastBell = -1;

  function shoreDistance(hf, x, z) {
    if (!hf?.isLake) return Infinity;
    if (hf.isLake(x, z)) return 0;
    for (const r of [8, 18, 32, 50, 75, 105, 130]) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * 2 * Math.PI;
        if (hf.isLake(x + r * Math.cos(a), z + r * Math.sin(a))) return r;
      }
    }
    return Infinity;
  }

  /** Schedule rhythmic one-shots at `rate` Hz across this frame. Returns the new phase. */
  function pulse(phase, rate, dt, play) {
    if (!(rate > 0)) return 0.8; // the first pulse comes soon after coasting/pedalling starts
    const next = phase + rate * dt;
    const n = Math.min(3, Math.floor(next));
    for (let i = 1; i <= n; i++) play((i - phase) / rate);
    return next - Math.floor(next);
  }

  function toll() {
    if (tolled) return false;
    tolled = true;
    sounds.toll();
    return true;
  }

  return {
    event(type, payload, state) {
      if (state !== 'ride') return;
      if (type === 'bell') {
        if (t - lastBell > 0.25 || lastBell < 0) { lastBell = t; sounds.bell(); }
      } else if (type === 'player:splash') sounds.splash();
      else if (type === 'dock:found') sounds.station();
      else if (type === 'horloge') sounds.horloge(payload?.cue, payload?.gain);
      else if (type === 'landmark:near') {
        if (payload?.landmark?.id === 'cathedrale') toll();
        else sounds.landmark();
      }
    },

    /** talking: Noélie is on the radio */
    update(dt, ctx, talking = false) {
      dt = M.clamp(M.fin(dt), 0, 0.1);
      t += dt;
      const riding = ctx.state === 'ride';
      const p = ctx.player, s = p?.state;
      const cam = ctx.camera?.position;
      const at = riding && s ? s : (ctx.focus ?? cam ?? { x: 0, y: 500, z: 0 });
      const paused = ctx.state === 'paused';

      set(buses.master.gain, paused || ctx.state === 'loading' || ctx.state === 'warmup' ? 0 : MASTER_GAIN, paused ? 0.03 : 0.3);
      set(buses.ride.gain, riding ? 1 : 0);
      set(buses.fx.gain, riding ? 1 : 0);
      set(buses.ambient.gain, 1 - M.clamp(M.fin(p?.carried?.hush), 0, 1)); // (down in the metro the street is not heard)
      if (paused || ctx.state === 'loading' || ctx.state === 'warmup') return;

      // Camera speed drives the wind while flying.
      if (cam && dt > 0) {
        const d = lastCam ? Math.hypot(cam.x - lastCam.x, cam.y - lastCam.y, cam.z - lastCam.z) / dt : 0;
        camSpeed += (M.fin(Math.min(d, 400)) - camSpeed) * Math.min(1, dt * 2);
        lastCam = { x: cam.x, y: cam.y, z: cam.z };
      }

      if (riding && s) {
        const k = hits !== null && s.hits > hits && t - knockAt > 0.35 ? M.knock(s.lastHit) : 0;
        if (k) { knockAt = t; sounds.crash(k); }
        hits = M.fin(s.hits);
        if (hops !== null && s.hops > hops) sounds.hop();
        const l = landings !== null && s.landings > landings ? M.land(s.landV) : 0;
        if (l) sounds.land(l);
        hops = M.fin(s.hops); landings = M.fin(s.landings);
      }

      const speed = riding ? M.fin(s?.speed) : 0;
      const grounded = s?.grounded !== false;
      const input = p?.input;
      const braking = riding && !!input && (!!input.brake || (input.throttle < 0 && speed > 0.3));
      const pedalling = riding && !!s?.pedalling && grounded;

      slowTimer -= dt;
      if (slowTimer <= 0) {
        slowTimer = 0.2;
        if (ctx.roads && ctx.roads !== probeRoads) { probeRoads = ctx.roads; probe = createSurfaceProbe(ctx.roads); }
        rough = riding && probe && !s?.groundId?.startsWith?.('subway:') ? probe(at.x, at.z) : 0;   // (w19: not the street over a subway)
        shore = shoreDistance(ctx.heightfield, at.x, at.z);
      }

      // Flying: the wind follows the camera, gently (60–200 m/s → a fast ride's wind at most).
      const w = gusts(dt, (riding ? M.wind(speed, s?.pitch) : M.wind(Math.min(11, camSpeed * 0.07), 0)).gain);
      set(v.wind.body.g.gain, w.body, 0.12);
      set(v.wind.body.f.frequency, w.bodyF, 0.2);
      set(v.wind.air.g.gain, w.air, 0.12);
      set(v.wind.air.f.frequency, w.airF, 0.2);
      set(v.wind.pan.pan, w.pan, 0.3);

      const ty = M.tyre(speed, grounded, rough);
      if (talking) talkedAt = t;
      const since = t - talkedAt; // the rumble comes back slowly after her line, then follows the bike closely again
      set(v.tyre.g.gain, ty.gain * (talking ? M.behindHer(rough) : 1), talking ? 0.12 : since < 1.5 ? 0.45 : undefined);
      set(v.tyre.f.frequency, ty.freq);
      set(v.tyre.depth.gain, ty.depth);
      set(v.tyre.lfo.frequency, ty.rate);

      const sq = M.squeal(speed, braking, grounded);
      set(v.squeal.g.gain, sq.gain, 0.05);
      set(v.squeal.a.frequency, sq.freq);
      set(v.squeal.b.frequency, sq.freq * 1.015);

      const sc = M.scrub(speed, s?.skid, braking, grounded);
      set(v.scrub.g.gain, sc.gain, 0.04);
      set(v.scrub.f.frequency, sc.freq, 0.05);

      const mo = M.motor(speed, riding && !!s?.boosting);
      set(v.motor.g.gain, mo.gain, 0.12);
      set(v.motor.a.frequency, mo.freq, 0.15);
      set(v.motor.b.frequency, mo.freq * 3.02, 0.15);

      // Lapping: two slow swells out of step.
      const height = M.fin(at.y, 500) - (ctx.config?.lakeLevel ?? 372.13);
      const swell = Math.max(0, Math.sin(t * 1.9)) ** 3 + 0.7 * Math.max(0, Math.sin(t * 1.27 + 2)) ** 4;
      const water = M.lapping(Math.min(shore, graph.shore.dist), height);
      const lake = v.lake.mix(0.17 * water, 1, 0.6);
      set(v.lap.g.gain, water * (lake ? 0.012 : 0.03 + 0.16 * swell), 0.18);
      set(v.lap.f.frequency, 350 + 700 * swell, 0.12);

      const high = M.clamp(1 - (height - 250) / 600, 0.25, 1); // the city fades with altitude
      const hum = M.cityHum(at.x, at.z) * high;
      const street = v.street.mix(2.2 * hum + 0.045 * water, 1, 0.7);
      set(v.hum.g.gain, street ? 0 : hum * (1 + 0.15 * Math.sin(t * 0.23)), 0.5);

      pedalPhase = pulse(pedalPhase, M.pedalRate(speed, pedalling), dt, sounds.pedal);
      const clicks = riding && grounded ? M.tickRate(speed, pedalling, braking) : 0;
      const coasting = v.coast.mix(0.075 * Math.min(1, clicks / 32), 0.68 + clicks * 0.009, 0.09);
      tickPhase = pulse(tickPhase, coasting ? 0 : clicks, dt, sounds.tick);

      const c = ctx.config?.places?.cathedral;
      if (riding && s && c && !tolled && Math.hypot(s.x - c.x, s.z - c.z) < TOLL_RADIUS) toll();
    },
  };
}
