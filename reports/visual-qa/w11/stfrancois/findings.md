# Visual QA Report — `stfrancois` (Wave 11 / Round 3)

- **District:** Place Saint-François, Rue de Bourg, Rue Centrale, Rue Pépinet, Avenue Benjamin-Constant, Georgette, top of Rue du Petit-Chêne, east end of Grand-Pont, Mon-Repos (`x ∈ [-160, 700]`, `z ∈ [-820, -550]`).
- **Coverage:** 151 road & footway stops across 43 streets (253 baseline shots, including 41 newly added footways) + 51 round-2 verification views + 10 targeted close-ups (**314 images inspected**).
- **Round-2 verification (26 findings):** **3 fixed**, **8 improved**, **15 not fixed**, **0 cannot tell**.
- **Round-3 findings total:** **27** (**11 high**, **12 medium**, **4 low**).

---

## Round-2 Verification Summary

- **Fixed (3):**
  - `stfrancois-w10-01`: **Hôtel des Postes NW corner & UBS loggia** — the 4-story open triangular corner gap is completely closed with clean stone masonry quoins, and the adjacent UBS colonnade now features deep recessed dark-glazed loggia bays with full-height columns and the red `UBS` emblem (`verify/v-stfrancois-w10-01-u04-poste-corner-bcv-colonnade.png`, `closeup/cu01-ubs-loggia-close.png`, `closeup/cu02-poste-corner-close.png`).
  - `stfrancois-w10-02`: **Traffic clipping through rider/camera** — zero cars clipped through the rider or chase camera across all 151 round-3 stops and round-2 repro spots (`verify/v-stfrancois-w10-02-p043-avenue-de-bethusy-chase.png`, `verify/x-mon-repos-p051.png`).
  - `stfrancois-w10-11`: **Trolleybus collector poles** — every articulated tl trolleybus captured on Place Saint-François now touches its twin black collector poles cleanly onto the overhead catenary wires (`closeup/cu01-ubs-loggia-close.png`, `verify/v-stfrancois-w10-01-u04-poste-corner-bcv-colonnade.png`).
- **Improved (8):** Retaining-wall prism/spikes on Rue Mathurin-Cordier & Av. de Béthusy (`w10-03`, though a floating coping rail and massive new footway wall spikes remain), junction concrete slabs on Av. Benjamin-Constant & Place Saint-François (`w10-05`), `ZONE 30` marking order (`w10-09`), new framed street doors (`w10-15`), mid-distance pedestrian faces & wall/rider clearance (`w10-17`), parked cars kept off kerbs & lawns (`w10-18`), floating sky foliage tufts removed (`w10-21`), and reworked first-person rider hands/wrists (`w10-26`).
- **Not fixed (15):** Rue Saint-Martin white corner wedge (`w10-04`), Rue Caroline building overlap & blank boxes (`w10-06`), Rue Centrale floating beige ribbon (`w10-07`), Place de la Louve dead-end wall/mound/slab (`w10-08`), **Place Saint-François green oval turf strip on paving** (`w10-10`), Galerie Saint-François flat-grey tunnel (`w10-12`), Rue Mercerie railing-through-roof (`w10-13`), 2D wireframe blind arches & mannequins (`w10-14`), saturated primary red/blue/green fascia stripes (`w10-16`), broken Grand-Pont roadside signs (`w10-19`), Rue Marterey concrete side strips & Escaliers des Grandes-Roches asphalt patch (`w10-20`), distant broken catenary wires (`w10-22`), Église Saint-François roof/apse micro-seams (`w10-23`), overlapping shop signs & parked bikes (`w10-24`), and stop-bar/bus-bay/curb nitpicks (`w10-25`).

---

## Top 10 Issues Now (Most Visible First)

1. **Giant flat untextured cream/beige ceiling slabs hovering over park lawns, footpaths & courtyards (`stfrancois-w11-01`, High, NEW, systemic ×4)**  
   Enormous solid beige horizontal underside planes float unsupported ~2.5–6 m above outdoor terrain—blocking the entire upper half of the sky over the Mon-Repos lawn (`p080-unnamed-chase.png`), overhanging an adjacent Mon-Repos footway (`p146-unnamed-chase.png`), floating above Rue Centrale's retaining wall (`p000-rue-centrale-left.png`), and spanning a courtyard (`p099-unnamed-left.png`).  
   - Crop: `crops/stfrancois-w11-01-floating-beige-ceiling.png`

