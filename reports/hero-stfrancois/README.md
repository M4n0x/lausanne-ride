# hero-stfrancois — Place Saint-François

Hero models that replace the generic extruded blocks of four buildings on Place Saint-François.

| key | building | OSM way | footprint id | style |
|---|---|---|---|---|
| church | Église Saint-François (Gothic, 13th–15th c.) | 44152109 | 1011 | molasse walls, red tile roofs, tracery windows, buttresses, west portal, south porch, tower with belfry openings, quatrefoil frieze, parapet, 4 corner turrets and the green copper spire (apex 546.6 m, rod and cockerel to ~554 m) |
| poste | Hôtel des Postes (Place St-François 15, 1900) | 50345435 | 1075 | limestone, corner pavilions with quoins and double-height windows, round ground-floor arches, alternating pediments, frieze, balustrade, steep slate roofs, ornate dormers, stone chimneys |
| bcv | Banque Cantonale Vaudoise HQ (Place St-François 14) | 53159460 | 1131 | rusticated ground floor, giant Corinthian order, central avant-corps with banded columns, segmental pediment and sculpture group, cornice with modillions, parapet with urns, slate mansard with dormers, dome, rounded east apse |
| ubs | Place St-François 16 (UBS) | 50345444 | 1070 | the colonnaded building of the south side: Doric portico of 7 columns in front of a loggia, end piers, terrace, 2 floors with hoods, attic, cornice, copper-bonnet dormers, brick chimneys |

The massing (walls, roofs, heights) comes from swissBUILDINGS3D 3.0 LOD2 (`public/data/buildings/buildings.bin.gz`). Each LOD2 wall facet gets a style (bays, openings and ornament, authored in `pipeline/hero-stfrancois/design.mjs` from the photos below). Tower top, spire and turrets come from the LOD2 apexes.

## Pipeline

```
node pipeline/hero-stfrancois/build.mjs          # → public/data/hero-stfrancois/stfrancois.json (~180 KB)
.venv/bin/python pipeline/hero-stfrancois/textures.py   # → public/data/materials/hero-stfrancois-{ashlar,molasse,slate}/ (procedural, CC0)
```

Runtime: `src/world/hero-stfrancois/` builds the meshes from the JSON:
- near and far LODs, one building per tick, at 7–22 ms each
- 6 materials, one draw call each per visible LOD
- near: 200.7k triangles, switched at 290 m from the square (±20 m hysteresis)
- far: 21.1k triangles

## Measurements (from LOD2)

- Church tower square: x −35.1..−26.4, z −626.1..−617.2; platform at 530.5 m; turret apexes about 536.2 m.
- Poste north front: z ≈ −570.4, 13 bays plus pavilions.
- BCV front: z ≈ −550.3; ground at 494.4 m; cornice at ground + 19.2 m.

## Screenshots

- `shots/` (views in `views.json`)
- `before/`: the generic blocks before the change
- `pairs.png`: Commons photo vs game for st-francois-1/2/3 (`.venv/bin/python tools/ref-pairs.py reports/hero-stfrancois/shots reports/hero-stfrancois/pairs.png st-francois-1 st-francois-2 st-francois-3`)

The ref-view cameras are estimates: the game cameras for st-francois-1 and st-francois-3 sit closer to the facades than the photographers stood.

## Robot

`node tools/robot.mjs --quick`, before vs after (`robot-before/`, `robot-after/`):
- 513 km ridden in both runs.
- Ways 99.8 % in both runs.
- Actionable spots: 100 before, 99 after.
- Spots within 150 m of the square: the same 3 before and after, all on other buildings.
- The UBS portico columns (circle colliders, `ubs-portico:k`) block no way.

## Reference photos (Wikimedia Commons; downloaded to `ref/`, git-ignored)

