// Original little drake; procedural reptile anatomy, articulated limbs, skin and wing meshes.
// All units are metres. Forward is +Z.
import * as THREE from 'three';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
function rand(seed=420){return()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}}
function skinTextures(){
 const size=512, canvas=document.createElement('canvas'), bump=document.createElement('canvas');
 canvas.width=canvas.height=bump.width=bump.height=size;
 const ctx=canvas.getContext('2d'), b=bump.getContext('2d'), r=rand(27);
 ctx.fillStyle='#343d34';ctx.fillRect(0,0,size,size);b.fillStyle='#262626';b.fillRect(0,0,size,size);
 const sx=16,sy=16;
 for(let row=-1;row<33;row++)for(let col=-1;col<33;col++){
  let x=(col+.5*(row&1))*sx,y=row*sy,rx=sx*(.44+r()*.035),ry=sy*(.46+r()*.04),tone=56+Math.floor(r()*19);
  const shape=c=>{c.beginPath();c.moveTo(x-rx,y-ry*.36);c.quadraticCurveTo(x-rx*.65,y-ry,x,y-ry);c.quadraticCurveTo(x+rx*.8,y-ry,x+rx,y-ry*.28);c.quadraticCurveTo(x+rx*.82,y+ry*.62,x,y+ry);c.quadraticCurveTo(x-rx*.83,y+ry*.63,x-rx,y-ry*.36);c.closePath()};
  let g=ctx.createRadialGradient(x-rx*.15,y-ry*.35,1,x,y,rx*1.15);
  g.addColorStop(0,'rgb('+ (tone+10)+','+(tone+17)+','+(tone+7)+')');g.addColorStop(.6,'rgb('+tone+','+(tone+6)+','+(tone-4)+')');g.addColorStop(1,'rgb('+(tone-13)+','+(tone-10)+','+(tone-16)+')');
  shape(ctx);ctx.fillStyle=g;ctx.fill();
  let h=b.createRadialGradient(x,y-ry*.22,1,x,y,rx*1.1);h.addColorStop(0,'#bdbdbd');h.addColorStop(.56,'#828282');h.addColorStop(1,'#292929');shape(b);b.fillStyle=h;b.fill();
  for(let i=0;i<7;i++){ctx.fillStyle=r()<.5?'#abb98b17':'#14181122';ctx.fillRect(x+(r()-.5)*rx,y+(r()-.5)*ry,1.3,1.3)}
 }
 const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;
 const bm=new THREE.CanvasTexture(bump);bm.wrapS=bm.wrapT=THREE.RepeatWrapping;bm.anisotropy=4;
 return {tex,bm};
}
function wingTexture(){
 const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),r=rand(81);
 let g=x.createLinearGradient(0,0,256,256);g.addColorStop(0,'#756452');g.addColorStop(.48,'#4d362d');g.addColorStop(1,'#2d2421');x.fillStyle=g;x.fillRect(0,0,256,256);
 for(let j=0;j<8500;j++){x.fillStyle=r()<.5?'#c29b7d14':'#08060518';x.fillRect(r()*256,r()*256,1+r()*2,1+r()*2)}
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
function materials(){
 const {tex,bm}=skinTextures();
 return {
  skin:new THREE.MeshStandardMaterial({color:0xb2c4ad,map:tex,bumpMap:bm,bumpScale:.008,roughness:.73,metalness:.03}),
  light:new THREE.MeshStandardMaterial({color:0xd7c39a,map:tex,bumpMap:bm,bumpScale:.005,roughness:.77}),
  dark:new THREE.MeshStandardMaterial({color:0x66765d,map:tex,bumpMap:bm,bumpScale:.005,roughness:.82}),
  plate:new THREE.MeshStandardMaterial({color:0x596554,roughness:.63,metalness:.04,bumpMap:bm,bumpScale:.002}),
  horn:new THREE.MeshStandardMaterial({color:0x94836a,roughness:.62,bumpMap:bm,bumpScale:.0018}),
  claw:new THREE.MeshStandardMaterial({color:0xaea48b,roughness:.49}),
  membrane:new THREE.MeshStandardMaterial({color:0xab9180,map:wingTexture(),roughness:.84,side:THREE.DoubleSide}),
  eye:new THREE.MeshPhysicalMaterial({color:0x97702d,roughness:.18,metalness:.06,clearcoat:1,clearcoatRoughness:.1}),
  iris:new THREE.MeshPhysicalMaterial({color:0xd9ab4b,roughness:.19,clearcoat:1}),
  pupil:new THREE.MeshPhysicalMaterial({color:0x080a07,roughness:.1,clearcoat:1}),
  black:new THREE.MeshStandardMaterial({color:0x10150f,roughness:.7}),
  mouth:new THREE.MeshStandardMaterial({color:0x2e1c18,roughness:.69}),
 };
}
const unitSphere=new THREE.SphereGeometry(1,24,16);
function ell(parent,mat,pos,scale,rot){
 const o=new THREE.Mesh(unitSphere,mat);o.position.set(...pos);o.scale.set(...scale);if(rot)o.rotation.set(...rot);
 o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;
}
function sweepGeom(points,radii,segments=30,sides=18){
 const geo=new THREE.BufferGeometry(),positions=new Float32Array((segments+1)*(sides+1)*3),uvs=new Float32Array((segments+1)*(sides+1)*2),indices=[];
 for(let i=0;i<=segments;i++)for(let j=0;j<=sides;j++){let id=i*(sides+1)+j;uvs[id*2]=j/sides;uvs[id*2+1]=i/segments;if(i<segments&&j<sides){let a=id,b=id+sides+1;indices.push(a,a+1,b,a+1,b+1,b)}}
 const bottom=0,top=segments*(sides+1);for(let k=1;k<sides-1;k++)indices.push(bottom,bottom+k+1,bottom+k,top,top+k,top+k+1);
 geo.setAttribute('position',new THREE.BufferAttribute(positions,3));geo.setAttribute('uv',new THREE.BufferAttribute(uvs,2));geo.setIndex(indices);
 updateSweep(geo,points,radii,segments,sides);return geo;
}
function updateSweep(g,points,radii,segments,sides){
 const curve=new THREE.CatmullRomCurve3(points.map(p=>Array.isArray(p)?V(...p):p),false,'centripetal'),a=g.attributes.position;
 for(let i=0;i<=segments;i++){
  let t=i/segments,p=curve.getPoint(t),dir=curve.getTangent(t).normalize(),ref=Math.abs(dir.x)>.94?V(0,0,1):V(1,0,0);
  let ex=ref.addScaledVector(dir,-ref.dot(dir)).normalize(),ey=V().crossVectors(dir,ex).normalize();
  let j=Math.min(radii.length-2,Math.floor(t*(radii.length-1))),f=t*(radii.length-1)-j,rx=mix(radii[j][0],radii[j+1][0],f),ry=mix(radii[j][1],radii[j+1][1],f);
  for(let k=0;k<=sides;k++){let ang=k/sides*Math.PI*2,px=p.clone().addScaledVector(ex,Math.cos(ang)*rx).addScaledVector(ey,Math.sin(ang)*ry);a.setXYZ(i*(sides+1)+k,px.x,px.y,px.z)}
 }
 a.needsUpdate=true;g.computeVertexNormals();g.computeBoundingSphere();return curve;
}
function sweep(parent,mat,points,radii,segments=30,sides=18){const o=new THREE.Mesh(sweepGeom(points,radii,segments,sides),mat);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o}
function group(p,x=0,y=0,z=0){const o=new THREE.Group();o.position.set(x,y,z);p.add(o);return o;}
function plate(p,mat,x,y,z,rx,ry,rz,tilt=0){const o=ell(p,mat,[x,y,z],[rx,ry,rz]);o.rotation.x=tilt;return o}
function spike(p,mat,at,end,width){const a=V(...at),b=V(...end),mid=a.clone().lerp(b,.5).add(V(0,.002,-.008));return sweep(p,mat,[a,mid,b],[[width,width*.72],[width*.52,width*.4],[.0006,.0006]],10,9)}
function wingMesh(parent,mat,wrist,a,b,notch){
 // Thin, gently curved membrane between finger ribs; scalloped trailing margin.
 let positions=[],uv=[],indices=[],steps=15,rings=9;
 const W=V(...wrist),A=V(...a),B=V(...b),C=A.clone().lerp(B,.5);C.lerp(W,notch);
 for(let i=0;i<=rings;i++){const t=i/rings;for(let j=0;j<=steps;j++){
  let s=j/steps,edge=A.clone().multiplyScalar((1-s)**2).addScaledVector(C,2*s*(1-s)).addScaledVector(B,s*s);
  let p=W.clone().lerp(edge,t);p.y-=Math.sin(t*Math.PI)*Math.sin(s*Math.PI)*.018;
  positions.push(p.x,p.y,p.z);uv.push(s,t);
  if(i<rings&&j<steps){let k=i*(steps+1)+j,l=k+steps+1;indices.push(k,l,k+1,k+1,l,l+1)}
 }}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();
 const o=new THREE.Mesh(g,mat);o.castShadow=true;o.receiveShadow=true;parent.add(o);
}

