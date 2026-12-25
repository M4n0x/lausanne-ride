// hero-flon shared layout (Node-safe). Owner: hero-flon agent.
export const FLON_FILE = 'hero-flon/flon.json';
export const NEAR_DIST = 160; // m from the cluster's bounding box: full detail within, cheap LOD beyond
// shop kinds of the interior-mapped ground-floor glazing (kit.shop, index.js glass shader)
export const SHOP = { shop: 0, cafe: 1, cinema: 2, mixed: 3, shaft: 4 }; // shaft: glazed lift tower (tinted by the glass colour)
export const MATS = ['paint', 'stone', 'roof', 'gravel', 'glass', 'metal', 'lace', 'ashlar'];

// Paint atlas (paint.js draws it, models.js maps façades onto it). Canvas pixels, 2048², y down.
export const ATLAS = 2048;
export const REGION = {
  madS: [0, 0, 512, 512],
  madN: [512, 0, 1024, 512],
  madE: [0, 512, 1536, 1024],
  madW: [0, 1024, 1536, 1536],
  fasciaMad: [1024, 0, 2048, 96], // black steel fascia, white "MAD" scripts (one per 10 m)
  entrepot: [1024, 96, 2048, 224], // yellow band, black "ENTREPÔT" + pink tag (MAD ground floor, east)
  portFranc: [1024, 224, 2048, 352], // cream render with "Port Franc" lettering (Jumeaux west, south GF)
  quartier: [1024, 352, 2048, 448], // "QUARTIER DU FLON" (vertical on the green-glass office)
  cushion: [1536, 512, 2048, 1024], // membrane cushion: soft centre, vertical seams
  belair: [1024, 448, 2048, 512], // "BEL+AIR / LAUSANNE" on the Tour Bel-Air portico lintel
  metro: [1536, 1024, 2048, 1152], // "métro" sign on the Interface Flon station block
  // cut out (alpha): grasses and flowers of the Terrasse Jean-Monnet, 1.1 m wide; the bars of its railing, 1.9 m
  plants: [[1536, 1152, 1792, 1344], [1792, 1152, 2048, 1344], [1536, 1344, 1792, 1536]],
  bars: [1792, 1344, 2048, 1472],
  roofs: [0, 1536, 1536, 2048], // flat-roof orthophoto strip (public/data/hero-flon/roofs.webp, pipeline)
};
export const ROOFS_FILE = 'hero-flon/roofs.webp';
/** plan (x, z) → atlas uv for a building's roof crop b.roof = {px:[x0,y0,x1,y1] in the strip, world:[x0,z0,x1,z1]} */
export function roofUV(roof) {
  const r = REGION.roofs, [a, b, c, d] = roof.px, w = roof.world;
  const R = regionUV([r[0] + a, r[1] + b, r[0] + c, r[1] + d]);
  return (x, z) => R(Math.max(0, Math.min(1, (x - w[0]) / (w[2] - w[0]))), Math.max(0, Math.min(1, 1 - (z - w[1]) / (w[3] - w[1]))));
}
/** atlas pixel rect → fn(s, t) with s, t ∈ [0, 1] (s right, t up) → uv */
export function regionUV(r) {
  return (s, t) => [(r[0] + s * (r[2] - r[0])) / ATLAS, 1 - (r[3] - t * (r[3] - r[1])) / ATLAS];
}
