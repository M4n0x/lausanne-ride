# Visual QA Report — Old Town (`oldtown`, Wave 12 / Round 4)

- **Stops ridden:** 128 road & footway stops (214 views across 49 streets, footpaths included) + 74 round-3 verification & landmark views (`w11-*`, `w12-x*`) + 4 targeted follow-up close-ups (`f01`–`f04`) = **292 shots total**.
- **Round-3 verification (30 findings):** **3 fixed**, **8 improved**, **19 not fixed**, **0 cannot tell** (full breakdown in `verify.json`).
- **Round-4 findings:** **30 total** — **13 high**, **13 medium**, **4 low** (structured data in `findings.json`, all 13 high-severity crops in `crops/`).

---

## Round-3 Verification Summary

- **Fixed (3):**
  - `oldtown-w11-03`: Rider at `(-335.4, -826.9)` now lands solidly on the reddish-tiled Terrasse Jean-Monnet deck inside the metal railing (`w11-03-terrasse-jm-chase.png`, `w11-03b-terrasse-jm-drop.png`).
  - `oldtown-w11-07`: The hovering horizontal beige slab over west Place de la Riponne (underground car-park lid 2763) is completely gone (`w11-07-riponne-slab.png`, `w11-07b-riponne-ramp-cam.png`).
  - `oldtown-w11-10`: `BANG & OLUFSEN` on Rue William-Haldimand now sits flush on the wall strictly below the first-floor red shutters (`w11-10b-haldimand-chase.png`), and overlapping `MAISON TRICOT` signs on Rue Madeleine are gone (`w11-10c-madeleine.png`).
- **Improved (8):**
  - `oldtown-w11-01`: Tunnel de la Barre west portal mouth at Place du Tunnel now opens cleanly onto its lit bore (`w11-01-barre-portal.png`), though giant shark-fin spikes remain on both flanks and the east portal at Placette du Tunnel is still sealed.
  - `oldtown-w11-02`: Retaining-wall cones on Rue Dr-César-Roux shrank (`w11-02-cesar-roux.png`) and Place de la Riponne is cleaner (`w11-02c-riponne-spikes.png`), though terrain pyramids persist on Curtat, Vinet, Pré-du-Marché, and hillside footway `p036`.
  - `oldtown-w11-04`: West Terrasse Jean-Monnet ceiling slab is gone (`w11-04-terrasse-jm-west.png`), though giant tan/white slabs remain over Rue de la Tour, Palud, Auberjonois, and Arlaud.
  - `oldtown-w11-06`: The `TOUR DU BE...` shop signs and storefront on Cathédrale de Lausanne are completely gone (`w11-06-cathedrale-left.png`, `p111-place-de-la-cathedrale-left.png`), though the cathedral roofs stay bright flat orange (`w11-06c-cathedrale-west.png`).
  - `oldtown-w11-12`: Palais de Rumine's front perron staircase is completely free of dark z-fighting stripes (`w11-12-rumine-perron.png`), though the Vaud shields still read `LIBERTE ET ATRIE` and the left dome remains flat orange.
  - `oldtown-w11-16`: Tilted parked cars on Avenue Montagibert (`w11-16-montagibert-car.png`) and top of Escaliers du Marché (`w11-28e-escaliers-push.png`) are removed, though boxy vans/cars keep opaque black glass.
  - `oldtown-w11-17`: Steep Rue Caroline's ground floor now starts cleanly at the uphill street level (`w11-17-caroline.png`), though some Chemin de Couvaloup windows still sink halfway (`w11-17b-couvaloup.png`).
  - `oldtown-w11-26`: Pedestrian shoulders are smoothly blended without ball-joint notches (`w11-06-cathedrale-left-chase.png`), though walkers still collide with the rider inside narrow covered passages (`p107-unnamed-chase.png`).
- **Not fixed (19):** Blocked footpaths/canyons (`w11-05`), Esplanade parapet clip (`w11-08`), Ancien Évêché & Riponne west concrete monoliths (`w11-09`), Palais de Rumine indoor footway spawns/NPCs (`w11-11`), Pont Bessières north hump & obelisk pyramid (`w11-13`), Cité-Devant diagonal facade z-fighting (`w11-14`), Riponne crosswalk & Arlaud stair polygon overlap (`w11-15`), shop lettering colliding with arch hoops & blocky florist cubes (`w11-18`), blown-out sunlit white facades (`w11-19`), floating/tilted benches (`w11-20`), barren sand Bugnon slopes (`w11-21`), Passage de l'Hôtel de Ville & St-Laurent cobble wedge (`w11-22`), Cathédrale terrace stair-gap green bulge (`w11-23`), blurry stippled windows (`w11-24`), angular tree limbs (`w11-25`), blocky Fontaine de la Justice statue/wedge (`w11-27`), rider pelvis offset on saddle (`w11-28`), Place du Tunnel crosswalk over kerb (`w11-29`), and Curtat rusticated facade seam (`w11-30`).

