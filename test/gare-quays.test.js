// Platforms 3 to 8 of the station (w30): the signs, clocks and departure boards that hang over them, and what stands on them. Places measured in photos of 2011 to 2022 whose cameras are solved
// (pipeline/hero-gare/README.md); the letters of the sectors are those since the end of 2019.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Builder } from '../src/world/hero-gare/geom.js';
import { buildQuays } from '../src/world/hero-gare/quays.js';
import { makeFrame, platformAt, canopyColumns } from '../src/world/hero-gare/layout.js';
import { SIGN_REGIONS, SIGN_SIZE } from '../src/world/hero-gare/facade.js';
import { pictures } from './pictures.js';
import { LIT, LIT_SIZE } from '../src/world/hero-gare/hall-pictures.js';
import * as plan from '../src/world/hero-gare/quay-plan.js';
import { loadWorld } from '../src/robot/load-world.js';
import { parseProps } from '../src/world/props/format.js';
import { gunzipSync } from 'node:zlib';
import { decodeRail } from '../src/world/rail/format.js';

const D = JSON.parse(fs.readFileSync(new URL('../public/data/hero-gare/gare.json', import.meta.url)));
const build = (lod) => { const B = new Builder(); buildQuays(B, D, lod); return B; };
const near = (list, want, tol = 0.35) => list.find((s) => Object.entries(want).every(([k, x]) => (typeof x === 'number' ? Math.abs(s[k] - x) <= tol : s[k] === x)));

test('signs hang where the photos have them', () => {
  const L = plan.signs(D).map((s) => ({ ...s, y: (s.y0 + s.y1) / 2 })), miss = [];
  for (const w of [
    // the group at the west end of every island: four squares under a bar, a clock and the name of the town over it
    { kind: 'square', row: '5-6', u: 0.1, v: 55.66, y: 450.41, west: 'n5' }, { kind: 'square', row: '5-6', u: 0.1, v: 56.15, y: 450.41, west: 'lG' }, { kind: 'square', row: '5-6', u: 0.1, v: 56.85, y: 450.41, west: 'lG' }, { kind: 'square', row: '5-6', u: 0.1, v: 57.34, y: 450.41, west: 'n6' },
    { kind: 'clock', row: '5-6', u: 0.1, v: 55.89, y: 451.44 }, { kind: 'board', row: '5-6', u: 0.1, v: 56.5, y: 452.24, west: 'name', east: 'name' }, { kind: 'danger', row: '5-6', u: 0.1, v: 56.5, y: 450.05 },
    { kind: 'clock', row: '3-4', u: 0.1, y: 451.44 }, { kind: 'clock', row: '7-8', u: 0.1, y: 451.44 }, { kind: 'board', row: '3-4', u: 0.1, y: 452.24 }, { kind: 'board', row: '7-8', u: 0.1, y: 452.24 },
    // departure boards, two on every island at two places
    { kind: 'display', row: '5-6', u: 164.1, v: 58.95, y: 451.44, track: 5 }, { kind: 'display', row: '5-6', u: 164.1, v: 61.45, y: 451.44, track: 6 }, { kind: 'display', row: '3-4', u: 164.1, v: 43.4, y: 451.44, track: 3 }, { kind: 'display', row: '3-4', u: 164.1, v: 46.15, y: 451.44, track: 4 },
    { kind: 'display', row: '7-8', u: 164.1, v: 73.5, y: 451.44, track: 7 }, { kind: 'display', row: '7-8', u: 164.1, v: 76.3, y: 451.44, track: 8 }, ...[3, 4, 5, 6, 7, 8].map((track) => ({ kind: 'display', u: 87, track, y: 451.44 })),
    // squares and arrows farther along
    { kind: 'square', row: '5-6', u: 102.4, y: 450.73, west: 'n6' }, { kind: 'square', row: '5-6', u: 133.3, y: 450.5, east: 'n5' }, { kind: 'square', row: '3-4', u: 117.85, west: 'n3' }, { kind: 'square', row: '7-8', u: 179.5, west: 'n8' }, { kind: 'square', row: '3-4', u: 71.6, y: 450.03, west: 'n4' },
    { kind: 'square', row: '3-4', u: 207.5, v: 42.6, y: 450.35, west: 'n3' }, { kind: 'square', row: '3-4', u: 207.5, v: 43.1, y: 450.35, west: 'lE' }, { kind: 'square', row: '3-4', u: 207.5, v: 46.7, y: 450.35, east: 'n4' }, { kind: 'square', row: '7-8', u: 207.5, y: 450.35, west: 'n8' }, { kind: 'way', row: '3-4', u: 195, v: 44.9, y: 450.32, east: 'up9' }, { kind: 'way', row: '5-6', u: 193.5, v: 59.65, y: 450.57, east: 'up9' }, { kind: 'way', row: '5-6', u: 164.1, y: 450.24, east: 'up9' }, { kind: 'way', row: '5-6', u: 117.85, y: 450.2, east: 'down9' },
    // the clocks under the roofs
    { kind: 'clock', row: '5-6', u: 102.4 }, { kind: 'clock', row: '3-4', u: 117.85 }, { kind: 'clock', row: '7-8', u: 117.85 }, { kind: 'clock', row: '3-4', u: 193, v: 43, y: 451.2 }, { kind: 'clock', row: '5-6', u: 190.8, v: 60, y: 451.2 }, { kind: 'clock', row: '7-8', u: 191, y: 451.2 },
  ]) if (!near(L, w)) miss.push(JSON.stringify(w));
  assert.deepEqual(miss, []);
  assert.deepEqual(L.filter((s) => s.kind === 'clock' && s.u > 200), [], 'the clocks that hung at u 209 to 218 until 2015 are gone in the photo of November 2019');
});

