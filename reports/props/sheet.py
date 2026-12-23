import json,sys
from PIL import Image,ImageDraw
v=[x['name'] for x in json.load(open('reports/props/views7.json'))]
o=Image.new('RGB',(1280,360*((len(v)+1)//2)))
for i,n in enumerate(v):
    m=Image.open(f'reports/props/w8/{n}.png').convert('RGB').resize((640,360)); ImageDraw.Draw(m).text((8,8),n,fill=(255,0,0)); o.paste(m,(i%2*640,i//2*360))
o.save('reports/props/w8/sheet.jpg')
