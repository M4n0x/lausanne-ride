# Ça monte · rider and bike review

**Fix the wrists and grip as a single change.** In the [straight side view](shots/09-road-side.png), the forearm enters the side of the hand, the leather comes through the pinky and the thumb looks like a separate hook. These are geometry and pose problems on both sides.

I inspected 51 screenshots from the supplied production server, all 1600 × 900. The [main views](views.json) and [log](run.json) cover Ouchy stopped, 4.50 m/s straight, 5.28 m/s turning with steer +0.65, and 1.30 m/s pushing at pitch 0.43 rad. The close-ups freeze those live poses and restore body visibility. The first-person shots use the unmodified camera. [Extra views](detail.json) and [log](detail-run.json) use controlled model updates in the same game for braking at full lock and a flat dismount sampled every 50 ms.

[Unapplied diff](proposed.patch) · [Isolated Three.js geometry study of the proposal](proposal-study.jpg). The study uses plain lighting without game textures, shadows, environment or postprocessing. Its last row approximates first-person framing without damping. Line numbers refer to the original files.

## Ranked findings

### 1. Bent wrists in ordinary riding

[Stopped](shots/03-stop-front.png) · [above](shots/09-road-top.png) · [turning](shots/16-turn-arms.png) · [on stairs](shots/22-push-bar-front.png)

