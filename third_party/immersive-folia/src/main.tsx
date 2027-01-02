import 'core-js/actual/array/at.js';
import 'core-js/actual/array/find-last.js';
import 'core-js/actual/array/to-sorted.js';
import 'core-js/actual/structured-clone.js';
import '@formatjs/intl-segmenter/polyfill.js';
import './prelude.mjs';
import React,{Component,useEffect,useMemo,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import VisualizerRenderer from '../upstream/src/components/visualizer/VisualizerRenderer';
import {getVisualizerTuning} from '../upstream/src/components/visualizer/tuningRegistry';
import {audioBands,audioPower,currentTime,lyricCurrentTime} from '../upstream/src/stores/motionSignals';
import {useMotionSettingsStore,MOTION_SURFACE_IDS} from '../upstream/src/stores/useMotionSettingsStore';
import {activeLine,budget,config,lyricLines,renderTuning,spectrum} from './protocol.mjs';
import {probeRenderer} from './graphics.mjs';
import {foliaHudViewport} from './hud-viewport.mjs';
import './style.css';

const origin='https://appassets.androidplatform.net';
const wantsHudLyrics = new URLSearchParams(location.search).get('outputPurpose') === 'hudLyrics';
let port:MessagePort|null=null,stopped=false,painted=false,lastControl=-1,lastSpectrum=-1,lastSpectrumAt=0;
let model:any={trackRevision:-1,playbackState:'idle',title:'',artist:'',lines:[],folia:config(),positionMs:0,lyricPositionMs:0};
let layout:any=null,lifecycle:any={renderMode:'ambient',reducedMotion:true,lowPower:true};
let receivedLifecycle=false;
let receivedAt=performance.now(),changed=()=>{},animation=0,lyricsKey='',viewKey='';
document.documentElement.dataset.foliaState='loading';
let faults=0;
let faultCode='';
let rendererKind='none';
let drawnMode:string|null=null;

const quality=()=>lifecycle.lowPower?'low':model.folia.quality;
const actualMode=()=>model.folia.mode;
function reportFirstFrame(mode:string){drawnMode=mode;}
const canvasSizes=()=>[...document.querySelectorAll('canvas')].map(canvas=>[canvas.width,canvas.height]);
function sendFault(){send({type:'fault',code:faultCode,stage:'renderer',detail:document.documentElement.dataset.foliaError,
 mode:actualMode(),backend:rendererKind,quality:quality(),viewport:[innerWidth,innerHeight],pixelRatio:devicePixelRatio});}
function fault(error?:any,code='render_runtime_failed'){
 if(stopped||faults>0)return;
 faultCode=code;
 document.documentElement.dataset.foliaState='fault';document.documentElement.dataset.foliaFaults=String(++faults);
 const detail=error?.error||error?.reason||error;
 document.documentElement.dataset.foliaError=String(detail?.stack||detail?.message||detail||'renderer failure').slice(0,1600);
 console.error('GD Folia renderer: '+document.documentElement.dataset.foliaError);
 sendFault();
}
const binPool=[new Uint8Array(256),new Uint8Array(256)];let binIndex=0;
function nextBins(){binIndex^=1;return binPool[binIndex];}
function send(value:object){port?.postMessage(JSON.stringify({schemaVersion:1,...value}));}
function resetAudio(){audioPower.set(0);for(const key of ['bass','lowMid','mid','vocal','treble'])audioBands[key].set(0);const bins=nextBins();bins.fill(0);audioBands.spectrum.set(bins);}
function receive(raw:string){
 if(typeof raw!=='string'||raw.length>1048576)return;
 let message:any;try{message=JSON.parse(raw);}catch{return;}
 if(message.schemaVersion!==1||!Number.isSafeInteger(message.sequence)||!message.payload)return;
 if(message.stream==='spectrum'){
  if(message.sequence<=lastSpectrum||message.type!=='spectrum'||message.payload.trackRevision!==model.trackRevision)return;
  lastSpectrum=message.sequence;const frame=spectrum(message.payload.levels);if(!frame)return;
  lastSpectrumAt=performance.now();audioPower.set(frame.power);
  for(const key of ['bass','lowMid','mid','vocal','treble'])audioBands[key].set(frame[key]);
   const bins=nextBins();for(let i=0;i<bins.length;i++)bins[i]=Math.round(frame.levels[Math.min(23,Math.floor(i/bins.length*24))]*255);
  audioBands.spectrum.set(bins);return;
 }
 if(message.stream!=='control'||message.sequence<=lastControl)return;lastControl=message.sequence;
 if(message.type==='snapshot'){
  const value=message.payload;if(!Number.isSafeInteger(value.trackRevision))return;
  if(model.trackRevision!==value.trackRevision)resetAudio();
   const cover=typeof value.artworkRef==='string'&&new RegExp('^'+origin.replace(/\./g,'\\.')+'/music-wallpaper-media/artwork/[0-9]+$').test(value.artworkRef)?value.artworkRef:null;
  const nextLyricsKey=JSON.stringify(value.lyricLines);
  const lines=nextLyricsKey===lyricsKey?model.lines:lyricLines(value.lyricLines);lyricsKey=nextLyricsKey;
  model={...value,cover,lines,folia:config(value.folia)};receivedAt=performance.now();
   document.documentElement.dataset.foliaMode=model.folia.mode;
   if(!faults)document.documentElement.dataset.foliaState='active';
  window.gdFoliaBudget?.(quality(),lifecycle.renderMode==='active');
  const key=JSON.stringify([model.trackRevision,model.playbackState,model.durationMs,model.title,model.artist,model.album,model.cover,model.palette,model.folia,nextLyricsKey]);
  if(key!==viewKey){viewKey=key;changed();}
 }else if(message.type==='layout'){
  const width=message.payload.widthCssPx,height=message.payload.heightCssPx;
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return;
  // Android's comfort display can use a different density from the WebView.
  const cssWidth=window.innerWidth||width,cssHeight=window.innerHeight||height;
  const sx=cssWidth/width,sy=cssHeight/height,area=message.payload.lyricSafeRect;
  document.documentElement.style.setProperty('--gd-width',cssWidth+'px');
  document.documentElement.style.setProperty('--gd-height',cssHeight+'px');
  const rows=message.payload.rows;
  const hudLyricsRows=message.payload.outputPurpose==='hudLyrics'&&(rows===1||rows===3)?rows:undefined;
  layout={...message.payload,hudLyricsRows,viewportWidth:cssWidth,viewportHeight:cssHeight,lyricSafeRect:area&&{x:area.x*sx,y:area.y*sy,width:area.width*sx,height:area.height*sy}};changed();
 }
 else if(message.type==='recover')fault(undefined,'first_frame_timeout');
 else if(message.type==='lifecycle'){
  const next=message.payload;
  if(receivedLifecycle&&next.renderMode===lifecycle.renderMode&&!!next.reducedMotion===!!lifecycle.reducedMotion&&!!next.lowPower===!!lifecycle.lowPower)return;
  receivedLifecycle=true;lifecycle=next;
  window.gdFoliaBudget?.(quality(),lifecycle.renderMode==='active');
  const motion=useMotionSettingsStore.getState(),reduced=!!lifecycle.reducedMotion;
  for(const surface of MOTION_SURFACE_IDS)if(!!motion.reducedMotionSurfaces[surface]!==reduced)motion.handleToggleReducedMotionSurface(surface,reduced);
  changed();
 }
}
class Boundary extends Component<any,{failed:boolean}>{state={failed:false};static getDerivedStateFromError(){return {failed:true};}
  componentDidCatch(error:any){fault(error);}
 render(){if(!this.state.failed)return this.props.children;
  return wantsHudLyrics?null:<div className="gd-empty"><strong>视效暂不可用</strong><span>请切换样式或降低画质</span></div>;}}
function Stage(){
 const[,redraw]=useState(0),index=useRef(-2);
 const fontUrl=model.folia.fontUrl,weight=model.folia.fontWeight;
 const[readyFont,setReadyFont]=useState('');
 useEffect(()=>{
  let current=true;
  if(!fontUrl){setReadyFont('');return;}
  if(!painted)return;
  // 首帧显示后准备字体，原版场景先使用系统字体。
  document.fonts.load(`${weight} 16px LXPreviewFont`).then(faces=>{
   if(current&&faces.length)setReadyFont(fontUrl);
  },()=>{});
  return()=>{current=false;};
 },[fontUrl,weight,painted]);
 useEffect(()=>{changed=()=>redraw(v=>v+1);return()=>{changed=()=>{};};},[]);
 useEffect(()=>{
  let last=0,sampleStart=0,samplePrevious=0,frames=0,slowFrames=0,maxFrameMs=0,sampled=false;
  const tick=(now:number)=>{
   if(stopped)return;animation=requestAnimationFrame(tick);
   if(now-last<1000/budget(quality(),innerWidth,innerHeight).fps-1)return;last=now;
   const advancing=model.playbackState==='playing'&&lifecycle.renderMode==='active';
   if(!advancing){sampleStart=samplePrevious=frames=slowFrames=maxFrameMs=0;}
   else if(painted&&!sampled){
    if(!sampleStart){sampleStart=samplePrevious=now;}
    else{
     const gap=now-samplePrevious;samplePrevious=now;frames++;maxFrameMs=Math.max(maxFrameMs,gap);
     if(gap>2000/budget(quality(),innerWidth,innerHeight).fps)slowFrames++;
     if(now-sampleStart>=10000){sampled=true;send({type:'stats',mode:actualMode(),quality:quality(),
      fps:Math.round(frames*100000/(now-sampleStart))/100,slowFrames,maxFrameMs:Math.round(maxFrameMs),
      viewport:[innerWidth,innerHeight],canvases:canvasSizes()});}
    }
   }
   const elapsed=advancing?Math.max(0,Math.min(2000,now-receivedAt))*(model.playbackRate||1):0;
   currentTime.set((Number.isFinite(model.positionMs)?model.positionMs:0)/1000+elapsed/1000);
   lyricCurrentTime.set((Number.isFinite(model.lyricPositionMs)?model.lyricPositionMs:0)/1000+elapsed/1000);
   if(now-lastSpectrumAt>1000||!advancing)resetAudio();
   const next=activeLine(model.lines,lyricCurrentTime.get());if(index.current!==next){index.current=next;changed();}
   const readyToExpose = !wantsHudLyrics || (!painted && layout?.hudLyricsRows && index.current >= 0 &&
    (Number(document.querySelector<HTMLElement>(".gd-hud-machi")?.dataset.machiHudFrame) === index.current ||
     Number(document.querySelector<HTMLElement>("[data-cadenza-hud-frame]")?.dataset.cadenzaHudFrame) === index.current ||
      Number(document.querySelector<HTMLElement>("[data-fume-hud-frame]")?.dataset.fumeHudFrame) === index.current ||
      Number(document.querySelector<HTMLElement>("[data-diorama-hud-frame]")?.dataset.dioramaHudFrame) === index.current ||
      Number(document.querySelector<HTMLElement>("[data-hanabi-hud-frame]")?.dataset.hanabiHudFrame) === index.current ||
      document.querySelector("[data-lumiere-hud-frame]") !== null ||
      Number(document.querySelector<HTMLElement>("[data-nebbia-hud-frame]")?.dataset.nebbiaHudFrame) === index.current ||
      document.querySelector<HTMLElement>("[data-hud-pixi-frame]")?.dataset.hudPixiFrame === actualMode()+":"+index.current ||
    Array.from(document.querySelectorAll<HTMLElement>(
      '.gd-hud-primary [data-hud-lyric=current]>div,.gd-hud-still [data-hud-lyric=current],.gd-hud-tilt [data-hud-tilt-segment]>span,.gd-hud-partita [data-hud-lyric=current] .relative.block,.gd-hud-claddagh [data-hud-lyric=current]>span,.gd-hud-cappella [data-hud-lyric=current] [data-hud-cappella-text],.gd-hud-monet [data-hud-lyric=current],.gd-hud-pendolo [data-hud-lyric=current]'
    )).some(word => {
        if (word.getBoundingClientRect().width <= 1 || !word.textContent?.trim()) return false;
        for (let layer: HTMLElement | null = word; layer && layer !== document.body; layer = layer.parentElement) {
            if (Number(getComputedStyle(layer).opacity) <= .05) return false;
        }
        return true;
    })));
   if(!painted&&!faults&&model.trackRevision>=0&&layout&&drawnMode===actualMode()&&readyToExpose){
    painted=true;changed();
    send({type:'painted',outputPurpose:layout.hudLyricsRows?'hudLyrics':'fullScene',mode:drawnMode,quality:quality(),viewport:[innerWidth,innerHeight],pixelRatio:devicePixelRatio,
     canvases:canvasSizes()});
   }
  };animation=requestAnimationFrame(tick);return()=>cancelAnimationFrame(animation);
 },[]);
 const colors=Array.isArray(model.palette)?model.palette:[];
  const intensity=['calm','normal','chaotic'].includes(model.folia.tuning?.gdAnimationIntensity)?model.folia.tuning.gdAnimationIntensity:
    'normal';
 const mode=actualMode();
 const fontFamily=fontUrl?(readyFont===fontUrl?'LXPreviewFont':'sans-serif'):model.folia.fontFamily;
 const theme=useMemo(()=>({name:'GD',backgroundColor:colors[1]||'#101827',primaryColor:mode==='lumiere'?'#f4f5f7':colors[3]||'#f4f5f7',accentColor:colors[0]||'#66e0e5',
   secondaryColor:colors[2]||'#bc9cf4',fontStyle:'sans' as const,fontFamily,fontWeight:weight,animationIntensity:intensity}),[colors.join('|'),intensity,mode,fontFamily,weight]);
 const safe=layout?.safeInsets||{top:0,bottom:0,left:0,right:0};
 const area=layout?.lyricSafeRect;
 const staticMode=!!lifecycle.reducedMotion||lifecycle.renderMode!=='active';
  const renderQuality=quality(),low=renderQuality==='low';
  const background=model.folia.background;
  const backgroundUrl=model.folia.backgroundUrl;
   const tuningKey=JSON.stringify(model.folia.tuning);
   const visualizerTunings=useMemo(()=>{
    const adapter=getVisualizerTuning(mode);if(!adapter)return {};
    try{return {[mode]:adapter.storage?.read(renderTuning(adapter.defaults,model.folia.tuning,renderQuality,innerWidth,innerHeight))??adapter.defaults};}
    catch{return {[mode]:adapter.defaults};}
   },[mode,renderQuality,tuningKey,innerWidth,innerHeight]);
  useEffect(()=>{document.documentElement.dataset.foliaActualMode=mode;document.documentElement.dataset.foliaBackend=rendererKind;},[mode,rendererKind]);
  const contentStyle:React.CSSProperties={position:'absolute',top:area?.y??safe.top,left:area?.x??safe.left,
   right:area?undefined:safe.right,bottom:area?undefined:safe.bottom,width:area?.width,height:area?.height};
  const hudLyricsRows:1|3|undefined=layout?.hudLyricsRows;
  const stageSupported=!wantsHudLyrics||(!!hudLyricsRows&&(mode==='classic'||mode==='still'||mode==='tilt'||mode==='partita'||mode==='claddagh'||mode==='cappella'||mode==='monet'||mode==='pendolo'||mode==='machi'||mode==='cadenza'||mode==='fume'||mode==='diorama'||mode==='hanabi'||mode==='lumiere'||mode==='nebbia'||mode==='sonnet'||mode==='tempera'));
  useEffect(()=>{
   if(hudLyricsRows&&!stageSupported)send({type:'hudLyricsUnavailable',mode});
  },[hudLyricsRows,mode,stageSupported]);
  const showLyrics=model.folia.showLyrics&&!!area&&model.lines.length>0;
  const hudViewport=wantsHudLyrics?foliaHudViewport(area,layout?.viewportWidth,layout?.viewportHeight):null;
  if(wantsHudLyrics&&(!hudViewport||!showLyrics))return null;
  return <div className="gd-stage" style={hudViewport??undefined}>
   {model.folia.fontUrl&&<style>{`@font-face{font-family:LXPreviewFont;src:url('${model.folia.fontUrl}');font-display:swap;}`}</style>}
   {model.trackRevision>=0&&layout&&stageSupported&&<Boundary key={mode}><VisualizerRenderer mode={mode} hudLyricsRows={hudLyricsRows} currentTime={lyricCurrentTime}
   currentLineIndex={activeLine(model.lines,lyricCurrentTime.get())} lines={model.lines} theme={theme} subtitleTheme={theme}
   audioPower={audioPower} audioBands={audioBands} duration={(model.durationMs||0)/1000} seed={model.trackRevision}
   songTitle={model.title} songArtist={model.artist} songAlbum={model.album} coverUrl={model.cover}
    // The host freezes song time and caps ambient updates to 1 Hz. Keep the renderer's
    // ticker available so fonts and GPU textures can finish their first paused frame.
    showText={showLyrics} paused={false} staticMode={staticMode} backgroundStaticMode={staticMode}
   lyricsFontScale={model.folia.fontScale} subtitleFontScale={model.folia.fontScale}
    background={{mode:background,
      url:{items:backgroundUrl?[{id:'lx',url:backgroundUrl,note:'LX Music'}]:[],selectedId:'lx'}}}
   showHarmonySubtitle={false} showSubtitleTranslation={true} isPlayerChromeHidden={true} isPreviewMode={false}
     animateStyleSwitch={false} gdOnFirstFrame={reportFirstFrame} visualizerTunings={visualizerTunings}/></Boundary>}
   {!hudLyricsRows&&model.trackRevision>=0&&!model.lines.length&&model.folia.showLyrics&&!!area&&<div className="gd-empty" style={contentStyle}><strong>{model.title||'等待播放音乐'}</strong><span>{model.artist||'当前没有可用歌词'}</span></div>}
 </div>;
}
window.addEventListener('message',event=>{
 const nativeOrigin=event.origin===origin||((event.origin===''||event.origin==='null')&&event.source==null);
 if(port||event.data!=='music-wallpaper-port'||event.ports?.length!==1||!nativeOrigin)return;
 port=event.ports[0];port.onmessage=event=>receive(event.data);port.start();
 if(faultCode){sendFault();return;}
 const kind=probeRenderer(document.createElement('canvas'));
  rendererKind=kind;changed();
  send({type:'ready',supportedSchemaVersions:[1],webgl:rendererKind,sceneVersion:'folia-df760673'});
});
const root=createRoot(document.getElementById('root')!);root.render(<Stage/>);
window.addEventListener('error',event=>fault(event));
window.addEventListener('lx-folia-render-failed',event=>fault(event));
window.addEventListener('unhandledrejection',event=>fault(event));
window.addEventListener('webglcontextlost',event=>{
 event.preventDefault();fault(new Error('WebGL context lost'),'webgl_context_lost');
},true);
window.addEventListener('pagehide',()=>{
 if(stopped)return;stopped=true;cancelAnimationFrame(animation);resetAudio();
 try{root.unmount();}finally{port?.close();port=null;}
},{once:true});
