// Shore layer (w19): what stands and lies along the lake at Ouchy, from the jetties to the blocks of the banks, and the basins
// with an outline (Place de la Navigation). Data and measuring: pipeline/shore/README.md. What the rider stands on: colliders.js.
//
// Draw calls: one mesh per group and material (geometry.js buildAll), only groups in view and within reach; the blocks are one
// pair of instanced meshes, put in order by cells whenever the camera has moved (sky/casters.js orderCells). Everything is built after the first frame, in slices.
import { pbrMaps } from '../../core/pbr.js';
import { run, slice } from '../../core/slice.js';
import { SHADOW_NEAR_LAYER } from '../sky/math.js';
import { castFirst, nearSunLine, orderCells } from '../sky/casters.js';
import { SHORE_FILE, away, drawn, splashes, stones } from './layout.js';
import { MATS, OLYMPIC, buildAll, blockGeometry } from './geometry.js';
import { RUN, TILE, grooveTexture, olympicFlags } from './olympic.js';
import { FILM } from './montbenon.js';
import { poolMaterial, jetMesh, poolTick } from '../water/pool.js';
import { leafy } from '../walls/leaves.js';
import { createFlagMaterial, createFlagSet } from '../flags/cloth.js';

const PBR = { // set, tile (m), mean albedo (linear): the vertex colour is the real albedo
  stone: { set: 'props-limestone', tile: 1.8, mean: [0.396, 0.371, 0.311] },
  wood: { set: 'road-wood', tile: 2.0, mean: [0.122, 0.092, 0.063], gain: 0.42 },
  concrete: { set: 'road-concrete', tile: 2.7, mean: [0.266, 0.238, 0.162] },
  water: { set: 'road-setts', tile: 2.0, mean: [0.302, 0.276, 0.231] },
  film: { set: 'road-concrete', tile: 2.7, mean: [0.266, 0.238, 0.162] },   // a few centimetres of water on the concrete of Montbenon
};
const REACH = 900;          // m: groups farther than this are not drawn
const BLOCK_REACH = 700, BLOCK_CAST = 110;   // half a metre of stone throws no shadow one can see from farther
const CELL = 16, MOVE = 4, TURN = 6 * Math.PI / 180;    // m, m, rad: from here on the blocks are put in order again

function materials(ctx) {
  const { THREE } = ctx, out = {};
  for (const name of MATS) {
    const m = name === 'water' ? poolMaterial(ctx, { depth: 0.2 }) : name === 'film' ? poolMaterial(ctx, { name: 'film', depth: FILM * 0.7, tile: PBR.film.tile, mean: PBR.film.mean }) : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: { paint: 0.45, pave: 0.85 }[name] ?? 0.88, metalness: 0 });
    m.name = `shore:${name}`;
    if (name === 'pave' || name === 'water') { m.polygonOffset = true; m.polygonOffsetFactor = -6; m.polygonOffsetUnits = -6; }
    if (name === 'flute' || name === 'curtain') {       // grooves of the Olympic Museum's fountain; the water runs down the second one
      const t = grooveTexture(name === 'curtain'), tex = (data, srgb) => { const x = new THREE.DataTexture(data, t.size, t.size); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(1 / TILE, 1 / TILE); x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; x.needsUpdate = true; return x; };
      m.map = tex(t.map, true); m.normalMap = tex(t.normal, false);
      m.roughness = name === 'curtain' ? 0.35 : 0.88;
    }
    if (name === 'leaves') leafy(m);
    const p = PBR[name];
    if (p) pbrMaps(ctx, m, p.set, {
      repeat: [1 / p.tile, 1 / p.tile], slots: name === 'water' || name === 'film' ? ['map'] : ['map', 'normalMap'],
      apply: () => { const g = p.gain ?? 1; m.color.setRGB(g / p.mean[0], g / p.mean[1], g / p.mean[2]); },
    });
    out[name] = m;
  }
  return out;
}

