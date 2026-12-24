# Visual QA findings (w15)

Zones: flon (18), gare (19), oldtown (23), ouchy (22), slopes (19), stfrancois (23)

| owner | high | medium | low |
|---|---|---|---|
| buildings | 22 | 9 | 2 |
| terrain | 13 | 9 | 0 |
| walls | 11 | 5 | 1 |
| roads | 10 | 10 | 0 |
| hero-buildings | 4 | 3 | 0 |
| traffic | 2 | 0 | 1 |
| docks | 2 | 0 | 0 |
| trees | 1 | 1 | 1 |
| people | 1 | 0 | 1 |
| metro | 1 | 0 | 0 |
| props | 0 | 4 | 1 |
| sky-light | 0 | 1 | 2 |
| signs | 0 | 0 | 3 |
| grass | 0 | 0 | 2 |
| rider-bike | 0 | 0 | 1 |

## buildings

- **high** [flon] Paper-thin flat roof slabs still cantilever completely unsupported into mid-air, including ~5 m of the flat white roof slab at Rue du Grand-Pont south (v-flon-w13-05) and the wide grey slatted canopy along Chemin de Mornex pierced by a pale tree trunk (p054-right, v-flon-w13-05-mornex). _(systemic, ×3)_ — Rue du Grand-Pont / Chemin de Mornex (-169.2, -657)
  image: reports/visual-qa/w15/flon/verify/v-flon-w13-05.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-08-grand-pont-cantilever.png
  fix: Add grounded support columns under the left cantilever of the Rue du Grand-Pont south roof slab and either support or remove the floating Chemin de Mornex slatted canopy.
- **high** [gare] Paper-thin slatted canopies and roof-level awning slabs still float completely unsupported in mid-air, including the wide Chemin de Mornex slatted canopy pierced by a pale birch trunk (v-gare-w13-02), three cream roof-edge slabs cantilevering past a building corner into open sky (p063-right), and detached floating roof plates in the background of Avenue Georgette (p036). _(systemic, ×3)_ — Chemin de Mornex / Unnamed courtyard south of Rue du Simplon (-640, -548.3)
  image: reports/visual-qa/w15/gare/verify/v-gare-w13-02.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-05-mornex-floating-canopy.png
  fix: Add grounded support posts or remove unsupported roof-only canopies along Chemin de Mornex (moving the tree clear), and trim overhanging awning/roof slabs that project past building corners at p063-right and p036.
- **high** [slopes] The tall rounded church apse tower on Avenue de Montchoisi still renders as a completely blank, windowless concrete cylinder, alongside featureless grey concrete annex boxes on Avenue Édouard-Dapples and Avenue Fantaisie. _(systemic, ×3)_ — Avenue de Montchoisi / Avenue Édouard-Dapples / Avenue Fantaisie (301.8, 384.9)
  image: reports/visual-qa/w15/slopes/verify/v11-slopes-w13-11-monolith-left.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-10.png
  fix: Add arched clerestory windows, masonry cladding, and trim to civic/religious volumes such as the Montchoisi church apse and break up blank annex podiums.
- **high** [flon] A giant paper-thin flat tan roof slab cantilevers diagonally across concrete steps beside Rue des Côtes-de-Montbenon while a white car sinks up to its wheel arches in sloped asphalt behind the stepped wall, triangular grey terrain shark-fins rise along the lower storefront (p036-chase), and a sharp grey wall fin juts into the sky. — Rue des Côtes-de-Montbenon (-414.4, -728.3)
  image: reports/visual-qa/w15/flon/p036-rue-des-cotes-de-montbenon-left.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-04-montbenon-tan-slab.png
  fix: Trim the cantilevered tan slab and protruding upper grey wall fin along Rue des Côtes-de-Montbenon (p036), flatten the sidewalk terrain along the garage frontage, and snap the parked white car to the road surface.
- **high** [flon] The dark unlit Montbenon car park tunnel portal cuts straight across the lower half of two ground-floor windows with a vertical daylight gap beside its left wall, while the adjacent sunken concrete ramp pit (ex-montbenon-ramp) shows a green interior wall and a grey terrain pyramid mound beside a grass patch in bare concrete. — Chemin de Mornex (Montbenon car park) (-622, -552)
  image: reports/visual-qa/w15/flon/verify/ex-montbenon-carpark.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-06-montbenon-carpark-portal.png
  fix: Suppress facade windows intersecting the Montbenon car park portal frame, seal the jamb seam, add interior tunnel ceiling lights, and smooth the terrain hump and green interior wall at the adjacent concrete ramp pit.
- **high** [oldtown] Massive featureless stepped flat tan ceiling slabs (some with inverted white chimneys hanging underneath) still hover completely unsupported across the sky above open courtyards and streets. _(systemic, ×2)_ — Place Grand-Saint-Jean & Rue de la Tour (-197.7, -860.4)
  image: reports/visual-qa/w15/oldtown/p039-place-grand-saint-jean-right.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-02-courtyard-ceiling-slabs.png
  fix: Trim or cull oversized upper-level floor/roof underside slabs overhanging open courtyards and streets at Place Grand-Saint-Jean (-197.7, -860.4) and Rue de la Tour (-322.0, -1031.9).
- **high** [oldtown] Public footways still trap the rider atop a sharp peaked stone pyramid inside a dead-end enclosed courtyard shaft (whose side view clips underground into grass) and run a railed footbridge straight into a solid vertical green/concrete cliff wall. _(systemic, ×2)_ — Unnamed footways near Rue Saint-Martin & Rue Dr-Cesar-Roux (228.4, -931.4)
  image: reports/visual-qa/w15/oldtown/p048-unnamed-chase.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-06-courtyard-pyramid-trap.png
  fix: Exclude or re-route blocked interior courtyard footways around (228.4, -931.4) and open or terminate the footbridge cleanly instead of slamming into the cliff wall at (352.0, -1109.9).
- **high** [ouchy] A massive L-shaped roof wing still cantilevers ~15 m across mid-air out of the white villa on Chemin Edouard-Sandoz, slicing diagonally across its upper shuttered window with unsupported edges visible from both the street and park sides. — Chemin Edouard-Sandoz (268, 749)
  image: reports/visual-qa/w15/ouchy/verify/v04-ouchy-w13-04-floating-wing.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-03.png
  fix: Trim or drop the off-footprint cantilevered roof geometry where it extends out of the white villa and intersects the upper window.
- **high** [ouchy] Razor-sharp cantilevered triangular roof wedges protrude several metres into mid-air off the upper roof corners of apartment blocks along Avenue du Général-Guisan, while a lower-left window is sliced diagonally by a sloped white wall wedge. _(systemic, ×2)_ — Avenue du Général-Guisan (604.4, 848.4)
  image: reports/visual-qa/w15/ouchy/p063-avenue-du-general-guisan-left.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-12.png
  fix: Clamp or discard extreme pointed roof overhang triangles that extend outside building footprints and suppress partially clipped ground-floor windows.
- **high** [slopes] Mapped footpaths still route the cyclist straight onto unguarded elevated flat garage and building roof decks with sheer multi-metre drop-offs near Chemin de Beau-Rivage and east of Avenue des Alpes. _(systemic, ×2)_ — (unnamed — Chemin de Beau-Rivage / East of Avenue des Alpes) (-237.6, 486)
  image: reports/visual-qa/w15/slopes/verify/v06-slopes-w13-06-rooftop-p169.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-06.png
  fix: Add perimeter parapets/railings to walkable elevated garage decks or exclude rooftop ways from ground-level bike routing.
- **high** [stfrancois] A tall blank grey rectangular shaft still stands directly across the paved Parc de Mon-Repos roof-park footpath, flanked by exposed buried concrete wall lips slicing across the lawn. — Parc de Mon-Repos (unnamed footway) (529.3, -577)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-07-monrepos-box-cam.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-04-monrepos-shaft.png
  fix: Cull the protruding small-island shaft at (526.9, -566.3) from both render and collider meshes and recess buried perimeter wall tops beneath the park lawn.
- **high** [stfrancois] Open-sided black-framed glass shopfront vestibules protrude all the way across sidewalks to the curb, detached from recessed walls behind them and slicing straight across shop signs. _(systemic, ×2)_ — Rue Caroline & Rue Saint-Pierre (363.1, -781.6)
  image: reports/visual-qa/w15/stfrancois/p015-rue-caroline-right.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-07-caroline-vestibule.png
  fix: Snap shopfront glazed modules strictly flush against the actual recessed ground-floor facade plane on Rue Caroline (363.1, -781.6) and Rue Saint-Pierre (236.0, -598.5) instead of projecting out to the upper overhang line.
- **high** [stfrancois] Flat-topped grey retaining and underground car-park walls in Parc de Mon-Repos are plastered with residential windows and blue doors opening directly onto steep grassy lawns with open sky right above the door frame. _(systemic, ×2)_ — Parc de Mon-Repos (646.6, -685.4)
  image: reports/visual-qa/w15/stfrancois/p024-unnamed-left.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-10-monrepos-wall-door.png
  fix: Suppress residential window and door facades on subterranean parking/retaining walls facing Parc de Mon-Repos lawns around (646.6, -685.4) and (458.2, -621.7).
