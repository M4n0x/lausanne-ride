# Visual QA findings (w13)

Zones: flon (30), gare (27), oldtown (31), ouchy (38), slopes (30), stfrancois (27)

| owner | high | medium | low |
|---|---|---|---|
| buildings | 31 | 17 | 6 |
| terrain | 17 | 7 | 0 |
| roads | 14 | 17 | 2 |
| walls | 13 | 4 | 1 |
| hero-buildings | 3 | 5 | 1 |
| props | 3 | 5 | 0 |
| traffic | 3 | 2 | 0 |
| people | 2 | 5 | 1 |
| trees | 2 | 2 | 2 |
| signs | 2 | 1 | 2 |
| docks | 2 | 1 | 1 |
| rider-bike | 0 | 1 | 3 |
| grass | 0 | 2 | 1 |
| sky-light | 0 | 1 | 1 |

## buildings

- **high** [oldtown] Public footpaths and footbridges still trap riders inside solid light-beige dead-end wall boxes, inside enclosed white building shells, in V-shaped stone wall/gravel cracks, under head-height ceiling slabs, and inside narrow windowless concrete canyons. _(systemic, ×9)_ — Rue des Deux-Marchés (way 61454011) (-11.3, -1140.1)
  image: reports/visual-qa/w13/oldtown/p051-rue-des-deux-marches-chase.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-02-deadend-wall-box.png
  fix: Exclude or re-route blocked/indoor OSM footways (way 61454011 dead-end box, way 1330183715 inside building at p077, way 126611373 V-crack at p047, way 241870268 low ceiling, way 347619285 concrete canyon) and carve clean >=3 m passages where public routes cross buildings.
- **high** [stfrancois] Unresolved intersecting LOD2 building parts still produce jarring coplanar double facades on Rue Caroline (with a concrete mound burying the ground-floor doorway), giant blank charcoal/olive/brown sidewalk-encroaching boxes across Rue Caroline and Rue Saint-Pierre, and a protruding dark-grey passage/garage box slicing straight through two arched ground-floor windows on Rue Centrale. _(systemic, ×7)_ — Rue Caroline, Rue Centrale & Rue Saint-Pierre (356.3, -778.5)
  image: reports/visual-qa/w13/stfrancois/p039-rue-caroline-right.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-10-caroline-double-facade.png
  fix: Boolean-clean or priority-resolve intersecting LOD2 parts within single building footprints on Rue Caroline (356, -778), suppress blank protruding plinth boxes on sidewalks, and align the Rue Centrale passage opening at (-53.9, -742.4) between bays rather than bisecting arched windows.
- **high** [flon] Paper-thin flat roof slabs and detached roof pieces still float unsupported in mid-air: a long white roof slab cantilevers through a green shop awning above Rue du Grand-Pont south beneath a jagged floating roof sliver and detached hollow turret (p189-right), a wide grey canopy floats unsupported with a tree poking through it on Chemin de Mornex (x-w13-mornex-monolith), and the twin-turret château above Grand-Pont still has a hollow roof hole (v-flon-w12-08-ex2). _(systemic, ×6)_ — Rue du Grand-Pont / Chemin de Mornex / Place Grand-Saint-Jean (-169.2, -657)
  image: reports/visual-qa/w13/flon/p189-rue-du-grand-pont-right.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-05-floating-roofs.png
  fix: Trim or add structural supports under cantilevered/detached LOD2 roof slabs at Rue du Grand-Pont south (p189-right), Chemin de Mornex (x-w13-mornex-monolith), and p066-left, and close the open roof shells on the twin-turret château (building 992) and p189-right corner turret.
- **high** [gare] Instanced residential street doors with thick white doorframes are stamped straight across the lower halves of ground-floor office and apartment windows along multiple streets. _(systemic, ×6)_ — Chemin des Magnolias (288.2, -491)
  image: reports/visual-qa/w13/gare/p036-chemin-des-magnolias-right.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-08-doors-over-windows.png
  fix: Align instanced ground-floor street doors with bay mullions or suppress procedural ground-floor windows wherever a door instance is placed (especially on sloped facades like Chemin des Magnolias, Rue Orient-Ville, and p039).
- **high** [gare] A near-vertical leaning wall still slices diagonally into the adjacent window on Rue du Simplon with dark asphalt lapping over storefront bases, and multiple kerb/footway camera stops (p090-left, p102-left, p162-right, p109, p111-right) still spawn inside solid or hollow walls. _(systemic, ×6)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w13/gare/verify/w12_12-w11_10-v07-simplon-p081-right.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-12-simplon-skewed-wall.png
  fix: Keep LOD2 wall faces strictly vertical on Rue du Simplon (footprints 1553/1597), keep asphalt below storefront sills, and offset kerb/footway spawns clear of building and retaining walls.
- **high** [oldtown] Massive featureless tan and white cantilevered ceiling slabs still hover across the sky over Rue de la Tour, Place de la Palud, Place René Auberjonois, Place Marc-Louis-Arlaud, and Rue du Clos-de-Bulle. _(systemic, ×6)_ — Rue de la Tour (-334.1, -1037.8)
  image: reports/visual-qa/w13/oldtown/v-w11-04b-rue-de-la-tour.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-06-floating-ceiling-slab.png
  fix: Trim oversized raised-level or open roof/floor polygons overhanging public streets and plazas across Old Town (Rue de la Tour, Place de la Palud, Place René Auberjonois, Place Marc-Louis-Arlaud, Rue du Clos-de-Bulle).
- **high** [oldtown] Major historic and civic blocks — Ancien Évêché (Musée Historique de Lausanne) directly beside the Cathedral and the Place de la Riponne west block — still render as massive blank windowless concrete monoliths. _(systemic, ×6)_ — Rue Mercerie / Place de la Cathédrale (132.9, -832.1)
  image: reports/visual-qa/w13/oldtown/p123-rue-mercerie-right.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-10-ancien-eveche-monolith.png
  fix: Generate historic fenestration (windows, stone trim, portals, roofs) on civic/heritage OSM blocks like Ancien Évêché and the Place de la Riponne west block instead of blank windowless concrete shells.
- **high** [slopes] Major civic and religious structures still render as towering completely blank, windowless mottled-concrete monoliths on Avenue de Montchoisi, Chemin de Montolivet (with a stray concrete block on the bank), Chemin de Beau-Rivage, Croix d'Ouchy, and Passage des Saugettes, while the 1928 Crêt de Montriond open bandstand renders as a closed blank white dome. _(systemic, ×6)_ — Avenue de Montchoisi (301.8, 384.9)
  image: reports/visual-qa/w13/slopes/p156-avenue-de-montchoisi-left.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-11-blank-monolith-montchoisi.png
  fix: Assign appropriate church/institutional facade fenestration, stone cladding, and portal doors to large non-residential civic volumes (p156, p145, p123, v-slopes-w12-16, p021), remove the stray concrete block at v-slopes-w12-16-ex1, and open/detail the Crêt de Montriond concrete bandstand shell (p070).
- **high** [flon] While Lausanne Palace's ground-floor arches are now cleanly glazed, a giant blank grey box wall still blocks the entire ground-floor arched arcade along Rue de Genève (p042, p045, with 'BISTROT DU FLON' floating on the blank wall), and McDonald's in the Flon (p027) renders as a red sign on a completely windowless blank grey concrete wall. _(systemic, ×5)_ — Rue de Genève / Flon (-429.3, -857.6)
  image: reports/visual-qa/w13/flon/p042-rue-de-geneve-chase.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-13-geneve-box.png
  fix: Remove the protruding blank grey ground-floor occlusion box along Rue de Genève (p042, p045) so the glazed arched arcade opens to the sidewalk, and add glazed shopfront bays beneath the Flon McDonald's fascia (p027).
- **high** [gare] A massive windowless blank grey skybridge block still floats across Avenue de la Gare (with a trolleybus guy-wire ending in mid-air beneath it), jagged folded origami-like roof eaves protrude from a rounded corner on Chemin des Épinettes (p114-left), and detached floating roof slabs remain (v21), while the Boulevard de Grancy box still cantilevers awkwardly over the pink roof despite new rear piers. _(systemic, ×5)_ — Avenue de la Gare (-156, -335)
  image: reports/visual-qa/w13/gare/verify/w12_09_ex-p072-avenue-de-la-gare-left.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-13-gare-blank-skybridge.png
  fix: Detail or remove the blank windowless skybridge block over Avenue de la Gare (and anchor the dangling trolleybus wire), fix the jagged folded eave triangles on Chemin des Épinettes (p114-left), and remove orphan floating roof overhangs (v21).
- **high** [slopes] Mapped footpaths still place the cyclist directly onto unguarded elevated flat garage roof decks with sheer multi-metre drop-offs and open sky gaps beneath overhanging edges near Chemin de Beau-Rivage, east of Avenue des Alpes, and in Montchoisi. _(systemic, ×3)_ — (unnamed — Chemin de Beau-Rivage) (-237.6, 486)
  image: reports/visual-qa/w13/slopes/p169-unnamed-chase.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-06-rooftop-dropoff.png
  fix: Add perimeter parapets/railings and closed fascia skirts to elevated roof decks crossed by OSM pedestrian ways (p169, p036 / v-slopes-w12-07, v-slopes-w12-07-ex1), or exclude rooftop polygons from ground-level bike routing.
- **high** [flon] Allée Ernest-Ansermet still routes the bicycle straight into a solid blank dark-grey dead-end interior wall blocking the promenade (and forces the chase camera straight downward at adjacent p121). — Allée Ernest-Ansermet (-669.6, -704.8)
  image: reports/visual-qa/w13/flon/verify/v-flon-w12-11.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-09-ansermet-wall.png
  fix: Cut an open passage through or trim the Montbenon building alcove footprint where Allée Ernest-Ansermet crosses it so the promenade is unobstructed.
- **high** [flon] Two tall freestanding blank concrete monolith slabs jut straight out of the sloping asphalt ramp directly in front of a row of white doors (overlapping one door), surrounded by wavy uneven terrain humps and a neon-green grass sliver. — Unnamed footway (Chemin de Mornex) (-623.6, -551.2)
  image: reports/visual-qa/w13/flon/p159-unnamed-right.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-11-mornex-monoliths.png
  fix: Remove or properly integrate the stray freestanding LOD2 wall/shaft monoliths at (-628, -556) clear of the ground-floor doors, and smooth the undulating terrain/asphalt apron beneath the building base.
- **high** [oldtown] A polygonal white building on Rue du Bugnon still sprouts razor-thin triangular roof eaves jutting wildly outward into mid-air with no fascia or soffit, while a bright white rectangular slab pokes out of the dark mansard roof across the street. — Rue du Bugnon (532.3, -851.6)
  image: reports/visual-qa/w13/oldtown/v-p093-rue-du-bugnon-left.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-09-bugnon-origami-roof.png
  fix: Clip exaggerated LOD2 roof overhang triangles to <= 1 m from wall perimeters with closed soffits on the Rue du Bugnon polygonal pavilion and repair the protruding white slab in the opposite mansard roof.
- **high** [ouchy] Two colossal windowless raw-concrete bunker blocks—the left one capped with a shiny chamfered brown Mansard roof—still loom directly behind the Chemin de la Métairie retaining wall. — Chemin de la Métairie (532.6, 591.7)
  image: reports/visual-qa/w13/ouchy/v09-w12-09-concrete-block.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-11.png
  fix: Audit the OSM building tags and facade classification for the hillside structures south of Chemin de la Métairie (~524, 650) so residential/institutional walls receive windows and plaster instead of raw blank concrete.
- **high** [slopes] A long blank mustard-yellow plinth/annex wall along Avenue du Rond-Point slices diagonally across the lower half of dark-framed ground-floor windows above a jagged triangular grass-and-concrete sawtooth sidewalk. — Avenue du Rond-Point (-469, -141.9)
  image: reports/visual-qa/w13/slopes/p013-avenue-du-rond-point-chase.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-13-rondpoint-wall-windows.png
  fix: Clip ground-floor window bays cleanly above the abutting plinth wall top along Avenue du Rond-Point and smooth the triangular grass/sidewalk overlap into a clean continuous paved walkway.
- **high** [stfrancois] A tall blank cream rectangular shaft (8 m² lift/stair head of footprint 1012) still stands smack in the center of paved Mon-Repos roof-park footway 164687249, completely blocking the chase view and flanked by exposed buried car-park wall lips along the lawn border. — Parc de Mon-Repos (unnamed footway) (529.3, -577)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-04.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-07-monrepos-blocking-box.png
  fix: Ship the small-island (< 12 m²) cull rule for mostly-opened footprints in both render and collider stages to remove the protruding shaft of footprint 1012 at (526.9, -566.3) and lower buried perimeter wall lips beneath the lifted lawn.
- **high** [stfrancois] Although the Rue Centrale curved canopies gained support posts, an enormous untextured flat ceiling slab still hovers unsupported across an open interior courtyard near (221, -606), and a long rectangular beige sky beam still floats completely detached across the Rue Mercerie alley. _(systemic, ×2)_ — Rue de Bourg courtyard & Rue Mercerie (221.3, -605.8)
  image: reports/visual-qa/w13/stfrancois/verify/ex-w12-03-courtyard.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-12-courtyard-ceiling.png
  fix: Cull elevated horizontal slab undersides spanning the courtyard near (221.3, -605.8) and the hovering rectangular sky beam over Rue Mercerie near (65.3, -817.4).
- **high** [gare] A ~30 m curved white roof canopy along the east end of Place de la Gare still floats completely unsupported in mid-air at second-floor height with zero columns or posts beneath it. — Place de la Gare / Avenue de la Gare (-237.4, -328.4)
  image: reports/visual-qa/w13/gare/p085-unnamed-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-01-east-floating-canopy.png
  fix: Add ground-reaching support columns beneath the curved east Place de la Gare canopy, or drop roof-only canopies that lack posts.
- **high** [gare] A large paper-thin white slatted canopy still floats horizontally in front of the Chemin de Mornex apartment block with jagged black inverted-V bars and brick terrain pyramids bursting through it, flanked by two disconnected blank concrete slabs. — Chemin de Mornex (-640, -548.3)
  image: reports/visual-qa/w13/gare/p006-chemin-de-mornex-left.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-02-mornex-slatted-canopy-spikes.png
  fix: Remove or properly ground the floating paper-thin canopy and orphan concrete slabs along Chemin de Mornex, and push the heightfield spikes behind the lower facade.
