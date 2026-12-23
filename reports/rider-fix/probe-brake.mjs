import * as THREE from 'three';
import { createBikeModel } from '../../src/player/bike-model.js';
const b = createBikeModel(THREE);
for (let i = 0; i < 60; i++) b.update({ speed: 6, braking: false }, 1 / 60);
const z1 = b.getEye(new THREE.Vector3()).z;
for (let i = 0; i < 30; i++) b.update({ speed: 6, braking: true }, 1 / 60);
console.log('brake dz', b.getEye(new THREE.Vector3()).z - z1);
