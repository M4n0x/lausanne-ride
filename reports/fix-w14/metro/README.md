# Wave 14, metro: every M2 entrance

Pictures: `pairs.jpg` (before | after | photo), `before/`, `after/`. Robot: `robot/`.

| Station | Entrance (after shot) | Before | After | Accessible |
|---|---|---|---|---|
| Ouchy | South front (ouchyS) | no entrance | glass doors with the "Métro-Ouchy" sign | yes, to the closed doors |
| Ouchy | North-west side (ouchyW) | sign pole at a blank wall | doors, band, totem | yes, to the closed doors |
| Jordils | Lift (jordS) | missing | white lift + totem | yes |
| Jordils | West ramp and stair, SE stair, NE stair (jordW, jordN, jordNE) | missing | 3 open cuts with glass guards and doors | yes, down to the doors and back up |
| Délices | West and east edicules (delW, delE) | missing, false pit in the slab | 2 edicules + totems on the restored slab | yes |
| Grancy | West and east doors (granW, granE) | generic house | the low glass station with 2 doors, track mouth open | yes |
| Gare | 3 facade doors (gareDoor) | red signs only | 3 doors with canopies | yes, to the closed doors |
| Gare | Open stair (gareStair) | present, old signs | rebuilt, right sign, totem | yes, down to the doors and back up |
| Flon | Main door (flonMain) | no door | "métro" doors | yes |
| Flon | Hall east, hall west, north edicule (flonE, flonHW, flonN) | no doors, one sign | doors + totems | yes |
| Riponne | Portico stair (ripEsc) | brick hut | white portico over an open stair | yes, down to the doors and back up |
| Riponne | Two lifts (ripLift) | a sign pole | 2 white lifts | yes |
| Riponne | Lower stair (ripPit) | missing | open stair between the lifts | rideable down and up; **looks covered**, see "for roads" |
| Riponne | Rue de l'Arlaud (ripArl) | missing | doors in a wall | yes |
| Bessières | Two glass lift kiosks (besS, besN) | floating / missing | on the pavement, as in the photo | yes |
| Bessières | Platform-level door (besL) | missing | door at the top of the real steps | yes |
| Ours | Shelter with 2 lifts (ours) | generic block | open white shelter, 2 lifts, totem | yes |
| CHUV | Rue du Bugnon door (chuvW) | sign in an enclosed courtyard | "métro" doors on the street | yes |
| CHUV | Two north doors (chuvN) | no doors | 2 doors + totem | yes |

## QA findings
- stfrancois-w13-04 (floating Bessières kiosk): fixed, both kiosks stand on the pavement.
- flon-w13-03 (pit by the red lift tower): fixed, terrain filled at (-300..-279, -737..-707) to 479.3 m.
- slopes-w13-02 (Délices portal): fixed; one portal at z = 186, slab back to its surveyed height. Two stubs of old walls stay, see "for walls".
- Also: Grancy track mouth had terrain spikes in it; cut away.

## Checks
- `test/metro.test.js` 9/9. The robot rider starts about 30 m away, reaches every M2 entrance, goes down all 6 cuts and back up.
- `npm test`: 356 of 358 pass. The 2 failures are in `test/signs.test.js` (logo tile "avec" on no shop, no logo for "aldi"): the logos work in progress, not metro.
- Robot quick run vs w13-final: actionable spots 67 -> 66, fall-through 0, stuck 0. Total clusters 164 -> 167, and actionable wall-on-way 20 -> 21.
  New: the closed Ouchy door (-589, 785; OSM way 796231203 continues 1 m indoors, actionable), and single, non-actionable touches at the Jordils west ramp (2), the Gare stair (1) and building 309 (1, not metro).
- Browser: no console errors in the final shots.
- Budget (metro layer): opaque triangles 134,680 -> 134,924, glass 36 -> 382; same number of meshes. Sign atlas 2048 x 1152. Terrain hole slots 16 -> 20 (17 used).

## For other owners
- **roads:** add way **130073008** to `HERO_SURFACES` in `src/world/roads/build.js`. The roads layer draws its flat steps over the open lower Riponne stair. Without the roads layer the stair shows correctly.
- **walls:** rebuild; drop walls 142, 148, 149 at Délices follow the old false pit. The dark recess there is only 1.2 m deep to hide them (`depth` in `HOLES`); remove that after the rebuild.
- **hero-flon:** the "métro" sign on the Place de l'Europe edicule still has the old red-square "m".
- **terrain / lead:** a rebake of unchanged HEAD already differs from the shipped terrain in 645 cells (363 by more than 0.5 m, up to about 8 m, mostly east of Flon and at Bessières). I merged only my two boxes (x -480..-400, z -20..245 and x -304..-275, z -768..-703; 507 cells). The next full bake will bring the drift in: check it then.
- **robot excludes:** way 796231203 could join `reports/buildings-fix/exclude-ways.json` (its end is indoors).

## Limits
- No entrance photos found for Jordils, Gare, Ours and CHUV: position and type from OSM and the orthophoto, look from the tl standard at other stations.
- Doors are closed at the facade: Gare's indoor stairs and the Ouchy passage are not modelled.
- `metro.json` fields: `pipeline/metro/README.md`.

## Photo sources
Riponne (`ref/`, Wikimedia Commons, CC BY-SA): Lausanne-Riponne-métro-a-INOVIL, -b, -d-INOVIL; Riponne-M Bejart m2 081213. Others: `reports/metro/README.md`. Used as reference only.