- **high** [gare] A thick freestanding rectangular grey wall/pillar stands directly in the middle of the Passage Belle-Rose building archway, blocking the roadway, with vertical sky slits along both jambs. — Chemin des Trois-Rois / Passage Belle-Rose (439.9, -475.3)
  image: reports/visual-qa/w13/gare/p042-chemin-des-trois-rois-right.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-04-belle-rose-passage-pillar.png
  fix: Remove the stray interior wall partition blocking Passage Belle-Rose and seal the vertical side-wall seams of the passage opening.
- **high** [oldtown] A protruding maroon shopfront box slices across the lower half of its own 'BLUE TOMATO' fascia sign beside a diagonally torn/stretched building facade ribbon, two vertical dark-green poles piercing an awning, and a stray thin white vertical slab jutting into the pedestrian square. — Rue Saint-Laurent (-318.5, -988.8)
  image: reports/visual-qa/w13/oldtown/p069-rue-saint-laurent-right.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-07-st-laurent-torn-facade.png
  fix: Raise the 'BLUE TOMATO' sign above the protruding shopfront canopy (or recess the canopy flush), repair the torn/corrupted diagonal LOD2 facade triangles and stray vertical slab/poles at Rue Saint-Laurent (-318.5, -988.8).
- **high** [oldtown] A hollow grey horizontal structural concrete beam/arch floats completely disconnected in mid-air above a brown roof on Rue Pierre-Viret, with a vertical seam crack showing sky through the curved wall and a pitched roof eave piercing the adjacent glass bay. — Rue Pierre-Viret (51.3, -849.7)
  image: reports/visual-qa/w13/oldtown/p126-rue-pierre-viret-right.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-08-pierre-viret-floating-beam.png
  fix: Remove or ground the stray upper LOD2 slab/beam floating above the Rue Pierre-Viret building at (51.3, -849.7), seal the vertical seam gap in the curved concrete wall, and clip the brown eave intersecting the glass gallery.
- **high** [ouchy] A completely detached, razor-thin grey triangular roof shard hovers ~4 m up in mid-air in the blue sky above the white green-shuttered apartment building southwest of Avenue des Jordils. — Avenue des Jordils / Avenue Frédéric-César-de-La-Harpe (-569.7, 542.3)
  image: reports/visual-qa/w13/ouchy/f01-p010-sky-shard.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-03.png
  fix: Drop stray disconnected single-triangle roof fragments that float detached above a building's wall/roof envelope during LOD2 building baking.
- **high** [ouchy] Although one thin white post was added beneath the park-side rear edge (p117-unnamed-right), the massive L-shaped terracotta roof wing of building 2660 still cantilevers ~15 m across mid-air out of the white villa on Chemin Edouard-Sandoz, slicing diagonally across its upper shuttered window with foliage piercing its left edge. — Chemin Edouard-Sandoz (268, 749)
  image: reports/visual-qa/w13/ouchy/v02-w12-02-floating-wing.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-04.png
  fix: Trim or drop runaway off-footprint roof geometry on building 2660 where it slices through the villa facade, add full perimeter supports/walls if an annex belongs there, and exclude hedges/trees from its footprint.
- **high** [ouchy] Commercial shopfronts and green/blue awnings on the yellow hillside building bordering Parc Olympique remain half-buried inside a tall grassy turf embankment with no street or walkway, now capped by an oversized tall brown fascia box rising across the second floor. _(systemic, ×1)_ — Parc Olympique (unnamed park footpath) (19.2, 705.8)
  image: reports/visual-qa/w13/ouchy/v08-w12-08-buried-shopfront.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-09.png
  fix: Suppress commercial shopfront fascias, glazing, and awnings on building faces that front grass park embankments rather than a street or paved sidewalk at matching grade.
- **high** [slopes] A surreal ~3 m × 3 m, 7-storey freestanding residential apartment tower covered in shuttered bedroom windows on all four sides rises out of the Parc de Milan hillside near the playground. — (unnamed — Parc de Milan) (-714.5, -22)
  image: reports/visual-qa/w13/slopes/custom/c05-p067-skinny-tower.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-12-skinny-apartment-tower.png
  fix: Suppress residential shuttered-apartment facade generation on ultra-narrow non-residential tower footprints (< 4 m wide) in parks, or verify and fix the LOD2 height/class of this Parc de Milan structure.
- **high** [slopes] On the yellow apartment facade on Chemin Antoine-de-Chandieu, a razor-sharp diagonal triangular sliver of a ground-floor window is sliced off by an adjacent blank wall triangle. — Chemin Antoine-de-Chandieu (315.9, 181)
  image: reports/visual-qa/w13/slopes/p099-chemin-antoine-de-chandieu-right.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-14-diagonal-window-sliver.png
  fix: Merge coplanar ground-floor facade triangles on this Chemin Antoine-de-Chandieu building (or suppress partial window cutouts clipped by diagonal triangle edges).
- **high** [stfrancois] A huge 2-story dark-framed glass shopfront module stands completely detached in open pavement ~5 m proud of the GALBE corner building on Rue du Lion-d'Or with no building mass behind or above it, accompanied by a sky-floating ALEXANDER SACHS sign and diagonal phantom window reflection strip. — Rue du Lion-d'Or (130.8, -591.6)
  image: reports/visual-qa/w13/stfrancois/p112-rue-du-lion-d-or-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-02-liondor-detached-shop.png
  fix: Bind OSM shopfront modules and fascia signs strictly to an existing rendered building wall face at Rue du Lion-d'Or (120..132, -590..-604) and cull orphaned shopfront boxes whose parent LOD2 footprint/part was clipped or omitted.
- **high** [stfrancois] A giant bright-white diagonal triangular corrupted facade fan polygon still slices straight down across the ground- and first-floor storefronts of the corner building (footprint 896) on Rue Saint-Martin beneath Pont Charles-Bessières. — Rue Saint-Martin (174.2, -744.5)
  image: reports/visual-qa/w13/stfrancois/p027-rue-saint-martin-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-09-stmartin-white-wedge.png
  fix: Re-verify the west-wall plane cut of footprint 896 near (189.4, -744) in the deployed production build; the round-5 plane merge did not eliminate this diagonal white fan triangle on the live site.
- **high** [stfrancois] A curved/pinched grey metallic facade ribbon with a floating white triangular overhang lip still peels detached away from the building corner into the alley on Rue Charles-Augustin-Sainte-Beuve. — Rue Charles-Augustin-Sainte-Beuve (418.2, -714.2)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-09.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-13-peeling-ribbon.png
  fix: Resolve the concave/intersecting LOD2 corner geometry near (418.2, -714.2) on Rue Charles-Augustin-Sainte-Beuve.
- **medium** [gare] The large 6-story commercial office blocks facing Place de la Gare still read as sterile, repetitive flat beige blind grids with minimal facade depth or glazing reflection. _(systemic, ×10)_ — Place de la Gare (-340, -335)
  image: reports/visual-qa/w13/gare/verify/w12_19_ex-w11_09_ex-v17-plaza-offices-cu02.png
  fix: Add deeper window reveals, varied blind positions, richer sky reflection, and subtle facade weathering on the Place de la Gare office blocks.
- **medium** [flon] Arched ground-floor window mullions still exhibit heavy black-and-white stippled aliasing at close kerb range (x-w13-v-flon-w12-17, p024-left, p030-left), curved historic mansard roofs (Palais de Justice p099, Casino de Montbenon p132-right) still look dark-smudged and blotchy, and a Chemin de Villard house roof shows noisy speckled pinholes (p147). _(systemic, ×6)_ — Rue des Côtes-de-Montbenon / Montbenon / Chemin de Villard (-602.7, -794.1)
  image: reports/visual-qa/w13/flon/extra/x-w13-v-flon-w12-17.png
  fix: Widen the sub-pixel mullion anti-aliasing fade in the façade shader to remove stippled edge dither at kerb range, and fix UV/normal shading on curved mansard roofs and speckled roof faces.
- **medium** [ouchy] Procedural street doors still overlap adjacent ground-floor window frames across residential blocks (v19b, p006-left, p012-left, p033-left), and pale razor-thin overhanging roof triangles still protrude past villa corners on Avenue de l'Élysée (v19). _(systemic, ×6)_ — Rue du Lac / Chemin Auguste-Pidou / Avenue de l'Élysée (-642.6, 662.2)
  image: reports/visual-qa/w13/ouchy/v19b-w12-19-p075-right.png
  fix: Check procedural door X bounds against window-bay intervals so doors replace a bay instead of overlapping window frames, and darken or cap bright overhanging roof corner soffits.
- **medium** [stfrancois] While 2D wireframe arches behind shopfronts and Rue Centrale primary fascia stripes are fixed, sloped-street storefront frames like TECHNIC-HOBBY LAUSANNE still shear tilted along the grade, clothing boutiques still display flat 2D mannequins/striped racks, and an isolated bright-red horizontal fascia stripe still bands the GALBE / THE BEAUTY SUITE / SSSKIN row on Rue du Lion-d'Or. _(systemic, ×6)_ — Rue Centrale, Rue du Lion-d'Or & Avenue de Béthusy (115.3, -748.2)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-16.png
  fix: Keep rectangular OSM shopfront frames strictly plumb/vertical on sloped streets, add 3D/parallax depth to clothing boutique displays, and mute the remaining red fascia stripe on Rue du Lion-d'Or (cu09).
- **medium** [oldtown] Bright white single-pixel pinhole speckles scatter across dark brown sloped roofs in close-up views. _(systemic, ×5)_ — Rue du Bugnon / Rue Pierre-Viret (532.3, -851.6)
  image: reports/visual-qa/w13/oldtown/v-f03-bugnon-origami-roof.png
  fix: Check specular roughness clamping or procedural roof tile/normal-map mip filtering so dark pitched roofs do not sparkle with bright single-pixel pinholes.
- **medium** [ouchy] On sloped streets and alleys such as Avenue d'Ouchy (v18, v28), the alley north of Ouchy (v18b), and Chemin Auguste-Pidou (p006-right), basement and ground-floor window frames and door thresholds are still sliced diagonally by the descending pavement. _(systemic, ×5)_ — Avenue d'Ouchy / Chemin Auguste-Pidou (-517.1, 688.4)
  image: reports/visual-qa/w13/ouchy/v18-w12-18-ouchy-win-right.png
  fix: Suppress basement/ground-floor windows whose sill falls below the uphill sidewalk elevation and render a solid stone plinth/socle beneath the lowest valid window row.
- **medium** [slopes] Dark brown pitched roofs still display scattered single-pixel bright white pinhole sparkles across sunlit roof slopes (plus a dark circular shadow smudge on the Métairie roof). _(systemic, ×5)_ — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-13-ex2.png
  fix: Clamp high-frequency specular/normal-map mip peaks on dark brown roof tile shaders to eliminate white pinhole fireflies.
- **medium** [stfrancois] Building fixtures still clip, tilt, or misplace awkwardly: black metal railing posts pass straight through the flat overhanging roof slab on Rue Mercerie, awnings tilt downhill across arches on Rue de l'Ancienne-Douane and Rue du Rôtillon, and white residential doors plus sliced top-edge windows sit embedded in the blank Mon-Repos park retaining wall. _(systemic, ×5)_ — Rue Mercerie, Rue de l'Ancienne-Douane & Parc de Mon-Repos (82.7, -815.8)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-17.png
  fix: Prevent handrails from clipping lower roofs, keep awnings strictly horizontal on sloped facades, and suppress residential doors and top-edge clipped windows on the Mon-Repos retaining/car-park wall at (537.8, -555.4).
- **medium** [oldtown] Some building windows still render as flat decals with fuzzy pixelated stipple halos on stucco walls. _(systemic, ×4)_ — Place Marc-Louis-Arlaud (-143.1, -934.1)
  image: reports/visual-qa/w13/oldtown/v-w11-08b-arlaud-wall.png
  fix: Use sharp recessed frame geometry or crisp high-resolution masks for all facade windows instead of fuzzy stippled decals.
- **medium** [slopes] Overlapping building volumes still slice upper-floor window rows horizontally in half on Avenue Edouard-Dapples and Chemin de Brillancourt, while instanced street door frames overlap adjacent ground-floor windows. _(systemic, ×4)_ — Avenue Edouard-Dapples (-604.3, -89.4)
  image: reports/visual-qa/w13/slopes/p009-avenue-edouard-dapples-left.png
  fix: Suppress or shift window rows within 0.5 m of overlapping sibling building roof heights (p009-left, v-slopes-w12-26), and suppress ground-floor window bays intersecting instanced street door frames (p120-left).
- **medium** [flon] Although the Passerelle du Grand-Pont deck now sits cleanly at roof level at p075/p079, spawning at p078 still drops the chase camera vertically into a narrow concrete chasm beside the railing (v-flon-w12-01-ex1), and the neighbouring car-park rooftop still renders as a blurry smeared satellite orthophoto of 2D parked cars and lane markings. — Passerelle du Grand-Pont (-286.3, -666.2)
  image: reports/visual-qa/w13/flon/p079-passerelle-du-grand-pont-chase.png
  fix: Replace the blurry satellite orthophoto texture on the Saint-François car-park rooftop (building 973) beside Passerelle du Grand-Pont with clean procedural gravel/concrete roof paving, and widen/centre the navigable bridge deck corridor at p078.
- **medium** [flon] Building underpass chutes on Voie du Chariot (p017) and Rue du Port-Franc (p026) still render as sterile featureless smooth grey tunnels with horizontally smeared shading and no masonry, ceiling beams, portal trim, or lighting. _(systemic, ×3)_ — Voie du Chariot / Rue du Port-Franc (-684.4, -866.6)
  image: reports/visual-qa/w13/flon/p017-voie-du-chariot-chase.png
  fix: Apply properly tiled concrete/masonry textures with unstretched UVs, ceiling beams, portal frames, and recessed light fixtures to building passage chutes.
- **medium** [slopes] Razor-thin unsupported horizontal roof strips still project across eight windows on Avenue de l'Église-Anglaise and float in mid-air across a courtyard off Avenue d'Ouchy, while a needle-sharp roof eave triangle juts 2+ m into mid-air off a salmon house corner on Avenue Charles Ferdinand Ramuz. _(systemic, ×3)_ — Avenue de l'Église-Anglaise (-181.5, 27)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-17.png
  fix: Drop zero-support cantilevered roof strips extending outside lower footprints (v-slopes-w12-17, v-slopes-w12-17-ex1) and clamp extreme pointed roof eave overhang triangles (p162-left).
