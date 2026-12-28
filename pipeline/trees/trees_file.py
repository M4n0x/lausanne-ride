"""trees.bin.gz for the Python steps: where the trees stand, and the bytes of each (layout: src/world/trees/format.js, column by column)."""
import gzip
import struct

import numpy as np

COLUMNS = 12


def columns(path):
    """n x 12 bytes: x, z (two each), height, radius, species, seed, r, g, b, lowest leaf."""
    b = gzip.open(path).read()
    if b[:4] != b'CMT3':
        raise SystemExit(f'{path}: {b[:4]} is another layout than format.js writes')
    n = struct.unpack_from('<I', b, 4)[0]
    return np.frombuffer(b, np.uint8, n * COLUMNS, 8).reshape(COLUMNS, n).T


def stems(path):
    """n x 2: x and z of each stem in metres."""
    return columns(path)[:, :4].copy().view('<i2').astype(float) / 10
