#!/usr/bin/env python3
"""The small things of the street that OpenStreetMap maps as points: cash machines, taxi ranks, car sharing, lift gates, gates, pumps, signposts, signs of car parks ...
    .venv/bin/python -W ignore pipeline/props/objects.py <answer.json>   # Overpass answer to QUERY -> objects.json (only when the map is new)
build.py calls place(): it finds each thing a spot on the ground or on a wall and hands it to the `park` list of props.json. Kinds: src/world/props/parks.js."""
import collections, gzip, json, math, pathlib, struct, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
FILE = ROOT / 'pipeline/props/objects.json'
QUERY = '''[out:json][timeout:120][bbox:46.495,6.605,46.533,6.662];
(nwr["amenity"~"^(toilets|charging_station|bicycle_repair_station|compressed_air|public_bookcase|taxi|car_sharing|atm|vending_machine|shower|parcel_locker|post_box)$"];
 nwr["barrier"~"^(bollard|gate|lift_gate|swing_gate|cycle_barrier|block)$"]; nwr["emergency"="defibrillator"]; nwr["tourism"="information"];
 node["highway"="speed_camera"];);
out center;'''

# the car parks the public drives into: (name on the sign, x, z of the mouth, way that leads in, highest car). Mouths: amenity=parking_entrance, or the end of the tunnel
CAR_PARKS = [
    ('Montbenon', -469.6, -717.3, 23407006, 0), ('Montbenon', -615.2, -574.1, 23407480, 0), ('Chauderon', -627.5, -968.9, 25507651, 0),
    ('Centre', -583.0, -870.0, 352056670, 2.1), ('Centre', -644.8, -853.4, 550836260, 0), ('Riponne', -108.8, -1045.1, 23406834, 1.95), ('Riponne', -105.4, -1052.2, 61453993, 1.95),
    ('Rôtillon', 105.9, -737.0, 69720414, 0), ('Mon-Repos', 473.2, -577.1, 360123307, 0), ('Bellefontaine', 363.6, -289.8, 48473268, 0), ('Bellefontaine', 378.5, -287.9, 48473272, 0),
    ('Saint-François', -259.4, -653.8, 1272706943, 0), ('Saint-François', -285.0, -661.1, 917840857, 0), ('Hôpitaux', 870.4, -1202.4, 8599806, 1.9), ("Port d'Ouchy", -794.7, 706.2, 0, 0)]


def kind(t):
    """the model for a mapped thing, or None"""
    a, b = t.get('amenity'), t.get('barrier')
    if t.get('indoor') == 'yes' or a in ('vending_machine', 'atm', 'parcel_locker') and str(t.get('level', '0')).startswith('-'):
        return None
    if a == 'vending_machine':
        return {'newspapers': 'newsBox', 'excrement_bags': 'dogBags', 'parking_tickets': 'meter', 'public_transport_tickets': 'ticketm'}.get(t.get('vending'))
    if a:
        return dict(toilets='wcSign', charging_station='chargePost', bicycle_repair_station='repairPost', compressed_air='airPost', public_bookcase='bookBooth', taxi='taxiSign', car_sharing='carShareSign',
                    atm='cashMachine', shower='beachShower', parcel_locker='parcelLocker', post_box='postbox').get(a)
    if b:
        return dict(bollard='bollard', gate='gateLeaf', lift_gate='boomGate', swing_gate='gateLeaf', cycle_barrier='cycleFrame', block='concreteBlock').get(b)
    if t.get('emergency') == 'defibrillator':
        return 'defibBox' if t.get('indoor') == 'no' else None
    if t.get('information') == 'guidepost':
        return 'hospitalPost' if t.get('operator') == 'CHUV' else 'hikePost'
    if t.get('information') in ('map', 'citymap', 'board'):
        return 'infoBoard'
    return {'speed_camera': 'speedCamera'}.get(t.get('highway'))