- **medium** [slopes] A green grass strip still pokes through the paved retail sidewalk along the base of the arched Boulevard de Grancy shopfronts, and several shop windows still display blocky low-resolution interior placeholder cards. _(systemic, ×3)_ — Boulevard de Grancy (-248.1, -110.2)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-22.png
  fix: Suppress grass verge strips along paved retail sidewalk aprons next to commercial facades and upgrade low-res blocky window display cards (also visible on the florist shop in p079).
- **medium** [oldtown] Passage de l'Hôtel de Ville remains half-blocked at the exit by a blank dark-grey wall with a flat grey right interior wall, and a cobblestone terrain wedge still climbs partway up the left side of Église Saint-Laurent's perron steps. — Passage de l'Hôtel de Ville (-81.1, -845.3)
  image: reports/visual-qa/w13/oldtown/v-w11-22-passage-hdv.png
  fix: Clear the protruding dark wall blocking the Passage de l'Hôtel de Ville exit and stone-texture its right wall, and flatten the cobblestone surface beneath Église Saint-Laurent's front steps.
- **medium** [stfrancois] Galerie Saint-François and Galeries Benjamin-Constant still render as sterile flat-grey/beige windowless tunnels with solid opaque ceilings instead of glazed Belle Époque and modern shopping arcades. _(systemic, ×2)_ — Galerie Saint-François & Galeries Benjamin-Constant (74.3, -623.3)
  image: reports/visual-qa/w13/stfrancois/p115-galerie-saint-francois-chase.png
  fix: Add a glazed barrel-vault skylight and stone pilasters to Galerie Saint-François and recessed shopfronts/ceiling lighting to both sides of Galeries Benjamin-Constant.
- **medium** [slopes] At 'GARAGE AUTO-LUMIÈRE' on Avenue du Rond-Point, the newly added concrete canopy columns pass straight through the red storefront awnings while the white inner door frame and sloping asphalt apron remain visibly skewed. — Avenue du Rond-Point (-471, -142.1)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-06.png
  fix: Suppress storefront awnings beneath supported cantilevered building canopies (or offset canopy posts clear of awning projections) and level the inner door frame and sidewalk threshold.
- **low** [flon] Procedural street doors still render as flat solid-colour unpanelled rectangles inside white frames, lacking wood/metal panelling, transom glazing, or recessed depth. _(systemic, ×8)_ — Rue du Port-Franc / Chemin de Préville / Rue du Petit-Chêne (-681.9, -891.9)
  image: reports/visual-qa/w13/flon/p018-rue-du-port-franc-left.png
  fix: Add panelled-door detail, subtle transom glazing, and slight recess depth to procedural street doors.
- **low** [slopes] Sunlit light-cream apartment facades on Avenue Floréal still have slightly shallow ambient occlusion inside window reveals and under balcony slabs. _(systemic, ×6)_ — Avenue Floréal (-562.8, 297.1)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-28.png
  fix: Deepen contact AO inside window reveals and beneath balcony slabs on light-stucco facades.
- **low** [ouchy] Blank secondary building side walls along Rue du Lac (v31, p090-left), wooden harbor utility sheds (v00-spawn-default), and the boxy Débarcadère terminal (v24b) still lack stucco weathering, plinth courses, and architectural relief. _(systemic, ×4)_ — Rue du Lac / Place du Port / Débarcadère d'Ouchy (-623.7, 726.1)
  image: reports/visual-qa/w13/ouchy/v31-w12-31-rue-du-lac.png
  fix: Add subtle stucco roughness/normal variation, plinth courses, and downspouts to blank secondary walls and enrich harbor shed/terminal facades.
- **low** [gare] Pitched brown tile roofs on small cottages still show heavy speckled white-dot aliasing noise, even though top-floor window eave slicing is fixed. _(systemic, ×3)_ — Avenue Samuel-Auguste-André-David-Tissot (-5.1, -202)
  image: reports/visual-qa/w13/gare/verify/w12_27-w11_27-v22-roof-p086.png
  fix: Increase roughness/mip-bias on pitched tile roof textures so specular highlight aliasing does not speckle at oblique angles.
- **low** [oldtown] A faint vertical dashed dark seam still runs straight down rusticated stucco building facade boundaries on Rue Louis-Auguste-Curtat. _(systemic, ×2)_ — Rue Louis-Auguste-Curtat (165.3, -883.9)
  image: reports/visual-qa/w13/oldtown/v-w11-30-curtat-seam.png
  fix: Extend UV seam clamping/bleed to the remaining rusticated stucco corner materials.
- **low** [slopes] The angled mono-pitch attic gable on Avenue Edouard-Dapples still intersects awkwardly into the neighboring white house, and a blue street-name plaque sits mounted on the sloped dark roof of a garage on Avenue Edouard-Rod. — Avenue Edouard-Dapples (-521.2, -52.3)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-29.png
  fix: Trim intersecting party-wall attic gables cleanly at building boundaries (v-slopes-w12-29) and place street-name plaques on vertical facade walls below the roofline rather than on pitched roofs (custom/c01-p134-suv-in-garage.png).

## terrain

- **high** [gare] Sharp brick, grass, and grey terrain wedges/pyramids still burst through retaining walls, sidewalks, and facades across steep streets, including Avenue de la Gare (p078), a lone grey pyramid on the Avenue Juste-Olivier sidewalk (p135-left), Chemin de Mornex (p009-right), Rue du Simplon (p116, p121), Chemin des Épinettes (p114-right), Avenue d’Ouchy (p126-left), and the Fraisse retaining wall burying its adjacent building (v04b). _(systemic, ×14)_ — Avenue de la Gare (3.4, -312.6)
  image: reports/visual-qa/w13/gare/p078-avenue-de-la-gare-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-05-gare-terrain-wedge.png
  fix: Push heightfield vertices strictly behind retaining-wall back faces, out of building footprints, and level with flat sidewalks (especially p078, p135-left, p009-right, p114-right, p116, p121, p126-left), and clip the Fraisse retaining wall against its building.
- **high** [oldtown] Massive 55-degree cobblestone terrain cliff ridges and sharp grassy or dark-asphalt terrain pyramids burst straight through retaining walls, footpaths, and sidewalks across Old Town hillsides. _(systemic, ×14)_ — Unnamed footway below Place de la Cathédrale (way 342173067) (4.8, -888.8)
  image: reports/visual-qa/w13/oldtown/p128-unnamed-chase.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-01-cobble-cliff-ridge.png
  fix: Extend DTM terrain recessing/flattening along steep hillside footpaths and behind retaining walls on way 342173067 (p128), Chemin du Calvaire (p030), Rue Pierre-Viret (p084), Avenue Alexandre-Vinet (p003, v-w11-02d), Rue Pré-du-Marché (p063), Rue Louis-Auguste-Curtat (v-w11-30), Rue Dr-César-Roux (v-w11-02), and Passage de l'Entrepôt-Fédéral (p145).
- **high** [flon] Although Rue des Côtes-de-Montbenon sidewalks are now flat, large grey terrain pyramids and sharp shark-fin spikes still erupt across sidewalks and bury storefronts outside Portes Saint-François on Rue du Grand-Pont (p189-left), beside Place de l'Europe crosswalk (p078-right, p081-left, p077), on Chemin de Mornex (x-w13-mornex-monolith, p163), and along Rue du Petit-Chêne (v-flon-w12-06-ex2). _(systemic, ×8)_ — Rue du Grand-Pont / Place de l'Europe / Chemin de Mornex / Rue du Petit-Chêne (-169.2, -657)
  image: reports/visual-qa/w13/flon/p189-rue-du-grand-pont-left.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-04-sidewalk-pyramids.png
  fix: Extend stage-15 façade-adjacent terrain sealing to eliminate remaining sidewalk pyramids and shark-fin spikes at Portes Saint-François (p189-left), Place de l'Europe (p078-right, p081-left), Chemin de Mornex (x-w13-mornex-monolith), and Rue du Petit-Chêne.
- **high** [stfrancois] A wide bright-green grass/canopy tint strip still bleeds directly across the entire left asphalt travel lane of Rue Mathurin-Cordier (paired with a sharp light/dark asphalt seam), and green lawn tint still bleeds across paved sidewalks along Avenue du Tribunal-Fédéral and Avenue de Béthusy. _(systemic, ×5)_ — Rue Mathurin-Cordier (609.2, -817.7)
  image: reports/visual-qa/w13/stfrancois/p055-rue-mathurin-cordier-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-16-mathurin-grass-in-road.png
  fix: Mask orthophoto green/canopy tinting completely off road carriageways and sidewalks in ground-shader.js—especially along Rue Mathurin-Cordier (609, -808..-818) and Avenue du Tribunal-Fédéral (324, -597).
- **high** [flon] Although the stone-lined crater beside the tram tracks was filled and the track hedge removed, a second ~4 m deep unguarded grassy/rocky pit still gapes right beside the Interface Flon red lift tower (with a tree trunk rising out of its steep pit wall), and torn jagged beige paving polygons still scar the Place de l'Europe tram tracks. — Place de l'Europe (-306.3, -728.2)
  image: reports/visual-qa/w13/flon/p081-place-de-l-europe-left.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-03-europe-pit.png
  fix: Extend stage-18 Laplace pit fill on Place de l'Europe to cover the remaining deep hole beside the Interface Flon lift tower at (-295, -725), and clean up the overlapping torn beige tram-track paving polygons along the line-5 rails.
- **high** [flon] Although the Ruelle du Grand-Pont stair treads and top doorway are now uncovered, massive dark-grey rocky terrain cliffs still engulf the right side of Ruelle du Grand-Pont burying a stone doorway (p069), seal off the foot of Escaliers du Grand-Pont (v-flon-w12-07-ex3), and jut out directly beside Kony Bubble Tea Taïwan (p075). _(systemic, ×4)_ — Ruelle du Grand-Pont / Escaliers du Grand-Pont (-203.8, -749.8)
  image: reports/visual-qa/w13/flon/p069-ruelle-du-grand-pont-chase.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-08-ruelle-cliff.png
  fix: Carve steep hillslope terrain cleanly behind vertical stone retaining walls along Ruelle du Grand-Pont (p069), Escaliers du Grand-Pont, and the p075 alley beside Kony Bubble Tea.
- **high** [slopes] Steep grassy and rocky terrain pyramids still bulge up to ~2 m directly into apartment ground-floor facades, slicing across both beige entrance doors in Montchoisi and rising against residential door thresholds elsewhere. _(systemic, ×4)_ — (unnamed — Montchoisi) (124.8, 224)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-10.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-09-terrain-in-facade.png
  fix: Flatten terrain heightfield rings strictly to entrance-threshold elevation around building plinths (especially at Montchoisi 124.8, 224.0, p102-right, and p024-left).
- **high** [slopes] Steep SBB railway embankments along Quai Jurigoz and Chemin du Treyblanc still render as smooth bare pale-beige sand mounds instead of vegetated grass/shrub banks, dark gravel ballast, or stone retaining walls. _(systemic, ×4)_ — Quai Jurigoz (-20.3, 0.8)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-15.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-15-sand-embankment.png
  fix: Exclude the Quai Jurigoz and Chemin du Treyblanc railway embankment verges from the paved rail-yard landuse mask so the ground shader renders grass/shrub banks or dark ballast instead of pale sand.
- **high** [stfrancois] Although the seven giant Avenue Mon-Repos facade pyramids are fixed, massive green sawtooth terrain pyramids still bulge straight through the east Mon-Repos concrete retaining walls, and stone-brick sawtooth cones still jut out of the Rue Centrale retaining wall below Restaurant Le Citadin. _(systemic, ×4)_ — Parc de Mon-Repos (east retaining wall) & Rue Centrale (690, -559.5)
  image: reports/visual-qa/w13/stfrancois/p157-unnamed-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-05-monrepos-east-pyramids.png
  fix: Clamp terrain vertices strictly behind the east Mon-Repos concrete retaining walls around (646..696, -554..-560) and behind the Rue Centrale stone retaining wall below Restaurant Le Citadin near (-124.4, -719.2).
- **high** [oldtown] A smeared bright-green grassy terrain bulge and steep cobblestone pit still spill straight across the Cathédrale terrace stone parapet stair opening, and a grassy mound persists beside Château Saint-Maire on Rue de la Barre. _(systemic, ×3)_ — Place de la Cathédrale (terrace) (57.7, -926.4)
  image: reports/visual-qa/w13/oldtown/v-p111-place-de-la-cathedrale-right.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-12-cathedrale-terrace-bulge.png
  fix: Recess DTM terrain cleanly behind the Cathédrale terrace stair gap and retaining parapet, and flatten/curb the grassy mound beneath the Rue de la Barre stairs beside Château Saint-Maire.
- **high** [stfrancois] Zigzagging brown retaining ridges and undulating sawtooth grass waves slash straight across the elevated Mon-Repos / Tribunal-Fédéral roof-park lawns, splitting and burying paved footpaths into jagged fragments and piling green terrain humps against the adjacent office building's ground-floor windows. _(systemic, ×3)_ — Parc de Mon-Repos / Tribunal-Fédéral roof park (454.3, -615.3)
  image: reports/visual-qa/w13/stfrancois/closeup/cu06-monrepos-roof-park-waves.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-06-monrepos-roof-waves.png
  fix: Smooth the lifted roof-park heightfield plateau around (444..468, -615..-642), remove stray internal wall/step strips bisecting the lawn, and keep park footpaths continuous on one level grade.
- **high** [oldtown] A steep lumpy cobblestone/asphalt DTM hump and sharp grey terrain pyramid behind the left stone obelisk still obstruct the north approach to Pont Charles-Bessières. — Pont Charles-Bessières (155, -817)
  image: reports/visual-qa/w13/oldtown/v-w11-13-bessieres-chase.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-11-bessieres-north-hump.png
  fix: Re-bake the DTM around the Pont Charles-Bessières north abutment to smooth out the hump and obelisk terrain pyramid into Rue Saint-Martin / Place de la Cathédrale.
- **high** [stfrancois] Although the Avenue de Béthusy sports pitch now has grass texture and faded slope lines, the turf mesh still detaches from the hillside on its right side, opening a wide dark horizontal triangular void underneath, while nearby footway 330271569 remains completely buried under grass. _(systemic, ×2)_ — Avenue de Béthusy (678.1, -756.2)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-12.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-14-bethusy-lawn-gap.png
  fix: Conform every vertex of the Avenue de Béthusy sports-pitch mesh in pipeline/ground/build_pitches.py tightly to the terrain heightfield at (678, -756) to close the lower-right gap, and pave or unmask footway 330271569 at (600.7, -656.6).
