import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import {crc32} from 'node:zlib';
import ts from 'typescript';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const source=path.resolve(process.argv[2]);
const target=path.join(root,'upstream');
const skippedUi=new Set(['renderSettingsPanel','renderQuickControls','glyph','command','resetSettings']);
// LX owns transport, Android controls, video wallpaper and optional-module installation.
// Only Folia's rendering graph belongs in this package; no second player or mod loader.
const replacements={
 'src/components/visualizer/videoLayer/VideoLayer.tsx':'export default function VideoLayer(){return null;}\n',
 'src/mods/folium/registries/stageLayers.tsx':'export function FoliumStageLayerSlot(){return null;}\n',
 'src/mods/folium/registries/tunings.tsx':'const empty=Object.freeze({});export const useFoliumTunings=()=>empty;export const readFoliumTunings=()=>empty;export function FoliumTuningCards(){return null;}\n',
 'src/services/analysis/drumHits.ts':'// GD supplies real-time band energy, not decoded tracks or separated stems. Keep the optional stem effect unavailable.\nexport const DRUM_KICK=0;export const DRUM_SNARE=1;export const DRUM_HAT=2;export const getDrumHits=()=>null;export const canRunDrumStem=()=>false;\n',
};
const printer=ts.createPrinter({newLine:ts.NewLineKind.LineFeed});
const changes=[];
function shareSegmenters(code,name){
 if(!/new (?:Intl\.)?Segmenter\(/.test(code))return code;
 const unit=ts.createSourceFile(name,code,ts.ScriptTarget.Latest,true,name.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
 let count=0;
 const result=ts.transform(unit,[context=>node=>{
  const visit=current=>{
   if(ts.isNewExpression(current)&&['Intl.Segmenter','Segmenter'].includes(current.expression.getText(unit))&&current.arguments?.length===2&&current.arguments[0].getText(unit)==='undefined'){
    const options=current.arguments[1];
    if(ts.isObjectLiteralExpression(options)&&options.properties.length===1){
     const option=options.properties[0];
     if(ts.isPropertyAssignment(option)&&option.name.getText(unit)==='granularity'&&ts.isStringLiteral(option.initializer)){
      count++;return ts.factory.createCallExpression(ts.factory.createIdentifier('lxSegmenter'),undefined,[option.initializer]);
     }
    }
   }
   return ts.visitEachChild(current,visit,context);
  };return ts.visitNode(node,visit);
 }]);
 if(!count){result.dispose();return code;}
 const imported=ts.factory.createImportDeclaration(undefined,ts.factory.createImportClause(false,undefined,
  ts.factory.createNamedImports([ts.factory.createImportSpecifier(false,ts.factory.createIdentifier('getDefaultSegmenter'),ts.factory.createIdentifier('lxSegmenter'))])),ts.factory.createStringLiteral('lx-folia-segmenters'));
 const rendered=printer.printFile(ts.factory.updateSourceFile(result.transformed[0],[imported,...result.transformed[0].statements]));
 result.dispose();changes.push({path:name,reason:'Reuse default-locale segmenters with the original word and grapheme rules'});return rendered;
}
function trimEntry(code,name){
 let unit=ts.createSourceFile(name,code,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 const result=ts.transform(unit,[context=>node=>{
  const visit=current=>{
   if(ts.isObjectLiteralExpression(current))return ts.factory.updateObjectLiteralExpression(current,current.properties
    .filter(p=>!p.name||!skippedUi.has(p.name.getText(unit))).map(p=>ts.visitEachChild(p,visit,context)));
   return ts.visitEachChild(current,visit,context);
  };return ts.visitNode(node,visit);
 }]);
 unit=result.transformed[0];
 const used=new Set();
 function names(node){if(ts.isImportDeclaration(node))return;if(ts.isIdentifier(node))used.add(node.text);ts.forEachChild(node,names);}
 names(unit);
 const statements=[];
 for(const node of unit.statements){
  if(!ts.isImportDeclaration(node)||!node.importClause){statements.push(node);continue;}
  const clause=node.importClause;
  const defaultName=clause.name&&used.has(clause.name.text)?clause.name:undefined;
  let bindings=clause.namedBindings;
  if(bindings&&ts.isNamedImports(bindings)){
   const elements=bindings.elements.filter(e=>used.has(e.name.text));
   bindings=elements.length?ts.factory.updateNamedImports(bindings,elements):undefined;
  }else if(bindings&&!used.has(bindings.name.text))bindings=undefined;
  if(defaultName||bindings)statements.push(ts.factory.updateImportDeclaration(node,node.modifiers,
   ts.factory.updateImportClause(clause,clause.isTypeOnly,defaultName,bindings),node.moduleSpecifier,node.attributes));
 }
 const rendered=printer.printFile(ts.factory.updateSourceFile(unit,statements));result.dispose();return rendered;
}
function resolve(base,name){
 const p=name.startsWith('@/')?path.join(source,'src',name.slice(2)):path.resolve(path.dirname(base),name);
 for(const candidate of [p,...['.ts','.tsx','.js','.mjs','.css','.json'].map(ext=>p+ext),
   ...['.ts','.tsx','.js','.mjs'].map(ext=>path.join(p,'index'+ext))]){
  if(fs.existsSync(candidate)&&fs.statSync(candidate).isFile())return candidate;
 }return null;
}
const pending=[path.join(source,'src/components/visualizer/VisualizerRenderer.tsx'),
 path.join(source,'src/stores/motionSignals.ts')];
const visited=new Set(),external=new Set(),missing=[],files={},edges={};
while(pending.length){
 const file=pending.pop();if(visited.has(file))continue;visited.add(file);
 const relative=path.relative(source,file).replaceAll('\\','/');
 if(relative.startsWith('../'))throw new Error('Source path escaped upstream: '+relative);
 const raw=fs.readFileSync(file);let bytes=raw;
 if(/\.(tsx?|[cm]?js|css|json)$/.test(file)){
  let code=raw.toString('utf8');
  if(replacements[relative]){code=replacements[relative];changes.push({path:relative,reason:'LX host integration boundary'});}
   else if(relative.endsWith('/entry.tsx')){code=trimEntry(code,relative);changes.push({path:relative,reason:'Renderer-only registry; LX supplies controls'});}
   else if(relative==='src/components/visualizer/VisualizerRenderer.tsx'){
    const replace=(before,after)=>{if(!code.includes(before))throw new Error('Upstream renderer changed');code=code.replace(before,after);};
    replace('    mode: VisualizerMode;','    mode: VisualizerMode;\n    gdOnFirstFrame?: (mode: VisualizerMode) => void;');
    replace('({ mode, animateStyleSwitch = false, ...props })','({ mode, animateStyleSwitch = false, gdOnFirstFrame, ...props })');
    replace('<VisualizerStyleTransition styleSwitch={styleSwitch} transition={transition} renderStyle={renderStyle} />',
     '<VisualizerStyleTransition styleSwitch={styleSwitch} transition={transition} renderStyle={renderStyle} onFirstFrame={gdOnFirstFrame} />');
    changes.push({path:relative,reason:'Report the full-viewport renderer’s first frame to the native host'});
   }else if(relative==='src/components/visualizer/styleTransition/VisualizerStyleTransition.tsx'){
    const replace=(before,after)=>{if(!code.includes(before))throw new Error('Upstream first-frame logic changed');code=code.replace(before,after);};
    replace('    children: React.ReactNode;','    onFirstFrame?: (mode: VisualizerMode) => void;\n    children: React.ReactNode;');
    replace('({ style, transition, onLeft, onStart, children })','({ style, transition, onLeft, onStart, onFirstFrame, children })');
    replace('    const { key, leaving } = style;','    const { key, leaving, value } = style;');
    replace('            if (startsRef.current) onStart(key);','            if (startsRef.current) onStart(key);\n            onFirstFrame?.(value);');
    replace('    }), [onStart, key]);','    }), [onStart, key, onFirstFrame, value]);');
    replace('        if (!claimed.current && startsRef.current) onStart(key);\n    }, [onStart, key]);',
     '        if (!claimed.current) {\n            if (startsRef.current) onStart(key);\n            onFirstFrame?.(value);\n        }\n    }, [onStart, key, onFirstFrame, value]);');
    replace('    renderStyle: (mode: VisualizerMode) => React.ReactNode;','    renderStyle: (mode: VisualizerMode) => React.ReactNode;\n    onFirstFrame?: (mode: VisualizerMode) => void;');
    replace('({ styleSwitch, transition, renderStyle })','({ styleSwitch, transition, renderStyle, onFirstFrame })');
    replace('onLeft={onLeft} onStart={onStart}>','onLeft={onLeft} onStart={onStart} onFirstFrame={onFirstFrame}>');
    changes.push({path:relative,reason:'Report DOM commits or real asynchronous scene drawing to LX'});
   }else if(relative==='src/components/visualizer/pixi/pixiWebGLContext.ts'){
    const marker="if ((pixi.VERSION as string) !== '8.21.0') return {};";
    if(!code.includes(marker))throw new Error('Upstream Pixi context version changed');
    code=code.replace(marker,"if (!['8.21.0', '8.22.0'].includes(pixi.VERSION as string)) return {};");
    changes.push({path:relative,reason:'Reuse the original context prewarming with the installed Pixi 8.22 API'});
   }else if(relative==='src/components/visualizer/pixi/pixiRuntimeHost.ts'){
    const marker='                onFailedRef.current?.(true);';
    if(!code.includes(marker))throw new Error('Upstream runtime failure handling changed');
    code=code.replace(marker,marker+"\n                window.dispatchEvent(new ErrorEvent('lx-folia-render-failed', { error }));");
    changes.push({path:relative,reason:'Keep native lyrics visible if the WebGL scene fails to initialize'});
   }
   if(relative==='src/i18n/config.ts'){
    const before="function flattenLocale(obj: Record<string, any>, prefix = ''): Record<string, string> {\n  let result: Record<string, string> = {};";
    if(!code.includes(before) && !code.includes('const visit ='))throw new Error('Upstream locale flattening changed');
    code=code.replace(before,"function flattenLocale(obj: Record<string, any>, prefix = '', result: Record<string, string> = {}): Record<string, string> {")
     .replace('result = { ...result, ...flattenLocale(value, path) };','flattenLocale(value, path, result);');
    changes.push({path:relative,reason:'Avoid quadratic locale initialization on vehicle CPUs'});
   }
   if(relative==='src/components/visualizer/claddagh/CladdaghRingLine.tsx'){
    if(!code.includes('document.timeline.currentTime'))throw new Error('Upstream timeline usage changed');
    code=code.replaceAll('document.timeline.currentTime','(document.timeline?.currentTime ?? null)');
    changes.push({path:relative,reason:'Support WebViews without DocumentTimeline'});
   }
  if(/\.(tsx?|[cm]?js)$/.test(file))code=shareSegmenters(code,relative);
  bytes=Buffer.from(code);
  if(/\.(tsx?|[cm]?js)$/.test(file)){
   const unit=ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
   const imports=[],globFiles=[];
   function visit(node){
    if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)&&!node.importClause?.isTypeOnly){
     const binds=node.importClause?.namedBindings;
     if(!binds||!ts.isNamedImports(binds)||node.importClause?.name||binds.elements.some(e=>!e.isTypeOnly))imports.push(node.moduleSpecifier.text);
    }
    if(ts.isExportDeclaration(node)&&!node.isTypeOnly&&node.moduleSpecifier&&ts.isStringLiteral(node.moduleSpecifier))imports.push(node.moduleSpecifier.text);
    if(ts.isCallExpression(node)){
     const expression=node.expression.getText(unit);
     if(node.expression.kind===ts.SyntaxKind.ImportKeyword&&node.arguments[0]&&ts.isStringLiteral(node.arguments[0]))imports.push(node.arguments[0].text);
     if(expression==='import.meta.glob'&&node.arguments[0]&&ts.isStringLiteral(node.arguments[0])){
      for(const match of fs.globSync(node.arguments[0].text,{cwd:path.dirname(file)})){const member=path.resolve(path.dirname(file),match);pending.push(member);globFiles.push(member);}
     }
    }
    if(ts.isNewExpression(node)&&node.expression.getText(unit)==='URL'&&node.arguments?.[0]&&ts.isStringLiteral(node.arguments[0])&&node.arguments[0].text.startsWith('.'))imports.push(node.arguments[0].text);
    ts.forEachChild(node,visit);
   }visit(unit);
   edges[relative]=globFiles.map(name=>path.relative(source,name).replaceAll('\\','/'));
   for(const name of imports){
    if(name.startsWith('.')||name.startsWith('@/')){
     const resolved=resolve(file,name);if(resolved){pending.push(resolved);edges[relative].push(path.relative(source,resolved).replaceAll('\\','/'));}else missing.push({file:relative,import:name});
    }else external.add(name.startsWith('@')?name.split('/').slice(0,2).join('/'):name.split('/')[0]);
   }
  }
 }
  if(relative.endsWith('.png')){
   const origin=`Existing Folia asset; source https://github.com/Timingyyds/folia-android/blob/df760673b5cd35f402f38ca44b8c36c82e330098/${relative}; original SHA256 ${createHash('sha256').update(raw).digest('hex')}; retained under upstream AGPL-3.0. No pixel edits.`;
   const data=Buffer.from('impeccable:prompt\0'+origin,'latin1'),type=Buffer.from('tEXt'),chunk=Buffer.alloc(data.length+12);
   chunk.writeUInt32BE(data.length,0);type.copy(chunk,4);data.copy(chunk,8);chunk.writeUInt32BE(crc32(Buffer.concat([type,data])),data.length+8);
   if(bytes.subarray(-8,-4).toString()!=='IEND')throw new Error('PNG end marker changed: '+relative);
   bytes=Buffer.concat([bytes.subarray(0,-12),chunk,bytes.subarray(-12)]);
   changes.push({path:relative,reason:'Embedded pinned upstream asset origin; original pixel chunks unchanged'});
  }
  const destination=path.join(target,relative);fs.mkdirSync(path.dirname(destination),{recursive:true});fs.writeFileSync(destination,bytes);
 files[relative]={upstreamSha256:createHash('sha256').update(raw).digest('hex'),sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};
}
// This directory is generated by this tool. Remove only files outside the current closure.
for(const name of fs.readdirSync(target,{recursive:true})){
 const file=path.resolve(target,name),rel=path.relative(target,file).replaceAll('\\','/');
 if(rel.startsWith('../')||!file.startsWith(target+path.sep))throw new Error('Vendor cleanup escaped target');
 if(fs.statSync(file).isFile()&&!files[rel])fs.unlinkSync(file);
}
const hudRoot = path.join(root, 'hud-lyrics');
const overlay = JSON.parse(fs.readFileSync(path.join(hudRoot, 'manifest.json'), 'utf8'));
for (const {file, sha256} of overlay) {
    if (!file.startsWith('src/components/visualizer/') || !/^[-a-zA-Z0-9_/]+\.tsx?$/.test(file)) {
        throw new Error('Unexpected Folia HUD source path: ' + file);
    }
    const bytes = fs.readFileSync(path.join(hudRoot, file));
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) {
        throw new Error('Folia HUD source checksum mismatch: ' + file);
    }
    const output = path.join(target, file);
    fs.mkdirSync(path.dirname(output), {recursive: true});
    fs.writeFileSync(output, bytes);
    files[file] = {...files[file], sha256, bytes: bytes.length};
    changes.push({path: file, reason: 'Transparent lyric output using the pinned Folia renderer'});
}
fs.copyFileSync(path.join(source,'LICENSE'),path.join(root,'LICENSE'));
const provenance={repository:'https://github.com/Timingyyds/folia-android',commit:'df760673b5cd35f402f38ca44b8c36c82e330098',
 license:'AGPL-3.0',files,changes,external:[...external].sort(),missing,edges};
fs.writeFileSync(path.join(root,'UPSTREAM.json'),JSON.stringify(provenance,null,2)+'\n');
console.log(JSON.stringify({files:visited.size,external:[...external].sort(),missing},null,2));
if(missing.length)process.exitCode=1;
