// 运行：node scripts/android/check-download-dialogs.cjs
module.exports=async function run(){
 const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),React=require('react');
 const overlay=process.env.LX_SOURCE_REVIEW_OVERLAY?JSON.parse(fs.readFileSync(process.env.LX_SOURCE_REVIEW_OVERLAY,'utf8')):{};
 const tasks=[],batches=[],pending=new Map();let slots=[],cursor=0;
 const modules={
  react:{...React,useRef:value=>{const i=cursor++;return slots[i]??(slots[i]={current:value});},useState:value=>{const i=cursor++;if(!(i in slots))slots[i]=value;return[slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];},
   useMemo:run=>run(),useEffect:()=>{},useImperativeHandle:(ref,make)=>{ref.current=make();}},
  'react-native':{View:'View'},
  '@/components/common/ConfirmAlert':{__esModule:true,default:'ConfirmAlert'},
  '@/components/common/Text':{__esModule:true,default:'Text'},
  '@/components/common/CheckBox':{__esModule:true,default:'CheckBox'},
  '@/utils/tools':{createStyle:value=>value},
  '@/utils/data':{getLastSelectQuality:async()=> '128k',saveLastSelectQuality:async()=>{}},
  '@/core/download':{addTask:(music,quality,force,target)=>tasks.push({id:music.id,quality,target}),batchDownload:async(music,quality,target)=>batches.push({ids:music.map(item=>item.id),quality,target})},
  '@/components/DownloadTargetSelector':{__esModule:true,default:'DownloadTarget'},
  '@/utils/musicSdk/wy/musicDetail.js':{fetchAndApplyDetailedQuality:music=>new Promise(resolve=>pending.set(music.id,resolve))},
 };
 function load(file){
  const name=path.resolve(file),source=overlay[name]??fs.readFileSync(name,'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,output={exports:{}};
  vm.runInNewContext('(function(require,module,exports){'+code+'\n})',{global:{i18n:{t:(id,info)=>info?info.name+'|'+info.artist:id}}})(name=>modules[name]??require(name),output,output.exports);
  return output.exports.default;
 }
 const Single=load('src/screens/Home/Views/Mylist/MusicList/MusicDownloadModal.tsx'),ref={current:null};
 const render=()=>{cursor=0;return Single.render({onDownloadInfo:()=>{}},ref);};
 const song=id=>({id,source:'kg',name:'歌曲 '+id,singer:'歌手',meta:{}});
 render();await ref.current.show(song('one'));const dialog=render();
 const labels=[];function visit(element){React.Children.forEach(element,child=>{if(!React.isValidElement(child))return;if(child.type==='Text')labels.push(child.props.children);visit(child.props.children);});}visit(dialog);
 if(!labels.includes('歌曲 one|歌手'))throw Error('First download dialog lost its song title');
 await dialog.props.onConfirm();
 if(tasks[0]?.id!=='one'||tasks[0].quality!=='128k'||tasks[0].target!=='local')throw Error('A song without quality metadata did not reach the download queue');
 const older={...song('older'),source:'wy'},newer={...song('newer'),source:'wy'};
 const first=ref.current.show(older),second=ref.current.show(newer);
 pending.get('newer')({...newer,meta:{_full:true,qualitys:[{type:'320k'}]}});await second;
 pending.get('older')({...older,meta:{_full:true,qualitys:[{type:'flac'}]}});await first;
 await render().props.onConfirm();if(tasks[1].id!=='newer')throw Error('A delayed detail response replaced the selected download song');
 slots=[];const Batch=load('src/components/OnlineList/BatchDownloadModal.tsx'),batchRef={current:null};
 const renderBatch=()=>{cursor=0;return Batch.render({},batchRef);};
 renderBatch();batchRef.current.show([song('a'),song('b')]);await renderBatch().props.onConfirm();
 if(JSON.stringify(batches[0])!=='{"ids":["a","b"],"quality":"128k","target":"local"}')throw Error('Batch selection did not reach the download queue');
 console.log('Downloads: first-open title, missing quality data, current-song ownership and batch queue routing passed.');
};
if(require.main===module)module.exports().catch(error=>{console.error(error.message);process.exitCode=1;});
