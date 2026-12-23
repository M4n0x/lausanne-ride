# Visual QA Report — Ouchy (`w10`, Round 2)

**Coverage:** 160 street stops (268 standard chase/kerb views across 35 streets) + 20 round-1 verification & hero views (`c01`–`c20`) + 6 targeted close-up views (`f01`–`f06`). Zero runtime/console errors during capture.

## Round-1 Verification Summary (`w9` -> `w10`, 29 findings)

- **Fixed:** 7 (`ouchy-01`, `ouchy-04`, `ouchy-05`, `ouchy-12`, `ouchy-16`, `ouchy-20`, `ouchy-28`)
- **Improved:** 16 (`ouchy-03`, `ouchy-06`, `ouchy-08`, `ouchy-10`, `ouchy-13`, `ouchy-14`, `ouchy-15`, `ouchy-17`, `ouchy-18`, `ouchy-19`, `ouchy-21`, `ouchy-22`, `ouchy-23`, `ouchy-24`, `ouchy-25`, `ouchy-29`)
- **Not fixed:** 6 (`ouchy-02`, `ouchy-07`, `ouchy-09`, `ouchy-11`, `ouchy-26`, `ouchy-27`)
- **Cannot tell:** 0

## Round-2 Findings Summary

**27 total findings** — **12 high**, **11 medium**, **4 low** (20 remaining/partially fixed from round 1 + 7 new defects/regressions).

---

## Top 10 Issues Now (Most Visible First)

1. **Coarse terrain pyramids bursting straight through new retaining walls (`ouchy-w10-01`, high, systemic, ~6 sightings, `round1_id: ouchy-11`)**
   - New vertical retaining walls along steep streets were placed without recessing the underlying embankment terrain mesh, leaving massive crinkled stone-and-grass triangular pyramids poking straight out through the concrete wall faces.
   - Images: `p027-avenue-de-l-elysee-right.png` (`crops/ouchy-w10-01.png`), `p038-chemin-du-pont-du-diable-chase.png`, `p040-chemin-du-pont-du-diable-chase.png`, `p043-chemin-du-pont-du-diable-chase.png`, `p070-place-du-general-henri-guisa-chase.png`, `p073-avenue-des-oscherins-chase.png`.

2. **AI cars, vans, and buses driving directly through the rider and into the chase camera (`ouchy-w10-03`, high, systemic, ~9 sightings, `round1_id: ouchy-09`)**
   - Vehicles no longer turn into single-sided ghost shells, but they still fail to stop for the player—swallowing the rider up to the helmet (`p043`, `p046`, `p101`) or blocking most of the screen (`p052`, `p017`, `p050`).
   - Images: `p046-chemin-du-pont-du-diable-chase.png` (`crops/ouchy-w10-03.png`), `p043-chemin-du-pont-du-diable-chase.png`, `p052-chemin-du-pont-du-diable-chase.png`, `p101-avenue-de-rhodanie-chase.png`, `p017-avenue-d-ouchy-chase.png`.

3. **Floating concrete retaining wall over white void with piercing & severed trees on Avenue des Oscherins (`ouchy-w10-02`, high, `round1_id: ouchy-02`)**
   - The round-1 floating tan slab is now a floating concrete wall beam hovering ~4 m above a hollow white void, with one tree trunk punching straight through it, another tree trunk floating cut off below its left end, and green terrain pyramids bursting out its front.
   - Images: `c14-oscherins-floating-slab.png` (`crops/ouchy-w10-02.png`), `p073-avenue-des-oscherins-chase.png`.

4. **Vuachère stream mouth terrain slicing across the Quai d'Ouchy cyclepath (`ouchy-w10-04`, high, NEW)**
   - Directly beneath the bike near Tour Haldimand, green grass terrain triangles slice diagonally through the asphalt path while the stair-stepped concrete stream channel collides with a green mound next to a stranded pedestrian.
   - Images: `p135-quai-d-ouchy-chase.png` (`crops/ouchy-w10-04.png`), `f04-vuachere-mouth-close.png`.

5. **Paper-thin zero-thickness floating tan kiosk and pavilion roofs (`ouchy-w10-05`, high, systemic, ~7 sightings, `round1_id: ouchy-07`)**
   - Lakeside kiosks and Débarcadère structures still use flat, zero-thickness untextured tan canopy/butterfly roof planes hovering over blank white walls with open dark gaps and no fascia or columns.
   - Images: `p099-quai-des-savoyards-left.png` (`crops/ouchy-w10-05.png`), `p147-unnamed-left.png`, `p102-unnamed-chase.png`, `p149-unnamed-chase.png`, `p158-cap-de-vaudaire-chase.png`.

6. **Circular cast-iron tree grates hovering on sloped green park lawns (`ouchy-w10-11`, high, systemic, ~16 sightings, NEW regression)**
   - Newly added circular iron tree grates are spawned on open grassy park slopes as well as paved sidewalks, causing rigid horizontal metal rings to stick out floating above green turf along Chemin de Beau-Rivage, Quai d'Ouchy, and Jetée d'Osches.
   - Images: `p066-chemin-de-beau-rivage-chase.png` (`crops/ouchy-w10-11.png`), `p069-chemin-de-beau-rivage-right.png`, `p135-quai-d-ouchy-chase.png`, `p154-jetee-d-osches-chase.png`, `p155-jetee-d-osches-chase.png`.

