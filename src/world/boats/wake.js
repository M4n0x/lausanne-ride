// Wakes behind the boats under way: Kelvin arms (±19.5°) + propeller wash, rebuilt every frame from
// the boats' analytic paths (no history needed). One mesh, one draw call. Owner: boats agent.
import { lakePose } from './format.js';

const N = 22;                    // samples along each trail
const STRIPS = 3;                // port arm, starboard arm, centre wash
const KELVIN = Math.tan((19.5 * Math.PI) / 180);

export function createWakes(ctx, nBoats) {
  const { THREE } = ctx;
  const vPerStrip = (N + 1) * 2;
  const nv = nBoats * STRIPS * vPerStrip;
  const posA = new Float32Array(nv * 3), colA = new Float32Array(nv * 4), uvA = new Float32Array(nv * 2);
  const idx = [];
  for (let s = 0; s < nBoats * STRIPS; s++) {
    const o = s * vPerStrip;
    for (let k = 0; k < N; k++) {
      const a = o + k * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(posA, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('color', new THREE.BufferAttribute(colA, 4).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('aWuv', new THREE.BufferAttribute(uvA, 2).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe9eef0, roughness: 0.9, metalness: 0, transparent: true, vertexColors: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec3 vWakeW;\n' + sh.vertexShader.replace('#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWakeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = `varying vec3 vWakeW;
float wH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wH(i), wH(i + vec2(1, 0)), f.x), mix(wH(i + vec2(0, 1)), wH(i + vec2(1, 1)), f.x), f.y); }
` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
{ float fn = wN(vWakeW.xz * 1.3) * 0.6 + wN(vWakeW.xz * 4.1) * 0.4;
  float edge = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float crest = 0.55 + 0.45 * sin(vWuv.y * 70.0 + fn * 2.0);
  diffuseColor.a *= smoothstep(0.3, 0.8, fn * crest + edge * 0.45 - 0.15); }`);
    sh.vertexShader = 'attribute vec2 aWuv;\nvarying vec2 vWuv;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWuv = aWuv;');
    sh.fragmentShader = 'varying vec2 vWuv;\n' + sh.fragmentShader.replace('vUv.x * 2.0', 'vWuv.x * 2.0');
  };
  mat.customProgramCacheKey = () => 'boat-wake-v1';
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'boats-wakes';
  mesh.userData.soon = true; // 200 ms for the driver on a first visit (core/warm.js)
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  const pose = {};

  function update(dt, boats, lake, t) {
    let v = 0;
    const y = lake + 0.04;
    for (const o of boats) {
      const L = o.lake, motor = L.type === 1;
      const beam = L.len * (motor ? 0.36 : 0.33);
      const step = motor ? 0.5 : 0.45;          // s between samples
      const strength = motor ? 0.45 : 0.1;
      for (let s = 0; s < STRIPS; s++) {
        for (let k = 0; k <= N; k++) {
          const p = lakePose(L, t - k * step, pose);
          const hx = Math.sin(p.heading), hz = -Math.cos(p.heading);
          const nx = -hz, nz = hx;                 // starboard normal
          const back = k * step * L.speed;         // metres behind the boat
          // start at the stern
          const cx = p.x - hx * (L.len * 0.5 - (k === 0 ? 0.6 : 0)), cz = p.z - hz * (L.len * 0.5 - (k === 0 ? 0.6 : 0));
          let off, w, a;
          const fade = Math.pow(1 - k / N, 1.6);
          if (s < 2) {
            const side = s === 0 ? -1 : 1;
            off = side * (beam * 0.45 + KELVIN * back);
            w = 0.5 + 0.05 * back;
            a = strength * fade * (k === 0 ? 0 : 1);
          } else {
            off = 0; w = beam * 0.35 + 0.04 * back;
            a = (motor ? 0.75 : 0.18) * Math.pow(1 - k / N, 2.2) * (k === 0 ? 0.4 : 1);
          }
          for (let e = 0; e < 2; e++) {
            const sd = off + (e ? w : -w) * 0.5;
            posA[v * 3] = cx + nx * sd; posA[v * 3 + 1] = y; posA[v * 3 + 2] = cz + nz * sd;
            colA[v * 4] = colA[v * 4 + 1] = colA[v * 4 + 2] = 1; colA[v * 4 + 3] = a;
            uvA[v * 2] = e; uvA[v * 2 + 1] = k / N;
            v++;
          }
        }
      }
    }
    g.attributes.position.needsUpdate = true;
    g.attributes.color.needsUpdate = true;
    g.attributes.aWuv.needsUpdate = true;
  }
  return { object3D: mesh, update, triangles: idx.length / 3, dispose() { g.dispose(); mat.dispose(); } };
}
