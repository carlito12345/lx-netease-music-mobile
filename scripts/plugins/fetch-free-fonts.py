"""只在发布端准备原库完整字体；客户端仍按用户选择下载单款。"""
from pathlib import Path
import json,urllib.request,hashlib,time,concurrent.futures,sys
root=Path(sys.argv[1]);data=json.loads((root/'free-fonts.json').read_text());fonts=data['files']
def fetch(font):
 folder=root/font['id'];folder.mkdir(exist_ok=True);target=folder/font['descriptor']['file']
 if target.exists() and target.stat().st_size==font['bytes']:return
 error=None
 for attempt in range(3):
  try:
   digest=hashlib.sha1(('blob '+str(font['bytes'])+'\0').encode());temp=target.with_suffix('.part');count=0
   with urllib.request.urlopen(urllib.request.Request(font['url'],headers={'User-Agent':'LX-Music-font-directory'}),timeout=45) as response,temp.open('wb') as output:
    while True:
     chunk=response.read(1024*1024)
     if not chunk:break
     count+=len(chunk)
     if count>font['bytes']:raise ValueError('Unexpected font size')
     output.write(chunk);digest.update(chunk)
   if count!=font['bytes'] or digest.hexdigest()!=font['gitSha']:raise ValueError('Font differs from pinned upstream file')
   with temp.open('rb') as source:magic=source.read(4)
   if magic not in [b'OTTO',b'\x00\x01\x00\x00',b'true',b'ttcf']:raise ValueError('Unsupported font header')
   temp.replace(target);return
  except Exception as failure:error=type(failure).__name__;time.sleep(1+attempt)
 raise RuntimeError(font['id']+': '+str(error))
failed=[]
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
 futures={pool.submit(fetch,font):font for font in fonts}
 for count,future in enumerate(concurrent.futures.as_completed(futures),1):
  try:future.result()
  except Exception as error:failed.append(str(error))
  if count%10==0 or count==len(fonts):print(str(count)+'/'+str(len(fonts))+' font files prepared',flush=True)
(root/'download-status.json').write_text(json.dumps({'files':len(fonts),'failed':failed},indent=2))
if failed:raise SystemExit('\n'.join(failed))
