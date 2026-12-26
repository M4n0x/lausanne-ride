# POI QA: vieille-ville

Live build `4b8a62b` at https://m4n0x.github.io/lausanne-ride/, headless Chromium on Metal, 1280×720.

## Place de la Palud
**Verdict: you can tell it is an old-town square with a fountain, but a local would not find the Town Hall or the clock.**
- OLD-02 Town Hall has no arcades or identity. OLD-03 animated clock missing. OLD-10 dark passage through the Town Hall.
- The fountain is a grey basin and stub with no statue of Justice and no colour, although the place card says "colourful" (known 7).
- Fine: position, slope, name card, `palud` dock and check-in prompt. Fountain and dock do not block the square.

## Palais de Rumine / Place de la Riponne
**Verdict: the footprint, towers and red roofs are recognisable from the air; at street level it is a block behind mounds, and the Riponne road is broken.**
- OLD-01 west road torn up by terrain. OLD-04 no front stair or entrance. OLD-07 windowless blocks opposite. OLD-09 stray slab. OLD-11 wrong street name. OLD-12 sandy square.
- Fine: label, place card, `riponne` dock placement and check-in prompt. The middle of the square rides smoothly.

## Église Saint-François
**Verdict: the best of the three. Right place, size and silhouette (tower, spire, turrets); blank walls and patchy road spoil it up close.**
- OLD-05 paving through asphalt. OLD-06 no windows or portal. OLD-08 hollow block to the south.
- Fine: label, place card, `st-francois` dock and check-in prompt, approaches from west, east and north.

## Docks
`palud`, `riponne`, `st-francois` and `ours` all render, sit on the ground and show the check-in prompt. I did not press E to check in, and saw no dock-specific bug.

## Connecting streets
Rue de Bourg, Rue du Pont, Rue Centrale, Rue Madeleine and Rue William-Haldimand (the "Rue Haldimand" of the brief) show correct names. Short rides on Bourg, Pont, Centrale, Madeleine and Haldimand met no invisible wall. Escaliers du Marché was not re-tested (known 3).

A scan of road centrelines against the collision world (x -130..90, z -1120..-540) found no named street substantially blocked. The heavily blocked ways were mostly unnamed ones inside the Rumine footprint, plus one unnamed pedestrian way around (76,-727) that I did not visit.

## Performance and errors
60 fps in the three places sampled with a frame counter (Palud, Riponne, Saint-François). 79 to 265 draw calls, 1.2 to 2.1 M triangles. No console errors and `__game.errors` stayed empty.

