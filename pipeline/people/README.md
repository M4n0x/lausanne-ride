# People pipeline

## Walk network (`people.bin.gz`)

    node pipeline/people/obstacles.mjs && .venv/bin/python pipeline/people/build.py

Where people walk, sit, wait and stand; see the head of `build.py`. Re-run after `roads.json`, `props.json` or the pedal boats in `shore.json` change.
(Bench seats correct themselves at load time: `seatOnBenches` in `src/world/people/crowd.js`.)

## Avatars (`avatars.bin.gz`)

19 people and 18 motion-captured clips of the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox)
(© Microsoft Corporation, MIT License; the text is in `public/data/people/LICENSE-rocketbox.txt` and must stay with the file).

Sources, git-ignored: `data-raw/people/rocketbox/<Avatar>/` (the FBX and its `.tga` textures) and `_anims/` (clip FBX files).
`avatars/people.py` lists which avatars and clips, with the settings of each.

    cd pipeline/people/avatars; R=../../../data-raw/people/rocketbox; W=../../../data-raw/people/work; PY=../../../.venv/bin/python
    blender -b --factory-startup --python-exit-code 1 --python export.py -- $W <all .fbx>   # 1 FBX -> arrays
    $PY build.py $R $W            # 2 one rest pose, 80 -> 22 bones, 1024 px atlas each ("clips" or names: only those)
    $PY masks.py $W               # 3 which texels are recolourable top / trousers, hair opacity, real albedos
    cd -; node pipeline/people/avatars/pack.mjs data-raw/people/work public/data/people/avatars.bin.gz   # 4

- Levels of detail: 5200 / 2400 / 900 / about 320 triangles, index lists into the same vertices.
- All women share one skeleton, all men one, the two children one each. A clip is stored once per sex and baked for each
  skeleton in the browser (`src/world/people/avatars.js`, in `worker.js`).
- The order in `people.py` is the order in the file and must match `PEOPLE` in `src/world/people/looks.js` (tested).
- To add someone: download, add a line to `people.py` and to `PEOPLE` (how often, colours, backpack or not), run 1-4, then
  look at `?peopleTest` (front row as photographed, three random outfits behind; `&peopleClip=walk`, `&peopleHeads`).
- Garment masks vote per UV island; the exceptions are per avatar (`top_lum`, `top_chroma`, `not_top`, `mute`).
