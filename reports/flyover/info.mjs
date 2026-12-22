import { chromium } from 'playwright';
const b = await chromium.launch(); const pg = await b.newPage();
await pg.goto('http://127.0.0.1:5216/'); await pg.waitForFunction(() => window.__game?.ready, null, { timeout: 120000 });
console.log(await pg.evaluate(() => { const f = window.__game.ctx.flyover; const p = f.path; return JSON.stringify({ dur: p.duration, tries: p.planTries, A: p.approach.map(Math.round), crowns: p.world.crownCount, log: p.planLog }); }));
await b.close();
