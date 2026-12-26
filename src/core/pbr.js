// Shared loader for PBR texture sets (Wave 5, realism). Owner: orchestrator; layers only add sets.
//
// Layout: public/data/materials/<set>/
//   albedo.webp  sRGB base colour (no baked lighting)
//   normal.webp  tangent-space normal map, OpenGL convention (+Y up)            (optional)
//   orm.webp     R = ambient occlusion, G = roughness, B = metalness (glTF)    (optional)
//   source.json  { "name", "source", "url", "license": "CC0-1.0", "author"?,
//                  "maps": ["albedo", "normal", "orm"] }  (required; "maps" lists the files present)
// Sets are CC0 (ambientCG, Poly Haven, ...) or made by us. Keep each map ≤ 1024 px (512 px for small
// or far-only surfaces) and each set ≤ 1.2 MB. Never block `ready` on a set: render with flat colours
// first and swap the maps in when the promise resolves (the boot download stays small).
//
//   pbrMaps(ctx, material, 'asphalt-worn', { repeat: [0.25, 0.25] });   // neutral maps now, the set when it is there
//   const imgs = await loadPbrImages('cobbles-old');   // ImageBitmaps, e.g. for a DataArrayTexture
//
// Textures are cached per set and shared by every caller: clone() one before changing repeat/offset.
// In Node (tests, robot) both functions resolve to null.
import * as THREE from 'three';
import { loadBinary } from './assets.js';
import { uploadTexture, shareImage } from './upload.js';

const IS_NODE = typeof window === 'undefined';
const imageCache = new Map(); // set -> Promise<{albedo, normal, orm, source}>
const textureCache = new Map(); // set -> Promise<{maps, source}>

// Nothing here is needed for the first frame (every set swaps in later), but the landmark layers ask while they are
// built, and their ~3 MB then queue in front of the building data. So requests wait until main.js opens the gate.
let openGate;
const gate = IS_NODE ? null : new Promise((r) => { openGate = r; });
/**
 * main.js, right after `ready`. During the opening flight the landmarks fill the picture and go first; on the bike
 * it is the street: the texture arrays of roads, ground and façades (loadPbrImages) first, the landmarks after them.
 */
export function startPbrLoads({ streetFirst = false, renderer = null } = {}) { gpu = renderer; openGate?.({ streetFirst, t: performance.now() }); }
let gpu = null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const street = new Set(); // image requests of the texture arrays still under way
async function landmarkGate() {
  const { streetFirst, t } = await gate;
  if (!streetFirst) return;
  await sleep(1100); // the street layers ask in the first second
  while (street.size && performance.now() - t < 6000) await sleep(50);
}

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

const once = (cache, key, make) => { let p = cache.get(key); if (!p) cache.set(key, p = make()); return p; };
const FILES = ['albedo', 'normal', 'orm'];
/** The pictures `files` of a set, each loaded once and only when somebody asks for it. */
function fetchImages(set, open, files = FILES) {
  const dir = `materials/${set}/`;
  // source.json first: its "maps" list says which files exist, so optional maps never 404
  const source = once(imageCache, set, () => open.then(() => loadBinary(`${dir}source.json`)).then((b) => JSON.parse(new TextDecoder().decode(b))).catch(() => null));
  const image = (file) => once(imageCache, dir + file, () => source.then((s) => {
    // "maps": ["albedo", "normal"] or { albedo: <source map>, ... }; no list = all three
    const maps = s?.maps, has = Array.isArray(maps) ? maps.includes(file) : maps && typeof maps === 'object' ? file in maps : true;
    return has || file === 'albedo' ? bitmap(`${dir}${file}.webp`, file === 'albedo') : null;
  }));
  return Promise.all([source, ...FILES.map((f) => (files.includes(f) ? image(f) : null))]).then(([source, albedo, normal, orm]) => (albedo ? { albedo, normal, orm, source } : null));
}

/** → Promise<{ albedo, normal, orm, source } | null> (ImageBitmaps flipped for WebGL; missing maps are null). */
export function loadPbrImages(set) {
  if (IS_NODE) return Promise.resolve(null);
  const p = fetchImages(set, gate);
  street.add(p);
  p.finally(() => street.delete(p));
  return p;
}

/**
 * → Promise<{ maps: { map, normalMap?, roughnessMap?, metalnessMap?, aoMap? }, source } | null>
 * `maps` can be assigned straight onto a MeshStandardMaterial (aoMap needs a uv1 attribute; drop it otherwise).
 * `slots`: the maps it is for; the pictures of the others are neither loaded nor sent to the GPU.
 */
