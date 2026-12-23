# Visual QA findings (w9)

Zones: flon (35), gare (23), oldtown (32), ouchy (29), slopes (28), stfrancois (30)

| owner | high | medium | low |
|---|---|---|---|
| buildings | 22 | 19 | 3 |
| roads | 20 | 3 | 4 |
| traffic | 15 | 2 | 0 |
| hero-buildings | 14 | 3 | 2 |
| terrain | 10 | 4 | 0 |
| rider-bike | 5 | 3 | 0 |
| trees | 3 | 5 | 0 |
| metro | 3 | 0 | 0 |
| people | 2 | 4 | 0 |
| docks | 2 | 1 | 0 |
| rail | 2 | 0 | 0 |
| props | 1 | 5 | 3 |
| signs | 1 | 3 | 3 |
| sky-light | 1 | 2 | 2 |
| grass | 1 | 2 | 1 |
| boats | 0 | 1 | 0 |

## buildings

- **high** [oldtown] Crisp white or black dashed z-fighting/UV-bleed seams run vertically and horizontally across building facades and window trims, and horizontal rustication lines slice straight through window glass. _(systemic, ×40)_ — Rue Saint-Martin (257.7, -1184.7)
  image: reports/visual-qa/w9/oldtown/p021-rue-saint-martin-right.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-15-facade-dashed-seams.png
  fix: Add UV padding/bleed margins or clamp sampling in the procedural facade shader/atlas to eliminate 1-px white/black dashed border artifacts, and mask wall rustication grooves out of window glass regions.
- **high** [stfrancois] Crisp 1-pixel horizontal white dotted seam lines slice across procedural building facades and straight through glass windows on dozens of buildings throughout the district. _(systemic, ×22)_ — Escaliers des Grandes-Roches (169.2, -778.1)
  image: reports/visual-qa/w9/stfrancois/p021-escaliers-des-grandes-roches-right.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-09-facade-horizontal-seams.png
  fix: Fix the rustication/floor-band UV wrapping, normal-map edge filtering, or thin coplanar molding-strip z-fighting in the procedural facade shader/mesh so horizontal bright aliasing lines do not appear across walls and windows.
- **high** [gare] Ground-floor shopfronts and awnings are systematically misplaced on sloped streets — jutting diagonally into lanes, sunk to ankle/knee height so pedestrians walk through them, double-layered over arched windows, or overlapping with z-fighting sign text. _(systemic, ×18)_ — Rue du Petit-Chêne (-308.7, -450.5)
  image: reports/visual-qa/w9/gare/p012-rue-du-petit-chene-chase.png · crop: reports/visual-qa/w9/gare/crops/gare-06-petit-chene-shopfront-awnings.png
  fix: Anchor each shopfront bay and awning to the local ground elevation at the bay midpoint (using terrain height + clearance height for awnings), align shopfront boxes flush with the building facade normal, and suppress procedural ground-floor arches where a shopfront is placed.
- **high** [stfrancois] Shopfront awnings on sloped streets are placed at knee-to-waist height (or sunk directly into the cobblestones) blocking pedestrian lanes, while shop fascia signs float across mid-window glass or sink into the street at ankle height. _(systemic, ×18)_ — Rue de Bourg (109.5, -644.5)
  image: reports/visual-qa/w9/stfrancois/p072-rue-de-bourg-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-03-rue-de-bourg-low-awnings.png
  fix: Sample terrain elevation per shopfront bay (instead of using a single building-minimum or base height) when computing ground-floor height, awning mount y (minimum ~2.6-3.0 m above local sidewalk), and fascia sign y (~3.0-3.4 m above local sidewalk).
- **high** [flon] Ground-floor retail along Voie du Chariot, Esplanade du Flon (Les Mercier, La Miroiterie), Rue du Port-Franc, and Rue du Grand-Chêne (including Lausanne Palace) renders as dead matte-charcoal or empty outline slabs instead of reflective glazed shopfronts—and on Rue de Genève (`p033`) a giant grey block occludes five bays of arches. _(systemic, ×14)_ — Voie du Chariot (-605.7, -834)
  image: reports/visual-qa/w9/flon/p020-voie-du-chariot-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-17-dead-storefronts.png
  fix: Replace solid dark charcoal ground-floor placeholders on Flon hero/commercial blocks and Rue du Grand-Chêne with reflective glazed vitrines, recessed entrances, warm lit interiors, and shop signage; remove the protruding grey occlusion box on Rue de Genève (`p033`).
- **high** [flon] Thin horizontal bright-white or black dotted seam lines cut continuously across procedural building façades, doors, and windows throughout the district. _(systemic, ×12)_ — Voie du Chariot (-647.9, -849.4)
  image: reports/visual-qa/w9/flon/p017-voie-du-chariot-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-19-facade-seams.png
  fix: Eliminate tiny hairline T-junctions or atlas-tile bleed between stacked floor strips in the procedural facade shader/mesh builder (clamp UVs inside tile margins and weld floor vertices).
- **high** [oldtown] Shop awnings on sloped streets are placed at knee, ankle, or wheel-hub height, protruding across sidewalks like low troughs and colliding directly with the bicycle and chase camera. _(systemic, ×12)_ — Rue Mauborget (-366.5, -937.3)
  image: reports/visual-qa/w9/oldtown/p058-rue-mauborget-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-04-buried-awnings.png
  fix: Compute each awning's elevation from the local ground heightfield along its specific facade segment (ensuring >= 2.5 m clearance above the highest pavement point beneath it) rather than using the building's downhill base floor height.
- **high** [oldtown] Protruding shopfront glass boxes and fascia signs (such as BANG & OLUFSEN and MAISON TRICOT) detach ~1.5 m outside historic facades and overlap upper-story shutters and windows. _(systemic, ×8)_ — Rue William-Haldimand (-293.6, -901.6)
  image: reports/visual-qa/w9/oldtown/p060-rue-william-haldimand-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-05-detached-storefront.png
  fix: Flush-mount storefront bays into the actual facade wall plane (clamping outward extrusion to <= 0.15 m) and clip storefront height strictly below the first-floor window sill line at the local terrain height.
- **high** [oldtown] Major historic and civic buildings including Église Saint-Laurent and the west block of Place de la Riponne render as giant, windowless beige or grey concrete monoliths with blank garage recesses. _(systemic, ×8)_ — Rue Adrien-Pichard / Place Saint-Laurent (-256.8, -889.7)
  image: reports/visual-qa/w9/oldtown/p105-rue-adrien-pichard-right.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-10-st-laurent-monolith.png
  fix: Add proper architectural facade generation for churches/historic stone buildings (arched windows, portals, pilasters, roof cornices) so OSM church/civic footprints do not fall back to blank untextured concrete/garage blocks.
- **high** [flon] Unsupported flat canopies, triangular roof overhangs, and dark eave/lamp shards float detached in mid-air above streets and between buildings, alongside spiky terrain shards on Chemin de Mornex. _(systemic, ×6)_ — Chemin de Mornex (-687.7, -558)
  image: reports/visual-qa/w9/flon/p102-chemin-de-mornex-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-09-floating-canopy.png
  fix: Audit procedural roof/canopy overhang generation and clipped building-part extrusion so detached roof polygons and orphaned overhanging slabs are anchored to walls or culled.
- **high** [stfrancois] Two procedural buildings severely intersect and z-fight across the lower two stories creating chaotic double window grids, flanked by giant blank charcoal/olive ground-floor boxes and a protruding grey concrete wall blocking the sidewalk. _(systemic, ×6)_ — Rue Caroline (360, -780)
  image: reports/visual-qa/w9/stfrancois/p030-rue-caroline-right.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-04-rue-caroline-building-clip.png
  fix: Deduplicate or boolean-resolve overlapping OSM building and building:part footprints before extrusion, and avoid generating unwindowed blank ground-floor plinth boxes or thin protruding wall slivers onto sidewalks.
- **high** [flon] The Bel-Air / Terrasse Jean-Monnet rooftop deck renders as a gigantic flat blurry satellite-orthophoto slab that clips the rider's right side on top (`p039`) while trapping the lower passage (`p036`) underneath an untextured beige ceiling. _(systemic, ×4)_ — Terrasse Jean-Monnet (-334.7, -855.8)
  image: reports/visual-qa/w9/flon/p039-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-03-terrasse-slab.png
  fix: Replace the stretched low-res ortho-photo roof on the Terrasse Jean-Monnet / Bel-Air terrace deck with tiled terrace paving, proper 3D parapets/planters, and separate navigable elevation layers for the upper terrace vs lower Flon streets.
- **high** [gare] Adjacent buildings clip diagonally into one another while the dark asphalt road swells upward into ground-floor storefronts with no curbs or sidewalks on Rue du Simplon, and pedestrian stop p002-unnamed spawns completely inside a building interior. _(systemic, ×4)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w9/gare/p081-rue-du-simplon-right.png · crop: reports/visual-qa/w9/gare/crops/gare-14-simplon-building-clip-sunk.png
  fix: Ensure building extrusions remain strictly vertical without skewed walls, carve proper curb/sidewalk clearances along Rue du Simplon, and clip pedestrian/cycleway ways out of overlapping building footprints.
- **high** [oldtown] The rider and bicycle clip halfway inside an arched building wall along a jaggedly stepped footpath, and several narrow footways route directly through building walls or blind concrete slots. _(systemic, ×4)_ — Terrasse Jean-Monnet (-303.2, -823.8)
  image: reports/visual-qa/w9/oldtown/p106-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-02-rider-in-wall.png
  fix: Clamp road/footway ribbons and spawn/collision clearance outside building footprints (with a minimum offset from facades) and verify building colliders prevent the rider from intersecting facade planes.
- **high** [slopes] Paper-thin horizontal beige roof/terrace slabs float completely unsupported in mid-air across sloped streets and over the SBB rail yard. _(systemic, ×4)_ — Avenue de l'Eglise-Anglaise (-179.7, 31.3)
  image: reports/visual-qa/w9/slopes/custom/c04-p051-floating-slab.png · crop: reports/visual-qa/w9/slopes/crops/slopes-03-floating-slab.png
  fix: Clip cantilevered building roof/terrace parts to valid supported building footprints, give deck/bridge slabs proper structural thickness and parapets, and drop orphaned zero-thickness roof polygons.
- **high** [ouchy] Lakeside pavilions and kiosks use paper-thin, zero-thickness untextured tan canopy/butterfly roof planes that hover above the walls with visible dark gaps and no supporting columns. _(systemic, ×3)_ — Débarcadère d'Ouchy (unnamed) (-487.4, 975.7)
  image: reports/visual-qa/w9/ouchy/p147-unnamed-left.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-07.png
  fix: Extrude overhanging pavilion/kiosk roofs with realistic slab thickness, fascia edges, soffit materials, and structural columns seated flush on the walls and ground.
- **high** [slopes] Buildings overlap and dead-end mapped pedestrian/bike passages, leaking bright vertical daylight slits through corner wall gaps and leaving floating horizontal white bars on blank walls. _(systemic, ×3)_ — (unnamed) (-467.9, 92)
  image: reports/visual-qa/w9/slopes/p058-unnamed-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-12-wall-blocks-path.png
  fix: Carve ground-floor passage portals where OSM footways pass under buildings (covered=yes/tunnel=building_passage), weld adjoining building wall corners to remove daylight slits, and remove orphaned wall-ledge bars.
- **high** [flon] On steep cobbled lanes, level ground-floor storefronts and awnings fail to step down with the street slope, exposing dark hollow triangular voids underneath on the left while clipping doors diagonally on the right. _(systemic, ×2)_ — Ruelle Grand-Saint-Jean (-179.1, -839.3)
  image: reports/visual-qa/w9/flon/p051-ruelle-grand-saint-jean-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-20-steep-undercut.png
  fix: Extend building plinth/basement walls well below the lowest street corner on sloped ways and step shopfront bays along the grade so no hollow undercut voids open beneath awnings.
- **high** [oldtown] Projecting concrete and iron balconies jut out at chest and head height directly across the walkable footpath, trapping the rider and slicing across the chase camera. _(systemic, ×2)_ — Promenade de la Solitude (299.5, -824.4)
  image: reports/visual-qa/w9/oldtown/p094-promenade-de-la-solitude-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-12-balconies-on-path.png
  fix: Suppress procedural balcony generation on any facade level within 3.2 m of the local pavement/footway elevation, or ensure balconies only spawn on upper stories with full clearance above streets and paths.
- **high** [flon] The pedestrian way Allée Ernest-Ansermet routes the bike straight into a blank flat dark-grey dead-end interior wall with a broken vertical gap exposing an arched window on the right. — Allée Ernest-Ansermet (-685.7, -710.5)
  image: reports/visual-qa/w9/flon/p085-allee-ernest-ansermet-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-13-dead-end-box.png
  fix: Fix the building footprint / covered-passage cutout where Allée Ernest-Ansermet passes beneath or beside the Montbenon structure so the open promenade is not blocked by an extruded solid wall.
