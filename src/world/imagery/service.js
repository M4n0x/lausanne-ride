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
//   manifest.json, low-atlas/<k>.webp (the 256 px ≈ 1 m/px low-res tiles, 10 × 3 per atlas: 4 requests
//   loaded up front, cropped per chunk off-thread; low/<cx>_<cz>.webp is the per-tile fallback),
//   high/<cx>_<cz>.webp (1024 px ≈ 0.25 m/px, streamed), overview.webp + overview.json.
// Streaming: ImageBitmaps are decoded off the main thread (createImageBitmap); at most one texture swap
//   (dispose + re-upload, sizes differ) per frame. LRU-capped high-res residency; far chunks are
//   downgraded back to their (always kept) low-res bitmap. Compressed high-res files are kept in a small
//   blob cache, so a downgraded chunk comes back without a new request.
// Flyover prefetch: during the intro the high-res files the camera will need along ctx.flyover.path
//   (same distance rule as the live plan, focus lead included) are fetched ahead of time, several in
//   parallel, ordered by when they are needed. The live plan then only decodes + swaps. Until the horizon's
//   first part is in (ring texture + blocks, the other thing the opening shot sees; max GATE_MAX_S) only the
//   next NEAR_S seconds of the path are prefetched and the atlas upgrade waits, so the opening shot fills in
//   first.
// Boot: the first frame doesn't wait for the 1.8 MB of atlases. The low-res textures start as crops of
//   overview.webp (0.74 MB, 1.56 m/px, needed anyway by the minimap, which gets the same bytes through a
//   blob: URL), and are replaced by the 1 m/px atlas crops right after the first rendered frame.
// prefetchImagery() (src/core/preload.js calls it at boot) starts the manifest + overview requests early.
import { chunkBounds } from '../../core/geo.js';
import { CONFIG } from '../../core/config.js';
import { dataUrl, loadJSON, loadBinary, prefetch } from '../../core/assets.js';

const now = () => performance.now();
const BITMAP_OPTS = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

// Streaming profiles per game state. radius: chunk-rect distance (m) from focus/camera to want high-res.
const PROFILES = {
  ride: { radius: 400, concurrent: 3, hysteresis: 120 },
  flyover: { radius: 650, concurrent: 3, hysteresis: 150 },
  debug: { radius: 650, concurrent: 3, hysteresis: 150 },
  paused: { radius: 400, concurrent: 2, hysteresis: 120 },
  loading: { radius: 0, concurrent: 0, hysteresis: 0 },
};
const MAX_RESIDENT = 24;           // high-res textures on the GPU (≈ 5.6 MB each with mips)
const PLAN_INTERVAL = 0.25;        // s between priority re-evaluations
const MAX_BLOBS = 96;              // compressed high-res files kept in memory (≈ 180 kB each)
const PREFETCH_CONCURRENT = 4;     // parallel high-res requests ahead of the flyover camera
const PATH_STEP = 0.25;            // s between flyover path samples for the prefetch schedule
const MANIFEST = 'imagery/manifest.json';
const NEAR_S = 4;                  // s of flyover path prefetched before the gate opens (and at 'high' priority)
const GATE_MAX_S = 4;              // s after the first frame: open the gate even if the horizon isn't in yet

async function fetchBitmap(url, signal) {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const blob = await res.blob();
  return createImageBitmap(blob, BITMAP_OPTS);
}

const bootFromOverview = (m) => !!(m?.overview?.path && m?.lowAtlas?.files?.length);
const SHEET_OPTS = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
const mimeOf = (rel) => (rel.endsWith('.webp') ? 'image/webp' : rel.endsWith('.png') ? 'image/png' : 'image/jpeg');

/** Boot-time warm-up: request the manifest and the boot low-res source into the assets cache. */
export async function prefetchImagery() {
  try {
    const m = await loadJSON(MANIFEST);
    if (bootFromOverview(m)) prefetch(m.overview.path);
    else for (const f of m.lowAtlas?.files ?? []) prefetch(f);
  } catch { /* createImagery() reports it */ }
}

