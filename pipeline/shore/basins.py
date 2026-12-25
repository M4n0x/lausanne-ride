"""Basins with an outline (public/data/shore/shore.json) as polygons: no paving under their water, nobody walks through them."""
import json
import os

import numpy as np
from shapely.geometry import Polygon

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'data', 'shore', 'shore.json')


def basins(past=0.3):
    """The long basin of the Place de la Navigation with its steps, `past` m of what comes behind them included, and the water of the fountains."""
    if not os.path.exists(FILE):
        return []
    S = json.load(open(FILE))
    B, c = S['basin'], np.array(S['basin']['curve']).reshape(-1, 5)
    # (the steps end square: at both ends the line goes back to the water's edge)
    ring = np.r_[c[:1, :2], c[:, :2] + c[:, 2:4] * (B['tread'] * B['treads'] + past), c[-1:, :2], np.array(B['edge']).reshape(-1, 2)[1:-1]]
    return [Polygon(ring).buffer(0), *(Polygon(np.array(f['ring']).reshape(-1, 2)).buffer(-f['wall'] / 2) for f in S['fountains'])]
