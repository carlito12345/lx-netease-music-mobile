import{r as e}from"./chunk-XKyaHtl9.js";import{CF as t}from"./chunk-BxmNYmx_.js";import{tt as n}from"./chunk-DvwgFN0i.js";import{Q as r}from"./entry-C7WIIZLc.js";import{t as i}from"./chunk-Ba6HidAp.js";import{t as a}from"./chunk-CUVmmsqG.js";var o=e(t(),1),s=n();function c({lyric:e,mode:t,build:n}){var a,c,l;let u=(0,o.useRef)(null),d=(0,o.useRef)({lyric:e,build:n});d.current={lyric:e,build:n};let f=(0,o.useRef)(null),p=r(),{lines:m,currentLineIndex:h,hudLyricsRows:g,currentTime:_,theme:v}=e;return(0,o.useEffect)(()=>{var e;(e=f.current)==null||e.call(f)},[n,m,h,g,v,e.showText,e.lyricsFontScale]),(0,o.useEffect)(()=>{let e=u.current;if(!e)return;let n=!0,r=()=>{};return(async()=>{let a=await i();if(!n)return;let o=new a.Application;if(await o.init({width:1,height:1,backgroundAlpha:0,preference:`webgl`,autoStart:!1,autoDensity:!0,resolution:Math.min(devicePixelRatio,2)}),!n){o.destroy({removeView:!0});return}e.appendChild(o.canvas),o.canvas.style.cssText=`width:100%;height:100%;display:block`;let s=[],c=()=>{for(let{shot:e,wrapper:t}of s.splice(0))t.removeChild(e.display),e.destroy(),t.destroy();delete o.canvas.dataset.hudPixiFrame},l=e=>{for(let{shot:t,still:n}of s)t.update(n??e);o.renderer.render(o.stage),s.some(e=>e.still==null)&&(o.canvas.dataset.hudPixiFrame=t+`:`+d.current.lyric.currentLineIndex,p())},u=()=>{c();let t=e.clientWidth,n=e.clientHeight;if(!t||!n)return;o.renderer.resize(t,n);let{lyric:r,build:i}=d.current,u=r.currentLineIndex,f=r.hudLyricsRows===3?3:1,p=f===3?[u-1,u,u+1]:[u];r.showText!==!1&&u>=0&&p.forEach((c,l)=>{let d=r.lines[c];if(!(d!=null&&d.fullText.trim()))return;let p=c===u,m=i({pixi:a,app:o,host:e,width:t,height:n,lyric:r},c);if(!m)return;let h=p?null:d.endTime;m.update(h??_.get());let g=m.display.getLocalBounds(),v=new a.Container;v.addChild(m.display);let y=Number.isFinite(g.x)?g.x+g.width/2:t/2,b=Number.isFinite(g.y)?g.y+g.height/2:n/2,x=Math.min(1,t*.84/Math.max(1,g.width),n/f*(p?.76:.61)/Math.max(1,g.height));v.pivot.set(y,b),v.position.set(t/2,n/f*(l+.5)),v.scale.set(x),v.alpha=p?1:.73,o.stage.addChild(v),s.push({wrapper:v,shot:m,still:h})}),l(_.get())},m=new ResizeObserver(u);m.observe(e);let h=_.on(`change`,l);f.current=u,r=()=>{h(),m.disconnect(),c(),o.destroy({removeView:!0},{children:!0})},u()})().catch(e=>{n&&(r(),r=()=>{},f.current=null,console.warn(`HUD lyric renderer unavailable`,t,e))}),()=>{n=!1,f.current=null,r()}},[_,p,t]),(0,s.jsxs)(s.Fragment,{children:[(0,s.jsx)(`div`,{ref:u,className:`absolute inset-0`,"aria-hidden":`true`}),(0,s.jsx)(`span`,{className:`sr-only`,"data-hud-lyric":`current`,children:(a=m[h])==null?void 0:a.fullText}),g===3&&(0,s.jsxs)(`div`,{className:`sr-only`,"aria-hidden":`true`,children:[(0,s.jsx)(`span`,{"data-hud-lyric":`previous`,children:(c=m[h-1])==null?void 0:c.fullText}),(0,s.jsx)(`span`,{"data-hud-lyric":`next`,children:(l=m[h+1])==null?void 0:l.fullText})]})]})}var l=e=>Math.min(1,Math.max(0,e)),u=(e,t,n)=>{let r=1-n;return 3*r*r*n*e+3*r*n*n*t+n*n*n},d=(e,t,n,r,i)=>{let a=l(i);if(a===0||a===1)return a;let o=0,s=1,c=a;for(let t=0;t<12;t+=1)u(e,n,c)<a?o=c:s=c,c=(o+s)/2;return u(t,r,c)},f=e=>d(.65,0,.35,1,e),p=e=>e.animationIntensity===`calm`?.65:e.animationIntensity===`chaotic`?1.35:1,m=e=>e===1?1:1-2**(-10*e),h=e=>{let t=.3;return 2**(-10*e)*Math.sin((e-t/4)*(2*Math.PI)/t)+1},g=(e,t)=>l((t-e.startTime)/Math.max(e.endTime-e.startTime,.001)),_=(e,t,n)=>m(l((n-e)/Math.max(t-e,.08))),v=(e,t=Math.random)=>e===`decoration`?t()>.5?.5+t()*.8:-.5-t()*.8:0,y=(e,t,n,r,i)=>{if(e!==`support`)return{x:0,y:0};let a=(Math.min(1,Math.max(0,i))*2-1)*r*.3,o=n+(t===`vertical`?0:Math.PI/2);return{x:Math.cos(o)*a,y:Math.sin(o)*a}},b=[{offset:-1,weight:1},{offset:-.5,weight:4},{offset:0,weight:6},{offset:.5,weight:4},{offset:1,weight:1}],x=(e,t,n,r,i=.12,a=96)=>{let o=Math.min(t,n),s=Math.max(t,n),c=Math.max(0,i);if(c===0||o===s)return r(Math.min(s,Math.max(o,e)));let l=b.map(({offset:t,weight:n})=>({point:r(Math.min(s,Math.max(o,e+t*c))),weight:n})),u=l[2].point,d=Math.max(0,a)**2,f=0,p=0,m=0;return l.forEach(({point:e,weight:t})=>{(e.x-u.x)**2+(e.y-u.y)**2>d||(f+=e.x*t,p+=e.y*t,m+=t)}),{x:f/m,y:p/m}},S=(e,t,n=.35)=>{if(e.length===0)return[];let r=Math.max(.001,n),i=e.map(e=>{let n=Math.min(e.startTime,e.endTime),i=Math.max(e.startTime,e.endTime),a=t<n?n-t:t>i?t-i:0;return-(a*a)/(2*r*r)}),a=Math.max(...i),o=i.map(e=>Math.exp(e-a)),s=o.reduce((e,t)=>e+t,0);return o.map(e=>e/s)},C=(e,t)=>{let n=l(t);if(e===`tracking-ribbon`||e===`fragment-collage`||e===`quiet-tableau`||e===`poster-blocks`)return n*.55+f(n)*.45;if(n<.18)return m(n/.18)*.22;if(n<.78)return .22+(n-.18)/.6*.56;let r=(n-.78)/.22;return .78+(1-(1-r)*(1-r))*.22},w=(e,t)=>{let n=l(t),r=C(e,n);return{"editorial-column":{x:-.055+r*.095,y:.025-r*.04,scale:.98+r*.07,rotation:-.006+r*.01},"type-impact":{x:-.035+r*.07,y:.018-r*.028,scale:1+(1-m(Math.min(n/.18,1)))*.22+r*.08,rotation:-.01+r*.016},"fragment-collage":{x:-.045+r*.085,y:.028-Math.sin(r*Math.PI)*.055,scale:.97+r*.09,rotation:-.014+r*.028},"tracking-ribbon":{x:-.16+r*.28,y:.05-r*.085,scale:.98+r*.07,rotation:.008-r*.014},"mask-reveal":{x:.035-r*.065,y:.1-r*.135,scale:.96+r*.12,rotation:-.006+r*.009},"poster-blocks":{x:-.012+r*.024,y:.008-r*.016,scale:.99+r*.025,rotation:-.0015+r*.003},"quiet-tableau":{x:-.022+r*.04,y:.014-r*.025,scale:1+r*.028,rotation:-.002+r*.003}}[e]},T=.006,E=.002,D=.0015,O=(e,t=0)=>{let n=e*Math.PI*2;return{x:(Math.sin(n*.13+t)*.65+Math.sin(n*.31+t*1.7)*.35)*T,y:(Math.cos(n*.11+t*2.3)*.65+Math.sin(n*.29+t*.9)*.35)*T,scale:Math.sin(n*.09+t*1.3)*E,rotation:Math.sin(n*.07+t*2.9)*D}},k=(e,t,n=1.2)=>n<=0?+(e>=t):f(l((e-t)/n)),A=(e,t)=>{if(t<=0)return{x:0,y:0,rotation:0};let n=Math.sin(e*123.456)*Math.cos(e*789.123),r=Math.cos(e*345.678)*Math.sin(e*901.234),i=Math.sin(e*567.89);return{x:n*.02*t,y:r*.02*t,rotation:i*.005*t}},j=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform vec4 uInputClamp;
uniform highp vec4 uOutputFrame;
uniform float uDistortion;
uniform float uDispersion;

