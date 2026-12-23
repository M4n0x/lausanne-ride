#!/usr/bin/env python3
# Contact sheet: .venv/bin/python tools/contact-sheet.py <out.png> <cols> <tile width px> <img1> <img2> ...
# Tiles keep the aspect of the first image; each tile is labelled with its file name.
import sys
from PIL import Image, ImageDraw
out=sys.argv[1]; cols=int(sys.argv[2]); w=int(sys.argv[3]); files=sys.argv[4:]
ims=[Image.open(f).convert('RGB') for f in files]
h=int(w*ims[0].height/ims[0].width)
rows=(len(ims)+cols-1)//cols
S=Image.new('RGB',(cols*w,rows*(h+18)),(20,20,20))
d=ImageDraw.Draw(S)
for k,(f,im) in enumerate(zip(files,ims)):
    x=(k%cols)*w; y=(k//cols)*(h+18)
    S.paste(im.resize((w,h)),(x,y+18)); d.text((x+4,y+3),f.split('/')[-1],fill=(230,230,230))
S.save(out)