2. **Seven giant green grass pyramids sawtoothing through a retaining wall + stone wall spikes (`stfrancois-w11-02`, High, prior `stfrancois-w10-03`, systemic ×6)**  
   While the Rue Mathurin-Cordier prism and Avenue de Béthusy wall spikes were fixed, seven huge triangular green terrain pyramids punch straight through a vertical concrete retaining wall behind a bench on the east Mon-Repos footway (`p150-unnamed-left.png`, `p150-unnamed-chase.png`), pointed stone-brick cones jut from the Rue Centrale wall (`p000-rue-centrale-left.png`), two grey pyramid spikes protrude beside the Grand-Pont abutment (`verify/v-stfrancois-w10-21-u06-p001-floating-ribbon-closeup.png`), and the Rue Mathurin-Cordier coping rail still floats (`verify/v-stfrancois-w10-03-p042-rue-mathurin-cordier-left.png`).  
   - Crop: `crops/stfrancois-w11-02-retaining-wall-pyramids.png`

3. **Catastrophic Pont Charles-Bessières footway cliff spikes, trapped pedestrian & unrailed rooftop ledge (`stfrancois-w11-10`, High, NEW, systemic ×3)**  
   On the newly added footways around Pont Charles-Bessières, a paved ramp slams into jagged stair-stepped stone cliffs trapping a pedestrian waist-deep beneath a floating glass shelter and floating `Pont-Bessières` totem (`p029-unnamed-chase.png`), another footway rides an unrailed ledge dropping onto building roofs (`p020-unnamed-chase.png`), and a bare rock mound buries a Rue Saint-Martin shopfront beside the stark white bridge underside (`p027-rue-saint-martin-left.png`).  
   - Crop: `crops/stfrancois-w11-10-bessieres-cliff-trapped-ped.png`

