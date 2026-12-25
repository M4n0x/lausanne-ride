"""Rue Pierre-Viret, south side: one wall with a parapet from the terrace over the Escaliers du Marché to the stair 342145006, placed on the
classified laser points of 2025 (w19, reports 8 and 9). build.py joins it to its own lists (join()).

Each line runs along the face of the wall as (x, z, ground at its foot, ground on top), the low side on the right. Mapped are two pieces with a
gap between them, half a metre beside the edge; the ground hung down through the gap. The ground on both sides is in
pipeline/terrain/laser25.json ('viret-pied')."""

WALLS = {
    'viret-sued': [
        (19.70, -878.90, 505.05, 512.65), (20.15, -877.02, 505.25, 512.59), (20.52, -875.66, 505.55, 512.55), (20.79, -873.21, 505.40, 512.52), (21.06, -870.88, 505.50, 512.48),
        (21.12, -870.29, 505.55, 512.48), (22.35, -869.12, 506.33, 512.48), (24.01, -868.83, 506.78, 512.50), (27.97, -868.24, 507.28, 512.54), (29.32, -867.52, 507.36, 512.55),
        (30.66, -865.33, 506.77, 512.61), (32.08, -862.99, 506.55, 512.65), (33.52, -860.68, 505.95, 512.69), (35.12, -858.47, 505.80, 512.71), (36.73, -856.25, 505.75, 512.74),
        (38.54, -854.20, 505.75, 512.78), (40.37, -852.16, 505.35, 512.84), (42.24, -850.21, 505.38, 512.90), (44.21, -848.31, 505.42, 512.97), (46.36, -846.64, 505.77, 513.01),
        (48.58, -844.82, 506.09, 513.05)],
    # the landing of the stair over the path, which goes on level under it along the houses
    'viret-podest': [(48.62, -844.75, 506.10, 511.60), (48.70, -843.75, 506.15, 511.60), (48.80, -842.70, 506.18, 511.60)],
}
MOVED = {342169744}            # the mapped wall it replaces


# On the parapets stands an iron railing (photos of Wikimedia Commons, 2016 to 2021: the street beside the roof of the covered stairs, and from the
# cathedral's terrace); up to this height over the ground, its lower part is hidden in the stone.
RAIL = {n: 1.4 for n in ('viret-sued', 'viret-n', 'viret-s', 'cathedrale-ouest')}


def join(drops, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py; `drop`: a parapet stands on them."""
    for name, pts in WALLS.items():
        drops.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
    moved |= MOVED
