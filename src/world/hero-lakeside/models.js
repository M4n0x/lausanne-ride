// hero-lakeside models (Node-safe): one Kit per site and LOD, collider shapes. Owner: hero-lakeside agent.
import { Kit, localFrame } from './kit.js';
import { MATS } from './layout.js';
import { buildMuseum, museumColliders } from './museum.js';
import { buildHaldimand } from './haldimand.js';
import { buildMcba, mcbaColliders } from './mcba.js';
import { buildMudac, mudacColliders } from './mudac.js';
import { buildThai, thaiColliders } from './thai.js';
import { buildAnglaise, anglaisePlan, anglaiseButtresses, ANG } from './anglaise.js';

/** Geometry of one site at one LOD ('near' | 'far'). ground(x, z) → terrain height. */
export function buildSite(site, lod, ground) {
  const kit = new Kit(MATS);
  if (site.key === 'museum') buildMuseum(kit, site, lod, ground);
  else if (site.key === 'haldimand') buildHaldimand(kit, site, lod);
  else if (site.key === 'thai') buildThai(kit, site, lod);
  else if (site.key === 'anglaise') buildAnglaise(kit, site, lod);
  else if (site.key === 'mcba') buildMcba(kit, site, lod, ground);
  else if (site.key === 'mudac') buildMudac(kit, site, lod);
  kit.uvScale = 1; kit.uvConst = null;
  return kit;
}

/** All sites, both LODs: { sites: [{ site, near, far }], ids } */
export function buildLakeside(data, ground) {
  const sites = data.sites.map((site) => ({ site, far: buildSite(site, 'far', ground), near: buildSite(site, 'near', ground) }));
  return { sites, ids: data.sites.flatMap((s) => s.ids) };
}

/**
 * Colliders where the models differ from the generic footprints (which stay): the church's east bay and buttresses,
 * the museum's columns, flame cauldron and stele; the MCBA's fin zone (outside the footprint) and entrance box; the mudac cube (its survey footprint is the building pit). → [{ id, ring?: [x0, z0, ...], circle?: [x, z, r], yMin, yMax }]
 */
export function colliderShapes(data, ground) {
  const out = [];
  for (const site of data.sites) {
    if (site.key === 'museum') for (const c of museumColliders(site, ground)) out.push({ ...c, id: `hero-lakeside:museum:${c.id}` });
    if (site.key === 'mcba') for (const c of mcbaColliders(site, ground)) out.push({ ...c, id: `hero-lakeside:mcba:${c.id}` });
    if (site.key === 'mudac') for (const c of mudacColliders(site)) out.push({ ...c, id: `hero-lakeside:mudac:${c.id}` });
    if (site.key === 'thai') for (const c of thaiColliders(site)) out.push({ ...c, id: `hero-lakeside:thai:${c.id}` });
    if (site.key === 'anglaise') {
      const LF = localFrame(site.frame.ox, site.frame.oz, site.frame.deg);
      out.push({ id: 'hero-lakeside:anglaise:plan', ring: anglaisePlan().flatMap(([a, b]) => LF.W(a, b)), yMin: ANG.base - 1, yMax: ANG.ridge });
      anglaiseButtresses().forEach(([a0, b0, a1, b1], i) => {
        out.push({ id: `hero-lakeside:anglaise:buttress${i}`, ring: [[a0, b0], [a1, b0], [a1, b1], [a0, b1]].flatMap(([a, b]) => LF.W(a, b)), yMin: ANG.base - 1, yMax: 431 });
      });
    }
  }
  return out;
}
