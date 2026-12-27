"""保留原库的文件、许可标注与来源，再加入逐款字体目录。"""
from pathlib import Path
from fontTools.ttLib import TTFont
import json,sys
root=Path(sys.argv[1]);upstream=json.loads((root/'free-fonts.json').read_text())
fonts=[font for font in json.loads((root/'fonts.json').read_text()) if not font['id'].startswith('font.ff.')]
provenance=[]
for font in upstream['files']:
 folder=root/font['id'];descriptor=font['descriptor'];face=TTFont(folder/descriptor['file'],lazy=True)
 notices=[]
 for record in face['name'].names:
  if record.nameID in (0,7,8,9,13,14):
   try:text=record.toUnicode().strip()
   except UnicodeError:continue
   if text and text not in notices:notices.append(text)
 face.close()
 source={'repository':upstream['source'],'commit':upstream['commit'],'path':font['originalPath'],'url':font['url'],'gitBlob':font['gitSha'],'catalogLicenseLabel':descriptor['licenseLabel'],'requiresAuthorization':descriptor['requiresAuthorization'],'authorSource':descriptor['sourceUrl']}
 (folder/'source.json').write_text(json.dumps(source,ensure_ascii=False,indent=2),encoding='utf8')
 (folder/'LICENSE.txt').write_text('字体文件原有声明\n\n'+'\n\n'.join(notices)+'\n\n原库标注：'+descriptor['licenseLabel']+'\n来源：'+descriptor['sourceUrl']+'\n固定版本：'+font['url']+'\n'+('原库标注需授权，使用前请向原作者确认授权范围。\n' if descriptor['requiresAuthorization'] else ''),encoding='utf8')
 fonts.append({key:font[key] for key in ('id','name','directory','descriptor')})
 provenance.append({'id':font['id'],'source':source,'preview':{'file':'0-preview.webp','method':'actual font rasterization','generator':'Pillow 13.0.0','generatedWith':'scripts/plugins/render-font-previews.py'}})
fonts[:]=fonts[:5]+sorted(fonts[5:],key=lambda font:(font['name'].casefold(),font['id']))
(root/'fonts.json').write_text(json.dumps(fonts,ensure_ascii=False),encoding='utf8')
(root/'preview-provenance.json').write_text(json.dumps(provenance,ensure_ascii=False,indent=2),encoding='utf8')
print('Completed '+str(len(fonts))+' font records with original notices and pinned provenance',flush=True)
