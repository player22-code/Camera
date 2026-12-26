import * as THREE from 'three';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const CELL=.12, STEP=.12, FOOT=.13, BODY=.43, TTL=45;
const k=(x,z)=>Math.round(x/CELL)+','+Math.round(z/CELL);
const yclose=(a,b,e=.095)=>Math.abs(a-b)<e;
function segDistance(px,pz,a,b){
 const dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz,t=d2?clamp(((px-a.x)*dx+(pz-a.z)*dz)/d2,0,1):0;
 return Math.hypot(px-a.x-t*dx,pz-a.z-t*dz)
}
function inside(x,z,poly){
 let yes=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  let a=poly[i],b=poly[j];
  if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)yes=!yes
 }
 return yes
}
export const friendlyLabel=s=>({'floor':'chão','wall':'parede','ceiling':'teto','table':'mesa','dining table':'mesa','desk':'escrivaninha','bed':'cama','couch':'sofá','sofa':'sofá','chair':'cadeira','shelf':'prateleira','cabinet':'armário','door':'porta','window':'janela','tv':'TV','refrigerator':'geladeira','sink':'pia','counter':'bancada','bench':'banco'}[String(s||'').toLowerCase()]||'');
/**
 * Conservative local geometric map. Only measured hit points/depth/planes enter it.
 * Horizontal occupancy and vertical obstacles are separate. No guessed furniture hulls.
 */
