# Visual QA Report — `gare` District (Wave 9)

- **Coverage:** 101 road stops (`p000`–`p100`, 169 automated chase + left/right kerb views across 43 streets) plus 12 targeted close-ups (`cu01`–`cu12`) around Gare de Lausanne, Place de la Gare, Plateforme 10, Avenue William-Fraisse, Rue du Petit-Chêne, and the rider/bike.
- **Findings:** 23 total — **14 high**, **7 medium**, **2 low** (grouped by systemic pattern where repeated).
- **Structured data:** [`findings.json`](findings.json) | **High-severity crops:** [`crops/`](crops/)

---

## Top 10 Most Visible Issues

1. **[gare-01] Giant detached floating roof slab above Plateforme 10 / MCBA (HIGH)** — A massive paper-thin beige rectangular slab hovers ~15 m in mid-air above the entire 145 m museum building, visible from Place de la Gare, Avenue William-Fraisse, and the western approach.
   - Images: `closeups/cu04-plateforme10-slab.png`, `p005-avenue-william-fraisse-chase.png`, `p062-place-de-la-gare-chase.png` | Crop: `crops/gare-01-plateforme10-floating-slab.png`

2. **[gare-02] Avenue William-Fraisse railway underpass completely blocked by a solid brick cliff (HIGH)** — Instead of passing under the SBB tracks, the street dead-ends into a vertical brick-textured terrain wall; cars, pedestrians, and overhead catenary wires go straight into it.
   - Images: `closeups/cu05-fraisse-underpass.png`, `p077-avenue-william-fraisse-chase.png` | Crop: `crops/gare-02-fraisse-blocked-underpass.png`

3. **[gare-03] Sky holes above Gare de Lausanne's entrance arches & pole piercing canopy (HIGH)** — Bright blue sky shines through missing backing walls/ceilings at the top of all three central arches of the hero station building, and a streetlamp pole intersects straight through the front green steel canopy beam.
   - Images: `closeups/cu12-gare-central-pediment.png`, `closeups/cu08-rider-front-3q.png`, `closeups/cu10-riding-motion-gare.png` | Crop: `crops/gare-03-gare-arch-sky-holes-pole.png`

