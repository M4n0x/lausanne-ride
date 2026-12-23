# Visual QA Report — Old Town (`oldtown`, Wave 9)

- **Stops ridden:** 110 road/footway stops (184 views across 44 streets) + 38 targeted landmark & rider close-ups (`c01`–`c29`, `d01`–`d09`).
- **Findings:** **32 total** — **18 high**, **11 medium**, **3 low** (many systemic across the district).
- **Full structured data:** `reports/visual-qa/w9/oldtown/findings.json` and crops in `reports/visual-qa/w9/oldtown/crops/`.

---

## Top 10 Issues (Most Visible First)

1. **Palais de Rumine interior/back walls invisible (backface-culled), leaving floating black windows & mirrored text (`oldtown-01`, High)**
   - Riding along the OSM footway passing through Palais de Rumine (`p043-unnamed-chase.png`, close-up `c18-rumine-missing-wall-back.png`, crop `crops/oldtown-01-rumine-missing-walls.png`) drops the player and NPCs inside a hollow palace shell where walls vanish, leaving dozens of black window planes, stone columns, and backwards `"UNIVERSITE · MUSEES · BIBLIOTHEQUE"` text floating in the sky.
2. **Shop awnings buried at knee/wheel height on steep streets (`oldtown-04`, High, Systemic — ~12 streets)**
   - On sloped old-town streets, awnings anchor to the downhill floor height and jut across the sidewalk at shin/wheel level, blocking paths and colliding straight into the bike and chase camera (`p058-rue-mauborget-chase.png`, `p062-rue-chaucrau-chase.png`, `p101-rue-madeleine-chase.png`, `p064-rue-william-haldimand-chase.png`, `p100-rue-mercerie-chase.png`; crop `crops/oldtown-04-buried-awnings.png`).
3. **Severe road/paving z-fighting and asphalt polygons cutting through pedestrian squares (`oldtown-06`, High, Systemic — ~18 stops)**
   - Jagged dark-grey asphalt and light-grey road triangles repeatedly slice through Place de la Riponne, Place du Nord, Rue Pierre-Viret, Rue William-Haldimand, and Rue de la Tour (`p047-place-de-la-riponne-chase.png`, `c19-riponne-ramp-glitch.png`, `p020-place-du-nord-chase.png`, `p070-rue-pierre-viret-chase.png`; crop `crops/oldtown-06-road-zfighting.png`).
4. **Terrain mounds erupting into lanes, burying cars and Escaliers du Marché steps (`oldtown-07`, High, Systemic — ~10 stops)**
   - A massive dark terrain pyramid swallows the front half of a van on Rue Pierre-Viret (`p041-rue-pierre-viret-chase.png`, crop `crops/oldtown-07-terrain-mound-van.png`), a cobblestone mound bursts through the upper Escaliers du Marché treads (`c10-escaliers-upper-chase.png`), sharp grass pyramids protrude from building walls (`p082-unnamed-chase.png`), and a grey mound blocks the north entry to Pont Bessières (`c22-bessieres-on-bridge-chase.png`).
5. **Rider & footpaths clipping inside building walls and jutting balconies (`oldtown-02` & `oldtown-12`, High, Systemic)**
   - On Terrasse Jean-Monnet (`p106-terrasse-jean-monnet-chase.png`, crop `crops/oldtown-02-rider-in-wall.png`), the rider is sliced halfway into an arched facade; on Promenade de la Solitude (`p094-promenade-de-la-solitude-chase.png`, crop `crops/oldtown-12-balconies-on-path.png`), building balconies trap the rider and slice across the chase camera.
6. **Floating chimney detached in mid-air above Hôtel de Ville (`oldtown-03`, High)**
   - Directly above the left roof slope of Hôtel de Ville on Place de la Palud (`c02-palud-hdv-front.png`, `d01-fountain-full-statue.png`, crop `crops/oldtown-03-hdv-floating-chimney.png`), a tall stone chimney floats completely detached in the sky, while a dark storefront box clips into the leftmost arcade (`c03-palud-hdv-closeup.png`).
7. **Detached protruding storefront glass boxes overlapping upper stories & shutters (`oldtown-05`, High, Systemic — ~8 shops)**
   - Storefronts like `BANG & OLUFSEN` (`p060-rue-william-haldimand-chase.png`, crop `crops/oldtown-05-detached-storefront.png`), `MAISON TRICOT` (`p101-rue-madeleine-chase.png`), and `Onal...` (`p087-rue-du-bugnon-chase.png`) protrude ~1.5 m outside historic walls and overlap upper-floor shutters and windows.
