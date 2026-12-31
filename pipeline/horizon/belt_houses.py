"""Roof and wall colour of every block of the ring, in the mixture of the game's own houses (w19).

    node pipeline/horizon/belt_blocks.mjs $BELT_RAW/blocks.json && .venv/bin/python -I pipeline/horizon/belt_houses.py $BELT_RAW

Roof: measured. The photo (SWISSIMAGE, 1 m, beyond it 2.5 m) inside the outline, read with the rules of pipeline/buildings/roofs.py: tile, slate, metal, gravel, green.
Wall: guessed. A colour of pipeline/buildings/looks.json `mixture`, of an age that goes with size and shape; no source says what stands there.
-> pipeline/horizon/belt/houses.json.gz {walls: [rgb], roofs: [rgb], look: [[wall, roof] per block in the order of the mesh]}"""
import gzip, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'buildings')]
import roofs as R   # noqa: E402
from belt_photo import photo   # noqa: E402


def knee(rgb):
    """The game's walls bend pale plaster down (facade.js): the blocks have no shader for it, so it is in their colour."""
    c = (np.asarray(rgb, float) / 255) ** 2.2; l = c @ [0.2126, 0.7152, 0.0722]
    return R.srgb(c * 0.96 * ((0.4 + (l - 0.4) * 0.3) / l if l > 0.4 else 1))


def main(raw):
    blocks = json.load(open(os.path.join(raw, 'blocks.json'))); mix = json.load(open(os.path.join(HERE, '..', 'buildings', 'looks.json')))['mixture']
    med = []
    for b in blocks:
        p = np.array(b['xz']); c = p.mean(0); p = c + (p - c) * 0.72          # the middle of the roof: no gutter, no neighbour
        x0, z0 = np.floor(p.min(0)).astype(int); w, h = np.maximum(np.ceil(p.max(0)).astype(int) - [x0, z0], 2)
        im = photo(raw, x0, z0, w, h, 1.0); m = Image.new('1', (int(w), int(h))); ImageDraw.Draw(m).polygon([(a - x0, d - z0) for a, d in p], fill=1)
        m = np.asarray(m); v = im[m] if m.sum() > 3 else im.reshape(-1, 3)
        v = R.lin(v); l = v @ [0.2126, 0.7152, 0.0722]; v = v[np.argsort(l)]; k = len(v)
        med.append(np.median(v[int(k * .4):max(int(k * .9), int(k * .4) + 1)], axis=0))
    med = np.array(med); lum = med @ [0.2126, 0.7152, 0.0722]; warm = (med[:, 0] - med[:, 2]) / np.maximum(lum, .01); pitched = np.array([not b['flat'] for b in blocks])
    gain = R.L_TILE / np.median(lum[pitched & (warm > 0.2)]); med *= gain        # this photo is the raw one: tiled roofs as bright as roofs.py knows them
    rng = np.random.default_rng(19); walls, tones, look, kinds = [], [], [], {}
    def index(t, c):
        c = [int(round(v)) for v in c]
        if c not in t: t.append(c)
        return t.index(c)
    for b, c in zip(blocks, med):
        p = np.array(b['xz']); area = np.hypot(*(p[1] - p[0])) * np.hypot(*(p[2] - p[1]))
        kind, tone = R.flat_look(c, 99) if b['flat'] else R.pitched_look(c, 99, 2)
        if kind == R.GREEN and not b['flat']: kind, tone = R.TILE, None      # a crown over the roof (274 blocks): the tone of another tiled roof, below
        kinds[(b['flat'], kind)] = kinds.get((b['flat'], kind), 0) + 1
        ages = (['postwar', 'modern'], [.6, .4]) if b['flat'] else (['belle', 'interwar', 'postwar'], [.25, .4, .35] if area < 260 else [.45, .3, .25])
        pool = mix[rng.choice(ages[0], p=ages[1])]; hexa = pool[rng.integers(len(pool))][0]
        look.append([index(walls, knee([int(hexa[i:i + 2], 16) for i in (1, 3, 5)])), None if tone is None else index(tones, np.round(np.clip(tone, 30, 190) / 6) * 6), kind])
    tiled = [q[1] for q in look if q[2] == R.TILE and q[1] is not None]
    look = [[w, int(rng.choice(tiled)) if r is None else r] for w, r, _ in look]
    os.makedirs(os.path.join(HERE, 'belt'), exist_ok=True)
    with open(os.path.join(HERE, 'belt', 'houses.json.gz'), 'wb') as f:
        f.write(gzip.compress(json.dumps({'walls': walls, 'roofs': tones, 'look': look}, separators=(',', ':')).encode(), 9, mtime=0))
    print('houses', len(look), 'photo gain %.2f' % gain, 'walls', len(walls), 'roof tones', len(tones), {f"{'flat' if k[0] else 'pitched'} {k[1]}": v for k, v in kinds.items()})


if __name__ == '__main__': main(sys.argv[1])