/** Grey limestone, dark and green where the lake wets it. */
function blockMaterial(ctx, lake) {
  const { THREE } = ctx, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  m.name = 'shore:blocks';
  m.onBeforeCompile = (s) => {
    s.uniforms.uLake = { value: lake };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uLake; varying vec3 vSW; float sWet;
float sH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(sH(i), sH(i + vec3(1, 0, 0)), f.x), mix(sH(i + vec3(0, 1, 0)), sH(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(sH(i + vec3(0, 0, 1)), sH(i + vec3(1, 0, 1)), f.x), mix(sH(i + vec3(0, 1, 1)), sH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 sp = vec3(mod(vSW.x, 64.0), vSW.y - uLake, mod(vSW.z, 64.0)); float a = sN(sp * 3.1), b = sN(sp * 11.0), px = length(fwidth(sp));
    diffuseColor.rgb *= 0.74 + 0.34 * a + 0.22 * (b - 0.5) * (1.0 - smoothstep(0.03, 0.12, px));
    sWet = 1.0 - smoothstep(0.10, 0.34, sp.y + 0.16 * (a - 0.5));
    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.45, 0.36), sWet); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.92, 0.45, sWet);');
  };
  m.customProgramCacheKey = () => 'shore-blocks-v1';
  return m;
}

