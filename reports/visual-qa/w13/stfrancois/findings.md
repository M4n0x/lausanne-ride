# Visual QA Report — `stfrancois` (Wave 13 / Round 5)

- **District:** Place Saint-François, Rue de Bourg, Georgette, Pépinet, Rue Centrale, Mon-Repos (`x ∈ [-160, 700]`, `z ∈ [-820, -550]`).
- **Coverage:** 158 new road and footway stops across 45 streets (264 baseline shots, including 47 footways and 41 pedestrian streets) + 68 round-4 verification shots + 10 targeted close-ups (**342 images captured and inspected**).
- **Round-4 verification (28 findings):** **4 fixed**, **8 improved**, **16 not fixed**, **0 cannot tell**.
- **Round-5 findings total:** **27** (**17 high**, **8 medium**, **2 low**).

---

## Round-4 Verification Summary

- **Fixed (4):**
  - `stfrancois-w12-18`: **Saturated primary fascia stripes on Rue Centrale** — bright red/green stripes and reddish sidewalk bleed are completely gone (`verify/v-stfrancois-w12-18.png`), replaced by muted stone trim and glazed arched bays.
  - `stfrancois-w12-23`: **Broken distant trolleybus catenary wires** — wires along Avenue Benjamin-Constant now run continuously all the way to the distant poles and lake (`verify/v-stfrancois-w12-23.png`, `p145-avenue-benjamin-constant-chase.png`).
  - `stfrancois-w12-24`: **Ankle-height wall lantern on Hôtel des Postes west terrace** — removed (`verify/v-stfrancois-w12-24.png`).
  - `stfrancois-w12-25`: **Floating leaf tufts & exposed hedge core** — detached Mon-Repos sky tuft is gone (`verify/v-stfrancois-w12-25.png`) and the Rue Mathurin-Cordier hedge is lush and solid (`verify/ex-w12-25-hedge.png`).
- **Improved (8):**
  - `stfrancois-w12-01` (**All 7 giant Avenue Mon-Repos facade pyramids are gone** in `verify/v-stfrancois-w12-01.png` & `verify/ex-w12-01-cu01.png`, though giant green sawtooth pyramids remain on the east Mon-Repos retaining wall and stone cones on Rue Centrale).
  - `stfrancois-w12-03` & `stfrancois-w12-08` (**Rue Centrale curved canopies gained white support posts** in `verify/v-stfrancois-w12-03.png` & `verify/v-stfrancois-w12-08.png`, though the open courtyard ceiling slab and Rue Mercerie sky beam remain unsupported).
  - `stfrancois-w12-11` (**Place de la Louve buried `CINÉMA` sign & red fascia stripe removed**, though blank dark blocking wall, cobble mound, and floating cream bar remain).
  - `stfrancois-w12-12` (**Avenue de Béthusy sports pitch gained grass texture and slope-faded lines**, though the dark lower-right gap under the turf skin and grass-buried footway 330271569 remain).
  - `stfrancois-w12-16` (**2D wireframe blind arches behind `TECHNIC-HOBBY LAUSANNE` and `Holy Cow` are completely removed** and shop windows look much better, though `TECHNIC-HOBBY` still shears along the slope and boutiques keep 2D racks/mannequins).
  - `stfrancois-w12-19` (**Zombie empty raised arms and detached backpacks are gone**, though close-up pedestrians still show a clipping bag strap, stark shaved-haircap band, and collar texture bleed in `p110` and `p052`).
  - `stfrancois-w12-28` (**First-person rider hands, thumbs, and brake-lever fingers are markedly reworked** in `verify/ex-w12-28-fp.png`, though sunlit concrete terraces still blow out near-white).
- **Not fixed (16):** Pont Charles-Bessières cliffs/abutment wave (`w12-02`), Mon-Repos blocking shaft (`w12-04`), unrailed dropoffs/sunken trench/parapet clip (`w12-05`), Rue Saint-Martin white corner fan wedge (`w12-06`), Rue Caroline double facades & blank boxes (`w12-07`), Rue Charles-Augustin-Sainte-Beuve peeling metallic ribbon (`w12-09`), Rue Sophie-Mercier slab/z-fighting (`w12-10`), road-marking collisions (`w12-13`), Rue Mathurin-Cordier grass in asphalt (`w12-14`), opaque Galerie Saint-François / Benjamin-Constant tunnels (`w12-15`), Rue Mercerie railing-through-roof & Mon-Repos wall doors (`w12-17`), boxy station-wagon rear (`w12-20`), broken Grand-Pont placeholder sign (`w12-21`), Rue Marterey pale concrete strips & sharp asphalt ends (`w12-22`), Église Saint-François stepping side-chapel roof eave (`w12-26`), and clipped shopfront signs (`w12-27`).

