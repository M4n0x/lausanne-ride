# Comparison cameras, in the cathedral frame: u = along the nave (east +), v = south +, y = m a.s.l. -> views.json
import json, os
AX, AZ, OX, OZ = .98982, .14231, 134.52, -929.14
HERE = os.path.dirname(os.path.abspath(__file__))
W = lambda u, v: (OX + u * AX - v * AZ, OZ + u * AZ + v * AX)
V = {  # name: (cam u, y, v), (target u, y, v), fov
  '01-porch-sw':     ((-38, 527.2, 41), (-13, 541, 11), 62),
  '02-porch-close':  ((-18, 526.6, 31), (-21, 533, 17), 62),
  '03-rose':         ((2, 526.6, 37), (-9, 540, 15), 72),
  '04-belfry-sw':    ((-76, 527.4, 50), (-52, 549, 10), 62),
  '05-nw-ground':    ((-84, 527.4, -31), (-52, 545, 0), 72),
  '06-north-street': ((-74, 528.2, -31), (-10, 541, -8), 62),
  '07-montfalcon':   ((-84, 527.4, 1), (-60, 538, 0), 72),
  '08-aerial-se':    ((34, 584, 42), (-20, 559, 0), 55),
  '09-aerial-north': ((-24, 575, -104), (-26, 553, 0), 50),
  '10-champ-de-lair':((170, 575, -120), (-22, 556, 0), 22),
}
views = []
for k, (c, t, f) in V.items():
    cx, cz = W(c[0], c[2]); tx, tz = W(t[0], t[2])
    views.append((k, [round(cx, 2), c[1], round(cz, 2), round(tx, 2), t[1], round(tz, 2)], f))
ref = {v['name']: v for v in json.load(open(os.path.join(HERE, '../../realism/ref-views-fov.json')))}
hide = "(()=>{const c=window.__game.ctx.camera;c.fov=%s;c.updateProjectionMatrix();const p=window.__game.ctx.player;if(p)p.object3D.visible=false;})()"
out = [{'name': k, 'cam': c, 'eval': hide % f, 'wait': 900} for k, c, f in views]
for n, m in [('grand-pont-2', '12-grand-pont'), ('cathedral-south-2', '11-south-aisle')]:
    out.append({**ref[n], 'name': m, 'wait': 900})
g = ref['grand-pont-2']['cam']
bx, bz = 178, -770  # south-east end of Pont Bessieres
out.append({'name': '13-pont-bessieres', 'cam': [bx, 527, bz, 110, 550, -929], 'eval': hide % 42, 'wait': 900})
out.append({'name': '14-grand-pont-zoom', 'cam': [*g[:3], 100, 560, -929], 'eval': hide % 14, 'wait': 900})
out[0]['wait'] = 5500
json.dump(out, open(os.path.join(HERE, 'views.json'), 'w'), indent=0)
