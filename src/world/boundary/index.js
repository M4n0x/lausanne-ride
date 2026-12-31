// World boundary aura layer — a refined, mature atmospheric veil along the playable city limits.
//
// Stands just outside the CollisionWorld map-edge walls (West, North, East) so riders cannot see
// past the detailed city into the unmodeled low-poly horizon. Smoothly dissolves out over Lake
// Geneva at the western and eastern shore ends, leaving the lake and Alps panorama unobstructed.
// Two lightweight meshes (depth-sealing core + translucent aura veil), zero external data files,
// synced live to ctx.atmosphere (sky LUT, sun, aerial haze).
// Debug: ?noboundary disables it; __game.ctx.layers.boundary.{ uniforms, setEnabled }.

import { BOUNDARY, buildPerimeterPath, buildCurtainGeometry } from './geometry.js';
import { BOUNDARY_VERT, BOUNDARY_SEAL_FRAG, boundaryFrag } from './shader.js';

const FADE_IN_S = 1.4; // s to fade the aura in smoothly when the opening flyover lands on the bike

function makeBufferGeometry(THREE, data) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('aWall', new THREE.BufferAttribute(data.wall, 4));
  geo.setIndex(new THREE.BufferAttribute(data.index, 1));
  geo.boundingBox = new THREE.Box3(
    new THREE.Vector3(...data.boundsBox.min),
    new THREE.Vector3(...data.boundsBox.max),
  );
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  return geo;
}