/** Low-res tiles from the atlases: decode each atlas once, crop the chunks off-thread. onTile(cx, cz, bitmap). */
async function loadLowFromAtlases(atlas, cols, onTile, opts) {
  const per = atlas.rowsPerAtlas, px = atlas.px;
  await Promise.all(atlas.files.map(async (rel, k) => {
    const blob = new Blob([await loadBinary(rel, opts)], { type: mimeOf(rel) });
    const sheet = await createImageBitmap(blob, SHEET_OPTS);
    try {
      const rows = Math.round(sheet.height / px);
      const jobs = [];
      for (let r = 0; r < rows; r++) for (let cx = 0; cx < cols; cx++) {
        const cz = k * per + r;
        jobs.push(createImageBitmap(sheet, cx * px, r * px, px, px, BITMAP_OPTS).then((b) => onTile(cx, cz, b)));
      }
      await Promise.all(jobs);
    } finally {
      sheet.close();
    }
  }));
}

/** Boot low-res tiles cropped from overview.webp (rect = world rectangle it covers). Returns its blob: URL. */
async function loadLowFromOverview(rel, rect, chunks) {
  const blob = new Blob([await loadBinary(rel)], { type: mimeOf(rel) });
  const sheet = await createImageBitmap(blob, SHEET_OPTS);
  try {
    const W = sheet.width, H = sheet.height;
    const kx = W / (rect.x1 - rect.x0), kz = H / (rect.z1 - rect.z0);
    await Promise.all(chunks.map(async (ch) => {
      const r = ch.rect; // includes the margin; clamp at the outer edge of the overview
      const sx = Math.max(0, Math.floor((r.x0 - rect.x0) * kx)), sy = Math.max(0, Math.floor((r.z0 - rect.z0) * kz));
      const ex = Math.min(W, Math.ceil((r.x1 - rect.x0) * kx)), ey = Math.min(H, Math.ceil((r.z1 - rect.z0) * kz));
      if (ex - sx < 2 || ey - sy < 2) return;
      ch.low = await createImageBitmap(sheet, sx, sy, ex - sx, ey - sy, BITMAP_OPTS);
    }));
  } finally {
    sheet.close();
  }
  return typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(blob) : null;
}

const nextFrame = () => new Promise((r) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(() => r()) : setTimeout(r, 0)));

