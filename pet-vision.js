// On-device camera analysis. The only network downloads are the library and model weights.
const ROOT='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32';
const HAND='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const OBJECTS='https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite';
const INTEREST=new Set(['dining table','bed','couch','chair','tv','refrigerator','sink','bench','potted plant','person','bottle','cup']);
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
  const hold=kind==='palm'?240:kind==='point'?430:320,repeat=kind==='palm'&&now-this.lastFire>1100;
  const fired=now-this.since>=hold&&now-this.lastFire>700&&(this.fired!==kind||repeat);
  if(fired){this.fired=kind;this.lastFire=now}
  return {kind,fired,x:this.xy.x,y:this.xy.y};
 }
}
export class VisionTracker{
 constructor(){this.hands=null;this.objects=null;this.loading=false;this.error='';this.objectError='';this.lastHand=-Infinity;this.lastObject=-Infinity;this.labels=[];this.handBoxes=[];this.latch=new GestureLatch();}
 async load(){
  if(this.loading||this.hands)return;this.loading=true;this.error='';
  try{
   const {FilesetResolver,HandLandmarker,ObjectDetector}=await import(ROOT+'/vision_bundle.mjs');
   const files=await FilesetResolver.forVisionTasks(ROOT+'/wasm');
   this.hands=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:HAND,delegate:'CPU'},runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.55,minHandPresenceConfidence:.52,minTrackingConfidence:.55});
   try{this.objects=await ObjectDetector.createFromOptions(files,{baseOptions:{modelAssetPath:OBJECTS,delegate:'CPU'},runningMode:'VIDEO',scoreThreshold:.42,maxResults:7})}catch{this.objectError='Reconhecimento de objetos indisponível'}
  }catch{this.error='Rastreamento de gestos indisponível'}finally{this.loading=false}
 }
 reset(){this.latch.reset();this.handBoxes=[];this.labels=[];this.lastHand=-Infinity;this.lastObject=-Infinity;}
 get status(){return this.error||(!this.hands?'Carregando gestos…':'Gestos ativos')}
 process(source,now){
  let gesture=null;
  if(this.hands&&now-this.lastHand>110){
   this.lastHand=now;
   try{
    const result=this.hands.detectForVideo(source,now),points=result.landmarks?.[0]||null;
    if(points){const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.max(0,Math.min(...xs)-.045),y=Math.max(0,Math.min(...ys)-.045);this.handBoxes=[{x,y,w:Math.min(1,Math.max(...xs)+.045)-x,h:Math.min(1,Math.max(...ys)+.045)-y}]}
    else this.handBoxes=[];
    gesture=this.latch.update(points,now)
   }catch{this.handBoxes=[];gesture=this.latch.update(null,now)}
  }
  // Run semantic detection far less often than hand tracking to reduce phone load.
  if(this.objects&&now-this.lastObject>1400){
   this.lastObject=now;
   try{
    const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
    this.labels=this.objects.detectForVideo(source,now).detections.flatMap(o=>{
     const c=o.categories?.[0],b=o.boundingBox;
     if(!c||!b||!INTEREST.has(c.categoryName))return [];
     return [{label:c.categoryName,score:c.score,x:b.originX/w,y:b.originY/h,w:b.width/w,h:b.height/h}];
    });
   }catch{this.labels=[]}
  }
  return gesture;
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
  this.uniform=gl.getUniformLocation(this.program,'camera');this.fbo=gl.createFramebuffer();this.texture=gl.createTexture();this.vao=gl.createVertexArray();this.width=0;this.height=0;
 }
 read(view){
  if(!view?.camera)return null;const gl=this.gl;const tex=this.binding.getCameraImage(view.camera);if(!tex)return null;
  const w=Math.max(1,Math.round(view.camera.width/Math.max(1,Math.max(view.camera.width,view.camera.height)/360))),h=Math.max(1,Math.round(view.camera.height/Math.max(1,Math.max(view.camera.width,view.camera.height)/360)));
  // Three uses cached GL state. Save and restore the XR framebuffer and invalidate the cache after copying.
  const fb=gl.getParameter(gl.FRAMEBUFFER_BINDING),vp=gl.getParameter(gl.VIEWPORT),active=gl.getParameter(gl.ACTIVE_TEXTURE);
  try{
   gl.activeTexture(gl.TEXTURE0);
   if(w!==this.width||h!==this.height){
    this.width=w;this.height=h;this.canvas.width=w;this.canvas.height=h;this.pixels=new Uint8Array(w*h*4);
    gl.bindTexture(gl.TEXTURE_2D,this.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.texture,0);
   }else gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo);
   if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return null;
   gl.viewport(0,0,w,h);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.colorMask(true,true,true,true);
   gl.useProgram(this.program);gl.bindVertexArray(this.vao);gl.bindTexture(gl.TEXTURE_2D,tex);gl.uniform1i(this.uniform,0);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,this.pixels);
   const img=this.ctx.createImageData(w,h);for(let row=0;row<h;row++)img.data.set(this.pixels.subarray((h-1-row)*w*4,(h-row)*w*4),row*w*4);
   this.ctx.putImageData(img,0,0);return this.canvas;
  }finally{
   gl.bindVertexArray(null);gl.bindTexture(gl.TEXTURE_2D,null);gl.useProgram(null);
   this.renderer.resetState();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.viewport(...vp);gl.activeTexture(active);
  }
 }
 dispose(){const gl=this.gl;gl.deleteProgram(this.program);gl.deleteFramebuffer(this.fbo);gl.deleteTexture(this.texture);gl.deleteVertexArray(this.vao)}
}
