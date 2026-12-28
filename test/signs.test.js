import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseSigns, buildArrays, hiddenSigns, KIND_NAMES } from '../src/world/signs/format.js';
import { isHiddenAt, partsById } from '../src/world/buildings/hide.js';
import * as THREE from 'three';
import signsLayer from '../src/world/signs/index.js';
import { heroes } from '../tools/leftovers.mjs';
import { waySurfaces } from '../pipeline/buildings/headroom.mjs';
import { Heightfield } from '../src/core/heightfield.js';
import { drawnWalls, wallNear, REPLACED } from '../tools/ghost-walls.mjs';

const DIR = new URL('../public/data/signs/', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, DIR));
const meta = JSON.parse(read('signs.json'));
const data = parseSigns(new Uint8Array(zlib.gunzipSync(read('signs.bin.gz'))));
/** What the game takes away for the models (every layer visited), and the signs it leaves out with it (src/world/signs/index.js). */
const models = heroes(await Heightfield.load());
const leftOut = models.then((H) => hiddenSigns(data, H.hidden, partsById(H.parts, true), isHiddenAt, null, partsById(H.parts.filter((p) => p?.noShops), true)));

test('signs data: sizes within budget', () => {
  const bytes = ['signs.bin.gz', 'signs.json'].reduce((a, f) => a + fs.statSync(new URL(f, DIR)).size, 0);
  assert.ok(bytes <= 250 * 1024, `signs data ${bytes} B > 250 KB`);
  assert.ok(fs.statSync(new URL('atlas.webp', DIR)).size <= 1.5e6, 'atlas > 1.5 MB');
  assert.equal(data.n, meta.signs);
  assert.equal(data.ne, meta.elems);
});

test('signs: sane frames, every glyph has metrics, colours in range', () => {
  assert.ok(data.n > 500, `only ${data.n} signs`);
  for (let i = 0; i < data.n; i++) {
    assert.ok(Math.abs(data.x[i]) < 1300 && Math.abs(data.z[i]) < 1550, `sign ${i} outside the map`);
    assert.ok(data.y[i] > 370 && data.y[i] < 620, `sign ${i} at y ${data.y[i]}`);
    assert.ok(data.kind[i] < KIND_NAMES.length);
  }
  for (const g of data.glyphs) assert.ok(meta.glyphs[g], `glyph ${g} missing`);
  for (let e = 0; e < data.ne; e++) assert.ok(data.col[e] < meta.colours.length);
});

test('signs: geometry arrays are finite and fully written', () => {
  const a = buildArrays(meta, data);
  for (const k of ['main', 'lit']) {
    const A = a[k];
    assert.equal(A.v * 3, A.position.length, `${k}: vertex count`);
    assert.equal(A.i, A.index.length, `${k}: index count`);
    for (let i = 0; i < A.position.length; i++) assert.ok(Number.isFinite(A.position[i]));
    for (let i = 0; i < A.index.length; i++) assert.ok(A.index[i] < A.v);
  }
  assert.ok(a.lit.v > 0, 'no lit pharmacy crosses');
  // budget: one merged mesh + one lit mesh, modest triangle count
  assert.ok((a.main.index.length + a.lit.index.length) / 3 < 400000);
});

test('signs: wall signs sit on a wall one sees, at fascia height or above, never in the way of the rider', async () => {
  // the walls of the shipped building mesh at the sign's own height (w15). The footprints this used to compare with are outlines
  // at ground level: a sign on an upper floor over an arcade, or beside a passage cut through the house, stands off them
  const grid = await drawnWalls(), drop = await leftOut;
  const loose = [];
  let n = 0;
  for (let i = 0; i < data.n; i++) {
    if (!['board', 'letters'].includes(KIND_NAMES[data.kind[i]])) continue;   // hotels: hand-anchored on rendered walls
    if (data.flags[i] & 2 || REPLACED.has(data.building[i])) continue;        // on a model of its own (Flon, stations): raycast there
    if (drop[i]) continue;                                                    // the game does not draw it
    n++;
    const d = wallNear(grid, data.x[i], data.y[i], data.z[i]);
    if (!(d < 0.35)) loose.push(`${i} at (${data.x[i].toFixed(1)}, ${data.y[i].toFixed(1)}, ${data.z[i].toFixed(1)})`);
  }
  assert.ok(n > 300);
  assert.ok(loose.length / n < 0.01, `${loose.length} of ${n} wall signs with no wall behind them: ${loose.slice(0, 12).join('; ')}`);
});

