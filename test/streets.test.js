// Streets as surveyed (w18): kerb to kerb, pavements, corners and paint against pipeline/roads/street_survey.json
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { betweenWalls, buildRoads, clearOfKerbs, deckWalkSpan, decodeAreas, nearRing, offWall, planCurbs, polyline, tidyKerbs } from '../src/world/roads/build.js';
import { SurfaceGrid } from '../src/world/roads/surface.js';
import { Corner, joints, sectionOf } from '../src/world/roads/edges.js';
import { canPaint, chequers } from '../src/world/roads/markings.js';
import { TYPES, parseParked } from '../src/world/traffic/format.js';
import { baysAstride } from '../pipeline/traffic/placement-env.mjs';
import { parseProps } from '../src/world/props/format.js';

const [roads, render, bridges, packed, hf, area] = await Promise.all([
  assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'),
  assets.loadBinary('roads/markings.json.gz'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
const markings = JSON.parse(new TextDecoder().decode(packed));
const survey = JSON.parse(await readFile(new URL('../pipeline/roads/street_survey.json', import.meta.url), 'utf8'));
const stairs = await assets.loadJSON('stairs/stairs.json'), stair = (f) => JSON.parse(readFileSync(new URL(`../pipeline/stairs/${f}`, import.meta.url), 'utf8'));
const built = await buildRoads({ roads, render, bridges, areaData: decodeAreas(area), hf, markings });
const grid = new SurfaceGrid(built.geos, ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel', 'wood']);
await grid.build(async () => {});
const q = { y: -Infinity, group: null };
/** What one stands on at (x, z): the group of the drawn surface, or null. */
const ground = (x, z) => { q.group = null; grid.top(x, z, q, hf.getHeight(x, z) + 0.5); return q.y > -Infinity ? q.group : null; };

const parked = await assets.loadJSON('traffic/parked.json');
const byId = new Map(roads.ways.map((w) => [w.id, w]));
const STREET = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street']);
/** Every ~6 m of the surveyed streets, away from junctions: { w, s, side, kerb, pavement, at(t) → [x, z] } */
function* stations(step = 6) {
  const nodes = new Map();
  for (const w of roads.ways) if (STREET.has(w.kind) || w.kind === 'service') w.nodes.forEach((n, k) => nodes.set(n, (nodes.get(n) || 0) + (k && k < w.nodes.length - 1 ? 2 : 1)));
  for (const w of roads.ways) {
    const e = survey.ways[w.id];
    if (!e || w.bridge || !STREET.has(w.kind) || (w.surface && w.surface !== 'asphalt')) continue;
    const pl = polyline(w.pts), busy = [];
    if (Math.abs(e[e.length - 5] / 10 - pl.L) > 0.6) continue;
    for (let k = 0, s = 0; k < w.nodes.length; k++) { if (k) s += Math.hypot(w.pts[2 * k] - w.pts[2 * k - 2], w.pts[2 * k + 1] - w.pts[2 * k - 1]); if (nodes.get(w.nodes[k]) > 2) busy.push(s); }
    for (let s = 3; s < pl.L - 3; s += step) {
      if (busy.some((b) => Math.abs(b - s) < 18)) continue;
      let i = 0;
      while (i < e.length - 10 && e[i + 5] / 10 < s) i += 5;
      const f = (s - e[i] / 10) / ((e[i + 5] - e[i]) / 10 || 1), at = (k) => (e[i + k] + (e[i + 5 + k] - e[i + k]) * f) / 100;
      const p = pl.at(s, {}), clear = Math.abs(e[i + 1] - e[i + 6]) < 25 && Math.abs(e[i + 2] - e[i + 7]) < 25;
      if (!clear || Math.abs(p.x) > 1200 || Math.abs(p.z) > 1450) continue;
      for (const side of [-1, 1]) yield { w, s, side, kerb: at(side > 0 ? 2 : 1), pavement: at(side > 0 ? 4 : 3), at: (t) => [p.x - p.tz * t * side, p.z + p.tx * t * side] };
    }
  }
}

test('the asphalt ends at the surveyed kerb on both sides of every street', () => {
  let n = 0, good = 0;
  const bad = new Map();
  for (const c of stations()) {
    n++;
    const inside = ground(...c.at(c.kerb - 0.3)), outside = ground(...c.at(c.kerb + 0.35));
    if (inside === 'asphalt' && outside !== 'asphalt') good++;
    else bad.set(c.w.name, (bad.get(c.w.name) || 0) + 1);
  }
  assert.ok(n > 6000, `${n} places looked at`);
  assert.ok(good / n > 0.95, `${(100 * good / n).toFixed(1)} % of ${n} places: ${[...bad].sort((a, b) => b[1] - a[1]).slice(0, 8).map((q) => q.join(' ')).join(', ')}`);
});

test('pavements reach from the kerb to where they end in reality', () => {
  let n = 0, good = 0;
  for (const c of stations()) {
    if (c.pavement < 0.9) continue;
    n++;
    if (ground(...c.at(c.kerb + 0.3)) && ground(...c.at(c.kerb + c.pavement - 0.2))) good++;
  }
  assert.ok(n > 3000, `${n} places looked at`);
  assert.ok(good / n > 0.96, `${(100 * good / n).toFixed(1)} % of ${n} places paved from kerb to end`);
});

test('no pavement on grass and hedges: green in the aerial photo behind the kerb, no street surface there (w20, report 148: the first survey took the edge of a hedge for the end of a pavement)', () => {
  const green = {
    "Avenue d'Echallens": [[-1076.0, -1284.8], [-1107.1, -1319.1]],
    "Avenue de l'Élysée": [[-63.3, 404.6]],
    "Chemin du Trabandan": [[851.7, 17.5]],
    "Avenue Général Guisan": [[820.2, 853.5], [772.0, 852.5]],
    "Chemin du Moléson": [[1134.4, -855.8], [1148.4, -898.0], [1136.9, -915.5]],
    "Chemin de Fontenay": [[-1200.9, -215.5]],
    "Avenue Mon-Repos": [[582.3, -494.1], [645.1, -455.3]],
    "Chemin des Bruyères": [[-1132.6, -167.7], [-1158.2, -181.6]],
    "Chemin de la Source": [[1092.5, 494.9]],
    "Chemin du Vanil": [[1066.6, 80.7]],
    "Avenue de Riant-Mont": [[-84.4, -1221.1]],
    "Avenue de Rhodanie": [[-752.0, 680.1]],
    "Chemin du Levant": [[1169.7, -683.7]],
    "Avenue Jean-Daniel-Abram-Davel": [[-316.5, -1448.6]],
    "Chemin de Bonne-Espérance": [[1077.6, 69.6]],
    "Avenue des Alpes": [[463.7, 27.9], [495.3, 32.9], [417.5, 6.1]],
    "Avenue du Tribunal-Fédéral": [[815.0, -511.6], [727.0, -568.7], [610.8, -622.5], [612.3, -628.0]],
  };
  for (const [street, places] of Object.entries(green)) for (const [x, z] of places) assert.equal(ground(x, z), null, `${street} at ${x}, ${z}`);
});

// ---------------------------------------------------------------------------------------------- paint
const WHITE = 0, YELLOW = 1;
/** Points every `step` m along a line of markings.json: [x, z, tx, tz]. */
function* along(l, step = 1) {
  for (let i = 5; i + 3 < l.length; i += 2) {
    const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], L = Math.hypot(dx, dz);
    for (let s = step / 2; s < L; s += step) yield [l[i] + (dx * s) / L, l[i + 1] + (dz * s) / L, dx / L, dz / L];
  }
}
const length = (l) => { let m = 0; for (let i = 5; i + 3 < l.length; i += 2) m += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); return m; };
const is = (l, colour, width, dash, gap) => l[0] === colour && l[1] === width && l[2] === dash && l[3] === gap;
/** Cycle lanes: 3 m and 3 m apart, 1 m in places. (Solid stretches look like other yellow lines.) */
const isCycle = (l) => is(l, YELLOW, 0.15, 3, 3) || is(l, YELLOW, 0.15, 1, 1);
/** Where a point lies on the streets: { w, t: m right of the line, kerb: m from the line to the kerb on that side }, the one it is deepest in. */
const cells = new Map();
for (const w of roads.ways) {
  if (!STREET.has(w.kind) && !['service', 'busway'].includes(w.kind) && !/_link$/.test(w.kind)) continue;
  const pl = polyline(w.pts), sec = sectionOf(w);
  for (let s = 0; s <= pl.L; s += 1) { const p = pl.at(s, {}), k = `${Math.floor(p.x / 8)},${Math.floor(p.z / 8)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push({ w, s, x: p.x, z: p.z, tx: p.tx, tz: p.tz, sec, L: pl.L }); }
}
function place(x, z, want = () => true) {
  let best = null, room = -Infinity;
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const p of cells.get(`${Math.floor(x / 8) + i},${Math.floor(z / 8) + j}`) || []) {
    const dx = x - p.x, dz = z - p.z, a = dx * p.tx + dz * p.tz, t = dz * p.tx - dx * p.tz;
    if (Math.abs(a) > (p.s < 1 || p.s > p.L - 1 ? 1.5 : 0.75) || Math.abs(t) > 15 || !want(p)) continue;
    const kerb = p.sec.kerb(p.s, t < 0 ? -1 : 1), r = kerb - Math.abs(t);
    if (r > room) { room = r; best = { w: p.w, s: p.s, t, kerb, tx: p.tx, tz: p.tz }; }
  }
  return best;
}

test('lines have the patterns seen on the streets, and nothing else', () => {
  const m = { cycle: 0, bus: 0, white: 0, solid: 0, other: 0 };
  // strokes measured one by one keep the rhythm they have (4 / 2 m before a solid line, 3 / 3 m on the Avenue de l'Avant-Poste …)
  const measured = new Set(survey.white.map(([way, width, dash, gap]) => [way, width, dash, gap].join()));
  for (const l of markings.lines) {
    if (l[1] > 0.25) continue;
    const L = length(l);
    if (isCycle(l)) m.cycle += L;
    else if (is(l, YELLOW, 0.2, 4, 2) || is(l, YELLOW, 0.2, 1, 1) || is(l, YELLOW, 0.2, 0, 0)) m.bus += L;
    else if (is(l, WHITE, 0.15, 2, 4) || is(l, WHITE, 0.15, 1, 1) || is(l, WHITE, 0.15, 2, 1)) m.white += L;     // (2 / 1 m: a solid line is about to begin)
    else if (is(l, WHITE, 0.15, 0, 0)) m.solid += L;
    else if (!l[2]) continue;
    else if (l[0] === WHITE && measured.has([l[4], l[1], l[2], l[3]].join())) m.white += L;
    else if (!(l[2] === l[3] && l[2] <= 1)) m.other += L;            // (0.5 / 0.5 and 1 / 1 m at crossings of cycle lanes and give-way lines)
  }
  assert.ok(m.cycle > 19_000 && m.cycle < 23_000, `cycle lanes ${m.cycle} m`);
  const lanes = survey.lines.filter((l) => l[0] === 'bus').reduce((q, l) => q + length([, , , , , ...l[5]]), 0);
  assert.ok(lanes > 4_000 && Math.abs(m.bus - lanes) < 0.05 * lanes, `bus lanes ${m.bus} m, seen on the photo ${lanes} m`);
  assert.ok(m.white > 19_000 && m.solid > 10_000, `lane lines ${m.white} m broken, ${m.solid} m solid`);
  assert.equal(m.other, 0, 'broken lines of another pattern');
});

// (the photo is of 2023, the laser that shows the paint as well of 2025, the map of 2026)
test('cycle lanes are where they are painted, not where the map has them', () => {
  const near = (x, z, r = 9) => markings.lines.some((l) => { if (!is(l, YELLOW, 0.15, 3, 3)) return false; for (const p of along(l, 2)) if (Math.hypot(p[0] - x, p[1] - z) < r) return true; return false; });
  for (const [name, x, z] of [["Avenue d'Ouchy", -254, 78], ['Chemin du Moléson', 1149, -874]]) assert.ok(!near(x, z), `${name}: mapped, not painted in 2025`);
  for (const [name, x, z] of [["Avenue de l'Élysée", -234, 336], ['Avenue de Tivoli', -1128, -762], ['Avenue de Montchoisi (2025)', -73, -66], ['Pont Chauderon', -763, -914], ['Chemin de Bonne-Espérance', 1200, -41]]) assert.ok(near(x, z), `${name}: painted`);
});

test('cycle lanes are 1.5 m wide, beside the kerb', () => {
  const d = [];
  for (const l of markings.lines) if (isCycle(l)) for (const [x, z] of along(l, 3)) { const p = place(x, z); if (p) d.push(p.kerb - Math.abs(p.t)); }
  d.sort((a, b) => a - b);
  const q = (f) => d[Math.floor(f * d.length)];
  assert.ok(d.length > 6500 && q(0.5) > 1.35 && q(0.5) < 1.85, `${d.length} places, median ${q(0.5).toFixed(2)} m`);
  assert.ok(q(0.03) > 0.7, `3 % closer than ${q(0.03).toFixed(2)} m`);
});

test('paint stays on the carriageway', () => {
  // (taxi ranks and bays, 0.13 m, lie on squares too; paths and car parks have lines of their own)
  const onStreet = (l) => { const k = byId.get(l[4])?.kind; return l[1] < 1.2 && l[1] !== 0.13 && (STREET.has(k) || k === 'service' || k === 'busway'); };
  let n = 0;
  const out = [];
  for (const l of markings.lines) if (onStreet(l)) for (const [x, z] of along(l, 2)) { n++; const p = place(x, z); if (!p || Math.abs(p.t) > p.kerb + 0.3) out.push([l[4], Math.round(x), Math.round(z)]); }
  assert.ok(n > 25_000 && out.length < 0.009 * n, `${out.length} of ${n}: ${JSON.stringify(out.slice(0, 12))}`);
});

test('bus stops: zigzags of 5 m, from the kerb 2.3 m into the lane', () => {
  assert.ok(survey.zigzags.length > 100);
  let period = 0, deep = 0, kerb = 0;
  for (const [id, ...q] of survey.zigzags) {
    const P = []; for (let i = 0; i < q.length; i += 2) P.push([q[i], q[i + 1]]);
    // bar to the kerb, corners, bar to the kerb: every other corner lies at the kerb
    const step = Math.hypot(P[3][0] - P[1][0], P[3][1] - P[1][1]), leg = Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
    if (Math.abs(step - 5) < 0.8) period++;
    if (Math.sqrt(Math.max(0, leg ** 2 - (step / 2) ** 2)) > 1.6) deep++;
    if ([P[1], P[2]].some((p) => { const e = place(...p); return e && Math.abs(e.kerb - Math.abs(e.t)) < 0.9; })) kerb++;
    assert.ok(byId.has(id), `way ${id}`);
  }
  const n = survey.zigzags.length;
  assert.ok(period > 0.9 * n && deep > 0.9 * n, `${period} with 5 m, ${deep} deep enough, of ${n}`);
  assert.ok(kerb > 0.85 * n, `${kerb} of ${n} reach the kerb`);
});

test('every lane has a stop bar of its own: white for cars, yellow for buses and cycles', () => {
  const bars = markings.lines.filter((l) => l[1] === 1 && !l[2]);
  const mid = (l) => [(l[5] + l.at(-2)) / 2, (l[6] + l.at(-1)) / 2];
  let n = 0;
  for (const [, kind, ax, az, bx, bz, box] of survey.bars) {
    const x = (ax + bx) / 2, z = (az + bz) / 2;
    const own = bars.find((l) => { const [u, v] = mid(l); return Math.hypot(u - x, v - z) < 1.2; });
    if (own && own[0] === (kind ? YELLOW : WHITE) && (!box || bars.some((l) => { const [u, v] = mid(l); return l[0] === YELLOW && Math.abs(Math.hypot(u - x, v - z) - box) < 2.6; }))) n++;
  }
  assert.ok(n > 0.95 * survey.bars.length, `${n} of ${survey.bars.length}`);
});

test('bicycles and BUS stand upright for who rides there', () => {
  let n = 0, right = 0;
  for (const [name, x, z, dx, dz, len, wid] of markings.glyphs) {
    if (name !== 'bike' && name !== 'BUS') continue;
    if (name === 'bike') assert.ok(len === 1 && wid === 1.05, 'a bicycle is as wide as long');
    const p = place(x + (dx * len) / 2, z + (dz * len) / 2, (q) => Math.abs(q.tx * dx + q.tz * dz) > 0.85);
    if (!p || p.w.oneway) continue;
    n++;
    if ((p.tx * dx + p.tz * dz) * p.t > 0 || Math.abs(p.t) < 0.5) right++;          // traffic keeps right
  }
  assert.ok(n > 300 && right > 0.95 * n, `${right} of ${n}`);
});

test('lane arrows, ZONE 30 and STOP: those of the streets, no others', () => {
  const white = (re) => markings.glyphs.filter((g) => g[7] === WHITE && re.test(g[0]));
  assert.equal(white(/^arrow/).length, survey.arrows.length);
  assert.equal(white(/^STOP$/).length, survey.stops.length);
  assert.ok(white(/^ZONE$/).length <= survey.zones.length && survey.zones.length < 40);
});

test('paint on bridges lies on the deck', () => {
  const { position: P } = built.geos.markings.arrays();
  // Pont Chauderon, Pont Bessières, Pont Marc-Dufour, Avenue Juste-Olivier over the railway
  for (const id of [23407531, 552145167, 1576963663, 10111876, 25748535]) {
    const w = byId.get(id), pl = polyline(w.pts), at = [0];
    for (let k = 2; k < w.pts.length; k += 2) at.push(at.at(-1) + Math.hypot(w.pts[k] - w.pts[k - 2], w.pts[k + 1] - w.pts[k - 1]));
    let on = 0, off = 0;
    for (let i = 0; i < P.length; i += 3) {
      let best = null;                                      // the deck under the point: m along the bridge, m beside its line
      for (let k = 1; k < at.length; k++) {
        const x = w.pts[2 * k - 2], z = w.pts[2 * k - 1], l = at[k] - at[k - 1], tx = (w.pts[2 * k] - x) / l, tz = (w.pts[2 * k + 1] - z) / l;
        const s = (P[i] - x) * tx + (P[i + 2] - z) * tz, t = Math.abs((P[i] - x) * tz - (P[i + 2] - z) * tx);
        if (s >= 0 && s <= l && t < 4 && (!best || t < best.t)) best = { t, s: at[k - 1] + s, y: w.ys[k - 1] + ((w.ys[k] - w.ys[k - 1]) * s) / l };
      }
      if (!best || best.s < 3 || best.s > pl.L - 3 || P[i + 1] < best.y - 4) continue;             // (further down: the street below)
      if (Math.abs(P[i + 1] - best.y) < 0.35) on++; else off++;
    }
    assert.ok(on > pl.L / 2 && off === 0, `${w.name}: ${on} points on the deck, ${off} beside it`);
  }
});

test('bicycles, BUS and TAXI are painted where the aerial photo shows them, each once', () => {
  const type = { bike: 'bike', bike0: 'bike', bus: 'BUS', taxi: 'TAXI' };
  const at = (t) => markings.glyphs.filter((g) => g[0] === t).map(([, x, z, dx, dz, L]) => [x + dx * L / 2, z + dz * L / 2, dx, dz]);
  const drawn = { bike: at('bike'), BUS: at('BUS'), TAXI: at('TAXI') };
  const signs = survey.signs.filter((g) => type[g[0]]);
  assert.ok(signs.filter((g) => g[0].startsWith('bike')).length > 480 && signs.filter((g) => g[0] === 'bus').length > 60);
  for (const [what, x, z, dx, dz] of signs) {
    const near = drawn[type[what]].filter((g) => Math.hypot(g[0] - x, g[1] - z) < 0.1 && g[2] * dx + g[3] * dz > 0.99);
    assert.equal(near.length, 1, `${what} at ${x}, ${z}: ${near.length}`);
  }
  for (const [t, list] of Object.entries(drawn)) list.forEach((a, i) => list.slice(0, i).forEach((b) => {
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 1 || a[2] * b[2] + a[3] * b[3] < 0.3, `${t} twice at ${a[0].toFixed(0)}, ${a[1].toFixed(0)}`);
  }));
});

/** Is (x, z) inside the band from a to b, `width` wide? */
const inBand = (x, z, [ax, az, bx, bz], width, grow = 0) => {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, u = (x - ax) * ux + (z - az) * uz;
  return u > -grow && u < L + grow && Math.abs((x - ax) * -uz + (z - az) * ux) < width / 2 + grow;
};

test('crossings are where they are painted, each once', () => {
  assert.ok(survey.zebras.length > 600, `${survey.zebras.length} parts`);
  const mid = survey.zebras.map((q) => [(q[2] + q[4]) / 2, (q[3] + q[5]) / 2]);
  survey.zebras.forEach((a, i) => mid.slice(0, i).forEach((m, k) => {
    if (Math.hypot(m[0] - mid[i][0], m[1] - mid[i][1]) < 20) assert.ok(!inBand(...m, a.slice(2, 6), a[6], -0.2) || !inBand(...mid[i], survey.zebras[k].slice(2, 6), survey.zebras[k][6], -0.2), `twice at ${m.map(Math.round)}`);
  }));
  let n = 0, on = 0;
  for (const [, , ax, az, bx, bz] of survey.zebras) for (const f of [0.15, 0.5, 0.85]) { n++; if (['asphalt', 'pavers', 'slabs'].includes(ground(ax + (bx - ax) * f, az + (bz - az) * f))) on++; }
  assert.ok(on / n > 0.97, `${on} of ${n} points on the road`);
});

test('crossings have the stripes they have on the street', () => {
  const gaps = [];
  const read = survey.zebras.filter((q) => q[8]);       // (the others lie under trees or on private ground: evenly spaced)
  assert.ok(read.length > 0.95 * survey.zebras.length);
  for (const [id, , ax, az, bx, bz, width, slant, bars] of read) {
    const L = Math.hypot(bx - ax, bz - az) * 100, at = `${id || 'crossing'} at ${Math.round(ax)}, ${Math.round(az)}`;
    assert.ok(width > 1.2 && width < 9.5 && Math.abs(slant) < 1.5, `${at}: ${width} m wide, slant ${slant}`);
    assert.ok(bars.length > 1 && bars[0] > 0 && bars[bars.length - 1] < L, `${at}: stripes at ${bars} of ${L.toFixed(0)} cm`);
    for (let i = 1; i < bars.length; i++) gaps.push(bars[i] - bars[i - 1]);
  }
  gaps.sort((a, b) => a - b);
  const q = (f) => gaps[Math.floor(f * gaps.length)];
  assert.ok(gaps.length > 3000 && q(0.01) > 80 && q(0.5) > 95 && q(0.5) < 105 && q(0.99) < 160, `every ${q(0.01)} … ${q(0.5)} … ${q(0.99)} cm`);
  assert.equal(markings.zebras.reduce((n, q) => n + (q[7]?.length || 0), 0), gaps.length + read.length);     // drawn one by one
});

test('parking bays along the streets are measured ones, clear of the driving lanes', () => {
  assert.ok(survey.bays.length > 250, `${survey.bays.length} strokes`);
  let n = 0;
  const inLane = [];
  for (const [way, colour, , ...p] of survey.bays) {
    assert.ok([WHITE, YELLOW, 2].includes(colour), `colour ${colour}`);
    const w = byId.get(way), lanes = (w?.lc || [[], []]).flat().map((v) => v / 100);
    for (let i = 0; i < p.length; i += 2) {
      const q = place(p[i], p[i + 1], (o) => o.w.id === way);
      if (!q) continue;
      n++;
      if (lanes.some((c) => Math.abs(q.t - c) < 0.7)) inLane.push(`${w.name} s ${q.s.toFixed(0)} t ${q.t.toFixed(1)}`);
    }
  }
  assert.ok(n > 300 && inLane.length <= 0.02 * n, `${inLane.length} of ${n} ends in the wheel tracks: ${inLane.slice(0, 10).join('; ')}`);
});

/** Do the segments ab and cd cross? */
const cut = ([ax, az], [bx, bz], [cx, cz], [dx, dz]) => {
  const o = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  return o(ax, az, bx, bz, cx, cz) * o(ax, az, bx, bz, dx, dz) < 0 && o(cx, cz, dx, dz, ax, az) * o(cx, cz, dx, dz, bx, bz) < 0;
};
/** Every measured bay: { way, colour, L, W, x, z, ux, uz (along the car) } */
const stalls = survey.stalls.flatMap(([way, colour, L, W, ...q]) => Array.from({ length: q.length / 3 }, (_, i) => {
  const h = (q[3 * i + 2] * Math.PI) / 180;
  return { way, colour, L, W, x: q[3 * i], z: q[3 * i + 1], ux: Math.sin(h), uz: -Math.cos(h) };
}));

test('parking bays have the size of a car and lie on no crossing, cycle lane, bus lane or lane of another street', () => {
  assert.ok(stalls.length > 1200, `${stalls.length} bays`);
  const at = (b) => `${byId.get(b.way)?.name} ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`;
  for (const b of stalls) {
    assert.ok(byId.has(b.way) && [WHITE, YELLOW, 2].includes(b.colour), at(b));
    if (b.W > 2.85 || b.W < 1.6 || b.L < 3.3 || b.L > 7.8) assert.fail(`${at(b)}: ${b.L} x ${b.W} m`);
  }
  const near = (b, x, z, r) => Math.abs(b.x - x) < r && Math.abs(b.z - z) < r;
  // centre and four points well inside the bay
  const inside = (b) => [[0, 0], [0.4, 0.3], [0.4, -0.3], [-0.4, 0.3], [-0.4, -0.3]].map(([u, v]) => [b.x + b.ux * u * b.L - b.uz * v * b.W, b.z + b.uz * u * b.L + b.ux * v * b.W]);
  const paint = survey.lines.filter((l) => /cycle|bus/.test(l[0]));
  const bad = [];
  for (const b of stalls) {
    const p = inside(b);
    for (const q of survey.zebras) if (near(b, (q[2] + q[4]) / 2, (q[3] + q[5]) / 2, 25) && p.some(([x, z]) => inBand(x, z, q.slice(2, 6), q[6]))) bad.push(`crossing: ${at(b)}`);
    for (const [, , , , , xz] of paint) for (let i = 2; i < xz.length; i += 2) {
      const c = [xz[i - 2], xz[i - 1]], d = [xz[i], xz[i + 1]];
      if (Math.min(c[0], d[0]) > b.x + 5 || Math.max(c[0], d[0]) < b.x - 5 || Math.min(c[1], d[1]) > b.z + 5 || Math.max(c[1], d[1]) < b.z - 5) continue;
      if (cut(p[1], p[4], c, d) || cut(p[2], p[3], c, d)) bad.push(`cycle or bus line: ${at(b)}`);
    }
  }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} bays`);
  // no lane runs through a bay: neither of its own street nor of another one
  let hit = 0;
  const where = [];
  for (const b of stalls) {
    const q = place(b.x, b.z, (o) => (o.w.lc || [[], []]).flat().some((v) => Math.abs(o.t - v / 100) < 0.9));
    if (q && q.s > 1 && (q.w.lc || [[], []]).flat().some((v) => Math.abs(q.t - v / 100) < 0.9)) { hit++; where.push(at(b)); }
  }
  assert.ok(hit <= 0.01 * stalls.length, `${hit} of ${stalls.length} bays in a lane: ${where.slice(0, 8).join('; ')}`);
});

test('bays painted across the kerb: cars stand there with two wheels on the pavement (w20, report 148: the Avenue du Tribunal-Fédéral was empty, no car may cross a kerb elsewhere)', () => {
  // (w20u: with all four where the parking places were seen wholly on the pavement: the test after this one)
  const at = baysAstride(survey, roads).filter(([, , behind, along]) => along && Math.abs(behind) < 0.85), cars = parseParked(parked).filter((c) => c.bay); assert.ok(at.length >= 100, `${at.length} such bays`);
  const taken = at.filter(([x, z]) => cars.some((c) => Math.hypot(c.x - x, c.z - z) < 1.2)); assert.ok(taken.length > 0.5 * at.length, `${taken.length} of ${at.length} taken`);
  // (at the car's sides: the kerb runs under it, at one end of the row 5 cm from its wheels. Two bays of 75 lie flat on the road, one of them where a drive crosses the pavement)
  const stands = taken.map(([x, z]) => { const c = cars.find((q) => Math.hypot(q.x - x, q.z - z) < 1.2), ax = Math.cos(c.heading), az = Math.sin(c.heading); return [`${[ground(c.x + ax, c.z + az), ground(c.x - ax, c.z - az)].sort()}`, c.x, c.z]; });
  const other = stands.filter(([g]) => g !== 'asphalt,sidewalk');
  assert.ok(other.length <= 3 && other.every(([g]) => g === 'asphalt,asphalt'), JSON.stringify(other));
});

test('bays behind the kerb: cars stand there with all four wheels on the pavement, not in the road (w20u: Avenue Pierre-Decker, Avenue Édouard-Dapples; an empty pavement before)', () => {
  const at = baysAstride(survey, roads).filter(([, , behind, along]) => along && behind > 1.05), cars = parseParked(parked).filter((c) => c.bay);
  const taken = at.flatMap(([x, z]) => cars.filter((c) => Math.hypot(c.x - x, c.z - z) < 0.9)); assert.ok(at.length >= 60 && taken.length > 0.4 * at.length, `${taken.length} of ${at.length} taken`);
  const off = taken.filter((c) => ground(c.x + Math.cos(c.heading), c.z + Math.sin(c.heading)) === 'asphalt' && ground(c.x - Math.cos(c.heading), c.z - Math.sin(c.heading)) === 'asphalt');
  assert.ok(off.length <= 0.05 * taken.length, `${off.length} in the road: ${JSON.stringify(off.slice(0, 5).map((c) => [c.x, c.z]))}`);
});

test('the kerb runs in front of the cars that stand on the pavement, not behind them (w20: the first survey took the hedge for it, up to 4 m too far out)', () => {
  for (const [name, road, walk] of [["Avenue de l'Élysée", [-67.1, 408.6], [-65.3, 405.9]],
    ["Avenue de l'Élysée", [-57.2, 415.5], [-55.3, 412.8]],
    ['Avenue des Alpes', [407.7, 5.9], [408.6, 3.9]],
    ['Avenue des Alpes', [415.0, 9.1], [415.9, 7.2]]]) {
    assert.equal(ground(...road), 'asphalt', `${name}: roadway at ${road}`);
    assert.equal(ground(...walk), 'sidewalk', `${name}: pavement at ${walk}`);
  }
});

test('the drive up to the Tribunal fédéral: setts between two pavements, and nothing drawn across its terrace, which is one surface (w20, report 148)', () => {
  for (const [x, z] of [[835, -520], [835.5, -526], [834.5, -532]]) assert.equal(ground(x, z), 'pavers', `setts at ${x}, ${z}`);
  for (const [x, z] of [[831.5, -526.5], [830.7, -531.5], [839.7, -526], [838.9, -533], [837.2, -517.2]]) assert.equal(ground(x, z), 'sidewalk', `pavement at ${x}, ${z}`);
  for (const [x, z] of [[815, -549], [800, -560], [775.6, -577.5], [752, -593.6], [738, -628.7]]) assert.equal(ground(x, z), null, `a strip over the terrace at ${x}, ${z}`);
});

test('parked cars stand straight and inside the lines of the measured bays, some bays are empty', () => {
  const cars = parked.cars.slice(0, 4 * parked.inBays), n = parked.inBays;
  // (most stay empty: beside narrow lanes, on slopes, at mapped footways and where the kerb line crosses the bay a car breaks another rule)
  assert.ok(n > 300 && n < 0.9 * stalls.length, `${n} cars in ${stalls.length} bays`);
  const out = [];
  for (let i = 0; i < cars.length; i += 4) {
    const x = cars[i] / 10, z = cars[i + 1] / 10, h = (cars[i + 2] * Math.PI) / 180, T = TYPES[cars[i + 3] >> 4];
    const ok = stalls.some((b) => {
      const dx = x - b.x, dz = z - b.z, u = Math.abs(dx * b.ux + dz * b.uz), v = Math.abs(dx * -b.uz + dz * b.ux), turn = Math.abs(Math.sin(h) * b.uz + Math.cos(h) * b.ux);
      return u < 2 && v < 1 && turn < 0.06 && v + T.W / 2 < b.W / 2 + 0.3 && u + T.L / 2 < b.L / 2 + 0.35;
    });
    if (!ok) out.push(`${x}, ${z}`);
  }
  assert.ok(out.length <= 0.01 * n, `${out.length} of ${n} outside: ${out.slice(0, 8).join('; ')}`);
});

test('islands: refuges beside their crossing, others in the road, none under the bars', () => {
  const noses = survey.islands.filter((q) => q.length === 7), free = survey.islands.filter((q) => q.length === 8);
  assert.ok(noses.length > 200 && free.length > 40, `${noses.length} noses, ${free.length} whole islands`);
  for (const [, x, z, ux, uz, , len, whole] of survey.islands) {
    const c = whole ? [x, z] : [x + ux * len / 2, z + uz * len / 2];
    for (const q of survey.zebras) assert.ok(!inBand(...c, q.slice(2, 6), q[6], -0.1), `bars of ${q[0]} run over the island at ${c.map(Math.round)}`);
    if (!whole) assert.ok(survey.zebras.some((q) => { const g = [[q[2], q[3]], [q[4], q[5]]]; return g.some(([a, b]) => Math.hypot(a - x, b - z) < 9); }), `no crossing beside the refuge at ${x}, ${z}`);
  }
  // kerbed and paved: one stands on the island, not on the asphalt
  let n = 0, up = 0;
  const bridged = new Set(roads.ways.filter((w) => w.bridge).map((w) => w.id));
  for (const [way, x, z, ux, uz, , len, whole] of survey.islands) if (!bridged.has(way) && Math.abs(x) < 1200 && Math.abs(z) < 1450) { n++; if (ground(x + (whole ? 0 : ux * len / 2), z + (whole ? 0 : uz * len / 2)) === 'pavers') up++; }
  assert.ok(up / n > 0.97, `${up} of ${n}`);
});

test('no-parking lines have their crosses where they are painted', () => {
  assert.ok(survey.noparking.length > 50);
  const strokes = markings.lines.filter((l) => l[1] === 0.12 && l.length === 9 && Math.abs(Math.hypot(l[7] - l[5], l[8] - l[6]) - 1) < 0.03).map((l) => [(l[5] + l[7]) / 2, (l[6] + l[8]) / 2]);
  for (const [, p] of survey.noparking) for (let i = 0; i < p.length; i += 2) assert.ok(strokes.filter((c) => Math.hypot(c[0] - p[i], c[1] - p[i + 1]) < 0.05).length >= 2, `cross at ${p[i]}, ${p[i + 1]}`);
});

test('yellow lines beside the lanes lie on the road, not on kerbs and pavements', () => {
  let n = 0, on = 0;
  const off = [];
  for (const [, , ...p] of survey.yellow) {
    const pl = polyline(p);
    for (let s = 0.3; s < pl.L; s += 1.5) { const q = pl.at(s, {}), g = ground(q.x, q.z); if (g === null || Math.abs(q.x) > 1200 || Math.abs(q.z) > 1450) continue; n++; if (g === 'asphalt' || g === 'pavers') on++; else if (off.length < 12) off.push(`${q.x.toFixed(0)},${q.z.toFixed(0)} ${g}`); }
  }
  assert.ok(n > 1000 && on / n > 0.93, `${on} of ${n}: ${off.join('; ')}`);
});

// ---------------------------------------------------------------------------------------------- small streets, paths, mouths (w19)
test('drives, paths and stairs are as wide as measured', () => {
  const share = (kinds, ok) => {
    let all = 0, sum = 0;
    for (const w of roads.ways) if (kinds.includes(w.kind) && !w.footway && !w.bridge && !w.tunnel && !w.area) { const L = polyline(w.pts).L; all += L; if (ok(w)) sum += L; }
    return sum / all;
  };
  const drives = share(['service'], (w) => !!w.e), paths = share(['footway', 'path', 'steps'], (w) => survey.paths[w.id] !== undefined);
  assert.ok(drives > 0.85, `${(100 * drives).toFixed(0)} % of the drives measured`);
  assert.ok(paths > 0.7, `${(100 * paths).toFixed(0)} % of the paths and stairs measured`);
  // stairs measured from edge to edge of the treads (the wall beside them counted as path before): as wide as those; no other path gets narrower
  const hand = stair('by_hand.json'), treads = new Set([...Object.keys(stair('widths.json')), ...Object.keys(hand.flights), ...Object.keys(hand.ends).filter((i) => hand.ends[i].edge)]);
  const flights = new Map(stairs.flights.map((f) => [f.id, f.w]));
  for (const [id, v] of Object.entries(survey.paths)) {
    const w = byId.get(+id), [seen, off] = Array.isArray(v) ? v : [v, 0], width = treads.has(id) ? Math.min(seen, flights.get(+id) ?? seen) : seen;
    assert.ok(seen >= 0.8 && seen <= 9 && Math.abs(off) <= 130, `path ${id}: ${v}`);
    if (w) assert.ok(Math.abs(w.width - width) < 0.06, `path ${id}: drawn ${w.width} m, measured ${width} m`);
  }
});

test('pavements run on across a side street where they do in reality, and the side street climbs over them', async () => {
  // surfaces that overlap are drawn in the order of their level, not of the millimetres between them: the same grid, with the level as its height
  const flat = Object.fromEntries(['asphalt', 'sidewalk', 'pavers', 'slabs'].map((g) => {
    const { ni, idx, pos, lvl } = built.geos[g];
    return [g, { ni, idx, pos: pos.map((v, i) => (i % 3 === 1 ? lvl[(i - 1) / 3] : v)) }];
  }));
  const drawn = new SurfaceGrid(flat, Object.keys(flat));
  await drawn.build();
  const seen = (x, z) => drawn.top(x, z, {}).group;
  assert.ok(survey.carried.length > 140, `${survey.carried.length} stretches`);
  let n = 0, paved = 0, behind = 0;
  for (const [id, side, from, to, street] of survey.carried) {
    const w = byId.get(id);
    assert.ok(w?.e && byId.has(street), `ways ${id} and ${street}`);
    const pl = polyline(w.pts), sec = sectionOf(w), p = {};
    assert.ok(from >= 0 && to <= pl.L * 10 + 1 && to > from, `way ${id}: ${from} to ${to} dm`);
    if (to - from < 20) continue;   // (the end of a mouth that lies on two ways)
    for (const f of [0.3, 0.5, 0.7]) {
      const s = (from + (to - from) * f) / 10, at = (t) => [p.x - p.tz * t * side, p.z + p.tx * t * side];
      pl.at(s, p);
      const k = sec.kerb(s, side), wide = sec.pavement(s, side);
      if (Math.abs(p.x) > 1200 || Math.abs(p.z) > 1450) continue;
      n++;
      if (wide > 0.5 && ['sidewalk', 'slabs', 'pavers'].includes(seen(...at(k + wide / 2))) && seen(...at(k - 0.4)) === 'asphalt') paved++;
      if (['asphalt', 'pavers', 'slabs'].includes(seen(...at(k + wide + 0.5)))) behind++;
    }
  }
  assert.ok(paved > 0.95 * n, `${paved} of ${n} places paved across the mouth`);
  assert.ok(behind > 0.8 * n, `${behind} of ${n}: the side street goes on behind it`);
});

test('kerbs are lowered at crossings and where a pavement runs on across a side street', () => {
  const { position: P } = built.geos.curb.arrays(), cell = new Map();
  for (let i = 0; i < P.length; i += 3) { const k = `${Math.floor(P[i])},${Math.floor(P[i + 2])}`; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(i); }
  /** The highest kerb stone within r m, m over the ground; null: none there. */
  const kerb = (x, z, r) => {
    let top = null;
    for (let a = Math.floor(x - r); a <= x + r; a++) for (let b = Math.floor(z - r); b <= z + r; b++) for (const i of cell.get(`${a},${b}`) || []) if (Math.hypot(P[i] - x, P[i + 2] - z) < r) top = Math.max(top ?? -1, P[i + 1] - hf.getHeight(P[i], P[i + 2]));
    return top;
  };
  let n = 0, low = 0, tall = 0, all = 0;
  for (const [id, side, from, to] of survey.carried) {
    const w = byId.get(id), pl = polyline(w.pts), sec = sectionOf(w), p = {};
    for (let s = from / 10; s <= to / 10; s += 0.5) { pl.at(s, p); const k = sec.kerb(s, side) * side, h = kerb(p.x - p.tz * k, p.z + p.tx * k, 0.4); if (h === null) continue; n++; if (h < 0.08) low++; }
  }
  assert.ok(n > 300 && low > 0.95 * n, `across side streets ${low} of ${n} low`);
  n = low = 0;
  for (const [, , ax, az, bx, bz] of survey.zebras) for (const [x, z] of [[ax, az], [bx, bz]]) { const h = kerb(x, z, 0.8); if (h === null || Math.abs(x) > 1200 || Math.abs(z) > 1450) continue; n++; if (h < 0.08) low++; }
  assert.ok(n > 150 && low > 0.95 * n, `at crossings ${low} of ${n} low`);
  for (const c of stations(12)) { if (c.pavement < 0.9) continue; const h = kerb(...c.at(c.kerb), 0.5); if (h === null) continue; all++; if (h > 0.11) tall++; }
  assert.ok(all > 300 && tall > 0.75 * all, `elsewhere ${tall} of ${all} as high as ever`);
});

/** Every ~0.25 m of the straight and rounded kerbs drawn on the ground: { x, z, way } */
function* kerbStones() {
  for (const { way, island, pts } of built.curbs) {
    if (island || byId.get(way)?.bridge) continue;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
      for (let k = 0; k < n; k++) yield { x: pts[i] + (dx * (k + 0.5)) / n, z: pts[i + 1] + (dz * (k + 0.5)) / n, way };
    }
  }
}

