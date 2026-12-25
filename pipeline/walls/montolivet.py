"""Chemin de Montolivet under the railway, by hand on the classified laser points of 2025 (w19). build.py joins it to its own lists (join()).

The street falls evenly by about 18 %, from 446.4 m at its upper mouth to 435.6 m at the lower one, between walls 3 m apart. It runs under the two tracks towards Bern
(449.7 m), through an open cut of 9 m, and under the service road (446.5 m), the yard (445.6 m) and the two tracks towards Simplon (441.0 m). The bare ground of 2021 has no
bridges: it had a trench there up to 8 m deep, which no street of the game reached. The ground on top is in pipeline/terrain/laser25.json ('montolivet').
Not built: the gap of 2 m between the yard and the main line (z 148 to 150), where daylight falls on the street. The tunnel goes on under it.

THROUGH as in north.py: wide = opening in m, its middle to the right of the way, how far inside each end the headwall stands, how far it reaches past the opening;
ends = level, ground on top and height of the opening at each end (sign: 2.8 m)."""

THROUGH = {
    1243248404: dict(wide=(3.1, 0.2, (0.0, 0.0), (0.15, 0.15)), ends=((446.4, 449.75, 2.9), (444.45, 449.7, 2.9))),
    45873086: dict(wide=(3.6, 0.15, (0.05, 0.0), (1.8, 1.8)), ends=((442.75, 446.0, 2.85), (435.62, 441.0, 2.85))),
}
# (x, z, ground at the foot, ground on top): the faces of the walls beside the open pieces, low side on the right
WALLS = {
    'montolivet-ouest': [(408.5, 122.5, 442.75, 446.1), (409.4, 120.8, 443.0, 446.9), (409.75, 118.0, 443.55, 447.5), (410.15, 116.0, 443.95, 448.2), (410.25, 113.3, 444.45, 449.5)],
    'montolivet-est': [(413.7, 113.3, 444.45, 449.4), (413.1, 116.0, 443.95, 447.5), (412.9, 118.0, 443.55, 446.7), (413.05, 120.0, 443.2, 446.45), (413.4, 121.0, 443.0, 446.3),
                       (414.2, 122.0, 442.8, 446.1), (414.6, 122.6, 442.7, 446.0)],
    'montolivet-sud-est': [(410.25, 160.0, 435.55, 440.9), (410.3, 161.5, 435.35, 439.1), (410.35, 163.5, 435.0, 437.4), (410.35, 165.0, 434.85, 436.4), (410.35, 166.3, 434.7, 435.6)],
}


def join(spots, exact, fine, levels):
    """Adds the walls to the lists of build.py."""
    for name, pts in WALLS.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
