import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createPhysicsControls,feedShot,fieldPoint,mechanismStep} from './physics-controls.js'
import {feedPoint} from './shooter-transport.js'
const dt=1/120,ids=JSON.parse(readFileSync(new URL('fleet.json',import.meta.url))).map(x=>x.id)
for(const id of ids)for(const mode of ['gameplay','detailed']){
 const p=createPhysicsControls(id,mode)
 const b={held:true},s={time:0,x:0,z:6.1,yaw:0,spin:0,loaded:1,power:p,
  hopper:{poses:()=>b.held&&!b.feeding?[{ball:b,...p.lanes[0][0],x:p.lanes[0][0].x+.11}]:[]}}
 const cmd={aim:false,fire:true}
 p.nextShot=1.6
 let queued,committed=0,q=0,tracked=0,paused=false
 for(let i=0;i<330&&b.held;i++){
  s.time+=dt;mechanismStep(s,cmd,dt)
  if(s.time<1.6)p.nextShot=1.6
  feedShot(s,cmd,dt,0,1.83,3.645)
  const g=p.feeds[0]
  if(!g)continue
  assert.equal(g.b,b)
  assert(g.q>=q&&g.q-q<.12,id+' snapped between route points')
  if(g.q>q)tracked++
  q=g.q
  const raw=feedPoint(g,g.q).pose
  assert(Math.hypot(raw.x-b.feedPose.x,raw.y-b.feedPose.y,raw.z-b.feedPose.z)<1e-8)
  if(!g.driven&&g.q>=g.gate-1e-6){queued=g;paused=true;assert(g.end-g.q>=.079)}
  if(g.driven)committed++
 }
 assert(paused&&tracked>=5&&committed>=2,id+' did not travel from feeder through spinning exit')
 assert.equal(s.loaded,0)
 const end=fieldPoint(s,queued.points.at(-1),0)
 assert(Math.hypot(end.x-b.x,end.y-b.y,end.z-b.z)<1e-8,id+' launched from a position other than the exit')
 assert(b.shot&&!b.held&&!b.feeding&&p.shotTimes.length===1)
}
console.log('24 robot/profile cases: staged inside, preserved identity, continuously traversed throat, released at outlet.')
