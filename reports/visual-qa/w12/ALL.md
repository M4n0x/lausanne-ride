# Visual QA findings (w12)

Zones: flon (30), gare (27), oldtown (30), ouchy (34), slopes (29), stfrancois (28)

| owner | high | medium | low |
|---|---|---|---|
| buildings | 31 | 18 | 6 |
| roads | 14 | 13 | 2 |
| terrain | 12 | 3 | 0 |
| walls | 12 | 3 | 0 |
| trees | 4 | 4 | 1 |
| hero-buildings | 3 | 4 | 2 |
| props | 2 | 7 | 0 |
| grass | 2 | 2 | 2 |
| traffic | 1 | 7 | 0 |
| signs | 1 | 4 | 2 |
| docks | 1 | 1 | 1 |
| boats | 1 | 1 | 0 |
| rail | 1 | 0 | 0 |
| people | 0 | 5 | 0 |
| rider-bike | 0 | 0 | 2 |
| sky-light | 0 | 1 | 1 |
| metro | 0 | 1 | 0 |

## buildings

- **high** [gare] Shopfront fascia lettering ('BARNES SUISSE', 'BARBIER COIFFEUR FIGARO CORRECTIF', 'Little Persia', 'Traiteur - S...', 'CADSCHOOL ATC', 'H Coiffure', 'Épicerie de Florimont') still overlaps arched windows or colored fascia bands while rectangular shopfront boxes collide straight across ground-floor arches. _(systemic, ×12)_ — Avenue du Théâtre (277.3, -424.2)
  image: reports/visual-qa/w12/gare/p060-avenue-du-theatre-right.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-11-barnes-arch-collision.png
  fix: Suppress procedural ground-floor arches wherever an explicit shopfront bay is generated, and align shopfront signage strictly onto solid fascia bands clear of window glass, mullions, and awnings.
- **high** [oldtown] Footpaths and footbridges still trap riders and pedestrians inside windowless grey concrete canyons with lumpy sloped ramps, solid grey dead-end walls, tight V-shaped castle wall corners, and head-height ceiling slabs grazing the rider's helmet. _(systemic, ×8)_ — Unnamed footway near Rue Louis-Auguste-Curtat (way 347619285) (186.2, -832.2)
  image: reports/visual-qa/w12/oldtown/p107-unnamed-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-04-concrete-canyon-footway.png
  fix: Exclude or re-route blocked/indoor OSM footways (ways 347619285, 126611373 V-corner, 61454011 dead-end, 241870268 low ceiling, Ruelle du Lapin-Vert) and carve >=3 m clean passages where public routes cross buildings.
- **high** [flon] Paper-thin flat roof slabs and huge detached building chunks float completely unsupported in mid-air along Chemin de Mornex (p140, p142), Rue du Petit-Chêne (p158), Place Grand-Saint-Jean (p063-right, p068, p165-left), and on the twin-turret château above Grand-Pont whose pitched roof still has a large rectangular hole between its spires (x28, p053). _(systemic, ×7)_ — Chemin de Mornex / Rue du Petit-Chêne / Grand-Pont (-681.7, -558.5)
  image: reports/visual-qa/w12/flon/p140-chemin-de-mornex-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-08-floating-canopy-spikes.png
  fix: Drop or add structural supports/walls beneath detached LOD2 roof-only canopies on Chemin de Mornex, Rue du Petit-Chêne, and Place Grand-Saint-Jean, and close the missing roof face on the twin-turret château overlooking Grand-Pont.
- **high** [gare] Unsupported beige upper-story LOD2 boxes (footprints 1503 and 1475), a massive windowless grey skybridge block on Avenue de la Gare (p072-left), and detached horizontal roof slabs still float in mid-air without supporting lower walls. _(systemic, ×7)_ — Boulevard de Grancy (-499.3, -196.3)
  image: reports/visual-qa/w12/gare/verify/w11_08-p114-boulevard-de-grancy-chase.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-09-grancy-floating-box.png
  fix: Extend supporting lower walls or piers down to ground under raised LOD2 building parts (including footprints 1503 and 1475 on Boulevard de Grancy) and remove orphan floating roof/overhang slabs and blank skybridge boxes.
- **high** [oldtown] Massive featureless tan and white cantilevered ceiling slabs still hover across the sky over Rue de la Tour, Place de la Palud, Place René Auberjonois, Place Marc-Louis-Arlaud, and Rue du Clos-de-Bulle. _(systemic, ×6)_ — Rue de la Tour (-334.1, -1037.8)
  image: reports/visual-qa/w12/oldtown/w11-04b-rue-de-la-tour.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-08-floating-ceiling-slab.png
  fix: Trim oversized raised-level or open roof polygons overhanging public streets and plazas across Old Town (Rue de la Tour, Place de la Palud, Place René Auberjonois, Place Marc-Louis-Arlaud, Rue du Clos-de-Bulle).
- **high** [oldtown] Major historic and civic blocks — Ancien Évêché (Musée Historique de Lausanne) directly beside the Cathedral, the Place de la Riponne west block, and the Place de la Louve ground floor — still render as massive blank windowless concrete monoliths. _(systemic, ×6)_ — Rue Mercerie / Place de la Cathédrale (125.7, -826.8)
  image: reports/visual-qa/w12/oldtown/w11-09-eveche.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-10-ancien-eveche-monolith.png
  fix: Generate historic fenestration (windows, stone trim, portals, pitched roofs) on civic/heritage OSM blocks like Ancien Évêché, the Place de la Riponne west block, and Place de la Louve instead of blank windowless concrete shells.
- **high** [stfrancois] Unresolved coplanar/overlapping LOD2 building blocks still create chaotic double facades on Rue Caroline alongside giant blank charcoal, olive, and beige unwindowed ground-floor boxes protruding straight across sidewalks on Rue Caroline, Rue Saint-Pierre, Rue Marterey, and Rue du Rôtillon. _(systemic, ×6)_ — Rue Caroline (360, -780)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-05.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-07-caroline-overlap.png
  fix: Resolve coplanar/intersecting LOD2 wall and near-vertical roof parts (e.g. footprints 1553, 1597, 845, 656, 643) before extrusion and suppress blank unwindowed plinth boxes encroaching onto sidewalks.
- **high** [flon] Although Flon warehouse ground floors are now glazed, Lausanne Palace on Rue du Grand-Chêne still renders completely empty black arch outlines on flat stucco (p166, p169, p181) beside dead solid brown storefront boxes, and a giant blank grey box wall still blocks five arched bays on Rue de Genève (p042, v-sec-p033). _(systemic, ×5)_ — Rue du Grand-Chêne / Rue de Genève (-224.5, -615.2)
  image: reports/visual-qa/w12/flon/p166-rue-du-grand-chene-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-12-lausanne-palace-arches.png
  fix: Fill the ground-floor arches of Lausanne Palace with recessed interior-mapped glazed vitrines and doorways, and remove the protruding blank grey occlusion box blocking the Rue de Genève arcade.
