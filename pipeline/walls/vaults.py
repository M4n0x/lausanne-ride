"""Tunnel mouths with a round vault behind a front of stone, measured on the laser points of 2025 and on photographs (w19). build.py joins them to its own
lists (join()); src/world/roads/arched.js draws the fronts themselves (`f` in the data), src/world/walls/index.js the vault behind them (`a`).

Tunnel de la Barre: half a round arch of 8.94 m on upright walls, its crown 10.85 m over the street, between battered pillars, a cornice and a parapet 13 m up. The laser hits
the two fronts (they look west and east) with 230 and 100 points within 5 cm of a plane. The passage for pedestrians beside it comes out of the curved wall south of the west front.
Avenue William-Fraisse under the railway: one flat arch over the street and both its pavements (report 137, twice). Laser of 2025, 1 to 5 m before the fronts: from wall
to wall 12.8 m in the south and 15 m in the north, 7.8 and 9.4 m of them carriageway; here 14.15 m all through, east wall where it was. Mapped as an arched bridge; the laser
sees nothing of faces that look south or north: height and rise are guesses (vehicles up to 3.6 m; 2.3 m over the pavement at the walls).

THROUGH as in north.py, and: rise = how much of the opening's height belongs to the vault, axis = its middle line from front to front, heads = the two headwalls (low side on
their right). RISE: the same for a mouth build.py measures itself (height of the opening, rise). HEADS: a passage's mouth in a wall that does not stand square to it."""

THROUGH = {
    23405137: dict(wide=(8.94, 0.0, (0.0, 0.0), (3.53, 3.53)), ends=((514.75, 527.95, 10.85), (515.82, 529.42, 10.85)), rise=4.47,
                   axis=((122.739, -1264.713), (179.131, -1261.577)),
                   heads=(((123.163, -1272.702), (122.315, -1256.724)), ((178.707, -1253.588), (179.555, -1269.566)))),
}
RISE = {24976122: (5.6, 3.3)}
FRONTS = {23405137, 24976122}      # their mouths' fronts are drawn by arched.js
HEADS = {(126785734, 0): dict(line=((121.87, -1256.73), (120.26, -1252.86)), y=514.88, top=522.5, high=2.9)}
STONE = {126785734}                            # the wall round a passage's mouth is the stone wall beside it

# (x, z, ground at the foot, ground on top): the faces of the walls beside the fronts, low side on the right
WALLS = {
    # Place du Tunnel, the curved wall under the house north of the west front, from the stairs to its pillar
    'barre-ouest': [(110.8, -1281.6, 514.8, 521.1), (113.5, -1280.6, 514.8, 521.5), (118.2, -1279.6, 514.7, 522.4), (120.3, -1278.5, 514.7, 522.6), (121.6, -1276.9, 514.7, 522.8),
                    (122.3, -1275.2, 514.7, 523.0), (122.75, -1272.6, 514.65, 522.9)],
    # ...and south of it, from the passage's mouth
    'barre-ouest-s': [(120.26, -1252.86, 514.85, 522.3), (119.71, -1252.19, 514.8, 522.1), (118.7, -1251.24, 514.8, 521.9), (117.22, -1250.32, 514.8, 521.65), (115.6, -1249.8, 514.8, 520.8),
                      (114.7, -1249.7, 514.8, 520.5), (112.9, -1249.7, 515.3, 520.2)],
    # north of the east front: the ground at its foot climbs with the bank before it
    'barre-est-n': [(179.7, -1269.6, 517.6, 529.5), (180.92, -1270.15, 518.26, 529.38), (181.17, -1271.14, 518.83, 529.31), (181.32, -1272.14, 519.58, 529.23), (181.57, -1273.12, 520.28, 529.15),
                    (181.93, -1274.11, 520.98, 529.1), (182.41, -1275.08, 521.51, 528.97), (182.9, -1276.05, 522.14, 528.87), (183.67, -1277.02, 522.92, 528.78), (184.44, -1277.98, 523.53, 528.64),
                    (186.77, -1279.86, 525.04, 528.42), (188.35, -1280.77, 525.71, 528.24), (189.7, -1281.8, 526.0, 528.1)],
}
# ...and south of it, along the stair down from the street above, with a parapet of 1 m on the ground on top
DROPS = {
    'tunnel-escaliers': [(185.9, -1241.5, 519.8, 521.6), (183.7, -1242.8, 518.0, 523.1), (181.9, -1245.4, 517.1, 524.0), (180.6, -1247.7, 516.4, 525.6), (180.5, -1250.1, 516.15, 526.5),
                         (180.3, -1251.5, 516.1, 526.8), (180.2, -1253.1, 516.1, 527.2), (180.1, -1253.55, 516.1, 527.3)],
}
GONE = {131222828, 127103206}                  # the mapped walls they replace


def line(way, end):
    """The measured headwall of one end of a way, or None."""
    h = HEADS.get((way, end))
    return list(h['line'] if h else THROUGH[way]['heads'][end]) if h or way in THROUGH else None


def keys(way):
    """What the data says of a mouth: `a` m of its height are a round vault, `f` its front is drawn elsewhere."""
    a = THROUGH[way]['rise'] if way in THROUGH else RISE[way][1] if way in RISE else None
    return {**({'a': a} if a else {}), **({'f': 1} if way in FRONTS else {})}


def join(spots, drops, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py."""
    for name, pts in {**WALLS, **DROPS}.items():
        (spots if name in WALLS else drops).append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
        exact.add(name)
        fine.add(name)
    moved |= GONE
