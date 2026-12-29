import * as THREE from 'three';
import {makeDragon} from './dragon.js?v=live3';
import {SpatialMap,sampleDepth,friendlyLabel} from './pet-spatial.js?v=live3';
import {VisionTracker,XRCameraReader} from './pet-vision.js?v=fluid4';

const $=id=>document.getElementById(id);
const el=Object.fromEntries(['stage','render','video','overlay','modeTag','modeLabel','activity','hint','placement','place','exitAR','actions','arTools','reposition','exitAR2','startAR','startCamera','reset','notice','hungerBar','energyBar','bondBar','hungerValue','energyValue','bondValue','petMood','resetPet','scanTag','scanStatus','scanDetails','visionStatus','recognized','gestureStatus','handCursor','scanProfile','frameStatus'].map(k=>[k,$(k)]));
const buttons=[...document.querySelectorAll('[data-action]')];
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const scene=new THREE.Scene();
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:false,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.setClearColor(0x0b1116,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(.52);
el.render.appendChild(renderer.domElement);
const camera=new THREE.PerspectiveCamera(42,1,.025,35);
const ambient=new THREE.HemisphereLight(0xe6eee2,0x85715d,2.05);scene.add(ambient);
const key=new THREE.DirectionalLight(0xffead1,3.15);key.position.set(-2,4,2);scene.add(key);
const fill=new THREE.DirectionalLight(0x9ccfd1,1.15);fill.position.set(2,1,-1.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xfff1d8,.85);rim.position.set(.5,2,-2);scene.add(rim);
const dragon=makeDragon(),pet=dragon.object;pet.scale.setScalar(.72);scene.add(pet);
function shadowTexture(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,5,64,64,63);g.addColorStop(0,'rgba(0,0,0,.76)');g.addColorStop(.42,'rgba(0,0,0,.57)');g.addColorStop(.78,'rgba(0,0,0,.16)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}
const shadowTex=shadowTexture();
function shadow(w,h,opacity){const s=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,opacity,depthWrite:false,toneMapped:false}));s.rotation.x=-Math.PI/2;s.renderOrder=-1;return s}
const shadowRoot=new THREE.Group(),petShadow=shadow(.48,.79,.70);petShadow.position.z=-.1;shadowRoot.add(petShadow);
for(const x of [-.115,.115])for(const z of [-.15,.135]){const o=shadow(.145,.145,.53);o.position.set(x,.002,z);shadowRoot.add(o)}
shadowRoot.scale.setScalar(.72);scene.add(shadowRoot);
// Preview environment only. Never rendered over a real camera/AR floor.
const previewGround=new THREE.Mesh(new THREE.CircleGeometry(5,72),new THREE.MeshStandardMaterial({color:0x2c3430,roughness:.91,metalness:.03,transparent:true,opacity:.85}));previewGround.rotation.x=-Math.PI/2;previewGround.position.y=-.01;scene.add(previewGround);
const platform=new THREE.Mesh(new THREE.CylinderGeometry(.75,.77,.025,80),new THREE.MeshStandardMaterial({color:0x39443e,roughness:.77}));platform.position.y=-.017;scene.add(platform);
const ringMaterial=new THREE.MeshBasicMaterial({color:0xb5ffdc,transparent:true,opacity:.88,side:THREE.DoubleSide});const ring=new THREE.Mesh(new THREE.RingGeometry(.073,.080,48),ringMaterial);ring.rotation.x=-Math.PI/2;
const dot=new THREE.Mesh(new THREE.CircleGeometry(.009,24),ringMaterial);dot.rotation.x=-Math.PI/2;dot.position.y=.001;const reticle=new THREE.Group();reticle.matrixAutoUpdate=false;reticle.add(ring,dot);reticle.visible=false;scene.add(reticle);

// Objects have contact shadows and occupy real scene positions.
const bowl=new THREE.Group();const bowlMat=new THREE.MeshStandardMaterial({color:0x716251,roughness:.82,metalness:.05,side:THREE.DoubleSide});
const bowlProfile=[[.02,0],[.066,0],[.084,.014],[.088,.034],[.083,.038],[.075,.025],[.059,.011],[.01,.01]].map(p=>new THREE.Vector2(...p));
bowl.add(new THREE.Mesh(new THREE.LatheGeometry(bowlProfile,32),bowlMat));
const morsels=new THREE.Group(),foodMat=new THREE.MeshStandardMaterial({color:0x805238,roughness:.87});
for(let i=0;i<9;i++){const f=new THREE.Mesh(new THREE.IcosahedronGeometry(.012,1),foodMat);const a=i*2.399,r=.013+.034*Math.sqrt(i/9);f.position.set(Math.cos(a)*r,.024+(.006*(i%2)),Math.sin(a)*r);f.scale.set(1.15,.72,.9);f.rotation.set(i*.5,i*.37,i*.21);morsels.add(f)}
bowl.add(morsels);const bowlShadow=shadow(.23,.23,.7);bowlShadow.position.y=.001;bowl.add(bowlShadow);bowl.visible=false;scene.add(bowl);
const ball=new THREE.Mesh(new THREE.SphereGeometry(.038,24,18),new THREE.MeshStandardMaterial({color:0xba7049,roughness:.54,metalness:.02}));
const seamMat=new THREE.MeshStandardMaterial({color:0x432f28,roughness:.6});
for(const rotation of [0,Math.PI/2]){const seam=new THREE.Mesh(new THREE.TorusGeometry(.0375,.0017,6,36),seamMat);seam.rotation.y=rotation;ball.add(seam)}
scene.add(ball);ball.visible=false;const ballShadow=shadow(.115,.115,.66);ballShadow.visible=false;scene.add(ballShadow);

let mode='preview',session=null,hitSource=null,lightProbe=null,lastHit=null,placed=true,cameraStream=null,busy=false,arSupported=false;
let floorY=0,center=V(),orbit=.66,zoom=1,behavior='idle',target=null,eventTime=0,move=0,turn=0,simTime=0,lastTime=0,moodTime=0,statsTimer=0;
let backHome=V(),ballFrom=V(),ballTo=V(),ballPhase=0,ballCarried=false,appAlive=true;
const world=new SpatialMap(),vision=new VisionTracker();
const profiles={
 fluid:{label:'Fluido',planes:true,depth:false,gestures:false,scale:.52,peripheral:2},
 compat:{label:'Compatibilidade',planes:false,depth:false,gestures:false,scale:.46,peripheral:1},
 depth:{label:'Detalhado',planes:true,depth:true,gestures:false,scale:.55,peripheral:2},
 gesture:{label:'Interativo',planes:true,depth:false,gestures:true,scale:.52,peripheral:2}
};
let profile=profiles.fluid,profileKey='fluid',xrReady=false,xrStage='Preparando',xrLastWall=0,xrStartWall=0,xrWatchdog=null,xrViewer=null,rayRequestPending=false,nextRayAt=Infinity,slowMode=false,slowFrames=0,healthyFrames=0,frameMean=16.7,lastXRTime=0,lastFrameLabel='',lastFrameLabelAt=-Infinity,depthSupported=false;
let priorInterrupted=false,markerCleared=false;
const marker='forma-pet-ar-start-v4';
try{const old=JSON.parse(localStorage.getItem(marker)||'null');if(old&&Date.now()-old.at<86400000){priorInterrupted=true;el.scanProfile.value='compat'}}catch{}
function markStart(){markerCleared=false;try{localStorage.setItem(marker,JSON.stringify({at:Date.now(),profile:profileKey}))}catch{}}
function clearMarker(){if(markerCleared)return;markerCleared=true;try{localStorage.removeItem(marker)}catch{}}
const modelMats=new Map(),fastMats=new Map();
pet.traverse(o=>{if(!o.isMesh||Array.isArray(o.material))return;const m=o.material;modelMats.set(o,m);if(!fastMats.has(m))fastMats.set(m,new THREE.MeshLambertMaterial({color:m.color,map:m.map||null,side:m.side,transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite}));});
function useFastModel(on){for(const [mesh,mat] of modelMats)mesh.material=on?fastMats.get(mat):mat;for(let i=1;i<shadowRoot.children.length;i++)shadowRoot.children[i].visible=!on;fill.visible=rim.visible=!on}
function setText(node,value){if(node.textContent!==value)node.textContent=value}

