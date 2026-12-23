# Visual QA findings (w11)

Zones: flon (33), gare (27), oldtown (30), ouchy (30), slopes (28), stfrancois (27)

| owner | high | medium | low |
|---|---|---|---|
| buildings | 22 | 16 | 7 |
| roads | 12 | 13 | 3 |
| walls | 12 | 2 | 0 |
| terrain | 10 | 5 | 0 |
| hero-buildings | 9 | 0 | 3 |
| traffic | 5 | 5 | 0 |
| trees | 3 | 9 | 2 |
| metro | 3 | 0 | 0 |
| signs | 2 | 4 | 1 |
| people | 2 | 4 | 0 |
| grass | 1 | 1 | 1 |
| docks | 1 | 1 | 1 |
| boats | 1 | 1 | 0 |
| rail | 1 | 0 | 0 |
| props | 0 | 6 | 1 |
| rider-bike | 0 | 1 | 2 |
| sky-light | 0 | 1 | 1 |

## buildings

- **high** [flon] Ground-floor commercial frontages along Voie du Chariot, Rue du Port-Franc, and Esplanade du Flon still render as dead opaque matte-charcoal slabs, Lausanne Palace on Rue du Grand-Chêne (p181, p184) shows empty outline arches, and a giant blank grey box wall still blocks five arched bays on Rue de Genève (v-sec-p033). _(systemic, ×12)_ — Voie du Chariot (-605.7, -834)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-08-p020-voie-du-chariot-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-10-dead-storefronts.png
  fix: Replace solid matte-charcoal ground-floor placeholders on Flon blocks and empty outlines on Lausanne Palace with reflective glazed vitrines, recessed doorways, lit interiors, and shop signage, and remove the protruding grey occlusion box on Rue de Genève.
- **high** [oldtown] Protruding translucent glass shopfront boxes and fascia signs (BANG & OLUFSEN, MAISON TRICOT, Onaluah, DAVIDSON, Scult Scalp, FASHION VICTIM) still jut outward in front of historic facades overlapping first-floor windows and shutters. _(systemic, ×10)_ — Rue William-Haldimand (-296.9, -900.4)
  image: reports/visual-qa/w11/oldtown/p138-rue-william-haldimand-left.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-10-protruding-storefront.png
  fix: Flush-mount storefront bays into the facade wall plane (<= 0.15 m extrusion) and clamp storefront and sign top height strictly below the first-floor window sill line.
- **high** [oldtown] Although steep-hill street doors are now grounded, ground-floor windows, storefront arches, and shop fascia bands still sink halfway or completely into sloped sidewalks across Old Town. _(systemic, ×10)_ — Rue Caroline (389.3, -823)
  image: reports/visual-qa/w11/oldtown/p108-rue-caroline-right.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-17-buried-ground-windows.png
  fix: Suppress or step ground-floor windows, storefront arches, and fascia bands individually per bay when local pavement elevation exceeds their sill height on steep slopes.
- **high** [gare] Shopfront fascia lettering ('H Coiffure', 'M3 KEBAB & PIZZA', 'BARBIER COIFFEUR FIGARO CORRECTIF') still overlaps first-floor window sills or fascia bands, a white blade sign protrudes straight out of a first-floor window glass (p138-left), and rectangular shopfront boxes still collide with ground-floor arches. _(systemic, ×9)_ — Avenue Eglantine (555.7, -235.5)
  image: reports/visual-qa/w11/gare/p138-avenue-eglantine-left.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-11-eglantine-sign-window-clip.png
  fix: Clamp shopfront fascia text and blade signs strictly below first-floor window sill height with clear wall margins, and suppress procedural ground-floor arches wherever an explicit shopfront bay is generated.
- **high** [oldtown] Newly included footpaths and footbridges frequently dead-end into solid blank grey walls, head-height ceiling slabs hitting the rider's helmet, windowless concrete corridors, or elevated bare concrete roof decks. _(systemic, ×9)_ — Unnamed footbridge near Rue Dr-César-Roux (way 241870268) (352, -1109.9)
  image: reports/visual-qa/w11/oldtown/p038-unnamed-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-05-footbridge-ceiling-blocked.png
  fix: Filter indoor/underground/covered-passage OSM footways or carve true >=3 m clearance portals where public footpaths pass through buildings (ways 241870268, 1330183715, 55419808, 347619285, 375442722) and keep footpaths clear of Château Saint-Maire walls.
- **high** [flon] Several newly sampled footways are buried underneath a giant flat beige ceiling slab that slices the tops off trees (p159-chase, p159-right), route the rider directly into solid blank walls or rocky dead-ends (p024, p070, p158, p160), or drop the rider into a narrow retaining-wall canyon with a wall slab cutting across the camera (p155). _(systemic, ×8)_ — Unnamed footways (Montbenon / Flon / Grand-Pont) (-571, -596.6)
  image: reports/visual-qa/w11/flon/p159-unnamed-right.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-04-footway-ceiling-trap.png
  fix: Clip underground/elevated building slabs (such as the Montbenon parking roof at p159) out of open hillside footways, carve proper passage openings or align footway nodes clear of extruded building walls at p024, p070, p155, p158, and p160, and keep chase-camera sightlines outside canyon walls.
- **high** [oldtown] Massive featureless tan cantilevered ceiling slabs still cover the sky over west Terrasse Jean-Monnet (above lumpy mounds burying the arcades), Rue de la Tour, Place de la Palud, Place René Auberjonois, Rue Chaucrau, and Place Marc-Louis-Arlaud. _(systemic, ×8)_ — Terrasse Jean-Monnet (-370.3, -861.3)
  image: reports/visual-qa/w11/oldtown/p141-terrasse-jean-monnet-left.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-04-floating-ceiling-slab.png
  fix: Audit and trim oversized building/building:part roof or raised-level polygons overhanging public streets and plazas across Old Town, and flatten the west Terrasse Jean-Monnet paving against the arcade floor.
- **high** [flon] The twin-turret château overlooking Grand-Pont still has a large rectangular missing roof face and detached floating slabs between its spires, while giant detached beige overhangs and floating upper-story chunks hang across the alley sky at Place Grand-Saint-Jean (p060-left, p063-right) and a large flat grey roof slab floats detached in mid-air at x-w11-p156-canopy. _(systemic, ×6)_ — Rue du Grand-Chêne / Place Grand-Saint-Jean (-170, -610)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-06-x28-chateau-hollow-roof.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-09-chateau-hollow-roof.png
  fix: Fix multi-part pitched/turret roof closure and elevated bridge/overhang extrusion so roof faces seal without holes or floating detached slabs, and stop grass terrain textures from projecting onto low flat building roofs beside Place de l'Europe.
- **high** [gare] Unsupported beige upper-story boxes and paper-thin detached roof/awning slabs float horizontally in mid-air from building facades across Boulevard de Grancy and Avenue de la Gare. _(systemic, ×6)_ — Boulevard de Grancy (-499.3, -196.3)
  image: reports/visual-qa/w11/gare/p114-boulevard-de-grancy-chase.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-08-grancy-floating-upper-box.png
  fix: Extend supporting lower walls down to ground under raised building-part extrusions and remove orphan/oversized horizontal roof or awning overhang planes lacking wall support.
- **high** [oldtown] Major historic and civic blocks — Ancien Évêché (Musée Historique de Lausanne) directly beside the Cathedral and the Place de la Riponne west block — still render as massive windowless concrete monoliths. _(systemic, ×6)_ — Rue Mercerie / Place de la Cathédrale (125.7, -826.8)
  image: reports/visual-qa/w11/oldtown/v07a-mercerie-eveche-left.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-09-ancien-eveche-monolith.png
  fix: Generate historic fenestration (windows, stone trim, portals, pitched tile/slate roofs) for civic/museum/heritage OSM footprints like Ancien Évêché and the Place de la Riponne west block instead of blank windowless walls.
- **high** [ouchy] Lakeside kiosks and park pavilions still use paper-thin, zero-thickness untextured flat tan canopy/butterfly roof planes cantilevered past walls (v05, p027), and a tilted open-sided canopy slab in Parc Olympique (f03) hovers over slender posts with full-sized trees growing straight up through its roof. _(systemic, ×6)_ — Quai des Savoyards / Parc Olympique (-660.3, 850.9)
  image: reports/visual-qa/w11/ouchy/v05-w10-05-kiosk-left.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-05.png
  fix: Extrude all pavilion, kiosk, and OSM building=roof slabs with realistic 25–40 cm thickness, fascia edges, textured soffits, and structural columns, and exclude trees from inside canopy roof footprints.
- **high** [slopes] Paper-thin unsupported horizontal roof and canopy slabs and an elevated rail-yard deck still float in mid-air across sloped streets, parks, and the SBB tracks. _(systemic, ×6)_ — (unnamed — Parc de Milan) (-692.9, -45.3)
  image: reports/visual-qa/w11/slopes/p007-unnamed-chase.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-06-floating-roof-slab.png
  fix: Drop orphaned zero-thickness roof/canopy polygons (building=roof / building:part without walls), clip cantilevered slabs to supported footprints, and replace the single-post brown plank at Chemin des Délices (p120-left) and rail-yard slab (p021-right) with properly supported structures.
- **high** [stfrancois] Two procedural buildings still severely intersect across their lower stories on Rue Caroline creating chaotic double facades, flanked by giant blank charcoal/olive ground-floor boxes and concrete walls protruding directly across sidewalks on Rue Caroline, Rue Saint-Pierre, Rue Marterey, and Rue du Rôtillon. _(systemic, ×6)_ — Rue Caroline (360, -780)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-06-c08-rue-caroline-overlap.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-05-rue-caroline-overlap.png
  fix: Deduplicate or boolean-resolve overlapping OSM building and building:part footprints before extrusion, and suppress unwindowed ground-floor plinth boxes and thin slab walls from encroaching onto sidewalks and narrow alleys.
- **high** [slopes] Solid building walls and blank concrete annexes dead-end mapped footpaths and service ways across the district, and the blocked passage at w10-08 still leaks a bright vertical daylight slit with a floating beige wall bar. _(systemic, ×5)_ — Avenue des Alpes (623.6, 13.3)
  image: reports/visual-qa/w11/slopes/custom/c05-p037-alpes-blocking-wall.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-07-wall-blocks-footpath.png
  fix: Carve ground-floor passage portals where OSM footways or service roads pass through covered/tunnel building parts, trim overlapping building footprints clear of mapped walkways, and weld the open corner slit at v-slopes-w10-08.
- **high** [slopes] Large street-facing structures still render as completely blank, featureless windowless concrete or cream monoliths on Chemin de Montolivet (with a stray concrete block on the bank), Passage des Saugettes, Chemin de Beau-Rivage, and the white Quonset box in Parc de Milan. _(systemic, ×4)_ — (unnamed — Chemin de Montolivet) (309.1, 407.7)
  image: reports/visual-qa/w11/slopes/p151-unnamed-chase.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-14-blank-monolith.png
  fix: Generate appropriate facade articulation/windows or realistic stone/textured institutional cladding on large street-facing volumes (Montolivet, Saugettes, Beau-Rivage), remove the stray concrete block at p151, and glaze/texture the Parc de Milan pavilion at p065.
- **high** [stfrancois] Giant flat untextured cream/beige horizontal ceiling slabs hover unsupported over park lawns, footpaths, and courtyards—blocking the entire upper half of the sky ~2.5 m above the Mon-Repos lawn (with jagged green pyramid mounds beneath), floating across an adjacent Mon-Repos footpath, hanging 6 m over Rue Centrale's retaining wall, and spanning an interior courtyard. _(systemic, ×4)_ — Parc de Mon-Repos (unnamed footway) (454.5, -615.7)
  image: reports/visual-qa/w11/stfrancois/p080-unnamed-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-01-floating-beige-ceiling.png
  fix: Audit OSM building:part / underground parking / min_height slabs around (454, -615), (488, -573), (-159, -708), and (221, -606) so subterranean or elevated deck undersides are not extruded as giant ungrounded floating ceiling planes over outdoor terrain and footpaths.
- **high** [gare] A building wall still leans diagonally straight into the adjacent building's facade and window while dark asphalt buries the ground-floor storefronts with no sidewalk on Rue du Simplon, and street stop v07b still spawns inside a hollow building interior. _(systemic, ×3)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w11/gare/verify/v07-simplon-p081-right.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-10-simplon-skewed-building.png
  fix: Keep building extrusions strictly vertical with non-overlapping footprints, carve sidewalks/curbs along Rue du Simplon so asphalt does not bury storefronts, and exclude building interiors when snapping kerb views.
- **high** [stfrancois] Localized procedural building mesh corruptions remain: a curved/pinched grey facade strip twists detached off a building corner with a floating triangular lip on Rue Charles-Augustin-Sainte-Beuve, a large white triangular patch bleeds through a red tiled roof on Rue Mercerie, and an open dark gap appears beneath a glazed gallery wall on Rue Centrale. _(systemic, ×3)_ — Rue Charles-Augustin-Sainte-Beuve (422, -711.7)
  image: reports/visual-qa/w11/stfrancois/p042-rue-charles-augustin-sainte--left.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-11-twisted-facade-ribbon.png
  fix: Audit concave/narrow building corner vertices near (422, -712) on Rue Charles-Augustin-Sainte-Beuve, check roof pitch/wall-cap intersection near (65, -817) on Rue Mercerie, and close the lower wall base gap near (65, -720) on Rue Centrale.
