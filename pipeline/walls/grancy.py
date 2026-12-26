"""Walls below the station (w19, reports 97, 98 and 111), measured on the classified laser points of 2025. build.py joins them to its own lists (join()).

Each line runs along the face of the wall as (x, z, ground at its foot, ground on top), the low side on the right.
- `ficelle`: the m2 between the station Grancy and the bridge over the Avenue Edouard-Dapples runs on an embankment; its west side is a wall down to the
  Chemin de la Ficelle, 0.7 m high at the station and 6 m at the bridge. (On the east side a path runs 0.7 m under the bed: the edge of the track holds that.)
- `stucky`: the Terrasse Alfred-Stucky, west side over the stair, south edge over the station, east side over the path; a railing all along
  (`stucky-gare`: the piece over the tracks).
- `grancy`: the terrace over the shops of the Boulevard de Grancy 4, behind their fronts (src/world/heroes/grancy.js); here only the cut in the ground."""

WALLS = {
    'ficelle': [
        (-403.13, -65.94, 423.9, 424.62), (-403.91, -62.42, 423.55, 424.5), (-404.39, -60.28, 423.3, 424.42), (-404.69, -58.91, 422.35, 424.38),
        (-405.65, -54.61, 422.1, 424.2), (-406.17, -52.27, 422.1, 424.09), (-406.61, -48.89, 420.25, 423.94), (-407.61, -44.40, 420.2, 423.75),
        (-408.15, -43.39, 419.7, 423.7), (-409.13, -39.0, 417.1, 423.5), (-411.73, -27.28, 416.6, 422.94),
        (-413.97, -17.23, 416.35, 422.45)],
    'stucky': [
        (-395.3, -127.7, 432.95, 433.35), (-395.5, -126.1, 432.1, 433.35), (-395.75, -124.4, 431.35, 433.37), (-396.1, -121.4, 430.15, 433.37),
        (-396.35, -119.6, 429.3, 433.38), (-396.55, -117.95, 428.15, 433.38), (-394.1, -117.55, 428.08, 433.4), (-391.6, -116.85, 428.1, 433.4),
        (-389.2, -116.4, 428.1, 433.4)],
    'stucky-gare': [(-389.2, -116.4, 428.1, 433.4), (-385.6, -115.71, 428.1, 433.4)],
    'stucky-est': [
        (-385.6, -115.71, 428.1, 433.4), (-381.8, -114.75, 428.2, 433.42), (-378.2, -114.05, 428.27, 433.42), (-377.8, -115.3, 431.2, 433.42),
        (-377.0, -118.2, 431.75, 433.38), (-376.25, -121.1, 432.2, 433.35), (-375.55, -123.9, 432.6, 433.33)],
    'grancy': [
        (-224.17, -118.82, 434.6, 439.05), (-223.88, -116.82, 434.6, 439.05), (-222.63, -115.48, 434.6, 439.05), (-211.09, -113.03, 434.65, 439.05),
        (-195.78, -109.77, 434.75, 439.08)],
    'grancy-escalier': [
        (-193.81, -110.38, 434.8, 439.05), (-185.54, -108.62, 434.9, 439.08), (-185.65, -107.62, 434.9, 439.15),
        (-180.76, -106.58, 434.95, 439.5), (-178.61, -106.13, 434.95, 439.7), (-167.07, -103.67, 434.8, 439.7), (-159.15, -101.99, 434.95, 439.7),
        (-159.45, -100.06, 434.95, 439.8)],
}
RAIL = {'stucky', 'stucky-gare', 'stucky-est'}
CONCRETE = set(WALLS)
BEHIND_FRONT = {'grancy', 'grancy-escalier'}
OVER = {'stucky-gare': 431.6}        # the trains pass below: its foot is on the roof of the station
UNDER_RAILS = {'street-1209093169l': (1.7, 420.9)}      # south abutment of the bridge over the Avenue Edouard-Dapples: up to z its top stays under the rails (421.3)
REPLACED = {'yard-rampe', 'se-168_-104', 'se-185_-108', 'm2-delices'}      # what stood there before



def clamp(name, z, foot, top):
    """Foot and top of a point where the trains pass over or under the wall."""
    upto, most = UNDER_RAILS.get(name, (-1e9, 0))
    return max(foot, OVER.get(name, 0)), min(top, most) if z < upto else top


def join(spots, drops, exact, fine, levels):
    """Adds the walls to the lists of build.py and takes the old ones out."""
    for some in (spots, drops):
        some[:] = [w for w in some if w[0] not in REPLACED]
    for name, pts in WALLS.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)
