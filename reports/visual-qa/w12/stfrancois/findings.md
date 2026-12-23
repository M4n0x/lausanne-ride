# Visual QA Report — `stfrancois` (Wave 12 / Round 4)

- **District:** Place Saint-François, Rue de Bourg, Rue Centrale, Rue Pépinet, Avenue Benjamin-Constant, Georgette, top of Rue du Petit-Chêne, east end of Grand-Pont, Mon-Repos (`x ∈ [-160, 700]`, `z ∈ [-820, -550]`).
- **Coverage:** 133 new road & footway stops across 42 streets (223 baseline shots, including 32 footways) + 62 round-3 verification shots + 13 targeted close-ups (**298 images captured and inspected**).
- **Round-3 verification (27 findings):** **1 fixed**, **7 improved**, **19 not fixed**, **0 cannot tell**.
- **Round-4 findings total:** **28** (**14 high**, **11 medium**, **3 low**).

---

## Round-3 Verification Summary

- **Fixed (1):**
  - `stfrancois-w11-16`: **Steep-street ground-floor windows sliced by asphalt** — raising steep-street ground floors to uphill level completely removed street-sliced windows on Rue Mathurin-Cordier (`verify/v-stfrancois-w11-16.png`) and Rue Cheneau-de-Bourg (`closeup/cu09-w11-16-cheneau-left.png`), replacing them with clean banded stone plinths and flush doors.
- **Improved (7):**
  - `stfrancois-w11-01` (**Mon-Repos floating ceilings fixed**, blue sky restored at `verify/v-stfrancois-w11-01.png` & `verify/ex-w11-01-monrepos-p146.png`, though Rue Centrale and courtyard floating ceilings remain).
  - `stfrancois-w11-02` (**Grand-Pont abutment pyramids gone** and east Mon-Repos wall left half cleaner, though right-half green waves, Rue Mathurin-Cordier floating coping rail, and 7 giant new Avenue Mon-Repos pyramids remain).
  - `stfrancois-w11-03` (**Place Saint-François green oval turf strip completely fixed** at `verify/v-stfrancois-w11-03.png` & `p104-place-saint-francois-chase.png`, though grass still bleeds on Rue Mathurin-Cordier asphalt and sidewalks).
  - `stfrancois-w11-07` (**Place de la Louve floating white slab & stone wedge removed** and right-hand glazed arches restored, though blank dark wall, cobble mound, buried `CINÉMA` sign, and upper floating cream bar remain).
  - `stfrancois-w11-09` (**Hôtel des Postes west terrace is now walkable**—rider and all pedestrians stand flush on top at `verify/v-stfrancois-w11-09.png` & `p115-unnamed-chase.png`—only the ankle-height wall lantern remains at `verify/ex-w11-09-poste-corner.png`).
  - `stfrancois-w11-23` (**Mon-Repos trees no longer poke through retaining walls** at `verify/v-stfrancois-w11-23.png`, though the Rue Mathurin-Cordier hedge core and a couple of floating leaf tufts remain).
  - `stfrancois-w11-25` (**`LA DURÉE`, `BG café`, and Avenue du Tribunal-Fédéral parked bikes fixed** at `verify/v-stfrancois-w11-25.png`, `closeup/cu10-w11-25-bg-cafe.png`, `closeup/cu11-w11-25-bikes-tribunal.png`, though `Allegoria Ins...` is clipped on Rue Étraz).
- **Not fixed (19):** Rue Saint-Martin white corner wedge (`w11-04`), Rue Caroline overlapping facades & blank boxes (`w11-05`), Rue Centrale floating ribbon & Rue Mercerie sky beam (`w11-06`), Rue Sophie-Mercier sawtooth z-fighting & Langallerie bleed (`w11-08`), Pont Charles-Bessières footway cliffs & trapped pedestrian (`w11-10`), Rue Charles-Augustin-Sainte-Beuve peeling facade ribbon (`w11-11`), Place Saint-François `BUS`/zig-zag overlaps (`w11-12`), opaque Galerie Saint-François / Galeries Benjamin-Constant tunnels (`w11-13`), Rue Mercerie railing-through-roof & detached awnings (`w11-14`), 2D wireframe blind arches & flat mannequins (`w11-15`), saturated primary fascia stripes (`w11-17`), close-up pedestrian empty raised-arm pose/detached backpack/haircap (`w11-18`), boxy estate/minivan rear (`w11-19`), broken Grand-Pont placeholder sign (`w11-20`), Rue Marterey concrete side strips & sharp asphalt ends (`w11-21`), broken distant catenary wires (`w11-22`), Église Saint-François roof lip & Poste NW dark blotch (`w11-24`), stop-bar/lane-marking collisions (`w11-26`), and over-bright pale concrete sidewalks / smooth rider forearms (`w11-27`).

