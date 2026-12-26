// Signs layer (Wave 7, city life). Owner: signs agent.
//
// Storefront signs on the real walls: fascia boards and individual letters above the shop windows, projecting
// blade signs, lit green pharmacy crosses, hotel names (roof line / entrance), café names on the awning valances
// (the buildings layer draws the awnings), bank / post boards, a few freestanding kiosk signs.
// Data from pipeline/signs/build.py (OSM + Overture POIs placed on the swissBUILDINGS3D footprint walls):
//   signs/signs.bin.gz  signs (local frames) and their elements (boxes, glyph quads)  — format in format.js
//   signs/signs.json    colour palette, glyph atlas UVs
//   signs/atlas.webp    signed-distance glyph atlas (OFL fonts; licences in signs/source.json)
//   signs/logos.webp    colour atlas of the real shop logos (sources and licences: pipeline/signs/logos/SOURCES.md)
// Known chains carry their real logo (trademarks of their owners, shown only to depict the real shops); other shops
// keep their name as text.
//
// Rendering: one merged static mesh (PBR, vertex colours, SDF text with alpha-to-coverage, logo quads
// from an opaque mipmapped atlas) + one for the lit
// parts (pharmacy crosses): 2 draw calls, ~0 ms CPU per frame. No colliders (flat on walls / above head height).
// Loaded after `ready` (pattern: boats). `?signsNow` loads at once.
// Hidden buildings (ARCHITECTURE §5.6): signs on a building in ctx.hiddenBuildings / ctx.hiddenBuildingParts are left
// out (except those placed on the hero's own walls, flag 2); the meshes are rebuilt when the hide state changes
// (also checked in update(): two counts per frame).
import { run, slice } from '../../core/slice.js';
import { pieces, runSteps } from '../../core/tiles.js';
import { parseSigns, buildArrays, hiddenSigns } from './format.js';
import { isHiddenAt, partsById } from '../buildings/hide.js';

export default {
  name: 'signs',
  async load(ctx) {
    const { THREE, scene, events } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:signs';
    scene.add(root);
    let built = null;
    let disposed = false;
    let started = false;
    const stats = { signs: 0, elems: 0, triangles: 0, buildMs: 0, loadMs: 0 };

    const start = () => {
      if (started || disposed) return;
      started = true;
      const t0 = performance.now();
      Promise.all([
        ctx.assets.loadJSON('signs/signs.json'),
        ctx.assets.loadBinary('signs/signs.bin.gz'),
      ]).then(async ([meta, buf]) => {
        if (disposed) return;
        const [tex, logos] = await Promise.all([loadAtlas(THREE, ctx, meta.atlas.file, false),
          loadAtlas(THREE, ctx, meta.logos.file, true)]);
        if (disposed) { tex.dispose(); logos.dispose(); return; }
        await slice();
        if (disposed) { tex.dispose(); logos.dispose(); return; }
        const t1 = performance.now();
        built = build(THREE, ctx, root, meta, parseSigns(buf), { tex, logos }, stats);
        stats.buildMs = Math.round((performance.now() - t1) * 10) / 10;
        stats.loadMs = Math.round(performance.now() - t0);
        if (ctx.timings?.layers) ctx.timings.layers.signsData = stats.loadMs;
      }).catch((err) => console.warn('[signs]', err));
    };
    let offState = null;
    if (ctx.state && ctx.state !== 'loading') start();
    else offState = events?.on?.('state', ({ from }) => { if (from === 'loading') start(); });
    if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('signsNow')) start();

    return {
      object3D: root,
      stats,
      get ready() { return !!built; },
      update(dt, c = ctx) { built?.sync(c); },
      dispose() {
        disposed = true;
        if (typeof offState === 'function') offState();
        built?.dispose();
        scene.remove(root);
      },
    };
  },
};

async function loadAtlas(THREE, ctx, rel, colour) {
  const url = ctx.assets.dataUrl ? ctx.assets.dataUrl(rel) : `data/${rel}`;
  const tex = await new Promise((resolve, reject) => new THREE.TextureLoader().load(url, resolve, undefined, reject));
  tex.flipY = false;
  tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;   // glyph atlas: distances, not colours
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(16, ctx.renderer.capabilities.getMaxAnisotropy?.() || 4);
  tex.needsUpdate = true;
  return tex;
}

