// Planar reflection of the scene in the lake (Wave 5). Owner: water agent.
//
// A mirrored camera (three's Reflector maths, plane y = lake level) renders a reduced scene into a
// half-resolution HDR target:
//   - scene.background (sky)                                   1 call
//   - whitelisted layer roots: horizon (Alps, far shores), clouds, boats, trees; our quay walls; near Ouchy its landmarks
//     (the château's roof and tower are what one recognises in the water)
//   - a one-mesh stand-in for the city: core terrain + building blocks (pipeline/water/build_reflect.py)
// Everything else (terrain chunks, buildings, trees, props, water) is hidden for the pass. The
// near plane lies on the water and drops what is under it (the lake bed would otherwise be mirrored above it).
// The water shader projects its world position with `matrix` and distorts the lookup by the wave normal.
//
// Haze: the mirrored camera sits as far below the lake as the real one is above it, and every aerial-
// perspective shader (fog chunks, clouds) integrates the lake haze from `cameraPosition` — whose density
// grows exponentially below the lake (milky / brown reflections from the air). For the pass the
// `cameraPosition` uniform (camera.matrixWorld) is put on the lake surface under the camera; the view
// (matrixWorldInverse) stays the true mirror view. The water shader adds the camera → water haze itself.
// The sky background is drawn first with the true matrix (three centres its box on camera.matrixWorld).
import { slice } from '../../core/slice.js';
import earcut from 'earcut';

export const INCLUDE = ['layer:sky', 'layer:horizon', 'layer:clouds', 'layer:boats', 'layer:trees', 'layer:hero-ouchy', 'water:quays'];
// Draw calls, chosen by camera height:
//   always       sky background 1, clouds 1, Alps / far shores 1, city stand-in 1, quay walls 1, mid trees 1, boats 1
//   street level near trees 1, the landmarks of Ouchy within OUCHY_NEAR (+ the paddle steamer when beside it)
// Skipped: what is sub-pixel or under the ripples in the mirror image (far tree impostors, far towns, the
// 5 km ring terrain behind the city stand-in, distant boat LODs), what lies on the water (pontoons, wakes),
// and the rider.
const SKIP = ['trees:far', 'horizon:buildings', 'horizon:ring', 'boats-lod1', 'boats-lod2', 'boats-pontoons', 'boats-wakes'];
const LOW_CAMERA = 40;    // m above the lake: street level
const STEAMER_NEAR = 450; // m
const OUCHY = [-480, 780], OUCHY_NEAR = 700; // m
// The landmarks drawn by hero-ouchy (x, z, radius): the stand-in has no block there, it would hide them.
const LANDMARKS = [[-515.6, 824.6, 24], [-575.4, 740.7, 40], [-297, 697.5, 50], [-448.5, 762, 12]];

