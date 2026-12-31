// Well-known houses with new fronts on their surveyed volume (w19, fronts.js). One entry per house: frame(), build(B, { lod }), hide() -> rings (world, flat) of the parts taken away
// from the blocks that stand at the points `at` (looked up by pipeline/hero-palud/build.mjs: block numbers change), colliders() where the house stands out from the survey,
// porches(): points under a surveyed roof on posts that the model replaces. A ring may be { ring, keepShops }: the real shops and signs of the ground floor stay there.
// ownRoof: the model brings its own roofs too, so the surveyed ones go with the walls.
// ownSigns: the names the model writes itself (pipeline/signs hangs all others on its walls).
// divide: surveyed walls that run on past the end of a ring are divided there when the city is built (pipeline/buildings/deck_cuts.mjs): needed where the house goes on beside the model.
import { buildAcademie, acFrame, acHide } from './academie.js';
import { buildPalace, plFrame, plHide, plColliders } from './palace.js';
import { buildSavoy, svFrame, svHide, svColliders } from './savoy.js';
import { buildMercier, mmFrame, mmHide } from './mercier.js';
import { buildOpera, opFrame, opHide, opColliders } from './opera.js';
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
import { buildGrandpont1, gpFrame, gpHide, gpAt, gpColliders } from './grandpont1.js';
import { buildMauborget, mbFrame, mbHide, mbDetails, mbNames } from './mauborget.js';
import { buildPalmiers, apFrame, apHide, apAt, apColliders } from './palmiers.js';
import { buildConservatoire, cnFrame, cnHide, cnAt, cnNames, cnColliders } from './conservatoire.js';
import { buildMercerie, mcFrame, mcHide, mcAt, mcColliders } from './mercerie.js';
import { buildCentrale31 } from './centrale31.js';
import { ceFrame, ceHide, ceAt, ceColliders } from './centrale31-plan.js';
import { buildRuchonnet } from './ruchonnet.js';
import { ruFrame, ruHide, ruAt, ruColliders } from './ruchonnet-plan.js';
import { buildRuchonnet19 } from './ruchonnet19.js';
import { rnFrame, rnHide, rnAt, rnColliders } from './ruchonnet19-plan.js';
import { buildRuchonnet15 } from './ruchonnet15.js';
import { rfFrame, rfHide, rfAt, rfColliders } from './ruchonnet15-plan.js';
import { buildRuchonnet1 } from './ruchonnet1.js';
import { r1Frame, r1Hide, r1At, r1Colliders } from './ruchonnet1-plan.js';
import { buildRuchonnet3 } from './ruchonnet3.js';
import { r3Frame, r3Hide, r3At, r3Colliders } from './ruchonnet3-plan.js';
import { buildPolice, poFrame, poHide, poAt, poColliders } from './police.js';
import { buildEyeHospital } from './eye-hospital.js';
import { ehFrame, ehHide, ehAt, ehColliders } from './eye-hospital-plan.js';
import { buildCinemaModerne } from './cinema-moderne.js';
import { ciFrame, ciHide, ciAt, ciColliders } from './cinema-moderne-plan.js';

