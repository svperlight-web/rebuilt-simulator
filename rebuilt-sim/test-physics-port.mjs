import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import R from './rapier.js'
import {step,reset,hub,radius} from './drive.js'
import {createFieldPhysics} from './field-physics.js'
import {createDetailedHopper,intakePath} from './detailed-hopper.js'
import {createPhysicsControls,fieldPoint} from './physics-controls.js'
const dt=1/120
const ids=JSON.parse(readFileSync(new URL('fleet.json',import.meta.url))).map(x=>x.id)
function simulation(id,mode){
 const s=reset()
 s.physics=createFieldPhysics()
 s.hopper=createDetailedHopper(R,id,{foam:mode==='detailed'})
 s.hopper.intakePath=intakePath(id)
 s.power=createPhysicsControls(id,mode)
 return s
}
function run(s,n,options={}){
 for(let j=0;j<n;j++)step(s,{forward:0,right:0,turn:0,speed:4.6,relative:true,reach:1,aim:true,
  side:s.power.id==='5000',...options},dt)
 assert.equal(s.loaded,s.balls.filter(b=>b.held).length)
 assert(s.balls.every(b=>b.held||Number.isFinite(b.x+b.y+b.z)))
}
for(const mode of ['gameplay','detailed'])for(const id of ids){
 const s=simulation(id,mode)
 s.z=6.1
 s.balls=[];s.loaded=0
 run(s,140,{intake:true})
 const [x,,z]=intakePath(id)[0]
 s.balls.push({...fieldPoint(s,{x,y:radius,z},0),vx:0,vy:0,vz:0})
 run(s,120,{intake:true})
 assert.equal(s.loaded,1,mode+' '+id+' intake')
 run(s,450,{fire:true})
 assert.equal(s.loaded,0,mode+' '+id+' launch')
 assert.equal(s.score,1,mode+' '+id+' scored')
 s.physics.free();s.hopper.free()
 console.log(mode,id,'captured, launched from CAD lane and scored')
}
for(const alliance of [-1,1]){
 const s=simulation('6800','detailed')
 s.z=6.1*alliance;s.yaw=alliance===1?0:Math.PI
 run(s,750,{fire:true,alliance})
 assert.equal(s.loaded,0)
 assert.equal(alliance>0?s.score:s.redScore,8)
 const before=s.x;run(s,100,{right:.5,alliance})
 assert(Math.abs(s.x-before)>.8)
 assert(s.balls.length===464)
 s.physics.free();s.hopper.free()
}
console.log('Both hubs scored eight preloads with no fuel duplicated. Drivetrain and full-field inventory passed.')