test('signs: every track has its number on its own side, every letter is that of its sector, nothing hangs in the way', () => {
  const L = plan.signs(D), S = L.filter((s) => s.kind === 'square'), bad = [];
  assert.ok(S.length >= 48, `${S.length} squares`);
  for (const s of L) {
    const [mid, w, top] = platformAt(D, s.row)(s.u), at = `${s.kind} ${s.west ?? ''} on ${s.row} at u ${s.u}`, [n, m] = s.row.split('-');
    if (s.y0 < top + 2 && !s.low) bad.push(`${at}: ${(s.y0 - top).toFixed(2)} m over the platform`);
    if (Math.abs(s.v - mid) + s.w / 2 > w / 2 - 0.2) bad.push(`${at}: over the edge of the platform, where the trains are`);
    if (s.kind === 'display' && s.track !== +(s.v < mid ? n : m)) bad.push(`${at}: track ${s.track}`);
    if (s.kind !== 'square') continue;
    assert.ok(s.west && s.west === s.east, at);
    if (s.west[0] === 'n' && s.west !== `n${s.v < mid ? n : m}`) bad.push(`${at}: number`);
    if (s.west[0] === 'l' && s.west[1] !== plan.sectorAt(s.u)) bad.push(`${at}: sector ${plan.sectorAt(s.u)}`);
  }
  assert.deepEqual(bad, []);
  assert.deepEqual([10, 80, 118, 150, 200, 230].map(plan.sectorAt), ['G', 'F', 'F', 'E', 'E', 'D']);
});

