// Streets as surveyed (w18): kerb to kerb, pavements, corners and paint against pipeline/roads/street_survey.json
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { buildRoads, decodeAreas, polyline } from '../src/world/roads/build.js';
import { SurfaceGrid } from '../src/world/roads/surface.js';
import { sectionOf } from '../src/world/roads/edges.js';

const [roads, render, bridges, packed, hf, area] = await Promise.all([
  assets.loadJSON('roads/roads.json'), assets.loadJSON('roads/render.json'), assets.loadJSON('roads/bridges.json'),
  assets.loadBinary('roads/markings.json.gz'), Heightfield.load(), assets.loadBinary('roads/areas.bin.gz')]);
const markings = JSON.parse(new TextDecoder().decode(packed));
const survey = JSON.parse(await readFile(new URL('../pipeline/roads/street_survey.json', import.meta.url), 'utf8'));
const built = await buildRoads({ roads, render, bridges, areaData: decodeAreas(area), hf, markings });
const grid = new SurfaceGrid(built.geos, ['asphalt', 'sidewalk', 'pavers', 'slabs', 'gravel', 'wood']);
await grid.build(async () => {});
const q = { y: -Infinity, group: null };
/** What one stands on at (x, z): the group of the drawn surface, or null. */
const ground = (x, z) => { q.group = null; grid.top(x, z, q, hf.getHeight(x, z) + 0.5); return q.y > -Infinity ? q.group : null; };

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
