import * as THREE from 'three';
import {makeDragon} from './dragon.js';

const $=id=>document.getElementById(id);
const el=Object.fromEntries(['stage','render','video','overlay','modeTag','modeLabel','activity','hint','placement','place','exitAR','actions','arTools','reposition','exitAR2','startAR','startCamera','reset','notice','hungerBar','energyBar','bondBar','hungerValue','energyValue','bondValue','petMood','resetPet'].map(k=>[k,$(k)]));
const buttons=[...document.querySelectorAll('[data-action]')];
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const lerp=(a,b,t)=>a+(b-a)*t;
const scene=new THREE.Scene();
const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.7));renderer.setClearColor(0x0b1116,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.25;
renderer.xr.enabled=true;renderer.xr.setReferenceSpaceType('local');renderer.xr.setFramebufferScaleFactor(.9);
el.render.appendChild(renderer.domElement);
const camera=new THREE.PerspectiveCamera(42,1,.025,35);
const ambient=new THREE.HemisphereLight(0xe6eee2,0x85715d,2.05);scene.add(ambient);
const key=new THREE.DirectionalLight(0xffead1,3.15);key.position.set(-2,4,2);scene.add(key);
const fill=new THREE.DirectionalLight(0x9ccfd1,1.15);fill.position.set(2,1,-1.4);scene.add(fill);
const rim=new THREE.DirectionalLight(0xfff1d8,.85);rim.position.set(.5,2,-2);scene.add(rim);
const dragon=makeDragon(),pet=dragon.object;scene.add(pet);
function shadowTexture(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),g=x.createRadialGradient(64,64,5,64,64,63);g.addColorStop(0,'rgba(0,0,0,.76)');g.addColorStop(.42,'rgba(0,0,0,.57)');g.addColorStop(.78,'rgba(0,0,0,.16)');g.addColorStop(1,'rgba(0,0,0,0)');x.fillStyle=g;x.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}
const shadowTex=shadowTexture();
function shadow(w,h,opacity){const s=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:shadowTex,transparent:true,opacity,depthWrite:false,toneMapped:false}));s.rotation.x=-Math.PI/2;s.renderOrder=-1;return s}
const shadowRoot=new THREE.Group(),petShadow=shadow(.48,.79,.70);petShadow.position.z=-.1;shadowRoot.add(petShadow);
for(const x of [-.115,.115])for(const z of [-.15,.135]){const o=shadow(.145,.145,.53);o.position.set(x,.002,z);shadowRoot.add(o)}
scene.add(shadowRoot);
// Preview environment only. Never rendered over a real camera/AR floor.
const previewGround=new THREE.Mesh(new THREE.CircleGeometry(5,72),new THREE.MeshStandardMaterial({color:0x2c3430,roughness:.91,metalness:.03,transparent:true,opacity:.85}));previewGround.rotation.x=-Math.PI/2;previewGround.position.y=-.01;scene.add(previewGround);
const platform=new THREE.Mesh(new THREE.CylinderGeometry(.75,.77,.025,80),new THREE.MeshStandardMaterial({color:0x39443e,roughness:.77}));platform.position.y=-.017;scene.add(platform);
const ringMaterial=new THREE.MeshBasicMaterial({color:0xb5ffdc,transparent:true,opacity:.88,side:THREE.DoubleSide});const ring=new THREE.Mesh(new THREE.RingGeometry(.073,.080,48),ringMaterial);ring.rotation.x=-Math.PI/2;
const dot=new THREE.Mesh(new THREE.CircleGeometry(.009,24),ringMaterial);dot.rotation.x=-Math.PI/2;dot.position.y=.001;const reticle=new THREE.Group();reticle.matrixAutoUpdate=false;reticle.add(ring,dot);reticle.visible=false;scene.add(reticle);