- **high** [gare] The pedestrian footway north of the SBB tracks at (-774, -467) still drops through a warped grey terrain trench and terminates nose-first against a solid beige building pillar wedged beside a sheer cliff. — Unnamed footway (north of SBB tracks) (-774, -466.8)
  image: reports/visual-qa/w13/gare/verify/w12_07-p002-unnamed-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-10-p002-pillar-trench.png
  fix: Clip or reroute this footway clear of the building pillar footprint at (-774, -467) and smooth the surrounding terrain corridor.
- **high** [ouchy] A huge jagged sunken V-shaped terrain crater/trench plunges abruptly into the grass embankment directly beside Chemin de la Métairie in front of the beige apartment block, with stretched grey-green cliff sides and a tree growing out of the pit floor. — Chemin de la Métairie (630.3, 578.3)
  image: reports/visual-qa/w13/ouchy/f02-p042-metairie-trench.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-06.png
  fix: Either enclose the recessed basement/garage lightwell along Chemin de la Métairie (~635, 560) with proper retaining walls or smooth/fill the unmodeled DEM depression flush with the adjacent embankment.
- **high** [slopes] Massive jagged stone-and-grass terrain spikes still erupt through both trench walls directly in front of the south Délices M2 tunnel portal while a green-beige terrain pyramid bulges straight into the east rail. — Chemin des Délices (-445.2, 190.6)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-02.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-02-delices-m2-spikes.png
  fix: Extend the terrain cutout and smooth vertical trench walls cleanly across the full south Délices M2 approach trench down to track-bed elevation with >= 1.5 m clearance outside both rails.
- **high** [slopes] A rectangular pedestrian passage cutout beneath a concrete building terrace off Chemin de Beau-Rivage is plugged solid by jagged grey terrain mounds bursting up inside the mouth, with bright vertical daylight slits along both inner wall corners and no railings on the 3 m terrace drop-off above. — (unnamed — Chemin de Beau-Rivage) (-200.2, 431.7)
  image: reports/visual-qa/w13/slopes/custom/c06-p147-terrain-in-passage.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-04-passage-plugged-terrain.png
  fix: Carve the terrain heightfield cleanly down to stair-landing elevation through the entire passage corridor under this podium, weld the inner passage side walls to close the vertical daylight slits, and add perimeter guardrails along the elevated terrace edge.
- **medium** [flon] Although the Terrasse Jean-Monnet monolith and railing gap are fixed, a jagged unguarded roadside trench with a sideways red hydrant and pedestrians walking down inside the ditch still runs along Rue du Grand-Pont right beside the terrace wall. — Rue du Grand-Pont / Terrasse Jean-Monnet (-303.2, -823.8)
  image: reports/visual-qa/w13/flon/verify/v-flon-w12-03-ex3.png
  fix: Replace the jagged roadside ditch along Route Hélène-Monastier beside Rue du Grand-Pont with a clean vertical retaining wall and guardrail, and relocate or upright the sideways hydrant.
- **medium** [gare] Undulating grey asphalt/terrain mounds hump up directly along the peach apartment facade on Avenue Mon-Repos, partially burying the bottoms of three residential doors (with similar humps at p046 and p096-left). _(systemic, ×3)_ — Avenue Mon-Repos (492.7, -549.4)
  image: reports/visual-qa/w13/gare/p045-avenue-mon-repos-right.png
  fix: Flatten the sidewalk-to-facade strip along Avenue Mon-Repos (p045, p046) and Avenue William-Fraisse (p096-left) so terrain never humps above ground-floor door thresholds.
- **medium** [gare] Although noticeably desaturated compared with round 4, faint olive-green grass orthophoto smudges still bleed across the concrete paving of Place de la Gare. _(systemic, ×3)_ — Place de la Gare (-306.5, -361.8)
  image: reports/visual-qa/w13/gare/verify/w12_18-p076-unnamed-chase.png
  fix: Fully mask green orthophoto tinting off paved plaza areas across Place de la Gare (or depress terrain cleanly below the plaza slab).
- **medium** [oldtown] Steep dark-asphalt terrain mounds bulge up against hillside facades on Chemin de Couvaloup and Rue du Bugnon, burying the lower halves of ground-floor doors. _(systemic, ×3)_ — Chemin de Couvaloup / Rue du Bugnon (198.8, -1225.3)
  image: reports/visual-qa/w13/oldtown/p021-chemin-de-couvaloup-right.png
  fix: Level terrain pads at ground-floor door thresholds or place building doors at the local uphill ground height along Chemin de Couvaloup (198.8, -1225.3), Rue du Bugnon (527.2, -1163.0), and footway p032 (499.4, -1216.5).
- **medium** [oldtown] Large hospital campus plazas and slopes around Rue du Bugnon still render as vast barren pale-sand terrain instead of paved stone/asphalt plazas or lawns. _(systemic, ×3)_ — Unnamed footway near Rue du Bugnon (586, -1261.1)
  image: reports/visual-qa/w13/oldtown/v-w11-21-bugnon-sand.png
  fix: Classify hospital campus grounds around Rue du Bugnon as paved asphalt/stone plazas or manicured lawns rather than raw pale sandy soil.
- **medium** [ouchy] A deep triangular grey terrain pit/notch plunges abruptly beneath the front door and lower-center wall of the pale cream 3-story harbor building on Quai des Savoyards, leaving the facade hanging into a V-shaped depression in the concrete plaza. — Quai des Savoyards (-793.4, 728.3)
  image: reports/visual-qa/w13/ouchy/p081-quai-des-savoyards-right.png
  fix: Level the terrain/plaza vertices flush around the harbor building footprint on Quai des Savoyards (~-785, 720) so no sunken triangular pocket forms beneath the entrance door.
- **medium** [ouchy] Directly below Beau-Rivage Palace, the formal lakefront garden remains a heavily blurred low-resolution aerial orthophoto smeared over lumpy terrain, and the octagonal drum beneath the copper dome is blank flat cream plaster. — Chemin de Beau-Rivage (-295, 670)
  image: reports/visual-qa/w13/ouchy/v23-w12-23-beaurivage-garden.png
  fix: Replace the blurred formal-garden orthophoto with modeled stone terrace walls, crisp gravel paths, and manicured lawn beds, and add pilasters or clerestory windows to the rotunda drum.

## roads

- **high** [slopes] Large jagged pale concrete sidewalk polygons and triangular wedges still jut directly across dark asphalt carriageways on Avenue des Alpes, Avenue du Grammont, Juste-Olivier, and Avenue d'Évian, alongside orphan curb blocks in intersections and sharp footpath spikes. _(systemic, ×9)_ — Avenue des Alpes (445.2, 20.2)
  image: reports/visual-qa/w13/slopes/p041-avenue-des-alpes-chase.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-10-sidewalk-in-lane.png
  fix: Clip sidewalk ribbons cleanly against road carriageway polygons and junction aprons (p041, v-slopes-w12-14, v-slopes-w12-14-ex1, p045, p148, p155), drop orphan curb stubs < 2 m inside intersections (v-slopes-w12-14-ex2, p111, p150), and miter sharp footpath bends (v-slopes-w12-14-ex3).
- **high** [ouchy] Paved footpaths still terminate directly into solid exterior building walls and closed doors across Ouchy—including the lakeside Débarcadère arcade (p161), footpaths north of Beau-Rivage (v07, v07b, p020), the Musée Olympique retaining wall (p058), and Chemin de la Vuachère (v07d)—while a black metal railing still cuts across a footpath (v07c, p022). _(systemic, ×8)_ — Débarcadère d'Ouchy / North of Beau-Rivage / Chemin de la Vuachère / Musée Olympique (-503.9, 1032.3)
  image: reports/visual-qa/w13/ouchy/p161-unnamed-chase.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-10.png
  fix: Clip or offset OSM footway centerlines at least 1 m clear of building footprints and walls, remove dead-end stub ways entering closed facades, and clip railing segments that intersect footpaths.
- **high** [flon] A sharp ~0.7 m full-width vertical bridge-deck step still cuts across the north end of Grand-Pont, slicing directly through the front and rear bumpers of passing articulated TL trolleybuses (and clipping the chase camera at p057), while the elevated left drop lacks a parapet railing and the south bridge approach (p189) still drops at a sharp vertical notch. — Rue du Grand-Pont (-262.2, -795.5)
  image: reports/visual-qa/w13/flon/extra/x-w13-grand-pont-north.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-01-grand-pont-step.png
  fix: Match both north and south Rue du Grand-Pont approach elevations flush with the Grand-Pont bridge deck mesh (eliminating the ~0.7 m north deck step and south vertical drop notch), and extend the left parapet railing continuously along the elevated north approach.
- **high** [slopes] Solid building walls and concrete annexes still dead-end mapped footpaths and service ways across the district, and the blocked passage at w10-08 still leaks a bright vertical corner daylight slit beside a floating brown wall bar. _(systemic, ×5)_ — (unnamed — Chemin de Beau-Rivage) (-222.2, 449.6)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-08.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-07-wall-blocks-footpath.png
  fix: Clip or re-route mapped footpaths that intersect solid non-passage building footprints (v-slopes-w12-08, v-slopes-w12-08-ex1, p146), and weld the vertical corner daylight slit and floating wall bar at v-slopes-w12-08-ex2.
- **high** [flon] A sharp ~30 cm vertical asphalt step still cuts diagonally across Rue du Petit-Chêne directly beneath the bicycle (p176), while adjacent Chemin des Charmettes still warps into a steep green-and-asphalt ridge beside an unguarded stepped drop cliff and jagged rock notch (p173, v-flon-w12-10-ex1). — Rue du Petit-Chêne / Chemin des Charmettes (-363.5, -570.8)
  image: reports/visual-qa/w13/flon/p176-rue-du-petit-chene-chase.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-06-petit-chene-step.png
  fix: Smooth the terrain and road ribbon elevations across the Rue du Petit-Chêne / Chemin des Charmettes junction so there is no diagonal vertical step or warped cross-slope ridge, and add a clean retaining wall with parapet along the downhill drop.
- **high** [oldtown] Large dark-grey asphalt/terrain triangles z-fight straight through every stone stair tread on Avenue de l'Université, and jagged pale concrete/cobble polygons still slice across the yellow crosswalks on Place de la Riponne. _(systemic, ×4)_ — Avenue de l'Université (127.1, -1211.8)
  image: reports/visual-qa/w13/oldtown/p018-avenue-de-l-universite-chase.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-04-universite-stairs-zfight.png
  fix: Offset the Avenue de l'Université stone stair mesh cleanly above the underlying road/terrain surface (matching the fix that cleaned Place Marc-Louis-Arlaud stairs) and enforce non-overlapping surface tessellation on Place de la Riponne crosswalks.
- **high** [slopes] Wide concrete staircases still slice diagonally across mapped footpaths in Parc de Milan, while the Chemin des Délices hillside steps twist crookedly down the dark bank with floating step edges and no handrails. _(systemic, ×4)_ — (unnamed — Parc de Milan) (-861.2, -28.3)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-09.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-08-skewed-stairs-path.png
  fix: Align highway=steps tread widths and orientations cleanly to their connecting footpath nodes without overhanging into adjacent paths (v-slopes-w12-09, custom/c05-p067-skinny-tower.png), and give hillside stairs continuous straight stringers and handrails (v-slopes-w12-09-ex2).
- **high** [stfrancois] A thick grey concrete stair/paving slab cuts horizontally straight across the black asphalt carriageway of Rue Sophie-Mercier with jagged sawtooth z-fighting along its edge (and a similar concrete step slab cuts across cobblestone Rue du Rôtillon), alongside concrete bleeds on Rue Philippe-François-de-Langallerie and a dark triangular patch across the Rue Marterey sidewalk. _(systemic, ×4)_ — Rue Sophie-Mercier & Rue du Rôtillon (108.7, -715.9)
  image: reports/visual-qa/w13/stfrancois/p020-rue-sophie-mercier-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-11-sophie-mercier-slab.png
  fix: Clip intersecting stair/pedestrian paving polygons cleanly against carriageway 212462877 on Rue Sophie-Mercier (109, -716) and against cobblestones on Rue du Rôtillon (109.1, -691.5), and remove coplanar concrete bleeds on Langallerie (323, -648) and Marterey (378.5, -735.9).
- **high** [stfrancois] Major road-marking collisions persist across busy intersections: on Avenue Benjamin-Constant a white left-turn arrow sits straight inside a yellow zebra crosswalk while a yellow bus-bay zig-zag cuts across the same stripes, yellow BUS stencils overlap bus-bay zig-zags on Place Saint-François, and ZONE 30 straddles the dashed lane line on Avenue du Tribunal-Fédéral. _(systemic, ×4)_ — Avenue Benjamin-Constant (258.4, -553.6)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-13.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-15-arrow-crosswalk-overlap.png
  fix: Clip/offset lane arrows, BUS stencils, and bus-bay zig-zags strictly outside zebra crosswalks and outside each other on Avenue Benjamin-Constant (258.4, -553.6) and Place Saint-François (-46, -568), and center ZONE 30 within its lane on Avenue du Tribunal-Fédéral (324.3, -597.4).
- **high** [ouchy] AI cars still appear to drive straight across the pale concrete pedestrian Espace Jacques-Rogge plaza beside the PubliBike station because the pedestrian area paints over tertiary Quai d'Ouchy carriageway way 37538271 without curbs or asphalt. _(systemic, ×3)_ — Espace Jacques Rogge / Quai d'Ouchy (-25.7, 760)
  image: reports/visual-qa/w13/ouchy/v10-w12-10-jacques-rogge.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-12.png
  fix: Layer tertiary Quai d'Ouchy carriageway 37538271 above pedestrian area 24734402 with distinct asphalt paving and stone curbs so vehicle traffic visibly stays on its own street.
- **high** [slopes] Yellow bus-bay zig-zags still collide with and fuse into yellow zebra crossing bars on Avenue Fantaisie, a yellow dashed bike lane cuts through zebra bars on Avenue F.-C.-de-La-Harpe, and an oversized 13-bar zebra crossing runs down a parking-lot aisle with an asphalt tear in one stripe. _(systemic, ×3)_ — Avenue Fantaisie (195.5, 358.9)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-11.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-16-zebra-zigzag-clash.png
  fix: Clip bus-bay zig-zags (from busstops.py) and dashed bike lanes strictly outside crosswalk envelopes (v-slopes-w12-11, p079), and clamp crosswalk bar counts/widths on narrow parking-lot aisles while fixing ground offset z-fighting (p170).