- **high** [flon] Allée Ernest-Ansermet still routes the cyclist nose-first into a dead-end building alcove against a ground-floor glazed window wall. — Allée Ernest-Ansermet (-669.6, -704.8)
  image: reports/visual-qa/w15/flon/verify/v-flon-w13-09.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-09-ansermet-dead-end.png
  fix: Reroute the Allée Ernest-Ansermet footway clearly outside the Montbenon building alcove footprint or open a passage cleanly through it.
- **high** [gare] A steeply tilted cobblestone ramp dead-ends against a blank grey building wall beneath a floating paper-thin tan soffit slab while a reddish-brown white-framed residential door is stamped straight over the middle of the adjacent VASANO storefront window with a pale concrete ramp slicing across its base. — Rue du Petit-Chêne (-359.2, -395.3)
  image: reports/visual-qa/w15/gare/p007-rue-du-petit-chene-chase.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-04-petit-chene-door-window.png
  fix: Remove the floating tan slab under the Rue du Petit-Chêne overhang, suppress residential doors over storefront glazing at VASANO, and blend the cobblestone ramp cleanly clear of the storefront base.
- **high** [gare] Two oversized boxy brown dormer towers jut awkwardly out of the ridge of a mint-green mansard roof above Boulevard de Grancy, with the left dormer cantilevering completely past the roofline as a hollow floating triangular wedge. — Boulevard de Grancy (-407.9, -158)
  image: reports/visual-qa/w15/gare/p060-boulevard-de-grancy-right.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-06-grancy-floating-dormer.png
  fix: Clamp procedural dormer placement strictly inside roof-slope bounds so dormers never sit above the ridge or cantilever past roof edges.
- **high** [oldtown] Right beside the fixed blue-tomato shopfront on Rue Saint-Laurent, a diagonally sliced trapezoidal facade fragment displays doubled arched windows beneath floating white scraps and two tall vertical dark-green poles shooting into the sky. — Rue Saint-Laurent (-318.5, -988.8)
  image: reports/visual-qa/w15/oldtown/verify/v-w13-07-stlaurent-right.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-03-stlaurent-torn-shard.png
  fix: Repair the corrupted diagonal LOD2 facade geometry and remove the stray floating scraps and vertical green poles at Rue Saint-Laurent (-318.5, -988.8).
- **high** [oldtown] Although Ancien Eveche now has full historic windows, the large gable-roofed church block on the west side of Place de la Riponne (Eglise de la Madeleine) still renders as a massive blank windowless raw concrete monolith. — Place de la Riponne (Eglise de la Madeleine) (-85.2, -1015.4)
  image: reports/visual-qa/w15/oldtown/p027-unnamed-left.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-08-madeleine-monolith.png
  fix: Apply historic church/stone fenestration and portal detailing to the Place de la Riponne west church footprint (Eglise de la Madeleine) instead of a blank concrete shell.
- **high** [ouchy] Although the brown fascia box is gone, ground-floor commercial shopfronts and red Veneta awnings on the Parc Olympique hillside building remain half-buried in a tall grassy turf embankment with no walkway. — Parc Olympique (unnamed park footpath) (19.2, 705.8)
  image: reports/visual-qa/w15/ouchy/verify/v09-ouchy-w13-09-buried-shopfront.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-07.png
  fix: Suppress commercial shopfronts and awnings on building sides fronting grass park embankments rather than a street or paved terrace at matching grade.
- **high** [slopes] In a sloped pedestrian passage through a building, the ceiling stays flat while the floor climbs steeply uphill, pinching vertical clearance below 0.3 m at the far end to seal the exit while an exterior shuttered window sits on the interior passage wall. — (unnamed — Grancy / Dapples passage) (-353.9, -100.4)
  image: reports/visual-qa/w15/slopes/p008-unnamed-chase.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-01.png
  fix: Slope passage ceiling soffits parallel to the path grade (or step the ceiling height above the highest floor elevation plus >= 2.5 m headroom) and suppress exterior windows along interior passage side walls.
- **high** [stfrancois] An enormous flat untextured tan ceiling slab still hangs completely unsupported across the open interior courtyard off Rue de Bourg, accompanied by bright sunlit light-leak strips along the shaded courtyard wall feet. — Rue de Bourg courtyard (221.3, -605.8)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-12-courtyard-left.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-06-courtyard-ceiling.png
  fix: Remove the elevated horizontal slab underside spanning the open courtyard near (221.3, -605.8) and seal ground contact along the shaded courtyard perimeter walls.
- **high** [stfrancois] A diagonal black-and-white phantom window strip slashes across the building corner behind Galbe beside a floating horizontal tan band and a warped stone corner bulge. — Rue du Lion-d'Or (130.8, -591.6)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-02-liondor-cam.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-11-liondor-phantom-strip.png
  fix: Remove the stray diagonal glazed strip and horizontal tan band behind the Galbe corner building near (120..132, -590..-604) on Rue du Lion-d'Or.
- **medium** [oldtown] Two blue awnings hang tilted and disconnected above a shopfront on Place de la Palud, and two grey awnings cantilever past a building corner into open air at Place de la Louve. _(systemic, ×2)_ — Place de la Palud & Place de la Louve (-131.7, -908.4)
  image: reports/visual-qa/w15/oldtown/p041-place-de-la-palud-chase.png
  fix: Keep awnings horizontal and clamped strictly within facade bounds on Place de la Palud (-131.7, -908.4) and Place de la Louve (-112.2, -827.8).
- **medium** [slopes] Two navy-blue shop awnings are mounted up at second-floor height on the blank side corner of the 'DR MÉD. AESCHBACH THOMAS' building on Avenue d'Ouchy, and a small brown wooden shed on Avenue de Cour carries an oversized bright-white chimney slab. _(systemic, ×2)_ — Avenue d'Ouchy / Avenue de Cour (-301, 149.4)
  image: reports/visual-qa/w15/slopes/p027-avenue-d-ouchy-left.png
  fix: Constrain shopfront awnings strictly to ground-floor glazed bays and scale chimney footprints proportionally to small shed roofs.
- **medium** [stfrancois] A tall black-framed glass shopfront module overlaps and bisects the lower halves of four first-floor residential windows on Rue Etraz, while across the street red awnings break into fragmented diagonal slivers. _(systemic, ×2)_ — Rue Etraz (378.4, -562.4)
  image: reports/visual-qa/w15/stfrancois/p033-rue-etraz-right.png
  fix: Clamp ground-floor shopfront module height strictly below the first-floor window sill line and align awning meshes continuously along the Rue Etraz facade at (378.4, -562.4).
- **medium** [stfrancois] A thin horizontal cream bar still floats detached across the upper-right windows at Place de la Louve, and a flat overhanging tan soffit slab sticks out with an open black vertical seam into the Rue du Rotillon alley. — Place de la Louve & Rue du Rotillon (-97.6, -819)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-17-place-louve.png
  fix: Cull the stray floating facade bar at Place de la Louve (-97.6, -819.0) and close the overhanging soffit seam at Rue du Rotillon (29.3, -694.0).
- **medium** [gare] Two oversized arched black-framed storefront windows are applied to a low one-story pink annex so their rounded tops clip right against and above the roofline. — Avenue de Florimont (357.8, -154.1)
  image: reports/visual-qa/w15/gare/p068-avenue-de-florimont-chase.png
  fix: Clamp ground-floor arched window height to stay cleanly below the roof parapet on single-story buildings and garages.
- **medium** [gare] A hairline blue-sky slit remains along the top front lintel seam of the Rue de la Grotte stone building passage, and thin vertical masonry side-wall fins protrude past the front facade jambs. — Rue de la Grotte (9, -523.2)
  image: reports/visual-qa/w15/gare/verify/v-gare-w13-03.png
  fix: Overlap the Rue de la Grotte passage ceiling slab cleanly behind the front lintel to close the hairline sky slit and trim the projecting side-wall fins flush with the facade.
- **medium** [oldtown] A protruding brown-framed cafe shopfront box sticks forward directly across existing ground-floor windows on Rue du Tunnel, slicing across the Delices des signage above it. _(systemic, ×1)_ — Rue du Tunnel (-9.9, -1227.7)
  image: reports/visual-qa/w15/oldtown/p006-rue-du-tunnel-right.png
  fix: Flush-mount OSM shopfront modules against building facades and suppress underlying generic ground-floor windows where a shopfront box is placed on Rue du Tunnel (-9.9, -1227.7).
- **medium** [oldtown] Passage de l'Hotel de Ville is still half-blocked at its exit by a blank dark-grey vertical wall directly ahead of the rider. — Passage de l'Hotel de Ville (-81.1, -845.3)
  image: reports/visual-qa/w15/oldtown/verify/cu-passage-hdv.png
  fix: Clear the protruding dark wall narrowing the Passage de l'Hotel de Ville exit at (-81.1, -845.3) so the full passage width opens onto Place de la Palud.
