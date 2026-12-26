"""Terrasse de la Cathédrale: the round bastion over the garden of the Vieux-Lausanne and the wall of the court beside it, on the classified laser
points of 2025 (w19, report 84). build.py joins it to its own lists (join()).

Each line runs along the face of the wall as (x, z, ground at its foot, ground on top), the low side on the right. The terrace has a massive stone
parapet all along, its top level at 526.80 (from the Escaliers du Marché at x = 46 round both corners to x = 60, the middle of each metre within 526.64 to 526.93), 1.05 m over
the ground. Mapped was the edge only, without the parapet; from the bastion on a rule had followed the court's wall 6 m lower as the same wall, with a
kink and a sloping top."""

WALLS = {
    'cathedrale-sud': [
        # round the north-west corner, over the Escaliers du Marché
        (46.00, -932.30, 522.40, 525.80), (44.50, -931.60, 521.40, 525.80), (42.30, -930.55, 520.40, 525.80), (40.80, -929.60, 519.50, 525.80), (39.50, -928.40, 518.20, 525.80),
        (38.95, -927.40, 517.20, 525.80), (38.85, -926.40, 517.40, 525.80),
        # behind the house Rue Pierre-Viret 6: only the parapet looks out over its roof
        (39.10, -925.0, 521.0, 525.80), (39.54, -923.0, 521.0, 525.80), (40.30, -919.0, 521.0, 525.80), (41.12, -915.0, 521.0, 525.80), (41.87, -911.0, 521.0, 525.80), (42.72, -907.0, 521.0, 525.80),
        (43.26, -905.0, 521.0, 525.80), (43.72, -903.0, 519.0, 525.80),
        # the bastion over the garden
        (44.10, -901.0, 516.60, 525.80), (44.45, -898.8, 516.62, 525.80), (44.77, -897.0, 516.62, 525.80), (45.15, -895.0, 516.62, 525.80), (45.50, -893.8, 516.62, 525.80),
        (46.00, -892.6, 516.62, 525.80), (46.70, -891.75, 516.62, 525.80), (47.50, -891.15, 516.62, 525.80), (48.40, -890.87, 516.62, 525.80), (49.50, -890.88, 516.62, 525.80),
        (51.90, -891.15, 516.62, 525.80),
        # along the court of the former bishop's palace
        (52.20, -891.18, 522.80, 525.80), (54.50, -891.45, 522.80, 525.80), (57.50, -891.75, 522.80, 525.80), (60.20, -891.90, 522.80, 525.80)],
}
# courts over a garden and over a lane: a coping level with their ground
COURT = {
    'eveche-cour': [
        (52.10, -891.05, 516.62, 522.80), (52.20, -887.30, 516.58, 522.75), (54.10, -886.40, 516.58, 522.68), (54.50, -882.0, 516.54, 522.61), (55.00, -877.0, 516.56, 522.58),
        (55.90, -871.0, 516.52, 522.55), (56.30, -869.6, 516.52, 522.55)],
    # the school yard over the stairs to the Rue Centrale and the lane below the Pont Charles-Bessières: 8 to 10 m upright in the laser, a bank of asphalt before
    'grandes-roches-cour': [
        (94.20, -790.5, 499.40, 507.00), (100.40, -790.4, 499.40, 507.00), (100.60, -788.6, 498.60, 507.00), (101.35, -786.7, 497.60, 507.00), (103.40, -786.0, 495.40, 506.60), (104.60, -785.2, 495.40, 505.95),
        (104.60, -781.2, 495.20, 505.95), (105.40, -780.6, 497.00, 505.95), (107.60, -780.6, 497.15, 505.90), (109.40, -781.4, 497.15, 505.90), (111.20, -781.7, 497.15, 505.90), (115.20, -782.6, 497.15, 505.90),
        (119.20, -782.8, 497.15, 505.90), (123.20, -783.6, 497.15, 505.90), (127.20, -784.6, 497.15, 505.90), (131.20, -785.5, 497.15, 505.90), (135.20, -786.6, 497.20, 505.90), (139.20, -787.7, 497.30, 505.90),
        (142.60, -788.6, 497.95, 505.90), (144.30, -789.4, 498.00, 505.90), (144.50, -792.3, 498.00, 505.90), (146.40, -792.6, 498.00, 505.90), (148.60, -793.4, 498.00, 505.10), (150.60, -793.6, 498.00, 504.00)],
}
MOVED = {1493604424}           # the mapped wall it replaces


def join(spots, drops, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py; `drops`: a parapet stands on them."""
    for lines, into in ((WALLS, drops), (COURT, spots)):
        for name, pts in lines.items():
            into.append((name, [p[:2] for p in pts]))
            levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
        exact |= set(lines)
        fine |= set(lines)
    moved |= MOVED
