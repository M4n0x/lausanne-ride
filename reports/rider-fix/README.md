# Rider fix (hands first)

Files changed: `src/player/bike-model.js` and the first-person part of `src/player/camera-rig.js`. I kept the camera agent's collision and tree work in `camera-rig.js`. Nothing is committed.

**Before/after sheet:** [before-after.png](before-after.png). It has 12 review views, with the review's shot on the left and the current game on the right. Every one of the 51 review views also has its own pair in [cmp/](cmp/), and the after shots are in [after/](after/).

## What changed

**The Codex patch** ([../rider-review/proposed.patch](../rider-review/proposed.patch)) is applied and checked in the game. I fixed two things on top of it:
- **Stale eye position:** `getEye()` used a world matrix from the previous frame, so the first-person camera lagged one frame (≈13 cm at 8 m/s). It now updates the matrix first.
- **Brake lean:** the patch's small brake recoil let the forward fork dive win, so the rider leaned forward when braking. That failed the existing test, and it looked wrong. The weight now shifts back (hips +28 mm, torso +4°), and the shift fades out toward full steering lock.

**Hands** (all new geometry):
- **Palm:** a loft from the wrist to the knuckles. It has an arched back, tendons, a knuckle ridge, and thumb-side and little-finger-side pads. It is part of the arm's surface, so the wrist has no seam.
- **Fingers:** three bones each, at anatomical lengths. Each joint bends just far enough to wrap the 33 mm grip with a relaxed 1.5 mm gap. The knuckles stand proud, the middle joints make the corner in front of the grip, and the fingertips tuck underneath.
- **Thumb:** it comes round under the grip from the base of the thumb.
- **Detail:** the joints have rounded bulges. Nails, knuckle colour, two fine creases over each joint and a lighter palm side are all done with vertex colours.
- **Wrist:** the forearm line passes 18 mm above the grip, and the hand frame is tilted so the wrist stays straight.
- **Wrist angles** ([samples-after.txt](samples-after.txt), measured the same way as the review): 17–19° while riding, 13–23° when stopped. The review measured about 70° before.

**Skin shading:**
- Low sheen, no clearcoat.
- Wrap lighting with a warm band at the shadow edge, which gives a hint of subsurface scattering.
- A generated pore/crease normal map.
- Warmer cheeks and knuckles, and light stubble.

**Brake levers:**
- Each lever is now a real two-finger blade on its own bone (`leverL`/`leverR`, 24 bones in total).
- When braking, a skin morph moves the index and middle fingers onto the blade and the blade pulls in 10° toward the grip. The ring and little fingers stay on the grip.

**Pushing the bike:**
- A morph opens the right hand over the saddle nose.
- While mounting and dismounting, the arm bones turn at most about 8° per frame until they catch up. The review's 36-case sweep went from a 42° single-frame jump (review baseline; 24° after the patch) to 8° ([sweep-after.txt](sweep-after.txt)).

**First person:**
- The eye now sits 3 cm forward instead of 8 cm, and the view pitches down slightly more, so both hands are in frame when riding and turning.
- While pushing, the camera looks a little further down and to the right, so the hand on the bar is visible on stairs.

**Rider and bike details:**
- **Backpack:** a rounded-box body that sits on the shirt, a front pocket, zips and a grab loop. The old egg shape and floating disc are gone.
- **Straps:** padded over the shoulders with stitched edges, ladder adjusters and a sternum strap with a buckle.
- **Sleeves:** set into a wider shirt shoulder, with a seam over the shoulder, wrinkles, and a folded hem with a turned-in lip.
- **Saddle springs:** real coil springs standing on the rails and capped under the saddle. Before, they were flat rings floating below the seat.
- **Helmet:** a separate rounded rim band and a raised centre stripe, so the edges are clean.
- **Face:** sculpted eye sockets, cheekbones, mouth and chin, a lofted nose, lips, and two-lens sunglasses with frames. The old wrap band read as a line across the face.
- **Head:** it now looks ahead instead of chin-down.