export class SpatialMap{
 constructor(){this.cells=new Map();this.planes=new Map();this.now=0;this.depthActive=false;this.planeActive=false;this.hitActive=false;this.hits=0;this.epoch=0;this.lastPrune=0;this.pruneIterator=null;this.deadline=Infinity;this.depthCache=null;}
 clear(){this.cells.clear();this.planes.clear();this.depthActive=this.planeActive=this.hitActive=false;this.hits=0;this.epoch++;this.now=0;this.lastPrune=0;this.pruneIterator=null;this.depthCache=null}
 beginFrame(){this.deadline=performance.now()+9}
 budget(){return performance.now()<this.deadline}
 time(t){
  this.now=t;
  if(!this.pruneIterator&&(t-this.lastPrune>3||this.cells.size>4800)){this.lastPrune=t;this.pruneIterator=this.cells.entries()}
  if(this.pruneIterator)for(let i=0;i<90;i++){
   const next=this.pruneIterator.next();if(next.done){this.pruneIterator=null;break}
   const [key,c]=next.value;c.floor=c.floor.filter(a=>t-a.t<TTL);c.solid=c.solid.filter(a=>t-a.t<20);
   if(!c.floor.length&&!c.solid.length)this.cells.delete(key)
  }
  // Keep memory bounded on long walks; prune in small batches.
  for(let i=0;i<90&&this.cells.size>4800;i++)this.cells.delete(this.cells.keys().next().value)
 }
 add(p,normal,source='hit'){
  if(!Number.isFinite(p.x+p.y+p.z)||!normal||!Number.isFinite(normal.y))return;
  const key=k(p.x,p.z),c=this.cells.get(key)||{floor:[],solid:[]};
  let horizontal=normal.y>.73,arr=horizontal?c.floor:c.solid;
  let found=arr.find(a=>Math.abs(a.y-p.y)<.09);
  if(found){found.x=(found.x*3+p.x)/4;found.z=(found.z*3+p.z)/4;found.y=(found.y*3+p.y)/4;found.n=Math.min(10,found.n+1);found.t=this.now;found.source=source}
  else{arr.push({x:p.x,y:p.y,z:p.z,n:1,t:this.now,source});if(arr.length>10)arr.shift()}
  this.cells.set(key,c);if(source==='hit'){this.hitActive=true;this.hits++}
 }
 addPlane(id,poly,normal,label=''){
  if(poly.length<3||!poly.every(p=>Number.isFinite(p.x+p.y+p.z)))return;
  const y=poly.reduce((s,p)=>s+p.y,0)/poly.length,x=poly.reduce((s,p)=>s+p.x,0)/poly.length,z=poly.reduce((s,p)=>s+p.z,0)/poly.length;
  const minY=Math.min(...poly.map(p=>p.y)),maxY=Math.max(...poly.map(p=>p.y));
  const level=normal.y>.75&&maxY-minY<.18;
  const wall=Math.abs(normal.y)<.50&&maxY-minY>.18;
  const minX=Math.min(...poly.map(p=>p.x)),maxX=Math.max(...poly.map(p=>p.x)),minZ=Math.min(...poly.map(p=>p.z)),maxZ=Math.max(...poly.map(p=>p.z));
  const old=this.planes.get(id);
  this.planes.set(id,{poly,normal:normal.clone(),label:label||'',x,y,z,minX,maxX,minZ,maxZ,minY,maxY,level,wall,t:this.now,visionLabel:old?.visionLabel||'',visionT:old?.visionT||-Infinity});this.planeActive=true;
 }
 syncPlanes(active){
  // XR identifies current planes; remove stale/replaced planes rather than keeping ghost obstacles.
  for(const id of this.planes.keys())if(!active.has(id))this.planes.delete(id);
 }
 getNear(x,z){
  const ix=Math.round(x/CELL),iz=Math.round(z/CELL),out=[];
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){const c=this.cells.get((ix+a)+','+(iz+b));if(c)out.push(c)}
  return out;
 }
 support(x,z,y,eps=.10){
  for(const p of this.planes.values())if(p.level&&yclose(y,p.y,eps)&&x>=p.minX&&x<=p.maxX&&z>=p.minZ&&z<=p.maxZ&&inside(x,z,p.poly))return p.y;
  let best=null,dist=.102*.102,ix=Math.round(x/CELL),iz=Math.round(z/CELL);
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   const c=this.cells.get((ix+a)+','+(iz+b));if(!c)continue;
   for(const p of c.floor){const d=(x-p.x)**2+(z-p.z)**2;if(d<dist&&yclose(y,p.y,eps)&&p.n>=2){best=p.y;dist=d}}
  }
  return best;
 }
 clearance(p,r=FOOT,height=BODY){
  // Vertical plane segments and measured solid points intersect the character's swept body.
  for(const a of this.planes.values()){
   if(!a.wall||a.maxY<p.y+.035||a.minY>p.y+height||p.x<a.minX-r-.025||p.x>a.maxX+r+.025||p.z<a.minZ-r-.025||p.z>a.maxZ+r+.025)continue;
   for(let i=0;i<a.poly.length;i++)if(segDistance(p.x,p.z,a.poly[i],a.poly[(i+1)%a.poly.length])<r+.025)return false
  }
  for(const c of this.getNear(p.x,p.z)){
   for(const a of c.solid)if(a.n>=2&&this.now-a.t<20&&a.y>p.y+.045&&a.y<p.y+height&&(p.x-a.x)**2+(p.z-a.z)**2<(r+.035)**2)return false;
   for(const a of c.floor)if(a.n>=2&&a.y>p.y+.11&&a.y<p.y+height&&(p.x-a.x)**2+(p.z-a.z)**2<(r+.04)**2)return false;
  }
  for(const a of this.planes.values())if(a.level&&a.y>p.y+.10&&a.y<p.y+height&&inside(p.x,p.z,a.poly))return false;
  return true
 }
 supportFoot(p,r=FOOT){
  return this.support(p.x,p.z,p.y)!==null&&this.support(p.x+r,p.z,p.y)!==null&&this.support(p.x-r,p.z,p.y)!==null&&this.support(p.x,p.z+r,p.y)!==null&&this.support(p.x,p.z-r,p.y)!==null
 }
 stand(p,r=FOOT){return this.supportFoot(p,r)&&this.clearance(p,r)}
 canStep(a,b){
  const d=a.distanceTo(b);if(Math.abs(a.y-b.y)>.08)return false;
  const count=Math.max(1,Math.ceil(d/.055)),q=V();for(let i=1;i<=count;i++){q.copy(a).lerp(b,i/count);if(!this.stand(q))return false}
  return true
 }
 // Discrete pathfinding never treats unmapped cells as free. Short paths are checked continuously.
 path(start,goal,limit=620){
  if(!this.budget())return null;
  if(start.distanceTo(goal)<.026)return [goal.clone()];
  if(!yclose(start.y,goal.y,.075))return null;
  if(!this.stand(goal))return null;
  if(this.canStep(start,goal))return [goal.clone()];
  const toKey=p=>Math.round(p.x/STEP)+','+Math.round(p.z/STEP);
  const nodes=new Map(),startKey=toKey(start),goalKey=toKey(goal),open=[];
  const startNode={key:startKey,p:start.clone(),g:0,f:start.distanceTo(goal),parent:null};nodes.set(startKey,startNode);open.push(startNode);
  const closed=new Set();let n=0;
  const deadline=Math.min(this.deadline,performance.now()+5);
  while(open.length&&n++<Math.min(limit,110)&&performance.now()<deadline){
   open.sort((a,b)=>a.f-b.f);const cur=open.shift();if(closed.has(cur.key))continue;closed.add(cur.key);
   if(cur.p.distanceTo(goal)<STEP*1.2&&this.canStep(cur.p,goal)){
    const path=[goal.clone()];let a=cur;while(a.parent){path.unshift(a.p.clone());a=a.parent}return path
   }
   const [ix,iz]=cur.key.split(',').map(Number);
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
    const key=(ix+dx)+','+(iz+dz);if(closed.has(key))continue;
    const p=V((ix+dx)*STEP,start.y,(iz+dz)*STEP);if(p.distanceTo(start)>3.2||!this.canStep(cur.p,p))continue;
    const g=cur.g+p.distanceTo(cur.p),old=nodes.get(key);if(old&&old.g<=g)continue;const entry={key,p,g,f:g+p.distanceTo(goal),parent:cur};nodes.set(key,entry);open.push(entry)
   }
  }
  return null
 }
 candidates(origin,maxDist=1.7){
  const out=[],seen=new Set(),deadline=Math.min(this.deadline,performance.now()+5);
  const add=p=>{const id=k(p.x,p.z)+','+Math.round(p.y/.10);if(seen.has(id)||p.distanceTo(origin)>maxDist||Math.abs(p.y-origin.y)>.90)return;seen.add(id);if(this.stand(p))out.push(p)};
  // Check elevated landing sites first, so a large floor cannot crowd them out.
  const planes=[...this.planes.values()].filter(a=>a.level).sort((a,b)=>Math.abs(b.y-origin.y)-Math.abs(a.y-origin.y));
  for(const a of planes){
   if(performance.now()>deadline||out.length>=55)break;
   const loX=Math.max(origin.x-maxDist,a.minX),hiX=Math.min(origin.x+maxDist,a.maxX);
   const loZ=Math.max(origin.z-maxDist,a.minZ),hiZ=Math.min(origin.z+maxDist,a.maxZ);
   let n=0;const before=out.length;
   // Prefer the nearest area of the plane, then distribute points across its interior.
   add(V(clamp(origin.x,a.minX+.15,a.maxX-.15),a.y,clamp(origin.z,a.minZ+.15,a.maxZ-.15)));
   outer:for(let x=loX+.14;x<hiX;x+=.29)for(let z=loZ+.14;z<hiZ;z+=.29){
    if(++n>110||out.length-before>=22||performance.now()>deadline)break outer;
    add(V(x,a.y,z))
   }
  }
  const ix=Math.round(origin.x/CELL),iz=Math.round(origin.z/CELL),rad=Math.ceil(maxDist/CELL);
  // Neighboring cells only. Increment radius so close sites are always considered.
  outer:for(let r=1;r<=rad;r++)for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++){
   if(Math.max(Math.abs(x),Math.abs(z))!==r)continue;
   if(out.length>=65||performance.now()>deadline)break outer;
   const c=this.cells.get((ix+x)+','+(iz+z));if(!c)continue;
   for(const p of c.floor)if(p.n>=2)add(V(p.x,p.y,p.z))
  }
  return out
 }
 jumpPlan(start,end){
  if(!this.budget())return null;
  const rise=end.y-start.y,horiz=Math.hypot(end.x-start.x,end.z-start.z);
  if(horiz<.15||horiz>.82||rise>.85||rise<-.65||!this.stand(end)||!this.supportFoot(start,.09))return null;
  // Continuous trajectory, feet clear the lip before moving horizontally and descend over landing.
  const apex=Math.max(start.y,end.y)+.27;
  const point=t=>{
   const f=t<.23?0:t>.77?1:(t-.23)/.54;
   const q=start.clone().lerp(end,f);
   if(t<.36)q.y=THREE.MathUtils.lerp(start.y,apex,Math.sin((t/.36)*Math.PI/2));
   else if(t>.66)q.y=THREE.MathUtils.lerp(apex,end.y,1-Math.cos((t-.66)/.34*Math.PI/2));
   else q.y=apex;
   return q
  };
  for(let i=1;i<24;i++)if(!this.budget()||!this.clearance(point(i/24),.105,.29))return null;
  return {start:start.clone(),end:end.clone(),duration:.70+horiz*.30,point}
 }
 raySurface(ray,max=4){
  // Intersect measured horizontal surfaces and sampled cells. Never create a fake floor.
  let best=null,dist=max;
  if(Math.abs(ray.direction.y)<.02)return null;
  const tryY=y=>{
   const t=(y-ray.origin.y)/ray.direction.y;if(t<=.08||t>=dist)return;
   const p=ray.at(t,V());if(this.stand(p)){best=p;dist=t}
  };
  for(const a of this.planes.values())if(a.level)tryY(a.y);
  const tested=new Set(),q=V();
  for(let t=.08;t<dist;t+=.10){
   ray.at(t,q);const ix=Math.round(q.x/CELL),iz=Math.round(q.z/CELL);
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
    const key=(ix+a)+','+(iz+b);if(tested.has(key))continue;tested.add(key);
    const c=this.cells.get(key);if(c)for(const p of c.floor)if(p.n>=2)tryY(p.y);
   }
  }
  return best;
 }
 associateLabels(detections,snapshot){
  if(!snapshot)return;
  const surfaces=[...this.planes.values()].filter(a=>a.level);if(surfaces.length<2)return;
  const lowest=Math.min(...surfaces.map(a=>a.y)),view=snapshot.world.clone().invert(),projection=snapshot.projection;
  for(const detection of detections){
   if(!['dining table','bed','couch','chair','bench'].includes(detection.label)||detection.score<.50)continue;
   let best=null,score=0;
   for(const a of surfaces){
    if(a.label||a.y<lowest+.14)continue;
    const pts=[V(a.x,a.y,a.z),...a.poly].map(p=>{const q=p.clone().applyMatrix4(view);if(q.z>=-.1)return null;q.applyMatrix4(projection);return {x:(q.x+1)/2,y:(1-q.y)/2}}).filter(Boolean);
    if(!pts.length)continue;
    const inBox=q=>q.x>detection.x-.025&&q.x<detection.x+detection.w+.025&&q.y>detection.y-.025&&q.y<detection.y+detection.h+.025;
    const overlap=pts.filter(inBox).length/pts.length;
    if(overlap>score&&overlap>=.5){score=overlap;best=a}
   }
   if(best){best.visionLabel=detection.label;best.visionT=this.now}
  }
 }
 summary(){
  let horizontal=0,vertical=0,labels=new Set(),inferred=new Set();
  for(const p of this.planes.values()){if(p.level)horizontal++;if(p.wall)vertical++;const name=friendlyLabel(p.label);if(name)labels.add(name);const inferredName=friendlyLabel(p.visionLabel);if(inferredName&&this.now-p.visionT<12)inferred.add(inferredName)}
  // Measured areas from unique floor cells (not object count).
  let surveyed=0,high=0;for(const c of this.cells.values())if(c.floor.some(p=>p.n>=2)){surveyed++;high+=c.solid.some(p=>p.n>=2)?1:0}
  return {horizontal,vertical,surveyed,area:surveyed*CELL*CELL,labels:[...labels],inferred:[...inferred],depth:this.depthActive,planes:this.planeActive,hits:this.hitActive}
 }
}
// Build geometry directly from device depth. Coordinates are normalized camera-view coordinates.
export function sampleDepth(frame,view,map,handBoxes=[],onMesh=null){
 let info;try{info=frame.getDepthInformation(view)}catch{return false}if(!info)return false;
 const w=22,h=16,n=w*h;
 const cache=map.depthCache??=( {grid:Array.from({length:n},()=>({p:V(),d:0})),triangles:new Float32Array((w-1)*(h-1)*18),inverse:new THREE.Matrix4(),world:new THREE.Matrix4(),cam:V(),norm:V(),diff:V(),other:V()} );
 const {grid,triangles,inverse,world,cam,norm,diff,other}=cache;
 inverse.fromArray(view.projectionMatrix).invert();world.fromArray(view.transform.matrix);cam.setFromMatrixPosition(world);
 // CPU depth is already a contiguous buffer. Avoid hundreds of costly API calls.
 let raw=null,transform=null,factor=1,dw=0,dh=0;
 try{
  const data=info.data;dw=info.width;dh=info.height;factor=info.rawValueToMeters;transform=info.normDepthBufferFromNormView?.matrix;
  if(data&&dw&&dh&&transform&&factor>0){
   if(data.byteLength===dw*dh*2)raw=new Uint16Array(data);
   else if(data.byteLength===dw*dh*4)raw=new Float32Array(data);
  }
 }catch{}
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=(i+.5)/w,v=(j+.5)/h,q=grid[j*w+i];q.d=0;
  if(handBoxes.some(b=>u>=b.x&&u<=b.x+b.w&&v>=b.y&&v<=b.y+b.h))continue;
  let d=0;
  if(raw){
   const invW=1/(transform[3]*u+transform[7]*v+transform[15]);
   const x=Math.floor((transform[0]*u+transform[4]*v+transform[12])*invW*dw);
   const y=Math.floor((transform[1]*u+transform[5]*v+transform[13])*invW*dh);
   if(x>=0&&x<dw&&y>=0&&y<dh)d=raw[y*dw+x]*factor;
  }else try{d=info.getDepthInMeters(u,v)}catch{}
  if(!Number.isFinite(d)||d<.18||d>4.8)continue;
  q.p.set(u*2-1,1-v*2,.1).applyMatrix4(inverse).multiplyScalar(d/Math.max(.0001,-q.p.z)).applyMatrix4(world);q.d=d;
 }
 let count=0;
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
  const q=grid[j*w+i],a=grid[j*w+i-1],b=grid[j*w+i+1],c=grid[(j-1)*w+i],d=grid[(j+1)*w+i],edge=.17+q.d*.08;
  if(!q.d||!a.d||!b.d||!c.d||!d.d||Math.abs(a.d-q.d)>edge||Math.abs(b.d-q.d)>edge||Math.abs(c.d-q.d)>edge||Math.abs(d.d-q.d)>edge)continue;
  norm.subVectors(b.p,a.p).cross(diff.subVectors(d.p,c.p)).normalize();if(norm.lengthSq()<.5)continue;
  if(norm.dot(other.subVectors(cam,q.p))<0)norm.negate();
  map.add(q.p,norm,'depth');count++;
 }
 if(count>8){
  map.depthActive=true;
  if(onMesh){
   let offset=0;
   const emit=(a,b,c)=>{
    if(!a.d||!b.d||!c.d||Math.max(a.d,b.d,c.d)-Math.min(a.d,b.d,c.d)>.16+Math.min(a.d,b.d,c.d)*.065)return;
    triangles[offset++]=a.p.x;triangles[offset++]=a.p.y;triangles[offset++]=a.p.z;
    triangles[offset++]=b.p.x;triangles[offset++]=b.p.y;triangles[offset++]=b.p.z;
    triangles[offset++]=c.p.x;triangles[offset++]=c.p.y;triangles[offset++]=c.p.z;
   };
   for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){const a=grid[j*w+i],b=grid[j*w+i+1],c=grid[(j+1)*w+i],d=grid[(j+1)*w+i+1];emit(a,b,c);emit(b,d,c)}
   onMesh(triangles.subarray(0,offset))
  }
  return true;
 }
 if(onMesh)onMesh([]);
 return false;
}
