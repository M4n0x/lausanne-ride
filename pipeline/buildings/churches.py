"""Church facades: which windows and which wall each church has, and where they fit on its LOD2 walls (used by build.py).

The shader (facade.js, "church windows") draws one row of tall windows per wall and, on a gable, a rose and a portal. Here
each wall gets its bays, the height of sill and head, and what stands in the middle bay; a wall without room stays plain.
"""
import numpy as np
import shapely
from shapely.geometry import Polygon

F_POINTED, F_ROUND = 1 << 13, 1 << 14          # facade flags (= facade.js bTall / bBalc) on walls of kind 2 and 3
MID_BAY = 32                                   # the shader's middle bay (rose, portal)

# OSM way -> look. arch: pointed | round | slot (narrow, square: 1960s and 1970s). stone: ashlar, else plaster in `wall`.
# Dates and architects: University of Bern, inventory "Transformationen staedtischer Sakraltopographien", Lausanne
LOOKS = {
    46881374: dict(arch='pointed', stone=True, wall='#99917f'),    # Methodist chapel, Riponne / Valentin (Hoole, 1867): grey rubble; its front: hero-palud/churches.js
    44645392: dict(arch='pointed', stone=True, wall='#bdb8a8'),    # Terreaux (van Muyden, Verrey, 1890)
    46823746: dict(arch='pointed', stone=False, wall='#cbc2ae'),   # Catholic Apostolic chapel (1893): beige plaster
    46538933: dict(arch='pointed', stone=False, wall='#dcd6c8'),   # Villard (1902)
    44650637: dict(arch='round', stone=False, wall='#ddd6c6'),     # Notre-Dame du Valentin (Perregaux, 1835)
    44787288: dict(arch='round', stone=True, wall='#b3a88f'),      # Croix-d'Ouchy (Fraisse, 1840; 1903): sandstone, like its tower (hero-palud/churches.js)
    44787283: dict(arch='round', stone=False, wall='#d9d3c5'),     # Sacre-Coeur (1879)
    48406898: dict(arch='round', stone=False, wall='#ddd5c3'),     # Saint-Redempteur (Brazzola, 1915)
    44423674: dict(arch='round', stone=True, wall='#c2bcac'),      # Villamont (La Roche, Staehelin, 1906)
    46912292: dict(arch='round', stone=True, wall='#bfb9a9'),      # Saint-Paul (1909)
    44834428: dict(arch='round', stone=False, wall='#dcd5c6'),     # Montolivet, chapel of the convent (about 1930)
    111752505: dict(arch='round', stone=False, wall='#dad4c6'),    # chapel of the Champittet school
    103187869: dict(arch='round', stone=False, wall='#dedacf'),    # Chamblandes
    46787958: dict(arch='slot', stone=False, wall='#b39e7a'),      # Bethusy (Cahen, 1960): buff brick
    516294247: dict(arch='slot', stone=False, wall='#b4b2ac'),     # Saint-Jacques (Maillard, 1972): exposed concrete
}
DEFAULT = dict(arch='round', stone=True, wall='#b5b2a5')


def looks_of(all_b, osm_b, parts):
    """{footprint id: look}: the church way covering most of a building, or lying in a merged block (`parts`)."""
    out = {}
    ways = [(int(str(o['id']).split('/')[-1]), o['poly']) for o in osm_b
            if o['tags'].get('amenity') == 'place_of_worship' or o['tags'].get('building') in ('church', 'chapel', 'synagogue')]
    for i, b in enumerate(all_b):
        if i not in parts and b['style'] != 'oldstone' and b['kind'] != 'Sakrales Gebaeude':
            continue
        best = max(((p.intersection(b['fp']).area, k) for k, p in ways if p.intersects(b['fp'])), default=(0.0, None))
        if best[0] < (15.0 if i in parts else 0.5 * b['fp'].area):
            continue
        if b['style'] == 'oldstone' or i in parts or best[1] in LOOKS:
            out[i] = LOOKS.get(best[1], DEFAULT)
    return out