**Budget:** 6 draw calls and 51.4k triangles (`node reports/rider-fix/tri.mjs`), about 1.4k over the 50k target. To stay close to it, the tyres, rims, head, backpack and fingers use fewer segments. No per-frame allocations were added; the motion pass reuses preallocated quaternions.

## Wheel sink (gare-11, flon-21, ouchy-14, slopes-11, oldtown-23): not the model

[sink-probe.js](sink-probe.js) raycasts the rendered surface under each wheel in the game:
- The tyre bottom sits exactly at `state.y`, which equals `heightfield.getHeight`.
- The **road meshes render 7.6–10.1 cm above the heightfield**: `roads:tile:*` at Gare, Ouchy, Brillancourt and Flon. On plain terrain the gap is 0.4 cm.

So the bike rides on the heightfield while the road surface is drawn higher: `src/world/roads/build.js` offsets each road vertex by `OFF` and `+0.04…0.05` above the heightfield. One of two things needs to change:
- the roads owner renders road tiles flush with the heightfield, or
- physics (`groundAt`) returns the road surface height.

Neither file is mine, so I didn't touch either.

## Tests

- **Bike model and camera rig:** 9/9 pass.
- **`npm test`:** 300/302 pass. The 2 failures are `test/buildings-facade*.test.js`, which hit a `SyntaxError: Unexpected identifier 'wid'` in the buildings code another agent is editing.

## What remains

- **Brake at full lock:** the far shoulder still moves 24 mm to reach. The wrist measures 46° on the turned-in hand while braking at lock and 34° in a hard turn.
- **Wrist while pushing:** about 40–44°, because the hands follow the saddle and the bar while walking.
- **Face:** still a stylised low-detail head, with no eyes behind the glasses and no hair strands.
- **Pocket and arms:** the front pocket is smooth fabric with no texture of its own. The arm muscles are still simple profiles.
- **Wrist crease:** a faint light line can show at the crease in some front views.
- **Chase view:** I checked it from the review's live shots and crops. The rider is small in frame there.

Tools in this folder:
- [study-setup.js](study-setup.js), [study.json](study.json) and [study.sh](study.sh): frozen-pose close-ups in the real game.
- [live.json](live.json): the live chase and first-person views.
- [vite.nohmr.config.mjs](vite.nohmr.config.mjs): a dev server without reloads, so other agents' edits don't reload the page mid-run.

## Round 2: second Codex review (reports/rider-review-2)

**Sheets:** [before-after-r2.png](before-after-r2.png) shows 12 views, round 1 on the left and round 2 on the right. All 51 review views have their own pairs in [cmp2/](cmp2/), and the after shots are in [after2/](after2/). The braking-hand close-ups are in [study/r2-brake.png](study/r2-brake.png): full pull, half pull, left hand and full lock. The fast first-person ride is in [study/r2-fpride.png](study/r2-fpride.png): the Riponne descent at 8.7 m/s, braking at speed, braking while turning, and pushing up the stairs.

**Patch:** `proposed.patch` is applied in full.
- It fixes the helmet trim, which was transformed twice, and the wrist twist band. It also fixes the skin-shader glare.
- It adds the straight grip sleeve with collars and plug, plus the thumb and palm-end changes.
- It moves the pack panel and changes first person to hide only the head and torso.

I changed one thing in the patch: the first-person eye smoothing, in `camera-rig.js` `firstStep`.

**Eye smoothing:** the patch made horizontal eye motion follow immediately. On the round-1 recordings that raised horizontal jerk by 15–45%, because the low-pass had been filtering pedalling and torso sway. The camera now damps, at 25/s, only the eye's offset from the bike. The bike's own travel is not filtered. Height keeps the old 25/s damping.

The probe ([fp-motion.js](fp-motion.js), [motion.json](motion.json)) replays the three filters over the same recorded eye path. Values are second differences per frame, RMS, in mm:

