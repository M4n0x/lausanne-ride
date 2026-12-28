// Boot-time preloading (perf). Owner: perf (boot order & streaming).
//
// The load is network-bound, so the goal is a full pipe from the first byte: every request the first
// frame needs starts at boot instead of after the heightfield (or after the module that needs it has
// been fetched and parsed). Nothing here changes what is loaded, only when:
//   - data loaded through assets.loadBinary/loadJSON is prefetched into the assets request cache
//     (the layer's own call later gets the same request);
//   - data a layer fetches itself (fetch(dataUrl(...))) gets a <link rel=preload as=fetch>, which the
//     browser hands to that fetch();
//   - file names that live in a meta file (terrain, water, horizon) are read from it, so renamed data
//     never makes us download a file nobody uses.
// index.html starts terrain/meta.json -> height file even before this module runs (window.__caPreload,
// consumed by assets.js).
//
// Keep the lists in sync with the layers' loaders (a stale entry only costs a wasted request).
import { prefetch, loadJSON, dataUrl } from './assets.js';
import { heightFile } from './heightfield.js';

// Two phases. The heightfield gates every layer's build, so it gets the pipe (almost) to itself first:
// phase 1 = heights + small files (< ~0.25 MB). Phase 2 (main.js calls it once the heights are in) = the
// big files, so layers build their geometry while those download instead of all at the very end.

/** Files loaded through `assets` (deduped by its cache), per layer/collider name. */
const ASSET_FILES_1 = {
  roads: ['roads/render.json', 'roads/bridges.json'],
  trees: ['trees/trees.bin.gz', 'trees/pits.bin.gz'],
  buildings: ['buildings/roofways.json'], // colliders, after footprints (tiny: saves a round trip at the end)
  docks: ['docks/docks.json'],
  props: ['props/props.json'],
  venues: ['venues/venues.json'],
  walls: ['walls/walls.pack.json.gz', 'walls/fronts.json.gz', 'stairs/stairs.json', 'shore/shore.json', 'subways/subways.json'],   // (the ground is cut along them)
  landmarks: ['landmarks/landmarks.json'],
  heroes: ['heroes/heroes.json'],
  // colliders that register at boot (the layers' own render data loads after `ready`)
  rail: ['rail/colliders.json'],
  metro: ['metro/metro.json'],
  traffic: ['traffic/parked.json', 'traffic/wires.json'],   // (motos.json waits until the first picture is there)
  // landmark hero models (layer + colliders read the same file at boot)
  'hero-ouchy': ['hero-ouchy/ouchy.json'],
  'hero-gare': ['hero-gare/gare.json'],
  'hero-stfrancois': ['hero-stfrancois/stfrancois.json'],
  'hero-palud': ['hero-palud/palud.json'],
  'hero-flon': ['hero-flon/flon.json', 'hero-flon/roofs.webp'],
  'hero-lakeside': ['hero-lakeside/lakeside.json'],
};
const ASSET_FILES_2 = {
  roads: ['roads/roads.json'],
};

/** Files a layer fetches itself (not through assets): preloaded with <link rel=preload as=fetch>. */
const LINK_FILES_2 = {
  buildings: ['buildings/buildings.bin.gz', 'buildings/footprints.bin.gz'],
  roads: ['roads/areas.bin.gz'],
};

/** Meta-driven prefetches: read the meta (cached), then prefetch the files it names. */
const META_FILES = {
  water: async () => {
    const m = await loadJSON('water/meta.json');
    if (m.file) prefetch(`water/${m.file}`);
    if (m.ring?.file) prefetch(`water/${m.ring.file}`);
  },
  horizon: async () => {
    const m = await loadJSON('horizon/horizon.json');
    if (m.ring?.file) prefetch(`horizon/${m.ring.file}`); // the rest of the horizon loads after the first frame
  },
};

const linked = new Set();
/** <link rel=preload as=fetch crossorigin> — matches a later plain fetch() of the same URL. */
export function preloadLink(rel, { priority } = {}) {
  if (typeof document === 'undefined' || linked.has(rel)) return;
  linked.add(rel);
  const l = document.createElement('link');
  l.rel = 'preload';
  l.as = 'fetch';
  l.crossOrigin = 'anonymous';
  if (priority) l.fetchPriority = priority;
  l.href = dataUrl(rel);
  document.head.appendChild(l);
}

const quiet = (p) => { Promise.resolve(p).catch(() => {}); return p; };

/**
 * Start the boot downloads. `wanted(name)` filters layers (?layers=...).
 * Terrain needs the imagery atlases and the water mask, so those follow `terrain` too.
 */
export function startBootPreload({ wanted = () => true } = {}) {
  // terrain meta + heights (index.html usually started them already; then this is a cache hit)
  quiet(loadJSON('terrain/meta.json').then((m) => prefetch(`terrain/${heightFile(m)}`, { priority: 'high' })));
  if (wanted('terrain') || wanted('water')) quiet(META_FILES.water());
  if (wanted('horizon')) quiet(META_FILES.horizon());
  for (const [name, files] of Object.entries(ASSET_FILES_1)) if (wanted(name)) files.forEach((f) => prefetch(f));
  let started = false;
  return {
    /** Phase 2: the big files. Call when the heightfield has arrived. */
    phase2() {
      if (started) return;
      started = true;
      for (const [name, files] of Object.entries(LINK_FILES_2)) if (wanted(name)) files.forEach((f) => preloadLink(f));
      for (const [name, files] of Object.entries(ASSET_FILES_2)) if (wanted(name)) files.forEach((f) => prefetch(f));
      if (wanted('terrain')) quiet(import('../world/imagery/service.js').then((m) => m.prefetchImagery?.()));
    },
  };
}

export default startBootPreload;