8. **Château Saint-Maire & Église Saint-Laurent rendered as windowless concrete/yellow boxes with garage doors (`oldtown-09` & `oldtown-10`, High)**
   - Château Saint-Maire (`c21-chateau-st-maire-west.png`, `c20-chateau-st-maire-south.png`, crop `crops/oldtown-09-chateau-st-maire-box.png`) is a totally blank yellow block with two giant brown corrugated garage doors and none of its iconic red-brick upper defensive floor or windows. Église Saint-Laurent (`p105-rue-adrien-pichard-right.png`, crop `crops/oldtown-10-st-laurent-monolith.png`) and the Place de la Riponne west block (`c19-riponne-ramp-glitch.png`) render as giant windowless concrete silos.
9. **Dashed white/black z-fighting seams across facades and cladding lines cutting across window glass (`oldtown-15`, High, Systemic — ~40+ buildings)**
   - Crisp dashed white or dark outlines stitch across nearly every old-town building panel and window trim (`p021-rue-saint-martin-right.png`, `p101-rue-madeleine-chase.png`, `c23-bessieres-arch-side.png`, crop `crops/oldtown-15-facade-dashed-seams.png`), and horizontal wall grooves run straight through glass panes (`p084-unnamed-left.png`, `p057-rue-des-terreaux-right.png`).
10. **Crude low-poly plastic traffic with garbled VD plates & unguarded hilltop cliffs (`oldtown-11` & `oldtown-14`, High, Systemic)**
    - Vehicles have pitch-black windows, jagged glowing pink boomerang taillights, and VD license plates where the Swiss/Vaud shields print on top of the numbers (`p050-rue-du-valentin-chase.png`, crop `crops/oldtown-11-blocky-car-plate.png`; jagged van rear cutout in `p007-avenue-de-riant-mont-chase.png`). Meanwhile, Esplanade du Château (`p039-esplanade-du-chateau-chase.png`, `p016-esplanade-du-chateau-chase.png`, crop `crops/oldtown-14-cliff-wall-no-parapet.png`) and the Cathedral terrace (`c14-cathedrale-terrace-chase.png`) lack stone parapets, leaving sheer dropoffs where the bike clips into cliff walls.

*(Also notable High-severity landmark defects: floating beige concrete slab & broken ramp on Place de la Riponne [`oldtown-08`], giant tan floating ceiling slab over Terrasse Jean-Monnet [`oldtown-13`], off-road yellow crosswalk stripes across sidewalks/grass [`oldtown-16`], Cathédrale West Facade missing Portail Montfalcon & slate roof [`oldtown-17`], and phantom car shadows leaking onto the underside of Pont Bessières's steel arch [`oldtown-18`].)*

---

## What Already Looks Convincing

- **Palais de Rumine front facade (`c16-rumine-front-wide.png`, `c17-rumine-portico-close.png`):** From Place de la Riponne, the rusticated Florentine ashlar stone, arched colonnades, `"UNIVERSITE · MUSEES · BIBLIOTHEQUE"` inscription, grand perron steps, and winged sphinx columns are immediately recognizable and visually strong.
- **Hôtel de Ville main elevation & belfry (`c02-palud-hdv-front.png`):** Aside from the floating chimney and left-arcade box clip, the Renaissance stone facade, ground-floor arcades, clock tower, onion dome, and copper dragon gargoyles read very clearly as Place de la Palud.
- **Escaliers du Marché timber canopy (`c06-escaliers-bottom.png`, `c07-escaliers-inside-mid.png`, `c08-escaliers-pushing.png`):** The dark weathered timber roof trusses, posts, warm hanging lanterns, and the gameplay touch of the rider dismounting to push the bike up the steps create a genuinely atmospheric medieval-Lausanne feel.
- **Cathédrale skyline silhouette & south rose window (`c13-cathedrale-south-wide.png`, `p091-rue-dr-cesar-roux-chase.png`):** The crossing spire, twin spires, and rose window give an unmistakable Lausanne skyline from streets like Rue Dr-César-Roux and Rue de la Barre.
- **Cobblestone streets, street signs & sky lighting (`p075-rue-de-l-academie-right.png`, `p076-rue-cite-derriere-chase.png`, `p081-rue-dr-cesar-roux-chase.png`):** The dark grey old-town cobbles, blue enamel Vaudois street plaques (`RUELLE DU LAPIN-VERT`), overhead trolleybus wires, distant Alps/sky wisps, and dappled tree shadows on narrow alleys look convincing where terrain/road meshes align cleanly.
- **Pont Charles-Bessières multi-level structure (`d04-bessieres-arch-clean.png`):** Having both the green steel arch and the M2 metro viaduct nested beneath it captures one of Lausanne's most distinctive engineering sights.
- **First-person bicycle cockpit (`d07-rider-first-person.png`):** The handlebars, brake cables, bell, gear indicator, and red frame look crisp and authentic.