export default {
  name: 'shore',
  async load(ctx) {
    const { THREE, scene, events } = ctx, root = new THREE.Group(), hf = ctx.heightfield;
    root.name = 'layer:shore';
    scene.add(root);
    let alive = true, started = false, mats = null, block = null, flagMats = null, flagSet = null;
    const items = [], stats = { groups: {}, blocks: 0, triangles: 0 };
    let water = null;

    async function build() {
      const data = await ctx.assets.loadJSON(SHORE_FILE);
      water = splashes(data);
      await slice();
      if (!alive) return;
      const ground = (x, z) => hf.getHeight(x, z);
      mats = materials(ctx);
      const groups = [];
      await run((function* () { for (const g of buildAll(data, ground)) { if (g) groups.push(g); yield; } })());
      if (!alive) return;
      for (const { name, kit, at, from, reach } of groups) {
        for (const mat of MATS) {
          const p = kit.parts[mat];
          if (!p.pos.length) continue;
          const g = new THREE.BufferGeometry();
          for (const [n, a, s] of [['position', p.pos, 3], ['normal', p.nrm, 3], ['color', p.col, 3], ['uv', p.uv, 2]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
          g.computeBoundingSphere();
          const mesh = new THREE.Mesh(g, mats[mat]);
          mesh.name = `shore:${name}:${mat}`;
          mesh.receiveShadow = true;
          mesh.matrixAutoUpdate = false;
          mesh.layers.set(SHADOW_NEAR_LAYER);
          root.add(mesh);
          items.push({ mesh, at, from, reach: reach ?? (name.startsWith('fountain') ? 350 : REACH), cast: mat !== 'water' && mat !== 'pave' && mat !== 'film' });
        }
        if (kit.jets?.length) {
          const mesh = jetMesh(ctx, kit.jets);
          mesh.layers.set(SHADOW_NEAR_LAYER);
          root.add(mesh);
          items.push({ mesh, at, from, reach: reach ?? 420, cast: false });
        }
        stats.groups[name] = Math.round(kit.triangles);
        stats.triangles += Math.round(kit.triangles);
        await slice();
      }
      // Animated cloth flags on the four masts of the Olympic Museum fountain
      const oFlags = olympicFlags();
      if (oFlags.length) {
        flagMats = createFlagMaterial(THREE, 'shore:flags:cloth');
        flagSet = createFlagSet(THREE, oFlags, flagMats, { name: 'shore:fountain-olympic:flags', shadows: !!ctx.quality?.shadows, nearShadow: true });
        root.add(flagSet.mesh);
        items.push({ mesh: flagSet.mesh, at: [-42, 765], from: 0, reach: OLYMPIC.reach, cast: true });
      }
      const S = stones(data, ground), cells = new Map();
      await slice();
      for (const s of S) { const key = `${Math.floor(s.x / CELL)},${Math.floor(s.z / CELL)}`; if (!cells.has(key)) cells.set(key, []); cells.get(key).push(s); }
      const bg = blockGeometry(), geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(bg.position, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(bg.normal, 3));
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Z = new THREE.Vector3();
      const matrix = new Float32Array(S.length * 16), color = new Float32Array(S.length * 3), box = new THREE.Box3(), ball = new THREE.Sphere(), list = [];
      let i = 0;
      for (const own of cells.values()) {
        const from = i;
        box.makeEmpty();
        for (const s of own) {
          const r = (n) => ((s.seed * (n * 2 + 1) * 7919) % 1000) / 1000;
          E.set((r(1) - 0.5) * 0.7, r(2) * 6.283, (r(3) - 0.5) * 0.7);
          M.compose(V.set(s.x, s.y, s.z), Q.setFromEuler(E), Z.set(s.r * (1.5 + 0.6 * r(4)), s.r * (1.05 + 0.4 * r(5)), s.r * (1.3 + 0.5 * r(6)))).toArray(matrix, i * 16);
          const l = 0.20 + 0.17 * r(7), w = 0.012 * (r(8) - 0.35);
          color.set([l + w, l, l * 0.93 - w], i * 3);
          box.expandByPoint(V); i++;
        }
        box.getBoundingSphere(ball);
        list.push({ x: ball.center.x, y: ball.center.y, z: ball.center.z, r: ball.radius + 2, from, n: own.length });
      }
      const mat = blockMaterial(ctx, data.lake), [near, far] = ['near', 'far'].map((name) => {
        const mesh = new THREE.InstancedMesh(geo, mat, S.length);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(S.length * 3), 3);
        for (const a of [mesh.instanceMatrix, mesh.instanceColor]) a.setUsage(THREE.DynamicDrawUsage);
        mesh.name = `shore:blocks:${name}`;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.layers.set(SHADOW_NEAR_LAYER);
        root.add(mesh);
        return mesh;
      });
      castFirst(ctx, near);
      block = { near, far, list, matrix, color, at: new THREE.Vector3(1e9, 0, 0), dir: new THREE.Vector3(), fov: 0, aspect: 0 };
      stats.blocks = S.length;
      stats.blockTriangles = bg.position.length / 9;
    }
    const now = new THREE.Vector3(), look = new THREE.Vector3();
    function arrange() {
      const { camera, layers } = ctx, b = block;
      camera.getWorldPosition(now); camera.getWorldDirection(look);
      b.near.castShadow = !!ctx.quality?.shadows;
      if (now.distanceToSquared(b.at) < MOVE * MOVE && look.dot(b.dir) > Math.cos(TURN) && Math.abs(camera.fov - b.fov) < 2 && camera.aspect === b.aspect) return;
      b.at.copy(now); b.dir.copy(look); b.fov = camera.fov; b.aspect = camera.aspect;
      const sun = layers?.sky?.sunDir, half = Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.hypot(1, camera.aspect)) + 0.05;
      const o = orderCells(b.list, now, look, { half, near: sun ? nearSunLine(sun, now, MOVE + 1, CELL) : () => true, reach: BLOCK_REACH, cast: BLOCK_CAST, move: MOVE + 1, turn: TURN });
      for (const [m, cells] of [[b.near, o.cast], [b.far, o.far]]) {
        let k = 0;
        for (const c of cells) {
          m.instanceMatrix.array.set(b.matrix.subarray(c.from * 16, (c.from + c.n) * 16), k * 16);
          m.instanceColor.array.set(b.color.subarray(c.from * 3, (c.from + c.n) * 3), k * 3);
          k += c.n;
        }
        m.count = k; m.visible = k > 0;
        if (k) for (const [a, w] of [[m.instanceMatrix, 16], [m.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * w); a.needsUpdate = true; }
      }
      b.near.count = o.count; b.near.userData.first = o.first; b.near.userData.all = o.all;
    }
    const start = () => { if (!started && alive) { started = true; build().catch((e) => console.warn('[shore]', e)); } };
    let off = null;
    if (ctx.state && ctx.state !== 'loading') start(); else off = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    ctx.camera?.layers?.enable(SHADOW_NEAR_LAYER);

    return {
      object3D: root, stats,
      get fountains() { return water; },   // for the sound (audio/street.js)
      update(dt = 0) {
        poolTick(ctx.time);
        const c = ctx.camera.position;
        const on = !!ctx.quality?.shadows;
        if (mats?.curtain) mats.curtain.map.offset.y = mats.curtain.normalMap.offset.y = (ctx.time * RUN / TILE) % 1;
        for (const item of items) {
          const { mesh, cast, at } = item, d = away(c, mesh.geometry.boundingSphere, at);
          mesh.visible = drawn(d, item);
          mesh.castShadow = on && cast && d < 250;
        }
        if (flagSet) flagSet.tick(dt, ctx.camera, ctx.time);
        if (block) arrange();
      },
      dispose() {
        alive = false;
        if (typeof off === 'function') off();
        for (const { mesh } of items) { mesh.geometry.dispose(); mesh.dispose?.(); if (mesh.name === 'pool:jets') mesh.material.dispose(); }
        if (flagMats) flagMats.dispose();
        for (const m of Object.values(mats ?? {})) { m.userData.disposed = true; if (m === mats.flute || m === mats.curtain) { m.map.dispose(); m.normalMap.dispose(); } m.dispose(); }
        if (block) { block.near.geometry.dispose(); block.near.material.dispose(); block.near.dispose(); block.far.dispose(); }
        scene.remove(root);
      },
    };
  },
};
