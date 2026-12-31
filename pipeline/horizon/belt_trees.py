"""Trees round the map from the surface and the ground of swisstopo (w19).

    .venv/bin/python -I pipeline/horizon/belt_trees.py $BELT_RAW && node pipeline/horizon/belt_pack.mjs $BELT_RAW/trees.json      -> pipeline/horizon/belt/trees.bin.gz   (about 1 min)

Surface (swissSURFACE3D Raster 2023/2025, 0.5 m) less ground (swissALTI3D, 2 m) over 2.5 m, green in the photo, rough on top (a roof is a plane), not on a house
(Overture outlines + 1 m), not on the lake. One crown per top, large flat ones cut as in pipeline/trees/lidar.py. All of them up to FULL m from the map, from there
thinner: the kept ones as much wider as the missing ones covered, up to 1.5 times. The kind is guessed from shape and colour: nothing open says it."""
import json,os,sys
import glob
from multiprocessing import get_context
import numpy as np,tifffile
from PIL import Image,ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from pyproj import Transformer
HERE=os.path.dirname(os.path.abspath(__file__)); R=os.path.join(HERE,'..','..','data-raw'); B=sys.argv[1]
sys.path.insert(0,HERE)
from belt_photo import photo  # noqa: E402
FULL,END=1300,2500
OE,ON=2538250,1151750; M=20   # margin m
def dsmf(e,n):
    g=glob.glob(f'{B}/dsm/*_{e}-{n}_0.5_2056_5728.tif')+glob.glob(f'{R}/trees/dsm/*_{e}-{n}_0.5_2056_5728.tif')
    return g[0] if g else None
def altif(e,n):
    p=f'{R}/horizon/alti/{e}_{n}.tif'; return p if os.path.exists(p) else None
