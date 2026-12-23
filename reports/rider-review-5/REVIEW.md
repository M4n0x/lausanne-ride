| Round 4 finding | Verdict on current build | Fresh evidence |
|---|---|---|
| 1. Fused lever fingers and palm shelf | **Improved** | The [top](shots/03-stop-top.png) and [front](shots/09-road-front.png) show continuous webs and separate fingers. [Both hands](baseline/digits.txt) have zero digit-pair crossings at rest, pull and saddle. The identical two-finger reach still dominates [first person](shots/33-spawn-first.png). |
| 2. Thumb and forearm look unloaded | **Improved** | The [distal thumb](shots/42-grip.png) is [1.01 mm](baseline/grip.txt) off the nominal cylinder. The [end view](shots/46-braked-end.png) shows how little the pads deform. The bright [wrist](shots/09-road-top.png) loses most tendon relief. |
| 3. Shoulders and backpack rigid in chase | **Improved** | The [side pocket](shots/12-road-back.png) drops and the [crown](shots/51-back.png) is lower. The [walking sleeve](shots/24-push-shoulders.png) still bulges and the pack moves as one piece with the shirt. |
| 4. Right arm disappears into the shirt | **Fixed** for the reported disappearance | The elbow stays visible and covers the strap through [frame 9](shots/29-dismount-3.png), [12](shots/29-dismount-4.png) and [15](shots/29-dismount-5.png). The [clearance estimate](baseline/armprobe.txt) still falls to 0.68 against an inflated torso. This leaves some overlap in the safety margin. |
| 5. Walking and lock wrist kink | **Not fixed** | [Walking](shots/21-push-saddle-top.png) measures 32°/36°. [Right lock](shots/40-lock-right.png) is 28.4°/33°, [opposite lock](before/lock-left.png) 30.9°/28.4°. The right wrist costs about 2° more than round 4. [Measurements](baseline/angles.txt) |
| 6. Daylight through nose | **Fixed** | The bridge stays closed in [profile](shots/50-profile.png), [three-quarter view](shots/06-stop-face.png) and [from below](shots/38-brake-below.png). |

**2 fixed · 3 improved · 1 not fixed.** [Unapplied patch](proposed.patch) · [Current build](shots/) · [Before](before/) · [After](after/) · [Tests](tests.log)

## Photo test

- **Chase** — [At speed by the lake](shots/34-lake-chase.png) the rider could pass at a glance. Freeze [default chase](shots/32-spawn-chase.png) and the [native crop](chase.png) gives him away. The sleeve tops, egg-shaped pack and sharply bent trouser leg are readable at this scale. Individual fingers are too small to judge.
- **First person** — The [sunlit road](shots/08-road-first.png) and [shade](shots/36-brake-first.png) both read as a render. The rider holds a matched pair of extended fingers over the levers. The [candidate cockpit](cockpit.png) breaks the symmetry and gives the wrists some structure. The skin still looks too even.
- **Close-up** — [Under the hand](shots/42-grip.png), [behind the knee](knee.png) and [along the cheek](shots/50-profile.png) fail as photographs. The clearest tells are the unloaded fingertips, a bright wedge in the knee fold and the separate lip strips.

## Remaining findings by impact during play

### 1. In first person the two grips look posed

[Stopped](before/02-stop-first.png) · [Boost](shots/35-lake-first.png) · [Turn](shots/14-turn-first.png) · [Left grip](before/04-stop-left.png) · [Release](shots/56-release.png)