test('signs: no name goes with the wall that a model replaces (w19: the Hôtel de la Paix, the Opéra and ten others had none)', async () => {
  const drop = await leftOut, H = await models, lost = [];
  for (let i = 0; i < data.n; i++) if (drop[i]) lost.push(`${i} on house ${data.building[i]} at (${data.x[i].toFixed(1)}, ${data.y[i].toFixed(1)}, ${data.z[i].toFixed(1)})`);
  assert.equal(lost.length, 0, `${lost.length} signs are left out by the game, pipeline/signs/hidden.mjs should put them on the model: ${lost.slice(0, 8).join('; ')}`);
  // signs do hang on the replaced parts of merged blocks, and models that write names themselves say which
  const parts = new Set(H.parts.filter((p) => !p.keepShops && !H.hidden.has(p.id)).map((p) => p.id)), on = new Set();
  for (let i = 0; i < data.n; i++) if (data.flags[i] & 2 && parts.has(data.building[i])) on.add(data.building[i]);
  assert.ok(on.size >= 5, `signs on the new fronts of ${on.size} blocks only`);
  for (const p of H.parts) if (p.ownSigns) assert.ok(Array.isArray(p.ownSigns) && p.ownSigns.length && p.ownSigns.every((n) => typeof n === 'string' && n.length > 3));
});

test('signs: lowest element of every sign is above head height (2.2 m) of the street, no colliders needed', () => {
  // the board / letter bottoms relative to the sign origin; origins are at fascia height (>= 2.75 m above street)
  let low = 0;
  for (let i = 0; i < data.n; i++) {
    if (KIND_NAMES[data.kind[i]] === 'totem') continue;
    let vmin = Infinity;
    for (let e = data.first[i]; e < data.first[i] + data.count[i]; e++) {
      const t = data.type[e];
      if (t === 0 || t === 3) vmin = Math.min(vmin, data.geo[6 * e + 1] - data.geo[6 * e + 4] / 2);
    }
    if (vmin < -1.2) low++;
  }
  assert.equal(low, 0);
});

test('signs: none on landmarks (cathedral footprint 722, QA w11 oldtown-06), building id per sign', () => {
  let withId = 0;
  for (let i = 0; i < data.n; i++) {
    assert.notEqual(data.building[i], 722, `sign ${i} on the cathedral`);
    if (data.building[i] >= 0) withId++;
  }
  assert.ok(withId / data.n > 0.95, `only ${withId} of ${data.n} signs know their building`);
});

test('signs: a firm known only by its street hangs on no house, a closed shop on none either (w19)', () => {
  const villa = [...data.building].filter((b) => b === 2608).length;       // in the park of the Olympic Museum: the makers of the ice cream at the old port
  assert.equal(villa, 0, `${villa} signs on the villa`);
  const closed = JSON.parse(read('shopfronts.json')).shopfronts?.filter((s) => /d[ée]finitivement|permanently closed/i.test(s.name)) ?? [];
  assert.deepEqual(closed.map((s) => s.name), []);
});

test('shops: the Migros of Ouchy is in the round house at the corner, its money exchange opposite is no supermarket, the post there is a counter inside it (report 134)', () => {
  const S = JSON.parse(read('shopfronts.json')).shopfronts, of = (b) => S.filter((s) => s.building === b);
  // (its front is a model, so there is no generic shop window in the list: the big M on both sides and the two boards hang on the model, src/world/hero-palud/rhodanie2.js)
  const at = ([x, y, z]) => [...data.x].filter((v, i) => Math.hypot(v - x, data.y[i] - y, data.z[i] - z) < 0.5 && data.flags[i] & 2).length;
  assert.equal(at([-720.3, 379.1, 691.3]), 2, 'the M at Avenue de Rhodanie 2'); for (const p of [[-723.5, 385.6, 688.3], [-718.7, 379, 691.3]]) assert.ok(at(p) >= 1, `MIGROS at ${p}`);
  assert.deepEqual(of(2576).filter((s) => /llerie/.test(s.name)).map((s) => s.name), [], 'an association is no hotel');
  assert.deepEqual(of(2639).filter((s) => ['supermarket', 'post'].includes(s.kind)).map((s) => s.name), [], 'Place de la Navigation 16');
  assert.deepEqual(S.filter((s) => /^change /i.test(s.name) && s.brand === 'migros').map((s) => s.name), []);
});