/** Parse reflect.bin.gz → BufferGeometry (positions, normals, sRGB vertex colours). */
export function buildProxyGeometry(THREE, buffer, lake) {
  const dv = new DataView(buffer);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'CMR1') throw new Error(`reflect proxy: bad magic ${magic}`);
  const cols = dv.getUint32(4, true), rows = dv.getUint32(8, true);
  const x0 = dv.getFloat32(12, true), z0 = dv.getFloat32(16, true), res = dv.getFloat32(20, true);
  const nb = dv.getUint32(24, true);
  let o = 28;
  const N = cols * rows;
  const H = new Float32Array(N);
  for (let k = 0; k < N; k++) H[k] = 300 + dv.getUint16(o + 2 * k, true) * 0.01;
  o += 2 * N;
  const gridRGB = new Uint8Array(buffer, o, 3 * N);
  o += 3 * N;

  // first pass: count building vertices / indices
  const recs = [];
  let bv = 0, bi = 0;
  for (let b = 0, p = o; b < nb; b++) {
    const n = dv.getUint16(p, true);
    let cx = 0, cz = 0;
    for (let k = 0; k < n; k++) { cx += dv.getInt16(p + 12 + 4 * k, true) * 0.05 / n; cz += dv.getInt16(p + 14 + 4 * k, true) * 0.05 / n; }
    if (!LANDMARKS.some(([x, z, r]) => Math.hypot(cx - x, cz - z) < r)) {
      recs.push(p);
      bv += n * 4 + n; bi += n * 6 + (n - 2) * 3;
    }
    p += 12 + 4 * n;
  }
  const vCount = N + bv;
  const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3);
  const col = new Uint8Array(vCount * 3);
  const idx = new Uint32Array((cols - 1) * (rows - 1) * 6 + bi);
  let v = 0, ii = 0;
  // terrain grid (triangulation as the heightfield contract: up-facing (A, C, B), (B, C, D))
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = j * cols + i;
    const hl = H[j * cols + Math.max(0, i - 1)], hr = H[j * cols + Math.min(cols - 1, i + 1)];
    const hu = H[Math.max(0, j - 1) * cols + i], hd = H[Math.min(rows - 1, j + 1) * cols + i];
    const nx = -(hr - hl) / (2 * res), nz = -(hd - hu) / (2 * res), l = Math.hypot(nx, 1, nz);
    pos[k * 3] = x0 + i * res; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = z0 + j * res;
    nor[k * 3] = nx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = nz / l;
    col[k * 3] = gridRGB[k * 3]; col[k * 3 + 1] = gridRGB[k * 3 + 1]; col[k * 3 + 2] = gridRGB[k * 3 + 2];
  }
  v = N;
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const A = j * cols + i, B = A + 1, C = A + cols, D = C + 1;
    idx[ii++] = A; idx[ii++] = C; idx[ii++] = B; idx[ii++] = B; idx[ii++] = C; idx[ii++] = D;
  }
  const put = (x, y, z, nx, ny, nz, r, g, bb) => {
    pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
    nor[v * 3] = nx; nor[v * 3 + 1] = ny; nor[v * 3 + 2] = nz;
    col[v * 3] = r; col[v * 3 + 1] = g; col[v * 3 + 2] = bb;
    return v++;
  };
  for (const p of recs) {
    const n = dv.getUint16(p, true);
    const base = 300 + dv.getUint16(p + 2, true) * 0.01, top = 300 + dv.getUint16(p + 4, true) * 0.01;
    // walls a little darker than the plaster: seen from just above the water they are mostly in their own
    // shade / under eaves and balconies, and a pale block band reads wrong in the ripples
    const wr = dv.getUint8(p + 6) * 0.74, wg = dv.getUint8(p + 7) * 0.74, wb = dv.getUint8(p + 8) * 0.76;
    const rr = dv.getUint8(p + 9), rg = dv.getUint8(p + 10), rb = dv.getUint8(p + 11);
    const ring = new Float64Array(2 * n);
    for (let k = 0; k < 2 * n; k++) ring[k] = dv.getInt16(p + 12 + 2 * k, true) * 0.05;
    // signed area in the x-east / z-south plane: > 0 means clockwise seen from above (y up)
    let area = 0;
    for (let k = 0; k < n; k++) {
      const a = k * 2, b = ((k + 1) % n) * 2;
      area += ring[a] * ring[b + 1] - ring[b] * ring[a + 1];
    }
    const cw = area > 0;
    for (let k = 0; k < n; k++) {
      const a = k * 2, b = ((k + 1) % n) * 2;
      const ax = ring[a], az = ring[a + 1], bx = ring[b], bz = ring[b + 1];
      const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1;
      // (−dz, dx) is the right-hand side walking a→b seen from above; outward is the left for a
      // clockwise ring, the right for a counter-clockwise one
      let nx = -dz / l, nz = dx / l;
      if (cw) { nx = -nx; nz = -nz; }
      const s0 = put(ax, base, az, nx, 0, nz, wr, wg, wb);
      const s1 = put(bx, base, bz, nx, 0, nz, wr, wg, wb);
      const s2 = put(bx, top, bz, nx, 0, nz, wr, wg, wb);
      const s3 = put(ax, top, az, nx, 0, nz, wr, wg, wb);
      // CCW seen from outside
      if (cw) { idx[ii++] = s0; idx[ii++] = s2; idx[ii++] = s1; idx[ii++] = s0; idx[ii++] = s3; idx[ii++] = s2; } else { idx[ii++] = s0; idx[ii++] = s1; idx[ii++] = s2; idx[ii++] = s0; idx[ii++] = s2; idx[ii++] = s3; }
    }
    const r0 = v;
    for (let k = 0; k < n; k++) put(ring[k * 2], top, ring[k * 2 + 1], 0, 1, 0, rr, rg, rb);
    const tri = earcut(ring, null, 2);
    // up-facing (CCW from above): with z pointing south, CCW from above is clockwise in (x, z) → flip if needed
    for (let t = 0; t < tri.length; t += 3) {
      const a = tri[t], b = tri[t + 1], c = tri[t + 2];
      const cross = (ring[b * 2] - ring[a * 2]) * (ring[c * 2 + 1] - ring[a * 2 + 1]) - (ring[b * 2 + 1] - ring[a * 2 + 1]) * (ring[c * 2] - ring[a * 2]);
      if (cross < 0) { idx[ii++] = r0 + a; idx[ii++] = r0 + b; idx[ii++] = r0 + c; } else { idx[ii++] = r0 + a; idx[ii++] = r0 + c; idx[ii++] = r0 + b; }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos.subarray(0, v * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor.subarray(0, v * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(col.subarray(0, v * 3), 3, true));
  g.setIndex(new THREE.BufferAttribute(idx.subarray(0, ii), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/**
 * Move the near plane of a camera onto `plane` (in the world; the side its normal points to stays): the projection cuts off
 * what is under the water. A clipping plane does the same, but with it every material in the mirror needs a second shader.
 * After E. Lengyel, Oblique View Frustum Depth Projection and Clipping; for both directions of depth.
 */
export function nearPlaneAt(camera, plane) {
  const { normal: n, constant: d } = plane.clone().applyMatrix4(camera.matrixWorldInverse), e = camera.projectionMatrix.elements, w = camera.far;
  const corner = w * (n.x * (Math.sign(n.x) + e[8]) / e[0] + n.y * (Math.sign(n.y) + e[9]) / e[5] - n.z) + d; // the far corner highest above it
  if (corner <= 0) return; // it looks at the water from below: nothing to see
  const back = camera.reversedDepth, s = back ? -w / corner : 2 * w / corner; // that corner keeps the depth of the far plane
  e[2] = s * n.x; e[6] = s * n.y; e[10] = s * n.z + (back ? -1 : 1); e[14] = s * d;
}

export function createReflection(ctx, { lake, scale = 0.5 }) {
  const { THREE, renderer, scene } = ctx;
  const rt = new THREE.WebGLRenderTarget(2, 2, {
    // mips: unresolved far-away waves blur the reflection (the shader picks a level by distance)
    type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: true, generateMipmaps: true,
  });
  rt.texture.name = 'water:reflection';
  const cam = new THREE.PerspectiveCamera();
  cam.name = 'water:reflection-camera';
  cam.matrixWorldAutoUpdate = false; // matrixWorld / matrixWorldInverse are set by hand (see Haze)
  const bgScene = new THREE.Scene();
  bgScene.matrixWorldAutoUpdate = false;
  const matrix = new THREE.Matrix4();
  const surface = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(lake - 0.15));
  const size = new THREE.Vector2();
  const camPos = new THREE.Vector3(), lookAt = new THREE.Vector3(), target = new THREE.Vector3(), view = new THREE.Vector3();
  const rot = new THREE.Matrix4();
  const N = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(0, lake, 0);
  const hidden = [];
  const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4();
  const steamerPos = (m) => { m.getMatrixAt(0, tmpM); const e = tmpM.elements; return [e[12], e[13], e[14]]; };

  // city stand-in (loaded after ready)
  let proxy = null;
  const proxyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  proxyMat.onBeforeCompile = (shader) => {
    // vertex colours are sRGB bytes: decode to linear
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_COLOR\nvColor.rgb = pow(vColor.rgb, vec3(2.2));\n#endif');
  };
  proxyMat.customProgramCacheKey = () => 'water-reflect-proxy-v1';
  async function loadProxy() {
    const buf = await ctx.assets.loadBinary('water/reflect.bin.gz');
    await slice(); // one late layer builds at a time
    const geom = buildProxyGeometry(THREE, buf, lake);
    proxy = new THREE.Mesh(geom, proxyMat);
    proxy.name = 'water:reflect-proxy';
    proxy.visible = false;
    proxy.matrixAutoUpdate = false;
    proxy.updateMatrixWorld(true);
    scene.add(proxy);
    return proxy;
  }

  // GPU time of the pass (EXT_disjoint_timer_query_webgl2), for the budget report
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const queries = [];
  const stats = { gpuMs: null, calls: 0, triangles: 0, frames: 0 };

  function render(camera) {
    // the camera under the water (splash cam) or looking straight along it: skip
    camPos.setFromMatrixPosition(camera.matrixWorld);
    if (camPos.y <= lake + 0.05) return false;
    renderer.getDrawingBufferSize(size);
    const w = Math.max(16, Math.round(size.x * scale)), h = Math.max(16, Math.round(size.y * scale));
    if (rt.width !== w || rt.height !== h) rt.setSize(w, h);

    // mirrored camera (three's Reflector)
    view.subVectors(P, camPos).reflect(N).negate().add(P);
    rot.extractRotation(camera.matrixWorld);
    lookAt.set(0, 0, -1).applyMatrix4(rot).add(camPos);
    target.subVectors(P, lookAt).reflect(N).negate().add(P);
    cam.position.copy(view);
    cam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N);
    cam.matrixWorld.setPosition(view); // lookAt() reads the eye from matrixWorld (not auto-updated here)
    cam.lookAt(target);
    cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = camera.far;
    cam.layers.mask = camera.layers.mask; // the landmarks live on the near-shadow layer
    cam.updateProjectionMatrix();
    cam.updateMatrix();
    cam.matrixWorld.copy(cam.matrix);
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // reduced scene
    hidden.length = 0;
    for (const c of scene.children) {
      if (!c.visible || c === proxy) continue;
      if (INCLUDE.includes(c.name) || c.isLight || c.isCamera) continue;
      c.visible = false; hidden.push(c);
    }
    // sub-pixel in the mirror image (the proxy's orthophoto colours carry them): far tree impostors, the
    // far towns of the horizon ring
    for (const name of SKIP) {
      const o = scene.getObjectByName(name);
      if (o?.visible) { o.visible = false; hidden.push(o); }
    }
    const low = camPos.y < lake + LOW_CAMERA;
    const off = (o) => { if (o?.visible) { o.visible = false; hidden.push(o); } };
    if (!low) off(scene.getObjectByName('trees:near'));
    if (!low || Math.hypot(camPos.x - OUCHY[0], camPos.z - OUCHY[1]) > OUCHY_NEAR) off(scene.getObjectByName('layer:hero-ouchy'));
    const steamer = scene.getObjectByName('boats-steamer');
    if (steamer?.visible) {
      if (steamer.isInstancedMesh && steamer.count > 0) tmpV.set(...steamerPos(steamer)); else steamer.getWorldPosition(tmpV);
      if (!low || Math.hypot(tmpV.x - camPos.x, tmpV.z - camPos.z) > STEAMER_NEAR) off(steamer);
    }
    if (proxy) proxy.visible = true;

    const prevTarget = renderer.getRenderTarget();
    const prevShadow = renderer.shadowMap.autoUpdate;
    const prevXr = renderer.xr.enabled;
    const prevAutoReset = renderer.info.autoReset;
    renderer.info.autoReset = false;
    const c0 = renderer.info.render.calls, t0 = renderer.info.render.triangles;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(rt);
    renderer.state.buffers.depth.setMask(true);
    let q = null;
    if (ext && queries.length < 4) { q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    renderer.clear();
    // 1. sky background with the true mirror matrix
    const bg = scene.background;
    const prevAutoClear = renderer.autoClear;
    if (bg) {
      bgScene.background = bg;
      bgScene.backgroundIntensity = scene.backgroundIntensity;
      bgScene.backgroundBlurriness = scene.backgroundBlurriness;
      bgScene.backgroundRotation.copy(scene.backgroundRotation);
      renderer.render(bgScene, cam);
      bgScene.background = null;
    }
    // 2. the reduced scene, cameraPosition on the lake surface under the camera (haze from the water)
    renderer.autoClear = false;
    scene.background = null;
    nearPlaneAt(cam, surface);
    cam.matrixWorld.elements[12] = camPos.x;
    cam.matrixWorld.elements[13] = lake + 0.5;
    cam.matrixWorld.elements[14] = camPos.z;
    renderer.render(scene, cam);
    scene.background = bg;
    renderer.autoClear = prevAutoClear;
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); queries.push(q); }
    stats.calls = renderer.info.render.calls - c0;
    stats.triangles = renderer.info.render.triangles - t0;
    renderer.info.autoReset = prevAutoReset;
    renderer.setRenderTarget(prevTarget);
    renderer.shadowMap.autoUpdate = prevShadow;
    renderer.xr.enabled = prevXr;

    for (const c of hidden) c.visible = true;
    if (proxy) proxy.visible = false;
    if (ext) {
      while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
        const qq = queries.shift();
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          const ms = gl.getQueryParameter(qq, gl.QUERY_RESULT) / 1e6;
          stats.gpuMs = stats.gpuMs === null ? ms : stats.gpuMs * 0.9 + ms * 0.1;
        }
        gl.deleteQuery(qq);
      }
    }
    stats.frames++;
    return true;
  }

  return {
    texture: rt.texture,
    matrix,
    stats,
    loadProxy,
    render,
    /** Size of the mirror image relative to the drawing buffer (quality tiers). */
    setScale(s) { scale = s; },
    get proxy() { return proxy; },
    dispose() {
      rt.dispose(); proxyMat.dispose();
      if (proxy) { scene.remove(proxy); proxy.geometry.dispose(); }
    },
  };
}