test('no kerb stands on a crossing or runs over an island (Place du Tunnel, Avenue Louis-Ruchonnet)', () => {
  const clear = clearOfKerbs(render, markings);
  let n = 0;
  const bad = [];
  for (const { x, z, way } of kerbStones()) { n++; if (!clear(x, z)) bad.push(`${way} (${x.toFixed(1)}, ${z.toFixed(1)})`); }
  assert.ok(n > 200_000 && bad.length <= 4, `${bad.length} of ${n}: ${bad.slice(0, 5)}`);
});

test('kerbs meet or end, they do not cross each other', () => {
  const grid = new Map(), bad = [];
  let nr = 0;
  for (const { way, island, pts } of built.curbs) {
    if (island || byId.get(way)?.bridge) continue;
    nr++;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      const s = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3], nr, i, byId.get(way)?.layer || 0], cells = new Set([0, 0.25, 0.5, 0.75, 1].map((f) => `${Math.floor((s[0] + (s[2] - s[0]) * f) / 8)},${Math.floor((s[1] + (s[3] - s[1]) * f) / 8)}`));
      for (const c of cells) {
        for (const q of grid.get(c) || []) {
          if (q[6] !== s[6] || (q[4] === nr && Math.abs(q[5] - i) < 4)) continue;
          const rx = s[2] - s[0], rz = s[3] - s[1], sx = q[2] - q[0], sz = q[3] - q[1], den = rx * sz - rz * sx, f = ((q[0] - s[0]) * sz - (q[1] - s[1]) * sx) / den, g = ((q[0] - s[0]) * rz - (q[1] - s[1]) * rx) / den;
          if (f > 0.02 && f < 0.98 && g > 0.02 && g < 0.98) bad.push(`(${(s[0] + rx * f).toFixed(0)}, ${(s[1] + rz * f).toFixed(0)})`);
        }
        if (!grid.has(c)) grid.set(c, []);
        grid.get(c).push(s);
      }
    }
  }
  assert.ok(new Set(bad).size <= 40, `${new Set(bad).size} crossings: ${[...new Set(bad)].slice(0, 6)}`);
});

