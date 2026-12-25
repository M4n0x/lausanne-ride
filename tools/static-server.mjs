#!/usr/bin/env node
// Static file server that behaves like GitHub Pages, for load-time benchmarks (tools/bench-load.mjs).
//
//   node tools/static-server.mjs --root /tmp/perf-dist --port 4180 [--cache cold|gh|check] [--log]
//
// GitHub Pages behaviour reproduced:
//   - gzip (Content-Encoding) on the fly for text types only: html, js/mjs, css, json, svg, txt, xml, map
//     (only when the client sends Accept-Encoding: gzip). Compressed copies are memoised in memory.
//   - binaries (.bin, .gz, .webp, .png, .jpg, .glb, .wasm, ...) are sent as-is. A pre-gzipped `x.bin.gz`
//     goes out as application/gzip with NO Content-Encoding, so the page receives the gzip bytes and
//     gunzips them itself (src/core/assets.js), exactly like on Pages.
//   - Content-Type from the extension; directory -> index.html; 404 otherwise.
// Caching:
//   --cache cold (default): Cache-Control: no-store, no validators -> every run is really cold.
//   --cache gh:             Cache-Control: max-age=600 + Last-Modified/ETag (304s), like Pages, for warm runs.
//   --cache check:          the browser keeps its copy but asks each time (tools/explore-server.mjs: a new build shows after a
//                           reload, and only what changed is read again). Files with a hash in their name are kept for good.
// Programmatic: import { startStaticServer } from './static-server.mjs'; const s = await startStaticServer({ root, port }); s.close();
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.gz': 'application/gzip',
  '.bin': 'application/octet-stream',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
};
const HASHED = /[\\/]assets[\\/].+-[\w-]{8}\.\w+$/; // Vite: another content has another name
// Extensions GitHub Pages compresses (text types). Everything else is served verbatim.
const GZIP_EXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.map', '.svg', '.txt', '.xml', '.gltf']);

/** The request handler alone, for a server that answers more than files (tools/explore-server.mjs). `root` may be a link that is moved later. */
export function staticHandler({ root, cache = 'cold', log = false }) {
  const absRoot = path.resolve(root);
  if (!fs.existsSync(absRoot)) throw new Error(`root not found: ${absRoot}`);
  const gzCache = new Map(); // abs path -> { stamp, buf }

  return (req, res) => {
    const t0 = Date.now();
    let status = 200;
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') { status = 405; res.writeHead(405).end(); return; }
      let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      let file = path.join(absRoot, rel);
      if (file !== absRoot && !file.startsWith(absRoot + path.sep)) { status = 403; res.writeHead(403).end(); return; }
      let st = fs.statSync(file, { throwIfNoEntry: false });
      if (st?.isDirectory()) { file = path.join(file, 'index.html'); st = fs.statSync(file, { throwIfNoEntry: false }); }
      if (!st || !st.isFile()) { status = 404; res.writeHead(404, { 'Content-Type': 'text/plain' }).end('404'); return; }

      const ext = path.extname(file).toLowerCase();
      const headers = {
        'Content-Type': TYPES[ext] || 'application/octet-stream',
        'Access-Control-Allow-Origin': '*',
      };
      if (cache === 'gh' || cache === 'check') {
        const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
        headers['Cache-Control'] = cache === 'gh' ? 'max-age=600' : HASHED.test(file) ? 'max-age=31536000, immutable' : 'no-cache';
        headers['Last-Modified'] = st.mtime.toUTCString();
        headers.ETag = etag;
        if (req.headers['if-none-match'] === etag) { status = 304; res.writeHead(304, headers).end(); return; }
      } else {
        headers['Cache-Control'] = 'no-store';
      }

      const acceptsGzip = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
      let body;
      if (GZIP_EXT.has(ext)) {
        headers.Vary = 'Accept-Encoding';
        if (acceptsGzip) {
          let c = gzCache.get(file);
          const stamp = `${st.mtimeMs}:${st.size}:${st.ino}`;
          if (c?.stamp !== stamp) {
            c = { stamp, buf: zlib.gzipSync(fs.readFileSync(file), { level: 6 }) };
            gzCache.set(file, c);
          }
          body = c.buf;
          headers['Content-Encoding'] = 'gzip';
        }
      }
      if (!body) body = fs.readFileSync(file);
      headers['Content-Length'] = body.length;
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (err) {
      status = 500;
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end(String(err));
    } finally {
      if (log) console.log(`${status} ${req.method} ${req.url} ${Date.now() - t0}ms`);
    }
  };
}

export async function startStaticServer({ root, port = 4180, host = '127.0.0.1', cache = 'cold', log = false } = {}) {
  const server = http.createServer(staticHandler({ root, cache, log }));
  server.keepAliveTimeout = 30000;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, resolve); });
  return {
    url: `http://${host}:${port}/`,
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
  };
}

// CLI
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(`--${n}`); if (i < 0) return d; const v = args[i + 1]; return v === undefined || v.startsWith('--') ? true : v; };
  const s = await startStaticServer({
    root: opt('root', 'dist'), port: Number(opt('port', 4180)), cache: opt('cache', 'cold'), log: !!opt('log', false),
  });
  console.log(`static server (GitHub Pages-like) on ${s.url}  root=${path.resolve(opt('root', 'dist'))}`);
}