test('signs: signs on hidden buildings are left out, hero-wall signs (flag 2) stay', () => {
  const i = [...data.building].findIndex((b, k) => b >= 0 && !(data.flags[k] & 2));
  const id = data.building[i];
  const drop = hiddenSigns(data, new Set([id]), null, isHiddenAt);
  assert.equal(drop[i], 1);
  for (let k = 0; k < data.n; k++) if (drop[k]) assert.equal(data.building[k], id);
  const a = buildArrays(meta, data), b = buildArrays(meta, data, drop);
  assert.ok(b.main.index.length < a.main.index.length);
  assert.equal(hiddenSigns(data, new Set(), null, isHiddenAt).reduce((x, y) => x + y, 0), 0);
});

// ---- real logos (Wave 14)
const LOGO_SRC = new URL('../pipeline/signs/logos/', import.meta.url);
const elems = (fn) => { for (let i = 0; i < data.n; i++) for (let e = data.first[i]; e < data.first[i] + data.count[i]; e++) fn(i, e); };

test('logos: every logo in the atlases hangs on at least one shop, tiles inside the atlas', () => {
  const used = new Set(), glyphs = new Set(data.glyphs);
  elems((i, e) => { if (data.type[e] >= 8) used.add(data.num[e]); });
  assert.equal(meta.logos.ids.length, meta.logos.uv.length);
  meta.logos.ids.forEach((id, k) => {
    assert.ok(used.has(k), `logo tile ${id} is not on any shop`);
    const [u0, v0, u1, v1] = meta.logos.uv[k];
    assert.ok(u0 >= 0 && v0 >= 0 && u1 <= 1 && v1 <= 1 && u1 > u0 && v1 > v0, `${id}: bad uv`);
  });
  for (const k of used) assert.ok(meta.logos.ids[k], `logo index ${k} missing`);
  for (const [id, g] of Object.entries(meta.logos.glyphs)) assert.ok(glyphs.has(g), `logo cut-out ${id} is not on any shop`);
  assert.ok(fs.statSync(new URL('logos.webp', DIR)).size <= 500 * 1024, 'logo atlas > 500 KB');
});

test('logos: the most common brands of the area carry their real logo', () => {
  const have = new Set([...meta.logos.ids, ...Object.keys(meta.logos.glyphs)]);
  for (const id of ['migros', 'coop', 'denner', 'la-poste', 'bcv', 'ubs', 'k-kiosk', 'mcdonalds', 'starbucks', 'swisscom', 'sunrise', 'salt',
    'amavita', 'benu', 'interdiscount', 'aldi', 'lidl', 'manor', 'globus', 'hm', 'zara', 'ca', 'raiffeisen', 'postfinance', 'burger-king']) {
    assert.ok(have.has(id), `no logo for ${id}`);
  }
  const shops = JSON.parse(read('source.json')).logos.shops;
  let logo = 0, text = 0;
  for (const [a, b] of Object.values(shops)) { logo += a; text += b; }
  assert.ok(logo >= 150, `only ${logo} shops with a real logo`);
  assert.ok(logo / (logo + text) > 0.7, `${text} of ${logo + text} brand shops still as text`);
});

test('logos: every vector file has a source and a licence, and holds no script or bitmap', () => {
  const src = JSON.parse(fs.readFileSync(new URL('sources.json', LOGO_SRC), 'utf8'));
  const files = fs.readdirSync(LOGO_SRC).filter((f) => f.endsWith('.svg'));
  for (const f of files) {
    const s = src[f.slice(0, -4)];
    assert.ok(s?.source && s?.licence, `${f}: no source / licence`);
    assert.doesNotMatch(fs.readFileSync(new URL(f, LOGO_SRC), 'utf8'), /<script|<image|<foreignObject/i, f);
  }
  for (const id of [...meta.logos.ids, ...Object.keys(meta.logos.glyphs)]) assert.ok(src[id], `${id}: no source`);
});

test('signs: one name per awning valance, no two wall signs across each other (QA w13 flon-12, oldtown-15)', () => {
  const at = new Map();
  for (let i = 0; i < data.n; i++) {
    const kind = KIND_NAMES[data.kind[i]];
    if (kind !== 'valance' && kind !== 'canopy') continue;
    const k = `${data.x[i].toFixed(1)},${data.y[i].toFixed(1)},${data.z[i].toFixed(1)}`;
    assert.ok(!at.has(k), `two names on the awning at ${k}`);
    at.set(k, i);
  }
  assert.ok(at.size > 300);
});

