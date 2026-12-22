// STUB — owned by the "audio" agent. Procedural WebAudio layer (no visuals).
export default {
  name: 'audio',
  async load(ctx) {
    return { stub: true, update(dt, ctx) {}, dispose() {} };
  },
};