---

## Top 10 Issues Now (Most Visible First)

1. **Seven giant 8 m stone-brick-and-grass pyramids erupting from Avenue Mon-Repos + Mon-Repos roof-park & wall pyramids (`stfrancois-w12-01`, High, prior `stfrancois-w11-02`, systemic ×7)**  
   Seven huge triangular stone-brick pyramids with green grass stripes jut straight out of the peach apartment facade along Avenue Mon-Repos up to the second-floor windows (`p129-avenue-mon-repos-right.png`, `closeup/cu01-monrepos-pyramids-angle.png`, `p128-avenue-mon-repos-chase.png`), alongside 11 grey/green sawtooth pyramid wedges burying doors at the back of the Mon-Repos roof park (`p069-unnamed-left.png`) and green grass waves bulging through the east Mon-Repos retaining wall (`p132-unnamed-right.png`).  
   - Crop: `crops/stfrancois-w12-01-monrepos-pyramids.png`

2. **Pont Charles-Bessières footway stone cliffs, trapped pedestrian, warped abutment wave & unrailed rooftop ledge (`stfrancois-w12-02`, High, prior `stfrancois-w11-10`, systemic ×4)**  
   A paved footpath still slams into stair-stepped stone cliffs trapping a pedestrian waist-deep beneath a floating glass shelter and floating `Pont-Bessières` totem (`p027-unnamed-chase.png`), a warped cobblestone-and-grass wave surges over the bridge's left abutment beside a stone pyramid (`p021-pont-charles-bessieres-chase.png`), and an unrailed ledge drops straight onto lower roofs (`p019-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w12-02-bessieres-cliff.png`

3. **Giant unsupported beige ceiling slabs still hovering over Rue Centrale retaining wall & courtyard (`stfrancois-w12-03`, High, prior `stfrancois-w11-01`, systemic ×2)**  
   While Mon-Repos's floating ceilings are gone, enormous flat cream/beige horizontal slabs still hang ~6 m unsupported over the Rue Centrale retaining wall (`verify/ex-w11-01-centrale-p000-left.png`) and span an open courtyard (`verify/ex-w11-01-courtyard-p099-left.png`).  
   - Crop: `crops/stfrancois-w12-03-floating-ceiling-centrale.png`

