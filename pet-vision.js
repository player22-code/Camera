const d=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,(a.z-b.z)*.75);
const dot=(a,b,c)=>{const x=a.x-b.x,y=a.y-b.y,z=(a.z-b.z)*.75,X=c.x-b.x,Y=c.y-b.y,Z=(c.z-b.z)*.75;return (x*X+y*Y+z*Z)/(Math.hypot(x,y,z)*Math.hypot(X,Y,Z)+1e-8)};
export function classifyHand(p){
 if(!p||p.length<21)return 'none';
 const size=Math.max(d(p[0],p[9]),d(p[5],p[17]),.025);
 const ext=(m,pip,dip,tip)=>dot(p[m],p[pip],p[dip])<-.60&&dot(p[pip],p[dip],p[tip])<-.56&&d(p[tip],p[0])>d(p[pip],p[0])*1.12;
 const fingers=[ext(5,6,7,8),ext(9,10,11,12),ext(13,14,15,16),ext(17,18,19,20)];
 if(d(p[4],p[8])/size<.25)return 'pinch';
 if(fingers.every(Boolean))return 'palm';
 if(fingers[0]&&!fingers[1]&&!fingers[2]&&!fingers[3])return 'point';
 if(fingers[0]&&fingers[1]&&!fingers[2]&&!fingers[3])return 'play';
 return 'none';
}
export class GestureLatch{
 constructor(){this.kind='none';this.since=0;this.lastFire=0;this.fired='none';this.lastSeen=0;this.xy=null}
 reset(){this.kind='none';this.since=0;this.lastFire=0;this.fired='none';this.lastSeen=0;this.xy=null}
 update(points,now){
  const kind=classifyHand(points);
  if(!points||kind==='none'){if(now-this.lastSeen>180){this.kind='none';this.fired='none';this.xy=null}return {kind:'none',fired:false}}
  this.lastSeen=now;
  const q=kind==='palm'?points[9]:kind==='pinch'?{x:(points[4].x+points[8].x)/2,y:(points[4].y+points[8].y)/2}:points[8];
  if(kind!==this.kind){this.kind=kind;this.since=now;this.xy={x:q.x,y:q.y};this.fired='none'}
  else{this.xy.x+=(q.x-this.xy.x)*.44;this.xy.y+=(q.y-this.xy.y)*.44}
  const hold=kind==='palm'?120:kind==='point'?190:140,repeat=kind==='palm'&&now-this.lastFire>1100;
  const fired=now-this.since>=hold&&now-this.lastFire>460&&(this.fired!==kind||repeat);
  if(fired){this.fired=kind;this.lastFire=now}
  return {kind,fired,x:this.xy.x,y:this.xy.y};
 }
}
// One transferable frame at a time: never queue old camera images or run inference on the UI thread.
export class VisionTracker{
 constructor(){this.worker=null;this.hands=false;this.objects=false;this.loading=false;this.error='';this.objectError='';this.labels=[];this.handBoxes=[];this.latch=new GestureLatch();this.pending=null;this.generation=0;this.seq=0;this.lastSubmit=-Infinity}
 load(){
  if(this.worker||this.loading||this.error)return;
  if(typeof Worker==='undefined'||typeof createImageBitmap!=='function'){this.error='Gestos indisponíveis neste navegador';return}
  this.loading=true;
  try{
   const w=this.worker=new Worker(new URL('./pet-vision-worker.js?v=live3',import.meta.url));
   w.onmessage=({data:m})=>this.receive(m);
   w.onerror=()=>this.fail();
   w.postMessage({type:'init'});
  }catch{this.fail()}
 }
 fail(){this.worker?.terminate();this.worker=null;this.hands=this.objects=this.loading=false;this.pending=null;this.handBoxes=[];this.error='Gestos indisponíveis neste navegador'}
 stop(){this.generation++;this.worker?.terminate();this.worker=null;this.hands=this.objects=this.loading=false;this.pending=null;this.error=this.objectError='';this.reset()}
 reset(){this.generation++;this.latch.reset();this.handBoxes=[];this.labels=[];this.lastSubmit=-Infinity}
 get status(){return this.error||(!this.hands?'Carregando gestos…':'Gestos ativos')}
 canAccept(now){return !!this.worker&&(this.hands||this.objects)&&!this.pending&&now-this.lastSubmit>=46}
 receive(m){
  if(m.type==='ready'){this[m.model]=true;if(m.model==='hands')this.loading=false;return}
  if(m.type==='fatal'){this.fail();return}
  if(m.type==='model-error'){if(m.model==='hands'){this.loading=false;this.error='Rastreamento de gestos indisponível'}else this.objectError='Reconhecimento de objetos indisponível';return}
  const p=this.pending;if(!p||p.id!==m.id)return;
  if(m.type==='done'){this.pending=null;return}
  if(p.generation!==this.generation)return;
  if(m.type==='hands'){
   // Don't move the cursor using a frame that is already stale.
   if(performance.now()-p.now>420){this.handBoxes=[];return}
   const points=m.points;
   if(points){const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.max(0,Math.min(...xs)-.045),y=Math.max(0,Math.min(...ys)-.045);this.handBoxes=[{x,y,w:Math.min(1,Math.max(...xs)+.045)-x,h:Math.min(1,Math.max(...ys)+.045)-y}]}
   else this.handBoxes=[];
   p.onResult(this.latch.update(points,p.now),p.meta,false);
  }else if(m.type==='objects'&&performance.now()-p.now<1800){this.labels=m.labels;p.onResult(null,p.meta,true)}
 }
 process(source,now,onResult){
  if(!this.canAccept(now))return false;
  const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
  if(!w||!h)return false;
  const scale=Math.min(1,352/Math.max(w,h));
  const p=this.pending={id:++this.seq,generation:this.generation,now,meta:{width:w,height:h},onResult};
  this.lastSubmit=now;
  createImageBitmap(source,{resizeWidth:Math.max(1,Math.round(w*scale)),resizeHeight:Math.max(1,Math.round(h*scale)),resizeQuality:'low'}).then(bitmap=>{
   if(this.pending!==p||p.generation!==this.generation||!this.worker){bitmap.close();if(this.pending===p)this.pending=null;return}
   try{this.worker.postMessage({type:'frame',id:p.id,now,bitmap},[bitmap])}catch{bitmap.close();this.fail()}
  }).catch(()=>{if(this.pending===p)this.pending=null});
  return true
 }
}
// WebXR camera textures are opaque and remain owned by the browser. Copy to a small private
// framebuffer, flip WebGL's bottom-up rows, and run the same local detector on the canvas.
export class XRCameraReader{
 constructor(renderer,session){
  this.renderer=renderer;this.gl=renderer.getContext();
  if(typeof XRWebGLBinding==='undefined'||typeof this.gl.createVertexArray!=='function')throw Error('Raw camera API unavailable');
  this.binding=new XRWebGLBinding(session,this.gl);this.canvas=document.createElement('canvas');this.ctx=this.canvas.getContext('2d',{willReadFrequently:true});
  const gl=this.gl;
  const shader=(type,src)=>{let s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('Camera shader unavailable')}return s};
  const vs=shader(gl.VERTEX_SHADER,'#version 300 es\nprecision highp float;out vec2 uv;void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));uv=p;gl_Position=vec4(p*2.0-1.0,0.0,1.0);}');
  const fs=shader(gl.FRAGMENT_SHADER,'#version 300 es\nprecision mediump float;in vec2 uv;uniform sampler2D camera;out vec4 frag;void main(){frag=vec4(texture(camera,uv).rgb,1.0);}');
  this.program=gl.createProgram();gl.attachShader(this.program,vs);gl.attachShader(this.program,fs);gl.linkProgram(this.program);gl.deleteShader(vs);gl.deleteShader(fs);
  if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error('Camera shader unavailable');
  this.uniform=gl.getUniformLocation(this.program,'camera');this.fbo=gl.createFramebuffer();this.texture=gl.createTexture();this.vao=gl.createVertexArray();this.width=0;this.height=0;this.pbo=gl.createBuffer();this.fence=null;this.pending=null;if(!this.pbo||!gl.fenceSync||!gl.getBufferSubData)throw Error("Asynchronous camera unavailable");
 }
 poll(){
  if(!this.fence)return null;const gl=this.gl,status=gl.clientWaitSync(this.fence,0,0);
  if(status===gl.TIMEOUT_EXPIRED)return null;
  gl.deleteSync(this.fence);this.fence=null;
  const pending=this.pending;this.pending=null;
  if(status===gl.WAIT_FAILED)throw Error('Camera transfer failed');
  const previous=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
  try{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.pbo);gl.getBufferSubData(gl.PIXEL_PACK_BUFFER,0,this.pixels)}finally{gl.bindBuffer(gl.PIXEL_PACK_BUFFER,previous)}
  const {width:w,height:h}=this;
  for(let row=0;row<h;row++)this.img.data.set(this.pixels.subarray((h-1-row)*w*4,(h-row)*w*4),row*w*4);
  this.ctx.putImageData(this.img,0,0);
  return {source:this.canvas,...pending};
 }
 submit(view,snap,now){
  if(this.fence)return false;
  if(!view?.camera)return null;const gl=this.gl;const tex=this.binding.getCameraImage(view.camera);if(!tex)return null;
  const w=Math.max(1,Math.round(view.camera.width/Math.max(1,Math.max(view.camera.width,view.camera.height)/352))),h=Math.max(1,Math.round(view.camera.height/Math.max(1,Math.max(view.camera.width,view.camera.height)/352)));
  // Three uses cached GL state. Save and restore the XR framebuffer and invalidate the cache after copying.
  const fb=gl.getParameter(gl.FRAMEBUFFER_BINDING),vp=gl.getParameter(gl.VIEWPORT),active=gl.getParameter(gl.ACTIVE_TEXTURE),pack=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);
  try{
   gl.activeTexture(gl.TEXTURE0);
   if(w!==this.width||h!==this.height){
    this.width=w;this.height=h;this.canvas.width=w;this.canvas.height=h;this.pixels=new Uint8Array(w*h*4);this.img=this.ctx.createImageData(w,h);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.pbo);gl.bufferData(gl.PIXEL_PACK_BUFFER,w*h*4,gl.STREAM_READ);
    gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.texture,0);
   }else gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return null;
   gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.colorMask(true,true,true,true);
   gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(this.uniform,0);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,this.pbo);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,0);
   this.fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
   if(!this.fence)throw Error('Camera transfer unavailable');
   this.pending={snap,now};gl.flush();return true;
  }finally{
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);gl.useProgram(null);
   this.renderer.resetState();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(...vp);gl.activeTexture(active);
  }
 }
 dispose(){const gl=this.gl;if(this.fence)gl.deleteSync(this.fence);gl.deleteBuffer(this.pbo);gl.deleteProgram(this.program);gl.deleteFramebuffer(this.fbo);gl.deleteTexture(this.texture);gl.deleteVertexArray(this.vao)}
}