- **high** [flon] Allée Ernest-Ansermet still routes the bicycle straight into a blank flat dark-grey dead-end interior wall with a broken vertical gap exposing an arched window on the right (also reproduced at new stop p119). — Allée Ernest-Ansermet (-685.7, -710.5)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-09-p085-allee-ernest-ansermet-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-11-ansermet-dead-end.png
  fix: Open the covered-passage cutout or adjust the Montbenon building footprint where Allée Ernest-Ansermet passes through so the open promenade is not sealed off by an extruded interior wall.
- **high** [oldtown] Overlapping coplanar building facade meshes still produce sharp diagonal two-color z-fighting triangles slicing directly through shutters and window sills. _(systemic, ×2)_ — Rue Cité-Devant (95.2, -983.4)
  image: reports/visual-qa/w11/oldtown/v08a-cite-devant-zfight-right.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-14-facade-diagonal-zfighting.png
  fix: Deduplicate or slightly inset/clip overlapping adjacent OSM building footprint party walls so two facades never share the exact same coplanar outer face.
- **high** [gare] A glaring inverted triangular sky hole cuts directly through the soffit of the stone building archway crossing Rue de la Grotte while narrow flat masonry partitions pinch the carriageway with vertical sky slits on both sides. — Rue de la Grotte (9, -523.2)
  image: reports/visual-qa/w11/gare/p026-rue-de-la-grotte-chase.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-06-grotte-arch-sky-hole.png
  fix: Close the missing ceiling triangle in the Rue de la Grotte building-passage soffit, widen the road opening to match the full street width, and seal the side wall junctions between the passage and flanking facades.
- **high** [stfrancois] A giant white triangular corrupted facade polygon still slices diagonally across the ground- and first-floor shopfronts of the corner building on Rue Saint-Martin beneath Pont Charles-Bessières, flanked by protruding pleated beige corner strips. — Rue Saint-Martin (174.6, -744.2)
  image: reports/visual-qa/w11/stfrancois/p025-rue-saint-martin-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-04-rue-saint-martin-wedge.png
  fix: Fix the OSM footprint triangulation and corner extrusion of the building near (195, -742) on Rue Saint-Martin so no flipped or self-intersecting corner triangles cut across the storefront.
- **medium** [stfrancois] Pasted flat 2D black wireframe blind arches still collide with rectangular shopframes and signage (Holy Cow, Café du Pont, OPTIC 2000, La Luigia), and fashion boutiques still use flat 2D grey mannequin cutouts and vertical striped racks. _(systemic, ×16)_ — Rue Cheneau-de-Bourg (182.3, -664.1)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-14-p066-rue-cheneau-de-bourg-left.png
  fix: Suppress 2D black wireframe arches wherever rectangular OSM shopfront modules spawn (or replace them with recessed masonry arches), and add 3D/parallax depth to clothing boutique window displays.
- **medium** [oldtown] Shop fascia lettering still collides with black arch curves (FLEURISTE LE MIMOSA, LA FERME VAUDOISE), overhangs building corners into thin air (Comptoir des 3 Places), splits with gaps (Cave du Chaudron), or gets clipped by café umbrellas, while florist interiors remain blocky Lego-like cubes. _(systemic, ×14)_ — Place de la Palud (-95, -876.9)
  image: reports/visual-qa/w11/oldtown/v17a-palud-shops-left.png
  fix: Clamp fascia sign boards strictly to facade width and solid bands clear of arches and umbrellas, auto-fit text spacing, and replace blocky interior cube stacks.
- **medium** [stfrancois] Saturated primary red, dark-blue, and green horizontal fascia stripes still band procedural commercial ground floors across Rue Centrale (with red color bleed onto the sidewalk), Rue Étraz, Rue de la Paix, and Avenue Benjamin-Constant. _(systemic, ×14)_ — Rue Centrale (-85.5, -732.8)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-16-p006-rue-centrale-left.png
  fix: Replace bright primary red/blue/green procedural fascia stripe bands with muted natural stone cornices, charcoal/bronze trim, or realistic shopfront signboards.
- **medium** [gare] The large 6-story commercial office blocks facing Place de la Gare still read as sterile, repetitive flat beige blind grids with minimal facade depth or sky reflection. _(systemic, ×10)_ — Place de la Gare (-340, -335)
  image: reports/visual-qa/w11/gare/verify/v17-plaza-offices-cu02.png
  fix: Add recessed window reveals, varied blind heights and tinting, sky-reflecting glass variation, and subtle facade weathering to the Place de la Gare commercial blocks.
- **medium** [ouchy] On sloped streets such as Avenue d'Ouchy and Chemin de la Métairie (v10), ground-floor and basement windows are still sliced diagonally in half by the angled sidewalk surface. _(systemic, ×10)_ — Avenue d'Ouchy (-517.1, 688.4)
  image: reports/visual-qa/w11/ouchy/v17-w10-17-ouchy-windows-right.png
  fix: Generate a stepped stone plinth/socle at building bases so ground-floor window sills clear the highest sidewalk elevation along each facade segment.
- **medium** [flon] Arched ground-floor window mullions still exhibit heavy black-and-white stippled aliasing at close range, while curved historic mansard roofs remain dark-smudged, stretched, and overly glossy. _(systemic, ×6)_ — Rue des Côtes-de-Montbenon (-623.5, -801.4)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-19-p018-left.png
  fix: Separate coplanar glass and mullion geometry cleanly to stop z-fighting/dither stippling on procedural arched storefronts, and increase roughness with cleaner UV mapping on curved mansard roofs.
- **medium** [oldtown] Some building windows still render as fuzzy, spray-painted stipple decals flush with stucco walls. _(systemic, ×6)_ — Terrasse Jean-Monnet (-370.3, -861.3)
  image: reports/visual-qa/w11/oldtown/p141-terrasse-jean-monnet-chase.png
  fix: Use sharp recessed frame geometry or crisp high-resolution alpha masks for all facade windows instead of blurry stippled decals.
- **medium** [ouchy] Procedural residential roofs still protrude past building corners as razor-thin bright-tan paper triangles (v19, p033-right), while new street doors render as flat featureless brown rectangles and occasionally overlap adjacent window frames (p075-right). _(systemic, ×6)_ — Avenue de l'Élysée (229.1, 598.4)
  image: reports/visual-qa/w11/ouchy/v19-w10-19-elysee-roof-left.png
  fix: Clamp hip/gable roof overhang miters with vertical fascia boards, add recessed panel/handle relief to procedural street doors, and keep door placements clear of window bays.
- **medium** [gare] Non-apparel shops ('Aife Cbd Lausanne | Suisse', 'Image plus', 'CHAUSSEURS DE GRANCY') still display the recycled vertical-stripe clothing rack with a white 2D cardboard mannequin cutout behind the glass. _(systemic, ×5)_ — Rue du Simplon (-297.3, -190.4)
  image: reports/visual-qa/w11/gare/verify/v18-simplon-p081-left.png
  fix: Replace generic clothing-rack + cardboard-mannequin interiors on non-clothing shops with category-appropriate displays or recessed shelving/counters.
- **medium** [slopes] Villa gable roofs still show detached bright beige triangular fascia slabs protruding sharply from the eaves, and dark brown pitched roofs still display scattered bright white pinhole sparkle speckles. _(systemic, ×5)_ — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-18.png
  fix: Flush-align gable fascia triangles beneath pitched roof overhangs and clamp specular/normal-map mip noise causing single-pixel white sparkles on dark brown roof tiles.
- **medium** [slopes] Green grass strips still poke through paved retail sidewalks directly in front of commercial shopfronts on Boulevard de Grancy and Rue des Fontenailles, and shop windows still display blocky low-resolution rectangular interior cards. _(systemic, ×4)_ — Boulevard de Grancy (-248.1, -110.2)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-19.png
  fix: Suppress grass strips along paved retail sidewalk aprons next to commercial facades and upgrade shop interior cards to sharper recessed retail displays.
- **medium** [stfrancois] Building fixtures still clip or float awkwardly: black metal railing posts pass straight through the flat overhanging roof slab on Rue Mercerie, three blue awnings float completely detached off a building corner on Rue Sophie-Mercier, and a thin grey spike projects sideways from a Crêperie sign on Rue Mercerie. _(systemic, ×4)_ — Rue Mercerie (82.7, -815.8)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-13-p015-rue-mercerie-right.png
  fix: Prevent handrails from intersecting lower building roofs, bind shop awnings strictly to valid storefront wall faces (culling floating corner overhangs), and fix stretched sign-bracket geometry.
- **medium** [flon] Both the western Voie du Chariot underpass (p013, p019) and a second underpass on Rue du Port-Franc (p027) still render as sterile featureless smooth grey rectangular chutes with horizontally smeared shading and zero masonry, beams, or lighting. _(systemic, ×3)_ — Voie du Chariot / Rue du Port-Franc (-688.1, -868.1)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-23-p013-voie-du-chariot-chase.png
  fix: Apply properly tiled concrete/masonry textures with unstretched UVs, ceiling beams, portal trim, and recessed underpass light fixtures to building passage chutes.
- **medium** [slopes] Overlapping building parts still slice upper-floor windows horizontally in half at height transitions, and windows slice straight through the top roofline of a low courtyard shed on Avenue Henri-Warnery. _(systemic, ×3)_ — Chemin de Brillancourt (-361, 437.5)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-24.png
  fix: Clip or suppress window bays within 0.5 m of overlapping sibling roof heights and cap window top heights strictly below the parapet/roofline of low single-storey sheds.
- **medium** [oldtown] Passage de l'Hôtel de Ville remains a featureless dark-grey tunnel partially obstructed by a grey wall at the exit, and a cobblestone terrain wedge still climbs partway up the left side of Église Saint-Laurent's perron steps. — Passage de l'Hôtel de Ville (-81.1, -845.3)
  image: reports/visual-qa/w11/oldtown/v23a-passage-hdv-chase.png
  fix: Clear and stone-texture the interior vault of Passage de l'Hôtel de Ville, and flatten the cobblestone surface beneath Église Saint-Laurent's front steps.
- **medium** [stfrancois] Galerie Saint-François and Galeries Benjamin-Constant are still rendered as sterile flat-grey/beige windowless tunnels with solid opaque ceilings instead of glazed Belle Époque and modern shopping arcades. _(systemic, ×2)_ — Galerie Saint-François (74.7, -624.8)
  image: reports/visual-qa/w11/stfrancois/p109-galerie-saint-francois-chase.png
  fix: Model Galerie Saint-François with its 1909 glass-and-iron barrel-vault skylight, stone pilasters, and warm natural daylight filtering into the arcade, and add recessed lighting/storefronts on both sides of Galeries Benjamin-Constant.
- **low** [flon] The newly added procedural street doors now have crisp white frames and handles, but the door leaves still render as flat solid-colour unpanelled rectangles without wood/metal panelling, transom glazing, or recessed depth. _(systemic, ×8)_ — Rue du Petit-Chêne (-215.7, -550.2)
  image: reports/visual-qa/w11/flon/p183-rue-du-petit-chene-right.png
  fix: Add subtle panelled-door textures, glazing inserts, and slight frame recess depth to procedural street doors.
- **low** [slopes] Sunlit light-cream apartment facades still appear slightly flat and washed out with weak ambient occlusion around window reveals and balcony soffits. _(systemic, ×8)_ — Avenue Floréal (-562.8, 297.1)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-25.png
  fix: Cap sunlit light-stucco albedo slightly lower (~0.75 sRGB) and deepen baked contact AO inside window reveals and beneath balcony slabs.
- **low** [ouchy] Blank secondary building side walls along Rue du Lac (v24), harbor wooden utility sheds (v00), and the boxy Débarcadère terminal (v14b) still lack plaster weathering, trim, and architectural detail. _(systemic, ×4)_ — Rue du Lac (-623.7, 726.1)
  image: reports/visual-qa/w11/ouchy/v24-w10-24-rue-du-lac.png
  fix: Add subtle stucco roughness/normal variation, plinth courses, eaves trim, and downspouts to blank secondary walls and enrich the Débarcadère terminal facade.
- **low** [gare] Pitched brown tile roofs still exhibit speckled white-dot aliasing noise. _(systemic, ×2)_ — Avenue Samuel-Auguste-André-David-Tissot (-5.1, -202)
  image: reports/visual-qa/w11/gare/verify/v22-roof-p086.png
  fix: Clamp roughness/mipmapping on pitched tile roof textures to eliminate specular white-dot sparkle.
- **low** [oldtown] Faint vertical dashed black/white seams still appear along a few rusticated building facade boundaries. _(systemic, ×2)_ — Rue Louis-Auguste-Curtat (165.3, -883.9)
  image: reports/visual-qa/w11/oldtown/v01c-curtat-south-chase.png
  fix: Extend the UV seam clamping/bleed fix to the remaining rusticated stucco corner materials.
- **low** [flon] One thin dark dotted horizontal façade seam line still cuts across the upper-floor windows on the left building of Chemin des Charmettes. — Chemin des Charmettes (-397.4, -581.3)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-30-x09-charmettes-closeup.png
  fix: Clamp tile atlas UV margins or weld floor-strip vertices on this façade variant to eliminate the remaining hairline seam.
