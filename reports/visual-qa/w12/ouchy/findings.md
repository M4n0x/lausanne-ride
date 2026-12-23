# Visual QA Report — Ouchy (`w12`, Round 4)

**Coverage:** 145 new street & footpath stops (243 standard chase/kerb views across 33 streets and unnamed park/residential footpaths) + 69 round-3 verification & rider/bike inspection views (`v00`–`v30`) + 7 targeted close-ups (`f01`–`f06`). Zero runtime or console errors during capture.

## Round-3 Verification Summary (`w11` → `w12`, 30 findings)

- **Fixed:** 1 (`ouchy-w11-10` parked cars on green grass verge on Avenue d'Ouchy & crooked curb-straddling cars on Chemin de la Métairie)
- **Improved:** 8 (`ouchy-w11-01`, `ouchy-w11-04`, `ouchy-w11-05`, `ouchy-w11-06`, `ouchy-w11-07`, `ouchy-w11-09`, `ouchy-w11-12`, `ouchy-w11-20`)
- **Not fixed:** 21 (`ouchy-w11-02`, `ouchy-w11-03`, `ouchy-w11-08`, `ouchy-w11-11`, `ouchy-w11-13`, `ouchy-w11-14`, `ouchy-w11-15`, `ouchy-w11-16`, `ouchy-w11-17`, `ouchy-w11-18`, `ouchy-w11-19`, `ouchy-w11-21`, `ouchy-w11-22`, `ouchy-w11-23`, `ouchy-w11-24`, `ouchy-w11-25`, `ouchy-w11-26`, `ouchy-w11-27`, `ouchy-w11-28`, `ouchy-w11-29`, `ouchy-w11-30`)
- **Cannot tell:** 0

## Round-4 Findings Summary

**34 total findings** — **15 high**, **15 medium**, **4 low** (29 remaining/partially fixed from round 3 + 5 new high-severity defects, including a floating roof, a runaway floating roof wing, a wall-top coping regression, buried shopfront awnings, and windowless concrete bunker buildings).

---

## Top 10 Issues Now (Most Visible First)

1. **Entire hipped terracotta roof floating ~2 m in mid-air above a white apartment building (`ouchy-w12-01`, high, NEW)**
   - On Avenue de l'Élysée (`~124, 525`), an entire brown hipped roof shell hovers completely detached ~2 m above its building walls, exposing clear blue sky and treetops straight through the gap.
   - Images: `f01b-p027-floating-roof-high.png` (`crops/ouchy-w12-01.png`), `p027-unnamed-right.png`, `f01-p027-floating-roof.png`.

2. **Giant L-shaped terracotta roof wing cantilevering ~15 m unsupported through a window and tree (`ouchy-w12-02`, high, NEW)**
   - On Chemin Edouard-Sandoz (`~268, 749`), a huge L-shaped brown roof wing shoots ~15 m across mid-air over the driveway and hedge with no supporting walls, slices diagonally through the villa's upper shuttered window, and has a full-sized tree trunk growing straight through it.
   - Images: `f02-p102-floating-wing.png` (`crops/ouchy-w12-02.png`), `p102-chemin-edouard-sandoz-right.png`.

3. **Terrain pyramids and stretched masonry wedges still erupting from retaining walls and facades (`ouchy-w12-03`, high, systemic, `prior_id: ouchy-w11-01`)**
   - While Château de Denantou's yellow terrace wall lost its mistaken apartment windows and shrank its central pyramid row, massive stone-block terrain wedges still burst onto Avenue de l'Élysée (`p027-unnamed-right.png`, `f01`, `v01b-right`), three pyramids still poke out at Denantou (`v01`, `p099-right`), a stretched faux-masonry slope splits below Beau-Rivage (`p090-left`), and dark-green pyramids still erupt onto residential footpaths (`p018`, `v01c`).
   - Images: `p027-unnamed-right.png` (`crops/ouchy-w12-03.png`), `f01b-p027-floating-roof-high.png`, `p018-unnamed-chase.png`, `p090-place-du-general-henri-guisa-left.png`.

4. **Detached retaining-wall coping beams floating in mid-air with blue sky underneath (`ouchy-w12-04`, high, systemic, NEW REGRESSION)**
   - New round-4 wall-top caps hover detached above retaining wall crests with a continuous strip of sky shining underneath along Chemin du Pont-du-Diable (`p036-left`, `p042-left`) and Avenue de l'Élysée (`v01b-right`, `f01`).
   - Images: `p036-chemin-du-pont-du-diable-left.png` (`crops/ouchy-w12-04.png`), `p042-chemin-du-pont-du-diable-left.png`, `v01b-w11-01-elysee-right.png`.

5. **Jagged sunken terrain crater and collapsing concrete stairs at Bellerive (`ouchy-w12-05`, high, `prior_id: ouchy-w11-02`)**
   - Directly beside the Avenue de Rhodanie sidewalk at `(-805, 665)`, the unmodeled underpass stairwell remains a deep jagged sinkhole with stretched grey-green cliffs and broken floating concrete stairs collapsing into the pit.
   - Images: `v02-w11-02-bellerive-pit.png` (`crops/ouchy-w12-05.png`), `p075-unnamed-chase.png`, `p076-unnamed-chase.png`.

6. **Five full-sized tree trunks piercing straight through the hovering Parc Olympique canopy (`ouchy-w12-06`, high, `prior_id: ouchy-w11-05`)**
   - While the Quai des Savoyards kiosk butterfly roof now has proper ~20 cm thickness and white fascia (`v05-left`), the large tilted Parc Olympique canopy roof still hovers over slender columns with five full-sized tree trunks punching directly up through its ceiling slab.
   - Images: `p057-unnamed-left.png` (`crops/ouchy-w12-06.png`), `v05b-w11-05-f03-pergola.png`.

7. **Residential footpaths running into building walls, railings slicing across paths, and shopfronts buried in grass (`ouchy-w12-07`, `ouchy-w12-08`, high)**
   - Stone footpaths north of Beau-Rivage still terminate straight into solid beige walls (`v03`, `v03b`, `p019`), a retaining wall still covers ground-floor windows (`v03b`), and a black railing still slices across the footpath (`v03c`, `p021`).
   - In Parc Olympique (`f05`), three red "Veneta" shopfront awnings and glass storefronts on a yellow hillside building are buried half-height inside a tall grassy turf embankment with no street.
   - Images: `v03-w11-03-p020-footpath.png` (`crops/ouchy-w12-07.png`), `f05-p051-buried-shopfront.png` (`crops/ouchy-w12-08.png`).

8. **Massive windowless concrete bunker blocks on Chemin de la Métairie & AI cars crossing Espace Jacques-Rogge (`ouchy-w12-09`, `ouchy-w12-10`, high)**
   - Two colossal raw-concrete windowless block structures (the left topped with a shiny chamfered brown Mansard cap) loom directly over Chemin de la Métairie (`f03-p037-concrete-block.png`, `crops/ouchy-w12-09.png`).
   - AI cars still appear to drive straight across the pedestrian Espace Jacques-Rogge lakefront plaza beside the PubliBike station (`v08-w11-08-jacques-rogge.png`, `crops/ouchy-w12-10.png`) because pedestrian area 24734402 paints over Quai d'Ouchy way 37538271.

9. **Broken lakeside shoreline edges & intersecting moored marina boats (`ouchy-w12-11`, `ouchy-w12-12`, high)**
   - The Tour Haldimand promenade drops off via coarse sawtooth grass wedges onto a bare cream slab with no lakeside wall (`f06-p125-shore-cliff.png`, `crops/ouchy-w12-11.png`), Beau-Rivage quay-tip steps sawtooth into the coping (`v11`), Cap de Vaudaire ends at a sandbar mound (`v11b`), and Sentier des Rives du Lac has a jagged concrete dock cutout (`p144-left`).
   - Moored boats along Quai de la Nautique (`p136-quai-de-la-nautique-chase.png`, `crops/ouchy-w12-12.png`) and Jetée d'Osches (`v06`) still clip straight through neighboring hulls while the offshore breakwater remains a smooth sandbar blob (`v13`).

10. **Cast-iron tree grates on shaded park grass, tree trunks inside footpaths, and upside-down `30` clipping gutter (`ouchy-w12-13`, `ouchy-w12-14`, `ouchy-w12-15`, high)**
    - Circular cast-iron grates are gone from bright sunlit lawns like Jetée d'Osches (`v06`), but still spawn across shaded park lawns where dark shadows fool the green-terrain classifier (`p117-unnamed-chase.png`, `crops/ouchy-w12-13.png`).
    - Low conifer branches over footpaths are now cleared (`v04`), but tree trunks still stand inside narrow gravel footpaths (`p049-unnamed-chase.png`, `crops/ouchy-w12-14.png`), concrete sidewalks (`p035`, `p036`), and a shed roof (`v04d`).
    - On Chemin de la Métairie, the oversized white `30` still reads upside-down and clips over the cobbled gutter (`v09b-w11-09-metairie-zone30.png`, `crops/ouchy-w12-15.png`).

---

## What Now Looks Convincing

- **Roadside parked cars & blue-zone asphalt bays (`v10-w11-10-ouchy-parked.png`, `p092-quai-de-belgique-chase.png`, `p100-quai-d-ouchy-chase.png`, `p101-quai-d-ouchy-chase.png`):** Parked cars along Avenue d'Ouchy, Quai de Belgique, and Quai d'Ouchy now sit cleanly on drawn dark-asphalt bays with crisp blue `zone bleue` markings and Swiss `VD` front license plates instead of green grass.
- **Reworked pedestrian shoulders & sunlit lakeside lawns (`v07-w11-07-quai-belgique.png`, `p132-unnamed-right.png`, `v06-w11-06-13-jetee-osches.png`, `v28-w11-28-parking-meter.png`):** Close-up pedestrians now have natural trapezius slopes and smooth shoulder-to-arm joints with zero detached ball joints, and Jetée d'Osches and Quai d'Ouchy sunlit grass medians are completely free of misplaced iron tree grates.
- **Musée Olympique colonnade, kiosk roof fascia, and cleared footpath headroom (`v12-w11-12-olympic-facade.png`, `v05-w11-05-kiosk-left.png`, `v04-w11-04-vuachere.png`):** The Musée Olympique's white marble colonnade is now completely clear of intersecting trees, the Quai des Savoyards kiosk butterfly roof now has solid ~20 cm thickness and clean white fascia, and Chemin de la Vuachère has generous tree headroom over the paved footpath.
- **Player bicycle, first-person hands, and Château d'Ouchy / Place du Port (`v00-rider-side.png`, `v00-first-person-pedaling.png`, `p084-avenue-d-ouchy-left.png`, `p084-avenue-d-ouchy-right.png`):** Tires rest flush on the asphalt, first-person hands and brake-lever grip look natural while pedaling, and Château d'Ouchy, Hôtel du Port, Hôtel d'Angleterre, and Café Contemplation look genuinely postcard-like.
