# Round 4 fixes: terrain

Comparison sheets (before on the left, after on the right) are `compare/<id>.png`. The single shots are in `before/` and
`after/`, taken at the inspectors' teleports from `views.json`, 1600×900, on static builds served on port 4302.

What "before" contains: the same bake without stage 15 (`CC_NO_SEAL=1`), and the metro trench not yet cut. The
stairwell change is in both, because it went in before that bake. The walls agent's stage 12 changed between my bakes
too, so some differences are theirs.

## Systemic fix: façade wedges

**Numeric check.** `pipeline/terrain/facade_check.py` samples the rendered surface along every footprint edge, every
1 m. The surface is the triangulation of `src/core/heightfield.js` `getHeight`, which `geometry.js` matches. Samples
sit 0.1, 0.5, 1, 1.5, 2 and 2.5 m outside the wall.

- The reference is the street-side ground: the surface 3 m out, plus the grade from 3 to 5 m out where the ground
  falls away from the wall.
- A sample more than 0.1 m above that reference is a wedge.
- Party walls, gaps narrower than 5 m and lake-level ground are skipped.

Results (`facade-check-before.json` and `facade-check-after.json`):

| | before (start of round) | after |
|---|---|---|
| edge samples | 271,593 | 271,593 |
| wedge samples (> 0.1 m) | 39,540 (14.6 %) | 21,808 (8.1 %) after the final bake, on the re-baked footprints |
| > 0.5 m | 9,792 | 5,271 |
| > 1 m | 4,711 | 2,364 |
| > 2 m | 1,687 | 832 |
| buildings with a wedge | 3,222 of 3,802 | 2,890 |

**New stage 15, façade seal** (`condition_corridors.py`, after stage 14):

- **Inner ring.** Every vertex inside a footprint that has a neighbour outside (it shares a triangle with the street)
  drops to the lowest of its outside neighbours. That is 92.8k vertices, by 0.33 m on average. Its triangles then
  fall towards the wall instead of rising out through it.
  - It never goes below the buried wall foot (`wall_floor` = yMin + 0.5 m + margin, from FOOT_CLEAR/BURY in
    `pipeline/buildings/build.py`). Only 84 vertices are held there.
  - Passage riding cells and the lake are untouched.
- **15b, outer ring.** The DTM's building bump also spills 1–2 m past the footprint. Free vertices next to a wall drop
  to the mean of the free ground 2–3 cells out, plus the outward grade where the ground falls away. It only lowers,
  by at most 3 m: 20k vertices, by 0.48 m on average. The inner ring is then re-sealed.

`CC_NO_SEAL=1` turns the whole stage off for A/B runs.

Most of what's left is real: ground falling steeply away from walls, kerbs and terrace steps, riding cells (whose
level belongs to the roads) and stage-12 retaining walls.

## Per finding

| id | status | note |
|---|---|---|
| gare-w11-05 | improved | The mounds at the bases of the façades are gone (stage 15). The spikes through the retaining walls on the right belong to the walls agent. |
| oldtown-w11-02 | improved | The mound at the base of the right-hand building is gone. The retaining-wall cases belong to the walls agent. |
| flon-w11-06 | fixed | The mounds along the Rue des Côtes-de-Montbenon storefronts are gone. The sidewalk now meets the shopfronts flat. |
| slopes-w11-10 | improved | The ground at this façade is flat in my shot. The façade check shows the ring there lowered. |
| flon-w11-03 | improved | The stairwell shaft now covers the whole DTM pit (centre (−390, −771), r 5.2 m): a flat floor at 474.5 m and one-cell sides, with no raised rim. The rim had pushed spikes through the walls agent's rim wall. It's still a 4 m open stairwell, which is real (a spiral stair round a lift); a guard rail is for walls/props. |
| slopes-w11-02 | improved | The metro agent opened the first 30 m of the Délices south tunnel (cover < 5 m) as trench. Stage 10 now allows a 5 m cut within 60 m of a portal, so the trench is cut to rail level (rails at 406.8–412.0 m, ground within 0.15 m). The portal box sits at the end of the trench, level with the ground (`compare/slopes-w11-02-cam.png`). |
| stfrancois-w11-07 | improved | The cobble wave at the base of the dark wall is flattened. The wall, the sign slab and the bar are other layers. |
| stfrancois-w11-16 | not fixed | There's no visible change at this pose. The windows cut by sloped streets are the street's own grade against the façades. |
| ouchy-w11-02 | not fixed | The crater at (−815..−811, 667..669) is in the original DTM, at 371.1–372.4 m: below lake level, with riding cells at the bottom. It's the stair down to an underpass under Avenue de Rhodanie. Under lake + 0.5 m, cells are protected by the "lake and shoreline cells are untouched" test, so I left it. It needs walls or a portal from the walls agent or roads. My shot at the teleport doesn't show it. |
| slopes-w11-03 | not fixed | Avenue d'Ouchy runs through a 36 m tunnel (way 274137051) from (−84, −117) to (−70, −152). The ground along it is not above its straight profile, so the mounds at the portal come from the portal walls (stage 12) and the way's end corners. For walls and roads. |
| slopes-w11-13 | not mine | The sand-coloured embankments are the ground shader. |
| gare-w11-18, oldtown-w11-21, ouchy-w11-17 | not mine | Grass through paving, sand-coloured campus slopes, and an orthophoto garden: ground shader and surfaces. |
| oldtown-w11-23 | not worked | Medium, out of time. |
| stfrancois-w11-01 (for buildings) | done on my side | New stage 16 lifts the ground inside footprint 1012 (the Mon-Repos car-park roof park) to the buildings agent's lowest roof level: 1,733 vertices, by 8.1 m on average. The data is `reports/fix-w11/buildings/roof-parks.json`. The buildings agent now drops or trims 1012. |