vec2 screenToTextureUv(vec2 screenUv) {
    return screenUv * uOutputFrame.zw * uInputSize.zw;
}

vec4 sampleInside(vec2 uv) {
    if (uv.x < uInputClamp.x || uv.y < uInputClamp.y
        || uv.x > uInputClamp.z || uv.y > uInputClamp.w) {
        return vec4(0.0);
    }
    return texture(uTexture, uv);
}

void main(void) {
    vec2 screenUv = vTextureCoord * uInputSize.xy / max(uOutputFrame.zw, vec2(1.0));
    vec2 centered = screenUv - 0.5;
    float aspect = uOutputFrame.z / max(uOutputFrame.w, 1.0);
    centered.x *= aspect;

    float radiusSquared = dot(centered, centered);
    // Keep the low end subtle but leave enough headroom for the broad barrel warp in the
    // reference look; the UI/store expose this as a 0..2 amount.
    float curvature = uDistortion * 0.32;
    float radialScale = 1.0 - curvature * radiusSquared
        + curvature * 0.16 * radiusSquared * radiusSquared;
    vec2 lensCentered = centered * radialScale;
    lensCentered.x /= aspect;
    vec2 lensUv = lensCentered + 0.5;

    float radius = sqrt(radiusSquared);
    vec2 radialDirection = radius > 0.0001 ? centered / radius : vec2(0.0);
    float edgeWeight = smoothstep(0.12, 0.9, radius);
    vec2 dispersion = radialDirection * uDispersion * 0.012 * edgeWeight;
    dispersion.x /= aspect;

    vec4 center = sampleInside(screenToTextureUv(lensUv));
    vec4 redSample = sampleInside(screenToTextureUv(lensUv + dispersion));
    vec4 blueSample = sampleInside(screenToTextureUv(lensUv - dispersion));
    float alpha = max(center.a, max(redSample.a, blueSample.a));
    float coreWeight = 0.84 - clamp(uDispersion, 0.0, 1.0) * 0.18;
    vec3 core = center.rgb * coreWeight;
    vec3 separated = vec3(redSample.r, center.g, blueSample.b);
    // Keep a neutral core for thin MG strokes, then add the displaced channels as colored
    // fringes. Without this fallback, a one-pixel line can sample transparent red/blue texels
    // and become an unintended green-only stroke.
    vec3 color = max(core, separated);

    // Pixi render textures are premultiplied; the max channel values remain premultiplied.
    finalColor = vec4(color, alpha);
}
`,M=(e,t)=>{let n=new e.UniformGroup({uDistortion:{value:t.distortion,type:`f32`},uDispersion:{value:t.dispersion,type:`f32`}});return new e.Filter({glProgram:e.GlProgram.from({vertex:a,fragment:j,name:`sonnet-lens-distortion`}),resources:{lensUniforms:n},antialias:`on`})},N=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform vec4 uInputClamp;
uniform float uAmount;

vec4 sampleInside(vec2 uv) {
    if (uv.x < uInputClamp.x || uv.y < uInputClamp.y
        || uv.x > uInputClamp.z || uv.y > uInputClamp.w) {
        return vec4(0.0);
    }
    return texture(uTexture, uv);
}

void main(void) {
    vec2 offset = vec2(0.9063, 0.4226) * uAmount * 3.0 * uInputSize.zw;
    vec4 redSample = sampleInside(vTextureCoord + offset);
    vec4 center = sampleInside(vTextureCoord);
    vec4 blueSample = sampleInside(vTextureCoord - offset);
    float alpha = max(center.a, max(redSample.a, blueSample.a));
    float coreWeight = 0.84 - clamp(uAmount, 0.0, 1.0) * 0.18;
    vec3 core = center.rgb * coreWeight;
    vec3 separated = vec3(redSample.r, center.g, blueSample.b);
    // Preserve a neutral core for thin strokes so transparent red/blue offset samples cannot
    // collapse a white MG line into an unintended green-only result.
    finalColor = vec4(max(core, separated), alpha);
}
`,P=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uInputPixel;
uniform float uAmount;

