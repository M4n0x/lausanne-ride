// Compiles shader programs before anything is drawn with them. Owner: perf.
//
// three.js links a program the first time a material is drawn and then waits for the driver: 50-300 ms frames while the
// late layers arrive. Here every new object is found before its first frame, all the programs it will need are linked in
// parallel (KHR_parallel_shader_compile), and it is shown once they are ready:
//   - the scene target variant (main.js makes renderer.compile() always compile for it),
//   - its shadow caster (each caster gets an explicit customDepthMaterial, see depthFor),
//   - for what the lake mirrors, the variant with the mirror's clipping plane.
// While loading nothing is hidden; settle() waits for everything before `ready`. After that new objects are held back
// (layers.mask = 0, so `visible` stays the layer's own switch) and shown one after another, which also spreads their uploads.
//
// What this cannot help: a material that is already on screen and changes its defines (a map appears, `needsUpdate`).
// That still links while drawing. Give such materials neutral maps from the start: pbrMaps() in core/pbr.js.
// Every program that was linked while drawing after `ready` is listed in stats.unplanned (tools/console-check.mjs).
import * as THREE from 'three';
import { uploadTexture, isUploaded } from './upload.js';

const COMPILE_MS = 5;       // per frame, after `ready`
const UPLOAD_BYTES = 6e6;   // per frame, geometry of the objects being shown
const HOLD_MAX = 4000;      // ms: show an object after this even if its programs are not ready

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
const isDrawable = (o) => (o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.material;

// ------------------------------------------------------------------ shadow casters
// three.js draws all casters with one shared depth material and links a new variant whenever the kind of object changes.
// An own depth material per kind keeps its program for good, so it can be compiled ahead. Same settings, same shadows.
const depthMaterials = new Map();
export function depthFor(o) {
  const m = o.material;
  if (!m || Array.isArray(m) || m.displacementMap) return null;
  const cut = m.alphaTest > 0 || m.alphaToCoverage; // reads the material's own map
  const key = `${variantOf(o)}|${m.shadowSide ?? 's' + m.side}|${m.map ? 'm' + m.map.channel : ''}|${cut ? m.uuid : ''}`;
  let d = depthMaterials.get(key);
  if (!d) {
    d = new THREE.MeshDepthMaterial();
    d.name = 'shadow';
    // what WebGLShadowMap sets before drawing; needed now, because the program depends on it
    d.side = m.shadowSide ?? { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }[m.side];
    d.map = m.map;
    if (cut) { d.alphaMap = m.alphaMap; d.alphaTest = m.alphaToCoverage ? 0.5 : m.alphaTest; }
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
 * @param {{ renderer, scene, camera, compile: function, compileCanvas: function, mirrored?: (o) => boolean, clip?: () => object[] }} env
 *   compile: renderer.compile() for the current target, by default the scene target;  compileCanvas: for the canvas
 *   mirrored: is this object drawn by the lake mirror;  clip: its clipping planes
 */
export function createWarmUp({ renderer, scene, camera, compile: compileScene, compileCanvas, mirrored = () => false, clip = () => null }) {
  const gl = renderer.getContext();
  const seen = new WeakMap();      // object → key of the last look
  const compiled = new WeakMap();  // material → Map of its variants → { waits: programs to wait for, null: not compiled yet }
  const programs = new Set();      // programs whose first use is over (or under way)
  const geometries = new WeakSet();
  const linking = [];              // programs being linked
  const plain = new Set();         // instanced and batched meshes without colours: the first setColorAt() changes their program
  const held = [];                 // { o, mask, t, kinds: entries of `compiled` }
  const queue = [];                // objects to compile
  const stats = { planned: 0, unplanned: [], failed: [], held: 0 };
  const bare = new THREE.Scene();  // the shadow pass has no fog and no environment
  let dirty = true, sinceScan = 0;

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

  /** Report a program that did not link (renderer.debug.checkShaderErrors is off: it makes every first use wait). */
  function check(p) {
    if (gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost()) return;
    const logs = [p.vertexShader, p.fragmentShader].map((s) => gl.getShaderInfoLog(s)?.trim()).filter(Boolean);
    const text = `shader "${nameOf(p) || p.type}" does not link: ${gl.getProgramInfoLog(p.program)?.trim()} ${logs.join(' | ')}`;
    stats.failed.push(text);
    console.error(`[warm] ${text}`);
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
    const lake = objects.filter(mirrored), planes = lake.length ? clip() : null;
    if (planes) { // the number of clipping planes is part of the program
      const prev = renderer.clippingPlanes;
      renderer.clippingPlanes = planes;
      try { compile(lake, scene); } finally { renderer.clippingPlanes = prev; }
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
    const v = key.slice(0, key.indexOf('|')) + (mirrored(o) ? 'M' : ''), kinds = [];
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
      const key = keyOf(o), last = seen.get(o);
      if (last === key) return;
      seen.set(o, key);
      const kinds = kindsOf(o, key), first = last === undefined || plain.has(o);
      if ((o.isInstancedMesh && !o.instanceColor) || (o.isBatchedMesh && !o._colorsTexture)) plain.add(o); else plain.delete(o);
      if (first && hide && o.layers.mask !== 0) { held.push({ o, mask: o.layers.mask, t: performance.now(), kinds }); o.layers.mask = 0; }
      if (kinds.news) queue.push(o);
      else if (o.castShadow) setDepth(o);
    });
  }

  function compileQueue(budget) {
    const t = performance.now();
    while (queue.length) {
      const batch = queue.splice(0, budget === Infinity ? queue.length : 3);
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
    for (let i = 0; i < linking.length && n > 0;) {
      const p = linking[i];
      if (!p.usedTimes || !p.program) { linking.splice(i, 1); continue; } // released meanwhile
      if (!p.isReady()) { i++; continue; }
      linking.splice(i, 1);
      check(p);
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

  function show() {
    const now = performance.now();
    let left = UPLOAD_BYTES;
    for (let i = 0; i < held.length && left > 0;) {
      const h = held[i];
      const ready = h.kinds.every((k) => k.waits && k.waits.every((p) => !linking.includes(p)));
      if (!ready && now - h.t < HOLD_MAX) { i++; continue; }
      const key = keyOf(h.o);
      if (seen.get(h.o) !== key) { // its layer went on building it meanwhile (first instance colours, shadows on)
        seen.set(h.o, key);
        h.kinds = kindsOf(h.o, key);
        if (h.kinds.news) { queue.push(h.o); i++; continue; }
        if (h.o.castShadow) setDepth(h.o);
      }
      if (!h.maps) { // its textures first, within the shared budget
        const list = ready ? texturesOf(h.o) : [];
        h.maps = { left: list.length };
        for (const t of list) uploadTexture(renderer, t).catch(() => {}).then(() => { h.maps.left--; });
      }
      if (h.maps.left > 0 && now - h.t < HOLD_MAX) { i++; continue; }
      left -= geometryBytes(h.o.geometry);
      if (h.o.layers.mask === 0) h.o.layers.mask = h.mask;
      held.splice(i, 1);
    }
  }

  return {
    stats,
    /** The layers of an object, also while it is held back (its mask is 0 then). */
    maskOf(o) { return o.layers.mask || (held.find((h) => h.o === o)?.mask ?? 0); },
    /** While loading: compile what is there so far. */
    look() { dirty = false; scan(false); compileQueue(Infinity); },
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
    /** The sky background: three.js keeps its material to itself, so draw it once, as the mirror does (clipped, no lights). */
    background() {
      const own = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
      own.background = scene.background;
      const target = renderer.getRenderTarget(), planes = renderer.clippingPlanes;
      renderer.setRenderTarget(rt);
      renderer.clippingPlanes = clip() ?? planes;
      renderer.render(own, camera);
      renderer.clippingPlanes = planes;
      renderer.setRenderTarget(target);
      rt.dispose();
    },
    /** Programs other code made ahead of their use (renderer.compile() in a layer, the frame behind the loading screen). */
    adopt() { const made = fresh(); stats.planned += made.length; linking.push(...made); },
    /** After `ready`, before the layers' updates (the lake mirror draws during them): hold back what is new. */
    hold() { if (dirty) { dirty = false; scan(true); } },
    /** After `ready`, before each frame is drawn. */
    frame() {
      this.after(); // linked by the mirror
      for (const o of plain) if (o.instanceColor || o._colorsTexture) { dirty = true; break; }
      if (dirty || ++sinceScan > 30) { dirty = false; sinceScan = 0; scan(true); }
      if (queue.length) compileQueue(COMPILE_MS);
      finish(1);
      if (held.length) show();
      stats.held = held.length;
    },
    /** After each frame: programs three.js had to link while drawing. */
    after() {
      for (const p of fresh()) { stats.unplanned.push({ id: p.id, type: p.type, name: nameOf(p) }); linking.push(p); }
    },
    get busy() { return linking.length + queue.length + held.length; },
  };
}