- **low** [slopes] A grey glazed shop canopy still clips directly in front of the 'Janz Sports' facade sign while an angled mono-pitch attic gable still intersects awkwardly into the neighboring white house. — Avenue Edouard-Dapples (-521.2, -52.3)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-26.png
  fix: Offset shop canopies cleanly beneath storefront fascia signs and align adjacent mono-pitch dormer slopes on party walls.

## roads

- **high** [slopes] Road junctions and footpaths still show sharp polygonal sidewalk wedges cutting across asphalt lanes, detached standalone curb blocks jutting into intersections, abruptly dead-ending cobblestone gutters, and jagged sawtooth footpath edges. _(systemic, ×7)_ — Avenue du Grammont (-541.9, 395)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-11.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-12-road-junction-wedge.png
  fix: Trim sidewalk overlap wedges cleanly against junction asphalt aprons, cull orphan curb segments shorter than 2 m inside intersections, blend cobblestone gutters smoothly around corners, and smooth sharp bend vertices on tiled footpaths.
- **high** [oldtown] Jagged cobblestone, concrete, and asphalt polygons still overlap and z-fight across Place de la Riponne crosswalks, Chemin du Calvaire, and Rue du Bugnon lanes. _(systemic, ×6)_ — Place de la Riponne (-99.3, -1051.2)
  image: reports/visual-qa/w11/oldtown/p076-place-de-la-riponne-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-15-road-polygon-overlap.png
  fix: Enforce strict surface-layer priority and non-overlapping tessellation between plazas, footpaths, and carriageways so coplanar strips never cut through lanes or crosswalks.
- **high** [stfrancois] Although major junction patches on Avenue Benjamin-Constant and Place Saint-François are gone, severe sawtooth paving z-fighting slices across Rue Sophie-Mercier beneath the bike, a large light-grey concrete slab still pokes through asphalt on Rue Philippe-François-de-Langallerie, and stray sidewalk/road polygons still overlap on Grand-Pont west and Rue Centrale. _(systemic, ×4)_ — Rue Sophie-Mercier (110.2, -715.9)
  image: reports/visual-qa/w11/stfrancois/p019-rue-sophie-mercier-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-08-road-zfighting-sawtooth.png
  fix: Give paved service roads, footways, and crosswalk approaches consistent vertical layering offsets above underlying sidewalk/plaza meshes on Rue Sophie-Mercier (110, -716), Rue Philippe-François-de-Langallerie (323, -648), and Grand-Pont west (-150, -616).
- **high** [flon] Teleporting onto Passerelle du Grand-Pont drops the bike vertically into a narrow concrete shaft/chasm with the rider's arms clipping through a vertical beam, while the adjacent flat rooftop renders as a blurry smeared satellite orthophoto of baked-in 2D parked cars. — Passerelle du Grand-Pont (-286.4, -665.7)
  image: reports/visual-qa/w11/flon/p078-passerelle-du-grand-pont-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-01-passerelle-chasm.png
  fix: Resolve deck collision elevation for the elevated Passerelle du Grand-Pont footway (OSM way 23406978) so players spawn on top of the bridge walkway rather than falling into the side gap, and replace the projected satellite-photo parking roof texture with clean procedural roof paving and 3D props.
- **high** [flon] Rue du Grand-Pont still drops abruptly at a sharp vertical notch onto the bridge deck with a thin horizontal beam slicing across the left building's first-floor windows (p052, p185), while the elevated northwest approach at p057 has no parapet or guardrail beside a sheer 15 m drop-off. — Rue du Grand-Pont (-167, -653.7)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-11-p052-rue-du-grand-pont-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-12-grand-pont-notch.png
  fix: Trim the protruding horizontal beam on the south approach, smoothly blend the road elevation onto the Grand-Pont deck without a step, and extend the bridge parapet railing continuously along the elevated left edge at p057.
- **high** [oldtown] A long horizontal beige concrete slab still hovers ~2 m above the steep lumpy west ramp on Place de la Riponne, with pedestrians clipping underneath and distorted yellow crosswalk stripes. — Place de la Riponne (-88.3, -1061.5)
  image: reports/visual-qa/w11/oldtown/v03a-riponne-slab-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-07-riponne-floating-slab.png
  fix: Replace the floating terrace/road-deck edge along the west side of Place de la Riponne with a grounded retaining wall and clean ramp/stair transitions, and clamp crosswalk markings to flat lanes.
- **high** [oldtown] Although the bridge deck itself is smoother, a steep lumpy cobblestone/asphalt hump and sharp grey terrain pyramid behind the left obelisk still obstruct the north approach to Pont Charles-Bessières, and a torn white triangle juts from the building beside the roundabout below. — Pont Charles-Bessières (155, -817)
  image: reports/visual-qa/w11/oldtown/v11a-bessieres-on-bridge-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-13-bessieres-north-hump.png
  fix: Smoothly grade the north bridge abutment into Rue Saint-Martin/Place de la Cathédrale without a step or hump, flatten the cone behind the left obelisk, and repair the torn roof/wall triangle beside the roundabout.
- **high** [ouchy] A paved stone footpath runs directly into a solid beige residential building wall—leaving the cyclist half-clipped inside the wall and exposing the hollow building interior—while an adjacent stone retaining wall blocks ground-floor windows (f02) and a black metal railing shoots out of a nearby facade across the path (p021). _(systemic, ×3)_ — Unnamed residential footpath north of Beau-Rivage (-216.3, 523.8)
  image: reports/visual-qa/w11/ouchy/p020-unnamed-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-03.png
  fix: Offset or clip OSM footpath centerlines outside building footprints (with at least 1 m wall clearance), keep retaining walls clear of building window walls, and trim fence/railing segments intersecting buildings or footpaths.
- **high** [flon] Chemin des Charmettes still warps into a steep ridge next to a triangular grass wedge on the left building wall, drops off an unguarded stepped cliff on the right (with a pedestrian clipping on the steps), and leaves a flat beige roof slab floating detached above the building ahead. — Chemin des Charmettes (-397.4, -581.3)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-03-p106-chemin-des-charmettes-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-08-charmettes-ridge.png
  fix: Flatten road cross-slope against adjacent building plinths on Chemin des Charmettes, add a clean vertical retaining wall and guardrail along the downhill drop, and snap flat roof slabs to their wall tops.
- **high** [stfrancois] Unsupported horizontal beige roadway ribbons and concrete beams float ~7 m in mid-air across upper stories—both the curved beige slab across the pink corner building on Rue Centrale and a long rectangular beige sky beam hovering across the alley at Rue Mercerie. _(systemic, ×2)_ — Rue Centrale (-155.7, -708.8)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-07-p001-rue-centrale-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-06-floating-ribbon-sky-beam.png
  fix: Locate the mis-projected elevated road/footway/building-bridge splines near (-155, -708) on Rue Centrale and (65, -817) on Rue Mercerie and clamp them to terrain or cull the disconnected floating ribbons.
- **high** [slopes] A mapped pedestrian way places the rider directly on top of an unguarded elevated flat building/garage roof slab with five floating dark trapezoid shadow holes along its rim and a sheer drop-off to the courtyard below. — (unnamed — east of Avenue des Alpes) (611.3, -122.3)
  image: reports/visual-qa/w11/slopes/custom/c04-p035-floating-roof.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-08-pedestrian-on-roof.png
  fix: Verify layer/level tags on OSM pedestrian way 48396709; if it is a rooftop terrace, add perimeter railings and fix the skylight cutout geometry, or project the footpath cleanly onto ground level if it runs beneath/beside the structure.
- **high** [slopes] The concrete pedestrian staircase beside the Chemin des Délices M2 overpass remains mangled into disconnected, crooked overhanging zig-zag stair flights floating over a steep dark slope with no stringers or railings. — Chemin des Délices (-399.5, 9.2)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-05.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-09-delices-mangled-stairs.png
  fix: Rebuild the Chemin des Délices staircase as continuous solid stepped concrete flights aligned to the slope with proper side stringers and handrails (and keep pedestrians clear of the right abutment wall base).
- **medium** [ouchy] Dark-grey asphalt footway strips overlaid onto light-concrete waterfront plazas and park gravel paths still terminate in abrupt, blunt polygons and unnatural triangular cutouts. _(systemic, ×10)_ — Quai de la Nautique (-843.3, 709.7)
  image: reports/visual-qa/w11/ouchy/v18-w10-18-nautique-path.png
  fix: Suppress or blend dark asphalt footway ribbons where they cross already-paved concrete waterfront plazas and jetties, or border them with proper stone curbs.
- **medium** [flon] Dark asphalt still tears jaggedly across the left yellow crosswalk bars at Place de l'Europe (p058), white and yellow lane lines still slice straight through crosswalk stripes across Avenue Louis-Ruchonnet, Avenue Jules-Gonin, and Chemin de Mornex, and yellow BUS stencils remain garbled over zigzag bays. _(systemic, ×8)_ — Place de l'Europe (-269.5, -695.1)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-16-p058-place-de-l-europe-chase.png
  fix: Conform crosswalk polygons cleanly to sloped road surfaces, clip lane-line and arrow decals outside crosswalk bounds, and fix UV scaling/placement of yellow BUS stencils at bus bays.
- **medium** [stfrancois] Harsh washed-out pale concrete side strips still flank the narrow cobblestone center band along Rue Marterey, while sharp dark-asphalt polygons end abruptly over cobblestone pedestrian streets at Escaliers des Grandes-Roches, Rue Saint-François, and Rue du Petit-Chêne. _(systemic, ×6)_ — Rue Marterey (344.1, -706.9)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-20-p029-rue-marterey-chase.png
  fix: Unify shared-street paving on Rue Marterey with toned stone pavers matching curbs and blend/taper asphalt terminations cleanly into cobblestone surfaces at Escaliers des Grandes-Roches, Rue Saint-François, and Rue du Petit-Chêne.
- **medium** [ouchy] Sunlit open concrete waterfront aprons at Quai de la Nautique (v22) and Place de la Navigation (p090-left) still read as overly bright, flat cream with minimal paving joints or weathering, and the sunlit lawn bank beside Espace Jacques-Rogge (p107) blows out to pale white-green. _(systemic, ×5)_ — Quai de la Nautique (-885.6, 725.3)
  image: reports/visual-qa/w11/ouchy/v22-w10-22-nautique-glare.png
  fix: Lower concrete apron and sunlit lawn sRGB albedo slightly and add expansion-joint normal/roughness variation so bright lakefront surfaces retain natural surface grain.
- **medium** [flon] Lausanne's steep pedestrian shopping street Rue du Petit-Chêne still renders as a barren smooth grey asphalt slope flanked by plain walls and blocky retaining-wall slabs, lacking cobblestones, boutiques, awnings, and street lamps. _(systemic, ×4)_ — Rue du Petit-Chêne (-271.2, -551.4)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-21-p110-rue-du-petit-chene-chase.png
  fix: Apply cobblestone pedestrian paving along Rue du Petit-Chêne (OSM way 25422183), add historic ground-floor shopfronts and awnings, and place warm pedestrian street lamps.
- **medium** [flon] Although the main junction patches at p062, p056, and p033 are fixed, a pale pentagonal paving patch still overlaps the left asphalt lane on Avenue Jules-Gonin (p099), a small pale triangle remains at the bottom of p062, and abrupt paving texture jumps appear at p025 and p104. _(systemic, ×4)_ — Avenue Jules-Gonin (-491.3, -715.4)
  image: reports/visual-qa/w11/flon/p099-avenue-jules-gonin-chase.png
  fix: Trim remaining overlapping sidewalk/junction polygon aprons on Avenue Jules-Gonin and Rue du Grand-Chêne and blend footpath material transitions cleanly.
- **medium** [gare] This prominent pedestrian staircase beside Avenue de la Gare (v14, p075) is still rendered as flat black stripes painted onto a smooth inclined ramp with no 3D steps or handrails, and stray cobblestone strips slice abruptly across asphalt intersections (p043, p150). _(systemic, ×4)_ — Avenue de la Gare stairs (19.3, -419.7)
  image: reports/visual-qa/w11/gare/verify/v14-stairs-p021.png
  fix: Apply the 3D stepped riser/tread + handrail mesh generator (already working on p033) to all OSM highway=steps ways including this ramp, and trim cobblestone gutter/border strips cleanly at intersections.
- **medium** [stfrancois] While ZONE 30 markings now read in the correct order, yellow BUS road stencils still collide directly with yellow bus-bay zig-zags in front of Hôtel des Postes and crowd tightly against ZONE 30 and dashed bus-lane borders. _(systemic, ×4)_ — Place Saint-François (-46.1, -567.9)
  image: reports/visual-qa/w11/stfrancois/p129-unnamed-left.png
  fix: Offset yellow BUS lane stencils clear of bus-bay zig-zag rectangles and maintain clean longitudinal spacing from ZONE 30 markings.
- **medium** [flon] Although the row of ~9 parked cars beside Brasserie de Montbenon sits in a real OSM car park, no paved or gravel bay surface is rendered beneath the stalls, leaving the rear halves of the vehicles sitting directly on green park grass with no kerb. — Esplanade de Montbenon / Allée Ernest-Ansermet (-680, -718)
  image: reports/visual-qa/w11/flon/verify/v-montbenon-carpark-close.png
  fix: Render asphalt or compacted-gravel paving with a low kerb over the OSM amenity=parking polygon outside Casino/Brasserie de Montbenon (or trim stall depth to the paved apron) so parked cars rest on a real car-park surface rather than grass.
