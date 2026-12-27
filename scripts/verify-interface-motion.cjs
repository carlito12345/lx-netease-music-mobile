const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
function load(name,require){const module={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root,name),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{module,exports:module.exports,require});return module.exports}
const shape=load('src/components/common/playPauseShape.ts',()=>{}).playPausePoints
for(const second of [false,true]){
 for(let i=-10;i<=110;i++){
  const points=Array.from(shape(i/100,second).split(' '),Number)
  assert.equal(points.length,8);assert.ok(points.every(n=>Number.isFinite(n)&&n>=5&&n<=20))
 }
 assert.equal(shape(-1,second),shape(0,second));assert.equal(shape(2,second),shape(1,second))
}
assert.equal(shape(0),'8 5 12 7.4 12 16.6 8 19');assert.equal(shape(1),'6 5 10 5 10 19 6 19')
async function main(){
 let reduced=false,performance='standard',enabled=true,foreground=true,visible=true,resolveInitial
 const signals={},settings={setting:{'player.appearance.performance':'standard','player.appearance.motion':true}}
 const motion=load('src/utils/motion.ts',name=>name==='react'?{useSyncExternalStore:(_,snapshot)=>snapshot()}:name==='react-native'?{
  AccessibilityInfo:{isReduceMotionEnabled:()=>new Promise(resolve=>{resolveInitial=resolve}),addEventListener:(name,fn)=>{signals[name]=fn}},
  AppState:{currentState:'active',addEventListener:(name,fn)=>{signals[name]=fn}},
 }:{default:settings})
 const hook=load('src/components/common/useInterfaceMotion.ts',name=>name==='react'?{useContext:()=>visible}:name.includes('ScreenMotion')?{ScreenMotionContext:{}}:name.includes('motion')?{
  useSystemReducedMotion:()=>reduced,useMotionForeground:()=>foreground,interfaceMotionAllowed:motion.interfaceMotionAllowed,
 }:{useSettingValue:key=>key.endsWith('performance')?performance:enabled}).default
 for(reduced of [false,true])for(performance of ['standard','custom','low-memory'])for(enabled of [false,true])for(foreground of [false,true])for(visible of [false,true]){
  assert.equal(hook(),!reduced&&performance!=='low-memory'&&enabled&&foreground&&visible)
 }
 assert.equal(motion.nativeSceneAnimations().push.enabled,true)
 signals.reduceMotionChanged(true);resolveInitial(false);await Promise.resolve()
 assert.equal(motion.nativeSceneAnimations().push.enabled,false,'late initial query must not overwrite newer native preference')
 signals.reduceMotionChanged(false)
 for(const [perf,on,want]of [['standard',true,true],['standard',false,false],['low-memory',true,false]]){
  settings.setting['player.appearance.performance']=perf;settings.setting['player.appearance.motion']=on
  const scene=motion.nativeSceneAnimations();assert.equal(scene.push.enabled,want);assert.equal(scene.pop.enabled,want)
  if(!want)assert.equal(scene.push.content.alpha.duration,0)
 }
 settings.setting['player.appearance.performance']='standard';settings.setting['player.appearance.motion']=true
 for(const state of ['background','inactive','active']){
  signals.change(state);const want=state==='active';assert.equal(motion.useMotionForeground(),want)
  for(const startup of [false,true]){
   const scene=motion.nativeSceneAnimations(startup)
   assert.equal(scene.push.enabled,want,'native stack must respect foreground: '+state)
   assert.equal(scene.pop.enabled,want,'native stack pop must respect foreground: '+state)
   if(!want){assert.equal(scene.push.content.alpha.duration,0);assert.equal(scene.pop.content.alpha.duration,0)}
  }
 }
 console.log('PASS actual motion policy, hidden-screen matrix, native-stack preferences and async native-setting race')

 // Small hook driver executes the actual transition callbacks, including late/cancelled completions.
 function driver(file){
  const cells=[],effects=[],pending=[];let cursor=0,dirty=false,result,props={},ref={current:null},allow=true
  const same=(a,b)=>a&&b&&a.length===b.length&&a.every((x,i)=>Object.is(x,b[i]))
  const memo=(fn,deps)=>{const i=cursor++;if(!cells[i]||!same(cells[i].deps,deps))cells[i]={value:fn(),deps};return cells[i].value}
  const react={
   forwardRef:fn=>fn,useRef:value=>memo(()=>({current:value}),[]),useMemo:memo,useCallback:(fn,deps)=>memo(()=>fn,deps),
   useState:initial=>{const i=cursor++;if(!cells[i])cells[i]={value:typeof initial==='function'?initial():initial};return[cells[i].value,value=>{const next=typeof value==='function'?value(cells[i].value):value;if(!Object.is(next,cells[i].value)){cells[i].value=next;dirty=true}}]},
   useEffect:(fn,deps)=>{const i=cursor++;if(!cells[i]||!same(cells[i].deps,deps)){const old=cells[i];cells[i]={deps};effects.push(()=>{old?.cleanup?.();cells[i].cleanup=fn()})}},
   useImperativeHandle:(r,fn)=>{r.current=fn()},
  }
  class Value{constructor(value){this.value=value}setValue(value){this.value=value}stopAnimation(){}}
  const animated={View:'AnimatedView',Value,timing:(value,config)=>({start:callback=>{const item={to:config.toValue,finish:finished=>{value.value=config.toValue;callback?.({finished})}};pending.push(item)}})}
  const native={Modal:'Modal',View:'View',StyleSheet:{absoluteFill:{}} ,Animated:animated}
  const ra={default:{View:'AnimatedView'},cancelAnimation:()=>{},runOnJS:fn=>fn,Easing:{bezier:()=>null},
   useSharedValue:value=>react.useRef({value,set(next){next=typeof next==='function'?next():next;if(next?.animation){next.owner=this;pending.push(next)}else this.value=next}}).current,
   useAnimatedStyle:fn=>fn(),withTiming:(to,config,callback)=>({animation:true,to,finish(finished){if(finished)this.owner.value=to;callback?.(finished)}}),
  }
  const jsx={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})}
  const component=load(file,name=>{
   if(name==='react')return react;if(name==='react/jsx-runtime')return jsx;if(name==='react-native')return native;if(name==='react-native-reanimated')return ra
   if(name.endsWith('useInterfaceMotion'))return{default:()=>allow}
   if(name==='@/utils/motion')return motion
   if(name==='@/utils/tools')return{createStyle:x=>x}
   if(name==='@/store/theme/hook')return{useTheme:()=>({})}
   if(name==='@/lang')return{useI18n:()=>x=>x}
   return{default:'Loading'}
  }).default
  const flush=()=>{let count=0;do{assert.ok(count++<15,'transition must settle');dirty=false;cursor=0;result=component(props,ref);effects.splice(0).forEach(fn=>fn())}while(dirty);return result}
  return{render:value=>{props=value;return flush()},firstFrame:value=>{props=value;cursor=0;return component(props,ref)},flush,ref,pending,setMotion:value=>{allow=value;return flush()},result:()=>result}
 }
 const modal=driver('src/components/common/MotionModal.tsx')
 let closes=0,shows=0
 const modalProps=visible=>({visible,onRequestClose:()=>{closes++},onShow:()=>{shows++}})
 assert.equal(modal.render({visible:false}).props.visible,false)
 modal.render(modalProps(true));modal.result().props.onShow({});modal.pending.at(-1).finish(true)
 modal.result().props.onRequestClose({});assert.equal(closes,1)
 modal.render(modalProps(false));const firstClose=modal.pending.at(-1)
 modal.result().props.onRequestClose({});modal.result().props.onShow({});assert.equal(closes,1);assert.equal(shows,1)
 modal.render({visible:true});firstClose.finish(true);assert.equal(modal.flush().props.visible,true)
 modal.render({visible:false});const obsolete=modal.pending.at(-1)
 modal.render({visible:true});modal.render({visible:false});obsolete.finish(true);assert.equal(modal.flush().props.visible,true)
 modal.pending.at(-1).finish(true);assert.equal(modal.flush().props.visible,false)
 modal.render({visible:true});modal.setMotion(false);assert.equal(modal.render({visible:false}).props.visible,false)
 console.log('PASS actual modal reopen/close cycles reject obsolete completion and reduced-motion exit is immediate')
 const still=driver('src/components/common/MotionModal.tsx');still.render({visible:false});still.setMotion(false)
 const frame=still.firstFrame({visible:true})
 for(const layer of frame.props.children.props.children){
  const style=Object.assign({},...layer.props.style.filter(Boolean))
  assert.equal(style.opacity,1,'A presented no-motion dialog must be opaque before effects/native onShow, independently of its animation clock')
 }
 console.log('PASS no-motion modal backdrop and content are visible in the first presented frame without clock delivery')

 const mask=driver('src/components/common/LoadingMask.tsx');mask.render({})
 mask.ref.current.setVisible(true);mask.flush();mask.ref.current.setVisible(false);const oldHide=mask.pending.at(-1)
 mask.ref.current.setVisible(true);mask.ref.current.setVisible(false);oldHide.finish(true);assert.notEqual(mask.flush(),null)
 const current=mask.pending.at(-1);current.finish(false);assert.notEqual(mask.flush(),null);current.finish(true);assert.equal(mask.flush(),null)
 console.log('PASS actual loading-mask show/hide races preserve newer requests and ignore cancelled callbacks')
 console.log('PASS actual morph geometry remains finite and bounded through interruption')
}
main().catch(error=>{console.error(error);process.exitCode=1})
