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
 constructor(){this.cells=new Map();this.planes=new Map();this.now=0;this.depthActive=false;this.planeActive=false;this.hitActive=false;this.hits=0;this.epoch=0;this.lastPrune=0;}
 clear(){this.cells.clear();this.planes.clear();this.depthActive=this.planeActive=this.hitActive=false;this.hits=0;this.epoch++;this.now=0}
 time(t){this.now=t;if(t-this.lastPrune>3){this.lastPrune=t;for(const [key,c] of this.cells){c.floor=c.floor.filter(a=>t-a.t<TTL);c.solid=c.solid.filter(a=>t-a.t<20);if(!c.floor.length&&!c.solid.length)this.cells.delete(key)}if(this.cells.size>9000){let n=this.cells.size-8000;for(const key of this.cells.keys()){this.cells.delete(key);if(--n<=0)break}}}}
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
  const old=this.planes.get(id);
  this.planes.set(id,{poly,normal:normal.clone(),label:label||'',x,y,z,minY,maxY,level,wall,t:this.now,visionLabel:old?.visionLabel||'',visionT:old?.visionT||-Infinity});this.planeActive=true;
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
  for(const p of this.planes.values())if(p.level&&yclose(y,p.y,eps)&&inside(x,z,p.poly))return p.y;
  let best=null,dist=Infinity;
  for(const c of this.getNear(x,z))for(const p of c.floor){
   const d=Math.hypot(x-p.x,z-p.z);
   if(d<.102&&d<dist&&yclose(y,p.y,eps)&&p.n>=2){best=p.y;dist=d}
  }
  return best;
 }
 clearance(p,r=FOOT,height=BODY){
  // Vertical plane segments and measured solid points intersect the character's swept body.
  for(const a of this.planes.values()){
   if(!a.wall||a.maxY<p.y+.035||a.minY>p.y+height)continue;
   for(let i=0;i<a.poly.length;i++)if(segDistance(p.x,p.z,a.poly[i],a.poly[(i+1)%a.poly.length])<r+.025)return false
  }
  for(const c of this.getNear(p.x,p.z)){
   for(const a of c.solid)if(a.n>=2&&this.now-a.t<20&&a.y>p.y+.045&&a.y<p.y+height&&Math.hypot(p.x-a.x,p.z-a.z)<r+.035)return false;
   for(const a of c.floor)if(a.n>=2&&a.y>p.y+.11&&a.y<p.y+height&&Math.hypot(p.x-a.x,p.z-a.z)<r+.04)return false;
  }
  for(const a of this.planes.values())if(a.level&&a.y>p.y+.10&&a.y<p.y+height&&inside(p.x,p.z,a.poly))return false;
  return true
 }
 supportFoot(p,r=FOOT){
  if(this.support(p.x,p.z,p.y)===null)return false;
  for(const [x,z] of [[r,0],[-r,0],[0,r],[0,-r]])if(this.support(p.x+x,p.z+z,p.y)===null)return false;
  return true
 }
 stand(p,r=FOOT){return this.supportFoot(p,r)&&this.clearance(p,r)}
 canStep(a,b){
  const d=a.distanceTo(b);if(Math.abs(a.y-b.y)>.08)return false;
  for(let i=1;i<=Math.max(1,Math.ceil(d/.048));i++){const t=i/Math.max(1,Math.ceil(d/.048)),q=a.clone().lerp(b,t);if(!this.stand(q))return false}
  return true
 }
 // Discrete pathfinding never treats unmapped cells as free. Short paths are checked continuously.
 path(start,goal,limit=620){
  if(start.distanceTo(goal)<.026)return [goal.clone()];
  if(!yclose(start.y,goal.y,.075))return null;
  if(!this.stand(goal))return null;
  if(this.canStep(start,goal))return [goal.clone()];
  const toKey=p=>Math.round(p.x/STEP)+','+Math.round(p.z/STEP);
  const nodes=new Map(),startKey=toKey(start),goalKey=toKey(goal),open=[];
  const startNode={key:startKey,p:start.clone(),g:0,f:start.distanceTo(goal),parent:null};nodes.set(startKey,startNode);open.push(startNode);
  const closed=new Set();let n=0;
  while(open.length&&n++<limit){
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
  const out=[],seen=new Set(),add=p=>{const id=k(p.x,p.z)+','+Math.round(p.y/.10);if(seen.has(id)||p.distanceTo(origin)>maxDist||Math.abs(p.y-origin.y)>.90)return;seen.add(id);if(this.stand(p))out.push(p)};
  // Known polygon interiors provide candidate landing sites, without extrapolation beyond their edges.
  for(const a of this.planes.values())if(a.level){
   const loX=Math.max(origin.x-maxDist,Math.min(...a.poly.map(p=>p.x))),hiX=Math.min(origin.x+maxDist,Math.max(...a.poly.map(p=>p.x)));
   const loZ=Math.max(origin.z-maxDist,Math.min(...a.poly.map(p=>p.z))),hiZ=Math.min(origin.z+maxDist,Math.max(...a.poly.map(p=>p.z)));
   for(let x=loX+.11;x<hiX;x+=.25)for(let z=loZ+.11;z<hiZ;z+=.25)add(V(x,a.y,z))
  }
  for(const c of this.cells.values())for(const p of c.floor)if(p.n>=2)add(V(p.x,p.y,p.z));
  return out
 }
 jumpPlan(start,end){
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
  for(let i=1;i<24;i++)if(!this.clearance(point(i/24),.105,.29))return null;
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
  const levels=new Set();for(const c of this.cells.values())for(const p of c.floor)if(p.n>=2)levels.add(Math.round(p.y/.06)*.06);
  for(const y of levels)tryY(y);return best;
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
 const inverse=new THREE.Matrix4().fromArray(view.projectionMatrix).invert(),world=new THREE.Matrix4().fromArray(view.transform.matrix);
 const w=27,h=20,grid=[];
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const u=(i+.5)/w,v=(j+.5)/h;let d=0;
  if(handBoxes.some(b=>u>=b.x&&u<=b.x+b.w&&v>=b.y&&v<=b.y+b.h)){grid.push(null);continue}
  try{d=info.getDepthInMeters(u,v)}catch{}
  if(!Number.isFinite(d)||d<.18||d>4.8){grid.push(null);continue}
  const p=V(u*2-1,1-v*2,.1).applyMatrix4(inverse);p.multiplyScalar(d/Math.max(.0001,-p.z));p.applyMatrix4(world);
  grid.push({p,d});
 }
 let count=0;
 for(let j=1;j<h-1;j++)for(let i=1;i<w-1;i++){
  const q=grid[j*w+i],a=grid[j*w+i-1],b=grid[j*w+i+1],c=grid[(j-1)*w+i],d=grid[(j+1)*w+i];
  if(!q||!a||!b||!c||!d||[a,b,c,d].some(x=>Math.abs(x.d-q.d)>.17+q.d*.08))continue;
  const norm=b.p.clone().sub(a.p).cross(d.p.clone().sub(c.p)).normalize();if(norm.lengthSq()<.5)continue;
  // Only upward-facing support (towards a camera above it); ceilings remain non-walkable.
  const cam=V().setFromMatrixPosition(world);if(norm.dot(cam.sub(q.p))<0)norm.negate();
  map.add(q.p,norm,'depth');count++;
 }
 if(count>8){
  map.depthActive=true;
  if(onMesh){
   const triangles=[];
   const emit=(a,b,c)=>{
    if(!a||!b||!c||Math.max(a.d,b.d,c.d)-Math.min(a.d,b.d,c.d)>.16+Math.min(a.d,b.d,c.d)*.065)return;
    for(const v of [a.p,b.p,c.p])triangles.push(v.x,v.y,v.z)
   };
   for(let j=0;j<h-1;j++)for(let i=0;i<w-1;i++){const a=grid[j*w+i],b=grid[j*w+i+1],c=grid[(j+1)*w+i],d=grid[(j+1)*w+i+1];emit(a,b,c);emit(b,d,c)}
   onMesh(triangles)
  }
  return true;
 }
 if(onMesh)onMesh([]);
 return false;
}
