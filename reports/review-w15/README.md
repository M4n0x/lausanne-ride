# Full review, waves 15 to 17

23 and 24 December 2026. Goal: better pictures and a faster game. Agents went over every part of the city, compared it with
photos, the aerial picture and the laser survey, and fixed what they found. Each folder here holds one agent's report.
"Before" is wave 14 (commit 951d7f3), "now" is the commit that adds this page.
The patches some reports mention are all applied and not kept here, except `walls-survey/`, which is a next step.

## Numbers

| | before | now |
|---|---|---|
| Frame time (1728 × 1117 window at pixel ratio 2): Gare / Flon / Ouchy | 17.2 / 21.7 / 18.8 ms | 10.9 / 11.0 / 11.9 ms |
| Old town / Saint-François / lake | 20.9 / 18.2 / 17.4 ms | 12.7 / 13.5 / 13.6 ms |
| Longest freeze after the start, first visit | 3.1-3.4 s | 0.08-0.13 s |
| Loading screen, first visit, no network limit | 3 s | 7.7 s |
| First picture at 25 / 10 Mbit/s, later visits | 5.2 / 11.7 s | 4.9 / 8.9 s |
| Turning shadows on or off, first time | 11-12 s without a sign | about 2 s with a message |
| Robot, 850 km, complete run (same robot on both) | 116 spots | 44 spots |
| Ledges among them | 57 | 10 |
| Streets more than 25 cm off the survey | 3.1 of 142 km | 0.39 km |
| Paths more than 25 cm off the survey | 3.2 of 161 km | 1.4 km |
| Bridge ends: points more than 15 cm off the deck | 34 % | 10 % |
| Views in which one sees through the city, of 50,728 (`tools/hole-scan.mjs`) | 37 (wave 15) | 1: a corner of 2 × 5 pixels in deep shade |
| Front doors that float more than 30 cm over the street | 42 | 3 |
| Blank façade panels | 147,000 m² | 59,000 m² |
| Plates and lanterns without a wall behind them | not measured | 0 of 789 |
| Walls whose back ended over the ground behind them | 4.1 of 23.3 km (found at the end of wave 17) | 0 |
| Walls whose front ended over the ground before them | 0.56 of 22.5 km, 63 gaps in plain view | 0, or a metro line, a path or another wall is below |
| Views in which a surface glitters, of 4,160 (`tools/speckle-scan.mjs`, value over 30) | 605 (at the end of wave 17) | 105: passing trains and cars with their shadows, railings, hedges, rough plaster seen from 2 m |
| Walls that lay over another wall of the same building | 16,800 m² | 2,900 m², nearly all of it alike |
| Tests | 397 | 461 |

The complete scan for holes found ten views on the build before the last; those ten were looked at again on the last one, whose only
change is more faces: feet of walls, and steps of 1 to 20 mm between pieces of the ground beside them. One is left, and one was a
reflection in the lake. The bridge numbers include two footbridges that end on roof terraces, where nobody rides off (4 % of the points).

## What changed

- **Light:** sun, sky, clouds and shadows set against photos; roofs and walls as bright and as warm as in the aerial picture.
- **Buildings:** façades by period, chimneys, dormers and the 194 flat roofs that were missing; churches with their windows;
  houses that were open at the back are closed; no roof hangs over nothing any more.
- **No glitter:** tiles, grass blades and ivy leaves were laid along an imprecise direction and measured from the middle of the
  map, so out there every pixel landed on a different one: roofs, lawns and banks were grain that changed with every metre. Now roofs
  have clean rows, lawns have tufts, ivy has leaves. The rooms behind the Flon's shop windows are sharp for a similar reason.
- **Ground:** streets and paths read the half-metre survey (`pipeline/terrain/surface.py`). Real slopes instead of 14 km of
  concrete walls that do not exist, and real walls where the survey shows them.
- **Bridges:** 49 bridges and stairs on their surveyed line and at their measured width, with abutments and pavements that meet
  the street. Pont Bessières, Grand-Pont, Pont Chauderon, Pont Marc-Dufour and the footbridges.
- **Tunnels and passages:** Tunnel de Chauderon with its underground junction, the passage at Montbenon, the subway at Place
  Chauderon, 55 passages through houses, and the passage of the Escaliers du Marché under the Rue Pierre-Viret.
- **Water:** the Vuachère is open to the lake, the landing stage at Ouchy stands at its height, the bike no longer sinks into quays.
- **People and rider:** scanned avatars with walks from motion capture; the rider's hands, sleeves and legs reworked.
- **Speed and robustness:** less overdraw, no lake mirror when no water is in view, all shaders ready before the first picture,
  the page recovers when the graphics driver restarts.

## How the frame times were measured

Every version alone in its own browser, in turns, three rounds, median; the clock stands still while measuring
(`perf/bench/lib.mjs`). Two pages open side by side in one browser disturb each other, so `cmp.mjs` with three versions is
only good for a first look.

The last comparison with the published version paid off: at the Flon a frame had gone from 12.3 back up to 17.1 ms while the pictures
got better. The ground has openings for tunnels and metro stairs, its material cuts them out, and a cutting material
shades everything it covers, also what houses hide. With the new tunnels 25 squares of 250 m used it instead of 10. Now only
the triangles beside an opening do (`splitAtHoles`), and the ground is drawn last. Same pictures, 11.0 ms.

## What stays open

- Walls: most still come from the 2 m ground. Tracing them all in the half-metre survey is prepared (`walls-survey/`).
- The roof garden beside the Pont Chauderon has folded lawns, and the pavement at that bridge's north-west end falls off as a slope.
- The lane to the garage at the Grand-Chêne ends on a slope instead of a wall; the service road off Rue de Genève (way 25507651) climbs
  up to 3 m at its end, where a garage door should be.
- Greenway 921499181 is 2 to 3 m too low over 250 m. The hospital's yards are coarse.
- Building 2834 was drawn from the 2020 model and seems to be gone in 2025; building 2656 has the wrong colours.
- On ordinary screens (pixel ratio 1), paving seen almost edge-on behind a parapet can show through it as a hairline: streets win 4
  pixels against the ground (`GROUND_OFFSET`). Measured in 360 views: with less, the ground shows through the streets.
- The rider's wrist bends too far at full left lock on stairs; in first person the sleeve hides most of the left hand there.
- One window at street level flickers (building 459): its sill and the street agree to a millimetre.
- Measured on one Mac with Chrome only. No other browser and no weaker graphics card was at hand.
