# Visual QA Summary — Flon District (`w9/flon`)

- **Stops ridden:** 114 street stops (190 road-view screenshots across 31 streets) + 17 targeted close-up / motion / first-person shots (**207 images inspected**)
- **Findings:** **35 total** — **20 high**, **12 medium**, **3 low**

## Top 10 Visual Issues (Most Visible First)

1. **Massive sinkhole crater in Voie du Chariot (`flon-01`, high)** — A ~10 m wide, ~4 m deep grey concrete crater drops open in the middle of the Flon pedestrian promenade, burying pedestrians waist-deep in its walls.
   - Image: `reports/visual-qa/w9/flon/p034-voie-du-chariot-chase.png` · Crop: `reports/visual-qa/w9/flon/crops/flon-01-sinkhole.png`
2. **Chemin des Charmettes ski-jump road, buried pedestrian & floating roofs (`flon-02`, high)** — The road spikes into a steep ridge burying half the left building's door, drops off into a stepped cliff swallowing a pedestrian on the right, and leaves flat beige roof slabs hovering detached in mid-air ahead.
   - Image: `reports/visual-qa/w9/flon/p106-chemin-des-charmettes-chase.png` · Crop: `reports/visual-qa/w9/flon/crops/flon-02-charmettes-ridge.png`
3. **Terrasse Jean-Monnet / Bel-Air deck collapse (`flon-03` & `flon-04`, high)** — Standing on Terrasse Jean-Monnet clips the rider into a giant flat blurry satellite-orthophoto roof slab (`p039`, `x05`), traps the lower street under a floating beige ceiling (`p036`), and swallows bike and rider inside a diagonal asphalt ramp slicing across arched storefronts (`p043`).
   - Images: `reports/visual-qa/w9/flon/p039-terrasse-jean-monnet-chase.png`, `reports/visual-qa/w9/flon/p043-terrasse-jean-monnet-chase.png` · Crops: `crops/flon-03-terrasse-slab.png`, `crops/flon-04-terrasse-ramp-rider.png`
4. **Systemic terrain mounds burying building ground floors (`flon-05`, high, 11 spots)** — Unclipped hillslope terrain spills over curbs and buries ground-floor windows/doors along Rue des Côtes-de-Montbenon, Rue de Genève, Chemin de Villard, Rue du Petit-Chêne, and Avenue de Savoie.
   - Image: `reports/visual-qa/w9/flon/p025-rue-des-cotes-de-montbenon-chase.png` · Crop: `reports/visual-qa/w9/flon/crops/flon-05-terrain-mounds.png`
5. **Widespread road-vs-paving polygon z-fighting (`flon-06`, high, 16 spots)** — Coplanar asphalt and stone-tile meshes overlap in large jagged patches across Voie du Chariot, Esplanade du Flon, Place de l'Europe, and Montbenon.
   - Image: `reports/visual-qa/w9/flon/p020-voie-du-chariot-chase.png` · Crop: `reports/visual-qa/w9/flon/crops/flon-06-paving-zfighting.png`
6. **Broken open-top metro train on Place de l'Europe plaza & missing Lausanne-Flon M1/M2 station (`flon-08`, high)** — A broken hollow-top metro train with detached floating white roof panels sits right on the open Place de l'Europe plaza, while Bernard Tschumi's iconic glazed underground station pavilion is absent and replaced by a blurry-roofed box.
   - Image: `reports/visual-qa/w9/flon/x01-europe-overview.png` · Crop: `reports/visual-qa/w9/flon/crops/flon-08-europe-metro-train.png`
7. **Deformed low-poly vehicles & split articulated TL buses (`flon-11` & `flon-12`, high, 17 spots)** — White vans look like crumpled pillows with no taillights (`p098`), cars have pinched origami bumpers, triangular glowing lights, and identical truncated `"418"` plates (`p102`, `x14`), and articulated TL trolleybuses split cleanly apart with a missing bellows joint (`p037`) and drive straight through pedestrians on Pont Chauderon (`x16`).
   - Images: `reports/visual-qa/w9/flon/p098-avenue-louis-ruchonnet-chase.png`, `reports/visual-qa/w9/flon/p037-place-bel-air-chase.png` · Crops: `crops/flon-11-marshmallow-van.png`, `crops/flon-12-split-bus.png`