| route | vertical r1 / patch / now | horizontal (world) r1 / patch / now | relative to the bike r1 / patch / now | mean lag r1 / now |
|---|---|---|---|---|
| Escaliers du Marché, pushing | 2.39 / 2.39 / 2.39 | 9.72 / 7.75 / **6.05** | 10.23 / 5.79 / **4.30** | 7.1 cm / 1.1 cm |
| Riponne descent, 8.7 m/s | 0.74 / 0.74 / 0.74 | 11.43 / 1.09 / **1.20** | 11.41 / 0.77 / **0.91** | 18.3 cm / 0.5 cm |
| Palud cobbles, 5.5 m/s | 0.88 / 0.88 / 0.88 | 5.77 / 5.74 / **5.05** | 5.94 / 3.24 / **1.90** | 5.5 cm / 0.7 cm |

- Vertical bob is unchanged on every route.
- Horizontal motion is now less than in round 1 on every route.
- The world-space lag that put the eye behind the shoulders is gone.

**a. Brake blade through the fingers (#7):**
- I store each blade's centreline. I sample it released and pulled, meaning after the pivot rotation of −0.17 rad. I then transform the samples into each hand's frame in the real braking pose, captured once at build time by running `pose()` for 2 s of braking.
- The finger solver wraps the index and middle fingers on the outer face of the blade, with 7.4 mm of clearance at the axis.
- Each hand has two morphs, pull (morph 1) and reach (morph 2). Half pull blends them, and release is pure reach.
- Results:
  - [contact2.mjs](contact2.mjs) finds 0 crossing triangles in all six states (straight, lock and turn, left and right). It found 17–23 before.
  - The finger pads sit 2.6 mm from the blade at full pull, 6.9 mm at half pull and 7.2 mm at release ([dbg.mjs](dbg.mjs)).

**b. Shelf above the fingers (#5):** neighbouring fingers are joined into the knuckle row by skin webs: 7 rings × 10 sides each, running from just behind the knuckles to a third of the proximal phalanx. They taper and are offset toward the palm, and they follow the open, brake and reach morphs.

**c. Flat skin (#4):** the palm loft now has a thumb mound, extensor tendons fanning to the knuckles, the ulnar head and the radial styloid. The webs and the knuckle row have warmer, darker colour variation. The patch's shader fix removes the waxy rim.

**d. Joint limits (#8):** not done; it isn't cheap. Wrist angles are unchanged from round 1: up to 46° on the far hand when braking at full lock, and 39–44° when pushing.

**e. Face (#9):**
- Hair is now a cap centred at the back and trimmed behind the ears; it had been a slab across one cheek.
- Each lens now rotates about its optical centre.
- The lips are curved tubes with a slight smile curve, replacing the straight capsules.

The mouth reads as a frown in the low k2 and k5 views; it's fine at normal camera distances.

**Budget:** 51,600 triangles, 6 draw calls, 24 bones. No per-frame allocations were added.

**Tests:**
- `node --test test/bike-model.test.js` passes 9/9 (rider and camera rig).
- `npm test` passes 317/320. The 3 failures are in other layers: buildings shopfront panels, building geometry budgets, and "data: compact and small".
- Rides logged no rider errors. During the shoot, two errors came from other agents' layers: a syntax error in `terrain/ground-shader.js` at 03:29, fixed by its owner a minute later, and `hero-flon/models.js:991` (`yMax` of undefined).

## Round 3: Gemini w10 (reports/visual-qa/w10, key "rider-bike")

**Sheet:** [before-after-r3.png](before-after-r3.png): low side and low front views of the wheels at Ouchy (−440, 797) and Avenue d'Ouchy (−175.5, −29.1), and saddle close-ups at the Gare and Ouchy. Before is on the left, after on the right. All shots are in [study/r3-before/](study/r3-before/) and [study/r3-after/](study/r3-after/), and the views are in [r3.json](r3.json).

**Wheel and shoe sink (ouchy-w10-09, slopes-w10-09).** The model is not offset: physics y equals the heightfield exactly, and the tyre's outer radius is 0.35 m with its bottom at physics y. The drawn road (`roads:tile:*`) sits higher than the heightfield:

| spot | drawn road − tyre bottom, before (F / R) | after (F / R) |
|---|---|---|
| Quai de Belgique (−440, 797) | 3.2 / 2.7 cm | 0.5 / 0.0 cm |
| Avenue d'Ouchy (−175.5, −29.1) | 0.7 / 1.2 cm | −0.7 / −0.2 cm |
| Place de la Gare (−365, −344) | 0.9 / 1.4 cm | −0.3 / 0.2 cm |

Positive values mean the tyre sinks into the road; negative values mean it sits above it.

The excess over the designed 6 mm asphalt level comes from `src/world/roads/build.js`. A ribbon has only 2–3 height columns across its width, and the "simplify" pass drops samples, so the ribbon bridges concave ground as a chord.

The fix is in `bike-model.js` only; there are no physics changes:
- Every 2.5 m of travel, the road-tile triangles within 4.5 m are copied into a preallocated buffer (≤ 4096 triangles, 0.25 ms per gather).
- Each frame, the drawn height under each wheel's contact point lifts the whole model by the largest positive gap. The lift is capped at 8 cm and smoothed. Only roads within −5/+12 cm of the contact count, so bridges overhead are ignored.
- The planted shoe moves with the model.
- No per-frame allocations.

For the roads owner, the cleaner long-term fix is to keep ribbon interiors within a few mm of `hf + level·LV`: add cross columns on wide roads, or bound the simplify error against the heightfield. The model lift then drops to the 6 mm asphalt level.

**Saddle springs (gare-w10-12).** The coils stood on 3.5 mm rails that vanish at chase distance. The rails are now 4.5 mm. Each coil sits on a steel spring seat, and a cross-bar joins the two rail ends under the coils, the "U" of a sprung saddle frame, so the springs read as standing on the frame the post clamp holds.

**Conifer branches across the chase view (flon-w10-24):** not changed. It needs foliage fading near the camera line in the trees layer, or a camera-rig crown rule. Neither is simple from the rider side.

**Budget and tests:**
- The model is 52,052 triangles, 6 draw calls, 24 bones.
- The bike model and camera rig tests pass 9/9.
- `npm test` passes 323/324. The one failure, "placement: shipped parked cars pass every rule", is in the traffic layer.
- The shoots logged no game errors.

## Round 4: third Codex review (reports/rider-review-3) and Gemini w11

**Shots.** All 75 review views were shot from static builds on port 4310, using [r4/shoot.sh](r4/shoot.sh). There are three sets:
- [r4/before/](r4/before/): the round-3 code;
- [r4/patch/](r4/patch/): the Codex patch alone;
- [r4/after/](r4/after/): the patch plus my changes.

Note the lighting: before and patch were built from the same checkout, but other agents changed the scene between that build and the final one. So the after column is brighter and its tree shadows sit elsewhere.

Comparison images:
- [before-after-r4.png](before-after-r4.png): 12 views as before | patch | after.
- [cmp4/](cmp4/): a before | after pair for every one of the 75 views.
- [r4/shade-crop.png](r4/shade-crop.png): native-resolution crops of the hand in shade (33-spawn-first), before | patch | after.
- Gemini spots: [r4/w11-before/](r4/w11-before/) and [r4/w11-after/](r4/w11-after/).

**Patch.** `proposed.patch` is applied in full; it touches only `bike-model.js`.

**Per finding:**
1. **Dotted grid on the hands in shade: fixed by the patch.** Skin uses a fixed PCF sampling rotation. The crop shows smooth shade where the stipple was.
2. **Mitts on tapered forearms: improved.**
   - The patch adds forearm volume on the thumb side, varies the inner-arm colour, broadens the tendons and tapers the palm sooner.
   - I added knuckle domes (3.6 mm) with 1.7 mm valleys between them along the end of the palm. The fingers now leave four knuckles instead of one straight ledge.
   - The knuckle tops and valleys are coloured lighter and darker.
   - Still open: per-finger palm openings with shared normals.
3. **Hollow sleeve crowns and blurred waist: fixed by the patch.** The sleeve crowns are closed, and there is a turned shirt hem with a belt row; see 51-back and 12-road-back.
4. **Wrist at full lock (joint limits): improved.**
   - The patch rotates the elbow around the shoulder–wrist line toward the palm axis.
   - While riding, I raised that rotation's gain from 1.25 to 2.2 and its cap from 26° to 57°. Walking keeps the patch's values, because a stronger rotation made the pushing wrists worse (36–38°).
   - Wrist bend from `angles.mjs`, as L/R:

     | Pose | Round 3 | Patch | Now |
     |---|---|---|---|
     | Brake at full lock | 24 / 46.2° | 28.4 / 41.9° | 28.4 / 30.9° |
     | Turn | — / 33.6° | 9 / 19.8° | 9 / 6.4° |
     | Ride | — | 16.6 / 14.6° | 14.7 / 12.9° |
     | Stop | — | 19.3 / 10.1° | 16.8 / 9.0° |
     | Push | 44.4 / 39.1° | 32 / 34.1° | 32 / 34.1° (unchanged) |

   - The 36-case transfer sweep keeps the 8.02° per-frame cap.
5. **Blade crossing the fingers on reach and release: fixed by the patch.** The review's `sweep.mjs` finds no crossings in any of 451 frames. `contact.mjs` finds 0 crossing triangles in all 12 states (straight, lock, turn, half, quarter, release; L and R). The nearest finger vertex is 0.93–1.62 mm from the blade.

Bell and display supports (the review's #6) and the face fixes (#7) are in the patch as proposed.

**Gemini w11:**
- **gare-w11-19, front tyre sinks: not reproduced.** The tyres measure −0.3/+0.2 cm against the drawn road, before and after.

  While checking it, I found a round-3 problem at Palud (−52, −846). There, a coarse 2 m² road triangle climbs faster than the ground. Round 3 lifted the bike by the larger of the two wheel gaps, so the rear floated 3.9 cm.

  The lift is now per wheel. Each wheel goes onto whichever is higher, the drawn road or the ground. The bike rises by the mean gap and pitches by the difference (≤ 4.6°).

  | Spot | Before (F / R) | Now (F / R) |
  |---|---|---|
  | Palud | −1.0 / −3.9 cm | −1.1 / +0.1 cm |
  | Gare | −0.3 / +0.2 cm | +0.2 / +0.2 cm |
  | Flon | +0.5 / +0.3 cm | +0.5 / +0.5 cm |
  | Ouchy (round 3) | — | +0.5 / +0.5 cm |
  | Avenue d'Ouchy (round 3) | — | −0.2 / −0.2 cm |

  Positive means the tyre sinks into the road; negative means it sits above it.
- **oldtown-w11-28: not changed.** The left hand is on the grip while pushing; the right hand holding the saddle is the intended walking pose. The pelvis sits on the saddle centre.
- **flon-w11-30: improved by the patch.** The elbow and sleeve are smoother, with closed crowns. The quill-stem join is untouched.

**Budget:** 52,700 triangles (+648 from the patch, +0 from my changes), 6 draw calls, 24 bones. Nothing is allocated per frame.

**Tests:**
- The bike model and camera rig tests pass 9/9.
- `npm test` passes 320/325. The 5 failures are in other layers: Tour Bel-Air (buildings), trunk placement and colliders (trees), and two parked-car tests (traffic).
- No game errors in any shot run.

## Round 5: fourth Codex review (reports/rider-review-4)

**Shots.** All 75 review views were shot from static builds on port 4310 (final build in `/tmp/fix5-rider`), into three sets:
- [r5/before/](r5/before/): round 4;
- [r5/patch/](r5/patch/): the Codex patch alone;
- [r5/after/](r5/after/): the patch plus my changes.

The sheet is [r5/before-after.png](r5/before-after.png): 16 views, before | after. Every view also has its own pair in [r5/cmp/](r5/cmp/). Moving shots differ in timing and pedestrians between runs.

**Patch.** `proposed.patch` is applied in full: finger topology, thumb placement and the face sculpt.

**Checks after all changes:**

| Check | Result |
|---|---|
| Blade sweep ([r5/sweep.txt](r5/sweep.txt)) | 0 crossings in 451 frames |
| Blade contact, review-4 `study-contact.mjs` ([r5/contact.txt](r5/contact.txt)) | 0 crossing triangles in all 12 states; nearest finger vertex 0.89–1.58 mm |
| Opposing join normals, review-4 `check.mjs` | 0 at rest, pull and saddle |
| Transfer sweep ([r5/transfer.txt](r5/transfer.txt)) | the 8.02° per-frame cap holds |

The review-3 `contact.mjs` reads the wrong vertices now that the patch removed the webs. Use review-4's `study-contact.mjs` instead.

**Per finding:**
1. **Fused lever fingers growing out of a shelf: improved by the patch.** The palm is open and stitched to four finger loops with shared normals, and there are no right-hand digit-pair crossings at rest, pull or saddle. The two lever fingers still point forward together; varying their rest flexion is open.
2. **Thumb and forearm look unloaded: improved by the patch.** The distal thumb is now 1.01 mm from the grip sleeve. Still open: contact shadow, flattened loaded pads, and tendon ridges through the wrist.
3. **Shoulders and backpack in chase: improved.**
   - The sleeve crown, and the upper-arm skin under it, are flattened on the side facing the torso's up axis, by 20% and 27%, fading out 2–7.5 cm down the arm. The shoulder line drops a little in 51-back and 32-spawn-chase. The left sleeve top still bulges in the walking view (24-push-shoulders).
   - The pack has a soft-cloth deformation with no extra triangles. Its lower front sags under load, the contents sit slightly off-centre, the top corners slump, and the sides pinch at the lower strap anchors. The pocket also sags below its zip and moved out 1.2 cm with its zip.
4. **Right arm through the shirt on dismount: fixed.** There is a new rib-cage exclusion, an elliptical section from the shirt profile in torso space. If the right elbow or the upper-arm midpoint is inside it, the elbow turns round the shoulder–wrist axis to the nearest clear angle. The search costs at most 28 evaluations, only when something is inside, and allocates nothing.
   - The margin is 2 cm for the elbow when riding, rising to 4 cm for the elbow and 3.5 cm for the upper arm while walking.
   - Worst arm point across the dismount and remount, before → after: 0.17–0.29 → 0.68–0.96 (1 = touching the inflated section; [r5/armprobe.mjs](r5/armprobe.mjs), [r5/armprobe.txt](r5/armprobe.txt)).
   - It also fixes the stopped full-lock pose: the right elbow sat about halfway inside the chest, and now sits at its surface.
5. **Walking and full-lock wrists: not improved.** Wrist bend ([r5/angles.txt](r5/angles.txt)), as L/R:

   | Pose | Round 4 | Now |
   |---|---|---|
   | Stop | 16.8 / 9° | 16.8 / 9° |
   | Ride | 14.7 / 12.9° | 14.7 / 12.9° |
   | Turn | 9 / 6.4° | 9 / 6.4° |
   | Push | 32 / 34.1° | 32 / 36° |
   | Lock | 28.4 / 30.9° | 28.4 / 33° |

   The arm clearance costs 2° on the right wrist. Letting the palm roll on the saddle nose, as the review suggests, is open.
6. **Daylight through the nose: fixed by the patch.** The bridge, tip and wings are sculpted into the head, and 50-profile shows a continuous profile. The lips are unchanged.

**Budget:**
- The patch took the model from 52,700 to 56,920 triangles: the head sphere went from 32×24 to 64×56.
- I left out the scalp cap of the head sphere, which is always under the helmet: 64×44 over 0.78π instead of 64×56. The face resolution is unchanged.
- Tyres go from 72×12 to 60×10 rings, rim tori from 64 to 48 segments, and coil springs from 56 to 44 segments.
- Result: **53,768 triangles** (+1,068 over round 4), 6 draw calls, 24 bones, no per-frame allocations.

**Tests:**
- The bike model and camera rig tests pass 9/9.
- `npm test` passes 328/330. The 2 failures are in other layers: `roads.test.js` "render geometry fits the budget", and walls "no wall point on a rideable way surface".
- No game errors or failed loads in any shot run.