float dotScreen(vec2 fragCoord, float angle, float value, float cellSize, float edge) {
    float c = cos(angle);
    float s = sin(angle);
    vec2 rotated = mat2(c, s, -s, c) * fragCoord;
    float dist = length(fract(rotated / cellSize) - 0.5) * cellSize;
    float radius = sqrt(clamp(value, 0.0, 1.0)) * cellSize * 0.62;
    return 1.0 - smoothstep(radius - edge, radius + edge, dist);
}

void main(void) {
    vec4 color = texture(uTexture, vTextureCoord);
    if (color.a > 0.0) {
        color.rgb /= color.a;
    }
    // gl_FragCoord counts the pixels of the pass, which runs at the canvas resolution (a share
    // of it while a transition or outro blur is on): the screen is laid out in CSS pixels (cells
    // stay 5 wide whatever the resolution) and only the dot edge is kept at 1.2 pass pixels.
    float density = max(uInputPixel.x / uInputSize.x, 0.0001);
    vec2 cssCoord = gl_FragCoord.xy / density;
    float edge = 1.2 / density;
    float cellSize = 5.0;
    vec3 screened = vec3(
        dotScreen(cssCoord, radians(15.0), color.r, cellSize, edge),
        dotScreen(cssCoord, radians(75.0), color.g, cellSize, edge),
        dotScreen(cssCoord, radians(0.0), color.b, cellSize, edge)
    );
    color.rgb = mix(color.rgb, screened, uAmount);
    color.rgb *= color.a;
    finalColor = color;
}
`,F=`
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform float uAmount;

