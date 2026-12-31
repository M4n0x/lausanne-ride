// Surveyed bridges (pipeline/roads/deck_survey.json, laser survey of 2025): a deck stays on its surveyed line, its ends are
// where people get on or off, and no route leads from a deck to the ground far below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import assets from '../src/core/assets.js';
import { Heightfield } from '../src/core/heightfield.js';
import { CollisionWorld } from '../src/physics/collision.js';
import { registerColliders } from '../src/world/roads/colliders.js';

const survey = JSON.parse(readFileSync(new URL('../pipeline/roads/deck_survey.json', import.meta.url)));
const excluded = new Set(JSON.parse(readFileSync(new URL('../reports/buildings-fix/exclude-ways.json', import.meta.url))).ways.map((w) => w.id));
const roads = await assets.loadJSON('roads/roads.json');
const bridges = await assets.loadJSON('roads/bridges.json');
const hf = await Heightfield.load();
const byId = new Map(roads.ways.map((w) => [w.id, w]));
const world = new CollisionWorld(hf);
await registerColliders(world, { assets, heightfield: hf });

const TOL = 0.25;       // m between the deck in the game and the surveyed line
const TOL_DRAWN = 0.4;  // m, the same for the slab: its straight pieces overlap at the corners of a stair
const TOL_ASBUILT = 0.7; // m, for the bridges the survey only confirmed

/** How far y is from the polyline [[x, z, y], …] where that passes within r of (x, z) (a stair may pass there twice). */
function off(P, x, z, y, r) {
  let best = Infinity;
  for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az, ay] = P[i], [bx, bz, by] = P[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < r) best = Math.min(best, Math.abs(ay + (by - ay) * t - y));
  }
  return best;
}
const structuresOf = (id) => bridges.structures.filter((s) => s.ways?.includes(+id));
/** How far y is from the deck of any bridge that reaches over (x, z), edge to edge: a mapped pavement beside the street lies on the street's own deck (w20) */
function carried(x, z, y) {
  let best = Infinity;
  for (const s of bridges.structures) for (let i = 0, S = s.stations; i + 9 < S.length; i += 5) {
    const [ax, az, ay, al, ar, bx, bz, by, bl, br] = S.slice(i, i + 10), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1e-9, t = ((x - ax) * dx + (z - az) * dz) / L / L, u = ((z - az) * dx - (x - ax) * dz) / L;
    if (t > -0.02 && t < 1.02 && u > al + (bl - al) * t && u < ar + (br - ar) * t) best = Math.min(best, Math.abs(ay + (by - ay) * t - y));
  }
  return best;
}
const stations = (s) => Array.from({ length: s.stations.length / 5 }, (_, i) => s.stations.slice(5 * i, 5 * i + 5));

test('surveyed bridges: the way, the drawn deck and the riding surface follow the surveyed line', () => {
  const ids = Object.keys(survey.decks);
  assert.ok(ids.length >= 40, `${ids.length} surveyed decks`);
  for (const id of ids) {
    const P = survey.decks[id].pts, w = byId.get(+id);
    assert.ok(w || excluded.has(+id), `way ${id} is gone`);
    if (w) {
      assert.ok(w.bridge && w.ys, `way ${id} is no deck any more`);
      w.ys.forEach((y, i) => {
        const d = off(P, w.pts[2 * i], w.pts[2 * i + 1], y, 0.6);
        assert.ok(d < TOL, `way ${id} node ${i} at ${y} m: ${d.toFixed(2)} m off the surveyed line`);
      });
    }
    const S = structuresOf(id);
    assert.ok(S.length || (w && w.kind === 'footway'), `no structure for way ${id}`);
    // every surveyed point has a deck at its height: both the drawn one and the one the bike rides on
    for (let i = 0; i + 1 < P.length; i++) {
      const [ax, az, ay] = P[i], [bx, bz, by] = P[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 3));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = ay + (by - ay) * t;
        const drawn = S.length ? Math.min(...S.map((s) => off(stations(s), x, z, y, 1))) : carried(x, z, y);
        assert.ok(drawn < TOL_DRAWN, `way ${id} at (${x.toFixed(1)}, ${z.toFixed(1)}): drawn ${drawn.toFixed(2)} m off the surveyed ${y.toFixed(2)} m`);
        const g = world.groundAt(x, z, y + 0.3);
        assert.ok(Math.abs(g.y - y) < 0.45, `way ${id} at (${x.toFixed(1)}, ${z.toFixed(1)}): rides at ${g.y.toFixed(2)} m (${g.kind}), surveyed ${y.toFixed(2)} m`);
      }
    }
  }
});