const pt = (F, u, c) => { const p = F(u, 0, c); return [p[0], p[2]]; };
export const KNOWN = {
  academie: { frame: acFrame, build: buildAcademie, hide: acHide, at: () => [pt(acFrame(), 28, -8), pt(acFrame(), 60, 8)] },
  palace: { frame: plFrame, build: buildPalace, hide: plHide, ownSigns: ['Lausanne Palace'], at: () => [pt(plFrame(), 20, -6), pt(plFrame(), 80, -4)], porches: () => [pt(plFrame(), 45, 3)], colliders: plColliders },
  savoy: { frame: svFrame, build: buildSavoy, hide: svHide, ownRoof: true, ownSigns: ['Hôtel Royal Savoy'], colliders: svColliders, at: () => [pt(svFrame(), 33, -14)] },
  mercier: { frame: mmFrame, build: buildMercier, hide: mmHide, at: () => [pt(mmFrame(), 40, 13)] },
  opera: { frame: opFrame, build: buildOpera, hide: opHide, at: () => [pt(opFrame(), 20, -6), pt(opFrame(), 20, -40)], colliders: opColliders },
  arlaud: { frame: arFrame, build: buildArlaud, hide: arHide, at: () => [pt(arFrame(), 13, -6)] },
  monrepos: { frame: mrFrame, build: buildMonrepos, hide: mrHide, details: mrDetails, at: () => [pt(mrFrame(), 12, -8)], colliders: mrColliders },
  etraz: { frame: ezFrame, build: buildEtraz, hide: ezHide, ownSigns: ezNames(), at: () => [pt(ezFrame(), 12, -6), pt(ezFrame(), 37, -5)], colliders: ezColliders },
  caroline: { frame: crFrame, build: buildCaroline, hide: crHide, details: crDetails, ownSigns: ['Coiffure Athénée'], at: () => [pt(crFrame(), 15, -6)], colliders: crColliders },
  caroline8: { frame: c8Frame, build: buildCaroline8, hide: c8Hide, details: c8Details, at: () => [pt(c8Frame(), 10, -4)], porches: () => [pt(c8Frame(), 22, 1.5)], colliders: c8Colliders, divide: true },
  parkingMontbenon: { frame: pmonFrame, build: buildParkingMontbenon, hide: pmonHide, details: pmonDetails, buried: true, at: () => [pt(pmonFrame(), 30, -20)] },
  // (its block has no outline under the park: looked up where it stands free)
  parkingRepos: { frame: rpFrame, build: buildParkingRepos, hide: rpHide, details: rpDetails, ownSigns: ['Shell', 'Parking Mon-Repos'], at: () => [[496, -620]], colliders: rpColliders },
  closelet: { frame: clFrame, build: buildCloselet, hide: clHide, details: clDetails, at: () => [pt(clFrame(), 6, -4)] },
  edipresse: { frame: edFrame, build: buildEdipresse, hide: edHide, details: edDetails, ownRoof: true, ownSigns: edNames(), at: () => [pt(edFrame(), 6, -12), pt(edFrame(), 22, -16), pt(edFrame(), -5, -14)], colliders: edColliders },
  // Rue du Petit-Chêne in three parts (petit-chene.js)
  petitBas: { frame: pcFrame, build: buildBas, hide: () => pcHide('bas'), details: () => pcDetails('bas'), at: () => pcAt('bas'), colliders: pcColliders },
  petitMitte: { frame: pcFrame, build: buildMitte, hide: () => pcHide('mitte'), details: () => pcDetails('mitte'), at: () => pcAt('mitte'), ownSigns: ['Alpha by Fassbind', 'Alpha-Palmiers'] },
  // the hotel behind the front of no. 34: court, planted roofs, light wells (palmiers-plan.js)
  palmiers: { frame: apFrame, build: buildPalmiers, hide: apHide, at: apAt, ownRoof: true, colliders: apColliders },
  petitHaut: { frame: pcFrame, build: buildHaut, hide: () => pcHide('haut'), details: () => pcDetails('haut'), at: () => pcAt('haut') },
  rhodanie2: { frame: rhFrame, build: buildRhodanie2, hide: rhHide, details: rhDetails, at: () => [pt(rhFrame(), 12, -4)], colliders: rhColliders },
  navigation16: { frame: nvFrame, build: buildNavigation16, hide: nvHide, details: nvDetails, ownRoof: true, at: () => [pt(nvFrame(), 12, -10), pt(nvFrame(), 33, -1)], colliders: nvColliders },
  mauborget: { frame: mbFrame, build: buildMauborget, hide: mbHide, details: mbDetails, ownRoof: true, ownSigns: mbNames(), at: () => [pt(mbFrame(), 10, -6)] },
  // Rue du Grand-Pont 1: the house keeps its walls and its raised roof, what is wrong of it is cut out of the mesh (deck_cuts.mjs SPACES)
  grandpont1: { frame: gpFrame, build: buildGrandpont1, hide: gpHide, at: gpAt, colliders: gpColliders, cut: true }, // (cut: its old walls are cut out of the mesh of the survey, pipeline/buildings/deck_cuts.mjs, nothing of it is hidden when the page loads)
  // the music school at the Rue de la Grotte, whole house (conservatoire-front.js: its front to the forecourt)
  conservatoire: { frame: cnFrame, build: buildConservatoire, hide: cnHide, details: cnHide, at: cnAt, ownRoof: true, ownSigns: cnNames(), colliders: cnColliders },
  mercerie: { frame: mcFrame, build: buildMercerie, hide: mcHide, details: mcHide, at: mcAt, ownRoof: true, colliders: mcColliders, divide: true },
  police: { frame: poFrame, build: buildPolice, hide: poHide, details: poHide, at: poAt, ownRoof: true, ownSigns: ['Hôtel de police'], colliders: poColliders, divide: true },
  // the new wing of the eye hospital Jules-Gonin (the old hospital behind it is the same block of the survey and stays)
  eyeHospital: { frame: ehFrame, build: buildEyeHospital, hide: ehHide, details: ehHide, at: ehAt, ownRoof: true, colliders: ehColliders },
  // the two houses over the museums' square
  ruchonnet: { frame: ruFrame, build: buildRuchonnet, hide: ruHide, details: ruHide, at: ruAt, ownRoof: true, colliders: ruColliders },
  ruchonnet19: { frame: rnFrame, build: buildRuchonnet19, hide: rnHide, details: rnHide, at: rnAt, ownRoof: true, colliders: rnColliders },
  ruchonnet15: { frame: rfFrame, build: buildRuchonnet15, hide: rfHide, details: rfHide, at: rfAt, ownRoof: true, colliders: rfColliders },
  ruchonnet1: { frame: r1Frame, build: buildRuchonnet1, hide: r1Hide, details: r1Hide, at: r1At, ownRoof: true, colliders: r1Colliders, divide: true }, // (the east end of a block with six more houses: their walls are divided at its border)
  ruchonnet3: { frame: r3Frame, build: buildRuchonnet3, hide: r3Hide, details: r3Hide, at: r3At, ownRoof: true, colliders: r3Colliders, divide: true }, // (numbers 3 to 9 of the same block)
  centrale31: { frame: ceFrame, build: buildCentrale31, hide: ceHide, details: ceHide, at: ceAt, ownRoof: true, ownSigns: ['Ethno Tattoo Piercing', 'Blossem vo', 'Centre Igokat', 'Boutique Flash Dance'], colliders: ceColliders },
  // the hall at the round corner; the restaurant beside it and the houses in the court are the same block of the survey and stay
  cinemaModerne: { frame: ciFrame, build: buildCinemaModerne, hide: ciHide, details: ciHide, at: ciAt, ownRoof: true, ownSigns: ['Moderne'], colliders: ciColliders },
  arcade: { frame: arcadeFrame, build: buildArcade, hide: arcHide, details: acDetails, ownRoof: true, ownSigns: acNames(), at: acAt, colliders: acColliders },
  galerieSud: { frame: gsFrame, build: buildGalerieSud, hide: gsHide, at: () => [pt(gsFrame(), 4, -4), pt(gsFrame(), 15, -4)] },
  galerieNord: { frame: gnFrame, build: buildGalerieNord, hide: gnHide, at: () => [pt(gnFrame(), 4, -4), pt(gnFrame(), 14, -4)] },
};
/** Hidden parts of a house: every ring for every block it touches. */
export const knownParts = (key, blocks) => {
  const { hide, details, ownSigns } = KNOWN[key], R = [...hide(), ...(details?.() ?? []).map((ring) => ({ ring, details: true }))];
  return [...new Set(blocks)].filter((id) => id != null).flatMap((id) => R.map((r) => ({ id, ring: r.ring ?? r, ...(r.keepShops && { keepShops: true }), ...(r.details && { details: true }), ...(r.noShops && { noShops: true }), ...(ownSigns && { ownSigns }) })));
};
