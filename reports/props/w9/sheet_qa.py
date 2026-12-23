import sys
from PIL import Image,ImageDraw
out,files=sys.argv[1],sys.argv[2:]
W,H=640,360
S=Image.new('RGB',(W*2,H*((len(files)+1)//2)))
for i,f in enumerate(files):
    im=Image.open(f).convert('RGB').resize((W,H)); d=ImageDraw.Draw(im); d.rectangle([0,0,W,14],fill='black'); d.text((4,2),f.split('visual-qa/')[-1],fill='white'); S.paste(im,((i%2)*W,(i//2)*H))
S.save(out,quality=88)
