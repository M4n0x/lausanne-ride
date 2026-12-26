# POI QA — rider "cite" (Cité hill), live build 4b8a62b, 2026-12-22

1280×720, headless Chromium on the real GPU (ANGLE Metal). 62 screenshots plus one screenshot-free probe of the terrace edge.
No `game.errors` or console errors in any run. 60 fps at the cathedral dock (not measured elsewhere).
Highest draw-call count seen: 264 (Rue de la Barre, about 159,-1200; 2.08 M triangles).

## 1. Cathédrale de Lausanne
**Verdict: recognisable from the air (spires, lantern tower, hilltop), blank up close, and the terrace can trap you.**
- CITE-01 (blocker): ride off the terrace and you cannot get back.
- At bike height the west end is a smooth blank wall: no porch, portal, rose window or belfry openings (known #7).
- Position, scale and place card look right. Cathédrale dock: no new problem.
- Shots: `shots/c08-aerial-sw.png`, `c11-aerial-nw-porch.png`, `c17-ride-west-porch.png`.

## 2. Château Saint-Maire
**Verdict: the right shape in the right place, but it misses its signature brick.**
- CITE-06 (no brick top, machicolations or windows), CITE-07 (painted cars on the square).
- Château dock: no new problem. Label and place card are right.
- Tunnel dock: CITE-05 (road patches), plus known #12. Nord dock: rode off cleanly.

## 3. Escaliers du Marché
**Verdict: broken beyond the known stair geometry: a roof lies on the path, the climb stalls and the upper passage is blocked visually.**
- CITE-02, CITE-03, CITE-04.
- Bottom end (Rue Mercerie / Palud) joins the street without a step or gap on the ride up. HUD street name, label and card are right.
- The upper flight around (35..45,-925..-934) does have modelled steps and can be pushed up (`shots/e18-upper-up.png`).

## Connecting streets
Rue Cité-Devant and Rue Cité-Derrière rode cleanly end to end in the stretches tried (only known #2 and #4).
Rue de la Barre: clean on the stretch tried (159,-1208 → 159,-1200).

## Ranked issues

| id | severity | owner | where | wrong vs. expected | screenshot | suggested fix |
|---|---|---|---|---|---|---|
| CITE-01 | blocker | bike-physics | Cathedral terrace, SW edge: x=46, z=-891 (start 60,-900, heading -2.6)<br>`https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=60,-900,-2.6` | Hold W for 8 s: the bike goes over the terrace edge (525.7 → 518 m) and wedges against the retaining wall at (45.9,-891.6). W, S, A and D no longer free it, and R respawns on the same lower ledge (49.5,518.4,-889.7). In the tries after R the bike never got back up. Straight rides on headings 3.5–4.3 from (55..62,-898..-905) also go over the edge. Should be: a solid parapet; R must return to the terrace. (Menu/dock teleport as an escape was not tried.) | reports/poi-qa/cite/shots/c19-terrace-edge.png<br>reports/poi-qa/cite/shots/c21-terrace-push.png<br>reports/poi-qa/cite/shots/c24-after-R.png<br>reports/poi-qa/cite/shots/c26-terrace-edge-aerial.png | Add a wall collider along the terrace retaining wall; make "last safe" respawn skip samples after a drop or on a spot the bike cannot leave. |
| CITE-02 | major | buildings | Escaliers du Marché, x=0..13, z=-892..-903 (heading 0.85)<br>`https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=0,-892,0.85` | A long terracotta roof (it looks like the stairway's covered roof) lies at walking height along the path. Riding up, the rider sinks into it to the neck, with no collision. Should be: a wooden roof on posts about 2.5 m above the steps. | reports/poi-qa/cite/shots/e17-under-roof.png<br>reports/poi-qa/cite/shots/e08-mid-passage.png<br>reports/poi-qa/cite/shots/e15-roof-slab-aerial.png | Lift this roof mesh above the stair profile (or drop it and model a canopy), after matching it to the OSM steps ways. |
| CITE-03 | major | terrain | Escaliers du Marché, lower flights: x=-2, z=-886<br>`https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=-22,-853,0.6` | Steering along the OSM stair line from the Palud end, the bike stalls in a trough at (-1.9,-885.9), grade +55 %, with W+Shift held for over 5 s (4 of 17 waypoints reached). The step slats sit at odd angles beside the path. This adds a ridability failure to known #3. Escape from that exact spot was not tested. | reports/poi-qa/cite/shots/e14-follow-end.png<br>reports/poi-qa/cite/shots/e16-up.png | Carve the terrain to a monotonic stair profile along the steps ways and check it with a path-following ride. |
| CITE-04 | major | buildings | Escaliers du Marché, upper passage: x=38..45, z=-931..-935<br>`https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=58,-937,-1.73` | Riding down from the cathedral, a free-standing grey wall slab and a brown roof polygon hang across the stair passage. The bike passes through, and the rider disappears behind the slab in chase view. Should be: an open arch or passage. | reports/poi-qa/cite/shots/e05-top-down.png<br>reports/poi-qa/cite/shots/e18-upper-up.png | Cut the passage (OSM tunnel way) out of this building, or remove the inner faces. |
| CITE-05 | major | roads | Place du Tunnel, about x=60..110, z=-1255..-1290<br>`https://m4n0x.github.io/lausanne-ride/?cam=62,521.7,-1250,92,512.7,-1272` | The asphalt is broken up by dozens of irregular beige patches where the ground pokes through the road surface. Should be: continuous asphalt. | reports/poi-qa/cite/shots/h15-tunnel-road-patches.png<br>reports/poi-qa/cite/shots/h11-dock-tunnel-aerial.png | Lower the terrain under road ribbons at this junction, or lift/polygon-offset the road mesh. |
| CITE-06 | major | landmarks | Château Saint-Maire, x=138, z=-1175<br>`https://m4n0x.github.io/lausanne-ride/?cam=128,538.5,-1128,140,548,-1175` | The square keep, hip roof and corner turrets are there, but the whole castle is one flat beige: no red-brick upper storey, no machicolations and no windows. A local knows it by the brick top on a stone base. Large dark recessed rectangles on the west annex read as garage doors. | reports/poi-qa/cite/shots/h16-chateau-street-south.png<br>reports/poi-qa/cite/shots/h07-aerial-nw.png<br>reports/poi-qa/cite/shots/h05-west-side.png<br>reports/poi-qa/cite/shots/h02-from-south.png | Tint the upper third brick red, add a machicolation band under the eaves and a few small windows. |
| CITE-07 | minor | ground-imagery | Place du Château, around x=150, z=-1140<br>`https://m4n0x.github.io/lausanne-ride/?cam=200,590,-1100,138,535,-1175` | Parked cars from the aerial photo are painted flat on the square, around the dock and under the road ribbons. Should be: plain paving. | reports/poi-qa/cite/shots/h06-aerial-se.png<br>reports/poi-qa/cite/shots/h07-aerial-nw.png | Inpaint or tint the square polygon instead of showing raw imagery. |
| CITE-08 | polish | hud | Seen from the Escaliers top (x=40, z=-934) and in static views around the cathedral<br>`https://m4n0x.github.io/lausanne-ride/?cam=150,528,-915,110,534,-925` | Landmark labels draw through walls and roofs (e.g. "Tour Bel-Air" over the stair passage; "Palais de Rumine" on a blank cathedral wall). | reports/poi-qa/cite/shots/e05-top-down.png<br>reports/poi-qa/cite/shots/c15-east-apse.png | Fade or hide a label when a building blocks the line of sight. |
| CITE-09 | polish | hud | Anywhere, press C (seen at 111,-912)<br>`https://m4n0x.github.io/lausanne-ride/?skipIntro&spawn=125.2,-910.4,-1.421` | The camera toast is in French ("Caméra : première personne") while the rest of the HUD is in English. | reports/poi-qa/cite/shots/c03-approach-east-fp.png | Use one language for HUD toasts. |

## Known issues seen
- #2 dunes/spikes: Place de la Cathédrale (111,-912); bank below Esplanade du Château (131,-1135, `h16`, `h14`); wall bases on Cité-Devant.
- #3 Escaliers: lower flights (-8..13,-876..-903).
- #4 cardboard façades: Rue Cité-Derrière (178,-1066), Rue Cité-Devant (112,-1050), Rue Mercerie.
- #6 brown railing: cathedral terrace (45..70,-890), a wide band when the camera is near it (`c19`); a thin floating rail over the stairs seen from (30,-945) (`c13`).
- #7 plain boxes: cathedral west front (65,-938).
- #12 spawn/camera: Tunnel dock (51.5,-1269.5): holding W rides into the racks and tree, about 5 m in 4 s (`h13`).
- #13 smeared imagery: slope below the cathedral terrace (`c26`).
- #14 HUD: "Off the street" at the Château dock (157,-1135) and on the terrace (52,-895); label cut at the top edge on Cité-Devant (`h02`).
- #15 trees: square trunks and repeated shape on the terrace and at the docks.

Scripts used: `shots/lib.mjs` and `shots/{cath,chat,esc}*.mjs`, `shots/probe.mjs`.