function material(THREE, { tex, logos }, lit) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, alphaToCoverage: true });
  m.name = lit ? 'signs-lit' : 'signs';
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uSdf = { value: tex };
    sh.uniforms.uLogos = { value: logos };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aSdfUv;\nattribute vec2 aMat;\nvarying vec2 vSdfUv;\nvarying vec2 vMat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSdfUv = aSdfUv;\nvMat = aMat;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uSdf;\nuniform sampler2D uLogos;\nvarying vec2 vSdfUv;\nvarying vec2 vMat;')
      .replace('#include <alphatest_fragment>', `
        if (vSdfUv.x >= 1.5) {
          // a real logo on its fascia colour: opaque tile, trilinear + anisotropic (no shimmer at distance)
          diffuseColor.rgb *= texture2D(uLogos, vSdfUv - 2.0).rgb;
        } else if (vSdfUv.x >= 0.0) {
          // signed distance: 0.5 = glyph edge; a slight negative mip bias keeps distant letters crisp
          float sd = texture2D(uSdf, vSdfUv, -0.45).r;
          float w = clamp(fwidth(sd) * 0.75, 0.004, 0.25);
          float a = smoothstep(0.5 - w, 0.5 + w, sd);
          if (a < 0.1) discard;
          diffuseColor.a = a;
        }
        #include <alphatest_fragment>`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.x;');
    if (lit) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance = vColor.rgb * 3.0;');
    }
  };
  m.customProgramCacheKey = () => (lit ? 'signs-lit' : 'signs');
  return m;
}

function geometry(THREE, a) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(a.color, 3));
  g.setAttribute('aSdfUv', new THREE.BufferAttribute(a.uv, 2));
  g.setAttribute('aMat', new THREE.BufferAttribute(a.mat, 2, true));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  g.computeBoundingSphere();
  return g;
}

function build(THREE, ctx, root, meta, data, atlases, stats) {
  const meshes = [];
  const mats = { main: material(THREE, atlases, false), lit: material(THREE, atlases, true) };
  let nHidden = -1, nParts = -1;   // hide state seen by the last build (no per-frame allocation to compare)
  let turn = 0;
  const clear = () => { for (const m of meshes) { m.geometry.dispose(); m.parent?.removeFromParent(); } meshes.length = 0; };
  const make = (c) => {
    const drop = hiddenSigns(data, c.hiddenBuildings, partsById(c.hiddenBuildingParts, true), isHiddenAt, partsById(c.hiddenBuildingParts?.filter((p) => p?.noBlades)));
    stats.hidden = drop.reduce((a, b) => a + b, 0);
    nHidden = c.hiddenBuildings?.size ?? 0; nParts = c.hiddenBuildingParts?.length ?? 0;
    addMeshes(buildArrays(meta, data, drop));
  };
  const addMeshes = async (arr) => { const mine = ++turn, made = []; for (const [key, lit] of [['main', false], ['lit', true]]) {
    const a = arr[key];
    if (!a.index.length) continue;
    const mesh = new THREE.Mesh(geometry(THREE, a), mats[key]);
    mesh.name = `signs-${key}`;
    mesh.receiveShadow = !!ctx.quality?.shadows;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    made.push(pieces(THREE, mesh, await run(runSteps(THREE, mesh.geometry, 800))));   // (w19: every sign of the town was in every picture)
    if (mine !== turn) { for (const t of made) for (const m of t.children) m.geometry.dispose(); return; }
  }
    clear();
    stats.triangles = 0;
    for (const t of made) { root.add(t); meshes.push(...t.children); stats.triangles += t.children[0].geometry.index.count / 3; }
  };
  make(ctx);
  stats.signs = data.n;
  stats.elems = data.ne;
  const onQuality = (q) => { for (const m of meshes) m.receiveShadow = !!q?.shadows; };
  const off = ctx.events?.on?.('quality', onQuality);
  const offHidden = ctx.events?.on?.('buildings:hidden', () => make(ctx));
  return {
    meshes,
    sync(c) { if ((c.hiddenBuildings?.size ?? 0) !== nHidden || (c.hiddenBuildingParts?.length ?? 0) !== nParts) make(c); },
    dispose() {
      if (typeof off === 'function') off();
      if (typeof offHidden === 'function') offHidden();
      turn++; clear();
      mats.main.dispose(); mats.lit.dispose();
      atlases.tex.dispose(); atlases.logos.dispose();
    },
  };
}
