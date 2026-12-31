// What the walls are made of (w20): pipeline/walls/stone.py chooses it, pipeline/walls/textures.py draws the rubble, src/world/walls/material.js shows it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { ShaderLib, MeshStandardMaterial } from 'three';
import { parseWalls } from '../src/world/walls/format.js';
import { shadeOf } from '../src/world/walls/index.js';
import { weather, BLOCKS, CONCRETE, RUBBLE } from '../src/world/walls/material.js';

const data = (rel) => fileURLToPath(new URL(`../public/data/${rel}`, import.meta.url));
const json = JSON.parse(zlib.gunzipSync(fs.readFileSync(data('walls/walls.json.gz'))));
const walls = parseWalls(json).map((w, i) => ({ ...w, front: !!json.walls[i].g })).filter((w) => !w.front && w.kind !== 'portal' && w.kind !== 'barrel');

/** [[wall, wall]]: an end of the first stands at the second, both at the same height for 0.3 m or more. */
function joints() {
  const grid = new Map(), cell = 8, out = new Map();
  walls.forEach((w, i) => { for (let k = 1; k < w.pts.length; k++) {
    const a = w.pts[k - 1], b = w.pts[k];
    for (let x = Math.floor((Math.min(a.x, b.x) - 0.8) / cell); x <= Math.floor((Math.max(a.x, b.x) + 0.8) / cell); x++) for (let z = Math.floor((Math.min(a.z, b.z) - 0.8) / cell); z <= Math.floor((Math.max(a.z, b.z) + 0.8) / cell); z++) {
      const key = `${x},${z}`; if (!grid.has(key)) grid.set(key, []); grid.get(key).push([i, a, b]);
    }
  } });
  walls.forEach((w, i) => { for (const e of [w.pts[0], w.pts[w.pts.length - 1]]) for (const [j, a, b] of grid.get(`${Math.floor(e.x / cell)},${Math.floor(e.z / cell)}`) ?? []) {
    if (i === j) continue;
    const dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((e.x - a.x) * dx + (e.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    if (Math.hypot(e.x - a.x - dx * t, e.z - a.z - dz * t) > 0.8 || Math.min(e.yt, a.yt + (b.yt - a.yt) * t) - Math.max(e.yb, a.yb + (b.yb - a.yb) * t) < 0.3) continue;
    out.set(Math.min(i, j) * 1e5 + Math.max(i, j), [walls[i], walls[j]]);
  } });
  return [...out.values()];
}

test('walls that meet are of one stone and one tone (w20, report 129: the next piece of a wall had another colour; it was so at 6 joints of 10)', () => {
  const J = joints(), other = J.filter(([a, b]) => a.mat !== b.mat), tone = J.filter(([a, b]) => a.mat === b.mat && (a.tone ?? a.no) !== (b.tone ?? b.no));
  assert.ok(J.length > 1000, `${J.length} joints`);
  assert.ok(other.length < 0.045 * J.length, `${other.length} of ${J.length} joints are of two materials (known ones may be: a concrete garage beside an old wall)`);
  assert.deepEqual(tone.map(([a, b]) => `${a.id} and ${b.id}`), []);
  assert.deepEqual(J.filter(([a, b]) => a.mat === b.mat && String(a.shade) !== String(b.shade)).map(([a, b]) => `${a.id} and ${b.id}`), [], 'measured on one, both have it');
});

// (w19 stones) pipeline/walls/looks.json: what 1,600 street photos show, wall by wall
const looks = JSON.parse(fs.readFileSync(fileURLToPath(new URL('../pipeline/walls/looks.json', import.meta.url)), 'utf8'));
const WHAT = { rubble: RUBBLE, blocks: BLOCKS, concrete: CONCRETE, render: CONCRETE };
/** The wall a record means: of its name if there is one within 6 m, else the nearest within 1.2 m. */
function meant(r) {
  let best = null;
  for (const w of walls) for (let k = 1; k < w.pts.length; k++) {
    const a = w.pts[k - 1], b = w.pts[k], dx = b.x - a.x, dz = b.z - a.z, t = Math.max(0, Math.min(1, ((r.at[0] - a.x) * dx + (r.at[1] - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(r.at[0] - a.x - dx * t, r.at[1] - a.z - dz * t), named = r.id != null && String(w.id) === String(r.id) && d < 6;
    if ((named || d < 1.2) && (!best || (named && !best.named) || (named === best.named && d < best.d))) best = { w, d, named };
  }
  return best?.w;
}

test('the walls judged on photos have the look they have there (w19: concrete was drawn as stone at 24 of 28)', () => {
  const sure = looks.filter((r) => r.sure && WHAT[r.what] !== undefined), found = sure.map((r) => [r, meant(r)]).filter(([, w]) => w);
  assert.ok(sure.length > 130 && found.length >= 0.95 * sure.length, `${found.length} of ${sure.length} found again`);
  const wrong = found.filter(([r, w]) => w.mat !== WHAT[r.what]);
  assert.ok(wrong.length <= 0.02 * found.length, wrong.map(([r]) => `${r.what} at ${r.at}`).join('; '));      // (two records of one wall may differ)
  assert.ok(found.filter(([r, w]) => r.what === 'render' && w.plaster).length >= 7, 'painted plaster has no pour joints');
  assert.ok(found.filter(([r, w]) => r.green >= 0.4 && w.green >= 4).length >= 15, 'green where the photos show it');
  assert.ok(found.filter(([, w]) => w.shade).length >= 40, 'as light as measured');
});

test('a record can speak for its wall alone (w30: the new concrete of the museums\' square made concrete of 35 old walls round it that nobody had looked at)', () => {
  const alone = looks.filter((r) => r.only), of = (id) => new Set(walls.filter((w) => w.id === id).map((w) => w.mat));
  assert.deepEqual(alone.map((r) => r.id).sort(), ['p10-escalier-n', 'plateforme-10-est', 'plateforme-10-est-2', 'plateforme-10-est-annexe', 'plateforme-10-est-bas', 'plateforme-10-est-haie', 'plateforme-10-est-lierre']);
  for (const r of alone) assert.equal(meant(r).mat, CONCRETE, r.id);
  // the long wall over the avenue opposite the station, on the photos of September 2016; behind it, and west of the square, what nobody has seen
  for (const [id, mat] of [['street-24976123l', [RUBBLE]], ['fraisse-o', [RUBBLE]], ['west-494_-376', [RUBBLE]], ['sw-treyblanc-o', [RUBBLE]], ['street-46532138l', [RUBBLE]]]) assert.deepEqual([...of(id)], mat, id);
});

test('a wall is about as light as the asphalt before it, not twice as light (w19: measured on 55 walls)', () => {
  const light = [[], [], []], luminance = [0.49, 0.381, 0.206];       // of the maps, linear (albedo.webp; concrete with its tint)
  for (const w of walls) light[w.mat].push((shadeOf(w, w.tone ?? w.no).tone * luminance[w.mat] * 0.76) / 0.085);
  for (const [m, of] of light.entries()) { const s = of.sort((a, b) => a - b), at = (q) => s[Math.floor(q * (s.length - 1))]; assert.ok(at(0.5) > 0.9 && at(0.5) < 1.5 && at(0.1) > 0.6 && at(0.9) < 2.2, `material ${m}: ${[0.1, 0.5, 0.9].map((q) => at(q).toFixed(2))}`); }
});

test('the stone photos show: rubble beside the tunnel, blocks at the cathedral, concrete at the garages', () => {
  const of = (id) => new Set(walls.filter((w) => w.id === id).map((w) => w.mat));
  for (const [id, mat] of [['barre-ouest', RUBBLE], ['grandes-roches', RUBBLE], ['cathedrale-sud', BLOCKS], ['rumine-terrasse', RUBBLE], ['maupas-garages', CONCRETE], ['terreaux-rampe', CONCRETE]]) assert.deepEqual([...of(id)], [mat], id);
  const area = [0, 0, 0];
  for (const w of walls) for (let k = 1; k < w.pts.length; k++) { const a = w.pts[k - 1], b = w.pts[k]; area[w.mat] += Math.hypot(b.x - a.x, b.z - a.z) * (a.yt - a.yb + b.yt - b.yb) / 2; }
  assert.ok(area[RUBBLE] > area[CONCRETE] && area[CONCRETE] > area[BLOCKS], `m2 of blocks, concrete, rubble: ${area.map(Math.round)}`);
});

test('the wall shader reads all three maps at the shifted place', () => {
  for (const kind of [BLOCKS, CONCRETE, RUBBLE]) {
    const m = weather(new MeshStandardMaterial(), { tile: 2.4, kind }), sh = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
    m.onBeforeCompile(sh);
    assert.equal(sh.uniforms.uKind.value, kind);
    assert.match(sh.fragmentShader, /gCode = floor\(\(vWall\.z \+ 2\.0\) \/ 1000\.0\)/);
    for (const map of ['map', 'roughnessMap', 'normalMap']) assert.match(sh.fragmentShader, new RegExp(`textureGrad\\( ?${map}, gWallUv, gWallDx, gWallDy ?\\)`), map);
    for (const left of ['map_fragment', 'roughnessmap_fragment', 'normal_fragment_maps']) assert.ok(!sh.fragmentShader.includes(`#include <${left}>`), left);
  }
});

test('the rubble: a course ends at the upper and lower edge of its map, where the shader shifts it; small to load', () => {
  const dir = data('materials/walls-rubble/'), src = JSON.parse(fs.readFileSync(`${dir}source.json`, 'utf8'));
  assert.equal(src.license, 'CC0-1.0');
  assert.equal(src.tileMetres, 2.4);
  assert.ok(src.maps.reduce((s, m) => s + fs.statSync(`${dir}${m}.webp`).size, 0) < 260_000);
});
