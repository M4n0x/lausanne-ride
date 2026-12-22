// Node-safe loader for this layer's pre-gzipped data files.
// Why not plain assets.loadBinary('x.gz')? The Vite dev server serves *.gz files with
// `Content-Encoding: gzip`, so the browser has already inflated the body and the second gunzip in
// assets.js fails ("Failed to fetch"). GitHub Pages serves the raw gzip bytes. So in the browser we
// fetch ourselves and gunzip only if the gzip magic is still there; Node uses assets.loadBinary.

const IS_NODE = typeof window === 'undefined';

export async function loadMaybeGz(assets, rel) {
  if (IS_NODE) return assets.loadBinary(rel);
  if (assets.getDataRoot) await assets.getDataRoot();
  const t0 = performance.now();
  const res = await fetch(assets.dataUrl(rel));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${rel}`);
  let buf = await res.arrayBuffer();
  const st = assets.stats;
  if (st) {
    st.requests++;
    st.bytes += Number(res.headers.get('content-length')) || buf.byteLength;
    st.log?.push({ rel, bytes: buf.byteLength, ms: Math.round(performance.now() - t0) });
  }
  const u8 = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (u8[0] === 0x1f && u8[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    buf = await new Response(stream).arrayBuffer();
  }
  return buf;
}
