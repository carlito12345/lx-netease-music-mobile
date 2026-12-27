"""从实际字体绘制小预览；不向安装包加入字体或图片。"""
from pathlib import Path
import json,sys
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
root=Path(sys.argv[1]);fonts=json.loads((root/'fonts.json').read_text())
colors=[(57,143,254),(127,80,243),(230,82,159),(246,105,65)]
for font in fonts:
 folder=root/font['id'];face=folder/font['descriptor']['file']
 if (folder/'0-preview.webp').is_file() and not font['id'].startswith('font.ff.'):continue
 metadata=TTFont(face,lazy=True);characters=metadata.getBestCmap() or {};metadata.close()
 first='这一刻，让歌声发光';second='陪你聆听 每一种心情 0123456789'
 if sum(ord(char) in characters for char in first)<8:
  if all(ord(char) in characters for char in 'Music'):
   first='Music lights up this moment';second='Listen to every feeling 0123456789'
  else:
   available=[chr(code) for code in sorted(characters) if code>=0x3400 and code<0x30000]
   if len(available)<8:available=[chr(code) for code in sorted(characters) if 32<code<0x30000]
   first=''.join(available[:12]);second=''.join(available[12:32]) or first
 image=Image.new('RGB',(1000,250),'#f8f6f2');draw=ImageDraw.Draw(image)
 large=ImageFont.truetype(str(face),58);small=ImageFont.truetype(str(face),30)
 while draw.textlength(first,font=large)>912:large=ImageFont.truetype(str(face),large.size-2)
 draw.text((44,22),first,font=large,fill='#243043')
 mask=Image.new('L',image.size);ImageDraw.Draw(mask).text((44,126),second,font=small,fill=255)
 gradient=Image.new('RGB',image.size);pixels=gradient.load()
 for x in range(1000):
  at=max(0,min(3,(x-44)/900*3));index=min(2,int(at));ratio=at-index
  color=tuple(round(colors[index][i]*(1-ratio)+colors[index+1][i]*ratio) for i in range(3))
  for y in range(126,200):pixels[x,y]=color
 image.paste(gradient,(0,0),mask);image.save(folder/'0-preview.webp',format='WEBP',lossless=True)
 print(font['id']+' '+str((folder/'0-preview.webp').stat().st_size)+' bytes')