- **high** [slopes] Large street-facing structures still render as completely blank, featureless windowless concrete or white monoliths on Chemin de Montolivet (with a stray concrete block on the bank), Passage des Saugettes, Croix d'Ouchy, and the white Quonset pavilion in Parc de Milan. _(systemic, ×5)_ — Chemin de Montolivet (235.7, 423.5)
  image: reports/visual-qa/w12/slopes/p139-chemin-de-montolivet-chase.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-16-blank-monolith.png
  fix: Generate appropriate facade articulation/windows or realistic textured stone/institutional cladding on large street-facing blank volumes (Montolivet p139/v-slopes-w11-14, Saugettes p020, Croix d'Ouchy church p111), remove the stray concrete block at v-slopes-w11-14, and glaze/texture the Parc de Milan pavilion at p064.
- **high** [gare] A near-vertical leaning building face still slices diagonally into the adjacent window while dark asphalt buries ground-floor storefronts on Rue du Simplon, and several footway/kerb stops still place the camera inside solid or hollow walls (p109, p111-right, v07b). _(systemic, ×4)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w12/gare/verify/w11_10-v07-simplon-p081-right.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-12-simplon-skewed-building.png
  fix: Fix the near-vertical coplanar LOD2 roof/wall faces on Rue du Simplon (footprints 1553/1597) so walls remain vertical, keep asphalt below storefront sills, and ensure footway/kerb cameras clear solid walls and retaining faces.
- **high** [flon] Allée Ernest-Ansermet still routes the bicycle straight into a solid blank dark-grey dead-end interior wall blocking the promenade, with a broken vertical slit exposing an arched window on the side. — Allée Ernest-Ansermet (-669.6, -704.8)
  image: reports/visual-qa/w12/flon/p109-allee-ernest-ansermet-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-11-ansermet-dead-end.png
  fix: Open a passage cutout or trim the Montbenon building footprint where Allée Ernest-Ansermet crosses it so the promenade is not blocked by an extruded interior wall.
- **high** [gare] A ~1.5 m high freestanding mottled-stone wall (a low stone-textured building footprint at y ~449 m) still cuts directly across the flat Place de la Gare plaza in front of the M2 Lausanne-Gare metro entrance, McDonald's, and Salt storefronts, blocking pedestrian access. _(systemic, ×2)_ — Place de la Gare (-345, -354)
  image: reports/visual-qa/w12/gare/verify/w11_03-v03-m2-direct-cu17.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-01-m2-blocked-by-wall.png
  fix: Remove the low stone-textured building footprint standing on the flat Place de la Gare north plaza (and the similar stray stone wall block in the pedestrian square at p012-rue-du-petit-chene-chase.png).
- **high** [oldtown] A long curved windowless beige concrete shell (the upper shell of the covered ramp / LOD2 block 800) rises 3–4 m straight through the reddish-tiled Terrasse Jean-Monnet deck, blocking the promenade right ahead of the rider beside a deep dark triangular pit next to Tour Bel-Air. — Terrasse Jean-Monnet (-339.1, -859.8)
  image: reports/visual-qa/w12/oldtown/p125-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-02-terrasse-jm-curved-wall.png
  fix: Trim or hide the generic LOD2 block 800 curved wall/roof protruding above y=493.53 m through the Terrasse Jean-Monnet hero deck, and seal the dark triangular terrain pit next to the Tour Bel-Air stairs.
- **high** [oldtown] A polygonal white building on Rue du Bugnon sprouts razor-thin flat triangular roof eaves jutting wildly outward into mid-air like paper wings, while a bright white rectangular slab pokes out of the dark mansard roof across the street. — Rue du Bugnon (532.3, -851.6)
  image: reports/visual-qa/w12/oldtown/p093-rue-du-bugnon-left.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-09-bugnon-origami-roof.png
  fix: Clip exaggerated LOD2 roof overhang triangles to the wall perimeter (or cap overhang depth <= 1 m with closed soffit/fascia) on the Rue du Bugnon polygonal pavilion and repair the protruding white dormer/slab across the street.
- **high** [oldtown] Coplanar near-vertical roof and wall faces inside an LOD2 building block on Rue Cité-Devant still produce a sharp pink diagonal z-fighting triangle slicing directly through the yellow plaster wall, grey shutter, and window sill. _(systemic, ×2)_ — Rue Cité-Devant (95.2, -983.4)
  image: reports/visual-qa/w12/oldtown/w11-14-cite-devant.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-12-cite-devant-zfight.png
  fix: Cull or slightly inset near-vertical coplanar roof/part faces against outer facade planes within the same LOD2 building block (reported in fix-w11/buildings as single-block coplanar faces).
- **high** [ouchy] Two colossal windowless raw-concrete bunker blocks—the left one topped with a shiny chamfered brown Mansard cap—loom directly behind the Chemin de la Métairie retaining wall, with tree trunks growing right out of the concrete wall/sidewalk seam. — Chemin de la Métairie (532.6, 591.7)
  image: reports/visual-qa/w12/ouchy/f03-p037-concrete-block.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-09.png
  fix: Audit the OSM building tags and facade generation for the two hillside structures south of Chemin de la Métairie (~524, 650) so residential or institutional facades get proper windows/plaster instead of raw blank concrete, and keep trees clear of the retaining wall seam.
- **high** [slopes] Mapped footpaths still place the cyclist directly on top of or stepping onto unguarded elevated flat garage roof decks with sheer drop-offs and open sky/wall gaps beneath their overhanging edges. _(systemic, ×2)_ — (unnamed — east of Avenue des Alpes) (610.2, -121.2)
  image: reports/visual-qa/w12/slopes/p034-unnamed-chase.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-07-rooftop-dropoff.png
  fix: Add perimeter parapets/railings and closed fascia skirts to rooftop decks traversed by OSM pedestrian ways (48396709 at p034 and the charcoal roof deck at p086), or exclude rooftop area outlines from ground-level bike routing.
- **high** [stfrancois] Although the Parc de Mon-Repos roof-park ceilings are fixed, giant flat untextured cream/beige horizontal ceiling slabs still hover unsupported ~6 m above the Rue Centrale stone retaining wall and span an open interior courtyard. _(systemic, ×2)_ — Rue Centrale (-159, -708)
  image: reports/visual-qa/w12/stfrancois/verify/ex-w11-01-centrale-p000-left.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-03-floating-ceiling-centrale.png
  fix: Cull or properly ground the elevated/subterranean flat slab undersides hovering over the Rue Centrale retaining wall near (-159, -708) and the courtyard near (221, -606).
- **high** [stfrancois] On the lifted Mon-Repos car-park roof, a tall blank cream rectangular shaft/box stands smack in the center of paved footway 164687249 (blocking the rider completely in chase view), flanked by exposed yellow/cream buried building-wall lips poking up along the lawn border and dark-green terrain wedges burying adjacent apartment doors. _(systemic, ×2)_ — Parc de Mon-Repos (unnamed footway) (529.3, -577)
  image: reports/visual-qa/w12/stfrancois/closeup/cu03-p067-blocking-box.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-04-monrepos-blocking-box.png
  fix: Clear the protruding vertical shaft/footprint piece blocking footway 164687249 at (529.3, -577.0), lower buried Mon-Repos car-park perimeter walls cleanly beneath the lifted roof terrain, and seal terrain wedges along the adjacent apartment building.
- **high** [stfrancois] Unsupported horizontal beige building-facade ribbons and beams still float ~7 m in mid-air across upper stories—both the curved white-beige slab jutting across the pink corner building on Rue Centrale and a long rectangular beige sky beam hovering across the Rue Mercerie alley. _(systemic, ×2)_ — Rue Centrale (-155.7, -708.8)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-06.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-08-centrale-floating-ribbon.png
  fix: Cull the stray elevated horizontal facade band/canopy geometry protruding from the pink building near (-155, -708) on Rue Centrale and the hovering sky beam near (65, -817) on Rue Mercerie.
- **high** [stfrancois] A curved/pinched grey metallic facade ribbon with a floating white triangular lip still peels detached off a building corner on Rue Charles-Augustin-Sainte-Beuve, and pitched dark-brown roof planes beside Pont Charles-Bessières shear off detached above upper-floor windows. _(systemic, ×2)_ — Rue Charles-Augustin-Sainte-Beuve (418.2, -714.2)
  image: reports/visual-qa/w12/stfrancois/p039-rue-charles-augustin-sainte--right.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-09-peeling-facade-ribbon.png
  fix: Fix concave/near-vertical LOD2 corner geometry near (418, -714) on Rue Charles-Augustin-Sainte-Beuve and check detached gable roof planes on the green-shuttered buildings east of Pont Charles-Bessières.
- **high** [gare] A massive ~30 m long curved white roof canopy at the east end of Place de la Gare floats completely unsupported in mid-air at second-floor height across the street with zero columns or posts. — Avenue de la Gare / Place de la Gare (-261.9, -342.6)
  image: reports/visual-qa/w12/gare/p075-avenue-de-la-gare-right.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-02-gare-floating-canopy.png
  fix: Add proper supporting columns beneath the curved east Place de la Gare canopy (or drop roof-only canopies that lack ground-reaching posts).
- **high** [gare] A huge paper-thin white slatted canopy floats horizontally in front of the Chemin de Mornex apartment block with jagged inverted-V black/beige terrain spikes and brick pyramids bursting straight through it, flanked by two disconnected blank concrete slabs on the right. — Chemin de Mornex (-642, -548.8)
  image: reports/visual-qa/w12/gare/p006-chemin-de-mornex-right.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-04-mornex-slatted-canopy-spikes.png
  fix: Remove or properly ground the floating paper-thin canopy and orphan concrete wall slabs along Chemin de Mornex, and clear the heightfield spikes bursting through the lower facade.
- **high** [gare] A glaring inverted triangular blue sky hole cuts directly through the soffit of the stone building archway crossing Rue de la Grotte while narrow flat masonry partitions pinch the carriageway with vertical sky slits on both sides. — Rue de la Grotte (9, -523.2)
  image: reports/visual-qa/w12/gare/verify/w11_06-p026-rue-de-la-grotte-chase.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-05-grotte-arch-sky-hole.png
  fix: Close the missing ceiling triangle in footprint 1131's building-passage soffit over Rue de la Grotte, widen the passage opening to the street width, and seal the side wall junctions.
- **high** [gare] Two full-height brown residential doors with thick white doorframes are pasted directly onto a low ~2.5 m grey retaining/garden wall along a footpath, with the second doorframe protruding above the top of the wall into empty air. — Unnamed footway (east of Avenue de l'Avant-Poste) (519.9, -304)
  image: reports/visual-qa/w12/gare/p126-unnamed-chase.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-10-p126-doors-on-low-wall.png
  fix: Require a minimum facade wall height above the door lintel (e.g., >= 3.2 m) and restrict instanced residential street doors to actual inhabited buildings rather than low garden or retaining walls.
- **high** [ouchy] An entire hipped terracotta roof shell floats completely detached ~2 m up in mid-air above its white apartment building walls on Avenue de l'Élysée, leaving a clear band of sky and treetops visible straight through the gap. — Avenue de l'Élysée (124, 525)
  image: reports/visual-qa/w12/ouchy/f01b-p027-floating-roof-high.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-01.png
  fix: Seat the roof base elevation directly on the building's extruded wall eaves height instead of leaving a vertical gap between roof mesh and wall top.
- **high** [ouchy] A massive L-shaped terracotta roof wing cantilevers ~15 m unsupported across mid-air out of a white villa on Chemin Edouard-Sandoz, slicing diagonally across its own upper shuttered window with no supporting walls and a full-sized tree trunk growing straight through the floating slab. — Chemin Edouard-Sandoz (268, 749)
  image: reports/visual-qa/w12/ouchy/f02-p102-floating-wing.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-02.png
  fix: Clip or remove runaway roof geometry outside the walled building footprint on Chemin Edouard-Sandoz (or extrude the missing lower wing walls/columns if a real carport/annex exists) and exclude trees from its footprint.
- **high** [ouchy] Three red 'Veneta' shopfront awnings and glazed ground-floor storefronts on a yellow hillside building bordering Parc Olympique are buried half-height inside a tall grassy turf embankment with no street or walkway along the facade. _(systemic, ×1)_ — Parc Olympique (unnamed park footpath) (19.2, 705.8)
  image: reports/visual-qa/w12/ouchy/f05-p051-buried-shopfront.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-08.png
  fix: Restrict commercial shopfront awnings and glazing to building faces that directly front a drivable street or paved sidewalk at matching grade, rather than grass park embankments.
- **high** [slopes] At 'AGORA SWISS NIGHT' / 'GARAGE AUTO-LUMIERE' on Avenue du Rond-Point, a wide unsupported cantilevered grey canopy slab slices straight across the top of the storefront lettering above a wildly tilted black-and-white polka-dot interior card and uneven asphalt apron. — Avenue du Rond-Point (-471, -142.1)
  image: reports/visual-qa/w12/slopes/p012-avenue-du-rond-point-right.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-06-rondpoint-canopy-checker.png
  fix: Trim or raise the overhanging building canopy clear of the fascia sign band (or drop the orphaned canopy overhang), level the retail interior parallax card horizontally instead of tilting it along terrain slope, and flatten the sidewalk threshold.
- **high** [stfrancois] A giant white triangular corrupted facade fan polygon still slices diagonally across the ground- and first-floor shopfronts of the corner building on Rue Saint-Martin beneath Pont Charles-Bessières, flanked by protruding beige corner strips. — Rue Saint-Martin (176, -743.8)
  image: reports/visual-qa/w12/stfrancois/p023-rue-saint-martin-chase.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-06-stmartin-white-wedge.png
  fix: Clip the west wall plane of footprint 896 near (189.4, -744) cleanly in 2D against the passage corridor so no leftover fan triangle slices across the storefront.
- **high** [stfrancois] Although the giant floating white slab and stone wedge are gone from Place de la Louve, the street still dead-ends into a blank dark-grey wall behind a surging cobblestone mound, with a CINÉMA sign buried at ground level and a thin cream bar floating across upper-right windows. — Place de la Louve (-97.6, -819)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-07.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-11-place-louve-wall.png
  fix: Remove the blocking dark-grey wall and upper floating cream bar at Place de la Louve (-97.6, -819), re-mount the CINÉMA projecting sign at transom height, and smooth the cobblestone transition.
- **medium** [stfrancois] Flat 2D black wireframe blind arches still collide with rectangular shopframes (Holy Cow, TECHNIC-HOBBY LAUSANNE, whose storefront box also shears tilted along the street slope), and clothing boutiques still use flat 2D grey mannequin silhouettes and striped racks. _(systemic, ×16)_ — Rue Centrale (115.3, -748.2)
  image: reports/visual-qa/w12/stfrancois/p018-rue-centrale-left.png
  fix: Suppress 2D black wireframe arches wherever rectangular OSM shopfront modules spawn, keep storefront frames strictly plumb/vertical on sloped streets, and add 3D/parallax depth to boutique window displays.
- **medium** [stfrancois] Saturated primary red, dark-blue, and green horizontal fascia stripes still band procedural commercial ground floors across Rue Centrale (with reddish tint bleeding onto the sidewalk), Rue Étraz, and Avenue Benjamin-Constant. _(systemic, ×14)_ — Rue Centrale (-85.5, -732.8)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-17.png
  fix: Replace bright primary red/blue/green procedural fascia bands with muted natural stone cornices, bronze/charcoal trim, or realistic shopfront signboards.
- **medium** [gare] The large 6-story commercial office blocks facing Place de la Gare still read as sterile, repetitive flat beige blind grids with minimal facade depth or sky reflection. _(systemic, ×10)_ — Place de la Gare (-340, -335)
  image: reports/visual-qa/w12/gare/verify/w11_09_ex-v17-plaza-offices-cu02.png
  fix: Add deeper window reveals, varied blind positions, reflective glass variation, and subtle facade weathering on the Place de la Gare office blocks.
- **medium** [ouchy] Procedural residential roofs still protrude past building corners as razor-thin bright-tan paper triangles (v23-left, p045-left), while flat procedural street doors still overlap adjacent ground-floor window frames (v23b-right, p017). _(systemic, ×6)_ — Avenue de l'Élysée / Rue du Lac / Avenue du Denantou (229.1, 598.4)
  image: reports/visual-qa/w12/ouchy/v23-w11-23-elysee-roof-left.png
  fix: Miter and cap overhanging hip/gable roof corners with solid fascia boards, and validate procedural door X positions against window bay bounds so doors never overlap window frames.
- **medium** [flon] Arched ground-floor window mullions still exhibit heavy black-and-white stippled aliasing at close range (p027-left, p018-left), and curved historic mansard roofs (such as Casino de Montbenon in p120-left) remain dark-smudged, blotchy, and overly glossy. _(systemic, ×5)_ — Rue des Côtes-de-Montbenon / Montbenon (-602.7, -794.1)
  image: reports/visual-qa/w12/flon/p027-rue-des-cotes-de-montbenon-left.png
  fix: Offset coplanar arch mullion and glass shading cleanly to remove stippled dither/z-fighting at kerb range, and fix UV/roughness mapping on curved slate mansard roofs.
- **medium** [gare] Non-apparel shops and schools ('CADSCHOOL ATC', 'Aife Cbd Lausanne | Suisse', 'Image plus', 'CHAUSSEURS DE GRANCY') still display the identical vertical-stripe clothing rack and white 2D cardboard mannequin cutout behind the glass. _(systemic, ×5)_ — Avenue de la Rasude (20.1, -245.9)
  image: reports/visual-qa/w12/gare/p114-avenue-de-la-rasude-right.png
  fix: Replace generic clothing-rack + cardboard-mannequin interiors on non-clothing businesses with category-appropriate office/shop interiors or subtle frosted glazing.
- **medium** [ouchy] On sloped streets and steep footpaths such as Avenue d'Ouchy (v21-right, v24-right) and the alley north of Ouchy (p064), ground-floor and basement window frames are still sliced diagonally in half by the descending sidewalk. _(systemic, ×5)_ — Avenue d'Ouchy (-517.1, 688.4)
  image: reports/visual-qa/w12/ouchy/v21-w11-21-ouchy-windows-right.png
  fix: Suppress or elevate basement/ground-floor window rows below the local uphill sidewalk elevation and render a solid stone plinth/socle beneath the sill line.
- **medium** [slopes] Villa gable roofs still show detached bright beige triangular fascia slabs protruding sharply from the eaves, and dark brown pitched roofs still display scattered single-pixel bright white pinhole sparkles. _(systemic, ×5)_ — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-20.png
  fix: Flush-align gable fascia triangles beneath pitched roof overhangs and clamp specular/normal-map mip noise causing bright single-pixel white sparkles on dark brown roof tiles.
- **medium** [stfrancois] Building fixtures still clip, tilt, or misplace awkwardly: black metal railing posts pass straight through the flat overhanging roof slab on Rue Mercerie (with a beige wedge poking through below), three blue awnings float detached on Rue Sophie-Mercier, a blue awning tilts sharply downhill across an arch on Rue de l'Ancienne-Douane, and two framed doors sit embedded in a blank Mon-Repos retaining wall with grass cutting the left door. _(systemic, ×5)_ — Rue Mercerie (82.7, -815.8)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-14.png
  fix: Prevent handrails from intersecting lower building roofs, keep awnings horizontal and strictly bound to valid storefront walls, and suppress street-door generation on blank park retaining walls.
- **medium** [flon] A thin vertical glass storefront panel juts perpendicularly out onto the cobblestones on Rue Grand-Saint-Jean (p060), and kerb-view cameras on narrow alleys clip directly inside building/shop interiors (p057-left, p060-left, p168-left). — Rue Grand-Saint-Jean / Rue Adrien-Pichard (-188.5, -803.8)
  image: reports/visual-qa/w12/flon/p060-rue-grand-saint-jean-chase.png
  fix: Snap shopfront panel edges strictly inside their host façade span on Rue Grand-Saint-Jean (p060) so panels cannot protrude past building corners.
- **medium** [oldtown] Some building windows still render as blurry stippled spray-painted decals flush with stucco walls. _(systemic, ×4)_ — Place Marc-Louis-Arlaud (-143.1, -934.1)
  image: reports/visual-qa/w12/oldtown/w11-08b-arlaud-wall.png
  fix: Use sharp recessed frame geometry or crisp high-resolution masks for all facade windows instead of blurry stippled decals.
- **medium** [slopes] Green grass strips still poke through paved retail sidewalks directly in front of commercial shopfronts, and shop windows still display blocky low-resolution rectangular interior placeholder cards. _(systemic, ×4)_ — Boulevard de Grancy (-248.1, -110.2)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-21.png
  fix: Suppress grass strips along paved retail sidewalk aprons next to commercial facades and upgrade shop interior cards to sharper recessed displays.
- **medium** [slopes] Overlapping building parts still slice upper-floor windows horizontally in half, low courtyard windows hit rooflines, and instanced street door frames overlap adjacent ground-floor windows. _(systemic, ×4)_ — Chemin de Brillancourt (-361, 437.5)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-25.png
  fix: Clip or suppress window bays within 0.5 m of overlapping sibling roof heights, cap window tops below single-storey parapets (p123-right), and clear window bays behind instanced street door frames (p066-right, p071, p075-right).
- **medium** [flon] The building underpass chutes on Voie du Chariot (p019, p013) and Rue du Port-Franc (p024) still render as sterile featureless smooth grey tunnels with horizontally smeared shading and no masonry, ceiling beams, portal trim, or lighting. _(systemic, ×3)_ — Voie du Chariot / Rue du Port-Franc (-686.3, -867.3)
  image: reports/visual-qa/w12/flon/p019-voie-du-chariot-chase.png
  fix: Apply properly tiled concrete/masonry textures with unstretched UVs, ceiling beams, portal frames, and recessed light fixtures to building passage chutes.
- **medium** [oldtown] Although steep Rue Caroline's ground floor now starts cleanly at the uphill street level, some sloped residential facades on Chemin de Couvaloup still have ground-floor windows sunk halfway into the asphalt sidewalk. _(systemic, ×3)_ — Chemin de Couvaloup (194.9, -1209)
  image: reports/visual-qa/w12/oldtown/w11-17b-couvaloup.png
  fix: Apply the uphill-street ground-floor starting height rule (or per-bay sill suppression) to the remaining sloped facades on Chemin de Couvaloup where fall is under the current 1 m threshold.
- **medium** [oldtown] Passage de l'Hôtel de Ville remains a featureless dark-grey tunnel half-blocked by a grey wall at the exit, and a cobblestone terrain wedge still climbs partway up the left side of Église Saint-Laurent's perron steps. — Passage de l'Hôtel de Ville (-81.1, -845.3)
  image: reports/visual-qa/w12/oldtown/w11-22-passage-hdv.png
  fix: Clear and stone-texture the interior vault of Passage de l'Hôtel de Ville, and flatten the cobblestone surface beneath Église Saint-Laurent's front steps.
- **medium** [slopes] Although Parc de Milan and Délices floating slabs are fixed, a razor-thin cantilevered beige roof strip still floats unsupported across the white apartment facade on Avenue de l'Église-Anglaise (and a thin slab floats in a courtyard off Avenue d'Ouchy). _(systemic, ×2)_ — Avenue de l'Église-Anglaise (-181.5, 27)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-06-eglise.png
  fix: Clip or drop zero-support horizontal overhang roof triangles extending beyond the lower building footprint on Avenue de l'Église-Anglaise and in the p129-left courtyard.
- **medium** [stfrancois] Galerie Saint-François and Galeries Benjamin-Constant still render as sterile flat-grey/beige windowless tunnels with solid opaque ceilings instead of glazed Belle Époque and modern shopping arcades. _(systemic, ×2)_ — Galerie Saint-François (75.8, -629.1)
  image: reports/visual-qa/w12/stfrancois/p097-galerie-saint-francois-chase.png
  fix: Model Galerie Saint-François with its 1909 glass-and-iron barrel-vault skylight, stone pilasters, and daylight filtering down, and add recessed storefronts and lighting on both sides of Galeries Benjamin-Constant.
- **low** [flon] Procedural street doors still render as flat solid-colour unpanelled rectangles inside white frames, lacking wood/metal panelling, transom glass, or recessed depth. _(systemic, ×8)_ — Rue du Petit-Chêne / Chemin de Préville (-215.7, -550.2)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-29-p183-rue-du-petit-chene-right.png
  fix: Add panelled-door detail, subtle transom glazing, and slight recess depth to procedural street doors.
- **low** [slopes] Sunlit light-cream apartment facades still read slightly flat and washed out with weak ambient occlusion in window reveals and under balconies. _(systemic, ×8)_ — Avenue Floréal (-562.8, 297.1)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-27.png
  fix: Cap sunlit light-stucco albedo slightly lower (~0.75 sRGB) and deepen contact AO inside window reveals and beneath balcony slabs.
- **low** [ouchy] Blank secondary building side walls along Rue du Lac (v27), harbor wooden utility sheds (v00-spawn-default, p129-right), and the boxy Débarcadère terminal (v18b) still lack plaster weathering, trim, and architectural relief. _(systemic, ×4)_ — Rue du Lac / Place du Port (-623.7, 726.1)
  image: reports/visual-qa/w12/ouchy/v27-w11-27-rue-du-lac.png
  fix: Add subtle stucco roughness/normal variation, plinth courses, eaves trim, and downspouts to blank secondary walls and enrich harbor shed/terminal facades.
- **low** [gare] Pitched brown tile roofs still exhibit speckled white-dot aliasing noise, and occasional top-row windows are sliced off cleanly by roof eaves on low buildings (p132-left, p138-left). _(systemic, ×3)_ — Avenue Samuel-Auguste-André-David-Tissot (-5.1, -202)
  image: reports/visual-qa/w12/gare/verify/w11_27-v22-roof-p086.png
  fix: Clamp roughness/mipmapping on pitched tile roof textures to eliminate specular sparkle, and enforce eave clearance above top-floor windows.
- **low** [oldtown] A faint vertical dashed dark seam still runs down rusticated stucco building facade boundaries on Rue Louis-Auguste-Curtat. _(systemic, ×2)_ — Rue Louis-Auguste-Curtat (165.3, -883.9)
  image: reports/visual-qa/w12/oldtown/w11-30-curtat-seam.png
  fix: Extend UV seam clamping/bleed to the remaining rusticated stucco corner materials.
- **low** [slopes] Although the 'Janz Sports' canopy-over-sign overlap is gone, the angled mono-pitch attic gable on Avenue Edouard-Dapples still intersects awkwardly into the neighboring white house. — Avenue Edouard-Dapples (-521.2, -52.3)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-28.png
  fix: Align adjacent mono-pitch dormer slopes cleanly along party walls so roof planes do not slice into neighboring gables.

## roads

- **high** [slopes] Sharp triangular sidewalk wedges still jut into asphalt carriageways, orphan standalone curb blocks sit in intersections, and tiled footpaths exhibit jagged sawtooth bends. _(systemic, ×8)_ — Avenue du Grammont (-541.9, 395)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-12.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-14-sidewalk-wedge.png
  fix: Clip sidewalk ribbons cleanly against junction asphalt aprons (Avenue du Grammont, Juste-Olivier p043, Évian p042, Eugène-Grasset p106, Montolivet c03), drop orphan curb pieces shorter than 2 m inside intersections (p030, p099, p103, p123, p135), and bevel sharp footpath bend vertices (p113).
- **high** [ouchy] Paved stone footpaths north of Beau-Rivage still terminate directly into solid beige building walls (v03, v03b, p019), an adjacent stone retaining wall blocks ground-floor windows (v03b, p020), a black metal railing cuts straight across the footpath (v03c, p021), and a footpath runs directly into a house corner on Chemin de la Vuachère (p034). _(systemic, ×6)_ — Unnamed residential footpath north of Beau-Rivage (-216.3, 523.8)
  image: reports/visual-qa/w12/ouchy/v03-w11-03-p020-footpath.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-07.png
  fix: Offset or clip OSM footway/area-footway centerlines at least 1 m clear of building footprints, keep retaining walls clear of window facades, and clip railing segments intersecting footpaths.
- **high** [slopes] Solid building walls and concrete annexes still dead-end mapped footpaths and service ways across the district, and the blocked passage at w10-08 still leaks a bright vertical corner daylight slit with a floating beige wall bar. _(systemic, ×6)_ — (unnamed — Chemin de Beau-Rivage) (-222.2, 449.6)
  image: reports/visual-qa/w12/slopes/p132-unnamed-chase.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-08-wall-blocks-footpath.png
  fix: Re-route or clip mapped footpaths/service ways that run into solid non-passage building walls (p132, p056, p109, Avenue des Alpes v-slopes-w11-07), and weld the vertical corner slit and floating bar at v-slopes-w11-07-w10-08.
- **high** [flon] A sharp vertical step/ledge across the north end of Grand-Pont lifts articulated TL trolleybuses ~1.5 m off the asphalt into mid-air (and clips the chase camera at p057), the elevated left edge still lacks a parapet railing above a 15 m drop, and the south bridge approach (p052, p062) still drops abruptly at a sharp vertical notch. — Rue du Grand-Pont (-260.8, -793.4)
  image: reports/visual-qa/w12/flon/extra/x-w12-p057-deck-step.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-02-grand-pont-floating-bus.png
  fix: Smoothly blend both north and south Rue du Grand-Pont approach elevations flush with the Grand-Pont bridge deck (eliminating the ~0.7 m south dip and north deck step), and extend the left parapet railing continuously along the elevated approach at p057.
- **high** [oldtown] Dark asphalt triangles z-fight through every stone stair tread on Place Marc-Louis-Arlaud (while an overhanging building slab forces the chase camera straight down), and jagged pale concrete/cobble polygons still slice through Place de la Riponne crosswalks. _(systemic, ×5)_ — Place Marc-Louis-Arlaud (-141.8, -933)
  image: reports/visual-qa/w12/oldtown/p069-place-marc-louis-arlaud-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-07-arlaud-stairs-zfight.png
  fix: Offset stone stair meshes cleanly above underlying plaza/road polygons on Place Marc-Louis-Arlaud and enforce non-overlapping surface tessellation on Place de la Riponne crosswalks.
- **high** [stfrancois] Major road-marking collisions persist across busy streets: on Avenue Benjamin-Constant a white left-turn arrow sits straight inside a yellow zebra crosswalk while a yellow bus-bay zig-zag cuts across the same crosswalk, yellow BUS stencils overlap bus-bay zig-zags on Place Saint-François, white stop bars cross into bus bays, and ZONE 30 straddles a dashed lane line on Avenue du Tribunal-Fédéral. _(systemic, ×5)_ — Avenue Benjamin-Constant (258.4, -553.6)
  image: reports/visual-qa/w12/stfrancois/p123-avenue-benjamin-constant-chase.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-13-arrow-crosswalk-overlap.png
  fix: Keep lane arrows, BUS stencils, stop bars, and bus-bay zig-zags strictly clear of zebra crosswalks and of each other on Avenue Benjamin-Constant (258.4, -553.6) and Place Saint-François (-46, -568; 22, -562), and center ZONE 30 within its lane on Avenue du Tribunal-Fédéral (322.5, -596.6).
- **high** [flon] Even though the Passerelle du Grand-Pont deck was elevated in overview, spawning on it at p075 buries the rider waist-deep inside an adjacent concrete/orthophoto roof slab beside the railing (while p078 still drops the bike into a narrow side chasm), and the neighbouring rooftop still renders as a blurry smeared satellite orthophoto of 2D parked cars. — Passerelle du Grand-Pont (-286.9, -664.3)
  image: reports/visual-qa/w12/flon/p075-passerelle-du-grand-pont-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-01-passerelle-buried.png
  fix: Align the Passerelle du Grand-Pont (way 23406978) navigable polyline and deck collider cleanly inside the elevated bridge walkways clear of the adjacent building roof slab, and replace the blurry orthophoto rooftop with procedural paving.
- **high** [slopes] Wide concrete staircases cut diagonally across mapped footpaths and hillsides in awkward skewed flights (also sinking the bike's front wheel into the path step in c04), while the Parc de Milan and Chemin des Délices stairs twist crookedly with no handrails or stringers. _(systemic, ×4)_ — (unnamed — Parc de Milan) (-861.2, -28.3)
  image: reports/visual-qa/w12/slopes/p001-unnamed-chase.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-09-skewed-stairs-path.png
  fix: Align highway=steps tread widths and orientations cleanly to their connecting footpath nodes without overhanging into adjacent walkways (p001, p133), flatten stair-to-path landings so wheels don't sink, and add continuous straight stringers and handrails to hillside stairs (p066-left, v-slopes-w11-09).
- **high** [slopes] Yellow zebra pedestrian crossings still fuse adjacent stripes into wide distorted yellow slabs on Avenue d'Ouchy and Avenue de Mon-Loisir, and collide directly with yellow bus-bay zig-zags on Avenue Fantaisie. _(systemic, ×4)_ — Avenue Fantaisie (195.5, 358.9)
  image: reports/visual-qa/w12/slopes/p138-avenue-fantaisie-chase.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-11-zebra-zigzag-clash.png
  fix: Emit evenly spaced non-overlapping zebra bars clipped cleanly inside the carriageway curbs (fixing the fused right bars at v-slopes-w11-15, monloisir, and p071) and clip bus-bay zig-zags strictly outside crosswalk envelopes.
- **high** [flon] A sharp ~30 cm vertical asphalt step cuts diagonally across Rue du Petit-Chêne right beneath the bicycle next to a floating cream roof overhang (p158), while adjacent Chemin des Charmettes still warps into a steep ridge beside a pale concrete ramp wedge, an unguarded stepped right cliff with a clipping pedestrian, and a detached floating roof slab ahead (p106). — Rue du Petit-Chêne / Chemin des Charmettes (-372.5, -575.1)
  image: reports/visual-qa/w12/flon/p158-rue-du-petit-chene-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-10-petit-chene-step-roof.png
  fix: Blend the junction road ribbon elevations smoothly at Rue du Petit-Chêne / Chemin des Charmettes to eliminate the diagonal vertical step and warped cross-slope ridge, and add a clean retaining wall with guardrail along the downhill cliff.
- **high** [oldtown] OSM indoor footways inside Palais de Rumine (e.g. way 744363601) remain active in the road and crowd data, spawning both the rider and pedestrians inside the enclosed stone hall over lumpy dark mud/asphalt mounds. — Palais de Rumine (footway 744363601) (-11.8, -1052.1)
  image: reports/visual-qa/w12/oldtown/p074-unnamed-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-06-rumine-indoor-footway.png
  fix: Strip all 28 indoor Palais de Rumine OSM footways (way 744363601 and neighbors) out of the roads and pedestrian walkway builds so neither spawns nor NPCs ever appear inside the palace.
- **high** [ouchy] AI cars still appear to drive straight across the pale pedestrian Espace Jacques-Rogge lakefront plaza beside the PubliBike station because the roads layer paints pedestrian area 24734402 over tertiary Quai d'Ouchy way 37538271. _(systemic, ×3)_ — Espace Jacques Rogge / Quai d'Ouchy (-25.7, 760)
  image: reports/visual-qa/w12/ouchy/v08-w11-08-jacques-rogge.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-10.png
  fix: Clip or layer pedestrian area 24734402 beneath tertiary Quai d'Ouchy carriageway 37538271 (with proper curbs and asphalt) so road traffic visually stays on a clearly separated street rather than crossing the plaza.
- **high** [stfrancois] Severe jagged sawtooth paving z-fighting still slices straight across Rue Sophie-Mercier beneath the bike, a large light-grey concrete polygon bleeds through asphalt on Rue Philippe-François-de-Langallerie, and a new dark-grey triangular polygon cuts diagonally across the left pale concrete sidewalk on Rue Marterey. _(systemic, ×3)_ — Rue Sophie-Mercier (110.2, -715.9)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-08.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-10-sophie-mercier-zfight.png
  fix: Resolve coplanar polygon overlap between service road 212462877 and adjacent paving/steps on Rue Sophie-Mercier (110, -716), clip concrete bleeds on Rue Philippe-François-de-Langallerie (323, -648), and remove the diagonal dark-grey sidewalk triangle on Rue Marterey (378.5, -735.9).
- **high** [ouchy] Although the colliding 'ZONE 30' on Avenue Frédéric-César-de-La-Harpe is fixed, the oversized white '30' road legend on Chemin de la Métairie still reads upside-down along the lane and clips directly over the cobbled left gutter. _(systemic, ×1)_ — Chemin de la Métairie (558.3, 503.7)
  image: reports/visual-qa/w12/ouchy/v09b-w11-09-metairie-zone30.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-15.png
  fix: Orient 'ZONE 30' / '30' road stencils upright for approaching traffic and scale/inset them inside narrow residential lane widths clear of cobbled gutters.
- **medium** [ouchy] Dark-grey asphalt footway and road strips overlaid onto light-concrete waterfront plazas and stone paving still terminate in abrupt blunt polygons and jagged triangular cutouts (v22, p058, p134, p139). _(systemic, ×10)_ — Quai de la Nautique / Quai des Savoyards / Chemin de Beau-Rivage (-843.3, 709.7)
  image: reports/visual-qa/w12/ouchy/v22-w11-22-nautique-path.png
  fix: Suppress or smoothly blend dark asphalt footway ribbons where they cross already-paved concrete waterfront plazas and jetties, or edge them with proper stone curbs.
- **medium** [flon] Dark asphalt still tears diagonally across the leftmost yellow crosswalk bars at Place de l'Europe (p058), and white and yellow lane lines still slice straight through yellow crosswalk stripes across Avenue de Tivoli, Avenue Jules-Gonin, and Avenue Louis-Ruchonnet. _(systemic, ×6)_ — Place de l'Europe (-269.5, -695.1)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-16-v-flon-w10-16-p058-place-de-l-europe-chase.png
  fix: Resolve the overlapping junction surface tearing through the Place de l'Europe zebra crossing and clip dashed/solid lane lines outside crosswalk polygons city-wide.
- **medium** [flon] Abrupt pale concrete polygons and semicircular asphalt overlays still overlap dark carriageways on Avenue Jules-Gonin (p095, p099), Place de l'Europe (x-w12-first-person), Voie du Chariot (x-w12-riding-flon), and Chemin de Préville (p152). _(systemic, ×6)_ — Avenue Jules-Gonin / Voie du Chariot / Place de l'Europe (-484.2, -712.9)
  image: reports/visual-qa/w12/flon/p095-avenue-jules-gonin-chase.png
  fix: Trim overlapping junction/sidewalk apron polygons and stray semicircular endcaps on Avenue Jules-Gonin, Place de l'Europe, Voie du Chariot, and Chemin de Préville.
- **medium** [stfrancois] Harsh washed-out pale concrete side strips still flank the narrow cobblestone center band along Rue Marterey, while sharp dark-asphalt polygons still terminate abruptly over cobblestone pedestrian streets at Escaliers des Grandes-Roches, Rue Saint-François, and Rue du Petit-Chêne. _(systemic, ×6)_ — Rue Marterey (344.1, -706.9)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-21.png
  fix: Unify shared-street paving on Rue Marterey with toned stone pavers matching curbs and taper/blend asphalt terminations cleanly into cobblestones on pedestrian streets.
- **medium** [ouchy] Sunlit open concrete waterfront aprons at Quai de la Nautique (v25) and Place du Port (p087-right) still read as overly bright flat cream with minimal paving joints, and sunlit grass banks beside Espace Jacques-Rogge (v08, p021) blow out to pale white-green. _(systemic, ×5)_ — Quai de la Nautique / Place du Port / Espace Jacques Rogge (-885.6, 725.3)
  image: reports/visual-qa/w12/ouchy/v25-w11-25-nautique-glare.png
  fix: Lower concrete apron and sunlit lawn sRGB albedo slightly and add expansion-joint roughness/normal variation so bright lakefront surfaces retain crisp detail under direct sun.
- **medium** [flon] Lausanne's steep pedestrian shopping street Rue du Petit-Chêne still renders as a barren smooth grey asphalt slope flanked by plain windowless side walls instead of cobblestones, historic boutiques, awnings, and street lamps. _(systemic, ×4)_ — Rue du Petit-Chêne (-261.2, -551.1)
  image: reports/visual-qa/w12/flon/p164-rue-du-petit-chene-chase.png
  fix: Apply cobblestone pedestrian paving along Rue du Petit-Chêne (way 25422183), add historic ground-floor shopfronts and awnings, and place warm pedestrian street lamps.
- **medium** [gare] The pedestrian staircase beside Avenue de la Gare (v14, p067) is still rendered as flat black stripes painted onto a smooth inclined ramp with no 3D steps or handrails, and glaring pale concrete triangles / stray cobblestone strips cut abruptly across asphalt carriageways (p053, p043). _(systemic, ×4)_ — Avenue de la Gare stairs (19.3, -419.7)
  image: reports/visual-qa/w12/gare/verify/w11_17-v14-stairs-p021.png
  fix: Apply the 3D stepped riser/tread + handrail mesh generator to all OSM highway=steps ways including this ramp, and trim stray sidewalk/cobblestone polygon overlaps across asphalt lanes like p053-rue-belle-fontaine-chase.png.
- **medium** [slopes] White center lines, yellow dashed bike lanes, and yellow bus-bay zig-zags still cut directly across white ZONE 30 pavement stencils. _(systemic, ×4)_ — Avenue Fantaisie (89.5, 487.4)
  image: reports/visual-qa/w12/slopes/p147-avenue-fantaisie-chase.png
  fix: Clip center lines, bike-lane dashes, and bus-bay zig-zags strictly outside ZONE 30 stencil bounding boxes.
- **medium** [flon] The straight pedestrian sidewalks on both sides of Pont Chauderon still use a high-frequency concentric curved fan cobble pattern that produces distracting moiré ripples. _(systemic, ×3)_ — Pont Chauderon (-795.9, -848.2)
  image: reports/visual-qa/w12/flon/p009-pont-chauderon-chase.png
  fix: Replace the curved fan cobble texture on Pont Chauderon sidewalks with straight-laid granite slabs or smooth asphalt sidewalk paving with proper anisotropic filtering.
- **medium** [gare] White 'ZONE 30' pavement markings still paint directly across the solid yellow bus-lane divider line on Avenue du Théâtre (p027, p030), and dark triangular road-patch shadows remain across Avenue Eglantine (p146). _(systemic, ×3)_ — Avenue du Théâtre (197.5, -470.5)
  image: reports/visual-qa/w12/gare/p027-avenue-du-theatre-chase.png
  fix: Center 'ZONE 30' stencils strictly inside general traffic lanes clear of yellow bus-lane dividers, and remove overlapping dark triangle decals on Avenue Eglantine.
- **medium** [ouchy] Grey concrete staircases on steep park slopes still hover and zigzag unevenly with exposed step undersides and misaligned junctions into intersecting stone footpaths (v16-right, f05, p020). _(systemic, ×3)_ — Parc Olympique (-54.8, 721)
  image: reports/visual-qa/w12/ouchy/v16-w11-16-p060-stair-right.png
  fix: Extrude solid side stringers and footings beneath park staircases into the slope terrain and align stair landings flush with intersecting footpaths.
- **medium** [ouchy] At the Vuachère stream mouth on Quai d'Ouchy, a faint green terrain sliver still pokes through the cyclepath edge and the concrete stream channel wall remains crooked and stair-stepped against the grass bank. — Quai d'Ouchy (596, 1009)
  image: reports/visual-qa/w12/ouchy/v15-w11-15-vuachere-mouth.png
  fix: Give the Quai d'Ouchy cyclepath slight vertical bias over the Vuachère embankment and straighten the concrete channel side walls cleanly into the bank.
- **medium** [slopes] An abrupt stark dark-charcoal polygonal surface patch cuts sharply across Rue de l'Église-Anglaise, and a pink/red aerial-imagery color blotch bleeds onto the asphalt on Chemin des Mouettes. _(systemic, ×2)_ — Rue de l'Eglise Anglaise (-234.7, -57.4)
  image: reports/visual-qa/w12/slopes/p017-rue-de-l-eglise-anglaise-chase.png
  fix: Feather or harmonize overlapping road-surface polygon materials on Rue de l'Église-Anglaise and neutralize chromatic aerial-photo blotches on paved street surfaces (p153-left).
- **low** [gare] Uniform vector-like dark asphalt tar-crack overlays still bleed directly across light-grey stone paving slabs on pedestrian ramps and paths. _(systemic, ×8)_ — Avenue de la Gare stairs (19.3, -419.7)
  image: reports/visual-qa/w12/gare/verify/w11_17-v14-stairs-p021.png
  fix: Restrict the procedural tar-crack overlay strictly to asphalt carriageway surfaces and disable it on stone/tiled paving.
- **low** [oldtown] Yellow pedestrian crosswalk bars still cut straight over a raised stone kerb median on Place du Tunnel. _(systemic, ×2)_ — Place du Tunnel (59.5, -1192.7)
  image: reports/visual-qa/w12/oldtown/w11-29-tunnel-crosswalk.png
  fix: Clip crosswalk stripe geometry strictly to flat carriageway lanes excluding raised kerb islands.

## terrain

- **high** [gare] Tall sharp brick-textured and grey terrain pyramids/wedges still burst straight through railway retaining walls, apartment facades, and shopfront windows across steep streets, while the Avenue William-Fraisse retaining wall still buries ~90% of its adjacent building facade. _(systemic, ×16)_ — Passage des Saugettes (-159.4, -168.1)
  image: reports/visual-qa/w12/gare/p139-passage-des-saugettes-chase.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-03-saugettes-terrain-pyramids.png
  fix: Push heightfield vertices strictly behind retaining-wall back faces and out of building footprints across steep embankments (Passage des Saugettes, Chemin de Mornex, Rue du Simplon, Rue du Petit-Chêne, Avenue d'Ouchy, Rue de la Grotte), and clip the Fraisse retaining wall against its building envelope.
- **high** [oldtown] Sharp green grassy and dark-grey asphalt terrain pyramids still burst straight through stone/concrete retaining walls, warped stair flights, and sidewalks across steep Old Town hills. _(systemic, ×12)_ — Unnamed hillside footway near Rue Dr-César-Roux (way 241870269) (378.8, -1107.8)
  image: reports/visual-qa/w12/oldtown/p036-unnamed-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-03-terrain-pyramids-wall.png
  fix: Extend DTM vertex recessing behind retaining walls and hillside stairs on footway 241870269, Rue Pré-du-Marché (p057), Avenue Alexandre-Vinet (p002, w11-02d), Rue Louis-Auguste-Curtat (w11-02b, w11-30), and Rue Dr-César-Roux (w11-02, p096, p097).
- **high** [flon] Giant dark-grey terrain pyramids still erupt straight out of sidewalks and bury ground-floor storefronts along Rue des Côtes-de-Montbenon (p096, p097), newly appeared on Rue du Petit-Chêne where a retaining wall was removed (p110), remain huge masonry wedges behind Passerelle du Flon (x21), and form sharp black-and-white shark-fin spikes on Chemin de Mornex (p140) and huge hills swallowing arched storefronts under p165-left. _(systemic, ×8)_ — Rue des Côtes-de-Montbenon (-486.7, -753.4)
  image: reports/visual-qa/w12/flon/p096-rue-des-cotes-de-montbenon-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-06-sidewalk-pyramids.png
  fix: Extend stage-15 façade sealing so building-adjacent sidewalk corridors on Rue des Côtes-de-Montbenon, Rue du Petit-Chêne (p110), Passerelle du Flon (x21), Chemin de Mornex (p140), and under p165-left stay flush with street elevation without protruding heightfield pyramids.
- **high** [stfrancois] Seven enormous ~8 m-tall stone-brick-and-green-grass terrain pyramids erupt straight out of the peach residential facade along Avenue Mon-Repos up to the second-floor windows, joined by 11 grey/green sawtooth pyramid wedges burying doors at the back of the Mon-Repos roof park, bulging green grass waves through the east Mon-Repos retaining wall, stone-brick cones on Rue Centrale, and a floating coping rail on Rue Mathurin-Cordier. _(systemic, ×7)_ — Avenue Mon-Repos (491, -550.5)
  image: reports/visual-qa/w12/stfrancois/p129-avenue-mon-repos-right.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-01-monrepos-pyramids.png
  fix: Clamp terrain vertices strictly behind the Mon-Repos car-park/Avenue Mon-Repos building facade edge (around x=418..505, z=-585..-540) and the back-wall footprint edge at (484.5, -575.1), seal the east Mon-Repos retaining wall gaps at (695.6, -557.3), and seat the Rue Mathurin-Cordier coping rail flush on its wall cap.
- **high** [flon] Massive dark-grey rocky terrain cliffs still swallow valley staircases and handrails on Ruelle du Grand-Pont (p065) and beside MY SANDWICH (p068), seal off the foot of Escaliers du Grand-Pont (p168, p182), and erupt straight through the seated café woman and table outside Kony Bubble Tea Taïwan (p072, p074). _(systemic, ×5)_ — Ruelle du Grand-Pont / Escaliers du Grand-Pont (-202.3, -751.1)
  image: reports/visual-qa/w12/flon/p065-ruelle-du-grand-pont-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-07-ruelle-cliff-stairs.png
  fix: Carve steep hillslope terrain cleanly behind vertical retaining walls along Ruelle du Grand-Pont, Escaliers du Grand-Pont, and the p072/p074 café terrace so rocky embankments do not bury staircases or outdoor seating.
- **high** [flon] A ~3 m dark-green hedge sits directly across the active Place de l'Europe line-5 tram tracks, a ~5 m deep unguarded stone-lined crater gapes right beside the tracks, the tram-track paving is torn into jagged beige polygons, the Interface Flon lift tower still uses opaque flat red panels with a blank white metro sign back, and the low pavilion roof renders as blurry green grass. — Place de l'Europe (-269, -754)
  image: reports/visual-qa/w12/flon/extra/x-w12-europe-tram-hedge.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-04-europe-hedge-crater.png
  fix: Remove the grass-layer hedge intersecting the tram tracks at (-269, -754), fill or wall-and-rail the deep crater beside the Place de l'Europe tram terminus, clean up torn trackside paving, upgrade the Interface Flon tower to reflective/translucent red glass with a finished sign back, and give the low pavilion a real flat roof texture.
- **high** [slopes] Bare grassy/rocky terrain ridges and steep rising sidewalks still bulge up to ~2 m into apartment ground-floor facades, slicing across entrance doors and burying lower window halves. _(systemic, ×4)_ — (unnamed — Montchoisi) (124.8, 224)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-10.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-10-terrain-in-facade.png
  fix: Flatten terrain heightfield rings strictly down to entrance-threshold height around building plinths (especially at Montchoisi 124.8, 224.0) and suppress ground-floor windows wherever rising adjacent street paving exceeds sill height (p058, p087).
- **high** [oldtown] A steep lumpy cobblestone/asphalt DTM hump and sharp grey terrain pyramid behind the left stone obelisk still obstruct the north approach to Pont Charles-Bessières, and a torn white roof/wall triangle juts from the building beside the roundabout below. — Pont Charles-Bessières (155, -817)
  image: reports/visual-qa/w12/oldtown/w11-13-bessieres-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-11-bessieres-north-hump.png
  fix: Re-bake the DTM around the Pont Charles-Bessières north abutment to smooth out the hump and obelisk pyramid into Rue Saint-Martin/Place de la Cathédrale, and clean up the torn white facade triangle beside the roundabout below.
- **high** [oldtown] A smeared bright-green terrain bulge and pit spill straight across the Cathédrale terrace stone parapet stair opening, and uncurbed white stair treads jut out of a large grassy mound beside Château Saint-Maire on Rue de la Barre. _(systemic, ×3)_ — Place de la Cathédrale (terrace) (57.7, -926.4)
  image: reports/visual-qa/w12/oldtown/p111-place-de-la-cathedrale-right.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-13-cathedrale-terrace-bulge.png
  fix: Recess DTM terrain cleanly behind the Cathédrale terrace stair gap and retaining parapet, and flatten/curb the grassy mound beneath the Rue de la Barre stairs beside Château Saint-Maire.
- **high** [slopes] Steep railway embankments along Quai Jurigoz and Chemin du Treyblanc still render as smooth bare pale-beige sand mounds instead of vegetated banks, dark gravel ballast, or stone retaining walls. _(systemic, ×3)_ — Quai Jurigoz (-20.3, 0.8)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-13.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-15-sand-embankment.png
  fix: Exclude the Quai Jurigoz and Chemin du Treyblanc railway embankment verges from the paved rail-yard landuse mask so the ground shader renders grass/shrub banks or dark ballast instead of pale sand.
- **high** [gare] This pedestrian footway drops through a mangled grey terrain trench with a jagged rock ridge bursting through the middle of the path and terminates nose-first into a solid beige building pillar wedged against a sheer cliff. — Unnamed footway (north of SBB tracks) (-774, -466.8)
  image: reports/visual-qa/w12/gare/p002-unnamed-chase.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-07-p002-pillar-trench.png
  fix: Smooth and grade the footway terrain corridor around (-774, -467) to eliminate the central rock ridge and ensure the pedestrian path clears the building pillar footprint cleanly.
- **high** [slopes] Although the black portal back-box is removed, massive jagged stone-and-grass terrain spikes erupt through both trench walls in front of the newly extended south Délices M2 tunnel portal, pinching the M2 train while a beige terrain pyramid bulges into the east M2 track. — Chemin des Délices (-445.2, 190.6)
  image: reports/visual-qa/w12/slopes/custom/c01b-delices-south-trench-deep.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-02-delices-m2-spikes.png
  fix: Extend the retaining-wall terrain cutout and vertical trench wall faces cleanly across the entire newly opened 30 m south Délices M2 trench down to track-bed elevation with >= 1.5 m clearance outside both rails.
- **medium** [gare] Green grass terrain still bleeds directly through the concrete paving of Place de la Gare (p076, v03b) and tiled pedestrian footpaths (p143, p074). _(systemic, ×5)_ — Place de la Gare (-306.5, -361.8)
  image: reports/visual-qa/w12/gare/p076-unnamed-chase.png
  fix: Mask grass/green orthophoto tinting off paved plazas and sidewalks (or depress terrain below plaza slabs) across Place de la Gare and park walkways.
- **medium** [oldtown] Large hospital campus plazas and slopes around Rue du Bugnon still render as vast barren pale-sand terrain instead of paved stone/asphalt plazas or lawns. _(systemic, ×3)_ — Unnamed footway near Rue du Bugnon (586, -1261.1)
  image: reports/visual-qa/w12/oldtown/w11-21-bugnon-sand.png
  fix: Classify hospital campus grounds around Rue du Bugnon as paved asphalt/stone plazas or manicured lawns rather than raw pale sandy soil.
- **medium** [ouchy] Directly below the Beau-Rivage Palace, the formal lakefront garden remains a heavily blurred low-resolution aerial orthophoto smeared over lumpy terrain, and the octagonal drum beneath the copper dome is blank flat cream plaster. — Chemin de Beau-Rivage (-295, 670)
  image: reports/visual-qa/w12/ouchy/v17-w11-17-beaurivage-garden.png
  fix: Replace the blurred formal-garden orthophoto with modeled stone terrace walls, crisp gravel paths, and manicured lawn beds, and add pilasters or clerestory windows to the rotunda drum.

## walls

- **high** [ouchy] Large crinkled stone-block and green-turf terrain pyramids still burst out across retaining walls and sloped building faces on Avenue de l'Élysée (p027-right, f01, v01b-right), Château de Denantou (v01, p099-right), the Beau-Rivage terrace slope (p090-left), and residential footpaths (p018, v01c). _(systemic, ×8)_ — Avenue de l'Élysée / Parc du Denantou / Place du Général Henri-Guisan (77.4, 501.2)
  image: reports/visual-qa/w12/ouchy/p027-unnamed-right.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-03.png
  fix: Extend terrain-conditioning cutbacks across wall corners, wall ends, sloped building bases, and the Beau-Rivage masonry embankment so grid triangles stay cleanly recessed behind wall faces.
- **high** [flon] A dramatic M-W-M-W zigzag saw-tooth retaining wall with green grass triangles bursting through every peak scars the embankment above Place de l'Europe (p076), while sharp grassy and stone terrain wedges still pierce retaining walls along Chemin de Villard (p132), Rue de la Vigie (p011), Avenue de Savoie (p114-left), and the Montbenon canyon (p147). _(systemic, ×7)_ — Place de l'Europe / Chemin de Villard / Rue de la Vigie (-296.7, -761.8)
  image: reports/visual-qa/w12/flon/p076-place-de-l-europe-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-05-zigzag-retaining-wall.png
  fix: Smooth saw-tooth wall tops and pull embankment heightfield vertices strictly behind retaining-wall front faces on Place de l'Europe (p076), Chemin de Villard (p132), Rue de la Vigie (p011), and p147.
- **high** [slopes] Sharp green grass and stone-textured sawtooth terrain pyramids still burst straight through retaining walls in Parc de Milan, along the SBB railway corridor, on Avenue des Alpes, and as a huge stone mound beside the Musée Olympique bus shelter. _(systemic, ×7)_ — (unnamed — Parc de Milan) (-857.5, 64)
  image: reports/visual-qa/w12/slopes/p066-unnamed-left.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-04-retaining-wall-spikes.png
  fix: Seal terrain triangles behind retaining-wall front faces and recess front vertices flush to wall-foot elevation across Parc de Milan (p066, p006), the SBB rail wall (p087-right), Avenue des Alpes (v-slopes-w11-04-alpes, p036), and Avenue Fantaisie (p147-right).
- **high** [flon] A razor-sharp ~4 m pointed white-stone masonry obelisk erupts right beside a Montbenon footpath next to an unguarded cliff lip overhanging a glass building (p148, x-w12-montbenon-obelisk), while other footways still trap the rider in 1 m narrow dead-end concrete canyons (p145, p147, p155) or directly against a blank curved wall (p024). _(systemic, ×6)_ — Unnamed footways (Montbenon / Port-Franc) (-568.1, -569)
  image: reports/visual-qa/w12/flon/p148-unnamed-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-09-montbenon-obelisk.png
  fix: Clip the stray pointed retaining-wall/terrain spike at p148 and add a clean guardrail along the Montbenon drop edge, and carve open or reroute footways trapped in tight dead-end wall canyons at p145, p147, p155, and p024.
- **high** [ouchy] Newly added retaining-wall top coping strips float completely detached in mid-air above the retaining wall tops on Chemin du Pont-du-Diable (p036-left, p042-left) and Avenue de l'Élysée (v01b-right, f01), leaving a continuous slit of blue sky shining underneath. _(systemic, ×4)_ — Chemin du Pont-du-Diable / Avenue de l'Élysée (460.4, 578.7)
  image: reports/visual-qa/w12/ouchy/p036-chemin-du-pont-du-diable-left.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-04.png
  fix: Compute wall-top cap/coping elevation directly from each retaining-wall segment's actual top vertex heights so the coping rests flush on the wall crest with zero vertical gap.
- **high** [stfrancois] Footways and approaches around Pont Charles-Bessières suffer severe grade-separation failures: a paved footpath slams straight into stair-stepped stone cliffs trapping a pedestrian waist-deep beneath a floating glass shelter and floating Pont-Bessières totem, a warped cobblestone-and-grass terrain wave surges across the bridge's left abutment beside a grey stone pyramid, another footpath rides an unrailed ledge dropping onto lower roofs, and a rock mound sits beside the white bridge underside on Rue Saint-Martin. _(systemic, ×4)_ — Pont Charles-Bessières (unnamed footway) (224, -725.4)
  image: reports/visual-qa/w12/stfrancois/p027-unnamed-chase.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-02-bessieres-cliff.png
  fix: Rebuild grade-separated terrain/wall transitions around Pont Charles-Bessières (224, -725; 156.6, -815.2; 126.7, -792.3): flatten the abutment cobble wave, anchor the Pont-Bessières shelter and totem strictly to the upper deck, clear footpaths and pedestrians out of retaining cliffs, and add guardrails to upper ledges.
- **high** [stfrancois] Several footways and underpasses trap riders on sheer unrailed ledges or inside sunken trenches: pedestrian way 340615588 behind Hôtel des Postes traps the rider in a 1.5 m grassy trench beside a crooked stone retaining wall and green pyramid spike, footway 330269699 runs along the razor edge of a sheer 6 m unrailed retaining-wall dropoff (and traps the chase camera 8 m overhead in the sunken trench below), and Rue Saint-Martin beneath Pont Charles-Bessières spawns the rider/camera clipped behind the bridge parapet. _(systemic, ×4)_ — Place Saint-François south (unnamed pedestrian way) (-2.1, -550.9)
  image: reports/visual-qa/w12/stfrancois/p116-unnamed-chase.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-05-sunken-trench-wall.png
  fix: Align pedestrian way 340615588 (-2.1, -550.9) and footway 330269699 (578.9, -679.8; 550.3, -695.9) with proper retaining walls, guardrails, and clear surface elevation, fix the green pyramid and crooked wall segment at (-2, -551), and avoid snapping under-bridge street teleports onto the upper Pont Charles-Bessières deck at (197.7, -762.9).
- **high** [ouchy] Directly beside the Avenue de Rhodanie sidewalk at Bellerive, the jagged sunken terrain crater (the unmodeled underpass stairwell) still plunges abruptly below the tiled plaza with stretched grey-green cliffs and broken floating concrete stairs collapsing into the pit. — Avenue de Rhodanie / Bellerive (-805, 665)
  image: reports/visual-qa/w12/ouchy/v02-w11-02-bellerive-pit.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-05.png
  fix: Either enclose the Bellerive underpass stairwell at (-815..-811, 667..669) with proper retaining walls and an underpass portal (relaxing the y < lake + 2 m portal skip here) or fill the depression flush with the plaza.
- **high** [oldtown] The Tunnel de la Barre east portal at Placette du Tunnel is sealed by a near-vertical grey terrain ramp beneath a floating trapezoidal stone flap so cars literally drive vertically straight up the wall face, while giant dark-grey shark-fin terrain spikes still flank the newly opened west portal at Place du Tunnel. — Placette du Tunnel / Place du Tunnel (Tunnel de la Barre) (199, -1259.9)
  image: reports/visual-qa/w12/oldtown/f02-placette-tunnel-east-portal.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-01-barre-tunnel-east-car.png
  fix: Apply the tunnel portal apron and open recessed bore fix to the east portal at Placette du Tunnel (x≈175..195, z≈-1261), remove the floating trapezoidal wall slab above the mouth, clamp traffic height to the flat tunnel deck, and recess terrain spikes behind the wing walls on both portals.
- **high** [slopes] SBB railway road underpasses on Avenue d'Ouchy and Chemin de Montolivet are sealed dead by solid flat dark-grey blocking walls spanning the entire tunnel opening, with jagged terrain mounds heaving through the Avenue d'Ouchy asphalt and a protruding gravel deck lip. _(systemic, ×2)_ — Avenue d'Ouchy (-97.2, -103.3)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-03.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-01-underpass-blocked.png
  fix: Remove the solid interior portal blocking walls and overhanging gravel deck lips at both the Avenue d'Ouchy (way 274137051) and Chemin de Montolivet (p090) SBB underpasses, carve flat road profiles through the portal mouths, recess abutment cones behind vertical wing walls, and relocate the Closelet bus totem off the upper railway deck.
- **high** [gare] Both portals of the Avenue William-Fraisse railway underpass are now solid flat pitch-black dead-end walls (zero barrel depth on the north portal, shallow black box on the south) with cars driving into the black wall and a tall brick-textured terrain spike remaining beside the south portal. — Avenue William-Fraisse (-536, -358)
  image: reports/visual-qa/w12/gare/verify/w11_04-v02b-fraisse-north-cu18.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-06-fraisse-black-portal-wall.png
  fix: Give the Avenue William-Fraisse underpass a continuous enclosed lit tunnel barrel beneath the SBB rail deck (decoupling the track ballast height from the tunnel void so sleepers stay above the ceiling) and clear the terrain spike beside the south portal.
- **high** [gare] Along the Promenade Derrière-Bourg overlook footpath, the left terrace edge drops off sheerly with jagged broken retaining-wall wedges, distorted brick triangles, a protruding concrete slab, and no safety railing. — Promenade Derrière-Bourg (252, -528.3)
  image: reports/visual-qa/w12/gare/p030-unnamed-chase.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-15-terrace-broken-edge.png
  fix: Clean up the retaining-wall cap and terrain seam along the Promenade Derrière-Bourg terrace rim and add a continuous safety railing along the drop-off.
- **medium** [gare] Cobblestone plaza paving still climbs vertically up the steep ~45-degree hillside embankment beside Plateforme 10 (p085, p094), and isolated standalone concrete retaining-wall blocks sit randomly in the middle of green grass lawns (p102-left, p066-right). — Avenue William-Fraisse (-605.2, -421)
  image: reports/visual-qa/w12/gare/p085-avenue-william-fraisse-chase.png
  fix: Clamp cobblestone paving strictly to walkable slope grades (using retaining walls or grass banks on steep slopes) and drop orphan zero-earth retaining wall blocks sitting inside lawns.
- **medium** [flon] Although the Voie du Chariot sunken stairwell now has a curved concrete guard parapet and clean back wall, a bright floating orange strip still hangs off the left rim, a jagged concrete wedge sticks out of the right parapet end, and pedestrians still walk across the lower crater floor. — Voie du Chariot (-408.5, -767)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-03-v-flon-w10-01-x24-p034-sinkhole-closeup.png
  fix: Remove the stray floating orange strip on the stairwell rim, trim the jagged right-hand parapet end cleanly, and restrict pedestrian walking paths to the upper plaza and stair treads.
- **medium** [ouchy] A flat white void ground plane and a thin green terrain sliver piercing the black railing remain beside the rear corner of the Avenue des Oscherins retaining wall. — Avenue des Oscherins (-372.4, 733.8)
  image: reports/visual-qa/w12/ouchy/v14-w11-14-oscherins-slab.png
  fix: Close the exposed white void plane beside the Avenue des Oscherins retaining wall corner and clip stray embankment terrain slivers behind the wall face.

## trees

- **high** [ouchy] Although grates are gone from bright sunlit lawns like Jetée d'Osches, circular cast-iron tree grates still spawn across dark/shaded park grass and turf verges along Quai d'Ouchy park paths (p117, p123, p128, v04), Quai de Belgique (p093-right), and Avenue Edouard-Rod (p000-left) where canopy shadows fool the orthophoto green classifier. _(systemic, ×8)_ — Parc du Denantou / Quai d'Ouchy / Quai de Belgique (574.9, 958.8)
  image: reports/visual-qa/w12/ouchy/p117-unnamed-chase.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-13.png
  fix: Require an explicit rendered paved-surface polygon (plaza/sidewalk/square mesh) beneath the entire grate disc rather than falling back to 'paved' when shaded orthophoto pixels fail the green-color test.
- **high** [gare] A mature tree trunk grows straight through the blue shopfront awning of 'Le Sémaphore' on Avenue d'Ouchy, while other trees remain inside the Rue de la Grotte asphalt junction (v09b), inside an asphalt courtyard on Avenue de Florimont (p147-left), fused with a streetlight pole (p056), and directly in the narrow sidewalk (p144). _(systemic, ×5)_ — Avenue d'Ouchy (-56.8, -210)
  image: reports/visual-qa/w12/gare/p111-avenue-d-ouchy-left.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-14-tree-through-awning.png
  fix: Enforce minimum clearance between tree trunks and building facades/awnings (>= 2.0 m), utility poles (>= 1.0 m), asphalt junctions, and narrow footways.
- **high** [ouchy] While low conifer branches over footpaths are now cleared, large tree trunks still stand directly on narrow gravel footpaths (p049, v04b) and concrete sidewalks (p035, p036), and a trunk still pierces straight through the wooden shed roof eaves on Chemin de Roseneck (v04d). _(systemic, ×5)_ — Parc du Denantou / Chemin de la Vuachère / Chemin de Roseneck (164.5, 723)
  image: reports/visual-qa/w12/ouchy/p049-unnamed-chase.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-14.png
  fix: Enforce at least 1.5 m trunk clearance from all footpath/sidewalk centerlines (including gravel park paths) and building/shed roof overhangs.
- **high** [ouchy] The large tilted open-sided canopy slab in Parc Olympique still hovers over slender dark columns with five full-sized park tree trunks piercing straight up through its flat white roof soffit and slab. _(systemic, ×3)_ — Parc Olympique (-125.6, 680.9)
  image: reports/visual-qa/w12/ouchy/p057-unnamed-left.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-06.png
  fix: Include open canopy/Flugdach/building=roof polygons in the tree-exclusion mask so trees cannot spawn inside or punch through overhead canopies.
- **medium** [ouchy] Interior twigs in broadleaf leaf cards still show bright purple/violet color (p144-right, f04), hedges expose dark untextured ovoid blob cores beneath sparse leaves (p144-right, p030-right, p057-right), and promenade plane-tree trunks remain thick untapered cylinders (v26b-right). _(systemic, ×12)_ — Sentier des Rives du Lac / Chemin du Pont-du-Diable / Quai de Belgique (663.3, 1044.3)
  image: reports/visual-qa/w12/ouchy/p144-sentier-des-rives-du-lac-right.png
  fix: Correct the purple/violet twig color in the broadleaf foliage atlas to brown-grey wood, give hedge cores mottled foliage-green shading with higher outer leaf density, and add trunk taper and root flare.
- **medium** [oldtown] Close-up tree limbs still show straight spear-like tapered cones and hard alpha foliage cutouts on footpaths and squares. _(systemic, ×6)_ — Unnamed footway near Chemin du Calvaire (442.3, -1268.5)
  image: reports/visual-qa/w12/oldtown/w11-25-tree-limbs.png
  fix: Smooth multi-segment organic branch curves and soften alpha cutouts on close-up foliage.
- **medium** [slopes] While metal tree grates are cleared from grass lawns, a few circular grates still straddle paving/grass edges, a thick trunk and grate encroach on a footpath, and circular gravel rings hover slightly on the sloping Crêt de Montriond esplanade. _(systemic, ×4)_ — Avenue des Acacias (-183.8, 83.5)
  image: reports/visual-qa/w12/slopes/p049-avenue-des-acacias-chase.png
  fix: Check a full 1.0 m radius around each trunk for paving before placing a grate (p049, p091), offset large trunks >= 1.2 m from footpath centerlines (p119), and conform gravel tree-pit rings to local terrain slope (p063).
- **medium** [stfrancois] While Mon-Repos trees no longer poke through retaining walls, isolated detached floating green foliage tufts hover in mid-air beside tree crowns on footways near Mon-Repos, and a dark inner core still peeks slightly through the Rue Mathurin-Cordier hedge. _(systemic, ×3)_ — Parc de Mon-Repos / Avenue du Tribunal-Fédéral (578.9, -679.8)
  image: reports/visual-qa/w12/stfrancois/p062-unnamed-chase.png
  fix: Cull orphaned outlier foliage cards when narrowing tree crowns near facades/walls, and tighten leaf coverage or shrink the inner hedge core on Rue Mathurin-Cordier.
- **low** [flon] Although floating sky leaf strips and tree grates on grass are gone, several Montbenon/Chauderon conifers still read as slightly stacked flat horizontal discs (p007, p111-left), and a stray pale grey footway strip cuts diagonally across the new terracotta paving of Terrasse Jean-Monnet (v-flon-w11-32). — Pont Chauderon / Terrasse Jean-Monnet (-814.4, -811.6)
  image: reports/visual-qa/w12/flon/p007-pont-chauderon-chase.png
  fix: Give conifer crowns slightly more varied organic branch volume and suppress the underlying generic footway ribbon over the hero Terrasse Jean-Monnet deck.

## hero-buildings

- **high** [flon] A giant curved grey concrete passage shell (way 363725083) pokes ~3 m up through the new Terrasse Jean-Monnet terracotta deck blocking its southeast corner, an ~8 m gap is missing its parapet railing at p047 over a 15 m sheer drop, the jagged roadside trench with a sideways hydrant remains along Rue du Grand-Pont (p043), and a diagonal ramp still slices the lower storefront windows (p054-left). — Terrasse Jean-Monnet (-339.1, -859.8)
  image: reports/visual-qa/w12/flon/p048-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w12/flon/crops/flon-w12-03-terrasse-monolith.png
  fix: Clamp the covered passage shell ceiling of ramp 363725083 strictly below the Terrasse Jean-Monnet deck elevation (493.5 m), close the missing ~8 m parapet railing gap at p047, add a clean retaining wall along the Route Hélène-Monastier trench beside Rue du Grand-Pont, and separate the ramp from the lower arched façade.
- **high** [oldtown] The rider and bicycle clip deeply into the Esplanade du Château stone parapet wall (and scrape directly inside building walls on Place Marc-Louis-Arlaud). _(systemic, ×3)_ — Esplanade du Château (106.9, -1172.7)
  image: reports/visual-qa/w12/oldtown/p044-esplanade-du-chateau-chase.png · crop: reports/visual-qa/w12/oldtown/crops/oldtown-w12-05-rider-parapet-clip.png
  fix: Inset Esplanade du Château footway centerlines >= 1.2 m from the hero stone parapet wall, flatten the gravel edge strip against the wall base, and enforce lateral collider push-out on teleport.
- **high** [gare] Although Gare de Lausanne's west-wing roof hole is fixed and corridor chase views are enclosed, stepping 1.4 m sideways at p084-left still puts the camera inside the hollow single-sided exterior shell showing floating window bars and a floating roof block against blue sky, and a small blue-sky triangle hole remains at the east-wing eave corner (cu15). — Place de la Gare (-289.7, -310.3)
  image: reports/visual-qa/w12/gare/verify/w11_02_ex-p084-unnamed-left.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-13-gare-hollow-kerb-view.png
  fix: Make Gare de Lausanne's exterior facade walls double-sided (or seal the gap between corridor walls and the exterior facade) so cameras near passages never see back-face-culled sky voids, and close the small triangular roof-eave hole on the north-east wing corner.
- **medium** [flon] Chapelle de Guillaume Tell still renders as a boxy yellow timber-sided shed instead of pale Vaudois freestone masonry, and a long low concrete wall lined with residential apartment windows and shutters protrudes across the Esplanade de Montbenon lawn in front of the Casino (p120-left). — Esplanade de Montbenon (-688.5, -724.3)
  image: reports/visual-qa/w12/flon/p110-allee-ernest-ansermet-chase.png
  fix: Re-clad Chapelle de Guillaume Tell in pale cut freestone masonry with its real pitched roof proportions, and replace the residential-shuttered low bar wall on Esplanade de Montbenon with a proper park terrace balustrade/retaining wall.
- **medium** [ouchy] Although the tree clipping into the Musée Olympique marble colonnade is now fixed, the museum's entrance glass curtain wall still renders as flat opaque matte navy panels without reflections or interior depth (v12c), and the Parc Olympique slope below still shows a large blurred swirled bare orthophoto patch (v12b). — Parc Olympique / Musée Olympique (-6.6, 635.1)
  image: reports/visual-qa/w12/ouchy/v12c-w11-12-p057.png
  fix: Give the Musée Olympique curtain wall reflective low-roughness glazing with subtle interior lobby depth, and replace the blurred slope orthophoto with modeled grass lawns and terraced paths.
- **medium** [oldtown] Although the 'TOUR DU BE...' shop sign and storefront on Cathédrale de Lausanne are now fixed, the cathedral's nave and aisle roofs still render in bright flat untextured orange instead of weathered dark grey-brown slate/tile. — Place de la Cathédrale (25, -905)
  image: reports/visual-qa/w12/oldtown/w11-06c-cathedrale-west.png
  fix: Replace the bright flat orange roof material on the Cathédrale de Lausanne hero model with textured weathered dark grey-brown slate/terracotta tiles matching real photos of Lausanne Cathedral.
- **medium** [oldtown] Although Palais de Rumine's front perron staircase is now completely free of z-fighting stripes, both Vaud coat-of-arms shields flanking the portal still read 'LIBERTE ET ATRIE' (missing 'P'), and the left wing hipped roof dome remains flat untextured orange. — Place de la Riponne (Palais de Rumine) (-42, -1058)
  image: reports/visual-qa/w12/oldtown/w11-12c-rumine-portico.png
  fix: Correct the Vaud shield canvas/texture typography to 'LIBERTE ET PATRIE' and give the Palais de Rumine left wing dome a textured weathered slate/patina copper roof material.
- **low** [stfrancois] Minor hero-building seams remain on Place Saint-François: Église Saint-François still has an abrupt stepping red-tile side-chapel eave lip, and a small round dark shadow/AO blotch remains on the lower-left NW stone corner of Hôtel des Postes. — Place Saint-François (-52, -622)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-24.png
  fix: Miter/weld the side-chapel roof eaves on Église Saint-François and remove the stray circular AO/shadow decal on the NW corner of Hôtel des Postes.
- **low** [oldtown] Lady Justice atop Fontaine de la Justice and its red flower ring remain blocky geometric primitives, and a grey cobblestone wedge still protrudes at the downhill edge of the octagonal stone base. — Place de la Palud (-48.8, -843.3)
  image: reports/visual-qa/w12/oldtown/w11-27-fountain.png
  fix: Replace Lady Justice with a sculpted detailed figure, soften the flower bed geometry, and embed the octagonal basin cleanly into the sloped cobblestones without a protruding flap.

## props

- **high** [slopes] The Musée Olympique bus shelter sits buried in a steep grass-and-asphalt berm slicing straight through its floor, wooden bench, and milky glass back panel, while TL bus stop totems at Jurigoz and Métairie still visibly lean ~8–12 degrees off-vertical. _(systemic, ×4)_ — Avenue Fantaisie (89.5, 487.4)
  image: reports/visual-qa/w12/slopes/custom/c08-p147-musee-olympique-shelter.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-13-shelter-in-berm.png
  fix: Level a flat concrete pad beneath every bus shelter footprint so terrain never penetrates the bench or glazing, orient all TL bus stop totems strictly world-vertical, and replace milky opaque shelter glass with clearer subtly reflective glazing.
- **high** [slopes] A traffic signal pole stands flush inside the footpath edge with its yellow/black signal head clipping straight into the corner of the adjacent cream building wall. — (unnamed — Croix d'Ouchy / Avenue d'Ouchy) (-378.7, 272)
  image: reports/visual-qa/w12/slopes/custom/c07-p111-signal-in-wall.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-12-signal-in-wall.png
  fix: Offset traffic-signal poles onto the outer kerb edge of the sidewalk with at least 0.6 m clearance from building footprints.
- **medium** [flon] Duplicate white Lausanne-Flon bus totems still sit on the road edge and flush against the bus shelter at Place de l'Europe (p056), a transit totem still stands inside the yellow zigzag bus lane at Place Bel-Air (p048-left), and parked bicycles still sit on green grass (p020). _(systemic, ×4)_ — Place de l'Europe / Place Bel-Air (-225.4, -686.2)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-20-v-flon-w10-20-p056-place-de-l-europe-chase.png
  fix: Deduplicate closely spaced transit totems, exclude totems from carriageways and yellow bus bays, and restrict bicycle racks to paved sidewalks.
- **medium** [oldtown] Park benches still hover with downhill legs floating in mid-air above sloped pavements or perch tilted on steep embankments beside Château Saint-Maire. _(systemic, ×4)_ — Place de la Cathédrale / Escaliers du Marché (26.7, -874.5)
  image: reports/visual-qa/w12/oldtown/w11-20-floating-bench.png
  fix: Extend bench legs downward into sloped terrain or add a level stone plinth beneath benches on inclines, and exclude steep banks like Rue de la Barre.
- **medium** [stfrancois] Distant trolleybus overhead catenary wires still break up from sub-pixel thickness culling along Avenue Benjamin-Constant, leaving isolated hanger crossbars floating in the sky. _(systemic, ×4)_ — Avenue Benjamin-Constant (259.4, -555.4)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-22.png
  fix: Clamp catenary wire rendering to a minimum screen-space thickness with smooth distance fade so wires stay continuous between crossbars.
- **medium** [ouchy] Overhead trolleybus catenary span wires still terminate abruptly in mid-air without wall rosettes or poles on Avenue d'Ouchy (v24-right), and the Tour Haldimand bus shelter on Avenue du Général Guisan sits directly on green grass without a paved sidewalk pad (p111-right). _(systemic, ×2)_ — Avenue d'Ouchy / Avenue du Général Guisan (-513.2, 778.1)
  image: reports/visual-qa/w12/ouchy/v24-w11-24-catenary-right.png
  fix: Anchor trolleybus catenary span wires to building wall rosettes or poles, and place paved concrete pads beneath roadside bus shelters.
- **medium** [oldtown] A café table with a seated patron, two chairs, and a wooden park bench sit directly in the open sloped asphalt lane of Rue du Clos-de-Bulle against a blank grey windowless wall. — Rue du Clos-de-Bulle (-282.4, -1079.8)
  image: reports/visual-qa/w12/oldtown/p055-rue-du-clos-de-bulle-chase.png
  fix: Restrict café seating clusters and benches to level sidewalk/plaza paving beside active shopfront doors rather than bare sloped asphalt lanes next to windowless walls.
- **medium** [slopes] A black overhead trolleybus wire still terminates abruptly in empty mid-air against the blue sky above Avenue Charles Ferdinand Ramuz. — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-24.png
  fix: Cull dangling trolleybus span/pull-off wire segments that lack a valid pole or facade anchor endpoint.
- **medium** [stfrancois] Although the Hôtel des Postes west terrace is now walkable so pedestrians and the rider stand cleanly on top, a black wall lantern along the terrace facade still sits buried at ankle height directly on the stone deck. — Place Saint-François (Hôtel des Postes west terrace) (-93.8, -563.7)
  image: reports/visual-qa/w12/stfrancois/verify/ex-w11-09-poste-corner.png
  fix: Sample the Hôtel des Postes hero terrace deck elevation when computing wall-mounted lantern heights so lanterns mount ~2.8–3.2 m above the walkable terrace instead of base terrain.

## grass

- **high** [stfrancois] Although the Place Saint-François green oval turf strip is completely fixed, green grass strips and triangles still bleed straight across the left asphalt travel lane of Rue Mathurin-Cordier, across paved sidewalks on Avenue Mon-Repos and Avenue du Tribunal-Fédéral, and along the unrailed edge of the Mon-Repos park footway. _(systemic, ×5)_ — Rue Mathurin-Cordier (607.7, -807.8)
  image: reports/visual-qa/w12/stfrancois/p048-rue-mathurin-cordier-chase.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-14-mathurin-grass-in-road.png
  fix: Strictly mask grass/lawn overlays and terrain green splats outside all road carriageways, sidewalks, and paved park footways with an inward buffer—especially on Rue Mathurin-Cordier (607.7, -807.8), Avenue du Tribunal-Fédéral (322.5, -596.6), and Mon-Repos footway (484.5, -575.1).
- **high** [stfrancois] Along Avenue de Béthusy, a smooth flat-green sports-pitch polygon with white boundary lines detaches from the sloped hillside on its right side, opening a large dark triangular gap underneath the floating green turf skin, while nearby footway 330271569 is completely buried under grass with no paving. _(systemic, ×2)_ — Avenue de Béthusy (678.1, -756.2)
  image: reports/visual-qa/w12/stfrancois/closeup/cu07-p051-lawn-gap.png · crop: reports/visual-qa/w12/stfrancois/crops/stfrancois-w12-12-bethusy-lawn-gap.png
  fix: Conform the Avenue de Béthusy sports-pitch/turf mesh at (678, -756) tightly to the underlying terrain heightfield (and add surface grass texture), and pave or clear grass off footway 330271569 at (600.7, -656.6).
- **medium** [flon] Esplanade de Montbenon park paths still meet bright green grass along a knife-sharp straight line with no granite edging or gravel fade, while bright green grass bleeds directly across paved sidewalks and plazas (p022, p099, p159-right). _(systemic, ×6)_ — Allée Ernest-Ansermet / Montbenon (-513.7, -663.2)
  image: reports/visual-qa/w12/flon/p097-allee-ernest-ansermet-chase.png
  fix: Add low granite edging or feathered gravel borders along park footpaths on Montbenon and strictly mask grass colour and blades out of paved street and plaza polygons.
- **medium** [slopes] Roadside shrubs and hedges still expose dark charcoal solid inner core spheres through sparse leaf cards, and full-size trees still grow straight out of bare paved asphalt with no pits. _(systemic, ×6)_ — Chemin du Trabandan (691.8, -71)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-17.png
  fix: Replace or mask the dark solid inner shrub core sphere with denser foliage volume/cards (Trabandan, p042-left, p056, p091), and add tree pits or exclude trees from bare paved asphalt plazas/lanes (p115, p048-left, p015-left).
- **low** [gare] Roadside hedges still expose dark grey/black inner core patches through sparse outer foliage cards. _(systemic, ×4)_ — Avenue de la Gare (64.2, -362.9)
  image: reports/visual-qa/w12/gare/verify/w11_26-v21-hedges-p054.png
  fix: Increase outer leaf-card coverage and tint the inner hedge core deep shadowed foliage green so bare dark grey blobs never show through.
- **low** [ouchy] Park lawn borders meeting gravel and concrete plazas still show coarse polygonal zigzags (v30-left, p126-right), and a lumpy grey terrain mound still bulges between buildings on Rue du Lac (p069). _(systemic, ×3)_ — Quai de Belgique / Quai d'Ouchy / Rue du Lac (-352.4, 806.3)
  image: reports/visual-qa/w12/ouchy/v30-w11-30-lawn-border-left.png
  fix: Smooth or edge lawn-to-gravel park borders with low stone kerbs and smooth the terrain mound between buildings on Rue du Lac.

## traffic

- **high** [slopes] AI traffic vehicles still drive straight through the stationary cyclist (rider's helmet sticking through the car roof on Avenue des Alpes), clip directly through other cars on Avenue d'Ouchy, cut diagonally across curbs/sidewalks on Avenue Juste-Olivier, and tilt ~35 degrees up the Passage des Saugettes underpass bank. _(systemic, ×5)_ — Avenue des Alpes (313.1, -34.9)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-05.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-03-car-through-rider.png
  fix: Enforce player-obstacle braking from all approach angles regardless of camera mode, add vehicle-to-vehicle intersection collision yielding (Avenue d'Ouchy / p111), clamp turning splines strictly inside road carriageways at Juste-Olivier, and keep traffic off the Saugettes underpass side slope.
- **medium** [gare] Car oval wing mirrors still float completely detached from the doors with no mounting stalks, even though windshields and side glass now show convincing reflections and interior seats. _(systemic, ×30)_ — Boulevard de Grancy (-402.9, -155.8)
  image: reports/visual-qa/w12/gare/verify/cu14-car-front-windshield.png
  fix: Add short mounting stalks connecting each side mirror housing cleanly to the front door / A-pillar corner.
- **medium** [slopes] Vehicle front grilles still render as flat opaque black rectangles or blurry smudge-like dark gradients up close, and car windshields and rear windows remain flat opaque dark surfaces with no interior depth. _(systemic, ×30)_ — Avenue d'Ouchy (-216.7, 21.7)
  image: reports/visual-qa/w12/slopes/custom/c12-rider-pedalling.png
  fix: Replace flat/blurry grille patches with crisp horizontal slat/mesh grille textures and add glossy reflection plus subtle cabin silhouette depth to vehicle glass.
- **medium** [ouchy] Although front Swiss license plates now render reliably across cars, vehicles still display flat unreflective dark-grey rear windshields, protruding glowing matte-red taillight bars (v00-rider-front, v20, f01), and featureless blank cargo-van rears (v04d, v09). _(systemic, ×15)_ — Place du Port / Avenue Général Guisan / Chemin de Roseneck (-440, 797)
  image: reports/visual-qa/w12/ouchy/v00-rider-front.png
  fix: Add environment reflection to rear glass, flush-fit multi-tone taillight lenses, clean up C-pillar mesh creases, and add rear door seams and glass detail to cargo vans.
- **medium** [oldtown] Although cars parked on steep grassy banks are now removed, delivery vans and several parked hatchbacks still render as blocky shapes with opaque pitch-black windshields. _(systemic, ×5)_ — Rue Mercerie (141, -852)
  image: reports/visual-qa/w12/oldtown/p109-rue-mercerie-chase.png
  fix: Give parked vans and hatchbacks reflective tinted glazing with subtle interior depth instead of flat opaque black windows.
- **medium** [stfrancois] Station-wagon/minivan traffic vehicles still have overly pinched, flat-backed boxy rear bodywork. _(systemic, ×4)_ — Rue Marterey (321.3, -680.4)
  image: reports/visual-qa/w12/stfrancois/p082-rue-marterey-chase.png
  fix: Soften and widen the rear pillar, roof slope, and tailgate proportions of the station-wagon/minivan procedural car model.
- **medium** [flon] While car windshields now have subtle reflection and interior depth, the white estate-wagon mesh still has a bulbous lumpy rear tailgate and floating side mirrors, and turns diagonally across the right lane with its rear wheels sunk into the slope. _(systemic, ×3)_ — Rue du Grand-Pont (-167, -653.7)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-12-v-flon-w10-11-p052-rue-du-grand-pont-chase.png
  fix: Rework the estate-wagon rear hatch geometry, attach side-mirror stalks flush to the doors, and ground turning vehicles evenly across sloped junction approaches.
- **medium** [flon] Although asphalt paving was added under part of the Brasserie de Montbenon OSM car park, the rear halves of the entire right-hand row of ~9 parked cars still rest directly on green park grass with no kerb. — Esplanade de Montbenon / Allée Ernest-Ansermet (-680, -718)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-15-v-montbenon-carpark-close.png
  fix: Pull the right-hand parked-car row forward onto the drawn asphalt polygon (or widen the asphalt car-park apron with a low kerb) so all four wheels of every car rest on paved ground.

## signs

- **high** [gare] A black rectangular blade sign ('Sushizen Grancy') floats ~3 m high in completely empty blue sky above the 1-story restaurant roof with no wall, bracket, or pole anywhere behind it. — Rue du Simplon (-332.2, -150.7)
  image: reports/visual-qa/w12/gare/p141-rue-du-simplon-right.png · crop: reports/visual-qa/w12/gare/crops/gare-w12-08-sushizen-sky-sign.png
  fix: Clamp blade-sign mounting elevation strictly below the local building facade's roof height (and verify a solid wall exists at the anchor point) before spawning projecting blade signs.
- **medium** [oldtown] Shop fascia lettering still intersects black window arch hoops (FLEURISTE LE MIMOSA, LA FERME VAUDOISE, LOZ BRODY'S SHOP), overhangs building corners into thin air (Comptoir des 3 Places), splits with gaps (Cave du Chaudron), or straddles facade fascia bands (BERSHKA), while florist interiors remain blocky Lego-like colored cubes. _(systemic, ×12)_ — Place de la Palud (-95, -876.9)
  image: reports/visual-qa/w12/oldtown/w11-18-palud-shops.png
  fix: Suppress procedural facade shop arches where a shopfront panel/sign is mounted, clamp sign widths strictly to facade bounds, fix split letter runs, and replace blocky florist cube stacks.
- **medium** [flon] Shop fascia lettering (POMPES FUNÈBRES, Punk Bar, MY SANDWICH, BeYouty Salon, animshop, LAUSANNE PALACE) still clips directly across procedural black arch mullions, and Candies on Rue du Grand-Pont (p052, p062) still displays hanging clothing racks inside. _(systemic, ×6)_ — Place de l'Europe / Rue Adrien-Pichard / Rue du Grand-Pont (-309.7, -716.6)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-25-v-flon-w10-25-p060-right.png
  fix: Suppress procedural Belle Époque shop arches where shopfront panels and fascia signs are mounted (or raise fascia text onto an unobstructed transom band), and filter clothing-rack interiors out of non-apparel shops like Candies.
- **medium** [stfrancois] Vertical pole-mounted roadside signs at the east end of Grand-Pont still render with broken placeholder faces—a cream vertical rounded rectangle with a thick kinked black vertical bar. _(systemic, ×3)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-20.png
  fix: Fix the road-sign texture atlas mapping on traffic/props sign posts at Grand-Pont east so valid Swiss VSS traffic sign graphics appear instead of placeholder bars.
- **medium** [slopes] Pedestrian signal heads on Avenue de Montchoisi still face vehicle traffic instead of perpendicular across the yellow zebra crossing, and the white stop bar is still missing on the right approach lane. — Avenue de Montchoisi (124.9, 274.5)
  image: reports/visual-qa/w12/slopes/verify/v-slopes-w11-23.png
  fix: Rotate pedestrian signal heads 90 degrees so they face across the crosswalk and paint white stop bars across both approach lanes.
- **low** [stfrancois] While LA DURÉE, BG café, and Avenue du Tribunal-Fédéral parked bikes no longer collide, minor shop-sign placement issues remain: 'Allegoria Ins...' is partially occluded behind a protruding glass storefront on Rue Étraz, 'COUP DE CHAPEAU' is clipped by a tree trunk/awning on Avenue Benjamin-Constant, and 'BG café' floats unusually high above a first-floor window. _(systemic, ×3)_ — Rue Étraz (402.1, -556.1)
  image: reports/visual-qa/w12/stfrancois/p126-rue-etraz-left.png
  fix: Mount wall fascia signs proud of protruding storefront bays and clamp sign height inside the ground-floor transom rather than above first-floor windows.
- **low** [ouchy] The blue 'P' icon texture on the side of the beige roadside parking meter at Quai d'Ouchy is still horizontally mirrored ('q'). _(systemic, ×1)_ — Quai d'Ouchy (379.8, 943)
  image: reports/visual-qa/w12/ouchy/v28-w11-28-parking-meter.png
  fix: Flip the horizontal UV mapping on the parking-meter side panel so the blue 'P' icon reads correctly.

## docks

- **high** [ouchy] Lakefront shoreline edges still break down at several spots: the Tour Haldimand promenade ends in coarse sawtooth grass wedges over a bare cream slab with no lakeside wall (f06, p125), Beau-Rivage quay-tip steps sawtooth into the coping (v11, p089), Cap de Vaudaire ends at a pale sandbar mound (v11b), and Sentier des Rives du Lac shows a jagged U-shaped concrete spur with a cutaway water gap (p144-left). _(systemic, ×5)_ — Quai d'Ouchy (Tour Haldimand) / Quai de Belgique / Cap de Vaudaire / Sentier des Rives du Lac (330.3, 950.6)
  image: reports/visual-qa/w12/ouchy/f06-p125-shore-cliff.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-11.png
  fix: Extend proper lakeside masonry quay walls cleanly along the Tour Haldimand terrace, rebuild the Beau-Rivage quay-tip steps flush with the coping, pave the Cap de Vaudaire tip, and clean up the jagged shoreline dock cutout at Sentier des Rives du Lac.
- **medium** [ouchy] Repeating green triangular terrain teeth still poke through the concrete harbor basin wall near the CGN pier (v18-right), and an extra grey parapet block still sits awkwardly atop the stone quay coping (v18b). _(systemic, ×2)_ — Débarcadère d'Ouchy (-521.7, 1001.4)
  image: reports/visual-qa/w12/ouchy/v18-w11-18-19-cgn-right.png
  fix: Recess terrain vertices cleanly behind harbor basin quay walls so grass triangles cannot poke through, and remove the duplicate grey parapet block on the Débarcadère wall.
- **low** [ouchy] Lakeside concrete parapet walls on Cap de Vaudaire (v29) and Jetée d'Osches (p138) still terminate in abrupt stark rectangular blocks beside narrow bright-green verge strips. _(systemic, ×2)_ — Cap de Vaudaire / Jetée d'Osches (-402.8, 998.1)
  image: reports/visual-qa/w12/ouchy/v29-w11-29-cap-vaudaire.png
  fix: Terminate lakeside parapet walls with tapered stone end piers flush with promenade paving.

## boats

- **high** [ouchy] Moored sailboats and cabin cruisers along Quai de la Nautique (p136, p137) and Jetée d'Osches (v06) still directly intersect neighboring boat hulls with forestays stabbing into the quay wall, and the offshore breakwater beyond Jetée d'Osches (v13, p135-right) remains a smooth pale-beige sandbar blob. _(systemic, ×5)_ — Quai de la Nautique / Jetée d'Osches (-776.4, 927.4)
  image: reports/visual-qa/w12/ouchy/p136-quai-de-la-nautique-chase.png · crop: reports/visual-qa/w12/ouchy/crops/ouchy-w12-12.png
  fix: Enforce minimum boat-to-boat hull spacing and at least 1.5 m berth clearance from quay walls, and replace the smooth offshore breakwater mound with angular riprap stone armor and a harbor beacon.
- **medium** [ouchy] All arched saloon and wheelhouse windows along the CGN Belle Époque paddle steamer remain completely flat, opaque pitch-black voids with no sky reflection or warm interior depth. — Débarcadère d'Ouchy (-521.7, 1001.4)
  image: reports/visual-qa/w12/ouchy/v18-w11-18-19-cgn-right.png
  fix: Apply a low-roughness reflective glass material with subtle warm interior backing to the CGN paddle steamer's saloon and wheelhouse windows.

## rail

- **high** [slopes] While the Avenue Juste-Olivier road bridge itself is clear, an SBB steel lattice catenary mast and overhead truss girder still punch straight through the adjacent pedestrian footbridge (way 1356399201), and the south ramp railing splits into a detached floating double-rail stub. — Avenue Juste-Olivier (167, 98.4)
  image: reports/visual-qa/w12/slopes/custom/c02-juste-olivier-footbridge-catenary.png · crop: reports/visual-qa/w12/slopes/crops/slopes-w12-05-footbridge-catenary.png
  fix: Extend the SBB catenary-gantry exclusion envelope to cover the adjacent pedestrian footbridge (1356399201) as well as the road bridge, and clean up the split double-railing stub at the south footbridge landing.

## people

- **medium** [ouchy] Although pedestrian shoulders are markedly improved, pedestrians still merge into two-headed overlapping figures on benches (v29) and crowded sidewalks (p009-left, p012-left, p081-chase, p087-chase, p096-left, v07), clip closely into the cyclist on narrow footpaths (p049), and walk onto the Cap de Vaudaire sandbar (v11b). _(systemic, ×10)_ — Cap de Vaudaire / Quai de Belgique / Quai d'Ouchy (-402.8, 998.1)
  image: reports/visual-qa/w12/ouchy/v29-w11-29-cap-vaudaire.png
  fix: Enforce strict per-slot bench occupancy, add personal-space repulsion between walking pedestrians and the player cyclist, and keep pedestrians inside paved promenade bounds.
- **medium** [oldtown] Although pedestrian shoulders are now smoothly blended with the old ball-joint notches gone, walkers still collide straight into the rider inside narrow covered passages and crowd the bike on Place de la Cathédrale. _(systemic, ×5)_ — Unnamed footway near Rue Louis-Auguste-Curtat (186.2, -832.2)
  image: reports/visual-qa/w12/oldtown/p107-unnamed-chase.png
  fix: Enforce player-avoidance steering inside narrow alleys/passages and increase lateral clearance around stopped/teleported riders.
- **medium** [flon] Pedestrians still clip straight through the wooden bench backrest slats on Rue du Grand-Pont (p057), sink waist-deep into the stairs below Bel-Air (x-w12-terrasse-monolith), and walk sideways across steep rough grassy embankments beside Place de l'Europe (x-w12-europe-tram-hedge). _(systemic, ×4)_ — Rue du Grand-Pont / Place de l'Europe (-260.8, -793.4)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-27-p057-rue-du-grand-pont-chase.png
  fix: Seat bench NPCs cleanly in front of backrests, exclude steep unpaved embankments from pedestrian nav paths, and align stair-climbing NPCs with the drawn stair mesh height.
- **medium** [gare] Pairs of pedestrians still clip directly through each other's torsos and legs on Plateforme 10, Place de la Gare, and sidewalks. _(systemic, ×4)_ — Plateforme 10 (-640, -455)
  image: reports/visual-qa/w12/gare/verify/w11_01_ex-v01b-mcba-north-facade.png
  fix: Enforce minimum pedestrian-to-pedestrian separation (~0.7 m) with lateral avoidance steering on wide plazas as well as sidewalks.
- **medium** [stfrancois] Close-up pedestrians still exhibit character-mesh and pose glitches: a foreground pedestrian holds both arms stiffly forward around nothing while his grey backpack floats detached behind his back, and his haircap leaves a stark pale boundary above a bald side head. _(systemic, ×4)_ — Passage Saint-François (-77.3, -682.9)
  image: reports/visual-qa/w12/stfrancois/verify/v-stfrancois-w11-18.png
  fix: Fix the empty raised-arm walking/idle animation pose, seat backpacks flush against pedestrian torsos, and blend haircap edges smoothly onto scalps.

## rider-bike

- **low** [flon] While the rider's elbow bend and T-shirt sleeve cuffs now look smooth and sealed, a minor stepped joint remains where the black quill stem meets the handlebars at close range. — Esplanade du Flon (-501.1, -826)
  image: reports/visual-qa/w12/flon/verify/v-flon-w11-30-v-flon-w10-29-x18-rider-hands-closeup.png
  fix: Join the black quill stem seamlessly to the handlebar clamp.
- **low** [oldtown] In side view the rear of the brown sprung saddle still protrudes slightly behind the rider's pelvis. — Place de la Palud (-52, -846)
  image: reports/visual-qa/w12/oldtown/w11-28b-rider-side.png
  fix: Shift the rider's seated hip root back ~6–8 cm onto the sprung saddle center.

## sky-light

- **medium** [oldtown] Sunlit pale plaster facades on Place Bel-Air, Place du Tunnel, and Avenue Alexandre-Vinet still blow out to glaring near-pure white, washing out window frames and mullions. _(systemic, ×7)_ — Place Bel-Air (-361.9, -898.8)
  image: reports/visual-qa/w12/oldtown/p126-place-bel-air-left.png
  fix: Cap peak albedo on pale plaster/stucco materials (<= 0.72) or soften the highlight shoulder in tone mapping so sunlit white buildings retain mullion contrast.
- **low** [stfrancois] Sunlit pale concrete terraces and sidewalks on Parc de Mon-Repos and Rue Marterey still run slightly over-bright in direct sunlight, and first-person rider forearms remain smooth and untextured. _(systemic, ×3)_ — Parc de Mon-Repos / Rue Marterey (692.9, -634.8)
  image: reports/visual-qa/w12/stfrancois/p052-unnamed-chase.png
  fix: Lower peak albedo on pale concrete paving slightly so sunlit slabs retain surface grit, and add subtle shading/texture to first-person rider forearms.

## metro

- **medium** [gare] While Place de la Gare's north plaza is cleaner after removing the lone umbrella slab and orphaned k kiosk pole, it still lacks authentic tl glass bus shelters and stop totems along the north transit frontage. — Place de la Gare (-414.1, -354.2)
  image: reports/visual-qa/w12/gare/verify/w11_03_ex-v08-place-gare-p063-left.png
  fix: Place authentic tl glass bus shelters and stop totems along the north Place de la Gare bus bays.
