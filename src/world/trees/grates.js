// Cast-iron tree grates for trees standing on paving: one instanced disc, only near the camera.
import * as THREE from 'three';

export const GRATE_DIST = 90;
const SKIRT = 0.25; // m

function grateTexture() {
  const n = 128, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) / n * 2 - 1, y = (j + 0.5) / n * 2 - 1;
      const r = Math.hypot(x, y), a = Math.atan2(y, x) / (Math.PI * 2) + 0.5;
      const noise = ((i * 37 + j * 91) * 2654435761 >>> 27) - 16;
      let c = [74, 70, 66]; // iron
      if (r < 0.42) c = [66, 52, 38]; // soil around the trunk
      else if (r > 0.48 && r < 0.9 && !(r > 0.67 && r < 0.71) && (a * 40) % 1 < 0.42) c = [30, 26, 22]; // slots
      else if (r > 0.93) c = [112, 108, 100]; // frame
      data.set([c[0] + noise / 2, c[1] + noise / 2, c[2] + noise / 2, 255], (j * n + i) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

function gravelTexture() {
  const n = 64, data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const r = Math.hypot((i + 0.5) / n * 2 - 1, (j + 0.5) / n * 2 - 1);
      const noise = ((i * 73 + j * 179) * 2654435761 >>> 26) - 32;
      const c = r > 0.86 ? [128, 122, 110] : [104, 90, 70]; // stone rim, earth and grit
      data.set([c[0] + noise / 2, c[1] + noise / 2, c[2] + noise / 2, 255], (j * n + i) * 4);
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function createGrates(heightfield, capacity, shadows, pit = false) {
  const UP = pit ? 0.045 : 0.025; // m above the ground (paving lies flush with it): stone edging, flat iron
  // a disc with a rim that goes 25 cm into the ground: on a slope no edge hovers
  const geometry = new THREE.CylinderGeometry(0.5, 0.5, SKIRT, 24, 1, true).translate(0, -SKIRT / 2, 0);
  const disc = new THREE.CircleGeometry(0.5, 24).rotateX(-Math.PI / 2), uvs = geometry.attributes.uv;
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, 0.5 + geometry.attributes.position.getX(i) * 0.97, 0.5 + geometry.attributes.position.getZ(i) * 0.97);
  const n0 = uvs.count, join = (k) => new THREE.Float32BufferAttribute([...geometry.attributes[k].array, ...disc.attributes[k].array], geometry.attributes[k].itemSize);
  const index = [...geometry.index.array, ...Array.from(disc.index.array, (i) => i + n0)];
  for (const k of ['position', 'normal', 'uv']) geometry.setAttribute(k, join(k));
  geometry.setIndex(index);
  geometry.clearGroups();
  disc.dispose();
  const material = new THREE.MeshStandardMaterial({
    map: pit ? gravelTexture() : grateTexture(), roughness: pit ? 0.95 : 0.75, metalness: pit ? 0 : 0.25, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.name = pit ? 'trees:pits' : 'trees:grates';
  mesh.frustumCulled = false;
  mesh.receiveShadow = shadows;
  mesh.count = 0;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0), normal = new THREE.Vector3();
  return {
    mesh,
    begin() { mesh.count = 0; },
    /** A grate under tree t, lying on the slope. */
    add(t) {
      if (mesh.count >= capacity) return;
      const h = (dx, dz) => heightfield.getHeight(t.x + dx, t.z + dz);
      normal.set(h(-0.8, 0) - h(0.8, 0), 1.6, h(0, -0.8) - h(0, 0.8)).normalize();
      const d = pit ? 1.3 : Math.min(2.4, Math.max(1.5, 1.3 + t.radius * 0.14));
      mesh.setMatrixAt(mesh.count++, m.compose(p.set(t.x, t.y + t.sunk + UP, t.z), q.setFromUnitVectors(up, normal), s.set(d, 1, d)));
    },
    end() { mesh.instanceMatrix.needsUpdate = true; },
    dispose() { geometry.dispose(); material.map.dispose(); material.dispose(); mesh.dispose(); },
  };
}