- **medium** [flon] The straight pedestrian sidewalks along Pont Chauderon still use a high-frequency concentric curved fan cobble pattern that creates distracting moiré ripples from both bike level and bridge overview. _(systemic, ×3)_ — Pont Chauderon (-792, -860)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-14-x16-pont-chauderon-clean.png
  fix: Replace the curved fan cobble texture on Pont Chauderon sidewalks with straight-laid granite slabs or smooth asphalt sidewalk paving with proper anisotropic filtering.
- **medium** [gare] The white 'ZONE 30' pavement marking paints directly across the solid yellow bus-lane divider line on Avenue du Théâtre (p030), yellow 'BUS' text sits underneath a parked car (p027), and dark triangular road-patch shadows appear on Avenue Eglantine (p146). _(systemic, ×3)_ — Avenue du Théâtre (191, -474.3)
  image: reports/visual-qa/w11/gare/p030-avenue-du-theatre-chase.png
  fix: Center 'ZONE 30' stencils inside the traffic lane clear of yellow bus-lane markings, keep parked cars off 'BUS' lanes, and eliminate overlapping dark triangle decals on Avenue Eglantine.
- **medium** [ouchy] At the Vuachère stream mouth on Quai d'Ouchy, a faint green terrain sliver still pokes through the cyclepath edge near the bike and the concrete stream channel wall remains crooked and stair-stepped against the grass bank. — Quai d'Ouchy (596, 1009)
  image: reports/visual-qa/w11/ouchy/v04-w10-04-vuachere-chase.png
  fix: Add a small upward clearance on the Quai d'Ouchy cyclepath over the Vuachère embankment and straighten the concrete channel side walls cleanly into the bank.
- **medium** [ouchy] A long grey concrete staircase in Parc Olympique hovers and zigzags unevenly down the steep green grass slope with exposed step undersides and clips awkwardly into the intersecting paved footpath. — Parc Olympique (-54.8, 721)
  image: reports/visual-qa/w11/ouchy/p060-unnamed-right.png
  fix: Extrude solid side stringers and footings beneath park staircases into the slope terrain and align stair landings flush with intersecting footpaths.
- **low** [gare] Uniform vector-like dark asphalt tar-crack overlays still bleed directly across light-grey stone paving slabs on pedestrian ramps and paths. _(systemic, ×8)_ — Avenue de la Gare stairs (19.3, -419.7)
  image: reports/visual-qa/w11/gare/verify/v14-stairs-p021.png
  fix: Restrict the procedural tar-crack overlay strictly to asphalt carriageway materials and omit it on stone/tiled paving.
- **low** [stfrancois] Residual junction marking and curb nitpicks remain: white stop bars cross into yellow bus-bay zig-zags on Place Saint-François, yellow and white lane lines overlap on Avenue de Béthusy and Rue Caroline, and a short orphaned curb stub remains at Place Benjamin-Constant. _(systemic, ×4)_ — Place Saint-François (22, -562)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-25-c16-bcv-colonnade-closeup.png
  fix: Clip stop bars strictly to active travel lanes clear of bus-bay zig-zags, separate overlapping white/yellow lane decals, and clean up short orphaned curb fragments.
- **low** [oldtown] Yellow pedestrian crosswalk stripes still cut straight over a raised stone kerb median on Place du Tunnel. _(systemic, ×2)_ — Place du Tunnel (59.5, -1192.7)
  image: reports/visual-qa/w11/oldtown/v08b-place-du-tunnel-chase.png
  fix: Clip crosswalk stripe geometry strictly to flat carriageway lanes excluding raised kerb islands.

## walls

- **high** [flon] Although p108 is fixed, sharp triangular grassy terrain pyramids still pierce straight through concrete retaining walls on Rue du Petit-Chêne (p171), Rue de la Vigie (p011, p009-left), and Montbenon (x-w11-p159), saw-toothed wall profiles scar Place de l'Europe (p079), and a smooth concrete trapezoid with open bright sky slits sits plastered across the M1 Vigie masonry wall (p006-right). _(systemic, ×8)_ — Rue du Petit-Chêne (-365.8, -571.9)
  image: reports/visual-qa/w11/flon/p171-rue-du-petit-chene-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-07-retaining-wall-spikes.png
  fix: Push embankment terrain vertices strictly behind every retaining-wall front face district-wide, smooth saw-tooth wall tops, and weld open masonry seams along the M1 Vigie retaining wall at p006-right.
