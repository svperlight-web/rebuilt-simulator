import {motorDrive,mechanismStep,contactCapture,feedShot,fieldPoint} from './physics-controls.js?v=physics9'
import {updateShooterAim,aimedMuzzle,launchVector,alignedForShot,createShooterAim,clusterSize,shotTexture} from './shooters.js?v=physics9'
export const width=4.1,length=8.25,hub=3.645,goal=1.83,radius=.075
const clamp=(a,l,h)=>Math.min(h,Math.max(l,a))
export function reset(){
 const balls=[]
 // FE-2026 field assembly in metres, mirrored about the field centre.
 const pitch=.1524
 for(const sign of [-1,1]){
  for(let i=0;i<15;i++)for(let j=0;j<12;j++)
   balls.push({x:sign*(.1016+i*pitch),z:(j-5.5)*pitch,y:radius})
  for(let i=0;i<6;i++)for(let j=0;j<4;j++)
   balls.push({x:-sign*(1.5494+i*pitch),z:sign*(7.7371+j*pitch),y:radius})
  // The sloping outpost rack ends in a staggered four-ball row.
  const rack=[[8.3403,.8091],[8.4875,.8485],[8.6347,.888],[8.7819,.9274],[8.9094,.9616]]
  for(const [i,[z,y]] of rack.entries())for(let j=0;j<(i===4?4:5);j++)
   balls.push({x:sign*((i===4?3.1401:3.0639)+j*pitch),z:sign*z,y,racked:true})
 }
 // Solo practice has one occupied robot station.
 for(const b of balls)b.vx=b.vy=b.vz=0
 const preload=8
 for(let i=0;i<preload;i++)balls.push({held:true})
 return {x:0,z:6.58,yaw:0,vx:0,vz:0,w:0,time:0,score:0,redScore:0,loaded:preload,deploy:0,spin:0,wait:0,autoAt:3,stock:{1:24,[-1]:24},balls}
}
export function height(x,z){
 const dx=Math.abs(x),dz=Math.abs(Math.abs(z)-hub)
 return dx<.62||dx>2.45?0:.165*Math.max(0,1-dz/.564)
}
function block(o,r){
 o.x=clamp(o.x,-width+r,width-r)
 // The depot back row sits flush against the inside wall at 8.2693 m.
 const limit=r===radius?8.2693:length
 o.z=clamp(o.z,-limit+r,limit-r)
 for(const sign of [-1,1]){
  // End tower and trench supports share the visible field dimensions.
  const towerX=o.x-sign*.289
  if((o.y??0)<2.2&&Math.abs(towerX)<.495+r&&sign*o.z>7.126-r){
   if(.495+r-Math.abs(towerX)<sign*o.z-7.126+r)o.x=sign*.289+Math.sign(towerX||1)*(.495+r)
   else o.z=sign*(7.126-r)
  }
  const dz=o.z-sign*hub
  const postX=Math.abs(o.x)-2.604
  if((o.y??0)<.85&&Math.abs(postX)<.153+r&&Math.abs(dz)<.585+r){
   if(Math.abs(postX)+.432>Math.abs(dz))o.x=Math.sign(o.x)*(2.604+Math.sign(postX||1)*(.153+r))
   else o.z=sign*hub+Math.sign(dz||1)*(.585+r)
  }
  if((o.y??0)<goal&&Math.abs(o.x)<.62+r&&Math.abs(dz)<.62+r){
   if(Math.abs(o.x)>Math.abs(dz))o.x=Math.sign(o.x||1)*(.62+r)
   else o.z=sign*hub+Math.sign(dz||1)*(.62+r)
  }
 }
}
export function step(s,input,dt){
 const {forward,right,intake,fire,speed,relative,reach}=input
 const a=relative?s.yaw:0,scale=speed/Math.max(1,Math.hypot(forward,right))
 const goalX=(forward*Math.sin(a)+right*Math.cos(a))*scale
 const goalZ=(-forward*Math.cos(a)+right*Math.sin(a))*scale
 const physical=Boolean(s.physics)
 if(!s.shooterAim)s.shooterAim=createShooterAim(s.power?.id??'6800')
 const turn=updateShooterAim(s,input,dt,hub)
 if(physical)motorDrive(s,turn===input.turn?input:{...input,turn},dt,goalX,goalZ)
 else{
  const dx=goalX-s.vx,dz=goalZ-s.vz,f=Math.min(1,dt*11/Math.max(.001,Math.hypot(dx,dz)))
  s.vx+=dx*f;s.vz+=dz*f
  s.w+=clamp(turn*4.3-s.w,-21*dt,21*dt)
 }
 s.yaw+=s.w*dt
 const oldX=s.x,oldZ=s.z
 s.x+=s.vx*dt;s.z+=s.vz*dt;block(s,.51)
 s.vx=(s.x-oldX)/dt;s.vz=(s.z-oldZ)/dt
 s.time+=dt;s.wait-=dt
 s.deploy=clamp(s.deploy+(intake?1:-1)*dt/reach,0,1)
 if(physical){mechanismStep(s,input,dt);feedShot(s,input,dt,height(s.x,s.z),goal,hub)}
 else s.spin=clamp(s.spin+(fire?1:-1)*dt*2,0,1)
 const fx=Math.sin(s.yaw),fz=-Math.cos(s.yaw)
 if(!physical&&fire&&s.loaded&&s.wait<=0&&s.spin>.65){
  const {profile}=s.shooterAim
  const packet=s.classicPacket??0
  const size=Math.min(s.loaded,clusterSize(profile,packet))
  const outlets=[]
  for(let i=0;i<profile.muzzles.length&&outlets.length<size;i++){
   const lane=((s.classicLane??0)+i)%profile.muzzles.length
   const [x,y,z]=profile.muzzles[lane]
   const muzzle=fieldPoint(s,aimedMuzzle(s.shooterAim,lane,{x,y,z}),height(s.x,s.z))
   if(alignedForShot(s,input,lane,hub,muzzle)&&!outlets.some(o=>Math.hypot(o.muzzle.x-muzzle.x,o.muzzle.z-muzzle.z)<.1495))
    outlets.push({lane,muzzle})
  }
  for(const {lane,muzzle} of outlets){
   const b=s.balls.find(b=>b.held)
   const q=shotTexture(s.classicShots??0,lane,profile)
   Object.assign(b,muzzle,launchVector(s,input,lane,muzzle,profile,goal,hub,q.speed,q.side,q.arc),{held:false,shot:true})
   s.classicShots=(s.classicShots??0)+1
   s.classicLane=lane+1;s.loaded--
  }
  if(outlets.length){
   s.classicPacket=packet+1
   s.wait=outlets.length*[.89,1.13,.94,1.04][packet%4]/Math.min(16,profile.bps)
  }
 }
 const side=input.alliance??1
 if(input.autoToss&&s.time>=s.autoAt&&s.stock[side]){
  toss(s,side)
 }
 const floor=height(s.x,s.z)
 if(physical)s.physics.step(s,dt)
 for(const b of s.balls){
  if(b.held||b.racked)continue
  if(b.transit){
   throughHub(s,b,dt)
   continue
  }
  if(physical||b.vx||b.vy||b.vz||b.y>radius){
   const before=physical?b.physicsFromY:b.y
   if(!physical){b.x+=b.vx*dt;b.z+=b.vz*dt;b.y+=(b.vy-4.905*dt)*dt;b.vy-=9.81*dt}
   if(before>goal&&b.y<=goal){
    const dz=Math.abs(b.z)-hub
    const extent=Math.max(Math.abs(b.x),.5*Math.abs(b.x)+.8660254*Math.abs(dz))
    if(extent<=.53-radius){
     b.transit={side:Math.sign(b.z),phase:'funnel'}
     b.shot=false
     continue
    }
    // A grazing shot rebounds off the lip instead of entering the solid base.
    if(extent<.53+radius){
     b.y=goal+(goal-b.y)*.36;b.vy*=-.36
     b.vx+=b.x*.95;b.vz+=Math.sign(b.z)*dz*.95
     continue
    }
   }
   if(!physical)surface(b,dt)
   else if(b.y<height(b.x,b.z)+radius+.016&&Math.abs(b.vy)<.4)b.shot=false
  }
  if(b.y>floor+.51)continue
  const x=b.x-s.x,z=b.z-s.z,d2=x*x+z*z
  if(d2>.89*.89)continue
  if(physical){
   if(!b.shot)contactCapture(s,b,input,dt,{x:x*fx+z*fz,y:b.y-floor,z:x*(-fz)+z*fx},floor)
   continue
  }
  if(b.y<floor+.24&&intake&&s.deploy>.58&&s.loaded<12&&(input.side?Math.abs(x*fz-z*fx)>.15&&Math.abs(x*fx+z*fz)<.46:x*fx+z*fz>.15&&Math.abs(x*fz-z*fx)<.46)){
   s.loaded++;b.held=true;continue
  }
  if(d2<.535*.535){
   const d=Math.sqrt(d2),nx=d?x/d:fx,nz=d?z/d:fz
   b.x=s.x+.535*nx;b.z=s.z+.535*nz
   const impulse=1.27*Math.min(0,(b.vx-s.vx)*nx+(b.vz-s.vz)*nz)
   b.vx-=impulse*nx;b.vz-=impulse*nz
   walls(b)
  }
 }
 if(physical)s.hopper.step(s,dt)
 else contacts(s.balls)
}

