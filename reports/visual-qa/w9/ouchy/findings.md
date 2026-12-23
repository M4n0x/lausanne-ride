# Visual QA Report — Ouchy (`w9`)

**Coverage:** 160 street stops (268 standard chase/kerb views across 35 streets) + 17 targeted close-up views (default spawn, riding in motion, first-person, rider close-ups, and Ouchy hero landmarks). Zero runtime/console errors during capture.

**Findings summary:** **29 total** — **18 high**, **8 medium**, **3 low**.

---

## Top 10 Issues (Most Visible First)

1. **Low-poly clay cars with corrupted rear license plates & matte-black glass (`ouchy-08`, high, systemic, ~45 sightings)**
   - Cars along Quai de Belgique, Quai d'Ouchy, and Place de la Navigation look like blobby melted clay shells with opaque flat-black windows, jagged glowing pink/orange taillights, identical `418` plates on most vehicles, and corrupted rear plates where giant Swiss/Vaud shields cover the text.
   - Images: `p113-quai-de-belgique-chase.png` (`crops/ouchy-08.png`), `p101-avenue-de-rhodanie-chase.png`, `p108-avenue-d-ouchy-chase.png`, `p112-quai-de-belgique-chase.png`.

2. **Detached floating leaf-card strips in open sky (`ouchy-04`, high, systemic, ~18 sightings)**
   - Disconnected leaf-card quads and stretched diagonal foliage ribbons float meters away from tree canopies — including right in the player's very first spawn frame facing Château d'Ouchy.
   - Images: `p120-quai-d-ouchy-right.png` (`crops/ouchy-04.png`), `c01-spawn-default.png`, `p155-jetee-d-osches-chase.png`, `c11-p155-jetty-defects.png`.

