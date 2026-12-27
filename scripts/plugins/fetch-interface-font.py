"""按固定版本获取 Adobe 思源黑体及随附 OFL，供加密字体插件打包。"""
from pathlib import Path
import urllib.request,sys,json
root=Path(sys.argv[1]);root.mkdir(parents=True,exist_ok=True)
commit='a4f7cf94edfb9d7ffbdfc4841de276358bd7e0f2'
base='https://raw.githubusercontent.com/adobe-fonts/source-han-sans/'+commit+'/'
files={name:'SubsetOTF/CN/'+name for name in ['SourceHanSansCN-Regular.otf','SourceHanSansCN-Bold.otf']}
files['OFL.txt']='LICENSE.txt'
for name,path in files.items():
 target=root/name
 if target.exists():continue
 with urllib.request.urlopen(urllib.request.Request(base+path,headers={'User-Agent':'LX-Music-fonts'}),timeout=45) as response: contents=response.read(48*1024*1024)
 if name.endswith('.otf') and contents[:4]!=b'OTTO':raise ValueError('Font download is invalid')
 if name=='OFL.txt' and b'SIL OPEN FONT LICENSE' not in contents:raise ValueError('Font license is missing')
 target.write_bytes(contents)
(root/'source.json').write_text(json.dumps(dict(repository='https://github.com/adobe-fonts/source-han-sans',commit=commit,license='OFL-1.1',catalogReference='https://github.com/wordshub/free-font'),indent=2))
print(json.dumps([dict(file=name,bytes=(root/name).stat().st_size) for name in files]))