- **high** [oldtown] A massive featureless tan ceiling slab hangs across the sky over Terrasse Jean-Monnet while a lumpy grey terrain hill rises to swallow the lower half of the arched arcade ahead. — Terrasse Jean-Monnet (-369.6, -864.8)
  image: reports/visual-qa/w9/oldtown/p109-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-13-floating-ceiling-slab.png
  fix: Fix the cantilevered roof/building-part geometry overlapping Terrasse Jean-Monnet (likely an oversized multi-level building roof slab) and level the terrace paving mesh so it meets the adjacent ground-floor arcades cleanly.
- **high** [ouchy] A massive untextured tan horizontal slab floats in mid-air above a hollow white void while a full-sized tree trunk and canopy punch straight through it and a black metal fence spans the gap. — Avenue des Oscherins (-372.4, 733.8)
  image: reports/visual-qa/w9/ouchy/c14-oscherins-floating-slab.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-02.png
  fix: Extend building/terrace foundations down to the lowest terrain elevation beneath their footprint with solid retaining skirts, and exclude trees intersecting building or terrace polygons.
- **medium** [gare] Systemic horizontal white-and-black dotted aliasing seams and masonry rustication grooves cut across plastered building walls and slice straight through window glass and frames. _(systemic, ×35)_ — Avenue Eglantine (478.7, -161.8)
  image: reports/visual-qa/w9/gare/p096-avenue-eglantine-chase.png
  fix: Mask masonry rustication/normal grooves out of window openings, add mipmapping/anisotropic filtering to facade band trims, and add a small depth offset or merge coplanar cornice strips to stop dashed z-fighting.
- **medium** [gare] Shopfront interiors throughout the district recycle the exact same flat colorful vertical-stripe clothing racks and 2D cardboard-cutout mannequins (even inside jewelers and gourmet shops), while residential doors are flat featureless brown rectangles. _(systemic, ×30)_ — Rue du Petit-Chêne (-207.1, -505.6)
  image: reports/visual-qa/w9/gare/p015-rue-du-petit-chene-right.png
  fix: Create category-appropriate parallax interior maps (café, bakery, jeweler, bookshop, pharmacy, clothing) and add recessed door frames, panels, glass transoms, and thresholds to residential entrances.
- **medium** [slopes] Residential entrance doors and garage doors are flat, untextured dark brown rectangles with no frame, recess, handle, glass, or threshold—and on sloped streets doors sometimes float above the plinth while adjacent windows sink halfway into the pavement. _(systemic, ×30)_ — Chemin Vermont (363.9, 330.1)
  image: reports/visual-qa/w9/slopes/p102-chemin-vermont-right.png
  fix: Add recessed door frames, panels/glazing, handles, and stone threshold steps that adapt to local sidewalk slope, and raise or omit ground-floor windows where terrain rises past the sill.
- **medium** [oldtown] Shop signs frequently collide with arch frames or clip off their backing boards, and almost every shop—including florists, tobacconists, cheesemongers, and glaziers—displays the same flat striped clothing racks and cutout dress mannequin. _(systemic, ×25)_ — Place de la Palud (-95, -876.9)
  image: reports/visual-qa/w9/oldtown/p102-place-de-la-palud-left.png
  fix: Fit sign font size/width inside the fascia board clear of arch frames and awnings, and diversify procedural shop interior textures by OSM shop category (bakery/deli/cheese, florist, pharmacy, café, bookshop, glass/retail).
- **medium** [oldtown] Solid black or colored rectangular awning side-wings protrude upward ABOVE the awning canopies instead of hanging beneath them, slicing straight through shop fascia signs like CONFISERIE. _(systemic, ×20)_ — Place de la Palud (-58, -851)
  image: reports/visual-qa/w9/oldtown/d09-rider-side-flat.png
  fix: Flip the vertical offset/orientation of procedural awning side-gusset triangles so they sit underneath the sloped awning canopy rather than sticking upward above the fascia bar.
- **medium** [stfrancois] Commercial shopfronts across luxury Rue de Bourg and downtown streets repeat the exact same flat 2D grey mannequin cutout and striped rack interior (even inside watchmakers like Tissot and telecom stores like Swisscom) alongside pasted black wireframe blind arches. _(systemic, ×20)_ — Rue de Bourg (109.5, -644.5)
  image: reports/visual-qa/w9/stfrancois/p072-rue-de-bourg-left.png
  fix: Add category-specific parallax/cubemap shop interior textures (watch/jewelry displays, bakery/café, pharmacy, bookstore, fashion) and give ground-floor arches recessed stone depth instead of 2D black wireframe lines.
- **medium** [slopes] Bright dashed white z-fighting/sparkle seams streak horizontally along building floor ledges and stringcourses, and overlapping building parts slice windows horizontally in half at roofline transitions. _(systemic, ×18)_ — Avenue Floréal (-557.6, 165.9)
  image: reports/visual-qa/w9/slopes/p072-avenue-floreal-chase.png
  fix: Offset projecting stringcourse/cornice ledges away from the main facade plane by 2-3 cm (or weld them watertight) and avoid spawning windows clipped by adjacent building-part heights.
- **medium** [ouchy] On sloped streets, ground-floor and basement windows are sliced diagonally in half by the angled sidewalk (with café tables/chairs sinking unevenly on the slope), and many procedural facades show thin bright-white horizontal z-fighting lines along floor slabs. _(systemic, ×16)_ — Avenue d'Ouchy (-517.1, 688.4)
  image: reports/visual-qa/w9/ouchy/p078-avenue-d-ouchy-right.png
  fix: Add a stepped stone plinth/socle at building bases so windows clear the highest sidewalk elevation, level café terrace bases, and offset horizontal slab/cornice faces slightly to stop z-fighting.
- **medium** [gare] Large commercial blocks facing Place de la Gare and Avenue de la Gare read as sterile procedural beige window grids with flat blinds and sketchy thin black window outlines on several plastered facades. _(systemic, ×15)_ — Place de la Gare (-340, -335)
  image: reports/visual-qa/w9/gare/closeups/cu02-gare-m2-plaza.png
  fix: Add architectural facade articulation (recessed window reveals, subtle plaster/concrete weathering, varied blind heights, realistic sky-reflecting glass, and removal of thin black wireframe outline ticks around windows).
- **medium** [oldtown] Some building windows render as flat, blurry spray-painted stipple decals flush with stucco walls, and several ground-floor arches and doors are solid featureless beige or brown rectangles. _(systemic, ×15)_ — Terrasse Jean-Monnet (-335.4, -826.9)
  image: reports/visual-qa/w9/oldtown/p108-terrasse-jean-monnet-right.png
  fix: Use sharp recessed geometry or crisp high-resolution UV frames for all facade windows, replace solid-brown door rectangles with panelled wood/glass doors with thresholds and handles, and fill arched bays with glazing instead of wall stucco.
- **medium** [oldtown] Ground-floor doors float up to 2 m above the pavement on downhill sides of buildings while adjacent doors and ground-floor windows sink halfway into sloped sidewalks. _(systemic, ×12)_ — Chemin de Couvaloup (194.9, -1209)
  image: reports/visual-qa/w9/oldtown/p018-chemin-de-couvaloup-right.png
  fix: Snap door thresholds individually to the local ground elevation at each door's x/z coordinate and suppress or convert ground-floor windows whose sill falls below pavement level on steep streets.
- **medium** [slopes] Ground-floor shop awnings have inverted triangular side flaps sticking upward above the awning beam, shop window interiors use crude blocky pixel-art rectangles, and grass strips poke through the sidewalk directly in front of retail windows on Boulevard de Grancy. _(systemic, ×12)_ — Avenue d'Ouchy (-144.3, -61.5)
  image: reports/visual-qa/w9/slopes/p015-avenue-d-ouchy-right.png
  fix: Fix awning side-gusset vertex Y sign so triangular side flaps hang downward beneath the slope, replace blocky low-res shop interior cards with photographic/high-res recessed storefronts, and keep grass off retail sidewalks.
- **medium** [ouchy] Procedural lakeside hotel roofs at Place de la Navigation show pale-beige rectangular wedge dormers, dark smudged shadow blotches on the terracotta tiles, shark-fin mitered gable corners, and a tree canopy growing straight through a terracotta roof (p113). _(systemic, ×10)_ — Place de la Navigation (-440, 770)
  image: reports/visual-qa/w9/ouchy/c13-place-navigation-hotel-roof.png
  fix: Clean up procedural dormer/gable roof generation and roof AO baking, and prune trees whose canopies overlap building roof volumes.
- **medium** [flon] Window mullions and glass edges exhibit noisy speckled black-and-white stippling/aliasing at close and oblique angles, while curved mansard roofs on historic blocks look stretched, muddy, or overly glossy. _(systemic, ×9)_ — Rue du Port-Franc (-660.3, -882.3)
  image: reports/visual-qa/w9/flon/p015-rue-du-port-franc-right.png
  fix: Fix depth-fighting or alpha-dithered glass/mullion overlap on building windows and increase roughness / UV tiling quality on curved mansard roofs (`p037`, `p073`, `x10`).
- **medium** [stfrancois] Protruding flat roof slabs, glass canopy cages, and street fixtures clip awkwardly into adjacent geometry—including a railing passing through a roof slab on Rue Mercerie, awnings intersecting a glass frame on Rue Caroline, and a lantern inside a window at Grand-Pont. _(systemic, ×9)_ — Rue Mercerie (82.7, -815.8)
  image: reports/visual-qa/w9/stfrancois/p015-rue-mercerie-right.png
  fix: Prevent handrails, awnings, and wall lanterns from spawning inside glass window bays or intersecting adjacent lower roof volumes.
- **medium** [slopes] Gable and mansard roofs on residential villas show detached triangular beige fascia slabs sticking out from the eaves and flat plastic-looking brown roof textures. — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w9/slopes/p150-avenue-charles-ferdinand-ram-chase.png
  fix: Align gable wall triangles cleanly flush beneath roof overhang planes and give pitched roofs higher-contrast terracotta/slate tile normal and roughness maps.
- **medium** [flon] The western Voie du Chariot underpass renders as a sterile, featureless smooth grey rectangular chute with horizontally smeared shading and zero lighting, masonry, or portal detailing. — Voie du Chariot (-688.1, -868.1)
  image: reports/visual-qa/w9/flon/p013-voie-du-chariot-chase.png
  fix: Add proper tiled concrete/stone wall textures with non-stretched UVs, structural ceiling beams, recessed overhead underpass lamps, and portal framing.
- **medium** [flon] The right-hand corner building opens into a broken hollow shell with floating white ceiling cutouts, unsupported brown awning panels, and a colourful tiled bookshelf-like texture along a sloped ramp. — Rue de Genève (-495.2, -881.1)
  image: reports/visual-qa/w9/flon/p028-rue-de-geneve-chase.png
  fix: Close the exterior facade or properly model the Rue de Genève / Flon parking ramp entrance with solid concrete parapet walls and ceiling soffits.
- **medium** [stfrancois] Galerie Saint-François is rendered as a sterile flat-grey windowless tunnel with a solid ceiling instead of Lausanne's iconic 1909 Belle Époque glass-and-iron vaulted shopping arcade. — Galerie Saint-François (65.9, -591.4)
  image: reports/visual-qa/w9/stfrancois/p074-galerie-saint-francois-chase.png
  fix: Model Galerie Saint-François with a barrel-vaulted glass-and-iron skylight roof, warm stone pilasters, molded cornices, and daylight filtering down into the arcade.
- **low** [flon] Many residential and commercial entrances render as completely flat solid dark-brown rectangles flush with the facade, lacking recessed frames, panels, handles, or thresholds. _(systemic, ×10)_ — Ruelle Grand-Saint-Jean (-179.1, -839.3)
  image: reports/visual-qa/w9/flon/p051-ruelle-grand-saint-jean-chase.png
  fix: Add recessed door jambs, simple panel moulding/glazing textures, and metallic handles to procedural building entrance quads.
- **low** [slopes] Light-colored sunlit apartment facades clip to flat blown-out cream/white with minimal tonal contrast, washing out stucco texture and window reveals. _(systemic, ×10)_ — Avenue Floréal (-562.8, 297.1)
  image: reports/visual-qa/w9/slopes/p122-avenue-floreal-chase.png
  fix: Lower maximum facade albedo (cap reflectance around sRGB 0.78) and add subtle ambient occlusion around window reveals and balconies.
- **low** [ouchy] Several secondary building side walls and harbor utility sheds render as completely flat, featureless solid-color boxes with zero surface weathering, trim, or window depth. _(systemic, ×5)_ — Rue du Lac (-623.7, 726.1)
  image: reports/visual-qa/w9/ouchy/p083-rue-du-lac-chase.png
  fix: Add subtle stucco normal/roughness variation, ground plinths, downspouts, and recessed openings to blank secondary facades and harbor sheds.

## roads

- **high** [oldtown] Large irregular dark-grey asphalt and light-grey polygon patches cut through and z-fight across tiled pedestrian squares, cobblestone streets, and intersections. _(systemic, ×18)_ — Place de la Riponne (-88.3, -1061.5)
  image: reports/visual-qa/w9/oldtown/p047-place-de-la-riponne-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-06-road-zfighting.png
  fix: Resolve overlapping road/plaza/footway polygon layering with consistent surface priority (pedestrian paving vs. carriageway) and clean heightfield-conforming tessellation or polygon offset so coplanar road strips never poke through squares.
