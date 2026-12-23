import json,glob,os,collections
R='reports/visual-qa/w13'
d=json.load(open(R+'/by-owner.json'))
V={}
for z in os.listdir(R):
  for f in glob.glob(f'{R}/{z}/*views*.json'):
    try: a=json.load(open(f))
    except Exception as e: print(f,e);continue
    for i,v in enumerate(a):
      V.setdefault((z,v['name']),(f,i,v))
miss=[];out=collections.OrderedDict();types=collections.Counter()
for o,fs in d.items():
  for f in fs:
    ims=[f['image']]+[e for e in (f.get('examples') or []) if e.endswith('.png')]
    seen=[];
    for im in ims:
      n=os.path.basename(im)[:-4]
      if im in seen or not os.path.exists(im): continue
      seen.append(im)
      k=(f['zone'],n)
      if k not in V: miss.append((f['id'],im)); continue
      if len([x for x in out.values() if f['id'] in x['ids']])>=3: break
      out.setdefault(k,{'im':im,'ids':[],'v':V[k]})['ids'].append(f['id'])
      types[tuple(sorted(V[k][2].keys()))]+=1
print(len(out),types);print(len(miss),miss[:40])
have={i for x in out.values() for i in x['ids']}
print([f['id'] for fs in d.values() for f in fs if f['id'] not in have])
for x in list(out.values())[:200]:
  if 'eval' in x['v'][2]: print(json.dumps(x['v'][2])[:900]);break
ev=collections.Counter(x['v'][2].get('eval','')[:60] for x in out.values());print(ev)
# --- write batches
T='reports/review-w15/triage'
cache={}
views=[];index=[]
for k,x in out.items():
  f,i,v=x['v']; v=dict(v)
  a=cache.setdefault(f,json.load(open(f)))
  name=k[0]+'__'+k[1]
  if 'teleport' not in v and 'cam' not in v:
    j=i
    while j>=0 and 'teleport' not in a[j]: j-=1
    if j>=0: v['teleport']=a[j]['teleport']
    if v.get('eval'): v['eval']='setTimeout(()=>{ try { '+v['eval'].rstrip().rstrip(';')+' } catch(e) { console.error("side "+e.message) } }, 500); 0'
  v['name']=name; w=v.get('wait') or 1500
  v['wait']=w if 'throttle: 1' in v.get('eval','') else min(w,1700)
  views.append(v); index.append({'name':name,'before':x['im'],'ids':x['ids'],'teleport':v.get('teleport'),'cam':v.get('cam')})
json.dump(index,open(T+'/shots-index.json','w'),indent=0)
N=135
for b in range(0,len(views),N):
  c=views[b:b+N]; c[0]=dict(c[0],wait=6000); json.dump(c,open(f'{T}/views-{b//N}.json','w'))
print(len(views))
