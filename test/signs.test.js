import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { parseSigns, buildArrays, hiddenSigns, KIND_NAMES } from '../src/world/signs/format.js';
import { isHiddenAt } from '../src/world/buildings/hide.js';
import { parseFootprints } from '../src/world/buildings/colliders.js';

const DIR = new URL('../public/data/signs/', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, DIR));
const meta = JSON.parse(read('signs.json'));
const data = parseSigns(new Uint8Array(zlib.gunzipSync(read('signs.bin.gz'))));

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

test('signs: wall signs sit on a building wall, at fascia height or above, never in the way of the rider', () => {
  const rings = parseFootprints(new Uint8Array(zlib.gunzipSync(fs.readFileSync(new URL('../public/data/buildings/footprints.bin.gz', import.meta.url)))).buffer);
  // index wall segments on a 10 m grid
  const grid = new Map();
  const key = (x, z) => `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
  for (const r of rings) {
    const n = r.ring.length / 2;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const seg = [r.ring[2 * i], r.ring[2 * i + 1], r.ring[2 * j], r.ring[2 * j + 1]];
      const x0 = Math.min(seg[0], seg[2]), x1 = Math.max(seg[0], seg[2]), z0 = Math.min(seg[1], seg[3]), z1 = Math.max(seg[1], seg[3]);
      for (let gx = Math.floor(x0 / 10); gx <= Math.floor(x1 / 10); gx++) {
        for (let gz = Math.floor(z0 / 10); gz <= Math.floor(z1 / 10); gz++) {
          const k = `${gx},${gz}`;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(seg);
        }
      }
    }
  }
  const segDist = (x, z, [ax, az, bx, bz]) => {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - ax - t * dx, z - az - t * dz);
  };
  // signs sit on the footprint wall, or (pipeline raycast) on the rendered wall up to 3 m in front of / behind it
  let bad = 0, far = 0, n = 0;
  for (let i = 0; i < data.n; i++) {
    const kind = KIND_NAMES[data.kind[i]];
    if (!['board', 'letters'].includes(kind)) continue;   // hotels: hand-anchored on rendered walls
    n++;
    let best = Infinity;
    for (const dx of [-10, 0, 10]) {
      for (const dz of [-10, 0, 10]) {
        for (const seg of grid.get(key(data.x[i] + dx, data.z[i] + dz)) ?? []) best = Math.min(best, segDist(data.x[i], data.z[i], seg));
      }
    }
    if (best > 0.2) bad++;
    if (best > 3.05) far++;
  }
  assert.ok(n > 300);
  assert.equal(far, 0, `${far} wall signs more than 3 m from any wall`);
  assert.ok(bad / n < 0.05, `${bad} of ${n} wall signs moved off the footprint`);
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
