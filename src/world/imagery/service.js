// STUB imagery service — owned by the "imagery" agent (wave 1), who replaces the internals.
// Contract (used by the terrain layer; keep these names/semantics):
//   createImagery(ctx) -> Promise<{
//     getChunkTexture(cx, cz): THREE.Texture   // always returns a usable texture immediately;
//                                              // its .image may be upgraded IN PLACE later (needsUpdate=true)
//     update(dt, ctx): void                    // stream higher-res textures around ctx.focus / camera
//     overviewUrl: string | null               // whole-area image for minimap / HUD
//   }>
// Texture orientation: image row 0 = north edge (z0), column 0 = west edge (x0), texture.flipY = true,
//   so UVs are u = (x - x0) / size, v = 1 - (z - z0) / size for chunk bounds from geo.chunkBounds(cx, cz).
export async function createImagery(ctx) {
  const { THREE } = ctx;
  const cache = new Map();
  return {
    overviewUrl: null,
    getChunkTexture(cx, cz) {
      const k = `${cx}_${cz}`;
      if (!cache.has(k)) {
        const c = new THREE.Color().setHSL(0.22 + ((cx + cz) % 2) * 0.03, 0.25, 0.45);
        const tex = new THREE.DataTexture(new Uint8Array([c.r * 255, c.g * 255, c.b * 255, 255]), 1, 1);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        cache.set(k, tex);
      }
      return cache.get(k);
    },
    update() {},
  };
}