function toss(s,side){
 const b=s.balls.find(b=>b.racked&&Math.sign(b.z)===side)
 if(!b)return
 // Target the descending rim crossing, with independent release and aim error.
 const t=.97+Math.random()*.23
 const x=(Math.random()+Math.random()-1)*.94
 const z=side*(hub+(Math.random()+Math.random()-1)*.94)
 b.racked=false;b.shot=true
 b.x=side*(3.22+.28*Math.random());b.z=side*8.13;b.y=1.48+.18*Math.random()
 b.vx=(x-b.x)/t;b.vz=(z-b.z)/t;b.vy=(goal-b.y)/t+4.905*t
 s.stock[side]--;s.autoAt=s.time+2.6+Math.random()*1.8
}

function walls(b){
 const x=b.x,z=b.z
 block(b,radius)
 if((b.x-x)*b.vx<0)b.vx*=-.52
 if((b.z-z)*b.vz<0)b.vz*=-.52
}
function surface(b,dt){
 walls(b)
 const h=height(b.x,b.z)
 if(b.y>h+radius)return
 b.shot=false;b.y=h+radius
 // Resolve along the carpet or ramp normal, then dissipate tangential speed.
 const slope=h?Math.sign(b.z)*(Math.abs(b.z)>hub?1:-1)*.165/.564:0
 const normal=(b.vy+slope*b.vz)/(1+slope*slope)
 if(normal<0){
  const impulse=-normal*(normal<-.58?1.48:1)
  b.vy+=impulse;b.vz+=impulse*slope
 }
 const speed=Math.hypot(b.vx,b.vz)
 const drag=speed?Math.max(0,1-.94*dt/speed)*(normal<-.58?.78:1):0
 b.vx*=drag;b.vz*=drag
}

