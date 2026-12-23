import json, os
d = json.load(open('../../visual-qa/w12/by-owner.json'))
EV = ("setTimeout(() => (() => {{ const s = __game.ctx.player.renderState, h = s.heading; const rx = Math.cos(h), rz = Math.sin(h);"
      " const ex = s.x + {sg} * rx * 1.4, ez = s.z + {sg} * rz * 1.4;"
      " __game.setCamera(ex, s.y + 1.65, ez, ex + {sg} * rx * 14, s.y + 4, ez + {sg} * rz * 14); }})(), 3500)")
views = []
for k in ('buildings', 'sky-light'):
    for f in d[k]:
        if k == 'buildings' and f['category'] not in ('material', 'lighting', 'realism'):
            continue
        v = {'name': f['id'], 'teleport': [f['x'], f['z'], f['heading']], 'wait': 5000}
        img = os.path.basename(f['image'])
        if img.endswith('-left.png'): v['eval'] = EV.format(sg=-1)
        elif img.endswith('-right.png'): v['eval'] = EV.format(sg=1)
        views.append(v)
views += [
    {'name': 'x-lakefront-ouchy', 'cam': [-450, 380, 1000, -450, 395, 750], 'wait': 5000},
    {'name': 'x-lakefront-chase', 'teleport': [-623.7, 726.1, 1.2], 'wait': 5000},
    {'name': 'x-cathedral-chase', 'teleport': [125, -907, -1.421], 'wait': 5000},
    {'name': 'x-cathedral-cam', 'cam': [250, 600, -700, 61, 520, -911], 'wait': 5000},
    {'name': 'x-oldtown-shade', 'teleport': [165.3, -883.9, 0.488], 'wait': 5000},
    {'name': 'x-bel-air-tunnel', 'teleport': [-361.9, -898.8, 0.6], 'wait': 5000},
]
json.dump(views, open('views.json', 'w'), indent=1)
print(len(views))
