// On-device camera recordings. No network operations.
const DB='forma-camera-videos',VERSION=1,SESSIONS='sessions',CHUNKS='chunks';
let opening;
function result(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||Error('Falha no armazenamento'))})}
function complete(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Gravação interrompida no armazenamento'));tx.onerror=()=>{}})}
function db(){
 if(opening)return opening;
 opening=new Promise((resolve,reject)=>{
  if(!globalThis.indexedDB){reject(Error('Armazenamento local indisponível'));return}
  const req=indexedDB.open(DB,VERSION);
  req.onupgradeneeded=()=>{
   const d=req.result;
   if(!d.objectStoreNames.contains(SESSIONS))d.createObjectStore(SESSIONS,{keyPath:'id'});
   if(!d.objectStoreNames.contains(CHUNKS)){const store=d.createObjectStore(CHUNKS,{keyPath:['id','seq']});store.createIndex('bySession','id')}
  };
  req.onsuccess=()=>{const d=req.result;d.onversionchange=()=>{d.close();opening=null};resolve(d)};
  req.onerror=()=>reject(req.error||Error('Não foi possível abrir a galeria'));
  req.onblocked=()=>reject(Error('Feche outras abas antigas do site e tente novamente'));
 }).catch(e=>{opening=null;throw e});
 return opening;
}
export const localRecordings={
 async save(meta){const d=await db(),tx=d.transaction(SESSIONS,'readwrite'),done=complete(tx);tx.objectStore(SESSIONS).put(meta);await done},
 async append(meta,seq,blob){const d=await db(),tx=d.transaction([SESSIONS,CHUNKS],'readwrite'),done=complete(tx);tx.objectStore(CHUNKS).put({id:meta.id,seq,blob});tx.objectStore(SESSIONS).put(meta);await done},
 async list(){const d=await db(),tx=d.transaction(SESSIONS,'readonly');return (await result(tx.objectStore(SESSIONS).getAll())).sort((a,b)=>b.startedAt-a.startedAt)},
 async blob(id){
  const d=await db(),tx=d.transaction([SESSIONS,CHUNKS],'readonly');
  const [meta,chunks]=await Promise.all([result(tx.objectStore(SESSIONS).get(id)),result(tx.objectStore(CHUNKS).index('bySession').getAll(IDBKeyRange.only(id)))]);
  if(!meta||!chunks.length)return null;
  chunks.sort((a,b)=>a.seq-b.seq);
  return {meta,blob:new Blob(chunks.map(x=>x.blob),{type:meta.mime||chunks[0].blob.type||'video/webm'})};
 },
 async remove(id){
  const d=await db(),tx=d.transaction([SESSIONS,CHUNKS],'readwrite'),done=complete(tx),store=tx.objectStore(CHUNKS);
  tx.objectStore(SESSIONS).delete(id);
  const cursor=store.index('bySession').openKeyCursor(IDBKeyRange.only(id));
  cursor.onsuccess=()=>{const c=cursor.result;if(c){store.delete(c.primaryKey);c.continue()}};
  await done;
 }
};
export function formatDuration(ms){const t=Math.max(0,Math.floor((Number(ms)||0)/1000)),s=t%60,m=Math.floor(t/60)%60,h=Math.floor(t/3600);return (h?h+':':'')+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')}
const makeId=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
function recorderFor(stream,Recorder){
 const types=['video/webm;codecs=vp8','video/webm','video/mp4'];
 const supported=types.filter(t=>Recorder.isTypeSupported?.(t));
 for(const mimeType of supported){try{return new Recorder(stream,{mimeType,videoBitsPerSecond:1800000})}catch{}}
 try{return new Recorder(stream,{videoBitsPerSecond:1800000})}catch{return new Recorder(stream)}
}
export class CameraRecording{
 constructor({store=localRecordings,Recorder=globalThis.MediaRecorder,onState=()=>{},onError=()=>{},clock=()=>Date.now()}={}){
  this.store=store;this.Recorder=Recorder;this.onState=onState;this.onError=onError;this.clock=clock;this.current=null;
 }
 get active(){return !!this.current}
 async start(stream){
  if(this.current)await this.stop();
  if(!this.Recorder)throw Error('Este navegador não permite gravar a câmera');
  if(!stream?.getVideoTracks?.().length||stream.active===false)throw Error('Câmera inativa');
  const rec=recorderFor(stream,this.Recorder),startedAt=this.clock();
  const meta={id:makeId(),startedAt,updatedAt:startedAt,duration:0,bytes:0,mime:rec.mimeType||'',state:'recording'};
  let resolveDone;const done=new Promise(resolve=>{resolveDone=resolve});
  const c={rec,meta,done,resolveDone,queue:Promise.resolve(),seq:0,started:false,stopping:false,failed:false,finalizing:false};
  this.current=c;
  try{
   await this.store.save(meta);
   if(c.stopping||stream.active===false){await this.store.remove(meta.id);this.resolve(c,null);throw new DOMException('Gravação cancelada','AbortError')}
   rec.ondataavailable=e=>{
    if(!e.data?.size||c.failed)return;
    const seq=c.seq++,blob=e.data,at=this.clock();
    c.queue=c.queue.then(async()=>{
     if(c.failed)return;
     const updated={...c.meta,bytes:c.meta.bytes+blob.size,mime:c.meta.mime||blob.type,updatedAt:at,duration:Math.max(0,at-c.meta.startedAt)};
     try{await this.store.append(updated,seq,blob);c.meta=updated}catch(e){this.fail(c,e)}
    });
   };
   rec.onstop=()=>{c.endedAt??=this.clock();this.finalize(c)};
   rec.onerror=e=>this.fail(c,e.error||Error('O gravador parou inesperadamente'));
   rec.start(1800);c.started=true;
   this.onState('recording',meta);
   return meta;
  }catch(e){
   if(this.current===c&&!c.started){try{await this.store.remove(meta.id)}catch{}this.resolve(c,null)}
   throw e;
  }
 }
 stop(){
  const c=this.current;if(!c)return Promise.resolve(null);
  if(c.stopping)return c.done;
  c.stopping=true;c.endedAt=this.clock();
  if(c.started){
   this.onState('saving',c.meta);
   if(c.rec.state!=='inactive'){try{c.rec.stop()}catch(e){this.fail(c,e);this.finalize(c)}}
   // Some devices end their media track before emitting the final callback.
   else setTimeout(()=>{if(this.current===c&&!c.finalizing)this.finalize(c)},1200);
  }
  return c.done;
 }
 fail(c,error){
  if(c.failed)return;
  c.failed=true;
  this.onError(error);
  if(!c.stopping)this.stop();
  if(c.rec.state==='inactive')setTimeout(()=>{if(this.current===c&&!c.finalizing)this.finalize(c)},1200);
 }
 async finalize(c){
  if(c.finalizing)return;c.finalizing=true;c.stopping=true;
  await c.queue;
  const at=this.clock(),meta={...c.meta,state:c.failed?'interrupted':'complete',updatedAt:at,duration:Math.max(c.meta.duration,(c.endedAt||at)-c.meta.startedAt)};
  try{
   if(meta.bytes){await this.store.save(meta);this.onState(c.failed?'partial':'saved',meta);this.resolve(c,meta)}
   else{await this.store.remove(meta.id);this.onState('empty');this.resolve(c,null)}
  }catch(e){this.onError(e);this.resolve(c,null)}
 }
 resolve(c,value){if(this.current===c)this.current=null;c.resolveDone(value)}
}
