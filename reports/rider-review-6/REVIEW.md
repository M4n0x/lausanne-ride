# Ça monte · rider review 6

The closed grip works in the fixed build. The **left cuff on stairs** and **right middle finger mid-pull** give the hands away.

[Capture script](capture.mjs) · port 4301 · 1600 × 900 · live rides and posed details. [60 Hz measurements](metrics.mjs) use skinned vertices against the grip cylinder and blade and saddle triangles. Wrist bend runs from forearm to middle knuckle.

| Rank and frame | What breaks the illusion | Change to try |
|---|---|---|
| [1](images/20-push-first.jpg) <br><img width="180" src="images/20-push-first.jpg" alt="View 1"><br>[First person on stairs](images/20-push-first.jpg) | The left cuff opens at a 79° wrist bend on 32° stairs. | In `src/player/rider/pose.js` try left `pushHint` (0.3, −0.6, 0.8) for [46° bend](limits.mjs). Blend elbow swivel continuously to prevent flips. |
| [2](images/r9side.jpg) <br><img width="180" src="images/r9side.jpg" alt="View 2"><br>[Brake reach](images/R2.jpg) → [pull](images/r9side.jpg) → [held](images/R30.jpg) | Both index fingers clip 2.4 mm at 33 ms. At 150 ms the moving blade is 10.2 mm from the right middle finger. | In `pipeline/rider/grip.py` solve 3 mm clearance on reach, then pad contact at 0%, 50% and 100% blade travel. In `pose.js` interpolate those poses on the lever’s 0.4–1 pull curve. |
| [3](images/08-road-first.jpg) <br><img width="180" src="images/08-road-first.jpg" alt="View 3"><br>[Riding](images/08-road-first.jpg) · [turning](images/14-turn-first.jpg) | Coasting, the eye midpoint sits 108 mm above and 86 mm ahead of `getEye`. | In `src/player/bike-model.js` transform (0, 101, −88) mm by the loaded Head pose. Skip the extra 30 mm advance in `camera-rig.js:firstStep` for this avatar. |
| [4](images/cross.jpg) <br><img width="180" src="images/cross.jpg" alt="View 4"><br>[Getting off](images/cross.jpg) | At 100 ms the right lower leg cuts 16 mm into the seat tube. Left knee locks at 4° for six frames. | In `pose.js` lift the right ankle before crossing at (0, 740, 110) mm over the low tube. Reduce hip lift 100 → 75 mm as the left foot lands. |
| [5](images/saddle.jpg) <br><img width="180" src="images/saddle.jpg" alt="View 5"><br>[Pushing](images/elbow.jpg) · [saddle](images/saddle.jpg) | Little finger sinks 18.2 mm, thumb 8.7 mm. Palm floats 4.5 mm. | **Patch** moves the target right 3.1 mm and down 6.8 mm in `bike-model.js`, rotates the palm and changes right `pushHint` in `pose.js`. Wrist 58° → 29°. Palm, index and pinky within 0.6 mm. Ring finger still 7 mm clear. |
| [6](images/heel.jpg) <br><img width="180" src="images/heel.jpg" alt="View 6"><br>[Stop](images/stop.jpg) · [sole at ground level](images/heel.jpg) · [launch](images/start.jpg) | Left toe sinks 16.8 mm on level ground, then rises 65 mm on launch frame one. | **Patch** fixes depth. In `pose.js` increase the planted ankle offset 104 → 121 mm. Residual depth 0.1 mm. Ease the first 80 ms of foot lift in `bike-model.js` separately. |
| [7](images/seat.jpg) <br><img width="180" src="images/seat.jpg" alt="View 7"><br>[Rear](images/back.jpg) · [profile](images/seat.jpg) | Saddle protrudes despite 29 mm trouser overlap. Elbows look stiff coasting at 31° but flex 45–48° pedalling. | In `pipeline/rider/fit.py` shape trousers to 3 mm compression and restore 15 mm rear volume. Try 2° more coasting lean in `bike-model.js`. |
| [8](images/face.jpg) <br><img width="180" src="images/face.jpg" alt="View 8"><br>[Sun](images/front.jpg) · [shade](images/shadow.jpg) · [face](images/face.jpg) | Skin looks waxy in sun. Eyes and hem stay fixed. Left stripe stops at 57.5% of the 276 mm forearm. | In `fit.py` raise facial roughness 0.56 → 0.64 and mirror the last 90 mm of stripe in `mend_stripe`. Retain lid weights in `mesh.py` for 10 mm blinks. Allow 3 mm hem motion. |
| [9](images/vents.jpg) <br><img width="180" src="images/vents.jpg" alt="View 9"><br>[Helmet](images/vents.jpg) | Jagged ends on 11.5 mm recesses. | In `pipeline/rider/gear.py:helmet` space rows ≤2 mm near vent ends and blend colour across the lip. |

## Photo test

- **Chase — close.** [Moving off](images/metres.jpg), [cruising](images/07-road-chase.jpg) and [turning](images/13-turn-chase.jpg) read as a cyclist. The exposed saddle and stiff pack stand out on inspection.
- **First person — passes on the flat at game size.** The hands stay planted, even [in shadow](images/15-turn-top.jpg). Stairs fail at the cuff.
- **Close-up — fails.** The finger path, saddle contact, glassy eyes and helmet edges give it away.

## Keep

[Palms, thumbs and all four fingers](images/R0.jpg) sit 0.36–0.38 mm off the leather at rest. Keep the opposed thumbs, [one left](images/L30.jpg) and two right braking fingers, and zero forearm stretch at [both](images/lock-1.jpg) [locks](images/lock1.jpg). Keep the [shoe alignment](images/shoes.jpg), 15° ankle excursion, 3.5 mm flat pedalling hip rise, [climbing lean](images/climb.jpg) and [strap contact](images/pack.jpg).

[Unapplied patch](proposed.patch) · [17/17 tests](tests.log) in a temporary copy with only the rider and bike-model test files. Seven draws, 74,776 triangles, no material or shader changes. [Before](metrics.log) and [after](trial.log) are numerical checks. Pictures show the original build.