---

## Top 10 Issues Now (Most Visible First)

1. **Sunken road-junction step burying live cars roof/window-deep on Rue Caroline × Pont Charles-Bessières (`stfrancois-w13-01`, High, NEW)**  
   A ~1.5 m elevation mismatch at the east abutment of Pont Charles-Bessières buries two traffic cars halfway underneath a raised asphalt lip in front of `Forever boutique` (`p035-rue-caroline-chase.png`, `closeup/cu10-caroline-trench-cars.png`) and pitches an SUV ~40° nose-down into the ramp (`p034-rue-caroline-chase.png`).  
   - Crop: `crops/stfrancois-w13-01-caroline-sunk-cars.png`

2. **Detached free-standing 2-story glass shopfront box & sky-floating `ALEXANDER SACHS` sign on Rue du Lion-d'Or (`stfrancois-w13-02`, High, NEW)**  
   A massive 2-story dark-framed glass boutique box stands completely detached in open pavement ~5 m proud of the `GALBE` corner building with blue sky directly overhead, accompanied by a sky-floating `ALEXANDER SACHS` sign and phantom window strip (`p112-rue-du-lion-d-or-chase.png`, `closeup/cu09-liondor-detached-shop-wide.png`).  
   - Crop: `crops/stfrancois-w13-02-liondor-detached-shop.png`

