// quick data peek (buildings-fix agent)
import fs from 'node:fs';
const d = JSON.parse(fs.readFileSync(new URL('../../public/data/roads/roads.json', import.meta.url)));
console.log(Object.keys(d));
for (const [k, v] of Object.entries(d)) {
  if (Array.isArray(v)) console.log(k, v.length, JSON.stringify(v[0]).slice(0, 700));
  else console.log(k, JSON.stringify(v).slice(0, 300));
}