## Tests

- `npm test`: 323 pass, 3 fail, none from the terrain:
  - Tour Bel-Air build step 137 ms, a timing check under load;
  - "73 of 1395 wall signs moved off the footprint" (signs);
  - "trees: in lake 185.6, 891" (trees). It also failed with the seal turned off.
- All the `test/terrain-corridor*.test.js` tests pass, including "lake and shoreline cells are untouched".
- Robot `--quick`: 108 actionable spots, against 106 last round. That's within the robot's noise, and the walls agent's
  stage 12 also changed between the two runs.

## Budget

No runtime change: same mesh and draw calls, and heightfield format and size are unchanged.

## For other owners

- **Buildings:** stage 15 lowers ground inside footprints to the street level, but never below the current buried wall
  foot (only 84 vertices are held there). Please re-bake buildings from this height map so `gmin − BURY` follows the
  lowered inner ring. After you remove the underground car parks (Mon-Repos, Montbenon, Riponne), tell me and I'll
  re-bake: stage 9 and the seal key on the footprints.
- **Walls:** ouchy-w11-02 (Bellerive underpass stairwell, below lake level) needs a wall or portal. So do the
  slopes-w11-03 portal mounds and the Voie du Chariot rim. In the slopes-w11-02 shot, a beige spike remains on the left
  edge of the M2 trench.
- **Metro:** your portal re-flag is done (slopes-w11-02).

- **Roads:** the Mon-Repos park paths now lie about 8 m higher, on the roof (stage 16). If your ribbons bake their y
  from the height map, re-bake that area.

## Late items

- **Mon-Repos roof park (1012) edge spikes:** fixed. Stage 16 had taken `lowest_roof_y` everywhere, including cells
  that carry the pool-hall roof (525 m against a park at about 512 m). Those stood as spikes along the back edge.
  Roof values more than 2 m above the median roof now take the median. The park is 511.6–518.2 m, and no vertex in or
  around it stands more than 1 m above all four of its neighbours. 1,174 vertices were lifted, by 4.3 m on average.
- **Rue du Grand-Pont trench next to Terrasse Jean-Monnet:** not changed. The trench is Route Hélène-Monastier
  (pedestrian way 550906292). It is its own riding profile, descending from the 491.5 m terrace level to about 487 m.
  The terrain follows that profile, with a one-cell step against the plateau. If the ramp should not be there,
  roads must change its profile. If it should, it needs a wall on the plateau edge (walls).
- **Robot step on footway 1068999150 at (−278.6, −808.6):** not fixed. The sidewalk shares 2 m grid corners with the
  Route Hélène-Monastier ramp 3 m below it. The splat gives each shared corner to the wider way, so single corners dip
  by 1–2 m along the sidewalk (s ≈ 20, 26, 30, 34 m). Stage 12's RW_RIDE_OK box lifts the upper way only between
  dips. One grid corner can't hold both levels, so a real fix needs a corner-priority rule city-wide, or physics on
  the road ribbon rather than the heightfield. I left it for this round.
- **Place de l'Europe, tram line 5:** not reproduced in the terrain. Sampled every track point within 140 m, the
  ground across ±4 m of the tracks is within ±0.1 m of the rails (worst −0.3 m at (−281, −775), ±0.5 m at
  (−401, −845)). The rocky pits and broken paving are surface textures or the ground shader.

## Bake order (all under `/tmp/terrain-pipeline.lock`)

1. run50/51: stage 15 (inner ring, then the outer ring as well).
2. run53: Voie du Chariot shaft covering the whole pit.
3. run54 (`CC_NO_SEAL=1`), for the "before" build only; restored to run53's output straight after.
4. run55: metro portal trench, after the metro agent re-flagged Délices south.
5. run56: stage 16 roof park.
6. The buildings agent re-baked from run56.
7. run57: on the new footprints.
8. run58, **final**: roof-park outlier clamp.

Every bake was followed by `pipeline/water/build_quays.py` and `pipeline/landmarks/build.py`. The final log is
`bake-final.log`. Façade check after the final bake: see `facade-check-after.json`.
