import assert from 'node:assert/strict'
import R from './rapier.js'
import {createDetailedHopper} from './detailed-hopper.js'
await R.init()
for(const id of ['581','1114','1425','1678','1690','1706','4915','5000','6328','6800','7769','9072']){
 const h=createDetailedHopper(R,id)
 const s={balls:Array.from({length:8},()=>({held:true})),x:0,z:0,yaw:0,vx:0,vz:0,w:0,deploy:0,loaded:8}
 for(let i=0;i<90;i++)h.step(s,1/120)
 assert.equal(h.poses().length,8,id)
 assert(h.poses().every(p=>[p.x,p.y,p.z,p.foamCompression].every(Number.isFinite)),id)
 s.deploy=1
 let accepted=0
 for(let i=0;i<60;i++){
  const b={x:0,z:-.62,held:true}
  if(h.canCapture(s,b)){s.balls.push(b);s.loaded++;accepted++}
  for(let j=0;j<20;j++)h.step(s,1/120)
 }
 assert(s.loaded>12,id)
 const top=h.take()
 assert(top?.held,id);top.feeding=true
 h.step(s,1/120)
 assert(!h.poses().some(p=>p.ball===top),id)
 assert.equal(h.poses().length,s.loaded-1,id)
 console.log(id,'captures beyond preload',accepted,'loaded',s.loaded)
 h.free()
}
