# Visual QA Report — `stfrancois` (Wave 9)

- **District:** Place Saint-François, Rue de Bourg, Rue Centrale, Rue Pépinet, Avenue Benjamin-Constant, Georgette, top of Rue du Petit-Chêne, east end of Grand-Pont, Mon-Repos (`x ∈ [-160, 700]`, `z ∈ [-820, -550]`).
- **Coverage:** 92 road stops across 40 streets (154 baseline shots) + 16 custom close-up, hero-building, first-person, and live-riding views (170 images inspected).
- **Findings total:** **30** (**16 high**, **10 medium**, **4 low**).

---

## Top 10 Issues (Most Visible First)

1. **Floating detached roof truss & stone blocks above Église Saint-François (`stfrancois-01`, High)**  
   A toothed horizontal roof-ridge truss with dangling vertical lines and two detached stone blocks hover 10–15 m in mid-air above the church nave and choir, clearly visible even from street level while riding across Place Saint-François.  
   - Images: `custom/c05-hotel-des-postes-roof-hole.png`, `custom/c04-eglise-stfrancois-overview.png`, `custom/c11-rider-pedalling.png`  
   - Crop: `crops/stfrancois-01-church-floating-truss.png`

2. **Floating beige roof block atop Hôtel des Postes + sealed bank colonnade (`stfrancois-02`, High)**  
   A giant rectangular beige block hovers detached on two thin chimneys atop Hôtel des Postes with blue sky visible underneath; the west wing is washed-out cream and the adjacent colonnade doorways are filled in with solid grey stone slats.  
   - Images: `custom/c05-hotel-des-postes-roof-hole.png`, `p090-rue-du-grand-pont-chase.png`, `p087-place-saint-francois-right.png`  
   - Crop: `crops/stfrancois-02-poste-floating-roof-box.png`

3. **Knee/waist-high awnings & mid-window/sunk shop signs on Rue de Bourg & sloped streets (`stfrancois-03`, High, systemic ×18)**  
   Along Rue de Bourg, Rue Cheneau-de-Bourg, Rue du Rôtillon, Rue Saint-François, and Rue du Petit-Chêne, shopfront awnings drop to knee/waist height (or sink into the cobblestones), blocking the pedestrian street, while signs (`TISSOT`, `MAJE`, `AMERICAN VINTAGE`, `THE FISH CLUB`) float mid-window or sit half-buried at ankle height.  
   - Images: `p072-rue-de-bourg-chase.png`, `p075-rue-de-bourg-chase.png`, `p078-rue-de-bourg-chase.png`, `p066-rue-cheneau-de-bourg-chase.png`, `p019-rue-du-rotillon-chase.png`, `p091-rue-du-petit-chene-chase.png`, `custom/c07-rue-de-bourg-awnings.png`  
   - Crop: `crops/stfrancois-03-rue-de-bourg-low-awnings.png`

4. **Severe building-on-building clipping & sidewalk-blocking blank walls on Rue Caroline (`stfrancois-04`, High, systemic ×6)**  
   Two distinct buildings intersect through each other's lower stories creating overlapping window grids, flanked by blank charcoal/olive ground-floor boxes and a tall grey concrete wall protruding right across the sidewalk.  
   - Images: `p030-rue-caroline-right.png`, `p030-rue-caroline-chase.png`, `custom/c08-rue-caroline-overlap.png`, `p003-rue-de-la-louve-right.png`  
   - Crop: `crops/stfrancois-04-rue-caroline-building-clip.png`

5. **Tall 3D grass growing straight out of asphalt roads & yellow crosswalks (`stfrancois-05`, High, systemic ×5)**  
   Dense grass blades sprout across the entire yellow zebra crossing and asphalt intersection at the east end of Grand-Pont / Place Saint-François, with another triangular grass patch poking through the asphalt lane on Avenue du Tribunal-Fédéral.  
   - Images: `p090-rue-du-grand-pont-chase.png`, `custom/c06-grand-pont-grass.png`, `p058-avenue-du-tribunal-federal-chase.png`  
   - Crop: `crops/stfrancois-05-grand-pont-road-grass.png`

6. **Low-poly plastic cars, featureless box vans, identical `418` plates, and trolleybus defects (`stfrancois-11` & `stfrancois-16`, High, systemic)**  
   Cars look like faceted matte toys with opaque black windshields, jagged triangular lights, and identical `418` license plates; delivery vans are blank cubes with no rear doors or taillights; tl trolleybuses have roof poles pointing into empty sky disconnected from overhead wires and flat glowing pastel-pink brake light rectangles.  
   - Images: `p061-avenue-benjamin-constant-chase.png`, `p090-rue-du-grand-pont-chase.png`, `p049-avenue-du-tribunal-federal-chase.png`, `custom/c09-rue-caroline-sunk-car.png`  
   - Crops: `crops/stfrancois-11-lowpoly-cars.png`, `crops/stfrancois-16-trolleybus-poles-lights.png`

