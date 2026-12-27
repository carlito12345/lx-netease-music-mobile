// 运行：node scripts/android/check-native-home.cjs
const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),React=require('react');
const overlay=process.env.LX_SOURCE_REVIEW_OVERLAY?JSON.parse(fs.readFileSync(process.env.LX_SOURCE_REVIEW_OVERLAY,'utf8')):{};
const listeners=new Set(),cleanup=[],calls=[];
const modules={
  react:{...React,useRef:value=>({current:value}),useEffect:run=>cleanup.push(run()),useImperativeHandle:(ref,make)=>{if(ref)ref.current=make();}},
  'react-native':{Image:{resolveAssetSource:()=>({uri:'asset:///cabin.png'})},NativeModules:{NativeImmersiveLyrics:{}},requireNativeComponent:name=>name,
    NativeEventEmitter:class{addListener(_,run){listeners.add(run);return{remove:()=>listeners.delete(run)};}}},
  './NativeGallery':{useNativePalette:()=>({text:-1,motion:true})},
};
function load(file){
  const name=path.resolve('src/components/common/'+file+'.tsx'),source=overlay[name]??fs.readFileSync(name,'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  const output={exports:{}};
  vm.runInNewContext('(function(require,module,exports){'+code+'\n})',{})(name=>modules[name]??require(name),output,output.exports);
  return output.exports.default;
}
const ref={current:null},Browse=load('NativeBrowse');
const browse=Browse.render({sections:[false,{key:'songs',title:'推荐',onAction:()=>calls.push('header'),onSelect:index=>calls.push(index),items:[
  {key:'one',title:'第一首',image:'/covers/one.jpg',onPress:()=>calls.push('play'),onSecondary:()=>calls.push('next')},
  {key:'two',title:'第二首',image:7},
]}],onRefresh:()=>calls.push('refresh'),onLoadMore:()=>calls.push('more')},ref);
const content=JSON.parse(browse.props.content),config=JSON.parse(browse.props.configuration);
if(content.length!==1||content[0].items[0].image!=='file:///covers/one.jpg'||content[0].items[1].image!=='asset:///cabin.png')throw Error('Native home artwork or sections lost');
function send(action,value){for(const listener of listeners)listener({action,value:JSON.stringify(value)});}
const request=config.request,key=content[0].items[0].actionKey;
send('browseAction',{request:'other',action:'press',key});
send('browseAction',{request,action:'press',key});
send('browseAction',{request,action:'press',key:key+'/secondary'});
send('browseAction',{request,action:'select',key:'songs',index:2});
send('browseAction',{request,action:'refresh'});send('browseAction',{request,action:'more'});
if(JSON.stringify(calls)!=='["play","next",2,"refresh","more"]')throw Error('Native browse actions reached a wrong callback');
const Chrome=load('NativeHomeChrome');
const chrome=Chrome({mode:'mini',title:'歌曲',artwork:'/covers/a.jpg',onPress:()=>calls.push('body'),onLongPress:()=>calls.push('long'),buttons:[{id:'play',label:'播放',icon:'play-arrow',onPress:()=>calls.push('toggle')} ]});
const mini=JSON.parse(chrome.props.configuration);
if(mini.artwork!=='file:///covers/a.jpg'||mini.buttons[0].onPress!==undefined)throw Error('Native capsule data lost');
send('homeChromeAction',{request:'other',id:'play'});
for(const id of ['body','long','play'])send('homeChromeAction',{request:mini.request,id});
if(JSON.stringify(calls.slice(-3))!=='["body","long","toggle"]')throw Error('Native capsule actions reached a wrong callback');
cleanup.forEach(run=>run?.());
if(listeners.size)throw Error('Native home listeners remained after leaving');
console.log('Native home: assets, actions, carousel selection, capsule controls and cleanup passed.');