- **high** [flon] Coplanar asphalt road meshes and stone-tile pedestrian plaza meshes z-fight and overlap in large jagged polygonal patches across Voie du Chariot, Esplanade du Flon, Place de l'Europe, and Montbenon. _(systemic, ×16)_ — Voie du Chariot (-605.7, -834)
  image: reports/visual-qa/w9/flon/p020-voie-du-chariot-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-06-paving-zfighting.png
  fix: Give pedestrian plazas, service ways, and carriageway ribbons distinct non-overlapping geometry or consistent vertical offset / polygonOffset layering so coplanar surfaces never tear into jagged patches.
- **high** [slopes] Sunlit asphalt roads and sidewalks blow out into blinding pure-white specular glare that wipes out surface texture and markings when facing or glancing toward the sun. _(systemic, ×14)_ — Chemin de Montolivet (313.4, 292.7)
  image: reports/visual-qa/w9/slopes/p104-chemin-de-montolivet-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-10-asphalt-glare.png
  fix: Increase dry asphalt and concrete roughness (to ~0.80-0.92), clamp grazing specular reflectance, and tune tone-mapping shoulder compression so sunlit roads retain dark grey value and grain.
- **high** [ouchy] Sharp white and black closed contour-line loops appear etched across the asphalt surface — glaring in first-person view and visible on multiple quays and avenues — like a shader discontinuity around procedural asphalt patches. _(systemic, ×12)_ — Quai de Belgique (-420, 799)
  image: reports/visual-qa/w9/ouchy/c03-first-person.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-16.png
  fix: Fix the road asphalt weathering/patch shader mask to eliminate hard derivative/normal discontinuity rims along procedural patch perimeters.
- **high** [stfrancois] Yellow pedestrian zebra crossings routinely extend straight over raised curbs onto sidewalks and grass verges, while painted road stencils (BUS, ZONE 30) render upside-down, mirrored, or garbled. _(systemic, ×11)_ — Avenue du Tribunal-Fédéral (594.2, -633.1)
  image: reports/visual-qa/w9/stfrancois/p047-avenue-du-tribunal-federal-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-10-crosswalk-over-curbs.png
  fix: Clip pedestrian crossing decals strictly to the carriageway width inside the curbs, and fix UV orientation/winding for painted road text stencils (BUS, ZONE 30) so they read right-side up in the lane travel direction.
- **high** [ouchy] Direct sun completely blows out light-colored stone plazas at Place de la Navigation and the quays into solid clipping white patches with no visible paving joints or grain. _(systemic, ×10)_ — Place de la Navigation / Quai de Belgique (-395.6, 801.4)
  image: reports/visual-qa/w9/ouchy/p113-quai-de-belgique-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-10.png
  fix: Lower PBR sRGB albedo luminance of plaza paving/concrete textures (<= 0.65) and soften highlight roll-off in tone mapping so sunlit stone retains texture and grout detail.
