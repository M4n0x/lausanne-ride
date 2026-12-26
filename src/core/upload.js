// Texture uploads, spread over frames. Owner: perf.
// The browser copies a texture on the main thread and the driver copies it again: a 2048² image in one go is a 30 ms
// freeze (60 ms from an <img>, which is also decoded there), in strips of 4 MB it is 0.7 ms each. Everything that streams
// in after `ready` therefore shares one budget per frame, and big images go up in strips.
// A texture must not be shown before its upload is over: await uploadTexture(), then assign it.
import { RGBAFormat, UnsignedByteType } from 'three';

const FRAME_BYTES = 8.5e6;
const STRIP_BYTES = 4.2e6;

let left = FRAME_BYTES, ticking = false;
const waiting = [[], []];
const nextFrame = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 0));

let driverBusy = () => false, waited = 0;
/** main.js: while the driver makes a shader (core/warm.js) an upload would only stand in its queue, and the page with it. */
export function waitForDriver(fn) { driverBusy = fn; }

function tick() {
  if (driverBusy() && ++waited < 10) { nextFrame(tick); return; }
  waited = 0;
  left = FRAME_BYTES;
  for (const list of waiting) {
    while (list.length && (left === FRAME_BYTES || list[0].bytes <= left)) { const w = list.shift(); left -= w.bytes; w.go(); }
  }
  ticking = waiting.some((l) => l.length);
  if (ticking) nextFrame(tick);
}

/** Resolves in a frame that has room for `bytes` more. `first`: before everything that did not ask for that. */
export function turn(bytes, { first = false } = {}) {
  return new Promise((go) => {
    waiting[first ? 0 : 1].push({ bytes, go });
    if (!ticking) { ticking = true; nextFrame(tick); }
  });
}

export const bytesOf = (t) => { const i = t?.image; return i ? i.data?.byteLength ?? (i.width || 1) * (i.height || 1) * (i.depth || 1) * 4 : 0; };

/** Is the current version of this texture on the GPU? */
export const isUploaded = (renderer, t) => renderer.properties.get(t).__version === t.version;

const canStrip = (t) => t.isTexture && !t.isCubeTexture && !t.isCompressedTexture && !t.isDataArrayTexture && !t.isData3DTexture && !t.isDataTexture
  && !t.mipmaps?.length && !t.premultiplyAlpha && t.format === RGBAFormat && t.type === UnsignedByteType && t.image?.width && t.source?.dataReady !== undefined;

/** The pixels of an <img>, decoded off the main thread (createImageBitmap(img) would decode it on it). null: use the <img>. */
async function decoded(t) {
  try {
    const res = await fetch(t.image.currentSrc || t.image.src);
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob(), { imageOrientation: t.flipY ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  } catch { return null; }
}

/** Upload one texture within the budget. Falls back to a single upload (in a frame of its own) where strips don't work. */
export async function uploadTexture(renderer, t, opts) {
  if (!renderer?.initTexture || !t?.image || isUploaded(renderer, t)) return t;
  const bytes = bytesOf(t), img = t.image, version = t.version;
  const element = typeof HTMLImageElement !== 'undefined' && img instanceof HTMLImageElement;
  const copy = element && canStrip(t) ? await decoded(t) : null;
  if (isUploaded(renderer, t)) { copy?.close(); return t; } // drawn meanwhile
  if (!canStrip(t) || (element && !copy) || (!copy && bytes <= STRIP_BYTES)) {
    await turn(bytes, opts);
    if (!isUploaded(renderer, t)) renderer.initTexture(t);
    return t;
  }
  const gl = renderer.getContext(), { width: w, height: h } = img, src = copy ?? img;
  const rows = Math.max(1, Math.floor(STRIP_BYTES / 4 / w));
  // storage only (three.js skips the pixels of a source that is not ready), then the strips
  await turn(0, opts);
  t.source.dataReady = false;
  try { renderer.initTexture(t); } finally { t.source.dataReady = true; }
  const tex = renderer.properties.get(t).__webglTexture;
  const pixels = { [gl.UNPACK_FLIP_Y_WEBGL]: !copy && t.flipY, [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL]: false, [gl.UNPACK_ALIGNMENT]: 4, [gl.UNPACK_COLORSPACE_CONVERSION_WEBGL]: gl.NONE };
  for (let y = 0; y < h; y += rows) {
    const n = Math.min(rows, h - y);
    await turn(w * n * 4, opts);
    const keep = Object.keys(pixels).map((k) => [+k, gl.getParameter(+k)]);
    for (const k in pixels) gl.pixelStorei(+k, pixels[k]);
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); // counted after the flip
    renderer.state.bindTexture(gl.TEXTURE_2D, tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, n, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (y + n >= h && t.generateMipmaps) gl.generateMipmap(gl.TEXTURE_2D);
    renderer.state.unbindTexture();
    gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    for (const [k, v] of keep) gl.pixelStorei(k, v);
  }
  copy?.close();
  if (t.version !== version) renderer.initTexture(t); // redrawn meanwhile
  return t;
}

/** A second texture on the same image (other repeat or uv channel). clone() alone would upload the image once more. */
export function shareImage(t) {
  const { version } = t.source, c = t.clone();
  c.source.version = version;
  return c;
}

/**
 * Upload a DataArrayTexture layer by layer (all layers in one go: a 70-150 ms freeze), then build its mips, once (three.js would build the whole
 * chain anew after every layer), and drop its pixels: the GPU has them.
 */
export async function uploadLayers(renderer, texture) {
  if (!renderer?.initTexture) return texture;
  const { width, height, depth } = texture.image;
  texture.mipmapsAutoUpdate = false;
  for (let k = 0; k < depth; k++) {
    await turn(width * height * 4, { first: true });
    texture.addLayerUpdate(k);
    texture.needsUpdate = true;
    renderer.initTexture(texture);
  }
  buildMips(renderer, texture);
  texture.image.data = null;
  return texture;
}

/** The mip chain of an array whose `mipmapsAutoUpdate` is off, once all its layers are there. */
export function buildMips(renderer, texture) {
  const handle = texture.generateMipmaps && renderer.properties.get(texture).__webglTexture;
  if (!handle) return;
  const gl = renderer.getContext();
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, handle);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}
