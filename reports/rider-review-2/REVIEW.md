# Ça monte · cyclist, second review

**The rider passes as a cyclist at a glance in chase. He still looks computer-generated in a still photo, especially in first person.** At speed, both arms end in midair. A separate geometry error cinches each wrist almost shut. In chase, the red helmet stripe and black rim hover well above his head.

[Unapplied patch](proposed.patch) · [Current captures](shots/) · [Proposal replay](study/) · [Geometry and camera measurements](probe.txt)

I inspected all 51 original views and [seven added views](play.json) at 1600 × 900. The [default spawn](shots/32-spawn-chase.png) uses the game's actual 4.4 m chase camera at 60° vertical FOV. [Moving chase](shots/34-lake-chase.png) uses normal speed-dependent smoothing. First person uses the game's 90° FOV. The detail sequence freezes the game for controlled poses. [Main log](views-run.json) · [Detail log](detail-run.json) · [Added views log](play-run.json). All three runs reported zero game errors and zero failed loads.

## Ranked by impact during play

### 1. The arms detach as the bike accelerates

[4.78 m/s](shots/08-road-first.png) · [8.92 m/s](shots/35-lake-first.png) · [Braking](shots/36-brake-first.png) · [Proposed fast ride](study/35-lake-first.png)

The pavement shows through circular cuts below the elbows. Under boost, both arms end in spikes well above the bottom of the frame. This is the most conspicuous first-person defect.

