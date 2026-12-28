// Well-known houses with new fronts on their surveyed volume (w19, fronts.js). One entry per house: frame(), build(B, { lod }), hide() -> rings (world, flat) of the parts taken away
// from the blocks that stand at the points `at` (looked up by pipeline/hero-palud/build.mjs: block numbers change), colliders() where the house stands out from the survey,
// porches(): points under a surveyed roof on posts that the model replaces. A ring may be { ring, keepShops }: the real shops and signs of the ground floor stay there.
// ownRoof: the model brings its own roofs too, so the surveyed ones go with the walls.
// ownSigns: the names the model writes itself (pipeline/signs hangs all others on its walls).
import { buildAcademie, acFrame, acHide } from './academie.js';
import { buildPalace, plFrame, plHide, plColliders } from './palace.js';
import { buildSavoy, svFrame, svHide, svColliders } from './savoy.js';
import { buildMercier, mmFrame, mmHide } from './mercier.js';
import { buildOpera, opFrame, opHide } from './opera.js';
import { buildArlaud, arFrame, arHide } from './arlaud.js';
import { buildMonrepos, mrFrame, mrHide, mrDetails, mrColliders } from './monrepos.js';
import { buildEtraz, ezNames, ezFrame, ezHide, ezColliders } from './etraz.js';
import { buildCaroline, crFrame, crHide, crDetails, crColliders } from './caroline.js';
import { buildCaroline8, c8Frame, c8Hide, c8Details, c8Colliders } from './caroline8.js';
import { buildParkingMontbenon, pmonFrame, pmonHide, pmonDetails } from './parking-montbenon.js';
import { buildParkingRepos, rpFrame, rpHide, rpDetails, rpColliders } from './parking-repos.js';
import { buildGalerieSud, buildGalerieNord, gsFrame, gnFrame, gsHide, gnHide } from './galerie-fronts.js';
import { buildEdipresse, edFrame, edHide, edDetails, edColliders, edNames } from './edipresse.js';
import { buildBas, buildMitte, buildHaut, pcFrame, pcHide, pcDetails, pcAt, pcColliders } from './petit-chene.js';
import { buildCloselet, clFrame, clHide, clDetails } from './closelet.js';
import { buildRhodanie2, rhFrame, rhHide, rhDetails, rhColliders } from './rhodanie2.js';
import { buildNavigation16, nvFrame, nvHide, nvDetails, nvColliders } from './navigation16.js';
import { buildArcade, arcadeFrame, acHide as arcHide, acDetails, acAt, acNames, acColliders } from './arcade.js';
import { buildMauborget, mbFrame, mbHide, mbDetails, mbNames } from './mauborget.js';