function mergeRigidMeshes(parent){
 // Merge static parts of each articulated group by material; fewer draw calls on mobile.
 for(const child of [...parent.children])if(child.isGroup)mergeRigidMeshes(child);
 const byMat=new Map();
 for(const child of parent.children)if(child.isMesh&&!Array.isArray(child.material)){
  if(!byMat.has(child.material))byMat.set(child.material,[]);
  byMat.get(child.material).push(child);
 }
 for(const [mat,parts] of byMat){
  if(parts.length<2)continue;
  let verts=0,inds=0;
  for(const m of parts){verts+=m.geometry.attributes.position.count;inds+=m.geometry.index?.count??m.geometry.attributes.position.count}
  const p=new Float32Array(verts*3),n=new Float32Array(verts*3),uv=new Float32Array(verts*2),indices=new Uint32Array(inds);let v=0,f=0;
  for(const m of parts){
   m.updateMatrix();const g=m.geometry.clone().applyMatrix4(m.matrix),a=g.attributes,count=a.position.count;
   p.set(a.position.array,v*3);n.set(a.normal.array,v*3);if(a.uv)uv.set(a.uv.array,v*2);
   if(g.index){for(let i=0;i<g.index.count;i++)indices[f++]=g.index.array[i]+v}else{for(let i=0;i<count;i++)indices[f++]=i+v}
   v+=count;g.dispose();parent.remove(m)
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.BufferAttribute(p,3));geometry.setAttribute('normal',new THREE.BufferAttribute(n,3));geometry.setAttribute('uv',new THREE.BufferAttribute(uv,2));geometry.setIndex(new THREE.BufferAttribute(indices,1));geometry.computeBoundingSphere();
  const mesh=new THREE.Mesh(geometry,mat);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh)
 }
}