3. **Broken, roller-coaster warped lakeside stone parapet wall (`ouchy-01`, high)**
   - Along eastern Quai de Belgique, a ~5 m section of the stone parapet wall is missing and the adjacent wall plunges into a dramatic U-shaped wave with a hovering coping strip (smaller V-notches also appear along Quai d'Ouchy).
   - Images: `c10-p159-warped-wall-closeup.png` (`crops/ouchy-01.png`), `p159-quai-de-belgique-chase.png`, `p120-quai-d-ouchy-right.png`.

4. **Parked cars impaled by poles/meters and parked on grass lawns (`ouchy-03`, high, systemic, ~14 sightings)**
   - On Quai d'Ouchy, a streetlamp post, a blue `P` sign pole, and a parking meter all pierce straight through the same parked white car; elsewhere whole rows of parked cars sit on green grass verges (`p019`) or inside yellow bus-stop zones (`p137`).
   - Images: `p140-quai-d-ouchy-chase.png` (`crops/ouchy-03.png`), `p019-avenue-d-ouchy-chase.png`, `p137-quai-d-ouchy-chase.png`, `p141-quai-d-ouchy-right.png`.

5. **Blown-out pure white sunlit plazas at Place de la Navigation (`ouchy-10`, high, systemic, ~10 sightings)**
   - Right at the starting showcase plaza, direct sunlight clips the light paving to solid pure white with zero visible stone joints or texture grain.
   - Images: `p113-quai-de-belgique-chase.png` (`crops/ouchy-10.png`), `p102-unnamed-chase.png`, `c02-ride-forward.png`, `c13-place-navigation-hotel-roof.png`.

6. **Pedestrian screen-door dithering, mannequin look, and clipping (`ouchy-15`, high, systemic, ~35 sightings)**
   - Close pedestrians along the bustling quays turn into coarse stippled screen-door grids showing the bike right through their torsos, with featureless doll faces, knife-thin hands, legs poking through skirts (`p109`), and zero avoidance of the rider or bushes.
   - Images: `p098-quai-des-savoyards-chase.png` (`crops/ouchy-15.png`), `p099-quai-des-savoyards-chase.png`, `p109-vieux-port-chase.png`, `p136-quai-d-ouchy-chase.png`.

7. **Massive floating tan slab with tree punching straight through it (`ouchy-02`, high)**
   - Beside Avenue des Oscherins, a huge untextured tan horizontal platform floats in mid-air above a hollow white void while a full-sized tree grows straight up through the slab and a black railing spans the gap.
   - Images: `c14-oscherins-floating-slab.png` (`crops/ouchy-02.png`), `p073-avenue-des-oscherins-chase.png`.

8. **Key Ouchy hero landmarks missing or severely degraded (`ouchy-12`, `ouchy-13`, `ouchy-17`, high)**
   - **Musée Olympique & Parc Olympique** (`c17-olympic-museum-facade.png`, `crops/ouchy-13.png`): rendered as a dark-grey office warehouse with blue shop awnings above a bare stretched slope — missing the white marble colonnade, terraced walls, monumental stairs, Olympic rings, and flame cauldron.
   - **Tour Haldimand** (`c09-tour-haldimand-closeup.png`, `crops/ouchy-12.png`): rendered as a blank, flat-topped smooth grey corrugated concrete silo instead of the 1825 romantic gothic stone ruin tower.
   - **Beau-Rivage Palace** (`c15-beau-rivage-clear.png`, `crops/ouchy-17.png`): faceted low-poly rotunda dome and mansards with smeared brown textures above a heavily blurred aerial-orthophoto garden.

9. **Asphalt contour-line loops & jetty terrain/water holes (`ouchy-16`, `ouchy-05`, `ouchy-06`, high)**
   - Crisp white and black closed contour-line loops appear across asphalt roads in first-person and chase views (`c03-first-person.png`, `crops/ouchy-16.png`).
   - Jetée d'Osches has a dark-grey polygonal asphalt patch poking through the stone paving under the bike plus a blue rectangular water hole on the concrete edge (`p155-jetee-d-osches-chase.png`, `crops/ouchy-05.png`), and marina quays show blue triangular seam holes with boat bows clipping onto the concrete (`p092-quai-des-savoyards-chase.png`, `crops/ouchy-06.png`).

10. **Bike tires sunk into road, chase camera inside ghost cars, paper-thin floating roofs, and crinkled retaining walls (`ouchy-14`, `ouchy-09`, `ouchy-07`, `ouchy-11`, `ouchy-18`, high)**
    - Bicycle tires sink ~10–15 cm into the pavement (`c05-rider-closeup-front.png`, `crops/ouchy-14.png`), and the rider's head has a strange dark mask/jaw-band and hollow sleeves if the chase camera clips inward (`p052`).
    - Traffic cars drive into the chase camera behind the bike, rendering as single-sided ghost rigs of floating wheels and mirrors (`p024-chemin-de-beau-rivage-chase.png`, `crops/ouchy-09.png`).
    - Lakeside kiosks/pavilions have paper-thin zero-thickness floating tan roofs (`p147-unnamed-left.png`, `crops/ouchy-07.png`), steep retaining walls crinkle like folded fabric (`p027-avenue-de-l-elysee-right.png`, `crops/ouchy-11.png`), and `ZONE 30` road markings are upside-down (`p041-chemin-de-la-metairie-chase.png`, `crops/ouchy-18.png`).

---

## Other Notable Medium / Low Findings

- **Opaque black glass on hero structures (`ouchy-19`, medium):** Château d'Ouchy's winter garden (`p111-vieux-port-right.png`), Hôtel d'Angleterre's ground arches (`p108-avenue-d-ouchy-right.png`), and CGN paddle steamer windows (`p150-unnamed-chase.png`) are flat pitch-black voids.
- **Procedural roof & slope-grounding glitches (`ouchy-20`, `ouchy-21`, medium):** Pale wedge dormers, dark roof smears, and a tree poking through a terracotta roof at Place de la Navigation (`c13`, `p113`); windows sliced diagonally by sloped sidewalks and horizontal white floor-slab z-fighting lines (`p078-right`, `p041`, `p082`).
- **Over-scaled plane tree trunks (`ouchy-22`, medium):** Promenade plane trees along Vieux-Port and Quai d'Ouchy are 1.5–2 m wide cylinders with blurry bark and no root flare or grates (`p144-unnamed-right.png`, `p151-unnamed-chase.png`).
- **Dangling trolleybus wires, blank banners, missing CGN pier furniture, cloned marina boats, and errant traffic/pedestrians (`ouchy-23`–`ouchy-26`, medium).**
- **Flat blank secondary walls, untextured plastic-red PubliBike boxes, and spiky grass on bare dirt slopes (`ouchy-27`–`ouchy-29`, low).**

---

## What Already Looks Convincing

- **Château d'Ouchy's upper architecture (`p108-avenue-d-ouchy-chase.png`, `p111-vieux-port-right.png`, `p113-quai-de-belgique-chase.png`):** The Neo-Gothic stone masonry, keep tower, beaver-tail red tile roofs, turrets, and dormers read immediately as authentic Lausanne from across Place de la Navigation.
- **Lake Geneva, Savoyard Alps horizon, and atmospheric sky (`p112-quai-de-belgique-chase.png`, `p153-jetee-d-osches-right.png`, `c10-p159-warped-wall-closeup.png`):** The lake water ripples, sunlit specular shimmer, distant snow-dusted French Alps, wispy cirrus clouds, and crisp midday light establish a strong Swiss lakefront atmosphere.
- **CGN Belle Époque paddle steamer silhouette (`p150-unnamed-chase.png`, `c12-cgn-steamer-pier.png`):** From mid-distance, the white hull, golden sunburst paddle box, yellow-and-black funnel, Swiss flag, and Vaud green-white bow pennant look genuinely charming and unmistakable.
- **Dappled tree shadows & Swiss street details (`p108-avenue-d-ouchy-right.png`, `p116-quai-de-belgique-chase.png`, `c09-tour-haldimand-closeup.png`):** Dappled foliage shadows across asphalt and facades, granite sett gutters along curbs, yellow dashed Swiss bike lanes (`c09`), blue street plaques (`QUAI DE BELGIQUE`, `CHEMIN DE MONTOLIVET`), and real local shop names (`La Nautica`, `Ouchy Time`, `White Horse`, `PubliBike`) give the district real Lausanne character once the geometry and shader bugs are fixed.
