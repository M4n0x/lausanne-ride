#!/usr/bin/env python3
"""Fetch every named shop / amenity / hotel / office POI in the game bbox from Overpass.

  .venv/bin/python pipeline/signs/fetch_pois.py   → data-raw/signs/pois.json (cached; --force to refetch)

One polite request (User-Agent ca-monte-build/0.1); nodes as points, ways/relations with `out center`.
"""
import json
import os
import sys
import time

import requests

BBOX = '46.495,6.605,46.533,6.662'
OUT = 'data-raw/signs/pois.json'
AMEN = ('restaurant|cafe|bar|pub|fast_food|ice_cream|bank|pharmacy|post_office|cinema|theatre|nightclub|'
        'bureau_de_change|biergarten|food_court|dentist|doctors|clinic|veterinary|marketplace|car_rental|'
        'bicycle_rental|casino|arts_centre|library|townhall|courthouse|police|community_centre|language_school|'
        'driving_school|school|college|university|kindergarten|place_of_worship|fuel|car_wash|money_transfer|'
        'payment_centre|atm|internet_cafe|events_venue|music_school|dancing_school|studio|childcare|'
        'social_facility|conference_centre|exhibition_centre|hospital|post_box')
Q = f"""[out:json][timeout:120];
(
  nwr["shop"]["name"]({BBOX});
  nwr["shop"]["brand"]({BBOX});
  nwr["amenity"~"^({AMEN})$"]["name"]({BBOX});
  nwr["amenity"~"^(bank|pharmacy|post_office)$"]({BBOX});
  nwr["tourism"~"^(hotel|hostel|guest_house|motel|apartment|museum|gallery)$"]["name"]({BBOX});
  nwr["office"]["name"]({BBOX});
  nwr["craft"]["name"]({BBOX});
  nwr["healthcare"]["name"]({BBOX});
  nwr["leisure"~"^(fitness_centre|sports_centre|dance|escape_game|amusement_arcade|bowling_alley)$"]["name"]({BBOX});
);
out tags center qt;
"""

if os.path.exists(OUT) and '--force' not in sys.argv:
    print('cached', OUT)
    sys.exit(0)
for url in ('https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'):
    try:
        r = requests.post(url, data={'data': Q}, headers={'User-Agent': 'ca-monte-build/0.1'}, timeout=180)
        r.raise_for_status()
        js = r.json()
        break
    except Exception as e:  # noqa: BLE001
        print('overpass failed', url, e)
        time.sleep(5)
else:
    sys.exit('no overpass')
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as f:
    json.dump(js, f)
print(OUT, len(js['elements']), 'elements')