// Objects have contact shadows and occupy real scene positions.
const bowl=new THREE.Group();const bowlMat=new THREE.MeshStandardMaterial({color:0x716251,roughness:.82,metalness:.05,side:THREE.DoubleSide});
const profile=[[.02,0],[.066,0],[.084,.014],[.088,.034],[.083,.038],[.075,.025],[.059,.011],[.01,.01]].map(p=>new THREE.Vector2(...p));
bowl.add(new THREE.Mesh(new THREE.LatheGeometry(profile,32),bowlMat));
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
const raycaster=new THREE.Raycaster(),cursor=new THREE.Vector2(),groundPlane=new THREE.Plane(V(0,1,0),0);
const defaultStats=()=>({hunger:78,energy:88,bond:30});
let stats=defaultStats();
try{const saved=JSON.parse(localStorage.getItem('forma-pet-v1')||'null');if(saved)for(const k of Object.keys(stats))if(Number.isFinite(saved[k]))stats[k]=clamp(saved[k],0,100)}catch{}
function persist(){try{localStorage.setItem('forma-pet-v1',JSON.stringify(stats))}catch{}}
function statUI(){for(const k of ['hunger','energy','bond']){const n=Math.round(stats[k]);el[k+'Value'].textContent=n+'%';el[k+'Bar'].setAttribute('aria-valuenow',n);el[k+'Bar'].firstElementChild.style.width=n+'%'}el.petMood.textContent=stats.hunger<28?'Ele está com fome. Ofereça um pouco de comida.':stats.energy<25?'Ele está cansado. Deixe-o descansar.':stats.bond>75?'Ele está muito à vontade com você.':'Faça carinho ou ofereça comida para ganhar a confiança dele.'}
function addStat(k,n){stats[k]=clamp(stats[k]+n,0,100);statUI();persist()}
function notice(t,err=false){el.notice.textContent=t;el.notice.classList.toggle('error',err)}
function hint(t){el.hint.textContent=t}
const messages={idle:'Curioso',walk:'Explorando',pet:'Gostando do carinho',feedwalk:'Farejando a comida',eat:'Comendo',throw:'De olho na bola',fetch:'Correndo atrás da bola',pickup:'Pegando a bola',return:'Trazendo a bola',follow:'Seguindo você',sleep:'Descansando'};
function setBehavior(next){behavior=next;eventTime=simTime;el.activity.textContent=messages[next]||'Curioso';for(const b of buttons)b.setAttribute('aria-pressed',String((b.dataset.action==='follow'&&next==='follow')||(b.dataset.action==='sleep'&&next==='sleep')))}
function clearProps(){bowl.visible=false;ball.visible=false;ballShadow.visible=false;ballCarried=false;morsels.visible=true;}
function cancelActivity(){clearProps();target=null;setBehavior('idle')}
function modeUI(){
 const isAR=mode==='ar',isCam=mode==='simple';
 el.modeTag.dataset.mode=mode;
 el.modeLabel.textContent=isAR?'RA espacial':isCam?'Câmera simples':'Prévia 3D';
 el.stage.classList.toggle('camera-on',isCam);el.video.hidden=!isCam;
 previewGround.visible=mode==='preview';platform.visible=mode==='preview';
 el.placement.hidden=!isAR||placed;el.arTools.hidden=!isAR||!placed;
 el.actions.hidden=isAR&&!placed;pet.visible=placed;shadowRoot.visible=placed;
 el.startAR.disabled=busy||!arSupported||isAR;el.startCamera.disabled=busy||isCam||isAR;el.reset.hidden=mode==='preview';
 el.reset.disabled=busy;el.place.disabled=!lastHit||placed;reticle.visible=isAR&&!placed&&!!lastHit;
 if(mode==='preview')hint('Toque no dragão para fazer carinho. Arraste para girar a vista.');
 if(mode==='simple')hint('Toque no dragão ou no chão virtual. A posição acompanha a tela.');
 if(isAR)hint(placed?'Toque no dragão para carinho ou aponte para outro ponto da superfície.':'Mova o celular devagar e aponte para o chão ou mesa.');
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
 stopCamera();mode='preview';lastHit=null;resetPosition();restoreLights();modeUI();resize();
 notice(reason||(arSupported?'RA espacial disponível. Posicione o dragão em uma superfície com a câmera traseira.':'RA espacial indisponível neste navegador. Experimente a câmera simples ou abra em um navegador compatível com WebXR.'),false);
}
async function checkAR(){
 try{arSupported=!!(navigator.xr&&await navigator.xr.isSessionSupported('immersive-ar'))}catch{arSupported=false}
 el.startAR.textContent=arSupported?'Ver no meu ambiente':'RA espacial indisponível';
 modeUI();if(mode==='preview')notice(arSupported?'RA espacial disponível. Posicione o dragão em uma superfície com a câmera traseira.':'O navegador não informa suporte à RA espacial. Você pode testar a câmera simples; em celulares compatíveis, tente abrir no Chrome.');
}
async function startCamera(){
 if(busy||session)return;
 if(!navigator.mediaDevices?.getUserMedia){notice('Este navegador não permite acesso à câmera. Abra a página por HTTPS.',true);return}
 busy=true;modeUI();notice('Solicitando a câmera traseira…');
 try{
  const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720},frameRate:{ideal:30,max:30}}});
  if(!appAlive||document.hidden){s.getTracks().forEach(t=>t.stop());return}
  stopCamera();cameraStream=s;el.video.srcObject=s;mode='simple';resetPosition();modeUI();resize();await el.video.play().catch(()=>{});
  for(const track of s.getVideoTracks())track.addEventListener('ended',()=>{if(cameraStream===s)preview('A câmera foi interrompida.')},{once:true});
  const facing=s.getVideoTracks()[0]?.getSettings()?.facingMode;
  notice(facing==='user'?'O dispositivo disponibilizou a câmera frontal. Este modo não tem rastreamento espacial.':'Câmera ativa, sem rastreamento espacial: o dragão acompanha o enquadramento e não fica ancorado no piso real.');
 }catch(e){preview();notice(e?.name==='NotAllowedError'?'Permissão de câmera negada. Autorize a câmera no navegador.':'Não foi possível acessar a câmera. Feche outros aplicativos que a estejam usando.',true)}
 finally{busy=false;modeUI()}
}
function restoreLights(){ambient.intensity=2.05;key.intensity=3.15;key.color.set(0xffead1);key.position.set(-2,4,2);fill.intensity=1.15;rim.intensity=.85}
async function startAR(){
 if(busy||session||!arSupported)return;
 busy=true;stopCamera();modeUI();notice('Abrindo realidade aumentada…');
 let s;
 try{
  // A user click grants entry. Hit-test and overlay are required for genuine placement and controls.
  s=await navigator.xr.requestSession('immersive-ar',{requiredFeatures:['hit-test','dom-overlay'],optionalFeatures:['light-estimation'],domOverlay:{root:el.overlay}});
  if(!appAlive){await s.end();return}
  session=s;mode='ar';placed=false;lastHit=null;cancelActivity();restoreLights();
  s.addEventListener('end',()=>endAR(s),{once:true});
  s.addEventListener('select',onXRSelect);
  modeUI();
  await renderer.xr.setSession(s);
  const viewer=await s.requestReferenceSpace('viewer');
  hitSource=await s.requestHitTestSource({space:viewer});
  if(!hitSource)throw Error('Hit test unavailable');
  if(typeof s.requestLightProbe==='function')s.requestLightProbe().then(p=>{if(session===s)lightProbe=p}).catch(()=>{});
  hint('Aponte para uma superfície horizontal, movendo o celular devagar.');
  notice('RA espacial ativa. O dragão permanece na posição escolhida enquanto esta sessão estiver aberta.');
 }catch(e){
  if(s)try{await s.end()}catch{}
  if(session===s)endAR(s);else if(!session)preview();
  notice('Não foi possível iniciar a RA espacial. Verifique os serviços de RA/permissões do aparelho ou use Câmera traseira simples.',true);
 }finally{busy=false;modeUI()}
}
function endAR(s){
 if(session!==s)return;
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
 if(mode!=='ar'||placed||!lastHit)return;
 const p=lastHit.clone();floorY=p.y;center.copy(p);pet.position.copy(p);pet.rotation.set(0,0,0);facePoint(viewerPosition());placed=true;lastHit=null;reticle.visible=false;modeUI();hint('Draco está aqui. Toque nele, alimente-o ou peça para seguir você.');
}
function constrain(p){
 const v=p.clone();v.y=floorY;const delta=v.clone().sub(center);delta.y=0;
 // Conservative radius, not a boundary/obstacle detector.
 const max=mode==='ar'?.70:mode==='preview'?.46:.50;if(delta.length()>max) v.copy(center).add(delta.setLength(max));v.y=floorY;return v;
}
function worldForward(dist){return V(Math.sin(pet.rotation.y)*dist,0,Math.cos(pet.rotation.y)*dist)}
function moveTo(p){cancelActivity();target=constrain(p);setBehavior('walk')}
function command(action){
 if(!placed)return;
 if(action==='follow'&&behavior==='follow'){cancelActivity();hint('Draco está esperando por você.');return}
 if(action==='sleep'&&behavior==='sleep'){cancelActivity();hint('Draco acordou.');return}
 cancelActivity();
 if(action==='pet'){setBehavior('pet');addStat('bond',3.2);facePoint(viewerPosition(),.45);hint('Draco gostou do carinho.');return}
 if(action==='feed'){
  const p=constrain(pet.position.clone().add(worldForward(.40)));
  if(p.distanceTo(pet.position)<.25){p.copy(constrain(pet.position.clone().sub(worldForward(.40))))}
  bowl.position.copy(p);bowl.position.y=floorY+.002;bowl.visible=true;morsels.visible=true;
  const dir=p.clone().sub(pet.position);dir.y=0;if(dir.length()<.04)dir.copy(worldForward(1));dir.normalize();
  target=constrain(p.clone().addScaledVector(dir,-.31));setBehavior('feedwalk');hint('Ele vai até a comida.');return
 }
 if(action==='play'){
  if(stats.energy<12){hint('Ele está cansado. Deixe-o descansar primeiro.');return}
  backHome.copy(pet.position);ballFrom.copy(pet.position).add(worldForward(.09)).add(V(0,.15,0));ballTo.copy(constrain(pet.position.clone().add(worldForward(.62))));
  if(ballTo.distanceTo(pet.position)<.25)ballTo.copy(constrain(pet.position.clone().add(worldForward(-.58))));
  ballTo.y=floorY+.038;ball.position.copy(ballFrom);ball.visible=ballShadow.visible=true;ballPhase=0;ballCarried=false;setBehavior('throw');addStat('energy',-5);hint('Draco vai buscar a bola.');return
 }
 if(action==='follow'){setBehavior('follow');hint(mode==='ar'?'Afaste-se um pouco. Ele segue você dentro da área de posicionamento.':'No modo prévia/câmera simples, ele vem em direção à câmera.');return}
 if(action==='sleep'){setBehavior('sleep');hint('Ele está descansando. Toque nele para acordá-lo.');return}
}
function hopMotion(dt,dest,speed){
 if(!dest)return {moving:false,turn:0,arrived:true};
 const delta=dest.clone().sub(pet.position);delta.y=0;const distance=delta.length();
 if(distance<.023)return {moving:false,turn:0,arrived:true};
 let spin=facePoint(dest,1-Math.exp(-dt*10)),step=Math.min(distance,speed*dt);pet.position.addScaledVector(delta,step/distance);pet.position.y=floorY;
 return {moving:true,turn:spin,arrived:false}
}
function toFoodStop(p,dist){
 const direct=p.clone().sub(pet.position);direct.y=0;
 if(direct.length()<.025)direct.copy(worldForward(1));direct.normalize();return constrain(p.clone().addScaledVector(direct,-dist))
}
function updateBehavior(dt){
 let walking=false,turning=0,sleep=0,eat=0,happy=0,playing=0;
 const elapsed=simTime-eventTime;
 const walk=(p,speed=.32)=>{const r=hopMotion(dt,p,speed);walking=r.moving;turning=r.turn;return r.arrived};
 switch(behavior){
  case 'walk':if(walk(target)){setBehavior('idle');target=null}break;
  case 'pet':happy=1;if(elapsed>2.4)setBehavior('idle');break;
  case 'feedwalk':if(walk(target,.27)){facePoint(bowl.position,.85);setBehavior('eat')}break;
  case 'eat':facePoint(bowl.position,.12);eat=1;if(elapsed>1.65)morsels.visible=false;if(elapsed>2.8){bowl.visible=false;addStat('hunger',18);addStat('bond',2);setBehavior('idle');hint('Ele terminou de comer.')}break;
  case 'throw':{
   const t=clamp(elapsed/.72,0,1);ball.position.copy(ballFrom).lerp(ballTo,t);ball.position.y+=.31*Math.sin(t*Math.PI);ball.rotation.x=t*5;playing=.7;
   facePoint(ballTo,.12);if(t>=1){ballPhase=0;setBehavior('fetch');target=toFoodStop(ballTo,.28)}break;
  }
  case 'fetch':{ballPhase+=dt;const k=clamp(ballPhase/.4,0,1);ball.position.y=floorY+.038+.08*Math.abs(Math.sin(k*2*Math.PI))*(1-k);playing=1;if(walk(target,.50)){facePoint(ballTo,.95);setBehavior('pickup')}break}
  case 'pickup':eat=1;playing=.5;facePoint(ballTo,.2);if(elapsed>.65){ballCarried=true;target=backHome.clone();setBehavior('return')}break;
  case 'return':playing=1;if(walk(target,.39)){ballCarried=false;ball.position.copy(pet.position).add(worldForward(.33));ball.position.y=floorY+.038;addStat('bond',5);setBehavior('idle');hint('Ele trouxe a bola de volta.')}break;
  case 'follow':{
   const p=viewerPosition();p.y=floorY;
   const delta=p.clone().sub(pet.position);if(delta.length()>(mode==='ar'?.65:1.0)){
    const dest=constrain(p.addScaledVector(delta.normalize(),mode==='ar'?-.60:-.93));walk(dest,.32)
   }else turning=facePoint(p,1-Math.exp(-dt*2));
   break;
  }
  case 'sleep':sleep=1;stats.energy=clamp(stats.energy+dt*1.2,0,100);break;
  default: if(ball.visible&&elapsed>3.4){ball.visible=ballShadow.visible=false}break;
 }
 if(ballCarried){
  dragon.head.updateWorldMatrix(true,false);ball.position.copy(dragon.head.localToWorld(V(0,-.026,.122)));
 }
 move=THREE.MathUtils.damp(move,walking?1:0,8,dt);
 turn=THREE.MathUtils.damp(turn,turning,7,dt);
 if(walking){stats.energy=clamp(stats.energy-dt*.065,0,100);stats.hunger=clamp(stats.hunger-dt*.04,0,100)}
 else if(behavior!=='sleep')stats.hunger=clamp(stats.hunger-dt*.009,0,100);
 return {move,sleep,eat,happy,play:playing,turn}
}
function syncShadows(){
 shadowRoot.position.set(pet.position.x,floorY+.002,pet.position.z);shadowRoot.rotation.y=pet.rotation.y;
 ballShadow.visible=ball.visible&&!ballCarried;ballShadow.position.set(ball.position.x,floorY+.002,ball.position.z);
}
// Accurate hit-test in the XR reference space. Only accept horizontal upward-facing surfaces.
const mat=new THREE.Matrix4(),pos=V(),quat=new THREE.Quaternion(),scale=V(),up=V();
function updateXR(frame){
 if(!frame||!session)return;
 const ref=renderer.xr.getReferenceSpace();if(!ref)return;
 if(hitSource){
  try{
   const hits=frame.getHitTestResults(hitSource);lastHit=null;
   for(const hit of hits){
    const pose=hit.getPose(ref);if(!pose)continue;
    mat.fromArray(pose.transform.matrix);mat.decompose(pos,quat,scale);up.set(0,1,0).applyQuaternion(quat);
    if(up.y<.70)continue;
    lastHit=pos.clone();reticle.matrix.copy(mat);reticle.matrixWorldNeedsUpdate=true;break;
   }
   reticle.visible=!placed&&!!lastHit;el.place.disabled=!lastHit||placed;
   if(!placed)hint(lastHit?'Superfície encontrada. Toque em Posicionar.':'Mova o celular devagar, apontando para uma superfície horizontal.');
  }catch{lastHit=null;reticle.visible=false;el.place.disabled=true}
 }
 if(lightProbe&&typeof frame.getLightEstimate==='function'){
  try{const e=frame.getLightEstimate(lightProbe);if(e){const d=e.primaryLightDirection,i=e.primaryLightIntensity;if(d&&i){key.position.set(d.x,d.y,d.z).normalize().multiplyScalar(3);const max=Math.max(i.x,i.y,i.z,.001);key.color.setRGB(i.x/max,i.y/max,i.z/max);key.intensity=clamp(max*1.8,.8,3.5);ambient.intensity=1.35;fill.intensity=.6;rim.intensity=.35}}}catch{}
 }
}
function petHit(ray){
 // Bounding spheres for body and head, instead of intersecting hundreds of meshes.
 const b=pet.position.clone().add(V(0,.22,0)),h=V(0,.38,.22).applyAxisAngle(V(0,1,0),pet.rotation.y).add(pet.position);
 return ray.intersectsSphere(new THREE.Sphere(b,.21))||ray.intersectsSphere(new THREE.Sphere(h,.135))
}
function doRay(ray){
 if(!placed)return;
 if(petHit(ray)){command('pet');return}
 if(mode==='ar'){
  if(lastHit&&Math.abs(lastHit.y-floorY)<.14){moveTo(lastHit);hint('Draco vai até o ponto indicado.')}
  else hint('Aponte para outro ponto da mesma superfície ou use Reposicionar.');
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
window.addEventListener('pagehide',()=>{appAlive=false;persist();stopCamera();if(session)session.end().catch(()=>{});renderer.setAnimationLoop(null)});
window.addEventListener('pageshow',e=>{if(e.persisted){appAlive=true;preview();renderer.setAnimationLoop(loop)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden){persist();if(mode==='simple')preview('Câmera desligada ao sair da aba.');}});
let frameCount=0;
function loop(time,frame){
 let dt=lastTime?clamp((time-lastTime)/1000,0,.05):.016;lastTime=time;simTime+=dt;frameCount++;
 if(mode==='ar')updateXR(frame);
 if(placed){const anim=updateBehavior(dt);dragon.animate(dt,simTime,anim);syncShadows()}
 statsTimer+=dt;if(statsTimer>1){statsTimer=0;statUI();if(frameCount%4===0)persist()}
 renderer.render(scene,camera)
}
statUI();resetPosition();modeUI();resize();renderer.setAnimationLoop(loop);checkAR();
