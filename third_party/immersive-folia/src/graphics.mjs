/** Capability checks must not retain an extra GPU context beside the actual scene. */
export function probeRenderer(canvas){
 canvas.width=canvas.height=1;
 for(const kind of ['webgl2','webgl']){
  let gl=null;
  try{gl=canvas.getContext(kind);}catch{}
  if(!gl)continue;
  try{gl.getExtension('WEBGL_lose_context')?.loseContext();}catch{}
  return kind==='webgl2'?'webgl2':'webgl1';
 }
 return 'none';
}
