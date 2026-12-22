// Shared loader for PBR texture sets (Wave 5, realism). Owner: orchestrator; layers only add sets.
//
// Layout: public/data/materials/<set>/
//   albedo.webp  sRGB base colour (no baked lighting)
//   normal.webp  tangent-space normal map, OpenGL convention (+Y up)            (optional)
//   orm.webp     R = ambient occlusion, G = roughness, B = metalness (glTF)    (optional)
//   source.json  { "name", "source", "url", "license": "CC0-1.0", "author"? }  (required)
// Sets are CC0 (ambientCG, Poly Haven, ...) or made by us. Keep each map ≤ 1024 px (512 px for small
// or far-only surfaces) and each set ≤ 1.2 MB. Never block `ready` on a set: render with flat colours
// first and swap the maps in when the promise resolves (the boot download stays small).
//
//   const set = await loadPbrSet(ctx, 'asphalt-worn', { repeat: [0.25, 0.25] });
//   if (set) Object.assign(material, set.maps), material.needsUpdate = true;
//   const imgs = await loadPbrImages('cobbles-old');   // ImageBitmaps, e.g. for a DataArrayTexture
//
// Textures are cached per set and shared by every caller: clone() one before changing repeat/offset.
// In Node (tests, robot) both functions resolve to null.
import { loadBinary } from './assets.js';

const IS_NODE = typeof window === 'undefined';
const imageCache = new Map(); // set -> Promise<{albedo, normal, orm, source}>
const textureCache = new Map(); // set -> Promise<{maps, source}>

async function bitmap(rel, colour) {
  try {
    const buf = await loadBinary(rel, { priority: 'low' });
    // colour maps: browser colour management off too, so the bytes reach the GPU as authored
    return await createImageBitmap(new Blob([buf], { type: 'image/webp' }), {
      imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none',
    });
  } catch (e) {
    if (colour) console.warn(`[pbr] ${rel}`, e?.message || e);
    return null;
  }
}

/** → Promise<{ albedo, normal, orm, source } | null> (ImageBitmaps flipped for WebGL; missing maps are null). */
export function loadPbrImages(set) {
  if (IS_NODE) return Promise.resolve(null);
  let p = imageCache.get(set);
  if (!p) {
    const dir = `materials/${set}/`;
    p = Promise.all([
      bitmap(`${dir}albedo.webp`, true),
      bitmap(`${dir}normal.webp`, false),
      bitmap(`${dir}orm.webp`, false),
      loadBinary(`${dir}source.json`).then((b) => JSON.parse(new TextDecoder().decode(b))).catch(() => null),
    ]).then(([albedo, normal, orm, source]) => (albedo ? { albedo, normal, orm, source } : null));
    imageCache.set(set, p);
  }
  return p;
}

/**
 * → Promise<{ maps: { map, normalMap?, roughnessMap?, metalnessMap?, aoMap? }, source } | null>
 * `maps` can be assigned straight onto a MeshStandardMaterial (aoMap needs a uv1 attribute; drop it otherwise).
 */
export function loadPbrSet(ctx, set, { repeat = [1, 1], anisotropy } = {}) {
  if (IS_NODE) return Promise.resolve(null);
  let p = textureCache.get(set);
  if (!p) {
    p = loadPbrImages(set).then((imgs) => {
      if (!imgs) return null;
      const { THREE, renderer } = ctx;
      const aniso = anisotropy ?? Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
      const tex = (img, srgb) => {
        if (!img) return null;
        const t = new THREE.Texture(img);
        t.flipY = false; // ImageBitmaps are flipped at decode time
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = aniso;
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.needsUpdate = true;
        return t;
      };
      const map = tex(imgs.albedo, true);
      const normalMap = tex(imgs.normal, false);
      const orm = tex(imgs.orm, false);
      const maps = { map };
      if (normalMap) maps.normalMap = normalMap;
      if (orm) Object.assign(maps, { roughnessMap: orm, metalnessMap: orm, aoMap: orm });
      return { maps, source: imgs.source };
    });
    textureCache.set(set, p);
  }
  return p.then((r) => {
    if (!r) return null;
    if (repeat[0] === 1 && repeat[1] === 1) return r;
    const maps = {};
    for (const [k, t] of Object.entries(r.maps)) {
      const c = maps[k] ?? Object.values(maps).find((m) => m.source === t.source) ?? t.clone();
      c.repeat.set(repeat[0], repeat[1]);
      maps[k] = c;
    }
    return { maps, source: r.source };
  });
}
