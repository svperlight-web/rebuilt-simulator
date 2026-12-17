// Local-frame Rapier cargo physics; the field state remains authoritative
// for ball identity, scoring, and the held/free transition.
import {createHopperWorld,hopperBounds,hopperHeights,hopperNetPose,intakePath} from './detailed-fuel-flow.js?v=physics9'
export {intakePath}
const stepTime=1/120,radius=.075
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const zero={x:0,y:0,z:0}
class Point {
 constructor(x,y,z){this.set(x,y,z)}
 set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
 distanceToSquared(o){return (this.x-o.x)**2+(this.y-o.y)**2+(this.z-o.z)**2}
}
export function createDetailedHopper(R,id,{foam=true,solverIterations=10}={}){
 const bin=hopperBounds(id),wall=bin.max[0]
 const particles=new Map(),ordered=[],guides=new Map(),reservations=new WeakMap()
 const world=createHopperWorld(R,bin,stepTime,{foam,solverIterations})
 const [,lift,transfer]=intakePath(id)
 let elapsed=0,bank=0,vx=null,vz=null,lastTurn=null,ax=0,az=0,turnAcceleration=0
 function setup(s){
  bin.pose=clamp(s.deploy??0,0,1)
  if(!bin.net)return
  bin.netPose=hopperNetPose(id,bin.pose)
  bin.extension=bin.netPose.extension
  bin.max[0]=wall+bin.extension*bin.travel
 }
 function candidate(s,incoming=null,preload=false){
  setup(s)
  const r=radius-.002, min=bin.min,max=bin.max
  const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw)
  const side=incoming?(incoming.x-s.x)*cos+(incoming.z-s.z)*sin:transfer[2]
  const target=preload?[min[0],min[1],0]:[transfer[0],transfer[1]+.07,side]
  let best=null,bestCost=Infinity
  const startX=min[0]+r,startZ=min[2]+r,endX=max[0]-r,endZ=max[2]-r
  const desiredSpacing=preload?radius*1.94:radius*(foam?1.92:2.02)
  const nx=Math.ceil(Math.max(0,(endX-startX)/.049)),nz=Math.ceil(Math.max(0,(endZ-startZ)/.055))
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
   const x=startX+(endX-startX)*(nx?i/nx:0),z=startZ+(endZ-startZ)*(nz?j/nz:0)
   const [lo,hi]=hopperHeights(bin,x,r,z)
   if(lo>hi+.0001)continue
   const ny=Math.ceil((hi-lo)/.06)
   for(let k=0;k<=ny;k++){
    const y=lo+(hi-lo)*(ny?k/ny:0)
    const route=Math.hypot(x-target[0],y-target[1],z-target[2])
    if(!preload&&route>.38)continue
    let overlap=0
    for(const {local:p} of ordered)overlap=Math.max(overlap,desiredSpacing**2-((x-p.x)**2+(y-p.y)**2+(z-p.z)**2))
    if(!preload&&overlap>0)continue
    const cost=route+overlap*100
    if(cost<bestCost){bestCost=cost;best=new Point(x,y,z)}
   }
  }
  return best
 }
 function add(b,s,preload){
  const pending=reservations.get(b)
  reservations.delete(b)
  const p=pending?.count===ordered.length&&pending?.time===s.time&&pending?.pose===s.deploy?pending.point:candidate(s,b,preload)
  const local=p??(preload?new Point((bin.min[0]+bin.max[0])/2,(bin.min[1]+bin.max[1])/2,
   clamp((ordered.length%5-2)*.07,bin.min[2]+radius,bin.max[2]-radius)):null)
  if(!local)return false
  const particle={ball:b,local}
  world.add(particle,preload?zero:{x:-.13,y:.09,z:0},zero)
  particles.set(b,particle);ordered.push(particle)
  return true
 }
 return {
  bin,
  get fabric(){return bin.fabric??null},
  canCapture(s,b){
   const point=candidate(s,b)
   if(point&&b)reservations.set(b,{point,count:ordered.length,time:s.time,pose:s.deploy})
   return point!==null
  },
  poses(){return ordered.map(p=>({ball:p.ball,x:p.local.x,y:p.local.y,z:p.local.z,foamCompression:p.foamCompression??0}))},
  take(){return ordered.reduce((best,p)=>p.ball.held&&!p.ball.feeding&&(!best||p.local.x+.26*p.local.y<best.local.x+.26*best.local.y)?p:best,null)?.ball??null},
  step(s,dt){
   setup(s)
   for(let i=ordered.length-1;i>=0;i--){
    const p=ordered[i]
    if(p.ball.held&&!p.ball.feeding)continue
    ordered.splice(i,1);particles.delete(p.ball);world.remove(p,ordered.length===0)
   }
   // If drive accepted multiple balls in one step, restore any that no
   // longer physically fit after earlier arrivals; field coordinates stay intact.
   for(const b of s.balls)if(b.held&&!b.feeding&&!particles.has(b)){
    if(!add(b,s,!Number.isFinite(b.x))){
     b.held=false;s.loaded=Math.max(0,s.loaded-1)
    }
   }
   if(!(dt>0))return
   const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw)
   const dx=vx===null?0:(s.vx-vx)/dt,dz=vz===null?0:(s.vz-vz)/dt
   vx=s.vx;vz=s.vz
   ax+=(clamp(dx*sin-dz*cos,-15,15)-ax)*.24
   az+=(clamp(dx*cos+dz*sin,-15,15)-az)*.24
   const turn=s.w??0
   turnAcceleration+=(clamp(lastTurn===null?0:(turn-lastTurn)/dt,-24,24)-turnAcceleration)*.24
   lastTurn=turn
   bank=Math.min(.067,bank+dt)
   while(bank+1e-9>=stepTime){
    elapsed+=stepTime;bank-=stepTime
    const intake=bin.pose>.6&&!s.power?.feedTarget?{lift:new Point(...lift),axis:id==='5000'?'z':'x',sign:id==='5000'?-1:1}:null
    const active=new Set(),proxies=[]
    for(const guide of s.power?.feeds??[]){
     const b=guide.b,p=b.feedPose
     if(!p)continue
     active.add(b)
     let proxy=guides.get(b)
     if(!proxy){proxy={local:new Point(p.x,p.y,p.z)};guides.set(b,proxy)}
     else proxy.local.set(p.x,p.y,p.z)
     proxy.guideRadius=p.skin?.length?Math.max(.031,.075*Math.min(...p.skin)):.073
     proxies.push({ball:proxy,b})
    }
    for(const b of guides.keys())if(!active.has(b))guides.delete(b)
    const feeder=s.power?.feedTarget
    const centerX=(bin.min[0]+bin.max[0])*.5
    const drive=feeder?{x:Math.sign(feeder.x-centerX||-1)*1.9,z:Math.sin(elapsed*15)*.85}:intake?{x:-2.8,z:0}:null
    world.step(ordered,{x:-ax,y:-9.81,z:-az},-turn,-turnAcceleration,
     drive,[],proxies,intake,elapsed)
    for(const {ball,b} of proxies){const r=ball.foamReaction;b.hopperReaction=r?Math.hypot(r.x,r.y,r.z):0}
   }
  },
  free(){world.free();ordered.length=0;particles.clear();guides.clear()}
 }
}
