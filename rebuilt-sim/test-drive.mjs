import assert from 'node:assert/strict'
import {step,reset,width,length,hub,goal} from './drive.js'
const run=(s,n,options)=>{for(let i=0;i<n;i++){
 step(s,{right:0,turn:0,speed:4.6,relative:true,reach:1.8,forward:0,aim:true,...options},1/120)
 assert(Math.abs(s.x)<=width-.51&&Math.abs(s.z)<=length-.51)
 assert(Math.abs(s.x)>=1.13 || Math.abs(Math.abs(s.z)-hub)>1.12999)
 assert.equal(s.loaded,s.balls.filter(b=>b.held).length)
 assert(s.loaded<=12)
}}
const field=reset()
const placed=field.balls.filter(b=>!b.held)
assert.equal(placed.length,456)
assert.equal(field.loaded,8)
assert.equal(placed.filter(b=>Math.abs(b.z)<1).length,360)
for(const sign of [-1,1]){
 assert.equal(placed.filter(b=>b.racked&&sign*b.z>8.3).length,24)
 assert.equal(placed.filter(b=>!b.racked&&sign*b.z>7.7).length,24)
}
for(const [i,a] of placed.entries())for(const b of placed.slice(i+1))
 assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>=.1499)
const initial=structuredClone(placed)
run(field,120,{})
assert.deepEqual(placed,initial)
run(field,540,{fire:true})
assert.equal(field.score,8)
assert.equal(field.loaded,0)
console.log('CAD fuel staging, separation, idle stability and preload passed')
// Isolated intake fixture independent of the match starting layout.
function pickupFixture(sign){
 const s=reset()
 s.loaded=0
 s.balls=Array.from({length:5},(_,i)=>({x:(i-2)*.22,z:sign*5.25,y:.075}))
 return s
}
const s=pickupFixture(1)
run(s,120,{intake:true})
run(s,32,{intake:true,forward:1})
run(s,160,{intake:true})
assert.equal(s.loaded,5)
run(s,540,{fire:true})
assert.equal(s.score,5)
assert.equal(s.loaded,0)
run(s,500,{forward:1,relative:false})
assert(Math.abs(s.z-hub-1.13)<.001)
for(let i=0;i<50;i++)run(s,100,{turn:Math.sin(i),forward:1,right:Math.cos(i),intake:i%2===0,fire:i%2===1})
console.log('Pickup, scoring, inventory, wall and hub checks passed')
for(const sign of [-1,1]){
 const tower=reset()
 tower.z=sign*6.1
 run(tower,90,{forward:-sign})
 assert(Math.abs(tower.z-sign*6.616)<.001)
 for(const side of [-1,1]){
  const post=reset()
  post.x=side*2.604;post.z=sign*5
  run(post,90,{forward:sign})
  assert(Math.abs(post.z-sign*(hub+1.095))<.001)
  const lane=reset()
  lane.x=side*3.55;lane.z=sign*5
  run(lane,90,{forward:sign})
  assert(sign*lane.z<hub-.7)
 }
}
console.log('End towers, trench supports and clear lanes passed')
const red=pickupFixture(-1)
red.z*=-1;red.yaw=Math.PI
run(red,120,{intake:true})
run(red,32,{intake:true,forward:1})
run(red,160,{intake:true})
run(red,540,{fire:true,alliance:-1})
assert.equal(red.score,0)
assert.equal(red.redScore,5)
console.log('Red practice scoring passed')

for(const alliance of [-1,1]){
 const practice=reset()
 practice.z*=alliance
 practice.x=3*alliance
 const throws=new Set()
 for(let i=0;i<24;i++){
  run(practice,Math.ceil((practice.autoAt-practice.time)*120)+1,{autoToss:true,alliance})
  const launched=practice.balls.find(b=>b.shot&&b.z*alliance>8)
  assert(launched&&launched.vz*alliance<0&&launched.vy>0)
  throws.add(launched.vx)
  const b=launched,t=(b.vy+Math.sqrt(b.vy*b.vy+19.62*(b.y-goal)))/9.81
  assert(Math.abs(b.x+t*b.vx)<.95&&Math.abs(b.z+t*b.vz-alliance*hub)<.95)
  assert(practice.autoAt-practice.time>2.57)
  assert.equal(practice.stock[alliance],23-i)
  run(practice,155,{autoToss:true,alliance})
 }
 assert(throws.size>1)
 run(practice,240,{autoToss:true,alliance})
 assert.equal(practice.balls.length,464)
 assert.equal(practice.balls.filter(b=>b.racked).length,24)
 assert.equal(practice.stock[-alliance],24)
 for(const b of practice.balls)if(!b.held&&!b.racked){
  assert(Number.isFinite(b.x+b.z+b.y+b.vx+b.vy+b.vz))
  assert(b.y>=.075&&Math.abs(b.x)<=width&&Math.abs(b.z)<=8.27)
 }
}
console.log('Both outposts, throw variation, cooldown and finite inventory passed')

const ball=(x,y,z,vx=0,vy=0,vz=0)=>({x,y,z,vx,vy,vz})
const trial=reset()
trial.loaded=0
const drop=ball(2,1,6),wall=ball(4,.075,5,4)
const moving=ball(0,.075,0,2),still=ball(.155,.075,0)
trial.balls=[drop,wall,moving,still]
run(trial,1,{})
assert(wall.vx<0&&wall.vx>-4)
assert(still.vx>moving.vx&&still.vx<2)
run(trial,55,{})
assert(drop.vy>0&&drop.y<1)
run(trial,600,{})
for(const b of trial.balls){
 assert.equal(b.y,.075)
 assert(Math.hypot(b.vx,b.vy,b.vz)<.001)
}
console.log('Gravity, rebound, impact transfer, rolling and rest passed')

// Track the same object from above the rim through the CAD opening and onto carpet.
for(const side of [-1,1])for(const offset of [-.31,0,.31]){
 const s=reset(),b=ball(offset,goal+.01,side*hub,0,-3,0)
 s.balls=[b];s.loaded=0
 const phases=new Set()
 let crossed=false,landed=false
 for(let i=0;i<360;i++){
  const {x,y,z}=b
  run(s,1,{})
  assert.equal(s.balls[0],b)
  assert(Math.hypot(b.x-x,b.y-y,b.z-z)<.11)
  if(b.transit)phases.add(b.transit.phase)
  if(side*z>3.055&&side*b.z<=3.055){
   assert(b.y>.765+.075-.01&&b.y<.991-.075)
   assert([.134,.418].some(x=>Math.abs(x-Math.abs(b.x))<.001))
   assert(side*b.vz<0)
   crossed=true
  }
  if(crossed&&b.y===.075)landed=true
 }
 assert.deepEqual([...phases],['funnel','drop','ramp','exit'])
 assert(crossed&&landed&&!b.transit)
 assert.equal(s.score,side>0?1:0)
 assert.equal(s.redScore,side<0?1:0)
}
console.log('Continuous funnel, counter, exit, landing and single score passed')