7. **Pedestrians with doll faces, detached ball-joint shoulders, bench merging, and zero avoidance (`ouchy-w10-07`, high, systemic, ~20 sightings, `round1_id: ouchy-15`)**
   - Screen-door dithering is gone, but close-up pedestrians still read as mannequins with bulbous detached shoulder caps (`p102`), merge into two-headed overlapping figures on park benches (`p143`), walk into tree trunks (`p120-left`) and lake water (`p150-right`), and ignore the cyclist.
   - Images: `p102-unnamed-chase.png` (`crops/ouchy-w10-07.png`), `p143-unnamed-chase.png`, `p098-quai-des-savoyards-chase.png`, `p120-quai-d-ouchy-left.png`, `p150-unnamed-right.png`.

8. **Parked cars still straddling sidewalks and sitting on green lawns (`ouchy-w10-06`, high, systemic, ~7 sightings, `round1_id: ouchy-03`)**
   - Although Quai d'Ouchy's pole impalements and bus-stop violations are fixed, rows of parked cars still straddle concrete sidewalks/driveway ramps (`p030-right`) or sit completely on green lawns (`p019`, `p025`, `p093-right`, `p122`).
   - Images: `p030-avenue-de-l-elysee-right.png` (`crops/ouchy-w10-06.png`), `p019-avenue-d-ouchy-chase.png`, `p122-quai-d-ouchy-chase.png`, `p093-chemin-des-mouettes-right.png`.

9. **Trees clipping through the rebuilt Musée Olympique marble colonnade & blurred Parc Olympique slope (`ouchy-w10-08`, high, `round1_id: ouchy-13`)**
   - The new Musée Olympique hero building looks great, but full-sized park trees punch straight into its left and right white marble columns (`c17`), and the slope below (`c08`) still shows a large blurred bare orthophoto patch.
   - Images: `c17-olympic-museum-facade.png` (`crops/ouchy-w10-08.png`), `c08-olympic-museum-hill.png`.

10. **Bicycle tires sunk ~6–8 cm into the pavement, upside-down `ZONE 30`, and errant junction traffic (`ouchy-w10-09`, `ouchy-w10-10`, `ouchy-w10-12`, high)**
    - Both bicycle tires still clip ~6–8 cm beneath the asphalt surface (`f02-rider-side-cam.png`, `crops/ouchy-w10-09.png`, `f03-rider-rear-wheels.png`).
    - `ZONE 30` and the yield triangle on Chemin de la Métairie remain upside-down and clipped over the gutter (`p041-chemin-de-la-metairie-chase.png`, `crops/ouchy-w10-10.png`).
    - AI vehicles cut sharply across curbs and hedges on Avenue du Général Guisan and drive across pedestrian esplanades (`p129-avenue-du-general-guisan-chase.png`, `crops/ouchy-w10-12.png`, `p062-espace-jacques-rogge-chase.png`).

---

## What Now Looks Convincing

- **Place du Port & Hôtel d'Angleterre (`f02-rider-side-cam.png`, `c13-place-navigation-hotel-roof.png`, `c18-hotel-angleterre-close.png`, `p113-quai-de-belgique-chase.png`):** The brand-new hand-built Hôtel d'Angleterre & Résidence, Hôtel du Port, Café du Vieil Ouchy, and red/blue/green-shuttered lakeside houses transform Place de la Navigation into an immediately recognizable Lausanne postcard.
- **Beau-Rivage Palace, Musée Olympique, and Tour Haldimand (`c15-beau-rivage-clear.png`, `p069-chemin-de-beau-rivage-left.png`, `c17-olympic-museum-facade.png`, `c09-tour-haldimand-closeup.png`):** Huge leap in landmark authenticity—Beau-Rivage's verdigris copper dome and golden blinds, the Musée Olympique's white marble colonnade and Olympic rings, and Tour Haldimand's romantic weathered masonry ruin tower all read convincingly once minor surrounding tree/terrain cleanups are done.
- **Quai de Belgique stone parapet, asphalt, and foliage cleanup (`c10-p159-warped-wall-closeup.png`, `p159-quai-de-belgique-chase.png`, `c03-first-person.png`, `c01-spawn-default.png`):** Zero floating leaf ribbons, zero asphalt contour-line loops, level continuous lakeside masonry against Lake Geneva and the Savoyard Alps, and sleek dark-metal PubliBike docks.
- **Articulated Lausanne TL buses, first-person rider hands, and CGN landing pontoon (`p131-avenue-general-guisan-chase.png`, `p017-avenue-d-ouchy-chase.png`, `c03-first-person.png`, `c20-first-person-pedaling.png`, `c12-cgn-steamer-pier.png`):** The blue-and-white articulated buses with dark pleated bellows and yellow interior grab poles, lifted tree crowns over bus lanes (`p094`), natural first-person hands/wrists and rider sunglasses (`c05`, `f02`), `LAUSANNE`/`OUCHY` banners (`p103`), and the new CGN wooden boarding stage with blue signage all noticeably elevate realism.
