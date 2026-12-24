# The rider

Makes `public/data/rider/rider.bin.gz`: a real person (avatar `Male_Adult_10` of the Microsoft Rocketbox library, MIT
License) in the riding pose, with a fitted helmet and backpack. `src/player/rider/` loads it after `ready`; until then,
and if it fails, the simple body in `src/player/bike-model.js` is shown.

```sh
SRC=data-raw/people/rocketbox  WORK=data-raw/people/work        # both git-ignored; download: pipeline/people/README.md
Blender -b --factory-startup --python-exit-code 1 --python pipeline/people/avatars/export.py -- $WORK $SRC/Male_Adult_10/<the .fbx>
.venv/bin/python pipeline/rider/mesh.py $SRC $WORK      # 1  arrays, all finger bones, one 2048 px atlas (colour, normals)
.venv/bin/python pipeline/rider/grip.py $WORK           # 2  finger joints solved against the grip
node pipeline/rider/bind.mjs $WORK                      # 3  the riding pose, from the game's own solver
.venv/bin/python pipeline/rider/fit.py $WORK public/data/rider   # 4  body, colours, gear (gear.py), brake fingers and saddle hand (reach.py), file
```

Repeat 3 and 4 after any change to `src/player/rider/pose.js` or to the bike's contact points, and 2 to 4 after a change to
the grip or the lever. Then run `node --test test/rider.test.js`.

Why the pose is baked in: bending a standing figure into a crouch by skinning alone collapses hips, shoulders and
knuckles. `fit.py` bends it once, puts the lost volume back (delta mush), rounds the silhouette (curved subdivision, twice on
hands and forearms), keeps the skin out of the leather, and ships that. In the game the bones make only small turns from it.

- `reach.py`, called by `fit.py`: the fingers' way to the brake lever and the hand on the saddle, solved on the finished skin
  against the bike's own triangles (`bind.mjs` delivers the blade at 0, 25 … 100 % of its travel and the saddle). It prints the
  least air on the way and the pads' distance. The gap between grip and blade is too narrow for a middle finger, so the whole
  hand rolls back up to 27° while the fingers go over (`ROLL`). About 30 s, kept in `$WORK/rider.reach.json`.
- `mesh.py` adds two bones to the skeleton's 56: the upper eyelids, for blinking (`pose.js`). It also writes where the eyes are;
  first person looks out of them.
- `gear.py`: the helmet is an egg around the skull; its columns follow the round ends of the vents; the straps and the backpack's back follow the
  closest points of the body and take its bone weights, so they move with the jacket.
- File: `RID1`, header length, JSON header, then byte planes of deltas (`src/player/rider/data.js` reads it) and two WebP images.
