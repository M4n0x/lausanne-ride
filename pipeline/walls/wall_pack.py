#!/usr/bin/env python3
"""The walls as the game loads them (w19): walls.pack.json.gz, a third smaller than walls.json.gz and the same to the last digit.

The pipeline reads and writes walls.json.gz (every wall with its points [x, z, bottom, top, …]). Everything that writes it goes through write(), which
puts the packed copy beside it: the numbers of all points in four columns (x, z, bottom, top − bottom), whole hundredths, each as the step from the
point before. src/world/walls/format.js (unpackWalls) turns it back. By hand: .venv/bin/python pipeline/walls/wall_pack.py"""
import gzip
import json
import pathlib

FILE = pathlib.Path(__file__).resolve().parents[2] / 'public/data/walls/walls.json.gz'
UNIT = 100


def packed(d):
    cols, last, walls = [[], [], [], []], [0, 0, 0, 0], []
    for w in d['walls']:
        p = w['p']
        for i in range(0, len(p), 4):
            q = [round(v * UNIT) for v in p[i:i + 4]]
            if any(a / UNIT != b for a, b in zip(q, p[i:i + 4])):
                raise SystemExit(f'pack: wall {w.get("id")} has a number finer than 1/{UNIT}: {p[i:i + 4]}')
            q[3] -= q[2]
            for c in range(4):
                cols[c].append(q[c] - last[c] if c < 3 else q[c])
            last = q
        o = {k: v for k, v in w.items() if k != 'p'}
        if isinstance(o.get('b'), list) and len(set(o['b'])) == 1:
            o['b'] = o['b'][0]
        walls.append({**o, 'n': len(p) // 4})
    return {**d, 'walls': walls, 'unit': UNIT, 'cols': cols}


def write(d, path=FILE):
    def put(f, o):
        f.write_bytes(gzip.compress(json.dumps(o, separators=(',', ':')).encode(), 9, mtime=0))
    path = pathlib.Path(path)
    d = {**d, 'walls': [{**w, 'p': [v + 0 for v in w['p']]} for w in d['walls']]}      # no -0.0: steps cannot carry the sign of a zero
    put(path, d)
    put(path.with_name('walls.pack.json.gz'), packed(d))


if __name__ == '__main__':
    d = json.loads(gzip.decompress(FILE.read_bytes()))
    write(d)
    print('walls', len(d['walls']), 'walls.json.gz', FILE.stat().st_size, 'packed', FILE.with_name('walls.pack.json.gz').stat().st_size)