- **high** [stfrancois] At the Rue Caroline × Pont Charles-Bessières east-abutment junction, a mismatched road-deck/junction-disc elevation step drops ~1.5 m across the carriageway, burying live traffic cars roof- and window-deep under a raised asphalt lip and pitching vehicles ~40° nose-down into the ramp. — Rue Caroline (256.7, -730.3)
  image: reports/visual-qa/w13/stfrancois/p035-rue-caroline-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-01-caroline-sunk-cars.png
  fix: Match the junction-disc and approach road heights cleanly to the Pont Charles-Bessières east abutment and Rue Caroline terrain around (245..262, -703..-740) so traffic splines and road ribbons share one continuous deck elevation without buried steps.
- **high** [ouchy] Oversized white 'ZONE 30' and '30' road legends still render upside-down along the lane on Rue du Liseron (p072) and Chemin de la Métairie (v15), clipping directly over the cobbled stone gutter. _(systemic, ×2)_ — Rue du Liseron / Chemin de la Métairie (-531.5, 662.4)
  image: reports/visual-qa/w13/ouchy/p072-rue-du-liseron-chase.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-14.png
  fix: Orient 'ZONE 30' / '30' road stencils upright for approaching traffic along the travel direction and scale/inset them cleanly inside narrow residential carriageways clear of cobbled gutters.
- **high** [ouchy] Along the Chemin de la Vuachère footpath, the elevated grey tiled sidewalk platform splits abruptly at a jagged diagonal drop-off with an exposed sloped beige underside wedge hovering over the lower slab and gravel path. — Chemin de la Vuachère (413.7, 626.2)
  image: reports/visual-qa/w13/ouchy/f03-p048-vuachere-step.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-08.png
  fix: Stitch consecutive sidewalk/footpath segments continuously along the local grade on Chemin de la Vuachère (way 248108292) so adjacent slabs never step apart or expose underside triangles.
- **medium** [ouchy] Dark-grey asphalt road and footway ribbons overlaid onto pale concrete waterfront plazas still terminate in abrupt blunt polygons and triangular cutouts (v27, v27b, p095, p150, p160). _(systemic, ×10)_ — Quai de la Nautique / Quai des Savoyards / Place de la Navigation (-843.3, 709.7)
  image: reports/visual-qa/w13/ouchy/v27-w12-27-nautique-path.png
  fix: Suppress or blend dark asphalt footway ribbons where they cross already-paved concrete waterfront plazas, or edge them with stone curbs.
- **medium** [flon] Jagged pale concrete aprons, dark asphalt triangles, and semicircular road endcaps still overlap dark carriageways and slice through yellow lane markings at p190, Voie du Chariot (x-w13-riding-flon), Place de l'Europe (x-w13-first-person), Avenue Jules-Gonin (v-flon-w12-25), and Rue de Genève (p042). _(systemic, ×6)_ — Place Saint-François / Avenue Jules-Gonin / Voie du Chariot / Place de l'Europe (-168.9, -602.7)
  image: reports/visual-qa/w13/flon/p190-unnamed-chase.png
  fix: Trim overlapping junction/sidewalk apron polygons and stray semicircular ribbon endcaps across p190, Voie du Chariot, Place de l'Europe, Avenue Jules-Gonin, and Rue de Genève.
- **medium** [gare] A sideways flight of concrete steps sits abruptly across the Chemin des Épinettes asphalt transition with jagged exposed ends beside a bush growing in the road, glaring pale-concrete sidewalk triangles still cut across asphalt lanes (p053, p131, p158), and the newly 3D-stepped Avenue de la Gare stairs (v14) still lack handrails. _(systemic, ×5)_ — Chemin des Epinettes (-846.9, -358.4)
  image: reports/visual-qa/w13/gare/p100-chemin-des-epinettes-chase.png
  fix: Orient and blend the step flight at Chemin des Épinettes cleanly into the footpath (moving the bush off the asphalt), trim stray sidewalk triangle overlaps on carriageways, and add handrails to 3D stairs like v14.
- **medium** [ouchy] Sunlit open concrete waterfront aprons at Quai de la Nautique (v29) and Place du Port (v29b) still blow out to overly bright flat cream with minimal paving texture, and sunlit grass slopes beside Espace Jacques-Rogge (v10, p022) wash out to pale white-green. _(systemic, ×5)_ — Quai de la Nautique / Place du Port / Espace Jacques Rogge (-885.6, 725.3)
  image: reports/visual-qa/w13/ouchy/v29-w12-29-nautique-glare.png
  fix: Lower concrete apron and sunlit lawn sRGB albedo slightly and add paving-joint roughness/normal detail so sunlit lakefront surfaces retain crisp contrast.
- **medium** [stfrancois] Harsh washed-out pale concrete side strips still flank the narrow cobblestone center band along Rue Marterey, while sharp dark-asphalt polygons still terminate abruptly over cobblestones on Rue Saint-François and Rue du Petit-Chêne. _(systemic, ×5)_ — Rue Marterey, Rue Saint-François & Rue du Petit-Chêne (344.1, -706.9)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-22.png
  fix: Unify Rue Marterey shared-street paving with toned stone slabs matching curbs and blend/taper asphalt terminations smoothly into pedestrian cobblestones.
- **medium** [flon] Although the torn Place de l'Europe crosswalk is fixed, solid white centre lines and dashed yellow lane lines still slice straight through yellow zebra crosswalk bars on Avenue Jules-Gonin (p177) and Avenue Louis-Ruchonnet (p136, p137, p138). _(systemic, ×4)_ — Avenue Jules-Gonin / Avenue Louis-Ruchonnet (-358.3, -656.8)
  image: reports/visual-qa/w13/flon/p177-avenue-jules-gonin-chase.png
  fix: Clip solid and dashed lane markings cleanly outside all zebra crosswalk polygons city-wide.
- **medium** [flon] Both straight pedestrian sidewalks along Pont Chauderon still use a high-frequency concentric curved fan cobble pattern that creates distracting moiré ripples. _(systemic, ×4)_ — Pont Chauderon (-795.9, -848.2)
  image: reports/visual-qa/w13/flon/extra/x-w13-v-flon-w12-26.png
  fix: Replace the curved fan cobble texture on Pont Chauderon sidewalks with straight-laid granite slabs or smooth asphalt sidewalk paving with proper anisotropic filtering.
- **medium** [gare] White ‘ZONE’ pavement stencils still paint directly over the solid yellow bus-lane divider line on Avenue du Théâtre, dark triangular road-patch shadows remain on Avenue Eglantine (p146), and jagged sawtooth white road markings appear beneath the east Place de la Gare canopy (cu02). _(systemic, ×4)_ — Avenue du Théâtre (197.5, -470.5)
  image: reports/visual-qa/w13/gare/verify/w12_17-p027-avenue-du-theatre-chase.png
  fix: Center ‘ZONE 30’ stencils strictly within general traffic lanes clear of yellow bus-lane lines, clean up dark overlapping road polygons on Avenue Eglantine, and smooth the east Place de la Gare markings.
- **medium** [gare] Cobblestone plaza paving still climbs vertically up the steep ~45-degree hillside embankment beside Plateforme 10, and isolated standalone concrete retaining-wall slabs still sit randomly inside green grass lawns (p102-left, p105-right, p099). — Avenue William-Fraisse (-583.4, -413.8)
  image: reports/visual-qa/w13/gare/p097-avenue-william-fraisse-chase.png
  fix: Clamp cobblestone area meshes strictly to walkable slope grades (leaving steep banks as grass or retaining walls) and drop orphan standalone wall slabs inside lawns.
- **medium** [flon] Lausanne's steep pedestrian shopping street Rue du Petit-Chêne still renders as a barren smooth grey asphalt slope flanked by plain walls instead of cobblestones, historic boutiques, awnings, and pedestrian street lamps. _(systemic, ×3)_ — Rue du Petit-Chêne (-251.2, -550.9)
  image: reports/visual-qa/w13/flon/p184-rue-du-petit-chene-chase.png
  fix: Apply cobblestone pedestrian paving along Rue du Petit-Chêne (way 25422183), add historic ground-floor shopfronts and awnings, and place warm pedestrian street lamps.
- **medium** [ouchy] Concrete park staircases on steep slopes still hover with exposed step undersides and misaligned junctions into intersecting paths (p023, v22, p021). _(systemic, ×3)_ — Parc Olympique / Hillside footpaths (-121.9, 547.4)
  image: reports/visual-qa/w13/ouchy/p023-unnamed-chase.png
  fix: Extrude solid side cheek walls/stringers beneath all hillside staircases down into the terrain and blend stair landings flush with intersecting footpaths.
- **medium** [slopes] Solid white center lines and yellow bus-bay zig-zags still cut directly across white ZONE 30 pavement stencils on Avenue Fantaisie and Avenue de Cour. _(systemic, ×3)_ — Avenue Fantaisie (89.5, 487.4)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-18.png
  fix: Clip lane center lines and bus-bay zig-zags strictly outside ZONE 30 pavement stencil bounding boxes.
- **medium** [ouchy] At the Vuachère stream mouth on Quai d'Ouchy, a green terrain sliver still bleeds through the cyclepath edge and the concrete stream channel wall remains crooked and stair-stepped against the grass bank. — Quai d'Ouchy (Vuachère mouth) (596, 1009)
  image: reports/visual-qa/w13/ouchy/v21-w12-21-vuachere-mouth.png
  fix: Give the Quai d'Ouchy cyclepath slight vertical bias over the Vuachère embankment and straighten the concrete channel side walls cleanly into the bank.
- **medium** [flon] The rear halves of the entire right-hand row of ~9 parked cars at the Brasserie de Montbenon OSM car park still rest directly on green park lawn with no kerb because the asphalt area mesh dips below the terrain on the lawn side. — Esplanade de Montbenon / Allée Ernest-Ansermet (-680, -718)
  image: reports/visual-qa/w13/flon/verify/v-flon-w12-15.png
  fix: Raise or drape the Brasserie de Montbenon asphalt parking polygon cleanly above the terrain across its full width (with a low kerb), or pull the right-hand parked-car row forward onto paved ground.
- **medium** [slopes] An abrupt stark dark-charcoal polygonal surface patch still cuts sharply across the carriageway on Rue de l'Église-Anglaise. — Rue de l'Eglise Anglaise (-234.7, -57.4)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-27.png
  fix: Harmonize or feather overlapping road/plaza surface polygon materials on Rue de l'Église-Anglaise so no hard dark polygon boundary cuts across the lane.
- **medium** [slopes] The white vehicle stop bar ahead of the signalized yellow zebra crossing on Avenue de Montchoisi is still missing on the right approach lane (present only on the oncoming left lane). — Avenue de Montchoisi (124.9, 274.5)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-24.png
  fix: Emit white stop bars on both approach lanes at signalized crosswalks on two-way streets like Avenue de Montchoisi.
- **medium** [slopes] Although the SBB catenary mast piercing the Avenue Juste-Olivier pedestrian footbridge is fixed, the south ramp railing still splits into a detached floating double-rail stub at the landing. — Avenue Juste-Olivier (167, 98.4)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-05.png
  fix: Trim the duplicate detached handrail stub where the south footbridge ramp meets the landing on way 1356399201.
- **low** [gare] Uniform vector-like dark asphalt tar-crack overlays still bleed directly across light-grey stone paving slabs on pedestrian ramps and paths. _(systemic, ×6)_ — Avenue de la Gare stairs (19.3, -419.7)
  image: reports/visual-qa/w13/gare/verify/w12_16-w11_17-v14-stairs-p021.png
  fix: Restrict the procedural tar-crack overlay strictly to asphalt carriageways and disable it on stone/tiled paving.
- **low** [oldtown] Yellow pedestrian crosswalk bars still cut straight over the raised stone kerb median on Place du Tunnel. _(systemic, ×2)_ — Place du Tunnel (59.5, -1192.7)
  image: reports/visual-qa/w13/oldtown/v-w11-29-tunnel-crosswalk.png
  fix: Clip crosswalk stripe geometry strictly to flat carriageway lanes excluding raised kerb islands.

## walls

- **high** [flon] A giant five-peak M-W-M-W zigzag saw-tooth retaining wall with green grass triangles bursting through every peak still scars the embankment above Place de l'Europe (p080), while huge grassy terrain blocks and disconnected broken retaining-wall chunks burst out of hillsides along Chemin de Villard (p147), Avenue de Savoie (p150-left), Rue de la Vigie (p012-left), and Montbenon (p155, p164). _(systemic, ×9)_ — Place de l'Europe / Chemin de Villard / Avenue de Savoie / Rue de la Vigie (-296.2, -763.7)
  image: reports/visual-qa/w13/flon/p080-place-de-l-europe-chase.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-02-zigzag-wall.png
  fix: Eliminate the face-rule trough alternating behind the drop wall under Rue du Grand-Pont (p080), pull embankment heightfield vertices strictly behind retaining-wall front faces on Chemin de Villard (p147), Avenue de Savoie (p150-left), and Montbenon (p155, p164), and clean up disconnected wall fragments on Rue de la Vigie (p012-left).
- **high** [flon] Although the pointed white obelisk at p148 is gone, Montbenon footways (way 45779956) still trap the rider in 1 m-wide sheer concrete dead-end canyons (p158, p161) forcing the chase camera straight down or into walls, while the Montbenon terrace drop edges remain unguarded with jagged sawtooth concrete wall notches (p164, x-w13-montbenon-sawtooth, v-flon-w12-09). _(systemic, ×7)_ — Unnamed footways (Montbenon / Port-Franc) (-640.7, -581)
  image: reports/visual-qa/w13/flon/p158-unnamed-chase.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-07-dead-end-canyon.png
  fix: Reroute or drop blocked subterranean/canyon footway segments (way 45779956) at p158, p161, and p163, smooth the sawtooth retaining-wall lip at p164, and add guardrails along the unguarded Montbenon terrace drops.
