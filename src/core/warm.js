// Compiles shader programs before anything is drawn with them. Owner: perf.
//
// three.js links a program the first time a material is drawn and then waits for the driver: 50-300 ms frames while the
// late layers arrive. Here every new object is found before its first frame, all the programs it will need are linked in
// parallel (KHR_parallel_shader_compile), and it is shown once they are ready:
//   - the scene target variant (main.js makes renderer.compile() always compile for it),
//   - its shadow caster (each caster gets an explicit customDepthMaterial, see depthFor).
// While loading nothing is hidden; settle() waits for everything before `ready`. After that new objects are held back
// (layers.mask = 0, so `visible` stays the layer's own switch) and shown one after another, which also spreads their uploads.
//
// Linked is not finished: the driver makes the final shader (for the vertex layout and the target it is drawn to) at the
// first draw, 10-100 ms each on a first visit. So every new kind of object is drawn once unseen, three triangles' worth
// into a tiny target of the right kind: behind the loading screen in pieces (rehearsals(), core/first-frames.js), after
// `ready` one at a time while the object is still held back.
//
// What this cannot help: a material that is already on screen and changes its defines (a map appears, `needsUpdate`).
// That still links while drawing. Give such materials neutral maps from the start: pbrMaps() in core/pbr.js.
// Every program that was linked while drawing after `ready` is listed in stats.unplanned (tools/console-check.mjs).
import * as THREE from 'three';
import { uploadTexture, isUploaded } from './upload.js';
import { fence, createPacer, createLag } from './first-frames.js';

const COMPILE_MS = 5;       // per frame, after `ready`
const UPLOAD_BYTES = 6e6;   // per frame, geometry of the objects being shown
const IN_FLIGHT = 2;        // frames the driver may be behind, or as many as it always is; more: it is making shaders, give it nothing new
const PATIENCE = 1500;      // ms
const HOLD_MAX = 4000;      // ms of pictures: show an object after this even if its programs are not ready or the driver is never free

/** What makes three.js pick another program for the same material (instancing, skinning, vertex attributes, …). */
export function variantOf(o) {
  const g = o.geometry, a = g?.attributes ?? {};
  return [
    o.isInstancedMesh ? 'i' : '', o.instanceColor ? 'c' : '', o.isBatchedMesh ? 'b' : '', o._colorsTexture ? 'C' : '', o.isSkinnedMesh ? 's' : '',
    o.isPoints ? 'p' : o.isLine ? 'l' : o.isSprite ? 'S' : '',
    a.normal ? 'n' : '', a.tangent ? 't' : '', a.color ? `v${a.color.itemSize}` : '', a.uv1 ? '1' : '', a.uv2 ? '2' : '', a.uv3 ? '3' : '',
    g?.morphAttributes ? Object.entries(g.morphAttributes).map(([k, l]) => k[0] + l.length).join('') : '',
  ].join('');
}

// three.js bumps the version of these on every draw (back faces, then front faces)
const versionOf = (m) => (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? 'x' : m.version);
const materialsOf = (o) => (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []);
/**
 * three.js draws two-sided glass twice, back faces first, with two programs, and looks both up again at every draw. Without
 * depth writes neither side can hide the other, so one pass shows the same. `userData.twoPasses` keeps the two.
 */
export function onePass(m) {
  if (m.transparent && m.side === THREE.DoubleSide && !m.depthWrite && !m.userData.twoPasses) m.forceSinglePass = true;
}
const isDrawable = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;
/** Its layer fills it later: nothing to draw, and a program for its missing attributes would be of no use. */
const isEmpty = (o) => { for (const k in o.geometry?.attributes) return false; return !o.isSprite; };

