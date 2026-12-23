// Cold loads under a throttled network, builds taking turns: node load.mjs <mbit> <rounds> <b1> <b2>
import { launch, waitQuiet } from './lib.mjs';
const [,, mbit, rounds, ...builds] = process.argv; const acc = Object.fromEntries(builds.map((b) => [b, []]));
const b = await launch();
for (let k = 0; k < Number(rounds); k++) for (const n of k % 2 ? [...builds].reverse() : builds) {
  await waitQuiet(); const c = await b.newContext({ viewport: { width: 1280, height: 720 } }); const p = await c.newPage(); const cdp = await c.newCDPSession(p);
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: mbit * 125000, uploadThroughput: 625000 });
  let bytes = 0; cdp.on('Network.dataReceived', (e) => { bytes += e.encodedDataLength; });
  await p.goto(`http://127.0.0.1:4311/${n}/`, { waitUntil: 'commit' }); await p.waitForFunction(() => window.__game?.ready, null, { timeout: 90000, polling: 50 });
  acc[n].push({ ready: await p.evaluate(() => performance.getEntriesByName('ca:ready')[0].startTime), mb: bytes / 1e6 }); await c.close();
}
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
for (const n of builds) console.log(`${mbit} Mbit/s ${n.padEnd(20)} ready ${(med(acc[n].map((x) => x.ready)) / 1000).toFixed(2)} s  [${acc[n].map((x) => (x.ready / 1000).toFixed(2)).join(', ')}]  ${med(acc[n].map((x) => x.mb)).toFixed(1)} MB before ready`);
await b.close();
