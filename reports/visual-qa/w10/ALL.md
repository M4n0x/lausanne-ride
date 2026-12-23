# Visual QA findings (w10)

Zones: flon (31), gare (22), oldtown (27), ouchy (27), slopes (26), stfrancois (26)

| owner | high | medium | low |
|---|---|---|---|
| buildings | 18 | 17 | 7 |
| roads | 13 | 8 | 3 |
| traffic | 9 | 7 | 0 |
| hero-buildings | 8 | 0 | 3 |
| terrain | 7 | 4 | 0 |
| walls | 7 | 1 | 0 |
| trees | 3 | 5 | 1 |
| metro | 3 | 0 | 0 |
| people | 2 | 4 | 0 |
| rider-bike | 2 | 2 | 2 |
| signs | 1 | 4 | 1 |
| grass | 1 | 1 | 1 |
| rail | 1 | 0 | 0 |
| props | 0 | 6 | 1 |
| sky-light | 0 | 1 | 1 |
| docks | 0 | 1 | 1 |
| boats | 0 | 2 | 0 |

## buildings

- **high** [flon] Ground-floor retail along Voie du Chariot, Esplanade du Flon (Les Mercier, La Miroiterie), Rue du Port-Franc, and Lausanne Palace on Rue du Grand-Chêne (p112) still renders as dead matte-charcoal or empty outline slabs, while a giant blank grey box wall still occludes five bays of arches on Rue de Genève (p033). _(systemic, ×13)_ — Voie du Chariot (-605.7, -834)
  image: reports/visual-qa/w10/flon/p020-voie-du-chariot-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-08-dead-storefronts.png
  fix: Replace solid matte-charcoal ground-floor placeholders on Flon commercial blocks and Lausanne Palace with reflective glazed vitrines, recessed entrances, warm lit interiors, and shop signage; remove the protruding grey occlusion wall on Rue de Genève (p033).
- **high** [oldtown] Ground-floor doors still float up to 2 m above downhill pavements while neighboring doors, arches, and ground-floor windows sink halfway into sloped sidewalks. _(systemic, ×12)_ — Chemin de Couvaloup (194.9, -1209)
  image: reports/visual-qa/w10/oldtown/v_p018-chemin-de-couvaloup-right.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-12-floating-buried-doors.png
  fix: Snap each door threshold individually to the local terrain height at its x/z coordinate and suppress or adjust ground-floor windows and arches whose base falls below pavement level on steep hills.
- **high** [gare] Shopfront fascia lettering ('M3 KEBAB & PIZZA') still overlaps and z-fights directly over first-floor window sills, and rectangular shopfront boxes still project over and collide with procedural ground-floor arches on sloped streets. _(systemic, ×8)_ — Avenue Louis-Ruchonnet (-482.3, -415.5)
  image: reports/visual-qa/w10/gare/p009-avenue-louis-ruchonnet-left.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-11-kebab-sign-zfight.png
  fix: Clamp shopfront fascia sign elevation strictly below the first-floor window sill height with a forward offset from the wall, and suppress procedural ground-floor arches wherever an explicit shopfront bay is generated.
