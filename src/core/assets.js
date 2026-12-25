// Data loading that works in the browser (fetch) and in Node (fs) — the robot tester and
// unit tests run the same modules headless. Paths are relative to the data root
// (public/data/ on disk, <BASE_URL>data/ in the browser), e.g. loadJSON('terrain/meta.json').
// A path ending in `.gz` is transparently gunzipped (DecompressionStream / zlib).

const IS_NODE = typeof window === 'undefined' && typeof WorkerGlobalScope === 'undefined'; // (a browser's worker has no window either)

let dataRoot = null;
export const loadStats = { requests: 0, bytes: 0, failed: 0, log: [] };

function browserRoot() {
  const base = (import.meta.env && import.meta.env.BASE_URL) || './';
  return base.endsWith('/') ? `${base}data/` : `${base}/data/`;
}

async function nodeRoot() {
  const pathMod = 'node:path';
  const urlMod = 'node:url';
  const { resolve, dirname } = await import(/* @vite-ignore */ pathMod);
  const { fileURLToPath } = await import(/* @vite-ignore */ urlMod);
  return resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'data') + '/';
}

/** Override the data root (absolute dir in Node, URL prefix in the browser). */
export function setDataRoot(root) {
  dataRoot = root.endsWith('/') ? root : `${root}/`;
}

export async function getDataRoot() {
  if (!dataRoot) dataRoot = IS_NODE ? await nodeRoot() : browserRoot();
  return dataRoot;
}

/** Absolute URL for a data path (browser only) — use for TextureLoader / ImageBitmapLoader / GLTFLoader. */
export function dataUrl(rel) {
  return (dataRoot || browserRoot()) + rel;
}

async function gunzip(buf) {
  if (IS_NODE) {
    const zlibMod = 'node:zlib';
    const { gunzipSync } = await import(/* @vite-ignore */ zlibMod);
    const out = gunzipSync(new Uint8Array(buf));
    return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength);
  }
  const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

// ---- per-path request cache (dedupe)
// Several modules load the same file (a layer and its colliders, the HUD and a layer, a prefetch at boot
// and the layer that later consumes it). One network request per path: the first call starts it, every
// caller gets its own copy of the (gunzipped) bytes. In the browser finished entries stay during boot (so a
// prefetch can finish before its consumer asks); main.js calls clearCache() + keepRequests(false) at ready,
// after which only in-flight requests are shared. In Node only in-flight requests are shared (files may
// change on disk between test runs). A failed request is dropped from the cache so a later call retries.
const cache = new Map(); // rel -> Promise<ArrayBuffer>
let keep = !IS_NODE;

async function fetchBytes(rel, { priority } = {}) {
  const root = await getDataRoot();
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  let buf;
  try {
    if (IS_NODE) {
      const fsMod = 'node:fs/promises';
      const { readFile } = await import(/* @vite-ignore */ fsMod);
      const b = await readFile(root + rel);
      buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    } else {
      // index.html may have started this request before any module loaded (window.__caPreload).
      const early = globalThis.__caPreload?.[rel];
      if (early) delete globalThis.__caPreload[rel];
      let res = early ? await early.catch(() => null) : null;
      if (!res || !res.ok || res.bodyUsed) res = await fetch(root + rel, priority ? { priority } : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
      buf = await res.arrayBuffer();
    }
  } catch (err) {
    loadStats.failed++;
    throw err;
  }
  loadStats.requests++;
  loadStats.bytes += buf.byteLength;
  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  loadStats.log.push({ rel, bytes: buf.byteLength, ms: Math.round(t1 - t0) });
  // Servers may already have decoded it (Vite dev sends .gz with Content-Encoding: gzip): check the magic bytes.
  if (rel.endsWith('.gz') && buf.byteLength >= 2) {
    const m = new Uint8Array(buf, 0, 2);
    if (m[0] === 0x1f && m[1] === 0x8b) return gunzip(buf);
  }
  return buf;
}

function cachedBytes(rel, opts) {
  let p = cache.get(rel);
  if (!p) {
    p = fetchBytes(rel, opts);
    cache.set(rel, p);
    const drop = () => { if (cache.get(rel) === p) cache.delete(rel); };
    p.then(() => { if (!keep) drop(); }, drop);
  }
  return p;
}

/** Raw bytes as ArrayBuffer (gunzipped if the path ends in .gz). Each caller gets its own copy.
 *  opts.priority: 'high' | 'low' | 'auto' (fetch priority hint, browser only). */
export async function loadBinary(rel, opts) {
  const buf = await cachedBytes(rel, opts);
  return buf.slice(0);
}

/** Start loading a file into the request cache without consuming it (errors are swallowed here and
 *  surface again when a consumer calls loadBinary/loadJSON). Returns a promise of true/false. */
export function prefetch(rel, opts) {
  return cachedBytes(rel, opts).then(() => true, () => false);
}

/** True if a request for `rel` is cached (in flight or done). */
export function isCached(rel) {
  return cache.has(rel);
}

/** Keep finished requests in the cache (true during boot in the browser) or only share in-flight ones. */
export function keepRequests(on) {
  keep = !!on;
}

/** Drop cached bytes (everything, or one path). */
export function clearCache(rel) {
  if (rel === undefined) cache.clear();
  else cache.delete(rel);
}

export async function loadText(rel, opts) {
  return new TextDecoder().decode(await cachedBytes(rel, opts)); // decoding doesn't touch the shared bytes
}

export async function loadJSON(rel, opts) {
  return JSON.parse(await loadText(rel, opts)); // parsed per call: callers may mutate their object
}

/** true if a data file exists (HEAD in browser, stat in Node). */
export async function dataExists(rel) {
  const root = await getDataRoot();
  try {
    if (IS_NODE) {
      const fsMod = 'node:fs/promises';
      const { stat } = await import(/* @vite-ignore */ fsMod);
      await stat(root + rel);
      return true;
    }
    const res = await fetch(root + rel, { method: 'HEAD' });
    return res.ok;
  } catch {
    return false;
  }
}

export const assets = { loadBinary, loadText, loadJSON, dataUrl, dataExists, setDataRoot, getDataRoot, prefetch, isCached, clearCache, keepRequests, stats: loadStats };
export default assets;