## Ranked issues
| id | severity | owner | where | what's wrong / should be | screenshot | suggested fix |
|---|---|---|---|---|---|---|
| OLD-01 | major | roads | x=-84, z=-1055, h=4.71 · https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-84,-1055,4.71 | The road along the west side of Place de la Riponne is broken up: paving humps rise through the asphalt, the street turns into torn brown shards, and zebra crossings lie over mounds (ride west: HUD altitude 500 to 502 m, grade +7 %). Should be a continuous, smooth street. | [riponne-slab-after.png](shots/riponne-slab-after.png)<br>[riponne-west-beam.png](shots/riponne-west-beam.png)<br>[riponne-road-top.png](shots/riponne-road-top.png) | Condition the terrain under this road corridor (and the parking entrance) so the road ribbon sits above it everywhere. |
| OLD-02 | major | buildings | x=-70, z=-842 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-50,493.5,-846,-90,496,-838 | Hôtel de Ville is unrecognisable: a flat façade with the same square windows as its neighbours. No ground-floor arcades, no entrance, no clock. The place card names the Town Hall. | [palud-townhall.png](shots/palud-townhall.png)<br>[palud-townhall-high.png](shots/palud-townhall-high.png) | Give the Town Hall (OSM way 44386403) a bespoke front: arcade arches on the ground floor, a clock and a distinct colour. |
| OLD-03 | major | landmarks | x=-39, z=-844 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-68,493,-843,-38,496,-844 | The animated clock of la Palud (OSM node "Horloge de la Palud", -39,-844) is missing. The wall behind the fountain is bare. It is the thing people stop to watch here. | [palud-clock-side.png](shots/palud-clock-side.png) | Add a clock face with a figure niche on that wall, ideally with a short hourly animation. |
| OLD-04 | major | landmarks | x=-15, z=-1045 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-85,507,-1035,-20,508,-1040 | Palais de Rumine front has no monumental staircase, terrace, arches or entrance. The palace rises from lumpy mounds with flat stair-stripe patches painted on them, behind a plain retaining wall. From the Riponne it reads as an office or hospital block. | [rumine-front-facade.png](shots/rumine-front-facade.png)<br>[rumine-front.png](shots/rumine-front.png)<br>[rumine-aerial-sw.png](shots/rumine-aerial-sw.png) | Model the front stair and terrace with a flat forecourt, and add an arched entrance and loggias to the west façade. |
| OLD-05 | major | roads | x=-20, z=-582 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-20,515,-570,-20,494,-582 | Ragged cobble polygons punch through the asphalt on Place Saint-François (also at Rue Centrale / Rue du Pont around -30,-750). Very visible while riding, in chase and first person. | [stf-road-top.png](shots/stf-road-top.png)<br>[stf-app-e2.png](shots/stf-app-e2.png)<br>[pont-n.png](shots/pont-n.png) | Clip the paving and terrain under road ribbons, or raise the ribbons / use polygonOffset. |
| OLD-06 | major | buildings | x=-45, z=-640, h=3.14 · https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-45,-640,3.14 | Église Saint-François has blank walls on every side: no Gothic windows, rose window, buttresses or door. Riding up to it you face a plain beige slab. (Roof, tower, spire and turrets are good from above.) | [stf-from-n.png](shots/stf-from-n.png)<br>[stf-aerial-ne.png](shots/stf-aerial-ne.png)<br>[dock-stf-aerial.png](shots/dock-stf-aerial.png) | Add pointed-arch window and portal decals or geometry for this church. |
| OLD-07 | minor | buildings | x=-125, z=-1060 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-82,504,-1045,-125,503,-1062 | The buildings facing Rumine across the Riponne (west side) are windowless grey blocks that look unfinished. | [riponne-west-beam.png](shots/riponne-west-beam.png)<br>[riponne-slab-after.png](shots/riponne-slab-after.png) | Apply the window shader to these footprints (check which building class is left without windows). |
| OLD-08 | minor | buildings | x=-45, z=-552 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-45,610,-552,-45.1,490,-554 | The big block south of Saint-François (probably the Hôtel des Postes) has no central roof: an outer ring of walls, with an aerial photo of a roof painted on the courtyard floor far below. Visible from the air. | [stf-south-block-top.png](shots/stf-south-block-top.png)<br>[stf-top.png](shots/stf-top.png)<br>[postoffice-inside.png](shots/postoffice-inside.png) | Add the missing low central roof for that building. |
| OLD-09 | minor | roads | x=-95, z=-1068 (aerial/static) · https://m4n0x.github.io/lausanne-ride/?cam=-95,525,-1090,-95,500,-1068 | A flat, untextured beige strip runs diagonally across the Riponne paving and over the end of a zebra crossing, like a misplaced slab or deck. | [riponne-road-top.png](shots/riponne-road-top.png) | Find the way or deck producing this strip (parking ramp area) and drop it or drape it. |
| OLD-10 | minor | buildings | x=-95, z=-835, h=1.57 · https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-95,-835,1.57 | Passage de l'Hôtel de Ville is nearly black inside, with untextured walls and ceiling. It is passable but reads as a glitchy void. | [palud-app-w.png](shots/palud-app-w.png)<br>[palud-app-w3.png](shots/palud-app-w3.png)<br>[passage-hdv.png](shots/passage-hdv.png) | Add ambient fill or emissive lift and a stone texture to passage walls and soffits. |
| OLD-11 | minor | hud | x=-84, z=-1055, h=4.71 · https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-84,-1055,4.71 | While riding the surface street across the Riponne the street card reads "Parking Riponne" (an underground car park way) instead of "Place de la Riponne". | [riponne-slab-after.png](shots/riponne-slab-after.png) | Exclude service and parking ways from street-name lookup, or prefer named public streets. |
| OLD-12 | polish | ground-imagery | x=-55, z=-1100, h=3.14 · https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-55,-1100,3.14 | Place de la Riponne is a uniform sandy-beige tile field with a few scattered benches. It looks like a beach or gravel lot more than the big paved market square. | [rumine-front-fp.png](shots/rumine-front-fp.png)<br>[rumine-aerial-nw.png](shots/rumine-aerial-nw.png) | Use a greyer paving for the Riponne and add some market stalls or markings. |

## Known issues seen
- **2** (dunes and ramps): foot of Rumine (-60,-1045); cobble ripple beside the Palud fountain (-45,-838); humps along the Saint-François north wall (-45,-630).
- **4** (cardboard façades): Rue de Bourg (30,-656), Rue Madeleine (-70,-900), Rue du Pont (-40,-775).
- **7** (plain boxes): Palud fountain (-49,-843), no Justice statue; Rumine (-1,-1038).
- **13** (smeared imagery): dark wavy strips along the foot of walls, Rue de Bourg (144,-645), Rue du Pont (-40,-775), Rue Madeleine (-70,-900). Could also be terrain; I did not isolate the cause.
- **14** (HUD): "Off the street" on the Riponne (-60,-1045); "Château Saint-Maire" tag drawn under the street card (-80,-1045, heading east).
- **15** (trees): all around the Riponne and Saint-François.

## Method and limits
- Spots were reached by `__game.teleport` followed by real key presses, not by one continuous ride. Aerial shots use `__game.setCamera`.
- Repro URLs use the same coordinates; I drove them through the game API rather than opening each URL.
- Landmark tags show through walls in static `?cam=` views. That is by design (occlusion runs only while riding), so it is not filed.
- I took about 70 screenshots, a little over the ~60 budget. Scripts are in `shots/` (`node ride.mjs s1.json`).
