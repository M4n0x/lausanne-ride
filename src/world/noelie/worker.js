// Unpacks Noélie off the main thread: geometry, then all five textures with mip chains (BC3 when available).
// Scales textures down to `maxSize` (e.g. 1024 on low quality) before mip generation to reduce GPU memory.
import { parseNoelie } from './data.js';
import { mipChain } from '../people/bc.js';

async function pixels(bytes, maxSize) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const w = maxSize && bmp.width > maxSize ? maxSize : bmp.width;
  const h = maxSize && bmp.height > maxSize ? maxSize : bmp.height;
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h); bmp.close?.();
  return new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
}

self.onmessage = async ({ data: { buf, compress, maxSize = 2048 } }) => {
  try {
    const N = parseNoelie(buf);
    const [bc, bn, cc, cn, la] = await Promise.all([
      pixels(N.images.bodyColor, maxSize), pixels(N.images.bodyNormal, maxSize),
      pixels(N.images.costumeColor, maxSize), pixels(N.images.costumeNormal, maxSize),
      pixels(N.images.lashes, Math.min(512, maxSize)),
    ]);
    // Body normal: x in alpha, y in green (BC3 keeps independent alpha endpoints)
    for (let i = 0; i < bn.length; i += 4) { bn[i + 3] = bn[i]; bn[i] = bn[i + 2] = 0; }
    // Costume normal+roughness: normal.x in alpha, normal.y in green, roughness in blue
    for (let i = 0; i < cn.length; i += 4) { cn[i + 3] = cn[i]; cn[i] = 0; }

    const bodyColor = mipChain(bc, Math.sqrt(bc.length / 4), compress);
    const bodyNormal = mipChain(bn, Math.sqrt(bn.length / 4), compress);
    const costumeColor = mipChain(cc, Math.sqrt(cc.length / 4), compress);
    const costumeNormal = mipChain(cn, Math.sqrt(cn.length / 4), compress);
    const lashes = mipChain(la, Math.sqrt(la.length / 4), compress);

    const model = { rest: N.rest, body: N.body, costume: N.costume, lashes: N.lashes };
    const move = [...bodyColor, ...bodyNormal, ...costumeColor, ...costumeNormal, ...lashes].map((x) => x.buffer);
    for (const k of ['body', 'costume', 'lashes']) {
      move.push(N[k].index.buffer);
      for (const [a] of Object.values(N[k].attributes)) move.push(a.buffer);
    }
    self.postMessage({ model, bodyColor, bodyNormal, costumeColor, costumeNormal, lashes }, move);
  } catch (err) {
    self.postMessage({ error: String(err?.stack || err) });
  }
};
