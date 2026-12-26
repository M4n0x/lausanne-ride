// Unpacks the rider off the main thread: geometry, then both textures with their mip chains. Owner: people agent.
import { parseRider } from './data.js';
import { mipChain } from '../../world/people/bc.js';

async function pixels(bytes) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0); bmp.close?.();
  const d = g.getImageData(0, 0, c.width, c.height).data;
  return new Uint8Array(d.buffer);
}

self.onmessage = async ({ data: { buf, compress } }) => {
  try {
    const R = parseRider(buf);
    const [c, n] = await Promise.all([pixels(R.images.color), pixels(R.images.normal)]);
    // normals as two channels (y in green, x in alpha): both keep their own block endpoints in BC3
    for (let i = 0; i < n.length; i += 4) { n[i + 3] = n[i]; n[i] = n[i + 2] = 0; }
    const color = mipChain(c, Math.sqrt(c.length / 4), compress), normal = mipChain(n, Math.sqrt(n.length / 4), compress);
    const model = { rest: R.rest, bind: R.bind, body: R.body, pack: R.pack, helmet: R.helmet };
    const move = [...color, ...normal].map((x) => x.buffer);
    for (const k of ['body', 'pack', 'helmet']) { move.push(R[k].index.buffer); for (const [a] of Object.values(R[k].attributes)) move.push(a.buffer); }
    move.push(R.body.own.index.buffer, R.body.own.skinIndex.buffer);
    self.postMessage({ model, color, normal }, move);
  } catch (err) { self.postMessage({ error: String(err?.stack || err) }); }
};
