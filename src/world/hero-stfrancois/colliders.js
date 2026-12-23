// hero-stfrancois colliders (Node-safe: no three.js, no DOM). The generic footprint colliders of the replaced
// buildings stay (ARCHITECTURE §5.6); this adds only what the models put outside those footprints: the free
// standing columns of the UBS portico on Place Saint-François (circles) and the strips where a street-level
// hero wall stands proud of the cadastral footprint, e.g. the BCV avant-corps (polygons; stfrancois.json → colliders).
export const DATA_FILE = 'hero-stfrancois/stfrancois.json';
/** swissBUILDINGS3D footprint ids replaced by this layer (also listed per building in the data file; 874 is the
 *  Chapelle de Guillaume Tell on Montbenon, data → chapel). */
export const HIDDEN_IDS = [1011, 1075, 1131, 1070, 874];

export async function registerColliders(world, { assets }) {
  let data;
  try { data = await assets.loadJSON(DATA_FILE); } catch { return { circles: 0 }; }
  let circles = 0, polys = 0, decks = 0;
  for (const c of data.colliders ?? []) {
    if (c.kind === 'circle') { world.addCircle(c.x, c.z, c.r, { yMin: c.yMin, yMax: c.yMax, kind: 'prop', id: c.id }); circles++; }
    // strips between a street-level hero wall that stands outside the generic footprint and that footprint
    if (c.kind === 'poly') { world.addPolygon(c.ring, { yMin: c.yMin, yMax: c.yMax, kind: 'building', id: c.id }); polys++; }
    // walkable low slabs (the Poste west terrace), with short ramps where the slab edge is above the step height
    if (c.kind === 'deck') { world.addDeck(c.pts.map(([x, z, y]) => ({ x, z, y })), c.width, { kind: 'deck', id: c.id }); decks++; }
  }
  return { circles, polys, decks };
}
