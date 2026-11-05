import {budget} from './protocol.mjs';
const nativeFrame=window.requestAnimationFrame.bind(window),nativeCancel=window.cancelAnimationFrame.bind(window);
const callbacks=new Map();let serial=0,scheduled=0,last=-Infinity,quality='low',active=true,disposed=false;
window.gdFoliaBudget=(nextQuality,nextActive)=>{
 const resized=quality!==nextQuality;quality=nextQuality;active=!!nextActive;
 if(resized)window.dispatchEvent(new Event('resize'));
};
const ratio=()=>budget(quality,innerWidth,innerHeight).pixelRatio;
try{Object.defineProperty(window,'devicePixelRatio',{configurable:true,get:ratio});}catch{}
function pump(time){
 scheduled=0;if(disposed||!callbacks.size)return;
 const interval=active?1000/budget(quality,innerWidth,innerHeight).fps:1000;
 if(time-last<interval-1){scheduled=nativeFrame(pump);return;}last=time;
 const batch=[...callbacks.values()];callbacks.clear();
 for(const callback of batch){try{callback(time);}catch(error){setTimeout(()=>{throw error;},0);}}
 if(callbacks.size&&!scheduled)scheduled=nativeFrame(pump);
}
window.requestAnimationFrame=callback=>{if(disposed)return 0;const id=++serial;callbacks.set(id,callback);if(!scheduled)scheduled=nativeFrame(pump);return id;};
window.cancelAnimationFrame=id=>{callbacks.delete(id);if(!callbacks.size&&scheduled){nativeCancel(scheduled);scheduled=0;}};
window.addEventListener('pagehide',()=>{disposed=true;callbacks.clear();if(scheduled)nativeCancel(scheduled);scheduled=0;},{once:true});