def main(answer):
    from pyproj import Transformer
    tr, out = Transformer.from_crs(4326, 2056, always_xy=True), []
    for e in json.loads(pathlib.Path(answer).read_text())['elements']:
        c, k = e.get('center', e), kind(e.get('tags', {}))
        if not k or 'lat' not in c:
            continue
        E, N = tr.transform(c['lon'], c['lat'])
        x, z = round(E - 2538250, 1), round(1151750 - N, 1)
        if abs(x) < 1245 and abs(z) < 1495:
            out.append([k, x, z, e['id']])
    FILE.write_text('[' + ',\n'.join(json.dumps(q) for q in sorted(out)) + ']\n')
    print(collections.Counter(q[0] for q in out))


# ---------------------------------------------------------------- a place for each
WALL = {'cashMachine': 7, 'defibBox': 6}                     # hangs on a drawn wall: m from the mapped point at most
REACH = {'taxiSign': 9, 'carShareSign': 7, 'infoBoard': 2, 'bookBooth': 2, 'hikePost': 4, 'hospitalPost': 4, 'speedCamera': 5, 'wcSign': 7, 'newsBox': 4, 'parcelLocker': 5}      # others: 3
ALONG = {'taxiSign', 'carShareSign', 'carParkSign', 'hikePost', 'speedCamera', 'wcSign'}     # read by those who ride along the street, not across it
OMIT = {4178935692,       # (the WC beside the metro at (219, -524): its sign stood in the line of the ride from the bicycle dock, wherever there was room for it)
        5837828581}       # (the cash machine of the post on the Place de la Riponne: at the back of the covered walk, drawn there by src/world/hero-palud/arcade.js; it hung in an open arch)
LABEL = {'taxiSign': 'TAXI', 'carShareSign': 'Mobility', 'wcSign': 'WC'}


