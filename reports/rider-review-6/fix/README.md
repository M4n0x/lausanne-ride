# Fixes for rider review 6

`rider.patch` is made against commit 226a95a. Apply it with `git apply`, then copy the files listed in `data-files.txt`
(`rider.bin.gz` and the code belong together: 58 bones instead of 56). Pictures: [in the game](before-after-game.jpg),
[close up](before-after-close.jpg).

| # | Finding | Before | After |
|---|---|---|---|
| 1 | Left wrist on stairs, bar straight | 79° | 39–40° (at most 46° from −26° to +34° of slope) |
| 1 | Elbow, largest step per picture while weaving | 29 mm | 32 mm, no flip |
| 2 | Fingers to the lever on the way over | 2.4 mm inside | 2.9 mm of air or more |
| 2 | Pads while the blade moves | right middle finger 10.2 mm off | all three within 0.9 mm, on the pull and on letting go |
| 3 | First-person camera to the person's eyes | 108 mm too low, 86 mm too far back (56 mm with the extra advance) | under 1 mm on a straight, level ride |
| 3 | Head disappears when switching from chase | camera 2.9 m away | 0.55 m away; it comes back at 0.57 m |
| 4 | Right lower leg to the seat tube, getting off and on | 16 mm inside | 15.9 mm clear |
| 4 | Left knee, straightest | 4° | 12° |
| 4 | Foot lift on moving off, largest step per picture | 65 mm, in the first one | 10.9 mm, 1.3 mm in the first one (up to 36 mm in mid-lift when that pedal is at the top) |
| 5 | Hand on the saddle | little finger 18.2 mm and thumb 8.7 mm inside, palm 4.5 mm off | all five within 0.2 mm, palm 0.6 mm off |
| 5 | Planted foot | 16.8 mm in the ground | 1.3 mm above it |
| 6 | Trousers inside the saddle | 29 mm | 3 mm, and fuller behind: they now reach as far back as the saddle |
| 6 | Elbows when coasting | 31° | 38° (pedalling 51°; climbing 70° as before) |
| 6 | Hip rise, flat pedalling | 3.5 mm | 3.5 mm; hip height on the saddle not changed |
| 7 | Helmet vents | jagged ends | round ends, colour runs over the lip; 9,984 triangles (10,052) |
| 7 | Left stripe | ends at 57.5 % of the forearm | runs to the cuff |
| 7 | Facial roughness | 0.56 | 0.64 |
| 7 | Eyes | fixed | blink every 1.5 to 6 s, lids move 9 mm |

## How

- **Proposed patch**: taken, with changes. The palm sits 3 mm lower, and the fingers are solved on the saddle's own surface.
  Its left elbow hint is not used, because it made the elbow swing in front of the chest. Instead the hand turns round the
  grip and the person walks further behind the bar uphill.
- **Brake**: a middle finger does not fit through the gap between grip and blade. The hand now rolls back up to 27° for a
  moment, as people do. The visible reach takes about 0.15 s; braking itself is not delayed.
- **First person**: with the eye in its real place, the near plane (0.25 m) cut the sleeve open on stairs. It is 0.06 m while
  the camera is in the head and the depth buffer is reversed. The view also looks 2° further down.
- **Also fixed**: trousers no longer come through most of the jacket's hem.

## Checks

401 of 401 tests pass, 4 of them new (brake path; stairs and saddle hand; getting off and planted foot; eyes and camera change).
Seven draw calls, 48,472 rider triangles (48,510), no new shader programs. Model update 0.007 ms per picture, as before within
0.0005 ms. No GPU benchmark was run. `?q=low` and a missing file (simple body) were tried.

## Not solved

- With the bar turned fully left while pushing on stairs, the left wrist still bends up to 62°.
- On steep stairs in first person the sleeve hides most of the left hand, because the arm points away from the eye.
- The left stripe has a small step at the fold above the cuff, and the hem still has a slight notch on the right.
- The hem does not move. It would need extra bones or a shader change.