export function makeDragon(){
 const m=materials(),root=new THREE.Group(),body=group(root,0,.225,0),legs=[],wings=[],eyes=[],tailSpines=[];
 // Continuous ribcage, shoulder, rump and finely overlapping belly scutes.
 sweep(body,m.skin,[[0,-.01,-.235],[0,0,-.17],[0,.018,-.07],[0,.007,.085],[0,.012,.177],[0,.015,.22]],[[.018,.022],[.079,.08],[.105,.115],[.091,.105],[.059,.07],[.016,.025]],50,30);
 sweep(body,m.light,[[0,-.034,-.17],[0,-.072,-.08],[0,-.077,.025],[0,-.048,.13],[0,-.02,.2]],[[.02,.009],[.059,.026],[.064,.027],[.053,.02],[.008,.005]],32,20);
 for(let i=0;i<12;i++){let z=-.126+i*.023,y=-.09+.030*Math.pow((z-.01)/.19,2);plate(body,m.light,0,y,z,.055*(1-.27*Math.abs(z)/.2),.009,.0155)}
 for(let i=0;i<10;i++){let z=-.195+i*.037,y=.075+.045*Math.sin((i+.4)/10*Math.PI);spike(body,m.horn,[0,y,z],[0,y+.024+(i<4?.008:0),z-.023],.014)}
 // Neck/head pivot; narrow muzzle, differentiated jaw, scales, orbital ridges and horns.
 const neck=group(body,0,.018,.135);
 sweep(neck,m.skin,[[0,0,-.016],[0,.055,.036],[0,.108,.061],[0,.16,.07],[0,.182,.09]],[[.068,.063],[.063,.067],[.051,.052],[.046,.05],[.035,.035]],40,24);
 for(let i=0;i<7;i++){let y=.025+i*.02,z=.035+i*.011;plate(neck,m.light,0,y,z+.048,.039,.011,.009,-.65)}
 for(let i=0;i<5;i++){let y=.05+i*.026,z=.02+i*.01;spike(neck,m.horn,[0,y,z-.066],[0,y+.014,z-.087],.009)}
 const head=group(neck,0,.166,.078);
 sweep(head,m.skin,[[0,.004,-.073],[0,.023,-.039],[0,.019,.012],[0,-.002,.06],[0,-.009,.104],[0,-.016,.13]],[[.015,.022],[.068,.057],[.075,.052],[.056,.034],[.044,.022],[.027,.012]],44,30);
 // Broad reptilian brow, cheek and nose bridge; not a round toy head.
 for(const sign of [-1,1]){
  ell(head,m.dark,[sign*.052,.008,-.016],[.027,.035,.067],[0,sign*.11,sign*.16]);
  sweep(head,m.plate,[[sign*.031,.041,-.045],[sign*.063,.05,-.008],[sign*.063,.035,.043],[sign*.037,.017,.076]],[[.008,.009],[.013,.013],[.011,.007],[.003,.004]],24,12);
  ell(head,m.black,[sign*.031,-.008,.111],[.010,.006,.0065],[.2,sign*.45,0]);
  const eye=group(head,sign*.064,.025,.017);eye.quaternion.setFromUnitVectors(V(0,0,1),V(sign*.85,.09,.5).normalize());
  ell(eye,m.black,[0,0,0],[.0178,.014,.010]);ell(eye,m.eye,[0,0,.003],[.0149,.0117,.009]);ell(eye,m.iris,[0,0,.0101],[.0094,.0095,.003]);ell(eye,m.pupil,[0,0,.0128],[.0031,.009,.0016]);eyes.push(eye);
  // Original swept-back horns with textured ridges and pointy ear fins.
  sweep(head,m.horn,[[sign*.047,.042,-.035],[sign*.067,.081,-.075],[sign*.073,.121,-.105],[sign*.065,.14,-.133]],[[.019,.017],[.014,.012],[.007,.007],[.0006,.0006]],28,16);
  for(let i=0;i<3;i++)ell(head,m.plate,[sign*(.052+.005*i),.050+.015*i,-.047-.014*i],[.017-i*.003,.014-i*.002,.014-i*.002],[.2,0,sign*.22]);
  sweep(head,m.skin,[[sign*.056,.004,-.054],[sign*.093,.033,-.092],[sign*.11,.052,-.126]],[[.022,.013],[.018,.008],[.001,.001]],18,13);
  for(let i=0;i<5;i++){let z=-.034+i*.025,x=sign*(.056-.014*i/4);ell(head,m.plate,[x,-.015,z],[.006,.006,.012],[0,sign*.23,0])}
 }
 const jaw=group(head,0,-.028,-.041);
 sweep(jaw,m.light,[[0,0,0],[0,-.013,.035],[0,-.013,.089],[0,-.006,.136],[0,.003,.16]],[[.032,.012],[.055,.021],[.043,.016],[.034,.012],[.015,.006]],34,24);
 ell(jaw,m.mouth,[0,.001,.079],[.038,.004,.063]);
 for(const sign of [-1,1])for(let i=0;i<5;i++){let z=.053+i*.019,x=sign*(.042-i*.003);spike(jaw,m.claw,[x,.004,z],[x,.016+(i===0?.004:0),z+.002],.004)}
 for(let i=0;i<6;i++){let z=.006+i*.021;ell(jaw,m.plate,[0,-.02+z*.037,z],[.032-i*.002,.005,.012])}
 // Four functional legs with articulated shoulder, elbow/hock and toes.
 for(const front of [true,false])for(const side of [-1,1]){
  let shoulder=group(body,side*(front?.068:.074),-.01,front?.122:-.135);
  if(front){
   sweep(shoulder,m.skin,[[0,0,0],[side*.031,-.035,-.012],[side*.040,-.081,-.029]],[[.036,.041],[.031,.032],[.024,.026]],22,20);
  }else{
   sweep(shoulder,m.skin,[[0,0,0],[side*.035,-.028,.029],[side*.050,-.078,.020]],[[.043,.052],[.043,.046],[.027,.031]],24,20);
  }
  let shin=group(shoulder,side*(front?.04:.05),front?-.081:-.078,front?-.029:.020);
  sweep(shin,m.dark,[[0,0,0],[side*.006,-.051,.016],[side*.01,-.107,front?.024:-.022]],[[.026,.028],[.020,.021],[.017,.016]],22,16);
  let foot=group(shin,side*.01,-.107,front?.024:-.022);
  ell(foot,m.skin,[0,-.005,.012],[.030,.022,.047],[0,side*.1,0]);
  for(let j=-1;j<=1;j++){
   const x=j*.019,l=.033-.005*Math.abs(j);
   sweep(foot,m.skin,[[x,-.010,.024],[x+j*.008,-.016,.045],[x+j*.012,-.018,.045+l/2]],[[.011,.009],[.008,.007],[.005,.005]],14,12);
   spike(foot,m.claw,[x+j*.012,-.018,.045+l/2],[x+j*.014,-.025,.07+l/2],.006);
  }
  spike(foot,m.claw,[side*.022,-.005,-.006],[side*.042,-.017,-.023],.006);
  legs.push({shoulder,shin,foot,front,side});
 }
 // Long tapering, smoothly undulating tail and a row of small dorsal scutes.
 const tail=group(body,0,-.012,-.168);
 const tp=(t,time=0,amp=1)=>V(Math.sin(t*2.3+time*1.3)*.115*t*amp, .008-.105*Math.sin(t*Math.PI*.87)+.025*t*t,-.01-.46*t);
 const tailR=[[.071,.076],[.061,.064],[.043,.045],[.029,.032],[.017,.018],[.007,.008],[.001,.001]];
 const tailPoints=Array.from({length:7},(_,i)=>tp(i/6,0,0));
 const tailGeo=sweepGeom(tailPoints,tailR,36,20),tailMesh=new THREE.Mesh(tailGeo,m.skin);tailMesh.castShadow=true;tailMesh.receiveShadow=true;tail.add(tailMesh);
 for(let i=0;i<12;i++){const t=.04+i*.069,p=group(tail);let size=.024*(1-t)+.004;spike(p,m.horn,[0,0,0],[0,size,-size*.72],size*.49);tailSpines.push({p,t})}
 // Two bat-like wings, scalloped organic membranes and long finger bones.
 for(const sign of [-1,1]){
  const hinge=group(body,sign*.074,.067,.04),wing=group(hinge);wing.scale.x=sign;
  const rootp=[0,0,0],wrist=[.192,.15,.016],tips=[[.379,.145,-.058],[.365,.07,-.19],[.270,.025,-.282],[.134,.003,-.25],[.028,-.012,-.16]];
  sweep(wing,m.skin,[rootp,[.092,.099,.026],wrist],[[.026,.025],[.018,.02],[.013,.013]],26,15);
  wingMesh(wing,m.membrane,wrist,rootp,tips[4],.08);
  for(let i=0;i<tips.length-1;i++)wingMesh(wing,m.membrane,wrist,tips[i],tips[i+1],.29);
  for(let i=0;i<tips.length;i++){
   const tip=tips[i],mid=V(...wrist).lerp(V(...tip),.5);mid.y+=.018;
   sweep(wing,m.skin,[wrist,mid,tip],[[.012,.009],[.0065,.005],[.0014,.0014]],24,12);
   if(i<3)spike(wing,m.horn,tip,[tip[0]+.012,tip[1]-.008,tip[2]-.018],.004);
  }
  // Leading edge triangle upper membrane.
  wingMesh(wing,m.membrane,wrist,[.043,.043,.012],tips[0],.03);
  spike(wing,m.claw,wrist,[wrist[0]+.011,wrist[1]+.035,wrist[2]+.018],.007);
  wings.push({hinge,sign});
 }
 const state={move:0,sleep:0,happy:0,eat:0,play:0,turn:0,jump:0},smooth={...state};let lastTail=-1;
 function animate(dt,t,desired={}){
  for(const k in smooth)smooth[k]=THREE.MathUtils.damp(smooth[k],desired[k]??0,k==='move'?8:5,dt);
  const {move,sleep,happy,eat,play,turn,jump}=smooth,phase=t*(move>.07?9.8:3.8),breath=Math.sin(t*2.6);
  body.position.y=.225-.059*sleep-.058*eat+.007*breath*(1-.4*sleep)+.008*Math.cos(phase*2)*move;
  body.rotation.z=.028*Math.sin(phase)*move+.018*turn;body.rotation.x=.035*Math.sin(phase)*move+.11*sleep;
  body.scale.set(1+.012*breath,1+.012*breath,1);
  neck.rotation.x=.18*sleep+1.00*eat-.14*happy+.06*Math.sin(t*1.6)+.055*move*Math.sin(phase);
  neck.rotation.y=.15*Math.sin(t*.95)*(1-move)*(1-sleep)+.12*turn;
  head.rotation.x=.19*sleep+.30*eat-.10*happy+.04*Math.sin(t*2.1);
  head.rotation.z=.08*Math.sin(t*2.8)*happy;head.rotation.y=.1*Math.sin(t*1.1)*(1-move);
  jaw.rotation.x=(.13+.10*Math.sin(t*11))*eat+.08*happy*Math.max(0,Math.sin(t*8));
  let blink=1-.96*Math.max(0,1-Math.abs((t%5.3)-4.88)/.11);blink*=1-.95*sleep;
  for(const eye of eyes)eye.scale.y=Math.max(.035,blink);
  for(const l of legs){
   let offset=(l.side===1)!==l.front?Math.PI:0,p=phase+offset;
   l.shoulder.rotation.x=move*.46*Math.sin(p)+(l.front?-.6:.55)*(sleep+.7*eat)+jump*(l.front?-.75:.55);
   l.shoulder.rotation.z=l.side*(.05+sleep*.47+eat*.29);
   l.shin.rotation.x=move*.33*Math.max(0,Math.cos(p))+(l.front?.7:-.7)*(sleep+.7*eat)+jump*(l.front?.8:-.85);
   l.foot.rotation.x=-l.shoulder.rotation.x-l.shin.rotation.x+.06*move*Math.sin(p);
  }
  for(const {hinge,sign} of wings){
   hinge.rotation.y=sign*(.47+.37*sleep-.18*happy);
   hinge.rotation.z=sign*(.53+.29*sleep+.08*Math.sin(t*2.3)*(1-sleep)-.3*happy*Math.sin(t*5.5)-.18*play-.28*jump*Math.sin(t*13));
   hinge.rotation.x=.08*Math.sin(t*1.4)+.1*move;
  }
  if(t-lastTail>.034){
   const pts=Array.from({length:7},(_,i)=>tp(i/6,t,.65+.6*move+.45*happy)),curve=updateSweep(tailGeo,pts,tailR,36,20);lastTail=t;
   for(const {p,t:u} of tailSpines){let pt=curve.getPoint(u);const j=Math.min(tailR.length-2,Math.floor(u*(tailR.length-1))),f=u*(tailR.length-1)-j;pt.y+=mix(tailR[j][1],tailR[j+1][1],f);p.position.copy(pt)}
  }
 }
 mergeRigidMeshes(root);animate(1,0,{});return {object:root,animate,head,body};
}
