// The trains near the eyes, underground (browser only): their bodies, and close by the real saloon with its glass. The one that is ridden is one of them.
// All of it sits round an anchor beside the eyes: a car at 1 km from the middle of the map would tremble in the half metre before them.
import { buildCar } from '../vehicles.js';
import { createVehicleMaterial } from '../material.js';
import { LOOK } from '../m2/livery.js';
import { lampLit } from './surface.js';
import { buildCarriage } from './carriage.js';
import { ROOMS } from './mouths.js';

const CARS = 12;                 // at once
export const OPEN = 8;           // flag of a body whose saloon is there (m2/livery.js)

/** Panes: a little darker than nothing, and from inside a mirror of the lit saloon where it is dark outside */
function glassMaterial(THREE) {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide }); m.name = 'metro-ride:glass'; m.forceSinglePass = true;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aSlide, iInfo; attribute vec2 iClip; varying vec3 vObj, vSeen; varying vec4 vCar; varying vec2 vClip;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aSlide.w > 2.5) transformed += aSlide.xyz * iInfo.y; vObj = transformed; vCar = iInfo; vClip = iClip; { mat4 car = modelMatrix * instanceMatrix; vSeen = transpose(mat3(car)) * (cameraPosition - car[3].xyz); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n#define ALONE\nvarying vec3 vObj, vSeen; varying vec4 vCar; varying vec2 vClip;${LOOK}`)
      .replace('#include <color_fragment>', `
        if (vObj.z < vClip.x || vObj.z > vClip.y) discard;
        vec3 d = normalize(vObj - vSeen), n = vObj.z < -6.9 && abs(vObj.x) < wide(vObj.y) - 0.07 ? normalize(vec3(-0.12 * vObj.x, -0.255, 1.0)) : normalize(vec3(sign(vObj.x), 0.051, 0.0)), r = reflect(d, n); float F = 0.07 + 0.93 * pow(1.0 - abs(dot(d, n)), 5.0);
        bool within = abs(vSeen.x) < 1.2 && vSeen.y > 0.9 && vSeen.y < 3.1 && vSeen.z > -8.0 && vSeen.z < 24.0;
        vec3 c = within ? saloonSeen(vObj + r * 0.05, vObj, 0.0) * 0.3 * vCar.x : vec3(0.1, 0.105, 0.11) * smoothstep(-0.2, 0.9, r.y);
        diffuseColor = vec4(c * F / (0.1 + F * 0.9), 0.1 + F * 0.9);`);
  };
  m.customProgramCacheKey = () => 'metro-ride-glass';
  return m;
}

/** make: createSurfaces().make; level: { value }, how bright bodies are; plan: the line plan in the sheet */
export function createFleet(THREE, { make, level, plan }) {
  const near = make('saloon', { cars: true }), glass = glassMaterial(THREE), hull = lampLit(createVehicleMaterial(THREE, 'm2', { interior: { value: 2.8 } }), level);
  const set = () => { const s = { n: 0, info: new THREE.InstancedBufferAttribute(new Float32Array(CARS * 4), 4), clip: new THREE.InstancedBufferAttribute(new Float32Array(CARS * 2), 2), at: new THREE.InstancedBufferAttribute(new Float32Array(CARS * 16), 16) }; for (const a of [s.info, s.clip, s.at]) a.setUsage(THREE.DynamicDrawUsage); return s; };
  const mesh = (list, index, mat, name, s) => {
    const g = new THREE.BufferGeometry(); for (const [n, a, size] of list) g.setAttribute(n, new THREE.BufferAttribute(a, size)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.setAttribute('iInfo', s.info); g.setAttribute('iClip', s.clip);
    const m = new THREE.InstancedMesh(g, mat, CARS); m.instanceMatrix = s.at; m.name = `metro-ride:${name}`; m.frustumCulled = false; m.renderOrder = ROOMS; m.count = 0; return m;
  };
  const kit = (k) => { const a = k.arrays(); return [[['position', a.position, 3], ['color', a.color, 3], ['aMat', a.aMat, 3], ['aSlide', a.aSlide, 4]], a.index]; };
  const b = buildCar('m2'), c = buildCarriage(plan), outer = set(), inner = set();
  const bodies = mesh([['position', b.position, 3], ['normal', b.normal, 3], ['aPart', b.part, 1]], b.index, hull, 'trains', outer), saloons = mesh(...kit(c.solid), near, 'saloons', inner), panes = mesh(...kit(c.glass), glass, 'panes', inner), all = [bodies, saloons, panes];
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), anchor = new THREE.Vector3();
  const put = (s, car, x, door, flags, unit, clip) => { if (s.n >= CARS) return; m4.toArray(s.at.array, s.n * 16); s.info.setXYZW(s.n, x, door, flags, unit); s.clip.setXY(s.n, clip ? clip[0] : -99, clip ? clip[1] : 99); s.n++; };
  return {
    meshes: all,
    /** a new picture, seen from p */
    begin(p) { anchor.set(Math.round(p.x), Math.round(p.y), Math.round(p.z)); outer.n = inner.n = 0; for (const m of all) m.position.copy(anchor); },
    /** a car as placeCars() gives it. lamps: 2 leading, 4 trailing; unit: its number, + 0.3 for the rear car; body, saloon: which of the two; gain: light in the saloon; clip, inside: which part of the body, of the saloon */
    add(car, { door = 0, lamps = 0, unit = 0, body = true, saloon = false, gain = 1, clip = car.clip, inside = clip }) {
      e.set(car.pitch, -car.h, 0); m4.compose(v.set(car.x, car.y, car.z).sub(anchor), q4.setFromEuler(e), one);
      if (body) put(outer, car, 1, door, lamps + (saloon ? OPEN : 0), unit, clip); if (saloon) put(inner, car, gain, door, 0, unit, inside);
    },
    end() { bodies.count = outer.n; saloons.count = panes.count = inner.n; for (const s of [outer, inner]) for (const a of [s.info, s.clip, s.at]) { a.clearUpdateRanges(); a.addUpdateRange(0, s.n * a.itemSize); a.needsUpdate = true; } },
    dispose() { for (const m of all) { m.geometry.dispose(); m.material.dispose(); m.dispose(); } },
  };
}