const pt = (F, u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
export const KNOWN = {
  academie: { frame: acFrame, build: buildAcademie, hide: acHide, at: () => [pt(acFrame(), 28, -8), pt(acFrame(), 60, 8)] },
  palace: { frame: plFrame, build: buildPalace, hide: plHide, ownSigns: ['Lausanne Palace'], at: () => [pt(plFrame(), 20, -6), pt(plFrame(), 80, -4)], porches: () => [pt(plFrame(), 45, 3)], colliders: plColliders },
  savoy: { frame: svFrame, build: buildSavoy, hide: svHide, ownRoof: true, ownSigns: ['Hôtel Royal Savoy'], colliders: svColliders, at: () => [pt(svFrame(), 33, -14)] },
  mercier: { frame: mmFrame, build: buildMercier, hide: mmHide, at: () => [pt(mmFrame(), 40, 13)] },
  opera: { frame: opFrame, build: buildOpera, hide: opHide, at: () => [pt(opFrame(), 20, -6), pt(opFrame(), 20, -40)] },
  arlaud: { frame: arFrame, build: buildArlaud, hide: arHide, at: () => [pt(arFrame(), 13, -6)] },
  monrepos: { frame: mrFrame, build: buildMonrepos, hide: mrHide, details: mrDetails, at: () => [pt(mrFrame(), 12, -8)], colliders: mrColliders },
  etraz: { frame: ezFrame, build: buildEtraz, hide: ezHide, ownSigns: ezNames(), at: () => [pt(ezFrame(), 12, -6), pt(ezFrame(), 37, -5)], colliders: ezColliders },
  caroline: { frame: crFrame, build: buildCaroline, hide: crHide, details: crDetails, ownSigns: ['Coiffure Athénée'], at: () => [pt(crFrame(), 15, -6)], colliders: crColliders },
  caroline8: { frame: c8Frame, build: buildCaroline8, hide: c8Hide, details: c8Details, at: () => [pt(c8Frame(), 10, -4)], porches: () => [pt(c8Frame(), 22, 1.5)], colliders: c8Colliders },
  parkingMontbenon: { frame: pmonFrame, build: buildParkingMontbenon, hide: pmonHide, details: pmonDetails, buried: true, at: () => [pt(pmonFrame(), 30, -20)] },
  // (its block has no outline under the park: looked up where it stands free)
  parkingRepos: { frame: rpFrame, build: buildParkingRepos, hide: rpHide, details: rpDetails, ownSigns: ['Shell', 'Parking Mon-Repos'], at: () => [[496, -620]], colliders: rpColliders },
  closelet: { frame: clFrame, build: buildCloselet, hide: clHide, details: clDetails, at: () => [pt(clFrame(), 6, -4)] },
  edipresse: { frame: edFrame, build: buildEdipresse, hide: edHide, details: edDetails, ownRoof: true, ownSigns: edNames(), at: () => [pt(edFrame(), 6, -12), pt(edFrame(), 22, -16), pt(edFrame(), -5, -14)], colliders: edColliders },
  // Rue du Petit-Chêne in three parts (petit-chene.js)
  petitBas: { frame: pcFrame, build: buildBas, hide: () => pcHide('bas'), details: () => pcDetails('bas'), at: () => pcAt('bas'), colliders: pcColliders },
  petitMitte: { frame: pcFrame, build: buildMitte, hide: () => pcHide('mitte'), details: () => pcDetails('mitte'), at: () => pcAt('mitte'), ownSigns: ['Alpha by Fassbind', 'Alpha-Palmiers'] },
  petitHaut: { frame: pcFrame, build: buildHaut, hide: () => pcHide('haut'), details: () => pcDetails('haut'), at: () => pcAt('haut') },
  rhodanie2: { frame: rhFrame, build: buildRhodanie2, hide: rhHide, details: rhDetails, at: () => [pt(rhFrame(), 12, -4)], colliders: rhColliders },
  navigation16: { frame: nvFrame, build: buildNavigation16, hide: nvHide, details: nvDetails, ownRoof: true, at: () => [pt(nvFrame(), 12, -10), pt(nvFrame(), 33, -1)], colliders: nvColliders },
  mauborget: { frame: mbFrame, build: buildMauborget, hide: mbHide, details: mbDetails, ownRoof: true, ownSigns: mbNames(), at: () => [pt(mbFrame(), 10, -6)] },
  arcade: { frame: arcadeFrame, build: buildArcade, hide: arcHide, details: acDetails, ownRoof: true, ownSigns: acNames(), at: acAt, colliders: acColliders },
  galerieSud: { frame: gsFrame, build: buildGalerieSud, hide: gsHide, at: () => [pt(gsFrame(), 4, -4), pt(gsFrame(), 15, -4)] },
  galerieNord: { frame: gnFrame, build: buildGalerieNord, hide: gnHide, at: () => [pt(gnFrame(), 4, -4), pt(gnFrame(), 14, -4)] },
};
/** Hidden parts of a house: every ring for every block it touches. */
export const knownParts = (key, blocks) => {
  const { hide, details, ownSigns } = KNOWN[key], R = [...hide(), ...(details?.() ?? []).map((ring) => ({ ring, details: true }))];
  return [...new Set(blocks)].filter((id) => id != null).flatMap((id) => R.map((r) => ({ id, ring: r.ring ?? r, ...(r.keepShops && { keepShops: true }), ...(r.details && { details: true }), ...(ownSigns && { ownSigns }) })));
};
