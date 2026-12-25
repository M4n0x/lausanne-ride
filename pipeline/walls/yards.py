"""Walls placed by hand on the classified laser points of 2025 (w19): terraces, yards and planted beds right behind a pavement that no rule and no map had. Without a wall the 2 m grid
drew their step as spikes and mounds of ground, up to 14 m high, before house fronts. build.py joins them to its own lists (join()).

Each line of yards.json runs along the face of the wall as (x, z, ground at its foot, ground on top), the low side on the right."""
import json
import pathlib

WALLS = {n: [tuple(q) for q in w['p']] for n, w in json.loads(pathlib.Path(__file__).with_name('yards.json').read_text()).items()}


def join(spots, exact, fine, levels):
    """Adds the walls to the lists of build.py."""
    for name, pts in WALLS.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
