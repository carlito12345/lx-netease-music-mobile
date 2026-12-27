import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { webgl2Probe } from './webgl2-probe.mjs';
import {renderTuning} from '../src/protocol.mjs';

const path = new URL('../node_modules/pixi.js/lib/utils/browser/isWebGLSupported.mjs', import.meta.url);
const source = fs.readFileSync(path, 'utf8');
const patched = webgl2Probe(source, path.pathname).code
  .replace(/^import .*;$/gm, '').replace('export { isWebGLSupported };', 'globalThis.probe = isWebGLSupported;');
for (const legacyConstructor of [true,false]) for (const supported of [[], ['webgl'], ['webgl2'], ['webgl2', 'webgl']]) {
  const calls = [];
  let released = 0;
  const context = vm.createContext({
    AbstractRenderer: { defaultOptions: { failIfMajorPerformanceCaveat: false } },
    WebGL2RenderingContext: class {},
    DOMAdapter: { get: () => ({ getWebGLRenderingContext: () => legacyConstructor, createCanvas: (width,height) => {
      assert.equal(width,1);assert.equal(height,1);return {
      getContext(kind, options) {
        calls.push(kind);
        assert.equal(options.stencil, true);
        if (!supported.includes(kind)) return null;
        return { getContextAttributes: () => ({ stencil: true }), getExtension: () => ({ loseContext: () => released++ }) };
      },
    };} }) },
  });
  vm.runInContext(patched, context);
  assert.equal(context.probe(), supported.length > 0);
  const count = calls.length;
  assert.equal(context.probe(), supported.length > 0);
  assert.equal(calls.length, count);
  assert.equal(calls[0], 'webgl2');
  assert.equal(released, supported.length > 0 ? 1 : 0);
}
assert.equal(webgl2Probe(source, '/app/another-module.mjs'), null);
const rendererPath=new URL('../node_modules/pixi.js/lib/rendering/renderers/autoDetectRenderer.mjs',import.meta.url);
const rendererSource=webgl2Probe(fs.readFileSync(rendererPath,'utf8'),rendererPath.pathname).code
 .replace(/^import .*;$/gm,'').replace('export { autoDetectRenderer };','globalThis.pick=autoDetectRenderer;')
 .replaceAll("await import('./gl/WebGLRenderer.mjs')",'({WebGLRenderer:FakeWebGLRenderer})')
 .replaceAll("await import('./canvas/CanvasRenderer.mjs')",'({CanvasRenderer:FakeCanvasRenderer})');
class FakeWebGLRenderer{async init(options){this.context=options.context;}}
class FakeCanvasRenderer{async init(){}}
const selection=vm.createContext({isWebGLSupported:()=>false,isWebGPUSupported:()=>false,AbstractRenderer:{defaultOptions:{}},FakeWebGLRenderer,FakeCanvasRenderer});
vm.runInContext(rendererSource,selection);
const supplied={};assert.equal((await selection.pick({preference:'webgl',context:supplied})).context,supplied);
assert.ok(await selection.pick({preference:'webgl'}) instanceof FakeCanvasRenderer);
const browserPath=new URL('../node_modules/pixi.js/lib/environment-browser/BrowserAdapter.mjs',import.meta.url);
const browserSource=webgl2Probe(fs.readFileSync(browserPath,'utf8'),browserPath.pathname).code.replace('export { BrowserAdapter };','globalThis.adapter=BrowserAdapter;');
const browser=vm.createContext({});vm.runInContext(browserSource,browser);
assert.equal(browser.adapter.getWebGLRenderingContext(),undefined);
const glPath=new URL('../node_modules/pixi.js/lib/rendering/renderers/gl/context/GlContextSystem.mjs',import.meta.url);
const glSource=webgl2Probe(fs.readFileSync(glPath,'utf8'),glPath.pathname).code;
const body=/initFromContext\(gl\) \{([\s\S]+?)\n  \}/.exec(glSource)[1];
for(const Constructor of [undefined,class WebGL1{}]){
 const init=vm.runInNewContext('(function(gl){'+body+'})',{DOMAdapter:{get:()=>({getWebGLRenderingContext:()=>Constructor})}});
 const runtime={getExtensions(){},validateContext(){},_renderer:{runners:{contextChange:{emit(){}}},view:{canvas:{addEventListener(){}}}}};
 init.call(runtime,{});assert.equal(runtime.webGLVersion,2);
 if(Constructor){init.call(runtime,new Constructor());assert.equal(runtime.webGLVersion,1);}
}
for(const [file,name] of [['state/mapWebGLBlendModesToPixi','mapWebGLBlendModesToPixi'],['texture/utils/mapFormatToGlInternalFormat','mapFormatToGlInternalFormat']]){
 const path=new URL('../node_modules/pixi.js/lib/rendering/renderers/gl/'+file+'.mjs',import.meta.url);
 const source=webgl2Probe(fs.readFileSync(path,'utf8'),path.pathname).code.replace(/^import .*;$/gm,'').replace('export { '+name+' };','globalThis.map='+name+';');
 for(const Constructor of [undefined,class WebGL1{}])for(const legacy of Constructor?[false,true]:[false]){
  const context=vm.createContext({DOMAdapter:{get:()=>({getWebGLRenderingContext:()=>Constructor})}});vm.runInContext(source,context);
  let extensions=0;const gl=Object.assign(legacy?new Constructor():{},{ONE:1,MIN:32775,MAX:32776,RGBA:6408,RGBA8:32856,SRGB8_ALPHA8:35907,getExtension(){extensions++;return {MIN_EXT:100,MAX_EXT:101};}});
  const result=context.map(gl,{srgb:{SRGB8_ALPHA8_EXT:102}});
  if(name==='mapWebGLBlendModesToPixi'){assert.equal(result.min.at(-1),legacy?100:32775);assert.equal(extensions,legacy?1:0);}
  else{assert.equal(result.bgra8unorm,legacy?6408:32856);assert.equal(result['rgba8unorm-srgb'],legacy?102:35907);}
 }
}
const defaults={renderQuality:'full',render:{scale:'global',antialias:'global'}};
assert.equal(renderTuning(defaults,{},'low',1280,1700).render.scale,.5);
assert.equal(renderTuning(defaults,{},'low',1280,1700).renderQuality,'low');
assert.equal(renderTuning(defaults,{},'balanced',1280,1700).render.scale,.75);
assert.equal(renderTuning(defaults,{},'low',360,240).render.scale,1);
assert.equal(defaults.render.scale,'global');
console.log('WebGL 上下文、纹理格式、混合模式、非零探测画布及原版画质传递检查通过。');
