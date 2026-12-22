// Aerial imagery service (SWISSIMAGE, © swisstopo) — owned by the "imagery" agent.
// Contract (used by the terrain layer; keep these names/semantics):
//   createImagery(ctx) -> Promise<{
//     getChunkTexture(cx, cz): THREE.Texture   // always returns a usable texture immediately;
//                                              // its .image may be upgraded IN PLACE later (needsUpdate=true)
//     getChunkRect(cx, cz): {x0, z0, x1, z1}   // world rectangle the texture image covers (may include a
//                                              // margin beyond geo.chunkBounds so meshes offset by the 2 m
//                                              // vertex grid never sample outside it). Terrain UVs MUST use it.
//     update(dt, ctx): void                    // stream higher-res textures around ctx.focus / camera
//     overviewUrl: string | null               // whole-area image for minimap / HUD
//   }>
// Texture orientation: image row 0 = north edge (rect.z0), column 0 = west edge (rect.x0), and textures
//   are uploaded flipped (flipY semantics; for ImageBitmaps create them with imageOrientation:'flipY'), so
//   u = (x - rect.x0) / (rect.x1 - rect.x0),  v = 1 - (z - rect.z0) / (rect.z1 - rect.z0).
//
// Data (pipeline/imagery/bake_imagery.py -> public/data/imagery/):
//   manifest.json, low/<cx>_<cz>.webp (256 px ≈ 1 m/px, all loaded up front),
//   high/<cx>_<cz>.webp (1024 px ≈ 0.25 m/px, streamed), overview.webp + overview.json.
// Streaming: ImageBitmaps are decoded off the main thread (createImageBitmap); at most one texture swap
//   (dispose + re-upload, sizes differ) per frame. LRU-capped high-res residency; far chunks are
//   downgraded back to their (always kept) low-res bitmap.
import { chunkBounds } from '../../core/geo.js';
import { CONFIG } from '../../core/config.js';
import { dataUrl, loadJSON } from '../../core/assets.js';

const now = () => performance.now();
const BITMAP_OPTS = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

// Streaming profiles per game state. radius: chunk-rect distance (m) from focus/camera to want high-res.
const PROFILES = {
  ride: { radius: 400, concurrent: 3, hysteresis: 120 },
  flyover: { radius: 650, concurrent: 1, hysteresis: 150 },
  debug: { radius: 650, concurrent: 3, hysteresis: 150 },
  paused: { radius: 400, concurrent: 2, hysteresis: 120 },
  loading: { radius: 0, concurrent: 0, hysteresis: 0 },
};
const MAX_RESIDENT = 24;           // high-res textures on the GPU (≈ 5.6 MB each with mips)
const PLAN_INTERVAL = 0.25;        // s between priority re-evaluations

async function fetchBitmap(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const blob = await res.blob();
  return createImageBitmap(blob, BITMAP_OPTS);
}

const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