- **high** [ouchy] Large crinkled stone-block and green-turf terrain pyramids still burst out of retaining walls onto sidewalks and sloped building bases along Avenue de l'Élysée (p029, v03, v03c), Château de Denantou (v03b), and the Beau-Rivage masonry embankment (v03d). _(systemic, ×6)_ — Avenue de l'Élysée / Parc du Denantou / Place du Général Henri-Guisan (132.5, 536.4)
  image: reports/visual-qa/w13/ouchy/p029-unnamed-chase.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-05.png
  fix: Extend terrain-conditioning cutbacks cleanly across retaining-wall corners, ends, and the Beau-Rivage embankment so DEM triangles stay recessed behind vertical wall faces.
- **high** [slopes] Sharp green grass and stone sawtooth terrain pyramids still burst straight through retaining walls in Parc de Milan, along the SBB railway corridor, on Avenue des Alpes, and as a large stone mound beside Musée Olympique on Avenue Fantaisie. _(systemic, ×6)_ — (unnamed — Parc de Milan) (-857.5, 64)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-04.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-05-retaining-wall-spikes.png
  fix: Recess terrain vertices behind retaining-wall front faces flush to wall-foot elevation across Parc de Milan (v-slopes-w12-04, p005, p067), the SBB railway wall (v-slopes-w12-04-ex1), Avenue des Alpes (p041), and Avenue Fantaisie (v-slopes-w12-04-ex2).
- **high** [stfrancois] Grade-separation failures persist around Pont Charles-Bessières: a paved footpath still slams into stair-stepped stone cliffs under a floating glass shelter and floating Pont-Bessières totem, a warped cobblestone-and-grass wave with a floating concrete coping beam surges over the bridge's left abutment, an upper footpath runs along an unrailed rooftop ledge, and the upper stair flight of Escaliers des Grandes-Roches floats detached ~50 cm above its landing beside a mid-air-ending grey bridge pier. _(systemic, ×6)_ — Pont Charles-Bessières & Escaliers des Grandes-Roches (224, -725.4)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-02.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-04-bessieres-cliff.png
  fix: Rebuild terrain/wall/stair transitions around Pont Charles-Bessières (224, -725; 157.9, -813.7; 169.6, -774.2): anchor the shelter and totem to the upper deck, flatten the abutment cobble wave and floating coping, seat the Escaliers des Grandes-Roches upper stair flight flush on its landing, extend the bridge pier to ground, and clear the utility pole out of the asphalt.
- **high** [stfrancois] Footways still balance riders on razor-edge sheer 6–10 m unrailed dropoffs overlooking 3-story apartment walls (p077, p073), trap riders inside a narrow grassy trench behind Hôtel des Postes (way 340615588), and clip Rue Saint-Martin teleports behind the upper Pont Charles-Bessières parapet. _(systemic, ×5)_ — Parc de Mon-Repos / Place Saint-François south (unnamed footways) (554.8, -693.7)
  image: reports/visual-qa/w13/stfrancois/p077-unnamed-chase.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-08-unrailed-dropoff.png
  fix: Inset footway 330269699 (550..581, -679..-696) onto the paved terrace with a proper retaining parapet/railing, resolve the sunken trench at (-2.1, -550.9) behind Hôtel des Postes, and keep Rue Saint-Martin teleports on the lower roadway beneath Pont Charles-Bessières.
- **high** [oldtown] A huge raw trapezoidal grey concrete block sits perched directly atop a stepped stone retaining wall on Rue du Bugnon, while nearby hillside footway stairs (p032) are half-buried by a concrete ramp mound. _(systemic, ×3)_ — Rue du Bugnon (546, -1234.5)
  image: reports/visual-qa/w13/oldtown/p033-rue-du-bugnon-right.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-14-bugnon-wall-block.png
  fix: Deduplicate or merge overlapping wall/retaining-wall layers on Rue du Bugnon (546, -1234.5) and curb the concrete slope spilling onto the right side of the footway stairs at (499.4, -1216.5).
- **high** [gare] A massive grey-and-grass terrain triangle bursts straight through the metal safety railing onto the Promenade Derrière-Bourg ramp (p030), while the adjacent overlook terrace edge still drops off sheerly with jagged broken retaining-wall wedges, distorted triangles, and no railing (w12_15). — Promenade Derrière-Bourg (177.4, -506.1)
  image: reports/visual-qa/w13/gare/p030-unnamed-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-15-terrace-terrain-through-railing.png
  fix: Pull the terrain bank back behind the Promenade Derrière-Bourg footpath railing at p030, and rebuild the sheer broken retaining-wall cap with a continuous safety railing along the overlook rim.
- **high** [oldtown] Although both Tunnel de la Barre portals now open onto a lit barrel with cars driving flat inside, giant jagged dark-grey shark-fin terrain spikes still tower on the west portal's left flank and jagged brick/terrain spikes plus a protruding trapezoidal concrete slab flank the east portal. — Place du Tunnel / Placette du Tunnel (Tunnel de la Barre) (108, -1266)
  image: reports/visual-qa/w13/oldtown/v-w11-01-barre-portal.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-03-barre-portal-spikes.png
  fix: Recess DTM vertices cleanly behind the west and east portal wing walls at Tunnel de la Barre (x≈108..199, z≈-1266..-1259) and remove or align the oversized trapezoidal concrete flap hanging above the east portal mouth.
- **high** [ouchy] Although a concrete tunnel portal arch and curved right retaining wall were added to the Bellerive underpass pit beside Avenue de Rhodanie, the left half of the crater remains a jagged stretched green-grey cliff with broken concrete steps collapsing into the hole. — Avenue de Rhodanie / Bellerive (-805, 665)
  image: reports/visual-qa/w13/ouchy/v05-w12-05-bellerive-pit.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-07.png
  fix: Extend the retaining-wall surround and cleanly graded stairwell around the left and sidewalk sides of the Bellerive underpass pit so no exposed DEM cliffs or broken stairs remain.
- **high** [slopes] Although the Avenue d'Ouchy SBB underpass now opens into a through-barrel, a huge overhanging concrete-textured abutment cone juts into its mouth with a bright daylight gap underneath, vertical daylight slits appear between interior barrel ribs, an asphalt hump bulges across the threshold, the Closelet bus totem still sits on the upper rail parapet, and the Chemin de Montolivet underpass remains sealed dead by a solid dark-grey wall. _(systemic, ×2)_ — Avenue d'Ouchy (-96.8, -103.7)
  image: reports/visual-qa/w13/slopes/custom/c04-p022-ouchy-underpass-close.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-01-ouchy-underpass-gap.png
  fix: Recess the Avenue d'Ouchy terrain abutment cones behind vertical wing walls flush to the ground, seal the vertical seams between interior barrel ribs, flatten the portal threshold hump, move the Closelet bus totem down off the rail bridge deck, and open the Chemin de Montolivet underpass (way 1178052308) with a through-barrel instead of a solid blocking wall.
- **high** [gare] Although the Avenue William-Fraisse underpass now opens into a lit tunnel barrel with the far mouth visible, a sharp grey asphalt hump across the north mouth slices entering cars off at hood height (with a skewed beam across the ceiling), while a bright sky strip leaks beneath the south lintel flanked by brick terrain spikes. — Avenue William-Fraisse (-536, -358)
  image: reports/visual-qa/w13/gare/verify/w12_06-w11_04-v02b-fraisse-north-cu18.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-11-fraisse-north-car-clipped.png
  fix: Match the north portal road-grade transition to the tunnel floor so vehicles do not sink behind the asphalt ridge, seal the daylight gap above the south portal ceiling, and push back the brick terrain spikes flanking the south mouth.
- **high** [stfrancois] Although the buried ground-level CINÉMA sign and red fascia stripe are gone from Place de la Louve, the street still dead-ends into a blank dark-grey vertical wall behind a steep surging cobblestone hillside mound, with a thin cream bar floating across upper-right windows. — Place de la Louve (-97.6, -819)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-11.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-17-place-louve-wall.png
  fix: Build a clean stone retaining wall or stair transition across the 4 m hillside gap at Place de la Louve (-97.6, -819) instead of the blank dark wall and cobble mound, and cull the floating upper-right cream bar.
- **medium** [flon] A bright floating orange strip still hangs off the left rim of the Voie du Chariot sunken stairwell, a jagged concrete wedge sticks out of the right parapet end, and pedestrians still walk across the lower crater floor. — Voie du Chariot (-408.5, -767)
  image: reports/visual-qa/w13/flon/verify/v-flon-w12-13.png
  fix: Remove the stray floating orange strip on the stairwell rim, trim the jagged right-hand parapet end cleanly, and restrict pedestrian paths to the upper plaza and stair treads.
- **medium** [ouchy] An extra grey rectangular concrete parapet block (walls-layer mesh) still sits awkwardly stacked atop the stone Débarcadère quay coping beside the CGN paddle steamer pier. — Débarcadère d'Ouchy (-521.7, 1001.4)
  image: reports/visual-qa/w13/ouchy/v24b-w12-24-25-cgn-pier.png
  fix: Remove or suppress the duplicate walls-layer parapet block sitting on top of the Débarcadère quay coping at (-520, 1005).
- **medium** [ouchy] A clean ~0.5 m vertical slit/gap is missing right out of the Quai de Belgique stone masonry parapet wall at a slight bend, revealing the lake water and sky straight through the broken wall. — Quai de Belgique (540.4, 1026)
  image: reports/visual-qa/w13/ouchy/f07-p164-wall-gap.png
  fix: Miter or weld adjacent parapet wall segments at polyline vertices along Quai de Belgique (~535, 1033) so curved or angled wall runs never split open.
- **medium** [ouchy] A flat white void ground plane and a diagonal thin terrain sliver piercing the black metal railing still remain beside the rear corner of the Avenue des Oscherins retaining wall. — Avenue des Oscherins (-372.4, 733.8)
  image: reports/visual-qa/w13/ouchy/v20-w12-20-oscherins-slab.png
  fix: Close the exposed white void plane beside the Avenue des Oscherins retaining-wall corner and clip the stray diagonal terrain sliver behind the wall.
- **low** [oldtown] Tunnel de la Barre's east portal mouth reverts to a closed brick wall when viewed through a free camera while the player is far away, only opening once the player is nearby. — Placette du Tunnel (Tunnel de la Barre) (195, -1260)
  image: reports/visual-qa/w13/oldtown/v-f02-placette-tunnel-east-portal.png
  fix: Drive tunnel portal opening / terrain mask activation from the active camera position rather than only the player entity position.

## hero-buildings

- **high** [oldtown] The rider and bicycle still clip directly into the Esplanade du Château stone parapet wall beside a stretched gravel drop (and scrape building walls on Place Marc-Louis-Arlaud), while the east edge of Esplanade du Château drops down a saw-tooth stair-stepped kerb slope. _(systemic, ×4)_ — Esplanade du Château (106.9, -1172.7)
  image: reports/visual-qa/w13/oldtown/v-p044-esplanade-du-chateau-chase.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-05-esplanade-parapet-clip.png
  fix: Inset Esplanade du Château footway centerlines >= 1.2 m from the stone parapet wall, smooth the east gravel/cobble slope edge (p046), and enforce lateral collider push-out on teleport at Place Marc-Louis-Arlaud.
- **high** [stfrancois] Four detached grey oval stone discs hover unsupported in a diagonal line high in the open sky above a tall thin free-standing stone fin on the UBS hero building (Place Saint-François 16), while the adjacent terrace footway spawns the rider's bicycle hovering off the raised stone ledge and a white stone pyramid pokes onto the south end of the Hôtel des Postes terrace walk. — Place Saint-François (UBS / Hôtel des Postes terrace) (-89.5, -578)
  image: reports/visual-qa/w13/stfrancois/closeup/cu03-ubs-floating-discs.png · crop: reports/visual-qa/w13/stfrancois/crops/stfrancois-w13-03-ubs-floating-discs.png
  fix: Remove or properly mount the orphaned roof discs and thin fin on the UBS Place Saint-François 16 hero model in hero-stfrancois, keep terrace footway teleports inset from the raised ledge at (-89.5, -578.0), and trim the stone pyramid poking onto the Hôtel des Postes south terrace walk.
- **high** [gare] A glaring inverted triangular blue sky hole still cuts straight through the stone archway ceiling over Rue de la Grotte while narrow flat masonry partitions pinch the carriageway with vertical sky slits on both sides. — Rue de la Grotte (9, -523.2)
  image: reports/visual-qa/w13/gare/verify/w12_05-w11_06-p026-rue-de-la-grotte-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-03-grotte-arch-sky-hole.png
  fix: Close the missing ceiling triangle in footprint 1131’s building-passage soffit over Rue de la Grotte, widen the passage opening to the street width, and seal both side wall seams.
- **medium** [ouchy] The Musée Olympique entrance glass curtain wall and side window panel still render as flat opaque matte navy/black rectangles with zero sky reflection or interior depth (v17, p057, p027), and the lower Parc Olympique hill still shows a blurred swirled bare orthophoto patch (v17b). — Parc Olympique / Musée Olympique (-6.6, 635.1)
  image: reports/visual-qa/w13/ouchy/v17-w12-17-olympic-glass.png
  fix: Give the Musée Olympique curtain wall low-roughness reflective glazing with subtle interior lobby depth, and cover the blurred lower slope orthophoto with modeled grass lawns and terraced paths.
- **medium** [flon] Although Chapelle de Guillaume Tell has been convincingly rebuilt in pale stone, a long low concrete wall lined with residential apartment windows and shutters still protrudes across the Esplanade de Montbenon lawn in front of Casino de Montbenon. — Esplanade de Montbenon (-794.5, -704.8)
  image: reports/visual-qa/w13/flon/p129-unnamed-right.png
  fix: Replace the residential-shuttered low gallery bar on Esplanade de Montbenon with a proper park terrace balustrade/retaining wall.
- **medium** [stfrancois] Église Saint-François has a narrow vertical see-through seam slit splitting open along its stone apse/buttress corner (showing blue sky straight through the masonry) flanked by stray red-orange roof-tile slivers poking out of the vertical stone joints, in addition to the abrupt stepping side-chapel red-tile eave lip. — Place Saint-François (Église Saint-François) (-18.5, -628.6)
  image: reports/visual-qa/w13/stfrancois/p120-unnamed-left.png
  fix: Weld the apse/buttress corner vertices on Église Saint-François in hero-stfrancois to close the see-through sky slit, trim stray red roof geometry intersecting the stone wall, and miter the stepping side-chapel roof eaves.
