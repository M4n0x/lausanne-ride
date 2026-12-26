// PBR sets as two texture arrays instead of three: albedo (sRGB) with the roughness in its alpha, normal with the ambient occlusion in its alpha. The metal
// channel is nobody's: ground, plaster and stone have none. A third less to read for every pixel and to keep on the GPU (the streets are packed much alike).
import { uploadLayers } from './upload.js';

/** Channel `from` of one RGBA picture into the alpha of another of the same size. */
export function intoAlpha(target, source, from) {
  for (let i = 0; i < target.length; i += 4) target[i + 3] = source[i + from];
  return target;
}

/** `imgs`: what loadPbrImages gave, one per layer. One picture per frame, so the game keeps running. → { albedo, normal } */
export async function pbrArrays({ THREE, renderer }, imgs) {
  const aniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
  const frame = () => new Promise((r) => (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));
  const build = async (key, channel, colorSpace) => {
    const w = imgs[0][key].width, h = imgs[0][key].height, size = w * h * 4, data = new Uint8Array(size * imgs.length);
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = cv.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' });
    // row 0 of getImageData = top of the (already flipped) bitmap = texture row v = 0, like pbr.js
    const pixels = (img) => { g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; };
    for (let k = 0; k < imgs.length; k++) {
      const layer = data.subarray(size * k, size * (k + 1));
      layer.set(pixels(imgs[k][key]));
      await frame();
      intoAlpha(layer, pixels(imgs[k].orm), channel);
      await frame();
    }
    const t = new THREE.DataArrayTexture(data, w, h, imgs.length);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = colorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
    return uploadLayers(renderer, t);
  };
  return { albedo: await build('albedo', 1, THREE.SRGBColorSpace), normal: await build('normal', 0, THREE.NoColorSpace) };
}