def place(b):
    """b: the names of build.py. -> rows for `park`, [(row, text)] , and what found no place"""
    shapely = b['Point'], b['LineString'], b['Polygon'], b['STRtree']
    Point, LineString, Polygon, STRtree = shapely
    objects = [tuple(q) for q in json.loads(FILE.read_text()) if q[3] not in OMIT]
    rows, texts, lost, moved = [], [], collections.Counter(), collections.Counter()
    models, extra, height = b['PARK_MODELS'], b['extra'], b['height']

    # doors, garage gates and mouths keep free; so do parking bays and the cars in them
    raw = gzip.decompress((ROOT / 'public/data/buildings/details.bin.gz').read_bytes())
    doors = [q for q in (struct.unpack_from('<5fBBH', raw, 8 + 24 * i) for i in range(struct.unpack_from('<I', raw, 4)[0])) if q[5] == 3]
    door_tree = STRtree([Point(q[0], q[2]) for q in doors])
    lots = json.loads((ROOT / 'pipeline/roads/lots.json').read_text())['rows']
    bays = [Polygon([r['p0'], r['p1'], r.get('q1') or [r['p1'][i] + r['q0'][i] - r['p0'][i] for i in (0, 1)], r['q0']]).buffer(0) for v in lots.values() for r in v]
    pk = json.loads((ROOT / 'public/data/traffic/parked.json').read_text())['cars']
    for i in range(0, len(pk), 4):
        x, z, h = pk[i] / 10, pk[i + 1] / 10, math.radians(pk[i + 2])
        bays.append(LineString([(x - 2.1 * math.sin(h), z + 2.1 * math.cos(h)), (x + 2.1 * math.sin(h), z - 2.1 * math.cos(h))]).buffer(1.05, cap_style='flat'))
    bay_tree = STRtree(bays)
    wall_tool = lambda spots: json.loads(subprocess.run(['node', str(ROOT / 'pipeline/props/wall_spots.mjs')], input=json.dumps(spots), capture_output=True, text=True, check=True).stdout)

    def beside(x, z, reach=12):
        n = b['nearest_way'](x, z, reach=reach)
        return n and (n[2], n[3], n[0])

    def heading(k, x, z):
        n = beside(x, z, 25)
        if not n:
            return 0
        h = b['heading_to'](x, z, n[0], n[1])
        return round(h + 90) % 360 if k in ALONG else round(h) % 360

    def stands(o, x, z, own=()):
        """may the thing stand there?"""
        o.setdefault('s', None)
        r = 0.2
        solids = b['park_solids'](o, x, z)
        if b['park_clash'](o, x, z) or not b['clear'](x, z, r, True) or b['bank'](x, z) or not b['not_on_pole'](x, z, 0.5):
            return False
        if any(len(gate_tree.query(g, 'dwithin', 0.8)) or len(bay_tree.query(g, 'dwithin', 0.15)) or len(door_tree.query(g, 'dwithin', 1.1)) or len(solid_tree.query(g, 'dwithin', 0.25)) for g in solids):
            return False
        if any(g.distance(q) < 0.25 for g in solids for q in put_solid) or any(len(trunks.query(g, 'dwithin', 0.65 + (0 if len(q) == 4 else min(q[2] - q[0], q[3] - q[1]) / 2))) for g, q in zip(solids, models[o['k']]['c'])):
            return False
        if any(lines[i][0].distance(g) < lines[i][1] for g in solids for i in line_tree.query(g.buffer(1.4))):
            return False
        n = beside(x, z)
        return not n or not b['walled_off']((n[0], n[1]), (x, z)) and abs(height(x, z) - height(n[0], n[1])) < 0.9

    def add(o, text=None):
        o.setdefault('s', None)
        if text:
            texts.append((len(rows), text))
        rows.append((o['k'], o['x'], o['z'], o['h'], *([a / m for a, m in zip(o['s'], models[o['k']]['s'])] if o.get('s') else (1, 1, 1))))
        put_solid.extend(b['park_solids'](o, o['x'], o['z']) if models[o['k']]['c'] else [])
        b['occupy'](o['x'], o['z'], 0.4)

    def search(k, x, z, reach, text=None, s=None):
        for d in [0.25 * i for i in range(int(reach / 0.25) + 1)]:
            for a in range(0, 360, 30) if d else (0,):
                px, pz = x + d * math.sin(math.radians(a)), z - d * math.cos(math.radians(a))
                o = dict(k=k, x=px, z=pz, h=heading(k, px, pz), s=s)
                if stands(o, px, pz):
                    add(o, text)
                    moved[k] += d > 2
                    return True
        return False

    # as far from the middle of every way as test/parks.test.js asks, and 5 cm; and no tree of the survey gives way to a sign (trees/exclusions.mjs: 0.6 m)
    lines = [(LineString([w['pts'][i:i + 2] for i in range(0, len(w['pts']), 2)]), max(min(w['width'] / 2, 1) + 0.3, 1.05)) for w in b['ROADS'] if not (w['tunnel'] or w['bridge'] or w.get('area') or w.get('indoor')) and len(w['pts']) >= 4]
    line_tree, trunks = STRtree([q[0] for q in lines]), b['TRUNKS']
    put_solid, solid_tree = [], b['STRtree']([g for g, _ in b['park_solid']])

    # ---- on walls: every spot along the houses around, the nearest one with a drawn wall, no door and nothing before it
    asked, spots = [], []
    for o in objects:
        if o[0] not in WALL:
            continue
        k, x, z, _ = o
        near, W = [], models[k]['s'][0] / 2
        for i in b['fp_tree'].query(Point(x, z).buffer(WALL[k])):
            ring = b['fp'][i].exterior
            for s in [0.5 * j for j in range(int(ring.length / 0.5))]:
                q, p, n = ring.interpolate(s), ring.interpolate(max(s - 0.4, 0)), ring.interpolate(min(s + 0.4, ring.length))
                L = math.dist((p.x, p.y), (n.x, n.y))
                if math.dist((q.x, q.y), (x, z)) > WALL[k] or L < 0.75:
                    continue
                nx, nz = -(n.y - p.y) / L, (n.x - p.x) / L
                if b['fp'][i].contains(Point(q.x + nx * 0.3, q.y + nz * 0.3)):
                    nx, nz = -nx, -nz
                fx, fz = q.x + nx * 0.7, q.y + nz * 0.7
                if b['in_fp'](fx, fz) or b['in_building'](fx, fz) or b['on_street'](fx, fz) or b['in_wall'](fx, fz, 0.3) or b['centre_dist'](q.x + nx * 0.2, q.y + nz * 0.2) < 1.7:
                    continue
                if any(math.hypot(doors[j][0] - q.x, doors[j][2] - q.y) < doors[j][4] / 2 + W + 0.25 for j in door_tree.query(Point(q.x, q.y).buffer(3))):
                    continue
                near.append((math.dist((q.x, q.y), (x, z)), q.x, q.y, nx, nz))
        near = sorted(near)[:24]
        asked.append((o, len(spots), len(near)))
        spots += [[*q[1:], models[k]['y'], models[k]['s'][1], W] for q in near]
    got = wall_tool(spots)
    gate_tree = STRtree([LineString([(g[0], g[1]), (g[2], g[3] + 1e-6)]) for g in got['gates']])
    shop_tree = STRtree([LineString([(g[0], g[1]), (g[2], g[3] + 1e-6)]) for g in got['shops']])
    glass = [bool(len(shop_tree.query(Point(q[:2]), 'dwithin', q[6] + 0.1))) for q in spots]
    for (k, x, z, _), i0, n in asked:
        for i in sorted(range(i0, i0 + n), key=lambda i: glass[i]):          # beside the shop windows rather than in one
            qx, qz, nx, nz = spots[i][:4]
            d = got['walls'][i]
            if d is None or len(gate_tree.query(Point(qx, qz), 'dwithin', spots[i][6] + 0.3)):
                continue
            px, pz = qx + nx * (d + 0.01), qz + nz * (d + 0.01)
            if not b['free'](px + nx * 0.4, pz + nz * 0.4, 0.3):
                continue
            add(dict(k=k, x=px, z=pz, h=round(math.degrees(math.atan2(nx, -nz)) * 10) / 10))
            break
        else:
            lost[k] += 1

    # ---- the signs of the car parks: on the right of the way in, 5 to 25 m before the mouth
    ways = {w['id']: w for w in b['ROADS']}
    for name, x, z, wid, top in CAR_PARKS:
        w, text = ways.get(wid), f'P|{name}|{top or ""}'
        done = any(t == text and math.dist(rows[i][1:3], (x, z)) < 25 for i, t in texts)      # (two mouths side by side share one sign)
        if w and not done:
            line = b['street_line'](w)
            way = line if line['line'].project(Point(x, z)) > line['line'].length / 2 else b['reverse'](line)
            for back in (6, 4, 8, 10, 13, 16, 20, 25, 3):
                s = way['line'].length - back
                if s < 1 or done:
                    continue
                c, e = way['line'].interpolate(s), way['line'].interpolate(min(s + 1, way['line'].length))
                L = math.dist((c.x, c.y), (e.x, e.y)) or 1
                tx, tz = (e.x - c.x) / L, (e.y - c.y) / L
                for side in (1, -1):
                    for off in (0.6, 0.9, 1.3, 1.8, 2.4, 3.2):
                        u = side * (b['half_at'](way, s) + off)
                        o = dict(k='carParkSign', x=c.x - tz * u, z=c.y + tx * u, h=round(b['heading_to'](0, 0, -tx, -tz)) % 360)
                        if not done and stands(o, o['x'], o['z']):
                            add(o, text)
                            done = True
        if not done and not search('carParkSign', x, z, 12, text):
            lost['carParkSign'] += 1
            print('no place for the sign of the car park', name, x, z)

    # ---- across a way: lift gates (raised), gates (open), cycle barriers (their frames at the edges): what a bicycle passes in the street it passes here
    for k, x, z, _ in objects:
        if k not in ('boomGate', 'gateLeaf', 'cycleFrame'):
            continue
        n = b['nearest_way'](x, z, reach=3)
        if not n:
            lost[k] += 1
            continue
        line = n[0]['line']
        s = line.project(Point(x, z))
        p, q = line.interpolate(max(s - 0.7, 0)), line.interpolate(min(s + 0.7, line.length))
        c, L = line.interpolate(s), math.dist((p.x, p.y), (q.x, q.y)) or 1
        tx, tz, half = (q.x - p.x) / L, (q.y - p.y) / L, max(b['half_at'](n[0], s), 0.8)
        if math.dist((c.x, c.y), (x, z)) > 2.5 or k == 'gateLeaf' and half > 3.4:         # (a square or the mouth of a street: the map does not say where in it the gate hangs)
            lost[k] += 1
            continue
        if k == 'gateLeaf':                       # the leaves swing into the yard: away from the nearest street with a name
            m = b['nearest_way'](c.x, c.y, vehicles_only=True, reach=60)
            street = min((w['line'].distance(Point(c.x + e * tx * 4, c.y + e * tz * 4)), e) for e in (1, -1) for w, _ in b['near_ways'](c, 60) if w['kind'] in b['CAR'][:6]) if any(
                w['kind'] in b['CAR'][:6] for w, _ in b['near_ways'](c, 60)) else (0, -1)
            if street[1] == 1:
                tx, tz = -tx, -tz
        n0 = 0
        for side in (1, -1):
            if n0 and k == 'boomGate':
                break
            for off in (0.4, 0.55, 0.75, 1.0, 1.4) + ((1.9, 2.5) if k == 'boomGate' else ()):
                u = side * (max(half, 0.95 if k == 'gateLeaf' else 0) + off + (0.4 if k == 'cycleFrame' else 0))
                # heading: the boom leans over the way (+x towards it), a leaf runs back from its post (+z into the yard), a frame stands across
                h = math.degrees(math.atan2(-tx * side, tz * side)) if k == 'boomGate' else math.degrees(math.atan2(-tx, tz)) if k == 'gateLeaf' else math.degrees(math.atan2(tx, -tz))
                o = dict(k=k, x=c.x - tz * u, z=c.y + tx * u, h=round(h) % 360)
                if k == 'gateLeaf':
                    o['s'] = [models[k]['s'][0], models[k]['s'][1], min(max(half, 0.9), 2.4)]
                if stands(o, o['x'], o['z']):
                    add(o)
                    n0 += 1
                    break
        if not n0:
            lost[k] += 1

    # ---- everything else on the ground beside its mapped point
    drawn = {'meter': extra['meters'], 'ticketm': extra['ticketm'], 'postbox': extra['postboxes'], 'infoBoard': [q[1:3] for q in b['park'] if q[0] == 'infoBoard'], 'bookBooth': [q[1:3] for q in b['park'] if q[0] == 'bookBooth']}
    for k, x, z, i in objects:
        if k in WALL or k in ('boomGate', 'gateLeaf', 'cycleFrame', 'bollard'):
            continue
        if any(math.dist((x, z), q[:2]) < 5 for q in drawn.get(k, [])) or k == 'ticketm' and b['at_desk'](x, z, 3.5):       # (a bus shelter brings its own machine)
            continue
        if k in ('meter', 'ticketm', 'postbox'):                  # (kinds the game has already: the first try looked 2.5 m around)
            p = b['find'](x, z, {'meter': 0.25, 'ticketm': 0.45, 'postbox': 0.3}[k], 6)
            if not p or len(door_tree.query(Point(p), 'dwithin', 1.2)) or len(bay_tree.query(Point(p), 'dwithin', 0.4)):
                lost[k] += 1
                continue
            n = beside(*p, 25)
            drawn[k].append((*p, b['heading_to'](*p, n[0], n[1]) if n else 0))
            b['occupy'](*p, 0.4)
            moved[k] += 1
            continue
        if not search(k, x, z, REACH.get(k, 3), LABEL.get(k)):
            lost[k] += 1

    # ---- bollards mapped on the middle of a way for people: pairs beside the line one rides on, 1.4 m apart to the edges
    for k, x, z, _ in objects:
        if k != 'bollard' or any(math.dist((x, z), q[:2]) < 1.2 for q in extra['bollards']):
            continue
        n = b['nearest_way'](x, z, reach=1.5)
        put = 0
        if n and n[0]['kind'] in b['FOOT']:
            line = n[0]['line']
            s = line.project(Point(x, z))
            p, q, c = line.interpolate(max(s - 0.7, 0)), line.interpolate(min(s + 0.7, line.length)), line.interpolate(s)
            L = math.dist((p.x, p.y), (q.x, q.y)) or 1
            tx, tz, half = (q.x - p.x) / L, (q.y - p.y) / L, b['half_at'](n[0], s)
            for u in [e * (1.25 + 1.4 * j) for j in range(5) for e in (1, -1)]:
                px, pz = c.x - tz * u, c.y + tx * u
                if abs(u) < max(half, 1.3) and b['clear'](px, pz, 0.1, mapped=True) and not len(solid_tree.query(Point(px, pz), 'dwithin', 0.4)):
                    extra['bollards'].append((px, pz, 0))
                    b['occupy'](px, pz, 0.15)
                    put += 1
        p = None if put or n and n[1] < 0.3 else b['find'](x, z, 0.1, 1.5, mapped=True)      # (beside the ways: it only stands a little too near)
        if p and all(math.dist(p, q[:2]) > 1.1 for q in extra['bollards']) and not len(solid_tree.query(Point(p), 'dwithin', 0.4)) and not len(door_tree.query(Point(p), 'dwithin', 1.0)):
            extra['bollards'].append((*p, 0))
            b['occupy'](*p, 0.15)
            put = 1
        lost['bollard'] += not put

    # ---- a pay machine at every car park with bays read off the photo and fee=yes, on its edge towards the way that leads in (where on the edge: a guess)
    for e in b['OSM']:
        t = e.get('tags', {})
        if e['type'] != 'way' or t.get('amenity') != 'parking' or t.get('fee') != 'yes' or str(e['id']) not in lots or sum(r['n'] for r in lots[str(e['id'])]) < 6:
            continue
        lot = Polygon(b['geom'](e)).buffer(0)
        if lot.is_empty or any(lot.distance(Point(q[:2])) < 12 for q in extra['meters']):
            continue
        ring, best = lot.buffer(0.8).exterior, []
        for j in range(int(ring.length)):
            p = ring.interpolate(j)
            n = beside(p.x, p.y, 8)
            if n and b['clear'](p.x, p.y, 0.25) and not len(bay_tree.query(p, 'dwithin', 0.4)) and not len(door_tree.query(p, 'dwithin', 1.2)) and not b['walled_off']((n[0], n[1]), (p.x, p.y)) and b['not_on_pole'](p.x, p.y, 0.5):
                best.append((math.dist((p.x, p.y), n[:2]), p.x, p.y, n))
        if not best:
            lost['meterAtLot'] += 1
            continue
        _, x, z, n = min(best, key=lambda q: q[0])
        extra['meters'].append((x, z, b['heading_to'](x, z, n[0], n[1])))
        b['occupy'](x, z, 0.4)
    # ---- the landmark models have no outline in the list of houses: what would stand in one, or behind a drawn wall, goes
    front = []
    for k, x, z, h, *_ in rows:
        n, a = beside(x, z, 25), math.radians(h)
        d = (math.sin(a), -math.cos(a)) if k in WALL or not n else ((n[0] - x) / (math.dist(n[:2], (x, z)) or 1), (n[1] - z) / (math.dist(n[:2], (x, z)) or 1))
        front.append((x + 0.35 * d[0], z + 0.35 * d[1], *d, 3 if k in WALL or not n else math.dist(n[:2], (x, z)) - 0.35))
    front += [(x + 0.35 * math.sin(math.radians(h)), z - 0.35 * math.cos(math.radians(h)), 0, -1, 0) for _, x, z, h, *_ in rows]     # (and before its face)
    solid = json.loads(subprocess.run(['node', str(ROOT / 'pipeline/props/in_solid.mjs')], input=json.dumps(front), capture_output=True, text=True, check=True).stdout.splitlines()[-1])
    solid = [p or q for p, q in zip(solid, solid[len(rows):])]
    lost.update(r[0] for r, s in zip(rows, solid) if s)
    new = {i: n for n, i in enumerate(i for i, s in enumerate(solid) if not s)}
    rows, texts = [rows[i] for i in new], [(new[i], t) for i, t in texts if i in new]
    return rows, texts, dict(lost), {k: v for k, v in moved.items() if v}


if __name__ == '__main__':
    main(sys.argv[1])