[camera-rig.js:345–350](../../src/player/camera-rig.js#L345) smooths the entire eye position in world space. Even with the updated head matrix, the eye trails its target by 15.5 cm at 4.8 m/s and 28.7 cm at 8.9 m/s in a steady 60 Hz [probe](probe.mjs). [bike-model.js:136,299](../../src/player/bike-model.js#L136) scales both upper arms to 0.001 while the elbow rings still blend those bones with full-size forearms at [1030–1032](../../src/player/bike-model.js#L1030). The camera can see the resulting taper and the [25 cm near plane](../../src/main.js#L345) cuts it open.

**Patch** — Follow horizontal eye motion immediately, damp only height relative to the bike, and hide only head and torso. Both hands stay visible, with the elbows below frame. The road framing, FOV and chase code are unchanged. Check the resulting head motion on rough descents before shipping.

### 2. The helmet rim and stripe float in the sky

[Look above the rider against blue sky](shots/07-road-chase.png) · [At spawn against the tree](shots/32-spawn-chase.png) · [Proposed chase](study/32-spawn-chase.png) · [Proposed rear detail](study/12-road-back.png)

The black oval and red stick are real rider geometry. [bike-model.js:927–933](../../src/player/bike-model.js#L927) keeps references to shell attributes, then [add at 338](../../src/player/bike-model.js#L338) transforms them in place. The rim and stripe sample those transformed positions and apply the head matrix again at [943–959](../../src/player/bike-model.js#L943). The highest painted vertex is **1.754 m above the head bone**.

**Patch** — Finish sampling the local shell before calling add on it. The upper bound drops to 0.283 m and the trim follows the helmet.

### 3. Both wrists have a twisted strip of triangles

[First person](shots/33-spawn-first.png) · [Top](shots/09-road-top.png) · [Side](shots/09-road-side.png) · [Turn](shots/15-turn-top.png) · [Proposed side](study/09-road-side.png)

The hand looks attached by a narrow peg even while riding straight. A continuous mesh can still fold through itself. [bike-model.js:995–1018](../../src/player/bike-model.js#L995) reverses both axes of the palm frame and then negates both profile coordinates. [Lines 1032–1034](../../src/player/bike-model.js#L1032) connect opposite sides of the forearm and palm by matching vertex number. Across the 26 right-wrist pairs in bind pose the mean radial dot product is −0.964. A value of +1 would indicate alignment.

**Patch** — Advance the palm profile and its colours by half a revolution. Blend frame orientation, thickness and bone weights over the transition. The mean dot product becomes +0.992 and the mean connecting edge drops from 46.5 to 12.6 mm. The pinch disappears without changing the arm IK.

### 4. Bright skin outlines and flat peach shading obscure the anatomy

[Unchanged pose with current lighting](lighting-base.png) · [Same pose with standard direct lighting](lighting-standard.png) · [Proposed first person](study/08-road-first.png)

The brightest pixels are on the left wrist, thumb and elbow edges, with smaller specks at the fingers. The [controlled comparison](light.mjs) removes just the skin wrap in the browser. The white lines disappear while the wrist defect remains. [bike-model.js:1242–1253](../../src/player/bike-model.js#L1242) modifies the irradiance shared by diffuse, GGX and sheen. This supplies light to grazing reflections even when the clamped light cosine is zero. [Lines 1020,1030–1032 and 1257–1288](../../src/player/bike-model.js#L1257) leave broad areas nearly uniform with fine repetitive relief.

**Patch** — Apply the warm component only to direct diffuse, moderate sheen and specular, correct the normal texture's blue channel encoding, and vary colour over the knuckles. The replay loses the glare. The hands still need subtler anatomical contours, especially the thumb mound, wrist bones and tendons, to pass for skin in a photograph.

### 5. The bar end looks like a brown ball and the thumb has a cut-off base

[Side](shots/09-road-side.png) · [Underside in a turn](shots/15-turn-side.png) · [Exposed thumb root](shots/27-brake-wrist.png) · [Proposed grip](study/09-road-quarter.png)

[bike-model.js:689–690](../../src/player/bike-model.js#L689) uses a capsule. Most of the straight section is hidden by the hand, leaving a glossy hemisphere. [Lines 1095,1114–1116 and 1197–1201](../../src/player/bike-model.js#L1197) start the thumb with a wide open ring outside the palm. The fingers have separate round roots, and the last palm ring at [998](../../src/player/bike-model.js#L998) is also open.

**Patch** — Keep the 33 mm grip diameter, use a straight sleeve, collars and a flat plug. Start the thumb deeper, taper the starter rings, close the palm end and reduce nominal finger clearance. The thumb now meets the palm. The [front view](study/09-road-front.png) still shows a shelf above the fingers. For close-ups, connect each finger to a shaped opening in the knuckle row and form the skin webs between them in both morphs.

### 6. The pack still stands off the shirt in profile

[Profile](shots/28-dismount-start.png) · [Shoulders](shots/24-push-shoulders.png) · [Proposed profile](study/10-road-body.png)

The dark pack silhouette works in chase, but a strip of background shows between the bag and shirt. [bike-model.js:784–785,822–829](../../src/player/bike-model.js#L822) places the nearest part of the back panel at 158 − 58 × 0.65 = 120.3 mm behind torso centre. The shirt reaches about 105–110 mm there.

**Patch** — Restore the panel's full depth toward the shirt, bringing its centre to 100 mm while leaving the pocket, zips and outer silhouette in place. Further realism would come from cloth compression at the strap anchors and a less uniformly rounded pocket.

### 7. Braking changes the hand pose, but the blade passes through both pulling fingers

[Brake from below](shots/38-brake-below.png) · [Side](shots/37-brake-side.png) · [Lock](shots/26-brake-lock.png)

The blade disappears into the index finger. [bike-model.js:1171–1195](../../src/player/bike-model.js#L1171) targets a straight approximation in the rest hand frame. The actual curved blade at [698–709](../../src/player/bike-model.js#L698) moves independently while the hand rolls with the elbow. The [surface intersection probe](contact.mjs) found [17–19 finger triangles per pulling digit crossing the blade](contact.txt) under straight sustained braking. This counts triangles, not penetration depth. The issue is hard to see from the saddle.

**Follow-up** — Sample the actual blade curve after pivot rotation in each posed hand's frame. Solve the two finger pads to its outer face, with a straight and a turned morph if runtime IK is too costly. Check intermediate pull and release as well as full pull. The patch leaves this intersection unresolved.

### 8. Hard turns and pushing still show joint limits

[Turn](shots/17-turn-right.png) · [Walking](shots/22-push-bar-top.png) · [Transfer](shots/29-dismount-4.png) · [Proposed full-lock right hand](study/full-lock.png)

The [repeated pose probe](current-pose.txt) confirms 17–19° straight, 33.6° on the inside in a turn, 46.2° on the right under full-lock braking, and 39–44° walking. These are forearm-to-hand axis angles. The round-one lock close-up shows the **left** wrist, which is only 24°. [bike-model.js:247–270](../../src/player/bike-model.js#L247) forces a perpendicular hand axis and moves the far shoulder to close the reach gap. The elbow can still look angular.

**Follow-up** — Allow the wrist centre to slide laterally relative to the knuckle line while preserving finger contact. Solve elbow and shoulder together, bias the walking torso toward the bar, and add intermediate elbow rings. Keep the transfer motion limit. The patch preserves the existing joint angles.

### 9. Face and glasses remain visibly assembled from primitives

[Face](shots/06-stop-face.png) · [From below](shots/38-brake-below.png)

The straight lip bars, slab of hair across the cheek and overlapping central lenses are visible in close views. [bike-model.js:911–918,969–980](../../src/player/bike-model.js#L969) uses capsules for lips, a partial sphere for hair, and rotates each lens about its sphere centre, displacing it inward.

**Follow-up** — Trim the hair behind the ears, shape the mouth directly on the face and rotate each lens about its optical centre with the outer edge swept toward the temple. This matters mainly in cinematic views.

## What now looks right

- The [riding silhouette](shots/10-road-body.png), lean and [pedal placement](shots/11-road-pedals.png) read clearly at normal distances. The daypack, sleeve hems and shoulder straps are recognizable.
- The leather wing no longer cuts through the pinky. The thumb opposes the fingers and the index and middle fingers visibly move toward the brake while the other two stay curled.
- The [dismount](shots/29-dismount-3.png) opens the right hand on the way to the [saddle](shots/21-push-saddle-side.png). The walking hand on the bar is visible [on stairs](shots/20-push-first.png). View 30 follows only 18 steps of the 0.36 s transfer, so I used the live stair views to judge final contact.

## Verification and limits

I used the specifically requested temporary Vite output and port 4195 for the current-game captures. The server was stopped. The [replay](replay.mjs) substituted the two proposed modules only in an isolated Playwright page for [22 additional views](study/). Timing, pedestrians and pedal phase vary between runs. The controlled lighting pair uses a fixed pose. The patch passes `git apply --check`. The probe counts 51,072 triangles, six draw calls and 24 bones, up 56 triangles from the captured source. No game source or data was edited, no commit was made and the test suite was not run.
