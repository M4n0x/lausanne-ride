// Clouds layer. Owner: clouds agent.
// Fair-weather clouds cut from a CC0 sky photo (cover + brightness, no sky; field.js, pipeline/clouds/build_sky.py), laid
// over our own sky on a dome around the camera and lit with our sun, sky and haze. The picture is turned so that its sun
// and ours line up, and drifts slowly. One draw call with two texture reads, in the lake's mirror image too.
// The picture (< 200 KB) is never awaited: until it is there the dome is not drawn, then the clouds fade in.
// Debug: __game.ctx.layers.clouds.{uniforms, setTime}.
import { CLOUDS, PICTURE, azimuth, domeDirections } from './field.js';
import { DOME_VERT, domeFrag } from './shader.js';

export default {
  name: 'clouds',
  async load(ctx) {
    const { THREE, scene, renderer } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:clouds';

    const empty = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
    empty.needsUpdate = true;
    const uniforms = {
      uPicture: { value: empty },
      uTurn: { value: 0 },
      uFade: { value: 0 },
      uHaze: { value: 2.7e-6 },
      uSunDir: { value: new THREE.Vector3(-0.709, 0.5, 0.497) },
      uLate: { value: 0 },
      uSunCol: { value: new THREE.Vector3(4.6, 3.6, 2.6) },
      uSkyCol: { value: new THREE.Vector3(0.4, 0.5, 0.65) },
    };

    const dirs = domeDirections();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(dirs.positions, 3));
    geo.setIndex(new THREE.BufferAttribute(dirs.index, 1));
    const makeMat = (atmoGlsl) => new THREE.ShaderMaterial({
      name: atmoGlsl ? 'clouds:dome' : 'clouds:dome-no-haze',
      vertexShader: DOME_VERT, fragmentShader: domeFrag(atmoGlsl), uniforms,
      transparent: true, premultipliedAlpha: true, blending: THREE.NormalBlending,
      depthTest: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    let atmo = ctx.atmosphere?.glsl ? ctx.atmosphere : null;
    const mesh = new THREE.Mesh(geo, makeMat(atmo?.glsl));
    mesh.name = 'clouds:dome';
    mesh.frustumCulled = false;
    mesh.renderOrder = -10; // the farthest transparent thing
    root.add(mesh);
    scene.add(root);

    let alive = true, texture = null, time = 0;
    const loaded = (async () => {
      const buf = await ctx.assets.loadBinary(PICTURE.file, { priority: 'low' });
      const image = await createImageBitmap(new Blob([buf], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      if (!alive) return;
      const t = new THREE.Texture(image);
      t.format = THREE.RedFormat; // one byte per pixel on the GPU
      t.colorSpace = THREE.NoColorSpace;
      t.flipY = false;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = 4;
      t.generateMipmaps = true;
      t.needsUpdate = true;
      renderer.initTexture(t);
      texture = uniforms.uPicture.value = t;
      if (ctx.state === 'loading') uniforms.uFade.value = 1;
    })().catch((err) => console.warn('[clouds]', err?.message || err));

    let version = -1;
    const c = new THREE.Color(), v = new THREE.Vector3();
    function syncSky() {
      if (ctx.atmosphere?.glsl && ctx.atmosphere !== atmo) { // the sky layer loads in parallel
        atmo = ctx.atmosphere;
        mesh.material.dispose();
        mesh.material = makeMat(atmo.glsl);
      }
      if (!atmo) return;
      uniforms.uHaze.value = atmo.fog?.density ?? uniforms.uHaze.value;
      uniforms.uSunDir.value.copy(atmo.sunDir); // moves on without steps: the picture of the clouds turns with it
      uniforms.uLate.value = atmo.late ?? 0;
      if (atmo.version === version) return;
      version = atmo.version;
      const I = atmo.sunIlluminance;
      uniforms.uSunCol.value.set(I.r, I.g, I.b);
      // mean radiance of the sky dome
      const sum = [0, 0, 0]; let n = 0;
      for (let e = 0; e < 5; e++) for (let a = 0; a < 8; a++) {
        const el = ((e + 0.5) / 5) * Math.PI / 2, az = (a / 8) * Math.PI * 2, w = Math.cos(el);
        atmo.skyColorAt(v.set(w * Math.sin(az), Math.sin(el), -w * Math.cos(az)), c);
        sum[0] += c.r * w; sum[1] += c.g * w; sum[2] += c.b * w; n += w;
      }
      uniforms.uSkyCol.value.set(sum[0] / n, sum[1] / n, sum[2] / n);
    }

    const inst = {
      root, mesh, uniforms, loaded,
      update(dt) {
        time += dt || 0;
        syncSky();
        if (texture && uniforms.uFade.value < 1) uniforms.uFade.value = Math.min(1, uniforms.uFade.value + (dt || 0) / CLOUDS.fadeIn);
        const turn = azimuth(uniforms.uSunDir.value) + (CLOUDS.drift * time * Math.PI) / 180;
        uniforms.uTurn.value = turn % (Math.PI * 2);
      },
      setTime(t) { time = t; inst.update(0); },
      dispose() {
        alive = false;
        scene.remove(root);
        geo.dispose(); mesh.material.dispose(); texture?.dispose(); empty.dispose();
      },
    };
    inst.update(0);
    return inst;
  },
};
