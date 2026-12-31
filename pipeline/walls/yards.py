"""Walls placed by hand on the classified laser points of 2025 (w19): terraces, yards and planted beds right behind a pavement that no rule and no map had. Without a wall the 2 m grid
drew their step as spikes and mounds of ground, up to 14 m high, before house fronts. build.py joins them to its own lists (join()).

Each line of yards.json runs along the face of the wall as (x, z, ground at its foot, ground on top), the low side on the right. `crest`: the height of its stone at
each of these points, where it rises more than 1.75 m over the ground on top (crests.py measures the others). `hidden`: only the ground's step, a
model draws the stone. `model`: likewise, and the model stops people, too. `instead`: the mapped walls (OSM) it replaces. `what`: "concrete" where that was seen (stone.py guesses the others)."""
import json
import math
import pathlib

YARDS = json.loads(pathlib.Path(__file__).with_name('yards.json').read_text())
WALLS = {n: [tuple(q) for q in w['p']] for n, w in YARDS.items()}
CREST = {n: list(zip([sum(math.dist(a[:2], b[:2]) for a, b in zip(w['p'][:k], w['p'][1:k + 1])) for k in range(len(w['p']))], w['crest'])) for n, w in YARDS.items() if 'crest' in w}
HIDDEN = {n for n, w in YARDS.items() if w.get('hidden')}
MODEL = {n for n, w in YARDS.items() if w.get('model')}
CONCRETE = {n for n, w in YARDS.items() if w.get('what') == 'concrete'}
MOVED = {i for w in YARDS.values() for i in w.get('instead', ())}


def join(spots, exact, fine, levels):
    """Adds the walls to the lists of build.py."""
    for name, pts in WALLS.items():
        assert name not in levels, f'{name}: another wall has this name'
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
