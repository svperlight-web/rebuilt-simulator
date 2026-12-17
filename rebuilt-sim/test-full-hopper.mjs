import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import R from './rapier.js'
import {reset,step} from './drive.js'
import {createFieldPhysics} from './field-physics.js'
import {createDetailedHopper,intakePath} from './detailed-hopper.js'
import {createPhysicsControls,fieldPoint} from './physics-controls.js'
const dt=1/120,ids=JSON.parse(readFileSync(new URL('fleet.json',import.meta.url))).map(x=>x.id)
const failures=[]
for(const mode of (process.env.PROFILE?[process.env.PROFILE]:['detailed','gameplay']))for(const id of process.argv.slice(2).length?process.argv.slice(2):ids)for(const open of [true,false]){
 const s=reset();s.balls=s.balls.filter(b=>b.held);s.z=6.1;s.deploy=1
 s.physics=createFieldPhysics();s.power=createPhysicsControls(id,mode)
 const h=s.hopper=createDetailedHopper(R,id,{foam:mode==='detailed'});h.intakePath=intakePath(id)
 h.step(s,0)
 const [x,,z]=h.intakePath[0]
 let blocked=0
 for(let a=0;a<90&&blocked<12;a++){
  const b={...fieldPoint(s,{x,y:.075,z:z+[0,-.13,.13,-.23,.23][a%5]},0),held:true}
  if(h.canCapture(s,b)){s.balls.push(b);s.loaded++;blocked=0}else blocked++
  for(let j=0;j<16;j++)h.step(s,dt)
 }
 const load=s.loaded
 assert(load>8&&blocked===12,mode+' '+id+' needs a packed fixture')
 if(!open){s.deploy=0;for(let i=0;i<100;i++)h.step(s,dt)}
 const cmd={forward:0,right:0,turn:0,speed:4.6,reach:1,intake:open,side:id==='5000',fire:true,aim:true}
 const target=new Set(s.balls)
 let first=null,last=load,longest=0,since=0
 const releases=[]
 for(let i=0;i<Math.ceil((load*.82+5)/dt)&&s.loaded;i++){
  step(s,cmd,dt);since+=dt
  if(s.loaded<last){
   if(last>4)releases.push({time:s.time,count:last-s.loaded})
   first??=s.time;longest=Math.max(longest,since);since=0
  }
  last=s.loaded
 }
 assert(first!==null&&first<2,mode+' '+id+' failed to start feeding')
 assert(longest<2,mode+' '+id+' feeder stopped for too long')
 const pieces=releases.reduce((n,g)=>n+g.count,0)
 const grouped=releases.filter(g=>g.count>=2).reduce((n,g)=>n+g.count,0)/pieces
 const rate=releases.length>1?(pieces-releases[0].count)/(releases.at(-1).time-releases[0].time):0
 if(s.power.wide){
  assert(grouped>=.85,mode+' '+id+' reverted to single-file feeding: '+grouped)
  assert(rate>=s.power.profile.bps*.79&&rate<=s.power.profile.bps*1.12,mode+' '+id+' missed packed-hopper throughput: '+rate)
 }
 const result={groupedPercent:Math.round(grouped*100),steadyBps:+rate.toFixed(2),load,left:s.loaded,first:+first.toFixed(2),maxGap:+longest.toFixed(2),scored:s.score,correctInventory:s.balls.length===target.size&&s.balls.every(b=>target.has(b))&&s.loaded===s.balls.filter(b=>b.held).length}
 if(s.loaded||!result.correctInventory)failures.push({mode,id,open,...result})
 console.log(mode,id,open?'open':'closed',JSON.stringify(result))
 h.free();s.physics.free()
}
assert.deepEqual(failures,[])
