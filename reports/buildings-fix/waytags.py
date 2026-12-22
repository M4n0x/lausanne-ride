import json,sys
osm=json.load(open('data-raw/osm/osm.json'))
ids=set(int(a) for a in sys.argv[1:])
for el in osm['elements']:
    if el['type']=='way' and el['id'] in ids: print(el['id'], el.get('tags'))
