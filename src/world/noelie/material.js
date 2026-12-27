// Noélie's PBR materials:
//   body    photographed skin, face, hair, hands and dyed red shirtwaist bodice with 2048 px two-channel normal map,
//           per-vertex roughness, warm SSS skin wrap, and cotton-linen cloth sheen matched to the skirt.
//   costume casual red cotton-linen midi skirt & flat waist sash, finely braided straw chapeau, dark grosgrain ribbon,
//           lower-leg skin (with matching SSS wrap), and espresso leather flats with per-texel roughness & cloth sheen.
//   lashes  eyelashes and fine low-ponytail hair wisps with mip-preserving alpha-to-coverage.

const DRESS_SHEEN = 0.22;
const DRESS_SHEEN_ROUGH = 0.78;
const DRESS_SHEEN_COLOR = 0xd88e88; // warm red-tinted matte cotton sheen shared by bodice & skirt

export function createNoelieMaterials(THREE) {
  const px = (r, g, b, a, srgb) => {
    const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };

  // ---- 1. Body (skin, face, hair, hands + scanned red shirtwaist bodice)
  const body = new THREE.MeshPhysicalMaterial({
    roughness: 1, metalness: 0,
    map: px(160, 130, 110, 255, true), normalMap: px(0, 128, 0, 128, false), normalScale: new THREE.Vector2(1, 1),
    sheen: DRESS_SHEEN, sheenRoughness: DRESS_SHEEN_ROUGH, sheenColor: new THREE.Color(DRESS_SHEEN_COLOR),
    specularIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  body.name = 'noelie-body';
  const SKIN_LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
    `float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.42 ) / 1.42 );
    vec3 skinWrap = vSkin * vec3( 0.25, 0.09, 0.045 ) * ( wrapNL - dotNL ) * directLight.color;
    reflectedLight.directDiffuse += ( irradiance + skinWrap ) * diffuseBRDF`
  );
  body.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aRough;\nvarying float vRough;\nvarying float vSkin;\nvarying float vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = step( 1.5, aRough );\nvRough = aRough - 2.0 * vSkin;\nvCloth = step( 0.75, vRough ) * ( 1.0 - vSkin );');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRough;\nvarying float vSkin;\nvarying float vCloth;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp( vRough, 0.05, 1.0 );')
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = vec3( texture2D( normalMap, vNormalMapUv ).ag * 2.0 - 1.0, 0.0 );
        mapN.y = - mapN.y;
        mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );
        mapN.xy *= normalScale;
        normal = normalize( tbn * mapN );`)
      .replace('#include <lights_physical_pars_fragment>', SKIN_LIGHT)
      .replace('#include <lights_physical_fragment>', `
        #include <lights_physical_fragment>
        // Exact same matte cotton-linen sheen & soft specular on bodice as on skirt
        material.sheenColor *= vCloth;
        material.specularColor *= mix( 1.0, 0.42, vCloth );`);
  };
  body.customProgramCacheKey = () => 'noelie-body-v2';

  // ---- 2. Casual Red Dress Skirt, Straw Chapeau, Bare Calves & Espresso Flats
  const costume = new THREE.MeshPhysicalMaterial({
    roughness: 1, metalness: 0,
    map: px(170, 45, 50, 255, true), normalMap: px(0, 128, 214, 128, false), normalScale: new THREE.Vector2(1.0, 1.0),
    sheen: DRESS_SHEEN, sheenRoughness: DRESS_SHEEN_ROUGH, sheenColor: new THREE.Color(DRESS_SHEEN_COLOR),
    specularIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  costume.name = 'noelie-costume';
  const COSTUME_SKIN_LIGHT = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'reflectedLight.directDiffuse += irradiance * diffuseBRDF',
    `float cIsSkin = step( vMapUv.x, 0.50 ) * step( 0.50, vMapUv.y );
    float wrapNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.42 ) / 1.42 );
    vec3 skinWrap = cIsSkin * vec3( 0.25, 0.09, 0.045 ) * ( wrapNL - dotNL ) * directLight.color;
    reflectedLight.directDiffuse += ( irradiance + skinWrap ) * diffuseBRDF`
  );
  costume.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        vec4 cNrmSample = texture2D( normalMap, vNormalMapUv );
        roughnessFactor = clamp( cNrmSample.b, 0.16, 0.96 );`)
      .replace('#include <normal_fragment_maps>', `
        vec3 mapN = vec3( cNrmSample.ag * 2.0 - 1.0, 0.0 );
        mapN.y = - mapN.y;
        mapN.z = sqrt( max( 0.05, 1.0 - dot( mapN.xy, mapN.xy ) ) );
        mapN.xy *= normalScale;
        normal = normalize( tbn * mapN );`)
      .replace('#include <lights_physical_pars_fragment>', COSTUME_SKIN_LIGHT)
      .replace('#include <lights_physical_fragment>', `
        #include <lights_physical_fragment>
        // Matched matte cotton-linen sheen & soft specular on red skirt (u<0.5, v<0.5) and grosgrain ribbon (0.5..0.75, v>0.5)
        float isDress = step( vMapUv.x, 0.50 ) * step( vMapUv.y, 0.50 );
        float isRibbon = step( 0.50, vMapUv.x ) * step( vMapUv.x, 0.75 ) * step( 0.50, vMapUv.y );
        material.sheenColor *= max( isDress, isRibbon * 0.5 );
        material.specularColor *= mix( 1.0, 0.42, isDress );`);
  };
  costume.customProgramCacheKey = () => 'noelie-costume-v3';

  // ---- 3. Eyelashes & fine ponytail wisps
  const lashes = new THREE.MeshStandardMaterial({
    roughness: 0.52, metalness: 0,
    map: px(160, 130, 90, 0, true),
    alphaTest: 0.30, alphaToCoverage: true, side: THREE.DoubleSide,
  });
  lashes.name = 'noelie-lashes';

  return {
    body, costume, lashes,
    setTextures({ bodyColor, bodyNormal, costumeColor, costumeNormal, lashesMap }) {
      body.map.dispose(); body.normalMap.dispose();
      body.map = bodyColor; body.normalMap = bodyNormal;
      costume.map.dispose(); costume.normalMap.dispose();
      costume.map = costumeColor; costume.normalMap = costumeNormal;
      lashes.map.dispose();
      lashes.map = lashesMap;
      body.needsUpdate = costume.needsUpdate = lashes.needsUpdate = true;
    },
    dispose() {
      for (const m of [body, costume, lashes]) { m.map?.dispose(); m.normalMap?.dispose(); m.dispose(); }
    },
  };
}