export default {
  name: 'boundary',
  async load(ctx) {
    const { THREE, scene, config, heightfield } = ctx;
    const root = new THREE.Group();
    root.name = 'layer:boundary';

    const params = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
    let enabled = !params.has('noboundary');

    const path = buildPerimeterPath(config.bounds, heightfield, { lakeLevel: config.lakeLevel });
    const data = buildCurtainGeometry(path);
    const geo = makeBufferGeometry(THREE, data);

    // Depth-sealing core sits 0.3 m outward behind the aura veil and writes flat wall depth over
    // the opaque lower band so post-processing GTAO never X-rays hidden buildings/trees behind it.
    const sealPath = buildPerimeterPath(config.bounds, heightfield, {
      lakeLevel: config.lakeLevel,
      offset: BOUNDARY.sealOffset,
    });
    const sealData = buildCurtainGeometry(sealPath, { rows: BOUNDARY.sealRows });
    const sealGeo = makeBufferGeometry(THREE, sealData);

    const emptyLut = new THREE.DataTexture(new Uint8Array([140, 165, 200, 255]), 1, 1);
    emptyLut.needsUpdate = true;

    const uniforms = {
      uTime: { value: 0 },
      uShow: { value: 0 },
      uHaze: { value: 2.7e-6 },
      uHasSky: { value: 0 },
      uFocusPos: { value: new THREE.Vector3() },
      uSunDir: { value: new THREE.Vector3(-0.709, 0.225, 0.668).normalize() },
      uSunCol: { value: new THREE.Vector3(4.6, 3.6, 2.6) },
      uSkyHorizon: { value: new THREE.Vector3(0.72, 0.78, 0.85) },
      uSkyZenith: { value: new THREE.Vector3(0.22, 0.42, 0.78) },
      uSkyScale: { value: new THREE.Vector3(1, 1, 1) },
      uSkyLut: { value: emptyLut },
    };

    const sealMat = new THREE.ShaderMaterial({
      name: 'boundary:depth-seal',
      vertexShader: BOUNDARY_VERT,
      fragmentShader: BOUNDARY_SEAL_FRAG,
      uniforms: { uShow: uniforms.uShow },
      transparent: true,
      colorWrite: false,
      depthTest: true,
      depthWrite: true,
      side: THREE.FrontSide,
      fog: false,
    });
    const sealMesh = new THREE.Mesh(sealGeo, sealMat);
    sealMesh.name = 'boundary:depth-seal';
    sealMesh.matrixAutoUpdate = false;
    sealMesh.updateMatrixWorld(true);
    sealMesh.renderOrder = 19; // just before boundary:aura (20), after all opaque & water/clouds/alps
    sealMesh.castShadow = false;
    sealMesh.receiveShadow = false;
    sealMesh.userData.soon = true;
    root.add(sealMesh);

    const makeMat = (atmo) => new THREE.ShaderMaterial({
      name: atmo ? 'boundary:aura' : 'boundary:aura-fallback',
      vertexShader: BOUNDARY_VERT,
      fragmentShader: boundaryFrag(atmo?.glsl ?? null, atmo?.skyViewGlsl ?? null),
      uniforms,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: false,
    });

    let atmo = ctx.atmosphere?.glsl ? ctx.atmosphere : null;
    const mesh = new THREE.Mesh(geo, makeMat(atmo));
    mesh.name = 'boundary:aura';
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrixWorld(true);
    mesh.renderOrder = 20;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData.soon = true; // pre-warm pipeline behind the loading screen even while hidden in flyover
    root.add(mesh);
    scene.add(root);

    let atmoVersion = -1;
    let time = 0;
    let seenFlyover = false;

    function syncSky() {
      if (ctx.atmosphere?.glsl && ctx.atmosphere !== atmo) {
        atmo = ctx.atmosphere;
        mesh.material.dispose();
        mesh.material = makeMat(atmo);
      }
      if (!atmo) return;
      uniforms.uHaze.value = atmo.fog?.density ?? uniforms.uHaze.value;
      if (atmo.version === atmoVersion) return;
      atmoVersion = atmo.version;
      uniforms.uSunDir.value.copy(atmo.sunDir);
      const I = atmo.sunIlluminance;
      uniforms.uSunCol.value.set(I.r, I.g, I.b);
      uniforms.uSkyHorizon.value.set(atmo.horizonColor.r, atmo.horizonColor.g, atmo.horizonColor.b);
      uniforms.uSkyZenith.value.set(atmo.zenithColor.r, atmo.zenithColor.g, atmo.zenithColor.b);
      if (atmo.skyViewTexture && atmo.lightScale) {
        uniforms.uSkyLut.value = atmo.skyViewTexture;
        uniforms.uSkyScale.value.copy(atmo.lightScale);
        uniforms.uHasSky.value = 1;
      }
    }

    function updateShow(dt) {
      if (!enabled) {
        uniforms.uShow.value = 0;
        mesh.visible = sealMesh.visible = false;
        return;
      }
      // Keep the opening aerial shot & flyover completely pure (matching public/data/opening.webp),
      // then gently fade the aura in once the flyover lands; skipped-intro rides and debug views
      // show it immediately from frame 1.
      const st = ctx.state;
      if (st === 'flyover') seenFlyover = true;
      if (st === 'loading' || st === 'warmup' || st === 'flyover') {
        uniforms.uShow.value = 0;
      } else if (st === 'debug' || !seenFlyover) {
        uniforms.uShow.value = 1;
      } else if (uniforms.uShow.value < 1) {
        uniforms.uShow.value = dt > 0 ? Math.min(1, uniforms.uShow.value + dt / FADE_IN_S) : 1;
      }
      const vis = uniforms.uShow.value > 0.001;
      mesh.visible = vis;
      sealMesh.visible = vis && uniforms.uShow.value >= 0.5;
    }

    const inst = {
      root,
      mesh,
      sealMesh,
      uniforms,
      path,
      config: BOUNDARY,
      setEnabled(v) {
        enabled = !!v;
        updateShow(0);
      },
      update(dt) {
        time += dt || 0;
        uniforms.uTime.value = time;
        syncSky();
        updateShow(dt || 0);
        // Track rider position during riding (so proximity ripple stays anchored to the bike even in chase cam),
        // or camera position in debug/free-flight mode.
        if (ctx.state === 'ride' && ctx.player?.position) {
          uniforms.uFocusPos.value.copy(ctx.player.position);
        } else if (ctx.camera?.position) {
          uniforms.uFocusPos.value.copy(ctx.camera.position);
        }
      },
      stats() {
        return {
          drawCalls: (mesh.visible ? 1 : 0) + (sealMesh.visible ? 1 : 0),
          triangles: (mesh.visible ? data.triangleCount : 0) + (sealMesh.visible ? sealData.triangleCount : 0),
        };
      },
      dispose() {
        scene.remove(root);
        geo.dispose();
        mesh.material.dispose();
        sealGeo.dispose();
        sealMat.dispose();
        emptyLut.dispose();
      },
    };

    inst.update(0);
    return inst;
  },
};
