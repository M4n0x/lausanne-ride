# .venv/bin/python near.py x,z[,r] ...   ways within r m of a point
import json,sys,math
W=json.load(open('public/data/roads/roads.json'))['ways'];R=json.load(open('public/data/roads/render.json'))
S={k:set(R[k]) for k in('inSquare','inSlabs','inArea','lift')}
for a in sys.argv[1:]:
  v=[float(t) for t in a.split(',')];x,z=v[:2];r=v[2] if len(v)>2 else 5
  print('==',a)
  L=[]
  for w in W:
    p=w['pts'];b=1e9
    for i in range(0,len(p)-2,2):
      dx=p[i+2]-p[i];dz=p[i+3]-p[i+1];t=max(0,min(1,((x-p[i])*dx+(z-p[i+1])*dz)/((dx*dx+dz*dz) or 1)))
      b=min(b,math.hypot(x-p[i]-dx*t,z-p[i+1]-dz*t))
    if b<r: L.append((round(b,1),w['id'],w['kind'],w.get('name'),'w%.1f'%w['width'],w.get('surface'),'%.0fm'%sum(math.hypot(p[i+2]-p[i],p[i+3]-p[i+1]) for i in range(0,len(p)-2,2)),'br' if w.get('bridge') else '','tn' if w.get('tunnel') else '','L%s'%w.get('layer',0),[k for k in S if w['id'] in S[k]],R['trim'].get(str(w['id']))))
  for l in sorted(L,key=lambda q:q[0]): print('  ',*l)