4. **Bright-green oval turf strip STILL across Place Saint-François cobblestones & grass bleeding onto footways (`stfrancois-w11-03`, High, prior `stfrancois-w10-10`, systemic ×5)**  
   The unintended bright-green oval turf strip north of Église Saint-François at `(-25.7, -645.6)` is still right beneath the paving (`verify/v-stfrancois-w10-10-p081-place-saint-francois-chase.png`, `verify/x-plaza-paving-p081-right.png`), and sharp green grass triangles still bleed onto sidewalks and Mon-Repos park footpaths (`p054-avenue-de-bethusy-right.png`, `p062-unnamed-chase.png`, `p147-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w11-03-plaza-green-strip.png`

5. **Giant white triangular corrupted corner facade slicing across Rue Saint-Martin shopfronts (`stfrancois-w11-04`, High, prior `stfrancois-w10-04`)**  
   Unchanged from round 2: a large white diagonal polygon slices straight across the ground- and first-floor shopfronts beneath Pont Charles-Bessières (`p025-rue-saint-martin-chase.png`, `verify/v-stfrancois-w10-04-u05-p022-white-wedge-closeup.png`).  
   - Crop: `crops/stfrancois-w11-04-rue-saint-martin-wedge.png`

6. **Severe building-on-building overlap & sidewalk-blocking blank boxes on Rue Caroline & Rue Saint-Pierre (`stfrancois-w11-05`, High, prior `stfrancois-w10-06`, systemic ×6)**  
   Unchanged from round 2: overlapping double facades, giant unwindowed charcoal/olive boxes, and concrete walls protruding straight across sidewalks (`verify/v-stfrancois-w10-06-c08-rue-caroline-overlap.png`, `p036-rue-caroline-left.png`, `p096-rue-saint-pierre-right.png`, `p034-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w11-05-rue-caroline-overlap.png`

7. **Floating unsupported beige roadway slab ribbon on Rue Centrale & sky beam on Rue Mercerie (`stfrancois-w11-06`, High, prior `stfrancois-w10-07`, systemic ×2)**  
   The curved beige slab still floats ~7 m across the pink corner building on Rue Centrale (`verify/v-stfrancois-w10-07-p001-rue-centrale-chase.png`, `p007-rue-centrale-chase.png`, `p124-rue-pepinet-chase.png`), joined by a long floating beige concrete beam hovering in mid-air across the Rue Mercerie alley (`p015-rue-mercerie-right.png`).  
   - Crop: `crops/stfrancois-w11-06-floating-ribbon-sky-beam.png`

8. **Place de la Louve dead-end wall, surging cobble mound & floating white slab (`stfrancois-w11-07`, High, prior `stfrancois-w10-08`)**  
   Unchanged from round 2: blank dark-grey dead-end wall, surging cobblestone mound, floating white horizontal slab, floating upper cream bar, and stone retaining-wall wedge (`verify/v-stfrancois-w10-08-c02-place-louve-wall-p005.png`).  
   - Crop: `crops/stfrancois-w11-07-place-louve-wall.png`

9. **Pedestrians sinking knee-/waist-deep into Hôtel des Postes west terrace (`stfrancois-w11-09`, High, NEW, systemic ×3)**  
   Pedestrians walking on the raised paved west terrace of Hôtel des Postes sink knee- to waist-deep into the solid stone deck (`p128-unnamed-chase.png`, `closeup/cu10-trolleybus-stf-b.png`), and a wall lantern rests buried at ankle height on the same terrace (`closeup/cu02-poste-corner-close.png`).  
   - Crop: `crops/stfrancois-w11-09-poste-terrace-sunk-pedestrian.png`

10. **Remaining sawtooth paving z-fighting & concrete road-polygon bleeds (`stfrancois-w11-08`, High, prior `stfrancois-w10-05`, systemic ×4)**  
    While Avenue Benjamin-Constant and Place Saint-François junctions are now clean, jagged triangular z-fighting slices across Rue Sophie-Mercier beneath the bike alongside three detached floating blue awnings (`p019-rue-sophie-mercier-chase.png`), and a large light-grey concrete slab still pokes through asphalt on Rue Philippe-François-de-Langallerie (`p091-rue-philippe-francois-de-lan-chase.png`).  
    - Crop: `crops/stfrancois-w11-08-road-zfighting-sawtooth.png`

---

## What Now Looks Convincing

- **Place Saint-François landmarks (UBS loggia, Hôtel des Postes & Église Saint-François):** Closing the Hôtel des Postes NW corner (`closeup/cu02-poste-corner-close.png`, `verify/x-poste-nw-corner-close.png`) and opening up the monumental recessed UBS colonnade loggia with its stone columns, dark glazed entrances, and red `UBS` emblem (`p123-place-saint-francois-left.png`, `closeup/cu01-ubs-loggia-close.png`) makes Place Saint-François look genuinely photographic.
- **Trolleybuses & traffic discipline:** Articulated tl trolleybuses now touch their twin collector poles directly onto the overhead catenary wires (`closeup/cu01-ubs-loggia-close.png`, `verify/v-stfrancois-w10-01-u04-poste-corner-bcv-colonnade.png`), cars stay cleanly off kerbs and grass verges, and zero vehicles clip through the rider or chase camera across 151 stops.
- **Rider & bicycle polish:** The sprung brown leather saddle, reworked helmet trim/straps, hands/wrists gripping the handlebars in first-person (`verify/x-first-person-stfrancois.png`), and bike tires seated flush on cobblestones (`verify/x-rider-side-closeup.png`) look crisp and believable.
- **Clean major junctions, trees & street doors:** Avenue Benjamin-Constant (`p135`, `p139`, `verify/v-stfrancois-w10-05`) and Place Saint-François (`p117`, `p131`, `verify/x-plaza-road-p082`) asphalt is free of concrete polygon bleeds, `ZONE 30` reads cleanly in travel direction (`p134`, `verify/v-stfrancois-w10-09`), tree grates appear strictly on paving while Parc de Mon-Repos trees stand naturally in grass (`p055`, `p148`, `p149`), and the new framed street doors (`p033-left`, `p048-left`, `p075-right`) add real architectural depth.
