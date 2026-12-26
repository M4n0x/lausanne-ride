// Explore and report: the format, the store, the API of tools/explore-server.mjs, tools/notes.mjs, and the place finder of the game.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { applyPatch, newReport, parseId } from '../src/ui/report/format.js';
import { glide } from '../src/ui/fly/flight.js';
import { rideSpot, wayAt } from '../src/ui/fly/street.js';
import { findPlaces, placeList } from '../src/ui/report/places.js';
import { openStore } from '../tools/notes-store.mjs';
import { buildOf, startExploreServer } from '../tools/explore-server.mjs';

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const draft = (o = {}) => ({ at: [1, 2, 3], cam: [0, 2, 8, 1, 2, 3], kind: 'wall', text: 'a wall', hit: { layer: 'walls', way: 12, s: 3.456, deep: { a: 1, b: { c: { d: 1 } } }, bad: [1], fn: null }, ...o });
const tmp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-report-')); t.after(() => fs.rmSync(d, { recursive: true, force: true })); return d; };

test('a report: only what the format knows, in its units', () => {
  const r = newReport({ ...draft(), id: 99, status: 'done', log: 'x', evil: 1, text: ' a\u0000b\r\nc ' }, { id: 4, build: 'abc1234', now: new Date('2026-12-24T22:00:00.5Z') });
  assert.deepEqual(r, { id: 4, status: 'open', author: 'user', created: '2026-12-24T22:00:00Z', build: 'abc1234', kind: 'wall', text: 'ab\nc', at: [1, 2, 3], cam: [0, 2, 8, 1, 2, 3],
    hit: { layer: 'walls', way: 12, s: 3.46, deep: { a: 1, b: {} } }, images: [], log: [{ at: '2026-12-24T22:00:00Z', by: 'user', status: 'open', text: '' }] });
  assert.equal(newReport({ at: [0, 0, 0], cam: [0, 0, 0, 1, 0, 0] }, { id: 1 }).kind, '', 'kind and note are optional');
  for (const bad of [draft({ at: [1, 2] }), draft({ at: [1, 2, NaN] }), draft({ cam: undefined }), draft({ kind: 'nonsense' }), draft({ text: 'x'.repeat(5000) }), draft({ text: 5 }), null]) assert.throws(() => newReport(bad, { id: 1 }), { status: 400 });
});

test('status: the user opens and closes, agents need a reason to decline, every step is in the log', () => {
  const r = newReport(draft(), { id: 1 });
  assert.throws(() => applyPatch(r, { status: 'check' }), { status: 400 });
  assert.throws(() => applyPatch(r, { status: 'gone' }, { by: 'w19' }), { status: 400 });
  assert.throws(() => applyPatch(r, { status: 'declined' }, { by: 'w19' }), { status: 400 });
  applyPatch(r, { status: 'check', remark: 'moved it' }, { by: 'w19' });
  applyPatch(r, { status: 'open', remark: 'still there' });
  applyPatch(r, { text: 'two walls', kind: '' });
  assert.deepEqual(r.log.map((l) => [l.by, l.status, l.text]), [['user', 'open', ''], ['w19', 'check', 'moved it'], ['user', 'open', 'still there']]);
  assert.deepEqual([r.status, r.text, r.kind], ['open', 'two walls', '']);
});

test('numbers only: no path in the place of an id', () => {
  assert.equal(parseId('0012'), 12);
  for (const v of ['..', '1/..', '%2e%2e', '-1', '1.5', '0', '', '1e3', 'report', '12345678']) assert.equal(parseId(v), null, v);
});

test('store: whole folders, numbers never used twice, delete and undo', (t) => {
  const dir = tmp(t), s = openStore(dir);
  assert.deepEqual(s.list(), []);
  const a = s.create(draft(), { 'view.jpg': JPG, 'drawn.jpg': JPG }), b = s.create(draft({ text: 'second' }));
  assert.deepEqual([a.id, b.id, a.images, b.images], [1, 2, ['view.jpg', 'drawn.jpg'], []]);
  assert.deepEqual(fs.readdirSync(path.join(dir, '0001')).sort(), ['drawn.jpg', 'report.json', 'view.jpg']);
  s.remove(2);
  assert.deepEqual(s.list().map((r) => r.id), [1]);
  assert.equal(s.create(draft()).id, 3, 'the number of a deleted report stays taken');
  assert.equal(s.restore(2).text, 'second');
  assert.deepEqual(s.list().map((r) => r.id), [1, 2, 3]);
  openStore(dir).change(1, { status: 'check', remark: 'done' }, { by: 'w19' }); // another process
  assert.equal(s.list()[0].status, 'check', 'a change on disk is seen');
  assert.deepEqual(fs.readdirSync(dir).filter((n) => !/^\d{4}$/.test(n)), ['.trash'], 'nothing left behind');
  assert.throws(() => s.create(draft(), { 'view.jpg': Buffer.from('<svg>') }), { status: 400 });
  assert.throws(() => s.create(draft(), { '../x.jpg': JPG }), { status: 400 });
  assert.throws(() => s.image(1, '../../0002/report.json'), { status: 404 });
  assert.equal(s.list().length, 3);
});