- **medium** [oldtown] A flat-topped grey concrete retaining or garage wall overlooking the hillside displays top-edge-clipped dark windows and a brown residential door opening onto a steep grass slope. _(systemic, ×1)_ — Unnamed hillside footway near Rue Dr-Cesar-Roux (369.8, -928.1)
  image: reports/visual-qa/w15/oldtown/p051-unnamed-left.png
  fix: Suppress residential doors and top-edge clipped windows on flat-topped hillside retaining/utility structures near (369.8, -928.1).
- **low** [oldtown] A faint vertical dashed dark seam still runs down the stucco facade boundary on Rue du Valentin, and a white door frame on Place de la Cathedrale encloses flat wall plaster instead of a door panel. _(systemic, ×2)_ — Rue du Valentin & Place de la Cathedrale (-179.8, -1044.6)
  image: reports/visual-qa/w15/oldtown/p030-rue-du-valentin-left.png
  fix: Clamp stucco UV borders to remove vertical dashed facade seams and ensure ground-floor door frames always render a door leaf.
- **low** [slopes] A bright white ground-floor shopfront near Boulevard de Grancy displays pale floating interior bars inside flat framing, and sunlit steep grass slopes along Avenue de Jurigoz wash out slightly bright. _(systemic, ×2)_ — (unnamed — Grancy) / Avenue de Jurigoz (-439.1, -135.2)
  image: reports/visual-qa/w15/slopes/p007-unnamed-chase.png
  fix: Give ground-floor glazed storefronts recessed interior backing and slightly lower sunlit hillside lawn albedo.

## terrain

- **high** [ouchy] Lumpy dark terrain swells straight over paved sidewalks along Chemin Auguste-Pidou, burying the lower third of residential entrance doors, while steep triangular terrain ramps bulge onto sidewalks on Chemin des Mouettes and Avenue de l'Élysée. _(systemic, ×5)_ — Chemin Auguste-Pidou / Chemin des Mouettes / Avenue de l'Élysée (-680.1, 527.2)
  image: reports/visual-qa/w15/ouchy/p004-chemin-auguste-pidou-chase.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-05.png
  fix: Grade terrain vertices strictly below sidewalk slab elevation and flush with building plinth thresholds along sloped streets.
- **high** [ouchy] Sharp dark-grey terrain triangles poke straight through paved tiled park footpaths and sidewalks, and sloped footpaths display jagged stepped edge cutouts. _(systemic, ×5)_ — Parc du Denantou / Parc Olympique / Avenue de l'Élysée (265, 793.4)
  image: reports/visual-qa/w15/ouchy/p030-unnamed-chase.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-13.png
  fix: Condition terrain triangles below footpath/sidewalk mesh elevation with clean positive vertical clearance and smooth mitered footpath boundaries.
- **high** [slopes] Steep grassy and dark-asphalt terrain mounds still bulge 1–2 m straight into ground-floor facades, burying garage and entrance doors in Montchoisi, the 'DR MÉD. AESCHBACH THOMAS' clinic storefront on Avenue d'Ouchy, and doors on Avenue C.-F.-Ramuz and Avenue de Jurigoz. _(systemic, ×5)_ — Montchoisi / Avenue d'Ouchy / Avenue C.-F.-Ramuz / Avenue de Jurigoz (124.8, 224)
  image: reports/visual-qa/w15/slopes/verify/v09-slopes-w13-09-facade-terrain.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-04.png
  fix: Flatten terrain vertices around building footprints to match ground-floor entrance and shopfront threshold elevations.
- **high** [gare] Large jagged rocky and grassy terrain wedges still erupt onto streets, sidewalks, and tunnel flanks, including a huge vertical rock-and-grass wedge cutting into Rue du Simplon (p049), a triangular grassy mound on the Avenue Georgette sidewalk with a pedestrian standing on its peak (p036), and ivy-covered pyramids flanking the Fraisse south portal (v-gare-w13-11-south). _(systemic, ×4)_ — Rue du Simplon / Avenue Georgette / Avenue William-Fraisse (-540, -265.1)
  image: reports/visual-qa/w15/gare/p049-rue-du-simplon-chase.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-03-simplon-terrain-wedge.png
  fix: Pull terrain vertices strictly behind building and retaining-wall faces on Rue du Simplon (p049), flatten the Avenue Georgette sidewalk mound (p036) and Promenade Derrière-Bourg stair edge (p016), and clip the Fraisse south portal flanking pyramids behind vertical wing walls.
- **high** [flon] A jagged rocky/mossy terrain pyramid erupts past the end of an ivy-covered retaining wall beside a warped zig-zag footpath, two abrupt unguarded concrete stair flights jut out of undulating pale concrete mounds, and a white SUV perches tilted diagonally across a background terrace, with other rocky/grassy wedges bursting beside sidewalks at Place de l'Europe (p030) and Avenue Louis-Ruchonnet (p051-left). _(systemic, ×3)_ — Unnamed Montbenon footway / Place de l'Europe / Avenue Louis-Ruchonnet (-727.3, -629.9)
  image: reports/visual-qa/w15/flon/p045-unnamed-chase.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-03-montbenon-footway-chaos.png
  fix: Pull steep embankment terrain strictly behind retaining-wall faces at p045, p030, and p051-left, blend the p045 stair flights smoothly into continuous footpaths, and level the background parking terrace.
- **high** [slopes] SBB railway embankment verges along Quai Jurigoz and residential hillside banks along Chemin du Treyblanc still render as smooth bare pale-beige sand mounds instead of grass/shrub slopes or ballast. _(systemic, ×3)_ — Quai Jurigoz / Chemin du Treyblanc (-20.3, 0.8)
  image: reports/visual-qa/w15/slopes/verify/v15-slopes-w13-15-jurigoz-sand.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-09.png
  fix: Exclude railway embankment verges and residential hillside banks from the bare pale-sand surface mask so they render with vegetation or dark gravel ballast.
- **high** [stfrancois] Two parallel grey concrete retaining ridges slash straight across the elevated Mon-Repos roof-park lawn and paved footpath, with triangular terrain holes poking through the paving and wavy lawn humps burying adjacent ground-floor windows. _(systemic, ×3)_ — Parc de Mon-Repos / Tribunal-Federal roof park (458.2, -621.7)
  image: reports/visual-qa/w15/stfrancois/p030-unnamed-chase.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-01-monrepos-ridges.png
  fix: Flatten the elevated roof-park plateau around (444..468, -615..-642), remove the protruding internal retaining ridge strips bisecting the lawn and footpath, and keep ground-floor windows above grade.
- **high** [oldtown] A massive ~55-degree rocky-grassy terrain cliff still surges straight across the paved footpath below Place de la Cathedrale directly against the rider's left leg. _(systemic, ×2)_ — Unnamed footway below Place de la Cathedrale (4.8, -888.8)
  image: reports/visual-qa/w15/oldtown/verify/v-w13-01-cobble-cliff-chase.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-07-cathedrale-cliff.png
  fix: Recess DTM terrain cleanly behind a proper retaining wall along the steep hillside footpath at (4.8, -888.8) and smooth the stair landing transition at (378.8, -1107.8).
- **high** [flon] A massive mossy rocky terrain cliff erupts directly over the right-hand metal railing and onto the elevated Passerelle du Grand-Pont footbridge deck, topped by a floating flat beige roof slab hovering above the cliff. — Passerelle du Grand-Pont (-286.3, -666.2)
  image: reports/visual-qa/w15/flon/verify/cu-passerelle-grand-pont.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-01-passerelle-cliff.png
  fix: Pull terrain vertices cleanly below and clear of the Passerelle du Grand-Pont deck and railing, and remove or properly seat the hovering beige roof slab above the right bank.
- **high** [flon] A steep dark asphalt-and-earth mound rises straight up against the yellow roadside cottage on Rue des Côtes-de-Montbenon, burying the lower half of its white door beneath an unsupported overhanging dark-green flat roof slab. — Rue des Côtes-de-Montbenon (-652.2, -811.9)
  image: reports/visual-qa/w15/flon/p008-rue-des-cotes-de-montbenon-chase.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-10-montbenon-mound-door.png
  fix: Level the terrain skirt beside the yellow cottage on Rue des Côtes-de-Montbenon clear of its doorway and add posts or trim the thin overhanging canopy.
- **high** [oldtown] A smeared green grassy terrain bulge and steep cobblestone pit still spill straight across the stone parapet opening on the Place de la Cathedrale terrace. — Place de la Cathedrale (terrace) (57.7, -926.4)
  image: reports/visual-qa/w15/oldtown/verify/v-w13-12-cathedrale-right.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-09-cathedrale-terrace-pit.png
  fix: Recess terrain cleanly behind the Place de la Cathedrale terrace retaining wall and stair opening near (57.7, -926.4).
- **high** [ouchy] A deep jagged V-shaped terrain crater plunges abruptly beside Chemin de la Métairie in front of the beige apartment building, showing stretched green-grey cliff sides and a tree growing out of the pit floor. — Chemin de la Métairie (630.3, 578.3)
  image: reports/visual-qa/w15/ouchy/verify/v06-ouchy-w13-06-metairie-trench.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-04.png
  fix: Enclose this recessed lightwell/garage cutout with vertical retaining walls or fill the DEM depression flush with the adjacent embankment.