def facades(T, U, E, pid, walls, info, look, terrain, roofs_over, faces_way, stats):
    """Church windows on the wall planes `walls`: fills U (bay units), E flags and ext.w in place -> {plane: door code}.
    roofs_over(x, z): heights of the roofs over a point (an aisle in front of the nave wall hides its foot)."""
    codes, fronts = {}, []
    flag = {'pointed': F_POINTED, 'round': F_ROUND}.get(look['arch'], 0)
    for p in walls:
        m = pid == p
        Tp, Up = T[m], U[m]
        L, V = float(Up.max()), Tp.reshape(-1, 3)
        if L < 1.3 or np.ptp(V[:, 1]) < 4.0:
            continue
        poly = shapely.union_all([Polygon(np.column_stack([Up[k], Tp[k, :, 1]])).buffer(0.02) for k in range(len(Tp))])
        k0, k1 = int(np.argmin(Up)), int(np.argmax(Up))
        a, b = V[k0][[0, 2]], V[k1][[0, 2]]
        n = np.cross(Tp[:, 1] - Tp[:, 0], Tp[:, 2] - Tp[:, 0]).sum(axis=0)[[0, 2]]
        n = n / max(np.hypot(*n), 1e-9)
        q = a + (b - a) * np.linspace(0.08, 0.92, 7)[:, None] + n * 1.6         # clear of the wall's own eaves
        g = terrain.height(q[:, 0], q[:, 1])
        top_at = lambda u: poly.intersection(shapely.LineString([(u, 0.0), (u, 2000.0)])).bounds[3::4]
        ends = [t[0] for t in (top_at(0.12 * L), top_at(0.88 * L)) if t and np.isfinite(t[0])]
        if not ends:
            continue
        eave, peak = min(ends), float(V[:, 1].max())
        low = max([float(g.max())] + [float(y) for x_, z_ in q for y in roofs_over(x_, z_) if y < eave - 2.0])
        gable = L > 5.0 and peak - eave > 1.5 and (top_at(0.5 * L) or (0.0,))[0] > eave + 1.2
        if gable:
            nb = 1 if L < 7.5 else 3 if L < 19 else 5
        else:
            nb = max(1, int(round(L / (3.2 if look['arch'] == 'slot' else 4.2))))
        bay = L / nb
        if bay > 10.2:
            continue
        hw = (min(0.12 * bay, 0.3) if look['arch'] == 'slot' else min(0.21 * bay, 0.72)) + 0.2
        head = min(eave - 0.7, low + 9.5)
        sill = low + max(1.7, 0.24 * (eave - low))
        base = float(info['base'][p])
        mids = [(k + 0.5) * bay for k in range(nb)]
        fits = lambda s, h: all(poly.contains(shapely.box(u - hw, s - 0.2, u + hw, h + 0.2)) for u in mids)
        while eave - 0.7 - sill >= 1.5 and not fits(sill, head):     # up past a sloping foot, or over an annex in front
            sill += 0.5
            head = min(eave - 0.7, max(head, sill + 4.5))
        if head - sill < 1.5 or not 0.0 <= sill - base < 25.5 or head - base >= 25.5:
            stats['church_walls_plain'] += 1
            continue
        sill, head = round((sill - base) * 10), round((head - base) * 10)
        E[m, :, 1] = E[m, :, 1] + flag + round(min(bay, 10.23) * 100)
        E[m, :, 3] = sill + head * 256
        U[m] = Up / bay
        stats['church_walls_windowed'] += 1
        if gable and flag:
            r = min(1.5, 0.3 * bay) + 0.25
            yr = base + head / 10 + 0.5 + r - 0.25
            rose = poly.contains(shapely.Point(0.5 * L, yr).buffer(r))
            mid = (a + b) / 2 + n * 0.5
            step = np.ptp(terrain.height(*np.array([mid + (b - a) / L * s for s in (-1.0, 1.0)]).T))
            fronts.append((p, m, nb, rose, bool(faces_way(shapely.LineString([a, b])) and step < 0.6 and low - g.max() < 0.1), poly.area))
    door = max((f for f in fronts if f[4]), key=lambda f: f[5], default=None)       # one portal: the largest gable on a way
    for f in fronts:
        p, m, nb, rose, _, _ = f
        portal = door is not None and p == door[0]
        if rose or portal:
            U[m] += MID_BAY - (nb - 1) / 2
            codes[p] = 1 if rose and portal else 2 if rose else 3
            stats['church_roses'] += rose
            stats['church_portals'] += portal
    return codes