test('signs read from left to right from both ends of the platform; the departure boards are lit on both sides', () => {
  const L = pictures(build('near')), wrong = L.filter((e) => !e.ok && !['white'].includes(e.key));
  assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} pictures`); assert.deepEqual(L.filter((e) => !e.key).slice(0, 5), []);
  for (const track of [3, 4, 5, 6, 7, 8]) for (const side of [-1, 1]) {
    assert.equal(L.filter((e) => e.part === 'lit' && e.key === `track${track}` && e.n[0] === side).length, 4, `board of track ${track}: two places, two triangles each, seen from the ${side < 0 ? 'west' : 'east'}`);
    assert.ok(L.filter((e) => e.key === `n${track}` && e.n[0] === side).length >= 10, `number ${track}: at five places at least`);
  }
});

test('the canvases of the signs and of the lit pictures: every region lies inside, none over another', () => {
  for (const [name, R, [W, H]] of [['signs', SIGN_REGIONS, SIGN_SIZE], ['lit', LIT, LIT_SIZE]]) {
    const E = Object.entries(R), bad = [];
    for (const [k, [a, b, c, d]] of E) { if (!(a >= 0 && b >= 0 && c <= W && d <= H && c > a && d > b)) bad.push(`${k} leaves the canvas`); for (const [q, [e, f, g, h]] of E) if (q > k && Math.min(c, g) - Math.max(a, e) > 0 && Math.min(d, h) - Math.max(b, f) > 0) bad.push(`${k} and ${q}`); }
    assert.deepEqual(bad, [], name);
  }
});

test('platform 5-6: its own thin posts stand under the open hall, two lamps hang on every post and column', () => {
  const P = plan.freePosts(D), C = canopyColumns(D), S = plan.quaySolids(D), [mid] = [platformAt(D, '5-6')];
  assert.deepEqual(P.map((p) => p.u), [0.1, 15.5, 31, 87, 102.4, 117.85, 133.3, 148.6, 164.1]);
  for (const [u, v] of [[0.1, 56.5], [148.6, 60.3], [164.1, 60.2]]) assert.ok(P.some((p) => p.u === u && Math.abs(p.v - v) < 0.2), `post at ${u}`);
  for (const p of P) { assert.ok(Math.abs(p.v - mid(p.u)[0]) < 0.6 && Math.abs(p.y1 - 453.4) < 0.1 && Math.abs(p.y0 - mid(p.u)[2]) < 1e-6); assert.ok(S.some((s) => s.id === 'post' && Math.min(...s.ring.map((q) => q[0])) < p.u && Math.max(...s.ring.map((q) => q[0])) > p.u), `solid at ${p.u}`); }
  for (const p of [...P, ...C.filter((c) => c.kind === 'hall')]) for (const k of [-1, 1]) assert.ok(plan.lamps(D).some((l) => l.u === p.u && Math.sign(l.v - p.v) === k && Math.abs(l.v - p.v) < 0.7 && l.y > 452.5 && l.y < 453.3), `lamp at ${p.u}, ${p.v}`);
});

// ---- what stands on the platforms ---------------------------------------------------------------------------------------
const WAYS = Object.fromEntries(D.platforms.map((p) => [p.name, p.open.map(([a, v, b, w1, w]) => [Math.min(a, a > b ? b - 0.3 : a), Math.max(a, a > b ? a : b + 0.3), (v + w1) / 2, 2 * w + 0.3])]));   // (from the head to the wall at the closed end, with the parapets)
const box = (s) => { const u = s.ring.map((p) => p[0]), v = s.ring.map((p) => p[1]); return [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)]; };

test('furniture stands where the photos have it: glass rooms, benches, frames, bins', () => {
  const L = plan.things(D), miss = [];
  for (const w of [
    // the glass waiting rooms: two on every island (outlines on the map; roofs, plinths and doors in photos of 2015)
    { kind: 'room', row: '3-4', u: 153.9, v: 44.9 }, { kind: 'room', row: '5-6', u: 153.55, v: 60.25 }, { kind: 'room', row: '7-8', u: 154, v: 74.75 }, { kind: 'room', row: '3-4', u: 100.65, v: 45 }, { kind: 'room', row: '5-6', u: 100.15, v: 60.85 }, { kind: 'room', row: '7-8', u: 100.85, v: 75.05 },
    { kind: 'bench', row: '3-4', u: 19.8 }, { kind: 'bench', row: '5-6', u: 226.5, v: 59.5 }, { kind: 'frame', row: '3-4', u: 12.6, v: 43.8 }, { kind: 'frame', row: '5-6', u: 206.5, v: 59.3 }, { kind: 'bin', row: '3-4', u: 160.1, v: 45.2 }, { kind: 'bin', row: '5-6', u: 160.1, v: 60.5 }, { kind: 'bin', row: '3-4', u: 21.9, v: 44 },
    { kind: 'sorting', row: '3-4', u: 209.2, v: 45.3 }, { kind: 'sorting', row: '7-8', u: 146.7, v: 74.6 }, { kind: 'sorting', row: '3-4', u: 166.2, v: 45 }, { kind: 'validator', row: '5-6', u: 164.4, v: 59.4 }, { kind: 'smoking', row: '5-6', u: 109.3 }, { kind: 'smoking', row: '7-8', u: 115.3 },
  ]) if (!near(L, w, 0.45)) miss.push(JSON.stringify(w));
  assert.deepEqual(miss, []);
});

test('furniture stands on its platform, clear of the edges, the ways down and of one another; one cannot ride through it', () => {
  const S = plan.quaySolids(D).filter((s) => plan.ISLANDS.includes(s.row)), bad = [];      // (platform 1: gare-platform1.test.js)
  assert.ok(S.length >= 45, `${S.length} solids`);
  for (const s of S) {
    const [a, b, c, d] = box(s), at = `${s.id} on ${s.row} at ${((a + b) / 2).toFixed(1)}, ${((c + d) / 2).toFixed(1)}`;
    for (const u of [a, b]) { const p = platformAt(D, s.row)(u); if (!p) { bad.push(`${at}: no platform`); continue; } if (s.id !== 'cabin' && (c < p[0] - p[1] / 2 + 1.35 || d > p[0] + p[1] / 2 - 1.35)) bad.push(`${at}: ${Math.min(c - p[0] + p[1] / 2, p[0] + p[1] / 2 - d).toFixed(2)} m from the edge`); }
    for (const [u0, u1, v, w] of WAYS[s.row]) if (b > u0 && a < u1 && d > v - w / 2 && c < v + w / 2) bad.push(`${at}: in the way down at ${u0}`);
    for (const q of S) { if (q === s || q.row !== s.row) continue; const [e, f, g, h] = box(q); if (Math.min(b, f) - Math.max(a, e) > 0.02 && Math.min(d, h) - Math.max(c, g) > 0.02 && !(s.id === 'post' && q.id === 'room') && !(q.id === 'post' && s.id === 'room')) bad.push(`${at}: in a ${q.id}`); }
    for (const p of canopyColumns(D)) if (p.row === s.row && s.id !== 'room' && p.u + p.r > a && p.u - p.r < b && p.v + p.r > c && p.v - p.r < d) bad.push(`${at}: in a column`);
  }
  assert.deepEqual(bad, []);
});

test('one rides past rooms, benches and bins on both sides of every island, and past the ways down on one side at least', async () => {
  const { world } = await loadWorld(), fr = makeFrame(D.frame), shut = [], r = 0.35;
  for (const row of plan.ISLANDS) for (let u = -30; u <= 240; u += 0.5) {
    const [mid, w, top] = platformAt(D, row)(u), a = mid - w / 2, b = mid + w / 2, free = [];
    for (let v = a; v <= b; v += 0.05) { const [x, z] = fr.toWorld(u, v), y = world.groundAt(x, z, top + 0.3, {}), h = world.collide(x, z, r, top, {}); free.push(!h?.hit && Math.abs((typeof y === 'number' ? y : y?.y) - top) < 0.08); }
    // how much room there is for the middle of the bicycle, from the edge to the first thing that stands there (the fence along the tracks takes the first 0.75 m)
    const room = (L) => { const i = L.findIndex((ok, k) => ok && k * 0.05 > 0.5); if (i < 0 || i * 0.05 > 1) return 0; let k = i; while (k < L.length && L[k]) k++; return (k - i) * 0.05; }, n = room(free), s = room([...free].reverse()), way = WAYS[row].some(([u0, u1]) => u > u0 - 0.6 && u < u1 + 0.6);
    if (way ? Math.max(n, s) < 0.35 : Math.min(n, s) < 0.35) shut.push(`${row} at u ${u}: ${n.toFixed(2)} m in the north, ${s.toFixed(2)} m in the south`);
  }
  assert.deepEqual(shut.slice(0, 12), [], `${shut.length} places`);
});

test('a white line with ribs lies across every island at the head of each way down, from one edge line to the other', () => {
  const L = plan.guides(D), bad = []; assert.equal(L.length, 12);
  for (const p of D.platforms) for (const [u, v, end] of p.open) { if (p.name === '1') continue; const at = `${p.name} at u ${u}`, g = L.find((q) => q.row === p.name && Math.abs(q.u - u) < 0.9); if (!g) { bad.push(`${at}: none`); continue; }
    const [mid, w, top] = platformAt(D, p.name)(g.u); if ((g.u - u) * (end - u) > 0) bad.push(`${at}: over the opening`); if (Math.abs(g.v0 - (mid - w / 2 + 1.03)) > 0.03 || Math.abs(g.v1 - (mid + w / 2 - 1.03)) > 0.03) bad.push(`${at}: from ${g.v0} to ${g.v1}`); if (!(g.y > top + 0.004 && g.y < top + 0.02)) bad.push(`${at}: height`); void v; }
  for (const g of L) for (const s of plan.quaySolids(D)) { const [a, b, c, d] = box(s); if (g.u + 0.19 > a && g.u - 0.19 < b && g.v1 > c && g.v0 < d) bad.push(`line at ${g.u} under a ${s.id}`); }
  assert.deepEqual(bad, []);
});

test('between the tracks: boards that forbid to cross them and low signals, clear of the trains', () => {
  const rail = decodeRail(JSON.parse(gunzipSync(fs.readFileSync(new URL('../public/data/rail/rail.json.gz', import.meta.url))))), fr = makeFrame(D.frame), T = plan.trackside(D), bad = [];
  assert.ok(near(T, { kind: 'forbidden', u: 213.3, v: 33 }, 0.3) && T.filter((t) => t.kind === 'forbidden').length === 3 && T.filter((t) => t.kind === 'signal').length >= 3);
  for (const t of T) for (const u of [t.u - t.l / 2, t.u, t.u + t.l / 2]) for (const { P, id } of rail.tracks) for (let i = 0; i + 5 < P.length; i += 3) {
    const [a, c] = fr.toLocal(P[i], P[i + 1]), [b, d] = fr.toLocal(P[i + 3], P[i + 4]); if ((a - u) * (b - u) > 0 || a === b) continue; const v = c + ((u - a) / (b - a)) * (d - c), gap = Math.abs(v - t.v) - t.w / 2; if (gap < 1.45) bad.push(`${t.kind} at ${t.u}, ${t.v}: ${gap.toFixed(2)} m from the axis of track ${id}`);
  }
  assert.deepEqual(bad, []);
});

test('the props stand clear of what the station draws on its platforms: no waiting room, no bin twice', () => {
  const props = parseProps(JSON.parse(fs.readFileSync(new URL('../public/data/props/props.json', import.meta.url)))), fr = makeFrame(D.frame), S = plan.quaySolids(D), bad = [];
  for (const [kind, rows] of Object.entries(props)) if (Array.isArray(rows)) for (const p of rows) { if (typeof p?.x !== 'number') continue; const [u, v] = fr.toLocal(p.x, p.z); if (u < -30 || u > 260 || v < 38 || v > 82) continue; for (const s of S) { const [a, b, c, d] = box(s); if (u > a - 0.9 && u < b + 0.9 && v > c - 0.9 && v < d + 0.9) bad.push(`${kind} ${p.kind ?? ''} at ${u.toFixed(1)}, ${v.toFixed(1)} in a ${s.id}`); } }
  assert.deepEqual(bad, []);
});