- **high** [slopes] The rectangular pedestrian passage cutout beneath a concrete terrace off Chemin de Beau-Rivage remains plugged inside its mouth by a jagged grey terrain pyramid, with a thin vertical daylight slit at the left inner corner and no guardrails on the 3 m terrace drop-off. — (unnamed — Chemin de Beau-Rivage) (-200.2, 431.7)
  image: reports/visual-qa/w15/slopes/verify/v04-slopes-w13-04-passage-terrain.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-03.png
  fix: Carve terrain vertices down to landing elevation throughout the passage corridor, seal the left corner seam, and add perimeter guardrails along the elevated terrace edge.
- **medium** [ouchy] Large hillside park slopes in Parc Olympique render as bare dark cracked asphalt or pale concrete smears with patchy grass decals, and the Avenue du Denantou service road ends as a blunt curb-less ribbon over dark asphalt terrain with a white gap under a garage door. _(systemic, ×4)_ — Parc Olympique / Avenue du Denantou (-86.8, 569.4)
  image: reports/visual-qa/w15/ouchy/p015-unnamed-chase.png
  fix: Restrict dark asphalt terrain shading to mapped paved surfaces so park hillsides stay vegetated grass/soil, and close the gap under the Avenue du Denantou garage door.
- **medium** [slopes] Lumpy dark-grey terrain mounds swell over residential sidewalks along Chemin Antoine-de-Chandieu, grass bleeds across the Avenue Beauregard sidewalk, and a sharp beige sidewalk triangle pokes up beside the Parc de Milan stairs. _(systemic, ×4)_ — Chemin Antoine-de-Chandieu / Avenue Beauregard / Parc de Milan (491.5, 220.2)
  image: reports/visual-qa/w15/slopes/p048-chemin-antoine-de-chandieu-chase.png
  fix: Condition terrain below sidewalk slab elevation along sloped residential streets and smooth stepped sidewalk-to-stair transitions.
- **medium** [slopes] Broad bare pale-grey terrain smears with patchy green grass borders remain across the covered Délices park promenade and beside residential footpaths on Chemin Antoine-de-Chandieu. _(systemic, ×3)_ — Chemin des Délices / Chemin Antoine-de-Chandieu (-445.2, 190.6)
  image: reports/visual-qa/w15/slopes/verify/v02-slopes-w13-02-delices-m2.png
  fix: Replace bare pale-grey terrain patches along park promenades with crisp gravel/paved paths and continuous grass lawns.
- **medium** [stfrancois] Lumpy smooth dark-asphalt mounds swell steeply along building bases in narrow cobblestone alleys, paired with an undulating beige soffit slab along the curved right facade. _(systemic, ×3)_ — Rue Pepinet / Rue Saint-Francois (-136.2, -682.7)
  image: reports/visual-qa/w15/stfrancois/p001-unnamed-chase.png
  fix: Level terrain borders cleanly against building walls along narrow cobblestone alleys near (-136.2, -682.7) and (-12.9, -722.2) instead of letting sloped asphalt ramps swell up the wall foot.
- **medium** [gare] A steeply tilted tiled walkway runs straight into a grey building wall cutting off the bottom of a ground-floor door beside an unguarded drop on the right, while uneven grey terrain also partially buries a lower doorway at p063-right. — Unnamed footway above Avenue de la Gare (22.6, -418.8)
  image: reports/visual-qa/w15/gare/p014-unnamed-chase.png
  fix: Level footpath aprons flush with building door thresholds and add a parapet along the sheer right-hand drop at p014.
- **medium** [oldtown] A green grass triangle punches straight through the paved concrete footpath directly beneath the rider beside an unrailed steep hillside dropoff, and faint green tint bleeds onto the paved Rue du Bugnon sidewalk. _(systemic, ×2)_ — Unnamed hillside footway & Rue du Bugnon (377.3, -1182.7)
  image: reports/visual-qa/w15/oldtown/p014-unnamed-chase.png
  fix: Offset footpath paving cleanly above underlying grass terrain at (377.3, -1182.7) and mask green lawn tint off the Rue du Bugnon sidewalk at (516.0, -1118.9).
- **medium** [stfrancois] Green lawn tinting still bleeds lightly across paved sidewalks along Avenue du Tribunal-Federal and the far-right shopfront edge of Place Saint-Francois. _(systemic, ×2)_ — Avenue du Tribunal-Federal & Place Saint-Francois (317.5, -594.4)
  image: reports/visual-qa/w15/stfrancois/p034-avenue-du-tribunal-federal-chase.png
  fix: Extend sidewalk masking so green orthophoto/grass tint does not spill onto paved sidewalks along Avenue du Tribunal-Federal and Place Saint-Francois.
- **medium** [oldtown] Above Pont Charles-Bessieres, a raw featureless white wall borders a sharp dark triangular asphalt patch cutting through the paving while a smooth ground slope buries the lower half of a historic pink house doorway on the right. — Unnamed plaza above Pont Charles-Bessieres (193.2, -843.8)
  image: reports/visual-qa/w15/oldtown/p047-unnamed-chase.png
  fix: Texture and cap the concrete wall at (193.2, -843.8), remove the sharp dark paving wedge, and grade the ground level cleanly to the pink house doorway threshold.
- **medium** [ouchy] The Vuachère stream ditch beside the Quai d'Ouchy promenade renders as a dry jagged V-shaped terrain trench with stretched dark-grey and green cliff triangles. — Quai d'Ouchy (Vuachère channel) (596.3, 1005.5)
  image: reports/visual-qa/w15/ouchy/p066-quai-d-ouchy-chase.png
  fix: Model smooth masonry channel walls and a shallow stream water surface along the Vuachère ditch beside Quai d'Ouchy.

## walls

- **high** [slopes] Massive ~5 m tall faceted green-grass terrain pyramids still burst straight through the concrete retaining wall onto Avenue des Alpes, with smaller green terrain/ivy wedges protruding at wall ends in Parc de Milan and on Avenue Beauregard. _(systemic, ×4)_ — Avenue des Alpes / Parc de Milan / Avenue Beauregard (452.6, 21.4)
  image: reports/visual-qa/w15/slopes/p020-avenue-des-alpes-chase.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-02.png
  fix: Recess terrain heightfield vertices strictly behind retaining-wall front faces and ends down to road/sidewalk foot elevation on Avenue des Alpes, Parc de Milan, and Avenue Beauregard.
- **high** [stfrancois] Footway teleports still balance the rider on a sheer ~10 m unrailed dropoff overlooking lower apartment windows in Parc de Mon-Repos, trap the rider inside a narrow grassy trench behind Hotel des Postes, and run along an unrailed terrace beside a raw featureless white wall near Pont Charles-Bessieres. _(systemic, ×3)_ — Parc de Mon-Repos / Hotel des Postes / Pont Charles-Bessieres footways (554.8, -693.7)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-08-dropoff-chase.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-05-unrailed-dropoff.png
  fix: Inset terrace footways away from sheer dropoffs and add proper railings/parapets around (554.8, -693.7) and (132.1, -793.4), and resolve or exclude the sunken grassy trench behind Hotel des Postes at (-2.1, -550.9).
- **high** [flon] Montbenon footways still trap the cyclist inside a 0.8 m-wide sheer vertical canyon between a blank building wall and a moss-covered cliff forcing the chase camera straight down (p055), or perch the cyclist directly atop a narrow concrete parapet wall overlooking a sheer drop (v-flon-w13-07). — Unnamed footways (Montbenon) (-584.1, -562.7)
  image: reports/visual-qa/w15/flon/p055-unnamed-chase.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-02-montbenon-canyon.png
  fix: Reroute or drop blocked subterranean/canyon Montbenon footway segments at p055 and snap the v-flon-w13-07 footpath onto the paved promenade clear of the parapet wall top.
- **high** [gare] Freestanding low mottled-stone wall blocks still cut across the flat Place de la Gare plaza directly in front of the Interdiscount and Salt storefronts. — Place de la Gare (-433.8, -364.6)
  image: reports/visual-qa/w15/gare/verify/v-gare-w13-07.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-07-plaza-stone-wall.png
  fix: Drop stray freestanding barrier wall blocks on the flat Place de la Gare north plaza in front of Interdiscount and Salt.
- **high** [oldtown] Footway teleports still spawn the rider and bicycle clipping straight through the outer stone parapet wall of Esplanade du Chateau above a sheer drop and impaled straight across the concrete parapet and black railing of Terrasse Jean-Monnet. _(systemic, ×2)_ — Esplanade du Chateau & Terrasse Jean-Monnet (99.2, -1149.5)
  image: reports/visual-qa/w15/oldtown/p009-esplanade-du-chateau-chase.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-01-esplanade-parapet-clip.png
  fix: Inset terrace footway centerlines and spawn points >= 1.5 m inside parapet walls and railings along Esplanade du Chateau (99.2, -1149.5) and Terrasse Jean-Monnet (-342.3, -863.7).