test('no loose kerb where none stands in reality (w19: places found on a ride)', () => {
  const P = [...kerbStones()];
  for (const [what, x, z, r] of [
    ['Avenue Louis-Ruchonnet, over the crossing', -872.5, -731, 2], ['Place du Tunnel, over the island', 94, -1281, 2.5], ["Place de l'Ours, beside the island", 484.4, -813.5, 0.6],
    ['Chemin de Beau-Rivage, in the junction', -396.8, 662.5, 2.5], ['Avenue de Florimont, the spike', 279.6, -259.4, 1.5],   // (the forecourt of the station had one here: its road of 2020 has a pavement again, test/place-gare.test.js)
  ]) {
    const near = P.filter((p) => Math.hypot(p.x - x, p.z - z) < r);
    assert.equal(near.length, 0, `${what}: ${near.length} pieces, way ${near[0]?.way}`);
  }
});

test('a path of asphalt is asphalt, and none is a strip of its own across a square', () => {
  let n = 0, same = 0;
  for (const w of roads.ways) {
    if (w.kind !== 'footway' || w.surface !== 'asphalt' || w.footway || w.bridge || w.tunnel || w.area) continue;
    const pl = polyline(w.pts), p = {};
    for (let s = 2; s < pl.L - 2; s += 4) { pl.at(s, p); const g = ground(p.x, p.z); if (g === null || Math.abs(p.x) > 1240 || Math.abs(p.z) > 1490) continue; n++; if (g !== 'sidewalk') same++; }
  }
  assert.ok(n > 2500 && same > 0.85 * n, `${same} of ${n}`);
  // the forecourt of the Portes Saint-Francois: one surface, the setts stay above the wall
  for (const [x, z] of [[-141, -706], [-139.5, -703], [-136, -702], [-146, -700], [-140, -697]]) assert.equal(ground(x, z), 'asphalt', `(${x}, ${z})`);
});

