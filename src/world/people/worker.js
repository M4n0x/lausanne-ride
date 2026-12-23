// Prepares the people off the main thread: geometry, bone table, then one texture layer per person. Owner: people agent.
import { parseAvatars, buildGeometry, clipLayout, bakeSkeleton, toHalf, SKELETONS } from './avatars.js';
import { things } from './accessories.js';
import { halve, mipChain } from './bc.js';

async function pixels(bytes) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0); bmp.close?.();
  return g.getImageData(0, 0, c.width, c.height).data;
}

self.onmessage = async ({ data: { buf, size, compress } }) => {
  try {
    const A = parseAvatars(buf);
    const { index, entries, vertices, ...attrs } = buildGeometry(A, things(A, buildGeometry(A)));
    const L = clipLayout(A), table = new Float32Array(L.width * L.height * 4);
    for (const s of SKELETONS) bakeSkeleton(A, L, s, table);
    const bones = Uint16Array.from(table, toHalf);
    self.postMessage({ type: 'model', attrs, index, entries, vertices, bones, layout: L, unit: A.unit, avatars: A.avatars.map((a) => ({ name: a.name, cls: a.cls, top: a.top, bottom: a.bottom })) },
      [index.buffer, bones.buffer, ...Object.values(attrs).map((a) => a.buffer)]);
    for (const [layer, a] of A.avatars.entries()) {
      const [c, m] = await Promise.all([pixels(A.bytes(a.color)), pixels(A.bytes(a.mask))]);
      let px = new Uint8Array(c.buffer), s = Math.sqrt(px.length / 4);
      for (let i = 0; i < px.length; i += 4) px[i + 3] = m[i];
      while (s > size) { px = halve(px, s, s); s >>= 1; }
      const mips = mipChain(px, s, compress);
      self.postMessage({ type: 'layer', layer, mips }, mips.map((x) => x.buffer));
    }
    self.postMessage({ type: 'done' });
  } catch (err) { self.postMessage({ type: 'error', error: String(err?.stack || err) }); }
};