test('surveyed bridges: what the survey found right stays as it is', () => {
  assert.ok(Object.keys(survey.confirmed).length + Object.keys(survey.decks).length >= 76);     // (a line measured anew moves from one list to the other)
  for (const [id, P] of Object.entries(survey.confirmed)) {
    const w = byId.get(+id);
    assert.ok(w || excluded.has(+id), `way ${id} is gone`);
    w?.ys?.forEach((y, i) => {
      const d = off(P, w.pts[2 * i], w.pts[2 * i + 1], y, 1);
      if (d < Infinity) assert.ok(d < TOL_ASBUILT, `way ${id} node ${i} at ${y} m: ${d.toFixed(2)} m off the survey`);
    });
  }
});

test('surveyed bridges: nobody is routed from a deck to the ground far below', () => {
  const deckY = new Map();
  for (const w of roads.ways) if (w.bridge && survey.decks[w.id]) w.nodes.forEach((n, i) => deckY.set(n, w.ys[i]));
  let joined = 0;
  for (const w of roads.ways) {
    if (survey.decks[w.id]) continue;
    w.nodes.forEach((n, i) => {
      if (!deckY.has(n)) return;
      const x = w.pts[2 * i], z = w.pts[2 * i + 1], dy = deckY.get(n) - (w.ys ? w.ys[i] : world.groundAt(x, z, deckY.get(n) + 0.6).y);
      assert.ok(Math.abs(dy) < 0.7, `way ${w.id} meets a deck at (${x}, ${z}) that is ${dy.toFixed(2)} m above it`);
      joined++;
    });
  }
  assert.ok(joined > 25, `${joined} ways join a surveyed deck`);
});

test('surveyed bridges: closed ends and lift towers are solid', () => {
  const wallAcross = (a, b) => world.walls.some((w) => segmentsCross(a, b, [w.x0, w.z0], [w.x1, w.z1]) && w.yMax > a[2] + 0.8 && w.yMin < a[2] + 0.5);
  let closed = 0;
  for (const s of bridges.structures) {
    if (!s.exact || !s.ends) continue;
    const S = stations(s);
    for (const [k, e, n] of [[0, S[0], S[1]], [1, S.at(-1), S.at(-2)]]) {
      if (!s.ends[k]) continue;
      const L = Math.hypot(e[0] - n[0], e[1] - n[1]), ux = (e[0] - n[0]) / L, uz = (e[1] - n[1]) / L;
      assert.ok(wallAcross([e[0] - ux, e[1] - uz, e[2]], [e[0] + ux, e[1] + uz, e[2]]), `${s.id}: the ${s.ends[k]} at (${e[0]}, ${e[1]}) is open`);
      closed++;
    }
  }
  assert.ok(closed >= 15, `${closed} closed ends`);
  for (const id of [33819042, 44385864]) {
    const t = bridges.solids.find((s) => String(s.id).includes(String(id)));
    assert.ok(t && t.y1 - t.y0 > 4, `lift tower of ${id}`);
  }
});

test('footbridges over the long basin of the Place de la Navigation: all arched, three narrow ones of galvanised steel, a wide one between pale walls (w19)', () => {
  for (const [id, wide, rise, finish] of [[24717830, 7.2, 0.2, 'pale'], [24717832, 2.2, 0.3, 'galv'], [24717834, 2.8, 0.3, 'galv'], [24717836, 2.2, 0.4, 'galv']]) {
    const s = structuresOf(id)[0], S = stations(s), [a, z] = [S[0], S.at(-1)], L = Math.hypot(z[0] - a[0], z[1] - a[1]);
    assert.equal(s.finish, finish, `${id}: ${s.finish}`);
    assert.ok(Math.abs(S[1][4] - S[1][3] - wide) < 0.7, `${id}: ${(S[1][4] - S[1][3]).toFixed(1)} m wide`);
    const over = Math.max(...S.map((p) => p[2] - (a[2] + (z[2] - a[2]) * Math.hypot(p[0] - a[0], p[1] - a[1]) / L)));
    assert.ok(over > rise, `${id}: ${over.toFixed(2)} m over the straight line between its ends`);
  }
});

