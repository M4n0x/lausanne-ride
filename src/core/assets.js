// Data loading that works in the browser (fetch) and in Node (fs) — the robot tester and
// unit tests run the same modules headless. Paths are relative to the data root
// (public/data/ on disk, <BASE_URL>data/ in the browser), e.g. loadJSON('terrain/meta.json').
// A path ending in `.gz` is transparently gunzipped (DecompressionStream / zlib).

const IS_NODE = typeof window === 'undefined';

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

/** Raw bytes as ArrayBuffer. */
export async function loadBinary(rel) {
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
      const res = await fetch(root + rel);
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

export async function loadText(rel) {
  return new TextDecoder().decode(await loadBinary(rel));
}

export async function loadJSON(rel) {
  return JSON.parse(await loadText(rel));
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

export const assets = { loadBinary, loadText, loadJSON, dataUrl, dataExists, setDataRoot, getDataRoot, stats: loadStats };
export default assets;
