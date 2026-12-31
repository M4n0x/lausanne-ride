"""What covers the ground in the first 800 m round the map, 1 m a pixel (w19): red street, green lawn, blue paving, red + green water.

    .venv/bin/python -I pipeline/horizon/belt_cover.py $BELT_RAW      -> pipeline/horizon/belt/cover.webp   (about 20 s; belt_fetch.sh first)

Streets, paths, car parks, pools: OpenStreetMap (a street that runs on into the map has the width it has there). Lawn: mapped, or green in the photo.
The rest (yards, bare ground) is paving where the photo is grey, else lawn; only houses stay black: there the game shows the aerial picture. Only classes leave this script, no photo.
Three strips side by side, as src/world/horizon/belt-format.js COVER says: west, east, and the north one lying."""
import json,os,sys
import numpy as np
from PIL import Image,ImageDraw
from pyproj import Transformer
from scipy import ndimage as ndi
B=sys.argv[1]; HERE=os.path.dirname(os.path.abspath(__file__)); G=os.path.join(HERE,'..','..')
sys.path.insert(0,HERE)
from belt_photo import photo  # noqa: E402
OE,ON=2538250,1151750
X0,X1,Z0,Z1=-2048,2048,-2300,1200; W,H=X1-X0,Z1-Z0; S=3
tr=Transformer.from_crs(4326,2056,always_xy=True)
def xy(g):
    e,n=tr.transform([p['lon'] for p in g],[p['lat'] for p in g]); return np.c_[np.array(e)-OE,ON-np.array(n)]
def new(): return Image.new('L',(W*S,H*S))
def px(p): return [((a-X0)*S,(b-Z0)*S) for a,b in p]
def line(d,p,w,cap=True):
    q=px(p); d.line(q,fill=255,width=max(1,round(w*S)),joint='curve'); r=w*S/2
    if r>1.5:
        for a,b in q: d.ellipse([a-r,b-r,a+r,b+r],fill=255)
def down(im): return np.asarray(im.reduce(S),np.float32)/255
E=json.load(open(f'{B}/osm/belt.json'))['elements']
gw={w['id']:w['width'] for w in json.load(open(f'{G}/public/data/roads/roads.json'))['ways']}
MW=dict(motorway=11,motorway_link=6,trunk=10,primary=11.4,secondary=10.9,tertiary=9.5,residential=6.3,unclassified=7.3,living_street=5.9,primary_link=5,secondary_link=5.4,tertiary_link=5.2,busway=7.6,trunk_link=6)
PW=dict(service=4.2,footway=2,path=1.7,cycleway=2,pedestrian=5,track=2.8,steps=2.2,platform=2.5)
st,pv,lw,wa=new(),new(),new(),new(); ds,dp,dl,dw=map(ImageDraw.Draw,(st,pv,lw,wa))
def num(v):
    try: return float(str(v).replace(',','.').split()[0])
    except Exception: return None
LAWN={'grass','meadow','recreation_ground','forest','orchard','vineyard','allotments','cemetery','village_green','flowerbed','greenery','farmland'}
def rings(e):
    if e['type']=='way':
        g=[p for p in e.get('geometry',[]) if p]
        if len(g)>3 and g[0]==g[-1]: yield xy(g),0
    else:
        # outer members chained
        for role,f in(('outer',0),('inner',1)):
            seg=[[ (p['lon'],p['lat']) for p in m['geometry'] if p] for m in e.get('members',[]) if m.get('role')==role and m.get('geometry')]
            while seg:
                c=seg.pop()
                go=True
                while go and c[0]!=c[-1]:
                    go=False
                    for i,s in enumerate(seg):
                        if s[0]==c[-1]: c+=s[1:];seg.pop(i);go=True;break
                        if s[-1]==c[-1]: c+=s[::-1][1:];seg.pop(i);go=True;break
                if len(c)>3 and c[0]==c[-1]: yield xy([dict(lon=a,lat=b) for a,b in c]),f