The palm width of 78 mm and shoulder spacing of 360 mm look plausible. The problem is the angle between them. In [bike-model.js:65–74](../../src/player/bike-model.js#L65) the grips sweep back 58.8°. Lines 105–115 and 223–237 aim the hand at an offset shoulder projected perpendicular to the bar, then bias the elbow outward independently. The wrist sits 12 mm off-axis. The forearm uses a world-back roll reference and the last hand-weighted ring is built in the forearm frame at 793–795.

**Proposed fix.** Move the grip centres 43 mm forward with unchanged width, set their axes to normalized (±1, .03, .23) for 13° sweep, and align the chrome bar and clamps. This intentionally changes the bar profile. Estimate the elbow with lengths 285 and 330 mm reaching the grip. Project elbow minus grip onto the plane normal to X, normalize to Y, use Z = X × Y, and place the wrist at 75 mm on +Y. Solve again to the wrist with 285 and 255 mm and use hand Z for forearm roll. Build the terminal ring in the hand frame.

[Current](samples-before.txt) and [proposed](samples-after.txt) angles in degrees between elbow-to-wrist and hand −Y. Zero is straight. The [probe](sample.mjs) holds pedal phase fixed for 180 updates at 60 Hz with representative inputs. These numbers measure axis alignment, not anatomical joint angles.

| Condition | Current L / R | Proposed L / R |
|---|---:|---:|
| Stopped | 76.7 / 63.4 | 22.7 / 12.8 |
| Straight | 71.8 / 69.1 | 18.5 / 16.6 |
| Turning | 61.9 / 70.3 | 0.8 / 32.9 |
| Pushing | 83.1 / 54.9 | 44.7 / 39.3 |

### 2. Leather cuts through both little fingers and the thumb crosses the index

[Right underside](shots/09-road-quarter.png) · [left](shots/04-stop-left.png) · [turn](shots/15-turn-front.png) · [thumb root](shots/22-push-bar-side.png)

[bike-model.js:620–624](../../src/player/bike-model.js#L620) adds a 50 × 20 × 90 mm wing to a 16.5 mm radius grip. Lines 804–829 size the four hoops for the cylinder alone. The 8 mm pinky on a 26 mm centreline also leaves 1.5 mm clearance away from the wing. The palm capsule extends through the grip axis. Open tube bases are visible, particularly the thumb at (−40,45,−15) mm. The Arc formula at 312–317 confirms fingers and thumb both initially traverse −Z.

**Proposed fix.** Retain the overhand finger curl, remove the wing, loft a palm with the knuckle ridge on −Z and bury the roots. Oppose the thumb on +Z. Use four tapered digits with radii from 9.7 to 8.1 mm, finish angles from 3.92 to 3.27 rad and rounded ends. Reduce the skin sheen at line 883 from .25 to .06 and drop clearcoat. Fine seams and smooth nail-free fingers remain in the isolated prototype. A final close-up pass should weld digit roots into the palm and shade joint creases.

### 3. Backpack and sleeves look disconnected in chase

[Chase](shots/07-road-chase.png) · [rear](shots/12-road-back.png) · [profile](shots/28-dismount-start.png) · [stairs](shots/24-push-shoulders.png)

[bike-model.js:730–740](../../src/player/bike-model.js#L730) scales the entire strap path by 1.6 on X. The end lands at 176 mm, dangling beside the upper arm. The pack starts 113 mm behind the torso centre where the shirt extends about 105 mm. Lines 797–802 start each sleeve with a broad open ring.

**Proposed fix.** Move the pack 18 mm toward the shirt, seat the projecting pocket against it, sweep 36 × 8 mm webbing around the chest and back into the pack, and cap the sleeve with progressively smaller rings down to 1 mm radius. The oval pocket and smooth shirt still need textile details.

### 4. The right fist grips empty space all the way to the saddle

[Release](shots/29-dismount-2.png) · [mid-transfer](shots/29-dismount-3.png) · [arrival](shots/29-dismount-5.png) · [saddle front](shots/21-push-saddle-front.png) · [inside](shots/30-saddle-inside.png)

[bike-model.js:68–70](../../src/player/bike-model.js#L68) and 223–237 interpolate only the grip centre and axis. The hole remains round and the curled fingers sink into the saddle nose.

**Proposed fix.** Move the target to (0, .977, .251) m, lift it by 105 mm × sin(π × push blend), and open the digits over the first 45% of the blend using one position and normal morph on the existing skin mesh. Shift the walking pelvis 80 mm rearward and bias the transferring elbow rearward.

A [36-case sweep](sweep.mjs) found a peak right upper-arm step of 42.3° in one 60 Hz frame entering the push pose at full right steer and .6 rad pitch. The proposal lowers this to 15.2°. Forearm rotation still reaches 23.5° per step. The [baseline](baseline.txt) and [proposal](proposal.txt) warrant another motion pass at extreme steering.

### 5. Braking at full lock overstretches the far arm

[Controlled pose](shots/26-brake-lock.png) · [wrist](shots/27-brake-wrist.png) · [lever gap](shots/09-road-front.png)

[bike-model.js:93–104](../../src/player/bike-model.js#L93) clamps distance for elbow placement only. The torso moves up and back at 175–189. With 1 m/s, full right steer and sustained braking, the left target is 625 mm away for 540 mm of arm. The required span from elbow to wrist is 340 mm. The 255 mm forearm mesh only rotates, leaving the blend rings to bridge 85 mm.

**Proposed fix.** Follow 65% of steering yaw with the torso, reduce braking recoil to 12 mm and 1°, and move the shoulder by any residual reach above 538 mm. The stress probe now requires 13.6 mm shoulder motion with a 255 mm forearm. Connect the lever to the clamp at 625–628 and round its tip. Brake actuation is still missing. Add an index-finger target at the blade and rotate the blade about 12° on the brake blend in a follow-up.

### 6. First-person crop and eye displacement

[Stopped](shots/02-stop-first.png) · [riding](shots/08-road-first.png) · [turn](shots/14-turn-first.png) · [stairs](shots/20-push-first.png)

Only slivers of the hands remain at rest. Both leave the frame on the stairs. [bike-model.js:923–926](../../src/player/bike-model.js#L923) parents the eye 150 mm above the head origin. Lines 950–954 shrink the head to .001. Toggling visibility drops the eye about 147 mm in the fixed-pose probe. [camera-rig.js:349–359](../../src/player/camera-rig.js#L349) damps that displacement and line 463 changes visibility at 60% of the blend.

**Proposed fix.** Transform the eye offset with head rotation and translation only, then use the parent group’s world transform. Offset forward 80 mm with no extra lift. The toggle displacement becomes zero. The isolated study shows more hand area riding, though the hands still leave the frame on steep stairs. If stair visibility is essential, try a further 0.12 rad downward pitch while pushing and check sightlines on landings.

### 7. Hair covers the cheeks and the helmet swallows the glasses

[Face](shots/06-stop-face.png) · [body](shots/05-stop-body.png)

[bike-model.js:759–784](../../src/player/bike-model.js#L759) has a full-azimuth hair band, a nose cone pointing into the head and overlapping dark shell and lens bands. The diff confines hair to 3.44 radians about the back, points the nose forward, lifts the brow edge, lowers the lens centre 7 mm and adds temples. The facial features and stripe remain stylized. Separate rim geometry and dedicated stripe-edge vertices would sharpen the helmet.

### 8. Pedal platform overlaps the sole and the planted leg overreaches

[Pedal](shots/11-road-pedals.png) · [side](shots/10-road-body.png) · [stopped](shots/05-stop-body.png)

[bike-model.js:75](../../src/player/bike-model.js#L75), 200–221, 593–596 and 852–861 put the sole 3 mm below the spindle when the platform crown is 10 mm above it. Raise the ankle offset from 72 to 85 mm. Move the planted foot from (−.36,0,−.02) to (−.32,0,.06) m before lean compensation. Required shin length falls from 474 to 452 mm against 445 mm. Residual extension and tread contact need per-foot ground height in a gait pass.

## What works

- [Wheelbase, tyres, rack and crank phasing](shots/10-road-body.png) sell the city bike. The cables follow steering and the front lamp and [tail light](shots/19-push-chase.png) read well in motion-scale views. The static chain and flat lamp faces are lower priorities.
- Both hands track the bar. The left reflection at [bike-model.js:807–834](../../src/player/bike-model.js#L807) transforms normals and reverses winding once, correctly. Zero opposed face and vertex normals among 2,444 nondegenerate rigid triangles per original hand and 2,860 per proposed hand, including the open target. Do not flip the normals again.
- The bind pose at 242–245, local conversion at 276 and inverse binds at 867–920 agree. There is no rider distance LOD switch. The 201-sample steering sweeps found no abrupt hand flips. Cloth and rubber textures load asynchronously.

## Verification limits

The unified diff passed `git apply --check`. The isolated proposal retains six draw calls and 22 bones, increasing geometry from 45,404 to 47,508 triangles. It has not been applied or tested in the game. Check extreme steering, sleeve deformation, saddle contact, shadows, first-person transitions and bar clearance under production lighting. No game edits, build, project test run or commit were made.