/** Texts and logos wider than the board they are on: [[metres over, sign index], …]. `grow` scales the letters (to prove the check). */
function overruns(grow = 1) {
  const out = [];
  for (let i = 0; i < data.n; i++) {
    const kind = KIND_NAMES[data.kind[i]], end = data.first[i] + data.count[i];
    if (!['board', 'blade', 'totem', 'banner', 'canopy'].includes(kind) || data.flags[i] & 1) continue; // 1: text running upwards
    let board = null;
    for (let e = data.first[i]; e < end; e++) {
      const g = data.geo.subarray(6 * e, 6 * e + 6);
      if ((data.type[e] === 0 || data.type[e] === 3) && !(board?.area >= g[3] * g[4])) board = { l: g[0] - g[3] / 2, r: g[0] + g[3] / 2, area: g[3] * g[4] };
    }
    for (let e = data.first[i]; board && e < end; e++) {
      const t = data.type[e], [u, , , a, track] = data.geo.subarray(6 * e, 6 * e + 6);
      if (t < 4) continue;
      const ids = data.glyphs.subarray(data.gstart[e], data.gstart[e] + data.num[e]);
      const w = grow * (t >= 8 ? a : a * (Array.from(ids).reduce((s, q) => s + meta.glyphs[q][0], 0) + track * Math.max(ids.length - 1, 0)));
      const over = Math.max(board.l - (u - w / 2), u + w / 2 - board.r);
      if (over > 0.005) out.push([over, i]);
    }
  }
  return out;
}

test('no name or logo is wider than its board', () => {
  assert.deepEqual(overruns().map(([m, i]) => `sign ${i} at ${data.x[i].toFixed(1)}, ${data.z[i].toFixed(1)}: ${m.toFixed(2)} m`), []);
  assert.ok(overruns(1.5).length > 100, 'the check does not see letters half as wide again');
});

test('shops: a passage that runs along behind a front takes no shop window from it (w19, Vasano, Rue du Petit-Chene)', () => {
  const { shopfronts } = JSON.parse(fs.readFileSync(new URL('../public/data/signs/shopfronts.json', import.meta.url), 'utf8'));
  const f = shopfronts.find((q) => q.name === 'Vasano');
  assert.ok(f && f.building === 1261 && Math.hypot(f.x1 - f.x0, f.z1 - f.z0) > 3, JSON.stringify(f));
});

test('signs: a name on the front of an awning leaves 2.4 m of room over a stair or a way (w19, find 122)', async () => {
  const hf = await Heightfield.load(), json = (f) => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8')), low = [];
  const at = waySurfaces(json('roads/roads.json').ways, json('stairs/stairs.json').flights, (x, y, z) => hf.getHeight(x, z));
  for (let i = 0; i < data.n; i++) {
    if (KIND_NAMES[data.kind[i]] !== 'canopy') continue;
    let v = Infinity;
    for (let e = data.first[i]; e < data.first[i] + data.count[i]; e++) if ([0, 3].includes(data.type[e])) v = Math.min(v, data.geo[6 * e + 1] - data.geo[6 * e + 4] / 2);
    for (const h of at(data.x[i], data.y[i], data.z[i])) if (data.y[i] + v - h < 2.38) low.push(`${(data.y[i] + v - h).toFixed(2)} m at (${data.x[i].toFixed(1)}, ${data.z[i].toFixed(1)})`);
  }
  assert.deepEqual(low, []);
});

test('signs: a building hidden later leaves the signs of the others in the town', async () => {
  const on = {}, calm = () => new Promise((go) => setTimeout(go, 50)), load = THREE.TextureLoader.prototype.load;
  THREE.TextureLoader.prototype.load = (_u, done) => done(new THREE.Texture());
  const ctx = {
    THREE, scene: new THREE.Scene(), state: 'ride', quality: { shadows: true }, hiddenBuildings: new Set(), renderer: { capabilities: {} },
    events: { on: (k, f) => { on[k] = f; } }, assets: { loadJSON: async () => meta, loadBinary: async () => zlib.gunzipSync(read('signs.bin.gz')) },
  };
  try {
    const layer = await signsLayer.load(ctx);
    for (let k = 0; k < 3; k++) {
      await calm();
      const root = ctx.scene.getObjectByName('layer:signs');
      assert.equal(root?.children.length, 2, `after ${k} changes`);
      assert.equal(root.children.reduce((n, m) => n + m.geometry.index.count / 3, 0), layer.stats.triangles);
      ctx.hiddenBuildings.add(-1 - k); on['buildings:hidden']();
    }
    layer.dispose();
  } finally { THREE.TextureLoader.prototype.load = load; }
});