- **medium** [oldtown] Cathédrale de Lausanne's nave, aisle, and adjacent chapter-house roofs still render in bright flat untextured orange instead of weathered dark grey-brown slate/tile. — Place de la Cathédrale (25, -905)
  image: reports/visual-qa/w13/oldtown/v-w11-06c-cathedrale-west.png
  fix: Replace the bright flat orange roof material on the Cathédrale de Lausanne hero model with textured weathered dark grey-brown slate/terracotta tiles matching real photos of Lausanne Cathedral.
- **medium** [oldtown] Both Vaud coat-of-arms shields flanking Palais de Rumine's portal still read 'LIBERTE ET ATRIE' (missing 'P'), and the left wing hipped roof dome remains flat untextured orange. — Place de la Riponne (Palais de Rumine) (-42, -1058)
  image: reports/visual-qa/w13/oldtown/v-w11-12c-rumine-portico.png
  fix: Correct the Vaud shield canvas/texture typography to 'LIBERTE ET PATRIE' and give the Palais de Rumine left wing dome a textured weathered slate/copper roof material.
- **low** [oldtown] Lady Justice atop Fontaine de la Justice and its red flower ring remain blocky geometric primitives, and a grey cobblestone wedge still protrudes at the downhill edge of the octagonal stone base. — Place de la Palud (-48.8, -843.3)
  image: reports/visual-qa/w13/oldtown/v-w11-27-fountain.png
  fix: Replace Lady Justice with a sculpted detailed figure, soften the flower bed geometry, and embed the octagonal basin cleanly into the sloped cobblestones without a protruding flap.

## props

- **high** [gare] Although the M2 stairwell replaced the stone block in front of McDonald’s, a long ~1.5 m freestanding mottled-stone wall still cuts across the flat Place de la Gare plaza in front of Interdiscount and Salt, and two freestanding mottled-stone U-shaped walls remain on the cobbled Rue du Petit-Chêne square. _(systemic, ×3)_ — Place de la Gare (-433.8, -364.6)
  image: reports/visual-qa/w13/gare/p093-unnamed-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-07-plaza-stone-wall.png
  fix: Drop remaining stray barrier=wall mottled-stone wall blocks on the flat Place de la Gare north plaza (in front of Interdiscount/Salt) and the Rue du Petit-Chêne pedestrian square.
- **high** [flon] A stone drinking-fountain trough sits directly across the cobblestone footpath blocking the rider's path on Esplanade de Montbenon, while two tall tree trunks grow straight through the curved stone coping and inside the water basin of the adjacent circular reflecting pool. — Esplanade de Montbenon (-453.6, -678.6)
  image: reports/visual-qa/w13/flon/p098-unnamed-chase.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-10-montbenon-fountain.png
  fix: Offset the OSM drinking fountain prop at (-454, -678) clear of footway 333444141 onto the plaza verge, and exclude procedural/OSM trees from inside fountain and water-basin polygons.
- **high** [ouchy] A wooden park bench sits directly in the middle of the paved Quai de Belgique promenade path, clipping straight through the cyclist's left leg and handlebars. _(systemic, ×1)_ — Quai de Belgique (-293.5, 819.4)
  image: reports/visual-qa/w13/ouchy/p102-quai-de-belgique-chase.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-13.png
  fix: Enforce minimum lateral clearance from pedestrian/cycle promenade centerlines when placing OSM benches so benches sit along the grass or parapet verge rather than blocking the path.
- **medium** [flon] Although the duplicate Place de l'Europe totem was removed, a white Bel-Air transit totem still stands right on the yellow crosswalk/kerb edge at Place Bel-Air (p048-right), parked bicycles still sit directly on green lawn along Rue des Côtes-de-Montbenon (v-flon-w12-18-ex2), and a litter bin perches on a jagged grass slope behind a parapet on Avenue Jules-Gonin (p090-right). _(systemic, ×3)_ — Place Bel-Air / Rue des Côtes-de-Montbenon / Avenue Jules-Gonin (-363.6, -899.9)
  image: reports/visual-qa/w13/flon/p048-place-bel-air-right.png
  fix: Exclude transit totems from crosswalks and bus bays (moving the Bel-Air totem onto the sidewalk), and restrict bicycle racks and litter bins to flat paved sidewalks.
- **medium** [ouchy] The Tour Haldimand bus shelter on Avenue du Général Guisan still sits directly on green grass without a paved sidewalk pad (v28b), and an overhead catenary/span wire on Avenue du Denantou passes straight into an upper-floor apartment window (p051-right). _(systemic, ×2)_ — Avenue du Général Guisan / Avenue du Denantou (588.2, 844.9)
  image: reports/visual-qa/w13/ouchy/v28b-w12-28-bus-shelter-right.png
  fix: Place paved concrete waiting pads beneath roadside bus shelters that sit on grass verges, and anchor span wires to solid masonry piers between windows rather than directly through glazing.
- **medium** [stfrancois] Vertical pole-mounted roadside signs at the east end of Grand-Pont still display broken placeholder faces—a cream vertical rounded rectangle with a thick kinked black bar. _(systemic, ×2)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-21.png
  fix: Fix the road-sign texture atlas mapping in src/world/props so valid Swiss VSS traffic sign graphics appear at Grand-Pont east.
- **medium** [gare] Place de la Gare’s north transit frontage still lacks authentic tl glass bus shelters and stop totems along the bus bays. — Place de la Gare (-414.1, -354.2)
  image: reports/visual-qa/w13/gare/verify/cu05_w12_19_plaza_north_wide.png
  fix: Place authentic tl glass bus shelters and stop totems along the north Place de la Gare bus bays.
- **medium** [oldtown] A café table with two seated patrons, chairs, and a wooden park bench still stand directly in the bare sloped asphalt lane of Rue du Clos-de-Bulle beside a blank grey windowless wall. — Rue du Clos-de-Bulle (-283.6, -1078.2)
  image: reports/visual-qa/w13/oldtown/p061-rue-du-clos-de-bulle-chase.png
  fix: Restrict café seating clusters and benches to level sidewalk/plaza paving beside active shopfront doors rather than bare sloped asphalt lanes next to windowless walls.

## traffic

- **high** [slopes] Parked white cars clip bumper-to-fender beside an oversized parking-lot zebra crossing, while elsewhere a white SUV drives sideways up the Avenue d'Ouchy underpass abutment, a blue SUV cuts into a beige garage corner on Avenue Edouard-Rod, a white SUV parks fully on the sidewalk on Chemin Antoine-de-Chandieu, and moving cars clip bumper-to-side at the Avenue d'Ouchy intersection. _(systemic, ×5)_ — (unnamed — Ouchy / Jordils parking lot) (-376.7, 487)
  image: reports/visual-qa/w13/slopes/custom/c03-p170-zebra-car-overlap.png · crop: reports/visual-qa/w13/slopes/crops/slopes-w13-03-cars-overlap-zebra.png
  fix: Enforce non-overlapping OBB spacing on static parked vehicles (p170) and keep parked slots off sidewalks (p099), clamp AI traffic splines strictly inside carriageways near the Avenue d'Ouchy underpass (p022) and Avenue Edouard-Rod garage (p134), and resolve intersection yielding overlaps on Avenue d'Ouchy (v-slopes-w12-23).
- **high** [gare] Several vehicles sink nose-down into sloped sidewalks or perch onto raised pale concrete pedestrian plazas, including a white sedan buried nose-first into the sloped sidewalk beside a tree on Rue du Simplon (p158) and cars sunk or perched on sidewalks along Avenue de la Gare (p075, p078). _(systemic, ×4)_ — Rue du Simplon (-199.1, -158.2)
  image: reports/visual-qa/w13/gare/p158-rue-du-simplon-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-16-car-sunk-in-sidewalk.png
  fix: Constrain vehicle parking and lane trajectories strictly to carriageway surfaces below sidewalk kerbs and orient car pitch/height to the local carriageway plane.
- **high** [ouchy] Parked and corner cars still clip directly into neighboring vehicles—a light-blue sedan's trunk jams into a dark-grey sedan at the Chemin des Mouettes corner while another sedan sits on the shopfront sidewalk (p003, f06), and three cars overlap side-by-side in the Chemin de Roseneck parking lot (p015-left). _(systemic, ×3)_ — Chemin des Mouettes / Chemin de Roseneck (-751.9, 543.7)
  image: reports/visual-qa/w13/ouchy/p003-chemin-des-mouettes-chase.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-15.png
  fix: Enforce strict bounding-box overlap rejection across both parked and moving vehicles at tight corners and parking lots, and clip parking bays clear of sidewalks and shopfronts.
- **medium** [ouchy] Although car interiors, mirrors, grilles, flush taillights, and Swiss VD plates are much improved, vehicles still show polygonal vertical shading creases across fenders and C-pillars (p145, p105-right) and featureless blank cargo-van rear doors (v14b). _(systemic, ×12)_ — Quai d'Ouchy / Quai de Belgique / Chemin de Roseneck (225.2, 882.8)
  image: reports/visual-qa/w13/ouchy/p145-quai-d-ouchy-chase.png
  fix: Smooth vertex normals across car fenders and C-pillars (with clean crease edges only along true beltlines) and add rear door seams and glass detail to cargo vans.
- **medium** [stfrancois] Although vehicles gained mirrors, grilles, and interiors, the procedural station-wagon/minivan model still has an overly pinched, sharply vertical flat-backed rear tailgate and quarter profile. _(systemic, ×4)_ — Rue Marterey (321.3, -680.4)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-20.png
  fix: Soften and widen the D-pillar, roof taper, and tailgate curvature on the procedural station-wagon/minivan vehicle mesh.

## people

- **high** [gare] Pedestrians walk directly into the new sunken M2 Lausanne-Gare stairwell pit and clip straight through its glass balustrade and handrail (and another pedestrian clips directly through the cyclist’s front wheel). — Place de la Gare (-344.6, -370.3)
  image: reports/visual-qa/w13/gare/p088-unnamed-chase.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-06-m2-stairwell-pedestrian-clip.png
  fix: Add the M2 Lausanne-Gare stairwell footprint from metro.json to the pedestrian exclusion mask so walkers route around the balustrade rather than through it, and enforce avoidance around the player bike.
- **high** [oldtown] A male pedestrian's light-blue white-spotted shirt pattern bleeds onto both his grey pelvis/groin region (making him look like he is wearing polka-dot briefs over trousers) and his blue baseball cap. _(systemic, ×1)_ — Rue Louis-Auguste-Curtat (231.4, -965.7)
  image: reports/visual-qa/w13/oldtown/p092-rue-louis-auguste-curtat-chase.png · crop: reports/visual-qa/w13/oldtown/crops/oldtown-w13-13-pedestrian-polkadot-bleed.png
  fix: Restrict procedural fabric patterns (dots/stripes) in the pedestrian shader strictly to torso/dress UV or vertex-part masks, excluding the pelvis/trouser mesh and headwear/caps.
- **medium** [flon] Although bench-seated pedestrians on Rue du Grand-Pont now sit cleanly in front of backrests, a red-dressed pedestrian clips halfway inside a corner stone spire beside Place de l'Europe (p078-right), another walks straight through parked bicycles (x-w13-first-person), and pedestrians still walk across steep unpaved grass slopes (p178) or half-sunk behind asphalt humps (p048-right). _(systemic, ×4)_ — Place de l'Europe / Rue du Petit-Chêne / Place Bel-Air (-273.4, -696)
  image: reports/visual-qa/w13/flon/p078-place-de-l-europe-right.png
  fix: Keep pedestrian nav paths clear of building/wall corners, bike racks, and steep unpaved grass embankments.
- **medium** [slopes] A walking pedestrian's dark thigh mesh pokes straight through a rectangular hole in the front of her white dress skirt on Avenue d'Ouchy, while another pedestrian stands inside the asphalt carriageway and a third clips tightly behind the Jordils bus totem. _(systemic, ×3)_ — Avenue d'Ouchy (-216.7, 21.7)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-23-ex2.png
  fix: Widen skirt swing clearance / skinning weights so walking thighs never poke through dresses, keep idle pedestrians strictly on sidewalks outside carriageways (v-slopes-w12-23), and expand bus-totem clearance radius (p142).
- **medium** [stfrancois] While zombie raised arms and detached backpacks are gone, close-up pedestrians still show a white shoulder-bag strap clipping and z-fighting diagonally through a black t-shirt, stark pale shaved-haircap bands separating abruptly from tan scalps/necks, and patterned-shirt dots bleeding onto the lower neck. _(systemic, ×3)_ — Ruelle de Bourg & Avenue de Béthusy (141, -678.5)
  image: reports/visual-qa/w13/stfrancois/p110-ruelle-de-bourg-chase.png
  fix: Offset crossbody bag straps cleanly outside torso cloth meshes, blend shaved-haircap UV edges smoothly into skin tone, and clamp shirt pattern UVs below the collar seam.
- **medium** [gare] Although less common than in round 4, pairs of pedestrians still occasionally walk straight through each other on Place de la Gare. _(systemic, ×2)_ — Place de la Gare (-261.9, -342.6)
  image: reports/visual-qa/w13/gare/verify/w12_02-p075-avenue-de-la-gare-right.png
  fix: Strengthen pedestrian-to-pedestrian lateral avoidance on wide plazas so walkers never intersect torsos or legs.
- **medium** [oldtown] Although pedestrian spacing improved dramatically on squares and the Curtat corridor, a walker still stands directly ahead of the rider's front wheel inside narrow Passage de l'Hôtel de Ville. _(systemic, ×2)_ — Passage de l'Hôtel de Ville (-81.1, -845.3)
  image: reports/visual-qa/w13/oldtown/v-w11-22-passage-hdv.png
  fix: Enforce player clearance and lateral sidestepping inside narrow covered passages such as Passage de l'Hôtel de Ville.
- **low** [ouchy] A seated pedestrian on a Débarcadère bench shows backpack straps clipping through the torso and an oversized mushroom-cap hair mesh (p160), while pedestrians on narrow footpaths still walk head-on into the cyclist's space (p048, p092). _(systemic, ×4)_ — Débarcadère d'Ouchy / Chemin de la Vuachère (-520.8, 997.5)
  image: reports/visual-qa/w13/ouchy/p160-unnamed-chase.png
  fix: Offset seated pedestrian backpacks clear of the torso/bench backrest, refine the rounded afro/cap hair proportions, and add personal-space avoidance around the player bike on narrow footpaths.

## trees