// ---------------------------------------------------------------------------------------- w19
const midGlyph = ([type, x, z, dx, dz, len, wid]) => ({ type, x: x + (dx * len) / 2, z: z + (dz * len) / 2, dx, dz, len, wid });
const glyphMids = markings.glyphs.map(midGlyph);
const strokesOf = (r) => { const out = []; for (let i = 3; i + 3 < r.length; i += 4) out.push(r.slice(i, i + 4)); return out; };

test('raised crossings: chequered bands and triangles where they are painted', () => {
  assert.ok(survey.chequers.length > 45 && survey.triangles.length > 45, `${survey.chequers.length} bands, ${survey.triangles.length} rows`);
  for (const [way, x, z, ux, uz, n, a, first] of survey.chequers) {
    assert.ok(byId.has(way) && n >= 4 && n <= 30 && a >= 0.3 && a <= 0.6, `band at ${x}, ${z}: ${n} columns of ${a} m`);
    const g = glyphMids.filter((q) => q.type === `cheq${n}${first ? 'b' : 'a'}` && Math.hypot(q.x - x, q.z - z) < 0.05);
    assert.equal(g.length, 1, `band at ${x}, ${z}`);
    assert.ok(Math.abs(g[0].dx * ux + g[0].dz * uz) < 0.01 && Math.abs(g[0].wid - n * a) < 0.02 && Math.abs(g[0].len - 2 * a) < 0.02, 'two rows, along the edge');
  }
  const teeth = new Map();
  for (const q of glyphMids) if (q.type === 'tooth') { const k = `${Math.round(q.x)},${Math.round(q.z)}`; if (!teeth.has(k)) teeth.set(k, []); teeth.get(k).push(q); }
  for (const [, len, wid, ...p] of survey.triangles) for (let i = 0; i < p.length; i += 4) {
    const near = [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => teeth.get(`${Math.round(p[i]) + a},${Math.round(p[i + 1]) + b}`) || []));
    assert.equal(near.filter((q) => Math.hypot(q.x - p[i], q.z - p[i + 1]) < 0.05 && q.len === len && q.wid === wid && q.dx * p[i + 2] + q.dz * p[i + 3] > 0.99).length, 1, `triangle at ${p[i]}, ${p[i + 1]}`);
  }
});

