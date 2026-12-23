# Ouchy Visual QA — Round 5 (`w13`)

- **District:** `ouchy` — Ouchy lakefront: quays, Place de la Navigation, château, Vieux-Port, Beau-Rivage
- **Bbox:** `[-900, 500, 700, 1100]` (`[xmin, zmin, xmax, zmax]`)
- **Stops ridden:** 168 stops (280 chase/left/right road & footpath views, plus 79 verification re-shots and 9 targeted close-ups)

## Round-4 (`w12`) Verification Summary

Out of **34** round-4 findings (`ouchy-w12-01`–`ouchy-w12-34`):
- **Fixed:** 6 (`w12-01` floating hipped roof on Avenue de l'Élysée, `w12-04` floating retaining-wall copings, `w12-06` trees piercing Parc Olympique canopy, `w12-12` moored boat overlaps + riprap breakwater with harbor beacon, `w12-13` cast-iron tree grates on shaded park grass, `w12-25` CGN paddle steamer opaque black windows)
- **Improved:** 11 (`w12-02`, `w12-03`, `w12-05`, `w12-11`, `w12-14`, `w12-16`, `w12-19`, `w12-24`, `w12-26`, `w12-28`, `w12-30`)
- **Not fixed:** 17 (`w12-07`, `w12-08`, `w12-09`, `w12-10`, `w12-15`, `w12-17`, `w12-18`, `w12-20`, `w12-21`, `w12-22`, `w12-23`, `w12-27`, `w12-29`, `w12-31`, `w12-32`, `w12-33`, `w12-34`)
- **Cannot tell:** 0

## Round-5 (`w13`) Findings Breakdown

**38 total findings:** **16 high**, **16 medium**, **6 low**.

## Top 10 Issues Now (Most Visible First)

1. **`ouchy-w13-01` (High, NEW regression — `docks`)**: Newly raised glaring white-cream quay coping slabs along Quai de la Nautique and the Beau-Rivage quay tip swallow the cyclist's entire wheels/lower legs and sink pedestrians waist-deep into solid concrete while creating a jagged sunken central gully on the breakwater — [f04-p157-nautique-sunk.png](f04-p157-nautique-sunk.png), [v12-w12-12-nautique-boats.png](v12-w12-12-nautique-boats.png), [p099-unnamed-chase.png](p099-unnamed-chase.png).
2. **`ouchy-w13-02` (High, NEW — `docks`)**: Unmodeled pier/pontoon OSM footway 68906789 inside the Ouchy harbor basin drops the cyclist straight into open Lake Geneva water at `y = 371.8 m` with giant splash dots and ripple rings — [f05-p159-lake-footway.png](f05-p159-lake-footway.png), [p159-unnamed-chase.png](p159-unnamed-chase.png).
3. **`ouchy-w13-03` (High, NEW — `buildings`)**: A completely detached triangular roof shard hovers ~4 m high in mid-air in the blue sky above an apartment block southwest of Avenue des Jordils — [f01-p010-sky-shard.png](f01-p010-sky-shard.png), [p010-avenue-des-jordils-chase.png](p010-avenue-des-jordils-chase.png).
4. **`ouchy-w13-04` (High, `w12-02` — `buildings`)**: Building 2660's massive L-shaped terracotta roof wing on Chemin Edouard-Sandoz still cantilevers ~15 m across mid-air slicing diagonally across its upper shuttered window with foliage piercing its left edge (only one thin white post added at the rear) — [v02-w12-02-floating-wing.png](v02-w12-02-floating-wing.png), [p117-unnamed-right.png](p117-unnamed-right.png).
5. **`ouchy-w13-05` (High, `w12-03` — `walls`)**: Giant crinkled stone-block and green-turf terrain pyramids still burst out of retaining walls onto sidewalks and slopes across Avenue de l'Élysée, Château de Denantou, and Beau-Rivage — [p029-unnamed-chase.png](p029-unnamed-chase.png), [v03-w12-03-p027-right.png](v03-w12-03-p027-right.png), [v03b-w12-03-denantou.png](v03b-w12-03-denantou.png).
6. **`ouchy-w13-06` (High, NEW — `terrain`)**: A huge jagged V-shaped terrain crater/trench plunges into the grass embankment beside Chemin de la Métairie with stretched grey-green cliffs and a tree inside the pit — [f02-p042-metairie-trench.png](f02-p042-metairie-trench.png), [p042-chemin-de-la-metairie-left.png](p042-chemin-de-la-metairie-left.png).
7. **`ouchy-w13-07` (High, `w12-05` — `walls`)**: The Bellerive underpass crater beside Avenue de Rhodanie remains half-open on the left with stretched green-grey cliffs and broken steps collapsing beside the newly added tunnel portal — [v05-w12-05-bellerive-pit.png](v05-w12-05-bellerive-pit.png).
8. **`ouchy-w13-08` (High, NEW — `roads`)**: The elevated grey tiled sidewalk slab on Chemin de la Vuachère splits abruptly at a jagged diagonal drop-off with an exposed beige underside wedge hanging over the path — [f03-p048-vuachere-step.png](f03-p048-vuachere-step.png), [p048-chemin-de-la-vuachere-chase.png](p048-chemin-de-la-vuachere-chase.png).
9. **`ouchy-w13-09` (High, `w12-08` — `buildings`)**: Shopfronts and awnings on the Parc Olympique hillside building remain half-buried in a grassy embankment with no street/walkway, now topped by an oversized tall brown fascia box rising across the second story — [v08-w12-08-buried-shopfront.png](v08-w12-08-buried-shopfront.png).
10. **`ouchy-w13-10` (High, `w12-07` — `roads`)**: Paved footpaths still run straight into solid building walls and closed doors across Ouchy (Débarcadère arcade, north of Beau-Rivage, Musée Olympique wall, Chemin de la Vuachère), and a black railing still crosses a footpath — [p161-unnamed-chase.png](p161-unnamed-chase.png), [v07-w12-07-p020-footpath.png](v07-w12-07-p020-footpath.png).

## What Now Looks Convincing

- **CGN Belle Époque paddle steamer & harbor basin:** The arched saloon and wheelhouse windows now show warm lamp-lit interiors beneath reflective glazing (`v24-w12-24-25-cgn-right.png`, `p159-unnamed-left.png`), the green terrain teeth in the CGN basin wall are completely gone, and moored marina sailboats are cleanly spaced without colliding hulls (`p156-quai-de-la-nautique-right.png`).
- **Offshore breakwater:** Replacing the smooth sandbar blob with angular riprap stone armor and a green-and-white harbor beacon (`v12c-w12-12-breakwater.png`, `p156-quai-de-la-nautique-left.png`) makes the lakefront horizon look genuinely photographic.
- **Château d'Ouchy, Place de la Navigation & shopfronts:** Château d'Ouchy (`p093-avenue-d-ouchy-left.png`), Café Contemplation (`p093-avenue-d-ouchy-right.png`), Gelateria 64 (`p072-rue-du-liseron-right.png`), and the Avenue de Rhodanie/Place du Port commercial façades (`p078-avenue-de-rhodanie-left.png`) look remarkably lifelike with muted fascias, glazed windows, and dark eave undersides.
- **Park lawns & canopies:** All cast-iron tree grates on shaded park grass are gone (`v13-w12-13-p117-grates.png`), purple broadleaf twigs are gone, and the Parc Olympique canopy is completely clear of tree trunks (`v06-w12-06-canopy-left.png`).
- **Retaining-wall copings, vehicles & rider:** Wall copings now sit flush with zero sky slits (`v04-w12-04-p036-left.png`), cars look far more believable with seat interiors, side mirrors, grilles, and Swiss VD plates (`p145-quai-d-ouchy-chase.png`), and the rider's first-person hands and fingers on the handlebars look natural (`v00-first-person.png`).
