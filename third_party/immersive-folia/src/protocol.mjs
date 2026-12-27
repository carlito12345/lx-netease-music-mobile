export const MODES=new Set(['cadenza','cappella','claddagh','classic','diorama','nebbia','fume','hanabi','lumiere','machi','monet','partita','pendolo','sonnet','still','tempera','tilt']);
export const BACKGROUNDS=new Set(['common','latent','monet','nomand','sora','url']);
const finite=(value,fallback=0)=>typeof value==='number'&&Number.isFinite(value)?value:fallback;
const text=(value,max)=>typeof value==='string'?value.slice(0,max):'';
export function tuning(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 return Object.fromEntries(Object.entries(value).slice(0,64).filter(([key,v])=>
  /^[a-zA-Z][a-zA-Z0-9]*$/.test(key)&&!['constructor','prototype'].includes(key)&&
  (typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=10000||typeof v==='string'&&v.length<=32)));
}
export function config(value={}){
 if(!value||typeof value!=='object')value={};
 let backgroundUrl='';
 try {const url=new URL(value.backgroundUrl);if(url.protocol==='https:'&&url.origin!=='https://appassets.androidplatform.net')backgroundUrl=url.href;}catch{}
 return {mode:MODES.has(value.mode)?value.mode:'classic',background:BACKGROUNDS.has(value.background)?value.background:'common',
  backgroundUrl,
  fontFamily:text(value.fontFamily,100)||'sans-serif',fontWeight:Math.min(900,Math.max(100,finite(value.fontWeight,500))),
  fontUrl:typeof value.fontUrl==='string'&&/^https:\/\/appassets\.androidplatform\.net\/music-wallpaper-media\/font\/font\.[a-zA-Z0-9._-]+$/.test(value.fontUrl)?value.fontUrl:'',

  quality:['low','balanced','high'].includes(value.quality)?value.quality:'low',
  fontScale:Math.min(2,Math.max(.5,finite(value.fontScale,1))),showLyrics:value.showLyrics!==false,tuning:tuning(value.tuning)};
}
export function lyricLines(value){
 if(!Array.isArray(value))return [];
 return value.slice(0,2000).flatMap((line,index)=>{
  const fullText=text(line?.text,512),start=Math.max(0,finite(line?.t));
  const end=start+Math.max(0,finite(line?.duration));
  if(!fullText||end<=start)return [];
  const words=(Array.isArray(line.words)?line.words:[]).slice(0,512).flatMap(word=>{
   const a=Math.trunc(finite(word?.c0,-1)),b=Math.trunc(finite(word?.c1,-1));
   if(a<0||b<=a||b>fullText.length)return [];
   const ws=Math.max(start,finite(word.t)),we=Math.min(end,finite(word.t)+Math.max(0,finite(word.d)));
   return we>ws?[{text:fullText.slice(a,b),startTime:ws,endTime:we}]:[];
  });
  // Line-only lyrics stay a single timed unit; do not invent syllable timing.
  return [{id:String(index),fullText,translation:text(line.translation,512)||undefined,startTime:start,endTime:end,words:words.length?words:[{text:fullText,startTime:start,endTime:end}]}];
 }).sort((a,b)=>a.startTime-b.startTime);
}
export function activeLine(lines,seconds){
 let lo=0,hi=lines.length-1,index=-1;
 while(lo<=hi){const mid=(lo+hi)>>>1;if(lines[mid].startTime<=seconds){index=mid;lo=mid+1;}else hi=mid-1;}
 return index>=0&&seconds<lines[index].endTime?index:-1;
}
export function spectrum(value){
 if(!Array.isArray(value)||value.length!==24||value.some(v=>typeof v!=='number'||!Number.isFinite(v)))return null;
 const levels=value.map(v=>Math.min(1,Math.max(0,v)));
 const average=(start,end)=>levels.slice(start,end).reduce((a,b)=>a+b,0)/(end-start);
 return {levels,bass:average(0,4),lowMid:average(4,9),mid:average(9,14),vocal:average(14,19),treble:average(19,24),
  power:Math.sqrt(levels.reduce((sum,v)=>sum+v*v,0)/24)};
}
export function budget(quality,width,height){
 const maxPixels=quality==='high'?2073600:quality==='balanced'?1200000:480000;
 return {fps:quality==='high'?60:quality==='balanced'?30:24,pixelRatio:Math.min(1,Math.sqrt(maxPixels/Math.max(1,width*height)))};
}
// Folia 的原版画质与分辨率选项；将宿主预算传入现有渲染器。
export function renderTuning(defaults,value,quality,width,height){
 const result={...defaults,...value};
 if(['full','balanced','low'].includes(defaults.renderQuality))result.renderQuality=quality==='high'?'full':quality;
 if(defaults.render&&typeof defaults.render==='object'){
  const ratio=budget(quality,width,height).pixelRatio;
  result.render={...defaults.render,scale:ratio>=.875?1:ratio>=.625?.75:.5,antialias:quality==='high'?'global':'off'};
 }
 return result;
}
