// Separate stems from the Ouchy preview, levelled to about -20 dB RMS.
// The graph is built synchronously. Fetch each clip once, after the sound gesture,
// and leave the quieter procedural sources available if a file doesn't decode.
export function createSamples(ac, count, gain, set) {
  const channels = new Map();
  function loop(name, to, offset = 0) {
    const out = gain(0, to);
    const src = count(ac.createBufferSource());
    src.loop = true;
    src.connect(out);
    const channel = {
      out, src, offset, ready: false,
      mix(level, rate = 1, tau = 0.25) {
        if (!channel.ready) return false;
        set(out.gain, level, tau);
        set(src.playbackRate, rate, tau);
        return true;
      },
    };
    if (!channels.has(name)) channels.set(name, []);
    channels.get(name).push(channel);
    return channel;
  }
  async function load(assets) {
    await Promise.all([...channels].map(async ([name, group]) => {
      try {
        const bytes = await assets.loadBinary('audio/' + name + '.mp3', { priority: 'low' });
        const buffer = await ac.decodeAudioData(bytes);
        if (ac.state === 'closed') return;
        for (const c of group) {
          c.src.buffer = buffer;
          c.src.start(0, c.offset * buffer.duration);
          c.ready = true;
        }
      } catch (e) {
        if (ac.state !== 'closed') console.warn('[audio]', name, e.message);
      }
    }));
  }
  return { loop, load, ready: () => [...channels].filter(([, group]) => group[0].ready).map(([name]) => name) };
}