test('a chequered band has every other square white, in both rows', () => {
  for (const first of [0, 1]) {
    const at = (u, v) => chequers(6, first).filter((p) => u > p[0][0] && u < p[1][0] && v > p[0][1] && v < p[2][1]).length;
    for (let k = 0; k < 6; k++) assert.deepEqual([at((k + 0.5) / 6 - 0.5, 0.75), at((k + 0.5) / 6 - 0.5, 0.25)], (k + first) % 2 ? [0, 1] : [1, 0]);
  }
});

test('words on the road: 30, OUCHY, GARE and CENTRE as large as they are', () => {
  assert.ok(survey.words.length > 25);
  for (const [text, x, z, dx, dz, high, wide, colour] of survey.words) {
    const g = markings.glyphs.filter((q) => q[0] === text && q[7] === colour).map(midGlyph).filter((q) => Math.hypot(q.x - x, q.z - z) < 0.05);
    assert.ok(g.length === 1 && g[0].dx * dx + g[0].dz * dz > 0.99 && g[0].len === high && g[0].wid === wide, `${text} at ${x}, ${z}`);
    assert.ok(place(x, z), `${text} at ${x}, ${z} lies on a street`);
  }
  for (const word of ['OUCHY', 'GARE', 'CENTRE', 'PARKING', 'VEVEY']) assert.ok(survey.words.some((q) => q[0] === word), word);
});