- **high** [flon] The prominent twin-turret château building overlooking Grand-Pont has a hollow missing roof face and detached roof slabs floating between its spires (visible across Place de l'Europe), while flat canopies and triangular eaves float detached in mid-air at p102, p017, p106, p113, and x02/x15 (plus a blurry grass-textured roof at x15/x26). _(systemic, ×7)_ — Rue du Grand-Chêne / Place Saint-François (-170, -610)
  image: reports/visual-qa/w10/flon/x28-chateau-hollow-roof.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-06-chateau-hollow-roof.png
  fix: Fix multi-part pitched/turret roof assembly and clipped overhang generation so roof faces close cleanly without holes or detached floating eaves, and prevent grass terrain texture from projecting onto low flat building roofs (x15/x26).
- **high** [oldtown] Protruding translucent shopfront boxes and fascia signs (BANG & OLUFSEN, MAISON TRICOT, Onaluah) still jut outward in front of historic facades and overlap first-floor windows and shutters. _(systemic, ×7)_ — Rue William-Haldimand (-293.6, -901.6)
  image: reports/visual-qa/w10/oldtown/v_p060-rue-william-haldimand-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-06-protruding-storefront.png
  fix: Flush-mount storefront bays into the facade wall plane (<= 0.15 m extrusion) and clamp storefront and sign top elevation strictly below the first-floor window sill line.
- **high** [ouchy] Lakeside pavilions, kiosks, and Débarcadère structures still have paper-thin, zero-thickness untextured flat tan canopy/butterfly roof planes hovering over blank white walls with visible gaps and no fascia or columns. _(systemic, ×7)_ — Quai des Savoyards (-660.3, 850.9)
  image: reports/visual-qa/w10/ouchy/p099-quai-des-savoyards-left.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-05.png
  fix: Extrude pavilion and kiosk roofs with realistic slab thickness, fascia bands, textured soffits, and structural columns seated flush on the walls and ground.
- **high** [gare] Paper-thin detached beige rectangular roof or awning slabs float unsupported in mid-air from building facades, corners, and upper floors across multiple streets. _(systemic, ×6)_ — Boulevard de Grancy (-445.8, -174.9)
  image: reports/visual-qa/w10/gare/p080-boulevard-de-grancy-chase.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-05-grancy-floating-slabs.png
  fix: Identify and remove orphan/oversized horizontal overhang or building-part roof planes that lack supporting walls below them (or clamp awning/canopy projections tightly to their host facade width and ground-floor elevation).
- **high** [stfrancois] Two procedural buildings severely intersect across their lower stories on Rue Caroline creating chaotic double facades, flanked by giant blank charcoal/olive ground-floor boxes and protruding concrete walls blocking sidewalks on Rue Caroline, Rue Saint-Pierre, Grand-Pont, and Rue Centrale. _(systemic, ×6)_ — Rue Caroline (360, -780)
  image: reports/visual-qa/w10/stfrancois/custom/c08-rue-caroline-overlap.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-06-rue-caroline-overlap.png
  fix: Deduplicate or boolean-resolve overlapping OSM building and building:part footprints before extrusion, and prevent unwindowed ground-floor plinth boxes or thin protruding slab walls from extending onto sidewalks.
- **high** [oldtown] Major historic and civic blocks — Ancien Évêché (Musée Historique de Lausanne) directly beside the Cathedral and the Place de la Riponne west block — still render as massive windowless concrete monoliths. _(systemic, ×5)_ — Rue Mercerie / Place de la Cathédrale (125.7, -826.8)
  image: reports/visual-qa/w10/oldtown/p072-rue-mercerie-left.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-07-ancien-eveche-monolith.png
  fix: Generate historic fenestration (arched/mullioned windows, stone quoins, portals, and pitched slate/tile roofs) for civic/museum/heritage OSM footprints like Ancien Évêché and the Riponne west block instead of blank windowless walls.
- **high** [gare] A building leans diagonally straight into the adjacent building's facade and window while dark asphalt buries the ground-floor storefronts with no sidewalk on Rue du Simplon, and street stops p002-unnamed-chase and p012-rue-du-petit-chene-left spawn inside hollow building interiors. _(systemic, ×4)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w10/gare/p081-rue-du-simplon-right.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-07-simplon-skewed-building.png
  fix: Keep procedural building extrusions strictly vertical with non-overlapping footprints, carve sidewalks/curbs along Rue du Simplon so asphalt does not bury storefronts, and exclude building footprints when snapping road/kerb paths.
- **high** [slopes] Paper-thin or unsupported horizontal beige roof and terrace slabs still float in mid-air across sloped streets and stretch across the SBB rail yard on thin posts. _(systemic, ×4)_ — Avenue de l'Eglise-Anglaise (-179.7, 31.3)
  image: reports/visual-qa/w10/slopes/custom/c04-p051-floating-slab.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-03-floating-slab.png
  fix: Clip cantilevered roof/terrace building parts to supported ground-contact footprints, give genuine bridge decks proper structural thickness and parapets, and drop orphaned zero-thickness roof polygons.
- **high** [oldtown] The rider and bicycle clip halfway inside an arched building wall along a jaggedly stepped asphalt footpath on Terrasse Jean-Monnet, and similarly clip facade walls on Place Marc-Louis-Arlaud. _(systemic, ×3)_ — Terrasse Jean-Monnet (-303.2, -823.8)
  image: reports/visual-qa/w10/oldtown/v_p106-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-02-rider-in-wall.png
  fix: Clamp footway ribbons and spawn/collision clearance outside building footprints with a minimum facade offset and ensure building colliders push the rider clear of walls.
- **high** [oldtown] A massive featureless tan ceiling slab still hangs across the sky over Terrasse Jean-Monnet while a lumpy sandy-grey terrain mound buries the lower half of the arched arcade ahead (with similar low overhangs on Place Marc-Louis-Arlaud and Rue de la Tour). _(systemic, ×3)_ — Terrasse Jean-Monnet (-369.6, -864.8)
  image: reports/visual-qa/w10/oldtown/v_p109-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-05-floating-ceiling-slab.png
  fix: Fix oversized cantilevered roof/building-part polygons overhanging Terrasse Jean-Monnet, Place Marc-Louis-Arlaud, and Rue de la Tour, and level the terrace paving cleanly against the ground-floor arcades.
- **high** [oldtown] Overlapping coplanar building wall meshes cause sharp diagonal two-color z-fighting triangles that slice straight through shutters, windows, and shop signs. _(systemic, ×3)_ — Rue Cité-Devant (95.2, -983.4)
  image: reports/visual-qa/w10/oldtown/p057-rue-cite-devant-right.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-08-facade-diagonal-zfighting.png
  fix: Deduplicate or slightly inset/clip overlapping adjacent OSM building footprint party walls so two facades never share the exact same coplanar outer face.
- **high** [slopes] Solid building walls still dead-end mapped pedestrian/bike passages, leaking bright vertical daylight slits through unwelded wall corners and leaving floating horizontal beige bars on blank walls. _(systemic, ×2)_ — (unnamed) (-467.9, 92)
  image: reports/visual-qa/w10/slopes/p058-unnamed-chase.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-08-wall-blocks-path.png
  fix: Carve ground-floor passage portals where OSM footways have covered=yes or tunnel=building_passage, weld adjacent building wall corners to eliminate daylight slits, and remove orphaned wall-ledge bars.
- **high** [slopes] While Eglise Anglaise is fixed, large street-facing structures on Chemin de Montolivet (p147/p146) and in Parc de Milan (p065 stark white barrel-vaulted Quonset box) still render as completely blank, featureless windowless monoliths. — Chemin de Montolivet (234.5, 429.4)
  image: reports/visual-qa/w10/slopes/p147-chemin-de-montolivet-chase.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-13-blank-monolith.png
  fix: Ensure tall street-facing residential/institutional facades generate appropriate window bays and architectural articulation instead of blank concrete volumes, and texture/glaze the Parc de Milan greenhouse/pavilion structure at p065.
- **high** [flon] The pedestrian promenade Allée Ernest-Ansermet still routes the bicycle straight into a blank flat dark-grey dead-end interior wall with a broken vertical gap exposing an arched window on the right. — Allée Ernest-Ansermet (-685.7, -710.5)
  image: reports/visual-qa/w10/flon/p085-allee-ernest-ansermet-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-09-dead-end-box.png
  fix: Fix the building footprint / covered-passage cutout where Allée Ernest-Ansermet passes beside or beneath the Montbenon building so the open path is not blocked by an extruded solid wall.
- **high** [stfrancois] A giant white triangular corrupted facade polygon slices diagonally across the ground- and first-floor shopfronts of the corner building on Rue Saint-Martin beneath Pont Charles-Bessières, with exposed pleated interior strips on the corner and diagonal z-fighting across the glass windows. — Rue Saint-Martin (178, -743.6)
  image: reports/visual-qa/w10/stfrancois/custom/u05-p022-white-wedge-closeup.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-04-rue-saint-martin-wedge.png
  fix: Inspect the OSM footprint triangulation and miter/corner extrusion of the corner building near (195, -742) on Rue Saint-Martin to eliminate self-intersecting or flipped corner wall triangles.
- **medium** [slopes] Residential entrance and garage doors remain flat, untextured dark brown rectangles with no frame, recess, handle, or threshold, frequently floating ~1 m above sloped sidewalks while adjacent ground-floor windows sink partway into the pavement. _(systemic, ×30)_ — Chemin Vermont (363.9, 330.1)
  image: reports/visual-qa/w10/slopes/p102-chemin-vermont-right.png
  fix: Add recessed door frames, panels/glazing, handles, and slope-adapted stone threshold steps, and raise or omit ground-floor windows where terrain rises past the sill.
- **medium** [gare] Mismatched shops still display the recycled vertical-stripe clothing rack with a white 2D cardboard mannequin cutout (e.g. inside 'Aife Cbd Lausanne | Suisse'), and residential doors across the district remain flat unframed brown rectangles. _(systemic, ×25)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w10/gare/p081-rue-du-simplon-left.png
  fix: Replace remaining generic clothing-rack interiors on non-apparel shops with category-appropriate interiors, and add recessed frames, door panels, glass transoms, and handles to residential entrance doors.
- **medium** [oldtown] Shop fascia signs still collide with black arch curves or clip off sign boards (FLEURISTE LE MIMOSA, LA FERME VAUDOISE, BEYOUTY, Le Parloir, Boutique du C...), while florist interiors use crude blocky Lego-like cubes and food shops show bookshelf stripes. _(systemic, ×18)_ — Place de la Palud (-95, -876.9)
  image: reports/visual-qa/w10/oldtown/v_p102-place-de-la-palud-left.png
  fix: Position shop fascia text strictly inside solid backing bands clear of arch curves and awning edges, auto-fit text width to prevent letter clipping, and replace blocky interior cube stacks with higher-detail category-appropriate displays.
- **medium** [stfrancois] Pasted flat 2D black wireframe blind arches remain widespread on downtown facades and collide with rectangular shopframes and lettering (Holy Cow, Café du Pont, OPTIC 2000), while fashion shopfronts still use flat 2D grey mannequin cutouts and vertical color stripes. _(systemic, ×16)_ — Rue Cheneau-de-Bourg (182.3, -664.1)
  image: reports/visual-qa/w10/stfrancois/p066-rue-cheneau-de-bourg-left.png
  fix: Replace 2D black wireframe arch overlays with true recessed masonry arches (or suppress arches where rectangular OSM shopfront modules spawn), and add 3D/parallax depth to fashion boutique interiors.
- **medium** [stfrancois] Saturated primary red, dark-blue, and green horizontal fascia stripes still band procedural commercial ground floors across Rue Centrale, Rue du Pont, Rue Étraz, and Place Saint-François, giving historic stone buildings an artificial toy-like striping. _(systemic, ×14)_ — Rue Centrale (-85.5, -732.8)
  image: reports/visual-qa/w10/stfrancois/p006-rue-centrale-left.png
  fix: Replace bright primary red/blue/green procedural fascia stripe bands with muted natural stone cornices, dark bronze/charcoal trim, or realistic per-shopfront signboards.
- **medium** [oldtown] Some building windows still render as flat, blurry spray-painted stipple decals flush with stucco walls, alongside featureless solid-brown door rectangles. _(systemic, ×12)_ — Terrasse Jean-Monnet (-335.4, -826.9)
  image: reports/visual-qa/w10/oldtown/v_p108-terrasse-jean-monnet-right.png
  fix: Use sharp recessed frame geometry or crisp high-resolution UV masks for all facade windows, and replace solid-brown door rectangles with panelled wood/glass doors with thresholds and handles.
- **medium** [gare] The large 6-story commercial office blocks facing Place de la Gare and Avenue de la Gare still read as sterile repetitive flat beige blind grids with minimal facade depth or sky reflection. _(systemic, ×10)_ — Place de la Gare (-340, -335)
  image: reports/visual-qa/w10/gare/closeups/cu02-gare-m2-plaza.png
  fix: Add recessed window reveals, varied blind heights and tinting, sky-reflecting glass roughness variation, and subtle concrete/stone weathering to the Place de la Gare commercial blocks.
- **medium** [ouchy] On sloped streets, ground-floor and basement windows and doors are still sliced diagonally in half by the angled sidewalk surface. _(systemic, ×10)_ — Avenue d'Ouchy (-517.1, 688.4)
  image: reports/visual-qa/w10/ouchy/p078-avenue-d-ouchy-right.png
  fix: Generate a stepped stone plinth/socle at building bases so ground-floor window sills clear the highest sidewalk elevation along each facade segment.
- **medium** [flon] Window mullions and glass borders still show heavy speckled black-and-white stippling/aliasing at close and oblique angles (p018-left, p036, p038, x03), while curved historic mansard roofs remain stretched, dark-smudged, and overly glossy (p037, p073, x06, x10). _(systemic, ×8)_ — Rue des Côtes-de-Montbenon (-623.5, -801.4)
  image: reports/visual-qa/w10/flon/p018-rue-des-cotes-de-montbenon-left.png
  fix: Resolve coplanar z-fighting or alpha-dither overlap between glass and mullion geometry on procedural windows, and fix UV tiling and roughness on curved mansard roofs.
- **medium** [slopes] While shop awnings are fixed, green grass strips still poke through the retail sidewalk directly in front of arched shopfront windows on Boulevard de Grancy, and shop windows still display blocky low-resolution rectangular interior cards. _(systemic, ×6)_ — Boulevard de Grancy (-248.1, -110.2)
  image: reports/visual-qa/w10/slopes/p012-boulevard-de-grancy-right.png
  fix: Suppress grass generation on paved retail sidewalks adjacent to commercial facades, and replace blocky low-res shop interior cards with higher-resolution recessed storefront interiors.
- **medium** [stfrancois] Building fixtures and roofs still clip into adjacent geometry: metal railing posts pass through a flat roof slab on Rue Mercerie, Coop's red awnings slice through black storefront mullions on Rue Caroline, a wall lantern sits inside first-floor window glass on Rue du Rôtillon, and a stray diagonal beam projects from a roof gable at Grand-Pont. _(systemic, ×6)_ — Rue Mercerie (82.7, -815.8)
  image: reports/visual-qa/w10/stfrancois/p015-rue-mercerie-right.png
  fix: Prevent handrails, awnings, and wall lanterns from spawning inside glass window bays or intersecting lower roof slabs, and clamp gable roof trim cleanly to building corners.
- **medium** [ouchy] Several procedural residential roofs protrude past building corners as razor-thin triangular bright-tan paper eaves (p030-left, p033-left), and secondary building doors render as flat featureless brown rectangles (p009-left, p054-left, p099-left). _(systemic, ×4)_ — Avenue de l'Élysée (229.1, 598.4)
  image: reports/visual-qa/w10/ouchy/p030-avenue-de-l-elysee-left.png
  fix: Clamp hip/gable roof overhang miters with proper vertical fascia boards and add recessed door frames, panels, and handles to procedural building entrances.
- **medium** [slopes] Villa gable roofs on Avenue Charles Ferdinand Ramuz still display detached bright beige triangular fascia slabs protruding sharply from the eaves, and dark brown pitched tile roofs show scattered bright white pinhole sparkle speckles. _(systemic, ×4)_ — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w10/slopes/custom2/f04-p150-ramuz-ride.png
  fix: Align gable fascia triangles flush beneath the roof overhang plane, and clamp specular/normal-map mip artifacts causing white single-pixel sparkles on brown pitched roofs.
- **medium** [slopes] While horizontal stringcourse z-fighting is fixed on most facades, overlapping building parts still slice upper-floor windows horizontally in half at height transitions (c10-p139) and faint horizontal seam lines still appear on a few walls (p029). _(systemic, ×4)_ — Chemin de Brillancourt (-361, 437.5)
  image: reports/visual-qa/w10/slopes/custom/c10-p139-cam-clip-context.png
  fix: Suppress or clip window generation within 0.5 m of overlapping sibling building-part roof heights and ensure watertight horizontal course joins.
- **medium** [oldtown] Passage de l'Hôtel de Ville renders as a featureless matte dark-grey tunnel partially obstructed by a grey wall, and a cobblestone terrain wedge climbs partway up the left side of Église Saint-Laurent's front perron steps. — Passage de l'Hôtel de Ville (-81.1, -845.3)
  image: reports/visual-qa/w10/oldtown/p076-passage-de-l-hotel-de-ville-chase.png
  fix: Texture and clear the interior archway of Passage de l'Hôtel de Ville to match the stone vaulting of Place de la Palud, and flatten the Place Saint-Laurent cobblestone mesh beneath Église Saint-Laurent's perron steps.
- **medium** [flon] The western Voie du Chariot underpass still renders as a sterile, featureless smooth grey rectangular chute with horizontally smeared shading and zero masonry, structural beams, or overhead lighting. — Voie du Chariot (-688.1, -868.1)
  image: reports/visual-qa/w10/flon/p013-voie-du-chariot-chase.png
  fix: Apply tiled concrete/stone wall textures with non-stretched UVs, ceiling beams, portal framing, and recessed underpass lights.
- **medium** [stfrancois] Galerie Saint-François is still rendered as a sterile flat-grey windowless tunnel with a solid opaque ceiling slab instead of Lausanne's iconic 1909 Belle Époque glass-and-iron vaulted shopping arcade. — Galerie Saint-François (65.9, -591.4)
  image: reports/visual-qa/w10/stfrancois/p074-galerie-saint-francois-chase.png
  fix: Model Galerie Saint-François with a barrel-vaulted glass-and-iron skylight roof, warm stone pilasters, molded cornices, and natural skylight filtering down into the passage.
- **low** [flon] Procedural residential and commercial entrances across the district still render as completely flat solid brown rectangles flush with the façade, lacking recessed frames, panels, glazing, or handles. _(systemic, ×10)_ — Ruelle Grand-Saint-Jean (-179.1, -839.3)
  image: reports/visual-qa/w10/flon/p051-ruelle-grand-saint-jean-chase.png
  fix: Add recessed door frames, panelled/glazed door textures, thresholds, and metallic handles to procedural entrance quads.
- **low** [slopes] Sunlit light-colored cream apartment facades still appear slightly flat and washed out with low ambient occlusion around window reveals and balconies. _(systemic, ×8)_ — Avenue Floréal (-562.8, 297.1)
  image: reports/visual-qa/w10/slopes/p122-avenue-floreal-chase.png
  fix: Cap light-stucco albedo slightly lower (~0.75 sRGB) and deepen baked contact AO inside window reveals and under balcony soffits.
- **low** [ouchy] Secondary building side walls (p083), harbor wooden utility sheds (p090-right, c01), and the Débarcadère terminal building (c12, p150) still read as flat featureless solid boxes lacking stucco weathering, trim, or maritime architectural detail. _(systemic, ×4)_ — Rue du Lac (-623.7, 726.1)
  image: reports/visual-qa/w10/ouchy/p083-rue-du-lac-chase.png
  fix: Add subtle plaster roughness/normal variation, stone plinths, eaves trim, and downspouts to blank secondary walls and upgrade the Débarcadère terminal facade.
- **low** [gare] A pitched brown tile roof exhibits speckled white-dot aliasing noise, and circular metal tree grates placed on steep embankments warp ~45 degrees vertically against tree trunks. _(systemic, ×3)_ — Avenue Samuel-Auguste-André-David-Tissot (-5.1, -202)
  image: reports/visual-qa/w10/gare/p086-avenue-samuel-auguste-andre--chase.png
  fix: Enable proper mipmapping/roughness clamping on pitched tile roof textures to stop specular white-dot sparkle, and keep circular tree grates horizontal or omit them on steep sloped banks.
- **low** [oldtown] Faint vertical dashed black/white seams still appear along a few building facade panel boundaries despite the district-wide seam fix. _(systemic, ×3)_ — Rue Louis-Auguste-Curtat (165.3, -883.9)
  image: reports/visual-qa/w10/oldtown/p071-rue-louis-auguste-curtat-chase.png
  fix: Extend the UV seam bleed/clamping fix to the remaining rusticated stucco/corner building materials.
- **low** [flon] Although dotted horizontal façade seams are fixed across almost the entire district, one thin dark dotted horizontal seam line still cuts across the upper-floor windows on the left building of Chemin des Charmettes. — Chemin des Charmettes (-397.4, -581.3)
  image: reports/visual-qa/w10/flon/x09-charmettes-closeup.png
  fix: Clamp tile atlas UV margin or weld floor-strip vertices on this procedural façade variant to eliminate the remaining hairline seam.
- **low** [slopes] A grey glazed shop canopy clips directly in front of the Janz Sports facade sign while an angled mono-pitch attic gable intersects awkwardly into the neighboring white house. — Avenue Edouard-Dapples (-521.2, -52.3)
  image: reports/visual-qa/w10/slopes/p006-avenue-edouard-dapples-left.png
  fix: Offset shop canopies cleanly beneath storefront fascia signs and align adjacent roof slopes on party walls so mono-pitch dormers do not slice into neighboring gables.

## roads

- **high** [oldtown] Jagged asphalt, cobblestone, and tiled plaza polygons overlap and z-fight across streets, intersections, squares, and yellow road markings. _(systemic, ×14)_ — Rue du Valentin (-178, -1047.6)
  image: reports/visual-qa/w10/oldtown/p038-rue-du-valentin-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-04-road-zfighting.png
  fix: Enforce strict surface-layer priority and non-overlapping tessellation between plazas, pedestrian cobbles, and carriageways so coplanar road strips never cut through each other.
- **high** [stfrancois] Large flat light-grey concrete/sidewalk polygon slabs poke straight up through dark asphalt lanes, crosswalks, and cobblestones across major intersections throughout the district. _(systemic, ×10)_ — Avenue Benjamin-Constant (144.4, -552.5)
  image: reports/visual-qa/w10/stfrancois/p069-avenue-benjamin-constant-chase.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-05-road-polygon-bleed.png
  fix: Audit road-ribbon vs. sidewalk/plaza elevation offsets and junction triangulation so underlying sidewalk/terrain/plaza meshes sit strictly below road carriageway surfaces (or are cleanly boolean-cut outside the carriageway).
- **high** [slopes] Road junctions still exhibit sharp polygonal sidewalk/asphalt wedges cutting across lanes (p136, p114, p146), abruptly dead-ending cobblestone gutters (p098, p128), and detached standalone concrete curb blocks jutting into intersections (f01-p092). _(systemic, ×9)_ — Avenue du Grammont (-541.9, 395)
  image: reports/visual-qa/w10/slopes/p136-avenue-du-grammont-chase.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-11-road-junction-seams.png
  fix: Blend curb and cobblestone gutter splines around junction fillet curves, trim sidewalk polygon overlaps against road junction aprons, and cull orphan curb segments shorter than 2 m inside intersections.
- **high** [stfrancois] Painted road stencils (ZONE 30, BUS) still render upside-down, rotated 90 degrees sideways across lanes, or colliding directly with yellow bus-bay zig-zags across Place Saint-François, Avenue du Tribunal-Fédéral, Avenue du Théâtre, and Rue Caroline. _(systemic, ×9)_ — Place Saint-François (-90, -595)
  image: reports/visual-qa/w10/stfrancois/custom/c05-hotel-des-postes-roof-hole.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-09-upside-down-stencils.png
  fix: Fix UV/tangent orientation for painted road text decals (ZONE 30, BUS) so they read right-side up in the lane travel direction, and offset BUS stencils cleanly clear of yellow bus-bay zig-zag markings.
- **high** [oldtown] A long horizontal beige concrete slab still hovers ~2 m above a steep lumpy ramp on the west side of Place de la Riponne, with pedestrians clipping underneath and distorted yellow crosswalk stripes on the slope. — Place de la Riponne (-88.3, -1061.5)
  image: reports/visual-qa/w10/oldtown/v_p047-place-de-la-riponne-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-03-riponne-floating-slab.png
  fix: Replace the floating terrace/road-deck edge along Rue du Valentin / Place de la Riponne with a grounded retaining wall and proper stair/ramp transitions, and clamp crosswalks to flat carriageway segments.
- **high** [oldtown] A steep lumpy terrain/paving hump blocks the north approach to Pont Charles-Bessières (burying a white van's wheels and showing a grey terrain pyramid behind the left obelisk), while a torn white triangle juts from the building beside the roundabout below. — Pont Charles-Bessières (155, -817)
  image: reports/visual-qa/w10/oldtown/v_c22-bessieres-on-bridge-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-11-bessieres-approach-mound.png
  fix: Smoothly grade the north bridge deck abutment into Rue Saint-Martin/Place de la Cathédrale without a terrain hump, flatten the mound behind the north obelisk, and repair the torn roof/wall corner on the building east of the roundabout.
- **high** [ouchy] At the Vuachère stream mouth on Quai d'Ouchy, green grass terrain triangles slice diagonally through the asphalt cycle/footpath directly beneath the bike while the stair-stepped concrete stream channel cuts into a protruding green wedge beside a stranded pedestrian. — Quai d'Ouchy (596, 1009)
  image: reports/visual-qa/w10/ouchy/p135-quai-d-ouchy-chase.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-04.png
  fix: Raise or polygon-offset the Quai d'Ouchy cyclepath mesh cleanly above the Vuachère embankment terrain, smooth the concrete stream channel walls, and keep pedestrian paths off the channel brink.
- **high** [flon] The road mesh warps into a steep ridge burying half the left building's brown door beside a sharp triangular grass wedge, drops into a stepped cliff on the right, and leaves a flat beige roof slab floating detached above the building ahead. — Chemin des Charmettes (-397.4, -581.3)
  image: reports/visual-qa/w10/flon/p106-chemin-des-charmettes-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-03-charmettes-ridge.png
  fix: Flatten road cross-slope against adjacent building plinths on Chemin des Charmettes, add a clean vertical retaining wall on the downhill edge, and snap flat roof slabs to their wall tops.
- **high** [flon] A steep sloped asphalt road polygon slices diagonally across six arched ground-floor storefronts and swallows the bicycle and rider up to the backpack. — Terrasse Jean-Monnet (-303.2, -823.8)
  image: reports/visual-qa/w10/flon/p043-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-04-terrasse-ramp.png
  fix: Separate the elevated Terrasse Jean-Monnet / Rue du Grand-Pont deck road mesh and collision from the lower arched façade so the roadway does not ramp diagonally through storefronts.
- **high** [flon] A curved cobblestone gutter/curb ribbon floats horizontally in mid-air at ~1.5 m eye level across the mouth of the side stair-alley off Avenue Jean-Jacques-Mercier, while a detached concrete stair strip cuts diagonally across an adjacent ground-floor window (x25). — Avenue Jean-Jacques-Mercier-Marcel (-344, -704.3)
  image: reports/visual-qa/w10/flon/p063-avenue-jean-jacques-mercier--left.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-10-floating-curb.png
  fix: Clamp road gutter/curb ribbons to actual sidewalk elevation across side-alley junctions and clip procedural exterior stairs clear of building ground-floor windows.
- **high** [flon] Although the right-hand protruding white beam is fixed, a thin horizontal dark-grey beam still juts across the left building's first-floor windows and the roadway drops abruptly at a sharp step/notch where Rue du Grand-Pont joins the bridge deck (tilting vehicles in p052 and x28). — Rue du Grand-Pont (-167, -653.7)
  image: reports/visual-qa/w10/flon/p052-rue-du-grand-pont-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-11-grand-pont-notch.png
  fix: Trim the remaining left-side Grand-Pont approach beam/parapet overhang and smoothly blend the approach road elevation to the bridge deck without a vertical step.
- **high** [slopes] The concrete pedestrian staircase beside the Chemin des Délices M2 overpass remains mangled into disconnected, crooked overhanging stair flights floating over a steep dark dirt slope with no stringers or railings. — Chemin des Délices (-399.5, 9.2)
  image: reports/visual-qa/w10/slopes/custom/c05-p057-delices-bridge.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-05-delices-stairs.png
  fix: Rebuild the Délices pedestrian staircase as continuous solid stepped masonry/concrete flights aligned to the real terrain slope with clean side stringers and handrails.
- **high** [stfrancois] An unsupported curved beige roadway slab ribbon floats roughly 7 m in mid-air directly across the second- and third-floor windows of the pink corner building on Rue Centrale. — Rue Centrale (-155.7, -708.8)
  image: reports/visual-qa/w10/stfrancois/p001-rue-centrale-chase.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-07-floating-ribbon.png
  fix: Locate the mis-projected elevated road/footway/bridge segment near (-155, -708) (likely a stray Grand-Pont / Rue Centrale spline artifact) and clamp it to terrain or cull the disconnected ribbon.
- **medium** [ouchy] Pedestrian paths overlaid onto light-concrete waterfront plazas and jetties terminate in abrupt, blunt dark-grey asphalt polygons with sharp unnatural triangular or rectangular cutouts. _(systemic, ×10)_ — Quai de la Nautique (-843.3, 709.7)
  image: reports/visual-qa/w10/ouchy/p095-quai-de-la-nautique-chase.png
  fix: Blend or suppress dark asphalt footway ribbons where they run across already-paved stone/concrete waterfront plazas and jetties, or add proper stone border curbs.
- **medium** [flon] Although Flon plaza z-fighting is largely fixed, large pale semicircular and triangular paving/asphalt patches still overlap road lanes, yellow zigzag markings, and tram rails at Rue du Grand-Chêne (p062), Place de l'Europe (p056), Rue de Genève (p031, p033), and Chemin de Villard (p096). _(systemic, ×5)_ — Rue du Grand-Chêne (-328.3, -642.3)
  image: reports/visual-qa/w10/flon/p062-rue-du-grand-chene-chase.png
  fix: Eliminate overlapping junction/sidewalk polygon aprons or give carriageway ribbons consistent elevation priority over adjacent plaza/terrain overlays.
- **medium** [flon] Dark asphalt still z-fights through the yellow crosswalk bars at Place de l'Europe (p058), white and yellow lane lines still slice across crosswalk stripes at p093 and p094, and yellow 'BUS' stencils remain stretched and garbled over zigzag bays at p090 and x06. _(systemic, ×5)_ — Place de l'Europe (-269.5, -695.1)
  image: reports/visual-qa/w10/flon/p058-place-de-l-europe-chase.png
  fix: Ensure all crosswalk decals conform to sloped road curvature with consistent surface offset, trim lane lines before crosswalk bounds, and fix UV scaling/placement of 'BUS' stencils.
- **medium** [ouchy] Sunlit open concrete waterfront aprons at Quai de la Nautique (p096, p090-right) and parts of Place de la Navigation (p113, c02) still look overly bright, flat cream with minimal visible paving joint or weathering detail. _(systemic, ×5)_ — Quai de la Nautique (-885.6, 725.3)
  image: reports/visual-qa/w10/ouchy/p096-quai-de-la-nautique-chase.png
  fix: Lower concrete/plaza paving sRGB albedo slightly and increase joint/aggregate normal and roughness contrast so sunlit waterfront aprons retain crisp surface grain.
- **medium** [gare] Pedestrian staircases are still rendered as flat black stripes painted onto smooth inclined ramps with no 3D steps or handrails, and stray cobblestone strips slice abruptly across asphalt roadways. _(systemic, ×4)_ —  (19.3, -419.7)
  image: reports/visual-qa/w10/gare/p021-unnamed-chase.png
  fix: Generate true 3D stepped riser/tread meshes and metal handrails for OSM highway=steps ways, and trim cobblestone border/plaza overlays cleanly at asphalt curbs.
- **medium** [flon] Lausanne's famous steep pedestrian shopping street Rue du Petit-Chêne still renders as a barren grey asphalt slope flanked by blank walls, lacking cobblestone paving, historic shopfronts, awnings, and street lamps. _(systemic, ×3)_ — Rue du Petit-Chêne (-271.2, -551.4)
  image: reports/visual-qa/w10/flon/p110-rue-du-petit-chene-chase.png
  fix: Apply cobblestone pedestrian paving along Rue du Petit-Chêne (OSM way 25422183), populate ground-floor boutiques and awnings, and add historic street lighting.
- **medium** [flon] The straight pedestrian sidewalks along Pont Chauderon exhibit a concentric curved semicircular/fan paving pattern that creates strong moiré ripples from both bike level (p005, p006-left) and bridge overview (x16). _(systemic, ×3)_ — Pont Chauderon (-792, -860)
  image: reports/visual-qa/w10/flon/x16-pont-chauderon-clean.png
  fix: Replace the high-frequency curved fan cobble texture on Pont Chauderon sidewalks with straight-laid granite slabs or smoother asphalt sidewalk paving with proper anisotropic filtering.
- **medium** [stfrancois] On Rue Marterey, harsh washed-out pale concrete side strips flank a narrow cobblestone center band, while on Escaliers des Grandes-Roches a sharp black asphalt trapezoid ends abruptly floating over cobblestones. _(systemic, ×3)_ — Rue Marterey (344.1, -706.9)
  image: reports/visual-qa/w10/stfrancois/p029-rue-marterey-chase.png
  fix: Unify pedestrian/shared-street paving materials along Rue Marterey (full cobblestone or toned stone pavers matching curbs) and taper/blend asphalt ends cleanly into cobblestone stairways at Escaliers des Grandes-Roches.
- **low** [gare] Uniform vector-like dark asphalt tar-crack overlays still bleed directly onto stone paving tiles on pedestrian ramps and paths. _(systemic, ×8)_ —  (19.3, -419.7)
  image: reports/visual-qa/w10/gare/p021-unnamed-chase.png
  fix: Restrict the procedural tar-crack overlay strictly to asphalt carriageway materials and make cracks more irregular and roughness-driven.
- **low** [oldtown] Yellow pedestrian crosswalk stripes cut straight over a raised stone kerb median on Place du Tunnel, and a faint thin dark seam still runs down the centerline of some asphalt carriageways. _(systemic, ×3)_ — Place du Tunnel (59.5, -1192.7)
  image: reports/visual-qa/w10/oldtown/p011-place-du-tunnel-chase.png
  fix: Clip crosswalk stripe geometry strictly to flat carriageway lanes excluding kerb islands, and weld centerline vertices on asphalt road strips.
- **low** [stfrancois] Residual junction marking and curb nitpicks remain: white stop bars cross into yellow bus-bay zig-zags on Place Saint-François, yellow bike-lane dashes overlap white lane lines on Rue Caroline, and a short orphaned curb stub remains at Place Benjamin-Constant. _(systemic, ×3)_ — Place Saint-François (22, -562)
  image: reports/visual-qa/w10/stfrancois/custom/c16-bcv-colonnade-closeup.png
  fix: Clip stop bars to active travel lanes clear of bus-bay zig-zags, separate overlapping white/yellow lane decals, and clean up short orphaned curb fragments.

## traffic

- **high** [slopes] Traffic vehicles fail to yield to or avoid the player bicycle, driving straight through the rider's body and placing car roofs or hollow translucent vehicle interiors directly inside the chase camera viewport. _(systemic, ×10)_ — Rue du Simplon (-223.9, -142.5)
  image: reports/visual-qa/w10/slopes/p013-rue-du-simplon-chase.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-02-car-camera-clip.png
  fix: Add a player-bicycle proximity brake/yield zone and spawn exclusion radius (~10 m ahead/behind the player) for AI traffic, and keep the chase camera outside vehicle bounding boxes.
- **high** [gare] Moving traffic cars drive straight through and swallow the cyclist, clip into other cars on Place de la Gare, and parked/turning vehicles sit diagonally up on sidewalks or over raised curb islands. _(systemic, ×9)_ — Avenue Samuel-Auguste-André-David-Tissot (67.7, -159.6)
  image: reports/visual-qa/w10/gare/p088-avenue-samuel-auguste-andre--chase.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-06-car-swallows-cyclist.png
  fix: Add player-bike yield/stop collision boxes to traffic AI so cars stop behind or steer around the rider, enforce vehicle-to-vehicle separation at intersections (cu19), and validate parked-car placements against sidewalk/curb polygons and ramp slopes (p053, p099-left).
- **high** [ouchy] AI cars, vans, and articulated buses drive directly through the cyclist and into the chase camera with no stopping clearance, swallowing the rider up to the helmet (p043, p046, p101) or blocking most of the screen (p052, p017, p050). _(systemic, ×9)_ — Chemin du Pont-du-Diable (640.3, 633.9)
  image: reports/visual-qa/w10/ouchy/p046-chemin-du-pont-du-diable-chase.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-03.png
  fix: Enforce a vehicle-to-player stopping buffer behind and beside the rider and hide or push back any AI vehicle whose bounding box intersects the player or chase-camera frustum.
- **high** [slopes] Vehicles still drive diagonally across curbs and sidewalks (p044, p103, p106, p118), park halfway onto sidewalks (p016, p091), collide into each other at intersections (p146), and bury their front bumper into the Délices staircase wall (c06). _(systemic, ×9)_ — Avenue Juste-Olivier (172.7, 6.8)
  image: reports/visual-qa/w10/slopes/p044-avenue-juste-olivier-chase.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-06-car-on-sidewalk.png
  fix: Constrain traffic turning splines and parked-car lateral offsets strictly inside carriageway/bay polygons, add intersection collision avoidance between vehicles, and cull parked slots overlapping walls or stairs.
- **high** [oldtown] Parked vehicles still spawn sideways/tilted on steep grassy embankments or straddling kerbs, while delivery vans remain boxy with pitch-black opaque windows, kinked cab seams, stepped rear windows, and wheels sunk into asphalt. _(systemic, ×8)_ — Avenue Montagibert (586.4, -1082.6)
  image: reports/visual-qa/w10/oldtown/p022-avenue-montagibert-chase.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-14-suv-parked-on-hill.png
  fix: Restrict parked-car spawning strictly to flat kerbside parking bays or paved parking lots (rejecting steep terrain slopes and grass), and refine the van mesh/wheel height offset so tires rest cleanly on the road surface.
- **high** [ouchy] Despite fixes along Quai d'Ouchy, rows of parked cars still sit straddling concrete sidewalks and curbs (p030-right, p088) or parked entirely on green grass lawns and verges (p019, p025, p093-right, p122). _(systemic, ×7)_ — Avenue de l'Élysée (229.1, 598.4)
  image: reports/visual-qa/w10/ouchy/p030-avenue-de-l-elysee-right.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-06.png
  fix: Validate all parked-car spawn polygons strictly inside paved roadway/parking-bay bounds and reject slots overlapping sidewalks, driveway ramps, or grass landuse.
- **high** [ouchy] AI vehicles still cut sharply across curbs, crosswalks, and roadside hedges at junctions (p129), drive onto pedestrian lakefront plazas (p062, c19), and clip directly through the cyclist (p110, c13). _(systemic, ×6)_ — Avenue du Général Guisan (644.8, 853.4)
  image: reports/visual-qa/w10/ouchy/p129-avenue-du-general-guisan-chase.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-12.png
  fix: Restrict vehicle splines strictly to drivable road lanes away from pedestrian esplanades, widen turn radii at junctions so vehicles stay inside curbs, and enforce player collision avoidance.
- **high** [stfrancois] Traffic vehicles clip directly through the rider and camera (rider sticking out of a white sedan's hood on Avenue de Béthusy and out of a silver sedan's roof on Avenue Mon-Repos), stop sideways across lanes, or sink their wheels ~20-25 cm into intersection asphalt. _(systemic, ×5)_ — Avenue de Béthusy (627.6, -762.9)
  image: reports/visual-qa/w10/stfrancois/p043-avenue-de-bethusy-chase.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-02-rider-clipped-in-car.png
  fix: Exclude traffic vehicle spawning/driving within a safety radius around the player bike and chase camera, enforce per-wheel road-surface height sampling at sloped junctions, and stop vehicles from parking/turning sideways across active lanes.
- **high** [stfrancois] Articulated tl trolleybuses still have twin roof collector poles angling off into empty blue sky completely disconnected from the overhead catenary wires. _(systemic, ×3)_ — Place Saint-François (-65, -584)
  image: reports/visual-qa/w10/stfrancois/custom/u01-trolleybus-stfrancois-1.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-11-trolleybus-poles.png
  fix: Align trolleybus lane centerlines under overhead catenary pairs or dynamically IK-aim collector pole tips onto the nearest overhead wire pair (and lower poles when no overhead wire is within reach).
- **medium** [slopes] Rebuilt cars and delivery vans still render windshields, rear windows, and front grilles as flat opaque matte-black surfaces with zero reflection or interior depth (contrasting with glossy side windows), and blue delivery vans show pink headlight outline seams and bottom-clipped plates. _(systemic, ×40)_ — Avenue Charles Ferdinand Ramuz (487.8, 458.4)
  image: reports/visual-qa/w10/slopes/p149-avenue-charles-ferdinand-ram-chase.png
  fix: Apply the same glossy environment-mapped glass material used on side windows to windshields and rear glass with subtle interior silhouette depth, add textured grille slats, fix the pink UV border around van headlights, and raise front van license plates clear of the bottom bumper edge.
- **medium** [gare] Rebuilt cars have flat matte-opaque charcoal windshields with zero sky reflection or interior depth, slightly detached egg-shaped side mirrors, and an occasional rear roof-pillar mesh notch. _(systemic, ×35)_ — Place de la Gare (-365, -344)
  image: reports/visual-qa/w10/gare/closeups/cu08-rider-front-3q.png
  fix: Give car windshields glossy dark-tinted glass with environment reflections (and subtle seat/steering silhouette inside), attach side-mirror stalks to the door/A-pillar, and close the rear D-pillar corner notch seen on SUVs (cu21).
- **medium** [ouchy] Rebuilt vehicles still show flat unreflective dark-grey rear windshields, flat glowing matte-red taillight bars protruding on boxy SUV corners (p131, p046), blank featureless grey van rears (p052, p131), faceted C-pillar creases (p138-left), stray tiny triangles on white trunk lids (p043, p046), and missing front plates on some models (p122). _(systemic, ×25)_ — Avenue Général Guisan (690.4, 855.2)
  image: reports/visual-qa/w10/ouchy/p131-avenue-general-guisan-chase.png
  fix: Add environment reflection to rear glass, flush-fit multi-tone taillight lenses, clean up C-pillar/trunk-lid mesh seams, add rear door detail to cargo vans, and mount front license plates consistently on all vehicle models.
- **medium** [flon] Rebuilt traffic vehicles look much cleaner overall, but windshields and rear glass remain completely opaque flat matte dark grey/black with zero interior depth or sky reflection, and side mirrors float slightly detached from the A-pillar on several cars and SUVs (p098, p062, p076). _(systemic, ×8)_ — Avenue Louis-Ruchonnet (-771.9, -591.1)
  image: reports/visual-qa/w10/flon/p098-avenue-louis-ruchonnet-chase.png
  fix: Use glossy reflective tinted glass material (low roughness, subtle Fresnel sky reflection + dark interior silhouette) on vehicle windows and attach side-mirror stalks flush to the door/A-pillar.
- **medium** [stfrancois] Rebuilt station-wagon/minivan vehicle models have overly pinched, flat-backed rear bodywork and several parked or stopped cars sit half on grass verges/curbs or directly over yellow pedestrian crosswalks. _(systemic, ×5)_ — Avenue du Tribunal-Fédéral (320.7, -595.8)
  image: reports/visual-qa/w10/stfrancois/p058-avenue-du-tribunal-federal-chase.png
  fix: Refine the station-wagon/minivan rear-quarter silhouette, keep parked cars strictly inside carriageway parking bays clear of grass verges and curbs, and prevent traffic from stopping across crosswalks.
- **medium** [gare] Articulated tl trolleybuses now have bellows, tl logos, and LED route displays, but their roof trolley poles remain folded/disconnected from the overhead catenary wires and windows still show faint flat 2D passenger cutouts. _(systemic, ×2)_ — Place de la Gare (-360, -372)
  image: reports/visual-qa/w10/gare/closeups/cu01-gare-facade-center.png
  fix: Raise the twin roof trolley poles at an authentic ~35-degree angle to meet the overhead contact wire height along trolleybus routes, and darken/recess bus cabin interiors instead of flat passenger cutouts.
- **medium** [flon] A white station wagon is still parked directly on the green park lawn beneath the Montbenon trees (x08, x17), even though street-side parking elsewhere has been fixed. — Esplanade de Montbenon (-665, -715)
  image: reports/visual-qa/w10/flon/x08-montbenon-casino.png
  fix: Restrict parked-car spawning strictly to paved street/parking polygons and exclude Montbenon park lawn areas.

## hero-buildings

- **high** [flon] Although the new 3D Terrasse Jean-Monnet deck replaces the blurry orthophoto slab, the stop at p039 still clips the rider directly into the vertical concrete parapet wall while the lower passage (p036) remains trapped under a flat untextured beige ceiling over a lumpy hillside with an underground tree. _(systemic, ×3)_ — Terrasse Jean-Monnet (-334.7, -855.8)
  image: reports/visual-qa/w10/flon/p039-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-05-terrasse-parapet-clip.png
  fix: Align the Terrasse Jean-Monnet navigable road/pedestrian polyline cleanly inside the upper terrace railings (or on the adjacent street) and seal the underside of the deck above p036 with proper solid architecture instead of an open cavern over terrain.
- **high** [flon] While Tour Bel-Air now looks convincing, Pont Chauderon's Art Nouveau stone pylons remain bare blocky cream shafts next to a jagged stair junction (x16), Grand-Pont's arches still use coarse dark rubble masonry instead of cut Vaudois molasse ashlar with radial voussoirs (x23), and Chapelle de Guillaume Tell still renders as a yellow timber-sided shed (x17). _(systemic, ×3)_ — Pont Chauderon / Grand-Pont / Esplanade de Montbenon (-792, -860)
  image: reports/visual-qa/w10/flon/x16-pont-chauderon-clean.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-14-chauderon-pylons.png
  fix: Add Art Nouveau sculpted capitals/lamps and seal the stair join on Pont Chauderon's pylons, replace Grand-Pont's dark rubble texture with cut light-grey/buff ashlar blocks and radial arch voussoirs, and re-clad Chapelle de Guillaume Tell in warm freestone masonry.
- **high** [oldtown] Although Palais de Rumine's interior walls are now solid stone, the OSM footway, pedestrians, and lumpy z-fighting cobblestone/asphalt ground still route directly inside its roofed building footprint. — Palais de Rumine (footway) (2, -1028)
  image: reports/visual-qa/w10/oldtown/v_c18-rumine-missing-wall-back.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-09-rumine-footway-inside.png
  fix: Exclude or clip OSM indoor/covered footways passing through the Palais de Rumine building footprint from road/NPC/spawn generation and add an exterior collider around the palace shell.
- **high** [ouchy] Full-sized park trees grow straight into and through the left and right white-marble colonnade pillars of the rebuilt Musée Olympique (c17), while the Parc Olympique slope below (c08) still shows a large blurred swirled bare orthophoto patch and jagged dark-asphalt cutout. — Parc Olympique / Quai d'Ouchy (-5, 610)
  image: reports/visual-qa/w10/ouchy/c17-olympic-museum-facade.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-08.png
  fix: Add a tree-exclusion footprint padded by 3 m around the Musée Olympique podium and colonnade, and replace the blurred orthophoto slope below with sculpted grass lawns and terraced stone retaining walls.
- **high** [gare] A massive ~12-15 m tall solid featureless windowless beige box sits extruded directly on top of the 4-story glass Plateforme 10 / MCBA building (replacing the round-1 floating roof slab), with uncharacteristic blue retail awnings along its esplanade base. — Avenue William-Fraisse (-634.7, -430.7)
  image: reports/visual-qa/w10/gare/closeups/cu04-plateforme10-slab.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-01-plateforme10-beige-box.png
  fix: Remove the erroneous upper extruded beige roof box and blue retail awnings on Plateforme 10 / MCBA, and model or skin the building as a unified pale grey-beige brick monolith with vertical fins and north-facing shed skylights matching the real Barozzi Veiga museum.
- **high** [oldtown] A dark grey/black striping band z-fights across the lower center treads of Palais de Rumine's grand front perron steps, while its left wing roof dome stays flat untextured orange and both Vaud shields read 'LIBERTE ET ATRIE' (missing the 'P'). — Place de la Riponne (Palais de Rumine) (-52, -1056)
  image: reports/visual-qa/w10/oldtown/f05-rumine-perron-steps.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-10-rumine-perron-zfighting.png
  fix: Raise or cleanly offset the Palais de Rumine perron staircase mesh above the underlying Place de la Riponne terrain/plaza surface to stop step z-fighting, fix the Vaud shield text to 'LIBERTE ET PATRIE', and add slate/copper roof texturing to the left hipped dome.
- **high** [oldtown] An extraneous black shop sign and modern rectangular storefront door clip straight into the base of Cathédrale de Lausanne's north-west buttress, and the cathedral's nave and aisle roofs remain flat bright orange instead of weathered dark slate. — Place de la Cathédrale (51, -911)
  image: reports/visual-qa/w10/oldtown/f03-cathedrale-west-portal-clear.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-13-cathedrale-buttress-shop.png
  fix: Suppress procedural shopfront/sign generation on or overlapping the Cathédrale hero footprint, and replace the smooth orange roof material on the cathedral nave and aisles with dark weathered grey-brown slate tiling.
- **high** [stfrancois] A giant 4-story open triangular gap rips down the northwest corner of Hôtel des Postes exposing blue sky and the hollow building interior, the west facade remains mismatched washed-out cream, and the neighboring BCV/bank colonnade doorways are still sealed with flat banded stone walls. — Place Saint-François (-82, -566)
  image: reports/visual-qa/w10/stfrancois/custom/u04-poste-corner-bcv-colonnade.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-01-poste-corner-gap.png
  fix: Weld or close the northwest corner vertices between Hôtel des Postes's north and west facades, unify the west facade stone shader/color with the north elevation, and recess real glazed/arched doorways between the adjacent bank colonnade columns.
- **low** [flon] The new 3D Terrasse Jean-Monnet deck uses uniform beige stone paving and repetitive boxy concrete-and-green-cube planters (with two awkwardly cramped perpendicular benches in x05) instead of the real terrace's signature reddish-bituminous deck, raised wooden planter islands, and tall metallic parasols. — Terrasse Jean-Monnet (-334.7, -855.8)
  image: reports/visual-qa/w10/flon/x22-terrasse-deck-top.png
  fix: Give Terrasse Jean-Monnet its distinctive warm reddish-terracotta deck paving, wider timber-decked planted islands (fixing the cramped perpendicular cluster in x05), and signature metallic parasols.
- **low** [oldtown] Lady Justice atop Fontaine de la Justice and its red flower ring remain blocky geometric primitives, and a small grey stone wedge pokes out at the downhill edge of the octagonal base. — Place de la Palud (-48.8, -843.3)
  image: reports/visual-qa/w10/oldtown/v_d01-fountain-full-statue.png
  fix: Replace Lady Justice with a more detailed sculpted mesh (drapery, blindfold, scales, sword, and base figures), soften the flower bed geometry, and sink the octagonal fountain base cleanly into the sloped cobblestones without a protruding edge flap.
- **low** [stfrancois] Minor hero-mesh seams remain on Église Saint-François: two adjacent red-tile side-chapel roofs step with an awkward jutting triangular lip, and a crisp 1px bright vertical seam line runs down the stone apse corner edge. — Place Saint-François (-52, -622)
  image: reports/visual-qa/w10/stfrancois/custom/c15-church-stained-glass.png
  fix: Miter and weld the side-chapel roof eaves cleanly against the nave buttresses and weld apse corner vertices to eliminate the 1px vertical seam crack.

## terrain

- **high** [gare] Sharp brick-textured and grassy heightfield terrain pyramids still burst straight through the new smooth concrete retaining walls and engulf building doorways, windows, sidewalks, and road ramps across steep streets, while the new retaining wall on Avenue William-Fraisse (p066-left) itself buries ~90% of a building facade. _(systemic, ×14)_ — Passage des Saugettes (-204.3, -192)
  image: reports/visual-qa/w10/gare/p083-passage-des-saugettes-chase.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-04-saugettes-terrain-pyramids.png
  fix: Push or excavate terrain mesh vertices strictly behind retaining-wall back faces and out of building footprints and road corridors, and clip retaining walls against adjacent building envelopes so walls never bury existing facades.
- **high** [oldtown] Sharp triangular terrain wedges and pyramids burst directly through the new stone retaining walls, lanes, and upper Escaliers du Marché treads. _(systemic, ×10)_ — Rue Louis-Auguste-Curtat (233.5, -1082.6)
  image: reports/visual-qa/w10/oldtown/p027-rue-louis-auguste-curtat-right.png · crop: reports/visual-qa/w10/oldtown/crops/oldtown-w10-01-terrain-in-retaining-wall.png
  fix: Carve or recess DTM terrain vertices behind retaining wall planes and flatten/offset the heightfield cleanly beneath road carriageways, bridge approaches, and Escaliers du Marché steps.
- **high** [flon] Giant jagged stone-masonry and grey terrain pyramids erupt straight out of sidewalks beneath Passerelle du Flon (x21, p058), along Ruelle du Grand-Pont (p054), and along Rue des Côtes-de-Montbenon (p074), burying adjacent storefronts and ground-floor doors. _(systemic, ×9)_ — Place de l'Europe / Ruelle du Grand-Pont (-262, -702)
  image: reports/visual-qa/w10/flon/x21-interface-flon-pavilion.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-07-sidewalk-pyramids.png
  fix: Carve steep hillslope terrain cleanly behind vertical building footprints and street sidewalks along the Flon valley rim (especially Ruelle du Grand-Pont and Rue des Côtes-de-Montbenon) so unclipped terrain vertices cannot spike through sidewalks.
- **high** [slopes] Unwalled steep railway embankments along Quai Jurigoz (p047) and roadside banks (p026, p090-left) still render as smooth, bare pale-beige sand mounds instead of vegetated slopes, dark ballast, or stone retaining walls. _(systemic, ×3)_ — Quai Jurigoz (-20.3, 0.8)
  image: reports/visual-qa/w10/slopes/p047-quai-jurigoz-chase.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-12-sand-embankment.png
  fix: Extend the retaining-wall / vegetated-bank shader coverage along Quai Jurigoz (p047) and residential park slopes so urban embankments render as grass/shrubs, dark gravel, or continuous masonry walls rather than pale sand.
- **high** [slopes] A massive jagged grey-beige bare terrain ridge bulges ~2 m upward directly into an apartment building's ground-floor facade, completely burying one window and slicing across all three entrance doors and basement windows. — (unnamed) (124.8, 224)
  image: reports/visual-qa/w10/slopes/p087-unnamed-left.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-07-terrain-in-facade.png
  fix: Flatten terrain heightfield vertices within and immediately adjacent to building footprints down to the street/plinth elevation (also check ground-floor windows on Avenue du Rond-Point in p008).
- **high** [flon] A ~10 m wide, ~4 m deep crater still opens in the middle of the Voie du Chariot pedestrian plaza (now backed by a faceted beige retaining wall), with five pedestrians walking down inside the pit and clipping its sloped edges. — Voie du Chariot (-408.5, -767)
  image: reports/visual-qa/w10/flon/x24-p034-sinkhole-closeup.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-01-sinkhole.png
  fix: Fill and flatten the heightfield dip at the Voie du Chariot / Place de l'Europe junction, remove the retaining wall ring triggered by the depression, and keep the plaza paving continuous at street level.
- **high** [stfrancois] Place de la Louve dead-ends into a blank dark-grey wall over a surging cobblestone terrain mound, with a huge white sign slab floating across the alley, a thin cream bar floating across upper-right windows, and an extruded stone retaining-wall wedge jutting out on the right. — Place de la Louve (-97.6, -819)
  image: reports/visual-qa/w10/stfrancois/custom/c02-place-louve-wall-p005.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-08-place-louve-wall.png
  fix: Audit terrain heightfield, retaining wall, and building extrusions around Place de la Louve (-97.6, -819): smooth the cobblestone spike, remove the blocking wall and stray white sign slab spanning OSM way 345026555, and remove the floating upper cornice bar.
- **medium** [stfrancois] Sloped streets and sidewalks slice diagonally straight across lower building windows without stepped masonry foundation plinths, while flat featureless brown doors float ~1 m above sloped streets with no frames or steps. _(systemic, ×7)_ — Rue Mathurin-Cordier (606.3, -797.9)
  image: reports/visual-qa/w10/stfrancois/p042-rue-mathurin-cordier-right.png
  fix: Generate stepped stone plinths beneath ground-floor windows on sloped streets and seat exterior doors at local sidewalk elevation with recessed door frames and threshold steps.
- **medium** [gare] Underlying green grass terrain bleeds straight through flat asphalt lanes and concrete plaza paving across multiple streets and Place de la Gare. _(systemic, ×6)_ — Avenue Samuel-Auguste-André-David-Tissot (33.5, -178.9)
  image: reports/visual-qa/w10/gare/p087-avenue-samuel-auguste-andre--chase.png
  fix: Increase road/plaza vertical depth bias or depress underlying terrain mesh vertices strictly below road and plaza surfaces across carriageway and Place de la Gare polygons.
- **medium** [oldtown] Large urban hospital plazas and banks around Rue du Bugnon still render as vast barren pale-sand slopes with parked cars tilted directly on bare sand. _(systemic, ×3)_ — Unnamed footway near Rue du Bugnon (586, -1261.1)
  image: reports/visual-qa/w10/oldtown/v_p029-unnamed-chase.png
  fix: Classify hospital campus grounds around Rue du Bugnon as paved asphalt/stone plazas, parking bays, or manicured lawns with kerbs rather than raw sandy soil.
- **medium** [ouchy] Directly below the newly rebuilt Beau-Rivage Palace, the formal lakefront garden remains a heavily blurred low-resolution aerial orthophoto smeared over lumpy terrain, and the octagonal drum beneath the copper dome is blank flat cream plaster. — Chemin de Beau-Rivage (-295, 670)
  image: reports/visual-qa/w10/ouchy/c15-beau-rivage-clear.png
  fix: Replace the blurred formal-garden orthophoto with modeled stone terrace retaining walls, crisp gravel paths, manicured lawn beds, and add pilasters or clerestory windows to the rotunda drum.

## walls

- **high** [flon] Sharp triangular grassy terrain pyramids and jagged saw-toothed concrete walls pierce straight through the new retaining-wall layer onto sidewalks (with a pedestrian walking up a grassy spike at p108), while other retaining-wall segments hover over open dark gaps (p100, p108-right). _(systemic, ×12)_ — Rue du Petit-Chêne (-342.7, -557.6)
  image: reports/visual-qa/w10/flon/p108-rue-du-petit-chene-chase.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-02-retaining-wall-spikes.png
  fix: Depress terrain vertices strictly behind retaining-wall front planes (and extend wall footings deep below ground so no bottom gaps open), smooth wall top/side profiles to eliminate saw-tooth zigzag spikes, and keep pedestrian navmesh off embankments.
- **high** [slopes] Sawtooth green grass pyramids, grey soil cones, and masonry-textured triangular wedges from the underlying terrain heightfield burst straight through the bases and faces of the newly added steep-street retaining walls across sidewalks and into cobblestone gutters. _(systemic, ×12)_ — Avenue des Alpes (370, -8.9)
  image: reports/visual-qa/w10/slopes/custom2/f02-p041-wall-closeup.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-01-retaining-wall-spikes.png
  fix: Recess or snap terrain heightfield vertices on the downhill/street side of every retaining wall down to the sidewalk/road elevation (or shift retaining walls outward past the slope toe) so terrain triangles never protrude through the wall face.
- **high** [ouchy] Coarse crinkled stone-and-grass terrain pyramids burst straight through the front faces of the newly placed vertical retaining walls along steep streets, with railings slicing through the protruding mounds. _(systemic, ×6)_ — Avenue de l'Élysée (111.5, 532.8)
  image: reports/visual-qa/w10/ouchy/p027-avenue-de-l-elysee-right.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-01.png
  fix: Recess or clip terrain vertices cleanly behind retaining wall faces (or offset walls slightly roadward with solid return flanks) so embankment triangles cannot poke through vertical walls.
- **high** [stfrancois] The new retaining walls exhibit severe geometry and terrain-clipping defects: a giant sloped masonry batter prism juts out into floating bushes with a detached coping rail above on Rue Mathurin-Cordier, and steep green terrain wedges poke straight through the vertical concrete retaining walls on Avenue de Béthusy. _(systemic, ×4)_ — Rue Mathurin-Cordier (606.3, -797.9)
  image: reports/visual-qa/w10/stfrancois/p042-rue-mathurin-cordier-left.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-03-retaining-wall-prism.png
  fix: Clamp terrain vertices strictly behind retaining-wall footprints so grassy embankments cannot poke through vertical walls, remove/weld stray angled batter extrusions on Rue Mathurin-Cordier, seat coping rails directly atop wall caps, and offset bushes outside wall volumes.
- **high** [gare] A ~1.5 m high freestanding mottled-stone retaining wall stands directly across the flat concrete plaza in front of the new M2 Lausanne-Gare metro entrance and adjacent storefronts, physically blocking pedestrian access into the metro station. _(systemic, ×2)_ — Place de la Gare (-345, -354)
  image: reports/visual-qa/w10/gare/closeups/cu17-m2-entrances-direct.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-03-m2-blocked-by-wall.png
  fix: Suppress or remove retaining wall segments generated on flat plaza ground along the north side of Place de la Gare (where elevation change is negligible and pedestrian/metro access must remain open).
- **high** [ouchy] A concrete retaining wall strip floats ~4 m in mid-air above a hollow white void while a tree trunk punches straight through it, an adjacent tree trunk floats severed beneath its left edge, and green terrain pyramids poke out its front (p073). — Avenue des Oscherins (-372.4, 733.8)
  image: reports/visual-qa/w10/ouchy/c14-oscherins-floating-slab.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-02.png
  fix: Extend the Avenue des Oscherins retaining wall and terrace foundation all the way down to the lowest terrain elevation beneath it, close the white void, and exclude trees intersecting the wall footprint.
- **high** [gare] Both the south and north concrete tunnel portals of the Avenue William-Fraisse railway underpass are sealed by flat opaque dark walls that dead-end the road and swallow traffic, with a grey terrain spike jutting into the south arch, catenary wires running into solid concrete, and an open sky/building gap visible underneath the railway bridge deck beside the north portal. — Avenue William-Fraisse (-598.6, -265)
  image: reports/visual-qa/w10/gare/closeups/cu05-fraisse-underpass.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-02-fraisse-solid-portal.png
  fix: Replace the flat opaque portal backing planes with a continuous open or deeply recessed underpass barrel connecting the south and north Avenue William-Fraisse portals beneath the SBB tracks, clamp terrain vertices out of the portal mouth, route catenary wires inside the arch, and close the gap beneath the north rail bridge deck.
- **medium** [oldtown] Although stone parapets now guard Esplanade du Château and the Cathédrale terrace, the footpath hugs the inner parapet face so the rider's handlebar grazes the wall top, and a smeared pale-green slope cuts across the Cathédrale terrace stair gap. _(systemic, ×3)_ — Esplanade du Château (95.5, -1139.6)
  image: reports/visual-qa/w10/oldtown/v_p039-esplanade-du-chateau-chase.png
  fix: Inset terrace footpaths >= 1.2 m from parapet walls, fix ground UV stretching right inside the parapet base, and recess the terrain cleanly behind the Cathédrale terrace stair opening.

## trees

- **high** [ouchy] Newly added circular cast-iron tree grates are placed indiscriminately on open green park lawns and steep grassy embankments, where the rigid horizontal metal rings hover awkwardly out of the sloped grass. _(systemic, ×16)_ — Chemin de Beau-Rivage (-190.1, 675.8)
  image: reports/visual-qa/w10/ouchy/p066-chemin-de-beau-rivage-chase.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-11.png
  fix: Only spawn cast-iron tree grates for trees positioned inside hard-paved sidewalks or plazas, and omit grates on grass, park, and sloped embankment surfaces.
- **high** [slopes] Large bushes with exposed dark charcoal solid inner core spheres still stand inside paved streets and intersections, and full-size trees still grow straight out of bare paved asphalt carriageways with no tree pits. _(systemic, ×6)_ — Avenue de Florimont (383, -121.1)
  image: reports/visual-qa/w10/slopes/p027-avenue-de-florimont-right.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-10-bush-in-road.png
  fix: Exclude all tree and shrub placement from paved road and intersection polygons, and cover or remove the solid inner shrub core sphere with denser layered foliage cards.
- **high** [gare] Four mature trees grow straight out of the asphalt roadway on Rue de l'Ecole-Supérieure, another tree trunk stands directly in the intersection asphalt on Rue de la Grotte, and oversized ~1.5-2 m diameter trunks with grates encroach onto Chemin de Mornex. _(systemic, ×5)_ — Rue de l'Ecole-Supérieure (370.3, -530.4)
  image: reports/visual-qa/w10/gare/p029-rue-de-l-ecole-superieure-chase.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-09-trees-in-road.png
  fix: Reject or offset tree placements that fall inside road carriageway or intersection polygons (with a minimum curb margin), clamp street-tree trunk diameters to realistic urban ranges (<=0.7 m), and add recessed tree pits where trees sit in concrete sidewalks.
- **medium** [oldtown] Tapered tree branches look like overly straight wooden spears piercing through canopies, close-up limbs still show blunt stubs or sharp elbow kinks with leaf-card dithering, and asphalt street trees (e.g. Place du Tunnel) still lack tree pits. _(systemic, ×15)_ — Place de la Cathédrale (42, -912)
  image: reports/visual-qa/w10/oldtown/v_c12-cathedrale-west-portal.png
  fix: Add natural multi-segment organic bend and sub-branching to tapered limbs (removing spear-like straight cones and sharp kinks), smooth leaf alpha coverage, and add recessed tree pits/grates for asphalt street trees like Place du Tunnel.
- **medium** [ouchy] Promenade plane tree trunks still read as overly thick, untapered cylinders with blurry bark and occasional horizontal UV seams (p144-right, p147-right, p159-left), while interior branch twigs on broadleaf canopies (p159-left, f06) show an unnatural purple/violet tint. _(systemic, ×15)_ — Vieux-Port / Quai de Belgique (-445.6, 996.3)
  image: reports/visual-qa/w10/ouchy/p144-unnamed-right.png
  fix: Add realistic trunk taper and root flare, increase bark texture resolution without horizontal wrap seams, and fix the purple/violet twig color in the broadleaf leaf-card texture atlas.
- **medium** [flon] Circular metal tree grates are erroneously placed on green park grass lawns (p000-left, p009-right, p016, p102-right) and jammed sideways into sloped concrete retaining walls (x25), while a tree trunk floats detached in mid-air at p009-left, leaves float detached at x21, and Montbenon conifers remain flat-frond cylinders (p069-right). _(systemic, ×9)_ — Avenue de Tivoli (-898.3, -786.7)
  image: reports/visual-qa/w10/flon/p000-avenue-de-tivoli-left.png
  fix: Restrict circular tree grates strictly to paved sidewalk/plaza surfaces (skip on grass or slopes), snap all tree bases to actual ground height, prune detached canopy clusters, and add organic depth to Montbenon conifers.
- **medium** [slopes] Some residential parks and avenues spawn unrealistically huge redwood-scale tree trunks (~1.5-2 m thick) packed side-by-side (p128, p132-left), bare leafless truncated vertical pole trunks (p098), circular metal tree grates hovering awkwardly over sloped grass banks (p150-right), and detached floating tufts of leaves hovering in the sky above tree crowns (p011, c08). _(systemic, ×6)_ — Chemin de Bellerive (-866.5, 261.1)
  image: reports/visual-qa/w10/slopes/p128-chemin-de-bellerive-chase.png
  fix: Clamp maximum residential trunk diameter (~0.6-0.8 m) with minimum trunk spacing, restrict metal tree grates strictly to flat paved sidewalks, remove orphaned canopy leaf clusters, and ensure every deciduous trunk generates upper branches.
- **medium** [stfrancois] Isolated detached green foliage tufts still float disconnected in the blue sky above street tree crowns, and a dark rectangular core box still peeks through the top of the hedge on Rue Mathurin-Cordier. _(systemic, ×3)_ — Rue Centrale / Place des Pionnières (-155.7, -708.8)
  image: reports/visual-qa/w10/stfrancois/custom/u06-p001-floating-ribbon-closeup.png
  fix: Clamp foliage leaf-card placement strictly within branch-tip radii so no orphan tufts hover in empty sky, and increase leaf-card density/textured core shading on hedges.
- **low** [gare] Some roadside hedges still expose dark grey inner core blobs through sparse outer foliage cards. _(systemic, ×4)_ — Avenue de la Gare (64.2, -362.9)
  image: reports/visual-qa/w10/gare/p054-avenue-de-la-gare-chase.png
  fix: Increase outer leaf-card coverage and shift the inner hedge core color to deep shadowed foliage green so bare grey core patches never show through.

## metro

- **high** [flon] Although the tram bodies are now closed and the new Interface Flon lift tower and pavilions are built, the tram still runs on surface tracks across the open Place de l'Europe pedestrian plaza (clipping right through pedestrians in x26) instead of underground, while the lift tower uses flat opaque plastic-red cladding and the rooftop '[m] métro' sign has a stark blank white back face. — Place de l'Europe (-245, -695)
  image: reports/visual-qa/w10/flon/x26-europe-tram-wait1.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-12-europe-tram-tower.png
  fix: Move Lausanne-Flon M1/M2 tracks underground beneath Place de l'Europe (or isolate any surface tramway with pedestrian collision avoidance), upgrade the Interface Flon lift tower red panels to translucent/reflective red-tinted glass with visible shaft framing, and finish the back of the rooftop metro sign.
- **high** [gare] Place de la Gare's north plaza still feels barren and unfinished with the lone single-pillar beige umbrella slab, sharp 90-degree asphalt rectangle, zero tl bus shelters, a freestanding blue 'k kiosk' sign on a bare pole with no kiosk, and two duplicate M2 entrances side-by-side whose right projecting red 'm' sign clips over its fascia lettering. — Place de la Gare (-414.1, -354.2)
  image: reports/visual-qa/w10/gare/p063-place-de-la-gare-left.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-08-place-gare-umbrella-kiosk-wall.png
  fix: Replace the single-pillar umbrella slab with authentic tl bus shelters and stop totems, remove the orphaned 'k kiosk' pole sign, deduplicate the M2 Lausanne-Gare entrance so one recessed glazed stairwell/escalator entrance sits cleanly without blade-sign overlap, and clean up the plaza edge curb geometry.
- **high** [slopes] A pale beige terrain embankment still bulges directly across and completely buries the right-hand open-air Metro M2 concrete track just north of the Chemin des Délices overpass. — Chemin des Délices (-399.5, 9.2)
  image: reports/visual-qa/w10/slopes/custom/c06-p057-m2-overpass-top.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-04-m2-track-buried.png
  fix: Carve a continuous terrain trench/cutout corridor along the entire open-air M2 guideway up to the tunnel portal and retain the sides cleanly with retaining walls so terrain never intrudes into the track gauge.

## people

- **high** [ouchy] Close-up pedestrians still read as stiff dolls with flat faces and bulbous detached ball-joint shoulder sleeves (p102), walk into the rider, trees (p120-left), and lake water (p150-right), and merge into each other on benches (p143) and paths (p098). _(systemic, ×20)_ — Place de la Navigation / Quai des Savoyards (-606.6, 825.3)
  image: reports/visual-qa/w10/ouchy/p102-unnamed-chase.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-07.png
  fix: Smooth shoulder/torso skinning and face detail on pedestrian meshes, enforce seat occupancy and personal-space separation on benches and paths, and clip pedestrian waypoints inside walkable land away from trees and water.
- **high** [flon] Pedestrians still clip half-embedded into building façades (x02, x15), concrete retaining walls (x06), bus-shelter glass (x13), and moving trams (x26), sink knee-deep into a sloped ramp beneath Grand-Pont (x23), and walk up grassy terrain spikes (p108). _(systemic, ×8)_ — Place de l'Europe (-275, -715)
  image: reports/visual-qa/w10/flon/x15-europe-metro-train.png · crop: reports/visual-qa/w10/flon/crops/flon-w10-13-pedestrian-wall-clip.png
  fix: Shrink pedestrian walkable corridors inward by ~0.6 m from building façades, retaining walls, bus shelters, and transit vehicles, and snap foot height accurately to sloped bridge-underpass surfaces.
- **medium** [oldtown] Pedestrians still read as rigid plastic mannequins with featureless faceted faces and stiff straight limbs, and occasionally walk straight across the bicycle's handlebars. _(systemic, ×20)_ — Place du Tunnel (59.5, -1192.7)
  image: reports/visual-qa/w10/oldtown/p011-place-du-tunnel-chase.png
  fix: Improve pedestrian facial/hair/clothing shading and relaxed arm swing, and add a small player-avoidance steering radius so NPCs do not walk directly through the rider.
- **medium** [stfrancois] Close-up pedestrians show rigid mannequin-like faces with sharp blocky skullcap/hairline seams and occasional jagged hair artifacts, and pedestrians occasionally clip into building walls or the rider. _(systemic, ×6)_ — Place Saint-François (-67.9, -630)
  image: reports/visual-qa/w10/stfrancois/p084-place-saint-francois-left.png
  fix: Soften pedestrian head/hair normal transitions, refine hair geometry so it doesn't float or spike jaggedly, and add sidewalk-wall and rider collision avoidance.
- **medium** [gare] Pedestrians still periodically walk directly through one another's bodies on busy sidewalks and in front of Gare de Lausanne. _(systemic, ×5)_ — Avenue Louis-Ruchonnet (-482.3, -415.5)
  image: reports/visual-qa/w10/gare/p009-avenue-louis-ruchonnet-left.png
  fix: Strengthen minimum pedestrian-to-pedestrian separation radius (~0.7 m) and lateral sidestep steering on crowded sidewalks and Place de la Gare.
- **medium** [slopes] Pedestrians still stand or walk directly merged inside each other (p150-left, p120-left) or inside roadside tree canopies and bushes (p150-left, p150-chase), and retain stiff mannequin silhouettes with flat faces. _(systemic, ×5)_ — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w10/slopes/p150-avenue-charles-ferdinand-ram-left.png
  fix: Enforce minimum spacing (~0.8 m) between bus-stop and sidewalk pedestrians, exclude pedestrian spawn points from tree/bush footprints, and refine pedestrian posture and facial shading.

## rider-bike

- **high** [ouchy] Both the front and rear tires of the player's bicycle still sink ~6–8 cm beneath the asphalt surface (with tan tire bottoms protruding underneath the road mesh in f03), visibly clipping the bottom of both wheels. _(systemic, ×5)_ — Quai de Belgique (-440, 797)
  image: reports/visual-qa/w10/ouchy/f02-rider-side-cam.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-09.png
  fix: Raise the bicycle mesh vertical origin offset by ~0.07 m so both tire outer radii rest tangent to the sampled road surface without sinking underneath.
- **high** [slopes] Both tires of the player bicycle and the rider's left shoe still sink ~10-15 cm beneath the asphalt road surface. _(systemic, ×1)_ — Avenue d'Ouchy (-175.5, -29.1)
  image: reports/visual-qa/w10/slopes/custom/c03b-rider-front-cam.png · crop: reports/visual-qa/w10/slopes/crops/slopes-w10-09-sunk-bike-wheels.png
  fix: Raise the player bicycle ground-contact Y offset by ~12-15 cm so both tire contact patches rest flush on the road mesh without sinking.
- **medium** [gare] Two coiled chrome saddle springs still float completely detached in mid-air underneath the bicycle seat with nothing connecting them to the seatpost or saddle rails. _(systemic, ×101)_ — Place de la Gare (-365, -344)
  image: reports/visual-qa/w10/gare/closeups/cu20-bike-rear-saddle.png
  fix: Connect the lower ends of both saddle springs to the saddle rail frame/clamp on the seatpost (or remove the detached spring coils).
- **medium** [flon] Although the chase camera no longer clips inside the rider's legs, dense low conifer branches still sweep directly across the rider and obstruct roughly half of the chase-camera view. — Allée Ernest-Ansermet (-469.2, -658.5)
  image: reports/visual-qa/w10/flon/p072-allee-ernest-ansermet-chase.png
  fix: Raise low conifer canopy clearance above pedestrian/cycling paths or apply soft distance-fade to tree foliage intersecting the camera-to-rider sightline.
- **low** [oldtown] In side view the rider's pelvis still sits slightly forward of the rear saddle nose, and in the stair-pushing animation the rider holds only the saddle without a hand on the handlebars. — Place de la Palud (-52, -846)
  image: reports/visual-qa/w10/oldtown/v_c27-rider-closeup-side.png
  fix: Shift the rider's seated hip root back ~6–8 cm onto the saddle center and have the stair-pushing pose place a hand on the handlebar grip or stem.
- **low** [flon] Rider hands and wrists on the handlebars are much improved, but up close the black backpack chest strap floats slightly off the left armpit/shoulder, the elbow bends at a sharp angular kink, and a small gap shows inside the T-shirt sleeve cuff. — Esplanade du Flon (-501.1, -826)
  image: reports/visual-qa/w10/flon/x18-rider-hands-closeup.png
  fix: Snap the backpack strap tight to the torso mesh, add an intermediate elbow segment for a smoother bend, and close the sleeve-to-arm seam.

## signs

- **high** [ouchy] The 'ZONE 30' road legend and yield triangle on Chemin de la Métairie are still painted completely upside-down and clip over the cobbled left gutter. — Chemin de la Métairie (558.3, 503.7)
  image: reports/visual-qa/w10/ouchy/p041-chemin-de-la-metairie-chase.png · crop: reports/visual-qa/w10/ouchy/crops/ouchy-w10-10.png
  fix: Rotate road-marking decals 180 degrees to align with the lane travel direction and clamp decal width inside the curb/gutter edges.
- **medium** [slopes] Road markings still overlap and conflict across lanes: yellow dashed bike lanes cut straight through the white 30 ZONE stencil (p067) and yellow bus-bay zig-zags (p003, f05-p066), blue parking lines slice through 30 ZONE (p016), and bus zig-zags overlap cobblestone gutters (p150). _(systemic, ×7)_ — Avenue de Cour (-796.8, 179.3)
  image: reports/visual-qa/w10/slopes/p067-avenue-de-cour-chase.png
  fix: Break bike-lane dashes across 30 ZONE stencils and bus-bay zig-zags, snap blue-zone parking bays strictly to the curb, and inset bus zig-zags clear of cobblestone gutters.
- **medium** [flon] 'POMPES FUNÈBRES' text still clips directly through the black arch mullions (p060-right), the yellow 'ENTREPÔT' mural is still cut off by an adjacent building corner (x12, x19), and 'Candies' (p052) and 'DIAGONALE DANSE' (p066-left) still display hanging clothing racks inside. _(systemic, ×4)_ — Place de l'Europe (-309.7, -716.6)
  image: reports/visual-qa/w10/flon/p060-place-de-l-europe-right.png
  fix: Place shop fascia signage on an offset transom board above arches, fit murals inside unobstructed wall spans, and exclude clothing-rack interiors from candy shops and dance studios.
- **medium** [stfrancois] Vertical rectangular roadside signs at the east end of Grand-Pont render with broken/placeholder faces—either a cream rounded rectangle with a thick kinked black bar or a completely blank opaque black rectangle. _(systemic, ×3)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w10/stfrancois/custom/c06-grand-pont-grass.png
  fix: Audit street-sign texture atlases/UVs at Grand-Pont and replace placeholder or backface-blank sign panels with crisp Swiss VSS traffic sign graphics.
- **medium** [slopes] Although consolidated onto two shared poles, pedestrian signal heads on Avenue de Montchoisi still face vehicle traffic instead of perpendicular across the yellow zebra crossing, and the white stop bar is still missing on the right approach lane. — Avenue de Montchoisi (124.9, 274.5)
  image: reports/visual-qa/w10/slopes/p109-avenue-de-montchoisi-chase.png
  fix: Rotate pedestrian signal heads 90 degrees so they face across the crosswalk, and render white stop bars across both approach lanes.
- **low** [ouchy] The blue 'P' icon texture on the side of the roadside parking meter at Quai d'Ouchy (p140) is horizontally mirrored ('q'), and the top edge of the taller 'LAUSANNE' flagpole banners on Avenue d'Ouchy (p103) clips off the final letters. _(systemic, ×2)_ — Quai d'Ouchy (379.8, 943)
  image: reports/visual-qa/w10/ouchy/p140-quai-d-ouchy-chase.png
  fix: Flip the horizontal UV mapping on the parking-meter side panel and add top/bottom text padding on the Place de la Navigation flagpole banner texture.

## grass

- **high** [stfrancois] An unintended bright-green oval turf strip cuts straight across the cobblestone pedestrian plaza north of Église Saint-François, while sharp-edged flat green grass terrain patches still bleed onto asphalt lanes and sidewalks on Avenue du Tribunal-Fédéral, Rue Mathurin-Cordier, and Rue Centrale. _(systemic, ×4)_ — Place Saint-François (-25.7, -645.6)
  image: reports/visual-qa/w10/stfrancois/p081-place-saint-francois-chase.png · crop: reports/visual-qa/w10/stfrancois/crops/stfrancois-w10-10-plaza-grass-strip.png
  fix: Mask grass terrain splats and turf polygons strictly outside paved pedestrian plazas (Place Saint-François), sidewalks, and asphalt carriageways with an inward buffer from road/plaza boundaries.
- **medium** [flon] Park paths on Esplanade de Montbenon still meet the lawn along a knife-sharp straight line with no stone edging or dirt shoulder, while bright green grass bleeds through dark street paving at Place des Pionnières (p053) and Voie du Chariot (p029). _(systemic, ×6)_ — Allée Ernest-Ansermet (-515.6, -663.8)
  image: reports/visual-qa/w10/flon/p075-allee-ernest-ansermet-chase.png
  fix: Add granite kerb edging or a feathered gravel/soil transition along park path edges on Montbenon and strictly mask grass tint/blades out of paved street polygons.
- **low** [ouchy] Park lawn borders meeting gravel plazas (p114-left, c19) show coarse jagged polygonal edges, and steep wooded embankments (p045-left, p066-left) still exhibit stretched smeared grey-green textures. _(systemic, ×4)_ — Quai de Belgique (-352.4, 806.3)
  image: reports/visual-qa/w10/ouchy/p114-quai-de-belgique-left.png
  fix: Smooth or add low stone edging along lawn-to-gravel park borders and refine triplanar blending on steep shaded embankments.

## rail

- **high** [gare] Despite the new glazed steel-truss skylight strip in the station hall roof, massive flat opaque dark-grey and light-grey slabs still cover the SBB rail yard immediately behind the station building and across the southern throat, hiding open ballast, switches, and trains. — Place de la Gare (-350, -245)
  image: reports/visual-qa/w10/gare/closeups/cu03-gare-tracks-overview.png · crop: reports/visual-qa/w10/gare/crops/gare-w10-10-gare-tracks-opaque-slabs.png
  fix: Replace the oversized opaque grey slabs covering the southern rail throat with individual platform canopies over visible ballasted tracks, catenary gantries, and SBB trains.

## props

- **medium** [flon] Duplicate white 'Lausanne-Flon' bus totems still sit on the cobblestone road edge and flush in front of the bus shelter (p056, x13), an electrical box and transit totem stand in the middle of the Place Bel-Air traffic island (x06), a traffic-light pole sits inside the crosswalk (x22), and bikes sit on grass (p014). _(systemic, ×5)_ — Place de l'Europe (-225.4, -686.2)
  image: reports/visual-qa/w10/flon/p056-place-de-l-europe-chase.png
  fix: Deduplicate nearby transit stop totems, keep street poles/cabinets clear of carriageways and crosswalk polygons, and restrict parked-bicycle placement to paved sidewalks.
- **medium** [oldtown] Park benches float with downhill legs hanging in mid-air above sloped pavements and trash bins sit tilted on steep cobblestone banks. _(systemic, ×5)_ — Place de la Cathédrale / Escaliers du Marché (26.7, -874.5)
  image: reports/visual-qa/w10/oldtown/p074-unnamed-chase.png
  fix: Extend bench and bin leg/pedestal geometry downward into sloped terrain or level a small plinth beneath each prop so legs never float in mid-air.
- **medium** [ouchy] Overhead trolleybus catenary span wires still terminate abruptly in mid-air without attaching to wall brackets or poles (p108-right), while a black metal fence slices through a tree trunk at the CGN pier (p150) and a large conifer trunk stands directly inside the footpath on Chemin des Mouettes (p002). _(systemic, ×4)_ — Avenue d'Ouchy (-513.2, 778.1)
  image: reports/visual-qa/w10/ouchy/p108-avenue-d-ouchy-right.png
  fix: Anchor catenary span wires to wall rosettes or poles, clip fences around tree trunks, and clear tree placements off paved footpath polygons.
- **medium** [slopes] TL bus stop totems visibly lean ~6-10 degrees off-vertical on sloped sidewalks (Metairie in p150-left, Jardin botanique in p066-right), a roadside tree grows straight into the Metairie bus shelter roof, and shelter glass panels still show a milky smudge. _(systemic, ×4)_ — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w10/slopes/p150-avenue-charles-ferdinand-ram-left.png
  fix: Keep bus stop totems strictly world-vertical (ignore terrain slope normal when orienting totems), enforce a tree-clearance radius around bus shelters, and use cleaner subtly reflective glass on shelter panels.
- **medium** [stfrancois] Distant trolleybus overhead catenary wires still break up intermittently from sub-pixel thickness culling, leaving isolated hanger crossbars floating in the sky along Avenue Benjamin-Constant and Place Saint-François. _(systemic, ×4)_ — Avenue Benjamin-Constant (259.4, -555.4)
  image: reports/visual-qa/w10/stfrancois/p061-avenue-benjamin-constant-chase.png
  fix: Apply minimum screen-space wire thickness / anti-aliased alpha fade so distant catenary wires stay continuous between crossbars instead of vanishing before their supports.
- **medium** [slopes] A black overhead trolleybus wire terminates abruptly in empty mid-air against the blue sky above Avenue Charles Ferdinand Ramuz (p150-left), and a dark green trolley pole stands on the edge of the open paved intersection apron at p106. — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w10/slopes/p150-avenue-charles-ferdinand-ram-left.png
  fix: Drop dangling trolleybus span/pull-off wire segments that lack a valid endpoint mast or building anchor, and offset trolley poles behind sidewalk curb lines at wide intersections.
- **low** [stfrancois] A few shop signs slightly overlap first-floor window sills/shutters (LA DURÉE, AMERICAN VINTAGE) or glass transoms (TISSOT), and parked bicycles on Rue du Lion-d'Or clip slightly into one another. _(systemic, ×4)_ — Rue de Bourg (20.8, -656.1)
  image: reports/visual-qa/w10/stfrancois/p078-rue-de-bourg-right.png
  fix: Clamp shop sign height strictly inside the transom/lintel band between the storefront top and first-floor window sills, and add minimum spacing between parked bike instances.

## sky-light

- **medium** [oldtown] Sunlit pale facades still blow out to glaring near-pure white (washing out window frames), while tall downhill foundation skirts remain flat matte-grey/brown walls. _(systemic, ×10)_ — Place du Tunnel (104.2, -1265.7)
  image: reports/visual-qa/w10/oldtown/v_p015-place-du-tunnel-right.png
  fix: Cap peak albedo on pale plaster/stone materials (<= 0.72) or soften the tone-mapping highlight shoulder, and apply textured ashlar stone plinths to tall downhill foundation skirts.
- **low** [stfrancois] Sunlit pale concrete sidewalks and cream facades on Rue Marterey and Avenue Benjamin-Constant still run slightly over-bright in direct sun, and the rider's forearms in first-person view remain smooth and untextured. _(systemic, ×4)_ — Rue Marterey (344.1, -706.9)
  image: reports/visual-qa/w10/stfrancois/p031-rue-marterey-chase.png
  fix: Lower concrete sidewalk and pale plaster peak albedo slightly so sunlit surfaces keep subtle grit texture, and add subtle skin shading/texture to the first-person rider arms.

## docks

- **medium** [ouchy] Along the harbor basin concrete quay walls near the CGN pier (p150-right, c12), rows of green triangular terrain teeth poke through the concrete wall face above the water, while along Quai des Savoyards (p092, p097) moored sailboat forestays/jibs clip directly into the concrete wall. _(systemic, ×4)_ — Débarcadère d'Ouchy / Quai des Savoyards (-521.7, 1001.4)
  image: reports/visual-qa/w10/ouchy/p150-unnamed-right.png
  fix: Keep underlying terrain vertices recessed behind harbor quay wall faces so grass triangles cannot poke through, and offset moored sailboat berths at least 1.5 m clear of the Quai des Savoyards coping.
- **low** [ouchy] On eastern Cap de Vaudaire (p143), a flat grey concrete lakeside parapet wall ends in an abrupt stark rectangular block separated from the asphalt path by a narrow neon-green strip, while outer breakwater edges (p155, p156) show jagged polygonal step teeth along the waterline. _(systemic, ×3)_ — Cap de Vaudaire / Jetée d'Osches (-402.8, 998.1)
  image: reports/visual-qa/w10/ouchy/p143-unnamed-chase.png
  fix: Taper or terminate lakeside parapet walls with stone end piers flush with the promenade paving and smooth the breakwater shoreline deck vertices.

## boats

- **medium** [ouchy] While Château d'Ouchy and Hôtel d'Angleterre now have reflective glass, all arched saloon windows along the CGN Belle Époque paddle steamer remain completely flat, opaque pitch-black voids. — Débarcadère d'Ouchy (-521.7, 1001.4)
  image: reports/visual-qa/w10/ouchy/p150-unnamed-right.png
  fix: Apply a low-roughness reflective glass material with subtle warm cabin interior depth to the CGN paddle steamer's saloon and wheelhouse windows.
- **medium** [ouchy] The outer breakwater tip beyond Jetée d'Osches (p156) still renders as a smooth rounded pale-beige sandbar blob lacking stone armor and a harbor light, while several moored boats in Port d'Ouchy still touch or crowd neighboring hulls (p099-right, p153-right). _(systemic, ×3)_ — Jetée d'Osches (-654.1, 1040.5)
  image: reports/visual-qa/w10/ouchy/p156-jetee-d-osches-chase.png
  fix: Replace the smooth breakwater mound with angular rock-armor riprap and a harbor navigation beacon, and enforce minimum lateral spacing between adjacent moored boats.