def win(find,res,e0,n1,e1,n0):
    W,H=int((e1-e0)/res),int((n1-n0)/res); o=np.full((H,W),np.nan,np.float32)
    for e in range(int(e0//1000),int((e1-1)//1000)+1):
        for n in range(int(n0//1000),int((n1-1)//1000)+1):
            f=find(e,n)
            if not f: continue
            a=tifffile.imread(f).astype(np.float32); a[a<-1000]=np.nan
            c,r=int((e*1000-e0)/res),int((n1-(n+1)*1000)/res)
            r0,c0,r1,c1=max(r,0),max(c,0),min(r+a.shape[0],H),min(c+a.shape[1],W)
            if r1>r0 and c1>c0:o[r0:r1,c0:c1]=a[r0-r:r1-r,c0-c:c1-c]
    return o
def outlines():
    tr=Transformer.from_crs(4326,2056,always_xy=True); P=[]
    for f in json.load(open(f'{R}/horizon/building.geojson'))['features']:
        g=f['geometry']
        for poly in ([g['coordinates']] if g['type']=='Polygon' else g['coordinates'] if g['type']=='MultiPolygon' else []):
            P.append([np.c_[tr.transform(*np.array(r)[:,:2].T)] for r in poly])
    return P,np.array([p[0].min(0) for p in P]),np.array([p[0].max(0) for p in P])
def housemask(e0,n1,W,H):
    P,lo,hi=HOUSES; im=Image.new('1',(W,H)); d=ImageDraw.Draw(im)
    for i in np.flatnonzero((hi[:,0]>e0)&(lo[:,0]<e0+W/2)&(hi[:,1]>n1-H/2)&(lo[:,1]<n1)):
        for k,r in enumerate(P[i]): d.polygon([((a-e0)*2,(n1-b)*2) for a,b in r],fill=0 if k else 1)
    return ndi.binary_dilation(np.asarray(im),iterations=2)
def tile(at):
    e,n=at
    e0,e1,n0,n1=e*1000-M,e*1000+1000+M,n*1000-M,n*1000+1000+M
    d=win(dsmf,.5,e0,n1,e1,n0); g=win(altif,2.,e0,n1,e1,n0); H,W=d.shape
    if np.isnan(d).all(): return np.zeros((0,8))
    g=np.nan_to_num(g,nan=372.13); yy,xx=np.meshgrid((np.arange(H)+.5)/4-.5,(np.arange(W)+.5)/4-.5,indexing='ij')
    gg=ndi.map_coordinates(g,[yy,xx],order=1,mode='nearest'); chm=np.nan_to_num(d-gg,nan=0.)
    lake=ndi.binary_opening(gg<372.35,iterations=8)
    rgb=photo(B,e0-OE,ON-n1,W,H,.5); r_,g_,b_=rgb[...,0],rgb[...,1],rgb[...,2]
    exg=(2*g_-r_-b_)/(r_+g_+b_+1)
    green=ndi.uniform_filter((exg>0.03).astype(np.float32),7)>0.38
    bld=housemask(e0,n1,W,H)
    # roughness of the surface: crowns are rough, roofs and decks are planes (houses the map does not have)
    s2=ndi.gaussian_filter(d,1.0); lap=np.abs(ndi.laplace(np.nan_to_num(s2,nan=372.)));rough=ndi.uniform_filter(np.minimum(lap,2),7)>0.07
    can=(chm>2.5)&(chm<48)&green&~bld&~lake&rough
    can=ndi.binary_opening(can,structure=np.ones((3,3))); can=ndi.binary_closing(can,iterations=2)&(chm>2)&~bld
    sm=ndi.gaussian_filter(np.where(can,chm,0),1.4)
    pk=np.zeros_like(can)
    for lo,hi,size in((2.5,9,9),(9,16,11),(16,24,13),(24,60,15)):
        y,x=np.ogrid[-(size//2):size//2+1,-(size//2):size//2+1]
        pk|=(sm>=ndi.maximum_filter(sm,footprint=x*x+y*y<=(size/2)**2))&(sm>=lo)&(sm<hi)
    pk&=can; mk,k=ndi.label(pk,structure=np.ones((3,3)))
    if not k: return np.zeros((0,8))
    mk=mk.astype(np.int32); mk[~can]=-1
    seg=ndi.watershed_ift((255-np.clip(sm*6,0,254)).astype(np.uint8),mk,structure=np.ones((3,3))); seg[seg<0]=0
    # cut large flat pieces into crowns (closed stands), as pipeline/trees/lidar.py
    rng=np.random.default_rng(7)
    for i,sl in enumerate(ndi.find_objects(seg),1):
        if sl is None: continue
        m=seg[sl]==i; a=m.sum()*.25; h=chm[sl][m]
        if a<95 or(a<190 and 1-h.mean()/max(h.max(),1)>.3):continue
        p=np.argwhere(m).astype(np.float32); q=max(2,int(round(a/(26+2.2*min(float(np.median(h)),24))))); c=p[rng.choice(len(p),q,replace=False)]
        for _ in range(8):
            lab=cKDTree(c).query(p)[1]; cnt=np.bincount(lab,minlength=q); kp=cnt>0
            c[kp]=np.stack([np.bincount(lab,p[:,t],q)[kp]/cnt[kp] for t in(0,1)],1)
        ij=p.astype(int); seg[sl][ij[:,0],ij[:,1]]=np.where(lab==0,i,k+lab); k+=q-1
    ids=np.arange(1,k+1); on=seg>0
    area=ndi.sum_labels(on,seg,ids)*.25; top=ndi.maximum(chm,seg,ids); mean=ndi.mean(chm,seg,ids)
    cm=np.array(ndi.center_of_mass(on,seg,ids)); ok=(area>4)&(top>2.8)&np.isfinite(cm[:,0])
    # colour of the crown: mean of its brighter half (without its own shade)
    col=np.stack([ndi.mean(rgb[...,i],seg,ids) for i in range(3)],1)
    x=e0+(cm[:,1]+.5)*.5; y=n1-(cm[:,0]+.5)*.5
    ok&=(x>=e*1000)&(x<e*1000+1000)&(y>=n*1000)&(y<n*1000+1000)
    T=np.c_[x-OE,ON-y,top,np.sqrt(area/np.pi),mean/top,col][ok]
    return T
def pick(T):
    """Outside the map, thinned with distance, with a kind. -> x z height radius type flip r g b"""
    x,z=T[:,0],T[:,1]; d=np.hypot(np.maximum(np.maximum(-1250-x,x-1250),0),np.maximum(np.maximum(-1500-z,z-1500),0))
    T=T[(d>0.6)&(d<END)]; d=d[(d>0.6)&(d<END)]; rng=np.random.default_rng(19)
    slim=T[:,2]/(2.24*T[:,3]); edge=(slim>4.8)&(T[:,2]>7); print('slivers (edges of houses) left out',int(edge.sum())); T,d,slim=T[~edge],d[~edge],slim[~edge]
    T[:,3]=np.maximum(T[:,3],T[:,2]/(2.24*3.6))      # and no crown thinner than a poplar's
    # beyond FULL: small ones go first
    want=np.where(d<FULL,1.,np.interp(d,[FULL,FULL+300,END],[.42,.28,.15])); rank=np.clip(T[:,2]/14,.25,1.6)
    keep=np.clip(want*rank,0,1); keep[d<FULL]=1; on=rng.random(len(T))<keep; T,d,keep=T[on],d[on],keep[on]
    h=np.minimum(T[:,2],42.); r=T[:,3]*np.minimum(np.sqrt(1/np.maximum(keep,.15)),1.5); r=np.clip(r*1.12,1.,9.); fill,c=T[:,4],T[:,5:8]; u=rng.random(len(T))
    lum=c@[.3,.6,.1]; slim=h/(2*r)
    con=(h>9)&(fill<.72)&(lum<np.percentile(lum,45))&(slim>1.6)&(u<.75)
    k=np.select([con,(h>18)&(slim>2.6)&(u<.35),(lum<np.percentile(lum,20))&(h>12)&(u<.12),(h<9)&(u>.93)],[6,5,7,4],-1)      # spruce, poplar, pine, birch
    v=rng.random(len(T)); k=np.where(k<0,np.select([v<.38,v<.68,v<.90,v<.95],[1,3,2,0],4),k)                                # else as build.mjs: lime, maple, chestnut, plane
    # a crown over a street has its stem beside it
    a=np.asarray(Image.open(os.path.join(HERE,'belt','cover.webp')).convert('RGB'))>127; w=808; street=np.zeros((3500,4096),bool); red=a[...,0]&~a[...,1]
    street[:,:w]=red[:,:w]; street[:,-w:]=red[:,w:2*w]; street[:810,w:-w]=red[:2480,2*w:].T
    # (1.5 m clear of it)
    wide=ndi.binary_dilation(street,iterations=1); j,i=np.floor(T[:,1]+2300).astype(int),np.floor(T[:,0]+2048).astype(int); inp=(i>=0)&(j>=0)&(i<4096)&(j<3500); on=np.zeros(len(T),bool); on[inp]=wide[j[inp],i[inp]]
    dist,(nj,ni)=ndi.distance_transform_edt(wide,return_indices=True); q=np.flatnonzero(on); T[q,0],T[q,1]=ni[j[q],i[q]]+.5-2048,nj[j[q],i[q]]+.5-2300
    far=np.zeros(len(T),bool); far[q]=dist[j[q],i[q]]>7; out=np.hypot(np.maximum(abs(T[:,0])-1250,0),np.maximum(abs(T[:,1])-1500,0))<=.5; ok=~far&~out
    print('stems moved off a street',len(q),'left out',int((~ok).sum())); T,d,h,r,k,c=T[ok],d[ok],h[ok],r[ok],k[ok],c[ok]
    print('trees',len(T),'up to %d m'%FULL,int((d<FULL).sum()),'further',int((d>=FULL).sum()),'kinds',np.bincount(k,minlength=9).tolist())
    return T[:,0],T[:,1],h,r,k,rng.random(len(T))<.5,c
if __name__=='__main__':
    HOUSES=outlines()
    with get_context('fork').Pool(4) as p: T=np.concatenate(p.map(tile,[(e,n) for e in range(2534,2542) for n in range(1149,1156)],chunksize=1))
    x,z,h,r,k,f,c=pick(T)
    json.dump([[round(float(a),1),round(float(b),1),round(float(q),2),round(float(w),2),int(t),int(m),*[int(v) for v in g]] for a,b,q,w,t,m,g in zip(x,z,h,r,k,f,c)],open(f'{B}/trees.json','w'))