export function loadPbrSet(ctx, set, { repeat = [1, 1], slots = PBR_SLOTS } = {}) {
  if (IS_NODE) return Promise.resolve(null);
  const files = ['albedo'];
  if (slots.includes('normalMap')) files.push('normal');
  if (slots.some((s) => s === 'roughnessMap' || s === 'metalnessMap' || s === 'aoMap')) files.push('orm');
  const p = once(textureCache, `${set}:${files}`, () => landmarkGate().then(() => fetchImages(set, gate, files)).then(async (imgs) => {
    if (!imgs) return null;
    const renderer = ctx?.renderer ?? gpu;
    const texture = (file) => imgs[file] && once(textureCache, `${set}/${file}`, async () => {
      const t = new THREE.Texture(imgs[file]);
      t.flipY = false; // ImageBitmaps are flipped at decode time
      t.colorSpace = file === 'albedo' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() || 4);
      t.generateMipmaps = true;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.needsUpdate = true;
      if (renderer) await uploadTexture(renderer, t); // before a material shows it
      return t;
    });
    const maps = { map: await texture('albedo') }, normalMap = await texture('normal'), orm = await texture('orm');
    if (normalMap) maps.normalMap = normalMap;
    if (orm) Object.assign(maps, { roughnessMap: orm, metalnessMap: orm, aoMap: orm });
    return { maps, source: imgs.source };
  }));
  return p.then((r) => {
    if (!r) return null;
    if (repeat[0] === 1 && repeat[1] === 1) return r;
    const maps = {};
    for (const [k, t] of Object.entries(r.maps)) {
      const c = maps[k] ?? Object.values(maps).find((m) => m.source === t.source) ?? shareImage(t);
      c.repeat.set(repeat[0], repeat[1]);
      maps[k] = c;
    }
    return { maps, source: r.source };
  });
}

// ------------------------------------------------------------------ neutral maps
// A material that gets its first map after start-up needs another shader program, and linking one while drawing freezes
// the game for 20-150 ms. So it wears 1×1 maps that change nothing (white, flat normal, factor 1) from the beginning,
// and only the images change later. The maps, and their uv channels, must be the same set before and after.
const neutral = new Map();
export function neutralMap(slot, channel = 0) {
  const kind = slot === 'map' ? 'white' : slot === 'normalMap' ? 'flat' : 'one';
  const key = `${kind}${channel}`;
  let t = neutral.get(key);
  if (!t) {
    t = new THREE.DataTexture(new Uint8Array(kind === 'flat' ? [128, 128, 255, 255] : [255, 255, 255, 255]), 1, 1);
    t.name = `neutral:${key}`;
    t.colorSpace = kind === 'white' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.channel = channel;
    t.needsUpdate = true;
    neutral.set(key, t);
  }
  return t;
}
export const PBR_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap'];

/**
 * Give `material` neutral maps now and the images of `set` once they are loaded. No `needsUpdate`, no new program.
 *   slots    which maps the material uses (default: all five; aoMap needs its uv attribute)
 *   channel  uv channel per slot, e.g. { aoMap: 1 }
 *   start    false: only prepare the material; call the returned function to load
 *   apply(r) after the maps are in (roughness, colour); return false to refuse them (material disposed)
 */
export function pbrMaps(ctx, material, set, { repeat, slots = PBR_SLOTS, channel = {}, start = true, apply } = {}) {
  for (const k of slots) material[k] = neutralMap(k, channel[k] ?? 0);
  const load = () => loadPbrSet(ctx, set, { repeat, slots }).then((r) => {
    if (!r || material.userData.disposed) return null;
    const own = new Map();
    for (const k of slots) {
      let t = r.maps[k];
      if (!t) continue; // the neutral map stays
      if ((channel[k] ?? 0) !== t.channel) {
        const c = own.get(`${t.uuid}${channel[k]}`) ?? shareImage(t);
        c.channel = channel[k] ?? 0;
        own.set(`${t.uuid}${channel[k]}`, c);
        t = c;
      }
      material[k] = t;
    }
    apply?.({ ...r, own: [...own.values()] });
    return r;
  }).catch((e) => { console.warn(`[pbr] set ${set} for ${material.name || material.type}`, e?.message || e); return null; });
  return start ? load() : load;
}
