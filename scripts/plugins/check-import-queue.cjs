// 运行：node scripts/plugins/check-import-queue.cjs
module.exports=async function run(){
 const fs=require('fs'),path=require('path'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict');
 const name=path.resolve('src/plugins/features/index.ts'),overlay=process.env.LX_SOURCE_REVIEW_OVERLAY?JSON.parse(fs.readFileSync(process.env.LX_SOURCE_REVIEW_OVERLAY,'utf8')):{};
 const snapshot=JSON.stringify({sdk:1,sequence:0,catalog:[],installed:[]}),calls=[];let release;
 const native={snapshot,importFile:uri=>{calls.push(uri);if(uri==='bad')return Promise.reject(Error('unreadable'));return uri==='one'?new Promise(resolve=>{release=()=>resolve(snapshot);}):Promise.resolve(snapshot);}};
 const modules={react:{useSyncExternalStore:(_,get)=>get()},'react-native':{NativeModules:{LxPlugins:native},Platform:{OS:'android'},NativeEventEmitter:class{addListener(){return{remove(){}};}}},'./ids':{}};
 const code=ts.transpileModule(overlay[name]??fs.readFileSync(name,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,output={exports:{}};
 vm.runInNewContext('(function(require,module,exports){'+code+'\n})',{})(name=>modules[name]??require(name),output,output.exports);
 const first=output.exports.importPlugin('one'),second=output.exports.importPlugin('two');
 await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(calls,['one']);release();await Promise.all([first,second]);assert.deepEqual(calls,['one','two']);
 const failed=output.exports.importPlugin('bad'),third=output.exports.importPlugin('three');
 await assert.rejects(failed,/unreadable/);await third;assert.deepEqual(calls,['one','two','bad','three']);
 assert.equal(output.exports.pluginSnapshot().pending.length,0);
 console.log('Plugin imports: distinct files are queued, and a failed file does not block the next import.');
};
if(require.main===module)module.exports().catch(error=>{console.error(error.message);process.exitCode=1;});
