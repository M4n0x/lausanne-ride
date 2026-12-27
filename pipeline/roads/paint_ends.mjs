// (w20) Paint ends at the kerb: a line that runs up to 3.5 m past a kerb onto the pavement stops 5 cm before it (300 did: guides through junctions, stop lines, ends of parking bays).
// The kerbs are taken as the game draws them, so this runs after build_roads.py and markings.py:  node pipeline/roads/paint_ends.mjs   writes public/data/roads/markings.json.gz
// Not touched: bays that lie half on the pavement (width 0.13, see SURVEY.md), the strokes of cycle tracks on pavements, crosses, what lies more than 3.5 m behind a kerb, refuges, and lines on another level than the kerb.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

export const TAIL = 3.5, SHORT = 0.05;
const ON_PAVEMENT = 0.13;

const name = (p) => p.map((v) => v.toFixed(2)).join();
/** the strokes of the cycle tracks on pavements (street_survey.json `tracks`), each measured by itself: they cross kerbs where the track does */
export const trackStrokes = (survey) => new Set(survey.tracks.flatMap((r) => { const out = []; for (let i = 3; i + 3 < r.length; i += 4) out.push(name(r.slice(i, i + 4))); return out; }));
/** the arm of a no-parking cross, 1 m */
const isArm = (l) => l[1] === 0.12 && l.length === 9 && Math.abs(Math.hypot(l[7] - l[5], l[8] - l[6]) - 1) < 0.03;

/** [line number, new line or null (nothing left)] for every painted line that runs over one of the kerbs `curbs` (buildRoads); `tracks`: strokes that may */
export function paintOverKerbs(ways, curbs, lines, tracks = new Set()) {
  const by = new Map(ways.map((w) => [w.id, w])), grid = new Map(), key = (x, z) => Math.floor(x / 4) * 100003 + Math.floor(z / 4);
  const level = (w) => (w ? `${w.layer || 0}${w.bridge ? 'b' : ''}${w.tunnel ? 't' : ''}` : '0');
  for (const { way, island, pts } of curbs) {
    if (island || !by.has(way)) continue;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const s = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3], by.get(way)], L = Math.hypot(s[2] - s[0], s[3] - s[1]), seen = new Set();
      if (!(L > 0 && L < 12)) continue;
      for (let t = 0; t <= L; t += 1.5) seen.add(key(s[0] + ((s[2] - s[0]) * t) / L, s[1] + ((s[3] - s[1]) * t) / L));
      for (const k of seen) (grid.get(k) ?? grid.set(k, []).get(k)).push(s);
    }
  }
  const off = (w, x, z) => { // m from the middle line of the street
    let d = Infinity;
    for (let p = w.pts, i = 0; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z));
    }
    return d;
  };
  /** m from the start of P [[x, z], …] to the last kerb within TAIL that has the start on its pavement side; 0: none */
  const over = (P, lev) => {
    let run = 0, far = 0;
    for (let i = 0; i + 1 < P.length && run < TAIL; i++) {
      const [a, b] = P[i], [c, d] = P[i + 1], rx = c - a, rz = d - b, L = Math.hypot(rx, rz), near = new Set();
      for (let t = 0; t <= Math.min(L, TAIL - run) + 2; t += 2) for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const s of grid.get(key(a + (rx * t) / (L || 1) + u * 4, b + (rz * t) / (L || 1) + v * 4)) ?? []) near.add(s);
      for (const s of near) {
        const qx = s[2] - s[0], qz = s[3] - s[1], k = rx * qz - rz * qx;
        if (Math.abs(k) < 1e-9 || level(s[4]) !== lev) continue;
        const t = ((s[0] - a) * qz - (s[1] - b) * qx) / k, u = ((s[0] - a) * rz - (s[1] - b) * rx) / k, m = run + t * L;
        if (t < 0 || t > 1 || u < 0 || u > 1 || m > TAIL || m <= far) continue;
        if (off(s[4], ...P[0]) > off(s[4], a + rx * t, b + rz * t) + 0.02) far = m;
      }
      run += L;
    }
    return far;
  };
  const cut = (P, m) => { // P without its first m metres
    for (let i = 0; i + 1 < P.length; i++) {
      const L = Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]);
      if (m < L) return [[P[i][0] + ((P[i + 1][0] - P[i][0]) * m) / L, P[i][1] + ((P[i + 1][1] - P[i][1]) * m) / L], ...P.slice(i + 1)];
      m -= L;
    }
    return null;
  };
  const out = [];
  lines.forEach((l, n) => {
    if (l[1] === ON_PAVEMENT || l.length < 9 || isArm(l) || (l.length === 9 && tracks.has(name(l.slice(5))))) return;
    let P = []; for (let i = 5; i + 1 < l.length; i += 2) P.push([l[i], l[i + 1]]);
    const lev = level(by.get(l[4])); let hit = false;
    for (let e = 0; e < 2 && P; e++) {
      const m = over(P, lev);
      if (m > SHORT + 0.02) { P = cut(P, m + SHORT); hit = true; }
      if (P) P.reverse();
    }
    if (!hit) return;
    const L = P ? P.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0), 0) : 0;
    out.push([n, L < 0.25 ? null : [...l.slice(0, 5), ...P.flat().map((v) => Math.round(v * 100) / 100)]]);
  });
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = new URL('../../', import.meta.url), src = (p) => import(new URL(`src/${p}`, root));
  const assets = (await src('core/assets.js')).default, { Heightfield } = await src('core/heightfield.js'), { buildRoads, decodeAreas } = await src('world/roads/build.js');
  const file = new URL('public/data/roads/markings.json.gz', root), markings = JSON.parse(gunzipSync(readFileSync(file)));
  const [roads, render, bridges, hf, area] = await Promise.all([assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
  const { curbs } = await buildRoads({ roads, render, bridges, areaData: decodeAreas(area), hf, markings });
  const survey = JSON.parse(readFileSync(new URL('street_survey.json', import.meta.url)));
  const hits = new Map(paintOverKerbs(roads.ways, curbs, markings.lines, trackStrokes(survey))), gone = [...hits.values()].filter((l) => !l).length;
  markings.lines = markings.lines.flatMap((l, i) => (hits.has(i) ? (hits.get(i) ? [hits.get(i)] : []) : [l]));
  writeFileSync(file, gzipSync(JSON.stringify(markings), { level: 9 }));
  console.log(`${hits.size - gone} lines end at the kerb now, ${gone} lay on a pavement altogether`);
}