8. **Protruding horizontal deck beams at Grand-Pont south approach & crumpled tree-covered cliffs (`flon-07` & `flon-10`, high)** — Thin white horizontal beams slice straight across the "Candies" shopfront and priority sign (`p052`), while the embankments below Rue du Grand-Pont deform into crumpled tile-stretched cliffs with ~14 trees sprouting out of the vertical stone face (`p059`, `p054`).
   - Images: `reports/visual-qa/w9/flon/p052-rue-du-grand-pont-chase.png`, `reports/visual-qa/w9/flon/p059-place-de-l-europe-chase.png` · Crops: `crops/flon-07-grand-pont-beams.png`, `crops/flon-10-grand-pont-cliff-trees.png`
9. **Dead matte-charcoal retail storefronts & horizontal dotted façade seams (`flon-17` & `flon-19`, high, 26 spots)** — Retail ground floors across Voie du Chariot, Les Mercier, La Miroiterie, and Rue du Grand-Chêne (including Lausanne Palace) render as dead flat dark-grey panels, while thin horizontal white/black dotted UV seams slice across procedural façades everywhere.
   - Images: `reports/visual-qa/w9/flon/p020-voie-du-chariot-chase.png`, `reports/visual-qa/w9/flon/p017-voie-du-chariot-chase.png` · Crops: `crops/flon-17-dead-storefronts.png`, `crops/flon-19-facade-seams.png`
10. **Landmark architecture gaps, floating canopies & floating pedestrians (`flon-18`, `flon-09`, `flon-15`, high)** — Tour Bel-Air renders as a flat dotted beige box (`x06`), Pont Chauderon's Art Nouveau pylons are bare shafts (`x16`), canopies float detached in mid-air (`p102`, `p113`, `x02`), and a pedestrian hovers ~8 m off the ground against a Passerelle du Flon pillar (`x15`).
    - Images: `reports/visual-qa/w9/flon/x06-tour-bel-air.png`, `reports/visual-qa/w9/flon/p102-chemin-de-mornex-chase.png`, `reports/visual-qa/w9/flon/x15-europe-metro-train.png` · Crops: `crops/flon-18-tour-bel-air.png`, `crops/flon-09-floating-canopy.png`, `crops/flon-15-floating-pedestrian.png`

Also notable high-severity spot bugs:
- `flon-13`: `Allée Ernest-Ansermet` terminates inside a blank dead-end box wall (`p085-allee-ernest-ansermet-chase.png`).
- `flon-14`: Chase camera clips inside rider's thighs & foliage under low branches (`p072-allee-ernest-ansermet-chase.png`).
- `flon-16`: Shredded road markings & asphalt z-fighting through yellow crosswalks (`p091-avenue-andre-schnetzler-chase.png`, `x14-traffic-motion.png`).
- `flon-20`: Steep cobbled lanes undercut buildings, exposing hollow triangular voids under awnings (`p051-ruelle-grand-saint-jean-chase.png`).

## What Already Looks Convincing

- **Flon contemporary architectural silhouettes:** The upper façades of *La Miroiterie* (black X-braced white pillow grid), the white Voronoi-cladding Flon warehouse block, the seafoam-green *Les Mercier* volume, and the *MAD / Entrepôt* mural immediately make the Flon valley recognizable (`x10-flon-miroiterie-mercier.png`, `p027-esplanade-du-flon-chase.png`).
- **Grand-Pont and Passerelle du Flon spatial composition:** Looking across Place de l'Europe toward the row of arched stone spans of Grand-Pont, with the Passerelle du Flon footbridge cutting diagonally across and Église Saint-François / Lausanne skyline rising behind, nails Lausanne's multi-level topography (`p056-place-de-l-europe-chase.png`, `x01-europe-overview.png`).
- **Sky, sunlight, dappled tree shadows, and distant Alpine vistas:** Crisp blue sky with wispy cirrus clouds, warm directional sunlight, realistic dappled leaf shadows on cobblestones and asphalt, and the glimpse of Lake Geneva and the Alps from Montbenon / Avenue de Savoie / Rue du Petit-Chêne look genuinely atmospheric (`p087-avenue-de-savoie-chase.png`, `p108-rue-du-petit-chene-chase.png`).
- **Swiss street micro-details:** Blue-and-white Lausanne street-name plaques (`RUE DU GRAND-CHÊNE`, `PASSAGE DES JUMELLES`, `VOIE DU CHARIOT`), cobblestone gutter strips along asphalt avenues, PubliBike red-and-white docking stations, Swiss red fire hydrants, overhead trolleybus catenary networks, and the bicycle's chrome handlebars, bell, and brake cables in first-person view (`x13-first-person.png`) add strong local authenticity.
