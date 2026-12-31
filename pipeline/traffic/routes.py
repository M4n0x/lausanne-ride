"""tl bus / trolleybus route relations (OSM, ODbL) -> node sequences. Shared by build_traffic.py and props/build.py (line numbers at the stops).

Cache: data-raw/traffic/tl_routes.json (Overpass):
  relation["route"~"^(bus|trolleybus)$"](bbox) + their member nodes (stop positions, platforms).
"""
import json
import os

import older  # (pipeline/roads: the Place de la Gare as in 2020)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
CACHE = os.path.join(ROOT, 'data-raw', 'traffic', 'tl_routes.json')


def load_routes():
    """[(relation, {node id: node})] for the tl routes (operator TL), or [] without the cache."""
    if not os.path.exists(CACHE):
        return [], {}
    els = older.nodes(older.routes(json.load(open(CACHE))['elements']))
    nodes = {e['id']: e for e in els if e['type'] == 'node'}
    rels = [e for e in els if e['type'] == 'relation' and e.get('tags', {}).get('operator', '').upper() == 'TL'
            and e['tags'].get('route') in ('bus', 'trolleybus')]
    return rels, nodes


def node_sequence(rel, way_nodes):
    """Travel-ordered node ids of a route. way_nodes: {way id: [node ids]} (ways missing -> None break)."""
    seq = []
    mem = [m['ref'] for m in rel['members'] if m['type'] == 'way' and m.get('role', '') in ('', 'forward', 'backward')]
    prev_exit = None
    for k, wid in enumerate(mem):
        nd = way_nodes.get(wid)
        if not nd:
            prev_exit = None
            if seq and seq[-1] is not None:
                seq.append(None)
            continue
        nxt = way_nodes.get(mem[k + 1]) if k + 1 < len(mem) else None
        nxt_nodes = set(nxt) if nxt else set()
        if prev_exit is not None and prev_exit in nd:
            ei = nd.index(prev_exit)
        elif nxt and nd[-1] in nxt_nodes and nd[0] not in nxt_nodes:
            ei = 0
        elif nxt and nd[0] in nxt_nodes:
            ei = len(nd) - 1
        else:
            ei = 0
        cand = [i for i, n in enumerate(nd) if n in nxt_nodes and i != ei] if nxt else []
        if cand:
            xi = max(cand, key=lambda i: abs(i - ei))
            if nd[0] == nd[-1]:
                xi = cand[0]
        else:
            xi = len(nd) - 1 if ei == 0 else 0
        if nd[0] == nd[-1] and xi < ei:
            part = nd[ei:] + nd[1:xi + 1]
        elif xi >= ei:
            part = nd[ei:xi + 1]
        else:
            part = nd[xi:ei + 1][::-1]
        if seq and seq[-1] is not None and part and seq[-1] == part[0]:
            part = part[1:]
        elif seq and seq[-1] is not None and part and seq[-1] != part[0]:
            seq.append(None)  # gap (member order broken / way outside the map)
        seq.extend(part)
        prev_exit = nd[xi] if part else prev_exit
    return seq


def display_lines(to):
    """'Lausanne, Praz-Séchaud' -> ['LAUSANNE', 'PRAZ-SECHAUD'] (LED displays drop the accents)."""
    import unicodedata
    plain = ''.join(c for c in unicodedata.normalize('NFD', to or '') if unicodedata.category(c) != 'Mn').upper()
    parts = [p.strip() for p in plain.split(',') if p.strip()]
    if len(parts) >= 2:
        return [parts[0], ', '.join(parts[1:])]
    return parts[:1] or ['']
