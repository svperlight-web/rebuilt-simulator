import assert from 'node:assert/strict'
import R from './rapier.js'
import {step,reset} from './drive.js'
import {createFieldPhysics} from './field-physics.js'
import {createDetailedHopper} from './detailed-hopper.js'
import {createPhysicsControls} from './physics-controls.js'
import {createShooterAim} from './shooters.js'
const dt=1/120
for(const mode of ['gameplay','detailed'])for(const id of ['1678','6328','6800','9072','1690']){
 const s=reset()
 s.balls=s.balls.filter(b=>b.held)
 s.physics=createFieldPhysics()
 s.hopper=createDetailedHopper(R,id,{foam:mode==='detailed'})
 s.power=createPhysicsControls(id,mode)
 s.shooterAim=createShooterAim(id)
 s.hopper.step(s,0)
 const packets=[],heights=new Set()
 for(let i=0;i<850;i++){
  const before=s.loaded
  step(s,{forward:0,right:0,turn:0,fire:true,speed:4.6,reach:1,aim:true},dt)
  const count=before-s.loaded
  if(count>0){
   packets.push(count)
   const newly=s.balls.filter(b=>b.shot&&!b.testSeen)
   assert.equal(newly.length,count)
   newly.forEach(b=>{b.testSeen=true;heights.add(b.vy.toFixed(2))})
   if(count>1)assert(Math.hypot(newly[0].x-newly[1].x,newly[0].z-newly[1].z)>.14)
  }
 }
 assert.equal(s.loaded,0)
 assert(s.score>=7)
 if(id==='1690')assert(packets.every(n=>n===1))
 else assert(packets.some(n=>n>=2),mode+' '+id+' never grouped')
 if(id==='1678')assert(packets.includes(3),mode+' Limestone should have three-ball releases')
 assert(heights.size>=4,mode+' '+id+' uses identical launch arcs')
 console.log(mode,id,'outlet cluster sizes',packets.join(','),'distinct vertical launch speeds',heights.size)
 s.hopper.free();s.physics.free()
}
