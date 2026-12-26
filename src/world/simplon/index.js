// The south side of the station along the Rue du Simplon: entrance with its canopy and signs, arches, railings, building site (w19, reports 114, 115).
// Three draw calls near it, none otherwise. Shapes: plan.js, mesh.js. Owner: simplon.
import { buildSimplon } from './mesh.js';
import { archMaterials } from '../underpass/index.js';

const REACH = 420, MIDDLE = [-380, -235], ROWS = 4, W = 1024, H = 128; // m; pixels of a row

// drawn here, plain letters and signs in the colours of the real ones, no logo artwork (ARCHITECTURE.md section 11)
function boards() {
  const c = document.createElement('canvas'); c.width = W; c.height = H * ROWS;
  const g = c.getContext('2d'), text = (t, x, r, size = 78, align = 'left') => { g.font = `bold ${size}px Helvetica, Arial, sans-serif`; g.textAlign = align; g.fillText(t, x, H * r + H / 2 + 4); };
  g.textBaseline = 'middle';
  g.fillStyle = '#c80010'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; text('SBB CFF FFS', W / 2, 0, 92, 'center');
  g.fillStyle = '#14286e'; g.fillRect(0, H, W, H * 2); g.fillStyle = '#fff'; text('Lausanne', 40, 1, 84);
  const icon = (x, r, draw) => { g.save(); g.translate(x, H * r + 20); g.fillStyle = '#fff'; g.fillRect(0, 0, 88, 88); g.fillStyle = g.strokeStyle = '#14286e'; g.lineWidth = 8; draw(); g.restore(); };
  const train = () => { g.fillRect(22, 12, 44, 52); g.fillStyle = '#fff'; g.fillRect(28, 20, 32, 18); g.fillStyle = '#14286e'; g.beginPath(); g.moveTo(26, 68); g.lineTo(16, 80); g.moveTo(62, 68); g.lineTo(72, 80); g.stroke(); };
  const stairs = () => { g.beginPath(); g.moveTo(10, 76); for (let i = 0; i < 4; i++) { g.lineTo(10 + i * 18, 76 - (i + 1) * 15); g.lineTo(28 + i * 18, 76 - (i + 1) * 15); } g.stroke(); };
  const lift = () => { g.strokeRect(18, 10, 52, 68); g.beginPath(); g.moveTo(44, 10); g.lineTo(44, 78); g.stroke(); };
  icon(560, 1, train); icon(664, 1, stairs); text('1–8', 780, 1, 84);
  icon(40, 2, lift); icon(144, 2, train);
  g.fillStyle = '#e2007a'; g.fillRect(270, H * 2 + 20, 128, 88); g.fillStyle = '#fff'; text('m2', 334, 2, 72, 'center'); text('Gare', 440, 2, 78);
  g.fillStyle = '#17271f'; g.fillRect(0, H * 3, W, H); g.fillStyle = '#efe7d2'; text('TrainTrain  café + vin', W / 2, 3, 76, 'center');
  return c;
}

export default {
  name: 'simplon',
  async load(ctx) {
    const { THREE, scene, camera, heightfield: hf } = ctx, root = new THREE.Group(), { solid, clear, signs } = buildSimplon((x, z) => hf.getHeight(x, z)), mat = archMaterials(THREE);
    root.name = 'layer:simplon';
    const add = (attrs, idx, material, name) => {
      const g = new THREE.BufferGeometry(); for (const [n, a, k] of attrs) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
      g.setIndex(idx); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material); m.name = `simplon:${name}`; m.matrixAutoUpdate = false; m.receiveShadow = true; root.add(m); return m;
    };
    for (const [kit, name] of [[solid, 'solid'], [clear, 'clear']]) add([['position', kit.pos, 3], ['normal', kit.nrm, 3], ['color', kit.col, 3], ['aMat', kit.mat, 3]], kit.idx, mat[name], name).castShadow = name === 'solid';
    const map = new THREE.CanvasTexture(boards()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const P = [], N = [], U = [], I = [];
    signs.forEach(({ P: q, n, r }, k) => { P.push(...q.flat()); for (let i = 0; i < 4; i++) N.push(...n); const y0 = 1 - (r + 1) / ROWS, y1 = 1 - r / ROWS; U.push(0, y0, 1, y0, 1, y1, 0, y1); I.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3); });
    add([['position', P, 3], ['normal', N, 3], ['uv', U, 2]], I, new THREE.MeshStandardMaterial({ map, roughness: 0.5, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.25 }), 'signs');
    scene.add(root);
    return {
      object3D: root,
      update() { root.visible = Math.hypot(camera.position.x - MIDDLE[0], camera.position.z - MIDDLE[1]) < REACH; },
      dispose() { scene.remove(root); map.dispose(); for (const m of root.children) { m.geometry.dispose(); m.material.dispose(); } },
    };
  },
};
