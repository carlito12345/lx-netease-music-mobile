// 模块封装复用 bundle-runtime.cjs，AST 读写使用项目内的 Babel（MIT）。
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import {createRequire} from 'node:module'
import {readKeys,verified,signed,unpack,writePackage} from './lxpack.mjs'
const require=createRequire(import.meta.url),{bundleRuntime}=require('./bundle-runtime.cjs'),babel=require('@babel/core'),generate=require('@babel/generator').default
const [original,updated,previous,secret,output,...ids]=process.argv.slice(2)
if(!output)throw new Error('Usage: update-stage-runtime.mjs ORIGINAL_INPUT UPDATED_INPUT PREVIOUS_PACKS PRIVATE_KEYS OUTPUT [PLUGIN_IDS]')
const keys=readKeys(secret),catalog=verified(JSON.parse(fs.readFileSync(path.join(previous,'catalog-v1.json'))),keys.publicKey),file='src/screens/PlayDetail/StageLyrics.tsx',moduleId='@/screens/PlayDetail/StageLyrics'
fs.mkdirSync(output,{recursive:true})
function readRuntime(code){
 let table,registration
 function visit(n){
  if(!n||typeof n!=='object')return
  if(n.type==='VariableDeclarator'&&n.id.name==='factories')table=n.init
  if(n.type==='CallExpression'&&n.callee.type==='MemberExpression'&&n.callee.property.name==='register')registration=n
  for(const [k,v]of Object.entries(n))if(k!=='loc'&&k!=='extra'){if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')visit(v)}
 }
 visit(babel.parseSync(code.toString(),{configFile:false,babelrc:false}))
 if(!table||!registration)throw new Error('Unsupported plugin runtime')
 return {modules:new Map(table.properties.map(p=>[p.key.value,p.value])),exports:registration.arguments[3]}
}
const emit=node=>generate(node,{compact:true,comments:false}).code,cache=new Map(),changes=[]
function stage(root,style){
 const key=root+'\n'+style
 if(!cache.has(key)){
  const built=bundleRuntime({privateRoot:root,id:'stage.compile',version:1,files:[file],exports:{StageLyrics:{file}},specialize:{'*':{bindings:{style,material:'chrome',available:true,selectedEffect:'native',savedEffect:null,effect:null}}}})
  cache.set(key,readRuntime(built.code).modules.get(moduleId))
 }
 return cache.get(key)
}
const plugins=catalog.plugins.map(prior=>{
 if(!['lyrics','visual'].includes(prior.kind)||ids.length&&!ids.includes(prior.id))return prior
 const old=unpack(fs.readFileSync(path.join(previous,prior.filename)),keys,72071),descriptor=JSON.parse(old.files.get('plugin.json'))
 if(!descriptor.runtime)return prior
 const runtime=readRuntime(old.files.get('runtime.js'))
 if(!runtime.modules.has(moduleId))return prior
 if(emit(runtime.modules.get(moduleId))!==emit(stage(original,descriptor.style)))throw new Error('Published lyric module differs from source: '+prior.id)
 runtime.modules.set(moduleId,stage(updated,descriptor.style))
 const table=[...runtime.modules].map(([id,body])=>JSON.stringify(id)+':'+emit(body)).join(','),exportsCode=emit(runtime.exports).slice(1,-1),version=prior.version+1
 const token=crypto.createHash('sha256').update(table+exportsCode).digest('hex')
 const code=`(function(global){'use strict';const sdk=global&&global.__LX_PLUGIN_SDK_V1;if(!sdk||sdk.api!==1)return;try{const factories={${table}},cache={};function require(name){if(!factories[name])return sdk.require(name);if(cache[name])return cache[name].exports;const module={exports:{}};cache[name]=module;factories[name](module,module.exports,require);return module.exports;}sdk.register(${JSON.stringify(prior.id)},${version},${JSON.stringify(token)},{${exportsCode}});}catch(error){sdk.reject(${JSON.stringify(prior.id)},${version},${JSON.stringify(token)},String(error&&error.message||error));}})(globalThis);`
 descriptor.runtime={...descriptor.runtime,token}
 const files=Object.fromEntries([...old.files].filter(([name])=>name!=='plugin.json'));files['runtime.js']=Buffer.from(code)
 const entry=writePackage(output,{id:prior.id,kind:prior.kind,name:prior.name,version,minHost:prior.minHost,descriptor,files},keys),bytes=fs.readFileSync(path.join(output,entry.filename)),parts=[]
 for(let at=0;at<bytes.length;at+=4*1024*1024){const piece=bytes.subarray(at,at+4*1024*1024),filename=entry.filename+'.'+String(parts.length+1).padStart(3,'0');fs.writeFileSync(path.join(output,filename),piece);parts.push({filename,url:'https://gitee.com/carlito12345/lx-music-plugins/raw/master/packs/'+filename,bytes:piece.length,sha256:crypto.createHash('sha256').update(piece).digest('hex')})}
 changes.push({id:prior.id,from:prior.version,to:version,previousFilename:prior.filename,filename:entry.filename,onlyStageModuleChanged:true})
 return {...prior,...entry,parts}
})
if(!changes.length)throw new Error('No lyric modules updated')
fs.writeFileSync(path.join(output,'catalog-v1.json'),JSON.stringify(signed({...catalog,revision:catalog.revision+1,plugins},keys)))
fs.copyFileSync(path.join(previous,'public-key.json'),path.join(output,'public-key.json'))
fs.writeFileSync(path.join(output,'stage-update.json'),JSON.stringify({plugins:plugins.length,changes,unchangedEntries:plugins.length-changes.length,preservedOtherRuntimeModules:true},null,2))
console.log('Updated '+changes.length+' encrypted lyric runtimes; preserved all other modules and assets')