- **high** [stfrancois] Road-mesh generation produces an inverted ~1.2 m miniature road with curbs running down the center of a wider asphalt street on Rue de l'Ancienne-Douane, and allows cobblestone/terrain polygons to poke through asphalt roads across the district. _(systemic, ×10)_ — Rue de l'Ancienne-Douane (394.6, -784.5)
  image: reports/visual-qa/w9/stfrancois/p032-rue-de-l-ancienne-douane-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-14-narrow-road-in-road.png
  fix: Fix road width/kerb generation for narrow residential/living streets (Rue de l'Ancienne-Douane, Rue Marterey) and bias road surfaces properly above underlying terrain/plaza cobblestone meshes so patches do not bleed through.
- **high** [flon] Painted white road markings shred into jagged triangles under the bike (`p091`), yellow crosswalk stripes suffer heavy dark asphalt z-fighting blotches and get sliced over by white lane lines (`p066`, `p093`, `p098`, `x14`), and yellow 'BUS' text/zigzags garble (`p090`). _(systemic, ×9)_ — Avenue André-Schnetzler (-850.4, -685.9)
  image: reports/visual-qa/w9/flon/p091-avenue-andre-schnetzler-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-16-shredded-marking.png
  fix: Raise road markings consistently above the asphalt mesh using conformant surface-offset decals or depth bias, stop center lane lines before crosswalks, and fix UV/orientation of 'BUS' stencils.
- **high** [slopes] Road junctions exhibit abruptly ending cobblestone gutter strips, detached standalone concrete curb blocks jutting into intersections, sharp polygonal road patches, and dark terrain mounds encroaching onto sidewalks. _(systemic, ×8)_ — Chemin Vermont (528.4, 274.5)
  image: reports/visual-qa/w9/slopes/p098-chemin-vermont-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-14-road-junction-seams.png
  fix: Connect curb and cobblestone gutter splines smoothly around junction fillet arcs, cull orphan curb segments shorter than 2 m inside intersections, and flatten terrain mounds within sidewalk envelopes.
- **high** [gare] Painted road markings are garbled, truncated, or z-fighting in several places — including backwards/truncated 'OZ' text above a fragmented giant bicycle pictogram on Avenue Eglantine and a z-fighting yellow crosswalk sitting on the stone plaza of Place de la Gare. _(systemic, ×6)_ — Avenue Eglantine (557.4, -238.6)
  image: reports/visual-qa/w9/gare/p098-avenue-eglantine-chase.png · crop: reports/visual-qa/w9/gare/crops/gare-12-corrupted-oz-bike-marking.png
  fix: Fix the UV mapping/orientation for the ZONE 30 + bicycle road decal, offset crosswalk decals above stone paving to stop z-fighting, and clip road markings to valid asphalt carriageway polygons.
- **high** [oldtown] A long featureless beige slab hovers ~2 m above a steep lumpy concrete ramp on the west side of Place de la Riponne, with pedestrians and a bike dock clipping underneath and distorted yellow crosswalk stripes on the slope. — Place de la Riponne (-88.3, -1061.5)
  image: reports/visual-qa/w9/oldtown/p047-place-de-la-riponne-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-08-riponne-floating-slab.png
  fix: Replace the floating terrace/road-deck edge along Rue du Valentin / Place de la Riponne with a grounded retaining wall and proper stair/ramp transitions, and restrict pedestrian crossings to flat carriageway segments.
- **high** [oldtown] Thick yellow pedestrian crosswalk bars are placed completely off the road across the paved sidewalk and grass lawn, alongside two sharp grass-and-sand terrain pyramids jutting from the building wall. _(systemic, ×3)_ — Unnamed footway near Rue Dr-César-Roux (349.6, -1027)
  image: reports/visual-qa/w9/oldtown/p082-unnamed-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-16-crosswalk-on-sidewalk.png
  fix: Clip crosswalk marking decals strictly to the carriageway road polygon where an OSM crossing intersects a motorized road, and flatten terrain wedges adjacent to sidewalks.
- **high** [oldtown] Phantom black car shadows leak through the Pont Charles-Bessières deck onto the underside of the green steel arch, while the roundabout below has broken curbs/z-fighting and a torn white triangle juts from the right building. — Pont Charles-Bessières (198, -770)
  image: reports/visual-qa/w9/oldtown/d04-bessieres-arch-clean.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-18-bessieres-arch-shadows.png
  fix: Ensure the Pont Bessières deck casts solid shadow (or disable shadow-receiving / fix shadow bias on the steel arch underside so traffic above does not bleed through), repair the roundabout curb ring and cobblestone z-fighting, and fix the bridge approach slab/obelisks seen in c22.
- **high** [stfrancois] Crisp dark silhouettes of cars driving atop Pont Charles-Bessières leak straight through the bridge deck onto the underside of the green steel arch beams, while the bridge flanks lack historic Beaux-Arts stone arches and balustrade detail. — Rue Saint-Martin (under Pont Charles-Bessières) (178, -743.6)
  image: reports/visual-qa/w9/stfrancois/p022-rue-saint-martin-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-15-bridge-shadow-leak.png
  fix: Ensure the Pont Charles-Bessières bridge deck casts solid shadows onto the girders underneath (check double-sided shadow casting and shadow bias) and refine the bridge parapet/stone masonry arches.
- **high** [flon] The road mesh warps into a steep triangular ski-jump ridge burying half the left building's door, drops into a stepped cliff swallowing a pedestrian on the right, and leaves flat roof slabs floating detached above the buildings ahead. — Chemin des Charmettes (-397.4, -581.3)
  image: reports/visual-qa/w9/flon/p106-chemin-des-charmettes-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-02-charmettes-ridge.png
  fix: Clamp road cross-slope and terrain blending against adjacent building footprints on Chemin des Charmettes, add proper retaining walls on the downhill side, and snap flat roof caps to building wall tops.
- **high** [flon] A steep sloped asphalt road polygon slices diagonally across six arched ground-floor storefronts and swallows the bicycle and rider up to the backpack and handlebars. — Terrasse Jean-Monnet (-303.2, -823.8)
  image: reports/visual-qa/w9/flon/p043-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-04-terrasse-ramp-rider.png
  fix: Separate the elevated Terrasse Jean-Monnet / Rue du Grand-Pont deck collision and road mesh from the lower arched façade below it so the road does not ramp diagonally through building walls.
- **high** [flon] Two long thin white horizontal deck beams jut out across the 'Candies' shopfront and priority sign on the right and across first-floor windows on the left, while the roadway ahead notches downward at the Grand-Pont bridge join. — Rue du Grand-Pont (-167, -653.7)
  image: reports/visual-qa/w9/flon/p052-rue-du-grand-pont-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-07-grand-pont-beams.png
  fix: Trim the Grand-Pont approach parapet/beam extrusion to the actual bridge deck width and smoothly join the Rue du Grand-Pont approach road grade to the bridge deck elevation.
- **high** [ouchy] A large dark-grey polygonal asphalt/terrain patch pokes straight through the light-grey stone jetty paving directly beneath the bike, alongside a rectangular blue water cutout hole on the concrete pier edge. — Jetée d'Osches (-648.7, 998.5)
  image: reports/visual-qa/w9/ouchy/p155-jetee-d-osches-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-05.png
  fix: Give pedestrian jetty paving consistent positive elevation/polygon offset above underlying road/terrain geometry and close open triangles along the concrete breakwater deck.
- **high** [slopes] Concrete pedestrian staircase beside the Chemin des Délices M2 overpass is mangled into jagged intersecting zigzag slabs with floating handrails, and a smooth grey terrain cone bulges out of the right stone bridge abutment. — Chemin des Délices (-399.5, 9.2)
  image: reports/visual-qa/w9/slopes/custom/c05-p057-delices-bridge.png · crop: reports/visual-qa/w9/slopes/crops/slopes-02-delices-bridge.png
  fix: Rebuild the Délices pedestrian steps along the actual terrain grade with clean side stringers, and recess terrain vertices behind the masonry bridge abutments.
- **high** [stfrancois] A curved beige slab/roadway ribbon floats roughly 7 m in mid-air directly in front of the pink corner building on Rue Centrale with no supports. — Rue Centrale (-155.7, -708.8)
  image: reports/visual-qa/w9/stfrancois/p001-rue-centrale-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-06-rue-centrale-floating-ribbon.png
  fix: Inspect elevated road/footway/bridge ribbon generation near (-155, -708) (likely an elevated Grand-Pont / Rue Centrale ramp or mis-projected footway spline) and clamp or clip stray disconnected segments.
- **medium** [gare] Pedestrian staircases are rendered as flat black stripes painted onto smooth inclined slabs with no 3D steps or handrails, and cobblestone gutter strips occasionally slice diagonally across asphalt streets. _(systemic, ×4)_ —  (19.3, -419.7)
  image: reports/visual-qa/w9/gare/p021-unnamed-chase.png
  fix: Generate stepped 3D geometry and metal handrails for OSM steps ways, and trim cobblestone border/plaza overlays cleanly at asphalt carriageway curbs.
- **medium** [flon] Lausanne's famous steep pedestrian shopping street Rue du Petit-Chêne lacks its cobblestone paving, historic shopfronts, awnings, and street lamps, rendering instead as a barren grey asphalt slope. _(systemic, ×3)_ — Rue du Petit-Chêne (-271.2, -551.4)
  image: reports/visual-qa/w9/flon/p110-rue-du-petit-chene-chase.png
  fix: Apply pedestrian cobblestone paving along Rue du Petit-Chêne (OSM pedestrian way 25422183), populate ground-floor boutiques and awnings, and fix the terrain bulge on the left bank.
- **medium** [flon] Thin pale wavy contour/puddle-ring lines appear across the sunlit asphalt surface of Chemin de Villard. — Chemin de Villard (-840.9, -579.2)
  image: reports/visual-qa/w9/flon/p096-chemin-de-villard-chase.png
  fix: Check the asphalt procedural wetness/wear shader for sharp step-function contour edges at grazing sun angles and replace with smooth noise transitions.
- **low** [stfrancois] Asphalt road surfaces show artificial low-frequency two-tone puddle blobs and repeating thin pen-drawn black crack loops. _(systemic, ×15)_ — Rue Caroline (305, -768.2)
  image: reports/visual-qa/w9/stfrancois/p028-rue-caroline-chase.png
  fix: Replace the smooth cartoon blob mask and looped crack lines with higher-frequency photorealistic asphalt aggregate noise, subtle tire-track wear along lanes, and realistic straight/jagged bitumen patch seams.
- **low** [slopes] Asphalt tar-crack overlays form overly large, unnaturally smooth curved loops alongside a razor-straight geometric longitudinal seam down the middle of the road. _(systemic, ×12)_ — Chemin du Treyblanc (87.9, -43.4)
  image: reports/visual-qa/w9/slopes/p021-chemin-du-treyblanc-chase.png
  fix: Make asphalt crack masks finer, jagged, and lower-contrast, and eliminate UV/mesh mirror seams down the road centerline.
- **low** [gare] Procedural asphalt tar-crack overlays look like overly smooth, uniform vector-drawn dark curves and bleed onto stone paving tiles on pedestrian ramps. _(systemic, ×10)_ — Avenue du Théâtre (85.2, -535.5)
  image: reports/visual-qa/w9/gare/p022-avenue-du-theatre-chase.png
  fix: Make tar-seal cracks more jagged, subtle, and roughness-driven, and restrict the crack overlay strictly to asphalt road materials.
- **low** [stfrancois] Short orphaned curb island fragments sit abruptly mid-road and white stop bars cross over dashed lane dividers at several intersections. _(systemic, ×4)_ — Rue Philippe-François-de-Langallerie (351.5, -630.2)
  image: reports/visual-qa/w9/stfrancois/p056-rue-philippe-francois-de-lan-chase.png
  fix: Trim dashed centerlines before stop bars/intersections and remove disconnected short curb segments at junctions.

## traffic

- **high** [ouchy] Cars read as low-poly clay blobs with completely opaque matte-black glass, jagged flat glowing pink/orange taillights, repeated '418' plates on most vehicles, and corrupted rear plates where giant Swiss/Vaud shields overlap the text. _(systemic, ×45)_ — Quai de Belgique (-395.6, 801.4)
  image: reports/visual-qa/w9/ouchy/p113-quai-de-belgique-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-08.png
  fix: Upgrade vehicle meshes with crisper body lines, reflective tinted glass, realistic multi-part taillight housings, randomized Swiss VD license numbers, and fixed rear-plate UV layout.
- **high** [slopes] Procedural traffic cars look melted and severely deformed with pinched low-poly bumpers, opaque matte-black windshields, jagged polygonal red/orange taillights, missing mirrors/wipers, and every car shares the identical license plate (VD 418 / D 418 2). _(systemic, ×45)_ — Avenue de Montchoisi (54.9, 218)
  image: reports/visual-qa/w9/slopes/p086-avenue-de-montchoisi-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-04-car-mesh-plate.png
  fix: Replace or re-topologize vehicle body and taillight meshes with clean crisp silhouettes, reflective glass with subtle interior depth, proper door/bumper seams, and procedurally randomized Swiss VD plate numbers.
- **high** [gare] Cars and delivery vans look noticeably non-photorealistic with creased low-poly origami silhouettes, jagged glowing pink/red triangular taillights, opaque pitch-black glass, featureless white marshmallow van bodies, and identical truncated/overlapping Swiss license plates. _(systemic, ×40)_ — Avenue du Théâtre (85.2, -535.5)
  image: reports/visual-qa/w9/gare/p022-avenue-du-theatre-chase.png · crop: reports/visual-qa/w9/gare/crops/gare-07-car-origami-taillights-plate.png
  fix: Replace procedural car/van geometry with clean smooth-shaded vehicle meshes featuring proper headlights/taillights, grilles, mirrors, reflective tinted glass with dark cabin interiors, and per-vehicle properly formatted Swiss VD license plates without overlapping crests.
- **high** [oldtown] Cars and vans look like crude low-poly plastic blocks with pitch-black opaque windows, jagged glowing pink boomerang taillights, garbled VD license plates (shields overlapping text), and frequent bad parking across lanes. _(systemic, ×25)_ — Rue du Valentin (-178, -1047.6)
  image: reports/visual-qa/w9/oldtown/p050-rue-du-valentin-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-11-blocky-car-plate.png
  fix: Upgrade vehicle meshes with smooth curvature, reflective dark-tinted glass, clean taillight geometry, properly laid-out Swiss VD license plate textures, and fix parked-car/van placement and rear-window cutouts (e.g. jagged black van rear cutout in p007).
- **high** [stfrancois] Traffic cars and vans break photorealism with faceted matte-plastic low-poly bodies, pitch-black opaque windshields, jagged triangular lights, blank cube-like van rears with no doors or taillights, and every vehicle sharing the identical license plate '418'. _(systemic, ×25)_ — Avenue Benjamin-Constant (259.4, -555.4)
  image: reports/visual-qa/w9/stfrancois/p061-avenue-benjamin-constant-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-11-lowpoly-cars.png
  fix: Upgrade vehicle meshes and PBR materials (clearcoat paint, reflective tinted glass with dark interior depth, proper headlight/taillight lenses, van rear doors/bumpers) and randomize Swiss VD license plate numbers per vehicle instance.
- **high** [flon] Traffic vehicle models severely break photorealism: white vans look like crumpled pillows with opaque black trapezoid cutouts and no taillights, cars have pinched origami bumpers and jagged triangular glowing lights, and every car shares the same truncated '418' plate. _(systemic, ×14)_ — Avenue Louis-Ruchonnet (-771.9, -591.1)
  image: reports/visual-qa/w9/flon/p098-avenue-louis-ruchonnet-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-11-marshmallow-van.png
  fix: Replace procedural low-poly vehicle hulls with higher-detail meshes featuring clean bumpers, recessed grilles, crisp taillight housings, reflective dark glass with A/B/C pillars and subtle interior depth, and randomized Swiss `VD ######` license plates.
- **high** [ouchy] Parked cars repeatedly collide with street furniture and grass verges: here a lamp post, a blue 'P' parking sign pole, and a parking meter all pierce through the same parked white car, while elsewhere rows sit on green lawns or inside yellow bus-stop zones. _(systemic, ×14)_ — Quai d'Ouchy (379.8, 943)
  image: reports/visual-qa/w9/ouchy/p140-quai-d-ouchy-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-03.png
  fix: Check candidate parked-car slots against road curbs, yellow bus-stop markings, grass verges, and street-furniture/tree positions with at least 1.0 m clearance before spawning.
- **high** [gare] Traffic vehicles intersect straight through tl trolleybuses and other cars at Place de la Gare and major intersections, and parked or stopped vehicles clip curbs and sink wheels into the asphalt. _(systemic, ×8)_ — Place de la Gare (-360, -372)
  image: reports/visual-qa/w9/gare/closeups/cu01-gare-facade-center.png · crop: reports/visual-qa/w9/gare/crops/gare-08-suv-inside-trolleybus.png
  fix: Enforce lane separation and intersection collision/yield avoidance between traffic vehicles and buses, and snap vehicle wheel bottoms accurately to the road surface height.
- **high** [slopes] Vehicles intersect through each other, park halfway onto sidewalks, drive sideways over curbs, or bury their front bumpers inside roadside foliage. _(systemic, ×8)_ — Chemin Antoine-de-Chandieu (385.6, 202.2)
  image: reports/visual-qa/w9/slopes/p092-chemin-antoine-de-chandieu-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-05-cars-intersecting.png
  fix: Enforce vehicle-to-vehicle spacing and intersection yielding, constrain parked car offsets strictly inside road lanes/bays rather than sidewalks, and clear low foliage from vehicle envelopes.
- **high** [ouchy] Traffic vehicles drive directly into the chase camera behind the bike, and because car bodies are single-sided, the car becomes an invisible ghost rig showing only floating wheels, an axle bar, side mirrors, and a thin hood rim. _(systemic, ×5)_ — Chemin de Beau-Rivage (-318.7, 559)
  image: reports/visual-qa/w9/ouchy/p024-chemin-de-beau-rivage-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-09.png
  fix: Keep AI vehicles stopped well behind the player's chase-camera volume, or push the camera forward / cleanly hide entire vehicles intersecting the camera frustum.
- **high** [stfrancois] Traffic vehicles clip directly through the rider, pedestrians, and sloped road ramps—including the rider emerging from a car's rear window, a car buried 75% inside the Rue Caroline underpass ramp, and a pedestrian's arm poking out of a car roof. _(systemic, ×5)_ — Rue Saint-Martin (178, -743.6)
  image: reports/visual-qa/w9/stfrancois/p022-rue-saint-martin-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-07-rider-clipped-in-car.png
  fix: Prevent traffic vehicles from spawning/driving over the player position or pedestrians, enforce vertical heightfield/bridge-deck snapping per wheel on grade-separated ramps (Rue Caroline), and add basic collision avoidance between cars and pedestrians.
- **high** [gare] tl articulated trolleybuses have a gaping vertical slot where the accordion articulation bellows should be, trolley poles that do not contact the overhead wires, flat boxy shells with 2D oval passenger cutouts, and no tl logos or route displays. _(systemic, ×4)_ — Avenue William-Fraisse (-645.2, -188.1)
  image: reports/visual-qa/w9/gare/p076-avenue-william-fraisse-chase.png · crop: reports/visual-qa/w9/gare/crops/gare-09-trolleybus-gap-passengers.png
  fix: Add a ribbed dark-grey articulation bellows mesh bridging the front and rear bus sections, align trolley pole heads to the overhead wire height, add tl corporate branding and LED route/destination displays, and replace 2D head ovals with recessed dark cabin interiors.
- **high** [stfrancois] Articulated tl trolleybuses have roof collector poles sticking into empty sky misaligned with the overhead wires, and unshaded glowing pastel-pink rectangles for rear brake lights. _(systemic, ×4)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w9/stfrancois/p090-rue-du-grand-pont-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-16-trolleybus-poles-lights.png
  fix: Align trolleybus lane paths with overhead catenary pairs (or dynamically aim collector poles to the nearest overhead wires), and replace flat pastel-pink rear light quads with proper red LED tail/brake light clusters.
- **high** [flon] Articulated TL trolleybuses split cleanly into two disconnected halves with an empty air gap instead of an accordion bellows joint, show ultra-blurry side livery up close (`p100`), and drive straight through pedestrians on Pont Chauderon (`x16`). _(systemic, ×3)_ — Place Bel-Air (-360.2, -897.7)
  image: reports/visual-qa/w9/flon/p037-place-bel-air-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-12-split-bus.png
  fix: Add a ribbed dark flexible bellows mesh bridging the front and rear articulated bus segments, increase side livery texture resolution, connect trolleybus poles to overhead catenary wires on Pont Chauderon, and prevent pedestrians from walking in the vehicle roadway.
- **high** [slopes] TL articulated buses lack an accordion bellows and show a ~30 cm lateral misalignment step between halves while tree branches poke through the hull; trolleybus rears are featureless flat boxes with neon-pink square lights and poles misaligned from overhead wires. _(systemic, ×2)_ — Avenue William-Fraisse (-660.5, -146.3)
  image: reports/visual-qa/w9/slopes/p002-avenue-william-fraisse-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-08-bus-articulation.png
  fix: Add a black ribbed articulation bellows connecting the front and rear bus halves cleanly along the curve, detail the rear fascia (route display, TL logo, plate, realistic taillights), and align trolley poles onto the overhead contact wires.
- **medium** [ouchy] AI traffic vehicles cut sharply across curbs and hedges at junctions, drive across pedestrian lakefront plazas (p062), or clip through the rider (p076, p123, p130), while pedestrians step directly into active car lanes (c13). _(systemic, ×6)_ — Avenue du Général Guisan (644.8, 853.4)
  image: reports/visual-qa/w9/ouchy/p129-avenue-du-general-guisan-chase.png
  fix: Restrict traffic paths to drivable road networks excluding pedestrian zones, smooth junction turn arcs, and enforce collision separation between cars, pedestrians, and the player.
- **medium** [flon] Parked cars sink deeply into sloped concrete paving (`p078-right`) or sit directly on green park grass (`x08`, `p092`), while a Place de l'Europe bike rack is buried inside a smeared terrain mound (`x03`). _(systemic, ×5)_ — Avenue Jules-Gonin (-560.1, -738.2)
  image: reports/visual-qa/w9/flon/p078-avenue-jules-gonin-right.png
  fix: Sample exact rendered surface height and surface normal at all four wheels when placing parked cars and bike racks, and restrict parked-car placement to paved parking/road areas.

## hero-buildings

- **high** [flon] Iconic Flon landmarks miss their defining architecture: Tour Bel-Air is a flat beige box stamped with tiny uniform square dots instead of stepped Art Deco limestone piers (`x06`), Pont Chauderon's Art Nouveau stone pylons are bare shafts next to a jagged stair gap (`x16`), Grand-Pont arches use dark coarse rubble instead of cut ashlar stone with radial voussoirs (`p056`), and Chapelle de Guillaume Tell looks like a wooden shed (`x17`). _(systemic, ×4)_ — Place Bel-Air (-360.2, -897.7)
  image: reports/visual-qa/w9/flon/x06-tour-bel-air.png · crop: reports/visual-qa/w9/flon/crops/flon-18-tour-bel-air.png
  fix: Upgrade hero models/materials for Tour Bel-Air (vertical Art Deco pilasters, stepped setbacks, warm cut stone, cornice), Pont Chauderon (sculpted stone pylons, Art Nouveau lamps, sealed stair junction), Grand-Pont (smooth Vaudois molasse ashlar blocks + radial arch voussoirs), and Chapelle de Guillaume Tell (yellow freestone masonry).
- **high** [oldtown] Palais de Rumine walls are invisible/backface-culled from its courtyard and passing footway, leaving dozens of solid black window planes, stone columns, and mirrored facade text floating in mid-air. — Palais de Rumine (footway) (-4.1, -1041.9)
  image: reports/visual-qa/w9/oldtown/p043-unnamed-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-01-rumine-missing-walls.png
  fix: Close the interior/courtyard and rear faces of the hero-palud Palais de Rumine mesh (or render interior wall shells double-sided) and add building colliders / reroute OSM footways and pedestrian paths so players and NPCs cannot enter hollow wings.
- **high** [slopes] Église Anglaise (Christ Church Lausanne) is rendered as a completely blank windowless yellow plaster box with a smooth salmon-orange roof instead of a Neo-Gothic stone church with arched lancet windows and buttresses. — Avenue de l'Eglise-Anglaise (-275.7, -3.4)
  image: reports/visual-qa/w9/slopes/p054-avenue-de-l-eglise-anglaise-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-15-eglise-anglaise.png
  fix: Model Christ Church (Église Anglaise) as a proper church/hero building with stone masonry, lancet windows, buttresses, and textured slate/tile roof; also prevent large street-facing residential walls (like p147 Chemin de Montolivet) from generating zero windows.
- **high** [gare] A massive paper-thin beige rectangular roof slab floats unsupported roughly 15 m in mid-air above the entire Plateforme 10 / MCBA museum building. — Avenue William-Fraisse (-634.7, -430.7)
  image: reports/visual-qa/w9/gare/closeups/cu04-plateforme10-slab.png · crop: reports/visual-qa/w9/gare/crops/gare-01-plateforme10-floating-slab.png
  fix: Remove the detached floating roof plane or seat it flush on the MCBA/Plateforme 10 building roof (the real Barozzi Veiga MCBA building has a monolithic grey brick facade with vertical fins and north-facing shed roof lights, not a detached overhanging canopy).
- **high** [gare] Bright blue sky leaks through missing wall/ceiling geometry at the top of all three central entrance arches of Gare de Lausanne, and a streetlamp pole passes straight through the front steel beam of the station canopy. — Place de la Gare (-370.2, -344.6)
  image: reports/visual-qa/w9/gare/closeups/cu12-gare-central-pediment.png · crop: reports/visual-qa/w9/gare/crops/gare-03-gare-arch-sky-holes-pole.png
  fix: Close the vaulted portico ceiling and rear wall behind the three central entrance arches of hero-gare, and exclude streetlamp placement inside the station canopy footprint.
- **high** [oldtown] A tall stone chimney floats detached in mid-air above the left roof of Hôtel de Ville, while a dark storefront box clips into its leftmost ground-floor arcade and exposes a facade seam gap. — Place de la Palud (-74.8, -849.3)
  image: reports/visual-qa/w9/oldtown/c02-palud-hdv-front.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-03-hdv-floating-chimney.png
  fix: Anchor or remove the orphaned chimney mesh on the adjacent/replaced Hôtel de Ville building footprint in hero-palud, and align the left edge of the hero facade cleanly against the neighbouring building without storefront box overlap.
- **high** [oldtown] Château Saint-Maire is rendered as a completely windowless yellow box with industrial corrugated garage doors on its west wall, missing its iconic red-brick upper defensive floor, machicolations, and historic windows. — Place du Château (137, -1173)
  image: reports/visual-qa/w9/oldtown/c21-chateau-st-maire-west.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-09-chateau-st-maire-box.png
  fix: Build a dedicated hero model (or landmark material/facade override) for Château Saint-Maire featuring molasse sandstone lower walls, the distinctive red-brick Lombard upper level with filled-in merlon windows, round corner turrets, dormers, and an arched stone portal instead of garage shutters.
- **high** [oldtown] Cathédrale de Lausanne's West Facade is missing its Gothic Portail Montfalcon, buttresses, and stone masonry articulation, showing a smooth flat yellow tower, dark vertical strip, and flat terracotta roof instead of weathered slate. — Place de la Cathédrale (61, -911)
  image: reports/visual-qa/w9/oldtown/d03-cathedrale-west-facade.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-17-cathedrale-west-portal.png
  fix: Add Gothic west portal archivolts, stepped corner buttresses, blind arcading, and weathered molasse ashlar variation to the Cathedral hero model, and replace the smooth orange nave roof with dark weathered grey-brown slate tiling.
- **high** [ouchy] Tour Haldimand (the historic 1825 romantic gothic stone ruin tower in Parc du Denantou) is rendered as a completely blank, flat-topped, windowless smooth grey corrugated concrete silo. — Quai d'Ouchy / Parc du Denantou (543.2, 1000.8)
  image: reports/visual-qa/w9/ouchy/c09-tour-haldimand-closeup.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-12.png
  fix: Replace the generic extruded cylinder with a dedicated Tour Haldimand landmark mesh featuring rough weathered limestone masonry, arched openings, jagged crenellated ruin top, and climbing ivy.
- **high** [ouchy] The Musée Olympique is rendered as a drab dark-grey generic office box with blue shop awnings, and the Parc Olympique slope below is a blurry bare dirt/orthophoto hill missing the white marble colonnade, terraced stone walls, monumental staircase, Olympic rings, and flame cauldron. — Espace Jacques Rogge / Parc Olympique (-13.2, 767.6)
  image: reports/visual-qa/w9/ouchy/c17-olympic-museum-facade.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-13.png
  fix: Build a white-marble hero model for the Musée Olympique with its classical front colonnade and add terraced stone retaining walls, monumental stairs, Olympic rings, and sculpted lawn to Parc Olympique.
- **high** [ouchy] Beau-Rivage Palace's central rotunda dome and mansard roofs have crude low-poly faceting and smeared brown textures, its north/side wing reads as a flat box, and the formal lakefront garden directly beneath it is a heavily blurred low-res aerial orthophoto. — Chemin de Beau-Rivage (-295, 670)
  image: reports/visual-qa/w9/ouchy/c15-beau-rivage-clear.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-17.png
  fix: Subdivide and re-texture the Beau-Rivage Palace rotunda dome and zinc/slate mansard roofs with crisp dormers and balustrades, and replace the blurred garden orthophoto with modeled stone terraces, gravel paths, and grass.
- **high** [stfrancois] A detached horizontal roof-ridge truss bar with dangling vertical rods and two floating stone blocks hover 10-15 m in mid-air above the nave and choir roofs of Église Saint-François. — Place Saint-François (-48, -622)
  image: reports/visual-qa/w9/stfrancois/custom/c05-hotel-des-postes-roof-hole.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-01-church-floating-truss.png
  fix: Audit the hero-stfrancois Église Saint-François mesh and exclude any overlapping procedural OSM building footprints/roof dormers inside the church polygon so no stray gable ridge or chimney blocks spawn floating above the roof.
- **high** [stfrancois] A large beige rectangular volume hovers completely detached atop two thin chimneys on the Hôtel des Postes roof ridge with open sky visible underneath, while the adjacent west facade is washed-out cream and the neighboring bank colonnade doorways are blocked by solid slatted stone walls. — Place Saint-François (-45, -565)
  image: reports/visual-qa/w9/stfrancois/custom/c05-hotel-des-postes-roof-hole.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-02-poste-floating-roof-box.png
  fix: Fix the Hôtel des Postes roof dormer/crest geometry in hero-stfrancois (or remove a colliding procedural rooftop building part), unify the west wing stone material with the north facade, and recess real doorways between the monumental colonnade columns.
- **high** [stfrancois] Inside the stone colonnade south-east of Place Saint-François, thin stone shelves jut from the left wall, a crooked slab sticks out of the floor corner, a paper-thin post clips in front of a round column, and green terrain peeks through a gap at the right wall base. — Place Saint-François (colonnade) (26, -552.4)
  image: reports/visual-qa/w9/stfrancois/p077-unnamed-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-13-colonnade-broken-geometry.png
  fix: Clean up the hero-stfrancois / building arcade geometry around (26, -552.4), removing duplicate thin column/shelf meshes and seating the right wall cleanly onto the paved walkway.
- **medium** [ouchy] Prominent lakefront glass structures — Château d'Ouchy's ground-floor winter garden, Hôtel d'Angleterre's arched shopfronts (p108-right), and the CGN paddle steamer's saloon windows (p150) — render as flat opaque matte-black voids instead of reflective glass. _(systemic, ×5)_ — Vieux-Port / Place de la Navigation (-477.6, 845.5)
  image: reports/visual-qa/w9/ouchy/p111-vieux-port-right.png
  fix: Use a physically based low-roughness reflective glass material with subtle interior depth/warmth for hero pavilions, hotel arcades, and CGN steamer windows.
- **medium** [gare] Gare de Lausanne's ground-floor entrance doors are opaque dark brown flat rectangles rather than glazed station concourse doors, and thin white diagonal light-leak streaks appear along the upper stone dentil cornice. — Place de la Gare (-414.1, -354.2)
  image: reports/visual-qa/w9/gare/p063-place-de-la-gare-right.png
  fix: Give the station doors reflective glass panes with a warmly lit concourse interior parallax behind them, and close/darken the upper cornice joints to eliminate white light-leak ticks.
- **medium** [oldtown] Fontaine de la Justice sits on an oversized 6-step circular concrete pedestal, lacks arcing water jets from its bronze spouts, and uses blocky geometric primitives for Lady Justice and polyhedral red flowers. — Place de la Palud (-48.8, -843.3)
  image: reports/visual-qa/w9/oldtown/d01-fountain-full-statue.png
  fix: Reduce the circular base to 1–3 realistic low stone steps conforming to Place de la Palud's slope, add translucent arcing water streams and ripples in the basin, soften the flower bed geometry, and add higher-detail sculpting (blindfold, drapery, and pedestal figures) to Lady Justice.
- **low** [oldtown] Up close on the front of Palais de Rumine, the main entrance door is a featureless flat brown slab, the green Vaud coats of arms look overly flat/vector-like, and the left wing roof dome is an untextured orange truncated pyramid. — Place de la Riponne (Palais de Rumine) (-15, -1048)
  image: reports/visual-qa/w9/oldtown/c17-rumine-portico-close.png
  fix: Add carved wooden door panelling/studs, subtle stone relief shading on the Vaud shields, and standing-seam copper/slate tiling on the Palais de Rumine hipped domes.
- **low** [stfrancois] Église Saint-François's Gothic lancet windows render completely flat pitch-black with no leaded stained-glass texture or subtle sky reflection. — Place Saint-François (-67.9, -630)
  image: reports/visual-qa/w9/stfrancois/p084-place-saint-francois-left.png
  fix: Add dark leaded stained-glass / diamond-quarry texture and low-roughness sky reflection to the church window panes.

## terrain

- **high** [gare] Coarse heightfield slopes and brick-textured terrain spikes/pyramids cut straight through building facades, windows, and road surfaces across steep streets and railway embankments. _(systemic, ×12)_ — Avenue William-Fraisse (-573.5, -302.6)
  image: reports/visual-qa/w9/gare/p066-avenue-william-fraisse-left.png · crop: reports/visual-qa/w9/gare/crops/gare-05-terrain-engulfs-building.png
  fix: Clamp or excavate terrain vertices inside building footprints and along street corridors, and replace steep brick-textured terrain ramps with explicit vertical retaining wall meshes.
- **high** [flon] Lumpy unclipped terrain mounds erupt over curbs and sidewalks, burying the lower halves of ground-floor doors and windows along steep valley-edge streets. _(systemic, ×11)_ — Rue des Côtes-de-Montbenon (-538.6, -771.4)
  image: reports/visual-qa/w9/flon/p025-rue-des-cotes-de-montbenon-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-05-terrain-mounds.png
  fix: Carve or depress terrain vertices inside road, sidewalk, and building footprints so hillslopes terminate cleanly behind retaining walls instead of bulging through sidewalks and ground floors.
- **high** [oldtown] Steep, faceted terrain mounds and sharp spikes erupt directly into roads, stairs, and sidewalks, swallowing half a van on Rue Pierre-Viret and bulging through the upper Escaliers du Marché treads. _(systemic, ×10)_ — Rue Pierre-Viret (45.1, -1077.7)
  image: reports/visual-qa/w9/oldtown/p041-rue-pierre-viret-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-07-terrain-mound-van.png
  fix: Flatten terrain vertices cleanly along road carriageways, bridge approaches, and Escaliers du Marché stair corridors (or carve/offset the DTM under retaining walls and road ribbons) so raw terrain triangles cannot poke above paved surfaces.
- **high** [slopes] Steep railway and roadside embankments render as bare, smooth pale-beige sand dunes with masonry retaining walls abruptly ending or clipping in jagged teeth into the slope. _(systemic, ×9)_ — Quai Jurigoz (-39.9, -39.2)
  image: reports/visual-qa/w9/slopes/p018-quai-jurigoz-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-07-sand-embankment.png
  fix: Texture steep urban and railway embankments with vegetated grass/shrubs, dark gravel/ballast, or continuous stone/concrete retaining walls instead of pale sandy bare terrain.
- **high** [oldtown] Historic hilltop terraces (Esplanade du Château and Cathédrale terrace) lack stone parapets and balustrades, leaving sheer unguarded edges where the bike clips sideways into a 60-degree cliff wall. _(systemic, ×4)_ — Esplanade du Château (95.5, -1139.6)
  image: reports/visual-qa/w9/oldtown/p039-esplanade-du-chateau-chase.png · crop: reports/visual-qa/w9/oldtown/crops/oldtown-14-cliff-wall-no-parapet.png
  fix: Add proper stone retaining parapets/railings along Esplanade du Château and Place de la Cathédrale terrace rims, keep pedestrian paths inset from the retaining wall top, and prevent raw green/sandy cliff faces from smearing over stone terrace walls.
- **high** [ouchy] Steep roadside retaining walls are approximated by stretching a stone-block texture across a coarse terrain mesh, creating deep crinkled V-shaped fabric-like folds with green grass bleeding into the stone creases. _(systemic, ×4)_ — Avenue de l'Élysée (111.5, 532.8)
  image: reports/visual-qa/w9/ouchy/p027-avenue-de-l-elysee-right.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-11.png
  fix: Replace steep stone-textured terrain embankments with dedicated vertical/battered retaining-wall meshes with flat top copings and cleanly recessed ground behind them.
- **high** [flon] Steep embankments beneath Rue du Grand-Pont and Ruelle du Grand-Pont deform into crumpled low-poly cliffs wrapped in stretched tile/masonry textures, with ~14 trees sprouting out of the vertical wall face and pedestrians clipping into the slope. _(systemic, ×3)_ — Place de l'Europe (-297.3, -759.9)
  image: reports/visual-qa/w9/flon/p059-place-de-l-europe-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-10-grand-pont-cliff-trees.png
  fix: Replace the stretched terrain embankment along the north flank of Place de l'Europe and Ruelle du Grand-Pont (`p054`) with stepped vertical stone retaining walls/stairways, exclude tree scattering on slopes steeper than ~35 degrees, and clamp pedestrian navmesh off cliffs.
- **high** [flon] A ~10 m wide, ~4 m deep smooth grey crater/sinkhole opens in the middle of the Voie du Chariot pedestrian plaza, burying pedestrians up to their waist in the pit wall. — Voie du Chariot (-408.5, -767)
  image: reports/visual-qa/w9/flon/p034-voie-du-chariot-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-01-sinkhole.png
  fix: Flatten the heightfield and plaza skirt around the Voie du Chariot / Place de l'Europe junction so the pedestrian slab does not dip into an underground metro/cutout void.
- **high** [gare] Avenue William-Fraisse dead-ends straight into a solid vertical brick-textured terrain cliff where the railway underpass should be, with cars, pedestrians, and trolleybus catenary wires passing directly into the wall. — Avenue William-Fraisse (-598.6, -265)
  image: reports/visual-qa/w9/gare/closeups/cu05-fraisse-underpass.png · crop: reports/visual-qa/w9/gare/crops/gare-02-fraisse-blocked-underpass.png
  fix: Carve a proper underpass cut through the railway embankment heightfield along Avenue William-Fraisse and span the SBB tracks overhead with a railway bridge deck and concrete abutments.
- **high** [stfrancois] The pedestrian street at Place de la Louve dead-ends against a blank dark-grey wall over a surging cobblestone terrain mound, with a huge white sign slab and a lit wall lantern floating in mid-air and an exposed hollow shop interior on the right. — Place de la Louve (-97.6, -819)
  image: reports/visual-qa/w9/stfrancois/custom/c02-place-louve-wall-p005.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-08-place-louve-wall-mound.png
  fix: Check the heightfield and building extrusion around Place de la Louve (-97.6, -819): remove or recess the blocking wall across OSM way 345026555, smooth the cobblestone terrain spike, and attach wall lanterns/signs only to valid exterior wall faces.
- **medium** [oldtown] Large urban banks and plazas around Rue du Bugnon and steep embankments render as barren, featureless pale-sand slopes or lumpy green mounds with sparse spiky grass blades. _(systemic, ×10)_ — Unnamed footway near Rue du Bugnon (586, -1261.1)
  image: reports/visual-qa/w9/oldtown/p029-unnamed-chase.png
  fix: Classify hospital/urban plazas around Rue du Bugnon as paved stone/asphalt or manicured lawn with curb borders instead of raw sandy soil texture, and blend grass blade density smoothly on steep verges.
- **medium** [stfrancois] Terrain bulges into lumpy cobblestone mounds against hero buildings like Église Saint-François and slices diagonally across lower building windows on sloped streets without stepped stone plinths. _(systemic, ×8)_ — Place Saint-François (-67.9, -630)
  image: reports/visual-qa/w9/stfrancois/p084-place-saint-francois-left.png
  fix: Flatten terrain heightfield samples around hero building footprints/plazas and generate proper stepped masonry foundation plinths below ground-floor windows on sloped streets.
- **medium** [slopes] Large open sports and school grounds near Chemin Eugène-Grasset and Piscine de Montchoisi render as vast flat, featureless orange-brown dirt/sand planes missing pitch lines, fencing, and pool details. — Chemin Eugène-Grasset (-134, 322.4)
  image: reports/visual-qa/w9/slopes/p114-chemin-eugene-grasset-chase.png
  fix: Apply sport-surface/athletic-track or grass-pitch textures with court markings and perimeter fencing for OSM leisure=pitch/sports_centre polygons, and render water basins for Piscine de Montchoisi.
- **medium** [flon] The tiled pedestrian terrace breaks into jagged overhanging concrete slabs above a deep dark trench beside a building wall, with tall grass tufts poking straight through the paving slabs. — unnamed (Montbenon) (-772.3, -691.5)
  image: reports/visual-qa/w9/flon/p088-unnamed-chase.png
  fix: Align terrace paving height to the adjacent retaining wall, fill the dark gap between wall and lawn, and mask grass scattering out of paved polygons.

## rider-bike

- **high** [gare] Both bicycle wheels sink roughly 10-15 cm into the road surface, two saddle springs float detached below the seat, and the cyclist has boxy detached t-shirt sleeves, a plastic egg backpack with a floating rear disk, and a featureless face with a clipping helmet strap. _(systemic, ×101)_ — Place de la Gare (-365, -344)
  image: reports/visual-qa/w9/gare/closeups/cu08-rider-front-3q.png · crop: reports/visual-qa/w9/gare/crops/gare-11-bike-sunk-wheels-rider.png
  fix: Raise the bike mesh y-offset by the tire radius shortfall so both tires rest tangent to the ground, attach the saddle springs to the seat rails, smooth the sleeve-to-torso join and backpack silhouette, and refine the helmet/face geometry.
- **high** [ouchy] The bicycle's front and rear tires sink ~10–15 cm into the pavement, while up close the rider has a featureless mannequin face crossed by a dark mask/jaw-band, blocky mitten hands, and hollow single-sided shirt sleeves if the chase camera clips inward. _(systemic, ×6)_ — Quai de Belgique (-440, 797)
  image: reports/visual-qa/w9/ouchy/c05-rider-closeup-front.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-14.png
  fix: Adjust the bicycle vertical ground-contact offset so tires sit flush on the surface, improve rider face/hand geometry and helmet strap fit, and clamp chase camera pullback outside the rider mesh.
- **high** [slopes] Chase camera spring-arm gets pushed directly inside the rider torso and legs by overhanging trees or tight walls, filling 50-70% of the viewport with hollow back-face-culled trouser geometry. _(systemic, ×2)_ — Chemin de Brillancourt (-361, 437.5)
  image: reports/visual-qa/w9/slopes/p139-chemin-de-brillancourt-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-01-cam-clip.png
  fix: Enforce a minimum camera-to-rider standoff distance, ignore foliage/tree collision in the camera raycast, and fade or hide the rider mesh when the camera is closer than ~1.2 m.
- **high** [flon] Low-hanging tree foliage triggers chase-camera collision pull-in directly inside the rider's legs and bicycle top tube, completely obstructing the player's view. — Allée Ernest-Ansermet (-469.2, -658.5)
  image: reports/visual-qa/w9/flon/p072-allee-ernest-ansermet-chase.png · crop: reports/visual-qa/w9/flon/crops/flon-14-camera-clip.png
  fix: Exclude tree-foliage canopies from chase-camera spring-arm collision raycasts (or clamp minimum camera distance behind the rider while fading intervening leaves).
- **high** [slopes] Both tires of the player bicycle are sunk ~15-20 cm below the asphalt road surface, and the rider model looks cartoonishly low-poly (sausage-cylinder fingers, smooth untextured tube arms, sharp elbow kinks, mannequin face). _(systemic, ×1)_ — Avenue d'Ouchy (-175.5, -29.1)
  image: reports/visual-qa/w9/slopes/custom/c03b-rider-front-cam.png · crop: reports/visual-qa/w9/slopes/crops/slopes-11-sunk-bike-wheels.png
  fix: Raise the bicycle ground-contact offset by the tire radius so tires rest flush on the road mesh, and upgrade rider hands, sleeves, clothing folds, and helmet/head mesh detail.
- **medium** [oldtown] The rider's black backpack floats detached behind their back, their pelvis hovers forward of the saddle, the bike wheels sink through uncollided fountain steps, and hands look like blocky clay mittens in first-person. — Place de la Palud (-52, -846)
  image: reports/visual-qa/w9/oldtown/c27-rider-closeup-side.png
  fix: Attach the backpack flush to the torso spine bone, align the rider's hip root onto the bicycle saddle, refine hand meshes for first-person view, have the pushing animation hold the handlebar stem rather than only the saddle, and add step colliders to Fontaine de la Justice.
- **medium** [flon] The bicycle's front and rear tires sink ~10 cm into the pavement, the rider's shirt sleeves detach as floating caps with visible gaps at the shoulders, the head is a smooth featureless egg, and in first-person view (`x13`) gapped capsule fingers grip the inner edge of the handlebar grips. _(systemic, ×3)_ — Esplanade du Flon (-501.1, -826)
  image: reports/visual-qa/w9/flon/x11-rider-front.png · crop: reports/visual-qa/w9/flon/crops/flon-21-rider-tires-shoulders.png
  fix: Raise the bike wheel-contact origin by the tire radius/sink offset (~0.08-0.10 m), weld shoulder/sleeve geometry onto the torso, add subtle facial features or sunglasses, and refine first-person hand mesh alignment on the grips.
- **medium** [stfrancois] Both bicycle tires sink ~10 cm below the cobblestone surface, and in first-person view the rider's untextured clay-like hands grip the bare metal handlebar inside the rubber grips. _(systemic, ×1)_ — Place Saint-François (-35, -642)
  image: reports/visual-qa/w9/stfrancois/custom/c10-rider-side-closeup.png
  fix: Raise the bike wheel contact offset by ~0.08-0.10 m so tires rest flush on the ground surface, shift hand IK targets outward onto the handlebar grips, and add skin/fabric texture detail to rider arms and clothing.

## trees

- **high** [ouchy] Detached leaf-card clusters and stretched diagonal foliage ribbons float completely disconnected in mid-air meters away from tree canopies, including directly in the game's starting view at Place de la Navigation. _(systemic, ×18)_ — Quai d'Ouchy (44.7, 811.4)
  image: reports/visual-qa/w9/ouchy/p120-quai-d-ouchy-right.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-04.png
  fix: Anchor every foliage leaf-card quad strictly to an existing branch endpoint and clamp per-card transform matrices so stray/stretched leaf billboards cannot detach into open sky.
- **high** [slopes] Trees and oversized bushes stand directly inside paved asphalt roads, intersections, and narrow lanes, and sunlit bushes blow out to glaring white while exposing their solid inner core spheres through sparse leaf cards. _(systemic, ×7)_ — Avenue de Florimont (434, -137.3)
  image: reports/visual-qa/w9/slopes/p029-avenue-de-florimont-chase.png · crop: reports/visual-qa/w9/slopes/crops/slopes-09-bushes-in-road.png
  fix: Exclude tree and shrub placement from all road, intersection, and sidewalk polygons (or add recessed tree pits only on wide sidewalks), darken the inner shrub core, and reduce foliage specular/albedo to prevent white clipping.
- **high** [gare] Trees, hedges, and bicycle racks are placed in impossible locations: a large hedge with an exposed dark grey core blocks half of Avenue Eglantine, mature trees grow straight out of the road on Rue de l'Ecole-Supérieure, and a bicycle sits halfway up the near-vertical brick cliff on Avenue d'Ouchy. _(systemic, ×6)_ — Avenue Eglantine (478.7, -161.8)
  image: reports/visual-qa/w9/gare/p096-avenue-eglantine-chase.png · crop: reports/visual-qa/w9/gare/crops/gare-13-hedge-blocking-lane.png
  fix: Filter tree, hedge, and bike-rack placements against road carriageway polygons, parked vehicle bounds, and steep retaining-wall slopes (>30 degrees).
- **medium** [ouchy] Mature plane tree trunks along the Ouchy lakefront promenade are over-scaled into massive 1.5–2 m cylindrical columns with blurry blotchy bark, occasional bright horizontal UV seam rings (c02), and no root flare or sidewalk tree grates. _(systemic, ×30)_ — Vieux-Port / Quai d'Ouchy promenade (-445.6, 996.3)
  image: reports/visual-qa/w9/ouchy/p144-unnamed-right.png
  fix: Scale plane-tree trunk diameters down to realistic 0.5–0.9 m, use sharper tiled bark albedo/normal maps without horizontal seams, add root flare, and place iron grates or gravel beds in paved areas.
- **medium** [slopes] Many deciduous tree trunks display a sharp dark horizontal ring or slit seam slicing around the bark ~40-50 cm above ground, plane/birch trees fork into bare truncated low-poly sticks, and close-up leaves read as oversized flat green cards. _(systemic, ×25)_ — Rue de l'Eglise Anglaise (-279.6, -71)
  image: reports/visual-qa/w9/slopes/custom/c09-p011-cam-clip-context.png
  fix: Fix the trunk flare-to-shaft cylinder seam/UV wrap near the base, taper upper limbs smoothly into fine twigs inside the canopy, and reduce individual leaf-card scale with softer alpha edges.
- **medium** [oldtown] Trees display abrupt, untapered cylindrical branch stubs ending mid-canopy like sawed poles, coarse alpha-dithered leaf cards, and trunks planted directly onto flat dark asphalt with no tree pits or grates. _(systemic, ×20)_ — Place de la Cathédrale (42, -912)
  image: reports/visual-qa/w9/oldtown/c12-cathedrale-west-portal.png
  fix: Taper branch tips smoothly down to twigs before leaf clusters, refine leaf alpha-test/mipmap coverage to remove grid dithering, and add recessed soil/grate tree pits around urban street-tree bases.
- **medium** [flon] Street and plaza trees sprout straight out of bare stone tiles and asphalt with zero tree grates or soil pits, several show blunt cut branches or floating leaf/polygon shards (`p056`, `p102`, `x17`), and Montbenon conifers (`p069`) look like thick cylinders with flat horizontal frond cards. _(systemic, ×18)_ — Esplanade du Flon (-501.1, -826)
  image: reports/visual-qa/w9/flon/x10-flon-miroiterie-mercier.png
  fix: Add recessed square cast-iron grates or soil/mulch beds around paved-area trees, fix branch termination/detached foliage clusters, and add organic tapering/depth to conifer foliage meshes.
- **medium** [stfrancois] Mature street tree trunks display a sharp horizontal cut/seam ring ~1 m above the ground, and detached green foliage tufts float in mid-air above several tree crowns. _(systemic, ×12)_ — Place Saint-François (-35, -642)
  image: reports/visual-qa/w9/stfrancois/custom/c10-rider-side-closeup.png
  fix: Weld or seamlessly blend the lower trunk flare with the upper trunk cylinder UVs/normals, and constrain foliage cards strictly within branch-tip radii so no isolated clusters float detached in the sky.

## metro

- **high** [flon] A broken metro train with hollow open-top carriages and floating detached white roof panels sits directly on the Place de l'Europe pedestrian plaza, while the iconic underground Lausanne-Flon M1/M2 Tschumi glass-and-steel station pavilion is missing and replaced by a small blurry-roofed box. — Place de l'Europe (-270, -715)
  image: reports/visual-qa/w9/flon/x01-europe-overview.png · crop: reports/visual-qa/w9/flon/crops/flon-08-europe-metro-train.png
  fix: Fix the M1/M2 metro car roof geometry and move the Lausanne-Flon tracks underground beneath Place de l'Europe (M1 emerges west of Flon), and model the glazed steel Tschumi/Merlini metro entrance canopy and escalators on Place de l'Europe.
- **high** [gare] Place de la Gare's north plaza and M2 Lausanne-Gare metro entrance look barren and unfinished, with a single-pole flat beige umbrella slab standing on empty concrete, no tl bus shelters or stop bays, a sharp 90-degree asphalt box corner jutting into the plaza, and no visible stairwell/escalator entrance for the M2. — Place de la Gare (-326.2, -334.9)
  image: reports/visual-qa/w9/gare/p061-place-de-la-gare-chase.png · crop: reports/visual-qa/w9/gare/crops/gare-10-place-gare-barren-plaza-m2.png
  fix: Build out Place de la Gare with proper tl bus shelters, timetable totems, curbs/markings along the plaza edge, realistic granite paving joints, and a recognizable glass-and-steel M2 Lausanne-Gare metro access stairwell/escalator with blue/red m2 signage.
- **high** [slopes] A pale beige terrain embankment bulges directly across and buries the right-hand Metro M2 concrete track just north of the Chemin des Délices overpass. — Chemin des Délices (-399.5, 9.2)
  image: reports/visual-qa/w9/slopes/custom/c06-p057-m2-overpass-top.png · crop: reports/visual-qa/w9/slopes/crops/slopes-16-m2-track-buried.png
  fix: Apply a terrain trench/cutout corridor along the entire open-air M2 guideway with proper retaining walls up to the tunnel portal so terrain never intrudes into the track gauge.

## people

- **high** [ouchy] Nearby pedestrians suffer from harsh screen-door dither transparency that exposes the bike through their torsos, featureless doll faces, blocky hair/neck seams, knife-thin hands, legs clipping through skirts, and no collision avoidance with the rider or hedges. _(systemic, ×35)_ — Quai des Savoyards (-693.4, 820.4)
  image: reports/visual-qa/w9/ouchy/p098-quai-des-savoyards-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-15.png
  fix: Refine pedestrian models (natural faces, hands, hair, skirt skinning), steer pedestrians around the player bike and roadside hedges, and replace coarse screen-door dithering with smooth spatial avoidance.
- **high** [flon] Pedestrians float ~8 m in mid-air alongside the Passerelle du Flon concrete pillar (`x15`), poke legs through the underside of the footbridge deck (`x02`), float above the Grand-Pont sidewalk (`p057`), clip through bus-shelter glass (`x13`), and merge into each other (`p056`). _(systemic, ×7)_ — Place de l'Europe (-275, -715)
  image: reports/visual-qa/w9/flon/x15-europe-metro-train.png · crop: reports/visual-qa/w9/flon/crops/flon-15-floating-pedestrian.png
  fix: Snap pedestrian ground elevation to the exact walkable layer (bridge deck vs plaza below) with proper foot-offset, keep footbridge walkers inside railings, add obstacle avoidance around bus shelters/cars, and add personal-space separation between agents.
- **medium** [oldtown] Pedestrians look like rigid plastic mannequins with featureless faceted clay faces, stiff arms, skirt/leg clipping, and frequently sink knee-deep into stairs or walk through benches. _(systemic, ×30)_ — Place de la Palud (-55, -848)
  image: reports/visual-qa/w9/oldtown/c01-palud-square-chase.png
  fix: Smooth pedestrian head/limb geometry and skin shading, fix dress skinning so thighs do not poke through skirts, and sample stair/deck colliders for NPC ground height on Palais de Rumine perron steps.
- **medium** [stfrancois] Near-camera pedestrian fade dithering creates a huge distracting grey checkerboard ghost across the screen, and close-up pedestrians show detached/pinched wrist gaps and featureless plastic mannequin faces. _(systemic, ×14)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w9/stfrancois/p090-rue-du-grand-pont-chase.png
  fix: Cull pedestrians cleanly behind/near the chase camera instead of giant screen-door dithering, close the wrist mesh gap between forearm and hand, and improve face/hair shading.
- **medium** [gare] Pedestrians walk directly through one another, clip limbs into building facades, and look noticeably toy-like with stiff blocky limbs and flat unshaded clothing. _(systemic, ×12)_ — Place de la Gare (-414.1, -354.2)
  image: reports/visual-qa/w9/gare/p063-place-de-la-gare-right.png
  fix: Add simple pedestrian-to-pedestrian separation and wall-offset margins on sidewalks, and upgrade character shading/proportions to reduce blocky silhouettes.
- **medium** [slopes] Pedestrians look like stiff low-poly mannequins with visible arm-joint gaps, dark featureless oval faces, and occasionally walk directly through each other; bus passengers appear as floating flat ovals. _(systemic, ×8)_ — Chemin des Délices (-399.5, 9.2)
  image: reports/visual-qa/w9/slopes/p057-chemin-des-delices-chase.png
  fix: Add pedestrian-to-pedestrian separation steering, smooth shoulder/elbow skinning to remove joint gaps, add basic facial features/hair shading, and seat bus passengers properly.

## docks

- **high** [ouchy] Blue triangular holes open along the seam between the white concrete quay coping and the stone promenade paving revealing water/void underneath, while a sailboat's bow/forestay clips directly onto the quay. _(systemic, ×4)_ — Quai des Savoyards (-792.7, 728.9)
  image: reports/visual-qa/w9/ouchy/p092-quai-des-savoyards-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-06.png
  fix: Add overlapping side skirts where quay copings meet lakeside paving to eliminate seam gaps, and offset moored boat berths at least 1.5 m clear of the quay wall.
- **high** [ouchy] The lakeside stone parapet wall breaks open with a ~5 m missing section and warps into a steep U-shaped dip with a detached coping strip floating above it. — Quai de Belgique (563.2, 1045.6)
  image: reports/visual-qa/w9/ouchy/c10-p159-warped-wall-closeup.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-01.png
  fix: Construct lakeside stone parapet walls at a constant horizontal crest elevation (stepped cleanly where needed) instead of draping vertices directly onto noisy terrain triangles, and close segment breaks.
- **medium** [ouchy] The CGN Ouchy landing pier is missing maritime landing infrastructure (boarding gangways, bollards, mooring ropes, fender pilings, CGN signage), and the adjacent Débarcadère terminal building looks like a drab generic grey office block. — Débarcadère d'Ouchy (CGN Pier) (-521.7, 1001.4)
  image: reports/visual-qa/w9/ouchy/c12-cgn-steamer-pier.png
  fix: Add CGN boarding gangways, cast-iron mooring bollards, hawsers, timber fender pilings, and recognizable blue-and-white CGN terminal signage at Débarcadère d'Ouchy.

## rail

- **high** [gare] The SBB railway yard immediately south of Gare de Lausanne is covered by a huge flat featureless grey opaque slab that hides tracks, ballast, trains, and platform roofs. — Place de la Gare (-350, -245)
  image: reports/visual-qa/w9/gare/closeups/cu03-gare-tracks-overview.png · crop: reports/visual-qa/w9/gare/crops/gare-04-gare-tracks-grey-slab.png
  fix: Replace or lower the opaque grey ground/roof slab covering the station throat so individual tracks, ballast, platform canopies, and SBB trains are visible behind the station.
- **high** [slopes] SBB railway overhead catenary wires along Quai Jurigoz angle upward and terminate abruptly in empty mid-air against the sky with no supporting masts or portals. — Quai Jurigoz (115.5, 113.3)
  image: reports/visual-qa/w9/slopes/p045-quai-jurigoz-left.png · crop: reports/visual-qa/w9/slopes/crops/slopes-13-catenary-midair.png
  fix: Terminate catenary spans cleanly at valid mast/portal nodes and drop dangling wire segments whose far endpoint falls outside the built rail network or lacks a gantry.

## props

- **high** [slopes] A thick grey trolleybus/utility pole pierces straight through the aluminum canopy roof of the Jardin botanique bus shelter. — Avenue de Cour (-853.9, 162.7)
  image: reports/visual-qa/w9/slopes/p066-avenue-de-cour-right.png · crop: reports/visual-qa/w9/slopes/crops/slopes-06-pole-in-shelter.png
  fix: Run a footprint clearance check between street poles and bus shelters so poles snap outside shelter bounding boxes by at least 0.6 m.
- **medium** [stfrancois] Several shop signs render backwards or double-overlapping, awning triangular side brackets poke upward above the awning roof, cartoonish red/blue/green horizontal stripes band facades, and a bakery sign ('Paillasse') is stamped onto Église Saint-François. _(systemic, ×10)_ — Rue de l'Ancienne-Douane (394.6, -784.5)
  image: reports/visual-qa/w9/stfrancois/p032-rue-de-l-ancienne-douane-chase.png
  fix: Fix UV horizontal flip on shop signs, align awning side-gusset triangles beneath the sloped canopy instead of above it, tone down/remove artificial primary-colored fascia bars, and suppress OSM shop signs from attaching to church/monument walls.
- **medium** [oldtown] A thick tree trunk grows directly through the center of a wooden park bench, while other benches and trash cans sit tilted or floating on steep cobblestone slopes or stacked overlapping. _(systemic, ×8)_ — Promenade de la Solitude (338.1, -865.1)
  image: reports/visual-qa/w9/oldtown/p093-promenade-de-la-solitude-right.png
  fix: Reject or offset prop placements within 1.5 m of tree trunks or on terrain slopes steeper than ~12°, extend bench/bin pedestals downward into sloped ground so legs never hover, and deduplicate overlapping bench nodes.
- **medium** [flon] Street furniture and transit props appear in impossible spots: duplicate 'Lausanne-Flon' bus totems stand directly on the cobblestone road edge and flush in front of the shelter (`p056`), a yield sign stands in mid-lane (`p017`), benches clip into each other (`p041`), café umbrellas block the cycling route (`p059`), and bikes park on grass (`p001`). _(systemic, ×6)_ — Place de l'Europe (-225.4, -686.2)
  image: reports/visual-qa/w9/flon/p056-place-de-l-europe-chase.png
  fix: Deduplicate nearby transit stop totems, offset poles/signs cleanly behind curbs, add bounding-box overlap checks for benches and terrace umbrellas, and keep bike racks on paved surfaces.
- **medium** [stfrancois] Trolleybus overhead wire crossbars float detached in mid-air with broken or missing catenary wire segments along Avenue Benjamin-Constant and misaligned spans across Place Saint-François. _(systemic, ×6)_ — Avenue Benjamin-Constant (259.4, -555.4)
  image: reports/visual-qa/w9/stfrancois/p061-avenue-benjamin-constant-chase.png
  fix: Ensure catenary wire polylines connect continuously between every overhead span crossbar without LOD/thickness culling dropping the thin wires before the crossbars.
- **medium** [ouchy] Overhead trolleybus catenary wires end abruptly in mid-air without attaching to wall brackets or poles, while nearby Place de la Navigation flagpole banners (p103) are blank solid white/red rectangles and a black fence at the CGN pier (p150) slices through a tree trunk. _(systemic, ×5)_ — Avenue d'Ouchy / Place de la Navigation (-513.2, 778.1)
  image: reports/visual-qa/w9/ouchy/p108-avenue-d-ouchy-right.png
  fix: Anchor catenary span wires cleanly to building rosettes or poles, add subtle Lausanne/Olympic graphics and fabric shading to Place de la Navigation banners, and clip fences around tree trunks.
- **low** [oldtown] Wall lanterns occasionally mount directly in front of second-floor window glass, sink into wall ledges, or leave empty streetlight brackets with no fixture. _(systemic, ×6)_ — Rue Saint-Martin (257.7, -1184.7)
  image: reports/visual-qa/w9/oldtown/p021-rue-saint-martin-right.png
  fix: Offset wall-mounted lantern positions onto solid masonry piers between window bays and verify streetlight brackets always spawn their luminaire head.
- **low** [slopes] Bus shelter timetable displays show crude placeholder horizontal black bars instead of TL route text, shelter glass has a foggy white smudge, and the adjacent blue street sign leans off-vertical. _(systemic, ×4)_ — Avenue de Cour (-853.9, 162.7)
  image: reports/visual-qa/w9/slopes/p066-avenue-de-cour-right.png
  fix: Render a crisp procedural TL timetable/network map texture inside shelter frames, use cleaner subtly reflective glass, and keep signposts strictly vertical on sloped terrain.
- **low** [ouchy] The PubliBike station right at the player's starting point uses completely flat, untextured bright plastic-red boxes for its terminal and docks with no touchscreen, QR decals, or metallic wear. _(systemic, ×3)_ — Place de la Navigation (-440, 800)
  image: reports/visual-qa/w9/ouchy/c02-ride-forward.png
  fix: Add powder-coated metal roughness variation, screen/branding decals on the kiosk totem, and subtle contact grime around base plates.

## signs

- **high** [ouchy] Pavement markings ('ZONE 30' and yield triangle) are oriented upside-down and clip over the gutter edge on Chemin de la Métairie, while shop signs like 'White Horse' (p078-right) and a stray 'S' (p108-right) float directly across glass window mullions. _(systemic, ×4)_ — Chemin de la Métairie (558.3, 503.7)
  image: reports/visual-qa/w9/ouchy/p041-chemin-de-la-metairie-chase.png · crop: reports/visual-qa/w9/ouchy/crops/ouchy-18.png
  fix: Orient road-marking decals to match lane direction and fit inside curb bounds, and restrict storefront sign placement to solid wall/lintel bands above window openings.
- **medium** [flon] 'POMPES FUNÈBRES' (funeral home) and 'Candies' (`p052`) both display bright hanging clothing racks and mannequins inside while 'POMPES FUNÈBRES' clips through the arch frames; 'Brasserie Belleville' and 'GELATERIA' use near-invisible white text on cream walls; and the yellow 'ENTREPÔT' sign is clipped by an adjacent corner. _(systemic, ×6)_ — Place de l'Europe (-309.7, -716.6)
  image: reports/visual-qa/w9/flon/p060-place-de-l-europe-right.png · crop: reports/visual-qa/w9/flon/crops/flon-27-pompes-funebres.png
  fix: Match procedural shop interior templates to OSM shop/amenity tags (exclude clothing racks from funeral homes, candy shops, offices), offset fascia text cleanly onto a sign board, enforce text-background contrast, and keep murals within unobstructed wall spans.
- **medium** [slopes] Road markings overlap and clash across lanes: blue parking lines slice straight down the driving lane across the white 30 ZONE stencil, yellow bus-bay zig-zags overlap bike lanes and cobblestone gutters, and yellow dashes z-fight with white lines. _(systemic, ×6)_ — Chemin du Closelet (-114.2, -58.8)
  image: reports/visual-qa/w9/slopes/p016-chemin-du-closelet-chase.png
  fix: Offset blue-zone parking bays strictly to the curb edge, suppress yellow bike-lane dashes inside bus-bay zig-zags, inset zig-zags inside the cobblestone gutter, and layer road decals with distinct polygon offsets.
- **medium** [slopes] Crosswalk traffic signals on Avenue de Montchoisi are duplicated onto four closely spaced poles with the red/green pedestrian aspects facing vehicle traffic instead of perpendicular across the zebra crossing, and the stop bar is missing on the right lane. — Avenue de Montchoisi (124.9, 274.5)
  image: reports/visual-qa/w9/slopes/p109-avenue-de-montchoisi-chase.png
  fix: Mount pedestrian signal heads perpendicular (90 degrees) to vehicle heads on shared poles rather than spawning four separate poles, and draw white stop bars across both approach lanes.
- **low** [flon] Floating white 3D landmark POI labels ('Église Saint-François', 'Grand-Pont', 'Tour Bel-Air', 'Cathédrale de Lausanne') draw right through opaque building walls and windows and remain visible even with `?nohud`. _(systemic, ×15)_ — Place Grand-Saint-Jean (-229, -825.3)
  image: reports/visual-qa/w9/flon/p048-place-grand-saint-jean-right.png
  fix: Hide world-space POI pill labels when `?nohud` is set, and enable depth-testing or line-of-sight occlusion during normal play so labels do not bleed through buildings.
- **low** [gare] Floating 3D POI label pills ('Gare de Lausanne', 'Plateforme 10', 'Église Saint-François') remain visible under ?nohud and overlap carved facade lettering, and a dotted overhead wire crossbar floats disconnected near Église Saint-François. _(systemic, ×5)_ — Place de la Gare (-370.2, -344.6)
  image: reports/visual-qa/w9/gare/closeups/cu12-gare-central-pediment.png
  fix: Hide in-world POI pills when ?nohud is active (or lift them cleanly above roof peaks so they never occlude facade lettering), and anchor or remove the floating overhead crossbar near Église Saint-François.
- **low** [stfrancois] A floating POI label ('Église Saint-...') bleeds faintly through solid buildings, and tl bus shelters have blank featureless blue rectangles atop their stop poles instead of bus icons/line numbers. _(systemic, ×3)_ — Rue Caroline (360, -780)
  image: reports/visual-qa/w9/stfrancois/p030-rue-caroline-chase.png
  fix: Depth-test or occlude floating landmark labels behind buildings (or hide them when nohud is active), and populate tl bus-stop pole signs with the standard Swiss bus pictogram and line badges.

## sky-light

- **high** [stfrancois] Extreme dynamic-range mismatch leaves shaded asphalt across Place Saint-François crushed near pitch-black while sun-facing facades and concrete sidewalks blow out to clipped near-white. _(systemic, ×19)_ — Place Saint-François (-40.7, -583.9)
  image: reports/visual-qa/w9/stfrancois/p082-place-saint-francois-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-12-stfrancois-lighting-contrast.png
  fix: Raise asphalt base albedo/roughness realism and ambient sky fill in shadows while clamping plaster/concrete albedo below ~0.75 and tuning ACES tone-mapping exposure so sunlit Lausanne stone facades retain detail without crushing shadows.
- **medium** [oldtown] Sunlit pale facades and open squares blow out to glaring near-pure white (losing architectural detail), contrasting sharply with huge completely blank matte-brown/grey ground-floor foundation skirts elsewhere. _(systemic, ×15)_ — Place du Tunnel (104.2, -1265.7)
  image: reports/visual-qa/w9/oldtown/p015-place-du-tunnel-right.png
  fix: Lower peak albedo on pale plaster/stone materials (cap reflectance <= 0.75) or soften ACES tone-mapping highlight shoulder, and apply textured ashlar stone plinths to tall downhill foundation skirts instead of flat solid brown/grey boxes.
- **medium** [gare] Direct sunlight blows out cobblestone paving and sunlit shrubs to near-pure white highlights, while occasional trees and hedges show stretched green polygon spikes or exposed dark grey inner core blobs. _(systemic, ×8)_ — Rue du Petit-Chêne (-271.1, -476.1)
  image: reports/visual-qa/w9/gare/p013-rue-du-petit-chene-chase.png
  fix: Tone down specular/albedo brightness on cobblestone materials and foliage under ACES/filmic tone mapping, fix stray stretched leaf vertices on tree meshes, and darken/increase leaf card density on hedges so the inner core stays hidden.
- **low** [flon] Deeply tree-shaded avenues crush asphalt, vehicles, and sidewalks toward near-black due to overly dark shadow ambient fill. _(systemic, ×6)_ — Avenue Jules-Gonin (-758.9, -789)
  image: reports/visual-qa/w9/flon/p008-avenue-jules-gonin-chase.png
  fix: Increase sky hemisphere / ambient bounce fill slightly in shadow areas (or lift shadow tonemapping toe) so shaded asphalt and vehicles retain mid-tone detail on sunny days.
- **low** [oldtown] A coarse blocky checkerboard shadow/dither pattern appears on awning undersides close to the chase camera, and a thin crisp black seam runs down the center of several asphalt streets. _(systemic, ×5)_ — Place de la Palud (-60, -855)
  image: reports/visual-qa/w9/oldtown/d08-rider-pedalling-chase.png
  fix: Use finer blue-noise or alpha-to-coverage dithering for near-camera occluder fade (instead of coarse checkerboard blocks) and weld center vertices along asphalt road strips to eliminate the longitudinal dark hairline.

## grass

- **high** [stfrancois] Dense 3D green grass blades sprout straight through the asphalt roadway and yellow pedestrian crossing at the east end of Grand-Pont and on other streets. _(systemic, ×5)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w9/stfrancois/p090-rue-du-grand-pont-chase.png · crop: reports/visual-qa/w9/stfrancois/crops/stfrancois-05-grand-pont-road-grass.png
  fix: Mask grass blade scattering and green terrain splats strictly outside road, sidewalk, plaza, and crosswalk polygons with an inward margin of at least 0.5 m.
- **medium** [flon] Park paths on Esplanade de Montbenon meet uniform carpet-like grass along a razor-sharp straight line with no stone edging or dirt shoulder, while neon-green grass bleeds through the curb on Place des Pionnières (`p053`). _(systemic, ×7)_ — Allée Ernest-Ansermet (-515.6, -663.8)
  image: reports/visual-qa/w9/flon/p075-allee-ernest-ansermet-chase.png
  fix: Add subtle granite edging or a feathered soil/gravel transition along park path borders on Montbenon, desaturate bright grass fringes, and clip grass blades strictly outside curbed street polygons.
- **medium** [stfrancois] Hedges expose a solid opaque black rectangular core box through sparse leaf cards, and the large sloped grass embankment along Avenue du Tribunal-Fédéral / Mon-Repos lacks stone retaining walls and railings. _(systemic, ×5)_ — Rue Mathurin-Cordier (606.3, -797.9)
  image: reports/visual-qa/w9/stfrancois/p042-rue-mathurin-cordier-right.png
  fix: Replace the black hedge core material with a dark dappled foliage texture and denser leaf coverage, and add low stone retaining walls/railings along steep park embankments around Parc de Mon-Repos.
- **low** [ouchy] Sparse, stiff vertical grass tufts poke directly out of bare dirt/concrete slopes and paved plaza edges along the lakefront parks instead of forming cohesive lawn turf. _(systemic, ×8)_ — Espace Jacques Rogge (-13.2, 767.6)
  image: reports/visual-qa/w9/ouchy/p062-espace-jacques-rogge-chase.png
  fix: Mask grass instancing strictly inside lawn polygons away from concrete/sand margins, increase local clump density with softer blade lean, and align turf albedo with blade color.

## boats

- **medium** [ouchy] Moored marina boats along Port d'Ouchy repeat identical cloned white sailboats side by side with a motorboat touching/overlapping its neighbor, and the outer breakwater tip (p156) reads as a smooth rounded beige sandbar blob rather than a stone jetty. _(systemic, ×6)_ — Quai des Savoyards / Port d'Ouchy (-660.3, 850.9)
  image: reports/visual-qa/w9/ouchy/p099-quai-des-savoyards-right.png
  fix: Vary boat models, hull stripes, bimini/sail covers, and spacing to prevent overlap, and replace the rounded breakwater blob with rock armor and a harbor navigation light.