7. **Extreme lighting/exposure mismatch on Place Saint-François (`stfrancois-12`, High, systemic ×19)**  
   Shaded multi-lane asphalt across Place Saint-François crushes to near pitch-black while sun-facing commercial facades and concrete sidewalks clip to pure white, wiping out architectural detail.  
   - Images: `p082-place-saint-francois-chase.png`, `p080-place-saint-francois-chase.png`, `p029-rue-marterey-chase.png`, `p090-rue-du-grand-pont-left.png`  
   - Crop: `crops/stfrancois-12-stfrancois-lighting-contrast.png`

8. **Vehicles clipping into the rider, pedestrians, and road ramps (`stfrancois-07`, High, systemic ×5)**  
   On Rue Saint-Martin the rider is clipped straight inside a moving car; on Rue Caroline a white car is 75% submerged inside the underpass ramp with a pedestrian standing on its roof; at Grand-Pont a pedestrian's arm pokes out of a car roof.  
   - Images: `p022-rue-saint-martin-chase.png`, `p026-rue-caroline-chase.png`, `custom/c09-rue-caroline-sunk-car.png`, `custom/c13-grand-pont-west.png`  
   - Crop: `crops/stfrancois-07-rider-clipped-in-car.png`

9. **Systemic 1px horizontal white dotted seam lines across building facades (`stfrancois-09`, High, systemic ×22)**  
   Crisp horizontal white dotted lines slice across plaster/stone walls and straight through window glass on dozens of buildings throughout the district.  
   - Images: `p021-escaliers-des-grandes-roches-right.png`, `p030-rue-caroline-chase.png`, `p032-rue-de-l-ancienne-douane-chase.png`, `p058-avenue-du-tribunal-federal-chase.png`, `p086-passage-saint-francois-chase.png`  
   - Crop: `crops/stfrancois-09-facade-horizontal-seams.png`

10. **Floating road ribbon on Rue Centrale (`stfrancois-06`), dead-end wall/floating lantern at Place de la Louve (`stfrancois-08`), broken colonnade (`stfrancois-13`), crosswalks over curbs (`stfrancois-10`), and bridge shadow leaks (`stfrancois-15`) (High)**  
    - Floating curved beige slab ~7 m up across a Rue Centrale building (`p001-rue-centrale-chase.png`, crop `crops/stfrancois-06-rue-centrale-floating-ribbon.png`).
    - Blocked alley, cobble mound, floating white slab, and floating wall lantern at Place de la Louve (`custom/c02-place-louve-wall-p005.png`, crop `crops/stfrancois-08-place-louve-wall-mound.png`).
    - Yellow zebra crossings painted over curbs + mirrored `BUS`/`ZONE 30` stencils (`p047-avenue-du-tribunal-federal-chase.png`, `p058-avenue-du-tribunal-federal-chase.png`, crop `crops/stfrancois-10-crosswalk-over-curbs.png`).
    - Car shadows leaking straight through Pont Charles-Bessières onto the underside of the green steel arch (`p022-rue-saint-martin-chase.png`, crop `crops/stfrancois-15-bridge-shadow-leak.png`).

---

## What Already Looks Convincing

- **Topography, urban massing & long sightlines:** Lausanne's signature steep hills, winding medieval alleys (Rue du Rôtillon, Rue Mercerie, Rue de Bourg), distant views down to Lac Léman and the Savoy Alps (`p039`, `p061`, `p069-right`), and the silhouette of the Cathedral & Château above Pont Charles-Bessières (`p020`, `p023`) immediately read as Lausanne.
- **Hero landmark bases & stonework:** Aside from the floating rooftop artifacts, the masonry, Gothic spire, copper-green rooflets, and arched stonework of Église Saint-François and the Beaux-Arts stonework & mansard roof of Hôtel des Postes (`p076`, `p080`, `p084`) already provide a strong architectural anchor.
- **Cobblestone plazas & dappled tree shade:** The cobblestone pedestrian square north of Église Saint-François (`p081-place-saint-francois-chase.png`, `p084-place-saint-francois-chase.png`) with dappled tree-canopy shadows, outdoor café tables, benches, and warm stone facades looks genuinely inviting and close to photographic at mid-distance.
- **Local Lausanne props & street details:** Red-and-white PubliBike docking stations (`p039-passage-vincent-perdonnet-chase.png`, `custom/c11-rider-pedalling.png`), blue Swiss street-name plaques (`TUNNEL OUEST SAINT-FRANÇOIS` in `p091`), yellow Swiss Post letterboxes (`p049`), orange LED destination boards (`LAUSANNE FAVERGES` in `custom/c06`), and the red Swiss city bike model (`custom/c10`) add unmistakable local authenticity.
- **Sky dome & lighting mood:** The crisp blue Swiss summer sky with wispy cirrus clouds and sunlit/shadow interplay gives a very pleasant baseline atmosphere once the extreme exposure contrast is balanced.