test('cycle tracks on pavements and the dashes through junctions are drawn stroke by stroke', () => {
  const single = markings.lines.filter((l) => !l[2] && l.length === 9), ends = new Set(single.map((l) => l.slice(5).map((v) => v.toFixed(2)).join()));
  // (w20) a dash through a junction that ran up onto a pavement ends at the kerb: one end as measured, the other on the stroke (pipeline/roads/paint_ends.mjs)
  const atEnd = new Map(); for (const l of single) for (const [a, b] of [[5, 7], [7, 5]]) atEnd.set(`${l[a].toFixed(2)},${l[a + 1].toFixed(2)}`, [l[b], l[b + 1]]);
  const cut = (ax, az, bx, bz) => { const e = atEnd.get(`${ax.toFixed(2)},${az.toFixed(2)}`), L = Math.hypot(bx - ax, bz - az); return e && Math.hypot(e[0] - ax, e[1] - az) < L && Math.abs((e[0] - ax) * (bz - az) - (e[1] - az) * (bx - ax)) / L < 0.03; };
  let onWalk = 0, tracks = 0, onRoad = 0, guides = 0, short = 0;
  for (const key of ['tracks', 'guides']) for (const r of survey[key]) for (const [ax, az, bx, bz] of strokesOf(r)) {
    if (!ends.has([ax, az, bx, bz].map((v) => v.toFixed(2)).join())) { assert.ok(key === 'guides' && (cut(ax, az, bx, bz) || cut(bx, bz, ax, az) || ++short <= 3), `${key}: stroke at ${ax}, ${az}`); }
    const L = Math.hypot(bx - ax, bz - az), g = ground((ax + bx) / 2, (az + bz) / 2);
    assert.ok(L > 0.3 && L < 6.6, `${L.toFixed(1)} m at ${ax}, ${az}`);
    if (key === 'tracks') { tracks++; if (g !== 'asphalt') onWalk++; } else { guides++; if (g === 'asphalt') onRoad++; }
  }
  assert.ok(tracks > 140 && onWalk > 0.9 * tracks, `${onWalk} of ${tracks} strokes on pavements`);
  assert.ok(guides > 250 && onRoad > 0.85 * guides, `${onRoad} of ${guides} strokes on the road`);
  // Quai de Belgique, the pavement by the lake
  for (const [x, z] of [[-344, 812], [-424, 803]]) assert.ok(survey.tracks.some((r) => strokesOf(r).some(([ax, az]) => Math.hypot(ax - x, az - z) < 8)), `cycle track at ${x}, ${z}`);
});

test('no symbol twice, none traced by a line, bicycles upright for who rides there', () => {
  const arrows = survey.arrows;
  arrows.forEach((a, i) => arrows.slice(0, i).forEach((b) => assert.ok(Math.hypot(a[1] - b[1], a[2] - b[2]) > 1 || a[3] * b[3] + a[4] * b[4] < 0.5, `arrow twice at ${a[1]}, ${a[2]}`)));
  // yellow arrows are 2.7 m long: no stroke of a line lies along their shaft
  for (const g of glyphMids) if (g.type.startsWith('arrow') && g.len === 2.7) for (const [, w, ...p] of survey.yellow) {
    if (w > 0.3 || p.length !== 4 || Math.hypot((p[0] + p[2]) / 2 - g.x, (p[1] + p[3]) / 2 - g.z) > 0.8) continue;
    const L = Math.hypot(p[2] - p[0], p[3] - p[1]), side = Math.abs(((p[0] + p[2]) / 2 - g.x) * -g.dz + ((p[1] + p[3]) / 2 - g.z) * g.dx);
    assert.ok(side > 0.35 || Math.abs((p[2] - p[0]) * g.dx + (p[3] - p[1]) * g.dz) / L < 0.9, `a stroke along the arrow at ${g.x.toFixed(0)}, ${g.z.toFixed(0)}`);
  }
  // Chemin des Trois-Rois and Avenue d'Ouchy: up the photo
  for (const [x, z] of [[384.85, -371.85], [-504.5, 779.15]]) assert.ok(glyphMids.some((g) => g.type === 'bike' && Math.hypot(g.x - x, g.z - z) < 0.3 && g.dz < -0.9), `bicycle at ${x}, ${z}`);
});

test('a mapped pavement on a bridge reaches to the kerb: cut back from the lane, widened over a strip of bare deck', () => {
  // a street 8 m wide along x, and a pavement 2 m wide beside it whose middle lies t m from the street's
  const street = { x0: 0, z0: 0, x1: 40, z1: 0, tx: 1, tz: 0, y0: 10, y1: 10, hw: 4 };
  const span = (t) => deckWalkSpan({ pts: [0, t, 40, t], ys: [10, 10], width: 2 }, (x, z, r) => (Math.abs(z) - 4 < r ? street : null));
  for (const t of [4.6, 5.4, 5.8, 6.1, -4.6, -5.8]) {
    const q = span(t); q.at(20);
    const edges = [t - q.u0, t + q.u0, t - q.u1, t + q.u1].map(Math.abs);
    assert.ok(edges.some((e) => Math.abs(e - 4) < 0.01) && q.u0 - q.u1 > 1.5 && q.widest >= q.u0 - q.u1 - 0.01, `${t}: ${q.u0} to ${q.u1}`);
  }
  assert.equal(span(5), null);
  assert.equal(span(6.5), null);      // 1.5 m between them: something else lies there
});

test('a pavement on a bridge begins at the kerb, not on the cycle lane (Pont Marc-Dufour)', () => {
  const { position: P, index: I } = built.geos.sidewalk.arrays(), w = byId.get(10111876), pl = polyline(w.pts), sec = sectionOf(w);
  const covered = (x, z, y) => {
    for (let i = 0; i < I.length; i += 3) {
      const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3];
      if (Math.abs(P[a] - x) > 40 || Math.abs(P[a + 2] - z) > 40 || Math.abs(P[a + 1] - y) > 3) continue;
      const D = (P[b + 2] - P[c + 2]) * (P[a] - P[c]) + (P[c] - P[b]) * (P[a + 2] - P[c + 2]);
      const u = ((P[b + 2] - P[c + 2]) * (x - P[c]) + (P[c] - P[b]) * (z - P[c + 2])) / D, v = ((P[c + 2] - P[a + 2]) * (x - P[c]) + (P[a] - P[c]) * (z - P[c + 2])) / D;
      if (u >= 0 && v >= 0 && u + v <= 1) return true;
    }
    return false;
  };
  for (let s = 4; s < pl.L - 4; s += 4) {
    const p = pl.at(s, {}), y = w.ys[0] + ((w.ys.at(-1) - w.ys[0]) * s) / pl.L, at = (t) => [p.x - p.tz * t, p.z + p.tx * t, y];
    assert.ok(!covered(...at(sec.kerb(s, 1) - 0.25)), `${s} m along: the pavement lies on the lane`);
    assert.ok(covered(...at(sec.kerb(s, 1) + 0.4)), `${s} m along: no pavement behind the kerb`);
  }
});

test('concrete slabs at bus stops lie at the kerb, under the zigzag', () => {
  assert.ok(survey.slabs.length >= 10);
  const drawn = markings.strips.filter((q) => q[1] === markings.colours.indexOf('concrete'));
  assert.equal(drawn.length, survey.slabs.length);
  for (const [way, ...p] of survey.slabs) {
    const at = [0, 1].map((k) => (p.reduce((n, v, i) => (i % 2 === k ? n + v : n), 0) / p.length) * 2);
    // (the stop in the north-east of the Place de la Gare had two crossed boxes in 2020, no zigzag: the photo of 2020)
    const marks = way === 28358589 ? survey.yellow.map((y) => [y[0], ...y.slice(2)]) : survey.zigzags;
    assert.ok(marks.some((z) => z[0] === way && Math.hypot((z[1] + z.at(-2)) / 2 - at[0], (z[2] + z.at(-1)) / 2 - at[1]) < 14), `no stop at ${at.map(Math.round)}`);
    for (let i = 0; i < p.length; i += 4) {
      const wide = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), g = ground((p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
      assert.ok(wide > 2 && wide < 3.6 && g === 'asphalt', `${wide.toFixed(1)} m wide on ${g} at ${p[i]}, ${p[i + 1]}`);
    }
  }
});

test('every painted word can be written, the names over the lanes too', () => {
  for (const [word] of survey.words) assert.ok(canPaint(word), word);
  for (const word of ['CENTRE', 'PARKING', 'VEVEY', 'GENEVE', 'NEUCHATE', 'VALLORB', 'ECOLE']) assert.ok(markings.glyphs.some((g) => g[0] === word), word);
});

test('STOP stands where the word is painted, not at a fixed distance from its line', () => {
  const words = markings.glyphs.filter((g) => g[0] === 'STOP').map(([, x, z, dx, dz, long]) => [x + (dx * long) / 2, z + (dz * long) / 2]);
  assert.equal(words.length, survey.stops.length);
  for (const [, , , , , x, z] of survey.stops) assert.ok(words.some((w) => Math.hypot(w[0] - x, w[1] - z) < 0.1), `no STOP at ${x}, ${z}`);
});

test('bus lanes say BUS and TAXI where both are painted', () => {
  const at = (kind, x, z) => markings.glyphs.some((g) => g[0] === kind && Math.hypot(g[1] + (g[3] * g[5]) / 2 - x, g[2] + (g[4] * g[5]) / 2 - z) < 0.6);
  for (const [kind, x, z] of [['TAXI', -672.1, 750.9], ['TAXI', -802, 661.3], ['TAXI', -923.3, -1152.8], ['BUS', 721.6, -756.7], ['BUS', 667.9, -762], ['BUS', 189.2, -478.7], ['BUS', -343.3, -890.4], ['arrowS', 88.6, -567.7]]) assert.ok(at(kind, x, z), `no ${kind} at ${x}, ${z}`);
});

test('no sign is guessed where laser or street photo show bare asphalt', () => {
  const measured = survey.signs.map((s) => [s[1], s[2]]);
  for (const g of markings.glyphs) {
    if (!['bike', 'BUS', 'TAXI'].includes(g[0])) continue;
    const x = g[1] + (g[3] * g[5]) / 2, z = g[2] + (g[4] * g[5]) / 2;
    if (measured.some((m) => Math.hypot(m[0] - x, m[1] - z) < 0.3)) continue;
    assert.ok(!survey.unsigned.some((u) => Math.hypot(u[0] - x, u[1] - z) < 1.1), `${g[0]} guessed at ${x.toFixed(1)}, ${z.toFixed(1)}`);
  }
});

test('crossings and arrows that were ground off after the photo of 2023 are not drawn', () => {
  const arrows = markings.glyphs.filter((g) => g[0].startsWith('arrow')).map((g) => [g[0], g[1] + (g[3] * g[5]) / 2, g[2] + (g[4] * g[5]) / 2]);
  for (const [x, z] of [[669.8, -353.1], [1083.8, -724.3], [1122.2, 864], [-309.8, -220.9], [-28.4, 172.5], [-26.1, 184.5], [-241.9, 43], [781.3, -276.2], [740, -743.3], [-720.7, -846.1], [243.2, 332.2], [789.2, -1155.2], [1099, -955]])
    assert.ok(!markings.zebras.some(([ax, az, bx, bz]) => Math.hypot((ax + bx) / 2 - x, (az + bz) / 2 - z) < 2), `crossing at ${x}, ${z}`);
  for (const [x, z] of [[550.3, -223.3], [576.5, -246.1], [402, -347.4], [-763.8, -788.9], [-737.8, -789.5], [13.3, -1303.8], [5.9, -1332.9], [1040.1, -878.5], [1038.1, -880.6], [554.6, -236], [556.8, -234.8], [79.6, -1266.6]])
    assert.ok(!arrows.some((a) => Math.hypot(a[1] - x, a[2] - z) < 1.5), `arrow at ${x}, ${z}`);
  // URGENCES at the hospital, STOP on Chemin de Tourronde and BUS where motorbikes are parked now
  for (const [kind, x, z] of [['URGENCES', 622.4, -1094.6], ['STOP', 1121.2, 861.5], ['BUS', 8.2, -1365.4]])
    assert.ok(!markings.glyphs.some((g) => g[0] === kind && Math.hypot(g[1] + (g[3] * g[5]) / 2 - x, g[2] + (g[4] * g[5]) / 2 - z) < 2), `${kind} at ${x}, ${z}`);
  for (const [kind, x, z] of [['arrowSR', 22.6, -1277.4], ['arrowSR', 15.8, -1304.8], ['arrowSR', 8.7, -1333], ['arrowSR', 0.9, -1233], ['arrowL', -751.1, -789.5], ['arrowSR', -750.4, -792]])
    assert.ok(arrows.some((a) => a[0] === kind && Math.hypot(a[1] - x, a[2] - z) < 0.6), `no ${kind} at ${x}, ${z}`);
});

test('rows of give-way teeth stand where they are painted, one tooth every 0.75 m', () => {
  const teeth = markings.glyphs.filter((g) => g[0] === 'tooth').map(([, x, z, dx, dz, long]) => [x + (dx * long) / 2, z + (dz * long) / 2, dx, dz]);
  for (const [x, z, least] of [[634.9, 873.2, 14], [-632.5, -551.4, 14], [487.2, -828, 14], [-1161.6, -297.4, 13], [790.1, -278, 11], [-835.9, -781.9, 8], [-801.2, -1071.4, 7], [18.3, -1313.1, 7]]) {
    const row = teeth.filter((q) => Math.hypot(q[0] - x, q[1] - z) < 6.5);
    let next = 0;
    for (const a of row) if (row.some((b) => a !== b && Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - 0.75) < 0.16 && a[2] * b[2] + a[3] * b[3] > 0.8)) next++;
    assert.ok(next >= least, `${next} teeth at ${x}, ${z}`);
  }
});

