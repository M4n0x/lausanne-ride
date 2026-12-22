// Shared constants for every module. Owner: orchestrator — ask (in your report) before changing.
// Coordinate frame (see ARCHITECTURE.md):
//   x = E - origin.e   (metres, east positive)
//   z = origin.n - N   (metres, south positive; north is -z)
//   y = metres above sea level (swisstopo LN02 heights), NOT relative to anything
// Heading convention: radians clockwise from north. 0 = north (-z), PI/2 = east (+x).
//   direction = (sin h, 0, -cos h);  a model facing -z gets rotation.y = -h.

export const CONFIG = Object.freeze({
  title: 'Ça monte',
  subtitle: 'Lausanne à vélo',

  // Full-detail playable area in LV95 (EPSG:2056) metres.
  lv95: Object.freeze({ eMin: 2537000, eMax: 2539500, nMin: 1150250, nMax: 1153250 }),
  origin: Object.freeze({ e: 2538250, n: 1151750 }),
  bounds: Object.freeze({ xMin: -1250, xMax: 1250, zMin: -1500, zMax: 1500 }),

  // Chunk grid shared by terrain / imagery / buildings / trees.
  // chunk (cx, cz): x in [xMin + cx*size, xMin + (cx+1)*size), z in [zMin + cz*size, zMin + (cz+1)*size)
  // cx = 0 is the west edge, cz = 0 is the NORTH edge.
  chunk: Object.freeze({ size: 250, cols: 10, rows: 12 }),

  // Lake Geneva surface in the swissALTI3D DTM (flat, measured from the data).
  lakeLevel: 372.13,

  // Data root, relative to the page (Vite BASE_URL is prepended in the browser).
  dataDir: 'data/',

  physicsHz: 120,

  // Named places (local x/z, metres) — measured from OSM / Overture.
  places: Object.freeze({
    cathedral: { x: 61, z: -911, name: 'Cathédrale de Lausanne' },
    cathedralTerrace: { x: 49, z: -892, name: 'Place de la Cathédrale' },
    chateauStMaire: { x: 137, z: -1173, name: 'Château Saint-Maire' },
    riponne: { x: -50, z: -1085, name: 'Place de la Riponne' },
    rumine: { x: -15, z: -1048, name: 'Palais de Rumine' },
    palud: { x: -50, z: -842, name: 'Place de la Palud' },
    escaliersMarche: { x: -13, z: -867, name: 'Escaliers du Marché' },
    stFrancois: { x: -50, z: -608, name: 'Place Saint-François' },
    grandPont: { x: -209, z: -714, name: 'Grand-Pont' },
    europe: { x: -300, z: -741, name: "Place de l'Europe (Flon)" },
    belAir: { x: -349, z: -894, name: 'Place Bel-Air' },
    chauderon: { x: -579, z: -1043, name: 'Place Chauderon' },
    gare: { x: -369, z: -314, name: 'Gare de Lausanne' },
    olympic: { x: 6, z: 626, name: 'Musée Olympique' },
    ouchy: { x: -500, z: 823, name: "Château d'Ouchy" },
  }),

  // Used only if the docks layer has no spawn dock: open square, safe to stand on.
  fallbackSpawn: Object.freeze({ x: -50, z: -1085, heading: Math.PI }),
});

export const LV95_TO_LOCAL = (e, n) => ({ x: e - CONFIG.origin.e, z: CONFIG.origin.n - n });