/** fetch() sets Origin and Host itself: plain requests here. */
const ask = (url, { method = 'GET', headers = {}, body, raw } = {}) => new Promise((resolve, reject) => {
  const u = new URL(url), data = body === undefined ? raw : JSON.stringify(body);
  const q = http.request({ host: u.hostname, port: u.port, path: url.slice(u.origin.length), method, headers: { ...(data !== undefined ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {}), ...headers } }, (res) => {
    const parts = [];
    res.on('data', (d) => parts.push(d));
    res.on('end', () => { const b = Buffer.concat(parts); let json = null; try { json = JSON.parse(b); } catch { /* a picture */ } resolve({ status: res.statusCode, json, b, headers: res.headers }); });
  });
  q.on('error', reject);
  q.end(data);
});

async function served(t) {
  const dir = tmp(t), root = path.join(dir, 'abcdef1'), notes = path.join(dir, 'notes');
  fs.mkdirSync(root);
  fs.writeFileSync(path.join(root, 'index.html'), '<p>one</p>');
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'secret');
  fs.mkdirSync(path.join(dir, 'abcdef1-other'));
  fs.writeFileSync(path.join(dir, 'abcdef1-other', 'x.txt'), 'other');
  fs.symlinkSync('abcdef1', path.join(dir, 'dist'));
  const s = await startExploreServer({ root: path.join(dir, 'dist'), port: 0, notes });
  t.after(() => s.close());
  const origin = s.url.slice(0, -1);
  return { dir, notes, s, origin, own: { Origin: origin }, api: `${origin}/__reports` };
}

test('API: create with pictures, list, change, delete, undo', async (t) => {
  const { api, own, notes } = await served(t), pics = { 'view.jpg': JPG.toString('base64'), 'drawn.jpg': JPG.toString('base64') };
  const made = await ask(api, { method: 'POST', headers: own, body: { ...draft(), author: 'someone', images: pics } });
  assert.equal(made.status, 201);
  assert.deepEqual([made.json.id, made.json.author, made.json.build], [1, 'user', 'abcdef1']);
  const list = await ask(api);
  assert.deepEqual([list.json.build, list.json.reports.length], ['abcdef1', 1]);
  assert.equal(list.headers['access-control-allow-origin'], undefined, 'no other page may read it');
  const pic = await ask(`${api}/1/view.jpg`);
  assert.deepEqual([pic.headers['content-type'], pic.b.equals(JPG)], ['image/jpeg', true]);
  assert.equal((await ask(`${api}/1`, { method: 'PATCH', headers: own, body: { status: 'done', remark: 'yes' } })).json.status, 'done');
  assert.equal((await ask(`${api}/1`, { method: 'PATCH', headers: own, body: { status: 'working' } })).status, 400);
  assert.equal((await ask(`${api}/1`, { method: 'DELETE', headers: own })).status, 200);
  assert.equal((await ask(api)).json.reports.length, 0);
  assert.equal((await ask(`${api}/1/restore`, { method: 'POST', headers: own, body: {} })).json.id, 1);
  assert.deepEqual(fs.readdirSync(notes).sort(), ['.trash', '0001']);
});