- **high** [stfrancois] Beside the new M2 Bessieres entrance below Pont Charles-Bessieres, warped sloping concrete stair wedges clip a passing pedestrian while a three-step stair stub dead-ends straight into the stone bridge abutment wall. — Pont Charles-Bessieres (M2 Bessieres entrance) (224, -725.4)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-04-bessieres-cliff.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-08-bessieres-stairs.png
  fix: Rebuild the stair and landing transitions flanking the M2 Bessieres entrance at (224.0, -725.4) so both sides connect cleanly to valid walkways without dead-ending into the bridge abutment or clipping pedestrians.
- **high** [flon] Beneath the concrete bridge deck near Pont Chauderon, the concrete bridge pier terminates abruptly on a steep grass ridge beside a sharp triangular sky/void hole, while a flight of concrete stairs climbs straight into the grassy underside of the bridge with no landing or railing. — Unnamed footway under Pont Chauderon (-883.1, -888.3)
  image: reports/visual-qa/w15/flon/p000-unnamed-chase.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-05-chauderon-pier-gap.png
  fix: Extend the concrete bridge pier deeply into solid ground, seal the triangular terrain void hole behind it, and align the hillside stair flight cleanly with handrails clear of the bridge soffit.
- **high** [flon] At the Vigie pedestrian underpass on Rue de la Vigie, a large black rectangular slab juts diagonally out of the bright grassy hillside directly above the open white stair railings, while a white SUV sits right against the stair railing and jagged white bridge-arch strips jut out under Pont Chauderon in the background. — Rue de la Vigie (Vigie underpass) (-747, -824)
  image: reports/visual-qa/w15/flon/verify/ex-vigie-stairs.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-07-vigie-black-shard.png
  fix: Remove or bury the stray black tilted slab protruding from the grassy slope above the Vigie underpass stairs, keep vehicles clear of the stair mouth, and trim the protruding white arch strips under Pont Chauderon.
- **high** [flon] At the sunken Voie du Chariot stairwell, bright green grassy and rocky terrain coats the vertical concrete pit walls while warped uneven asphalt rims slope around the open steps as pedestrians walk along the lip. — Voie du Chariot (-408.5, -767)
  image: reports/visual-qa/w15/flon/verify/cu-voie-chariot-stairwell.png · crop: reports/visual-qa/w15/flon/crops/flon-w15-11-chariot-stairwell-grass.png
  fix: Keep terrain strictly outside the Voie du Chariot sunken stairwell walls, flatten the surrounding asphalt rim, and add continuous safety railings around the open pit.
- **high** [gare] Inside the Avenue William-Fraisse underpass, a glaring bright white void strip runs down the entire floor seam beside the dividing wall separating the carriageway and pedestrian passage, while a hairline sky slit runs atop the south portal and cars cut sideways across the south mouth. — Avenue William-Fraisse (tunnel) (-548, -352)
  image: reports/visual-qa/w15/gare/verify/cu-fraisse-ped-passage.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-01-fraisse-floor-gap.png
  fix: Seal the floor-to-wall seam along the Fraisse tunnel dividing wall so void light cannot bleed through, close the hairline sky crack above the south portal parapet, and align traffic paths straight through the south mouth.
- **high** [oldtown] A large raw trapezoidal grey concrete block still sits perched directly on top of the stepped ashlar stone retaining wall along Rue du Bugnon. — Rue du Bugnon (546, -1234.5)
  image: reports/visual-qa/w15/oldtown/verify/v-w13-14-bugnon-wall-right.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-10-bugnon-wall-block.png
  fix: Deduplicate or merge the overlapping concrete and stepped ashlar retaining walls on Rue du Bugnon near (546.0, -1234.5).
- **medium** [flon] Steep roadside terrace edges and stepped retaining walls lack guardrails above sheer drops along Avenue Louis-Ruchonnet (p048-right, p053), Esplanade de Montbenon (p044), and the Montbenon overlook (v-flon-w13-07-sawtooth). _(systemic, ×4)_ — Avenue Louis-Ruchonnet / Esplanade de Montbenon (-801.1, -610)
  image: reports/visual-qa/w15/flon/p048-avenue-louis-ruchonnet-right.png
  fix: Add continuous safety railings along steep retaining-wall drops and terrace edges on Avenue Louis-Ruchonnet and Montbenon.
- **medium** [gare] Undulating triangular grass terrain mounds warp the tiled park footpath into a crooked zig-zag beside a concrete retaining wall that ends abruptly in the middle of the grassy slope. — Avenue Mon-Repos / Parc de Mon-Repos (619.3, -464.9)
  image: reports/visual-qa/w15/gare/p027-avenue-mon-repos-right.png
  fix: Smooth the terrain mesh along Parc de Mon-Repos footpaths and taper or remove abrupt standalone retaining-wall stubs in grass banks (also p053).
- **medium** [oldtown] A thin jagged light-grey horizontal seam strip runs continuously across the middle face of the dark concrete retaining wall bordering Place de la Riponne. — Place de la Riponne (-85.2, -1015.4)
  image: reports/visual-qa/w15/oldtown/p027-unnamed-left.png
  fix: Eliminate the stray horizontal overlapping strip/seam cutting across the Place de la Riponne retaining wall face.
- **medium** [slopes] Close-up ivy-clad retaining walls in Parc de Milan and Rue de l'Église-Anglaise display a coarse repeating texture of large faceted green triangles instead of organic foliage. _(systemic, ×2)_ — Parc de Milan / Rue de l'Église-Anglaise (-711.3, -72.2)
  image: reports/visual-qa/w15/slopes/p003-unnamed-left.png
  fix: Increase tiling scale and replace the coarse geometric green-triangle ivy texture on retaining walls with finer photographed leaf detail.
- **medium** [slopes] At the otherwise fixed Avenue d'Ouchy SBB underpass, the white Closelet bus totem still sits atop the upper rail bridge deck, a thin rough gravel strip overhangs below the bridge girder, and cobblestone gutters plus a yellow bus zig-zag cross the road in front of the mouth. — Avenue d'Ouchy (SBB underpass) (-97.2, -103.3)
  image: reports/visual-qa/w15/slopes/verify/v01b-slopes-w13-01-ouchy-wide.png
  fix: Snap the Closelet bus totem to the street-level sidewalk rather than the upper rail deck, trim the overhanging gravel lip under the bridge girder, and clean up gutter/zig-zag markings at the tunnel threshold.
- **low** [stfrancois] The ivy-covered retaining wall beside Avenue du Tribunal-Federal uses a coarse repeating pattern of large sharp green triangles that looks synthetic up close. _(systemic, ×2)_ — Avenue du Tribunal-Federal (Parc de Mon-Repos wall) (421.4, -607.3)
  image: reports/visual-qa/w15/stfrancois/p031-unnamed-chase.png
  fix: Replace or increase texture frequency and colour variation on the retaining-wall ivy shader so individual leaves are realistically scaled.

## roads

- **high** [ouchy] Mapped footpaths still run straight into closed exterior doors and solid walls at Débarcadère d'Ouchy and north of Beau-Rivage, while black metal railings clip into doorways beside hillside footpaths. _(systemic, ×4)_ — Débarcadère d'Ouchy / North of Beau-Rivage (-503.9, 1032.3)
  image: reports/visual-qa/w15/ouchy/verify/v10-ouchy-w13-10-debarcadere-wall.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-06.png
  fix: Clip or offset OSM footway centerlines at least 1 m clear of building footprints and exterior doors, and clip metal railings clear of doorway openings.
- **high** [slopes] Wide concrete staircases still slice diagonally across mapped footpaths in Parc de Milan, while the Chemin des Délices hillside steps twist crookedly with floating treads, a hanging concrete underside wedge, and a bridge railing curving upward into mid-air. _(systemic, ×3)_ — Parc de Milan / Chemin des Délices (-861.2, -28.3)
  image: reports/visual-qa/w15/slopes/verify/v08-slopes-w13-08-milan-stairs.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-05.png
  fix: Align staircase widths and orientations to connecting footpaths with solid cheek walls/stringers, and clamp bridge abutment handrails to the deck grade.
- **high** [slopes] Hillside park footpaths in Parc de Milan are almost completely swallowed by green grass terrain, breaking into isolated dark-grey oval asphalt puddles along the steep slope. _(systemic, ×3)_ — (unnamed — Parc de Milan) (-766.6, -113.8)
  image: reports/visual-qa/w15/slopes/p002-unnamed-chase.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-08.png
  fix: Keep hillside footpath mesh ribbons cleanly above conditioned terrain triangles with a continuous graded cross-section so grass never swallows the path.
- **high** [oldtown] A sharp ~1 m buckled concrete ridge crests straight across the roadway and yellow crosswalk in front of the Place de la Riponne car-park tunnel mouth, warping the painted stripes and dropping pedestrians into a trench beside the wall. — Place de la Riponne (-99.3, -1051.2)
  image: reports/visual-qa/w15/oldtown/verify/v-w13-04-riponne-crosswalk.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-05-riponne-crosswalk-ridge.png
  fix: Smooth the Place de la Riponne carriageway and crosswalk height transitions around (-99.3, -1051.2) where the surface meets the car-park tunnel apron.