export async function createImagery(ctx) {
  const { THREE, renderer } = ctx;
  const t0 = now();
  const { cols, rows } = CONFIG.chunk;
  const maxAniso = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);

  let manifest = null;
  try {
    manifest = await loadJSON(MANIFEST);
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
  async function loadLowTiles(list) {
    let i = 0;
    const worker = async () => {
      while (i < list.length) {
        const ch = list[i++];
        try {
          ch.low = await fetchBitmap(pathOf('low', ch.cx, ch.cz));
        } catch (err) {
          console.warn('[imagery] low-res failed', ch.key, err);
        }
      }
    };
    await Promise.all(Array.from({ length: 8 }, worker));
  }
  const overviewRect = { x0: CONFIG.bounds.xMin, z0: CONFIG.bounds.zMin, x1: CONFIG.bounds.xMax, z1: CONFIG.bounds.zMax };
  let overviewUrl = manifest ? dataUrl(manifest.overview.path) : null;
  let atlasPending = false;   // boot tiles came from the overview; the atlases replace them after the first frame
  if (manifest) {
    if (bootFromOverview(manifest)) {
      try {
        overviewUrl = (await loadLowFromOverview(manifest.overview.path, overviewRect, chunks)) || overviewUrl;
        atlasPending = true;
      } catch (err) {
        console.warn('[imagery] overview boot tiles failed, loading the atlases', err);
        for (const ch of chunks) { ch.low?.close?.(); ch.low = null; }
      }
    }
    if (!atlasPending && manifest.lowAtlas?.files?.length) {
      try {
        await loadLowFromAtlases(manifest.lowAtlas, cols, (cx, cz, b) => { const ch = chunkAt(cx, cz); if (ch) ch.low = b; else b.close(); });
      } catch (err) {
        console.warn('[imagery] low-res atlas failed, loading single tiles', err);
      }
    }
    const missing = chunks.filter((ch) => !ch.low);
    if (missing.length) await loadLowTiles(missing);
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
    prefetched: 0, prefetchInflight: 0, blobHits: 0,
  };

  // ---- streaming
  let planT = PLAN_INTERVAL;
  const camPos = new THREE.Vector3();

  const rectDist = (r, x, z) => {
    const dx = Math.max(r.x0 - x, 0, x - r.x1);
    const dz = Math.max(r.z0 - z, 0, z - r.z1);
    return Math.hypot(dx, dz);
  };

  let lastPlanCtx = null;
  function plan(c) {
    lastPlanCtx = c;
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
      if (ch.pending && ch.prio > prof.radius + prof.hysteresis) {
        ch.pending.abort(); ch.pending = null;
        if (c.state !== 'flyover') abortBlob(ch);   // the flyover prefetch may still want the file
      }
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
    if (c.state === 'flyover') prefetchAlongPath(c);
  }

  // ---- compressed high-res cache: key -> { promise<Blob>, blob, ac, used }
  const blobs = new Map();
  let useClock = 0;
  function getBlob(ch, priority) {
    let e = blobs.get(ch.key);
    if (e) { e.used = ++useClock; return e; }
    const ac = new AbortController();
    e = { blob: null, ac, used: ++useClock, promise: null };
    e.promise = fetch(pathOf('high', ch.cx, ch.cz), priority ? { signal: ac.signal, priority } : { signal: ac.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} for high ${ch.key}`);
        return res.blob();
      })
      .then((b) => {
        e.blob = b; e.ac = null;
        if (lastPlanCtx?.state === 'flyover') prefetchAlongPath(lastPlanCtx); // keep the pipe full between plans
        return b;
      })
      .catch((err) => { if (blobs.get(ch.key) === e) blobs.delete(ch.key); throw err; });
    e.promise.catch(() => {}); // consumers handle errors; a failed prefetch is just dropped
    blobs.set(ch.key, e);
    if (blobs.size > MAX_BLOBS) {
      // evict the least recently used finished blob
      let old = null;
      for (const [k, v] of blobs) if (v.blob && (!old || v.used < old[1].used)) old = [k, v];
      if (old) blobs.delete(old[0]);
    }
    return e;
  }
  function abortBlob(ch) {
    const e = blobs.get(ch.key);
    if (e?.ac) { e.ac.abort(); blobs.delete(ch.key); }
  }
  const blobInflight = () => { let n = 0; for (const e of blobs.values()) if (e.ac) n++; return n; };

  function startLoad(ch) {
    const ac = new AbortController();
    ch.pending = ac;
    const e = getBlob(ch);
    if (e.blob) stats.blobHits++;
    e.promise.then((blob) => {
      if (ch.pending !== ac) return null;
      return createImageBitmap(blob, BITMAP_OPTS);
    }).then((bmp) => {
      if (!bmp) return;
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

  // ---- flyover prefetch schedule: for each chunk, the first path time at which the live plan would want it.
  const schedules = new WeakMap(); // path -> [{ ch, t }] sorted by t
  function pathSchedule(fly, c) {
    const path = fly.path;
    let list = schedules.get(path);
    if (list) return list;
    const prof = PROFILES.flyover;
    const hf = c.heightfield;
    const ground = (x, z) => { const y = hf?.getHeight?.(x, z); return Number.isFinite(y) ? y : 400; };
    const need = new Map();
    const pose = {}, lead = {};
    const lastT = path.duration;
    const consider = (t, cam, fx, fz) => {
      const fy = ground(fx, fz);
      const h = cam ? Math.max(0, cam.py - fy) : 0;
      const ds = chunks.map((ch) => {
        let d = rectDist(ch.rect, fx, fz);
        if (cam) d = Math.min(d, Math.hypot(rectDist(ch.rect, cam.px, cam.pz), h));
        return [d, ch];
      }).filter(([d]) => d <= prof.radius).sort((a, b) => a[0] - b[0]).slice(0, MAX_RESIDENT);
      for (const [, ch] of ds) if (!need.has(ch)) need.set(ch, t);
    };
    for (let t = 0; t <= lastT; t += PATH_STEP) {
      path.pose(t, pose);
      path.pose(Math.min(t + 3.0, lastT), lead);   // flyover.js FOCUS_LEAD
      const k = t > path.descentStart ? 1 : 0.5;
      consider(t, pose, lead.px + (lead.lx - lead.px) * k, lead.pz + (lead.lz - lead.pz) * k);
    }
    // after the landing the ride profile streams around the bike
    if (path.landing) consider(lastT, path.finalPose ? { px: path.finalPose.px, py: path.finalPose.py, pz: path.finalPose.pz } : null, path.landing.x, path.landing.z);
    list = [...need].map(([ch, t]) => ({ ch, t })).sort((a, b) => a.t - b.t);
    schedules.set(path, list);
    return list;
  }

  function prefetchAlongPath(c) {
    const fly = c.flyover;
    if (!manifest || !fly?.path?.pose || !Number.isFinite(fly.path.duration)) return;
    let list;
    try { list = pathSchedule(fly, c); } catch (err) { console.warn('[imagery] flyover schedule failed', err); return; }
    const now = Number.isFinite(fly.time) ? fly.time : 0;
    let inflight = blobInflight();
    for (const { ch, t } of list) {
      if (inflight >= PREFETCH_CONCURRENT || (!gateOpen && t > now + NEAR_S)) break;
      if (t < now - 1 || ch.failed >= 3 || blobs.has(ch.key) || ch.level === 'high' || ch.ready) continue;
      getBlob(ch, t < now + NEAR_S ? 'high' : 'low');
      stats.prefetched++;
      inflight++;
    }
    stats.prefetchInflight = inflight;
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

  // ---- 1 m/px atlases after the first frame (when the boot tiles came from the overview)
  const lowQueue = [];         // [chunk, bitmap] waiting to replace the boot low-res image
  let liveUpdates = 0;
  let gateOpen = false;        // see "Flyover prefetch" above
  function startGate(c) {
    const open = () => {
      if (gateOpen) return;
      gateOpen = true;
      if (atlasPending) startAtlasUpgrade();
      if (lastPlanCtx?.state === 'flyover') prefetchAlongPath(lastPlanCtx);
    };
    const primary = c.layers?.horizon?.primary;
    if (primary?.then) primary.then(open, open);
    else open();
    setTimeout(open, GATE_MAX_S * 1000);
  }
  function startAtlasUpgrade() {
    atlasPending = false;
    loadLowFromAtlases(manifest.lowAtlas, cols, (cx, cz, b) => {
      const ch = chunkAt(cx, cz);
      if (ch && !disposed) lowQueue.push([ch, b]); else b.close();
    }, { priority: 'low' }).catch((err) => console.warn('[imagery] low-res atlas failed, keeping the overview tiles', err));
  }
  function applyLowUpgrades(max) {
    for (let n = 0; n < max && lowQueue.length; n++) {
      const [ch, bmp] = lowQueue.shift();
      const old = ch.low;
      ch.low = bmp;
      if (ch.level === 'low' && ch.texture !== fallbackTex) setImage(ch, bmp, 'low');
      else if (ch.texture === fallbackTex) { ch.texture = makeTexture(bmp); renderer?.initTexture?.(ch.texture); }
      if (old && old !== bmp) old.close();
    }
  }
  let disposed = false;

  const api = {
    overviewUrl,
    overviewRect,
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
      if (c.state !== 'loading' && ++liveUpdates === 2) startGate(c);
      if (lowQueue.length) applyLowUpgrades(8);
      planT += dt || 0;
      if (planT >= PLAN_INTERVAL) { planT = 0; plan(c); }
      applyOneSwap();
    },
    dispose() {
      disposed = true;
      for (const [, b] of lowQueue) b.close();
      lowQueue.length = 0;
      for (const e of blobs.values()) e.ac?.abort();
      blobs.clear();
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