test('pavements: no scrap of one lies alone in the asphalt (w19: a metre of slabs in the junction of the Chemin de Beau-Rivage)', async () => {
  const hints = { trim: render.trim, inSquare: new Set(render.inSquare), inSlabs: new Set(render.inSlabs), inArea: new Set(render.inArea), lift: new Set(render.lift), carried: render.carried };
  const corners = render.corners.map((c) => new Corner(c)).filter((c) => c.open);
  const plan = await planCurbs(roads, hints, decodeAreas(area), null, { corners, joins: joints(roads.ways) }), ends = [], short = [];
  for (const { way: w, strips } of plan.values()) if (strips) {
    const pl = polyline(w.pts), sec = sectionOf(w), q = {};
    for (const side of [1, -1]) for (const iv of strips[side]) {
      const at = iv.map((t) => { pl.at(t, q); const d = sec.kerb(t, side) + sec.pavement(t, side) / 2; return [q.x - q.tz * side * d, q.z + q.tx * side * d]; });
      ends.push(...at.map((p) => ({ p, iv })));
      if (iv[1] - iv[0] < 3) short.push({ w, iv, at });
    }
  }
  for (const c of corners) if (!c.bare) for (const k of [0, 1]) ends.push({ p: c.tangent(k), r: 5 });
  for (const w of roads.ways) if (['footway', 'path', 'cycleway', 'bridleway'].includes(w.kind)) { const pl = polyline(w.pts), q = {}; for (let t = 0; t < pl.L + 0.5; t += 0.5) { pl.at(Math.min(t, pl.L), q); ends.push({ p: [q.x, q.z], r: 2.8 + w.width / 2 }); } }
  const alone = short.filter(({ iv, at }) => !at.some(([x, z]) => ends.some((e) => e.iv !== iv && Math.hypot(e.p[0] - x, e.p[1] - z) < (e.r ?? 2.5))));
  assert.ok(ends.length > 3000 && short.length > 50, `${ends.length} ends, ${short.length} short pieces`);
  assert.equal(alone.length, 0, alone.slice(0, 5).map(({ w, at }) => `${w.name || w.id} at ${at[0].map(Math.round)}`).join('; '));
});

test('gaps between two carriageways that meet are asphalt, not bare ground (w19, Chemin de Beau-Rivage and 60 more)', () => {
  const places = [[-397.8, 663.8], [-395.3, 662.6], [-952.6, -1099.8], [864.9, -1132.6], [180, -261.2]];
  assert.deepEqual(places.filter(([x, z]) => ground(x, z) !== 'asphalt'), []);
});

test("the corner of the Avenue de la Dent-d'Oche at the roundabout is paved from kerb to hedge (w19, grass grew in it)", () => {
  for (const [x, z] of [[-1115.2, -277.5], [-1113.6, -276.2]]) assert.equal(ground(x, z), 'sidewalk', `(${x}, ${z})`);
});

test('a pavement ends at the foot of the wall that stands up from it (w19, Avenue de Cour at the Vallée de la Jeunesse: spikes up the wall)', async () => {
  const lines = (await assets.loadJSON('walls/walls.json.gz')).walls.filter((w) => w.k !== 'portal' && w.k !== 'barrel' && !w.nt);
  const cell = new Map(), key = (x, z) => `${Math.floor(x / 8)},${Math.floor(z / 8)}`;
  for (const w of lines) for (let k = 0; k + 7 < w.p.length; k += 4) {
    const [ax, az, , , bx, bz] = w.p.slice(k, k + 6), L = Math.hypot(bx - ax, bz - az), on = new Set();
    for (let s = 0; s <= L; s += 1) for (const i of [-5, 0, 5]) for (const j of [-5, 0, 5]) on.add(key(ax + ((bx - ax) * s) / (L || 1) + i, az + ((bz - az) * s) / (L || 1) + j));
    for (const c of on) cell.get(c)?.push([ax, az, bx, bz, w.s]) ?? cell.set(c, [[ax, az, bx, bz, w.s]]);
  }
  let all = 0;
  const bad = [];
  for (const w of roads.ways) {
    if (!w.e || w.bridge || w.tunnel) continue;
    const pl = polyline(w.pts), sec = sectionOf(w), p = {};
    for (let s = 0.5; s < pl.L; s += 1) for (const side of [1, -1]) {
      const wide = sec.pavement(s, side), kerb = sec.kerb(s, side);
      if (wide < 0.5) continue;
      all++;
      pl.at(s, p);
      const nx = -p.tz * side, nz = p.tx * side, x = p.x + nx * (kerb + 0.1), z = p.z + nz * (kerb + 0.1);
      for (const [ax, az, bx, bz, sg] of cell.get(key(x, z)) ?? []) {
        const ex = bx - ax, ez = bz - az, det = nx * ez - nz * ex;
        if (Math.abs(det) < 1e-9 || ((z - az) * ex - (x - ax) * ez) * sg <= 0) continue;                  // (on top of the wall: its edge)
        const t = ((ax - x) * ez - (az - z) * ex) / det, u = ((ax - x) * nz - (az - z) * nx) / det;
        if (t > 0 && u >= 0 && u <= 1 && wide - 0.1 - t > 0.3) { bad.push(`${w.id} at ${s} m, ${(wide - 0.1 - t).toFixed(1)} m past the wall`); break; }
      }
    }
  }
  assert.ok(all > 80_000, `${all} m of pavement`);
  assert.ok(bad.length < 15, `${bad.length} m: ${bad.slice(0, 6).join('; ')}`);      // (159 before)
});

test('no asphalt area lies under the pavement of a street (w19: dark shards came through it at the Rue des Côtes-de-Montbenon and 150 more places)', async () => {
  const { asphalt } = decodeAreas(await assets.loadBinary('roads/areas.bin.gz')), cells = new Map(), v = asphalt.xz, { inArea } = await assets.loadJSON('roads/render.json');
  for (let t = 0; t < asphalt.idx.length; t += 3) {
    const q = [0, 1, 2].flatMap((k) => { const i = asphalt.idx[t + k]; return [v[2 * i] / 20, v[2 * i + 1] / 20]; });
    for (let i = Math.floor(Math.min(q[0], q[2], q[4]) / 4); i <= Math.max(q[0], q[2], q[4]) / 4; i++) for (let j = Math.floor(Math.min(q[1], q[3], q[5]) / 4); j <= Math.max(q[1], q[3], q[5]) / 4; j++) {
      const c = `${i},${j}`;
      cells.get(c)?.push(q) ?? cells.set(c, [q]);
    }
  }
  const inside = (x, z) => (cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []).some(([ax, az, bx, bz, cx, cz]) => {
    const s = [(bx - ax) * (z - az) - (bz - az) * (x - ax), (cx - bx) * (z - bz) - (cz - bz) * (x - bx), (ax - cx) * (z - cz) - (az - cz) * (x - cx)];
    return s.every((d) => d > 0) || s.every((d) => d < 0);
  });
  let all = 0;
  const under = [];
  for (const w of roads.ways) {
    if (!w.e || w.bridge || w.tunnel || inArea.includes(w.id)) continue;
    const pl = polyline(w.pts), sec = sectionOf(w), p = {};
    for (let s = 2; s < pl.L - 2; s += 1) for (const side of [1, -1]) {
      const wide = sec.pavement(s, side), d = sec.kerb(s, side) + wide / 2;
      if (wide < 0.6) continue;
      all++;
      pl.at(s, p);
      if (inside(p.x - p.tz * side * d, p.z + p.tx * side * d)) under.push(`${w.name || w.id} at ${s.toFixed()} m`);
    }
  }
  assert.ok(all > 80_000 && under.length < 0.001 * all, `${under.length} of ${all} m: ${under.slice(0, 5).join('; ')}`);
});