| file | author | licence | date |
|---|---|---|---|
| [BCV place St-François.jpg](https://commons.wikimedia.org/wiki/File:BCV_place_St-Fran%C3%A7ois.jpg) | Gzzz | CC BY-SA 4.0 | 2020-04-13 |
| [Banques Saint-François Lausanne (2).jpg](https://commons.wikimedia.org/wiki/File:Banques_Saint-Fran%C3%A7ois_Lausanne_(2).jpg) | Gzzz | CC BY-SA 4.0 | 2020-07-13 |
| [Eglise Saint-François Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Eglise_Saint-Fran%C3%A7ois_Lausanne.jpg) | Gzzz | CC BY-SA 4.0 | 2020-07-13 |
| [Hôtel des Postes, Lausanne, Nordfassade.jpg](https://commons.wikimedia.org/wiki/File:H%C3%B4tel_des_Postes,_Lausanne,_Nordfassade.jpg) | Photographie De Jongh Lausanne | CC BY-SA 4.0 | 1937-07-01 |
| [Hôtel des Postes Lausanne.JPG](https://commons.wikimedia.org/wiki/File:H%C3%B4tel_des_Postes_Lausanne.JPG) | Lucas Girardet | CC BY-SA 3.0 | 2013-09-15 |
| [Hôtel des Postes Lausanne VD.JPG](https://commons.wikimedia.org/wiki/File:H%C3%B4tel_des_Postes_Lausanne_VD.JPG) | Likasia | CC BY-SA 3.0 | 2013-09-20 |
| [L'église Saint-François à Lausanne (avril 2019).jpg](https://commons.wikimedia.org/wiki/File:L%27%C3%A9glise_Saint-Fran%C3%A7ois_%C3%A0_Lausanne_(avril_2019).jpg) | Benoît Prieur | CC0 | 2019-04-13 |
| [Lausanne, Eglise réformée Saint-François.jpg](https://commons.wikimedia.org/wiki/File:Lausanne,_Eglise_r%C3%A9form%C3%A9e_Saint-Fran%C3%A7ois.jpg) | Odrade123 | CC BY-SA 3.0 | 2011-07-27 |
| [Lausanne - Église Saint-François 20140823-01.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_-_%C3%89glise_Saint-Fran%C3%A7ois_20140823-01.JPG) | Pymouss | CC BY-SA 4.0 | 2014-08-23 |
| [Chapelle de Guillaume Tell.JPG](https://commons.wikimedia.org/wiki/File:Chapelle_de_Guillaume_Tell.JPG) (Montbenon chapel, `chapel.js`; saved as `ref/tell-chapel.jpg`) | Sissssou | CC BY-SA 3.0 | 2013-09-16 |
| [Lausanne - Église Saint-François 20140823-02.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_-_%C3%89glise_Saint-Fran%C3%A7ois_20140823-02.JPG) | Pymouss | CC BY-SA 4.0 | 2014-08-23 |
| [Lausanne - Église Saint-François 20140823-03.JPG](https://commons.wikimedia.org/wiki/File:Lausanne_-_%C3%89glise_Saint-Fran%C3%A7ois_20140823-03.JPG) | Pymouss | CC BY-SA 4.0 | 2014-08-23 |
| [Place Saint-Francois 15 in Lausanne.jpg](https://commons.wikimedia.org/wiki/File:Place_Saint-Francois_15_in_Lausanne.jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 |
| [Reformierte Kirche Saint-François.JPG](https://commons.wikimedia.org/wiki/File:Reformierte_Kirche_Saint-Fran%C3%A7ois.JPG) | Geri340 | CC BY-SA 3.0 | 2013-07-06 |
| [Saint Francois church in Lausanne 1.jpg](https://commons.wikimedia.org/wiki/File:Saint_Francois_church_in_Lausanne_1.jpg) | Ypsilon from Finland | CC0 | 2013-07-25 |
| [Saint Francois church in Lausanne 2.jpg](https://commons.wikimedia.org/wiki/File:Saint_Francois_church_in_Lausanne_2.jpg) | Ypsilon from Finland | CC0 | 2013-07-25 |
| [St Francis reformed church in Lausanne 01.jpg](https://commons.wikimedia.org/wiki/File:St_Francis_reformed_church_in_Lausanne_01.jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 |
| [St Francis reformed church in Lausanne 02.jpg](https://commons.wikimedia.org/wiki/File:St_Francis_reformed_church_in_Lausanne_02.jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 |
| [St Francis reformed church in Lausanne 03.jpg](https://commons.wikimedia.org/wiki/File:St_Francis_reformed_church_in_Lausanne_03.jpg) | Krzysztof Golik | CC BY-SA 4.0 | 2020-08-26 |
| [UBS et poste place Saint-François.jpg](https://commons.wikimedia.org/wiki/File:UBS_et_poste_place_Saint-Fran%C3%A7ois.jpg) | Gzzz | CC BY-SA 4.0 | 2020-07-13 |
| [UBS place Saint-François.jpg](https://commons.wikimedia.org/wiki/File:UBS_place_Saint-Fran%C3%A7ois.jpg) | Gzzz | CC BY-SA 4.0 | 2020-07-13 |
| [Banque Cantonale Vaudoise, Lausanne, Suisse.jpg](https://commons.wikimedia.org/wiki/File:Banque_Cantonale_Vaudoise,_Lausanne,_Suisse.jpg) | Hendrik Heiser | CC BY-SA 4.0 | 2018-09-23 |
| [Banque cantonale vaudoise St-François.jpg](https://commons.wikimedia.org/wiki/File:Banque_cantonale_vaudoise_St-Fran%C3%A7ois.jpg) | Gzzz | CC BY-SA 4.0 | 2020-04-13 |
| [Hauptsitz der Waadtländer Kantonalbank.JPG](https://commons.wikimedia.org/wiki/File:Hauptsitz_der_Waadtl%C3%A4nder_Kantonalbank.JPG) | Geri340 | CC BY-SA 3.0 | 2013-09-07 |
| [Hôtel des Postes 1.JPG](https://commons.wikimedia.org/wiki/File:H%C3%B4tel_des_Postes_1.JPG) | Geri340 | CC BY-SA 3.0 | 2013-09-08 |
| [Poste place Saint-François.jpg](https://commons.wikimedia.org/wiki/File:Poste_place_Saint-Fran%C3%A7ois.jpg) | Gzzz | CC BY-SA 4.0 | 2020-07-13 |
Ref-view photos (see `reports/realism/research.md`):
- st-francois-1: *UBS et église place Saint-François.jpg* (Gzzz, CC BY-SA 4.0)
- st-francois-2: *Vue de l'église réformée Saint-François (Lausanne), avril 2019.jpg* (Benoît Prieur, CC0)
- st-francois-3: *Banques Saint-François Lausanne (1).jpg* (Gzzz, CC BY-SA 4.0)

## Visual QA w9 fixes

Before and after shots are in `qa-before/` and `qa-after/` (views `qa-*` in `views.json`).

- **stfrancois-01 (floating truss and blocks over the church):** the belfry stage was decorated along the whole LOD2 east facet, which continues 23 m past the tower. It is now clamped to the tower span. The LOD2 slivers above the belfry top are dropped.
- **stfrancois-02 (box floating over the Poste roof):** LOD2 has a 16 × 3.6 m box at 526.8–530.4 m with no support under it. It is dropped.
- **stfrancois-13 (inside the BCV avant-corps):** riders could enter the 0.5–1.5 m strip between the cadastral footprint and the LOD2 wall. Facade-gap polygon colliders now cover these strips, except where a ridden way crosses (`noGap` in design.mjs). The robot results near the square are unchanged.
- **stfrancois-28 (black church windows):** the leaded windows now have stained-glass quarries in varied tints between the leads.

## Visual QA w10 fixes (stfrancois-w10-01)

After shots are in `w10-after/`. The before image is `reports/visual-qa/w10/stfrancois/custom/u04-poste-corner-bcv-colonnade.png`.

- **Gap at the Poste north-west corner:** a 32 m LOD2 wall sliver lies 2.02 m from the footprint, just beyond the massing tolerance of 2.0 m, so it was dropped. The tolerance is now 2.6 m.
- **Poste stone colour:** toned to a greyer limestone (`#aaa598`).
- **UBS portico ("colonnade"):** it is now one continuous dark loggia behind free-standing columns, with a shopfront in every bay and the entrance in the middle bays. Before, each bay was a separate 2.6 m deep recess, and from an angle the side walls between bays read as solid stone.

## Round 5 (w12): Chapelle de Guillaume Tell

flon-w12-14: the chapel on the Esplanade de Montbenon (footprint 874, found by the pipeline under
`design.mjs` CHAPEL.at) is now a hand-built model, `src/world/hero-stfrancois/chapel.js` (about 1.1k triangles,
in both LOD groups, same 6 materials). It has ochre freestone ashlar on a plinth, a pyramidal tile roof to the
LOD2 apex (500.05 m) with hip ridges and a copper finial, and a porch avant-corps with a gable, an archivolt, an
iron gate and steps. Mercié's Tell stands in the dark behind the gate. The sides and back have barred windows,
and the fountain is on the east wall. The steps and the fountain trough have small colliders. Shots are in
`reports/fix-w12/heroes/after/flon-w12-14-*.png`.