4. **[gare-05] Coarse terrain embankments and brick pyramids cutting through buildings and roads (HIGH, systemic ×12)** — Steep heightfield slopes and sharp brick-textured triangular spikes slice through building walls/windows (e.g., engulfing the middle story on Avenue William-Fraisse, rows of brick fins on Chemin de Préville, warped road humps on Avenue de la Gare service road, and sawtooth railway walls on Passage des Saugettes / Avenue d'Ouchy).
   - Images: `p066-avenue-william-fraisse-left.png`, `p008-chemin-de-preville-chase.png`, `p039-rue-orient-ville-chase.png`, `p054-avenue-de-la-gare-chase.png` | Crop: `crops/gare-05-terrain-engulfs-building.png`

5. **[gare-06] Misplaced shopfronts and ankle-high awnings on sloped streets (HIGH, systemic ×18)** — Storefronts jut diagonally into Rue du Petit-Chêne with awnings lying on the cobblestones, entire rows of awnings on Avenue de la Gare and Avenue Louis-Ruchonnet sit at knee height (with pedestrians walking through them and z-fighting text like `M3 KEBAB & PIZZA`), and flat shop boxes (`DUBOUX`, `L'Or et la Pierre`) are pasted straight over arched ground-floor facades.
   - Images: `p012-rue-du-petit-chene-chase.png`, `p060-avenue-de-la-gare-right.png`, `p009-avenue-louis-ruchonnet-left.png`, `p015-rue-du-petit-chene-right.png` | Crop: `crops/gare-06-petit-chene-shopfront-awnings.png`

6. **[gare-07] Low-poly origami cars, marshmallow vans, and garbled identical license plates (HIGH, systemic ×40)** — Every street features creased low-poly cars with jagged glowing pink/red triangular taillights, opaque black glass, featureless white box vans, and identical clipped/overlapping Swiss license plates (`D 418 2` / `+ 418`).
   - Images: `p022-avenue-du-theatre-chase.png`, `p051-avenue-de-la-gare-chase.png`, `p061-place-de-la-gare-chase.png`, `p097-avenue-gabriel-de-rumine-chase.png` | Crop: `crops/gare-07-car-origami-taillights-plate.png`

7. **[gare-08] Vehicles colliding inside tl trolleybuses and each other on Place de la Gare (HIGH, systemic ×8)** — A grey SUV drives straight through the side of an articulated trolleybus in front of the main station entrance, and multiple cars intersect at the east Place de la Gare junction and Avenue Gabriel-de-Rumine.
   - Images: `closeups/cu01-gare-facade-center.png`, `closeups/cu11-gare-east-overview.png`, `p099-avenue-gabriel-de-rumine-chase.png` | Crop: `crops/gare-08-suv-inside-trolleybus.png`

8. **[gare-09] tl articulated trolleybuses missing accordion bellows, branding, and wire contact (HIGH, systemic ×4)** — Articulated buses have an open vertical slot between front and rear sections, trolley poles floating disconnected from overhead wires, flat 2D oval passenger silhouettes inside the windows, and no `tl` branding or route displays.
   - Images: `p076-avenue-william-fraisse-chase.png`, `closeups/cu01-gare-facade-center.png`, `p022-avenue-du-theatre-chase.png` | Crop: `crops/gare-09-trolleybus-gap-passengers.png`

9. **[gare-10] Barren Place de la Gare plaza & unfinished M2 Lausanne-Gare entrance (HIGH)** — The north side of Place de la Gare is a stark empty concrete expanse with a lone single-pillar beige umbrella canopy, a sharp 90° asphalt rectangle jutting into the plaza, zero tl bus shelters/stops, and no visible stairwell/escalator access for the M2 metro.
   - Images: `p061-place-de-la-gare-chase.png`, `p062-place-de-la-gare-chase.png`, `closeups/cu02-gare-m2-plaza.png` | Crop: `crops/gare-10-place-gare-barren-plaza-m2.png`

10. **[gare-11] Sunk bicycle tires, floating saddle springs, and toy-like rider mesh (HIGH, systemic ×101)** — Both player bike wheels sink ~10–15 cm into the road surface, two metallic saddle springs float below the seat, and close-ups reveal boxy detached t-shirt sleeves, a plastic egg backpack with a floating rear disk, and a featureless face with a clipping helmet strap.
    - Images: `closeups/cu08-rider-front-3q.png`, `p036-avenue-de-l-avant-poste-chase.png` | Crop: `crops/gare-11-bike-sunk-wheels-rider.png`

*(Also high severity in `findings.json`: **[gare-04]** flat grey slab covering the entire rail yard behind Gare de Lausanne in `closeups/cu03-gare-tracks-overview.png`; **[gare-12]** corrupted `OZ` + fragmented bike road marking on Avenue Eglantine in `p098-avenue-eglantine-chase.png` and z-fighting crosswalk on Place de la Gare; **[gare-13]** hedge blocking Avenue Eglantine in `p096-avenue-eglantine-chase.png`, trees growing in the road on `p029-rue-de-l-ecole-superieure-chase.png`, and a bicycle perched on the brick cliff in `p084-avenue-d-ouchy-chase.png`; **[gare-14]** diagonally clipping building and buried storefronts on `p081-rue-du-simplon-right.png` plus `p002-unnamed-chase.png` spawning inside a building.)*

---

## What Already Looks Convincing

- **Gare de Lausanne hero building silhouette and stonework** (`closeups/cu01-gare-facade-center.png`, `closeups/cu12-gare-central-pediment.png`, `p061-place-de-la-gare-chase.png`): The warm sandstone masonry, central station clock, carved `Lausanne Capitale Olympique` lettering, red-and-white `SBB CFF FFS` signage, green steel canopy with hanging lamps, and roof massing are immediately recognizable as Lausanne's station.
- **Sunlight, sky, and dappled tree shadows** (`p051-avenue-de-la-gare-chase.png`, `p057-avenue-de-la-gare-chase.png`, `p062-place-de-la-gare-chase.png`, `p094-chemin-francois-de-lucinge-chase.png`): Clear Alpine afternoon sky with subtle cirrus clouds, crisp sun direction, and realistic dappled foliage shadows on roads and facades establish a very strong base mood.
- **Authentic Swiss street furniture and Lausanne local touches** (`p051-avenue-de-la-gare-chase.png`, `closeups/cu11-gare-east-overview.png`, `p084-avenue-d-ouchy-chase.png`): Red PubliBike stations with docked bikes, yellow Swiss crosswalks and bike lanes, granite cobblestone gutters, overhead trolleybus catenary lines on Place de la Gare / Avenue de la Gare, and real Lausanne business signs (`L'Or et la Pierre`, `Duboux`, `Droguerie du Boulevard`, `Épicerie de Florimont`, `Sushiman`, `Ficoba Lausanne`, `Starbucks`).
- **Mid-distance residential Lausanne streetscapes** (`p072-avenue-du-mont-d-or-right.png`, `p092-avenue-de-florimont-chase.png`, `p094-chemin-francois-de-lucinge-chase.png`): Warm ochre/cream/terracotta plaster palettes, dark green shutters, wrought-iron balconies, and red tile roofs read naturally while riding along quiet residential streets.
