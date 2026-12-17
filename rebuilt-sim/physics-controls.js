// Bridge the Fuel Lab motor/contact model to Rebuilt Sim's field coordinates.
// Local robot +X is forward and +Z is right. Field forward at yaw 0 is -Z.
import {createMechanismPhysics,drivetrainForce} from './mechanism-physics.js'
import {rollerContact} from './contact-transport.js'
import {shooterProfile,fuelChannel,aimedMuzzle,launchVector,alignedForShot,clusterSize,shotTexture,isWideShooter} from './shooters.js?v=physics9'
import {createFeedGuide,feedPoint,advanceFeed,contactShape} from './shooter-transport.js?v=physics9'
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
 const mass=49.4,wide=isWideShooter(profile),multi=lanes.length>1
 return {motor,hood:0,detailed,id,profile,lanes,wide,multi,wheels:[0,0,0,0],lastLoad:0,blocked:0,feeds:[],nextShot:0,packet:0,packetWait:null,shotTimes:[],nextLane:0,feedBlocked:0,jamTime:0,feedTarget:null,shots:0,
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
 const hoodTarget=input.fire||p.feeds.length?1:0
 p.hood+=clamp(hoodTarget-p.hood,-4*dt,7.2*dt)
 p.speeds=p.motor.step({dt,intake:input.intake,feed:input.fire,shoot:input.fire,
  intakeLoad:.04+(p.blocked?.53:0),feedLoad:s.loaded*.002+Math.min(.18,p.feeds.length*(p.wide?.025:.045))+(p.feedBlocked?.52:0)+
  Math.min(p.wide?.22:.42,p.feeds.reduce((sum,g)=>sum+(g.b.hopperReaction??0),0)/(p.wide?90:38)),
  shootLoad:Math.min(.04,p.feeds.length*.012),detailed:p.detailed,downpour:p.id==='6800'})
 if(!input.fire){p.jamTime=0;p.feedTarget=null;p.nextShot=0;p.packetWait=null}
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
// A wide roller or a pair of turrets can draw separate pieces across the
// hopper. Seat each piece at its measured position, then use its own route.
function loadParallel(s){
 const p=s.power,n=p.lanes.length
 const seats=s.hopper.poses().filter(q=>q.ball?.held&&!q.ball.feeding)
 const first=p.nextLane%n
 p.feedTarget=p.lanes[first][0]
 for(let offset=0;offset<n;offset++){
  const i=(first+offset)%n,lane=p.lanes[i],from=lane[0]
  const queued=p.feeds.filter(g=>g.lane===i)
  if(queued.length>=2||queued.some(g=>g.i===0||distance(g.rawPose??g.b.feedPose,from)<.159))continue
  let seat=null,best=Infinity
  for(const q of seats){
   if(q.ball.feeding)continue
   const dx=from.x-q.x,dy=from.y-q.y,dz=from.z-q.z
   // Prefer the floor of this strip. A mostly empty neighboring strip can
   // still pull from the rest of the hopper without copying or teleporting fuel.
   const cost=dx*dx+1.5*dy*dy+3.2*dz*dz
   if(cost>=best)continue
   if(p.feeds.some(g=>g.i===0&&distance(q,g.b.feedPose)<.141))continue
   best=cost;seat=q
  }
  if(!seat)continue
  const b=seat.ball,start={x:seat.x,y:seat.y,z:seat.z}
  b.feeding=true;b.feedPose=start
  p.feeds.push(createFeedGuide(b,i,[start,...lane],false,p.profile.contacts[i][1]))
  p.nextLane=(i+1)%n
 }
}

export function feedShot(s,input,dt,floor,goal,hub){
 const p=s.power
 const laneIndex=(p.nextLane%p.lanes.length)
 const lane=p.lanes[laneIndex],from=lane[0]
 // A single feeder admits one piece at a time, with spacing along its track.
 // Multiple openings can accept pieces independently.
 const entryOpen=!p.feeds.some(g=>g.i===0||
  (g.lane===laneIndex&&distance(g.b.feedPose??g.points[0],from)<.16))
 if(input.fire&&p.multi&&s.spin>.76&&p.speeds.feed>.25)loadParallel(s)
 if(!p.multi&&input.fire&&s.loaded>p.feeds.length&&p.feeds.length<Math.min(7,p.lanes.length*2+1)&&
    s.spin>.80&&p.speeds.feed>.25&&entryOpen){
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
   const start={x:seat.x,y:seat.y,z:seat.z}
   b.feedPose=start
   p.feeds.push(createFeedGuide(b,laneIndex,[start,...lane],!clear,p.profile.contacts[laneIndex][1]))
   p.nextLane++
  }
 }
 const ready=[],exited=[]
 const transform=(guide,pose,q)=>{
  // The moving turret owns the final chamber; keep the floor/bed fixed.
  const slide=Math.min(.24,guide.end-guide.lengths[1])
  const alpha=clamp(1-(guide.end-q)/Math.max(.001,slide),0,1)
  const swivel=aimedMuzzle(s.shooterAim,guide.lane,pose)
  const local=lerp(pose,swivel,alpha)
  local.skin=contactShape(guide)
  local.yaw=alpha*(s.shooterAim?.angles[guide.lane]??0)
  return local
 }
 for(let i=0;i<p.feeds.length;i++){
  const guide=p.feeds[i],{b,points}=guide
  const pushing=guide.i===0&&guide.crowded
  const reaction=b.hopperReaction??0
  const widePickup=p.multi&&guide.i===0
  const drive=guide.driven||(input.fire&&s.spin>.72)
  const transport=Math.max(p.lanes.length>1?10.8:6.9,p.profile.bps/Math.max(1,p.lanes.length)*.38)
  const feeder=widePickup?Math.max(2.5,7.4/(1+reaction*.022)):pushing?Math.max(.48,2.0/(1+reaction*.045)):transport
  const roll=guide.driven?Math.max(4.8,guide.releaseSpeed)*Math.max(.64,s.spin):feeder*p.speeds.feed
  const trial=advanceFeed(guide,dt,{drive,rollerSpeed:roll,traction:guide.driven?460:pushing?95:285,reaction})
  const check=feedPoint(guide,trial.q)
  if(p.feeds.slice(0,i).some(g=>g.lane===guide.lane&&g.q<g.end&&distance(g.rawPose??g.b.feedPose,check.pose)<.146)){
   guide.speed=0
  }else{
   guide.q=trial.q;guide.speed=trial.speed;guide.i=check.i;guide.rawPose=check.pose
  }
  b.feedPose=transform(guide,guide.rawPose??points[0],guide.q)
  const outlet=transform(guide,points.at(-1),guide.end),muzzle=fieldPoint(s,outlet,floor)
  if(guide.driven){
   if(guide.q>=guide.end-1e-7)exited.push({guide,muzzle})
   continue
  }
  if(guide.q<guide.gate-1e-7||!input.fire||s.spin<.79||p.hood<.995||s.time+1e-8<p.nextShot)continue
  if(!alignedForShot(s,input,guide.lane,hub,muzzle))continue
  if(!ready.some(r=>r.guide.lane===guide.lane||distance(r.muzzle,muzzle)<.1495))
   ready.push({guide,muzzle})
 }
 for(const {guide,muzzle} of exited){
  const {b,lane,texture:q}=guide
  const ratio=p.detailed?clamp(1+(s.spin-1)*.40,.989,1.004):1
  Object.assign(b,muzzle,launchVector(s,input,lane,muzzle,p.profile,goal,hub,ratio*q.speed,q.side,q.arc),
   {held:false,feeding:false,feedPose:null,shot:true,hopperReaction:0,releaseSkin:b.feedPose?.skin,releaseYaw:Math.PI/2-s.yaw-(b.feedPose?.yaw??0),releaseAt:s.time})
  s.loaded--;p.motor.shot();p.feeds.splice(p.feeds.indexOf(guide),1)
  p.shots++;p.shotTimes.push(s.time)
 }
 if(p.shotTimes.length>128)p.shotTimes.splice(0,p.shotTimes.length-128)
 if(!ready.length)return
 const wanted=Math.min(s.loaded-p.feeds.filter(g=>g.driven).length,clusterSize(p.profile,p.packet))
 p.packetWait??=s.time
 // If the next lane is starved, clear this one rather than stalling the feed.
 const wait=p.wide?Math.min(.20,.075+wanted/p.profile.bps):Math.min(.20,Math.max(.085,wanted/p.profile.bps))
 if(ready.length<wanted&&s.time-p.packetWait<wait)return
 const count=Math.min(wanted,ready.length)
 // The timing gate is upstream of the wheels. Once selected, the ball
 // still has to cross the throat under roller acceleration before release.
 const runSpeed=Math.min(...ready.slice(0,count).map(({guide,muzzle})=>{
  const v=launchVector(s,input,guide.lane,muzzle,p.profile,goal,hub)
  return Math.hypot(v.vx,v.vy,v.vz)
 }))
 for(const {guide} of ready.slice(0,count)){
  guide.driven=true
  guide.texture=shotTexture(p.admitted??0,guide.lane,p.profile)
  p.admitted=(p.admitted??0)+1
  guide.releaseSpeed=runSpeed*(guide.end-guide.gate)/.17
 }
 // Meter pieces, not packets, so group size doesn't raise the target BPS.
 const gap=[.86,1.13,.91,1.15,.95][p.packet++%5]
 const nominal=count*gap/p.profile.bps
 p.nextShot=p.multi?Math.max(p.nextShot,s.time-dt+1e-7)+nominal:
  Math.max(p.nextShot+nominal,s.time-Math.min(.069,nominal*.75))
 p.packetWait=null
}