test('API: a foreign page, a foreign host name, tricks with paths and floods are refused', async (t) => {
  const { api, own, origin, notes } = await served(t), post = { method: 'POST', body: draft() }, port = new URL(origin).port;
  for (const headers of [{ Origin: 'https://example.org' }, { Origin: 'null' }, {}, { ...own, 'Sec-Fetch-Site': 'cross-site' }, { Origin: `http://evil.test:${port}`, Host: `evil.test:${port}` }]) assert.equal((await ask(api, { ...post, headers })).status, 403, JSON.stringify(headers));
  assert.equal((await ask(api, { headers: { Origin: 'https://example.org' } })).status, 403);
  assert.equal((await ask(api, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal((await ask(api, { headers: { Host: 'evil.test' } })).status, 403);
  assert.equal((await ask(api, { method: 'POST', headers: { ...own, 'Content-Type': 'text/plain' }, raw: '{}' })).status, 415);
  assert.equal((await ask(api, { method: 'POST', headers: own, raw: '{' })).status, 400);
  assert.equal((await ask(api, { method: 'POST', headers: own, body: { ...draft(), images: { 'view.jpg': Buffer.from('MZ').toString('base64') } } })).status, 400);
  assert.equal((await ask(api, { method: 'POST', headers: { ...own, 'Content-Length': 5e7 }, raw: '' }).catch(() => ({ status: 413 }))).status, 413);
  assert.equal((await ask(`${api}/../../secret.txt`)).b.includes('secret'), false);
  for (const p of ['/__reports/..%2f..%2fsecret.txt', '/__reports/1/..%2freport.json', '/__reports/%2e%2e', '/..%2fsecret.txt', '/..%2fabcdef1-other/x.txt']) {
    const r = await ask(origin + p);
    assert.ok(r.status >= 400, `${p} ${r.status}`);
    assert.doesNotMatch(r.b.toString(), /^(secret|other)$/);
  }
  assert.ok(!fs.existsSync(notes) || !fs.readdirSync(notes).some((n) => /^\d/.test(n)), 'nothing was written');
});

test('a build that is swapped behind the link shows at the next request', async (t) => {
  const { dir, origin, api } = await served(t);
  assert.match((await ask(`${origin}/?report`)).b.toString(), /one/);
  fs.mkdirSync(path.join(dir, '1234567'));
  fs.writeFileSync(path.join(dir, '1234567', 'index.html'), '<p>two</p>');
  fs.rmSync(path.join(dir, 'dist'));
  fs.symlinkSync('1234567', path.join(dir, 'dist'));
  assert.match((await ask(`${origin}/?report`)).b.toString(), /two/);
  assert.equal((await ask(api)).json.build, '1234567');
  fs.writeFileSync(path.join(dir, '1234567', 'build.json'), '{"commit":"feed123"}');
  assert.equal(buildOf(path.join(dir, 'dist')), 'feed123');
  // the browser keeps its copies and asks: only what the new build changed is sent again
  const one = await ask(`${origin}/index.html`), again = await ask(`${origin}/index.html`, { headers: { 'If-None-Match': one.headers.etag } });
  assert.deepEqual([one.headers['cache-control'], again.status, again.b.length], ['no-cache', 304, 0]);
  fs.mkdirSync(path.join(dir, 'fedcba9', 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'fedcba9', 'index.html'), '<p>three, and longer</p>');
  fs.writeFileSync(path.join(dir, 'fedcba9', 'assets', 'index-AbC_12-x.js'), '1');
  fs.unlinkSync(path.join(dir, 'dist')); fs.symlinkSync('fedcba9', path.join(dir, 'dist'));
  const next = await ask(`${origin}/index.html`, { headers: { 'If-None-Match': one.headers.etag } });
  assert.deepEqual([next.status, /three/.test(next.b.toString())], [200, true]);
  assert.match((await ask(`${origin}/assets/index-AbC_12-x.js`)).headers['cache-control'], /immutable/);
});

test('notes.mjs: list, show, set, add', (t) => {
  const dir = tmp(t), tool = fileURLToPath(new URL('../tools/notes.mjs', import.meta.url));
  const run = (...a) => { const r = spawnSync(process.execPath, [tool, ...a, '--notes', dir], { encoding: 'utf8' }); return { ...r, out: r.stdout.trim() }; };
  openStore(dir).create(draft({ hit: { street: 'Rue du Test' } }), { 'view.jpg': JPG });
  assert.match(run('add', '--by', 'w19-qa', '--cam', '-50,2,8,-51,2,3', '--text', 'hole', '--kind', 'ground').out, /^#2 open \[ground\] .* by w19-qa$/);
  assert.match(run('list').out, /^#1 open \[wall\] Rue du Test \(1\.0, 2\.0, 3\.0\) "a wall"\n#2 /);
  assert.match(run('list', '--near', '-51,3,5').out, /^#2 [^\n]*$/);
  assert.match(run('set', '1', 'check', 'wall moved', '--by', 'w19-x').out, /^#1 check .*w19-x: wall moved$/);
  assert.match(run('list', '--status', 'open').out, /^#2 [^\n]*$/);
  assert.match(run('show', '1').out, /0001\/view\.jpg[\s\S]*w19-x: check "wall moved"/);
  for (const bad of [['set', '1', 'declined'], ['set', '1', 'fixed'], ['set', '../1', 'done'], ['show', '9'], ['add', '--by', 'user', '--cam', '0,0,0,1,0,0'], ['list', '--status', 'x']]) assert.equal(run(...bad).status, 1, bad.join(' '));
});

const W = (id, pts, o = {}) => ({ id, name: '', kind: 'residential', width: 6, pts, ...o });
test('the way under a point: s along it, t to its right, bridges from above, tunnels from inside', () => {
  const ways = [W(1, [0, 0, 100, 0], { name: 'Rue A' }), W(2, [0, 3.9, 100, 3.9], { kind: 'footway', width: 1.5 }), W(3, [50, -50, 50, 50], { name: 'Pont B', bridge: true, ys: [20, 20] }), W(4, [0, 30, 100, 30], { tunnel: true, name: 'Tunnel C' })];
  const a = wayAt(ways, 20, 10, 2, 10);
  assert.deepEqual([a.way, a.s, a.t, a.off, a.street], [1, 20, 2, 0, 'Rue A']);
  assert.equal(wayAt(ways, 20, 10, -2, 10).t, -2);
  assert.deepEqual([wayAt(ways, 20, 10, 4, 10).way, wayAt(ways, 20, 10, 4, 10).street], [2, 'Rue A'], 'a pavement takes the name of its street');
  assert.equal(wayAt(ways, 50, 10, 1, 10).way, 1, 'below the bridge');
  assert.equal(wayAt(ways, 50, 20, 1, 10).way, 3, 'on it');
  assert.equal(wayAt(ways, 80, 10, 30, 10)?.way === 4, false, 'over the tunnel');
  assert.equal(wayAt(ways, 80, 2, 30, 10).way, 4, 'in it');
});

test('back on the bicycle: the nearest street, on its right, never stairs or a wall', () => {
  const ways = [W(1, [0, 0, 100, 0], { name: 'Rue A', width: 8 }), W(2, [0, 10, 100, 10], { kind: 'steps', steps: true })];
  const s = rideSpot(ways, 40, 9, Math.PI / 2);
  assert.deepEqual([s.x, s.street], [40, 'Rue A']);
  assert.ok(Math.abs(s.heading - Math.PI / 2) < 1e-6 && s.z > 1 && s.z < 4, `z ${s.z}`);
  assert.ok(rideSpot(ways, 40, 9, -Math.PI / 2).z < -1);
  assert.equal(rideSpot(ways, 40, 9, Math.PI / 2, { blocked: (x, z) => z > 1 }).z, 0);
  assert.equal(rideSpot([], 0, 0), null);
});

test('go to: part of a name, without accents; streets, stops, landmarks, a map position', () => {
  const list = placeList({ ways: [W(1, [0, 0, 100, 0], { name: "Avenue d'Échallens" }), W(2, [0, 5, 10, 5], { name: "Avenue d'Échallens" }), W(3, [0, 9, 9, 9], { name: 'Rue de la Gare' })],
    metro: [{ name: 'Lausanne-Gare', lines: ['m2'], x: 1, z: 1 }, { name: 'Lausanne-Gare', lines: ['m2'], x: 2, z: 2 }], landmarks: [{ name: 'Gare', x: 5, z: 5 }], bounds: { xMin: -10, xMax: 200, zMin: -10, zMax: 100 } });
  assert.deepEqual(findPlaces(list, 'echall').map((p) => [p.name, p.x]), [["Avenue d'Échallens", 50]]);
  assert.deepEqual(findPlaces(list, 'gare').map((p) => p.name), ['Gare', 'Lausanne-Gare', 'Rue de la Gare']);
  assert.deepEqual(findPlaces(list, '-12.5, 30').map((p) => [p.x, p.z]), [[-12.5, 30]]);
  assert.deepEqual(findPlaces(list, 'zzz'), []);
});

test('flight: never through the ground from above, but into a tunnel and out from below', () => {
  // ground at 10 rising 1 : 2 to the east; from x = 100 a hill 8 m higher over a tunnel floor at 60
  const land = (x) => (x < 100 ? 10 + x / 2 : 68), world = { tunnelAt: (x, z, y, o) => x >= 100 && y >= 59 && y <= 65 && ((o.floor = 60), true), groundAt: (x) => ({ y: land(x) }) };
  const go = (x, y, dx, dy, n) => { for (let i = 0; i < n; i++) { const b = glide(world, x, y, 0, x + dx, y + dy, 0); x += dx; y = b; } return y; };
  assert.equal(go(0, 30, 0, -1, 60), 10.35, 'straight down');
  assert.ok(Math.abs(go(0, 12, 0.5, 0, 100) - 35.35) < 1e-9, 'level flight follows the rising street');
  assert.equal(go(90, 61.5, 0.5, 0, 40), 61.5, 'through the mouth');
  assert.equal(go(110, 61.5, 0.5, -0.1, 40), 60.35, 'over the floor inside');
  assert.equal(go(20, 5, 0, 1, 10), 15, 'who is under the ground gets out');
});