The [stitched roots](../../src/player/bike-model.js#L1426) fixed the shelf. Both index–middle pairs still trace the same arc even when coasting. From the saddle the blades disappear behind two straight fingers. The ring and little finger pads come within [1.35 and 1.46 mm](baseline/surface.txt) of the leather mesh. The forearms have a broad colour split, then a blank patch across the wrist.

**Patch.** The left index covers a shorter blade, leaving three fingers around the bar. The right hand retains two-finger braking. Shortening the left blade by 20 mm keeps its tip clear of the newly curled middle finger through the pull. The patch fits the loaded pads to the sleeve, darkens their inside edges and carries two shallow ridges through the wrist. It increases the arm ring resolution from 26 to 52. The shading is baked into the skin, so the shadow does not change with pressure.

[Native first-person comparison, before above](cockpit.png) · [Rest, brake and opposite lock, before left](lever.jpg) · [Thumb, wrist and knuckles, before left](hands.jpg) · [Full-size grip before](before/42-grip.png) / [after](after/42-grip.png)

### 2. The walking grip misses the saddle and the wrists break sharply at lock

[Stairs](shots/20-push-first.png) · [Saddle front](shots/21-push-saddle-front.png) · [Left bar](shots/22-push-bar-top.png) · [Full lock](shots/26-brake-lock.png)

The right hand looks cupped in side view. A [mesh check](baseline/surface.txt) finds 32 thumb triangles crossing the saddle shell. The nearest index and middle vertices are 15.1 and 10.1 mm away. The [rails](baseline/rails.txt) also sit over 10 mm from those two fingers. The [walking pose](../../src/player/bike-model.js#L274) puts both shoulders too far from a useful line of pull. On the uphill sample, even the best elbow position at those fixed endpoints leaves roughly 31° and 34° of bend.

**Patch.** Bring the hips 4 cm closer to the bike and 4 cm rearward once the feet have changed sides. Turn and lean the chest towards the bike, roll the palm on the saddle and fit each finger around the taper. At full steering lock reduce chest rotation and reach slightly forward. The index, middle and ring fingers now approach the [metal rails](candidate/rails.txt) within 0.58–0.98 mm. The little finger and thumb approach the [shell](candidate/surface.txt) within 0.54–0.59 mm. Neither surface crosses the sampled digits at the settled pose. These are vertex clearances. They do not establish physical contact.

| Wrist bend in degrees, left / right | [Current](baseline/angles.txt) | [Patch](candidate/angles.txt) |
|---|---|---|
| Stopped | 16.8 / 9 | 16.8 / 9 |
| Pedalling | 14.7 / 12.9 | 14.7 / 12.9 |
| Ordinary turn | 9 / 6.4 | 9 / 6.4 |
| Pushing, pitch 0.43 rad | 32 / 36 | 16.1 / 18.8 |
| Braked right lock | 28.4 / 33 | 22.2 / 28.3 |
| Braked left lock | 30.9 / 28.4 | 21.4 / 22.2 |

[Walking and transfer comparison](walk.jpg) · [Saddle before](before/saddle.png) / [after](after/saddle.png) · [Bar before](before/49-push-bar.png) / [after](after/49-push-bar.png) · [Right lock before](before/40-lock-right.png) / [after](after/40-lock-right.png)

The angles compare the forearm axis to the hand frame at one settled instant. The right wrist is still visibly bent at right lock. The patch keeps the existing elbow clearance constraint.

### 3. The chase silhouette still looks moulded

[Default crop](chase.png) · [Rear](shots/51-back.png) · [Climbing](shots/24-push-shoulders.png) · [Side](shots/58-elbows.png)

The [sleeves](../../src/player/bike-model.js#L1205) rise separately from the collar and form round caps. The upper arms end in conspicuous right angles at the elbows. The [pack](../../src/player/bike-model.js#L936) has better local shape, yet its near-black face, pocket and zip read as concentric shells. The seam between seat and thigh looks like a cut across the trousers. Blend the sleeve into a broader yoke, round the outside elbow and soften the trouser seat into the moving thighs. Let the bottom of the bag follow the torso with a slight delay while the strap anchors stay put.

### 4. The right shoe passes through the bike when dismounting

[Frames 5, 7, 9 and 11](shoes.jpg) · [Frame 9 full size](before/foot-9.png) · [Arm transfer](stairs.jpg)

The [ankle blend](../../src/player/bike-model.js#L311) moves the shoe straight across the frame. At crank phase zero, the [shoe check](baseline/shoe.txt) detects crossings against painted frame geometry on frames 5–11, peaking at 139 shoe triangles on frame 9. The two quarter-turn starts also cross. The patch preserves the [same results](candidate/shoe.txt). A separate dismount pass should lift the foot above the step-through tube before moving it left, then bring it down after clearing the frame. Check the reverse path and the knee as well.

The arm now stays visible during the same transfer. At [frame 18](shots/30-saddle-inside.png) the fingers close in the air before reaching the nose. Delay the final squeeze until the hand settles. The patch changes the destination shape and leaves morph timing intact. The new [saddle fingers](after/saddle.png) look straighter in profile, a trade-off for clearing the rail.

### 5. Pedalling holds the shoes in place but exposes the knees

[Eight crank positions](pedal.jpg) · [Pedal close-up](shots/11-road-pedals.png) · [Knee crop](knee.png) · [Leg extended](before/pedal-4.png)

The shoes follow the pedals and tilt through the stroke. A small pale triangle flashes in the dark fabric behind the bent knee. The [single blended knee ring](../../src/player/bike-model.js#L1494) folds to a sharp corner while the rest of the leg remains uniformly smooth. Add support rings either side of the crease, then check back-facing triangles throughout a full revolution. The last sample has a passer-by in front of the bike.

### 6. The face is continuous but still reads as separate pieces

[Front](shots/06-stop-face.png) · [Profile](shots/50-profile.png) · [Below](shots/38-brake-below.png)

The glasses reach the temples and the nose joins the cheeks. The hard hair edge, planar jaw and [projecting lips](../../src/player/bike-model.js#L1037) are now more obvious. Blend the mouth corners into the cheek surface and soften the transition behind the ear. These are inspection-distance issues.

## Patch notes and checks

- [proposed.patch](proposed.patch) changes only [bike-model.js](../../src/player/bike-model.js). [Verification](verify.sh) ran `git apply --check`, applied the diff to a private copy and compared it byte for byte with the [replayed model](bike-model.js). [Tests](tests.log) passed 9/9 for the model and camera rig plus 15/15 for flyover. Camera clearance was at least 0.60 m over 252 samples, with zero building intrusions.
- **53,768 → 55,692 triangles, six draw calls, 24 bones.** Mesh fitting and colour calculations happen during construction. The pose changes add scalar arithmetic and reuse the existing vectors and matrices. No allocation profiler was run.
- [Left](candidate/sweep-L.txt) and [right](candidate/sweep-R.txt) brake sweeps found zero crossings in 451 frames each. [Six poses per hand](candidate/contact.txt) check blade distances separately. The [digit checks](candidate/digits.txt) found no opposing normals or digit-pair intersections on either hand. The [21 right-hand saddle morph samples](candidate/intermediate.txt) also passed. The [36 transfers](candidate/transfer.txt) retain the 8.021° maximum step at 60 Hz. The [torso probe](candidate/armprobe.txt) samples three arm points against an inflated section. It is not a mesh collision test.
- [Production capture](shoot.sh) used the requested static build on port 4320. All 75 original views completed at 1600 × 900 with zero game errors and failed loads across [play](play-run.json), [road and stairs](views-run.json), [detail](detail-run.json), [extra](extra-run.json) and [release](release-run.json). Views 47–48 clip the inspection camera and are excluded. [Controlled replay](capture.mjs) and [foot sequence](feet.mjs) substitute the candidate module in a browser page. The walking comparisons use a simulated pitch at the lake to keep the pose repeatable. Traffic and pedestrians vary.
- The [surface](surface.mjs), [rail](rails.mjs) and [shoe](shoe.mjs) checks count intersecting triangles, not penetration depth. They sample the digits separately from the palm. The saddle checks cover the settled grip only. No claim of full transfer clearance is made.

## What now looks right

The [lean into a turn](shots/13-turn-chase.png), [moving shadows](shots/36-brake-first.png) and [grip through release](shots/56-release.png) hold up in motion. The original palm shelf, missing arm and nose opening no longer draw the eye. The most useful next animation work is the foot crossing the frame.
