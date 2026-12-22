import { chromium } from 'playwright';
import { startStaticServer } from '../../tools/static-server.mjs';
const dist = process.argv[2]; const port = Number(process.argv[3]||4183);
const srv = await startStaticServer({ root: dist, port });
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu'] });
const p = await b.newPage();
p.on('console', m => { if (m.type()!=='log' && m.type()!=='debug') console.log('[console]', m.type(), m.text().slice(0,300)); });
p.on('pageerror', e => console.log('[pageerror]', e.message));
p.on('requestfailed', r => console.log('[failed]', r.url(), r.failure()?.errorText));
const t0=Date.now();
await p.goto(`http://127.0.0.1:${port}/`);
try { await p.waitForFunction(() => window.__game?.ready, null, { timeout: 60000 }); console.log('ready', Date.now()-t0, await p.evaluate(()=>JSON.stringify(window.__game.timings))); } catch (e) { console.log('not ready', await p.evaluate(()=>JSON.stringify({errors:window.__game?.errors, state:window.__game?.state, t:window.__game?.timings}))); }
await b.close(); srv.close?.(); process.exit(0);