- **high** [ouchy] A pale tree trunk still pierces straight through the wooden shed roof eaves on Chemin de Roseneck (v14b), and tree trunks still stand directly on narrow gravel park paths (v14, p055) and paved sidewalks (p038, p017). _(systemic, ×5)_ — Chemin de Roseneck / Parc du Denantou / Chemin du Pont-du-Diable (-406.1, 508.6)
  image: reports/visual-qa/w13/ouchy/v14b-w12-14-roseneck-shed.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-16.png
  fix: Expand building/shed tree-exclusion masks by at least 1 m beyond roof eaves overhangs and enforce at least 1.5 m trunk clearance from all gravel footpath and sidewalk centerlines.
- **high** [gare] A mature tree trunk still grows straight through the blue shopfront awning of ‘Le Sémaphore’ on Avenue d’Ouchy, while other trees remain inside an asphalt courtyard on Avenue de Florimont (p147-left), fused with a streetlight pole (p056), and directly in narrow sidewalks (p144). _(systemic, ×4)_ — Avenue d’Ouchy (-56.8, -210)
  image: reports/visual-qa/w13/gare/verify/w12_11_ex-p111-avenue-d-ouchy-left.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-14-tree-through-awning.png
  fix: Enforce minimum trunk clearance from building facades/awnings (>= 2.0 m), utility poles (>= 1.0 m), and narrow footpaths.
- **medium** [ouchy] Although purple interior twigs are fixed, hedges still expose smooth dark untextured ovoid blob cores beneath sparse leaves (v30, p060-right), and promenade plane-tree trunks remain straight untapered cylinders (v30b, p164). _(systemic, ×10)_ — Sentier des Rives du Lac / Parc Olympique / Quai de Belgique (663.3, 1044.3)
  image: reports/visual-qa/w13/ouchy/v30-w12-30-p144-right.png
  fix: Texture hedge inner cores with mottled leaf-depth normal/albedo and increase outer leaf-card coverage, and add subtle root flare and upward trunk taper to promenade plane trees.
- **medium** [oldtown] Although tree trunks and limbs are now smoother and curved, close-up foliage cards along footpaths still show harsh alpha-cutout leaf silhouettes. _(systemic, ×6)_ — Unnamed footway near Chemin du Calvaire (442.3, -1268.5)
  image: reports/visual-qa/w13/oldtown/v-w11-25-tree-limbs.png
  fix: Soften alpha-to-coverage / mip alpha filtering on close-up foliage cards to reduce harsh leaf-edge shimmer.
- **low** [flon] Several Montbenon and Chauderon conifers still read as slightly stacked flat horizontal discs (v-flon-w12-30, p114-right), and a stray green shrub clips straight out of a blank grey building wall on Chemin de Préville (p166). — Pont Chauderon / Montbenon / Chemin de Préville (-814.4, -811.6)
  image: reports/visual-qa/w13/flon/verify/v-flon-w12-30.png
  fix: Give conifer crowns more varied organic branch volume and cull shrubs that intersect building footprints (p166).
- **low** [slopes] Circular gravel tree-pit rings on the sloping Crêt de Montriond esplanade still hover slightly along their downhill edges, casting dark crescent gaps. — (unnamed — Crêt de Montriond) (-752.8, 3.3)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-20-ex2.png
  fix: Conform tree-pit ring vertices to the local terrain slope (or sink outer rim skirts 15 cm into the ground) on sloped esplanades.

## signs

- **high** [gare] Projecting shopfront awnings still slice straight across the bottom half of wall-mounted shop sign lettering (‘ROBERTO PESI’, ‘AUX DÉLICES’, ‘MR SHARK BARBER & TATTOO’, ‘Le Sémaphore’), even though procedural arch collisions behind shopfronts are now fixed. _(systemic, ×5)_ — Rue du Midi (-56.9, -458)
  image: reports/visual-qa/w13/gare/p024-rue-du-midi-left.png · crop: reports/visual-qa/w13/gare/crops/gare-w13-09-awning-slices-sign.png
  fix: Offset wall-mounted fascia signage above the shopfront awning mounting line (or lower/suppress awnings where a sign board occupies the same vertical band).
- **high** [flon] Two different shop names ('Dubaï Fast Food' and 'SIAM THAÏ FOOD LAUSANNE') are rendered overlapping directly on top of each other as garbled white text on the same red awning on Rue du Grand-Pont, beside a diagonal beige stucco wedge slicing across the neighbouring storefront glazing. — Rue du Grand-Pont (-307.1, -854.1)
  image: reports/visual-qa/w13/flon/p054-rue-du-grand-pont-left.png · crop: reports/visual-qa/w13/flon/crops/flon-w13-12-awning-overlap.png
  fix: Deduplicate or assign distinct non-overlapping awning bays when adjacent OSM shops share a façade span on Rue du Grand-Pont so two shop names never print on the same awning valance.
- **medium** [oldtown] Although black arch hoops no longer hit Place de la Palud shop signs, adjacent awning labels overlap and garble each other ('Dubaï Fast Food' on top of 'SIAM THAÏ FOOD LAUSANNE'), 'Le Comptoir des 3 Places' overhangs past its corner into mid-air, 'Cave du Chau   n' splits with missing letters, duplicate 'Kiehls' signs stack vertically, a red awning juts past a corner on Rue du Valentin, and florist interiors remain blocky colored cubes. _(systemic, ×10)_ — Rue du Grand-Pont / Place de la Palud / Place René Auberjonois (-307.1, -854.1)
  image: reports/visual-qa/w13/oldtown/p141-rue-du-grand-pont-right.png
  fix: Prevent overlapping shopfront/awning assignments on the same bay (p141), clamp fascia and awning widths strictly to building facade corners (p132, p057), deduplicate stacked signs (Kiehls), fix split glyph runs (Cave du Chaudron), and replace blocky florist cube stacks (v-w11-18).
- **low** [stfrancois] Shopfront fascia signs still clip or misalign in several spots: SWAROVSKI lettering collides with the top frame of the left shop window on Rue de Bourg (beside a protruding brown doorway overlapping that window), Allegoria Institut de Beauté is hidden behind the Rue Étraz storefront lip, COUP DE CHAPEAU sits behind a tree trunk, and BG café floats above a first-floor window. _(systemic, ×4)_ — Rue de Bourg, Rue Étraz & Avenue Benjamin-Constant (53.7, -655.9)
  image: reports/visual-qa/w13/stfrancois/p117-rue-de-bourg-left.png
  fix: Center fascia lettering strictly inside clear transom bands above shop frames, mount wall signs proud of protruding bays, and clamp sign elevation below first-floor windows.
- **low** [ouchy] The blue 'P' icon texture on the side of the beige Quai d'Ouchy roadside parking meter is still horizontally mirrored ('q'). _(systemic, ×1)_ — Quai d'Ouchy (379.8, 943)
  image: reports/visual-qa/w13/ouchy/v32-w12-32-parking-meter.png
  fix: Flip the horizontal UV mapping on the parking-meter side panel so the blue 'P' reads correctly.

## docks

- **high** [ouchy] Newly raised glaring white-cream quay coping slabs along Quai de la Nautique and the Beau-Rivage quay tip stand ~0.4–0.6 m above the footpath ground height without matching collision/pedestrian elevation, swallowing the cyclist's entire wheels/lower legs and sinking pedestrians waist-deep into solid concrete while leaving a jagged sunken gully down the breakwater center. _(systemic, ×6)_ — Quai de la Nautique / Beau-Rivage quay / Tour Haldimand promenade (-835.3, 924.4)
  image: reports/visual-qa/w13/ouchy/f04-p157-nautique-sunk.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-01.png
  fix: Keep quay coping top elevation flush with the adjacent paved footpath/heightfield (or raise the underlying jetty deck & terrain/collision height to match the coping) and tone down the bright flat cream coping albedo with stone-block joints.
- **high** [ouchy] An OSM lakeside pier/pontoon footway (way 68906789) inside the Ouchy harbor basin has no pier deck rendered beneath it, dropping the cyclist straight into open Lake Geneva water at y = 371.8 m surrounded by oversized white splash dots and concentric ripple rings. — Débarcadère d'Ouchy (OSM footway 68906789) (-576.2, 985.8)
  image: reports/visual-qa/w13/ouchy/f05-p159-lake-footway.png · crop: reports/visual-qa/w13/ouchy/crops/ouchy-w13-02.png
  fix: Either render the floating/timber jetty deck for OSM footway 68906789 above lake level (y >= 372.6 m) or exclude water-overhanging unbuilt pier footways from the rideable road/footway network.
- **medium** [ouchy] Cap de Vaudaire still terminates in an unpaved lumpy pale-beige sandbar mound instead of a paved stone quay head (v11c), and Sentier des Rives du Lac ends along a coarse bare tan shoreline spit (p167). _(systemic, ×2)_ — Cap de Vaudaire / Sentier des Rives du Lac (-539.1, 1063.5)
  image: reports/visual-qa/w13/ouchy/v11c-w12-11-cap-vaudaire-tip.png
  fix: Close the Cap de Vaudaire jetty tip with a level stone-paved quay head and clean masonry edging down to the lake.
- **low** [ouchy] Lakeside concrete parapet walls on Jetée d'Osches (v33) and Cap de Vaudaire (v16) still terminate in abrupt stark rectangular blocks beside narrow bright-green grass edges. _(systemic, ×2)_ — Jetée d'Osches / Cap de Vaudaire (-656.5, 1028.5)
  image: reports/visual-qa/w13/ouchy/v33-w12-33-jetee-osches.png
  fix: Terminate lakeside parapet walls with tapered stone end piers flush with promenade paving.

## rider-bike

- **medium** [flon] While the rider's reworked fingers, thumb, and first-person handlebars look much more convincing, the reworked black backpack shoulder strap arcs floating ~4 cm off the rider's white T-shirt side/ribcage with visible daylight underneath, and a slight stepped offset remains at the black quill-stem clamp from the side angle. — Esplanade du Flon (-501.1, -826)
  image: reports/visual-qa/w13/flon/verify/v-flon-w12-29.png
  fix: Hug the backpack shoulder strap curve flush against the rider's torso/ribcage mesh and blend the quill stem seamlessly into the handlebar clamp.
- **low** [gare] The very bottom contact patch of the bicycle’s front tire slightly sinks into the flat Place de la Gare asphalt by a few centimetres. — Place de la Gare (-365, -344)
  image: reports/visual-qa/w13/gare/verify/rider_front_closeup.png
  fix: Raise the front wheel hub offset by ~3–4 cm (or align wheel contact radius to the ground plane) so the front tire rests cleanly on top of flat asphalt.
- **low** [oldtown] In side view, the rear of the brown sprung saddle still protrudes slightly behind the seated rider's pelvis. — Place de la Palud (-52, -846)
  image: reports/visual-qa/w13/oldtown/v-w11-28b-rider-side.png
  fix: Shift the rider's seated hip root back ~6–8 cm onto the sprung saddle center.
- **low** [ouchy] Although the rider's hands, fingers, backpack, and first-person handlebars now look natural, the white t-shirt sleeves still bulge slightly as puffy rounded deltoid caps when seen head-on. — Place du Port (-440, 797)
  image: reports/visual-qa/w13/ouchy/v00-rider-front.png
  fix: Relax the upper-sleeve deltoid profile slightly so the t-shirt drapes more smoothly from shoulder seam to upper arm.

## grass

- **medium** [flon] Bright green grass patches and strips still bleed directly across paved pedestrian plazas and sidewalks on Place des Pionnières (p065), Voie du Chariot (p021), Place de l'Europe (p078-left), and Flon (p031), while Allée Ernest-Ansermet park paths still lack granite edging along the lawn seam (v-flon-w12-20). _(systemic, ×6)_ — Place des Pionnières / Voie du Chariot / Place de l'Europe / Montbenon (-164.1, -711.6)
  image: reports/visual-qa/w13/flon/p065-place-des-pionnieres-chase.png
  fix: Strictly mask grass colour and blades out of paved pedestrian plaza and sidewalk polygons on Place des Pionnières, Flon, and Place de l'Europe, and add low granite edging along Montbenon park paths.
- **medium** [slopes] Roadside shrubs still expose a faceted dark-green inner shell through sparse top foliage cards on Chemin du Trabandan, hedges sit directly in front of residential entrance doors, and street trees still grow straight out of bare paved asphalt with no tree pits. _(systemic, ×6)_ — Chemin du Trabandan (691.8, -71)
  image: reports/visual-qa/w13/slopes/verify/v-slopes-w12-19.png
  fix: Add denser top leaf cards to fully mask the inner shrub shell (v-slopes-w12-19), clear hedges within 1.5 m of residential door placements (p108-right, p150-left), and add tree pits around trees standing in bare asphalt/sidewalks (p081-left, p127, p138-right, p150-right).
- **low** [ouchy] Park lawn borders meeting gravel plazas on Quai de Belgique still show coarse polygonal zigzags (v34), and lumpy grey terrain mounds still bulge between buildings on Rue du Lac (v34b) and beside Chemin de Cyrano (p130). _(systemic, ×3)_ — Quai de Belgique / Rue du Lac / Chemin de Cyrano (-352.4, 806.3)
  image: reports/visual-qa/w13/ouchy/v34-w12-34-lawn-border-left.png
  fix: Smooth or edge lawn-to-gravel park borders with low stone kerbs and smooth out lumpy terrain mounds beside urban sidewalks.

## sky-light

- **medium** [oldtown] Sunlit pale plaster facades on Place Bel-Air, Place du Tunnel, and Rue Louis-Auguste-Curtat still blow out to glaring near-pure white, washing out window frames and mullions. _(systemic, ×7)_ — Place Bel-Air (-361.9, -898.8)
  image: reports/visual-qa/w13/oldtown/v-p126-place-bel-air-left.png
  fix: Cap peak albedo on pale plaster/stucco materials (<= 0.72) or soften the highlight shoulder in tone mapping so sunlit white buildings retain mullion contrast.
- **low** [stfrancois] Sunlit pale concrete terraces and plazas around Mon-Repos and Rue Marterey still blow out slightly near-white in direct sunlight, and while first-person rider hands/fingers are much improved, forearms remain smooth and untextured. _(systemic, ×3)_ — Parc de Mon-Repos / Rue Marterey (692.9, -634.8)
  image: reports/visual-qa/w13/stfrancois/verify/v-stfrancois-w12-28.png
  fix: Lower peak albedo on pale concrete paving slightly so sunlit slabs keep surface grit, and add subtle skin shading/texture to first-person rider forearms.