- **high** [slopes] Large green grass and masonry-textured sawtooth terrain pyramids still burst straight through concrete retaining walls on steep streets and park hillsides. _(systemic, ×8)_ — (unnamed — Parc de Milan) (-717.5, -112.9)
  image: reports/visual-qa/w11/slopes/p006-unnamed-right.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-04-retaining-wall-spikes.png
  fix: Extend the retaining-wall terrain-recess fix (which worked on Avenue des Tilleuls and Avenue de l'Église-Anglaise) to all remaining retaining walls in Parc de Milan, Avenue des Alpes, Avenue Charles Ferdinand Ramuz, Chemin Messidor, Avenue Beauregard, and the SBB rail cuts.
- **high** [stfrancois] Severe retaining-wall terrain spikes and geometry artifacts persist across footways: seven giant triangular green grass pyramids sawtooth straight through a vertical concrete retaining wall behind a park bench in east Mon-Repos, three pointed stone-brick cones jut from the Rue Centrale wall, two giant grey pyramid spikes protrude beside the Grand-Pont abutment, and the Rue Mathurin-Cordier coping rail still floats above the wall cap. _(systemic, ×6)_ — Mon-Repos east (unnamed footway) (691.4, -559)
  image: reports/visual-qa/w11/stfrancois/p150-unnamed-left.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-02-retaining-wall-pyramids.png
  fix: Clamp terrain mesh vertices strictly behind every retaining-wall footprint (including park footways around (691, -559), (-159, -708), and Grand-Pont abutment), remove pyramidal wall/terrain extrusions, and seat the Rue Mathurin-Cordier coping rail flush atop its wall cap.
- **high** [ouchy] Coarse crinkled stone-and-grass triangular terrain pyramids burst straight out through the yellow terrace wall below Château de Denantou (which is also mistakenly textured with tall apartment windows), protrude beside the left end of the Avenue de l'Élysée retaining wall (v01-right), and erupt out of a residential building facade onto a footpath (p019). _(systemic, ×5)_ — Parc du Denantou / Avenue de l'Élysée (100, 765)
  image: reports/visual-qa/w11/ouchy/f04-p114-denantou-pyramids.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-01.png
  fix: Recess embankment terrain triangles cleanly behind retaining and terrace wall faces (including wall ends and sloped building bases) and exclude retaining/garden walls from apartment-window facade texturing.
- **high** [oldtown] The rider and bicycle clip deeply into the stone parapet corner on Esplanade du Château and halfway inside the building facade on Place Marc-Louis-Arlaud. _(systemic, ×3)_ — Esplanade du Château (94.4, -1131)
  image: reports/visual-qa/w11/oldtown/p046-esplanade-du-chateau-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-08-rider-in-parapet.png
  fix: Inset footway/pedestrian centerlines >= 1.2 m from parapet walls and building facades and enforce lateral collider push-out on teleport and riding.
- **high** [stfrancois] Footways around Pont Charles-Bessières suffer catastrophic terrain/retaining-wall collisions: a footpath ramp slams straight into jagged stair-stepped stone cliffs trapping a pedestrian waist-deep beneath a floating glass shelter and floating Pont-Bessières totem, another footway runs along a sheer unrailed stone ledge dropping onto lower roofs, and a bare rocky dirt mound buries a Rue Saint-Martin shopfront beside the stark white bridge deck underside. _(systemic, ×3)_ — Pont Charles-Bessières (unnamed footway) (223, -724.3)
  image: reports/visual-qa/w11/stfrancois/p029-unnamed-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-10-bessieres-cliff-trapped-ped.png
  fix: Rebuild the grade-separated stair/footway terrain transitions around Pont Charles-Bessières (223, -724; 197, -762; 125, -792): seat the Pont-Bessières bus shelter and totem on the upper bridge deck only, clamp pedestrians/footways out of retaining-wall cliffs, smooth the abutment rock mound, and add proper guardrails to upper ledges.
- **high** [gare] A ~1.5 m high freestanding mottled-stone retaining wall still stands directly across the flat Place de la Gare plaza in front of the M2 Lausanne-Gare metro entrance and McDonald's storefront, blocking pedestrian access. _(systemic, ×2)_ — Place de la Gare (-345, -354)
  image: reports/visual-qa/w11/gare/verify/v03-m2-direct-cu17.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-03-m2-blocked-by-wall.png
  fix: Remove retaining wall segments generated on flat plaza ground along the north side of Place de la Gare where elevation change is negligible and metro/pedestrian access must remain open.
- **high** [gare] An oversized continuous brown horizontal beam/railing coping along Promenade Derrière-Bourg shoots ~15 m completely unsupported across mid-air at head height over the footpath and stairs. — Promenade Derrière-Bourg / Avenue du Théâtre (222.9, -511.8)
  image: reports/visual-qa/w11/gare/p033-unnamed-chase.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-07-floating-brown-beam.png
  fix: Break and clamp wall coping/railing segments where retaining walls drop down at staircases, and reduce the oversized brown coping beam along Avenue du Théâtre / Promenade Derrière-Bourg to a realistic handrail profile.
- **high** [gare] Inside the reworked Avenue William-Fraisse railway underpass, railway track sleepers slice straight through the north tunnel ceiling, both recessed tunnel bays still terminate in solid black walls with an open-sky brick-cliff pit between them (v02c), and a grey terrain spike remains beside the south portal (v02). — Avenue William-Fraisse (-536, -358)
  image: reports/visual-qa/w11/gare/verify/v02b-fraisse-north-cu18.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-04-fraisse-sleepers-ceiling.png
  fix: Connect the north and south Avenue William-Fraisse portals with a single continuous enclosed tunnel barrel beneath the SBB tracks, raise the rail deck/sleepers above the tunnel roof slab so sleepers never poke through the ceiling, and clamp the remaining terrain spike out of the south portal mouth.
- **high** [gare] A gravel pedestrian footway south of the SBB tracks dead-ends directly into a solid concrete railway viaduct abutment with a heavy floating concrete viaduct beam cutting across the hillside. — South railway footway (-882, -418.6)
  image: reports/visual-qa/w11/gare/p098-unnamed-chase.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-14-viaduct-blocks-footway.png
  fix: Open a proper pedestrian underpass arch/culvert where this OSM footway passes under the railway embankment, or align the viaduct abutment back from the footway corridor.
- **high** [oldtown] The Tunnel de la Barre east portal at Place du Tunnel is completely blocked inside its mouth by a vertical grey terrain ramp while huge dark-grey shark-fin terrain spikes erupt out of the flanking stone retaining walls. — Place du Tunnel (Tunnel de la Barre portal) (100.7, -1265.7)
  image: reports/visual-qa/w11/oldtown/f04-barre-tunnel-portal-close.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-01-barre-tunnel-portal.png
  fix: Cut an open recessed tunnel bore through the DTM heightfield behind the Place du Tunnel portal (x≈120..135, z≈-1266) and recess terrain vertices behind the flanking stone wing walls so no spikes poke through.
- **high** [slopes] A standalone concrete retaining wall flanked by twin dark dirt mounds sits directly in front of the ground-floor shopfronts ('LA DÉGRIFFONNE') on Avenue des Alpes, burying the arched storefront windows right up to their red awnings. — Avenue des Alpes (313.1, -34.9)
  image: reports/visual-qa/w11/slopes/custom/c06-p029-alpes-shop-wall.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-05-alpes-shop-wall.png
  fix: Suppress retaining-wall generation whenever a building facade or storefront sits directly behind the sidewalk edge, and flatten the sidewalk terrain apron flush with the ground-floor shop threshold.
- **medium** [gare] Cobblestone paving stretches vertically up a steep ~45-degree hillside embankment beside Plateforme 10 (p094), and an isolated standalone concrete wall block sits randomly in the middle of a green lawn on Avenue du Mont-d'Or (p102-left). — Avenue William-Fraisse (-579.1, -412.4)
  image: reports/visual-qa/w11/gare/p094-avenue-william-fraisse-chase.png
  fix: Clamp cobblestone plaza textures strictly to flat/walkable slope grades (using retaining walls or grass embankments on steep slopes), and remove isolated zero-earth retaining wall fragments like p102-left.
- **medium** [ouchy] Although the Avenue des Oscherins retaining wall now extends cleanly to the ground from the street (v02b), a flat white void ground plane and thin green terrain slivers piercing the wall corner and black railing remain beside the rear corner. — Avenue des Oscherins (-372.4, 733.8)
  image: reports/visual-qa/w11/ouchy/v02-w10-02-oscherins-slab.png
  fix: Close the exposed white void plane beside the Avenue des Oscherins retaining wall corner and clip stray embankment terrain slivers behind the wall face.

## terrain

- **high** [gare] Sharp brick-textured and grey heightfield terrain pyramids still burst straight through apartment facades, retaining walls, and footway underpasses across steep streets (p009-right, p152, p113, p003, p053, p115-p117, p121), while the Avenue William-Fraisse retaining wall (v04b, p111-right) still buries ~90% of its adjacent building facade. _(systemic, ×14)_ — Chemin de Mornex (-543.2, -521.7)
  image: reports/visual-qa/w11/gare/p009-chemin-de-mornex-right.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-05-mornex-pyramids-floating-tree.png
  fix: Excavate or push heightfield vertices strictly behind retaining-wall back faces and out of building footprints and pedestrian underpass corridors, and clip retaining walls against adjacent building envelopes so they never bury facades.
- **high** [oldtown] Sharp triangular grass, asphalt, and tiled terrain pyramids still burst straight through stone and concrete retaining walls, sidewalks, and building bases across steep Old Town streets. _(systemic, ×14)_ — Rue Dr-César-Roux (456.7, -856.2)
  image: reports/visual-qa/w11/oldtown/p105-rue-dr-cesar-roux-right.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-02-terrain-spikes-retaining-wall.png
  fix: Recess or clip DTM vertices strictly behind retaining-wall and foundation footprints across steep hills (Rue Dr-César-Roux, Place de la Riponne, Rue Louis-Auguste-Curtat, Avenue Alexandre-Vinet, Place du Tunnel, Rue Pierre-Viret).
- **high** [flon] Giant jagged stone-masonry and dark-grey terrain pyramids still erupt straight out of sidewalks, burying storefronts along Rue des Côtes-de-Montbenon (p097), swallowing a building corner on Avenue de Savoie (p123-right), jutting behind Passerelle du Flon (x21, p072-left), and forming five sharp shark-fin spikes plus bare concrete monoliths near Avenue Louis-Ruchonnet (x-w11-p156-canopy). _(systemic, ×10)_ — Rue des Côtes-de-Montbenon (-479.6, -751)
  image: reports/visual-qa/w11/flon/p097-rue-des-cotes-de-montbenon-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-06-sidewalk-pyramids.png
  fix: Depress raw heightfield vertices cleanly behind building footprints and sidewalk corridors along the Flon valley rim and Avenue de Savoie/Ruchonnet so unclipped terrain triangles cannot spike onto paved sidewalks or across façades.
- **high** [slopes] Bare terrain mounds and steep sloping sidewalks still bulge up to ~2 m into apartment ground-floor facades, burying basement/ground windows and slicing across entrance doors. _(systemic, ×6)_ — (unnamed — Montchoisi) (124.8, 224)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-07.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-10-terrain-in-facade.png
  fix: Flatten terrain heightfield vertices immediately adjacent to building plinths down to sidewalk/threshold elevation and suppress or raise ground-floor windows where external terrain exceeds sill height.
- **high** [flon] Although the Voie du Chariot pit now has a dark-grey floor and curved stairs, an unguarded ~10 m wide, ~4 m deep crater still gapes across the pedestrian plaza with sharp grey terrain spikes piercing its back retaining wall, a floating orange strip on the rim, and pedestrians clipping into its sloped edges. — Voie du Chariot (-408.5, -767)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-01-x24-p034-sinkhole-closeup.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-03-voie-du-chariot-pit.png
  fix: Flatten the heightfield dip at the Voie du Chariot / Place de l'Europe plaza (or if the sunken metro/parking court is intentional, remove the penetrating terrain spikes, add proper perimeter safety railings, clean stair landings, and keep pedestrian navmesh strictly on stairs/plaza level).
- **high** [flon] Massive dark-grey rocky terrain cliffs and jagged black-and-white saw-toothed retaining-wall slabs crash diagonally across narrow downhill staircases (p178), block the foot of Escaliers du Grand-Pont (p182), and erupt straight through a seated café customer and table outside Kony Bubble Tea (p074). _(systemic, ×3)_ — Escaliers du Grand-Pont / steep Grand-Pont footways (-255.9, -635.2)
  image: reports/visual-qa/w11/flon/p178-unnamed-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-05-stairs-terrain-crash.png
  fix: Carve steep hillslope terrain cleanly behind vertical alley walls and stair corridors around Grand-Pont (ways 706343959, Escaliers du Grand-Pont, and p074) and clip retaining-wall teeth clear of pedestrian stairs and outdoor café seating.
- **high** [slopes] Unwalled steep railway embankments along Quai Jurigoz and hillside slopes still render as smooth, bare pale-beige sand mounds instead of grass/shrub banks, dark gravel ballast, or stone retaining walls. _(systemic, ×3)_ — Quai Jurigoz (-20.3, 0.8)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-12.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-13-sand-embankment.png
  fix: Extend the stone retaining-wall or vegetated/gravel embankment coverage along the full length of Quai Jurigoz (p047, p091) and steep park footpaths (p127) so urban banks never render as bare pale sand.
- **high** [ouchy] Directly beside the Avenue de Rhodanie sidewalk at Bellerive, a jagged sunken terrain crater drops abruptly below the tiled plaza with stretched blurred grey-green cliffs and broken floating concrete stairs collapsing into the sinkhole. — Avenue de Rhodanie / Bellerive (-805, 665)
  image: reports/visual-qa/w11/ouchy/f01-p083-bellerive-pit.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-02.png
  fix: Fill or bridge the terrain depression at (-805, 665) flush with the Avenue de Rhodanie sidewalk and plaza deck, and anchor the plaza staircase onto continuous solid ground or a proper retaining wall.
- **high** [slopes] The Avenue d'Ouchy SBB railway underpass portal is obstructed by jagged grey terrain mounds heaving straight through the asphalt roadway, a solid grey concrete wall blocking almost the entire tunnel interior, a protruding thin deck lip, and huge concrete abutment pyramids spilling onto the street flanks. — Avenue d'Ouchy (-97.2, -103.3)
  image: reports/visual-qa/w11/slopes/custom/c03-p022-ouchy-underpass.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-03-ouchy-underpass-mounds.png
  fix: Carve a flat continuous underpass corridor through the SBB embankment along Avenue d'Ouchy, remove the interior blocking wall and overhanging deck sheet, recess abutment slopes behind vertical wing walls, and move the Closelet bus totem off the upper railway bridge deck.
- **high** [stfrancois] Place de la Louve still dead-ends into a blank dark-grey wall over a surging cobblestone terrain mound, with a huge white sign slab floating across the alley, a thin cream bar floating across upper-right windows, and an extruded stone retaining-wall wedge jutting out on the right. — Place de la Louve (-97.6, -819)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-08-c02-place-louve-wall-p005.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-07-place-louve-wall.png
  fix: Audit terrain heightfield, retaining wall, and building extrusions around Place de la Louve (-97.6, -819) to remove the blocking wall, stray floating white slab, upper floating bar, and cobblestone mound spike.
- **medium** [stfrancois] Although new framed street doors now sit much closer to sidewalk level, sloped streets and lawns still slice diagonally straight across lower ground-floor windows without stepped masonry plinths, and a few door frames still slightly overhang steep grades. _(systemic, ×8)_ — Rue Mathurin-Cordier (606.3, -797.9)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-15-p042-rue-mathurin-cordier-right.png
  fix: Generate stepped stone foundation plinths that raise or suppress ground-floor windows buried by sloped terrain, and extend door thresholds downward to meet sloped sidewalks cleanly.
- **medium** [gare] Green grass terrain still bleeds directly through the concrete paving of Place de la Gare (v03b, v13, v13b) and swallows paved park footpaths (p049, p051, p099). _(systemic, ×5)_ — Place de la Gare (-358, -358)
  image: reports/visual-qa/w11/gare/verify/v03b-m2-west-cu17b.png
  fix: Depress underlying terrain mesh vertices strictly below plaza and footpath surfaces across Place de la Gare and park walkways so grass never pokes through paving.
- **medium** [oldtown] A smeared pale-green terrain slope cuts across the Cathédrale terrace stair gap, and jagged floating stair treads protrude from steep asphalt/grass banks on Rue de la Barre and Rue Louis-Auguste-Curtat. _(systemic, ×4)_ — Place de la Cathédrale (terrace) (38, -898)
  image: reports/visual-qa/w11/oldtown/v18b-cathedrale-terrace-parapet-cam.png
  fix: Recess terrain cleanly behind the Cathédrale terrace stair gap and add side stringers/retaining curbs under outdoor staircases on steep banks.
- **medium** [oldtown] Large hospital campus plazas and slopes around Rue du Bugnon still render as vast barren pale-sand terrain with parked cars tilted on bare sand. _(systemic, ×3)_ — Unnamed footway near Rue du Bugnon (586, -1261.1)
  image: reports/visual-qa/w11/oldtown/v21a-bugnon-sand-chase.png
  fix: Classify hospital campus grounds around Rue du Bugnon as paved asphalt/stone plazas, level parking bays, or manicured lawns rather than raw sandy soil.
- **medium** [ouchy] Directly below the Beau-Rivage Palace, the formal lakefront garden remains a heavily blurred low-resolution aerial orthophoto smeared over lumpy terrain, and the octagonal drum beneath the copper dome is blank flat cream plaster. — Chemin de Beau-Rivage (-295, 670)
  image: reports/visual-qa/w11/ouchy/v13-w10-13-beaurivage-garden.png
  fix: Replace the blurred formal-garden orthophoto with modeled stone terrace walls, crisp gravel paths, and manicured lawn beds, and add pilasters or clerestory windows to the rotunda drum.

## hero-buildings

- **high** [flon] Multiple stops along the new Terrasse Jean-Monnet deck place the rider balanced on or outside the outer metal parapet railing overhanging a 15 m sheer drop, alongside a jagged concrete-lined roadside trench with a sideways hydrant (v-flon-w10-04), a diagonal asphalt ramp slicing lower storefronts (p054-left), and lower paths trapped under an open flat beige ceiling over underground trees (p047, p049, v-sec-p036). _(systemic, ×7)_ — Terrasse Jean-Monnet (-341.3, -829.8)
  image: reports/visual-qa/w11/flon/p050-terrasse-jean-monnet-chase.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-02-terrasse-railing.png
  fix: Shift the navigable Terrasse Jean-Monnet footway/pedestrian polyline cleanly inside the terrace parapet railings, fill the jagged concrete trench between the deck and Rue du Grand-Pont, separate the diagonal ramp from the lower arched façade, and enclose the underside cavern above p036/p047/p049 with solid architecture.
- **high** [flon] Pont Chauderon's Art Nouveau stone pylons remain bare blocky cream shafts next to a jagged stair junction, Grand-Pont's arches still use coarse dark rubble masonry instead of cut Vaudois molasse ashlar with radial voussoirs, and Chapelle de Guillaume Tell still renders as a yellow timber-sided shed. _(systemic, ×4)_ — Pont Chauderon / Grand-Pont / Esplanade de Montbenon (-792, -860)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-14-x16-pont-chauderon-clean.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-14-chauderon-pylons.png
  fix: Add Art Nouveau sculpted capitals/lamps and seal the stair join on Pont Chauderon's pylons, replace Grand-Pont's dark rubble with cut light-grey/buff ashlar blocks and radial voussoirs, and re-clad Chapelle de Guillaume Tell in warm freestone masonry.
- **high** [gare] Footways routed through Gare de Lausanne (p084, p089) pass inside the completely hollow, single-sided back-face-culled station building where floating window frames, dormer roofs, and reversed signage hang in mid-air against the blue sky, and the station's west wing has a rectangular sky-through hole beneath its hipped roof (p094). — Place de la Gare (-406, -316.4)
  image: reports/visual-qa/w11/gare/p089-unnamed-chase.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-02-gare-hollow-culled.png
  fix: Give Gare de Lausanne solid double-sided or interior concourse walls and ceilings along pedestrian passages (or exclude indoor concourse footways from exterior routing), and close the missing upper-wall polygon beneath the south-west hipped roof corner of the west wing (p094).
- **high** [oldtown] OSM footways still route the rider and pedestrians directly inside Palais de Rumine's enclosed stone courtyard/hall over lumpy dark mud/asphalt mounds and z-fighting cobblestones. — Palais de Rumine (footway 744363601) (-12.5, -1050.7)
  image: reports/visual-qa/w11/oldtown/p079-unnamed-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-11-rumine-footway-inside.png
  fix: Exclude or clip OSM indoor/courtyard footways passing inside the Palais de Rumine footprint (e.g. way 744363601) from road/spawn/NPC generation and keep an exterior collider around the palace.
- **high** [ouchy] A full-sized park tree still grows directly into the right-hand white marble colonnade of the Musée Olympique (v08), its entrance glass curtain wall renders as flat opaque matte navy panels (p057), and the Parc Olympique slope below (v08b) still shows a large blurred swirled bare orthophoto patch and jagged asphalt cutout. — Parc Olympique / Musée Olympique (-5, 610)
  image: reports/visual-qa/w11/ouchy/v08-w10-08-olympic-facade.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-12.png
  fix: Extend the Musée Olympique tree-exclusion footprint 3 m past the rightmost colonnade pillars, give the entrance curtain wall reflective glazing with subtle interior depth, and replace the blurred slope orthophoto with modeled grass lawns and terraced stone walls.
- **high** [oldtown] Along the new Terrasse Jean-Monnet deck, the footway/spawn places the rider floating 8 m in mid-air outside the metal railing over the street below (and clipping the railing beside a lumpy concrete trench at v02a). — Terrasse Jean-Monnet (-335.4, -826.9)
  image: reports/visual-qa/w11/oldtown/v15a-terrasse-jm-windows-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-03-terrasse-jm-floating-rider.png
  fix: Align the Terrasse Jean-Monnet deck collider and inset the OSM footway >= 1.5 m inside the railing parapet, and grade the adjacent eastern trench cleanly into the street.
- **high** [gare] The new MCBA museum still has a massive smooth featureless upper box overhanging its entire length, a gloomy windowless dark-grey concrete north facade lacking Barozzi Veiga's rhythmic pale brick fins and tall deep-set windows, and a broken diagonal beige triangle protruding from its south trackside facade. — Avenue William-Fraisse (-634.7, -430.7)
  image: reports/visual-qa/w11/gare/verify/v01-mcba-cu04.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-01-mcba-overhang-bunker.png
  fix: Remove the overhanging smooth upper block and protruding south diagonal triangle, unify the MCBA monolith in pale grey-beige brick, add vertical brick fins with tall deep-set windows along the north Plateforme 10 plaza facade and sawtooth roof skylights, and properly recess the historic arched locomotive-shed window gable on the south trackside wall.
- **high** [oldtown] Black fascia and blade signs reading 'TOUR DU BE...' (layer:signs signs-main, exact world box x=[68.12,68.38], y=[528.51,529.12], z=[-927.90,-926.41]) and a close-LOD modern glass storefront with clothing racks clip straight into the west face of Cathédrale de Lausanne's southwest tower bay (south of Portail Montfalcon), while the cathedral nave/aisle roofs stay bright flat orange. — Place de la Cathédrale (68.25, -927.15)
  image: reports/visual-qa/w11/oldtown/p123-place-de-la-cathedrale-left.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-06-cathedrale-tour-du-beffroi-sign.png
  fix: Exclude OSM POIs/signs (e.g. 'Tour du Beffroi') and procedural shopfronts intersecting the Cathédrale de Lausanne hero footprint around x=68.25, z=-927.15 (y≈528.8), and replace the cathedral's bright orange nave/aisle roofs with weathered dark grey-brown slate.
- **high** [oldtown] Dark grey/black horizontal striping still z-fights across the lower center treads of Palais de Rumine's front perron steps, both Vaud shields read 'LIBERTE ET ATRIE' (missing 'P'), and the left wing dome stays flat untextured orange. — Place de la Riponne (Palais de Rumine) (-52, -1056)
  image: reports/visual-qa/w11/oldtown/v10a-rumine-perron-steps.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-12-rumine-perron-zfighting.png
  fix: Offset the Palais de Rumine perron staircase cleanly above the Place de la Riponne plaza/terrain surface to eliminate step z-fighting, fix the Vaud shield text to 'LIBERTE ET PATRIE', and texture the left hipped roof dome with weathered slate/copper.
- **low** [flon] Terrasse Jean-Monnet still uses uniform beige stone paving and repetitive boxy concrete-and-green-cube planters rather than the real terrace's reddish-bituminous deck, wider timber-decked planter islands, and metallic parasols. — Terrasse Jean-Monnet (-334.7, -855.8)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-31-x22-terrasse-deck-top.png
  fix: Give Terrasse Jean-Monnet warm reddish-terracotta deck paving, wider timber-decked planted islands, and its signature tall metallic parasols.
- **low** [stfrancois] Minor hero-building seams remain on Place Saint-François: Église Saint-François still has a stepping red-tile side-chapel roof eave lip and a 1px bright vertical apse corner seam, and a small dark circular blotch sits on the lower-left west corner of Hôtel des Postes. — Place Saint-François (-52, -622)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-23-c15-church-stained-glass.png
  fix: Miter/weld the side-chapel roof eaves and apse corner vertices on Église Saint-François, and check the stray round AO/shadow decal on the NW corner of Hôtel des Postes.
- **low** [oldtown] Lady Justice atop Fontaine de la Justice and its red flower ring remain blocky geometric primitives, and a grey cobblestone wedge still pokes out at the downhill edge of the octagonal base. — Place de la Palud (-48.8, -843.3)
  image: reports/visual-qa/w11/oldtown/v24a-fountain-justice-cam.png
  fix: Replace Lady Justice with a sculpted detailed figure, soften the flower bed geometry, and embed the octagonal basin cleanly into the sloped cobblestones without a protruding flap.

## traffic

- **high** [oldtown] Parked cars still spawn sideways/tilted on steep grassy embankments and cobbled banks (Avenue Montagibert, Pont Bessières, Rue du Bugnon, top of Escaliers du Marché), while delivery vans remain boxy with pitch-black opaque windshields. _(systemic, ×7)_ — Avenue Montagibert (586.4, -1082.6)
  image: reports/visual-qa/w11/oldtown/v14a-montagibert-parked-suv-chase.png · crop: reports/visual-qa/w11/oldtown/crops/oldtown-w11-16-car-parked-on-hill.png
  fix: Reject steep terrain slopes and grass when placing parked cars (restrict strictly to flat paved parking bays), and give delivery vans glazed windows and cleaner wheel grounding.
- **high** [gare] Although moving traffic now yields cleanly to the cyclist, parked cars still sit completely up on pedestrian sidewalks (p071), diagonally perched on stepped cobblestone ramps (p030), and tilted on grassy slopes (p020). _(systemic, ×5)_ — Rue Beau-Séjour (110.6, -407.6)
  image: reports/visual-qa/w11/gare/p071-rue-beau-sejour-chase.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-12-beausejour-cars-on-sidewalk.png
  fix: Validate all parked-car spawn coordinates strictly inside carriageway parking bays (inset from the curb/gutter) and reject placements on sidewalks, stairs/ramps, or slopes steeper than 12%.
- **high** [ouchy] AI cars still drive directly across the pedestrian Espace Jacques-Rogge lakefront plaza beside the PubliBike dock (p107, p108-right), and a white cargo van cuts straight over the raised concrete traffic island and crosswalk at the Avenue du Général Guisan junction (v12). _(systemic, ×5)_ — Espace Jacques Rogge / Avenue du Général Guisan (-25.7, 760)
  image: reports/visual-qa/w11/ouchy/p107-espace-jacques-rogge-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-08.png
  fix: Exclude pedestrian plazas (including Espace Jacques Rogge) from vehicle routing graphs and constrain junction turning splines inside curbed drivable lanes clear of traffic islands.
- **high** [slopes] Turning traffic vehicles still drive diagonally straight across curbs and sidewalks on Avenue Juste-Olivier, tilt up steep curbs on Avenue de Jurigoz, clip into the Délices stair abutment, and in one free-cam stop a moving silver car still drove straight through the stationary rider. _(systemic, ×5)_ — Avenue Juste-Olivier (172.7, 6.8)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-06.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-11-car-across-sidewalk.png
  fix: Constrain traffic turning splines strictly inside carriageway polygons at acute/offset intersections (Avenue Juste-Olivier, Avenue de Jurigoz), keep parked/moving cars clear of the Délices stair abutment, and ensure AI vehicles brake before a stationary player bike from every approach direction.
- **high** [ouchy] A row of three parked cars sits completely on the green grass verge behind the raised curb along Avenue d'Ouchy (p014), and parked hatchbacks sit angled sideways across the curb apron on Chemin de la Métairie (p038). _(systemic, ×4)_ — Avenue d'Ouchy (-477.3, 542.3)
  image: reports/visual-qa/w11/ouchy/p014-avenue-d-ouchy-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-10.png
  fix: Reject any parked-car slot whose wheels or bounding box extend past the road curb onto grass verges, sidewalks, or sloped driveway aprons.
- **medium** [gare] Front car windshields still read as flat matte-opaque charcoal planes with zero cabin depth and oval side mirrors remain detached without mounting stalks. _(systemic, ×30)_ — Place de la Gare (-365, -344)
  image: reports/visual-qa/w11/gare/verify/v19-rider-cars-cu08.png
  fix: Apply glossy sky-reflecting tinted glass (matching the improved side windows) with subtle interior depth to front windshields and attach side-mirror stalks to the A-pillar/door.
- **medium** [slopes] While parked-car windshields now show subtle sky reflection, front grilles remain flat opaque matte-black rectangles and rear/oncoming windows still read flat and dark with no interior depth. _(systemic, ×30)_ — Avenue Edouard-Dapples (-521.2, -52.3)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-26.png
  fix: Add recessed horizontal slat/mesh texture to front car grilles and apply consistent glossy reflection plus subtle interior silhouette depth across windshields and rear windows.
- **medium** [ouchy] AI vehicles still exhibit flat unreflective dark-grey rear windshields, protruding glowing matte-red taillight bars, faceted C-pillar creases (v16), featureless blank cargo-van rears (v12, p077), and missing front license plates on several models (v17, v25). _(systemic, ×20)_ — Avenue Général Guisan (690.4, 855.2)
  image: reports/visual-qa/w11/ouchy/v16-w10-16-guisan-cars.png
  fix: Add environment reflection to rear glass, flush-fit multi-tone taillight lenses, clean up C-pillar mesh seams, add rear door detail to cargo vans, and mount front license plates consistently on all vehicle models.
- **medium** [flon] Moving and parked cars and vans still have completely opaque flat matte dark-grey/black windshields with zero sky reflection or interior depth, plus slightly detached side mirrors on several models. _(systemic, ×8)_ — Avenue Louis-Ruchonnet (-771.9, -591.1)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-18-p098-avenue-louis-ruchonnet-chase.png
  fix: Apply a glossy reflective tinted glass material (low roughness, subtle Fresnel sky reflection, dark interior silhouette) to vehicle windows and seat side-mirror stalks flush on the A-pillar/door.
- **medium** [stfrancois] While parked cars now stay cleanly off kerbs and grass verges, the station-wagon/minivan traffic vehicle model still has overly pinched, flat-backed boxy rear bodywork. _(systemic, ×4)_ — Avenue Benjamin-Constant (141, -553.2)
  image: reports/visual-qa/w11/stfrancois/p136-avenue-benjamin-constant-chase.png
  fix: Soften and widen the rear pillar, roof slope, and tailgate proportions of the station-wagon/minivan procedural car body.

## trees

- **high** [ouchy] Circular cast-iron tree grates still spawn on green grass medians, verges, and park lawns along Jetée d'Osches, Quai d'Ouchy (v25), Chemin de Roseneck (p015), Chemin de Montolivet (p031), Avenue de l'Élysée (p030-left), and park paths (p135-right, p140). _(systemic, ×8)_ — Jetée d'Osches (-634.7, 944.8)
  image: reports/visual-qa/w11/ouchy/p155-jetee-d-osches-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-06.png
  fix: Test the actual ground surface class (paved plaza/sidewalk vs grass/verge/median) at every tree base and suppress cast-iron tree grates whenever any part of the grate footprint touches grass.
- **high** [ouchy] Dense low conifer boughs hang directly across paved footpaths at head height, completely burying the cyclist (p134, p131, v04), while large tree trunks stand directly inside footpaths (p053, p002) and punch straight through a wooden shed roof on Chemin de Roseneck (p015). _(systemic, ×6)_ — Chemin de la Vuachère (523.8, 865.8)
  image: reports/visual-qa/w11/ouchy/p134-chemin-de-la-vuachere-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-04.png
  fix: Exclude tree trunks from footpath polygons and building footprints (with a 1.5 m buffer) and raise conifer lowest-branch clearance to at least 2.6 m whenever a tree is within 4 m of a footpath or cycleway.
- **high** [gare] A mature tree trunk still stands directly inside the asphalt intersection on Rue de la Grotte (v09b), another tree floats ~6 m up in mid-air sticking out of a 2nd-story wall on Chemin de Mornex (p009-right), a tree grows out of an asphalt courtyard on Avenue de Florimont (p147-left), and a tree canopy clips through the 'SUBWAY' sign on Rue du Petit-Chêne (p087-left). _(systemic, ×5)_ — Rue de la Grotte (-5.4, -509.3)
  image: reports/visual-qa/w11/gare/verify/v09b-trees-grotte-p020.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-13-grotte-tree-in-intersection.png
  fix: Reject tree placements overlapping intersection asphalt, building footprints (with facade clearance), and elevated terrain spikes so trunks never spawn inside lanes, shop signs, or mid-air on walls.
- **medium** [ouchy] Interior branch twigs in broadleaf leaf-card textures still show an unnatural bright purple/violet color (p165-left), while promenade plane tree trunks remain overly thick, untapered cylinders with blurry bark (v23-right). _(systemic, ×14)_ — Quai de Belgique (557.9, 1044.5)
  image: reports/visual-qa/w11/ouchy/p165-quai-de-belgique-left.png
  fix: Fix the purple/violet twig hue in the broadleaf foliage atlas to natural brown-grey wood and add realistic trunk taper, root flare, and higher-resolution bark textures.
- **medium** [oldtown] Close-up tree limbs still show straight spear-like tapered cones and sharp elbow kinks that occasionally clip directly into adjacent walls. _(systemic, ×8)_ — Unnamed footway near Chemin du Calvaire (442.3, -1268.5)
  image: reports/visual-qa/w11/oldtown/p029-unnamed-chase.png
  fix: Smooth multi-segment organic branch curves, prune branches intersecting nearby walls, and soften alpha cutouts on close-up foliage.
- **medium** [slopes] Circular metal tree grates still spawn directly on grass lawns and straddling cobblestone gutters, alongside oversized redwood-scale trunks on Chemin de Bellerive, bare leafless vertical pole trunks, and detached leaf tufts floating in the sky. _(systemic, ×8)_ — Avenue des Acacias (-187.6, 81)
  image: reports/visual-qa/w11/slopes/p051-avenue-des-acacias-right.png
  fix: Verify surface material strictly under each tree center (with a 0.8 m margin) before spawning a tree grate so grates never appear on grass or gutters, clamp residential trunk radii, ensure every trunk spawns a crown, and remove detached canopy leaf clusters.
- **medium** [gare] Circular metal tree grates still appear directly on green grass lawns and verges across multiple streets despite the round-3 paving-only rule. _(systemic, ×7)_ — Avenue Gabriel-de-Rumine (643.3, -209)
  image: reports/visual-qa/w11/gare/p141-avenue-gabriel-de-rumine-left.png
  fix: Verify surface classification at each tree's exact world position (not just proximity to a street) and suppress circular tree grates whenever the tree base falls on grass or unpaved ground.
- **medium** [flon] Five stretched vertical green leaf strips and a disembodied tree-trunk stump hang detached in mid-air in the sky on Avenue Jules-Gonin (p018-right), circular metal tree grates still appear on grass lawns at three spots (v-sec-p009-right, p124, p144-left), and Montbenon conifers remain flat horizontal disc stacks. _(systemic, ×6)_ — Avenue Jules-Gonin (-706.2, -787)
  image: reports/visual-qa/w11/flon/p018-avenue-jules-gonin-right.png
  fix: Eliminate detached canopy/trunk geometry on procedural trees, ensure circular metal tree grates are strictly suppressed on grass terrain polygons (including near traffic poles), and give Montbenon conifers organic branch volume.
- **medium** [slopes] Roadside bushes and hedges still expose dark charcoal solid inner core spheres through sparse leaf cards, and full-size trees still grow straight out of bare paved asphalt with no tree pits on Avenue Floréal and Chemin Vermont. _(systemic, ×6)_ — Chemin du Trabandan (691.8, -71)
  image: reports/visual-qa/w11/slopes/p036-chemin-du-trabandan-right.png
  fix: Replace or deeply mask the dark solid inner shrub core sphere with denser layered foliage cards, and exclude tree placement from paved asphalt carriageways and plazas lacking tree pits.
- **medium** [slopes] Low-hanging conifer and broadleaf tree branches completely engulf mapped park footpaths, filling the chase camera viewport with foliage and growing directly across the walkway. _(systemic, ×3)_ — (unnamed — Parc de Milan) (-802.2, -37.7)
  image: reports/visual-qa/w11/slopes/p003-unnamed-chase.png
  fix: Lift minimum tree-crown clearance to >= 3.2 m above mapped footways (and offset trunks >= 1.5 m clear of footpath edges, as also seen at p005-unnamed-chase.png).
- **medium** [stfrancois] Park tree trunks and conifer branches poke straight through vertical concrete retaining walls in Parc de Mon-Repos, and a dark solid inner core box still peeks through the top of the hedge on Rue Mathurin-Cordier. _(systemic, ×3)_ — Parc de Mon-Repos (unnamed footway) (672.8, -659.7)
  image: reports/visual-qa/w11/stfrancois/p060-unnamed-left.png
  fix: Offset tree and conifer instances clear of retaining-wall volumes in Parc de Mon-Repos (673, -660) and increase leaf-card coverage / shrink the inner hedge core on Rue Mathurin-Cordier.
- **medium** [flon] Dense low conifer branches still sweep directly across the rider and obstruct roughly half of the chase-camera view along Allée Ernest-Ansermet (and on the M1 footway at p006-unnamed-chase). — Allée Ernest-Ansermet (-469.2, -658.5)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-24-p072-allee-ernest-ansermet-chase.png
  fix: Raise lower canopy clearance on conifers adjacent to paths or apply gentle distance-fade to foliage intersecting the chase-camera sightline.
- **low** [gare] Roadside hedges still expose dark grey inner core blobs through sparse outer foliage cards. _(systemic, ×4)_ — Avenue de la Gare (64.2, -362.9)
  image: reports/visual-qa/w11/gare/verify/v21-hedges-p054.png
  fix: Increase outer leaf-card coverage and tint the inner hedge core deep shadowed foliage green so bare grey patches never show through.
- **low** [flon] The eye-level kerb camera clips inside a parked vehicle/fence at p147-right (creating a semi-transparent striped glare across the lower third), and stray green foliage tufts poke directly through a solid concrete building façade on Chemin de Préville (p163). — Avenue Louis-Ruchonnet / Chemin de Préville (-744.8, -574.3)
  image: reports/visual-qa/w11/flon/p147-avenue-louis-ruchonnet-right.png
  fix: Keep bushes/vines clear of exterior building wall faces on Chemin de Préville (p163) and offset kerb-view cameras slightly when parked vehicles occupy the curb.

## metro

- **high** [flon] Trams still run on surface tracks directly through the open Place de l'Europe pedestrian plaza alongside pedestrians, while the Interface Flon lift tower uses flat opaque red panels, the rooftop metro sign has a blank white back face, a rocky pit opens beside the tower lawn, and the adjacent low pavilion roof shows blurry green grass. — Place de l'Europe (-293.5, -786.8)
  image: reports/visual-qa/w11/flon/verify/x-w11-p055-plaza-hole.png · crop: reports/visual-qa/w11/flon/crops/flon-w11-13-europe-tram-tower.png
  fix: Move Lausanne-Flon M1/M2 tracks underground beneath Place de l'Europe, upgrade the Interface Flon tower red cladding to reflective/translucent red glass, finish the back of the metro sign, flatten the rocky dip beside the tower, and give the low pavilion a proper flat roof texture.
- **high** [gare] Place de la Gare's north plaza still has the lone single-pillar beige umbrella slab, sharp dark rectangular asphalt patch, orphaned blue 'k kiosk' sign on a bare pole with no kiosk, zero north-plaza tl bus shelters, and duplicate M2 entrances where the right red 'm' blade clips over its fascia lettering. — Place de la Gare (-414.1, -354.2)
  image: reports/visual-qa/w11/gare/verify/v08-place-gare-p063-left.png · crop: reports/visual-qa/w11/gare/crops/gare-w11-09-place-gare-plaza-defects.png
  fix: Replace the lone beige umbrella slab with authentic tl bus shelters and stop totems, remove the orphaned 'k kiosk' pole sign, deduplicate the M2 Lausanne-Gare entrance so one entrance sits cleanly without blade-sign overlap, and blend the rectangular asphalt patch into the plaza paving.
- **high** [slopes] Both open-air Metro M2 tracks crash into a solid grey terrain mound completely filling the south Délices tunnel portal mouth, while the portal's unlit pitch-black rectangular back box protrudes above ground directly beside the Chemin des Délices footpath. — Chemin des Délices (-445.2, 190.6)
  image: reports/visual-qa/w11/slopes/custom/c02b-p080-delices-black-box-north.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-02-delices-m2-portal-buried.png
  fix: Carve the terrain cutout cleanly down to track-bed elevation through the south Délices M2 tunnel portal mouth and sink/cap the portal back-box roof flush beneath the landscaped Promenade de la Ficelle ground level so no unlit black box sticks up beside the footpath.

## signs

- **high** [ouchy] The painted 'ZONE 30' road legend on Avenue Frédéric-César-de-La-Harpe reads upside-down in backwards word order and collides directly over the yellow bicycle-lane symbol, while on Chemin de la Métairie (v10) the oversized '30' still clips over the cobbled left gutter. _(systemic, ×2)_ — Avenue Frédéric-César-de-La-Harpe (-687.4, 699.6)
  image: reports/visual-qa/w11/ouchy/p077-avenue-frederic-cesar-de-la--chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-09.png
  fix: Fix 'ZONE 30' decal orientation and reading order along travel direction, clamp decal width inside lane/gutter margins, and offset legends clear of yellow bicycle-lane stencils.
- **high** [slopes] Yellow zebra pedestrian crossings fuse adjacent stripes into distorted oversized solid yellow blobs/wedges across the right lane. _(systemic, ×2)_ — Avenue d'Ouchy (-216.7, 21.7)
  image: reports/visual-qa/w11/slopes/p052-avenue-d-ouchy-chase.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-15-fused-zebra-stripes.png
  fix: Generate zebra crossing stripes as evenly spaced, non-overlapping quads perpendicular to the road centerline and clip stripe ends cleanly inside the carriageway curbs without pinching or merging adjacent quads.
- **medium** [flon] Shop fascia lettering (POMPES FUNÈBRES, Kony Bubble Tea Taïwan, FORBICI) still clips directly across black arch mullions, the yellow ENTREPÔT mural is still truncated by an adjacent corner (v-sec-x12), and Candies (p052, p185) still displays hanging clothing racks inside. _(systemic, ×5)_ — Place de l'Europe / Rue du Grand-Pont (-309.7, -716.6)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-25-p060-right.png
  fix: Mount fascia lettering on a clean transom band above arched frames, fit murals inside unobstructed façade spans, and filter clothing-rack interiors out of candy/food shops and dance studios.
- **medium** [slopes] Although the stencil word order is fixed to ZONE 30, yellow dashed bike lanes and blue parking lines still cut straight through white ZONE 30 stencils and overlap yellow bus-bay zig-zags. _(systemic, ×5)_ — Avenue de Cour (-796.8, 179.3)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-16.png
  fix: Clip bike-lane dashes and blue parking-bay lines cleanly against ZONE 30 stencil bounding boxes and bus-bay zig-zag envelopes.
- **medium** [stfrancois] Vertical rectangular roadside signs at the east end of Grand-Pont still render with broken placeholder faces—either a cream rounded rectangle with a thick kinked black bar or a completely blank solid black rectangle. _(systemic, ×3)_ — Rue du Grand-Pont (-140.1, -617.7)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-19-c06-grand-pont-grass.png
  fix: Audit street-sign texture atlas UVs at Grand-Pont and replace placeholder or backface-blank sign faces with proper Swiss VSS traffic sign graphics.
- **medium** [slopes] Pedestrian signal heads on Avenue de Montchoisi still face vehicle traffic instead of perpendicular across the yellow zebra crossing, and the white stop bar is still missing on the right approach lane. — Avenue de Montchoisi (124.9, 274.5)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-21.png
  fix: Rotate pedestrian signal heads 90 degrees so they face across the crosswalk and paint white stop bars across both approach lanes.
- **low** [ouchy] The blue 'P' icon texture on the side of the roadside parking meter at Quai d'Ouchy is still horizontally mirrored ('q'). _(systemic, ×1)_ — Quai d'Ouchy (379.8, 943)
  image: reports/visual-qa/w11/ouchy/v25-w10-25-parking-meter.png
  fix: Flip the horizontal UV mapping on the parking-meter side panel so the blue 'P' icon reads correctly.

## people

- **high** [ouchy] Despite improved facial detail, close-up pedestrians still have bulbous detached ball-joint shoulders and awkwardly seated caps/straps (p145), merge into two-headed overlapping figures on benches (v26) and paths (v27, p147), walk directly through the cyclist (v05-chase) and conifer trees (p150-right), and walk off Cap de Vaudaire toward the water (p159). _(systemic, ×18)_ — Quai de Belgique (248, 909.1)
  image: reports/visual-qa/w11/ouchy/p145-quai-de-belgique-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-07.png
  fix: Smooth shoulder-to-torso mesh transitions and fit caps/backpacks flush to head/shoulders, enforce single-seat bench occupancy and personal-space separation, and keep pedestrian agents away from trees, water edges, and the cyclist's lane.
- **high** [stfrancois] Pedestrians walking on the raised stone terrace along the west side of Hôtel des Postes sink knee- to waist-deep straight into the solid stone deck, the rider's rear tire sinks slightly into the paving, and a wall lantern on the same terrace sits buried at ankle height. _(systemic, ×3)_ — Place Saint-François (Hôtel des Postes west terrace) (-93.8, -563.7)
  image: reports/visual-qa/w11/stfrancois/p128-unnamed-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-09-poste-terrace-sunk-pedestrian.png
  fix: Have pedestrians, the bike height query, and wall-mounted lanterns sample the top surface of the Hôtel des Postes hero terrace deck (instead of the lower base terrain heightfield) along footway 414813230 near (-93.8, -563.7).
- **medium** [oldtown] Although pedestrians now have facial features and yield better on squares, their shoulders still show visible ball-joint seams with stiff straight arms, and pedestrians still walk into the rider in narrow covered passages. _(systemic, ×10)_ — Place de la Cathédrale (57.6, -924.9)
  image: reports/visual-qa/w11/oldtown/p123-place-de-la-cathedrale-chase.png
  fix: Blend shoulder/arm geometry seamlessly on pedestrian meshes, soften arm-swing poses, and enforce player-avoidance steering inside narrow alleys/passages.
- **medium** [stfrancois] Close-up pedestrians still show noticeable character-mesh defects: a foreground pedestrian holds both arms stiffly forward around nothing while his grey backpack floats ~10 cm behind his back, his skullcap hair leaves a sharp pale ring above a bald side head, and another close-up pedestrian on Grand-Pont has spiky jagged hair strips. _(systemic, ×5)_ — Passage Saint-François (-77.3, -682.9)
  image: reports/visual-qa/w11/stfrancois/p119-passage-saint-francois-chase.png
  fix: Seat pedestrian backpacks flush against the torso mesh, fix the empty raised-arm idle/walking animation pose, blend haircap borders smoothly onto the scalp, and smooth jagged hair card vertices.
- **medium** [flon] Although storefront and bus-shelter wall-clipping is fixed in x15 and x13, pedestrians still clip through wooden bench slats on Rue du Grand-Pont (p057), stand wedged inside bushes against a retaining wall (p174-left), and clip into stepped terrain cliffs and pit ramps (v-flon-w10-03, v-flon-w10-01). _(systemic, ×4)_ — Rue du Grand-Pont (-260.8, -793.4)
  image: reports/visual-qa/w11/flon/p057-rue-du-grand-pont-chase.png
  fix: Exclude benches, hedges/bushes, retaining-wall faces, and steep terrain drop-offs from pedestrian spawn and walk corridors, and align seated-NPC poses cleanly on bench seats.
- **medium** [gare] Pairs of pedestrians still occasionally clip directly through each other's torsos and legs on Plateforme 10 (v01b) and Place de la Gare (v03). _(systemic, ×3)_ — Plateforme 10 (-640, -455)
  image: reports/visual-qa/w11/gare/verify/v01b-mcba-north-facade.png
  fix: Enforce minimum pedestrian-to-pedestrian separation radius (~0.7 m) with lateral avoidance steering on wide plazas as well as sidewalks.

## grass

- **high** [stfrancois] The unintended bright-green oval turf strip still cuts straight across the cobblestone pedestrian plaza north of Église Saint-François beneath the rider's wheels, and sharp green grass triangles still poke through paved sidewalks and park footpaths on Avenue de Béthusy, Rue Mathurin-Cordier, and Parc de Mon-Repos. _(systemic, ×5)_ — Place Saint-François (-25.7, -645.6)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-10-p081-place-saint-francois-chase.png · crop: reports/visual-qa/w11/stfrancois/crops/stfrancois-w11-03-plaza-green-strip.png
  fix: Remove or mask the underlying grass/turf polygon at (-25.7, -645.6) on Place Saint-François and strictly clip terrain grass splats outside paved plazas, sidewalks, and park footpaths with an inward margin.
- **medium** [flon] Esplanade de Montbenon park paths still meet the lawn along a knife-sharp straight line with no granite edging or soil transition, while bright green grass bleeds directly across paved plazas and storefront thresholds at Place de l'Europe (p080) and Casino de Montbenon (p117). _(systemic, ×5)_ — Allée Ernest-Ansermet (-515.6, -663.8)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-22-p075-allee-ernest-ansermet-chase.png
  fix: Add low granite edging or feathered gravel borders along park paths on Montbenon and strictly mask grass colour and blades out of paved street and storefront polygons.
- **low** [ouchy] Park lawn borders meeting gravel plazas along Quai de Belgique still show coarse jagged polygonal zigzag edges (v27-left), stray rectangular strips of 3D grass tufts stick out of concrete on Place de la Navigation (p090-left), and a lumpy grey terrain mound bulges between buildings on Rue du Lac (p074). _(systemic, ×4)_ — Quai de Belgique (-352.4, 806.3)
  image: reports/visual-qa/w11/ouchy/v27-w10-27-lawn-border-left.png
  fix: Smooth or add low stone edging along lawn-to-gravel park borders, clip 3D grass tufts strictly inside grass polygons, and smooth the terrain mound on Rue du Lac.

## docks

- **high** [ouchy] At the semicircular lakeside quay tip south of Beau-Rivage (-340, 842), concrete steps glitch with sharp sawtooth polygons into the pale cream quay coping while a stray concrete stub pokes out over the lake, and at the tip of Cap de Vaudaire (p159) the asphalt promenade ends abruptly at a lumpy pale sandbar mound. — Quai de Belgique / Cap de Vaudaire (-340, 842)
  image: reports/visual-qa/w11/ouchy/f05-p098-quay-tip.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-11.png
  fix: Rebuild the Beau-Rivage quay-tip steps cleanly flush with the masonry coping, remove the stray protruding concrete stub, and cap the Cap de Vaudaire tip with continuous stone promenade paving and a lakeside balustrade.
- **medium** [ouchy] A row of green triangular terrain teeth still pokes through the concrete harbor basin wall near the CGN pier (v14-right), and an extra grey parapet block sits awkwardly atop the stone quay coping (v14b). _(systemic, ×3)_ — Débarcadère d'Ouchy (-521.7, 1001.4)
  image: reports/visual-qa/w11/ouchy/v14-w10-14-15-cgn-right.png
  fix: Recess terrain vertices cleanly behind harbor basin quay walls so grass triangles cannot poke through, and remove the duplicate grey parapet block on the Débarcadère wall.
- **low** [ouchy] Lakeside concrete parapet walls on Cap de Vaudaire (v26) and Quai de Belgique (p105) still end in abrupt stark rectangular blocks beside narrow bright-green verge strips, while outer Jetée d'Osches edges (v21) show jagged polygonal step teeth. _(systemic, ×3)_ — Cap de Vaudaire / Jetée d'Osches (-402.8, 998.1)
  image: reports/visual-qa/w11/ouchy/v26-w10-26-cap-vaudaire.png
  fix: Terminate lakeside parapet walls with tapered stone end piers flush with promenade paving and smooth the breakwater shoreline deck vertices.

## boats

- **high** [ouchy] Moored boats along Jetée d'Osches directly intersect and clip through neighboring boat hulls while sailboat forestays stab into the concrete quay wall (p155), and the offshore breakwater tip beyond Jetée d'Osches (v21) remains a smooth rounded pale-beige sandbar blob lacking rock armor or a harbor beacon. _(systemic, ×4)_ — Jetée d'Osches / Port d'Ouchy (-634.7, 944.8)
  image: reports/visual-qa/w11/ouchy/p155-jetee-d-osches-chase.png · crop: reports/visual-qa/w11/ouchy/crops/ouchy-w11-13.png
  fix: Enforce minimum boat-to-boat hull clearance and at least 1.5 m berth offset from concrete quay walls, and replace the smooth offshore breakwater mound with angular riprap stone armor and a harbor light.
- **medium** [ouchy] All arched saloon and wheelhouse windows along the CGN Belle Époque paddle steamer remain completely flat, opaque pitch-black voids with no sky reflection or warm interior depth. — Débarcadère d'Ouchy (-521.7, 1001.4)
  image: reports/visual-qa/w11/ouchy/v14-w10-14-15-cgn-right.png
  fix: Apply a low-roughness reflective glass material with subtle warm interior backing to the CGN paddle steamer's saloon and wheelhouse windows.

## rail

- **high** [slopes] SBB railway overhead catenary masts with brown insulators, a steel lattice truss gantry, and horizontal contact wires punch straight up through the Avenue Juste-Olivier road bridge deck directly into the traffic lane and across the rider and cars. — Avenue Juste-Olivier (149.1, 68.3)
  image: reports/visual-qa/w11/slopes/custom/c01-p045-juste-olivier-catenary.png · crop: reports/visual-qa/w11/slopes/crops/slopes-w11-01-juste-olivier-catenary.png
  fix: Suppress railway catenary poles and truss gantries inside road-bridge crossing envelopes and lower contact wires beneath the bridge deck underside clearance (also fix the triangular abutment seam ahead and railway retaining-wall pyramids on the left).

## props

- **medium** [flon] Duplicate white Lausanne-Flon bus totems still sit on the road edge and flush against the bus shelter (p056, x13), a bus totem stands inside the yellow zigzag bus lane at Place Bel-Air (p051-right), a traffic-light pole stands inside the crosswalk (x22), and parked bicycles sit on grass (p021). _(systemic, ×5)_ — Place de l'Europe (-225.4, -686.2)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-20-p056-place-de-l-europe-chase.png
  fix: Deduplicate nearby transit totems, exclude street furniture from carriageways, bus lanes, and crosswalk bounds, and restrict bicycle racks to paved sidewalks.
- **medium** [oldtown] Park benches still float with downhill legs hanging in mid-air above sloped pavements or sit half-buried on steep dark embankments. _(systemic, ×4)_ — Place de la Cathédrale / Escaliers du Marché (26.7, -874.5)
  image: reports/visual-qa/w11/oldtown/v19a-cathedrale-floating-bench-chase.png
  fix: Extend bench legs downward into sloped ground or add a small level stone plinth beneath benches placed on inclines, and exclude steep banks.
- **medium** [slopes] TL bus stop totems visibly lean ~8–15 degrees off-vertical on sloped sidewalks (Jurigoz, Métairie, Jardin botanique, Montchoisi), a roadside tree grows directly into the Métairie bus shelter roof, and shelter glass panels remain milky opaque. _(systemic, ×4)_ — Avenue de Jurigoz (179.1, 150.3)
  image: reports/visual-qa/w11/slopes/p093-avenue-de-jurigoz-left.png
  fix: Orient all TL bus stop totems strictly world-vertical regardless of terrain slope, enforce a tree-clearance radius around bus shelters, and replace milky shelter glass opacity with clear subtly reflective glazing.
- **medium** [stfrancois] Distant trolleybus overhead catenary wires still break up from sub-pixel thickness culling along Avenue Benjamin-Constant, leaving isolated hanger crossbars floating in the sky. _(systemic, ×4)_ — Avenue Benjamin-Constant (259.4, -555.4)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-22-p061-avenue-benjamin-constant-chase.png
  fix: Clamp catenary wire rendering to a minimum screen-space thickness with smooth distance fade so wires stay continuous between crossbars.
- **medium** [ouchy] Overhead trolleybus catenary span wires still terminate abruptly in mid-air without wall rosettes or poles on Avenue d'Ouchy (v20-right), a black metal fence still slices straight through a tree trunk at the CGN pier (v14-chase), and a curb slices across a painted yield triangle on Avenue de l'Élysée (v06-right). _(systemic, ×3)_ — Avenue d'Ouchy (-513.2, 778.1)
  image: reports/visual-qa/w11/ouchy/v20-w10-20-catenary-right.png
  fix: Anchor trolleybus catenary span wires to building wall rosettes or poles, clip fences around tree trunks, and keep road yield decals inside curb lines.
- **medium** [slopes] A black overhead trolleybus wire still terminates abruptly in empty mid-air against the blue sky above Avenue Charles Ferdinand Ramuz. — Avenue Charles Ferdinand Ramuz (529.7, 474.9)
  image: reports/visual-qa/w11/slopes/verify/v-slopes-w10-17.png
  fix: Cull dangling trolleybus span/pull-off wire segments that lack a valid pole or facade anchor endpoint.
- **low** [stfrancois] A few shop signs still slightly overlap first-floor window sills/shutters (LA DURÉE on Rue de Bourg, BG café on Rue Saint-François), and parked bicycles still clip slightly into one another on Passage Vincent-Perdonnet and Avenue du Tribunal-Fédéral. _(systemic, ×4)_ — Rue de Bourg (20.8, -656.1)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-24-p078-rue-de-bourg-right.png
  fix: Clamp shop sign height strictly inside the transom/lintel band below first-floor window sills, and add minimum lateral spacing between parked bike instances.

## rider-bike

- **medium** [gare] The bicycle's front tire sinks ~10-15% into the asphalt road surface on Place de la Gare when stopped. — Place de la Gare (-365, -344)
  image: reports/visual-qa/w11/gare/verify/v19-rider-cars-cu08.png
  fix: Align the bike's front-wheel contact height with the drawn road mesh elevation (accounting for road crown/slope) so neither tire sinks below the asphalt.
- **low** [oldtown] In side view the rider's pelvis still sits slightly forward of the rear sprung saddle tail, and in the stair-pushing animation the rider holds only the saddle without a hand on the handlebars. — Place de la Palud (-52, -846)
  image: reports/visual-qa/w11/oldtown/v25b-rider-closeup-side.png
  fix: Shift the rider's seated hip root back ~6–8 cm onto the sprung saddle center and place a hand on the handlebar grip/stem during stair-pushing.
- **low** [flon] While the rider's hands, wrists, sprung saddle, and tightened backpack strap look cleaner, a sharp angular kink at the elbow, a small gap inside the T-shirt sleeve cuff, and a jagged handlebar-stem joint remain visible at close range. — Esplanade du Flon (-501.1, -826)
  image: reports/visual-qa/w11/flon/verify/v-flon-w10-29-x18-rider-hands-closeup.png
  fix: Add a smoother intermediate elbow bend, close the sleeve-to-arm gap, and join the black quill stem seamlessly to the handlebar clamp.

## sky-light

- **medium** [oldtown] Sunlit pale plaster facades still blow out to glaring near-pure white, washing out upper window mullions and frames. _(systemic, ×8)_ — Place du Tunnel (104.2, -1265.7)
  image: reports/visual-qa/w11/oldtown/v16a-place-du-tunnel-blownout-right.png
  fix: Cap peak albedo on pale plaster/stone materials (<= 0.72) or soften the tone-mapping highlight shoulder.
- **low** [stfrancois] Sunlit pale concrete sidewalks on Rue Marterey and Parc de Mon-Repos still run slightly over-bright in direct sun, and while the rider's first-person hands and wrists are much improved, the forearms remain smooth and untextured. _(systemic, ×3)_ — Rue Marterey (378.5, -735.9)
  image: reports/visual-qa/w11/stfrancois/verify/v-stfrancois-w10-26-p031-rue-marterey-chase.png
  fix: Lower pale concrete sidewalk peak albedo slightly so sunlit paving keeps subtle surface grit, and add subtle shading/texture to first-person rider forearms.
