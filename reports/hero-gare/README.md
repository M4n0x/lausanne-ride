# hero-gare: Gare de Lausanne passenger building and platform canopies

A hero model of the Lausanne passenger building (1911–1916, Beaux-Arts) and the steel platform canopies. It replaces
the generic swissBUILDINGS3D blocks.

## What is modelled

- **Passenger building** (procedural, from `public/data/hero-gare/gare.json`): the ~215 m north wing with arcaded
  shopfronts, mezzanine and main windows, pilasters and a modillion cornice; a mansard roof with oculus dormers.
  - **Main hall**: three 6.3 m arches into a glazed vestibule, a lattice window wall with a clock, a bell-cast hip
    roof and a glazed lantern.
  - **Pavilions**: east and west, with two-tier lattice windows, an arched entrance and a hipped roof.
  - **Other parts**: round corner bays with zinc domes; the west annex (walls and the LOD2 roof).
- **Marquee** on Place de la Gare: iron and glass, with an arched fascia at each pavilion and three domes in front
  of the hall. It has cartouches, tie rods and pendant lamps.
- **Signs**, drawn on a canvas (no logo files): an SBB-style clock that keeps real time from 17:05; "SBB CFF FFS"
  letters with a plain red box, standing on the marquee; "Lausanne Capitale Olympique" on the hall. The Olympic
  rings are left out (trademark).
- **Platform canopies**:
  - **Big hall** over platforms 3–8: glazed bands over the tracks, sheeted bands over the platforms, Pratt trusses,
    purlins, and lattice girders on the column rows. The columns stand on the platform centre lines and have curved
    knee braces.
  - **Platform 1** and the **eastern strips**: canopy strips on columns.
  - Columns that would stand in a stair or ramp opening are moved along the platform or split into a pair
    (`columnShift`).
- **Rendering**: two LODs (full detail within 150 m of the footprint, with 25 m hysteresis). The near LOD is built
  in task slices of 6 ms or less. One mesh per material, so 7 draw calls or fewer.

Generic buildings hidden (§5.6): **1359** (passenger building, west annex, platform-1 canopy), **1347** (marquee),
**2779** (big platform hall), **2796** and **2800** (east canopy tails).

## Budgets

| | far | near |
|---|---|---|
| triangles | ≈20 k | ≈99 k |
| draw calls | ≤ 7 | ≤ 7 |

- Data: `gare.json` is 49 KB. There are no new texture files: the stone and roof use the existing CC0
  `facade-molasse` and `roof-tiles` sets, and the glazing and signs are canvas textures.
- Layer load: ≈0.6 s. Near-LOD build: ≈25 ms in total, with a worst slice of 2 ms. Per-frame CPU is only the LOD
  check and a clock redraw every 30 s.

## Colliders

- The generic footprint has no collider rings, so before this layer the bike rode straight through the station.
- `colliders.js` adds 292 ground-floor walls. They are the footprint minus corridors along the 22 ways that cross
  it or run along its face. It also adds 126 column circles.
- Robot check (`node tools/robot.mjs --quick`):
  - **Before** (`robot-before/`): 99 actionable spots (wall-on-way 43, ledge 43).
  - **After** (`robot-after/`): 97 actionable spots (wall-on-way 43, ledge 41), with no hero-gare blockers. Ways
    99.8 %, docks 21/21 in both runs.

## Photo pairs

- `pairs.png` puts the realism photos gare-1/2/3 (Remontees, CC BY-SA 4.0) next to the game. The `ref-views-fov.json`
  poses for **gare-1 and gare-3 do not match their photos**: those photos look west from the east end, so their near
  pavilion is the *east* pavilion with the round bay.
- `shots/` has the layer's own views: front-hall, close-hall, oblique-east and oblique-west, aerial, platform-hall,
  hall-west and platform-1.

## Reference photos (in `ref/`, git-ignored, not redistributed)