// Linked lists in a horizontal grid keep dense starting layouts linear in practice.
const diameter=2*radius,heads=new Int32Array(64*116)
let next=new Int32Array(512)
function contacts(balls){
 heads.fill(-1)
 if(next.length<balls.length)next=new Int32Array(balls.length)
 for(let i=0;i<balls.length;i++){
  const a=balls[i]
  if(a.held||a.racked||a.transit)continue
  const cell=Math.floor(a.x/diameter)+32+64*(58+Math.floor(a.z/diameter))
  for(let row=cell-64;row<=cell+64;row+=64)for(let k=row-1;k<=row+1;k++){
   for(let j=heads[k];j>=0;j=next[j]){
    const b=balls[j],x=a.x-b.x,y=a.y-b.y,z=a.z-b.z,d2=x*x+y*y+z*z
    if(d2>=diameter*diameter)continue
    const d=Math.sqrt(d2),nx=d?x/d:1,ny=d?y/d:0,nz=d?z/d:0
    const push=(diameter-d)*.5
    a.x+=nx*push;a.y+=ny*push;a.z+=nz*push
    b.x-=nx*push;b.y-=ny*push;b.z-=nz*push
    const impulse=-.73*Math.min(0,(a.vx-b.vx)*nx+(a.vy-b.vy)*ny+(a.vz-b.vz)*nz)
    a.vx+=nx*impulse;a.vy+=ny*impulse;a.vz+=nz*impulse
    b.vx-=nx*impulse;b.vy-=ny*impulse;b.vz-=nz*impulse
    walls(a);walls(b)
    a.y=Math.max(a.y,radius+height(a.x,a.z))
    b.y=Math.max(b.y,radius+height(b.x,b.z))
   }
  }
  next[i]=heads[cell];heads[cell]=i
 }
}

