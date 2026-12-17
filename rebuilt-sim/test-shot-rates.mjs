import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createPhysicsControls,mechanismStep,feedShot} from './physics-controls.js'
const ids=JSON.parse(readFileSync(new URL('fleet.json',import.meta.url))).map(row=>row.id)
const dt=1/120
for(const mode of ['gameplay','detailed'])for(const id of ids){
 const p=createPhysicsControls(id,mode),balls=Array.from({length:160},()=>({held:true}))
 const s={time:0,x:0,z:6.1,yaw:0,spin:0,loaded:balls.length,power:p,hoppers:balls,
  hopper:{poses(){
   const b=balls.find(b=>b.held&&!b.feeding)
   return b?[{ball:b,...p.lanes[p.nextLane%p.lanes.length][0]}]:[]
  }},
 }
 for(let i=0;i<540&&s.loaded;i++){
  s.time+=dt;mechanismStep(s,{fire:true},dt);feedShot(s,{aim:true,fire:true},dt,0,1.83,3.645)
 }
 const middle=p.shotTimes.slice(5,-1),rate=(middle.length-1)/(middle.at(-1)-middle[0])
 console.log(mode,id,'target',p.profile.bps,'measured',rate.toFixed(2),'n',middle.length)
 assert(middle.length>=10,mode+' '+id+' did not fire enough pieces')
 assert(Math.abs(rate-p.profile.bps)<=p.profile.bps*.09,mode+' '+id+' failed the unobstructed cadence')
 assert.equal(s.loaded,balls.filter(b=>b.held).length)
}
