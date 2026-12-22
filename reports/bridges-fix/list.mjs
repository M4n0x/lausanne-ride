// node reports/bridges-fix/list.mjs <run dir> — bridges-owned actionable spots of a robot run
import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync(process.argv[2] + '/stuck.json', 'utf8'));
const a = s.clusters.filter((c) => c.owner === 'bridges' && c.actionable !== false);
console.log(a.length, 'bridges spots');
for (const c of a) console.log(c.cat, c.x, c.z, c.y, 'r' + c.routes, 'h' + c.hard, JSON.stringify(c.blocker), (c.ways || []).map((w) => `${w.id}:${w.kind}:${w.name || ''}`).join(' '), 'heading', c.heading);