let scanSources=[],planeMeshes=new Map(),cameraReader=null,rawFailed=false,rawSeen=false,lastRaw=-Infinity,lastScan=-Infinity,lastPlanes=-Infinity,lastUI=-Infinity,lastVision=-Infinity,lastAuto=0,stableStart=0,stableHit=null,route=null,routeGoal=null,routeAt=-Infinity,jump=null,jumpAfter=null,lastGesture=null,viewSnapshot=null;
let realTracking=false,arStartTime=0,lastDepthMesh=-Infinity,scanRay=0,scanClock=0,planeCursor=0,lastPlacementTry=-Infinity;const planeRecords=new Map();
const occMaterial=new THREE.MeshBasicMaterial({colorWrite:false,depthWrite:true,side:THREE.DoubleSide});
const depthOccluder=new THREE.Mesh(new THREE.BufferGeometry(),occMaterial);depthOccluder.renderOrder=-9;depthOccluder.visible=false;scene.add(depthOccluder);
const depthBuffer=new THREE.BufferAttribute(new Float32Array(27*20*18),3).setUsage(THREE.DynamicDrawUsage);
depthOccluder.geometry.setAttribute('position',depthBuffer);depthOccluder.geometry.setDrawRange(0,0);depthOccluder.frustumCulled=false;
function updateDepthMesh(points){
 const n=Math.min(points.length,depthBuffer.array.length);
 if(n){depthBuffer.array.set(points.subarray?points.subarray(0,n):points.slice(0,n));depthBuffer.needsUpdate=true;depthOccluder.geometry.setDrawRange(0,n/3);depthOccluder.visible=true;lastDepthMesh=scanClock}
 else{depthOccluder.visible=false;depthOccluder.geometry.setDrawRange(0,0)}
}
function clearMap(){world.clear();updateDepthMesh([]);for(const mesh of planeMeshes.values()){scene.remove(mesh);mesh.geometry.dispose()}planeMeshes.clear();planeRecords.clear();planeCursor=0;lastPlacementTry=-Infinity;scanSources.forEach(source=>{try{source.cancel()}catch{}});scanSources=[];if(cameraReader){try{cameraReader.dispose()}catch{}cameraReader=null}rawFailed=false;rawSeen=false;scanRay=0;lastDepthMesh=-Infinity;viewSnapshot=null;lastRaw=lastScan=lastPlanes=lastVision=-Infinity;vision.stop();lastGesture=null;realTracking=false;stableHit=null;stableStart=0;el.handCursor.hidden=true}
function clearRoute(){route=null;routeGoal=null;routeAt=-Infinity;jumpAfter=null}
function updateReadouts(time){
 if(time-lastUI<1)return;lastUI=time;
 const m=world.summary(),isAR=mode==='ar',isCam=mode==='simple';
 el.scanTag.hidden=!isAR;
 el.scanTag.textContent=m.depth?'Mapa de profundidade':m.planes?'Planos detectados':m.hits?'Mapeando contatos':'Escaneando…';
 el.scanStatus.textContent=isAR?(m.depth?'Mapa de profundidade':m.planes?'Mapa de superfícies':m.hits?'Mapa parcial por hit-test':'Buscando superfícies…'):isCam?'Sem geometria espacial':'Aguardando câmera';
 el.scanDetails.textContent=isAR?(m.horizontal+' planos horizontais · '+m.vertical+' verticais · '+m.surveyed+' células de suporte'+(m.inferred.length?' · associação visual: '+m.inferred.join(', '):'')):isCam?'A imagem é analisada, mas não fornece distâncias reais.':'O mapa é construído ao caminhar a câmera pelo ambiente.';
 el.visionStatus.textContent=isAR?(!profile.gestures?'Gestos desligados neste modo':slowMode?'Gestos pausados para manter a RA fluida':rawFailed?'Câmera da RA sem acesso a pixels':!rawSeen?'Aguardando acesso à imagem da RA':vision.status):isCam?vision.status:'Gestos disponíveis quando a câmera inicia';
 const detected=[...new Set([...m.labels,...vision.labels.map(x=>friendlyLabel(x.label)||({'potted plant':'planta','person':'pessoa','bottle':'garrafa','cup':'copo'}[x.label]||x.label))])];
 el.recognized.textContent=detected.length?detected.join(' · '):'Ainda sem identificação';
 if(isAR&&placed&&!realTracking)el.gestureStatus.textContent='Rastreamento espacial pausado';
 else if(isAR&&(!profile.gestures||slowMode))el.gestureStatus.textContent='Toque para interagir · mapa ativo';
 else if(isAR&&!rawSeen)el.gestureStatus.textContent=rawFailed?'Toque como alternativa; sem acesso aos gestos':'Aguardando dados da câmera';
 else if((isAR||isCam)&&!vision.hands)el.gestureStatus.textContent=vision.status;
 else if((isAR||isCam)&&(!lastGesture||simTime-lastGesture.at>.6)){el.gestureStatus.textContent='Mostre a mão na câmera';el.handCursor.hidden=true;}
 if(mode==='preview')el.gestureStatus.textContent='Vida própria · toque para carinho';
}
const raycaster=new THREE.Raycaster(),cursor=new THREE.Vector2(),groundPlane=new THREE.Plane(V(0,1,0),0);
const defaultStats=()=>({hunger:78,energy:88,bond:30});
let stats=defaultStats();
try{const saved=JSON.parse(localStorage.getItem('forma-pet-v1')||'null');if(saved)for(const k of Object.keys(stats))if(Number.isFinite(saved[k]))stats[k]=clamp(saved[k],0,100)}catch{}
function persist(){try{localStorage.setItem('forma-pet-v1',JSON.stringify(stats))}catch{}}
function statUI(){for(const k of ['hunger','energy','bond']){const n=Math.round(stats[k]);el[k+'Value'].textContent=n+'%';el[k+'Bar'].setAttribute('aria-valuenow',n);el[k+'Bar'].firstElementChild.style.width=n+'%'}el.petMood.textContent=stats.hunger<28?'Ele está com fome. Ofereça um pouco de comida.':stats.energy<25?'Ele está cansado. Deixe-o descansar.':stats.bond>75?'Ele está muito à vontade com você.':'Faça carinho ou ofereça comida para ganhar a confiança dele.'}
function addStat(k,n){stats[k]=clamp(stats[k]+n,0,100);statUI();persist()}
function notice(t,err=false){el.notice.textContent=t;el.notice.classList.toggle('error',err)}
function hint(t){if(el.hint.textContent!==t)el.hint.textContent=t}
const messages={idle:'Curioso',walk:'Explorando',sniff:'Farejando o ambiente',jump:'Saltando',watch:'Observando',pet:'Gostando do carinho',feedwalk:'Farejando a comida',eat:'Comendo',throw:'De olho na bola',fetch:'Correndo atrás da bola',pickup:'Pegando a bola',return:'Trazendo a bola',follow:'Seguindo você',sleep:'Descansando'};
function setBehavior(next){behavior=next;eventTime=simTime;if(next==='idle')lastAuto=simTime+1.5+Math.random()*2;el.activity.textContent=messages[next]||'Curioso';for(const b of buttons)b.setAttribute('aria-pressed',String((b.dataset.action==='follow'&&next==='follow')||(b.dataset.action==='sleep'&&next==='sleep')))}
function clearProps(){bowl.visible=false;ball.visible=false;ballShadow.visible=false;ballCarried=false;morsels.visible=true;}
function cancelActivity(){clearProps();target=null;jump=null;clearRoute();setBehavior('idle')}
function modeUI(){
 const isAR=mode==='ar',isCam=mode==='simple';
 el.modeTag.dataset.mode=mode;
 el.modeLabel.textContent=isAR?'RA · '+profile.label:isCam?'Câmera simples':'Prévia 3D';
 el.stage.classList.toggle('camera-on',isCam);el.video.hidden=!isCam;
 previewGround.visible=mode==='preview';platform.visible=mode==='preview';
 el.placement.hidden=!isAR||placed;el.arTools.hidden=!isAR||!placed;
 el.actions.hidden=true;pet.visible=placed;shadowRoot.visible=placed;el.scanTag.hidden=!isAR;el.handCursor.hidden=true;
 el.scanProfile.disabled=busy||isAR;el.frameStatus.hidden=!isAR;el.startAR.disabled=busy||!arSupported||isAR;el.startCamera.disabled=busy||isCam||isAR;el.reset.hidden=mode==='preview';
 el.reset.disabled=busy;el.place.disabled=!lastHit||placed;reticle.visible=isAR&&!placed&&!!lastHit;
 if(mode==='preview')hint('Draco explora por conta própria. Arraste para girar a vista ou toque nele.');
 if(mode==='simple')hint('Mostre a mão: palma para carinho, pinça para petisco, indicador para chamar.');
 if(isAR)hint(placed?'Explore o ambiente com a câmera. Draco usa apenas as áreas mapeadas.':'Mova a câmera pelo chão, laterais e superfícies elevadas.');
}
function resize(){
 if(renderer.xr.isPresenting)return;
 const w=Math.max(1,el.render.clientWidth),h=Math.max(1,el.render.clientHeight);
 renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();viewCamera();
}
function viewCamera(){
 if(mode==='ar')return;
 const narrow=camera.aspect<.9;
 if(mode==='simple'){
  camera.position.set(0,.82,1.5);camera.lookAt(0,.12,-.08);
 }else{
  const d=(narrow?1.92:1.57)*zoom;
  camera.position.set(Math.sin(orbit)*d,.75*zoom,Math.cos(orbit)*d);camera.lookAt(0,.17,-.04);
 }
 camera.updateMatrixWorld();
}
new ResizeObserver(resize).observe(el.render);
function resetPosition(){
 floorY=0;center.set(0,0,0);pet.position.set(0,0,0);pet.rotation.set(0,0,0);placed=true;lastHit=null;reticle.visible=false;cancelActivity();
}
function stopCamera(){if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null}el.video.pause();el.video.srcObject=null;}
function preview(reason=''){
 useFastModel(false);stopCamera();clearMap();mode='preview';lastHit=null;resetPosition();restoreLights();modeUI();resize();
 notice(reason||(arSupported?'RA espacial disponível. Posicione o dragão em uma superfície com a câmera traseira.':'RA espacial indisponível neste navegador. Experimente o modo de gestos na câmera ou abra em um navegador compatível com WebXR.'),false);
}
async function checkAR(){
 try{arSupported=!!(navigator.xr&&await navigator.xr.isSessionSupported('immersive-ar'))}catch{arSupported=false}
 el.startAR.textContent=arSupported?'Escanear ambiente':'RA espacial indisponível';
 modeUI();if(mode==='preview')notice(priorInterrupted&&arSupported?'A última inicialização foi interrompida. Compatibilidade selecionada para tentar a RA sem recursos pesados.':arSupported?'RA espacial disponível. Posicione o dragão em uma superfície com a câmera traseira.':'O navegador não informa suporte à RA espacial. Você pode testar os gestos na câmera; em celulares compatíveis, tente abrir no Chrome.');
}
async function startCamera(){
 if(busy||session)return;
 if(!navigator.mediaDevices?.getUserMedia){notice('Este navegador não permite acesso à câmera. Abra a página por HTTPS.',true);return}
 busy=true;modeUI();notice('Solicitando a câmera traseira…');
 try{
  const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}});
  if(!appAlive||document.hidden){s.getTracks().forEach(t=>t.stop());return}
  stopCamera();cameraStream=s;el.video.srcObject=s;mode='simple';vision.reset();vision.load();resetPosition();modeUI();resize();await el.video.play().catch(()=>{});
  for(const track of s.getVideoTracks())track.addEventListener('ended',()=>{if(cameraStream===s)preview('A câmera foi interrompida.')},{once:true});
  const facing=s.getVideoTracks()[0]?.getSettings()?.facingMode;
  notice(facing==='user'?'O dispositivo disponibilizou a câmera frontal. Este modo não tem rastreamento espacial.':'Câmera ativa, sem rastreamento espacial: o dragão acompanha o enquadramento e não fica ancorado no piso real.');
 }catch(e){preview();notice(e?.name==='NotAllowedError'?'Permissão de câmera negada. Autorize a câmera no navegador.':'Não foi possível acessar a câmera. Feche outros aplicativos que a estejam usando.',true)}
 finally{busy=false;modeUI()}
}
function restoreLights(){ambient.intensity=2.05;key.intensity=3.15;key.color.set(0xffead1);key.position.set(-2,4,2);fill.intensity=1.15;rim.intensity=.85}
function watchXR(s){
 clearInterval(xrWatchdog);xrWatchdog=setInterval(()=>{
  if(session!==s)return;
  const age=performance.now()-xrLastWall;
  if(age>2500){
   // A native XR stall can leave the DOM responsive even while the XR callback stops.
   setText(el.frameStatus,xrReady?'RA sem quadros · use Sair':'Abrindo RA · '+xrStage);
   if(age>6000&&xrReady){hint('A câmera de RA deixou de enviar quadros. Saia e tente Compatibilidade.');el.scanProfile.value='compat'}
   if(!xrReady&&performance.now()-xrStartWall>12000){hint('A inicialização demorou demais. Saia e tente Compatibilidade.');el.scanProfile.value='compat'}
  }
 },1000)
}
function sessionFeature(s,name){return !s.enabledFeatures||Array.from(s.enabledFeatures).includes(name)}
async function requestARSession(options){
 let expired=false,timer;
 const request=navigator.xr.requestSession('immersive-ar',options);
 request.then(s=>{if(expired)s.end().catch(()=>{})},()=>{});
 try{return await Promise.race([request,new Promise((_,reject)=>{timer=setTimeout(()=>{expired=true;reject(Error('XR startup timeout'))},16000)})])}finally{clearTimeout(timer)}
}
function slowDown(){
 if(slowMode)return;slowMode=true;
 if(cameraReader){try{cameraReader.dispose()}catch{}cameraReader=null}
 vision.stop();depthSupported=false;depthOccluder.visible=false;for(const mesh of planeMeshes.values())mesh.visible=false;
 while(scanSources.length>1){try{scanSources.pop().cancel()}catch{}}
 setText(el.frameStatus,'RA · economia automática');
 hint('Reduzindo tarefas pesadas para manter a câmera e o mapa ativos.')
}
function addPeripheral(s,now){
 if(!xrViewer||!profile.peripheral||slowMode||rayRequestPending||scanSources.length>=profile.peripheral||healthyFrames<18||now<nextRayAt||typeof XRRay==='undefined'||typeof DOMPoint==='undefined')return;
 rayRequestPending=true;nextRayAt=now+650;
 const offsets=[[-.36,-.32],[.36,-.32]];
 const [x,y]=offsets[scanSources.length];
 try{
  s.requestHitTestSource({space:xrViewer,offsetRay:new XRRay(new DOMPoint(0,0,0,1),new DOMPoint(x,y,-1,0))}).then(source=>{
   if(session===s&&source&&!slowMode)scanSources.push(source);else try{source?.cancel()}catch{}
  }).catch(()=>{nextRayAt=Infinity}).finally(()=>{if(session===s)rayRequestPending=false})
 }catch{rayRequestPending=false;nextRayAt=Infinity}
}
async function startAR(){
 if(busy||session||!arSupported)return;
 busy=true;stopCamera();vision.stop();
 profileKey=Object.hasOwn(profiles,el.scanProfile.value)?el.scanProfile.value:'fluid';profile=profiles[profileKey];
 modeUI();notice('Abrindo realidade aumentada no modo '+profile.label+'…');markStart();
 let s;
 try{
  // Isolate native features instead of starting depth, raw camera, ML and light estimation simultaneously.
  const optionalFeatures=[];
  if(profile.planes)optionalFeatures.push('plane-detection');
  if(profile.depth)optionalFeatures.push('depth-sensing');
  if(profile.gestures)optionalFeatures.push('camera-access');
  const options={requiredFeatures:['hit-test','dom-overlay'],optionalFeatures,domOverlay:{root:el.overlay}};
  if(profile.depth)options.depthSensing={usagePreference:['cpu-optimized'],dataFormatPreference:['luminance-alpha','float32']};
  s=await requestARSession(options);
  if(!appAlive){await s.end();clearMarker();return}
  clearMap();arStartTime=performance.now()/1000;session=s;mode='ar';placed=false;lastHit=null;cancelActivity();restoreLights();useFastModel(true);
  xrReady=false;xrStage='renderização';xrStartWall=xrLastWall=performance.now();lastXRTime=0;frameMean=16.7;slowFrames=healthyFrames=0;slowMode=false;lastFrameLabel='';lastFrameLabelAt=-Infinity;xrViewer=null;rayRequestPending=false;nextRayAt=Infinity;depthSupported=profile.depth&&sessionFeature(s,'depth-sensing');
  s.addEventListener('end',()=>endAR(s),{once:true});
  s.addEventListener('select',onXRSelect);
  modeUI();setText(el.frameStatus,'Abrindo RA…');watchXR(s);
  renderer.xr.setFramebufferScaleFactor(profile.scale);
  await renderer.xr.setSession(s);
  if(session!==s)return;
  try{renderer.xr.setFoveation?.(1)}catch{}
  xrStage='rastreamento';
  xrViewer=await s.requestReferenceSpace('viewer');
  if(session!==s)return;
  const source=await s.requestHitTestSource({space:xrViewer});
  if(session!==s){try{source?.cancel()}catch{}return}
  if(!source)throw Error('Hit test unavailable');hitSource=source;
  xrReady=true;nextRayAt=performance.now()+700;
  // No raw camera readback or AI in the default scan. Interactive is opt-in and starts only after stable frames.
  hint('Mova a câmera pelo chão, móveis e laterais. Draco aparece quando houver uma superfície detectada.');
  notice('RA '+profile.label+' ativa. O mapa usa dados espaciais reais.');
 }catch(e){
  if(s)try{await s.end()}catch{}
  clearMarker();el.scanProfile.value='compat';
  if(session===s)endAR(s);else if(!session)preview();
  notice('Não foi possível iniciar a RA. Compatibilidade foi selecionada; tente novamente. Se persistir, verifique o serviço Google Play para RA e as permissões.',true);
 }finally{busy=false;modeUI()}
}
function endAR(s){
 if(session!==s)return;
 clearInterval(xrWatchdog);xrWatchdog=null;xrReady=false;xrViewer=null;rawFailed=false;depthSupported=false;clearMarker();
 try{hitSource?.cancel()}catch{}hitSource=null;session=null;lightProbe=null;lastHit=null;reticle.visible=false;
 placed=true;busy=false;preview('Sessão de RA encerrada. Posicione novamente na próxima sessão.');
 // Renderer releases XR state on the session's end event.
 requestAnimationFrame(resize);
}
async function exitAR(){
 if(!session)return;
 try{await session.end()}catch{notice('Não foi possível encerrar a sessão. Use o botão Voltar do navegador.',true)}
}
function reposition(){
 if(mode!=='ar')return;
 cancelActivity();placed=false;lastHit=null;modeUI();hint('Aponte para uma nova superfície horizontal.');
}
function viewerPosition(){
 if(mode==='ar'&&renderer.xr.isPresenting){const cam=renderer.xr.getCamera();return cam.getWorldPosition(V())}
 return camera.getWorldPosition(V());
}
function facePoint(p,alpha=1){
 const dx=p.x-pet.position.x,dz=p.z-pet.position.z;if(Math.hypot(dx,dz)<.005)return 0;
 const goal=Math.atan2(dx,dz),delta=Math.atan2(Math.sin(goal-pet.rotation.y),Math.cos(goal-pet.rotation.y));
 pet.rotation.y+=delta*alpha;return clamp(delta,-1,1)
}
function placePet(){
 world.beginFrame();
 if(mode!=='ar'||placed||!lastHit)return;
 let p=lastHit.clone();
 if(!world.stand(p)){
  const nearby=world.candidates(p,.34).filter(a=>Math.abs(a.y-p.y)<.075).sort((a,b)=>a.distanceTo(p)-b.distanceTo(p))[0];
  if(!nearby){if(world.support(p.x,p.z,p.y)===null){hint('Aguardando um ponto de apoio verificado.');return}}
  else p=nearby;
 }
 floorY=p.y;center.copy(p);pet.position.copy(p);pet.rotation.set(0,0,0);facePoint(viewerPosition());placed=true;lastHit=null;reticle.visible=false;setBehavior('idle');modeUI();hint(world.stand(p)?'Draco está aqui. Continue escaneando para ele explorar com segurança.':'Draco está ancorado. Escaneie ao redor para liberar a caminhada.');
}
function constrain(p){
 const v=p.clone();v.y=floorY;if(mode==='ar')return v;const delta=v.clone().sub(center);delta.y=0;
 const max=mode==='preview'?.46:.50;if(delta.length()>max) v.copy(center).add(delta.setLength(max));v.y=floorY;return v;
}
function worldForward(dist){return V(Math.sin(pet.rotation.y)*dist,0,Math.cos(pet.rotation.y)*dist)}
function beginJump(end,plan=null){
 if(mode!=='ar'||!realTracking)return false;
 const j=plan||world.jumpPlan(pet.position,end);if(!j)return false;
 jump={...j,t:0};target=null;route=null;routeGoal=null;jumpAfter=null;setBehavior('jump');facePoint(end,.8);hint('Ele encontrou uma superfície mais alta e vai saltar.');return true
}
function moveTo(p){
 if(!placed||jump)return false;
 if(mode==='ar'){
  if(!realTracking||!world.stand(p))return false;
  if(Math.abs(p.y-floorY)>.12){
   const plan=world.jumpPlan(pet.position,p);if(plan){cancelActivity();return beginJump(p,plan)}
   const starts=world.candidates(pet.position,1.6).filter(a=>Math.abs(a.y-floorY)<.08&&a.distanceTo(pet.position)>.12).sort((a,b)=>a.distanceTo(p)-b.distanceTo(p));
   for(const a of starts.slice(0,3)){const plan2=world.jumpPlan(a,p);if(!plan2)continue;const path=world.path(pet.position,a,250);if(path){cancelActivity();target=a;route=path;routeGoal=a.clone();routeAt=simTime;jumpAfter=p.clone();setBehavior('walk');return true}}
   return false
  }
  const path=world.path(pet.position,p,300);if(!path)return false;
  cancelActivity();target=p.clone();route=path;routeGoal=p.clone();routeAt=simTime;setBehavior('walk');return true;
 }
 cancelActivity();target=constrain(p);setBehavior('walk');return true;
}
function chooseNear(dist=.4,desired=null){
 if(mode!=='ar')return constrain(desired||pet.position.clone().add(worldForward(dist)));
 const goal=desired||pet.position.clone().add(worldForward(dist));
 const options=world.candidates(pet.position,1.1).filter(p=>Math.abs(p.y-floorY)<.075&&p.distanceTo(pet.position)>.17);
 options.sort((a,b)=>a.distanceTo(goal)-b.distanceTo(goal));
 for(const p of options.slice(0,3))if(world.path(pet.position,p,200))return p;
 return null;
}
function command(action,point=null){
 if(!placed||jump)return;
 if(action==='follow'&&behavior==='follow'){cancelActivity();hint('Draco está esperando por você.');return}
 if(action==='sleep'&&behavior==='sleep'){cancelActivity();hint('Draco acordou.');return}
 cancelActivity();
 if(action==='pet'){setBehavior('pet');addStat('bond',3.2);facePoint(viewerPosition(),.45);hint('Draco gostou do carinho.');return}
 if(action==='feed'){
  const p=chooseNear(.40,point);
  if(!p){hint('Ainda não há uma superfície mapeada para o petisco.');setBehavior('watch');return}
  if(mode!=='ar'&&p.distanceTo(pet.position)<.25){p.copy(constrain(pet.position.clone().sub(worldForward(.40))))}
  bowl.position.copy(p);bowl.position.y=floorY+.002;bowl.visible=true;morsels.visible=true;
  const dir=p.clone().sub(pet.position);dir.y=0;if(dir.length()<.04)dir.copy(worldForward(1));dir.normalize();
  const stop=constrain(p.clone().addScaledVector(dir,-.24));
  target=mode==='ar'?(world.stand(stop)&&world.path(pet.position,stop,220)?stop:p.clone()):stop;setBehavior('feedwalk');hint('Ele vai até a comida.');return
 }
 if(action==='play'){
  if(stats.energy<12){hint('Ele está cansado. Deixe-o descansar primeiro.');return}
  backHome.copy(pet.position);ballFrom.copy(pet.position).add(worldForward(.09)).add(V(0,.15,0));const ballTarget=chooseNear(.58,point);
  if(!ballTarget||(mode==='ar'&&!world.canStep(pet.position,ballTarget))){setBehavior('watch');hint('Ele precisa de uma passagem livre e mapeada para brincar.');return}
  ballTo.copy(ballTarget);if(mode!=='ar'&&ballTo.distanceTo(pet.position)<.25)ballTo.copy(constrain(pet.position.clone().add(worldForward(-.58))));
  ballTo.y=floorY+.038;ball.position.copy(ballFrom);ball.visible=ballShadow.visible=true;ballPhase=0;ballCarried=false;setBehavior('throw');addStat('energy',-5);hint('Draco vai buscar a bola.');return
 }
 if(action==='follow'){setBehavior('follow');hint(mode==='ar'?'Afaste-se um pouco. Ele segue você dentro da área de posicionamento.':'No modo prévia/câmera simples, ele vem em direção à câmera.');return}
 if(action==='sleep'){setBehavior('sleep');hint('Ele está descansando. Toque nele para acordá-lo.');return}
}
function hopMotion(dt,dest,speed){
 if(!dest)return {moving:false,turn:0,arrived:true};
 let next=dest;
 if(mode==='ar'){
  if(!realTracking)return {moving:false,turn:0,arrived:false};
  if(!route||!routeGoal||routeGoal.distanceTo(dest)>.10){
   if(simTime-routeAt<.55)return {moving:false,turn:0,arrived:false};
   routeAt=simTime;routeGoal=dest.clone();route=world.path(pet.position,dest,300);
   if(!route)return {moving:false,turn:0,arrived:false,blocked:true}
  }
  while(route.length&&pet.position.distanceTo(route[0])<.024)route.shift();
  if(!route.length){const arrived=pet.position.distanceTo(dest)<.045;if(!arrived)route=null;return {moving:false,turn:0,arrived}}
  next=route[0];
 }
 const delta=next.clone().sub(pet.position);delta.y=0;const distance=delta.length();
 if(distance<.023)return {moving:false,turn:0,arrived:mode!=='ar'||pet.position.distanceTo(dest)<.04};
 let spin=facePoint(next,1-Math.exp(-dt*10)),step=Math.min(distance,speed*dt);const proposed=pet.position.clone().addScaledVector(delta,step/distance);proposed.y=floorY;
 if(mode==='ar'&&!world.canStep(pet.position,proposed)){route=null;return {moving:false,turn:spin,arrived:false,blocked:true}}
 pet.position.copy(proposed);return {moving:true,turn:spin,arrived:false}
}
function toFoodStop(p,dist){
 const direct=p.clone().sub(pet.position);direct.y=0;
 if(direct.length()<.025)direct.copy(worldForward(1));direct.normalize();const stop=constrain(p.clone().addScaledVector(direct,-dist));return mode==='ar'&&!world.stand(stop)?V(p.x,floorY,p.z):stop
}
function autonomous(){
 if(behavior!=='idle'||simTime<lastAuto||jump||!placed)return;
 if(mode==='ar'&&(!realTracking||!world.supportFoot(pet.position,.09))){lastAuto=simTime+.8;return}
 if(stats.energy<28||Math.random()<.12){setBehavior('sleep');return}
 if(Math.random()<.25){setBehavior('sniff');return}
 if(mode==='ar'){
  const sites=world.candidates(pet.position,1.55).filter(p=>p.distanceTo(pet.position)>.20);
  if(stats.bond>42&&Math.random()<.26){const cam=viewerPosition(),dir=cam.clone().sub(pet.position);dir.y=0;if(dir.length()<2.8&&dir.length()>.65){const point=pet.position.clone().add(dir.setLength(.40));const near=chooseNear(.40,point);if(near&&moveTo(near)){hint('Draco se aproximou espontaneamente de você.');return}}}
  const raised=sites.filter(p=>p.y-floorY>.13).sort((a,b)=>a.distanceTo(pet.position)-b.distanceTo(pet.position));
  if(raised.length&&Math.random()<.65)for(const p of raised.slice(0,2))if(moveTo(p))return;
  // Try a handful of nearby measured targets, including safe descent from a raised surface.
  const shuffled=sites.sort(()=>Math.random()-.5);
  for(const p of shuffled.slice(0,2))if(moveTo(p))return;
 }else{
  const ang=Math.random()*Math.PI*2,r=.20+Math.random()*.25;
  if(moveTo(center.clone().add(V(Math.sin(ang)*r,0,Math.cos(ang)*r))))return;
 }
 setBehavior('watch')
}
function updateBehavior(dt){
 let walking=false,turning=0,sleep=0,eat=0,happy=0,playing=0,leaping=0;
 autonomous();
 const elapsed=simTime-eventTime;
 const walk=(p,speed=.32)=>{const r=hopMotion(dt,p,speed);walking=r.moving;turning=r.turn;if(r.blocked){cancelActivity();setBehavior('watch');hint('Draco parou: caminho não verificado ou obstáculo.')}return r.arrived};
 switch(behavior){
  case 'walk':if(walk(target)){const end=jumpAfter?.clone();clearRoute();target=null;if(end&&beginJump(end))break;setBehavior('idle')}break;
  case 'jump':{
   if(!jump){setBehavior('idle');break}
   if(!realTracking)break;
   const next=jump.aborting?Math.max(0,jump.t-dt/jump.duration):Math.min(1,jump.t+dt/jump.duration),p=jump.point(next);
   // The measured geometry may change while a jump is in progress.
   if(!world.clearance(p,.095,.27)){
    if(!jump.aborting&&world.stand(jump.start)){jump.aborting=true;hint('Ele encontrou um obstáculo e está voltando.');break}
    placed=false;jump=null;modeUI();hint('A geometria mudou. Escaneie uma superfície segura novamente.');setBehavior('watch');break
   }
   jump.t=next;facePoint(jump.end,1-Math.exp(-dt*8));pet.position.copy(p);leaping=Math.sin(next*Math.PI);playing=.8;
   if(jump.aborting&&next<=0){floorY=jump.start.y;pet.position.copy(jump.start);jump=null;setBehavior('watch')}else if(next>=1){floorY=jump.end.y;pet.position.copy(jump.end);jump=null;addStat('energy',-1.5);setBehavior('sniff')}
   break
  }
  case 'sniff':eat=.22;turning=facePoint(viewerPosition(),1-Math.exp(-dt*.6));if(elapsed>2.6)setBehavior('idle');break;
  case 'watch':turning=facePoint(viewerPosition(),1-Math.exp(-dt*.8));if(elapsed>3.2)setBehavior('idle');break;
  case 'pet':happy=1;if(elapsed>2.4)setBehavior('idle');break;
  case 'feedwalk':if(walk(target,.27)){facePoint(bowl.position,.85);setBehavior('eat')}break;
  case 'eat':facePoint(bowl.position,.12);eat=1;if(elapsed>1.65)morsels.visible=false;if(elapsed>2.8){bowl.visible=false;addStat('hunger',18);addStat('bond',2);setBehavior('idle');hint('Ele terminou de comer.')}break;
  case 'throw':{
   const t=clamp(elapsed/.72,0,1);ball.position.copy(ballFrom).lerp(ballTo,t);ball.position.y+=.31*Math.sin(t*Math.PI);ball.rotation.x=t*5;playing=.7;
   facePoint(ballTo,.12);if(t>=1){ballPhase=0;setBehavior('fetch');target=toFoodStop(ballTo,.21);clearRoute()}break;
  }
  case 'fetch':{ballPhase+=dt;const k=clamp(ballPhase/.4,0,1);ball.position.y=floorY+.038+.08*Math.abs(Math.sin(k*2*Math.PI))*(1-k);playing=1;if(walk(target,.50)){facePoint(ballTo,.95);setBehavior('pickup')}break}
  case 'pickup':eat=1;playing=.5;facePoint(ballTo,.2);if(elapsed>.65){ballCarried=true;target=backHome.clone();clearRoute();setBehavior('return')}break;
  case 'return':playing=1;if(walk(target,.39)){ballCarried=false;ball.position.copy(pet.position).add(worldForward(.33));ball.position.y=floorY+.038;addStat('bond',5);setBehavior('idle');hint('Ele trouxe a bola de volta.')}break;
  case 'follow':{
   const p=viewerPosition();p.y=floorY;
   const delta=p.clone().sub(pet.position);if(delta.length()>(mode==='ar'?.65:1.0)){
    const dest=constrain(p.addScaledVector(delta.normalize(),mode==='ar'?-.60:-.93));walk(dest,.32)
   }else turning=facePoint(p,1-Math.exp(-dt*2));
   break;
  }
  case 'sleep':sleep=1;stats.energy=clamp(stats.energy+dt*1.2,0,100);if(elapsed>9+(100-stats.energy)*.14)setBehavior('idle');break;
  default: if(ball.visible&&elapsed>3.4){ball.visible=ballShadow.visible=false}break;
 }
 if(ballCarried){
  dragon.head.updateWorldMatrix(true,false);ball.position.copy(dragon.head.localToWorld(V(0,-.026,.122)));
 }
 move=THREE.MathUtils.damp(move,walking?1:0,8,dt);
 turn=THREE.MathUtils.damp(turn,turning,7,dt);
 if(walking){stats.energy=clamp(stats.energy-dt*.065,0,100);stats.hunger=clamp(stats.hunger-dt*.04,0,100)}
 else if(behavior!=='sleep')stats.hunger=clamp(stats.hunger-dt*.009,0,100);
 return {move,sleep,eat,happy,play:playing,turn,jump:leaping}
}
function syncShadows(){
 let shadowY=floorY;
 if(jump&&world.support(pet.position.x,pet.position.z,jump.end.y)!==null&&pet.position.y>jump.end.y)shadowY=jump.end.y;
 shadowRoot.position.set(pet.position.x,shadowY+.002,pet.position.z);shadowRoot.rotation.y=pet.rotation.y;shadowRoot.visible=placed&&(!jump||world.support(pet.position.x,pet.position.z,shadowY)!==null);
 petShadow.material.opacity=jump?.35:.70;
 ballShadow.visible=ball.visible&&!ballCarried;ballShadow.position.set(ball.position.x,floorY+.002,ball.position.z);
}
// Accurate hit-test in the XR reference space. Only accept horizontal upward-facing surfaces.
const mat=new THREE.Matrix4(),pos=V(),quat=new THREE.Quaternion(),scale=V(),up=V();
function scanPlanes(frame,ref){
 try{
  const detected=frame.detectedPlanes;if(!detected)return;
  const list=Array.from(detected),active=new Set(list);
  world.syncPlanes(active);
  for(const [p,m] of planeMeshes)if(!active.has(p)){scene.remove(m);m.geometry.dispose();planeMeshes.delete(p)}
  for(const p of planeRecords.keys())if(!active.has(p))planeRecords.delete(p);
  if(!list.length)return;
  // Only process two native polygons per pass. Cache unchanged geometry and avoid expensive triangulation before placement.
  const until=performance.now()+2.2;
  for(let n=0;n<Math.min(2,list.length);n++){
   if(n&&performance.now()>until)break;
   const plane=list[planeCursor++%list.length],pose=frame.getPose(plane.planeSpace,ref);if(!pose||!plane.polygon?.length)continue;
   const matrix=new THREE.Matrix4().fromArray(pose.transform.matrix),record=planeRecords.get(plane);
   const changed=!record||record.changed!==plane.lastChangedTime;
   const moved=!record||matrix.elements.some((v,i)=>Math.abs(v-record.matrix.elements[i])>.005);
   let local=record?.local;
   if(changed)local=Array.from(plane.polygon,p=>V(p.x,p.y,p.z));
   if(changed||moved){
    const normal=V(0,1,0).transformDirection(matrix),poly=local.map(p=>p.clone().applyMatrix4(matrix));
    world.addPlane(plane,poly,normal,plane.semanticLabel||'');
    planeRecords.set(plane,{local,matrix,changed:plane.lastChangedTime});
   }
   // In low-power mode, physics uses measured polygons but GPU occlusion is omitted.
   if(!placed||slowMode||profileKey==='fluid'||profileKey==='compat'||local.length>64)continue;
   let mesh=planeMeshes.get(plane);
   if(mesh&&!changed){if(moved){mesh.matrix.copy(matrix);mesh.matrixWorldNeedsUpdate=true}continue}
   if(mesh){scene.remove(mesh);mesh.geometry.dispose();planeMeshes.delete(plane)}
   if(planeMeshes.size>=12)continue;
   const triangles=THREE.ShapeUtils.triangulateShape(local.map(p=>new THREE.Vector2(p.x,p.z)),[]);
   if(triangles.length){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(local.flatMap(p=>[p.x,p.y,p.z]),3));geo.setIndex(triangles.flat());mesh=new THREE.Mesh(geo,occMaterial);mesh.renderOrder=-8;mesh.matrixAutoUpdate=false;mesh.matrix.copy(matrix);mesh.matrixWorldNeedsUpdate=true;scene.add(mesh);planeMeshes.set(plane,mesh)}
  }
 }catch{}
}
function hitPose(hit,ref){
 const pose=hit.getPose(ref);if(!pose)return null;
 const matrix=new THREE.Matrix4().fromArray(pose.transform.matrix),point=V().setFromMatrixPosition(matrix),normal=V(0,1,0).transformDirection(matrix);
 return {point,normal,matrix}
}
function updateXR(frame,now){
 if(!frame||!session)return;
 xrLastWall=performance.now();
 const ref=renderer.xr.getReferenceSpace();if(!ref||!xrReady)return;
 const delta=lastXRTime?now-lastXRTime:16.7;lastXRTime=now;
 if(delta>0&&delta<3000){frameMean=frameMean*.92+delta*.08;if(delta>65)slowFrames++;else slowFrames=Math.max(0,slowFrames-1);if(delta<50)healthyFrames++;else healthyFrames=0}
 if(slowFrames>=12)slowDown();
 if(healthyFrames>=60)clearMarker();
 if(now-lastFrameLabelAt>800){lastFrameLabelAt=now;const label=Math.min(144,Math.round(1000/Math.max(1,frameMean)))+' FPS · '+(slowMode?'economia':profile.label);if(lastFrameLabel!==label){lastFrameLabel=label;setText(el.frameStatus,label)}}
 scanClock=now/1000;world.time(scanClock);
 const viewerPose=frame.getViewerPose?.(ref);realTracking=!!viewerPose;
 if(!realTracking){reticle.visible=false;depthOccluder.visible=false;el.place.disabled=true;return}
 addPeripheral(session,now);
 const view=viewerPose.views?.[0];
 if(profile.gestures&&!slowMode&&view&&healthyFrames>=30&&!cameraReader&&!rawFailed){
  if(sessionFeature(session,'camera-access')){try{cameraReader=new XRCameraReader(renderer,session);vision.load()}catch{rawFailed=true}}
  else rawFailed=true;
 }
 if(cameraReader&&view)viewSnapshot={projection:new THREE.Matrix4().fromArray(view.projectionMatrix),world:new THREE.Matrix4().fromArray(view.transform.matrix)};
 // Native hit-test is measured each frame, independently of plane/AI/depth work.
 if(profile.planes&&scanClock-lastPlanes>(slowMode?.28:.12)){lastPlanes=scanClock;scanPlanes(frame,ref)}
 if(depthSupported&&!slowMode&&healthyFrames>=24&&view&&scanClock-lastScan>.18){
  lastScan=scanClock;
  if(typeof frame.getDepthInformation==='function')sampleDepth(frame,view,world,vision.handBoxes,updateDepthMesh);
  else depthSupported=false;
 }
 if(scanSources.length)try{
  const source=scanSources[scanRay++%scanSources.length],hit=frame.getHitTestResults(source)[0];
  if(hit){const h=hitPose(hit,ref);if(h)world.add(h.point,h.normal,'hit')}
 }catch{}
 if(scanClock-lastDepthMesh>.35)depthOccluder.visible=false;
 if(hitSource){
  try{
   lastHit=null;const hits=frame.getHitTestResults(hitSource);
   for(let i=0;i<Math.min(3,hits.length);i++){
    const h=hitPose(hits[i],ref);if(!h)continue;
    if(i===0||h.normal.y>.73)world.add(h.point,h.normal,'hit');
    if(h.normal.y<.73)continue;
    lastHit=h.point;reticle.matrix.copy(h.matrix);reticle.matrixWorldNeedsUpdate=true;break;
   }
   reticle.visible=!placed&&!!lastHit;
   const disabled=!lastHit||placed;if(el.place.disabled!==disabled)el.place.disabled=disabled;
   if(!placed){
    if(lastHit){
     if(!stableHit||lastHit.distanceTo(stableHit)>.10){stableHit=lastHit.clone();stableStart=scanClock}
     hint('Superfície encontrada. Aponte para ela para Draco aparecer.');
     if(scanClock-stableStart>.25&&scanClock-lastPlacementTry>.22&&world.support(lastHit.x,lastHit.z,lastHit.y)!==null){lastPlacementTry=scanClock;world.beginFrame();placePet()}
    }else{stableHit=null;hint('Aponte a câmera para uma superfície horizontal.')}
   }
  }catch{lastHit=null;reticle.visible=false;el.place.disabled=true}
 }
 // Camera pixels are optional and experimental; never run during the normal scan.
 if(view&&!rawFailed&&cameraReader&&!slowMode){
  try{
   const capture=cameraReader.poll();
   if(capture&&now-capture.now<250){rawSeen=true;handleVision(capture.source,capture.now,capture.snap)}
   if(view.camera&&vision.canAccept(now)&&!cameraReader.fence&&now-lastRaw>125){
    if(cameraReader.submit(view,viewSnapshot,now))lastRaw=now;
   }else if(!view.camera&&scanClock-arStartTime>4&&!rawSeen){rawFailed=true;cameraReader.dispose();cameraReader=null;vision.stop();}
  }catch{rawFailed=true;try{cameraReader.dispose()}catch{}cameraReader=null;vision.stop()}
 }
}
function gestureRay(u,v,source,snap){
 if(mode==='ar'&&snap){
  const origin=V().setFromMatrixPosition(snap.world),dir=V(u*2-1,1-v*2,.1).applyMatrix4(snap.projection.clone().invert()).transformDirection(snap.world);
  return new THREE.Ray(origin,dir)
 }
 const w=el.render.clientWidth,h=el.render.clientHeight,sw=source.videoWidth||source.width,sh=source.videoHeight||source.height;
 const factor=Math.max(w/sw,h/sh);const x=(u*sw*factor-(sw*factor-w)/2)/w,y=(v*sh*factor-(sh*factor-h)/2)/h;
 raycaster.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),camera);return raycaster.ray.clone()
}
function handleVision(source,time,snap=null){
 const capturedMode=mode,capturedSession=session;vision.process(source,time,(gesture,meta,labelsChanged)=>{if(mode!==capturedMode||session!==capturedSession)return;if(labelsChanged&&mode==='ar'&&snap)world.associateLabels(vision.labels,snap);if(gesture&&(mode!=='ar'||realTracking)){if(gesture.fired)world.beginFrame();nudgeGesture(gesture,meta,snap)}})
}
function nudgeGesture(g,source,snap){
 if(!g||g.kind==='none'){el.handCursor.hidden=true;el.gestureStatus.textContent='Mostre a mão na câmera';return}
 lastGesture={at:simTime,kind:g.kind};const names={palm:'Mão aberta · carinho',pinch:'Pinça · petisco',point:'Indicador · chamar',play:'Dois dedos · brincadeira'};
 el.gestureStatus.textContent=names[g.kind]||'Mão detectada';el.handCursor.hidden=false;
 let ux=g.x,uy=g.y;
 if(mode==='simple'){const w=el.render.clientWidth,h=el.render.clientHeight,sw=source.videoWidth||source.width,sh=source.videoHeight||source.height,f=Math.max(w/sw,h/sh);ux=(g.x*sw*f-(sw*f-w)/2)/w;uy=(g.y*sh*f-(sh*f-h)/2)/h}
 el.handCursor.style.left=(clamp(ux,0,1)*100)+'%';el.handCursor.style.top=(clamp(uy,0,1)*100)+'%';
 if(!g.fired||!placed||jump||(mode==='ar'&&!realTracking))return;
 const ray=gestureRay(g.x,g.y,source,snap),near=petHit(ray);let p=null;
 if(mode==='ar')p=world.raySurface(ray);
 else{groundPlane.constant=-floorY;p=ray.intersectPlane(groundPlane,V())}
 if(g.kind==='palm'){if(near||p?.distanceTo(pet.position)<.32)command('pet');else if(p&&p.distanceTo(pet.position)<1.15)moveTo(p)}
 else if(g.kind==='pinch'){if(near||p&&p.distanceTo(pet.position)<1.3)command('feed',p);else hint('Faça a pinça perto de Draco ou aponte para uma superfície mapeada.')}
 else if(g.kind==='point'){if(p){if(moveTo(p))hint('Draco ficou curioso com o ponto indicado.');else hint('Ele só vai para lugares com passagem e superfície verificadas.')}else if(near)command('pet')}
 else if(g.kind==='play'){if(near||p)command('play',p)}
}
function petHit(ray){
 // Bounding spheres for body and head, instead of intersecting hundreds of meshes.
 const b=pet.position.clone().add(V(0,.16,0)),h=V(0,.27,.16).applyAxisAngle(V(0,1,0),pet.rotation.y).add(pet.position);
 return ray.intersectsSphere(new THREE.Sphere(b,.16))||ray.intersectsSphere(new THREE.Sphere(h,.11))
}
function doRay(ray){
 world.beginFrame();
 if(!placed)return;
 if(petHit(ray)){command('pet');return}
 if(mode==='ar'){
  const p=world.raySurface(ray);if(p&&moveTo(p))hint('Draco está explorando a superfície indicada.');else hint('Ele não encontrou uma passagem mapeada até esse ponto.');
 }else{
  groundPlane.constant=-floorY;const p=ray.intersectPlane(groundPlane,V());if(p&&p.distanceTo(center)<2.3){moveTo(p);hint('Draco vai até o ponto indicado.')}
 }
}
function onXRSelect(e){
 if(mode!=='ar')return;if(!placed){placePet();return}
 try{
  const ref=renderer.xr.getReferenceSpace(),pose=e.frame.getPose(e.inputSource.targetRaySpace,ref);
  if(pose){const m=new THREE.Matrix4().fromArray(pose.transform.matrix),o=V().setFromMatrixPosition(m),d=V(0,0,-1).transformDirection(m);doRay(new THREE.Ray(o,d))}
  else if(lastHit&&Math.abs(lastHit.y-floorY)<.14)moveTo(lastHit)
 }catch{}
}
// DOM overlay controls must not also trigger XR scene select.
for(const b of el.overlay.querySelectorAll('button'))b.addEventListener('beforexrselect',e=>e.preventDefault());
buttons.forEach(b=>b.addEventListener('click',()=>command(b.dataset.action)));
el.place.addEventListener('click',placePet);el.exitAR.addEventListener('click',exitAR);el.exitAR2.addEventListener('click',exitAR);el.reposition.addEventListener('click',reposition);
el.startAR.addEventListener('click',startAR);el.startCamera.addEventListener('click',startCamera);el.reset.addEventListener('click',()=>{if(session)exitAR();else preview()});
el.resetPet.addEventListener('click',()=>{stats=defaultStats();persist();statUI();cancelActivity();hint('Draco está pronto para brincar novamente.')});
let pointer=null;
renderer.domElement.addEventListener('pointerdown',e=>{if(mode==='ar'||e.button!==0)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,drag:false};renderer.domElement.setPointerCapture(e.pointerId)});
renderer.domElement.addEventListener('pointermove',e=>{
 if(!pointer||e.pointerId!==pointer.id)return;
 if(Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y)>7)pointer.drag=true;
 if(pointer.drag&&mode==='preview'){orbit-=(e.clientX-pointer.lastX)*.010;viewCamera()}
 pointer.lastX=e.clientX;
});
renderer.domElement.addEventListener('pointerup',e=>{
 if(!pointer||e.pointerId!==pointer.id)return;const dragged=pointer.drag;pointer=null;
 if(dragged||mode==='ar')return;const rect=renderer.domElement.getBoundingClientRect();cursor.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);raycaster.setFromCamera(cursor,camera);doRay(raycaster.ray)
});
renderer.domElement.addEventListener('pointercancel',()=>pointer=null);
renderer.domElement.addEventListener('wheel',e=>{if(mode!=='preview')return;e.preventDefault();zoom=clamp(zoom+Math.sign(e.deltaY)*.07,.65,1.55);viewCamera()},{passive:false});
window.addEventListener('pagehide',()=>{appAlive=false;persist();stopCamera();if(session)session.end().catch(()=>{});vision.stop();clearInterval(xrWatchdog);renderer.setAnimationLoop(null)});
window.addEventListener('pageshow',e=>{if(e.persisted){appAlive=true;preview();renderer.setAnimationLoop(loop)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();if(mode==='simple')preview('Câmera desligada ao sair da aba.');}});
let frameCount=0;
function loop(time,frame){
 let dt=lastTime?clamp((time-lastTime)/1000,0,.08):.016;lastTime=time;simTime+=dt;frameCount++;
 const now=time;
 if(mode==='ar')updateXR(frame,now);
 world.beginFrame();
 if(mode==='simple'&&cameraStream&&el.video.readyState>=2&&vision.canAccept(now)){handleVision(el.video,now)}
 if(placed&&(mode!=='ar'||realTracking)){const anim=updateBehavior(dt);dragon.animate(dt,simTime,anim);syncShadows()}
 if(mode==='ar'&&!realTracking){move=0;el.handCursor.hidden=true}
 updateReadouts(now/1000);
 statsTimer+=dt;if(statsTimer>1){statsTimer=0;statUI();if(mode!=='ar'&&frameCount%4===0)persist()}
 renderer.render(scene,camera)
}
statUI();resetPosition();modeUI();resize();renderer.setAnimationLoop(loop);checkAR();
