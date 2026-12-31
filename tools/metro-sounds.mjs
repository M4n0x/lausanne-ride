// Short clips of what one hears on the m2, to judge by ear: npm run dev, then  node tools/metro-sounds.mjs --base http://127.0.0.1:5173 --out /tmp/clips
// platform.wav: a train comes in, opens, warns, closes, leaves; ride.wav: from one stop to the next, inside; bike.wav: one's own bike at 20 km/h, to compare.
import { chromium } from 'playwright';
import fs from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const base = arg('base', 'http://127.0.0.1:5173'), out = arg('out', '/tmp/metro-sounds'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage();
await page.route('**/clip.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })); await page.goto(`${base}/clip.html`);
const clips = await page.evaluate(async () => {
  const at = (p) => import(`/src/world/${p}`), [{ createGraph, MASTER_GAIN }, { createEngine }, { createRideSound }, sim, { stopOf }] = await Promise.all(['audio/graph.js', 'audio/engine.js', 'metro/ride/sound.js', 'metro/sim.js', 'metro/ride/journey.js'].map(at));
  const data = await (await fetch('/data/metro/metro.json')).json(), line = data.lines.find((l) => l.id === 'm2'), S = sim.buildSchedule(line, { turnB: sim.chooseTurn(line).turnB }), st = {};
  async function clip(secs, make) {
    const ac = new OfflineAudioContext(2, 44100 * secs, 44100), g = createGraph(ac), step = make(g), H = 1 / 50;
    g.buses.master.gain.value = MASTER_GAIN;
    for (let t = 0; t < secs - H; t += H) ac.suspend(t).then(() => { step(t, H); ac.resume(); });
    const b = await ac.startRendering(), n = b.length, a = b.getChannelData(0), c = b.getChannelData(1), pcm = new Int16Array(n * 2); let peak = 0; const loud = [];
    for (let i = 0; i < n; i++) { peak = Math.max(peak, Math.abs(a[i]), Math.abs(c[i])); pcm[2 * i] = a[i] * 32767; pcm[2 * i + 1] = c[i] * 32767; }
    for (let s = 0; s + 44100 <= n; s += 44100) { let q = 0; for (let i = s; i < s + 44100; i++) q += a[i] ** 2 + c[i] ** 2; loud.push(Math.round(10 * Math.log10(q / 88200 + 1e-12))); }
    let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 32768) bin += String.fromCharCode(...u8.subarray(i, i + 32768));
    return { peak: +peak.toFixed(3), loud, pcm: btoa(bin) };
  }
  const q = stopOf(S, 0, 'Lausanne-Flon'), next = stopOf(S, 0, 'Riponne - Maurice Béjart'), ride = (g, f) => { const s = createRideSound({ layers: { audio: { graph: () => g } } }); return (t, dt) => s.update(dt, f(t)); };
  const names = S.phases.filter((p) => p.dwell).map((p) => p.stop); if (!q || !next) throw new Error(names.join());
  return {
    platform: await clip(Math.ceil(q.T) + 20, (g) => ride(g, (t) => { sim.unitState(S, 0, q.t0 - 10 + t, st); const d = q.s + 3 - st.s; return { riding: false, speed: st.speed, door: st.door, dist: Math.hypot(d < 0 ? Math.max(0, -d - S.len) : d, 3), pan: Math.max(-0.85, Math.min(0.85, d / 20)), day: 0, dark: 0, other: null }; })),
    ride: await clip(Math.ceil(next.t0 - q.t0 - q.T) + 12, (g) => ride(g, (t) => { sim.unitState(S, 0, q.t0 + q.T - 5 + t, st); return { riding: true, speed: st.speed, door: st.door, day: 0, dark: 0, other: null }; })),
    bike: await clip(6, (g) => { const e = createEngine(g), ctx = { state: 'ride', config: {}, player: { state: { x: 0, z: 0, y: 500, speed: 5.6, grounded: true, pedalling: true }, input: { throttle: 1 } } }; return (t, dt) => e.update(dt, ctx); }),
  };
});
await browser.close();
for (const [name, c] of Object.entries(clips)) {
  const pcm = Buffer.from(c.pcm, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(44100, 24); h.writeUInt32LE(176400, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(`${out}/${name}.wav`, Buffer.concat([h, pcm])); console.log(name, 'peak', c.peak, 'dB each second', c.loud.join(' '));
}
