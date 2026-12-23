# Visual QA Report — `gare` District (Wave 10 / Round 2)

- **Coverage:** 101 road stops (`p000`–`p100`, 169 automated chase + left/right kerb views across 43 streets) plus 22 targeted close-ups (`cu01`–`cu21`, `cu17b`) covering Gare de Lausanne, the new M2 Lausanne-Gare entrances, Place de la Gare, Plateforme 10, Avenue William-Fraisse underpass (north and south portals), tl trolleybuses, and the rider/bike.
- **Round-1 verification (`verify.json`, 23 findings):** **6 fixed**, **11 improved**, **6 not fixed**, **0 cannot tell**.
  - **Fixed (6):** `gare-03` (Gare arch sky holes & canopy-piercing pole), `gare-07` (origami cars & garbled plates), `gare-12` (corrupted `OZ`/bike marking & z-fighting Place de la Gare crosswalk), `gare-15` (horizontal white/black aliasing seams across masonry/windows), `gare-17` (Gare opaque doors & cornice light-leaks), `gare-23` (floating POI pills under `?nohud` & disconnected wire crossbar).
  - **Improved (11):** `gare-02`, `gare-04`, `gare-06`, `gare-09`, `gare-10`, `gare-11`, `gare-13`, `gare-16`, `gare-18`, `gare-20`, `gare-21`.
  - **Not fixed (6):** `gare-01`, `gare-05`, `gare-08`, `gare-14`, `gare-19`, `gare-22`.
- **Current findings (`findings.json`):** 22 total — **11 high**, **8 medium**, **3 low** (grouped by systemic pattern where repeated).
- **Structured data:** [`verify.json`](verify.json) | [`findings.json`](findings.json) | **High-severity crops:** [`crops/`](crops/)

---

## Top 10 Most Visible Issues Now

1. **[gare-w10-01] Massive solid windowless beige box stacked atop Plateforme 10 / MCBA (HIGH, `gare-01`)** — The detached air gap from round 1 was filled by extruding a huge ~12–15 m featureless windowless beige concrete block directly on top of the 4-story glass building, still dominating views from Place de la Gare and Avenue William-Fraisse.
   - Images: `closeups/cu04-plateforme10-slab.png`, `p005-avenue-william-fraisse-chase.png`, `p064-avenue-william-fraisse-chase.png` | Crop: `crops/gare-w10-01-plateforme10-beige-box.png`

2. **[gare-w10-02] Avenue William-Fraisse underpass portals are flat opaque dead-end walls with terrain spike & bridge gap (HIGH, `gare-02`)** — Concrete tunnel portals now replace the raw brick cliff on both sides, but both mouths are sealed by solid flat dark walls that dead-end the street and swallow cars, with a grey terrain spike inside the south arch and an open gap under the rail bridge beside the north portal.
   - Images: `closeups/cu05-fraisse-underpass.png`, `closeups/cu18-fraisse-underpass-north.png`, `p077-avenue-william-fraisse-chase.png` | Crop: `crops/gare-w10-02-fraisse-solid-portal.png`

3. **[gare-w10-03] Freestanding stone retaining wall directly blocks the new M2 Lausanne-Gare metro entrance (HIGH, NEW)** — A ~1.5 m high freestanding mottled-stone retaining wall runs straight across the flat Place de la Gare plaza immediately in front of the new `[m] [m2] Lausanne-Gare` entrance and adjacent storefronts, blocking pedestrian access into the station.
   - Images: `closeups/cu17-m2-entrances-direct.png`, `closeups/cu17b-m2-west-wall.png`, `closeups/cu14-m2-north-front-wide.png`, `p063-place-de-la-gare-left.png` | Crop: `crops/gare-w10-03-m2-blocked-by-wall.png`