---

## Top 10 Issues Now (Most Visible First)

1. **Tunnel de la Barre east portal sealed by near-vertical ramp with cars climbing vertically up the wall (`oldtown-w12-01`, High, New / `oldtown-w11-01`)**
   - At Placette du Tunnel (`x=199, z=-1259.9`), a vertical grey terrain ramp and suspended trapezoidal stone slab seal the east portal so cars literally drive vertically straight up the wall (`f02-placette-tunnel-east-portal.png`, `p020-placette-du-tunnel-chase.png`; crop `crops/oldtown-w12-01-barre-tunnel-east-car.png`), while giant dark-grey shark-fin spikes still flank the west portal (`w11-01-barre-portal.png`).
2. **Curved windowless beige concrete shell rising 3–4 m through the Terrasse Jean-Monnet deck (`oldtown-w12-02`, High, New)**
   - At `x=-339.1, z=-859.8`, the curved concrete ramp shell / LOD2 block 800 sticks straight up out of the tiled terrace floor blocking the walkway beside a deep dark pit next to Tour Bel-Air (`p125-terrasse-jean-monnet-chase.png`, `f01-terrasse-jm-curved-wall.png`; crop `crops/oldtown-w12-02-terrasse-jm-curved-wall.png`).
3. **Sharp grassy & asphalt terrain pyramids piercing retaining walls, stairs, and sidewalks (`oldtown-w12-03`, High, Systemic)**
   - Skewed stone retaining walls pierced by huge grassy wedges on footway `241870269` (`p036-unnamed-chase.png`; crop `crops/oldtown-w12-03-terrain-pyramids-wall.png`), dark asphalt pyramid under a cantilevered beam on Rue Pré-du-Marché (`p057-rue-pre-du-marche-right.png`), twin green cones on Avenue Alexandre-Vinet (`p002-avenue-alexandre-vinet-chase.png`), and wedges on Curtat (`w11-02b-curtat-wall.png`) and Rue Dr-César-Roux (`w11-02-cesar-roux.png`).
4. **Footpaths & footbridges trapped in concrete canyons, solid dead-end walls, and head-height slabs (`oldtown-w12-04`, High, Systemic)**
   - Way `347619285` runs through a windowless grey concrete corridor with a sloped ramp and colliding walker (`p107-unnamed-chase.png`; crop `crops/oldtown-w12-04-concrete-canyon-footway.png`), Esplanade du Château dead-ends into a V-shaped stone wall corner (`p042-esplanade-du-chateau-chase.png`), Rue des Deux-Marchés dead-ends in a grey wall box (`p048-rue-des-deux-marches-chase.png`), and footbridge `241870268` grazes the rider's helmet (`w11-05-footbridge.png`).
5. **Rider & bicycle clipping deeply into the Esplanade du Château stone parapet (`oldtown-w12-05`, High, Systemic)**
   - The rider and bike wedge right into the hero stone parapet along Esplanade du Château (`p044-esplanade-du-chateau-chase.png`, `w11-08-esplanade-parapet.png`; crop `crops/oldtown-w12-05-rider-parapet-clip.png`) and scrape walls on Place Marc-Louis-Arlaud (`w11-08b-arlaud-wall.png`).
6. **Palais de Rumine indoor OSM footways still spawning riders & walkers inside the palace (`oldtown-w12-06`, High)**
   - Way `744363601` still places both the rider (`p074-unnamed-chase.png`, `w11-11-rumine-footway.png`; crop `crops/oldtown-w12-06-rumine-indoor-footway.png`) and NPC pedestrians (`w11-11b-rumine-inside-cam.png`) inside the enclosed stone hall over lumpy mud/asphalt mounds.
7. **Asphalt z-fighting through Place Marc-Louis-Arlaud stairs & Riponne crosswalk polygon overlap (`oldtown-w12-07`, High, Systemic)**
   - Dark asphalt triangles slice through every stone stair tread on Place Marc-Louis-Arlaud while an overhanging slab forces the chase camera top-down (`p069-place-marc-louis-arlaud-chase.png`; crop `crops/oldtown-w12-07-arlaud-stairs-zfight.png`), and concrete/cobble strips still cut through Place de la Riponne crosswalks (`w11-15-riponne-overlap.png`).
