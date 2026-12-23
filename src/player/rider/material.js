// The rider's body material: photographed colour, two-channel normal map, roughness per vertex, and light that bleeds
// a little red past the shadow line on skin. Owner: people agent.

export function createRiderMaterial(THREE) {
  const px = (r, g, b, a, srgb) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  const material = new THREE.MeshPhysicalMaterial({
    roughness: 1, metalness: 0, map: px(120, 120, 120, 255, true), normalMap: px(0, 128, 0, 128), normalScale: new THREE.Vector2(1, 1),
    sheen: 0.25, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x8a8a8a), specularIntensity: 0.6, side: THREE.DoubleSide,
  });
  material.name = 'rider-body';
  // aRough: roughness of cloth, shoes and skin; + 2 marks skin
  const LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
    `float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.4 ) / 1.4 );
    vec3 skinWrap = vSkin * vec3( 0.24, 0.085, 0.04 ) * ( wrapNL - dotNL ) * directLight.color;
    reflectedLight.directDiffuse += ( irradiance + skinWrap ) * diffuseBRDF`);
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRough;\nvarying float vRough;\nvarying float vSkin;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = step( 1.5, aRough );\nvRough = aRough - 2.0 * vSkin;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRough;\nvarying float vSkin;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( vRough, 0.05, 1.0 );')
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = vec3( texture2D( normalMap, vNormalMapUv ).ag * 2.0 - 1.0, 0.0 );
        mapN.y = - mapN.y; // v runs down
        mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );
        mapN.xy *= normalScale;
        normal = normalize( tbn * mapN );`)
      .replace('#include <lights_physical_pars_fragment>', LIGHT)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.sheenColor *= 1.0 - vSkin;');
  };
  material.customProgramCacheKey = () => 'rider-w15';
  return {
    material,
    uniforms(map, normalMap) { material.map.dispose(); material.normalMap.dispose(); material.map = map; material.normalMap = normalMap; },
    dispose() { material.map.dispose(); material.normalMap.dispose(); material.dispose(); },
  };
}
