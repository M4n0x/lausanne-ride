// Materials underground (browser only). Light is in the vertex colours (kit.js); joints, boards, tiles are drawn from metres, no picture to load.
import { tellMoving } from '../../../render/moves.js';

const SURFACE = /* glsl */`
  float rN(vec2 p) { p = mod(floor(p), 512.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float rV(vec2 p) { vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rN(p), rN(p + vec2(1, 0)), f.x), mix(rN(p + vec2(0, 1)), rN(p + vec2(1, 1)), f.x), f.y); }
  // joints between plates; 'd': metres per pixel (rows that are shifted have a jump in p: give them that of the unshifted place)
  float rJ(vec2 p, vec2 size, float w, vec2 d) {
    vec2 q = p / size, a = abs(fract(q) - 0.5), f = d / size + 1e-5, e = smoothstep(0.5 - w / size - f, 0.5 - w / size + f * 0.2, a);
    return max(e.x, e.y) * clamp(1.2 - 2.0 * max(f.x, f.y), 0.0, 1.0);
  }
  float rJ(vec2 p, vec2 size, float w) { return rJ(p, size, w, fwidth(p)); }
  float fineness(vec2 p, float n) { return clamp(1.0 - n * max(fwidth(p.x), fwidth(p.y)), 0.0, 1.0); }
  vec3 rideSurface(vec3 c) {
    int k = int(vMat.x + 0.5); vec2 p = vMat.yz; float g = 0.88 + 0.24 * rV(p * 0.7), soft = 0.96 + 0.08 * rV(p * 0.7);
    if (k == 0) c *= (0.94 + 0.12 * rN(p / 0.6)) * (0.95 + 0.1 * rV(p * 40.0) * fineness(p, 20.0)) * (1.0 - 0.45 * rJ(p, vec2(0.6), 0.004));
    else if (k == 1) c *= g * (0.9 + 0.2 * rV(p * 5.0)) * (1.0 - 0.3 * rV(vec2(p.x * 1.7, p.y * 0.2))) * (1.0 - 0.3 * rJ(p, vec2(5.0, 40.0), 0.008));
    else if (k == 4) c *= 0.92 + 0.16 * rV(vec2(p.x * 3.0, p.y * 90.0)) * fineness(p, 45.0);
    else if (k == 5) c *= g * (0.93 + 0.14 * rN(vec2(p.x / 2.5, p.y / 0.18))) * (1.0 - 0.28 * rJ(p, vec2(2.5, 0.18), 0.004)) * (1.0 - 0.25 * rV(vec2(p.x * 2.1, p.y * 0.25)));
    else if (k == 7) c *= (0.75 + 0.5 * rN(vec2(p.y / 0.12, 3.0))) * (0.9 + 0.2 * rV(vec2(p.x * 2.0, p.y * 60.0))) * (1.0 - 0.75 * rJ(p, vec2(60.0, 0.12), 0.012));
    else if (k == 8) { vec2 q = fract(p / 0.09) - 0.5; float f = fineness(p / 0.09, 1.0); c *= 1.0 - 0.85 * mix(0.25, 1.0 - smoothstep(0.24, 0.32, length(q)), f); }
    else if (k == 9) c *= 0.85 + 0.15 * smoothstep(0.0, 2.0, p.y);
    else if (k == 10) { vec2 q = abs(fract(p / 0.021) - 0.5); c = mix(c * vec3(1.35, 1.35, 1.2), c * mix(vec3(1.0), vec3(6.0, 5.2, 2.2), step(max(q.x, q.y), 0.2)), fineness(p, 60.0)); }
    else if (k == 11) c *= 1.0 + (rN(p * 90.0) - 0.5) * 0.7 * fineness(p, 60.0);
    else if (k == 12) { vec2 q = vec2(p.x + 0.3 * mod(floor(p.y / 0.3), 2.0), p.y); c *= (0.95 + 0.1 * rN(q / vec2(0.6, 0.3))) * (0.94 + 0.12 * rV(p * 30.0) * fineness(p, 15.0)) * (0.93 + 0.14 * rV(p * 0.9)) * (1.0 - 0.4 * rJ(q, vec2(0.6, 0.3), 0.002, fwidth(p))); }
    else if (k == 13) { float r = floor(p.y / 0.36); vec2 q = vec2(p.x + 0.41 * r, p.y), e = vec2(0.82, 0.36); c *= (0.72 + 0.5 * rN(q / e)) * (0.8 + 0.4 * rV(p * 14.0) * fineness(p, 8.0)) * (1.0 - 0.45 * rJ(q, e, 0.008, fwidth(p))); }
    else if (k == 14) { vec2 e = vec2(2.4, 1.25), q = abs(fract(p / e * 2.0) - 0.5) * e * 0.5; c *= soft * (0.96 + 0.08 * rN(p / e)) * (0.95 + 0.1 * rV(p * 6.0)) * (1.0 - 0.35 * rJ(p, e, 0.006)) * (1.0 - 0.6 * (1.0 - smoothstep(0.014, 0.022, length(q))) * fineness(p, 25.0)); }
    else if (k == 15) c *= (0.96 + 0.08 * rN(p / vec2(2.3, 0.8))) * (1.0 - 0.6 * rJ(p, vec2(2.3, 0.8), 0.006));
    else if (k == 16) c *= (0.82 + 0.3 * rN(p / vec2(1.6, 1.0))) * (0.9 + 0.2 * rV(p * 1.3)) * (1.0 - 0.6 * rJ(p, vec2(1.6, 1.0), 0.03));
    return c;
  }`;

