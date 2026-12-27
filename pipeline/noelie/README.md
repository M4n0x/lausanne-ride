# Noélie model pipeline

Builds `public/data/noelie/noelie.bin.gz`: Noélie on the cathedral tower, built from Microsoft Rocketbox `Female_Adult_01`
(MIT License, `public/data/noelie/LICENSE-rocketbox.txt`) in a realistic casual red summer dress and finely woven straw
chapeau.

### Prerequisites

The `<people work dir>` (`data-raw/people/work`) is produced by the people avatar export step (`pipeline/people/avatars/export.py`
in Blender, documented in `pipeline/people/README.md`), which exports `Female_Adult_01.npz` and `clip_f_idle_neutral_01.npz`
from `data-raw/people/rocketbox`.

```sh
.venv/bin/python pipeline/noelie/build.py data-raw/people/rocketbox data-raw/people/work public/data/noelie
```

- `build.py`: keeps `Female_Adult_01`'s photographed face (with a warm welcoming smile), blonde ponytail, bare forearms/hands
  (with the Rocketbox wrist colour seam harmonised), eyelashes, and real scanned shirtwaist bodice/short sleeves dyed to matte
  casual Swiss red, keeps `LEye`/`REye` and eyelid bones (60-bone rig), joins the draped midi skirt, flat waist sash, woven
  straw chapeau, anatomically sculpted lower calves/insteps, and open-vamp leather flats, and packs `NOE1` (`noelie.bin.gz`).
- `costume.py`: parametric 3D flowing midi skirt, flat tailored waist sash with pinched fabric knot and ties, finely woven
  straw chapeau with draped grosgrain bow, anatomically sculpted lower calves/ankles/insteps, and open-vamp espresso leather flats.
- `textures.py`: 2048×2048 PBR atlas (casual red cotton-linen weave with waist gathers & deep fold AO, finely braided straw,
  matched skin tone, grosgrain ribbon, and espresso calfskin leather with distinct outsole and piped collar rim).
