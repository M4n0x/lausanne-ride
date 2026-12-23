import fs from 'node:fs';
for (const f of process.argv.slice(2)) { const o = JSON.parse(fs.readFileSync(f)); console.log('==', f);
  for (const n in o) { if (n === 'long' || n === 'up') continue; const R = o[n].rows.slice(1); const keys = new Set(R.flatMap((r) => Object.keys(r).filter((k) => !k.endsWith('N') && !['t', 'scale', 'heap', 'gpu'].includes(k))));
    const med = (k, a = R) => { const s = a.map((r) => r[k] || 0).sort((x, y) => x - y); return s[s.length >> 1]; }; const mean = (k, a) => a.reduce((s, r) => s + (r[k] || 0), 0) / a.length;
    const slow = R.filter((r) => r.dt > 25), fast = R.filter((r) => r.dt <= 20);
    console.log(n, 'slow', slow.length, 'of', R.length, '| mean fast -> slow:', [...keys].map((k) => [k, fast.length ? mean(k, fast) : 0, slow.length ? mean(k, slow) : 0]).filter((x) => x[2] > 0.4 || x[1] > 0.4).sort((a, b) => b[2] - a[2]).map((x) => `${x[0]} ${x[1].toFixed(1)}→${x[2].toFixed(1)}`).join('  '));
    let gc = 0, gcMB = 0; for (let i = 1; i < R.length; i++) if (R[i].heap < R[i - 1].heap - 2e6) { gc++; gcMB += (R[i - 1].heap - R[i].heap) / 1e6; } console.log('   GC drops', gc, 'MB', gcMB.toFixed(0), 'heap', (R.at(-1).heap / 1e6).toFixed(0)); } }