4. **Blank cream pillar/shaft blocking Mon-Repos roof-park footway + exposed buried car-park walls (`stfrancois-w12-04`, High, NEW, systemic ×2)**  
   A tall blank cream rectangular shaft stands dead center on paved footway 164687249 (`closeup/cu03-p067-blocking-box.png`, completely blocking the chase view in `p067-unnamed-chase.png`), flanked by exposed yellow/cream buried car-park wall edges poking through the lawn (`p069-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w12-04-monrepos-blocking-box.png`

5. **Footways trapping riders in sunken retaining-wall trenches & on sheer 6 m unrailed dropoffs (`stfrancois-w12-05`, High, NEW, systemic ×4)**  
   Pedestrian way 340615588 behind Hôtel des Postes traps the rider in a 1.5 m grassy trench beside a crooked floating stone wall and tall green pyramid spike (`p116-unnamed-chase.png`), footway 330269699 balances the rider on the razor edge of a sheer 6 m unrailed retaining-wall dropoff (`p062-unnamed-chase.png`, `closeup/cu04-p062-p065-dropoff.png`, `p065-unnamed-chase.png`), and Rue Saint-Martin beneath Pont Charles-Bessières clips the rider/camera behind the bridge parapet (`p025-rue-saint-martin-chase.png`).  
   - Crop: `crops/stfrancois-w12-05-sunken-trench-wall.png`

6. **Giant white triangular corrupted facade fan slicing across Rue Saint-Martin shopfronts (`stfrancois-w12-06`, High, prior `stfrancois-w11-04`)**  
   Unchanged: a large white diagonal polygon from footprint 896 slices straight across ground- and first-floor shopfronts beneath Pont Charles-Bessières (`p023-rue-saint-martin-chase.png`, `verify/v-stfrancois-w11-04.png`).  
   - Crop: `crops/stfrancois-w12-06-stmartin-white-wedge.png`

7. **Coplanar double facades & sidewalk-blocking blank boxes on Rue Caroline, Rue Saint-Pierre & Rue du Rôtillon (`stfrancois-w12-07`, High, prior `stfrancois-w11-05`, systemic ×6)**  
   Unchanged: chaotic double facades on Rue Caroline (`verify/v-stfrancois-w11-05.png`) and giant unwindowed dark-grey/olive/beige boxes protruding across sidewalks (`p032-rue-caroline-chase.png`, `p088-rue-saint-pierre-chase.png`, `p100-rue-du-rotillon-chase.png`).  
   - Crop: `crops/stfrancois-w12-07-caroline-overlap.png`

8. **Floating curved beige slab on Rue Centrale & sky beam on Rue Mercerie (`stfrancois-w12-08`, High, prior `stfrancois-w11-06`, systemic ×2)**  
   Both the curved horizontal white-beige slab floating ~7 m across the pink corner building on Rue Centrale (`verify/v-stfrancois-w11-06.png`, `p000-place-des-pionnieres-chase.png`) and the rectangular beige sky beam across the Rue Mercerie alley (`verify/ex-w11-06-mercerie-right.png`) remain.  
   - Crop: `crops/stfrancois-w12-08-centrale-floating-ribbon.png`

9. **Floating smooth green sports-pitch skin opening a dark gap on Avenue de Béthusy (`stfrancois-w12-12`, High, NEW, systemic ×2)**  
   A smooth untextured green turf polygon with white perimeter lines separates from the hillside along Avenue de Béthusy, opening a wide dark triangular slit underneath (`closeup/cu07-p051-lawn-gap.png`, `p051-avenue-de-bethusy-right.png`), while nearby footway 330271569 is completely buried under grass (`p061-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w12-12-bethusy-lawn-gap.png`

10. **Severe road-marking collisions & Rue Sophie-Mercier sawtooth paving z-fighting (`stfrancois-w12-13` & `stfrancois-w12-10`, High, systemic)**  
    On Avenue Benjamin-Constant a white left-turn arrow sits straight inside a yellow zebra crosswalk while a yellow bus-bay zig-zag cuts across the same stripes (`p123-avenue-benjamin-constant-chase.png`), `BUS` stencils overlap bus bays on Place Saint-François (`verify/v-stfrancois-w11-12.png`), and jagged sawtooth z-fighting still cuts across Rue Sophie-Mercier (`verify/v-stfrancois-w11-08.png`) alongside a new diagonal dark-grey triangle across the Rue Marterey sidewalk (`verify/v-stfrancois-w11-27.png`).  
    - Crops: `crops/stfrancois-w12-13-arrow-crosswalk-overlap.png`, `crops/stfrancois-w12-10-sophie-mercier-zfight.png`

---

## What Now Looks Convincing

- **Place Saint-François cobblestones, Hôtel des Postes terrace & UBS colonnade:** Removing the green oval turf strip (`verify/v-stfrancois-w11-03.png`, `p104-place-saint-francois-chase.png`) and making the Hôtel des Postes west terrace walkable (`verify/v-stfrancois-w11-09.png`, `p115-unnamed-chase.png`) makes the central square—framed by Église Saint-François, UBS's recessed loggia, and articulated tl trolleybuses on overhead wires (`p105-place-saint-francois-chase.png`, `p106-place-saint-francois-chase.png`, `p113-rue-du-grand-pont-chase.png`, `p117-place-saint-francois-chase.png`)—genuinely photographic.
- **Grand-Pont stone arches & abutment:** With the two grey abutment pyramids removed (`verify/ex-w11-02-grandpont-abutment.png`, `p001-rue-centrale-chase.png`), the tall stone arches above Rue Centrale and Place des Pionnières read cleanly and convincingly.
- **Steep-street building plinths & shop sign alignment:** Ground floors on steep streets like Rue Mathurin-Cordier (`verify/v-stfrancois-w11-16.png`) and Rue Cheneau-de-Bourg (`closeup/cu09-w11-16-cheneau-left.png`) no longer have asphalt slicing across windows, and Rue de Bourg shopfronts (`LA DURÉE` in `verify/v-stfrancois-w11-25.png`, `Chocolatier Blondel` in `p101-rue-de-bourg-chase.png`, `Bucherer` in `closeup/cu10-w11-25-bg-cafe.png`) look crisp and well-aligned.
- **Parc de Mon-Repos open sky, trees & Alps views:** Lifting the Mon-Repos roof-park ceiling opened the sky over the lawns (`verify/v-stfrancois-w11-01.png`), Mon-Repos trees stand naturally in grass without grates or wall-clipping (`p130-unnamed-chase.png`, `p131-unnamed-chase.png`, `verify/v-stfrancois-w11-23.png`), and the lake/Alps panoramas from Avenue Benjamin-Constant (`p120-avenue-benjamin-constant-right.png`) and Passage Vincent-Perdonnet (`p042-passage-vincent-perdonnet-chase.png`) look genuinely Swiss.
- **Rider & bicycle:** Both chase-view pedalling (`verify/ex-ride-stfrancois-moving.png`) and first-person hands/wrists gripping the handlebars (`verify/ex-w11-27-first-person.png`) read cleanly with zero vehicle-clipping across all 133 stops.
