import json,re
want={'slopes':['p066-avenue-de-cour-right','p109-avenue-de-montchoisi-chase'],'flon':['p056-place-de-l-europe-chase','p017-voie-du-chariot-chase','p041-unnamed-chase','p059-place-de-l-europe-chase','p001-rue-de-la-vigie-chase'],
 'stfrancois':['p060-place-benjamin-constant-right','p024-rue-saint-martin-left'],'gare':['p084-avenue-d-ouchy-chase','p021-unnamed-right','p048-avenue-georgette-right'],'oldtown':['p093-promenade-de-la-solitude-right','p069-unnamed-left','p107-unnamed-chase','p021-rue-saint-martin-right','p098-rue-saint-etienne-chase'],'ouchy':['p103-avenue-d-ouchy-chase','p150-unnamed-chase']}
out=[]
for z,names in want.items():
    V={v['name']:v for v in json.load(open(f'reports/visual-qa/w9/{z}/views.json'))}
    for n in names:
        # side views reuse the rider position set by the chase view of the same point
        base=re.sub('-(left|right)$','-chase',n)
        if base!=n: out.append(dict(V[base],name=base+'-setup'))
        out.append(dict(V[n],name=f'{z}-{n}'))
out.append({'name':'slopes-signals-top','cam':[134,0,283,123,0,272]})
print(json.dumps(out))
