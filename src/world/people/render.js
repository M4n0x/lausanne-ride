// Draws the crowd: one mesh, one call per pass. Owner: people agent.
// The mesh itself draws nothing; after three has bound its program, buffers and textures, onAfterRender issues one
// multi-draw with an instanced part per (avatar, level of detail) in view, onAfterShadow the same for the shadow map.
// Per frame: frustum + distance test per person, level of detail by size on screen, one row of data per visible person.
// Lives on the near shadow layer (sky SHADOW_NEAR_LAYER: main camera and near cascades; no reflections, no far cascade).
// Everything is created at load time with tiny placeholders, so the programs compile with the rest of the scene; the
// model arrives from worker.js after `ready` and is uploaded piece by piece (one texture layer per frame).
import { createPeopleMaterial, PERSON_TEXELS, LIST_WIDTH } from './material.js';
import { SKELETONS, WALKS, CLIP_NAMES } from './avatars.js';
import { BIT, PEOPLE } from './looks.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';

export const LOD_RANGE = [8, 22, 60]; // m at 60° vertical field of view: 5200, 2400, 900 triangles, then about 320
export const SHADOW_RANGE = 85;       // m: beyond, a person's shadow is under a texel wide
export const SHADOW_BEHIND = 14;      // m: people just outside the view still cast into it
const LISTS = 2, MAX_PARTS = LIST_WIDTH;
const UNIT = 1 / 16000;

const toLinear = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

