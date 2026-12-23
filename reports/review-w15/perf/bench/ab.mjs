// A/B per pass or per layer: node ab.mjs <passes|layers> <views> <dpr> [url]
import { launch, open, go, VIEWS, PAGE, withLock } from './lib.mjs';
import fs from 'node:fs';
const [,, mode, views, dprS, url = 'http://127.0.0.1:4300/?skipIntro&nohud', tag = ''] = process.argv; const dpr = Number(dprS);
const b = await launch(); const p = await open(b, url, dpr === 1 ? { w: 1920, h: 1080, dpr } : { w: 1728, h: 1117, dpr });
await p.waitForTimeout(8000); await p.evaluate(PAGE);
const out = {};
for (const n of views.split(',')) {
  await go(p, VIEWS[n]); await p.waitForTimeout(2500);
  out[n] = await withLock(() => p.evaluate(async (mode) => {
    const B = window.__B, G = window.__game, post = G.post; await B.freeze();
    const casc = G.ctx.layers.sky.cascades, S = post.settings;
    const msaa = (k) => { const rt = post._debug.targets.sceneRT; rt.samples = k; rt.depthTexture.dispose(); rt.dispose(); };
    const L = B.toggles();
    let cfg;
    if (mode === 'layers') {
      // skip what costs nothing here
      B.shadowMode = 'all'; const all = B.count();
      cfg = L.filter((t) => { t.off(); const c = B.count(); t.on(); t.tris = all.tris - c.tris; t.calls = all.calls - c.calls; return t.calls > 0; });
      B.shadowMode = 'ride';
    } else if (mode === 'terr') {
      const g = G.ctx.layers.terrain.ground, terr = []; G.ctx.layers.terrain.root.traverse((o) => { if (o.isMesh) terr.push([o, o.material]); });
      const set = (k, v) => { const o = g[k].value; return { off: () => { g[k].value = v; }, on: () => { g[k].value = o; } }; };
      const near = g.uGround.value.y, TT = G.ctx.THREE; const plain = new Map(); terr.forEach(([o, m]) => { const n = new TT.MeshStandardMaterial({ map: m?.map, roughness: 1 }); plain.set(o, n); });
      cfg = [ { name: 'hole loop off (' + g.uHoleN.value + ' holes)', ...set('uHoleN', 0) }, { name: 'PBR layers off', ...set('uPbr', 0) }, { name: 'classes off', ...set('uClsOn', 0) },
        { name: 'near detail 70-120 m -> 35-60', off: () => { g.uGround.value.y = 60; g.uGround.value.x = 35; }, on: () => { g.uGround.value.y = near; g.uGround.value.x = 70; } },
        { name: 'plain photo material', off: () => terr.forEach(([o]) => { o.material = plain.get(o); }), on: () => terr.forEach(([o, m]) => { o.material = m; }) },
        { name: 'terrain hidden', off: () => { G.ctx.layers.terrain.root.visible = false; }, on: () => { G.ctx.layers.terrain.root.visible = true; } } ];
      console.log(JSON.stringify(Object.fromEntries(Object.entries(g).map(([k, v]) => [k, v.value?.isTexture ? 'tex' : v.value]).slice(0, 8))));
    } else if (mode === 'ideas') {
      const T = G.post._debug.targets, scene = G.ctx.scene, L2 = G.ctx.layers, s0 = S.samples;
      const terr = []; L2.terrain.root.traverse((o) => { if (o.isMesh) terr.push(o); });
      const reb = (fn) => { const rt = T.sceneRT; fn(rt); rt.depthTexture.dispose(); rt.dispose(); };
      const ao = (a, b) => { S.aoSlices = a; S.aoSteps = b; const m = post._debug.aoMat; m.defines = { AO_SLICES: a, AO_STEPS: b }; m.needsUpdate = true; };
      const TT = window.__game.ctx.THREE;
      cfg = [
        { name: 'terrain drawn after other opaques', off: () => terr.forEach((m) => { m.renderOrder = 0.5; }), on: () => terr.forEach((m) => { m.renderOrder = 0; }) },
        { name: 'AO 3x6 -> 2x4', off: () => ao(2, 4), on: () => ao(3, 6) },
        { name: 'HDR target RGBA16F -> R11G11B10F', off: () => reb((rt) => { rt.texture.format = TT.RGBFormat; rt.texture.type = TT.UnsignedInt101111Type; rt.texture.internalFormat = 'R11F_G11F_B10F'; }), on: () => reb((rt) => { rt.texture.format = TT.RGBAFormat; rt.texture.type = TT.HalfFloatType; rt.texture.internalFormat = null; }) },
        { name: 'MSAA 4 -> 2', off: () => msaa(2), on: () => msaa(s0) },
        { name: 'clouds 0.5 -> 0.35', off: () => { L2.clouds.params.scale = 0.35; }, on: () => { L2.clouds.params.scale = 0.5; } },
        { name: 'no reflection', off: () => { B.noRefl = true; }, on: () => { B.noRefl = false; } },
        { name: 'pixel ratio 2 -> 1.5', off: () => { G.ctx.renderer.setPixelRatio(1.5); }, on: () => { G.ctx.renderer.setPixelRatio(2); } },
      ];
    } else {
      const s0 = S.samples;
      cfg = [
        { name: 'shadow maps (render only)', off: () => { B.shadowMode = 'none'; }, on: () => { B.shadowMode = 'ride'; } },
        { name: 'shadows entirely (maps + sampling)', off: () => { casc.setEnabled(false); B.shadowMode = 'none'; }, on: () => { casc.setEnabled(true); casc.update(); B.shadowMode = 'ride'; } },
        { name: 'ambient occlusion', off: () => { S.ao = false; }, on: () => { S.ao = true; } },
        { name: 'bloom + glare', off: () => { S.bloom = false; }, on: () => { S.bloom = true; } },
        { name: 'MSAA 4 -> 2', off: () => msaa(2), on: () => msaa(s0) },
        { name: 'MSAA 4 -> 0', off: () => msaa(0), on: () => msaa(s0) },
        { name: 'water reflection', off: () => { B.noRefl = true; }, on: () => { B.noRefl = false; } },
      ];
    }
    const res = await B.ab(cfg, mode === 'layers' ? 4 : 6, 4);
    res.rows.forEach((r, i) => { r.calls = cfg[i].calls; r.ktris = cfg[i].tris && Math.round(cfg[i].tris / 1e3); });
    res.rows.sort((a, c) => c.wall - a.wall); B.thaw(); return res;
  }, mode));
  const o = out[n]; console.log(`${mode} ${n} dpr${dpr}: base wall ${o.baseWall.toFixed(2)} gpuq ${o.base.toFixed(2)} cpu ${o.baseCpu.toFixed(2)}`);
  for (const r of o.rows) console.log(`  ${r.name.padEnd(36)} wall ${r.wall.toFixed(2).padStart(6)}  gpuq ${r.gpu.toFixed(2).padStart(6)}  cpu ${r.cpu.toFixed(2).padStart(6)}  ${r.calls ?? ''} ${r.ktris ?? ''}`);
}
if (p.errs.length) console.log(p.errs.slice(0, 5));
fs.writeFileSync(`ab-${mode}-${dpr}${tag}.json`, JSON.stringify(out, null, 1));
await b.close();