- **high** [ouchy] Oversized white 'ZONE 30' and '30' road stencils still render upside-down along the lane on Rue du Liseron and Chemin de la Métairie, crowding the cobbled gutters. _(systemic, ×2)_ — Rue du Liseron / Chemin de la Métairie (-531.5, 662.4)
  image: reports/visual-qa/w15/ouchy/verify/v14-ouchy-w13-14-liseron-zone30.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-09.png
  fix: Orient 'ZONE 30' / '30' pavement legends upright for approaching traffic and scale them to fit cleanly inside narrow lanes.
- **high** [slopes] Mapped tiled footpaths still run under building overhangs and dead-end straight into solid grey exterior walls off Chemin de Beau-Rivage and Avenue de Cour, where a thin brown bar also floats horizontally across a green door frame. _(systemic, ×2)_ — (unnamed — Chemin de Beau-Rivage / Avenue de Cour) (-227.5, 448.1)
  image: reports/visual-qa/w15/slopes/p057-unnamed-chase.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-07.png
  fix: Clip or reroute mapped footpaths clear of solid non-passage building walls and remove the floating horizontal wall bar in v07b.
- **high** [slopes] An oversized 13-bar yellow zebra crossing still runs down an empty parking-lot apron straight toward a wooden shed, and a yellow dashed bike lane cuts directly across the yellow bus-bay zig-zag at the Dapples stop. _(systemic, ×2)_ — (unnamed — Ouchy / Jordils parking lot) / Avenue F.-C.-de-La-Harpe (-376.7, 487)
  image: reports/visual-qa/w15/slopes/verify/v03-slopes-w13-03-zebra-overlap.png · crop: reports/visual-qa/w15/slopes/crops/slopes-w15-11.png
  fix: Clamp crosswalk bar counts and suppress spurious crossings in parking aprons, and clip dashed bike lanes cleanly outside yellow bus-bay zig-zags.
- **high** [oldtown] A wide paved sidewalk slab swells ~1.5 m upward in front of BOOKS BOOKS BOOKS on Rue du Valentin, burying the lower half of the shopfront windows while lifting clear off the cobblestone gutter to leave a dark gap underneath. — Rue du Valentin (-179.8, -1044.6)
  image: reports/visual-qa/w15/oldtown/p030-rue-du-valentin-right.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-04-valentin-sidewalk-wave.png
  fix: Grade the Rue du Valentin sidewalk cleanly flush with the carriageway gutter and shopfront thresholds around (-179.8, -1044.6).
- **high** [ouchy] AI cars still drive directly across the pale concrete pedestrian Espace Jacques-Rogge plaza behind the PubliBike station with no distinct asphalt carriageway or stone curbs. — Espace Jacques Rogge / Quai d'Ouchy (-25.7, 760)
  image: reports/visual-qa/w15/ouchy/verify/v12-ouchy-w13-12-jacques-rogge.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-08.png
  fix: Layer Quai d'Ouchy carriageway above the Espace Jacques-Rogge pedestrian polygon with distinct asphalt paving and curbs.
- **high** [stfrancois] A steep cobblestone terrain hump swells across Rue du Rotillon directly beneath the rider, cutting straight into a horizontal concrete footbridge deck whose slab pokes out into mid-air while opening a deep cavernous void underneath on the left. — Rue du Rotillon (74.1, -704.6)
  image: reports/visual-qa/w15/stfrancois/p007-rue-du-rotillon-chase.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-02-rotillon-bridge-hump.png
  fix: Grade Rue du Rotillon cleanly at its surveyed elevation beneath or flush with the intersecting footbridge at (74.1, -704.6) so the road neither humps into the bridge deck nor exposes a hollow void beneath it.
- **medium** [gare] A large dark semicircular asphalt road endcap cuts abruptly across the cobblestone Plateforme 10 plaza in front of MCBA, with similar abrupt paving-seam overlaps and asphalt steps at p014, p038, p061, and p069. _(systemic, ×5)_ — Avenue William-Fraisse / Plateforme 10 (-716, -458.1)
  image: reports/visual-qa/w15/gare/p002-avenue-william-fraisse-chase.png
  fix: Match road-endcap material to surrounding plaza cobblestones at Plateforme 10 and trim abrupt overlapping paving polygons at p038, p061, and p069.
- **medium** [ouchy] Dark-grey road and footway ribbons overlaid onto pale concrete waterfront plazas still terminate in sharp blunt edges and diagonal seams across Quai de la Nautique, Place de la Navigation, and Débarcadère d'Ouchy. _(systemic, ×5)_ — Quai de la Nautique / Place de la Navigation / Débarcadère d'Ouchy (-895.4, 728.9)
  image: reports/visual-qa/w15/ouchy/p049-quai-de-la-nautique-chase.png
  fix: Blend or suppress overlaid dark footway/road ribbons where they cross already-paved concrete waterfront plazas.
- **medium** [ouchy] White roadside parking-bay lines on Quai de Belgique sit directly on smooth bright-green grass, and 3D grass tufts sprout straight out of paved asphalt on Chemin de Beau-Rivage and cracked park asphalt. _(systemic, ×3)_ — Quai de Belgique / Chemin de Beau-Rivage / Parc Olympique (-148.2, 760.8)
  image: reports/visual-qa/w15/ouchy/p037-quai-de-belgique-chase.png
  fix: Paint paved asphalt inside roadside parking bays and suppress 3D grass blade instances on paved road and asphalt surfaces.
- **medium** [stfrancois] Jagged dark asphalt triangles z-fight straight through the tiled footpath beside Avenue du Tribunal-Federal, while a sharp dark asphalt rectangle and stepped concrete wedge cut awkwardly across cobblestone Rue du Rotillon. _(systemic, ×3)_ — Avenue du Tribunal-Federal & Rue du Rotillon (421.4, -607.3)
  image: reports/visual-qa/w15/stfrancois/p031-unnamed-chase.png
  fix: Offset or clip footpath paving cleanly above underlying asphalt/terrain triangles along (421.4, -607.3) and blend surface transitions cleanly on Rue du Rotillon (29.3, -694.0).
- **medium** [stfrancois] Painted ZONE 30 markings still straddle the dashed white lane divider on Avenue du Tribunal-Federal, while the yellow bus-bay zig-zag climbs across the cobblestone gutter on Place Benjamin-Constant. _(systemic, ×3)_ — Avenue du Tribunal-Federal & Place Benjamin-Constant (317.5, -594.4)
  image: reports/visual-qa/w15/stfrancois/p034-avenue-du-tribunal-federal-chase.png
  fix: Center ZONE 30 lane stencils within a single travel lane on Avenue du Tribunal-Federal (317.5, -594.4) and keep yellow bus-bay zig-zags inside the asphalt carriageway on Place Benjamin-Constant (287.3, -582.4).
- **medium** [flon] A grey diagonal asphalt polygon cuts holes straight through the yellow zebra crosswalk bars on Avenue Louis-Ruchonnet (p047), and a solid white centerline stub intrudes into the Place de l'Europe crosswalk (p030-chase). _(systemic, ×2)_ — Avenue Louis-Ruchonnet / Place de l'Europe (-768.9, -589.2)
  image: reports/visual-qa/w15/flon/p047-avenue-louis-ruchonnet-chase.png
  fix: Raise zebra crosswalk decals cleanly above overlapping junction polygons on Avenue Louis-Ruchonnet and clip centreline stubs cleanly outside Place de l'Europe zebra bars.
- **medium** [flon] On Pont Chauderon, the west sidewalk renders with a fine corrugated diagonal moiré pattern (p003-left) and the south approach curved sidewalk still uses the high-frequency concentric fan cobble texture (p002). — Pont Chauderon (-785.1, -870.2)
  image: reports/visual-qa/w15/flon/p003-pont-chauderon-left.png
  fix: Apply the same clean granite-slab paving used on the east Pont Chauderon sidewalk (p003-right) to the west sidewalk and curved approach.
- **medium** [slopes] The lower street beside the Chemin des Délices overpass ends abruptly at a sharp black shadow step behind a parked white sedan, and the light concrete carriageway on Avenue Henri-Warnery ends with sharp blunt edges over dark asphalt. _(systemic, ×2)_ — Chemin des Délices / Avenue Henri-Warnery (-400, 10)
  image: reports/visual-qa/w15/slopes/verify/v08b-slopes-w13-08-delices-stairs.png
  fix: Stitch road segment elevation continuously under the Chemin des Délices overpass and feather carriageway-to-plaza material boundaries.
- **medium** [flon] The upper section of Rue du Petit-Chêne still renders as smooth dark asphalt flanked by plain walls rather than cobblestones and historic pedestrian shopfronts. — Rue du Petit-Chêne (-236.7, -550.6)
  image: reports/visual-qa/w15/flon/p058-rue-du-petit-chene-chase.png
  fix: Apply cobblestone pedestrian paving and historic ground-floor shopfronts along upper Rue du Petit-Chêne.