8. **Massive featureless tan/white cantilevered ceiling slabs hovering over streets & plazas (`oldtown-w12-08`, High, Systemic)**
   - Giant overhangs span the sky over Rue de la Tour (`w11-04b-rue-de-la-tour.png`; crop `crops/oldtown-w12-08-floating-ceiling-slab.png`), Place de la Palud (`w11-28d-rider-pedal.png`), Place René Auberjonois (`w11-04c-auberjonois.png`), and Place Marc-Louis-Arlaud (`w11-08b-arlaud-wall.png`).
9. **Razor-thin triangular roof eaves jutting wildly into mid-air on Rue du Bugnon (`oldtown-w12-09`, High, New)**
   - A polygonal white building at `x=532.3, z=-851.6` sprouts paper-thin triangular roof wings with no soffit/fascia while a white rectangular slab pokes out of the mansard roof across the street (`p093-rue-du-bugnon-left.png`, `f03-bugnon-origami-roof.png`; crop `crops/oldtown-w12-09-bugnon-origami-roof.png`).
10. **Ancien Évêché, Riponne west block, & Place de la Louve as windowless concrete monoliths (`oldtown-w12-10`, High, Systemic)**
    - Massive blank windowless grey concrete volumes right beside the Cathedral (`w11-09-eveche.png`, `p108-rue-louis-auguste-curtat-right.png`; crop `crops/oldtown-w12-10-ancien-eveche-monolith.png`), across Place de la Riponne (`w11-07b-riponne-ramp-cam.png`), and along Place de la Louve (`p117-place-de-la-louve-right.png`).

*(Also High severity: Pont Charles-Bessières north approach DTM hump & obelisk pyramid [`oldtown-w12-11`], coplanar diagonal facade z-fighting on Rue Cité-Devant [`oldtown-w12-12`], and the smeared green terrain bulge spilling across the Cathédrale terrace stair gap & Rue de la Barre mound [`oldtown-w12-13`].)*

---

## What Now Looks Convincing

- **Clean Palais de Rumine perron & open Place de la Riponne (`w11-12-rumine-perron.png`, `w11-07-riponne-slab.png`, `p073-unnamed-chase.png`):** Removing the floating car-park slab and the road ribbon z-fighting through the perron transformed Place de la Riponne—the grand granite staircase and neoclassical palace facade look architectural and grounded.
- **Clean Cathédrale de Lausanne west stonework (`w11-06-cathedrale-left.png`, `w11-06b-cathedrale-buttress.png`, `p111-place-de-la-cathedrale-left.png`):** Removing the intrusive `TOUR DU BE...` shop signs and clothing storefront restored the Gothic stonework beside Portail Montfalcon.
- **Flush shopfronts & uphill-grounded street façades (`w11-10b-haldimand-chase.png`, `w11-17-caroline.png`, `p112-rue-mercerie-chase.png`):** `BANG & OLUFSEN` and `Swisscom` on Rue William-Haldimand sit cleanly under the first-floor sills, and Rue Caroline's steep-hill façade now starts cleanly at the uphill pavement with no buried windows.
- **Terrasse Jean-Monnet deck & Tour Bel-Air vista (`w11-03-terrasse-jm-chase.png`, `w11-03b-terrasse-jm-drop.png`, `w11-03c-terrasse-jm-east.png`):** Where unobstructed by the curved concrete shell, the reddish tiled deck with timber planters, parasols, railing, and Tour Bel-Air rising ahead looks genuinely like real Lausanne.
- **Smoother pedestrian shoulders & cleaner car parking (`w11-06-cathedrale-left-chase.png`, `w11-16-montagibert-car.png`, `p118-ruelle-grand-saint-jean-chase.png`):** Walkers no longer have jagged ball-joint shoulder notches, tilted hillside SUVs on Avenue Montagibert and Escaliers du Marché are gone, and pedestrian alleys like Ruelle Grand-Saint-Jean feel lively and believable.
- **Pont Charles-Bessières steel arch & historic landmarks (`p105-rue-saint-martin-chase.png`, `w12-x01-palud-hdv.png`, `w12-x04-chateau-st-maire.png`, `w11-28e-escaliers-push.png`):** The green-painted steel central arch of Pont Bessières seen from Rue Saint-Martin, Hôtel de Ville on Place de la Palud, Château Saint-Maire, and the timber-covered Escaliers du Marché all look unmistakably like Lausanne.
