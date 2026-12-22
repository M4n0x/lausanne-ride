// QA: render one car type in isolation. /pipeline/rail/carview.html?type=re460&view=front|q|side|back|top&flip
import * as THREE from 'three';
import { buildCar, TYPES } from '../../src/world/rail/cars.js';
import { paintAtlas, TYPE_DECALS } from '../../src/world/rail/livery.js';
import { createTrainMaterial } from '../../src/world/rail/trains.js';
const q = new URLSearchParams(location.search);
const key = q.get('type') || 're460', view = q.get('view') || 'q';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fb4c8);
scene.add(new THREE.HemisphereLight(0xdde8ff, 0x554433, 1.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(8, 12, 6); scene.add(sun);
const canvas = paintAtlas((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }));
const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
const a = buildCar(key, TYPE_DECALS[key] || []);
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
g.setIndex(new THREE.BufferAttribute(a.index, 1));
const mesh = new THREE.Mesh(g, createTrainMaterial(THREE, tex));
if (q.has('flip')) mesh.rotation.y = Math.PI;
scene.add(mesh);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x555049 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);
const t = TYPES[key], L = t.L;
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 500);
const V = { front: [0, 2.2, L / 2 + 9], q: [5.5, 2.6, L / 2 + 7], side: [11, 2.2, L * 0.2], back: [-4, 2.5, -L / 2 - 8], top: [6, 9, L / 2 + 4], atlas: null }[view];
if (view === 'atlas') { document.body.innerHTML = ''; canvas.style.width = '100%'; document.body.appendChild(canvas); }
else { cam.position.set(...V); cam.lookAt(0, 2, view === 'side' ? 0 : (view === 'back' ? -L / 2 : L / 2 - 1)); renderer.render(scene, cam); }
window.__done = true;
