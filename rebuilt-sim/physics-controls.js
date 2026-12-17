// Bridge the Fuel Lab motor/contact model to Rebuilt Sim's field coordinates.
// Local robot +X is forward and +Z is right. Field forward at yaw 0 is -Z.
import {createMechanismPhysics,drivetrainForce} from './mechanism-physics.js'
import {rollerContact} from './contact-transport.js'
import {shooterProfile,fuelChannel} from './shooters.js'
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const asPoint=([x,y,z])=>({x,y,z})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)
const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t})
export const fieldPoint=(s,p,height)=>({
 x:s.x+p.x*Math.sin(s.yaw)+p.z*Math.cos(s.yaw),
 y:height+p.y,z:s.z-p.x*Math.cos(s.yaw)+p.z*Math.sin(s.yaw)
})
export function createPhysicsControls(id='6800',mode='detailed'){
 const motor=createMechanismPhysics(),detailed=mode==='detailed'
 const profile=shooterProfile(id),lanes=profile.muzzles.map(p=>fuelChannel(id,p).map(asPoint))
 const mass=49.4
 return {motor,detailed,id,profile,lanes,wheels:[0,0,0,0],lastLoad:0,blocked:0,feed:null,nextLane:0,feedBlocked:0,jamTime:0,feedTarget:null,shots:0,
  speeds:{intake:0,feed:0,shoot:0},intakeTargets:new Set(),mass}
}
export function motorDrive(s,input,dt,dx,dz){
 const m=s.power
 const limit=m.mass*8.84/4,load=m.mass+.215*s.loaded
 let fx=0,fz=0,torque=0
 for(let i=0;i<4;i++){
  const localX=i&1?.31:-.31,localZ=i&2?.31:-.31
  const ox=localX*Math.sin(s.yaw)+localZ*Math.cos(s.yaw),oz=-localX*Math.cos(s.yaw)+localZ*Math.sin(s.yaw)
  const want=input.turn*4.3
  const vx=s.vx-s.w*oz,vz=s.vz+s.w*ox
  const tx=dx-want*oz,tz=dz+want*ox
  let angle=m.wheels[i],demand=Math.hypot(tx,tz)
  if(demand>.035){
   let err=Math.atan2(Math.sin(Math.atan2(tz,tx)-angle),Math.cos(Math.atan2(tz,tx)-angle))
   if(Math.abs(err)>Math.PI/2)err-=Math.sign(err)*Math.PI
   angle+=clamp(err,-13.5*dt,13.5*dt)
  }
  m.wheels[i]=angle
  const out=drivetrainForce({angle,x:(tx-vx)*85,z:(tz-vz)*85},{wheelVelocity:[vx,vz],
   tractionLimit:limit,motor:{speed:input.speed/5.09016},detailed:m.detailed})
  fx+=out.x;fz+=out.z;torque+=ox*out.z-oz*out.x
 }
 s.vx+=fx/load*dt;s.vz+=fz/load*dt
 s.w=clamp(s.w+torque/(load*.19)*dt,-4.3,4.3)
}
export function mechanismStep(s,input,dt){
 const p=s.power
 p.blocked=Math.max(0,p.blocked-dt)
 p.feedBlocked=Math.max(0,p.feedBlocked-dt)
 p.speeds=p.motor.step({dt,intake:input.intake,feed:input.fire,shoot:input.fire,
  intakeLoad:.04+(p.blocked?.53:0),feedLoad:s.loaded*.002+(p.feed?.11:0)+(p.feedBlocked?.52:0)+Math.min(.42,(p.feed?.b.hopperReaction??0)/38),
  shootLoad:p.feed?.025:0,detailed:p.detailed,downpour:p.id==='6800'})
 if(!input.fire){p.jamTime=0;p.feedTarget=null}
 s.spin=p.speeds.shoot
 p.intakeTargets.clear()
}
export function contactCapture(s,b,input,dt,local,floor){
 const p=s.power
 if(b.y>floor+.24||!input.intake||s.deploy<.58||p.speeds.intake<.14)return false
 const near=Math.abs(local.z)<.46&&local.x>.16
 const side=input.side&&Math.abs(local.x)<.46&&Math.abs(local.z)>.16
 if(!(input.side?side:near))return false
 const {intakePath}=s.hopper
 const nip=intakePath?.[1]??[.54,.136,0]
 const secondary=input.side&&local.z>0
 const roller=asPoint(nip)
 if(input.side){roller.x=0;roller.z=(secondary?1:-1)*Math.abs(nip[2]||.56)}
 const sin=Math.sin(s.yaw),cos=Math.cos(s.yaw),vx=b.vx-s.vx,vz=b.vz-s.vz
 const v={x:vx*sin-vz*cos,y:b.vy,z:vx*cos+vz*sin}
 const axis=input.side?'z':'x',sign=axis==='x'?1:Math.sign(roller.z)
 const contact=rollerContact({entry:local,roller,axis,sign,span:.53,velocity:v,rollerSpeed:p.speeds.intake,dt})
 if(!contact.touching)return false
 const {x,y,z}=contact.impulse
 b.vx+=(x*sin+z*cos)/.215;b.vy+=y/.215;b.vz+=(-x*cos+z*sin)/.215
 if(!contact.ready)return false
 if(!s.hopper.canCapture(s,b,local)){p.blocked=.13;return false}
 b.held=true;b.shot=false;s.loaded++
 return true
}
export function feedShot(s,input,dt,floor,goal,hub){
 const p=s.power
 if(!p.feed&&input.fire&&s.loaded&&s.wait<=0&&s.spin>.83&&p.speeds.feed>.25){
  const lane=p.lanes[p.nextLane%p.lanes.length]
  const from=lane[0]
  p.feedTarget=from
  const seats=s.hopper.poses().filter(q=>q.ball?.held&&!q.ball.feeding)
  seats.sort((a,b)=>distance(a,from)-distance(b,from))
  const v={x:0,y:0,z:0}
  const safe=(q)=>{
   v.x=from.x-q.x;v.y=from.y-q.y;v.z=from.z-q.z
   const span=v.x*v.x+v.y*v.y+v.z*v.z
   return seats.every(other=>{
    if(other===q)return true
    const dx=other.x-q.x,dy=other.y-q.y,dz=other.z-q.z
    const u=span?clamp((dx*v.x+dy*v.y+dz*v.z)/span,0,1):0
    // Ignore resting contact behind a departing piece. Foam yields slightly.
    return u<.08||(dx-u*v.x)**2+(dy-u*v.y)**2+(dz-u*v.z)**2>(p.detailed?.139:.144)**2
   })
  }
  const clear=seats.find(safe)
  // The rollers can move neighboring fuel; packed balls are not fixed walls.
  // Let the hopper floor jostle the pile first, then draw the closest piece in
  // slowly with physical contact against its neighbors.
  const seat=clear??(p.jamTime>=.30?seats[0]:null)
  if(!seat&&seats.length){p.feedBlocked=.09;p.jamTime+=dt;p.nextLane++}
  if(seat){
   p.jamTime=0
   const b=seat.ball;b.feeding=true
   p.feed={b,points:[{x:seat.x,y:seat.y,z:seat.z},...lane],i:0,t:0,crowded:!clear}
   p.nextLane++
  }
 }
 const guide=p.feed
 if(!guide)return
 const {b,points}=guide
 if(input.fire&&s.spin>.72){
  const pushing=guide.i===0&&guide.crowded
  const reaction=b.hopperReaction??0
  let budget=dt*(pushing?Math.max(.47,1.55/(1+reaction*.06)):4.3+1.6*s.spin)*p.speeds.feed
  while(guide.i<points.length-1){
   const a=points[guide.i],c=points[guide.i+1],span=Math.max(distance(a,c),.00001)
   const left=span*(1-guide.t)
   if(left>budget){guide.t+=budget/span;break}
   guide.i++;guide.t=0;budget-=left
  }
 }
 const atEnd=guide.i===points.length-1
 b.feedPose=atEnd?points.at(-1):lerp(points[guide.i],points[guide.i+1],guide.t)
 if(!atEnd||!input.fire||s.spin<.8)return
 const muzzle=fieldPoint(s,b.feedPose,floor),tx=-muzzle.x,tz=(input.alliance??1)*hub-muzzle.z,d=Math.hypot(tx,tz)
 const t=.72+d*.045,ratio=p.detailed?clamp(s.spin,.84,1.015):1
 const variance=p.detailed?Math.sin(++p.shots*2.391)*.045:0
 Object.assign(b,muzzle,{held:false,feeding:false,feedPose:null,shot:true,
  hopperReaction:0,vx:((input.aim?tx:d*Math.sin(s.yaw))/t+variance)*ratio,
  vz:(input.aim?tz:-d*Math.cos(s.yaw))/t*ratio,
  vy:((goal-muzzle.y)/t+4.905*t)*ratio})
 s.loaded--;s.wait=1/p.profile.bps;p.motor.shot();p.feed=null
}