/** `gate`: from outside only what lies behind a tunnel's mouth is seen through it (halls are higher than the ground over them in places). uGates: how many mouths are near,
 *  each with a corner of its opening, its two sides (over their squared length), the way in.
 *  uGain: how much of the light there is; uHead: lamps of the train (their place, and how strong); uDoors: how far the doors of the platforms are open */
export function createSurfaces(THREE, sheet) {
  const u = { uSheet: { value: sheet }, uDoors: { value: new THREE.Vector2() }, uHead: { value: new THREE.Vector4(0, 0, 0, 0) }, uAhead: { value: new THREE.Vector3(0, 0, -1) },
    uGates: { value: 0 }, uGateA: { value: [0, 1].map(() => new THREE.Vector3()) }, uGateU: { value: [0, 1].map(() => new THREE.Vector3()) }, uGateV: { value: [0, 1].map(() => new THREE.Vector3()) }, uGateN: { value: [0, 1].map(() => new THREE.Vector3()) } };
  const make = (name, { gain = { value: 1 }, head = u.uHead, moving = false, gate = false, cars = false, ...more } = {}) => {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, ...more });
    m.name = `metro-ride:${name}`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, { uGain: gain, uHead: head });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aMat; attribute vec4 aSlide; uniform vec2 uDoors; varying vec3 vMat; varying vec3 vAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat; if (aSlide.w > 0.5) transformed += aSlide.xyz * (aSlide.w > 1.5 ? uDoors.y : uDoors.x); vAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uSheet; uniform float uGain; uniform vec4 uHead; uniform vec3 uAhead; varying vec3 vMat; varying vec3 vAt;${SURFACE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          bool lamp = vMat.x > 2.5 && vMat.x < 3.5;
          if (vMat.x > 5.5 && vMat.x < 6.5) { vec4 t = texture2D(uSheet, vMat.yz); if (t.a < 0.3) discard; diffuseColor.rgb *= t.rgb; } else diffuseColor.rgb = rideSurface(diffuseColor.rgb);
          if (!lamp) {
            diffuseColor.rgb *= uGain;
            if (uHead.w > 0.0) { vec3 d = vAt - uHead.xyz; float l = length(d), c = max(0.0, dot(d / max(l, 0.1), uAhead)); float was = dot(diffuseColor.rgb, vec3(0.33)); diffuseColor.rgb *= 1.0 + uHead.w * (1.0 - smoothstep(0.012, 0.06, was)) * smoothstep(0.55, 0.97, c) / (1.0 + l * l * 0.0035); }
          }`);
      if (gate) sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform int uGates; uniform vec3 uGateA[2], uGateU[2], uGateV[2], uGateN[2];\nvoid main() {').replace('#include <color_fragment>', `
          for (int i = 0; i < 2; i++) {
            if (i >= uGates) break;
            float c = dot(cameraPosition - uGateA[i], uGateN[i]), f = dot(vAt - uGateA[i], uGateN[i]);
            if (c < 0.0 && f > 0.2) { vec3 p = mix(cameraPosition, vAt, c / (c - f)) - uGateA[i]; float x = dot(p, uGateU[i]), y = dot(p, uGateV[i]); if (x < 0.0 || x > 1.0 || y < 0.0 || y > 1.0) discard; }
          }
          #include <color_fragment>`);
      if (cars) { // many cars at once (fleet.js): light, doors and the part one sees are each one's own
        sh.vertexShader = sh.vertexShader.replace('attribute vec3 aMat;', 'attribute vec4 iInfo; attribute vec2 iClip; varying vec4 vCar; attribute vec3 aMat;').replace('if (aSlide.w > 0.5) transformed += aSlide.xyz * (aSlide.w > 1.5 ? uDoors.y : uDoors.x);', 'vCar = vec4(iInfo.x, position.z, iClip); if (aSlide.w > 2.5) transformed += aSlide.xyz * iInfo.y;').replace('modelMatrix * vec4', 'modelMatrix * instanceMatrix * vec4');
        sh.fragmentShader = sh.fragmentShader.replace('varying vec3 vMat;', 'varying vec4 vCar; varying vec3 vMat;').replace('bool lamp =', 'if (vCar.y < vCar.z || vCar.y > vCar.w) discard;\n bool lamp =').replace('*= uGain', '*= vCar.x');
      }
      if (moving || cars) tellMoving(sh);
    };
    m.customProgramCacheKey = () => `metro-ride-${cars ? 'c' : moving ? 'm' : 's'}${gate ? 'g' : ''}`;
    return m;
  };
  return { u, make };
}

/** A lit material for down here: what the street's sun would do is replaced by even light from above. `level`: { value } */
export function lampLit(m, level) {
  const c = m.clone(), old = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  c.name = `${m.name}:lamp`;
  c.onBeforeCompile = function lamp(sh, r) {
    old.call(m, sh, r);
    sh.uniforms.uLevel = level;
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'uniform float uLevel;\nvoid main() {').replace('#include <opaque_fragment>', `{
      vec3 nUp = inverseTransformDirection(normal, viewMatrix);
      outgoingLight = diffuseColor.rgb * uLevel * (0.62 + 0.38 * nUp.y) + totalEmissiveRadiance;
      outgoingLight += vec3(0.05) * uLevel * metalnessFactor * max(0.0, 0.4 + nUp.y);
    }
    #include <opaque_fragment>`);
  };
  c.customProgramCacheKey = () => `${key}:lamp`;
  return c;
}