nst=0
for e in E:
    t=e.get('tags',{}); h=t.get('highway')
    if t.get('tunnel') in('yes','building_passage') or t.get('indoor')=='yes': continue
    lay=num(t.get('layer')) or 0
    if lay<0: continue
    if h and e['type']=='way' and h not in('construction','proposed','elevator','corridor'):
        g=xy([p for p in e['geometry'] if p])
        closed=len(g)>3 and np.allclose(g[0],g[-1]) and (t.get('area')=='yes' or h in('pedestrian','platform'))
        if closed: dp.polygon(px(g),fill=255); continue
        w=gw.get(e['id']) or num(t.get('width'))
        if h in MW:
            if not w:
                w=MW[h]; l=num(t.get('lanes'))
                if l and h not in('residential','living_street'): w=max(w if h.startswith('motorway') and l<3 else l*3.2+(1.6 if h!='motorway' else 3.5),5)
                if t.get('oneway')=='yes' and not l and h in('primary','secondary','tertiary'): w=6.5
            line(ds,g,w); nst+=1
        elif h in PW:
            w=w or (3.2 if t.get('service')=='driveway' else PW[h]); line(ds if h=='service' and t.get('service') not in('driveway','parking_aisle') else dp,g,min(w,12))
    elif t.get('amenity')=='parking' and t.get('parking') in(None,'surface','street_side','lane'):
        for r,f in rings(e): dp.polygon(px(r),fill=0 if f else 255)
    elif t.get('natural')=='water' or t.get('leisure')=='swimming_pool' or t.get('amenity')=='fountain':
        for r,f in rings(e): dw.polygon(px(r),fill=0 if f else 255)
    elif t.get('landuse') in LAWN or t.get('leisure') in('pitch','park') or t.get('natural') in('wood','scrub','grassland'):
        if t.get('leisure')=='pitch' and t.get('surface') not in(None,'grass','artificial_turf'): continue
        if t.get('leisure')=='park': continue        # paths and squares of a park: the photo knows better
        for r,f in rings(e): dl.polygon(px(r),fill=0 if f else 255)
print('streets',nst)
st,pv,lw,wa=map(down,(st,pv,lw,wa))
# what the photo shows as green, away from houses
im=photo(B,X0,Z0,W,H,1.0)
R_,G_,B_=im[...,0],im[...,1],im[...,2]; exg=(2*G_-R_-B_)/(R_+G_+B_+1)
gr=ndi.uniform_filter((exg>0.025).astype(np.float32),3)
gr=ndi.uniform_filter((gr>.5).astype(np.float32),7)>.5
lawn=np.maximum((lw>.5)&~(exg<-0.02),gr>0).astype(np.float32)
lawn=ndi.binary_opening(ndi.uniform_filter(lawn,5)>.5,iterations=2)
def specks(m,a):
    l,k=ndi.label(m); s_=np.bincount(l.ravel()); keep=s_>=a; keep[0]=0; return keep[l]
lawn=specks(lawn,60); lawn=~specks(~lawn,60); lawn=lawn.astype(np.float32)
wat=wa>.5; pv=pv*(1-st); lawn=np.where((st>.5)|(pv>.5),0,lawn)
R=np.where(wat,1,st);Gc=np.where(wat,1,lawn);Bc=np.where(wat,0,pv)
from belt_trees import outlines  # noqa: E402
Pl,_,_=outlines(); hb=Image.new('1',(W,H)); d=ImageDraw.Draw(hb)
for p in Pl:
    for k,r in enumerate(p): d.polygon([(a-OE-X0,ON-b-Z0) for a,b in r],fill=0 if k else 1)
hb=ndi.binary_erosion(np.asarray(hb),iterations=1)
P=np.stack([R,Gc,Bc],-1)>.5; rest=~P.any(-1)&~hb; soft=ndi.uniform_filter(exg,5)>0.008
P[...,1]|=rest&soft; P[...,2]|=rest&~soft; one=P[...,2]&~P[...,0]
P[...,2]=one&(ndi.uniform_filter(one.astype(np.float32),3)>.34)
w=P[:,:X0*-1-1240]; ea=P[:,1240-X0:]; no=np.transpose(P[:-1490-Z0,-1240-X0:1240-X0],(1,0,2))
A=np.zeros((H,w.shape[1]*2+no.shape[1],3),np.float32); A[:,:w.shape[1]]=w; A[:,w.shape[1]:2*w.shape[1]]=ea; A[:no.shape[0],2*w.shape[1]:]=no
im=Image.fromarray((A*255).astype(np.uint8)); os.makedirs(f'{HERE}/belt',exist_ok=True); o=f'{HERE}/belt/cover.webp'; im.save(o,lossless=True,quality=100,method=6)
print(im.size,os.path.getsize(o),'bytes; street %.3f lawn %.3f paved %.3f'%(R.mean(),Gc.mean(),Bc.mean()))