void main(void) {
    vec4 color = texture(uTexture, vTextureCoord);
    // The filtered container uses a viewport-sized filterArea, so this recovers stable
    // 0..1 viewport coordinates instead of coordinates derived from lyric bounds.
    vec2 screenUv = vTextureCoord * uInputSize.xy / uOutputFrame.zw;
    vec2 centered = screenUv - 0.5;
    centered.x *= uOutputFrame.z / uOutputFrame.w;
    float vignette = clamp(smoothstep(0.52, 1.08, length(centered)) * uAmount * 0.6, 0.0, 1.0);
    finalColor = mix(color, vec4(0.0, 0.0, 0.0, 1.0), vignette);
}
`,I=(e,t,n,r)=>new e.Filter({glProgram:e.GlProgram.from({vertex:a,fragment:n,name:t}),resources:{printUniforms:new e.UniformGroup({uAmount:{value:r,type:`f32`}})},antialias:`on`}),L=(e,t)=>{let n=[];return t.rgbShift>0&&n.push(I(e,`sonnet-print-rgb-shift`,N,t.rgbShift)),t.halftone>0&&n.push(I(e,`sonnet-print-halftone`,P,t.halftone)),t.vignette>0&&n.push(I(e,`sonnet-print-vignette`,F,t.vignette)),n},R={rgbShift:0,halftone:0,vignette:0},z=(e,t,n)=>{if(n)return{glowStrength:0,glowAlpha:0,noise:0,contrast:0,glitchIntensity:0,lensDistortion:0,lensDispersion:0,printEffects:R};let r=t.typographyMotion*p(e),i=t.postProcessEnabled;return{glowStrength:2.8+r*1.8,glowAlpha:Math.min(.62,.28+r*.12),noise:i?t.postProcessGrain*.35:0,contrast:i?t.postProcessContrast*.5:0,glitchIntensity:1,lensDistortion:i?t.postProcessLensDistortion:0,lensDispersion:i?t.postProcessLensDispersion:0,printEffects:i?{rgbShift:t.postProcessRgbShift,halftone:t.postProcessHalftone,vignette:t.postProcessVignette}:R}},B=(e,t)=>{let n=new e.Container,r=[];if(t.glowStrength>0){let i=new e.BlurFilter({strength:t.glowStrength,quality:2,kernelSize:5,resolution:.75});n.filters=[i],n.alpha=t.glowAlpha,n.blendMode=`screen`,r.push(i)}return{layer:n,filters:r}},V=(e,t,n)=>{let r=[];if((t.lensDistortion>0||t.lensDispersion>0)&&r.push(M(e,{distortion:t.lensDistortion,dispersion:t.lensDispersion})),t.noise>0){let i=new e.NoiseFilter({noise:t.noise,seed:n%1e4/1e4,antialias:`on`});r.push(i)}if(t.contrast>0){let n=new e.ColorMatrixFilter;n.contrast(t.contrast,!1),n.antialias=`on`,r.push(n)}let i=L(e,t.printEffects);return i.length>0&&r.push(...i),r},H=(e,t,n,r)=>{let i=V(e,n,r);return i.length>0&&(t.filters=i),i};export{y as _,l as a,c as b,f as c,g as d,p as f,v as g,S as h,z as i,_ as l,O as m,B as n,h as o,k as p,V as r,m as s,H as t,w as u,x as v,A as y};