export async function createImagery(ctx) {
  const { THREE, renderer } = ctx;
  const t0 = now();
  const { cols, rows } = CONFIG.chunk;
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);

  let manifest = null;
  try {
    manifest = await loadJSON('imagery/manifest.json');
  } catch (err) {
    console.warn('[imagery] manifest missing, using flat colours', err);
  }
  const margin = manifest?.margin ?? 0;
  const pathOf = (set, cx, cz) => dataUrl(manifest[set].path.replace('{cx}', cx).replace('{cz}', cz));

  const makeTexture = (image) => {
    const tex = new THREE.Texture(image);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;                       // ImageBitmaps are pre-flipped (imageOrientation:'flipY')
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  };

  // Fallback 1×1 texture (outside the grid, or if data is missing).
  const fallbackTex = (() => {
    const c = new THREE.Color(0x8a8a78);
    const t = new THREE.DataTexture(new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 255]), 1, 1);
    t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  })();

  // Per-chunk records.
  const chunks = [];
  for (let cz = 0; cz < rows; cz++) {
    for (let cx = 0; cx < cols; cx++) {
      const b = chunkBounds(cx, cz);
      chunks.push({
        cx, cz, key: `${cx}_${cz}`,
        rect: { x0: b.x0 - margin, z0: b.z0 - margin, x1: b.x1 + margin, z1: b.z1 + margin },
        texture: null, low: null, high: null,
        level: 'low',          // what texture.image currently is
        pending: null,         // AbortController while a high-res fetch is running
        ready: null,           // decoded high-res bitmap waiting for its swap
        prio: Infinity, failed: 0,
      });
    }
  }
  const chunkAt = (cx, cz) => (cx >= 0 && cx < cols && cz >= 0 && cz < rows ? chunks[cz * cols + cx] : null);

  // ---- low-res set: load everything up front (decoded off-thread), then pre-upload in small batches.
  if (manifest) {
    let i = 0;
    const queue = chunks.slice();
    const worker = async () => {
      while (i < queue.length) {
        const ch = queue[i++];
        try {
          ch.low = await fetchBitmap(pathOf('low', ch.cx, ch.cz));
        } catch (err) {
          console.warn('[imagery] low-res failed', ch.key, err);
        }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
  }
  for (const ch of chunks) ch.texture = ch.low ? makeTexture(ch.low) : fallbackTex;
  const tLoaded = now();
  if (renderer?.initTexture) {
    let tb = now();
    for (const ch of chunks) {
      if (ch.texture !== fallbackTex) renderer.initTexture(ch.texture);
      if (now() - tb > 8) { await nextFrame(); tb = now(); }
    }
  }

  const stats = {
    lowMs: Math.round(tLoaded - t0), readyMs: Math.round(now() - t0),
    lowBytes: manifest?.low?.bytes ?? 0, highBytesOnDisk: manifest?.high?.bytes ?? 0,
    highLoads: 0, highFailed: 0, downgrades: 0, resident: 0, inflight: 0, maxSwapMs: 0, lastSwapMs: 0,
  };

  // ---- streaming
  let planT = PLAN_INTERVAL;
  const camPos = new THREE.Vector3();

  const rectDist = (r, x, z) => {
    const dx = Math.max(r.x0 - x, 0, x - r.x1);
    const dz = Math.max(r.z0 - z, 0, z - r.z1);
    return Math.hypot(dx, dz);
  };

  function plan(c) {
    const prof = PROFILES[c.state] || PROFILES.ride;
    const f = c.focus;
    let camOk = false;
    if (c.camera) { c.camera.getWorldPosition(camPos); camOk = true; }
    const groundY = f ? f.y : 400;
    for (const ch of chunks) {
      let d = Infinity;
      if (f) d = rectDist(ch.rect, f.x, f.z);
      if (camOk) {
        // camera: 3D distance to the chunk (height above the ground counts, so a high flyover camera
        // doesn't pull in everything under it)
        const h = Math.max(0, camPos.y - groundY);
        d = Math.min(d, Math.hypot(rectDist(ch.rect, camPos.x, camPos.z), h));
      }
      ch.prio = d;
    }
    const byPrio = chunks.slice().sort((a, b) => a.prio - b.prio);
    const wanted = new Set(byPrio.filter((ch) => ch.prio <= prof.radius).slice(0, MAX_RESIDENT));

    // Downgrade: resident (or ready) high-res chunks beyond radius + hysteresis, or pushed out by the cap.
    // (Low-res re-uploads are cheap — 256 px — but cap them per plan to keep frames flat.)
    const residentList = byPrio.filter((ch) => ch.level === 'high' || ch.ready);
    let downs = 0;
    for (let idx = residentList.length - 1; idx >= 0 && downs < 4; idx--) {
      const ch = residentList[idx];
      const tooFar = ch.prio > prof.radius + prof.hysteresis;
      const overCap = idx >= MAX_RESIDENT && !wanted.has(ch);
      if (tooFar || overCap) { downgrade(ch); downs++; }
    }
    // Abort in-flight loads that are no longer wanted.
    for (const ch of chunks) {
      if (ch.pending && ch.prio > prof.radius + prof.hysteresis) { ch.pending.abort(); ch.pending = null; }
    }
    // Start new loads, nearest first.
    let inflight = chunks.reduce((n, ch) => n + (ch.pending ? 1 : 0), 0);
    let resident = chunks.reduce((n, ch) => n + (ch.level === 'high' || ch.ready ? 1 : 0), 0);
    for (const ch of byPrio) {
      if (inflight >= prof.concurrent || !manifest) break;
      if (!wanted.has(ch)) break;
      if (ch.level === 'high' || ch.ready || ch.pending || ch.failed >= 3) continue;
      if (resident + inflight >= MAX_RESIDENT) break;
      startLoad(ch);
      inflight++;
    }
    stats.inflight = inflight;
    stats.resident = resident;
  }

  function startLoad(ch) {
    const ac = new AbortController();
    ch.pending = ac;
    fetchBitmap(pathOf('high', ch.cx, ch.cz), ac.signal).then((bmp) => {
      if (ch.pending !== ac) { bmp.close(); return; }   // aborted / superseded
      ch.pending = null;
      ch.ready = bmp;
      stats.highLoads++;
    }).catch((err) => {
      if (ch.pending === ac) ch.pending = null;
      if (err?.name === 'AbortError') return;
      ch.failed++;
      stats.highFailed++;
      console.warn('[imagery] high-res failed', ch.key, err);
    });
  }

  function setImage(ch, image, level) {
    const t = now();
    const tex = ch.texture;
    tex.dispose();             // size changes: drop the GL texture; the Texture object stays the same
    tex.image = image;
    tex.needsUpdate = true;
    if (renderer?.initTexture) renderer.initTexture(tex);   // upload now, inside our per-frame budget
    ch.level = level;
    const ms = now() - t;
    stats.lastSwapMs = Math.round(ms * 10) / 10;
    stats.maxSwapMs = Math.max(stats.maxSwapMs, stats.lastSwapMs);
  }

  function downgrade(ch) {
    if (ch.ready) { ch.ready.close(); ch.ready = null; }
    if (ch.level === 'high') {
      const old = ch.high;
      setImage(ch, ch.low, 'low');
      ch.high = null;
      if (old) old.close();
      stats.downgrades++;
    }
  }

  function applyOneSwap() {
    // Upgrade the nearest chunk whose bitmap is decoded; one per frame keeps frames smooth.
    let best = null;
    for (const ch of chunks) if (ch.ready && (!best || ch.prio < best.prio)) best = ch;
    if (!best) return;
    const bmp = best.ready;
    best.ready = null;
    best.high = bmp;
    setImage(best, bmp, 'high');
  }

  const api = {
    overviewUrl: manifest ? dataUrl(manifest.overview.path) : null,
    overviewRect: { x0: CONFIG.bounds.xMin, z0: CONFIG.bounds.zMin, x1: CONFIG.bounds.xMax, z1: CONFIG.bounds.zMax },
    stats,
    getChunkTexture(cx, cz) {
      const ch = chunkAt(cx, cz);
      return ch ? ch.texture : fallbackTex;
    },
    getChunkRect(cx, cz) {
      const ch = chunkAt(cx, cz);
      if (ch) return { ...ch.rect };
      const b = chunkBounds(cx, cz);
      return { x0: b.x0 - margin, z0: b.z0 - margin, x1: b.x1 + margin, z1: b.z1 + margin };
    },
    /** 'low' | 'high' for debugging / tests. */
    getChunkLevel(cx, cz) { return chunkAt(cx, cz)?.level ?? null; },
    update(dt, c = ctx) {
      planT += dt || 0;
      if (planT >= PLAN_INTERVAL) { planT = 0; plan(c); }
      applyOneSwap();
    },
    dispose() {
      for (const ch of chunks) {
        if (ch.pending) ch.pending.abort();
        ch.ready?.close();
        ch.high?.close();
        ch.low?.close();
        if (ch.texture !== fallbackTex) ch.texture.dispose();
      }
      fallbackTex.dispose();
    },
  };
  if (typeof console !== 'undefined') console.info(`[imagery] ${chunks.length} low-res textures in ${stats.readyMs} ms`);
  return api;
}