test('no kerb stone lies about alone: a short one has a pavement behind it or another kerb near its ends', () => {   // (w19: 37 pieces of 2.5 to 7 m in yards and on the asphalt)
  const run = (z, x0, x1, side = 1) => ({ side, samples: Array.from({ length: Math.round(x1 - x0) + 1 }, (_, i) => ({ x: x0 + i, z, tx: 1, tz: 0, ox: 0, oz: side, y: 0, t: x0 + i })) });
  const plan = new Map([[1, { way: { id: 1, layer: 0 }, runs: [run(5, 0, 6), run(5, 40, 60), run(5, 62, 68), run(-5, 0, 6, -1)], strips: { 1: [], '-1': [[0, 6]] } }]]);
  tidyKerbs(plan, [], () => true);
  assert.deepEqual(plan.get(1).runs.map((r) => [r.side, r.samples[0].x]), [[1, 40], [1, 62], [-1, 0]], 'only the lone piece without a pavement goes');
});

test('a kerb that runs into a wall ends at its foot, it does not climb it (w19: a stone lay up the garden wall at 800, 14)', () => {
  const S = Array.from({ length: 21 }, (_, i) => ({ x: i, z: 5, tx: 1, tz: 0, ox: 0, oz: 1, y: 0, t: i })), end = (R) => R[R.length - 1].x;
  assert.equal(end(offWall(S, (x) => 0.12 * x)), 20, 'a steep street');
  const a = end(offWall(S, (x) => 0.12 * x + Math.max(0, x - 19) * 0.8)), b = offWall(S, (x) => Math.max(0, 1 - x) * 0.8)[0].x;
  assert.ok(a > 18.4 && a < 19.3 && b > 0.7 && b < 1.6, `${a} ${b}`);
});

test('a kerb that runs through a wall stops at its foot and goes on behind it (w19: the plank up the wall at 800, 14 came out again on the other side)', () => {
  const S = Array.from({ length: 21 }, (_, i) => ({ x: i, z: 0, tx: 1, tz: 0, ox: 0, oz: 1, y: 0, t: i }));
  const ends = (h) => betweenWalls(S, h).map((R) => [R[0].x, R[R.length - 1].x]);
  assert.deepEqual(ends((x) => 0.12 * x), [[0, 20]], 'a steep street');
  assert.deepEqual(ends((x) => (x > 10 && x < 14 ? 1 : 0)), [[0, 10], [14, 20]], 'a wall across it');
  assert.deepEqual(ends((x) => (x > 10 ? 3 : 0)).map(([a, b]) => b - a > 9), [true, true], 'a step up for good: only the step goes');
});

// ---- the islands of the roundabouts (w20: their kerb was put together from the stations of the street, with gaps and up to a metre off; asphalt lay in the lawn, lawn on the asphalt)
const { islands: ISLES, isles: PLANTED } = JSON.parse(await readFile(new URL('../pipeline/roads/roundabouts.json', import.meta.url), 'utf8'));      // (isles: planted ones in a square, no roundabouts)

test('the island of a roundabout: one whole kerb round it, asphalt up to it and none in it (w20)', () => {
  const rings = render.rings || [], own = ISLES.filter((q) => q.ways && !('paint' in q) && !q.paved && !q.model);
  assert.equal(rings.length, own.reduce((n, q) => n + (q.outlines?.length ?? 1), 0) + PLANTED.length, 'every island has its ring');
  const isles = built.curbs.filter((c) => c.island).map((c) => c.pts), others = [...kerbStones()];
  const off = (pts, x, z) => { let d = Infinity; for (let i = 0; i + 3 < pts.length; i += 2) { const dx = pts[i + 2] - pts[i], dz = pts[i + 3] - pts[i + 1], f = Math.max(0, Math.min(1, ((x - pts[i]) * dx + (z - pts[i + 1]) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, Math.hypot(pts[i] + dx * f - x, pts[i + 1] + dz * f - z)); } return d; };
  for (const [k, ring] of rings.entries()) {
    const n = ring.length / 2, at = `(${ring[0]}, ${ring[1]})`, planted = k >= rings.length - PLANTED.length;      // (round those in a square: test/squares-planted.test.js)
    let bare = 0, lawnOut = 0, streetIn = 0, all = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, x = (ring[2 * i] + ring[2 * j]) / 2, z = (ring[2 * i + 1] + ring[2 * j + 1]) / 2, dx = ring[2 * j] - ring[2 * i], dz = ring[2 * j + 1] - ring[2 * i + 1], l = Math.hypot(dx, dz) || 1;
      all++;
      if (Math.min(...isles.map((p) => off(p, x, z))) > 0.08) bare++;
      if (!planted && ground(x + (dz / l) * 0.2, z - (dx / l) * 0.2) === null) lawnOut++;
      if (ground(x - (dz / l) * 0.35, z + (dx / l) * 0.35) !== null) streetIn++;
    }
    assert.deepEqual([bare, lawnOut, streetIn], [0, 0, 0], `${at}: of ${all} points ${bare} without a kerb, ${lawnOut} without asphalt outside, ${streetIn} with a street inside`);
    assert.equal(others.filter((p) => nearRing(ring, p.x, p.z, 0.4)).length, 0, `${at}: no other kerb in it`);
  }
  for (const q of ISLES.filter((v) => 'paint' in v)) assert.equal(ground(...q.at), 'asphalt', `${q.name}: only painted`);
});

test('the kerb of a roundabout runs level: no lump of the ground lifts it (w20: flowers and a stone ring were taken for ground, 23 cm)', () => {
  for (const q of ISLES) for (const o of !q.ways || 'paint' in q ? [] : q.outlines || [null]) {
    const P = [];
    if (o) o.forEach((a, i) => { const b = o[(i + 1) % o.length], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]))); for (let k = 0; k < n; k++) P.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); });
    else for (let n = Math.round(2 * Math.PI * q.r), k = 0; k < n; k++) P.push([q.at[0] + q.r * Math.cos((k / n) * 2 * Math.PI), q.at[1] + q.r * Math.sin((k / n) * 2 * Math.PI)]);
    const h = P.map(([x, z]) => hf.getHeight(x, z)), n = h.length, kink = Math.max(...h.map((v, i) => Math.abs(h[(i + n - 1) % n] - 2 * v + h[(i + 1) % n])));
    assert.ok(kink < 0.085, `${q.name}: a kink of ${(100 * kink).toFixed(0)} cm in the kerb within 2 m`);
  }
});

test('in the middle of a roundabout stands its own mast or lamp and no other (w20: up to nine of them, for the wires)', async () => {
  const props = parseProps(await assets.loadJSON('props/props.json')), { poles } = await assets.loadJSON('traffic/wires.json');
  for (const q of ISLES) {
    const near = (x, z) => Math.hypot(x - q.at[0], z - q.at[1]) < q.ring;
    let n = 0;
    for (let i = 0; i < poles.length; i += 4) if (near(poles[i], poles[i + 1])) n++;
    assert.equal(n, 0, `${q.name}: ${n} masts of the wires`);
    assert.deepEqual(props.lamps.map((l, i) => [l, props.lampStyle[i]]).filter(([l]) => near(l.x, l.z)).map(([, s]) => s), 'lamp' in q ? [q.lamp] : [], `${q.name}: its lamps`);
  }
  assert.deepEqual(props.park.filter((p) => p.kind.startsWith('starMast') && ISLES.some((q) => Math.hypot(p.x - q.at[0], p.z - q.at[1]) < 1)).map((p) => p.kind), ['starMast6', 'starMast4'], 'the two masts with a star of lamps');
});

test('islands with an outline of their own are drawn in it: the ones at Montchoisi and Jurigoz (w19: a kite and an hourglass were drawn as round stubs)', () => {
  const own = survey.islands.filter((q) => q.length === 9);
  assert.ok(own.length >= 6);
  for (const [, x, z, ux, uz, width, len, whole, ring] of own) {
    const P = []; for (let k = 0; k < ring.length; k += 2) P.push([ring[k], ring[k + 1]]);
    const m = [0, 1].map((o) => P.reduce((t, p) => t + p[o], 0) / P.length);
    assert.equal(whole, 1);
    assert.ok(P.reduce((t, p, k) => { const q = P[(k + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0) > 0, 'its kerb faces outwards');
    for (const [k, [px, pz]] of P.entries()) {
      assert.ok(Math.abs((px - x) * ux + (pz - z) * uz) < len / 2 + 0.03 && Math.abs((pz - z) * ux - (px - x) * uz) < width / 2 + 0.03, 'length and width hold all of it');
      const [qx, qz] = P[(k + 1) % P.length], l = Math.hypot(qx - px, qz - pz), at = (d) => ground((px + qx) / 2 - ((qz - pz) / l) * d, (pz + qz) / 2 + ((qx - px) / l) * d);
      if (l < 0.5) continue;       // (from the middle of each side: at a sharp corner the other side is as near)
      assert.equal(at(0.35), 'pavers', `${px}, ${pz}: paved inside`);
      assert.notEqual(at(-0.35), 'pavers', `${px}, ${pz}: street outside`);
    }
  }
});
