# before | now pairs, 2 pairs per row, 5 rows per sheet, ordered by owner / finding
import json,os,sys
from PIL import Image,ImageDraw
T='reports/review-w15/triage'
ix=json.load(open(T+'/shots-index.json'))
W=490;H=276;P=10
os.makedirs(T+'/sheets',exist_ok=True)
a=int(sys.argv[1]);b=int(sys.argv[2])
for s in range(a,b):
  g=ix[s*P:(s+1)*P]
  if not g or any(not os.path.exists(f"{T}/now/{x['name']}.jpg") for x in g): print('skip',s);continue
  S=Image.new('RGB',(W*4,(H+16)*5));d=ImageDraw.Draw(S)
  for k,x in enumerate(g):
    X=(k%2)*2*W;Y=(k//2)*(H+16)
    S.paste(Image.open(x['before']).convert('RGB').resize((W-2,H)),(X,Y+16))
    S.paste(Image.open(f"{T}/now/{x['name']}.jpg").convert('RGB').resize((W-6,H)),(X+W,Y+16))
    d.text((X+4,Y+2),' '.join(x['ids'])[:70]+' | '+x['name'].split('__')[1],fill=(255,255,120))
  S.save(f'{T}/sheets/s{s:02d}.jpg',quality=88)
