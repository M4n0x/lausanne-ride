import json,pathlib
s=json.load(open('reports/props/robot-w8/stuck.json'))
P=[e for e in s['clusters'] if e.get('owner')=='props'];d=s['docks']
print(len(P),'docks',sum(x['status']=='arrived' for x in d),len(d),[(x['from'],x['to'],x['status']) for x in d if x['status']!='arrived'])
f=pathlib.Path('pipeline/props/clear.json');f.write_text(json.dumps(json.loads(f.read_text())+[[e['x'],e['z']] for e in P],separators=(',',':')))