- **medium** [ouchy] At the new Bellerive pedestrian underpass stairwell, horizontal white metal railing bars span directly across the top entrance of the steps, and an orphan raised square concrete block sits on the adjacent sidewalk. — Avenue de Rhodanie / Bellerive (-805, 665)
  image: reports/visual-qa/w15/ouchy/verify/v07-ouchy-w13-07-bellerive-pit.png
  fix: Leave the top step entry open in the underpass handrail perimeter and remove the stray square concrete block beside the stairwell.

## hero-buildings

- **high** [oldtown] Stepped dark-grey ground wedges z-fight straight through the lower treads of Palais de Rumine's grand front perron staircase, while green grass patches bleed across its paved stone colonnade floor beside a rocky mound blocking the colonnade exit. — Place de la Riponne (Palais de Rumine) (-68, -1070)
  image: reports/visual-qa/w15/oldtown/verify/cu-rumine-wide.png · crop: reports/visual-qa/w15/oldtown/crops/oldtown-w15-11-rumine-stairs-zfight.png
  fix: Recess plaza terrain cleanly beneath Palais de Rumine's front perron stair mesh, mask grass off the paved colonnade floor at (-33.2, -1021.0), and clear the rocky mound at the colonnade exit.
- **high** [gare] A navigable footway routed inside the Gare de Lausanne footprint traps the cyclist in a narrow, windowless stone corridor sealed shut by solid blank stone walls at both ends with a vertical daylight slit in the upper corner. — Unnamed footway (Gare de Lausanne) (-399.2, -315)
  image: reports/visual-qa/w15/gare/p046-unnamed-chase.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-02-gare-dead-end-corridor.png
  fix: Open both ends of the station pedestrian passage cleanly through the Gare de Lausanne masonry shell (or exclude interior station concourse paths from outdoor street routing).
- **high** [stfrancois] A whole row of bright arched-window-shaped shafts of sunlight with mullion shadows pours straight through the solid Hotel des Postes building onto the shaded asphalt of Place Saint-Francois. — Place Saint-Francois (-46, -586)
  image: reports/visual-qa/w15/stfrancois/verify/cu-stfrancois-stairs-3.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-03-postes-sunbeams.png
  fix: Give Hotel des Postes an opaque shadow-casting interior core or opaque window backing so sunlight from behind the building cannot shine through its ground-floor windows onto the shaded north street.
- **high** [stfrancois] Teleporting onto the Hotel des Postes south terrace footway spawns the rider and bicycle hovering half off the raised stone terrace ledge. — Place Saint-Francois (Hotel des Postes terrace) (-89.5, -578)
  image: reports/visual-qa/w15/stfrancois/verify/v-w13-03-terrace-chase.png · crop: reports/visual-qa/w15/stfrancois/crops/stfrancois-w15-09-terrace-hover.png
  fix: Inset the terrace footway centerline and spawn points around (-89.5, -578.0) onto the flat top of the stone terrace or down on the lower plaza.
- **medium** [stfrancois] A thin vertical sky-blue seam slit still opens along an upper stone corner joint of Eglise Saint-Francois, paired with tiny bright light-leak specks at the shaded apse base and flat brown side blocks hanging below the side portal canopy. — Place Saint-Francois (Eglise Saint-Francois) (-22, -600)
  image: reports/visual-qa/w15/stfrancois/verify/cu-stfrancois-underpass-2.png
  fix: Weld the stone corner seam on Eglise Saint-Francois, seal the tiny apse base light-leak gap, and refine the flat brown side blocks beneath the side portal canopy.
- **medium** [ouchy] Musée Olympique's side glazing still renders as a flat opaque dark-grey matte rectangle, and the manor chimneys on Avenue de l'Élysée appear as oversized blank white vertical slabs. — Parc Olympique / Avenue de l'Élysée (-36.7, 585.2)
  image: reports/visual-qa/w15/ouchy/p016-unnamed-chase.png
  fix: Give Musée Olympique's side window low-roughness reflective glazing and slim/detail the oversized white roof chimney blocks on Avenue de l'Élysée.
- **medium** [oldtown] The hipped roof dome on the left wing of Palais de Rumine still renders in flat untextured bright orange instead of weathered slate or tile. — Place de la Riponne (Palais de Rumine) (-68, -1070)
  image: reports/visual-qa/w15/oldtown/verify/cu-rumine-wide.png
  fix: Apply a weathered textured slate or tile roof material to the left wing dome of Palais de Rumine matching the updated Cathedral roofs.

## traffic

- **high** [gare] A parked silver station wagon sinks halfway into the sloped asphalt and sidewalk kerb beside Avenue d'Ouchy north of the tunnel, while nearby on Avenue d'Ouchy a large green bush grows straight across the paved road shoulder. — Avenue d'Ouchy (-51, -238)
  image: reports/visual-qa/w15/gare/verify/cu-ouchy-tunnel-south.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-09-ouchy-sunk-car.png
  fix: Snap parked vehicles cleanly to the local carriageway elevation and pitch on sloped streets like Avenue d'Ouchy, and exclude shrubs from paved road shoulders (cu-ouchy-tunnel-inside).
- **high** [ouchy] Parked vehicles clip directly into neighboring cars bumper-to-fender and side-by-side in the Chemin de Roseneck parking lot beside an oversized yellow zebra crossing leading straight into a blank wall. _(systemic, ×2)_ — Chemin de Roseneck (-385.8, 514.1)
  image: reports/visual-qa/w15/ouchy/p009-chemin-de-roseneck-left.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-10.png
  fix: Enforce strict non-overlapping OBB checks when populating parking-lot vehicles and verify crosswalk placement on parking aisles.
- **low** [ouchy] Close-up parked cars still show flat polygonal side panels and blocky wheel arches, and one parked grey hatchback on Chemin Edouard-Sandoz has its lower wheels sunk into the asphalt. _(systemic, ×2)_ — Quai d'Ouchy / Chemin Edouard-Sandoz (67.6, 820.4)
  image: reports/visual-qa/w15/ouchy/p057-quai-d-ouchy-right.png
  fix: Smooth vehicle body normals/wheel-arch geometry and seat parked car tires cleanly at road elevation.

## docks

- **high** [ouchy] Raised stone quay coping slabs along Quai de la Nautique still sit ~0.4 m above the footpath ground elevation, swallowing the cyclist up to the knees/chainring and sinking pedestrians thigh-deep beside a jagged sunken central breakwater gully. _(systemic, ×3)_ — Quai de la Nautique (-835.3, 924.4)
  image: reports/visual-qa/w15/ouchy/verify/v01-ouchy-w13-01-nautique-sunk.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-01.png
  fix: Level the Quai de la Nautique jetty deck and collision/pedestrian elevation flush with the stone coping slabs so no central gully or raised step remains.
- **high** [ouchy] OSM lakeside pier footway 68906789 inside the Ouchy harbor basin still has no pier deck rendered beneath it, dropping the cyclist straight into open Lake Geneva water surrounded by bright concentric ripple rings. — Débarcadère d'Ouchy (OSM footway 68906789) (-576.2, 985.8)
  image: reports/visual-qa/w15/ouchy/verify/v02-ouchy-w13-02-lake-footway.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-02.png
  fix: Render a pier/pontoon deck above water level along OSM footway 68906789 or exclude unbuilt water-overhanging pier ways from the rideable network.

## trees

- **high** [ouchy] A tall pale tree trunk still pierces straight through the green roof eaves of the wooden shed on Chemin de Roseneck, while other tree trunks stand directly in gravel park footpaths and paved lanes. _(systemic, ×4)_ — Chemin de Roseneck / Parc du Denantou / Chemin de Beau-Rivage (-406.1, 508.6)
  image: reports/visual-qa/w15/ouchy/verify/v16-ouchy-w13-16-roseneck-shed.png · crop: reports/visual-qa/w15/ouchy/crops/ouchy-w15-11.png
  fix: Expand tree-exclusion masks at least 1 m beyond building/shed roof eaves and keep trunks at least 1.5 m clear of footpath and road centerlines.
- **medium** [gare] A mature tree trunk grows out of bare asphalt right against and clipping into the front valance of the 'THE KEBAB GARDEN' awning, while other street trees stand directly in bare asphalt without tree pits or right against railings (p003-right, p015-right). _(systemic, ×3)_ — Unnamed street south of Rue du Simplon / Avenue Louis-Ruchonnet (-204.9, -156.9)
  image: reports/visual-qa/w15/gare/p063-unnamed-left.png
  fix: Enforce minimum clearance between street trees and shopfront awnings/canopies and place tree grates where trunks sit in paved sidewalks.
- **low** [ouchy] Clipped roadside hedges still show dark solid ovoid blobs behind sparse outer leaf cards, and one tall slender tree near Musée Olympique renders as a bare vertical pole with a tiny top tuft and floating horizontal twigs. _(systemic, ×3)_ — Chemin de Beau-Rivage / Parc Olympique (-310.9, 659.3)
  image: reports/visual-qa/w15/ouchy/p039-chemin-de-beau-rivage-chase.png
  fix: Increase outer leaf-card coverage and texture hedge cores with mottled foliage depth, and check the slender tree crown preset in Parc Olympique.