/** The vertex layout is part of the driver's final shader too. */
const layouts = new WeakMap();
export function layoutOf(g) {
  if (!g?.attributes) return '';
  let s = layouts.get(g);
  if (s === undefined) {
    s = Object.entries(g.attributes).map(([k, a]) => `${k}${a.itemSize}${(a.array ?? a.data?.array)?.constructor.name[0] ?? ''}${(a.array ?? a.data?.array)?.BYTES_PER_ELEMENT ?? ''}${a.normalized ? 'n' : ''}${a.data ? `/${a.data.stride}+${a.offset}` : ''}`).sort().join();
    layouts.set(g, s);
  }
  return s;
}

// ------------------------------------------------------------------ shadow casters
// three.js draws all casters with one shared depth material and links a new variant whenever the kind of object changes.
// An own depth material per kind keeps its program for good, so it can be compiled ahead. Same settings, same shadows.
const depthMaterials = new Map();
// Architecture casts with its sunlit sides too (w16). Back faces alone shade nothing nearer to them than the map's bias: a strip of
// sunlight ran along the foot of every shaded façade, 3 cm wide close by, 30 cm from 28 m on (the coarser map). The slope offset
// keeps the lit sides from shading themselves.
// (w17: so do the bridges and the metro's structures. Drawn two-sided, their decks shaded themselves in dark stripes wherever no way lay on
// them; a level deck under a slanting sun needs twice the offset.)
const BUILT = /^layer:(buildings|heroes|hero-|landmarks|metro)/, PUSH = 2, PUSH_DECK = 4;
const isBuilt = (o) => { let q = o; while (q && !/^layer:/.test(q.name)) q = q.parent; return !!q && BUILT.test(q.name); };
export function depthFor(o) {
  const m = o.material;
  if (!m || Array.isArray(m) || m.displacementMap) return null;
  const cut = m.alphaTest > 0 || m.alphaToCoverage; // reads the material's own map
  const deck = o.name === 'roads:structures' || o.name === 'roads:rails', built = !cut && (deck || isBuilt(o));
  if (built) m.shadowSide = THREE.DoubleSide;
  const key = `${built ? (deck ? 'd' : 'b') : ''}${variantOf(o)}|${m.shadowSide ?? 's' + m.side}|${m.map ? 'm' + m.map.channel : ''}|${cut ? m.uuid : ''}`;
  let d = depthMaterials.get(key);
  if (!d) {
    d = new THREE.MeshDepthMaterial();
    d.name = 'shadow';
    // what WebGLShadowMap sets before drawing; needed now, because the program depends on it
    d.side = m.shadowSide ?? { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }[m.side];
    d.map = m.map;
    if (cut) { d.alphaMap = m.alphaMap; d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest; }
    if (built) { d.polygonOffset = true; d.polygonOffsetFactor = d.polygonOffsetUnits = deck ? PUSH_DECK : PUSH; }
    d.userData.warm = true;
    depthMaterials.set(key, d);
  }
  return d;
}

/** Give a caster its depth material (a layer's own one stays; ours changes with the kind of object). */
function setDepth(o) {
  if (o.customDepthMaterial && !o.customDepthMaterial.userData.warm) return true;
  const d = depthFor(o);
  if (d) o.customDepthMaterial = d;
  return !!d;
}

/**
 * @param {{ renderer, scene, camera, compile: function, compileCanvas: function, mirrored?: (o) => boolean, thumbnail?: () => object }} env
 *   compile: renderer.compile() for the current target, by default the scene target;  compileCanvas: for the canvas
 *   mirrored: is this object drawn by the lake mirror (into a target of another kind)
 *   thumbnail: a tiny target of the scene target's kind (render/post.js)
 */
