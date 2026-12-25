#!/usr/bin/env node
// Explore and report: serves a build of the game and keeps what is reported in it (keys P, V, G, L with ?report).
//
//   node tools/explore-server.mjs [--root dist] [--port 4400] [--notes reports/notes]
//
// `--root` may be a link: after a new build a reload shows it (the browser asks for each file whether its copy still holds). The API, only for pages of this server:
//   GET    /__reports                   { build, reports: [...] }
//   POST   /__reports                   { ...report, images: { "view.jpg": base64, "drawn.jpg": base64 } }
//   GET    /__reports/12/view.jpg       (or drawn.jpg)
//   PATCH  /__reports/12                { text, kind, status, remark }
//   DELETE /__reports/12 ; POST /__reports/12/restore
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { staticHandler } from './static-server.mjs';
import { openStore } from './notes-store.mjs';
import { IMAGES, MAX } from '../src/ui/report/format.js';

const API = '/__reports', MAX_BODY = 12 * 1024 * 1024;
const fail = (status, msg) => { throw Object.assign(new Error(msg), { status }); };

/** Which build is served: <root>/build.json { "commit" }, else the name of its folder when that is a commit. */
export function buildOf(root) {
  try { return String(JSON.parse(fs.readFileSync(path.join(root, 'build.json'), 'utf8')).commit || ''); } catch { /* not written by npm run explore */ }
  try { const n = path.basename(fs.realpathSync(root)); return /^[0-9a-f]{7,40}$/.test(n) ? n : ''; } catch { return ''; }
}

function body(req) {
  return new Promise((resolve, reject) => {
    if (Number(req.headers['content-length']) > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); return; }
    const parts = [];
    let n = 0;
    req.on('data', (d) => {
      n += d.length;
      if (n > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.pause(); } else parts.push(d);
    });
    req.on('error', reject);
    req.on('end', () => {
      try { resolve(parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {}); } catch { reject(Object.assign(new Error('not JSON'), { status: 400 })); }
    });
  });
}

export async function startExploreServer({ root, port = 4400, notes }) {
  const files = staticHandler({ root, cache: 'check' }), store = openStore(notes);
  let own = [];                       // the host names this server goes by: any other one is a page from elsewhere

  async function api(req, res, rel) {
    const { host, origin } = req.headers, site = req.headers['sec-fetch-site'], write = req.method !== 'GET' && req.method !== 'HEAD';
    if (site && site !== 'same-origin' && site !== 'none') fail(403, 'only from the game itself');
    if (origin ? origin !== `http://${host}` : write) fail(403, 'only from the game itself');
    if (write && req.method !== 'DELETE' && !/^application\/json\b/.test(req.headers['content-type'] || '')) fail(415, 'send JSON');
    const json = (v, status = 200) => {
      const b = Buffer.from(JSON.stringify(v));
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      res.end(b);
    };
    const part = rel.split('/').filter(Boolean), [id, what] = part, route = `${req.method} ${part.length}`;
    if (route === 'GET 0') return json({ build: buildOf(root), reports: store.list() });
    if (route === 'POST 0') {
      const { images = {}, ...input } = await body(req), pics = {};
      for (const name of IMAGES) {
        if (images[name] === undefined) continue;
        if (typeof images[name] !== 'string' || images[name].length > MAX.image * 1.4) fail(413, 'the picture is too large');
        pics[name] = Buffer.from(images[name], 'base64');
      }
      return json(store.create(input, pics, { build: buildOf(root) }), 201);
    }
    if (route === 'GET 1') return json(store.get(id));
    if (route === 'PATCH 1') return json(store.change(id, await body(req)));
    if (route === 'DELETE 1') return json(store.remove(id));
    if (route === 'POST 2' && what === 'restore') return json(store.restore(id));
    if (route === 'GET 2') {
      const b = store.image(id, what);
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(b);
    }
    return fail(404, 'no such thing');
  }

  const server = http.createServer((req, res) => {
    const answer = (e) => {
      if (res.headersSent) { res.destroy(); return; }
      if (!e.status) console.error(e);
      const b = JSON.stringify({ error: e.status ? e.message : 'the server failed' });
      res.writeHead(e.status || 500, { 'Content-Type': 'application/json; charset=utf-8', Connection: 'close' }).end(b);
    };
    if (!own.includes(req.headers.host)) { answer(Object.assign(new Error('unknown host'), { status: 403 })); return; }
    const p = req.url.split('?')[0];
    if (p === API || p.startsWith(`${API}/`)) api(req, res, p.slice(API.length)).catch(answer);
    else files(req, res);
  });
  server.keepAliveTimeout = 30000;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  const at = server.address().port;
  own = [`127.0.0.1:${at}`, `localhost:${at}`];
  return { url: `http://127.0.0.1:${at}/`, store, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) };
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i < 0 ? d : args[i + 1]; };
  const here = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const s = await startExploreServer({ root: opt('root', path.join(here, 'dist')), port: Number(opt('port', 4400)), notes: opt('notes', path.join(here, 'reports/notes')) });
  console.log(`Explore and report: ${s.url}?report\nReports: ${s.store.dir}`);
}