## people

- **high** [gare] Pedestrians still occasionally clip directly into the cyclist's arm and bicycle on Place de la Gare (p047) or overlap straight through each other on Avenue de la Gare sidewalks (v-gare-w13-13). _(systemic, ×2)_ — Place de la Gare / Avenue de la Gare (-441.7, -349)
  image: reports/visual-qa/w15/gare/p047-unnamed-chase.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-10-pedestrian-bike-clip.png
  fix: Enforce minimum lateral separation around the player bicycle and between passing pedestrians on busy plazas and sidewalks.
- **low** [flon] Two pedestrians briefly overlap mid-stride on Esplanade du Flon (p013), and recessed glass-storefront ceiling lights show slight stippled aliasing at close kerb range (p012-left). — Voie du Chariot / Esplanade du Flon (-526.6, -805.8)
  image: reports/visual-qa/w15/flon/p013-voie-du-chariot-chase.png
  fix: Increase lateral separation between passing pedestrians on wide plazas and smooth specular ceiling-light anti-aliasing in storefront shaders.

## metro

- **high** [gare] Above the M2 Lausanne-Gare entrance on Place de la Gare, a black cantilevered canopy frame slices horizontally straight across the McDonald's golden-arches sign while the stairwell metal handrail cuts across the vertical 'Lausanne-Gare' metro totem lettering. — Place de la Gare (M2 Lausanne-Gare) (-344.6, -370.3)
  image: reports/visual-qa/w15/gare/verify/v-gare-w13-06.png · crop: reports/visual-qa/w15/gare/crops/gare-w15-08-m2-sign-clip.png
  fix: Raise or offset the M2 entrance canopy bar clear of the McDonald's fascia sign and shift the vertical M2 totem clear of the stairwell handrail.

## props

- **medium** [gare] A trolleybus guy-wire beneath the newly windowed Avenue de la Gare skybridge still terminates abruptly in mid-air, and overhead wires over Place de la Gare form an awkward floating angular loop (v-gare-w13-07). — Avenue de la Gare / Place de la Gare (-155.1, -328.5)
  image: reports/visual-qa/w15/gare/verify/v-gare-w13-13.png
  fix: Anchor or prune unattached trolleybus guy-wire ends along Avenue de la Gare and smooth the overhead wire geometry over Place de la Gare.
- **medium** [flon] An overhead trolleybus wire terminates abruptly in mid-air with an unattached T-bracket directly in front of a building facade on Avenue Louis-Ruchonnet. — Avenue Louis-Ruchonnet (-875.2, -667.6)
  image: reports/visual-qa/w15/flon/p051-avenue-louis-ruchonnet-left.png
  fix: Anchor trolleybus span wires cleanly to facade brackets or poles so wire ends never dangle in open air.
- **medium** [oldtown] A traffic-signal pole passes straight through the front roof overhang and Place du Nord header sign of the glass bus shelter on Placette du Tunnel. — Placette du Tunnel (255.7, -1237.5)
  image: reports/visual-qa/w15/oldtown/p012-placette-du-tunnel-left.png
  fix: Enforce minimum clearance between bus shelters and traffic-signal poles so poles are offset cleanly clear of shelter canopies at Placette du Tunnel.
- **medium** [stfrancois] A cylindrical grey street trash bin on the right side of Place Saint-Francois floats ~25 cm above the cobblestones with its shadow detached beneath it. — Place Saint-Francois (-64.6, -631.2)
  image: reports/visual-qa/w15/stfrancois/p043-place-saint-francois-chase.png
  fix: Seat street trash bins flush on the surveyed plaza ground height at Place Saint-Francois.
- **low** [ouchy] Decorative shrubs stand directly on paved sidewalks blocking pedestrian space on Rue du Liseron and Avenue de l'Élysée, and a roadside yield sign pokes out of a hedge at the intersection near Avenue du Général-Guisan. _(systemic, ×3)_ — Rue du Liseron / Avenue de l'Élysée / Avenue du Général-Guisan (-632.6, 617.2)
  image: reports/visual-qa/w15/ouchy/p005-rue-du-liseron-chase.png
  fix: Exclude decorative shrubs from paved sidewalk footprints and keep traffic signs clear of hedge bounding boxes.

## sky-light

- **medium** [stfrancois] Noticeable diagonal dark shadow-acne stripes run along the sunlit concrete parapet coping of the Saint-Francois pedestrian underpass stairs, with blotchy shadow artifacts along the inner stair wall. — Place Saint-Francois (pedestrian underpass) (-15, -595)
  image: reports/visual-qa/w15/stfrancois/verify/cu-stfrancois-stairs-2.png
  fix: Tune normal/depth shadow bias on low sunlit concrete parapets and stair ledges around the Saint-Francois underpass to eliminate diagonal shadow-acne striping.
- **low** [stfrancois] Sunlit pale plaster facades and concrete plazas still occasionally clip near-white in direct sunlight, washing out surface grit and window contrast. _(systemic, ×3)_ — Place Pepinet / Parc de Mon-Repos / Place Benjamin-Constant (-136.2, -682.7)
  image: reports/visual-qa/w15/stfrancois/p001-unnamed-chase.png
  fix: Clamp peak albedo on bright white stucco and pale concrete materials slightly to preserve highlight detail in direct sun.
- **low** [oldtown] Direct-sunlit white plaster facades still clip near-white on Rue Saint-Martin and Rue Pre-du-Marche, washing out light-coloured fascia text and window contrast. _(systemic, ×2)_ — Rue Saint-Martin & Rue Pre-du-Marche (256.4, -995.3)
  image: reports/visual-qa/w15/oldtown/p021-rue-saint-martin-right.png
  fix: Lower peak white plaster albedo slightly so sunlit facades retain text legibility and mullion contrast.

## signs

- **low** [oldtown] Several shopfront signs suffer from poor contrast or clipping: dark black NICE PEOPLE lettering sits on a dark-brown fascia, La Tienda de la Esquina clips its top letters against the cornice, and Boutique du CSP de / aletas Palud truncate. _(systemic, ×3)_ — Rue du Tunnel & Escaliers du Marche (-9.9, -1227.7)
  image: reports/visual-qa/w15/oldtown/p006-rue-du-tunnel-right.png
  fix: Enforce light-on-dark contrast for fascia lettering, add vertical padding beneath cornices, and fit long shop titles cleanly inside their sign boards.
- **low** [stfrancois] Several storefronts show truncated or orphaned signage (`Bouca` beside a floating red vertical bar on Avenue du Tribunal-Federal, `Feminity Nails and` in Galerie Saint-Francois) or empty solid-black fascia panels. _(systemic, ×3)_ — Avenue du Tribunal-Federal, Galerie Saint-Francois & Rue du Rotillon (317.5, -594.4)
  image: reports/visual-qa/w15/stfrancois/p034-avenue-du-tribunal-federal-chase.png
  fix: Wrap or scale long shop names to fit fascia boards cleanly, remove orphaned duplicate corner labels, and hide empty black sign boards when no shop name is assigned.
- **low** [slopes] A blue Lausanne street-name plaque sits mounted on the sloped dark pitched roof of a beige garage on Avenue Édouard-Rod. — Avenue Édouard-Rod (-819.6, 424.7)
  image: reports/visual-qa/w15/slopes/verify/v03b-slopes-w13-03-suv-garage.png
  fix: Anchor street-name plaques to vertical facade walls below the eaves rather than onto pitched roofs.

## grass

- **low** [gare] Green grass patches and faint orthophoto smudges still bleed onto paved asphalt ramps, sidewalks, and Place de la Gare in several spots. _(systemic, ×5)_ — Unnamed path / Place de la Gare / Rue Belle-Fontaine (-647.1, -302.2)
  image: reports/visual-qa/w15/gare/p050-unnamed-chase.png
  fix: Mask grass colour strictly off paved footpaths, sidewalks, and plaza surfaces.
- **low** [flon] Bumpy bare sandy-brown terrain slopes with patchy grass islands flank the Esplanade de Montbenon paths (p042, p042-left), and small green grass patches still bleed onto paved sidewalks at p012, p017, and p047. _(systemic, ×4)_ — Esplanade de Montbenon / Flon (-623.4, -613.4)
  image: reports/visual-qa/w15/flon/p042-unnamed-chase.png
  fix: Cover the bare Montbenon park slopes cleanly with continuous lawn grass and mask grass colour off paved Flon and Ruchonnet sidewalks.

## rider-bike

- **low** [gare] The lowest ~2 cm contact arc of the bicycle's front tire slightly sinks into flat Place de la Gare asphalt, and dark pitched roof tiles on Gare de Lausanne (v-gare-w13-01) still show faint specular white speckling. — Place de la Gare (-365, -344)
  image: reports/visual-qa/w15/gare/verify/ex-rider-front.png
  fix: Raise the front wheel contact offset by ~2 cm so the tire rests cleanly on flat asphalt, and increase roughness/mip-bias on dark roof tiles to suppress white speckle aliasing.