export function createWarmUp({ renderer, scene, camera, compile: compileScene, compileCanvas, mirrored = () => false, thumbnail = () => null }) {
  const gl = renderer.getContext();
  const seen = new WeakMap();      // object → key of the last look
  const compiled = new WeakMap();  // material → Map of its variants → { waits: programs to wait for, null: not compiled yet }
  const programs = new Set();      // programs whose first use is over (or under way)
  const geometries = new WeakSet();
  const linking = [];              // programs being linked
  const plain = new Set();         // instanced and batched meshes without colours: the first setColorAt() changes their program
  const held = [];                 // { o, mask, t, kinds: entries of `compiled` }
  const queue = [];                // objects to compile
  const stats = { planned: 0, unplanned: [], failed: [], held: 0, rehearsed: 0, retried: 0 };
  const bare = new THREE.Scene();  // the shadow pass has no fog and no environment
  let dirty = true, sinceScan = 0;
  let clock = 0, lastFrame = 0;    // ms of pictures: a hidden tab does not count

  const add = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (...args) { dirty = true; return add.apply(this, args); };

  // -------------------------------------------------------------- programs
  /** Programs three.js created since the last call. */
  function fresh() {
    const out = [];
    for (const p of renderer.info.programs) if (!programs.has(p)) { programs.add(p); out.push(p); }
    return out;
  }
  const nameOf = (p) => /#define SHADER_NAME (.*)/.exec(gl.getShaderSource(p.fragmentShader) || '')?.[1] || '';

  /**
   * Did it link (renderer.debug.checkShaderErrors is off: it makes every first use wait)? A driver under load fails
   * now and then: try once more, then report it. → false: linking again
   */
  const retried = new WeakSet();
  function check(p) {
    if (gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost()) return true;
    let why = '';
    if (!retried.has(p)) {
      retried.add(p);
      const shaders = [p.vertexShader, p.fragmentShader];
      if (shaders.every((s) => gl.isShader(s))) {
        for (const s of shaders) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) gl.compileShader(s);
        gl.linkProgram(p.program);
        stats.retried++;
        return false;
      }
      why = ' (not tried again: its shaders are deleted)'; // three.js does that at the first use
    }
    const logs = [p.vertexShader, p.fragmentShader].map((s) => gl.getShaderInfoLog(s)?.trim()).filter(Boolean);
    const text = `shader "${nameOf(p) || p.type}" does not link${why}: ${gl.getProgramInfoLog(p.program)?.trim()} ${logs.join(' | ')}`;
    stats.failed.push(text);
    console.error(`[warm] ${text}`);
    return true;
  }

  const list = { traverse: null, traverseVisible() {} };
  /** renderer.compile() for a few objects, without walking the whole scene. */
  function compile(objects, where, fn = compileScene) {
    list.traverse = (cb) => objects.forEach(cb);
    fn(list, camera, where);
  }

  const lightsOf = (from) => { bare.traverseVisible = (fn) => from.traverseVisible((o) => { if (o.isLight) fn(o); }); };

  function compileAll(objects) {
    if (!objects.length) return;
    compile(objects, scene);
    // shadow casters: the same objects with their depth material
    const casters = objects.filter((o) => o.castShadow && setDepth(o));
    if (casters.length && renderer.shadowMap.enabled) {
      const own = casters.map((o) => o.material);
      casters.forEach((o) => { o.material = o.customDepthMaterial; });
      lightsOf(scene);
      try { compile(casters, bare); } finally { casters.forEach((o, i) => { o.material = own[i]; }); }
    }
  }

  // -------------------------------------------------------------- objects
  function keyOf(o) {
    let key = variantOf(o) + (o.castShadow ? 'S' : '');
    for (const m of materialsOf(o)) key += `|${m.id}:${versionOf(m)}`;
    return key;
  }
  /** The program variants of an object. `news`: at least one was not compiled yet. */
  function kindsOf(o, key) {
    const v = key.slice(0, key.indexOf('|')), kinds = [];
    kinds.news = false;
    for (const m of materialsOf(o)) {
      let map = compiled.get(m);
      if (!map) compiled.set(m, (map = new Map()));
      const k = `${versionOf(m)}|${v}`;
      if (!map.has(k)) { map.set(k, { waits: null }); kinds.news = true; }
      kinds.push(map.get(k));
    }
    return kinds;
  }

  /** Objects with a material variant that was not compiled yet → queue. `hide`: hold back the ones never seen before. */
  function scan(hide) {
    scene.traverse((o) => {
      if (!isDrawable(o)) return;
      for (const m of materialsOf(o)) onePass(m);
      const empty = isEmpty(o);
      if (empty && !hide) return;
      const key = keyOf(o), last = seen.get(o);
      if (last === key) return;
      seen.set(o, key);
      const kinds = empty ? [] : kindsOf(o, key), first = last === undefined || plain.has(o);
      if ((o.isInstancedMesh && !o.instanceColor) || (o.isBatchedMesh && !o._colorsTexture)) plain.add(o); else plain.delete(o);
      const put = o.userData.soon ? 'unshift' : 'push'; // soon: the most expensive ones, better behind the loading screen
      if (first && hide && o.layers.mask !== 0) { held[put]({ o, mask: o.layers.mask, t: clock, kinds }); o.layers.mask = 0; }
      if (kinds.news) queue[put](o);
      else if (o.castShadow) setDepth(o);
    });
  }

  /** A layer may set the layers of its object after it was held back: remember them, keep it back. */
  function keepHeld() {
    for (const h of held) if (h.o.layers.mask !== 0) { h.mask = h.o.layers.mask; h.o.layers.mask = 0; }
  }

  function compileQueue(budget) {
    const t = performance.now();
    while (queue.length) {
      const batch = queue.splice(0, budget === Infinity ? queue.length : 1);
      compileAll(batch);
      const made = fresh();
      stats.planned += made.length;
      linking.push(...made);
      const waits = linking.slice();
      for (const o of batch) for (const kind of kindsOf(o, seen.get(o) ?? keyOf(o))) kind.waits ??= waits;
      if (performance.now() - t > budget) break;
    }
  }

  /** First use of linked programs (uniform and attribute lookups), at most n of them. */
  function finish(n) {
    if (gl.isContextLost()) { linking.length = 0; return; }
    for (let i = 0; i < linking.length && n > 0;) {
      const p = linking[i];
      if (!p.usedTimes || !p.program) { linking.splice(i, 1); continue; } // released meanwhile
      if (!p.isReady()) { i++; continue; }
      if (!check(p)) { i++; continue; }
      linking.splice(i, 1);
      p.getUniforms(); p.getAttributes();
      n--;
    }
  }

  /** Textures of an object that are not on the GPU yet: its materials' maps and what its shaders read (onBeforeCompile). */
  function texturesOf(o) {
    const out = new Set();
    const add = (t) => { if (t?.isTexture && !t.isRenderTargetTexture && !t.isVideoTexture && t.version > 0 && t.image && !isUploaded(renderer, t)) out.add(t); };
    for (const m of materialsOf(o)) {
      for (const k in m) add(m[k]);
      const u = renderer.properties.get(m).uniforms;
      for (const k in u) add(u[k]?.value);
    }
    return [...out];
  }
  function geometryBytes(g) {
    if (!g || geometries.has(g)) return 0;
    geometries.add(g);
    return [...Object.values(g.attributes), g.index].reduce((n, a) => n + (a?.array?.byteLength || 0), 0);
  }

  // -------------------------------------------------------------- first draws
  const drawn = new WeakMap();     // material → Set of 'pass|version|variant|layout' that were drawn once
  const flight = [], lag = createLag(); // fences behind the last frames
  const pipelines = new Set();     // the same per program: what the driver really had to make
  const unseen = 1 << 31;          // a layer for objects that only the shadow pass shall draw
  let mirrorRT = null;
  const drawnBy = (m) => { let s = drawn.get(m); if (!s) drawn.set(m, (s = new Set())); return s; };

  /** First draws an object still needs: [{ o, pass, mats }] */
  function draftsOf(o, out = []) {
    const kind = `${variantOf(o)}|${layoutOf(o.geometry)}`;
    const need = (pass, mats) => {
      const key = (m) => `${pass}|${versionOf(m)}|${kind}`;
      if (mats.some((m) => !drawnBy(m).has(key(m)))) { out.push({ o, pass, mats }); for (const m of mats) drawnBy(m).add(key(m)); }
    };
    need('scene', materialsOf(o));
    if (o.castShadow && renderer.shadowMap.enabled && o.customDepthMaterial) need('shadow', [o.customDepthMaterial]);
    if (mirrored(o)) need('mirror', materialsOf(o));
    return out;
  }

  // The first draws of what is there while loading, as soon as their programs are linked: what the first picture shows
  // goes first and must be done before `ready`; the rest (other distances, first person, …) may go on after it.
  const drafts = [], later = [], pacer = createPacer();
  let ahead = false, making = null, madeAt = 0, linkedAt = 0, usual = 0; // making: a fence behind the last first draws;  usual: frames it is always behind
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const linked = ({ mats }) => !mats.some((m) => { for (const p of renderer.properties.get(m).programs?.values() ?? []) if (linking.includes(p)) return true; return false; });
  function collect() {
    const list = drafts.splice(0).concat(later.splice(0));
    scene.traverse((o) => { if (isDrawable(o) && !isEmpty(o) && !held.some((h) => h.o === o)) draftsOf(o, list); });
    for (const d of list) (shown(d.o) || d.o.userData.soon ? drafts : later).push(d); // soon: its layer shows it seconds after `ready`
  }
  /** Up to n first draws from a list; `one`: stop after the first one that is new to the driver. */
  function drawFrom(list, n, { mask, one = false } = {}) {
    const before = pipelines.size, had = list.length;
    for (let i = 0; i < list.length && n > 0 && !(one && pipelines.size > before);) {
      if (!linked(list[i])) { i++; continue; }
      rehearse(list.splice(i, 1)[0], mask);
      n--;
    }
    if (list.length < had) { making = fence(gl); madeAt = performance.now(); }
    return pipelines.size > before;
  }
  const pieces = { get left() { return drafts.length; }, draw(n) { finish(Infinity); drawFrom(drafts, n); } };
  /** The driver works while the rest is still downloading: one piece at a time, the next when it is through. */
  function runAhead() {
    if (!ahead) return;
    if (!making || making.passed()) {
      if (making) { pacer.took(performance.now() - madeAt); making = null; }
      finish(4);
      drawFrom(drafts.length ? drafts : later, Math.min(32, pacer.n));
    }
    setTimeout(runAhead, 4);
  }

  /** Draw one object unseen, with everything a real frame would use: same scene, lights, fog and kind of target. */
  function rehearse({ o, pass, mats }, mask = o.layers.mask) {
    if (!o.parent || gl.isContextLost()) return; // removed meanwhile
    const lights = [];
    scene.traverseVisible((l) => { if (l.isLight) lights.push(l); });
    const g = o.geometry, range = g?.drawRange, short = range && !Array.isArray(o.material) && !o.isBatchedMesh;
    const was = {
      children: scene.children, auto: scene.matrixWorldAutoUpdate, visible: o.visible, culled: o.frustumCulled, own: o.children, mask: o.layers.mask,
      target: renderer.getRenderTarget(), count: range?.count, reset: renderer.info.autoReset, camera: camera.matrixWorldAutoUpdate,
    };
    const update = lights.map((l) => l.shadow?.needsUpdate), sun = lights.find((l) => l.castShadow), eye = sun?.shadow.camera.layers.mask;
    if (pass === 'mirror') mirrorRT ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: true });
    try {
      scene.children = [...lights, o];
      scene.matrixWorldAutoUpdate = camera.matrixWorldAutoUpdate = false;
      renderer.info.autoReset = false;
      o.visible = true; o.frustumCulled = false; o.children = [];
      if (short) range.count = Math.min(range.count, 3);
      for (const l of lights) if (l.shadow) l.shadow.needsUpdate = false;
      if (pass === 'shadow' && sun) {
        sun.shadow.needsUpdate = true;
        sun.shadow.camera.layers.mask |= unseen;
        o.layers.mask = unseen;
      } else o.layers.mask = mask;
      renderer.setRenderTarget(pass === 'mirror' ? mirrorRT : thumbnail());
      renderer.render(scene, camera);
    } finally {
      scene.children = was.children;
      scene.matrixWorldAutoUpdate = was.auto; camera.matrixWorldAutoUpdate = was.camera;
      renderer.info.autoReset = was.reset;
      o.visible = was.visible; o.frustumCulled = was.culled; o.children = was.own; o.layers.mask = was.mask;
      if (short) range.count = was.count;
      lights.forEach((l, i) => { if (l.shadow) l.shadow.needsUpdate = update[i]; });
      if (sun) { sun.shadow.camera.layers.mask = eye; if (pass === 'shadow') sun.shadow.needsUpdate = true; }
      renderer.setRenderTarget(was.target);
    }
    const kind = `${pass}|${layoutOf(g)}`;
    for (const m of mats) pipelines.add(`${renderer.properties.get(m).currentProgram?.id}|${m.blending}|${m.alphaToCoverage}|${m.colorWrite}|${kind}`);
    stats.rehearsed++;
  }

  /** The next piece of work before an object can be shown. `late`: do without what is not there yet. → done? null: that was a new shader for the driver */
  function prepare(h, late) {
    const ready = h.kinds.every((k) => k.waits && k.waits.every((p) => !linking.includes(p)));
    if (!ready && !late) return false;
    const key = keyOf(h.o);
    if (seen.get(h.o) !== key) { // its layer went on building it meanwhile (first instance colours, shadows on)
      seen.set(h.o, key);
      h.kinds = kindsOf(h.o, key);
      if (h.kinds.news) { queue.push(h.o); return false; }
      if (h.o.castShadow) setDepth(h.o);
    }
    if (!h.maps) { // its textures first, within the shared budget
      const list = ready ? texturesOf(h.o) : [];
      h.maps = { left: list.length };
      for (const t of list) uploadTexture(renderer, t).catch(() => {}).then(() => { h.maps.left--; });
    }
    if (h.maps.left > 0 && !late) return false;
    h.drafts ??= draftsOf(h.o);
    if (h.drafts.length && drawFrom(h.drafts, Infinity, { mask: h.mask, one: true })) return null; // its first draws, one new shader per frame
    return !h.drafts.length || late;
  }
  /** Show what is ready. `onlyLate`: the driver is not free, but nothing stays away for good */
  function show(onlyLate) {
    let left = UPLOAD_BYTES;
    for (let i = 0; i < held.length && left > 0;) {
      const h = held[i], age = clock - h.t;
      if (isEmpty(h.o)) h.t = clock;
      if (isEmpty(h.o) || (onlyLate && age < HOLD_MAX)) { i++; continue; }
      const done = age >= 2 * HOLD_MAX || prepare(h, age >= HOLD_MAX); // a layer that changes it all the time cannot keep it away either
      if (done === null) return; // shown in the next turn
      if (!done) { i++; continue; }
      left -= geometryBytes(h.o.geometry);
      if (h.o.layers.mask === 0) h.o.layers.mask = h.mask;
      held.splice(i, 1);
    }
  }

  const waiting = () => held.reduce((n, h) => n + !isEmpty(h.o), 0);

  function unplanned() {
    for (const p of fresh()) { stats.unplanned.push({ id: p.id, type: p.type, name: nameOf(p) }); linking.push(p); }
  }

  return {
    stats,
    patient: false, // a first visit: the driver has nothing cached
    rest: false, // true: start nothing new, the loading screen is about to open
    /** Behind the loading screen, after settle(): the first draws that are left (core/first-frames.js). */
    rehearsals() { ahead = false; collect(); return pieces; },
    /** The layers of an object, also while it is held back (its mask is 0 then). */
    maskOf(o) { return o.layers.mask || (held.find((h) => h.o === o)?.mask ?? 0); },
    /** While loading: compile what is there so far. */
    look() { dirty = false; scan(false); compileQueue(Infinity); collect(); if (!ahead) { ahead = true; runAhead(); } },
    /** Before `ready`: everything compiled, linked and used once. */
    async settle(limit = 8000) {
      const t = performance.now();
      this.look();
      while (linking.length && performance.now() - t < limit) { finish(Infinity); if (linking.length) await new Promise((r) => setTimeout(r, 4)); }
    },
    /**
     * For code that draws on its own (bakes, passes): link the programs of `objects` for `target` in parallel.
     * `material` overrides theirs. Draw when `.ready`.
     */
    precompile(objects, { material = null, target = null, canvas = false, where = bare } = {}) {
      const list = [...new Map(objects.map((o) => [material ? variantOf(o) : o, o])).values()]; // one object per kind is enough
      const own = list.map((o) => o.material), prev = renderer.getRenderTarget();
      if (material) list.forEach((o) => { o.material = material; });
      renderer.setRenderTarget(target);
      lightsOf(scene);
      try { compile(list, where, canvas ? compileCanvas : undefined); } finally {
        renderer.setRenderTarget(prev);
        list.forEach((o, i) => { o.material = own[i]; });
      }
      const made = fresh();
      stats.planned += made.length;
      linking.push(...made);
      return { get ready() { return made.every((p) => !linking.includes(p)); } };
    },
    /** The sky background: three.js keeps its material to itself, so draw it once, as the mirror does (no lights). */
    background() {
      const own = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      own.background = scene.background;
      const target = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      renderer.render(own, camera);
      renderer.setRenderTarget(target);
      rt.dispose();
    },
    /** Programs other code made ahead of their use (renderer.compile() in a layer, the frame behind the loading screen). */
    adopt() { const made = fresh(); stats.planned += made.length; linking.push(...made); },
    /** After `ready`, before the layers' updates (the lake mirror draws during them): hold back what is new. */
    hold() { keepHeld(); if (dirty) { dirty = false; scan(true); } },
    /** After `ready`, before each frame is drawn. */
    frame() {
      unplanned(); // linked by the mirror
      keepHeld();
      for (const o of plain) if (o.instanceColor || o._colorsTexture) { dirty = true; break; }
      if (dirty || ++sinceScan > 30) { dirty = false; sinceScan = 0; scan(true); }
      const now = performance.now(), before = flight.length;
      clock += Math.min(100, now - lastFrame); lastFrame = now;
      while (flight.length && flight[0].passed()) flight.shift();
      if (flight.length < before) usual = lag(flight.length);
      if (making?.passed()) making = null;
      const free = !making && flight.length <= Math.max(IN_FLIGHT, usual);
      const late = !free && held.some((h) => clock - h.t >= HOLD_MAX && !isEmpty(h.o));
      if (!this.rest && (free || late)) {
        if (queue.length) { compileQueue(COMPILE_MS); making = fence(gl); }
        finish(1);
        // On a first visit a first draw would stand behind the programs in the compiler's queue: after them, then.
        if (!linking.length) linkedAt = now;
        const quiet = !making && (!this.patient || now - linkedAt > PATIENCE || !linking.length);
        if (held.length && (quiet || late)) show(late);
        if (later.length && !making && quiet) drawFrom(later, 16, { one: true });
      }
      stats.held = waiting();
    },
    /** After each frame: programs three.js had to link while drawing. */
    after() {
      unplanned();
      if (this.busy) flight.push(fence(gl)); else flight.length = 0;
    },
    /** The driver is making a shader: whoever can wait with an upload should. */
    get making() { return !!making && !making.passed(); },
    get busy() { return linking.length + queue.length + waiting() + later.length; },
  };
}