4. **[gare-w10-04] Brick and grassy terrain pyramids still burst through new retaining walls and bury facades (HIGH, systemic ×14, `gare-05`)** — Tall sawtooth brick pyramids and green grassy cones pierce straight through the new smooth concrete retaining walls on Passage des Saugettes, Avenue d'Ouchy, Chemin de Préville, and Rue Belle-Fontaine, terrain slopes still cut through doorways/windows on Rue Orient-Ville and Avenue de la Gare service road, and the new retaining wall on `p066-left` buries ~90% of a building facade.
   - Images: `p083-passage-des-saugettes-chase.png`, `p066-avenue-william-fraisse-left.png`, `p008-chemin-de-preville-chase.png`, `p039-rue-orient-ville-left.png`, `p054-avenue-de-la-gare-chase.png`, `p084-avenue-d-ouchy-chase.png`, `p086-avenue-samuel-auguste-andre--chase.png`, `p091-rue-belle-fontaine-chase.png` | Crop: `crops/gare-w10-04-saugettes-terrain-pyramids.png`

5. **[gare-w10-05] Paper-thin detached beige roof/awning slabs float horizontally in mid-air (HIGH, systemic ×6, NEW)** — Razor-thin beige rectangular slabs jut unsupported into mid-air from upper stories, roof edges, and corners on Boulevard de Grancy (`p080`), Avenue de la Gare (`p052`, `p054`), Rue du Midi (`p018-left`), Chemin de Mornex (`p010`), and Rue du Petit-Chêne (`cu07`).
   - Images: `p080-boulevard-de-grancy-chase.png`, `p052-avenue-de-la-gare-chase.png`, `p018-rue-du-midi-left.png`, `p054-avenue-de-la-gare-chase.png`, `closeups/cu07-petit-chene-shops.png` | Crop: `crops/gare-w10-05-grancy-floating-slabs.png`

6. **[gare-w10-06] Traffic vehicles swallow the cyclist, intersect each other, and park onto sidewalks/islands (HIGH, systemic ×9, `gare-08`)** — Moving cars drive straight through and engulf the cyclist (`p088`, `cu08`, `cu20`, `p022`), two blue cars overlap inside each other on Place de la Gare (`cu19`), a parked car sits diagonally across the sidewalk ramp on Rue Beau-Séjour (`p053`), and a wagon rides over a raised traffic island on Avenue Gabriel-de-Rumine (`p099-left`).
   - Images: `p088-avenue-samuel-auguste-andre--chase.png`, `closeups/cu08-rider-front-3q.png`, `closeups/cu19-trolleybus-gare.png`, `p053-rue-beau-sejour-chase.png`, `p099-avenue-gabriel-de-rumine-left.png` | Crop: `crops/gare-w10-06-car-swallows-cyclist.png`

7. **[gare-w10-07] Skewed building clips into neighbor on Rue du Simplon & stops spawn inside buildings (HIGH, systemic ×4, `gare-14`)** — A leaning building wall cuts diagonally into its neighbor while asphalt buries ground-floor storefronts with no sidewalk on Rue du Simplon (`p081-right`), and `p002-unnamed-chase` and `p012-rue-du-petit-chene-left` land inside hollow building interiors.
   - Images: `p081-rue-du-simplon-right.png`, `p002-unnamed-chase.png`, `p012-rue-du-petit-chene-left.png` | Crop: `crops/gare-w10-07-simplon-skewed-building.png`

8. **[gare-w10-08] Barren Place de la Gare north plaza, orphaned `k kiosk` pole, grass bleed, and duplicate M2 sign clipping (HIGH, `gare-10`)** — Despite the new M2 entrances, the north plaza still has the lone single-pillar beige umbrella slab, sharp 90° asphalt box, zero tl bus shelters, a freestanding blue `k kiosk` pole sign with no kiosk, green grass bleeding through the paving (`cu17b`, `cu19`), and two duplicate M2 entrances side-by-side where the right red `m` blade clips over its fascia text (`cu17`).
   - Images: `p063-place-de-la-gare-left.png`, `p061-place-de-la-gare-chase.png`, `closeups/cu17-m2-entrances-direct.png`, `closeups/cu17b-m2-west-wall.png` | Crop: `crops/gare-w10-08-place-gare-umbrella-kiosk-wall.png`

