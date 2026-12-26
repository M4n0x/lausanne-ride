// One stereo position per sound, updated with the street scan. Let the clips
// run between encounters so passing the next group doesn't restart a phrase.
import { MODES } from '../people/crowd.js';
import { murmur } from './city.js';

export function createVoices({ samples, set, panner, to, where, occluded, L, random }) {
  function voice(name, ref, range) {
    const pan = panner(to), clip = samples.loop(name, pan, random());
    let until = 0, speaking = false, rate = 1, level = 0;
    return {
      get level() { return level; },
      update(ctx, dt, at, strength) {
        const p = at && where(at.x, at.z, ref, range);
        if (!p?.gain || !strength) {
          speaking = false;
          until = 0;
        } else if ((until -= dt) <= 0) {
          // Alternate short fragments and quiet gaps, even if parked by a table.
          speaking = !speaking;
          until = speaking ? 3 + random() * 4 : 2 + random() * 6;
          rate = 0.97 + 0.06 * random();
        }
        if (p?.gain) set(pan.pan, p.pan * 0.75, 0.24);
        level = speaking ? strength * p.gain * (occluded(ctx, at.x, at.z, p.d) ? 0.18 : 1) : 0;
        clip.mix(level, rate, 0.22);
      },
    };
  }
  const cafe = voice('terrace', 7, 26), chat = voice('promenade', 6, 24), steps = voice('walkers', 4, 13);
  let people = 0;
  return {
    update(ctx, dt, riding, tables) {
      let table, group, walker, nearest = 26 ** 2, person = 24 ** 2, foot = 13 ** 2;
      people = 0;
      if (riding) {
        for (const s of tables) {
          const d = (s.x - L.x) ** 2 + (s.z - L.z) ** 2;
          if (d < nearest) { nearest = d; table = s; }
        }
        const c = ctx.layers?.people?.crowd;
        for (let i = 0; i < (c?.n ?? 0); i++) {
          if (!c.active[i]) continue;
          const d = (c.x[i] - L.x) ** 2 + (c.z[i] - L.z) ** 2;
          if (d >= 24 ** 2 || Math.abs(c.y?.[i] - L.y) > 9) continue;
          people++;
          if (d < person) { person = d; group = { x: c.x[i], z: c.z[i] }; }
          if (d < foot && c.mode?.[i] === MODES.WALK) { foot = d; walker = { x: c.x[i], z: c.z[i] }; }
        }
      }
      cafe.update(ctx, dt, table, 0.58);
      chat.update(ctx, dt, group, people < 2 ? 0 : (0.29 + 0.28 * murmur(people)) * (cafe.level > 0.15 ? 0.45 : 1));
      steps.update(ctx, dt, walker, 0.22);
    },
    stats: () => ({ people, terrace: cafe.level, conversation: chat.level, footsteps: steps.level }),
  };
}
