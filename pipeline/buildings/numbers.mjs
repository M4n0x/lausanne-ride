// House numbers and addresses (w19), from the doors that are left in details.bin.gz and the entrances they stand for (entrances.json, entered.json
// of build.py). Called at the end of every shopfronts.mjs, so that the two files always count the same doors:
//   public/data/buildings/numbers.bin.gz     the plate of each street door (src/world/buildings/numbers.js)
//   public/data/buildings/addresses.json.gz  every address and where to stand for it: only ?report loads it (src/ui/report/places.js)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { parseDetails } from '../../src/world/buildings/details.js';
import { encodeNumbers } from '../../src/world/buildings/numbers.js';

const pack = (b) => zlib.gzipSync(b, { level: 9 });

export function writeNumbers(root) {
  const at = (...p) => path.join(root, ...p), placed = at('data-raw', 'buildings', 'entered.json');
  if (!fs.existsSync(placed)) { console.log('numbers: no entered.json (build.py)'); return; }
  const b = zlib.gunzipSync(fs.readFileSync(at('public', 'data', 'buildings', 'details.bin.gz')));
  const D = parseDetails(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const { streets, entrances } = JSON.parse(fs.readFileSync(at('pipeline', 'buildings', 'entrances.json')));
  const doors = [], of = new Map();                      // the street doors in order, by house
  for (let i = 0; i < D.n; i++) if (D.kind[i] === 3) {
    if (!of.has(D.building[i])) of.set(D.building[i], []);
    of.get(D.building[i]).push(doors.length);
    doors.push([D.x[i], D.z[i], D.h[i]]);
  }
  const plates = [], where = new Map(), used = new Set(), s = { doors: doors.length, plates: 0, byAnnex: 0, gone: 0 };
  const nearest = (house, x, z, max) => {
    let best = -1, bd = max;
    for (const k of of.get(house) ?? []) { const d = Math.hypot(doors[k][0] - x, doors[k][1] - z); if (d < bd && !used.has(k)) { bd = d; best = k; } }
    return best;
  };
  for (const r of JSON.parse(fs.readFileSync(placed))) {
    const [e, house] = r;
    if (e < 0) continue;
    const [ex, ez, , n] = entrances[e], school = r[2] === 'school';
    const k = school ? nearest(house, ex, ez, 15) : r.length > 3 ? nearest(house, r[2], r[4], 0.8) : -1;
    if (k < 0) { if (r.length > 3) s.gone++; continue; }
    let side = r[5];
    if (school) {                                        // two leaves: the plate on the outer side of this one
      const other = of.get(house).find((q) => q !== k && Math.hypot(doors[q][0] - doors[k][0], doors[q][1] - doors[k][1]) < 1.6);
      side = other === undefined ? 1 : (doors[k][0] - doors[other][0]) * Math.cos(doors[k][2]) + (doors[k][1] - doors[other][1]) * Math.sin(doors[k][2]) > 0 ? 1 : -1;
    }
    used.add(k); where.set(e, k);
    if (!n || n.includes('.')) { s.byAnnex++; continue; }        // "9.1": a number of the register for an annex or a back door, on no plate
    plates.push({ door: k, side, text: n });
  }
  s.plates = plates.length;
  const bin = pack(encodeNumbers(plates));
  fs.writeFileSync(at('public', 'data', 'buildings', 'numbers.bin.gz'), bin);
  // street -> [number, x, z (dm), heading of the door in degrees; no heading: the register's point]
  const list = streets.map((name) => [name, []]);
  entrances.forEach(([x, z, st, n], e) => {
    if (!n) return;
    const d = where.has(e) ? doors[where.get(e)] : null;
    list[st][1].push(d ? [n, Math.round(d[0] * 10), Math.round(d[1] * 10), Math.round(d[2] * 180 / Math.PI)] : [n, Math.round(x * 10), Math.round(z * 10)]);
  });
  const json = pack(JSON.stringify({ version: 1, source: 'Federal register of buildings and dwellings (GWR)', streets: list }));
  fs.writeFileSync(at('public', 'data', 'buildings', 'addresses.json.gz'), json);
  console.log(JSON.stringify({ numbers: bin.length, addresses: json.length, ...s }));
}
