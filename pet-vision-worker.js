// Dedicated camera inference worker. No frames leave the browser.
const ROOT='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32';
const HAND='https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const OBJECTS='https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite';
const INTEREST=new Set(['dining table','bed','couch','chair','tv','refrigerator','sink','bench','potted plant','person','bottle','cup']);
let hands=null,objects=null,lastObject=-Infinity,initializing=false;
async function init(){
 if(initializing)return;initializing=true;
 try{
  const {FilesetResolver,HandLandmarker,ObjectDetector}=await import(ROOT+'/vision_bundle.mjs');
  const files=await FilesetResolver.forVisionTasks(ROOT+'/wasm');
  try{
   hands=await HandLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:HAND,delegate:'CPU'},canvas:new OffscreenCanvas(1,1),runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.50,minHandPresenceConfidence:.50,minTrackingConfidence:.50});
   postMessage({type:'ready',model:'hands'});
  }catch(e){postMessage({type:'model-error',model:'hands',message:String(e)})}
  try{
   objects=await ObjectDetector.createFromOptions(files,{baseOptions:{modelAssetPath:OBJECTS,delegate:'CPU'},canvas:new OffscreenCanvas(1,1),runningMode:'VIDEO',scoreThreshold:.42,maxResults:7});
   postMessage({type:'ready',model:'objects'});
  }catch(e){postMessage({type:'model-error',model:'objects',message:String(e)})}
 }catch(e){postMessage({type:'fatal',message:String(e)})}
}
self.onmessage=({data:m})=>{
 if(m.type==='init'){init();return}
 if(m.type!=='frame')return;
 const {id,bitmap,now}=m;
 try{
  if(hands){
   let points=null;
   try{points=hands.detectForVideo(bitmap,now).landmarks?.[0]||null}catch{}
   postMessage({type:'hands',id,points});
  }
  if(objects&&now-lastObject>1000){
   lastObject=now;let labels=[];
   try{labels=objects.detectForVideo(bitmap,now).detections.flatMap(o=>{
    const c=o.categories?.[0],b=o.boundingBox;
    return c&&b&&INTEREST.has(c.categoryName)?[{label:c.categoryName,score:c.score,x:b.originX/bitmap.width,y:b.originY/bitmap.height,w:b.width/bitmap.width,h:b.height/bitmap.height}]:[];
   })}catch{}
   postMessage({type:'objects',id,labels});
  }
 }finally{bitmap.close();postMessage({type:'done',id})}
};