/** cap: people of the crowd; hall: how many more there may be under the ground (update(), third argument) */
export function createPeopleRenderer(ctx, root, crowdCap, hall = 0) {
  const cap = crowdCap + hall;
  const { THREE, renderer } = ctx;
  const gl = renderer.getContext();
  const multi = gl.getExtension('WEBGL_multi_draw');

  // ---- data textures
  const people = new THREE.DataTexture(new Float32Array(PERSON_TEXELS * cap * 4), PERSON_TEXELS, cap, THREE.RGBAFormat, THREE.FloatType);
  const listRows = 2 + Math.ceil((cap * 4) / LIST_WIDTH); // everyone in both passes, with a thing each
  const list = new THREE.DataTexture(new Uint16Array(LIST_WIDTH * listRows), LIST_WIDTH, listRows, THREE.RedIntegerFormat, THREE.UnsignedShortType);
  list.internalFormat = 'R16UI'; list.unpackAlignment = 2;
  const bones = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  for (const t of [people, list, bones]) { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; }
  const blank = new THREE.DataArrayTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, 1);
  blank.needsUpdate = true;
  const { material, depthMaterial, uniforms } = createPeopleMaterial(THREE, UNIT, { people, list, bones, atlas: blank });

  // ---- the mesh (placeholder: one empty triangle with every attribute the programs use)
  const makeGeometry = (a, index) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 4));
    g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 4, true));
    g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2, true));
    g.setAttribute('aBone', new THREE.BufferAttribute(a.bone, 4));
    g.setAttribute('aWeight', new THREE.BufferAttribute(a.weight, 4, true));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.instanceCount = 0; // three binds everything and draws nothing
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  };
  const mesh = new THREE.Mesh(makeGeometry({ position: new Int16Array(12), normal: new Int8Array(12), uv: new Uint16Array(6), bone: new Uint8Array(12), weight: new Uint8Array(12) }, new Uint32Array(3)), material);
  mesh.name = 'people';
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.customDepthMaterial = depthMaterial;
  mesh.castShadow = ctx.quality?.shadows !== false;
  mesh.receiveShadow = true;
  mesh.layers.set(SHADOW_NEAR_LAYER);
  root.add(mesh);

  // ---- multi-draw
  const part = () => ({ n: 0, counts: new Int32Array(MAX_PARTS), offsets: new Int32Array(MAX_PARTS), instances: new Int32Array(MAX_PARTS), elements: 0 });
  const passes = [part(), part()];
  const drawLoc = new WeakMap();
  function draw(r, P) {
    if (!P.n) return;
    if (multi) multi.multiDrawElementsInstancedWEBGL(gl.TRIANGLES, P.counts, 0, gl.UNSIGNED_INT, P.offsets, 0, P.instances, 0, P.n);
    else { // no gl_DrawID: one call per part
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      let loc = drawLoc.get(program);
      if (loc === undefined) drawLoc.set(program, loc = gl.getUniformLocation(program, 'uDraw'));
      for (let i = 0; i < P.n; i++) { gl.uniform1i(loc, i); gl.drawElementsInstanced(gl.TRIANGLES, P.counts[i], gl.UNSIGNED_INT, P.offsets[i], P.instances[i]); }
    }
    r.info.update(P.elements, gl.TRIANGLES, 1);
  }
  mesh.onAfterRender = (r, scene, camera, geometry, mat) => { if (mat === material) draw(r, passes[0]); };
  mesh.onAfterShadow = (r, object, camera, shadowCamera, geometry, mat) => { if (mat === depthMaterial && !below) draw(r, passes[1]); };

  // ---- the people of a metro hall: the list of the shadows is theirs as long as somebody is down there (nobody sees those shadows then)
  let below = false; const twins = [];
  /** → a mesh that draws them, in a material made from ours by `adapt` (metro/ride/surface.js); its owner puts it into the scene and disposes of it */
  function twin(adapt) {
    const m = adapt(material), old = m.onBeforeCompile, t = new THREE.Mesh(mesh.geometry, m);
    m.extensions = material.extensions; m.onBeforeCompile = (sh, r) => { old.call(m, sh, r); sh.uniforms.uPass = { value: 1 }; };
    t.name = 'people:below'; t.frustumCulled = false; t.matrixAutoUpdate = false;
    t.onAfterRender = (r) => { if (below) draw(r, passes[1]); };
    twins.push(t); return t;
  }

  // ---- model (from the worker)
  let model = null, atlas = null, layersLeft = Infinity, geometryReady = false;
  const queue = []; // uploads, one per frame
  const small = ctx.quality?.preset === 'low';
  const s3tc = gl.getExtension('WEBGL_compressed_texture_s3tc') && gl.getExtension('WEBGL_compressed_texture_s3tc_srgb');
  const compress = !!s3tc, size = small || !compress ? 512 : 1024;

  function uploadModel(m) {
    model = m;
    model.clipOf = CLIP_NAMES.map((n) => m.layout.clips[n]);
    model.col = m.avatars.map((a) => SKELETONS.indexOf(a.cls) * m.layout.stride);
    model.phone = m.entries.findIndex((e) => e.name === 'phone'); model.bag = m.entries.findIndex((e) => e.name === 'bag');
    model.pack = m.avatars.map((a) => m.entries.findIndex((e) => e.name === `pack:${a.name}`));
    layersLeft = m.avatars.length;
    queue.push(() => {
      const t = new THREE.DataTexture(m.bones, m.layout.width, m.layout.height, THREE.RGBAFormat, THREE.HalfFloatType);
      t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
      renderer.initTexture(t); uniforms.uBones.value.dispose(); uniforms.uBones.value = t; m.bones = null;
    }, () => {
      // storage of the whole atlas; the layers follow
      const levels = Math.log2(size) + 1, tex = gl.createTexture();
      renderer.state.activeTexture(gl.TEXTURE0);
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, compress ? s3tc.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT : gl.SRGB8_ALPHA8, size, size, m.avatars.length);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
      if (aniso) gl.texParameteri(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      atlas = tex;
      const wrap = new THREE.ExternalTexture(tex); uniforms.uAtlas.value = wrap;
    }, () => {
      const old = mesh.geometry;
      mesh.geometry = makeGeometry(m.attrs, m.index); for (const t of twins) t.geometry = mesh.geometry; old.dispose();
      for (const a of [...Object.values(mesh.geometry.attributes), mesh.geometry.index]) a.onUpload(function () { this.array = null; });
      m.attrs = m.index = null; geometryReady = true;
    });
  }
  function uploadLayer({ layer, mips }) {
    queue.push(() => {
      renderer.state.activeTexture(gl.TEXTURE0);
      renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, atlas);
      if (!compress) { renderer.state.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); renderer.state.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
      mips.forEach((d, l) => {
        const s = size >> l;
        if (compress) gl.compressedTexSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, layer, s, s, 1, s3tc.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT, d);
        else gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, l, 0, 0, layer, s, s, 1, gl.RGBA, gl.UNSIGNED_BYTE, d);
      });
      layersLeft--;
    });
  }
  /** Start the worker on the downloaded file; resolves with { clips } once the behaviour can start. */
  let worker = null;
  function load(buf) {
    return new Promise((resolve, reject) => {
      worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      worker.onerror = (e) => reject(new Error(e.message || 'people worker failed'));
      worker.onmessage = ({ data }) => {
        if (data.type === 'model') { uploadModel(data); resolve({ clips: crowdClips(data.layout), stride: strideOf(data) }); } else if (data.type === 'layer') uploadLayer(data);
        else { worker.terminate(); worker = null; if (data.type === 'error') reject(new Error(data.error)); }
      };
      worker.postMessage({ buf, size, compress }, [buf]);
    });
  }

  // ---- per frame
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), planes = new Float32Array(24);
  const stats = { near: 0, mid: 0, far: 0, triangles: 0, culled: 0, shadow: 0, ready: false };
  const view = { planes, cx: 0, cy: 0, cz: 0, zoom: 1 };
  /** Camera frustum planes (also used by the crowd to spawn out of view). */
  function computeView(camera) {
    camera.updateMatrixWorld();
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth);
    for (let k = 0; k < 6; k++) {
      const p = frustum.planes[k];
      planes[k * 4] = p.normal.x; planes[k * 4 + 1] = p.normal.y; planes[k * 4 + 2] = p.normal.z; planes[k * 4 + 3] = p.constant;
    }
    view.cx = camera.position.x; view.cy = camera.position.y; view.cz = camera.position.z;
    view.zoom = Math.tan(((camera.fov || 60) * Math.PI) / 360) / 0.57735;
    return view;
  }

  // clothes: garment colour ÷ the photographed garment's mean brightness, decoded once per look
  const tint = new Float32Array(cap * 12), tintKey = new Float64Array(cap).fill(NaN);
  function dress(i, from, look0, look1) {
    const q = from * 4, a = look0[q], o = i * 12, key = a + look0[q + 1] * 64 + look0[q + 2] * 7919 + look0[q + 3] * 0.37 + look1[q];
    if (tintKey[i] === key) return;
    tintKey[i] = key;
    const A = model.avatars[a];
    for (const [k, g] of [[1, A.top], [2, A.bottom], [3, null]]) {
      const c = look0[q + k], w = o + (k - 1) * 4;
      if (c < 0 || (k < 3 && !g)) { tint[w + 3] = 0; continue; }
      const s = k < 3 ? 1 / g.mean : 1;
      tint[w] = toLinear((c >> 16) & 255) * s; tint[w + 1] = toLinear((c >> 8) & 255) * s; tint[w + 2] = toLinear(c & 255) * s;
      tint[w + 3] = k < 3 ? 1 : 0.7; // strength; for things: roughness
    }
  }

  const bucketOf = new Int32Array(cap * 4), rowOf = new Int32Array(cap * 4);
  const wasAt = new Float32Array(cap * 3);
  const counts = new Int32Array(1024), firsts = new Int32Array(1024);
  /** down: the people of a metro hall, the same shape, or null.
   *  crowd: { n, active, x, y, z, h, s, animA, animB (clip id, frames, phase, weight), look0, look1 } (see crowd.js) */
  function update(crowd, v, down = null) {
    if (queue.length) queue.shift()();
    stats.ready = geometryReady && layersLeft === 0;
    passes[0].n = passes[1].n = 0; below = !!down;
    if (!stats.ready) return;
    const { cx, cy, cz } = v;
    const D = people.image.data, clips = model.clipOf, E = model.entries;
    const r2 = LOD_RANGE.map((d) => ((small ? 0.6 : 1) * d / v.zoom) ** 2), sh2 = SHADOW_RANGE ** 2, bh2 = SHADOW_BEHIND ** 2;
    const lodCount = [0, 0, 0, 0];
    let rows = 0, m = [0, 0], culled = 0;
    const SHADOW_AT = cap * 2; // second half of bucketOf / rowOf
    const add = (p, entry, lod, row) => { const j = p * SHADOW_AT + m[p]++; bucketOf[j] = entry * 4 + lod; rowOf[j] = row; };
    const each = ({ n, active, x, y, z, h, s, animA, animB, look0, look1 }, base) => { for (let i = 0; i < n; i++) {
      if (!active[i]) continue;
      const w = (base + i) * 3, mx = x[i] - wasAt[w], my = y[i] - wasAt[w + 1], mz = z[i] - wasAt[w + 2], near = mx * mx + my * my + mz * mz < 1; // (or they were elsewhere)
      wasAt[w] = x[i]; wasAt[w + 1] = y[i]; wasAt[w + 2] = z[i];
      const px = x[i], py = y[i] + 0.9 * s[i], pz = z[i], dx = px - cx, dy = py - cy, dz = pz - cz, d2 = dx * dx + dy * dy + dz * dz;
      // inside / against the camera: never fill the screen with a torso (the crowd steers walkers out of its way)
      if (d2 < 0.8 || (dx * dx + dz * dz < 0.5 && cy > y[i] - 0.3 && cy < y[i] + 1.9 * s[i])) continue;
      const r = 1.1 * s[i];
      let inside = true;
      for (let k = 0; k < 6; k++) if (planes[k * 4] * px + planes[k * 4 + 1] * py + planes[k * 4 + 2] * pz + planes[k * 4 + 3] < -r) { inside = false; break; }
      const casts = !below && mesh.castShadow && d2 < (inside ? sh2 : bh2);
      if (!inside && !casts) { culled++; continue; }
      dress(base + i, i, look0, look1);
      const row = rows++, q = i * 4, o = row * PERSON_TEXELS * 4, a = look0[q], variant = look1[q + 1];
      const ca = clipFor(animA[q], variant, look1[q]), cb = clipFor(animB[q], variant, look1[q]);
      D[o] = x[i]; D[o + 1] = y[i]; D[o + 2] = z[i]; D[o + 3] = h[i];
      D[o + 4] = s[i]; D[o + 5] = a; D[o + 6] = model.col[a]; D[o + 7] = look1[q];
      D[o + 8] = clips[ca].row; D[o + 9] = clips[ca].frames; D[o + 10] = animA[q + 2]; D[o + 11] = 0;
      D[o + 12] = clips[cb].row; D[o + 13] = clips[cb].frames; D[o + 14] = animB[q + 2]; D[o + 15] = animB[q + 3];
      for (let k = 0; k < 12; k++) D[o + 16 + k] = tint[(base + i) * 12 + k];
      D[o + 28] = near ? mx : 0; D[o + 29] = near ? my : 0; D[o + 30] = near ? mz : 0;
      const bits = look1[q + 2];
      const thing = bits & BIT.PHONE ? model.phone : bits & BIT.BAG ? model.bag : -1, pack = bits & BIT.PACK ? model.pack[a] : -1;
      if (inside) {
        const lod = d2 < r2[0] ? 0 : d2 < r2[1] ? 1 : d2 < r2[2] ? 2 : 3;
        const p = base ? 1 : 0; lodCount[lod]++;
        add(p, a, lod, row);
        if (thing >= 0 && lod < 3) add(p, thing, 0, row);
        if (pack >= 0) add(p, pack, 0, row);
      }
      if (casts) { add(1, a, d2 < r2[1] ? 2 : 3, row); if (thing >= 0 && lodNear(d2, r2)) add(1, thing, 0, row); if (pack >= 0) add(1, pack, 0, row); }
    } };
    each(crowd, 0); if (down) each(down, crowdCap);
    // sort both lists by part: counts → first entry → fill
    const U = list.image.data;
    let at = 0, tris = 0;
    for (let p = 0; p < LISTS; p++) {
      const P = passes[p], nb = E.length * 4, from = p * SHADOW_AT;
      counts.fill(0, 0, nb); P.elements = 0;
      for (let j = 0; j < m[p]; j++) counts[bucketOf[from + j]]++;
      for (let b = 0; b < nb; b++) {
        if (!counts[b]) continue;
        const L = E[b >> 2].lods[b & 3];
        P.counts[P.n] = L.count; P.offsets[P.n] = L.start * 4; P.instances[P.n] = counts[b]; P.elements += L.count * counts[b];
        U[p * LIST_WIDTH + P.n] = at; firsts[b] = at; at += counts[b]; P.n++;
      }
      for (let j = 0; j < m[p]; j++) U[2 * LIST_WIDTH + firsts[bucketOf[from + j]]++] = rowOf[from + j];
      if (!p) tris = P.elements / 3;
    }
    if (rows) people.needsUpdate = list.needsUpdate = true; // 67 + 5 kB
    stats.near = lodCount[0] + lodCount[1]; stats.mid = lodCount[2]; stats.far = lodCount[3]; stats.shadow = m[1]; stats.triangles = tris; stats.culled = culled;
  }
  const lodNear = (d2, r2) => d2 < r2[1];

  // the crowd's clip → this person's version: one of three walks; half of the people in a chat listen
  const iWalk = CLIP_NAMES.indexOf('walk'), iChat = CLIP_NAMES.indexOf('chat'), iListen = CLIP_NAMES.indexOf('listen');
  const walks = WALKS.map((w) => CLIP_NAMES.indexOf(w));
  const clipFor = (id, variant, seed) => (id === iWalk ? walks[variant] ?? iWalk : id === iChat && seed & 1 ? iListen : id);

  function setShadows(on) { mesh.castShadow = !!on; }
  function dispose() {
    worker?.terminate(); root.remove(mesh); mesh.geometry.dispose();
    material.dispose(); depthMaterial.dispose(); people.dispose(); list.dispose(); blank.dispose(); uniforms.uBones.value.dispose();
    if (atlas) gl.deleteTexture(atlas);
  }
  return { load, update, twin, computeView, dispose, setShadows, stats, mesh, compress, get model() { return model; } };
}

/** Clip table for crowd.js: `row` is the clip's id here (render.js finds the row for each skeleton and variant). */
export function crowdClips(layout) {
  return Object.fromEntries(Object.entries(layout.clips).map(([k, c]) => [k, { row: c.id, frames: c.frames, seconds: c.seconds }]));
}
/** Distance of one walk cycle for a look at scale 1 (m), so feet don't slide. */
export const strideOf = ({ layout }) => (L) => layout.travel[PEOPLE[L.avatar].cls][WALKS[L.walk]];