9. **[gare-w10-09] Mature trees growing directly out of asphalt roadways & oversized trunks (HIGH, systemic ×5, `gare-13`)** — Four mature trees stand straight inside the asphalt lane on Rue de l'Ecole-Supérieure (`p029`), a tree trunk with grate sits in the intersection asphalt on Rue de la Grotte (`p020`), and oversized ~1.5–2 m diameter trunks encroach onto Chemin de Mornex (`p010`).
   - Images: `p029-rue-de-l-ecole-superieure-chase.png`, `p020-rue-de-la-grotte-chase.png`, `p010-chemin-de-mornex-chase.png` | Crop: `crops/gare-w10-09-trees-in-road.png`

10. **[gare-w10-10] Huge flat opaque grey slabs still hide most of the SBB railway yard behind Gare de Lausanne (HIGH, `gare-04`)** — While the new glazed skylight strip reveals tracks inside one hall bay, massive flat opaque dark-grey and light-grey slabs still obscure most of the rail yard immediately behind the station and across the southern throat.
    - Images: `closeups/cu03-gare-tracks-overview.png` | Crop: `crops/gare-w10-10-gare-tracks-opaque-slabs.png`

*(Also high severity in `findings.json`: **[gare-w10-11]** `M3 KEBAB & PIZZA` text z-fighting over window sills and rectangular shopfront boxes colliding with ground-floor arches in `p009-avenue-louis-ruchonnet-left.png`, `p012-rue-du-petit-chene-chase.png`, and `p015-rue-du-petit-chene-right.png` | Crop: `crops/gare-w10-11-kebab-sign-zfight.png`.)*

---

## What Now Looks Convincing

- **Gare de Lausanne hero facade, arch fan lights, and glazed concourse doors** (`closeups/cu12-gare-central-pediment.png`, `closeups/cu19-trolleybus-gare.png`, `p063-place-de-la-gare-right.png`): Closing the arch sky holes, adding patterned demi-lune fan lights and warm lit glazed entrance doors, removing the canopy-piercing pole and cornice light-leaks, and hiding the floating POI pill elevated the main station facade to near-photo quality.
- **Rebuilt Swiss cars, license plates, and articulated `tl` trolleybuses** (`p022-avenue-du-theatre-chase.png`, `p057-avenue-de-la-gare-chase.png`, `p066-avenue-william-fraisse-chase.png`, `closeups/cu01-gare-facade-center.png`): Smooth car bodies, crisp rectangular taillights, varied `CH VD` license plates, and articulated `tl` trolleybuses with ribbed bellows and amber LED destination signs (`1 LAUSANNE BLÉCHERETTE`) are a huge visual leap over round 1.
- **Rider hands, wrists, bike grounding, and first-person cockpit** (`closeups/cu09-first-person-gare.png`, `closeups/cu16-rider-hands-closeup.png`, `closeups/cu08-rider-front-3q.png`): Both bicycle wheels now sit cleanly on the asphalt, hands grip the handlebars naturally with realistic wrists and cables in first-person view, and rider sleeves/helmet/sunglasses read cleanly.
- **Clean building masonry seams, crisp balconies, raised awnings, and Swiss road markings** (`p096-avenue-eglantine-chase.png`, `p060-avenue-de-la-gare-left.png`, `p051-avenue-de-la-gare-left.png`, `p048-avenue-georgette-chase.png`, `p092-avenue-de-florimont-chase.png`, `closeups/cu21-eglantine-marking.png`): Eliminating the horizontal dotted aliasing seams, lifting ankle-high awnings, tightening balcony railings, and fixing Swiss yield/crosswalk/bike-lane markings make quiet Lausanne streets and commercial avenues (`THE SWISS COLLECTOR`, `FICOBA Lausanne`, `DROGUERIE DU BOULEVARD`, `Georgette` tl bus shelter) look remarkably authentic.
- **New M2 Lausanne-Gare signage and ticket machines** (`closeups/cu17-m2-entrances-direct.png`): The lit `[m] [m2] Lausanne-Gare` fascia band, glass canopy, red `m` totem, and nearby `tl` ticket machines are immediately recognizable once the blocking stone retaining wall and duplicate entrance are cleaned up.
