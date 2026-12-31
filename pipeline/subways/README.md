# Subways for people on foot (w19)

    .venv/bin/python -W ignore pipeline/subways/build.py     (under a second; after stairs, walls, ground and metro)

`subways.json` (by hand: lines, widths, what each end is, where the levels come from) → `public/data/subways/subways.json`, drawn and made solid by
`src/world/subways/`. The ends are not numbers but things: the foot of a flight (`pipeline/stairs`, with `tube: 1`), of a cut (`pipeline/metro/wells.py`, end
`tube`; an end given as [0, 0, 0] takes its place from there), a headwall (`SUBWAYS` in `pipeline/walls/build.py`), an opening in a wall or a house. Move a stair, and its subway follows. `test/subways.test.js`
rides through each one both ways.

Measured (laser points of 2025): the levels at the ends and what lies in the open. **Not measured, because nothing can see it:** the floor between the
ends (straight), widths (the opening's or the map's), heights (2.3 to 2.5 m), tiles or concrete, the lamps.

## The public ones, from open air to open air

| Way(s) | Where | Mouths, level (m) | Before | Now |
|---|---|---|---|---|
| 44860515 | Place Chauderon (report 34) | (-695, -1011) 488.7 · stair 435635576 488.75 · terrace (-732, -1002) 486.3 | shut · recess · wall | through, 54 m and a branch |
| 5118829 | Saint-François, Tunnel Ouest | stair 490.5 · stair to the Petit-Chêne 488.9 | dark ends | through, 48 m |
| 46259353, 173079354, 338140491/2 | Saint-François, Tunnel Est | stairs 490.2 and 490.3 · side door in the stair at the kiosk 491.8 | dark ends | through, 27 m and a branch of 18 m |
| 1020321628, 26486458, 1492555151 | Chauderon, under the square to the yard | stair 488.3 · yard (-638, -1008) 488.65 · ramp (-593, -1002) 490.05 | dark end · wall · wall | through, 37 and 48 m |
| 25459887, 86046815 | Passage des Jumelles | stair 488.9 · stair in the court (-482, -935) 490.5 | dark end · nothing | through, 40 m, 10 steps inside; the court's stair is new |
| 1088119041/40 | Vigie | stairs 475.9 and 475.2 | dark ends | through, 23 m. Its doors to the platforms of the m1 (1088119039/42) are not built |
| 126785734 | Place du Tunnel to Riponne | (122, -1255) 514.9 · (179, -1251) 516.15 | wall · wall | through, 56 m |
| 44180386, 44660100 | Gare, western subway | stair (-415, -383) 445.95, ramp (-408, -382) 446.0 · half way up the wall over the Rue du Simplon (-442.5, -243) 443.5, on to the footbridge of 2025 and its stairs | nothing · nothing · house front | through, 142 m; stair and ramp in the north are new. The floor falls from 446.0 to 443.5, not measured: the stairs to the platforms and those of the footbridge are as long as that takes. Seven arms (w30) to the stairs and ramps of the platforms (`PLATFORM_STAIRS` in `pipeline/metro/wells.py`) |
| 26367627 ... 637107274, 1224458670 | Gare, central subway | stair 445.75 · Place des Saugettes (-308.5, -226) 439.35, under the canopy of `src/world/simplon/` | recess · wall behind a bank | through, 134 m, 35 steps inside, beside the last 26 an escalator (drawn only); its own way to the lift (-304, -225). Since w30 a hall 10.6 m wide (`lane`: where one rides past what stands in it) with six arms to the stairs of the platforms and three lift shafts (`lifts`), fitted out after a photo of 2020 (`src/world/subways/station.js`: red panels with lit pictures, numbers of the platforms, boards). Floor under the tracks 443.6 to 443.75: 28 steps under the platforms |
| 329876641 | Flon, between the two yards (`flon-weg`) | (-287, -733) 476.2, foot of 26 steps · (-289, -727) 476.3 | shut · shut | through, 6 m; width and height of the inside are guesses |
| 61189066 | Riponne, garden court | stair 61189065 501.4 · court 501.0 | recess · wall | through, 3 m |
| 688002505 | Jordils, ramp to the m2 | station 393.0 · Avenue d'Ouchy (-476, 511) 395.05 | shut · house front | through, 33 m |
| 1223205797 | Vennes | stair 488.05 · street 485.15 | recess · nothing | through, 6 m, 17 steps |
| 1034154437, 1034154456 | beside the Tunnel de la Fraisse | (-548, -355), (-578, -309) | open | open (w16) |
| 5119059 | Escaliers du Marché | 509.2, 510.4 | open | open (w17) |
| 1375898179, 305580595, 220400830 | level ways under a house or a deck (320, -1150), (-390, -207), (-454, -4) | on the ground | open | open: checked on foot, nothing stands in the way |

## Not built

| Way(s) | Where | Why |
|---|---|---|
| 1068978963 | stair 61123307 (-10, -1255) into the house | 8 m down in 11 m inside a house; how it runs is not known |
| 338940767, 1492555150, 1492555145 | Chauderon, arms to the bus platforms | their far ends are filled or under the platform roof in the survey |
| 313989605, 345760467, 52064918 and the ways from the central Gare subway to the metro, the shops and the hall of the eastern pavilion | under the station building | what lies behind them is not built |
| 126797959, 126797960, 126797954 | Riponne, metro hall | the stairs end at the doors of a hall that is not built |
| 416720787 | under the m1 at (-1206, -862) | 5 m of stairs under the track, seen by nothing |
| 1111866878 | Terrasse Jean-Monnet (-355, -838) | stair house, 14 m between its two ends |
| 86046728, 86046717, 86046782 | Passage des Jumelles, upper part | stairs inside a house |
| 1349519256, 61454011, 991748204 | Rue des Deux-Marchés | building passages, not of this group |
| 956063203 | Bellerive | only one of its stairs is mapped |
| 61456950, 1086372821 | (-54, -1028), a stub of 1.6 m | car park; leads nowhere |
| flights 333350263, 921831491, 329706105 | end at a wall | no way is mapped behind them: probably doors |
