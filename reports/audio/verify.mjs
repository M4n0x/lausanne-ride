// node reports/audio/verify.mjs — real key presses in the full game, plus an offline render of the graph.
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://127.0.0.1:5221/';
const browser = await chromium.launch({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || /audio/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => errors.push(String(e.stack || e).slice(0, 500)));
await page.goto(`${base}?skipIntro`);
await page.waitForFunction(() => window.__game?.ready, null, { timeout: 180000 });
await page.waitForTimeout(2000);
const stats = () => page.evaluate(() => window.__game.ctx.layers.audio.stats());
const out = { before: await stats() };
await page.keyboard.down('KeyW'); await page.waitForTimeout(2000);
out.pedalling = await stats();
await page.keyboard.up('KeyW'); await page.keyboard.press('KeyB'); await page.waitForTimeout(1500);
out.coastAndBell = await stats();
await page.keyboard.press('KeyN'); await page.waitForTimeout(300);
out.off = await stats();
await page.keyboard.press('KeyN'); await page.waitForTimeout(500);
out.on = await stats();
await page.keyboard.press('Escape'); await page.waitForTimeout(600);
out.paused = await stats();

out.offline = await page.evaluate(async () => {
  const { createGraph } = await import('/src/world/audio/graph.js');
  const { createEngine } = await import('/src/world/audio/engine.js');
  const res = {};
  const scenarios = {
    idle: {}, sprintBoost: { speed: 12.5, pedalling: true, boosting: true }, fastDownhill: { speed: 16, pitch: -0.12 },
    brake: { speed: 10, brake: true }, events: { speed: 6, events: true },
  };
  for (const [name, sc] of Object.entries(scenarios)) {
    const ac = new OfflineAudioContext(1, 44100 * 3, 44100);
    const graph = createGraph(ac);
    const engine = createEngine(graph);
    const game = { state: 'ride', config: window.__game.ctx.config, player: {
      state: { x: -300, y: 470, z: -700, speed: 0, pitch: 0, grounded: true, ...sc }, input: { throttle: 0, brake: !!sc.brake } } };
    // Drive the mixer at 20 Hz while rendering.
    for (let i = 0; i < 59; i++) {
      ac.suspend((i + 1) * 0.05).then(() => {
        engine.update(0.05, game);
        if (sc.events && i === 20) for (const e of ['bell', 'dock:checkin', 'player:splash']) engine.event(e, {}, 'ride');
        ac.resume();
      });
    }
    engine.update(0.05, game);
    const d = (await ac.startRendering()).getChannelData(0);
    let peak = 0, sum = 0, nan = 0;
    for (const x of d) { if (!Number.isFinite(x)) nan++; else { peak = Math.max(peak, Math.abs(x)); sum += x * x; } }
    res[name] = { peak: +peak.toFixed(3), rms: +Math.sqrt(sum / d.length).toFixed(4), nan };
  }
  return res;
});
out.gameErrors = await page.evaluate(() => window.__game.errors);
out.console = errors;
await browser.close();
console.log(JSON.stringify(out, null, 1));