function segmentsCross([ax, az], [bx, bz], [cx, cz], [dx, dz]) {
  const o = (px, pz, qx, qz, rx, rz) => Math.sign((qx - px) * (rz - pz) - (qz - pz) * (rx - px));
  return o(ax, az, bx, bz, cx, cz) !== o(ax, az, bx, bz, dx, dz) && o(cx, cz, dx, dz, ax, az) !== o(cx, cz, dx, dz, bx, bz);
}

test('a railing stands beside a drop: no path that lies on the ground has one for being called a bridge on the map (w20)', () => {
  // small bridges over a brook that the ground does not know, and the ring of planks on the lawn of Montbenon
  const MEANT = new Set(['chain/46895387', 'chain/46507429', 'chain/933372280']), found = [];
  for (const s of bridges.structures) {
    if (s.parapet !== 'rail' || MEANT.has(s.id)) continue;
    const S = s.stations, at = [0]; let level = 0, all = 0;
    for (let i = 5; i < S.length; i += 5) at.push(at.at(-1) + Math.hypot(S[i] - S[i - 5], S[i + 1] - S[i - 4]));
    for (const side of [-1, 1]) for (let i = 0; i + 1 < at.length; i++) {
      const L = at[i + 1] - at[i], n = Math.max(1, Math.ceil(L)), tx = (S[i * 5 + 5] - S[i * 5]) / L, tz = (S[i * 5 + 6] - S[i * 5 + 1]) / L;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, a = at[i] + L * f, v = (j) => S[i * 5 + j] + (S[i * 5 + 5 + j] - S[i * 5 + j]) * f;
        if ((s.gaps ?? []).some(([g, p, q]) => g === side && a > p && a < q)) continue;
        const e = v(side < 0 ? 3 : 4), beside = (o) => Math.abs(hf.getHeight(v(0) - tz * (e + side * o), v(1) + tx * (e + side * o)) - v(2)) < 0.3;
        all += L / n; if (beside(0.6) && beside(1.3)) level += L / n;
      }
    }
    if (level > 12 || (level > 8 && level > 0.6 * all)) found.push(`${s.id} ${s.name ?? ''} ${level.toFixed(0)} of ${all.toFixed(0)} m, ${S[0]}, ${S[1]}`);
  }
  assert.deepEqual(found, []);
});

test('a deck that rises or falls has no steps at its bends: the pieces that close them slope with it (w20: level discs stood up to 0.2 m out of it)', () => {
  const bad = [];
  for (const d of bridges.decks) {
    if (!(d.pts?.[0]?.length >= 4)) continue;
    const P = d.pts;
    for (let i = 1; i + 1 < P.length; i++) for (const side of [-0.6, 0, 0.6]) {
      const [a, b, c] = [P[i - 1], P[i], P[i + 1]], lu = Math.hypot(b[0] - a[0], b[1] - a[1]), lv = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (lu < 0.5 || lv < 0.5) continue;
      const slope = Math.max(Math.abs(b[2] - a[2]) / lu, Math.abs(c[2] - b[2]) / lv); let last = null;
      for (let s = -Math.min(lu, 2.5); s <= Math.min(lv, 2.5); s += 0.05) {
        const [p, q, l, t] = s < 0 ? [a, b, lu, (lu + s) / lu] : [b, c, lv, s / lv], o = side * b[3] / 2, x = p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) / l * o, z = p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) / l * o, y = p[2] + (q[2] - p[2]) * t;
        const g = world.groundAt(x, z, y + 0.2); if (g.id !== d.id) { last = null; continue; }
        if (last !== null && Math.abs(g.y - last) > 0.05 * slope * 1.5 + 0.035) { bad.push(`${d.id} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${Math.abs(g.y - last).toFixed(2)} m`); break; }
        last = g.y;
      }
    }
  }
  assert.deepEqual(bad, []);
});