3. **Four floating stone discs hovering in the sky above UBS Place Saint-François 16 + terrace bike clip (`stfrancois-w13-03`, High, NEW)**  
   Four detached grey oval stone discs float unsupported in a diagonal line high above a narrow stone fin on the UBS hero building (`closeup/cu03-ubs-floating-discs.png`, `p135-unnamed-left.png`), while the adjacent terrace footway spawns the bike hovering off the raised stone ledge (`p135-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w13-03-ubs-floating-discs.png`

4. **Pont Charles-Bessières footway cliffs, abutment cobble wave & floating Escaliers des Grandes-Roches stair flight (`stfrancois-w13-04`, High, prior `stfrancois-w12-02`, systemic ×6)**  
   The footpath still slams into stair-stepped stone cliffs under a floating glass shelter and floating `Pont-Bessières` totem (`verify/v-stfrancois-w12-02.png`, `p032-unnamed-chase.png`), the left abutment still has a warped cobble wave with a floating concrete coping beam (`p024-pont-charles-bessieres-chase.png`), and the upper stair flight of Escaliers des Grandes-Roches floats ~50 cm detached above its landing beside a mid-air-ending grey bridge pier (`closeup/cu07-grandes-roches-stairs.png`).  
   - Crop: `crops/stfrancois-w13-04-bessieres-cliff.png`

5. **Giant green sawtooth terrain pyramids bursting through east Mon-Repos concrete retaining walls & Rue Centrale cones (`stfrancois-w13-05`, High, prior `stfrancois-w12-01`, systemic ×4)**  
   Although the Avenue Mon-Repos peach-facade pyramids are fixed, huge green triangular terrain pyramids still erupt straight through the east Mon-Repos concrete retaining walls (`p157-unnamed-chase.png`, `p156-unnamed-right.png`, `verify/ex-w12-01-p132-right.png`) and stone cones jut out below `Restaurant Le Citadin` on Rue Centrale (`p004-rue-centrale-chase.png`).  
   - Crop: `crops/stfrancois-w13-05-monrepos-east-pyramids.png`

6. **Zigzagging brown retaining ridges & broken/buried footpaths across the Mon-Repos / Tribunal-Fédéral roof park (`stfrancois-w13-06`, High, NEW, systemic ×3)**  
   Stepped brown retaining strips and undulating sawtooth grass waves slash across the elevated roof-park lawns (`closeup/cu06-monrepos-roof-park-waves.png`), splitting paved footpaths into jagged fragments (`p085-unnamed-chase.png`) and piling green humps against office ground-floor windows (`p084-unnamed-chase.png`).  
   - Crop: `crops/stfrancois-w13-06-monrepos-roof-waves.png`

7. **Blank cream rectangular shaft blocking Mon-Repos footway 164687249 (`stfrancois-w13-07`, High, prior `stfrancois-w12-04`)**  
   Unchanged: the 8 m² lift/stair head of footprint 1012 still blocks the middle of paved footway 164687249 (`verify/v-stfrancois-w12-04.png`, `verify/ex-w12-04-p067.png`).  
   - Crop: `crops/stfrancois-w13-07-monrepos-blocking-box.png`

8. **Footways perched on sheer 6–10 m unrailed dropoffs & sunken Hôtel des Postes trench (`stfrancois-w13-08`, High, prior `stfrancois-w12-05`, systemic ×5)**  
   Riders still sit half-on-grass at the edge of a sheer 10 m unrailed dropoff overlooking 3-story apartment windows (`p077-unnamed-chase.png`, `p073-unnamed-chase.png`), inside the grassy trench behind Hôtel des Postes (`verify/v-stfrancois-w12-05.png`), and behind the Pont Charles-Bessières parapet (`verify/ex-w12-05-p025.png`).  
   - Crop: `crops/stfrancois-w13-08-unrailed-dropoff.png`

9. **Giant white diagonal corrupted facade fan still slicing across Rue Saint-Martin shopfronts (`stfrancois-w13-09`, High, prior `stfrancois-w12-06`)**  
   Despite being marked fixed in fixer notes, the large bright-white diagonal triangle on footprint 896 still slices straight across the corner building's ground- and first-floor storefronts (`p027-rue-saint-martin-chase.png`, `verify/v-stfrancois-w12-06.png`).  
   - Crop: `crops/stfrancois-w13-09-stmartin-white-wedge.png`

10. **Coplanar double facades, sidewalk-blocking boxes & Rue Sophie-Mercier concrete slab slicing across asphalt (`stfrancois-w13-10` & `stfrancois-w13-11`, High, systemic)**  
    Rue Caroline still shows chaotic overlapping double facades with a mound burying a door (`p039-rue-caroline-right.png`, `verify/v-stfrancois-w12-07.png`), a dark-grey passage box slices straight through two arched windows on Rue Centrale (`p009-rue-centrale-right.png`), and a raised grey concrete stair/paving slab cuts straight across the black asphalt of Rue Sophie-Mercier (`p020-rue-sophie-mercier-chase.png`) and cobbles of Rue du Rôtillon (`p113-rue-du-rotillon-chase.png`).  
    - Crops: `crops/stfrancois-w13-10-caroline-double-facade.png`, `crops/stfrancois-w13-11-sophie-mercier-slab.png`

---

## What Now Looks Convincing

- **Avenue Mon-Repos peach facade & clean street front:** Removing all seven giant 8 m pyramids (`verify/v-stfrancois-w12-01.png`, `p089-avenue-mon-repos-chase.png`, `p151-avenue-mon-repos-chase.png`) transformed Avenue Mon-Repos from an obvious geometry failure into a believable residential boulevard.
- **Recessed glazed shopfronts & muted Rue Centrale / Rue Marterey / Rue de Bourg bays:** Stripping the primary red/green fascia stripes and 2D wireframe blind arches (`verify/v-stfrancois-w12-18.png`, `p007-rue-centrale-chase.png`, `p096-rue-philippe-francois-de-lan-right.png`, `p098-rue-philippe-francois-de-lan-chase.png`, `p104-rue-saint-pierre-chase.png`, `p147-rue-etraz-left.png`) gave central Lausanne genuinely convincing ground-floor commercial architecture with warm recessed interiors, crisp signboards (`Vintage Wine Bar`, `BLEU LEZARD`, `LABRIQ ON THE WALL`, `KING JOUET LAUSANNE`, `PETIT BATEAU`), and grounded awnings.
- **Continuous trolleybus overhead catenary wires & Lake/Alps panoramas:** Overhead wires along Avenue Benjamin-Constant now stretch cleanly to the horizon (`verify/v-stfrancois-w12-23.png`, `p145-avenue-benjamin-constant-chase.png`), framing believable views of Lake Geneva, the Alps, and passing vehicles with proper grilles, mirrors, and interiors.
- **Place Saint-François atmosphere & Parc de Mon-Repos trees/hedges:** Place Saint-François (`p121`, `p123`, `p129`, `p133`, `p139`) reads vividly with lively pedestrians, cobblestones, Hôtel des Postes (now free of the ankle-height wall lantern), and dense foliage/hedges in Mon-Repos and Rue Mathurin-Cordier without floating tufts (`verify/v-stfrancois-w12-25.png`, `verify/ex-w12-25-hedge.png`, `p154-unnamed-chase.png`).
- **First-person rider hands & chase riding:** Reworked first-person thumbs, fingers, and handlebar grips (`verify/ex-w12-28-fp.png`) and smooth chase pedalling (`verify/ex-ride-stfrancois-moving.png`) look natural and responsive.