// FE-2026 funnel faces and four counter lanes, in metres relative to the hub.
const faces=Array.from({length:6},(_,i)=>[Math.cos(i*Math.PI/3),Math.sin(i*Math.PI/3)])
const lanes=[-.418,-.134,.134,.418]
function throughHub(s,b,dt){
 const h=b.transit,side=h.side
 if(h.phase==='funnel'){
  b.vy-=9.81*dt
  b.y+=b.vy*dt;b.x+=b.vx*dt;b.z+=b.vz*dt
  // Constrain the sphere against the six sloping clear panels.
  const slope=.57,limit=.303+slope*Math.max(0,b.y-1.434)-radius*Math.sqrt(1+slope*slope)
  for(const [nx,nz] of faces){
   const depth=nx*b.x+nz*(b.z-side*hub)-limit
   if(depth<=0)continue
   b.x-=nx*depth;b.z-=nz*depth
   const impact=Math.max(0,nx*b.vx+nz*b.vz-slope*b.vy)*1.18/(1+slope*slope)
   b.vx-=nx*impact;b.vz-=nz*impact;b.vy+=slope*impact
  }
  if(b.y>1.434)return
  if(side>0)s.score++
  else s.redScore++
  // Prefer the side of entry and avoid sending consecutive balls into one lane.
  const bias=b.x+.04*b.vx
  let best=Infinity
  for(const lane of lanes){
   let cost=Math.abs(lane-bias)+Math.random()*.55
   if(s.balls.some(other=>other.transit?.side===side&&other.transit.lane===lane))cost+=1
   if(cost<best){best=cost;h.lane=lane}
  }
  h.phase='drop'
  b.vz=clamp(b.vz*.2,-.45,.45);b.vx*=.2
  return
 }
 if(h.phase==='drop'){
  b.vy-=9.81*dt
  b.y+=b.vy*dt;b.x+=b.vx*dt;b.z+=b.vz*dt
  // The large ramp and counter bottom plate form a continuous incline.
  const ramp=.849+.383*(side*b.z-3.055)
  if(b.y>ramp)return
  b.y=ramp
  h.phase='ramp';h.startX=b.x;h.startZ=side*b.z
  h.speed=1.15+.45*Math.random()
 }
 // Guide the rolling ball between the counter dividers before the exit slot.
 const z=side*b.z
 h.speed+=2.48*dt
 const next=z-h.speed*dt
 const u=clamp((h.startZ-next)/Math.max(.1,h.startZ-3.30),0,1)
 const x=h.startX+(h.lane-h.startX)*u*u*(3-2*u)
 b.vx=(x-b.x)/dt;b.x=x
 b.vz=-side*h.speed;b.z=side*next
 b.vy=-.383*h.speed;b.y+=b.vy*dt
 if(next<=3.055)h.phase='exit'
 if(next<hub-.62-radius){
  // Clear of the collision box. Retain the ramp velocity in free flight.
  b.transit=null
 }
}
