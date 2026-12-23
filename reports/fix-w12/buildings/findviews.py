# findviews.py out.json id... : the inspectors' view (cam / teleport+eval) for each finding's image + examples
import json, glob, os, sys
out, ids = sys.argv[1], sys.argv[2:]
views = {}
for f in glob.glob('reports/visual-qa/w12/*/*.json'):
    try: d = json.load(open(f))
    except Exception: continue
    L = d.get('views', d) if isinstance(d, dict) else d
    if not isinstance(L, list): continue
    for v in L:
        if isinstance(v, dict) and 'name' in v: views[(f.split('/')[3], v['name'])] = v
F = {}
for f in glob.glob('reports/visual-qa/w12/*/findings.json'):
    d = json.load(open(f)); d = d.get('findings', d) if isinstance(d, dict) else d
    for x in d: F[x['id']] = (f.split('/')[3], x)
res = []
for i in ids:
    zone, x = F[i]
    for img in [x['image']] + (x.get('examples') or [])[:2]:
        base = os.path.basename(img)[:-4]
        cands = [base]
        # pNNN-street-<side> → point pNNN view
        for suf in ('-left', '-right', '-chase'):
            if base.endswith(suf): cands.append(base[: -len(suf)])
        v = next((views[(zone, c)] for c in cands if (zone, c) in views), None)
        if v is None:
            for (z, n), vv in views.items():
                if z == zone and base.endswith(n): v = vv; break
        if v is None:
            print('no view for', i, img); continue
        v = dict(v); v['name'] = f'{i}--{base}'
        if 'teleport' not in v and 'cam' not in v:
            pts = json.load(open(f'reports/visual-qa/w12/{zone}/points.json'))
            pn = base.split('-')[0]
            pt = next((q for q in pts if q['name'].split('-')[0] == pn), None) if pn.startswith('p') else None
            v['teleport'] = [pt['x'], pt['z'], pt['heading']] if pt else [x['x'], x['z'], x['heading']]
            v['wait'] = max(v.get('wait', 0), 2500)
        res.append(v)
json.dump(res, open(out, 'w'), indent=0)
print(len(res), 'views')
