import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import R from './rapier.js'
import {reset,step,hub} from './drive.js'
import {createFieldPhysics} from './field-physics.js'
import {createDetailedHopper} from './detailed-hopper.js'
import {createPhysicsControls,fieldPoint} from './physics-controls.js'
import {aimedMuzzle,createShooterAim} from './shooters.js'
const dt=1/120,ids=JSON.parse(readFileSync(new URL('fleet.json',import.meta.url))).map(row=>row.id)
const cases=[[1,0,6.58,0],[-1,1.85,-5.85,-1.72],[1,-2.75,5.55,2.25]]
function setup(id,mode,x,z,yaw,count){
 const s=reset()
 Object.assign(s,{x,z,yaw,balls:Array.from({length:count},()=>({held:true})),loaded:count,shooterAim:createShooterAim(id)})
 if(mode!=='classic'){
  s.physics=createFieldPhysics()
  s.power=createPhysicsControls(id,mode)
  s.hopper=createDetailedHopper(R,id,{foam:mode==='detailed'})
  s.hopper.step(s,0)
 }
 return s
}
const input={forward:0,right:0,turn:0,speed:4.6,reach:1,aim:true,fire:true}
let runs=0
for(const mode of ['classic','gameplay','detailed'])for(const id of ids)for(const [alliance,x,z,yaw] of cases){
 const s=setup(id,mode,x,z,yaw,8)
 const label=[mode,id,alliance,x].join(' ')
 const {profile,mount}=s.shooterAim
 let exits=0, fresh=[]
 if(s.physics){
  const integrate=s.physics.step.bind(s.physics),seen=new Set()
  s.physics.step=(state,dt)=>{
   fresh=state.balls.filter(b=>b.shot&&!seen.has(b)).map(b=>{seen.add(b);return {...b}})
   integrate(state,dt)
  }
 }
 for(let i=0;i<850;i++){
  const prev=s.loaded
  step(s,{...input,alliance},dt)
  if(s.loaded<prev){
   exits++
   const b=fresh[0]??s.balls.filter(b=>b.shot&&!b.transit)
    .reduce((best,b)=>{
     const dist=Math.hypot(b.x-s.x,b.z-s.z)
     return !best||dist<best.dist?{b,dist}:best
    },null)?.b
   assert(b,label)
   assert(profile.muzzles.some(([x,y,z],lane)=>{
    const m=fieldPoint(s,aimedMuzzle(s.shooterAim,lane,{x,y,z}),0)
    const w=s.yaw+(s.shooterAim.angles[lane]??0)+Math.atan2(profile.forward[2],profile.forward[0])
    const angle=Math.atan2(b.vx,-b.vz)-w
    return Math.hypot(b.x-m.x,b.y-m.y,b.z-m.z)<.12&&Math.cos(angle)>.997
   }),label+' emitted away from CAD outlet or axis')
  }
 }
 const scored=alliance>0?s.score:s.redScore
 assert.equal(exits,8,label+' launched')
 assert(scored>=7,label+' scored '+scored)
 if(mount.length)assert(Math.abs(s.yaw-yaw)<.03,label+' turret should leave chassis alone')
 else if(id==='1678'){
  const forwardX=Math.sin(s.yaw), forwardZ=-Math.cos(s.yaw)
  assert(forwardX*(-s.x)+forwardZ*(alliance*hub-s.z)<0,label+' Limestone must face its intake away from the hub')
 }
 assert.equal(s.loaded,0,label)
 s.hopper?.free();s.physics?.free();runs++
 console.log(label,scored+'/8')
}
for(const mode of ['classic','detailed']){
 const s=setup('1678',mode,0,6.58,0,1)
 let shot
 for(let i=0;i<250 && !shot;i++){
  step(s,{...input,aim:false},dt)
  shot=s.balls.find(b=>b.shot)
 }
 assert(shot?.vz>0,'manual Limestone fires out the rear, even if pointing away from target')
 assert(Math.abs(s.yaw)<.001,'manual input does not auto-turn')
 s.hopper?.free();s.physics?.free()
}
console.log(runs,'alignment/scoring cases and Limestone manual direction passed')
