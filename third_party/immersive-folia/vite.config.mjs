import { defineConfig } from 'vite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { transformSync } from '@babel/core';
import unicodePropertyRegex from '@babel/plugin-transform-unicode-property-regex';
import { webgl2Probe } from './tools/webgl2-probe.mjs';

const root=path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
 base:'./',
 resolve:{alias:{'@':path.join(root,'upstream/src'),'lx-folia-segmenters':path.join(root,'src/segmenters.mjs')}},
 plugins:[{name:'gd-folia-webgl2',transform:webgl2Probe},{name:'gd-folia-webview-unicode',renderChunk(code){
   if(!code.includes('\\p{')&&!code.includes('\\P{'))return null;
   // Babel (MIT): expand Unicode properties for Android WebView's older Unicode tables.
   return transformSync(code,{babelrc:false,configFile:false,sourceType:'module',compact:true,comments:false,
    plugins:[[unicodePropertyRegex,{useUnicodeFlag:true}]]});
  }},
  {name:'gd-folia-locales',resolveId(id){if(id==='virtual:folia-locale-zh-TW')return '\0gd-folia-zh-TW';},
  load(id){if(id==='\0gd-folia-zh-TW')return `export { default } from ${JSON.stringify(path.join(root,'upstream/src/i18n/locales/zh-CN.ts'))};`; }},
  {name:'gd-folia-dependency-licenses',generateBundle(){
   const packages=new Map();
   for(const id of this.getModuleIds()){
    if(!id.includes('node_modules')||id.startsWith('\0'))continue;
    let directory=path.dirname(id.split('?')[0]);
    while(directory!==path.dirname(directory)){
     const metadata=path.join(directory,'package.json');
     if(fs.existsSync(metadata)){
      const pkg=JSON.parse(fs.readFileSync(metadata,'utf8'));
      if(pkg.name&&pkg.version){packages.set(pkg.name+'@'+pkg.version,{directory,pkg});break;}
     }
     directory=path.dirname(directory);
    }
   }
   const missing=[];
   const text=[...packages.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([name,{directory,pkg}])=>{
    const files=fs.readdirSync(directory).filter(name=>/^(licen[sc]e|copying|notice)(?:[._-].*)?$/i.test(name)&&fs.statSync(path.join(directory,name)).isFile());
    const fallback=path.join(root,'dependency-licenses',pkg.name.replaceAll('/','__')+'.txt');
    if(!files.length&&!fs.existsSync(fallback)){missing.push(name+' '+JSON.stringify(pkg.repository));return '';}
    return name+' — '+(pkg.license||'See license below')+'\n'+(files.length?files.sort().map(file=>file+'\n'+fs.readFileSync(path.join(directory,file),'utf8')).join('\n'):fs.readFileSync(fallback,'utf8'));
   }).join('\n\n------------------------------------------------------------\n\n');
   if(missing.length)throw new Error('Missing bundled dependency licenses: '+missing.join(' | '));
   this.emitFile({type:'asset',fileName:'THIRD_PARTY_LICENSES.txt',source:text});
   for(const name of ['LICENSE','NOTICE.txt'])this.emitFile({type:'asset',fileName:name,source:fs.readFileSync(path.join(root,name))});
  }}],
 build:{target:'chrome80',outDir:'../../android/app/src/main/assets/immersive/effects/folia',emptyOutDir:true,
  sourcemap:false,assetsInlineLimit:4096,chunkSizeWarningLimit:1400,
  rollupOptions:{input:path.join(root,'index.html'),output:{
   codeSplitting:{groups:[{name:'folia-icons',test:/[\\/]lucide-react[\\/]dist[\\/]esm[\\/]icons[\\/]/}]},
   entryFileNames:'assets/entry-[hash].js',
   chunkFileNames:'assets/chunk-[hash].js',assetFileNames:'assets/asset-[hash][extname]'}}},
});