| file | page | author | licence |
|---|---|---|---|
| g01.jpg | [Gare de Lausanne, vue d'ensemble.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_vue_d%27ensemble.jpg) | Odrade123 | CC BY-SA 3.0 |
| g02.jpg | [Gare de Lausanne, vue de face.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_vue_de_face.jpg) | Odrade123 | CC BY-SA 3.0 |
| g03.jpg | [Gare de Lausanne, entrée principale.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_entr%C3%A9e_principale.jpg) | Odrade123 | CC BY-SA 3.0 |
| g04.jpg | [Gare de Lausanne, entrée bis.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_entr%C3%A9e_bis.jpg) | Odrade123 | CC BY-SA 3.0 |
| g05.jpg | [Vue-face-bv-gare-lausanne.jpg](https://commons.wikimedia.org/wiki/File:Vue-face-bv-gare-lausanne.jpg) | Remontees | CC BY-SA 4.0 |
| g06.jpg | [BV-gare-Lausanne-vue proche.jpg](https://commons.wikimedia.org/wiki/File:BV-gare-Lausanne-vue_proche.jpg) | Remontees | CC BY-SA 4.0 |
| g07.jpg | [Gare de Lausanne - 2026 (2).jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne_-_2026_(2).jpg) | Bricetofly | CC0 |
| g08.jpg | [Gare de Lausanne - 2026 (3).jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne_-_2026_(3).jpg) | Bricetofly | CC0 |
| g09.jpg | [Gare de Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne.jpg) | Odrade123 | CC BY-SA 3.0 |
| g10.jpg | [Lausanne railway station.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_railway_station.JPG) | Ypsilon from Finland | CC0 |
| g11.jpg | [Gare de Lausanne 25.09.2011.JPG](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne_25.09.2011.JPG) | Shantham11 | Public domain |
| g12.jpg | [SBB Historic - F 122 00582 005 - Lausanne Bahnhofgebaeude Strassenseite mit Haupteingang.jpg](https://commons.wikimedia.org/wiki/File:SBB_Historic_-_F_122_00582_005_-_Lausanne_Bahnhofgebaeude_Strassenseite_mit_Haupteingang.jpg) | Hans-Rudolf Berner | CC BY-SA 4.0 |
| g13.jpg | [Perrondach Bahnhof Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Perrondach_Bahnhof_Lausanne.jpg) | Martingarten | CC BY-SA 3.0 |
| g14.jpg | [Gare de Lausanne, depuis l'ouest.JPG](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_depuis_l%27ouest.JPG) | David Droz | CC BY-SA 3.0 |
| g15.jpg | [Lausanne station and the Alps.jpg](https://commons.wikimedia.org/wiki/File:Lausanne_station_and_the_Alps.jpg) | Daniel Sparing from Budapest, Hungary | CC BY 2.0 |
| g16.jpg | [Voies gare Lausanne, VD - CH.jpg](https://commons.wikimedia.org/wiki/File:Voies_gare_Lausanne,_VD_-_CH.jpg) | Nanzig | CC BY-SA 4.0 |
| g17.jpg | [La gare de Lausanne.jpg](https://commons.wikimedia.org/wiki/File:La_gare_de_Lausanne.jpg) | yves Tennevin | CC BY 2.0 |
| g18.jpg | [SBB Historic - F 122 00582 006 - Lausanne Bahnhofgebaeude Bahnseite.jpg](https://commons.wikimedia.org/wiki/File:SBB_Historic_-_F_122_00582_006_-_Lausanne_Bahnhofgebaeude_Bahnseite.jpg) | Hans-Rudolf Berner | CC BY-SA 4.0 |
| g19.jpg | [Gare de lausanne - novembre 2015 (8).jpg](https://commons.wikimedia.org/wiki/File:Gare_de_lausanne_-_novembre_2015_(8).jpg) | Akiry | CC BY-SA 4.0 |
| g20.jpg | [Lausanne CFF - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Lausanne_CFF_-_panoramio.jpg) | urskalberer | CC BY-SA 3.0 |
| g21.jpg | [Bahnhof Lausanne.JPG](https://commons.wikimedia.org/wiki/File:Bahnhof_Lausanne.JPG) | Sandro Senn | CC BY-SA 3.0 |
| g22.jpg | [Entree-sud-gare-lausanne.jpg](https://commons.wikimedia.org/wiki/File:Entree-sud-gare-lausanne.jpg) | Remontees | CC BY-SA 4.0 |
| g23.jpg | [Gare de Lausanne, vue extérieure.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_vue_ext%C3%A9rieure.jpg) | Odrade123 | CC BY-SA 3.0 |
| g24.jpg | [Gare de Lausanne, Suisse.jpg](https://commons.wikimedia.org/wiki/File:Gare_de_Lausanne,_Suisse.jpg) | Hendrik Heiser | CC BY-SA 4.0 |

## Visual-QA w9 fixes (before → after in `qa/before/`, `qa/after/`; views in `qa-views.json`)

- **gare-03 (arches showing sky):** the arch crowns (G+6.85) rose above the vestibule ceiling (G+6.4), which left an
  open gap into the empty building. Leaded fan-light lunettes and a transom now close it (`station.js` vestibule).
  - The streetlamp is `props.lamps[291]` at (-370.7, -339.9). It stands 0.9 m north of the hall marquee edge and is
    the props layer's to move.
- **gare-17 (doors and white lines):**
  - The doors now have bronze frames, four leaves, push bars, sky sheen and a lit concourse behind them (an emissive
    glow map). The shopfronts are lit too.
  - The white lines were 5 cm voussoir extrados slivers and the sides of thin pilasters and brackets catching
    grazing sun. The slivers and thin pilaster sides are removed, and the brackets and modillions are darker.
- **gare-04 (grey slab over the tracks):** this is the real hall roof (confirmed against the SWISSIMAGE ortho by
  the rail agent).
  - The ridge position is corrected (v 56.5 → 59.9, now taken as the median along the roof).
  - The roof is now standing-seam sheet with streaks (`metalTile`), panel tone variation and darker gutters, with
    a dark translucent glazed band along the ridge.
  - Each gable has a valance and a glazed end screen.
- **gare-01 (slab over Plateforme 10):** not this layer. It is generic building **1216**: its LOD2 walls stop at
  about +11 m while its flat roof is at +22 m.
